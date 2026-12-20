import { useEffect, useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { AlertTriangle, Lock, Send, ShieldCheck, Sparkles, X } from 'lucide-react';
import {
  AiResponseEnvelopeSchema,
  type AiBudgetStatus,
  type AiRequestContext,
  type DailyBrief,
  type IsoDay,
  type ObservationFact,
} from '@aio/contracts';
import { useVaultStore } from '@/store/vault';
import { StatusBadge } from './StatusBadge';

const AI_WORKER_URL = ((import.meta.env.VITE_AI_WORKER_URL as string | undefined) ?? '').replace(/\/+$/, '');

interface ChatMessage {
  readonly id: string;
  readonly role: 'user' | 'assistant' | 'system';
  readonly text: string;
  readonly verified?: boolean;
  readonly verifiedLabel?: string;
  readonly issuesCount?: number;
}

export interface AiOpenRequest {
  readonly section?: string;
  readonly prompt?: string;
  readonly nonce: number;
}

interface AiDrawerProps {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly brief: DailyBrief | null;
  readonly asOf: IsoDay | null;
  readonly request?: AiOpenRequest | null;
}

function buildVerifiedOfflineReply(
  prompt: string,
  brief: DailyBrief | null,
  sectionHint: string | undefined,
  workspace: AiRequestContext['workspace'],
): { text: string; verifiedLabel: string } | null {
  if (!brief) return null;
  const q = prompt.toLowerCase();

  // Pick best verified reading matching section hint or question keywords.
  if (sectionHint === 'checkpoints' && (brief.checkpoints || brief.rallyTracking)) {
    const rt = brief.rallyTracking;
    const cps = (brief.checkpoints ?? [])
      .map((c) => `• [${c.status === 'pass' ? '통과' : c.status === 'alert' ? '주의' : '경계'}] ${c.label}: ${c.currentValue} (기준 ${c.threshold})`)
      .join('\n');
    const div = brief.crossAssetDivergence ? `\n\n[교차자산 판독]\n${brief.crossAssetDivergence.headline}\n${brief.crossAssetDivergence.summary}` : '';
    return {
      text: `[핵심 분기 체크포인트 · ${rt?.phaseLabel ?? '진행 중'}]\n${rt?.summary ?? ''}\n\n${cps}${div}`,
      verifiedLabel: '스냅샷 검증 해석 기반 (실시간 AI 미연결)',
    };
  }
  if (sectionHint === 'outlooks2027') {
    return {
      text: `[2027년 17개 기관 전망 요약]\n• 공통 합의: ① AI 구축→도입/수익화 선별, ② S&P 500 집중도 완화·비미국/균형 분산, ③ 5%대 장기금리 뉴노멀, ④ 전력·인프라·사모신용(ABF) 비중 확대.\n• 주요 의견 분기: 연준 추가 인상(KKR/State Street) vs Q1 정점(Amundi), 미국 대형주 유지(BlackRock/AB) vs 비미국 확산(Invesco/Capital Group), AI 투자 지속 vs FCF·부채 부담(Apollo/Schroders).\n\n리서치 › 2027 기관 전망 탭에서 17개 리포트 원문과 수치를 확인할 수 있습니다.`,
      verifiedLabel: '리서치 원문 큐레이션 기반 (실시간 AI 미연결)',
    };
  }
  if (sectionHint === 'ai-chain') {
    const themesNote = brief.screenReadings?.themes?.status === 'verified' ? `\n\n${brief.screenReadings.themes.text}` : '';
    return {
      text: `[AI 공급망 · 생태계 핵심 관점]\n시장·테마 › AI 공급망 대시보드에서 대만 16개사 월간 매출(실물 주문), 빅테크 5사 CapEx/OCF(자금 체력), 16개 층 가격·이익전망·PER 괴리를 함께 점검하고, 리서치 › AI 생태계 지도에서 7층 공급 관계·전력 병목·43건 자본순환 약정을 확인할 수 있습니다.${themesNote}`,
      verifiedLabel: '스냅샷 검증 해석 기반 (실시간 AI 미연결)',
    };
  }

  if (sectionHint === 'sentiment' && brief.psychologyPulse) {
    const pp = brief.psychologyPulse;
    const nar = pp.narrativeBalance;
    const topTopics = pp.investorFocus.slice(0, 3).map((t) => `${t.topic}(${t.mentionCount}건)`).join(', ');
    const readingText = brief.screenReadings?.sentiment?.status === 'verified' ? `\n\n${brief.screenReadings.sentiment.text}` : '';
    return {
      text: `[시장 심리 · 내러티브 요약]\n• 공포·탐욕: ${pp.fearGreed ? `${pp.fearGreed.score.toFixed(0)} (${pp.fearGreed.rating})` : '—'}\n• 변동성 기간구조: ${pp.volStructure.termLabel} (VIX9D ${pp.volStructure.vix9d ?? '—'} / VIX ${pp.volStructure.vix ?? '—'} / VIX3M ${pp.volStructure.vix3m ?? '—'})\n• 뉴스 내러티브(${nar.corpusCount}건): ${nar.stanceLabel} (긍정 ${nar.positivePct}% · 경계 ${nar.negativePct}%)\n• 핵심 관심 쟁점: ${topTopics}${readingText}`,
      verifiedLabel: '스냅샷 검증 해석 기반 (실시간 AI 미연결)',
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
      .map((c) => `• ${c.label}: ${c.value.toFixed(c.decimals)} (1년 범위 ${c.range1yPct?.toFixed(0)}%, 20D ${c.chg20dPct !== null ? `${c.chg20dPct > 0 ? '+' : ''}${c.chg20dPct.toFixed(2)}%` : '—'})`)
      .join('\n');
    const cb = brief.globalFxBoard.centralBankHeadlines.slice(0, 2).map((h) => `• [${h.bank}] ${h.headline}`).join('\n');
    return {
      text: `[글로벌 환율 · 중앙은행 요약]\n${brief.globalFxBoard.summary}\n\n${fxLines}${cb ? `\n\n[관련 핵심 소식]\n${cb}` : ''}`,
      verifiedLabel: '스냅샷 검증 해석 기반 (실시간 AI 미연결)',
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
      verifiedLabel: '스냅샷 검증 해석 기반 (실시간 AI 미연결)',
    };
  }

  if (brief.marketCommentary?.status === 'verified' && brief.marketCommentary.paragraphs.length > 0) {
    const header = brief.marketCommentary.diagnosis ? `[시황 종합 · ${brief.marketCommentary.diagnosis}]` : '[시황 종합 해설]';
    const scenarioLine = brief.scenarios?.headline ? `\n\n[시나리오 점검]\n${brief.scenarios.headline}` : '';
    return {
      text: `${header}\n\n${brief.marketCommentary.paragraphs.join('\n\n')}${scenarioLine}`,
      verifiedLabel: '스냅샷 검증 해석 기반 (실시간 AI 미연결)',
    };
  }

  // Fallback to concise structured summary of current regime axes.
  const { verdict, counts, axes } = brief.marketRegime;
  const lines = axes.map((a) => `• ${a.axis}: ${a.label} (${a.value ?? '—'})`).join('\n');
  return {
    text: `[현재 시장 판정: ${verdict}]\n양호 ${counts.favorable} · 중립 ${counts.neutral} · 부담 ${counts.burden} · 미확인 ${counts.unknown}\n\n${lines}`,
    verifiedLabel: '원장 사실 요약 (실시간 AI 미연결)',
  };
}

export function AiDrawer({ open, onClose, brief, asOf, request }: AiDrawerProps) {
  const location = useLocation();
  const tradesCount = useVaultStore((s) => s.trades.length);
  const thesisCount = useVaultStore((s) => s.thesisNotes.length);

  const [includePortfolio, setIncludePortfolio] = useState(false);
  const [question, setQuestion] = useState('');
  const [sending, setSending] = useState(false);
  const [budget, setBudget] = useState<AiBudgetStatus | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [handledNonce, setHandledNonce] = useState<number>(0);

  const routeContext = useMemo<{ workspace: AiRequestContext['workspace']; symbol: string | null }>(() => {
    const p = location.pathname;
    if (p.startsWith('/market')) return { workspace: 'market', symbol: null };
    if (p.startsWith('/screener')) return { workspace: 'screener', symbol: null };
    if (p.startsWith('/stock/')) {
      const sym = decodeURIComponent(p.replace('/stock/', '').split('/')[0] ?? '');
      return { workspace: 'stock', symbol: sym ? sym.toUpperCase() : null };
    }
    if (p.startsWith('/portfolio')) return { workspace: 'portfolio', symbol: null };
    if (p.startsWith('/library')) return { workspace: 'library', symbol: null };
    return { workspace: 'today', symbol: null };
  }, [location.pathname]);

  const promptChips = useMemo<string[]>(() => {
    if (routeContext.workspace === 'stock' && routeContext.symbol) {
      return [
        `${routeContext.symbol}의 최근 재무 추세와 주의할 점을 요약해 줘`,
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
      '오늘 시장 판정과 핵심 일정의 인과관계를 요약해 줘',
      '지금 시장 폭과 지수 차트 상황을 함께 해석해 줘',
      '다음 PCE 발표 시나리오별 확인 포인트',
    ];
  }, [routeContext.symbol, routeContext.workspace]);

  useEffect(() => {
    if (!open || !AI_WORKER_URL) return;
    const ctrl = new AbortController();
    fetch(`${AI_WORKER_URL}/ai/budget`, { signal: ctrl.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: unknown) => {
        if (data && typeof data === 'object' && 'monthUtc' in data && 'limitUsd' in data) {
          setBudget(data as AiBudgetStatus);
        }
      })
      .catch(() => {
        // Optional status endpoint; never block UI.
      });
    return () => ctrl.abort();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, open]);

  const handleSend = async (rawText: string, sectionHint?: string) => {
    const prompt = rawText.trim();
    if (!prompt || sending) return;
    setQuestion('');
    const userMsg: ChatMessage = { id: `u-${Date.now()}-${Math.random()}`, role: 'user', text: prompt };
    setMessages((prev) => [...prev, userMsg]);

    if (!AI_WORKER_URL) {
      const offline = buildVerifiedOfflineReply(prompt, brief, sectionHint, routeContext.workspace);
      if (offline) {
        setMessages((prev) => [
          ...prev,
          {
            id: `a-${Date.now()}-${Math.random()}`,
            role: 'assistant',
            text: offline.text,
            verified: true,
            verifiedLabel: offline.verifiedLabel,
          },
        ]);
      } else {
        setMessages((prev) => [
          ...prev,
          {
            id: `s-${Date.now()}`,
            role: 'system',
            text: '현재는 실시간 AI 분석 서버와 연결되지 않은 읽기 전용 미리보기 상태이며 스냅샷 해설을 불러오는 중입니다.',
          },
        ]);
      }
      return;
    }

    setSending(true);
    try {
      const facts: ObservationFact[] = brief ? brief.facts.slice(0, 40) : [];
      const context: AiRequestContext = {
        role: 'contextual_analyst',
        workspace: routeContext.workspace,
        symbol: routeContext.symbol,
        sessionDate: asOf,
        facts,
        includePortfolio,
        excludedFields: includePortfolio ? [] : ['trades', 'cashBalances', 'thesisNotes'],
        maxSearches: 0,
      };
      const res = await fetch(`${AI_WORKER_URL}/ai`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt, context }),
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const raw: unknown = await res.json();
      const parsed = AiResponseEnvelopeSchema.safeParse(raw);
      if (!parsed.success) {
        throw new Error('응답 스키마 검증 실패');
      }
      setBudget(parsed.data.budget);
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: parsed.data.content,
          verified: parsed.data.verified,
          issuesCount: parsed.data.rejectedIssues.length,
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: 'system',
          text: `AI 분석 요청에 실패했습니다 (${err instanceof Error ? err.message : '오류'}). Worker 연결과 예산 원장 상태를 확인해 주세요.`,
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  useEffect(() => {
    if (open && request && request.nonce > handledNonce && request.prompt) {
      setHandledNonce(request.nonce);
      void handleSend(request.prompt, request.section);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, request]);

  if (!open) return null;

  const budgetTone =
    !budget ? 'muted' : budget.warningLevel === 'warn_100' ? 'bad' : budget.warningLevel === 'warn_80' ? 'warn' : 'good';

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
      <div className="flex h-full w-full max-w-[440px] flex-col border-l border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-[var(--shadow-popover)]">
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-3">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
            <h2 className="m-0 text-[15px] font-bold text-[var(--text-primary)]">AI 해설 도우미</h2>
            {routeContext.symbol ? (
              <StatusBadge tone="accent">{routeContext.symbol}</StatusBadge>
            ) : null}
          </div>
          <div className="flex items-center gap-2">
            <StatusBadge tone={budgetTone}>
              <span className="tabular">
                {budget
                  ? `$${budget.spentUsd.toFixed(2)} / $${budget.limitUsd.toFixed(0)}`
                  : AI_WORKER_URL
                    ? '예산 확인 중'
                    : '스냅샷 검증 모드'}
              </span>
            </StatusBadge>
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

        {/* Privacy & Worker Status */}
        <div className="border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-4 py-2.5 text-[12px]">
          <label className="flex cursor-pointer items-center justify-between gap-2 text-[var(--text-primary)]">
            <span className="inline-flex items-center gap-1.5 font-medium">
              <Lock className="h-3.5 w-3.5 text-[var(--text-muted)]" aria-hidden="true" />
              내 포트폴리오·논지 데이터 포함
            </span>
            <input
              type="checkbox"
              checked={includePortfolio}
              onChange={(e) => setIncludePortfolio(e.target.checked)}
              className="h-4 w-4 accent-[var(--accent)]"
            />
          </label>
          <p className="mt-1 mb-0 text-[11px] text-[var(--text-secondary)]">
            {includePortfolio
              ? `거래 ${tradesCount}건 · 논지 ${thesisCount}건 범위가 맥락에 포함됩니다.`
              : '개인 거래·현금·논지는 전송에서 제외됩니다.'}
          </p>
        </div>

        {/* Messages */}
        <div className="aio-scroll flex-1 space-y-3 overflow-y-auto p-4">
          {!AI_WORKER_URL ? (
            <div className="rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3 text-[12px] text-[var(--text-secondary)]">
              <p className="m-0 font-semibold text-[var(--text-primary)]">스냅샷 검증 해설 즉시 응답 모드</p>
              <p className="mt-1 mb-0 leading-relaxed">
                실시간 AI Worker 미연결 환경에서도 각 섹션의 검증된 시황·시장 폭·매크로·테마·차트 해설을 즉시 제공합니다.
              </p>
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
                className={`rounded-[var(--radius-control)] px-3 py-2.5 text-[13px] leading-relaxed ${
                  msg.role === 'user'
                    ? 'ml-8 bg-[var(--accent)] text-[var(--accent-ink)]'
                    : msg.role === 'system'
                      ? 'border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-secondary)]'
                      : 'mr-2 border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)]'
                }`}
              >
                <p className="m-0 whitespace-pre-wrap">{msg.text}</p>
                {msg.role === 'assistant' ? (
                  <div className="mt-2 flex items-center gap-1.5 border-t border-[var(--border-subtle)] pt-1.5 text-[11px] text-[var(--text-muted)]">
                    {msg.verified ? (
                      <>
                        <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[var(--status-good)]" />
                        <span>{msg.verifiedLabel ?? 'Fact 수치 검증 통과'}</span>
                      </>
                    ) : (
                      <>
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-[var(--status-warn)]" />
                        <span>검증 보류 항목 {msg.issuesCount ?? 0}건</span>
                      </>
                    )}
                  </div>
                ) : null}
              </div>
            ))
          )}
        </div>

        {/* Input */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleSend(question);
          }}
          className="border-t border-[var(--border-subtle)] p-3"
        >
          <div className="flex items-end gap-2">
            <textarea
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void handleSend(question);
                }
              }}
              rows={2}
              placeholder="질문 입력 (예: 시장 폭 해석, PCE 시나리오, 테마 분석)"
              className="flex-1 resize-none rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
            />
            <button
              type="submit"
              disabled={sending || !question.trim()}
              aria-label="질문 전송"
              className="inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-[var(--radius-control)] border-0 bg-[var(--accent)] text-[var(--accent-ink)] disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Send className="h-4 w-4" />
            </button>
          </div>
          <p className="mt-1.5 mb-0 text-[11px] text-[var(--text-muted)]">
            AI 응답은 검증된 Fact 근거만 인용하며 매수·매도 지시를 제시하지 않습니다.
          </p>
        </form>
      </div>
    </div>
  );
}
