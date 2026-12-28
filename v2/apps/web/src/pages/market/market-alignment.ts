import type { AxisAssessment } from '@aio/contracts';

const PRICE = new Set(['trend', 'breadth', 'leadership']);
const RISK = new Set(['rates', 'credit', 'volatility']);

function group(axes: readonly AxisAssessment[], ids: ReadonlySet<string>) {
  const known = axes.filter(a => ids.has(a.axis) && a.state !== 'unknown');
  const favorable = known.filter(a => a.state === 'favorable').length;
  const burden = known.filter(a => a.state === 'burden').length;
  return { count: known.length, strong: favorable >= 2 && !burden, burden, favorable };
}

export function computeTrendMacroAlignment(axes: readonly AxisAssessment[]) {
  const price = group(axes, PRICE);
  const risk = group(axes, RISK);
  const weak = price.burden >= 2 || (price.burden > 0 && !price.favorable);
  if (price.count < 2 || risk.count < 2) {
    return {
      kind: 'insufficient', tone: 'muted',
      headline: '가격 흐름과 금융 여건을 비교할 자료가 부족합니다.',
      explanation: '추세·시장 폭·주도력과 금리·신용·변동성에서 각각 두 가지 이상을 확인해야 비교할 수 있습니다.',
    };
  }
  if (price.strong && risk.strong) {
    return {
      kind: 'aligned_favorable', tone: 'good',
      headline: '가격 흐름과 금융 여건이 모두 양호합니다.',
      explanation: '두 그룹에서 각각 두 개 이상이 양호하고, 확인된 지표 중 부담으로 판정된 항목이 없습니다.',
    };
  }
  if (risk.burden > 0) {
    return weak ? {
      kind: 'aligned_caution', tone: 'bad',
      headline: '가격 흐름이 약하고 금융 여건에도 부담이 있습니다.',
      explanation: '추세·시장 폭·주도력에서 약세가 나타났고 금리·신용·변동성 중에도 부담 요인이 있습니다.',
    } : {
      kind: 'price_ahead_macro_burden', tone: 'warn',
      headline: '가격 지표보다 금융 여건에 주의가 필요합니다.',
      explanation: '가격 지표는 약세로 기울지 않았지만 금리·신용·변동성 중 하나 이상이 부담으로 나타났습니다.',
    };
  }
  if (weak && risk.strong) {
    return {
      kind: 'macro_calm_price_lagging', tone: 'warn',
      headline: '금융 여건은 안정적이지만 가격 흐름이 약합니다.',
      explanation: '금리·신용·변동성 중 두 개 이상이 양호해도 주가와 상승 종목 비율이 함께 회복됐다는 뜻은 아닙니다.',
    };
  }
  return {
    kind: 'mixed', tone: 'muted',
    headline: weak ? '가격 흐름이 약하고 금융 여건은 뚜렷한 방향이 없습니다.'
      : '가격 흐름과 금융 여건이 어느 한쪽으로 뚜렷하게 기울지 않았습니다.',
    explanation: '추세·시장 폭·주도력은 가격 흐름을, 금리·신용·변동성은 금융 여건을 보여줍니다.',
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
