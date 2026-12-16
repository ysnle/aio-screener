// 시장 상태's week-list input (market-story.js buildMarketStory) assembled once from the page root, so the screen and the
// chat's `week` read the same rows for the same clock. The briefing schedule's input is briefing-schedule-input.js.
import { RELEASE_NAMES } from '../../domain/briefing/schedule.js';
import { announceInput } from '../input-landed.js';

// The release board (macro-releases.js builds the whole 매크로 board from indicators.js, ~13 KB) is read only for a passed
// official release that has a printed result (releaseOutcome's ids), so it loads then instead of with 오늘 and
// 시장 상태; until it lands such an item reads "발표 시각 지남, 결과 반영 전", and its landing repaints the route through
// '_aioMacroReleases' (route-inputs.js OPENING_INPUTS).
let releasesModule = null;
let releasesLoading = null;
export function loadMacroReleases(root) {
  return (releasesLoading ||= import('../../domain/briefing/macro-releases.js').then((module) => { releasesModule = module; announceInput(root, '_aioMacroReleases'); return module; })
    .catch(() => { releasesLoading = null; return null; }));
}
export const macroReleasesLoaded = () => !!releasesModule;
function releasesReader(root, nowMs) {
  let list = null;
  return (event) => {
    if (!Object.hasOwn(RELEASE_NAMES, event?.id)) return [];
    if (releasesModule) return (list ||= releasesModule.macroReleasesFor(root, { nowMs }));
    loadMacroReleases(root);
    return null;
  };
}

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
export function marketStoryInput(root, interpretation, { briefs = null, calendar = null, day = null, nowMs = Date.now() } = {}) {
  const crossroads = interpretation?.crossroads || null;
  // A passed watched item's outcome (watched-outcome.js) reads the after-hours prints and the release board as the screens hold them.
  return { history: interpretation?.inputs?.history || root?._aioHistory || [], macroHistory: root?._aioMacroHistory || null, briefs, calendar,
    afterHours: root?._aioAfterHours || null, macroReleases: releasesReader(root, nowMs),
    nextEvent: crossroads?.nextEvent || null, decidingEvent: crossroads?.decidingEvent || null,
    events: Array.isArray(crossroads?.events) ? crossroads.events : [], storySymbols: storySymbolsOf(day) };
}
