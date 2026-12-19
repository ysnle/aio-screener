import type { AiBudgetStatus } from '@aio/contracts';
import type { WorkerEnv } from './env';
import { isPlainRecord, onlyKeys } from './http';

export const AI_PROVIDER = 'anthropic' as const;
export const AI_MODEL = 'claude-haiku-5-5' as const;
export const AI_ROUTE_PATH = '/ai' as const;
export const AI_UPSTREAM_URL = 'https://api.anthropic.com/v1/messages' as const;
export const AI_API_VERSION = '2026-10-21' as const;
export const AI_REQUEST_MAX_BYTES = 200 * 1024;

/** Price snapshot: https://platform.claude.com/docs/en/about-claude/pricing (Claude Haiku 5.5, checked 2026-12-06). */
export const PRICING_AS_OF = '2026-12-06' as const;
/** R681: shared UTC-month AI budget target is $20 including conditional hosted search. */
export const AI_MONTHLY_MAX_MICRO_USD = 20_000_000;
export const WEB_SEARCH_TOOL_TYPE = 'web_search_20250305' as const;
export const WEB_SEARCH_MAX_CALLS = 2;
export const WEB_SEARCH_FEE_MICRO_USD_PER_CALL = 10_000;
export const SEARCH_CONTENT_TOKENS_PER_CALL = 32_000;
export const WEB_SEARCH_MAX_FUNCTIONS = 12;
export const LONG_PROMPT_TOKENS = 100_000;
export const AI_MAX_OUTPUT_TOKENS_LIMIT = 16_384;

export const AI_BACKSTOP_MAX_MICRO_USD = 500_000_000;
export const AI_BACKSTOP_DEFAULT_USD = Object.freeze({
  day: '20',
  client: '10',
  automation: '10',
});

const INPUT_MICRO_USD_PER_TOKEN = 0.1;
const OUTPUT_MICRO_USD_PER_TOKEN = 0.5;
const LONG_INPUT_MICRO_USD_PER_TOKEN = 0.5;
const LONG_OUTPUT_MICRO_USD_PER_TOKEN = 2.5;
/** One-hour cache write is 2x input; cache reads settle at full input rate. */
const CACHE_WRITE_MULTIPLIER = 2;

const EFFORTS = ['low', 'medium', 'high'] as const;
const SEARCH_EFFORTS = ['low', 'medium'] as const;
const USER_BLOCKS = ['text', 'tool_result'] as const;
const ASSISTANT_BLOCKS = [
  'text',
  'thinking',
  'redacted_thinking',
  'tool_use',
  'server_tool_use',
  'web_search_tool_result',
] as const;
const SETTLED_STOPS = [
  'end_turn',
  'tool_use',
  'max_tokens',
  'stop_sequence',
  'pause_turn',
  'refusal',
] as const;

const IDENTIFIER_RE = /^[A-Za-z0-9_-]{1,128}$/;
const DOMAIN_RE = /^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,63}$/;
const USD_AMOUNT_RE = /^(?:0|[1-9]\d*)(?:\.\d{1,6})?$/;

export type AiBudgetMode = 'target' | 'hard';

export interface DailyBackstopsMicroUsd {
  readonly day: number;
  readonly client: number;
  readonly automation: number;
}

export interface PreparedAiBody {
  model: string;
  max_tokens: number;
  system?: string;
  messages: unknown[];
  stream?: boolean;
  thinking?: { type: 'adaptive' | 'disabled' };
  output_config: {
    effort: 'low' | 'medium' | 'high';
    format?: { type: 'json_schema'; schema: Record<string, unknown> };
  };
  tools?: Record<string, unknown>[];
  tool_choice?: Record<string, unknown>;
}

export interface PreparedAiBudget {
  readonly body: PreparedAiBody;
  readonly reservationMicroUsd: number;
  readonly monthlyCapMicroUsd: number;
  readonly inputTokenUpperBound: number;
  readonly billedInputTokenUpperBound: number;
  readonly longPromptPricing: boolean;
  readonly searchCalls: number;
  readonly searchReserveMicroUsd: number;
  readonly accountingBasis: 'conservative-reservation-and-verified-usage-not-invoice';
  readonly pricingAsOf: typeof PRICING_AS_OF;
}

