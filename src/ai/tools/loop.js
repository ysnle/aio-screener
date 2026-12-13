// The tool rounds of one chat request (src/ui/chat/panel.js callSharedAi drives them) on the Claude Messages shape: which
// tool_use blocks a finished message asked for, the request fields of each round, the assistant turn and the one user turn
// of tool_result blocks appended for the next request, and running a round's calls in parallel within the per-request
// limits. Pure apart from running the tools.
import { runTool, toolDefinitions, toolStatusLine, toolsPromptBlock } from './registry.js';

/** At most two tool rounds and six calls per request; each call has eight seconds; the Worker admits 64 messages. */
export const TOOL_LOOP_LIMITS = Object.freeze({ rounds: 2, calls: 6, callTimeoutMs: 8000, messages: 64 });
const IDENTIFIER = /^[A-Za-z0-9_-]{1,128}$/;
const THINKING = ['thinking', 'redacted_thinking'];
const plainObject = (value) => !!value && typeof value === 'object' && !Array.isArray(value);
const blocksOf = (message) => (Array.isArray(message?.content) ? message.content.filter(Boolean) : []);

/** The client tool calls of a finished message: its tool_use blocks, in order. */
export function toolUsesOf(message) {
  return blocksOf(message).filter((block) => block.type === 'tool_use');
}

/** A call the Worker and the runner can both take: an id, a tool name and an input object. */
export function isWellFormedCall(block) {
  return !!block && block.type === 'tool_use' && typeof block.id === 'string' && block.id.length > 0 && block.id.length <= 256
    && typeof block.name === 'string' && IDENTIFIER.test(block.name) && plainObject(block.input);
}

/** The hosted tools of a body (the web search tool attachNativeSearch added: it has a `type`, custom tools have none). */
export function hostedToolsOf(body) {
  return Array.isArray(body?.tools) ? body.tools.filter((tool) => tool && tool.type !== undefined) : [];
}

const PSEUDO_TOOL_CALL = /<invoke\s+name=|<function_calls>|<parameter\s+name=/;
const PSEUDO_TOOL_CALL_NOTE = '도구는 더 호출할 수 없습니다. 도구 호출 문법을 쓰지 말고, 지금까지 받은 자료만으로 한국어로 답하세요. 확인하지 못한 내용은 확인하지 못했다고 쓰세요.';
/** The text of a round without the tool calls it wrote out as text (from the first one to the end). */
export const stripPseudoToolCalls = (text) => { const at = String(text || '').search(PSEUDO_TOOL_CALL); return at < 0 ? String(text || '') : String(text).slice(0, at).trimEnd(); };
const searchToolName = (hosted) => hosted[0]?.name || 'web_search';

/**
 * The tool fields of a request: the hosted tools first, then the data tools. The first request keeps a forced search
 * ({ type: 'tool', name: 'web_search' }); later rounds are auto (or searchFollowUpFields while a forced search has not
 * run); the last allowed request sets tool_choice none so the model must answer. Parallel calls are the default.
 */
export function toolRequestFields({ final = false, hosted = [], choice = { type: 'auto' } } = {}) {
  return { tools: [...hosted, ...toolDefinitions()], tool_choice: final ? { type: 'none' } : choice };
}

/**
 * The follow-up of a request that must search when no search has run yet: the hosted tools alone, with the search forced
 * by name, so the only tool the model can call is the search. A forced first request can be answered with a data call
 * alone, and an auto follow-up could then end with no search. The Worker's per-request search cap (max_uses) is unchanged.
 */
export function searchFollowUpFields(hosted = []) {
  return { tools: [...hosted], tool_choice: { type: 'tool', name: searchToolName(hosted) } };
}

/** Whether a message ran a hosted search: a billed search in its usage, or a server_tool_use / search result block. */
export function searchedIn(message) {
  // A result block decides when there is one: a search that came back as an error (web_search_tool_result_error) found
  // nothing and is not a search that ran, whatever the usage counts.
  const results = blocksOf(message).filter((block) => block.type === 'web_search_tool_result');
  if (results.length) return results.some((block) => Array.isArray(block.content));
  const requests = message?.usage?.server_tool_use?.web_search_requests;
  return Number.isInteger(requests) && requests > 0;
}

