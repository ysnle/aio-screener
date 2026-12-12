// The candidate archive records the page's own default ranking before outcomes exist and
// measures each stock on its own completed-session calendar. Fixture checks (no network):
//  1. the producer ranks the published artifacts through the page's read path (same identity
//     builder the page uses), and the entry's top fifth is ordered by that ranking;
//  2. an outcome appears only after 21 later sessions exist, and equals the equal-weight mean;
//  3. a stale-feed stock (last bar before the anchor) is not measured, not shifted;
//  4. measured entries are never overwritten by a same-date re-run; old lists are trimmed;
//  5. the summary only averages entries of the latest model identity;
//  6. the published artifact (when present) is the declared schema with a consistent summary;
//  7. the candidate model is ranked on the same rows, recorded beside the entry as `shadow`, measured on
//     the entry's dates and summarized on its own identity, while the default ranking keeps its own definitions.
import { mkdtemp, readFile, writeFile, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  CANDIDATE_ARCHIVE_POLICY, CANDIDATE_ARCHIVE_SCHEMA, CANDIDATE_SHADOW_MODEL, repeatedKoreanSessions, anchorSessionDates, buildCandidateEntry, buildShadowRecord, emptyCandidateArchive,
  fillCandidateOutcomes, forwardReturn, rankPublishedScreener, signedYields, spearman, summarizeCandidateArchive, upsertCandidateEntry
} from './lib/candidate-archive.mjs';
import { buildPopulationRankingIdentity, buildRankingIdentity } from '../src/domain/screener/model-fingerprint.js';
import { INDEPENDENT_MIN, independentEvidence } from '../src/domain/screener/candidate-record.js';

const fail = (message) => { throw new Error(`[candidate-archive] ${message}`); };
const root = new URL('../', import.meta.url);

// 1. Page-path ranking on the repository artifacts.
const screener = JSON.parse(await readFile(new URL('public-data/screener.json', root), 'utf8'));
const now = Date.parse(screener.asOf) + 60_000;
// The shadow model's 12-1 momentum reads ret12m, which the factor lane publishes from the 2y history. Until
// the repository's snapshot carries it, the fixture ranks a temporary copy where ret12m is derived from ret6m, so the
// shadow path is still exercised; once the snapshot has the field, the published values are used unchanged.
let rankRoot = root;
if (!Object.values(screener.data || {}).some((row) => Number.isFinite(row?.ret12m))) {
  const dir = await mkdtemp(join(tmpdir(), 'aio-candidate-'));
  await mkdir(join(dir, 'public-data'));
  for (const name of ['screener-universe.json', 'model-validation-status.json', 'sec-fiscal-history.json']) {
    try { await writeFile(join(dir, 'public-data', name), await readFile(new URL(`public-data/${name}`, root))); } catch (_) { /* optional input */ }
  }
  const data = Object.fromEntries(Object.entries(screener.data || {}).map(([sym, row]) => [sym, Number.isFinite(row?.ret6m) ? { ...row, ret12m: Math.round(row.ret6m * 150) / 100 } : row]));
  await writeFile(join(dir, 'public-data', 'screener.json'), JSON.stringify({ ...screener, data }));
  rankRoot = pathToFileURL(`${dir}/`);
}
const { ranking, shadowRanking } = await rankPublishedScreener({ root: rankRoot, now });
if (!ranking?.available || !(ranking.rows || []).some((row) => Number.isFinite(row.rank))) fail('page-path ranking did not produce ranks from the published artifacts');
const identity = buildPopulationRankingIdentity(ranking);
if (!identity) fail('ranking identity missing');
// 2026-10-17 audit: the entry pools every market's ranked rows, so a model change in any one market (here KR alone)
// must change the identity; a single-market ranking keeps the plain buildRankingIdentity string.
// refresh-screener 12/3 21:13Z: the check changed the first non-US market even when that market was unavailable
// (its rows a session behind, so it ranked nothing and is rightly left out of the identity), and failed on the data of the
// day. It now changes an available market of the live ranking, and always runs on a fixed two-market ranking too.
{
  const pooledChangeMoves = (pooled, label) => {
    const available = Object.keys(pooled.byMarket || {}).filter((market) => pooled.byMarket[market]?.available !== false);
    if (available.length < 2) return false;
    const other = available.find((market) => market !== 'US') || available[1];
    const changed = { ...pooled, byMarket: { ...pooled.byMarket, [other]: { ...pooled.byMarket[other], appliedFactorWeights: { momentum: 1 }, activeFactors: ['momentum'] } } };
    if (buildPopulationRankingIdentity(changed) === buildPopulationRankingIdentity(pooled)) fail(`${label}: a ${other}-only model change left the pooled identity unchanged`);
    return true;
  };
  const model = (weights) => ({ available: true, appliedFactorWeights: weights, activeFactors: Object.keys(weights) });
  const fixed = { byMarket: { US: model({ momentum: 0.5, trend: 0.5 }), KR: model({ momentum: 0.4, trend: 0.3, lowvol: 0.3 }) } };
  if (!pooledChangeMoves(fixed, 'fixed two-market ranking')) fail('the fixed two-market ranking must exercise the pooled identity');
  const liveExercised = pooledChangeMoves(ranking, 'published ranking');
  const unavailable = { byMarket: { ...fixed.byMarket, KR: { ...fixed.byMarket.KR, available: false } } };
  if (buildPopulationRankingIdentity(unavailable) !== buildRankingIdentity(fixed.byMarket.US)) fail('an unavailable market must stay out of the pooled identity');
  if (!liveExercised) console.log(`[candidate-archive] published ranking has ${Object.keys(ranking.byMarket || {}).filter((m) => ranking.byMarket[m]?.available !== false).length} available market(s); pooled-identity property checked on the fixed ranking only`);
  const single = { appliedFactorWeights: { momentum: 0.5, trend: 0.5 }, activeFactors: ['momentum', 'trend'] };
  if (buildPopulationRankingIdentity({ ...single, byMarket: { US: single } }) !== buildRankingIdentity(single)) fail('a single-market identity must keep the buildRankingIdentity string');
}

