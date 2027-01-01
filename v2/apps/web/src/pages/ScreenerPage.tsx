import { resultPopulation } from './screener/result-population';
import { useDeferredValue, type SetStateAction, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  useReactTable,
  type SortingState,
} from '@tanstack/react-table';
import { useVirtualizer } from '@tanstack/react-virtual';
import {
  ArrowDown,
  ArrowUp,
  GitCompareArrows,
  Search,
  SlidersHorizontal,
  Sparkles,
  Star,
} from 'lucide-react';
import type {
  ColumnarHistory,
  DailyBrief,
  IsoDay,
  MarketCode,
  ScreenDefinition,
  ScreenerSnapshot,
  ScreenerStockRow,
} from '@aio/contracts';
import {
  buildScreenerTrendOverview,
  buildStockTrendRead,
} from '@aio/domain';
import { assessScreen, screenSession } from '@/lib/screen-session';
import type { DataResource } from '@/data/hooks';
import { DataBoundary } from '@/components/DataBoundary';
import { ScreenerTrendOverviewPanel } from '@/components/charts/ScreenerTrendPanel';
import { axisStateToTone, SignedPctText, StatusBadge } from '@/components/StatusBadge';
import {
  DIFF_WHY_KO,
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
  type EditableRangeRule,
} from '@/lib/screener-presets';
import { useResearchCohortStore } from '@/lib/research-cohort';
import {
  parseOwnershipFilter,
  resolveSectorQueryParam,
  resolveThemeQueryParam,
  type OwnershipFilter,
} from '@/lib/screener-url-filters';
import { useUserUniverse } from '@/lib/user-universe';
import { useVaultStore } from '@/store/vault';
import {
  buildScreenerColumns,
  FULL_GRID_COLS,
  PRESET_GUIDE_KO,
  SECONDARY_COL_IDS,
  SPLIT_GRID_COLS,
  type DiffFilter,
  type JoinedScreenerRow,
  type RowDiffTag,
} from './screener/screener-columns';
import { ScreenerFilterBuilderDrawer } from './screener/ScreenerFilterBuilderDrawer';
import { ScreenerEvidenceInspector } from './screener/ScreenerEvidenceInspector';
import { ScreenerCompareModal } from './screener/ScreenerCompareModal';

interface ScreenerPageProps {
  readonly krSession: IsoDay | null;
  readonly screenerResource: DataResource<{ readonly core: ScreenerSnapshot; readonly prev: ScreenerSnapshot | null; readonly prevKr: ScreenerSnapshot | null }>;
  readonly historyResource?: DataResource<ColumnarHistory>;
  readonly briefResource?: DataResource<DailyBrief>;
  readonly onAskAi?: (section?: string, prompt?: string) => void;
}

