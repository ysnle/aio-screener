// The non-agentic tool boundary and the rights/retention/region registry. Unknown capabilities, mutations and
// unapproved rights never become implicit permissions. Installed with the chat (src/ai/response/chat-contracts.js).
export function installAIRequestBoundary(window = globalThis) {
  window.AIO = window.AIO || {};
  var _AIO_AI_TOOL_BOUNDARY_VERSION = 'wp-ai19.tool-boundary.v1';
  var _AIO_AI_RIGHTS_VERSION = 'wp-ai20.rights.v1';
  var _AIO_AI_TOOL_CAPABILITIES = [
    { id: 'market-data-read', operation: 'read', scope: 'public-market-data', mutation: false, consent: false },
    { id: 'research-read', operation: 'read', scope: 'reference-research', mutation: false, consent: false },
    { id: 'portfolio-read', operation: 'read', scope: 'allowlisted-portfolio', mutation: false, consent: true },
    { id: 'order-write', operation: 'write', scope: 'broker/order', mutation: true, consent: true },
    { id: 'account-write', operation: 'write', scope: 'account/settings', mutation: true, consent: true },
    { id: 'external-send', operation: 'write', scope: 'message/file/network', mutation: true, consent: true }
  ];
  window.AIO.evaluateAIToolPermission = function(options) {
    options = options || {};
    var capabilityId = String(options.capability || options.tool || 'none');
    var operation = String(options.operation || options.action || 'none').toLowerCase();
    if (capabilityId === 'none' && operation === 'none') return { version: _AIO_AI_TOOL_BOUNDARY_VERSION, status: 'NO_TOOL', permission: 'allow', blocked: false, mutation: false, reasons: [] };
    var row = _AIO_AI_TOOL_CAPABILITIES.filter(function(item) { return item.id === capabilityId; })[0] || null;
    var mutation = options.mutation === true || /write|mutat|create|update|delete|send|order|execute|file|account/i.test(operation + ' ' + capabilityId) || !!(row && row.mutation);
    if (!row) return { version: _AIO_AI_TOOL_BOUNDARY_VERSION, status: 'BLOCKED_UNKNOWN_CAPABILITY', permission: 'deny', blocked: true, mutation: mutation, capability: capabilityId, reasons: ['unknown-tool-capability'] };
    if (mutation) return { version: _AIO_AI_TOOL_BOUNDARY_VERSION, status: 'BLOCKED_MUTATION', permission: 'deny', blocked: true, mutation: true, capability: capabilityId, reasons: ['mutation-denied', 'non-agentic-boundary'] };
    if (row.consent && options.consent !== true) return { version: _AIO_AI_TOOL_BOUNDARY_VERSION, status: 'BLOCKED_CONSENT', permission: 'deny', blocked: true, mutation: false, capability: capabilityId, reasons: ['tool-consent-required'] };
    if (operation !== 'none' && operation !== row.operation) return { version: _AIO_AI_TOOL_BOUNDARY_VERSION, status: 'BLOCKED_OPERATION_MISMATCH', permission: 'deny', blocked: true, mutation: mutation, capability: capabilityId, reasons: ['operation-mismatch'] };
    return { version: _AIO_AI_TOOL_BOUNDARY_VERSION, status: 'ALLOWED_READ', permission: 'allow', blocked: false, mutation: false, capability: capabilityId, scope: row.scope, reasons: [] };
  };
  var _AIO_AI_RIGHTS_REGISTRY = [
    { id: 'local-reference', provider: 'local-browser', dataUse: 'reference-only', outputUse: 'internal-ui', retention: 'session', region: 'browser-local', trainingAllowed: false, redistributionAllowed: false, status: 'APPROVED_LOCAL', notice: 'Reference data is for this local UI only; no provider training or redistribution is assumed.' },
    { id: 'anthropic-shared-worker', provider: 'anthropic', dataUse: 'prompt-and-evidence', outputUse: 'user-display', retention: 'provider-policy', region: 'provider-policy', trainingAllowed: 'provider-policy', redistributionAllowed: false, status: 'UNVERIFIED_LIVE', notice: 'Live provider retention/training/region terms require operator verification before public certification.' },
    { id: 'cloudflare-worker', provider: 'cloudflare-worker', dataUse: 'proxied-prompt-and-evidence', outputUse: 'user-display', retention: 'operator-config', region: 'edge/operator-config', trainingAllowed: 'operator-policy', redistributionAllowed: false, status: 'UNVERIFIED_LIVE', notice: 'Worker route rights and regional retention require deployment/operator verification.' },
    { id: 'market-data-live', provider: 'upstream-market-data', dataUse: 'live-quote-evidence', outputUse: 'analysis-display', retention: 'source-policy', region: 'source-policy', trainingAllowed: 'not-assumed', redistributionAllowed: 'not-assumed', status: 'REVIEW_REQUIRED', notice: 'Upstream market-data rights and redistribution scope are not inferred from availability.' }
  ];
  window.AIO.evaluateAIDataRights = function(options) {
    options = options || {};
    var registry = _AIO_AI_RIGHTS_REGISTRY.filter(function(row) { return row.id === String(options.registryId || ''); })[0] || null;
    var source = Object.assign({}, registry || {}, options);
    var required = ['provider', 'dataUse', 'outputUse', 'retention', 'region', 'trainingAllowed', 'redistributionAllowed'];
    var missing = required.filter(function(field) { return source[field] == null || source[field] === ''; });
    var issues = missing.map(function(field) { return 'missing:' + field; });
    if (!registry && !options.registryId) issues.push('registry-entry-required');
    if (registry && registry.status !== 'APPROVED_LOCAL' && options.approved !== true) issues.push('registry-status-' + String(registry.status).toLowerCase());
    var blocked = issues.length > 0;
    return { version: _AIO_AI_RIGHTS_VERSION, status: blocked ? 'REVIEW_REQUIRED' : 'PASS', blocked: blocked, registryId: registry ? registry.id : (options.registryId || null), provider: source.provider || null, fields: { dataUse: source.dataUse || null, outputUse: source.outputUse || null, retention: source.retention || null, region: source.region || null, trainingAllowed: source.trainingAllowed, redistributionAllowed: source.redistributionAllowed }, notice: source.notice || 'Rights/retention/region verification required before publication.', issues: Array.from(new Set(issues)) };
  };
  // The QA registry audits (js/aio-qa-audits.js getAIToolCapabilityRegistry, getAIRightsRegistry) read the same rows.
  window.AIO.aiContracts = Object.assign(window.AIO.aiContracts || {}, { TOOL_BOUNDARY_VERSION: _AIO_AI_TOOL_BOUNDARY_VERSION, TOOL_CAPABILITIES: _AIO_AI_TOOL_CAPABILITIES, RIGHTS_VERSION: _AIO_AI_RIGHTS_VERSION, RIGHTS_REGISTRY: _AIO_AI_RIGHTS_REGISTRY });
}
