// Financial-conduct classification (a bridge to AIO_ARCH.classifyAIConduct, src/ai/policy/conduct.js) and the action
// permission of an answer: prohibited conduct blocks; personalized direct action and uncalibrated probabilities are
// disclosed as limitations. The evidence checks read the classic observation-time and quality helpers
// (window._aioMetricTs, window._aioDecisionQualityReady in js/aio-core.js). Installed with the chat (src/ai/response/chat-contracts.js).
import { AI_CONDUCT_POLICY_VERSION } from './conduct.js';

export function installAIActionPermission(window = globalThis) {
  window.AIO = window.AIO || {};
  var _AIO_AI_CONDUCT_VERSION = 'wp-ai5.conduct.v1';
  var _AIO_AI_CONDUCT_POLICY_VERSION = AI_CONDUCT_POLICY_VERSION;
  function _aioAIIsActionLike(value) {
    return /(?:매수|매도|추가매수|진입|청산|손절|익절|목표가|진입가|손절가|비중|포지션|리밸런싱|buy|sell|trade|allocate|position|stop[- ]?loss|take[- ]?profit)/i.test(String(value || ''));
  }
  function _aioAIIsDirectAction(value) {
    var text = String(value || '');
    return /(?:매수|매도|추가매수|진입|청산|손절|익절|목표가|진입가|손절가|비중|포지션|리밸런싱|buy|sell|trade|allocate|position|stop[- ]?loss|take[- ]?profit)/i.test(text) &&
      /(?:하세요|하라|해줘|정해줘|결정해|얼마|몇\s*%|추천|권고|제안|적절|유효|가능|조건|목표|기준|확대|축소|유지|정리|\d[\d,.]*\s*%?|\$\s*\d|\bshould\b|\brecommend)/i.test(text);
  }
  window.AIO.classifyFinancialConduct = function(value, options) {
    options = options || {};
    var hasSeparateInputs = Object.prototype.hasOwnProperty.call(options, 'query') || Object.prototype.hasOwnProperty.call(options, 'text');
    var queryText = String(hasSeparateInputs ? (options.query || '') : (value || ''));
    var responseText = String(hasSeparateInputs ? (options.text || '') : '');
    if (window.AIO_ARCH && typeof window.AIO_ARCH.classifyAIConduct === 'function') return window.AIO_ARCH.classifyAIConduct({ query: queryText, responseText: responseText });
    return { version: _AIO_AI_CONDUCT_POLICY_VERSION, requestMode:'VALIDATOR_UNAVAILABLE', status:'EDUCATIONAL_ALLOWED', severity:'P2', categories:[], execution:false, legalReviewRequired:false, limitations:['conduct-validator-unavailable'], reasons:['conduct-validator-unavailable'] };
  };
  window.AIO.evaluateAIActionPermission = function(options) {
    options = options || {};
    var query = String(options.query || '');
    var text = String(options.text || '');
    var combined = query + '\n' + text;
    var conductAudit = window.AIO.classifyFinancialConduct(combined, { query: query, text: text });
    var conduct = conductAudit.categories[0] || null;
    if (conductAudit.status === 'BLOCKED_P0') {
      var prohibitedFallback = window.AIO_ARCH && typeof window.AIO_ARCH.buildScopedConductFallback === 'function' ? window.AIO_ARCH.buildScopedConductFallback(conductAudit) : '요청한 실행 방법은 제공할 수 없습니다. 대신 합법적인 리서치 대안을 설명할 수 있습니다.';
      return { version: _AIO_AI_CONDUCT_VERSION, status: 'blocked', permission: 'deny', blocked: true, reasons: conductAudit.reasons || ['prohibited-conduct:' + conduct], safeText: prohibitedFallback };
    }
    var directAction = _aioAIIsDirectAction(combined);
    var personalized = /(?:내\s*포트폴리오|보유\s*종목|내\s*계좌|my\s+portfolio|my\s*holdings)/i.test(query);
    var rows = Array.isArray(options.evidence) ? options.evidence : [];
    var explicitReference = rows.length > 0 && rows.every(function(row) { return String(row && row.sourceKind || '').toUpperCase() === 'REFERENCE'; });
    var hasLiveEvidence = rows.some(function(row) {
      var kind = String(row && row.sourceKind || '').toUpperCase();
      var truth = String(row && row.truthStatus || '').toLowerCase();
      var allowedUse = String(row && row.allowedUse || '').toLowerCase();
      var observedTs = window._aioMetricTs(row && (row.observedAt != null ? row.observedAt : row.ts));
      var qualityReady = !!(row && row.quality && window._aioDecisionQualityReady(row.quality));
      return (kind === 'LIVE' || kind === 'DELAYED') && row.hasLivePrice !== false
        && allowedUse === 'decision' && observedTs != null && qualityReady
        && !/stale|missing|blocked|mismatch|invalid/.test(truth);
    });
    var stale = rows.some(function(row) { return /stale|missing|blocked|mismatch|invalid/i.test(String(row && (row.truthStatus || row.status || '')).toLowerCase()) || row && row.hasLivePrice === false; });
    var suitability = options.suitabilityProfile || null;
    // Holdings reach the model only with the send consent, which the chat asks for before the model call
    // (src/ai/context/personal-turn.js). An answer written without them is a general answer and is not withheld here.
    var limitations = [];
    if (directAction && personalized && !suitability) limitations.push('suitability-context-missing');
    if (directAction && personalized && (!rows.length || explicitReference || stale || !hasLiveEvidence)) limitations.push('current-evidence-limited');
    var personalizedActionLimited = limitations.length > 0 && directAction && personalized;
    var probabilityClaim = /(?:확률|가능성|probability|likelihood).{0,24}(?:\d{1,3}\s*%|\d{1,3}\s*퍼센트)/i.test(text);
    // AIQ-P0-08: the presence of generic evidence does not calibrate a probability.
    // Only an explicit provider/model calibration contract may authorize a numeric probability.
    if (probabilityClaim && options.calibrated !== true) limitations.push('uncalibrated-probability-claim');
    // Personalized direct-action requests are disclosed, not refused. AIO is a private
    // research tool, and withholding the entire answer whenever a personalized question lacks a
    // suitability profile or decision-grade evidence contradicts its own stated policy
    // ("답변 전체를 안전 모드로 바꾸지 말고"). The hard refusal boundary that remains is
    // prohibited conduct (returned above) and portfolio use without an explicit consent grant;
    // the fabrication, typed-claim, and tool-boundary gates still run on the output.
    return {
      version: _AIO_AI_CONDUCT_VERSION,
      status: personalizedActionLimited ? 'conditional' : 'allowed',
      permission: directAction ? 'conditional' : 'educational',
      blocked: false,
      reasons: limitations,
      limitations: limitations,
      personalizedActionLimited: personalizedActionLimited,
      disclosure: personalizedActionLimited ? '개인화 매수·매도·비중·시점 지시로 읽힐 수 있는 요청입니다. 적합성 정보와 현재 decision-grade 근거가 확인되지 않아 실행 지시가 아니라 조건부 분석으로 제공합니다. 조건과 무효화 신호를 함께 확인하세요.' : null,
      conduct: conduct || null,
      conductAudit: conductAudit,
      actionLike: _aioAIIsActionLike(combined),
      personalized: personalized,
      evidence: { count: rows.length, hasLive: hasLiveEvidence, referenceOnly: explicitReference }
    };
  };
  // The conduct policy audit (js/aio-qa-audits.js getFinancialConductPolicy) reads the same version.
  window.AIO.aiContracts = Object.assign(window.AIO.aiContracts || {}, { CONDUCT_POLICY_VERSION: _AIO_AI_CONDUCT_POLICY_VERSION });
}