// Synthetic completed-session calendars: 30 sessions; anchor at index 5 → forward index 26.
const days = Array.from({ length: 30 }, (_, i) => new Date(Date.UTC(2026, 0, 5 + i)).toISOString().slice(0, 10));
const ranked = ranking.rows.filter((row) => Number.isFinite(row.rank));
const series = new Map(ranked.map((row, i) => {
  const growth = 1 + (i % 7) / 100;
  return [row.sym, { dates: days.slice(0, 6), adjCloses: days.slice(0, 6).map((_, d) => 100 * growth ** d) }];
}));
const anchors = anchorSessionDates(series);
const entry = buildCandidateEntry({ ranking, sessionDates: anchors, recordedAt: '2026-01-10T22:00:00Z' });
if (!entry || entry.identity !== identity) fail('entry identity must be the ranking identity the page builds');
const top = entry.top.split(',');
const rankOf = new Map(ranked.map((row) => [row.sym, row.rank]));
if (top.length !== Math.floor(ranked.length / 5) || top.some((sym, i) => i && rankOf.get(sym) > rankOf.get(top[i - 1]))) fail('top fifth is not ordered by the page rank');
if (entry.date !== days[5]) fail(`anchor session must be the series' common last bar: ${entry.date}`);

// 2. No outcome before 21 later sessions; then the exact equal-weight mean.
const archive = emptyCandidateArchive();
upsertCandidateEntry(archive, entry);
if (fillCandidateOutcomes(archive, series) !== 0 || archive.entries[0].outcome) fail('outcome filled before the forward window closed');
for (const [sym, s] of series) {
  const i = ranked.findIndex((row) => row.sym === sym);
  const growth = 1 + (i % 7) / 100;
  s.dates = days.slice(0, 27);
  s.adjCloses = s.dates.map((_, d) => 100 * growth ** d);
}
// 3. One top stock's feed stopped before the anchor: it must not be measured.
const staleSym = top[0];
series.set(staleSym, { dates: days.slice(0, 4), adjCloses: [1, 1, 1, 1] });
if (fillCandidateOutcomes(archive, series) !== 1) fail('outcome not filled after the forward window closed');
const outcome = archive.entries[0].outcome;
const expectedTop = top.slice(1).map((sym) => forwardReturn(series.get(sym), entry.date).value);
const meanTop = expectedTop.reduce((a, b) => a + b, 0) / expectedTop.length * 100;
if (Math.abs(outcome.topPct - Math.round(meanTop * 1000) / 1000) > 0.0011) fail(`top mean mismatch ${outcome.topPct} vs ${meanTop}`);
if (outcome.measured.top !== top.length - 1 || outcome.listed.top !== top.length) fail('stale-feed stock must be listed but not measured');
if (outcome.forwardDate !== days[26]) fail(`forward date must be 21 sessions after the anchor: ${outcome.forwardDate}`);

