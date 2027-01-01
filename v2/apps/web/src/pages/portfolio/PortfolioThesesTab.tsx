import { Link } from 'react-router-dom';
import type { ScreenerStockRow, ThesisNote, Watchlist } from '@aio/contracts';
import { SignedPctText, StatusBadge } from '@/components/StatusBadge';
import { formatFullDate, formatPrice } from '@/lib/format';
import { useResearchCohortStore } from '@/lib/research-cohort';

interface PortfolioThesesTabProps {
  readonly today: string;
  readonly theses: readonly ThesisNote[];
  readonly watchlists: readonly Watchlist[];
  readonly rowsBySymbol: ReadonlyMap<string, ScreenerStockRow>;
  readonly examplePreview: boolean;
  readonly onUpdateThesisStatus?: (id: string, status: ThesisNote['status']) => void;
}

export function PortfolioThesesTab({
  today,
  theses,
  watchlists,
  rowsBySymbol,
  examplePreview,
  onUpdateThesisStatus,
}: PortfolioThesesTabProps) {
  const setCohort = useResearchCohortStore((s) => s.setCohort);
  const due = (n: ThesisNote) => n.status === 'active' && n.nextCheckDate && n.nextCheckDate <= today;
  const ordered = [...theses].sort((a, b) => Number(Boolean(due(b))) - Number(Boolean(due(a))));
  const uniqueSymbols = Array.from(new Set(watchlists.flatMap((w) => w.symbols)));

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <section className="aio-card p-4 sm:p-5">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h3 className="m-0 text-[16px] font-bold text-[var(--text-primary)]">기록한 투자 논지 · 스냅샷 점검</h3>
          <span className="tabular text-[11.5px] text-[var(--text-muted)]">{theses.length}건</span>
        </div>
        {theses.length === 0 ? (
          <p className="m-0 text-[12px] text-[var(--text-secondary)]">
            종목 분석에서 ‘내 논지’를 열어 투자 이유를 기록하세요.
          </p>
        ) : (
          <div className="space-y-3">
            {ordered.map((th) => {
              const row = rowsBySymbol.get(th.symbol.toUpperCase());
              const snapPrice =
                typeof th.capturedMetrics['price'] === 'number' ? th.capturedMetrics['price'] : null;
              const curPrice = row?.price ?? null;
              const priceDelta =
                snapPrice && curPrice && snapPrice > 0
                  ? ((curPrice - snapPrice) / snapPrice) * 100
                  : null;
              const market = row?.market ?? (th.symbol.endsWith('.KS') || th.symbol.endsWith('.KQ') ? 'KR' : 'US');
              return (
                <div key={th.id} className="rounded-[var(--radius-control)] border border-[var(--border-subtle)] p-3">
                  <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Link
                        to={`/stock/${encodeURIComponent(th.symbol)}?tab=thesis`}
                        className="font-mono text-[14px] font-bold text-[var(--accent)] no-underline hover:underline"
                      >
                        {th.symbol}
                      </Link>
                      {due(th) ? <StatusBadge tone="warn" className="px-1.5 py-0 text-[10px]">점검 도래</StatusBadge> : null}
                      {th.status === 'validated' ? <StatusBadge tone="good" className="px-1.5 py-0 text-[10px]">검증됨</StatusBadge> : null}
                      {th.status === 'invalidated' ? <StatusBadge tone="bad" className="px-1.5 py-0 text-[10px]">반증됨</StatusBadge> : null}
                    </div>
                    <span className="tabular text-[11px] text-[var(--text-muted)]">
                      작성 {formatFullDate(th.createdAt.slice(0, 10))}
                    </span>
                  </div>
                  <p className="m-0 whitespace-pre-line text-[13.5px] leading-relaxed text-[var(--text-primary)]">{th.hypothesis}</p>

                  {snapPrice !== null || row?.vs50 != null ? (
                    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-[var(--radius-control)] bg-[var(--bg-subtle)]/75 px-2.5 py-1.5 text-[11.5px] tabular">
                      {snapPrice !== null ? (
                        <span className="text-[var(--text-secondary)]">
                          당시 {formatPrice(snapPrice, market)} → 현재 {formatPrice(curPrice, market)}{' '}
                          <SignedPctText value={priceDelta} className="ml-0.5 font-semibold" />
                        </span>
                      ) : null}
                      {row?.vs50 !== null && row?.vs50 !== undefined ? (
                        <span className="text-[var(--text-secondary)]">
                          50일선 <SignedPctText value={row.vs50} decimals={1} />
                        </span>
                      ) : null}
                    </div>
                  ) : null}

                  {th.status === 'active' && th.nextCheckDate && (
                    <div className={due(th) ? 'mt-2 text-xs font-semibold text-[var(--status-warn)]' : 'mt-2 text-xs text-[var(--text-muted)]'}>
                      {due(th) ? '점검일 도래' : '다음 점검'} · {formatFullDate(th.nextCheckDate)}
                    </div>
                  )}
                  {th.falsificationCriteria && (
                    <p className="mb-0 mt-1.5 text-[12px] text-[var(--text-secondary)]">판단을 바꿀 조건 · {th.falsificationCriteria}</p>
                  )}
                  {!examplePreview && onUpdateThesisStatus ? (
                    <div className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-[var(--border-subtle)] pt-2">
                      {th.status === 'active' ? (
                        <>
                          <button
                            type="button"
                            onClick={() => onUpdateThesisStatus(th.id, 'validated')}
                            className="cursor-pointer rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11.5px] font-semibold text-[var(--status-good)] hover:border-[var(--status-good)] hover:bg-[var(--status-good-bg)]"
                          >
                            검증 완료로 표시
                          </button>
                          <button
                            type="button"
                            onClick={() => onUpdateThesisStatus(th.id, 'invalidated')}
                            className="cursor-pointer rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11.5px] font-semibold text-[var(--status-bad)] hover:border-[var(--status-bad)] hover:bg-[var(--status-bad-bg)]"
                          >
                            반증됨으로 표시
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onUpdateThesisStatus(th.id, 'active')}
                          className="cursor-pointer rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11.5px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                        >
                          다시 점검 중으로 전환
                        </button>
                      )}
                      <Link
                        to={`/stock/${encodeURIComponent(th.symbol)}?tab=thesis`}
                        className="ml-auto text-[11.5px] font-medium text-[var(--accent)] no-underline hover:underline"
                      >
                        종목 복기 열기 →
                      </Link>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section className="aio-card p-4 sm:p-5">
        <h3 className="mb-3 m-0 text-[16px] font-bold text-[var(--text-primary)]">
          {examplePreview ? '예시 관심 목록' : '관심 목록'}
        </h3>
        {uniqueSymbols.length === 0 ? (
          <p className="m-0 text-[12px] text-[var(--text-secondary)]">등록된 관심 종목이 없습니다.</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {uniqueSymbols.map((sym) => {
              const row = rowsBySymbol.get(sym.toUpperCase());
              return (
                <Link
                  key={sym}
                  to={`/stock/${encodeURIComponent(sym)}`}
                  onClick={() =>
                    setCohort({
                      label: examplePreview ? '예시 관심 목록' : '내 관심 목록',
                      backTo: '/portfolio?tab=theses',
                      symbols: uniqueSymbols,
                    })
                  }
                  className="inline-flex items-center gap-2 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-1.5 font-mono text-[13px] font-semibold text-[var(--text-primary)] no-underline hover:border-[var(--accent)]"
                >
                  <span>{sym}</span>
                  <SignedPctText value={row?.ret1d} className="font-sans text-[12px]" />
                </Link>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
