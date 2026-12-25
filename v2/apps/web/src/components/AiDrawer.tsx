import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { ExternalLink, Globe, Lock, RotateCcw, Send, Sparkles, X } from 'lucide-react';
import type { AiRequestContext, DailyBrief, ScreenerStockRow } from '@aio/contracts';
import {
  askSharedAi,
  buildCalendarContextDates,
  buildStockContextFacts,
  SharedAiFailure,
  type AiBudgetMeta,
  type AiCitation,
  type AiHistoryTurn,
  type SharedAiHealth,
  type SharedTransport,
} from '../data/shared-ai';
import { CAUTION_FLAG_KO, formatPrice, sectorLabelKo } from '@/lib/format';
import { StatusBadge } from './StatusBadge';

interface ChatMessage {
  readonly id: string;
  readonly role: 'user' | 'assistant' | 'system';
  readonly text: string;
  readonly sourceTag?: string;
  readonly citations?: readonly AiCitation[];
  readonly usedWebSearch?: boolean;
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
  readonly stocks: readonly ScreenerStockRow[];
  readonly transport?: SharedTransport;
  readonly health?: SharedAiHealth | null;
  readonly open: boolean;
  readonly onClose: () => void;
  readonly brief: DailyBrief | null;
  readonly request?: AiOpenRequest | null;
}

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
  // 1. Exact ticker token match in prompt (word boundary)
  for (const s of stocks) {
    const sym = s.symbol.toUpperCase();
    if (sym.length >= 2 && new RegExp(`(?:^|[^A-Z0-9.])${sym.replace('.', '\\.')}(?:$|[^A-Z0-9.])`).test(upper)) {
      return s;
    }
  }
  // 2. Korean or full company name match in prompt (>= 2 chars)
  const lower = prompt.toLowerCase();
  for (const s of stocks) {
    const name = s.name.trim();
    if (name.length >= 2 && name !== s.symbol && lower.includes(name.toLowerCase())) {
      return s;
    }
  }
  // 3. Fallback to active stock workspace
  if (activeSymbol) {
    return stocks.find((s) => s.symbol.toUpperCase() === activeSymbol.toUpperCase()) ?? null;
  }
  return null;
}

function formatStockSnapshotReply(stock: ScreenerStockRow): { text: string; verifiedLabel: string } {
  const fmtPct = (v: number | null) => (v !== null ? `${v > 0 ? '+' : ''}${v.toFixed(1)}%` : '—');
  const title = stock.name && stock.name !== stock.symbol ? `${stock.symbol} ${stock.name}` : stock.symbol;
  const sector = stock.sector ? ` · ${sectorLabelKo(stock.sector)}` : '';
  const lines = [
    `[${title}${sector} · ${stock.asOf} 종가 기준]`,
    `• 종가: ${formatPrice(stock.price, stock.market)} (1D ${fmtPct(stock.ret1d)} · 1주 ${fmtPct(stock.ret1w)} · 1개월 ${fmtPct(stock.ret1m)} · 3개월 ${fmtPct(stock.ret3m)})`,
    `• 추세 위치: 50일선 ${fmtPct(stock.vs50)} · 200일선 ${fmtPct(stock.vs200)} · RSI(14) ${stock.rsi !== null ? Math.round(stock.rsi) : '—'}`,
    `• 펀더멘털·팩터: 후행 P/E ${stock.pe !== null ? `${stock.pe.toFixed(1)}x` : '—'} · 영업이익률 ${stock.opMargin !== null ? `${stock.opMargin.toFixed(1)}%` : '—'} · 팩터 백분위 ${stock.rankPercentile !== null ? `${Math.round(stock.rankPercentile)}점` : '자료부족'}`,
  ];
  if (stock.cautionFlags.length > 0) {
    const flagsKo = stock.cautionFlags.map((f) => CAUTION_FLAG_KO[f] ?? f).join(', ');
    lines.push(`• 주의 표시: ${flagsKo}`);
  }
  lines.push('\n종목 상세 화면에서 캔들 차트, 사업 밸류체인, 실적 서프라이즈 및 투자 논지를 이어서 확인할 수 있습니다.');
  return {
    text: lines.join('\n'),
    verifiedLabel: '스크리너 검증 스냅샷 요약',
  };
}

