// R280: verify the bytes served by Pages, including lazy chunks and actual data.
import { isIsoDay } from '../../src/domain/shared/session-date.js';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const revision = file => JSON.parse(readFileSync(new URL('../../' + file, import.meta.url), 'utf8')).version;
const validDay = day => typeof day === 'string' && isIsoDay(day);
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const arrays = (data, names) => names.every(name => Array.isArray(data[name]));
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
// A second deploy of the same commit has different provenance. Never accept a SHA-only match.
export async function readDeployment(read, expected, retries, delayMs) {
  if (expected == null) return read('deployment.json');
  for (let attempt = 0; ; attempt++) {
    const live = await read(`deployment.json?t=${Date.now()}-${attempt}`);
    if (live === expected) return live;
    if (!(attempt < retries)) throw new Error('Live deployment differs from staged release');
    await new Promise(resolve => setTimeout(resolve, delayMs));
  }
}

// Cross-check the actual converted payloads, not the producer's publication clock.
// Missing inputs can be disclosed as held. Conflicting prices for one close cannot.
export function marketCoverage(pointer, brief, history, screener) {
  const warnings = [], conflicts = [], coverage = {};
  const indices = { US: { '^GSPC': 'spx', '^IXIC': 'nasdaq', '^NDX': 'ndx', '^DJI': 'dow', '^SOX': 'sox', '^RUT': 'rut' },
    KR: { '^KS11': 'kospi', '^KQ11': 'kosdaq' } };
  for (const [market, day] of [['US', pointer.usSession], ['KR', pointer.krSession]]) {
    if (!day) continue;
    const offset = history.dates.indexOf(day);
    const rows = screener.rows.filter(row => row.market === market);
    const matched = rows.filter(row => row.asOf === day).length;
    coverage[market] = { day, matched, held: rows.length - matched };
    if (!matched) warnings.push(`${market} screener has no rows for ${day}`);
    for (const [symbol, field] of Object.entries(indices[market])) {
      const card = brief.indexCards.find(item => item.symbol === symbol);
      const close = history.series[field]?.[offset];
      if (card?.asOf !== day || !Number.isFinite(card.close) || !Number.isFinite(close)) {
        warnings.push(`${symbol} missing card or history close for ${day}`);
      } else if (Math.round(card.close * 100) !== Math.round(close * 100)) {
        conflicts.push(`${symbol} ${day} card=${card.close} history=${close}`);
      }
    }
  }
  const times = brief.topCatalysts.map(item => Date.parse(item.publishedAt)).filter(Number.isFinite);
  const latestNews = times.length ? new Date(Math.max(...times)).toISOString() : null;
  if (!latestNews) warnings.push('No dated news in the published brief');
  return { coverage, latestNews, warnings, conflicts };
}

