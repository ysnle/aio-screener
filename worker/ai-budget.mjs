// A narrow, priced Messages protocol shared by browser and Actions (Claude API, POST /v1/messages).
// Price snapshot: https://platform.claude.com/docs/en/about-claude/pricing (Claude Haiku 5.5, checked 2026-12-06).
// Text input is bounded by UTF-8 bytes plus protocol/schema framing. The request never asks for prompt caching
// (cache_control is refused), and a receipt that reports cache tokens anyway is charged at the worst cache rate.
// The model id and the body limit come from the browser–Worker contract (src/domain/ai/worker-contract.js).
import { AI_MODEL, AI_REQUEST_MAX_BYTES } from '../src/domain/ai/worker-contract.js';
export const PRICING_AS_OF = '2026-12-06';
// Owner approved $20 including conditional hosted search (2026-10-11).
export const AI_MONTHLY_MAX_MICRO_USD = 20000000;
export const WEB_SEARCH_TOOL_TYPE = 'web_search_20250305';
export const WEB_SEARCH_MAX_CALLS = 2;
// A searched response is a server-side loop of up to 1 + max_uses model turns. Every turn re-reads the whole prompt,
// the search results returned so far and the earlier turns' output, so the pre-answer reservation bills each turn at
// its worst context instead of counting the prompt once:
//   reservation = calls x fee + (1 + calls) x (prompt + calls x content allowance + max_tokens) x input rate
//               + max_tokens x output rate, at the long-prompt rates when that worst turn exceeds 100k tokens.
// Web search is $10 per 1,000 searches plus the result content as input tokens. The basic tool loads every result into
// context and has no numeric content cap, so the per-call allowance is policy. A completed receipt settles from usage.
export const WEB_SEARCH_FEE_MICRO_USD_PER_CALL = 10000;
export const SEARCH_CONTENT_TOKENS_PER_CALL = 32000;
// A searched request may also carry the app's custom tools (the model chooses per question whether to search, call a
// data tool, or both). One web search tool and at most WEB_SEARCH_MAX_FUNCTIONS custom tools; each definition is counted
// at 4096 tokens in inputTokenUpperBound, which every reserved turn re-reads. A client tool_use block ends the response
// (the client runs it and sends a new, separately reserved request), so it adds output tokens but no model turn.
export const WEB_SEARCH_MAX_FUNCTIONS = 12;
// Claude Haiku 5.5 has two rate cards chosen by prompt length: all input tokens of the request, cache tokens included.
const LONG_PROMPT_TOKENS = 100000;
// Thinking tokens are counted inside max_tokens, so medium-effort analysis needs room beyond 8192 or the visible answer
// is cut. Reservation = tokens x output price: 16384 x $0.50/M = $0.008 per request.
export const AI_MAX_OUTPUT_TOKENS_LIMIT = 16384;
export const paidWebSearchEnabled = env => env?.AI_WEB_SEARCH_ENABLED === 'true';
const INPUT_MICRO_USD_PER_TOKEN = 0.1;
const OUTPUT_MICRO_USD_PER_TOKEN = 0.5;
const LONG_INPUT_MICRO_USD_PER_TOKEN = 0.5;
const LONG_OUTPUT_MICRO_USD_PER_TOKEN = 2.5;
// A one-hour cache write is 2x input (worst rate for unrequested cache receipts); bounded 5-minute ephemeral
// system-block caching writes at 1.25x input and reads at 0.1x input (90% savings on repeated multi-turn prompts).
const CACHE_WRITE_MULTIPLIER = 2;
const CACHE_WRITE_5M_MULTIPLIER = 1.25;
const CACHE_READ_5M_MULTIPLIER = 0.1;
const tokenRates = longPrompt => longPrompt ? [LONG_INPUT_MICRO_USD_PER_TOKEN, LONG_OUTPUT_MICRO_USD_PER_TOKEN] : [INPUT_MICRO_USD_PER_TOKEN, OUTPUT_MICRO_USD_PER_TOKEN];
const EFFORTS = ['low', 'medium', 'high'];
// Higher effort is never admitted with search: the searched turns repeat inside one reservation.
const SEARCH_EFFORTS = ['low', 'medium'];

