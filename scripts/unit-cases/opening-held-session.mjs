// A provider can hold the Nasdaq 100 at its previous close after the S&P 500 has its new one (2026-11-30). The opening is
// then read at the session before, under that session's date, and never with the newer session's ledger or regime.
export default async function run({ load, fail }) {
  const { readFileSync } = await import('node:fs');
  const { fileURLToPath } = await import('node:url');
  const { readHistoryRows } = await load('src/domain/market/indices/history-rows.js');
  const { buildMarketOpening } = await load('src/domain/market/story/market-story.js');
  const all = readHistoryRows(JSON.parse(readFileSync(fileURLToPath(new URL('../../public-data/history.json', import.meta.url)), 'utf8')));
  // The last repository session whose own opening is available is the base; everything after it is dropped.
  const dates = [...new Set(all.map((row) => row.date))].reverse();
  const baseDate = dates.find((date) => buildMarketOpening({ history: all.filter((row) => row.date <= date), through: date }).available);
  if (!baseDate) return fail('v60.78 no repository session has an opening to build the held-session case on');
  const base = all.filter((row) => row.date <= baseDate);
  const last = base.at(-1);
  const next = new Date(Date.parse(`${baseDate}T00:00:00Z`));
  do next.setUTCDate(next.getUTCDate() + 1); while ([0, 6].includes(next.getUTCDay()));
  const lagDate = next.toISOString().slice(0, 10);
  const closed = (meta) => ({ ...meta, sessionDate: lagDate, observedAt: `${lagDate}T21:41:30.000Z`, valueBasis: 'latest-completed-close', observationRelation: 'latest-completed-close', observedMarketSession: 'MARKET_CLOSED', allowedUse: 'completed-market-series' });
  const held = (meta) => ({ ...meta, sessionDate: baseDate, observedAt: `${lagDate}T14:30:00.000Z`, valueBasis: 'previous-completed-close', observationRelation: 'carried-forward', observedMarketSession: 'DELAYED_IN_SESSION', allowedUse: 'reference-only', carriedFrom: baseDate });
  const fieldMeta = Object.fromEntries(Object.entries(last.fieldMeta || {}).map(([field, meta]) => [field, ['ndx', 'sox'].includes(field) ? held(meta) : closed(meta)]));
  const lagging = [...base, { ...last, date: lagDate, spx: last.spx * 1.01, nasdaq: last.nasdaq * 1.01, fieldMeta }];
  if (buildMarketOpening({ history: lagging, through: lagDate }).available) return fail(`v60.78 the held-session fixture no longer lags: the opening at ${lagDate} is available with the Nasdaq 100 held at ${baseDate}`);
  const day = { date: lagDate, generatedAt: 'x', facts: [{ id: 'f', kind: 'price', text: 'newer-session fact' }] };
  const opening = buildMarketOpening({ history: lagging, day, afterHours: { sessionDate: lagDate, rows: [{ symbol: 'ZZZ' }] }, regime: { asOf: lagDate, available: true, axes: [] } });
  if (!opening.available || opening.asOf !== baseDate || opening.pendingSession !== lagDate) fail(`v60.78 with the Nasdaq 100 held, the opening is read at the session before and names the pending one: ${JSON.stringify({ available: opening.available, asOf: opening.asOf, pending: opening.pendingSession })}`);
  const strict = buildMarketOpening({ history: base, through: baseDate });
  const text = (read) => (read.lines || []).filter((line) => ['session', 'lede', 'diagnosis'].includes(line.id)).map((line) => line.said.text).join('\n');
  if (opening.available && text(opening) !== text(strict)) fail('v60.78 the held opening says what that session\'s own opening said (no input of the newer session joins it)');
  if (opening.available && JSON.stringify(opening).includes('newer-session fact')) fail('v60.78 the newer session\'s ledger does not reach the held opening');
  const whole = buildMarketOpening({ history: base });
  if (!whole.available || whole.asOf !== baseDate || 'pendingSession' in whole) fail('v60.78 a complete session is read as itself, with no pending session');
}
