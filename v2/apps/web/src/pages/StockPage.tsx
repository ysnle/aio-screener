import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Plus, Star } from 'lucide-react';
import type {
  CalendarEvent,
  IsoDay,
  ScreenerSnapshot,
  ScreenerStockRow,
  SnapshotManifest,
  StockDossier,
  ThesisNote,
  TradeRecord,
} from '@aio/contracts';
import { realizeFifoTrades, solveReverseDcf } from '@aio/domain';
import { DataBoundary } from '@/components/DataBoundary';
import { ResearchCohortRail } from '@/components/ResearchCohortRail';
import { StockChartWorkbench } from '@/components/charts/StockChartWorkbench';
import type { ChartAiContextPayload } from '@/components/charts/chart-workbench-types';
import { pagePanel, pageTab } from '@/components/page-tabs';
import { SignedPctText, StatusBadge } from '@/components/StatusBadge';
import { StockTileExplorer } from '@/components/StockTileExplorer';
import { isValidExactTicker } from '@/data/chart-history';
import { useStockDossier, type DataResource } from '@/data/hooks';
import { formatCompactMoney, formatFullDate, formatPrice, sectorLabelKo } from '@/lib/format';
import { useVaultStore } from '@/store/vault';
import { TradeEntryModal } from './portfolio/TradeEntryModal';
import { StockChartTab } from './stock/StockChartTab';
import { StockFinancialsTab } from './stock/StockFinancialsTab';
import { StockOverviewTab } from './stock/StockOverviewTab';
import { StockCloseSummaryCard, StockScreenerFallbackView } from './stock/StockScreenerFallbackView';
import { StockThesisTab, useThesisDraft } from './stock/StockThesisTab';
import {
  buildFundamentalTrio,
  computeLiveDupont,
  computeStockTechnicals,
  type StockTab,
} from './stock/stock-metrics';

interface StockPageProps {
  readonly manifest: SnapshotManifest | null;
  readonly screenerResource: DataResource<{ readonly core: ScreenerSnapshot; readonly prev: ScreenerSnapshot | null }>;
  readonly lookup?: DataResource<import('@aio/contracts').ScreenerSnapshot> | null;
  readonly calendarAhead?: readonly CalendarEvent[];
  readonly referenceSession?: IsoDay | null;
  readonly onAskAi?: (section?: string, prompt?: string, extra?: ChartAiContextPayload) => void;
}