export function paidWebSearchEnabled(env: Partial<WorkerEnv> = {}): boolean {
  return env.AI_WEB_SEARCH_ENABLED === 'true';
}

/** R681: target mode is default so the shared $20 month warns and never blocks unless explicitly set to 'hard'. */
export function aiBudgetMode(env: Partial<WorkerEnv> = {}): AiBudgetMode {
  return String(env.AI_MONTHLY_BUDGET_MODE ?? 'target').trim().toLowerCase() === 'hard'
    ? 'hard'
    : 'target';
}

export function aiBudgetIsTarget(env: Partial<WorkerEnv> = {}): boolean {
  return aiBudgetMode(env) === 'target';
}

function tokenRates(longPrompt: boolean): readonly [number, number] {
  return longPrompt
    ? [LONG_INPUT_MICRO_USD_PER_TOKEN, LONG_OUTPUT_MICRO_USD_PER_TOKEN]
    : [INPUT_MICRO_USD_PER_TOKEN, OUTPUT_MICRO_USD_PER_TOKEN];
}

function microUsdToUsd(microUsd: number): number {
  return Number((microUsd / 1_000_000).toFixed(6));
}

export function buildBudgetStatus(
  monthUtc: string,
  spentMicroUsd: number,
  limitMicroUsd: number,
): AiBudgetStatus {
  const safeSpent = Math.max(0, Math.round(spentMicroUsd));
  const safeLimit = Math.max(0, Math.round(limitMicroUsd));
  let warningLevel: AiBudgetStatus['warningLevel'] = 'ok';
  if (safeLimit <= 0 || safeSpent >= safeLimit) {
    warningLevel = 'warn_100';
  } else if (safeSpent * 5 >= safeLimit * 4) {
    warningLevel = 'warn_80';
  }
  return {
    monthUtc,
    spentUsd: microUsdToUsd(safeSpent),
    limitUsd: microUsdToUsd(safeLimit),
    remainingUsd: microUsdToUsd(safeLimit - safeSpent),
    warningLevel,
    blocked: false,
  };
}

export function quotaInteger(value: unknown, fallback: number, maximum = 1_000_000): number {
  const raw = value === undefined ? String(fallback) : String(value);
  const parsed = Number(raw);
  if (!/^\d+$/.test(raw) || !Number.isSafeInteger(parsed) || parsed < 1 || parsed > maximum) {
    throw new Error('invalid AI quota configuration');
  }
  return parsed;
}

function parseUsdToMicroUsd(rawInput: unknown, fallback: string, errorMessage: string): number {
  const raw = String(rawInput ?? fallback).trim();
  if (!USD_AMOUNT_RE.test(raw)) throw new Error(errorMessage);
  const parts = raw.split('.');
  const whole = parts[0] ?? '0';
  const fraction = parts[1] ?? '';
  const amount = Number(whole) * 1_000_000 + Number(fraction.padEnd(6, '0'));
  if (!Number.isSafeInteger(amount)) throw new Error(errorMessage);
  return amount;
}

export function aiMonthlyBudgetMicroUsd(env: Partial<WorkerEnv> = {}): number {
  const amount = parseUsdToMicroUsd(env.AI_MONTHLY_BUDGET_USD, '20', 'invalid monthly AI budget');
  if (amount < 0 || amount > AI_MONTHLY_MAX_MICRO_USD) {
    throw new Error('monthly AI budget must be between $0 and $20');
  }
  return amount;
}

function backstopMicroUsd(value: unknown, fallback: string): number {
  const amount = parseUsdToMicroUsd(value, fallback, 'invalid AI daily backstop configuration');
  if (amount < 1 || amount > AI_BACKSTOP_MAX_MICRO_USD) {
    throw new Error('invalid AI daily backstop configuration');
  }
  return amount;
}

