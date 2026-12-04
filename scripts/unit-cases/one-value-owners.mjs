// One value, one owner (DESIGN of _artifacts/ux-audit-20261202, §1.3 and §3): the six facts the 2026-12-02 audit saw split
// across screens, held as invariants over the 12/1 session's data (scripts/fixtures/one-value-owners/2026-12-01.json,
// excerpts of commit 50db9ffb7; the bad after-close reaction is the event-briefs run of 067743c58). Each invariant calls the
// readers' own pure functions. OPEN lists the invariants that still fail on the current code: a listed one that starts to
// pass must leave the list (the split is closed), and a failure outside the list fails the check.
import { readFileSync } from 'node:fs';
import path from 'node:path';

const OPEN = new Set([
  'reaction-basis-word', // 시간외 (earnings-summary, reaction-read, session-read) vs 발표 후 최근 체결가 (event-briefs reactionText, stock-report-tie)
  'reaction-stale-base', // reportReaction keeps a latest-trade reaction measured from the close before an after-close report
  'fomc-chain-when', // market-story weekFrame prints a bare day, not schedule.js eventWhen's label
  'index-labels', // label tables name SOXX's value 반도체(SOXX) and write 나스닥100 / 러셀2000 (display-names.js seriesName)
  'semis-day-ledger', // the market-day ledger has no sox row, so the opening's 반도체(SOX) move has no ledger owner
  'regime-tally-names', // 시장 상태 "부담 2" and 매크로 "부담 3개" count different factor lists without naming them
  'rates-head-day-move' // 금리와 환율 head reads only the 20-session change on a 2.3-sigma day
]);

