// The same topic membership drives both the published count and the reader's drill-down.
export const TREND_TOPICS: readonly {
  readonly keyword: string;
  readonly query: string;
  readonly category: string;
  readonly pattern: RegExp;
}[] = [
  { keyword: 'AI·반도체', query: 'AI', category: 'ai', pattern: /\b(?:ai|gpu|hbm|nvda|nvidia|tsmc|asml|broadcom|avgo|amd|semiconductor)\b|인공지능|반도체|엔비디아|하이닉스|파운드리|가속기/i },
  { keyword: '연준·금리', query: '연준', category: 'rates', pattern: /\b(?:fed|fomc|powell|rate cut|rate hike|treasury|yield)\b|연준|금리|파월|기준금리|통화정책|금통위/i },
  { keyword: '인플레이션·물가', query: '물가', category: 'macro', pattern: /\b(?:cpi|pce|ppi|inflation|disinflation)\b|인플레이션|물가|소비자물가|근원/i },
  { keyword: '유가·에너지', query: '유가', category: 'energy', pattern: /\b(?:oil|wti|brent|opec|lng|crude|energy)\b|유가|원유|천연가스|에너지|석유/i },
  { keyword: '관세·무역·지정학', query: '관세', category: 'geo', pattern: /\b(?:tariff|trade|china|sanction|trump|geopolit|war|export control)\b|관세|무역|수출\s*통제|트럼프|미중|지정학|제재/i },
  { keyword: '전력·데이터센터', query: '전력', category: 'power', pattern: /\b(?:power|grid|nuclear|data\s*center|cooling|utility|smr)\b|전력|데이터센터|원전|변압기|냉각|발전/i },
  { keyword: '실적·가이던스', query: '실적', category: 'earnings', pattern: /\b(?:earnings|eps|guidance|revenue|beat|miss|quarter|fy20)\b|실적|가이던스|매출|영업이익|컨센서스|서프라이즈/i },
  { keyword: '국채·유동성', query: '국채', category: 'credit', pattern: /\b(?:bond|auction|liquidity|credit|oas|spread|deficit|sofr)\b|국채|채권|유동성|스프레드|신용|입찰/i },
  { keyword: '달러·환율·엔화', query: '환율', category: 'fx', pattern: /\b(?:dollar|dxy|yen|boj|usd|krw|fx|currency)\b|달러|환율|엔화|일본은행|원달러|외환/i },
  { keyword: '빅테크·클라우드', query: '빅테크', category: 'tech', pattern: /\b(?:apple|msft|microsoft|google|alphabet|amazon|meta|tesla|hyperscaler|cloud|capex)\b|빅테크|클라우드|하이퍼스케일러|애플|마이크로소프트|구글|아마존|메타|테슬라/i },
  { keyword: '고용·경기', query: '고용', category: 'macro', pattern: /\b(?:jobs|payroll|nfp|unemployment|gdp|pmi|ism|recession|consumer)\b|고용|실업률|경기|소비|침체|제조업/i },
  { keyword: '한국 증시', query: '코스피', category: 'kr', pattern: /\b(?:kospi|kosdaq|krx|bok)\b|코스피|코스닥|삼성전자|SK하이닉스|외국인\s*순매수|외국인\s*매도/i },
  { keyword: '바이오·헬스케어', query: '바이오', category: 'healthcare', pattern: /\b(?:fda|biotech|pharma|glp-1|obesity|drug|clinical)\b|바이오|제약|임상|비만치료제|헬스케어/i },
  { keyword: '우주·로봇·자율주행', query: '로봇', category: 'tech', pattern: /\b(?:spacex|robot|humanoid|robotaxi|autonomous|drone|defense)\b|스페이스X|로봇|휴머노이드|자율주행|방산|우주/i },
];

export function matchesNewsTopic(spec: typeof TREND_TOPICS[number], item: {
  headline: string; summaryLines?: readonly string[] | null;
}) {
  return spec.pattern.test([item.headline, ...(item.summaryLines ?? [])].join(' '));
}