/** Daily dollar runaway backstops in micro-USD: browser day, per-client share (<= day), automation day. */
export function aiDailyBackstops(env: Partial<WorkerEnv> = {}): DailyBackstopsMicroUsd {
  const day = backstopMicroUsd(env.AI_DAILY_BACKSTOP_USD, AI_BACKSTOP_DEFAULT_USD.day);
  const client = Math.min(
    day,
    backstopMicroUsd(env.AI_PER_CLIENT_DAILY_BACKSTOP_USD, AI_BACKSTOP_DEFAULT_USD.client),
  );
  const automation = backstopMicroUsd(
    env.AI_AUTOMATION_DAILY_BACKSTOP_USD,
    AI_BACKSTOP_DEFAULT_USD.automation,
  );
  return { day, client, automation };
}

function isEffort(value: unknown): value is 'low' | 'medium' | 'high' {
  return typeof value === 'string' && (EFFORTS as readonly string[]).includes(value);
}

function isSearchEffort(value: unknown): value is 'low' | 'medium' {
  return typeof value === 'string' && (SEARCH_EFFORTS as readonly string[]).includes(value);
}

function checkBlock(block: unknown, role: 'user' | 'assistant'): void {
  if (!isPlainRecord(block) || typeof block['type'] !== 'string') {
    throw new Error('typed content blocks required');
  }
  const blockType = block['type'];
  if (role === 'user') {
    if (!(USER_BLOCKS as readonly string[]).includes(blockType)) {
      throw new Error('unsupported AI input: image/file/document content is not budgeted');
    }
    if (blockType === 'text' && (!onlyKeys(block, ['type', 'text']) || typeof block['text'] !== 'string')) {
      throw new Error('plain text input required');
    }
    if (
      blockType === 'tool_result' &&
      (!onlyKeys(block, ['type', 'tool_use_id', 'content', 'is_error']) ||
        typeof block['tool_use_id'] !== 'string' ||
        typeof block['content'] !== 'string' ||
        (block['is_error'] !== undefined && typeof block['is_error'] !== 'boolean'))
    ) {
      throw new Error('text tool results required');
    }
    return;
  }
  if (!(ASSISTANT_BLOCKS as readonly string[]).includes(blockType)) {
    throw new Error('unsupported assistant content');
  }
  if (blockType === 'text' && typeof block['text'] !== 'string') {
    throw new Error('plain text output required');
  }
  if (
    blockType === 'tool_use' &&
    (typeof block['name'] !== 'string' ||
      !IDENTIFIER_RE.test(block['name']) ||
      typeof block['id'] !== 'string' ||
      !isPlainRecord(block['input']))
  ) {
    throw new Error('invalid tool call');
  }
}

