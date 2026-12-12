#!/usr/bin/env node
// v59.70 (screen review 2026-11-04, items 5–10, 12, 17, 22, 31, 33): one metric, one value on every screen. The HY spread
// read +31/+34/+40/+25bp and the 10-year -32/-40bp across 시장 상태, 매크로 and 연결해서 보면 because each screen cut its own
// window from its own source. This gate builds every screen's model from the same published files and checks that they
// quote the same number for the same metric and window; then the day-move, week-ahead and 오늘 list rules on fixtures.
// Behaviour only: every check calls an exported model function (no source text is read).
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { runSections } from './lib/gate-sections.mjs';
import { repoRoot as root, readJson as json } from './lib/repo-fs.mjs';

const load = (path) => import(pathToFileURL(join(root, path)).href);
const failures = [];
const check = (label, ok, detail = '') => { if (!ok) failures.push(`${label}${detail ? ` — ${detail}` : ''}`); };
const num = (text, re) => { const hit = String(text || '').match(re); return hit ? Number(hit[1].replace('−', '-')) : null; };

const { buildMarketRegime, alignInput, isUsable, buildCloseSeries } = await load('src/domain/briefing/market-read.js');
  const { oasDelta20Bp } = await load('src/domain/market/credit/credit-read.js');
// The 시장 상태 axis withholds an input more than two US sessions behind the S&P 500 close (state 'unknown'), while
// other readers still date their last observation. A comparison with a withheld axis is skipped, never silently.
const skip = (what, axisId, alignment, basis) => console.log(`[metric-consistency] SKIP ${what}: ${axisId} withheld (input ${alignment?.lag ?? 'n/a'} sessions behind ${basis || 'n/a'})`);
const withheldBy = (reg, axisId, inputDate) => {
  const alignment = alignInput(inputDate || null, reg?.asOf || null);
  const state = (reg?.axes || []).find((axis) => axis.id === axisId)?.state;
  return state === 'unknown' || !isUsable(alignment) ? alignment : null;
};
const { buildMacroChapters } = await load('src/domain/macro/macro-chapters.js');
const { buildMarketStory } = await load('src/domain/market/story/market-story.js');
const { crossReadings } = await load('src/domain/market/regime/cross-readings.js');
const { buildMarketDay } = await load('src/domain/market/day/facts.js');
const { buildDayAccount } = await load('src/domain/briefing/day-account.js');
const { homeBriefTiers, EVENT_BRIEFS_SCHEMA } = await load('src/domain/briefing/event-briefs.js');
const { verdictModelFingerprint, verdictRecordStatus, inputsNewerThanRecord } = await load('scripts/lib/verdict-model.mjs');
const report = () => {
  const failed = failures.splice(0);
  if (!failed.length) return;
  console.error(`[metric-consistency] ${failed.length} failure(s):\n- ${failed.join('\n- ')}`);
  process.exit(1);
};

