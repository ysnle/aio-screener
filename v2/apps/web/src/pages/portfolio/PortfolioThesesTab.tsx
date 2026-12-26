import { Link } from 'react-router-dom';
import type { ScreenerStockRow, ThesisNote, Watchlist } from '@aio/contracts';
import { SignedPctText } from '@/components/StatusBadge';
import { formatFullDate } from '@/lib/format';

interface PortfolioThesesTabProps {
  readonly today: string;
  readonly theses: readonly ThesisNote[];
  readonly watchlists: readonly Watchlist[];
  readonly rowsBySymbol: ReadonlyMap<string, ScreenerStockRow>;
  readonly examplePreview: boolean;
}

export function PortfolioThesesTab({
  today,
  theses,
  watchlists,
  rowsBySymbol,
  examplePreview,
}: PortfolioThesesTabProps) {
  const due = (n: ThesisNote) => n.status === 'active' && n.nextCheckDate && n.nextCheckDate <= today;
  const ordered = [...theses].sort((a, b) => Number(Boolean(due(b))) - Number(Boolean(due(a))));
  const uniqueSymbols = Array.from(new Set(watchlists.flatMap((w) => w.symbols)));

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <section className="aio-card p-4 sm:p-5">
        <h3 className="mb-3 m-0 text-[16px] font-bold text-[var(--text-primary)]">기록한 투자 논지</h3>
        {theses.length === 0 ? (
          <p className="m-0 text-[12px] text-[var(--text-secondary)]">
            종목 분석에서 ‘내 논지’를 열어 투자 이유를 기록하세요.
          </p>
        ) : (
          <div className="space-y-3">
            {ordered.map((th) => (
              <div key={th.id} className="rounded-[var(--radius-control)] border border-[var(--border-subtle)] p-3">
                <div className="mb-1 flex items-center justify-between gap-2">
                  <Link
                    to={`/stock/${encodeURIComponent(th.symbol)}?tab=thesis`}
                    className="font-mono text-[14px] font-bold text-[var(--accent)] no-underline hover:underline"
                  >
                    {th.symbol}
                  </Link>
                  <span className="tabular text-[11px] text-[var(--text-muted)]">
                    {formatFullDate(th.createdAt.slice(0, 10))}
                  </span>
                </div>
                <p className="m-0 text-[14px] text-[var(--text-primary)]">{th.hypothesis}</p>
                {th.status === 'active' && th.nextCheckDate && (
                  <div className={due(th) ? 'mt-2 text-xs font-semibold text-[var(--status-warn)]' : 'mt-2 text-xs text-[var(--text-muted)]'}>
                    {due(th) ? '점검일 도래' : '다음 점검'} · {formatFullDate(th.nextCheckDate)}
                  </div>
                )}
                {due(th) && th.falsificationCriteria && (
                  <p className="mb-0 mt-2 text-[13px] text-[var(--text-secondary)]">판단을 바꿀 조건 · {th.falsificationCriteria}</p>
                )}
              </div>
            ))}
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