export function prepareAiBudget(requestBody: unknown, env: Partial<WorkerEnv> = {}): PreparedAiBudget {
  if (!isPlainRecord(requestBody)) throw new Error('JSON object required');
  const model = requestBody['model'] === undefined ? AI_MODEL : requestBody['model'];
  if (model !== AI_MODEL) {
    throw new Error(`unsupported model: shared AI supports ${AI_MODEL} only`);
  }

  const allowedKeys = [
    'model',
    'max_tokens',
    'system',
    'messages',
    'stream',
    'thinking',
    'output_config',
    'tools',
    'tool_choice',
  ];
  const candidate: Record<string, unknown> = { ...requestBody, model };
  if (!onlyKeys(candidate, allowedKeys)) {
    throw new Error('unsupported AI request parameter: no safe cost bound');
  }

  const maxAllowedTokens = quotaInteger(env.AI_MAX_OUTPUT_TOKENS, 4_000, AI_MAX_OUTPUT_TOKENS_LIMIT);
  const maxTokens = Math.min(maxAllowedTokens, quotaInteger(candidate['max_tokens'], maxAllowedTokens));

  const system = candidate['system'];
  if (system !== undefined && typeof system !== 'string') {
    throw new Error('text system prompt required');
  }

  const stream = candidate['stream'];
  if (stream !== undefined && typeof stream !== 'boolean') {
    throw new Error('boolean stream required');
  }

  const thinkingRaw = candidate['thinking'];
  let thinking: PreparedAiBody['thinking'];
  if (thinkingRaw !== undefined) {
    if (
      !onlyKeys(thinkingRaw, ['type']) ||
      (thinkingRaw['type'] !== 'adaptive' && thinkingRaw['type'] !== 'disabled')
    ) {
      throw new Error('unsupported thinking configuration');
    }
    thinking = { type: thinkingRaw['type'] };
  }

  const messagesRaw = candidate['messages'];
  if (!Array.isArray(messagesRaw) || messagesRaw.length < 1 || messagesRaw.length > 64) {
    throw new Error('1 to 64 messages required');
  }
  const normalizedMessages: { role: 'user' | 'assistant'; content: unknown }[] = [];
  for (const message of messagesRaw) {
    if (!onlyKeys(message, ['role', 'content'])) {
      throw new Error('user/assistant messages required');
    }
    const role = message['role'];
    if (role !== 'user' && role !== 'assistant') {
      throw new Error('user/assistant messages required');
    }
    const content = message['content'];
    if (typeof content === 'string') {
      normalizedMessages.push({ role, content });
      continue;
    }
    if (!Array.isArray(content) || content.length < 1 || content.length > 64) {
      throw new Error('bounded message content required');
    }
    for (const block of content) {
      checkBlock(block, role);
    }
    normalizedMessages.push({ role, content });
  }
  const firstMessage = normalizedMessages[0];
  const lastMessage = normalizedMessages[normalizedMessages.length - 1];
  if (!firstMessage || !lastMessage || firstMessage.role !== 'user' || lastMessage.role !== 'user') {
    throw new Error('messages must start and end with a user turn');
  }

  const toolsRaw = candidate['tools'];
  if (toolsRaw !== undefined && (!Array.isArray(toolsRaw) || toolsRaw.length > 32)) {
    throw new Error('at most 32 custom tools supported');
  }
  let searchToolCount = 0;
  let searchMaxUses = 0;
  let preparedTools: Record<string, unknown>[] | undefined;
  if (Array.isArray(toolsRaw)) {
    preparedTools = toolsRaw.map((tool: unknown) => {
      if (!isPlainRecord(tool)) throw new Error('invalid custom tool');
      if (tool['type'] === WEB_SEARCH_TOOL_TYPE) {
        if (!paidWebSearchEnabled(env)) {
          throw new Error('공용 AI 웹검색이 아직 활성화되지 않았습니다.');
        }
        searchToolCount += 1;
        if (
          searchToolCount > 1 ||
          !onlyKeys(tool, ['type', 'name', 'max_uses', 'allowed_domains']) ||
          tool['name'] !== 'web_search'
        ) {
          throw new Error('bounded web_search configuration required');
        }
        const allowedDomains = tool['allowed_domains'];
        if (
          allowedDomains !== undefined &&
          (!Array.isArray(allowedDomains) ||
            allowedDomains.length < 1 ||
            allowedDomains.length > 100 ||
            allowedDomains.some((domain) => typeof domain !== 'string' || !DOMAIN_RE.test(domain)))
        ) {
          throw new Error('invalid search domain filter');
        }
        searchMaxUses = quotaInteger(tool['max_uses'], WEB_SEARCH_MAX_CALLS, WEB_SEARCH_MAX_CALLS);
        return { ...tool, max_uses: searchMaxUses };
      }
      if (tool['type'] !== undefined) {
        throw new Error('unsupported paid tool');
      }
      if (
        !onlyKeys(tool, ['name', 'description', 'input_schema', 'strict']) ||
        typeof tool['name'] !== 'string' ||
        !IDENTIFIER_RE.test(tool['name']) ||
        !isPlainRecord(tool['input_schema']) ||
        (tool['description'] !== undefined && typeof tool['description'] !== 'string') ||
        (tool['strict'] !== undefined && typeof tool['strict'] !== 'boolean')
      ) {
        throw new Error('invalid custom tool');
      }
      return tool;
    });
    if (searchToolCount > 0 && preparedTools.length - 1 > WEB_SEARCH_MAX_FUNCTIONS) {
      throw new Error('hosted search admits at most 12 custom tools');
    }
  }

  const toolChoiceRaw = candidate['tool_choice'];
  let toolChoice: Record<string, unknown> | undefined;
  if (toolChoiceRaw !== undefined) {
    if (!onlyKeys(toolChoiceRaw, ['type', 'name', 'disable_parallel_tool_use'])) {
      throw new Error('unsupported tool choice');
    }
    const choiceType = toolChoiceRaw['type'];
    const choiceName = toolChoiceRaw['name'];
    const disableParallel = toolChoiceRaw['disable_parallel_tool_use'];
    if (
      (choiceType !== 'auto' && choiceType !== 'any' && choiceType !== 'none' && choiceType !== 'tool') ||
      (choiceType === 'tool') !== (choiceName !== undefined) ||
      (choiceName !== undefined && (typeof choiceName !== 'string' || !IDENTIFIER_RE.test(choiceName))) ||
      (disableParallel !== undefined && typeof disableParallel !== 'boolean')
    ) {
      throw new Error('unsupported tool choice');
    }
    if (!preparedTools || preparedTools.length === 0) {
      throw new Error('tool_choice requires tools');
    }
    toolChoice = toolChoiceRaw;
  }

  const outputConfigRaw = candidate['output_config'] === undefined ? {} : candidate['output_config'];
  if (!onlyKeys(outputConfigRaw, ['effort', 'format'])) {
    throw new Error('unsupported output configuration');
  }
  const effortRaw = outputConfigRaw['effort'];
  if (effortRaw !== undefined && !isEffort(effortRaw)) {
    throw new Error('unsupported output configuration');
  }
  const formatRaw = outputConfigRaw['format'];
  let preparedFormat: PreparedAiBody['output_config']['format'];
  if (formatRaw !== undefined) {
    if (
      !onlyKeys(formatRaw, ['type', 'schema']) ||
      formatRaw['type'] !== 'json_schema' ||
      !isPlainRecord(formatRaw['schema'])
    ) {
      throw new Error('invalid JSON schema format');
    }
    preparedFormat = { type: 'json_schema', schema: formatRaw['schema'] };
  }

  const effort: 'low' | 'medium' | 'high' =
    searchToolCount > 0
      ? isSearchEffort(effortRaw)
        ? effortRaw
        : 'low'
      : isEffort(effortRaw)
        ? effortRaw
        : 'low';

  const body: PreparedAiBody = {
    model: AI_MODEL,
    max_tokens: maxTokens,
    ...(system !== undefined ? { system } : {}),
    messages: normalizedMessages,
    ...(stream !== undefined ? { stream } : {}),
    ...(thinking !== undefined ? { thinking } : {}),
    output_config: {
      effort,
      ...(preparedFormat !== undefined ? { format: preparedFormat } : {}),
    },
    ...(preparedTools !== undefined ? { tools: preparedTools } : {}),
    ...(toolChoice !== undefined ? { tool_choice: toolChoice } : {}),
  };

  const text = JSON.stringify(body);
  if (/(?:\\?")cache_control(?:\\?")\s*:/.test(text)) {
    throw new Error('prompt caching is outside the shared budget protocol');
  }
  const bytes = new TextEncoder().encode(text).byteLength;
  if (bytes > AI_REQUEST_MAX_BYTES) {
    throw new Error('AI request exceeds the budgeted text limit');
  }

  const toolCount = preparedTools?.length ?? 0;
  const inputTokenUpperBound = bytes + 8_192 + normalizedMessages.length * 1_024 + toolCount * 4_096;
  let longPromptPricing = inputTokenUpperBound > LONG_PROMPT_TOKENS;
  const [textInputRate, textOutputRate] = tokenRates(longPromptPricing);
  const textReservationMicroUsd = Math.ceil(
    inputTokenUpperBound * textInputRate + maxTokens * textOutputRate,
  );

  let reservationMicroUsd = textReservationMicroUsd;
  let billedInputTokenUpperBound = inputTokenUpperBound;
  if (searchToolCount > 0) {
    const turnContextUpperBound =
      inputTokenUpperBound + searchMaxUses * SEARCH_CONTENT_TOKENS_PER_CALL + maxTokens;
    longPromptPricing = turnContextUpperBound > LONG_PROMPT_TOKENS;
    billedInputTokenUpperBound = (1 + searchMaxUses) * turnContextUpperBound;
    const [inputRate, outputRate] = tokenRates(longPromptPricing);
    reservationMicroUsd = Math.ceil(
      searchMaxUses * WEB_SEARCH_FEE_MICRO_USD_PER_CALL +
        billedInputTokenUpperBound * inputRate +
        maxTokens * outputRate,
    );
  }

  const searchReserveMicroUsd =
    searchToolCount > 0 ? Math.max(1, reservationMicroUsd - textReservationMicroUsd) : 0;

  return {
    body,
    reservationMicroUsd,
    monthlyCapMicroUsd: aiMonthlyBudgetMicroUsd(env),
    inputTokenUpperBound,
    billedInputTokenUpperBound,
    longPromptPricing,
    searchCalls: searchToolCount > 0 ? searchMaxUses : 0,
    searchReserveMicroUsd,
    accountingBasis: 'conservative-reservation-and-verified-usage-not-invoice',
    pricingAsOf: PRICING_AS_OF,
  };
}