export function ScreenerPage({ krSession, onAskAi, screenerResource, historyResource, briefResource }: ScreenerPageProps) {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const toggleWatchSymbol = useVaultStore((s) => s.toggleWatchSymbol);
  const compareSymbols = useVaultStore((s) => s.compareSymbols);
  const toggleCompareSymbol = useVaultStore((s) => s.toggleCompareSymbol);
  const removeCompareSymbol = useVaultStore((s) => s.removeCompareSymbol);
  const clearCompareSymbols = useVaultStore((s) => s.clearCompareSymbols);
  const saveScreen = useVaultStore((s) => s.saveScreen);
  const universe = useUserUniverse();
  const setCohort = useResearchCohortStore((s) => s.setCohort);

  const market: MarketCode = searchParams.get('market') === 'KR' ? 'KR' : 'US';
  const saved = useVaultStore(s => s.savedScreens);
  const presets = useMemo(() => [
    ...DEFAULT_PRESETS,
    ...saved.map(s => s.definition).filter(d => !d.market || d.market === market),
  ], [saved, market]);
  const requested = searchParams.get('preset');
  const activePreset = presets.find(p => p.screenId === requested) ?? DEFAULT_PRESETS[0]!;
  const [edits, setEdits] = useState<{ market: MarketCode; preset: ScreenDefinition; rules: EditableRangeRule[]; policy: 'unknown' | 'reject' } | null>(null);
  const edit = edits?.market === market && edits.preset === activePreset ? edits : null;
  const activePresetId = edit ? 'custom' : activePreset.screenId;
  const rules = useMemo(() => edit?.rules ?? extractRangeRules(activePreset.filtersAST), [edit, activePreset]);
  const nullPolicy = edit?.policy ?? (activePreset.nullPolicy === 'reject' ? 'reject' : 'unknown');
  const setRules = (change: SetStateAction<EditableRangeRule[]>) => setEdits(previous => {
    const current = previous?.market === market && previous.preset === activePreset ? previous.rules : rules;
    return { market, preset: activePreset, rules: typeof change === 'function' ? change(current) : change, policy: nullPolicy };
  });
  const setNullPolicy = (policy: 'unknown' | 'reject') => setEdits({ market, preset: activePreset, rules, policy });
  const [nlQuery, setNlQuery] = useState('');
  const [nlChips, setNlChips] = useState<string[]>([]);
  const [nlUnmatched, setNlUnmatched] = useState<string[]>([]);
  const [searchText, setSearchText] = useState('');
  const deferredSearchText = useDeferredValue(searchText);
  const [onlyProfitable, setOnlyProfitable] = useState(false);
  const diff = searchParams.get('diff');
  const requestedDiff: DiffFilter = diff === 'entered' || diff === 'left' || diff === 'unknown' || diff === 'all' ? diff : 'pass';
  const ownershipFilter: OwnershipFilter = parseOwnershipFilter(searchParams.get('own'));

  const [builderOpen, setBuilderOpen] = useState(false);
  const [compareOpen, setCompareOpen] = useState(false);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [trendCollapsed, setTrendCollapsed] = useState<boolean>(true);
  const [selectedSymbol, setSelectedSymbol] = useState<string | null>(null);
  const [sorting, setSorting] = useState<SortingState>([{ id: 'rankPercentile', desc: true }]);

  const parentRef = useRef<HTMLDivElement | null>(null);
  const mobileParentRef = useRef<HTMLDivElement | null>(null);

  const watchedSet = universe.watchedSet;
  const heldSet = useMemo(() => new Set(universe.heldSymbols), [universe.heldSymbols]);

  const definition = useMemo<ScreenDefinition>(() => edit ? {
    ...activePreset, screenId: activePresetId, name: '직접 설정', market, nullPolicy,
    filtersAST: buildAstFromRangeRules(rules),
  } : { ...activePreset, market }, [activePreset, activePresetId, edit, market, nullPolicy, rules]);

  const applyPreset = (preset: ScreenDefinition) => {
    setEdits(null);
    setOnlyProfitable(false);
    setNlChips([]);
    setNlUnmatched([]);
    const next = new URLSearchParams(searchParams);
    next.set('preset', preset.screenId);
    next.delete('diff');
    setSearchParams(next, { replace: true });
  };

  const applyNaturalQuery = () => {
    const compiled = compileKoreanQueryToRules(nlQuery, market);
    if (compiled.unmatched.length || !compiled.rules.length) {
      setNlUnmatched(compiled.unmatched.length ? compiled.unmatched : ['조건을 입력하세요.']);
      return;
    }
    setNlUnmatched([]);
    setOnlyProfitable(false);
    setNlChips(compiled.chips);
    setRules(compiled.rules);
    updateDiffFilter('pass');
  };

  const core = screenerResource.data?.core ?? null;
  const short = core?.shortHistories ?? [];
  const notices = core?.tradingHalts;
  const halts = notices?.rows ?? [];
  const prev = (market === 'KR' ? screenerResource.data?.prevKr : screenerResource.data?.prev) ?? null;

  const current = useMemo(() => screenSession(core, market), [core, market]);
  const previous = useMemo(() => screenSession(prev, market), [prev, market]);
  const { rows: marketRows, held } = current;
  const prevMarketRows = previous.rows;
  const marketDate = current.date ?? (market === 'KR' ? krSession : null);
  const krSessionLag = Boolean(market === 'KR' && krSession && marketDate && marketDate < krSession);

  const availableSectors = useMemo(
    () =>
      Array.from(
        new Set(marketRows.map((r) => r.sector).filter((s): s is string => typeof s === 'string' && s.length > 0)),
      ).sort(),
    [marketRows],
  );

  const availableThemes = useMemo(
    () => Array.from(new Set(marketRows.flatMap((r) => r.themes).filter((t) => t.length > 0))).sort(),
    [marketRows],
  );

  const sectorFilter = useMemo(
    () => resolveSectorQueryParam(searchParams.get('sector'), availableSectors),
    [availableSectors, searchParams],
  );
  const themeFilter = useMemo(
    () => resolveThemeQueryParam(searchParams.get('theme'), availableThemes),
    [availableThemes, searchParams],
  );

  const setSectorFilter = (nextSector: string) => {
    const sp = new URLSearchParams(searchParams);
    if (nextSector === 'ALL') sp.delete('sector');
    else sp.set('sector', nextSector);
    setSearchParams(sp, { replace: true });
  };
  const setThemeFilter = (nextTheme: string) => {
    const sp = new URLSearchParams(searchParams);
    if (nextTheme === 'ALL') sp.delete('theme');
    else sp.set('theme', nextTheme);
    setSearchParams(sp, { replace: true });
  };
  const setOwnershipFilter = (nextOwn: OwnershipFilter) => {
    const sp = new URLSearchParams(searchParams);
    if (nextOwn === 'all') sp.delete('own');
    else sp.set('own', nextOwn);
    setSearchParams(sp, { replace: true });
  };

  const { run: runResult, diff: diffResult } = useMemo(
    () => assessScreen(definition, current, previous), [current, definition, previous],
  );

  const diffFilter = !diffResult?.comparable && (requestedDiff === 'entered' || requestedDiff === 'left') ? 'pass' : requestedDiff;
  const baseJoinedRows = useMemo<JoinedScreenerRow[]>(() => {
    if (!runResult || runResult.status === 'blocked') return [];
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
      const symUp = stock.symbol.toUpperCase();
      if (ownershipFilter === 'held' && !heldSet.has(symUp)) continue;
      if (ownershipFilter === 'watched' && !watchedSet.has(symUp)) continue;
      if (ownershipFilter === 'unowned' && heldSet.has(symUp)) continue;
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

      out.push({ stock, evaluation: ev, diffTag, diffReason });
    }
    return out;
  }, [deferredSearchText, diffFilter, diffResult, heldSet, marketRows, ownershipFilter, rules.length, runResult, sectorFilter, themeFilter, watchedSet]);

  const { joinedRows, qualityBreadth } = useMemo(
    () => resultPopulation(baseJoinedRows, onlyProfitable),
    [baseJoinedRows, onlyProfitable],
  );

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

  const updateDiffFilter = (next: DiffFilter) => {
    const sp = new URLSearchParams(searchParams);
    if (next === 'pass') sp.delete('diff');
    else sp.set('diff', next);
    setSearchParams(sp, { replace: true });
  };

  const columns = useMemo(
    () =>
      buildScreenerColumns({
        watchedSet,
        heldSet,
        compareSymbols,
        comparable: Boolean(diffResult?.comparable),
        onToggleWatch: toggleWatchSymbol,
        onToggleCompare: toggleCompareSymbol,
      }),
    [compareSymbols, diffResult?.comparable, heldSet, toggleCompareSymbol, toggleWatchSymbol, watchedSet],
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
  }, [deferredSearchText, joinedRows.length, marketRows]);

  const compareStocks = useMemo(() => {
    const all = core?.rows ?? [];
    return compareSymbols
      .map((sym) => all.find((r) => r.symbol === sym))
      .filter((r): r is ScreenerStockRow => Boolean(r));
  }, [compareSymbols, core?.rows]);

  const gridColsClass = selectedEntry ? SPLIT_GRID_COLS : FULL_GRID_COLS;
  const minTableWClass = selectedEntry ? 'min-w-[680px] 2xl:min-w-[1060px]' : 'min-w-[1060px]';

  return (
    <div className="aio-screener aio-scroll relative flex h-[calc(100dvh-var(--topbar-h))] max-md:h-[calc(100dvh-var(--topbar-h)-var(--bottom-nav-h)-env(safe-area-inset-bottom))] flex-col overflow-y-auto [&>*]:shrink-0">
      {/* Compact 1-line 44px Toolbar */}
      <div className="flex min-h-[44px] flex-wrap items-center gap-2 max-md:gap-1.5 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5">
        <div className="inline-flex shrink-0 overflow-hidden rounded-[var(--radius-control)] border border-[var(--border-strong)]">
          {(['US', 'KR'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => {
                const sp = new URLSearchParams(searchParams);
                setOnlyProfitable(false);
                setEdits(null);
                setNlChips([]);
                setNlUnmatched([]);
                setNlQuery('');
                sp.set('market', m);
                if (activePreset.market && activePreset.market !== m) sp.delete('preset');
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
          {presets.map((preset) => (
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

        {(heldSet.size > 0 || watchedSet.size > 0 || ownershipFilter !== 'all') ? (
          <select
            value={ownershipFilter}
            onChange={(e) => setOwnershipFilter(e.target.value as OwnershipFilter)}
            aria-label="보유 여부 필터"
            className={`${mobileFiltersOpen ? 'block' : 'hidden'} h-7 shrink-0 rounded-[var(--radius-control)] border px-2 text-[11.5px] md:block ${
              ownershipFilter !== 'all'
                ? 'border-[var(--accent)] bg-[var(--accent-soft)] font-semibold text-[var(--accent)]'
                : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)]'
            }`}
          >
            <option value="all">보유·관심 전체</option>
            {heldSet.size > 0 || ownershipFilter === 'held' ? <option value="held">내 보유 ({heldSet.size})</option> : null}
            {watchedSet.size > 0 || ownershipFilter === 'watched' ? <option value="watched">관심 종목 ({watchedSet.size})</option> : null}
            <option value="unowned">미보유 종목만</option>
          </select>
        ) : null}

        {/* Search */}
        <div className="relative min-w-[85px] flex-1 max-md:order-1 max-md:basis-3/5 sm:w-[140px] sm:flex-none">
          <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" aria-hidden="true" />
          <input
            type="text"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            aria-label="종목 이름 또는 티커 검색"
            placeholder="종목 이름 또는 티커"
            className="h-7 w-full rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] pl-7 pr-2 text-[12px]"
          />
        </div>

        {/* Compare Drawer Trigger */}
        <button
          type="button"
          onClick={() => setCompareOpen(true)}
          aria-label={`비교함 열기 · ${compareSymbols.length}종목`}
          className="max-md:ml-auto inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-[12px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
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
                {marketDate && <span>{market === 'US' ? '미국' : '한국'} {formatShortDate(marketDate)} 기준 · </span>}
                {held > 0 && <span>기준일 불일치 {held}종목 보류 · </span>}
                전체 <strong className="text-[var(--text-primary)]">{runResult.funnel.totalUniverse}</strong>
              </span>
              <span aria-hidden="true">→</span>
              <span>
                평가 가능 <strong className="text-[var(--text-primary)]">{runResult.funnel.evaluable}</strong>
              </span>
              <span aria-hidden="true">→</span>
              {runResult.status === 'blocked' ? <span>평가 가능 비율 미달 · 판정 보류</span> : <span>
                통과 <strong className="text-[var(--status-good)]">{runResult.funnel.passed}</strong>
                {' · '}제외 <strong className="text-[var(--text-primary)]">{runResult.funnel.rejected}</strong>
                {' · '}자료부족 <strong className="text-[var(--text-secondary)]">{runResult.funnel.unknown}</strong>
              </span>}
            </>
          ) : (
            <span>종목을 확인하고 있습니다…</span>
          )}
          {nlChips.map((chip) => (
            <StatusBadge key={chip} tone="accent" className="px-1.5 py-0 text-[11px]">
              {chip}
            </StatusBadge>
          ))}
          {nlUnmatched.length > 0 ? (
            <span role="status" className="text-[12px] text-[var(--status-warn)]">적용하지 않았습니다. 기존 조건 유지 · {nlUnmatched.join(', ')}</span>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-1">
          {(
            [
              ['all', '전체(제외 포함)'],
              ['pass', '통과'],
              ['entered', `신규 통과${diffResult && diffResult.comparable ? ` ${diffResult.entered.length}` : ''}`],
              ['left', `이탈${diffResult && diffResult.comparable ? ` ${diffResult.left.length}` : ''}`],
              ['unknown', `자료부족${runResult ? ` ${runResult.funnel.unknown}` : ''}`],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              disabled={(id === 'entered' || id === 'left') && !diffResult?.comparable}
              aria-pressed={diffFilter === id}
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
          {!diffResult && core && <span className="text-xs text-[var(--text-secondary)]">이 기기에 직전 거래일 비교 자료가 없습니다.</span>}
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

      {/* Active Preset Strategy Interpretation + Momentum vs Profitability Quality Breadth Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 px-3 py-1.5 text-[11.5px] text-[var(--text-secondary)]">
        <details className="min-w-0 flex-1 text-[13px]">
          <summary className="cursor-pointer font-semibold text-[var(--accent)]">{definition.name} · 선정 기준</summary>
          <p className="mt-1 max-w-[68ch] pb-1">
            {PRESET_GUIDE_KO[activePresetId] ?? (rules.length ? '아래 조건을 모두 만족한 종목을 표시합니다.' : '추가 조건이 없습니다.')}
          </p>
          <ul className="my-1 list-disc pl-5 text-[12px]">
            {rules.map(rule => <li key={rule.id}>{describeConditionNode({ ...rule, type: 'range' })}
              {rule.field === 'mcap' && (market === 'US' ? ' 달러' : ' 원')}</li>)}
          </ul>
          <p className="my-1 text-[12px]">
            {nullPolicy === 'reject' ? '조건에 필요한 값이 없으면 제외합니다.' : '조건에 필요한 값이 부족하면 자료부족으로 구분합니다.'}
            {' '}통계는 현재 표시한 종목 중 지표별로 값이 있는 종목을 기준으로 계산합니다.
          </p>
        </details>
        <div className="flex flex-wrap items-center gap-1.5">
          {qualityBreadth.measured > 0 || qualityBreadth.operatingMeasured > 0 || qualityBreadth.fcfMeasured > 0 || onlyProfitable ? (
            <div className="inline-flex flex-wrap items-center gap-1.5 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/75 px-2 py-0.5 text-[11px] tabular">
              <span className="text-[var(--text-secondary)]">
                <span className="font-semibold">표시 {joinedRows.length}개</span>
                {qualityBreadth.measured > 0 && <span> · 순이익 흑자 {qualityBreadth.profitable}/{qualityBreadth.measured}</span>}
                {qualityBreadth.operatingMeasured > 0 && <span> · 영업 흑자 {qualityBreadth.operatingPositive}/{qualityBreadth.operatingMeasured}</span>}
                {qualityBreadth.fcfMeasured > 0 && <span> · FCF 양수 {qualityBreadth.fcfPositive}/{qualityBreadth.fcfMeasured}</span>}
              </span>
              {qualityBreadth.lossPct !== null && qualityBreadth.lossPct >= 25 ? (
                <StatusBadge tone="warn" className="px-1.5 py-0 text-[10px]">
                  순손실 비중 {qualityBreadth.lossPct.toFixed(0)}% · 수익성 병행 확인
                </StatusBadge>
              ) : null}
              <button
                type="button"
                aria-pressed={onlyProfitable}
                onClick={() => setOnlyProfitable((v) => !v)}
                className={`cursor-pointer rounded-[var(--radius-pill)] border px-2 py-0 text-[10.5px] font-semibold ${
                  onlyProfitable
                    ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-ink)]'
                    : 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]'
                }`}
              >
                {onlyProfitable ? '순이익 필터 해제' : '순이익 흑자만'}
              </button>
            </div>
          ) : null}
          {onAskAi ? (
            <button
              type="button"
              onClick={() => onAskAi('signal', `현재 시장 상태에서 '${definition.name}' 스크리너 후보를 볼 때 주의할 리스크와 핵심 점검 지표를 정리해 줘`)}
              className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-[var(--radius-pill)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 py-0.5 text-[11px] font-semibold text-[var(--accent)] hover:bg-[var(--accent-soft)]"
            >
              <Sparkles className="h-3 w-3" aria-hidden="true" />
              AI 조건 해설
            </button>
          ) : null}
        </div>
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
      <div className="relative flex min-h-[min(18rem,55dvh)] max-md:min-h-[max(22rem,62dvh)] flex-1 overflow-hidden">
        {builderOpen ? (
          <ScreenerFilterBuilderDrawer
            rules={rules}
            nullPolicy={nullPolicy}
            onChangeNullPolicy={setNullPolicy}
            onChangeRules={next => { setNlChips([]); setNlUnmatched([]); setRules(next); }}
            onSave={() => {
              saveScreen({
                ...definition,
                screenId: `saved-${Date.now()}`,
                name: `${definition.name} (저장)`,
              });
            }}
            onClose={() => setBuilderOpen(false)}
          />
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
            {runResult?.status === 'blocked' ? (
              <div role="status" className="p-8 text-center text-sm text-[var(--text-secondary)]">
                평가 가능한 종목이 {runResult.funnel.evaluable}개로 최소 기준 {((definition.minCoverage ?? 0) * 100).toFixed(1)}%에 미달해 결과를 보류합니다.
              </div>
            ) : marketRows.length === 0 ? (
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
                              검색어 <strong>&ldquo;{searchText.trim()}&rdquo;</strong>에 일치하는 종목이 현재 &lsquo;{definition.name}&rsquo; 조건에서 제외되었습니다.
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
                                  setOnlyProfitable(false);
                                  setNlChips([]);
                                  setNlUnmatched([]);
                                  setNlQuery('');
                                  const next = new URLSearchParams(searchParams);
                                  for (const key of ['sector', 'theme', 'own']) next.delete(key);
                                  next.set('diff', 'all');
                                  setSearchParams(next, {replace:true});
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

        {/* Right Evidence Inspector */}
        {selectedEntry ? (
          <ScreenerEvidenceInspector
            entry={selectedEntry}
            stockTrend={selectedStockTrend}
            isWatched={watchedSet.has(selectedEntry.stock.symbol.toUpperCase())}
            heldQty={universe.heldMap.get(selectedEntry.stock.symbol.toUpperCase())?.qty ?? 0}
            onToggleWatch={toggleWatchSymbol}
            onOpenWorkspace={(sym) => {
              const cohortSymbols = tableRows.map((r) => r.original.stock.symbol);
              if (cohortSymbols.length >= 2) {
                const qs = searchParams.toString();
                setCohort({
                  label: `스크리너 · ${definition.name}`,
                  backTo: qs ? `/screener?${qs}` : '/screener',
                  symbols: cohortSymbols,
                  focusSymbol: sym,
                });
              }
            }}
            onOpenCompare={(sym) => {
              if (!compareSymbols.includes(sym)) toggleCompareSymbol(sym);
              setCompareOpen(true);
            }}
            onOpenThesis={(sym) => navigate(`/stock/${encodeURIComponent(sym)}?tab=thesis`)}
            onClose={() => setSelectedSymbol(null)}
            onAskAi={onAskAi}
          />
        ) : null}
      </div>

      {market === 'US' && core && (short.length || halts.length || notices === null) ? (
        <details className="border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 text-[13px] text-[var(--text-secondary)]">
          <summary className="cursor-pointer py-3">
            미국 확장 종목 · 이력 부족 {short.length}개
            {notices ? ' · 거래정지 공시 ' + halts.length + '개' + (notices.retained ? ' (확인 지연)' : '') : notices === null ? ' · 정지 공시 확인 불가' : ''}
          </summary>
          <div className="max-h-64 overflow-y-auto pb-4">
            {halts.length > 0 && <>
              <p>나스닥 거래정지 목록에 재개일이 없어 가격 지표에서 제외했습니다. · {notices?.checkedAt.slice(0, 10)} 확인</p>
              <div className="my-3 flex flex-wrap gap-2">
                {halts.map(item => (
                  <Link key={item.symbol} className="rounded-lg border border-[var(--border-subtle)] px-3 py-2 text-[var(--text-primary)] hover:underline" to={'/stock/' + encodeURIComponent(item.symbol)}>
                    {item.symbol}
                  </Link>
                ))}
              </div>
            </>}
            {short.length > 0 && <>
              <p>가격 지표에는 종가가 최소 30거래일분 필요합니다. 각 종목의 마지막 종가 기준일을 표시합니다.</p>
              <ul className="my-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {short.map(item => (
                  <li key={item.symbol}>
                    <Link className="flex items-center justify-between gap-3 rounded-lg px-3 py-2 tabular-nums hover:underline" to={'/stock/' + encodeURIComponent(item.symbol)}>
                      <strong className="text-[var(--text-primary)]">{item.symbol}</strong>
                      <span>{item.sessions}거래일 · {item.through}{item.through < core.asOf ? ' · 지연' : ''}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </>}
          </div>
        </details>
      ) : null}

      {/* Multi-Stock Comparison Drawer (up to 5 stocks) */}
      {compareOpen ? (
        <ScreenerCompareModal
          stocks={compareStocks}
          onRemove={removeCompareSymbol}
          onClear={clearCompareSymbols}
          onClose={() => setCompareOpen(false)}
          onAskAi={onAskAi ? (prompt) => onAskAi(undefined, prompt) : undefined}
        />
      ) : null}
    </div>
  );
}