export default async function run({ root, load, fail }) {
  const fx = JSON.parse(readFileSync(path.join(root, 'scripts/fixtures/one-value-owners/2026-12-01.json'), 'utf8'));
  const results = new Map();
  const check = (id, ok, detail) => { const prev = results.get(id); results.set(id, { ok: (prev ? prev.ok : true) && !!ok, detail: [...(prev?.detail || []), ...(ok ? [] : [detail])] }); };
  const tryRun = (fn) => { try { return fn(); } catch (error) { return { error: String(error?.message || error).slice(0, 160) }; } };
  const pctOf = (text) => { const m = String(text || '').match(/([+\-−]\d+(?:\.\d+)?)%/); return m ? Number(m[1].replace('−', '-')) : null; };
  const basisOf = (text) => (/시간외/.test(text) ? '시간외' : /발표 후 최근 체결가/.test(text) ? '발표 후 최근 체결가' : /첫 거래일/.test(text) ? '첫 거래일' : null);

  const { reportReaction, reactionText } = await load('src/domain/briefing/event-briefs.js');
  const { earningsSummary } = await load('src/domain/briefing/earnings-summary.js');
  const { earningsCells, earningsCellLines } = await load('src/domain/briefing/earnings-cells.js');
  const { stockReportLine } = await load('src/domain/entity/stock-report-tie.js');
  const { eventWhen, releaseAtMs } = await load('src/domain/briefing/schedule.js');
  const { weekFrame, OPENING_INDEXES } = await load('src/domain/market/story/market-story.js');
  const { ASSETS, priceMove } = await load('src/domain/market/day/facts.js');
  const { CHART_INDEXES } = await load('src/domain/technical/market-charts.js');
  const { LEVEL_FIELDS } = await load('src/domain/market/indices/index-levels.js');
  const { buildCloseSeries } = await load('src/domain/market/session/close-series.js');
  const { screenTieOf } = await load('src/domain/market/story/screen-tie.js');
  const { summaryLine } = await load('src/ui/components/home-regime.js');
  const { seriesName, factorTallyName } = await load('src/domain/content/display-names.js');

  // 1-2. An earnings reaction (MRVL, OKTA after the 12/1 close): every reader prints the after-hours artifact's value, under
  // one basis word. Owner: event-briefs.js reportReaction.
  const ah = fx.afterHours;
  for (const brief of fx.briefs) {
    const sym = brief.symbol;
    const want = Math.round(ah.rows.find((r) => r.symbol === sym).changePct * 10) / 10;
    const reaction = reportReaction(brief.reaction, ah, sym, { reportDay: brief.eventDate });
    const readers = {
      'event-briefs reactionText': tryRun(() => reactionText(reaction)),
      'earnings-summary reaction': tryRun(() => earningsSummary(brief, { afterHours: ah })?.parts?.reaction?.text),
      'reaction-read cell': tryRun(() => earningsCellLines(earningsCells(brief, { afterHours: ah })).flatMap((cell) => cell.lines || []).find((line) => /%/.test(String(line)))),
      'stock-report-tie line': tryRun(() => stockReportLine(brief, { afterHours: ah })?.text)
    };
    for (const [reader, text] of Object.entries(readers)) check('reaction-value', pctOf(text) === want, `${sym} ${reader}: ${JSON.stringify(text)} (want ${want}%)`);
    const words = new Set(Object.values(readers).map(basisOf).filter(Boolean));
    check('reaction-basis-word', words.size === 1, `${sym} basis words ${[...words].join(' / ')}`);
  }
  // A latest-trade reaction measured from the close BEFORE an after-close report day is not that report's reaction: the
  // same-session after-hours row wins (067743c58 printed MRVL +0.6% and OKTA -12.6% for -5.1% and -8.4%).
  for (const bad of fx.badBriefs) {
    const want = ah.rows.find((r) => r.symbol === bad.symbol).changePct;
    const got = reportReaction(bad.reaction, ah, bad.symbol, { reportDay: bad.eventDate });
    check('reaction-stale-base', got?.extendedPct === want, `${bad.symbol} reportReaction with baseDate ${bad.reaction.baseDate} → ${got?.extendedPct} (after-hours ${want})`);
  }

  // 3. The FOMC decision (US 12/9 14:00 ET): one time owner, schedule.js eventWhen (12/10(목) 04:00 KST). The week chain
  // (시나리오) prints the same day and, as DESIGN §3 asks, the same label.
  const fedDate = (fx.fedSchedule || []).find((d) => d >= '2026-12-02');
  const when = eventWhen({ atMs: releaseAtMs('us-fed-rate', fedDate) });
  const frame = weekFrame([{ kind: 'macro', fed: true, date: fedDate, day: when.date, title: 'FOMC 회의' }, { kind: 'macro', date: '2026-12-04', day: '2026-12-04', title: '고용보고서' }], { moves: {} });
  const step = (frame?.chain || []).find((s) => /FOMC/.test(s)) || '';
  const [, m, d] = when.date.split('-').map(Number);
  check('fomc-chain-date', step.startsWith(`${m}/${d} `), `chain "${step}" vs eventWhen ${when.date}`);
  check('fomc-chain-when', step.includes(when.label), `chain "${step}" lacks eventWhen label "${when.label}"`);

  // 4. 반도체 one-day value: a label names one series (display-names.js seriesName: sox → 반도체(SOX), soxx → SOXX), and
  // the market-day ledger (facts.js, the one-day owner) carries the series the opening names.
  const tables = { 'market-charts CHART_INDEXES': CHART_INDEXES.map(([f, l]) => [f, l]), 'index-levels LEVEL_FIELDS': LEVEL_FIELDS.map(([f, l]) => [f, l]),
    'facts ASSETS': ASSETS.map((a) => [a.field, a.label]), 'market-story OPENING_INDEXES': OPENING_INDEXES.map((o) => [o.id, o.label]) };
  for (const [table, rows] of Object.entries(tables)) for (const [field, label] of rows) {
    const name = seriesName(field);
    if (name) check('index-labels', label === name, `${table}: ${field} is "${label}", registry "${name}"`);
  }
  const sox = priceMove(buildCloseSeries(fx.history, 'sox', { includeProvisional: true }), 'pct');
  const soxx = fx.marketDay.facts.find((f) => f.id.startsWith('price:soxx:'));
  check('semis-day-values-differ', sox && soxx && Math.abs(sox.change - soxx.change) > 0.1, `SOX ${sox?.change} vs SOXX ${soxx?.change}: the fixture day must show the two series apart`);
  check('semis-day-ledger', ASSETS.some((a) => a.field === OPENING_INDEXES.find((o) => o.label === seriesName('sox'))?.id), `facts.js ASSETS has no ${seriesName('sox')} row (fields ${ASSETS.map((a) => a.field).join(',')})`);

  // 5. A burden tally names what it counted and how many (DESIGN §3: "매크로 요인 n개 중 부담 m개"); 시장 상태's six
  // indicators and 매크로's six factors are different lists.
  const regimeLine = summaryLine({ counts: { favorable: 1, neutral: 3, burden: 2, unknown: 0 } });
  const tally = factorTallyName('시장 상태', 6, 2);
  check('regime-tally-names', regimeLine.includes(tally.replace('시장 상태 ', '')), `home-regime summaryLine "${regimeLine}" does not name its list ("${tally}")`);
  const board = readFileSync(path.join(root, 'src/ui/components/macro-board.js'), 'utf8');
  const bare = [...board.matchAll(/\d+\s*요인(?!\s*\d)/g)].map((x) => x[0]);
  check('regime-tally-names', !bare.length, `macro-board.js prints a bare count: ${bare.join(', ')}`);

  // 6. 금리와 환율's head on a day the 10-year moved 2.3 sigma (+13bp): the day's move leads (owner: the market-day fact
  // price:tnx:<asOf>, facts.js priceMove), the 20-session change second.
  const tnx = fx.marketDay.facts.find((f) => f.id.startsWith('price:tnx:'));
  const asOf = tnx.id.split(':')[2];
  const opening = { available: true, asOf, rows: { ndx: { moves: [null, 1.69] }, rsp: { moves: [null, 0.41] } } };
  const tie = screenTieOf('fxbond', { opening, regime: { available: true, asOf, axes: [{ id: 'rates', state: 'neutral' }] }, history: fx.history });
  const dayBp = `+${Math.round(tnx.change)}bp`;
  check('rates-head-reads', !!tie?.said?.text, `screenTieOf('fxbond') returned ${JSON.stringify(tie)}`);
  const head = tie?.said?.text || '';
  const window20 = head.indexOf('20거래일');
  if (head && Math.abs(tnx.z) >= 1.5) check('rates-head-day-move', head.includes(dayBp) && (window20 < 0 || head.indexOf(dayBp) < window20), `head "${head}" does not lead with the day's ${dayBp} (z ${tnx.z})`);

  for (const [id, r] of results) {
    if (!r.ok && !OPEN.has(id)) fail(`one-value owner split: ${id} — ${r.detail.slice(0, 4).join(' | ')}`);
    if (r.ok && OPEN.has(id)) fail(`one-value owner: ${id} now holds; remove it from OPEN in scripts/unit-cases/one-value-owners.mjs`);
  }
  for (const id of OPEN) if (!results.has(id)) fail(`one-value owner: OPEN names ${id}, which no invariant checks`);
  if (process.env.AIO_ONE_VALUE_REPORT) for (const [id, r] of results) console.log(`${r.ok ? 'holds ' : 'SPLIT '} ${id}${r.ok ? '' : `: ${r.detail.slice(0, 3).join(' | ')}`}`);
}
