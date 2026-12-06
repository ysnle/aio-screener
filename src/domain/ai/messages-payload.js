// One reading of a Claude Messages payload from the shared Worker: the completed JSON message (the producers through
// scripts/lib/ai-shared-analysis.mjs, the browser's non-streaming readings in src/data/providers/shared-reading-request.js)
// and the streamed events rebuilt into the same message (the chat, src/ui/chat/panel.js, and its tool loop). Pure.
import { AI_MODEL } from './worker-contract.js';

/** The approved model id or a dated snapshot of it (id-YYYYMMDD), as the Worker prices it (worker/ai-budget.mjs). */
export function isSharedAiModel(model) {
  const id = String(model || '');
  return id === AI_MODEL || (id.startsWith(`${AI_MODEL}-`) && /^\d{8}$/.test(id.slice(AI_MODEL.length + 1)));
}

const blocksOf = (message) => (Array.isArray(message?.content) ? message.content.filter((block) => block && typeof block === 'object') : []);

/**
 * The answer text of a message: its text blocks joined in order. A text block that carries citations ends where the cited
 * span ends, so one sentence can run across blocks: they join with '' (never '\n'). Thinking and tool blocks are skipped.
 */
export function messageText(message) {
  return blocksOf(message).filter((block) => block.type === 'text' && typeof block.text === 'string').map((block) => block.text).join('');
}

/**
 * The assistant's text of a finished message from the shared model, or null. A finished message stopped at end_turn or a
 * stop sequence. A message cut at max_tokens returns null like the old incomplete response did (a cut reading is not
 * published); so do a classifier refusal, a paused search turn (pause_turn), a turn that asks for client tools
 * (tool_use), another model and an empty answer.
 */
export function extractMessageText(payload) {
  if (payload?.type !== 'message' || payload.role !== 'assistant' || payload.error || !isSharedAiModel(payload.model)
    || !['end_turn', 'stop_sequence'].includes(payload.stop_reason) || !Array.isArray(payload.content)) return null;
  return messageText(payload).trim() || null;
}

/**
 * Token usage and hosted-search calls of one message. Input counts every prompt token the provider billed (cache tokens
 * included, although the shared route never asks for caching); searches are usage.server_tool_use.web_search_requests,
 * or the web_search server_tool_use blocks when a receipt carries no count.
 */
export function sharedAiUsage(payload) {
  const usage = payload?.usage || {};
  const n = (value) => (typeof value === 'number' && value > 0 && value < Infinity ? value : 0);
  const reported = usage.server_tool_use?.web_search_requests;
  return {
    inputTokens: n(usage.input_tokens) + n(usage.cache_creation_input_tokens) + n(usage.cache_read_input_tokens),
    outputTokens: n(usage.output_tokens),
    searchCalls: Number.isInteger(reported) && reported >= 0 ? reported
      : blocksOf(payload).filter((block) => block.type === 'server_tool_use' && block.name === 'web_search').length
  };
}

/** The cited web sources of a message's text blocks, in order: [{ url, title }]. */
export function messageCitations(message) {
  return blocksOf(message).filter((block) => block.type === 'text' && Array.isArray(block.citations))
    .flatMap((block) => block.citations).filter((citation) => citation && typeof citation.url === 'string')
    .map((citation) => ({ url: citation.url, title: typeof citation.title === 'string' ? citation.title : '' }));
}

/**
 * The error codes of the message's failed searches. A failed search is still HTTP 200: its web_search_tool_result content
 * is an object { type: 'web_search_tool_result_error', error_code } instead of the list of results.
 */
export function messageSearchErrors(message) {
  return blocksOf(message).filter((block) => block.type === 'web_search_tool_result' && block.content && !Array.isArray(block.content))
    .map((block) => String(block.content.error_code || 'unavailable'));
}

const copy = (value) => JSON.parse(JSON.stringify(value));

/**
 * Rebuilds one streamed message from its SSE events, so a tool round can replay the assistant turn exactly as the API
 * returned it: text with its citations, thinking with its signature, tool_use and server_tool_use with their input parsed
 * from the concatenated input_json_delta (an empty string is {}), web_search_tool_result as given at its start. `observe`
 * takes every event (ping and unknown types are ignored); `message()` returns { id, type, role, model, content,
 * stop_reason, usage } with the blocks in index order. A tool input that does not parse is left null, so the caller sees
 * a malformed call instead of a guessed one.
 */
export function createMessageAssembler() {
  let head = {}, stopReason = null, usage = null;
  const blocks = [], partialJson = [];
  return {
    observe(evt) {
      if (!evt || typeof evt !== 'object') return;
      if (evt.type === 'message_start') {
        head = evt.message || {};
        usage = head.usage ? { ...head.usage } : null;
        stopReason = head.stop_reason || null;
      } else if (evt.type === 'content_block_start' && Number.isInteger(evt.index) && evt.content_block) {
        blocks[evt.index] = copy(evt.content_block);
        partialJson[evt.index] = '';
      } else if (evt.type === 'content_block_delta' && blocks[evt.index] && evt.delta) {
        const block = blocks[evt.index], delta = evt.delta;
        if (delta.type === 'text_delta') block.text = (block.text || '') + String(delta.text || '');
        else if (delta.type === 'input_json_delta') partialJson[evt.index] += String(delta.partial_json || '');
        else if (delta.type === 'thinking_delta') block.thinking = (block.thinking || '') + String(delta.thinking || '');
        else if (delta.type === 'signature_delta') block.signature = (block.signature || '') + String(delta.signature || '');
        else if (delta.type === 'citations_delta' && delta.citation) (block.citations = Array.isArray(block.citations) ? block.citations : []).push(copy(delta.citation));
      } else if (evt.type === 'content_block_stop' && blocks[evt.index]) {
        const block = blocks[evt.index], json = partialJson[evt.index];
        if ((block.type === 'tool_use' || block.type === 'server_tool_use') && json) {
          try { const input = JSON.parse(json); block.input = input && typeof input === 'object' && !Array.isArray(input) ? input : null; } catch (_) { block.input = null; }
        }
      } else if (evt.type === 'message_delta') {
        if (evt.delta && evt.delta.stop_reason !== undefined) stopReason = evt.delta.stop_reason;
        if (evt.usage) usage = { ...(usage || {}), ...evt.usage };
      }
    },
    message() {
      return { id: head.id || null, type: 'message', role: 'assistant', model: head.model || null,
        content: blocks.filter(Boolean), stop_reason: stopReason, usage };
    }
  };
}
