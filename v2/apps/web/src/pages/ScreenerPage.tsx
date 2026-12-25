import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type SortingState,
} from '@tanstack/react-table';
import { useVirtualizer } from '@tanstack/react-virtual';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  CheckCircle2,
  GitCompareArrows,
  HelpCircle,
  Plus,
  Search,
  SlidersHorizontal,
  Sparkles,
  Star,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import type {
  AdmissionState,
  ColumnarHistory,
  DailyBrief,
  IsoDay,
  MarketCode,
  RowEvaluation,
  ScreenDefinition,
  ScreenerSnapshot,
  ScreenerStockRow,
} from '@aio/contracts';
import {
  buildScreenerTrendOverview,
  buildStockTrendRead,
  diffScreenRuns,
  runScreen,
} from '@aio/domain';
import type { DataResource } from '@/data/hooks';
import { DataBoundary } from '@/components/DataBoundary';
import { FactorBar, Range52Bar } from '@/components/charts/MiniBarCharts';
import {
  ScreenerTrendOverviewPanel,
  StockTrendInspectorSection,
} from '@/components/charts/ScreenerTrendPanel';
import { axisStateToTone, SignedPctText, StatusBadge } from '@/components/StatusBadge';
import {
  CAUTION_FLAG_DESC_KO,
  CAUTION_FLAG_KO,
  DIFF_WHY_KO,
  FACTOR_NAME_KO,
  formatCompactMoney,
  formatNumber,
  formatPct,
  formatPrice,
  formatShortDate,
  sectorLabelKo,
  themeLabelKo,
} from '@/lib/format';
import {
  buildAstFromRangeRules,
  compileKoreanQueryToRules,
  DEFAULT_PRESETS,
  describeConditionNode,
  extractRangeRules,
  SCREENER_FIELDS,
  type EditableRangeRule,
} from '@/lib/screener-presets';
import { useVaultStore } from '@/store/vault';

type DiffFilter = 'all' | 'entered' | 'left' | 'unknown' | 'pass';
type RowDiffTag = 'entered' | 'left' | 'to_unknown' | 'kept_pass' | 'other';

interface JoinedScreenerRow {
  readonly stock: ScreenerStockRow;
  readonly evaluation: RowEvaluation;
  readonly diffTag: RowDiffTag;
  readonly diffReason: string | null;
}

interface ScreenerPageProps {
  readonly krSession: IsoDay | null;
  readonly screenerResource: DataResource<{ readonly core: ScreenerSnapshot; readonly prev: ScreenerSnapshot | null; readonly prevKr: ScreenerSnapshot | null }>;
  readonly historyResource?: DataResource<ColumnarHistory>;
  readonly briefResource?: DataResource<DailyBrief>;
  readonly onAskAi?: (section?: string, prompt?: string) => void;
}

const PRESET_GUIDE_KO: Readonly<Record<string, string>> = {
  'preset-balanced-top': '추세·모멘텀·수익성·저변동을 종합한 팩터 상위권 종목을 고릅니다. 특정 지표 하나에 치우치지 않은 후보를 먼저 훑어볼 때 적합합니다.',
  'preset-trend-breakout': '50·200일선 위에서 52주 고점권(75%+)에 근접했고 과열(RSI 75)이 지나치지 않은 추세 강세 종목을 추립니다.',
  'preset-quality-profit': '순이익률 15%+, 자기자본이익률(ROE) 15%+, 매출 성장 5%+를 모두 충족하는 수익성·자본효율 우수 기업군입니다.',
  'preset-value': 'P/E 1~18배·순이익률 10%+이면서 장기 추세(200일선 -15% 이상)에서 과도하게 이탈하지 않은 저평가 후보를 점검합니다.',
};

const FULL_GRID_COLS =
  'grid-cols-[34px_32px_minmax(168px,1.5fr)_84px_72px_70px_70px_72px_102px_56px_64px_82px_84px_74px]';

// Smart compact column layout when the right Evidence Inspector is open (keeps 백분위 & 상태 always visible!)
const SPLIT_GRID_COLS =
  'grid-cols-[32px_28px_minmax(146px,1.4fr)_82px_68px_68px_98px_82px_72px] 2xl:grid-cols-[34px_32px_minmax(168px,1.5fr)_84px_72px_70px_70px_72px_102px_56px_64px_82px_84px_74px]';

const SECONDARY_COL_IDS = new Set(['ret1m', 'ret3m', 'rsi', 'pe', 'opMargin']);

