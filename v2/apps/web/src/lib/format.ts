import type { CurrencyCode, FreshnessStatus, MarketCode, UnitKind } from '@aio/contracts';

export function formatNumber(value: number | null | undefined, decimals = 2): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '—';
  return value.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function formatPrice(
  value: number | null | undefined,
  marketOrCurrency: MarketCode | CurrencyCode = 'US',
): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '—';
  const sign = value < 0 ? '-' : '';
  const abs = Math.abs(value);
  if (marketOrCurrency === 'KR' || marketOrCurrency === 'KRW') {
    return `${sign}${Math.round(abs).toLocaleString('ko-KR')}원`;
  }
  if (marketOrCurrency === 'JPY') {
    return `${sign}¥${Math.round(abs).toLocaleString('en-US')}`;
  }
  if (marketOrCurrency === 'EUR') {
    return `${sign}€${formatNumber(abs, 2)}`;
  }
  if (marketOrCurrency === 'GBP') {
    return `${sign}£${formatNumber(abs, 2)}`;
  }
  const dec = abs === 0 || abs >= 1 ? 2 : 4;
  if (marketOrCurrency === 'HKD' || marketOrCurrency === 'TWD' || marketOrCurrency === 'CNY') {
    return `${sign}${marketOrCurrency} ${formatNumber(abs, dec)}`;
  }
  return `${sign}$${formatNumber(abs, dec)}`;
}

export function formatSignedPct(value: number | null | undefined, decimals = 2): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '—';
  const normalized = Math.abs(value) < 0.5 * 10 ** -decimals ? 0 : value;
  const sign = normalized > 0 ? '+' : '';
  return `${sign}${normalized.toFixed(decimals)}%`;
}

export function formatPct(value: number | null | undefined, decimals = 1): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '—';
  const normalized = Math.abs(value) < 0.5 * 10 ** -decimals ? 0 : value;
  return `${normalized.toFixed(decimals)}%`;
}

export function formatUnitValue(value: number | null | undefined, unit: UnitKind): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '—';
  switch (unit) {
    case 'pct':
      return `${value.toFixed(1)}%`;
    case 'pp':
      return `${value > 0 ? '+' : ''}${value.toFixed(1)}%p`;
    case 'bp':
      return `${Math.round(value)}bp`;
    case 'multiple':
      return `${value.toFixed(1)}x`;
    case 'ratio':
      return `${value.toFixed(2)}`;
    case 'usd':
      return Math.abs(value) < 1000 ? formatPrice(value, 'USD') : formatCompactMoney(value, 'USD');
    case 'krw':
      return Math.abs(value) < 1e4 ? formatPrice(value, 'KRW') : formatCompactMoney(value, 'KRW');
    case 'price':
      return formatNumber(value, 2);
    case 'index':
      return formatNumber(value, value >= 100 ? 1 : 2);
    case 'score':
      return `${Math.round(value)}점`;
    case 'count':
    case 'days':
    case 'sessions':
    case 'months':
    case 'years':
    case 'shares':
    case 'volume':
      return Math.round(value).toLocaleString('en-US');
    default:
      return formatNumber(value, 2);
  }
}

export function formatCompactMoney(
  value: number | null | undefined,
  currency: CurrencyCode = 'USD',
): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '—';
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (currency === 'KRW') {
    if (abs >= 1e12) return `${sign}${(abs / 1e12).toFixed(1)}조`;
    if (abs >= 1e8) return `${sign}${Math.round(abs / 1e8).toLocaleString('ko-KR')}억`;
    return `${sign}${Math.round(abs).toLocaleString('ko-KR')}원`;
  }
  const symbol = currency === 'USD' ? '$' : `${currency} `;
  if (abs >= 1e12) return `${sign}${symbol}${(abs / 1e12).toFixed(2)}T`;
  if (abs >= 1e9) return `${sign}${symbol}${(abs / 1e9).toFixed(1)}B`;
  if (abs >= 1e6) return `${sign}${symbol}${(abs / 1e6).toFixed(1)}M`;
  if (abs >= 1e3) return `${sign}${symbol}${(abs / 1e3).toFixed(1)}K`;
  return `${sign}${symbol}${abs.toFixed(0)}`;
}

