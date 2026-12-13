// SCR-OS-01/02/05/07/09: the screener workbench contract is intentionally
// dependency-free so providers, the browser engine, AI adapters and scripts
// can consume the same immutable shapes without importing the legacy shell.
import { CANONICAL_SOURCE_TIERS, canonicalSourceTier } from './source-kind.js';
import { latestCompletedUsSession, latestCompletedKrSession, nyParts } from '../../domain/market/session/market-calendar.js';
import { listingMarketOfSymbol, timeZoneForSymbol } from '../../domain/market/session/session-time.js';
import { finiteNumber as finite, readNumber } from '../../domain/shared/number.js';
import { FUNDAMENTAL_MAX_PERIOD_AGE_DAYS } from '../../domain/fundamental/period.js';

export const SCREENER_CONTRACT_VERSION = 'screener-workbench.v1';
export const FIELD_STATUS = Object.freeze([
  'CURRENT', 'DELAYED', 'STALE', 'MISSING', 'UNSUPPORTED',
  'BLOCKED_RIGHTS', 'CONFLICT', 'INFERRED', 'LAST_GOOD'
]);
export const CALCULABLE_FIELD_STATUSES = Object.freeze(['CURRENT', 'DELAYED', 'INFERRED']);
const DISPLAYABLE_FIELD_STATUSES = new Set([...CALCULABLE_FIELD_STATUSES, 'STALE', 'LAST_GOOD', 'CONFLICT']);

// P1177/R24-04: the live quote overlay keys. This list is the canonical source for both the
// snapshot identity projection (provider) and the calculation input identity (screen engine),
// so adding a live-derived key can no longer silently miss one of the two identities.
export const LIVE_QUOTE_DERIVED_ROW_KEYS = Object.freeze([
  'price', 'priceObservedAt', 'priceFetchedAt', 'priceSource', 'priceSourceKind',
  'priceAllowedUse', 'priceAllowedUseCeiling', 'priceQuality', 'priceRightsId', 'priceRevision',
  'livePriceRejectedReason', 'liveQuoteDiagnostic', 'priceCurrencyConflict',
  'mcap', 'nativeMarketCap', '_mcapObservedAt', '_mcapFetchedAt', '_mcapSource', '_mcapSourceKind',
  '_mcapAllowedUse', '_mcapQuality', '_mcapRevision'
]);
// Price family — calculation input only when a definition actually references the price row key.
export const LIVE_QUOTE_PRICE_ROW_KEYS = Object.freeze([
  'price', 'priceObservedAt', 'priceFetchedAt', 'priceSource', 'priceSourceKind',
  'priceAllowedUse', 'priceAllowedUseCeiling', 'priceQuality', 'priceRightsId', 'priceRevision'
]);
// Market-cap family (nativeMarketCap excluded, it is display-only) — under the live_capture
// factor input policy these are rank inputs, so they always belong to the calculation identity.
export const LIVE_QUOTE_MCAP_INPUT_ROW_KEYS = Object.freeze([
  'mcap', '_mcapObservedAt', '_mcapFetchedAt', '_mcapSource', '_mcapSourceKind',
  '_mcapAllowedUse', '_mcapQuality', '_mcapRevision'
]);
export const OBSERVATION_SOURCES = CANONICAL_SOURCE_TIERS;
export const SCREEN_NODE_TYPES = Object.freeze(['and', 'or', 'not', 'range', 'enum', 'exists']);
export const NULL_POLICIES = Object.freeze(['reject', 'pass', 'unknown']);
export const RUN_STATUSES = Object.freeze(['completed', 'partial', 'blocked', 'unavailable']);
export const OUTCOME_HORIZONS = Object.freeze(['T+1', 'T+5', 'T+21', 'T+63']);

const DAY = 86_400_000;

export function immutableCopy(value) {
  if (!value || typeof value !== 'object') return value;
  const copy = Array.isArray(value) ? value.map(immutableCopy)
    : Object.fromEntries(Object.entries(value).map(([key, child]) => [key, immutableCopy(child)]));
  return Object.freeze(copy);
}

// Canonical timestamps repeat across thousands of field envelopes. Cache only
// short strings (never mutable Date objects), and bound retained input memory.
const isoStringCache = new Map();
function iso(value) {
  if (!value) return null;
  const cacheable = typeof value === 'string' && value.length <= 64;
  if (cacheable && isoStringCache.has(value)) return isoStringCache.get(value);
  const parsed = new Date(value);
  const result = Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
  if (cacheable) {
    if (isoStringCache.size >= 256) isoStringCache.delete(isoStringCache.keys().next().value);
    isoStringCache.set(value, result);
  }
  return result;
}