/** A forced tool_choice: any tool, or one named tool. */
const forced = (choice) => choice?.type === 'any' || choice?.type === 'tool';

/**
 * The replayed assistant turns without thinking blocks. A thinking block is valid only while the system prompt, the tools
 * and every earlier message are byte-identical to the request that produced it, so a round that changes them sends none.
 */
export function withoutThinking(messages) {
  return (Array.isArray(messages) ? messages : []).map((message) => (message?.role === 'assistant' && Array.isArray(message.content)
    && message.content.some((block) => THINKING.includes(block?.type))
    ? { role: 'assistant', content: message.content.filter((block) => !THINKING.includes(block?.type)) } : message));
}

const isToolTurn = (message) => message?.role === 'assistant' && Array.isArray(message.content) && message.content.some((block) => block?.type === 'tool_use');

/**
 * The next request's messages: the earlier messages, the assistant turn exactly as returned (every block, unmodified) and
 * one user turn holding every tool_result of the round. Over the Worker's message limit the oldest conversation turns
 * leave first: never the question that started the tool rounds, never a tool turn (each tool_use turn stays next to its
 * tool_result turn), and the first message is always a user turn.
 */
export function appendToolTurn(messages, assistant, results, { maxMessages = TOOL_LOOP_LIMITS.messages } = {}) {
  const next = [...(Array.isArray(messages) ? messages : []), { role: 'assistant', content: blocksOf(assistant) }, { role: 'user', content: results }];
  const firstTool = next.findIndex(isToolTurn);
  let question = firstTool > 0 ? firstTool - 1 : next.length - 1;
  while (next.length > maxMessages && question > 0) {
    next.shift(); question -= 1;
    while (question > 0 && next[0]?.role !== 'user') { next.shift(); question -= 1; }
  }
  return next;
}

const abortError = () => { try { return new DOMException('The chat request was cancelled.', 'AbortError'); } catch (_) { const error = new Error('The chat request was cancelled.'); error.name = 'AbortError'; return error; } };

function bounded(promise, ms) {
  let timer = null;
  return Promise.race([promise, new Promise((resolve) => { timer = setTimeout(() => resolve({ ok: false, text: '자료 요청이 시간 안에 끝나지 않아 이 자료는 없습니다.', entities: [] }), ms); })])
    .finally(() => clearTimeout(timer));
}

function untilAborted(promise, signal) {
  if (!signal) return promise;
  if (signal.aborted) return Promise.reject(abortError());
  let onAbort = null;
  return Promise.race([promise, new Promise((_, reject) => { onAbort = () => reject(abortError()); signal.addEventListener('abort', onAbort, { once: true }); })])
    .finally(() => signal.removeEventListener('abort', onAbort));
}

/**
 * Runs one round's calls in parallel. Calls past the request's remaining budget are not run; each gets a result saying
 * the limit was reached. Rejects with an AbortError when `signal` aborts. Resolves to
 * { outputs: tool_result blocks, results: [{ name, ok, text, asOf, entities }], used: calls run so far }.
 */
export async function runToolCalls(asked, { root = globalThis, now = Date.now(), used = 0, signal = null, limits = TOOL_LOOP_LIMITS, run = runTool } = {}) {
  // A cancelled question starts no tool, not even one whose turn comes a tick later.
  if (signal?.aborted) throw signal.reason || abortError();
  // One call per id: a repeated id is the same call, run once and answered once (two results for one id are refused).
  const seen = new Set();
  const calls = (Array.isArray(asked) ? asked : []).filter((call) => !seen.has(call?.id) && seen.add(call?.id));
  const room = Math.max(0, limits.calls - used);
  const start = (call) => Promise.resolve().then(() => {
    if (signal?.aborted) throw signal.reason || abortError();
    return run(call.name, call.input, { root, now, signal });
  });
  const results = await untilAborted(Promise.all(calls.map((call, index) => (index < room
    ? bounded(start(call).catch(() => ({ ok: false, text: '자료를 읽는 중 오류가 나서 이 자료는 없습니다.', entities: [] })), limits.callTimeoutMs)
    : Promise.resolve({ ok: false, text: `이 질문의 자료 요청 한도(${limits.calls}건)를 넘어 실행하지 않았습니다. 지금 있는 자료로 답하세요.`, entities: [] })))), signal);
  return {
    outputs: calls.map((call, index) => ({ type: 'tool_result', tool_use_id: call.id, content: String(results[index]?.text || '') || '자료가 없습니다.' })),
    results: calls.map((call, index) => ({ name: call.name, ok: results[index]?.ok === true, text: String(results[index]?.text || ''), asOf: results[index]?.asOf || null, entities: results[index]?.entities || [] })),
    used: used + Math.min(calls.length, room)
  };
}