// The screen-model agreement and rule checks are code tests (the published files are their realistic input); the
// published 오늘 verdict record is reconciled in the data section, which also runs in a data run.
await runSections('metric-consistency', [
['screen-models', async () => {
// ── 1. The published files, every screen's model (items 5 and 6).
const { readHistoryRows } = await load('src/domain/market/indices/history-rows.js');
const history = readHistoryRows(json('public-data/history.json'));
const macroHistory = json('public-data/macro-history.json');
// The published rows and OAS observations through the 11/6 close, pinned for the fixed-date replays (sections 7, 8).
const pinned1106 = json('architecture/fixtures/market-close-2026-11-06.json');
const pinnedHistory = readHistoryRows(pinned1106.history);
const hy = oasDelta20Bp(macroHistory, 'hyOas');
const regime = buildMarketRegime({ history, macroHistory, credit: hy ? { hyBp: hy.level * 100, hyDelta5Bp: hy.d5, hyAsOf: hy.date } : {}, now: Date.now() });
const tenRow = (regime.axes || []).find((axis) => axis.id === 'rates')?.evidence?.find(([label]) => label === '미 10년물')?.[1] || '';
const ten20 = num(tenRow, /20일 ([+-]?\d+)bp/); const ten5 = num(tenRow, /5거래일 ([+-]?\d+)bp/);
const model = buildMacroChapters({ macroHistory, history });
const chapters = Array.isArray(model) ? model : model?.chapters || [];
const ratesNow = chapters.find((chapter) => chapter.id === 'rates')?.now || '';
const creditNow = chapters.find((chapter) => chapter.id === 'credit')?.now || '';
const story = buildMarketStory({ history, macroHistory });
const storyRow = (id) => story.checks?.find((row) => row.id === id)?.value || '';
const pairRow = crossReadings({ history, macroHistory }).find((row) => /미국 10년 금리/.test(row.text || '')) || null;
const pair = pairRow?.text || '';
const tenWithheld = withheldBy(regime, 'rates', buildCloseSeries(history, 'tnx', { through: regime.asOf }).at(-1)?.date);
if (tenWithheld) skip('v59.70 10-year 5/20-session readings', 'rates', tenWithheld, regime.asOf);
else check('v59.70 the verdict table has a 10-year 5- and 20-session change', ten20 != null && ten5 != null, tenRow);
check('v59.70 5 HY: the published OAS has a 20-session and a 5-session reading', hy?.value != null && hy?.d5 != null);
if (ten20 != null) {
  check('v59.70 6 매크로 rates chapter quotes the verdict table\'s 10-year 20-session change', num(ratesNow, /10년 [\d.]+ → [\d.]+% \([^,]+, ([+-]?\d+)bp\)/) === ten20, `${ratesNow} vs ${ten20}`);
  const tenBar = chapters.find((chapter) => chapter.id === 'rates')?.viz?.points?.find((point) => point.x === '10년')?.value;
  check('v59.70 6 매크로 rates chapter draws the same 10-year bar', tenBar != null && Math.round(tenBar) === ten20, `${tenBar} vs ${ten20}`);
  if (pair) check('v59.70 6 연결해서 보면 quotes the same 10-year change', num(pair, /미국 10년 금리(?: \d+거래일\([\d/ →]+\))? ([+-]?\d+)bp/) === ten20, pair.slice(0, 80));
}
if (ten5 != null && storyRow('rates')) check('v59.70 6 시장 상태 story quotes the verdict table\'s 10-year 5-session change', num(storyRow('rates'), /10년(?: [\d/]+까지)? [\d.]+ → [\d.]+% \(([+-]?\d+)bp\)/) === ten5, `${storyRow('rates')} vs ${ten5}`);
if (hy?.value != null) {
  const hy20 = Math.round(hy.value); const hy5 = Math.round(hy.d5);
  check('v59.70 5 매크로 credit chapter quotes the one 20-session OAS reading', num(creditNow, /하이일드 (?:국채 대비 추가 금리 )?[\d.]+(?:bp)? → [\d.]+(?:bp|%p?) \(([+-]?\d+)bp\)/) /* v61.02: owner text in bp */ === hy20, `${creditNow} vs ${hy20}`);
  // The pair reads through the 10-year's last close; when that close is older than the HY observation, its HY
  // change is the 20-session reading at that close.
  const pairOlder = pairRow?.asOf && pairRow.asOf < hy.date;
  if (pairOlder) console.log(`[metric-consistency] 연결해서 보면 rates-credit reads through ${pairRow.asOf} (HY observed ${hy.date}); its HY change is compared at that close`);
  const pairHy20 = pairOlder ? Math.round(oasDelta20Bp(macroHistory, 'hyOas', pairRow.asOf)?.value) : hy20;
  if (pair) check('v59.70 5 연결해서 보면 quotes the same HY change', num(pair, /하이일드 스프레드(?: \d+거래일\([\d/ →]+\))? ([+-]?\d+)bp/) === pairHy20, `${pair.slice(0, 120)} vs ${pairHy20}`);
  // v60.85: the story's HY leg is the story's own window (the observation in force at its first close → the last on or
  // before its last close); the axis's five-observation delta (hy5) started a day earlier and stays on the axis row.
  const inForce = (date) => (macroHistory?.series?.hyOas?.observations || []).filter(([day, value]) => day <= date && value != null).at(-1);
  const storyHy = story.available && inForce(story.start) && inForce(story.asOf) ? Math.round((inForce(story.asOf)[1] - inForce(story.start)[1]) * 100) : null;
  if (storyRow('credit')) check('v60.85 시장 상태 story quotes the HY change over its own window', storyHy != null && num(storyRow('credit'), /하이일드(?: 이야기 구간\([\d/ →]+\))? [\d.]+(?:bp)? → [\d.]+(?:bp|%) \(([+-]?\d+)bp\)/) /* v61.02: owner text in bp */ === storyHy, `${storyRow('credit')} vs ${storyHy} (axis 5-observation ${hy5})`);
}
// A threshold is said as a threshold: every credit flip distance short label starts with 기준.
const creditAxis = (regime.axes || []).find((axis) => axis.id === 'credit');
for (const distance of creditAxis?.flipDistances || []) {
  if (/bp/.test(distance.short || '') && /\d+bp\(/.test(distance.short || '')) check('v59.70 5 a credit threshold label opens with 기준', /^기준 /.test(distance.short), distance.short);
}

// ── 2. A day move is one session (items 7 and 8): a carried-forward close is not a one-day step.
const days = []; for (let ms = Date.parse('2026-08-03T00:00:00Z'); days.length < 70; ms += 86400000) { const d = new Date(ms); if (d.getUTCDay() % 6) days.push(d.toISOString().slice(0, 10)); }
const rows = days.map((date, index) => ({ date, spx: 6000 + index * 3 + (index % 3), ndx: 20000 + index * 9 + (index % 4) * 5, wti: 70 + (index % 5) }));
rows.at(-2).ndx = null; // the producer carried the ndx close the session before the last
const day = buildMarketDay({ history: rows, nowMs: Date.parse(`${days.at(-1)}T22:00:00Z`) });
const facts = Array.isArray(day?.facts) ? day.facts : [];
check('v59.70 7 no one-day 나스닥100 fact spans a missing session', !facts.some((fact) => fact.kind === 'price' && fact.asset === 'ndx'), JSON.stringify(facts.filter((fact) => fact.asset === 'ndx')));
check('v59.70 7 a full series still gives its day move', facts.some((fact) => fact.kind === 'price' && fact.asset === 'spx'));
const priceLines = buildDayAccount({ ...day, facts: facts.map((fact) => (fact.kind === 'price' ? { ...fact, rank: 'major', materiality: 90, z: 3 } : fact)) }).stories?.filter((row) => row.kind === 'price') || [];
check('v59.70 8 a price story names its close date first', priceLines.length > 0 && priceLines.every((row) => /^\d{1,2}\/\d{1,2} 종가 /.test(row.line)), priceLines.map((row) => row.line).join(' | '));

// ── 3. '다음 주' starts at the reader's KST day (item 9): 11/3's vote at 11/4 01:00 KST is over.
// v60.85: the vote is the check's own day-dated item (the registry's midterm row left after its 11/10 expiry); a day
// without a clock follows the same KST-day rule as a registry event.
const vote = [{ id: 'fixture-vote', name: '미국 중간선거', date: '2026-11-03' }];
const before = buildMarketStory({ history, macroHistory, events: vote, nowMs: Date.parse('2026-11-02T04:00:00Z') });
const after = buildMarketStory({ history, macroHistory, events: vote, nowMs: Date.parse('2026-11-03T16:00:00Z') });
const kstDay = (ms) => new Date(ms + 9 * 3600000).toISOString().slice(0, 10);
check('v59.70 9 the week-ahead list keeps a coming event', !before.available || (before.week || []).some((row) => row.date === '2026-11-03'));
check('v59.70 9 the week-ahead list has no event before the KST day', !after.available || (after.week || []).every((row) => !row.date || row.date >= kstDay(Date.parse('2026-11-03T16:00:00Z'))), JSON.stringify((after.week || []).map((row) => row.date)));

// ── 4. A watch row with no observation is not drawn (item 10).
const leadership = (buildMarketRegime({ history: rows, now: Date.parse(`${days.at(-1)}T22:00:00Z`) }).watchAxes || []).find((axis) => axis.id === 'leadership');
check('v59.70 10 AI·반도체 집중 without a SOXX close is marked unobserved', leadership?.observed === false);

// ── 5. The release marks (item 31). (v60.85: 오늘's mover chips, item 33, left with 오늘의 핵심.)
const nowMs = Date.parse('2026-11-04T00:00:00Z');
const tiers = homeBriefTiers({ schemaVersion: EVENT_BRIEFS_SCHEMA, briefs: [{ kind: 'earnings', symbol: 'ALAB', status: 'complete', publishedAt: '2026-11-03T21:00:00Z', headline: 'Scorpio™ X와 PCIe® 6 매출', checkText: 'Scorpio™' }] }, { nowMs });
const shown = [...tiers.core, ...tiers.notable, ...tiers.rest];
check('v59.70 31 a brief shows no ™ ® ℠', shown.length === 1 && !/[™®℠]/.test(JSON.stringify({ ...shown[0], checkText: '' })) && shown[0].checkText === 'Scorpio™', JSON.stringify(shown[0] || null));

// ── 6. Screen re-review 2026-11-06 (89e8c881).
const { buildRegimeRadar } = await load('src/domain/market/regime/regime-radar.js');
const { buildKrwDecomposition } = await load('src/domain/macro/krw-decomposition.js');
const { closeChange } = await load('src/domain/market/session/market-windows.js');
const { oneSessionDay } = await load('src/domain/market/day/one-session.js');
const { koreaLinks } = await load('src/domain/market/session/session-bridge.js');
const { fxSideWord } = await load('src/domain/macro/rates-fx.js');
const { coreStockRows } = await load('src/domain/technical/market-charts.js');
// #5: one HY reading per window — the radar's '피난성' sentence quotes the same 5-session change, and a threshold label
// never prints a '+Nbp' that reads as a second 20-session change (기준 346bp(20일 +34bp) beside the measured +31bp).
if (hy?.d5 != null) {
  const radar = buildRegimeRadar({ history }, { macroHistory });
  const said = num(radar.lead, /하이일드 스프레드가 \+(\d+)bp 벌어져/);
  check('v59.70 re-review 5 the radar quotes the one 5-session HY change', said == null || said === Math.round(hy.d5), `${said} vs ${Math.round(hy.d5)}`);
}
for (const distance of creditAxis?.flipDistances || []) check('v59.70 re-review 5 a credit threshold label carries no +Nbp change', !/\+\d+bp/.test(distance.short || ''), distance.short);
// N2: the KOSPI 20-session change is one number on 금리와 환율, 매크로 and 시장 상태.
const kospi20 = closeChange(history, 'kospi', 20);
if (kospi20) {
  const want = Math.round(kospi20.pct * 10) / 10;
  const krw = buildKrwDecomposition(history);
  if (krw.available && krw.kospiMove != null) check('v59.70 re-review N2 the won decomposition quotes the KOSPI 20 Korean sessions', Math.round(krw.kospiMove * 10) / 10 === want, `${krw.kospiMove} vs ${want}`);
  const growth = chapters.find((chapter) => chapter.id === 'growth')?.now || '';
  if (/코스피/.test(growth)) check('v59.70 re-review N2 매크로 growth chapter quotes the same KOSPI 20-session change', num(growth, /코스피 20거래일 ([+-]?[\d.]+)%/) === want, `${growth} vs ${want}`);
}
// #7 · #8: a ledger day move over a carried close is dropped where 오늘 and 브리핑 read it (the 11/3 ledger: WTI -7.7%,
// 나스닥100 -0.7% over a missing 11/2 close), so the 브리핑 table's '—' and 오늘의 핵심 agree.
const gapRows = rows.map((row) => ({ ...row }));
gapRows.at(-2).wti = null;
const ledger = { facts: [{ id: 'price:wti:x', kind: 'price', asset: 'wti', label: 'WTI 유가', date: gapRows.at(-1).date, change: -7.7, unit: 'pct', rank: 'lead', materiality: 90 },
  { id: 'price:spx:x', kind: 'price', asset: 'spx', label: 'S&P 500', date: gapRows.at(-1).date, change: 0.4, unit: 'pct', rank: 'major', materiality: 60 }], links: [{ from: 'price:wti:x', to: 'price:spx:x', basis: 'family' }] };
const kept = oneSessionDay(ledger, gapRows);
check('v59.70 re-review 8 a day move over a missing close leaves the day ledger', kept.facts.map((fact) => fact.asset).join(',') === 'spx' && kept.links.length === 0, JSON.stringify(kept.facts.map((fact) => fact.asset)));
const told = JSON.stringify(buildDayAccount(oneSessionDay({ ...ledger, facts: ledger.facts.map((fact) => ({ ...fact, z: 3 })) }, gapRows)));
check('v59.70 re-review 8 오늘의 핵심 does not tell the two-session WTI move', !/WTI 유가 -7\.7%/.test(told), told.slice(0, 160));
// #7: the cause check names the US session it read, so 나스닥 종합 there and 나스닥100 elsewhere read as one close.
const links = koreaLinks({ kospi: { change: -3.4, observedAt: '2026-11-04T06:30:00Z' }, nasdaq: { change: 0.8, observedAt: '2026-11-03T20:30:00Z' } });
check('v59.70 re-review 7 the cause check dates its US session', links.find((link) => link.id === 'us')?.label === '직전 미국장 11/3', links.find((link) => link.id === 'us')?.label);
// N3: a 0.0% currency change has no side word.
check('v59.70 re-review N3 no side word on a change shown as 0.0%', fxSideWord('usdjpy', -0.02) === '' && fxSideWord('usdjpy', -0.3) === '(엔 강세)' && fxSideWord('usdkrw', 0.04) === '');
// N7: 브리핑's unexplained moves and 기술적 분석's movers follow 오늘's US → Korea order, no third market.
const moves = [['285A.T', -15.8], ['2454.TW', -6], ['005930.KS', 4], ['NVDA', 2]].map(([sym, change]) => ({ id: `stock-move:${sym}`, kind: 'stock-move', rank: 'major', subjects: [sym], label: sym, change, materiality: 60 }));
const unexplained = buildDayAccount({ facts: moves }).unexplained.map((row) => row.sym).join(',');
check('v59.70 re-review N7 브리핑 unexplained moves: US first, Korean next, no third market', unexplained === 'NVDA,005930.KS', unexplained);
const screenerData = Object.fromEntries(moves.map((fact) => [fact.subjects[0], { pctSma50: 1, pctSma200: 2 }]));
const charted = coreStockRows({ screener: { data: screenerData }, day: { facts: moves } }).map((row) => row.sym).join(',');
check('v59.70 re-review N7 기술적 분석 movers: US first, Korean next, no third market', charted === 'NVDA,005930.KS', charted);

// ── 7. v59.74 weekly outlook review (11/7): the next release, the week list, the biggest day and the held closes.
const { nextDecidingEvent } = await load('src/domain/scenarios/macro-crossroads.js');
const { keepDisplacedSessions, heldUsSessionFields, mergeBackfillBars } = await load('scripts/producer/history.mjs');
const cpi = { id: 'us-cpi', name: 'CPI (소비자물가)', date: '2026-11-10', when: '11/10(화) 22:30 KST' };
const retail = { id: 'us-retail', name: '소매판매', date: '2026-11-17', when: '11/17(화) 22:30 KST' };
const tie = ['reflation', 'aibust', 'volshock'];
check('v59.74 the shared next release is the earliest one any branch reads (CPI before a tie-only retail)', nextDecidingEvent([cpi, retail], tie)?.id === 'us-cpi', nextDecidingEvent([cpi, retail], tie)?.id);
check('v59.74 the tie decider is published apart', nextDecidingEvent([cpi, retail], tie, { inPlayOnly: true })?.id === 'us-retail');
const weekHistory = pinnedHistory;
const calendarFixture = { earnings: [{ symbol: 'CSCO', date: '2026-11-12', hour: 'amc', indexWeight: 0.64 }, { symbol: 'AMAT', date: '2026-11-12', hour: 'amc', indexWeight: 0.46 },
  { symbol: 'TDG', date: '2026-11-10', hour: 'bmo', indexWeight: 0.09 }, { symbol: 'CRWV', date: '2026-11-10', hour: 'amc', indexWeight: null }] };
const weekStory = buildMarketStory({ history: weekHistory, macroHistory: pinned1106.macroHistory, calendar: calendarFixture, nextEvent: cpi, decidingEvent: retail, events: [cpi, retail],
  storySymbols: new Map([['CRWV', 'AI 인프라 조달·신용']]), nowMs: Date.parse('2026-11-07T10:00:00Z') });
check('v59.97 the 11/7 week story builds from the pinned 11/6 fixture', weekStory.available === true, weekStory.reason || '');
if (weekStory.available) {
  const titles = (weekStory.week || []).map((row) => row.title);
  check('v59.74 the week list carries the 11/10 CPI', (weekStory.week || []).some((row) => row.kind === 'macro' && row.date === '2026-11-10'), JSON.stringify(titles));
  check('v59.74 an empty 1% week lists the two heaviest reports at 0.3%+', titles.some((t) => /CSCO 0\.6% · AMAT 0\.5%/.test(t)) && !titles.some((t) => /TDG/.test(t)), JSON.stringify(titles));
  check('v59.74 a report a current story is about joins the list', (weekStory.week || []).some((row) => row.title === 'CRWV 실적' && row.story === 'AI 인프라 조달·신용' && /'AI 인프라 조달·신용' 이야기의 당사자/.test(row.why)), JSON.stringify(titles));
  check('v59.74 the biggest session is named with its breadth', weekStory.bigDay?.date === '2026-11-05' && /가장 큰 하루는 .*11\/5\(목\) S&P 500 -4\.4%.*전면 매도/.test(weekStory.lead), weekStory.lead);
  check('v59.74 a broad sell-off day withdraws "시장 전체가 팔린 것은 아닙니다"', !/시장 전체가 팔린 것은 아닙니다/.test(weekStory.lead), weekStory.lead);
}
const { biggestDay } = await load('src/domain/market/story/market-story.js');
const spxRow = (date, spx) => ({ date, spx, fieldMeta: { spx: { observedAt: `${date}T21:00:00.000Z`, observationRelation: 'latest-completed-close', sessionDate: date } } });
const gapDay = biggestDay([spxRow('2026-11-02', 100), spxRow('2026-11-03', 101.5), spxRow('2026-11-05', 104.5), spxRow('2026-11-06', 104.6)], { from: '2026-11-02', to: '2026-11-06', events: [] });
check('v59.74 a two-session span over a missing close is not the biggest day', gapDay === null, JSON.stringify(gapDay));
const metaAt = (session, relation, extra = {}) => ({ observedAt: `${session}T05:00:00.000Z`, observationRelation: relation, sessionDate: session, ...extra });
const heldHist = [
  { date: '2026-11-03', wti: 96.09, fieldMeta: { wti: metaAt('2026-11-03', 'latest-completed-close') } },
  { date: '2026-11-04', wti: 96.09, fieldMeta: { wti: metaAt('2026-11-03', 'carried-forward', { carriedFrom: '2026-11-03', heldReason: 'session-already-recorded' }) } },
  { date: '2026-11-05', wti: 93.1, fieldMeta: { wti: metaAt('2026-11-04', 'previous-completed-close', { valueBasis: 'previous-completed-close' }) } }];
check('v59.74 a weekday held close is found for repair', heldUsSessionFields(heldHist, Date.parse('2026-11-06T02:00:00Z')).some((row) => row.field === 'wti' && row.date === '2026-11-04'));
const keptRows = keepDisplacedSessions(heldHist, '2026-11-05', { fieldMeta: { wti: metaAt('2026-11-05', 'latest-completed-close') } }, { fields: ['wti'] });
check('v59.74 a displaced close replaces a carried placeholder in its own row', keptRows.length === 1 && heldHist[1].wti === 93.1 && heldHist[1].fieldMeta.wti.sessionDate === '2026-11-04', JSON.stringify(heldHist[1]));

// The live 11/2 NDX placeholder: stamped at the row date's open, valueBasis previous-completed-close, holding the 10/30 close.
const liveHeld = [{ date: '2026-11-02', ndx: 28384.85, fieldMeta: { ndx: { observedAt: '2026-11-02T14:30:00.000Z', valueBasis: 'previous-completed-close', observationRelation: 'carried-forward', sessionDate: '2026-10-30', carriedFrom: '2026-10-30', heldReason: 'session-already-recorded' } } }];
mergeBackfillBars(liveHeld, { '2026-11-02': { date: '2026-11-02', ndx: 28102.4, fieldMeta: { ndx: metaAt('2026-11-02', 'latest-completed-close') } } }, ['ndx']);
check('v59.74 the backfill bar replaces a carried placeholder stamped on its own row date', liveHeld[0].ndx === 28102.4 && liveHeld[0].fieldMeta.ndx.sessionDate === '2026-11-02', JSON.stringify(liveHeld[0]));
// ── 8. v59.84: one fact, one state. P1691/P1761/P2229/P2287 matched one pair of
// screens at a time; this checks every reader of the same fact against its owner on the same close, at the 11/6 close
// where the readers disagreed (HY 348bp with a 20-session record widening; 10-year -38bp with stocks down), and on today's
// files. A reader may word the state differently but never call it another state.
{
  const { buildMarketRead } = await load('src/domain/briefing/market-read.js');
  const { creditJudgement, creditReading } = await load('src/domain/briefing/credit-reading.js');
  const { buildMacroChain } = await load('src/domain/macro/macro-chain.js');
  const { participationShift, ROTATION_TITLE, buildMarketScenarios } = await load('src/domain/market/regime/regime-scenarios.js');
  const { buildMarketInterpretation } = await load('src/domain/market/interpretation/market-interpretation.js');
  const data = json('public-data/data.json');
  // The 11/6 close is a pinned fixture (architecture/fixtures/market-close-2026-11-06.json — the published rows and
  // OAS observations through that close), so the replay neither drops out when the close leaves the published window nor
  // fails when the producer repairs an old row. Exact values are asserted on the fixture only; today's files get the
  // comparisons.
  const passes = [
    { day: pinned1106.closeDate, history: pinnedHistory, macroHistory: pinned1106.macroHistory, macro: pinned1106.macro || null },
    { day: null, history, macroHistory, macro: data.macro || null }
  ];
  check('v59.97 the 11/6 fixture holds its close', passes[0].day === '2026-11-06' && passes[0].history.at(-1)?.date === '2026-11-06', `${passes[0].day} ${passes[0].history.at(-1)?.date}`);
  for (const { day, history: at, macroHistory, macro } of passes) {
    const hyAt = oasDelta20Bp(macroHistory, 'hyOas', day);
    const reg = buildMarketRegime({ history: at, macroHistory, credit: hyAt ? { hyBp: hyAt.level * 100, hyDelta5Bp: hyAt.d5, hyAsOf: hyAt.date } : {}, now: day ? Date.parse(`${day}T23:00:00Z`) : Date.now() });
    const axis = (id) => (reg.axes || []).find((row) => row.id === id);
    const tag = day || 'today';
    const judgement = creditJudgement(macroHistory, hyAt?.date || null);
    const creditWithheld = withheldBy(reg, 'credit', hyAt?.date);
    if (axis('credit') && judgement) {
      if (creditWithheld) skip(`v59.84 [${tag}] credit judgement vs the 시장 상태 credit axis`, 'credit', creditWithheld, reg.asOf);
      else check(`v59.84 [${tag}] the credit judgement every reader uses is the 시장 상태 credit axis state`, judgement.state === axis('credit').state, `${judgement.state} vs ${axis('credit').state}`);
      const storyAt = buildMarketStory({ history: at, macroHistory, nowMs: day ? Date.parse(`${day}T23:00:00Z`) : Date.now() });
      const storyCredit = storyAt.checks?.find((row) => row.id === 'credit');
      const storyKind = storyAt.credit?.kind;
      if (storyKind) check(`v59.84 [${tag}] 시장 이야기 credit is 'stress' exactly when the axis is 부담`, (storyKind === 'stress') === (judgement.state === 'burden'), `${storyKind} vs ${judgement.state}`);
      if (storyCredit) check(`v59.84 [${tag}] 시장 이야기 credit sentence is the shared credit reading`, storyCredit.read === creditReading(storyAt.credit.judgement, { cccTail: storyAt.credit.cccTail }), storyCredit.read);
      const reading = creditReading(judgement);
      check(`v59.84 [${tag}] a 부담 from speed never reads as a level "폭"`, judgement.state !== 'burden' || judgement.cause.level || (!/크게 벌어졌|번질 수 있는 폭/.test(reading) && /부담 기준 [\d.]+(?:bp|%) 아래/.test(reading) /* v61.02: the line in bp (credit-units.js) */), reading);
      const chaptersAt = buildMacroChapters({ macroHistory, history: at });
      const creditChapter = (Array.isArray(chaptersAt) ? chaptersAt : chaptersAt?.chapters || []).find((chapter) => chapter.id === 'credit');
      if (creditChapter && !day && creditWithheld) skip(`v59.84 [${tag}] 매크로 신용 장 state vs the 시장 상태 credit axis`, 'credit', creditWithheld, reg.asOf);
      else if (creditChapter && !day) check(`v59.84 [${tag}] 매크로 신용 장 state is the axis state`, creditChapter.state === axis('credit').state, `${creditChapter.state} vs ${axis('credit').state}`);
      if (creditChapter && !day) check(`v59.84 [${tag}] 매크로 신용 장 flip offers no condition that already holds`, !(judgement.state === 'burden' && !judgement.cause.level && /% 아래로 내려오고/.test(creditChapter.flip || '')), creditChapter.flip);
    }
    const chainAt = buildMacroChain({ macro, macroHistory, regime: reg, history: at });
    const nodes = [...(chainAt?.nodes || []), ...(chainAt?.branches || [])];
    for (const id of ['rates', 'credit']) {
      const node = nodes.find((row) => row.id === id); const state = axis(id)?.state;
      if (!node || !state || state === 'unknown' || node.held) continue;
      const expected = state === 'neutral' ? 'flat' : state;
      check(`v59.84 [${tag}] 매크로 연결 상자 ${id} node colours the axis state`, node.impact === expected, `${node.impact} vs axis ${state}`);
    }
    if (axis('rates')?.state !== 'favorable') check(`v59.84 [${tag}] 연결 상자 never says the discount rate is easing while the rates axis is not 양호`, !(chainAt?.links || []).some((link) => /할인율 부담이 줄고/.test(link.plain)), (chainAt?.links || []).map((link) => link.plain).join(' / '));
    const read = buildMarketRead({ history: at, macroHistory, credit: hyAt ? { hyBp: hyAt.level * 100, hyDelta5Bp: hyAt.d5, hyAsOf: hyAt.date } : {}, now: day ? Date.parse(`${day}T23:00:00Z`) : Date.now() });
    const checks = JSON.stringify(read || {});
    if (axis('credit')?.state !== 'favorable') check(`v59.84 [${tag}] no check offers "양호 조건 상실" while credit is not 양호`, !/양호 조건 상실/.test(checks), (checks.match(/[^"]{0,60}양호 조건 상실[^"]{0,20}/) || [''])[0]);
    const shift = participationShift(at);
    const scen = buildMarketScenarios({ history: at, macroHistory }, { regime: reg });
    if (scen?.available && shift.widening && scen.leadership?.break) check(`v59.84 [${tag}] a leadership break with widening participation is read as rotation, not 동반 약세`, scen.transitionTitle === ROTATION_TITLE && scen.scenarios.every((item) => !item.transition || item.transition === ROTATION_TITLE), scen.transitionTitle);
    if (day) {
      check(`v59.84 [${tag}] fixture: participation widened at the 11/6 close (50일선 위 +26.8%p, 동일가중 +7.0%p)`, shift.widening && shift.breadthPp === 26.8 && shift.equalLeadPp === 7, JSON.stringify(shift));
      check(`v59.84 [${tag}] fixture: the 11/6 credit is a 20-session 부담 below the level line`, judgement?.state === 'burden' && judgement.cause.wide20 && !judgement.cause.level, JSON.stringify(judgement?.cause));
    }
  }
  void buildMarketInterpretation;
}

// ── 8b. v59.97: one credit fact, one state, in every state the rule has. Synthetic US sessions with a flat S&P 500 and an
// HY OAS series built for each state; the regime gets the inputs the product passes (level, five-session change, as-of
// date). creditJudgement, the 시장 상태 credit axis and the 매크로 credit chapter must agree, and an HY series three sessions
// behind the S&P close is withheld by the axis (the comparison is skipped with a printed line).
{
  const { RULES } = await load('src/domain/rules/thresholds.js');
  const { isCloseSessionDate } = await load('src/domain/briefing/market-read.js');
  const { creditJudgement } = await load('src/domain/briefing/credit-reading.js');
  const C = RULES.credit;
  const sessions = [];
  for (let ms = Date.parse('2025-01-02T00:00:00Z'); sessions.length < 340; ms += 86400000) {
    const date = new Date(ms).toISOString().slice(0, 10);
    if (isCloseSessionDate(date, 'US')) sessions.push(date);
  }
  const n = sessions.length;
  const base = C.tightBelowBp - 50;
  // A swinging year whose 20-session changes put the record's entry line at its cap, then a calm stretch, so the last
  // 20 sessions decide the state.
  const swing = (i) => base + 40 * Math.sin((2 * Math.PI * i) / 80);
  const calm = (i) => (i < 280 ? swing(i) : base);
  const tail = (i) => i - (n - 20); // 0..19 over the last 20 sessions
  const states = [
    { name: 'favourable (level under the tight line, flat)', bp: (i) => calm(i), want: 'favorable' },
    { name: 'neutral by 20-session widening under the record line', bp: (i) => (tail(i) >= 0 ? base + ((C.widen20dBp + 5) * (tail(i) + 1)) / 20 : calm(i)), want: 'neutral' },
    { name: '부담 by level', bp: (i) => calm(i) + (C.stressAtBp + 10 - base), want: 'burden', cause: 'level' },
    { name: '부담 by five-session speed', bp: (i) => (i >= n - 5 ? base + ((C.widen5dBp + 5) * (i - (n - 6))) / 5 : calm(i)), want: 'burden', cause: 'fast5' },
    { name: '부담 by the 20-session record', bp: (i) => (tail(i) >= 0 ? base + ((C.widen20dBp + 5) * (tail(i) + 1)) / 20 : base), want: 'burden', cause: 'wide20' },
    { name: 'stale (HY three sessions behind the S&P close)', bp: (i) => calm(i), want: 'favorable', hyLag: 3 }
  ];
  const historyRows = sessions.map((date) => ({ date, spx: 6000 }));
  const now = Date.parse(`${sessions.at(-1)}T23:00:00Z`);
  for (const state of states) {
    const observations = sessions.slice(0, n - (state.hyLag || 0)).map((date, i) => [date, Math.round(state.bp(i) * 100) / 10000]);
    const macroHistory = { series: { hyOas: { id: 'hyOas', observations } } };
    const hyNow = oasDelta20Bp(macroHistory, 'hyOas');
    const reg = buildMarketRegime({ history: historyRows, macroHistory, credit: hyNow ? { hyBp: hyNow.level * 100, hyDelta5Bp: hyNow.d5, hyAsOf: hyNow.date } : {}, now });
    const axisState = (reg.axes || []).find((axis) => axis.id === 'credit')?.state;
    const judgement = creditJudgement(macroHistory, hyNow?.date || null);
    const model = buildMacroChapters({ macroHistory, history: historyRows });
    const chapter = (Array.isArray(model) ? model : model?.chapters || []).find((row) => row.id === 'credit');
    check(`v59.97 credit state table [${state.name}]: the judgement is ${state.want}${state.cause ? ` by ${state.cause}` : ''}`,
      judgement?.state === state.want && (!state.cause || judgement.cause?.[state.cause] === true), JSON.stringify(judgement && { state: judgement.state, cause: judgement.cause, hyBp: judgement.hyBp, hy5: judgement.hy5, hy20: judgement.hy20 }));
    const withheld = withheldBy(reg, 'credit', hyNow?.date);
    if (state.hyLag) {
      check(`v59.97 credit state table [${state.name}]: the 시장 상태 axis withholds the HY input`, !!withheld && axisState === 'unknown', `${axisState} ${JSON.stringify(withheld)}`);
      if (withheld) skip(`v59.97 credit state table [${state.name}] judgement and 매크로 chapter vs the axis`, 'credit', withheld, reg.asOf);
      continue;
    }
    check(`v59.97 credit state table [${state.name}]: the 시장 상태 credit axis is the judgement`, !withheld && axisState === judgement?.state, `${axisState} vs ${judgement?.state}`);
    check(`v59.97 credit state table [${state.name}]: the 매크로 credit chapter is the judgement`, chapter?.state === judgement?.state, `${chapter?.state} vs ${judgement?.state}`);
  }
}

// ── 8c. v60.18 (live freeze 11-10): the credit verdict took its level from the data.json snapshot and its 5-session change
// from macro-history, so 오늘 and 매크로 split whenever the two sources sat one observation apart (42 CI failures, 7 h of no
// deploy). On the pinned 11/6 close, with the product's own input builder, the snapshot is put one observation ahead of and
// behind macro-history; the 시장 상태 axis, creditJudgement, the 매크로 credit chapter, tile and chain must read one observation.
{
  const { creditJudgement } = await load('src/domain/briefing/credit-reading.js');
  const { buildMacroRead } = await load('src/domain/macro/macro-read.js');
  const { buildMacroChain } = await load('src/domain/macro/macro-chain.js');
  const { regimeMarketInput } = await load('src/domain/market/interpretation/inputs.js');
  const day = pinned1106.closeDate;
  const now = Date.parse(`${day}T23:00:00Z`);
  const full = pinned1106.macroHistory;
  const obs = full.series.hyOas.observations;
  const behind = { ...full, series: { ...full.series, hyOas: { ...full.series.hyOas, observations: obs.slice(0, -1) } } };
  const snapshotAt = (row, prior) => ({ ...(pinned1106.macro || {}), hyOAS: row[1], _asOf_hyOAS: row[0], hyOASDelta5: row[1] - prior[1] });
  const cases = [
    { name: 'snapshot one observation ahead of macro-history', macroHistory: behind, macro: snapshotAt(obs.at(-1), obs.at(-6)) },
    { name: 'snapshot one observation behind macro-history', macroHistory: full, macro: snapshotAt(obs.at(-2), obs.at(-7)) }
  ];
  for (const { name, macroHistory: mh, macro } of cases) {
    const input = regimeMarketInput({ macro, history: pinnedHistory, macroHistory: mh, nowMs: now });
    const reg = buildMarketRegime(input);
    const axis = (reg.axes || []).find((row) => row.id === 'credit');
    const judgement = creditJudgement(mh, reg.asOf);
    const chapter = (() => { const model = buildMacroChapters({ macroHistory: mh, history: pinnedHistory }); return (Array.isArray(model) ? model : model?.chapters || []).find((row) => row.id === 'credit'); })();
    const tile = buildMacroRead({ macro, macroHistory: mh, regime: reg, history: pinnedHistory }).axes.find((row) => row.id === 'credit');
    const branch = buildMacroChain({ macro, macroHistory: mh, regime: reg, history: pinnedHistory }).branches.find((row) => row.id === 'credit');
    const o = axis?.observation;
    check(`v60.18 [${name}] the credit axis reads one dated observation`, !!o && o.asOf === judgement?.date && Math.round(o.level) === Math.round(judgement.hyBp) && Math.round(o.change5) === Math.round(judgement.hy5), `${JSON.stringify(o)} vs ${JSON.stringify(judgement && { date: judgement.date, hyBp: judgement.hyBp, hy5: judgement.hy5 })}`);
    check(`v60.18 [${name}] 오늘·시장 상태 credit is the 매크로 credit judgement and chapter`, axis?.state === judgement?.state && chapter?.state === judgement?.state, `${axis?.state} / ${judgement?.state} / ${chapter?.state}`);
    check(`v60.18 [${name}] the 매크로 credit tile quotes the axis level`, num(tile?.headline, /하이일드 (\d+)bp/) === Math.round(judgement?.hyBp), `${tile?.headline} vs ${judgement?.hyBp}`);
    check(`v60.18 [${name}] the 매크로 chain quotes the axis 5-session change`, num(branch?.value, /5거래일(?:\([\d/ →]+\))? ([+-−]?\d+)bp/) === Math.round(judgement?.hy5), `${branch?.value} vs ${judgement?.hy5}`);
  }
}

// ── 9. v59.85 (chart review 2026-11-08): one trend vocabulary. The 기술적 분석 index cards, the stock table under them, the
// 종목 page, the screener and the stock chart's chip/areas all read bands.js classifyTrend; on today's files a word is
// never another screen's word for a different state, and an index card says the word the classifier gives its position.
{
  const { classifyTrend, trendKey, bufferedTrend } = await load('src/domain/technical/bands.js');
  const { TREND_WORDS, indexChartReadings, coreStockRows } = await load('src/domain/technical/market-charts.js');
  const { trendOfBars } = await load('src/domain/technical/trend-state.js');
  for (const reading of indexChartReadings(history)) {
    if (!Number.isFinite(reading.ma50) || !Number.isFinite(reading.ma200)) continue;
    const own = classifyTrend({ s50: (reading.close / reading.ma50 - 1) * 100, s200: (reading.close / reading.ma200 - 1) * 100, positionOnly: true });
    check(`v59.85 index card ${reading.field} trend is the shared classifier's`, reading.trend === trendKey(own) && reading.trendWord === own.label, `${reading.trend}/${reading.trendWord} vs ${trendKey(own)}/${own.label}`);
  }
  for (const [s50, s200] of [[10, 22], [-5, 5.5], [-15, -5.6], [5.6, -5], [16.7, 5], [-5.6, -15]]) {
    const t = classifyTrend({ s50, s200, positionOnly: true });
    check(`v59.85 TREND_WORDS.${trendKey(t)} is the classifier's word`, TREND_WORDS[trendKey(t)] === t.label, `${TREND_WORDS[trendKey(t)]} vs ${t.label}`);
  }
  const screenerRows = (() => { try { const file = json('public-data/screener.json'); return Object.entries(file.data || {}).map(([sym, row]) => (row && !Array.isArray(row) ? { ...(file.rowDefaults || {}), ...row, sym } : null)); } catch (_) { return []; } })()
    .map((row) => (Array.isArray(row) ? null : row)).filter((row) => row?.sym);
  const rows = coreStockRows({ screener: { data: Object.fromEntries(screenerRows.map((row) => [row.sym, row])) }, indexWeights: screenerRows.slice(0, 10).map((row, i) => ({ sym: row.sym, weight: 10 - i })) });
  check('v59.85 the stock-table check read screener rows', rows.length >= 5, String(rows.length));
  for (const row of rows) {
    const own = bufferedTrend(screenerRows.find((item) => item.sym === row.sym));
    if (own) check(`v59.85 stock table ${row.sym} says the 종목 page's word`, row.trendWord === own.label, `${row.trendWord} vs ${own.label}`);
  }
  // The chart's bars and a screener row built from the same numbers name one state.
  const bars = Array.from({ length: 260 }, (_, i) => { const c = 100 + Math.sin(i / 9) * 6 + i * 0.05; return { time: `t${i}`, open: c, high: c * 1.012, low: c * 0.988, close: c }; });
  const closes = bars.map((bar) => bar.close), mean = (n) => closes.slice(-n).reduce((a, b) => a + b, 0) / n;
  const row = { pctSma50: (closes.at(-1) / mean(50) - 1) * 100, pctSma200: (closes.at(-1) / mean(200) - 1) * 100, adrPct: bars.slice(-20).reduce((a, b) => a + (b.high - b.low) / b.close * 100, 0) / 20, ret5d: (closes.at(-1) / closes.at(-6) - 1) * 100 };
  check('v59.85 chart bars and the screener row read one trend word', trendOfBars(bars)?.label === bufferedTrend(row)?.label, `${trendOfBars(bars)?.label} vs ${bufferedTrend(row)?.label}`);
}

// ── v60.18: the week of 11/9–11/13 replayed on its own closes (market-close-2026-11-06.json plus
// market-week-2026-11-13.json, the rows and FRED observations published through the 11/13 close). Each axis states its
// level and its recent direction from their own numbers; the 10-year's five-session jump and the CCC leg hold; a
// Saturday clock does not move a Friday verdict; the market-day ledger ranks a cumulative move.
{
  const week = json('architecture/fixtures/market-week-2026-11-13.json');
  const weekRows = [...pinnedHistory.filter((row) => row.date <= '2026-11-06'), ...week.rows];
  const macroThrough = (day) => ({ ...pinned1106.macroHistory, series: Object.fromEntries(Object.entries(pinned1106.macroHistory.series || {}).map(([id, item]) => [id,
    { ...item, observations: [...(item.observations || []), ...(week.macroSeries[id]?.observations || [])].filter((row) => String(Array.isArray(row) ? row[0] : row?.date) <= day) }])) });
  const at = (day, nowIso = `${day}T23:00:00Z`, fredThrough = day) => {
    const mh = macroThrough(fredThrough);
    const hyAt = oasDelta20Bp(mh, 'hyOas', day);
    return buildMarketRegime({ history: weekRows.filter((row) => row.date <= day), macroHistory: mh, credit: hyAt ? { hyBp: hyAt.level * 100, hyDelta5Bp: hyAt.d5, hyAsOf: hyAt.date } : {}, now: Date.parse(nowIso) });
  };
  // An axis carries no sentence — its direction and its reason are evidence rows (AXIS_DIRECTION_LABEL, AXIS_REASON_LABEL).
  const rowOf = (reg, id, label) => [...(reg.axes || []), ...(reg.watchAxes || [])].find((row) => row.id === id)?.evidence?.find(([name]) => name === label)?.[1] || '';
  const dir = (reg, id) => rowOf(reg, id, '최근 흐름 (5거래일)');
  const why = (reg, id) => rowOf(reg, id, '판정 사유');
  const days = { '2026-11-09': at('2026-11-09'), '2026-11-11': at('2026-11-11'), '2026-11-12': at('2026-11-12'), '2026-11-13': at('2026-11-13') };
  // D6: SOXX +7.49% (11/9) and +6.01% (11/11) under its 50-day line, with the S&P 500 also under its line and rebounding
  // (+2.35% on 11/9) — the hero composes both sides from level and direction and says a shared state once; never
  // 약해지고 있다 and never a level state worded as ongoing weakness ("시장 전반 약세도 겹쳤습니다").
  for (const day of ['2026-11-09', '2026-11-11']) {
    const reg = days[day];
    check(`v60.18 D6 [${day}] the hero says the leaders' and the index's shared rebound under the line once`, reg.heroLine === '주도주와 지수 모두 추세선 아래에서 반등 중입니다.', reg.heroLine);
    // The rebound days' direction rows say 반등 for both sides (the D6 sentence check has no sentence left to read).
    for (const id of ['trend', 'leadership']) check(`v60.18 D6 (v60.31 row) [${day}] the ${id} direction row reads the rebound, not a fall`, /반등$/.test(dir(reg, id)), dir(reg, id));
  }
  check('v60.18 D6 (v60.31 row) [11/9] the SOXX direction names the turn and the leg ending today', dir(days['2026-11-09'], 'leadership') === '11/3 155.00 → 11/5 131.90 -14.9%, 이후 이틀 +11.3% 반등', dir(days['2026-11-09'], 'leadership'));
  // A turn more than one day old: the leg from the window's latest extreme is the direction when it is at least a typical
  // day (any number of sessions); a smaller one is a pause after the earlier leg (횡보), never 하락.
  const vol12 = dir(days['2026-11-12'], 'volatility'), vol13 = dir(days['2026-11-13'], 'volatility'), trend13 = dir(days['2026-11-13'], 'trend');
  check('v60.18 D6 (v60.31 row) [11/12] VIX 18.70 a day after the 17.49 low is a pause after the fall, not 하락', /^11\/5 28\.18 → 11\/11 17\.49 -38%, 이후 하루 \+7% 횡보$/.test(vol12), vol12);
  check('v60.18 D6 (v60.31 row) [11/13] VIX 19.30 two up days off the 17.49 low reads 반등', /^11\/6 25\.64 → 11\/11 17\.49 -32%, 이후 이틀 \+10% 반등$/.test(vol13), vol13);
  check('v60.18 D6 (v60.31 row) [11/13] the S&P 500 two down closes off the 11/11 high reads 하락, not 반등', trend13 === '11/6 7,376.86 → 11/11 7,619.38 +3.3%, 이후 이틀 -0.8% 하락', trend13);
  check('v60.18 D6 (v60.31 row) [11/13] SOXX two down closes off the 11/11 high and the hero agree', dir(days['2026-11-13'], 'leadership') === '11/6 136.53 → 11/11 155.40 +13.8%, 이후 이틀 -3.9% 하락'
    && days['2026-11-13'].heroLine === '주도주와 지수 모두 추세선 아래에서 재하락 중입니다.', `${days['2026-11-13'].heroLine} | ${dir(days['2026-11-13'], 'leadership')}`);
  check('v60.18 D6 [11/12] both sides pausing after the rebound are said once', days['2026-11-12'].heroLine === '주도주와 지수 모두 추세선 아래에서 반등이 멈췄습니다.', days['2026-11-12'].heroLine);
  // D8: VIX 17.49 on 11/11 against 16.61 on 11/4, across the 11/5 spike to 28.18 — the base is named and the leg is down.
  const vol11 = `${why(days['2026-11-11'], 'volatility')} | ${dir(days['2026-11-11'], 'volatility')}`;
  check('v60.18 D8 (v60.31 rows) [11/11] the VIX reason names the base it compared with and the direction row the leg ending today', /\(5거래일 전 11\/4 16\.61\)/.test(why(days['2026-11-11'], 'volatility'))
    && dir(days['2026-11-11'], 'volatility') === '11/4 16.61 → 11/5 28.18 +70%, 이후 나흘 -38% 하락', vol11);
  // D1: the year's largest five-session rise in the 10-year is 부담 on its own record (the speed leg), not 방향 없음.
  for (const [day, jump] of [['2026-11-12', 26], ['2026-11-13', 29]]) {
    const rates = (days[day].axes || []).find((row) => row.id === 'rates');
    check(`v60.18 D1 [${day}] the 10-year +${jump}bp in five sessions is 부담 on the speed leg`, rates?.state === 'burden' && rates.shock?.d5 === jump && /^5거래일 급등 \(/.test(why(days[day], 'rates')) /* v60.31 reason row */, `${rates?.state} ${why(days[day], 'rates')}`);
  }
  // D7 (credit): the intraday FRED print of 11/9 HY released the 20-session latch — 부담 to 중립 (the CCC leg), never 양호.
  const before = at('2026-11-10', '2026-11-10T18:00:00Z', '2026-11-06'), after = at('2026-11-10', '2026-11-10T18:30:00Z', '2026-11-09');
  const creditOf = (reg) => (reg.axes || []).find((row) => row.id === 'credit');
  check('v60.18 D7 [11/10] the HY print moves credit one step (부담 → 중립 on the CCC leg)', creditOf(before)?.state === 'burden' && creditOf(after)?.state === 'neutral' && why(after, 'credit') === 'CCC 등급 확대로 양호 제한' /* v60.31 reason row */, `${creditOf(before)?.state} → ${creditOf(after)?.state}: ${why(after, 'credit')}`);
  // D4: a Saturday clock over the same files gives the Friday verdict (the 11/14 count change was the v60.13–14 rule release).
  const saturday = at('2026-11-13', '2026-11-14T10:25:00Z');
  check('v60.18 D4 a Saturday clock does not move the 11/13 verdict', JSON.stringify(saturday.counts) === JSON.stringify(days['2026-11-13'].counts) && saturday.heroLine === days['2026-11-13'].heroLine && saturday.asOf === '2026-11-13',
    `${JSON.stringify(saturday.counts)} vs ${JSON.stringify(days['2026-11-13'].counts)}`);
  // D12: the market-day ledger ranks the 10-year's +29bp week (a +5bp day) by its five-session leg.
  const ledger = buildMarketDay({ history: weekRows, macroHistory: macroThrough('2026-11-13'), nowMs: Date.parse('2026-11-13T23:57:00Z') });
  const tnx = ledger.facts.find((fact) => fact.id === 'price:tnx:2026-11-13');
  check('v60.18 D12 [11/13] the 10-year +29bp week leads the ledger on its cumulative leg', tnx?.rank === 'lead' && tnx.sizedBy === 'week' && tnx.week === 29 && tnx.change === 5, JSON.stringify(tnx && { rank: tnx.rank, m: tnx.materiality, z: tnx.z, zWeek: tnx.zWeek, sizedBy: tnx.sizedBy }));
  const soxx13 = ledger.facts.find((fact) => fact.id === 'price:soxx:2026-11-13');
  check('v60.18 D12 [11/13] a week given back today is not ranked on the week (SOXX +9.4% week, -3.67% day)', soxx13 && soxx13.weekCounts === false && soxx13.sizedBy === 'day', JSON.stringify(soxx13 && { zWeek: soxx13.zWeek, weekCounts: soxx13.weekCounts }));
  const story = buildDayAccount({ ...ledger }).stories?.find((row) => row.kind === 'price' && /10년/.test(row.line || ''));
  if (story) check('v60.18 D12 a week-ranked price story says its five-session leg', /5거래일 \+29bp로 평소 5거래일 변동의 \d\.\d배입니다/.test(story.line), story.line);
}

// ── v60.18: the 오늘 record the static shell paints first against the live code. today-verdict.json
// written by v60.14 (1/4/1) stood beside the v60.16 screen's 1/3/2 with nothing naming the gap. The record carries the
// model that wrote it (scripts/lib/verdict-model.mjs): a different model is named here as STALE-MODEL with both verdicts
// (it converges on the next refresh-data run; producers do not run locally); the same model must give the same verdict
// from the same published inputs at the record's own clock — a difference there is a session or input leak.
// A verdict written before an input was republished is not a same-inputs comparison (the screener lane's deadlock).
{
  const written = { generatedAt: '2026-11-17T21:21:58.253Z', asOf: '2026-11-17', overall: '부담 우세', heroLine: 'x', counts: { favorable: 1, neutral: 2, burden: 3 }, model: 'm' };
  const moved = { ...written, counts: { favorable: 0, neutral: 3, burden: 3 } };
  const newer = inputsNewerThanRecord(written, { 'screener.json': '2026-11-17T22:40:00.000Z' });
  check('v60.26 a screener published after the verdict record is named as a newer input', newer.join() === 'screener.json' && inputsNewerThanRecord(written, { 'screener.json': '2026-11-17T08:38:41.545Z' }).length === 0, newer.join());
  check('v60.26 a different verdict over a newer input is input-newer, and a mismatch when no input is newer',
    verdictRecordStatus(written, moved, 'm', { newerInputs: newer }).status === 'input-newer' && verdictRecordStatus(written, moved, 'm').status === 'mismatch' && verdictRecordStatus(written, written, 'm', { newerInputs: newer }).status === 'match');
}

report();
console.log(`[metric-consistency] OK — 10-year ${ten5}/${ten20}bp and HY ${hy ? `${Math.round(hy.d5)}/${Math.round(hy.value)}` : '—'}bp agree across 시장 상태, 매크로 and 연결해서 보면; day-move, week-ahead, 오늘 and brief rules hold`);
}, 'code'],
['today-verdict-record', async () => {
  const { interpretationFromArtifacts } = await load('scripts/lib/market-interpretation-inputs.mjs');
  const optional = (path) => { try { return json(path); } catch (_) { return null; } };
  const macroHistory = json('public-data/macro-history.json');
  const record = optional('public-data/today-verdict.json');
  if (!record) console.log('[metric-consistency] SKIP today-verdict: no published record');
  else {
    const screener = optional('public-data/screener.json');
    const regime = interpretationFromArtifacts({ data: optional('public-data/data.json'), history: json('public-data/history.json'), macroHistory,
      screener, nowMs: Date.parse(record.generatedAt) }).regime || {};
    const seen = verdictRecordStatus(record, regime, verdictModelFingerprint(), { newerInputs: inputsNewerThanRecord(record, { 'screener.json': screener?.asOf }) });
    if (seen.status === 'input-newer') console.log(`[metric-consistency] INPUT-NEWER today-verdict.json (${record.generatedAt}) predates ${seen.newerInputs.join(', ')} (${screener?.asOf}); the next refresh-data run rewrites it. Published ${seen.published} · live ${seen.live}`);
    else if (seen.status === 'stale-model') console.log(`[metric-consistency] STALE-MODEL today-verdict.json (${record.generatedAt}) was written by ${seen.model || 'an unstamped pre-v60.18 model'}; live code is ${seen.liveModel}. Published ${seen.published} · live ${seen.live}${seen.same ? ' (same verdict)' : ''} — the next refresh-data run rewrites it`);
    else check('v60.18 today-verdict.json matches the live code on the published inputs (same model, same verdict)', seen.status === 'match', `published ${seen.published} · live ${seen.live}`);
  }
  report();
  console.log('[metric-consistency] OK — today-verdict.json');
}, 'data'],
]);
