// 투자 심리 → 시장 상태: where the 심리 reading stands against the verdict. 심리 is a reference row, not one of the verdict's
// factors, so the page says so once, with the verdict and its 시장 폭 factor beside it — the two screens a reader of mood
// checks next. '' without a verdict or a 심리 state.
import { hasFinalConsonant } from '../../content/korean-particle.js';

const STATE_WORD = Object.freeze({ favorable: '양호', neutral: '중립', burden: '부담' });

/**
 * What would turn the 심리 verdict to 부담: more than half of the observed components on the fear side (the rule the verdict
 * is counted by, sentiment-model.js). `c`: sentimentContributions. '' once it is already 부담 or without counts.
 */
export function sentimentNextCheck(c) {
  if (!c || c.state !== 'neutral' || c.overheated || !Number.isInteger(c.ready) || c.ready < 1 || !Number.isInteger(c.fear)) return '';
  const need = Math.floor(c.ready / 2) + 1;
  // Why it is 중립 (the count under half) and what would change it, both from the verdict's own rule.
  return need > c.fear ? `심리가 중립인 이유는 공포 쪽이 ${c.ready}개 중 ${c.fear}개로 절반을 넘지 않아서이고, ${need}개가 되는지가 다음 확인입니다.` : '';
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
