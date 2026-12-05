// The curve's 10-year is the official par yield of its cut, a different series from the ^TNX close (rates-fx.js
// tenYearClose; 11/30: 4.93 official, 4.923 close). The curve heading names its basis whenever the cut is not the page's
// close or the two 10-years print differently, so "10년" on the curve never reads as a second value of the headline
// 10-year. Only the 금리와 환율 tab (lazy) reads it, so it stays out of the boot module rates-fx.js.
import { readNumber as finite } from '../shared/number.js';
import { shortDate } from '../content/date-labels.js';

export function curveBasisNote(curve, ten, { onPageClose = false } = {}) {
  if (!curve?.basisLabel || !curve.asOf) return '';
  const official = finite(curve.yields?.find((row) => row.id === 'dgs10')?.value);
  const market = finite(ten?.value);
  const differs = official != null && market != null && official.toFixed(2) !== market.toFixed(2);
  // 12/3 replay: the curve said 12/1 under a head on the 12/2 close; the official cut is published a session after the
  // market close, so the label says why its date is older.
  // The face keeps the dated basis (the part before ' · '); why it is older is the hover's (DESIGN §6.1-8).
  const lag = ten?.date && String(ten.date) > String(curve.asOf) ? ' · 공식 곡선은 시장 종가보다 늦게 나옵니다' : '';
  if (!differs) return onPageClose && !lag ? '' : `${curve.basisLabel}${lag}`;
  return `${curve.basisLabel}${lag} · 시장 종가 10년물(${shortDate(ten.date)} ${market.toFixed(2)}%)과 계열이 다릅니다`;
}