/**
 * The tool loop of one chat request, driven by callSharedAi (src/ui/chat/panel.js). `body` is the next request's body: the
 * plain body with the tools attached, each round's follow-up, or the plain body again after the one fallback.
 * `observe(evt)` reads each stream event of a round (`beginRound()` resets it); `hidingText()` is true once the round
 * announced a tool_use block, so its text is not shown. `advance(message)` takes the round's message rebuilt from the
 * stream (src/domain/ai/messages-payload.js createMessageAssembler) and resolves true when another request is needed (the
 * round's calls ran, hooks.onStatus before, hooks.onResults after, or a malformed call took the fallback) and false when
 * the answer is final. `refused(status)` takes the fallback for a refused tools request. Rejects with an AbortError when
 * `signal` aborts while the calls run. When the plain body carries hosted search, every request keeps it beside the data
 * tools: the provider runs the searches inside a response (the Worker caps them per request), the client runs the tool_use
 * calls, and the round and call limits count client calls only. When the plain body must search and the round ran none,
 * the next request offers the search alone (searchFollowUpFields): a requested search is never skipped by a data call.
 *
 * The assistant turn of a round is replayed exactly as returned, thinking blocks included, while `system` and `tools` stay
 * byte-identical. A round whose `fit` changes the system prompt, or whose follow-up offers a different tool list, removes
 * every thinking block from the replayed turns and sends thinking disabled for the rest of the question.
 */