// 4. Same-date re-run keeps the measured entry; old lists are trimmed, outcomes stay.
if (upsertCandidateEntry(archive, { ...entry, top: 'X' }) !== 'kept-measured' || archive.entries[0].top === 'X') fail('a measured entry was overwritten');
fillCandidateOutcomes(archive, series, { today: '2026-06-01' });
if (archive.entries[0].top || archive.entries[0].universe || !archive.entries[0].outcome) fail('retention must drop old lists and keep the outcome');

// 5. Summary averages only the latest identity.
const other = { ...entry, date: days[6], identity: 'other-model', outcome: { spreadPct: 99, topVsUniversePct: 99 } };
upsertCandidateEntry(archive, other);
let summary = summarizeCandidateArchive(archive);
if (summary.identity !== 'other-model' || summary.measured !== 1 || summary.meanSpreadPct !== 99) fail('summary must restart at a model change');
archive.entries.pop();
summary = summarizeCandidateArchive(archive);
if (summary.measured !== 1 || summary.identity !== identity) fail('summary identity drifted');

// 7. Shadow record: same rows, its own definitions and identity, measured on the entry's dates, summarized apart.
if (ranking.factorDefinitions?.momentum !== 'twelve-minus-one' || ranking.factorDefinitions?.value !== 'positive-multiples' || ranking.factorDefinitions?.quality !== 'profitability') fail('the default ranking must keep its own factor definitions');
const shadow = buildShadowRecord({ shadowRanking });
if (!shadow || shadow.model !== CANDIDATE_SHADOW_MODEL.id || !shadow.identity.startsWith(`${CANDIDATE_SHADOW_MODEL.id}:`)
  || shadowRanking.factorDefinitions?.momentum !== 'blend-1-3-6' || shadowRanking.factorDefinitions?.value !== 'positive-multiples' || shadowRanking.factorDefinitions?.quality !== 'roe-margin-growth' || shadow.identity === entry.identity) fail('shadow ranking/record missing or not the former default model');
