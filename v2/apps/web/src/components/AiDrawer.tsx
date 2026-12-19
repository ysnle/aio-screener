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
  readonly issuesCount?: number;
}

interface AiDrawerProps {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly brief: DailyBrief | null;
  readonly asOf: IsoDay | null;
}

export function AiDrawer({ open, onClose, brief, asOf }: AiDrawerProps) {
  const location = useLocation();
  const tradesCount = useVaultStore((s) => s.trades.length);
  const thesisCount = useVaultStore((s) => s.thesisNotes.length);

  const [includePortfolio, setIncludePortfolio] = useState(false);
  const [question, setQuestion] = useState('');
  const [sending, setSending] = useState(false);
  const [budget, setBudget] = useState<AiBudgetStatus | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);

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
        '동종 업계 대비 현재 밸류에이션 해석 포인트',
      ];
    }
    if (routeContext.workspace === 'screener') {
      return [
        '현재 조건에서 자료부족 종목이 많은 이유를 해석해 줘',
        '50일선 위 고수익 종목과 저평가 종목을 볼 때 주의점',
        '팩터 중립 5축의 의미를 평이하게 설명해 줘',
      ];
    }
    if (routeContext.workspace === 'market') {
      return [
        '현재 6축 판정에서 중립·부담 축의 전환 조건 정리',
        '성장×물가 사분면 위치가 섹터 선택에 주는 시사점',
        '신용 스프레드 확대 속도를 함께 봐야 하는 이유',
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
      '지금 시장에서 확인해야 할 위험 신호 2가지는?',
      '브리핑의 주요 수치를 쉬운 말로 풀어 줘',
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

  const handleSend = async (rawText: string) => {
    const prompt = rawText.trim();
    if (!prompt || sending) return;
    setQuestion('');
    const userMsg: ChatMessage = { id: `u-${Date.now()}`, role: 'user', text: prompt };
    setMessages((prev) => [...prev, userMsg]);

    if (!AI_WORKER_URL) {
      setMessages((prev) => [
        ...prev,
        {
          id: `s-${Date.now()}`,
          role: 'system',
          text: '현재는 실시간 AI 분석 서버와 연결되지 않은 읽기 전용 미리보기 상태입니다. 브리핑·시장·스크리너·종목·포트폴리오·리서치 데이터 기능은 모두 정상적으로 이용할 수 있습니다.',
        },
      ]);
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
      <div className="flex h-full w-full max-w-[420px] flex-col border-l border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-[var(--shadow-popover)]">
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-3">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
            <h2 className="m-0 text-[15px] font-bold text-[var(--text-primary)]">AI 도우미</h2>
            {routeContext.symbol ? (
              <StatusBadge tone="accent">{routeContext.symbol}</StatusBadge>
            ) : null}
          </div>
          <div className="flex items-center gap-2">
            <StatusBadge tone={budgetTone}>
              <span className="tabular">
                {budget ? `$${budget.spentUsd.toFixed(2)} / $${budget.limitUsd.toFixed(0)}` : AI_WORKER_URL ? '예산 확인 중' : '연결 대기'}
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
              <p className="m-0 font-semibold text-[var(--text-primary)]">AI 분석 연결 대기 중</p>
              <p className="mt-1 mb-0 leading-relaxed">
                공유 AI 분석 서버가 연결되면 월 예산 안내(UTC 기준 $20 경고, 차단 없음)와 함께 현재 화면 근거를 검증한 Claude 분석 응답이 표시됩니다.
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
                  onClick={() => handleSend(chip)}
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
                      : 'mr-4 border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)]'
                }`}
              >
                <p className="m-0 whitespace-pre-wrap">{msg.text}</p>
                {msg.role === 'assistant' ? (
                  <div className="mt-2 flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
                    {msg.verified ? (
                      <>
                        <ShieldCheck className="h-3.5 w-3.5 text-[var(--status-good)]" />
                        <span>Fact 수치 검증 통과</span>
                      </>
                    ) : (
                      <>
                        <AlertTriangle className="h-3.5 w-3.5 text-[var(--status-warn)]" />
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
              placeholder="질문 입력 (매매 지시·근거 없는 확률 제외)"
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
            AI 응답은 현재 화면의 Fact 근거만 인용하며 매수·매도 주문을 제시하지 않습니다.
          </p>
        </form>
      </div>
    </div>
  );
}
