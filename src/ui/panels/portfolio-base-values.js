// The legacy exposure and stress panels summed native price × quantity, so
// $1,000 and ₩1,000,000 at ₩1,000/$ read 0.1 : 99.9 instead of 50 : 50, and unpriced holdings silently
// left the denominator. They now read the native surface's base-currency values, refuse an
// unconverted currency mix, and report how many holdings were left out (baseValueRows, in the exposure model so the chat's
// holdings facts read the same rows).
export { baseValueRows } from '../../domain/portfolio/exposure-panel.js';

export function baseValueNote(base) {
  if (base?.blocked) return '<div class="pfp-base-blocked">통화가 다른 종목이 섞여 있고 환율이 선언되지 않아 비중·스트레스를 계산하지 않습니다.</div>';
  return base?.excluded ? `<div class="pfp-base-excluded">평가액이 없는 ${base.excluded}종목은 비중 계산에서 제외했습니다(0으로 보지 않음).</div>` : '';
}