export function StockPage({
  manifest,
  onAskAi,
  screenerResource,
  lookup,
  calendarAhead = [],
  referenceSession = null,
}: StockPageProps) {
  const { symbol: rawParam } = useParams<{ symbol?: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const rawTab = searchParams.get('tab');
  const activeTab: StockTab =
    rawTab === 'chart' || rawTab === 'financials' || rawTab === 'thesis' ? rawTab : 'overview';

  const symbol = rawParam?.toUpperCase() ?? null;
  const snapshotId = manifest?.snapshotId ?? null;
  const entry = symbol ? manifest?.files[`stocks/${symbol}.json`] : null;
  const published = !!entry && entry.path === `snapshots/${snapshotId}/stocks/${symbol}.json`;

  const recordRecentSymbol = useVaultStore((s) => s.recordRecentSymbol);
  const toggleWatchSymbol = useVaultStore((s) => s.toggleWatchSymbol);
  const watchlists = useVaultStore((s) => s.watchlists);
  const trades = useVaultStore((s) => s.trades);
  const addTrade = useVaultStore((s) => s.addTrade);
  const thesisNotes = useVaultStore((s) => s.thesisNotes);
  const addThesisNote = useVaultStore((s) => s.addThesisNote);
  const updateThesisStatus = useVaultStore((s) => s.updateThesisStatus);
  const deleteThesisNote = useVaultStore((s) => s.deleteThesisNote);

  const [discountRatePct, setDiscountRatePct] = useState(9.0);
  const [terminalGrowthPct, setTerminalGrowthPct] = useState(2.5);
  const [tradeModalOpen, setTradeModalOpen] = useState(false);

  const dossierResource = useStockDossier(published ? snapshotId : null, symbol);

  const screenerRows = screenerResource.data?.core.rows ?? [];
  const rowMatch: ScreenerStockRow | null = useMemo(
    () => (symbol ? screenerRows.find((r) => r.symbol.toUpperCase() === symbol) ?? null : null),
    [screenerRows, symbol],
  );

  const nameBySymbol = useMemo(() => {
    const map = new Map<string, string>();
    for (const r of screenerRows) {
      if (r.name && r.name !== r.symbol) map.set(r.symbol.toUpperCase(), r.name);
    }
    return map;
  }, [screenerRows]);

  const rowsBySymbol = useMemo(() => {
    const map = new Map<string, ScreenerStockRow>();
    for (const r of screenerRows) map.set(r.symbol.toUpperCase(), r);
    return map;
  }, [screenerRows]);

  useEffect(() => {
    setDiscountRatePct(9.0);
    setTerminalGrowthPct(2.5);
  }, [symbol]);

  useEffect(() => {
    if (symbol && (rowMatch || published)) recordRecentSymbol(symbol);
  }, [recordRecentSymbol, symbol, rowMatch, published]);

  const isWatched = useMemo(
    () => (symbol ? watchlists.some((w) => w.symbols.includes(symbol)) : false),
    [symbol, watchlists],
  );

  const heldQty = useMemo(() => {
    if (!symbol) return 0;
    const symTrades = trades.filter((t) => t.symbol.toUpperCase() === symbol);
    if (symTrades.length === 0) return 0;
    return realizeFifoTrades(symTrades).open.reduce((sum, lot) => sum + lot.qty, 0);
  }, [symbol, trades]);

  const setTab = (tab: StockTab) => {
    const next = new URLSearchParams(searchParams);
    next.set('tab', tab);
    setSearchParams(next, { replace: true });
  };

  if (!symbol) {
    return (
      <>
      {lookup?.status === 'error' && <p className="m-4 text-sm" role="status">확장 종목을 불러오지 못했습니다. <button type="button" onClick={lookup.retry}>다시 시도</button></p>}
      {lookup?.status === 'loading' && <p role="status" className="m-4 text-sm">확장 종목을 불러오는 중입니다.</p>}
      <StockTileExplorer
        rows={screenerRows}
        calendarAhead={calendarAhead}
        referenceSession={referenceSession}
      />
      </>
    );
  }

  if (!published && !rowMatch) {
    const notices = screenerResource.data?.core.tradingHalts;
    const halted = notices?.rows.find(item => item.symbol === symbol);
    const short = screenerResource.data?.core.shortHistories?.find(item => item.symbol === symbol);
    const isSpecialClosed = halted || short || symbol === 'BKH' || symbol === 'IRDM' || symbol === 'MKTX';
    if (!isSpecialClosed && isValidExactTicker(symbol)) {
      const inferredMarket = symbol.endsWith('.KS') || symbol.endsWith('.KQ') ? 'KR' : 'US';
      return (
        <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-4 p-4 sm:p-5">
          <div className="aio-card flex flex-wrap items-center justify-between gap-3 p-4">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/stock'))}
                className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2.5 text-[12px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                이전 화면
              </button>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="m-0 font-mono text-[20px] font-bold text-[var(--text-primary)]">{symbol}</h2>
                  <StatusBadge tone="muted">외부 차트 직접 조회 (참고)</StatusBadge>
                </div>
                <p className="mt-0.5 mb-0 text-[12px] text-[var(--text-secondary)]">
                  AIO 스크리너 원장에 없는 티커입니다. 입력한 정확한 티커로 다년 차트와 기술적 분석 도구만 참고용으로 조회합니다.
                </p>
              </div>
            </div>
            <Link
              to="/stock"
              className="rounded-[var(--radius-control)] border border-[var(--border-subtle)] px-3 py-1.5 text-[12px] font-medium text-[var(--text-secondary)] no-underline hover:text-[var(--text-primary)]"
            >
              종목 탐색으로 돌아가기
            </Link>
          </div>
          <StockChartWorkbench
            symbol={symbol}
            market={inferredMarket}
            decimals={inferredMarket === 'KR' ? 0 : 2}
            fallbackBars={[]}
            rowMatch={null}
            onAskAi={onAskAi}
          />
        </div>
      );
    }
    return (
      <DataBoundary status={screenerResource.status} retry={screenerResource.retry} error={screenerResource.error}>
        <section className="aio-card mx-auto mt-6 w-[calc(100%-2rem)] max-w-xl space-y-4 p-5 leading-relaxed">
          <h2 className="text-xl font-semibold">{symbol}</h2>
          {halted ? <>
            <p className="font-medium text-[var(--status-warn)]">나스닥 거래정지 공시 · {halted.since}부터{notices?.retained ? ' (확인 지연)' : ''}</p>
            <p>{notices?.checkedAt.slice(0, 10)} 확인 당시 거래 재개일이 없어 가격 지표에서 제외했습니다.</p>
            <a href="https://www.nasdaqtrader.com/Trader.aspx?id=TradeHalts" target="_blank" rel="noopener noreferrer" className="inline-block underline">나스닥 공시 확인 ↗</a>
          </> : short ? <>
            <p>확인된 종가는 {short.sessions}거래일분입니다. 가격 지표를 계산하려면 최소 30거래일이 필요합니다.</p>
            <p className="text-sm text-[var(--text-secondary)]">마지막 종가 기준일 · {short.through}</p>
          </> : symbol === 'BKH' ? <p>Black Hills의 새 종목은 <Link className="underline" to="/stock/HZN">Bright Horizon Energy (HZN)</Link>입니다.</p>
            : symbol === 'IRDM' || symbol === 'MKTX' ? <p>인수 완료로 거래가 종료됐습니다. 기존 거래 내역은 유지됩니다.</p>
            : <p>이번 자료에서 종목을 확인할 수 없습니다.</p>}
          <div className="flex flex-wrap gap-3">
            <Link className="rounded-lg border border-[var(--border-subtle)] px-3 py-2 text-sm hover:underline" to="/stock">종목 다시 찾기</Link>
            {short || halted ? <Link className="rounded-lg border border-[var(--border-subtle)] px-3 py-2 text-sm hover:underline" to="/screener">스크리너 열기</Link> : null}
          </div>
        </section>
      </DataBoundary>
    );
  }

  const effectiveDossierResource: DataResource<StockDossier> =
    activeTab === 'thesis'
      ? { ...dossierResource, status: 'ready' }
      : published
        ? dossierResource
        : {
            ...dossierResource,
            status: 'partial',
            asOf: rowMatch?.asOf ?? null,
            partialNote: '이 종목의 상세 보고서는 아직 없습니다. 스크리너에서 확인된 지표만 표시합니다.',
          };

  const symbolTheses = thesisNotes.filter((n) => n.symbol.toUpperCase() === symbol);

  return (
    <>
    {published && !rowMatch && lookup?.status === 'error' && (
      <p role="status" className="m-4 text-sm">확장 시세 목록을 읽지 못해 기업 자료만 표시합니다. <button type="button" onClick={lookup.retry}>목록 다시 읽기</button></p>
    )}
    <StockDossierView
      symbol={symbol}
      hasDossier={published}
      activeTab={activeTab}
      setTab={setTab}
      rowMatch={rowMatch}
      nameBySymbol={nameBySymbol}
      dossierResource={effectiveDossierResource}
      isWatched={isWatched}
      heldQty={heldQty}
      onBack={() => {
        const from = (location.state as { from?: string } | null)?.from;
        if (typeof window !== 'undefined' && window.history.length > 1) {
          navigate(-1);
        } else {
          navigate(from ?? '/screener');
        }
      }}
      onToggleWatch={() => toggleWatchSymbol(symbol)}
      discountRatePct={discountRatePct}
      setDiscountRatePct={setDiscountRatePct}
      terminalGrowthPct={terminalGrowthPct}
      setTerminalGrowthPct={setTerminalGrowthPct}
      symbolTheses={symbolTheses}
      onAddThesis={(dossier, input) => {
        addThesisNote({
          symbol,
          snapshotId: snapshotId ?? null,
          capturedMetrics: {
            price: rowMatch?.price ?? dossier?.reverseDcfInputs.price ?? null,
            opMargin: rowMatch?.opMargin ?? null,
            netMargin: rowMatch?.netMargin ?? null,
            pe: rowMatch?.pe ?? null,
            fpe: rowMatch?.fpe ?? null,
            mcap: rowMatch?.mcap ?? null,
            vs50: rowMatch?.vs50 ?? null,
            rankPercentile: rowMatch?.rankPercentile ?? null,
          },
          hypothesis: input.hypothesis,
          falsificationCriteria: input.falsification,
          nextCheckDate: input.nextCheckDate ? (input.nextCheckDate as ThesisNote['nextCheckDate']) : null,
          status: 'active',
        });
      }}
      onUpdateThesisStatus={updateThesisStatus}
      onDeleteThesis={deleteThesisNote}
      onOpenTradeModal={() => setTradeModalOpen(true)}
      onAskAi={onAskAi}
    />
    {tradeModalOpen ? (
      <TradeEntryModal
        open={tradeModalOpen}
        onDiscard={() => setTradeModalOpen(false)}
        onClose={() => setTradeModalOpen(false)}
        storeTrades={trades}
        rowsBySymbol={rowsBySymbol}
        allRows={screenerRows}
        onAddTrade={(t: TradeRecord) => addTrade(t)}
        initialSymbol={symbol}
        initialPrice={rowMatch?.price ?? dossierResource.data?.reverseDcfInputs.price ?? null}
        initialCurrency={(dossierResource.data?.market ?? rowMatch?.market ?? 'US') === 'KR' ? 'KRW' : 'USD'}
      />
    ) : null}
    </>
  );
}

interface StockDossierViewProps {
  readonly symbol: string;
  readonly hasDossier: boolean;
  readonly activeTab: StockTab;
  readonly setTab: (tab: StockTab) => void;
  readonly rowMatch: ScreenerStockRow | null;
  readonly nameBySymbol: ReadonlyMap<string, string>;
  readonly dossierResource: DataResource<StockDossier>;
  readonly isWatched: boolean;
  readonly heldQty: number;
  readonly onBack: () => void;
  readonly onToggleWatch: () => void;
  readonly discountRatePct: number;
  readonly setDiscountRatePct: (v: number) => void;
  readonly terminalGrowthPct: number;
  readonly setTerminalGrowthPct: (v: number) => void;
  readonly symbolTheses: readonly ThesisNote[];
  readonly onAddThesis: (
    dossier: StockDossier | null,
    input: { readonly hypothesis: string; readonly falsification: string; readonly nextCheckDate: string },
  ) => void;
  readonly onUpdateThesisStatus: (id: string, status: ThesisNote['status']) => void;
  readonly onDeleteThesis: (id: string) => void;
  readonly onOpenTradeModal?: () => void;
  readonly onAskAi?: (section?: string, prompt?: string, extra?: ChartAiContextPayload) => void;
}

function StockDossierView(props: StockDossierViewProps) {
  const draft = useThesisDraft();
  const {
    symbol,
    activeTab,
    setTab,
    rowMatch,
    nameBySymbol,
    dossierResource,
    discountRatePct,
    setDiscountRatePct,
    terminalGrowthPct,
    setTerminalGrowthPct,
  } = props;
  const dossier = dossierResource.data;
  const market = dossier?.market ?? rowMatch?.market ?? 'US';
  const decimals = market === 'KR' ? 0 : 2;

  const tech = useMemo(
    () => computeStockTechnicals(dossier?.recentBars ?? [], rowMatch),
    [dossier?.recentBars, rowMatch],
  );

  const reverseDcf = useMemo(() => {
    if (!dossier) return null;
    return solveReverseDcf({
      fcf: dossier.reverseDcfInputs.fcf,
      marketValue: dossier.reverseDcfInputs.marketValue,
      discountRate: discountRatePct / 100,
      terminalGrowth: terminalGrowthPct / 100,
      financialKind: dossier.profile.financialKind,
      scaleVerified: dossier.financials.scaleVerified,
    });
  }, [discountRatePct, dossier, terminalGrowthPct]);

  const dupontLive = useMemo(() => computeLiveDupont(dossier), [dossier]);

  const fundamentalTrio = useMemo(
    () => buildFundamentalTrio({ dossier, rowMatch, dupontLive, reverseDcf }),
    [dossier, dupontLive, reverseDcf, rowMatch],
  );

  return (
    <div className="flex flex-col">
      {/* Sticky 64px Unified Symbol Header */}
      <div className="aio-stock-head sticky top-[var(--topbar-h)] z-20 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <ResearchCohortRail currentSymbol={symbol} activeTab={activeTab} nameBySymbol={nameBySymbol} />
        <div className="mx-auto flex min-h-[64px] w-full max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-2 sm:px-5">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={props.onBack}
              className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2.5 text-[12px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="max-sm:sr-only">이전 화면</span>
            </button>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="m-0 font-mono text-[20px] font-bold tracking-tight text-[var(--text-primary)]">
                  {symbol}
                </h2>
                <span className="truncate text-[14px] font-medium text-[var(--text-secondary)]">
                  {dossier?.name ?? rowMatch?.name ?? ''}
                </span>
                {(dossier?.profile.sector ?? rowMatch?.sector) ? (
                  <StatusBadge className="max-sm:hidden" tone="muted">{sectorLabelKo((dossier?.profile.sector ?? rowMatch?.sector)!)}</StatusBadge>
                ) : null}
              </div>
              <div className="tabular text-[11px] text-[var(--text-muted)]">
                {rowMatch?.price != null
                  ? `${formatFullDate(rowMatch.asOf)} 종가 기준`
                  : dossier?.reverseDcfInputs.price != null
                    ? `${formatFullDate(dossier.reverseDcfInputs.priceDate ?? dossier.asOf)} 종가 기준`
                    : dossier ? `${formatFullDate(dossier.asOf)} 자료 기준 · 종가 없음` : '기준일 확인 중'}
                {dossier?.profile.exchange ? ` · ${dossier.profile.exchange}` : ''}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="text-right">
              <div className="kpi-num text-[20px] font-bold leading-none text-[var(--text-primary)]">
                {formatPrice(rowMatch?.price ?? dossier?.reverseDcfInputs.price, market)}
              </div>
              <div className="mt-0.5 flex items-center justify-end gap-2.5 text-[12px]">
                <SignedPctText value={rowMatch?.ret1d} />
                {rowMatch?.mcap ? (
                  <span className="tabular text-[var(--text-secondary)] max-sm:hidden">
                    시총 {formatCompactMoney(rowMatch.mcap, market === 'KR' ? 'KRW' : 'USD')}
                  </span>
                ) : null}
              </div>
            </div>

            {props.heldQty > 0 ? (
              <StatusBadge tone="accent">보유 {props.heldQty.toLocaleString('en-US')}주</StatusBadge>
            ) : null}

            {props.onOpenTradeModal ? (
              <button
                type="button"
                onClick={props.onOpenTradeModal}
                title="이 종목 거래 기록 추가"
                aria-label={`${symbol} 거래 기록 추가`}
                className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 text-[12px] font-medium text-[var(--text-primary)] hover:border-[var(--accent)] hover:text-[var(--accent)]"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="max-sm:sr-only">거래 기록</span>
              </button>
            ) : null}

            <button
              type="button"
              onClick={props.onToggleWatch}
              aria-pressed={props.isWatched}
              className={`inline-flex h-8 cursor-pointer items-center gap-1 rounded-[var(--radius-control)] border px-2.5 text-[12px] font-medium ${
                props.isWatched
                  ? 'border-[var(--status-warn-border)] bg-[var(--status-warn-bg)] text-[var(--status-warn)]'
                  : 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]'
              }`}
            >
              <Star className={`h-3.5 w-3.5 ${props.isWatched ? 'fill-current' : ''}`} />
              <span className="max-sm:sr-only">{props.isWatched ? '관심 해제' : '관심 추가'}</span>
            </button>
          </div>
        </div>

        {/* Single Horizontal Tab Bar */}
        <div className="aio-tabbar mx-auto max-w-[1440px] border-t border-[var(--border-subtle)] border-b-0" role="tablist" aria-label="종목 분석 탭">
          {(
            [
              ['overview', '개요 & 쟁점'],
              ['chart', '차트 & 기술적 분석'],
              ['financials', '재무·공시 & 밸류에이션'],
              ['thesis', `내 논지 & 복기${props.symbolTheses.length > 0 ? ` (${props.symbolTheses.length})` : ''}`],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              {...pageTab(id, activeTab)}
              onClick={() => setTab(id)}
              className="aio-tab-btn"
            >
              <span className="sm:hidden" aria-hidden="true">{{overview:'개요',chart:'차트',financials:'재무·공시',thesis:'내 논지'}[id]}</span>
              <span className="max-sm:sr-only">{label}</span>
            </button>
          ))}
        </div>
      </div>

      <div {...pagePanel(activeTab)} className="mx-auto w-full max-w-[1440px] p-4 sm:p-5">
        {activeTab !== 'thesis' && !props.hasDossier && rowMatch ? (
          <StockScreenerFallbackView
            symbol={symbol}
            rowMatch={rowMatch}
            activeTab={activeTab}
            setTab={setTab}
            onAskAi={props.onAskAi}
          />
        ) : activeTab !== 'thesis' ? (
          <DataBoundary
            status={dossierResource.status}
            error={dossierResource.error}
            asOf={dossierResource.asOf}
            partialNote={dossierResource.partialNote}
            retry={dossierResource.retry}
            skeletonCards={2}
            skeletonHeight={260}
          >
            {!dossier && rowMatch ? (
              <StockCloseSummaryCard rowMatch={rowMatch} activeTab={activeTab} />
            ) : null}

            {dossier && activeTab === 'overview' ? (
              <StockOverviewTab
                dossier={dossier}
                row={rowMatch}
                decimals={decimals}
                tech={tech}
                fundamentalTrio={fundamentalTrio}
                nameBySymbol={nameBySymbol}
                setTab={setTab}
              />
            ) : null}

            {dossier && activeTab === 'chart' ? (
              <StockChartTab
                symbol={symbol}
                dossier={dossier}
                rowMatch={rowMatch}
                market={market}
                decimals={decimals}
                tech={tech}
                onAskAi={props.onAskAi}
              />
            ) : null}

            {dossier && activeTab === 'financials' ? (
              <StockFinancialsTab
                key={symbol}
                dossier={dossier}
                row={rowMatch}
                fundamentalTrio={fundamentalTrio}
                reverseDcf={reverseDcf}
                dupontLive={dupontLive}
                discountRatePct={discountRatePct}
                setDiscountRatePct={setDiscountRatePct}
                terminalGrowthPct={terminalGrowthPct}
                setTerminalGrowthPct={setTerminalGrowthPct}
              />
            ) : null}
          </DataBoundary>
        ) : null}

        {activeTab === 'thesis' ? (
          <StockThesisTab
            draft={draft}
            key={symbol}
            symbol={symbol}
            market={market}
            rowMatch={rowMatch}
            dossier={dossier}
            symbolTheses={props.symbolTheses}
            onAddThesis={(input) => props.onAddThesis(dossier, input)}
            onUpdateThesisStatus={props.onUpdateThesisStatus}
            onDeleteThesis={props.onDeleteThesis}
          />
        ) : null}
      </div>
    </div>
  );
}
