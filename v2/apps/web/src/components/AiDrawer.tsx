import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import {
  Briefcase,
  Database,
  Globe,
  Lock,
  Maximize2,
  Minimize2,
  RotateCcw,
  Send,
  Sparkles,
  Square,
  X,
} from 'lucide-react';
import type {
  AiRequestContext,
  LibrarySnapshot,
  DailyBrief,
  NewsArchiveSnapshot,
  ObservationFact,
  ScreenerStockRow,
  SnapshotManifest,
  ThemesSnapshot,
} from '@aio/contracts';
import { aiScreen } from '@/data/ai-screen';
import { mentionedListings } from '@/lib/stock-names';
import { loadStockDossier } from '@/data/snapshot-client';
import { useStockDossier } from '@/data/hooks';
import { buildRichWorkspaceContext, buildSmartFollowUpChips } from '@/data/ai-context-bridge';
import {
  askSharedAi,
  SharedAiFailure,
  type AiBudgetMeta,
  type AiHistoryTurn,
  type SharedAiHealth,
  type SharedTransport,
} from '@/data/shared-ai';
import { useVaultStore } from '@/store/vault';
import { StatusBadge } from './StatusBadge';
import {
  buildVerifiedOfflineReply,
} from './ai/offline-reply';
import { AiMessageBubble, type ChatMessage } from './ai/AiMessageBubble';

export interface AiOpenRequest {
  readonly section?: string;
  readonly prompt?: string;
  readonly extraFacts?: readonly ObservationFact[];
  readonly extraContext?: string;
  readonly nonce: number;
}

interface AiDrawerProps {
  readonly preparing: boolean;
  readonly onConsumed: () => void;
  readonly library?: LibrarySnapshot | null;
  readonly snapshotId?: string | null;
  readonly manifest?: SnapshotManifest | null;
  readonly stocks: readonly ScreenerStockRow[];
  readonly creditBlocked: boolean;
  readonly setCreditBlocked: (blocked: boolean) => void;
  readonly transport?: SharedTransport;
  readonly health?: SharedAiHealth | null;
  readonly open: boolean;
  readonly onClose: () => void;
  readonly brief: DailyBrief | null;
  readonly newsArchive?: NewsArchiveSnapshot | null;
  readonly themes?: ThemesSnapshot | null;
  readonly request?: AiOpenRequest | null;
}

const SESSION_STORAGE_KEY = 'aio-v2-ai-scoped';

function loadPersistedMessages(scope: string): ChatMessage[] {
  try {
    const raw = sessionStorage.getItem(SESSION_STORAGE_KEY + scope);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ChatMessage[]).slice(-20) : [];
  } catch {
    return [];
  }
}

