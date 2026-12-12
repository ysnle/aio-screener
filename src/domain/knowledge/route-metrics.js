// What a research link may ask a screen to check: the metric ids each destination presents, with the words its arrival
// note prints, and the periods a link may name. A link carries the id (#fundamental?metric=revenue-margin-cash); the
// route-targets generator takes its ids from here and the knowledge corpus check fails a target whose metric is not
// listed at its destination or whose period is not listed. Loaded with the destination screens, never the boot set.
export const METRIC_LABELS = Object.freeze({
  'structural-link': '구조적 연결',
  'learning-taxonomy': '문제·학습·시스템 분류',
  'productivity-growth': '생산성·실질성장',
  'money-inflation': '통화·물가',
  'growth-inflation-jobs': '성장·물가·고용',
  'credit-liquidity': '신용스프레드·유동성',
  'curve-real-rates': '금리곡선·실질금리',
  'revenue-margin-cash': '매출·마진·현금흐름',
  'statements-capital-efficiency': '재무제표·자본효율',
  'invested-capital-cost': '투하자본·자본비용',
  'utilization-capex-fcf-roic': '가동률·CAPEX·FCF·ROIC',
  fcf_roic: '번 돈이 현금으로 남는지(잉여현금흐름)와 투입한 자본 대비 얼마나 버는지(ROIC)',
  dcf_expectations: '지금 주가가 가정하는 성장과 마진(역산 DCF) — 아래 매출·이익률 추이와 비교',
  roe: 'ROE(자본 효율)',
  revenue: '매출',
  margin: '순이익률',
  pe: 'PER(밸류에이션)',
  pb: 'PBR',
  ocf: '영업현금흐름',
  capex: '설비투자(CAPEX)',
  fcf: '잉여현금흐름(FCF)',
  roic: 'ROIC(투하자본 수익률)',
  debt: '부채',
  shares: '주식 수',
  'price-volume-structure': '가격·거래량·시장구조',
  'trend-volatility-invalidation': '추세·변동성·무효화',
  'weight-correlation-drawdown': '비중·상관·낙폭',
  'bottleneck-capex': '산업 병목·설비투자',
  'ai-value-chain-demand': 'AI 가치사슬·수요',
  'physical-compute-limits': '물리·계산·반도체 제약',
  'training-model-quality': '학습 방식·모델 품질',
  'model-inference-cost': '모델 구조·추론 비용',
  'ai-systems-agents-safety': 'AI 시스템·Agent·안전',
  'ai-infra-supply-chain': 'AI 인프라 병목·공급망',
  'volatility-tail-risk': '변동성·꼬리위험',
  'quality-growth-valuation': '품질·성장·밸류에이션',
  'reference-framework': '판단 틀'
});

export const ROUTE_METRICS = Object.freeze({
  macro: Object.freeze(['structural-link', 'productivity-growth', 'money-inflation', 'growth-inflation-jobs']),
  fxbond: Object.freeze(['structural-link', 'credit-liquidity', 'curve-real-rates']),
  fundamental: Object.freeze(['structural-link', 'revenue-margin-cash', 'statements-capital-efficiency', 'invested-capital-cost', 'utilization-capex-fcf-roic',
    'fcf_roic', 'dcf_expectations', 'roe', 'revenue', 'margin', 'pe', 'pb', 'ocf', 'capex', 'fcf', 'roic', 'debt', 'shares']),
  charts: Object.freeze(['structural-link', 'price-volume-structure', 'trend-volatility-invalidation']),
  portfolio: Object.freeze(['structural-link', 'weight-correlation-drawdown']),
  themes: Object.freeze(['structural-link', 'bottleneck-capex', 'ai-value-chain-demand', 'physical-compute-limits', 'training-model-quality',
    'model-inference-cost', 'ai-systems-agents-safety', 'ai-infra-supply-chain']),
  sentiment: Object.freeze(['volatility-tail-risk']),
  screener: Object.freeze(['quality-growth-valuation', 'reference-framework']),
  'market-news': Object.freeze(['structural-link']),
  atlas: Object.freeze(['structural-link']),
  principles: Object.freeze(['learning-taxonomy'])
});

// A period is one name or several joined by ' / ' (event-window / stress-window); each part must be listed.
const PERIOD_LABELS = Object.freeze({
  TTM_3Y: '최근 12개월과 3년', '5Y': '5년', '3Y_5Y': '3~5년', 구조: '구조적 장기 흐름', structural: '구조적 장기 흐름',
  장기: '장기', 경기순환: '경기순환', 다년: '다년', '1년~10년': '1년~10년', '월간~분기': '월간~분기', '분기~연간': '분기~연간',
  '일간~주간': '일간~주간', '월간~연간': '월간~연간', '분기~다년': '분기~다년', '연간~다년': '연간~다년', '일간~분기': '일간~분기',
  'analysis-window': '분석 기간', 'decision-window': '결정 시점', 'auction-window': '국채 입찰 전후', 'macro-lag': '매크로 시차',
  'macro-release-lag': '지표 발표 시차', 'career-cycle': '투자 경력 주기', 'strategy-life': '전략 수명', 'cycle-window': '경기 주기',
  'stress-window': '스트레스 구간', 'daily-flow': '일간 흐름', 'launch-window': '출시 전후', 'design-review': '설계 검토 시점',
  'product-life': '제품 수명', 'product-cycle': '제품 주기', 'product-design': '제품 설계 단계', 'event-window': '이벤트 전후',
  'execution-window': '실행 구간', 'forecast-window': '예측 기간', 'policy-event': '정책 이벤트', 'portfolio-life': '포트폴리오 보유 기간',
  'position-life': '포지션 보유 기간', 'drawdown-window': '낙폭 구간', 'cohort-window': '코호트 기간', 'valuation-window': '밸류에이션 기간'
});

/** The label of `value` on `routeId`: a listed id, or the label itself (links written before ids). Null when the screen has no such metric. */
export function metricLabelFor(routeId, value) {
  const ids = ROUTE_METRICS[routeId] || [];
  const text = String(value ?? '').trim();
  const id = ids.find((item) => item === text || item === text.toLowerCase() || METRIC_LABELS[item] === text);
  return id ? METRIC_LABELS[id] : null;
}

/** The words for a period name, or null when any part of it is not listed. */
export function periodLabelFor(value) {
  const parts = String(value ?? '').split(' / ').map((part) => part.trim()).filter(Boolean);
  const labels = parts.map((part) => PERIOD_LABELS[part]);
  return parts.length && labels.every(Boolean) ? labels.join(', ') : null;
}
