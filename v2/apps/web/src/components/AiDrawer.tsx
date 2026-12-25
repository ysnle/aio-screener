import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import {
  Briefcase,
  Check,
  Copy,
  Database,
  ExternalLink,
  Globe,
  Lock,
  Maximize2,
  Minimize2,
  RefreshCw,
  RotateCcw,
  Send,
  Sparkles,
  Square,
  X,
} from 'lucide-react';
import type {
  AiRequestContext,
  DailyBrief,
  NewsArchiveSnapshot,
  ScreenerStockRow,
  SnapshotManifest,
  StockDossier,
  ThemesSnapshot,
} from '@aio/contracts';
import { useStockDossier } from '@/data/hooks';
import { buildRichWorkspaceContext, buildSmartFollowUpChips } from '@/data/ai-context-bridge';
import {
  askSharedAi,
  SharedAiFailure,
  type AiBudgetMeta,
  type AiCitation,
  type AiHistoryTurn,
  type SharedAiHealth,
  type SharedTransport,
} from '@/data/shared-ai';
import { CAUTION_FLAG_KO, formatPrice, sectorLabelKo } from '@/lib/format';
import { useVaultStore } from '@/store/vault';
import { AiMarkdown } from './AiMarkdown';
import { StatusBadge } from './StatusBadge';

interface ChatMessage {
  readonly id: string;
  readonly role: 'user' | 'assistant' | 'system';
  readonly text: string;
  readonly promptText?: string;
  readonly sourceTag?: string;
  readonly citations?: readonly AiCitation[];
  readonly usedWebSearch?: boolean;
  readonly cacheReadTokens?: number;
  readonly truncated?: boolean;
  readonly fallbackPrompt?: string;
  readonly fallbackSection?: string;
  readonly liveTurn?: boolean;
}

export interface AiOpenRequest {
  readonly section?: string;
  readonly prompt?: string;
  readonly nonce: number;
}

interface AiDrawerProps {
  readonly snapshotId?: string | null;
  readonly manifest?: SnapshotManifest | null;
  readonly stocks: readonly ScreenerStockRow[];
  readonly transport?: SharedTransport;
  readonly health?: SharedAiHealth | null;
  readonly open: boolean;
  readonly onClose: () => void;
  readonly brief: DailyBrief | null;
  readonly newsArchive?: NewsArchiveSnapshot | null;
  readonly themes?: ThemesSnapshot | null;
  readonly request?: AiOpenRequest | null;
}

const SESSION_STORAGE_KEY = 'aio-v2-ai-chat-history';

const WORKSPACE_LABEL_KO: Readonly<Record<AiRequestContext['workspace'], string>> = {
  today: '브리핑',
  market: '시장·테마',
  screener: '스크리너',
  stock: '종목 분석',
  portfolio: '포트폴리오',
  library: '리서치',
};

function findMentionedStock(
  prompt: string,
  stocks: readonly ScreenerStockRow[],
  activeSymbol: string | null,
): ScreenerStockRow | null {
  const upper = prompt.toUpperCase();
  for (const s of stocks) {
    const sym = s.symbol.toUpperCase();
    if (sym.length >= 2 && new RegExp(`(?:^|[^A-Z0-9.])${sym.replace('.', '\\.')}(?:$|[^A-Z0-9.])`).test(upper)) {
      return s;
    }
  }
  const lower = prompt.toLowerCase();
  for (const s of stocks) {
    const name = s.name.trim();
    if (name.length >= 2 && name !== s.symbol && lower.includes(name.toLowerCase())) {
      return s;
    }
  }
  if (activeSymbol) {
    return stocks.find((s) => s.symbol.toUpperCase() === activeSymbol.toUpperCase()) ?? null;
  }
  return null;
}

function formatStockSnapshotReply(
  stock: ScreenerStockRow,
  dossier?: StockDossier | null,
): { text: string; verifiedLabel: string } {
  const fmtPct = (v: number | null) => (v !== null ? `${v > 0 ? '+' : ''}${v.toFixed(1)}%` : '—');
  const title = stock.name && stock.name !== stock.symbol ? `${stock.symbol} ${stock.name}` : stock.symbol;
  const sector = stock.sector ? ` · ${sectorLabelKo(stock.sector)}` : '';
  const lines = [
    `### ${title}${sector} (${stock.asOf} 종가 기준)`,
    `- **종가:** ${formatPrice(stock.price, stock.market)} (1D ${fmtPct(stock.ret1d)} · 1주 ${fmtPct(stock.ret1w)} · 1개월 ${fmtPct(stock.ret1m)} · 3개월 ${fmtPct(stock.ret3m)})`,
    `- **추세 위치:** 50일선 ${fmtPct(stock.vs50)} · 200일선 ${fmtPct(stock.vs200)} · RSI(14) ${stock.rsi !== null ? Math.round(stock.rsi) : '—'}`,
    `- **펀더멘털·팩터:** 후행 P/E ${stock.pe !== null ? `${stock.pe.toFixed(1)}x` : '—'} · 영업이익률 ${stock.opMargin !== null ? `${stock.opMargin.toFixed(1)}%` : '—'} · 팩터 백분위 ${stock.rankPercentile !== null ? `${Math.round(stock.rankPercentile)}점` : '자료부족'}`,
  ];
  if (dossier && dossier.symbol.toUpperCase() === stock.symbol.toUpperCase()) {
    if (dossier.profile.summary) {
      lines.push(`\n### 사업·밸류체인 요약\n${dossier.profile.summary.slice(0, 260)}`);
    }
    if (dossier.thesisAngles.bull.length > 0 || dossier.thesisAngles.bear.length > 0) {
      lines.push('\n### 핵심 관점 (긍정 vs 리스크)');
      if (dossier.thesisAngles.bull[0]) lines.push(`- **긍정 근거:** ${dossier.thesisAngles.bull[0]}`);
      if (dossier.thesisAngles.bear[0]) lines.push(`- **반증·리스크:** ${dossier.thesisAngles.bear[0]}`);
    }
    if (dossier.filings.length > 0) {
      const latest = dossier.filings[0]!;
      lines.push(`\n### 최근 공시 (${latest.filedAt} · ${latest.form})\n- ${latest.summary || latest.accession}`);
    }
  }
  if (stock.cautionFlags.length > 0) {
    const flagsKo = stock.cautionFlags.map((f) => CAUTION_FLAG_KO[f] ?? f).join(', ');
    lines.push(`- **주의 표시:** ${flagsKo}`);
  }
  lines.push('\n종목 상세 화면에서 캔들 차트, 역 DCF 시뮬레이터, 실적 서프라이즈 및 투자 논지를 이어서 확인할 수 있습니다.');
  return {
    text: lines.join('\n'),
    verifiedLabel: dossier ? '종목 상세보고서·원장 통합 요약' : '스크리너 검증 스냅샷 요약',
  };
}

