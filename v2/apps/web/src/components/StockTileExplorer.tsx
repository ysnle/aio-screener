import { useDeferredValue, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CalendarClock, Search, Star } from 'lucide-react';
import type { CalendarEvent, IsoDay, MarketCode, ScreenerStockRow } from '@aio/contracts';
import { kstWallClock } from '@aio/domain';
import {
  computeDDay,
  formatCompactMoney,
  formatPrice,
  sectorLabelKo,
} from '@/lib/format';
import { useVaultStore } from '@/store/vault';
import { SignedPctText, StatusBadge } from './StatusBadge';

interface StockTileExplorerProps {
  readonly rows: readonly ScreenerStockRow[];
  readonly calendarAhead: readonly CalendarEvent[];
  readonly referenceSession: IsoDay | null;
}

type MarketFilter = 'US' | 'KR' | 'WATCHED';
type TileSort = 'mcap' | 'ret1d' | 'factor';

const QUICK_SYMBOLS = ['NVDA', 'AAPL', 'MSFT', 'AVGO', 'TSM', '005930.KS'] as const;

export function StockTileExplorer({
  rows,
  calendarAhead,
  referenceSession,
}: StockTileExplorerProps) {
  const navigate = useNavigate();
  const watchlists = useVaultStore((s) => s.watchlists);
  const toggleWatchSymbol = useVaultStore((s) => s.toggleWatchSymbol);

  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query);
  const [marketFilter, setMarketFilter] = useState<MarketFilter>('US');
  const [sectorFilter, setSectorFilter] = useState<string>('ALL');
  const [sortBy, setSortBy] = useState<TileSort>('mcap');
  const [limit, setLimit] = useState(36);

  const watchedSet = useMemo(() => {
    const s = new Set<string>();
    for (const w of watchlists) {
      for (const sym of w.symbols) s.add(sym.trim().toUpperCase());
    }
    return s;
  }, [watchlists]);

  const todayKst = useMemo<IsoDay>(() => {
    const k = kstWallClock(Date.now()).date;
    return referenceSession && referenceSession > k ? referenceSession : k;
  }, [referenceSession]);

  // Next upcoming earnings D-Day per symbol
  const nextEarningsBySymbol = useMemo(() => {
    const map = new Map<string, { readonly date: IsoDay; readonly dday: string }>();
    const sorted = [...calendarAhead]
      .filter((e) => e.kind === 'earnings' && e.symbol && e.date >= todayKst)
      .sort((a, b) => a.date.localeCompare(b.date));
    for (const ev of sorted) {
      const sym = ev.symbol!.toUpperCase();
      if (!map.has(sym)) {
        map.set(sym, { date: ev.date, dday: computeDDay(ev.date, todayKst) });
      }
    }
    return map;
  }, [calendarAhead, todayKst]);

  const sessions = useMemo(() => {
    const latest = { US: '', KR: '' };
    for (const r of rows) if (r.asOf > latest[r.market]) latest[r.market] = r.asOf;
    return latest;
  }, [rows]);
  // Rank only rows from the same market session.
  const mcapRankBySymbol = useMemo(() => {
    const map = new Map<string, number>();
    for (const mkt of ['US', 'KR'] as const satisfies readonly MarketCode[]) {
      const ranked = rows
        .filter((r) => r.market === mkt && r.asOf === sessions[mkt] && r.mcap !== null)
        .slice()
        .sort((a, b) => (b.mcap ?? 0) - (a.mcap ?? 0));
      ranked.forEach((r, idx) => map.set(r.symbol.toUpperCase(), idx + 1));
    }
    return map;
  }, [rows, sessions]);

  const marketScopedRows = useMemo(() => {
    if (marketFilter === 'WATCHED') {
      return rows.filter((r) => watchedSet.has(r.symbol.toUpperCase()));
    }
    return rows.filter((r) => r.market === marketFilter);
  }, [marketFilter, rows, watchedSet]);

  const sectorCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of marketScopedRows) {
      if (!r.sector) continue;
      map.set(r.sector, (map.get(r.sector) ?? 0) + 1);
    }
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
  }, [marketScopedRows]);

  const filtered = useMemo(() => {
    const q = deferredQuery.trim().toLowerCase();
    const base = q
      ? rows.filter(
          (r) =>
            r.symbol.toLowerCase().includes(q) ||
            r.name.toLowerCase().includes(q) ||
            (r.sector ? sectorLabelKo(r.sector).toLowerCase().includes(q) : false),
        )
      : marketScopedRows.filter((r) => sectorFilter === 'ALL' || r.sector === sectorFilter);

    return base.slice().sort((a, b) => {
      if (q) {
        const exact = (r: typeof a) => r.symbol.toLowerCase() === q || r.name.toLowerCase() === q;
        if (exact(a) !== exact(b)) return exact(a) ? -1 : 1;
      }
      const delayedA = a.asOf < sessions[a.market], delayedB = b.asOf < sessions[b.market];
      if (delayedA || delayedB) return delayedA === delayedB ? a.symbol.localeCompare(b.symbol) : delayedA ? 1 : -1;
      if (sortBy === 'ret1d') return (b.ret1d ?? -999) - (a.ret1d ?? -999);
      if (sortBy === 'factor') return (b.rankPercentile ?? -1) - (a.rankPercentile ?? -1);
      return (b.mcap ?? -1) - (a.mcap ?? -1);
    });
  }, [deferredQuery, marketScopedRows, rows, sectorFilter, sessions, sortBy]);

  const visible = filtered.slice(0, limit);

  return (
    <div className="mx-auto flex w-full max-w-[1360px] flex-col gap-4 p-4 sm:p-5">
      {/* Search & Controls Header */}
      <section className="aio-card p-4 sm:p-5">
        <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-end">
          <div>
            <h2 className="m-0 text-[20px] font-bold tracking-[-0.02em] text-[var(--text-primary)]">
              종목 분석
            </h2>
            <p className="mt-1 mb-0 text-[12.5px] text-[var(--text-secondary)]">
              {rows.length.toLocaleString('ko-KR')}종목에서 기업명이나 티커를 검색하세요. 종목별로 공시와 분석 범위가 다릅니다.
            </p>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              const clean = query.trim().toUpperCase();
              const matches = rows.filter(r => r.name.toUpperCase() === clean);
              const exact = rows.find(r => r.symbol === clean) ?? (matches.length === 1 ? matches[0] : undefined);
              if (exact) navigate('/stock/' + encodeURIComponent(exact.symbol));
              else if (!matches.length && /^[A-Z][A-Z0-9.-]{0,14}$/.test(clean) && !rows.some(r => r.name.toUpperCase().includes(clean))) {
                navigate('/stock/' + encodeURIComponent(clean) + '?tab=chart');
              }
            }}
            className="flex w-full gap-2 lg:w-[420px]"
          >
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="티커 또는 회사명 검색 (예: NVDA, AAPL, 005930.KS)"
                aria-label="종목 검색"
                className="h-9 w-full rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)] pl-9 pr-3 text-[13px] text-[var(--text-primary)]"
              />
            </div>
            <button
              type="submit"
              className="h-9 shrink-0 cursor-pointer rounded-[var(--radius-control)] border-0 bg-[var(--accent)] px-4 text-[12.5px] font-semibold text-[var(--accent-ink)] hover:bg-[var(--accent-hover)]"
            >
              열기
            </button>
          </form>
        </div>

        {/* Market Tabs + Sort + Quick Symbols */}
        <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2.5 border-t border-[var(--border-subtle)] pt-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex overflow-hidden rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-0.5 text-[12px]">
              {(
                [
                  ['US', `해외 (${rows.filter((r) => r.market === 'US').length})`],
                  ['KR', `한국 (${rows.filter((r) => r.market === 'KR').length})`],
                  ['WATCHED', `★ 관심 (${watchedSet.size})`],
                ] as readonly (readonly [MarketFilter, string])[]
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setMarketFilter(id);
                    setSectorFilter('ALL');
                    setLimit(36);
                  }}
                  className={`cursor-pointer rounded-[6px] border-0 px-2.5 py-1 font-semibold ${
                    marketFilter === id
                      ? 'bg-[var(--bg-surface)] text-[var(--accent)] shadow-xs'
                      : 'bg-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="inline-flex overflow-hidden rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-0.5 text-[11.5px]">
              {(
                [
                  ['mcap', '시총순'],
                  ['ret1d', '등락순'],
                  ['factor', '팩터 상위'],
                ] as readonly (readonly [TileSort, string])[]
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setSortBy(id)}
                  className={`cursor-pointer rounded-[6px] border-0 px-2.5 py-1 font-semibold ${
                    sortBy === id
                      ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                      : 'bg-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] text-[var(--text-muted)]">빠른 이동</span>
            {QUICK_SYMBOLS.map((sym) => (
              <Link
                key={sym}
                to={`/stock/${encodeURIComponent(sym)}`}
                className="rounded-[var(--radius-pill)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2 py-0.5 font-mono text-[11px] font-semibold text-[var(--text-primary)] no-underline hover:border-[var(--accent)] hover:text-[var(--accent)]"
              >
                {sym.replace('.KS', '')}
              </Link>
            ))}
          </div>
        </div>

        {/* Sector Filter Pills */}
        {!query.trim() && sectorCounts.length > 0 ? (
          <div className="mt-2.5 flex items-center gap-1.5 overflow-x-auto pb-0.5">
            <button
              type="button"
              onClick={() => setSectorFilter('ALL')}
              className={`shrink-0 cursor-pointer rounded-[var(--radius-pill)] border px-2.5 py-0.5 text-[11.5px] font-semibold ${
                sectorFilter === 'ALL'
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]'
              }`}
            >
              전체 섹터 ({marketScopedRows.length})
            </button>
            {sectorCounts.map(([sec, cnt]) => (
              <button
                key={sec}
                type="button"
                onClick={() => setSectorFilter(sec)}
                className={`shrink-0 cursor-pointer rounded-[var(--radius-pill)] border px-2.5 py-0.5 text-[11.5px] font-medium ${
                  sectorFilter === sec
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] font-semibold text-[var(--accent)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]'
                }`}
              >
                {sectorLabelKo(sec)} <span className="tabular opacity-75">{cnt}</span>
              </button>
            ))}
          </div>
        ) : null}
      </section>

      {/* Color-Tinted Stock Tile Matrix */}
      <section className="aio-card p-4 sm:p-5" aria-label="종목 타일 그리드">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h3 className="m-0 text-[14.5px] font-bold text-[var(--text-primary)]">
            {query.trim()
              ? `검색 결과 (${filtered.length}종목)`
              : marketFilter === 'WATCHED'
                ? `관심 종목 (${filtered.length}종목)`
                : `${marketFilter === 'US' ? '해외' : '한국'} 주요 종목 (${filtered.length}종목)`}
          </h3>
          <span className="text-[11px] text-[var(--text-muted)]">
            타일 색상은 직전 종가 1일 등락 방향(한국/미국 색상 설정 연동)을 반영합니다
          </span>
        </div>

        {visible.length === 0 ? (
          <div className="rounded-[var(--radius-control)] bg-[var(--bg-subtle)] px-4 py-10 text-center text-[13px] text-[var(--text-secondary)]">
            {marketFilter === 'WATCHED'
              ? '관심 종목이 아직 없습니다. 해외 또는 한국 탭에서 별표(★)를 눌러 추가해 보세요.'
              : '조건에 일치하는 종목이 없습니다.'}
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-2 sm:gap-2.5 md:grid-cols-3 xl:grid-cols-4">
              {visible.map((r) => {
                const symUpper = r.symbol.toUpperCase();
                const isWatched = watchedSet.has(symUpper);
                const rank = mcapRankBySymbol.get(symUpper) ?? null;
                const earn = nextEarningsBySymbol.get(symUpper) ?? null;
                const ret = r.ret1d;
                const tileBgStyle =
                  ret !== null && ret >= 0.4
                    ? {
                        backgroundColor: `color-mix(in srgb, var(--dir-up) ${ret >= 3 ? '12%' : '6%'}, var(--bg-surface))`,
                      }
                    : ret !== null && ret <= -0.4
                      ? {
                          backgroundColor: `color-mix(in srgb, var(--dir-down) ${ret <= -3 ? '12%' : '6%'}, var(--bg-surface))`,
                        }
                      : undefined;

                return (
                  <div
                    key={r.symbol}
                    style={tileBgStyle}
                    className="group relative flex flex-col justify-between gap-2 rounded-[var(--radius-control)] border border-[var(--border-subtle)] p-3 transition-colors hover:border-[var(--accent)]"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <Link
                        to={`/stock/${encodeURIComponent(r.symbol)}`}
                        className="min-w-0 flex-1 no-underline"
                      >
                        <div className="flex flex-wrap items-center gap-1.5">
                          {rank !== null && rank <= 150 ? (
                            <span className="tabular rounded bg-[var(--bg-subtle)]/85 px-1.5 py-0 font-mono text-[10px] font-semibold text-[var(--text-muted)]">
                              #{rank}
                            </span>
                          ) : null}
                          <span className="font-mono text-[14px] font-bold text-[var(--text-primary)] group-hover:text-[var(--accent)]">
                            {r.symbol}
                          </span>
                          {r.market === 'KR' || /\.(TW|T)$/.test(r.symbol) ? (
                            <span className="rounded bg-[var(--accent-soft)] px-1 py-0 text-[9.5px] font-semibold text-[var(--accent)]">
                              {r.market === 'KR' ? '한국' : r.symbol.endsWith('.TW') ? '대만 · 달러 환산' : '일본 · 달러 환산'}
                            </span>
                          ) : null}
                        </div>
                        <div className="mt-0.5 truncate text-[12px] text-[var(--text-secondary)]">
                          {r.name}
                        </div>
                      </Link>

                      <button
                        type="button"
                        onClick={() => toggleWatchSymbol(r.symbol)}
                        aria-label={isWatched ? `${r.symbol} 관심 해제` : `${r.symbol} 관심 등록`}
                        className="inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded border-0 bg-transparent text-[var(--text-muted)] hover:bg-[var(--bg-subtle)]"
                      >
                        <Star
                          className={`h-3.5 w-3.5 ${
                            isWatched ? 'fill-[var(--status-warn)] text-[var(--status-warn)]' : ''
                          }`}
                        />
                      </button>
                    </div>

                    <Link
                      to={`/stock/${encodeURIComponent(r.symbol)}`}
                      className="flex items-baseline justify-between gap-2 no-underline"
                    >
                      <span className="kpi-num text-[15px] font-bold text-[var(--text-primary)]">
                        {formatPrice(r.price, r.market)}
                      </span>
                      <SignedPctText value={r.ret1d} className="text-[13px] font-bold" />
                    </Link>

                    <div className="flex flex-wrap items-center justify-between gap-1.5 border-t border-[var(--border-subtle)]/70 pt-2 text-[10.5px] text-[var(--text-muted)]">
                      <div className="flex flex-wrap items-center gap-1">
                        <span>{r.asOf}{r.asOf < sessions[r.market] ? ' · 지연' : ''}</span>
                        {earn ? (
                          <StatusBadge tone="warn" className="px-1.5 py-0 text-[10px]">
                            <CalendarClock className="h-2.5 w-2.5" />
                            실적 {earn.dday}
                          </StatusBadge>
                        ) : null}
                        {r.vs50 !== null ? (
                          <span className="tabular">
                            50일 {r.vs50 >= 0 ? '↑' : '↓'}
                          </span>
                        ) : null}
                        {r.rankPercentile !== null ? (
                          <span className="tabular font-medium text-[var(--text-secondary)]">
                            · 상위 {Math.max(1, 100 - Math.round(r.rankPercentile))}%
                          </span>
                        ) : null}
                      </div>
                      <span className="tabular font-mono text-[10px]">
                        {formatCompactMoney(r.mcap, r.market === 'KR' ? 'KRW' : 'USD')}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            {filtered.length > limit ? (
              <div className="mt-4 text-center">
                <button
                  type="button"
                  onClick={() => setLimit(n => n + 72)}
                  className="cursor-pointer rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 py-2 text-[12.5px] font-semibold text-[var(--text-primary)] hover:border-[var(--accent)] hover:text-[var(--accent)]"
                >
                  더 보기 ({Math.min(limit + 72, filtered.length)}종목까지 펼치기)
                </button>
              </div>
            ) : null}
          </>
        )}
      </section>
    </div>
  );
}
