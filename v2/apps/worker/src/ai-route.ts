import {
  AiRequestContextSchema,
  AiResponseEnvelopeSchema,
  type AiBudgetStatus,
  type AiRequestContext,
} from '@aio/contracts';
import { verifyAiProse } from '@aio/domain';
import {
  AI_API_VERSION,
  AI_MAX_OUTPUT_TOKENS_LIMIT,
  AI_MODEL,
  AI_REQUEST_MAX_BYTES,
  AI_UPSTREAM_URL,
  aiBudgetMode,
  aiDailyBackstops,
  aiMonthlyBudgetMicroUsd,
  prepareAiBudget,
  quotaInteger,
  verifiedAiCharge,
  type PreparedAiBudget,
} from './budget';
import type { DurableObjectStubLike, WorkerEnv } from './env';
import {
  AI_HEADERS,
  BoundedBodyError,
  SECURITY_HEADERS,
  constantTimeTokenEquals,
  deriveClientKey,
  enforceRateLimit,
  errorResponse,
  getCorsHeaders,
  isPlainRecord,
  jsonResponse,
  matchesStrongToken,
  nextUtcDayStartMs,
  readBoundedBody,
  resolveAllowedOrigin,
} from './http';
import {
  AI_AUTOMATION_DAILY_CAP_DEFAULT,
  AI_DAILY_CAP_DEFAULT,
  AI_PER_CLIENT_DAILY_CAP_DEFAULT,
  AI_PER_CLIENT_DAILY_CAP_MAX,
  getQuotaStub,
  type ReserveResponse,
} from './quota-do';
import { createAiReceiptObserver } from './receipt';

const AI_RATE_LIMIT_PER_MINUTE = 20;
const AI_DEADLINE_MS = 60_000;
const AI_LONG_DEADLINE_MS = 120_000;
const AI_DEEP_DEADLINE_MS = 180_000;

const aiRateLimitMap = new Map<string, { count: number; resetTime: number }>();
const budgetRateLimitMap = new Map<string, { count: number; resetTime: number }>();
let budgetMemo: { dayKey: string; status: AiBudgetStatus; expiresAtMs: number } | null = null;

function buildContextualAnthropicBody(prompt: string, context: AiRequestContext): Record<string, unknown> {
  const safeFacts = context.facts.slice(0, 40).map((f) => ({
    id: f.id,
    label: f.label,
    ...(f.symbol ? { symbol: f.symbol } : {}),
    observation: f.observation,
  }));
  // Privacy contract: NEVER include portfolioSummary unless includePortfolio === true.
  const portfolioBlock =
    context.includePortfolio && context.portfolioSummary
      ? `\n\n[사용자 포트폴리오 요약 (동의됨)]\n${context.portfolioSummary}`
      : '';
  const system = [
    '당신은 AIO Screener의 한국어 투자 리서치 분석 도우미입니다.',
    '규칙: 1) 아래 제공된 검증 사실(facts) 수치와 날짜만 인용하고 임의의 숫자를 지어내지 마세요.',
    '2) 진입가·손절가·목표가·비중(%)이나 매수/매도 지시, 임의의 확률(%)을 제시하지 마세요.',
    '3) 핵심 결론 → 근거 수치 → 주의/반증 조건 순으로 간결하게 한국어로 답하세요.',
    `화면 맥락: workspace=${context.workspace}${context.symbol ? `, symbol=${context.symbol}` : ''}${context.sessionDate ? `, session=${context.sessionDate}` : ''}`,
    `[검증 사실 목록]\n${JSON.stringify(safeFacts)}${portfolioBlock}`,
  ].join('\n');

  return {
    model: AI_MODEL,
    max_tokens: 1600,
    stream: false,
    system,
    messages: [{ role: 'user', content: prompt.slice(0, 4000) }],
  };
}