// v60.19 (Codex numbers audit): the shadow identity is a fingerprint of every market's applied model and its formulas —
// a Korean-only weight change or a formula change starts a new shadow record (it read the US weights alone).
{
  const shadowWith = (market, patch) => ({ ...shadowRanking, byMarket: { ...(shadowRanking.byMarket || { US: shadowRanking }), [market]: { ...(shadowRanking.byMarket?.[market] || shadowRanking), ...patch } } });
  // The changed KR model is an available one: on a day the published KR rows are a session behind, KR ranks nothing and
  // the unchanged record leaves it out, which is not the case this asks about (refresh-screener 12/3 21:13Z).
  const krChanged = buildShadowRecord({ shadowRanking: shadowWith('KR', { available: true, appliedFactorWeights: { momentum: 1 }, activeFactors: ['momentum'] }) });
  const formulaChanged = buildShadowRecord({ shadowRanking: shadowWith('US', { factorDefinitions: { ...shadowRanking.factorDefinitions, momentum: 'twelve-minus-one' } }) });
  if (!/^legacy-blend-v\d+:[0-9a-f]{16}$/.test(shadow.identity) || krChanged?.identity === shadow.identity || formulaChanged?.identity === shadow.identity
    || buildShadowRecord({ shadowRanking })?.identity !== shadow.identity) fail(`v60.19 the shadow identity must fingerprint every market's applied weights and formulas: ${JSON.stringify({ shadow: shadow.identity, kr: krChanged?.identity, formula: formulaChanged?.identity })}`);
  const definitionsChanged = { ...ranking, byMarket: { US: { ...(ranking.byMarket?.US || ranking), factorDefinitions: { ...ranking.factorDefinitions, momentum: 'blend-1-3-6' } } } };
  if (buildPopulationRankingIdentity(definitionsChanged) === buildPopulationRankingIdentity({ ...ranking, byMarket: { US: ranking.byMarket?.US || ranking } })) fail('v60.19 the ranking identity must change with the factor formulas');
}
const loss = signedYields('X', { price: 10, shares: 1e6 }, { quarters: { X: '2025-03-31:1:-1:r;2025-06-30:1:-1:r;2025-09-30:1:-1:r;2025-12-31:1:-1:d' }, data: { X: '2025-12-31:4:-4:5::::1' } });
if (loss.earningsYieldTtm !== -0.4 || loss.bookYield !== 0.5) fail(`signed yields must keep a loss negative: ${JSON.stringify(loss)}`);
// A filer whose last quarter / fiscal year ended years ago has no current yield.
const staleYields = signedYields('X', { price: 10, shares: 1e6 }, { quarters: { X: '2025-03-31:1:-1:r;2025-06-30:1:-1:r;2025-09-30:1:-1:r;2025-12-31:1:-1:d' }, data: { X: '2025-12-31:4:-4:5::::1' } }, Date.parse('2028-06-01T00:00:00Z'));
if (staleYields.earningsYieldTtm !== null || staleYields.bookYield !== null) fail(`signed yields must drop periods older than the fundamental age limit: ${JSON.stringify(staleYields)}`);
const shadowArchive = emptyCandidateArchive();
const shadowSeries = new Map([...new Set([...String(entry.universe || '').split(','), ...shadow.universe.split(',')].filter(Boolean))]
  .map((sym, i) => [sym, { dates: days.slice(0, 27), adjCloses: days.slice(0, 27).map((_, d) => 100 * (1 + (i % 5) / 100) ** d) }]));
upsertCandidateEntry(shadowArchive, { ...entry, shadow: { ...shadow } });
fillCandidateOutcomes(shadowArchive, shadowSeries);
const shadowSummary = summarizeCandidateArchive(shadowArchive).shadow;
if (!shadowArchive.entries[0].shadow.outcome || shadowSummary?.measured !== 1 || shadowSummary.identity !== shadow.identity) fail('shadow outcome/summary not recorded beside the default entry');

// 8. (v58.XX expertise review) rank IC per market and evidence from non-overlapping entries only.
if (spearman([1, 2, 3, 4], [10, 20, 30, 40]) !== 1 || spearman([1, 2, 3, 4], [4, 3, 2, 1]) !== -1 || spearman([1, 2], [1, 2]) !== null) fail('spearman rank correlation drifted');
if (!outcome.rankIc || !Object.values(outcome.rankIc).every((row) => row.listed >= row.measured)) fail(`outcome must carry a per-market rank IC with listed/measured counts: ${JSON.stringify(outcome.rankIc)}`);
{
  const mk = (i, ic) => ({ date: `2026-${String(1 + Math.floor(i / 28)).padStart(2, '0')}-${String(1 + (i % 28)).padStart(2, '0')}`, outcome: { rankIc: { US: { ic } }, topVsUniversePct: ic } });
  const daily = Array.from({ length: 300 }, (_, i) => mk(i, 0.02 + (i % 3) * 0.01));
  daily.forEach((item, i) => { item.outcome.forwardDate = daily[Math.min(i + 30, daily.length - 1)].date; });
  const ev = independentEvidence(daily);
  if (ev.n !== 11 || ev.decision !== 'insufficient') fail(`overlapping daily entries must collapse to non-overlapping ones and stay insufficient below ${INDEPENDENT_MIN}: ${JSON.stringify({ n: ev.n, d: ev.decision })}`);
  const spaced = Array.from({ length: 14 }, (_, i) => ({ ...mk(i * 2, i % 2 ? 0.05 : -0.05), outcome: { rankIc: { US: { ic: i % 2 ? 0.05 : -0.05 } }, forwardDate: mk(i * 2 + 1, 0).date } }));
  if (independentEvidence(spaced).decision !== 'not-supported') fail('a zero-mean IC record must not be read as support');
  const pos = spaced.map((item, i) => ({ ...item, outcome: { ...item.outcome, rankIc: { US: { ic: 0.04 + (i % 2) * 0.01 } } } }));
  if (independentEvidence(pos).decision !== 'supported') fail('a consistently positive IC record must be read as support');
}

