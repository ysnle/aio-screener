import type { RangeConditionNode, ScreenConditionNode, ScreenDefinition } from '@aio/contracts';

export interface ScreenerFieldMeta {
  readonly key: string;
  readonly label: string;
  readonly unit: string;
  readonly step: number;
  readonly placeholderMin?: string;
  readonly placeholderMax?: string;
  readonly description: string;
}

export const SCREENER_FIELDS: readonly ScreenerFieldMeta[] = [
  { key: 'rankPercentile', label: '팩터 백분위', unit: '%', step: 5, placeholderMin: '60', description: '시장 내 상대 순위(0~100)' },
  { key: 'vs50', label: '50일선 괴리', unit: '%', step: 1, placeholderMin: '0', description: '종가 대비 50일 이동평균선 비율' },
  { key: 'vs200', label: '200일선 괴리', unit: '%', step: 1, placeholderMin: '0', description: '종가 대비 200일 이동평균선 비율' },
  { key: 'rsi', label: 'RSI(14)', unit: '', step: 1, placeholderMin: '30', placeholderMax: '70', description: '상대강도지수(30 과매도 / 70 과매수)' },
  { key: 'ret1m', label: '1개월 수익률', unit: '%', step: 1, placeholderMin: '0', description: '최근 20거래일 등락률' },
  { key: 'ret3m', label: '3개월 수익률', unit: '%', step: 1, placeholderMin: '0', description: '최근 63거래일 등락률' },
  { key: 'ret12m', label: '12개월 수익률', unit: '%', step: 5, placeholderMin: '0', description: '최근 252거래일 등락률' },
  { key: 'range52', label: '52주 범위 위치', unit: '%', step: 5, placeholderMin: '70', description: '52주 저점(0)~고점(100) 위치' },
  { key: 'rvol20', label: '상대 거래량(20일)', unit: 'x', step: 0.1, placeholderMin: '1.2', description: '20일 평균 대비 거래량 배수' },
  { key: 'fpe', label: '선행 P/E', unit: 'x', step: 1, placeholderMax: '25', description: '향후 추정 이익 기준 주가수익비율' },
  { key: 'pe', label: '후행 P/E', unit: 'x', step: 1, placeholderMax: '25', description: '최근 12개월 이익 기준 주가수익비율' },
  { key: 'pb', label: 'P/B', unit: 'x', step: 0.5, placeholderMax: '5', description: '주가순자산비율' },
  { key: 'opMargin', label: '영업이익률', unit: '%', step: 1, placeholderMin: '15', description: '매출 대비 영업이익 비율' },
  { key: 'netMargin', label: '순이익률', unit: '%', step: 1, placeholderMin: '10', description: '매출 대비 순이익 비율' },
  { key: 'roe', label: 'ROE', unit: '%', step: 1, placeholderMin: '15', description: '자기자본이익률' },
  { key: 'revGrowth', label: '매출 성장률', unit: '%', step: 5, placeholderMin: '10', description: '전년 동기 대비 매출 증가율' },
  { key: 'fcfMargin', label: 'FCF 마진', unit: '%', step: 1, placeholderMin: '10', description: '매출 대비 잉여현금흐름 비율' },
  { key: 'vcpScore', label: 'VCP 점수', unit: '점', step: 5, placeholderMin: '60', description: '변동성 수축 패턴 점수' },
  { key: 'mcap', label: '시가총액', unit: 'USD/KRW', step: 1e9, placeholderMin: '10000000000', description: '현지 통화 기준 시가총액' },
];

export const SCREENER_FIELD_MAP: Readonly<Record<string, ScreenerFieldMeta>> = Object.fromEntries(
  SCREENER_FIELDS.map((f) => [f.key, f]),
);

