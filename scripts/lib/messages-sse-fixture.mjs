// The shared Worker's replies in the Claude Messages shape, for browser checks that mock the Worker's AI route: a streamed
// answer as Messages SSE frames (forwarded byte for byte by the Worker) and a finished non-streaming message.
import { AI_MODEL } from '../../src/domain/ai/worker-contract.js';

/** One text answer as Messages SSE: message_start, ping, one text block (one delta per piece), message_delta, message_stop. */
export function messagesSse(pieces, usage = { input_tokens: 12, output_tokens: 80 }) {
  return [
    { type: 'message_start', message: { id: 'msg_fixture', type: 'message', role: 'assistant', model: AI_MODEL, content: [], stop_reason: null, usage: { input_tokens: usage.input_tokens, output_tokens: 1 } } },
    { type: 'ping' }, { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } },
    ...(Array.isArray(pieces) ? pieces : [pieces]).map((text) => ({ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text } })),
    { type: 'content_block_stop', index: 0 },
    { type: 'message_delta', delta: { stop_reason: 'end_turn', stop_sequence: null }, usage: { output_tokens: usage.output_tokens } },
    { type: 'message_stop' }
  ].map((event) => `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`).join('');
}

/** A finished non-streaming message with one text block. */
export function messagesJson(text, usage = { input_tokens: 10, output_tokens: 20 }) {
  return { id: 'msg_fixture', type: 'message', role: 'assistant', model: AI_MODEL, stop_reason: 'end_turn', content: [{ type: 'text', text }], usage };
}