export function createToolSession(plainBody, hooks = {}, { root = globalThis, signal = null, fit = null, limits = TOOL_LOOP_LIMITS,
  run = (calls, options) => runToolCalls(calls, { ...options, root, limits }) } = {}) {
  const hosted = hostedToolsOf(plainBody);
  const mustSearch = hosted.length > 0 && forced(plainBody?.tool_choice);
  let body = { ...plainBody, ...toolRequestFields({ hosted, choice: mustSearch ? { type: 'tool', name: searchToolName(hosted) } : { type: 'auto' } }) };
  // The provider refuses a forced tool call (any / a named tool) together with thinking, so a question that must search
  // runs with thinking off from its first request.
  let rounds = 0, used = 0, fellBack = false, hiding = false, searched = false, rewrites = 0, thinkingDropped = mustSearch;
  if (mustSearch) body = { ...body, thinking: { type: 'disabled' } };
  const toolBasis = [];
  const fallback = () => { if (fellBack) return false; fellBack = true; body = plainBody; toolBasis.length = 0; return true; };
  const hook = (name, value) => { try { if (typeof hooks?.[name] === 'function') hooks[name](value); } catch (_) { /* a closed panel */ } };
  const dropThinking = (next) => { thinkingDropped = true; return { ...next, messages: withoutThinking(next.messages), thinking: { type: 'disabled' } }; };
  return {
    get body() { return body; },
    get rounds() { return rounds; },
    get calls() { return used; },
    get searched() { return searched; },
    get basis() { return toolBasis.slice(); },
    get rewrites() { return rewrites; },
    get thinkingDropped() { return thinkingDropped; },
    keySuffix: () => (fellBack ? ':plain' : rounds ? `:r${rounds}` : '') + (rewrites ? `:w${rewrites}` : ''),
    // A response the provider cut before any answer text (thinking only, stopped at max_tokens, or a paused search turn) is
    // asked once more at low effort with no further tool calls, so the reader never gets an empty answer.
    rewriteEmpty(stopReason, text) {
      if (rewrites || !['max_tokens', 'pause_turn'].includes(String(stopReason)) || String(text || '').trim()) return false;
      rewrites += 1;
      body = { ...body, output_config: { ...(body.output_config || {}), effort: 'low' }, ...(body.tools?.length ? { tool_choice: { type: 'none' } } : {}) };
      return true;
    },
    // A round that may not call tools sometimes writes the calls out as text instead (chat eval 2026-12-06: 214
    // `<invoke name="web_search">` blocks until the length limit). Such text is never shown; the round is asked once
    // more with the instruction to answer from what it has.
    pseudoCall: (text) => PSEUDO_TOOL_CALL.test(String(text || '')),
    stripPseudoCalls: stripPseudoToolCalls,
    rewritePseudoCall(text) {
      if (rewrites || !PSEUDO_TOOL_CALL.test(String(text || ''))) return false;
      rewrites += 1;
      body = { ...body, messages: [...body.messages, { role: 'user', content: PSEUDO_TOOL_CALL_NOTE }], ...(body.tools?.length ? { tool_choice: { type: 'none' } } : {}) };
      return true;
    },
    // Only a refusal that is about the tools is worth one request without them; any other 400 is the caller's error.
    refused: (status, detail = '') => status === 400 && /\b(?:tools?|tool_use|tool_choice|input_schema|functions?|web_search|search|schema)\b|(?<![가-힣])(?:웹검색|검색|도구)/i.test(String(detail)) && fallback(),
    beginRound() { hiding = false; },
    observe(evt) {
      if (evt?.type === 'content_block_start' && evt.content_block?.type === 'tool_use') hiding = true;
    },
    hidingText: () => hiding,
    async advance(message) {
      if (searchedIn(message)) searched = true;
      if (fellBack || message?.stop_reason !== 'tool_use' || body.tool_choice?.type === 'none') return false;
      const asked = toolUsesOf(message);
      if (!asked.length) return false;
      if (!asked.every(isWellFormedCall)) return fallback();
      hook('onStatus', toolStatusLine(asked, root));
      const ran = await run(asked, { used, signal });
      if (signal?.aborted) throw signal.reason || abortError();
      used = ran.used;
      rounds += 1;
      for (const { name, ok, asOf, entities } of ran.results) if (ok && asOf) toolBasis.push({ name, asOf, entities });
      hook('onResults', ran.results);
      const messages = appendToolTurn(body.messages, message, ran.outputs, { maxMessages: limits.messages });
      const fields = mustSearch && !searched ? searchFollowUpFields(hosted) : toolRequestFields({ hosted, final: rounds >= limits.rounds || used >= limits.calls });
      const system = typeof fit === 'function' ? fit(messages) : body.system;
      let next = { ...body, system, messages, ...fields };
      if (thinkingDropped || system !== body.system || JSON.stringify(fields.tools) !== JSON.stringify(body.tools)) next = dropThinking(next);
      body = next;
      return true;
    }
  };
}

/** The reference text with the successful tool texts ahead of it (so the reference figure limit never drops them). */
export function withToolReference(results, referenceText = '') {
  const found = (Array.isArray(results) ? results : []).filter((result) => result?.ok && result.text).map((result) => result.text);
  return found.length ? `${found.join('\n\n')}\n\n${referenceText || ''}` : referenceText || '';
}

/** The chat-facing kit (window.AIO.chatTools) bound to the page root. */
export function chatToolKit(root = globalThis) {
  return Object.freeze({
    limits: TOOL_LOOP_LIMITS,
    promptBlock: (options) => toolsPromptBlock(options),
    reference: (results, referenceText) => withToolReference(results, referenceText),
    // Which "사용한 근거" badges a round's successful calls earn: the flags the answer's badge row reads
    // (src/ai/context/choosing-blocks.js BADGES), so every tool that returned facts shows in the row.
    usedEvidence: (results) => {
      const names = (Array.isArray(results) ? results : []).filter((result) => result?.ok).map((result) => String(result.name));
      const any = (list) => names.some((name) => list.includes(name));
      return { ticker: any(['fundamentals', 'company_story', 'consensus']), fundamentals: any(['fundamentals']), technical: any(['price_history', 'technicals', 'trend']), news: any(['news']), screener: any(['screen']),
        flow: any(['money_flow']), macro: any(['macro']), record: any(['scenario_record']), reference: any(['reference']) };
    },
    session: (plainBody, hooks, options = {}) => createToolSession(plainBody, hooks, { ...options, root })
  });
}