export function quotaInteger(value, fallback, maximum = 1000000) {
  const raw = value === undefined ? String(fallback) : String(value);
  if (!/^\d+$/.test(raw) || !Number.isSafeInteger(Number(raw)) || Number(raw) < 1 || Number(raw) > maximum) throw new Error('invalid AI quota configuration');
  return Number(raw);
}

export function aiMonthlyBudgetMicroUsd(env = {}) {
  const raw = String(env.AI_MONTHLY_BUDGET_USD ?? '20');
  if (!/^(?:0|[1-9]\d*)(?:\.\d{1,6})?$/.test(raw)) throw new Error('invalid monthly AI budget');
  const [whole, fraction = ''] = raw.split('.');
  const amount = Number(whole) * 1000000 + Number(fraction.padEnd(6, '0'));
  if (!Number.isSafeInteger(amount) || amount < 0 || amount > AI_MONTHLY_MAX_MICRO_USD) throw new Error('monthly AI budget must be between $0 and $20');
  return amount;
}

// v60.99 runaway backstops. The $20 month is a target that warns and never blocks (R681); these daily dollar ceilings are
// the separate runaway bound, far above a family day, and apply in target mode too. Amounts are reserved micro-USD per
// UTC day net of settlement refunds (what the ledger already counts). A typo above $500 or at $0 is a configuration
// error (the route reports not ready) rather than a silently removed or a block-everything backstop.
export const AI_BACKSTOP_MAX_MICRO_USD = 500000000;
export const AI_BACKSTOP_DEFAULT_USD = Object.freeze({ day: '20', client: '10', automation: '10' });
function backstopMicroUsd(value, fallback) {
  const raw = String(value ?? fallback).trim();
  if (!/^(?:0|[1-9]\d*)(?:\.\d{1,6})?$/.test(raw)) throw new Error('invalid AI daily backstop configuration');
  const [whole, fraction = ''] = raw.split('.');
  const amount = Number(whole) * 1000000 + Number(fraction.padEnd(6, '0'));
  if (!Number.isSafeInteger(amount) || amount < 1 || amount > AI_BACKSTOP_MAX_MICRO_USD) throw new Error('invalid AI daily backstop configuration');
  return amount;
}
/** Daily dollar backstops in micro-USD: browser day (global), one browser connection's share (<= day), automation day. */
export function aiDailyBackstops(env = {}) {
  const day = backstopMicroUsd(env.AI_DAILY_BACKSTOP_USD, AI_BACKSTOP_DEFAULT_USD.day);
  return { day, client: Math.min(day, backstopMicroUsd(env.AI_PER_CLIENT_DAILY_BACKSTOP_USD, AI_BACKSTOP_DEFAULT_USD.client)),
    automation: backstopMicroUsd(env.AI_AUTOMATION_DAILY_BACKSTOP_USD, AI_BACKSTOP_DEFAULT_USD.automation) };
}

const record = value => value && typeof value === 'object' && !Array.isArray(value);
const onlyKeys = (value, keys) => record(value) && Object.keys(value).every(key => keys.includes(key));
const identifier = value => typeof value === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(value);
const DOMAIN = /^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,63}$/;

// A user turn is text and the results of the client tools; an assistant turn is replayed as the API returned it, so
// thinking blocks keep their signature and a search result keeps its encrypted content. Images, documents and files
// are not budgeted.
const USER_BLOCKS = ['text', 'tool_result'];
const ASSISTANT_BLOCKS = ['text', 'thinking', 'redacted_thinking', 'tool_use', 'server_tool_use', 'web_search_tool_result'];
function checkBlock(block, role) {
  if (!record(block) || typeof block.type !== 'string') throw new Error('typed content blocks required');
  if (role === 'user') {
    if (!USER_BLOCKS.includes(block.type)) throw new Error('unsupported AI input: image/file/document content is not budgeted');
    if (block.type === 'text' && (!onlyKeys(block, ['type', 'text']) || typeof block.text !== 'string')) throw new Error('plain text input required');
    if (block.type === 'tool_result' && (!onlyKeys(block, ['type', 'tool_use_id', 'content', 'is_error']) || typeof block.tool_use_id !== 'string'
      || typeof block.content !== 'string' || (block.is_error !== undefined && typeof block.is_error !== 'boolean'))) throw new Error('text tool results required');
    return;
  }
  if (!ASSISTANT_BLOCKS.includes(block.type)) throw new Error('unsupported assistant content');
  if (block.type === 'text' && typeof block.text !== 'string') throw new Error('plain text output required');
  if (block.type === 'tool_use' && (!identifier(block.name) || typeof block.id !== 'string' || !record(block.input))) throw new Error('invalid tool call');
}

