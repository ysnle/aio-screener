// The classic shell's session clock and calendar years, from the module calendar. js/aio-data.js (the live quote
// update) and js/aio-core.js (the quote age gate, the manual-reference audit) call these by their global names; module
// code imports src/domain/market/session/session-phase.js and market-calendar.js instead.
import { krxSessionPhase, usSessionPhase } from '../domain/market/session/session-phase.js';
import { MARKET_CALENDAR_REGISTRY } from '../domain/market/session/market-calendar.js';

const instantOf = (at) => (at instanceof Date ? at.getTime() : Date.now()); // classic callers pass a Date or nothing

export function installMarketSessionGlobals(root = globalThis) {
  root._getUsSession = (at) => usSessionPhase(instantOf(at));
  root._getKrxSession = (at) => krxSessionPhase(instantOf(at));
  root._aioMarketCalendarYears = () => ({
    KRX: Object.keys(MARKET_CALENDAR_REGISTRY.KRX).map(Number),
    NYSE: Object.keys(MARKET_CALENDAR_REGISTRY.NYSE).map(Number)
  });
}