function buildVerifiedOfflineReply(params: {
  readonly prompt: string;
  readonly brief: DailyBrief | null;
  readonly newsArchive?: NewsArchiveSnapshot | null;
  readonly themes?: ThemesSnapshot | null;
  readonly stocks: readonly ScreenerStockRow[];
  readonly activeSymbol: string | null;
  readonly activeDossier?: StockDossier | null;
  readonly sectionHint: string | undefined;
  readonly workspace: AiRequestContext['workspace'];
}): { text: string; verifiedLabel: string } | null {
  const { prompt, brief, newsArchive, themes, stocks, activeSymbol, activeDossier, sectionHint, workspace } = params;
  if (!brief) return null;
  const q = prompt.toLowerCase();

  // 1. Market Temperature queries (5 global indices + 35y non-overlapping base rate)
  if (/온도|과열|냉각|기저율/.test(q) && brief.marketTemperature && brief.marketTemperature.markets.length > 0) {
    const rows = brief.marketTemperature.markets.map(
      (m) => `| ${m.label} | ${m.tempScore.toFixed(1)}° | ${m.stateLabel} | ${m.change1dPct !== null ? `${m.change1dPct > 0 ? '+' : ''}${m.change1dPct.toFixed(2)}%` : '—'} |`,
    );
    const spx = brief.marketTemperature.markets[0]!;
    const out63 = spx.outcomes?.cold63;
    const base63 = spx.outcomes?.base63;
    const statLine =
      out63 && base63
        ? `\n\n- **S&P 500 35년 비겹침 통계(냉각 63거래일, n=${out63.n}):** 중앙값 ${out63.median !== null ? `${out63.median > 0 ? '+' : ''}${out63.median.toFixed(2)}%` : '—'} · 상승비율 ${out63.hitRate ?? '—'}% (전체 기저율 ${base63.hitRate ?? '—'}%)`
        : '';
    return {
      text: [
        `### 글로벌 5대 지수 시장 온도 (${brief.marketTemperature.asOf} 기준)`,
        '| 지수 | 온도 | 상태 | 1D |',
        '| --- | --- | --- | --- |',
        ...rows,
        `\n- **산식:** ${brief.marketTemperature.formulaNote}${statLine}`,
      ].join('\n'),
      verifiedLabel: '시장 온도 원장(1991~2026) 요약',
    };
  }

  // 2. Weekly 7-Day News / Trend Keywords / AIO PICK queries
  if (/7일|화두|트렌드|핵심\s*소식|pick|이번\s*주.*뉴스/.test(q) && newsArchive && newsArchive.items.length > 0) {
    const topTrends = newsArchive.trendKeywords
      .slice(0, 5)
      .map((t) => `${t.rank}. **${t.keyword}** (${t.count}건${t.linkedSymbols.length ? ` · ${t.linkedSymbols.slice(0, 2).join(', ')}` : ''})`)
      .join('\n');
    const topPicks = newsArchive.picks
      .slice(0, 4)
      .map((p) => `- **(${p.localDateKst})** ${p.headline}${p.summaryLines?.[0] ? `\n  · ${p.summaryLines[0]}` : ''}`)
      .join('\n');
    return {
      text: `### 최근 7일 핵심 화두 (${newsArchive.windowStart} ~ ${newsArchive.windowEnd})\n${topTrends}\n\n### AIO PICK 핵심 소식\n${topPicks}`,
      verifiedLabel: `7일 누적 뉴스 아카이브(${newsArchive.totalCount}건) 요약`,
    };
  }

  // 3. Explicit schedule / calendar / holiday queries
  if (/일정|캘린더|휴장|반일장|조기\s*마감|크리스마스|성탄절|이번\s*주|다음\s*주/.test(q) && (brief.calendarAhead?.length ?? 0) > 0) {
    const keyEvents = brief.calendarAhead
      .filter((e) => e.importance === 'high' || e.kind === 'macro' || e.kind === 'holiday' || e.kind === 'central_bank')
      .slice(0, 8);
    const list = (keyEvents.length > 0 ? keyEvents : brief.calendarAhead.slice(0, 6))
      .map((e) => `- **${e.date} [${e.market}]** ${e.title}${e.timeKst ? ` · ${e.timeKst}` : ''}${e.detail ? ` — ${e.detail}` : ''}`)
      .join('\n');
    const macroReading =
      /pce|물가/.test(q) && brief.screenReadings?.macro?.status === 'verified'
        ? `\n\n### 매크로 검증 해설\n${brief.screenReadings.macro.text}`
        : '';
    return {
      text: `### 다가오는 핵심 시장 일정 (KST 기준)\n${list}${macroReading}`,
      verifiedLabel: '스냅샷 캘린더 원장 요약',
    };
  }

  // 4. Explicit stock mention or active stock workspace
  const mentionedStock = findMentionedStock(prompt, stocks, workspace === 'stock' ? activeSymbol : null);
  if (mentionedStock && (workspace === 'stock' || /주가|추세|이평|종가|재무|반증|요약|분석|어때|어떻/.test(q))) {
    return formatStockSnapshotReply(mentionedStock, activeDossier);
  }

  // 5. Section-specific verified summaries
  if (sectionHint === 'checkpoints' && (brief.checkpoints || brief.rallyTracking)) {
    const rt = brief.rallyTracking;
    const cps = (brief.checkpoints ?? [])
      .map((c) => `- **[${c.status === 'pass' ? '통과' : c.status === 'alert' ? '주의' : '경계'}] ${c.label}:** ${c.currentValue} (기준 ${c.threshold})`)
      .join('\n');
    const div = brief.crossAssetDivergence
      ? `\n\n### 교차자산 판독\n**${brief.crossAssetDivergence.headline}**\n${brief.crossAssetDivergence.summary}`
      : '';
    return {
      text: `### 핵심 분기 체크포인트 · ${rt?.phaseLabel ?? '진행 중'}\n${rt?.summary ?? ''}\n\n${cps}${div}`,
      verifiedLabel: '스냅샷 검증 해석 기반',
    };
  }
  if (sectionHint === 'outlooks2027') {
    return {
      text: `### 2027년 18개 기관 전망 요약\n- **공통 합의:** ① AI 구축→도입/수익화 선별, ② S&P 500 집중도 완화·비미국/균형 분산, ③ 5%대 장기금리 뉴노멀, ④ 전력·인프라·사모신용(ABF) 비중 확대.\n- **주요 의견 분기:** 연준 추가 인상(KKR/State Street) vs Q1 정점(Amundi), 미국 대형주 유지(BlackRock/AB) vs 비미국 확산(Invesco/Capital Group), AI 투자 지속 vs FCF·부채 부담(Apollo/Schroders).\n\n리서치 › 2027 기관 전망 탭에서 18개 리포트 원문과 수치를 확인할 수 있습니다.`,
      verifiedLabel: '리서치 원문 큐레이션 기반',
    };
  }
  if ((sectionHint === 'ai-chain' || /공급망|대만|capex/.test(q)) && themes?.aiSupplyChainDashboard) {
    const capex = themes.aiSupplyChainDashboard.bigtechCapex;
    const tw = themes.aiSupplyChainDashboard.taiwanRevenue;
    const parts = ['### AI 공급망 · 실물 지표 요약'];
    if (capex?.summary) parts.push(`- **빅테크 CapEx/OCF:** ${capex.summary}`);
    if (tw && tw.groups.length > 0) {
      const gStr = tw.groups
        .slice(0, 4)
        .map((g) => `${g.name} YoY ${g.avgYoyPct !== null ? `${g.avgYoyPct > 0 ? '+' : ''}${g.avgYoyPct.toFixed(1)}%` : '—'}`)
        .join(' · ');
      parts.push(`- **대만 월간 매출(${tw.latestMonth}):** ${gStr}`);
    }
    if (brief.screenReadings?.themes?.status === 'verified') {
      parts.push(`\n${brief.screenReadings.themes.text}`);
    }
    return { text: parts.join('\n'), verifiedLabel: 'AI 공급망 원장 요약' };
  }
  if (sectionHint === 'sentiment' && brief.psychologyPulse) {
    const pp = brief.psychologyPulse;
    const nar = pp.narrativeBalance;
    const topTopics = pp.investorFocus.slice(0, 3).map((t) => `${t.topic}(${t.mentionCount}건)`).join(', ');
    const readingText = brief.screenReadings?.sentiment?.status === 'verified' ? `\n\n${brief.screenReadings.sentiment.text}` : '';
    return {
      text: `### 시장 심리 · 내러티브 요약\n- **공포·탐욕:** ${pp.fearGreed ? `${pp.fearGreed.score.toFixed(0)} (${pp.fearGreed.rating})` : '—'}\n- **변동성 기간구조:** ${pp.volStructure.termLabel} (VIX9D ${pp.volStructure.vix9d ?? '—'} / VIX ${pp.volStructure.vix ?? '—'} / VIX3M ${pp.volStructure.vix3m ?? '—'})\n- **뉴스 내러티브(${nar.corpusCount}건):** ${nar.stanceLabel} (긍정 ${nar.positivePct}% · 경계 ${nar.negativePct}%)\n- **핵심 관심 쟁점:** ${topTopics}${readingText}`,
      verifiedLabel: '스냅샷 검증 해석 기반',
    };
  }

  const readings = brief.screenReadings ?? {};
  const matchKey = (() => {
    if (sectionHint && readings[sectionHint]) return sectionHint;
    if (/폭|breadth|sma|이평|참여|신고가|러셀/.test(q)) return 'breadth';
    if (/금리|국채|환율|달러|엔|fxbond|곡선|커브/.test(q)) return 'fxbond';
    if (/매크로|물가|pce|cpi|고용|실업|연준|fomc|경기|사분면/.test(q)) return 'macro';
    if (/테마|섹터|주도|반도체|rrg|ai\s*공급망/.test(q)) return 'themes';
    if (/한국|코스피|코스닥|korea/.test(q)) return 'korea';
    if (/차트|지수|지지|저항|돌파|반등|추세/.test(q)) return 'charts';
    if (/심리|공포|탐욕|vix|aaii/.test(q)) return 'sentiment';
    if (/뉴스|기사|사건|보도/.test(q)) return 'news';
    if (/시장\s*상태|판정|6축|시나리오|전환/.test(q)) return 'signal';
    if (workspace === 'market') return 'signal';
    return null;
  })();

  if (/달러|dxy|엔화|boj|일본은행|환율|usdjpy/.test(q) && brief.globalFxBoard) {
    const fxLines = brief.globalFxBoard.currencies
      .slice(0, 4)
      .map(
        (c) =>
          `- **${c.label}:** ${c.value.toFixed(c.decimals)} (1년 범위 ${c.range1yPct?.toFixed(0)}%, 20D ${c.chg20dPct !== null ? `${c.chg20dPct > 0 ? '+' : ''}${c.chg20dPct.toFixed(2)}%` : '—'})`,
      )
      .join('\n');
    const cb = brief.globalFxBoard.centralBankHeadlines.slice(0, 2).map((h) => `- **[${h.bank}]** ${h.headline}`).join('\n');
    return {
      text: `### 글로벌 환율 · 중앙은행 요약\n${brief.globalFxBoard.summary}\n\n${fxLines}${cb ? `\n\n### 관련 핵심 소식\n${cb}` : ''}`,
      verifiedLabel: '스냅샷 검증 해석 기반',
    };
  }

  if (matchKey && readings[matchKey]?.status === 'verified') {
    const labelMap: Record<string, string> = {
      signal: '시장 상태',
      breadth: '시장 폭',
      macro: '매크로',
      sentiment: '투자 심리',
      fxbond: '금리·환율',
      charts: '지수 차트',
      themes: '테마·섹터',
      korea: '한국 시장',
      news: '뉴스',
    };
    return {
      text: `### ${labelMap[matchKey] ?? matchKey} 검증 해설\n${readings[matchKey]!.text}`,
      verifiedLabel: '스냅샷 검증 해석 기반',
    };
  }

  if (brief.marketCommentary?.status === 'verified' && brief.marketCommentary.paragraphs.length > 0) {
    const header = brief.marketCommentary.diagnosis ? `### 시황 종합 · ${brief.marketCommentary.diagnosis}` : '### 시황 종합 해설';
    const scenarioLine = brief.scenarios?.headline ? `\n\n### 시나리오 점검\n${brief.scenarios.headline}` : '';
    return {
      text: `${header}\n${brief.marketCommentary.paragraphs.join('\n\n')}${scenarioLine}`,
      verifiedLabel: '스냅샷 검증 해석 기반',
    };
  }

  const { verdict, counts, axes } = brief.marketRegime;
  const lines = axes.map((a) => `- **${a.axis}:** ${a.label} (${a.value ?? '—'})`).join('\n');
  return {
    text: `### 현재 시장 판정: ${verdict}\n양호 ${counts.favorable} · 중립 ${counts.neutral} · 부담 ${counts.burden} · 미확인 ${counts.unknown}\n\n${lines}`,
    verifiedLabel: '원장 사실 요약',
  };
}

