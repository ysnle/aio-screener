import type { RawScreenReadingEntry } from './brief-coherence';
import {
  asIsoDay,
  type CatalystItem,
  type ColumnarHistory,
  type IndexCard,
  type IsoDay,
  type MarketCommentary,
  type ScenarioStateSnapshot,
} from '@aio/contracts';
import {
  latestValid,
  pctChangeSessionsBack,
  pctFromRollingHigh,
  recentValidPoints,
} from '../history-converter';
import { classifySourceTier, filterAndDedupeCatalysts } from '../noise-filter';
import { catalystTime } from './catalyst-time';
import { finiteOrNull, isRecord, nonEmptyStringOrNull, roundTo, validHttpUrlOrUndefined } from './fs-utils';
import type { V1FearGreed, V1MarketSurveys, V1PolicyRates } from './macro-board-builder';
import type { V1RotationItem } from './themes-builder';

export interface V1DataFile {
  readonly meta?: { readonly generatedAt?: string };
  readonly macro?: Readonly<Record<string, unknown>>;
  readonly policyRates?: V1PolicyRates;
  readonly fearGreed?: V1FearGreed;
  readonly marketSurveys?: V1MarketSurveys;
  readonly marketTimeline?: { readonly current?: { readonly headlines?: readonly Record<string, unknown>[] } };
  readonly news?: readonly Record<string, unknown>[];
  readonly newsIntraday?: readonly Record<string, unknown>[];
  readonly marketAnalysis?: {
    readonly status?: string;
    readonly generatedAt?: string;
    readonly model?: string;
    readonly oneLine?: string;
    readonly summary?: string;
  };
  readonly screenReadings?: {
    readonly readings?: Readonly<Record<string, RawScreenReadingEntry>>;
  };
  readonly rotationHistory?: {
    readonly items?: Readonly<Record<string, V1RotationItem>>;
  };
}

export interface V1MarketDayFile {
  readonly generatedAt?: string;
  readonly sessions?: { readonly us?: string; readonly kr?: string };
  readonly facts?: readonly Record<string, unknown>[];
}

export interface V1TodayVerdictFile {
  readonly asOf?: string;
  readonly heroLine?: string;
  readonly story?: {
    readonly diagnosis?: string;
    readonly lines?: readonly { readonly id?: string; readonly label?: string; readonly text?: string }[];
  };
}

export interface V1ScenarioStateFile {
  readonly crossroads?: {
    readonly asOf?: string;
    readonly headline?: string;
    readonly leadId?: string | null;
    readonly nextEvent?: {
      readonly id?: string;
      readonly name?: string;
      readonly date?: string;
      readonly when?: string;
    } | null;
    readonly pathsDown?: readonly { readonly id?: string; readonly label?: string; readonly ok?: boolean | null }[];
    readonly items?: readonly {
      readonly id?: string;
      readonly title?: string;
      readonly met?: number;
      readonly total?: number;
      readonly known?: number;
      readonly fit?: string;
      readonly conditions?: readonly (readonly [string, boolean | null])[];
      readonly implication?: string | null;
    }[];
  };
}

export interface V1MacroHistoryFile {
  readonly series?: Readonly<Record<string, { readonly observations?: readonly (readonly [string, number | null])[] }>>;
}

export interface V1MacroCalendarFile {
  readonly events?: readonly Record<string, unknown>[];
  readonly schedules?: Readonly<Record<string, readonly string[]>>;
}

export interface V1EarningsCalendarFile {
  readonly earnings?: readonly Record<string, unknown>[];
}

