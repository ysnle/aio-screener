import type { AxisAssessment, AxisState } from '@aio/contracts';

export type AlignmentKind =
  | 'aligned_favorable'
  | 'aligned_caution'
  | 'price_ahead_macro_burden'
  | 'macro_calm_price_lagging'
  | 'insufficient'
  | 'mixed';

export interface AxisGroupSummary {
  readonly label: string;
  readonly favorable: number;
  readonly neutral: number;
  readonly burden: number;
  readonly unknown: number;
  readonly tone: 'good' | 'warn' | 'bad' | 'muted';
  readonly summaryText: string;
}

export interface TrendMacroAlignment {
  readonly kind: AlignmentKind;
  readonly badge: string;
  readonly tone: 'good' | 'warn' | 'bad' | 'muted';
  readonly headline: string;
  readonly explanation: string;
  readonly priceGroup: AxisGroupSummary;
  readonly macroGroup: AxisGroupSummary;
}

const PRICE_AXES = new Set(['trend', 'breadth', 'leadership']);
const MACRO_AXES = new Set(['rates', 'credit', 'volatility']);

function summarizeGroup(label: string, items: readonly AxisAssessment[]): AxisGroupSummary {
  let favorable = 0;
  let neutral = 0;
  let burden = 0;
  let unknown = 0;
  for (const ax of items) {
    const st: AxisState = ax.state;
    if (st === 'favorable') favorable += 1;
    else if (st === 'neutral') neutral += 1;
    else if (st === 'burden') burden += 1;
    else unknown += 1;
  }
  const evaluated = favorable + neutral + burden;
  let tone: AxisGroupSummary['tone'] = 'muted';
  if (evaluated > 0) {
    if (burden >= 2 || (burden >= 1 && favorable === 0)) tone = 'bad';
    else if (favorable >= 2 && burden === 0) tone = 'good';
    else tone = 'warn';
  }
  const summaryText =
    evaluated === 0
      ? '확인 불가'
      : `양호 ${favorable} · 중립 ${neutral} · 부담 ${burden}`;
  return { label, favorable, neutral, burden, unknown, tone, summaryText };
}

/**
 * Compares AIO's 3 price/structure axes (추세·시장 폭·주도력) against its 3 macro/risk axes (금리·신용·변동성).
 * Surfaces factual alignment or inflection-point divergence (trend-following lag vs causal drivers) without orders.
 */
