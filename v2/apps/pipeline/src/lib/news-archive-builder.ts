import {
  MarketTemperatureBoardSchema,
  NewsArchiveSnapshotSchema,
  SNAPSHOT_SCHEMA_VERSION,
  asIsoDay,
  type CatalystItem,
  type IsoDay,
  type IsoTimestamp,
  type MarketTempMarket,
  type MarketTempOutcomeBucket,
  type MarketTemperatureBoard,
  type NewsArchiveDaySummary,
  type NewsArchiveItem,
  type NewsArchiveSnapshot,
  type NewsSourceKind,
  type TrendKeywordItem,
} from '@aio/contracts';
import { classifySourceTier } from '../noise-filter';
import { catalystTime } from './catalyst-time';

function normalizeHeadlineKey(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/[^a-z0-9가-힣]+/g, ' ')
    .trim()
    .slice(0, 72);
}

const WEEKDAYS_KO = ['일', '월', '화', '수', '목', '금', '토'] as const;
type WeekdayKo = (typeof WEEKDAYS_KO)[number];

const NON_STOCK_TOKENS = new Set<string>([
  'KOSDAQ', 'KOSPI', 'SPX', 'NDX', 'SOX', 'RUT', 'DOW', 'VIX', 'DXY',
  'FED', 'FOMC', 'DOJ', 'SEC', 'US', 'KR', 'AI', 'USD', 'KRW', 'JPY', 'EUR',
]);

const KR_SOURCE_RE =
  /연합뉴스|한국경제|매일경제|서울경제|머니투데이|이데일리|조선비즈|파이낸셜뉴스|헤럴드경제|아시아경제|뉴스1|뉴시스|\byonhap\b/i;
const KR_HEADLINE_RE = /^\[특징주\]|코스닥|코스피|신규\s*상장|한국은행|금통위/;

const TELEGRAM_CHANNEL_LABEL: Readonly<Record<string, string>> = {
  insidertracking: '인사이더트래킹 (텔레그램)',
  macro_note: '매크로 노트 (텔레그램)',
  meritz_research: '메리츠 리서치 (텔레그램)',
  hana_research: '하나 리서치 (텔레그램)',
  kiwoom_research: '키움 리서치 (텔레그램)',
  shinhan_research: '신한 리서치 (텔레그램)',
};

const TREND_TOPICS: readonly {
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

function nonEmpty(val: unknown): string | null {
  if (typeof val !== 'string') return null;
  const t = val.replace(/\s+/g, ' ').trim();
  return t.length > 0 ? t : null;
}

function validHttpUrl(val: unknown): string | undefined {
  const s = nonEmpty(val);
  if (!s) return undefined;
  try {
    const u = new URL(s);
    if (u.protocol === 'http:' || u.protocol === 'https:') return u.toString();
  } catch {
    // ignore invalid URLs
  }
  return undefined;
}

function finiteOrNull(val: unknown): number | null {
  return typeof val === 'number' && Number.isFinite(val) ? val : null;
}

function addDaysIso(iso: IsoDay, delta: number): IsoDay {
  const dt = new Date(`${iso}T12:00:00Z`);
  dt.setUTCDate(dt.getUTCDate() + delta);
  return dt.toISOString().slice(0, 10) as IsoDay;
}

function weekdayKoOf(iso: IsoDay): WeekdayKo {
  const dow = new Date(`${iso}T12:00:00Z`).getUTCDay();
  return WEEKDAYS_KO[dow] ?? '월';
}

function mondayOfWeek(iso: IsoDay): IsoDay {
  const dow = new Date(`${iso}T12:00:00Z`).getUTCDay();
  const diff = dow === 0 ? -6 : 1 - dow;
  return addDaysIso(iso, diff);
}

function isoToKstDay(ts: string | null | undefined): IsoDay | null {
  if (!ts) return null;
  const ms = Date.parse(ts);
  if (!Number.isFinite(ms)) return null;
  const kst = new Date(ms + 9 * 3_600_000);
  return kst.toISOString().slice(0, 10) as IsoDay;
}

function cleanSymbols(raw: readonly unknown[], knownSymbols: ReadonlySet<string>): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const x of raw) {
    if (typeof x !== 'string') continue;
    const sym = x.trim().toUpperCase();
    if (!sym || seen.has(sym) || NON_STOCK_TOKENS.has(sym)) continue;
    if (knownSymbols.size > 0 && !knownSymbols.has(sym)) continue;
    seen.add(sym);
    out.push(sym);
    if (out.length >= 6) break;
  }
  return out;
}

