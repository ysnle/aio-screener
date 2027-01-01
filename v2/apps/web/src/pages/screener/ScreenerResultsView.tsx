import { useRef } from 'react';
import { Link } from 'react-router-dom';
import { flexRender, type Row, type SortingState, type Table } from '@tanstack/react-table';
import { useVirtualizer } from '@tanstack/react-virtual';
import { ArrowDown, ArrowUp, Star } from 'lucide-react';
import type { ScreenerSnapshot, ScreenerStockRow } from '@aio/contracts';
import { axisStateToTone, SignedPctText, StatusBadge } from '@/components/StatusBadge';
import { formatPrice } from '@/lib/format';
import {
  FULL_GRID_COLS,
  SECONDARY_COL_IDS,
  SPLIT_GRID_COLS,
  type JoinedScreenerRow,
} from './screener-columns';

interface ScreenerResultsViewProps {
  readonly table: Table<JoinedScreenerRow>;
  readonly tableRows: readonly Row<JoinedScreenerRow>[];
  readonly sorting: SortingState;
  readonly onSortingChange: (next: SortingState) => void;
  readonly selectedSymbol: string | null;
  readonly hasSelectedEntry: boolean;
  readonly onSelectSymbol: (symbol: string) => void;
  readonly watchedSet: ReadonlySet<string>;
  readonly heldSet: ReadonlySet<string>;
  readonly compareSymbols: readonly string[];
  readonly onToggleWatch: (symbol: string) => void;
  readonly onToggleCompare: (symbol: string) => void;
  readonly hiddenSearchMatches: readonly ScreenerStockRow[];
  readonly searchText: string;
  readonly definitionName: string;
  readonly onResetPresetFilters: () => void;
}

