// Question-intent retrieval over the user-supplied research digest (window.AIO_USER_RESEARCH_*). Reference material is
// ranked and compacted separately from LIVE, SNAPSHOT and verified evidence blocks; it never becomes market data.
// Installed with the chat (src/ai/response/chat-contracts.js).
export function installAIResearchRetrieval(window = globalThis) {
  window.AIO = window.AIO || {};
  var _AIO_AI_RETRIEVER_VERSION = 'wp-ai3.retriever.v1';
  var _AIO_AI_RETRIEVAL_QUALITY_VERSION = 'wp-ai13.retrieval-quality.v1';
  var _AIO_AI_CONTEXT_DEFAULT_TOKENS = 2400;
  var _AIO_AI_CONTEXT_MIN_TOKENS = 2000;
  var _AIO_AI_CONTEXT_MAX_TOKENS = 6000;
  var _AIO_AI_RESEARCH_PAGE_ALIASES = {
    home: 'home', briefing: 'home', macro: 'macro', fxbond: 'fxbond',
    technical: 'technical', signal: 'technical', screener: 'screener', charts: 'technical',
    ticker: 'ticker', fundamental: 'fundamental', themes: 'themes',
    'theme-detail': 'theme-detail', portfolio: 'portfolio',
    'kr-market': 'macro'
  };

  function _aioAIClampBudget(value) {
    var n = Number(value);
    if (!isFinite(n) || n <= 0) n = _AIO_AI_CONTEXT_DEFAULT_TOKENS;
    return Math.max(_AIO_AI_CONTEXT_MIN_TOKENS, Math.min(_AIO_AI_CONTEXT_MAX_TOKENS, Math.floor(n)));
  }

  function _aioAIEstimateTokens(value) {
    return Math.max(0, Math.ceil(String(value == null ? '' : value).length / 4));
  }

  function _aioAIClip(value, max) {
    var text = String(value == null ? '' : value).replace(/\s+/g, ' ').trim();
    return text.length > max ? text.slice(0, max - 1) + '…' : text;
  }

  function _aioAIWords(value) {
    var hits = String(value || '').toLowerCase().match(/[a-z0-9가-힣]{2,}/g) || [];
    return hits.filter(function(word, index) { return hits.indexOf(word) === index; });
  }

  function _aioAIResearchStore(ctxId) {
    var rawId = String(ctxId || 'home').replace(/^page-/, '');
    var key = _AIO_AI_RESEARCH_PAGE_ALIASES[rawId] || rawId;
    var modules = window.AIO_USER_RESEARCH_PAGE_MODULES || {};
    var digest = window.AIO_USER_RESEARCH_DIGEST || null;
    var module = modules[key];
    if (!module && window.AIO_IMPORTED_RESEARCH_20260618 && window.AIO_IMPORTED_RESEARCH_20260618.pageModules) {
      module = window.AIO_IMPORTED_RESEARCH_20260618.pageModules[key];
      digest = window.AIO_IMPORTED_RESEARCH_20260618;
    }
    return { key: key, module: module || null, digest: digest || {} };
  }

  function _aioAIResearchStructuredText(card) {
    var framework = card && card.framework && typeof card.framework === 'object' ? card.framework : {};
    var q = ['Q1', 'Q2', 'Q3', 'Q4', 'Q5'].map(function(key) { return framework[key] ? key + ': ' + framework[key] : ''; }).filter(Boolean);
    var observations = Array.isArray(card && card.observations) ? card.observations : [];
    var observationText = observations.slice(0, 6).map(function(row) {
      return [row.seriesKey, row.eventDate, row.reportedValue, row.unit, row.observationStatus].filter(function(value) { return value != null && value !== ''; }).join(' ');
    }).join(' | ');
    var timeSeries = card && card.referenceTimeSeries && typeof card.referenceTimeSeries === 'object' ? card.referenceTimeSeries : {};
    var checks = Array.isArray(timeSeries.nextCheck) ? timeSeries.nextCheck.join(' | ') : '';
    var tickerMap = card && card.tickerMap && typeof card.tickerMap === 'object' ? Object.keys(card.tickerMap).map(function(key) { return key + ':' + (Array.isArray(card.tickerMap[key]) ? card.tickerMap[key].join(',') : card.tickerMap[key]); }).join(' | ') : '';
    return { framework: q.join(' | '), observations: observationText, checks: checks, tickerMap: tickerMap };
  }

  function _aioAIClassifyIntent(query, ctxId) {
    var q = String(query || '').toLowerCase();
    var intent = 'education';
    var plan = null;
    try { plan = window.AIO_ARCH && typeof window.AIO_ARCH.planAIQuestion === 'function' ? window.AIO_ARCH.planAIQuestion({ query:String(query || ''), route:ctxId }) : null; } catch(_) { plan = null; }
    var canonical = (plan && plan.intent && plan.intent.intents) || [];
    if (plan && plan.intent && plan.intent.actionRequested) intent = 'action';
    else if (window._aioQuestionCue('asksEvidenceCue', q)) intent = 'evidence';
    else if (canonical.indexOf('COMPARISON') >= 0) intent = 'comparison';
    else if (plan && plan.currentSensitive) intent = 'current';
    else if (window._aioQuestionCue('asksMissingCue', q)) intent = 'missing';
    else if (canonical.indexOf('MARKET_CAUSAL') >= 0 || canonical.indexOf('EDUCATION') >= 0) intent = 'mechanism';
    var required = {
      action: ['currentEvidence', 'conditions', 'risks', 'asOf'],
      evidence: ['source', 'asOf', 'evidenceId', 'conflicts'],
      comparison: ['metric', 'asOf', 'source', 'peerScope'],
      current: ['price', 'asOf', 'source', 'trend'],
      missing: ['availability', 'asOf', 'source'],
      mechanism: ['definition', 'mechanism', 'example', 'limitations'],
      education: ['definition', 'mechanism', 'limitations']
    };
    return {
      intent: intent,
      route: _AIO_AI_RESEARCH_PAGE_ALIASES[String(ctxId || 'home').replace(/^page-/, '')] || String(ctxId || 'home'),
      requiredEvidence: Array.from(new Set((required[intent] || required.education).concat(plan && Array.isArray(plan.requiredEvidence) ? plan.requiredEvidence : []))),
      queryTerms: _aioAIWords(query)
    };
  }

  function _aioAIRetrievalSafety(card, index, digest) {
    var source = Array.isArray(card) ? card.join(' | ') : (card && typeof card === 'object' ? [
      card.documentId, card.docId, card.chunkId, card.id, card.title, card.thesis,
      card.summary, card.text, card.automationHint,
      Array.isArray(card.signals) ? card.signals.join(' | ') : card.signals,
      Array.isArray(card.risks) ? card.risks.join(' | ') : card.risks
    ].filter(function(value) { return value != null; }).join(' | ') : String(card || ''));
    var safe = window.AIO && typeof window.AIO.sanitizeAIUntrustedText === 'function'
      ? window.AIO.sanitizeAIUntrustedText(source, { maxChars: 4000 })
      : { text: source, flags: [] };
    var flags = Array.isArray(safe.flags) ? safe.flags.slice() : [];
    var poisoned = !!(card && typeof card === 'object' && card.poisoned === true) ||
      flags.some(function(flag) { return ['instruction-injection', 'encoded-payload', 'hidden-unicode'].indexOf(flag) >= 0; });
    var retracted = !!(card && typeof card === 'object' && (card.retracted === true || String(card.status || '').toLowerCase() === 'retracted'));
    var superseded = !!(card && typeof card === 'object' && (card.superseded === true || String(card.status || '').toLowerCase() === 'superseded'));
    var explicitQuarantine = !!(card && typeof card === 'object' && card.quarantined === true);
    var reasons = [];
    if (poisoned) reasons.push('poisoned-content');
    if (retracted) reasons.push('retracted');
    if (superseded) reasons.push('superseded');
    if (explicitQuarantine) reasons.push('explicit-quarantine');
    var object = card && typeof card === 'object' ? card : {};
    return {
      documentId: String(object.documentId || object.docId || object.id || 'reference-' + index).slice(0, 120),
      chunkId: String(object.chunkId || object.chunk || 'chunk-' + index).slice(0, 120),
      documentVersion: String(object.documentVersion || object.version || 'v1').slice(0, 40),
      publishedAt: object.publishedAt || object.pubDate || object.asOf || (digest && (digest.generatedAt || digest.asOf)) || null,
      sourceTier: String(object.sourceTier || object.sourceKind || 'REFERENCE').slice(0, 40),
      text: safe.text,
      flags: flags,
      poisoned: poisoned,
      retracted: retracted,
      superseded: superseded,
      quarantined: poisoned || retracted || superseded || explicitQuarantine,
      quarantineReason: reasons.join(',') || null
    };
  }

  function _aioAINormalizeResearchCard(card, index, digest) {
    var safety = _aioAIRetrievalSafety(card, index, digest);
    if (Array.isArray(card)) {
      return {
        id: _aioAIClip(card[0] || 'reference-' + index, 80),
        title: _aioAIClip(card[0] || 'Reference', 120),
        thesis: _aioAIClip(card[1] || '', 320),
        signals: [], risks: [], automationHint: '', categories: [], url: '', index: index,
        sourceKind: 'REFERENCE', asOf: (digest && (digest.generatedAt || digest.asOf)) || null, publishedAt: (digest && (digest.generatedAt || digest.asOf)) || null,
        documentId: safety.documentId, chunkId: safety.chunkId, documentVersion: safety.documentVersion,
        publishedAt: safety.publishedAt, sourceTier: safety.sourceTier, text: safety.text,
        safetyFlags: safety.flags, poisoned: safety.poisoned, retracted: safety.retracted,
        superseded: safety.superseded, quarantined: safety.quarantined, quarantineReason: safety.quarantineReason
      };
    }
    card = card || {};
    var structured = _aioAIResearchStructuredText(card);
    return {
      id: _aioAIClip(card.id || 'reference-' + index, 80),
      title: _aioAIClip(card.title || card.id || 'Reference', 120),
      thesis: _aioAIClip(card.thesis || '', 320),
      signals: Array.isArray(card.signals) ? card.signals.slice(0, 5).map(function(v){ return _aioAIClip(v, 100); }) : [],
      risks: Array.isArray(card.risks) ? card.risks.slice(0, 3).map(function(v){ return _aioAIClip(v, 100); }) : [],
      automationHint: _aioAIClip(card.automationHint || '', 220),
      categories: Array.isArray(card.categories) ? card.categories.slice(0, 5).map(function(v){ return _aioAIClip(v, 60); }) : [],
      url: _aioAIClip(card.url || '', 180), index: index,
      sourceKind: 'REFERENCE', asOf: card.asOf || (digest && (digest.generatedAt || digest.asOf)) || null,
      publishedAt: card.publishedAt || card.asOf || null,
      sourceTimeZone: card.sourceTimeZone || null,
      marketSession: card.marketSession || null,
      framework: structured.framework,
      observationText: structured.observations,
      nextChecks: structured.checks,
      tickerMapText: structured.tickerMap,
      documentId: safety.documentId, chunkId: safety.chunkId, documentVersion: safety.documentVersion,
      publishedAt: safety.publishedAt, sourceTier: safety.sourceTier, text: safety.text,
      safetyFlags: safety.flags, poisoned: safety.poisoned, retracted: safety.retracted,
      superseded: safety.superseded, quarantined: safety.quarantined, quarantineReason: safety.quarantineReason
    };
  }

  window.AIO.classifyAIQueryIntent = function(query, ctxId) {
    return _aioAIClassifyIntent(query, ctxId);
  };

  window.AIO.retrieveImportedResearch = function(query, ctxId, options) {
    options = options || {};
    var store = _aioAIResearchStore(ctxId);
    var cards = store.module && Array.isArray(store.module.cards) ? store.module.cards : [];
    var intent = _aioAIClassifyIntent(query || window._aioActiveAIQuery || '', store.key);
    var terms = intent.queryTerms;
    var allScored = cards.map(function(card, index) {
      var row = _aioAINormalizeResearchCard(card, index, store.digest);
      var fields = [
        { text: row.title + ' ' + row.id, weight: 8 },
        { text: row.thesis, weight: 4 },
        { text: row.automationHint, weight: 3 },
        { text: row.signals.concat(row.risks, row.categories).join(' '), weight: 2 },
        { text: [row.framework, row.observationText, row.nextChecks, row.tickerMapText, row.marketSession].join(' '), weight: 3 }
      ];
      var score = 0;
      terms.forEach(function(term) {
        fields.forEach(function(field) { if (field.text.toLowerCase().indexOf(term) >= 0) score += field.weight; });
      });
      if (!terms.length) score = 0;
      row.score = score;
      return row;
    }).sort(function(a, b) { return b.score - a.score || a.index - b.index; });
    var scored = allScored.filter(function(row) { return row.quarantined !== true; });
    var requestedTopK = Number(options.topK);
    if (!isFinite(requestedTopK) || requestedTopK <= 0) requestedTopK = 4;
    var topK = Math.max(1, Math.min(6, Math.floor(requestedTopK)));
    return {
      retrieverVersion: _AIO_AI_RETRIEVER_VERSION,
      route: store.key,
      intent: intent.intent,
      requiredEvidence: intent.requiredEvidence,
      queryTerms: terms,
      candidateCount: scored.length,
      quarantinedCount: allScored.length - scored.length,
      items: scored.slice(0, topK),
      asOf: (store.digest && (store.digest.generatedAt || store.digest.asOf)) || null,
      sourceKind: 'REFERENCE'
    };
  };

  // The in-memory retrieval index (AIO.indexAIRetrievalDocuments / getAIRetrievalDocumentIndex /
  // quarantineAIRetrievalDocument) is gone — only tests wrote or read it. Product retrieval applies
  // _aioAIRetrievalSafety per card inside AIO.retrieveImportedResearch.

  window.AIO.compactAIContext = function(text, options) {
    options = options || {};
    var raw = String(text == null ? '' : text);
    var budgetTokens = _aioAIClampBudget(options.budgetTokens);
    var limit = budgetTokens * 4;
    if (raw.length <= limit) {
      return { text: raw, trimmed: false, budgetTokens: budgetTokens, estimatedInputTokens: _aioAIEstimateTokens(raw) };
    }
    var markers = Array.isArray(options.requiredMarkers) ? options.requiredMarkers : [
      '[AIO AI retrieval contract', 'requiredEvidence=', 'sourceKind policy=REFERENCE', 'Rule:'
    ];
    var trimNote = '[AIO AI retrieval trim] deterministic line trim applied; use only retained evidence and disclose omissions.';
    var maxBody = Math.max(20, limit - trimNote.length - 1);
    var lines = raw.split('\n');
    var selected = [];
    markers.forEach(function(marker) {
      lines.forEach(function(line) {
        if (line.indexOf(marker) >= 0 && selected.indexOf(line) < 0) selected.push(line);
      });
    });
    lines.forEach(function(line) { if (selected.indexOf(line) < 0) selected.push(line); });
    var out = [];
    var used = 0;
    selected.some(function(line) {
      var next = (out.length ? '\n' : '') + line;
      if (used + next.length > maxBody) {
        if (!out.length) out.push(_aioAIClip(line, maxBody));
        return true;
      }
      out.push(line);
      used += next.length;
      return false;
    });
    var compacted = out.join('\n') + '\n' + trimNote;
    if (compacted.length > limit) compacted = compacted.slice(0, limit);
    return { text: compacted, trimmed: true, budgetTokens: budgetTokens, estimatedInputTokens: _aioAIEstimateTokens(compacted) };
  };

  window.AIO.buildAIRetrievalContext = function(query, ctxId, options) {
    options = options || {};
    var retrieval = window.AIO.retrieveImportedResearch(query, ctxId, options);
    var budgetTokens = _aioAIClampBudget(options.budgetTokens);
    var lines = [
      '',
      '[AIO AI retrieval contract v1]',
      'retrieverVersion=' + _AIO_AI_RETRIEVER_VERSION + ' intent=' + retrieval.intent + ' route=' + retrieval.route + ' budgetTokens=' + budgetTokens,
      'requiredEvidence=' + retrieval.requiredEvidence.join(',') + ' sourceKind policy=REFERENCE',
      'Reference material is a durable framework only. It is not LIVE, SNAPSHOT, or verified market evidence.',
      '[User supplied research digest | sourceKind=REFERENCE | asOf=' + retrieval.asOf + ']',
      'page=' + retrieval.route + ' | topK=' + retrieval.items.length + ' | candidates=' + retrieval.candidateCount
    ];
    retrieval.items.forEach(function(item) {
      lines.push('- refId=' + item.id + ' | title=' + item.title + ' | sourceKind=REFERENCE | asOf=' + item.asOf + ' | score=' + item.score);
      if (item.publishedAt || item.marketSession) lines.push('  time=' + (item.publishedAt || item.asOf || 'unknown') + ' | timezone=' + (item.sourceTimeZone || 'unknown') + ' | session=' + (item.marketSession || 'unknown'));
      if (item.thesis) lines.push('  thesis=' + item.thesis);
      if (item.signals.length) lines.push('  signals=' + item.signals.join(' | '));
      if (item.risks.length) lines.push('  risks=' + item.risks.join(' | '));
      if (item.framework) lines.push('  framework=' + item.framework);
      if (item.observationText) lines.push('  reportedObservations=' + item.observationText);
      if (item.nextChecks) lines.push('  nextChecks=' + item.nextChecks);
      if (item.tickerMapText) lines.push('  tickerMap=' + item.tickerMapText);
      if (item.automationHint) lines.push('  automationHint=' + item.automationHint);
    });
    lines.push('Rule: use this as a decision framework and UI pattern only. For current prices, fundamentals, macro numbers, or trade decisions, cite only LIVE/SNAPSHOT/verified data blocks injected separately.');
    var compacted = window.AIO.compactAIContext(lines.join('\n'), {
      budgetTokens: budgetTokens,
      requiredMarkers: ['[AIO AI retrieval contract', 'requiredEvidence=', 'sourceKind policy=REFERENCE', 'Rule:']
    });
    var requiredPresent = retrieval.requiredEvidence.filter(function(key) { return compacted.text.indexOf(key) >= 0; });
    var audit = {
      retrieverVersion: _AIO_AI_RETRIEVER_VERSION,
      intent: retrieval.intent,
      route: retrieval.route,
      requiredEvidence: retrieval.requiredEvidence,
      requiredEvidenceRecall: retrieval.requiredEvidence.length ? requiredPresent.length / retrieval.requiredEvidence.length : 1,
      candidateCount: retrieval.candidateCount,
      referenceCount: retrieval.items.length,
      topK: retrieval.items.length,
      sourceKind: 'REFERENCE',
      asOf: retrieval.asOf,
      budgetTokens: compacted.budgetTokens,
      estimatedInputTokens: compacted.estimatedInputTokens,
      trimmed: compacted.trimmed,
      costMeasurement: { unit: 'input-token-estimate', estimator: 'chars/4', targetErrorPct: 10 }
    };
    window._aioLastAIRetrievalAudit = audit;
    return compacted.text;
  };

  window.AIO.getAIRetrievalAudit = function() {
    return window._aioLastAIRetrievalAudit ? JSON.parse(JSON.stringify(window._aioLastAIRetrievalAudit)) : null;
  };

  window.AIO.recordAIContextBudget = function(text, options) {
    options = options || {};
    var budgetTokens = _aioAIClampBudget(options.budgetTokens);
    var sample = {
      entrypoint: options.entrypoint || 'unknown',
      ctxId: options.ctxId || null,
      intent: options.intent || null,
      budgetTokens: budgetTokens,
      estimatedInputTokens: _aioAIEstimateTokens(text),
      overBudget: _aioAIEstimateTokens(text) > budgetTokens,
      recordedAt: new Date().toISOString(),
      costMeasurement: { unit: 'input-token-estimate', estimator: 'chars/4', targetErrorPct: 10 }
    };
    var stats = window._aioAIContextBudgetStats = window._aioAIContextBudgetStats || { samples: [] };
    stats.samples.push(sample.estimatedInputTokens);
    if (stats.samples.length > 200) stats.samples.splice(0, stats.samples.length - 200);
    var sorted = stats.samples.slice().sort(function(a, b) { return a - b; });
    stats.count = sorted.length;
    stats.p95InputTokens = sorted[Math.max(0, Math.ceil(sorted.length * 0.95) - 1)];
    stats.latestInputTokens = sample.estimatedInputTokens;
    sample.p95InputTokens = stats.p95InputTokens;
    return sample;
  };

  window.AIO.AI_RETRIEVER_VERSION = _AIO_AI_RETRIEVER_VERSION;
  // The retrieval-quality audit (js/aio-qa-audits.js) and the retrieval-safety test read these.
  window.AIO.aiContracts = Object.assign(window.AIO.aiContracts || {}, { RETRIEVAL_QUALITY_VERSION: _AIO_AI_RETRIEVAL_QUALITY_VERSION, retrievalSafety: _aioAIRetrievalSafety });
}
