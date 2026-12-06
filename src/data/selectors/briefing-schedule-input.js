// buildBriefingSchedule's input (briefing/schedule.js) assembled once from the page root, so the 브리핑 screen and the
// chat's `week` read the same rows for the same clock. Apart from schedule-inputs.js so the home's post-boot chunk does
// not carry it.
import { koreanNameOf } from '../../domain/instruments/korean-names.js';

/**
 * The printed names of the S&P 500 members by symbol (the briefing schedule and 오늘 밤 list those companies' reports):
 * the Korean name (instruments/korean-names.js), else the screener's listed name. The keys are the membership.
 */
export function universeNames(root) {
  if (root._aioSp500Names) return root._aioSp500Names;
  const names = {};
  const entries = root.AIO_TICKER_NAME_REGISTRY?.entries;
  for (const row of Array.isArray(root.SCREENER_DB) ? root.SCREENER_DB : []) {
    if (row?.sym && row?.name && row.index === 'SP500') names[row.sym] = koreanNameOf(row.sym, entries) || row.name;
  }
  if (Object.keys(names).length) root._aioSp500Names = names;
  return names;
}

/** buildBriefingSchedule's input from the root; `earnings` is the calendar snapshot ({ earnings, source, ... }). */
export function briefingScheduleInput(root, { nowMs = Date.now(), earnings = root?._aioEarningsSnapshot || null } = {}) {
  return {
    fomcDecisions: Array.isArray(root.AIO_MACRO_OFFICIAL_SCHEDULES?.['us-fomc']) ? root.AIO_MACRO_OFFICIAL_SCHEDULES['us-fomc'] : [],
    releases: root.AIO_MACRO_CALENDAR?.releases || {},
    snapshot: root.DATA_SNAPSHOT || {},
    // One Fed-range answer (producer -> FRED -> manual within its window; null once the manual value expired).
    policyRange: typeof root.AIO?.getFedPolicyRange === 'function' ? root.AIO.getFedPolicyRange()?.range || null : root.AIO_EVENT_FRESHNESS_REGISTRY?.fomc?.policyRange || null,
    earnings: earnings?.earnings || [],
    earningsMeta: earnings || {},
    names: universeNames(root),
    nowMs,
    perDay: 2 // each US date keeps its two heaviest reports beside the overall cut
  };
}