export function buildIndexCards(
  history: ColumnarHistory,
  usSession: IsoDay,
  krSession: IsoDay | null = null,
): IndexCard[] {
  const specs: readonly {
    readonly key: string;
    readonly symbol: string;
    readonly name: string;
    readonly market: 'US' | 'KR';
    readonly referenceProduct: string;
  }[] = [
    { key: 'spx', symbol: '^GSPC', name: 'S&P 500', market: 'US', referenceProduct: 'SPX 지수 (Yahoo)' },
    { key: 'ndx', symbol: '^NDX', name: 'NASDAQ 100', market: 'US', referenceProduct: 'NDX 지수 (Yahoo)' },
    { key: 'nasdaq', symbol: '^IXIC', name: '나스닥 종합', market: 'US', referenceProduct: 'IXIC 지수 (Yahoo)' },
    { key: 'dow', symbol: '^DJI', name: '다우존스 30', market: 'US', referenceProduct: 'DJI 지수 (Yahoo)' },
    { key: 'sox', symbol: '^SOX', name: 'PHLX 반도체', market: 'US', referenceProduct: 'SOX 지수 (Yahoo)' },
    { key: 'rut', symbol: '^RUT', name: 'Russell 2000', market: 'US', referenceProduct: 'RUT 지수 (Yahoo)' },
    { key: 'rsp', symbol: 'RSP', name: 'S&P 500 동일가중', market: 'US', referenceProduct: 'RSP ETF (Invesco)' },
    { key: 'kospi', symbol: '^KS11', name: 'KOSPI', market: 'KR', referenceProduct: 'KOSPI 지수 (KRX/Yahoo)' },
    { key: 'kosdaq', symbol: '^KQ11', name: 'KOSDAQ', market: 'KR', referenceProduct: 'KOSDAQ 지수 (KRX/Yahoo)' },
  ];

  const cards: IndexCard[] = [];
  for (const spec of specs) {
    const targetSession = spec.market === 'KR' && krSession ? krSession : usSession;
    const latest = latestValid(history, spec.key, targetSession);
    if (!latest) continue;
    const d1 = pctChangeSessionsBack(history, spec.key, 1, latest.asOf);
    const d5 = pctChangeSessionsBack(history, spec.key, 5, latest.asOf);
    const d20 = pctChangeSessionsBack(history, spec.key, 20, latest.asOf);
    const fromHigh = pctFromRollingHigh(history, spec.key, 252, latest.asOf);
    const sparkline = recentValidPoints(history, spec.key, 20, latest.asOf).map((p) => roundTo(p.value, 2));

    cards.push({
      symbol: spec.symbol,
      name: spec.name,
      market: spec.market,
      referenceProduct: spec.referenceProduct,
      asOf: latest.asOf,
      close: roundTo(latest.value, 2),
      change1dPct: d1 !== null ? roundTo(d1, 2) : null,
      change5dPct: d5 !== null ? roundTo(d5, 2) : null,
      change20dPct: d20 !== null ? roundTo(d20, 2) : null,
      pctFrom52wHigh: fromHigh !== null ? roundTo(fromHigh, 2) : null,
      sparkline,
    });
  }
  return cards;
}

const NON_STOCK_CATALYST_TOKENS = new Set<string>([
  'KOSDAQ', 'KOSPI', 'SPX', 'NDX', 'SOX', 'RUT', 'DOW', 'VIX', 'DXY',
  'FED', 'FOMC', 'DOJ', 'SEC', 'US', 'KR', 'AI',
]);

const KR_SOURCE_RE = /연합뉴스|한국경제|매일경제|서울경제|머니투데이|이데일리|조선비즈|파이낸셜뉴스|헤럴드경제|아시아경제|뉴스1|뉴시스|\byonhap\b/i;
const KR_SINGLE_STOCK_HEADLINE_RE = /^\[특징주\]|코스닥|코스피|신규\s*상장/;
const COVERAGE_BONUS_RE = /해킹|사이버|보안|파로알토|팔로알토|cyber|hack|palo alto|crowdstrike|fortinet|\bboj\b|일본은행|엔화|달러\s*인덱스|dxy/i;
const KR_DOMESTIC_HEADLINE_RE = /코스피|코스닥|한국은행|금통위|삼성전자|SK하이닉스|원\/달러|국내\s*증시/i;

// Group only reports of actual military action, not labour strikes, threats or speculation.
const CONFLICT_REGIONS = [
  /쿠바|\bcuba(?:n)?\b/i, /이란|\biran(?:ian)?\b/i, /우크라이나|\bukrain(?:e|ian)\b/i,
  /이스라엘|\bisrael(?:i)?\b/i, /대만|\btaiwan(?:ese)?\b/i, /베네수엘라|\bvenezuela(?:n)?\b/i,
  /북한|\bnorth korea(?:n)?\b/i, /레바논|\blebanon\b/i, /예멘|\byemen\b/i,
];
function publisher(source: string) {
  if (/wall street journal|\bwsj\b/i.test(source)) return 'wsj';
  if (/연합뉴스|yonhap/i.test(source)) return 'yonhap';
  return source.toLowerCase().replace(/\.com$/, '').trim();
}

