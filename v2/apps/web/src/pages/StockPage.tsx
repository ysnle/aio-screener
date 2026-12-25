import { pagePanel, pageTab } from '@/components/page-tabs';
import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  CalendarClock,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Search,
  ShieldAlert,
  Star,
  Target,
  Trash2,
} from 'lucide-react';
import type { ScreenerSnapshot, ScreenerStockRow, StockDossier, ThesisNote } from '@aio/contracts';
import {
  adrPctOf,
  classifyTrend,
  computeAccrualRatio,
  computeDupont,
  detectVcp,
  evaluateFundamentalVerdict,
  extensionInAdr,
  findSwingLevels,
  MA_ORDER_LABEL,
  maOrder,
  range52Position,
  realizeFifoTrades,
  rsiWilder,
  smaLast,
  solveReverseDcf,
} from '@aio/domain';
import { useStockDossier, type DataResource } from '@/data/hooks';
import { DataBoundary } from '@/components/DataBoundary';
import { CandleChart, PriceLineChart, type PriceLevelLine } from '@/components/charts/CandleChart';
import { FinancialMetricChart } from '@/components/charts/MiniBarCharts';
import { axisStateToTone, SignedPctText, StatusBadge } from '@/components/StatusBadge';
import { TermTip } from '@/components/TermTip';
import {
  categoryLabelKo,
  formatCompactMoney,
  formatFullDate,
  formatNumber,
  formatPct,
  formatPrice,
  isStrictTickerToken,
  sectorLabelKo,
  valueChainLayerKo,
  VCP_STAGE_KO,
} from '@/lib/format';
import { catalystLabel } from '@/lib/catalyst-time';
import { useVaultStore } from '@/store/vault';

type StockTab = 'overview' | 'chart' | 'financials' | 'thesis';

const QUICK_SYMBOLS = ['NVDA', 'AAPL', 'MSFT', 'AVGO', 'TSM', '005930.KS'] as const;

const REVERSE_DCF_STATE_KO: Readonly<Record<string, string>> = {
  financial_excluded: '금융·은행·보험·리츠 업종은 현금흐름 구조상 역 DCF 적용 대상에서 제외됩니다.',
  scale_mismatch: '재무 단위 검증이 완료되지 않아 역 DCF 산출을 보류합니다.',
  invalid_inputs: '잉여현금흐름(FCF) 또는 시가총액 자료가 부족합니다.',
  fcf_negative: '잉여현금흐름(FCF)이 0 이하(적자)여서 역 DCF를 산출할 수 없습니다.',
  rate_below_terminal: '할인율은 영구성장률보다 높아야 합니다.',
};

function localizeReverseDcfReason(state: string | undefined, raw: string | null | undefined): string {
  if (raw && /[가-힣]/.test(raw)) return raw;
  if (state && REVERSE_DCF_STATE_KO[state]) return REVERSE_DCF_STATE_KO[state];
  return '입력 자료가 부족하거나 산출 조건을 충족하지 않습니다.';
}

interface StockPageProps {
  readonly manifest: import('@aio/contracts').SnapshotManifest | null;
  readonly screenerResource: DataResource<{ readonly core: ScreenerSnapshot; readonly prev: ScreenerSnapshot | null }>;
  readonly onAskAi?: (section?: string, prompt?: string) => void;
}