function buildContextSummaryText(
  brief: DailyBrief,
  workspace: AiRequestContext['workspace'],
  activeStock: ScreenerStockRow | null,
): string {
  const parts: string[] = [];
  parts.push(`시장 국면: ${brief.marketRegime.verdict} (양호 ${brief.marketRegime.counts.favorable} · 중립 ${brief.marketRegime.counts.neutral} · 부담 ${brief.marketRegime.counts.burden})`);
  if (brief.rallyTracking) {
    parts.push(`반등 추적: ${brief.rallyTracking.phaseLabel} — ${brief.rallyTracking.summary}`);
  }
  const topEvents = (brief.calendarAhead ?? [])
    .filter((e) => e.importance === 'high' || e.kind === 'macro' || e.kind === 'holiday' || e.kind === 'central_bank')
    .slice(0, 6);
  if (topEvents.length > 0) {
    parts.push(
      '향후 핵심 일정: ' +
        topEvents
          .map((e) => `${e.date} ${e.title}${e.timeKst ? `(${e.timeKst})` : ''}`)
          .join(' / '),
    );
  }
  if (workspace === 'stock' && activeStock) {
    parts.push(
      `현재 보고 있는 종목: ${activeStock.symbol} (${activeStock.name}, ${activeStock.market}, 기준일 ${activeStock.asOf})`,
    );
  }
  return parts.join('\n');
}

