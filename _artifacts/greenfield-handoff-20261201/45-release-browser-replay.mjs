import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { appendFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { basename, dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { chromium } from 'playwright';
import { stagePagesCode } from '../scripts/lib/pages-bundle-config.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const stages = mkdtempSync(join(root, 'semantic-proof', 'release-staging-'));
const output = process.argv[2];
const source = 'e4a17715db36dc9db2528dcdc3b3509af013ee09';
const cases = [];
const events = [];
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');
const status = { release: 'A', worker: 'A', docDown: false, dataFailure: false };
const contentType = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json' };
function check(id, unit, expected, actual) {
  cases.push({ id, unit, expected, actual, match: isDeepStrictEqual(expected, actual) });
}

function build(release) {
  const dir = stagePagesCode(root, join(stages, release));
  const index = join(dir, 'index.html');
  writeFileSync(index, readFileSync(index, 'utf8').replace('</head>', `<meta name="audit-release" content="${release}">\n</head>`));
  appendFileSync(join(dir, 'js/aio-core.js'), `\nwindow.__classicRelease = '${release}';\n`);
  appendFileSync(join(dir, 'src/app/bootstrap.js'), `\nglobalThis.__moduleRelease = '${release}';\n`);
  appendFileSync(join(dir, 'src/ui/styles/responsive.css'), `\n:root { --audit-release: ${release}; }\n`);
  const manifest = join(stages, `${release}.json`);
  execFileSync(process.execPath, ['scripts/build-pages-bundle.mjs', dir, '--manifest', manifest], { cwd: root });
  const bundled = JSON.parse(readFileSync(manifest, 'utf8'));
  const codeHash = hash(JSON.stringify(bundled.files)).slice(0, 16);
  const worker = join(dir, 'sw.js');
  writeFileSync(worker, readFileSync(worker, 'utf8').replace("const SW_CODE_HASH = 'local';", `const SW_CODE_HASH = '${codeHash}';`));
  return { dir, manifest: bundled, codeHash };
}

let browser, server;
try {
  const builds = { A: build('A'), B: build('B') };
  server = createServer((request, response) => {
    const url = new URL(request.url, 'http://localhost');
    const pathname = url.pathname === '/' ? '/index.html' : url.pathname;
    const release = pathname === '/sw.js' ? status.worker : status.release;
    if (url.searchParams.has('auditLane') && ['/public-data/data.json', '/public-data/history.json'].includes(pathname)) {
      if (status.dataFailure || (release === 'B' && pathname.endsWith('/history.json'))) {
        response.writeHead(503).end('fixture origin unavailable');
        return;
      }
      response.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
        .end(JSON.stringify({ release, artifact: pathname.split('/').at(-1) }));
      return;
    }
    if (pathname === '/index.html' && status.docDown) {
      response.writeHead(503).end('fixture document unavailable');
      return;
    }
    const stage = builds[release].dir;
    const path = resolve(pathname.startsWith('/public-data/') ? root : stage, '.' + pathname);
    if (!path.startsWith(stage + sep) && !path.startsWith(join(root, 'public-data') + sep)) {
      response.writeHead(404).end();
      return;
    }
    try {
      const bytes = readFileSync(path);
      if (['/index.html', '/sw.js', '/js/aio-core.js', '/src/app/bootstrap.js'].includes(pathname)) {
        events.push({ pathname, release, sha256: hash(bytes) });
      }
      response.writeHead(200, { 'Content-Type': contentType[extname(path)] || 'application/octet-stream', 'Cache-Control': 'no-store' }).end(bytes);
    } catch { response.writeHead(404).end(); }
  });
  await new Promise((ready, reject) => server.once('error', reject).listen(0, 'localhost', ready));
  const origin = `http://localhost:${server.address().port}`;
  browser = await chromium.launch();
  const context = await browser.newContext({ locale: 'ko-KR', viewport: { width: 1440, height: 900 } });
  await context.addInitScript(() => {
    window.__aioUserBoot = true;
    localStorage.setItem('aio_disclaimer_ack_v1', '1');
  });
  await context.route((url) => url.origin !== origin, (route) => route.abort());
  const errors = [];
  async function pageOf(label) {
    const page = await context.newPage();
    page.on('pageerror', (error) => errors.push({ label, message: error.message }));
    return page;
  }
  const readBoot = (page) => page.evaluate(() => ({
    html: document.querySelector('meta[name="audit-release"]')?.content || null,
    classic: window.__classicRelease || null,
    module: window.__moduleRelease || null,
    css: getComputedStyle(document.documentElement).getPropertyValue('--audit-release').trim() || null
  }));
  const ready = (page) => page.waitForFunction(() => window.__moduleRelease && window.__classicRelease && navigator.serviceWorker.controller, null, { timeout: 15000 });
  const navigate = (page, path = '/index.html#macro?view=releases') => page.goto(origin + path, { waitUntil: 'load', timeout: 20000 });
  const sameBuild = (name) => ({ html: name, classic: name, module: name, css: name });
  const readCache = (page, cacheName, path) => page.evaluate(async ({ cacheName, path }) => {
    const cache = await caches.open(cacheName);
    const response = await cache.match(new URL(path, location.href));
    if (!response) return null;
    const digest = await crypto.subtle.digest('SHA-256', await response.arrayBuffer());
    return [...new Uint8Array(digest)].map((value) => value.toString(16).padStart(2, '0')).join('');
  }, { cacheName, path });
  const releaseCache = (name) => `aio-shell-v60.84-${builds[name].codeHash}`;
  const probe = (page, artifact, stamp) => page.evaluate(async ({ artifact, stamp }) => {
    const response = await fetch(`/public-data/${artifact}.json?auditLane=release&t=${stamp}`);
    return { status: response.status, ageHeader: response.headers.has('x-cache-time'), body: await response.json() };
  }, { artifact, stamp });
  const initial = await pageOf('A-original');
  await navigate(initial);
  await ready(initial);
  check('SW-01', 'first controlled online stage', sameBuild('A'), await readBoot(initial));
  await initial.reload({ waitUntil: 'load' });
  await ready(initial);
  await initial.waitForFunction(async (href) => !!await caches.match(new URL(href, location.href)), builds.A.manifest.stylesheet);
  check('SW-02', 'network-first data/history warm', ['A', 'A'], [await probe(initial, 'data', 1), await probe(initial, 'history', 1)].map((item) => item.body.release));

  await context.setOffline(true);
  let offline = await navigate(initial, '/?paired=1#macro?view=releases');
  await ready(initial);
  check('SW-03', 'warmed root alias offline returns real bound stage', [200, sameBuild('A')], [offline.status(), await readBoot(initial)]);
  await context.setOffline(false);

  status.release = 'B';
  const arrival = await pageOf('B-before-worker');
  await navigate(arrival);
  await ready(arrival);
  check('SW-04', 'release document, classic scripts, module and CSS agree before worker takeover', sameBuild('B'), await readBoot(arrival));
  const newFixture = await probe(arrival, 'data', 2);
  const fallbackFixture = await probe(arrival, 'history', 2);
  check('SW-05', 'publish-series joined while its sibling upstream is unavailable', ['B', 'B'], [newFixture.body.release, fallbackFixture.body.release]);
  check('SW-06', 'cached fallback exposes different transport status', [false, true], [newFixture.ageHeader, fallbackFixture.ageHeader]);

  const oldIndexHash = builds.A.manifest.files['index.html'];
  const newIndexHash = builds.B.manifest.files['index.html'];
  const cachedIndex = await readCache(arrival, releaseCache('A'), '/index.html');
  check('SW-07', 'protect last coherent offline document inside active worker cache', oldIndexHash, cachedIndex);
  events.push({ step: 'document-in-A-cache', equalsNetworkB: cachedIndex === newIndexHash });
  await context.setOffline(true);
  offline = await arrival.reload({ waitUntil: 'load' });
  check('SW-08', 'old worker can still boot old complete release after visiting new online shell', 200, offline.status());
  check('SW-09', 'an unavailable stage serves the app recovery heading', true, await arrival.getByRole('heading', { name: '연결을 확인해 주세요' }).isVisible());

  await context.setOffline(false);
  status.worker = 'B';
  await initial.evaluate(async () => {
    window.__auditTransientDraft = 'kept in the open document';
    await (await navigator.serviceWorker.getRegistration()).update();
  });
  await initial.waitForFunction(async (name) => {
    const health = await new Promise((done) => {
      const channel = new MessageChannel();
      channel.port1.onmessage = (event) => done(event.data);
      setTimeout(() => done(null), 500);
      navigator.serviceWorker.controller?.postMessage({ type: 'GET_HEALTH' }, [channel.port2]);
    });
    return health?.shellCache === name;
  }, releaseCache('B'), { timeout: 15000 });
  const names = await initial.evaluate(() => caches.keys());
  await initial.waitForFunction(() => window.__moduleRelease === 'B', null, { timeout: 12000 });
  check('SW-11', 'existing document keeps transient state until intentional navigation', 'kept in the open document',
    await initial.evaluate(() => window.__auditTransientDraft || null));
  const fresh = await pageOf('B-after-worker');
  await navigate(fresh);
  await ready(fresh);
  check('SW-12', 'new document after claim and classic refill', sameBuild('B'), await readBoot(fresh));
  await fresh.waitForFunction(async (name) => !!await caches.match(new URL(name, location.href)), builds.B.manifest.stylesheet);
  await context.setOffline(true);
  const stable = await fresh.reload({ waitUntil: 'load' });
  await ready(fresh);
  check('SW-13', 'new release warmed offline to a coherent app', [200, sameBuild('B')], [stable.status(), await readBoot(fresh)]);
  check('SW-14', 'two release browser runs expose no unexpected runtime errors', [], errors);
  await context.setOffline(false);
  const settledCaches = await fresh.evaluate(() => caches.keys());
  check('SW-10', 'settled code-only update rotates shell but carries data cache', [false, true, true],
    [settledCaches.includes(releaseCache('A')), settledCaches.includes(releaseCache('B')), settledCaches.includes('aio-data-v60.84')]);
  events.push({ step: 'post-claim-cache-names', atClaim: names, afterWarmOffline: settledCaches });

  const library = await pageOf('masters');
  await library.clock.setFixedTime(new Date('2026-12-02T05:52:00Z'));
  await navigate(library, '/index.html#masters');
  const libraryRoot = '#page-masters';
  const fields = library.locator(`${libraryRoot} .masters-full-holdings-table tbody tr`);
  const choose = (id) => library.locator(`${libraryRoot} .rl-nav [data-masters-action="select-manager"][data-masters-value="${id}"]`).click();
  const tab = (id) => library.locator(`${libraryRoot} [data-masters-action="view"][data-masters-value="${id}"]`).click();
  await choose('berkshire-hathaway');
  await tab('holdings');
  await fields.first().waitFor({ timeout: 15000 });
  const display = await fields.evaluateAll((rows) => rows.slice(0, 6).map((row) => ({
    sourcePointer: row.title,
    cells: [...row.querySelectorAll('td')].map((element) => element.textContent.trim()),
    ticker: row.querySelector('.masters-ticker-chip')?.textContent?.trim() || null
  })));
  check('MB-01', 'large filing preview is paginated after shard validation', [25, 'connected'],
    [await fields.count(), await library.locator(libraryRoot).getAttribute('data-aio-masters-selected-shard')]);
  check('MB-02', 'the first six Berkshire ALLY source shares are rendered in SEC row order',
    ['12,561,737', '2,803,875', '4,228,200', '1,707,580', '4,423,608', '1,275,000'], display.map((row) => row.cells[3]));
  check('MB-03', 'each SEC row in browser has an unambiguous evidence pointer', 6, new Set(display.map((row) => row.sourcePointer)).size);
  await tab('filings');
  const secLink = library.locator(`${libraryRoot} a`, { hasText: 'Information table XML' }).first();
  await secLink.waitFor({ timeout: 10000 });
  check('MB-04', 'original-filing tab links to the real SEC XML attachment',
    'https://www.sec.gov/Archives/edgar/data/1067983/000119312526463399/60471.xml', await secLink.getAttribute('href'));
  await choose('duquesne-family-office');
  const amount = library.locator(`${libraryRoot} .masters-metric`, { hasText: '신고 가치 합계' });
  await amount.waitFor({ timeout: 10000 });
  check('MB-05', 'actual Duquesne cover mismatch withholds total', true, (await amount.textContent()).includes('보류'));
  await choose('citadel-advisors');
  await tab('changes');
  const loadCitadel = library.locator(`${libraryRoot} .masters-ledger-scope [data-masters-action="load-manager"]`);
  await loadCitadel.click({ timeout: 10000 });
  const splitFilter = library.locator(`${libraryRoot} [data-masters-action="change-filter"][data-masters-value="SPLIT_SUSPECT"]`);
  await splitFilter.click({ timeout: 12000 });
  const citadel = JSON.parse(readFileSync(join(root, 'public-data/masters/holdings-summary.json'), 'utf8')).managerShards['citadel-advisors'];
  const citadelRows = JSON.parse(readFileSync(join(root, citadel.url), 'utf8')).comparisons;
  const optionPositions = citadelRows.filter((row) => row.cusipNormalized === '22788C105' && row.putCall && row.corporateAction === 'SPLIT_SUSPECT');
  const comparisonRows = await library.locator(`${libraryRoot} .masters-comparison-table tbody tr`).evaluateAll((rows) => rows.map((row) => ({
    cusip: row.querySelector('td[data-cusip]')?.dataset.cusip,
    shares: row.cells[3]?.textContent.trim(), label: row.cells[6]?.textContent.trim()
  })));
  const optionMatches = optionPositions.map((row) => {
    const shares = new Intl.NumberFormat('en-US').format(row.shares);
    return { option: row.putCall, shares, label: comparisonRows.find((candidate) => candidate.cusip === row.cusipNormalized && candidate.shares === shares)?.label ?? null };
  });
  if (optionMatches.length !== 2 || optionMatches.some((row) => row.label === null)) throw new Error('could not locate both option rows in the rendered ledger');
  check('MB-07', 'split-hold text retains the option contract identity in each visible row', [true, true], optionMatches.map((row) => row.label.includes(row.option === 'Call' ? '콜' : '풋')));
  check('MB-06', 'no client runtime exception for masters user path', [], errors.filter((entry) => entry.label === 'masters'));
  events.push({ step: 'masters-visible-berkshire-rows', display });
  events.push({ step: 'masters-citadel-options', optionMatches });
  const result = { source, fixtures: Object.fromEntries(Object.entries(builds).map(([name, item]) => [name, {
    shellCache: releaseCache(name), stylesheet: item.manifest.stylesheet, document: item.manifest.files['index.html'],
    classic: item.manifest.files['js/aio-core.js'], module: item.manifest.files['src/app/bootstrap.js']
  }])), cases, events, totals: { cases: cases.length, match: cases.filter((item) => item.match).length, differing: cases.filter((item) => !item.match).length } };
  if (output) writeFileSync(output, JSON.stringify(result, null, 2) + '\n');
  console.log(JSON.stringify({ totals: result.totals, differing: cases.filter((item) => !item.match) }, null, 2));
} finally {
  await browser?.close();
  if (server?.listening) await new Promise((closed) => server.close(closed));
  if (dirname(resolve(stages)) === resolve(root, 'semantic-proof') && basename(stages).startsWith('release-staging-')) {
    rmSync(stages, { recursive: true, force: true });
  }
}
