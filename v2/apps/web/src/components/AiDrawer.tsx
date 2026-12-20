import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Lock, Send, Sparkles, X } from 'lucide-react';
import type { AiRequestContext, DailyBrief, ScreenerStockRow } from '@aio/contracts';
import { askSharedAi, SharedAiFailure, type SharedTransport } from '../data/shared-ai';
import { StatusBadge } from './StatusBadge';

interface ChatMessage {
  readonly id: string;
  readonly role: 'user' | 'assistant' | 'system';
  readonly text: string;
}

interface AiDrawerProps {
  readonly stocks: readonly ScreenerStockRow[];
  readonly transport?: SharedTransport;
  readonly open: boolean;
  readonly onClose: () => void;
  readonly brief: DailyBrief | null;
}

export function AiDrawer({ stocks, transport, open, onClose, brief }: AiDrawerProps) {
  const location = useLocation();
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => pending.current?.abort(), []);
  const [question, setQuestion] = useState('');
  const [sending, setSending] = useState(false);
  const [budget, setBudget] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);

  const routeContext = useMemo<{ workspace: AiRequestContext['workspace']; symbol: string | null }>(() => {
    const p = location.pathname;
    if (p.startsWith('/market')) return { workspace: 'market', symbol: null };
    if (p.startsWith('/screener')) return { workspace: 'screener', symbol: null };
    if (p.startsWith('/stock/')) {
      const candidate = p.split('/')[2]?.toUpperCase();
      return { workspace: 'stock', symbol: stocks.find(row => row.symbol === candidate)?.symbol ?? null };
    }
    if (p.startsWith('/portfolio')) return { workspace: 'portfolio', symbol: null };
    if (p.startsWith('/library')) return { workspace: 'library', symbol: null };
    return { workspace: 'today', symbol: null };
  }, [location.pathname, stocks]);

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
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, open]);

  const handleSend = async (rawText: string) => {
    const prompt = rawText.trim();
    if (!transport || !prompt || !brief || sending || pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    setQuestion('');
    const userMsg: ChatMessage = { id: `u-${Date.now()}`, role: 'user', text: prompt };
    setMessages((prev) => [...prev, userMsg]);

    setBudget(null);
    setSending(true);
    try {
      const reply = await askSharedAi(transport, prompt, { ...routeContext, sessionDate: brief.session },
        brief.facts, AbortSignal.any([controller.signal, AbortSignal.timeout(30_000)]));
      if (controller.signal.aborted) return;
      setBudget(reply.budget);
      setMessages(prev => [...prev, { id: 'a-' + Date.now(), role: 'assistant', text: [brief.session + ' 미국 브리핑 기준 AI 해설', reply.text].join('\n') }]);
    } catch (err) {
      if (controller.signal.aborted) return;
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: 'system',
          text: err instanceof SharedAiFailure ? err.message : '답변을 확인할 수 없습니다.',
        },
      ]);
    } finally {
      pending.current = null;
      if (!controller.signal.aborted) setSending(false);
    }
  };

  if (!open) return null;

  const budgetTone = budget === 'exhausted' ? 'bad' : budget === 'low' ? 'warn' : 'muted';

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
                {!transport ? '전송 꺼짐' : budget === 'exhausted' ? '예산 경고' : budget === 'low' ? '예산 주의' : '유료 API'}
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
          <Lock className="mr-1 inline h-3.5 w-3.5" aria-hidden="true" />
          개인 거래·현금·논지 기록은 자동으로 전송하지 않습니다.
        </div>

        {/* Messages */}
        <div className="aio-scroll flex-1 space-y-3 overflow-y-auto p-4">
          {!transport ? (
            <div className="rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3 text-[12px] text-[var(--text-secondary)]">
              <p className="m-0 font-semibold text-[var(--text-primary)]">비용 보호를 위해 AI 전송을 껐습니다</p>
              <p className="mt-1 mb-0 leading-relaxed">
                기존 Claude API는 유료입니다. 월 20달러는 경고 기준이며 결제를 차단하지 않습니다. 질문과 화면 자료는 전송되지 않습니다.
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
                  onClick={() => setQuestion(chip)}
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
              maxLength={1600}
              aria-label="분석 질문"
              onChange={(e) => setQuestion(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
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
              disabled={!transport || !brief || sending || !question.trim()}
              aria-label="질문 전송"
              className="inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-[var(--radius-control)] border-0 bg-[var(--accent)] text-[var(--accent-ink)] disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Send className="h-4 w-4" />
            </button>
          </div>
          <p className="mt-1.5 mb-0 text-[11px] text-[var(--text-muted)]">
            {transport ? '질문과 브리핑의 공개 자료만 전송됩니다.' : '예시 질문을 눌러 내용을 살펴볼 수 있습니다.'}
          </p>
        </form>
      </div>
    </div>
  );
}