export const DEFAULT_PRESETS: readonly ScreenDefinition[] = [
  {
    screenId: 'preset-balanced-top',
    version: 1,
    name: '팩터 백분위 60 이상',
    nullPolicy: 'unknown',
    filtersAST: {
      type: 'and',
      children: [{ type: 'range', field: 'rankPercentile', min: 60 }],
    },
    ranking: { field: 'rankPercentile', direction: 'desc' },
  },
  {
    screenId: 'preset-trend-breakout',
    version: 1,
    name: '신고가 · 돌파 후보',
    nullPolicy: 'unknown',
    filtersAST: {
      type: 'and',
      children: [
        { type: 'range', field: 'vs50', min: 0 },
        { type: 'range', field: 'vs200', min: 0 },
        { type: 'range', field: 'range52', min: 75 },
        { type: 'range', field: 'rsi', max: 75 },
      ],
    },
    ranking: { field: 'ret3m', direction: 'desc' },
  },
  {
    screenId: 'preset-tight-leader',
    version: 1,
    name: '52주 범위 상단 10%',
    nullPolicy: 'unknown',
    filtersAST: {
      type: 'and',
      children: [
        { type: 'range', field: 'vs50', min: 0 },
        { type: 'range', field: 'vs200', min: 0 },
        { type: 'range', field: 'range52', min: 90 },
        { type: 'range', field: 'ret1m', min: 0 },
      ],
    },
    ranking: { field: 'ret3m', direction: 'desc' },
  },
  {
    screenId: 'preset-multi-rs-leader',
    version: 1,
    name: '여러 기간에 걸친 상승',
    nullPolicy: 'unknown',
    filtersAST: {
      type: 'and',
      children: [
        { type: 'range', field: 'vs50', min: 0 },
        { type: 'range', field: 'vs200', min: 0 },
        { type: 'range', field: 'ret1m', min: 0 },
        { type: 'range', field: 'ret3m', min: 10 },
        { type: 'range', field: 'ret12m', min: 15 },
        { type: 'range', field: 'range52', min: 80 },
      ],
    },
    ranking: { field: 'ret3m', direction: 'desc' },
  },
  {
    screenId: 'preset-quality-profit',
    version: 1,
    name: '고수익 · 탄탄한 실적',
    nullPolicy: 'unknown',
    filtersAST: {
      type: 'and',
      children: [
        { type: 'range', field: 'netMargin', min: 15 },
        { type: 'range', field: 'roe', min: 15 },
        { type: 'range', field: 'revGrowth', min: 5 },
      ],
    },
    ranking: { field: 'roe', direction: 'desc' },
  },
  {
    screenId: 'preset-value',
    version: 1,
    name: 'P/E 1~18배 · 흑자',
    nullPolicy: 'unknown',
    filtersAST: {
      type: 'and',
      children: [
        { type: 'range', field: 'pe', min: 1, max: 18 },
        { type: 'range', field: 'netMargin', min: 10 },
        { type: 'range', field: 'vs200', min: -15 },
      ],
    },
    ranking: { field: 'pe', direction: 'asc' },
  },
];

export interface EditableRangeRule {
  readonly id: string;
  readonly field: string;
  readonly min: number | null;
  readonly max: number | null;
  readonly inclusive?: boolean;
}

export function extractRangeRules(node: ScreenConditionNode): EditableRangeRule[] {
  const rules: EditableRangeRule[] = [];
  const walk = (curr: ScreenConditionNode): void => {
    if (curr.type === 'range') {
      rules.push({
        id: `${curr.field}-${rules.length}`,
        field: curr.field,
        min: curr.min ?? null,
        max: curr.max ?? null,
        ...(curr.inclusive === false ? { inclusive: false } : {}),
      });
    } else if (curr.type === 'and') {
      for (const child of curr.children) walk(child);
    }
  };
  walk(node);
  return rules;
}

export function buildAstFromRangeRules(rules: readonly EditableRangeRule[]): ScreenConditionNode {
  const children: RangeConditionNode[] = rules
    .filter((r) => r.min !== null || r.max !== null)
    .map((r) => ({
      type: 'range',
      field: r.field,
      ...(r.min !== null ? { min: r.min } : {}),
      ...(r.max !== null ? { max: r.max } : {}),
      ...(r.inclusive === false ? { inclusive: false } : {}),
    }));
  return { type: 'and', children };
}

export function describeConditionNode(node: {
  field: string;
  type: 'range' | 'enum' | 'exists';
  negated?: boolean;
  min?: number | null;
  max?: number | null;
  inclusive?: boolean;
  values?: string[];
}): string {
  const meta = SCREENER_FIELD_MAP[node.field];
  const label = meta?.label ?? node.field;
  const unit = meta && meta.unit !== 'USD/KRW' ? meta.unit : '';
  const prefix = node.negated ? '제외: ' : '';
  const ge = node.inclusive === false ? '>' : '≥';
  const le = node.inclusive === false ? '<' : '≤';
  if (node.type === 'exists') return `${prefix}${label} 값 존재`;
  if (node.type === 'enum') return `${prefix}${label} ∈ ${(node.values ?? []).join(', ')}`;
  if (node.min != null && node.max != null) {
    return `${prefix}${label} ${node.min}${unit} ~ ${node.max}${unit}`;
  }
  if (node.min != null) return `${prefix}${label} ${ge} ${node.min}${unit}`;
  if (node.max != null) return `${prefix}${label} ${le} ${node.max}${unit}`;
  return `${prefix}${label}`;
}