export function isApprovedAiModel(model: unknown): boolean {
  const id = String(model ?? '');
  return (
    id === AI_MODEL ||
    (id.startsWith(`${AI_MODEL}-`) && /^\d{8}$/.test(id.slice(AI_MODEL.length + 1)))
  );
}

function optionalCount(value: unknown): unknown {
  return value === undefined || value === null ? 0 : value;
}

function isNonNegativeSafeInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

export function verifiedAiCharge(message: unknown, budget: PreparedAiBudget): number | null {
  if (!isPlainRecord(message)) return null;
  if (
    message['type'] !== 'message' ||
    message['role'] !== 'assistant' ||
    !isApprovedAiModel(message['model']) ||
    typeof message['stop_reason'] !== 'string' ||
    !(SETTLED_STOPS as readonly string[]).includes(message['stop_reason']) ||
    typeof message['id'] !== 'string' ||
    !message['id'] ||
    !isPlainRecord(message['usage'])
  ) {
    return null;
  }

  const usage = message['usage'];
  const input = usage['input_tokens'];
  const output = usage['output_tokens'];
  const cacheWrite = optionalCount(usage['cache_creation_input_tokens']);
  const cacheRead = optionalCount(usage['cache_read_input_tokens']);
  const serverToolsRaw = usage['server_tool_use'];
  const serverTools = serverToolsRaw === undefined || serverToolsRaw === null ? {} : serverToolsRaw;
  if (!isPlainRecord(serverTools)) return null;

  const calls = optionalCount(serverTools['web_search_requests']);
  if (
    !isNonNegativeSafeInt(input) ||
    !isNonNegativeSafeInt(output) ||
    !isNonNegativeSafeInt(cacheWrite) ||
    !isNonNegativeSafeInt(cacheRead) ||
    !isNonNegativeSafeInt(calls)
  ) {
    return null;
  }
  if (
    Object.entries(serverTools).some(
      ([name, value]) => name !== 'web_search_requests' && optionalCount(value) !== 0,
    )
  ) {
    return null;
  }

  const searched = budget.searchReserveMicroUsd > 0;
  const prompt = input + cacheWrite + cacheRead;
  if (
    calls > (searched ? budget.searchCalls : 0) ||
    prompt > (searched ? budget.billedInputTokenUpperBound : budget.inputTokenUpperBound) ||
    output > budget.body.max_tokens
  ) {
    return null;
  }

  const [inputRate, outputRate] = tokenRates(
    budget.longPromptPricing || prompt > LONG_PROMPT_TOKENS,
  );
  const amount = Math.max(
    1,
    Math.ceil(
      calls * WEB_SEARCH_FEE_MICRO_USD_PER_CALL +
        (input + cacheRead + cacheWrite * CACHE_WRITE_MULTIPLIER) * inputRate +
        output * outputRate,
    ),
  );
  return amount <= budget.reservationMicroUsd ? amount : null;
}
