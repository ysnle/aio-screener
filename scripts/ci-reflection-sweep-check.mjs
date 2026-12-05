#!/usr/bin/env node
// v60.85 (owner 2026-12-01: "is the latest market state reflected on every screen, for every company, in any market
// state"): the audits of that question were samples — one clock time, about twelve symbols — and kept finding two defect
// classes: one fact printed by two readers from two sources or sessions, and a reader that goes stale or wrong at a
// certain clock state (after a report time, the morning after a US close before the KR close, month turn, weekend,
// holiday). This sweep makes the answer a count: N symbols x M facts x K clock states checked, V violations.
//
// Three axes, all enumerated from data and registries:
//   UNIVERSE  every symbol of the canonical screener rows (US and KR) and every symbol of a per-symbol artifact
//             (scripts/lib/reflection-universe.mjs), with a coverage table per artifact;
//   CLOCK     instants built from the market calendar table and the earnings calendar's report sessions
//             (scripts/lib/reflection-clock.mjs): US pre/regular/after/evening/overnight, KR pre/regular/post, the hour
//             after each report session, Saturday, Sunday, the next NYSE and KRX holidays, the month/quarter/year turn,
//             the two US DST switch weeks;
//   READERS   the pure readers the 종목 screen, 재무 공시, the chat tools and 시장 상태/매크로 print from, imported by path
//             (never copied), each driven with the clock point as both its `nowMs` and the process wall clock.
// Invariants I1–I7 (see INVARIANTS) are counted per cell with up to five examples each.
//
// Data: the pinned browser fixture (architecture/browser-data-fixture.json, read through reflection-browser-plan.mjs
// fixtureDataRoot: materialized into the temp dir, or installed over public-data/ as CI does), so the clock matrix is the
// pin's (the data day comes from the data) and a data refresh cannot turn a source push red; `--live` reads the working
// tree's public-data/ instead (the owner's daily report, a check of today's data). The watchdog judges live data.
//
// Exit: structural violations that do not depend on today's data values fail (a reader throws or fails to load, text
// garbage, a reader that reads the wall clock although it is given nowMs), and so does any rule the baseline lists under
// `mustBeZero` (readers disagreeing with each other or with a recomputation: a code defect on any data). The other
// counts are held to the ratchet scripts/reflection-sweep-baseline.json (per rule, the most allowed) and fail only when
// a count rises on the data the baseline names (`data`, the pinned commit, screen-structure.mjs sameBaselineData); on
// any other data a rise is reported, not failed.
//   node scripts/ci-reflection-sweep-check.mjs [--report] [--update-baseline] [--live] [--json <file>] [--full] [--verbose]
//   --report           print everything, never fail
//   --update-baseline  rewrite the ratchet from this run's counts (refused on data other than the pinned fixture)
//   --live             read the working tree's public-data/ instead of the pinned fixture
//   --full             heavy readers on the whole universe at every clock point (slow; default: whole universe at
//                      three clock points, the stratified sample at all of them); the DOM tier at every clock point
//   --daily <file>     write the owner's daily Korean report (markdown) as well
//   --replay <n>       also replay n data commits (scripts/lib/reflection-replay.mjs): each commit's public-data/, its own
//                      commit time as the clock, the stratified sample and the DOM tier; violations by session phase
//   --no-dom           skip the DOM tier (scripts/lib/reflection-dom.mjs)
//
// v60.85 second pass (owner 2026-12-01: every block of every route, folds, tabs, period switches, hover text, the
// per-screen AI reading and the chat surfaces inside the sweep): the DOM tier boots the whole app runtime in node against
// the real shell and data at the core clocks, in child processes beside the symbol sweep, and reads every block's text;
// a fact extractor (scripts/lib/reflection-facts.mjs) turns rendered text, packet lines and the chat's close-basis
// context into (subject, measure, window, value, date) and I8 compares every pair on a route. I9 (truthful absence) and
// the capability matrix (scripts/lib/reflection-coverage.mjs) answer "does every company get its data, and what does a
// screen say when it does not". Blocks the node runtime cannot read are written to scripts/reflection-sweep-uncovered.json.
import { existsSync, readFileSync, writeFileSync, mkdirSync, rmSync, openSync, closeSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { createFactExtractor, factKey, comparePair } from './lib/reflection-facts.mjs';
import { parseHtmlInto, blocksOf } from './lib/reflection-dom.mjs';
import { createFakeDocument } from './lib/fake-dom.mjs';
import { capabilityMatrix, CAPABILITIES, absenceVerdict, ABSENT_WORDS } from './lib/reflection-coverage.mjs';
import { dataCommits, sampleCommits, phaseOf, extractAt, replayContractFailure } from './lib/reflection-replay.mjs';
import { repoRoot as root, walkFiles } from './lib/repo-fs.mjs';
import { routeBlocks, sourceOf, lineOf } from './lib/reflection-routes.mjs';
import { readThemeMap, readKrThemeMap } from './lib/classic-registries.mjs';
import { loadArtifacts, perSymbolArtifacts, coverageTable, issuerKey, slashDay, dayOf } from './lib/reflection-universe.mjs';
import { buildClockMatrix, openDayOracle, sessionsAfter, reportPassedMs, zonedDate, zonedInstant, addDays, ZONE } from './lib/reflection-clock.mjs';
import { fixtureDataRoot } from './lib/reflection-browser-plan.mjs';
import { sameBaselineData } from './lib/screen-structure.mjs';

const started = Date.now();
const argv = process.argv.slice(2);
const flag = (name) => argv.includes(name);
const REPORT = flag('--report');
const UPDATE = flag('--update-baseline');
const FULL = flag('--full');
const VERBOSE = flag('--verbose');
const jsonOut = argv.includes('--json') ? argv[argv.indexOf('--json') + 1] : null;
const valueOf = (name) => (argv.includes(name) ? argv[argv.indexOf(name) + 1] : null);
const DAILY = valueOf('--daily');
const REPLAY_N = valueOf('--replay') ? Math.max(1, Number(valueOf('--replay')) || 0) : 0;
// A replay child: one commit's data directory and its commit time (the parent runs one per sampled commit).
const REPLAY_DIR = valueOf('--replay-child');
const REPLAY_CLOCK = valueOf('--clock') ? Number(valueOf('--clock')) : null;
const REPLAY_PHASE = valueOf('--phase');
const NO_DOM = flag('--no-dom');
const LIVE = flag('--live');
const BASELINE = join(root, 'scripts/reflection-sweep-baseline.json');
// The data this run reads and its identity: a replay child its commit's directory; --live the working tree; otherwise
// the pinned fixture (sha set), or the working tree with sha null when the pin is not in this clone.
const DATA = REPLAY_DIR ? { dir: REPLAY_DIR, sha: null, note: `replay ${REPLAY_DIR}` }
  : LIVE ? { dir: join(root, 'public-data'), sha: null, note: 'working-tree public-data (--live)' }
  : fixtureDataRoot({ log: (line) => console.log(line) });
const DATA_DIR = DATA.dir;
const DAY = 86400000;

// ---- readers, imported by path; a module that does not load is a structural violation, reported, never patched ----
const loadErrors = [];
async function load(rel) {
  try { return await import(pathToFileURL(join(root, rel)).href); } catch (error) { loadErrors.push(`${rel}: ${String(error?.message || error).split('\n')[0]}`); return {}; }
}
const M = {
  calendar: await load('src/domain/market/session/market-calendar.js'),
  expand: await load('src/data/screener-extended.js'),
  historyRows: await load('src/domain/market/indices/history-rows.js'),
  freshness: await load('src/data/contracts/artifact-freshness.js'),
  schedule: await load('src/domain/briefing/schedule.js'),
  earningsSchedule: existsSync(join(root, 'src/domain/fundamental/earnings-schedule.js')) ? await load('src/domain/fundamental/earnings-schedule.js') : {},
  leader: await load('src/domain/briefing/leader-earnings.js'),
  analysis: await load('src/domain/fundamental/analysis-read.js'),
  consensus: await load('src/domain/fundamental/consensus-read.js'),
  pageClose: await load('src/domain/market/session/page-close.js'),
  reportTie: await load('src/domain/entity/stock-report-tie.js'),
  earningsTie: await load('src/domain/entity/stock-earnings-tie.js'),
  sessionTie: await load('src/domain/entity/stock-session-tie.js'),
  primaryTheme: await load('src/domain/entity/primary-theme.js'),
  story: await load('src/domain/entity/company-story.js'),
  companyAnalysis: await load('src/domain/entity/company-analysis.js'),
  companyComponent: await load('src/ui/components/company-analysis.js'),
  businessProfiles: await load('src/domain/entity/business-profiles.js'),
  fiscalRead: await load('src/domain/fundamental/fiscal-read.js'),
  korea: await load('src/domain/market/korea/korea-participation.js'),
  subject: await load('src/ai/reading/subject-reading.js'),
  krFacts: await load('src/ai/context/kr-stock-facts.js'),
  earningsProvider: existsSync(join(root, 'src/data/providers/earnings.js')) ? await load('src/data/providers/earnings.js') : {},
  dividend: await load('src/domain/screener/dividend-text.js'),
  marketStory: await load('src/domain/market/story/market-story.js'),
  marketRead: await load('src/domain/briefing/market-read.js'),
  macroChapters: await load('src/domain/macro/macro-chapters.js'),
  ratesFx: await load('src/domain/macro/rates-fx.js'),
  volatility: await load('src/domain/macro/volatility.js'),
  bridge: await load('src/domain/market/session/session-bridge.js')
};
const V = {
  claim: await load('scripts/lib/claim-validate.mjs'),
  facts: await load('scripts/lib/claim-facts.mjs')
};
const fn = (mod, name) => (typeof mod?.[name] === 'function' ? mod[name] : null);

// The one next-report finder: earnings-schedule.js nextEarningsFor once it exists, else leader-earnings.js nextEarnings.
const FINDER = fn(M.earningsSchedule, 'nextEarningsFor')
  ? { file: 'src/domain/fundamental/earnings-schedule.js nextEarningsFor', run: (cal, sym, o) => M.earningsSchedule.nextEarningsFor(cal, sym, o) }
  : { file: 'src/domain/briefing/leader-earnings.js nextEarnings', run: (cal, sym, o) => M.leader.nextEarnings(cal, sym, o) };
// The chat consensus tool's next-report line (src/ai/tools/stock-tools.js) is read by behaviour: the DOM tier runs the tool
// on its booted root and its printed date is compared with the finder (I1 "chat consensus tool next report = finder").
const REPORT_CLOCK = M.schedule.EARNINGS_FILTER_CLOCK || { bmo: [8, 0], amc: [16, 5] };
// Every call of buildEarningsSchedule in src, with whether it hands over the consensus row (the last report then is the
// later of the consensus date and the brief; without it, the brief alone).
const callText = (source, at) => { let depth = 0; let i = source.indexOf('(', at); const start = i; for (; i < source.length; i += 1) { if (source[i] === '(') depth += 1; else if (source[i] === ')' && --depth === 0) break; } return source.slice(start, i + 1); };
const SCHEDULE_CALLS = walkFiles('src', { exts: ['.js'] }).flatMap((file) => {
  const source = readFileSync(join(root, file), 'utf8');
  return [...source.matchAll(/\bbuildEarningsSchedule\s*\(/g)].filter((m) => !/function\s+$/.test(source.slice(Math.max(0, m.index - 12), m.index)))
    .map((m) => ({ file, line: source.slice(0, m.index).split('\n').length, consensus: /\bconsensus\b/.test(callText(source, m.index)) }));
});
const SCHEDULE_FULL = 'analysis-read.js buildEarningsSchedule (with consensus)';
const SCHEDULE_NO_CONSENSUS = 'analysis-read.js buildEarningsSchedule (call without consensus)';
// Reader label → the module and function a block must import and call to be driven by it (I8), and for the schedule the
// call shape. Labels are the ones the sweep's readers report under.
const READER_DEF = {
  [FINDER.file]: { module: FINDER.file.split(' ')[0], fn: FINDER.file.split(' ')[1] },
  [SCHEDULE_FULL]: { module: 'src/domain/fundamental/analysis-read.js', fn: 'buildEarningsSchedule', consensus: true },
  [SCHEDULE_NO_CONSENSUS]: { module: 'src/domain/fundamental/analysis-read.js', fn: 'buildEarningsSchedule', consensus: false },
  'stock-earnings-tie.js stockEarningsTie': { module: 'src/domain/entity/stock-earnings-tie.js', fn: 'stockEarningsTie' },
  'consensus-read.js buildConsensusPoint': { module: 'src/domain/fundamental/consensus-read.js', fn: 'buildConsensusPoint' },
  'company-analysis.js keyMetricsLine': { module: 'src/ui/components/company-analysis.js', fn: 'keyMetricsLine' },
  'kr-stock-facts.js krFundamentalsText': { module: 'src/ai/context/kr-stock-facts.js', fn: 'krFundamentalsText' },
  'stock-report-tie.js stockReportTie': { module: 'src/domain/entity/stock-report-tie.js', fn: 'stockReportTie' },
  'company-story.js storyFreshness': { module: 'src/domain/entity/company-story.js', fn: 'storyFreshness' },
  'company-analysis.js buildCompanyAnalysis': { module: 'src/domain/entity/company-analysis.js', fn: 'buildCompanyAnalysis' },
  'subject-reading.js buildSubjectPacket(stock)': { module: 'src/ai/reading/subject-reading.js', fn: 'buildSubjectPacket' },
  'stock-session-tie.js stockSessionTie': { module: 'src/domain/entity/stock-session-tie.js', fn: 'stockSessionTie' },
  'market-story.js buildMarketStory': { module: 'src/domain/market/story/market-story.js', fn: 'buildMarketStory' },
  'market-story.js buildMarketOpening': { module: 'src/domain/market/story/market-story.js', fn: 'buildMarketOpening' },
  'market-read.js buildMarketRead': { module: 'src/domain/briefing/market-read.js', fn: 'buildMarketRead' },
  'market-read.js koreaMoveRecord': { module: 'src/domain/briefing/market-read.js', fn: 'koreaMoveRecord' },
  'macro-chapters.js buildMacroChapters': { module: 'src/domain/macro/macro-chapters.js', fn: 'buildMacroChapters' },
  'session-bridge.js buildSessionBridge': { module: 'src/domain/market/session/session-bridge.js', fn: 'buildSessionBridge' },
  'leader-earnings.js leaderAheadItems': { module: 'src/domain/briefing/leader-earnings.js', fn: 'leaderAheadItems' },
  'rates-fx.js buildRatesFx': { module: 'src/domain/macro/rates-fx.js', fn: 'buildRatesFx' },
  'volatility.js volatilityChapter': { module: 'src/domain/macro/volatility.js', fn: 'volatilityChapter' }
};
// The routes' blocks and chat surfaces, each with the readers that drive it (none: not covered).
const ROUTES = routeBlocks();
const ROUTE_TABLE = {};
for (const [route, { blocks, chat }] of Object.entries(ROUTES)) {
  ROUTE_TABLE[route] = [...blocks.map((b) => ({ ...b, kind: 'block' })), ...chat.map((c) => ({ ...c, kind: 'chat' }))].map((block) => {
    const source = sourceOf(block.file);
    const readers = Object.entries(READER_DEF).filter(([, def]) => (block.readers.includes(def.module) || block.file === def.module) && new RegExp(`\\b${def.fn}\\s*\\(`).test(source)
      && (def.consensus == null || SCHEDULE_CALLS.some((c) => c.file === block.file && c.consensus === def.consensus))).map(([label]) => label);
    return { ...block, driven: readers, lines: Object.fromEntries(readers.map((label) => [label, lineOf(block.file, READER_DEF[label].fn)])) };
  });
}
const HOUR_OF_LABEL = { '장 시작 전': 'bmo', '장 마감 후': 'amc', '장중': 'dmh' };

// ---- wall clock: every reader runs with the process clock at the cell's instant ----
const RealDate = Date;
function withWallClock(ms, run) {
  const offset = ms - RealDate.now();
  function Shifted(...args) {
    if (!new.target) return new RealDate(RealDate.now() + offset).toString();
    return Reflect.construct(RealDate, args.length ? args : [RealDate.now() + offset], new.target);
  }
  Object.setPrototypeOf(Shifted, RealDate);
  Shifted.prototype = RealDate.prototype;
  Shifted.now = () => RealDate.now() + offset;
  Shifted.parse = RealDate.parse; Shifted.UTC = RealDate.UTC;
  globalThis.Date = Shifted;
  try { return run(); } finally { globalThis.Date = RealDate; }
}

// ---- data ----
const A = loadArtifacts({ expand: M.expand, readHistoryRows: M.historyRows.readHistoryRows, readThemeMap, readKrThemeMap, dataDir: DATA_DIR });
const calendar = A.calendar;
const briefsArtifact = A.briefs;
const briefs = Array.isArray(briefsArtifact?.briefs) ? briefsArtifact.briefs : [];
const rowList = Object.entries(A.coreRows).map(([sym, row]) => ({ ...row, sym: row.sym || sym }));
const rowsByKey = new Map();
for (const [sym, row] of Object.entries(A.extendedRows)) rowsByKey.set(issuerKey(sym), { ...row, sym: row.sym || sym, _source: 'extended' });
for (const row of rowList) rowsByKey.set(issuerKey(row.sym), { ...row, _source: 'core' });
const consensusRows = A.consensus?.rows || {};
const secRows = A.secSummary?.data || {};
const secDefaults = A.secSummary?.recordDefaults || {};
const profileByKey = new Map(Object.values(A.profiles).filter(Boolean).map((profile) => [issuerKey(profile.symbol), profile]));
const sicOf = (sym) => { const n = Number(String(A.fiscal?.issuerSic?.[sym] || '').split('|')[0]); return Number.isFinite(n) && n > 0 ? n : null; };

// The instant the screener artifact was written (its asOf); a row cannot hold a session completed after it.
const SCREENER_WRITTEN_MS = Date.parse(A.screener?.asOf || '') || 0;
const completedWhenWritten = (market, t, writtenMs = SCREENER_WRITTEN_MS) => M.calendar.latestCompletedSession?.(market, Math.max(t, writtenMs))?.date || null;
const dataDay = zonedDate(Math.max(...[A.screener?.asOf, calendar?.generatedAt, briefsArtifact?.generatedAt, A.consensus?.generatedAt].map((v) => Date.parse(v || '')).filter(Number.isFinite)), ZONE.US);
const registry = M.calendar.MARKET_CALENDAR_REGISTRY;
const isOpen = openDayOracle(registry);
const reportSessions = [...Object.values(calendar?.upcoming || {}).map((v) => String(v).split('|')), ...(calendar?.earnings || []).map((r) => [r.date, r.hour])]
  .filter(([d, h]) => /^\d{4}-\d{2}-\d{2}$/.test(d || '') && (h === 'bmo' || h === 'amc'));
// A replay child runs at its commit's own instant only: the data as it stood then, the clock as it was then.
const CLOCKS = REPLAY_CLOCK != null ? [{ id: `replay ${REPLAY_PHASE || ''}`.trim(), label: `commit time ${new Date(REPLAY_CLOCK).toISOString()} (${REPLAY_PHASE || '?'})`, ms: REPLAY_CLOCK, group: 'replay' }]
  : buildClockMatrix({ baseDay: dataDay, registry, reportSessions, reportClock: REPORT_CLOCK });
const CORE_CLOCKS = new Set(REPLAY_CLOCK != null ? CLOCKS.map((c) => c.id) : CLOCKS.filter((c) => /us-after|kr-pre|sunday/.test(c.id)).map((c) => c.id));

// ---- universe ----
const artifacts = perSymbolArtifacts(A, { freshness: M.freshness.ARTIFACT_FRESHNESS || {} });
const universeKeys = new Set(Object.keys(A.coreRows).map(issuerKey));
const coverage = coverageTable(artifacts, { universeKeys, dataDay });
const sweepKeys = new Map(); // key → a raw spelling
for (const artifact of artifacts) for (const [key, entry] of artifact.entries) if (!sweepKeys.has(key) && !/\?$/.test(key)) sweepKeys.set(key, String(entry.raw).split('|')[0]);
for (const sym of Object.keys(A.coreRows)) sweepKeys.set(issuerKey(sym), sym);
const isKr = (sym) => /\.K[SQ]$/.test(sym);
// A listing on another exchange (8035.T, 2454.TW): neither the US nor the KR calendar is its own.
const isForeign = (sym) => /\.[A-Z]{1,3}$/.test(sym) && !isKr(sym) && !/^[A-Z]+\.[A-Z]$/.test(sym);
const finiteOrNull = (value) => (value == null || value === '' || !Number.isFinite(Number(value)) ? null : Number(value));
const listing = new Map();
if (A.usListings?.columns) { const c = A.usListings.columns; c.sym.forEach((sym, i) => listing.set(issuerKey(sym), { exch: c.exch[i], etf: c.etf[i] === '1' })); }

// The newest report day each artifact holds for a symbol, as of an instant (only what was knowable then).
const recentlyReported = new Map((calendar?.largeCapCoverage?.recentlyReported || []).map((r) => [issuerKey(r.symbol), r.date]));
const calendarRowsByKey = new Map();
for (const row of calendar?.earnings || []) { const key = issuerKey(row.symbol); if (!calendarRowsByKey.has(key)) calendarRowsByKey.set(key, []); calendarRowsByKey.get(key).push(row); }
const briefsByKey = new Map();
for (const brief of briefs) { if (brief?.kind !== 'earnings') continue; const key = issuerKey(brief.symbol); if (!briefsByKey.has(key)) briefsByKey.set(key, []); briefsByKey.get(key).push(brief); }
const reported = (row) => [row?.epsActual, row?.revenueActual].some((v) => v != null && v !== '' && Number.isFinite(Number(v)));
function newestReport(key, sym, t) {
  const today = zonedDate(t, ZONE.US);
  const out = [];
  const est = consensusRows[sym] || consensusRows[key];
  const cday = slashDay(est?.trailing?.lastReportedAt);
  // The provider's day is a report unless the calendar still lists a result-less report 4–44 days after it that has not
  // been past for more than 5 days (v60.85 product rule, consensus-read.js consensusReportDay; recomputed here): ZS's
  // and CRWD's 11/23 against their 12/2 and 12/1 listings. A brief, calendar result or 8-K day within 3 days confirms it.
  const span = (a, b) => (Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000;
  const listed = [...(calendarRowsByKey.get(key) || []).filter((row) => !reported(row)).map((row) => row.date), String(calendar?.upcoming?.[key] ?? calendar?.upcoming?.[sym] ?? '').split('|')[0]]
    .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d || '') && span(d, zonedDate(t, 'UTC')) <= 5);
  const confirmedDays = [...(calendarRowsByKey.get(key) || []).filter(reported).map((row) => row.date), recentlyReported.get(key), ...(briefsByKey.get(key) || []).map((b) => dayOf(b.eventDate))].filter(Boolean);
  const contradicted = cday && !confirmedDays.some((d) => Math.abs(span(cday, d)) <= 3) && listed.some((d) => span(cday, d) > 3 && span(cday, d) < 45);
  if (cday && !contradicted && cday <= today && Date.parse(est?.asOf || '') <= t) out.push(['consensus lastReportedAt', cday]);
  for (const row of calendarRowsByKey.get(key) || []) if (reported(row) && row.date <= today) out.push(['calendar actuals', row.date]);
  const rr = recentlyReported.get(key); if (rr && rr <= today) out.push(['calendar recentlyReported', rr]);
  for (const brief of briefsByKey.get(key) || []) { const d = dayOf(brief.eventDate); if (d && d <= today && !(Date.parse(brief.publishedAt || '') > t)) out.push(['event brief', d]); }
  // SEC 8-K item 2.02 is not used: issuers file it for monthly or preliminary figures too (EXPD 11-12 and 11-18 after its
  // 11-03 quarter), so it does not prove a quarterly report.
  return out.sort((a, b) => a[1].localeCompare(b[1])).at(-1) || null;
}
// Future reports the calendar holds, as of an instant: not reported, not on or before the newest report, not passed.
function futureReports(key, t, lastDay) {
  const items = [];
  const up = String(calendar?.upcoming?.[key] ?? calendar?.upcoming?.[key.replace(/-/g, '.')] ?? '').split('|');
  if (/^\d{4}-\d{2}-\d{2}$/.test(up[0] || '')) items.push({ date: up[0], hour: up[1] || null, source: 'upcoming' });
  const rows = calendarRowsByKey.get(key) || [];
  for (const row of rows) if (!reported(row)) items.push({ date: row.date, hour: row.hour || null, source: 'week' });
  const done = new Set(rows.filter(reported).map((row) => row.date));
  return items.filter((item) => !done.has(item.date) && !(lastDay && item.date <= lastDay) && reportPassedMs(item.date, item.hour, REPORT_CLOCK) > t)
    .sort((a, b) => a.date.localeCompare(b.date));
}
function latestFiscalYear(sym, t) {
  const out = [];
  const sec = secRows[sym];
  if (sec?.fiscalPeriodEnd && !(Date.parse(sec.acceptedAt || sec.filedAt || '') > t)) out.push(['sec-fundamentals-summary', sec.fiscalPeriodEnd]);
  const annual = String(A.fiscal?.data?.[sym] || '').split(';').map((p) => p.split(':')[0]).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort().at(-1);
  if (annual) out.push(['sec-fiscal-history', annual]);
  return out.sort((a, b) => a[1].localeCompare(b[1])).at(-1) || null;
}

// ---- invariants: counts, examples ----
const INVARIANTS = {
  I1: 'one fact, one value (readers agree or carry different basis labels)',
  I2: 'no stale-behind (a printed date is not older than the newest one another artifact holds)',
  I3: 'no false 없음 (no empty/미확정 fallback while an artifact holds the material)',
  I4: 'own-market session (a field carries its own market\'s last session; a "X 종가" label names a completed session)',
  I5: 'clock monotonicity and clean text (upcoming items expire, day words match the clock, no garbage)',
  I6: 'window truth (each leg of a stated window recomputed from the raw series)',
  I7: 'text/number agreement (claims against recomputed facts)',
  I8: 'one page, one basis (a fact two blocks or AI surfaces of one route print agrees in value and date)',
  I9: 'truthful absence (a capability a symbol lacks reads "없음" with a reason, never a silent blank or another value)',
  R: 'rendered screens (a block renderer throws in the booted runtime; data-dependent, ratcheted)',
  S: 'structural (reader load failure, throw, wall-clock read despite nowMs)'
};
const STRUCTURAL = new Set(['S:load', 'S:throw', 'S:wall-clock', 'I5:garbage']);
// Rules that compare readers with each other or with a recomputation from the same data: a violation is a code defect
// on any data, so --update-baseline lists them under `mustBeZero` once they are at zero. A KR weight row and the
// screener's RS benchmark field are producer data, judged by the ratchet like the other data-dependent rules.
const ZERO_ON_ANY_DATA = (id) => /^I[567]:/.test(id) || (/^I1:/.test(id) && !/KR weight row|screener RS benchmark/.test(id));
const tally = new Map(); // `${inv}:${rule}` → { inv, rule, reader, cells, violations, examples, symbols:Set }
const cell = (inv, rule, reader) => {
  const id = `${inv}:${rule}`;
  if (!tally.has(id)) tally.set(id, { inv, rule, readers: new Set(), cells: 0, violations: 0, examples: [], symbols: new Set(), clocks: new Map() });
  const entry = tally.get(id);
  if (reader) entry.readers.add(reader);
  return entry;
};
function check(inv, rule, reader, ok, example) {
  const entry = cell(inv, rule, reader);
  entry.cells += 1;
  if (ok) return;
  entry.violations += 1;
  if (example?.symbol) entry.symbols.add(example.symbol);
  if (example?.clock) entry.clocks.set(example.clock, (entry.clocks.get(example.clock) || 0) + 1);
  if (entry.examples.length < 5) entry.examples.push(example);}

// I5 text garbage: on display text (a string with Hangul), never on machine fields.
const GARBAGE = [
  [/\bNaN\b/, 'NaN'], [/\bundefined\b/, 'undefined'], [/Invalid Date/, 'Invalid Date'], [/\[object Object\]/, '[object Object]'],
  [/(?<![A-Za-z])null(?![A-Za-z])/, 'null'], [/\d{4}-\d{2}-\d{2}\|(?:bmo|amc|dmh)?/, 'raw machine date|hour'],
  // A date slot left empty leaves the word, a space, then the end or punctuation ("다음 실적 .", "실적 발표 ,").
  [/(?:실적 발표|다음 실적|발표 예정:?)\s+(?:$|[,.;)·])/, 'empty date slot'],
  [/\(\s*\)/, 'empty parentheses'], [/\d+\/\d+\(\)/, 'date with empty weekday']
];
const HANGUL = /[가-힣]/;
function textsOf(value, out = [], depth = 0) {
  if (depth > 8 || value == null) return out;
  if (typeof value === 'string') { if (HANGUL.test(value)) out.push(value); return out; }
  if (Array.isArray(value)) { for (const item of value) textsOf(item, out, depth + 1); return out; }
  if (typeof value === 'object') for (const [key, item] of Object.entries(value)) if (key !== 'claims' && key !== 'sources') textsOf(item, out, depth + 1);
  return out;
}
const saidsOf = (value, out = [], depth = 0) => {
  if (depth > 8 || value == null || typeof value !== 'object') return out;
  if (typeof value.text === 'string' && Array.isArray(value.claims) && value.claims.length) out.push({ text: value.text, claims: value.claims });
  for (const [key, item] of Object.entries(value)) if (key !== 'claims') saidsOf(item, out, depth + 1);
  return out;
};
function textChecks(reader, texts, where) {
  for (const text of texts) for (const [re, name] of GARBAGE) check('I5', 'garbage', reader, !re.test(text), re.test(text) ? { ...where, reader, what: name, text: text.slice(0, 160) } : null);
}
// I4 label: a "M/D 종가" names a session that was complete at the clock point (either market's).
const CLOSE_LABEL = /(?<![\d/])(\d{1,2})\/(\d{1,2})(?:\([월화수목금토일]\))?\s*종가/g;
function closeLabelChecks(reader, texts, t, where) {
  const us = M.calendar.latestCompletedSession?.('US', t)?.date, kr = M.calendar.latestCompletedSession?.('KR', t)?.date;
  const newest = [us, kr].filter(Boolean).sort().at(-1);
  if (!newest) return;
  for (const text of texts) for (const m of text.matchAll(CLOSE_LABEL)) {
    // The label has no year: the year that puts it nearest the data day (a label names data, not the clock).
    const md = `${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}`;
    const y = Number(dataDay.slice(0, 4));
    const date = [y - 1, y, y + 1].map((yy) => `${yy}-${md}`).sort((a, b) => Math.abs(Date.parse(a) - Date.parse(dataDay)) - Math.abs(Date.parse(b) - Date.parse(dataDay)))[0];
    check('I4', 'close-label-future-session', reader, date <= newest, { ...where, reader, label: m[0], completedThrough: newest, text: text.slice(0, 140) });
  }
}
function claimChecks(reader, saids, facts, where) {
  if (!fn(V.claim, 'saidIssues')) return;
  for (const said of saids) {
    let issues = [];
    try { issues = V.claim.saidIssues(said, facts).filter(V.claim.isClaimError); } catch (error) { issues = [{ check: 'threw', message: String(error?.message || error) }]; }
    // e-label (a printed figure without its claim) is the replay gate's; here only the figure's agreement counts.
    issues = issues.filter((issue) => issue.check !== 'e-label' && issue.check !== 'f-asof');
    const first = issues[0];
    check('I7', first ? `claim ${first.check}` : 'claims agree with recomputed facts', reader, !first,
      first ? { ...where, reader, issue: `${first.check}: ${String(first.message || first.detail || first.reason || JSON.stringify(first)).slice(0, 180)}`, text: said.text.slice(0, 140) } : null);
  }
}
// Time per reader (printed with --verbose), so the budget names the reader that costs it.
const readerMs = new Map();
function run(reader, where, body) {
  const t0 = performance.now();
  try { return body(); } catch (error) {
    check('S', 'throw', reader, false, { ...where, reader, error: String(error?.stack || error).split('\n').slice(0, 2).join(' | ').slice(0, 240) });
    return undefined;
  } finally { readerMs.set(reader, (readerMs.get(reader) || 0) + performance.now() - t0); }
}

