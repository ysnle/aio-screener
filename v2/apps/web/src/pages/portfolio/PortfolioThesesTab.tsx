import { Link } from 'react-router-dom';
import type { ScreenerStockRow, ThesisNote, Watchlist } from '@aio/contracts';
import { SignedPctText } from '@/components/StatusBadge';
import { formatFullDate } from '@/lib/format';

interface PortfolioThesesTabProps {
  readonly theses: readonly ThesisNote[];
  readonly watchlists: readonly Watchlist[];
  readonly rowsBySymbol: ReadonlyMap<string, ScreenerStockRow>;
  readonly examplePreview: boolean;
}

export function PortfolioThesesTab({
  theses,
  watchlists,
  rowsBySymbol,
  examplePreview,
}: PortfolioThesesTabProps) {
  const uniqueSymbols = Array.from(new Set(watchlists.flatMap((w) => w.symbols)));

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <section className="aio-card p-4 sm:p-5">
        <h3 className="mb-3 m-0 text-[16px] font-bold text-[var(--text-primary)]">기록한 투자 논지</h3>
        {theses.length === 0 ? (
          <p className="m-0 text-[12px] text-[var(--text-secondary)]">
            종목 워크스페이스의 &apos;내 논지 &amp; 복기&apos; 탭에서 가설을 남길 수 있습니다.
          </p>
        ) : (
          <div className="space-y-3">
            {theses.map((th) => (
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
                <p className="m-0 text-[13px] text-[var(--text-primary)]">{th.hypothesis}</p>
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
