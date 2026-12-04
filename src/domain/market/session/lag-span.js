// A change on a lagged daily series (macro-history: the FRED OAS spreads, the 10-year real yield and breakeven, term
// premium) and the one name it may carry. Two honest windows had one name: 매크로's chain printed "하이일드 스프레드
// 5거래일 +16bp" (five observations back, 11/19 → 11/27) and 시장 상태's week story printed -8bp under "최근 5거래일" (the
// observation in force at the story's first close, 11/20 → 11/27); the 11/19 → 11/20 jump flipped the sign. Rule:
//   - "N거래일" is one definition per series: N observations of that series ending at its last observation (the axis's
//     reading, close-series.js sessionPointBack on US close sessions);
//   - a window cut at another screen's dates is "이야기 구간";
//   - either way the face prints its own from → to observation dates.
// Pure.
import { isCloseSessionDate, sessionPointBack } from './close-series.js';
import { shortDate } from '../../content/date-labels.js';
import { readNumber } from '../../shared/number.js';
import { isIsoDay } from '../../shared/session-date.js';

// The series' observations on US close sessions, through `through`, oldest first.
function observations(macroHistory, id, through) {
  const byDate = new Map();
  for (const row of macroHistory?.series?.[id]?.observations || []) {
    const date = String(Array.isArray(row) ? row[0] : row?.date || '').slice(0, 10);
    const value = readNumber(Array.isArray(row) ? row[1] : row?.value);
    if (value != null && isIsoDay(date) && (!through || date <= through) && isCloseSessionDate(date, 'US')) byDate.set(date, value);
  }
  return [...byDate.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([date, value]) => ({ date, value }));
}

/** The face name of a window, with its own dates: "5거래일(11/19 → 11/27)" or "이야기 구간(11/20 → 11/27)". */
export function lagWindowLabel(win) {
  if (!win?.fromDate || !win.toDate) return '';
  const span = `${shortDate(win.fromDate)} → ${shortDate(win.toDate)}`;
  return win.kind === 'story-span' ? `이야기 구간(${span})` : `${win.sessions}거래일(${span})`;
}

/**
 * One window on a lagged series, or null when it cannot be read.
 * @param {object} macroHistory macro-history.json
 * @param {string} id the series id (hyOas, cccOas, igOas, realYield10, breakeven10, ...)
 * @param {{ sessions?: number, from?: string|null, to?: string|null, through?: string|null, scale?: number }} [options]
 *   `sessions`: the series' own N-observation window ending at its last observation (≤ `through`); `from`/`to`: a story
 *   span instead — the observation in force at `from` to the last one at or before `to`. `scale`: 100 prints a percent
 *   series in bp.
 * @returns {{ from: number, to: number, fromDate: string, toDate: string, bp: number, kind: 'observations'|'story-span', sessions: number|null, label: string }|null}
 */
export function lagWindow(macroHistory, id, { sessions = 5, from = null, to = null, through = null, scale = 100 } = {}) {
  const span = isIsoDay(String(from || ''));
  const series = observations(macroHistory, id, span ? to || through : through);
  if (series.length < 2) return null;
  const end = series.at(-1);
  const start = span ? series.filter((row) => row.date <= from).at(-1) : sessionPointBack(series, sessions);
  if (!start || start.date === end.date) return null;
  const out = { from: start.value, to: end.value, fromDate: start.date, toDate: end.date, bp: (end.value - start.value) * scale,
    kind: span ? 'story-span' : 'observations', sessions: span ? null : sessions };
  return { ...out, label: lagWindowLabel(out) };
}