// ---- per-symbol readers ----
const MD = (iso) => (iso ? `${Number(iso.slice(5, 7))}/${Number(iso.slice(8, 10))}` : null);
const num = (text, re) => { const m = re.exec(String(text || '')); return m ? Number(m[1].replace(/,/g, '')) : null; };
const allThemes = [...(A.themeMap || []), ...(fn(M.korea, 'koreanThemeGroups') ? M.korea.koreanThemeGroups(A.krThemeMap || {}, rowList) : [])];
const fiscalCache = new Map();
const parsedFiscal = (sym) => { if (!fiscalCache.has(sym)) fiscalCache.set(sym, fn(M.fiscalRead, 'parseFiscalHistory') && A.fiscal?.data?.[sym] ? M.fiscalRead.parseFiscalHistory(A.fiscal.data[sym]) : []); return fiscalCache.get(sym); };

/** Clock-dependent readers of one symbol at one instant: facts, texts and presented upcoming items, per reader. */
function symbolReaders(ctx, { heavy }) {
  const { sym, key, row, estimate, profile, t } = ctx;
  const out = [];
  const reportDay = run('stock-report-tie latestReportDay', ctx.where, () => M.reportTie.latestReportDay(briefsArtifact, sym, { nowMs: t }));
  if (!isKr(sym)) {
    const next = run(FINDER.file, ctx.where, () => FINDER.run(calendar, sym, { nowMs: t, reportDay }));
    out.push({ reader: FINDER.file, facts: { nextEarnings: next ? { date: next.date, hour: next.hour ?? next.session ?? null } : null }, upcoming: next ? [{ date: next.date, hour: next.hour ?? next.session ?? null }] : [], texts: [] });
    // Two call shapes exist in src (SCHEDULE_CALLS): with the consensus row, and without it (the last report then comes
    // from the brief alone). Each is driven as its call sites call it.
    for (const [label, consensus] of [[SCHEDULE_FULL, estimate], [SCHEDULE_NO_CONSENSUS, null]]) {
      if (consensus === null && !SCHEDULE_CALLS.some((c) => !c.consensus)) continue;
      const s = run(label, ctx.where, () => M.analysis.buildEarningsSchedule({ symbol: sym, calendar, consensus, nowMs: t, reportDay }));
      if (!s) continue;
      const hour = s.session || HOUR_OF_LABEL[s.hour] || null;
      out.push({ reader: label, facts: { nextEarnings: s.date ? { date: s.date, hour } : null, lastReport: s.lastReported || null },
        empties: s.state === 'unconfirmed' || s.state === 'unknown' ? ['nextEarnings'] : [], upcoming: s.date ? [{ date: s.date, hour }] : [], texts: [s.text, s.title].filter(Boolean), schedule: s });
    }
    const tie = run('stock-earnings-tie.js stockEarningsTie', ctx.where, () => M.earningsTie.stockEarningsTie({ symbol: sym, row, estimate, calendar, nowMs: t, reportDay }));
    if (tie) {
      const m = /다음 실적 (\d{1,2})\/(\d{1,2})/.exec(tie.text);
      out.push({ reader: 'stock-earnings-tie.js stockEarningsTie', facts: { nextEarningsMD: m ? `${Number(m[1])}/${Number(m[2])}` : null }, texts: [tie.text], saids: [tie], claimFacts: 'consensus' });
    }
    const point = run('consensus-read.js buildConsensusPoint', ctx.where, () => (estimate ? M.consensus.buildConsensusPoint(row, estimate, { now: t }) : null));
    if (point) out.push({ reader: 'consensus-read.js buildConsensusPoint', facts: { fwdPe: num(point.text, /Forward PER 약? ?([\d,.]+)배/) }, texts: [point.title, point.text].filter(Boolean), saids: saidsOf(point), claimFacts: 'consensus' });
    // 종목 개요's valuation line, called exactly as src/ui/components/company-analysis.js calls it (three arguments).
    const keys = run('company-analysis.js keyMetricsLine', ctx.where, () => (row && fn(M.companyComponent, 'keyMetricsLine') ? M.companyComponent.keyMetricsLine(row, estimate || null, { now: t, reportDay }) : null));
    if (keys) out.push({ reader: 'company-analysis.js keyMetricsLine', facts: { fwdPe: num(keys, /Forward PER ([\d,.]+)배/), dividendYield: num(keys, /배당수익률[^\d]{0,6}([\d.]+)%/) }, texts: [keys] });
  } else {
    const story = profile?.researchedAt ? profile : null;
    const kr = run('kr-stock-facts.js krFundamentalsText', ctx.where, () => M.krFacts.krFundamentalsText(sym, { row, story }));
    if (kr) {
      const storyLines = fn(M.krFacts, 'krStoryEarningsLines') ? M.krFacts.krStoryEarningsLines(sym, story).length : null;
      out.push({ reader: 'kr-stock-facts.js krFundamentalsText', facts: { krFinancials: storyLines == null ? null : storyLines > 0, dividendYield: num(kr.text, /배당[^\d\n]{0,10}([\d.]+)%/) },
        empties: storyLines === 0 ? ['krFinancials'] : [], texts: [kr.text] });
    }
  }
  const brief = run('stock-report-tie.js latestReportFor', ctx.where, () => M.reportTie.latestReportFor(briefsArtifact, sym, { nowMs: t }));
  const reportLine = run('stock-report-tie.js stockReportTie', ctx.where, () => M.reportTie.stockReportTie(brief, { nowMs: t }));
  out.push({ reader: 'stock-report-tie.js stockReportTie', facts: { lastReport: reportLine?.day || null }, texts: reportLine ? [reportLine.text] : [], saids: reportLine ? [reportLine] : [] });
  if (profile) {
    const fresh = run('company-story.js storyFreshness', ctx.where, () => M.story.storyFreshness(profile, M.story.companyReports(sym, { calendar, eventBriefs: briefsArtifact, consensus: estimate, nowMs: t }), new Date(t).toISOString().slice(0, 10), { quarters: String(A.fiscal?.quarters?.[sym] || '') }));
    if (fresh) out.push({ reader: 'company-story.js storyFreshness', facts: { storyState: fresh.state, storyNewReport: fresh.newReport }, texts: [] });
  }
  if (heavy) {
    const sec = secRows[sym] ? { ...secDefaults, ...secRows[sym] } : null;
    const model = run('company-analysis.js buildCompanyAnalysis', ctx.where, () => M.companyAnalysis.buildCompanyAnalysis({ symbol: sym, row, rows: rowList, summary: null,
      profile: fn(M.businessProfiles, 'businessProfileFor') ? M.businessProfiles.businessProfileFor(sym, row || {}, {}) : null, fundamentals: sec, fiscalHistory: parsedFiscal(sym),
      themes: allThemes, nowMs: t, sic: sicOf(sym), debtBasis: A.fiscal?.debtBasis?.[sym] || null }));
    if (model?.available) {
      out.push({ reader: 'company-analysis.js buildCompanyAnalysis', facts: { fyEnd: dayOf(model.financial?.periodEnd), themes: (model.associations || []).map((item) => item.id).sort().join(',') || null },
        texts: [model.headline, fn(M.companyAnalysis, 'companyAnalysisContext') ? M.companyAnalysis.companyAnalysisContext(model) : ''].filter(Boolean) });
      const packet = run('subject-reading.js buildSubjectPacket', ctx.where, () => M.subject.buildSubjectPacket('stock', { company: model, valuation: '', story: profile, report: brief }));
      if (packet) {
        const lines = packet.lines.join('\n');
        const fy = /최근 회계연도\((\d{4}-\d{2}-\d{2})/.exec(lines)?.[1] || null;
        const rep = /최근 실적 발표\((\d{1,2})\/(\d{1,2})\)/.exec(lines);
        out.push({ reader: 'subject-reading.js buildSubjectPacket(stock)', facts: { fyEnd: fy, lastReport: rep && brief ? dayOf(brief.eventDate) : null, business: !/사업 설명 자료 없음/.test(lines) },
          empties: /사업 설명 자료 없음/.test(lines) ? ['business'] : [], texts: packet.lines });
      }
    }
  }
  return out;
}

/** The clock-independent reader of one symbol: 종목 머리's session tie (src/ui/components/ticker-context.js inputs). */
function sessionTieOf(ctx) {
  const { sym, row } = ctx;
  if (!row || !fn(M.sessionTie, 'stockSessionTie')) return null;
  const catalog = M.primaryTheme.themeCatalogFor(sym, { themeMap: A.themeMap, krThemeMap: A.krThemeMap, rows: rowList });
  const themes = M.primaryTheme.stockThemes(catalog, sym);
  const tie = run('stock-session-tie.js stockSessionTie', ctx.where, () => M.sessionTie.stockSessionTie({ symbol: sym, row, themes: catalog, themeId: themes[0]?.id || null, rows: rowList, history: A.history }));
  return { tie, catalog, themes, index: M.sessionTie.tieIndexFor(sym) };
}

// ---- independent recomputation for I6 ----
// The oracle shares the data contract with the product (a value is the close of the session its fieldMeta names; a
// carried-forward row holds an earlier session's close, 2026-11-30T23:24Z ndx row 11-30 = the 11-27 close) but not its
// method: no close-series reader, the previous session from the calendar table, the ratio recomputed here. What it
// checks independently: the tie names a move exactly when both closes of that session pair exist, and the move's value.
const closeSeries = (field) => A.history.map((r) => ({ date: dayOf(r.date), value: Number(r[field]), of: dayOf(r.fieldMeta?.[field]?.sessionDate) || dayOf(r.date) }))
  .filter((r) => r.date && r.of === r.date && Number.isFinite(r.value) && r.value > 0);
const seriesCache = new Map();
function indexMoveOracle(index, session) {
  if (!seriesCache.has(index.id)) seriesCache.set(index.id, closeSeries(index.id));
  const series = seriesCache.get(index.id).filter((r) => r.date <= session);
  const last = series.at(-1);
  if (!last || last.date !== session) return null;
  // The previous open session of the index's own market, by the calendar table.
  let prev = addDays(session, -1);
  for (let i = 0; i < 14 && !isOpen(index.market, prev); i += 1) prev = addDays(prev, -1);
  const prior = series.filter((r) => r.date === prev).at(-1);
  return prior ? { change: (last.value / prior.value - 1) * 100, prev } : { change: null, prev, missingPrior: true };
}
const median = (values) => { const s = [...values].sort((a, b) => a - b); const n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : null; };

// ---- I8: one page, one basis — every fact two blocks of one route print, block against block ----
const FACT_KEYS = { nextEarnings: 'next earnings (M/D)', nextEarningsMD: 'next earnings (M/D)', lastReport: 'last report day', fyEnd: 'latest fiscal year end', fwdPe: 'Forward PER',
  dividendYield: 'dividend yield', business: 'business description present', krFinancials: 'KR financials present', themes: 'themes' };
function entriesOf(outs) {
  const entries = [];
  for (const o of outs) {
    for (const [fact, value] of Object.entries(o.facts || {})) {
      if (value == null || !FACT_KEYS[fact]) continue;
      const v = fact === 'nextEarnings' ? MD(value.date) : fact === 'fwdPe' ? Math.round(value * 10) / 10 : value;
      entries.push({ reader: o.reader, key: FACT_KEYS[fact], value: String(v), date: null });
    }
    for (const said of o.saids || []) for (const c of said.claims || []) for (const f of c.figures || []) {
      if (!Number.isFinite(Number(f.value))) continue;
      const digits = Number.isInteger(f.digits) ? f.digits : 1;
      entries.push({ reader: o.reader, key: `${c.subject}|${c.measure}|${f.basis || f.label || ''}`, value: Number(f.value).toFixed(digits), date: c.asOf || null });
    }
  }
  return entries;
}
const i8 = Object.fromEntries(Object.keys(ROUTE_TABLE).map((route) => [route, { pairs: 0, disagreements: 0, cells: 0, examples: [], byKey: new Map(), blocksSeen: new Set() }]));
function i8Cell(entries, where) {
  if (!entries.length) return;
  const byReader = new Map();
  for (const e of entries) { if (!byReader.has(e.reader)) byReader.set(e.reader, []); byReader.get(e.reader).push(e); }
  for (const [route, table] of Object.entries(ROUTE_TABLE)) {
    const stat = i8[route];
    const printed = [];
    for (const block of table) for (const reader of block.driven) for (const e of byReader.get(reader) || []) printed.push({ ...e, block });
    if (printed.length < 2) continue;
    stat.cells += 1;
    const byKey = new Map();
    for (const p of printed) { if (!byKey.has(p.key)) byKey.set(p.key, []); byKey.get(p.key).push(p); }
    for (const [key, list] of byKey) {
      for (let i = 0; i < list.length; i += 1) for (let j = i + 1; j < list.length; j += 1) {
        const a = list[i], b = list[j];
        // One reader printed in two blocks agrees by construction; a pair is two readers.
        if (a.reader === b.reader) continue;
        stat.pairs += 1; stat.blocksSeen.add(a.block.file); stat.blocksSeen.add(b.block.file);
        const kind = a.date && b.date && a.date !== b.date ? 'two dates for one fact' : a.value !== b.value ? 'two values' : null;
        if (!kind) continue;
        stat.disagreements += 1;
        stat.byKey.set(`${key} (${kind})`, (stat.byKey.get(`${key} (${kind})`) || 0) + 1);
        if (stat.examples.length < 5) stat.examples.push({ ...where, fact: key, kind,
          A: `${a.block.kind === 'chat' ? 'chat ' : ''}${a.block.file}:${a.block.lines[a.reader]} via ${a.reader} = ${a.value}${a.date ? ` @${a.date}` : ''}`,
          B: `${b.block.kind === 'chat' ? 'chat ' : ''}${b.block.file}:${b.block.lines[b.reader]} via ${b.reader} = ${b.value}${b.date ? ` @${b.date}` : ''}` });
      }
    }
  }
}

// ---- per-symbol sweep ----
const strata = new Map();
function stratumOf(key, sym, row) {
  if (isKr(sym)) return /\.KQ$/.test(sym) ? 'KOSDAQ' : 'KOSPI';
  const l = listing.get(key);
  if (l?.etf || row?.sector === 'ETF' || row?.index === 'ETF') return 'ETF/fund';
  if (!universeKeys.has(key)) return row ? 'extended (off-core)' : 'artifact-only';
  if (!consensusRows[sym]) return 'no-consensus';
  const rep = newestReport(key, sym, Date.parse(`${dataDay}T23:00:00Z`));
  if (rep && (Date.parse(`${dataDay}T00:00:00Z`) - Date.parse(`${rep[1]}T00:00:00Z`)) / DAY <= 14) return 'recent reporter';
  return `exchange ${l?.exch || '?'}`;
}
const keys = [...sweepKeys.keys()].sort();
for (const key of keys) { const sym = sweepKeys.get(key); const s = stratumOf(key, sym, rowsByKey.get(key)); if (!strata.has(s)) strata.set(s, []); strata.get(s).push(key); }
// The stratified sample: every stratum, its share of 300 (at least 8, or all of a small stratum), deterministic.
const SAMPLE = new Set();
const hash = (text) => { let h = 2166136261; for (const ch of text) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
for (const [, list] of strata) {
  const share = Math.max(8, Math.round(300 * list.length / keys.length));
  for (const key of [...list].sort((a, b) => hash(a) - hash(b)).slice(0, share)) SAMPLE.add(key);
}

// ---- capability matrix (E): every canonical symbol, what it has, by segment ----
const dataDayClock = Date.parse(`${dataDay}T22:00:00Z`);
const krStoryLines = (sym) => { const profile = profileByKey.get(issuerKey(sym)); try { return fn(M.krFacts, 'krStoryEarningsLines') && profile ? M.krFacts.krStoryEarningsLines(sym, profile).length : 0; } catch (_) { return 0; } };
const usNames = new Map();
if (A.usListings?.columns?.name) A.usListings.columns.sym.forEach((sym, i) => usNames.set(issuerKey(sym), A.usListings.columns.name[i]));
const CAP = capabilityMatrix({
  rows: A.coreRows, consensus: consensusRows, secRows, fiscal: A.fiscal,
  profileKeys: new Set(profileByKey.keys()), briefKeys: new Set(briefsByKey.keys()),
  themeKeys: new Set(artifacts.filter((a) => /THEME_MAP/.test(a.id)).flatMap((a) => [...a.entries.keys()])),
  listing: new Map([...listing].map(([k, v]) => [k, { ...v, name: usNames.get(k) || '' }])),
  nextEarnings: (sym) => { try { return withWallClock(dataDayClock, () => FINDER.run(calendar, sym, { nowMs: dataDayClock, reportDay: M.reportTie.latestReportDay(briefsArtifact, sym, { nowMs: dataDayClock }) }))?.date || null; } catch (_) { return null; } },
  krStoryLines, issuerKey
});

// ---- DOM tier (B): one app runtime per clock in a child process, started now so it runs beside the symbol sweep ----
// 종목 passes: per segment the symbol with the most capabilities and the one with the fewest (the absence cases).
const tickerSubjects = (() => {
  const out = new Set(['NVDA']);
  const bySeg = new Map();
  for (const [sym, v] of CAP.matrix) { if (!bySeg.has(v.segment)) bySeg.set(v.segment, []); bySeg.get(v.segment).push([sym, v.has.size]); }
  for (const list of bySeg.values()) { list.sort((a, b) => b[1] - a[1] || hash(a[0]) - hash(b[0])); out.add(list[0][0]); out.add(list.at(-1)[0]); }
  for (const sym of CAP.nothing.slice(0, 2)) out.add(sym);
  return [...out];
})();
// The chat consensus tool runs for US symbols that have a next report on file (its next-report line is compared with the finder).
const toolSymbols = [...CAP.matrix].filter(([sym, v]) => v.has.has('nextEarnings')).map(([sym]) => sym).sort((a, b) => hash(a) - hash(b)).slice(0, 12);
const themeSubject = (A.themeMap || []).find((t) => t?.id)?.id || null;
const DOM_ROUTES = Object.keys(ROUTE_TABLE);
const DOM_CLOCKS = NO_DOM ? [] : REPLAY_CLOCK != null ? CLOCKS : FULL ? CLOCKS : CLOCKS.filter((c) => CORE_CLOCKS.has(c.id));
const domDir = join(tmpdir(), `aio-reflection-dom-${process.pid}`);
const domRuns = DOM_CLOCKS.map((clock, i) => {
  mkdirSync(domDir, { recursive: true });
  const config = join(domDir, `config-${i}.json`), out = join(domDir, `out-${i}.json`);
  writeFileSync(config, JSON.stringify({ clockMs: clock.ms, routes: DOM_ROUTES, subjects: { ticker: tickerSubjects, fundamental: tickerSubjects.filter((s) => !/\.K[SQ]$/.test(s)).slice(0, 3), ...(themeSubject ? { 'theme-detail': [themeSubject] } : {}) }, dataDir: DATA_DIR, interact: true, toolSymbols }));
  const t0 = RealDate.now();
  return new Promise((resolve) => {
    // stderr goes to a file: this process is busy in the synchronous symbol sweep and would not drain a pipe.
    const errFile = join(domDir, `err-${i}.txt`);
    const errFd = openSync(errFile, 'w');
    const child = spawn(process.execPath, [join(root, 'scripts/lib/reflection-dom.mjs'), '--config', config, '--out', out], { cwd: root, stdio: ['ignore', 'ignore', errFd] });
    const timer = setTimeout(() => child.kill(), 240000);
    child.on('exit', (code) => {
      clearTimeout(timer);
      closeSync(errFd);
      let result = null;
      try { result = JSON.parse(readFileSync(out, 'utf8')); } catch (_) { /* reported below */ }
      resolve({ clock, code, result, ms: result?.ms ?? RealDate.now() - t0, stderr: (() => { try { return readFileSync(errFile, 'utf8').slice(0, 400); } catch (_) { return ''; } })() });
    });
  });
});

const nyDay = (t) => zonedDate(t, ZONE.US);
let readerCalls = 0;
const timing = {};
// A replay child sweeps the stratified sample only (its data is one commit; the whole universe runs on the working tree).
for (const key of REPLAY_CLOCK != null ? keys.filter((k) => SAMPLE.has(k)) : keys) {
  const sym = rowsByKey.get(key)?.sym || sweepKeys.get(key);
  const row = rowsByKey.get(key) || null;
  const estimate = consensusRows[sym] || consensusRows[key] || null;
  const profile = profileByKey.get(key) || null;
  const t0 = RealDate.now();
  // Clock-independent: the session tie, its legs recomputed (I6), its own-market session (I4), its themes (I1).
  const base = { sym, key, row, estimate, profile, where: { symbol: sym } };
  const st = row ? sessionTieOf(base) : null;
  if (st) {
    const session = dayOf(row.factorSessionDate);
    const reader = 'stock-session-tie.js stockSessionTie';
    textChecks(reader, st.tie ? [st.tie.text] : [], { symbol: sym });
    if (isForeign(sym)) check('I1', 'comparison index is of the listing\'s own market', reader, !st.index, { symbol: sym, tie: st.index?.id, session });
    if (session && finiteOrNull(row.ret1d) != null && !isForeign(sym)) {
      const oracle = st.index ? indexMoveOracle(st.index, session) : null;
      const leg = st.tie?.parts?.index || null;
      if (oracle?.change != null) {
        check('I6', 'session-tie index leg missing though both closes are in history', reader, !!leg, { symbol: sym, session, index: st.index.id, oracle: +oracle.change.toFixed(2) });
        if (leg) check('I6', 'session-tie index leg differs from recomputed close/prev-close', reader, Math.abs(leg.change - oracle.change) < 0.05, { symbol: sym, session, index: st.index.id, printed: +leg.change.toFixed(2), recomputed: +oracle.change.toFixed(2) });
      }
      const themeLeg = st.tie?.parts?.theme || null;
      if (themeLeg) {
        const theme = st.catalog.find((item) => item.id === themeLeg.id);
        const members = new Set((theme?.leaders?.length ? theme.leaders : (theme?.subThemes || []).flatMap((sub) => sub?.tickers || [])).map((s) => String(s).toUpperCase()));
        const values = rowList.filter((r) => members.has(String(r.sym).toUpperCase()) && dayOf(r.factorSessionDate) === session).map((r) => finiteOrNull(r.ret1d)).filter((v) => v != null); // a missing return is no return, never 0
        const m = median(values);
        check('I6', 'session-tie theme median differs from recomputed same-session median', reader, m != null && Math.abs(m - themeLeg.change) < 0.05, { symbol: sym, session, theme: themeLeg.id, printed: +themeLeg.change.toFixed(2), recomputed: m == null ? null : +m.toFixed(2), members: values.length });
      }
      // I7 on the tie's claims against the recomputed legs.
      if (st.tie?.claims?.length) {
        const facts = {};
        if (leg && oracle?.change != null) facts[st.index.id] = { asOf: session, values: { change1d: oracle.change } };
        if (themeLeg) facts[`theme:${themeLeg.id}`] = { asOf: session, values: { groupChange1d: themeLeg.change } };
        claimChecks(reader, [st.tie], facts, { symbol: sym });
      }
      // I1: the board's comparison index — a KOSDAQ listing is never read against 코스피, on the tie or the RS benchmark.
      if (isKr(sym)) {
        const board = /\.KQ$/.test(sym) ? 'kosdaq' : 'kospi';
        check('I1', 'comparison index matches the listing board (tie)', reader, st.index?.id === board, { symbol: sym, tie: st.index?.id || null, board });
        if (row.benchmarkSymbol) check('I1', 'comparison index matches the listing board (screener RS benchmark)', 'screener row benchmarkSymbol', (board === 'kosdaq') === /KQ11/.test(row.benchmarkSymbol), { symbol: sym, benchmarkSymbol: row.benchmarkSymbol, board });
      }
    }
    // I1: a KR weight-table stock as its reader takes it (korea-pull.js krWeightRows: code, name, weightPct; the move is
    // the screener row's). The table's ret1dPct has no reader, so it is not compared (producer follow-up: drop the field).
    // What is read: the code under its table's board names this screener row, and the weight is a share.
    if (isKr(sym) && A.krWeights) {
      for (const [market, block] of Object.entries(A.krWeights.markets || {})) {
        const w = (block?.rows || []).find((r) => String(r.code) === sym.slice(0, 6));
        if (!w) continue;
        const listed = `${w.code}.${market === 'KOSDAQ' ? 'KQ' : 'KS'}`;
        check('I1', 'KR weight row names the screener listing (board)', 'korea-pull.js krWeightRows sym / screener row', listed === sym, { symbol: sym, market, weightsSym: listed });
        const weight = finiteOrNull(w.weightPct);
        check('I1', 'KR weight row weight is a share', 'korea-pull.js krWeightRows weightPct', weight != null && weight > 0 && weight <= 100, { symbol: sym, market, weightPct: w.weightPct });
      }
    }
  }
  // Clock-dependent readers.
  const heavyAll = FULL || SAMPLE.has(key);
  for (const clock of CLOCKS) {
    const t = clock.ms;
    const heavy = heavyAll || CORE_CLOCKS.has(clock.id);
    const where = { symbol: sym, clock: clock.id };
    const ctx = { sym, key, row, estimate, profile, t, where };
    const outs = withWallClock(t, () => symbolReaders(ctx, { heavy }));
    readerCalls += outs.length;
    i8Cell(entriesOf(st?.tie ? [...outs, { reader: 'stock-session-tie.js stockSessionTie', saids: [st.tie] }] : outs), where);
    const today = nyDay(t);
    for (const o of outs) {
      textChecks(o.reader, o.texts || [], where);
      closeLabelChecks(o.reader, o.texts || [], t, where);
      if (o.saids?.length && o.claimFacts === 'consensus' && estimate && fn(V.facts, 'consensusFacts')) claimChecks(o.reader, o.saids, V.facts.consensusFacts(sym, { estimate, row }), where);
      // I5: an upcoming item is over once its report time has passed, or once the calendar row carries its result.
      for (const item of o.upcoming || []) {
        const passed = reportPassedMs(item.date, item.hour, REPORT_CLOCK) <= t;
        check('I5', 'upcoming report shown after its time passed', o.reader, !passed, { ...where, reader: o.reader, date: item.date, hour: item.hour });
        if (item.reportedRow != null) check('I5', 'reported calendar row shown as upcoming', o.reader, !item.reportedRow, { ...where, reader: o.reader, date: item.date });
      }
      // I5 day words of the schedule line, against the calendar table.
      if (o.schedule?.date) {
        const s = o.schedule;
        // The countdown is on the calendar the line prints (earnings-moment.js countdownText): "한국 12/8(화) 밤, 오늘" is
        // the Korean today; a US-day-only line is "오늘" only while New York and Korea are both on that day.
        if (/오늘/.test(s.text)) {
          const kr = /한국 (\d{1,2})\/(\d{1,2})/.exec(s.text);
          const krToday = zonedDate(t, ZONE.KR);
          const ok = kr ? Number(kr[1]) === Number(krToday.slice(5, 7)) && Number(kr[2]) === Number(krToday.slice(8, 10)) : s.date === today && s.date === krToday;
          check('I5', '"오늘" names the New York day', o.reader, ok, { ...where, date: s.date, nyToday: today, krToday, text: s.text });
        }
        const n = num(s.text, /(\d+)거래일 후/);
        if (n != null) { const want = sessionsAfter(isOpen, 'US', today, s.date); check('I5', '"N거래일 후" counts US sessions', o.reader, n === want, { ...where, printed: n, oracle: want, date: s.date, nyToday: today }); }
      }
    }
    // I1 across readers.
    const values = (fact) => outs.filter((o) => o.facts && o.facts[fact] != null).map((o) => [o.reader, o.facts[fact]]);
    const agree = (fact, norm, rule) => {
      const list = values(fact).map(([reader, value]) => [reader, norm(value)]);
      if (list.length < 2) return;
      const distinct = new Set(list.map(([, v]) => v));
      check('I1', rule || fact, list.map(([r]) => r).join(' / '), distinct.size === 1, { ...where, values: Object.fromEntries(list) });
    };
    agree('nextEarnings', (v) => v.date, 'next earnings date');
    const nextDates = values('nextEarnings').map(([, v]) => MD(v.date));
    const tieMD = values('nextEarningsMD');
    if (tieMD.length && nextDates.length) check('I1', 'next earnings date', `${tieMD[0][0]} / others`, nextDates.includes(tieMD[0][1]), { ...where, tie: tieMD[0][1], others: nextDates });
    agree('lastReport', (v) => v, 'last report day');
    agree('fyEnd', (v) => v, 'latest fiscal year period');
    agree('fwdPe', (v) => Math.round(v * 10) / 10, 'Forward PER value');
    // Dividend yield against the screener row (the value both print from).
    if (row && Number.isFinite(Number(row.dividendYieldPct)) && Number(row.dividendYieldPct) > 0) for (const [reader, value] of values('dividendYield')) check('I1', 'dividend yield', reader, Math.abs(value - Number(row.dividendYieldPct)) < 0.06, { ...where, printed: value, row: row.dividendYieldPct });
    // Themes: 종목 머리's catalog list against the company model's associations.
    const model = outs.find((o) => o.reader === 'company-analysis.js buildCompanyAnalysis');
    if (st && model) check('I1', 'themes (종목 머리 vs company model)', 'primary-theme.js stockThemes / company-analysis.js associations', (st.themes.map((x) => x.id).sort().join(',') || null) === model.facts.themes, { ...where, tie: st.themes.map((x) => x.id), model: model.facts.themes });
    // I2: printed dates against the newest the artifacts hold.
    const newest = newestReport(key, sym, t);
    for (const [reader, value] of values('lastReport')) check('I2', 'last report day behind the newest report on file', reader, !newest || value >= newest[1], { ...where, printed: value, newest: newest?.[1], source: newest?.[0] });
    const fy = !isKr(sym) ? latestFiscalYear(sym, t) : null;
    for (const [reader, value] of values('fyEnd')) check('I2', 'fiscal year behind the newest on file', reader, !fy || value >= fy[1], { ...where, printed: value, newest: fy?.[1], source: fy?.[0] });
    const freshness = outs.find((o) => o.reader === 'company-story.js storyFreshness');
    if (freshness && profile?.researchedAt) {
      const after = newest && newest[1] >= profile.researchedAt && newest[1] <= new Date(t).toISOString().slice(0, 10);
      check('I2', 'story read as current although a report followed its research day', 'company-story.js storyFreshness', !(after && freshness.facts.storyState === 'current'), { ...where, researchedAt: profile.researchedAt, newest: newest?.[1], source: newest?.[0], state: freshness.facts.storyState });
    }
    // I3: printed empties while an artifact holds the material.
    const future = !isKr(sym) ? futureReports(key, t, newest?.[1]) : [];
    for (const o of outs) for (const fact of o.empties || []) {
      const held = fact === 'nextEarnings' ? future[0] && `${future[0].date}|${future[0].hour || ''} (${future[0].source})`
        : fact === 'business' ? (profile?.oneLine ? `company-profiles oneLine (${profile.researchedAt})` : null)
        : fact === 'krFinancials' ? (profile?.earnings?.revenue ? `company-profiles earnings (${profile.earnings.period || profile.researchedAt})` : null) : null;
      check('I3', `${fact} printed empty`, o.reader, !held, { ...where, reader: o.reader, held });
    }
    // I3 silent omission: the finder returns nothing while the calendar holds a future report (data-class, counted).
    const finder = outs.find((o) => o.reader === FINDER.file);
    // v60.85: past the product's report clock (16:05 ET for an unknown hour; this rule's own clock waits to midnight) with
    // no result, the report is the awaiting state every line naming the next report prints (earnings-schedule.js
    // reportDueFor), not an omission of the finder.
    const awaitingDay = finder && future[0] && !finder.facts.nextEarnings
      ? withWallClock(t, () => M.earningsSchedule.awaitingEarningsFor?.(calendar, sym, { nowMs: t, reportDay: M.reportTie.latestReportDay(briefsArtifact, sym, { nowMs: t }) }))?.date : null;
    if (finder) check('I3', 'next earnings silently omitted by the finder', FINDER.file, !(future[0] && !finder.facts.nextEarnings && awaitingDay !== future[0].date), { ...where, held: future[0] });
    // I4: the stock's own-market session: the row's session is its market's latest completed session at this clock,
    // capped at the newest session the market's index series holds (the data day).
    if (row?.factorSessionDate && !isForeign(sym)) {
      const market = isKr(sym) ? 'KR' : 'US';
      const session = dayOf(row.factorSessionDate);
      check('I4', 'row session is an open day of its own market', 'screener row factorSessionDate', isOpen(market, session) !== false, { ...where, session, market });
      const completed = M.calendar.latestCompletedSession?.(market, t)?.date;
      // The session the artifact itself claims for the market (factorSessionDateByMarket): a row older than that is a
      // row left behind inside one file; the file lagging the clock is freshness (the coverage table), not this rule.
      const held = dayOf(A.screener?.factorSessionDateByMarket?.[market]);
      const expect = [completed, held].filter(Boolean).sort()[0];
      if (expect && row._source === 'core') check('I4', 'row session behind its market\'s session in the same artifact', 'screener row factorSessionDate', session >= expect, { ...where, session, expected: expect, market });
      // "Ahead" is judged when the row could exist: at a clock before the artifact was written (the matrix's same-day
      // pre-market and regular points on data cut after that day's close) the row naturally holds a session not yet
      // complete at the clock, which is the clock preceding the data, not a row claiming a future session.
      const written = completedWhenWritten(market, t);
      if (written) check('I4', 'row session ahead of its market\'s last completed session', 'screener row factorSessionDate', session <= written, { ...where, session, completed: written, market });
    }
  }
  timing.symbols = (timing.symbols || 0) + (RealDate.now() - t0);
}

// ---- market-level readers across the clock matrix ----
const tm = RealDate.now();
const marketFacts = fn(V.facts, 'closeFacts') ? { ...V.facts.closeFacts(A.history, A.macroHistory), ...(fn(V.facts, 'openingFacts') ? V.facts.openingFacts(A.history, A.macroHistory) : {}) } : {};
const MARKET_READERS = [
  ['market-story.js buildMarketStory', (t) => M.marketStory.buildMarketStory({ history: A.history, macroHistory: A.macroHistory, briefs: briefsArtifact, calendar, nowMs: t })],
  ['market-read.js buildMarketRead', (t) => M.marketRead.buildMarketRead({ history: A.history, macroHistory: A.macroHistory, now: t })],
  ['macro-chapters.js buildMacroChapters', (t) => M.macroChapters.buildMacroChapters({ macroHistory: A.macroHistory, history: A.history, earnings: calendar, nowMs: t })],
  ['session-bridge.js buildSessionBridge', (t) => M.bridge.buildSessionBridge({ nowMs: t, snapshot: A.marketSnapshot })],
  ['leader-earnings.js leaderAheadItems', (t) => M.leader.leaderAheadItems(calendar, { nowMs: t })],
  ['market-read.js koreaMoveRecord', (t) => M.marketRead.koreaMoveRecord(A.history, { now: t })],
  ['market-story.js buildMarketOpening', (t) => M.marketStory.buildMarketOpening({ history: A.history.filter((r) => dayOf(r.date) <= (M.calendar.latestCompletedSession('US', t)?.date || '9999')), macroHistory: A.macroHistory, through: M.calendar.latestCompletedSession('US', t)?.date })],
  ['rates-fx.js buildRatesFx', () => M.ratesFx.buildRatesFx({ macro: A.data?.macro || null, history: A.history, macroHistory: A.macroHistory })],
  ['volatility.js volatilityChapter', () => M.volatility.volatilityChapter(A.history, [])]
];
const marketOut = new Map();
for (const clock of CLOCKS) {
  const t = clock.ms;
  const where = { symbol: '(market)', clock: clock.id };
  const clockOuts = [];
  for (const [reader, build] of MARKET_READERS) {
    const out = withWallClock(t, () => run(reader, { ...where, reader }, () => build(t)));
    if (out === undefined) continue;
    readerCalls += 1;
    const texts = [...new Set(textsOf(out))];
    textChecks(reader, texts, where);
    closeLabelChecks(reader, texts, t, where);
    const through = reader.includes('buildMarketOpening') ? M.calendar.latestCompletedSession('US', t)?.date : null;
    const facts = through && fn(V.facts, 'openingFacts') ? { ...V.facts.closeFacts(A.history.filter((r) => dayOf(r.date) <= through), A.macroHistory), ...V.facts.openingFacts(A.history.filter((r) => dayOf(r.date) <= through), A.macroHistory) } : marketFacts;
    const saids = saidsOf(out);
    claimChecks(reader, saids, facts, where);
    clockOuts.push({ reader, saids });
    if (!marketOut.has(reader)) marketOut.set(reader, []);
    marketOut.get(reader).push({ clock, json: JSON.stringify(out) });
    // I5: a dated upcoming list holds no item whose day is over in New York (an earnings item also not past its session).
    const ahead = reader.includes('leaderAheadItems') ? out : Array.isArray(out?.week?.items) ? out.week.items : Array.isArray(out?.week) ? out.week : [];
    for (const item of Array.isArray(ahead) ? ahead : []) {
      if (!/^\d{4}-\d{2}-\d{2}/.test(item?.date || '')) continue;
      const hour = item.hour || (Array.isArray(item.symbols) ? null : null);
      // A row past its moment that carries a phase is a result row (watched-outcome.js: 결과 / 결과 반영 전), kept until the
      // first US session trading on it closes; it is over at the latest after the close of the next open day after its date.
      const resultEnd = () => { let d = addDays(dayOf(item.date), 1); for (let i = 0; i < 10 && !isOpen('US', d); i += 1) d = addDays(d, 1); return zonedInstant(d, '16:00', ZONE.US); };
      const over = item.phase ? resultEnd() <= t : item.kind === 'earnings' ? reportPassedMs(dayOf(item.date), hour, REPORT_CLOCK) <= t : dayOf(item.date) < nyDay(t);
      check('I5', 'upcoming market item shown after its day/time passed', reader, !over, { ...where, item:`${dayOf(item.date)} ${item.title || item.label || item.kind || ''}`.slice(0, 120) });
    }
  }
  i8Cell(entriesOf(clockOuts), where);
}
// I5: a reader given nowMs whose text names relative days (오늘/내일/이번 주/다음 주) but never changes across the matrix.
for (const [reader, list] of marketOut) {
  const relative = list.some(({ json }) => /오늘|내일|이번 주|다음 주|이번 달/.test(json));
  if (list.length > 1 && relative) check('I5', 'relative day words never change across the clock matrix', reader, new Set(list.map((x) => x.json)).size > 1, { symbol: '(market)', reader, clocks: list.length });
}
timing.market = RealDate.now() - tm;

// ---- wall-clock probe: same nowMs, the process clock moved five days; any difference is a hidden wall-clock read ----
const tp = RealDate.now();
const probeKeys = REPLAY_CLOCK != null ? [] : [...SAMPLE].sort((a, b) => hash(a) - hash(b)).slice(0, 60);
const probeClocks = REPLAY_CLOCK != null ? [] : CLOCKS.filter((c) => CORE_CLOCKS.has(c.id)).slice(0, 2);
const strip = (outs) => JSON.stringify(outs, (k, v) => (k === 'schedule' ? undefined : v));
for (const key of probeKeys) {
  const sym = rowsByKey.get(key)?.sym || sweepKeys.get(key);
  const row = rowsByKey.get(key) || null;
  for (const clock of probeClocks) {
    const ctx = { sym, key, row, estimate: consensusRows[sym] || null, profile: profileByKey.get(key) || null, t: clock.ms, where: { symbol: sym, clock: clock.id } };
    const a = withWallClock(clock.ms, () => symbolReaders(ctx, { heavy: true }));
    const b = withWallClock(clock.ms + 5 * DAY, () => symbolReaders(ctx, { heavy: true }));
    for (const oa of a) {
      const ob = b.find((o) => o.reader === oa.reader);
      check('S', 'wall-clock', oa.reader, strip(oa) === strip(ob), { symbol: sym, clock: clock.id, reader: oa.reader, atClock: (oa.texts || []).join(' ').slice(0, 120) || JSON.stringify(oa.facts).slice(0, 120), wallPlus5d: (ob?.texts || []).join(' ').slice(0, 120) || JSON.stringify(ob?.facts).slice(0, 120) });
    }
  }
}
for (const clock of probeClocks) for (const [reader, build] of MARKET_READERS) {
  const a = withWallClock(clock.ms, () => { try { return JSON.stringify(build(clock.ms)); } catch (_) { return 'threw'; } });
  const b = withWallClock(clock.ms + 5 * DAY, () => { try { return JSON.stringify(build(clock.ms)); } catch (_) { return 'threw'; } });
  check('S', 'wall-clock', reader, a === b, { symbol: '(market)', clock: clock.id, reader });
}
timing.probe = RealDate.now() - tp;
for (const error of loadErrors) check('S', 'load', 'import', false, { error });
if (!loadErrors.length) check('S', 'load', 'import', true);

// Self-test: each detector flags a planted defect, or the zero it reports proves nothing.
{
  const garbage = (text) => GARBAGE.some(([re]) => re.test(text));
  check('S', 'self-test', 'garbage detector', garbage('다음 실적 .') && garbage('매출 NaN%') && garbage('2026-12-09|amc 발표') && !garbage('11/24 실적 발표: 매출 예상 상회.'), { what: 'I5 garbage patterns' });
  check('S', 'self-test', 'wall clock', withWallClock(Date.parse('2001-01-01T00:00:00Z'), () => new Date().getUTCFullYear() === 2001 && Date.now() < Date.parse('2002-01-01')) && new Date().getUTCFullYear() > 2001, { what: 'withWallClock' });
  const route = Object.entries(ROUTE_TABLE).find(([, table]) => new Set(table.flatMap((b) => b.driven)).size >= 2);
  if (route) {
    const [name, table] = route;
    const readers = [...new Set(table.flatMap((b) => b.driven))].slice(0, 2);
    const held = Object.fromEntries(Object.entries(i8).map(([r, s]) => [r, { pairs: s.pairs, disagreements: s.disagreements, cells: s.cells, seen: new Set(s.blocksSeen) }]));
    const before = i8[name].disagreements;
    i8Cell(readers.map((reader, i) => ({ reader, key: 'self-test fact', value: String(i), date: null })), { symbol: '(self-test)' });
    check('S', 'self-test', 'I8 pair detector', i8[name].disagreements >= before + 1, { what: `planted two values on ${name}` });
    for (const [r, s] of Object.entries(i8)) {
      Object.assign(s, { pairs: held[r].pairs, disagreements: held[r].disagreements, cells: held[r].cells, blocksSeen: held[r].seen });
      s.byKey.delete('self-test fact (two values)'); s.examples = s.examples.filter((e) => e.symbol !== '(self-test)');
    }
  } else check('S', 'self-test', 'I8 pair detector', false, { what: 'no route has two driven readers' });
}

// ---- DOM tier results: I8 over rendered pages, the AI reading packet and the chat surfaces; I9; R ----
const tdw = RealDate.now();
const domResults = await Promise.all(domRuns);
timing.domWait = RealDate.now() - tdw;
// Theme and sector rows of a drawing's model are subjects there (reflection-facts.mjs modelSubjects): the theme map's
// names, and the sector ETFs under both Korean labels the screens use (stock-read.js SECTOR_KO, aio-pages.js RRG_SECTORS).
const SECTOR_NAMES = { XLK: ['기술'], XLF: ['금융'], XLE: ['에너지'], XLV: ['헬스케어'], XLI: ['산업재'], XLY: ['경기소비재', '소비재'], XLP: ['필수소비재', '필수소비'], XLRE: ['부동산'], XLB: ['소재'], XLU: ['유틸리티'], XLC: ['통신'] };
const modelSubjects = [...allThemes.filter((t) => t?.id && t?.name).map((t) => [`theme:${t.id}`, 'theme', String(t.name)]),
  ...Object.entries(SECTOR_NAMES).map(([etf, names]) => [`sector:${etf}`, 'sector', ...names])];
const extractor = createFactExtractor({ tickers: [...universeKeys], dataDay, modelSubjects });
const readPublic = (name) => { try { const p = join(DATA_DIR, name); return existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : null; } catch (_) { return null; } };
// The screens whose per-screen AI reading a route shows (src/ui renderScreenReading call sites), and the packet each was given.
const ROUTE_SCREENS = { signal: ['signal'], breadth: ['breadth'], macro: ['macro'], fxbond: ['fxbond'], sentiment: ['sentiment'], charts: ['charts'], technical: ['charts'], themes: ['themes', 'korea'], 'market-news': ['news'] };
const packetsByRoute = {};
const packetNotes = [];
if (domResults.some((r) => r.result) && !REPLAY_DIR) {
  // The packets are built the producer's way (scripts/producer/screen-readings.mjs genScreenReadings): the published
  // interpretation and the published context artifacts. A replay skips them (the producer reads the working tree).
  try {
    const SR = await import('./lib/screen-reading.mjs');
    const { publishedMarketInterpretation } = await import('./producer/market-narrative.mjs');
    const interpretation = publishedMarketInterpretation(A.data, A.history).interpretation;
    const context = { longrun: readPublic('index-longrun.json'), data: A.data, telegram: readPublic('telegram-digest.json'), day: readPublic('market-day.json'), briefs: briefsArtifact,
      calendar, krFlows: readPublic('kr-investor-flows.json'), twRevenue: readPublic('tw-monthly-revenue.json'), bigtech: null };
    for (const [route, screens] of Object.entries(ROUTE_SCREENS)) packetsByRoute[route] = screens.map((screen) => { const p = SR.buildScreenPacket(screen, interpretation, context); if (!p) packetNotes.push(`${screen}: no packet`); return p ? { screen, lines: p.lines, basis: p.basis } : null; }).filter(Boolean);
  } catch (error) { packetNotes.push(`packets not built: ${String(error?.message || error).split('\n')[0]}`); }
}
const { analysePages } = await import('./lib/reflection-pages.mjs');
const PAGES = analysePages({ results: domResults, extractor, packetsByRoute, capMatrix: CAP.matrix });
for (const c of PAGES.checks) check(c.inv, c.rule, c.reader, c.ok, c.example);
for (const run of domResults) check('S', 'dom tier', 'scripts/lib/reflection-dom.mjs', !!run.result, { clock: run.clock.id, code: run.code, stderr: run.stderr });
// I9 reader tier, the whole universe at the data-day clock: a next report and KR financials a symbol lacks, as the
// readers print them (a silent blank fails; a stated absence or a shown date passes).
for (const [sym, v] of CAP.matrix) {
  const row = A.coreRows[sym];
  if (!v.has.has('nextEarnings') && !isKr(sym) && v.segment !== 'ETF') {
    const s = withWallClock(dataDayClock, () => run(SCHEDULE_FULL, { symbol: sym }, () => M.analysis.buildEarningsSchedule({ symbol: sym, calendar, consensus: consensusRows[sym] || null, nowMs: dataDayClock, reportDay: M.reportTie.latestReportDay(briefsArtifact, sym, { nowMs: dataDayClock }) })));
    const text = [s?.title, s?.text].filter(Boolean).join(' ');
    check('I9', 'nextEarnings absent (schedule reader)', SCHEDULE_FULL, !!text.trim(), { symbol: sym, segment: v.segment, state: s?.state || null, text: text.slice(0, 140) || '(nothing printed)' });
  }
  if (isKr(sym) && !v.has.has('krFinancials')) {
    const story = profileByKey.get(issuerKey(sym))?.researchedAt ? profileByKey.get(issuerKey(sym)) : null;
    const kr = run('kr-stock-facts.js krFundamentalsText', { symbol: sym }, () => M.krFacts.krFundamentalsText(sym, { row, story }));
    const text = String(kr?.text || '');
    check('I9', 'krFinancials absent (chat KR facts)', 'kr-stock-facts.js krFundamentalsText', ABSENT_WORDS.test(text) || /재무|매출|영업이익/.test(text), { symbol: sym, text: text.slice(0, 160) || '(nothing printed)' });
  }
}
// I1 by behaviour: the chat consensus tool's next-report line (run on the booted root at each DOM clock) against the
// one finder at the same clock. A tool that answers nothing for a symbol the finder has a report for is I3.
for (const run of domResults) {
  for (const [sym, out] of Object.entries(run.result?.tools?.consensus || {})) {
    const t = run.clock.ms;
    const next = withWallClock(t, () => FINDER.run(calendar, sym, { nowMs: t, reportDay: M.reportTie.latestReportDay(briefsArtifact, sym, { nowMs: t }) }));
    // The tool names the date in the finder's wording (earnings-schedule.js whenText, "12/16(수) 미국 시간"); the older
    // "미국 12/16" form is still read.
    const m = /다음 실적 발표 (?:미국 )?(\d{1,2})\/(\d{1,2})/.exec(out.text);
    const printed = m ? `${Number(m[1])}/${Number(m[2])}` : null;
    const reader = 'stock-tools.js consensus tool (run on the booted root)';
    if (next) check('I3', 'chat consensus tool omits the next report the finder holds', reader, !!printed, { symbol: sym, clock: run.clock.id, finder: next.date, error: out.error, text: out.text.slice(-160) });
    if (next && printed) check('I1', 'chat consensus tool next report = finder', reader, printed === MD(next.date), { symbol: sym, clock: run.clock.id, tool: printed, finder: next.date });
  }
}
// I4: in a pending-close phase (page-close.js pendingClose: the topbar's US close has not arrived for every index column),
// a face header dated an older close ("11/27 미국 종가 기준", "11/27 기준") names the close still arriving.
// The older-close header in a block's text, or null: { index } of the match when it is dated before `page`.
function olderCloseHeader(text, page) {
  const m = /(?:^|[\s,(])(\d{1,2})\/(\d{1,2})(?:\([^)]*\))?\s*(?:미국\s*)?(?:종가\s*)?기준/.exec(text || '');
  // A header: "M/D (미국) 종가 기준" anywhere, or a bare "M/D 기준" opening the block; a per-value date inside a row
  // ("하이일드 368bp, 11/27 기준") is that value's own date, also when the row opens the block ("1일 0bp, 12/3 기준").
  // A research row joins its value and that value's date with "·" ("CDS 356bp · 사상 최고 · 11/25 기준"): the same per-value
  // date, told by the figure with a unit before it in the row.
  if (!m) return null;
  const before = text.slice(0, m.index + 1);
  const valueDate = /,\s*$/.test(before) || (/·\s*$/.test(before) && /\d\s*(?:bp|%p?|배)/.test(before));
  if (!/종가/.test(m[0]) && (m.index > 30 || valueDate)) return null;
  // The pending close is the US index close: a basis of the Korean market ("한국 증시와 원화 12/1 기준") or of an official
  // fixing with its own cut ("공식 국채 곡선, 11/30 기준"; its page subtitle names the close still arriving) is not it.
  if (/한국|코스피|원화|공식/.test(text.slice(Math.max(0, m.index - 25), m.index))) return null;
  // A stock card without daily bars ("12/3 종가 기준 일봉 값 없음", market-candles.js) dates that stock's missing value on
  // the grid's own close; the index closes still arriving say nothing about the stock, so the card does not name them.
  if (/^\s*일봉 값 없음/.test(text.slice(m.index + m[0].length))) return null;
  const iso = [Number(page.slice(0, 4)) - 1, Number(page.slice(0, 4))].map((y) => `${y}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}`).filter((d) => d <= page).at(-1);
  return iso && iso < page ? { index: m.index } : null;
}
// Named in the block's own words: arriving, delayed, waiting, "최신 거래일 12/1 반영 전", or a 순위 보류 that says why.
const NAMES_PENDING_CLOSE = /반영 중|반영 전|수집 지연|대기|보류/;
for (const run of domResults) {
  const t = run.clock.ms;
  const pending = M.pageClose.pendingClose(A.history, t);
  if (!pending) continue;
  const page = pending.date;
  for (const [route, passes] of Object.entries(run.result?.routes || {})) for (const pass of passes) for (const block of pass.variants?.[0]?.blocks || []) {
    const header = olderCloseHeader(block.text, page);
    if (!header) continue;
    check('I4', 'pending close: an older-close face header names the close still arriving', 'page-close.js otherCloseLabel / face headers', NAMES_PENDING_CLOSE.test(block.text), { route, block: block.id, clock: run.clock.id, page, text: block.text.slice(Math.max(0, header.index - 20), header.index + 60) });
  }
  // Lag by cause: each US column still behind the page close, with the producer's reason (history.mjs fieldMeta
  // notTaken, else the classifier's session label) and the provider's own print time.
  const rows = A.history.filter((r) => dayOf(r.date) >= page);
  const causes = ['spx', 'ndx', 'sox', 'rsp', 'dow', 'vix', 'tnx'].map((field) => {
    const meta = [...rows].reverse().map((r) => r.fieldMeta?.[field]).find(Boolean) || {};
    return { field, cause: meta.sessionDate && dayOf(meta.sessionDate) >= page ? 'arrived' : meta.notTaken || meta.observedMarketSession || meta.observationRelation || 'unknown', providerAt: meta.providerAt || meta.observedAt || null };
  });
  console.log(`pending close ${page} at ${new RealDate(t).toISOString().slice(0, 16)}Z — lag by cause: ${causes.map((c) => `${c.field} ${c.cause}${c.providerAt ? ` (provider ${c.providerAt.slice(11, 16)}Z)` : ''}`).join(', ')}`);
}
// Self-tests of the new detectors: each must catch a planted defect (and not flag the planted look-alike).
{
  const md = `${Number(dataDay.slice(5, 7))}/${Number(dataDay.slice(8, 10))}`;
  const block = (id, text, hover = []) => ({ id, owner: `self-test:${id}`, hidden: false, media: 0, text, hover });
  const planted = analysePages({ extractor, results: [{ clock: { id: 'self-test' }, result: { routes: { 'self-test': [{ subject: null, interactions: {}, errors: ['TypeError: planted (file:///C:/repo/src/ui/components/planted.js:10:5)'],
    chat: { context: '', evidence: [{ metric: 'close.spx.chg1d', value: 0.9, unit: 'percent', asOf: dataDay }] },
    variants: [{ variant: 'base', blocks: [block('a', `${md} S&P 500 +0.6%`), block('b', `S&P 500 ${md} +0.9%`), block('c', '나스닥 +1.0%. 반도체 +3.0% 뒤 코스피가 오르면 판단이 바뀝니다'), block('d', `${md} 종가 나스닥 100 +1.3%`, [`${md} 나스닥 100 +1.3%`])] }] }] } } }] });
  const viol = planted.checks.filter((c) => c.inv === 'I8' && !c.ok);
  check('S', 'self-test', 'I8 page pair detector (block vs block, block vs typed chat row)', viol.length === 2 && viol.every((c) => /\[a\]/.test(c.example.A + c.example.B)), { what: `planted 0.6 vs 0.9 on one date: ${viol.length} violations` });
  check('S', 'self-test', 'extractor keeps ambiguous and conditional figures out', !planted.checks.some((c) => /\[c\]/.test(`${c.example?.A}${c.example?.B}`)) && extractor.extract('나스닥 +1.0%').facts.length === 0 && extractor.extract('VIX 15 미만이면 양호').facts.length === 0, { what: 'bare 나스닥, a conditional threshold' });
  check('S', 'self-test', 'render throw names its src file:line', planted.checks.some((c) => c.inv === 'R' && c.reader === 'src/ui/components/planted.js:10'), { what: 'planted render error' });
  const fake = createFakeDocument();
  const [page] = parseHtmlInto(fake, '<div id="page-x"><section id="blk-a" title="툴팁 1.5%">S&amp;P 500 <b>+0.6%</b></section><details id="fold"><summary>요약</summary>본문</details></div>');
  const parsed = blocksOf(page);
  check('S', 'self-test', 'DOM harness parses the shell into blocks with hover text and folds', parsed.find((b) => b.id === 'blk-a')?.text === 'S&P 500 +0.6%' && parsed.find((b) => b.id === 'blk-a')?.hover[0] === '툴팁 1.5%' && page.querySelectorAll('details').length === 1, { what: JSON.stringify(parsed).slice(0, 200) });
  const v = (text) => absenceVerdict('earningsBrief', [{ id: 'ticker-hero-context', text, hidden: false }])?.verdict;
  check('S', 'self-test', 'I9 absence verdicts', v('') === 'silent' && v('11/17 실적 발표: EPS 예상 대비 +6.1%.') === 'wrong' && v('최근 실적 자료 없음') === 'truthful', { what: `${v('')} ${v('11/17 실적 발표: EPS')} ${v('최근 실적 자료 없음')}` });
  const PH = await import(pathToFileURL(join(root, 'src/domain/market/session/session-phase.js')).href);
  check('S', 'self-test', 'replay phase classifier', phaseOf(Date.parse('2026-11-28T17:00:00Z'), PH) === 'US closed · KR closed' && /^US open/.test(phaseOf(Date.parse('2026-12-01T16:00:00Z'), PH)), { what: phaseOf(Date.parse('2026-11-28T17:00:00Z'), PH) });
  const capTest = capabilityMatrix({ rows: { ZZZZ: { valuationPrice: 1 }, YYYY: { valuationPrice: 1 } }, profileKeys: new Set(['YYYY']), briefKeys: new Set(), themeKeys: new Set(), listing: new Map(), nextEarnings: () => null, krStoryLines: () => 0, issuerKey });
  check('S', 'self-test', 'capability matrix finds a symbol with nothing', capTest.nothing.join() === 'ZZZZ', { what: capTest.nothing.join() });
  // I4 pending close: a face header on an older close is caught, a stock card's own missing-bars line and a per-value
  // date inside a row are not, and a header on the pending close itself is not older.
  const hdr = (text) => !!olderCloseHeader(text, '2026-12-04');
  check('S', 'self-test', 'I4 pending-close header detector', hdr('12/3 종가 기준. 반등 단계는 확인 상승일(3/6) 그대로입니다.') && !hdr('Apple AAPL 값 없음 12/3 종가 기준 일봉 값 없음 원자료 표')
    && !hdr('하이일드 스프레드와 변동성 지수의 상태는 양호합니다, 하이일드 368bp, 12/3 기준') && !hdr('국채 10년 5.08% 보합, 1일 0bp, 12/3 기준 달러지수 104.84') && hdr('12/3 기준 국채 10년 5.08%') && !hdr('12/4 종가 기준.'), { what: 'header / missing-bars card / per-value date / page close' });
  // I4 row session: judged when the artifact was written, so a clock before the data (the same day's pre-market on data
  // cut after that day's close) does not count the row's own session as "ahead"; a row a session past that still does.
  const preMarket = Date.parse('2026-12-03T13:00:00Z'), writtenAfterClose = Date.parse('2026-12-03T22:30:00Z');
  const atWrite = completedWhenWritten('US', preMarket, writtenAfterClose);
  // Data identity: a rise fails only on the pinned data the baseline names; a must-be-zero rule fails on any data; a
  // baseline taken on unpinned data never enforces.
  {
    const pin = 'a'.repeat(40);
    const base = { data: `pinned fixture ${pin}`, mustBeZero: ['I1:x'], max: { 'I2:y': 1, 'I1:x': 0 } };
    const same = ratchetVerdict({ baseline: base, counts: { 'I2:y': 2, 'I1:x': 0 }, runSha: pin });
    const other = ratchetVerdict({ baseline: base, counts: { 'I2:y': 2, 'I1:x': 0 }, runSha: 'b'.repeat(40) });
    const live = ratchetVerdict({ baseline: base, counts: { 'I2:y': 9, 'I1:x': 0 }, runSha: null });
    const zeroLive = ratchetVerdict({ baseline: base, counts: { 'I2:y': 0, 'I1:x': 1 }, runSha: null });
    const unpinned = ratchetVerdict({ baseline: { ...base, data: 'pinned commit not in clone; working-tree public-data' }, counts: { 'I2:y': 2 }, runSha: null });
    const ok = same.fail && same.enforced && !other.fail && other.rises.length === 1 && !live.fail && !live.enforced && zeroLive.fail && zeroLive.zero.length === 1 && !unpinned.fail && !unpinned.enforced
      && ZERO_ON_ANY_DATA('I1:next earnings date') && !ZERO_ON_ANY_DATA('I1:KR weight row weight is a share') && !ZERO_ON_ANY_DATA('I2:last report day behind the newest report on file');
    check('S', 'self-test', 'ratchet verdict by data identity (pinned / other pin / live / must-be-zero / unpinned baseline)', ok, { what: JSON.stringify({ same, other, live, zeroLive, unpinned }).slice(0, 300) });
  }
  check('S', 'self-test', 'I4 row session judged at the artifact\'s write time', atWrite === '2026-12-03' && completedWhenWritten('US', preMarket, 0) === '2026-12-02' && !('2026-12-03' > atWrite) && '2026-12-04' > atWrite, { what: `${atWrite} / ${completedWhenWritten('US', preMarket, 0)}` });
}
// The not-covered list, for the browser-tier sweep and the gate's own count.
const UNCOVERED_FILE = join(root, 'scripts/reflection-sweep-uncovered.json');
if (!REPLAY_DIR && domResults.some((r) => r.result)) {
  writeFileSync(UNCOVERED_FILE, `${JSON.stringify({ note: 'Written by scripts/ci-reflection-sweep-check.mjs (DOM tier, scripts/lib/reflection-dom.mjs): route blocks the node runtime could not read, with the owner (src/ui file:line naming the id, else the index.html shell line) and why. The browser-tier sweep reads this list.', dataDay, clocks: domResults.filter((r) => r.result).map((r) => r.clock.id), blocks: PAGES.uncovered }, null, 1)}\n`);
}
for (const [route, stat] of Object.entries(i8)) {
  const entry = cell('I8', `route ${route}`, null);
  entry.cells += stat.pairs; entry.violations += stat.disagreements; entry.examples.push(...stat.examples);
}
// ---- output ----
const rows = [...tally.values()].sort((a, b) => a.inv.localeCompare(b.inv) || b.violations - a.violations);
const byInv = Object.keys(INVARIANTS).map((inv) => {
  const list = rows.filter((r) => r.inv === inv);
  return { inv, cells: list.reduce((s, r) => s + r.cells, 0), violations: list.reduce((s, r) => s + r.violations, 0), rules: list.length };
});
const pad = (v, n) => String(v ?? '').padEnd(n);
const lpad = (v, n) => String(v ?? '').padStart(n);
const seconds = ((RealDate.now() - started) / 1000).toFixed(1);
const heavyCount = FULL ? keys.length : SAMPLE.size;
console.log(`Reflection sweep: ${keys.length} symbols (${universeKeys.size} canonical screener rows, ${keys.length - universeKeys.size} more from per-symbol artifacts) x ${CLOCKS.length} clock points; data ${DATA.note}, data day ${dataDay}; ${readerCalls} reader results; next-report finder ${FINDER.file}.`);
console.log(`Heavy readers (company model, subject packet): ${FULL ? 'whole universe at every clock' : `whole universe at ${CORE_CLOCKS.size} clocks (${[...CORE_CLOCKS].join(', ')}), stratified sample of ${heavyCount} at all ${CLOCKS.length}`}. Strata: ${[...strata].map(([name, list]) => `${name} ${list.length}`).join(', ')}.`);
console.log('\nClock points:'); for (const c of CLOCKS) console.log(`  ${new RealDate(c.ms).toISOString().slice(0, 16)}Z  ${c.label}`);
console.log('\nInvariant summary:');
console.log(`  ${pad('inv', 4)} ${lpad('cells', 10)} ${lpad('violations', 10)}  rule classes  meaning`);
for (const r of byInv) console.log(`  ${pad(r.inv, 4)} ${lpad(r.cells, 10)} ${lpad(r.violations, 10)}  ${lpad(r.rules, 12)}  ${INVARIANTS[r.inv]}`);
console.log('\nRules (violations first):');
for (const r of rows) {
  if (!r.violations && !VERBOSE) continue;
  const id = `${r.inv}:${r.rule}`;
  console.log(`  ${pad(r.inv, 3)} ${lpad(r.violations, 7)} / ${lpad(r.cells, 8)}  ${r.rule}${STRUCTURAL.has(`${r.inv}:${r.rule}`) || r.inv === 'S' ? '  [structural]' : ''}  · symbols ${r.symbols.size} · readers: ${[...r.readers].join(' ; ').slice(0, 200)}`);
  if (r.clocks.size) console.log(`        by clock: ${[...r.clocks].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([c, n]) => `${c} ${n}`).join(', ')}`);
  for (const example of r.examples) console.log(`        e.g. ${JSON.stringify(example).slice(0, 300)}`);
  void id;
}
const clean = rows.filter((r) => !r.violations);
console.log(`\nRules with no violation (${clean.length}): ${clean.map((r) => `${r.inv}:${r.rule} (${r.cells})`).join('; ')}`);
console.log('\nI8 one page, one basis (blocks = src/ui modules the route-owners page reaches; chat = src/ai/context|tools files sharing a fact reader):');
console.log(`  ${pad('route', 13)} ${lpad('blocks', 6)} ${lpad('driven', 6)} ${lpad('chat', 5)} ${lpad('driven', 6)} ${lpad('in pairs', 8)} ${lpad('pairs', 9)} ${lpad('disagree', 8)}  top classes`);
for (const [route, table] of Object.entries(ROUTE_TABLE)) {
  const stat = i8[route];
  const blocks = table.filter((b) => b.kind === 'block'), chat = table.filter((b) => b.kind === 'chat');
  console.log(`  ${pad(route, 13)} ${lpad(blocks.length, 6)} ${lpad(blocks.filter((b) => b.driven.length).length, 6)} ${lpad(chat.length, 5)} ${lpad(chat.filter((b) => b.driven.length).length, 6)} ${lpad(stat.blocksSeen.size, 8)} ${lpad(stat.pairs, 9)} ${lpad(stat.disagreements, 8)}  ${[...stat.byKey].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, n]) => `${k} ${n}`).join('; ')}`);
}
for (const [route, stat] of Object.entries(i8)) for (const example of stat.examples.slice(0, VERBOSE ? 5 : 2)) console.log(`    ${route} example ${JSON.stringify(example).slice(0, 420)}`);
console.log('  Not covered (blocks no driven reader reaches: DOM-only, or a reader the sweep does not call), by route:');
for (const [route, table] of Object.entries(ROUTE_TABLE)) {
  const missing = table.filter((b) => !b.driven.length);
  console.log(`    ${route}: ${missing.length} of ${table.length} not covered${VERBOSE ? ` — ${missing.map((b) => `${b.kind === 'chat' ? 'chat:' : ''}${b.file.replace(/^src\//, '')}`).join(', ')}` : ''}`);
}
// The DOM tier.
console.log(`\nDOM tier (whole runtime booted in node, real shell and data, ${DOM_CLOCKS.length} clock(s): ${domResults.map((r) => `${r.clock.id} ${r.result ? `${(r.ms / 1000).toFixed(1)}s` : `FAILED code ${r.code}`}`).join(', ') || 'off'}); 종목 passes ${tickerSubjects.join(' ')}; packets ${Object.values(packetsByRoute).flat().map((p) => p.screen).join(',') || 'none'}${packetNotes.length ? ` (${packetNotes.join('; ')})` : ''}:`);
console.log(`  ${pad('route', 13)} ${lpad('blocks', 6)} ${lpad('read', 5)} ${lpad('paired', 6)} ${lpad('uncov', 5)} ${lpad('views', 5)} ${lpad('folds', 5)} ${lpad('tabs', 5)} ${lpad('facts', 6)} ${lpad('pairs', 6)} ${lpad('agree', 6)} ${lpad('dated', 6)} ${lpad('unres', 6)} ${lpad('viol', 5)}`);
const domUncoveredBy = (route) => PAGES.uncovered.filter((u) => u.route === route);
for (const [route, s] of Object.entries(PAGES.routes)) {
  console.log(`  ${pad(route, 13)} ${lpad(s.blocks.size, 6)} ${lpad(s.driven.size, 5)} ${lpad(s.inPairs.size, 6)} ${lpad(domUncoveredBy(route).length, 5)} ${lpad(s.interactions.views, 5)} ${lpad(s.interactions.folds, 5)} ${lpad(s.interactions.switches, 5)} ${lpad(s.facts, 6)} ${lpad(s.pairs, 6)} ${lpad(s.agree, 6)} ${lpad(s.datedApart, 6)} ${lpad(s.unresolved, 6)} ${lpad(s.violations, 5)}`);
  for (const e of s.examples.slice(0, VERBOSE ? 8 : 3)) console.log(`      violation ${JSON.stringify(e).slice(0, 520)}`);
  if (VERBOSE) for (const e of s.unresolvedExamples.slice(0, 3)) console.log(`      unresolved ${JSON.stringify(e).slice(0, 400)}`);
}
const uncoveredReasons = new Map();
for (const u of PAGES.uncovered) uncoveredReasons.set(u.reason.replace(/: ".*$/, ''), (uncoveredReasons.get(u.reason.replace(/: ".*$/, '')) || 0) + 1);
console.log(`  uncovered blocks ${PAGES.uncovered.length} (scripts/reflection-sweep-uncovered.json): ${[...uncoveredReasons].map(([r, n]) => `${n} ${r}`).join('; ')}`);
if (PAGES.errors.length) console.log(`  render errors ${PAGES.errors.length}: ${[...new Set(PAGES.errors.map((e) => e.error.split(' | ').slice(0, 2).join(' | ')))].slice(0, 4).join(' || ')}`);
// I9 and the capability matrix.
const absenceCounts = {};
for (const a of PAGES.absence) { const k = `${a.capability}`; absenceCounts[k] ||= { truthful: 0, omitted: 0, silent: 0, wrong: 0, present: 0 }; absenceCounts[k][a.verdict] += 1; }
console.log(`\nI9 truthful absence on the 종목 passes (verdicts per lacking capability): ${Object.entries(absenceCounts).map(([k, v]) => `${k} ${JSON.stringify(v)}`).join('; ') || 'none'}`);
for (const a of PAGES.absence.filter((x) => x.verdict !== 'truthful').slice(0, VERBOSE ? 12 : 5)) console.log(`    ${a.symbol} (${a.segment}) ${a.capability}: ${a.verdict} «${String(a.text).slice(0, 100)}» — ${a.owners}`);
console.log('\nCapability matrix (canonical universe; counts of symbols that have each capability):');
const capIds = CAPABILITIES.map(([id]) => id);
console.log(`  ${pad('segment', 20)} ${lpad('n', 5)} ${capIds.map((id) => lpad(id.slice(0, 9), 9)).join(' ')}`);
for (const [segment, s] of Object.entries(CAP.bySegment).sort((a, b) => b[1].symbols - a[1].symbols)) console.log(`  ${pad(segment, 20)} ${lpad(s.symbols, 5)} ${capIds.map((id) => lpad(s[id], 9)).join(' ')}`);
console.log(`  symbols with nothing beyond the screener row: ${CAP.nothing.length}${CAP.nothing.length ? ` (${CAP.nothing.slice(0, VERBOSE ? 200 : 12).join(' ')})` : ''}`);
if (VERBOSE) for (const [id, text] of CAPABILITIES) console.log(`    ${id}: ${text}`);
console.log('\nCoverage (universe = canonical screener rows; ages in days before the data day):');
console.log(`  ${pad('artifact', 36)} ${lpad('symbols', 7)} ${lpad('in univ', 7)} ${lpad('cov%', 6)} ${lpad('p50', 5)} ${lpad('p90', 5)} ${lpad('max', 5)} ${lpad('cad.d', 6)} ${lpad('>cad', 5)} ${lpad('not in univ', 11)}`);
for (const c of coverage.rows) console.log(`  ${pad(c.artifact, 36)} ${lpad(c.symbols, 7)} ${lpad(c.inUniverse, 7)} ${lpad(c.coveragePct, 6)} ${lpad(c.ageP50 ?? '-', 5)} ${lpad(c.ageP90 ?? '-', 5)} ${lpad(c.ageMax ?? '-', 5)} ${lpad(c.cadenceDays == null ? '-' : +c.cadenceDays.toFixed(1), 6)} ${lpad(c.olderThanCadence ?? '-', 5)} ${lpad(c.notInUniverse, 11)} ${c.notInUniverseSample.join(' ')}`);
const universeOnly = [...universeKeys].filter((key) => !artifacts.filter((a) => !/^screener(\.json|-universe)/.test(a.id)).some((a) => a.entries.has(key)));
console.log(`  universe symbols in no per-symbol artifact beyond the screener: ${universeOnly.length}${universeOnly.length ? ` (${universeOnly.slice(0, 8).join(' ')})` : ''}`);
console.log(`  spelling variants of one issuer: ${coverage.variants.length}${coverage.variants.length ? `: ${coverage.variants.slice(0, 6).map((v) => `${v.key} ${JSON.stringify(v.spellings)}`).join('; ')}` : ''}`);
console.log(`\nRuntime ${seconds}s (symbols ${(timing.symbols / 1000).toFixed(1)}s, market ${(timing.market / 1000).toFixed(1)}s, wall-clock probe ${(timing.probe / 1000).toFixed(1)}s, waiting on the DOM tier after the sweep ${((timing.domWait || 0) / 1000).toFixed(1)}s; DOM children ran in parallel: ${domResults.map((r) => `${(r.ms / 1000).toFixed(1)}s`).join(', ')}).`);
rmSync(domDir, { recursive: true, force: true });
if (VERBOSE) console.log(`  reader time: ${[...readerMs].sort((x, y) => y[1] - x[1]).slice(0, 10).map(([r, ms]) => `${r} ${(ms / 1000).toFixed(1)}s`).join('; ')}`);