// 6. Published artifact, when the producer has written one.
let published = null;
try { published = JSON.parse(await readFile(new URL('public-data/screener-candidate-archive.json', root), 'utf8')); } catch (_) { /* first producer run pending */ }
if (published) {
  if (published.schemaVersion !== CANDIDATE_ARCHIVE_SCHEMA || !Array.isArray(published.entries)) fail('published archive schema drifted');
  const recomputed = summarizeCandidateArchive(published);
  if (!('independent' in (published.summary || {}))) delete recomputed.independent; // written by the next producer run
  // The scopes and per-market windows: a summary written before them is compared on its own keys.
  if (!('previousModelMeasured' in (published.summary || {}))) {
    for (const key of ['previousModelMeasured', 'sameModelFirstDate', 'firstOutcome']) delete recomputed[key];
    if (recomputed.independent) delete recomputed.independent.byMarket;
  }
  if (JSON.stringify(recomputed) !== JSON.stringify(published.summary)) fail('published summary does not match its entries');
  if (published.entries.some((item) => item.outcome && item.outcome.costs !== 'not-modelled')) fail('outcome must declare costs not modelled');
  // Entries are keyed by the US session; the Korean leg can repeat (30 published entries carried 4 repeats). The record
  // names those entries, and the decision evidence never contains two entries of one Korean session.
  const repeats = repeatedKoreanSessions(published.entries);
  const measuredEntries = published.entries.filter((item) => item.outcome);
  const chosen = new Set(independentEvidence(measuredEntries).dates);
  const chosenKr = measuredEntries.filter((item) => chosen.has(item.date)).map((item) => item.sessionDates?.KR).filter(Boolean);
  if (new Set(chosenKr).size !== chosenKr.length) fail(`v60.16 the non-overlapping evidence holds one Korean session twice: ${chosenKr.join(' ')}`);
  if ('repeatedKoreanSessions' in published && JSON.stringify(published.repeatedKoreanSessions) !== JSON.stringify(repeats)) fail('v60.16 the published list of repeated Korean sessions does not match its entries');
}
{
  const entries = [{ date: '2026-10-07', sessionDates: { US: '2026-10-07', KR: '2026-10-08' } }, { date: '2026-10-08', sessionDates: { US: '2026-10-08', KR: '2026-10-08' } }, { date: '2026-10-09', sessionDates: { US: '2026-10-09', KR: '2026-10-12' } }];
  if (repeatedKoreanSessions(entries).join() !== '2026-10-08') fail('v60.16 an entry whose Korean session equals the previous entry\'s must be named as a repeat');
  if (!/no execution lag/.test(CANDIDATE_ARCHIVE_POLICY) || !/same Korean session/.test(CANDIDATE_ARCHIVE_POLICY) || emptyCandidateArchive().policy !== CANDIDATE_ARCHIVE_POLICY) fail('v60.16 the archive policy must state the same-close entry and the repeated Korean session');
}
console.log(JSON.stringify({ ok: true, ranked: ranked.length, quintile: top.length, published: published ? published.entries.length : 'pending-first-run' }));