function buildVerifiedOfflineReply(
  prompt: string,
  brief: DailyBrief | null,
  stocks: readonly ScreenerStockRow[],
  activeSymbol: string | null,
  sectionHint: string | undefined,
  workspace: AiRequestContext['workspace'],
): { text: string; verifiedLabel: string } | null {
  if (!brief) return null;
  const q = prompt.toLowerCase();

  // 1. Explicit schedule / calendar / holiday queries
  if (/일정|캘린더|휴장|반일장|조기\s*마감|크리스마스|성탄절|이번\s*주|다음\s*주/.test(q) && (brief.calendarAhead?.length ?? 0) > 0) {
    const keyEvents = brief.calendarAhead
      .filter((e) => e.importance === 'high' || e.kind === 'macro' || e.kind === 'holiday' || e.kind === 'central_bank')
      .slice(0, 8);
    const list = (keyEvents.length > 0 ? keyEvents : brief.calendarAhead.slice(0, 6))
      .map((e) => `• ${e.date} [${e.market}] ${e.title}${e.timeKst ? ` · ${e.timeKst}` : ''}${e.detail ? ` — ${e.detail}` : ''}`)
      .join('\n');
    const macroReading =
      /pce|물가/.test(q) && brief.screenReadings?.macro?.status === 'verified'
        ? `\n\n[매크로 검증 해설]\n${brief.screenReadings.macro.text}`
        : '';
    return {
      text: `[다가오는 핵심 시장 일정 · KST 기준]\n${list}${macroReading}`,
      verifiedLabel: '스냅샷 캘린더 원장 요약',
    };
  }

  // 2. Explicit stock mention or active stock workspace
  const mentionedStock = findMentionedStock(prompt, stocks, workspace === 'stock' ? activeSymbol : null);
  if (mentionedStock && (workspace === 'stock' || /주가|추세|이평|종가|재무|반증|요약|분석|어때|어떻/.test(q))) {
    return formatStockSnapshotReply(mentionedStock);
  }

  // 3. Section-specific verified summaries
  if (sectionHint === 'checkpoints' && (brief.checkpoints || brief.rallyTracking)) {
    const rt = brief.rallyTracking;
    const cps = (brief.checkpoints ?? [])
      .map((c) => `• [${c.status === 'pass' ? '통과' : c.status === 'alert' ? '주의' : '경계'}] ${c.label}: ${c.currentValue} (기준 ${c.threshold})`)
      .join('\n');
    const div = brief.crossAssetDivergence
      ? `\n\n[교차자산 판독]\n${brief.crossAssetDivergence.headline}\n${brief.crossAssetDivergence.summary}`
      : '';
    return {
      text: `[핵심 분기 체크포인트 · ${rt?.phaseLabel ?? '진행 중'}]\n${rt?.summary ?? ''}\n\n${cps}${div}`,
      verifiedLabel: '스냅샷 검증 해석 기반',
    };
  }
  if (sectionHint === 'outlooks2027') {
    return {
      text: `[2027년 18개 기관 전망 요약]\n• 공통 합의: ① AI 구축→도입/수익화 선별, ② S&P 500 집중도 완화·비미국/균형 분산, ③ 5%대 장기금리 뉴노멀, ④ 전력·인프라·사모신용(ABF) 비중 확대.\n• 주요 의견 분기: 연준 추가 인상(KKR/State Street) vs Q1 정점(Amundi), 미국 대형주 유지(BlackRock/AB) vs 비미국 확산(Invesco/Capital Group), AI 투자 지속 vs FCF·부채 부담(Apollo/Schroders).\n\n리서치 › 2027 기관 전망 탭에서 18개 리포트 원문과 수치를 확인할 수 있습니다.`,
      verifiedLabel: '리서치 원문 큐레이션 기반',
    };
  }
  if (sectionHint === 'ai-chain') {
    const themesNote = brief.screenReadings?.themes?.status === 'verified' ? `\n\n${brief.screenReadings.themes.text}` : '';
    return {
      text: `[AI 공급망 · 생태계 핵심 관점]\n시장·테마 › AI 공급망 대시보드에서 대만 16개사 월간 매출(실물 주문), 빅테크 5사 CapEx/OCF(자금 체력), 16개 층 가격·이익전망·PER 괴리를 함께 점검하고, 리서치 › AI 생태계 지도에서 7층 공급 관계·전력 병목·43건 자본순환 약정을 확인할 수 있습니다.${themesNote}`,
      verifiedLabel: '스냅샷 검증 해석 기반',
    };
  }
  if (sectionHint === 'sentiment' && brief.psychologyPulse) {
    const pp = brief.psychologyPulse;
    const nar = pp.narrativeBalance;
    const topTopics = pp.investorFocus.slice(0, 3).map((t) => `${t.topic}(${t.mentionCount}건)`).join(', ');
    const readingText = brief.screenReadings?.sentiment?.status === 'verified' ? `\n\n${brief.screenReadings.sentiment.text}` : '';
    return {
      text: `[시장 심리 · 내러티브 요약]\n• 공포·탐욕: ${pp.fearGreed ? `${pp.fearGreed.score.toFixed(0)} (${pp.fearGreed.rating})` : '—'}\n• 변동성 기간구조: ${pp.volStructure.termLabel} (VIX9D ${pp.volStructure.vix9d ?? '—'} / VIX ${pp.volStructure.vix ?? '—'} / VIX3M ${pp.volStructure.vix3m ?? '—'})\n• 뉴스 내러티브(${nar.corpusCount}건): ${nar.stanceLabel} (긍정 ${nar.positivePct}% · 경계 ${nar.negativePct}%)\n• 핵심 관심 쟁점: ${topTopics}${readingText}`,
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
          `• ${c.label}: ${c.value.toFixed(c.decimals)} (1년 범위 ${c.range1yPct?.toFixed(0)}%, 20D ${c.chg20dPct !== null ? `${c.chg20dPct > 0 ? '+' : ''}${c.chg20dPct.toFixed(2)}%` : '—'})`,
      )
      .join('\n');
    const cb = brief.globalFxBoard.centralBankHeadlines.slice(0, 2).map((h) => `• [${h.bank}] ${h.headline}`).join('\n');
    return {
      text: `[글로벌 환율 · 중앙은행 요약]\n${brief.globalFxBoard.summary}\n\n${fxLines}${cb ? `\n\n[관련 핵심 소식]\n${cb}` : ''}`,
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
      text: `[${labelMap[matchKey] ?? matchKey} 검증 해설]\n\n${readings[matchKey]!.text}`,
      verifiedLabel: '스냅샷 검증 해석 기반',
    };
  }

  if (brief.marketCommentary?.status === 'verified' && brief.marketCommentary.paragraphs.length > 0) {
    const header = brief.marketCommentary.diagnosis ? `[시황 종합 · ${brief.marketCommentary.diagnosis}]` : '[시황 종합 해설]';
    const scenarioLine = brief.scenarios?.headline ? `\n\n[시나리오 점검]\n${brief.scenarios.headline}` : '';
    return {
      text: `${header}\n\n${brief.marketCommentary.paragraphs.join('\n\n')}${scenarioLine}`,
      verifiedLabel: '스냅샷 검증 해석 기반',
    };
  }

  const { verdict, counts, axes } = brief.marketRegime;
  const lines = axes.map((a) => `• ${a.axis}: ${a.label} (${a.value ?? '—'})`).join('\n');
  return {
    text: `[현재 시장 판정: ${verdict}]\n양호 ${counts.favorable} · 중립 ${counts.neutral} · 부담 ${counts.burden} · 미확인 ${counts.unknown}\n\n${lines}`,
    verifiedLabel: '원장 사실 요약',
  };
}