function conflictLead(items: readonly CatalystItem[], generatedAt?: string) {
  const now = Date.parse(generatedAt ?? '');
  if (!Number.isFinite(now)) return;
  const reports = items.filter(item => {
    if (!item.verified || !item.sourceUrl || !item.publishedAt || item.timeBasis !== 'article') return false;
    const age = now - Date.parse(item.publishedAt);
    const title = item.headline;
    return age >= 0 && age <= 24 * 3600000 &&
      /공습|폭격|군사\s*타격|미사일\s*(?:발사|타격)|군사작전|(?:미국|美|군|무인기|드론).{0,18}공격|\b(?:airstrikes?|attacks?|attacked|strikes?|bombing|bombed)\b/i.test(title) &&
      !/위협|가능성|우려|예고|검토|부인|계획|사이버|해킹|노조|파업|\b(?:may|could|plans?|threats?|denies|denied|cyber|workers?|union|labou?r|fears?|strike price|hacker|cyberattack)\b|[?？]/i.test(title);
  });
  const market = /달러|환율|주식|증시|유가|원유|국채|선물|금값|\b(?:dollar|stocks?|markets?|oil|gold|futures|yields?)\b/i;
  return reports.filter(item => item.market === 'US' && market.test(item.headline) &&
    CONFLICT_REGIONS.some(region => region.test(item.headline) && reports.some(other =>
      other.sourceUrl !== item.sourceUrl && publisher(other.source) !== publisher(item.source) &&
      region.test(other.headline) && other.headline !== item.headline)))
    .sort((a,b) => Number(/[가-힣]/.test(b.headline)) - Number(/[가-힣]/.test(a.headline)) ||
      b.publishedAt!.localeCompare(a.publishedAt!))[0];
}

