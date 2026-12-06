// Observe upstream usage without modifying the Messages JSON/SSE bytes.
// A malformed, truncated, failed, oversized or cancelled receipt never refunds.
// A streamed receipt is rebuilt from message_start (id, model, first usage), each message_delta (stop_reason and the
// cumulative usage) and message_stop; a JSON receipt is the message itself.
export function createAiReceiptObserver(contentType) {
  const isSse = /^text\/event-stream(?:;|$)/i.test(contentType || '');
  const decoder = new TextDecoder();
  let buffer = '';
  let bytes = 0;
  let invalid = false;
  let message = null;
  let stopped = false;
  // A 16k-token streamed answer sends ~200-250 bytes per delta frame. SSE bounds memory per pending frame (2 MB) and the
  // whole stream at 32 MB; JSON stays 2 MB.
  const maximum = 2 * 1024 * 1024;
  const streamMaximum = isSse ? 32 * 1024 * 1024 : maximum;
  const parseFrame = frame => {
    const data = frame.split(/\r?\n/).filter(line => line.startsWith('data:')).map(line => line.slice(5).trimStart()).join('\n');
    if (!data) return;
    if (data.startsWith('{"type":"content_block_delta"') || data.startsWith('{"type": "content_block_delta"')) return; // deltas carry no usage; skip the parse
    try {
      const event = JSON.parse(data);
      if (event.type === 'message_start' && event.message && typeof event.message === 'object' && !message) {
        message = { type: 'message', role: event.message.role, id: event.message.id, model: event.message.model, stop_reason: null, usage: { ...(event.message.usage || {}) } };
      } else if (event.type === 'message_delta' && message && !stopped) {
        if (event.delta && typeof event.delta.stop_reason === 'string') message.stop_reason = event.delta.stop_reason;
        if (event.usage && typeof event.usage === 'object') message.usage = { ...message.usage, ...event.usage };
      } else if (event.type === 'message_stop' && message && !stopped) stopped = true;
      else if (event.type === 'error' || event.type === 'message_start' || event.type === 'message_delta' || event.type === 'message_stop') invalid = true;
    } catch { invalid = true; }
  };
  const consumeFrames = () => {
    let match;
    while ((match = /\r?\n\r?\n/.exec(buffer))) {
      parseFrame(buffer.slice(0, match.index));
      buffer = buffer.slice(match.index + match[0].length);
    }
    if (buffer.length > maximum) invalid = true;
  };
  return {
    push(chunk) {
      if (invalid) return;
      bytes += chunk.byteLength;
      if (bytes > streamMaximum) { invalid = true; buffer = ''; return; }
      buffer += decoder.decode(chunk, { stream: true });
      if (isSse) consumeFrames();
    },
    finish() {
      if (invalid) return null;
      buffer += decoder.decode();
      if (isSse) {
        consumeFrames();
        // The terminal event must be a complete SSE frame, not a partial suffix.
        return !invalid && !buffer.trim() && stopped ? message : null;
      }
      try { return JSON.parse(buffer); } catch { return null; }
    }
  };
}