const pagesJson = Object.fromEntries(Object.entries(PAGES.routes).map(([route, s]) => [route, { blocks: s.blocks.size, read: s.driven.size, paired: s.inPairs.size, uncovered: domUncoveredBy(route).length, facts: s.facts, pairs: s.pairs, agree: s.agree, datedApart: s.datedApart, unresolved: s.unresolved, violations: s.violations, interactions: s.interactions, examples: s.examples }]));
const capJson = { bySegment: CAP.bySegment, nothing: CAP.nothing, capabilities: Object.fromEntries(CAPABILITIES) };
if (jsonOut) writeFileSync(jsonOut, JSON.stringify({ dataDay, clocks: CLOCKS, symbols: keys.length, byInv, rules: rows.map((r) => ({ ...r, readers: [...r.readers], symbols: r.symbols.size, clocks: Object.fromEntries(r.clocks) })), coverage, pages: pagesJson, absence: PAGES.absence, uncovered: PAGES.uncovered, capability: capJson, renderErrors: PAGES.errors.length }, null, 1));

// ---- data replay (D): sampled data commits, each a child run at its own commit time ----
let replay = null;
if (REPLAY_N && !REPLAY_DIR) {
  const tr = RealDate.now();
  const PH = await import(pathToFileURL(join(root, 'src/domain/market/session/session-phase.js')).href);
  const history = dataCommits();
  const { sample, phases } = sampleCommits(history.commits, REPLAY_N, (ms) => phaseOf(ms, PH));
  const base = join(tmpdir(), `aio-reflection-replay-${process.pid}`);
  const runOne = async (commit, i) => {
    const dir = join(base, `c${i}`), out = join(base, `c${i}.json`);
    const files = extractAt(commit.sha, dir);
    // v60.85: a commit whose artifacts fail today's contract readers is skipped and reported with that contract.
    const skipped = replayContractFailure(dir, { expand: M.expand, readHistoryRows: M.historyRows.readHistoryRows });
    if (skipped) return { ...commit, files, code: null, ms: 0, json: null, skipped };
    const t0 = RealDate.now();
    const code = await new Promise((resolve) => {
      const child = spawn(process.execPath, [join(root, 'scripts/ci-reflection-sweep-check.mjs'), '--report', '--replay-child', dir, '--clock', String(commit.ms), '--phase', commit.phase, '--json', out], { cwd: root, stdio: 'ignore' });
      const timer = setTimeout(() => child.kill(), 300000);
      child.on('exit', (c) => { clearTimeout(timer); resolve(c); });
    });
    let json = null; try { json = JSON.parse(readFileSync(out, 'utf8')); } catch (_) { /* reported */ }
    return { ...commit, files, code, ms: RealDate.now() - t0, json };
  };
  const results = [];
  for (let i = 0; i < sample.length; i += 3) results.push(...await Promise.all(sample.slice(i, i + 3).map((c, k) => runOne(c, i + k))));
  rmSync(base, { recursive: true, force: true });
  const isData = (r) => !(r.inv === 'S' || STRUCTURAL.has(`${r.inv}:${r.rule}`));
  replay = { span: history.span, commits: history.commits.length, shallow: history.shallow, phases, ms: RealDate.now() - tr, runs: results.map((r) => ({ sha: r.sha.slice(0, 9), iso: r.iso, phase: r.phase, files: r.files, code: r.code, seconds: +(r.ms / 1000).toFixed(1),
    byInv: r.json ? Object.fromEntries(r.json.byInv.map((b) => [b.inv, b.violations])) : null,
    top: r.skipped ? [`skipped: ${r.skipped}`] : r.json ? r.json.rules.filter((x) => x.violations && isData(x)).sort((a, b) => b.violations - a.violations).slice(0, 4).map((x) => `${x.inv}:${x.rule} ${x.violations}`) : [`run failed (exit ${r.code})`], skipped: r.skipped || null,
    structural: r.json ? r.json.rules.filter((x) => x.violations && !isData(x)).map((x) => `${x.inv}:${x.rule} ${x.violations}`) : [] })) };
  console.log(`\nData replay: ${results.length} commits of ${history.commits.length} data commits on file (${history.span?.from} .. ${history.span?.to}, clone ${history.shallow ? 'shallow' : 'full'}), ${phases.length} distinct session phases, ${(replay.ms / 1000).toFixed(0)}s:`);
  console.log(`  ${pad('commit', 10)} ${pad('time (UTC)', 21)} ${pad('phase', 30)} ${Object.keys(INVARIANTS).map((inv) => lpad(inv, 6)).join('')}  top data classes`);
  for (const r of replay.runs) console.log(`  ${pad(r.sha, 10)} ${pad(new Date(r.iso).toISOString().slice(0, 16), 21)} ${pad(r.phase, 30)} ${Object.keys(INVARIANTS).map((inv) => lpad(r.byInv?.[inv] ?? '-', 6)).join('')}  ${r.top.join('; ')}${r.structural.length ? `  STRUCTURAL ${r.structural.join('; ')}` : ''}`);
}