export function AiDrawer({
  preparing, onConsumed, library,
  snapshotId = null,
  manifest = null,
  stocks,
  creditBlocked,
  setCreditBlocked,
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
  const [budgetMeta, setBudgetMeta] = useState<AiBudgetMeta | null>(null);
  const [webSearchOptIn, setWebSearchOptIn] = useState(false);
  const [includePortfolioStructure, setIncludePortfolioStructure] = useState(false);
  const routeContext = useMemo<{ workspace: AiRequestContext['workspace']; symbol: string | null }>(() => {
    const p = location.pathname;
    if (p.startsWith('/market')) return { workspace: 'market', symbol: null };
    if (p.startsWith('/screener')) return { workspace: 'screener', symbol: null };
    if (p === '/stock') return { workspace: 'stock', symbol: null };
    if (p.startsWith('/stock/')) {
      const candidate = (p.split('/')[2] ?? '').toUpperCase();
      return { workspace: 'stock', symbol: stocks.find((row) => row.symbol.toUpperCase() === candidate)?.symbol ?? null };
    }
    if (p.startsWith('/portfolio')) return { workspace: 'portfolio', symbol: null };
    if (p.startsWith('/library')) return { workspace: 'library', symbol: null };
    return { workspace: 'today', symbol: null };
  }, [location.pathname, stocks]);

  const screen = useMemo(() => aiScreen(routeContext.workspace, location.search, stocks, library),
    [routeContext.workspace, location.search, stocks, library]);
  const scope = JSON.stringify([snapshotId, location.pathname, screen.description]);
  const [loadedScope, setLoadedScope] = useState(scope);
  const [messages, setMessages] = useState<ChatMessage[]>(() => loadPersistedMessages(scope));
  // Registry data can arrive after the drawer opens. Restore only this validated screen's history.
  if (loadedScope !== scope) {
    setLoadedScope(scope);
    setMessages(loadPersistedMessages(scope));
  }
  const handledNonce = useRef(0);

  useEffect(() => {
    try {
      sessionStorage.removeItem('aio-v2-ai-chat-history');
      const key = SESSION_STORAGE_KEY + scope;
      const visible = messages.filter(m => !m.ephemeral).slice(-20);
      if (visible.length) sessionStorage.setItem(key, JSON.stringify(visible));
      else sessionStorage.removeItem(key);
      const old = Object.keys(sessionStorage).filter(k => k.startsWith(SESSION_STORAGE_KEY) && k !== key);
      for (const stale of old.slice(0, Math.max(0, old.length - 9))) sessionStorage.removeItem(stale);
    } catch {
      // ignore sessionStorage quota failures
    }
  }, [messages, scope]);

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

  const knownSymbolSet = useMemo(() => {
    const s = new Set<string>();
    for (const r of stocks) s.add(r.symbol.toUpperCase());
    return s;
  }, [stocks]);

  const activeStock = useMemo(
    () => (routeContext.symbol ? stocks.find((s) => s.symbol === routeContext.symbol) ?? null : null),
    [routeContext.symbol, stocks],
  );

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

  const loading = preparing || (activeDossierPublished && activeDossierResource.status === 'loading');
  const connectedSourceBadges = useMemo(() => {
    if (!brief || loading) return [];
    return buildRichWorkspaceContext({
      prompt: '', workspace: routeContext.workspace, brief, newsArchive, themes, stocks,
      activeStock, activeDossier, includePortfolioStructure, trades,
    }).connectedSources;
  }, [brief, loading, routeContext.workspace, newsArchive, themes, stocks, activeStock, activeDossier, includePortfolioStructure, trades]);

  const focusQuestion = screen.label === '재무·공시' && !activeDossier?.financials.trailing
    ? activeDossier?.financials.monthlySales
      ? '최근 월매출의 전년·전월 변화가 다른 이유를 공시에서 어디까지 확인할 수 있어?'
      : '최근 공시의 수익성 근거와 추가 확인이 필요한 부분을 구분해 줘'
    : screen.question;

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
        '시장 국면이 바뀔 때 포트폴리오 집중도에 어떤 위험이 생길까?',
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
          ephemeral: includePortfolioStructure,
          sourceTag: offline.datedInText ? offline.verifiedLabel : `${offline.verifiedLabel} · ${brief.session} 기준`,
          liveTurn: false,
        },
      ]);
    }
  };

  const handleSend = async (
    rawText: string,
    opts?: {
      readonly sectionHint?: string;
      readonly forceWebSearch?: boolean;
      readonly extraFacts?: readonly ObservationFact[];
      readonly extraContext?: string;
    },
  ) => {
    const prompt = rawText.trim();
    if (!prompt || sending || pending.current) return;
    if (!brief) { setQuestion(prompt); return; }
    if (loading) { setQuestion(prompt); return; }
    const ephemeral = includePortfolioStructure || Boolean(opts?.extraContext || opts?.extraFacts?.length);
    setQuestion('');
    const userMsg: ChatMessage = {
      id: `u-${Date.now()}-${Math.random()}`,
      role: 'user',
      text: prompt,
      ephemeral,
      liveTurn: Boolean(transport && !creditBlocked && !ephemeral),
    };

    const recentHistory: AiHistoryTurn[] = [];
    // A closed drawer, offline fallback or failed request can leave an unmatched question.
    // Only replay complete, adjacent public exchanges, including when restoring an older session.
    for (let i = 1; i < messages.length; i++) {
      const q = messages[i - 1]!;
      const answer = messages[i]!;
      if (q.role === 'user' && answer.role === 'assistant' && q.liveTurn && answer.liveTurn &&
          !q.ephemeral && !answer.ephemeral && !answer.truncated) {
        recentHistory.push({ role: 'user', content: q.text }, { role: 'assistant', content: answer.text });
      }
    }

    setMessages((prev) => [...prev, userMsg]);

    if (!transport || creditBlocked) {
      appendOfflineSummary(prompt, opts?.sectionHint);
      return;
    }

    const controller = new AbortController();
    pending.current = controller;
    setSending(true);
    try {
      const mentions = mentionedListings(prompt, stocks);
      const mentioned = opts?.extraFacts?.length ? activeStock :
        (mentions.find(s => s.symbol === routeContext.symbol) ?? mentions[0] ?? activeStock);
      const symbol = mentioned?.symbol ?? null;
      let dossier = activeDossier?.symbol === symbol ? activeDossier : null;
      if (!dossier && symbol && snapshotId && manifest?.files['stocks/' + symbol + '.json']?.path ===
        'snapshots/' + snapshotId + '/stocks/' + symbol + '.json') {
        dossier = await loadStockDossier(snapshotId, symbol, controller.signal).catch(() => null);
      }
      if (controller.signal.aborted) return;
      const richContext = buildRichWorkspaceContext({
        prompt,
        workspace: routeContext.workspace,
        brief,
        newsArchive,
        themes,
        stocks,
        screen: [screen.description, opts?.sectionHint].filter(Boolean).join(' · '),
        comparisons: mentions,
        activeStock: mentioned,
        activeDossier: dossier,
        extraFacts: opts?.extraFacts,
        extraContext: opts?.extraContext,
        includePortfolioStructure,
        trades,
      });

      const canSearch =
        (opts?.forceWebSearch || webSearchOptIn) &&
        health?.webSearchAvailable !== false &&
        !budgetMeta?.webSearchRemoved;
      const usePromptCaching = health?.promptCaching === true;

      const reply = await askSharedAi(
        transport,
        prompt,
        { ...routeContext, symbol, sessionDate: brief.session },
        richContext.facts,
        AbortSignal.any([controller.signal, AbortSignal.timeout(canSearch ? 125_000 : 65_000)]),
        {
          history: ephemeral || (symbol && routeContext.symbol && symbol !== routeContext.symbol) ? [] : recentHistory.slice(-6),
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
          promptText: ephemeral ? undefined : prompt,
          ephemeral,
          sourceTag: `${symbol ?? screen.label} · ${mentioned?.asOf ?? brief.session} ${reply.usedWebSearch ? '웹 인용 포함' : '원장 대조'}${reply.cacheReadTokens ? ' · 캐시 절감' : ''}`,
          citations: reply.citations,
          usedWebSearch: reply.usedWebSearch,
          cacheReadTokens: reply.cacheReadTokens,
          truncated: reply.truncated,
          liveTurn: !ephemeral,
        },
      ]);
    } catch (err) {
      if (controller.signal.aborted) return;
      if (err instanceof SharedAiFailure && err.kind === 'credit') {
        setCreditBlocked(true);
        setWebSearchOptIn(false);
      }
      const errMsg = err instanceof SharedAiFailure ? err.message : '답변을 확인할 수 없습니다.';
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: 'system',
          text: errMsg,
          ephemeral,
          fallbackPrompt: prompt,
          fallbackSection: opts?.sectionHint,
        },
      ]);
    } finally {
      if (pending.current === controller) pending.current = null;
      if (!controller.signal.aborted) setSending(false);
    }
  };

  useEffect(() => {
    if (open && brief && !loading && !sending && request?.prompt && request.nonce !== handledNonce.current) {
      handledNonce.current = request.nonce;
      onConsumed();
      void handleSend(request.prompt, {
        sectionHint: request.section,
        extraFacts: request.extraFacts,
        extraContext: request.extraContext,
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, request, brief, loading, sending]);

  if (!open) return null;

  const effectiveBudgetState = budgetMeta?.state ?? health?.budgetState ?? null;
  const budgetTone = creditBlocked ? 'warn' :
    !transport
      ? 'muted'
      : effectiveBudgetState === 'exhausted'
        ? 'bad'
        : effectiveBudgetState === 'low'
          ? 'warn'
          : health?.reachable === false
            ? 'warn'
            : 'good';

  const statusPillLabel = creditBlocked ? '원장 요약' : !transport
    ? '스냅샷 검증 모드'
    : health?.reachable === false || health?.configured === false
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

  const webSearchEligible = Boolean(transport && !creditBlocked && health?.webSearchAvailable !== false && !budgetMeta?.webSearchRemoved);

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

        {/* On short displays, context and conversation share the space between the fixed controls. */}
        <div className="contents [@media(max-height:480px)]:block [@media(max-height:480px)]:min-h-0 [@media(max-height:480px)]:flex-1 [@media(max-height:480px)]:overflow-y-auto">
        {/* Connected Live Context & Privacy Bar */}
        <div className="space-y-1.5 border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)]/80 px-4 py-2 text-[11px] text-[var(--text-secondary)]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1">
              <Lock className="h-3 w-3 shrink-0" aria-hidden="true" />
              {includePortfolioStructure
                ? '보유 종목·비중 요약 공유 중 · 금액과 거래 기록 제외'
                : '보유·거래 기록은 공유하지 않아요. 직접 입력한 질문은 AI로 전송됩니다.'}
            </span>
            <span className="tabular font-semibold text-[var(--text-primary)]">
              {screen.label}
              {routeContext.symbol ? ` · ${routeContext.symbol}` : ''}
              {activeStock?.asOf || brief?.session ? ` · ${activeStock?.asOf ?? brief?.session}` : ''}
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
          {creditBlocked ? (
            <div role="status" className="rounded-[var(--radius-control)] bg-[var(--bg-subtle)] px-3 py-2 text-xs leading-relaxed">
              AI 응답이 중단되어 다음 질문부터 저장된 자료로 요약합니다.
              <button type="button" className="ml-1 cursor-pointer border-0 bg-transparent text-[var(--accent)] underline" onClick={() => setCreditBlocked(false)}>
                다음 질문에서 AI 다시 시도
              </button>
            </div>
          ) : !transport ? (
            <div className="rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/70 p-3 text-[12px] text-[var(--text-secondary)]">
              <p className="m-0 font-semibold text-[var(--text-primary)]">원장 통합 검증 모드 (로컬/미리보기)</p>
              <p className="mt-1 mb-0 leading-relaxed">
                저장된 브리핑과 종목 자료에서 근거를 찾아 요약합니다.
              </p>
            </div>
          ) : effectiveBudgetState === 'exhausted' || effectiveBudgetState === 'low' ? (
            <div className="rounded-[var(--radius-control)] border border-[var(--status-warn-border)] bg-[var(--status-warn-bg)] px-3 py-2 text-[11.5px] text-[var(--status-warn)]">
              <strong>
                {effectiveBudgetState === 'exhausted' ? '월 목표 $20 · 예산 잔여액 확인 필요' : '월 목표 예산($20) 80% 도달 안내'}
              </strong>
              {budgetSpendDetail ? ` (${budgetSpendDetail})` : ''} · 자동화와 채팅이 공유하는 목표입니다. 질문은 계속할 수 있습니다.
            </div>
          ) : null}

          {!brief && <p role="status" className="text-[13px]">브리핑 자료가 연결되면 질문을 보낼 수 있습니다.</p>}
          {messages.length === 0 ? (
            <div className="space-y-2">
              <p className="m-0 text-[12px] font-semibold text-[var(--text-secondary)]">
                {loading ? '화면 자료를 연결하고 있어요' : screen.label + '에서 이어서 살펴보기'}
              </p>
              {[focusQuestion, ...promptChips.slice(0, 2)].map((chip) => (
                <button
                  key={chip}
                  type="button"
                  disabled={loading || !brief}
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
                <AiMessageBubble
                  key={msg.id}
                  msg={msg}
                  knownSymbols={knownSymbolSet}
                  sending={sending}
                  webSearchEligible={webSearchEligible}
                  onNavigateStock={onClose}
                  onRegenerate={(p) => void handleSend(p)}
                  onWebSearch={(p) => void handleSend(p, { forceWebSearch: true })}
                  onOfflineFallback={appendOfflineSummary}
                />
              ))}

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

        </div>

        {/* Input */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleSend(question);
          }}
          className="shrink-0 border-t border-[var(--border-subtle)] p-3 [@media(max-height:480px)]:py-1"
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
              className="min-w-0 flex-1 resize-none [@media(max-height:480px)]:h-10 rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
            />
            <button
              type="submit"
              disabled={!brief || loading || sending || !question.trim()}
              aria-label="질문 전송"
              className="inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-[var(--radius-control)] border-0 bg-[var(--accent)] text-[var(--accent-ink)] disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Send className="h-4 w-4" />
            </button>
          </div>
          <p className="mt-1.5 mb-0 text-[11px] text-[var(--text-muted)]">
            {transport && !creditBlocked
              ? '이 화면의 공개 자료와 최근 대화를 함께 보냅니다. 질문에 개인정보를 적지 마세요.'
              : '질문은 기기 안에서만 처리하며 저장된 원장·7일 뉴스·종목 보고서를 요약합니다.'}
          </p>
        </form>
      </div>
    </div>
  );
}
