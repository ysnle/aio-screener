#!/usr/bin/env node
// Producer dry run (pipeline redesign, 2026-10-19). The data producer's run order (scripts/fetch-data.mjs main) had no
// executable test: the gates import its pure helpers and read its source text, so a renamed variable or a missing
// import inside main() surfaced only in the scheduled refresh. This gate runs main() end to end in a scratch copy of
// the repository with the network stubbed (scripts/lib/producer-dry-run-fetch.mjs): Yahoo answers synthetic charts,
// every other provider fails. It asserts the run completes, takes each plane's failure path without aborting, and
// writes a data.json that keeps the published contract. No credentials are passed and the working tree is untouched.
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, symlinkSync, mkdirSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const failures = [];
const check = (label, ok, detail = '') => { if (!ok) failures.push(`${label}${detail ? ` :: ${detail}` : ''}`); };

const scratch = mkdtempSync(path.join(tmpdir(), 'aio-producer-dry-run-'));
try {
  for (const dir of ['scripts', 'src', 'architecture', 'content/calendar']) cpSync(path.join(root, dir), path.join(scratch, dir), { recursive: true });
  for (const file of ['package.json', 'public-config.json', 'version.json']) {
    try { cpSync(path.join(root, file), path.join(scratch, file)); } catch { /* optional */ }
  }
  try { symlinkSync(path.join(root, 'node_modules'), path.join(scratch, 'node_modules'), 'dir'); } catch { /* not needed by the producer */ }
  // Top-level artifacts are copied (the run rewrites them); the large knowledge trees are linked read-only.
  mkdirSync(path.join(scratch, 'public-data'));
  for (const entry of readdirSync(path.join(root, 'public-data'))) {
    const from = path.join(root, 'public-data', entry);
    // Windows needs admin rights for a 'dir' symlink; a junction links a local directory without them.
    if (statSync(from).isDirectory()) symlinkSync(from, path.join(scratch, 'public-data', entry), process.platform === 'win32' ? 'junction' : 'dir');
    else cpSync(from, path.join(scratch, 'public-data', entry));
  }
  const before = JSON.parse(readFileSync(path.join(scratch, 'public-data/data.json'), 'utf8'));
  // v58.54 (P1950): the producer runs on a clock pinned just after the copied bundle was generated, inside its KST 08:00
  // news cycle, so the gate means the same thing at any wall time (it failed between 23:00Z and the next refresh).
  const cycleEnd = Date.parse(before.meta?.newsCycleEnd || '');
  const nextRefresh = Date.parse(before.meta?.newsNextRefresh || '');
  const pinned = Number.isFinite(cycleEnd) && Number.isFinite(nextRefresh)
    ? Math.min(Math.max(Date.parse(before.meta?.generatedAt || '') + 60000 || cycleEnd, cycleEnd), nextRefresh - 120000)
    : Date.now();
  const clockOffset = pinned - Date.now();
  const producerNow = () => Date.now() + clockOffset;
  const pinnedClock = () => ({ AIO_DRY_RUN_NOW: new Date(producerNow()).toISOString() });
  // The shared AI Worker is configured with an unreachable host (the stub answers 404), so every AI step runs its
  // request, failure and fallback path and the run's AI usage receipt has something to count.
  const env = { PATH: process.env.PATH, HOME: process.env.HOME, TZ: 'UTC', NODE_ENV: 'test', GITHUB_RUN_ID: 'dry-run',
    AI_PROXY_URL: 'https://ai-proxy.dry-run.invalid/', AIO_AUTOMATION_TOKEN: 'dry-run-automation-token-'.padEnd(40, 'x') };
  const started = producerNow();
  const run = spawnSync(process.execPath, ['--import', './scripts/lib/producer-dry-run-fetch.mjs', 'scripts/fetch-data.mjs'], {
    cwd: scratch, env: { ...env, ...pinnedClock() }, encoding: 'utf8', timeout: 240000, maxBuffer: 64 * 1024 * 1024
  });
  const log = `${run.stdout || ''}\n${run.stderr || ''}`;
  check('P1262 the producer run completes', run.status === 0, `exit=${run.status} signal=${run.signal || ''} :: ${log.slice(-1600)}`);
  check('P1262 the producer run reports completion', /\[fetch-data\] 완료:/.test(log), log.slice(-600));
  check('P1262 no plane aborted the run with a programming error', !/(ReferenceError|TypeError|SyntaxError)\b/.test(log), (log.match(/.*(ReferenceError|TypeError|SyntaxError).*/) || [''])[0]);
  if (run.status === 0) {
    const data = JSON.parse(readFileSync(path.join(scratch, 'public-data/data.json'), 'utf8'));
    const meta = data.meta || {};
    check('P1256 data.json was rewritten by this run', Date.parse(meta.generatedAt) >= started - 1000, meta.generatedAt);
    check('P715/P719 the published quote contract holds', Array.isArray(data.quotes) && data.quotes.length === 0 && meta.quotesPublished === false);
    // The synthetic charts are not market-shaped, so a few quotes may fail the sanity band; the watchdog floor is 70.
    check('P1256 every quote plane symbol is accounted for', Number(meta.symbolsOk) >= 70 && Number(meta.symbolsOk) + Number(meta.symbolsFail) === meta.domainReceipts?.['market-quotes']?.counts?.eligible, `${meta.symbolsOk}/${meta.symbolsFail}`);
    for (const key of ['macro', 'fearGreed', 'marketSurveys', 'news', 'newsIntraday', 'providerCrossChecks', 'policyRates', 'rotationHistory']) check(`P1256 data.json keeps ${key}`, key in data);
    const receipts = meta.domainReceipts || {};
    for (const domain of ['market-quotes', 'news', 'macro-fred', 'macro-bls', 'macro-bea', 'treasury-curve', 'surveys-aaii']) check(`P1256 domain receipt ${domain} is published`, !!receipts[domain]);
    check('P1950 the pinned producer clock stays inside the stored news cycle', !Number.isFinite(cycleEnd) || data.meta?.newsCycleEnd === before.meta.newsCycleEnd, `${data.meta?.newsCycleEnd} vs ${before.meta?.newsCycleEnd} (pinned ${new Date(pinned).toISOString()})`);
    // Reselection can promote an already published alternate outlet to the representative for its event.
    const beforeLinks = new Set((before.news || []).flatMap((row) => [row.link, ...(Array.isArray(row.also) ? row.also.map((outlet) => outlet.link) : [])]));
    check('P1256 a failed news plane keeps the previous bundle', Array.isArray(data.news) && (data.news.length > 0 || !before.news?.length) && data.news.every((row) => beforeLinks.has(row.link)), `${data.news?.length} vs ${before.news?.length}`);
    // Once the cycle has rolled over, the previous cycle's articles are not carried into the new cycle's bundle
    // (the receipt keeps their last date; meta would otherwise label them as the current cycle).
    const { carriedNewsCandidates, getKst0800NewsCycle } = await import(pathToFileURL(path.join(scratch, 'scripts/lib/news-selection.mjs')).href);
    if (Number.isFinite(nextRefresh) && Array.isArray(before.news)) {
      const keptLinks = new Set(carriedNewsCandidates(before.news, getKst0800NewsCycle(pinned)).map((row) => row.link));
      const missing = before.news.filter((row) => !keptLinks.has(row.link));
      const unknown = [...keptLinks].filter((link) => !beforeLinks.has(link));
      const expired = carriedNewsCandidates(before.news, getKst0800NewsCycle(nextRefresh + 60000)).length;
      check('P1950 previous representative articles are candidates inside their cycle and dropped after it', missing.length === 0 && unknown.length === 0 && expired === 0,
        `missing representatives ${missing.length}, unknown links ${unknown.length}, expired ${expired}`);
    }
    const sampleCycle = getKst0800NewsCycle(Date.parse('2026-01-07T02:00:00Z'));
    const publishedAt = new Date(sampleCycle.endMs - 60000).toISOString();
    const primary = { title: 'Policy announcement', source: 'Primary', link: 'https://primary.example/article', pubDate: publishedAt, newsCycleEnd: sampleCycle.end };
    const alternate = { title: 'Coverage of the announcement', source: 'Alternate', link: 'https://alternate.example/article', publishedAt };
    const sample = [{ ...primary, also: [alternate] }];
    const sampleLinks = carriedNewsCandidates(sample, sampleCycle).map((row) => row.link);
    const rolledCycle = getKst0800NewsCycle(sampleCycle.endMs + 86400000);
    check('P1950 both outlets of one event carry as distinct articles until their cycle ends',
      sampleLinks.length === 2 && sampleLinks.includes(primary.link) && sampleLinks.includes(alternate.link) && carriedNewsCandidates(sample, rolledCycle).length === 0);
    // The Cboe put/call block is retired — a dry run publishes no putCall, no meta.putCall* and no
    // options-put-call receipt even when the previous data.json still carries them.
    check('v59.70 data.json publishes no Cboe put/call', !('putCall' in data) && !('putCallOk' in meta) && !('putCallAsOf' in meta) && !receipts['options-put-call'], JSON.stringify({ putCall: 'putCall' in data, meta: Object.keys(meta).filter((key) => /putCall/.test(key)) }));
    check('P565 the FRED plane reports its missing key instead of a fresh cycle', meta.fredHasKey === false && meta.fredFetchOk === false);
    // A provider failure either keeps the last verified reading (with the reason) or publishes the blocked reason.
    check('P1594 the market analysis records why it did not run', (meta.marketAnalysisOk === false && typeof meta.marketAnalysisReason === 'string' && meta.marketAnalysisReason.length > 0) || (meta.marketAnalysisOk === true && typeof meta.marketAnalysisRetained?.reason === 'string'), JSON.stringify({ ok: meta.marketAnalysisOk, reason: meta.marketAnalysisReason, retained: meta.marketAnalysisRetained, ai: meta.aiUsage?.purposes?.['market-analysis'] }));
    const ai = meta.aiUsage || {};
    const reading = ai.purposes?.['market-analysis'] || {};
    check('P1256/P1594 the run publishes its AI usage receipt', ai.schemaVersion === 'aio-pipeline-ai-usage.v1' && ai.configured === true, JSON.stringify(ai).slice(0, 300));
    check('P1256/P1594 the market reading counts its requests and failure reasons', reading.requests >= 1 && reading.ok === 0 && reading.failures?.['provider-http-404'] === reading.requests && ai.sharedRequests >= reading.requests, JSON.stringify(reading));
    check('P1256/P1594 every AI step records an outcome', ['market-analysis', 'headline-translation', 'slot-summary'].every((purpose) => typeof ai.purposes?.[purpose]?.outcome === 'string'), JSON.stringify(ai.purposes || {}).slice(0, 400));
    check('P1256 the cycle status is derived', typeof meta.cycleStatus === 'string' && meta.cycleStatus !== 'PENDING', meta.cycleStatus);
    const ops = JSON.parse(readFileSync(path.join(scratch, 'public-data/operations-status.json'), 'utf8'));
    check('P1256 operations-status.json was rebuilt for this run', JSON.stringify(ops).includes(meta.generatedAt), 'generatedAt not referenced');
  }

  // The screener lanes (refresh-screener.yml) run the same entry point with SCREENER_ONLY / SCREENER_EXTENDED. The
  // scratch universes are cut to a sample so the lanes run in seconds; the code path is the full one.
  const sampleUniverse = (file, size) => {
    const full = path.join(scratch, 'public-data', file);
    const parsed = JSON.parse(readFileSync(full, 'utf8'));
    const universe = Array.isArray(parsed.universe) ? parsed.universe : [];
    const korea = universe.filter((row) => /\.(KS|KQ)$/.test(String(row?.sym || row?.symbol || ''))).slice(0, 3);
    parsed.universe = [...universe.filter((row) => !korea.includes(row)).slice(0, size), ...korea];
    writeFileSync(full, JSON.stringify(parsed));
    return parsed.universe.length;
  };
  // The synthetic charts end on the session before the pinned clock, so the copied screener.json's sessions (a
  // KR close the same day) read as newer and the P1988 regression guard kept the last publish instead of writing.
  const screenerFile = path.join(scratch, 'public-data', 'screener.json');
  if (existsSync(screenerFile)) {
    const previous = JSON.parse(readFileSync(screenerFile, 'utf8'));
    delete previous.factorSessionDateByMarket;
    writeFileSync(screenerFile, JSON.stringify(previous));
  }
  const coreSample = sampleUniverse('screener-universe.json', 40);
  const extendedSample = sampleUniverse('screener-extended-universe.json', 40);
  for (const [lane, laneEnv, artifact] of [
    ['screener', { SCREENER_ONLY: '1', SCREENER_ENRICH: '1' }, 'screener.json'],
    ['screener-extended', { SCREENER_EXTENDED: '1', SCREENER_EXTENDED_FORCE: '1' }, 'screener-extended.json']
  ]) {
    const laneStarted = producerNow();
    const laneRun = spawnSync(process.execPath, ['--import', './scripts/lib/producer-dry-run-fetch.mjs', 'scripts/fetch-data.mjs'], {
      cwd: scratch, env: { ...env, ...laneEnv, ...pinnedClock() }, encoding: 'utf8', timeout: 240000, maxBuffer: 64 * 1024 * 1024
    });
    const laneLog = `${laneRun.stdout || ''}\n${laneRun.stderr || ''}`;
    check(`P1262 the ${lane} lane completes`, laneRun.status === 0, `exit=${laneRun.status} :: ${laneLog.slice(-1200)}`);
    check(`P1262 the ${lane} lane raises no programming error`, !/(ReferenceError|TypeError|SyntaxError)\b/.test(laneLog), (laneLog.match(/.*(ReferenceError|TypeError|SyntaxError).*/) || [''])[0]);
    if (laneRun.status === 0) {
      const written = JSON.parse(readFileSync(path.join(scratch, 'public-data', artifact), 'utf8'));
      const stamp = Date.parse(written.asOf || written.computedAt || written.generatedAt || '');
      check(`P1256 the ${lane} lane rewrote ${artifact}`, stamp >= laneStarted - 1000, `${written.asOf || written.computedAt || written.generatedAt} (sample ${lane === 'screener' ? coreSample : extendedSample})`);
      // P1256 (pipeline redesign 1): lane modules live one folder deeper than fetch-data.mjs, so a module-relative
      // '../public-data' path resolved to scripts/public-data and the S&P weights and candidate archive went missing silently.
      if (lane === 'screener') check('P1256 the screener lane reads the S&P 500 weights from public-data', !!written.indexWeights && !!written.breadth?.segments?.sp500, `indexWeights=${!!written.indexWeights} sp500=${!!written.breadth?.segments?.sp500}`);
      check(`P1256 the ${lane} lane writes nothing under scripts/public-data`, !existsSync(path.join(scratch, 'scripts', 'public-data')));
    }
  }
} finally {
  rmSync(scratch, { recursive: true, force: true });
}

if (failures.length) {
  console.error('Producer dry run failed:');
  for (const failure of failures) console.error(` - ${failure}`);
  process.exit(1);
}
console.log('Producer dry run passed: the market, screener and extended lanes complete on a stubbed network and keep their artifact contracts.');