export function formatCurrencyAmount(value: number | null | undefined, currency: CurrencyCode): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '—';
  if (currency === 'KRW' || currency === 'JPY') {
    const unit = currency === 'KRW' ? '원' : '엔';
    return `${Math.round(value).toLocaleString('ko-KR')}${unit}`;
  }
  const prefix = currency === 'USD' ? '$' : currency === 'EUR' ? '€' : `${currency} `;
  const sign = value < 0 ? '-' : '';
  return `${sign}${prefix}${Math.abs(value).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatShortDate(isoDay: string | null | undefined): string {
  if (!isoDay) return '—';
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDay);
  if (!m) return isoDay;
  return `${m[2]}/${m[3]}`;
}

/** Use each market's completed close, never the time the commentary was generated. */
export function formatMarketCloses(
  { session, krSession }: { session: string; krSession?: string | null },
  compact = false,
): string {
  const date = (day: string) => compact && (!krSession || krSession.slice(0, 4) === session.slice(0, 4))
    ? formatShortDate(day) : day;
  return '미국 ' + date(session) + (krSession ? ' · 한국 ' + date(krSession) : '') + ' 마감';
}

export function formatFullDate(isoDay: string | null | undefined): string {
  if (!isoDay) return '—';
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDay);
  if (!m) return isoDay;
  return `${m[1]}.${m[2]}.${m[3]}`;
}

export function computeDDay(targetIsoDay: string, refIsoDay: string): string {
  const t = Date.parse(`${targetIsoDay.slice(0, 10)}T00:00:00Z`);
  const r = Date.parse(`${refIsoDay.slice(0, 10)}T00:00:00Z`);
  if (!Number.isFinite(t) || !Number.isFinite(r)) return '—';
  const days = Math.round((t - r) / 86_400_000);
  if (days === 0) return 'D-Day';
  if (days > 0) return `D-${days}`;
  return `D+${Math.abs(days)}`;
}

export function directionClass(value: number | null | undefined): string {
  if (typeof value !== 'number' || !Number.isFinite(value) || value === 0) return 'text-dir-flat';
  return value > 0 ? 'text-dir-up' : 'text-dir-down';
}

export const FRESHNESS_LABEL: Readonly<Record<FreshnessStatus, string>> = {
  fresh: '최신',
  delayed: '지연',
  reference: '참고',
  missing: '없음',
};

export function fxRangeLabel(position: number | null, count?: number): string {
  if (position === null) return '범위 내 위치 미확인';
  return (count ? '최근 ' + count + '개 관측' : '관측') + ' 범위 내 ' + position.toFixed(0) + '%';
}

export const CHECKPOINT_LABEL = {
  pass: '통과', watch: '경계', alert: '주의', missing: '없음',
} as const;

export const AXIS_NAME_KO: Readonly<Record<string, string>> = {
  trend: '추세',
  breadth: '시장 폭',
  volatility: '변동성',
  credit: '신용',
  rates: '금리',
  leadership: '주도력',
};

export const AXIS_DECIDED_BY_KO: Readonly<Record<string, string>> = {
  above_50_and_200: '50일·200일선 모두 상회',
  below_50_and_200: '50일·200일선 모두 하회',
  mixed_above_200: '200일선 상회 · 단기 혼조',
  mixed_below_200: '200일선 하회 · 단기 혼조',
  missing_ma: '이동평균 자료 부족',
  broad_participation: '50일선 위 비율 60% 이상',
  middle_band: '중립 구간(40~60%)',
  below_weak_line: '50일선 위 비율 40% 미만',
  held_weak_latch: '약세 해제선(45%) 미달 유지',
  missing_breadth50: '시장 폭 자료 부족',
  calm_contango: '저변동성 · 기간구조 안정',
  elevated_or_flat_term: '보통 변동성 · 평탄한 기간구조',
  vix_stress_level: 'VIX 경계선 상회',
  term_inverted: 'VIX/VIX3M 역전(백워데이션)',
  vix_spike_5d: '5거래일 급등',
  held_stress_latch: '변동성 경계 유지',
  missing_vix: 'VIX 자료 부족',
  calm: '스프레드 안정',
  edge: '경계 구간',
  edge5: '단기 확대',
  widen20: '20거래일 확대 주의',
  record20: '20거래일 급확대',
  held20: '20거래일 확대 경계 유지',
  fast5: '5거래일 급확대',
  level: '고위험 수준 상회',
  lower_rated: '저등급(CCC) 괴리 확대',
  missing: '신용 스프레드 자료 부족',
  rates_stable: '20거래일 변동 안정',
  rates_elevated_steady: '고금리 구간 안정(중립 상한)',
  rates_drifting: '20거래일 완만한 변동',
  yield_surge_20d: '20거래일 금리 급등',
  yield_high_range: '연간 상단 구간(90%+) 체류',
  growth_scare_drop: '경기 우려형 금리 급락',
  missing_rates_20d: '금리 자료 부족',
  leadership_holding: '주도 섹터 견조',
  relief_bounce_in_drawdown: '약세 구간 단기 반등(고점 대비 -20%↓)',
  leadership_weak_unconfirmed: '반도체 상대 약세(단독)',
  breadth_or_distribution_watch: '상승비율·분배일 점검 필요',
  leadership_break: '주도력 이탈(복수 확인)',
  missing_leadership: '주도력 자료 부족',
  below_200d_trend: '200일 이동평균선 하회(추세 약세)',
};

export const FACTOR_NAME_KO: Readonly<Record<string, string>> = {
  momentum: '모멘텀',
  trend: '추세',
  lowvol: '저변동',
  value: '가치',
  quality: '퀄리티',
  size: '규모',
  kalman: '속도',
};

export const CAUTION_FLAG_KO: Readonly<Record<string, string>> = {
  pe_one_off: '일회성 이익 주의',
  pe_loss: '적자(PER 산출 불가)',
  pb_deficit: '자본잠식',
  rsi_overbought: 'RSI 과매수(70+)',
  rsi_oversold: 'RSI 과매도(30-)',
  extended_from_50d: '50일선 과열 이격',
  recent_drop: '단기 급락',
  missing_fundamentals: '재무 자료 부족',
  low_factor_coverage: '팩터 자료 일부 누락',
  unadjusted_price_basis: '수정주가 미완성',
};

export const VCP_STAGE_KO: Readonly<Record<string, string>> = {
  not_stage2: '2단계 상승추세 외',
  breakout: '피벗 돌파',
  pivot_down: '피벗 하회(거래량 증가)',
  extended: '피벗 상단 이격',
  near_pivot: '피벗 근접',
  contracting: '변동성 수축 중',
  basing: '기반 형성 중',
  stage2_only: '2단계 상승 유지',
};

export const RRG_STATE_KO: Readonly<Record<string, string>> = {
  leading: '주도',
  improving: '개선',
  weakening: '약화',
  lagging: '후행',
  unknown: '미확인',
};

export const TRADE_REASON_KO: Readonly<Record<string, string>> = {
  trend: '추세 추종',
  breakout: '돌파',
  pullback: '눌림목',
  value: '가치',
  earnings: '실적',
  theme: '테마',
  rebalance: '리밸런싱',
  stop: '손실 관리',
  target: '목표 달성',
  other: '기타',
};

export const DIFF_WHY_KO: Readonly<Record<string, string>> = {
  missing: '직전 거래일 스냅샷이 없어 비교할 수 없습니다.',
  definition: '조건 정의가 바뀌어 이전 결과와 직접 비교하지 않습니다.',
  model: '팩터 모델 버전이 달라 이전 결과와 직접 비교하지 않습니다.',
  market: '시장 구분이 달라 비교할 수 없습니다.',
  not_session: '휴장일 스냅샷은 세션 변화 비교에서 제외합니다.',
  same_session: '동일 거래일 스냅샷입니다.',
  older_session: '비교 대상이 현재보다 최신입니다.',
};

export const CATEGORY_LABEL_KO: Readonly<Record<string, string>> = {
  semi: '반도체',
  semiconductor: '반도체',
  macro: '거시',
  kr: '한국',
  korea: '한국',
  credit: '신용',
  energy: '에너지',
  earnings: '실적',
  market: '시장',
  tech: '테크',
  technology: '기술',
  rates: '금리',
  policy: '정책',
  ai: 'AI',
  fx: '환율',
  fxbond: '환율·채권',
  financials: '금융',
  finance: '금융',
  geo: '지정학',
  geopolitics: '지정학',
  commodities: '원자재',
  filing: '공시',
  news: '뉴스',
  equity: '주식',
  equities: '주식',
  stock: '주식',
  stocks: '주식',
  bond: '채권',
  bonds: '채권',
  etf: 'ETF',
  defense: '방산',
  healthcare: '헬스케어',
  bio: '바이오',
  cyber: '사이버보안',
  cybersecurity: '사이버보안',
  tech_ai: 'AI·테크',
};

export const SECTOR_LABEL_KO: Readonly<Record<string, string>> = {
  'Communication Services': '커뮤니케이션',
  'Consumer': '소비재',
  'Consumer Cyclical': '경기소비재',
  'Consumer Discretionary': '경기소비재',
  'Consumer Defensive': '필수소비재',
  'Consumer Staples': '필수소비재',
  'Energy': '에너지',
  'Financials': '금융',
  'Healthcare': '헬스케어',
  'Industrials': '산업재',
  'Materials': '소재',
  'Real Estate': '리츠·부동산',
  'Technology': '기술',
  'Utilities': '유틸리티',
};

export const THEME_LABEL_KO: Readonly<Record<string, string>> = {
  'ai-sw': 'AI 소프트웨어',
  'ai_infra': 'AI 인프라',
  'auto': '자동차',
  'battery': '2차전지',
  'bio': '바이오',
  'comm': '커뮤니케이션',
  'construction': '건설',
  'consumer': '소비재',
  'consumer_disc': '경기소비재',
  'crypto': '가상자산',
  'cybersecurity': '사이버보안',
  'defense': '방산·항공우주',
  'energy': '에너지',
  'energy_kr': '에너지(한국)',
  'finance': '금융',
  'financials': '금융',
  'global_adr': '글로벌 ADR',
  'hardware': '하드웨어',
  'healthcare': '헬스케어',
  'hydrogen': '수소',
  'industrials': '산업재',
  'kbeauty': 'K-뷰티',
  'kcontent': 'K-콘텐츠',
  'kfood': 'K-푸드',
  'logistics': '물류',
  'materials': '소재',
  'medtech_kr': '의료기기(한국)',
  'nuclear': '원전',
  'photonics': '광통신',
  'photonics_kr': '광통신(한국)',
  'power-grid': '전력망',
  'reits': '리츠',
  'retail': '유통',
  'robot': '로봇',
  'robotics': '로봇·자동화',
  'semi': '반도체',
  'semiconductor': '반도체',
  'shipbuilding': '조선',
  'software': '소프트웨어',
  'staples': '필수소비재',
  'steel_chem': '철강·화학',
  'telecom': '통신',
  'utilities': '유틸리티',
  'wind_solar': '풍력·태양광',
};

export function sectorLabelKo(raw: string): string {
  return SECTOR_LABEL_KO[raw] ?? raw;
}

export function themeLabelKo(raw: string): string {
  return THEME_LABEL_KO[raw] ?? raw;
}

export const VALUE_CHAIN_LAYER_KO: Readonly<Record<string, string>> = {
  'chips-compute': 'AI 칩 · 연산(GPU/ASIC)',
  'compute-chips': 'AI 칩 · 연산(GPU/ASIC)',
  compute: 'AI 연산 칩 · 가속기',
  gpu: 'GPU · 범용 AI 가속기',
  asic: '커스텀 ASIC · XPU',
  foundry: '파운드리 · 반도체 제조',
  'foundry-equipment': '파운드리 · 반도체 장비',
  'semi-equipment': '반도체 장비 · 소재',
  equipment: '반도체 장비 (WFE)',
  materials: '웨이퍼 · 소재',
  packaging: '첨단 패키징 · 테스트',
  memory: '메모리 · HBM',
  'memory-hbm': '메모리 · HBM',
  networking: '네트워킹 · 광통신',
  'networking-optics': '네트워킹 · 광통신',
  optics: '광통신 · 인터커넥트',
  servers: '서버 · OEM · EMS',
  'power-cooling': '전력 · 냉각 인프라',
  power: '전력 · 발전 · 송배전',
  'power-grid': '전력망 · 발전',
  cooling: '냉각 · 열관리',
  'energy-nuclear': '원전 · 에너지',
  'cloud-hyperscaler': '클라우드 · 하이퍼스케일러',
  cloud: '클라우드 · 하이퍼스케일러',
  hyperscaler: '클라우드 · 하이퍼스케일러',
  datacenter: '데이터센터 · 서버',
  'datacenter-infra': '데이터센터 · 인프라',
  'ai-models': '파운데이션 모델',
  models: '파운데이션 모델',
  'ai-software': 'AI 소프트웨어 · 응용',
  software: '데이터 · AI 소프트웨어',
  application: 'AI 애플리케이션',
  'enterprise-sw': '엔터프라이즈 소프트웨어',
  cybersecurity: '사이버보안',
  security: '사이버보안 · 인프라 보안',
  'robotics-edge': '로봇 · 엣지 AI',
  limited: '제한적 AI 노출',
  'ai-adopter': 'AI 도입 기업',
  'ai-exposed': 'AI 연관 노출',
  'semicap-foundry': '반도체 장비 · 파운드리',
  'cooling-electrical': '냉각 · 전력 설비',
  'power-energy': '전력 · 에너지',
  devices: '단말기 · 엣지 기기',
  'software-applications': '소프트웨어 · 응용',
  'cloud-infrastructure': '클라우드 인프라',
  'data-center-real-estate': '데이터센터 부동산',
  'models-platforms': 'AI 모델 · 플랫폼',
};

export function valueChainLayerKo(raw: string): string {
  const key = raw.trim().toLowerCase();
  return VALUE_CHAIN_LAYER_KO[key] ?? raw;
}

export function categoryLabelKo(raw: string): string {
  return CATEGORY_LABEL_KO[raw.toLowerCase()] ?? raw;
}

const NON_STOCK_TOKENS = new Set([
  'KOSPI',
  'KOSDAQ',
  'SPX',
  'NDX',
  'SOX',
  'RUT',
  'DJI',
  'IXIC',
  'VIX',
  'DXY',
  'WTI',
  'BRENT',
  'GOLD',
  'FOMC',
  'CPI',
  'PCE',
  'USD',
  'KRW',
  'EUR',
  'JPY',
  'US10Y',
  'US2Y',
]);

/** True only for real navigable stock ticker symbols (US, KR `.KS`/`.KQ`, or international `.T`/`.TW`/`.HK`). */
export function isRealStockSymbol(raw: string): boolean {
  const s = raw.trim().toUpperCase();
  if (!s || NON_STOCK_TOKENS.has(s)) return false;
  return /^(?:[A-Z]{1,5}(?:[.-][A-Z])?|[A-Z0-9]{6}\.(?:KS|KQ)|\d{4}\.(?:T|TW|HK))$/.test(s);
}

/** Strict exact-ticker matcher for value chain pills (`upstream`/`downstream`). */
export function isStrictTickerToken(raw: string): boolean {
  const s = raw.trim();
  if (!s || /\s/.test(s) || NON_STOCK_TOKENS.has(s.toUpperCase())) return false;
  return /^[A-Z0-9.\-]{1,10}$/.test(s);
}

/** Decodes common HTML entities found in SEC 13F / external text strings. */
export function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'");
}

export function formatUnitDelta(value: number | null | undefined, unit: UnitKind): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '—';
  const sign = value > 0 ? '+' : '';
  switch (unit) {
    case 'pct':
      return `${sign}${value.toFixed(1)}%`;
    case 'pp':
      return `${sign}${value.toFixed(1)}%p`;
    case 'bp':
      return `${sign}${Math.round(value)}bp`;
    case 'index':
      return `${sign}${value.toFixed(1)}pt`;
    case 'price':
      return `${sign}${value.toFixed(2)}`;
    case 'ratio':
      return `${sign}${value.toFixed(2)}`;
    case 'multiple':
      return `${sign}${value.toFixed(1)}x`;
    default:
      return `${sign}${value.toFixed(1)}`;
  }
}

export const CAUTION_FLAG_DESC_KO: Readonly<Record<string, string>> = {
  pe_one_off: '일회성 이익 반영으로 현재 P/E가 왜곡될 수 있습니다. 영업이익·현금흐름을 함께 점검하세요.',
  pe_loss: '최근 12개월 순손실 구간이어서 P/E 배수를 해석할 수 없습니다.',
  pb_deficit: '자본총계가 마이너스(자본잠식) 상태입니다. 부채 구조와 현금 소진 속도를 확인하세요.',
  rsi_overbought: '단기 상승 속도가 과열 구간(RSI 70 이상)에 진입했습니다.',
  rsi_oversold: '단기 하락 압력이 과도 구간(RSI 30 이하)에 도달했습니다.',
  extended_from_50d: '주가가 50일 이동평균선 대비 크게 벌어져 단기 되돌림 변동성이 커질 수 있습니다.',
  recent_drop: '최근 단기 급락이 관측되었습니다. 공시·실적·업종 이슈 원인을 확인하세요.',
  missing_fundamentals: '핵심 재무제표 항목이 비어 있어 일부 팩터·비교에서 제외될 수 있습니다.',
  low_factor_coverage: '일부 팩터 입력 자료가 누락되어 백분위 해석 시 주의가 필요합니다.',
  unadjusted_price_basis: '분할·배당 등이 반영된 수정주가 검증이 완료되지 않았습니다.',
};

export const MASTER_ACTION_KO: Readonly<Record<string, string>> = {
  NEW: '신규 편입',
  ADDED: '비중 확대',
  INCREASED: '비중 확대',
  REDUCED: '비중 축소',
  SOLD: '전량 매도',
  UNCHANGED: '유지',
  HELD: '유지',
};