function loadPersistedMessages(): ChatMessage[] {
  try {
    const raw = sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ChatMessage[]).slice(-20) : [];
  } catch {
    return [];
  }
}

export function AiDrawer({
  snapshotId = null,
  manifest = null,
  stocks,
  transport,
  health,
  open,
  onClose,
  brief,
  newsArchive = null,
  themes = null,
  request,
}: AiDrawerProps) {
  const location = useLocation();
  const trades = useVaultStore((s) => s.trades);
  const pending = useRef<AbortController | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => () => pending.current?.abort(), []);

  const [question, setQuestion] = useState('');
  const [sending, setSending] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [wideMode, setWideMode] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [budgetMeta, setBudgetMeta] = useState<AiBudgetMeta | null>(null);
  const [webSearchOptIn, setWebSearchOptIn] = useState(false);
  const [includePortfolioStructure, setIncludePortfolioStructure] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>(() => loadPersistedMessages());
  const [handledNonce, setHandledNonce] = useState<number>(0);

  useEffect(() => {
    try {
      sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(messages.slice(-20)));
    } catch {
      // ignore sessionStorage quota failures
    }
  }, [messages]);

  useEffect(() => {
    if (!sending) {
      setElapsedSec(0);
      return;
    }
    const started = Date.now();
    const t = window.setInterval(() => {
      setElapsedSec((Date.now() - started) / 1000);
    }, 200);
    return () => window.clearInterval(t);
  }, [sending]);

  const routeContext = useMemo<{ workspace: AiRequestContext['workspace']; symbol: string | null }>(() => {
    const p = location.pathname;
    if (p.startsWith('/market')) return { workspace: 'market', symbol: null };
    if (p.startsWith('/screener')) return { workspace: 'screener', symbol: null };
    if (p.startsWith('/stock/')) {
      const candidate = decodeURIComponent(p.split('/')[2] ?? '').toUpperCase();
      return { workspace: 'stock', symbol: stocks.find((row) => row.symbol.toUpperCase() === candidate)?.symbol ?? null };
    }
    if (p.startsWith('/portfolio')) return { workspace: 'portfolio', symbol: null };
    if (p.startsWith('/library')) return { workspace: 'library', symbol: null };
    return { workspace: 'today', symbol: null };
  }, [location.pathname, stocks]);

  const knownSymbolSet = useMemo(() => {
    const s = new Set<string>();
    for (const r of stocks) s.add(r.symbol.toUpperCase());
    return s;
  }, [stocks]);

  const activeStock = useMemo(
    () => (routeContext.symbol ? stocks.find((s) => s.symbol === routeContext.symbol) ?? null : null),
    [routeContext.symbol, stocks],
  );

  // Load published StockDossier automatically when user asks from a stock workspace!
  const activeDossierPublished = Boolean(
    routeContext.symbol &&
      snapshotId &&
      manifest?.files[`stocks/${routeContext.symbol}.json`]?.path === `snapshots/${snapshotId}/stocks/${routeContext.symbol}.json`,
  );
  const activeDossierResource = useStockDossier(
    open && activeDossierPublished ? snapshotId : null,
    open && activeDossierPublished ? routeContext.symbol : null,
  );
  const activeDossier = activeDossierResource.data;

  // Live preview of connected data sources shown to the user
  const connectedSourceBadges = useMemo(() => {
    if (!brief) return [];
    const list: string[] = ['브리핑 원장'];
    if (brief.marketTemperature) list.push('시장온도 5지수');
    if (newsArchive && newsArchive.totalCount > 0) list.push(`7일 뉴스 ${newsArchive.totalCount}건`);
    if (themes) list.push('테마·AI공급망');
    if (activeStock) list.push(activeDossier ? `${activeStock.symbol} 상세보고서` : `${activeStock.symbol} 지표`);
    if (includePortfolioStructure && trades.length > 0) list.push('포트폴리오 비중(금액 제외)');
    return list;
  }, [activeDossier, activeStock, brief, includePortfolioStructure, newsArchive, themes, trades.length]);

  const promptChips = useMemo<string[]>(() => {
    if (routeContext.workspace === 'stock' && routeContext.symbol) {
      return [
        `${routeContext.symbol}의 최근 주가·재무·실적 쟁점을 표와 함께 요약해 줘`,
        `${routeContext.symbol}의 핵심 반증 조건 3가지와 주의 플래그는?`,
        `최근 7일 뉴스 중 ${routeContext.symbol} 및 연관 테마 흐름 정리`,
      ];
    }
    if (routeContext.workspace === 'screener') {
      return [
        '현재 시장 국면에서 어떤 팩터·주의 플래그를 가장 조심해야 해?',
        '글로벌 5대 지수 시장 온도와 기저율 관점에서 지금 추격/선별 기준은?',
        '최근 7일 화두(트렌드)와 맞물리는 강한 섹터를 정리해 줘',
      ];
    }
    if (routeContext.workspace === 'market') {
      return [
        '현재 6축 판정에서 중립·부담 축의 전환 조건을 표로 정리해 줘',
        '글로벌 5대 지수 시장 온도(5지표)와 S&P 500·나스닥 시장 폭을 연결해 해석해 줘',
        '매크로 물가·금리·환율과 다음 발표 시나리오별 확인 포인트',
        'AI 공급망(대만 매출·빅테크 CapEx)과 주도 테마 흐름 요약',
      ];
    }
    if (routeContext.workspace === 'portfolio') {
      return [
        '집중도 점검 기준(10/15/25%)과 현재 시장 국면 연결 해석',
        'FIFO 실현손익과 평가손익을 함께 점검하는 핵심 원칙',
        '내 논지 기록에서 반증 조건을 명확히 쓰는 팁',
      ];
    }
    if (routeContext.workspace === 'library') {
      return [
        'AI 산업 아틀라스의 7개 계층이 수익률에 연결되는 방식은?',
        '13F 대가 보유 종목 공시(45일 지연) 해석 시 주의할 점은?',
        '검증된 투자 원리를 내 스크리너 조건에 옮기는 방법은?',
      ];
    }
    return [
      '최근 7일 핵심 화두(AIO PICK)와 시장 방향을 3줄로 정리해 줘',
      '글로벌 5대 지수 시장 온도와 35년 기저율 관점에서 지금 위치는?',
      '이번 주 핵심 일정(PCE·반일장·휴장)과 시나리오별 확인 포인트',
    ];
  }, [routeContext.symbol, routeContext.workspace]);

  const lastAssistantMsg = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      if (messages[i]?.role === 'assistant') return messages[i]!;
    }
    return null;
  }, [messages]);

  const followUpChips = useMemo(() => {
    if (!lastAssistantMsg || sending) return [];
    return buildSmartFollowUpChips({
      workspace: routeContext.workspace,
      activeSymbol: routeContext.symbol,
      lastReplyText: lastAssistantMsg.text,
    });
  }, [lastAssistantMsg, routeContext.symbol, routeContext.workspace, sending]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, open]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, sending]);

  const appendOfflineSummary = (prompt: string, sectionHint?: string) => {
    if (!brief) return;
    const offline = buildVerifiedOfflineReply({
      prompt,
      brief,
      newsArchive,
      themes,
      stocks,
      activeSymbol: routeContext.symbol,
      activeDossier,
      sectionHint,
      workspace: routeContext.workspace,
    });
    if (offline) {
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}-${Math.random()}`,
          role: 'assistant',
          text: offline.text,
          promptText: prompt,
          sourceTag: `${offline.verifiedLabel} · ${brief.session} 기준`,
          liveTurn: false,
        },
      ]);
    }
  };

  const handleSend = async (rawText: string, opts?: { readonly sectionHint?: string; readonly forceWebSearch?: boolean }) => {
    const prompt = rawText.trim();
    if (!prompt || !brief || sending || pending.current) return;
    setQuestion('');
    const userMsg: ChatMessage = {
      id: `u-${Date.now()}-${Math.random()}`,
      role: 'user',
      text: prompt,
      liveTurn: Boolean(transport),
    };

    const recentHistory: AiHistoryTurn[] = messages
      .filter((m): m is ChatMessage & { role: 'user' | 'assistant' } =>
        (m.role === 'user' || m.role === 'assistant') && m.liveTurn === true,
      )
      .slice(-6)
      .map((m) => ({ role: m.role, content: m.text }));

    setMessages((prev) => [...prev, userMsg]);

    if (!transport) {
      appendOfflineSummary(prompt, opts?.sectionHint);
      return;
    }

    const mentioned = findMentionedStock(prompt, stocks, routeContext.symbol);
    const richContext = buildRichWorkspaceContext({
      prompt,
      workspace: routeContext.workspace,
      brief,
      newsArchive,
      themes,
      stocks,
      activeStock: mentioned ?? activeStock,
      activeDossier,
      includePortfolioStructure,
      trades,
    });

    const canSearch =
      (opts?.forceWebSearch || webSearchOptIn) &&
      health?.webSearchAvailable !== false &&
      !budgetMeta?.webSearchRemoved;
    const usePromptCaching = health?.promptCaching === true;

    const controller = new AbortController();
    pending.current = controller;
    setSending(true);
    try {
      const reply = await askSharedAi(
        transport,
        prompt,
        { ...routeContext, sessionDate: brief.session },
        richContext.facts,
        AbortSignal.any([controller.signal, AbortSignal.timeout(45_000)]),
        {
          history: recentHistory,
          webSearch: canSearch,
          usePromptCaching,
          allowedDates: richContext.allowedDates,
          allowedSymbols: richContext.allowedSymbols,
          contextSummary: richContext.contextSummary,
        },
      );
      if (controller.signal.aborted) return;
      setBudgetMeta(reply.budgetMeta);
      if (reply.budgetMeta.webSearchRemoved) setWebSearchOptIn(false);
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: reply.text,
          promptText: prompt,
          sourceTag: `${brief.session} 원장 검증 AI${reply.usedWebSearch ? ' · 웹검색 포함' : ''}${reply.cacheReadTokens ? ' · 캐시 절감' : ''}`,
          citations: reply.citations,
          usedWebSearch: reply.usedWebSearch,
          cacheReadTokens: reply.cacheReadTokens,
          truncated: reply.truncated,
          liveTurn: true,
        },
      ]);
    } catch (err) {
      if (controller.signal.aborted) return;
      const errMsg = err instanceof SharedAiFailure ? err.message : '답변을 확인할 수 없습니다.';
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: 'system',
          text: errMsg,
          fallbackPrompt: prompt,
          fallbackSection: opts?.sectionHint,
        },
      ]);
    } finally {
      pending.current = null;
      if (!controller.signal.aborted) setSending(false);
    }
  };

  useEffect(() => {
    if (open && request && request.nonce > handledNonce && request.prompt) {
      setHandledNonce(request.nonce);
      void handleSend(request.prompt, { sectionHint: request.section });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, request]);

  const handleCopyMessage = async (msg: ChatMessage) => {
    try {
      await navigator.clipboard.writeText(msg.text);
      setCopiedId(msg.id);
      window.setTimeout(() => setCopiedId((curr) => (curr === msg.id ? null : curr)), 2000);
    } catch {
      // ignore clipboard restrictions
    }
  };

  if (!open) return null;

  const effectiveBudgetState = budgetMeta?.state ?? health?.budgetState ?? null;
  const budgetTone =
    !transport
      ? 'muted'
      : effectiveBudgetState === 'exhausted'
        ? 'bad'
        : effectiveBudgetState === 'low'
          ? 'warn'
          : health?.reachable === false
            ? 'warn'
            : 'good';

  const statusPillLabel = !transport
    ? '스냅샷 검증 모드'
    : health?.reachable === false
      ? 'Worker 연결 점검'
      : effectiveBudgetState === 'exhausted'
        ? '월 예산 경고'
        : effectiveBudgetState === 'low'
          ? '월 예산 80% 주의'
          : '실시간 AI 연결';

  const budgetSpendDetail =
    budgetMeta?.spentUsd !== null &&
    budgetMeta?.spentUsd !== undefined &&
    budgetMeta?.limitUsd !== null &&
    budgetMeta?.limitUsd !== undefined
      ? `$${budgetMeta.spentUsd.toFixed(2)} / $${budgetMeta.limitUsd.toFixed(0)} (${budgetMeta.monthUtc ?? 'UTC'})`
      : null;

  const webSearchEligible = Boolean(transport && health?.webSearchAvailable !== false && !budgetMeta?.webSearchRemoved);

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/35"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label="AI 리서치 도우미"
    >
      <div
        className={`flex h-full w-full flex-col border-l border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-[var(--shadow-popover)] transition-[max-width] duration-200 ${
          wideMode ? 'max-w-[720px]' : 'max-w-[480px]'
        }`}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-3">
          <div className="flex min-w-0 items-center gap-2">
            <Sparkles className="h-4 w-4 shrink-0 text-[var(--accent)]" aria-hidden="true" />
            <h2 className="m-0 whitespace-nowrap text-[15px] font-bold text-[var(--text-primary)]">AI 리서치 애널리스트</h2>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <StatusBadge tone={budgetTone}>
              <span className="tabular" title={budgetSpendDetail ?? undefined}>
                {statusPillLabel}
              </span>
            </StatusBadge>
            <button
              type="button"
              onClick={() => setWideMode((v) => !v)}
              title={wideMode ? '기본 너비로 축소' : '넓은 리서치 보기'}
              aria-label={wideMode ? '기본 너비로 축소' : '넓은 리서치 보기'}
              className="hidden h-7 w-7 cursor-pointer items-center justify-center rounded-[var(--radius-tag)] border border-[var(--border-subtle)] bg-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] md:inline-flex"
            >
              {wideMode ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
            </button>
            {messages.length > 0 ? (
              <button
                type="button"
                onClick={() => {
                  pending.current?.abort();
                  pending.current = null;
                  setSending(false);
                  setMessages([]);
                }}
                title="대화 초기화"
                aria-label="새 대화 시작"
                className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-[var(--radius-tag)] border border-[var(--border-subtle)] bg-transparent px-2 text-[11px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
              >
                <RotateCcw className="h-3 w-3" />
                새 대화
              </button>
            ) : null}
            <button
              type="button"
              onClick={onClose}
              aria-label="AI 도우미 닫기"
              className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-[var(--radius-tag)] border-0 bg-transparent text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Connected Live Context & Privacy Bar */}
        <div className="space-y-1.5 border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)]/80 px-4 py-2 text-[11px] text-[var(--text-secondary)]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1">
              <Lock className="h-3 w-3 shrink-0" aria-hidden="true" />
              {includePortfolioStructure
                ? '비중·섹터 구조만 익명 참조 (금액·매입가 절대 미전송)'
                : '개인 포트폴리오·거래 기록은 절대 전송하지 않습니다.'}
            </span>
            <span className="tabular font-semibold text-[var(--text-primary)]">
              {WORKSPACE_LABEL_KO[routeContext.workspace]}
              {routeContext.symbol ? ` · ${routeContext.symbol}` : ''}
              {brief?.session ? ` · ${brief.session}` : ''}
            </span>
          </div>

          {connectedSourceBadges.length > 0 ? (
            <div className="flex flex-wrap items-center gap-1">
              <Database className="h-3 w-3 shrink-0 text-[var(--accent)]" aria-hidden="true" />
              {connectedSourceBadges.map((src) => (
                <span
                  key={src}
                  className="rounded-[var(--radius-pill)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-0 text-[10px] font-medium text-[var(--text-secondary)]"
                >
                  {src}
                </span>
              ))}
              {trades.length > 0 ? (
                <button
                  type="button"
                  aria-pressed={includePortfolioStructure}
                  onClick={() => setIncludePortfolioStructure((v) => !v)}
                  className={`ml-auto inline-flex cursor-pointer items-center gap-1 rounded-[var(--radius-pill)] border px-2 py-0 text-[10px] font-semibold ${
                    includePortfolioStructure
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--accent)]'
                  }`}
                >
                  <Briefcase className="h-2.5 w-2.5" />
                  비중 구조 {includePortfolioStructure ? '포함됨' : '포함'}
                </button>
              ) : null}
            </div>
          ) : null}
        </div>

        {/* Messages */}
        <div className="aio-scroll flex-1 space-y-3 overflow-y-auto p-4">
          {!transport ? (
            <div className="rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/70 p-3 text-[12px] text-[var(--text-secondary)]">
              <p className="m-0 font-semibold text-[var(--text-primary)]">원장 통합 검증 모드 (로컬/미리보기)</p>
              <p className="mt-1 mb-0 leading-relaxed">
                불필요한 API 과금을 막기 위해 로컬에서는 브리핑·시장온도·7일 뉴스·종목 보고서 원장으로 즉시 응답합니다. 배포 사이트에서는 공용 Claude Worker(월 $20 목표 · 경고만, 차단 없음)에 자동 연결됩니다.
              </p>
            </div>
          ) : effectiveBudgetState === 'exhausted' || effectiveBudgetState === 'low' ? (
            <div className="rounded-[var(--radius-control)] border border-[var(--status-warn-border)] bg-[var(--status-warn-bg)] px-3 py-2 text-[11.5px] text-[var(--status-warn)]">
              <strong>
                {effectiveBudgetState === 'exhausted' ? '월 목표 예산($20) 도달 안내' : '월 목표 예산($20) 80% 도달 안내'}
              </strong>
              {budgetSpendDetail ? ` (${budgetSpendDetail})` : ''} — 정책상 경고만 표시하며 질의는 차단하지 않습니다.
            </div>
          ) : null}

          {messages.length === 0 ? (
            <div className="space-y-2">
              <p className="m-0 text-[12px] font-semibold text-[var(--text-secondary)]">
                현재 화면({WORKSPACE_LABEL_KO[routeContext.workspace]}) 맞춤 질문
              </p>
              {promptChips.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => void handleSend(chip)}
                  className="block w-full cursor-pointer rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-left text-[13px] text-[var(--text-primary)] transition-colors hover:border-[var(--accent)] hover:bg-[var(--bg-subtle)]"
                >
                  {chip}
                </button>
              ))}
            </div>
          ) : (
            <>
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`rounded-[var(--radius-control)] px-3.5 py-2.5 text-[13px] leading-relaxed ${
                    msg.role === 'user'
                      ? 'ml-8 bg-[var(--accent)] text-[var(--accent-ink)]'
                      : msg.role === 'system'
                        ? 'border border-[var(--status-warn-border)] bg-[var(--status-warn-bg)]/50 text-[var(--text-primary)]'
                        : 'mr-1 border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)]'
                  }`}
                >
                  {msg.sourceTag ? (
                    <div className="mb-1.5 flex items-center justify-between gap-2 text-[10.5px] font-semibold text-[var(--text-muted)]">
                      <span>{msg.sourceTag}</span>
                      {msg.truncated ? <span className="text-[var(--status-warn)]">응답 길이 상한 도달</span> : null}
                    </div>
                  ) : null}

                  {msg.role === 'assistant' ? (
                    <AiMarkdown text={msg.text} knownSymbols={knownSymbolSet} onNavigateStock={onClose} />
                  ) : (
                    <p className="m-0 whitespace-pre-wrap">{msg.text}</p>
                  )}

                  {msg.citations && msg.citations.length > 0 ? (
                    <div className="mt-2.5 space-y-1 border-t border-[var(--border-subtle)] pt-2">
                      <div className="text-[10.5px] font-semibold text-[var(--text-muted)]">참고 출처</div>
                      <div className="flex flex-wrap gap-1.5">
                        {msg.citations.slice(0, 5).map((c) => (
                          <a
                            key={c.url}
                            href={c.url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex max-w-full items-center gap-1 rounded-[var(--radius-tag)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2 py-0.5 text-[11px] text-[var(--accent)] no-underline hover:underline"
                          >
                            <span className="truncate">{c.title}</span>
                            <ExternalLink className="h-2.5 w-2.5 shrink-0" />
                          </a>
                        ))}
                      </div>
                    </div>
                  ) : null}

                  {/* Assistant Action Bar: Copy, Regenerate, Upgrade to Web Search */}
                  {msg.role === 'assistant' ? (
                    <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-[var(--border-subtle)]/70 pt-2 text-[11px]">
                      <button
                        type="button"
                        onClick={() => void handleCopyMessage(msg)}
                        className="inline-flex cursor-pointer items-center gap-1 rounded border border-transparent bg-transparent px-1.5 py-0.5 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                      >
                        {copiedId === msg.id ? <Check className="h-3 w-3 text-[var(--status-good)]" /> : <Copy className="h-3 w-3" />}
                        {copiedId === msg.id ? '복사됨' : '복사'}
                      </button>
                      {msg.promptText && !sending ? (
                        <button
                          type="button"
                          onClick={() => void handleSend(msg.promptText!)}
                          className="inline-flex cursor-pointer items-center gap-1 rounded border border-transparent bg-transparent px-1.5 py-0.5 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                        >
                          <RefreshCw className="h-3 w-3" />
                          다시 생성
                        </button>
                      ) : null}
                      {msg.promptText && webSearchEligible && !msg.usedWebSearch && !sending ? (
                        <button
                          type="button"
                          onClick={() => void handleSend(msg.promptText!, { forceWebSearch: true })}
                          className="inline-flex cursor-pointer items-center gap-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/70 px-2 py-0.5 font-medium text-[var(--accent)] hover:border-[var(--accent)]"
                        >
                          <Globe className="h-3 w-3" />
                          웹검색으로 보강
                        </button>
                      ) : null}
                    </div>
                  ) : null}

                  {msg.fallbackPrompt ? (
                    <div className="mt-2 pt-1">
                      <button
                        type="button"
                        onClick={() => appendOfflineSummary(msg.fallbackPrompt!, msg.fallbackSection)}
                        className="cursor-pointer rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11.5px] font-semibold text-[var(--accent)] hover:bg-[var(--bg-subtle)]"
                      >
                        원장 기반 검증 요약 보기
                      </button>
                    </div>
                  ) : null}
                </div>
              ))}

              {/* Smart Context-Aware Follow-Up Chips */}
              {followUpChips.length > 0 ? (
                <div className="space-y-1.5 pt-1">
                  <div className="text-[11px] font-semibold text-[var(--text-muted)]">이어서 물어보기</div>
                  <div className="flex flex-wrap gap-1.5">
                    {followUpChips.map((chip) => (
                      <button
                        key={chip}
                        type="button"
                        onClick={() => void handleSend(chip)}
                        className="cursor-pointer rounded-[var(--radius-pill)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/70 px-2.5 py-1 text-left text-[11.5px] font-medium text-[var(--text-primary)] hover:border-[var(--accent)] hover:text-[var(--accent)]"
                      >
                        {chip}
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}
            </>
          )}

          {sending ? (
            <div className="mr-4 flex items-center justify-between gap-2 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/70 px-3.5 py-2.5 text-[12px] text-[var(--text-secondary)]">
              <span className="tabular">
                {webSearchOptIn ? '최신 웹검색 및 공개 원장 검증 중…' : '화면 데이터·공개 원장 분석 및 검증 중…'}{' '}
                <strong className="font-mono text-[var(--text-primary)]">{elapsedSec.toFixed(1)}s</strong>
              </span>
              <button
                type="button"
                onClick={() => {
                  pending.current?.abort();
                  pending.current = null;
                  setSending(false);
                }}
                className="inline-flex cursor-pointer items-center gap-1 rounded border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 py-0.5 text-[11px] font-semibold text-[var(--text-primary)] hover:text-[var(--status-bad)]"
              >
                <Square className="h-2.5 w-2.5 fill-current" />
                중단
              </button>
            </div>
          ) : null}
          <div ref={messagesEndRef} />
        </div>

        {/* Input */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleSend(question);
          }}
          className="border-t border-[var(--border-subtle)] p-3"
        >
          {webSearchEligible ? (
            <div className="mb-2 flex items-center justify-between gap-2 text-[11.5px]">
              <button
                type="button"
                aria-pressed={webSearchOptIn}
                onClick={() => setWebSearchOptIn((v) => !v)}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-[var(--radius-pill)] border px-2.5 py-0.5 font-medium transition-colors ${
                  webSearchOptIn
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Globe className="h-3 w-3" aria-hidden="true" />
                웹검색 포함 (최대 2회) {webSearchOptIn ? '켜짐' : '꺼짐'}
              </button>
              {budgetMeta?.clientRemaining !== null && budgetMeta?.clientRemaining !== undefined ? (
                <span className="tabular text-[11px] text-[var(--text-muted)]">
                  오늘 잔여 {budgetMeta.clientRemaining}회
                </span>
              ) : null}
            </div>
          ) : null}
          <div className="flex items-end gap-2">
            <textarea
              value={question}
              maxLength={1600}
              aria-label="분석 질문"
              onChange={(e) => setQuestion(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && e.keyCode !== 229) {
                  e.preventDefault();
                  void handleSend(question);
                }
              }}
              rows={2}
              placeholder="질문 입력 (예: 최근 7일 화두 요약, NVDA 실적·반증 조건, 시장 온도 해석)"
              className="flex-1 resize-none rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
            />
            <button
              type="submit"
              disabled={!brief || sending || !question.trim()}
              aria-label="질문 전송"
              className="inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-[var(--radius-control)] border-0 bg-[var(--accent)] text-[var(--accent-ink)] disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Send className="h-4 w-4" />
            </button>
          </div>
          <p className="mt-1.5 mb-0 text-[11px] text-[var(--text-muted)]">
            {transport
              ? '현재 화면의 검증 원장만 전송하며 매매 지시·근거 없는 확률을 자동 차단합니다.'
              : '질문은 기기 안에서만 처리하며 저장된 원장·7일 뉴스·종목 보고서를 요약합니다.'}
          </p>
        </form>
      </div>
    </div>
  );
}
