import { readScreenerPageSource } from './lib/screener-page-source.mjs'; // The page is split under src/ui/pages/screener/
import { DATA_PUBLISH_SETS, publishSetPaths, workflowPublishes } from './lib/data-publish-sets.mjs';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';
import { runInNewContext } from 'node:vm';
import { readProducerSource } from './lib/producer-source.mjs'; // fetch-data.mjs + the lib modules split out of it
import { backtestFactors, deriveCyclePublication, deriveFactorQuality, deriveTickerNewsLineage, writeMacroCalendar } from './fetch-data.mjs';
import { mergeProducedMacroCalendar } from '../src/data/macro-calendar.js';
import { FOMC_RECHECK_MS, buildIsmRuleEvents, deriveFedPolicyRate, parseFomcCalendarHtml, selectFomcMeetings } from './lib/official-calendars.mjs';
import { factorScopesByMarket, marketOfSymbol, sessionDateInMarket, timeZoneForMarket } from '../src/domain/market/session/session-time.js';
import { FACTOR_FRESHNESS_MS } from '../src/domain/screener/factor-ranks.js';
import { percentileRank01, spearman } from './lib/rank-statistics.mjs';
import { SHARED_AI_MODEL, SHARED_AI_PROFILES as ANALYSIS_PROFILES, extractMessageText, requestSharedAnalysis, resolveSharedAiConfig } from './lib/ai-shared-analysis.mjs';
import { AI_ROUTE_PATH } from '../src/domain/ai/worker-contract.js';
import { marketAnalysisDiagnostic, aiProviderRefusal, aiReadingOutage, summarizeOperationalChecks, workflowCadence, operationalSummary, WATCHDOG_THRESHOLDS } from './lib/operational-health.mjs';
import { expandScreenerArtifact } from '../src/data/screener-extended.js'; // Core row encoding
import { parseHoldings } from './fetch-sp500-weights.mjs';
import { softenReaderDuty } from './lib/market-analysis-validate.mjs';
import { runSections } from './lib/gate-sections.mjs';
import { watchdogGates } from './lib/qa-live-data.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (path) => readFileSync(join(root, path), 'utf8');
const exists = (path) => existsSync(join(root, path));

const errors = [];
const check = (label, condition, detail = '') => {
  if (!condition) errors.push(label + (detail ? ': ' + detail : ''));
};
const report = () => {
  const failed = errors.splice(0);
  if (!failed.length) return;
  console.error('Data pipeline contract check failed:');
  failed.forEach((error) => console.error(' - ' + error));
  process.exit(1);
};
const barStartBasis = 'bar-start';

// The pipeline contracts are code (a few borrow a published file as realistic input); the published screener's
// session contract is a data section that also runs in a data run.
await runSections('data-pipeline', [
['contracts', async () => {

// The IVV holdings file renamed 'Weight (%)' to 'Market Weight'; both headers parse (stale since 10/27).
for (const weightHeader of ['Weight (%)', 'Market Weight']) {
  const csv = `Fund Holdings as of,"Nov 05, 2026"

Ticker,Name,Type,Sector,Asset Class,Market Value,${weightHeader}
"AAPL","APPLE","EQUITY","Information Technology","Equity","1","7.92"
`;
  let parsed = null;
  try { parsed = parseHoldings(csv); } catch (error) { parsed = { error: error.message }; }
  const rows = parsed?.rows || parsed?.members || [];
  check(`v59.72 S&P 500 holdings parse the '${weightHeader}' header`, rows[0]?.weight === 7.92, JSON.stringify(parsed).slice(0, 200));
}

// The AI reading published '…조정 여부를 확인해야 합니다' (rendered-copy reader-duty); the ending is rewritten.
check('v59.72 AI reading reader-duty endings become state endings', softenReaderDuty('조정 여부를 확인해야 합니다. CPI를 지켜봐야 합니다. 금리를 점검할 필요가 있습니다.') === '조정 여부를 확인할 대목입니다. CPI를 지켜볼 대목입니다. 금리를 점검할 대목입니다.');
check('v59.72 the producer publishes the rewritten reading', /text: softenReaderDuty\(semantic\.text \|\| text\)/.test(read('scripts/producer/market-narrative.mjs')));

// v59.80 (hosting review 2026-11-08): the browser data re-pins itself from the live-data browser watchdog workflow;
// CodeQL skips data-only commits; hashed chunks are served cache-first by the service worker.
// 2026-12-10: the re-pin follows the producers' data shape, not the screens' verdict (ci-browser-data-fixture-check).
{
  const watchdog = read('.github/workflows/watchdog-browser.yml');
  const repin = watchdog.slice(watchdog.indexOf('\n  repin:'));
  check('v59.80 the live-data browser watchdog re-pins when the data shape moved', !/needs: browser/.test(repin) && /browser-data-fixture\.mjs check/.test(repin)
    && /browser-data-fixture\.mjs pin --sha "\$TESTED_SHA"/.test(repin) && /origin="browser-repin"/.test(repin)
    && /contents: write/.test(repin), repin.slice(0, 200));
  check('v59.80 a main re-pinned during the run is left alone', /main was re-pinned since/.test(repin));
  check('v59.80 CI runs the full scope for a re-pin', /browser-repin\) reduced=false;/.test(read('.github/workflows/ci.yml')));
  const codeql = read('.github/workflows/codeql.yml');
  check('v59.80 CodeQL ignores data-only pushes', /push:\n\s+branches: \[main\]\n\s+paths-ignore:\n\s+- 'public-data\/\*\*'/.test(codeql));
  const sw = read('sw.js');
  // The deploy's hashed stylesheet (src/chunks/responsive-<HASH>.css) rides the same rule; ci-service-worker-cache-policy-check.mjs
  // runs the built worker against it.
  check('v59.80 the service worker serves content-hashed chunks and the hashed stylesheet cache-first', /HASHED_CHUNK_RE = \/\\\/src\\\/chunks\\\/\[\^\/\?#\]\+-\[A-Z0-9\]\{8\}\\\.\(\?:js\|css\)\$\//.test(sw)
    && /HASHED_CHUNK_RE\.test\(reqUrl\.pathname\)\) \{\n\s+event\.respondWith\(\n\s+caches\.open\(CHUNK_CACHE\)/.test(sw)
    && sw.indexOf('HASHED_CHUNK_RE.test(reqUrl.pathname)') < sw.indexOf('const isVersionedShell'));
  // The bound no longer wipes the whole cache (that dropped the current build's chunks too): activation prunes to the
  // chunks this build names; ci-service-worker-cache-policy-check.mjs (hashed-stylesheet) runs it past the bound.
  check('v59.80 the chunk cache is bounded without a wipe-all', /\.then\(pruneChunkCache\)/.test(sw) && /excess = entries\.length - drop\.length - CHUNK_CACHE_MAX/.test(sw)
    && !/caches\.delete\(CHUNK_CACHE\)/.test(sw));
  check('v59.81 the freshness watchdog is not started twice per refresh', /workflow_run:\n\s+workflows: \['Deploy GitHub Pages', 'Deploy AI proxy'\]\n/.test(read('.github/workflows/data-watchdog.yml')));
  const runner = read('scripts/qa-runner.mjs');
  check('v59.81 qa-runner keeps only the newest runs and the failed batch it can rerun', /const KEEP_RUNS = 150;/.test(runner)
    && /pruneRuns\(runsDir, \{ keep: KEEP_RUNS, protect: \[runId, /.test(runner) && /failedBatchPath, 'utf8'\)\)\.runId/.test(runner));
  check('v59.80 bundled chunks are named by content hash', /chunkNames: 'chunks\/\[name\]-\[hash\]'/.test(read('scripts/lib/pages-bundle-config.mjs')));
  // v59.82 (hosting review option A): the 13F manager row store left main for the masters-store branch.
  const refresh = read('.github/workflows/refresh-data.yml');
  const fullChain = refresh.slice(refresh.indexOf('run_full_13f() {'), refresh.indexOf('\n          }\n', refresh.indexOf('run_full_13f() {')));
  const tracked = spawnSync('git', ['ls-files', '--cached', '--', 'public-data/masters/managers'], { cwd: root, encoding: 'utf8' }).stdout.trim();
  check('v59.82 the 13F manager row store is not tracked on main', !tracked && /^public-data\/masters\/managers\/$/m.test(read('.gitignore')), tracked.split('\n')[0]);
  check('v59.82 the full 13F chain restores the row store first and writes its manifest last', fullChain.indexOf('masters-managers-store.mjs restore --require') > -1
    && fullChain.indexOf('masters-managers-store.mjs restore --require') < fullChain.indexOf('collect-13f-reference.mjs')
    && fullChain.lastIndexOf('masters-managers-store.mjs manifest') > fullChain.lastIndexOf('build-masters-runtime-artifacts.mjs'));
  // The staged set and the before-commit store publish are the refresh-data publish set (scripts/lib/data-publish-sets.mjs).
  const refreshSet = DATA_PUBLISH_SETS['refresh-data'];
  check('v59.82 the commit stages the manifest, not the rows, and publishes the store before main is pushed', !publishSetPaths('refresh-data').includes('public-data/masters/managers')
    && publishSetPaths('refresh-data').includes('public-data/masters/managers-store.json')
    && refreshSet.beforeCommit.includes('git diff --staged --quiet -- public-data/masters/managers-store.json || node scripts/masters-managers-store.mjs publish'));
  check('v59.82 a failed 13F lane drops its half-rewritten row store', /git checkout -- public-data\/masters public-data\/objects\/masters\n[\s\S]{0,400}rm -rf public-data\/masters\/managers\n/.test(refresh));
}

// A failed CI browser shard reruns only its failed gates once before failing the push.
{
  const ci = read('.github/workflows/ci.yml');
  const browserJob = ci.slice(ci.indexOf('\n  browser:'), ci.indexOf('\n  attest:'));
  const shard = browserJob.slice(browserJob.indexOf('- name: Run all gates in shard'), browserJob.indexOf('- name: Upload redacted QA failure output'));
  check('v59.72 CI browser shards rerun failed gates once', /run: \|\n\s+node scripts\/qa-runner\.mjs --group \$\{\{ matrix\.group \}\} --no-cache && exit 0\n[\s\S]*\n\s+node scripts\/qa-runner\.mjs rerun-failed --no-cache\n/.test(shard), shard.slice(0, 200));
}

// Optional degradation is visible even when release-blocking gates pass.
check('P1596 warnings cannot be reported as healthy', summarizeOperationalChecks([], ['AI unavailable']).status === 'DEGRADED'
  && summarizeOperationalChecks([{ ok: false, severity: 'warning' }]).gateStatus === 'PASS'
  && summarizeOperationalChecks([{ ok: false, severity: 'error' }]).status === 'FAIL'
  && summarizeOperationalChecks([{ ok: true, severity: 'error' }]).status === 'PASS');
check('P1596 AI diagnostics retain the actual semantic failure', marketAnalysisDiagnostic({ marketAnalysis: { reason: 'metric-value-mismatch:market.vix' } }) === 'metric-value-mismatch:market.vix'
  && marketAnalysisDiagnostic({ meta: { marketAnalysisOk: true } }) === 'verified');
// The 11/10 14:51Z refresh (be745561b) — blocked on provider-http-429 for 11 h — is an operator error in the
// watchdog; a validator block or a verified reading is not.
check('v60.18 a provider refusal of the shared AI account is named as an operator error; a validator block is not',
  aiProviderRefusal({ meta: { marketAnalysisOk: false, marketAnalysisReason: 'provider-http-429' }, marketAnalysis: { status: 'blocked', reason: 'provider-http-429', semanticIssues: ['provider-http-429'] } }) === 'provider-http-429'
  && aiProviderRefusal({ meta: { marketAnalysisOk: false }, marketAnalysis: { reason: 'session-wording-mismatch:market.semis' } }) === null
  && aiProviderRefusal({ meta: { marketAnalysisOk: false }, marketAnalysis: { reason: 'provider-http-500' } }) === null
  && aiProviderRefusal({ meta: { marketAnalysisOk: true }, marketAnalysis: { reason: 'provider-http-429' } }) === null
  && /aiProviderRefusal\(data\)/.test(readFileSync(join(root, 'scripts/ci-external-pipeline-check.mjs'), 'utf8')));
// 2026-12-03..06: 67 h without a verified reading; only the credit-exhausted hours alerted. The outage clock starts at the
// first blocked or retained run, survives later blocked runs, and a fresh verified run clears it.
{
  const { applyMarketAnalysis } = await import('./producer/market-narrative.mjs');
  const t0 = Date.parse('2026-12-03T13:51:00Z');
  const run = (analysis, previous, nowMs) => applyMarketAnalysis({ meta: {}, macro: {} }, analysis, { previous, nowMs });
  const first = run({ status: 'blocked', reason: 'provider-http-405' }, null, t0);
  const later = run({ status: 'blocked', reason: 'provider-response-incomplete' }, first.marketAnalysis, t0 + 13 * 3600000);
  const kept = run({ status: 'verified', retained: { reason: 'provider-timeout' } }, later.marketAnalysis, t0 + 14 * 3600000);
  const healed = run({ status: 'verified' }, kept.marketAnalysis, t0 + 15 * 3600000);
  const at = (data, hours) => aiReadingOutage(data, { now: t0 + hours * 3600000 });
  const old = '2026-12-01T00:00:00Z';
  const screens = at({ meta: { marketAnalysisOk: true }, screenReadings: { readings: {
    macro: { status: 'blocked', reason: 'validation-failed', blockedSince: old, generatedAt: '2026-12-03T13:00:00Z' },
    korea: { status: 'blocked', reason: 'provider-http-405', generatedAt: old }, themes: { status: 'verified', generatedAt: old },
    news: { status: 'blocked', reason: 'run-request-cap', generatedAt: '2026-12-03T13:00:00Z' } } } }, 1).screens;
  check('v60.90 a market reading with no fresh verified run for 12 h is an outage whatever the reason; screen readings blocked for a day are named',
    first.marketAnalysis.blockedSince === new Date(t0).toISOString() && later.marketAnalysis.blockedSince === first.marketAnalysis.blockedSince
    && kept.marketAnalysis.blockedSince === first.marketAnalysis.blockedSince && !('blockedSince' in healed.marketAnalysis)
    && at(first, 11).analysisOut === false && at(later, 13).analysisOut === true && at(later, 13).reason === 'provider-response-incomplete'
    && at(kept, 14).analysisOut === true && at(kept, 14).reason === 'provider-timeout' && at(healed, 40).analysisOut === false && at(healed, 40).analysisMs === 0
    && screens.join() === 'macro(validation-failed),korea(provider-http-405)'
    && /aiReadingOutage\(data\)/.test(readFileSync(join(root, 'scripts/ci-external-pipeline-check.mjs'), 'utf8')),
    JSON.stringify({ first: first.marketAnalysis.blockedSince, later: at(later, 13), kept: at(kept, 14), healed: at(healed, 40), screens }));
}
check('P1596 operational summary preserves nonblocking failures', operationalSummary({ status: 'DEGRADED', gateStatus: 'PASS', warnings: ['analysis-unavailable'] }).includes('analysis-unavailable')
  && /aio-operational-health/.test(read('.github/workflows/data-watchdog.yml')));
const retainedReading = reason => ({
  meta: { marketAnalysisOk: true, marketAnalysisRetained: { reason } },
  marketAnalysis: { status: 'verified', retained: { reason } }
});
check('v60.25 preserving the prior reading retains the reason the new AI call failed',
  aiProviderRefusal(retainedReading('provider-http-429')) === 'provider-http-429'
  && aiProviderRefusal(retainedReading('metric-value-mismatch:market.vix')) === null);
{
  const now = Date.parse('2026-10-10T12:00:00Z');
  const run = minutes => ({ head_branch: 'main', event: 'schedule', created_at: new Date(now - minutes * 60000).toISOString() });
  check('P1596 cadence detects missing slots despite a recent success', !workflowCadence([run(5), run(180)], { now, maxAgeMinutes: 65 }).ok
    && workflowCadence([run(5), run(35)], { now, maxAgeMinutes: 65 }).ok
    && !workflowCadence([run(-10)], { now, maxAgeMinutes: 65 }).ok);
  // The watchdog's workflow_run arrivals count toward its cadence; the default still counts only the cron and dispatches.
  const triggered = (minutes) => ({ ...run(minutes), event: 'workflow_run' });
  check('P1596 v59.59 watchdog cadence counts workflow_run arrivals only when asked', !workflowCadence([run(5), triggered(60), run(300)], { now, maxAgeMinutes: 125 }).ok
    && workflowCadence([run(5), triggered(60), run(300)], { now, maxAgeMinutes: 125, events: ['schedule', 'workflow_dispatch', 'workflow_run'] }).ok);
}
check('P1596 external observer collects all Pages results and preserves degraded status', /const pagesPromise = Promise\.allSettled/.test(read('scripts/ci-external-pipeline-check.mjs'))
  && /summarizeOperationalChecks\(result\.checks, result\.warnings\)/.test(read('scripts/ci-external-pipeline-check.mjs')));

const completeCycle = deriveCyclePublication({ marketSnapshotPublished: true, quoteCount: 78, requiredQuoteCount: 78, newsCount: 10, historyUpdated: true });
check('cycle publication requires every declared component', completeCycle.status === 'PUBLISHED' && completeCycle.blockers.length === 0, JSON.stringify(completeCycle));
for (const [label, input, blocker] of [
  ['snapshot', { marketSnapshotPublished: false, quoteCount: 78, requiredQuoteCount: 78, newsCount: 10, historyUpdated: true }, 'market-snapshot-not-published'],
  ['quotes', { marketSnapshotPublished: true, quoteCount: 77, requiredQuoteCount: 78, newsCount: 10, historyUpdated: true }, 'quote-coverage-incomplete'],
  ['news', { marketSnapshotPublished: true, quoteCount: 78, requiredQuoteCount: 78, newsCount: 9, historyUpdated: true }, 'current-news-below-minimum'],
  ['history', { marketSnapshotPublished: true, quoteCount: 78, requiredQuoteCount: 78, newsCount: 10, historyUpdated: false }, 'history-update-incomplete']
]) {
  const cycle = deriveCyclePublication(input);
  check(`cycle publication fails closed for ${label}`, cycle.status === 'DEGRADED' && cycle.blockers.includes(blocker), JSON.stringify(cycle));
}
// factor/score ties require average ranks. The no-tie d-squared
// shortcut produces a different answer for this fixture and is not acceptable
// for percentile factors or IC reporting.
const tieFixture = JSON.parse(read('architecture/fixtures/backtest-ranking-ties.json'));
const tiePercentiles = percentileRank01(tieFixture.values.percentileInput);
const tieRho = spearman(tieFixture.values.factor, tieFixture.values.outcome);
check('tie-aware percentile ranking uses midranks', tiePercentiles.every((value, index) => Math.abs(value - tieFixture.expected.percentile01[index]) < 1e-12), JSON.stringify(tiePercentiles));
check('tie-aware Spearman uses Pearson on midranks', Math.abs(tieRho - tieFixture.expected.spearmanRho) < 1e-9, String(tieRho));
const extractNodeHeredocs = (text) => {
  const blocks = [];
  const re = /node(\s+--input-type=module)? - <<'NODE'\r?\n([\s\S]*?)\r?\n\s*NODE/g;
  let match;
  while ((match = re.exec(text))) {
    blocks.push({ source: match[2].replace(/^\s{10}/gm, ''), module: Boolean(match[1]) });
  }
  return blocks;
};
const checkNodeHeredocSyntax = (label, text) => {
  const blocks = extractNodeHeredocs(text);
  check(`${label} has Node heredoc blocks`, blocks.length > 0);
  blocks.forEach((block, index) => {
    if (block.module) {
      check(`${label} Node heredoc ${index + 1} uses ESM imports, not CommonJS require`, !/\brequire\s*\(/.test(block.source), 'module heredocs must use import statements');
      const result = spawnSync(process.execPath, ['--input-type=module', '--check'], { input: block.source, encoding: 'utf8' });
      check(`${label} Node heredoc ${index + 1} parses`, result.status === 0, (result.stderr || '').trim());
      return;
    }
    try { new Function('require', 'process', block.source); }
    catch (error) { check(`${label} Node heredoc ${index + 1} parses`, false, error.message); }
  });
};
// Extract a top-level `function NAME(...) { ... }` by brace-depth counting (not a
// regex bound) so nested control-flow braces inside the function don't truncate the extraction.
const extractFunctionSource = (text, name) => {
  const sig = `function ${name}(`;
  const start = text.indexOf(sig);
  if (start < 0) return null;
  const braceStart = text.indexOf('{', start);
  if (braceStart < 0) return null;
  let depth = 0;
  for (let i = braceStart; i < text.length; i++) {
    if (text[i] === '{') depth++;
    else if (text[i] === '}') {
      depth--;
      if (depth === 0) return text.slice(start, i + 1);
    }
  }
  return null;
};

const refresh = read('.github/workflows/refresh-data.yml');
const screenerRefresh = read('.github/workflows/refresh-screener.yml');
const mastersLane = refresh.match(/      - name: Refresh weekly SEC 13F and daily 13D-G discovery[\s\S]*?(?=\n      - name: )/)?.[0] || '';
const watchdog = read('.github/workflows/data-watchdog.yml');
const ci = read('.github/workflows/ci.yml');
const externalPipeline = read('scripts/ci-external-pipeline-check.mjs');
const qaPipeline = JSON.parse(read('architecture/qa-pipeline.json'));
const watchdogScripts = watchdogGates(qaPipeline).map((gate) => gate.script);
const fetchData = readProducerSource();
{
  // Saturday 2026-10-10 12:00Z: latest completed US session is Fri 10-09, the one before is Thu 10-08.
  const now = Date.parse('2026-10-10T12:00:00Z');
  check('P1581: the Yahoo quote fallback never derives a daily change from chartPreviousClose (5-day window start)', /prev = \(typeof m\.previousClose === 'number' && m\.previousClose > 0\) \? m\.previousClose : null;/.test(fetchData) && !/prev = \(typeof m\.chartPreviousClose === 'number'/.test(fetchData));
  {
    // At the KRX open the current session's bar is missing, so the previous close is the last bar dated before
    // the session (10/15 09:01 KST KOSPI against the 10/14 close 6008.81, not the 10/13 close 6035.35).
    const { previousCloseBarIndex } = await import('./fetch-data.mjs');
    const kst = { exchangeTimezoneName: 'Asia/Seoul', gmtoffset: 32400 };
    const bar = (iso, close) => ({ timestamp: Date.parse(iso) / 1000, close });
    const krBars = [bar('2026-10-13T00:00:00Z', 6035.35), bar('2026-10-14T00:00:00Z', 6008.81)];
    const atOpen = previousCloseBarIndex(krBars, { ...kst, regularMarketTime: Date.parse('2026-10-15T00:01:20Z') / 1000 });
    const withToday = previousCloseBarIndex([...krBars, bar('2026-10-15T00:00:00Z', 5701.75)], { ...kst, regularMarketTime: Date.parse('2026-10-15T00:01:20Z') / 1000 });
    const afterClose = previousCloseBarIndex([...krBars, bar('2026-10-15T00:00:00Z', 5650)], { ...kst, regularMarketTime: Date.parse('2026-10-15T06:30:00Z') / 1000 });
    const us = previousCloseBarIndex([bar('2026-10-13T13:30:00Z', 1), bar('2026-10-14T13:30:00Z', 2)], { exchangeTimezoneName: 'America/New_York', gmtoffset: -14400, regularMarketTime: Date.parse('2026-10-14T20:00:00Z') / 1000 });
    check('P1799 Seoul-session previous close is the last bar before the current session even when today\'s bar is not printed yet',
      krBars[atOpen]?.close === 6008.81 && withToday === 1 && afterClose === 1 && us === 0,
      JSON.stringify({ atOpen, withToday, afterClose, us }));
    // v58.69 (live 2026-10-23): fetchQuote keeps empty bars, so an empty previous session is found as empty (and priced
    // from its last hourly close or left missing) instead of the bar two sessions back (KOSPI -5.75% for -2.3%).
    const holed = [bar('2026-10-20T00:00:00Z', 5552.74), bar('2026-10-21T00:00:00Z', null), bar('2026-10-22T00:00:00Z', null), bar('2026-10-23T00:00:00Z', 5406.01)];
    const krHole = previousCloseBarIndex(holed, { ...kst, regularMarketTime: Date.parse('2026-10-23T00:31:10Z') / 1000 });
    const usHole = previousCloseBarIndex([bar('2026-10-20T13:30:00Z', 7712.57), bar('2026-10-21T13:30:00Z', null), bar('2026-10-22T13:30:00Z', 7663.43)], { exchangeTimezoneName: 'America/New_York', gmtoffset: -14400, regularMarketTime: Date.parse('2026-10-22T20:31:48Z') / 1000 });
    const quoteSource = readFileSync(new URL('./producer/quotes.mjs', import.meta.url), 'utf8');
    check('v58.69 an empty previous-session bar is that session (hourly fallback or missing), never the session before it',
      krHole === 2 && holed[krHole].close === null && usHole === 1
        && /\.filter\(\(bar\) => Number\.isFinite\(bar\.timestamp\)\)/.test(quoteSource) && /previousCloseApproximate/.test(readFileSync(new URL('./producer/history.mjs', import.meta.url), 'utf8')),
      JSON.stringify({ krHole, usHole }));
    // The history backfill fills a US daily hole from that session's last hourly close (10/21 S&P 500 7,757.22),
    // keyed at the session's first hourly stamp; empty hourly closes and other sessions are skipped. Korea is not filled.
    const { hourlySessionClose } = await import('./producer/quotes.mjs');
    const hourlyRes = { timestamp: ['2026-10-20T19:30:00Z', '2026-10-21T13:30:00Z', '2026-10-21T18:30:00Z', '2026-10-21T19:30:00Z', '2026-10-22T13:30:00Z'].map((iso) => Date.parse(iso) / 1000),
      indicators: { quote: [{ close: [7711.7, 7730.1, 7757.22, null, 7700] }] } };
    const filled = hourlySessionClose(hourlyRes, '2026-10-21', 'America/New_York');
    const historySource = readFileSync(new URL('./producer/history.mjs', import.meta.url), 'utf8');
    // A failing degradable lane goes back to the last publish and is declared; others publish.
    const { applyLaneQuarantine, readLaneQuarantine } = await import('./lib/lane-quarantine.mjs');
    const previousData = { meta: { generatedAt: '2026-10-23T00:51:12Z', newsCount: 2, newsIntradayCount: 1, newsCycleEnd: 'old-cut', marketAnalysisOk: true, laneQuarantine: [{ lane: 'narrative', since: '2026-10-22T23:50:00Z', check: 'x' }] },
      news: ['a', 'b'], newsIntraday: ['c'], marketAnalysis: { summary: 'old', generatedAt: '2026-10-23T00:50:00Z' }, quotes: ['old-q'] };
    const producedData = { meta: { generatedAt: '2026-10-23T01:21:00Z', newsCount: 3, newsIntradayCount: 7, newsCycleEnd: 'new-cut', marketAnalysisOk: true },
      news: ['x', 'y', 'z'], newsIntraday: Array(7).fill('n'), marketAnalysis: { summary: 'new' }, quotes: ['new-q'] };
    const quarantined = applyLaneQuarantine(producedData, previousData, [{ lane: 'news', check: 'P1982 count=7' }, { lane: 'narrative', check: 'lineage' }],
      { nowIso: '2026-10-23T01:21:30Z', retainNarrative: (analysis) => ({ ...analysis, retained: { from: '2026-10-23T00:51:12Z' } }) });
    const laneEntries = readLaneQuarantine(quarantined.meta);
    const flagged = applyLaneQuarantine(producedData, null, [{ lane: 'news', check: 'c' }], { nowIso: 'now' });
    const unretained = applyLaneQuarantine(producedData, previousData, [{ lane: 'narrative', check: 'c' }], { nowIso: 'now' });
    const { laneQuarantineNotices } = await import('../src/data/server-data.js');
    const notices = laneQuarantineNotices(quarantined.meta.laneQuarantine);
    let unknownLaneRefused = false;
    try { applyLaneQuarantine(producedData, previousData, [{ lane: 'quotes', check: 'c' }]); } catch (_) { unknownLaneRefused = true; }
    // 2026-12-10: a failed reference-value check (P1732 on 12/10) flags the `reference` lane and everything produced is
    // kept as produced; before, it had no lane and refused the whole refresh.
    let referenceFlagged = null;
    try { referenceFlagged = applyLaneQuarantine(producedData, previousData, [{ lane: 'reference', check: 'P1732 a current policyRates.fed matches its cited source' }], { nowIso: '2026-12-10T00:21:00Z' }); } catch (_) { referenceFlagged = null; }
    const referenceEntry = referenceFlagged && readLaneQuarantine(referenceFlagged.meta).lanes.get('reference');
    const semanticsSource = readFileSync(new URL('./ci-artifact-semantics-check.mjs', import.meta.url), 'utf8');
    check('2026-12-10 a failed reference-value check flags the reference lane and keeps the produced quotes, news and reading',
      !!referenceEntry && referenceEntry.remedy === 'flag' && referenceFlagged.quotes[0] === 'new-q' && referenceFlagged.news === producedData.news
        && referenceFlagged.marketAnalysis === producedData.marketAnalysis && laneQuarantineNotices(referenceFlagged.meta.laneQuarantine).length === 1,
      JSON.stringify(referenceFlagged?.meta?.laneQuarantine || null));
    check('2026-12-10 the policy-rate, official-schedule and survey checks of the semantic gate carry the reference lane',
      ['P1731 FOMC events are official', 'P1732 policyRates.fed declares', 'P1732 a current policyRates.fed matches', 'the market survey check time is', 'the keyless earnings snapshot is published']
        .every((label) => semanticsSource.includes(`referenceCheck('${label}`)));
    const refreshYaml = readFileSync(new URL('../.github/workflows/refresh-data.yml', import.meta.url), 'utf8');
    const stepAt = (name) => refreshYaml.indexOf(`- name: ${name}`);
    // 2026-12-10 (publish guard): the pre-push gate step names the held-check file, the next step reports it, the alert
    // job reads its output, and neither a failed Telegram lane nor a held check is a condition of the commit.
    const commitIf = (refreshYaml.match(/- name: Commit refreshed public data if changed[\s\S]*?\n\s+if: (.*)\n/) || [])[1] || '';
    check('2026-12-10 held checks are listed by the gate step, reported after it and escalated by their own job',
      /id: reconciliation-gate[\s\S]{0,400}AIO_QA_HELD_CHECKS_FILE: \$\{\{ runner\.temp \}\}\/aio-held-checks\.jsonl/.test(refreshYaml)
        && stepAt('Validate evidence-derived 22-category reconciliation') < stepAt('Report the checks held back from blocking (never blocks the commit)')
        && /id: held-checks\n\s+if: \$\{\{ !cancelled\(\) \}\}\n\s+continue-on-error: true/.test(refreshYaml)
        && /held_checks: \$\{\{ steps\.held-checks\.outputs\.held_checks \}\}/.test(refreshYaml) && /\n  held-check-alert:\n\s+needs: refresh\n/.test(refreshYaml)
        && !/held-checks\.outcome/.test(commitIf));
    check('2026-12-10 a failed Telegram lane keeps the published digest and does not stop the commit',
      /id: telegram-restore\n\s+if: \$\{\{ !cancelled\(\) && steps\.fetch-telegram\.outcome == 'failure' \}\}[\s\S]{0,200}git checkout -- public-data\/telegram-digest\.json/.test(refreshYaml)
        && commitIf.includes("(steps.fetch-telegram.outcome == 'success' || steps.telegram-restore.outcome == 'success')"), commitIf.slice(0, 200));
    // v58.71 (pipeline audit): the restored news keeps its own cycle label, and a reading the retention rule refuses is not republished.
    check('v58.70 a failing degradable lane is restored from the last publish and declared, the rest of the refresh stays new',
      quarantined.quotes[0] === 'new-q' && quarantined.news.length === 2 && quarantined.newsIntraday.length === 1 && quarantined.meta.newsIntradayCount === 1
        && quarantined.meta.newsCycleEnd === 'old-cut' && quarantined.marketAnalysis.summary === 'old' && quarantined.meta.marketAnalysisRetained?.from === '2026-10-23T00:51:12Z'
        && laneEntries.lanes.size === 2 && laneEntries.lanes.get('narrative').since === '2026-10-22T23:50:00Z' && laneEntries.lanes.get('news').since === '2026-10-23T01:21:30Z'
        && unretained.marketAnalysis === null && quarantined.meta.laneQuarantine.find((row) => row.lane === 'news').previousGeneratedAt === '2026-10-23T00:51:12Z'
        && notices.length === 2 && /^뉴스 묶음 낡음$/.test(notices.find((row) => /뉴스/.test(row.text))?.text || '') && /^10\/23 10:21부터 /.test(notices.find((row) => /뉴스/.test(row.text)).detail) && laneQuarantineNotices(undefined).length === 0
        && flagged.meta.laneQuarantine[0].remedy === 'flag' && flagged.newsIntraday.length === 7 && unknownLaneRefused
        && stepAt('Install gate dependencies') < stepAt('Contain a failing degradable lane') && stepAt('Contain a failing degradable lane') < stepAt('Reject silent artifact degradation')
        && stepAt('Contain a failing degradable lane') < stepAt('Validate evidence-derived 22-category reconciliation'),
      JSON.stringify(quarantined.meta.laneQuarantine));
    check('v58.69 a US daily-close hole is filled from the session\'s last hourly close and marked approximate; Korea is not',
      filled?.close === 7757.22 && filled.openAt === '2026-10-21T13:30:00.000Z' && hourlySessionClose(hourlyRes, '2026-10-19', 'America/New_York') === null
        && /closeApproximate: true/.test(historySource) && /if \(continuous \|\| \/\^\\\^\?\(KS\|KQ\)\/\.test\(r\.sym\)\) continue;/.test(historySource),
      JSON.stringify(filled));
  }
  {
    // B1: quote verification keeps real spike days and low-rate moves. ^VIX +65% and +116%
    //  were dropped as provider errors, and ^IRX 0.10 -> 0.04 failed a relative 5% bound meant as points.
    const { _quoteOk } = await import('./fetch-data.mjs');
    const quote = (symbol, prev, price) => ({ symbol, regularMarketPreviousClose: prev, regularMarketPrice: price });
    check('v58.20 VIX spike days and low-rate yield moves pass quote verification; an implausible equity jump still retries',
      _quoteOk(quote('^VIX', 23.39, 38.57)) && _quoteOk(quote('^VIX', 17.31, 37.32)) && _quoteOk(quote('^IRX', 0.10, 0.04))
        && !_quoteOk(quote('^IRX', 4.1, 5.6)) && !_quoteOk(quote('SPY', 500, 700)) && !_quoteOk(quote('^VIX', 20, 70)),
      'quote tolerance');
  }
  {
    // A cover-page share count 1000x off the EPS-implied count (PKG, 2026) is withheld, never priced.
    const { normalizeSecCompanyFacts } = await import('./fetch-sec-fundamentals.mjs');
    const fy = (val, extra = {}) => ({ val, form: '10-K', fp: 'FY', fy: 2025, start: '2025-01-01', end: '2025-12-31', filed: '2026-02-25', accn: 'a', ...extra });
    const facts = (shares) => ({ facts: { 'us-gaap': { Revenues: { units: { USD: [fy(8.6e9), fy(8.4e9, { start: '2024-01-01', end: '2024-12-31', fy: 2024, accn: 'b' })] } }, NetIncomeLoss: { units: { USD: [fy(774.1e6)] } }, StockholdersEquity: { units: { USD: [{ ...fy(4.598e9), start: undefined }] } }, EarningsPerShareDiluted: { units: { 'USD/shares': [fy(8.62)] } } }, dei: { EntityCommonStockSharesOutstanding: { units: { shares: [{ val: shares, form: '10-K', fp: 'FY', end: '2026-02-20', filed: '2026-02-25', accn: 'a' }] } } } } });
    const bad = normalizeSecCompanyFacts('PKG', facts(89213394000), 229.94, null);
    const good = normalizeSecCompanyFacts('PKG', facts(89213394), 229.94, null);
    check('P1587: SEC share counts far from net income / diluted EPS are withheld before P/E and P/B',
      bad?.sharesCheck === 'scale-mismatch' && bad?.sharesOutstanding === null && bad?.pe == null && good?.sharesCheck === 'consistent' && Math.abs(good?.pe - 26.5) < 0.2,
      JSON.stringify({ bad: bad && { c: bad.sharesCheck, pe: bad.pe }, good: good && { c: good.sharesCheck, pe: good.pe } }));
    // B1: a split after the 10-K. The FY cover count (pre-split) passes the EPS check from the same filing,
    // so the post-split close used to price P/E at a tenth of its value. A later 10-Q cover count at a near-integer
    // ratio replaces it as a split. v60.16: an ordinary buyback-sized change is the newer count on the same basis
    // (dei-cover-latest), and a jump outside 0.67–1.5 that is not a split keeps the 10-K count.
    const withLaterCover = (later) => { const f = facts(89213394); f.facts.dei.EntityCommonStockSharesOutstanding.units.shares.push({ val: later, form: '10-Q', fp: 'Q1', end: '2026-04-20', filed: '2026-04-28', accn: 'q1' }); return f; };
    const split = normalizeSecCompanyFacts('PKG', withLaterCover(89213394 * 10), 229.94 / 10, null);
    const buyback = normalizeSecCompanyFacts('PKG', withLaterCover(Math.round(89213394 * 0.97)), 229.94, null);
    check('v58.20 a share split after the 10-K prices P/E on the later post-split cover count, not the pre-split 10-K count',
      split?.sharesBasis === 'dei-cover-post-split' && split?.sharesOutstanding === 892133940 && split?.sharesSplitRatio === 10 && Math.abs(split?.pe - 26.5) < 0.2
        && buyback?.sharesBasis === 'dei-cover-latest' && buyback?.sharesOutstanding === 86536992 && buyback?.sharesObservedAt === '2026-04-20'
        && normalizeSecCompanyFacts('PKG', withLaterCover(Math.round(89213394 * 0.4)), 229.94, null)?.sharesBasis === 'dei-cover',
      JSON.stringify({ split: split && { b: split.sharesBasis, s: split.sharesOutstanding, r: split.sharesSplitRatio, pe: split.pe }, buyback: buyback && { b: buyback.sharesBasis, s: buyback.sharesOutstanding } }));
    // v59.70 (Sandisk 8:1, trading adjusted 2026-11-20): before any post-split filing exists, the chart's split event
    // scales the pre-split cover count to the split-adjusted close; a split before the count's date, or after the factor
    // session, does not. Yahoo's events.splits shape is read by dailyRowsFromYahooChart.
    const { secFundamentalRowFields } = await import('../src/domain/fundamental/sec-row-fields.js');
    const { dailyRowsFromYahooChart } = await import('../src/domain/screener/price-factors.js');
    const sndk = { sharesOutstanding: 146419001, sharesObservedAt: '2026-08-07', sharesCheck: 'consistent', observedAt: '2026-07-03', netIncome: 11433000000, equity: 15736000000, peEarnings: null };
    const eight = dailyRowsFromYahooChart({ meta: { symbol: 'SNDK' }, timestamp: [1795185000], indicators: { quote: [{ close: [140.8] }] }, events: { splits: { 1795185000: { date: 1795185000, numerator: 8, denominator: 1 } } } }).splits;
    const opts = { price: 140.8, nowMs: Date.parse('2026-11-21T00:00:00Z') };
    const adjusted = secFundamentalRowFields(sndk, { ...opts, factorSessionDate: '2026-11-20', splits: eight });
    const unadjusted = secFundamentalRowFields(sndk, { ...opts, factorSessionDate: '2026-11-20', splits: [] });
    const notYet = secFundamentalRowFields(sndk, { ...opts, factorSessionDate: '2026-11-19', splits: eight });
    const before = secFundamentalRowFields({ ...sndk, sharesObservedAt: '2026-11-25' }, { ...opts, factorSessionDate: '2026-11-26', splits: eight });
    check('v59.70 a split after the SEC cover count scales the count to the split-adjusted close for P/E, P/B and the reference cap',
      eight?.[0]?.date === '2026-11-20' && eight[0].ratio === 8
        && adjusted?.valuationSharesOutstanding === 1171352008 && adjusted?.valuationSharesBasis === 'dei-cover-split-adjusted' && adjusted?.valuationSplitRatio === 8
        && Math.abs(adjusted?.pe - 14.43) < 0.05 && Math.abs(adjusted?.pb - 10.48) < 0.05
        && unadjusted?.pe == null && unadjusted?.pb < 2 && notYet?.valuationSplitRatio == null && before?.valuationSplitRatio == null,
      JSON.stringify({ eight, adjusted: adjusted && { s: adjusted.valuationSharesOutstanding, pe: adjusted.pe, pb: adjusted.pb }, unadjusted: unadjusted && { pe: unadjusted.pe, pb: unadjusted.pb } }));
    // A filer with no reported share count (class-dimensioned dei) is priced on net income / diluted EPS;
    // utility revenue concepts count as annual revenue.
    const multiClass = { facts: { 'us-gaap': { RegulatedAndUnregulatedOperatingRevenue: { units: { USD: [fy(8.6e9), fy(8.4e9, { start: '2024-01-01', end: '2024-12-31', fy: 2024, accn: 'b' })] } }, NetIncomeLoss: { units: { USD: [fy(774.1e6)] } }, EarningsPerShareDiluted: { units: { 'USD/shares': [fy(8.62)] } } } } };
    const implied = normalizeSecCompanyFacts('MULTI', multiClass, 229.94, null);
    const noEps = normalizeSecCompanyFacts('MULTI', { facts: { 'us-gaap': { ...multiClass.facts['us-gaap'], EarningsPerShareDiluted: undefined } } }, 229.94, null);
    check('v57.59 SEC share count falls back to net income / diluted EPS only when no reported count exists; utility revenue is annual revenue',
      implied?.sharesBasis === 'eps-implied' && Math.abs(implied?.sharesOutstanding - 774.1e6 / 8.62) < 1 && Math.abs(implied?.pe - 26.7) < 0.2
        && implied?.revenue === 8.6e9 && noEps?.sharesOutstanding == null && bad?.sharesBasis == null,
      JSON.stringify({ implied: implied && { b: implied.sharesBasis, s: implied.sharesOutstanding, pe: implied.pe, r: implied.revenue }, noEps: noEps && noEps.sharesOutstanding }));
    // class-dimensioned 10-K instance facts (shapes of the V, WMG, COKE and BRK FY2025 filings).
    const { parseClassShareFacts, selectClassDimensionedShares, classInstanceUrl } = await import('./fetch-sec-fundamentals.mjs');
    const instance = (symbols, classes) => {
      const ctx = (id, member, period) => `<xbrli:context id="${id}"><xbrli:entity><xbrli:identifier scheme="http://www.sec.gov/CIK">1</xbrli:identifier>${member ? `<xbrli:segment><xbrldi:explicitMember dimension="us-gaap:StatementClassOfStockAxis">us-gaap:${member}</xbrldi:explicitMember></xbrli:segment>` : ''}</xbrli:entity><xbrli:period>${period}</xbrli:period></xbrli:context>`;
      const fyPeriod = '<xbrli:startDate>2025-01-01</xbrli:startDate><xbrli:endDate>2025-12-31</xbrli:endDate>';
      const parts = ['<xbrli:xbrl>', ctx('noise', null, fyPeriod)];
      symbols.forEach(([symbol, member], i) => parts.push(ctx(`s${i}`, member, fyPeriod), `<dei:TradingSymbol contextRef="s${i}">${symbol}</dei:TradingSymbol>`));
      classes.forEach(([member, eps, count], i) => parts.push(ctx(`c${i}`, member, fyPeriod),
        `<us-gaap:EarningsPerShareDiluted contextRef="c${i}" unitRef="usdPerShare" decimals="2">${eps}</us-gaap:EarningsPerShareDiluted>`,
        `<us-gaap:WeightedAverageNumberOfDilutedSharesOutstanding contextRef="c${i}" unitRef="shares" decimals="-6">${count}</us-gaap:WeightedAverageNumberOfDilutedSharesOutstanding>`));
      // A second dimension (equity component) is never read as a class fact.
      parts.push('<xbrli:context id="two"><xbrli:entity><xbrli:segment><xbrldi:explicitMember dimension="us-gaap:StatementClassOfStockAxis">us-gaap:CommonClassAMember</xbrldi:explicitMember><xbrldi:explicitMember dimension="us-gaap:StatementEquityComponentsAxis">us-gaap:RetainedEarningsMember</xbrldi:explicitMember></xbrli:segment></xbrli:entity><xbrli:period>' + fyPeriod + '</xbrli:period></xbrli:context>',
        '<us-gaap:WeightedAverageNumberOfDilutedSharesOutstanding contextRef="two" unitRef="shares">1</us-gaap:WeightedAverageNumberOfDilutedSharesOutstanding>', '</xbrli:xbrl>');
      return parseClassShareFacts(parts.join('\n'));
    };
    const visa = selectClassDimensionedShares(instance([['V', 'CommonClassAMember'], ['V26', 'A2026NotesMember']], [['CommonClassAMember', 10.20, 1966000000], ['CommonClassB1Member', 15.95, 5000000], ['CommonClassCMember', 40.82, 9000000]]), 'V', 20058e6, '2025-12-31');
    const wmg = selectClassDimensionedShares(instance([['WMG', null]], [['CommonClassAMember', 0.69, 145128000], ['CommonClassBMember', 0.69, 375380000]]), 'WMG', 365e6, '2025-12-31');
    const coke = selectClassDimensionedShares(instance([['COKE', null]], [['CommonClassUndefinedMember', 6.81, 83807000], ['CommonClassBMember', 6.76, 10149000]]), 'COKE', 570582000, '2025-12-31');
    const brk = selectClassDimensionedShares(instance([['BRK.A', 'CommonClassAMember'], ['BRK.B', 'CommonClassBMember']], [['EquivalentClassAMember', 46563, 1438223], ['EquivalentClassBMember', 31.04, 2157335139]]), 'BRK-B', 66968e6, '2025-12-31');
    const differ = selectClassDimensionedShares(instance([], [['CommonClassAMember', 10.20, 1966000000], ['CommonClassCMember', 40.82, 9000000]]), 'X', 20058e6, '2025-12-31');
    const multiClassFacts = { facts: { 'us-gaap': { Revenues: multiClass.facts['us-gaap'].RegulatedAndUnregulatedOperatingRevenue, NetIncomeLoss: { units: { USD: [fy(365e6)] } } } } };
    const submissions = { filings: { recent: { accessionNumber: ['a'], primaryDocument: ['wmg-20251231.htm'], acceptanceDateTime: [null] } } };
    const priced = normalizeSecCompanyFacts('WMG', multiClassFacts, 30, submissions, instance([['WMG', null]], [['CommonClassAMember', 0.69, 145128000], ['CommonClassBMember', 0.69, 375380000]]));
    const withheld = normalizeSecCompanyFacts('BRK-B', multiClassFacts, 30, submissions, instance([['BRK.B', 'CommonClassBMember']], [['EquivalentClassBMember', 31.04, 2157335139]]));
    const secSource = read('scripts/fetch-sec-fundamentals.mjs');
    check('v57.66 P1798: multi-class 10-K counts price the traded class or the same-EPS class sum, never a double count or an unmatched class',
      visa.value === 1966000000 && visa.method === 'traded-class' && wmg.value === 520508000 && wmg.method === 'class-sum'
        && coke.value === 83807000 && brk.value == null && brk.reason === 'class-member-unmatched' && differ.value == null
        && priced?.sharesBasis === 'class-dimensioned-10k' && priced?.sharesCheck === 'consistent' && priced?.sharesClassMethod === 'class-sum' && Math.abs(priced?.pe - 30 * 520508000 / 365e6) < 0.01
        && withheld?.sharesOutstanding == null && withheld?.sharesClassCheck === 'class-member-unmatched' && withheld?.pe == null
        && classInstanceUrl('0001319161', '0001319161-25-000034', { filings: { recent: { accessionNumber: ['0001319161-25-000034'], primaryDocument: ['wmg-20250930.htm'] } } }) === 'https://www.sec.gov/Archives/edgar/data/1319161/000131916125000034/wmg-20250930_htm.xml'
        && /Number\(b\.sharesMissing\) - Number\(a\.sharesMissing\)/.test(secSource) && /classInstanceUrl\(successor && !ownAccessions\.has\(normalized\.accession\) \? successor\.predecessorCik : meta\.cik, normalized\.accession, submissions\)/.test(secSource),
      JSON.stringify({ visa, wmg, coke, brk, differ, priced: priced && { b: priced.sharesBasis, s: priced.sharesOutstanding, pe: priced.pe }, withheld: withheld && withheld.sharesClassCheck }));
  }
  {
    // One bypass clock, five minutes after the scheduled release in New York.
    const { blsReleaseCacheBypass, fetchBlsSeries } = await import('./fetch-data.mjs');
    const schedules = { 'us-cpi': ['2026-10-14'], 'us-nfp': ['2026-11-06'], 'us-pce': ['2026-10-15'] };
    const at = (iso) => Date.parse(iso);
    const cached = await fetchBlsSeries({ fetchedAt: '2026-10-15T09:00:00Z', series: {} }, { releaseSchedules: schedules, nowMs: at('2026-10-15T13:00:00Z') });
    check('BLS cache bypass respects the release clock across both US time changes',
      blsReleaseCacheBypass(at('2026-10-14T08:00:00Z'), at('2026-10-14T12:40:00Z'), schedules)
        && blsReleaseCacheBypass(at('2026-11-06T13:00:00Z'), at('2026-11-06T13:40:00Z'), schedules)
        && !blsReleaseCacheBypass(at('2026-10-14T08:00:00Z'), at('2026-10-14T12:30:00Z'), schedules)
        && !blsReleaseCacheBypass(at('2026-10-14T12:36:00Z'), at('2026-10-14T13:00:00Z'), schedules)
        && !blsReleaseCacheBypass(at('2026-11-06T08:00:00Z'), at('2026-11-06T12:40:00Z'), schedules)
        && !blsReleaseCacheBypass(at('2026-10-14T13:36:00Z'), at('2026-10-14T14:00:00Z'), schedules)
        && !blsReleaseCacheBypass(at('2026-10-15T08:00:00Z'), at('2026-10-15T13:00:00Z'), schedules)
        && !blsReleaseCacheBypass(at('2026-10-14T08:00:00Z'), at('2026-10-14T12:40:00Z'), null)
        && cached.cacheHit === true,
      JSON.stringify({ cached: cached.status }));
  }
  check('P1576: an in-session quote without a previous close is never written to history as a completed close', /bySym\[q\.symbol\] = usePreviousClose \? previousClose : \(isOpenPoint \|\| preOpenPrint\) \? null : q\.regularMarketPrice;/.test(fetchData));
  // The P1573 Cboe currentness check left with the Cboe reader (ci-data-audit-contract holds its absence).
}
{
  const beaCatch = fetchData.slice(fetchData.indexOf('async function fetchBeaPce('), fetchData.indexOf('async function fetchBeaPce(') + 1600);
  check('P1572: a failed BEA PCE fetch spreads the carried row before its failure status, so stale values are never republished as ok',
    beaCatch.indexOf('...(previous') > 0 && beaCatch.indexOf('...(previous') < beaCatch.indexOf("status: previous && previous.values ? 'last-known-good' : 'unavailable'"));
}
const fetchTelegram = read('scripts/fetch-telegram-digest.mjs');
const reconciliationBuilder = read('scripts/build-reconciliation-status.mjs');
const core = (read('js/aio-core.js') + String.fromCharCode(10) + read('js/aio-qa-audits.js')) /* P1329: audits live in the QA bundle */;
const data = read('js/aio-data.js') + '\n' + read('src/data/server-data-loader.js') + '\n' + read('src/domain/news/selection.js') + '\n' + read('src/app/news-selection-entry-points.js') /* v59.42: news scoring and selection moved to src */ + '\n' + read('src/data/pipeline-notices.js') /* v59.88: the pipeline status notices moved to src */ + '\n' + read('src/ui/components/live-quote-sinks.js') /* the quote cells and their native-element fence */;
const chat = read('src/ui/chat/panel.js');
const tests = read('js/aio-tests.js');
const screenerPage = readScreenerPageSource();
const screenerProvider = read('src/data/providers/screener.js');
const newsPage = read('src/ui/pages/news.js');
const marketPage = read('src/ui/pages/market.js');
const html = read('index.html');
// page-level renderers extracted from index.html's inline block D live in js/aio-pages.js.
const pagesSource = read('js/aio-pages.js');
const marketNewsStart = html.indexOf('id="page-market-news"');
const marketNewsEnd = marketNewsStart >= 0 ? html.indexOf('<!-- ═══════════════ PAGE:', marketNewsStart + 1) : -1;
const marketNewsHtml = marketNewsStart >= 0 ? html.slice(marketNewsStart, marketNewsEnd > marketNewsStart ? marketNewsEnd : marketNewsStart + 9000) : '';
const newsEmptyStart = data.indexOf('현재 조건에서');
const newsEmptyBlock = newsEmptyStart >= 0 ? data.slice(newsEmptyStart, newsEmptyStart + 1400) : '';

{
  const homeStart = html.indexOf('id="page-home"');
  const homeEnd = html.indexOf('id="page-signal"', homeStart);
  const homeHtml = homeStart >= 0 && homeEnd > homeStart ? html.slice(homeStart, homeEnd) : '';
  const homeFeedDefined = /function\s+renderHomeFeed\s*\(|renderHomeFeed\s*=/.test(data); // text-pin-ok: retirement absence
  check('v57.76 home carries no news list; v57.79 renderHomeFeed stub removed', homeHtml.length > 0 && homeHtml.indexOf('id="home-news-highlights"') < 0 && homeHtml.indexOf('id="home-market-summary-banner"') < 0 && !homeFeedDefined);
}

check('refresh workflow runs twice hourly', /cron:\s*'17,47 \* \* \* \*'/.test(refresh));
check('P1309/R654/QA-DATA-51 daily 13D/G poll runs ownership-only while filing-season Monday, unconnected HR/HR-A, and manual runs can invoke the full 13F chain',
  /cron:\s*'33 7 \* \* \*'/.test(refresh)
    && /steps\.daily-lane\.outputs\.due == 'true'/.test(mastersLane)
    && /MASTERS_MODE.*operator/.test(mastersLane)
    && /collect-13f-discovery\.mjs --ownership-only/.test(mastersLane)
    && /pending_13f_hr.*-gt 0/.test(mastersLane)
    && /in_filing_season.*true/.test(mastersLane)
    && /date -u \+%u/.test(mastersLane)
    && /run_full_13f\(\)\s*\{[\s\S]*collect-13f-discovery\.mjs[\s\S]*collect-13f-reference\.mjs[\s\S]*collect-13f-history-rows\.mjs[\s\S]*build-masters-runtime-artifacts\.mjs/.test(mastersLane)
    && /else[\s\S]*run_full_13f/.test(mastersLane)
    && /ci-13f-currentness-check\.mjs/.test(mastersLane)
    && /ci-masters-contract-check\.mjs/.test(mastersLane)
    && /steps\.masters\.outcome == 'success' \|\| steps\.masters\.outcome == 'skipped'/.test(refresh));
check('P1309/R654/QA-DATA-51 candidate and exact-SHA CI handoff remain after the weekly/daily SEC lanes',
  refresh.indexOf('Refresh weekly SEC 13F and daily 13D-G discovery') < refresh.indexOf('verify-refresh-candidate.mjs --record')
    && refresh.indexOf('verify-refresh-candidate.mjs --record') < refresh.indexOf('Commit refreshed public data if changed')
    && DATA_PUBLISH_SETS['refresh-data'].verifyCommit.some((command) => command.startsWith('node scripts/verify-refresh-candidate.mjs --expect-commit'))
    && DATA_PUBLISH_SETS['refresh-data'].ciOrigin === 'refresh-data'
    && /'release_sha=\$\{sha\}'|`release_sha=\$\{sha\}`/.test(read('scripts/publish-data-commit.mjs')));
check('refresh workflow has write permission and no cancel-in-progress', /contents:\s*write/.test(refresh) && /cancel-in-progress:\s*false/.test(refresh));
check('P1421 refresh workflow fetches market data with official optional secrets and shared AI budget', /node scripts\/fetch-data\.mjs/.test(refresh) && /FRED_API_KEY/.test(refresh) && !/FMP_API_KEY/.test(refresh) && /AIO_AUTOMATION_TOKEN/.test(refresh) && /AI_PROXY_URL/.test(refresh) && !/OPENAI_API_KEY|ANTHROPIC_API_KEY/.test(refresh));
{
  const env = { AI_PROXY_URL: 'https://fixture.workers.dev', AIO_AUTOMATION_TOKEN: 'fixture-only-automation-token-32-characters', GITHUB_RUN_ID: '42' };
  // A Claude Messages response: a thinking block (empty text by default) before the answer's text block.
  const complete = { id: 'msg_fixture', type: 'message', role: 'assistant', model: SHARED_AI_MODEL, stop_reason: 'end_turn',
    content: [{ type: 'thinking', thinking: '', signature: 'sig' }, { type: 'text', text: '검증된 시장 요약' }], usage: { input_tokens: 10, output_tokens: 5 } };
  check('P1421 Actions rejects missing automation credentials and unsafe Worker URLs',
    !resolveSharedAiConfig({ ...env, AIO_AUTOMATION_TOKEN: 'short' })
    && !resolveSharedAiConfig({ ...env, AI_PROXY_URL: 'http://fixture.workers.dev' })
    && !resolveSharedAiConfig({ ...env, AI_PROXY_URL: 'https://token@fixture.workers.dev' }));
  check('P1421 the message reader takes the answer text by block type and refuses a refusal, a paused or cut turn and another model',
    extractMessageText(complete) === '검증된 시장 요약'
    && !extractMessageText({ ...complete, stop_reason: 'refusal' })
    && !extractMessageText({ ...complete, stop_reason: 'max_tokens' })
    && !extractMessageText({ ...complete, stop_reason: 'pause_turn' })
    && !extractMessageText({ ...complete, model: 'gpt-6-luna' }));
  const requests = [];
  const fetchImpl = async (url, options) => { requests.push({ url, options }); return new Response(JSON.stringify(complete), { status: 200 }); };
  const first = await requestSharedAnalysis('fixture', { env, fetchImpl });
  const second = await requestSharedAnalysis('fixture', { env, fetchImpl });
  const requestBody = JSON.parse(requests[0].options.body);
  check('P1421 Actions AI always uses shared budget and fresh reservations without provider key or paid tools',
    first.text === '검증된 시장 요약' && second.text === first.text
    && requests.every(row => row.url === `https://fixture.workers.dev${AI_ROUTE_PATH}` && row.options.redirect === 'error'
      && row.options.headers['X-AIO-Automation-Token'] === env.AIO_AUTOMATION_TOKEN && !row.options.headers.Origin)
    && requests[0].options.headers['X-AIO-Idempotency-Key'] !== requests[1].options.headers['X-AIO-Idempotency-Key']
    && requestBody.model === SHARED_AI_MODEL && requestBody.max_tokens === 4000
    && requestBody.output_config.effort === ANALYSIS_PROFILES.analysis.effort && requestBody.thinking.type === 'disabled' && !requestBody.tools
    && requestBody.messages.length === 1 && requestBody.messages[0].role === 'user' && requestBody.stream === false
    && !/api\.anthropic\.com|api\.openai\.com|ANTHROPIC_API_KEY|OPENAI_API_KEY/.test(fetchData));
  // The Worker admits the producer bodies unchanged (worker/ai-budget.mjs): a text body, a schema body and a searched body.
  {
    const { prepareAiBudget } = await import('../worker/ai-budget.mjs');
    const { buildSharedTextBody, buildSharedWebSearchBody } = await import('./lib/ai-shared-analysis.mjs');
    const schema = { type: 'object', additionalProperties: false, required: ['a'], properties: { a: { type: 'string' } } };
    const admitted = [requestBody, buildSharedTextBody('x', { profile: 'structured', schema }), buildSharedWebSearchBody('x', { allowedDomains: ['bok.or.kr'], schema, searchFor: '기준금리' })]
      .map((body) => { try { return prepareAiBudget(body, { AI_MAX_OUTPUT_TOKENS: '16000', AI_WEB_SEARCH_ENABLED: 'true' }).body; } catch (error) { return error.message; } });
    check('P1421 the Worker admits every producer body shape unchanged (text, JSON schema, hosted search)', admitted.every((body) => typeof body === 'object'), JSON.stringify(admitted).slice(0, 400));
  }
  const limited = await requestSharedAnalysis('fixture', { env, fetchImpl: async () => new Response('{}', { status: 429 }) });
  check('P1421 monthly quota exhaustion fails closed without direct provider retry', limited.text === null && limited.reason === 'provider-http-429');
  // The provider's own errors (forwarded by the Worker as {type:'error', error:{type, message}}) keep the published reason
  // vocabulary: a used-up balance is a 400 named credit-balance-exhausted, which the watchdog raises to the operator.
  {
    const providerError = (status, type, message, headers = {}) => new Response(JSON.stringify({ type: 'error', error: { type, message } }), { status, headers });
    const run = async (responses) => { let calls = 0; const result = await requestSharedAnalysis('fixture', { env, sleep: async () => {}, fetchImpl: async () => { calls += 1; return responses.shift(); } }); return { ...result, calls }; };
    const credit = await run([providerError(400, 'invalid_request_error', 'Your credit balance is too low to access the Claude API.')]);
    const invalid = await run([providerError(400, 'invalid_request_error', 'messages: field required')]);
    const rate = await run([providerError(429, 'rate_limit_error', 'rate limited', { 'retry-after': '3' }), new Response(JSON.stringify(complete), { status: 200 })]);
    const overloaded = await run([providerError(529, 'overloaded_error', 'Overloaded'), providerError(529, 'overloaded_error', 'Overloaded')]);
    check('P1421 provider errors map onto the published reasons: credit balance, invalid request, rate limit retried once, overload retried once',
      credit.reason === 'provider-http-400-credit-balance-exhausted' && credit.calls === 1
      && aiProviderRefusal({ meta: { marketAnalysisOk: false }, marketAnalysis: { reason: credit.reason } }) === credit.reason
      && invalid.reason === 'provider-http-400-invalid-request-messages' && aiProviderRefusal({ meta: { marketAnalysisOk: false }, marketAnalysis: { reason: invalid.reason } }) === null
      && rate.calls === 2 && rate.text === '검증된 시장 요약'
      && overloaded.calls === 2 && overloaded.reason === 'provider-http-529-overloaded', JSON.stringify({ credit, invalid, rate, overloaded }));
  }
  // v59.59 (AI lane refactor): one transport and one profile table; the run receipt carries token counts per step.
  const { SHARED_AI_PROFILES, sharedAiPurpose, buildSharedTextBody } = await import('./lib/ai-shared-analysis.mjs');
  const { createAiUsage } = await import('./producer/ai-usage.mjs');
  const counted = { ...complete, usage: { input_tokens: 11700, output_tokens: 640 } };
  const usage = createAiUsage({ env, fetchImpl: async () => new Response(JSON.stringify(counted), { status: 200 }) });
  await usage.shared('market-analysis')('fixture');
  await usage.shared('market-analysis')('fixture retry');
  const receipt = usage.receipt();
  check('v59.59 the AI usage receipt records input/output tokens per step and in total (counts only, never text)',
    receipt.purposes['market-analysis']?.requests === 2 && receipt.purposes['market-analysis'].inputTokens === 23400
      && receipt.purposes['market-analysis'].outputTokens === 1280 && receipt.inputTokens === 23400 && receipt.outputTokens === 1280
      && !JSON.stringify(receipt).includes('검증된 시장 요약'), JSON.stringify(receipt));
  check('v59.59 every producer AI purpose resolves to one registered profile; the analysis body is built from it',
    ['market-analysis', 'headline-translation', 'slot-summary', 'event-brief-earnings-NVT', 'event-brief-reasons-005930.KS', 'official-ref-kr-cpi']
      .every((purpose) => SHARED_AI_PROFILES[sharedAiPurpose(purpose)?.profile])
      && sharedAiPurpose('event-brief-fomc-presser')?.profile === 'search' && sharedAiPurpose('unregistered') === null
      && requestBody.max_tokens === sharedAiPurpose('market-analysis').maxOutputTokens && sharedAiPurpose('market-analysis').thinking === 'disabled'
      && buildSharedTextBody('x').max_tokens === SHARED_AI_PROFILES.analysis.maxOutputTokens && buildSharedTextBody('x').thinking.type === 'adaptive'
      && requestBody.output_config.effort === SHARED_AI_PROFILES.analysis.effort
      && /^market-analysis-42-1-[0-9a-f-]{36}$/.test(requests[0].options.headers['X-AIO-Idempotency-Key']));
  // Invariant: the client outwaits the Worker deadline for its kind of request (60 s; 120 s searched or > 4000 tokens; 180 s
  // at medium/high effort or > 8192 tokens), so the Worker answers first and a slow answer is not abandoned while its
  // budget reservation stays held.
  const { sharedAiTimeoutMs, buildSharedWebSearchBody } = await import('./lib/ai-shared-analysis.mjs');
  const searched = buildSharedWebSearchBody('x', { allowedDomains: ['bok.or.kr'], schema: { type: 'object', additionalProperties: false, properties: {}, required: [] } });
  check('v59.97 the shared-AI client timeouts outlast the Worker deadline of each body (60 s, 120 s, 180 s)',
    sharedAiTimeoutMs(buildSharedTextBody('x', { maxOutputTokens: 3000 })) > 60000 && sharedAiTimeoutMs(buildSharedTextBody('x', { maxOutputTokens: 3000 })) < 120000
    && sharedAiTimeoutMs(searched) > 120000 && sharedAiTimeoutMs(searched) < 180000 && sharedAiTimeoutMs(buildSharedTextBody('x')) > 180000
    && sharedAiTimeoutMs(buildSharedTextBody('x', { maxOutputTokens: 6000 })) > 120000
    && sharedAiTimeoutMs({ ...requestBody, output_config: { effort: 'medium' } }) > 180000 && sharedAiTimeoutMs(buildSharedTextBody('x', { maxOutputTokens: 9000 })) > 180000);
  // The schema that is sent drops the keywords the Claude API refuses and closes every object. Every producer schema is
  // sent as written (nothing dropped or added), so no constraint moves from the API to code unnoticed: a schema that
  // starts using one of those keywords fails here until its validator checks it after parsing.
  {
    const { sanitizeOutputSchema } = await import('./lib/ai-shared-analysis.mjs');
    const briefs = await import('./lib/event-brief-prompts.mjs');
    const { OFFICIAL_REFERENCE_ITEMS } = await import('./lib/web-reference-verify.mjs');
    const { INVESTIGATION_ANSWER_SCHEMA } = await import('./lib/market-investigation.mjs');
    const { INVESTIGATION_FUNCTIONS } = await import('./lib/investigation-tools.mjs');
    const producerSchemas = { EARNINGS: briefs.EARNINGS_SCHEMA, FOMC: briefs.FOMC_SCHEMA, POINTS: briefs.POINTS_SCHEMA, TRANSCRIPT: briefs.TRANSCRIPT_SCHEMA, REASONS: briefs.REASONS_SCHEMA,
      INVESTIGATION: INVESTIGATION_ANSWER_SCHEMA, ...Object.fromEntries(Object.entries(OFFICIAL_REFERENCE_ITEMS).map(([id, item]) => [`official-${id}`, item.schema])),
      ...Object.fromEntries(INVESTIGATION_FUNCTIONS.map((tool) => [`tool-${tool.name}`, tool.parameters])) };
    const changed = Object.entries(producerSchemas).map(([name, schema]) => [name, sanitizeOutputSchema(schema)]).filter(([, out]) => out.dropped.length || out.added.length);
    const sample = sanitizeOutputSchema({ type: 'object', properties: { n: { type: 'integer', minimum: 0, maximum: 9 }, s: { type: 'string', maxLength: 5, pattern: '^a', format: 'date' },
      list: { type: 'array', minItems: 2, maxItems: 4, items: { type: 'object', properties: { minimum: { type: 'string' } } } } } });
    check('P1421 producer schemas are sent unchanged; the sanitizer drops refused keywords and closes objects',
      !changed.length && sample.dropped.join(',') === '$.n:minimum,$.n:maximum,$.s:maxLength,$.s:pattern,$.list:minItems,$.list:maxItems'
        && sample.schema.properties.s.format === 'date' && sample.schema.additionalProperties === false && sample.schema.properties.list.items.additionalProperties === false
        && sample.schema.properties.list.items.properties.minimum.type === 'string' && sample.added.length === 2,
      JSON.stringify({ changed, sample }));
  }
}
{
  // The market-reading prompt is worded by scripts/lib/market-analysis-prompt.mjs from the packet the generator
  // assembles. Static rules come first and REGIME_CONTEXT before the per-run evidence (shared, cacheable prefix); an absent
  // optional block leaves no gap; the one-sentence instruction stays last; the retry appends to the unchanged prompt.
  const mp = await import('./lib/market-analysis-prompt.mjs');
  const packet = { regimeContext: 'R', evidenceLines: '- E', newsLines: '', headlineLines: '- H', driversContext: 'MARKET_DRIVERS x', largeMove: false };
  const ids = mp.marketAnalysisPromptSections(packet).filter(([, text]) => text != null).map(([id]) => id);
  const full = mp.marketAnalysisPromptSections({ ...packet, inflationLine: 'INFLATION_DIRECTION: x', koreaIntradayLines: '- K', afterHoursLines: '- A', earningsLines: '- U', cashflowLines: '- C', crossMarketIntradayLines: '- X', narrativeText: 'N', largeMove: true, moveSizeText: 'MOVE_SIZE x' })
    .filter(([, text]) => text != null).map(([id]) => id);
  const prompt = mp.buildMarketAnalysisPrompt(packet);
  check('v59.59 market-reading prompt sections: static rules, then REGIME_CONTEXT, then per-run evidence; optional blocks drop cleanly; sentence last',
    ids.indexOf('style') < ids.indexOf('regime') && ids.indexOf('regime') < ids.indexOf('metricEvidence') && ids.at(-1) === 'sentence'
      // The static 'story' rule (the opening read's order, "싸다" only as a condition) sits after 'order' — 26 blocks.
      && !ids.includes('koreaIntraday') && !ids.includes('narrative') && !ids.includes('moveSize') && full.length === 26 && full.at(-1) === 'sentence'
      && ids.indexOf('story') === ids.indexOf('order') + 1
      // The per-run MOVE_SIZE grades follow MARKET_DRIVERS, after the cached prefix.
      && full.indexOf('moveSize') === full.indexOf('drivers') + 1
      && !prompt.includes('\n\n\n\n') && prompt.startsWith('아래 근거로 시장 해석을') && prompt.includes('METRIC_EVIDENCE:\n- E')
      && mp.buildMarketAnalysisRetryPrompt(prompt, 'issue').startsWith(`${prompt}\n\nPREVIOUS_ATTEMPT_REJECTED`)
      && Object.keys(mp.marketAnalysisPromptSizes(packet)).length === ids.length && mp.inflationDirectionLine({}) === '', JSON.stringify(ids));
}
check('refresh workflow fetches Telegram digest artifact', /node scripts\/fetch-telegram-digest\.mjs --days=(?:7|14) --out=public-data\/telegram-digest\.json/.test(refresh));
check('P1204 core refresh workflow stages core public-data artifacts and validates the Git index', ['public-data/data.json', 'public-data/history.json'].every((path) => DATA_PUBLISH_SETS['refresh-data'].required.includes(path))
  && ['public-data/telegram-digest.json', 'public-data/score-backtest-history.json', 'public-data/masters/index.json'].every((path) => workflowPublishes('refresh-data.yml', path))
  && DATA_PUBLISH_SETS['refresh-data'].afterStage.includes('node scripts/ci-masters-contract-check.mjs --staged'));
check('Telegram producer atomically synchronizes and stages Atlas lineage', /atlasIndex\.telegramObservedLineage\s*=\s*lineageCount/.test(fetchTelegram) && workflowPublishes('refresh-data.yml', 'public-data/atlas/index.json'));
// The property is "an independent six-hourly validated publish job", not "fires at :23".
// Hardcoding the minute made a deliberate schedule offset (v56 moved it off data-watchdog's
// crowded :23) look like a contract violation.
check('screener refresh is an independent six-hour validated publish job', /cron:\s*'\d{1,2} \*\/6 \* \* \*'/.test(screenerRefresh) && /SCREENER_ONLY:\s*'1'/.test(screenerRefresh) && /SCREENER_ENRICH:\s*'1'/.test(screenerRefresh) && /validate-screener-artifact\.mjs/.test(screenerRefresh));
check('screener producer never promotes filing-only records into the factor row map', /if \(!data\[sym\]\) continue;/.test(fetchData) && !/else data\[sym\] = fmpResult\.data\[sym\]/.test(fetchData));
check('screener workflow default automation uses only free SEC path', /fetch-sec-fundamentals\.mjs/.test(screenerRefresh) && /SEC_USER_AGENT/.test(screenerRefresh) && /sec-fundamentals\.json/.test(screenerRefresh) && !/FMP_API_KEY/.test(screenerRefresh));
check('trading-score backtest harness is wired into the refresh pipeline', /runBacktest as runTradingScoreBacktest/.test(readProducerSource()) && exists('scripts/backtest-trading-score.mjs'));
check('refresh workflow publishes status summary', /GITHUB_STEP_SUMMARY/.test(refresh) && /fearGreedOk/.test(refresh) && /fredFetchOk/.test(refresh) && /marketAnalysisOk/.test(refresh));
check('refresh summary exposes automated AAII relay and same-date Treasury producer states', /AAII weekly/.test(refresh) && /aaiiRelayUsed/.test(refresh) && /Treasury curve/.test(refresh) && /treasuryObservedAt/.test(refresh));
// The producer runs the whole CI data QA group (which contains ci-reconciliation-contract-check.mjs) before commit.
const dataGroupGates = JSON.parse(readFileSync(new URL('../architecture/qa-pipeline.json', import.meta.url), 'utf8'))?.groups?.data?.gates || [];
const reconciliationGateAt = refresh.indexOf('qa-runner.mjs --group data');
check('P1751 core refresh validates evidence-derived reconciliation before commit', reconciliationGateAt >= 0
  && dataGroupGates.some((gate) => gate.script === 'scripts/ci-reconciliation-contract-check.mjs')
  && reconciliationGateAt < refresh.indexOf('Commit refreshed public data if changed'));
check('screener refresh atomically rebuilds and commits reconciliation and operations status', /build-reconciliation-status\.mjs/.test(screenerRefresh) && /build-operations-status\.mjs/.test(screenerRefresh) && workflowPublishes('refresh-screener.yml', 'public-data/reconciliation-status.json') && workflowPublishes('refresh-screener.yml', 'public-data/operations-status.json'));
check('v60.50 both refresh workflows keep generated workspace state outside data promotion', [refresh, screenerRefresh].every((workflow) => !/generate-workspace-state\.mjs --write/.test(workflow)
  && !/git add[^\n]*_context\/(?:CURRENT-STATE|CONTEXT-CATALOG)/.test(workflow)
  && /Fail-closed promotion candidate gate before push/.test(workflow))
  && ['refresh-data', 'refresh-screener'].every((id) => !publishSetPaths(id).some((path) => path.startsWith('_context/'))));
check('refresh workflow module summary uses ESM fs import', /node --input-type=module - <<'NODE'[\s\S]*import fs from 'node:fs';/.test(refresh) && !/node --input-type=module - <<'NODE'[\s\S]*const fs = require\(/.test(refresh));
checkNodeHeredocSyntax('refresh-data workflow', refresh);

check('watchdog runs the aggregate local+external profile', /qa-runner\.mjs watchdog --no-cache/.test(watchdog) && ['watchdog-local', 'external'].every((group) => qaPipeline.profiles?.watchdog?.includes(group)));
check('watchdog checks data and Telegram freshness', /pages-data-freshness/.test(externalPipeline) && /pages-telegram-freshness/.test(externalPipeline));
check('watchdog checks live Telegram channel coverage', /pages-telegram-coverage/.test(externalPipeline) && /lastPostId/.test(externalPipeline));
check('watchdog freshness threshold covers two missed 30-minute slots and a deploy, not six hours', /default:\s*'150'/.test(watchdog) && /max_age_minutes \|\| '150'/.test(watchdog) && /AIO_LIVE_MAX_AGE_MIN \|\| 150\)/.test(read('scripts/ci-external-pipeline-check.mjs')) &&/AIO_LIVE_MAX_AGE_MIN:/.test(watchdog));
// The floors live in WATCHDOG_THRESHOLDS; pin their values and that the observer reads them.
check('watchdog has core quality floors for public data', WATCHDOG_THRESHOLDS.minSymbolsOk === 70 && WATCHDOG_THRESHOLDS.minNewsCount === 10 && WATCHDOG_THRESHOLDS.minTelegramCount === 100 && WATCHDOG_THRESHOLDS.maxFailingTelegramChannels === 1
  && ['minSymbolsOk', 'minNewsCount', 'minTelegramCount', 'maxFailingTelegramChannels'].every((key) => externalPipeline.includes(`WATCHDOG_THRESHOLDS.${key}`)));
check('watchdog reports optional degraded services', /fearGreedOk/.test(externalPipeline) && /fredFetchOk/.test(externalPipeline) && /marketAnalysisOk/.test(externalPipeline));
check('watchdog checks screener artifact health', /pages-screener-freshness/.test(externalPipeline) && WATCHDOG_THRESHOLDS.screenerMaxAgeMinutes === 48 * 60 && externalPipeline.includes('WATCHDOG_THRESHOLDS.screenerMaxAgeMinutes'));
check('watchdog retains local data contracts', ['scripts/ci-market-snapshot-contract-check.mjs', 'scripts/ci-operations-status-check.mjs', 'scripts/ci-reconciliation-contract-check.mjs', 'scripts/ci-data-refresh-audit.mjs'].every((script) => watchdogScripts.includes(script)));

check('fetch-data writes data/history/screener artifacts', /public-data\/data\.json/.test(fetchData) && /public-data\/history\.json/.test(fetchData) && /public-data\/screener\.json/.test(fetchData));
check('fetch-data collects quotes, F&G, FRED, news, LLM analysis', /fetchQuote/.test(fetchData) && /fetchFearGreed/.test(fetchData) && /fetchFred/.test(fetchData) && /fetchNews/.test(fetchData) && /genMarketAnalysis/.test(fetchData));
check('fetch-data retries RSS and broadens provider window before canonical cycle filtering', /_fetchRssWithRetry/.test(fetchData) && /when%3A7d/.test(fetchData) && /ts >= cycle\.startMs/.test(fetchData) && /ts < cycle\.endMs/.test(fetchData));
check('fetch-data separates FRED configured vs fetched', /fredHasKey/.test(fetchData) && /fredFetchOk/.test(fetchData) && /macroKeyCount/.test(fetchData));
check('fetch-data exposes marketAnalysisOk', /marketAnalysisOk/.test(fetchData));
check('market analysis keeps value/scale fabrication blocking while identity proximity only warns',
  /buildMarketAnalysisEvidence/.test(fetchData) && /metricEvidence/.test(fetchData)
    && /warnings\.push\('metric-identity-proximity:vix-vs-fear-greed'\)/.test(fetchData)
    && !/issues\.push\('metric-identity-mismatch:vix-vs-fear-greed'\)/.test(fetchData)
    && /metric-value-mismatch/.test(fetchData) && /nfp-scale-mismatch/.test(fetchData));
check('market analysis is structured, evidence-bound, and fail-closed with a typed fallback', /schemaVersion:\s*'market-analysis\.v2'/.test(fetchData) && /claims/.test(fetchData) && /evidenceIds/.test(fetchData) && /buildMarketAnalysisFallback/.test(fetchData) && /marketAnalysisOk\s*=\s*marketAnalysis\.status === 'verified'/.test(fetchData));
check('market analysis news selection uses independent clusters instead of a blind first-N slice', /buildMarketAnalysisNewsEvidence/.test(fetchData) && /independenceKey/.test(fetchData) && /clusters/.test(fetchData) && !/data\.news\)\.slice\(0, 8\)/.test(fetchData));
check('news artifacts expose source tier, content depth, event time, and independence lineage', /sourceTierLabel/.test(fetchData) && /contentDepth:\s*'headline-only'/.test(fetchData) && /eventTime:/.test(fetchData) && /independenceKey:/.test(fetchData));
check('market-analysis news evidence excludes headline-only rows and requires article content', /isMarketAnalysisNewsEligible/.test(fetchData) && /MARKET_ANALYSIS_NEWS_HEADLINE_DEPTHS/.test(fetchData) && /body\.length\s*>=\s*40/.test(fetchData) && /causalEvidence\s*=\s*buildMarketAnalysisNewsEvidence\(data\)/.test(fetchData));
check('server Treasury curve bridge projects every dated maturity to browser consumers', /AIO_SERVER_TREASURY_FIELDS/.test(data) && ['dgs2', 'dgs5', 'dgs10', 'dgs20', 'dgs30', 't10y2y'].every((field) => new RegExp(`field:\\s*'${field}'`).test(data)) && /window\._fredData\s*=\s*fred/.test(data) && /DATA_SNAPSHOT\[snapshotKey\]/.test(data) && /globalThis\[definition\.runtimeKey\]/.test(data) && /window\._live5Y/.test(data) && /window\._live20Y/.test(data) && /tnx20y/.test(data) && /treasuryProjectedFields/.test(data));
// Legacy unification: the browser macro projection lives in src/data/server-macro.js; run it.
const { applyServerMacro } = await import('../src/data/server-macro.js');
const cpiProjection = (adjustment) => {
  const snapshot = { _fieldTs: {} };
  const series = { cpi: { status: 'ok', seasonalAdjustment: adjustment }, cpiSa: { status: 'ok', seasonalAdjustment: 'SA' } };
  applyServerMacro({ data: { meta: { fredFetchOk: true }, macro: { cpi: 3.1, _bls: { series, values: { blsCpiYoY: 2.9, blsCpiSaYoY: 2.8 } } } }, snapshot, evidence: {} });
  return snapshot;
};
const cpiDefinitionGate = cpiProjection('NSA').cpi === 2.9 && cpiProjection('NSA').cpiSa === 2.8 && cpiProjection('SA').cpi === undefined && cpiProjection('SA').cpiSa === 2.8;
check('CPI contract keeps BLS NSA market-standard and SA analytical series explicitly separate', /CUUR0000SA0/.test(fetchData) && /CUSR0000SA0/.test(fetchData) && /seasonalAdjustment:\s*'NSA'/.test(fetchData) && /seasonalAdjustment:\s*'SA'/.test(fetchData) && /blsCpiSaYoY/.test(fetchData) && /blsCoreCpiSaYoY/.test(fetchData) && /CPIAUCNS/.test(fetchData) && /expectedAdjustment/.test(fetchData) && cpiDefinitionGate);
check('screener validator exposes mixed revision and fundamental field lineage gates', /mixedRevision/.test(read('scripts/validate-screener-artifact.mjs')) && /fundamental rows require source\/model\/observedAt lineage/.test(read('scripts/validate-screener-artifact.mjs')) && /fieldCoverage/.test(read('scripts/validate-screener-artifact.mjs')));
check('fetch-data ranks backstop news by market-impact score', /scoreServerNewsItem/.test(fetchData) && /SERVER_NEWS_PRIORITY_RULES/.test(fetchData) && /selectionReason/.test(fetchData) && /serverNewsScored/.test(fetchData) && /newsScoreMax/.test(fetchData));
check('fetch-data has first-class credit/funding news backstop', /Google News - Credit\/Funding/.test(fetchData) && /topic:\s*'credit'/.test(fetchData) && /credit-funding/.test(fetchData) && /capex funding/.test(fetchData) && /data center financing/.test(fetchData));
check('fetch-data ranks news by actual article source tier, not Google feed tier', /getServerNewsSourceTier/.test(fetchData) && /SERVER_NEWS_LOW_QUALITY_SOURCE_RE/.test(fetchData) && /source-tier/.test(fetchData) && /low-quality-source-8/.test(fetchData) && /feedTier/.test(fetchData));
check('telegram classifier routes credit and capex funding risk', /add\('credit'\)/.test(fetchTelegram) && /lqd|LQD/.test(fetchTelegram) && /project finance|프로젝트/.test(fetchTelegram) && /capex funding|자금조달/.test(fetchTelegram));
check('P1373 fetch-data queries the Korean edition in Korean and gives fxbond/credit their own lane (v60.62)', /코스피 OR 코스닥 OR 삼성전자 OR SK하이닉스/.test(fetchData) && /topics: \[[^\]]*'fxbond'/.test(fetchData) && /topics: \[[^\]]*'credit'/.test(fetchData));
check('fetch-data enforces KST 08:00 completed 24h news cycle', /NEWS_CYCLE_POLICY\s*=\s*'kst-0800-completed-24h'/.test(fetchData) && /getKst0800NewsCycle/.test(fetchData) && /newsCycleStart/.test(fetchData) && /newsCycleEnd/.test(fetchData) && /newsCycleLabel/.test(fetchData));
check('BEA PCE adapter is keyless official-primary evidence with observation/release/fetch separation', /parseBeaPceHtml/.test(fetchData) && /fetchBeaPce/.test(fetchData) && /www\.bea\.gov\/news\/current-releases/.test(fetchData) && /bea-official-primary/.test(fetchData) && /nextReleaseAt/.test(fetchData));
check('history stores completed closes and carries the shared market-cut revision', /completed-market-cut/.test(fetchData) && /previous-completed-close/.test(fetchData) && /deriveMarketSession/.test(fetchData) && /marketSnapshotRevision/.test(fetchData));
check('failed market publication keeps attempt and LKG snapshot lineage separate', /marketSnapshotAttemptRevision/.test(fetchData) && /marketSnapshotPublishedAt/.test(fetchData) && /marketSnapshotLastSuccessfulAt/.test(fetchData) && /MARKET_SNAPSHOT_OUT/.test(fetchData) && /marketSnapshotInfo\.retainedRevision/.test(fetchData) && /marketSnapshotForConsumers/.test(fetchData));
check('screener Kalman factor uses comparable log percent scale', /Math\.log\(v\)/.test(fetchData) && /Math\.expm1\(s1\)\s*\*\s*100/.test(fetchData) && /scale:\s*'log_pct_day'/.test(fetchData) && /kalmanScale/.test(fetchData) && /kalmanScale:\s*'log_pct_day'/.test(fetchData));
check('screener pipeline emits timestamped universe breadth and a research-only ranking contract', /computeScreenerBreadth/.test(fetchData) && /factorObservedAt/.test(fetchData) && /coveragePct/.test(fetchData) && /rankingContract/.test(fetchData) && /research-relative-ranking-only/.test(fetchData));
check('fetch-data preserves the last-known-good artifact on core quote outage', /CORE_QUOTE_COVERAGE_FAILED/.test(fetchData) && fetchData.indexOf('CORE_QUOTE_COVERAGE_FAILED') < fetchData.indexOf('await atomicWriteFile(OUT'));
check('22-category reconciliation is computed from executable artifact checks, not a static status table', /buildReconciliationStatus/.test(reconciliationBuilder) && /evidenceCheck/.test(reconciliationBuilder) && /runtimeBlockedCategories/.test(reconciliationBuilder) && /policyBlockedCategories/.test(reconciliationBuilder) && !/const CATEGORY_STATUS/.test(reconciliationBuilder));
// Legacy unification: the data.json fetch, reconciliation check and market-cycle gate live in
// src/data/server-data.js; run them instead of reading the loader's source.
const serverData = await import('../src/data/server-data.js');
const serverMetaFixture = (meta, nowIso = '2026-09-12T15:20:00.000Z') => serverData.buildServerDataMeta({ meta: { generatedAt: '2026-09-12T15:16:10.361Z', cycleStatus: 'PUBLISHED', marketSnapshotPublished: true, marketSnapshotCoverage: { tier0Required: 16, tier0Observed: 16 }, ...meta } }, { reconciliation: null, now: Date.parse(nowIso) });
{
  const categories = Array.from({ length: 22 }, (_, i) => ({ categoryId: `c${i}`, status: 'MATCH' }));
  const payload = { schemaVersion: 'reconciliation-status-v2', generatedAt: new Date(0).toISOString(), categories, closure: { sourceRevision: 'rev-a' } };
  const requested = [];
  const fakeFetch = async (url) => { requested.push(String(url).split('?')[0]); return { ok: true, json: async () => (String(url).includes('data.json') ? { meta: { marketSnapshotRevision: 'rev-b' } } : payload) }; };
  const fetched = await serverData.fetchServerData({ fetch: fakeFetch, now: () => 0 });
  const matched = serverData.readReconciliationState(payload, 'rev-a', 0);
  check('browser reloads reconciliation with data polling and rejects market revision drift',
    JSON.stringify(requested) === '["./public-data/data.json","./public-data/reconciliation-status.json"]'
      && fetched.reconciliation.status === 'stale' && fetched.reconciliation.detail === 'market snapshot revision mismatch'
      && matched.status === 'ready' && matched.sourceRevisionMatches === true
      && serverData.readReconciliationState({ ...payload, schemaVersion: 'v1' }, 'rev-a', 0).status === 'unavailable'
      && /getDataReconciliationStatus/.test(data),
    JSON.stringify({ requested, fetched: fetched.reconciliation?.status, matched: matched.status }));
}
check('all market-sensitive pages share one category-to-epoch contract', /PAGE_MARKET_EPOCH_CONTRACT/.test(core) && /getPageMarketEpochState/.test(core) && /applyPageMarketEpoch/.test(core) && /getPageMarketEpochAudit/.test(core));
check('page evidence is fail-closed by shared market epoch and revision state', /market-epoch-blocked/.test(core) && /market-epoch-partial/.test(core) && /data-market-revision/.test(core) && /data-market-cut-end/.test(core) && /aio:marketEpochUpdated/.test(core));
  check('server quote rows emit explicit observation/fetch/delay/session/venue/use lineage', /observedAt:\s*Number\.isFinite\(m\.regularMarketTime\)/.test(fetchData) && /fetchedAt:\s*new Date\(\)\.toISOString\(\)/.test(fetchData) && /delayedByMs:/.test(fetchData) && /marketSession:/.test(fetchData) && /venue:/.test(fetchData) && /sourceKind:\s*'T3_PUBLIC_DELAYED'/.test(fetchData) && /allowedUse:\s*'reference-only'/.test(fetchData));
check('fetch-data exposes an isolated screener-only refresh path', /SCREENER_ONLY/.test(fetchData) && /export async function enrichScreener/.test(fetchData));
  check('screener rows retain per-symbol observation/source/use lineage', /f\.observedAt\s*=\s*r\.observedAt/.test(fetchData) && /f\.sourceKind\s*=\s*'T3_PUBLIC_DELAYED'/.test(fetchData) && /f\.allowedUse\s*=\s*'research-relative-ranking-only'/.test(fetchData));
check('ticker news keeps publication and fetch timestamps separate and provider prioritizes explicit lineage', /deriveTickerNewsLineage/.test(fetchData) && /newsObservedAt\s*=\s*lineage\.newsObservedAt/.test(fetchData) && /newsFetchedAt\s*=\s*lineage\.newsFetchedAt/.test(fetchData) && !/newsTs\s*=\s*Date\.now\(\)/.test(fetchData) && /newsObservedAt:\s*newsObservedAt/.test(screenerProvider) && /newsFetchedAt:\s*newsFetchedAt/.test(screenerProvider));
// The personal-FRED-key retry after a server FRED failure was removed with the retired personal keys.
{
  const shared = serverMetaFixture({ newsCycleStart: 'n0', marketSnapshotRevision: 'm0', cycleManifestRevision: 'c0', marketCycleFreshnessSlaHours: 48 });
  check('client preserves the server shared cycle; v57.76 no personal FRED retry remains',
    shared.newsCycleStart === 'n0' && shared.marketSnapshotRevision === 'm0' && shared.cycleManifestRevision === 'c0' && shared.marketCycleFreshnessSlaHours === 12
      && /_aioBuildServerDataMeta\(d, fetched\.reconciliation\)/.test(data) && !/_clientFredKey|DATA_APIS\.fred/.test(data));
}
check('cold server-data projection performs a bounded full-loader replay until DATA_SNAPSHOT exists', /_snapshotBridgeWait\s*<\s*60/.test(data) && /_aioServerDataBridgeAttempts\s*<=\s*5/.test(data) && /_aioLoadServerData\(\)/.test(data));
check('P1518 free SEC fundamentals use bounded batches and shared atomic persistence', exists('scripts/fetch-sec-fundamentals.mjs') && /SEC_BATCH_LIMIT/.test(read('scripts/fetch-sec-fundamentals.mjs')) && /SEC_USER_AGENT/.test(read('scripts/fetch-sec-fundamentals.mjs')) && /import \{ atomicWriteFile \} from '\.\/lib\/atomic-write\.mjs'/.test(read('scripts/fetch-sec-fundamentals.mjs')) && /await atomicWriteFile\(path, JSON\.stringify\(value, null, 1\)\)/.test(read('scripts/fetch-sec-fundamentals.mjs')));
check('BLS direct adapter is keyless, bounded, cadence-gated, and merged as typed official evidence',
  /BLS_SERIES/.test(fetchData) && /api\.bls\.gov\/publicAPI\/v1\/timeseries\/data/.test(fetchData) &&
  /method:\s*'POST'/.test(fetchData) && /BLS_CACHE_MAX_AGE_MS/.test(fetchData) && /12 \* 60 \* 60 \* 1000/.test(fetchData) &&
  /M\(\?:0\[1-9\]\|1\[0-2\]\)/.test(fetchData) && /releaseAt:\s*null/.test(fetchData) &&
  /macro\._bls/.test(fetchData) && /blsStatus/.test(fetchData) && /blsLastSuccessfulAt/.test(fetchData));
check('U.S. Treasury keyless adapter supplies an official same-date five-point curve and 10Y-2Y spread',
  /parseTreasuryYieldCurveXml/.test(fetchData) && /pages\/xml\?data=daily_treasury_yield_curve/.test(fetchData) && /fetchTreasuryYieldCurve/.test(fetchData) && /home\.treasury\.gov/.test(fetchData) &&
  /us-treasury-official-primary/.test(fetchData) && /same-date-spread/.test(fetchData) && /treasuryObservedAt/.test(fetchData));
check('AAII weekly reference refresh is automated with bounded publisher-direct/reader-relay paths and remains non-decision evidence',
  /fetchAaiiSentiment/.test(fetchData) && /parseAaiiSentimentText/.test(fetchData) && /AAII_READER_URL/.test(fetchData) &&
  /publisher-public-web-via-reader-relay/.test(fetchData) && /decisionUse:\s*false/.test(fetchData) && /aaiiRelayUsed/.test(fetchData));
check('HY OAS has a keyless official FRED public-download adapter with LKG and typed lineage',
  /parseFredHyOasCsv/.test(fetchData) && /fetchFredHyOasPublic/.test(fetchData) && /fredgraph\.csv\?id=BAMLH0A0HYM2/.test(fetchData) &&
  /FRED_HY_OAS_CACHE_MAX_AGE_MS/.test(fetchData) && /fred-official-public-csv/.test(fetchData) && /fredHyOasObservedAt/.test(fetchData));
// The carry card measured "US-Japan" as US 10Y minus the Bank of KOREA rate; no Japanese yield
// is collected, so the card reports the yen's own 20-day move (the 시장 상태 FX-axis rule) and no gap.
// The rule lives in the 금리 · 환율 domain module; the legacy composite writer is deleted.
{
  const ratesFx = read('src/domain/macro/rates-fx.js');
  check('P1419 FX/bond carry reads the yen 20-day move and never a Korea-rate gap labelled US-Japan',
    /buildCloseSeries\(history, spec\.id/.test(ratesFx) && /YEN_RALLY_RULE = RULES\.fx\.yenRally20dPct/.test(ratesFx) && /yenRally20dPct: 3/.test(read('src/domain/rules/thresholds.js')) && /yenStrength >= YEN_RALLY_RULE/.test(ratesFx)
      && !/bokRate/.test(ratesFx) && !/tnx - bokRate/.test(marketPage) && !/function _aioRenderCarryUnwindRisk/.test(read('js/aio-data.js')));
}
{
  let ok = false;
  let detail = '';
  try {
    const { normalizeBlsSeriesResponse } = await import('./fetch-data.mjs');
    const monthly = (id, latest, priorMonth, priorYear = priorMonth, extra = []) => ({
      seriesID: id,
      data: [
        { year: '2026', period: 'M06', value: String(latest), footnotes: [] },
        { year: '2026', period: 'M05', value: String(priorMonth), footnotes: [] },
        { year: '2026', period: 'M13', value: '999999', footnotes: [] },
        { year: '2025', period: 'M06', value: String(priorYear), footnotes: extra }
      ]
    });
    const aheSeries = monthly('CES0500000003', 40, 39, 38);
    aheSeries.data[0].footnotes = [{ code: 'P', text: 'Preliminary' }];
    const payload = { Results: { series: [
      monthly('CUUR0000SA0', 300, 299, 285),
      monthly('CUSR0000SA0', 310, 309, 300),
      monthly('CUUR0000SA0L1E', 200, 199, 190),
      monthly('CUSR0000SA0L1E', 210, 209, 200),
      monthly('LNS14000000', 4.1, 4.0),
      monthly('LNS11300000', 62.5, 62.4),
      monthly('CES0000000001', 16000, 15900),
      aheSeries
    ] } };
    const result = normalizeBlsSeriesResponse(payload, '2026-07-15T00:00:00.000Z');
    const cpi = result.series.cpi;
    const cpiSa = result.series.cpiSa;
    const coreCpi = result.series.coreCpi;
    const coreCpiSa = result.series.coreCpiSa;
    const nfp = result.series.nonfarmPayroll;
    const ahe = result.series.averageHourlyEarnings;
    ok = result.status === 'ok' && result.values.blsCpiYoY === 5.3 && result.values.blsCpiSaYoY === 3.3 &&
      result.values.blsCoreCpiYoY === 5.3 && result.values.blsCoreCpiSaYoY === 5 && result.values.blsNfpMoM === 100 &&
      result.values.blsAverageHourlyEarningsYoY === 5.3 && cpi.unit === 'index' && cpi.releaseAt === null &&
      cpi.seasonalAdjustment === 'NSA' && cpi.displayRole === 'market-standard-headline' && cpi.definition.includes('not seasonally adjusted') &&
      cpiSa.seasonalAdjustment === 'SA' && cpiSa.displayRole === 'analytical-seasonally-adjusted' &&
      coreCpi.seasonalAdjustment === 'NSA' && coreCpiSa.seasonalAdjustment === 'SA' &&
      cpi.inputObservationPeriods.every(period => !period.endsWith('M13')) && ahe.observationStatus === 'footnote-present' &&
      nfp.unit === 'thousands' && nfp.observedAt === '2026-06-01';
    detail = JSON.stringify({ status: result.status, values: result.values, cpi, cpiSa, coreCpi, coreCpiSa, nfp });
  } catch (error) { detail = error.message; }
  check('BLS normalizer rejects M13, preserves units/observation periods, and derives YoY/MoM deterministically', ok, detail.slice(0, 1200));
}
// BLS sends `footnotes: [{}]` on rows without a footnote; the empty object made every series read
// 'footnote-present'. Only a footnote with a code or text counts.
{
  let ok = false;
  let detail = '';
  try {
    const { normalizeBlsSeriesResponse } = await import('./fetch-data.mjs');
    const latestFootnotes = (footnotes) => {
      const payload = { Results: { series: [{
        seriesID: 'CES0500000003',
        data: [
          { year: '2026', period: 'M06', value: '40', footnotes },
          { year: '2026', period: 'M05', value: '39', footnotes: [{}] },
          { year: '2025', period: 'M06', value: '38', footnotes: [{}] }
        ]
      }] } };
      return normalizeBlsSeriesResponse(payload, '2026-07-15T00:00:00.000Z').series.averageHourlyEarnings;
    };
    const empty = latestFootnotes([{}]);
    const blank = latestFootnotes([{ code: '', text: ' ' }]);
    const preliminary = latestFootnotes([{ code: 'P', text: 'Preliminary' }]);
    ok = empty.observationStatus === 'final' && empty.footnotes.length === 0
      && blank.observationStatus === 'final' && blank.footnotes.length === 0
      && preliminary.observationStatus === 'footnote-present' && preliminary.footnotes.length === 1
      && preliminary.footnotes[0].code === 'P';
    detail = JSON.stringify({ empty: [empty.observationStatus, empty.footnotes], blank: [blank.observationStatus, blank.footnotes], preliminary: [preliminary.observationStatus, preliminary.footnotes] });
  } catch (error) { detail = error.message; }
  check('v60.02 BLS footnotes: an empty footnote object is no footnote; a coded footnote is footnote-present', ok, detail.slice(0, 600));
}
// The 2026-11-10 refresh read October 2026 CPI while BLS never published October 2025 (the 2025 shutdown), and
// the four CPI series were reported as failed fetches every cycle. A comparator month the source never published is a
// gap, as on the FRED path: no YoY value, no failure, collection ok. A history that is simply too short still fails.
{
  let detail = '';
  try {
    const { normalizeBlsSeriesResponse } = await import('./fetch-data.mjs');
    const monthName = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    const months = (from, to) => { const out = []; for (let [y, m] = from; y < to[0] || (y === to[0] && m <= to[1]); m === 12 ? (y += 1, m = 1) : (m += 1)) out.push([y, m]); return out.reverse(); };
    // BLS v1 row shape as stored in public-data/data.json macro._bls (string year/period/value, footnotes [{}]).
    const series = (id, base, { skip = null, from = [2024, 1] } = {}) => ({
      seriesID: id,
      data: months(from, [2026, 10]).map(([y, m], index) => ({
        year: String(y), period: `M${String(m).padStart(2, '0')}`, periodName: monthName[m - 1],
        value: skip && skip[0] === y && skip[1] === m ? '-' : String(base - index * 0.3),
        footnotes: skip && skip[0] === y && skip[1] === m ? [{ code: 'X', text: 'Data unavailable.' }] : [{}]
      }))
    });
    const others = [series('LNS14000000', 4.1), series('LNS11300000', 61.9), series('CES0000000001', 159293), series('CES0500000003', 38)];
    const gapPayload = { status: 'REQUEST_SUCCEEDED', Results: { series: [
      series('CUUR0000SA0', 337.511, { skip: [2025, 10] }), series('CUSR0000SA0', 337.476, { skip: [2025, 10] }),
      series('CUUR0000SA0L1E', 339.921, { skip: [2025, 10] }), series('CUSR0000SA0L1E', 339.9, { skip: [2025, 10] }), ...others
    ] } };
    const gap = normalizeBlsSeriesResponse(gapPayload, '2026-11-10T13:51:05.162Z');
    const cpiIds = ['cpi', 'cpiSa', 'coreCpi', 'coreCpiSa'];
    const gaps = gap.comparatorGaps || [];
    const gapOk = gap.status === 'ok' && gap.failures.length === 0
      && JSON.stringify(gaps.map((row) => row.metricId)) === JSON.stringify(cpiIds)
      && gaps.every((row) => row.missingPeriod === '2025-M10')
      && cpiIds.every((id) => gap.series[id].status === 'comparator_gap' && gap.series[id].value === null && gap.series[id].observedAt === '2026-10-01')
      && !('blsCpiYoY' in gap.values) && !('blsCoreCpiYoY' in gap.values) && gap.values.blsUnemployment === 4.1;
    const shortPayload = { status: 'REQUEST_SUCCEEDED', Results: { series: [
      series('CUUR0000SA0', 337.511, { from: [2026, 1] }), series('CUSR0000SA0', 337.476), series('CUUR0000SA0L1E', 339.921), series('CUSR0000SA0L1E', 339.9), ...others
    ] } };
    const short = normalizeBlsSeriesResponse(shortPayload, '2026-11-10T13:51:05.162Z');
    const shortOk = short.status === 'partial' && short.failures.length === 1 && short.failures[0].metricId === 'cpi'
      && short.failures[0].reason === 'insufficient_history_for_yoy' && !(short.comparatorGaps || []).length && Number.isFinite(short.values.blsCpiSaYoY);
    detail = JSON.stringify({ gapOk, shortOk, gap: { status: gap.status, failures: gap.failures, comparatorGaps: gaps }, short: { status: short.status, failures: short.failures } });
    check('v59.98 a BLS comparator month the source never published is a gap, not a failed series; a short history still fails', gapOk && shortOk, detail.slice(0, 1200));
  } catch (error) { check('v59.98 a BLS comparator month the source never published is a gap, not a failed series; a short history still fails', false, error.message); }
}
{
  let ok = false;
  let detail = '';
  try {
    const { buildMarketAnalysisNewsEvidence, isMarketAnalysisNewsEligible, validateMarketAnalysisText, MARKET_ANALYSIS_NEWS_CONTENT_POLICY } = await import('./fetch-data.mjs');
    const base = { source: 'Reuters', link: 'https://example.test/story', eventTime: '2026-08-12T12:00:00.000Z', score: 90, independenceKey: 'reuters' };
    const headline = { ...base, title: 'Headline-only market move', contentDepth: 'headline-only', content: 'This text is deliberately ignored because the source declares headline-only.' };
    const excerpt = { ...base, title: 'Article excerpt with a documented market catalyst', link: 'https://example.test/excerpt', independenceKey: 'ap-source', contentDepth: 'EXCERPT', excerpt: 'The article explains the catalyst, the reported transmission channel, and the observed response in sufficient detail for a cautious reference.' };
    const data = { meta: { generatedAt: '2026-08-12T12:01:00.000Z' }, news: [headline, excerpt] };
    const evidence = buildMarketAnalysisNewsEvidence(data);
    const semantic = validateMarketAnalysisText('Markets moved because the documented catalyst changed risk pricing.', { ...data, macro: {} });
    ok = !isMarketAnalysisNewsEligible(headline) && isMarketAnalysisNewsEligible(excerpt) && evidence.length === 1 && evidence[0].title === excerpt.title && semantic.causalEvidenceCount === 1
      // The retained headline-only shape is a declared rights boundary, not a
      // silently unpopulated field. The policy must travel with the code that enforces it.
      && MARKET_ANALYSIS_NEWS_CONTENT_POLICY.retainedDepth === 'headline-only'
      && MARKET_ANALYSIS_NEWS_CONTENT_POLICY.excerptRetention === 'not-permitted-source-rights'
      && MARKET_ANALYSIS_NEWS_CONTENT_POLICY.causalNarrative === 'headline-attributed-with-disclosure';
    detail = JSON.stringify({ evidence, semantic, policy: MARKET_ANALYSIS_NEWS_CONTENT_POLICY });
  } catch (error) { detail = error.message; }
  check('market analysis rejects headline-only news as causal evidence while accepting a substantive excerpt', ok, detail.slice(0, 1600));
}
{
  // Causal prose is no longer discarded because article bodies are never retained
  // (rights). It is published with attribution required instead — an unattributed causal
  // sentence warns; a headline-attributed one does not.
  let ok = false;
  let detail = '';
  try {
    const { validateMarketAnalysisText } = await import('./fetch-data.mjs');
    const headline = { title: '금리 우려로 지수 하락', source: 'Reuters', link: 'https://example.test/rate', eventTime: '2026-08-12T11:00:00.000Z', contentDepth: 'headline-only', score: 80 };
    const data = { meta: { generatedAt: '2026-08-12T12:01:00.000Z' }, news: [headline], macro: {} };
    // The causal detector used to be an English word list, so this fixture
    // carried an English parenthetical purely to make the branch fire at all — Korean causal prose
    // was invisible. The Korean cases below deliberately have NO English token: they fail if the
    // Korean vocabulary is removed, which is exactly the regression the gate now prevents.
    const attributed = validateMarketAnalysisText('지수는 하락했습니다. 헤드라인에 따르면 금리 우려가 배경입니다.', data);
    const unattributed = validateMarketAnalysisText('지수는 하락했습니다. 금리 우려 때문입니다.', data);
    // Control: a descriptive Korean sentence with no causal marker must stay non-causal, so the
    // Korean branch cannot be satisfied by "any Hangul text".
    const descriptive = validateMarketAnalysisText('지수는 하락했습니다. 거래량은 평이했습니다.', data);
    const attributedEn = validateMarketAnalysisText('Markets moved because the documented catalyst changed risk pricing, according to the headline.', data);
    ok = Array.isArray(attributed.warnings)
      && attributed.issues.indexOf('causal-evidence-missing') < 0
      && unattributed.issues.indexOf('causal-evidence-missing') < 0
      && attributed.warnings.indexOf('causal-attribution-missing') < 0
      && unattributed.warnings.indexOf('causal-attribution-missing') >= 0
      && attributed.headlineCount === 1
      && descriptive.warnings.indexOf('causal-attribution-missing') < 0
      && attributedEn.warnings.indexOf('causal-attribution-missing') < 0;
    detail = JSON.stringify({ attributed, unattributed, descriptive, attributedEn });
  } catch (error) { detail = error.message; }
  check('headline-only causal prose warns on missing attribution instead of blocking the narrative', ok, detail.slice(0, 1600));
}
{
  // The 2026-10-01 artifact published an English "Korean Market Analysis" whose one-liner was
  // its markdown heading and which called an intraday delayed KOSPI value a close, marked verified.
  let ok = false;
  let detail = '';
  try {
    const { validateMarketAnalysisText } = await import('./fetch-data.mjs');
    const snapshot = { quotes: [
      { instrumentId: '^KS11', evidenceId: 'market.index.kospi:t', value: 6813.15, unit: 'index', source: 'Yahoo chart', observedAt: '2026-10-01T00:13:50.000Z', session: 'DELAYED_IN_SESSION' },
      { instrumentId: '^GSPC', evidenceId: 'market.index.spx:t', value: 7651.54, unit: 'index', source: 'Yahoo chart', observedAt: '2026-09-30T20:00:00.000Z', session: 'MARKET_CLOSED' }
    ] };
    const data = { meta: { generatedAt: '2026-10-01T00:34:00.000Z' }, news: [], macro: {} };
    const english = validateMarketAnalysisText('The KOSPI is at 6,813.15 while the S&P 500 stood at 7,651.54 and volatility stays contained.', data, snapshot);
    const closedWording = validateMarketAnalysisText('KOSPI는 6,813.15로 마감했고 SPX는 7,651.54로 마감했습니다. 위험 선호는 제한적입니다.', data, snapshot);
    const intraday = validateMarketAnalysisText('KOSPI는 장중 6,813.15이고 SPX는 전일 7,651.54로 마감했습니다. 위험 선호는 제한적입니다.', data, snapshot);
    const source = readProducerSource();
    ok = english.issues.includes('language-not-korean')
      && closedWording.issues.includes('session-wording-mismatch:market.kospi')
      && !closedWording.issues.includes('session-wording-mismatch:market.spx')
      && !intraday.issues.some((issue) => issue.startsWith('session-wording-mismatch') || issue === 'language-not-korean')
      && /filter\(\(line\) => line && !\/\^#\{1,6\}\\s\/\.test\(line\)\)/.test(source)
      && /반드시 한국어로만 작성하라/.test(source);
    detail = JSON.stringify({ english: english.issues, closedWording: closedWording.issues, intraday: intraday.issues });
  } catch (error) { detail = error.message; }
  check('P1372 market analysis must be Korean, heading-free, and never call an in-session value a close', ok, detail.slice(0, 1600));
  {
    // A correct sentence that states the move before the level must pass; a wrong level must not.
    const { validateMarketAnalysisText } = await import('./fetch-data.mjs');
    const snapshot = { quotes: [
      { instrumentId: '^GSPC', evidenceId: 'market.index.spx:t', value: 7816.7, unit: 'index', source: 'Yahoo chart', observedAt: '2026-10-09T20:00:00.000Z', session: 'MARKET_CLOSED' },
      { instrumentId: '^VIX', evidenceId: 'market.vol.vix:t', value: 14.86, unit: 'index', source: 'Yahoo chart', observedAt: '2026-10-09T20:00:00.000Z', session: 'MARKET_CLOSED' }
    ] };
    const data = { meta: { generatedAt: '2026-10-09T21:00:00.000Z' }, news: [], macro: {} };
    const moveFirst = validateMarketAnalysisText('SPX는 0.66% 오른 7,816.7이고 VIX는 3.6% 내린 14.86입니다. 위험 선호는 제한적입니다.', data, snapshot);
    const wrongLevel = validateMarketAnalysisText('SPX는 0.66% 오른 7,500이고 VIX는 3.6% 내린 19.9입니다. 위험 선호는 제한적입니다.', data, snapshot);
    const nextMetric = validateMarketAnalysisText('VIX는 안정적이며 SPX는 7,816.7입니다. 시장 폭을 함께 봅니다.', data, snapshot);
    const percentMove = validateMarketAnalysisText('VIX는 3.6% 변화했고 수준은 14.86입니다. SPX는 7,816.7입니다.', data, snapshot);
    const secondWrong = validateMarketAnalysisText('SPX는 7,816.7입니다. 이후 SPX는 6,000이라고 적었습니다. VIX는 14.86입니다.', data, snapshot);
    const upperEnglish = validateMarketAnalysisText('SPX는 7,816.7입니다. VIX는 14.86입니다. THE MARKET OUTLOOK IS EXTREMELY POSITIVE AND EVERY INVESTOR SHOULD BUY NOW.', data, snapshot);
    const aliases = validateMarketAnalysisText('S&P 500은 7,816.7입니다. VIX는 14.86입니다. 지표를 함께 봅니다.', data, snapshot);
    check('P1594 levels stay with their metric, every repeated mention is checked and uppercase prose stays subject to Korean validation',
      !nextMetric.issues.length && !percentMove.issues.length && !aliases.issues.length
      && secondWrong.issues.includes('metric-value-mismatch:market.spx') && upperEnglish.issues.includes('language-not-korean'),
      JSON.stringify({ nextMetric, percentMove, secondWrong, upperEnglish, aliases }));
    check('P1585 the analysis validator reads the level, not the move, and still rejects a wrong level',
      !moveFirst.issues.some((issue) => issue.startsWith('metric-value-mismatch'))
        && wrongLevel.issues.includes('metric-value-mismatch:market.spx') && wrongLevel.issues.includes('metric-value-mismatch:market.vix'),
      JSON.stringify({ moveFirst: moveFirst.issues, wrongLevel: wrongLevel.issues }));
  }
  {
    // T03/T08: the 10/13 artifact published, as verified, "유가 -6.40%인 코스피는 장중 하락" (-6.40% was KOSPI's
    // move) and "금리 -0.08%" (a relative change of the yield). A % move is now checked against the named metric's own
    // changePct under its Korean name too, a rate moves only in bp, and an in-session value needs 장중 + its time.
    // These fixtures test other rules on a -6% KOSPI day; the v57.69 KOSPI-mention rule is checked on its own.
    const { validateMarketAnalysisText: validateAll } = await import('./fetch-data.mjs');
    const validateMarketAnalysisText = (...args) => { const result = validateAll(...args); return { ...result, issues: result.issues.filter((issue) => issue !== 'korea-move-unaddressed') }; };
    const snapshot = { quotes: [
      { instrumentId: '^KS11', evidenceId: 'market.index.kospi:t', value: 5975.74, changePct: -6.3986, unit: 'index', source: 'Yahoo chart', observedAt: '2026-10-13T03:55:30.000Z', session: 'DELAYED_IN_SESSION' },
      { instrumentId: 'CL=F', evidenceId: 'market.commodity.wti:t', value: 92.53, changePct: -1.2908, unit: 'USD/barrel', source: 'Yahoo chart', observedAt: '2026-10-13T04:05:27.000Z', session: 'DELAYED_IN_SESSION' },
      { instrumentId: '^TNX', evidenceId: 'market.rates.us10y:t', value: 5.24, changePct: -0.0763, unit: 'percent', source: 'Yahoo chart', observedAt: '2026-10-12T18:59:53.000Z', session: 'MARKET_CLOSED' },
      { instrumentId: '^GSPC', evidenceId: 'market.index.spx:t', value: 7651.5, changePct: -0.06, unit: 'index', source: 'Yahoo chart', observedAt: '2026-10-12T20:00:00.000Z', session: 'MARKET_CLOSED' },
      { instrumentId: '^VIX', evidenceId: 'market.volatility.vix:t', value: 15.21, changePct: 2.4933, unit: 'index', source: 'Yahoo chart', observedAt: '2026-10-12T20:15:00.000Z', session: 'MARKET_CLOSED' }
    ] };
    const data = { meta: { generatedAt: '2026-10-13T04:17:00.000Z' }, news: [], macro: {} };
    const published = validateMarketAnalysisText('유가 -6.40%인 코스피는 장중 하락했고[market.index.kospi:780d058c], 유가 -1.29%도 약세였다.\n미국장에선 금리 -0.08%, 에스앤피오백 -0.06%로 소폭 하락했고 변동성지수는 +2.49% 상승했지만 15.21로 낮은 수준이다.', data, snapshot);
    const correct = validateMarketAnalysisText('미국장에선 10년물 금리가 0.4bp 내린 5.24%, 에스앤피오백 -0.06%로 소폭 하락했고 변동성지수는 +2.49% 상승했지만 15.21로 낮은 수준이다. 기준금리 4.50%는 이번 판단과 별개다.', data, snapshot);
    const timed = validateMarketAnalysisText('코스피는 13:05 KST 장중 -6.40%로 하락했다.', data, snapshot);
    const untimed = validateMarketAnalysisText('코스피는 장중 -6.40%로 하락했다.', data, snapshot);
    const wrongBp = validateMarketAnalysisText('10년물은 8bp 하락했다.', data, snapshot);
    // Review false blocks: other tenors/kinds of 금리, multi-period moves and shares are not the 10-year / one-session move.
    const otherRates = validateMarketAnalysisText('2년물 금리 4.80%와 실질 금리 1.85%는 10년물 5.24%보다 낮다.', data, snapshot);
    const multiPeriod = validateMarketAnalysisText('코스피는 20일 동안 8.2% 하락했고, S&P 500 상위 10개 기업이 40%를 차지한다.', data, snapshot);
    // P1702 (live 10/13): bound/approximate wording of a real move publishes; a wrong bound or direction still blocks.
    const boundOk = validateMarketAnalysisText('코스피는 13:05 KST 장중 6% 이상 급락했고 유가는 약 1.3% 내렸다.', data, snapshot);
    const boundWrong = validateMarketAnalysisText('코스피는 13:05 KST 장중 8% 이상 급락했다.', data, snapshot);
    const wayWrong = validateMarketAnalysisText('코스피는 13:05 KST 장중 6% 이상 급등했다.', data, snapshot);
    check('P1702 bound ("N% 이상") and approximate ("약 N%") moves are checked as such, not as exact values',
      !boundOk.issues.some((issue) => /metric-change-mismatch/.test(issue)) && boundWrong.issues.includes('metric-change-mismatch:market.kospi') && wayWrong.issues.includes('metric-change-mismatch:market.kospi'),
      JSON.stringify({ boundOk: boundOk.issues, boundWrong: boundWrong.issues, wayWrong: wayWrong.issues }));
    check('P1688/T03 review: other rate tenors, multi-period moves and shares do not trip the one-session check',
      !otherRates.issues.length && !multiPeriod.issues.length, JSON.stringify({ otherRates: otherRates.issues, multiPeriod: multiPeriod.issues }));
    const source = readProducerSource();
    check('P1688/T03 a % move is checked against its own metric (Korean names included) and a rate moves only in bp',
      published.issues.includes('metric-change-mismatch:market.wti') && published.issues.includes('rate-change-not-bp:market.us10y')
        && !correct.issues.length && wrongBp.issues.includes('metric-change-mismatch:market.us10y'),
      JSON.stringify({ published: published.issues, correct: correct.issues, wrongBp: wrongBp.issues }));
    check('P1688/T08 the commentary prompt carries completed closes only and an in-session value needs 장중 + its time',
      !timed.issues.length && untimed.issues.includes('intraday-time-missing:market.kospi')
        && /const promptEvidence = metricEvidence\.filter\(\(row\) => !row\.session \|\| MARKET_ANALYSIS_CLOSED_SESSIONS\.includes\(row\.session\)\)/.test(source)
        // 24 rows — the evidence tier (5) plus Tier 0, macro and F&G no longer fit in 16.
        && /promptEvidence\.slice\(0, 24\)/.test(source) && /금리\(10Y\)의 변화는 bp로만/.test(source) && !/현금 비중을 두는 쪽이 유리할 가능성/.test(source),
      JSON.stringify({ timed: timed.issues, untimed: untimed.issues }));
  }
}
{
  // P1719 (live 10/13): dates and clock times were read as index levels ("S&P 500은 10월 12일 7,807.24로 마감" -> SPX=10,
  // "한국시간 오후 3시 기준" -> 3) and blocked a correct commentary; a blocked attempt gets one retry with its reasons, and
  // a second block keeps the previous verified analysis for 12 hours, marked `retained`.
  const { validateMarketAnalysisText, genMarketAnalysis, retainVerifiedMarketAnalysis } = await import('./fetch-data.mjs');
  const snapshot = { quotes: [
    { instrumentId: '^GSPC', evidenceId: 'market.index.spx:t', value: 7807.24, changePct: -0.4, unit: 'index', source: 'Yahoo chart', observedAt: '2026-10-12T20:00:00.000Z', session: 'MARKET_CLOSED' },
    { instrumentId: '^VIX', evidenceId: 'market.vol.vix:t', value: 15.21, changePct: 2.49, unit: 'index', source: 'Yahoo chart', observedAt: '2026-10-12T20:00:00.000Z', session: 'MARKET_CLOSED' },
    { instrumentId: '^KS11', evidenceId: 'market.index.kospi:t', value: 5975.74, changePct: -5.46, unit: 'index', source: 'Yahoo chart', observedAt: '2026-10-13T06:30:00.000Z', session: 'MARKET_CLOSED' }
  ] };
  const data = { meta: { generatedAt: '2026-10-13T09:00:00.000Z' }, news: [], macro: {} };
  const issues = (text, context = '') => validateMarketAnalysisText(text, data, snapshot, { context }).issues.filter((issue) => issue !== 'korea-move-unaddressed');
  const dated = issues('S&P 500은 10월 12일 7,807.24로 마감했다. 위험 선호는 제한적이다.');
  const clock = issues('KOSPI는 한국시간 오후 3시 기준 5,975.74로 마감했다. 코스피는 5.46% 하락했다.');
  const wrong = issues('S&P 500은 7,100으로 마감했다. 위험 선호는 제한적이다.');
  const wrongAfterDate = issues('S&P 500은 10월 12일 7,100으로 마감했다.');
  const contextQuoted = issues('S&P 500은 20일 고점 7,100 아래에서 7,807.24로 마감했다.', '20일 고점 7,100 대비');
  // Review: a context value written as the current level is still a wrong level.
  const contextAsLevel = issues('S&P 500은 7,100으로 마감했다.', '20일 고점 7,100 대비');
  const contextBounded = issues('S&P 500은 10으로 마감했다.', '종합: 2026-10-13 100');
  check('P1719 dates and clock times are not metric levels; a wrong level still blocks; the REGIME_CONTEXT exception is whole-number bounded and needs a reference marker',
    !dated.length && !clock.length && wrong.includes('metric-value-mismatch:market.spx') && wrongAfterDate.includes('metric-value-mismatch:market.spx')
      && !contextQuoted.length && contextAsLevel.includes('metric-value-mismatch:market.spx') && contextBounded.includes('metric-value-mismatch:market.spx'),
    JSON.stringify({ dated, clock, wrong, wrongAfterDate, contextQuoted, contextAsLevel, contextBounded }));
  const bad = 'S&P 500은 7,100으로 마감했다. 위험 선호는 제한적이다.';
  const good = 'S&P 500은 10월 12일 7,807.24로 마감했다. 코스피는 5.46% 하락했다.';
  const prompts = [];
  const stub = (answers) => async (prompt) => { prompts.push(prompt); return { text: answers.shift() ?? null }; };
  const now = Date.parse('2026-10-13T09:00:00.000Z');
  const previous = { status: 'verified', semanticStatus: 'verified', semanticIssues: [], generatedAt: '2026-10-13T03:00:00.000Z', full: 'S&P 500은 10월 12일 7,807.24로 마감했다. 코스피는 5.46% 하락했다.', oneLine: 'prev', metricEvidence: [] };
  const withIntraday = { ...data, newsIntraday: [{ title: '코스피 5% 급락', source: '연합뉴스', publishedAt: '2026-10-13T05:00:00.000Z' }] };
  const warn = console.warn; console.warn = () => {};
  let retried; let retained; let expired;
  try {
    retried = await genMarketAnalysis(withIntraday, snapshot, { previous, request: stub([bad, good]), nowMs: now, history: [], recordRejections: null });
    retained = await genMarketAnalysis(withIntraday, snapshot, { previous, request: stub([bad, bad]), nowMs: now, history: [], recordRejections: null });
    expired = await genMarketAnalysis(withIntraday, snapshot, { previous: { ...previous, generatedAt: '2026-10-12T20:00:00.000Z' }, request: stub([bad, bad]), nowMs: now, history: [], recordRejections: null });
  } finally { console.warn = warn; }
  check('P1719 one retry carries the blocked reasons and values; a second block keeps a <=12h verified analysis marked retained; older falls back',
    retried.status === 'verified' && !retried.retained && /PREVIOUS_ATTEMPT_REJECTED/.test(prompts[1] || '') && /evidence SPX=7807\.24/.test(prompts[1] || '') && /7100/.test(prompts[1] || '')
      && retained.status === 'verified' && retained.semanticStatus === 'verified' && retained.retained?.from === previous.generatedAt && /metric-value-mismatch/.test(retained.retained?.reason || '')
      && expired.status === 'blocked' && retainVerifiedMarketAnalysis({ ...previous, semanticIssues: ['x'] }, { nowMs: now }) === null
      && /08:00 이후 장중 속보\(잠정\)/.test(prompts[0] || ''),
    JSON.stringify({ retried: retried?.status, retained: retained?.retained, expired: expired?.status, prompts: prompts.length }));
  {
    // v58.71 (pipeline audit): a blocked attempt records its input key; the same inputs on the next run make no model call.
    const before = prompts.length;
    console.warn = () => {};
    let again;
    try { again = await genMarketAnalysis(withIntraday, snapshot, { previous: retained, request: stub([good]), nowMs: now + 30 * 60000, history: [], recordRejections: null }); } finally { console.warn = warn; }
    check('v58.71 unchanged inputs after a blocked attempt make no model call and keep the retained reading',
      typeof retained?.blockedAttemptKey === 'string' && prompts.length === before && again?.blockedAttemptKey === retained.blockedAttemptKey && again?.retained?.from === previous.generatedAt,
      JSON.stringify({ key: retained?.blockedAttemptKey, calls: prompts.length - before, again: again?.retained }));
  }
  {
    // Unchanged evidence and headlines reuse a verified <12h analysis without a model call; any change, an older
    // analysis, or a flagged one calls again.
    const { reusableMarketAnalysis } = await import('./fetch-data.mjs');
    const firstPrompts = prompts.length;
    const fresh = await genMarketAnalysis(data, snapshot, { request: stub([good]), nowMs: now, history: [], recordRejections: null });
    const reusedRun = await genMarketAnalysis(data, snapshot, { previous: { ...fresh, generatedAt: '2026-10-13T08:00:00.000Z' }, request: stub([good]), nowMs: now, history: [], recordRejections: null });
    const callsAfterReuse = prompts.length;
    const movedSnapshot = { quotes: snapshot.quotes.map((row) => row.instrumentId === '^GSPC' ? { ...row, evidenceId: 'market.index.spx:t2' } : row) };
    const moved = await genMarketAnalysis(data, movedSnapshot, { previous: { ...fresh, generatedAt: '2026-10-13T08:00:00.000Z' }, request: stub([good]), nowMs: now, history: [], recordRejections: null });
    check('P1751 market analysis reuse skips the model only for unchanged evidence/headlines under 12 h',
      fresh.status === 'verified' && reusedRun.generatedAt === '2026-10-13T08:00:00.000Z' && callsAfterReuse === firstPrompts + 1
        && moved.generatedAt !== '2026-10-13T08:00:00.000Z' && prompts.length === callsAfterReuse + 1
        && reusableMarketAnalysis({ ...fresh, generatedAt: '2026-10-12T20:00:00.000Z' }, { metricEvidence: fresh.metricEvidence, newsEvidence: fresh.newsEvidence, headlineContext: fresh.headlineContext, nowMs: now }) === null
        && reusableMarketAnalysis({ ...fresh, semanticIssues: ['x'] }, { metricEvidence: fresh.metricEvidence, newsEvidence: fresh.newsEvidence, headlineContext: fresh.headlineContext, nowMs: now }) === null,
      JSON.stringify({ fresh: fresh.status, reused: reusedRun.generatedAt, moved: moved.generatedAt, calls: prompts.length - firstPrompts }));
  }
  const source = readProducerSource();
  check('P1719 a rejected text is logged (400 chars) and never published; the run passes the previous artifact analysis',
    /\.slice\(0, 400\)/.test(source) && /genMarketAnalysis\(data, marketSnapshotForConsumers, \{ previous: previous\?\.marketAnalysis \|\| null(?: \}|, request: aiUsage\.shared\('market-analysis'\) \})\)/.test(source)
      && /data\.meta\.marketAnalysisRetained = marketAnalysis\.retained \|\| null/.test(source));
  // Review: one news cut per run — fetchNews and meta.newsCycleEnd use the same attempt time, so a run that
  // straddles 08:00 KST cannot pick newsIntraday against the previous cut and fail P1720.
  check('P1720 fetchNews and meta.newsCycleEnd share the run attempt time',
    /fetchNews\(Date\.parse\(attemptedAt\)[,)]/.test(source) && /const newsCycle = getKst0800NewsCycle\(Date\.parse\(attemptedAt\)\)/.test(source));
}
{
  // v57.69 (2026-10-15 crash audit): on a -1.1% S&P 500 / -5.5% KOSPI morning after a hot CPI the published reading
  // said "물가 둔화 경로", named no cause and no KOSPI move (the crossroads lead is P1801); the contributor lane published a one-stock session
  // ; the free translator's mixed-script lines passed; Korean dailies could not enter the intraday slot.
  const { validateMarketAnalysisText, isCleanKoreanTitle, translateHeadlines, buildBreadthContributorSessions, selectNewsIntraday } = await import('./fetch-data.mjs');
  const snapshot = { quotes: [
    { instrumentId: '^GSPC', evidenceId: 'market.index.spx:c', value: 7718.94, changePct: -1.11, unit: 'index', source: 'Yahoo chart', observedAt: '2026-10-14T20:00:00.000Z', session: 'MARKET_CLOSED' },
    { instrumentId: '^KS11', evidenceId: 'market.index.kospi:c', value: 5635.83, changePct: -6.21, unit: 'index', source: 'Yahoo chart', observedAt: '2026-10-15T00:20:00.000Z', session: 'DELAYED_IN_SESSION' }
  ] };
  const news = [{ title: 'Nasdaq ends sharply lower as hot inflation data stokes rate-hike bets', source: 'Reuters', link: 'https://example.test/cpi', pubDate: '2026-10-14T21:00:00.000Z', score: 80 }];
  const hot = { meta: { generatedAt: '2026-10-15T00:21:00.000Z' }, news, macro: { cpiDelta: 0.3 } };
  const v = (text, data = hot) => validateMarketAnalysisText(text, data, snapshot).issues;
  const ok = v('Reuters 헤드라인에 따르면 뜨거운 물가 지표에 S&P 500은 1.11% 하락한 7,718.94로 마감했다. 코스피는 09:20 KST 장중 6.21% 급락했다.');
  // A missing cause on a large move is interpretation — a warning, no longer a block.
  const { issues: noCause, warnings: noCauseWarnings } = validateMarketAnalysisText('S&P 500은 1.11% 하락한 7,718.94로 마감했다. 코스피는 09:20 KST 장중 6.21% 급락했다.', hot, snapshot);
  const easing = v('보도에 따르면 S&P 500은 1.11% 하락했다. 장기금리 하락은 물가 둔화 경로와 일치한다. 코스피는 09:20 KST 장중 6.21% 급락했다.');
  const quotedPath = v('보도에 따르면 S&P 500은 1.11% 하락했다. 「물가 둔화」 경로는 이번 발표로 멀어졌다. 코스피는 09:20 KST 장중 6.21% 급락했다.');
  const noKorea = v('보도에 따르면 S&P 500은 1.11% 하락한 7,718.94로 마감했다.');
  const cooling = v('보도에 따르면 S&P 500은 1.11% 하락했다. 장기금리 하락은 물가 둔화 경로와 일치한다. 코스피는 09:20 KST 장중 6.21% 급락했다.', { ...hot, macro: { cpiDelta: -0.2 } });
  check('v60.24 P1800 a large move without a headline-attributed cause is warned, not blocked; a hot CPI cannot be read as easing, and a 3%+ KOSPI move is named',
    !ok.length && !noCause.length && noCauseWarnings.includes('causal-attribution-missing') && easing.includes('inflation-direction-contradicts-evidence')
      && !quotedPath.includes('inflation-direction-contradicts-evidence') && noKorea.includes('korea-move-unaddressed')
      && !cooling.includes('inflation-direction-contradicts-evidence'),
    JSON.stringify({ ok, noCause, noCauseWarnings, easing, quotedPath, noKorea, cooling }));
  const source = readProducerSource();
  check('P1800 an in-session KOSPI move of 3% or more reaches the prompt labelled 장중 with its KST time',
    /const koreaIntradayLines = metricEvidence/.test(source) && /KOREA_LARGE_INTRADAY_MOVE \(장중 지연 값/.test(source)
      && /Math\.abs\(changeOf\.get\(row\.evidenceId\)\) >= KOREA_MOVE_MENTION_PCT/.test(source));

  const nowMs = Date.parse('2026-10-15T01:00:00.000Z');
  const point = (date, movers) => ({ date, us: { universe: 1143, signalEligible: { movers, highLow: movers }, contributors: { up4: [['AAA', 5]], down4: [] }, breadthUp4: 1, breadthDown4: 0, breadthNewHighs: 0, breadthNewLows: 0 } });
  const sessions = buildBreadthContributorSessions([point('2026-10-13', 839), point('2026-10-14', 1)], nowMs);
  check('P1802 a contributor session judged on less than half the universe is withheld, as in the history lane',
    sessions.length === 1 && sessions[0].date === '2026-10-13' && /minimumEligible = breadthMinimumEligible\(universe\)/.test(source),
    JSON.stringify(sessions.map((row) => [row.date, row.eligible])));

  const items = [{ title: 'Stocks slide after CPI' }, { title: 'Chip stocks fall' }, { title: 'Oil climbs' }, { title: 'Yields rise' }, { title: 'Dollar firms' }];
  const result = await translateHeadlines(items, {
    previous: [{ title: 'Oil climbs', titleKo: '유가 ราคา 상승' }],
    translate: async () => ({ translations: ['CPI 발표 후 증시 하락', '반도체주 株價 하락', '유가 상승', '국채 금리 상승', '달러 강세'], model: 'fixture' })
  });
  check('P1803 a translation with another script mixed in is not kept, and a cached one is held to the same test',
    isCleanKoreanTitle('CPI 발표 후 증시 하락') && !isCleanKoreanTitle('반도체주 株價 하락') && !isCleanKoreanTitle('유가 ราคา 상승') && !isCleanKoreanTitle('Nvidia 가')
      && result.reused === 0 && items[0].titleKo === 'CPI 발표 후 증시 하락' && !items[1].titleKo && items[2].titleKo === '유가 상승',
    JSON.stringify({ result, items }));
  // v60.88 (2026-12-06 refresh: shared-model credit exhausted, free batch under 80%, 0 of 114 titles published).
  // The shared model's refusal comes in either shape: a used-up balance (Claude API: 400, credit-balance-exhausted) or a
  // rate limit (429). Both keep the free titles that passed and name the shared model's reason.
  for (const providerReason of ['provider-http-400-credit-balance-exhausted', 'provider-http-429-provider-rate-limit']) {
    const lowYield = [{ title: 'Stocks slide after CPI' }, { title: 'Chip stocks fall' }, { title: 'Oil climbs' }, { title: 'Yields rise' }, { title: 'Dollar firms' }];
    const lowAsked = [];
    const lowResult = await translateHeadlines(lowYield, {
      translate: async (titles) => ({ translations: titles.map((title) => ({ 'Stocks slide after CPI': 'CPI 발표 후 증시 하락', 'Dollar firms': '달러 강세' })[title] || title), model: 'fixture' }),
      request: async (prompt) => { lowAsked.push(prompt); return { text: '', reason: providerReason }; }
    });
    check(`v60.88 a low-yield free batch keeps each title that passes the judge and asks the shared model only for the rest (${providerReason})`,
      lowYield[0].titleKo === 'CPI 발표 후 증시 하락' && lowYield[4].titleKo === '달러 강세' && !lowYield[1].titleKo && lowResult.translated === 2
        && lowResult.freeReason === 'workers-ai-low-yield' && lowResult.reason === providerReason && lowAsked.length >= 1 && lowAsked.every((prompt) => /정확히 3개/.test(prompt) && !/Stocks slide/.test(prompt)),
      JSON.stringify({ lowResult, lowYield }));
  }
  const { isFaithfulKoreanTitle } = await import('./producer/market-narrative.mjs');
  check('v58.52 (screen audit 2026-10-20) a headline translation keeps the company name and does not scale billions up',
    !isFaithfulKoreanTitle('Anthropic and Nscale in talks for second multibillion-dollar deal', '인간형 AI와 Nscale, 2번째 수천억 달러 규모 거래 협상 중')
      && !isFaithfulKoreanTitle('Anthropic and Nscale in talks for second multibillion-dollar deal', '앤트로픽과 Nscale, 2번째 수천억 달러 규모 거래 협상 중')
      && isFaithfulKoreanTitle('Anthropic and Nscale in talks for second multibillion-dollar deal', '앤트로픽과 Nscale, 두 번째 수십억 달러 규모 거래 협상 중')
      // A Vietnamese word in the Korean line is rejected; an accented name the title carries is kept
      && !isFaithfulKoreanTitle('Bessent dismisses AI bubble fears', '미 재무장관 베센트, AI 버블 우려 bác함')
      && isFaithfulKoreanTitle('Nestlé cuts outlook', 'Nestlé, 연간 전망 하향')
      // A market term comes back as its market word ("Treasury Haven" is not "재정 예금 안정성")
      && !isFaithfulKoreanTitle('Treasury Haven Appeal Fades', '재정 예금 안정성 매력 약화')
      && isFaithfulKoreanTitle('Treasury Haven Appeal Fades', '미 국채 안전자산 매력 약화')
      && !isFaithfulKoreanTitle('Nscale, Anthropic in Talks for $45 Billion Cloud Computing Deal', 'Nscale, 앤트로픽과 4,500억 달러 클라우드 계약 협상')
      && isFaithfulKoreanTitle('Nscale, Anthropic in Talks for $45 Billion Cloud Computing Deal', 'Nscale, 앤트로픽과 450억 달러 클라우드 계약 협상')
      && isFaithfulKoreanTitle('A $1.5 Trillion Anthropic IPO Still Pays Off for Google', '1.5조 달러 앤트로픽 IPO, 구글엔 여전히 이득')
      && isFaithfulKoreanTitle('Deal worth $1.2 trillion', '1조 2,000억 달러 규모 거래') && isFaithfulKoreanTitle('$500 million and $2 billion raised', '5억 달러와 20억 달러 조달')
      && isFaithfulKoreanTitle('Firm sells 1.5 billion shares', '15억주 매각'), 'name/magnitude guard');
  // v58.75 (persona review): the shared prompt carries the market glossary; a guidance headline must come back as 가이던스/전망,
  // and two clear feed-topic misreads are corrected on the published row.
  {
    const { HEADLINE_GLOSSARY } = await import('./producer/market-narrative.mjs');
    const { newsDisplayTopic } = await import('./lib/news-selection.mjs');
    check('v58.75 headline glossary, guidance term, and published topic corrections',
      /earnings → 실적/.test(HEADLINE_GLOSSARY) && /bearish bets → 약세 베팅/.test(HEADLINE_GLOSSARY)
        && !isFaithfulKoreanTitle('Nike cuts guidance', '나이키, 지침 하향') && isFaithfulKoreanTitle('Nike cuts guidance', '나이키, 가이던스 하향')
        && !isFaithfulKoreanTitle('Hedge Funds Lift Bearish Euro Bets to Most Since 2020', '헤지 펀드, 2020년 이후 가장 많은 유로 매도 건으로 상승')
        && isFaithfulKoreanTitle('Hedge Funds Lift Bearish Euro Bets to Most Since 2020', '헤지펀드, 유로 약세 베팅 2020년 이후 최대로 늘려')
        && newsDisplayTopic('Hedge Funds Lift Bearish Euro Bets to Most Since 2020, CFTC Data Shows', 'credit') === 'fxbond'
        && newsDisplayTopic('Dollar Tree, Dollar General Stocks Slide as Their Core Shoppers Get Squeezed', 'macro') === 'equity'
        && newsDisplayTopic('Hedge funds pile into private credit bets', 'credit') === 'credit' && newsDisplayTopic('Dollar slides as Fed bets rise', 'fxbond') === 'fxbond',
      'glossary/topic');
  }

  const end = Date.parse('2026-10-14T23:00:00.000Z');
  const kr = (title, source, hours) => ({ title: `${title} - ${source}`, link: `https://news.example/${encodeURIComponent(title)}`, source, _sourceRaw: source, ts: end + hours * 3600000, topic: 'kr', country: 'kr', feedTier: 2 });
  const picked = selectNewsIntraday([kr('코스피 6% 급락 사이드카 발동 외국인 반도체 매도', '서울경제', 0.5), kr('원달러 환율 급등 외국인 순매도 확대', '뉴시스', 0.6), kr('코스닥 급락 반도체 약세', '포커스온경제', 0.7)], { cycleEndMs: end, nowMs: end + 2 * 3600000 });
  check('P1804 national Korean dailies and wires enter the intraday slot (tier 2); regional outlets stay out',
    picked.length === 2 && picked.every((item) => item.tier === 2 && item.market === 'kr') && !picked.some((item) => item.source === '포커스온경제'),
    JSON.stringify(picked.map((item) => [item.source, item.tier])));
}
{
  // v57.70 (2026-10-15 full-page audits): dated previous closes, the screener's majority session, fundamentals deep
  // links, theme constituents on completed closes, consensus basis gaps, non-lending financials, Telegram text.
  const { exchangeLocalDate } = await import('./fetch-data.mjs');
  const { buildCloseSeries } = await import('../src/domain/briefing/market-read.js');
  const { parseRouteDeepLink } = await import('../src/app/router.js');
  const { consensusView, buildConsensusPoint } = await import('../src/domain/fundamental/consensus-read.js');
  const { createThemesProvider } = await import('../src/data/providers/themes.js');
  const { cleanTelegramText } = await import('./lib/telegram-text.mjs');
  const prevMeta = (observedAt, sessionDate) => ({ observedAt, observationRelation: 'previous-completed-close', observedAtSource: 'provider-previous-close', ...(sessionDate ? { sessionDate } : {}) });
  const dated = buildCloseSeries([
    { date: '2026-10-13', wti: 93.74, fieldMeta: { wti: prevMeta('2026-10-13T04:00:00.000Z', '2026-10-12') } },
    { date: '2026-10-14', wti: 94.14, fieldMeta: { wti: prevMeta('2026-10-14T04:00:00.000Z', '2026-10-13') } }
  ], 'wti');
  const legacy = buildCloseSeries([
    { date: '2026-10-13', wti: 93.74, fieldMeta: { wti: prevMeta('2026-10-13T04:00:00.000Z') } }
  ], 'wti');
  check('v57.70 a previous close carries its own session date (the next bar\'s 00:00 ET boundary no longer names it)',
    JSON.stringify(dated) === JSON.stringify([{ date: '2026-10-12', value: 93.74 }, { date: '2026-10-13', value: 94.14 }]) && legacy[0]?.date === '2026-10-13'
      && exchangeLocalDate(Date.parse('2026-10-13T04:00:00.000Z'), 'America/New_York') === '2026-10-13' && exchangeLocalDate(Date.parse('2026-10-14T00:00:00.000Z'), 'Asia/Seoul') === '2026-10-14'
      && exchangeLocalDate(Date.parse('2026-10-13T04:00:00.000Z'), null) === null,
    JSON.stringify({ dated, legacy }));

  const rows = {};
  for (let i = 0; i < 20; i += 1) rows[`S${i}`] = { factorBarStart: '2026-10-13T13:30:00.000Z', factorSessionDate: '2026-10-13' };
  rows.LATE = { factorBarStart: '2026-10-14T13:30:00.000Z', factorSessionDate: '2026-10-14' };
  const scopes = factorScopesByMarket(rows);
  check('v57.70 the screener session is the date most rows carry, not the newest row\'s',
    scopes.US?.sessionDate === '2026-10-13' && scopes.US?.barStart === '2026-10-13T13:30:00.000Z' && scopes.US?.sessionRows === 20, JSON.stringify(scopes));

  check('v57.70 #fundamental/AAPL names its company like #ticker/AAPL',
    parseRouteDeepLink('#fundamental/aapl')?.entityId === 'AAPL' && parseRouteDeepLink('#fundamental?sym=MSFT')?.entityId === 'MSFT' && parseRouteDeepLink('#macro')?.entityId === null,
    JSON.stringify(parseRouteDeepLink('#fundamental/aapl')));

  const now = Date.parse('2026-10-15T00:00:00.000Z');
  const est = (trailing) => ({ asOf: '2026-10-14T17:38:53.081Z', fwd: { from: '2026-09', to: '2027-06', eps: 12.94, hi: 14.08, lo: 12, minEstimates: 6, up4w: 4, down4w: 1 }, trailing: { from: '2025-09', to: '2026-06', eps: trailing } });
  const gap = consensusView({ valuationPrice: 353.78, factorSessionDate: '2026-10-13' }, est(19.91), { now });
  const same = consensusView({ valuationPrice: 353.78, factorSessionDate: '2026-10-13' }, est(11.5), { now });
  const gapText = buildConsensusPoint({ valuationPrice: 353.78, factorSessionDate: '2026-10-13' }, est(19.91), { now })?.text || '';
  check('v57.70 a forward sum 30% or more below the trailing sum is not compared as the same basis',
    gap.trailingPe === null && gap.growth === null && gap.basisGap === true && gap.fwdPe > 27 && same.growth > 12 && same.trailingPe > 30
      && /같은 기준인지 확인되지 않으므로 성장률과 직전 PER은 표시하지 않습니다/.test(gapText) && !/예상 이익 -35%/.test(gapText),
    JSON.stringify({ gap, same: { growth: same.growth, trailingPe: same.trailingPe } }));

  // v60.19 (Codex numbers audit): the one-off guard reads only the quarters summed into the trailing EPS — an older
  // fifth quarter outside trailing.from…to hid a trailing P/E of 10 and a growth of -20%.
  const oneOffEst = (hist) => ({ asOf: '2026-11-13', fwd: { from: '2026-12', to: '2027-09', eps: 8, minEstimates: 10, up4w: 0, down4w: 0 }, trailing: { from: '2025-12', to: '2026-09', eps: 10 }, hist });
  const oneOffRow = { valuationPrice: 100, factorSessionDate: '2026-11-13' };
  const oneOffNow = Date.parse('2026-11-14T00:00:00Z');
  const aligned = '2026-09:2.5:2.5;2026-06:2.5:2.5;2026-03:2.5:2.5;2025-12:2.5:2.5';
  const olderSpike = consensusView(oneOffRow, oneOffEst(`${aligned};2025-09:6:2`), { now: oneOffNow });
  const innerSpike = consensusView(oneOffRow, oneOffEst('2026-09:2.5:2.5;2026-06:6:2;2026-03:2.5:2.5;2025-12:2.5:2.5;2025-09:6:2'), { now: oneOffNow });
  check('v60.19 a one-off quarter outside the trailing four does not hide the trailing P/E and growth; one inside still does',
    olderSpike?.trailingPe === 10 && Math.round(olderSpike?.growth) === -20 && olderSpike?.oneOffQuarter === null
      && innerSpike?.trailingPe === null && innerSpike?.growth === null && innerSpike?.oneOffQuarter === '2026-06',
    JSON.stringify({ olderSpike, innerSpike }));

  const provider = createThemesProvider({
    readLiveData: () => ({}),
    readDefinitions: () => ({ themes: [{ id: 'care', nameKr: '헬스케어', leaders: ['A', 'B', 'C'], subThemes: [{ name: '제약', tickers: ['A', 'B', 'C'] }] }] }),
    readSelectedId: () => 'care',
    readScreenerRows: () => [{ sym: 'A', ret1d: 1.2, factorSessionDate: '2026-10-13' }, { sym: 'B', ret1d: -2.4, factorSessionDate: '2026-10-13' }, { sym: 'C', ret1d: 3, factorSessionDate: '2026-10-14' }],
    now: () => '2026-10-15T01:00:00.000Z'
  });
  const detail = provider.readCurrent().selectedDetail;
  check('v57.70 theme constituents fall back to one completed-close session when live quotes do not cover them',
    detail?.quoteBasis?.kind === 'completed-close' && detail.quoteBasis.session === '2026-10-13' && detail.quotes.A?.pct === 1.2 && detail.quotes.A?.closeBased === true
      && detail.quotes.C?.pct == null && detail.breadth === 50,
    JSON.stringify({ basis: detail?.quoteBasis, breadth: detail?.breadth, quotes: detail?.quotes }));

  check('v57.70 Telegram summaries carry no pictographs, rules or quoted Chinese originals; Hanja inside Korean stays',
    cleanTelegramText('▶️ 주요 코멘트').trim() === '주요 코멘트' && !/[一-鿿]/.test(cleanTelegramText('•닛케이225 -3% >韩国首尔综指下跌6%。 日本东证指数下跌2%。'))
      && /中 증시/.test(cleanTelegramText('中 증시 하락')) && !/━|☁/.test(cleanTelegramText('━━━ ☁️ CRWV')),
    JSON.stringify([cleanTelegramText('▶️ 주요 코멘트'), cleanTelegramText('•닛케이225 -3% >韩国首尔综指下跌6%。')]));

  const { isLendingFinancial } = await import('../src/domain/fundamental/fiscal-read.js');
  const { benchmarkFieldFor } = await import('../src/domain/technical/chart-analysis.js');
  check('v57.70 payment networks are not read as banks, and an index fund is not compared with its own index',
    !isLendingFinancial('V', 'Financials') && !isLendingFinancial('ma', 'Financials') && isLendingFinancial('JPM', 'Financials') && !isLendingFinancial('AAPL', 'Technology')
      && benchmarkFieldFor('SPY') === null && benchmarkFieldFor('^GSPC') === null && benchmarkFieldFor('AAPL') === 'spx'
      && benchmarkFieldFor('005930.KS') === 'kospi' && benchmarkFieldFor('247540.KQ') === 'kosdaq' && benchmarkFieldFor('^KS11') === null);
}
{
  // "오늘의 한 문장" — written on the analysis call's last line, validated on its own, fixed
  // once per 08:00 KST day; the Korean wire's market feed is read directly.
  const { splitMarketSentence, validateMarketSentence, dailyMarketSentence, marketSentenceDay, marketSentenceRejectReason } = await import('./lib/market-analysis-validate.mjs');
  // No 10/19 sentence passed and the home kept 10/18's line. 매도 소진 (the bottom-watch split the
  // prompt invites) is a noun phrase, not an instruction; a dropped candidate names its reason for the refresh log.
  check('v57.71 (screen audit 2026-10-19) 매도 소진 is not an instruction, and an imperative 매도 still is',
    !!validateMarketSentence('매도 소진은 바닥의 신호와 더 깊은 조정의 전조 사이에 있다.') && validateMarketSentence('지금 매도하세요, 조정이 깊어집니다') === null
      && marketSentenceRejectReason('나스닥 급락이 기회로 읽힌다.') === 'names-company-or-index'
      // The day's line is a statement; a question is refused.
      && marketSentenceRejectReason('오늘의 하락은 기회인가, 서사의 끝인가?') === 'question' && marketSentenceRejectReason('오늘의 반등은 다음 주에도 이어질까') === 'question', 'sentence validator');
  // KOSPI -3.73% gave back a two-day rebound and the line read as bottoming.
  const { marketAnalysisLargeMoveDirection } = await import('./lib/market-analysis-validate.mjs');
  const kospiDown = marketAnalysisLargeMoveDirection([{ evidenceId: 'k', metricId: 'market.kospi' }, { evidenceId: 's', metricId: 'market.spx' }], new Map([['k', -3.73], ['s', 0.41]]), null);
  const breakdownDay = dailyMarketSentence({ candidate: '소진 신호가 쌓이는 가운데, 회복 확인은 아직이다.', previous: { text: '아침 문장은 그대로 남는다.', day: '2026-10-20' }, nowMs: Date.parse('2026-10-20T09:20:00.000Z'), largeMove: true, largeMoveDirection: kospiDown });
  check('v58.52 (screen audit 2026-10-20) on a large completed fall the sentence starts from the fall, not from bottoming',
    kospiDown === 'down' && marketSentenceRejectReason('소진 신호가 쌓이는 가운데, 회복 확인은 아직이다.', { largeMoveDirection: 'down' }) === 'large-move-missed'
      && !!validateMarketSentence('반등이 꺾인 자리, 투매의 끝과 새 하락의 시작이 갈린다.', { largeMoveDirection: 'down' })
      && !!validateMarketSentence('소진 신호가 쌓이는 가운데, 회복 확인은 아직이다.') && breakdownDay?.text === '아침 문장은 그대로 남는다.', JSON.stringify({ kospiDown, breakdownDay }));
  // Live 2026-10-21: after the US 10/20 close (+0.28%) the morning KOSPI -3.73% still forced "오늘의 하락".
  const sessionWindow = { meta: { newsCycleStart: '2026-10-19T23:00:00.000Z' } };
  const krFall = { evidenceId: 'k', metricId: 'market.kospi', observedAt: '2026-10-20T06:30:00.000Z' };
  const directionAfter = (spxAt, spxMove) => marketAnalysisLargeMoveDirection([krFall, { evidenceId: 's', metricId: 'market.spx', observedAt: spxAt }], new Map([['k', -3.73], ['s', spxMove]]), sessionWindow);
  const usLaterUp = directionAfter('2026-10-20T20:45:45.000Z', 0.28);
  const usEarlierUp = directionAfter('2026-10-19T20:44:14.000Z', 0.41);
  const usLaterFlat = directionAfter('2026-10-20T20:45:45.000Z', 0.02);
  check('v58.58 (live 2026-10-21) the sentence direction reads both markets\' sessions in the window: a later opposite session makes the day mixed',
    usLaterUp === 'mixed' && usEarlierUp === 'down' && usLaterFlat === 'down'
      && marketSentenceRejectReason('오늘의 하락은 AI 투자 기대의 흔들림과 동반 약세의 시작 사이에 있다.', { largeMoveDirection: 'mixed' }) === 'large-move-one-sided'
      && !!validateMarketSentence('한쪽의 급락과 다른 쪽의 반등, 내일을 이끌 쪽은 아직 갈리지 않았다.', { largeMoveDirection: 'mixed' })
      && !!validateMarketSentence('AI 투자 확대는 새 주도의 시작과 과열의 신호 사이에 있다.', { largeMoveDirection: 'mixed' }), JSON.stringify({ usLaterUp, usEarlierUp, usLaterFlat }));
  // Live 2026-10-21: the verified reading showed the prompt's section names around its citations.
  const { normalizePromptLabels, reusableMarketAnalysis } = await import('./lib/market-analysis-validate.mjs');
  const leaked = '코스피는 10/21 종가 +3.29%(METRIC_EVIDENCE: market.index.kospi:fbdb5f95), WTI는 -1.80%(REGIME_CONTEXT), 장중 -3.37%(MARKET_DRIVERS)였다.';
  const cleaned = normalizePromptLabels(leaked);
  const leakedPrevious = { status: 'verified', semanticStatus: 'verified', semanticIssues: [], generatedAt: new Date().toISOString(), full: leaked, metricEvidence: [{ evidenceId: 'a' }], newsEvidence: [], headlineContext: [] };
  check('v58.60 (live 2026-10-21) prompt section names never reach the reading: cited ids become bracket citations and a leaked reading is not reused',
    cleaned === '코스피는 10/21 종가 +3.29%[market.index.kospi:fbdb5f95], WTI는 -1.80%[regime-context], 장중 -3.37%였다.'
      && reusableMarketAnalysis(leakedPrevious, { metricEvidence: [{ evidenceId: 'a' }] }) === null, cleaned);
  // v59.84 (recurrence analysis S2, live 11/8 "[; regime-context]"): the published reading carries no citation in its prose;
  // each sentence keeps the ids it cited beside it, so no bracket shape can reach a screen.
  {
    const { buildStructuredMarketAnalysis: build } = await import('./lib/market-analysis-validate.mjs');
    const cited = '11/6 종가 기준 반도체(SOXX) +3.51%입니다. [market.sector.semis:7d8b2a82; market.index.kospi:dcd2b65f; regime-context]\n반도체가 50일선을 되찾으면 해석은 약해집니다. [; regime-context] 세부 판단은 화면에서 합니다.';
    const out = build({ data: {}, text: cited, model: 'x', status: 'verified', reason: null, metricEvidence: [{ evidenceId: 'market.sector.semis:7d8b2a82' }], newsEvidence: [], semantic: { ok: true, issues: [] } });
    const texts = [out.summary, out.full, out.oneLine, ...out.claims.map((claim) => claim.text), ...(out.sentences || []).map((row) => row.text)];
    check('v59.84 S2 the published reading has no citation bracket in any text field; each sentence keeps its own ids',
      texts.every((text) => !/\[[^\]]*\]/.test(text || '')) && out.sentences?.[0]?.evidenceIds?.includes('market.sector.semis:7d8b2a82') && out.sentences?.[1]?.evidenceIds?.join() === 'regime-context',
      JSON.stringify({ summary: out.summary, sentences: out.sentences }));
  }
  // v58.65 (live 2026-10-22 23:22Z): a bare label in prose blocked the whole reading as prompt-label-leak.
  const bare = normalizePromptLabels('코스피 종가 변화는 METRIC_EVIDENCE de7c55ec로 확인된다. 흐름은 REGIME_CONTEXT 기준이고 MARKET_DRIVERS 순서다.');
  check('v58.65 (live 2026-10-22) a bare prompt label in prose becomes a citation or disappears, so it no longer blocks the reading',
    bare === '코스피 종가 변화는 [de7c55ec]로 확인된다. 흐름은 [regime-context] 기준이고 순서다.' && !/[A-Z]{4,}_[A-Z]{4,}/.test(bare), bare);
  const { NEWS_FEEDS } = await import('./lib/news-selection.mjs');
  const split = splitMarketSentence('S&P 500은 1.11% 하락했다.\n코스피는 장중 급락했다.\n오늘의 한 문장: "누군가는 이날을 기다렸고, 누군가는 이날을 기점으로 떠날 것이다."');
  const at = (iso) => Date.parse(iso);
  const morning = dailyMarketSentence({ candidate: '오늘의 하락은 기회와 서사의 끝 사이에 놓여 있다.', previous: null, nowMs: at('2026-10-15T00:30:00.000Z') });
  const sameDay = dailyMarketSentence({ candidate: '다른 문장이 와도 같은 날에는 바뀌지 않는다.', previous: morning, nowMs: at('2026-10-15T06:30:00.000Z') });
  const nextDay = dailyMarketSentence({ candidate: '하루가 지나면 새 문장이 그 자리를 잇는다.', previous: morning, nowMs: at('2026-10-15T23:30:00.000Z') });
  const rejected = dailyMarketSentence({ candidate: 'NVDA를 지금 사세요', previous: morning, nowMs: at('2026-10-15T23:30:00.000Z') });
  check('v57.71 the daily sentence is split from the reading, carries no number/ticker/instruction, and changes once per 08:00 KST day',
    split.sentence === '누군가는 이날을 기다렸고, 누군가는 이날을 기점으로 떠날 것이다.' && !/오늘의 한 문장/.test(split.body)
      && validateMarketSentence('AI 서사는 끝과 쉼 사이에 있다.') && !validateMarketSentence('코스피 6% 급락, 기회인가') && !validateMarketSentence('지금 비중을 늘리세요, 바닥입니다')
      && morning?.day === '2026-10-15' && sameDay === morning && nextDay?.day === '2026-10-16' && nextDay.text !== morning.text && rejected === morning
      && marketSentenceDay(at('2026-10-14T22:59:00.000Z')) === '2026-10-14' && marketSentenceDay(at('2026-10-14T23:00:00.000Z')) === '2026-10-15',
    JSON.stringify({ split, morning, sameDay, nextDay, rejected }));
  const yonhap = NEWS_FEEDS.find((feed) => /yna\.co\.kr/.test(feed.url));
  check('v57.71 the Korean wire\'s market feed is read on the refresh cadence as a tier-2 Korean feed',
    yonhap?.country === 'kr' && yonhap.tier === 2 && yonhap.source === '연합뉴스' && NEWS_FEEDS.filter((feed) => /news\.google\.com/.test(feed.url)).length >= 8, JSON.stringify(yonhap));
}
{
  // v60.02 (plan 046, owner 2026-11-12 "Judgement allowed"): the home sentence may assess (매수/매도 as the object or modifier
  // of a state noun); an order to the reader is still rejected. The short orders fail on length alone, so each is also
  // checked inside a longer line, where the instruction rule must catch it.
  const { marketSentenceRejectReason } = await import('./lib/market-analysis-validate.mjs');
  const assessments = ['주식 매수가 부담스러운 구간입니다.', '추격 매수의 비용이 큽니다.', '현금 보유가 우위인 하루였습니다.', '분할 매수하기 좋은 국면으로 읽힙니다.'];
  const orders = ['지금 매수하세요.', '매도할 때입니다.', '지금은 매수.', '비중을 줄이세요.'];
  const passed = Object.fromEntries(assessments.map((text) => [text, marketSentenceRejectReason(text)]));
  const rejected = Object.fromEntries(orders.map((text) => [text, [marketSentenceRejectReason(text), marketSentenceRejectReason(`흔들린 하루 뒤의 판단은 이렇다, ${text}`)]]));
  check('v60.02 the home sentence may judge (매수 부담, 추격 매수의 비용, 현금 우위, 매수하기 좋은 국면) and an order to the reader is still rejected',
    Object.values(passed).every((reason) => reason === null) && Object.values(rejected).every(([alone, inLine]) => alone !== null && inLine === 'instruction'),
    JSON.stringify({ passed, rejected }));
}
{
  // v57.75 (AI pipeline + crash-day audit): a citation id or a refusal counted as attribution; likelihood in words and
  // frequency without n passed; a retained reading was never re-checked; the sentence label leaked when bolded, the
  // sentence named companies in lowercase, promised a policy rescue, and could not change after a crash at 10:00 KST.
  const { validateMarketAnalysisText, retainVerifiedMarketAnalysis } = await import('./fetch-data.mjs');
  const { splitMarketSentence, validateMarketSentence, dailyMarketSentence } = await import('./lib/market-analysis-validate.mjs');
  const snapshot = { quotes: [
    { instrumentId: '^GSPC', evidenceId: 'market.index.spx:c', value: 7718.94, changePct: -1.11, unit: 'index', source: 'Yahoo chart', observedAt: '2026-10-14T20:00:00.000Z', session: 'MARKET_CLOSED' },
    { instrumentId: '^KS11', evidenceId: 'market.index.kospi:c', value: 5635.83, changePct: -6.21, unit: 'index', source: 'Yahoo chart', observedAt: '2026-10-15T00:20:00.000Z', session: 'DELAYED_IN_SESSION' }
  ] };
  const hot = { meta: { generatedAt: '2026-10-15T00:21:00.000Z' }, news: [{ title: 'Nasdaq ends sharply lower as hot inflation data stokes rate-hike bets', source: 'Reuters', link: 'https://example.test/cpi', pubDate: '2026-10-14T21:00:00.000Z', score: 80 }], macro: { cpiDelta: 0.3 } };
  // These are interpretation-class findings — measured as warnings, never blocking; an
  // invented probability and an order in the same reading still block.
  const v = (text) => { const result = validateMarketAnalysisText(text, hot, snapshot); return result.issues.length ? ['blocked', ...result.issues] : result.warnings; };
  const tail = ' 코스피는 09:20 KST 장중 6.21% 급락했다.';
  const idOnly = v('S&P 500은 1.11% 하락했다 [headline:abc123].' + tail);
  const refusal = v('보도만으로는 하락 원인을 단정할 수 없다. S&P 500은 1.11% 하락했다.' + tail);
  const named = v('Reuters 헤드라인에 따르면 뜨거운 물가 지표에 S&P 500은 1.11% 하락했다.' + tail);
  const likely = v('Reuters 헤드라인에 따르면 S&P 500은 1.11% 하락했다. 반등 가능성이 높다.' + tail);
  const frequent = v('Reuters 헤드라인에 따르면 S&P 500은 1.11% 하락했다. 과거엔 대부분 반등했다.' + tail);
  const odds = v('Reuters 헤드라인에 따르면 S&P 500은 1.11% 하락했다. 반등 확률은 70%다.' + tail);
  const order = v('Reuters 헤드라인에 따르면 S&P 500은 1.11% 하락했다. 지금 매수하세요.' + tail);
  check('v60.24 attribution needs a non-refusing attributing sentence and likelihood/frequency claims need a ground or a sample — as warnings that publish; invented odds and orders still block',
    idOnly.includes('causal-attribution-missing') && refusal.includes('causal-attribution-missing') && !named.includes('causal-attribution-missing')
      && likely.includes('likelihood-qualitative') && frequent.includes('frequency-without-sample')
      && ![idOnly, refusal, named, likely, frequent].some((row) => row.includes('blocked'))
      && odds[0] === 'blocked' && odds.includes('probability-claim') && order[0] === 'blocked' && order.includes('trade-instruction'),
    JSON.stringify({ idOnly, refusal, named, likely, frequent, odds, order }));
  const previous = { status: 'verified', semanticStatus: 'verified', semanticIssues: [], summary: 'x', generatedAt: '2026-10-15T00:00:00.000Z' };
  const now = Date.parse('2026-10-15T01:00:00.000Z');
  const source = readProducerSource();
  check('v57.75 a retained reading is re-validated against this run\'s data before it is served again',
    retainVerifiedMarketAnalysis(previous, { nowMs: now, revalidate: () => false }) === null && retainVerifiedMarketAnalysis(previous, { nowMs: now, revalidate: () => true })?.retained
      && /retainVerifiedMarketAnalysis\(previous, \{ reason, nowMs, revalidate: \(summary\) => validator\(summary, data, snapshot/.test(source));
  check('v57.75 the KOSPI intraday cause comes only from post-08:00 headlines, the CPI direction is stated, and stale theme values are dated',
    /장중 원인 헤드라인 미수집/.test(source) && /USD\/KRW 상승 = 원화 약세/.test(source) && /INFLATION_DIRECTION: 미국 CPI/.test(source) && /거시 기준일 \$\{macroAsOf\}보다 오래된 값/.test(source)
      && /String\(r\.observedAt\)\.slice\(0, 10\) === sessionDay/.test(source));
  const bold = splitMarketSentence('본문 줄\n**오늘의 한 문장:** "AI 투자의 회수 시점이 시장의 질문으로 떠올랐다."');
  const nextLine = splitMarketSentence('본문\n오늘의 한 문장 :\nAI 투자의 회수가 시장의 질문이 됐다.');
  const morning = { text: '이전 문장이 아침에 정해졌다는 기록이다.', day: '2026-10-15', generatedAt: '2026-10-14T23:30:00.000Z' };
  const at = Date.parse('2026-10-15T02:00:00.000Z');
  const replaced = dailyMarketSentence({ candidate: 'AI 투자의 회수 시점이 시장의 질문으로 떠올랐다.', previous: morning, nowMs: at, largeMove: true });
  const twice = dailyMarketSentence({ candidate: '두 번째 교체는 같은 날에 일어나지 않는다.', previous: replaced, nowMs: at, largeMove: true });
  check('v57.75 the sentence label is split in any markup, names and certainty are refused, and a large move replaces it once a day',
    bold.sentence === 'AI 투자의 회수 시점이 시장의 질문으로 떠올랐다.' && bold.body === '본문 줄' && nextLine.sentence === 'AI 투자의 회수가 시장의 질문이 됐다.' && nextLine.body === '본문'
      && validateMarketSentence('AI 서사는 끝과 쉼 사이에 있다.') && !validateMarketSentence('엔비디아의 하락은 기회인가, 끝인가?') && !validateMarketSentence('nvda 하락은 기회인가 끝을 알리는 신호인가?')
      && !validateMarketSentence('정책이 바닥을 받쳐 줄 것이라는 믿음이 남아 있다.') && !validateMarketSentence('물가가 둔화되고 있어 부담이 줄어드는 하루였다.', { inflationRising: true })
      && replaced?.replaced === true && replaced.text !== morning.text && twice === replaced,
    JSON.stringify({ bold, nextLine, replaced, twice }));
}
{
  // v57.81 (10/15 crash day, KOSPI -7.57%): the commentary stayed blocked from 05:55Z — causal-attribution-missing,
  // metric-change-mismatch:market.vix ("변동성지수 +10.48%, 미국 주가지수 -1.11%" read -1.11% as VIX's move), labels read
  // from citation brackets ("[7890d4bb]" as S&P 500 7890) — the 05:52Z verified reading was dropped because its
  // time-stamped "코스피 장중 14:31 KST 기준 -8.28%" failed against the next tick, and the fallback printed
  // "SPX=7718.94 index (2026-10-14T20:36:08.000Z)". Fixtures use recorded values and stubbed model text only.
  const { validateMarketAnalysisText, genMarketAnalysis } = await import('./fetch-data.mjs');
  const { buildCompletedCloseBasis, retainVerifiedMarketAnalysis, retainedReadingIssues, plainMarketFallbackSummary, analysisAttributesCause } = await import('./lib/market-analysis-validate.mjs');
  const news = [{ title: 'Nasdaq ends sharply lower as hot inflation data stokes rate-hike bets', source: 'Reuters', link: 'https://example.test/cpi', pubDate: '2026-10-14T21:00:00.000Z', score: 80 }];
  const data = { meta: { generatedAt: '2026-10-15T06:51:27.000Z' }, news, macro: { cpiDelta: 0.3 } };
  const closedSnapshot = { quotes: [
    { instrumentId: '^GSPC', evidenceId: 'market.index.spx:7890d4bb', value: 7718.94, changePct: -1.1083, unit: 'index', source: 'Yahoo chart', observedAt: '2026-10-14T20:36:08.000Z', session: 'MARKET_CLOSED' },
    { instrumentId: '^VIX', evidenceId: 'market.volatility.vix:d94fc971', value: 16.87, changePct: 10.4781, unit: 'index', source: 'Yahoo chart', observedAt: '2026-10-14T20:15:01.000Z', session: 'MARKET_CLOSED' },
    { instrumentId: '^TNX', evidenceId: 'market.rates.us10y:487c3511', value: 5.19, changePct: -0.5167, unit: 'percent', source: 'Yahoo chart', observedAt: '2026-10-14T18:59:54.000Z', session: 'MARKET_CLOSED' },
    { instrumentId: '^KS11', evidenceId: 'market.index.kospi:d71ff855', value: 5554.27, changePct: -7.5646, unit: 'index', source: 'Yahoo chart', observedAt: '2026-10-15T06:31:20.000Z', session: 'MARKET_CLOSED' }
  ] };
  const issues = (text, snapshot = closedSnapshot, options = {}) => validateMarketAnalysisText(text, data, snapshot, options).issues;
  const warnings = (text) => validateMarketAnalysisText(text, data, closedSnapshot).warnings;
  // (a) a large-move day with the cause attributed publishes; a hedge after a comma does not erase the attribution.
  const recorded0652 = '완료 종가에서 코스피 -7.56%, 변동성지수 +10.48%, 미국 주가지수 -1.11%, 미국 10년물 금리 -2.7bp로 변했습니다 [market.index.kospi:d71ff855; market.volatility.vix:d94fc971; market.index.spx:7890d4bb; market.rates.us10y:487c3511]. 헤드라인에 따르면 뜨거운 물가와 인공지능 매도세가 미국 주가 하락의 배경으로 거론됐지만, 이는 가능한 해석 중 하나입니다.';
  const hedged = issues('S&P 500 -1.11%, 코스피 -7.56%로 마감했다. 헤드라인에 따르면 뜨거운 물가가 하락 배경으로 거론됐지만, 확정 원인은 확인되지 않았다.');
  const intradayNews = issues('S&P 500 -1.11%, 코스피 -7.56%로 마감했다. 08:00 이후 장중 속보(잠정)는 반도체 대형주 급락을 전했다.');
  const refusalText = 'S&P 500 -1.11%, 코스피 -7.56%로 마감했다. 보도만으로는 하락 원인을 단정할 수 없다.';
  const bareRefusal = issues(refusalText);
  const brackets = issues('코스피 -7.57%로 급락했고 [da45da46], S&P 500 -1.11%로 하락했으며 [7890d4bb], 미 10년물 금리 -2.7bp로 내렸습니다 [487c3511]. 헤드라인에 따르면 뜨거운 물가가 배경으로 거론됐다.');
  const listed = issues('S&P 500 -1.11%, 공포·탐욕 지수 32점, VIX +10.48%, 미 10년물 금리 -2.7bp, 코스피 -7.56%였다. 헤드라인에 따르면 뜨거운 물가가 배경으로 거론됐다.');
  const wrongVix = issues('VIX +12.5%, 코스피 -7.56%로 마감했다. 헤드라인에 따르면 뜨거운 물가가 배경으로 거론됐다.');
  check('v60.24 a large-move day with the cause attributed publishes: hedge after a comma, post-08:00 속보, list items and citation brackets do not block; a bare refusal is warned (not blocked) and a wrong VIX move still blocks',
    !issues(recorded0652).length && !hedged.length && !intradayNews.length && !brackets.length && !listed.length
      && !bareRefusal.includes('causal-attribution-missing') && warnings(refusalText).includes('causal-attribution-missing') && wrongVix.includes('metric-change-mismatch:market.vix')
      && analysisAttributesCause('Reuters 헤드라인에 따르면 물가가 배경이다.') && !analysisAttributesCause('[headline:x] 원인으로 단정할 수 없다.'),
    JSON.stringify({ recorded0652: issues(recorded0652), hedged, intradayNews, bareRefusal, brackets, listed, wrongVix }));
  // (b) VIX change on the same basis the model was given. At 07:52Z the VIX row was AFTER_HOURS (17.52, +3.85%); the
  // prompt keeps it out and REGIME_CONTEXT carries the 10/14 close (16.87, +10.48%). history.json's 10/15 row repeats the
  // 10/14 US closes (cycleEnd 10/14), so the basis is one value per market session date, not the last two rows.
  const afterHours = { quotes: closedSnapshot.quotes.map((row) => row.instrumentId === '^VIX' ? { ...row, evidenceId: 'market.volatility.vix:1bc1545e', value: 17.52, changePct: 3.853, observedAt: '2026-10-15T07:36:31.000Z', session: 'AFTER_HOURS' } : row) };
  const meta = (observedAt) => ({ vix: { observedAt }, spx: { observedAt } });
  const history = [
    { date: '2026-10-13', vix: 15.27, spx: 7805.45, fieldMeta: meta('2026-10-13T20:15:01.000Z') },
    { date: '2026-10-14', vix: 16.87, spx: 7718.94, fieldMeta: meta('2026-10-14T20:15:01.000Z') },
    { date: '2026-10-15', cycleEnd: '2026-10-14T23:00:00.000Z', vix: 16.87, spx: 7718.94, fieldMeta: meta('2026-10-14T13:30:00.000Z') }
  ];
  const vixText = 'VIX는 10/14 종가 16.87로 +10.48% 올랐고, 코스피 -7.56%로 마감했다. 헤드라인에 따르면 뜨거운 물가가 배경으로 거론됐다.';
  const basis = buildCompletedCloseBasis(validateMarketAnalysisText('', data, afterHours).metricEvidence, history).get('market.volatility.vix:1bc1545e');
  const sameBasis = issues(vixText, afterHours, { history });
  const noHistory = issues(vixText, afterHours);
  const intradayAsClose = issues('VIX는 17.52로 마감했고 코스피 -7.56%였다. 헤드라인에 따르면 뜨거운 물가가 배경으로 거론됐다.', afterHours, { history });
  const prompts = [];
  const stub = (answers) => async (prompt) => { prompts.push(prompt); return { text: answers.shift() ?? null }; };
  const warn = console.warn; console.warn = () => {};
  let promptRun;
  // The producer reads the published history (KOSPI 10/15 vs S&P 500 10/14), so the comparing sentence names both
  // sessions; the undated 06:52 wording is checked against a two-session history below.
  const dated0652 = recorded0652.replace('완료 종가에서 코스피 -7.56%', '완료 종가에서 코스피(10/15) -7.56%').replace('미국 주가지수 -1.11%', '미국 주가지수(10/14) -1.11%')
    // The run reads no published file (published: () => null), so no flow leads; the reply carries that verdict (noLeadIssues).
    .replace('완료 종가에서 코스피(10/15) -7.56%', '완료 종가에서 코스피(10/15) -7.56%(중심 흐름은 아직 정하기 이릅니다)');
  // The producer is handed the history as it stood at 06:52 (rows through 10/15, whose US fields repeat the 10/14
  // closes) — reading today's published file broke this dated check once a 10/16 row with that day's KOSPI close landed.
  const published = readHistoryRows(JSON.parse(readFileSync(new URL('../public-data/history.json', import.meta.url), 'utf8')));
  // The US semiconductor line is SOXX; sessions without a soxx column read the dated Yahoo closes the crash replay uses.
  const soxxFixture = JSON.parse(readFileSync(new URL('../architecture/fixtures/soxx-daily-closes.json', import.meta.url), 'utf8')).closes;
  for (const row of published) {
    const meta = row.fieldMeta?.spx, session = meta?.sessionDate || row.date;
    if (!Number.isFinite(row.soxx) && meta && Number.isFinite(row.spx) && Number.isFinite(soxxFixture[session])) { row.soxx = soxxFixture[session]; row.fieldMeta = { ...row.fieldMeta, soxx: { ...meta } }; }
  }
  const r14 = published.find((row) => row.date === '2026-10-14'), r15 = published.find((row) => row.date === '2026-10-15');
  const at0652 = r14 && r15 ? [...published.filter((row) => row.date < '2026-10-15'), { ...r14, date: '2026-10-15', cycleEnd: '2026-10-14T23:00:00.000Z', kospi: r15.kospi, kosdaq: r15.kosdaq, fieldMeta: { ...(r14.fieldMeta || {}), kospi: r15.fieldMeta?.kospi, kosdaq: r15.fieldMeta?.kosdaq } }] : null;
  try { promptRun = await genMarketAnalysis(data, closedSnapshot, { request: stub([dated0652]), nowMs: Date.parse('2026-10-15T06:52:00.000Z'), history: at0652, published: () => null, recordRejections: null }); } finally { console.warn = warn; }
  check('v57.81 VIX change is judged on the basis the prompt gave: the prompt\'s closed-row change is the validator\'s, and an in-session row also accepts its last completed close (duplicate history session ignored)',
    Math.abs((basis?.changePct ?? 0) - 10.478) < 0.01 && basis?.value === 16.87 && !sameBasis.length
      && noHistory.some((issue) => /market\.vix/.test(issue)) && intradayAsClose.includes('session-wording-mismatch:market.vix')
      && /market\.volatility\.vix:d94fc971 VIX=16\.87 index change=\+10\.48% vs previous close/.test(prompts[0] || '') && promptRun?.status === 'verified'
      && /LARGE_MOVE \(S&P 500 1% 이상 또는 코스피 3% 이상\)/.test(prompts[0] || ''),
    JSON.stringify({ basis, sameBasis, noHistory, intradayAsClose, status: promptRun?.status, reason: promptRun?.reason }));
  {
    // The completed crash close travels as a dated line, and a reading that speaks only of the next
    // session's rebound is blocked; the news bundle's Korean slots open with the index's own move headline.
    const { priorSessionMoveIssues } = await import('./lib/market-analysis-validate.mjs');
    const { krIndexStoryFirst, scoreServerNewsItem } = await import('./lib/news-selection.mjs');
    const ctx = prompts[0] || '';
    const crashTitle = '코스피 7% 폭락…사이드카 발동';
    const ranked = krIndexStoryFirst([{ title: '증시 폭락에 원·달러 환율 급등' }, { title: crashTitle }]);
    check('v57.87 a large completed close reaches the prompt dated and must be named; the KOSPI move headline takes the first Korean slot',
      // The moves are listed by size against each one's own volatility (scripts/lib/market-analysis-moves.mjs) — the
      // KOSPI crash close leads and SOXX's 5-session move follows on the same line; the reading opens with the lead.
      /직전 완료 세션의 큰 움직임: 코스피 10\/15 종가 -7\.5\d%[^\n]* · 반도체\(SOXX\) 10\/14 종가/.test(ctx) && !priorSessionMoveIssues(dated0652, { context: ctx }).length
        && priorSessionMoveIssues('코스피 장중 13:05 KST 기준 +3.2% 반등', { context: ctx }).includes('prior-session-move-omitted')
        && ranked[0].title === crashTitle && /ko-index-move\+14/.test(scoreServerNewsItem({ title: crashTitle, source: '연합뉴스', ts: Date.parse('2026-10-15T06:00:00.000Z'), scoringNowMs: Date.parse('2026-10-15T06:30:00.000Z') }).selectionReason),
      JSON.stringify({ line: ctx.match(/직전 완료 세션[^\n]*/)?.[0] || null, ranked: ranked.map((row) => row.title) }));
    {
      const { sessionMoveIssues } = await import('./lib/market-analysis-validate.mjs');
      const sessionCtx = '시장 이야기 최근 세션: 11/24 반도체(SOX) -7.9%, 나스닥 100 -2.0%, S&P 500 -0.5%, 동일가중 +0.5%. 하락이 주도주에 몰린 날입니다.';
      const read = (text) => sessionMoveIssues(text, { context: sessionCtx }).join(',');
      const got = {
        fiveDayAsOneDay: read('나스닥100은 11/24 -2.0%로 동일가중 -0.8%보다 더 내렸고 쏠림 되돌림 상태입니다.'),
        right: read('나스닥100은 11/24 -2.0%로 동일가중 +0.5%와 반대로 움직였습니다.'),
        ownWindow: read('11/24까지 5거래일 동일가중 -0.8%, 나스닥 100은 하루 -2.0%였습니다.'),
        fund: read('금 11/24 종가 -2.45%, 반도체(SOXX) 11/24 종가 -8.27%였습니다.'),
        sinceHigh: read('11/24 기준 반도체는 고점 대비 -39.6%, S&P 500 -7.9%입니다.'),
        tagged: read('11/24 반도체(SOX)는 -5.1% 내렸습니다.'),
        noLine: sessionMoveIssues('11/24 S&P 500은 -1.9% 내렸습니다.', { context: '' }).join(',')
      };
      check('v60.55 an index move printed under the latest session date is that session\'s own move; a figure under its own window or another instrument is not read',
        got.fiveDayAsOneDay === 'session-move-mismatch' && !got.right && !got.ownWindow && !got.fund && !got.sinceHigh && !got.noLine && got.tagged === 'session-move-mismatch', JSON.stringify(got));
    }
    // v57.87 (market-screen re-check): a WTI close carries its own dated line; a reading that names a lead flow while the
    // screen says none qualifies is blocked; one won-dollar headline per Korean slot topic; a quote page is not an article.
    const { noLeadIssues } = await import('./lib/market-analysis-validate.mjs');
    const { priorSessionMoveLines } = await import('./fetch-data.mjs');
    const { krSlotTopic } = await import('./lib/news-selection.mjs');
    const oilHistory = [['2026-10-08', 88], ['2026-10-09', 89], ['2026-10-12', 90], ['2026-10-13', 92], ['2026-10-14', 95.1], ['2026-10-15', 97.97]].map(([date, wti]) => ({ date, wti }));
    const noLeadCtx = '세 흐름 모두 … 지금은 어느 흐름이라고 보기 이릅니다.';
    check('v57.87 WTI large close is a dated line; a lead-flow claim against a no-lead screen is blocked; Korean slot topics and quote pages',
      /WTI 10\/15 종가 \+3\.0\d%/.test(priorSessionMoveLines(oilHistory))
        && noLeadIssues('가장 가까운 흐름은 「소수 종목 주도」이고 관망이 유리합니다.', { context: noLeadCtx }).includes('no-lead-overstated')
        && !noLeadIssues('아직 중심 흐름을 정하기 이르고, 「소수 종목 주도」도 핵심 조건 미충족입니다.', { context: noLeadCtx }).length
        && !noLeadIssues('「고른 상승」에 가깝습니다.', { context: '중심 흐름: 고른 상승' }).length
        // phrase-level — "이르면 다음 주 …" is not the verdict
        && noLeadIssues('이르면 다음 주 「소수 종목 주도」 흐름이 유리합니다.', { context: noLeadCtx }).includes('no-lead-overstated')
        && krSlotTopic('환율 1,353원 치솟으며') === 'fx' && krSlotTopic(crashTitle) === 'index-move' && krSlotTopic('Samsung wonders') === null
        && scoreServerNewsItem({ title: 'UAL Stock Quote Price and Forecast | CNN', source: 'CNN', ts: Date.parse('2026-10-15T06:00:00.000Z'), scoringNowMs: Date.parse('2026-10-15T06:30:00.000Z') }).selectionReason === 'not-article-filter',
      priorSessionMoveLines(oilHistory));
    const { marketDriversContext, upcomingPoliticalLine } = await import('./producer/market-narrative.mjs');
    {
      const { sessionScheduleLine } = await import('./producer/market-narrative.mjs');
      const thanksgiving = marketDriversContext({ history: oilHistory, eventsLine: sessionScheduleLine(Date.parse('2026-11-26T01:00:00Z')) });
      check('v60.58 an exchange closure and an early close in the next days reach the reading\'s confirm/deny row; an ordinary week adds nothing',
        /- NEXT_CHECK \(확인·반증\):[^\n]*거래소 일정: 미국 11\/26 휴장\(추수감사절\)·11\/27 조기 마감\(현지 13:00\)/.test(thanksgiving) && sessionScheduleLine(Date.parse('2026-11-10T01:00:00Z')) === '', thanksgiving.match(/- NEXT_CHECK[^\n]*/)?.[0] || '');
    }
    // v60.85: the 11/3 midterm left the registry after its expiry. The confirm/deny row is checked on its own line, and the
    // producer's line against whatever rows the registry holds (named 2 days before, gone a week after the last).
    const electionWeek = marketDriversContext({ history: oilHistory, eventsLine: '정치 일정: 11/4 KST 미국 중간선거' });
    const { POLITICAL_EVENTS: politicalRows } = await import('../src/domain/briefing/schedule.js');
    const politicalAt = politicalRows.map((event) => Date.parse(event.atKst)).filter(Number.isFinite).sort((a, b) => a - b);
    const firstPolitical = politicalRows.find((event) => Date.parse(event.atKst) === politicalAt[0]);
    check('v58.74 an election inside the next week reaches the confirm/deny row; none after it',
      /- NEXT_CHECK \(확인·반증\):[^\n]*정치 일정: 11\/4 KST 미국 중간선거/.test(electionWeek)
      && (!firstPolitical || upcomingPoliticalLine(politicalAt[0] - 2 * 86400000).includes(` KST ${firstPolitical.label}`))
      && upcomingPoliticalLine((politicalAt.at(-1) || 0) + 8 * 86400000) === '', electionWeek.match(/- NEXT_CHECK[^\n]*/)?.[0] || '');
    const idle = marketDriversContext({ history: oilHistory });
    check('v58.72 with no market in session the drivers block does not claim the completed session had no intraday move',
      !/장중 큰 움직임 없음/.test(idle) && /장중 큰 움직임이 없었다"고 쓰지 말 것/.test(idle), idle.match(/- LIVE_MOVE[^\n]*/)?.[0] || idle.slice(0, 300));
  }
  // (c) the last verified reading is kept, labelled with its time, while later attempts are blocked — also across a run
  // whose own fallback carried it — and dropped once the market has moved past a large move since it was written.
  const verifiedAt = '2026-10-15T05:52:08.516Z';
  const reading = 'S&P 500 -1.11%, VIX +10.48%, 미 10년물 금리 -2.7bp로 확정 종가가 바뀌었습니다. 헤드라인에 따르면 뜨거운 물가가 하락 배경이라는 해석이 가능합니다. 코스피 장중 14:31 KST 기준 -8.28%입니다.';
  const inSession = (value, changePct, id) => ({ quotes: closedSnapshot.quotes.map((row) => row.instrumentId === '^KS11' ? { ...row, evidenceId: `market.index.kospi:${id}`, value, changePct, observedAt: '2026-10-15T05:35:00.000Z', session: 'DELAYED_IN_SESSION' } : row) });
  const at0552 = inSession(5511.51, -8.2762, '3337d0b0');
  const at0555 = inSession(5498.42, -8.494, '4a08d20e');
  const crashed = inSession(5100, -15.12, 'crash');
  const previous = { status: 'verified', semanticStatus: 'verified', semanticIssues: [], generatedAt: verifiedAt, full: reading, summary: reading, oneLine: 'x', metricEvidence: validateMarketAnalysisText('', data, at0552).metricEvidence };
  const bad = 'S&P 500 -1.11%로 마감했다. 코스피 -7.56%였다.';
  const now = Date.parse('2026-10-15T05:55:30.000Z');
  console.warn = () => {};
  let kept; let fallback; let carried; let dropped;
  try {
    kept = await genMarketAnalysis(data, at0555, { previous, request: stub([bad, bad]), nowMs: now, history: [], recordRejections: null });
    fallback = await genMarketAnalysis(data, at0555, { previous: null, request: stub([bad, bad]), nowMs: now, history: [], recordRejections: null });
    const blockedWithReading = { ...fallback, lastVerified: { ...previous } };
    carried = await genMarketAnalysis(data, at0555, { previous: blockedWithReading, request: stub([bad, bad]), nowMs: Date.parse('2026-10-15T07:52:00.000Z'), history: [], recordRejections: null });
    dropped = await genMarketAnalysis(data, crashed, { previous, request: stub([bad, bad]), nowMs: now, history: [], recordRejections: null });
  } finally { console.warn = warn; }
  const exact = validateMarketAnalysisText(reading, data, at0555);
  // The blocked attempt's reason is its wrong KOSPI change (a fact); the missing cause is a warning since then.
  check('v60.24 a verified reading is kept (labelled with its time) while later attempts are blocked on a fact, survives one blocked run, and is dropped after a large move',
    kept?.status === 'verified' && kept.retained?.from === verifiedAt && /metric-(?:value|change)-mismatch/.test(kept.retained?.reason || '') && !/causal-attribution/.test(kept.retained?.reason || '')
      && exact.issues.includes('metric-change-mismatch:market.kospi') && !retainedReadingIssues(previous, exact).length
      && fallback?.status === 'blocked' && !fallback.lastVerified
      && carried?.status === 'verified' && carried.retained?.from === verifiedAt && !carried.lastVerified
      && dropped?.status === 'blocked' && dropped.lastVerified?.generatedAt === verifiedAt
      && retainVerifiedMarketAnalysis({ status: 'blocked', lastVerified: { ...previous, generatedAt: '2026-10-14T12:00:00.000Z' } }, { nowMs: now }) === null,
    JSON.stringify({ kept: kept?.retained, fallback: fallback?.status, carried: carried?.retained, dropped: dropped?.status, exact: exact.issues }));
  // (d) the fallback reads as plain Korean with session dates, never a code label or an ISO timestamp.
  const plain = plainMarketFallbackSummary(validateMarketAnalysisText('', data, at0555).metricEvidence);
  check('v57.81 the blocked fallback names values in Korean with "10/14 종가" / "HH:MM 장중", never "SPX=" or an ISO timestamp',
    /S&P 500 7,718\.94\(10\/14 종가\)/.test(plain) && /코스피 5,498\.42\(10\/15 14:35 장중\)/.test(plain) && /미국 10년물 금리 5\.19%\(10\/14 종가\)/.test(plain)
      && !/\d{4}-\d{2}-\d{2}T|[A-Z]{2,}=|index\b/.test(plain) && fallback?.summary === plain && !/\d{4}-\d{2}-\d{2}T|SPX=/.test(fallback?.oneLine || ''),
    plain);
}
{
  // post-08:00 articles go to a separate provisional slot (tier 1-2, curation filters, one per event, max 6,
  // Korean items first); the completed 08:00 bundle is unchanged.
  const { selectNewsIntraday, NEWS_INTRADAY_MAX } = await import('./fetch-data.mjs');
  const end = Date.parse('2026-10-12T23:00:00.000Z');
  const now = Date.parse('2026-10-13T09:00:00.000Z');
  const h = (x) => end + x * 3600000;
  const row = (title, source, ts, extra = {}) => ({ title: `${title} - ${source}`, link: `https://news.example/${encodeURIComponent(title)}`, source, _sourceRaw: source, ts, topic: 'kr', country: 'kr', feedTier: 2, ...extra });
  const picked = selectNewsIntraday([
    row('코스피 5% 급락…외국인 반도체 매도 확대', '연합뉴스', h(5)),
    row('코스피 5% 급락, 외국인 반도체 매도 확대', '연합뉴스', h(5.1)),
    row('삼성전자 하락 반도체주 동반 약세 SK하이닉스', '연합뉴스', h(6)),
    row('코스닥 급락 원달러 환율 1,340원대', '포커스온경제', h(4)),
    row('Stocks to buy now: the next Nvidia', 'Reuters', h(3), { topic: 'semi', country: 'us' }),
    row('Old bundle story on oil prices', 'Reuters', h(-1), { topic: 'geo', country: 'global' }),
    row('Gold hits record as investors seek safety', 'Financial Times', h(1), { topic: 'fxbond', country: 'global' }),
    row('Oil jumps as tanker hit near Hormuz', 'Reuters', h(2), { topic: 'geo', country: 'global' }),
    row('Treasury yields climb as dollar strengthens', 'Bloomberg', h(6), { topic: 'fxbond', country: 'global' }),
    row('Fed officials signal patience on rate cuts', 'CNBC', h(7), { topic: 'macro', country: 'us' }),
    row('Nvidia shares fall as chip stocks slide', 'CNBC', h(8), { topic: 'semi', country: 'us' }),
    row('Wall Street futures slip; S&P 500 eyes CPI', 'CNBC', h(8.5), { topic: 'macro', country: 'us' }),
    row('Copper falls on China demand worries', 'Bloomberg', h(9), { topic: 'fxbond', country: 'global' })
  ], { cycleEndMs: end, nowMs: now, max: 6, canonical: [{ title: 'Gold hits record as investors seek safety', link: 'x', source: 'FT' }] });
  const titles = picked.map((item) => item.title);
  check('P1720 intraday slot: after the cut, tier 1-2, filters, one per event (bundle included), <=2 per publisher, Korean first, max 6',
    NEWS_INTRADAY_MAX === 30 && picked.length === 6 && picked.filter((item) => item.market === 'kr').length === 2
      && picked.every((item) => item.tier <= 2 && Date.parse(item.publishedAt) >= end && item.provisional === true && item.source && item.topic && item.market)
      && !titles.some((t) => /next Nvidia|Old bundle|Gold hits|1,340원대/.test(t)) && titles.filter((t) => /코스피 5% 급락/.test(t)).length === 1
      && picked.filter((item) => item.source === 'CNBC').length <= 2
      && selectNewsIntraday([], { cycleEndMs: end, nowMs: now }).length === 0,
    JSON.stringify(titles));
  const source = readProducerSource();
  check('P1720 the slot is published beside the canonical bundle and the bundle window is unchanged',
    /newsIntraday,\n\s*\};/.test(source) && /newsIntradayCount: newsIntraday\.length/.test(source)
      && /if \(!isFinite\(t\) \|\| t < cycle\.startMs \|\| t >= cycle\.endMs\) continue;/.test(source)
      && /Object\.defineProperty\(out, 'intraday', \{ value: selectNewsIntraday\(/.test(source));
}
{
  // Yahoo's daily FX bars dropped Mon 10/12 and left 10/13 null, so the FX previous close reached back to 10/9 and
  // the won froze at 1,342.99 for two days. The FX previous close is the hourly close at the 23:00Z (KST 08:00) cut.
  const { fxCloseAtCut, boundPreviousCloseToCut, HIST_FIELD_PLAUSIBILITY } = await import('./fetch-data.mjs');
  const fri20 = Date.parse('2026-10-09T20:00:00Z') / 1000;
  const mon22 = Date.parse('2026-10-12T22:00:00Z') / 1000;
  const tue = fxCloseAtCut([fri20, fri20 + 3600, mon22, mon22 + 3600], [1340.02, null, 1334.2, 1334.63], Date.parse('2026-10-13T08:28:00Z'));
  const mon = fxCloseAtCut([fri20, fri20 + 3600, mon22], [1340.02, null, 1334.2], Date.parse('2026-10-12T08:00:00Z'));
  const none = fxCloseAtCut([fri20], [null], Date.parse('2026-10-12T08:00:00Z'));
  const bySym = { 'KRW=X': tue?.close };
  const bySymQuote = { 'KRW=X': { observationRelation: 'previous-completed-close', observedAt: tue?.observedAt, previousBarOpenedAt: tue?.previousBoundary } };
  const bound = boundPreviousCloseToCut({ bySym, bySymQuote, cycleEnd: '2026-10-12T23:00:00.000Z' });
  const source = readProducerSource();
  check('P1721 FX previous close is the hourly close at the KST 08:00 cut (Monday close on Tuesday, Friday close on Monday) and stays within the row cut',
    tue?.close === 1334.2 && tue?.observedAt === '2026-10-12T23:00:00.000Z' && mon?.close === 1340.02 && mon?.observedAt === '2026-10-09T21:00:00.000Z'
      && none === null && !bound.adjusted.length && !bound.dropped.length && bySym['KRW=X'] === 1334.2
      && /_pctSource = 'fx-hourly-cut-close'/.test(source),
    JSON.stringify({ tue, mon, none, bound }));
  check('P1721 Brent futures (BZ=F) get the same completed-close history column as WTI (CL=F)',
    /'BZ=F': 'brent'/.test(source) && /'wti','brent','gold'/.test(source) && Array.isArray(HIST_FIELD_PLAUSIBILITY.brent));
  // v60.85 the browser kept Yahoo's FX previous close (KRW=X 12/1: −0.4% live, +0.1% snapshot). The browser applies the
  // shared copy (src/domain/market/session/fx-session-cut.js); until the producer imports it, the two answer alike.
  const shared = await import('../src/domain/market/session/fx-session-cut.js');
  const stamps = [fri20, fri20 + 3600, mon22, mon22 + 3600], closes = [1340.02, null, 1334.2, 1334.63];
  const clocks = Array.from({ length: 7 * 48 }, (_, i) => Date.parse('2026-10-09T00:00:00Z') + i * 1800000);
  const apart = clocks.filter((ms) => JSON.stringify(shared.fxCloseAtCut(stamps, closes, ms)) !== JSON.stringify(fxCloseAtCut(stamps, closes, ms)));
  const fields = shared.fxCutFields(1336.2, tue);
  check('v60.85 the browser FX previous close is the producer\'s 23:00Z cut close at every half hour of a week',
    !apart.length && fields?.regularMarketPreviousClose === 1334.2 && Math.abs(fields.regularMarketChangePercent - (1336.2 / 1334.2 - 1) * 100) < 1e-9 && fields.previousCloseSessionDate === '2026-10-12',
    JSON.stringify({ apart: apart.slice(0, 3).map((ms) => new Date(ms).toISOString()), fields }));
}
{
  // A bare 기관 ("영국 기관: 호르무즈 … 선박 피격") is not the Korean institutional-investor flow.
  const { KR_INSTITUTIONAL_FLOW } = await import('./lib/telegram-tickers.mjs');
  const digestSource = read('scripts/fetch-telegram-digest.mjs');
  check('P1722 telegram 한국장/수급 tags need 기관 as an investor group, not any agency',
    !KR_INSTITUTIONAL_FLOW.test('영국 기관: 호르무즈 해협 및 인근 해역에서 선박 6척 하루 동안 잇따라 피격') && KR_INSTITUTIONAL_FLOW.test('외국인과 기관이 동반 매도')
      && KR_INSTITUTIONAL_FLOW.test('기관이 3,000억 순매도') && !/외국인\|기관\|코스피/.test(digestSource) && !/수급\|외국인\|기관\|순매수/.test(digestSource)
      // A bare 국장 (an agency director) no longer tags 한국장
      && !/\|국장\|/.test(digestSource));
}
{
  // A FRED series added after the previous artifact (fedTargetLower/Upper) must still get an
  // explicit freshness marker; the semantics gate rejects `_source_*` without `_freshness_*`.
  let ok = false;
  let detail = '';
  try {
    const { mergeMacroLastKnownGood } = await import('./fetch-data.mjs');
    const merged = mergeMacroLastKnownGood({ _source: 'fred', fedTargetUpper: 4, _source_fedTargetUpper: 'fred-official-primary', cpi: 3.1 },
      { cpi: 3.0, _freshness_cpi: 'observed', unemployment: 4.1, _source_unemployment: 'fred-official-primary' });
    ok = merged._freshness_fedTargetUpper === 'observed' && merged._freshness_cpi === 'observed'
      && merged._source_unemployment === 'last-known-good' && merged._freshness_unemployment === 'stale-reference';
    detail = JSON.stringify({ fedTargetUpper: merged._freshness_fedTargetUpper, cpi: merged._freshness_cpi, unemployment: merged._freshness_unemployment });
  } catch (error) { detail = error.message; }
  check('P1385 newly added macro series publish an observed freshness marker', ok, detail);
}
{
  // The headline-only rights boundary stays (no article body is retained), but
  // its absence no longer withholds the narrative — causal prose is attributed and warned,
  // not blocked. Both halves are asserted so neither can drift silently.
  const fetchDataSource = readProducerSource();
  check('news producer retains no article body and publishes a headline-attributed narrative policy',
    /MARKET_ANALYSIS_NEWS_CONTENT_POLICY/.test(fetchDataSource)
      && /causalNarrative:\s*'headline-attributed-with-disclosure'/.test(fetchDataSource)
      && /excerptRetention:\s*'not-permitted-source-rights'/.test(fetchDataSource)
      && /newsContentPolicy:\s*MARKET_ANALYSIS_NEWS_CONTENT_POLICY/.test(fetchDataSource)
      && /contentDepth:\s*'headline-only'/.test(fetchDataSource)
      && !/contentDepth:\s*'(?:excerpt|article|full)'/.test(fetchDataSource));
  check('v60.24 causal evidence that the policy makes impossible, a missing attribution even on a large move, and missing reversal reasons are warnings, never a block',
    /warnings\.push\('causal-attribution-missing'\)/.test(fetchDataSource)
      && /warnings\.push\('causal-evidence-missing'\)/.test(fetchDataSource)
      && !/issues\.push\('causal-(?:evidence|attribution)-missing'\)/.test(fetchDataSource)
      && /warnings\.push\(\.\.\.reversalDriverIssues\(/.test(fetchDataSource) && !/issues\.push\(\.\.\.reversalDriverIssues\(/.test(fetchDataSource)
      && /export function buildMarketAnalysisHeadlineContext/.test(fetchDataSource)
      && /HEADLINE_CONTEXT/.test(fetchDataSource)
      && /헤드라인에 따르면/.test(fetchDataSource));
}
{
  let ok = false;
  let detail = '';
  try {
    const { normalizeSecCompanyFacts } = await import('./fetch-sec-fundamentals.mjs');
    const facts = {
      cik: 1,
      entityName: 'Fixture Corp',
      facts: {
        'us-gaap': {
          RevenueFromContractWithCustomerExcludingAssessedTax: { units: { USD: [
            { start:'2024-01-01', end:'2024-12-31', filed:'2025-02-01', form:'10-K', fp:'FY', val:800, accn:'a' },
            { start:'2025-01-01', end:'2025-12-31', filed:'2026-02-01', form:'10-K', fp:'FY', val:1000, accn:'b' }
          ] } },
          NetIncomeLoss: { units: { USD: [
            { start:'2024-01-01', end:'2024-12-31', filed:'2025-02-01', form:'10-K', fp:'FY', val:80, accn:'a' },
            { start:'2025-01-01', end:'2025-12-31', filed:'2026-02-01', form:'10-K', fp:'FY', val:100, accn:'b' }
          ] } },
          StockholdersEquity: { units: { USD: [
            { end:'2025-12-31', filed:'2026-02-01', form:'10-K', fp:'FY', val:500, accn:'b' }
          ] } }
        },
        dei: { EntityCommonStockSharesOutstanding: { units: { shares: [
          { end:'2025-12-31', filed:'2026-02-01', form:'10-K', fp:'FY', val:10, accn:'b' }
        ] } } }
      }
    };
    const submissions = { filings: { recent: {
      accessionNumber: ['a', 'b'],
      acceptanceDateTime: ['2025-02-01T18:00:00.000Z', '2026-02-01T18:00:00.000Z']
    } } };
    const row = normalizeSecCompanyFacts('FIX', facts, 100, submissions);
    ok = row && row.pe === 10 && row.pb === 2 && row.roe === 20 && row.margin === 10 && row.revGrowth === 25 &&
      row.model === 'sec-fy-normalized-v2' && row.acceptedAt === '2026-02-01T18:00:00.000Z' &&
      row.pit?.schemaVersion === 'sec-pit-facts.v1' && row.pit.observationCount >= 6 && row.pit.acceptedTimeCount >= 4;
    detail = JSON.stringify(row);
  } catch (error) { detail = error.message; }
  check('SEC companyfacts normalizer preserves annual period and computes bounded comparable ratios', ok, detail.slice(0, 500));
}
{
  // A bank that reports only RevenuesNetOfInterestExpense was terminal (no revenue); a filer that
  // reports both keeps its standard revenue concept for the same period (lowest-priority fallback).
  let ok = false;
  let detail = '';
  try {
    const { normalizeSecCompanyFacts } = await import('./fetch-sec-fundamentals.mjs');
    const period = (val, accn, start, end, filed) => ({ start, end, filed, form: '10-K', fp: 'FY', val, accn });
    const common = {
      NetIncomeLoss: { units: { USD: [period(20, 'a', '2024-01-01', '2024-12-31', '2025-02-20'), period(25, 'b', '2025-01-01', '2025-12-31', '2026-02-20')] } },
      StockholdersEquity: { units: { USD: [{ end: '2025-12-31', filed: '2026-02-20', form: '10-K', fp: 'FY', val: 200, accn: 'b' }] } }
    };
    const shares = { dei: { EntityCommonStockSharesOutstanding: { units: { shares: [{ end: '2025-12-31', filed: '2026-02-20', form: '10-K', fp: 'FY', val: 10, accn: 'b' }] } } } };
    const bankRevenue = { RevenuesNetOfInterestExpense: { units: { USD: [period(80, 'a', '2024-01-01', '2024-12-31', '2025-02-20'), period(100, 'b', '2025-01-01', '2025-12-31', '2026-02-20')] } } };
    const submissions = { filings: { recent: { accessionNumber: ['a', 'b'], acceptanceDateTime: ['2025-02-20T18:00:00.000Z', '2026-02-20T18:00:00.000Z'] } } };
    const bank = normalizeSecCompanyFacts('BNK', { cik: 3, entityName: 'Bank Corp', facts: { 'us-gaap': { ...bankRevenue, ...common }, ...shares } }, 50, submissions);
    const both = normalizeSecCompanyFacts('BTH', { cik: 4, entityName: 'Both Corp', facts: { 'us-gaap': {
      Revenues: { units: { USD: [period(400, 'a', '2024-01-01', '2024-12-31', '2025-02-20'), period(500, 'b', '2025-01-01', '2025-12-31', '2026-02-20')] } },
      ...bankRevenue, ...common }, ...shares } }, 50, submissions);
    // Terminal concept-coverage rows are rechecked once when the concept set version changes — by behaviour: an
    // older-set record is due, the record the recheck writes is not, and a terminal row of another reason stays skipped.
    const { secConceptSetChanged, secNoAnnualFailure, isSecTargetDue, SEC_CONCEPT_SET_REASON_CODES } = await import('./fetch-sec-fundamentals.mjs');
    const nowMs = Date.parse('2026-11-11T00:00:00Z');
    const terminalRow = (priorFailure) => ({ symbol: 'OLD', fetchedAt: null, priorFailure, conceptSetChanged: secConceptSetChanged(priorFailure), lastFailureAt: '2026-11-10T23:00:00Z' });
    const olderSet = { symbol: 'OLD', status: 'TERMINAL_UNSUPPORTED', reasonCode: SEC_CONCEPT_SET_REASON_CODES[0], conceptSetVersion: 'sec-annual-concepts.v0' };
    const rechecked = secNoAnnualFailure('OLD', { issuerTaxonomy: 'US-GAAP', filingForms: ['10-K'] }, '2026-11-11T00:00:00.000Z');
    const otherReason = { ...olderSet, reasonCode: 'not-a-concept-set-reason' };
    const recheckOnce = isSecTargetDue(terminalRow(olderSet), { now: nowMs }) === true
      && SEC_CONCEPT_SET_REASON_CODES.includes(rechecked.reasonCode) && isSecTargetDue(terminalRow(rechecked), { now: nowMs }) === false
      && isSecTargetDue(terminalRow(otherReason), { now: nowMs }) === false;
    check('v59.98 a terminal SEC row recorded under an older concept set is rechecked once, then skipped under the stamped set', recheckOnce,
      JSON.stringify({ olderSet: isSecTargetDue(terminalRow(olderSet), { now: nowMs }), rechecked: isSecTargetDue(terminalRow(rechecked), { now: nowMs }), otherReason: isSecTargetDue(terminalRow(otherReason), { now: nowMs }), reasonCodes: SEC_CONCEPT_SET_REASON_CODES }));
    ok = !!bank && bank.margin === 25 && bank.revGrowth === 25 && !!both && both.margin === 5 && both.revGrowth === 25;
    detail = JSON.stringify({ bank: bank && { margin: bank.margin, revGrowth: bank.revGrowth }, both: both && { margin: both.margin, revGrowth: both.revGrowth } });
  } catch (error) { detail = error.message; }
  check('P1374 SEC normalizer covers bank revenue net of interest expense without overriding standard revenue', ok, detail.slice(0, 500));
}
{
  // P1873 (sec-annual-concepts.v5): regional banks (TFC, FITB, RF) tag no total revenue, or only an ASC 606 fee
  // subtotal (MTB 1.66B, margin 172% withheld). Net interest income + noninterest income of ONE filing is their net
  // revenue and outranks the subtotal; a pair split across filings, or either operand alone, is never derived.
  // A failure recorded under an older concept set is rechecked before routine refreshes (it sat a month at the back).
  let ok = false;
  let detail = '';
  try {
    const { normalizeSecCompanyFacts, SEC_CONCEPT_SET_VERSION } = await import('./fetch-sec-fundamentals.mjs');
    const { reconcileSecRevenueShares, SEC_BANK_NET_REVENUE_CONCEPT, SEC_PRIMARY_REVENUE_CONCEPTS } = await import('../src/domain/fundamental/sec-report.js');
    const row = (val, accn, start, end, filed) => ({ val, accn, start, end, filed, form: '10-K', fp: 'FY' });
    const y24 = (val, accn = 'a') => row(val, accn, '2024-01-01', '2024-12-31', '2025-02-20');
    const y25 = (val, accn = 'b') => row(val, accn, '2025-01-01', '2025-12-31', '2026-02-20');
    const usd = (...rows) => ({ units: { USD: rows } });
    const base = { NetIncomeLoss: usd(y24(1.8e9), y25(2.0e9)), StockholdersEquity: { units: { USD: [{ end: '2025-12-31', filed: '2026-02-20', form: '10-K', fp: 'FY', val: 20e9, accn: 'b' }] } } };
    const bank = normalizeSecCompanyFacts('BNK', { cik: 5, facts: { 'us-gaap': { ...base,
      InterestIncomeExpenseNet: usd(y24(6.0e9), y25(6.5e9)), NoninterestIncome: usd(y24(2.0e9), y25(2.5e9)),
      RevenueFromContractWithCustomerExcludingAssessedTax: usd(y24(1.5e9), y25(1.6e9)) } } }, null, null);
    const split = normalizeSecCompanyFacts('SPL', { cik: 6, facts: { 'us-gaap': { ...base,
      InterestIncomeExpenseNet: usd(y25(6.5e9, 'b')), NoninterestIncome: usd(y25(2.5e9, 'x')) } } }, null, null);
    const alone = normalizeSecCompanyFacts('NII', { cik: 7, facts: { 'us-gaap': { ...base, InterestIncomeExpenseNet: usd(y24(6.0e9), y25(6.5e9)) } } }, null, null);
    const healed = bank && reconcileSecRevenueShares(bank);
    const pitConcepts = (bank?.pit?.observations?.revenue || []).map((obs) => obs.concept);
    const secSource = readFileSync(new URL('./fetch-sec-fundamentals.mjs', import.meta.url), 'utf8');
    ok = bank?.revenueConcept === SEC_BANK_NET_REVENUE_CONCEPT && bank.revenue === 9e9 && bank.margin === 22.2 && bank.revGrowth === 12.5
      && healed?.revenue === 9e9 && !healed.revenueHealedFrom && pitConcepts.includes(SEC_BANK_NET_REVENUE_CONCEPT)
      && SEC_PRIMARY_REVENUE_CONCEPTS.includes(SEC_BANK_NET_REVENUE_CONCEPT)
      // v7: an underived pair leaves revenue empty; the year is anchored on net income for ROE only
      && split?.revenue === null && split.periodAnchor === 'net-income' && split.margin === undefined && split.revGrowth === undefined && split.roe === 10
      && alone?.revenue === null && alone.margin === undefined
      && Number(String(SEC_CONCEPT_SET_VERSION).split('.v')[1]) >= 5 // v5 or later
      && /Number\(b\.conceptSetChanged\) - Number\(a\.conceptSetChanged\)/.test(secSource);
    detail = JSON.stringify({ bank: bank && { c: bank.revenueConcept, rev: bank.revenue, m: bank.margin, g: bank.revGrowth }, healed: healed && healed.revenue, pitConcepts, split: split && { r: split.revenue, a: split.periodAnchor, roe: split.roe, m: split.margin }, alone: alone && { r: alone.revenue, m: alone.margin }, v: SEC_CONCEPT_SET_VERSION });
  } catch (error) { detail = error.message; }
  check('P1873 SEC bank net revenue = net interest income + noninterest income of one filing, and stale concept-set failures are rechecked first', ok, detail.slice(0, 500));
}
{
  // P1875 (sec-annual-concepts.v6, owner decision 2026-10-16): IFRS and non-USD filers are read ratio-only. Every
  // operand comes from one taxonomy and one currency; amounts are published in USD only (a TWD report keeps them in
  // reportedAmounts); price ratios are withheld for a non-USD report and for an IFRS 20-F share basis (ADS ratios 0.5-6).
  // An IFRS bank's IFRS 15 customer-contract revenue is fee income, not revenue. A revenue subtotal (margin above 100%)
  // withholds growth too. The fiscal history projection (USD millions) leaves non-USD reports out.
  let ok = false;
  let detail = '';
  try {
    const { normalizeSecCompanyFacts, reportingBasis, SEC_CONCEPT_SET_VERSION, SEC_CONCEPT_SET_REASON_CODES } = await import('./fetch-sec-fundamentals.mjs');
    const { reconcileSecRevenueShares, reconcileSecEquity, bestRevenueRowsByPeriod, SEC_BANK_NET_REVENUE_CONCEPT } = await import('../src/domain/fundamental/sec-report.js');
    const { secFundamentalRowFields } = await import('../src/domain/fundamental/sec-row-fields.js');
    const row = (val, accn, start, end, filed, form = '20-F') => ({ val, accn, start, end, filed, form, fp: 'FY' });
    const y24 = (val, form) => row(val, 'a', '2024-01-01', '2024-12-31', '2025-04-10', form);
    const y25 = (val, form) => row(val, 'b', '2025-01-01', '2025-12-31', '2026-04-10', form);
    const unit = (cur, ...rows) => ({ units: { [cur]: rows } });
    const eq = (cur, val, form = '20-F') => unit(cur, { end: '2025-12-31', filed: '2026-04-10', form, fp: 'FY', val, accn: 'b' });
    const dei = { dei: { EntityCommonStockSharesOutstanding: { units: { shares: [{ end: '2025-12-31', filed: '2026-04-10', form: '20-F', fp: 'FY', val: 25.9e9, accn: 'b' }] } } } };
    const twd = { facts: { ...dei, 'ifrs-full': {
      Revenue: unit('TWD', y24(2.9e12), y25(3.8e12)),
      ProfitLoss: unit('TWD', y25(1.75e12)), ProfitLossAttributableToOwnersOfParent: unit('TWD', y25(1.71e12)),
      Equity: eq('TWD', 5.2e12), EquityAttributableToOwnersOfParent: eq('TWD', 5.1e12) } } };
    const usdAdr = { facts: { ...dei, 'ifrs-full': { Revenue: unit('USD', y24(50e9), y25(55e9)), ProfitLossAttributableToOwnersOfParent: unit('USD', y25(9.9e9)), EquityAttributableToOwnersOfParent: eq('USD', 50e9) } } };
    const ifrsBank = { facts: { 'ifrs-full': { RevenueFromContractsWithCustomers: unit('GBP', y25(11e9)), FeeAndCommissionIncomeExpense: unit('GBP', y25(6e9)), ProfitLossAttributableToOwnersOfParent: unit('GBP', y25(5e9)) } } };
    const eurGaap = { facts: { 'us-gaap': { RevenueFromContractWithCustomerExcludingAssessedTax: unit('EUR', y24(28e9, '20-F'), y25(32e9, '20-F')), NetIncomeLoss: unit('EUR', y25(9.6e9, '20-F')), StockholdersEquity: eq('EUR', 19.6e9) } } };
    const tsm = normalizeSecCompanyFacts('TSM', twd, 300, null);
    const adr = normalizeSecCompanyFacts('BHP', usdAdr, 50, null);
    const bank = normalizeSecCompanyFacts('BCS', ifrsBank, 15, null);
    const asml = normalizeSecCompanyFacts('ASML', eurGaap, 1000, null);
    const rowFields = tsm && secFundamentalRowFields(reconcileSecEquity(reconcileSecRevenueShares(tsm)), { price: 300, nowMs: Date.parse('2026-10-16T00:00:00Z') });
    // a fee subtotal (margin above 100%) withholds its growth as well, in the normalizer and in the publish-time heal
    const subtotal = normalizeSecCompanyFacts('SUB', { facts: { 'us-gaap': { RevenueFromContractWithCustomerExcludingAssessedTax: unit('USD', y24(1e9, '10-K'), y25(1.2e9, '10-K')), NetIncomeLoss: unit('USD', y25(2e9, '10-K')) } } }, null, null);
    const healed = reconcileSecRevenueShares({ observedAt: '2025-12-31', marginHeld: { value: 172 }, revGrowth: 81.7, coverage: ['revGrowth'] });
    const projectionSource = readFileSync(new URL('./build-sec-runtime-projection.mjs', import.meta.url), 'utf8');
    ok = tsm?.accountingStandard === 'IFRS' && tsm.reportingCurrency === 'TWD' && tsm.revenue === null && tsm.netIncome === null && tsm.equity === null
      && tsm.reportedAmounts?.currency === 'TWD' && tsm.reportedAmounts.revenue === 3.8e12
      && tsm.margin === 45 && tsm.roe === 33.5 && tsm.revGrowth === 31 && tsm.pe == null && tsm.pb == null && tsm.sharesOutstanding === null && tsm.sharesCheck === 'reporting-currency-differs'
      && rowFields?.roe === 33.5 && rowFields.pe == null && rowFields.valuationHeldReason === 'reporting-currency-differs'
      && adr?.reportingCurrency === 'USD' && adr.revenue === 55e9 && adr.margin === 18 && adr.pe == null && adr.sharesCheck === 'foreign-share-basis-unverified'
      && bank === null
      && asml?.accountingStandard === 'US-GAAP' && asml.reportingCurrency === 'EUR' && asml.margin === 30 && asml.roe === 49 && asml.revGrowth === 14.3 && asml.pe == null
      && reportingBasis(twd).taxonomy === 'ifrs-full' && reportingBasis(twd).currency === 'TWD'
      && Boolean(subtotal?.marginHeld) && subtotal.revGrowth === undefined && subtotal.revGrowthHeld?.value === 20
      && healed.revGrowth === undefined && healed.revGrowthHeld?.value === 81.7
      && bestRevenueRowsByPeriod([{ concept: 'Revenues', val: 13000, start: '2024-01-01', end: '2024-12-31', filed: 'x' }, { concept: SEC_BANK_NET_REVENUE_CONCEPT, val: 13079, start: '2024-01-01', end: '2024-12-31', filed: 'x' }])[0]?.concept === 'Revenues'
      && SEC_CONCEPT_SET_VERSION === 'sec-annual-concepts.v7' && SEC_CONCEPT_SET_REASON_CODES.includes('ifrs-taxonomy-not-supported-by-us-gaap-normalizer')
      && /usdReport\(record\)/.test(projectionSource);
    detail = JSON.stringify({ tsm: tsm && { std: tsm.accountingStandard, cur: tsm.reportingCurrency, rev: tsm.revenue, m: tsm.margin, roe: tsm.roe, g: tsm.revGrowth, sc: tsm.sharesCheck }, row: rowFields && { roe: rowFields.roe, held: rowFields.valuationHeldReason }, adr: adr && { m: adr.margin, sc: adr.sharesCheck }, bank: !!bank, asml: asml && { m: asml.margin, roe: asml.roe, g: asml.revGrowth }, sub: subtotal && { g: subtotal.revGrowth, held: subtotal.revGrowthHeld }, healed });
  } catch (error) { detail = error.message; }
  check('P1875 SEC IFRS and non-USD filers are read ratio-only on one basis; price ratios and non-USD amounts are withheld', ok, detail.slice(0, 600));
}
{
  // P1910 (2026-10-17 SEC logic audit): (1) a US-GAAP 20-F that adds a USD convenience translation (BABA/JD/PDD in CNY) is read on its
  // statements' own currency, so USD growth no longer carries the exchange rate; (2) a 20-F share count (ordinary shares, ADS
  // ratio unknown) prices nothing — in the normalizer and in the publish-time heal of stored records; a 40-F keeps its count;
  // (3) P/E and P/B are priced only on the supplied close; (4) a 52/53-week year ending in early January is the prior FY;
  // (5) the report's 'current' age is the one 456-day rule.
  let ok = false;
  let detail = '';
  try {
    const { normalizeSecCompanyFacts, reportingBasis } = await import('../src/domain/fundamental/sec-normalize.js');
    const { reconcileSecRevenueShares, SEC_FRESHNESS_POLICY } = await import('../src/domain/fundamental/sec-report.js');
    const { secFundamentalRowFields } = await import('../src/domain/fundamental/sec-row-fields.js');
    const { fiscalYearLabel, annualFilingStatus, FUNDAMENTAL_MAX_PERIOD_AGE_DAYS } = await import('../src/domain/fundamental/period.js');
    const fy = (val, accn, start, end, filed, form) => ({ val, accn, start, end, filed, form, fp: 'FY' });
    const facts = (form, withCny) => ({ facts: {
      dei: { EntityCommonStockSharesOutstanding: { units: { shares: [{ end: '2026-05-01', filed: '2026-05-20', form, fp: 'FY', val: 19.2e9, accn: 'b' }] } } },
      'us-gaap': {
        Revenues: { units: { USD: [fy(137.3e9, 'a', '2024-04-01', '2025-03-31', '2025-06-26', form), fy(148.4e9, 'b', '2025-04-01', '2026-03-31', '2026-05-20', form)],
          ...(withCny ? { CNY: [fy(941e9, 'a', '2024-04-01', '2025-03-31', '2025-06-26', form), fy(941e9, 'b', '2024-04-01', '2025-03-31', '2026-05-20', form), fy(1070e9, 'b', '2025-04-01', '2026-03-31', '2026-05-20', form)] } : {}) } },
        NetIncomeLoss: { units: { USD: [fy(15e9, 'b', '2025-04-01', '2026-03-31', '2026-05-20', form)], ...(withCny ? { CNY: [fy(108e9, 'b', '2025-04-01', '2026-03-31', '2026-05-20', form)] } : {}) } },
        StockholdersEquity: { units: { USD: [{ end: '2026-03-31', filed: '2026-05-20', form, fp: 'FY', val: 150e9, accn: 'b' }] } },
        EarningsPerShareDiluted: { units: { 'USD/shares': [fy(0.78, 'b', '2025-04-01', '2026-03-31', '2026-05-20', form)] } }
      } } });
    const now = Date.parse('2026-10-17T00:00:00Z');
    const cny = normalizeSecCompanyFacts('BABA', facts('20-F', true), 170, null);
    const usd20f = normalizeSecCompanyFacts('ARMX', facts('20-F', false), 170, null);
    const usd40f = normalizeSecCompanyFacts('CNQX', facts('40-F', false), 170, null);
    const healed = reconcileSecRevenueShares({ form: '20-F', observedAt: '2026-03-31', sharesOutstanding: 19.2e9, sharesObservedAt: '2026-05-01', sharesCheck: 'consistent', pe: 142, pb: 13.9, coverage: ['sharesOutstanding', 'pe', 'pb'] });
    const priced = secFundamentalRowFields({ observedAt: '2026-03-31', filedAt: '2026-05-20', fetchedAt: '2026-10-01', netIncome: 10e9, equity: 50e9, sharesOutstanding: 1e9, sharesObservedAt: '2026-05-01', sharesCheck: 'consistent', pe: 5, pb: 1 }, { price: 100, nowMs: now });
    ok = reportingBasis(facts('20-F', true), now).currency === 'CNY' && reportingBasis(facts('20-F', false), now).currency === 'USD'
      && cny?.reportingCurrency === 'CNY' && cny.revenue === null && cny.revGrowth === 13.7 && cny.pe == null && cny.sharesCheck === 'reporting-currency-differs'
      && usd20f?.reportingCurrency === 'USD' && usd20f.revenue === 148.4e9 && usd20f.sharesOutstanding === null && usd20f.pe == null && usd20f.sharesCheck === 'foreign-share-basis-unverified'
      && usd40f?.sharesOutstanding > 0 && usd40f.pe > 0
      && healed.sharesOutstanding === null && healed.pe === undefined && healed.pb === undefined && healed.sharesHeld?.reason === 'foreign-share-basis-unverified' && !healed.coverage.includes('pe')
      && priced?.pe === 10 && priced.pePrice === 100 && priced.pb === 2
      && fiscalYearLabel('2026-01-03') === 'FY2025' && fiscalYearLabel('2026-01-31') === 'FY2026' && annualFilingStatus('2026-01-02', now)?.fyLabel === 'FY2025'
      && SEC_FRESHNESS_POLICY.currentMaxAgeDays === FUNDAMENTAL_MAX_PERIOD_AGE_DAYS;
    detail = JSON.stringify({ cny: cny && { cur: cny.reportingCurrency, g: cny.revGrowth, sc: cny.sharesCheck }, usd20f: usd20f && { sh: usd20f.sharesOutstanding, sc: usd20f.sharesCheck }, usd40f: usd40f && { sh: usd40f.sharesOutstanding, pe: usd40f.pe }, healed: { sh: healed.sharesOutstanding, held: healed.sharesHeld }, priced: priced && { pe: priced.pe, pb: priced.pb } });
  } catch (error) { detail = error.message; }
  check('P1910 SEC audit: convenience-translated filers read on their own currency, 20-F counts price nothing, ratios use the supplied close', ok, detail.slice(0, 600));
}
{
  // P1910 (owner-approved audit recommendations D1/D2/D6/D7/D8): P/E is priced on the last four quarters when they end after the
  // fiscal year (a fourth quarter filed only in the 10-K is FY − Q1..Q3), on earnings available to common when every period tags them;
  // ROE is over average equity; a series keeps its latest concept; the company panel's statements come from the ESM parser.
  let ok = false;
  let detail = '';
  try {
    const { reconcileSecEarningsBasis, anchorConceptRows, SEC_FIELD_CONCEPT_PREFERENCE } = await import('../src/domain/fundamental/sec-earnings.js');
    const { secFundamentalRowFields } = await import('../src/domain/fundamental/sec-row-fields.js');
    const row = (field, concept, value, periodStart, periodEnd, filedAt, form = '10-Q') => ({ field, concept, value, periodStart, periodEnd, filedAt, form, fiscalPeriod: form === '10-K' ? 'FY' : 'Q' });
    const q = (field, concept, d) => [row(field, concept, 100 - d, '2025-01-01', '2025-03-31', '2025-05-01'), row(field, concept, 100 - d, '2025-04-01', '2025-06-30', '2025-08-01'),
      row(field, concept, 100 - d, '2025-07-01', '2025-09-30', '2025-11-01'), row(field, concept, 150 - d, '2026-01-01', '2026-03-31', '2026-05-01'), row(field, concept, 150 - d, '2026-04-01', '2026-06-30', '2026-08-01')];
    const base = { observedAt: '2025-12-31', netIncome: 400, equity: 2000, roe: 20, sharesOutstanding: 10, sharesObservedAt: '2026-02-01', sharesCheck: 'consistent', filedAt: '2026-02-20', fetchedAt: '2026-10-10', coverage: ['roe'],
      pit: { observations: {
        netIncome: [row('netIncome', 'NetIncomeLoss', 400, '2025-01-01', '2025-12-31', '2026-02-20', '10-K'), row('netIncome', 'ProfitLoss', 420, '2025-01-01', '2025-12-31', '2026-02-20', '10-K')],
        netIncomeQ: q('netIncomeQ', 'NetIncomeLoss', 0),
        equity: [{ field: 'equity', concept: 'StockholdersEquity', value: 2000, periodEnd: '2025-12-31', filedAt: '2026-02-20', form: '10-K' }, { field: 'equity', concept: 'StockholdersEquity', value: 1600, periodEnd: '2024-12-31', filedAt: '2026-02-20', form: '10-K' }] } } };
    const ttm = reconcileSecEarningsBasis(base);
    const withCommon = reconcileSecEarningsBasis({ ...base, pit: { observations: { ...base.pit.observations, netIncomeCommon: [row('netIncomeCommon', 'NetIncomeLossAvailableToCommonStockholdersBasic', 360, '2025-01-01', '2025-12-31', '2026-02-20', '10-K')], netIncomeCommonQ: q('netIncomeCommonQ', 'NetIncomeLossAvailableToCommonStockholdersBasic', 10) } } });
    const noPrior = reconcileSecEarningsBasis({ ...base, pit: { observations: { ...base.pit.observations, equity: base.pit.observations.equity.slice(0, 1), netIncomeQ: [] } } });
    const priced = secFundamentalRowFields(ttm, { price: 100, nowMs: Date.parse('2026-10-17T00:00:00Z') });
    const debt = anchorConceptRows([{ concept: 'LongTermDebt', value: 9, periodEnd: '2025-12-31' }, { concept: 'LongTermDebtNoncurrent', value: 8, periodEnd: '2025-12-31' }, { concept: 'LongTermDebtNoncurrent', value: 7, periodEnd: '2024-12-31' }, { concept: 'LongTermDebt', value: 6, periodEnd: '2024-12-31' }, { concept: 'LongTermDebt', value: 5, periodEnd: '2023-12-31' }], SEC_FIELD_CONCEPT_PREFERENCE.longTermDebt);
    const chatSource = readFileSync(new URL('../src/ui/chat/panel.js', import.meta.url), 'utf8');
    const bridgeSource = readFileSync(new URL('../src/app/compatibility-globals.js', import.meta.url), 'utf8');
    ok = ttm.peEarnings?.basis === 'ttm' && ttm.peEarnings.value === 500 && ttm.peEarnings.through === '2026-06-30' && ttm.peEarnings.derivedQuarter === true && ttm.peEarnings.concept === 'net-income'
      && withCommon.peEarnings?.concept === 'common' && withCommon.peEarnings.value === 460
      && ttm.roe === 22.2 && ttm.roeBasis === 'average-equity' && ttm.equityPrior === 1600 && noPrior.roe === 20 && noPrior.roeBasis === 'year-end-equity' && noPrior.peEarnings == null
      && reconcileSecEarningsBasis(ttm) === ttm
      && priced?.pe === 2 && priced.peEarningsBasis === 'ttm' && priced.peEarningsThrough === '2026-06-30'
      && debt.map((r) => r.value).join() === '9,6,5' /* v60.16: the series anchors on total debt (LongTermDebt), still one concept per series */
      && !/_parseSECFinancials\(/.test(chatSource) && !/_parseSECFinancials|fetchSEC/.test(readFileSync(new URL('../src/ui/components/fundamental-search.js', import.meta.url), 'utf8')) /* v59.51 (content audit): the 재무 공시 search is a selection hand-off; its legacy report and parse call left, so no second SEC parser may return there */ && !/window\.AIO\.(?:loadSecStatements|parseSecStatements)\s*=/.test(bridgeSource) /* v59.51 (content audit): the AIO.loadSecStatements / AIO.parseSecStatements bridge had no consumer left and was retired */;
    detail = JSON.stringify({ ttm: ttm.peEarnings, roe: [ttm.roe, ttm.roeBasis], common: withCommon.peEarnings?.value, noPrior: [noPrior.roe, noPrior.roeBasis], pe: priced?.pe, debt: debt.map((r) => r.value) });
  } catch (error) { detail = error.message; }
  check('P1910 SEC audit (owner-approved D1/D2/D6/D7/D8): TTM and common-earnings P/E, average-equity ROE, one concept per series', ok, detail.slice(0, 700));
}
{
  // A successor registrant (8-K12B holding reorganization, XOM CIK 2115436) has only its first 10-Q; the
  // predecessor's 10-K facts and filings are read with it, once per entry version, and the producer is wired to do so.
  let ok = false;
  let detail = '';
  try {
    const { SEC_SUCCESSOR_ISSUERS, mergeSuccessorCompanyFacts, mergeSuccessorSubmissions, normalizeSecCompanyFacts: normalize } = await import('../src/domain/fundamental/sec-normalize.js');
    const fy = (val, accn, start, end, filed) => ({ val, accn, start, end, filed, form: '10-K', fp: 'FY' });
    const prior = { facts: { 'us-gaap': {
      Revenues: { units: { USD: [fy(340e9, 'p24', '2024-01-01', '2024-12-31', '2025-02-19'), fy(332e9, 'p25', '2025-01-01', '2025-12-31', '2026-02-18')] } },
      NetIncomeLoss: { units: { USD: [fy(28.8e9, 'p25', '2025-01-01', '2025-12-31', '2026-02-18')] } } } } };
    const own = { facts: { 'us-gaap': { NetIncomeLoss: { units: { USD: [{ val: 7.1e9, accn: 's1', start: '2026-04-01', end: '2026-06-30', filed: '2026-08-03', form: '10-Q', fp: 'Q2' }] } } } } };
    const alone = normalize('XOM', own, 110, null);
    const merged = normalize('XOM', mergeSuccessorCompanyFacts(own, prior), 110, null);
    const subs = mergeSuccessorSubmissions({ name: 'Successor', filings: { recent: { form: ['10-Q'], accessionNumber: ['s1'] } } }, { filings: { recent: { form: ['10-K'], accessionNumber: ['p25'] } } });
    const secSource = readFileSync(new URL('./fetch-sec-fundamentals.mjs', import.meta.url), 'utf8');
    ok = SEC_SUCCESSOR_ISSUERS['0002115436']?.predecessorCik === '0000034088' && alone === null && merged?.revenue === 332e9 && merged.netIncome === 28.8e9
      && subs.name === 'Successor' && subs.filings.recent.form.join() === '10-Q,10-K' && subs.filings.recent.accessionNumber.join() === 's1,p25'
      && /mergeSuccessorCompanyFacts\(facts, priorFacts\)/.test(secSource) && /successorVersion !== successor\.version/.test(secSource);
    detail = JSON.stringify({ alone: !!alone, rev: merged?.revenue, ni: merged?.netIncome, forms: subs.filings.recent.form });
  } catch (error) { detail = error.message; }
  check('v57.87 an 8-K12B successor issuer reads its predecessor\'s annual facts and filings (XOM)', ok, detail.slice(0, 400));
}
{
  // A derived ratio cannot have been reproducible before its LATEST operand
  // was public. Revenue filed 2024-02-01 with a later income/equity/shares restatement must move
  // the ratio availability to June — not keep the February revenue accession's provenance.
  let ok = false;
  let detail = '';
  try {
    const { normalizeSecCompanyFacts } = await import('./fetch-sec-fundamentals.mjs');
    const facts = {
      cik: 2,
      entityName: 'Availability Corp',
      facts: {
        'us-gaap': {
          RevenueFromContractWithCustomerExcludingAssessedTax: { units: { USD: [
            { start: '2023-01-01', end: '2023-12-31', filed: '2024-02-01', form: '10-K', fp: 'FY', val: 800, accn: 'a' }
          ] } },
          NetIncomeLoss: { units: { USD: [
            { start: '2023-01-01', end: '2023-12-31', filed: '2024-06-01', form: '10-K/A', fp: 'FY', val: 100, accn: 'c' }
          ] } },
          StockholdersEquity: { units: { USD: [
            { end: '2023-12-31', filed: '2024-06-01', form: '10-K/A', fp: 'FY', val: 500, accn: 'c' }
          ] } }
        },
        dei: { EntityCommonStockSharesOutstanding: { units: { shares: [
          { end: '2023-12-31', filed: '2024-06-01', form: '10-K/A', fp: 'FY', val: 10, accn: 'c' }
        ] } } }
      }
    };
    const submissions = { filings: { recent: {
      accessionNumber: ['a', 'c'],
      acceptanceDateTime: ['2024-02-01T18:00:00.000Z', '2024-06-01T18:00:00.000Z']
    } } };
    const row = normalizeSecCompanyFacts('AVL', facts, 100, submissions);
    ok = !!row
      && row.availabilityModel === 'sec-pit-availability.v1'
      && row.operandAvailability?.revenue === '2024-02-01T18:00:00.000Z'
      && row.operandAvailability?.netIncome === '2024-06-01T18:00:00.000Z'
      && row.derivedAvailability?.margin === '2024-06-01T18:00:00.000Z'
      && row.derivedAvailability?.roe === '2024-06-01T18:00:00.000Z'
      && row.derivedAvailability?.pe === '2024-06-01T18:00:00.000Z'
      && row.availableAt === '2024-06-01T18:00:00.000Z'
      && row.availableAt !== row.operandAvailability.revenue
      && row.fiscalPeriodEnd === '2023-12-31'
      && row.reportRecency === 'stale-fy'
      && row.qualityStatus === 'REFERENCE';
    detail = JSON.stringify(row && { operandAvailability: row.operandAvailability, derivedAvailability: row.derivedAvailability, availableAt: row.availableAt, acceptedAt: row.acceptedAt, reportRecency: row.reportRecency, qualityStatus: row.qualityStatus });
  } catch (error) { detail = error.message; }
  check('W09-B/P1148: derived SEC ratios inherit the latest operand availability, not the revenue filing only', ok, detail.slice(0, 500));
}
{
  // v60.26 (LHX): the SEC fiscal year is the newest annual period end across revenue and net income, and a 10-K full-year
  // revenue tagged on a quarter span is the year's annual revenue, never a quarter (scripts/fixtures/sec-fiscal-anchor-cases.mjs).
  const results = {};
  try {
    const { normalizeSecCompanyFacts } = await import('../src/domain/fundamental/sec-normalize.js');
    const cases = await import('./fixtures/sec-fiscal-anchor-cases.mjs');
    results.a = cases.incomeNewerCase(normalizeSecCompanyFacts);
    results.b = cases.misSpannedFullYearCase(normalizeSecCompanyFacts);
    results.c = cases.ordinaryFilerCase(normalizeSecCompanyFacts);
  } catch (error) { results.error = error.message; }
  check('v60.26 SEC net income newer than revenue anchors the fiscal year on the income year; revenue, margin and growth stay empty', results.a?.ok === true, (results.a?.detail || results.error || '').slice(0, 400));
  check('v60.26 SEC full-year revenue tagged on a quarter span (LHX FY2025) is the annual revenue and never a quarter row', results.b?.ok === true, (results.b?.detail || results.error || '').slice(0, 400));
  check('v60.26 SEC ordinary filer with a real fourth quarter in its 10-K is unchanged', results.c?.ok === true, (results.c?.detail || results.error || '').slice(0, 400));
}
{
  // v60.28 (debt coverage): 304 of 795 issuers had no latest-year long-term debt because they tag only the lease-inclusive
  // debt lines. The cases run the normalizer and the fiscal-history projection together (scripts/fixtures/sec-debt-concept-cases.mjs).
  const results = {};
  try {
    const { normalizeSecCompanyFacts } = await import('../src/domain/fundamental/sec-normalize.js');
    const { fiscalHistory, fiscalDebtBasis, fiscalDebtCurrent } = await import('./lib/sec-fiscal-history.mjs');
    const cases = await import('./fixtures/sec-debt-concept-cases.mjs');
    const code = { normalize: normalizeSecCompanyFacts, fiscalHistory, fiscalDebtBasis, fiscalDebtCurrent };
    results.a = cases.leaseOnlyCase(code);
    results.b = cases.conceptSwitchCase(code);
    results.c = cases.partialAndInstrumentCase(code);
    results.e = cases.currentCoverageCase(code);
    // Every concept the debt column can anchor on has its coverage from the taxonomy pairs the normalizer derives totals
    // from: the noncurrent operand of each pair leaves the current part out, every other debt concept is a total.
    const { DEBT_DERIVED_PAIRS } = await import('../src/domain/fundamental/sec-normalize.js');
    const { secDebtCurrentCoverage, SEC_FIELD_CONCEPT_PREFERENCE } = await import('../src/domain/fundamental/sec-earnings.js');
    const noncurrentOperands = new Set(DEBT_DERIVED_PAIRS.map(([noncurrent]) => noncurrent));
    const coverage = Object.fromEntries(SEC_FIELD_CONCEPT_PREFERENCE.longTermDebt.map((concept) => [concept, secDebtCurrentCoverage(concept)]));
    results.f = { ok: Object.entries(coverage).every(([concept, value]) => value === (noncurrentOperands.has(concept) ? 'excluded' : 'included'))
      && DEBT_DERIVED_PAIRS.every(([, current, total]) => coverage[total] === 'included' && !SEC_FIELD_CONCEPT_PREFERENCE.longTermDebt.includes(current)), detail: JSON.stringify(coverage) };
    // The readers name the lease-inclusive basis, and a lender's or insurer's debt is not read on the debt-to-equity scale.
    const { buildFiscalRead } = await import('../src/domain/fundamental/fiscal-read.js');
    const { buildMarginCashRead } = await import('../src/domain/fundamental/analysis-read.js');
    const history = [{ periodEnd: '2024-12-31', revenue: 70e9, netIncome: 6e9, equity: 25e9, longTermDebt: 20e9 }, { periodEnd: '2025-12-31', revenue: 80e9, netIncome: 8e9, equity: 30e9, longTermDebt: 22e9 }];
    const debtPoint = (args) => (buildFiscalRead({ fundamentals: { fiscalHistory: history }, ...args })?.points || []).find((point) => point.id === 'debt')?.text || null;
    const lease = debtPoint({ symbol: 'IND', sic: '3674', debtBasis: 'lease-inclusive' });
    const plain = debtPoint({ symbol: 'IND', sic: '3674' });
    const bank = debtPoint({ symbol: 'BNK', sic: '6021' });
    const insurer = debtPoint({ symbol: 'INS', sic: '6331' });
    const capitalRow = (periodEnd, extra) => ({ periodEnd, revenue: 80e9, netIncome: 8e9, capitalChain: true, cash: 10e9, shortTermInvestments: 0, longTermDebt: 22e9, ...extra });
    const cashRead = buildMarginCashRead([capitalRow('2025-12-31')], { debtBasis: 'lease-inclusive' });
    results.d = { ok: /^장기부채\(리스 포함\) /.test(lease || '') && /^장기부채 /.test(plain || '') && bank === null && insurer === null
      && cashRead?.cash?.debtBasis === 'lease-inclusive' && buildMarginCashRead([capitalRow('2025-12-31')])?.cash?.debtBasis === 'long-term',
    detail: JSON.stringify({ lease, plain, bank, insurer, basis: cashRead?.cash?.debtBasis }) };
  } catch (error) { results.error = error.message; }
  check('v60.28 SEC debt: a filer tagging only LongTermDebtAndCapitalLeaseObligations(+Current) gets a lease-inclusive total every year', results.a?.ok === true, (results.a?.detail || results.error || '').slice(0, 400));
  check('v60.28 SEC debt: a filer that switched to the lease-inclusive lines is anchored on them; a year only the debt-only concept reported stays empty', results.b?.ok === true, (results.b?.detail || results.error || '').slice(0, 400));
  check('v60.28 SEC debt: a lease-inclusive total below its noncurrent part does not anchor; instrument-level tags never become the debt figure', results.c?.ok === true, (results.c?.detail || results.error || '').slice(0, 400));
  check('v60.28 SEC debt readers: the lease-inclusive basis is named; a lender or insurer gets no debt-to-equity point', results.d?.ok === true, (results.d?.detail || results.error || '').slice(0, 400));
  check('v60.30 SEC debt: the part due within a year is marked missing only for a noncurrent concept tagged without its current portion', results.e?.ok === true, (results.e?.detail || results.error || '').slice(0, 400));
  check('v60.30 SEC debt: each anchorable debt concept\'s current-portion coverage follows the taxonomy pairs (noncurrent operand excluded, totals included)', results.f?.ok === true, (results.f?.detail || results.error || '').slice(0, 400));
}
{
  let ok = false;
  let detail = '';
  try {
    const { classifyIssuerCapability } = await import('./fetch-sec-fundamentals.mjs');
    const ifrs = classifyIssuerCapability({ facts: { 'ifrs-full': {} } }, { filings: { recent: { form: ['20-F'] } } });
    const usGaap = classifyIssuerCapability({ facts: { 'us-gaap': {} } }, { filings: { recent: { form: ['10-K'] } } });
    const none = classifyIssuerCapability({ facts: { dei: {} } }, { filings: { recent: { form: ['20-F'] } } });
    // IFRS filers are read on their own basis (ratio-only); a filer with neither taxonomy stays terminal.
    ok = ifrs.status === 'SUPPORTED_IFRS' && ifrs.issuerTaxonomy === 'IFRS' && ifrs.reasonCode === null && usGaap.status === 'SUPPORTED_US_GAAP'
      && none.status === 'TERMINAL_UNSUPPORTED' && none.reasonCode === 'foreign-issuer-without-us-gaap-taxonomy';
    detail = JSON.stringify({ ifrs, usGaap, none });
  } catch (error) { detail = error.message; }
  check('P1875 SEC scheduler supports US-GAAP and IFRS issuers and keeps issuers with neither taxonomy terminal', ok, detail);
}
{
  let ok = false;
  let detail = '';
  try {
    const { parseTreasuryYieldCurveXml } = await import('./fetch-data.mjs');
    const entry = (date, values) => `<entry><content><m:properties><d:NEW_DATE m:type="Edm.DateTime">${date}T00:00:00</d:NEW_DATE>${Object.entries(values).map(([year, value]) => `<d:BC_${year}YEAR m:type="Edm.Double">${value}</d:BC_${year}YEAR>`).join('')}</m:properties></content></entry>`;
    const xml = `<feed>${entry('2026-08-11', { 2: 4.10, 5: 4.25, 10: 4.60, 20: 5.10, 30: 5.20 })}${entry('2026-08-12', { 2: 4.20, 5: 4.38, 10: 4.68, 20: 5.24, 30: 5.24 })}</feed>`;
    const curve = parseTreasuryYieldCurveXml(xml, '2026-08-13T00:00:00.000Z');
    ok = curve?.status === 'ok' && curve.observedAt === '2026-08-12' && curve.values.dgs2 === 4.2 && curve.values.dgs30 === 5.24 && curve.values.t10y2y === 0.48 && curve.sourceKind === 'T1_OFFICIAL';
    detail = JSON.stringify(curve);
  } catch (error) { detail = error.message; }
  check('Treasury curve parser selects the latest complete dated row and derives only a same-date spread', ok, detail);
}
{
  // The same XML entry's 1개월·3개월·6개월·1년·3년·7년 ride along on the official cut; a blank one is
  // absent (never filled), and only the five core tenors decide whether a row is complete.
  let ok = false;
  let detail = '';
  try {
    const { parseTreasuryYieldCurveXml } = await import('./fetch-data.mjs');
    const tag = (name, value) => `<d:${name} m:type="Edm.Double">${value}</d:${name}>`;
    const entry = (date, extra) => `<entry><content><m:properties><d:NEW_DATE m:type="Edm.DateTime">${date}T00:00:00</d:NEW_DATE>${tag('BC_1MONTH', extra)}<d:BC_6MONTH m:type="Edm.Double"></d:BC_6MONTH>${tag('BC_3MONTH', 4.31)}${tag('BC_1YEAR', 4.05)}${tag('BC_2YEAR', 4.2)}${tag('BC_3YEAR', 4.22)}${tag('BC_5YEAR', 4.38)}${tag('BC_7YEAR', 4.5)}${tag('BC_10YEAR', 4.68)}${tag('BC_20YEAR', 5.24)}${tag('BC_30YEAR', 5.24)}</m:properties></content></entry>`;
    const curve = parseTreasuryYieldCurveXml(`<feed>${entry('2026-08-11', 4.4)}${entry('2026-08-12', 4.41)}</feed>`, '2026-08-13T00:00:00.000Z');
    const v = curve?.values || {};
    ok = curve?.observedAt === '2026-08-12' && v.dgs1mo === 4.41 && v.dgs3mo === 4.31 && v.dgs1 === 4.05 && v.dgs3 === 4.22 && v.dgs7 === 4.5 && !('dgs6mo' in v)
      && v.dgs2 === 4.2 && v.t10y2y === 0.48 && curve.series[1].values.dgs1mo === 4.4;
    detail = JSON.stringify(v);
  } catch (error) { detail = error.message; }
  check('v58.56 Treasury curve parser carries the short and middle tenors of the same official cut', ok, detail);
}
{
  let ok = false;
  let detail = '';
  try {
    const { parseAaiiSentimentText } = await import('./fetch-data.mjs');
    const text = 'Reported Date Bullish Neutral Bearish\nAug 26 32.9%22.6%44.4%\nAug 19 35.5%24.6%39.9%';
    const result = parseAaiiSentimentText(text, '2026-08-28T03:00:00.000Z', 'https://r.jina.ai/https://www.aaii.com/sentimentsurvey/sent_results?adv=yes');
    ok = result?.status === 'current-reference' && result.observedAt === '2026-08-26' && result.bullish === 32.9 && result.neutral === 22.6 && result.bearish === 44.4 && result.spread === -11.5 && result.allowedUse === 'reference-only' && result.decisionUse === false && /relay/.test(result.sourceKind);
    detail = JSON.stringify(result);
  } catch (error) { detail = error.message; }
  check('AAII parser selects the latest complete official row, validates the 100% sum, and keeps relay evidence reference-only', ok, detail);
}
{
  let ok = false;
  let detail = '';
  try {
    const { parseFredHyOasCsv } = await import('./fetch-data.mjs');
    const csv = 'observation_date,BAMLH0A0HYM2\n2026-08-10,2.70\n2026-08-11,.\n2026-08-12,2.71\ninvalid,9.99\n';
    const result = parseFredHyOasCsv(csv, '2026-08-13T00:00:00.000Z');
    ok = result?.status === 'ok' && result.seriesId === 'BAMLH0A0HYM2' && result.observedAt === '2026-08-12' && result.value === 2.71 && result.unit === 'percent' && result.sourceKind === 'official-government-relay';
    detail = JSON.stringify(result);
  } catch (error) { detail = error.message; }
  check('FRED HY OAS CSV parser rejects missing/invalid rows and selects the latest dated observation', ok, detail);
}
{
  let ok = false;
  let detail = '';
  try {
    const { selectSecFundamentalsAsOf } = await import('../src/domain/fundamental/sec-report.js');
    const record = { symbol: 'FIX', pit: { observations: {
      revenue: [
        { value: 800, periodEnd: '2024-12-31', filedAt: '2025-02-01', acceptedAt: '2025-02-01T18:00:00.000Z', accession: 'a' },
        { value: 1000, periodEnd: '2025-12-31', filedAt: '2026-02-01', acceptedAt: '2026-02-01T18:00:00.000Z', accession: 'b' },
        { value: 1100, periodEnd: '2025-12-31', filedAt: '2026-03-01', acceptedAt: '2026-03-01T18:00:00.000Z', accession: 'b-amend' }
      ],
      netIncome: [
        { value: 80, periodEnd: '2024-12-31', filedAt: '2025-02-01', acceptedAt: '2025-02-01T18:00:00.000Z', accession: 'a' },
        { value: 100, periodEnd: '2025-12-31', filedAt: '2026-02-01', acceptedAt: '2026-02-01T18:00:00.000Z', accession: 'b' },
        { value: 105, periodEnd: '2025-12-31', filedAt: '2026-03-01', acceptedAt: '2026-03-01T18:00:00.000Z', accession: 'b-amend' }
      ],
      equity: [{ value: 500, periodEnd: '2025-12-31', filedAt: '2026-02-01', acceptedAt: '2026-02-01T18:00:00.000Z' }],
      sharesOutstanding: [{ value: 10, periodEnd: '2025-12-31', filedAt: '2026-02-01', acceptedAt: '2026-02-01T18:00:00.000Z' }]
    } } };
    const before = selectSecFundamentalsAsOf(record, '2026-02-15T00:00:00.000Z');
    const after = selectSecFundamentalsAsOf(record, '2026-03-15T00:00:00.000Z', { priceAsOf: 100 });
    ok = before?.revenue === 1000 && before.netIncome === 100 && before.pe == null &&
      after?.revenue === 1100 && after.netIncome === 105 && after.pe === 9.52 && after.accession === 'b-amend';
    detail = JSON.stringify({ before, after });
  } catch (error) { detail = error.message; }
  check('SEC PIT selector excludes future amendments and never backfills current price without an as-of price', ok, detail.slice(0, 1000));
}
{
  let detail = '';
  let ok = false;
  try {
    const { classifyFieldStatus } = await import('../src/data/contracts/screener.js');
    const now = Date.now();
    const fetchedAt = new Date(now).toISOString();
    const oldPublication = new Date(now - 3 * 86400000).toISOString();
    const lineage = deriveTickerNewsLineage([
      { title: 'older publication', pubDate: new Date(now - 8 * 86400000).toISOString() },
      { title: 'latest publication', ts: Date.parse(oldPublication) },
      { title: 'invalid publication', pubDate: 'not-a-date', ts: 0 }
    ], fetchedAt);
    const undated = deriveTickerNewsLineage([{ title: 'no publication timestamp' }], fetchedAt);
    const oldStatus = classifyFieldStatus({
      value: 'headline-only memo', observedAt: lineage.newsObservedAt, now,
      freshnessBudgetMs: 2 * 86400000, rights: 'REVIEW_REQUIRED', sourceKind: 'T3_PUBLIC_DELAYED'
    });
    const undatedStatus = classifyFieldStatus({
      value: 'headline-only memo', observedAt: undated.newsObservedAt, now,
      freshnessBudgetMs: 2 * 86400000, rights: 'REVIEW_REQUIRED', sourceKind: 'T3_PUBLIC_DELAYED'
    });
    ok = lineage.newsObservedAt === oldPublication && lineage.newsTs === oldPublication && lineage.newsFetchedAt === fetchedAt
      && oldStatus === 'STALE' && undated.newsObservedAt === null && undated.newsTs === null
      && undated.newsFetchedAt === fetchedAt && undatedStatus === 'STALE';
    detail = JSON.stringify({ lineage, undated, oldStatus, undatedStatus });
  } catch (error) { detail = error.message; }
  check('recent ticker-news fetch cannot make an old or undated publication look fresh', ok, detail);
}
{
  let detail = '';
  let ok = false;
  try {
    const src = extractFunctionSource(fetchData, 'computeScreenerBreadth');
    const fn = new Function('round', '_mean', `${src}\nreturn computeScreenerBreadth;`)(
      (v, d) => Number(v.toFixed(d)),
      (a) => a.reduce((s, v) => s + v, 0) / a.length
    );
    const up = Array.from({ length: 220 }, (_, i) => 100 + i);
    const down = Array.from({ length: 220 }, (_, i) => 400 - i);
    const out = fn(['UP','DOWN','005930.KS'], [
      { sym:'UP', adjCloses:up, observedAt:'2026-07-13T20:00:00.000Z' },
      { sym:'DOWN', adjCloses:down, observedAt:'2026-07-13T20:00:00.000Z' },
      { sym:'005930.KS', adjCloses:up, observedAt:'2026-07-14T06:30:00.000Z' }
    ]);
    ok = out.segments.us.universe === 2 && out.segments.us.eligible === 2 && out.segments.us.above20 === 50 && out.segments.us.advanceRatio === 0.5 && out.segments.kr.above200 === 100;
    detail = JSON.stringify(out.segments);
  } catch (error) { detail = error.message; }
  check('screener breadth calculation separates US/KR and computes MA/advance ratios', ok, detail.slice(0, 400));
}
{
  // After the Korean close and before the US one, each market is on its own latest session. The mixed `all`
  // segment counts every row on its market's session (US Friday + KR Monday), not only the majority date's rows.
  let detail = '';
  let ok = false;
  try {
    const src = extractFunctionSource(fetchData, 'computeScreenerBreadth');
    const fn = new Function('round', '_mean', `${src}\nreturn computeScreenerBreadth;`)((v, d) => Number(v.toFixed(d)), (a) => a.reduce((s, v) => s + v, 0) / a.length);
    const up = Array.from({ length: 220 }, (_, i) => 100 + i);
    const us = Array.from({ length: 4 }, (_, i) => ({ sym: `US${i}`, adjCloses: up, observedAt: '2026-11-06T21:00:00.000Z' }));
    const kr = Array.from({ length: 2 }, (_, i) => ({ sym: `00593${i}.KS`, adjCloses: up, observedAt: '2026-11-09T06:30:00.000Z' }));
    const stale = { sym: 'US9', adjCloses: up, observedAt: '2026-11-05T21:00:00.000Z' };
    const rows = [...us, ...kr, stale];
    const out = fn(rows.map((row) => row.sym), rows);
    ok = out.segments.all.eligible === 6 && out.segments.all.universe === 7 && out.segments.us.eligible === 4 && out.segments.kr.eligible === 2;
    detail = JSON.stringify({ all: out.segments.all.eligible, us: out.segments.us.eligible, kr: out.segments.kr.eligible });
  } catch (error) { detail = error.message; }
  check('screener breadth `all` counts each market on its own latest session (v59.88)', ok, detail);
}
{
  let detail = '';
  let ok = false;
  try {
    const dates = Array.from({ length: 260 }, (_, index) => new Date(Date.UTC(2025, 0, 1 + index)).toISOString().slice(0, 10));
    const stocks = Array.from({ length: 12 }, (_, index) => {
      const closes = dates.map((_, day) => 100 + index + day * 0.2 + Math.sin((day + index) / 7));
      return {
        sym: `DATE${index}`,
        dates,
        closes,
        adjCloses: closes.map((value) => value * (1 + index / 100)),
        volumes: closes.map(() => 100000),
        adjustedCloseStatus: 'complete'
      };
    });
    // One series skips a bar; the common-date contract must still select one
    // shared rebalance date and map +FWD by that symbol's own next sessions.
    stocks[1] = {
      ...stocks[1],
      dates: stocks[1].dates.filter((_, index) => index !== 5),
      closes: stocks[1].closes.filter((_, index) => index !== 5),
      adjCloses: stocks[1].adjCloses.filter((_, index) => index !== 5),
      volumes: stocks[1].volumes.filter((_, index) => index !== 5)
    };
    const aligned = backtestFactors(stocks, { offsets: [42], fwdDays: 5, transactionCostBps: 20 });
    const missingAdjusted = backtestFactors([
      { ...stocks[0], adjCloses: stocks[0].adjCloses.map(() => null), adjustedCloseStatus: 'unavailable' },
      ...stocks.slice(1)
    ], { offsets: [42], fwdDays: 5, transactionCostBps: 20 });
    const noDates = backtestFactors(stocks.map(({ dates: _dates, ...stock }) => stock), { offsets: [42], fwdDays: 5 });
    ok = ['COMPLETE', 'PARTIAL'].includes(aligned.calculationStatus)
      && aligned.status === aligned.calculationStatus
      && aligned.dateAlignment?.mode === 'aligned'
      && aligned.dateAlignment?.commonDateCount === 259
      && aligned.dateAlignment?.calendarPolicy === 'minimum-coverage'
      && aligned.dateAlignment?.calendarDateCount === 260
      && aligned.rebalanceDates?.length === 1
      && aligned.executionModel?.transactionCostBps === 20
      && aligned.liquidity?.unitPolicy?.includes('USD and KRW')
      && aligned.universePolicy?.lookaheadBias === 'historical-membership-not-available'
      && aligned.universePolicy?.survivorshipBias === 'uncontrolled-current-membership-only'
      && aligned.readiness?.status === 'BLOCKED'
      && aligned.readiness?.blockers?.includes('historical-universe-point-in-time-not-available')
      && aligned.readiness?.blockers?.includes('execution-liquidity-filter-not-applied')
      && aligned.readiness?.blockers?.includes('transaction-costs-scenario-only')
      && aligned.dateAlignment?.forwardMapping?.includes('common-calendar exact')
      && missingAdjusted.adjustedCloseExcluded === 1
      && missingAdjusted.status === 'PARTIAL'
      && missingAdjusted.adjustedCloseStatus === 'partial'
      && noDates.status === 'BLOCKED'
      && noDates.readiness?.status === 'BLOCKED'
      && noDates.blockingReason === 'rebalance-calendar-required'
      // per-date spread arrays line up with spreadDates, average back to the means, and top − bottom = gross.
      && Array.isArray(aligned.spreadDates) && aligned.spreadDates.length === aligned.rebalancesCounted
      && ['quantileSpreadByDate', 'quantileSpreadNetByDate', 'topQuintileMeanByDate', 'bottomQuintileMeanByDate', 'transactionCostByDate'].every((key) => Array.isArray(aligned[key]) && aligned[key].length === aligned.spreadDates.length && aligned[key].every(Number.isFinite))
      && aligned.spreadDates.every((date) => aligned.rebalanceDates.includes(date))
      && Math.abs(aligned.quantileSpreadNetByDate.reduce((sum, value) => sum + value, 0) / aligned.spreadDates.length - aligned.quantileSpreadNet) <= 0.01
      && aligned.quantileSpreadByDate.every((value, index) => Math.abs(aligned.topQuintileMeanByDate[index] - aligned.bottomQuintileMeanByDate[index] - value) <= 0.02)
      && aligned.icCompositeDates.length === aligned.icByDate.composite.length
      && Array.isArray(noDates.spreadDates) && noDates.spreadDates.length === 0;
    detail = JSON.stringify({ aligned: { status: aligned.status, dateAlignment: aligned.dateAlignment, rebalanceDates: aligned.rebalanceDates }, missingAdjusted: { status: missingAdjusted.status, adjustedCloseStatus: missingAdjusted.adjustedCloseStatus, adjustedCloseExcluded: missingAdjusted.adjustedCloseExcluded }, noDates: { status: noDates.status, blockingReason: noDates.blockingReason } });
  } catch (error) { detail = error.message; }
  check('factor backtest aligns cross-sections by common dates and fails closed without dates', ok, detail.slice(0, 1400));
}
// The production rebalance sample is every non-overlapping forward window the 2-year history supports, defined
// once in model-fingerprint.js; the factor library reads it instead of keeping a 1-year-era literal.
{
  let detail = '';
  let ok = false;
  try {
    const fp = await import('../src/domain/screener/model-fingerprint.js');
    const offsets = fp.BACKTEST_REBALANCE_OFFSETS;
    const fwd = fp.BACKTEST_FWD_DAYS;
    const lookback = fp.BACKTEST_FACTOR_LOOKBACK_SESSIONS;
    const history = fp.BACKTEST_HISTORY_SESSIONS;
    const asc = Array.isArray(offsets) ? [...offsets].sort((a, b) => a - b) : [];
    const factorsSource = read('scripts/lib/factors.mjs');
    const shape = asc.length >= 2 && Number.isInteger(fwd) && Number.isInteger(lookback) && Number.isInteger(history)
      && asc.every((offset, index) => index === 0 || offset - asc[index - 1] === fwd)
      && asc[0] === fwd
      && history - 1 - asc[asc.length - 1] >= lookback
      && history - 1 - (asc[asc.length - 1] + fwd) < lookback
      && !/\[\s*\d+\s*(,\s*\d+\s*){2,}\]/.test(factorsSource.match(/var OFFSETS = [^;]*;/)?.[0] || '[0,0,0]')
      && /opts\.offsets \|\| BACKTEST_REBALANCE_OFFSETS/.test(factorsSource);
    // A 500-session synthetic history: the default offsets must all land and every one must be scored.
    const dates = [];
    for (let day = Date.parse('2024-11-18T00:00:00Z'); dates.length < 500; day += 86400000) { const weekday = new Date(day).getUTCDay(); if (weekday && weekday < 6) dates.push(new Date(day).toISOString().slice(0, 10)); }
    const stocks = Array.from({ length: 30 }, (_, index) => {
      let price = 50 + index;
      const closes = dates.map((_, day) => (price *= 1 + Math.sin((day + 1) * (index + 3) / 11) * 0.012 + (index - 15) * 0.00004));
      return { sym: `RB${index}`, dates, closes, adjCloses: closes.slice(), volumes: closes.map(() => 1e6), adjustedCloseStatus: 'complete' };
    });
    const bt = backtestFactors(stocks);
    const scored = bt.dateAlignment?.requestedCount === asc.length && bt.dateAlignment?.usedCount === asc.length
      && bt.rebalancesCounted === asc.length && bt.missingForwardRows === 0 && bt.missingRebalanceRows === 0
      && bt.icByDate?.momentum?.length === asc.length;
    ok = shape && scored;
    detail = JSON.stringify({ offsets, fwd, lookback, history, shape, requested: bt.dateAlignment?.requestedCount, used: bt.dateAlignment?.usedCount, counted: bt.rebalancesCounted, momentumDates: bt.icByDate?.momentum?.length, missingForward: bt.missingForwardRows });
  } catch (error) { detail = error.message; }
  check('v60.26 the backtest rebalance offsets are non-overlapping forward windows from one definition: the newest leaves a full forward window, the oldest the 12-1 lookback on a 500-session history, and factors.mjs keeps no second literal',
    ok, detail.slice(0, 900));
}
// A backtest rebalance scores each price factor only when the symbol's history covers that factor's own window
// (price-factors.js PRICE_FACTOR_MIN_CLOSES). A symbol with 64-199 closes used to get a trend from the 50-day average
// alone and a Kalman speed from fewer than 90 bars; the producer's series filter and the 10-year study's offsets read the
// same shared constants instead of the retired 147-session offset and a fixed 63.
{
  let detail = '';
  let ok = false;
  try {
    const pf = await import('../src/domain/screener/price-factors.js');
    const fp = await import('../src/domain/screener/model-fingerprint.js');
    const dates = [];
    for (let day = Date.parse('2026-01-05T00:00:00Z'); dates.length < 120; day += 86400000) { const weekday = new Date(day).getUTCDay(); if (weekday && weekday < 6) dates.push(new Date(day).toISOString().slice(0, 10)); }
    const stocks = Array.from({ length: 12 }, (_, index) => {
      let price = 40 + index;
      const closes = dates.map((_, day) => (price *= 1 + Math.sin((day + 1) * (index + 3) / 9) * 0.015 + (index - 6) * 0.0003));
      return { sym: `LB${index}`, dates, closes, adjCloses: closes.slice(), volumes: closes.map(() => 1e6), adjustedCloseStatus: 'complete' };
    });
    // Offset 40 → 80 closes at the rebalance (under the 90-bar Kalman window); offset 21 → 99 closes (under 200 for trend).
    const bt = backtestFactors(stocks, { offsets: [40, 21], fwdDays: 5 });
    const counts = Object.fromEntries(['momentum', 'trend', 'lowvol', 'kalman'].map((factor) => [factor, bt.icByDate?.[factor]?.length ?? null]));
    const min = pf.PRICE_FACTOR_MIN_CLOSES || {};
    const producer = read('scripts/producer/screener.mjs');
    const longrun = read('scripts/backtest-factors-longrun.mjs');
    ok = counts.momentum === 0 && counts.trend === 0 && counts.kalman === 1 && counts.lowvol === 2
      && min.momentum === pf.PRICE_FACTOR_WINDOWS.ret12m + 1 && min.trend === pf.PRICE_FACTOR_WINDOWS.sma200 && min.kalman === pf.PRICE_FACTOR_WINDOWS.kalman && min.lowvol === pf.PRICE_FACTOR_WINDOWS.vol + 1
      && fp.BACKTEST_FACTOR_LOOKBACK_SESSIONS === min.momentum - 1
      && fp.BACKTEST_MIN_SERIES_CLOSES === fp.BACKTEST_REBALANCE_OFFSETS[0] + 1
      && /closes\.length >= BACKTEST_MIN_SERIES_CLOSES/.test(producer) && !/closes\.length >= \d+\), \{/.test(producer)
      && /deriveRebalanceOffsets\(/.test(longrun) && !/for \(let off = \d+;/.test(longrun);
    detail = JSON.stringify({ counts, min, lookback: fp.BACKTEST_FACTOR_LOOKBACK_SESSIONS, minSeries: fp.BACKTEST_MIN_SERIES_CLOSES, missingRebalanceRows: bt.missingRebalanceRows });
  } catch (error) { detail = error.message; }
  check('v60.26 a backtest rebalance scores each price factor only over its own full lookback (trend 200 closes, Kalman 90, volatility 61, 12-1 momentum 253), and the producer filter and the 10-year offsets derive from the shared constants',
    ok, detail.slice(0, 900));
}
// Backtest must self-disclose that it does not cover the live model's size/value/quality
// factors or its regime-adaptive weights, and the client panel must actually surface that disclosure
// rather than implying the full live composite rank is validated.
check('server backtest discloses its excluded factors and fixed weight regime', /excludedFactors/.test(fetchData) && /weightRegime:\s*'NEUTRAL'/.test(fetchData) && /excludedFactorsReason/.test(fetchData));
check('server backtest accumulates an IC time series artifact', /updateBacktestHistory/.test(fetchData) && /public-data\/backtest-history\.json/.test(fetchData));
check('client backtest panel surfaces the excluded-factors/weight-regime disclosure, not a blanket "validated" claim', /backtest\.excludedFactors/.test(screenerPage) && /backtest\.weightRegime/.test(screenerPage) && (/실시간 적응형 종합 랭크 검증 아님/.test(screenerPage) || /(?:레짐|국면) 틸트 후보는 검증·적용되지 않음/.test(screenerPage)) && !/종합 랭크가 검증 기반/.test(data + screenerPage));

// dividend-unadjusted close systematically understates momentum/trend for
// high-yield names (measured: KO 6m return understated by 1.56pp raw vs adjusted). Factor/backtest
// math must consume the adjusted series; VCP stays on raw OHLC (price-structure pattern, not return).
check('fetchHistory exposes adjusted close alongside raw OHLCV', /adjClose:/.test(fetchData) && /indicators\?\.adjclose\?\.\[0\]\?\.adjclose/.test(fetchData));
check('screener factor enrichment keeps adjusted/raw price basis explicit', /adjCloses:/.test(fetchData) && /hasCompleteAdjusted/.test(fetchData) && /factorPriceSeries/.test(fetchData) && /backtestEligible/.test(fetchData));
check('VCP pattern recognition stays on raw OHLC (not adjusted close)', /_calcVCPServer\(r\.closes, r\.highs, r\.lows, r\.volumes\)/.test(fetchData));
check('backtest cross-sectional scoring is adjusted-close-only and fail-closed', /adjustedCloseStatus/.test(fetchData) && /priceBasis:\s*'adjusted-close-required'/.test(fetchData) && /adjustedCloseExcluded/.test(fetchData) && !/s\.adjCloses.*\? s\.adjCloses : s\.closes/.test(fetchData));
check('backtest publishes native liquidity/cost/rebalance disclosures', /transactionCostBps/.test(fetchData) && /executionModel/.test(fetchData) && /liquidityWindowDays/.test(fetchData) && /rebalanceDates/.test(fetchData) && /uncontrolled-current-membership-only/.test(fetchData));
  const chartProvider = read('src/data/providers/yahoo-chart.js');
  check('browser chart preserves raw OHLC and separate adjusted series', /adjustedCloses:/.test(chartProvider) && /adjustedCloseStatus/.test(chartProvider) && /backtestEligible/.test(chartProvider) && /sourceKind:\s*'T3_PUBLIC_DELAYED'/.test(chartProvider) && /research-history-raw-only/.test(chartProvider));

// Server screener.json RSI and the client's own displayed RSI must agree —
// previously the server used Cutler's RSI (windowed simple average) while the client used
// Wilder's RSI (recursively smoothed), same label, different numbers. Recompute both against
// identical synthetic input rather than trusting that matching source comments mean matching math.
let rsiParityDetail = '';
const rsiParityOk = await (async () => {
  try {
    // The producer's _rsi14 rounds technical/definitions.js rsiWilder; the parity runs the real module.
    const serverSrc = extractFunctionSource(fetchData, '_rsi14');
    // v59.88 (ADR-0003 S6): the client RSI is technical/definitions.js rsiWilder itself (the legacy _calcRSILast wrapper
    // moved into src/domain/technical/snapshot.js, which calls rsiWilder directly).
    if (!serverSrc) { rsiParityDetail = 'could not extract _rsi14 from fetch-data.mjs'; return false; }
    const roundFn = (v, d) => (typeof v === 'number' && isFinite(v)) ? Number(v.toFixed(d)) : null;
    const { rsiWilder } = await import('../src/domain/technical/definitions.js');
    const serverRsi14 = new Function('round', 'rsiWilder', `${serverSrc}\nreturn _rsi14;`)(roundFn, rsiWilder);
    const clientCalcRsiLast = rsiWilder;
    if (!/rsi14 = rsiWilder\(closes, 14\)/.test(readFileSync(join(root, 'src/domain/technical/snapshot.js'), 'utf8'))) { rsiParityDetail = 'snapshot.js rsi14 must be rsiWilder(closes, 14)'; return false; }
    // Deterministic synthetic series long enough (300 bars) for Wilder's smoothing to be well
    // past its warm-up window, matching real usage (screener enrichment runs on ~1y of history).
    const closes = [];
    let p = 100;
    for (let i = 0; i < 300; i++) {
      p += Math.sin(i / 7) * 1.3 + (i % 23 === 0 ? 4 : 0) - (i % 31 === 0 ? 3 : 0) + 0.02;
      closes.push(Math.max(1, p));
    }
    const serverVal = serverRsi14(closes);
    const clientVal = roundFn(clientCalcRsiLast(closes, 14), 1);
    if (typeof serverVal !== 'number' || typeof clientVal !== 'number') {
      rsiParityDetail = `non-numeric result: server=${serverVal} client=${clientVal}`;
      return false;
    }
    const diff = Math.abs(serverVal - clientVal);
    if (diff > 0.5) {
      rsiParityDetail = `server=${serverVal} client=${clientVal} diff=${diff.toFixed(2)} (tolerance 0.5)`;
      return false;
    }
    return true;
  } catch (e) {
    rsiParityDetail = e.message;
    return false;
  }
})();
check('server _rsi14 and client snapshot rsi14 (rsiWilder) are numerically equivalent (P584/R265 parity)', rsiParityOk, rsiParityDetail);

// v59.87 (ADR-0003 S1, review of PR #170) → v59.88 (S6): the client Bollinger band is snapshot.js bollinger over the shared
// SMA. A flat series is a zero-width band at the price (never a band around 0: 100 ×20 once became 200/-200), and fewer
// closes than the period is unknown.
const bbUnknownOk = await (async () => {
  try {
    const { bollinger } = await import('../src/domain/technical/snapshot.js');
    const flat = bollinger(Array(20).fill(100), 20, 2);
    return bollinger(Array(19).fill(100), 20, 2) === null && flat && flat.upper === 100 && flat.lower === 100 && flat.pctB === 0.5;
  } catch { return false; }
})();
check('client Bollinger band is unknown on a short series and exact on a flat one (v59.87, S6 v59.88)', bbUnknownOk);

// FABLE-ARCH-DIAGNOSIS-2026-07-06.md Phase 3 [D-VCP]: server `_calcVCPServer` (fetch-data.mjs) and
// client `_calcVCP` (aio-core.js) are two independently-maintained implementations of the same
// pattern-recognition logic (parallel to the RSI case above) — currently in parameter parity, but
// nothing previously caught it if one side's swing-detection window, base-length lookback, or
// contraction-depth band drifted from the other. Text-contract check (not full behavioral parity
// like RSI above — VCP's differing input shapes, {ok,vcpScore,vcpStage,...} vs separate
// closes/highs/lows/volumes arrays, make a synthetic-data equivalence test disproportionate to what
// this is guarding): confirm the same core numeric literals appear in both extracted function bodies.
let vcpParityDetail = '';
const { RULES: RULES_FOR_VCP } = await import('../src/domain/rules/thresholds.js');
const vcpParityOk = (() => {
  try {
    const serverSrc = extractFunctionSource(fetchData, '_calcVCPServer');
    // v59.88 (ADR-0003 S6): the client VCP is src/domain/technical/snapshot.js vcpOf (the legacy _calcVCP moved there).
    const snapshotSrc = readFileSync(join(root, 'src/domain/technical/snapshot.js'), 'utf8');
    const clientSrc = extractFunctionSource(snapshotSrc, 'vcpOf');
    if (!serverSrc) { vcpParityDetail = 'could not extract _calcVCPServer from the producer source (src/domain/technical/vcp.js)'; return false; }
    if (!clientSrc) { vcpParityDetail = 'could not extract vcpOf from src/domain/technical/snapshot.js'; return false; }
    // Anchored to the actual declaration/expression, not a bare number — a nearby Korean comment
    // documenting the same parameter (e.g. "좌우 N=4봉 기준") would otherwise satisfy a loose
    // `N\s*=\s*4` match on whichever side's comment happens to still say the old value, hiding a
    // real drift in the code itself. Verified by deliberately mutating just the code declaration
    // (not the comment) and confirming a loose pattern missed it before tightening to these.
    // Both sides delegate contractions and the pivot to technical/definitions.js detectContractions
    // (the chart's detector); the old 65-bar / 4-bar-swing / 1-45% literals are gone from both, and must not come back.
    // v59.59 (logic refactor): the client no longer carries its own stage chain — it reads the producer's _calcVCPServer
    // through AIO_ARCH.vcpRead (src/app/bootstrap.js), so parity is delegation; the server's own literals stay pinned.
    const params = [
      { label: 'minimum bar count (60)', re: /\bn\s*<\s*60\b/, serverOnly: true },
      { label: 'shared contraction detector', server: /detectContractions\(bars\)/, client: /_calcVCPServer\(/ },
      { label: 'pivot only from a valid contraction run', server: /const pivot = detected\.valid \? detected\.pivot : null/, client: /return v \? \{ ok: true, \.\.\.v \} : none/ },
      { label: 'no private swing pairing left (N=4 / 1-45%)', re: /\bN\s*=\s*4\s*[;,]|<=\s*45\)\s*ctrs\.push/, absent: true },
      { label: 'no private stage chain in the client', re: /vcpStage\s*=\s*!stage2/, clientAbsent: true },
      { label: 'the client imports the producer function', server: /_calcVCPServer/, client: /import \{ _calcVCPServer \} from '\.\/vcp\.js'/, clientSource: snapshotSrc },
      { label: '52-week full-year rule (v57.86: 240 sessions; one calendar year is 251 US / 245 KR)', server: /fromYearHigh\(price, highs, lows\)[\s\S]*fromHigh\?\.fullYear/, client: /_calcVCPServer\(/, constant: RULES_FOR_VCP.technical.fullYearSessions === 240 },
      { label: 'stage-2 52w-off-high floor (-30)', server: /pct52\s*>=\s*-RULES\.technical\.stage2Gate\.nearHighPct/, client: /_calcVCPServer\(/, constant: RULES_FOR_VCP.technical.stage2Gate.nearHighPct === 30 },
    ];
    const sides = (p) => p.re ? [p.re.test(serverSrc), p.re.test(clientSrc)] : [p.server.test(serverSrc), p.client.test(p.clientSource || clientSrc) && p.constant !== false];
    const mismatches = params.filter((p) => { const [a, b] = sides(p); return p.absent ? a || b : p.clientAbsent ? b : p.serverOnly ? !a : p.re ? a !== b : !(a && b); });
    if (mismatches.length) {
      vcpParityDetail = mismatches.map((p) => `${p.label}: server=${sides(p)[0]} client=${sides(p)[1]}`).join('; ');
      return false;
    }
    return true;
  } catch (e) {
    vcpParityDetail = e.message;
    return false;
  }
})();
check('server _calcVCPServer and client snapshot vcpOf share the same core parameters (Phase 3 D-VCP parity, P2325)', vcpParityOk, vcpParityDetail);
check('telegram digest script extracts topics, tickers, topItems', /topicCounts/.test(fetchTelegram) && /tickerCounts/.test(fetchTelegram) && /topItems/.test(fetchTelegram) && /telegram-public-mirror/.test(fetchTelegram));
check('telegram digest preserves honest rolling-window lineage separately from capped text payloads', /observedItems/.test(fetchTelegram) && /eligibleTextCount/.test(fetchTelegram) && /selectedRawCoveragePct/.test(fetchTelegram) && /retainedItemCount/.test(fetchTelegram));
check('telegram digest regenerates narrative and all-page routing from current artifact', /buildDynamicNarrative/.test(fetchTelegram) && /themes:dynamicNarrative\.themes/.test(fetchTelegram) && /pageMap:dynamicNarrative\.pageMap/.test(fetchTelegram) && /loadRequiredPageIds/.test(fetchTelegram) && /route-owners\.json/.test(fetchTelegram) && /guide:\[\]/.test(fetchTelegram));
check('telegram digest separates the completed 24h lane from the rolling research window', /windowKind:\s*'research-14d'/.test(fetchTelegram) && /current24hWindow/.test(fetchTelegram) && /current24hCoverage/.test(fetchTelegram) && /current24hItems/.test(fetchTelegram) && /14-day research window/.test(fetchTelegram));
check('telegram ticker extraction expands through SCREENER_DB aliases', /loadScreenerAliases/.test(fetchTelegram) && /SCREENER_ALIASES/.test(fetchTelegram) && /screener alias load failed/.test(fetchTelegram));
check('telegram digest registers four channels and fail-closed source catalog', /CHANNEL_CATALOG/.test(fetchTelegram) && /HANAchina/.test(fetchTelegram) && /sourceCatalog/.test(fetchTelegram) && /CHANNELS\.map\(slug/.test(fetchTelegram) && /collectionStatus:'failed'/.test(fetchTelegram));
{
  // The 뉴스 데이터 출처 fold names as many Telegram channels as the digest catalog registers.
  const catalogCount = (fetchTelegram.match(/\{\s*slug:'[^']+'/g) || []).length;
  const guideStart = html.indexOf('id="news-source-guide"');
  const guide = guideStart >= 0 ? html.slice(guideStart, html.indexOf('</ul>', html.indexOf('</ul>', guideStart) + 5)) : '';
  const countLine = (guide.match(/텔레그램: 공개 채널 (\d+)곳/) || [])[1];
  const listLine = (guide.match(/<li>텔레그램: ([^<]+)<\/li>/g) || []).map((line) => line.replace(/<\/?li>|텔레그램: /g, '')).find((line) => !/공개 채널/.test(line)) || '';
  check('v57.76 news source fold telegram count and channel list match the digest catalog', catalogCount === 4 && Number(countLine) === catalogCount && listLine.split(/[·,]/).map((name) => name.trim()).filter(Boolean).length === catalogCount);
}
{
  // Ticker symbols match case-sensitively; ordinary English words must not become tickers.
  const { matchTickers } = await import('./lib/telegram-tickers.mjs');
  const plain = matchTickers('To be or not to be: a cat, a mu, a meta lite plan, a coherent oracle of apple and azure gemini');
  check('P1544 ordinary English words (be/cat/mu/meta/lite/coherent/oracle/apple) are not tagged as tickers', plain.length === 0, plain.join(','));
  const real = matchTickers('BE rose on SOFC demand while Micron and MU, TSMC TPU, Oracle, Coherent and Apple moved');
  check('P1544 uppercase symbols and capitalized names still resolve', ['BE', 'MU', 'TSM', 'ORCL', 'COHR', 'AAPL'].every((t) => real.includes(t)), real.join(','));
  // 2026-10-13 news audit N15/N16: a product name (TPU) relates a company without making it the issuer, and a post
  // naming six or more issuers is a list whose names leave the issuer tally.
  const { classifyPostTickers } = await import('./lib/telegram-tickers.mjs');
  const product = classifyPostTickers('TPU orders rise as SOFC demand grows');
  check('P1711 N16 product names are related tickers, not issuers', product.tickers.length === 0 && ['AVGO', 'BE'].every((t) => product.relatedTickers.includes(t)) && !real.includes('AVGO'), JSON.stringify(product));
  const list = classifyPostTickers('Net buying TOP: NVDA, AMZN, TSMC, Oracle, Tesla, Micron');
  check('P1711 N15 six-or-more-issuer list posts leave the issuer tally', list.tickers.length === 0 && list.listTickers.length >= 6, JSON.stringify(list));
  check('P1544 telegram producer delegates ticker matching to the case-sensitive matcher', /classifyPostTickers\(stripLinks\(text\), SCREENER_ALIASES\)/.test(fetchTelegram) && !/\['BE', \/\\bBE\\b\|Bloom Energy\|SOFC\/i\]/.test(fetchTelegram));
}
{
  // 2026-10-13 news audit N01/N04/N09/N10/N11/N12/N13: ticker memos name their issuer or stay empty, rotate over
  // the universe, carry KST dates without the publisher in the text; market news caps paraphrases of one story.
  const fd = await import('./fetch-data.mjs');
  const now = Date.parse('2026-10-13T08:00:00Z');
  const at = (h) => now - h * 3600000;
  const wrong = [['V', 'Visa', 'Nvidia (NVDA) vs. Broadcom (AVGO): Which AI Stock Is a Better Buy?'], ['MA', 'Mastercard', 'MA Financial Group Issues Shares'],
    ['DE', 'Deere & Co', 'Edel SE shares fall'], ['LIN', 'Linde', 'Taiwan Stock Exchange Chairman Lin Hsiu-ming: In Talks'], ['NOW', 'ServiceNow', 'Microsoft Now Has 3 Generations of Its Own AI Chips'],
    ['LOW', 'Lowe\'s', 'WEN Stock Heads From A 12-Year Low'], ['BROS', 'Dutch Bros', 'Warner Bros. Discovery stock rises']];
  const leaked = wrong.filter(([sym, name, title]) => fd.selectTickerNewsMemo([{ title, source: 'Reuters', ts: at(2) }], { sym, name, nowMs: now }));
  check('P1709 N01 ticker memo keeps only headlines that name the issuer (fail-closed)', leaked.length === 0, leaked.map((x) => x[0]).join(','));
  const memo = fd.selectTickerNewsMemo([{ title: 'Deere Raises Outlook As Farm Demand Recovers - Reuters', source: 'Reuters', ts: Date.parse('2026-10-12T22:30:00Z') },
    { title: 'Deere stock price target raised - MarketBeat', source: 'MarketBeat', ts: at(1) }], { sym: 'DE', name: 'Deere & Co', nowMs: now });
  check('P1709 N05/N09/N10 memo drops low-quality sources, dates in KST, keeps the publisher out of the text', memo?.memo === '[10-13] Deere Raises Outlook As Farm Demand Recovers' && memo.sources[0] === 'Reuters', JSON.stringify(memo));
  const eligible = Array.from({ length: 768 }, (_, i) => `S${i}`);
  const covered = new Set();
  for (let run = 0; run < 12; run += 1) fd.planTickerNewsTargets(eligible, run * fd.TICKER_NEWS_ROTATION_SLOT_MS).targets.forEach((sym) => covered.add(sym));
  check('P1709 N04 ticker news keeps the 90 cap and reaches every eligible stock by rotation', fd.planTickerNewsTargets(eligible, now).targets.length === fd.TICKER_NEWS_RUN_CAP && covered.size === eligible.length, `covered=${covered.size}`);
  check('P1709 N04/N21 producer records why a memo is empty and carries only verified memos', /applyTickerNewsResults\(data,/.test(fetchData) && /'rotation-pending'/.test(fetchData) && /'fetch-failed'/.test(fetchData) && /prior\.newsMemoVerified === true/.test(fetchData) && !/\.slice\(0, 90\)/.test(fetchData));
  const cap = fd.createNewsTopicCap();
  const saudi = ['Oil prices rise on Saudi Arabia attacks', 'Oil prices spike after Houthi attacks on Saudi airports', 'Oil Jumps 2% as Saudi Attacks Revive Hormuz Fears', 'Oil Prices Recover as Saudi Arabia Attacks Offset Diesel Supply'];
  const taken = saudi.filter((title) => { if (cap.full(title)) return false; cap.add(title); return true; });
  check('P1710 N11 market news allows at most two paraphrases sharing the same key entities', taken.length === 2, taken.join(' | '));
  check('P1710 N12 CFD-broker desks are low-quality sources (host-normalised)', fd.newsSourceLabel('https://www.tmgm.com/') === 'tmgm.com' && /low-quality-source/.test(fd.scoreServerNewsItem({ title: 'Gold fails to sustain a break above $4,200, US CPI in focus', source: fd.newsSourceLabel('www.tmgm.com') }).selectionReason)
    && /low-quality-source/.test(fd.scoreServerNewsItem({ title: 'Dow Jones open 190 pts higher as investors eye bank earnings', source: 'Invezz' }).selectionReason));
  check('P1710 N13 promise-of-wealth headlines are clickbait', fd.scoreServerNewsItem({ title: 'Adding Nvidia During The Current Uncertainty is How Fortunes Are Made', source: 'Reuters' }).selectionReason === 'clickbait-filter');
}

check('app loads server data artifact', /artifactUrl\('data\.json'\)/.test(read('src/data/server-data.js')) && /async function _aioLoadServerData\(/.test(data));
check('app applies quotes, macro, F&G, news, telegram, LLM, and native screener metadata', /applyLiveQuotes\(d\.quotes\)/.test(data) && /DATA_SNAPSHOT/.test(data) && /_applyFearGreedScore/.test(data) && /_aioApplyNewsBackstop/.test(data) && /_aioLoadServerTelegramDigest/.test(data) && /_serverMarketAnalysis/.test(data) && /_aioApplyNativeScreenerState/.test(data) && /aio:nativeScreenerReady/.test(data));
// The coverage/age gate lives in src/domain/market/breadth/screener-breadth.js, which every breadth reader asks.
{
  const { readScreenerBreadth } = await import('../src/domain/market/breadth/screener-breadth.js');
  // A fixed Wednesday clock. On the wall clock the 97 h row read as current on Tuesdays 05-09Z (a pre-open
  // Friday observation counts as Friday's session, one behind Monday, inside the 12 h grace), so CI on 11-03 data
  // commits failed nine times in a row and held every later release UNATTESTED.
  const now = Date.parse('2026-10-14T23:00:00Z');
  const us = (extra) => ({ schemaVersion: '1.0', source: 'fixture', segments: { us: { above5: 40, above20: 35, above50: 36, above200: 52, advanceRatio: 0.6, coveragePct: 97, eligible: 700, observedAt: new Date(now - 3600000).toISOString(), ...extra } } });
  check('app gates and applies screener breadth with observation time and coverage', /_aioApplyScreenerBreadth/.test(data) && /breadthScreener/.test(data)
    && readScreenerBreadth(us({}), now).us !== null && readScreenerBreadth(us({ coveragePct: 84 }), now).us === null
    && readScreenerBreadth(us({ observedAt: new Date(now - 97 * 3600000).toISOString() }), now).us === null);
}
check('v57.78: quant readiness audit had no production caller and stays retired (research-only ranking contract is enforced by validate-screener-artifact)', !/getQuantReadinessAudit/.test(data)); // text-pin-ok: retirement absence
check('native screener only admits versioned log-scale Kalman fields and preserves stale backtest disclosure', /factor\.kalmanScale/.test(screenerProvider) && /kalmanVelConf/.test(screenerProvider) && /kalmanInnovZ/.test(screenerProvider) && /backtest:\s*artifact\.backtest/.test(screenerProvider) && !/function _aioScreenerFactorBacktest/.test(data)); // The legacy old-scale withholding left with its only reader (the deleted factor-backtest diagram); the producer writes log_pct_day (scripts/lib/factors.mjs)
check('app exposes public-data operational meta', /window\._serverDataMeta/.test(data) && /fredHasKey/.test(data) && /marketAnalysisOk/.test(data) && /telegramMemoOverlay/.test(data));
check('P1421 core data pipeline audit exposes publicData and shared AI availability', /getDataPipelineAudit/.test(core) && /publicData/.test(core) && /server FRED_API_KEY not configured/.test(core) && /if \(!serverPublicData\.marketAnalysisOk\)/.test(core) && /server AI market analysis unavailable; shared Worker configuration, budget or provider response needs verification/.test(core));
check('v57.78: AIO.getOperationalHealth had no production caller and stays retired', !/getOperationalHealth/.test(core)); // text-pin-ok: retirement absence

check('v60.42 chat consumes news context (the news tool over newsCache) and screener memo (the comparison sample)', /function _buildNewsContext\(/.test(chat) && /newsCache/.test(chat) && /root\._buildNewsContext\(/.test(read('src/ai/tools/market-tools.js')) && /if \(r\.memo\) lines\.push\('   메모: '/.test(read('src/ai/context/screener-query.js')));
check('news Korean translation and local insight fallback are wired', /_aioBuildNewsLocalKoreanInsight/.test(data) && /_aioGetNewsTranslation/.test(data) && /ko_explain/.test(data));
// The Korean rewrite brief renderer was never called (its #news-korean-rewrite-brief slot stayed hidden);
// the renderer trio and slot were retired. The per-item ko_rewrite/ko_section/ko_market fields stay.
check('P1753 news Korean rewrite fields stay on items and the uncalled rewrite brief stays retired', /ko_rewrite/.test(data) && /ko_section/.test(data) && /ko_market/.test(data) && !/_aioBuildNewsKoreanRewriteBrief|_aioRenderNewsKoreanRewriteBrief/.test(data) && !/news-korean-rewrite-brief/.test(read('index.html')));
// P1391: an untranslated headline is shown as written; no generated category sentence and no [EN]/[번역 중] prefixes.
const displayTitle = (() => {
  const sandbox = { isKoreanText: (text) => /[가-힣]/.test(String(text || '')), _translationCache: new Map(), _tcKey: (text) => text, window: {} };
  runInNewContext(data.slice(data.indexOf('function _aioTitleWithoutSource('), data.indexOf('function _aioDescRepeatsTitle(')), sandbox);
  return sandbox.getDisplayTitle;
})();
check('P1391 market news title shows the original headline when no translation exists', !/_aioBuildNewsVisibleFallbackTitle/.test(data)
  && displayTitle({ title: 'Fed holds rates steady - Reuters', source: 'Reuters' }) === 'Fed holds rates steady'
  && displayTitle({ title: 'Fed holds rates steady', titleKoFailed: true }) === 'Fed holds rates steady'
  && displayTitle({ title: 'Fed holds rates steady', titleKo: '연준 금리 동결' }) === '연준 금리 동결' && !/\[EN\]\s*'\s*\+/.test(data) && !/\[번역 중\]\s*'\s*\+\s*\(item\.title/.test(data));
check('P1753 market news native surface consumes normalized server/RSS items before Telegram fallback', /buildNewsSurfaceModel/.test(newsPage) && /selectNewsItems/.test(newsPage) && /_aioApplyNewsBackstop/.test(data) && /_aioApplyTelegramDigestToScreenerDb/.test(data) && /id="live-news-feed"/.test(read('index.html')));
check('news selection audit exposes score criteria and surface eligibility', /getNewsSelectionAudit/.test(data) && /scoreBuckets/.test(data) && /scoreReasons/.test(data) && /homeEligible/.test(data) && /marketNewsEligible/.test(data) && /unverified=-8/.test(data));
check('server news backstop preserves score tier and news-cycle metadata', /newsCycleStart/.test(data) && /newsCycleEnd/.test(data) && /serverCycleTrusted/.test(data) && /isFinite\(Number\(n\.score\)\)/.test(data));
check('all primary news surfaces use KST 08:00 completed 24h cycle', /home:\s*\{[\s\S]{0,260}newsCyclePolicy:\s*'kst-0800-completed-24h'[\s\S]{0,120}windowHours:\s*24/.test(data) && /market-news'[\s\S]{0,320}newsCyclePolicy:\s*'kst-0800-completed-24h'[\s\S]{0,120}windowHours:\s*24/.test(data) && /newsCycle:\s*cycleWindow/.test(data)); // The legacy filterByKst0800NewsCycle left with the home news list
check('P1601 market-news labels derive completed 24h cycle rather than a stale today label', /id="news-important-title">중요 뉴스<\/h2>/.test(marketNewsHtml) && /id="news-important-list"/.test(marketNewsHtml) && /가장 새 기사\(\$\{poolEnd\.date\}/.test(newsPage) /* v60.75: one window per page (the subtitle); the 24h end is the heading hover */ && !/최근 48시간|48시간 이내|필터:\s*48시간/.test(marketNewsHtml));
check('market-news empty state uses 24h completed-cycle wording', /08:00 KST까지 24시간/.test(newsPage) && !/완료 24h/.test(newsPage) && !/48.?\uC2DC\uAC04/.test(newsPage));
// The briefing no longer carries a news list (moved to the news screen's important/full split);
// its native owner renders the connected read, and no surface writes the retired list.
check('briefing primary feed has a native owner and no legacy primary DOM writer', /route === 'briefing'/.test(newsPage) && /renderBriefingRead/.test(newsPage) && /pickImportantNews/.test(newsPage) && !/briefing-live-news-list/.test(newsPage) && !/briefing-live-news-list/.test(core) && !/briefing-live-news-list/.test(data));
check('macro primary quote/FRED surface has a native owner and legacy writers fence native elements', /renderLiveQuotes/.test(marketPage) && /renderSnapshotMetrics/.test(marketPage) && /aioMacroRenderer/.test(marketPage) && /_aioIsNativeMacroElement/.test(data) && /_aioIsNativeMacroElement\(el\)/.test(data) && /closest\('#page-macro\[data-aio-architecture-renderer="native"\]'\)/.test(data));
check('fxbond primary quote/MOVE surface has a native owner and legacy writers fence native elements', /renderFxbond/.test(marketPage) && /aioFxbondRenderer/.test(marketPage) && /function _aioIsNativeFxbondElement/.test(data) && /page-fxbond\[data-aio-architecture-renderer="native"\]/.test(data) &&!/function\s+updateRiskMonitor\s*\(/.test(pagesSource) /* v57.77: the aio-pages [data-snap] writer was retired, not fenced */);
// The breadth page is the native trend-card board (breadth-board.js) over the dated history artifact.
check('P827 v57.60 breadth primary current-metric surface has a native artifact owner and no legacy writer remains', /renderBreadthBoard\(\{ documentRef, root \}\)/.test(marketPage) && /aioBreadthRenderer/.test(marketPage) && /buildCloseSeries\(history, 'breadth50'\)|pctSeries\('breadth50'\)/.test(read('src/ui/components/breadth-board.js')) && !/_aioIsNativeBreadthElement|function updateBreadthBars/.test(data + read('js/aio-ui.js')) /* v57.60: legacy breadth writers retired */);
check('news consumers do not directly reuse rolling 48h newsCache filters', !/filterByAge\(newsCache,\s*48\)/.test(data) && !/48시간 이내 한국 관련 뉴스|뉴스 피드 자동 추출[\s\S]{0,80}48시간/.test(html));
check('chat consumes Korean news translation context', /_aioGetNewsTranslation/.test(chat) && /ko_rewrite/.test(chat) && /ko_market/.test(chat) && /ko_explain/.test(chat) && /ko_impact/.test(chat) && /ko_action/.test(chat));
check('Telegram digest reaches SCREENER_DB memo', /_aioApplyTelegramDigestToScreenerDb/.test(data) && /_telegramMemoOverlay/.test(data) && /memoOverlay/.test(data));
// The 000660.KS memo carried an unrelated "프리마켓 주요 종목 동향 GLND (+69.70%)" post and
// 005930.KS an ASML call. A post reaches a memo only when its shown text names the ticker or the company; and a
// category's focus is a post whose primary tag it is, so one post never stands for several categories.
{
  const memoSrc = ['_aioTelegramDigestMemoDate', '_aioCleanTelegramMemoText', '_aioTelegramTextNames', '_aioBuildTelegramMemoOverlay'].map((name) => extractFunctionSource(data, name)).join('\n');
  const sandbox = { SCREENER_DB: [{ sym: '000660.KS', name: 'SK하이닉스' }, { sym: '005930.KS', name: '삼성전자' }, { sym: 'NVDA', name: 'NVIDIA' }] };
  let overlay = null;
  try {
    overlay = runInNewContext(`${memoSrc}\n_aioBuildTelegramMemoOverlay(raw, {})`, { ...sandbox, raw: { generatedAt: '2026-10-15T07:00:00Z', current24hItems: [
      { tickers: ['000660.KS'], score: 90, summary: '2026년 10월 14일 프리마켓 주요 종목 동향 상승 종목 GLND (+69.70%) 트럼프가 그린란드에서 대규모 석유·가스·광물 탐사를 시작할 것이라고 발표. LQDA...' },
      { tickers: ['TSM', '005930.KS'], score: 80, summary: 'ASML FY3Q26 컨퍼런스콜 주요 코멘트 AI 투자 가시성 확대 — 주문 시계 2029~2030년까지 연장' },
      { tickers: ['000660.KS'], score: 70, summary: "SK하이닉스, HBM4 후공정 장비 일부 물량 내년으로 '연기' - 딜사이트" },
      { tickers: ['NVDA', '005930.KS'], score: 60, summary: 'NVDA 실적 발표 전 삼성전자 HBM 공급 기대' }
    ] } });
  } catch (error) { overlay = { error: error.message }; }
  const memo = overlay?.byTicker || {};
  check('v57.81 the 000660 memo does not get the GLND post', !!memo['000660.KS'] && !/GLND/.test(memo['000660.KS']), JSON.stringify(overlay));
  check('v57.81 a post that names neither the ticker nor the company is not attached (ASML call → 005930.KS)', !/ASML/.test(memo['005930.KS'] || ''), memo['005930.KS'] || '');
  check('v57.81 clean: a ticker or company named in a post still gets its memo', /SK하이닉스, HBM4/.test(memo['000660.KS'] || '') && /삼성전자 HBM/.test(memo['005930.KS'] || '') && /NVDA 실적/.test(memo.NVDA || ''), JSON.stringify(memo));
  const sampleSrc = extractFunctionSource(data, '_aioBuildTelegramRuntimeNarrative');
  let narrative = null;
  try {
    narrative = runInNewContext(`${sampleSrc}\n_aioBuildTelegramRuntimeNarrative(raw)`, { _TG_PAGE_TAGS: {}, raw: { topicCounts: { macro: 3, geo: 2, semi: 2 }, broadItems: [
      { tags: ['macro', 'geo', 'semi'], summary: '프리마켓 브리핑 — 금리·중동·반도체' }, { tags: ['geo'], summary: '호르무즈 해협 긴장' }, { tags: ['semi', 'earnings'], summary: 'HBM4 공급 계약' }
    ] } });
  } catch (error) { narrative = { error: error.message }; }
  const focus = Object.fromEntries((narrative?.categories || []).map((row) => [row.id, row.focus]));
  check('v57.81 a category focus comes from its primary-tag posts, with no reuse across categories', /프리마켓 브리핑/.test(focus.macro || '') && /호르무즈/.test(focus.geo || '') && /HBM4/.test(focus.semi || ''), JSON.stringify(focus));
  check('v57.81 the producer picks a category focus by primary tag', /function bestTextForTag\(tag\) \{\s*const hit = items\.filter\(it => Array\.isArray\(it\.tags\) && it\.tags\[0\] === tag && it\.text\)/.test(fetchTelegram));
}
check('Telegram runtime replaces stale static narrative with dynamic artifact fields', /themes:\s*Array\.isArray\(raw\.themes\)/.test(data) && /categories:\s*Array\.isArray\(raw\.categories\)/.test(data) && /pageMap:\s*raw\.pageMap/.test(data) && /window\.AIO\.getTelegramPageCoverageAudit = function/.test(read('js/aio-qa-audits.js')));
check('client current Telegram feed uses only the digest current24h lane', /rawCurrent24hItems/.test(data) && /AIO_TELEGRAM_CURRENT_ITEMS/.test(data));
check('news native summary projects count, source, risk, sentiment, and shared-cut status', /renderNewsSummary/.test(newsPage) && /news-24h-count/.test(newsPage) && !/news-risk-count|news-sent-score/.test(newsPage) && /last-fetch-time/.test(newsPage)); // sentiment/risk strip retired
check('browser tests cover Telegram memo injection', /T831[\s\S]{0,2400}SCREENER_DB memo/.test(tests));

// v51.94/Phase 2 [B6]: getScreenerSymbols() must read the JSON artifact, not regex-scrape
// js/aio-data.js source text (the old "\n];" boundary search was a fragile string-search bound).
// The official US listing is produced by refresh-screener (the workflow that owns screener-universe), staged
// with the other screener artifacts and validated in the same run; its producer contract is ci-us-listings-check.mjs.
check('v57.81 us-listings producer runs, validates and is staged in refresh-screener',
  /node scripts\/build-us-listings\.mjs\n\s+node scripts\/ci-us-listings-check\.mjs/.test(screenerRefresh)
  && workflowPublishes('refresh-screener.yml', 'public-data/us-listings.json')
  && !workflowPublishes('refresh-data.yml', 'public-data/us-listings.json') && !/us-listings/.test(read('.github/workflows/refresh-data.yml')));
check('getScreenerSymbols reads screener-universe.json, not source-text regex', /screener-universe\.json/.test(fetchData) && !/src\.indexOf\('\\n\];'/.test(fetchData));
// Drift check: public-data/screener-universe.json must be exactly what
// scripts/sync-screener-universe.mjs would regenerate from js/aio-data.js's current SCREENER_DB
// right now — catches "edited SCREENER_DB, forgot to re-run the sync script" before it ships.
// The clock-shift runs below move a child's wall clock through the shared preload (also ci-clock-shift-check's).
const shiftedClockEnv = (days) => days ? { ...process.env, AIO_CLOCK_OFFSET_MS: String(days * 864e5),
  NODE_OPTIONS: `${process.env.NODE_OPTIONS || ''} --import=${pathToFileURL(join(root, 'scripts/lib/clock-offset.mjs')).href}`.trim() } : process.env;
{
  const sync = spawnSync(process.execPath, [join(root, 'scripts/sync-screener-universe.mjs'), '--check'], { encoding: 'utf8' });
  check('public-data/screener-universe.json is in sync with js/aio-data.js SCREENER_DB', sync.status === 0, (sync.stdout + sync.stderr).trim().slice(0, 400));
  // The same rebuild a year from now must give the same file: a clock-derived field in the mirror made this check fail
  // on day 31 after the last universe review with no change to the source, and every deploy stopped.
  const future = spawnSync(process.execPath, [join(root, 'scripts/sync-screener-universe.mjs'), '--check'], { encoding: 'utf8', env: shiftedClockEnv(366) });
  check('v59.99 the screener-universe mirror does not change with the calendar', future.status === 0, (future.stdout + future.stderr).trim().slice(0, 400));
}
// v60.18 (failure class: a gate that expires): the v59.99 check above covered one generator. Every generator a gate runs
// in --check mode compares a checked-in file with a rebuild, so each must give the same verdict 45 days and a year from
// now; a clock-derived field in any of them stops every CI run, and with it Pages, on the day it flips (11/12: 14 h 44 m).
// Discovered from scripts/ (a non-gate script that takes --check), so a new generator is covered without a list.
{
  const { spawn } = await import('node:child_process');
  const { readdirSync } = await import('node:fs');
  // Not generators: the agent hook and the cloud-session bootstrap take --check as a dry-run of their own work.
  const NOT_GENERATORS = new Set(['agent-hook.mjs', 'cloud-session-setup.mjs']);
  const generators = readdirSync(join(root, 'scripts')).filter((name) => name.endsWith('.mjs') && !name.startsWith('ci-') && !NOT_GENERATORS.has(name)
    && /(^|[\s'"`])--check\b/.test(readFileSync(join(root, 'scripts', name), 'utf8')));
  const runCheck = (name, days) => new Promise((resolveRun) => {
    const child = spawn(process.execPath, [join(root, 'scripts', name), '--check'], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'], env: shiftedClockEnv(days) });
    let out = '';
    child.stdout.on('data', (chunk) => { out += chunk; }); child.stderr.on('data', (chunk) => { out += chunk; });
    child.on('close', (status) => resolveRun({ status, out: out.trim().slice(-300) }));
  });
  const verdicts = await Promise.all(generators.map(async (name) => [name, await Promise.all([0, 45, 366].map((days) => runCheck(name, days)))]));
  check('v60.18 the clock-shift sweep found the check-mode generators', generators.includes('sync-screener-universe.mjs') && generators.includes('generate-workspace-state.mjs'), generators.join(','));
  for (const [name, [now, later, year]] of verdicts) {
    check(`v60.18 ${name} --check gives the same verdict 45 days and a year from now`, later.status === now.status && year.status === now.status,
      `now=${now.status} +45d=${later.status} +366d=${year.status} ${(later.status !== now.status ? later : year).out}`);
  }
  // v60.19 (Codex audit research-expiry-v6016): the same class on the fast publish path. A hand-kept artifact the publish
  // gates read (public-data/structural-data-research.json, refreshed by hand) going past its window must not stop the
  // quote/news publish: refresh-data.yml's web-research gate gives the same verdict 45 days and a year from now. Only the
  // hand-kept artifact ages: the producer-refreshed AAII row is set to 'unavailable' (its own warn path) in the copy.
  const { mkdtempSync: mkTmp, writeFileSync: writeTmp, rmSync: rmTmp } = await import('node:fs');
  const { tmpdir: tmpRoot } = await import('node:os');
  const researchDir = mkTmp(join(tmpRoot(), 'aio-research-clock-'));
  try {
    const dataCopy = JSON.parse(read('public-data/data.json'));
    dataCopy.marketSurveys = { ...(dataCopy.marketSurveys || {}), aaii: { status: 'unavailable', allowedUse: 'reference-only' } };
    writeTmp(join(researchDir, 'data.json'), JSON.stringify(dataCopy));
    const researchArgs = ['--data', join(researchDir, 'data.json'), '--evidence', join(root, 'public-data/structural-data-research.json')];
    const research = await Promise.all([0, 45, 366].map((days) => new Promise((resolveRun) => {
      const child = spawn(process.execPath, [join(root, 'scripts/ci-web-research-contract-check.mjs'), ...researchArgs], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'], env: shiftedClockEnv(days) });
      let out = '';
      child.stdout.on('data', (chunk) => { out += chunk; }); child.stderr.on('data', (chunk) => { out += chunk; });
      child.on('close', (status) => resolveRun({ status, out: out.trim().slice(-300) }));
    })));
    check('v60.19 refresh-data.yml runs the web-research gate on the publish path', /node scripts\/ci-web-research-contract-check\.mjs/.test(read('.github/workflows/refresh-data.yml')));
    check('v60.19 the publish-path web-research gate passes now, 45 days and a year from now (a stale hand-kept record warns, never blocks)',
      research.every((run) => run.status === 0) && /"stale":true/.test(research[2].out), research.map((run, i) => `${[0, 45, 366][i]}d=${run.status} ${run.out}`).join(' | '));
  } finally { rmTmp(researchDir, { recursive: true, force: true }); }
  // ...and the operator hears about it ahead of time: 29 days before the 180-day window ends the expiry check raises
  // the watchdog alert (the issue opens), before the value is held as expired.
  const research = JSON.parse(read('public-data/structural-data-research.json'));
  const aheadAt = new Date(Date.parse(research.checkedAt) + (180 - 29) * 864e5).toISOString();
  const ahead = spawnSync(process.execPath, [join(root, 'scripts/ci-manual-reference-expiry-check.mjs'), '--now', aheadAt, '--github-output'], { cwd: root, encoding: 'utf8', env: { ...process.env, GITHUB_OUTPUT: join(tmpRoot(), `aio-expiry-${process.pid}.txt`) } });
  const aheadOut = (() => { try { return readFileSync(join(tmpRoot(), `aio-expiry-${process.pid}.txt`), 'utf8'); } catch { return ''; } })();
  check('v60.19 the expiry watchdog alerts 29 days before the structural research record expires', ahead.status === 0 && /alert=true/.test(aheadOut) && /due:structuralResearch@/.test(aheadOut), `${ahead.status} ${aheadOut} ${(ahead.stdout + ahead.stderr).slice(-300)}`);
  rmTmp(join(tmpRoot(), `aio-expiry-${process.pid}.txt`), { force: true });
}
// ── P1449: 종목 identity — SCREENER_DB/registry name vs the issuer's own SEC entity name. ──
// A ticker must name one issuer everywhere. The 2026-10 review caught 'A' being
// labelled Avantor on themes/screener while the 재무 screen correctly showed Agilent (AVTR is a
// different, absent ticker). Model names drift between vendor forms, so the comparison is a
// normalized (corporation/INC suffix-insensitive, case/hyphen-insensitive) token-first-name match,
// with the light fixture pinning the concrete incident and warnings for newly observed drifts.
try {
  // The full ledger is producer-only (data-store branch); the projection keeps entityName per row.
  const secFund = JSON.parse(exists('public-data/sec-fundamentals.json') ? read('public-data/sec-fundamentals.json') : read('public-data/sec-fundamentals-summary.json'));
  const universeRows = JSON.parse(read('public-data/screener-universe.json')).universe || [];
  const normalizeIssuerName = (value) => String(value || '')
    .toUpperCase().replace(/[,.\(\)]/g, ' ').replace(/\b(INC|INCORPORATED|CORPORATION|CORP|LTD|LIMITED|CO|COMPANY|PLC|NV|SA|CLASS)\b/g, ' ')
    .replace(/\s+/g, ' ').trim();
  // Gating needs to stay cheap and readable — the incident pin only ('A').
  const agilentUniverse = universeRows.find((row) => row?.sym === 'A');
  check("P1460 screener universe ticker 'A' is Agilent (not Avantor — that is AVTR)",
    !/AVANTOR/i.test(String(agilentUniverse?.name || '')) && /AGILENT/i.test(String(agilentUniverse?.name || '')),
    `A maps to ${agilentUniverse?.name}`);
  // Warn (not fail): many SEC entity names legitimately differ from vendor short names, so a
  // hard equality gate would be noise; the printed warning keeps the drift visible each run.
  const secSymbols = universeRows.filter((row) => secFund.data?.[row.sym]?.entityName);
  const drifts = secSymbols.filter((row) => normalizeIssuerName(row.name).split(' ')[0] && normalizeIssuerName(secFund.data[row.sym].entityName).split(' ')[0]
    && normalizeIssuerName(row.name).split(' ')[0] !== normalizeIssuerName(secFund.data[row.sym].entityName).split(' ')[0]);
  if (drifts.length) {
    console.warn(`[data-pipeline] P1449 issuer-name drift between SCREENER_DB and SEC entityName (information): ${drifts.slice(0, 8).map((row) => `${row.sym}: "${row.name}" vs "${secFund.data[row.sym].entityName}"`).join(' | ')}${drifts.length > 8 ? ` (+${drifts.length - 8} more)` : ''}`);
  }
} catch (error) {
  console.warn(`[data-pipeline] P1449 issuer identity cross-check could not read its artifacts: ${error.message}`);
}
// ── v60.85: the shipped SEC record and the fiscal history name one latest fiscal year. ──
// 재무 공시 and the 종목 AI packet print the record's year (sec-fundamentals-summary.json observedAt) over figures 재무 한눈에
// takes from the history (sec-fiscal-history.json); both are written by one build-sec-runtime-projection run, from the
// record's top-level year and its PIT observations. A record older than its history would label one year's figures with
// another's, so the count is reported (a warning: the cause is a producer run, not this checkout). The producer-only ledger
// (sec-fundamentals.json, gitignored) is not what the page loads, so it is not compared.
{
  const lastHistoryEnd = (series) => String(series || '').split(';').map((part) => part.split(':')[0]).filter((end) => /^\d{4}-\d{2}-\d{2}$/.test(end)).sort().at(-1) || null;
  const recordBehindHistory = (records = {}, history = {}) => Object.entries(records).filter(([symbol, record]) => {
    const last = lastHistoryEnd(history[symbol]);
    return last && /^\d{4}-\d{2}-\d{2}/.test(String(record?.observedAt || '')) && String(record.observedAt).slice(0, 10) < last;
  }).map(([symbol, record]) => `${symbol} ${String(record.observedAt).slice(0, 10)}<${lastHistoryEnd(history[symbol])}`);
  // Fixture: an AAPL-like record one fiscal year behind, an AEM-like record sixteen years behind, a current one, a record
  // without history and a history without a record.
  const fixture = recordBehindHistory({ AAPL: { observedAt: '2025-09-27' }, AEM: { observedAt: '2009-12-31' }, MSFT: { observedAt: '2026-06-30' }, NOHIST: { observedAt: '2025-12-31' } },
    { AAPL: '2024-09-28:391035:93736;2025-09-27:416161:112010;2026-09-26:478834:132175', AEM: '2024-12-31:8285:1895;2025-12-31:11907:4461', MSFT: '2025-06-30:281724:101832;2026-06-30:330000:120000', ORPHAN: '2025-12-31:1:1' });
  check('v60.85 the record-behind-history count names an issuer whose shipped FY record is older than its fiscal history (AAPL one year, AEM sixteen) and nothing else',
    fixture.join('|') === 'AAPL 2025-09-27<2026-09-26|AEM 2009-12-31<2025-12-31', fixture.join('|'));
  try {
    const summary = JSON.parse(read('public-data/sec-fundamentals-summary.json'));
    const history = JSON.parse(read('public-data/sec-fiscal-history.json'));
    const behind = recordBehindHistory(summary.data || {}, history.data || {});
    if (behind.length) console.warn(`[data-pipeline] v60.85 ${behind.length} of ${Object.keys(summary.data || {}).length} shipped SEC records name an older fiscal year than their fiscal history (warning): ${behind.slice(0, 8).join(' | ')}${behind.length > 8 ? ` (+${behind.length - 8} more)` : ''}`);
  } catch (error) {
    console.warn(`[data-pipeline] v60.85 record-vs-history fiscal year count could not read its artifacts: ${error.message}`);
  }
}

check('data pipeline contract is wired into CI', qaPipeline.profiles?.full?.includes('core') && Object.values(qaPipeline.groups || {}).flatMap((group) => group.gates || []).some((gate) => gate.script === 'scripts/ci-data-pipeline-contract-check.mjs'));
const lineageAuditSource = read('scripts/ci-data-lineage-audit.mjs');
check('P1283/R634 lineage freshness reference uses the wall clock and ignores ambient overrides', /const NOW = createAuditTime\(\);/.test(lineageAuditSource) && !/process\.env\.AIO_LINEAGE_AS_OF/.test(lineageAuditSource));
check('P1287/R637 live-core freshness has no market-closed age waiver', !/marketClosedGraceEligible|deriveMarketSession|isLatestUsRegularClose/.test(lineageAuditSource) && /policy\.maxAgeHours != null && age\.ageHours > policy\.maxAgeHours/.test(lineageAuditSource));
const runtimeDataSource = read('js/aio-data.js');
const operationsStatusSource = read('scripts/build-operations-status.mjs');
check('P1291/R641 browser and operations status never waive stale live-core freshness at market close',
  !/marketClosedGrace|_utcDay/.test(runtimeDataSource)
  && serverMetaFixture({}, '2026-09-26T00:30:00.000Z').liveCoreEligible === false
  && serverMetaFixture({}, '2026-09-26T00:30:00.000Z').marketCyclePublished === true
  && !/marketClosedGrace|utcDay/.test(operationsStatusSource)
  && /fresh: withinSla && coverageComplete && quoteQualityComplete/.test(operationsStatusSource));
const assessAge = serverData.isStrictLiveCoreFreshnessAge;
const strictLiveCoreAgeFixtures = assessAge(12 * 60 * 60 * 1000) === true && assessAge(12 * 60 * 60 * 1000 + 1) === false && assessAge(-1) === false && assessAge(NaN) === false;
check('P1295/R645 + P1296/R646 runtime uses fixed exact 12h age and rejects future, +1ms, and metadata overrides',
  strictLiveCoreAgeFixtures
  && serverMetaFixture({ marketCycleFreshnessSlaHours: 48 }, '2026-09-13T15:16:10.361Z').liveCoreEligible === false
  && !/marketCycleFreshnessSlaHours/.test(runtimeDataSource)
  && /const MARKET_CYCLE_FRESHNESS_SLA_MS = 12 \* 60 \* 60 \* 1000/.test(operationsStatusSource)
  && !/Number\(data\?\.meta\?\.marketCycleFreshnessSlaHours/.test(operationsStatusSource));
const legacyNewsSignalSource = (read('js/aio-core.js') + String.fromCharCode(10) + read('js/aio-qa-audits.js')) /* P1329: audits live in the QA bundle */;
const legacyNewsFacadeSource = read('src/legacy/compatibility-facade.js');
check('P1288/R638 legacy news aggregate and every action consumer require the shared sufficient-sample contract',
  /configuredMinNewsSample = Number\(window\.AIO_ARCH && window\.AIO_ARCH\.MIN_NEWS_ANALYSIS_SAMPLE\)/.test(legacyNewsSignalSource)
  && /if \(!minNewsSampleReady \|\| total < minNewsSample\)/.test(legacyNewsSignalSource)
  && /newsSignal\.sampleSufficient === true/.test(legacyNewsSignalSource)
  && /newsSignal\.sentimentScore === 'number' && Number\.isFinite\(newsSignal\.sentimentScore\)/.test(legacyNewsSignalSource)
  && /ns\.sampleSufficient === true && ns\.decisionEligible === true && Number\(ns\.total\) >= minNewsSample[\s\S]*?typeof ns\.sentimentScore === 'number' && Number\.isFinite\(ns\.sentimentScore\)/.test(legacyNewsSignalSource)
  && /sig\.sampleSufficient === true && Number\(sig\.total\) >= minNewsSample[\s\S]*?typeof sig\.sentimentScore === 'number' && Number\.isFinite\(sig\.sentimentScore\)/.test(legacyNewsSignalSource)
  && /MIN_NEWS_ANALYSIS_SAMPLE:\s*api\.MIN_NEWS_ANALYSIS_SAMPLE/.test(legacyNewsFacadeSource));

// A producer whose artifact has no reader and no lineage policy is a
// latent CI trap — the first bot commit of the artifact fails the data group,
// which blocks attestation and therefore deployment. Keep the loop closed:
// producer wired to a workflow, artifact read by a client path, policy declared.
check('earnings calendar keeps producer, consumer and lineage policy aligned',
  /fetch-earnings-calendar\.mjs/.test(read('.github/workflows/refresh-screener.yml'))
  // P1133/R620 → v59.59 roadmap 11: the earnings-calendar consumer moved from js/aio-pages.js to src/data/.
  // The URL lives in the registry; the snapshot and AI readers reading that copy is a behaviour test in ci-esm-core-unit-check.
  && /'earnings-calendar\.json'/.test(read('src/data/artifact-registry.js'))
  && /'earnings-calendar\.json'/.test(read('scripts/ci-data-lineage-audit.mjs')),
  'producer, consumer or lineage policy is missing');

// ── P1170 (15 D04): 관측 시각의 의미 계약 ────────────────────────────────────────────────────
// A provider's daily bar timestamp is the START of that session's bar, not the instant a
// close-derived factor was observable. Publishing the bar start under "observed" makes a
// close-based result look knowable at the open, so basis and session date are separate fields.
check('P1170 D04 a US bar start maps to its exchange-local session date', sessionDateInMarket('2026-09-18T13:30:00.000Z', 'US') === '2026-09-18', String(sessionDateInMarket('2026-09-18T13:30:00.000Z', 'US')));
check('P1170 D04 a KR bar start maps to its exchange-local session date', sessionDateInMarket('2026-09-18T00:00:00.000Z', 'KR') === '2026-09-18', String(sessionDateInMarket('2026-09-18T00:00:00.000Z', 'KR')));
check('P1170 D04 the session date follows DST rather than a fixed offset', sessionDateInMarket('2026-01-15T14:30:00.000Z', 'US') === '2026-01-15', String(sessionDateInMarket('2026-01-15T14:30:00.000Z', 'US')));
check('P1170 D04 one instant maps to different session dates per market', sessionDateInMarket('2026-09-19T00:00:00.000Z', 'KR') === '2026-09-19' && sessionDateInMarket('2026-09-19T00:00:00.000Z', 'US') === '2026-09-18', `${sessionDateInMarket('2026-09-19T00:00:00.000Z', 'KR')}/${sessionDateInMarket('2026-09-19T00:00:00.000Z', 'US')}`);
check('P1170 D04 a missing instant is not promoted to a precise timestamp', sessionDateInMarket(null, 'US') === null && sessionDateInMarket('', 'KR') === null && sessionDateInMarket('not-a-date', 'US') === null);
check('P1170 D04 market detection follows the listing suffix', marketOfSymbol('005930.KS') === 'KR' && marketOfSymbol('AAPL') === 'US' && timeZoneForMarket('KR') === 'Asia/Seoul');

const mixedScopes = factorScopesByMarket({
  AAPL: { factorBarStart: '2026-09-16T13:30:00.000Z', factorSessionDate: '2026-09-16' },
  MSFT: { factorBarStart: '2026-09-16T13:30:00.000Z', factorSessionDate: '2026-09-16' },
  '005930.KS': { factorBarStart: '2026-09-18T00:00:00.000Z', factorSessionDate: '2026-09-18' }
});
check('P1170 D04 mixed markets keep separate observation scopes', mixedScopes.US?.barStart === '2026-09-16T13:30:00.000Z' && mixedScopes.KR?.barStart === '2026-09-18T00:00:00.000Z', JSON.stringify(mixedScopes));
// 이 fixture에서 전역 max(KR 09-18)는 US의 최신성(09-16)을 2일 앞당겨 보고한다 — 전역 하나로는
// 개별 시장을 대표할 수 없다는 것이 이 단언의 요점이다.
check('P1170 D04 a global max does not stand in for per-market recency',
  mixedScopes.KR?.barStart !== mixedScopes.US?.barStart
  && mixedScopes.US?.sessionDate === '2026-09-16' && mixedScopes.KR?.sessionDate === '2026-09-18',
  JSON.stringify(mixedScopes));

const producerSource = readProducerSource();
for (const token of ['factorBarStart', 'factorSessionDate', 'factorSessionDateByMarket', 'factorBarStartByMarket', "factorTimeBasis: 'bar-start'", 'factorScopesByMarket', 'factorComputedAt']) {
  check(`P1170 D04 the factor producer publishes ${token}`, producerSource.includes(token));
}
const screenerPageSource = readScreenerPageSource();
check('P1170 D04 the screener reads the session date instead of presenting the bar start as an observation',
  screenerPageSource.includes('factorSessionDate') && /관측시각 아님|관측시각이 아닙니다/.test(screenerPageSource));

// ── R24-03/P1184: 품질 라벨은 타임스탬프 존재가 아니라 신선도 판정이다 ─────────────────────
// producer가 observedAt 존재만으로 CURRENT를 발행하면 provider가 오래된 마지막 봉을 돌려준
// 날에도 artifact에 CURRENT가 남는다(소비측 factor-ranks는 같은 행을 4일 경과로 차단한다).
// 라벨과 소비 판정이 같은 예산을 쓰는지 여기서 직접 확인한다.
{
  const computedAt = '2026-09-20T00:00:00.000Z';
  const fresh = deriveFactorQuality({ observedAt: '2026-09-19T13:30:00.000Z', computedAt });
  const weekend = deriveFactorQuality({ observedAt: '2026-09-16T13:30:00.000Z', computedAt });
  const old = deriveFactorQuality({ observedAt: '2026-09-01T13:30:00.000Z', computedAt });
  const missing = deriveFactorQuality({ observedAt: null, computedAt });
  const future = deriveFactorQuality({ observedAt: '2026-09-21T13:30:00.000Z', computedAt });
  check('P1184 a fresh factor observation is CURRENT', fresh.status === 'CURRENT' && fresh.stale === false, JSON.stringify(fresh));
  check('P1184 an observation inside the shared budget survives a weekend', weekend.status === 'CURRENT' && weekend.stale === false, JSON.stringify(weekend));
  check('P1184 an observation older than the shared budget is STALE, not CURRENT', old.status === 'STALE' && old.stale === true && old.ageMs > FACTOR_FRESHNESS_MS, JSON.stringify(old));
  check('P1184 a missing observation time is MISSING and stale', missing.status === 'MISSING' && missing.stale === true && missing.ageMs === null, JSON.stringify(missing));
  check('P1184 a future observation time is never CURRENT', future.status !== 'CURRENT', JSON.stringify(future));
  check('P1184 the producer publishes the judged quality instead of a timestamp-existence ternary',
    producerSource.includes('deriveFactorQuality(') && !/observedAt \? 'CURRENT' : 'MISSING'/.test(producerSource));
  check('P1184 producer and consumer share one freshness budget',
    producerSource.includes('FACTOR_FRESHNESS_MS') && read('src/domain/screener/factor-ranks.js').includes('export const FACTOR_FRESHNESS_MS'));
}

// ── R24-03 (15 D04): producer → provider → normalizer → UI 전달 불변 ────────────────────
// P1170이 producer에 필드를 만들었지만 provider 행 빌더·metadata 재구성·normalizer 화이트리스트가
// 첫 소실 지점이었다. UI가 읽는 metadata.factorSessionDate는 어느 계층에도 없어 바 시작 날짜로
// 폴백했다. 이 fixture는 필드가 실제로 흐르는지 데이터가 아닌 경로 자체에 단언한다.
const screenerProviderSource = read('src/data/providers/screener.js');
for (const token of ['factorBarStart', 'factorSessionDate', 'factorSessionTimezone', 'factorTimeBasis', 'factorComputedAt', 'factorSessionDateByMarket']) {
  check(`R24-03/P1179 the screener provider forwards ${token}`, screenerProviderSource.includes(token), 'field is dropped before consumers');
}
{
  const { normalizeScreener } = await import('../src/data/normalize/screener.js');
  const producerRow = {
    sym: 'NVDA',
    factorObservedAt: '2026-09-18T13:30:00.000Z',
    factorBarStart: '2026-09-18T13:30:00.000Z',
    factorSessionDate: '2026-09-18',
    factorSessionTimezone: 'America/New_York',
    factorTimeBasis: barStartBasis,
    factorComputedAt: '2026-09-20T01:02:03.000Z',
    factorQuality: { status: 'CURRENT' }
  };
  const normalized = normalizeScreener({ rows: [producerRow] }).rows[0];
  check('R24-03/P1179 the normalizer whitelist forwards factorBarStart',
    normalized?.factorBarStart === producerRow.factorBarStart, String(normalized?.factorBarStart));
  check('R24-03/P1179 the normalizer whitelist forwards factorSessionDate',
    normalized?.factorSessionDate === producerRow.factorSessionDate, String(normalized?.factorSessionDate));
  check('R24-03/P1179 the normalizer whitelist forwards factorSessionTimezone',
    normalized?.factorSessionTimezone === producerRow.factorSessionTimezone, String(normalized?.factorSessionTimezone));
  check('R24-03/P1179 the normalizer whitelist forwards factorTimeBasis',
    normalized?.factorTimeBasis === producerRow.factorTimeBasis, String(normalized?.factorTimeBasis));
  check('R24-03/P1179 the normalizer whitelist forwards factorComputedAt',
    normalized?.factorComputedAt === producerRow.factorComputedAt, String(normalized?.factorComputedAt));
}
{
  const runtimeReadersSource = read('src/data/runtime-readers.js');
  check('R24-03/P1179 the runtime reader publishes the observation basis beside the bar-start timestamp',
    (runtimeReadersSource.match(/observedAtBasis/g) || []).length >= 2);
}

// Official FOMC page, FRED-derived policy range and ISM rule dates (fixtures only, no network).
{
  const row = (month, date) => `<div class="row fomc-meeting"><div class="fomc-meeting__month col-xs-5"><strong>${month}</strong></div><div class="fomc-meeting__date col-xs-4">${date}</div></div>`;
  const panel = (year, rows) => `<div class="panel"><div class="panel-heading"><h4><a id="${year}">${year} FOMC Meetings</a></h4></div>${rows.map(([m, d]) => row(m, d)).join('')}<div class="panel-footer">* Meeting associated with a Summary of Economic Projections.</div></div>`;
  const y2026 = [['January', '27-28'], ['March', '17-18*'], ['April', '28-29'], ['June', '16-17*'], ['July', '28-29'], ['August', '22 (notation vote)'], ['September', '15-16*'], ['Oct/Nov', '31-1'], ['December', '8-9*']];
  const y2027 = [['January', '26-27'], ['March', '16-17*'], ['April', '27-28'], ['June', '8-9*'], ['July', '27-28'], ['September', '14-15*'], ['October', '26-27'], ['November', '16-17*']];
  const html = panel(2026, y2026) + panel(2027, y2027) + panel(2025, y2026.slice(0, 3));
  const now = Date.parse('2026-10-13T09:00:00Z');
  const parsed = parseFomcCalendarHtml(html);
  const selected = selectFomcMeetings(parsed, now);
  const fomc2026 = selected.events.filter((event) => event.date.startsWith('2026-'));
  check('P1731 FOMC parser reads decision days, cross-month meetings and SEP marks from the official layout',
    selected.ok && fomc2026.length === 8 && fomc2026.filter((event) => event.sep).length === 4
      && fomc2026.some((event) => event.startDate === '2026-10-31' && event.date === '2026-11-01')
      && fomc2026.every((event) => event.source === 'fed-official' && typeof event.sep === 'boolean')
      && parsed.skipped.some((item) => /notation vote/.test(item.text)), JSON.stringify(selected));
  check('P1731 FOMC parser fails closed on an abnormal meeting count (current or posted next year)',
    !selectFomcMeetings(parseFomcCalendarHtml(panel(2026, y2026.slice(0, 6))), now).ok
      && !selectFomcMeetings(parseFomcCalendarHtml(panel(2026, y2026) + panel(2027, y2027.slice(0, 7))), now).ok
      && selectFomcMeetings(parseFomcCalendarHtml(panel(2026, y2026)), now).ok);
  {
    const plain = (rows) => rows.map(([m, d]) => [m, d.replace('*', '')]);
    const pending = selectFomcMeetings(parseFomcCalendarHtml(panel(2026, y2026) + panel(2027, plain(y2027))), now);
    const partial = selectFomcMeetings(parseFomcCalendarHtml(panel(2026, y2026) + panel(2027, [...plain(y2027).slice(0, 7), y2027[7]])), now);
    const currentUnmarked = selectFomcMeetings(parseFomcCalendarHtml(panel(2026, plain(y2026))), now);
    const next = pending.events.filter((event) => event.date.startsWith('2027-'));
    const merged = mergeProducedMacroCalendar({}, { generatedAt: '2026-11-13T00:00:00Z', schedules: {}, events: pending.events, meta: { fomcStatus: 'ok', fomcFetchedAt: '2026-11-13T00:00:00Z' } });
    check('v60.14 a next-year FOMC panel without projection marks publishes its dates with sep unknown; a partly marked panel still fails closed',
      pending.ok && next.length === 8 && next.every((event) => event.sep === null) && pending.events.filter((event) => event.date.startsWith('2026-') && event.sep === true).length === 4
        && pending.sepState?.[2026] === 'marked' && pending.sepState?.[2027] === 'not-yet-marked'
        && !partial.ok
        && merged.fomc.accepted && merged.schedules['us-fomc'].includes('2027-11-17')
        && !merged.schedules['us-fomc'].includes('2027-12-08') && !merged.schedules['us-fomc'].includes('2027-10-27')
        && next.filter(event => event.calendarId === 'us-fomc').length === 7 && !Object.keys(merged.fomc.sep).some((date) => date.startsWith('2027-')), JSON.stringify({ pending: pending.reason, partial: partial.reason }));
    // From 2027-01-01 the 2027 panel is the current year. If the Fed has not marked its projection meetings yet, the
    // parse is accepted with sep unknown ('not-yet-marked') instead of rejected (a rejection froze the schedule on the
    // previous parse); a partly marked current year is still an anomaly.
    const january = Date.parse('2027-01-05T00:00:00Z');
    const currentPending = selectFomcMeetings(parseFomcCalendarHtml(panel(2027, plain(y2027))), january);
    const currentPartial = selectFomcMeetings(parseFomcCalendarHtml(panel(2027, [...plain(y2027).slice(0, 7), y2027[7]])), january);
    check('an unmarked current FOMC year is accepted with SEP unknown (declared not-yet-marked), never a rejected parse',
      currentUnmarked.ok && currentUnmarked.sepState?.[2026] === 'not-yet-marked' && currentUnmarked.events.length === 8 && currentUnmarked.events.every((event) => event.sep === null)
        && currentPending.ok && currentPending.years.join() === '2027' && currentPending.events.every((event) => event.sep === null)
        && !currentPartial.ok && /sep-count:1/.test(currentPartial.reason || ''), JSON.stringify({ currentUnmarked: currentUnmarked.reason, currentPending: currentPending.reason, currentPartial: currentPartial.reason }));
  }
  check('2027 revised panel excludes the strategy meeting and refuses pre-revision dates',
    selected.events.some(event => event.calendarId === 'us-fomc-strategy' && event.date === '2027-10-27')
      && !selectFomcMeetings(parseFomcCalendarHtml(panel(2027, [...y2027.slice(0, 7), ['December', '7-8*']])), Date.parse('2027-01-04T00:00Z')).ok);
  const memory = new Map();
  let fetches = 0;
  const io = (text) => ({
    fetchFn: async () => ({ release_dates: [{ date: '2026-11-10' }] }),
    fetchTextFn: async () => { fetches += 1; if (text instanceof Error) throw text; return text; },
    readFn: async () => { if (!memory.has('out')) throw new Error('missing'); return memory.get('out'); },
    writeFn: async (_path, body) => { memory.set('out', body); }
  });
  await writeMacroCalendar('fixture-key', { ...io(html), nowMs: now });
  const first = JSON.parse(memory.get('out') || '{}');
  await writeMacroCalendar('fixture-key', { ...io(html), nowMs: now + FOMC_RECHECK_MS - 60000 });
  const fetchesWithinGate = fetches;
  await writeMacroCalendar('fixture-key', { ...io(new Error('HTTP 503')), nowMs: now + FOMC_RECHECK_MS + 60000 });
  const failed = JSON.parse(memory.get('out') || '{}');
  check('P1731 macro-calendar publishes FOMC schedule + provenance and keeps the consumer schedules contract',
    first.schemaVersion === 'macro-calendar.v1' && first.meta?.fomcStatus === 'ok' && first.meta?.fomcFetchedAt === new Date(now).toISOString()
      && first.schedules?.['us-fomc']?.includes('2026-12-09') && first.schedules?.['us-fed-rate']?.join() === first.schedules?.['us-fomc']?.join()
      && first.events?.filter((event) => event.source === 'fed-official').length === 16, JSON.stringify(first.meta));
  check('P1731 the FOMC page is rechecked only after 12 hours', fetches === 2 && fetchesWithinGate === 1, String(fetches));
  check('P1731 a failed FOMC refresh keeps the previous official dates and names the reason',
    failed.meta?.fomcStatus === 'stale' && /HTTP 503/.test(failed.meta?.fomcReason || '') && failed.meta?.fomcFetchedAt === first.meta?.fomcFetchedAt
      && failed.schedules?.['us-fomc']?.join() === first.schedules?.['us-fomc']?.join() && failed.status === 'partial', JSON.stringify(failed.meta));
  memory.clear();
  await writeMacroCalendar(undefined, { ...io(new Error('HTTP 503')), nowMs: now });
  const coldFail = JSON.parse(memory.get('out') || '{}');
  check('P1731 with no previous parse a failed FOMC refresh publishes no FOMC dates',
    coldFail.meta?.fomcStatus === 'unavailable' && !coldFail.schedules?.['us-fomc'] && Array.isArray(coldFail.schedules?.['us-ism-mfg']), JSON.stringify(coldFail.meta));
  const ism = buildIsmRuleEvents({ fromMs: Date.parse('2026-01-01T00:00:00Z'), toMs: Date.parse('2027-01-31T00:00:00Z') });
  const ismDate = (id, month) => ism.find((event) => event.calendarId === id && event.date.startsWith(month))?.date;
  check('P1733 ISM rule dates: 1st/3rd business day, January 2nd/4th, federal holidays skipped, rule-labelled',
    ismDate('us-ism-mfg', '2026-01') === '2026-01-05' && ismDate('us-ism-svc', '2026-01') === '2026-01-07'
      && ismDate('us-ism-svc', '2026-07') === '2026-07-06' && ismDate('us-ism-mfg', '2026-09') === '2026-09-01'
      && ismDate('us-ism-svc', '2026-10') === '2026-10-05' && ismDate('us-ism-mfg', '2026-11') === '2026-11-02'
      && ismDate('us-ism-mfg', '2027-01') === '2027-01-05' && ism.every((event) => event.source === 'ism-rule' && /^\d{4}-\d{2}$/.test(event.referenceMonth)),
    JSON.stringify(ism.slice(0, 4)));
  const fed = (overrides) => deriveFedPolicyRate({ fedTargetLower: 3.75, fedTargetUpper: 4, _asOf_fedTargetLower: '2026-10-12', _asOf_fedTargetUpper: '2026-10-12', ...overrides }, now);
  check('P1732 policyRates.fed is current only for a same-date, 25bp, recent FRED range',
    fed({}).status === 'current' && fed({}).lower === 3.75 && fed({}).upper === 4 && fed({}).asOf === '2026-10-12' && fed({}).source === 'FRED DFEDTARL/DFEDTARU'
      && fed({ _asOf_fedTargetUpper: '2026-10-11' }).status === 'stale' && fed({ fedTargetUpper: 4.25 }).status === 'stale'
      && fed({ _asOf_fedTargetLower: '2026-10-01', _asOf_fedTargetUpper: '2026-10-01' }).status === 'stale'
      && fed({ fedTargetLower: null }).status === 'stale');
  check('P1732 the producer publishes data.policyRates.fed from the merged macro block',
    /policyRates: \{ fed: deriveFedPolicyRate\(macro, Date\.parse\(attemptedAt\)(?:, \{[^}]*\})?\) \}/.test(readProducerSource())); // + FOMC decision inputs
}

// Weekend cadence + producer-only SEC ledger.
{
  const { decideRefreshCadence, marketQuietWindow, WEEKEND_NEWS_INTERVAL_MIN, WEEKEND_NEWS_DUE_MIN } = await import('./refresh-cadence.mjs');
  const cron = (iso, lastNewsAt = null) => decideRefreshCadence({ nowMs: Date.parse(iso), eventName: 'schedule', schedule: '17,47 * * * *', lastNewsAt });
  // EDT: Fri 2026-10-16 close 20:00Z (Sat 05:00 KST) is final at 21:00Z (Sat 06:00 KST); Mon 07:00 KST = Sun 22:00Z.
  check('P1757 weekend window opens at Sat 06:00 KST (Friday US close + 60 min) and closes at Mon 07:00 KST under EDT',
    cron('2026-10-16T20:59:00Z').mode === 'full' && cron('2026-10-16T21:00:00Z').mode === 'news'
      && cron('2026-10-18T21:59:00Z').mode === 'news' && cron('2026-10-18T22:00:00Z').mode === 'full',
    JSON.stringify([cron('2026-10-16T20:59:00Z'), cron('2026-10-16T21:00:00Z'), cron('2026-10-18T22:00:00Z')].map((row) => row.reason)));
  check('P1757 the window follows the registered calendar: EST shifts the start to 07:00 KST, a half day moves it earlier, an unregistered year fails open',
    cron('2026-11-13T21:59:00Z').mode === 'full' && cron('2026-11-13T22:00:00Z').mode === 'news'
      && cron('2026-11-27T19:00:00Z').mode === 'news' && cron('2026-11-27T18:59:00Z').mode === 'full'
      && cron('2027-12-31T23:00:00Z').mode === 'full' && /calendar-unregistered/.test(cron('2027-12-31T23:00:00Z').reason));
  check('P1757 a weekday holiday is never quiet (futures, FX and the other market still print)',
    marketQuietWindow(Date.parse('2026-10-09T03:00:00Z')).quiet === false && marketQuietWindow(Date.parse('2026-11-26T15:00:00Z')).quiet === false);
  // Weekend news hourly (was 2 hours) — weekend policy/geopolitical news lands while both markets are closed.
  check('P1757 weekend news runs about every hour: skip below the due age, news at or past it or when the clock is unknown',
    cron('2026-10-17T12:00:00Z', '2026-10-17T11:30:00Z').mode === 'skip'
      && cron('2026-10-17T12:00:00Z', new Date(Date.parse('2026-10-17T12:00:00Z') - WEEKEND_NEWS_DUE_MIN * 60000).toISOString()).mode === 'news'
      && cron('2026-10-17T12:00:00Z', null).mode === 'news' && WEEKEND_NEWS_DUE_MIN < WEEKEND_NEWS_INTERVAL_MIN && WEEKEND_NEWS_INTERVAL_MIN <= 60);
  check('P1757 operator dispatch and the daily cron are always full; a Worker scheduler dispatch follows the weekend rule',
    decideRefreshCadence({ nowMs: Date.parse('2026-10-17T12:00:00Z'), eventName: 'workflow_dispatch', trigger: 'operator', lastNewsAt: '2026-10-17T11:55:00Z' }).mode === 'full'
      && decideRefreshCadence({ nowMs: Date.parse('2026-10-17T12:00:00Z'), eventName: 'workflow_dispatch', trigger: '', lastNewsAt: '2026-10-17T11:55:00Z' }).mode === 'full'
      && decideRefreshCadence({ nowMs: Date.parse('2026-10-17T07:33:00Z'), eventName: 'schedule', schedule: '33 7 * * *', lastNewsAt: '2026-10-17T07:30:00Z' }).mode === 'full'
      && decideRefreshCadence({ nowMs: Date.parse('2026-10-17T12:00:00Z'), eventName: 'workflow_dispatch', trigger: 'scheduler', lastNewsAt: '2026-10-17T11:55:00Z' }).mode === 'skip');
  // Freshness consumers of the weekend gap: every live-age threshold must exceed the news interval plus one missed slot.
  const lineageSource = read('scripts/ci-data-lineage-audit.mjs');
  const dataMaxAgeHours = Number(lineageSource.match(/'data\.json': \{[^}]*maxAgeHours: (\d+)/)?.[1]);
  const telegramMaxAgeHours = Number(lineageSource.match(/'telegram-digest\.json': \{[^}]*maxAgeHours: (\d+)/)?.[1]);
  const watchdogMaxAgeMin = Number(watchdog.match(/default:\s*'(\d+)'/)?.[1]);
  const worstWeekendGapMin = WEEKEND_NEWS_INTERVAL_MIN + 60;
  check('P1757 weekend publish gap stays inside every live freshness threshold (lineage data/telegram, watchdog live age, refresh-audit A1 12h SLA)',
    worstWeekendGapMin < dataMaxAgeHours * 60 && worstWeekendGapMin < telegramMaxAgeHours * 60 && worstWeekendGapMin < watchdogMaxAgeMin
      && /SLA=12h/.test(read('scripts/ci-data-refresh-audit.mjs')),
    'gap=' + worstWeekendGapMin + 'm data=' + dataMaxAgeHours + 'h telegram=' + telegramMaxAgeHours + 'h watchdog=' + watchdogMaxAgeMin + 'm');
  const cadenceJob = refresh.match(/\n  cadence:\n[\s\S]*?(?=\n  refresh:\n)/)?.[0] || '';
  const refreshJobHead = refresh.match(/\n  refresh:\n[\s\S]*?\n    steps:/)?.[0] || '';
  const convergeJobHead = refresh.match(/\n  converge:\n[\s\S]*?\n    steps:/)?.[0] || '';
  check('P1757 refresh-data decides cadence in a sparse, read-only job before the producer, and fails open to full',
    /node scripts\/refresh-cadence\.mjs --github-output/.test(cadenceJob) && /sparse-checkout:/.test(cadenceJob)
      && ['scripts/refresh-cadence.mjs', 'src/domain/market/session/market-calendar.js', 'public-data/data.json'].every((file) => cadenceJob.includes(file))
      && !/npm ci|setup-node/.test(cadenceJob) && /contents:\s*read/.test(cadenceJob) && !/\n    if:/.test(cadenceJob)
      && /needs: cadence/.test(refreshJobHead) && /if: \$\{\{ !cancelled\(\) && needs\.cadence\.outputs\.mode != 'skip' \}\}/.test(refreshJobHead)
      && /needs: \[cadence, refresh\]/.test(convergeJobHead) && /needs\.cadence\.outputs\.mode != 'skip'/.test(convergeJobHead)
      && /EVENT_SCHEDULE: \$\{\{ github\.event\.schedule \}\}/.test(cadenceJob) && /DISPATCH_TRIGGER: \$\{\{ inputs\.trigger \}\}/.test(cadenceJob));
  check('P1757 the SEC ledger is restored before the producer and published to the data-store branch before main is pushed',
    screenerRefresh.indexOf('sec-fundamentals-store.mjs restore') > 0
      && screenerRefresh.indexOf('sec-fundamentals-store.mjs restore') < screenerRefresh.indexOf('node scripts/fetch-sec-fundamentals.mjs')
      && /SEC_FULL_REBUILD/.test(screenerRefresh)
      && screenerRefresh.indexOf('sec-fundamentals-store.mjs guard') > screenerRefresh.indexOf('node scripts/fetch-sec-fundamentals.mjs')
      && screenerRefresh.indexOf('sec-fundamentals-store.mjs guard') < screenerRefresh.indexOf('node scripts/build-sec-runtime-projection.mjs')
      // beforeCommit hooks run after staging and before the commit, so before any push (publish-data-commit.mjs).
      && DATA_PUBLISH_SETS['refresh-screener'].beforeCommit.includes('node scripts/sec-fundamentals-store.mjs publish')
      && !publishSetPaths('refresh-screener').includes('public-data/sec-fundamentals.json'));
  // v59.62: the one-line event-briefs.json put every change on the generatedAt line, and the diff-line grep that skipped
  // "timestamp only" runs dropped every real brief from 10-31 to 11-03.
  {
    const { sameExcept } = await import('./lib/json-same-except.mjs');
    const briefsWorkflow = read('.github/workflows/event-briefs.yml');
    check('v59.62 event-briefs skips a timestamp-only run by comparing parsed JSON without generatedAt, never by diff lines',
      // The rule is the event-briefs publish set's timestampOnly entry (the publisher compares parsed JSON).
      JSON.stringify(DATA_PUBLISH_SETS['event-briefs'].timestampOnly['public-data/event-briefs.json']) === '["generatedAt"]' && !/grep -v '"generatedAt"'/.test(briefsWorkflow)
        && sameExcept({ generatedAt: 'a', briefs: [1] }, { generatedAt: 'b', briefs: [1] }, ['generatedAt'])
        && !sameExcept({ generatedAt: 'a', briefs: [1] }, { generatedAt: 'b', briefs: [1, 2] }, ['generatedAt']));
  }
  check('P1757 neither producer stages the SEC ledger on main, it is gitignored, and Pages still excludes it',
    [refresh, screenerRefresh].every((workflow) => !/git add[^\n]*public-data\/sec-fundamentals\.json/.test(workflow) && !/stage_if_exists public-data\/sec-fundamentals\.json/.test(workflow) && !/"\$staged" = "public-data\/sec-fundamentals\.json"/.test(workflow)) && !workflowPublishes('refresh-screener.yml', 'public-data/sec-fundamentals.json') && !workflowPublishes('refresh-data.yml', 'public-data/sec-fundamentals.json')
      && /^\/?public-data\/sec-fundamentals\.json$/m.test(read('.gitignore'))
      && /--exclude 'sec-fundamentals\.json'/.test(read('.github/workflows/pages-deploy.yml')));
  check('P1757 CI restores the ledger only when its digest matches the checkout manifest, and gates degrade with a labelled skip otherwise',
    /sec-fundamentals-store\.mjs restore --match-manifest/.test(ci)
      && ['scripts/ci-sec-runtime-projection-check.mjs', 'scripts/ci-professional-data-gap-check.mjs'].every((file) => /readSecLedger/.test(read(file)) && /secLedgerSkipNote\(.*, ledger\)\)/.test(read(file)))
      // A git-ignored local ledger whose digest differs from the manifest is stale and reads as absent.
      && /digest !== expected\) return \{ present: false, stale: true/.test(read('scripts/lib/sec-ledger.mjs'))
      && /fullRebuild/.test(read('scripts/fetch-sec-fundamentals.mjs')) && /GITHUB_ACTIONS === 'true' && !fullRebuild/.test(read('scripts/fetch-sec-fundamentals.mjs')));
}

// Owner 2026-10-18 (data-pipeline review): the AI-funding / memory / deleveraging stories of the week were in AIO's Telegram
// digest and mover headlines but never reached the market reading, the news queries and rules matched none of them, and a
// rumour headline was only scored down, never labelled.
{
  const ns = await import('./lib/news-selection.mjs');
  const nowMs = Date.parse('2026-10-17T23:00:00.000Z');
  const score = (title, source = 'Reuters') => { const item = { title, source, ts: nowMs - 3600000, scoringNowMs: nowMs }; const result = ns.scoreServerNewsItem(item); return { ...result, topicHits: item.topicHits, verification: item.verification || null }; };
  const anthropic = score('Anthropic investors cut IPO valuation expectations as revenue growth slows');
  const hedge = score('Hedge funds deleverage at fastest pace since 2020, prime book shows');
  const kr = score('"빚내서 버텼는데 결국"…코스피 급락에 하루 800억씩 강제 청산', '뉴시스');
  check('v58.24 narrative headlines clear the topic floor (AI funding, deleveraging, Korean forced selling)',
    anthropic.topicHits > 0 && /ai-narrative-funding/.test(anthropic.selectionReason) && hedge.topicHits > 0 && /deleveraging-positioning/.test(hedge.selectionReason)
      && /ko-deleveraging/.test(kr.selectionReason), JSON.stringify({ anthropic, hedge, kr }));
  check('v58.24 rumour and anonymous-source headlines are labelled unconfirmed, English and Korean',
    score('OpenAI reportedly in talks for new data center debt deal').verification === 'unconfirmed'
      && score('코어위브 매각설…관계자에 따르면 협상 중', '연합뉴스').verification === 'unconfirmed'
      && score('CoreWeave bonds slide as debt worries spread').verification === null);
  check('v58.24 quote pages and prediction pages are not articles',
    score('Treasury Yield 30 Years (^TYX) charts, data and news', 'Yahoo Finance UK').selectionReason === 'not-article-filter'
      && score('Gold Price Prediction for Tomorrow: 3 Cues and Key Levels', 'Univest').selectionReason === 'not-article-filter');
  check('v58.24 the two narrative feeds exist and each competes in a lane with seats (v60.62 lanes)',
    ['Google News - AI narrative/Memory', 'Google News - Positioning/Sovereign/Politics'].every((name) => ns.NEWS_FEEDS.some((feed) => feed.source === name && ns.newsLaneOf({ feedSource: feed.source, topic: feed.topic })?.seats >= 2)));
  // The market-day ledger is rebuilt every refresh after the scenario state, and committed. v59.70: its
  // one network step is headline translation through requestWorkersAiTranslation (the automation token in its env); no
  // direct fetch.
  check('v59.63 refresh-data builds market-day.json after scenario-state and stages it',
    /id: market-day[\s\S]{0,700}AIO_AUTOMATION_TOKEN[\s\S]{0,120}run: node scripts\/build-market-day\.mjs/.test(refresh) && refresh.indexOf('build-scenario-state.mjs') < refresh.indexOf('build-market-day.mjs')
      && workflowPublishes('refresh-data.yml', 'public-data/market-day.json') && !/fetch\(|https?:\/\//.test(readFileSync(new URL('./build-market-day.mjs', import.meta.url), 'utf8')));
  check('v59.62 the deal and election-sector feeds exist with a seat, and a deal headline scores as a corporate action',
    ['Google News - Deals/M&A', 'Google News - Election sectors'].every((name) => ns.NEWS_FEEDS.some((feed) => feed.source === name && ns.newsLaneOf({ feedSource: feed.source, topic: feed.topic })?.seats >= 1))
      && /corporate-action/.test(score('Marvell to acquire Lumentum in $115 billion all-stock deal').selectionReason));
  const va = await import('./lib/market-analysis-validate.mjs');
  const row = (i, topic, feedSource, extra = {}) => ({ title: `headline ${i}`, source: `S${i}`, link: `https://x/${i}`, pubDate: '2026-10-17T20:00:00.000Z', score: 100 - i, topic, feedSource, ...extra });
  // Five Korean and six oil rows outscore the AI-narrative and credit rows; before, the top eight were all Korean/oil.
  const oilHeavy = { news: [...[1, 2, 3, 4, 5].map((i) => row(i, 'kr', 'K')), ...[6, 7, 8, 9, 10, 11].map((i) => row(i, 'geo', 'G')),
    row(12, 'semi', 'Google News - AI narrative/Memory', { verification: 'unconfirmed' }), row(13, 'credit', 'C')] };
  const context = va.buildMarketAnalysisHeadlineContext(oilHeavy);
  check('v58.24 HEADLINE_CONTEXT seats up to two per feed before filling by score, and keeps the unconfirmed label',
    context.some((item) => item.title === 'headline 12' && item.verification === 'unconfirmed') && context.some((item) => item.title === 'headline 13')
      && context.length === va.HEADLINE_CONTEXT_MAX && context[0].title === 'headline 1', JSON.stringify(context.map((item) => item.title)));
  const nc = await import('./lib/narrative-context.mjs');
  const at = Date.parse('2026-10-18T12:00:00.000Z');
  const post = (id, hoursAgo, summary, score = 60) => ({ id: `ch/${id}`, channel: 'ch', datetime: new Date(at - hoursAgo * 3600000).toISOString(), score, summary });
  const telegramDigest = { current24hItems: [post(1, 2, 'CoreWeave 채권 급락, 데이터센터 채권 전반 매도 (블룸버그)'), post(2, 5, '코어위브 파산설 확산…관계자에 따르면 구조조정 검토')],
    broadItems: [post(3, 30, 'CXMT 증산으로 D램 가격 우려'), post(4, 40, '앤트로픽 IPO 밸류에이션 하향 (로이터)'), post(5, 100, '호르무즈 유조선 피격 — 창 밖')] };
  // 급락 is the mover's own-volatility grade (move-size.js): -25% in five sessions on a 60% annual vol is large.
  const screener = { data: { CRWV: { ret5d: -25, vol: 60, dollarVolume30d: 3e9, newsMemo: '[10-17] CoreWeave Stock Faces A Debt Funding Test', newsObservedAt: new Date(at - 20 * 3600000).toISOString() },
    MSFT: { ret5d: -2, newsMemo: '[10-17] Microsoft and OpenAI', newsObservedAt: new Date(at - 20 * 3600000).toISOString() } } };
  const narrative = nc.buildNarrativeContext({ telegramDigest, screener, nowMs: at });
  check('v58.24 NARRATIVE_CONTEXT ranks the funding theme first, labels the rumour, keeps the 72h window, and names the reading note',
    narrative.themes[0]?.id === 'ai-funding-credit' && /\[루머\]/.test(narrative.text) && /CRWV · 5거래일 급락/.test(narrative.text) && !/호르무즈/.test(narrative.text)
      && /AI 인프라 신용이 번지는 사다리/.test(narrative.text) && !/MSFT/.test(narrative.text) && narrative.themes.some((theme) => theme.id === 'memory-cycle'), narrative.text);
  check('v58.24 a change in the leading narrative themes invalidates the reused analysis',
    va.reusableMarketAnalysis({ status: 'verified', semanticStatus: 'verified', generatedAt: new Date(at - 3600000).toISOString(), metricEvidence: [{ evidenceId: 'm' }], newsEvidence: [], headlineContext: [], narrativeSignature: 'a|b' },
      { metricEvidence: [{ evidenceId: 'm' }], newsEvidence: [], headlineContext: [], narrativeSignature: 'a|c', nowMs: at }) === null
      && nc.buildNarrativeContext({ nowMs: at }).text === '');
  check('v58.24 the market-analysis prompt carries NARRATIVE_CONTEXT with attribution, rumour and no-number rules',
    /NARRATIVE_CONTEXT \(/.test(fetchData) && /readNarrativeContext\(\{ nowMs \}\)/.test(fetchData) && /"루머" 또는 "미확인"/.test(fetchData) && /METRIC_EVIDENCE가 아니므로 쓰지 않는다/.test(fetchData)
      // The reuse key is the narrative signature plus the after-hours key when one exists; v59.56 adds the earnings key
      && /narrativeSignature: inputSignature/.test(fetchData) && /inputSignature = \[narrativeContext\.signature[^\n]*ah:\$\{afterHoursKey\}[^\n]*er:\$\{earningsKey\}/.test(fetchData));
  check('v59.25 the market-analysis prompt carries US_AFTER_HOURS with 시간외 + ET time, and the validator context includes it',
    /US_AFTER_HOURS \(/.test(fetchData) && /시간외·ET 시각·잠정을 같은 문장에/.test(fetchData) && /context: \[regimeContext, afterHoursLines, earningsLines, cashflowLines(?:, fundingLines)?(?:, \.\.\.investigationLines)?\]/.test(fetchData));
  // The SEC quarterly cash-flow lane (hyperscaler capex ÷ operating cash flow) reaches the prompt and the validator context.
  check('v59.56 the market-analysis prompt carries BIGTECH_CASHFLOW from public-data/bigtech-cashflow.json with the SEC basis named',
    /BIGTECH_CASHFLOW \(/.test(fetchData) && /cashflowContextLines\(bigtechCashflow === undefined \? readBigtechCashflow\(\) : bigtechCashflow/.test(fetchData) && /"SEC 공시 기준 최근 4분기"/.test(fetchData)
      && /node scripts\/fetch-bigtech-cashflow\.mjs/.test(readFileSync(join(root, '.github/workflows/refresh-screener.yml'), 'utf8')) && workflowPublishes('refresh-screener.yml', 'public-data/bigtech-cashflow.json'));
  check('v59.56 the market-analysis prompt carries US_EARNINGS from event-briefs with attribution, and the validator context includes it',
    /US_EARNINGS \(/.test(fetchData) && /earningsContextLines\(briefsInput, earningsCloseDate\)/.test(fetchData) && /"…보도에 따르면"으로 귀속/.test(fetchData));
}

// Telegram attachments are recorded, a document's file name is classifier text, and coverage counts
// the posts whose image or file body is not read.
{
  const tm = await import('./lib/telegram-media.mjs');
  const album = '<a class="tgme_widget_message_photo_wrap grouped_media_wrap" style="x"></a><a class="tgme_widget_message_photo_wrap grouped_media_wrap"></a><div class="tgme_widget_message_text js-message_text">차트 참고</div>';
  const pdf = '<a class="tgme_widget_message_document_wrap" href="x"><div class="tgme_widget_message_document"><div class="tgme_widget_message_document_title accent_color" dir="auto">SK하이닉스_3Q26_Review.pdf</div><div class="tgme_widget_message_document_extra" dir="auto">1.2 MB</div></div></a>';
  const albumMedia = tm.telegramMedia(album);
  const pdfMedia = tm.telegramMedia(pdf);
  check('v59.56 a Telegram album counts each photo, a PDF keeps its file name, a text-only bubble has no media',
    albumMedia?.kind === 'photo' && albumMedia.photoCount === 2 && pdfMedia?.kind === 'document' && pdfMedia.documents[0].title === 'SK하이닉스_3Q26_Review.pdf'
      && pdfMedia.documents[0].extra === '1.2 MB' && tm.telegramMedia('<div class="tgme_widget_message_text js-message_text">본문</div>') === null, JSON.stringify({ albumMedia, pdfMedia }));
  check('v59.56 a document name becomes classifier text and coverage counts unread image and file posts',
    tm.mediaClassifierText(pdfMedia) === 'SK하이닉스 3Q26 Review'
      && JSON.stringify(tm.mediaCoverage([{ hasText: false, media: { kind: 'photo', photoCount: 1 } }, { hasText: true, media: { kind: 'document', photoCount: 0 } }, { hasText: true }]))
        === JSON.stringify({ mediaAttachedCount: 2, photoPostCount: 1, documentPostCount: 1, imageOnlyCount: 1 }));
  const digestSource = read('scripts/fetch-telegram-digest.mjs');
  check('v59.56 the Telegram digest records attachments, classifies on document names and reports media coverage',
    /const media = telegramMedia\(block\)/.test(digestSource) && /classifyPost\(classifyText\)/.test(digestSource) && /\.\.\.mediaCoverage\(observedItems\)/.test(digestSource));
}

// 2026-10-19 cadence: the macro read keeps its 08:00 KST 24h cycle; micro slots end 06/12/18/24 KST, are sealed
// once by the first refresh at or after the end, kept for two days, and a thin window is still sealed with what it has.
{
  const mt = await import('./lib/market-timeline.mjs');
  const at = Date.parse('2026-10-19T03:20:00.000Z'); // 12:20 KST
  const window = mt.marketSlotWindow(mt.marketSlotEndAtOrBefore(at));
  check('v58.28 cadence: slot boundaries fall on 00/06/12/18 KST and the 00:00 slot reads 24:00',
    window.label === '10/19 06:00~12:00' && window.end === '2026-10-19T03:00:00.000Z'
      && mt.marketSlotWindow(Date.parse('2026-10-19T15:00:00.000Z')).label === '10/19 18:00~24:00', JSON.stringify(window));
  const quote = (metricId, value, observedAt, extra = {}) => ({ metricId, value, unit: metricId.includes('rates') ? 'percent' : 'index', observedAt, session: 'CURRENT_SESSION', ...extra });
  const snapA = { quotes: [quote('market.index.kospi', 5000, '2026-10-19T02:55:00.000Z', { changePct: -2 }), quote('market.rates.us10y', 5.1, '2026-10-16T20:00:00.000Z', { changePct: 0.5 })] };
  const pool = [
    { title: 'KOSPI slides as chip stocks fall - Reuters', link: 'https://x/1', source: 'Reuters', ts: Date.parse('2026-10-19T01:00:00.000Z'), topic: 'macro', country: 'us', feedTier: 1 },
    { title: 'Oil prices jump on Hormuz tensions - Reuters', link: 'https://x/2', source: 'Reuters', ts: Date.parse('2026-10-19T03:10:00.000Z'), topic: 'geo', country: 'global', feedTier: 1 },
    { title: 'Stocks wait for bank earnings - Bloomberg', link: 'https://x/3', source: 'Bloomberg', ts: Date.parse('2026-10-18T20:30:00.000Z'), topic: 'macro', country: 'us', feedTier: 1 },
  ];
  const first = mt.sealMarketTimeline({ snapshot: snapA, pool, nowMs: at });
  const newest = first.timeline.slots[0];
  check('v58.28 cadence: a first run seals the last day of slots, quotes only on the newest, headlines by window',
    first.sealed.length === 4 && newest.label === '10/19 06:00~12:00' && newest.marks?.['market.index.kospi'] && first.timeline.slots.slice(1).every((slot) => slot.marks === null)
      && newest.headlines.length === 1 && /KOSPI/.test(newest.headlines[0].title) && first.timeline.slots[1].headlines.some((row) => /bank earnings/.test(row.title))
      && first.timeline.current.headlines.some((row) => /Hormuz/.test(row.title)) && newest.moves.length === 1 && newest.moves[0].basis === 'previous-close',
    JSON.stringify(first.timeline.slots.map((slot) => [slot.label, slot.headlineCount, slot.moves.length])));
  const again = mt.sealMarketTimeline({ previous: first.timeline, snapshot: snapA, pool: [], nowMs: at + 20 * 60000 });
  check('v58.28 cadence: a sealed slot is never rewritten by a later run in the same slot',
    again.sealed.length === 0 && again.timeline.slots[0].sealedAt === newest.sealedAt && again.timeline.slots[0].headlines.length === 1);
  const snapB = { quotes: [quote('market.index.kospi', 5100, '2026-10-19T06:30:00.000Z'), quote('market.rates.us10y', 5.1, '2026-10-16T20:00:00.000Z')] };
  const next = mt.sealMarketTimeline({ previous: first.timeline, snapshot: snapB, pool: [], nowMs: Date.parse('2026-10-19T09:17:00.000Z') });
  const kospiMove = next.timeline.slots[0].moves.find((move) => move.metricId === 'market.index.kospi');
  check('v58.28 cadence: the next slot measures moves from the previous sealed quotes, drops unmoved ones, and seals a thin window',
    next.sealed.length === 1 && kospiMove?.basis === 'previous-slot' && kospiMove.change === 2 && next.timeline.slots[0].moves.length === 1
      && next.timeline.slots[0].thin === true && /수집된 주요 헤드라인은 없습니다/.test(next.timeline.slots[0].summary.text) && next.timeline.slots[1].id === newest.id,
    JSON.stringify(next.timeline.slots[0]));
  const failed = mt.sealMarketTimeline({ previous: first.timeline, snapshot: snapB, pool: null, nowMs: Date.parse('2026-10-19T09:17:00.000Z') });
  const late = mt.sealMarketTimeline({ previous: first.timeline, snapshot: snapB, pool: null, nowMs: Date.parse('2026-10-19T12:30:00.000Z') });
  check('v58.28 cadence: a run without fresh news waits, then seals the slot as news-unavailable after three hours',
    failed.sealed.length === 0 && late.sealed.length === 1 && late.timeline.slots[0].newsStatus === 'unavailable' && late.timeline.slots[0].late === true);
  let rolling = first.timeline;
  for (let step = 1; step <= 10; step += 1) rolling = mt.sealMarketTimeline({ previous: rolling, snapshot: snapB, pool: [], nowMs: at + step * 6 * 3600000 }).timeline;
  check('v58.28 cadence: the timeline keeps the last eight slots', rolling.slots.length === mt.MARKET_SLOT_RETAIN && rolling.slots.every((slot, i, all) => !i || Date.parse(all[i - 1].end) > Date.parse(slot.end)));
  const prompts = [];
  const verdict = await mt.summarizeMarketTimeline(first.timeline, { nowMs: at, request: async (prompt) => { prompts.push(prompt); return { text: '코스피가 큰 폭으로 내렸습니다. 보도에 따르면 반도체주 약세가 배경으로 거론됐습니다. 다음 회차에는 미국 장 개장 전 선물 흐름을 확인합니다.' }; } });
  check('v58.28 cadence: one summary request for the newest slot, numbers kept out of the prompt answer (v58.74: polite register, no semicolons)',
    verdict === 'verified' && prompts.length === 1 && first.timeline.slots[0].summary.source === 'shared-model' && /HEADLINES:/.test(prompts[0])
      && mt.validateMarketSlotSummary('코스피가 3% 내렸고 반도체주가 약했다는 보도가 이어졌다. 다음 회차를 지켜본다.') === null
      && mt.validateMarketSlotSummary('코스피가 크게 내렸고 반도체주 비중을 줄이라는 보도가 있었다. 지금 매도하세요.') === null
      && mt.slotSummaryStyleOk('코스피가 큰 폭으로 내렸습니다. 다음 회차를 확인합니다.') && !mt.slotSummaryStyleOk('코스피가 큰 폭으로 내렸다. 다음 회차를 확인합니다.') && !mt.slotSummaryStyleOk('코스피가 내렸습니다; 반도체도 약했습니다.'));
  const blocked = mt.sealMarketTimeline({ snapshot: snapA, pool, nowMs: at }).timeline;
  await mt.summarizeMarketTimeline(blocked, { nowMs: at, request: async () => ({ text: 'NVDA 3% 상승' }) });
  check('v58.28 cadence: a blocked summary keeps the deterministic line and one retry',
    blocked.slots[0].summary.source === 'deterministic' && blocked.slots[0].summary.retry === 1 && blocked.slots[0].summary.reason === 'validator-blocked');
  check('v58.28 cadence: the producer seals before translation (v58.80 F31: untranslated titles of a sealed slot join a later run) and summarises after the macro reading; the weekend cadence runs at a slot boundary',
    /sealMarketTimeline\(\{ previous: previous\?\.marketTimeline/.test(fetchData) && /\.\.\.timelineRun\.newHeadlines, \.\.\.untranslatedSealed\]/.test(fetchData)
      && fetchData.indexOf('summarizeMarketTimeline(data.marketTimeline') > fetchData.indexOf('genMarketAnalysis(data, marketSnapshotForConsumers')
      && /'market-slot-boundary'/.test(read('scripts/refresh-cadence.mjs')));
  const audit = (timeline, generatedAt, meta = {}) => mt.auditMarketTimeline({ marketTimeline: timeline, meta: { generatedAt, ...meta } });
  check('v58.28 cadence: the timeline self-audit passes a sealed artifact, flags a slot missed past the news wait, and a dropped timeline',
    audit(first.timeline, new Date(at).toISOString()).failures.length === 0
      && audit(first.timeline, '2026-10-19T10:50:00.000Z').warnings.some((row) => row.startsWith('market-timeline-slot-waiting'))
      && audit(first.timeline, '2026-10-19T12:30:00.000Z').failures.some((row) => row.startsWith('market-timeline-slot-missed'))
      && audit(undefined, new Date(at).toISOString(), { marketTimelineSealed: [] }).failures.includes('market-timeline-missing')
      && audit(undefined, new Date(at).toISOString()).failures.length === 0,
    JSON.stringify([audit(first.timeline, new Date(at).toISOString()), audit(first.timeline, '2026-10-19T12:30:00.000Z')]));
  // v60.19 (Codex numbers audit): a slot holds only observations made before its end. Runs every 30 minutes quote a 24-hour
  // market at the run time, so the seal-time quote (about 20 minutes after the end) was shown as the slot's move — 41 of 51
  // moves. The in-progress slot keeps its last in-window quotes and the seal reads those.
  {
    const btc = (value, observedAt) => ({ quotes: [{ metricId: 'market.crypto.btc', value, unit: 'usd', observedAt, session: 'CURRENT_SESSION' }, quote('market.index.kospi', 5000, '2026-10-19T06:30:00.000Z')] });
    let tl = null;
    const runs = [];
    for (let ms = Date.parse('2026-10-19T03:20:00.000Z'); ms <= Date.parse('2026-10-19T15:20:00.000Z'); ms += 30 * 60000) {
      const value = 100000 + (ms - Date.parse('2026-10-19T03:20:00.000Z')) / 60000; // rises one dollar a minute
      tl = mt.sealMarketTimeline({ previous: tl, snapshot: btc(value, new Date(ms - 10000).toISOString()), pool: [], nowMs: ms }).timeline;
      runs.push(ms);
    }
    const sealedSlots = tl.slots.filter((slot) => slot.observationPolicy === mt.MARKET_SLOT_OBSERVATION_POLICY);
    const outside = sealedSlots.flatMap((slot) => [...Object.values(slot.marks || {}), ...slot.moves].filter((row) => !(Date.parse(row.observedAt) < Date.parse(slot.end)) || (slot.moves.includes(row) && Date.parse(row.observedAt) < Date.parse(slot.start))).map((row) => [slot.label, row.observedAt]));
    const btcMove = sealedSlots.find((slot) => slot.end === '2026-10-19T15:00:00.000Z')?.moves.find((move) => move.metricId === 'market.crypto.btc');
    const leaked = { ...tl, slots: [{ ...sealedSlots[0], moves: [{ metricId: 'market.crypto.btc', label: '비트코인', change: 1, changeUnit: 'pct', basis: 'previous-slot', observedAt: new Date(Date.parse(sealedSlots[0].end) + 21 * 60000).toISOString() }] }, ...tl.slots.slice(1)] };
    check('v60.19 a sealed slot holds only quotes observed before its end; its move runs from the previous slot\'s last in-window quote; the audit fails a slot that does not',
      sealedSlots.length >= 2 && outside.length === 0 && btcMove?.observedAt === '2026-10-19T14:49:50.000Z' && Math.abs(btcMove.change - (100690 / 100330 - 1) * 100) < 0.01
        && audit(leaked, tl.updatedAt).failures.some((row) => row.startsWith('market-timeline-observed-after-end')) && audit(tl, tl.updatedAt).failures.length === 0,
      JSON.stringify({ outside, btcMove, slots: sealedSlots.map((slot) => [slot.label, slot.moves.map((move) => move.observedAt)]) }));
  }
  // v60.19 (Codex numbers audit): the slot's size word is the ledger's materiality — the move against the metric's own
  // session sd on the ledger tiers — never a fixed % edge ("+0.80%" passed as 큰 폭 under the old 0.5/1.5% edges).
  {
    const sessions = []; for (let d = Date.parse('2026-07-01T12:00:00Z'); sessions.length < 80; d += 86400000) { const day = new Date(d); if (![0, 6].includes(day.getUTCDay())) sessions.push(day.toISOString().slice(0, 10)); }
    const spxRows = sessions.map((date, i) => ({ date, spx: i % 2 ? 6054 : 6000, fieldMeta: { spx: { sessionDate: date } } }));
    const sd = mt.slotMoveSd(spxRows, 'market.index.spx', 'pct');
    const word = (change, withSd = true) => mt.moveSizeWord({ metricId: 'market.index.spx', label: 'S&P 500', change, changeUnit: 'pct', ...(withSd ? { sd } : {}) });
    const sealedWithSd = mt.sealMarketTimeline({ previous: first.timeline, snapshot: snapB, pool: [], history: [...spxRows, { date: '2026-10-19', kospi: 5100 }], nowMs: Date.parse('2026-10-19T09:17:00.000Z') }).timeline.slots[0].moves[0];
    check('v60.19 the slot size word is the move against its own session sd on the ledger tiers; no sd claims no size',
      sd > 0.8 && sd < 1 && word(0.8) === '보통' && word(0.3) === '소폭' && word(3) === '큰 폭' && word(0.8, false) === '보통' && word(3, false) === '보통'
        && sealedWithSd?.metricId === 'market.index.kospi' && !('sd' in sealedWithSd),
      JSON.stringify({ sd, words: [word(0.3), word(0.8), word(3)], sealedWithSd }));
  }
  const view = (await import('../src/domain/market/story/market-timeline.js')).buildMarketTimelineView(next.timeline, Date.parse('2026-10-19T09:30:00.000Z'));
  check('v58.28 cadence: the briefing view lists the in-progress slot and the sealed slots newest first by KST day',
    view.available && view.current?.endLabel === '24:00' && view.groups[0]?.label === '오늘 10/19' && view.groups[0].slots[0].endLabel === '18:00'
      && view.groups.some((group) => group.label === '어제 10/18') && view.overdue === false, JSON.stringify(view.groups.map((group) => [group.label, group.slots.map((slot) => slot.endLabel)])));
}

{
  // v58.59 (live 2026-10-21): every refresh from 00:22Z was blocked — "WTI 10/20 종가 -1.80%" (true, quoted from REGIME_CONTEXT)
  // failed against a close basis one session behind, "근원 CPI 2.6%" was read as headline CPI, the packet's own "추세 부담
  // 미충족"/"신용 안정 미충족" were read as state claims, and a scenario caution ("…보기 이릅니다") set the no-lead verdict. The
  // reading never got the market-wrap headlines (WSJ U-turn, SpaceX capex) and the blocked runs dropped the day's sentence.
  // Fixture: run 39532499085 inputs as published (a99abe70) and its two logged attempts; no model call.
  const fx = JSON.parse(readFileSync(join(root, 'scripts/fixtures/market-analysis-20261021.json'), 'utf8'));
  const va = await import('./lib/market-analysis-validate.mjs');
  const { genMarketAnalysis, applyMarketAnalysis, nextEarningsLine } = await import('./producer/market-narrative.mjs');
  const opts = { context: fx.context, history: fx.history };
  const issuesOf = (text) => va.validateMarketAnalysisText(text, fx.data, fx.snapshot, opts).issues;
  const evidence = va.buildMarketAnalysisEvidence(fx.data, { snapshot: fx.snapshot });
  const basis = va.buildCompletedCloseBasis(evidence, fx.history);
  const wti = [...basis].find(([id]) => id.startsWith('market.commodity.wti'))?.[1];
  const kospi = [...basis].find(([id]) => id.startsWith('market.index.kospi'))?.[1];
  check('v58.59 the in-session close basis is the series REGIME_CONTEXT prints: WTI 10/20 settle 101.79 (-1.80%), KOSPI 10/20 5,552.74 (-3.73%)',
    wti?.sessionDate === '2026-10-20' && Math.abs(wti.value - 101.79) < 0.01 && Math.abs(wti.changePct + 1.80) < 0.01
      && kospi?.sessionDate === '2026-10-20' && Math.abs(kospi.changePct + 3.73) < 0.01 && /WTI 10\/20 종가 -1\.80%/.test(fx.context), JSON.stringify({ wti, kospi }));
  // The logged texts are cut at 400 characters, so the attribution sentences after the cut are not in them; only the
  // false blocks are checked here.
  const falseBlocks = /session-wording-mismatch:market\.wti|metric-value-mismatch:macro\.cpi|axis-state-contradiction|no-lead-overstated/;
  const relogged = fx.attempts.map((attempt) => ({ at: attempt.at, logged: attempt.issues, now: issuesOf(attempt.text) }));
  check('v58.59 the 10/21 02:21Z attempts no longer hit the false blocks (WTI close wording, core CPI, packet condition labels, scenario caution as verdict)',
    relogged.length === 2 && relogged.every((row) => row.logged.some((issue) => falseBlocks.test(issue)) && !row.now.some((issue) => falseBlocks.test(issue))),
    JSON.stringify(relogged));
  const reading = ['코스피는 10/20 종가 -3.73%(5거래일 -8.00%)로 밀렸고, WTI는 10/20 종가 -1.80%였지만 5거래일로는 +8.13% 올라 있었다[regime-context].',
    '10/20 블룸버그 보도에 따르면 코어위브 채권 급락이 AI 인프라 자금 조달 우려로 번졌다 — 반도체·대형 기술주에 부담이 몰린 배경으로 거론됐다.',
    '지금은 코스피 장중 11:01 KST 기준 +4.48%로 반대 방향이며, 10/21 연합뉴스 속보(잠정)에 따르면 매수 사이드카가 발동됐다.',
    '10/21 Business Insider 보도에 따르면 SpaceX의 AI 설비투자 확대 전망이 반도체 반등을 이끌었고, 10/21 WSJ 보도에 따르면 미국·이란 외교 기대가 증시의 방향을 돌렸다.',
    '시장 상태는 다소 부담이고 지금 흐름은 「소수 주도 → 동반 약세 전환 확인 중」 — 조건 충족 2/3이며, 추세 부담 조건은 아직 빠져 있다[regime-context].',
    '확인할 것: 10/21 장 마감 후 META·TSLA·LRCX 실적과 설비투자 전망이 반도체·대형 기술주로 이어지는지, 하이일드 스프레드 확대가 멈추는지. 반증: 실적 뒤 반도체가 다시 밀리면 이번 반등은 되돌림으로 본다.'].join('\n');
  const oneSided = '코스피는 10/20 종가 -3.73%, WTI는 10/20 종가 -1.80%였다.\n코스피 장중 11:01 KST 기준 +4.48%다.\n10/21 WSJ 보도에 따르면 외교 기대가 배경으로 거론됐다.';
  const stillBlocked = {
    coreCpi: issuesOf(reading.replace('추세 부담 조건은 아직 빠져 있다', '근원 CPI 3.1%로 올랐다')),
    credit: issuesOf(reading.replace('추세 부담 조건은 아직 빠져 있다', '신용은 안정적이다')),
    lead: issuesOf(reading.replace('시장 상태는 다소 부담이고', '반도체와 AI가 여전히 시장을 주도한다.'))
  };
  // Reasons for a reversal are interpretation — one attributed sentence is warned, not blocked.
  const warningsOf = (text) => va.validateMarketAnalysisText(text, fx.data, fx.snapshot, opts).warnings;
  check('v60.24 a reversal-day reading with dated reasons for the fall and the rebound publishes; one attributed sentence is warned (reversal-drivers-missing), not blocked; a wrong core CPI, a wrong credit state or a bare "semis lead" still block',
    !issuesOf(reading).length && !warningsOf(reading).includes('reversal-drivers-missing') && !issuesOf(oneSided).includes('reversal-drivers-missing') && warningsOf(oneSided).includes('reversal-drivers-missing')
      && stillBlocked.coreCpi.includes('metric-value-mismatch:macro.core-cpi') && stillBlocked.credit.includes('axis-state-contradiction:credit') && stillBlocked.lead.includes('leadership-claim-during-break'),
    JSON.stringify({ reading: issuesOf(reading), oneSided: issuesOf(oneSided), oneSidedWarnings: warningsOf(oneSided), stillBlocked }));
  const titles = va.buildMarketAnalysisHeadlineContext(fx.data).map((row) => row.title);
  check('v58.59 HEADLINE_CONTEXT seats the market-wrap and spending headlines before filling by feed (WSJ U-turn, SpaceX capex); single-stock movers do not take those seats',
    titles.includes('Stocks Make a U-Turn on Hopes of U.S.-Iran Diplomacy') && titles.includes('SpaceX says its capex could double this quarter as AI spending grows')
      && !titles.some((title) => /^(?:Spotify|Texas Instruments)/.test(title)) && titles.length === va.HEADLINE_CONTEXT_MAX, JSON.stringify(titles));
  // Producer: both attempts blocked, each carrying a sentence that passes its own gate — the new day still gets it.
  const sentence = '오늘의 반등은 AI 투자 기대의 복귀와 하락 뒤 숨 고르기 사이에 있다.';
  const prompts = [];
  const blocked = `${fx.attempts[0].text}\n${va.MARKET_SENTENCE_LABEL} ${sentence}`;
  const stub = async (prompt) => { prompts.push(prompt); return { text: blocked }; };
  const nowMs = Date.parse(fx.nowMs);
  const previous = { status: 'blocked', sentence: fx.data.marketAnalysis.sentence };
  const warn = console.warn; const log = console.log; console.warn = () => {}; console.log = () => {};
  let run;
  try { run = await genMarketAnalysis(fx.data, fx.snapshot, { previous, request: stub, nowMs, history: fx.history, narrative: { text: '', signature: 'fixture', themes: [] }, earnings: fx.earnings, published: () => null, recordRejections: null }); } finally { console.warn = warn; console.log = log; }
  const published = applyMarketAnalysis({ ...fx.data, meta: { ...fx.data.meta } }, run, { previous, nowMs });
  check('v58.59 a blocked day still opens with its own sentence when the candidate passes the sentence gate (was no-new-candidate all morning)',
    run?.status !== 'verified' && published.marketAnalysis.sentence?.day === '2026-10-21' && published.marketAnalysis.sentence?.text === sentence && published.meta.marketSentenceReject === null,
    JSON.stringify({ status: run?.status, sentence: published.marketAnalysis.sentence, reject: published.meta.marketSentenceReject }));
  const prompt = prompts[0] || '';
  // The slots are ids (CLOSE_MOVE / LIVE_MOVE / NEXT_CHECK), never the Korean words the model copied ("압력은 …").
  check('v58.59 the prompt orders pressure -> current move -> confirm/deny with dated headlines and the next large-cap earnings',
    /^MARKET_DRIVERS /m.test(prompt) && /^- CLOSE_MOVE \([^)]*\): 코스피 10\/20 종가 -3\.73%/m.test(prompt) && /^- LIVE_MOVE \([^)]*\): 코스피 10\/20 종가 -3\.73% 뒤 장중 11:01 KST 기준 \+4\.48%/m.test(prompt)
      && !/^- (?:압력|지금|확인·반증):/m.test(prompt)
      && /WTI 장중 \d\d:\d\d KST 기준 -2\.62%/.test(prompt) && /^- NEXT_CHECK \([^)]*\): 다음 대형주 실적: 10\/21\(수\) 장 시작 전 · 한국 10\/21\(수\) 밤 TMO \/ 10\/21\(수\) 장 마감 후 · 한국 10\/22\(목\) 새벽 META·TSLA·LRCX/m.test(prompt)
      && /Stocks Make a U-Turn on Hopes of U\.S\.-Iran Diplomacy \[WSJ\] date=10\/21/.test(prompt) && /직전 미국 장 마감\(10\/20 16:00 ET\) 뒤/.test(prompt)
      && nextEarningsLine({ earnings: [] }, '2026-10-20') === '', prompt.match(/^MARKET_DRIVERS[\s\S]{0,900}/m)?.[0] || 'no MARKET_DRIVERS');
}

{
  // v58.62 (live 2026-10-21): the reading explained KOSPI +3.3% only as "AI 투자심리 회복" while Nasdaq 100 futures were
  // +0.99% after SpaceX's AI-capex headline — semis, US futures and Asia were not evidence it could cite. The snapshot now
  // carries an optional evidence tier (SOXX, ES=F, NQ=F, ^N225, ^HSI). Fixture: the same 02:21Z run, with the tier's
  // provider values for that minute built through the real snapshot builder; no model call.
  const fx = JSON.parse(readFileSync(join(root, 'scripts/fixtures/market-analysis-20261021.json'), 'utf8'));
  const tier = JSON.parse(readFileSync(join(root, 'scripts/fixtures/market-analysis-evidence-tier-20261021.json'), 'utf8'));
  const va = await import('./lib/market-analysis-validate.mjs');
  const { buildMarketSnapshot } = await import('./build-market-snapshot.mjs');
  const { genMarketAnalysis } = await import('./producer/market-narrative.mjs');
  const nowMs = Date.parse(tier.nowMs);
  const built = buildMarketSnapshot({ quotes: tier.quotes, attemptedAt: tier.nowMs, source: 'fixture', now: nowMs });
  const snapshot = { ...fx.snapshot, evidenceQuotes: built.snapshot.evidenceQuotes };
  const opts = { context: fx.context, history: fx.history };
  const issuesOf = (text, snap = snapshot) => va.validateMarketAnalysisText(text, fx.data, snap, opts).issues;
  const evidence = va.buildMarketAnalysisEvidence(fx.data, { snapshot });
  check('v58.62 the evidence tier reaches the reading only from the snapshot (SOXX closed, NQ/Nikkei/Hang Seng in session); without the tier there is no such row',
    ['market.semis', 'market.nasdaq100-futures', 'market.nikkei', 'market.hangseng'].every((id) => evidence.some((row) => row.metricId === id))
      && evidence.find((row) => row.metricId === 'market.semis')?.session === 'MARKET_CLOSED'
      && !va.buildMarketAnalysisEvidence(fx.data, { snapshot: fx.snapshot }).some((row) => va.EVIDENCE_TIER_METRIC_IDS.includes(row.metricId)),
    JSON.stringify(evidence.map((row) => `${row.metricId}:${row.session}`)));
  const reading = ['코스피는 10/20 종가 -3.73%(5거래일 -8.00%)로 밀렸고, WTI는 10/20 종가 -1.80%였지만 5거래일로는 +8.13% 올라 있었다[regime-context].',
    '10/20 블룸버그 보도에 따르면 코어위브 채권 급락이 AI 인프라 자금 조달 우려로 번졌다 — 반도체·대형 기술주에 부담이 몰린 배경으로 거론됐다.',
    '지금은 코스피 장중 11:01 KST 기준 +4.48%로 반대 방향이며, 10/21 연합뉴스 속보(잠정)에 따르면 매수 사이드카가 발동됐다.',
    '10/21 Business Insider 보도에 따르면 SpaceX의 AI 설비투자 확대 전망이 반도체 반등을 이끌었고, 10/21 WSJ 보도에 따르면 미국·이란 외교 기대가 증시의 방향을 돌렸다.',
    '같은 시각 나스닥 100 선물은 장중 11:10 KST 기준 +0.99%, 닛케이 225는 장중 11:10 KST 기준 +1.12%로 함께 올랐고, 반도체 ETF(SOXX)는 10/20 종가 -0.38%로 아직 반등 전이었다.',
    '시장 상태는 다소 부담이고 지금 흐름은 「소수 주도 → 동반 약세 전환 확인 중」 — 조건 충족 2/3이며, 추세 부담 조건은 아직 빠져 있다[regime-context].'].join('\n');
  const futuresAlone = '나스닥 100 선물은 +0.99% 올랐다.';
  const variants = {
    reading: issuesOf(reading),
    wrongFutures: issuesOf(reading.replace('+0.99%', '+1.99%')),
    wrongSemis: issuesOf(reading.replace('-0.38%', '+2.40%')),
    futuresNoTime: issuesOf(reading.replace('추세 부담 조건은 아직 빠져 있다[regime-context].', `추세 부담 조건은 아직 빠져 있다[regime-context].\n${futuresAlone}`)),
    // Before v58.62 "S&P 500 선물" was read as the S&P 500 itself and checked against its +0.28% close.
    spxFutures: issuesOf(reading.replace('나스닥 100 선물은', 'S&P 500 선물은 장중 11:10 KST 기준 +0.58%, 나스닥 100 선물은'))
  };
  check('v58.62 a reading that cites the NQ futures and Nikkei moves (장중 + KST time) and the SOXX close publishes; a wrong futures or semis change, an untimed futures move, or futures read as the cash index block',
    !variants.reading.length && variants.wrongFutures.includes('metric-change-mismatch:market.nasdaq100-futures') && variants.wrongSemis.includes('metric-change-mismatch:market.semis')
      && variants.futuresNoTime.includes('intraday-time-missing:market.nasdaq100-futures') && !variants.spxFutures.some((issue) => /market\.spx/.test(issue)),
    JSON.stringify(variants));
  const prompts = [];
  const stub = async (prompt) => { prompts.push(prompt); return { text: `${reading}\n${va.MARKET_SENTENCE_LABEL} 오늘의 반등은 AI 투자 기대의 복귀와 하락 뒤 숨 고르기 사이에 있다.` }; };
  const warn = console.warn; const log = console.log; console.warn = () => {}; console.log = () => {};
  let run;
  try { run = await genMarketAnalysis(fx.data, snapshot, { previous: null, request: stub, nowMs, history: fx.history, narrative: { text: '', signature: 'fixture', themes: [] }, earnings: fx.earnings, published: () => null, recordRejections: null }); } finally { console.warn = warn; console.log = log; }
  const prompt = prompts[0] || '';
  // The run builds its own REGIME_CONTEXT from the history tail, so its other verdict checks differ from the fixture
  // context; only the evidence tier's own issues are asserted absent here.
  check('v58.62 the prompt carries the SOXX close in METRIC_EVIDENCE and the futures/Asian in-session moves under CROSS_MARKET_INTRADAY',
    /^METRIC_EVIDENCE:[\s\S]*?^- market\.sector\.semis:\w+ SOXX=546\.36 USD change=-0\.38% vs previous close/m.test(prompt)
      && /^CROSS_MARKET_INTRADAY [^\n]*\n(?:- [^\n]*\n)*?- market\.futures\.nasdaq100:\w+ NQ=29970\.25 index change=\+0\.99% vs previous close 장중 11:10 KST/m.test(prompt)
      && /- market\.index\.nikkei225:\w+ Nikkei=64789\.89 index change=\+1\.1\d% vs previous close 장중 11:10 KST/.test(prompt)
      && !(run?.semanticIssues || []).some((issue) => /market\.(?:semis|nasdaq100-futures|nikkei|hangseng)/.test(issue)),
    JSON.stringify({ status: run?.status, issues: run?.semanticIssues, cross: prompt.match(/^CROSS_MARKET_INTRADAY[\s\S]{0,700}/m)?.[0] || 'no CROSS_MARKET_INTRADAY' }));
}

{
  // The market reading carries the market investigation's conclusion on the same close (investigation-conclusion.mjs): live
  // 2026-11-25 the 오늘 AI 조사 said the 11/24 catalyst was not confirmed while the 브리핑 AI 해설 named a cause of its own.
  // Fixture: the 10/21 run (US close 10/20); no model call.
  const fx = JSON.parse(readFileSync(join(root, 'scripts/fixtures/market-analysis-20261021.json'), 'utf8'));
  const va = await import('./lib/market-analysis-validate.mjs');
  const { investigationFactLines } = await import('./lib/investigation-conclusion.mjs');
  const { genMarketAnalysis } = await import('./producer/market-narrative.mjs');
  const open = { status: 'verified', session: { us: '2026-10-20' }, causes: [{ claim: 'AI 인프라 자금 조달 우려가 반도체 매도로 이어졌다는 추론이다', kind: 'inference', outlet: null, date: null, url: null }], unknowns: ['10/20 코스피 하락의 직접 촉매'] };
  const found = { status: 'verified', session: { us: '2026-10-20' }, causes: [{ claim: '코어위브 채권 급락이 AI 인프라 자금 조달 우려로 번졌다', kind: 'news', outlet: 'Bloomberg', date: '2026-10-20', url: 'https://www.bloomberg.com/x' }], unknowns: [] };
  const ivIssues = (text, investigation) => va.validateMarketAnalysisText(text, fx.data, fx.snapshot, { history: fx.history,
    context: [fx.context, ...investigationFactLines(investigation, { session: '2026-10-20' })].join('\n') }).warnings.filter((issue) => issue.startsWith('investigation-')); // a cause is interpretation: it warns
  const asserted = '코스피는 10/20 종가 -3.73%로 밀렸고, 이는 코어위브 채권 급락 때문입니다.';
  const attributed = '코스피는 10/20 종가 -3.73%로 밀렸고, 10/20 블룸버그 보도에 따르면 코어위브 채권 급락이 배경으로 거론됐습니다.';
  check('v60.56 investigation absent or of another session: no lines and no cause issue (the reading is checked as before)',
    investigationFactLines(null, { session: '2026-10-20' }).length === 0 && investigationFactLines({ ...open, session: { us: '2026-10-17' } }, { session: '2026-10-20' }).length === 0
      && investigationFactLines({ ...open, status: 'blocked' }, { session: '2026-10-20' }).length === 0 && ivIssues(asserted, null).length === 0);
  check('v60.56 investigation unconfirmed: a cause the reading states as fact for the session is flagged with repair guidance; the headline attributed passes',
    ivIssues(asserted, open).join() === 'investigation-cause-unconfirmed' && ivIssues(attributed, open).length === 0
      && va.describeMarketAnalysisIssues(asserted, ['investigation-cause-unconfirmed']).includes('INVESTIGATION found no report'), JSON.stringify([ivIssues(asserted, open), ivIssues(attributed, open)]));
  check('v60.56 investigation confirmed: the reading may cite the confirmed cause; saying the cause was not found contradicts it',
    ivIssues(attributed, found).length === 0 && ivIssues('코스피 10/20 하락의 원인은 아직 확인되지 않았습니다.', found).join() === 'investigation-cause-contradicted'
      && ivIssues('코스피 10/20 하락의 원인은 아직 확인되지 않았습니다.', open).length === 0);
  const promptOf = async (investigation) => {
    const prompts = [];
    const stub = async (prompt) => { prompts.push(prompt); return { text: `${attributed}\n${va.MARKET_SENTENCE_LABEL} 오늘의 반등은 AI 투자 기대의 복귀와 하락 뒤 숨 고르기 사이에 있다.` }; };
    const warn = console.warn; const log = console.log; console.warn = () => {}; console.log = () => {};
    let run;
    try { run = await genMarketAnalysis({ ...fx.data, marketInvestigation: investigation }, fx.snapshot, { previous: null, request: stub, nowMs: Date.parse(fx.nowMs), history: fx.history, narrative: { text: '', signature: 'fixture', themes: [] }, earnings: fx.earnings, published: () => null, recordRejections: null }); } finally { console.warn = warn; console.log = log; }
    return { prompt: prompts[0] || '', run };
  };
  const withIv = await promptOf(found);
  const stale = await promptOf({ ...found, session: { us: '2026-10-17' } });
  check('v60.56 the market-reading prompt carries the INVESTIGATION section with the confirmed cause and the rule; another session\'s investigation adds nothing and keeps the reuse key',
    /^INVESTIGATION \(이 사이트 AI 원인 조사의 결론[^\n]*\n조사 결론 기준: 10\/20 미국 세션/m.test(withIv.prompt) && withIv.prompt.includes('조사 결론 확인(보도 10/20 Bloomberg): 코어위브 채권 급락이 AI 인프라 자금 조달 우려로 번졌다')
      && !/^INVESTIGATION \(/m.test(stale.prompt) && /\|?iv:[0-9a-f]{12}/.test(String(withIv.run?.narrativeSignature || withIv.run?.blockedAttemptKey || ''))
      && !/iv:/.test(String(stale.run?.narrativeSignature || '')), JSON.stringify({ sig: withIv.run?.narrativeSignature, staleSig: stale.run?.narrativeSignature, status: withIv.run?.status }));
}

// research-channel numbers (analyst actions, quarters against estimates, economic releases,
// retail net-buy lists) are extracted from the full post text, published as digest `signals`, and read by the market
// reading's NARRATIVE_CONTEXT, the screener's 리서치 채널 conditions and the news screen's 채널 데이터 block.
{
  const ts = await import('./lib/telegram-signals.mjs');
  const universe = ts.buildUniverseIndex([{ sym: 'META', name: 'Meta Platforms' }, { sym: 'GOOGL', name: 'Alphabet' }, { sym: 'E', name: 'Eni' },
    { sym: 'BE', name: 'Bloom Energy' }, { sym: 'CRWV', name: 'CoreWeave' }, { sym: 'CLF', name: 'Cleveland-Cliffs' }, { sym: 'IBM', name: 'IBM' },
    { sym: '028050.KS', name: '삼성E&A' }, { sym: '089890.KQ', name: '코세스' }, { sym: '000660.KS', name: 'SK하이닉스' }]);
  const meta = { universe, date: '2026-10-22', postId: 'ch/1' };
  const pt = (text) => ts.extractAnalystActions(text, meta);
  const fromTo = pt("Rosenblatt, 메타(Meta, $META), 투자의견 '매수(Buy)'를 유지, 목표주가를 886달러에서 900달러로 상향")[0];
  const previous = pt('시티즌스(Citizens)의 애널리스트는 알파벳(NASDAQ: GOOGL)의 목표주가를 450.00달러(기존 515.00달러)로 하향 조정하면서 시장수익률 상회 의견은 유지')[0];
  const krList = pt('[시그널랩 리서치] 10/23 오늘의 목표주가 상향\n<삼성E&A[028050] 반복되는 서프라이즈>\niM증권 배세호\nㆍ 투자의견 Buy 유지 목표주가 78,000원으로 상향\n<삼성E&A[028050] 레벨업>\n유안타증권 이창민\nㆍ 투자의견 BUY, 목표주가 77,000으로 상향');
  const manwon = pt('▶️코세스(089890/KQ) / 매수(유지) / TP 5.5만원 (상향, Upside 74.6%)')[0];
  const mover = pt('2026년 10월 19일 프리마켓 주요 종목 동향\n\nCRWV (+6.71%)\nGoldman Sachs가 투자의견을 Buy로 상향하고 목표주가 $106 제시.')[0];
  const customer = pt('한국투자證 "비나텍, 블룸에너지발 수주 확대…목표가 11만2000원 상향"\n투자의견 매수를 유지하고 목표주가를 기존 9만4400원에서 11만2000원으로 상향');
  const ratingTarget = pt("• 메타 (META) — BMO캐피털이 투자의견을 '시장수익률'에서 '시장수익률 상회'로 상향하고 목표주가를 85달러에서 101달러로 조정.")[0];
  check('v58.71 analyst actions: X에서 Y로, Y(기존 X), a KR list post with its title code, 만원 and a mover line each give the ticker, price change and broker',
    fromTo?.ticker === 'META' && fromTo.ptFrom === 886 && fromTo.ptTo === 900 && fromTo.direction === 'raise' && fromTo.broker === 'Rosenblatt' && fromTo.rating === 'buy'
      && previous?.ticker === 'GOOGL' && previous.ptFrom === 515 && previous.ptTo === 450 && previous.direction === 'cut'
      && krList.length === 2 && krList.every((s) => s.ticker === '028050.KS' && s.currency === 'KRW') && krList[0].ptTo === 78000 && krList[0].broker === 'iM증권' && krList[1].ptTo === 77000 && krList[1].broker === '유안타증권'
      && manwon?.ticker === '089890.KQ' && manwon.ptTo === 55000 && manwon.direction === 'raise'
      && mover?.ticker === 'CRWV' && mover.ptTo === 106 && mover.ratingAction === 'upgrade' && mover.rating === 'buy',
    JSON.stringify({ fromTo, previous, krList, manwon, mover }));
  check('v58.71 no ticker is guessed: a customer named in the title is not the rated company, "(E)" is not Eni, and a rating change reads the rating it moved to',
    customer.length === 0 && ts.writtenTickers('NAND 가격은 2027년(E)까지 견조', universe).length === 0 && ratingTarget?.rating === 'buy' && ratingTarget.ratingAction === 'upgrade',
    JSON.stringify({ customer, ratingTarget }));
  const quarter = ts.extractEarnings('IBM 2026년 3분기 실적 발표.\n\n• 매출 171억 달러로 시장 예상치 168억 3,000만 달러 상회.\n\n• 조정 주당순이익(EPS) 2.95달러로 시장 예상치 2.86달러 상회.', meta)[0];
  const korean = ts.extractEarnings('에르메스의 2026년 3분기 실적\n• 매출: 41억 유로, 시장 예상치 41억 2,000만 유로 하회.', meta)[0];
  const moverQuarter = ts.extractEarnings('프리마켓 주요 종목 동향\n\nCLF (+12.87%)\nEPS 예상치를 $0.07 상회했으나 매출은 예상치 하회.', meta)[0];
  const preview = ts.extractEarnings('JP모건) HDD 프리뷰: …\n• 매출 42억 달러(컨센서스 41억 달러) 상회할 것으로 예상', meta);
  check('v58.71 reported quarters: verdicts against estimates, a mover line, the possessive dropped from a Korean name, and a preview is not a result',
    quarter?.ticker === 'IBM' && quarter.revenue === 'beat' && quarter.eps === 'beat' && quarter.quarter === '2026Q3'
      && korean?.ticker === null && korean.name === '에르메스' && korean.revenue === 'miss'
      && moverQuarter?.ticker === 'CLF' && moverQuarter.eps === 'beat' && moverQuarter.revenue === 'miss' && preview.length === 0,
    JSON.stringify({ quarter, korean, moverQuarter, preview }));
  const release = ts.extractMacroReleases('🚨 경제 지표 발표 🚨\n\n🔴 미국 신규 실업수당청구건수\n(Initial Jobless Claims)\n\nㆍ실제치(Actual): 194,000건 🔴\nㆍ예상치(Forecast): 200,000건\nㆍ이전치(Previous): 200,000건', meta)[0];
  const retail = ts.extractRetailFlows('2026년 10월 22일 서학개미 순매수 미국 주식 TOP 50\n\n1위: DIREXION DAILY SEMICONDUCTORS BULL 3X SHS ETF (19.05%)\n2위: SPACE EXPLORATION TECHN-CL A (12.20%)\n3위: PROSHARES ULTRAPRO SHORT QQQ (1.00%)\n4위: PROSHARES ULTRA QQQ ETF (3.36%)', meta)[0];
  check('v58.71 economic releases keep actual, forecast and previous; the retail list sums leveraged long and inverse shares without inferring tickers',
    release?.name === '미국 신규 실업수당청구건수' && release.nameEn === 'Initial Jobless Claims' && release.actual === 194000 && release.forecast === 200000 && release.previous === 200000 && release.surprise === -6000
      && retail?.date === '2026-10-22' && retail.leveragedLongShare === 22.41 && retail.inverseShare === 1 && retail.top.every((row) => !('ticker' in row)),
    JSON.stringify({ release, retail }));
  const merged = ts.mergeSignals([{ kind: 'pt', key: 'pt|A|x|2026-10-01', date: '2026-10-01' }, { kind: 'pt', key: 'pt|B|x|2026-10-20', date: '2026-10-20', ptTo: 1 }, { kind: 'note', key: 'n', date: '2026-10-21' }],
    [{ kind: 'pt', key: 'pt|B|x|2026-10-20', date: '2026-10-20', ptTo: 2 }], { sinceDate: '2026-10-09' });
  check('v58.71 signals merge by key inside the window (new wins, old and unknown kinds drop) and each kind is capped',
    merged.length === 1 && merged[0].ptTo === 2 && Object.values(ts.SIGNAL_LIMITS).every((n) => n > 0 && n <= 240), JSON.stringify(merged));
  // An announced deal is a signal with both tickers; talks and a broker's takeover scenario are not; relays add terms up.
  const dealA = ts.extractDeals('마벨(Marvell, $MRVL )이 루멘텀( $LITE )을 100% 주식교환 방식으로 인수하는 최종 계약 체결\n루멘텀 1주당 마벨 주식 4.5주 지급\n기업가치 약 1,150억 달러', { ...meta, postId: 'a/1' });
  const dealB = ts.extractDeals('$MRVL 의 $LITE 인수 발표, 23.9% 프리미엄', { ...meta, postId: 'a/2' });
  const dealMerged = ts.mergeSignals([], [...dealA, ...dealB]).filter((s) => s.kind === 'deal');
  check('v59.62 announced deals become signals (both tickers, terms merged across relays); talks and takeover-scenario notes do not',
    dealA[0]?.acquirer === 'MRVL' && dealA[0].target === 'LITE' && dealA[0].ratio === 4.5 && dealA[0].valueUsd === 115e9 && dealA[0].payment === 'stock'
      && dealMerged.length === 1 && dealMerged[0].premiumPct === 23.9 && dealMerged[0].ratio === 4.5
      && ts.extractDeals('마벨 $MRVL , 루멘텀 $LITE 인수 막바지 협상 발표 임박', meta).length === 0
      && ts.extractDeals('미즈호, $LITE $MRVL 의 인수 가능성 발표', meta).length === 0,
    JSON.stringify({ dealA, dealMerged }));
  // v59.84 (live 2026-11-04 "CRWD의 MSFT 인수 발표 (약 42억 달러)"): a roundup's items are separate facts; tickers and the
  // deal words of different bullets never pair, a deal deeper in a roundup keeps its own line's terms, and a deal kept
  // under the old head-of-post rule is not carried forward.
  const roundup = '미국 기업 섹터별 소식 정리 (실적 제외)\nAI · 클라우드 · 소프트웨어\n• 크라우드스트라이크 (CRWD) — Falcon 업데이트 발표\n• 마이크로소프트 (MSFT) — 스타트업 인수 발표, 약 42억 달러';
  const nested = '섹터별 소식 정리\n• 크라우드스트라이크 (CRWD) — 신제품\n• $ADBE 의 $FIGM 인수 최종 계약 체결, 약 200억 달러\n• 기타 $9B 투자';
  const roundUniverse = { ...meta.universe, symbols: new Set([...(meta.universe?.symbols || []), 'CRWD', 'MSFT']) };
  const nestedDeal = ts.extractDeals(nested, meta)[0];
  check('v59.84 a roundup never pairs two bullets into one deal; a nested deal reads its own line; old-rule deals are dropped on merge',
    ts.extractDeals(roundup, { ...meta, universe: roundUniverse }).length === 0
      && nestedDeal?.acquirer === 'ADBE' && nestedDeal.target === 'FIGM' && nestedDeal.valueUsd === 20e9 && nestedDeal.rule === ts.DEAL_RULE
      && ts.mergeSignals([{ kind: 'deal', key: 'deal|CRWD|MSFT', acquirer: 'CRWD', target: 'MSFT', date: '2026-11-04' }], []).length === 0,
    JSON.stringify({ roundup: ts.extractDeals(roundup, { ...meta, universe: roundUniverse }), nestedDeal }));
  check('v58.71 the producer extracts signals from fresh full text, keeps data posts in the lists, never republishes text, and seeds the window once',
    /extractPostSignals\(\{ id: post, text, datetime: date\.toISOString\(\), localDateKst: kstDate\(date\) \}, UNIVERSE\)/.test(fetchTelegram)
      && /scoreItem\(text, tags, \[\.\.\.tickers, \.\.\.roles\.listTickers, \.\.\.roles\.relatedTickers\], signals\.length > 0\)/.test(fetchTelegram)
      && /const \{ text, signals: _signals, \.\.\.rest \} = it;/.test(fetchTelegram)
      && /mergeSignals\(previousDigest\?\.signals, freshItems\.flatMap\(it => it\.signals \|\| \[\]\)/.test(fetchTelegram)
      && /if \(!Array\.isArray\(prev\.signals\)\) previousLastPostId\.clear\(\);/.test(fetchTelegram)
      && /^\s*signals,$/m.test(fetchTelegram));
  check('v58.71 the classifier no longer tags every dollar price as macro or a buyback as an insider trade',
    !/payrolls\|달러\|금리/.test(fetchTelegram) && /달러\\s\*\(\?:강세\|약세/.test(fetchTelegram) && !/임원 매수\|자사주/.test(fetchTelegram));
  const nc = await import('./lib/narrative-context.mjs');
  const at = Date.parse('2026-10-23T01:00:00.000Z');
  const digest = { signals: [release, retail, { ...retail, key: 'retail|순매수|2026-10-21', date: '2026-10-21', leveragedLongShare: 10.84 }, fromTo, previous, quarter, { ...fromTo, key: 'old', date: '2026-10-01' }] };
  const narrative = nc.buildNarrativeContext({ telegramDigest: digest, nowMs: at });
  check('v58.71 NARRATIVE_CONTEXT carries a CHANNEL_DATA block (release vs forecast, retail leverage vs the prior list, analyst and earnings tallies) marked not METRIC_EVIDENCE; a new release or list changes the signature',
    /채널 데이터 \(리서치 채널이 전한 수치[^\n]*METRIC_EVIDENCE가 아니다\)/.test(narrative.text) && /미국 신규 실업수당청구건수 \(Initial Jobless Claims\): 예상보다 낮음/.test(narrative.text)
      && /레버리지 롱 상품 22\.41% \(직전 2026-10-21 10\.84%\)/.test(narrative.text) && /목표주가 상향 1건 · 하향 1건/.test(narrative.text) && /예상 상회 1곳\(IBM\)/.test(narrative.text)
      // Each printed release counts with its date and figures (a corrected actual changes the signature).
      && narrative.signature === '#macro|Initial Jobless Claims|2026-10-22:2026-10-22:194000:200000:200000,2026-10-22' && nc.buildNarrativeContext({ nowMs: at }).text === '',
    `${narrative.signature}\n${narrative.text}`);
  const cs = await import('../src/domain/screener/channel-signals.js');
  const cc = await import('../src/domain/screener/custom-conditions.js');
  const parser = await import('../src/domain/screener/condition-text-parser.js');
  const signals = [fromTo, { ...fromTo, key: 'k2', broker: 'Citi' }, previous, quarter, mover];
  const readSignal = (row, key) => cs.channelSignalValue(signals, row, key);
  const raise = { id: 'tg-pt-raise', value: 2 };
  // The screener's own reader takes the signals js/aio-data.js publishes on the window.
  const { customRead } = await import('../src/ui/pages/screener.js');
  const savedSignals = globalThis.AIO_TELEGRAM_SIGNALS;
  globalThis.AIO_TELEGRAM_SIGNALS = signals;
  const screenerRead = (row, key) => customRead(row, key);
  check('v58.71 screener: a row reads only its own reported signals, an unmentioned row has no data (not zero), and the 리서치 채널 conditions and phrases resolve',
    cc.evaluateCondition(raise, { sym: 'META' }, readSignal) === true && cc.evaluateCondition(raise, { sym: 'GOOGL' }, readSignal) === false && cc.evaluateCondition(raise, { sym: 'AAPL' }, readSignal) === null
      && cc.evaluateCondition({ id: 'tg-earnings-beat' }, { sym: 'IBM' }, readSignal) === true && cc.evaluateCondition({ id: 'tg-upgrade' }, { sym: 'CRWV' }, readSignal) === true
      && parser.parseConditionText('목표주가 상향 + 실적 서프라이즈').conditions?.map((c) => c.id).join(',') === 'tg-pt-raise,tg-earnings-beat'
      && screenerRead({ sym: 'META' }, 'tgPtRaises') === 2 && screenerRead({ sym: 'AAPL' }, 'tgPtRaises') === null,
    JSON.stringify(parser.parseConditionText('목표주가 상향 + 실적 서프라이즈')));
  // v58.71 (data audit): Yahoo left 10/22 daily bars empty for WTI and others, so the briefing showed their 10/21 session
  // beside the S&P 500's 10/22 one with no date. Each move row carries its close date; a row on another date names it.
  const { buildMarketRead } = await import('../src/domain/briefing/market-read.js');
  const sessions = ['2026-10-19', '2026-10-20', '2026-10-21', '2026-10-22'].map((date, i) => ({ date, spx: 6000 + i, wti: i === 3 ? null : 80 + i }));
  const moveRows = buildMarketRead({ history: sessions }).moves || [];
  check('v58.71 briefing move rows carry their own close date (WTI on its last bar, the S&P 500 on the latest session)',
    moveRows.find((row) => row.label === 'S&P 500')?.asOf === '2026-10-22' && moveRows.find((row) => row.label === 'WTI')?.asOf === '2026-10-21', JSON.stringify(moveRows));
  const chatCtx = await import('../src/ai/context/channel-signals.js');
  const chatNow = Date.parse('2026-10-23T03:00:00Z');
  const chatText = chatCtx.formatChannelSignalEvidence(digest.signals, { tickers: ['META'], market: true, nowMs: chatNow });
  // A release or retail reading older than the 72-hour narrative window is not offered as the channels' current word.
  const agedMarket = chatCtx.formatChannelSignalEvidence([{ kind: 'macro', date: '2026-10-14', name: '미국 실업률', actual: 4.1, forecast: 4.2 }, { kind: 'macro', date: '2026-10-22', name: '미국 CPI', actual: 3, forecast: 3.1 },
    { kind: 'retail', side: 'buy', date: '2026-10-12', top10Share: 90, leveragedLongShare: 60 }], { market: true, nowMs: chatNow });
  check('v60.16 chat: the market channel lines keep the 72-hour narrative window (an older release or retail row is left out)',
    /2026-10-22 경제지표\] 미국 CPI/.test(agedMarket) && !/2026-10-14|서학개미/.test(agedMarket), agedMarket);
  const relayed = ts.mergeSignals([], [{ ...fromTo, key: 'a', date: '2026-10-21' }, { ...fromTo, key: 'b', date: '2026-10-22' }]);
  check('v58.71 chat: a ticker question gets its reported actions, a market question the releases and retail leverage, attributed as channel reports; one report relayed twice counts once',
    /\[2026-10-22 META\] Rosenblatt 목표주가 886 USD → 900 USD 상향/.test(chatText) && /서학개미 순매수\] 상위 10종목/.test(chatText) && /리서치 채널 보도에 따르면/.test(chatText)
      && chatCtx.formatChannelSignalEvidence(digest.signals, { tickers: ['AAPL'] }) === '' && relayed.length === 1 && relayed[0].date === '2026-10-21',
    chatText);
  const cd = await import('../src/ui/components/channel-data.js');
  const panel = cd.channelDataModel(digest.signals);
  check('v58.71 the news screen 채널 데이터 block: one reading, the leverage share by day, the rows in a fold',
    /10\/22 서학개미 순매수 상위 10종목에서 레버리지 롱 상품 비중은 22\.41%로 직전\(10\.84%\)보다 늘었습니다\./.test(panel?.reading || '') && panel.leverage.map((row) => row.date).join(',') === '2026-10-21,2026-10-22'
      && panel.actions.some((row) => row === '10/22 META, Rosenblatt, $886 → $900 상향, 매수') && panel.releases.length === 1 && cd.channelDataModel([]) === null,
    JSON.stringify(panel));
  if (savedSignals === undefined) delete globalThis.AIO_TELEGRAM_SIGNALS; else globalThis.AIO_TELEGRAM_SIGNALS = savedSignals;
}
// v58.71 (pipeline audit): the remaining audit fixes, one behaviour each.
{
  const { backtestFactors } = await import('./lib/factors.mjs');
  const dates = [];
  for (let day = Date.parse('2026-01-02T00:00:00Z'); dates.length < 200; day += 86400000) { const weekday = new Date(day).getUTCDay(); if (weekday && weekday < 6) dates.push(new Date(day).toISOString().slice(0, 10)); }
  const holiday = dates[150];
  const stock = (sym, skip) => { const ds = dates.filter((date) => date !== skip); let price = 100; const closes = ds.map((_, index) => (price *= 1 + Math.sin(index + sym.length) * 0.01)); return { sym, dates: ds, closes, adjCloses: closes.slice(), volumes: ds.map(() => 1e6), highs: closes, lows: closes }; };
  const bt = backtestFactors([...Array.from({ length: 10 }, (_, index) => stock(`U${index}`)), ...Array.from({ length: 3 }, (_, index) => stock(`00593${index}.KS`, holiday))]);
  check('v58.71 the backtest calendar keeps a US session that is a KRX holiday (coverage judged within the largest market)',
    bt.dateAlignment?.calendarMarket === 'US' && bt.dateAlignment?.calendarDates?.includes(holiday), JSON.stringify(bt.dateAlignment?.calendarMarket));

  const { retainMarketRows } = await import('./producer/screener.mjs');
  const fresh = { AAPL: { sym: 'AAPL' }, MSFT: { sym: 'MSFT' } };
  const kept = retainMarketRows({ data: fresh, syms: ['AAPL', 'MSFT', '005930.KS', '000660.KS'], previous: { asOf: '2026-10-22T22:00:00Z', data: { '005930.KS': { factorSessionDate: '2026-10-22' }, '000660.KS': { factorSessionDate: '2026-10-22' } } } });
  const notNeeded = retainMarketRows({ data: { ...fresh, '005930.KS': {}, '000660.KS': {} }, syms: ['AAPL', 'MSFT', '005930.KS', '000660.KS'], previous: { data: {} } });
  check('v58.71 a KR outage keeps the last published KR rows, declared, instead of refusing the whole screener',
    kept?.carried === 2 && fresh['005930.KS']?.retainedFrom === '2026-10-22T22:00:00Z' && fresh['005930.KS']?.factorSessionDate === '2026-10-22' && notNeeded === null, JSON.stringify(kept));

  const { keepDisplacedSessions } = await import('./producer/history.mjs');
  const fxMeta = (observedAt, sessionDate) => ({ observedAt, fetchedAt: observedAt, source: 'Yahoo chart', observationRelation: 'previous-completed-close', sessionDate });
  const hist = [{ date: '2026-10-20', usdkrw: 1325.9, fieldMeta: { usdkrw: fxMeta('2026-10-20T21:00:00Z', '2026-10-20') } }, { date: '2026-10-22', usdkrw: 1331.2, fieldMeta: { usdkrw: fxMeta('2026-10-21T21:00:00Z', '2026-10-21') } }];
  const displaced = keepDisplacedSessions(hist, '2026-10-22', { fieldMeta: { usdkrw: fxMeta('2026-10-22T21:00:00Z', '2026-10-22') } }, { fields: ['usdkrw'] });
  check('v58.71 a session close that only today\'s row held is written into its own row before the upsert replaces it',
    displaced.length === 1 && hist.find((row) => row.date === '2026-10-21')?.usdkrw === 1331.2 && keepDisplacedSessions(hist, '2026-10-22', { fieldMeta: { usdkrw: fxMeta('2026-10-22T21:00:00Z', '2026-10-22') } }, { fields: ['usdkrw'] }).length === 0,
    JSON.stringify(displaced));

  const { parseFredHyOasCsv } = await import('./lib/macro-sources.mjs');
  const { mergeMacroPlanes } = await import('./producer/macro-merge.mjs');
  const hy = parseFredHyOasCsv(['observation_date,BAMLH0A0HYM2', '2026-10-14,2.80', '2026-10-15,2.82', '2026-10-16,2.85', '2026-10-19,2.90', '2026-10-20,2.95', '2026-10-21,3.00', '2026-10-22,3.10'].join('\n'));
  const merged = mergeMacroPlanes({ macroRaw: { hyOAS: 3.0, hyOASDelta: 0.05, hyOASDelta5: 0.18, _asOf_hyOAS: '2026-10-21' }, previousMacro: {}, bls: {}, bea: {}, treasury: {}, fredHyOas: hy });
  check('v58.71 a newer public-CSV HY OAS date brings its own one-day and five-session deltas',
    merged._asOf_hyOAS === '2026-10-22' && merged.hyOASDelta === 0.1 && merged.hyOASDelta5 === 0.28, JSON.stringify({ d: merged.hyOASDelta, d5: merged.hyOASDelta5 }));

  // Pipeline audit DATA-01/02: a newer official month brings its own change; a failed official read never takes
  // the field back to FRED's lagging month; FRED catching up takes the field back over.
  {
    const okBls = { status: 'ok', fetchedAt: '2026-10-24T00:00:00Z', values: { blsCpiYoY: 2.5 }, series: { cpi: { status: 'ok', observedAt: '2026-09-01' } } };
    const promoted = mergeMacroPlanes({ macroRaw: { _source: 'fred', cpi: 2.9, cpiDelta: 0.4, _asOf_cpi: '2026-08-01' }, previousMacro: {}, bls: okBls, bea: {}, treasury: {}, fredHyOas: {} });
    const held = mergeMacroPlanes({ macroRaw: { _source: 'fred', cpi: 3.0, cpiDelta: 0.1, _asOf_cpi: '2026-08-01' }, previousMacro: { cpi: 2.5, cpiDelta: -0.4, _asOf_cpi: '2026-09-01', _source_cpi: 'bls-official-primary', _freshness_cpi: 'observed' }, bls: { status: 'unavailable' }, bea: {}, treasury: {}, fredHyOas: {} });
    const caught = mergeMacroPlanes({ macroRaw: { _source: 'fred', cpi: 2.5, cpiDelta: -0.4, _asOf_cpi: '2026-09-01' }, previousMacro: { cpi: 2.5, _asOf_cpi: '2026-09-01', _source_cpi: 'bls-official-primary' }, bls: { status: 'unavailable' }, bea: {}, treasury: {}, fredHyOas: {} });
    check('v58.77 DATA-01/02 official month change recomputed; no month regression on a failed official read; FRED catch-up takes over',
      promoted.cpi === 2.5 && promoted.cpiDelta === -0.4 && promoted._asOf_cpi === '2026-09-01'
        && held.cpi === 2.5 && held._asOf_cpi === '2026-09-01' && held._source_cpi === 'bls-official-primary' && held.cpiDelta === -0.4
        && caught._source_cpi === 'fred-official-primary', JSON.stringify({ promoted: [promoted.cpi, promoted.cpiDelta], held: [held.cpi, held._asOf_cpi, held._source_cpi] }));
  }
  // The extended shard is validated again against the rebased core before it is pushed.
  {
    // verifyCommit runs on the commit and again after every rebase (publish-data-commit.mjs).
    const extended = DATA_PUBLISH_SETS['refresh-screener-extended'];
    check('v58.77 DATA-05 extended push retry revalidates the rebased shard against the new core',
      extended.verifyCommit.includes('node scripts/validate-screener-extended.mjs public-data/screener-extended.json')
      && extended.verifyCommit.includes('node scripts/ci-screener-extended-contract-check.mjs')
      && readFileSync(new URL('../.github/workflows/refresh-screener.yml', import.meta.url), 'utf8').includes('scripts/publish-data-commit.mjs --set refresh-screener-extended'));
  }

  const { previousCloseBarIndex } = await import('./fetch-data.mjs');
  const bar = (iso, close) => ({ timestamp: Date.parse(iso) / 1000, close });
  const tokyo = previousCloseBarIndex([bar('2026-10-20T00:00:00Z', 1), bar('2026-10-21T00:00:00Z', 2)], { exchangeTimezoneName: 'Asia/Tokyo', gmtoffset: 32400, regularMarketTime: Date.parse('2026-10-22T00:05:00Z') / 1000 }, '^N225');
  const fx = previousCloseBarIndex([bar('2026-10-20T23:00:00Z', 1), bar('2026-10-21T23:00:00Z', 2), bar('2026-10-22T23:00:00Z', 3)], { exchangeTimezoneName: 'Europe/London', gmtoffset: 3600, regularMarketTime: Date.parse('2026-10-22T23:10:00Z') / 1000 }, 'KRW=X');
  check('v58.71 an exchange opening before its bar prints compares with the last session (Tokyo), continuous FX keeps the bar before last',
    tokyo === 1 && fx === 1, JSON.stringify({ tokyo, fx }));
  // v58.80 (first-users bundle 1): the real 10/25 DXY read — Sunday's empty reopen bar follows Friday's; Friday's close is
  // compared with Thursday's (101.61), not with Friday's own settle (101.81).
  const dxyWeekend = previousCloseBarIndex([bar('2026-10-21T04:00:00Z', 101.78), bar('2026-10-22T04:00:00Z', 101.61), bar('2026-10-23T04:00:00Z', 101.81), bar('2026-10-25T04:00:00Z', null)],
    { exchangeTimezoneName: 'America/New_York', gmtoffset: -14400, regularMarketTime: Date.parse('2026-10-23T20:59:59Z') / 1000 }, 'DX-Y.NYB');
  check('v58.80 a weekend reopen bar listed after the quote is not the quote session (DXY 10/23 vs 10/22)', dxyWeekend === 1, String(dxyWeekend));

  // Around a crude expiry the continuous quote is the next month while its bars are the expiring month.
  // Real reads: WTI 10/20 (December 97.82; November bars 103.66 → 101.79), Brent 10/23 (January 111.70; December 113.17).
  {
    const { futuresContractCandidates, sameContractChange, ROLLING_FUTURES } = await import('./producer/quotes.mjs');
    const chart = (price, time, bars) => ({ meta: { regularMarketPrice: price, regularMarketTime: Date.parse(time) / 1000, exchangeTimezoneName: 'America/New_York', gmtoffset: -14400 },
      timestamp: bars.map(([date]) => Date.parse(`${date}T04:00:00Z`) / 1000), indicators: { quote: [{ close: bars.map(([, close]) => close) }] } });
    const wtiQuote = { symbol: 'CL=F', regularMarketPrice: 97.82, regularMarketTime: Date.parse('2026-10-20T20:59:58Z') / 1000, regularMarketPreviousClose: 103.66 };
    const november = sameContractChange(wtiQuote, 'CLX26.NYM', chart(101.79, '2026-10-20T20:59:58Z', [['2026-10-16', 101.41], ['2026-10-19', 103.66], ['2026-10-20', 101.79]]));
    const december = sameContractChange(wtiQuote, 'CLZ26.NYM', chart(97.82, '2026-10-20T20:59:58Z', [['2026-10-16', 99.02], ['2026-10-19', 98.54], ['2026-10-20', 97.82]]));
    const brent = sameContractChange({ symbol: 'BZ=F', regularMarketPrice: 111.7, regularMarketTime: Date.parse('2026-10-23T20:59:57Z') / 1000 }, 'BZF27.NYM',
      chart(111.7, '2026-10-23T20:59:57Z', [['2026-10-21', 105.07], ['2026-10-22', 108.66], ['2026-10-23', 111.7]]));
    const quoteSource = readFileSync(new URL('./producer/quotes.mjs', import.meta.url), 'utf8');
    check('v58.80 a rolled crude quote takes its 1-day change from the same contract (WTI 10/20 −0.7% not −5.6%, Brent 10/23 +2.8% not −1.3%)',
      november === null && december?.prev === 98.54 && Math.abs(december.pct - -0.731) < 0.01 && december.previousCloseSessionDate === '2026-10-19'
        && Math.abs(brent?.pct - 2.798) < 0.01 && brent.previousCloseSessionDate === '2026-10-22'
        && futuresContractCandidates('CL', Date.parse('2026-10-20T12:00:00Z')).join() === 'CLX26.NYM,CLZ26.NYM,CLF27.NYM'
        && futuresContractCandidates('BZ', Date.parse('2026-12-05T12:00:00Z')).join() === 'BZF27.NYM,BZG27.NYM,BZH27.NYM'
        && Object.keys(ROLLING_FUTURES).join() === 'CL=F,BZ=F' && /if \(ROLLING_FUTURES\[symbol\]\) await alignRollingFuturesQuote\(host, quote\)/.test(quoteSource),
      JSON.stringify({ november, december, brent }));
  }

  const { parsePeriodicFilers } = await import('./fetch-sec-fundamentals.mjs');
  const filers = parsePeriodicFilers(['Form Type   Company Name      CIK         Date Filed  File Name', '10-Q        APPLE INC         320193      20261022    edgar/data/320193/0000320193-26-000105.txt', '8-K         APPLE INC         320193      20261023    edgar/data/320193/0000320193-26-000106.txt', '10-K/A      AGILENT TECH      1090872     20261021    edgar/data/1090872/0001090872-26-000050.txt'].join('\r\n'));
  check('v58.71 the EDGAR daily form index names periodic filers by CIK and filing date (8-K is not a periodic report)',
    filers.get('0000320193') === '2026-10-22' && filers.get('0001090872') === '2026-10-21' && filers.size === 2, JSON.stringify([...filers]));
}
// v58.71 (pipeline audit): the 00:16Z run of 10/22 published US 10/20 over a 10/21 artifact; a market moving backwards keeps the last publish.
{
  const { sessionRegressions } = await import('./producer/screener.mjs');
  const back = sessionRegressions({ US: '2026-10-21', KR: '2026-10-21' }, { US: { sessionDate: '2026-10-20' }, KR: { sessionDate: '2026-10-21' }, INTL: { sessionDate: '2026-10-21' } });
  check('v58.71 a screener run whose market session moves backwards is held, an advancing or new market is not',
    back.join('|') === 'US 2026-10-21->2026-10-20' && sessionRegressions({ US: '2026-10-21' }, { US: { sessionDate: '2026-10-22' }, KR: { sessionDate: '2026-10-22' } }).length === 0 && sessionRegressions(null, { US: { sessionDate: '2026-10-20' } }).length === 0,
    JSON.stringify(back));
}

{
  // The previous-digest merge runs at load time; a TDZ throw inside it was caught as "non-fatal" and the next
  // refresh published only the ~100 posts fetched since the cursor. Offline run (fetch rejected) on a copy of the
  // committed digest: the merge must read it without that warning.
  const { mkdtempSync, copyFileSync, rmSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const dir = mkdtempSync(join(tmpdir(), 'aio-tg-merge-'));
  try {
    copyFileSync(join(root, 'public-data/telegram-digest.json'), join(dir, 'telegram-digest.json'));
    const run = spawnSync(process.execPath, ['--import', 'data:text/javascript,globalThis.fetch=async()=>{throw new Error("offline")}', join(root, 'scripts/fetch-telegram-digest.mjs'), '--days=14', `--out=${join(dir, 'telegram-digest.json')}`], { cwd: root, encoding: 'utf8', timeout: 120000 });
    const merged = /previous digest read failed/.exec(run.stderr || '');
    check('P2047 Telegram producer carries the previous digest forward (no load-time merge failure)', !merged && !run.error, (run.stderr || String(run.error || '')).split('\n').find((line) => /previous digest|Error/.test(line)) || '');
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

// Coverage pass: a Telegram post reaches a stock memo when it names the ticker or the company. The English name
// was a substring, so "Arm" matched "alarm" and "Meta" "metal"; it is a whole word now, Korean names stay substrings.
{
  const tgNamesFnText = extractFunctionSource(read('js/aio-data.js'), '_aioTelegramTextNames');
  const names = tgNamesFnText ? new Function(`${tgNamesFnText}\nreturn _aioTelegramTextNames;`)() : null;
  const cases = [['Fire alarm stocks rally', 'ARM', 'ARM Holdings', false], ['Arm jumps on royalty deal', 'ARM', 'ARM Holdings', true],
    ['Base metal prices climb', 'META', 'Meta Platforms', false], ["Meta Platforms' capex grows", 'META', 'Meta Platforms', true],
    ['SK하이닉스가 HBM 증설', '000660.KS', 'SK하이닉스', true], ['NVDA beats', 'NVDA', 'NVIDIA Corp', true]];
  const wrong = names ? cases.filter(([text, sym, name, expected]) => names(text, sym, name) !== expected).map(([text]) => text) : ['function missing'];
  check('v59.42 Telegram memo company names match whole words (no "Arm" in "alarm")', wrong.length === 0, wrong.join(' | '));
}
// P2128's Telegram feed-card check left with the dev-only post-text renderer (v60.74); no screen renders post text.

// The degradation gate runs before the refresh commit on a depth-1 checkout, so it compares the working tree
// with HEAD (the last published data.json); after the commit it falls back to HEAD^, and with no parent it passes.
{
  const { mkdtempSync, rmSync, writeFileSync, mkdirSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const dir = mkdtempSync(join(tmpdir(), 'aio-degrade-'));
  const git = (...args) => spawnSync('git', ['-c', 'user.name=aio-test', '-c', 'user.email=aio-test@example.invalid', '-c', 'core.autocrlf=false', ...args], { cwd: dir, encoding: 'utf8' });
  const writeData = (meta) => writeFileSync(join(dir, 'public-data/data.json'), JSON.stringify({ meta }));
  const gate = () => spawnSync(process.execPath, [join(root, 'scripts/ci-refresh-artifact-integrity-check.mjs')], { cwd: dir, encoding: 'utf8' });
  try {
    git('init', '-q');
    mkdirSync(join(dir, 'public-data'));
    const committed = { fredHasKey: true, fredFetchOk: true, symbolsOk: 90 };
    writeData(committed);
    git('add', '-A');
    const commit = git('commit', '-q', '-m', 'seed');
    check('v59.94 degradation gate test repo commits its seed data.json', commit.status === 0, commit.stderr);
    writeData({ fredFetchOk: true, symbolsOk: 40 });
    let run = gate();
    check('v59.94 degradation gate refuses quote coverage 90 -> 40 against HEAD before commit', run.status === 1 && /quote coverage regressed 90 -> 40/.test(run.stderr), `${run.status} ${run.stdout}${run.stderr}`);
    writeData({ fredFetchOk: false, symbolsOk: 90 });
    run = gate();
    check('v59.94 degradation gate refuses a FRED regression against HEAD before commit', run.status === 1, `${run.status} ${run.stdout}${run.stderr}`);
    writeData({ fredFetchOk: false, fredHasKey: false, fredLkgUsed: true, fredLkgSource: 'x', symbolsOk: 90 });
    run = gate();
    check('v59.94 degradation gate passes an explicit FRED LKG boundary', run.status === 0, `${run.status} ${run.stdout}${run.stderr}`);
    // With the key present, one failed series makes fredFetchOk false and the producer labels the cycle as LKG.
    // That labelled partial cycle publishes; a total loss, an unlabelled regression or a label without a source does not.
    const fredNames = Array.from({ length: 23 }, (_, k) => `series${k}`);
    const lkgLabel = { fredHasKey: true, fredFetchOk: false, fredLkgUsed: true, fredLkgSource: 'previous-public-data-macro', fredExpectedSeriesCount: 23, symbolsOk: 90 };
    writeData({ ...lkgLabel, fredFailedSeries: ['cpi'], fredSuccessfulSeries: fredNames.slice(1) });
    run = gate();
    check('v59.97 degradation gate passes a key-present partial FRED cycle labelled as LKG and prints the failed/expected counts', run.status === 0 && /"failed":1/.test(run.stdout) && /"expected":23/.test(run.stdout), `${run.status} ${run.stdout}${run.stderr}`);
    writeData({ ...lkgLabel, fredFailedSeries: fredNames, fredSuccessfulSeries: [] });
    run = gate();
    check('v59.97 degradation gate refuses a key-present total FRED loss even when labelled as LKG', run.status === 1, `${run.status} ${run.stdout}${run.stderr}`);
    writeData({ fredHasKey: true, fredFetchOk: false, fredLkgUsed: false, fredFailedSeries: ['cpi'], fredSuccessfulSeries: fredNames.slice(1), symbolsOk: 90 });
    run = gate();
    check('v59.97 degradation gate refuses a key-present FRED regression without an LKG label', run.status === 1, `${run.status} ${run.stdout}${run.stderr}`);
    writeData({ ...lkgLabel, fredLkgSource: null, fredFailedSeries: ['cpi'], fredSuccessfulSeries: fredNames.slice(1) });
    run = gate();
    check('v59.97 degradation gate refuses an LKG label that names no source', run.status === 1, `${run.status} ${run.stdout}${run.stderr}`);
    writeData({ fredFetchOk: true, symbolsOk: 95 });
    run = gate();
    check('v59.94 degradation gate passes a healthy refresh with baseline HEAD', run.status === 0 && /"baseline":"HEAD"/.test(run.stdout), `${run.status} ${run.stdout}${run.stderr}`);
    writeData(committed);
    run = gate();
    check('v59.94 degradation gate passes with baseline none when the tree equals the only commit', run.status === 0 && /"baseline":"none"/.test(run.stdout), `${run.status} ${run.stdout}${run.stderr}`);
    // v60.19 (Codex audit fred-repro-v6016): the same rules hold after a partial previous cycle, not only a healthy one.
    writeData({ ...lkgLabel, fredFailedSeries: ['cpi'], fredSuccessfulSeries: fredNames.slice(1) });
    git('add', '-A');
    git('commit', '-q', '-m', 'partial');
    writeData({ ...lkgLabel, fredFailedSeries: fredNames, fredSuccessfulSeries: [] });
    run = gate();
    check('v60.19 degradation gate refuses a key-present total FRED loss after a partial cycle', run.status === 1 && /every FRED series failed/.test(run.stderr), `${run.status} ${run.stdout}${run.stderr}`);
    writeData({ ...lkgLabel, fredLkgSource: null, fredFailedSeries: ['cpi'], fredSuccessfulSeries: fredNames.slice(1) });
    run = gate();
    check('v60.19 degradation gate refuses an LKG carry without a source after a partial cycle', run.status === 1 && /without naming their source/.test(run.stderr), `${run.status} ${run.stdout}${run.stderr}`);
    const carried = (macro) => writeFileSync(join(dir, 'public-data/data.json'), JSON.stringify({ meta: { ...lkgLabel, fredFailedSeries: ['cpi'], fredSuccessfulSeries: fredNames.slice(1) }, macro }));
    carried({ cpi: 3.1, _source_cpi: 'last-known-good', _freshness_cpi: 'stale-reference' });
    run = gate();
    check('v60.19 degradation gate refuses a carried macro value without its observation date and origin', run.status === 1 && /carried macro values without/.test(run.stderr), `${run.status} ${run.stdout}${run.stderr}`);
    carried({ cpi: 3.1, _source_cpi: 'last-known-good', _freshness_cpi: 'stale-reference', _asOf_cpi: '2026-09-01', _originSource_cpi: 'fred-official-primary' });
    run = gate();
    check('v60.19 degradation gate passes a partial cycle whose carried value keeps its date and origin', run.status === 0, `${run.status} ${run.stdout}${run.stderr}`);
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

// v60.26 (producer accuracy, XOM ex-dividend 2026-11-16 $1.07): a run ~100 minutes after the close read the dividend in
// events.dividends while the provider's adjusted closes before the ex-date were still raw, so ret1d read -2.18 (total
// return -1.56) and every horizon and RSI carried the dividend as a price drop. The 08:37Z run had it applied. Both
// shapes must give the same adjusted series and returns; raw-close fields stay on raw closes.
{
  const pf = await import('../src/domain/screener/price-factors.js');
  const exTs = 1794839400; // 2026-11-16T14:30Z, the bar and the dividend event share it
  const n = 40;
  const ts = Array.from({ length: n }, (_, i) => exTs - (n - 1 - i) * 86400);
  const closes = Array.from({ length: n }, (_, i) => Number((150 + i * 0.5).toFixed(2)));
  closes[n - 2] = 170.59; closes[n - 1] = 166.87;
  const older = { j: 10, amount: 0.99 };
  const fLatest = 1 - 1.07 / closes[n - 2];
  const fOlder = 1 - older.amount / closes[older.j - 1];
  const adj = (latestApplied) => closes.map((c, i) => Number((c * (i < n - 1 && latestApplied ? fLatest : 1) * (i < older.j ? fOlder : 1)).toFixed(2)));
  const chart = (adjclose) => ({ meta: { symbol: 'XOM', currency: 'USD', exchangeTimezoneName: 'America/New_York' }, timestamp: ts,
    indicators: { quote: [{ close: closes, high: closes.map((c) => c + 1), low: closes.map((c) => c - 1), volume: closes.map(() => 1e7) }], adjclose: [{ adjclose }] },
    events: { dividends: { [ts[older.j]]: { amount: older.amount, date: ts[older.j] }, [exTs]: { amount: 1.07, date: exTs } } } });
  const nowMs = Date.parse('2026-11-17T08:37:00Z');
  const build = (adjclose) => {
    const fetched = pf.dailyRowsFromYahooChart(chart(adjclose), { fetchedAt: '2026-11-16T22:40:00Z' });
    const history = pf.priceHistoryFromRows('XOM', fetched, { providerMeta: fetched.meta, nullCloseDates: fetched.nullCloseDates, market: 'us', nowMs });
    return { fetched, history, row: pf.priceFactorRow(history, { computedAt: '2026-11-16T22:40:00Z' }) };
  };
  const stale = build(adj(false));
  const applied = build(adj(true));
  const maxGap = Math.max(...stale.history.adjCloses.map((v, i) => Math.abs(v - applied.history.adjCloses[i])));
  check('v60.26 a dividend listed on the latest session but not yet in the adjusted closes is applied once; ret1d is the total return (-1.56, not -2.18)',
    stale.fetched.dividends?.length === 2 && stale.fetched.dividends[1].date === '2026-11-16' && stale.fetched.dividends[1].amount === 1.07
      && stale.row?.ret1d === -1.56 && applied.row?.ret1d === -1.56 && maxGap < 0.011
      && stale.row.ret1m === applied.row.ret1m && stale.row.rsi === applied.row.rsi
      && JSON.stringify(stale.history.dividendAdjustmentFilled) === '["2026-11-16"]',
    JSON.stringify({ dividends: stale.fetched.dividends, ret1d: [stale.row?.ret1d, applied.row?.ret1d], rsi: [stale.row?.rsi, applied.row?.rsi], maxGap, filled: stale.history.dividendAdjustmentFilled }));
  check('v60.26 an adjusted series the provider has already adjusted is left as is (no double adjustment, older dividends included)',
    applied.history.dividendAdjustmentFilled === undefined && applied.history.adjCloses.every((v, i) => v === adj(true)[i])
      && typeof pf.completeDividendAdjustment === 'function' && pf.completeDividendAdjustment(applied.history.dates, applied.history.closes, applied.history.adjCloses, applied.fetched.dividends).filled.length === 0,
    JSON.stringify({ filled: applied.history.dividendAdjustmentFilled }));
  check('v60.26 the dividend fill touches adjusted closes only; raw-close levels (averages, 52-week range, ADR, VCP inputs) are unchanged',
    JSON.stringify(stale.history.closes) === JSON.stringify(closes) && stale.row.pctSma5 === applied.row.pctSma5 && stale.row.pctSma20 === applied.row.pctSma20
      && stale.row.adrPct === applied.row.adrPct && stale.row.ema21 === applied.row.ema21,
    JSON.stringify({ pctSma5: [stale.row?.pctSma5, applied.row?.pctSma5], adr: [stale.row?.adrPct, applied.row?.adrPct] }));
  // The KR close reconciliation rebuilds the rows, so the producer reads the chart's dividends first and passes them on.
  const producerText = readFileSync(new URL('./producer/screener.mjs', import.meta.url), 'utf8');
  check('v60.26 the producer passes the chart dividends to priceHistoryFromRows across the KR close reconciliation',
    /const dividends = Array\.isArray\(fetched\?\.dividends\)/.test(producerText) && /priceHistoryFromRows\(sym, fetched, \{[^}]*dividends \}\)/.test(producerText));
  // The fill has nothing to read unless the daily-history request asks the provider for dividend events.
  check('v60.26 the daily history request names dividend events beside splits, so the chart carries the dividends the fill reads',
    /events=split,div'/.test(readFileSync(new URL('./producer/quotes.mjs', import.meta.url), 'utf8')));
  // Gap 3: the newest session's US volume is the provider's provisional figure; both artifacts state that basis.
  const basis = pf.LATEST_SESSION_VOLUME_BASIS;
  const extendedText = readFileSync(new URL('./producer/screener-extended.mjs', import.meta.url), 'utf8');
  check('v60.26 core and extended screener artifacts publish volumeBasis: the latest session volume is provider-provisional at factorComputedAt',
    basis?.latestSession === 'provider-provisional-at-factorComputedAt' && basis.markets?.includes('US') && ['lastVolume', 'rvol20', 'dollarVolume'].every((field) => basis.fields?.includes(field))
      && producerText.includes('volumeBasis: LATEST_SESSION_VOLUME_BASIS') && extendedText.includes('volumeBasis: LATEST_SESSION_VOLUME_BASIS'),
    JSON.stringify(basis || null));
}

// v60.28 (screener basis + dividends): a row's P/E was the latest four quarters while its margin and revenue growth were
// the fiscal year (AVGO 23.9% FY growth beside +48.7% over four quarters; 29 rows with a positive P/E beside a negative
// margin). The producer now derives both from the issuer's quarter series (the 재무 공시 function) and names the basis;
// rows publish the trailing-year cash dividend. Synthetic ledger records and charts; every check fails on v60.27 code.
{
  const { secQuartersOf, mergeSecIntoFactorRows } = await import('./producer/screener.mjs');
  const { secFundamentalRowFields } = await import('../src/domain/fundamental/sec-row-fields.js');
  const { buildThemePeers } = await import('../src/domain/fundamental/analysis-read.js');
  const { rowFactContractErrors } = await import('../src/domain/screener/row-facts-contract.js');
  const pf = await import('../src/domain/screener/price-factors.js');
  const ends = ['2024-09-30', '2024-12-31', '2025-03-31', '2025-06-30', '2025-09-30', '2025-12-31', '2026-03-31', '2026-06-30'];
  const startOf = (end) => new Date(Date.parse(end) - 90 * 86400000).toISOString().slice(0, 10);
  const obs = (field, end, value, concept, fiscalPeriod, start = startOf(end)) => ({ field, value, periodStart: start, periodEnd: end, filedAt: end, acceptedAt: `${end}T21:00:00.000Z`, form: fiscalPeriod === 'FY' ? '10-K' : '10-Q', fiscalPeriod, concept });
  // Year one: revenue 100 and a loss of 5 per quarter; year two: revenue 150 and income 15 (TTM margin 10%, growth +50%).
  const quarterly = (q, i) => i < 4 ? q(100, -5) : q(150, 15);
  const observations = {
    revenueQ: ends.map((end, i) => quarterly((r) => obs('revenueQ', end, r * 1e6, 'Revenues', 'Q'), i)),
    netIncomeQ: ends.map((end, i) => quarterly((_, n) => obs('netIncomeQ', end, n * 1e6, 'NetIncomeLoss', 'Q'), i)),
    revenue: [obs('revenue', '2025-06-30', 400e6, 'Revenues', 'FY', '2024-07-01')],
    netIncome: [obs('netIncome', '2025-06-30', -20e6, 'NetIncomeLoss', 'FY', '2024-07-01')]
  };
  const record = { symbol: 'TTMX', observedAt: '2025-06-30', periodType: 'FY', fetchedAt: '2026-08-20T00:00:00Z', filedAt: '2025-08-15', revenue: 400e6, netIncome: -20e6, margin: -5, revGrowth: 10, roe: 12, pit: { observations } };
  const quarters = secQuartersOf(record);
  const rec = secFundamentalRowFields(record, { quarters, nowMs: Date.parse('2026-09-01T00:00:00Z') });
  check('v60.28 the producer reads the issuer quarters (8 from the PIT observations) and prices margin and revenue growth on the latest four quarters with their basis',
    quarters.length === 8 && rec?.margin === 10 && rec.marginBasis === 'ttm' && rec.marginThrough === '2026-06-30'
      && rec.revGrowth === 50 && rec.revGrowthBasis === 'ttm' && rec.revGrowthThrough === '2026-06-30' && rec.roe === 12 && rec.fundamentalPeriod === 'FY',
    JSON.stringify({ quarters: quarters.length, rec: rec && { margin: rec.margin, marginBasis: rec.marginBasis, revGrowth: rec.revGrowth, revGrowthBasis: rec.revGrowthBasis } }));
  const compact = secFundamentalRowFields({ ...record, pit: { observationsDropped: 'extended-ledger-compact' } }, { quarters: secQuartersOf({ pit: {} }), nowMs: Date.parse('2026-09-01T00:00:00Z') });
  const subtotal = secFundamentalRowFields({ ...record, marginHeld: { value: 140, reason: 'margin-above-100pct-revenue-subtotal' }, margin: undefined, revGrowth: undefined }, { quarters, nowMs: Date.parse('2026-09-01T00:00:00Z') });
  const lagging = secFundamentalRowFields({ ...record, observedAt: '2026-09-30', fetchedAt: '2026-11-20T00:00:00Z' }, { quarters, nowMs: Date.parse('2026-11-25T00:00:00Z') });
  check('v60.28 without quarters (compact extended ledger), with a withheld revenue subtotal, or with quarters ending before the fiscal year, the row keeps the FY path and says fy',
    compact?.margin === -5 && compact.marginBasis === 'fy' && compact.marginThrough === '2025-06-30' && compact.revGrowthBasis === 'fy'
      && subtotal?.margin === undefined && subtotal?.marginBasis === undefined && subtotal?.revGrowth === undefined
      && lagging?.marginBasis === 'fy' && lagging.margin === -5,
    JSON.stringify({ compact: compact && [compact.margin, compact.marginBasis], subtotal: subtotal && [subtotal.margin, subtotal.marginBasis], lagging: lagging && [lagging.margin, lagging.marginBasis] }));
  // The compact extended ledger keeps the quarter string (compactSecRecord quarterHistory), so an extended row reads the
  // same four quarters as a core row instead of falling back to its fiscal year.
  {
    const { compactSecRecord } = await import('./fetch-sec-fundamentals.mjs');
    const kept = compactSecRecord(record);
    const extendedRow = secFundamentalRowFields(kept, { quarters: secQuartersOf(kept), nowMs: Date.parse('2026-09-01T00:00:00Z') });
    check('v60.30 a compact extended-ledger record keeps the eight-quarter string and its row takes the core row\'s four-quarter basis',
      !kept.pit?.observations && typeof kept.quarterHistory === 'string' && JSON.stringify(secQuartersOf(kept)) === JSON.stringify(quarters)
        && extendedRow?.marginBasis === 'ttm' && extendedRow.margin === rec.margin && extendedRow.revGrowth === rec.revGrowth && extendedRow.revGrowthThrough === rec.revGrowthThrough,
      JSON.stringify({ quarterHistory: kept.quarterHistory, row: extendedRow && [extendedRow.margin, extendedRow.marginBasis, extendedRow.revGrowth] }));
  }
  const merged = mergeSecIntoFactorRows({ TTMX: { ret1m: 1 } }, { TTMX: rec });
  check('v60.28 the SEC merge carries each figure\'s basis and end date with it, and the validator accepts the row', merged.TTMX.marginBasis === 'ttm' && merged.TTMX.revGrowthThrough === '2026-06-30'
    && rowFactContractErrors({ ...merged.TTMX, fundamentalPeriodEnd: '2025-06-30' }).length === 0
    && rowFactContractErrors({ margin: 3, marginBasis: 'quarterly', marginThrough: '2026-06-30' }).length === 1
    && rowFactContractErrors({ margin: 3, marginBasis: 'ttm', marginThrough: '2025-03-31', fundamentalPeriodEnd: '2025-06-30' }).length === 1
    && rowFactContractErrors({ margin: 3, roe: 1, pe: 20 }).length === 0, JSON.stringify(merged.TTMX));
  // Peer comparison: four-quarter figures only when this company and at least 70% of the group have them, never mixed.
  const theme = [{ id: 'fix', nameKr: '테마', leaders: ['AAA', 'BBB', 'CCC', 'DDD', 'EEE'] }];
  const seriesFor = (s) => [{ periodEnd: '2024-06-30', revenue: 350e6, netIncome: 1e6, equity: 90e6, shares: 1e7 }, { periodEnd: '2025-06-30', revenue: 400e6, netIncome: -20e6, equity: 100e6, operatingCashFlow: 10e6, capex: 2e6, shares: 1e7 }];
  const peersWith = (withQuarters) => buildThemePeers({ symbol: 'AAA', themes: theme, rows: [], seriesFor, quartersFor: (s) => (withQuarters.includes(s) ? quarters : null) });
  const most = peersWith(['AAA', 'BBB', 'CCC', 'DDD']);
  const few = peersWith(['AAA', 'BBB']);
  check('v60.28 the ticker peer comparison ranks growth and margin on four quarters when 70%+ of the group has them (the rest left out), else on fiscal years for everyone',
    most?.basis?.growth?.basis === 'ttm' && most.rows[0].growth === 50 && most.rows[0].margin === 10 && most.rows.find((row) => row.sym === 'EEE')?.growth === null
      && JSON.stringify(most.basis.growth.leftOut) === '["EEE"]'
      && few?.basis?.growth?.basis === 'fy' && few.basis.growth.withTtm === 2 && Math.abs(few.rows[0].growth - (400 / 350 - 1) * 100) < 1e-9 && few.rows[0].margin === -5 && few.rows.every((row) => !('_ttm' in row)),
    JSON.stringify({ most: most?.basis, few: few?.basis, rows: most?.rows?.map((row) => [row.sym, row.growth, row.margin]) }));
  // Dividends: four 1.00 payments a year on a 100 close; zero only when events were requested over a full year.
  const day = 86400;
  const lastTs = Date.parse('2026-11-16T14:30:00Z') / 1000;
  const n = 400; // calendar-day bars, so the history reaches back past the 365-day window
  const ts = Array.from({ length: n }, (_, i) => lastTs - (n - 1 - i) * day);
  const closes = Array.from({ length: n }, () => 100);
  const payDays = [n - 20, n - 110, n - 200, n - 380]; // the oldest ex-date is 379 days back, outside the window
  const chart = (dividends, length = n) => ({ meta: { symbol: 'DIVX', currency: 'USD', exchangeTimezoneName: 'America/New_York' }, timestamp: ts.slice(-length),
    indicators: { quote: [{ close: closes.slice(-length), high: closes.slice(-length), low: closes.slice(-length), volume: closes.slice(-length).map(() => 1e6) }], adjclose: [{ adjclose: closes.slice(-length) }] },
    ...(dividends ? { events: { dividends: Object.fromEntries(payDays.map((i) => [ts[i], { amount: 1, date: ts[i] }])) } } : {}) });
  const rowOf = (res, dividendEvents) => {
    const fetched = pf.dailyRowsFromYahooChart(res, { fetchedAt: '2026-11-17T00:00:00Z', dividendEvents });
    return pf.priceFactorRow(pf.priceHistoryFromRows('DIVX', fetched, { providerMeta: fetched.meta, nullCloseDates: fetched.nullCloseDates, market: 'us', nowMs: Date.parse('2026-11-17T08:00:00Z') }), { computedAt: '2026-11-17T08:00:00Z' });
  };
  const paid = rowOf(chart(true), true);
  const none = rowOf(chart(false), true);
  const unasked = rowOf(chart(false), false);
  const short = rowOf(chart(false, 200), true);
  const lastPay = new Date(ts[payDays[0]] * 1000).toISOString().slice(0, 10);
  check('v60.28 a row publishes the trailing-year cash dividend per share, its yield on the latest completed close, the last ex-date and the count (ex-dates 365 days back)',
    paid?.dividendTtm === 3 && paid.dividendYieldPct === 3 && paid.dividendCount12m === 3 && paid.dividendLastExDate === lastPay && paid.dividendBasis === 'yahoo-chart-events-ex-date'
      && !pf.DIVIDEND_FACT_FIELDS.some((field) => /price|close/i.test(field)) && rowFactContractErrors(paid).length === 0,
    JSON.stringify(paid && pf.DIVIDEND_FACT_FIELDS.map((field) => paid[field])));
  check('v60.28 no dividend in the year is 0 only when the request asked for dividend events over a full year; otherwise the fields are absent',
    none?.dividendTtm === 0 && none.dividendYieldPct === 0 && none.dividendCount12m === 0 && none.dividendLastExDate === undefined
      && pf.DIVIDEND_FACT_FIELDS.every((field) => unasked?.[field] === undefined && short?.[field] === undefined),
    JSON.stringify({ none: none && pf.DIVIDEND_FACT_FIELDS.map((field) => none[field]), unasked: unasked?.dividendTtm, short: short?.dividendTtm }));
  check('v60.28 the validator refuses a dividend yield above 40% or facts that disagree, and the fields are conditional row fields',
    rowFactContractErrors({ ...paid, dividendYieldPct: 41 }).length === 1 && rowFactContractErrors({ ...paid, dividendTtm: 0 }).length >= 1 && rowFactContractErrors({ ...none, dividendLastExDate: '2026-01-01' }).length === 1
      && pf.DIVIDEND_FACT_FIELDS.every((field) => pf.CONDITIONAL_FACTOR_FIELDS.includes(field)));
  // ABR's trailing yield (55-62%) passed the producer and failed the validator, so the whole extended shard
  // (3,885 rows) went unpublished from 2026-11-18. The producer now withholds that row's dividend facts.
  const collapsed = rowOf({ ...chart(true), indicators: { quote: [{ close: closes.map((_, i) => (i === n - 1 ? 5 : 100)), high: closes, low: closes, volume: closes.map(() => 1e6) }], adjclose: [{ adjclose: closes }] } }, true);
  const atLimit = pf.dividendFacts({ dates: ['2025-11-01', '2026-11-16'], closes: [10, 10], dividends: [{ date: '2026-06-01', amount: 4 }], dividendEventsRequested: true });
  check('v60.43 a trailing yield above the limit publishes no dividend facts and the row still passes the contract; a yield at the limit is published',
    collapsed && typeof collapsed.ret1m === 'number' && pf.DIVIDEND_FACT_FIELDS.every((field) => collapsed[field] === undefined) && rowFactContractErrors(collapsed).length === 0
      && atLimit.dividendYieldPct === pf.DIVIDEND_YIELD_MAX_PCT && pf.DIVIDEND_YIELD_MAX_PCT === 40,
    JSON.stringify({ collapsed: collapsed && pf.DIVIDEND_FACT_FIELDS.map((field) => collapsed[field]), atLimit }));
  const screenerText = readFileSync(new URL('./producer/screener.mjs', import.meta.url), 'utf8');
  check('v60.28 the daily history marks its dividend request and the producer keeps that mark across the KR close rebuild',
    /dividendEvents: true/.test(readFileSync(new URL('./producer/quotes.mjs', import.meta.url), 'utf8'))
      && /const dividendEventsRequested = fetched\?\.dividendEventsRequested === true/.test(screenerText) && /priceHistoryFromRows\(sym, fetched, \{[^}]*dividendEventsRequested[^}]*\}\)/.test(screenerText));
}

report();
console.log('Data pipeline contract check OK: Actions -> public-data -> runtime audit -> chat/memo consumers are structurally wired.');
}, 'code'],
['published-screener', async () => {
const producedScreeners = expandScreenerArtifact(JSON.parse(read('public-data/screener.json')));
const producedRows = Object.values(producedScreeners.data || {}).filter((row) => row && row.factorBarStart);
if (producedRows.length) {
  check('P1170 D04 produced rows carry a session date and an explicit bar-start basis',
    producedRows.every((row) => row.factorSessionDate && row.factorTimeBasis === barStartBasis && row.factorComputedAt),
    `${producedRows.length} rows`);
  check('P1170 D04 produced rows publish both the bar start and its session date',
    producedRows.every((row) => row.factorBarStart && row.factorSessionDate));
} else {
  console.log('[data-pipeline] factor rows do not carry the session contract yet; the next fetch-data run writes it.');
}
report();
console.log(`Data pipeline published screener OK: ${producedRows.length} factor rows carry the session contract.`);
}, 'data'],
]);

import { readHistoryRows } from '../src/domain/market/indices/history-rows.js';