export function buildCatalysts(
  marketDay: V1MarketDayFile | null,
  dataFile: V1DataFile,
  knownSymbols: ReadonlySet<string>,
  asOf = dataFile.meta?.generatedAt,
): CatalystItem[] {
  const candidates: Array<{ item: CatalystItem; priority: number }> = [];
  const cleanSymbols = (raw: readonly string[]): string[] =>
    [...new Set(raw.map((s) => s.trim().toUpperCase()).filter((s) => knownSymbols.has(s) && !NON_STOCK_CATALYST_TOKENS.has(s)))];
  const isKrCatalyst = (headline: string, source: string, category: string): boolean =>
    category.toLowerCase() === 'kr' || KR_SOURCE_RE.test(source) || KR_SINGLE_STOCK_HEADLINE_RE.test(headline);

  for (const fact of marketDay?.facts ?? []) {
    if (fact.kind !== 'headline') continue;
    const titleKo = nonEmptyStringOrNull(fact.titleKo);
    const titleEn = nonEmptyStringOrNull(fact.title);
    const headline = titleKo ?? titleEn;
    if (!headline) continue;
    const src = isRecord(fact.src) ? fact.src : null;
    const source = nonEmptyStringOrNull(src?.source) ?? 'Market Wire';
    const rawTier = typeof fact.tier === 'number' ? fact.tier : null;
    // Check both Korean and original English headline so translated clickbait never slips past the filter.
    const tierEn = titleEn ? classifySourceTier(titleEn, source, rawTier) : 'secondary';
    const tierKo = classifySourceTier(headline, source, rawTier);
    if (tierEn === 'noise' || tierKo === 'noise') continue;

    const qualityTier = tierEn === 'primary' || tierKo === 'primary' ? 'primary' : 'secondary';
    const rankLabel = fact.rank === 'lead' ? 'lead' : fact.rank === 'major' ? 'major' : 'minor';
    const subjects = Array.isArray(fact.subjects)
      ? cleanSymbols(fact.subjects.filter((s): s is string => typeof s === 'string' && s.trim().length > 0))
      : [];
    const topics = Array.isArray(fact.topics)
      ? fact.topics.filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
      : [];
    const category = topics[0] ?? 'market';
    const materiality = typeof fact.materiality === 'number' ? fact.materiality : 0;
    const isKr = isKrCatalyst(headline, source, category);
    // US-first ordering: keep KR headlines secondary while preserving them in the full list.
    const krPenalty = isKr ? -1500 : 0;

    candidates.push({
      priority: (qualityTier === 'primary' ? 1000 : 200) + materiality + krPenalty,
      item: {
        id: nonEmptyStringOrNull(fact.id) ?? `md-${candidates.length}`,
        rank: 1,
        tier: rankLabel,
        headline,
        category,
        symbols: subjects,
        source,
        sourceUrl: validHttpUrlOrUndefined(src?.link),
        ...catalystTime(fact, 'ledger'),
        verified: qualityTier === 'primary',
        market: isKr ? 'KR' : 'US',
        eventKind: 'news',
      },
    });
  }

  for (const row of [...(dataFile.news ?? []), ...(dataFile.newsIntraday ?? []), ...(dataFile.marketTimeline?.current?.headlines ?? [])]) {
    const titleKo = nonEmptyStringOrNull(row.titleKo);
    const titleEn = nonEmptyStringOrNull(row.title);
    const headline = titleKo ?? titleEn;
    if (!headline) continue;
    const source = nonEmptyStringOrNull(row.source) ?? 'Wire';
    const rawTier = typeof row.tier === 'number' ? row.tier : null;
    const tierEn = titleEn ? classifySourceTier(titleEn, source, rawTier) : 'secondary';
    const tierKo = classifySourceTier(headline, source, rawTier);
    if (tierEn === 'noise' || tierKo === 'noise') continue;

    const qualityTier = tierEn === 'primary' || tierKo === 'primary' ? 'primary' : 'secondary';
    const score = typeof row.score === 'number' ? row.score : 0;
    const seed = nonEmptyStringOrNull(row.tickerSeed);
    const rawSymbols = seed
      ? seed
          .split('|')
          .slice(1)
          .map((s) => s.trim().toUpperCase())
          .filter((s) => /^[A-Z0-9.\-]{1,10}$/.test(s))
      : [];
    const symbols = cleanSymbols(rawSymbols);
    const category = nonEmptyStringOrNull(row.topic) ?? 'market';
    const isKr = isKrCatalyst(headline, source, category);
    const krPenalty = isKr ? -1500 : 0;

    candidates.push({
      priority: (qualityTier === 'primary' ? 1000 : 200) + score + krPenalty,
      item: {
        id: `news-${candidates.length}`,
        rank: 1,
        tier: score >= 75 ? 'lead' : score >= 55 ? 'major' : 'minor',
        headline,
        category,
        symbols,
        source,
        sourceUrl: validHttpUrlOrUndefined(row.link),
        ...catalystTime(row, 'article'),
        verified: qualityTier === 'primary',
        market: isKr ? 'KR' : 'US',
        eventKind: 'news',
      },
    });
  }

  const lead = conflictLead(candidates.map(c => c.item), asOf);
  const usCandidates = candidates.filter((c) => c.item.market !== 'KR').sort((a, b) => b.priority - a.priority);
  if (lead) {
    const position = usCandidates.findIndex(c => c.item === lead);
    if (position >= 0) {
      const [first] = usCandidates.splice(position, 1);
      usCandidates.unshift({ priority: first!.priority, item: { ...lead, tier: 'lead', category: 'geo' } });
    }
  }
  // Sort KR catalysts with newest session first (recency day bucket + priority) so today's KR session
  // headlines always surface ahead of yesterday's KRX close headlines.
  const krCandidates = candidates
    .filter((c) => c.item.market === 'KR')
    .sort((a, b) => {
      const dayA = a.item.publishedAt ? a.item.publishedAt.slice(0, 10) : '';
      const dayB = b.item.publishedAt ? b.item.publishedAt.slice(0, 10) : '';
      if (dayA !== dayB) return dayB.localeCompare(dayA);
      return b.priority - a.priority;
    });
  const usDeduped = filterAndDedupeCatalysts(usCandidates.map((c) => c.item), 52);
  const krDeduped = filterAndDedupeCatalysts(krCandidates.map((c) => c.item), 10);
  return [...usDeduped, ...krDeduped].map((item, idx) => ({ ...item, rank: idx + 1 }));
}

export function selectTopCatalysts(allCatalysts: readonly CatalystItem[]): CatalystItem[] {
  // Reserve up to 4 US slots for extreme macro/FX (BOJ/yen/DXY) and surging theme (cyber/AI hacking) headlines.
  const topKr = allCatalysts.filter((c) => c.market === 'KR').slice(0, 10);
  const usPool = allCatalysts.filter((c) => c.market !== 'KR');
  const usCap = Math.max(0, 50 - topKr.length);
  const topUs = usPool.slice(0, usCap);
  const existingKeys = new Set([...topUs, ...topKr].map((c) => c.headline.toLowerCase().slice(0, 42)));
  const bonusItems: CatalystItem[] = [];
  for (const h of usPool.slice(usCap)) {
    if (bonusItems.length >= 4) break;
    if (
      COVERAGE_BONUS_RE.test(h.headline) &&
      !KR_DOMESTIC_HEADLINE_RE.test(h.headline) &&
      !existingKeys.has(h.headline.toLowerCase().slice(0, 42))
    ) {
      existingKeys.add(h.headline.toLowerCase().slice(0, 42));
      bonusItems.push(h);
    }
  }
  const trimmedUs = bonusItems.length > 0 ? [...topUs.slice(0, Math.max(0, usCap - bonusItems.length)), ...bonusItems] : topUs;
  return [...trimmedUs, ...topKr].map((item, idx) => ({ ...item, rank: idx + 1 }));
}