export function computeTrendMacroAlignment(axes: readonly AxisAssessment[]): TrendMacroAlignment {
  const priceGroup = summarizeGroup(
    '가격 · 추세 축 (추세·시장 폭·주도력)',
    axes.filter((a) => PRICE_AXES.has(a.axis)),
  );
  const macroGroup = summarizeGroup(
    '매크로 · 위험 원인 축 (금리·신용·변동성)',
    axes.filter((a) => MACRO_AXES.has(a.axis)),
  );

  const incomplete = [priceGroup, macroGroup].filter(group => group.favorable + group.neutral + group.burden < 2);
  if (incomplete.length) {
    const missing = incomplete.length === 2 ? '가격과 매크로' : incomplete[0] === priceGroup ? '가격' : '매크로';
    return {
      kind: 'insufficient', badge: '자료 부족', tone: 'muted',
      headline: missing + ' 지표가 부족해 두 흐름을 비교하기 어렵습니다',
      explanation: '각 그룹의 세 지표 중 두 개 이상을 확인하면 두 흐름이 같은 방향인지 비교합니다.',
      priceGroup, macroGroup,
    };
  }
  const priceStrong = priceGroup.favorable >= 2 && priceGroup.burden === 0;
  const priceWeak = priceGroup.burden >= 2 || (priceGroup.burden >= 1 && priceGroup.favorable === 0);
  const macroStrong = macroGroup.favorable >= 2 && macroGroup.burden === 0;
  const macroWeak = macroGroup.burden >= 1;

  if (priceStrong && macroStrong) {
    return {
      kind: 'aligned_favorable',
      badge: '가격·매크로 동조',
      tone: 'good',
      headline: '가격 추세와 매크로 원인이 같은 방향을 가리킵니다',
      explanation:
        '지수·시장 폭·주도력이 양호하고 금리·신용·변동성 여건도 안정적이어서 추세 추종 신호의 신뢰도가 높은 구간입니다.',
      priceGroup,
      macroGroup,
    };
  }

  if (priceWeak && macroWeak) {
    return {
      kind: 'aligned_caution',
      badge: '가격·매크로 동반 부담',
      tone: 'bad',
      headline: '가격 추세 약화와 매크로 부담이 동시에 확인됩니다',
      explanation:
        '단순 기술적 반등만으로 추세 전환을 단정하기 어렵습니다. 금리·신용·변동성 완화 여부와 시장 폭 회복을 함께 확인해야 합니다.',
      priceGroup,
      macroGroup,
    };
  }

  if (!priceWeak && macroWeak) {
    return {
      kind: 'price_ahead_macro_burden',
      badge: '변곡 경계 · 원인 부담',
      tone: 'warn',
      headline: '가격 추세는 버티지만 매크로 원인 축에 부담이 쌓였습니다',
      explanation:
        '추세 지표는 과거 가격 경로를 반영해 변곡점에서 늦게 반응하는 특성이 있습니다. 금리·신용·변동성 부담이 풀리지 않으면 단기 돌파가 휩소로 끝날 수 있어 원인 지표 추이를 먼저 점검하세요.',
      priceGroup,
      macroGroup,
    };
  }

  if (priceWeak && macroStrong) {
    return {
      kind: 'macro_calm_price_lagging',
      badge: '가격 후행 · 여건 안정',
      tone: 'warn',
      headline: '매크로 위험 축은 안정적인데 가격 추세가 아직 뒤처져 있습니다',
      explanation:
        '신용·금리·변동성 지표에 뚜렷한 스트레스가 없는 상태에서 가격만 눌린 구간입니다. 20·50일선 회복과 거래량 동반 확인 상승일(FTD)이 가격 전환의 단서가 됩니다.',
      priceGroup,
      macroGroup,
    };
  }

  return {
    kind: 'mixed',
    badge: '혼조 · 횡보 유의',
    tone: 'muted',
    headline: '가격과 매크로 지표가 한 방향을 가리키지 않습니다',
    explanation:
      '명확한 단방향 추세가 나오기 전까지는 추세 지표가 잦은 신호 교차(휩소)를 낼 수 있습니다. 다가오는 공식 매크로 일정과 주도 업종 방향성을 함께 확인하세요.',
    priceGroup,
    macroGroup,
  };
}

export interface DrawdownArchetypeGuide {
  readonly id: string;
  readonly title: string;
  readonly trigger: string;
  readonly earlyLeaders: string;
  readonly checkPoint: string;
}

export const DRAWDOWN_ARCHETYPES: readonly DrawdownArchetypeGuide[] = [
  {
    id: 'recession',
    title: '① 경기침체 · 신용위기형',
    trigger: '신용 스프레드(HY OAS) 급확대와 실물 경기 둔화가 동반되는 하락',
    earlyLeaders: '방어주·국채 강세 이후, 중앙은행 유동성 전환 시 경기민감·금융주가 바닥 탈출 선도',
    checkPoint: '하이일드 스프레드 정점 통과 및 실업수당·신용 경색 진정 여부',
  },
  {
    id: 'rate_valuation',
    title: '② 금리 상승 · 밸류에이션 조정형',
    trigger: '실질금리 급등과 멀티플 압축으로 성장주 중심으로 흔들리는 조정',
    earlyLeaders: '조정 중 방어·에너지가 버티다가 금리 진정 시 소프트웨어·반도체가 상대강도(RS) 회복 선도',
    checkPoint: '미 국채 10년물·실질금리 상단 진정과 반도체(SOX) 20·50일선 선행 회복',
  },
  {
    id: 'macro_shock',
    title: '③ 일시적 매크로 · 지정학 충격형',
    trigger: '유가·관세·지정학 등 외생 이벤트로 변동성(VIX)이 단기 급등하는 조정',
    earlyLeaders: '충격 해소 시 기존 실적 주도 업종과 신고가 근접 리더가 빠르게 추세 복귀',
    checkPoint: 'VIX 기간구조 정상화(콘탱고 복귀)와 주도주 50일선 방어 여부',
  },
];