export function ScreenerResultsView({
  table,
  tableRows,
  sorting,
  onSortingChange,
  selectedSymbol,
  hasSelectedEntry,
  onSelectSymbol,
  watchedSet,
  heldSet,
  compareSymbols,
  onToggleWatch,
  onToggleCompare,
  hiddenSearchMatches,
  searchText,
  definitionName,
  onResetPresetFilters,
}: ScreenerResultsViewProps) {
  const parentRef = useRef<HTMLDivElement | null>(null);
  const mobileParentRef = useRef<HTMLDivElement | null>(null);

  const rowVirtualizer = useVirtualizer({
    count: tableRows.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 45,
    overscan: 14,
  });

  const mobileCardVirtualizer = useVirtualizer({
    count: tableRows.length,
    getScrollElement: () => mobileParentRef.current,
    estimateSize: () => 96,
    overscan: 10,
  });

  const gridColsClass = hasSelectedEntry ? SPLIT_GRID_COLS : FULL_GRID_COLS;
  const minTableWClass = hasSelectedEntry ? 'min-w-[680px] 2xl:min-w-[1060px]' : 'min-w-[1060px]';

  return (
    <>
      {/* Mobile Virtualized Card List (< 768px — zero horizontal scroll, 1-tap inspector) */}
      <div className="flex min-h-0 flex-1 flex-col md:hidden">
        <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)]/70 px-3 py-1.5 text-[11.5px]">
          <span className="tabular font-medium text-[var(--text-secondary)]">
            표시 <strong className="text-[var(--text-primary)]">{tableRows.length}</strong>종목
          </span>
          <label className="inline-flex items-center gap-1.5 text-[var(--text-secondary)]">
            <span>정렬</span>
            <select
              aria-label="모바일 정렬 기준"
              value={sorting[0]?.id ?? 'rankPercentile'}
              onChange={(e) => onSortingChange([{ id: e.target.value, desc: true }])}
              className="h-7 rounded border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 text-[11.5px] font-semibold text-[var(--text-primary)]"
            >
              <option value="rankPercentile">팩터 백분위</option>
              <option value="ret1d">1D 등락률</option>
              <option value="ret1m">1개월 등락률</option>
              <option value="ret3m">3개월 등락률</option>
              <option value="vs50">50일선 괴리</option>
              <option value="rsi">RSI(14)</option>
              <option value="opMargin">영업이익률</option>
            </select>
          </label>
        </div>

        <div
          ref={mobileParentRef}
          className="aio-scroll min-h-0 flex-1 overflow-y-auto px-2.5 py-2"
          role="list"
          aria-label="모바일 스크리너 종목 목록"
        >
          {tableRows.length === 0 ? (
            <div className="p-8 text-center text-[13px] text-[var(--text-secondary)]">
              현재 조건·필터에 해당하는 종목이 없습니다.
            </div>
          ) : (
            <div className="relative" style={{ height: `${mobileCardVirtualizer.getTotalSize()}px` }}>
              {mobileCardVirtualizer.getVirtualItems().map((vRow) => {
                const row = tableRows[vRow.index];
                if (!row) return null;
                const st = row.original.stock;
                const ev = row.original.evaluation;
                const isSelected = selectedSymbol === st.symbol;
                const isWatched = watchedSet.has(st.symbol.toUpperCase());
                const isCompared = compareSymbols.includes(st.symbol);
                return (
                  <div
                    key={`m-${row.id}`}
                    role="listitem"
                    style={{
                      position: 'absolute',
                      top: 0,
                      left: 0,
                      width: '100%',
                      height: `${vRow.size - 8}px`,
                      transform: `translateY(${vRow.start}px)`,
                    }}
                    onClick={() => onSelectSymbol(st.symbol)}
                    className={`flex cursor-pointer flex-col justify-between rounded-[var(--radius-control)] border px-3 py-2 transition-colors ${
                      isSelected
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)]/50'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] active:bg-[var(--bg-subtle)]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <button
                          type="button"
                          aria-label={isWatched ? `${st.symbol} 관심 해제` : `${st.symbol} 관심 등록`}
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleWatch(st.symbol);
                          }}
                          className="inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded border-0 bg-transparent text-[var(--text-muted)]"
                        >
                          <Star
                            className={`h-4 w-4 ${isWatched ? 'fill-[var(--status-warn)] text-[var(--status-warn)]' : ''}`}
                          />
                        </button>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono text-[14px] font-bold text-[var(--text-primary)]">
                              {st.symbol}
                            </span>
                            {heldSet.has(st.symbol.toUpperCase()) ? (
                              <span className="rounded bg-[var(--accent-soft)] px-1 py-0 text-[9.5px] font-bold text-[var(--accent)]">
                                보유
                              </span>
                            ) : null}
                            <StatusBadge tone={axisStateToTone(ev.state)} className="px-1.5 py-0 text-[9.5px]">
                              {ev.state === 'pass' ? '통과' : ev.state === 'fail' ? '제외' : '부족'}
                            </StatusBadge>
                          </div>
                          <div className="truncate text-[11.5px] text-[var(--text-secondary)]">
                            {st.name}
                          </div>
                        </div>
                      </div>

                      <div className="shrink-0 text-right tabular">
                        <div className="text-[13.5px] font-bold text-[var(--text-primary)]">
                          {formatPrice(st.price, st.market)}
                        </div>
                        <SignedPctText value={st.ret1d} className="text-[12px] font-semibold" />
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 border-t border-[var(--border-subtle)]/70 pt-1.5 text-[11px] tabular text-[var(--text-secondary)]">
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                        <span>
                          50일 <SignedPctText value={st.vs50} decimals={1} className="text-[11px]" />
                        </span>
                        <span>RSI {st.rsi !== null ? Math.round(st.rsi) : '—'}</span>
                        <span className="font-semibold text-[var(--text-primary)]">
                          팩터 {st.rankPercentile !== null ? `${Math.round(st.rankPercentile)}%` : '—'}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleCompare(st.symbol);
                        }}
                        className={`shrink-0 cursor-pointer rounded border px-1.5 py-0.5 text-[10.5px] font-semibold ${
                          isCompared
                            ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-secondary)]'
                        }`}
                      >
                        {isCompared ? '비교중' : '+비교'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Tablet & Desktop Virtualized Table (>= 768px) */}
      <div
        ref={parentRef}
        className="aio-scroll hidden min-h-0 flex-1 overflow-auto md:block"
        role="table"
        aria-label="스크리너 결과 표"
      >
        <div className={minTableWClass}>
          {/* Sticky Header — crisp nowrap headers, active sort arrow ONLY */}
          <div
            role="row"
            className={`sticky top-0 z-10 grid ${gridColsClass} items-center border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2 py-2 text-[11.5px] font-semibold text-[var(--text-secondary)]`}
          >
            {table.getHeaderGroups()[0]?.headers.map((header) => {
              const canSort = header.column.getCanSort();
              const sorted = header.column.getIsSorted();
              const isNumeric = !['watch', 'compare', 'symbol', 'diff'].includes(header.id);
              const hiddenOnSplit = hasSelectedEntry && SECONDARY_COL_IDS.has(header.id);
              return (
                <div
                  key={header.id}
                  role="columnheader"
                  className={`whitespace-nowrap px-1 ${isNumeric ? 'text-right' : 'text-left'} ${
                    hiddenOnSplit ? 'hidden 2xl:block' : ''
                  }`}
                >
                  {canSort ? (
                    <button
                      type="button"
                      onClick={header.column.getToggleSortingHandler()}
                      className={`group inline-flex cursor-pointer items-center gap-0.5 whitespace-nowrap border-0 bg-transparent p-0 text-[11.5px] font-semibold ${
                        sorted ? 'text-[var(--accent)]' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <span>{flexRender(header.column.columnDef.header, header.getContext())}</span>
                      {sorted === 'asc' ? (
                        <ArrowUp className="h-3 w-3 shrink-0 text-[var(--accent)]" aria-hidden="true" />
                      ) : sorted === 'desc' ? (
                        <ArrowDown className="h-3 w-3 shrink-0 text-[var(--accent)]" aria-hidden="true" />
                      ) : (
                        <ArrowDown className="h-3 w-3 shrink-0 opacity-0 transition-opacity group-hover:opacity-35" aria-hidden="true" />
                      )}
                    </button>
                  ) : (
                    flexRender(header.column.columnDef.header, header.getContext())
                  )}
                </div>
              );
            })}
          </div>

          {/* Virtual Rows */}
          {tableRows.length === 0 ? (
            <div className="mx-auto max-w-[560px] p-10 text-center text-[13px] text-[var(--text-secondary)]">
              <p className="m-0 font-semibold text-[var(--text-primary)]">
                현재 조건·필터에 해당하는 종목이 없습니다.
              </p>
              {hiddenSearchMatches.length > 0 ? (
                <div className="mt-4 space-y-2.5 text-left">
                  <p className="m-0 text-center text-[12px] text-[var(--text-muted)]">
                    검색어 <strong>&ldquo;{searchText.trim()}&rdquo;</strong>에 일치하는 종목이 현재 &lsquo;{definitionName}&rsquo; 조건에서 제외되었습니다.
                  </p>
                  <div className="divide-y divide-[var(--border-subtle)] rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/40">
                    {hiddenSearchMatches.map((m) => (
                      <div key={m.symbol} className="flex items-center justify-between gap-3 px-3 py-2">
                        <div className="min-w-0">
                          <span className="font-mono font-bold text-[var(--text-primary)]">{m.symbol}</span>
                          {m.name && m.name !== m.symbol ? (
                            <span className="ml-2 text-[12px] text-[var(--text-secondary)]">{m.name}</span>
                          ) : null}
                          <div className="mt-0.5 text-[11px] text-[var(--text-muted)] tabular">
                            50일선 {m.vs50 !== null ? `${m.vs50 > 0 ? '+' : ''}${m.vs50.toFixed(1)}%` : '—'} · 팩터 백분위{' '}
                            {m.rankPercentile !== null ? `${Math.round(m.rankPercentile)}` : '자료부족'}
                          </div>
                        </div>
                        <Link
                          to={`/stock/${encodeURIComponent(m.symbol)}`}
                          className="shrink-0 rounded-[var(--radius-control)] border border-[var(--accent)] bg-[var(--accent-soft)] px-2.5 py-1 text-[11.5px] font-semibold text-[var(--accent)] no-underline hover:opacity-90"
                        >
                          종목 상세 →
                        </Link>
                      </div>
                    ))}
                  </div>
                  <div className="pt-1 text-center">
                    <button
                      type="button"
                      onClick={onResetPresetFilters}
                      className="cursor-pointer rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-[12px] font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
                    >
                      프리셋 조건 해제하고 전체에서 보기
                    </button>
                  </div>
                </div>
              ) : null}
            </div>
          ) : (
            <div className="relative" style={{ height: `${rowVirtualizer.getTotalSize()}px` }}>
              {rowVirtualizer.getVirtualItems().map((vRow) => {
                const row = tableRows[vRow.index];
                if (!row) return null;
                const isSelected = selectedSymbol === row.original.stock.symbol;
                return (
                  <div
                    key={row.id}
                    role="row"
                    tabIndex={0}
                    onClick={() => onSelectSymbol(row.original.stock.symbol)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onSelectSymbol(row.original.stock.symbol);
                      }
                    }}
                    className={`absolute left-0 right-0 grid ${gridColsClass} cursor-pointer items-center border-b border-[var(--border-subtle)] px-2 text-[13px] transition-colors ${
                      isSelected ? 'bg-[var(--accent-soft)]' : 'hover:bg-[var(--bg-subtle)]'
                    }`}
                    style={{
                      height: `${vRow.size}px`,
                      transform: `translateY(${vRow.start}px)`,
                    }}
                  >
                    {row.getVisibleCells().map((cell) => {
                      const isNumeric = !['watch', 'compare', 'symbol', 'diff'].includes(cell.column.id);
                      const hiddenOnSplit = hasSelectedEntry && SECONDARY_COL_IDS.has(cell.column.id);
                      return (
                        <div
                          key={cell.id}
                          role="cell"
                          className={`px-1 ${isNumeric ? 'flex justify-end text-right' : 'min-w-0'} ${
                            hiddenOnSplit ? 'hidden 2xl:flex' : ''
                          }`}
                        >
                          {flexRender(cell.column.columnDef.cell, cell.getContext())}
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </>
  );
}

interface ScreenerExtendedNoticesProps {
  readonly core: ScreenerSnapshot;
  readonly short: NonNullable<ScreenerSnapshot['shortHistories']>;
  readonly halts: readonly { readonly symbol: string }[];
  readonly notices: ScreenerSnapshot['tradingHalts'];
}

export function ScreenerExtendedNotices({
  core,
  short,
  halts,
  notices,
}: ScreenerExtendedNoticesProps) {
  return (
    <details className="border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 text-[13px] text-[var(--text-secondary)]">
      <summary className="cursor-pointer py-3">
        미국 확장 종목 · 이력 부족 {short.length}개
        {notices
          ? ' · 거래정지 공시 ' + halts.length + '개' + (notices.retained ? ' (확인 지연)' : '')
          : notices === null
            ? ' · 정지 공시 확인 불가'
            : ''}
      </summary>
      <div className="max-h-64 overflow-y-auto pb-4">
        {halts.length > 0 && (
          <>
            <p>나스닥 거래정지 목록에 재개일이 없어 가격 지표에서 제외했습니다. · {notices?.checkedAt.slice(0, 10)} 확인</p>
            <div className="my-3 flex flex-wrap gap-2">
              {halts.map((item) => (
                <Link
                  key={item.symbol}
                  className="rounded-lg border border-[var(--border-subtle)] px-3 py-2 text-[var(--text-primary)] hover:underline"
                  to={'/stock/' + encodeURIComponent(item.symbol)}
                >
                  {item.symbol}
                </Link>
              ))}
            </div>
          </>
        )}
        {short.length > 0 && (
          <>
            <p>가격 지표에는 종가가 최소 30거래일분 필요합니다. 각 종목의 마지막 종가 기준일을 표시합니다.</p>
            <ul className="my-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {short.map((item) => (
                <li key={item.symbol}>
                  <Link
                    className="flex items-center justify-between gap-3 rounded-lg px-3 py-2 tabular-nums hover:underline"
                    to={'/stock/' + encodeURIComponent(item.symbol)}
                  >
                    <strong className="text-[var(--text-primary)]">{item.symbol}</strong>
                    <span>
                      {item.sessions}거래일 · {item.through}
                      {item.through < core.asOf ? ' · 지연' : ''}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </details>
  );
}
