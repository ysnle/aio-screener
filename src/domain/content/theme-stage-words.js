// The theme stages (src/domain/scenarios/analogs.js THEME_STATES) said in plain words for a face: what the stage means in
// one clause, with the long window named as the months it is (미국 6개월, 한국 3개월) instead of "긴 추세". The stage
// name itself stays THEME_STATES' word; this is the clause a card or a detail head prints after it. Lazy screens only.

const CLAUSES = Object.freeze({
  leading: '{w}과 최근 한 달 모두 지수보다 앞서 있습니다',
  fading: '{w}은 지수보다 앞서지만 최근 힘이 빠지고 있습니다',
  pullback: '{w}은 지수보다 앞서지만 최근 한 달은 뒤처져 쉬는 중입니다',
  defensive: '지수보다 덜 내렸을 뿐, {w} 수익률은 0 이하입니다',
  inline: '{w} 동안 지수와 비슷하게 움직였습니다',
  rebound: '{w}은 지수보다 뒤처졌지만 최근 한 달은 앞섰습니다',
  weak: '{w}과 최근 한 달 모두 지수보다 뒤처져 있습니다'
});

/** The plain clause of a stage ('' for an unknown or held stage). `market` 'KR' reads the 3-month return. */
export function stagePlainClause(state, market = 'US') {
  const clause = CLAUSES[state];
  return clause ? clause.replace('{w}', market === 'KR' ? '3개월' : '6개월') : '';
}

// The same clauses as a modifier of the stage name, so a head sentence carries its gloss (12/4 replay: the theme
// detail head "반도체는 '후행 지속' 단계입니다." stood alone on the face; its plain clause was the lede under it).
const MODIFIERS = Object.freeze({
  leading: '{w}과 최근 한 달 모두 지수보다 앞선',
  fading: '{w}은 지수보다 앞서지만 최근 힘이 빠지는',
  pullback: '{w}은 지수보다 앞서지만 최근 한 달은 뒤처져 쉬는',
  defensive: '지수보다 덜 내렸을 뿐 {w} 수익률은 0 이하인',
  inline: '{w} 동안 지수와 비슷하게 움직인',
  rebound: '{w}은 지수보다 뒤처졌지만 최근 한 달은 앞선',
  weak: '{w}과 최근 한 달 모두 지수보다 뒤처진'
});

/** The plain clause of a stage as a modifier of its name ('' for an unknown or held stage). */
export function stagePlainModifier(state, market = 'US') {
  const clause = MODIFIERS[state];
  return clause ? clause.replace('{w}', market === 'KR' ? '3개월' : '6개월') : '';
}

// The stage-condition names of theme-playbook.js (basisText) in plain words, for "단계가 바뀌려면" rows.
const CONDITION_PLAIN = Object.freeze([
  [/^긴 추세 앞섬/, (m) => `${m === 'KR' ? '3개월' : '6개월'} 수익률이 지수를 앞섬`],
  [/^조정이 무너지지 않음/, () => '구성 종목 절반 이상이 50일선 위'],
  [/^중심 시나리오에서 수혜 또는 중립/, () => '중심 시나리오에서 불리하지 않음'],
  [/^신용 안정/, () => '시장 전체 신용 여건 안정']
]);

/** A stage condition (basisText entry without its 충족 word) in plain words; the input unchanged when unknown. */
export function stageConditionPlain(text, market = 'US') {
  const base = String(text || '').replace(/ (충족|미충족|확인 불가)$/, '').replace(/ \([^)]*\)/, '');
  const hit = CONDITION_PLAIN.find(([re]) => re.test(base));
  return hit ? hit[1](market) : base;
}
