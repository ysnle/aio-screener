// Per-request records of the chat: SLO samples, the feedback sample, the conversation lifecycle (route/entity changes,
// turn ownership, cancel, late-response rejection), the replay manifest, the tenant-safe cache key, idempotency and
// stream finalization. State lives on window (_aioAISLOSamples, _aioAIIdempotency, _aioAIStreamStates). Installed with
// the chat (src/ai/response/chat-contracts.js).
export function installAIRequestRecords(window = globalThis) {
  window.AIO = window.AIO || {};
  var _AIO_AI_OPS_VERSION = 'wp-ai8.ops.v1';
  var _AIO_AI_FEEDBACK_VERSION = 'wp-ai10.feedback.v1';
  window.AIO.recordAISLOSample = function(options) {
    options = options || {};
    var sample = {
      version: _AIO_AI_OPS_VERSION,
      requestId: options.requestId || null,
      entrypoint: options.entrypoint || 'unknown',
      model: options.model || 'unknown',
      status: options.status || 'success',
      latencyMs: Number(options.latencyMs) >= 0 ? Number(options.latencyMs) : null,
      inputTokens: Number(options.inputTokens) || 0,
      outputTokens: Number(options.outputTokens) || 0,
      costUsd: isFinite(Number(options.costUsd)) && Number(options.costUsd) >= 0 ? Number(options.costUsd) : null,
      recordedAt: options.recordedAt || new Date().toISOString()
    };
    var samples = window._aioAISLOSamples = window._aioAISLOSamples || [];
    samples.push(sample);
    if (samples.length > 200) samples.splice(0, samples.length - 200);
    return sample;
  };

  window.AIO.createAIFeedbackSample = function(score, options) {
    options = options || {};
    var latest = (window._aioAiPipelineAudit || []).slice(-1)[0] || {};
    return {
      version: _AIO_AI_FEEDBACK_VERSION,
      feedbackId: options.feedbackId || ('fb-' + Date.now()),
      score: Number(score) > 0 ? 1 : -1,
      requestId: options.requestId || latest.requestId || null,
      entrypoint: options.entrypoint || latest.entrypoint || null,
      model: options.model || latest.model || null,
      promptVersion: options.promptVersion || 'shared-public-policy',
      evidenceStatus: options.evidenceStatus || latest.evidenceStatus || 'unknown',
      validatorVersion: options.validatorVersion || latest.validatorVersion || null,
      asOf: options.asOf || latest.asOf || null,
      recordedAt: new Date().toISOString()
    };
  };

  // v52.82/WP-AI11: explicit conversation lifecycle for route/entity changes,
  // turn ownership, cancel/retry, trimming, and late-response rejection.
  var _AIO_AI_CONVERSATION_VERSION = 'wp-ai11.conversation.v1';
  window.AIO.createAIConversationState = function(options) {
    options = options || {};
    var sessionId = options.sessionId || window._aioAIConversationSessionId || ('aio-session-' + Date.now());
    window._aioAIConversationSessionId = sessionId;
    return {
      version: _AIO_AI_CONVERSATION_VERSION,
      sessionId: String(sessionId),
      route: String(options.route || options.ctxId || 'home'),
      entityKey: String(options.entityKey || ''),
      turnId: 0,
      activeRequestId: null,
      phase: 'idle',
      trimAudit: null,
      updatedAt: new Date().toISOString()
    };
  };
  window.AIO.beginAIConversationTurn = function(state, options) {
    state = Object.assign({}, state || window.AIO.createAIConversationState(), options || {});
    state.turnId = (Number(state.turnId) || 0) + 1;
    state.activeRequestId = options && options.requestId ? String(options.requestId) : null;
    state.route = String((options && options.route) || state.route || 'home');
    state.entityKey = String((options && options.entityKey) || state.entityKey || '');
    state.phase = 'requested';
    state.updatedAt = new Date().toISOString();
    return state;
  };
  window.AIO.transitionAIConversationState = function(state, event, options) {
    state = Object.assign({}, state || window.AIO.createAIConversationState());
    options = options || {};
    var active = !options.requestId || !state.activeRequestId || String(options.requestId) === String(state.activeRequestId);
    if (!active && event !== 'ROUTE_CHANGE' && event !== 'ENTITY_CHANGE') return { state: state, accepted: false, reason: 'stale-request' };
    if (event === 'STREAM') state.phase = 'streaming';
    else if (event === 'COMPLETE') state.phase = 'complete';
    else if (event === 'CANCEL') state.phase = 'cancelled';
    else if (event === 'ERROR') state.phase = 'error';
    else if (event === 'ROUTE_CHANGE') { state.route = String(options.route || state.route); state.phase = 'route-changed'; state.activeRequestId = null; }
    else if (event === 'ENTITY_CHANGE') { state.entityKey = String(options.entityKey || ''); state.phase = 'entity-changed'; state.activeRequestId = null; }
    else if (event === 'TRIM') { state.trimAudit = options.trimAudit || null; state.phase = state.phase || 'active'; }
    state.updatedAt = new Date().toISOString();
    return { state: state, accepted: true, reason: null };
  };
  window.AIO.isCurrentAIResponse = function(state, options) {
    options = options || {};
    return !!state && (!options.requestId || String(state.activeRequestId || '') === String(options.requestId)) && (!options.turnId || Number(state.turnId) === Number(options.turnId)) && state.phase !== 'cancelled' && state.phase !== 'error';
  };
  // AIO.trimAIConversationContext had no product caller — the chat keeps its last 8 history rows (src/ui/chat/panel.js).

  // v52.84/WP-AI15/16: model-risk replay, release approval, tenant-safe cache
  // identity, idempotency, and stream finalization. These are metadata/state
  // contracts around the existing AI path; they never become a second answer or
  // evidence truth store.
  var _AIO_AI_MODEL_RISK_VERSION = 'wp-ai15.model-risk.v1';
  var _AIO_AI_ISOLATION_VERSION = 'wp-ai16.isolation.v1';
  function _aioAIHash(value) {
    var text;
    try { text = typeof value === 'string' ? value : JSON.stringify(value == null ? null : value); } catch(_) { text = String(value || ''); }
    return typeof window._aioEvidenceHash === 'function' ? window._aioEvidenceHash(text) : String(text.length);
  }
  window.AIO.createAIReplayManifest = function(options) {
    options = options || {};
    var request = options.request || {};
    var evidence = options.evidenceSnapshot || options.evidence || [];
    var output = options.outputText != null ? String(options.outputText) : (options.output != null ? String(options.output) : '');
    var sampling = options.sampling || {};
    return {
      version: _AIO_AI_MODEL_RISK_VERSION,
      requestId: options.requestId || request.requestId || null,
      appRevision: options.appRevision || (window.AIO && window.AIO.APP_VERSION) || (typeof APP_VERSION !== 'undefined' ? APP_VERSION : null),
      dataRevision: options.dataRevision || (window._serverDataMeta && (window._serverDataMeta.revision || window._serverDataMeta.generatedAt)) || null,
      workerRevision: options.workerRevision || window._aioWorkerRevision || null,
      modelId: options.modelId || request.lastModel || request.model || null,
      promptVersion: options.promptVersion || request.promptVersion || request.pipelineVersion || null,
      retrieverVersion: options.retrieverVersion || (window.AIO && window.AIO.AI_RETRIEVER_VERSION) || null,
      validatorVersion: options.validatorVersion || request.validatorVersion || null,
      evidenceSnapshotHash: options.evidenceSnapshotHash || _aioAIHash(evidence),
      sampling: { temperature: sampling.temperature == null ? null : Number(sampling.temperature), topP: sampling.topP == null ? null : Number(sampling.topP), maxTokens: sampling.maxTokens == null ? null : Number(sampling.maxTokens) },
      outputHash: options.outputHash || _aioAIHash(output),
      outputLength: output.length,
      status: options.status || 'sample',
      owner: options.owner || null,
      reviewer: options.reviewer || null,
      approvalId: options.approvalId || null,
      canary: options.canary === true,
      rollback: options.rollback === true,
      recordedAt: options.recordedAt || new Date().toISOString()
    };
  };
  window.AIO.recordAIReplayManifest = function(manifest) {
    // No separate store — the pipeline audit row keeps the manifest (src/ui/chat/panel.js replayManifest).
    return window.AIO.createAIReplayManifest(manifest || {});
  };
  window.AIO.buildAIIsolationCacheKey = function(options) {
    options = options || {};
    var tenant = options.tenantId || options.tenantKey || 'anonymous';
    var session = options.sessionId || options.conversationId || 'sessionless';
    return ['aio-ai-cache-v1', _aioAIHash(tenant), _aioAIHash(session), String(options.route || options.ctxId || 'home'), String(options.entityKey || 'none'), String(options.evidenceSnapshotHash || _aioAIHash(options.evidence || [])), String(options.modelId || options.model || 'unknown'), String(options.promptVersion || 'unknown'), String(options.retrieverVersion || (window.AIO && window.AIO.AI_RETRIEVER_VERSION) || 'unknown')].join('|');
  };
  window.AIO.beginAIIdempotentRequest = function(key, options) {
    options = options || {};
    var id = String(key || '');
    if (!id) return { version: _AIO_AI_ISOLATION_VERSION, status: 'blocked', blocked: true, reason: 'idempotency-key-required' };
    var rows = window._aioAIIdempotency = window._aioAIIdempotency || {};
    var existing = rows[id];
    if (existing && existing.status === 'complete') return { version: _AIO_AI_ISOLATION_VERSION, status: 'replay', blocked: false, key: id, existing: JSON.parse(JSON.stringify(existing)) };
    if (existing && existing.status === 'in_progress') return { version: _AIO_AI_ISOLATION_VERSION, status: 'duplicate-in-flight', blocked: true, key: id, existing: JSON.parse(JSON.stringify(existing)) };
    rows[id] = { key: id, status: 'in_progress', requestId: options.requestId || null, startedAt: new Date().toISOString(), attempts: (existing && existing.attempts || 0) + 1 };
    return { version: _AIO_AI_ISOLATION_VERSION, status: existing && existing.status === 'aborted' ? 'retry' : 'new', blocked: false, key: id, existing: JSON.parse(JSON.stringify(rows[id])) };
  };
  window.AIO.finalizeAIIdempotentRequest = function(key, options) {
    options = options || {};
    var id = String(key || ''), rows = window._aioAIIdempotency || {}, row = rows[id];
    if (!row) return { version: _AIO_AI_ISOLATION_VERSION, status: 'blocked', blocked: true, reason: 'idempotency-key-not-found' };
    if (row.requestId && options.requestId && String(row.requestId) !== String(options.requestId)) return { version: _AIO_AI_ISOLATION_VERSION, status: 'blocked', blocked: true, reason: 'request-owner-mismatch' };
    row.status = 'complete'; row.completedAt = new Date().toISOString(); row.responseHash = options.responseHash || _aioAIHash(options.responseText || options.result || '');
    return { version: _AIO_AI_ISOLATION_VERSION, status: 'complete', blocked: false, key: id, responseHash: row.responseHash };
  };
  window.AIO.finalizeAIStream = function(options) {
    options = options || {};
    var id = String(options.streamId || options.requestId || '');
    if (!id) return { version: _AIO_AI_ISOLATION_VERSION, status: 'blocked', blocked: true, reason: 'stream-id-required' };
    var streams = window._aioAIStreamStates = window._aioAIStreamStates || {};
    var current = streams[id] || { streamId: id, phase: 'started', chunks: 0 };
    current.chunks += Number(options.chunks || 0);
    if (options.status === 'aborted' || options.aborted === true) current.phase = 'aborted';
    else if (options.done === true || options.status === 'complete') current.phase = 'complete';
    else current.phase = 'partial';
    current.updatedAt = new Date().toISOString();
    if (options.outputText != null) current.outputHash = _aioAIHash(options.outputText);
    streams[id] = current;
    return { version: _AIO_AI_ISOLATION_VERSION, status: current.phase, blocked: false, streamId: id, chunks: current.chunks, outputHash: current.outputHash || null };
  };
  // The QA audits (js/aio-qa-audits.js getAISLOReport, replayAIResponseSample, evaluateAIModelRelease) read the same versions and hash.
  window.AIO.aiContracts = Object.assign(window.AIO.aiContracts || {}, { OPS_VERSION: _AIO_AI_OPS_VERSION, MODEL_RISK_VERSION: _AIO_AI_MODEL_RISK_VERSION, hash: _aioAIHash });
}
