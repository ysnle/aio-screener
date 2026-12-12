// The theme stages (src/domain/scenarios/analogs.js THEME_STATES) said in plain words for a face: what the stage means in
// one clause, with the long window named as the months it is (미국 6개월, 한국 3개월) instead of "긴 추세". The stage
// name itself stays THEME_STATES' word; this is the clause a card or a detail head prints after it. Lazy screens only.
// The month half reads the row's own figures when the caller hands them (`relative`: theme-playbook.js row.relative, and
// the row's own ret1m): a stage band lets the month sit inside ±recentBand of the index, so "후행 지속" with the month
// +3.5%p ahead (12/10 US 방산) is not "최근 한 달도 뒤처져", and "개선 시도" with the month itself down (ahead only by falling
// less) is not "앞섰습니다" (review A-12). Without them the clause is the stage's definition, as before.
import { thresholdShareWord } from './value-bands.js';

const LONG = Object.freeze({ US: '6개월', KR: '3개월' });
const windowOf = (market) => (market === 'KR' ? LONG.KR : LONG.US);

// The month against the index: 'ahead' past +recentBand, 'behind' past −recentBand, 'even' inside; null without figures.
function monthSide(relative) {
  const recent = relative?.recent, band = relative?.recentBand;
  if (typeof recent !== 'number' || !Number.isFinite(recent)) return null;
  const width = typeof band === 'number' && Number.isFinite(band) && band >= 0 ? band : 0;
  return recent > width ? 'ahead' : recent < -width ? 'behind' : 'even';
}

// [clause, modifier] per stage, and the month-read variants a stage can take. {w}: the long period in months.
const WORDS = Object.freeze({
  leading: Object.freeze({ base: ['{w}과 최근 한 달 모두 지수보다 앞서 있습니다', '{w}과 최근 한 달 모두 지수보다 앞선'],
    even: ['{w}은 지수보다 앞서 있고 최근 한 달은 지수와 비슷합니다', '{w}은 지수보다 앞서고 최근 한 달은 지수와 비슷한'] }),
  fading: Object.freeze({ base: ['{w}은 지수보다 앞서지만 최근 힘이 빠지고 있습니다', '{w}은 지수보다 앞서지만 최근 힘이 빠지는'] }),
  pullback: Object.freeze({ base: ['{w}은 지수보다 앞서지만 최근 한 달은 뒤처져 쉬는 중입니다', '{w}은 지수보다 앞서지만 최근 한 달은 뒤처져 쉬는'] }),
  defensive: Object.freeze({ base: ['지수보다 덜 내렸을 뿐, {w} 수익률은 0 이하입니다', '지수보다 덜 내렸을 뿐 {w} 수익률은 0 이하인'] }),
  inline: Object.freeze({ base: ['{w} 동안 지수와 비슷하게 움직였습니다', '{w} 동안 지수와 비슷하게 움직인'] }),
  rebound: Object.freeze({ base: ['{w}은 지수보다 뒤처졌지만 최근 한 달은 앞섰습니다', '{w}은 지수보다 뒤처졌지만 최근 한 달은 앞선'],
    fellLess: ['{w}은 지수보다 뒤처졌고 최근 한 달은 지수보다 덜 내렸습니다', '{w}은 지수보다 뒤처졌고 최근 한 달은 지수보다 덜 내린'] }),
  weak: Object.freeze({ base: ['{w}과 최근 한 달 모두 지수보다 뒤처져 있습니다', '{w}과 최근 한 달 모두 지수보다 뒤처진'],
    even: ['{w}은 지수보다 뒤처져 있고 최근 한 달은 지수와 비슷합니다', '{w}은 지수보다 뒤처지고 최근 한 달은 지수와 비슷한'] })
});

function stageWords(state, market, { relative = null, ret1m = null } = {}, index) {
  const words = WORDS[state];
  if (!words) return '';
  const side = monthSide(relative);
  // 개선 시도 is ahead by definition; when the theme's own month fell it got there by falling less.
  const variant = state === 'rebound' && typeof ret1m === 'number' && ret1m < 0 ? words.fellLess
    : side === 'even' && words.even ? words.even : words.base;
  return variant[index].replace('{w}', windowOf(market));
}

/**
 * The plain clause of a stage ('' for an unknown or held stage). `market` 'KR' reads the 3-month return. `figures`:
 * { relative, ret1m } of the row, when the caller holds them, so the month half says what the month did.
 */
export const stagePlainClause = (state, market = 'US', figures = {}) => stageWords(state, market, figures || {}, 0);

// The same clauses as a modifier of the stage name, so a head sentence carries its gloss (12/4 replay: the theme
// detail head "반도체는 '후행 지속' 단계입니다." stood alone on the face; its plain clause was the lede under it).
/** The plain clause of a stage as a modifier of its name ('' for an unknown or held stage). */
export const stagePlainModifier = (state, market = 'US', figures = {}) => stageWords(state, market, figures || {}, 1);

// The stage-condition names of theme-playbook.js (basisText) in plain words, for "단계가 바뀌려면" rows. The 50-day
// condition carries its line in its own parentheses ("50일선 위 종목 50% 이상"); the words read that line, not a copy.
const CONDITION_PLAIN = Object.freeze([
  [/^긴 추세 앞섬/, (m) => `${windowOf(m)} 수익률이 지수를 앞섬`],
  [/^조정이 무너지지 않음/, (m, line) => `구성 종목 ${line == null ? '절반' : thresholdShareWord(line)} 이상이 50일선 위`],
  [/^중심 시나리오에서 수혜 또는 중립/, () => '중심 시나리오에서 불리하지 않음'],
  [/^신용 안정/, () => '시장 전체 신용 여건 안정']
]);

/** A stage condition (basisText entry without its 충족 word) in plain words; the input unchanged when unknown. */
export function stageConditionPlain(text, market = 'US') {
  const trimmed = String(text || '').replace(/ (충족|미충족|확인 불가)$/, '');
  const line = trimmed.match(/50일선 위 종목 (\d+(?:\.\d+)?)% 이상/);
  const base = trimmed.replace(/ \([^)]*\)/, '');
  const hit = CONDITION_PLAIN.find(([re]) => re.test(base));
  return hit ? hit[1](market, line ? Number(line[1]) : null) : base;
}
