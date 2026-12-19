import { isPlainRecord } from './http';

export interface AiReceiptObserver {
  push(chunk: Uint8Array): void;
  finish(): unknown;
}

interface StreamedMessageState {
  type: 'message';
  role: unknown;
  id: unknown;
  model: unknown;
  stop_reason: string | null;
  usage: Record<string, unknown>;
}

/**
 * Observes Anthropic Messages JSON or SSE bytes without modifying the forwarded stream.
 * Any malformed, truncated, oversized, or errored receipt yields null so the reservation is retained.
 */
export function createAiReceiptObserver(contentType: string | null | undefined): AiReceiptObserver {
  const isSse = /^text\/event-stream(?:;|$)/i.test(contentType ?? '');
  const decoder = new TextDecoder();
  let buffer = '';
  let bytes = 0;
  let invalid = false;
  let message: StreamedMessageState | null = null;
  let stopped = false;

  const frameMaximum = 2 * 1024 * 1024;
  const streamMaximum = isSse ? 32 * 1024 * 1024 : frameMaximum;

  const parseFrame = (frame: string): void => {
    const data = frame
      .split(/\r?\n/)
      .filter((line) => line.startsWith('data:'))
      .map((line) => line.slice(5).trimStart())
      .join('\n');
    if (!data) return;
    if (
      data.startsWith('{"type":"content_block_delta"') ||
      data.startsWith('{"type": "content_block_delta"')
    ) {
      return;
    }
    try {
      const event: unknown = JSON.parse(data);
      if (!isPlainRecord(event)) {
        invalid = true;
        return;
      }
      const eventType = event['type'];
      if (eventType === 'message_start' && isPlainRecord(event['message']) && message === null) {
        const msg = event['message'];
        const usage = isPlainRecord(msg['usage']) ? { ...msg['usage'] } : {};
        message = {
          type: 'message',
          role: msg['role'],
          id: msg['id'],
          model: msg['model'],
          stop_reason: null,
          usage,
        };
      } else if (eventType === 'message_delta' && message !== null && !stopped) {
        if (isPlainRecord(event['delta']) && typeof event['delta']['stop_reason'] === 'string') {
          message.stop_reason = event['delta']['stop_reason'];
        }
        if (isPlainRecord(event['usage'])) {
          message.usage = { ...message.usage, ...event['usage'] };
        }
      } else if (eventType === 'message_stop' && message !== null && !stopped) {
        stopped = true;
      } else if (
        eventType === 'error' ||
        eventType === 'message_start' ||
        eventType === 'message_delta' ||
        eventType === 'message_stop'
      ) {
        invalid = true;
      }
    } catch {
      invalid = true;
    }
  };

  const consumeFrames = (): void => {
    for (;;) {
      const match = /\r?\n\r?\n/.exec(buffer);
      if (!match) break;
      parseFrame(buffer.slice(0, match.index));
      buffer = buffer.slice(match.index + match[0].length);
    }
    if (buffer.length > frameMaximum) invalid = true;
  };

  return {
    push(chunk: Uint8Array): void {
      if (invalid) return;
      bytes += chunk.byteLength;
      if (bytes > streamMaximum) {
        invalid = true;
        buffer = '';
        return;
      }
      buffer += decoder.decode(chunk, { stream: true });
      if (isSse) consumeFrames();
    },
    finish(): unknown {
      if (invalid) return null;
      buffer += decoder.decode();
      if (isSse) {
        consumeFrames();
        return !invalid && !buffer.trim() && stopped ? message : null;
      }
      try {
        return JSON.parse(buffer) as unknown;
      } catch {
        return null;
      }
    },
  };
}
