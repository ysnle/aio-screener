// 투자 심리 → 시장 상태: where the 심리 reading stands against the verdict. 심리 is a reference row, not one of the verdict's
// factors, so the page says so once, with the verdict and its 시장 폭 factor beside it — the two screens a reader of mood
// checks next. '' without a verdict or a 심리 state.
import { hasFinalConsonant } from '../../content/korean-particle.js';
import { buildCloseSeries } from '../session/close-series.js';

const STATE_WORD = Object.freeze({ favorable: '양호', neutral: '중립', burden: '부담' });

/**
 * What would turn the 심리 verdict to 부담: more than half of the observed components on the fear side (the rule the verdict
 * is counted by, sentiment-model.js). `c`: sentimentContributions. '' once it is already 부담 or without counts.
 */
export function sentimentNextCheck(c) {
  if (!c || !Number.isInteger(c.ready) || c.ready < 1) return '';
  const need = Math.floor(c.ready / 2) + 1;
  if (c.overheated) return Number.isInteger(c.greed) ? `과열 쪽이 ${c.ready}개 중 ${c.greed}개라 심리가 들뜬 구간이고, ${need - 1}개 이하로 식는지가 다음 확인입니다.` : '';
  if (!Number.isInteger(c.fear)) return '';
  // 부담 turns back when the fear side falls to half or fewer (12/10: 6 of 6 with no turn condition on the face).
  if (c.state === 'burden') return c.fear >= need ? `공포 쪽이 ${c.ready}개 중 ${c.fear}개라 심리는 부담이고, ${need - 1}개 이하로 줄어드는지가 다음 확인입니다.` : '';
  if (c.state !== 'neutral') return '';
  // Why it is 중립 (the count under half) and what would change it, both from the verdict's own rule.
  return need > c.fear ? `심리가 중립인 이유는 공포 쪽이 ${c.ready}개 중 ${c.fear}개로 절반을 넘지 않아서이고, ${need}개가 되는지가 다음 확인입니다.` : '';
}

/**
 * Why the fear gauge moved on the session: its change from the session before beside the S&P 500's move that day, when
 * both went the same way (12/10: 29 → 24 on -2.9%). `history`: rows with date, fg, spx; '' without both closes.
 */
export function sentimentMoveSaid(history, asOf) {
  const closes = buildCloseSeries(history, 'spx', { through: asOf });
  if (closes.length < 2 || closes.at(-1).date !== asOf) return '';
  const fgOn = new Map(buildCloseSeries(history, 'fg', { through: asOf }).map((point) => [point.date, point.value]));
  const now = { spx: closes.at(-1).value, fg: fgOn.get(asOf) }, before = { spx: closes.at(-2).value, fg: fgOn.get(closes.at(-2).date) };
  const fg = [before.fg, now.fg].map((v) => (v == null ? NaN : Number(v)));
  const spx = (Number(now.spx) / Number(before.spx) - 1) * 100;
  if (!fg.every(Number.isFinite) || !Number.isFinite(spx) || Math.round(fg[0]) === Math.round(fg[1]) || Math.abs(spx) < 0.1) return '';
  const down = fg[1] < fg[0];
  if (down !== spx < 0) return '';
  return `공포·탐욕 지수가 ${Math.round(fg[0])}에서 ${Math.round(fg[1])}로 ${down ? '내려간' : '올라간'} 것은 그날 S&P 500이 ${Math.abs(spx).toFixed(1)}% ${down ? '내린 하락' : '오른 상승'} 때문입니다.`;
}

/** `regime`: the shared interpretation's regime; `axis`: its 심리 watch row. */
export function sentimentVerdictLink(regime, axis) {
  if (!regime?.available || !regime.overall || !axis?.stateLabel) return '';
  const breadth = (regime.axes || []).find((row) => row.id === 'breadth');
  // The verdict's own count (the tally on 시장 상태), not the axes list, which also carries rows outside the count.
  const counts = regime.counts || {};
  const total = ['favorable', 'neutral', 'burden'].reduce((sum, key) => sum + (Number.isInteger(counts[key]) ? counts[key] : 0), 0);
  const word = STATE_WORD[breadth?.state];
  const factor = word ? `, 그 요인 중 시장 폭은 '${word}'` : '';
  return `심리 '${axis.stateLabel}'${hasFinalConsonant(axis.stateLabel) ? '은' : '는'} 시장 상태 판정${total ? `(요인 ${total}개)` : ''}에 넣지 않고 함께 보는 지표입니다. 판정은 '${regime.overall}'${factor}입니다.`;
}