export function buildMarketCommentary(
  dataFile: V1DataFile,
  todayVerdict: V1TodayVerdictFile | null,
): MarketCommentary | undefined {
  const ma = dataFile.marketAnalysis;
  const observed = catalystTime({ publishedAt: ma?.generatedAt }, 'article').publishedAt;
  const verified = !!observed && ma?.status === 'verified';
  const summaryText = verified ? nonEmptyStringOrNull(ma?.summary) : null;
  const paragraphs = summaryText
    ? summaryText
        .split(/\n+/)
        .map((p) => p.trim())
        .filter((p) => p.length > 0)
    : [];
  const oneLine = nonEmptyStringOrNull(ma?.oneLine) ?? nonEmptyStringOrNull(todayVerdict?.heroLine);
  const diagnosis = nonEmptyStringOrNull(todayVerdict?.story?.diagnosis);
  const sessionLines = (todayVerdict?.story?.lines ?? [])
    .flatMap((line) => {
      const text = nonEmptyStringOrNull(line.text);
      if (!text) return [];
      return [{ id: nonEmptyStringOrNull(line.id) ?? 'line', label: line.label ?? '', text }];
    });

  if (!oneLine && paragraphs.length === 0 && sessionLines.length === 0) return undefined;
  return {
    status: verified && paragraphs.length > 0 ? 'verified' : 'unavailable',
    generatedAt: verified ? observed : null,
    model: nonEmptyStringOrNull(ma?.model),
    oneLine,
    paragraphs,
    diagnosis,
    sessionLines: sessionLines.length > 0 ? sessionLines : undefined,
  };
}

export function buildScenarioSnapshot(raw: V1ScenarioStateFile | null): ScenarioStateSnapshot | undefined {
  const cr = raw?.crossroads;
  if (!cr || !Array.isArray(cr.items) || cr.items.length === 0) return undefined;
  const items = cr.items.flatMap((it) => {
    const id = nonEmptyStringOrNull(it.id);
    const title = nonEmptyStringOrNull(it.title);
    if (!id || !title) return [];
    const conditions = (it.conditions ?? []).flatMap((pair: readonly [string, boolean | null]) => {
      if (!Array.isArray(pair) || typeof pair[0] !== 'string') return [];
      return [{ label: pair[0], met: typeof pair[1] === 'boolean' ? pair[1] : null }];
    });
    return [
      {
        id,
        title,
        met: typeof it.met === 'number' ? Math.round(it.met) : 0,
        total: typeof it.total === 'number' ? Math.round(it.total) : conditions.length,
        known: typeof it.known === 'number' ? Math.round(it.known) : conditions.filter((c: { met: boolean | null }) => c.met !== null).length,
        fit: nonEmptyStringOrNull(it.fit) ?? '',
        conditions,
        implication: nonEmptyStringOrNull(it.implication),
      },
    ];
  });
  if (items.length === 0) return undefined;
  const nextEvt = cr.nextEvent;
  const nextDate = asIsoDay(nextEvt?.date);
  return {
    asOf: asIsoDay(cr.asOf),
    headline: nonEmptyStringOrNull(cr.headline) ?? '',
    leadId: nonEmptyStringOrNull(cr.leadId),
    nextEvent:
      nextEvt && nextDate && nonEmptyStringOrNull(nextEvt.id) && nonEmptyStringOrNull(nextEvt.name)
        ? {
            id: nextEvt.id!,
            name: nextEvt.name!,
            date: nextDate,
            when: nonEmptyStringOrNull(nextEvt.when),
          }
        : null,
    pathsDown: (cr.pathsDown ?? []).flatMap((p) => {
      if (!p.id || !p.label) return [];
      return [{ id: p.id, label: p.label, ok: typeof p.ok === 'boolean' ? p.ok : null }];
    }),
    items,
  };
}
