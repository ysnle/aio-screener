// Which lines of the market story (market-story.js buildMarketOpening) each screen's AI reading reads beside its own
// figures (scripts/lib/screen-reading.mjs `story`). 오늘 and 시장 상태 read the whole opening and are not listed.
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
// the session's shape), any other id an opening line the screen owns (테마와 섹터 owns which groups led and where the move
// gathered). A screen with none of its lines today shows none: the session's summary stood on six screens word for word
// (12/3), and the day's other clauses are the day narrative's (day-narrative.js).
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
 * The one face line of `screen`: { line: { id, label, said } }, or null without an opening or any of its lines.
 * @param {string} screen one of SCREEN_FACE's keys
 * @param {{opening?: object|null, tie?: {said: {text: string}}|null}} input `tie`: screen-tie.js screenTieOf's result
 */
export function screenFaceLine(screen, { opening = null, tie = null } = {}) {
  if (!opening?.available) return null;
  for (const id of SCREEN_FACE[screen] || []) {
    const line = id === 'tie' ? (tie?.said?.text ? { id: 'tie', label: '', said: tie.said } : null)
      : opening.lines?.find((row) => row.id === id && row.said?.text) || null;
    if (line) return { line };
  }
  return null;
}