function checkSystemPrompt(system) {
  if (typeof system === 'string') return { promptCaching: false };
  if (!Array.isArray(system) || system.length < 1 || system.length > 2) {
    throw new Error('text system prompt or up to 2 bounded system text blocks required');
  }
  let cacheBreakpoints = 0;
  for (const block of system) {
    if (!record(block) || block.type !== 'text' || typeof block.text !== 'string') {
      throw new Error('system blocks must be plain text blocks');
    }
    if (!onlyKeys(block, ['type', 'text', 'cache_control'])) {
      throw new Error('unsupported system block parameter');
    }
    if (block.cache_control !== undefined) {
      // Strictly 5-minute ephemeral only (no `ttl: '1h'` 2x rate).
      if (!onlyKeys(block.cache_control, ['type']) || block.cache_control.type !== 'ephemeral') {
        throw new Error('only default 5-minute ephemeral system prompt caching is supported');
      }
      cacheBreakpoints += 1;
    }
  }
  if (cacheBreakpoints > 1) throw new Error('at most one system prompt cache breakpoint is supported');
  return { promptCaching: cacheBreakpoints === 1 };
}

export function prepareAiBudget(requestBody, env = {}) {
  if (!record(requestBody)) throw new Error('JSON object required');
  const body = { ...requestBody, model: requestBody.model ?? AI_MODEL };
  if (body.model !== AI_MODEL) throw new Error(`unsupported model: shared AI supports ${AI_MODEL} only`);
  const allowed = ['model', 'max_tokens', 'system', 'messages', 'stream', 'thinking', 'output_config', 'tools', 'tool_choice'];
  if (!onlyKeys(body, allowed)) throw new Error('unsupported AI request parameter: no safe cost bound');
  const maximum = quotaInteger(env.AI_MAX_OUTPUT_TOKENS, 4000, AI_MAX_OUTPUT_TOKENS_LIMIT);
  body.max_tokens = Math.min(maximum, quotaInteger(body.max_tokens, maximum));
  const systemCheck = body.system !== undefined ? checkSystemPrompt(body.system) : { promptCaching: false };
  if (body.stream !== undefined && typeof body.stream !== 'boolean') throw new Error('boolean stream required');
  if (body.thinking !== undefined && (!onlyKeys(body.thinking, ['type']) || !['adaptive', 'disabled'].includes(body.thinking.type))) throw new Error('unsupported thinking configuration');
  if (!Array.isArray(body.messages) || body.messages.length < 1 || body.messages.length > 64) throw new Error('1 to 64 messages required');
  for (const message of body.messages) {
    if (!onlyKeys(message, ['role', 'content']) || !['user', 'assistant'].includes(message.role)) throw new Error('user/assistant messages required');
    if (typeof message.content === 'string') continue;
    if (!Array.isArray(message.content) || message.content.length < 1 || message.content.length > 64) throw new Error('bounded message content required');
    for (const block of message.content) checkBlock(block, message.role);
  }
  if (body.messages[0].role !== 'user' || body.messages[body.messages.length - 1].role !== 'user') throw new Error('messages must start and end with a user turn');
  if (body.tools !== undefined && (!Array.isArray(body.tools) || body.tools.length > 32)) throw new Error('at most 32 custom tools supported');
  let searchToolCount = 0, searchTool = null;
  body.tools = body.tools?.map(tool => {
    if (tool?.type === WEB_SEARCH_TOOL_TYPE) {
      if (!paidWebSearchEnabled(env)) throw new Error('공용 AI 웹검색이 아직 활성화되지 않았습니다.');
      if (++searchToolCount > 1 || !onlyKeys(tool, ['type', 'name', 'max_uses', 'allowed_domains']) || tool.name !== 'web_search') throw new Error('bounded web_search configuration required');
      if (tool.allowed_domains !== undefined && (!Array.isArray(tool.allowed_domains) || tool.allowed_domains.length < 1 || tool.allowed_domains.length > 100
        || tool.allowed_domains.some(domain => typeof domain !== 'string' || !DOMAIN.test(domain)))) throw new Error('invalid search domain filter');
      searchTool = { ...tool, max_uses: quotaInteger(tool.max_uses, WEB_SEARCH_MAX_CALLS, WEB_SEARCH_MAX_CALLS) };
      return searchTool;
    }
    if (tool?.type !== undefined) throw new Error('unsupported paid tool');
    if (!onlyKeys(tool, ['name', 'description', 'input_schema', 'strict']) || !identifier(tool.name) || !record(tool.input_schema)
      || (tool.description !== undefined && typeof tool.description !== 'string') || (tool.strict !== undefined && typeof tool.strict !== 'boolean')) throw new Error('invalid custom tool');
    return tool;
  });
  if (body.tools === undefined) delete body.tools;
  if (searchToolCount && body.tools.length - 1 > WEB_SEARCH_MAX_FUNCTIONS) throw new Error('hosted search admits at most 12 custom tools');
  if (body.tool_choice !== undefined) {
    const choice = body.tool_choice;
    if (!onlyKeys(choice, ['type', 'name', 'disable_parallel_tool_use']) || !['auto', 'any', 'none', 'tool'].includes(choice.type)
      || (choice.type === 'tool') !== (choice.name !== undefined) || (choice.name !== undefined && !identifier(choice.name))
      || (choice.disable_parallel_tool_use !== undefined && typeof choice.disable_parallel_tool_use !== 'boolean')) throw new Error('unsupported tool choice');
    if (!body.tools?.length) throw new Error('tool_choice requires tools');
  }
  const config = body.output_config === undefined ? {} : body.output_config;
  if (!onlyKeys(config, ['effort', 'format']) || (config.effort !== undefined && !EFFORTS.includes(config.effort))) throw new Error('unsupported output configuration');
  if (config.format !== undefined && (!onlyKeys(config.format, ['type', 'schema']) || config.format.type !== 'json_schema' || !record(config.format.schema))) throw new Error('invalid JSON schema format');
  // The model's own default is medium; the shared route states the level so the deadline and the price follow the request.
  const effort = searchToolCount ? (SEARCH_EFFORTS.includes(config.effort) ? config.effort : 'low') : (config.effort || 'low');
  body.output_config = { ...config, effort };
  const text = JSON.stringify(body);
  // Refuse cache_control anywhere outside the validated 5-minute system prompt block (never on messages or tools).
  const nonSystemText = JSON.stringify({ messages: body.messages, tools: body.tools });
  if (/"cache_control"\s*:/.test(nonSystemText)) throw new Error('prompt caching is only supported on a bounded system block');
  const bytes = new TextEncoder().encode(text).byteLength;
  if (bytes > AI_REQUEST_MAX_BYTES) throw new Error('AI request exceeds the budgeted text limit');
  const inputTokenUpperBound = bytes + 8192 + body.messages.length * 1024 + (body.tools?.length || 0) * 4096;
  let longPromptPricing = inputTokenUpperBound > LONG_PROMPT_TOKENS;
  const [textInputRate, textOutputRate] = tokenRates(longPromptPricing);
  const cacheWriteReserveFactor = systemCheck.promptCaching ? CACHE_WRITE_5M_MULTIPLIER : 1;
  const textReservationMicroUsd = Math.ceil(inputTokenUpperBound * textInputRate * cacheWriteReserveFactor + body.max_tokens * textOutputRate);
  let reservationMicroUsd = textReservationMicroUsd, billedInputTokenUpperBound = inputTokenUpperBound;
  if (searchToolCount) {
    const calls = searchTool.max_uses;
    const turnContextUpperBound = inputTokenUpperBound + calls * SEARCH_CONTENT_TOKENS_PER_CALL + body.max_tokens;
    longPromptPricing = turnContextUpperBound > LONG_PROMPT_TOKENS;
    billedInputTokenUpperBound = (1 + calls) * turnContextUpperBound;
    const [inputRate, outputRate] = tokenRates(longPromptPricing);
    reservationMicroUsd = Math.ceil(calls * WEB_SEARCH_FEE_MICRO_USD_PER_CALL + billedInputTokenUpperBound * inputRate * cacheWriteReserveFactor + body.max_tokens * outputRate);
  }
  // searchReserveMicroUsd = the search-attributable part (fees + repeated turns + content); > 0 marks a searched budget.
  const searchReserveMicroUsd = searchToolCount ? Math.max(1, reservationMicroUsd - textReservationMicroUsd) : 0;
  return { body, reservationMicroUsd, monthlyCapMicroUsd: aiMonthlyBudgetMicroUsd(env), inputTokenUpperBound, billedInputTokenUpperBound, longPromptPricing,
    promptCaching: systemCheck.promptCaching, searchCalls: searchToolCount ? searchTool.max_uses : 0, searchReserveMicroUsd, accountingBasis: 'conservative-reservation-and-verified-usage-not-invoice', pricingAsOf: PRICING_AS_OF };
}

