import type { ColumnDef } from '@tanstack/react-table';
import { Star } from 'lucide-react';
import type { RowEvaluation, ScreenerStockRow } from '@aio/contracts';
import { Range52Bar } from '@/components/charts/MiniBarCharts';
import { SignedPctText, StatusBadge } from '@/components/StatusBadge';
import { formatPct, formatPrice } from '@/lib/format';

export type DiffFilter = 'all' | 'entered' | 'left' | 'unknown' | 'pass';
export type RowDiffTag = 'entered' | 'left' | 'to_unknown' | 'kept_pass' | 'other';

export interface JoinedScreenerRow {
  readonly stock: ScreenerStockRow;
  readonly evaluation: RowEvaluation;
  readonly diffTag: RowDiffTag;
  readonly diffReason: string | null;
}

export const PRESET_GUIDE_KO: Readonly<Record<string, string>> = {
  'preset-balanced-top': '추세·모멘텀·수익성·저변동을 종합한 팩터 상위권 종목을 고릅니다. 특정 지표 하나에 치우치지 않은 후보를 먼저 훑어볼 때 적합합니다.',
  'preset-trend-breakout': '50·200일선 위에서 52주 고점권(75%+)에 근접했고 과열(RSI 75)이 지나치지 않은 추세 강세 종목을 추립니다.',
  'preset-tight-leader': '50·200일선 정배열 위에서 52주 범위 상단 90% 이상에 밀착하고 최근 1개월 상승 흐름을 유지하는 핵심 주도주를 추립니다.',
  'preset-multi-rs-leader': '1개월(0%+)·3개월(10%+)·12개월(15%+) 다중 기간 상대강도가 모두 양호하면서 50·200일선 위에 있는 강세 리더군입니다. 수익성 폭(영업흑자 비중)과 함께 점검하세요.',
  'preset-quality-profit': '순이익률 15%+, 자기자본이익률(ROE) 15%+, 매출 성장 5%+를 모두 충족하는 수익성·자본효율 우수 기업군입니다.',
  'preset-value': 'P/E 1~18배·순이익률 10%+이면서 장기 추세(200일선 -15% 이상)에서 과도하게 이탈하지 않은 저평가 후보를 점검합니다.',
};

export const FULL_GRID_COLS =
  'grid-cols-[34px_32px_minmax(168px,1.5fr)_84px_72px_70px_70px_72px_102px_56px_64px_82px_84px_74px]';

// Smart compact column layout when the right Evidence Inspector is open (keeps 백분위 & 상태 always visible!)
export const SPLIT_GRID_COLS =
  'grid-cols-[32px_28px_minmax(146px,1.4fr)_82px_68px_68px_98px_82px_72px] 2xl:grid-cols-[34px_32px_minmax(168px,1.5fr)_84px_72px_70px_70px_72px_102px_56px_64px_82px_84px_74px]';

export const SECONDARY_COL_IDS = new Set(['ret1m', 'ret3m', 'rsi', 'pe', 'opMargin']);

interface BuildColumnsOptions {
  readonly watchedSet: ReadonlySet<string>;
  readonly heldSet?: ReadonlySet<string>;
  readonly compareSymbols: readonly string[];
  readonly comparable: boolean;
  readonly onToggleWatch: (symbol: string) => void;
  readonly onToggleCompare: (symbol: string) => void;
}

