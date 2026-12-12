// The chat's quote evidence: one current-quote row per ticker with its price basis (window.AIO.buildAIQuoteEvidenceRow),
// the adapter that turns a chat freshness row into typed claim evidence (window.AIO.normalizeAIChatEvidenceRow, through
// window.AIO.createTypedClaim in js/aio-core.js), and the deterministic summary an automated answer falls back to.
// Installed with the chat (src/ai/response/chat-contracts.js).
import { readNumber } from '../../domain/shared/number.js';

const EPOCH_SECONDS_CEILING = 100000000000; // a smaller epoch value is in seconds, not milliseconds

export function installAIQuoteEvidence(window = globalThis) {
  window.AIO = window.AIO || {};
  // readNumber is the one missing-value rule: null, '' and whitespace are missing, never a price of 0.
  var _aioAIQuoteFinite = readNumber;

  function _aioAIQuoteObservation(value) {
    if (value == null || value === '') return null;
    var timestamp = typeof value === 'number' ? value : Date.parse(String(value));
    if (!Number.isFinite(timestamp) || timestamp <= 0) return null;
    if (timestamp < EPOCH_SECONDS_CEILING) timestamp *= 1000;
    return Number.isFinite(timestamp) ? new Date(timestamp).toISOString() : null;
  }

  function _aioAIQuoteSourceKind(source, explicitKind) {
    var explicit = String(explicitKind || '').trim().toUpperCase().replace(/[ _]+/g, '-');
    var explicitKinds = { LIVE: true, SNAPSHOT: true, 'MARKET-SNAPSHOT': true, 'LEGACY-RUNTIME': true, 'LEGACY-PROJECTION': true };
    if (explicitKinds[explicit]) return explicit;
    var raw = String(source || '').trim().toLowerCase();
    if (!raw) return 'UNKNOWN';
    if (/^market[-_:]?snapshot(?::|$)/.test(raw)) return 'MARKET-SNAPSHOT';
    if (/^(?:snapshot|data[_-]?snapshot)(?::|$)/.test(raw)) return 'SNAPSHOT';
    if (/^(?:reference|delayed):/.test(raw)) return 'SNAPSHOT';
    if (/^legacy:(?:runtime|projection)(?::|$)/.test(raw)) return raw.indexOf(':projection') >= 0 ? 'LEGACY-PROJECTION' : 'LEGACY-RUNTIME';
    if (/^(?:live|proxy):/.test(raw)) return 'LIVE';
    return 'UNKNOWN';
  }

  // v54.85/WP-AI-QUOTE: one canonical current-quote evidence tuple for both
  // chat freshness consumers, with its price basis. A quote envelope is authoritative only when its
  // observedAt and price agree with the live row. Fetch/generation timestamps
  // remain metadata and can never become the observation time.
  window.AIO.buildAIQuoteEvidenceRow = function(ticker, quote, options) {
    options = options || {};
    quote = quote || {};
    var symbol = String(ticker || quote.ticker || quote.symbol || '').trim().toUpperCase();
    var envelope = quote.quoteEnvelope && typeof quote.quoteEnvelope === 'object' ? quote.quoteEnvelope : null;
    var quotePrice = _aioAIQuoteFinite(quote.price);
    var envelopePrice = _aioAIQuoteFinite(envelope && envelope.price);
    var priceMatches = quotePrice != null && envelopePrice != null && quotePrice === envelopePrice;
    var value = priceMatches ? envelopePrice : (quotePrice != null ? quotePrice : envelopePrice);
    var observedAt = _aioAIQuoteObservation(envelope && envelope.observedAt);
    var future = !!(observedAt && Date.parse(observedAt) > Date.now() + 60000);
    var source = String((envelope && envelope.source) || '').trim();
    var sourceKind = _aioAIQuoteSourceKind(source, envelope && envelope.sourceKind);
    var currency = String((envelope && envelope.currency) || '').trim().toUpperCase();
    var unit = String((envelope && envelope.unit) || '').trim().toUpperCase();
    var truth = options.truth !== undefined ? options.truth : quote.truth;
    var truthStatus = String(truth && truth.status || 'unknown').trim().toLowerCase() || 'unknown';
    var blockers = [];
    if (!symbol) blockers.push('ticker-missing');
    if (!envelope || !observedAt) blockers.push('observation-missing');
    if (!priceMatches) blockers.push('price-envelope-mismatch');
    if (quote.observedAt && _aioAIQuoteObservation(quote.observedAt) !== observedAt) blockers.push('observation-envelope-mismatch');
    if (future) blockers.push('observation-future');
    if (!source) blockers.push('source-missing');
    if (sourceKind === 'UNKNOWN') blockers.push('source-kind-unknown');
    if (!currency || currency === 'UNKNOWN') blockers.push('currency-missing');
    if (!unit || unit === 'UNKNOWN') blockers.push('unit-missing');
    if (!truth) blockers.push('truth-missing');
    // Whether the quote may be stated now (confirmed close, or a fresh cross-checked intraday quote) is the one
    // basis rule in src/ai/time/quote-basis.js (installed with the chat); this producer only checks the quote itself.
    var basisRule = options.decideQuoteBasis || (window.AIO && window.AIO.decideQuoteBasis);
    var basis = typeof basisRule === 'function'
      ? basisRule({ symbol: symbol, price: value, observedAt: observedAt, integrityBlockers: blockers.slice(), truth: truth, now: options.now })
      : null;
    if (!basis) blockers.push('quote-basis-missing');
    var usable = blockers.length === 0 && basis.status === 'usable';
    var slug = symbol.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    var evidenceId = 'ev-chat-quote-' + (slug || 'unknown');
    return {
      schemaVersion: 'ai-quote-evidence.v1',
      evidenceId: evidenceId,
      ticker: symbol,
      symbol: symbol,
      entity: symbol,
      metric: 'price',
      key: 'price',
      value: value,
      price: value,
      unit: unit || 'UNKNOWN',
      currency: currency || 'UNKNOWN',
      scale: 'raw',
      asOf: observedAt,
      observedAt: observedAt,
      quoteAsOf: observedAt,
      fetchedAt: envelope && envelope.fetchedAt || null,
      source: source || 'UNKNOWN',
      sourceKind: sourceKind,
      truthStatus: truthStatus,
      truthIssues: truth ? (truth.issues || []).concat(truth.warnings || []) : ['truth-missing'],
      decisionUse: usable,
      status: usable ? 'verified' : (basis && basis.status === 'refresh_required' ? 'refresh_required' : 'blocked'),
      allowedUse: usable ? 'decision' : 'none',
      basis: basis ? basis.basis : 'unavailable',
      basisStatus: basis ? basis.status : 'blocked',
      basisLabel: basis ? basis.label : '',
      basisReason: basis ? basis.reason : 'quote-basis-missing',
      basisSessionDate: basis ? basis.sessionDate : null,
      basisNeedsLookup: basis ? basis.needsLookup : true,
      basisNeedsCrossCheck: basis ? basis.needsCrossCheck : true,
      hasQuote: quotePrice != null,
      hasLivePrice: quotePrice != null,
      quotePriceMatches: priceMatches,
      quoteObservationValid: !!(envelope && observedAt && priceMatches),
      blockers: blockers,
      quoteRevision: envelope && envelope.revision || null
    };
  };

  // v53.57/WP-AI2: chat freshness rows historically exposed `price` and a
  // ticker-shaped id while the claim validator consumed typed `value`/`unit`/
  // `scale` evidence. Normalize the adapter at the shared boundary so valid
  // current quote claims are not rejected merely because they came from chat.
  window.AIO.normalizeAIChatEvidenceRow = function(input) {
    input = input || {};
    var ticker = String(input.ticker || input.symbol || '').trim().toUpperCase();
    var rawValue = input.value != null ? input.value : input.price;
    var source = String(input.source || input.sourceLabel || '').trim();
    var asOf = input.asOf || input.observedAt || input.quoteAsOf || null;
    var evidenceId = String(input.evidenceId || (ticker ? 'ev-chat-quote-' + ticker.toLowerCase().replace(/[^a-z0-9]+/g, '-') : '')).slice(0, 160);
    var statusText = String(input.status || input.truthStatus || '').toLowerCase();
    var status = input.status || (/(blocked|missing|refresh_required|stale|mismatch|invalid)/.test(statusText) ? 'blocked' : (rawValue == null ? 'missing' : 'ok'));
    var metric = input.metric || input.key || input.ticker || input.symbol || '';
    var quoteLike = input.price != null || input.quoteEnvelope || String(metric).toLowerCase() === 'price';
    var unit = String(input.unit || input.units || '').trim().toUpperCase();
    var sourceKind = _aioAIQuoteSourceKind(source, input.sourceKind);
    var currency = input.currency ? String(input.currency).trim().toUpperCase() : 'UNKNOWN';
    if (quoteLike && (!asOf || !source || sourceKind === 'UNKNOWN' || !unit || unit === 'UNKNOWN' || !currency || currency === 'UNKNOWN')) status = 'blocked';
    var normalized = Object.assign({}, input, {
      metric: metric,
      entity: input.entity || input.entityId || ticker || null,
      value: rawValue,
      unit: unit || 'UNKNOWN',
      currency: currency,
      scale: input.scale || 'raw',
      direction: input.direction || 'unknown',
      asOf: asOf,
      source: source,
      sourceKind: sourceKind,
      evidenceId: evidenceId,
      status: status
    });
    var claim = window.AIO.createTypedClaim(normalized);
    return Object.assign({}, input, normalized, {
      schemaVersion: claim.schemaVersion,
      metric: claim.metric,
      value: claim.value,
      unit: claim.unit,
      scale: claim.scale,
      direction: claim.direction,
      asOf: claim.asOf,
      source: claim.source,
      sourceKind: claim.sourceKind,
      evidenceId: claim.evidenceId,
      status: claim.status,
      currentSensitive: claim.currentSensitive
    });
  };

  window.AIO.buildDeterministicEvidenceSummary = function(evidence, options) {
    options = options || {};
    var rows = Array.isArray(evidence) ? evidence : [];
    var label = String(options.label || 'Evidence summary');
    if (!rows.length) return '[' + label + '] verified evidence unavailable; no current claim is published.';
    var lines = rows.slice(0, 12).map(function(row, index) {
      var id = row && (row.evidenceId || row.id || row.ticker || row.metric) || 'row-' + (index + 1);
      var kind = row && (row.sourceKind || row.source || row.status) || 'unknown';
      var asOf = row && (row.asOf || row.quoteAsOf || row.generatedAt || row.fetchedAt) || 'unknown';
      var value = row && row.value != null ? ' value=' + String(row.value).slice(0, 80) : '';
      return '- evidenceId=' + String(id).slice(0, 80) + ' sourceKind=' + String(kind).slice(0, 40) + ' asOf=' + String(asOf).slice(0, 40) + value;
    });
    return '[' + label + ']\n' + lines.join('\n');
  };
}
