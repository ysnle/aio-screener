import { kstWallClock } from '@aio/domain';
import { useState } from 'react';
import { CalendarClock, ShieldAlert, Target, Trash2 } from 'lucide-react';
import type { MarketCode, ScreenerStockRow, StockDossier, ThesisNote } from '@aio/contracts';
import { SignedPctText, StatusBadge } from '@/components/StatusBadge';
import { formatCompactMoney, formatFullDate, formatNumber, formatPct, formatPrice } from '@/lib/format';

export function useThesisDraft() {
  const [hypothesis, setHypothesis] = useState('');
  const [falsification, setFalsification] = useState('');
  const [nextCheckDate, setNextCheckDate] = useState('');
  return { hypothesis, setHypothesis, falsification, setFalsification, nextCheckDate, setNextCheckDate };
}

interface StockThesisTabProps {
  readonly draft: ReturnType<typeof useThesisDraft>;
  readonly symbol: string;
  readonly market: MarketCode;
  readonly rowMatch: ScreenerStockRow | null;
  readonly dossier: StockDossier | null;
  readonly symbolTheses: readonly ThesisNote[];
  readonly onAddThesis: (input: {
    readonly hypothesis: string;
    readonly falsification: string;
    readonly nextCheckDate: string;
  }) => void;
  readonly onUpdateThesisStatus: (id: string, status: ThesisNote['status']) => void;
  readonly onDeleteThesis: (id: string) => void;
}

