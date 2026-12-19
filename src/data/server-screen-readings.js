// The per-screen AI reading gate (public-data/data.json `screenReadings`, scripts/producer/screen-readings.mjs).
// The boot loader keeps the raw block (window._aioScreenReadings, src/data/server-data-loader.js); this route-side reader
// admits one screen's reading only when the producer verified it, its text is within the face's size and its basis is a
// close date. Anything else is no reading: the screen shows its facts alone.
import { countNumbers, SENTENCE_NUMBER_LIMIT } from '../domain/content/number-tokens.js';
import { isIsoDay } from '../domain/shared/session-date.js';
import { readingLimitsOf } from '../domain/ai/reading-limits.js';
import { stripReadingPublishers } from '../domain/content/publisher-attribution.js';

export const SCREEN_READING_SCHEMA = 'screen-readings.v1';
const MIN_CHARS = 60;

// "date 기준" is a packet field name copied into prose ("(12/12 보도, 12/12 date 기준)"): a date keeps "기준", a bare one
// goes with its bracket or its comma.
export function stripFieldPhrases(text) {
  return String(text ?? '')
    .replace(/(\d{1,2}\/\d{1,2})\s*date\s?기준/g, '$1 기준')
    .replace(/\s?[(（]\s*date\s?기준\s*[)）]/g, '')
    .replace(/[,，]?\s*(?<![A-Za-z])date\s?기준/g, '')
    .replace(/[(（]\s*[)）]/g, '')
    .replace(/[ \t]{2,}/g, ' ').replace(/[ \t]+([.,。，)])/g, '$1');
}

/** { text, blocks, basis, generatedAt } for `screen`, or null. A reading is blocks split by a blank line, within the screen's limits (reading-limits.js). */
export function serverScreenReading(root, screen) {
  const block = root?._aioScreenReadings;
  if (!block || block.schemaVersion !== SCREEN_READING_SCHEMA || !block.readings || typeof block.readings !== 'object') return null;
  const reading = block.readings[screen];
  if (reading?.eventKey && !(reading.validUntil > Date.now())) return null;
  if (!reading || reading.status !== 'verified' || typeof reading.text !== 'string') return null;
  // A reading published before the producer took publishers out of its attributions gets the same repair here, a wire
  // name sharing a bracket with a date included, and loses a raw field phrase the producer now blocks.
  const original = stripFieldPhrases(stripReadingPublishers(reading.text.trim()).text).trim();
  // Leave the breadth tally to the board: older prose counted unobserved series.
  const keepSentence = (sentence) => countNumbers(sentence) <= SENTENCE_NUMBER_LIMIT
    && !sentence.includes('나눠 접근하는 쪽이 맞')
    && !(screen === 'breadth' && /약화 신호[^.]*\d+개 중/.test(sentence));
  const blocks = original.split(/\n\s*\n/).map((block) => block.trim().split(/(?<=[.?!。])\s+/)
    .filter(keepSentence).join(' ')).filter(Boolean);
  // Apply the publication limit to older snapshots too, before checking the minimum length.
  const text = blocks.join('\n\n');
  const size = blocks.join(' ').length;
  const limits = readingLimitsOf(screen);
  if (size < MIN_CHARS || size > limits.chars || blocks.length > limits.blocks) return null;
  if (!isIsoDay(reading.basis)) return null;
  return { text, blocks, basis: reading.basis, generatedAt: reading.generatedAt || null };
}