export function AiDrawer({ stocks, transport, health, open, onClose, brief, request }: AiDrawerProps) {
  const location = useLocation();
  const pending = useRef<AbortController | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => () => pending.current?.abort(), []);
  const [question, setQuestion] = useState('');
  const [sending, setSending] = useState(false);
  const [budgetMeta, setBudgetMeta] = useState<AiBudgetMeta | null>(null);
  const [webSearchOptIn, setWebSearchOptIn] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [handledNonce, setHandledNonce] = useState<number>(0);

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

  const activeStock = useMemo(
    () => (routeContext.symbol ? stocks.find((s) => s.symbol === routeContext.symbol) ?? null : null),
    [routeContext.symbol, stocks],
  );

  const promptChips = useMemo<string[]>(() => {
    if (routeContext.workspace === 'stock' && routeContext.symbol) {
      return [
        `${routeContext.symbol}의 최근 주가·이평선 위치와 펀더멘털을 요약해 줘`,
        `${routeContext.symbol}의 핵심 반증 조건 3가지는?`,
        '현재 시장 판정과 연결해서 볼 포인트',
      ];
    }
    if (routeContext.workspace === 'screener') {
      return [
        '현재 시장 상태에서 어떤 팩터 조합을 조심해야 해?',
        '현재 조건에서 자료부족 종목이 많은 이유를 해석해 줘',
        '50일선 위 고수익 종목과 저평가 종목을 볼 때 주의점',
      ];
    }
    if (routeContext.workspace === 'market') {
      return [
        '현재 6축 판정에서 중립·부담 축의 전환 조건 정리',
        'S&P 500·나스닥·러셀 시장 폭(SMA 20/50/200) 해석',
        '매크로 물가·금리·기대치와 다음 발표 포인트',
        '강한 테마·섹터와 한국 시장 연동 해석',
      ];
    }
    if (routeContext.workspace === 'portfolio') {
      return [
        '집중도 점검 기준(10/15/25%)을 어떻게 해석할까?',
        'FIFO 실현손익과 평가손익을 같이 보는 법',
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
      '이번 주 핵심 일정(PCE·반일장·휴장)과 시장 영향 정리',
      '지금 시장 폭과 지수 차트 상황을 함께 해석해 줘',
      '다음 PCE 발표 시나리오별 확인 포인트',
    ];
  }, [routeContext.symbol, routeContext.workspace]);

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
    const offline = buildVerifiedOfflineReply(prompt, brief, stocks, routeContext.symbol, sectionHint, routeContext.workspace);
    if (offline) {
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}-${Math.random()}`,
          role: 'assistant',
          text: offline.text,
          sourceTag: `${offline.verifiedLabel} · ${brief.session} 기준`,
          liveTurn: false,
        },
      ]);
    }
  };

  const handleSend = async (rawText: string, sectionHint?: string) => {
    const prompt = rawText.trim();
    if (!prompt || !brief || sending || pending.current) return;
    setQuestion('');
    const userMsg: ChatMessage = {
      id: `u-${Date.now()}-${Math.random()}`,
      role: 'user',
      text: prompt,
      liveTurn: Boolean(transport),
    };

    // Snapshot recent live conversation turns before adding current user message
    const recentHistory: AiHistoryTurn[] = messages
      .filter((m): m is ChatMessage & { role: 'user' | 'assistant' } =>
        (m.role === 'user' || m.role === 'assistant') && m.liveTurn === true,
      )
      .slice(-6)
      .map((m) => ({ role: m.role, content: m.text }));

    setMessages((prev) => [...prev, userMsg]);

    if (!transport) {
      appendOfflineSummary(prompt, sectionHint);
      return;
    }

    const mentioned = findMentionedStock(prompt, stocks, routeContext.symbol);
    const contextFacts = [...brief.facts, ...buildStockContextFacts(mentioned)];
    const allowedDates = buildCalendarContextDates(brief);
    const allowedSymbols = Array.from(
      new Set([
        ...(routeContext.symbol ? [routeContext.symbol] : []),
        ...(mentioned ? [mentioned.symbol] : []),
        ...brief.indexCards.map((c) => c.symbol.replace(/^\^/, '')),
      ]),
    );
    const contextSummary = buildContextSummaryText(brief, routeContext.workspace, mentioned ?? activeStock);
    const canSearch = webSearchOptIn && health?.webSearchAvailable !== false && !budgetMeta?.webSearchRemoved;

    const controller = new AbortController();
    pending.current = controller;
    setSending(true);
    try {
      const reply = await askSharedAi(
        transport,
        prompt,
        { ...routeContext, sessionDate: brief.session },
        contextFacts,
        AbortSignal.any([controller.signal, AbortSignal.timeout(45_000)]),
        {
          history: recentHistory,
          webSearch: canSearch,
          allowedDates,
          allowedSymbols,
          contextSummary,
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
          sourceTag: `${brief.session} 원장 검증 AI${reply.usedWebSearch ? ' · 웹검색 포함' : ''}`,
          citations: reply.citations,
          usedWebSearch: reply.usedWebSearch,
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
          fallbackSection: sectionHint,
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
      if (transport) setQuestion(request.prompt);
      else void handleSend(request.prompt, request.section);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, request]);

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
      <div className="flex h-full w-full max-w-[460px] flex-col border-l border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-[var(--shadow-popover)]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-3">
          <div className="flex min-w-0 items-center gap-2">
            <Sparkles className="h-4 w-4 shrink-0 text-[var(--accent)]" aria-hidden="true" />
            <h2 className="m-0 whitespace-nowrap text-[15px] font-bold text-[var(--text-primary)]">AI 리서치 도우미</h2>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <StatusBadge tone={budgetTone}>
              <span className="tabular" title={budgetSpendDetail ?? undefined}>
                {statusPillLabel}
              </span>
            </StatusBadge>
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

        {/* Context & Privacy Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-4 py-2 text-[11.5px] text-[var(--text-secondary)]">
          <span className="inline-flex items-center gap-1">
            <Lock className="h-3 w-3 shrink-0" aria-hidden="true" />
            개인 포트폴리오·거래 기록은 절대 전송하지 않습니다.
          </span>
          <span className="tabular font-medium text-[var(--text-primary)]">
            {WORKSPACE_LABEL_KO[routeContext.workspace]}
            {routeContext.symbol ? ` · ${routeContext.symbol}` : ''}
            {brief?.session ? ` · ${brief.session}` : ''}
          </span>
        </div>

        {/* Messages */}
        <div className="aio-scroll flex-1 space-y-3 overflow-y-auto p-4">
          {!transport ? (
            <div className="rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/70 p-3 text-[12px] text-[var(--text-secondary)]">
              <p className="m-0 font-semibold text-[var(--text-primary)]">저장된 원장 검증 해설 모드 (로컬/미리보기)</p>
              <p className="mt-1 mb-0 leading-relaxed">
                불필요한 API 과금을 막기 위해 로컬 미리보기에서는 기기 내 스냅샷 원장으로 답변합니다. 배포 사이트(GitHub Pages)에서는 공용 Claude Worker(월 $20 목표 · 경고만, 차단 없음)에 자동 연결됩니다.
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
              <p className="m-0 text-[12px] font-medium text-[var(--text-secondary)]">현재 화면 추천 질문</p>
              {promptChips.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => void handleSend(chip)}
                  className="block w-full cursor-pointer rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-left text-[13px] text-[var(--text-primary)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-subtle)]"
                >
                  {chip}
                </button>
              ))}
            </div>
          ) : (
            messages.map((msg) => (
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
                <p className="m-0 whitespace-pre-wrap">{msg.text}</p>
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
            ))
          )}
          {sending ? (
            <div className="mr-4 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/60 px-3.5 py-2.5 text-[12.5px] text-[var(--text-secondary)]">
              공개 관측 원장을 바탕으로 답변을 생성·검증하는 중입니다…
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
              placeholder="질문 입력 (예: 이번 주 PCE·휴장 일정, NVDA 추세 요약, 시장 폭 해석)"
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
              ? '공개 관측 원장만 전송하며 매매 지시·근거 없는 확률을 자동 차단합니다.'
              : '질문은 기기 안에서만 처리하며 저장된 원장·스냅샷을 요약합니다.'}
          </p>
        </form>
      </div>
    </div>
  );
}