export function buildScreenerColumns({
  watchedSet,
  heldSet,
  compareSymbols,
  comparable,
  onToggleWatch,
  onToggleCompare,
}: BuildColumnsOptions): ColumnDef<JoinedScreenerRow>[] {
  return [
    {
      id: 'watch',
      header: () => <span className="sr-only">관심</span>,
      enableSorting: false,
      cell: ({ row }) => {
        const sym = row.original.stock.symbol;
        const active = watchedSet.has(sym);
        return (
          <button
            type="button"
            aria-label={active ? `${sym} 관심 해제` : `${sym} 관심 등록`}
            onClick={(e) => {
              e.stopPropagation();
              onToggleWatch(sym);
            }}
            className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded border-0 bg-transparent text-[var(--text-muted)] hover:text-[var(--status-warn)]"
          >
            <Star className={`h-3.5 w-3.5 ${active ? 'fill-[var(--status-warn)] text-[var(--status-warn)]' : ''}`} />
          </button>
        );
      },
    },
    {
      id: 'compare',
      header: () => <span className="sr-only">비교</span>,
      enableSorting: false,
      cell: ({ row }) => {
        const sym = row.original.stock.symbol;
        const checked = compareSymbols.includes(sym);
        return (
          <input
            type="checkbox"
            checked={checked}
            aria-label={`${sym} 비교함 담기`}
            onClick={(e) => e.stopPropagation()}
            onChange={() => onToggleCompare(sym)}
            className="h-3.5 w-3.5 cursor-pointer accent-[var(--accent)]"
          />
        );
      },
    },
    {
      id: 'symbol',
      accessorFn: (r) => r.stock.symbol,
      header: '종목',
      cell: ({ row }) => {
        const isHeld = heldSet?.has(row.original.stock.symbol.toUpperCase()) ?? false;
        return (
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="font-mono text-[12.5px] font-bold text-[var(--text-primary)]">
                {row.original.stock.symbol}
              </span>
              {isHeld ? (
                <span className="shrink-0 rounded-[4px] bg-[var(--accent-soft)] px-1 py-0 text-[9.5px] font-bold text-[var(--accent)]">
                  보유
                </span>
              ) : null}
              {row.original.stock.cautionFlags.length > 0 ? (
                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--status-warn)]" title="주의 표시 있음" />
              ) : null}
            </div>
            {row.original.stock.name && row.original.stock.name !== row.original.stock.symbol ? (
              <div className="truncate text-[11px] text-[var(--text-secondary)]">{row.original.stock.name}</div>
            ) : null}
          </div>
        );
      },
    },
    {
      id: 'price',
      accessorFn: (r) => r.stock.price ?? -Infinity,
      header: '종가',
      cell: ({ row }) => (
        <span className="tabular text-[13px] font-medium text-[var(--text-primary)]">
          {formatPrice(row.original.stock.price, row.original.stock.market)}
        </span>
      ),
    },
    {
      id: 'ret1d',
      accessorFn: (r) => r.stock.ret1d ?? -Infinity,
      header: '1D',
      cell: ({ row }) => <SignedPctText value={row.original.stock.ret1d} className="text-[12px]" />,
    },
    {
      id: 'ret1m',
      accessorFn: (r) => r.stock.ret1m ?? -Infinity,
      header: '1M',
      cell: ({ row }) => <SignedPctText value={row.original.stock.ret1m} decimals={1} className="text-[12px]" />,
    },
    {
      id: 'ret3m',
      accessorFn: (r) => r.stock.ret3m ?? -Infinity,
      header: '3M',
      cell: ({ row }) => <SignedPctText value={row.original.stock.ret3m} decimals={1} className="text-[12px]" />,
    },
    {
      id: 'vs50',
      accessorFn: (r) => r.stock.vs50 ?? -Infinity,
      header: '50일선',
      cell: ({ row }) => <SignedPctText value={row.original.stock.vs50} decimals={1} className="text-[12px]" />,
    },
    {
      id: 'range52',
      accessorFn: (r) => r.stock.range52 ?? -Infinity,
      header: '52주 위치',
      cell: ({ row }) => <Range52Bar value={row.original.stock.range52} />,
    },
    {
      id: 'rsi',
      accessorFn: (r) => r.stock.rsi ?? -Infinity,
      header: 'RSI',
      cell: ({ row }) => {
        const rsi = row.original.stock.rsi;
        return (
          <span
            className={`tabular text-[12px] ${
              rsi !== null && rsi >= 70
                ? 'font-semibold text-[var(--status-warn)]'
                : rsi !== null && rsi <= 30
                  ? 'font-semibold text-[var(--accent)]'
                  : 'text-[var(--text-primary)]'
            }`}
          >
            {rsi !== null ? Math.round(rsi) : '—'}
          </span>
        );
      },
    },
    {
      id: 'pe',
      accessorFn: (r) => r.stock.pe ?? r.stock.fpe ?? Infinity,
      header: 'P/E',
      cell: ({ row }) => {
        const val = row.original.stock.pe ?? row.original.stock.fpe;
        return (
          <span
            className="tabular text-[12px] text-[var(--text-primary)]"
            title={row.original.stock.pe !== null ? '후행 P/E' : row.original.stock.fpe !== null ? '선행 P/E' : undefined}
          >
            {val !== null ? `${val.toFixed(1)}x` : '—'}
          </span>
        );
      },
    },
    {
      id: 'opMargin',
      accessorFn: (r) => r.stock.opMargin ?? -Infinity,
      header: '영업이익률',
      cell: ({ row }) => (
        <span className="tabular text-[12px] text-[var(--text-primary)]">
          {formatPct(row.original.stock.opMargin, 1)}
        </span>
      ),
    },
    {
      id: 'rankPercentile',
      accessorFn: (r) => r.stock.rankPercentile ?? -Infinity,
      header: '백분위',
      cell: ({ row }) => {
        const p = row.original.stock.rankPercentile;
        if (p === null) return <span className="text-[12px] text-[var(--text-muted)]">—</span>;
        return (
          <div className="flex items-center gap-1.5">
            <div className="h-1.5 w-10 overflow-hidden rounded-full bg-[var(--bg-subtle)]">
              <div
                className="h-full rounded-full bg-[var(--accent)] opacity-85"
                style={{ width: `${Math.max(0, Math.min(100, p))}%` }}
              />
            </div>
            <span className="tabular w-6 text-right text-[12px] font-semibold text-[var(--text-primary)]">
              {Math.round(p)}
            </span>
          </div>
        );
      },
    },
    {
      id: 'diff',
      accessorFn: (r) =>
        r.diffTag === 'entered' ? 3 : r.diffTag === 'left' ? 2 : r.evaluation.state === 'unknown' ? 1 : 0,
      header: '상태',
      cell: ({ row }) => {
        const { diffTag, evaluation } = row.original;
        if (diffTag === 'entered') return <StatusBadge tone="good" className="px-1.5 py-0 text-[11px]">신규</StatusBadge>;
        if (diffTag === 'left') return <StatusBadge tone="bad" className="px-1.5 py-0 text-[11px]">이탈</StatusBadge>;
        if (evaluation.state === 'unknown') return <StatusBadge tone="muted" className="px-1.5 py-0 text-[11px]">자료부족</StatusBadge>;
        if (evaluation.state === 'fail') return <StatusBadge tone="bad" className="px-1.5 py-0 text-[11px]">제외</StatusBadge>;
        if (!comparable) return <StatusBadge tone="good" className="px-1.5 py-0 text-[11px]">통과</StatusBadge>;
        return <StatusBadge tone="muted" className="px-1.5 py-0 text-[11px]">유지</StatusBadge>;
      },
    },
  ];
}
