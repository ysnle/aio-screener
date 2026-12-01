// 시장 상태's week-list input (market-story.js buildMarketStory) assembled once from the page root, so the screen and the
// chat's `week` read the same rows for the same clock. The briefing schedule's input is briefing-schedule-input.js.

/** The market-day stories' movers: a report one of them is about joins the week list whatever its index weight. */
export function storySymbolsOf(day) {
  const out = new Map();
  for (const item of Array.isArray(day?.narratives?.stories) ? day.narratives.stories : []) {
    // A story with only a few mentions does not make a company its party: one channel post tied CrowdStrike's report to
    // the forced-selling story (trend 'few', one ticker), and the list said the report would test that story.
    if (item?.trend === 'few') continue;
    for (const mover of Array.isArray(item?.movers) ? item.movers : []) if (mover?.sym && !out.has(mover.sym)) out.set(mover.sym, item.label);
  }
  return out;
}

/** buildMarketStory's input (without nowMs) from the root, the shared interpretation and the loaded artifacts. */
export function marketStoryInput(root, interpretation, { briefs = null, calendar = null, day = null } = {}) {
  const crossroads = interpretation?.crossroads || null;
  return { history: interpretation?.inputs?.history || root?._aioHistory || [], macroHistory: root?._aioMacroHistory || null, briefs, calendar,
    nextEvent: crossroads?.nextEvent || null, decidingEvent: crossroads?.decidingEvent || null,
    events: Array.isArray(crossroads?.events) ? crossroads.events : [], storySymbols: storySymbolsOf(day) };
}