export async function handleAiBudget(
  request: Request,
  env: Partial<WorkerEnv>,
  origin: string,
  nowMs = Date.now(),
): Promise<Response> {
  if (origin && !resolveAllowedOrigin(origin, env)) {
    return errorResponse('Origin not allowed', 403, origin, env);
  }
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: { ...getCorsHeaders(origin, env), ...SECURITY_HEADERS } });
  }
  if (request.method !== 'GET') {
    return errorResponse('GET required', 405, origin, env);
  }
  if (!env.AIO_QUOTA_DO) {
    return errorResponse('atomic AI quota is not configured', 503, origin, env, {}, 'quota_unavailable');
  }
  const clientIp = request.headers.get('cf-connecting-ip') ?? 'unknown';
  if (!(await enforceRateLimit(env.RATE_LIMIT_DATA, budgetRateLimitMap, 60, clientIp, nowMs))) {
    return errorResponse('Too many budget requests', 429, origin, env, { 'Retry-After': '60' }, 'rate_limit');
  }
  const dayKey = `claude:${new Date(nowMs).toISOString().slice(0, 10)}`;
  const cors = getCorsHeaders(origin, env, EXPOSED_AI_HEADERS);
  if (budgetMemo && budgetMemo.dayKey === dayKey && nowMs < budgetMemo.expiresAtMs) {
    return jsonResponse(budgetMemo.status, 200, { ...cors, 'Cache-Control': 'no-store' });
  }
  try {
    const stub = getQuotaStub(env);
    const monthlyCapMicroUsd = aiMonthlyBudgetMicroUsd(env);
    const statusRes = await stub.fetch('https://aio-quota.internal/status', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ dayKey, monthlyCapMicroUsd }),
    });
    if (!statusRes.ok) return errorResponse('AI budget status unavailable', 503, origin, env);
    const body = (await statusRes.json()) as { budget?: AiBudgetStatus };
    if (!body.budget) return errorResponse('AI budget status unavailable', 503, origin, env);
    budgetMemo = { dayKey, status: body.budget, expiresAtMs: nowMs + 20_000 };
    return jsonResponse(body.budget, 200, { ...cors, 'Cache-Control': 'no-store' });
  } catch {
    return errorResponse('AI budget status unavailable', 503, origin, env);
  }
}

const EXPOSED_AI_HEADERS = [
  AI_HEADERS.maxTokens,
  AI_HEADERS.budgetWarning,
  AI_HEADERS.budgetMonth,
  AI_HEADERS.budgetSpentUsd,
  AI_HEADERS.budgetLimitUsd,
  AI_HEADERS.budgetBlocked,
  AI_HEADERS.budgetMode,
  AI_HEADERS.clientLimit,
  AI_HEADERS.clientRemaining,
  AI_HEADERS.clientReset,
  'Retry-After',
] as const;

function aiDeadlineMs(budget: PreparedAiBudget): number {
  if (budget.body.output_config.effort !== 'low' || budget.body.max_tokens > 8_192) {
    return AI_DEEP_DEADLINE_MS;
  }
  return budget.searchReserveMicroUsd > 0 || budget.body.max_tokens > 4_000
    ? AI_LONG_DEADLINE_MS
    : AI_DEADLINE_MS;
}

function budgetHeaders(
  budget: AiBudgetStatus,
  mode: 'target' | 'hard',
  blocked: boolean,
  client?: { limit?: number; remaining?: number; resetsAt?: string },
): Record<string, string> {
  const headers: Record<string, string> = {
    [AI_HEADERS.budgetWarning]: budget.warningLevel,
    [AI_HEADERS.budgetMonth]: budget.monthUtc,
    [AI_HEADERS.budgetSpentUsd]: budget.spentUsd.toFixed(6),
    [AI_HEADERS.budgetLimitUsd]: budget.limitUsd.toFixed(6),
    [AI_HEADERS.budgetBlocked]: String(blocked),
    [AI_HEADERS.budgetMode]: mode,
  };
  if (client?.limit !== undefined && client.remaining !== undefined) {
    headers[AI_HEADERS.clientLimit] = String(client.limit);
    headers[AI_HEADERS.clientRemaining] = String(client.remaining);
    if (client.resetsAt) headers[AI_HEADERS.clientReset] = client.resetsAt;
  }
  return headers;
}