// A stable, browser-safe hash is enough for snapshot/result parity. It is not
// a cryptographic signature and must never be used for credentials or auth.
export function stableSerialize(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stableSerialize).join(',')}]`;
  return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${stableSerialize(value[key])}`).join(',')}}`;
}

function createStableHashState(value) {
  let hash = 2166136261;
  const encodedKeys = new Map();
  const stack = [];
  const ancestors = new Set();
  function emit(text) {
    for (let i = 0; i < text.length; i++) {
      hash ^= text.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
  }
  function visit(node, missing) {
    if (node === null || typeof node !== 'object') {
      const encoded = JSON.stringify(node);
      emit(encoded === undefined ? missing : encoded);
      return;
    }
    if (ancestors.has(node)) throw new TypeError('CYCLIC_HASH_INPUT');
    ancestors.add(node);
    const array = Array.isArray(node);
    const keys = array ? null : Object.keys(node).sort();
    emit(array ? '[' : '{');
    stack.push({ node, keys, array, length: array ? node.length : keys.length, index: 0 });
  }
  visit(value);
  function step(work = Infinity) {
    let visited = 0;
    while (stack.length && visited++ < work) {
      const frame = stack[stack.length - 1];
      if (frame.index === frame.length) {
        emit(frame.array ? ']' : '}');
        ancestors.delete(frame.node);
        stack.pop();
        continue;
      }
      const index = frame.index++;
      if (index) emit(',');
      if (frame.array) {
        // Preserve stableSerialize's sparse/undefined array and object behavior.
        if (index in frame.node) visit(frame.node[index], '');
      } else {
        const key = frame.keys[index];
        let encoded = encodedKeys.get(key);
        if (encoded === undefined) {
          encoded = JSON.stringify(key);
          encodedKeys.set(key, encoded);
        }
        emit(encoded);
        emit(':');
        visit(frame.node[key], 'undefined');
      }
    }
    return stack.length === 0;
  }
  return { step, result: () => (hash >>> 0).toString(16).padStart(8, '0') };
}

export function stableHash(value) {
  const state = createStableHashState(value);
  state.step();
  return state.result();
}

/** Same UTF-16/FNV contract as stableHash, with injectable macrotask yielding.
 * Callers own an immutable input for the duration of this operation.
 */
export async function stableHashAsync(value, { yieldImpl, signal, workPerChunk = 4096 } = {}) {
  if (typeof yieldImpl !== 'function' || !Number.isInteger(workPerChunk) || workPerChunk <= 0) throw new Error('HASH_SCHEDULER_INVALID');
  const checkAborted = () => { if (signal?.aborted) throw new DOMException('Hash cancelled', 'AbortError'); };
  checkAborted();
  const state = createStableHashState(value);
  while (!state.step(workPerChunk)) {
    await yieldImpl();
    checkAborted();
  }
  return state.result();
}

// Identity is reference data from the curated universe: a symbol and its name do not expire with the review window
// (null = no freshness budget). A lapsed universe review is reported once for the page (universeFreshnessStatus); with a
// 30-day budget here every row turned unusable on day 31 and the default screen showed no stocks.
const FIELD_ROWS = [
  ['identity.symbol', '종목 코드', 'string', 'text', 'symbol', null],
  ['identity.name', '기업명', 'string', 'text', 'name', null],
  ['identity.market', '시장', 'enum', 'market', 'market', null],
  ['identity.mic', 'MIC', 'string', 'code', 'mic', null],
  ['identity.currency', '통화', 'enum', 'currency', 'currency', null],
  ['identity.assetType', '자산 유형', 'enum', 'asset', 'assetType', null],
  ['price.close', '종가', 'number', 'currency', 'price', 2],
  ['price.ret1m', '1개월 수익률', 'number', 'percent', 'ret1m', 3],
  ['price.ret3m', '3개월 수익률', 'number', 'percent', 'ret3m', 3],
  ['price.ret6m', '6개월 수익률', 'number', 'percent', 'ret6m', 3],
  ['price.ret12m', '12개월 수익률', 'number', 'percent', 'ret12m', 3],
  ['price.volatility', '실현 변동성', 'number', 'percent', 'vol', 3],
  ['price.rsi14', 'RSI(14)', 'number', 'score', 'rsi', 3],
  ['price.pctSma50', '50일선 대비', 'number', 'percent', 'pctSma50', 3],
  ['price.pctSma200', '200일선 대비', 'number', 'percent', 'pctSma200', 3],
  ['price.rvol20', '20일 상대 거래량', 'number', 'ratio', 'rvol20', 3],
  ['price.dollarVolume30d', '30일 달러 거래대금', 'number', 'USD', 'dollarVolume30d', 3],
  ['technical.kalmanVelocity', '칼만 추세 속도', 'number', 'score', 'kalmanVel', 3],
  ['technical.kalmanConfidence', '칼만 추세 속도(불확실성 할인)', 'number', 'score', 'kalmanVelConf', 3],
  ['technical.vcpScore', 'VCP 점수', 'number', 'score', 'vcpScore', 3],
  ['technical.vcpStage', 'VCP 단계', 'enum', 'stage', 'vcpStage', 3],
  ['technical.breakoutAgo', '돌파 뒤 거래일', 'number', 'sessions', 'breakoutAgo', 3],
  ['technical.ema8', 'EMA8', 'number', 'currency', 'ema8', 3],
  ['technical.ema21', 'EMA21', 'number', 'currency', 'ema21', 3],
  ['technical.ema60', 'EMA60', 'number', 'currency', 'ema60', 3],
  ['valuation.marketCap', '시가총액', 'number', 'USD_bn', 'mcap', 7],
  // 2026-10-16 (owner-approved): annual filing figures share the factor ranker's 456-day rule. The former 30/90-day
  // budgets made calculationRow null PER·ROE for 0.4%/5.2% of rows, so value and quality never reached the rank.
  ['valuation.pe', 'PER', 'number', 'multiple', 'pe', FUNDAMENTAL_MAX_PERIOD_AGE_DAYS],
  ['valuation.pb', 'PBR', 'number', 'multiple', 'pb', FUNDAMENTAL_MAX_PERIOD_AGE_DAYS],
  ['quality.roe', 'ROE', 'number', 'percent', 'roe', FUNDAMENTAL_MAX_PERIOD_AGE_DAYS],
  ['quality.margin', '순이익률', 'number', 'percent', 'margin', FUNDAMENTAL_MAX_PERIOD_AGE_DAYS],
  ['quality.revGrowth', '매출 성장률', 'number', 'percent', 'revGrowth', FUNDAMENTAL_MAX_PERIOD_AGE_DAYS],
  ['fundamental.filedAt', '재무 보고일', 'date', 'date', '_fundamentalFiledAt', 365],
  ['fundamental.availableAt', '재무 이용 가능일', 'date', 'date', '_fundamentalObservedAt', 365],
  ['fundamental.source', '재무 출처', 'string', 'source', '_fundamentalSource', 365],
  ['news.latest', '최신 뉴스 요약', 'string', 'text', 'newsMemo', 2],
  ['news.observedAt', '뉴스 관측시각', 'date', 'date', 'newsTs', 2],
  ['breadth.marketAdvanceRatio', '시장 상승비율', 'number', 'ratio', 'advanceRatio', 2],
  ['regime.label', '시장 국면', 'enum', 'regime', 'regimeLabel', 2]
];

const IDENTITY_KEYS = new Set(['symbol', 'name', 'market', 'mic', 'currency', 'assetType']);
const DEFAULT_FIELD_DEFINITIONS = FIELD_ROWS.map(([fieldId, label, type, unit, rowKey, freshnessDays]) => Object.freeze({
  fieldId,
  label,
  type,
  unit,
  rowKey,
  supportedMarkets: Object.freeze(['US', 'KR']),
  cadence: freshnessDays == null ? 'reference' : freshnessDays <= 3 ? 'session/eod' : 'filing/reconciliation',
  freshnessBudgetMs: freshnessDays == null ? null : freshnessDays * DAY,
  requiredCapabilities: Object.freeze([fieldId.split('.')[0]]),
  missingPolicy: type === 'number' ? 'unknown' : 'reject',
  reconciliationPolicy: type === 'number' ? 'tolerance' : 'source-priority',
  allowedUse: fieldId.startsWith('news.') ? 'reference' : 'research-relative-ranking-only'
}));

export function createFieldRegistry(definitions = DEFAULT_FIELD_DEFINITIONS) {
  const fields = (Array.isArray(definitions) ? definitions : []).map((definition) => Object.freeze({
    ...definition,
    fieldId: String(definition?.fieldId || ''),
    supportedMarkets: Object.freeze(Array.isArray(definition?.supportedMarkets) ? [...definition.supportedMarkets] : []),
    requiredCapabilities: Object.freeze(Array.isArray(definition?.requiredCapabilities) ? [...definition.requiredCapabilities] : [])
  })).filter((definition) => definition.fieldId);
  const byId = new Map(fields.map((field) => [field.fieldId, field]));
  return Object.freeze({
    version: SCREENER_CONTRACT_VERSION,
    fields: Object.freeze(fields),
    size: fields.length,
    get: (fieldId) => byId.get(String(fieldId || '')) || null,
    has: (fieldId) => byId.has(String(fieldId || ''))
  });
}

export const SCREENER_FIELD_REGISTRY = createFieldRegistry();

export function createInstrumentRef(input = {}) {
  const symbol = String(input.symbol || input.sym || '').trim().toUpperCase();
  const market = String(input.market || input.index || '').toUpperCase();
  const assetType = input.assetType ? String(input.assetType).toUpperCase() : null;
  const currency = input.currency ? String(input.currency).toUpperCase() : null;
  return Object.freeze({
    instrumentId: String(input.instrumentId || `${market || 'UNKNOWN'}:${symbol}`),
    symbol,
    mic: input.mic ? String(input.mic).toUpperCase() : null,
    assetType,
    currency,
    market: market || null,
    validFrom: iso(input.validFrom) || null,
    validTo: iso(input.validTo) || null
  });
}

export function validateInstrumentRef(ref) {
  const errors = [];
  if (!ref?.instrumentId) errors.push('instrument_id_missing');
  if (!ref?.symbol) errors.push('symbol_missing');
  if (!ref?.mic) errors.push('mic_missing');
  if (!ref?.assetType) errors.push('asset_type_missing');
  if (!ref?.currency) errors.push('currency_missing');
  if (!ref?.market) errors.push('market_missing');
  if (ref?.validFrom && ref?.validTo && Date.parse(ref.validFrom) > Date.parse(ref.validTo)) errors.push('valid_range_inverted');
  return Object.freeze({ ok: errors.length === 0, errors });
}

export function createObservationEnvelope(input = {}) {
  const status = FIELD_STATUS.includes(input.qualityStatus) ? input.qualityStatus : 'MISSING';
  const sourceKind = canonicalSourceTier(input.sourceKind);
  return Object.freeze({
    observationId: String(input.observationId || `${input.instrumentId || 'unknown'}:${input.fieldId || 'unknown'}:${stableHash({ value: input.value, observedAt: input.observedAt, sourceId: input.sourceId })}`),
    instrumentId: String(input.instrumentId || ''),
    fieldId: String(input.fieldId || ''),
    value: input.value ?? null,
    unit: String(input.unit || 'unitless'),
    sourceId: String(input.sourceId || 'unknown'),
    observedAt: iso(input.observedAt),
    filedAt: iso(input.filedAt),
    fetchedAt: iso(input.fetchedAt),
    effectiveAt: iso(input.effectiveAt || input.observedAt),
    revisionId: String(input.revisionId || 'unpublished'),
    sourceKind,
    rightsId: String(input.rightsId || 'UNKNOWN'),
    qualityStatus: status,
    // Quality/currentness does not grant research or trading use. Producers
    // must state the allowed use explicitly; absent grants are blocked.
    allowedUse: input.allowedUse == null ? 'none' : String(input.allowedUse),
    evidenceId: String(input.evidenceId || ''),
    note: String(input.note || '')
  });
}

export function validateObservationEnvelope(observation) {
  const errors = [];
  if (!observation || typeof observation !== 'object') errors.push('observation_not_object');
  for (const field of ['instrumentId', 'fieldId', 'unit', 'sourceId', 'revisionId', 'rightsId', 'allowedUse']) if (!observation?.[field]) errors.push(`${field}_missing`);
  if (!FIELD_STATUS.includes(observation?.qualityStatus)) errors.push('quality_status_invalid');
  if (!OBSERVATION_SOURCES.includes(observation?.sourceKind)) errors.push('source_kind_invalid');
  if (observation?.qualityStatus === 'CURRENT' && observation.value == null) errors.push('current_value_missing');
  if (observation?.qualityStatus === 'CURRENT' && !observation.observedAt) errors.push('current_observed_at_missing');
  if (observation?.qualityStatus === 'CURRENT' && observation.allowedUse === 'none') errors.push('current_allowed_use_missing');
  if (observation?.qualityStatus === 'CURRENT' && observation.rightsId !== 'VERIFIED') errors.push('current_rights_unverified');
  for (const field of ['observedAt', 'filedAt', 'fetchedAt', 'effectiveAt']) if (observation?.[field] && Number.isNaN(Date.parse(observation[field]))) errors.push(`${field}_invalid`);
  return Object.freeze({ ok: errors.length === 0, errors: [...new Set(errors)] });
}

function rowValue(row, definition) {
  if (IDENTITY_KEYS.has(definition.rowKey)) return row?.[definition.rowKey] ?? row?.instrumentRef?.[definition.rowKey] ?? null;
  return definition.rowKey ? row?.[definition.rowKey] ?? null : null;
}

function fieldObservationContext(row, definition) {
  const fieldId = String(definition?.fieldId || '');
  const rowKey = String(definition?.rowKey || '');
  if (fieldId.startsWith('identity.')) {
    return { observedAt: row.identityObservedAt || null, fetchedAt: row.identityFetchedAt || row.fetchedAt || null, sourceId: row.identitySource || 'screener-universe' };
  }
  if (fieldId === 'price.close') {
    return { observedAt: row.priceObservedAt || null, fetchedAt: row.priceFetchedAt || null, sourceId: row.priceSource || 'runtime-quote', revisionId: row.priceRevision || null };
  }
  if (fieldId === 'valuation.marketCap') {
    return { observedAt: row._mcapObservedAt || null, fetchedAt: row._mcapFetchedAt || null, sourceId: row._mcapSource || 'runtime-quote', revisionId: row._mcapRevision || null };
  }
  if (fieldId.startsWith('valuation.') || fieldId.startsWith('quality.') || fieldId.startsWith('fundamental.')) {
    return { observedAt: row._fundamentalObservedAt || null, filedAt: row._fundamentalFiledAt || null, fetchedAt: row._fundamentalFetchedAt || null, sourceId: row._fundamentalSource || 'fundamental-artifact' };
  }
  if (fieldId.startsWith('news.')) {
    return { observedAt: row.newsObservedAt || row.newsTs || null, fetchedAt: row.newsFetchedAt || row.fetchedAt || null, sourceId: row.newsSource || 'ticker-news-artifact' };
  }
  if (fieldId.startsWith('breadth.')) {
    return { observedAt: row.breadthObservedAt || null, fetchedAt: row.breadthFetchedAt || row.fetchedAt || null, sourceId: row.breadthSource || 'screener-breadth-artifact' };
  }
  if (fieldId.startsWith('regime.')) {
    return { observedAt: row.regimeObservedAt || null, fetchedAt: row.regimeFetchedAt || row.fetchedAt || null, sourceId: row.regimeSource || 'ranking-regime' };
  }
  return {
    observedAt: row[`${rowKey}ObservedAt`] || row.observedAt || null,
    filedAt: null,
    fetchedAt: row[`${rowKey}FetchedAt`] || row.fetchedAt || null,
    sourceId: row[`${rowKey}Source`] || row.source || 'screener-artifact'
  };
}

// Codex review 2026-10-05 (931종목 전부 순위 보류): session/eod fields were aged in calendar days, so the
// Friday close counted as stale by Monday evening although no session had completed since. An
// observation from the latest completed US (or KRX) session is within budget whatever the weekend
// or holiday length.
// The calendar lookups build Intl formatters; 900+ rows × dozens of fields made boot paint wait seconds.
// The latest session per market is memoized per minute and the observation's NY date per timestamp.
const sessionMemo = { minute: null, us: null, kr: null };
const nyDateMemo = new Map();
function latestSessions(now) {
  const minute = Math.floor(Number(now) / 60000);
  if (sessionMemo.minute !== minute) Object.assign(sessionMemo, { minute, us: latestCompletedUsSession(now, { requirePrevious: false }), kr: latestCompletedKrSession(now) });
  return sessionMemo;
}
function nyDate(ms) {
  if (!nyDateMemo.has(ms)) { if (nyDateMemo.size > 5000) nyDateMemo.clear(); nyDateMemo.set(ms, nyParts(ms).date); }
  return nyDateMemo.get(ms);
}
// F07/V04 (D1 request): Tokyo/Taipei listings were judged against the New York session. There is no
// exchange holiday calendar for them here, so the latest completed session is the latest weekday whose local
// close (+30 min) has passed; a local holiday reads as one session behind and falls back to the calendar budget.
const INTL_CLOSE_MINUTES = Object.freeze({ 'Asia/Tokyo': 15 * 60 + 30, 'Asia/Taipei': 13 * 60 + 30 });
const intlFormatters = new Map();
function localParts(ms, timeZone) {
  if (!intlFormatters.has(timeZone)) intlFormatters.set(timeZone, new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', weekday: 'short', hourCycle: 'h23' }));
  const parts = Object.fromEntries(intlFormatters.get(timeZone).formatToParts(new Date(ms)).map((part) => [part.type, part.value]));
  return { date: `${parts.year}-${parts.month}-${parts.day}`, minutes: Number(parts.hour) * 60 + Number(parts.minute), weekday: parts.weekday };
}
function latestCompletedLocalSession(now, timeZone) {
  const close = INTL_CLOSE_MINUTES[timeZone];
  if (close == null) return null;
  for (let back = 0; back < 8; back++) {
    const local = localParts(now - back * 86400000, timeZone);
    if (local.weekday === 'Sat' || local.weekday === 'Sun') continue;
    if (back === 0 && local.minutes < close + 30) continue;
    return local.date;
  }
  return null;
}
export function isLatestSessionObservation(observedMs, now, market = 'US', timeZone = null) {
  if (!Number.isFinite(observedMs)) return false;
  if (market === 'INTL') {
    const latest = timeZone ? latestCompletedLocalSession(now, timeZone) : null;
    return Boolean(latest) && localParts(observedMs, timeZone).date >= latest;
  }
  const { us, kr } = latestSessions(now);
  if (market === 'KR') return Boolean(kr) && new Date(observedMs + 9 * 3600000).toISOString().slice(0, 10) >= kr.date;
  return Boolean(us) && nyDate(observedMs) >= us.date;
}

export function classifyFieldStatus({ value, observedAt, now = Date.now(), freshnessBudgetMs = null, supported = true, rights = 'UNKNOWN', conflict = false, sourceKind = 'T3_PUBLIC_DELAYED', lastGood = false, cadence = null, market = 'US', timeZone = null } = {}) {
  if (!supported) return 'UNSUPPORTED';
  // A known public delayed source can support research while its redistribution
  // rights remain under review. UNKNOWN/denied access is still blocked, and the
  // review flag must never be promoted to VERIFIED or CURRENT.
  const reviewedPublicReference = String(rights) === 'REVIEW_REQUIRED' && String(sourceKind) === 'T3_PUBLIC_DELAYED';
  if (String(rights) !== 'VERIFIED' && !reviewedPublicReference) return 'BLOCKED_RIGHTS';
  if (conflict) return 'CONFLICT';
  if (value == null || value === '' || (typeof value === 'number' && !Number.isFinite(value))) return 'MISSING';
  const observedMs = observedAt ? Date.parse(observedAt) : NaN;
  // An observation dated after this clock is not usable — except reference data (no freshness budget): its date is
  // the day a curated list was reviewed, which a reader's clock or a fixed test clock can sit a day behind.
  if (!Number.isFinite(observedMs) || !Number.isFinite(now) || (observedMs > now && cadence !== 'reference')) return 'STALE';
  const sessionCurrent = cadence === 'session/eod' && isLatestSessionObservation(observedMs, now, market, timeZone);
  if (!sessionCurrent && freshnessBudgetMs != null && (!Number.isFinite(freshnessBudgetMs) || freshnessBudgetMs < 0 || now - observedMs > freshnessBudgetMs)) return lastGood ? 'LAST_GOOD' : 'STALE';
  return reviewedPublicReference || String(sourceKind) === 'T3_PUBLIC_DELAYED' ? 'DELAYED' : 'CURRENT';
}

/** Field availability is purpose-specific: age can prohibit calculation without
 * erasing a reference observation. Explicit rights blocks prohibit both uses. */
export function fieldValueForPurpose(row, fieldId, purpose = 'display') {
  const definition = SCREENER_FIELD_REGISTRY.get(fieldId);
  const field = row?.fieldReadiness?.fields?.[fieldId];
  const value = definition ? rowValue(row, definition) : null;
  if (value == null || value === '' || (typeof value === 'number' && !Number.isFinite(value))) return null;
  if (!field) return purpose === 'display' ? value : null;
  const allowed = purpose === 'calculation' ? CALCULABLE_FIELD_STATUSES.includes(field.status) : DISPLAYABLE_FIELD_STATUSES.has(field.status);
  return allowed ? value : null;
}

// Boundary contract: domain code reads a row's number by its row key through the readiness contract instead of
// row[key], so missing, rights and age are judged once here (korea-participation carried this as a local `read`).
// A key the registry does not define (ret5d, ret10d) is read as the plain number it is. A row that carries no readiness
// (backtest rebuilds, fixtures, older artifacts) has nothing to judge and reads its plain number for either purpose — the
// `row.fieldReadiness ? fieldValueForPurpose(…) : finite(row[key])` convention the screener page already followed.
const FIELD_ID_BY_ROW_KEY = new Map(SCREENER_FIELD_REGISTRY.fields.filter((field) => field.type === 'number').map((field) => [field.rowKey, field.fieldId]));
export function readRowNumber(row, rowKey, purpose = 'display') {
  const fieldId = FIELD_ID_BY_ROW_KEY.get(rowKey);
  return readNumber(fieldId && row?.fieldReadiness ? fieldValueForPurpose(row, fieldId, purpose) : row?.[rowKey]);
}

// `price` is the live quote overlay (LIVE_QUOTE_PRICE_ROW_KEYS) carrying its own observation time; the
// close readiness under the same row key judges the artifact's close, so readRowNumber would hide a valid live quote.
export function readLiveQuotePrice(row) {
  const price = readNumber(row?.price);
  return price == null ? null : { price, observedAt: row?.priceObservedAt || null };
}

export function calculationRow(row) {
  const result = { ...row };
  for (const definition of SCREENER_FIELD_REGISTRY.fields) {
    if (definition.type === 'number') result[definition.rowKey] = fieldValueForPurpose(row, definition.fieldId, 'calculation');
  }
  return result;
}

export function buildFieldReadiness(row = {}, { registry = SCREENER_FIELD_REGISTRY, now = Date.now(), revisionId = 'unpublished', supportedFields = null, rightsByField = {}, sourceKindByField = {}, conflictFields = [], sourceId = 'screener-artifact', sourceKind = 'T3_PUBLIC_DELAYED' } = {}) {
  const supported = supportedFields instanceof Set ? supportedFields : null;
  const conflicts = new Set(conflictFields);
  const readFieldMap = (map, fieldId) => map instanceof Map ? map.get(fieldId) : map?.[fieldId];
  const instrumentRef = row.instrumentRef || createInstrumentRef(row);
  const observations = [];
  const readiness = {};
  // KR, INTL (Tokyo/Taipei, judged on their own local session) or US.
  const symbol = String(row.sym || row.symbol || '');
  const listingMarket = /\.(KS|KQ)$/i.test(symbol) || row.market === 'KR' ? 'KR'
    : String(row.listingMarket || '').toUpperCase() === 'INTL' || listingMarketOfSymbol(symbol) === 'INTL' ? 'INTL' : 'US';
  const sessionTimeZone = listingMarket === 'INTL' ? (row.factorSessionTimezone || timeZoneForSymbol(symbol)) : null;
  for (const definition of registry.fields) {
    const value = rowValue(row, definition);
    const context = fieldObservationContext(row, definition);
    const observedAt = context.observedAt;
    const filedAt = context.filedAt || null;
    const fetchedAt = context.fetchedAt || null;
    const fieldSourceId = context.sourceId || sourceId;
    const fieldRevisionId = context.revisionId || revisionId;
    const fieldRights = readFieldMap(rightsByField, definition.fieldId) || 'UNKNOWN';
    const fieldSourceKind = readFieldMap(sourceKindByField, definition.fieldId) || sourceKind;
    const status = classifyFieldStatus({
      value,
      observedAt,
      now,
      freshnessBudgetMs: definition.freshnessBudgetMs,
      cadence: definition.cadence,
      market: listingMarket,
      timeZone: sessionTimeZone,
      supported: supported ? supported.has(definition.fieldId) : !row._unsupportedFields?.includes?.(definition.fieldId),
      rights: fieldRights,
      conflict: conflicts.has(definition.fieldId),
      sourceKind: fieldSourceKind,
      lastGood: row._lastGoodFields?.includes?.(definition.fieldId)
    });
    const observation = createObservationEnvelope({ instrumentId: instrumentRef.instrumentId, fieldId: definition.fieldId, value, unit: definition.unit, sourceId: fieldSourceId, observedAt, filedAt, fetchedAt, revisionId: fieldRevisionId, sourceKind: fieldSourceKind, rightsId: fieldRights, qualityStatus: status, allowedUse: definition.allowedUse, evidenceId: row[`${definition.rowKey}EvidenceId`] || '', note: fieldRights === 'REVIEW_REQUIRED' ? 'Public delayed research reference; redistribution rights not certified.' : '' });
    observations.push(observation);
    readiness[definition.fieldId] = Object.freeze({ status, value: value ?? null, unit: definition.unit, sourceId: fieldSourceId, sourceKind: fieldSourceKind, rightsId: fieldRights, observedAt: observation.observedAt, filedAt: observation.filedAt, fetchedAt: observation.fetchedAt, revisionId: observation.revisionId, allowedUse: observation.allowedUse, evidenceId: observation.evidenceId });
  }
  return Object.freeze({ instrumentRef, observations: Object.freeze(observations), fields: Object.freeze(readiness), coverage: summarizeFieldReadiness(readiness) });
}

export function summarizeFieldReadiness(readiness = {}) {
  const values = Object.values(readiness);
  const counts = Object.fromEntries(FIELD_STATUS.map((status) => [status, 0]));
  values.forEach((field) => { if (counts[field?.status] != null) counts[field.status] += 1; });
  const usable = counts.CURRENT + counts.DELAYED + counts.INFERRED;
  const displayable = usable + counts.STALE + counts.LAST_GOOD + counts.CONFLICT;
  return Object.freeze({ total: values.length, usable, displayable, coveragePct: values.length ? Math.round(usable / values.length * 1000) / 10 : 0, displayCoveragePct: values.length ? Math.round(displayable / values.length * 1000) / 10 : 0, counts: Object.freeze(counts) });
}

export function createScreenDefinition(input = {}) {
  const structure = definitionStructureErrors(input);
  if (structure.length) throw new Error(`SCREEN_DEFINITION_INVALID:${structure.join(',')}`);
  const definition = {
    schemaVersion: SCREENER_CONTRACT_VERSION,
    screenId: String(input.screenId || `screen-${stableHash(input)}`),
    version: Number.isInteger(input.version) && input.version > 0 ? input.version : 1,
    name: String(input.name || 'Unnamed screen'),
    objective: String(input.objective || 'research-relative-ranking'),
    horizon: String(input.horizon || 'T+21'),
    universeRef: String(input.universeRef || 'aio-screener-universe'),
    filtersAST: input.filtersAST || { type: 'and', children: [] },
    hardGates: Array.isArray(input.hardGates) ? input.hardGates : [],
    // A ranking field named twice would count twice in the average; each field is one input.
    ranking: input.ranking && typeof input.ranking === 'object'
      ? { ...input.ranking, ...(Array.isArray(input.ranking.fields) ? { fields: [...new Set(input.ranking.fields)] } : {}) }
      : { field: 'rank', direction: 'desc' },
    columns: Array.isArray(input.columns) ? [...input.columns] : ['identity.symbol', 'identity.name', 'rank'],
    requiredFields: Array.isArray(input.requiredFields) ? [...new Set(input.requiredFields.map(String))] : [],
    referenceFrameworkIds: Array.isArray(input.referenceFrameworkIds) ? [...new Set(input.referenceFrameworkIds.map(String).filter(Boolean))] : [],
    referenceConceptIds: Array.isArray(input.referenceConceptIds) ? [...new Set(input.referenceConceptIds.map(String).filter(Boolean))] : [],
    referenceQuestionIds: Array.isArray(input.referenceQuestionIds) ? [...new Set(input.referenceQuestionIds.map(String).filter(Boolean))] : [],
    referenceProcessingStages: Array.isArray(input.referenceProcessingStages) ? [...new Set(input.referenceProcessingStages.map(String).filter(Boolean))] : [],
    referenceTimeSeriesIds: Array.isArray(input.referenceTimeSeriesIds) ? [...new Set(input.referenceTimeSeriesIds.map(String).filter(Boolean))] : [],
    referenceClaimIds: Array.isArray(input.referenceClaimIds) ? [...new Set(input.referenceClaimIds.map(String).filter(Boolean))] : [],
    referenceBoundary: String(input.referenceBoundary || 'reference-only'),
    minCoverage: Number.isFinite(input.minCoverage) ? Math.max(0, Math.min(1, input.minCoverage)) : 0.8,
    nullPolicy: NULL_POLICIES.includes(input.nullPolicy) ? input.nullPolicy : 'unknown',
    regimePolicy: input.regimePolicy && typeof input.regimePolicy === 'object' ? { ...input.regimePolicy } : { mode: 'fixed', autoPromote: false },
    createdAt: iso(input.createdAt) || new Date(0).toISOString(),
    createdBy: String(input.createdBy || 'local')
  };
  // The 맞춤 조건 the table applies (custom-conditions.js ids) belong to the run: a definition carries them so the run's
  // passed set, its replay and its condition line match the table. The key is present only when there are some, so
  // every definition without them keeps its hash.
  const customConditions = customConditionList(input.customConditions);
  if (customConditions.length) definition.customConditions = customConditions;
  definition.definitionHash = stableHash({ ...definition, definitionHash: undefined });
  return immutableCopy(definition);
}

/** The key a row's verdict for one 맞춤 조건 is stored under: the condition id with its exact threshold and strictness. */
export function customConditionKey(condition) {
  return `${condition?.id || ''}|${finite(condition?.value) ?? ''}|${condition?.strict === true ? 'strict' : ''}`;
}

function customConditionList(value) {
  if (!Array.isArray(value)) return [];
  return value.filter((item) => item && typeof item === 'object' && typeof item.id === 'string' && item.id)
    .map((item) => ({ id: item.id, ...(finite(item.value) != null ? { value: Number(item.value) } : {}), ...(item.strict === true ? { strict: true } : {}) }));
}

// Logical depth (nested and/or/not nodes) is the complexity a screen has; the raw object depth only guards the input
// against runaway nesting, with room for the deepest allowed screen (an and/or level is two raw levels, a not one).
export const SCREEN_LOGICAL_DEPTH_MAX = 16;
const RAW_DEPTH_MAX = SCREEN_LOGICAL_DEPTH_MAX * 2 + 8;

function logicalDepth(node, depth = 1) {
  if (!node || typeof node !== 'object' || depth > SCREEN_LOGICAL_DEPTH_MAX) return depth;
  if (node.type === 'not') return logicalDepth(node.child, depth + 1);
  if ((node.type === 'and' || node.type === 'or') && Array.isArray(node.children)) return Math.max(depth, ...node.children.map((child) => logicalDepth(child, depth + 1)));
  return depth;
}

function definitionStructureErrors(input) {
  if ([input?.filtersAST, ...(Array.isArray(input?.hardGates) ? input.hardGates : [])].some((node) => logicalDepth(node) > SCREEN_LOGICAL_DEPTH_MAX)) return ['definition_complexity_exceeded'];
  const stack = [{ value: input, depth: 0 }];
  const seen = new WeakSet();
  let count = 0;
  while (stack.length) {
    const { value, depth } = stack.pop();
    if (++count > 10000 || depth > RAW_DEPTH_MAX) return ['definition_complexity_exceeded'];
    if (typeof value === 'function' || typeof value === 'symbol' || typeof value === 'bigint' || (typeof value === 'number' && !Number.isFinite(value))) return ['definition_value_invalid'];
    if (!value || typeof value !== 'object') continue;
    if (seen.has(value)) return ['definition_shared_or_cyclic_object'];
    seen.add(value);
    for (const child of Object.values(value)) stack.push({ value: child, depth: depth + 1 });
  }
  return [];
}

function validateNode(node, path = 'filtersAST', depth = 1) {
  const errors = [];
  if (!node || typeof node !== 'object' || !SCREEN_NODE_TYPES.includes(node.type)) return [`${path}:node_invalid`];
  if (depth > SCREEN_LOGICAL_DEPTH_MAX) return ['definition_complexity_exceeded'];
  // Every node type is held to the same policy words (a group's policy is not read by the engine, but a stored
  // 'banana' must not pass as a valid screen).
  if (!NULL_POLICIES.includes(node.nullPolicy || 'unknown')) errors.push(`${path}:null_policy_invalid`);
  if (node.type === 'and' || node.type === 'or') {
    if (!Array.isArray(node.children)) errors.push(`${path}:children_missing`);
    if (Array.isArray(node.children)) node.children.forEach((child, index) => errors.push(...validateNode(child, `${path}.${index}`, depth + 1)));
  } else if (node.type === 'not') {
    errors.push(...validateNode(node.child, `${path}.child`, depth + 1));
  } else {
    if (!node.field) errors.push(`${path}:field_missing`);
    if (node.field && !SCREENER_FIELD_REGISTRY.has(node.field) && !['rank', 'score', 'symbol', 'sym'].includes(node.field)) errors.push(`${path}:field_unknown`);
    // The engine reads `inclusive !== false`; a string "false" would silently include the bound.
    if (node.inclusive !== undefined && typeof node.inclusive !== 'boolean') errors.push(`${path}:inclusive_invalid`);
    if (node.type === 'range' && node.min == null && node.max == null) errors.push(`${path}:range_missing`);
    if (node.type === 'range' && [node.min, node.max].some(value => value != null && finite(value) == null)) errors.push(`${path}:range_not_numeric`);
    if (node.type === 'range' && node.min != null && node.max != null && node.min > node.max) errors.push(`${path}:range_inverted`);
    if (node.type === 'enum' && (!Array.isArray(node.values) || !node.values.length)) errors.push(`${path}:values_missing`);
  }
  return errors;
}

export function validateScreenDefinition(definition) {
  const structure = definitionStructureErrors(definition);
  if (structure.length) return Object.freeze({ ok: false, errors: structure });
  const errors = [];
  if (!definition || definition.schemaVersion !== SCREENER_CONTRACT_VERSION) errors.push('schema_version_invalid');
  if (!definition?.screenId) errors.push('screen_id_missing');
  if (!Number.isInteger(definition?.version) || definition.version < 1) errors.push('version_invalid');
  if (!definition?.name) errors.push('name_missing');
  if (!OUTCOME_HORIZONS.includes(definition?.horizon)) errors.push('horizon_invalid');
  errors.push(...validateNode(definition?.filtersAST));
  if (!Array.isArray(definition?.hardGates)) errors.push('hard_gates_invalid');
  else definition.hardGates.forEach((gate, index) => errors.push(...validateNode(gate, `hardGates.${index}`)));
  const rankingFields = Array.isArray(definition?.ranking?.fields) ? definition.ranking.fields : [definition?.ranking?.field];
  rankingFields.filter(Boolean).forEach((field) => { if (!SCREENER_FIELD_REGISTRY.has(field) && !['rank', 'score', 'symbol', 'sym'].includes(field)) errors.push(`ranking_field_unknown:${field}`); });
  if (!rankingFields.length || rankingFields.some(field => !field)) errors.push('ranking_field_missing');
  if (new Set(rankingFields).size !== rankingFields.length) errors.push('ranking_field_duplicate');
  if (definition?.customConditions !== undefined && (!Array.isArray(definition.customConditions)
    || JSON.stringify(customConditionList(definition.customConditions)) !== JSON.stringify(definition.customConditions))) errors.push('custom_conditions_invalid');
  const units = rankingFields.map(field => ['rank', 'score'].includes(field) ? 'score' : SCREENER_FIELD_REGISTRY.get(field)?.unit);
  if (new Set(units).size > 1) errors.push('ranking_units_incompatible');
  if (rankingFields.some(field => !['rank', 'score'].includes(field) && SCREENER_FIELD_REGISTRY.get(field)?.type !== 'number')) errors.push('ranking_field_not_numeric');
  if (!Array.isArray(definition?.requiredFields)) errors.push('required_fields_invalid');
  else definition.requiredFields.forEach((field) => { if (!SCREENER_FIELD_REGISTRY.has(field)) errors.push(`required_field_unknown:${field}`); });
  if (!Array.isArray(definition?.referenceFrameworkIds)) errors.push('reference_framework_ids_invalid');
  if (!Array.isArray(definition?.referenceConceptIds)) errors.push('reference_concept_ids_invalid');
  if (!Array.isArray(definition?.referenceQuestionIds)) errors.push('reference_question_ids_invalid');
  if (!Array.isArray(definition?.referenceProcessingStages)) errors.push('reference_processing_stages_invalid');
  if (!Array.isArray(definition?.referenceTimeSeriesIds)) errors.push('reference_time_series_ids_invalid');
  if (!Array.isArray(definition?.referenceClaimIds)) errors.push('reference_claim_ids_invalid');
  if (definition?.referenceBoundary !== 'reference-only') errors.push('reference_boundary_invalid');
  if (!['asc', 'desc'].includes(definition?.ranking?.direction)) errors.push('ranking_direction_invalid');
  if (finite(definition?.minCoverage) == null || definition.minCoverage < 0 || definition.minCoverage > 1) errors.push('min_coverage_invalid');
  if (definition?.definitionHash && definition.definitionHash !== stableHash({ ...definition, definitionHash: undefined })) errors.push('definition_hash_mismatch');
  return Object.freeze({ ok: errors.length === 0, errors: [...new Set(errors)] });
}

export function createRankExplanation(input = {}) {
  return Object.freeze({
    instrumentId: String(input.instrumentId || ''),
    totalScore: finite(input.totalScore),
    contributions: Object.freeze({ ...(input.contributions || {}) }),
    passedGates: Object.freeze(Array.isArray(input.passedGates) ? [...input.passedGates] : []),
    failedGates: Object.freeze(Array.isArray(input.failedGates) ? [...input.failedGates] : []),
    missingEvidence: Object.freeze(Array.isArray(input.missingEvidence) ? [...input.missingEvidence] : []),
    contraryEvidence: Object.freeze(Array.isArray(input.contraryEvidence) ? [...input.contraryEvidence] : []),
    factorPeers: Object.freeze({ ...(input.factorPeers || {}) }),
    confidence: finite(input.confidence),
    status: input.status || (input.missingEvidence?.length ? 'unavailable' : 'explained')
  });
}

export function createScreenRun(input = {}) {
  const run = {
    schemaVersion: SCREENER_CONTRACT_VERSION,
    runId: String(input.runId || `run-${stableHash(input)}`),
    screenId: String(input.screenId || ''),
    screenVersion: Number(input.screenVersion || 1),
    definitionHash: String(input.definitionHash || ''),
    snapshotId: String(input.snapshotId || ''),
    startedAt: iso(input.startedAt) || new Date(0).toISOString(),
    completedAt: iso(input.completedAt) || null,
    status: RUN_STATUSES.includes(input.status) ? input.status : 'unavailable',
    eligibleCount: Number.isInteger(input.eligibleCount) ? input.eligibleCount : 0,
    rowCount: Number.isInteger(input.rowCount) ? input.rowCount : (input.passed || 0) + (input.rejected || 0) + (input.unavailable || 0),
    passed: Number.isInteger(input.passed) ? input.passed : 0,
    rejected: Number.isInteger(input.rejected) ? input.rejected : 0,
    unavailable: Number.isInteger(input.unavailable) ? input.unavailable : 0,
    providerSet: Object.freeze(Array.isArray(input.providerSet) ? [...input.providerSet] : []),
    engineVersion: String(input.engineVersion || 'screen-engine.v1'),
    // Input identity separated from the observation set. Present on new runs
    // only — legacy (screen-engine.v5) records keep their original shape byte-for-byte so
    // their stored identity and result stay replayable under their legacy semantics.
    ...(input.calculationInputId ? { calculationInputId: String(input.calculationInputId) } : {}),
    ...(input.factorInputPolicy ? { factorInputPolicy: String(input.factorInputPolicy) } : {}),
    explanationsHash: String(input.explanationsHash || ''),
    resultHash: String(input.resultHash || ''),
    allowedUse: 'research-relative-ranking-only'
  };
  return Object.freeze(run);
}

export function validateScreenRun(run) {
  const errors = [];
  for (const field of ['runId', 'screenId', 'definitionHash', 'snapshotId', 'engineVersion']) if (!run?.[field]) errors.push(`${field}_missing`);
  // Runs under the calculation-input identity contract must declare it.
  // screen-engine.v5 records predate the field and keep legacy_identity_semantics.
  if (run?.engineVersion !== 'screen-engine.v5') {
    if (!run?.calculationInputId) errors.push('calculation_input_id_missing');
    if (!run?.factorInputPolicy) errors.push('factor_input_policy_missing');
  }
  if (!RUN_STATUSES.includes(run?.status)) errors.push('status_invalid');
  for (const key of ['rowCount', 'eligibleCount', 'passed', 'rejected', 'unavailable']) if (!Number.isInteger(run?.[key]) || run[key] < 0) errors.push(`${key}_invalid`);
  if (run?.passed + run?.rejected + run?.unavailable !== run?.rowCount) errors.push('counts_do_not_match_rows');
  if (run?.passed > run?.eligibleCount || run?.eligibleCount > run?.rowCount) errors.push('eligible_count_inconsistent');
  if (!run?.startedAt || !iso(run.startedAt)) errors.push('started_at_invalid');
  if (run?.completedAt != null && !iso(run.completedAt)) errors.push('completed_at_invalid');
  if (run?.completedAt && Date.parse(run.completedAt) < Date.parse(run.startedAt)) errors.push('completion_before_start');
  // The status is a reading of the counts: 'completed' has no unjudged row, 'unavailable' judged none, 'partial' sits
  // between ('blocked' is a coverage verdict and holds with any counts).
  const judged = run?.passed + run?.rejected;
  if ((run?.status === 'completed' && run.unavailable > 0) || (run?.status === 'unavailable' && judged > 0)
    || (run?.status === 'partial' && !(run.unavailable > 0 && judged > 0))) errors.push('status_counts_inconsistent');
  return Object.freeze({ ok: errors.length === 0, errors });
}

export function validateFieldRegistry(registry = SCREENER_FIELD_REGISTRY) {
  const errors = [];
  const seen = new Set();
  for (const field of registry?.fields || []) {
    if (!field.fieldId || seen.has(field.fieldId)) errors.push(`field_identity:${field.fieldId || 'missing'}`);
    seen.add(field.fieldId);
    if (!field.unit || !field.rowKey && !field.fieldId.startsWith('identity.')) errors.push(`field_shape:${field.fieldId || 'missing'}`);
    if (!Array.isArray(field.supportedMarkets) || !field.supportedMarkets.includes('US') || !field.supportedMarkets.includes('KR')) errors.push(`field_market_coverage:${field.fieldId || 'missing'}`);
  }
  if ((registry?.fields?.length || 0) < 30) errors.push('field_registry_under_30');
  return Object.freeze({ ok: errors.length === 0, errors: [...new Set(errors)], size: registry?.fields?.length || 0 });
}