export interface NaturalQueryCompilation {
  readonly rules: EditableRangeRule[];
  readonly chips: string[];
  readonly unmatched: string[];
}

/**
 * Deterministic Korean natural-language screener compiler.
 * Translates common investment filter phrases into exact RangeConditionNode rules
 * and returns transparent chips so users see every rule applied.
 */
export function compileKoreanQueryToRules(rawQuery: string, market?: 'US' | 'KR'): NaturalQueryCompilation {
  const q = rawQuery.trim();
  if (!q) return { rules: [], chips: [], unmatched: [] };

  if ((market === 'US' && /시총\s*[\d.]+\s*조원?/.test(q)) ||
      (market === 'KR' && /시총\s*[\d.]+\s*억\s*달러/.test(q))) {
    return { rules: [], chips: [], unmatched: [market === 'US' ? '미국 시총은 억 달러 단위로 입력하세요.' : '한국 시총은 조원 단위로 입력하세요.'] };
  }
  const rules: EditableRangeRule[] = [];
  const chips: string[] = [];
  let residual = q;

  const consume = (pattern: RegExp, handler: (match: RegExpMatchArray) => void): void => {
    residual = residual.replace(pattern, (...args: unknown[]) => {
      const full = typeof args[0] === 'string' ? args[0] : '';
      const groups = args.slice(0, args.length - 2).map((g) => (typeof g === 'string' ? g : ''));
      const m = Object.assign(groups, { index: 0, input: full }) as RegExpMatchArray;
      handler(m);
      return ' ';
    });
  };

  const pushRule = (field: string, min: number | null, max: number | null, chip: string, inclusive = true): void => {
    rules.push({ id: `nl-${rules.length}-${field}`, field, min, max, ...(inclusive ? {} : { inclusive: false }) });
    chips.push(chip);
  };

  // Moving average position shortcuts (digit boundary prevents "150일선" matching "50일선")
  consume(/(?<!\d)50일선\s*(위|이상|상회)/g, () => pushRule('vs50', 0, null, '50일선 괴리 ≥ 0%'));
  consume(/(?<!\d)50일선\s*(아래|이하|하회)/g, () => pushRule('vs50', null, 0, '50일선 괴리 ≤ 0%'));
  consume(/(?<!\d)200일선\s*(위|이상|상회)/g, () => pushRule('vs200', 0, null, '200일선 괴리 ≥ 0%'));
  consume(/(?<!\d)200일선\s*(아래|이하|하회)/g, () => pushRule('vs200', null, 0, '200일선 괴리 ≤ 0%'));

  // Numeric comparator rules
  const fieldPatterns: Array<{ regex: RegExp; field: string; label: string; unit: string; scale?: number }> = [
    { regex: /RSI\s*(\d+(?:\.\d+)?)\s*(이하|미만|이상|초과)/gi, field: 'rsi', label: 'RSI', unit: '' },
    { regex: /영업이익률\s*(-?\d+(?:\.\d+)?)\s*%?\s*(이하|미만|이상|초과)/g, field: 'opMargin', label: '영업이익률', unit: '%' },
    { regex: /순이익률\s*(-?\d+(?:\.\d+)?)\s*%?\s*(이하|미만|이상|초과)/g, field: 'netMargin', label: '순이익률', unit: '%' },
    { regex: /ROE\s*(-?\d+(?:\.\d+)?)\s*%?\s*(이하|미만|이상|초과)/gi, field: 'roe', label: 'ROE', unit: '%' },
    { regex: /FCF\s*마진\s*(-?\d+(?:\.\d+)?)\s*%?\s*(이하|미만|이상|초과)/gi, field: 'fcfMargin', label: 'FCF 마진', unit: '%' },
    { regex: /매출\s*성장률?\s*(-?\d+(?:\.\d+)?)\s*%?\s*(이하|미만|이상|초과)/g, field: 'revGrowth', label: '매출 성장률', unit: '%' },
    { regex: /(?:선행|포워드|Fwd)\s*P\/?E(?:R)?\s*(\d+(?:\.\d+)?)\s*(?:배|x)?\s*(이하|미만|이상|초과)/gi, field: 'fpe', label: '선행 P/E', unit: 'x' },
    { regex: /(?:후행\s*)?P\/?E(?:R)?\s*(\d+(?:\.\d+)?)\s*(?:배|x)?\s*(이하|미만|이상|초과)/gi, field: 'pe', label: 'P/E', unit: 'x' },
    { regex: /P\/?B(?:R)?\s*(\d+(?:\.\d+)?)\s*(?:배|x)?\s*(이하|미만|이상|초과)/gi, field: 'pb', label: 'P/B', unit: 'x' },
    { regex: /백분위\s*(\d+(?:\.\d+)?)\s*%?\s*(이하|미만|이상|초과)/g, field: 'rankPercentile', label: '백분위', unit: '%' },
    { regex: /52주\s*위치?\s*(\d+(?:\.\d+)?)\s*%?\s*(이하|미만|이상|초과)/g, field: 'range52', label: '52주 위치', unit: '%' },
    { regex: /VCP\s*(\d+(?:\.\d+)?)\s*점?\s*(이하|미만|이상|초과)/gi, field: 'vcpScore', label: 'VCP', unit: '점' },
    { regex: /1개월\s*수익률?\s*(-?\d+(?:\.\d+)?)\s*%?\s*(이하|미만|이상|초과)/g, field: 'ret1m', label: '1개월 수익률', unit: '%' },
    { regex: /3개월\s*수익률?\s*(-?\d+(?:\.\d+)?)\s*%?\s*(이하|미만|이상|초과)/g, field: 'ret3m', label: '3개월 수익률', unit: '%' },
    { regex: /시총\s*(\d+(?:\.\d+)?)\s*억\s*달러\s*(이상|이하|미만|초과)/g, field: 'mcap', label: '시총', unit: 'USD', scale: 1e8 },
    { regex: /시총\s*(\d+(?:\.\d+)?)\s*조원?\s*(이상|이하|미만|초과)/g, field: 'mcap', label: '시총', unit: 'KRW', scale: 1e12 },
  ];

  for (const fp of fieldPatterns) {
    consume(fp.regex, (m) => {
      const rawNum = Number(m[1]);
      const op = m[2] ?? '';
      if (!Number.isFinite(rawNum)) return;
      const val = rawNum * (fp.scale ?? 1);
      const unitStr = fp.unit === 'USD' ? '억$' : fp.unit === 'KRW' ? '조원' : fp.unit;
      const inclusive = op !== '미만' && op !== '초과';
      if (op === '이하' || op === '미만') {
        pushRule(fp.field, null, val, `${fp.label} ${inclusive ? '≤' : '<'} ${rawNum}${unitStr}`, inclusive);
      } else {
        pushRule(fp.field, val, null, `${fp.label} ${inclusive ? '≥' : '>'} ${rawNum}${unitStr}`, inclusive);
      }
    });
  }

  // Qualitative shortcuts (guarded against trailing negation like "과매도 아닌", "저평가 제외")
  consume(/(?:고수익|고마진)(?!\s*(?:아닌|아님|제외))/g, () => pushRule('netMargin', 15, null, '순이익률 ≥ 15%'));
  consume(/저평가(?!\s*(?:아닌|아님|제외))/g, () => pushRule('pe', 1, 18, 'P/E 1~18x'));
  consume(/신고가\s*근접(?!\s*(?:아닌|아님|제외))/g, () => pushRule('range52', 85, null, '52주 위치 ≥ 85%'));
  consume(/과매도(?!\s*(?:아닌|아님|제외))/g, () => pushRule('rsi', null, 30, 'RSI ≤ 30'));
  consume(/(?:강한\s*추세)(?!\s*(?:아닌|아님|제외))/g, () => {
    pushRule('vs50', 0, null, '50일선 ≥ 0%');
    pushRule('vs200', 0, null, '200일선 ≥ 0%');
  });

  const unmatched = residual
    .split(/[\s,·]+/)
    .map((t) => t.trim())
    .filter((t) => t.length > 0 && t !== '및' && t !== '그리고' && t !== '종목');

  return { rules, chips, unmatched };
}
