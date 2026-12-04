// Which lines of the market story (market-story.js buildMarketOpening) each screen's AI reading reads beside its own
// figures (scripts/lib/screen-reading.mjs `story`). 오늘 and 시장 상태 read the whole opening and are not listed.
import { claim, say } from '../../shared/claim.js';
const lines = (...ids) => Object.freeze(ids);
export const SCREEN_STORY = Object.freeze({
  breadth: lines('session', 'split'),
  macro: lines('session', 'rates'),
  sentiment: lines('session', 'volatility'),
  fxbond: lines('rates', 'dollar'),
  themes: lines('session', 'gathered', 'rotation', 'spread', 'split'),
  korea: lines('session', 'spread'),
  charts: lines('session', 'spread')
});

// What each screen shows of the story on its face (ui/components/story-tie.js): ONE line answering that screen's own
// question, the first of its list that has text — 'tie' is the screen's own sentence (screen-tie.js: its verdict beside
// the session's shape), any other id an opening line the screen owns (테마와 섹터 owns which groups led and where the move gathered). The full
// reading lives on 오늘 and 시장 상태; a screen with none of its lines today shows the session's one-line summary and a
// link to 오늘, never the paragraph.
export const SCREEN_FACE = Object.freeze({
  breadth: lines('tie'),
  macro: lines('tie'),
  sentiment: lines('tie'),
  fxbond: lines('tie'),
  themes: lines('rotation', 'gathered', 'tie'),
  korea: lines('tie'),
  charts: lines('tie')
});

// 오늘's own lines, in order: the session, where the fall stands and what kind of fall it is. The other lines belong to
// 시장 상태 (the other markets, the rebound, the earnings outlook, the record) or 테마와 섹터 (where the move gathered); 오늘
// links to them. The static shell's first paint (scripts/build-scenario-state.mjs openingStory) carries the same lines.
export const HOME_LINES = lines('session', 'lede', 'diagnosis');

/**
 * The one face line of `screen`: { line: { id, label, said }, summary } — `summary` true when it is the session's one-line
 * summary (the caller adds the link to 오늘). null without an opening or any text.
 * @param {string} screen one of SCREEN_FACE's keys
 * @param {{opening?: object|null, tie?: {said: {text: string}}|null}} input `tie`: screen-tie.js screenTieOf's result
 */
export function screenFaceLine(screen, { opening = null, tie = null } = {}) {
  if (!opening?.available) return null;
  for (const id of SCREEN_FACE[screen] || []) {
    const line = id === 'tie' ? (tie?.said?.text ? { id: 'tie', label: '', said: tie.said } : null)
      : opening.lines?.find((row) => row.id === id && row.said?.text) || null;
    if (line) return { line, summary: false };
  }
  // The fallback is the session's interpreting sentence (12/3 replay: the four-figure moves line was identical on four
  // screens and read nothing); the moves alone only when the session has no shape.
  const shape = opening.session?.shape;
  const asOf = opening.asOf || null;
  if (shape?.text && asOf) return { line: { id: 'summary', label: '', said: say('{d.date} {s}', { d: claim({ subject: 'us-session', measure: 'close', asOf }), s: shape }) }, summary: true };
  const moves = opening.session?.moves;
  return moves?.text ? { line: { id: 'summary', label: '', said: moves }, summary: true } : null;
}