function splitTelegramHeadlineAndBullets(rawSummary: string): { headline: string; summaryLines: string[] } {
  const cleaned = rawSummary
    .replace(/[\u{1F1E6}-\u{1F1FF}]{2}/gu, '')
    .replace(/[🇺🇸🇰🇷🇯🇵🇨🇳🇪🇺🔥📌✅⚡🚨📊📈📉💡🔹🔸▶▸▪️]/gu, ' ')
    .replace(/\r/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .trim();

  // Split by bullets, numbered points, line breaks, or sentence boundaries.
  const rawChunks = cleaned
    .split(/(?:\n+|(?:\s*[•·▪]\s+)|(?:\s+\d+\.\s+)|(?<=[.!?다요])\s+)/)
    .map((s) => s.replace(/^[-•·>*#:\s]+/, '').trim())
    .filter((s) => s.length >= 8);

  if (rawChunks.length === 0) {
    const fallback = cleaned.slice(0, 110).trim();
    return { headline: fallback || '시장 주요 브리핑', summaryLines: [] };
  }

  let headline = rawChunks[0]!;
  // If first chunk is just a generic date header ("글로벌 뉴스 브리핑 - 2026년 12월 24일"), pair it with chunk 2.
  if (
    rawChunks.length >= 2 &&
    headline.length < 48 &&
    /브리핑|요약|시황|뉴스|오전|오후|기준|프리마켓|장전|장마감/.test(headline)
  ) {
    const second = rawChunks[1]!.slice(0, 88);
    headline = `${headline} — ${second}`;
  }
  if (headline.length > 118) {
    headline = `${headline.slice(0, 115).trim()}…`;
  }

  const bullets: string[] = [];
  for (const chunk of rawChunks.slice(1)) {
    const line = chunk.length > 130 ? `${chunk.slice(0, 127).trim()}…` : chunk;
    if (line.length < 10 || headline.includes(line.slice(0, 24))) continue;
    bullets.push(line);
    if (bullets.length >= 3) break;
  }

  return { headline, summaryLines: bullets };
}

function mapTelegramTagToCategory(tags: readonly unknown[]): string {
  for (const t of tags) {
    if (typeof t !== 'string') continue;
    const low = t.toLowerCase();
    if (low === 'semi' || low === 'ai-policy' || low === 'optical') return 'ai';
    if (low === 'macro') return 'macro';
    if (low === 'earnings') return 'earnings';
    if (low === 'power') return 'energy';
    if (low === 'geo') return 'geo';
    if (low === 'credit' || low === 'flows') return 'credit';
    if (low === 'kr-market') return 'kr';
    if (low === 'healthcare') return 'healthcare';
    if (low === 'japan') return 'fx';
  }
  return 'market';
}

export interface V1TelegramDigestFile {
  readonly topItems?: readonly Record<string, unknown>[];
  readonly broadItems?: readonly Record<string, unknown>[];
  readonly current24hItems?: readonly Record<string, unknown>[];
}

export interface V1EventBriefsFileLike {
  readonly briefs?: readonly Record<string, unknown>[];
}

export interface BuildNewsArchiveParams {
  readonly asOf?: string;
  readonly snapshotId: string;
  readonly usSession: IsoDay;
  readonly krSession: IsoDay | null;
  readonly topCatalysts: readonly CatalystItem[];
  readonly marketDayFacts?: readonly Record<string, unknown>[];
  readonly dataNews?: readonly Record<string, unknown>[];
  readonly dataNewsIntraday?: readonly Record<string, unknown>[];
  readonly telegramDigest?: V1TelegramDigestFile | null;
  readonly eventBriefs?: V1EventBriefsFileLike | null;
  readonly previousArchive?: NewsArchiveSnapshot | null;
  readonly knownSymbols: ReadonlySet<string>;
}

export function buildNewsArchiveSnapshot(params: BuildNewsArchiveParams): NewsArchiveSnapshot {
  const {
    snapshotId,
    usSession,
    krSession,
    topCatalysts,
    marketDayFacts = [],
    dataNews = [],
    dataNewsIntraday = [],
    telegramDigest,
    eventBriefs,
    previousArchive,
    knownSymbols,
  } = params;

  // Anchor window end to latest observed KST/US/KR date.
  let anchorEnd: IsoDay = krSession && krSession > usSession ? krSession : usSession;
  for (const row of telegramDigest?.broadItems ?? []) {
    const d = asIsoDay(row.localDateKst) ?? isoToKstDay(nonEmpty(row.datetime));
    if (d && d > anchorEnd) anchorEnd = d;
  }

  const asOf = isoToKstDay(params.asOf ?? null);
  if (asOf) anchorEnd = asOf;
  const currentWeekStart = mondayOfWeek(anchorEnd);
  const currentWeekEnd = addDaysIso(currentWeekStart, 6);
  // Keep at least rolling 7 calendar days AND the entire current Mon–Sun week so users who miss a few days never lose context.
  const rollingStart = addDaysIso(anchorEnd, -6);
  const windowStart: IsoDay = currentWeekStart < rollingStart ? currentWeekStart : rollingStart;
  const windowEnd: IsoDay = anchorEnd;

  const byKey = new Map<string, NewsArchiveItem>();
  const urlSeen = new Set<string>();

  const upsert = (candidate: NewsArchiveItem): void => {
    if (params.asOf && candidate.publishedAt && Date.parse(candidate.publishedAt) > Date.parse(params.asOf)) return;
    if (candidate.localDateKst < windowStart || candidate.localDateKst > windowEnd) return;
    const hKey = normalizeHeadlineKey(candidate.headline);
    if (!hKey || hKey.length < 4) return;
    if (candidate.sourceUrl && urlSeen.has(candidate.sourceUrl)) {
      // Keep higher-scoring version if URL matches an existing entry.
      const existing = byKey.get(hKey);
      if (existing && candidate.importanceScore <= existing.importanceScore) return;
    }
    const prev = byKey.get(hKey);
    if (!prev || candidate.importanceScore > prev.importanceScore || ((candidate.summaryLines?.length ?? 0) > (prev.summaryLines?.length ?? 0) && candidate.importanceScore >= prev.importanceScore - 20)) {
      byKey.set(hKey, {
        ...candidate,
        summaryLines:
          (candidate.summaryLines?.length ?? 0) > 0
            ? candidate.summaryLines
            : prev?.summaryLines,
        symbols: candidate.symbols.length > 0 ? candidate.symbols : (prev?.symbols ?? []),
      });
      if (candidate.sourceUrl) urlSeen.add(candidate.sourceUrl);
    }
  };

  // 0. Carry forward previous snapshot's archive items still inside the rolling 7-day / Mon–Sun window
  for (const item of previousArchive?.items ?? []) {
    upsert({ ...item, importanceScore: Math.min(250, item.importanceScore), isPick: false, pickReason: null });
  }

  // 1. Primary curated catalysts already filtered & verified in convert-v1
  for (const cat of topCatalysts) {
    const localDateKst = isoToKstDay(cat.publishedAt) ?? (cat.market === 'KR' && krSession ? krSession : usSession);
    const isKr = cat.market === 'KR';
    const sourceKind: NewsSourceKind = isKr ? 'kr' : cat.eventKind === 'filing' ? 'filing' : 'wire';
    const tierBonus = cat.tier === 'lead' ? 120 : cat.tier === 'major' ? 75 : 35;
    const summaryLines = cat.summary ? [cat.summary.slice(0, 140)] : undefined;
    upsert({
      id: `cat-${cat.id}`,
      localDateKst,
      weekdayKo: weekdayKoOf(localDateKst),
      publishedAt: cat.publishedAt,
      timeBasis: cat.timeBasis,
      headline: cat.headline,
      summaryLines,
      source: cat.source,
      sourceKind,
      sourceUrl: cat.sourceUrl,
      category: cat.category,
      symbols: cat.symbols,
      market: isKr ? 'KR' : 'US',
      tier: cat.tier,
      verified: cat.verified,
      isPick: false,
      pickReason: null,
      importanceScore: (cat.verified ? 200 : 120) + tierBonus + Math.max(0, 60 - cat.rank),
    });
  }

  // 2. Full market-day.json headlines (preserves items beyond topCatalysts 52-cap)
  for (let i = 0; i < marketDayFacts.length; i += 1) {
    const fact = marketDayFacts[i];
    if (!fact || fact.kind !== 'headline') continue;
    const titleKo = nonEmpty(fact.titleKo);
    const titleEn = nonEmpty(fact.title);
    const headline = titleKo ?? titleEn;
    if (!headline) continue;
    const src = fact.src && typeof fact.src === 'object' ? (fact.src as Record<string, unknown>) : null;
    const source = nonEmpty(src?.source) ?? 'Market Wire';
    const rawTier = typeof fact.tier === 'number' ? fact.tier : null;
    const tierEn = titleEn ? classifySourceTier(titleEn, source, rawTier) : 'secondary';
    const tierKo = classifySourceTier(headline, source, rawTier);
    if (tierEn === 'noise' || tierKo === 'noise') continue;

    const timing = catalystTime(fact, 'ledger');
    const localDateKst = isoToKstDay(timing.publishedAt) ?? asIsoDay(fact.date) ?? usSession;
    const topics = Array.isArray(fact.topics) ? fact.topics.filter((t): t is string => typeof t === 'string' && t.trim().length > 0) : [];
    const category = topics[0] ?? 'market';
    const isKr = category.toLowerCase() === 'kr' || KR_SOURCE_RE.test(source) || KR_HEADLINE_RE.test(headline);
    const materiality = typeof fact.materiality === 'number' ? fact.materiality : 30;
    const verified = tierEn === 'primary' || tierKo === 'primary';
    const rankLabel = fact.rank === 'lead' ? 'lead' : fact.rank === 'major' ? 'major' : 'minor';

    upsert({
      id: `mdf-${nonEmpty(fact.id) ?? i}`,
      localDateKst,
      weekdayKo: weekdayKoOf(localDateKst),
      publishedAt: timing.publishedAt,
      timeBasis: timing.timeBasis,
      headline,
      source,
      sourceKind: isKr ? 'kr' : 'wire',
      sourceUrl: validHttpUrl(src?.link),
      category,
      symbols: Array.isArray(fact.subjects) ? cleanSymbols(fact.subjects, knownSymbols) : [],
      market: isKr ? 'KR' : 'US',
      tier: rankLabel,
      verified,
      isPick: false,
      pickReason: null,
      importanceScore: (verified ? 190 : 110) + materiality + (rankLabel === 'lead' ? 60 : rankLabel === 'major' ? 30 : 0),
    });
  }

  // 3. Full data.json news + intraday news (all ~197 items across the week, beyond top 52 cap)
  const rawWire = [...dataNews, ...dataNewsIntraday];
  for (let i = 0; i < rawWire.length; i += 1) {
    const row = rawWire[i];
    if (!row) continue;
    const titleKo = nonEmpty(row.titleKo);
    const titleEn = nonEmpty(row.title);
    const headline = titleKo ?? titleEn;
    if (!headline) continue;
    const source = nonEmpty(row.source) ?? 'Wire';
    const rawTier = typeof row.tier === 'number' ? row.tier : null;
    const tierEn = titleEn ? classifySourceTier(titleEn, source, rawTier) : 'secondary';
    const tierKo = classifySourceTier(headline, source, rawTier);
    if (tierEn === 'noise' || tierKo === 'noise') continue;

    const timing = catalystTime(row, 'article');
    const localDateKst = isoToKstDay(timing.publishedAt) ?? asIsoDay(row.date) ?? usSession;
    const category = nonEmpty(row.topic) ?? 'market';
    const isKr = category.toLowerCase() === 'kr' || KR_SOURCE_RE.test(source) || KR_HEADLINE_RE.test(headline);
    const score = typeof row.score === 'number' ? row.score : 40;
    const verified = tierEn === 'primary' || tierKo === 'primary';
    const seed = nonEmpty(row.tickerSeed);
    const rawSyms = seed ? seed.split('|').slice(1) : [];

    upsert({
      id: `wire-${i}-${localDateKst}`,
      localDateKst,
      weekdayKo: weekdayKoOf(localDateKst),
      publishedAt: timing.publishedAt,
      timeBasis: timing.timeBasis,
      headline,
      source,
      sourceKind: isKr ? 'kr' : 'wire',
      sourceUrl: validHttpUrl(row.link),
      category,
      symbols: cleanSymbols(rawSyms, knownSymbols),
      market: isKr ? 'KR' : 'US',
      tier: score >= 75 ? 'lead' : score >= 55 ? 'major' : 'minor',
      verified,
      isPick: false,
      pickReason: null,
      importanceScore: (verified ? 175 : 100) + score,
    });
  }

  // 4. Telegram research digest (full Mon–Sun / 7-day Korean research briefs with 3-line progressive summaries!)
  const tgAll = [
    ...(telegramDigest?.topItems ?? []).map((x) => ({ row: x, isTop: true })),
    ...(telegramDigest?.broadItems ?? []).map((x) => ({ row: x, isTop: false })),
  ];
  for (let i = 0; i < tgAll.length; i += 1) {
    const entry = tgAll[i];
    if (!entry) continue;
    const row = entry.row;
    const summaryRaw = nonEmpty(row.summary);
    if (!summaryRaw || summaryRaw.length < 24) continue;
    const publishedAt = nonEmpty(row.datetime);
    const validTs = publishedAt && Number.isFinite(Date.parse(publishedAt)) ? (new Date(publishedAt).toISOString() as IsoTimestamp) : null;
    const localDateKst = asIsoDay(row.localDateKst) ?? isoToKstDay(validTs);
    if (!localDateKst) continue;

    const { headline, summaryLines } = splitTelegramHeadlineAndBullets(summaryRaw);
    if (headline.length < 10) continue;

    const tags = Array.isArray(row.tags) ? row.tags : [];
    const category = mapTelegramTagToCategory(tags);
    const channel = nonEmpty(row.channel) ?? 'telegram';
    const source = TELEGRAM_CHANNEL_LABEL[channel] ?? `${channel} (텔레그램)`;
    const score = typeof row.score === 'number' ? row.score : 50;
    const isKr = category === 'kr' || KR_HEADLINE_RE.test(headline);

    upsert({
      id: `tg-${nonEmpty(row.id) ?? i}`,
      localDateKst,
      weekdayKo: weekdayKoOf(localDateKst),
      publishedAt: validTs,
      timeBasis: validTs ? 'article' : 'unknown',
      headline,
      summaryLines: summaryLines.length > 0 ? summaryLines : undefined,
      source,
      sourceKind: 'telegram',
      sourceUrl: validHttpUrl(row.url),
      category,
      symbols: Array.isArray(row.tickers) ? cleanSymbols(row.tickers, knownSymbols) : [],
      market: isKr ? 'KR' : 'US',
      tier: entry.isTop && score >= 85 ? 'lead' : score >= 65 ? 'major' : 'minor',
      verified: false,
      isPick: false,
      pickReason: null,
      importanceScore: (entry.isTop ? 145 : 95) + Math.min(100, score) * 0.65,
    });
  }

  // 5. Verified SEC earnings/filing event briefs (within rolling 7-day window)
  for (let i = 0; i < (eventBriefs?.briefs ?? []).length; i += 1) {
    const b = eventBriefs!.briefs![i];
    if (!b || b.status !== 'verified') continue;
    const headline = nonEmpty(b.headline);
    if (!headline) continue;
    const publishedAt = nonEmpty(b.publishedAt) ?? nonEmpty(b.secAcceptedAt);
    const validTs = publishedAt && Number.isFinite(Date.parse(publishedAt)) ? (new Date(publishedAt).toISOString() as IsoTimestamp) : null;
    const localDateKst = isoToKstDay(validTs) ?? asIsoDay(b.eventDate);
    if (!localDateKst) continue;

    const sym = nonEmpty(b.symbol)?.toUpperCase();
    const bullets: string[] = [];
    const reasons = b.reasons && typeof b.reasons === 'object' ? (b.reasons as Record<string, unknown>) : null;
    const pts = Array.isArray(reasons?.points) ? reasons.points : [];
    for (const p of pts) {
      const txt = p && typeof p === 'object' ? nonEmpty((p as Record<string, unknown>).text) : null;
      if (txt) bullets.push(txt.slice(0, 140));
      if (bullets.length >= 2) break;
    }
    const guidanceArr = Array.isArray(b.guidance) ? b.guidance : [];
    for (const g of guidanceArr) {
      if (bullets.length >= 3) break;
      if (!g || typeof g !== 'object') continue;
      const gObj = g as Record<string, unknown>;
      const label = nonEmpty(gObj.label);
      const text = nonEmpty(gObj.text);
      if (label && text) bullets.push(`가이던스(${label}): ${text}`.slice(0, 140));
    }
    const srcObj = b.source && typeof b.source === 'object' ? (b.source as Record<string, unknown>) : null;

    upsert({
      id: `eb-${nonEmpty(b.id) ?? i}`,
      localDateKst,
      weekdayKo: weekdayKoOf(localDateKst),
      publishedAt: validTs,
      timeBasis: 'sec-acceptance',
      headline,
      summaryLines: bullets.length > 0 ? bullets : undefined,
      source: nonEmpty(srcObj?.title) ?? 'SEC 공식 공시',
      sourceKind: 'filing',
      sourceUrl: validHttpUrl(srcObj?.url),
      category: 'earnings',
      symbols: sym ? cleanSymbols([sym], knownSymbols) : [],
      market: sym && /\.(KS|KQ)$/.test(sym) ? 'KR' : 'US',
      tier: 'lead',
      verified: true,
      isPick: false,
      pickReason: null,
      importanceScore: 260,
    });
  }

  // Fair per-day budgeting (up to 65 top-importance items per day) so busy mid-week days
  // never crowd out Mon/Sun/Sat items in the rolling 7-day / Mon–Sun archive.
  const perDayGroups = new Map<IsoDay, NewsArchiveItem[]>();
  for (const item of byKey.values()) {
    const bucket = perDayGroups.get(item.localDateKst) ?? [];
    bucket.push(item);
    perDayGroups.set(item.localDateKst, bucket);
  }

  const MAX_PER_DAY = 65;
  const sorted: NewsArchiveItem[] = [];
  for (const day of Array.from(perDayGroups.keys()).sort((a, b) => b.localeCompare(a))) {
    const items = perDayGroups.get(day) ?? [];
    items.sort((a, b) => b.importanceScore - a.importanceScore);
    const kept = items.slice(0, MAX_PER_DAY);
    kept.sort((a, b) => {
      if (a.publishedAt && b.publishedAt && a.publishedAt !== b.publishedAt) {
        return b.publishedAt.localeCompare(a.publishedAt);
      }
      return b.importanceScore - a.importanceScore;
    });
    sorted.push(...kept);
  }

  // Select up to 6 AIO PICKs: diverse across categories, days, and formats (wire + rich 3-line research),
  // avoiding near-duplicate same-day market recap headlines.
  const pickPool = [...sorted].sort((a, b) => {
    const recencyA = a.localDateKst === windowEnd ? 32 : a.localDateKst >= addDaysIso(windowEnd, -1) ? 22 : 0;
    const recencyB = b.localDateKst === windowEnd ? 32 : b.localDateKst >= addDaysIso(windowEnd, -1) ? 22 : 0;
    const summaryBonusA = (a.summaryLines?.length ?? 0) >= 2 ? 25 : 0;
    const summaryBonusB = (b.summaryLines?.length ?? 0) >= 2 ? 25 : 0;
    return b.importanceScore + recencyB + summaryBonusB - (a.importanceScore + recencyA + summaryBonusA);
  });

  const tokenizePick = (text: string): Set<string> =>
    new Set(
      text
        .toLowerCase()
        .replace(/[^a-z0-9가-힣]+/g, ' ')
        .split(/\s+/)
        .map((t) => t.replace(/(?:에서|으로|까지|부터|에게|에는|에도|과는|와는|따라|으로|에|과|와|을|를|이|가|은|는|의|로|도)$/, ''))
        .filter((t) => t.length >= 2 && !['미국', '증시', '주식', '주가', '상승', '하락', '시장', '오늘', '브리핑', '뉴스', '주요', '랠리', '출발'].includes(t)),
    );

  const pickIds = new Set<string>();
  const pickReasonMap = new Map<string, string>();
  const pickedCatCount = new Map<string, number>();
  const pickedTokenSets: Set<string>[] = [];
  let pickedSummaryCount = 0;

  const isNearDuplicatePick = (cand: NewsArchiveItem): boolean => {
    const toks = tokenizePick(cand.headline);
    if (toks.size === 0) return false;
    for (const prev of pickedTokenSets) {
      let overlap = 0;
      for (const t of toks) if (prev.has(t)) overlap += 1;
      if (overlap >= 2 && overlap / Math.min(toks.size, prev.size) >= 0.25) return true;
    }
    return false;
  };

  for (const cand of pickPool) {
    if (pickIds.size >= 6) break;
    if (isNearDuplicatePick(cand)) continue;
    const catCount = pickedCatCount.get(cand.category) ?? 0;
    if (catCount >= 2 && pickPool.length > 10) continue;
    // Reserve last 2 slots for items with multi-line summaries if none picked yet and available
    if (pickIds.size >= 4 && pickedSummaryCount === 0 && (cand.summaryLines?.length ?? 0) < 2) {
      const hasRichRemaining = pickPool.some((x) => !pickIds.has(x.id) && (x.summaryLines?.length ?? 0) >= 2);
      if (hasRichRemaining) continue;
    }
    pickIds.add(cand.id);
    pickedTokenSets.push(tokenizePick(cand.headline));
    pickedCatCount.set(cand.category, catCount + 1);
    if ((cand.summaryLines?.length ?? 0) >= 2) pickedSummaryCount += 1;
    const reason =
      cand.sourceKind === 'filing'
        ? '공식 실적·가이던스 공시'
        : cand.sourceKind === 'telegram' && (cand.summaryLines?.length ?? 0) >= 2
          ? '3줄 리서치 핵심 요약'
          : cand.verified && cand.tier === 'lead'
            ? '주요 외신 핵심 속보'
            : '시장 영향도 상위';
    pickReasonMap.set(cand.id, reason);
  }

  const finalItems: NewsArchiveItem[] = sorted.map((it) =>
    pickIds.has(it.id)
      ? { ...it, isPick: true, pickReason: pickReasonMap.get(it.id) ?? '핵심 소식' }
      : it,
  );
  // Keep the same recency-aware order used to choose the six headlines.
  const pickOrder = new Map([...pickIds].map((id, i) => [id, i]));
  const picks = finalItems
    .filter((it) => it.isPick)
    .sort((a, b) => pickOrder.get(a.id)! - pickOrder.get(b.id)!);

  // Build daily summary buckets for every day in [windowStart..windowEnd] (newest first).
  const dayBuckets = new Map<IsoDay, { count: number; pickCount: number }>();
  let cursor = windowStart;
  while (cursor <= windowEnd) {
    dayBuckets.set(cursor, { count: 0, pickCount: 0 });
    cursor = addDaysIso(cursor, 1);
  }
  for (const it of finalItems) {
    const b = dayBuckets.get(it.localDateKst);
    if (b) {
      b.count += 1;
      if (it.isPick) b.pickCount += 1;
    }
  }
  const days: NewsArchiveDaySummary[] = Array.from(dayBuckets.entries())
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([date, stat]) => ({
      date,
      weekdayKo: weekdayKoOf(date),
      inCurrentWeek: date >= currentWeekStart && date <= currentWeekEnd,
      count: stat.count,
      pickCount: stat.pickCount,
    }));

  // Compute Top 10 Trend Keywords across the rolling 7-day archive.
  const trendKeywords: TrendKeywordItem[] = TREND_TOPICS.map((spec) => {
    let count = 0;
    const symFreq = new Map<string, number>();
    for (const it of finalItems) {
      const hay = `${it.headline} ${(it.summaryLines ?? []).join(' ')}`;
      if (spec.pattern.test(hay)) {
        count += 1;
        for (const s of it.symbols) {
          symFreq.set(s, (symFreq.get(s) ?? 0) + 1);
        }
      }
    }
    const linkedSymbols = Array.from(symFreq.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([s]) => s);
    return { keyword: spec.keyword, query: spec.query, category: spec.category, count, linkedSymbols };
  })
    .filter((x) => x.count > 0)
    .sort((a, b) => b.count - a.count)
    .slice(0, 10)
    .map((x, idx) => ({ rank: idx + 1, ...x }));

  return NewsArchiveSnapshotSchema.parse({
    schemaVersion: SNAPSHOT_SCHEMA_VERSION,
    snapshotId,
    asOf: windowEnd,
    windowStart,
    windowEnd,
    currentWeekStart,
    currentWeekEnd,
    totalCount: finalItems.length,
    days,
    picks,
    trendKeywords,
    items: finalItems,
  });
}

function parseOutcomeBucket(raw: unknown): MarketTempOutcomeBucket | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  const n = typeof o.n === 'number' && Number.isInteger(o.n) && o.n >= 0 ? o.n : null;
  if (n === null) return null;
  return {
    n,
    mean: finiteOrNull(o.mean),
    median: finiteOrNull(o.median),
    p10: finiteOrNull(o.p10),
    hitRate: finiteOrNull(o.hitRate),
  };
}

function parseTempState(raw: unknown): 'cold' | 'hot' | 'none' {
  if (raw === 'cold' || raw === 'hot') return raw;
  return 'none';
}

function describeMarketTempState(tempScore: number, state: 'cold' | 'hot' | 'none', coldSignals: number, hotSignals: number): string {
  if (state === 'cold' || coldSignals >= 3) return '냉각·과매도 권역';
  if (state === 'hot' || hotSignals >= 3) return '과열·추격 주의';
  if (tempScore >= 65) return '온기·강세 흐름';
  if (tempScore <= 35) return '다소 서늘·경계';
  return '중립·균형 온도';
}

export function buildMarketTemperatureBoard(
  rawFile: Record<string, unknown> | null,
  fallbackSession: IsoDay,
): MarketTemperatureBoard | undefined {
  if (!rawFile || typeof rawFile.markets !== 'object' || !rawFile.markets) return undefined;
  const marketsObj = rawFile.markets as Record<string, unknown>;
  const order = ['spx', 'nasdaq', 'kospi', 'kosdaq', 'nikkei'] as const;
  const markets: MarketTempMarket[] = [];

  for (const id of order) {
    const raw = marketsObj[id];
    if (!raw || typeof raw !== 'object') continue;
    const m = raw as Record<string, unknown>;
    const asOf = asIsoDay(m.asOf) ?? fallbackSession;
    const label = nonEmpty(m.label) ?? id.toUpperCase();
    const symbol = nonEmpty(m.symbol) ?? id.toUpperCase();
    const region = m.region === 'kr' || m.region === 'jp' ? m.region : 'us';

    const rawComps = Array.isArray(m.components) ? m.components : [];
    const components = rawComps
      .map((c) => {
        if (!c || typeof c !== 'object') return null;
        const co = c as Record<string, unknown>;
        const cid = nonEmpty(co.id);
        const clabel = nonEmpty(co.label);
        const score = finiteOrNull(co.score);
        if (!cid || !clabel || score === null) return null;
        return { id: cid, label: clabel, score: Math.round(score * 10) / 10, raw: finiteOrNull(co.raw) };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    if (components.length === 0) continue;
    const avgScore = components.reduce((s, c) => s + c.score, 0) / components.length;
    const tempScore = Math.max(0, Math.min(100, Math.round(avgScore * 10) / 10));
    const state = parseTempState(m.state);
    const coldSignals = typeof m.cold === 'number' && Number.isFinite(m.cold) ? Math.max(0, Math.round(m.cold)) : 0;
    const hotSignals = typeof m.hot === 'number' && Number.isFinite(m.hot) ? Math.max(0, Math.round(m.hot)) : 0;
    const streakDays = typeof m.streak === 'number' && Number.isFinite(m.streak) ? Math.max(0, Math.round(m.streak)) : 0;

    const parseAnchor = (src: unknown) => {
      if (!src || typeof src !== 'object') return null;
      const a = src as Record<string, unknown>;
      const d = asIsoDay(a.date);
      if (!d) return null;
      return {
        date: d,
        state: parseTempState(a.state),
        coldSignals: typeof a.cold === 'number' ? Math.max(0, Math.round(a.cold)) : 0,
        hotSignals: typeof a.hot === 'number' ? Math.max(0, Math.round(a.hot)) : 0,
      };
    };

    const outcomesRaw = m.outcomes && typeof m.outcomes === 'object' ? (m.outcomes as Record<string, unknown>) : null;
    const coldOut = outcomesRaw?.cold && typeof outcomesRaw.cold === 'object' ? (outcomesRaw.cold as Record<string, unknown>) : null;
    const hotOut = outcomesRaw?.hot && typeof outcomesRaw.hot === 'object' ? (outcomesRaw.hot as Record<string, unknown>) : null;
    const allOut = outcomesRaw?.all && typeof outcomesRaw.all === 'object' ? (outcomesRaw.all as Record<string, unknown>) : null;

    markets.push({
      id,
      label,
      symbol,
      region,
      asOf,
      close: finiteOrNull(m.close),
      change1dPct: finiteOrNull(m.change1d) !== null ? Math.round((m.change1d as number) * 100) / 100 : null,
      tempScore,
      state,
      stateLabel: describeMarketTempState(tempScore, state, coldSignals, hotSignals),
      coldSignals,
      hotSignals,
      streakDays,
      components,
      weekAgo: parseAnchor(m.week),
      monthAgo: parseAnchor(m.month),
      historyStart: asIsoDay(m.from),
      outcomes: outcomesRaw
        ? {
            cold21: parseOutcomeBucket(coldOut?.h21),
            cold63: parseOutcomeBucket(coldOut?.h63),
            hot21: parseOutcomeBucket(hotOut?.h21),
            hot63: parseOutcomeBucket(hotOut?.h63),
            base21: parseOutcomeBucket(allOut?.h21),
            base63: parseOutcomeBucket(allOut?.h63),
          }
        : null,
    });
  }

  if (markets.length === 0) return undefined;
  return MarketTemperatureBoardSchema.parse({
    asOf: markets[0]!.asOf,
    sourceLabel: nonEmpty(rawFile.sourceLabel) ?? '1991년 이후 지수 종가 기준 5지표 백분위',
    formulaNote: '5개 구성 지표(125일선 거리·52주 위치·RSI 14일·낮은 변동성·20일 수익률)의 역사적 백분위 단순 평균(0°~100°)이며, 과열·냉각 구간별 비겹침 후행 통계와 전체 기저율을 함께 표기합니다.',
    markets,
  });
}
