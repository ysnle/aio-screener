// The head sentence's length (DESIGN §6.1-1): the first sentence of every view is a conclusion a reader takes in at a
// glance — what happened or the state — in at most HEAD_MAX_CHARS characters; the reason and its numbers are the next
// sentence (the lede, src/ui/behaviors/head-rank.js). The sentence owners shape their first sentence by it and
// scripts/ci-screen-structure-check.mjs --face-words fails a rendered head over it.
export const HEAD_MAX_CHARS = 45;

/** The length the rule counts: whitespace collapsed, ends trimmed. */
export const headLength = (text) => String(text || '').replace(/\s+/g, ' ').trim().length;

/** True when `text` fits as a head sentence. */
export const fitsHead = (text) => headLength(text) <= HEAD_MAX_CHARS;