// ---- the owner's daily report (F) ----
if (DAILY) {
  const { writeDailyReport } = await import('./lib/reflection-daily.mjs');
  const baselineNow = existsSync(BASELINE) ? JSON.parse(readFileSync(BASELINE, 'utf8')) : null;
  // The previous run's counts live beside the report (the owner's folder), never in the repository.
  const lastRunFile = `${DAILY}.last-run.json`;
  const lastRun = existsSync(lastRunFile) ? JSON.parse(readFileSync(lastRunFile, 'utf8')) : null;
  const ruleCounts = Object.fromEntries(rows.map((r) => [`${r.inv}:${r.rule}`, { violations: r.violations, cells: r.cells, examples: r.examples.slice(0, 2) }]));
  writeDailyReport(DAILY, { dataDay, nowIso: new RealDate().toISOString(), A, coverage, byInv, ruleCounts, baseline: baselineNow, lastRun, pages: pagesJson, uncovered: PAGES.uncovered.length, capability: capJson, absence: PAGES.absence, replay, freshness: M.freshness.ARTIFACT_FRESHNESS || {}, invariants: INVARIANTS });
  try { writeFileSync(lastRunFile, JSON.stringify({ at: new RealDate().toISOString(), dataDay, ruleCounts: Object.fromEntries(Object.entries(ruleCounts).map(([k, v]) => [k, v.violations])) })); } catch (_) { /* the next report compares with the baseline only */ }
  console.log(`\nDaily report written: ${DAILY}`);
}