// The approved id and a dated snapshot of it (id-YYYYMMDD) are one priced model. Any other id is never priced by assumption.
export function isApprovedAiModel(model) {
  const id = String(model || '');
  return id === AI_MODEL || (id.startsWith(`${AI_MODEL}-`) && /^\d{8}$/.test(id.slice(AI_MODEL.length + 1)));
}

// A message that reached the caller with valid usage settles: a finished answer, a tool call the client will run, an
// answer stopped at max_tokens, a paused search turn and a classifier refusal are all billed by the provider.
// max_tokens includes thinking tokens, so they are never added a second time. Missing, negative or over-bound usage,
// more searches than admitted or a total above the reservation keeps the whole reservation.
const SETTLED_STOPS = ['end_turn', 'tool_use', 'max_tokens', 'stop_sequence', 'pause_turn', 'refusal'];
const count = value => value === undefined || value === null ? 0 : value;
export function verifiedAiCharge(message, budget) {
  if (!record(message) || message.type !== 'message' || message.role !== 'assistant' || !isApprovedAiModel(message.model)
    || !SETTLED_STOPS.includes(message.stop_reason) || typeof message.id !== 'string' || !message.id || !record(message.usage)) return null;
  const usage = message.usage;
  const input = usage.input_tokens, output = usage.output_tokens;
  const cacheWrite = count(usage.cache_creation_input_tokens), cacheRead = count(usage.cache_read_input_tokens);
  const serverTools = usage.server_tool_use === undefined || usage.server_tool_use === null ? {} : usage.server_tool_use;
  if (!record(serverTools)) return null;
  const calls = count(serverTools.web_search_requests);
  if (![input, output, cacheWrite, cacheRead, calls].every(value => Number.isSafeInteger(value) && value >= 0)) return null;
  if (Object.entries(serverTools).some(([name, value]) => name !== 'web_search_requests' && count(value) !== 0)) return null;
  const searched = budget.searchReserveMicroUsd > 0;
  const prompt = input + cacheWrite + cacheRead;
  if (calls > (searched ? budget.searchCalls : 0) || prompt > (searched ? budget.billedInputTokenUpperBound : budget.inputTokenUpperBound)
    || output > budget.body.max_tokens) return null;
  // A searched receipt adds up every turn of the server loop, so its prompt total can pass 100k when no single turn did;
  // it then settles at the long-prompt rates (conservative).
  const [inputRate, outputRate] = tokenRates(budget.longPromptPricing === true || prompt > LONG_PROMPT_TOKENS);
  const cacheWriteRate = budget.promptCaching === true ? CACHE_WRITE_5M_MULTIPLIER : CACHE_WRITE_MULTIPLIER;
  const cacheReadRate = budget.promptCaching === true ? CACHE_READ_5M_MULTIPLIER : 1;
  const amount = Math.max(1, Math.ceil(calls * WEB_SEARCH_FEE_MICRO_USD_PER_CALL + (input + cacheRead * cacheReadRate + cacheWrite * cacheWriteRate) * inputRate + output * outputRate));
  return amount <= budget.reservationMicroUsd ? amount : null;
}
