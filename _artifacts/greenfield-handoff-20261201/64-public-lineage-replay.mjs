import { createHash } from 'node:crypto';
import { isIP } from 'node:net';
import { readFileSync, writeFileSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';

const [mode, output] = process.argv.slice(2);
const baseline = 'e4a17715db36dc9db2528dcdc3b3509af013ee09';
const publicBase = 'https://ysnle.github.io/aio-screener/';
const start = new Date().toISOString();
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
const requests = { 'cache-control': 'no-cache', accept: '*/*', 'user-agent': 'Mozilla/5.0 (compatible; aio-source-liveness-audit/1.0)' };
const publicUrl = (url) => url.protocol === 'https:' && !url.username && !url.password && !isIP(url.hostname) && url.hostname.includes('.') && !/\.(?:local|internal|lan|home|localhost|test|invalid)$/i.test(url.hostname);

async function readJson(path) {
  const response = await fetch(new URL(path, publicBase), { headers: requests, signal: AbortSignal.timeout(12000) });
  if (!response.ok) throw new Error(`${path} HTTP ${response.status}`);
  return { value: await response.json(), responseDate: response.headers.get('date'), age: response.headers.get('age'), etag: response.headers.get('etag') };
}

async function live() {
  const first = await readJson('deployment.json');
  const [version, config, ledger, latest, document] = await Promise.all([
    readJson('version.json'), readJson('public-config.json'), readJson('public-data/market-day.json'), readJson('public-data/freshness/refresh-data.json'),
    fetch(new URL('index.html', publicBase), { headers: requests, signal: AbortSignal.timeout(12000) })
  ]);
  if (!document.ok) throw new Error(`index HTTP ${document.status}`);
  const indexSha = sha256(Buffer.from(await document.arrayBuffer()));
  const bundle = first.value.bundle || {};
  const names = [...new Set([...(bundle.bootModules || []), bundle.stylesheet].filter(Boolean))];
  const bootRows = await Promise.all(names.map(async (name) => {
    const url = new URL(name, publicBase);
    if (!url.href.startsWith(publicBase)) throw new Error('Unexpected bundle path');
    const response = await fetch(url, { headers: requests, signal: AbortSignal.timeout(12000) });
    const digest = response.ok ? sha256(Buffer.from(await response.arrayBuffer())) : null;
    return { path: name, status: response.status, sha256: digest, expected: bundle.files?.[name] ?? null };
  }));
  const second = await readJson('deployment.json');
  const docHeaders = Object.fromEntries(['date', 'age', 'etag', 'x-content-type-options', 'x-frame-options', 'permissions-policy', 'content-security-policy'].map((name) => [name, document.headers.get(name)]));
  return { mode: 'live GET snapshot', base: publicBase, start, end: new Date().toISOString(),
    releaseReadBefore: { sourceSha: first.value.sourceSha, appRevision: first.value.appRevision, deploymentRunId: first.value.deploymentRunId, attestationRunId: first.value.attestationRunId, responseDate: first.responseDate },
    releaseReadAfter: { sourceSha: second.value.sourceSha, deploymentRunId: second.value.deploymentRunId, responseDate: second.responseDate },
    version: version.value, routeStatus: config.value.ai?.routeStatus || null,
    ledger: { generatedAt: ledger.value.generatedAt, sessions: ledger.value.sessions, count: ledger.value.facts?.length, responseDate: ledger.responseDate },
    freshness: Object.fromEntries(Object.entries(latest.value).filter(([name]) => /^(schemaVersion|status|generatedAt|checkedAt|publishedAt|lane)$/.test(name))),
    docHeaders, index: { sha256: indexSha, expected: bundle.files?.['index.html'] ?? null }, bootRows,
    totals: { tested: bootRows.length + 1, matching: bootRows.filter((row) => row.sha256 && row.sha256 === row.expected).length + (indexSha === bundle.files?.['index.html'] ? 1 : 0) } };
}

async function probe(url, method, depth = 0) {
  if (!publicUrl(url) || depth > 5) throw new Error('unsupported redirect');
  const response = await fetch(url, { method, redirect: 'manual', headers: requests, signal: AbortSignal.timeout(5500) });
  const next = response.headers.get('location');
  if (response.body) await response.body.cancel().catch(() => {});
  if (next && [301, 302, 303, 307, 308].includes(response.status)) return probe(new URL(next, url), method, depth + 1);
  return { status: response.status, finalUrl: url.href, redirects: depth };
}
async function knowledge() {
  const { sources } = JSON.parse(readFileSync(new URL('../public-data/knowledge/sources.json', import.meta.url), 'utf8'));
  const queues = new Map();
  for (const source of sources) {
    const url = new URL(source.url);
    if (!queues.has(url.hostname)) queues.set(url.hostname, new Map());
    const bucket = queues.get(url.hostname);
    bucket.set(url.href, [...(bucket.get(url.href) || []), source.id]);
  }
  const groups = [...queues.values()].sort((a, b) => b.size - a.size);
  const rows = [];
  async function work() {
    while (groups.length) {
      const group = groups.shift();
      for (const [url, sourceIds] of group) {
        let result = null;
        let failure = null;
        for (const method of ['HEAD', 'GET']) {
          try {
            result = { ...await probe(new URL(url), method), method };
            if (method === 'HEAD' && [403, 404, 405, 410, 501].includes(result.status)) { result = null; continue; }
            break;
          } catch (error) { failure = String(error?.cause?.code || error?.name || 'network-error'); }
        }
        const verdict = result?.status >= 200 && result?.status < 300 ? 'reachable' : [404, 410].includes(result?.status) ? 'missing-at-probe' : 'inconclusive';
        rows.push({ url, sourceIds, verdict, ...(result || { error: failure }) });
        await sleep(325);
      }
    }
  }
  await Promise.all(Array.from({ length: 8 }, work));
  rows.sort((a, b) => a.url.localeCompare(b.url));
  const totals = Object.fromEntries(['reachable', 'missing-at-probe', 'inconclusive'].map((state) => [state, rows.filter((row) => row.verdict === state).length]));
  return { mode: 'knowledge URL liveness observation', baseline, start, end: new Date().toISOString(), sourceIds: sources.length, distinctUrls: rows.length, totals, rows };
}

let result;
if (mode === 'live') result = await live();
else if (mode === 'knowledge') result = await knowledge();
else throw new Error('Use live or knowledge mode.');
if (output) writeFileSync(output, JSON.stringify(result, null, 2) + '\n');
if (mode === 'live') console.log(JSON.stringify(result, null, 2));
else console.log(JSON.stringify({ ...result, rows: undefined, missing: result.rows.filter((row) => row.verdict === 'missing-at-probe') }, null, 2));