// ---- verdict: structural classes and must-be-zero rules fail on any data; the other counts are ratcheted on the
// baseline's own data ----
const structural = rows.filter((r) => r.violations && (r.inv === 'S' || STRUCTURAL.has(`${r.inv}:${r.rule}`)));
const counts = Object.fromEntries(rows.filter((r) => !(r.inv === 'S' || STRUCTURAL.has(`${r.inv}:${r.rule}`))).map((r) => [`${r.inv}:${r.rule}`, r.violations]));
let updateRefused = false;
if (UPDATE && !DATA.sha) {
  updateRefused = true;
  console.log(`\nBaseline NOT written: this run read ${DATA.note}; the ratchet is taken on the pinned fixture only (drop --live, or fetch the pinned commit).`);
} else if (UPDATE) {
  const mustBeZero = Object.keys(counts).filter((id) => ZERO_ON_ANY_DATA(id) && counts[id] === 0).sort();
  const notZero = Object.keys(counts).filter((id) => ZERO_ON_ANY_DATA(id) && counts[id] > 0);
  writeFileSync(BASELINE, `${JSON.stringify({ note: 'Ratchet of scripts/ci-reflection-sweep-check.mjs, taken on the pinned browser fixture named in `data`: per data-dependent rule, the most violations allowed on that data (a count may only fall; rewrite with --update-baseline on the pinned data after a fix lowers it or after a re-pin). On other data the counts are reported, not failed. `mustBeZero` rules fail on any data.', data: `pinned fixture ${DATA.sha}`, dataDay, mustBeZero, max: counts }, null, 1)}\n`);
  console.log(`\nBaseline written on ${DATA.note}: ${Object.keys(counts).length} rules, ${mustBeZero.length} must be zero.${notZero.length ? ` Not marked (counts above zero): ${notZero.join('; ')}` : ''}`);
}
const baselineFile = existsSync(BASELINE) ? JSON.parse(readFileSync(BASELINE, 'utf8')) : null;
const verdict = ratchetVerdict({ baseline: baselineFile, counts, runSha: DATA.sha });
if (structural.length) console.log(`\nSTRUCTURAL: ${structural.map((r) => `${r.inv}:${r.rule} ${r.violations}`).join('; ')}`);
if (!baselineFile && !UPDATE) console.log('\nNo ratchet file yet (scripts/reflection-sweep-baseline.json): run with --update-baseline once on the pinned data.');
if (verdict.zero.length) console.log(`\nMUST BE ZERO: ${verdict.zero.join('; ')}`);
if (verdict.rises.length) console.log(`\n${verdict.enforced ? 'RATCHET ROSE' : `RATCHET (reported, not failed: the baseline was taken on ${baselineFile?.data || 'unknown data'}, this run read ${DATA.note})`}: ${verdict.rises.join('; ')}`);
else if (baselineFile && !verdict.enforced) console.log(`\nRatchet compared for the report only: the baseline was taken on ${baselineFile.data || 'unknown data'}, this run read ${DATA.note}.`);
if (!REPORT && (structural.length || verdict.fail || updateRefused || (!baselineFile && !UPDATE))) process.exitCode = 1;

/**
 * The ratchet's verdict for one run: `rises` (counts above the baseline's max), `zero` (must-be-zero rules above zero),
 * `enforced` (the run read the data the baseline was taken on: screen-structure.mjs sameBaselineData), `fail`.
 */
function ratchetVerdict({ baseline, counts: now, runSha }) {
  const max = baseline?.max || null;
  const enforced = !!max && sameBaselineData(baseline.data, runSha);
  const rises = max ? Object.entries(now).filter(([id, n]) => n > (max[id] ?? 0)).map(([id, n]) => `${id}: ${n} > ${max[id] ?? 0}`) : [];
  const zero = (Array.isArray(baseline?.mustBeZero) ? baseline.mustBeZero : []).filter((id) => (now[id] || 0) > 0).map((id) => `${id}: ${now[id]}`);
  return { enforced, rises, zero, fail: zero.length > 0 || (enforced && rises.length > 0) };
}