export function StockPage({ manifest, onAskAi, screenerResource }: StockPageProps) {
  const { symbol: rawParam } = useParams<{ symbol?: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const rawTab = searchParams.get('tab');
  const activeTab: StockTab =
    rawTab === 'chart' || rawTab === 'financials' || rawTab === 'thesis' ? rawTab : 'overview';

  const symbol = rawParam?.toUpperCase() ?? null;
  const snapshotId = manifest?.snapshotId ?? null;
  const entry = symbol ? manifest?.files['stocks/' + symbol + '.json'] : null;
  const published = !!entry && entry.path === 'snapshots/' + snapshotId + '/stocks/' + symbol + '.json';
  const recordRecentSymbol = useVaultStore((s) => s.recordRecentSymbol);
  const toggleWatchSymbol = useVaultStore((s) => s.toggleWatchSymbol);
  const watchlists = useVaultStore((s) => s.watchlists);
  const trades = useVaultStore((s) => s.trades);
  const thesisNotes = useVaultStore((s) => s.thesisNotes);
  const addThesisNote = useVaultStore((s) => s.addThesisNote);
  const updateThesisStatus = useVaultStore((s) => s.updateThesisStatus);
  const deleteThesisNote = useVaultStore((s) => s.deleteThesisNote);

  const [pickerQuery, setPickerQuery] = useState('');
  const [discountRatePct, setDiscountRatePct] = useState(9.0);
  const [terminalGrowthPct, setTerminalGrowthPct] = useState(2.5);
  const [showAnnualTable, setShowAnnualTable] = useState(false);
  const [showFilings, setShowFilings] = useState(false);

  const [hypothesis, setHypothesis] = useState('');
  const [falsification, setFalsification] = useState('');
  const [nextCheckDate, setNextCheckDate] = useState('');

  const dossierResource = useStockDossier(published ? snapshotId : null, symbol);

  const screenerRows = screenerResource.data?.core.rows ?? [];
  const rowMatch: ScreenerStockRow | null = useMemo(
    () => (symbol ? screenerRows.find((r) => r.symbol.toUpperCase() === symbol) ?? null : null),
    [screenerRows, symbol],
  );

  useEffect(() => {
    setHypothesis('');
    setFalsification('');
    setNextCheckDate('');
    setDiscountRatePct(9.0);
    setTerminalGrowthPct(2.5);
    setShowAnnualTable(false);
    setShowFilings(false);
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
    const fifo = realizeFifoTrades(symTrades);
    return fifo.open.reduce((sum, lot) => sum + lot.qty, 0);
  }, [symbol, trades]);

  const setTab = (tab: StockTab) => {
    const next = new URLSearchParams(searchParams);
    next.set('tab', tab);
    setSearchParams(next, { replace: true });
  };

  // Stock Picker view when no symbol is selected (/stock)
  if (!symbol) {
    const q = pickerQuery.trim().toLowerCase();
    const matched = q
      ? screenerRows
          .filter((r) => r.symbol.toLowerCase().includes(q) || r.name.toLowerCase().includes(q))
          .slice(0, 12)
      : screenerRows
          .filter((r) => r.rankPercentile !== null)
          .slice()
          .sort((a, b) => (b.rankPercentile ?? 0) - (a.rankPercentile ?? 0))
          .slice(0, 12);

    return (
      <div className="mx-auto flex w-full max-w-[1120px] flex-col gap-5 p-5">
        <section className="aio-card p-6">
          <h2 className="m-0 text-[22px] font-bold text-[var(--text-primary)]">종목 워크스페이스 선택</h2>
          <p className="mt-1 mb-4 text-[13px] text-[var(--text-secondary)]">
            개요·쟁점, 차트·기술적 분석, 재무·공시·역 DCF, 내 논지 기록을 한 주소에서 통합 확인합니다.
          </p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const clean = pickerQuery.trim().toUpperCase();
              if (clean) navigate(`/stock/${encodeURIComponent(clean)}`);
            }}
            className="flex gap-2"
          >
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
              <input
                type="text"
                value={pickerQuery}
                onChange={(e) => setPickerQuery(e.target.value)}
                placeholder="티커 또는 회사명 검색 (예: NVDA, AAPL, 005930.KS)"
                className="h-10 w-full rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)] pl-9 pr-3 text-[14px]"
              />
            </div>
            <button
              type="submit"
              className="h-10 cursor-pointer rounded-[var(--radius-control)] border-0 bg-[var(--accent)] px-4 text-[13px] font-semibold text-[var(--accent-ink)] hover:bg-[var(--accent-hover)]"
            >
              열기
            </button>
          </form>

          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-[12px] text-[var(--text-muted)]">빠른 선택</span>
            {QUICK_SYMBOLS.map((sym) => (
              <Link
                key={sym}
                to={`/stock/${encodeURIComponent(sym)}`}
                className="rounded-[var(--radius-pill)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2.5 py-1 font-mono text-[12px] font-semibold text-[var(--text-primary)] no-underline hover:border-[var(--accent)] hover:text-[var(--accent)]"
              >
                {sym}
              </Link>
            ))}
          </div>
        </section>

        <section className="aio-card p-5">
          <h3 className="mb-3 m-0 text-[15px] font-bold text-[var(--text-primary)]">
            {q ? `검색 결과 (${matched.length})` : '팩터 상위 종목'}
          </h3>
          {matched.length === 0 ? (
            <p className="m-0 text-[13px] text-[var(--text-secondary)]">일치하는 종목이 없습니다.</p>
          ) : (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {matched.map((r) => (
                <Link
                  key={r.symbol}
                  to={`/stock/${encodeURIComponent(r.symbol)}`}
                  className="flex items-center justify-between gap-2 rounded-[var(--radius-control)] border border-[var(--border-subtle)] p-3 no-underline hover:border-[var(--accent)] hover:bg-[var(--bg-subtle)]"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono text-[14px] font-bold text-[var(--text-primary)]">{r.symbol}</span>
                      {r.market === 'KR' ? (
                        <span className="rounded bg-[var(--accent-soft)] px-1 py-0 text-[10px] font-semibold text-[var(--accent)]">
                          한국
                        </span>
                      ) : null}
                    </div>
                    <div className="truncate text-[12px] text-[var(--text-secondary)]">{r.name}</div>
                  </div>
                  <div className="text-right">
                    <div className="tabular text-[13px] font-semibold text-[var(--text-primary)]">
                      {formatPrice(r.price, r.market)}
                    </div>
                    <SignedPctText value={r.ret1d} className="text-[12px]" />
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>
      </div>
    );
  }

  if (!published && !rowMatch) {
    return (
      <DataBoundary status={screenerResource.status} retry={screenerResource.retry} error={screenerResource.error}>
        <section className="aio-card m-4 p-5">
          <p>이번 자료에서 종목을 확인할 수 없습니다.</p>
          <Link to="/stock">종목 다시 찾기</Link>
        </section>
      </DataBoundary>
    );
  }
  const nameBySymbol = useMemo(() => {
    const map = new Map<string, string>();
    for (const r of screenerRows) {
      if (r.name && r.name !== r.symbol) map.set(r.symbol.toUpperCase(), r.name);
    }
    return map;
  }, [screenerRows]);

  return (
    <StockDossierView
      symbol={symbol}
      hasDossier={published}
      activeTab={activeTab}
      setTab={setTab}
      rowMatch={rowMatch}
      nameBySymbol={nameBySymbol}
      dossierResource={activeTab === 'thesis' ? { ...dossierResource, status: 'ready' } :
        published ? dossierResource : {
          ...dossierResource, status: 'partial', asOf: rowMatch?.asOf ?? null,
          partialNote: '이 종목의 상세 보고서는 아직 없습니다. 스크리너에서 확인된 지표만 표시합니다.',
        }}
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
      showAnnualTable={showAnnualTable}
      setShowAnnualTable={setShowAnnualTable}
      showFilings={showFilings}
      setShowFilings={setShowFilings}
      symbolTheses={thesisNotes.filter((n) => n.symbol.toUpperCase() === symbol)}
      hypothesis={hypothesis}
      setHypothesis={setHypothesis}
      falsification={falsification}
      setFalsification={setFalsification}
      nextCheckDate={nextCheckDate}
      setNextCheckDate={setNextCheckDate}
      onAddThesis={(dossier) => {
        if (!hypothesis.trim()) return;
        addThesisNote({
          symbol,
          snapshotId: snapshotId ?? null,
          capturedMetrics: {
            price: rowMatch?.price ?? dossier?.reverseDcfInputs.price ?? null,
            opMargin: rowMatch?.opMargin ?? null,
            pe: rowMatch?.pe ?? null,
            fpe: rowMatch?.fpe ?? null,
            mcap: rowMatch?.mcap ?? null,
            vs50: rowMatch?.vs50 ?? null,
            rankPercentile: rowMatch?.rankPercentile ?? null,
          },
          hypothesis: hypothesis.trim(),
          falsificationCriteria: falsification.trim(),
          nextCheckDate: nextCheckDate ? (nextCheckDate as ThesisNote['nextCheckDate']) : null,
          status: 'active',
        });
        setHypothesis('');
        setFalsification('');
        setNextCheckDate('');
      }}
      onUpdateThesisStatus={updateThesisStatus}
      onDeleteThesis={deleteThesisNote}
      onAskAi={onAskAi}
    />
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
  readonly showAnnualTable: boolean;
  readonly setShowAnnualTable: (v: boolean) => void;
  readonly showFilings: boolean;
  readonly setShowFilings: (v: boolean) => void;
  readonly symbolTheses: readonly ThesisNote[];
  readonly hypothesis: string;
  readonly setHypothesis: (v: string) => void;
  readonly falsification: string;
  readonly setFalsification: (v: string) => void;
  readonly nextCheckDate: string;
  readonly setNextCheckDate: (v: string) => void;
  readonly onAddThesis: (dossier: StockDossier | null) => void;
  readonly onUpdateThesisStatus: (id: string, status: ThesisNote['status']) => void;
  readonly onDeleteThesis: (id: string) => void;
  readonly onAskAi?: (section?: string, prompt?: string) => void;
}

function StockDossierView(props: StockDossierViewProps) {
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
    showAnnualTable,
    setShowAnnualTable,
    showFilings,
    setShowFilings,
  } = props;
  const dossier = dossierResource.data;
  const market = dossier?.market ?? rowMatch?.market ?? 'US';
  const decimals = market === 'KR' ? 0 : 2;

  // Technical metrics computed live from recentBars via @aio/domain (+ honest algebraic MA ref from rowMatch)
  const tech = useMemo(() => {
    const bars = dossier?.recentBars ?? [];
    if (bars.length === 0) return null;
    const closes = bars.map((b) => b.close);
    const last = bars[bars.length - 1]!;
    const hasFullHistory = bars.length >= 240;
    const hasMediumHistory = bars.length >= 60;
    const ma20 = smaLast(closes, 20);
    const rawMa50 = smaLast(closes, 50);
    const rawMa200 = smaLast(closes, 200);

    const refPrice = rowMatch?.price ?? last.close;
    const ma50FromRow =
      rowMatch?.vs50 !== null && rowMatch?.vs50 !== undefined && 1 + rowMatch.vs50 / 100 > 0
        ? refPrice / (1 + rowMatch.vs50 / 100)
        : null;
    const ma200FromRow =
      rowMatch?.vs200 !== null && rowMatch?.vs200 !== undefined && 1 + rowMatch.vs200 / 100 > 0
        ? refPrice / (1 + rowMatch.vs200 / 100)
        : null;

    const ma50 = rawMa50 ?? ma50FromRow;
    const ma200 = rawMa200 ?? ma200FromRow;
    const vs50 = rawMa50 !== null && rawMa50 > 0 ? ((last.close - rawMa50) / rawMa50) * 100 : (rowMatch?.vs50 ?? null);
    const vs200 =
      rawMa200 !== null && rawMa200 > 0 ? ((last.close - rawMa200) / rawMa200) * 100 : (rowMatch?.vs200 ?? null);
    const adr = (bars.length >= 45 ? adrPctOf(bars) : null) ?? rowMatch?.adrPct ?? adrPctOf(bars) ?? null;
    // Only compute Wilder RSI from bars when sufficient warmup history exists (>=45 bars);
    // otherwise use the full-history screener RSI so chart & screener never disagree.
    const rsi = (bars.length >= 45 ? rsiWilder(closes, 14) : null) ?? rowMatch?.rsi ?? rsiWilder(closes, 14) ?? null;
    const alignment = maOrder([last.close, ma20, ma50, ma200]);
    const ext50 = extensionInAdr(vs50, adr);
    // Never label a 20-day bar slice as 52-week high/low. Use full-year screener fields unless >=200 bars exist.
    const range52 = (() => {
      if (bars.length >= 200) return range52Position(bars);
      const pctFromHigh = rowMatch?.pctFrom52wHigh ?? null;
      const derivedHigh =
        rowMatch?.high52w ??
        (refPrice > 0 && pctFromHigh !== null && pctFromHigh > -99.5 ? refPrice / (1 + pctFromHigh / 100) : null);
      const derivedLow = rowMatch?.low52w ?? null;
      if (derivedHigh !== null || pctFromHigh !== null) {
        return {
          high: derivedHigh,
          low: derivedLow,
          pctFromHigh,
          position: rowMatch?.range52 ?? null,
        };
      }
      return null;
    })();
    const trend = classifyTrend({
      vs50,
      vs200,
      adrPct: adr,
      ret5d: rowMatch?.ret1w ?? null,
      positionOnly: rowMatch?.ret1w === null || rowMatch?.ret1w === undefined,
    });
    const vcp = detectVcp(bars);
    const swings = findSwingLevels(bars.slice(-180));

    const levels: PriceLevelLine[] = [];
    const nearSupport = swings.lows
      .filter((l) => l.price < last.close)
      .sort((a, b) => b.price - a.price)[0];
    const nearRes = swings.highs
      .filter((h) => h.price > last.close)
      .sort((a, b) => a.price - b.price)[0];
    if (nearSupport) levels.push({ price: nearSupport.price, label: '지지', kind: 'support' });
    if (nearRes) levels.push({ price: nearRes.price, label: '저항', kind: 'resistance' });
    if (vcp?.pivot) levels.push({ price: vcp.pivot, label: '피벗', kind: 'pivot' });

    const pctFromHigh = range52?.pctFromHigh ?? null;
    const pctFromHighIs52w =
      bars.length >= 200 || (rowMatch?.pctFrom52wHigh !== null && rowMatch?.pctFrom52wHigh !== undefined);

    return {
      last,
      barsLength: bars.length,
      hasFullHistory,
      ma20,
      ma50,
      ma200,
      vs50,
      vs200,
      adr,
      rsi,
      alignment,
      ext50,
      range52,
      pctFromHigh,
      pctFromHighIs52w,
      trend,
      vcp,
      levels,
    };
  }, [dossier?.recentBars, rowMatch?.adrPct, rowMatch?.high52w, rowMatch?.low52w, rowMatch?.pctFrom52wHigh, rowMatch?.price, rowMatch?.range52, rowMatch?.ret1w, rowMatch?.rsi, rowMatch?.vs200, rowMatch?.vs50]);

  // Reverse DCF computed live via @aio/domain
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

  // Base health verdict from @aio/domain
  const verdicts = useMemo(() => {
    if (!dossier) return [];
    return evaluateFundamentalVerdict({
      latest: dossier.financials.ttm ?? dossier.financials.annual[dossier.financials.annual.length - 1] ?? null,
      prior: dossier.financials.annual.length >= 2 ? dossier.financials.annual[dossier.financials.annual.length - 2] : null,
      forwardPe: rowMatch?.fpe ?? null,
      peerMedianForwardPe: null,
      peakEarningsCaution: false,
    });
  }, [dossier, rowMatch?.fpe]);

  const dupontLive = useMemo(() => {
    if (!dossier) return null;
    if (dossier.dupont.state === 'ready') return dossier.dupont;
    const annual = dossier.financials.annual;
    const latest = annual[annual.length - 1];
    if (!latest) return null;
    const prior = annual.length >= 2 ? annual[annual.length - 2] : null;
    const computed = computeDupont(latest, prior);
    return {
      state: computed.state === 'ready' ? 'ready' : 'missing',
      periodEnd: latest.periodEnd,
      basis: computed.basis,
      netMargin: computed.netMargin,
      assetTurnover: computed.assetTurnover,
      equityMultiplier: computed.equityMultiplier,
      roe: computed.roe,
      driver: null,
    } as const;
  }, [dossier]);

  const accrual = useMemo(() => {
    if (!dossier || dossier.financials.annual.length === 0) return null;
    const latest = dossier.financials.annual[dossier.financials.annual.length - 1]!;
    const prior = dossier.financials.annual.length >= 2 ? dossier.financials.annual[dossier.financials.annual.length - 2] : null;
    return computeAccrualRatio(latest, prior);
  }, [dossier]);

  // Full 3-Card Fundamental Verdict Trio (never an orphan 1-card row!)
  const fundamentalTrio = useMemo(() => {
    const healthBase = verdicts.find((v) => v.id === 'health');
    const healthCard = {
      id: 'health',
      title: '재무 건전성',
      value: healthBase?.word ?? (rowMatch?.fcfMargin !== null && rowMatch?.fcfMargin !== undefined ? `FCF ${rowMatch.fcfMargin.toFixed(1)}%` : '확인 대기'),
      tone: healthBase?.tone ?? 'neutral',
      badge: healthBase ? (healthBase.tone === 'favorable' ? '긍정적' : healthBase.tone === 'burden' ? '점검 필요' : '중립') : '참고',
    };

    const roeVal = dupontLive && dupontLive.state === 'ready' && dupontLive.roe !== null
      ? dupontLive.roe * 100
      : rowMatch?.roe ?? null;
    const opMarginVal = rowMatch?.opMargin ?? null;
    const profitabilityCard = {
      id: 'profitability',
      title: '수익성 · 자본효율',
      value:
        roeVal !== null
          ? `ROE ${roeVal.toFixed(1)}%`
          : opMarginVal !== null
            ? `영업이익률 ${opMarginVal.toFixed(1)}%`
            : '자료 없음',
      tone:
        roeVal !== null
          ? roeVal >= 15
            ? 'favorable'
            : roeVal >= 5
              ? 'neutral'
              : 'burden'
          : opMarginVal !== null
            ? opMarginVal >= 15
              ? 'favorable'
              : opMarginVal >= 5
                ? 'neutral'
                : 'burden'
            : 'unknown',
      badge:
        roeVal !== null
          ? roeVal >= 15
            ? '우수'
            : roeVal >= 5
              ? '보통'
              : '낮음'
          : opMarginVal !== null
            ? opMarginVal >= 15
              ? '고마진'
              : opMarginVal >= 5
                ? '보통'
                : '낮음'
            : '미확인',
    };

    const expectationCard = {
      id: 'expectation',
      title: '시장 기대치 · Reverse DCF',
      value:
        reverseDcf?.state === 'ready'
          ? `연 ${(reverseDcf.impliedGrowth * 100).toFixed(1)}% 성장`
          : reverseDcf?.state === 'above_range'
            ? `상한 ${(reverseDcf.bound * 100).toFixed(0)}%+`
            : reverseDcf?.state === 'below_range'
              ? `하한 ${(reverseDcf.bound * 100).toFixed(0)}%-`
              : reverseDcf?.state === 'financial_excluded'
                ? '금융업 적용 제외'
                : rowMatch?.pe !== null && rowMatch?.pe !== undefined
                  ? `P/E ${rowMatch.pe.toFixed(1)}x`
                  : '산출 불가',
      tone:
        reverseDcf?.state === 'ready'
          ? reverseDcf.impliedGrowth > 0.25
            ? 'burden'
            : reverseDcf.impliedGrowth < 0.08
              ? 'favorable'
              : 'neutral'
          : reverseDcf?.state === 'above_range'
            ? 'burden'
            : reverseDcf?.state === 'below_range'
              ? 'favorable'
              : reverseDcf?.state === 'financial_excluded'
                ? 'unknown'
                : 'neutral',
      badge:
        reverseDcf?.state === 'ready'
          ? reverseDcf.impliedGrowth > 0.25
            ? '높은 기대'
            : reverseDcf.impliedGrowth < 0.08
              ? '보수적 기대'
              : '중간 기대'
          : reverseDcf?.state === 'above_range'
            ? '매우 높은 기대'
            : reverseDcf?.state === 'below_range'
              ? '하한 미만'
              : reverseDcf?.state === 'financial_excluded'
                ? '적용 제외'
                : '참고',
    };

    return [healthCard, profitabilityCard, expectationCard];
  }, [dupontLive, reverseDcf, rowMatch?.fcfMargin, rowMatch?.opMargin, rowMatch?.pe, rowMatch?.roe, verdicts]);

  const annualSorted = useMemo(
    () => (dossier?.financials.annual ?? []).slice().sort((a, b) => a.periodEnd.localeCompare(b.periodEnd)),
    [dossier?.financials.annual],
  );

  const finCurrency = dossier?.financials.currency ?? (market === 'KR' ? 'KRW' : 'USD');
  const reverseDcfReasonKo = (
    state: string | undefined,
    raw: string | undefined,
  ): string => {
    if (state === 'scale_mismatch') return '공시 단위·통화 검증을 통과하지 못해 역 DCF 산출을 보류했습니다.';
    if (state === 'fcf_negative') return '잉여현금흐름(FCF)이 0 이하라 역 DCF를 산출할 수 없습니다.';
    if (state === 'financial_excluded') return '금융·은행 업종은 FCF 기반 역 DCF 적용 대상에서 제외됩니다.';
    if (state === 'rate_below_terminal') return '할인율이 영구성장률보다 높아야 역 DCF를 산출할 수 있습니다.';
    if (state === 'invalid_inputs') return '시가총액 또는 FCF 공시 자료가 부족해 역 DCF를 산출하지 않았습니다.';
    if (!raw) return '입력 자료가 부족해 역 DCF를 산출하지 않았습니다.';
    const lower = raw.toLowerCase();
    if (lower.includes('scale check')) return '공시 단위·통화 검증을 통과하지 못해 역 DCF 산출을 보류했습니다.';
    if (lower.includes('negative') || lower.includes('zero') || lower.includes('fcf')) {
      return '잉여현금흐름(FCF)이 0 이하이거나 누락되어 역 DCF를 산출할 수 없습니다.';
    }
    return raw;
  };
  const barsCount = dossier?.recentBars.length ?? 0;
  const priceChartTitle = barsCount >= 200 ? '1년 주가 추이' : `최근 ${barsCount}거래일 주가 추이`;
  const rsiValue = tech?.rsi ?? null;
  const rsiClamped = rsiValue !== null ? Math.max(0, Math.min(100, rsiValue)) : null;

  const renderChainToken = (raw: string) => {
    const trimmed = raw.trim();
    if (isStrictTickerToken(trimmed)) {
      const upper = trimmed.toUpperCase();
      const koName = nameBySymbol.get(upper);
      const isKrTicker = /\.(KS|KQ)$/i.test(upper);
      return (
        <Link
          key={raw}
          to={`/stock/${encodeURIComponent(trimmed)}`}
          className="inline-flex items-center gap-1 rounded-[4px] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[11px] no-underline hover:border-[var(--accent)]"
        >
          <span className="font-mono font-semibold text-[var(--accent)]">{trimmed}</span>
          {isKrTicker && koName ? <span className="text-[var(--text-secondary)]">{koName}</span> : null}
        </Link>
      );
    }
    return (
      <span
        key={raw}
        className="rounded-[var(--radius-pill)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2.5 py-0.5 text-[11.5px] text-[var(--text-secondary)]"
      >
        {trimmed}
      </span>
    );
  };

  return (
    <div className="flex flex-col">
      {/* Sticky 64px Unified Symbol Header */}
      <div className="sticky top-[var(--topbar-h)] z-20 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <div className="mx-auto flex min-h-[64px] w-full max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-2 sm:px-5">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={props.onBack}
              className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2.5 text-[12px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              이전 화면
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
                  <StatusBadge tone="muted">{sectorLabelKo((dossier?.profile.sector ?? rowMatch?.sector)!)}</StatusBadge>
                ) : null}
              </div>
              <div className="tabular text-[11px] text-[var(--text-muted)]">
                {rowMatch?.price != null
                  ? `${formatFullDate(rowMatch.asOf)} 종가 기준`
                  : dossier
                    ? `${formatFullDate(dossier.asOf)} 종가 기준`
                    : '기준일 확인 중'}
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
                  <span className="tabular text-[var(--text-secondary)]">
                    시총 {formatCompactMoney(rowMatch.mcap, market === 'KR' ? 'KRW' : 'USD')}
                  </span>
                ) : null}
              </div>
            </div>

            {props.heldQty > 0 ? (
              <StatusBadge tone="accent">보유 {props.heldQty.toLocaleString('en-US')}주</StatusBadge>
            ) : null}

            <button
              type="button"
              onClick={props.onToggleWatch}
              className={`inline-flex h-8 cursor-pointer items-center gap-1 rounded-[var(--radius-control)] border px-2.5 text-[12px] font-medium ${
                props.isWatched
                  ? 'border-[var(--status-warn-border)] bg-[var(--status-warn-bg)] text-[var(--status-warn)]'
                  : 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]'
              }`}
            >
              <Star className={`h-3.5 w-3.5 ${props.isWatched ? 'fill-current' : ''}`} />
              관심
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
              {label}
            </button>
          ))}
        </div>
      </div>

      <div {...pagePanel(activeTab)} className="mx-auto w-full max-w-[1440px] p-4 sm:p-5">
        {activeTab !== 'thesis' && (dossierResource.status === 'error' || !props.hasDossier) && rowMatch ? (
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--accent-soft)]/50 px-4 py-3 text-[12.5px] text-[var(--text-secondary)]">
              <span>
                <strong className="text-[var(--text-primary)]">{symbol}</strong>은 아직 개별 상세 분석 리포트(일봉·재무 원자료·공시)가 생성되지 않아{' '}
                <strong>스크리너 최신 스냅샷({formatFullDate(rowMatch.asOf)})</strong> 기준으로 요약 표시합니다.
              </span>
              {props.onAskAi ? (
                <button
                  type="button"
                  onClick={() => props.onAskAi?.(undefined, `${symbol} (${rowMatch.name})의 핵심 사업·실적 쟁점과 현재 주가 위치를 요약해 줘`)}
                  className="shrink-0 cursor-pointer rounded-[var(--radius-control)] border border-[var(--accent)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11.5px] font-semibold text-[var(--accent)] hover:bg-[var(--accent-soft)]"
                >
                  AI로 종목 조사
                </button>
              ) : null}
            </div>

            {(() => {
              const rowTrend = classifyTrend({
                vs50: rowMatch.vs50,
                vs200: rowMatch.vs200,
                adrPct: rowMatch.adrPct,
                ret5d: rowMatch.ret1w,
                positionOnly: rowMatch.ret1w === null,
              });
              return (
                <section className="grid grid-cols-1 gap-3 md:grid-cols-3">
                  <div className="aio-card flex items-center justify-between gap-3 p-4">
                    <div className="min-w-0">
                      <div className="text-[11.5px] font-medium text-[var(--text-muted)]">종합 팩터 백분위</div>
                      <div className="kpi-num mt-0.5 text-[20px] font-bold text-[var(--text-primary)]">
                        {rowMatch.rankPercentile !== null ? `${Math.round(rowMatch.rankPercentile)}백분위` : '자료 부족'}
                      </div>
                    </div>
                    <StatusBadge tone={rowMatch.rankPercentile !== null && rowMatch.rankPercentile >= 70 ? 'good' : 'muted'}>
                      {rowMatch.rankPercentile !== null ? `상위 ${Math.max(1, 100 - Math.round(rowMatch.rankPercentile))}%` : '미산출'}
                    </StatusBadge>
                  </div>

                  <div className="aio-card flex items-center justify-between gap-3 p-4">
                    <div className="min-w-0">
                      <div className="text-[11.5px] font-medium text-[var(--text-muted)]">기술적 위치</div>
                      <div className="mt-0.5 text-[18px] font-bold text-[var(--text-primary)]">
                        {rowTrend?.label ?? '판정 대기'}
                      </div>
                    </div>
                    <StatusBadge tone={rowTrend ? axisStateToTone(rowTrend.tone) : 'muted'}>
                      {rowMatch.vs50 !== null ? `50일선 ${rowMatch.vs50 > 0 ? '+' : ''}${rowMatch.vs50.toFixed(1)}%` : '참고'}
                    </StatusBadge>
                  </div>

                  <div className="aio-card flex items-center justify-between gap-3 p-4">
                    <div className="min-w-0">
                      <div className="text-[11.5px] font-medium text-[var(--text-muted)]">밸류에이션 · 수익성</div>
                      <div className="tabular mt-0.5 text-[18px] font-bold text-[var(--text-primary)]">
                        {rowMatch.pe !== null
                          ? `P/E ${rowMatch.pe.toFixed(1)}x`
                          : rowMatch.fpe !== null
                            ? `선행 P/E ${rowMatch.fpe.toFixed(1)}x`
                            : 'P/E 없음'}
                      </div>
                    </div>
                    <StatusBadge tone="muted">
                      {rowMatch.netMargin != null ? `순이익률 ${rowMatch.netMargin.toFixed(1)}%` : '요약'}
                    </StatusBadge>
                  </div>
                </section>
              );
            })()}

            <section className="aio-card p-4 sm:p-5">
              <h3 className="mb-3 m-0 text-[15px] font-bold text-[var(--text-primary)]">
                {activeTab === 'chart'
                  ? '스크리너 기술적 지표 요약'
                  : activeTab === 'financials'
                    ? '스크리너 밸류에이션 · 재무 지표 요약'
                    : '스크리너 핵심 지표 요약'}
              </h3>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4 tabular">
                {[
                  { label: '1D 등락', node: <SignedPctText value={rowMatch.ret1d} /> },
                  { label: '1W 등락', node: <SignedPctText value={rowMatch.ret1w} decimals={1} /> },
                  { label: '1M 등락', node: <SignedPctText value={rowMatch.ret1m} decimals={1} /> },
                  { label: '3M 등락', node: <SignedPctText value={rowMatch.ret3m} decimals={1} /> },
                  { label: '50일선 괴리', node: <SignedPctText value={rowMatch.vs50} decimals={1} /> },
                  { label: '200일선 괴리', node: <SignedPctText value={rowMatch.vs200} decimals={1} /> },
                  { label: 'RSI (14)', node: rowMatch.rsi !== null ? rowMatch.rsi.toFixed(1) : '—' },
                  { label: '일평균 변동폭 (ADR)', node: rowMatch.adrPct != null ? `${rowMatch.adrPct.toFixed(2)}%` : '—' },
                  { label: '52주 위치', node: rowMatch.range52 !== null ? `${Math.round(rowMatch.range52)}%` : '—' },
                  { label: '52주 고점 대비', node: <SignedPctText value={rowMatch.pctFrom52wHigh} decimals={1} /> },
                  { label: 'P/E (후행)', node: rowMatch.pe !== null ? `${rowMatch.pe.toFixed(1)}x` : '—' },
                  { label: '선행 P/E', node: rowMatch.fpe !== null ? `${rowMatch.fpe.toFixed(1)}x` : '—' },
                  { label: 'ROE', node: formatPct(rowMatch.roe, 1) },
                  { label: '순이익률', node: formatPct(rowMatch.netMargin, 1) },
                  { label: '영업이익률', node: formatPct(rowMatch.opMargin, 1) },
                  { label: '매출 성장률', node: <SignedPctText value={rowMatch.revGrowth} decimals={1} /> },
                ].map((m) => (
                  <div key={m.label} className="rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/65 px-3 py-2">
                    <div className="text-[11px] text-[var(--text-muted)]">{m.label}</div>
                    <div className="mt-0.5 text-[14px] font-bold text-[var(--text-primary)]">{m.node}</div>
                  </div>
                ))}
              </div>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3 text-[12px] text-[var(--text-muted)]">
                <span>
                  {activeTab === 'chart'
                    ? '일봉 캔들 차트와 지지·저항선은 개별 상세 리포트가 생성된 종목에서 확인할 수 있습니다.'
                    : activeTab === 'financials'
                      ? '5개년 재무 표·SEC 공시·역 DCF 모델은 개별 상세 리포트가 생성된 종목에서 확인할 수 있습니다.'
                      : '내 논지 & 복기 탭에서는 리포트 생성 여부와 관계없이 바로 투자 가설을 기록할 수 있습니다.'}
                </span>
                <button
                  type="button"
                  onClick={() => setTab('thesis')}
                  className="cursor-pointer border-0 bg-transparent p-0 text-[12px] font-semibold text-[var(--accent)] hover:underline"
                >
                  내 논지 기록하기 →
                </button>
              </div>
            </section>
          </div>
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
          {!dossier && rowMatch && (
            <section className="aio-card space-y-3 p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="m-0 text-[15px] font-bold text-[var(--text-primary)]">
                  종가 기준 핵심 지표 · {formatFullDate(rowMatch.asOf)}
                </h3>
                <div className="flex flex-wrap items-center gap-1.5">
                  {rowMatch.pctFrom52wHigh !== null && rowMatch.pctFrom52wHigh !== undefined && rowMatch.pctFrom52wHigh >= -1.5 ? (
                    <StatusBadge tone="good">52주 신고가 근접 ({rowMatch.pctFrom52wHigh.toFixed(1)}%)</StatusBadge>
                  ) : null}
                  {rowMatch.vs50 !== null && rowMatch.vs200 !== null ? (
                    <StatusBadge tone={rowMatch.vs50 >= 0 && rowMatch.vs200 >= 0 ? 'good' : rowMatch.vs50 < 0 && rowMatch.vs200 < 0 ? 'bad' : 'warn'}>
                      {rowMatch.vs50 >= 0 && rowMatch.vs200 >= 0 ? '50·200일선 상회' : rowMatch.vs50 < 0 && rowMatch.vs200 < 0 ? '50·200일선 하회' : '혼조 구간'}
                    </StatusBadge>
                  ) : null}
                </div>
              </div>
              <dl className="m-0 grid grid-cols-2 gap-3 tabular sm:grid-cols-4">
                {[
                  ['1일 수익률', formatPct(rowMatch.ret1d)],
                  ['1주 수익률', formatPct(rowMatch.ret1w)],
                  ['1개월 수익률', formatPct(rowMatch.ret1m)],
                  ['52주 고점 대비', rowMatch.pctFrom52wHigh != null ? `${rowMatch.pctFrom52wHigh.toFixed(1)}%` : '—'],
                  ['50일선 이격률', formatPct(rowMatch.vs50)],
                  ['200일선 이격률', formatPct(rowMatch.vs200)],
                  ['RSI (14)', rowMatch.rsi !== null ? rowMatch.rsi.toFixed(1) : '—'],
                  ['선행 P/E / 후행 P/E', rowMatch.fpe !== null ? `${rowMatch.fpe.toFixed(1)}x` : rowMatch.pe !== null ? `${rowMatch.pe.toFixed(1)}x` : '—'],
                  ['영업이익률', formatPct(rowMatch.opMargin)],
                  ['FCF 마진', formatPct(rowMatch.fcfMargin)],
                  ['자기자본이익률(ROE)', formatPct(rowMatch.roe)],
                  ['52주 범위 위치', rowMatch.range52 !== null ? `${rowMatch.range52.toFixed(0)}%` : '—'],
                ].map(([label, value]) => (
                  <div key={label} className="rounded-[var(--radius-control)] bg-[var(--bg-subtle)]/70 p-2.5">
                    <dt className="text-[11px] text-[var(--text-muted)]">{label}</dt>
                    <dd className="m-0 mt-0.5 text-[14px] font-bold text-[var(--text-primary)]">{value}</dd>
                  </div>
                ))}
              </dl>
              {activeTab === 'chart' && <p className="m-0 text-[12px] text-[var(--text-muted)]">상세 일봉 차트 이력은 아직 연결되지 않았습니다.</p>}
              {activeTab === 'financials' && <p className="m-0 text-[12px] text-[var(--text-muted)]">연간 재무제표 공시 상세는 아직 연결되지 않았습니다.</p>}
            </section>
          )}
          {dossier && activeTab === 'overview' ? (
            <div className="flex flex-col gap-4">
              {/* 3-Column Executive Verdict Strip */}
              <section className="grid grid-cols-1 gap-3 md:grid-cols-3" aria-label="종목 핵심 요약">
                <div className="aio-card flex items-center justify-between gap-3 p-4">
                  <div className="min-w-0">
                    <div className="text-[11.5px] font-medium text-[var(--text-muted)]">재무 건전성</div>
                    <div className="mt-0.5 truncate text-[17px] font-bold text-[var(--text-primary)]">
                      {fundamentalTrio[0]!.value}
                    </div>
                  </div>
                  <StatusBadge tone={axisStateToTone(fundamentalTrio[0]!.tone)}>
                    {fundamentalTrio[0]!.badge}
                  </StatusBadge>
                </div>

                <div className="aio-card flex items-center justify-between gap-3 p-4">
                  <div className="min-w-0">
                    <div className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[var(--text-muted)]">
                      <span>시장 기대치 · Reverse DCF</span>
                      <TermTip term="reverseDcf" />
                    </div>
                    <div className="tabular mt-0.5 truncate text-[17px] font-bold text-[var(--text-primary)]">
                      {fundamentalTrio[2]!.value}
                    </div>
                  </div>
                  <StatusBadge tone={axisStateToTone(fundamentalTrio[2]!.tone)}>
                    {fundamentalTrio[2]!.badge}
                  </StatusBadge>
                </div>

                <div className="aio-card flex items-center justify-between gap-3 p-4">
                  <div className="min-w-0">
                    <div className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[var(--text-muted)]">
                      <span>기술적 위치</span>
                      <TermTip term="vs50" align="right" />
                    </div>
                    <div className="mt-0.5 truncate text-[17px] font-bold text-[var(--text-primary)]">
                      {tech?.trend?.label ?? '데이터 대기'}
                    </div>
                  </div>
                  {tech?.trend ? (
                    <StatusBadge tone={axisStateToTone(tech.trend.tone)}>
                      {tech.vs50 !== null ? `50일선 ${tech.vs50 > 0 ? '+' : ''}${tech.vs50.toFixed(1)}%` : '참고'}
                    </StatusBadge>
                  ) : (
                    <StatusBadge tone="muted">없음</StatusBadge>
                  )}
                </div>
              </section>

              <div className="grid grid-cols-1 items-stretch gap-4 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
                <div className="flex flex-col gap-4">
                  <section className="aio-card p-4 sm:p-5">
                    <div className="mb-2 flex items-center justify-between">
                      <h3 className="m-0 text-[15px] font-bold text-[var(--text-primary)]">{priceChartTitle}</h3>
                      <button
                        type="button"
                        onClick={() => setTab('chart')}
                        className="cursor-pointer border-0 bg-transparent text-[12px] font-medium text-[var(--accent)] hover:underline"
                      >
                        캔들 차트 열기 →
                      </button>
                    </div>
                    <PriceLineChart
                      bars={dossier.recentBars}
                      height={240}
                      decimals={decimals}
                      ma50Ref={tech?.ma50 ?? null}
                      ma200Ref={tech?.ma200 ?? null}
                    />
                  </section>

                  <section className="aio-card flex-1 space-y-3 p-4 sm:p-5">
                    <h3 className="m-0 text-[15px] font-bold text-[var(--text-primary)]">사업 개요 및 밸류체인</h3>
                    <p className="m-0 text-[13.5px] leading-relaxed text-[var(--text-secondary)]">
                      {dossier.profile.summary || '등록된 사업 요약이 없습니다.'}
                    </p>
                    <div className="space-y-2.5 border-t border-[var(--border-subtle)] pt-3 text-[12px]">
                      {dossier.valueChain.layer ? (
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="w-16 shrink-0 font-medium text-[var(--text-muted)]">공급망 층</span>
                          <Link
                            to="/library?tab=atlas"
                            className="rounded-[var(--radius-pill)] border border-[var(--border-strong)] bg-[var(--accent-soft)] px-2.5 py-0.5 font-semibold text-[var(--accent)] no-underline hover:border-[var(--accent)]"
                          >
                            {valueChainLayerKo(dossier.valueChain.layer)}
                          </Link>
                        </div>
                      ) : null}
                      {dossier.valueChain.upstream.length > 0 ? (
                        <div className="flex flex-wrap items-start gap-1.5">
                          <span className="w-16 shrink-0 pt-0.5 font-medium text-[var(--text-muted)]">상류</span>
                          <div className="flex flex-1 flex-wrap gap-1.5">
                            {dossier.valueChain.upstream.map((item) => renderChainToken(item))}
                          </div>
                        </div>
                      ) : null}
                      {dossier.valueChain.downstream.length > 0 ? (
                        <div className="flex flex-wrap items-start gap-1.5">
                          <span className="w-16 shrink-0 pt-0.5 font-medium text-[var(--text-muted)]">하류</span>
                          <div className="flex flex-1 flex-wrap gap-1.5">
                            {dossier.valueChain.downstream.map((item) => renderChainToken(item))}
                          </div>
                        </div>
                      ) : null}
                      {dossier.valueChain.peers.length > 0 ? (
                        <div className="flex flex-wrap items-start gap-1.5">
                          <span className="w-16 shrink-0 pt-0.5 font-medium text-[var(--text-muted)]">동종</span>
                          <div className="flex flex-1 flex-wrap gap-1.5">
                            {dossier.valueChain.peers.map((item) => renderChainToken(item))}
                          </div>
                        </div>
                      ) : null}
                    </div>
                  </section>
                </div>

                <div className="flex flex-col gap-4">
                  {/* Bull / Bear */}
                  <section className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="aio-card border-t-[3px] border-t-[var(--status-good)] p-4">
                      <h3 className="mb-2.5 m-0 text-[13.5px] font-bold text-[var(--status-good)]">강세 논리</h3>
                      {dossier.thesisAngles.bull.length === 0 ? (
                        <p className="m-0 text-[12px] text-[var(--text-muted)]">등록된 강세 쟁점이 없습니다.</p>
                      ) : (
                        <ul className="m-0 list-disc space-y-2 pl-4 text-[13px] leading-relaxed text-[var(--text-primary)]">
                          {dossier.thesisAngles.bull.map((b, i) => (
                            <li key={i}>{b}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                    <div className="aio-card border-t-[3px] border-t-[var(--status-bad)] p-4">
                      <h3 className="mb-2.5 m-0 text-[13.5px] font-bold text-[var(--status-bad)]">약세 · 리스크 논리</h3>
                      {dossier.thesisAngles.bear.length === 0 ? (
                        <p className="m-0 text-[12px] text-[var(--text-muted)]">등록된 약세 쟁점이 없습니다.</p>
                      ) : (
                        <ul className="m-0 list-disc space-y-2 pl-4 text-[13px] leading-relaxed text-[var(--text-primary)]">
                          {dossier.thesisAngles.bear.map((b, i) => (
                            <li key={i}>{b}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </section>

                  {dossier.thesisAngles.issues.length > 0 ? (
                    <section className="aio-card p-4">
                      <h3 className="mb-2 m-0 text-[13px] font-bold text-[var(--text-primary)]">핵심 점검 쟁점</h3>
                      <ul className="m-0 list-disc space-y-1 pl-4 text-[13px] text-[var(--text-secondary)]">
                        {dossier.thesisAngles.issues.map((item, i) => (
                          <li key={i}>{item}</li>
                        ))}
                      </ul>
                    </section>
                  ) : null}

                  {/* Consensus Earnings & Surprise Card */}
                  {dossier.consensus ? (
                    <section className="aio-card space-y-3 p-4" aria-label="실적 컨센서스 및 서프라이즈">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="m-0 text-[15px] font-bold text-[var(--text-primary)]">
                          실적 컨센서스 · 서프라이즈
                        </h3>
                        <span className="tabular text-[11px] text-[var(--text-muted)]">
                          {dossier.consensus.asOf} 기준
                          {dossier.consensus.analystsCount !== null ? ` · 최소 ${dossier.consensus.analystsCount}명 추정` : ''}
                        </span>
                      </div>

                      <div className="grid grid-cols-3 gap-2 text-center tabular">
                        <div className="rounded-[var(--radius-control)] bg-[var(--bg-subtle)] p-2.5">
                          <div className="text-[10.5px] text-[var(--text-muted)]">향후 4Q 예상 EPS</div>
                          <div className="mt-0.5 text-[16px] font-bold text-[var(--text-primary)]">
                            {dossier.consensus.fwdEps !== null ? `$${dossier.consensus.fwdEps.toFixed(2)}` : '—'}
                          </div>
                          {dossier.consensus.fwdLo !== null && dossier.consensus.fwdHi !== null ? (
                            <div className="text-[10px] text-[var(--text-muted)]">
                              ${dossier.consensus.fwdLo.toFixed(1)} ~ ${dossier.consensus.fwdHi.toFixed(1)}
                            </div>
                          ) : null}
                        </div>
                        <div className="rounded-[var(--radius-control)] bg-[var(--bg-subtle)] p-2.5">
                          <div className="text-[10.5px] text-[var(--text-muted)]">예상 EPS 성장률</div>
                          <div className="mt-0.5 text-[16px] font-bold">
                            <SignedPctText value={dossier.consensus.impliedGrowthPct} decimals={1} />
                          </div>
                          <div className="text-[10px] text-[var(--text-muted)]">
                            직전 4Q {dossier.consensus.trailingEps !== null ? `$${dossier.consensus.trailingEps.toFixed(2)}` : '—'}
                          </div>
                        </div>
                        <div className="rounded-[var(--radius-control)] bg-[var(--bg-subtle)] p-2.5">
                          <div className="text-[10.5px] text-[var(--text-muted)]">4주 추정치 변동</div>
                          <div className="mt-0.5 flex items-center justify-center gap-1.5 text-[13px] font-bold">
                            <span className="text-[var(--status-good)]">↑{dossier.consensus.up4w ?? 0}</span>
                            <span className="text-[var(--text-muted)]">/</span>
                            <span className="text-[var(--status-bad)]">↓{dossier.consensus.down4w ?? 0}</span>
                          </div>
                          <div className="text-[10px] text-[var(--text-muted)]">상향 / 하향 건수</div>
                        </div>
                      </div>

                      {dossier.consensus.history.length > 0 ? (
                        <div className="space-y-1.5 border-t border-[var(--border-subtle)] pt-2.5">
                          <div className="text-[11px] font-semibold text-[var(--text-muted)]">최근 분기 실적 vs 예상</div>
                          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                            {dossier.consensus.history.slice(0, 4).map((h) => (
                              <div
                                key={h.period}
                                className="rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1.5 text-[11px] tabular"
                              >
                                <div className="text-[var(--text-muted)]">{h.period}</div>
                                <div className="font-bold text-[var(--text-primary)]">
                                  {h.actual !== null ? `$${h.actual.toFixed(2)}` : '—'}
                                  <span className="ml-1 font-normal text-[var(--text-muted)]">
                                    / {h.consensus !== null ? `$${h.consensus.toFixed(2)}` : '—'}
                                  </span>
                                </div>
                                <SignedPctText value={h.surprisePct} decimals={1} className="text-[10.5px] font-semibold" />
                              </div>
                            ))}
                          </div>
                        </div>
                      ) : null}
                    </section>
                  ) : null}

                  {/* Primary Verified Catalysts */}
                  <section className="aio-card flex-1 p-4">
                    <h3 className="mb-2 m-0 text-[15px] font-bold text-[var(--text-primary)]">검증된 주요 사건 · 공시</h3>
                    {dossier.catalysts.length === 0 ? (
                      <p className="m-0 rounded-[var(--radius-control)] bg-[var(--bg-subtle)] px-3 py-6 text-center text-[12px] text-[var(--text-muted)]">
                        연결된 1차 사건·보도가 없습니다.
                      </p>
                    ) : (
                      <ul className="m-0 flex list-none flex-col divide-y divide-[var(--border-subtle)] p-0">
                        {dossier.catalysts.slice(0, 5).map((cat) => (
                          <li key={cat.id} className="py-2.5 first:pt-1 last:pb-1">
                            <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
                              <span className="inline-flex items-center rounded-[var(--radius-pill)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2 py-0 text-[10px] font-semibold text-[var(--text-secondary)]">
                                {categoryLabelKo(cat.category)}
                              </span>
                              <span>{cat.source}</span>
                              <span className="tabular">{catalystLabel(cat)}</span>
                            </div>
                            <div className="mt-1 flex items-start justify-between gap-2">
                              <span className="text-[13px] font-medium text-[var(--text-primary)]">
                                {/^SEC\s+8-K\s+EX-99\.1$/i.test(cat.headline.trim())
                                  ? 'SEC 8-K 주요사항 공시 (보도자료 EX-99.1)'
                                  : cat.headline}
                              </span>
                              {cat.sourceUrl ? (
                                <a
                                  href={cat.sourceUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="shrink-0 text-[var(--text-muted)] hover:text-[var(--accent)]"
                                >
                                  <ExternalLink className="h-3.5 w-3.5" />
                                </a>
                              ) : null}
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>
                </div>
              </div>
            </div>
          ) : null}

          {dossier && activeTab === 'chart' ? (
            <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_336px]">
              <section className="aio-card space-y-4 p-4 sm:p-5">
                <CandleChart
                  bars={dossier.recentBars}
                  height={440}
                  priceLevels={tech?.levels ?? []}
                  decimals={decimals}
                  ma50Ref={tech?.ma50 ?? null}
                  ma200Ref={tech?.ma200 ?? null}
                />

                {/* Compact RSI(14) Visual Zone Bar */}
                <div className="rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/75 p-3">
                  <div className="mb-1.5 flex items-center justify-between text-[12px]">
                    <span className="font-semibold text-[var(--text-primary)]">RSI (14) 모멘텀 구간</span>
                    <div className="flex items-center gap-2">
                      <span className="tabular font-bold text-[var(--text-primary)]">
                        {rsiValue !== null ? rsiValue.toFixed(1) : '—'}
                      </span>
                      {rsiValue !== null ? (
                        <StatusBadge tone={rsiValue >= 70 ? 'warn' : rsiValue <= 30 ? 'accent' : 'muted'}>
                          {rsiValue >= 70 ? '과매수 (70+)' : rsiValue <= 30 ? '과매도 (30-)' : '중립 범위'}
                        </StatusBadge>
                      ) : null}
                    </div>
                  </div>
                  <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-[var(--border-subtle)]">
                    <div className="absolute bottom-0 left-0 top-0 w-[30%] bg-[var(--accent)]/25" />
                    <div className="absolute bottom-0 right-0 top-0 w-[30%] bg-[var(--status-warn)]/25" />
                    <div className="absolute bottom-0 left-[30%] top-0 w-px bg-[var(--border-strong)]" />
                    <div className="absolute bottom-0 left-[70%] top-0 w-px bg-[var(--border-strong)]" />
                    {rsiClamped !== null ? (
                      <div
                        className="absolute top-1/2 h-4 w-2 -translate-x-1/2 -translate-y-1/2 rounded-[2px] border border-[var(--bg-surface)] bg-[var(--text-primary)] shadow-xs"
                        style={{ left: `${rsiClamped}%` }}
                      />
                    ) : null}
                  </div>
                  <div className="tabular mt-1 flex justify-between text-[10.5px] text-[var(--text-muted)]">
                    <span>0</span>
                    <span>30 과매도</span>
                    <span>50</span>
                    <span>70 과매수</span>
                    <span>100</span>
                  </div>
                </div>
              </section>

              <aside className="aio-card flex flex-col gap-3 p-4 sm:p-5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="m-0 text-[15px] font-bold text-[var(--text-primary)]">기술적 위치 요약</h3>
                  {props.onAskAi ? (
                    <button
                      type="button"
                      onClick={() =>
                        props.onAskAi?.(
                          'charts',
                          `${symbol}의 이동평균선 위치, RSI, 지지·저항 구간을 종합적으로 해석해 줘`,
                        )
                      }
                      className="cursor-pointer rounded-[var(--radius-pill)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 py-0.5 text-[11px] font-semibold text-[var(--accent)] hover:bg-[var(--accent-soft)]"
                    >
                      AI 차트 해설
                    </button>
                  ) : null}
                </div>
                {tech ? (
                  <p className="m-0 rounded-[var(--radius-control)] bg-[var(--bg-subtle)] p-2.5 text-[12px] leading-relaxed text-[var(--text-primary)]">
                    {[
                      tech.trend ? `추세는 '${tech.trend.label}' 구간` : null,
                      tech.alignment ? `이동평균 ${MA_ORDER_LABEL[tech.alignment]}` : null,
                      tech.vs50 !== null ? `50일선 대비 ${tech.vs50 > 0 ? '+' : ''}${tech.vs50.toFixed(1)}%` : null,
                      tech.rsi !== null
                        ? tech.rsi >= 70
                          ? `RSI ${Math.round(tech.rsi)}(단기 과열)`
                          : tech.rsi <= 30
                            ? `RSI ${Math.round(tech.rsi)}(과매도)`
                            : `RSI ${Math.round(tech.rsi)}(중립)`
                        : null,
                      tech.vcp ? `VCP 단계: ${VCP_STAGE_KO[tech.vcp.vcpStage] ?? tech.vcp.vcpStage}` : null,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                ) : null}
                {tech ? (
                  <div className="divide-y divide-[var(--border-subtle)] text-[13px]">
                    {[
                      {
                        label: '추세 분류',
                        val: tech.trend ? <StatusBadge tone={axisStateToTone(tech.trend.tone)}>{tech.trend.label}</StatusBadge> : '—',
                      },
                      {
                        label: '이동평균 배열',
                        val: tech.alignment ? (
                          <StatusBadge
                            tone={
                              tech.alignment === 'up'
                                ? 'good'
                                : tech.alignment === 'down'
                                  ? 'bad'
                                  : 'muted'
                            }
                          >
                            {MA_ORDER_LABEL[tech.alignment]}
                          </StatusBadge>
                        ) : (
                          '—'
                        ),
                      },
                      { label: '50일선 괴리', val: <SignedPctText value={tech.vs50} decimals={1} /> },
                      { label: '200일선 괴리', val: <SignedPctText value={tech.vs200} decimals={1} /> },
                      {
                        label: '이격도 (ADR 배수)',
                        val:
                          tech.ext50 !== null ? (
                            <span
                              className={
                                Math.abs(tech.ext50) >= 4
                                  ? 'text-[var(--status-warn)]'
                                  : 'text-[var(--text-primary)]'
                              }
                            >
                              {tech.ext50 > 0 ? '+' : ''}
                              {tech.ext50.toFixed(1)}x
                            </span>
                          ) : (
                            '—'
                          ),
                      },
                      {
                        label: 'RSI (14)',
                        val:
                          tech.rsi !== null ? (
                            <span
                              className={
                                tech.rsi >= 70
                                  ? 'text-[var(--status-warn)]'
                                  : tech.rsi <= 30
                                    ? 'text-[var(--accent)]'
                                    : 'text-[var(--text-primary)]'
                              }
                            >
                              {tech.rsi.toFixed(1)}
                            </span>
                          ) : (
                            '—'
                          ),
                      },
                      { label: '일평균 변동폭 (ADR)', val: tech.adr !== null ? `${tech.adr.toFixed(2)}%` : '—' },
                      {
                        label: 'VCP 단계',
                        val: tech.vcp ? (
                          <StatusBadge tone={tech.vcp.vcpScore >= 60 ? 'good' : 'muted'}>
                            {VCP_STAGE_KO[tech.vcp.vcpStage] ?? tech.vcp.vcpStage} ({tech.vcp.vcpScore}점)
                          </StatusBadge>
                        ) : rowMatch?.vcpScore !== null && rowMatch?.vcpScore !== undefined ? (
                          <StatusBadge tone={rowMatch.vcpScore >= 60 ? 'good' : 'muted'}>
                            점수 {Math.round(rowMatch.vcpScore)}점
                          </StatusBadge>
                        ) : (
                          '—'
                        ),
                      },
                      { label: '52주 고가', val: tech.range52?.high != null ? formatPrice(tech.range52.high, market) : '—' },
                      { label: '52주 저가', val: tech.range52?.low != null ? formatPrice(tech.range52.low, market) : '—' },
                      { label: '52주 고점 대비', val: <SignedPctText value={tech.range52?.pctFromHigh} decimals={1} /> },
                    ].map((item) => (
                      <div key={item.label} className="flex items-center justify-between gap-2 py-2 first:pt-0 last:pb-0">
                        <span className="text-[var(--text-secondary)]">{item.label}</span>
                        <span className="tabular font-semibold text-[var(--text-primary)]">{item.val}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="m-0 text-[12px] text-[var(--text-muted)]">일봉 데이터가 부족합니다.</p>
                )}
              </aside>
            </div>
          ) : null}

          {dossier && activeTab === 'financials' ? (
            <div className="flex flex-col gap-4">
              {/* Full 3-Column Fundamental Verdict Trio */}
              <section className="grid grid-cols-1 gap-3 md:grid-cols-3">
                {fundamentalTrio.map((card) => (
                  <div key={card.id} className="aio-card flex items-center justify-between gap-3 p-4">
                    <div className="min-w-0">
                      <div className="text-[12px] text-[var(--text-secondary)]">{card.title}</div>
                      <div className="tabular mt-0.5 truncate text-[18px] font-bold text-[var(--text-primary)]">
                        {card.value}
                      </div>
                    </div>
                    <StatusBadge tone={axisStateToTone(card.tone)}>{card.badge}</StatusBadge>
                  </div>
                ))}
              </section>

              {/* 2×2 Financial Trend Charts (collapsed cleanly when annual disclosures are absent) */}
              {annualSorted.length === 0 ? (
                <section className="aio-card flex flex-wrap items-center justify-between gap-3 p-5">
                  <div className="space-y-1">
                    <div className="text-[14px] font-bold text-[var(--text-primary)]">
                      연간 재무제표 공시 ({market === 'KR' ? 'K-IFRS · DART' : 'US-GAAP'}) 적재 대기
                    </div>
                    <p className="m-0 text-[12.5px] leading-relaxed text-[var(--text-secondary)]">
                      이 종목은 현재 스냅샷에 연간 손익·현금흐름 원자료가 연결되지 않아 매출·영업이익·FCF 추이와 역 DCF 산출을 보류했습니다. 개요 탭의 사업 밸류체인·쟁점과 차트 탭의 기술적 분석을 참고해 주세요.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setTab('overview')}
                      className="cursor-pointer rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-[12px] font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
                    >
                      개요 &amp; 쟁점 보기
                    </button>
                    <button
                      type="button"
                      onClick={() => setTab('chart')}
                      className="cursor-pointer rounded-[var(--radius-control)] border border-[var(--accent)] bg-[var(--accent-soft)] px-3 py-1.5 text-[12px] font-semibold text-[var(--accent)] hover:opacity-90"
                    >
                      차트 분석 보기
                    </button>
                  </div>
                </section>
              ) : (
                <section className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  <FinancialMetricChart
                    title={`매출 (${finCurrency})`}
                    unit="money"
                    currency={finCurrency}
                    points={annualSorted.map((p) => ({ label: p.fiscalLabel, value: p.revenue }))}
                  />
                  <FinancialMetricChart
                    title={`영업이익 (${finCurrency})`}
                    unit="money"
                    currency={finCurrency}
                    points={annualSorted.map((p) => ({ label: p.fiscalLabel, value: p.operatingIncome }))}
                  />
                  <FinancialMetricChart
                    title={`잉여현금흐름 FCF (${finCurrency})`}
                    unit="money"
                    currency={finCurrency}
                    points={annualSorted.map((p) => ({
                      label: p.fiscalLabel,
                      value: p.operatingCashFlow !== null && p.capex !== null ? p.operatingCashFlow - p.capex : null,
                    }))}
                  />
                  <FinancialMetricChart
                    title="순이익률 (%)"
                    unit="pct"
                    points={annualSorted.map((p) => ({
                      label: p.fiscalLabel,
                      value: p.revenue && p.revenue > 0 && p.netIncome !== null ? (p.netIncome / p.revenue) * 100 : null,
                    }))}
                  />
                </section>
              )}

              {/* Reverse DCF + DuPont 3-Factor */}
              <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <div className="aio-card space-y-3 p-4 sm:p-5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="m-0 text-[16px] font-bold text-[var(--text-primary)]">역 DCF 시장 기대 성장률</h3>
                    <span className="tabular text-[11px] text-[var(--text-muted)]">
                      {dossier.reverseDcfInputs.periodEnd ? `기준 ${dossier.reverseDcfInputs.periodEnd}` : ''}
                    </span>
                  </div>
                  {reverseDcf?.state === 'ready' ||
                  reverseDcf?.state === 'above_range' ||
                  reverseDcf?.state === 'below_range' ||
                  reverseDcf?.state === 'rate_below_terminal' ? (
                    <div className="grid grid-cols-2 gap-3 text-[12px]">
                      <label className="flex flex-col gap-1">
                        <span className="flex justify-between text-[var(--text-secondary)]">
                          <span>할인율</span>
                          <span className="tabular font-semibold text-[var(--text-primary)]">{discountRatePct.toFixed(1)}%</span>
                        </span>
                        <input
                          type="range"
                          min={5}
                          max={16}
                          step={0.5}
                          value={discountRatePct}
                          onChange={(e) => setDiscountRatePct(Number(e.target.value))}
                          className="accent-[var(--accent)]"
                        />
                      </label>
                      <label className="flex flex-col gap-1">
                        <span className="flex justify-between text-[var(--text-secondary)]">
                          <span>영구성장률</span>
                          <span className="tabular font-semibold text-[var(--text-primary)]">{terminalGrowthPct.toFixed(1)}%</span>
                        </span>
                        <input
                          type="range"
                          min={0.5}
                          max={4.5}
                          step={0.25}
                          value={terminalGrowthPct}
                          onChange={(e) => setTerminalGrowthPct(Number(e.target.value))}
                          className="accent-[var(--accent)]"
                        />
                      </label>
                    </div>
                  ) : null}
                  <div className="rounded-[var(--radius-control)] bg-[var(--bg-subtle)] p-3.5">
                    {reverseDcf?.state === 'ready' ? (
                      <div className="space-y-1.5">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="text-[12px] text-[var(--text-secondary)]">향후 10년 내재 FCF 연평균 성장률</span>
                          <span className="kpi-num text-[24px] font-bold text-[var(--accent)]">
                            {(reverseDcf.impliedGrowth * 100).toFixed(1)}%
                          </span>
                        </div>
                        {dossier.reverseDcfInputs.revenueCagr !== null ? (
                          <p className="m-0 text-[11.5px] text-[var(--text-secondary)] tabular">
                            과거 매출 CAGR {dossier.reverseDcfInputs.revenueCagr.toFixed(1)}% 대비{' '}
                            {reverseDcf.impliedGrowth * 100 > dossier.reverseDcfInputs.revenueCagr
                              ? '시장이 더 높은 성장을 선반영하고 있습니다.'
                              : '과거 성장 속도보다 보수적인 기대가 반영되어 있습니다.'}
                          </p>
                        ) : null}
                      </div>
                    ) : reverseDcf?.state === 'above_range' ? (
                      <span className="text-[13px] font-medium text-[var(--status-warn)]">
                        탐색 상한({(reverseDcf.bound * 100).toFixed(0)}%)을 초과하는 높은 기대치가 반영돼 있습니다.
                      </span>
                    ) : reverseDcf?.state === 'below_range' ? (
                      <span className="text-[13px] font-medium text-[var(--text-secondary)]">
                        탐색 하한({(reverseDcf.bound * 100).toFixed(0)}%) 미만의 성장률이 반영돼 있습니다.
                      </span>
                    ) : (
                      <span className="text-[13px] text-[var(--text-secondary)]">
                        {reverseDcfReasonKo(reverseDcf?.state, reverseDcf && 'reason' in reverseDcf ? reverseDcf.reason : undefined)}
                      </span>
                    )}
                  </div>
                </div>

                <div className="aio-card space-y-3 p-4 sm:p-5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="m-0 text-[16px] font-bold text-[var(--text-primary)]">듀폰 3요인 분해</h3>
                    {dupontLive?.periodEnd ? (
                      <span className="tabular text-[11px] text-[var(--text-muted)]">기준 {dupontLive.periodEnd}</span>
                    ) : null}
                  </div>
                  {dupontLive && dupontLive.state === 'ready' ? (
                    <>
                      <div className="grid grid-cols-3 gap-2 text-center">
                        <div className="rounded-[var(--radius-control)] bg-[var(--bg-subtle)] p-2.5">
                          <div className="text-[11px] text-[var(--text-muted)]">순이익률</div>
                          <div className="kpi-num mt-0.5 text-[16px] font-bold text-[var(--text-primary)]">
                            {dupontLive.netMargin !== null ? `${(dupontLive.netMargin * 100).toFixed(1)}%` : '—'}
                          </div>
                        </div>
                        <div className="rounded-[var(--radius-control)] bg-[var(--bg-subtle)] p-2.5">
                          <div className="text-[11px] text-[var(--text-muted)]">자산회전율</div>
                          <div className="kpi-num mt-0.5 text-[16px] font-bold text-[var(--text-primary)]">
                            {dupontLive.assetTurnover !== null ? `${dupontLive.assetTurnover.toFixed(2)}x` : '—'}
                          </div>
                        </div>
                        <div className="rounded-[var(--radius-control)] bg-[var(--bg-subtle)] p-2.5">
                          <div className="text-[11px] text-[var(--text-muted)]">레버리지</div>
                          <div className="kpi-num mt-0.5 text-[16px] font-bold text-[var(--text-primary)]">
                            {dupontLive.equityMultiplier !== null ? `${dupontLive.equityMultiplier.toFixed(2)}x` : '—'}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center justify-between border-t border-[var(--border-subtle)] pt-2.5 text-[13px]">
                        <span className="text-[var(--text-secondary)]">
                          합산 ROE ({dupontLive.basis === 'average' ? '평균 자산' : '기말 자산'})
                        </span>
                        <span className="kpi-num text-[16px] font-bold text-[var(--accent)]">
                          {dupontLive.roe !== null ? `${(dupontLive.roe * 100).toFixed(1)}%` : '—'}
                        </span>
                      </div>
                      <p className="m-0 text-[11.5px] text-[var(--text-muted)]">
                        {(() => {
                          const nm = dupontLive.netMargin ?? 0;
                          const em = dupontLive.equityMultiplier ?? 0;
                          if (nm < 0) return '순이익률이 적자 구간이므로 본업 수익성 회복과 현금흐름 방어를 우선 점검하세요.';
                          if (nm >= 0.2) return '핵심 동력: 높은 순이익률(마진) 중심의 수익 구조입니다.';
                          if (em >= 3.0) return '핵심 동력: 재무 레버리지 기여도가 높으므로 부채 부담을 함께 점검하세요.';
                          return '마진·자산회전율·레버리지의 균형 여부를 전년 대비 추세와 비교하세요.';
                        })()}
                      </p>
                    </>
                  ) : (
                    <p className="m-0 rounded-[var(--radius-control)] bg-[var(--bg-subtle)] p-4 text-[12px] text-[var(--text-secondary)]">
                      자기자본·자산 자료가 부족하거나 자본잠식 상태입니다.
                    </p>
                  )}
                  {accrual ? (
                    <div className="flex items-center justify-between text-[12px] text-[var(--text-secondary)]">
                      <span>Sloan 발생액 비율</span>
                      <span className="tabular font-semibold text-[var(--text-primary)]">
                        {(accrual.ratio * 100).toFixed(1)}%
                      </span>
                    </div>
                  ) : null}
                </div>
              </section>

              {/* Collapsible 5Y Annual Table */}
              <section className="aio-card overflow-hidden">
                <button
                  type="button"
                  onClick={() => setShowAnnualTable(!showAnnualTable)}
                  className="flex w-full cursor-pointer items-center justify-between border-0 bg-transparent px-4 py-3 text-left text-[14px] font-bold text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
                >
                  <span>
                    연간 재무 원자료 표 ({annualSorted.length}개 기간 · {dossier.financials.reportingBasis})
                  </span>
                  {showAnnualTable ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                </button>
                {showAnnualTable ? (
                  <div className="overflow-x-auto border-t border-[var(--border-subtle)] p-4">
                    <table className="w-full min-w-[640px] border-collapse text-[12px] tabular">
                      <thead>
                        <tr className="border-b border-[var(--border-subtle)] text-left text-[var(--text-secondary)]">
                          <th className="py-2 pr-3 font-semibold">항목 ({finCurrency})</th>
                          {annualSorted.map((p) => (
                            <th key={p.periodEnd} className="px-2 py-2 text-right font-semibold">
                              {p.fiscalLabel}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--border-subtle)]">
                        {[
                          { label: '매출', pick: (p: typeof annualSorted[number]) => p.revenue },
                          { label: '매출총이익', pick: (p: typeof annualSorted[number]) => p.grossProfit },
                          { label: '영업이익', pick: (p: typeof annualSorted[number]) => p.operatingIncome },
                          { label: '순이익', pick: (p: typeof annualSorted[number]) => p.netIncome },
                          { label: '영업현금흐름', pick: (p: typeof annualSorted[number]) => p.operatingCashFlow },
                          { label: 'CapEx', pick: (p: typeof annualSorted[number]) => p.capex },
                          { label: '현금성 자산', pick: (p: typeof annualSorted[number]) => p.cash },
                          { label: '장기부채', pick: (p: typeof annualSorted[number]) => p.longTermDebt },
                        ].map((row) => (
                          <tr key={row.label}>
                            <td className="py-1.5 pr-3 font-medium text-[var(--text-secondary)]">{row.label}</td>
                            {annualSorted.map((p) => (
                              <td key={p.periodEnd} className="px-2 py-1.5 text-right text-[var(--text-primary)]">
                                {formatCompactMoney(row.pick(p), finCurrency)}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : null}
              </section>

              {/* Collapsible SEC Filings */}
              <section className="aio-card overflow-hidden">
                <button
                  type="button"
                  onClick={() => setShowFilings(!showFilings)}
                  className="flex w-full cursor-pointer items-center justify-between border-0 bg-transparent px-4 py-3 text-left text-[14px] font-bold text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
                >
                  <span>최근 공시 ({dossier.filings.length}건)</span>
                  {showFilings ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                </button>
                {showFilings ? (
                  dossier.filings.length === 0 ? (
                    <p className="m-0 border-t border-[var(--border-subtle)] px-4 py-4 text-[12px] text-[var(--text-muted)]">
                      연결된 최근 공시 내역이 없습니다.
                    </p>
                  ) : (
                  <ul className="m-0 flex list-none flex-col divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)] p-0">
                    {dossier.filings.map((f) => (
                      <li
                        key={f.accession}
                        className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 text-[13px] hover:bg-[var(--bg-subtle)]/60"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <StatusBadge tone="muted">{f.form}</StatusBadge>
                          <span className="tabular text-[var(--text-secondary)]">{f.filedAt}</span>
                          {f.summary ? (
                            <span className="text-[var(--text-primary)]">{f.summary}</span>
                          ) : (
                            <span className="font-mono text-[11.5px] text-[var(--text-muted)]">{f.accession}</span>
                          )}
                        </div>
                        {f.url ? (
                          <a
                            href={f.url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex shrink-0 items-center gap-1 text-[12px] font-medium text-[var(--accent)] no-underline hover:underline"
                          >
                            SEC 공시 ↗
                          </a>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                  )
                ) : null}
              </section>
            </div>
          ) : null}
        </DataBoundary>
        ) : null}

        {activeTab === 'thesis' ? (
            <div className="grid grid-cols-1 items-stretch gap-4 xl:grid-cols-[minmax(0,430px)_minmax(0,1fr)]">
              {/* New Thesis Form */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  props.onAddThesis(dossier);
                }}
                className="aio-card flex flex-col gap-3 p-4 sm:p-5"
              >
                <h3 className="m-0 text-[16px] font-bold text-[var(--text-primary)]">새 투자 논지 기록</h3>
                <p className="m-0 text-[12px] text-[var(--text-secondary)]">
                  저장 시점의 주가·영업이익률·P/E·시총·50일선 괴리가 함께 고정됩니다.
                </p>
                <label className="flex flex-col gap-1 text-[12px] font-medium text-[var(--text-secondary)]">
                  핵심 가설
                  <textarea
                    required
                    rows={3}
                    value={props.hypothesis}
                    onChange={(e) => props.setHypothesis(e.target.value)}
                    placeholder="이 회사의 실적·밸류에이션이 시장 기대와 다를 이유"
                    className="rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-[13px] text-[var(--text-primary)]"
                  />
                </label>
                <label className="flex flex-col gap-1 text-[12px] font-medium text-[var(--text-secondary)]">
                  반증 조건 (틀렸다고 판단할 기준)
                  <textarea
                    rows={2}
                    value={props.falsification}
                    onChange={(e) => props.setFalsification(e.target.value)}
                    placeholder="예: 영업이익률 20% 하회, 가이던스 연속 하향"
                    className="rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-[13px] text-[var(--text-primary)]"
                  />
                </label>
                <label className="flex flex-col gap-1 text-[12px] font-medium text-[var(--text-secondary)]">
                  다음 점검일
                  <input
                    type="date"
                    value={props.nextCheckDate}
                    onChange={(e) => props.setNextCheckDate(e.target.value)}
                    className="h-9 rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-[13px] text-[var(--text-primary)]"
                  />
                </label>
                <button
                  type="submit"
                  className="mt-1 h-9 cursor-pointer rounded-[var(--radius-control)] border-0 bg-[var(--accent)] px-4 text-[13px] font-semibold text-[var(--accent-ink)] hover:bg-[var(--accent-hover)]"
                >
                  논지 저장 (브라우저 로컬)
                </button>
              </form>

              {/* Saved Theses with Snapshot Delta OR Balanced Guide Card */}
              <section className="flex flex-col gap-3">
                {props.symbolTheses.length === 0 ? (
                  <div className="aio-card flex h-full flex-col justify-between gap-4 p-5 sm:p-6">
                    <div>
                      <div className="mb-1 flex items-center gap-2">
                        <StatusBadge tone="accent">작성 가이드</StatusBadge>
                        <span className="text-[12px] text-[var(--text-muted)]">{symbol} 기록 0건</span>
                      </div>
                      <h3 className="m-0 text-[17px] font-bold text-[var(--text-primary)]">
                        논지 기록 가이드 (3가지 핵심 점검)
                      </h3>
                      <p className="mt-1 mb-0 text-[13px] text-[var(--text-secondary)]">
                        좋은 투자 기록은 사후 합리화를 막아 줍니다. 왼쪽 양식에 아래 3가지를 짧고 명확하게 남겨 보세요.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <div className="rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/75 p-3.5">
                        <Target className="mb-2 h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
                        <div className="text-[13px] font-bold text-[var(--text-primary)]">1. 시장과의 차이</div>
                        <p className="mt-1 mb-0 text-[12px] leading-snug text-[var(--text-secondary)]">
                          역 DCF가 반영한 기대치보다 실적·현금흐름이 높거나 낮을 구체적 근거를 적습니다.
                        </p>
                      </div>
                      <div className="rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/75 p-3.5">
                        <ShieldAlert className="mb-2 h-4 w-4 text-[var(--status-warn)]" aria-hidden="true" />
                        <div className="text-[13px] font-bold text-[var(--text-primary)]">2. 반증 조건</div>
                        <p className="mt-1 mb-0 text-[12px] leading-snug text-[var(--text-secondary)]">
                          영업이익률·성장률·공급망 지표 중 어떤 숫자가 깨지면 가설을 철회할지 미리 정합니다.
                        </p>
                      </div>
                      <div className="rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/75 p-3.5">
                        <CalendarClock className="mb-2 h-4 w-4 text-[var(--status-good)]" aria-hidden="true" />
                        <div className="text-[13px] font-bold text-[var(--text-primary)]">3. 점검 시점</div>
                        <p className="mt-1 mb-0 text-[12px] leading-snug text-[var(--text-secondary)]">
                          다음 실적 발표나 10-Q 공시 일정을 점검일로 지정해 당시 기록과 현재 지표를 나란히 복기합니다.
                        </p>
                      </div>
                    </div>

                    <div className="rounded-[var(--radius-control)] border border-[var(--border-subtle)] px-3.5 py-2.5 text-[12px] text-[var(--text-muted)]">
                      기록한 모든 논지는 현재 브라우저에만 저장되며, 포트폴리오 화면의 &apos;v2 백업 내보내기&apos;로 언제든 보관할 수 있습니다.
                    </div>
                  </div>
                ) : (
                  props.symbolTheses.map((note) => {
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
                    const curPrice = rowMatch?.price ?? dossier?.reverseDcfInputs.price ?? null;
                    const priceDelta =
                      snapPrice && curPrice && snapPrice > 0 ? ((curPrice - snapPrice) / snapPrice) * 100 : null;
                    return (
                      <article key={note.id} className="aio-card space-y-3 p-4 sm:p-5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <select
                              value={note.status}
                              onChange={(e) =>
                                props.onUpdateThesisStatus(note.id, e.target.value as ThesisNote['status'])
                              }
                              className="rounded-[var(--radius-tag)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 py-0.5 text-[12px] font-medium"
                            >
                              <option value="active">진행 중</option>
                              <option value="validated">검증됨</option>
                              <option value="invalidated">반증됨</option>
                              <option value="archived">보관</option>
                            </select>
                            <span className="tabular text-[11px] text-[var(--text-muted)]">
                              작성 {formatFullDate(note.createdAt.slice(0, 10))}
                              {note.nextCheckDate ? ` · 점검 ${formatFullDate(note.nextCheckDate)}` : ''}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => props.onDeleteThesis(note.id)}
                            aria-label="논지 삭제"
                            className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded border-0 bg-transparent text-[var(--text-muted)] hover:bg-[var(--status-bad-bg)] hover:text-[var(--status-bad)]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        <p className="m-0 text-[14px] font-medium leading-relaxed text-[var(--text-primary)]">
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
                            <div className="text-[11px] text-[var(--text-muted)]">변동</div>
                            <SignedPctText value={priceDelta} className="text-[13px]" />
                          </div>
                          <div>
                            <div className="text-[11px] text-[var(--text-muted)]">당시 50일선 괴리</div>
                            <SignedPctText value={snapVs50} decimals={1} className="text-[13px]" />
                          </div>
                          <div>
                            <div className="text-[11px] text-[var(--text-muted)]">당시 영업이익률</div>
                            <div className="tabular font-semibold text-[var(--text-primary)]">
                              {formatPct(
                                typeof note.capturedMetrics['opMargin'] === 'number'
                                  ? note.capturedMetrics['opMargin']
                                  : null,
                              )}
                            </div>
                          </div>
                          <div>
                            <div className="text-[11px] text-[var(--text-muted)]">{typeof note.capturedMetrics['pe'] !== 'number' && snapPe !== null ? '당시 예상 P/E' : '당시 P/E'} · 시총</div>
                            <div className="tabular font-semibold text-[var(--text-primary)]">
                              {snapPe !== null ? `${formatNumber(snapPe, 1)}x` : '—'}
                              {' · '}
                              {snapMcap !== null ? formatCompactMoney(snapMcap, market === 'KR' ? 'KRW' : 'USD') : '—'}
                            </div>
                          </div>
                        </div>
                      </article>
                    );
                  })
                )}
              </section>
            </div>
          ) : null}
      </div>
    </div>
  );
}