async function deriveRequestId(request: Request): Promise<string> {
  const supplied =
    request.headers.get(AI_HEADERS.idempotencyKey) ?? request.headers.get(AI_HEADERS.requestId);
  if (supplied && /^[A-Za-z0-9._:-]{8,128}$/.test(supplied)) return `client:${supplied}`;
  return `attempt:${crypto.randomUUID()}`;
}

async function postQuota(
  stub: DurableObjectStubLike,
  operation: 'reserve' | 'start' | 'release' | 'settle',
  payload: Record<string, unknown>,
): Promise<unknown> {
  const response = await stub.fetch(`https://aio-quota.internal/${operation}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    throw new Error(`quota durable object ${operation} failed (${response.status})`);
  }
  return response.json();
}

function redactUpstreamError(rawText: string): string {
  return rawText
    .slice(0, 8_192)
    .replace(/\bsk-[A-Za-z0-9_*-]{2,}/g, 'sk-***')
    .replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, 'org-***');
}

async function forwardToAnthropic(
  apiKey: string,
  budget: PreparedAiBudget,
  callerSignal: AbortSignal | undefined,
  onSettle: (chargeMicroUsd: number) => Promise<void>,
): Promise<Response> {
  const controller = new AbortController();
  let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;
  let streamController: ReadableStreamDefaultController<Uint8Array> | undefined;
  let finished = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const cleanup = (): void => {
    if (timer !== undefined) clearTimeout(timer);
    callerSignal?.removeEventListener('abort', onCallerAbort);
  };

  const abort = (reason: unknown): void => {
    if (finished) return;
    finished = true;
    controller.abort(reason);
    if (streamController) {
      try {
        streamController.error(reason);
      } catch {
        // stream already closed or errored
      }
    }
    if (reader) void reader.cancel(reason).catch(() => undefined);
    cleanup();
  };

  const onCallerAbort = (): void => {
    abort(new DOMException('AI request cancelled', 'AbortError'));
  };

  timer = setTimeout(() => {
    abort(new DOMException('AI timeout', 'AbortError'));
  }, aiDeadlineMs(budget));
  callerSignal?.addEventListener('abort', onCallerAbort, { once: true });
  if (callerSignal?.aborted) onCallerAbort();

  try {
    if (controller.signal.aborted) throw controller.signal.reason;
    const upstream = await fetch(AI_UPSTREAM_URL, {
      method: 'POST',
      redirect: 'manual',
      headers: {
        'content-type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': AI_API_VERSION,
      },
      body: JSON.stringify(budget.body),
      signal: controller.signal,
    });
    if (upstream.status >= 300 && upstream.status < 400) {
      void upstream.body?.cancel().catch(() => undefined);
      throw new TypeError('AI upstream redirect refused');
    }
    if (controller.signal.aborted) {
      void upstream.body?.cancel().catch(() => undefined);
      throw controller.signal.reason;
    }
    if (!upstream.body) {
      finished = true;
      cleanup();
      return upstream;
    }
    if (!upstream.ok) {
      const redacted = redactUpstreamError(await upstream.text());
      finished = true;
      cleanup();
      const retryAfter = (upstream.headers.get('retry-after') ?? '').trim();
      const headers: Record<string, string> = {
        'content-type': upstream.headers.get('content-type') ?? 'application/json',
      };
      if (/^\d{1,6}$/.test(retryAfter)) headers['Retry-After'] = retryAfter;
      return new Response(redacted, { status: upstream.status, headers });
    }

    const receipt =
      upstream.status === 200 ? createAiReceiptObserver(upstream.headers.get('content-type')) : null;
    reader = upstream.body.getReader();
    const activeReader = reader;
    const streamedBody = new ReadableStream<Uint8Array>({
      start(ctrl) {
        streamController = ctrl;
      },
      async pull(ctrl) {
        try {
          const chunk = await activeReader.read();
          if (finished) return;
          if (chunk.done) {
            finished = true;
            cleanup();
            const charge = receipt ? verifiedAiCharge(receipt.finish(), budget) : null;
            if (charge !== null) {
              try {
                await onSettle(charge);
              } catch {
                // Retain the conservative reservation if settlement storage fails.
              }
            }
            ctrl.close();
            return;
          }
          receipt?.push(chunk.value);
          ctrl.enqueue(chunk.value);
        } catch (error) {
          if (!finished) {
            finished = true;
            cleanup();
            ctrl.error(error);
          }
        }
      },
      cancel(reason) {
        if (finished) return;
        finished = true;
        controller.abort(reason);
        cleanup();
        return activeReader.cancel(reason);
      },
    });
    return new Response(streamedBody, { status: upstream.status, headers: upstream.headers });
  } catch (error) {
    finished = true;
    cleanup();
    throw error;
  }
}

export async function handleAi(
  request: Request,
  env: Partial<WorkerEnv>,
  origin: string,
  nowMs = Date.now(),
): Promise<Response> {
  if (request.method === 'OPTIONS') {
    if (origin && !resolveAllowedOrigin(origin, env)) {
      return errorResponse('Origin not allowed', 403, origin, env);
    }
    return new Response(null, {
      status: 204,
      headers: { ...getCorsHeaders(origin, env, EXPOSED_AI_HEADERS), ...SECURITY_HEADERS },
    });
  }
  if (request.method !== 'POST') {
    return errorResponse('POST required for /ai', 405, origin, env);
  }

  // Auth gate: browser requires allowlisted Origin (plus optional app token); originless requires automation token.
  const isAutomation = !origin;
  if (origin) {
    if (!resolveAllowedOrigin(origin, env)) {
      return errorResponse('Origin not allowed', 403, origin, env);
    }
    if (
      env.AIO_APP_TOKEN &&
      !(await constantTimeTokenEquals(env.AIO_APP_TOKEN, request.headers.get(AI_HEADERS.appToken)))
    ) {
      return errorResponse('Forbidden', 403, origin, env);
    }
  } else if (
    !(await matchesStrongToken(
      env.AIO_AUTOMATION_TOKEN,
      request.headers.get(AI_HEADERS.automationToken),
    ))
  ) {
    return errorResponse('Authorized automation token required', 403, origin, env);
  }

  if (String(env.AI_KILL_SWITCH ?? '').trim() === '1') {
    return errorResponse('server AI mode disabled by kill switch', 503, origin, env, {}, 'kill_switch');
  }
  const apiKey = String(env.ANTHROPIC_API_KEY ?? '').trim();
  if (!apiKey) {
    return errorResponse('server AI key is not configured', 503, origin, env, {}, 'unconfigured');
  }
  if (!env.AIO_QUOTA_DO) {
    return errorResponse('atomic AI quota is not configured', 503, origin, env, {}, 'quota_unavailable');
  }

  const clientIp = request.headers.get('cf-connecting-ip') ?? 'unknown';
  if (
    !(await enforceRateLimit(
      env.RATE_LIMIT_AI,
      aiRateLimitMap,
      AI_RATE_LIMIT_PER_MINUTE,
      clientIp,
      nowMs,
    ))
  ) {
    return errorResponse('Too many AI requests', 429, origin, env, { 'Retry-After': '60' }, 'rate_limit');
  }

  let bodyText: string;
  try {
    bodyText = await readBoundedBody(request, AI_REQUEST_MAX_BYTES);
  } catch (error) {
    const status = error instanceof BoundedBodyError ? error.status : 400;
    return errorResponse(
      status === 413 ? 'Request body too large' : 'Failed to read request body',
      status,
      origin,
      env,
    );
  }

  let parsedBody: unknown;
  try {
    parsedBody = JSON.parse(bodyText);
  } catch {
    return errorResponse('Invalid JSON body', 400, origin, env);
  }
  if (!isPlainRecord(parsedBody)) {
    return errorResponse('JSON object required', 400, origin, env);
  }

  let contextualRequest: { prompt: string; context: AiRequestContext } | null = null;
  let anthropicPayload: Record<string, unknown> = parsedBody;
  if (typeof parsedBody['prompt'] === 'string' && isPlainRecord(parsedBody['context'])) {
    const promptStr = parsedBody['prompt'].trim();
    if (!promptStr) return errorResponse('prompt must be non-empty', 400, origin, env);
    const ctxParsed = AiRequestContextSchema.safeParse(parsedBody['context']);
    if (!ctxParsed.success) {
      return errorResponse('invalid AI context payload', 400, origin, env);
    }
    const sanitizedContext: AiRequestContext = ctxParsed.data.includePortfolio
      ? ctxParsed.data
      : { ...ctxParsed.data, portfolioSummary: null, excludedFields: ['trades', 'cashBalances', 'thesisNotes'] };
    contextualRequest = { prompt: promptStr, context: sanitizedContext };
    anthropicPayload = buildContextualAnthropicBody(promptStr, sanitizedContext);
  }

  let budget: PreparedAiBudget;
  let cap: number;
  let clientCap: number;
  let backstops: ReturnType<typeof aiDailyBackstops>;
  try {
    const globalCap = quotaInteger(env.AI_DAILY_CAP, AI_DAILY_CAP_DEFAULT);
    cap = isAutomation ? quotaInteger(env.AI_AUTOMATION_DAILY_CAP, AI_AUTOMATION_DAILY_CAP_DEFAULT) : globalCap;
    clientCap = Math.min(
      quotaInteger(env.AI_PER_CLIENT_DAILY_CAP, AI_PER_CLIENT_DAILY_CAP_DEFAULT, AI_PER_CLIENT_DAILY_CAP_MAX),
      globalCap,
    );
    quotaInteger(env.AI_MAX_OUTPUT_TOKENS, 4_000, AI_MAX_OUTPUT_TOKENS_LIMIT);
    backstops = aiDailyBackstops(env);
    budget = prepareAiBudget(anthropicPayload, env);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'invalid AI request';
    const isConfigError = /configuration|monthly AI budget/.test(message);
    return errorResponse(message, isConfigError ? 503 : 400, origin, env);
  }

  const day = new Date(nowMs).toISOString().slice(0, 10);
  const dayKey = `claude:${day}`;
  const requestId = await deriveRequestId(request);
  const clientKey = origin ? await deriveClientKey(env, clientIp, day) : null;
  const mode = aiBudgetMode(env);
  const quotaPayload: Record<string, unknown> = {
    dayKey,
    requestId,
    cap,
    reservationMicroUsd: budget.reservationMicroUsd,
    monthlyCapMicroUsd: budget.monthlyCapMicroUsd,
    dailyBackstopMicroUsd: isAutomation ? backstops.automation : backstops.day,
    ...(isAutomation ? { lane: 'automation' } : {}),
    ...(clientKey !== null
      ? { clientKey, clientCap, clientBackstopMicroUsd: backstops.client }
      : {}),
  };

  let stub: DurableObjectStubLike;
  try {
    stub = getQuotaStub(env);
  } catch {
    return errorResponse('AI quota authority unavailable', 503, origin, env);
  }

  let reservation: ReserveResponse;
  try {
    reservation = (await postQuota(stub, 'reserve', quotaPayload)) as ReserveResponse;
  } catch {
    return errorResponse('AI quota authority unavailable', 503, origin, env);
  }

  const cors = getCorsHeaders(origin, env, EXPOSED_AI_HEADERS);
  if (!reservation.ok || !reservation.reserved) {
    const resetMs = nextUtcDayStartMs(nowMs);
    const retryAfter = String(Math.max(1, Math.ceil((resetMs - nowMs) / 1_000)));
    const blockedByMonthly = reservation.reason === 'monthly-budget';
    const headers: Record<string, string> = {
      ...cors,
      ...budgetHeaders(reservation.budget, mode, blockedByMonthly, {
        limit: reservation.clientLimit,
        remaining: reservation.clientRemaining,
        resetsAt: reservation.resetsAt,
      }),
      'Cache-Control': 'no-store',
      ...(blockedByMonthly ? {} : { 'Retry-After': retryAfter }),
    };
    return jsonResponse(
      {
        error: {
          type: 'rate_limit_error',
          code: reservation.reason ?? 'quota_exceeded',
          dailyBackstop: reservation.dailyBackstop === true,
          clientBackstop: reservation.clientBackstop === true,
          budget: reservation.budget,
        },
      },
      429,
      headers,
    );
  }

  const metaHeaders: Record<string, string> = {
    ...cors,
    ...SECURITY_HEADERS,
    [AI_HEADERS.maxTokens]: String(budget.body.max_tokens),
    ...budgetHeaders(reservation.budget, mode, false, {
      limit: reservation.clientLimit,
      remaining: reservation.clientRemaining,
      resetsAt: reservation.resetsAt,
    }),
  };

  if (reservation.duplicate) {
    return jsonResponse(
      { error: { type: 'idempotency_conflict', message: 'duplicate request is already reserved' } },
      409,
      { ...metaHeaders, 'Cache-Control': 'no-store' },
    );
  }

  if (request.signal.aborted) {
    try {
      await postQuota(stub, 'release', { dayKey, requestId });
    } catch {
      // best-effort release
    }
    return jsonResponse(
      { error: { type: 'cancelled', message: 'AI request cancelled before upstream dispatch' } },
      502,
      { ...metaHeaders, 'Cache-Control': 'no-store' },
    );
  }

  try {
    await postQuota(stub, 'start', { dayKey, requestId });
  } catch {
    try {
      await postQuota(stub, 'release', { dayKey, requestId });
    } catch {
      // best-effort release
    }
    return errorResponse('AI quota start failed', 503, origin, env);
  }

  try {
    const upstream = await forwardToAnthropic(apiKey, budget, request.signal, async (chargeMicroUsd) => {
      await postQuota(stub, 'settle', {
        dayKey,
        requestId,
        chargeMicroUsd,
        monthlyCapMicroUsd: budget.monthlyCapMicroUsd,
      });
    });
    if (contextualRequest && upstream.ok) {
      const upstreamJson = (await upstream.json()) as {
        model?: string;
        content?: Array<{ type?: string; text?: string }>;
        usage?: { server_tool_use?: { web_search_requests?: number } };
      };
      const textParts = Array.isArray(upstreamJson.content)
        ? upstreamJson.content
            .filter((b) => b && b.type === 'text' && typeof b.text === 'string')
            .map((b) => b.text as string)
        : [];
      const content = textParts.join('\n\n').trim();
      const verification = verifyAiProse(content, contextualRequest.context.facts, {
        allowedSymbols: contextualRequest.context.symbol ? [contextualRequest.context.symbol] : [],
        allowedDates: contextualRequest.context.sessionDate ? [contextualRequest.context.sessionDate] : [],
      });
      const rawSearches = Number(upstreamJson.usage?.server_tool_use?.web_search_requests ?? 0);
      const searchCount = Number.isFinite(rawSearches) ? Math.max(0, Math.min(2, Math.trunc(rawSearches))) : 0;
      const envelope = AiResponseEnvelopeSchema.parse({
        schemaVersion: 'ai-envelope.v2',
        role: contextualRequest.context.role,
        model: typeof upstreamJson.model === 'string' && upstreamJson.model ? upstreamJson.model : budget.body.model,
        generatedAt: new Date(nowMs).toISOString(),
        content,
        claims: verification.claims,
        verified: verification.verified,
        rejectedIssues: verification.rejectedIssues,
        budget: reservation.budget,
        searchCount,
      });
      return jsonResponse(envelope, 200, { ...metaHeaders, 'Cache-Control': 'no-store' });
    }
    const responseHeaders = new Headers(metaHeaders);
    responseHeaders.set('Content-Type', upstream.headers.get('content-type') ?? 'application/json');
    const upstreamRetryAfter = upstream.headers.get('retry-after');
    if (upstreamRetryAfter) responseHeaders.set('Retry-After', upstreamRetryAfter);
    return new Response(upstream.body, {
      status: upstream.status,
      headers: responseHeaders,
    });
  } catch (error) {
    const errorClass = error instanceof Error ? error.name.slice(0, 40) : 'Error';
    return jsonResponse(
      {
        error: {
          type: errorClass === 'AbortError' ? 'timeout' : 'upstream_error',
          message: 'AI upstream unavailable; reservation retained',
          errorClass,
        },
      },
      502,
      { ...metaHeaders, 'Cache-Control': 'no-store' },
    );
  }
}