export function StockThesisTab({
  draft,
  symbol,
  market,
  rowMatch,
  dossier,
  symbolTheses,
  onAddThesis,
  onUpdateThesisStatus,
  onDeleteThesis,
}: StockThesisTabProps) {
  const { hypothesis, setHypothesis, falsification, setFalsification, nextCheckDate, setNextCheckDate } = draft;

  return (
    <div className="grid grid-cols-1 items-stretch gap-4 xl:grid-cols-[minmax(0,430px)_minmax(0,1fr)]">
      {/* New Thesis Form */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!hypothesis.trim()) return;
          onAddThesis({
            hypothesis: hypothesis.trim(),
            falsification: falsification.trim(),
            nextCheckDate,
          });
          setHypothesis('');
          setFalsification('');
          setNextCheckDate('');
        }}
        className="aio-card flex flex-col gap-3 p-4 sm:p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="m-0 text-[16px] font-bold text-[var(--text-primary)]">새 투자 논지 기록</h3>
          <button
            type="button"
            onClick={() => {
              if (!hypothesis.trim()) {
                setHypothesis(
                  '[단기 · 업황/실적] \n[중기 · 자본배분/FCF] \n[장기 · 산업 구조 변화] ',
                );
              }
            }}
            className="cursor-pointer rounded-[var(--radius-pill)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--accent)] hover:border-[var(--accent)]"
          >
            3단계 시계열 틀 채우기
          </button>
        </div>
        <p className="m-0 text-[12px] text-[var(--text-secondary)]">
          저장 시점의 주가·영업이익률·P/E·시총·50일선 괴리가 함께 고정되어 이후 변화와 비교할 수 있습니다.
        </p>
        <label className="flex flex-col gap-1 text-[12px] font-medium text-[var(--text-secondary)]">
          핵심 가설
          <textarea
            required
            rows={3}
            value={hypothesis}
            onChange={(e) => setHypothesis(e.target.value)}
            placeholder="이 회사의 실적·밸류에이션이 시장 기대와 다를 이유"
            className="rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-[13px] text-[var(--text-primary)]"
          />
        </label>
        <label className="flex flex-col gap-1 text-[12px] font-medium text-[var(--text-secondary)]">
          반증 조건 (틀렸다고 판단할 기준)
          <textarea
            rows={2}
            value={falsification}
            onChange={(e) => setFalsification(e.target.value)}
            placeholder="예: 영업이익률 20% 하회, 가이던스 연속 하향"
            className="rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-[13px] text-[var(--text-primary)]"
          />
        </label>
        <label className="flex flex-col gap-1 text-[12px] font-medium text-[var(--text-secondary)]">
          다음 점검일
          <input
            type="date"
            value={nextCheckDate}
            onChange={(e) => setNextCheckDate(e.target.value)}
            className="h-9 rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-[13px] text-[var(--text-primary)]"
          />
        </label>
        <button
          type="submit"
          className="mt-1 h-9 cursor-pointer rounded-[var(--radius-control)] border-0 bg-[var(--accent)] px-4 text-[13px] font-semibold text-[var(--accent-ink)] hover:bg-[var(--accent-hover)]"
        >
          이 기기에 논지 저장
        </button>
      </form>

      {/* Saved Theses with Snapshot Delta OR Balanced Guide Card */}
      <section className="flex flex-col gap-3">
        {symbolTheses.length === 0 ? (
          <div className="aio-card flex h-full flex-col justify-between gap-4 p-5 sm:p-6">
            <div>
              <div className="mb-1 flex items-center gap-2">
                <StatusBadge tone="accent">기록 예시</StatusBadge>
                <span className="text-[12px] text-[var(--text-muted)]">{symbol} 기록 0건</span>
              </div>
              <h3 className="m-0 text-[17px] font-bold text-[var(--text-primary)]">
                나중에 판단을 돌아볼 때
              </h3>
              <p className="mt-1 mb-0 text-[13px] text-[var(--text-secondary)]">
                당시 기대와 실제 결과를 비교할 수 있도록 세 가지를 남겨 두세요.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/75 p-3.5">
                <Target className="mb-2 h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
                <div className="text-[13px] font-bold text-[var(--text-primary)]">1. 시장과의 차이</div>
                <p className="mt-1 mb-0 text-[12px] leading-snug text-[var(--text-secondary)]">
                  실적이 주가에 반영된 기대보다 좋거나 나쁠 이유를 적습니다.
                </p>
              </div>
              <div className="rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/75 p-3.5">
                <ShieldAlert className="mb-2 h-4 w-4 text-[var(--status-warn)]" aria-hidden="true" />
                <div className="text-[13px] font-bold text-[var(--text-primary)]">2. 반증 조건</div>
                <p className="mt-1 mb-0 text-[12px] leading-snug text-[var(--text-secondary)]">
                  예상과 달리 영업이익률이나 성장률이 떨어지는 등 판단을 바꿀 조건을 적습니다.
                </p>
              </div>
              <div className="rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/75 p-3.5">
                <CalendarClock className="mb-2 h-4 w-4 text-[var(--status-good)]" aria-hidden="true" />
                <div className="text-[13px] font-bold text-[var(--text-primary)]">3. 점검 시점</div>
                <p className="mt-1 mb-0 text-[12px] leading-snug text-[var(--text-secondary)]">
                  다음 실적 발표일처럼 결과를 확인할 수 있는 날을 정합니다.
                </p>
              </div>
            </div>

            <div className="rounded-[var(--radius-control)] border border-[var(--border-subtle)] px-3.5 py-2.5 text-[12px] text-[var(--text-muted)]">
              기록한 모든 논지는 현재 브라우저에만 저장되며, 포트폴리오 화면의 ‘백업 내보내기’로 언제든 보관할 수 있습니다.
            </div>
          </div>
        ) : (
          symbolTheses.map((note) => {
            const snapPrice =
              typeof note.capturedMetrics['price'] === 'number' ? note.capturedMetrics['price'] : null;
            const snapPe =
              typeof note.capturedMetrics['pe'] === 'number'
                ? note.capturedMetrics['pe']
                : typeof note.capturedMetrics['fpe'] === 'number'
                  ? note.capturedMetrics['fpe']
                  : null;
            const snapMcap =
              typeof note.capturedMetrics['mcap'] === 'number' ? note.capturedMetrics['mcap'] : null;
            const snapVs50 =
              typeof note.capturedMetrics['vs50'] === 'number' ? note.capturedMetrics['vs50'] : null;
            const snapOpMargin =
              typeof note.capturedMetrics['opMargin'] === 'number'
                ? note.capturedMetrics['opMargin']
                : typeof note.capturedMetrics['netMargin'] === 'number'
                  ? note.capturedMetrics['netMargin']
                  : null;
            const curPrice = rowMatch?.price ?? dossier?.reverseDcfInputs.price ?? null;
            const curVs50 = rowMatch?.vs50 ?? null;
            const useOperating = typeof note.capturedMetrics['opMargin'] === 'number';
            const curOpMargin = (useOperating ? rowMatch?.opMargin : rowMatch?.netMargin) ?? null;
            const marginLabel = useOperating ? '영업이익률' : '순이익률';
            const useTrailing = typeof note.capturedMetrics['pe'] === 'number';
            const curPe = (useTrailing ? rowMatch?.pe : rowMatch?.fpe) ?? null;
            const priceDelta =
              snapPrice && curPrice && snapPrice > 0 ? ((curPrice - snapPrice) / snapPrice) * 100 : null;
            const todayIso = kstWallClock(Date.now()).date;
            const isDue = note.status === 'active' && Boolean(note.nextCheckDate && note.nextCheckDate <= todayIso);
            return (
              <article key={note.id} className="aio-card space-y-3 p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={note.status}
                      onChange={(e) => onUpdateThesisStatus(note.id, e.target.value as ThesisNote['status'])}
                      className="rounded-[var(--radius-tag)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 py-0.5 text-[12px] font-medium"
                    >
                      <option value="active">진행 중</option>
                      <option value="validated">검증됨</option>
                      <option value="invalidated">반증됨</option>
                      <option value="archived">보관</option>
                    </select>
                    {isDue ? <StatusBadge tone="warn">점검일 도래</StatusBadge> : null}
                    <span className="tabular text-[11px] text-[var(--text-muted)]">
                      작성 {formatFullDate(note.createdAt.slice(0, 10))}
                      {note.nextCheckDate ? ` · 점검 ${formatFullDate(note.nextCheckDate)}` : ''}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteThesis(note.id)}
                    aria-label="논지 삭제"
                    className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded border-0 bg-transparent text-[var(--text-muted)] hover:bg-[var(--status-bad-bg)] hover:text-[var(--status-bad)]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>

                <p className="m-0 whitespace-pre-line text-[14px] font-medium leading-relaxed text-[var(--text-primary)]">
                  {note.hypothesis}
                </p>
                {note.falsificationCriteria ? (
                  <div className="rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-2 text-[12px] text-[var(--text-secondary)]">
                    <strong className="text-[var(--text-primary)]">반증 조건: </strong>
                    {note.falsificationCriteria}
                  </div>
                ) : null}

                <div className="grid grid-cols-2 gap-2 border-t border-[var(--border-subtle)] pt-3 text-[12px] sm:grid-cols-5">
                  <div>
                    <div className="text-[11px] text-[var(--text-muted)]">당시 → 현재 주가</div>
                    <div className="tabular font-semibold text-[var(--text-primary)]">
                      {formatPrice(snapPrice, market)} → {formatPrice(curPrice, market)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-[var(--text-muted)]">스냅샷 대비 수익률</div>
                    <SignedPctText value={priceDelta} className="text-[13px]" />
                  </div>
                  <div>
                    <div className="text-[11px] text-[var(--text-muted)]">50일선 괴리 (당시 → 현재)</div>
                    <div className="tabular flex flex-wrap items-center gap-1 font-semibold">
                      <SignedPctText value={snapVs50} decimals={1} className="text-[12px]" />
                      <span className="text-[var(--text-muted)]">→</span>
                      <SignedPctText value={curVs50} decimals={1} className="text-[12px]" />
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-[var(--text-muted)]">{marginLabel} (당시 → 현재)</div>
                    <div className="tabular font-semibold text-[var(--text-primary)]">
                      {formatPct(snapOpMargin)} → {formatPct(curOpMargin)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-[var(--text-muted)]">
                      {useTrailing ? '후행 P/E' : '선행 P/E'} (당시 → 현재)
                    </div>
                    <div className="tabular font-semibold text-[var(--text-primary)]">
                      {snapPe !== null ? `${formatNumber(snapPe, 1)}x` : '—'}
                      {' → '}
                      {curPe !== null ? `${formatNumber(curPe, 1)}x` : '—'}
                      {snapMcap !== null ? (
                        <span className="ml-1 text-[11px] font-normal text-[var(--text-muted)]">
                          ({formatCompactMoney(snapMcap, market === 'KR' ? 'KRW' : 'USD')})
                        </span>
                      ) : null}
                    </div>
                  </div>
                </div>
              </article>
            );
          })
        )}
      </section>
    </div>
  );
}
