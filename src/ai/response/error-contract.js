// One failure shape for every AI surface (window.AIO.normalizeAiError, window._aioNormalizeAiError, window._aioSetLastAiError).
// The shape is data only, so the Cloudflare Worker can emit it and the chat panel shows its user message and next action.
// Installed with the chat (src/ai/response/chat-contracts.js).
const HTTP_SUCCESS = /^2\d\d$/; // a 2xx status code

export function installAIErrorContract(window = globalThis) {
  window.AIO = window.AIO || {};
  function _aioNormalizeAiError(error, context) {
    context = context || {};
    var e = error || {};
    var raw = typeof e === 'string' ? e : (e.message || e.error || e.reason || 'AI 요청 실패');
    if (e && e.error && typeof e.error === 'object') raw = e.error.message || raw;
    raw = String(raw || 'AI 요청 실패');
    var status = Number(e.status || e.statusCode || context.status || 0) || 0;
    var lower = raw.toLowerCase();
    var reason = 'unknown';
    var retryable = false;
    if ((HTTP_SUCCESS.test(String(status)) || status === 0) &&/success|ok/i.test(raw) && !/error|fail/i.test(raw)) reason = 'success';
    else if (/aborterror|timeout|timed out|시간 초과|연결 시간 초과|chunk_timeout/i.test(lower)) { reason = 'timeout'; retryable = true; }
    // A used-up provider balance is a 400 saying the credit balance is too low (a 429 before the Claude API): the same notice.
    else if (status === 429 || (status === 400 && /credit balance is too low/.test(lower)) || /rate.?limit|too many|일일.*한도|호출.*한도/i.test(lower)) { reason = 'rate_limit'; retryable = true; }
    else if (status === 403 && /region|location|country|territor/i.test(lower) && !/origin|token|auth/i.test(lower)) { reason = 'regional_forbidden'; retryable = true; } // A bare 'forbidden' is not a regional block
    else if (status === 401 || (status === 403 && /origin|token|key|auth|unauthor/i.test(lower))) { reason = 'auth_or_origin'; }
    else if (status === 503 || status === 502 || status === 500 || status === 529 || /upstream|temporarily unavailable|kv|서버.*일시|서비스.*중단/i.test(lower)) { reason = 'upstream_unavailable'; retryable = true; }
    else if (/missing|미설정|키를 저장|api key|credential/i.test(lower)) { reason = 'missing_credentials'; }
    else if (/empty|빈 응답|malformed|json/i.test(lower)) { reason = 'malformed_response'; retryable = true; }
    else if (/network|fetch|failed to fetch|네트워크/i.test(lower)) { reason = 'network'; retryable = true; }
    var messages = {
      success: 'AI 요청이 완료되었습니다.',
      timeout: 'AI 응답이 시간 초과되었습니다.',
      rate_limit: 'AI 질문이 잠시 몰렸습니다.',
      regional_forbidden: '현재 네트워크 지역에서 AI 요청이 거부되었습니다.',
      auth_or_origin: 'AI 인증 또는 허용 출처 확인이 필요합니다.',
      upstream_unavailable: 'AI 서버를 일시적으로 사용할 수 없습니다.',
      missing_credentials: '공용 AI 연결이 설정되지 않았습니다.',
      malformed_response: 'AI 서버 응답을 해석하지 못했습니다.',
      network: 'AI 네트워크 연결에 실패했습니다.',
      unknown: 'AI 요청에 실패했습니다.'
    };
    var nextActions = {
      success: '결과를 확인하세요.',
      timeout: '잠시 후 다시 시도하세요.',
      rate_limit: '1분쯤 뒤 다시 보내 주세요. 화면의 숫자와 설명은 그대로 볼 수 있습니다.',
      regional_forbidden: '다시 시도하고 계속되면 운영자에게 공용 연결 확인을 요청하세요.',
      auth_or_origin: '운영자에게 공용 연결의 인증·허용 출처 확인을 요청하세요.',
      upstream_unavailable: '잠시 후 다시 시도하거나 로컬/참고용 폴백을 확인하세요.',
      missing_credentials: '운영자가 공용 AI 연결을 설정한 뒤 다시 시도하세요.',
      malformed_response: '잠시 후 다시 시도하세요.',
      network: '네트워크를 확인한 뒤 다시 시도하세요.',
      unknown: '잠시 후 다시 시도하세요.'
    };
    var result = {
      code: 'AIO_AI_' + reason.toUpperCase(),
      kind: reason,
      status: status,
      source: context.source || e.source || 'unknown',
      reason: reason,
      rawMessage: raw.slice(0, 240),
      userMessage: reason === 'rate_limit' && /daily|오늘 ai 질문|일일/.test(lower) ? '오늘 쓸 수 있는 AI 질문을 모두 썼습니다.' : reason === 'rate_limit' && /monthly|월 ai 예산/.test(lower) ? '이번 달 공용 AI 예산을 모두 썼습니다.' : (messages[reason] || messages.unknown), // B4-F11/E1-16: per-minute vs daily vs monthly
      nextAction: reason === 'rate_limit' && /daily|오늘 ai 질문|일일/.test(lower) ? '한국 시간 오전 9시에 다시 열립니다. 화면의 숫자와 설명은 그대로 볼 수 있습니다.' : reason === 'rate_limit' && /monthly|월 ai 예산/.test(lower) ? '다음 달 1일에 다시 열립니다. 화면의 숫자와 설명은 그대로 볼 수 있습니다.' : (nextActions[reason] || nextActions.unknown),
      retryable: retryable,
      referenceOnly: reason !== 'success'
    };
    result.displayMessage = result.userMessage + ' 다음 조치: ' + result.nextAction;
    return result;
  }
  window.AIO.normalizeAiError = _aioNormalizeAiError;
  window._aioNormalizeAiError = _aioNormalizeAiError;
  window._aioSetLastAiError = function(error, context) {
    var normalized = _aioNormalizeAiError(error, context);
    return normalized;
  };
}