export function ScreenerPage({ krSession, onAskAi, screenerResource, historyResource, briefResource }: ScreenerPageProps) {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const watchlists = useVaultStore((s) => s.watchlists);
  const toggleWatchSymbol = useVaultStore((s) => s.toggleWatchSymbol);
  const compareSymbols = useVaultStore((s) => s.compareSymbols);
  const toggleCompareSymbol = useVaultStore((s) => s.toggleCompareSymbol);
  const removeCompareSymbol = useVaultStore((s) => s.removeCompareSymbol);
  const clearCompareSymbols = useVaultStore((s) => s.clearCompareSymbols);
  const saveScreen = useVaultStore((s) => s.saveScreen);

  const market: MarketCode = searchParams.get('market') === 'KR' ? 'KR' : 'US';
  const [activePresetId, setActivePresetId] = useState<string>(
    searchParams.get('preset') ?? DEFAULT_PRESETS[0]!.screenId,
  );
  const [rules, setRules] = useState<EditableRangeRule[]>(() => {
    const found =
      DEFAULT_PRESETS.find((p) => p.screenId === (searchParams.get('preset') ?? DEFAULT_PRESETS[0]!.screenId)) ??
      DEFAULT_PRESETS[0]!;
    return extractRangeRules(found.filtersAST);
  });
  const [nullPolicy, setNullPolicy] = useState<'unknown' | 'reject'>('unknown');
  const [nlQuery, setNlQuery] = useState('');
  const [nlChips, setNlChips] = useState<string[]>([]);
  const [nlUnmatched, setNlUnmatched] = useState<string[]>([]);
  const [searchText, setSearchText] = useState('');
  const deferredSearchText = useDeferredValue(searchText);
  const [sectorFilter, setSectorFilter] = useState('ALL');
  const [themeFilter, setThemeFilter] = useState('ALL');
  const [requestedDiff, setDiffFilter] = useState<DiffFilter>(() => {
    const d = searchParams.get('diff');
    if (d === 'entered' || d === 'left' || d === 'unknown' || d === 'pass') return d;
    return 'all';
  });

  const [builderOpen, setBuilderOpen] = useState(false);
  const [compareOpen, setCompareOpen] = useState(false);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [trendCollapsed, setTrendCollapsed] = useState<boolean>(
    () => typeof window !== 'undefined' && window.innerWidth < 1024,
  );
  const [selectedSymbol, setSelectedSymbol] = useState<string | null>(null);
  const [sorting, setSorting] = useState<SortingState>([{ id: 'rankPercentile', desc: true }]);

  const parentRef = useRef<HTMLDivElement | null>(null);
  const mobileParentRef = useRef<HTMLDivElement | null>(null);

  const watchedSet = useMemo(() => {
    const s = new Set<string>();
    for (const w of watchlists) {
      for (const sym of w.symbols) s.add(sym.toUpperCase());
    }
    return s;
  }, [watchlists]);

  const activePreset = useMemo(
    () => DEFAULT_PRESETS.find((p) => p.screenId === activePresetId) ?? DEFAULT_PRESETS[0]!,
    [activePresetId],
  );

  const definition = useMemo<ScreenDefinition>(
    () => ({
      screenId: activePresetId,
      version: 1,
      name: activePreset.name,
      market,
      nullPolicy,
      filtersAST: buildAstFromRangeRules(rules),
      ranking: activePreset.ranking,
    }),
    [activePreset.name, activePreset.ranking, activePresetId, market, nullPolicy, rules],
  );

  const applyPreset = (preset: ScreenDefinition) => {
    setActivePresetId(preset.screenId);
    setRules(extractRangeRules(preset.filtersAST));
    setNlChips([]);
    setNlUnmatched([]);
    setDiffFilter('all');
  };

  const applyNaturalQuery = () => {
    const compiled = compileKoreanQueryToRules(nlQuery);
    setNlChips(compiled.chips);
    setNlUnmatched(compiled.unmatched);
    if (compiled.rules.length > 0) {
      setActivePresetId('custom-nl');
      setRules(compiled.rules);
    }
  };

  const core = screenerResource.data?.core ?? null;
  const prev = (market === 'KR' ? screenerResource.data?.prevKr : screenerResource.data?.prev) ?? null;

  const observedMarketDate = useMemo<IsoDay | null>(() => {
    if (!core) return null;
    if (market === 'US') return core.asOf;
    let latest: IsoDay | null = null;
    for (const r of core.rows) {
      if (r.market === 'KR' && (!latest || r.asOf > latest)) latest = r.asOf;
    }
    return latest;
  }, [core, market]);

  const marketDate = market === 'KR' ? (observedMarketDate ?? krSession) : core?.asOf;
  const krSessionLag = Boolean(market === 'KR' && krSession && marketDate && marketDate < krSession);
  const marketRows = useMemo(() => {
    if (!core || !marketDate) return [];
    const matching = core.rows.filter((r) => r.market === market);
    return matching.filter((row) => row.asOf === marketDate);
  }, [core, market, marketDate]);
  const held = (core?.rows.filter((row) => row.market === market).length ?? 0) - marketRows.length;

  const availableSectors = useMemo(
    () =>
      Array.from(
        new Set(marketRows.map((r) => r.sector).filter((s): s is string => typeof s === 'string' && s.length > 0)),
      ).sort(),
    [marketRows],
  );

  const availableThemes = useMemo(
    () =>
      Array.from(new Set(marketRows.flatMap((r) => r.themes).filter((t) => t.length > 0))).sort(),
    [marketRows],
  );

  const prevMarketRows = useMemo(() => {
    if (!prev) return [];
    return prev.rows.filter((r) => r.market === market);
  }, [market, prev]);

  const runResult = useMemo(() => {
    if (!core || !marketDate) return null;
    return runScreen({
      definition,
      rows: marketRows,
      snapshotId: core.snapshotId,
      market,
      asOf: marketDate,
      rankingIdentity: core.modelVersion,
    });
  }, [core, definition, market, marketRows, marketDate]);

  const diffResult = useMemo(() => {
    if (!runResult || !prev || prevMarketRows.length === 0) return null;
    const prevRun = runScreen({
      definition,
      rows: prevMarketRows,
      snapshotId: prev.snapshotId,
      market,
      asOf: prev.asOf,
      rankingIdentity: prev.modelVersion,
    });
    return diffScreenRuns(prevRun, runResult);
  }, [definition, market, prev, prevMarketRows, runResult]);

  const diffFilter = !diffResult?.comparable && (requestedDiff === 'entered' || requestedDiff === 'left') ? 'all' : requestedDiff;
  const joinedRows = useMemo<JoinedScreenerRow[]>(() => {
    if (!runResult) return [];
    const stockMap = new Map<string, ScreenerStockRow>();
    for (const r of marketRows) stockMap.set(r.symbol.toUpperCase(), r);

    const enteredMap = new Map<string, string | null>();
    const leftMap = new Map<string, string | null>();
    const unknownMap = new Map<string, string | null>();
    const keptSet = new Set<string>();
    if (diffResult && diffResult.comparable) {
      for (const e of diffResult.entered) enteredMap.set(e.symbol, e.reason);
      for (const l of diffResult.left) leftMap.set(l.symbol, l.reason);
      for (const u of diffResult.toUnknown) unknownMap.set(u.symbol, u.reason);
      for (const k of diffResult.kept) keptSet.add(k);
    }

    const q = deferredSearchText.trim().toLowerCase();
    const out: JoinedScreenerRow[] = [];
    for (const ev of runResult.evaluations) {
      const stock = stockMap.get(ev.symbol.toUpperCase());
      if (!stock) continue;
      if (sectorFilter !== 'ALL' && stock.sector !== sectorFilter) continue;
      if (themeFilter !== 'ALL' && !stock.themes.includes(themeFilter)) continue;
      if (
        q &&
        !stock.symbol.toLowerCase().includes(q) &&
        !stock.name.toLowerCase().includes(q) &&
        !(stock.sector ?? '').toLowerCase().includes(q)
      ) {
        continue;
      }

      let diffTag: RowDiffTag = 'other';
      let diffReason: string | null = null;
      if (enteredMap.has(ev.symbol)) {
        diffTag = 'entered';
        diffReason = enteredMap.get(ev.symbol) ?? null;
      } else if (leftMap.has(ev.symbol)) {
        diffTag = 'left';
        diffReason = leftMap.get(ev.symbol) ?? null;
      } else if (unknownMap.has(ev.symbol)) {
        diffTag = 'to_unknown';
        diffReason = unknownMap.get(ev.symbol) ?? null;
      } else if (keptSet.has(ev.symbol) && ev.state === 'pass') {
        diffTag = 'kept_pass';
      }

      if (diffFilter === 'entered' && diffTag !== 'entered') continue;
      if (diffFilter === 'left' && diffTag !== 'left') continue;
      if (diffFilter === 'unknown' && ev.state !== 'unknown') continue;
      if (diffFilter === 'pass' && ev.state !== 'pass') continue;
      if (diffFilter === 'all' && ev.state === 'fail' && rules.length > 0) {
        continue;
      }

      out.push({ stock, evaluation: ev, diffTag, diffReason });
    }
    return out;
  }, [deferredSearchText, diffFilter, diffResult, marketRows, rules.length, runResult, sectorFilter, themeFilter]);

  const selectedEntry = useMemo(
    () => (selectedSymbol ? joinedRows.find((r) => r.stock.symbol === selectedSymbol) ?? null : null),
    [joinedRows, selectedSymbol],
  );

  const prevStockMap = useMemo(() => {
    const map = new Map<string, ScreenerStockRow>();
    for (const r of prevMarketRows) map.set(r.symbol.toUpperCase(), r);
    return map;
  }, [prevMarketRows]);

  const trendOverview = useMemo(
    () =>
      buildScreenerTrendOverview({
        rows: joinedRows.map((r) => r.stock),
        market,
        history: historyResource?.data ?? null,
        marketBreadth: briefResource?.data?.marketBreadth ?? null,
        asOf: marketDate ?? null,
      }),
    [briefResource?.data?.marketBreadth, historyResource?.data, joinedRows, market, marketDate],
  );

  const selectedStockTrend = useMemo(() => {
    if (!selectedEntry) return null;
    const prevStock = prevStockMap.get(selectedEntry.stock.symbol.toUpperCase()) ?? null;
    const retDates = core?.retDatesByMarket?.[selectedEntry.stock.market] ?? null;
    return buildStockTrendRead({
      stock: selectedEntry.stock,
      prevStock,
      retDates,
    });
  }, [core?.retDatesByMarket, prevStockMap, selectedEntry]);

  useEffect(() => {
    const d = searchParams.get('diff');
    if (d === 'entered' || d === 'left' || d === 'unknown' || d === 'pass') {
      setDiffFilter(d);
    } else setDiffFilter('all');
  }, [searchParams]);

  const updateDiffFilter = (next: DiffFilter) => {
    setDiffFilter(next);
    const sp = new URLSearchParams(searchParams);
    if (next === 'all') sp.delete('diff');
    else sp.set('diff', next);
    setSearchParams(sp, { replace: true });
  };

  const columns = useMemo<ColumnDef<JoinedScreenerRow>[]>(
    () => [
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
                toggleWatchSymbol(sym);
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
              onChange={() => toggleCompareSymbol(sym)}
              className="h-3.5 w-3.5 cursor-pointer accent-[var(--accent)]"
            />
          );
        },
      },
      {
        id: 'symbol',
        accessorFn: (r) => r.stock.symbol,
        header: '종목',
        cell: ({ row }) => (
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="font-mono text-[12.5px] font-bold text-[var(--text-primary)]">
                {row.original.stock.symbol}
              </span>
              {row.original.stock.cautionFlags.length > 0 ? (
                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--status-warn)]" title="주의 표시 있음" />
              ) : null}
            </div>
            {row.original.stock.name && row.original.stock.name !== row.original.stock.symbol ? (
              <div className="truncate text-[11px] text-[var(--text-secondary)]">{row.original.stock.name}</div>
            ) : null}
          </div>
        ),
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
          if (!diffResult?.comparable) return <StatusBadge tone="good" className="px-1.5 py-0 text-[11px]">통과</StatusBadge>;
          return <StatusBadge tone="muted" className="px-1.5 py-0 text-[11px]">유지</StatusBadge>;
        },
      },
    ],
    [compareSymbols, diffResult?.comparable, toggleCompareSymbol, toggleWatchSymbol, watchedSet],
  );

  const table = useReactTable({
    data: joinedRows,
    columns,
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
  });

  const tableRows = table.getRowModel().rows;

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

  const hiddenSearchMatches = useMemo(() => {
    const q = deferredSearchText.trim().toLowerCase();
    if (!q || joinedRows.length > 0) return [];
    return marketRows
      .filter((s) => s.symbol.toLowerCase().includes(q) || s.name.toLowerCase().includes(q))
      .sort((a, b) => {
        const aExact = a.symbol.toLowerCase() === q ? 0 : a.symbol.toLowerCase().startsWith(q) ? 1 : 2;
        const bExact = b.symbol.toLowerCase() === q ? 0 : b.symbol.toLowerCase().startsWith(q) ? 1 : 2;
        return aExact - bExact;
      })
      .slice(0, 5);
  }, [joinedRows.length, marketRows, searchText]);

  useEffect(() => {
    if (!builderOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setBuilderOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [builderOpen]);

  const compareStocks = useMemo(() => {
    const all = core?.rows ?? [];
    return compareSymbols
      .map((sym) => all.find((r) => r.symbol === sym))
      .filter((r): r is ScreenerStockRow => Boolean(r));
  }, [compareSymbols, core?.rows]);

  const verdictIcon = (v: AdmissionState) => {
    if (v === 'pass') return <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[var(--status-good)]" />;
    if (v === 'fail') return <XCircle className="h-3.5 w-3.5 shrink-0 text-[var(--status-bad)]" />;
    return <HelpCircle className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />;
  };

  const gridColsClass = selectedEntry ? SPLIT_GRID_COLS : FULL_GRID_COLS;
  const minTableWClass = selectedEntry ? 'min-w-[680px] 2xl:min-w-[1060px]' : 'min-w-[1060px]';

  return (
    <div className="relative flex h-[calc(100dvh-var(--topbar-h))] max-md:h-[calc(100dvh-var(--topbar-h)-var(--bottom-nav-h)-env(safe-area-inset-bottom))] flex-col overflow-hidden">
      {/* Compact 1-line 44px Toolbar */}
      <div className="flex min-h-[44px] flex-wrap items-center gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5">
        <div className="inline-flex shrink-0 overflow-hidden rounded-[var(--radius-control)] border border-[var(--border-strong)]">
          {(['US', 'KR'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => {
                const sp = new URLSearchParams(searchParams);
                sp.set('market', m);
                sp.delete('diff');
                setSearchParams(sp, { replace: true });
                setSelectedSymbol(null);
              }}
              className={`cursor-pointer border-0 px-2.5 py-1 text-[12px] font-semibold ${
                market === m
                  ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                  : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]'
              }`}
            >
              {m === 'US' ? '미국' : '한국'}
            </button>
          ))}
        </div>

        <div className="aio-no-scrollbar flex min-w-0 items-center gap-1 overflow-x-auto max-md:order-last max-md:w-full">
          {DEFAULT_PRESETS.map((preset) => (
            <button
              key={preset.screenId}
              type="button"
              onClick={() => applyPreset(preset)}
              className={`cursor-pointer whitespace-nowrap rounded-[var(--radius-pill)] border px-2.5 py-1 text-[12px] font-medium ${
                activePresetId === preset.screenId
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] font-semibold text-[var(--accent)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]'
              }`}
            >
              {preset.name}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setBuilderOpen((v) => !v)}
          className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-[var(--radius-control)] border px-2.5 py-1 text-[12px] font-semibold ${
            builderOpen
              ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
              : 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]'
          }`}
        >
          <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
          <span>조건</span>
          <span className="tabular rounded bg-[var(--bg-subtle)] px-1 text-[11px]">{rules.length}</span>
        </button>

        {/* Mobile secondary filter toggle (Natural Language + Sector + Theme) */}
        <button
          type="button"
          onClick={() => setMobileFiltersOpen((v) => !v)}
          aria-expanded={mobileFiltersOpen}
          className={`inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-[var(--radius-control)] border px-2 py-1 text-[12px] font-medium md:hidden ${
            mobileFiltersOpen || sectorFilter !== 'ALL' || themeFilter !== 'ALL' || nlChips.length > 0
              ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
              : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
          }`}
        >
          <Sparkles className="h-3 w-3" aria-hidden="true" />
          필터
        </button>

        {/* Natural Language Filter Input */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            applyNaturalQuery();
          }}
          className={`${mobileFiltersOpen ? 'flex w-full' : 'hidden'} min-w-[200px] flex-1 items-center gap-1 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2 py-0.5 md:flex`}
        >
          <Sparkles className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" aria-hidden="true" />
          <input
            type="text"
            value={nlQuery}
            onChange={(e) => setNlQuery(e.target.value)}
            placeholder="예: 50일선 위 RSI 65 이하 영업이익률 20% 이상"
            aria-label="자연어 조건 입력"
            className="w-full min-w-0 border-0 bg-transparent py-1 text-[12px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
          />
          <button
            type="submit"
            className="shrink-0 cursor-pointer rounded border-0 bg-[var(--bg-surface)] px-2 py-0.5 text-[11px] font-semibold text-[var(--text-primary)] hover:bg-[var(--border-subtle)]"
          >
            적용
          </button>
        </form>

        {/* Sector & Theme Filters */}
        <select
          value={sectorFilter}
          onChange={(e) => setSectorFilter(e.target.value)}
          aria-label="섹터 필터"
          className={`${mobileFiltersOpen ? 'block' : 'hidden'} h-7 max-w-[130px] shrink-0 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-[11.5px] text-[var(--text-primary)] md:block`}
        >
          <option value="ALL">전체 섹터</option>
          {availableSectors.map((sec) => (
            <option key={sec} value={sec}>{sectorLabelKo(sec)}</option>
          ))}
        </select>

        {availableThemes.length > 0 ? (
          <select
            value={themeFilter}
            onChange={(e) => setThemeFilter(e.target.value)}
            aria-label="테마 필터"
            className={`${mobileFiltersOpen ? 'block' : 'hidden'} h-7 max-w-[120px] shrink-0 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-[11.5px] text-[var(--text-primary)] md:block`}
          >
            <option value="ALL">전체 테마</option>
            {availableThemes.slice(0, 40).map((th) => (
              <option key={th} value={th}>{themeLabelKo(th)}</option>
            ))}
          </select>
        ) : null}

        {/* Search */}
        <div className="relative min-w-[110px] flex-1 sm:w-[140px] sm:flex-none">
          <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" aria-hidden="true" />
          <input
            type="text"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            placeholder="티커·이름"
            className="h-7 w-full rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] pl-7 pr-2 text-[12px]"
          />
        </div>

        {/* Compare Drawer Trigger */}
        <button
          type="button"
          onClick={() => setCompareOpen(true)}
          className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-[12px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
        >
          <GitCompareArrows className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="hidden sm:inline">비교함</span>
          <span className="tabular font-bold text-[var(--accent)]">{compareSymbols.length}</span>
        </button>
      </div>

      {/* Single Unified Mathematical Funnel + Diff Chips Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 text-[12px]">
        <div className="flex flex-wrap items-center gap-2 tabular text-[var(--text-secondary)]">
          {runResult ? (
            <>
              {krSessionLag && marketDate && krSession ? (
                <StatusBadge tone="warn" className="px-2 py-0 text-[10.5px]">
                  한국 종목 {formatShortDate(marketDate)} 확정 기준 · {formatShortDate(krSession)} 갱신 대기
                </StatusBadge>
              ) : null}
              <span>
                {held > 0 && <span>기준일 불일치 {held}종목 보류 · </span>}
                전체 <strong className="text-[var(--text-primary)]">{runResult.funnel.totalUniverse}</strong>
              </span>
              <span aria-hidden="true">→</span>
              <span>
                평가가능 <strong className="text-[var(--text-primary)]">{runResult.funnel.evaluable}</strong>
              </span>
              <span aria-hidden="true">→</span>
              <span>
                통과 <strong className="text-[var(--status-good)]">{runResult.funnel.passed}</strong>
                {' · '}제외 <strong className="text-[var(--text-primary)]">{runResult.funnel.rejected}</strong>
                {' · '}자료부족 <strong className="text-[var(--text-secondary)]">{runResult.funnel.unknown}</strong>
              </span>
            </>
          ) : (
            <span>모집단 계산 중…</span>
          )}
          {nlChips.map((chip) => (
            <StatusBadge key={chip} tone="accent" className="px-1.5 py-0 text-[11px]">
              {chip}
            </StatusBadge>
          ))}
          {nlUnmatched.length > 0 ? (
            <span className="text-[11px] text-[var(--status-warn)]">미인식: {nlUnmatched.join(', ')}</span>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-1">
          {(
            [
              ['all', '전체'],
              ['entered', `신규 통과${diffResult && diffResult.comparable ? ` ${diffResult.entered.length}` : ''}`],
              ['left', `이탈${diffResult && diffResult.comparable ? ` ${diffResult.left.length}` : ''}`],
              ['unknown', `자료부족${runResult ? ` ${runResult.funnel.unknown}` : ''}`],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              disabled={(id === 'entered' || id === 'left') && !diffResult?.comparable}
              onClick={() => updateDiffFilter(id)}
              className={`cursor-pointer rounded-[var(--radius-pill)] border px-2 py-0.5 text-[11px] font-medium ${
                diffFilter === id
                  ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-ink)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]'
              }`}
            >
              {label}
            </button>
          ))}
          {!diffResult && core && <span className="text-xs text-[var(--text-secondary)]">직전 거래일 저장 자료 없음 · 비교 보류</span>}
          {diffResult && !diffResult.comparable ? (
            <span
              className="ml-1 text-[11px] font-medium text-[var(--text-secondary)]"
              title={DIFF_WHY_KO[diffResult.why]}
            >
              비교 보류
            </span>
          ) : null}
        </div>
      </div>

      {/* Active Preset Strategy Interpretation Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 px-3 py-1.5 text-[11.5px] text-[var(--text-secondary)]">
        <span className="min-w-0 flex-1">
          <strong className="mr-1.5 text-[var(--accent)]">{activePreset.name}</strong>
          {PRESET_GUIDE_KO[activePresetId] ?? `${rules.length}개 조건을 모두 충족하는 종목을 평가합니다. 결측값은 추정하지 않고 '자료부족'으로 분리합니다.`}
        </span>
        {onAskAi ? (
          <button
            type="button"
            onClick={() => onAskAi('signal', `현재 시장 상태에서 '${activePreset.name}' 스크리너 후보를 볼 때 주의할 리스크와 핵심 점검 지표를 정리해 줘`)}
            className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-[var(--radius-pill)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 py-0.5 text-[11px] font-semibold text-[var(--accent)] hover:bg-[var(--accent-soft)]"
          >
            <Sparkles className="h-3 w-3" aria-hidden="true" />
            AI 조건 해설
          </button>
        ) : null}
      </div>

      {/* Result-Set Trend Health, Multi-Horizon Medians & Breadth Chart (Collapsible) */}
      {marketRows.length > 0 ? (
        <ScreenerTrendOverviewPanel
          overview={trendOverview}
          collapsed={trendCollapsed}
          onToggleCollapsed={() => setTrendCollapsed((v) => !v)}
        />
      ) : null}

      {/* Main Split Workbench */}
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        {/* Light click-to-close backdrop (no blur so live table updates remain readable) + Filter Drawer */}
        {builderOpen ? (
          <>
            <div
              className="absolute inset-0 z-10 bg-black/10"
              onClick={() => setBuilderOpen(false)}
              aria-hidden="true"
            />
            <aside
              className="aio-scroll absolute bottom-0 left-0 top-0 z-20 flex w-[328px] max-w-[92vw] flex-col border-r border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-[var(--shadow-popover)]"
              aria-label="조건 빌더"
            >
              <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-2.5">
                <h2 className="m-0 text-[14px] font-bold text-[var(--text-primary)]">조건 빌더</h2>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      saveScreen({
                        ...definition,
                        screenId: `saved-${Date.now()}`,
                        name: `${activePreset.name} (저장)`,
                      });
                    }}
                    className="cursor-pointer rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 py-1 text-[11px] font-semibold text-[var(--accent)] hover:bg-[var(--bg-subtle)]"
                  >
                    저장
                  </button>
                  <button
                    type="button"
                    onClick={() => setBuilderOpen(false)}
                    aria-label="조건 빌더 닫기"
                    className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded border-0 bg-transparent text-[var(--text-muted)] hover:bg-[var(--bg-subtle)]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="flex-1 space-y-3 overflow-y-auto p-3">
                <div className="flex items-center justify-between rounded-[var(--radius-control)] bg-[var(--bg-subtle)] px-3 py-2 text-[12px]">
                  <span className="font-medium text-[var(--text-secondary)]">결측값 처리 정책</span>
                  <select
                    value={nullPolicy}
                    onChange={(e) => setNullPolicy(e.target.value === 'reject' ? 'reject' : 'unknown')}
                    className="rounded border border-[var(--border-strong)] bg-[var(--bg-surface)] px-1.5 py-0.5 text-[12px]"
                  >
                    <option value="unknown">자료부족 유지</option>
                    <option value="reject">제외 처리</option>
                  </select>
                </div>

                {rules.map((rule, idx) => (
                  <div key={rule.id} className="rounded-[var(--radius-control)] border border-[var(--border-subtle)] p-2.5">
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <select
                        value={rule.field}
                        onChange={(e) => {
                          const field = e.target.value;
                          setRules((prev) => prev.map((r, i) => (i === idx ? { ...r, field } : r)));
                        }}
                        className="flex-1 rounded-[var(--radius-tag)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 py-1 text-[12px] font-medium"
                      >
                        {SCREENER_FIELDS.map((f) => (
                          <option key={f.key} value={f.key}>
                            {f.label}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => setRules((prev) => prev.filter((_, i) => i !== idx))}
                        aria-label="조건 삭제"
                        className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded border-0 bg-transparent text-[var(--text-muted)] hover:bg-[var(--status-bad-bg)] hover:text-[var(--status-bad)]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-[12px]">
                      <label className="flex flex-col gap-0.5 text-[11px] text-[var(--text-muted)]">
                        최소값
                        <input
                          type="number"
                          step="any"
                          value={rule.min ?? ''}
                          placeholder="제한 없음"
                          onChange={(e) => {
                            const v = e.target.value.trim();
                            const parsed = v === '' ? null : Number(v);
                            setRules((prev) =>
                              prev.map((r, i) =>
                                i === idx ? { ...r, min: parsed !== null && Number.isFinite(parsed) ? parsed : null } : r,
                              ),
                            );
                          }}
                          className="tabular h-7 rounded-[var(--radius-tag)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 text-[12px] text-[var(--text-primary)]"
                        />
                      </label>
                      <label className="flex flex-col gap-0.5 text-[11px] text-[var(--text-muted)]">
                        최대값
                        <input
                          type="number"
                          step="any"
                          value={rule.max ?? ''}
                          placeholder="제한 없음"
                          onChange={(e) => {
                            const v = e.target.value.trim();
                            const parsed = v === '' ? null : Number(v);
                            setRules((prev) =>
                              prev.map((r, i) =>
                                i === idx ? { ...r, max: parsed !== null && Number.isFinite(parsed) ? parsed : null } : r,
                              ),
                            );
                          }}
                          className="tabular h-7 rounded-[var(--radius-tag)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 text-[12px] text-[var(--text-primary)]"
                        />
                      </label>
                    </div>
                  </div>
                ))}

                <button
                  type="button"
                  onClick={() =>
                    setRules((prev) => [
                      ...prev,
                      { id: `r-${Date.now()}`, field: 'opMargin', min: 15, max: null },
                    ])
                  }
                  className="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-[var(--radius-control)] border border-dashed border-[var(--border-strong)] bg-transparent px-3 py-2 text-[12px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  조건 추가
                </button>
              </div>
            </aside>
          </>
        ) : null}

        {/* Center Virtualized Table with subtle horizontal scroll fade hint */}
        <div className="relative flex min-w-0 flex-1 flex-col overflow-hidden bg-[var(--bg-surface)] [&>div]:min-h-0 [&>div]:flex-1">
          <DataBoundary
            status={screenerResource.status}
            error={screenerResource.error}
            asOf={marketDate}
            partialNote={screenerResource.partialNote}
            retry={screenerResource.retry}
            skeletonHeight={420}
          >
            {marketRows.length === 0 ? (
              <div className="p-8 text-center text-[13px] text-[var(--text-secondary)]">
                선택한 시장({market === 'US' ? '미국' : '한국'})의 종목 스냅샷이 현재 파일에 없습니다.
              </div>
            ) : (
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
                        onChange={(e) => setSorting([{ id: e.target.value, desc: true }])}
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

                  <div ref={mobileParentRef} className="aio-scroll min-h-0 flex-1 overflow-y-auto px-2.5 py-2" role="list" aria-label="모바일 스크리너 종목 목록">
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
                              onClick={() => setSelectedSymbol(st.symbol)}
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
                                      toggleWatchSymbol(st.symbol);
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
                                    toggleCompareSymbol(st.symbol);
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
                <div ref={parentRef} className="aio-scroll hidden min-h-0 flex-1 overflow-auto md:block" role="table" aria-label="스크리너 결과 표">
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
                      const hiddenOnSplit = Boolean(selectedEntry) && SECONDARY_COL_IDS.has(header.id);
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
                            검색어 <strong>&ldquo;{searchText.trim()}&rdquo;</strong>에 일치하는 종목이 현재 &lsquo;{activePreset.name}&rsquo; 조건에서 제외되었습니다.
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
                              onClick={() => {
                                setRules([]);
                                setSectorFilter('ALL');
                                setThemeFilter('ALL');
                                setDiffFilter('all');
                                setActivePresetId('custom-all');
                              }}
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
                            onClick={() => setSelectedSymbol(row.original.stock.symbol)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                setSelectedSymbol(row.original.stock.symbol);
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
                              const hiddenOnSplit = Boolean(selectedEntry) && SECONDARY_COL_IDS.has(cell.column.id);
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
            )}
          </DataBoundary>
          {/* Tablet horizontal scroll fade affordance */}
          <div className="aio-scroll-edge-right pointer-events-none absolute bottom-0 right-0 top-0 hidden w-6 md:block xl:hidden" aria-hidden="true" />
        </div>

        {/* Right Evidence Inspector (inline on >= xl, crisp full-height slide-over on iPad/Mobile) */}
        {selectedEntry ? (
          <>
            <div
              className="fixed inset-0 z-40 bg-black/30 xl:hidden"
              onClick={() => setSelectedSymbol(null)}
              aria-hidden="true"
            />
            <aside
              className="aio-scroll flex w-full max-w-[400px] shrink-0 flex-col overflow-y-auto border-l border-[var(--border-subtle)] bg-[var(--bg-surface)] max-xl:fixed max-xl:bottom-0 max-xl:right-0 max-xl:top-0 max-xl:z-50 max-xl:shadow-[var(--shadow-popover)] max-md:inset-0 max-md:max-w-none max-md:border-l-0"
              aria-label="종목 근거 인스펙터"
            >
            {/* Sticky Top Bar with ALWAYS-VISIBLE Workspace CTA */}
            <div className="sticky top-0 z-10 flex flex-col gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[18px] font-bold text-[var(--text-primary)]">
                      {selectedEntry.stock.symbol}
                    </span>
                    <StatusBadge tone={axisStateToTone(selectedEntry.evaluation.state)}>
                      {selectedEntry.evaluation.state === 'pass'
                        ? '통과'
                        : selectedEntry.evaluation.state === 'fail'
                          ? '제외'
                          : '자료부족'}
                    </StatusBadge>
                  </div>
                  <p className="m-0 truncate text-[12px] text-[var(--text-secondary)]">
                    {selectedEntry.stock.name !== selectedEntry.stock.symbol ? selectedEntry.stock.name : ''}
                    {selectedEntry.stock.sector
                      ? `${selectedEntry.stock.name !== selectedEntry.stock.symbol ? ' · ' : ''}${sectorLabelKo(selectedEntry.stock.sector)}`
                      : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedSymbol(null)}
                  aria-label="인스펙터 닫기"
                  className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded border-0 bg-transparent text-[var(--text-muted)] hover:bg-[var(--bg-subtle)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="kpi-num text-[22px] font-bold text-[var(--text-primary)]">
                  {formatPrice(selectedEntry.stock.price, selectedEntry.stock.market)}
                </span>
                <div className="flex items-center gap-3">
                  <SignedPctText value={selectedEntry.stock.ret1d} className="text-[14px] font-semibold" />
                  <span className="tabular text-[12px] text-[var(--text-secondary)]">
                    시총 {formatCompactMoney(selectedEntry.stock.mcap, selectedEntry.stock.market === 'KR' ? 'KRW' : 'USD')}
                  </span>
                </div>
              </div>

              <Link
                to={`/stock/${encodeURIComponent(selectedEntry.stock.symbol)}`}
                state={{ from: '/screener' }}
                className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-[var(--radius-control)] bg-[var(--accent)] px-3 text-[13px] font-semibold text-[var(--accent-ink)] no-underline hover:bg-[var(--accent-hover)]"
              >
                종목 워크스페이스 열기
                <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
              </Link>

              {/* Deterministic 1-line Stock Interpretation */}
              <div className="flex items-start justify-between gap-2 rounded-[var(--radius-control)] bg-[var(--bg-subtle)] px-2.5 py-2 text-[11.5px] leading-snug text-[var(--text-secondary)]">
                <span>
                  {(() => {
                    const s = selectedEntry.stock;
                    const parts: string[] = [];
                    if (s.rankPercentile !== null) parts.push(`팩터 상위 ${Math.max(1, 100 - Math.round(s.rankPercentile))}%`);
                    if (s.vs50 !== null) parts.push(`50일선 ${s.vs50 >= 0 ? '위' : '아래'}(${s.vs50 > 0 ? '+' : ''}${s.vs50.toFixed(1)}%)`);
                    if (s.opMargin !== null) parts.push(`영업이익률 ${s.opMargin.toFixed(1)}%`);
                    if (s.cautionFlags.length > 0) parts.push(`주의 ${s.cautionFlags.length}건`);
                    return parts.length > 0 ? parts.join(' · ') : '핵심 지표 확인 대기';
                  })()}
                </span>
                {onAskAi ? (
                  <button
                    type="button"
                    onClick={() =>
                      onAskAi(undefined, `${selectedEntry.stock.symbol}의 현재 팩터 강점과 주의해야 할 반증 포인트를 설명해 줘`)
                    }
                    className="shrink-0 cursor-pointer border-0 bg-transparent p-0 text-[11px] font-semibold text-[var(--accent)] hover:underline"
                  >
                    AI 해설
                  </button>
                ) : null}
              </div>
            </div>

            <div className="space-y-4 p-4">
              {/* Rate-of-Change, 20-Session Trajectory & Concise Analytical Reading */}
              {selectedStockTrend ? <StockTrendInspectorSection trend={selectedStockTrend} /> : null}

              {/* 6-Factor Breakdown Bars */}
              <section>
                <div className="mb-2 flex items-center justify-between">
                  <h3 className="m-0 text-[13px] font-bold text-[var(--text-primary)]">6팩터 상대 점수</h3>
                  <span className="tabular text-[12px] font-semibold text-[var(--text-secondary)]">
                    종합 {selectedEntry.stock.rankPercentile !== null ? `${Math.round(selectedEntry.stock.rankPercentile)}백분위` : '산출 불가'}
                  </span>
                </div>
                <div className="space-y-2 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/50 p-3">
                  {(['momentum', 'trend', 'lowvol', 'value', 'quality', 'kalman'] as const).map((k) => (
                    <FactorBar
                      key={k}
                      label={FACTOR_NAME_KO[k] ?? k}
                      value={selectedEntry.stock.factorScores[k]}
                    />
                  ))}
                </div>
              </section>

              {/* Exact Leaf-by-Leaf Condition Trace */}
              <section>
                <h3 className="mb-2 m-0 text-[13px] font-bold text-[var(--text-primary)]">조건별 판정 근거</h3>
                {selectedEntry.evaluation.trace.length === 0 ? (
                  <p className="m-0 rounded-[var(--radius-control)] bg-[var(--bg-subtle)] px-3 py-2 text-[12px] text-[var(--text-secondary)]">
                    적용된 조건이 없습니다.
                  </p>
                ) : (
                  <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
                    {selectedEntry.evaluation.trace.map((leaf, i) => (
                      <li
                        key={`${leaf.field}-${i}`}
                        className="flex items-start justify-between gap-2 rounded-[var(--radius-control)] border border-[var(--border-subtle)] px-2.5 py-2 text-[12px]"
                      >
                        <div className="flex min-w-0 items-start gap-1.5">
                          {verdictIcon(leaf.verdict)}
                          <span className="text-[var(--text-primary)]">
                            {describeConditionNode(leaf)}
                          </span>
                        </div>
                        <span className="tabular shrink-0 font-semibold text-[var(--text-secondary)]">
                          {typeof leaf.actualValue === 'number'
                            ? formatNumber(leaf.actualValue, 1)
                            : leaf.actualValue === null
                              ? '결측'
                              : String(leaf.actualValue)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              {/* Quick Actions */}
              <div className="grid grid-cols-3 gap-2 border-t border-[var(--border-subtle)] pt-3">
                <button
                  type="button"
                  onClick={() => toggleWatchSymbol(selectedEntry.stock.symbol)}
                  className="inline-flex cursor-pointer items-center justify-center gap-1 rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 py-2 text-[12px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
                >
                  <Star
                    className={`h-3.5 w-3.5 ${watchedSet.has(selectedEntry.stock.symbol) ? 'fill-[var(--status-warn)] text-[var(--status-warn)]' : ''}`}
                  />
                  관심
                </button>
                <button
                  type="button"
                  onClick={() => {
                    toggleCompareSymbol(selectedEntry.stock.symbol);
                    setCompareOpen(true);
                  }}
                  className="inline-flex cursor-pointer items-center justify-center gap-1 rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 py-2 text-[12px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
                >
                  <GitCompareArrows className="h-3.5 w-3.5" />
                  비교
                </button>
                <button
                  type="button"
                  onClick={() => navigate(`/stock/${encodeURIComponent(selectedEntry.stock.symbol)}?tab=thesis`)}
                  className="inline-flex cursor-pointer items-center justify-center gap-1 rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 py-2 text-[12px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
                >
                  논지
                </button>
              </div>

              {/* 2×3 Core Metric Summary Grid (eliminates bottom empty void!) */}
              <section className="border-t border-[var(--border-subtle)] pt-3">
                <h3 className="mb-2 m-0 text-[13px] font-bold text-[var(--text-primary)]">핵심 지표 요약</h3>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    {
                      label: '52주 위치',
                      node:
                        selectedEntry.stock.range52 !== null
                          ? `${Math.round(selectedEntry.stock.range52)}%`
                          : '—',
                    },
                    {
                      label: '50일선 대비',
                      node: <SignedPctText value={selectedEntry.stock.vs50} decimals={1} className="text-[13px]" />,
                    },
                    {
                      label: '200일선 대비',
                      node: <SignedPctText value={selectedEntry.stock.vs200} decimals={1} className="text-[13px]" />,
                    },
                    {
                      label: 'P/E',
                      node: (() => {
                        const peVal = selectedEntry.stock.pe ?? selectedEntry.stock.fpe;
                        return peVal !== null ? `${peVal.toFixed(1)}x` : '—';
                      })(),
                    },
                    {
                      label: '영업이익률',
                      node: formatPct(selectedEntry.stock.opMargin, 1),
                    },
                    {
                      label: '매출성장률',
                      node: <SignedPctText value={selectedEntry.stock.revGrowth} decimals={1} className="text-[13px]" />,
                    },
                  ].map((item) => (
                    <div
                      key={item.label}
                      className="rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/75 px-3 py-2"
                    >
                      <div className="text-[10.5px] font-medium text-[var(--text-muted)]">{item.label}</div>
                      <div className="tabular mt-0.5 text-[13.5px] font-bold text-[var(--text-primary)]">{item.node}</div>
                    </div>
                  ))}
                </div>
              </section>

              {/* Caution Flags Explainer Card */}
              {selectedEntry.stock.cautionFlags.length > 0 ? (
                <section className="rounded-[var(--radius-control)] border border-[var(--status-warn-border)] bg-[var(--status-warn-bg)] p-3">
                  <div className="mb-1.5 flex items-center gap-1.5 text-[12px] font-bold text-[var(--status-warn)]">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    주의 표시 해설 ({selectedEntry.stock.cautionFlags.length}건)
                  </div>
                  <ul className="m-0 flex list-none flex-col gap-1.5 p-0 text-[11.5px] leading-snug text-[var(--text-primary)]">
                    {selectedEntry.stock.cautionFlags.map((flag) => (
                      <li key={flag} className="space-y-0.5">
                        <div className="font-semibold text-[var(--status-warn)]">
                          {CAUTION_FLAG_KO[flag] ?? flag}
                        </div>
                        {CAUTION_FLAG_DESC_KO[flag] ? (
                          <div className="text-[var(--text-secondary)]">{CAUTION_FLAG_DESC_KO[flag]}</div>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                </section>
              ) : null}
            </div>
          </aside>
          </>
        ) : null}
      </div>

      {/* Multi-Stock Comparison Drawer (up to 5 stocks) */}
      {compareOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-4 sm:items-center"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setCompareOpen(false);
          }}
          role="dialog"
          aria-modal="true"
          aria-label="종목 비교함"
        >
          <div className="w-full max-w-[820px] overflow-hidden rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-[var(--shadow-popover)]">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-3">
              <h2 className="m-0 text-[15px] font-bold text-[var(--text-primary)]">
                종목 비교함 ({compareStocks.length} / 5)
              </h2>
              <div className="flex items-center gap-2">
                {compareStocks.length > 0 ? (
                  <button
                    type="button"
                    onClick={clearCompareSymbols}
                    className="cursor-pointer border-0 bg-transparent text-[12px] text-[var(--text-secondary)] hover:text-[var(--status-bad)]"
                  >
                    전체 비우기
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => setCompareOpen(false)}
                  aria-label="비교함 닫기"
                  className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded border-0 bg-transparent text-[var(--text-muted)] hover:bg-[var(--bg-subtle)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {compareStocks.length === 0 ? (
              <div className="px-6 py-10 text-center text-[13px] text-[var(--text-secondary)]">
                표 왼쪽의 체크박스로 최대 5개 종목을 담아 나란히 비교할 수 있습니다.
              </div>
            ) : (
              <div className="overflow-x-auto p-4">
                <table className="w-full border-collapse text-[13px]">
                  <thead>
                    <tr className="border-b border-[var(--border-subtle)] text-[12px] text-[var(--text-secondary)]">
                      <th className="whitespace-nowrap py-2 pr-3 text-left font-semibold">지표</th>
                      {compareStocks.map((s) => (
                        <th key={s.symbol} className="min-w-[120px] py-2 px-2 text-right font-semibold">
                          <div className="flex items-center justify-end gap-1">
                            <Link
                              to={`/stock/${encodeURIComponent(s.symbol)}`}
                              onClick={() => setCompareOpen(false)}
                              className="font-mono text-[var(--accent)] no-underline hover:underline"
                            >
                              {s.symbol}
                            </Link>
                            <button
                              type="button"
                              onClick={() => removeCompareSymbol(s.symbol)}
                              aria-label={`${s.symbol} 비교 제외`}
                              className="inline-flex h-5 w-5 cursor-pointer items-center justify-center rounded border-0 bg-transparent text-[var(--text-muted)] hover:bg-[var(--status-bad-bg)] hover:text-[var(--status-bad)]"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </div>
                          <div className="truncate text-[11px] font-normal text-[var(--text-muted)]">{s.name}</div>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)] tabular">
                    {[
                      { label: '종가', render: (s: ScreenerStockRow) => formatPrice(s.price, s.market) },
                      { label: '1D', render: (s: ScreenerStockRow) => <SignedPctText value={s.ret1d} /> },
                      { label: '1M', render: (s: ScreenerStockRow) => <SignedPctText value={s.ret1m} decimals={1} /> },
                      { label: '3M', render: (s: ScreenerStockRow) => <SignedPctText value={s.ret3m} decimals={1} /> },
                      { label: '50일선 괴리', render: (s: ScreenerStockRow) => <SignedPctText value={s.vs50} decimals={1} /> },
                      { label: 'RSI(14)', render: (s: ScreenerStockRow) => (s.rsi !== null ? Math.round(s.rsi) : '—') },
                      {
                        label: 'P/E',
                        render: (s: ScreenerStockRow) => {
                          const v = s.pe ?? s.fpe;
                          return v !== null ? `${v.toFixed(1)}x` : '—';
                        },
                      },
                      { label: '영업이익률', render: (s: ScreenerStockRow) => formatPct(s.opMargin, 1) },
                      { label: 'FCF 마진', render: (s: ScreenerStockRow) => formatPct(s.fcfMargin, 1) },
                      { label: '매출 성장률', render: (s: ScreenerStockRow) => formatPct(s.revGrowth, 1) },
                      { label: '팩터 백분위', render: (s: ScreenerStockRow) => (s.rankPercentile !== null ? `${Math.round(s.rankPercentile)}%` : '—') },
                    ].map((metric) => (
                      <tr key={metric.label}>
                        <td className="whitespace-nowrap py-2 pr-3 font-medium text-[var(--text-secondary)]">{metric.label}</td>
                        {compareStocks.map((s) => (
                          <td key={s.symbol} className="py-2 px-2 text-right text-[var(--text-primary)]">
                            {metric.render(s)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