export async function verifyV2Pages(deployment, fetchResponse, observeMarket) {
  if (deployment.appRevision !== 'v' + revision('v2/package.json')) throw new Error('Unexpected v2 app revision');
  const files = deployment.bundle?.files;
  if (deployment.bundle?.schemaVersion !== 'aio-v2-assets.v1' || !files) throw new Error('Missing v2 release asset manifest');
  const id = deployment.snapshotId;
  if (!id || !/^[\w-]+$/.test(id)) throw new Error('Invalid release snapshot');
  const manifestPath = 'snapshots/' + id + '/manifest.json';
  const fixed = ['index.html', 'public-config.json', 'sw.js', 'data/latest.json', 'data/' + manifestPath];
  const chunks = Object.keys(files).filter(path => /^assets\/(?:[\w.-]+\.(?:js|css)|PretendardVariable-[\w-]+\.woff2)$/.test(path));
  const read = async (path, expected) => {
    if (!/^[a-f0-9]{64}$/.test(expected || '')) throw new Error('Missing digest for ' + path);
    const response = await fetchResponse(path);
    if (!response.ok) throw new Error('Pages HTTP ' + response.status + ': ' + path);
    const bytes = Buffer.from(await response.arrayBuffer());
    if (digest(bytes) !== expected) throw new Error('Live release mismatch: ' + path);
    return bytes;
  };
  const [index, config, , latest, manifest] = await Promise.all(fixed.map(file => read(file, files[file])));
  const publicConfig = JSON.parse(config);
  // The public Worker config tracks the repository version, not the v2 package.
  if (publicConfig.appRevision !== revision('version.json')) throw new Error('Unexpected public config revision');
  const html = index.toString();
  const entries = [...html.matchAll(/\s\b(?:src|href)\b="\.\/(assets\/[^"]+\.(?:js|css))"/g)].map(m => m[1]);
  if (!html.includes('id="root"') || !entries.some(p => p.endsWith('.js')) || entries.some(p => !chunks.includes(p))) {
    throw new Error('Missing or untracked v2 entry');
  }
  for (let i = 0; i < chunks.length; i += 6) {
    await Promise.all(chunks.slice(i, i + 6).map(file => read(file, files[file])));
  }
  const pointer = JSON.parse(latest), snapshot = JSON.parse(manifest);
  if (pointer.schemaVersion !== 'v2.0' || snapshot.schemaVersion !== pointer.schemaVersion ||
      !validDay(pointer.usSession) || (pointer.krSession !== null && !validDay(pointer.krSession)) ||
      pointer.krSession !== snapshot.krSession || !Number.isFinite(Date.parse(pointer.publishedAt)) ||
      pointer.snapshotId !== id || snapshot.snapshotId !== id || pointer.manifestPath !== manifestPath ||
      pointer.usSession !== snapshot.usSession || pointer.publishedAt !== snapshot.publishedAt) {
    throw new Error('Live snapshot identity mismatch');
  }
  const required = ['brief.json', 'history.json', 'screener-core.json', 'themes.json', 'library.json'];
  const payloads = {};
  const lookup = 'screener-lookup.json';
  if (Object.hasOwn(snapshot.files ?? {}, lookup)) required.push(lookup);
  await Promise.all(required.map(async name => {
    const entry = snapshot.files?.[name];
    if (entry?.required !== (name !== lookup) || entry.path !== 'snapshots/' + id + '/' + name) throw new Error('Invalid snapshot path: ' + name);
    const bytes = await read('data/' + entry.path, entry.sha256);
    const data = JSON.parse(bytes);
    if (observeMarket && ['brief.json', 'history.json', 'screener-core.json'].includes(name)) payloads[name] = data;
    // History and library have no snapshotId. History and screener dates may
    // legitimately differ from the market-day session (macro dates or a late feed).
    const scoped = ['brief.json', 'screener-core.json', 'themes.json', lookup].includes(name);
    if (name === lookup) {
      if (!Array.isArray(data.rows) || !data.rows.length) throw new Error('Empty stock lookup');
      const seen = new Set();
      for (const row of data.rows) {
        const file = 'stocks/' + row?.symbol + '.json';
        if (!/^[\w.^-]+$/.test(row?.symbol || '') || seen.has(row.symbol) ||
            snapshot.files[file]?.path !== 'snapshots/' + id + '/' + file) throw new Error('Incomplete stock lookup: ' + file);
        seen.add(row.symbol);
      }
    }
    if (bytes.length !== entry.bytes || data.schemaVersion !== pointer.schemaVersion ||
        ((scoped || 'snapshotId' in data) && data.snapshotId !== id) ||
        (name === 'brief.json' && (!data.marketRegime?.verdict || !record(data.batchAiSynthesis) ||
          !arrays(data, ['indexCards', 'topCatalysts', 'calendarAhead', 'facts']) || data.session !== pointer.usSession ||
          data.krSession !== pointer.krSession || data.generatedAt !== pointer.publishedAt)) ||
        (name === 'screener-core.json' && (!validDay(data.asOf) || !record(data.funnel) ||
          typeof data.modelVersion !== 'string' || !data.modelVersion || !Array.isArray(data.rows) || !data.rows.length ||
          (data.freshness === 'fresh' && !data.rows.some(row => row.market === 'US' && row.asOf === data.asOf)))) ||
        (name === 'history.json' && (!validDay(data.asOf) || !Array.isArray(data.dates) || !data.dates.length ||
          !record(data.series) || !record(data.meta))) ||
        (name === 'themes.json' && !arrays(data, ['usThemes', 'krThemes', 'sectors', 'aiSupplyChain'])) ||
        (name === 'library.json' && (!record(data.atlas) || !arrays(data.atlas, ['nodes', 'edges']) ||
          !arrays(data, ['principles', 'masters', 'glossary']))) ||
        (['themes.json', 'library.json'].includes(name) && data.asOf !== pointer.usSession)) {
      throw new Error('Incomplete snapshot: ' + name);
    }
  }));
  if (observeMarket) observeMarket(marketCoverage(pointer, payloads['brief.json'], payloads['history.json'], payloads['screener-core.json']));
  return publicConfig;
}
