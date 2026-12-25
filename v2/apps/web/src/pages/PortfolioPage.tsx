import { pagePanel, pageTab } from '@/components/page-tabs';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Download,
  Eye,
  Plus,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  ColumnarHistory,
  CurrencyCode,
  DailyBrief,
  FxLeg,
  ScreenerSnapshot,
  TradeReason,
  TradeRecord,
} from '@aio/contracts';
import {
  valuePortfolio,
  inferListingCurrency,
  kstWallClock,
  normalizeTrade,
  realizeFifoTrades,
  resolveFxRate,
} from '@aio/domain';
import type { DataResource } from '@/data/hooks';
import { DivergingBarChart } from '@/components/charts/DivergingBarChart';
import { SignedPctText, StatusBadge } from '@/components/StatusBadge';
import {
  CAUTION_FLAG_KO,
  formatCurrencyAmount,
  formatFullDate,
  formatNumber,
  formatPrice,
  formatShortDate,
  sectorLabelKo,
  TRADE_REASON_KO,
} from '@/lib/format';
import { latestValid } from '@/lib/history';
import {
  EXAMPLE_CASH,
  EXAMPLE_FX_LEGS,
  EXAMPLE_THESIS_NOTES,
  EXAMPLE_TRADES,
  EXAMPLE_WATCHLISTS,
} from '@/lib/sample-data';
import { useVaultStore, type VaultImportResult } from '@/store/vault';

type PortfolioTab = 'holdings' | 'journal' | 'theses';

interface PortfolioPageProps {
  readonly now: number;
  readonly screenerResource: DataResource<{ readonly core: ScreenerSnapshot; readonly prev: ScreenerSnapshot | null }>;
  readonly briefResource?: DataResource<DailyBrief>;
  readonly historyResource?: DataResource<ColumnarHistory>;
}

const TRADE_ERROR_KO: Readonly<Record<string, string>> = {
  symbol: '올바른 종목 티커를 입력해 주세요.',
  date: '올바른 거래일을 선택해 주세요.',
  side: '매수 또는 매도를 선택해 주세요.',
  qty: '수량은 0보다 큰 숫자여야 합니다.',
  qty_small: '수량이 최소 입력 기준보다 작습니다.',
  price: '단가는 0보다 큰 숫자여야 합니다.',
  fee: '수수료는 0 이상의 숫자여야 합니다.',
  currency: '통화(USD/KRW)를 확인해 주세요.',
  currency_unrecognized: '지원하지 않는 통화입니다.',
  currency_required: '통화를 선택해 주세요.',
};

const CONCENTRATION_KIND_KO: Readonly<Record<string, string>> = {
  holding: '단일 종목',
  top3: '상위 3종목',
  sector: '단일 섹터',
};

export function PortfolioPage({ now, screenerResource, briefResource, historyResource }: PortfolioPageProps) {
  const examplePreview = useVaultStore((s) => s.examplePreview);
  const setExamplePreview = useVaultStore((s) => s.setExamplePreview);
  const baseCurrency = useVaultStore((s) => s.baseCurrency);
  const setBaseCurrency = useVaultStore((s) => s.setBaseCurrency);
  const storeTrades = useVaultStore((s) => s.trades);
  const storeCash = useVaultStore((s) => s.cashBalances);
  const storeFx = useVaultStore((s) => s.fxLegs);
  const storeTheses = useVaultStore((s) => s.thesisNotes);
  const watchlists = useVaultStore((s) => s.watchlists);
  const addTrade = useVaultStore((s) => s.addTrade);
  const deleteTrade = useVaultStore((s) => s.deleteTrade);
  const upsertCashBalance = useVaultStore((s) => s.upsertCashBalance);
  const importVaultJson = useVaultStore((s) => s.importVaultJson);
  const exportVaultV2Json = useVaultStore((s) => s.exportVaultV2Json);
  const clearAllUserData = useVaultStore((s) => s.clearAllUserData);

  const [tab, setTab] = useState<PortfolioTab>('holdings');
  const [tradeModalOpen, setTradeModalOpen] = useState(false);
  const [symbolSuggestOpen, setSymbolSuggestOpen] = useState(false);
  const [importNotice, setImportNotice] = useState<VaultImportResult | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Trade entry form state
  const [symbol, setSymbol] = useState('');
  const [side, setSide] = useState<'buy' | 'sell'>('buy');
  const [tradeCurrency, setTradeCurrency] = useState<CurrencyCode>('USD');
  const [tradeCurrencyManual, setTradeCurrencyManual] = useState(false);
  const [date, setDate] = useState<string>(() => kstWallClock(Date.now()).date);
  const [qty, setQty] = useState('');
  const [price, setPrice] = useState('');
  const [fee, setFee] = useState('0');
  const [reason, setReason] = useState<TradeReason>('trend');
  const [note, setNote] = useState('');
  const [cashInput, setCashInput] = useState('');
  const [cashCurrency, setCashCurrency] = useState<CurrencyCode>('USD');

  useEffect(() => {
    if (!tradeModalOpen) {
      setFormError(null);
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setTradeModalOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [tradeModalOpen]);

  const displayCurrency: 'USD' | 'KRW' = baseCurrency === 'KRW' ? 'KRW' : 'USD';

  // Read live USD/KRW rate from brief.facts or history.series (never invented!)
  const liveUsdKrw = useMemo(() => {
    const fact = briefResource?.data?.facts.find((f) => f.id === 'macro:usdkrw');
    if (fact && fact.observation.kind === 'ok' && typeof fact.observation.value === 'number' && fact.observation.value > 0) {
      return { rate: fact.observation.value, asOf: fact.observation.asOf, source: fact.observation.source ?? 'brief' };
    }
    const h = historyResource?.data ?? null;
    for (const k of ['usdkrw', 'usdKrw', 'USDKRW', 'krw']) {
      const pt = latestValid(h, k);
      if (pt && pt.value > 0) {
        return { rate: pt.value, asOf: pt.asOf, source: 'snapshot' };
      }
    }
    return null;
  }, [briefResource?.data, historyResource?.data]);

  const activeTrades = examplePreview ? EXAMPLE_TRADES : storeTrades;
  const activeCash = examplePreview ? EXAMPLE_CASH : storeCash;
  const activeTheses = examplePreview ? EXAMPLE_THESIS_NOTES : storeTheses;
  const activeWatchlists = examplePreview ? EXAMPLE_WATCHLISTS : watchlists;

  const activeFx = useMemo<FxLeg[]>(() => {
    const base = examplePreview ? EXAMPLE_FX_LEGS : storeFx;
    if (!liveUsdKrw) return [...base];
    // Date-only FX observations use the start of the UTC day for a conservative age bound.
    const observedAt = `${liveUsdKrw.asOf.slice(0, 10)}T00:00:00.000Z` as FxLeg['observedAt'];
    return [
      { from: 'USD', to: 'KRW', rate: liveUsdKrw.rate, observedAt, source: liveUsdKrw.source },
      ...base,
    ];
  }, [examplePreview, liveUsdKrw, storeFx]);

  const isEmpty = !examplePreview && storeTrades.length === 0 && storeCash.length === 0;

  const rowsBySymbol = useMemo(() => {
    const map = new Map<string, ScreenerSnapshot['rows'][number]>();
    for (const r of screenerResource.data?.core.rows ?? []) {
      map.set(r.symbol.toUpperCase(), r);
    }
    return map;
  }, [screenerResource.data?.core.rows]);

  useEffect(() => {
    if (!tradeModalOpen) {
      setFormError(null);
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setTradeModalOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [tradeModalOpen]);

  const tradeSymbolSuggestions = useMemo(() => {
    const q = symbol.trim().toLowerCase();
    const all = screenerResource.data?.core.rows ?? [];
    if (!q) return [];
    return all
      .filter((r) => r.symbol.toLowerCase().includes(q) || r.name.toLowerCase().includes(q))
      .sort((a, b) => {
        const aExact = a.symbol.toLowerCase() === q ? 0 : a.symbol.toLowerCase().startsWith(q) ? 1 : 2;
        const bExact = b.symbol.toLowerCase() === q ? 0 : b.symbol.toLowerCase().startsWith(q) ? 1 : 2;
        return aExact - bExact;
      })
      .slice(0, 6);
  }, [screenerResource.data?.core.rows, symbol]);

  const matchedTradeStock = rowsBySymbol.get(symbol.trim().toUpperCase()) ?? null;

  const portfolioCalc = useMemo(() => {
    const valuation = valuePortfolio(activeTrades, activeCash, rowsBySymbol, activeFx, displayCurrency, now);
    const { holdings, concentration } = valuation;
    // Health / trend / sector / earnings diagnostics for held positions
    let above50 = 0;
    let total50 = 0;
    let above200 = 0;
    let total200 = 0;
    const sectorWeightMap = new Map<string, number>();
    const cautionHoldings: Array<{ symbol: string; flags: string[] }> = [];

    for (const pos of holdings) {
      const row = rowsBySymbol.get(pos.symbol);
      if (!row) continue;
      if (row.vs50 !== null) {
        total50 += 1;
        if (row.vs50 > 0) above50 += 1;
      }
      if (row.vs200 !== null) {
        total200 += 1;
        if (row.vs200 > 0) above200 += 1;
      }
      const w = concentration.weights[pos.symbol] ?? 0;
      const sec = row.sector ? sectorLabelKo(row.sector) : '미분류';
      sectorWeightMap.set(sec, (sectorWeightMap.get(sec) ?? 0) + w);
      if (row.cautionFlags.length > 0) {
        cautionHoldings.push({ symbol: pos.symbol, flags: row.cautionFlags });
      }
    }

    const sectorBreakdown = Array.from(sectorWeightMap.entries())
      .map(([sector, weight]) => ({ sector, weight }))
      .sort((a, b) => b.weight - a.weight);

    const heldSymSet = new Set(holdings.map((h) => h.symbol.toUpperCase()));
    const todayKst = kstWallClock(Date.now()).date;
    const refDay = briefResource?.data?.session ?? '';
    const anchorDay = refDay && refDay > todayKst ? refDay : todayKst;
    const anchorMs = Date.parse(`${anchorDay}T00:00:00Z`);
    const weekIso = Number.isFinite(anchorMs) ? new Date(anchorMs + 7 * 86_400_000).toISOString().slice(0, 10) : '';
    const upcomingEarnings = (briefResource?.data?.calendarAhead ?? []).filter(
      (ev) =>
        ev.kind === 'earnings' &&
        ev.symbol &&
        heldSymSet.has(ev.symbol.toUpperCase()) &&
        ev.date >= anchorDay &&
        (!weekIso || ev.date <= weekIso),
    );

    const fifo = realizeFifoTrades(activeTrades);
    const fifoAnomalies = fifo.sells.filter((s) => s.ambiguousQty > 0 || s.noBuyQty > 0);

    return {
      ...valuation,
      fifoAnomalies,
      diagnostics: {
        above50,
        total50,
        above200,
        total200,
        sectorBreakdown: valuation.showConcentration ? sectorBreakdown : [],
        cautionHoldings,
        upcomingEarnings,
      },
    };
  }, [activeCash, activeFx, activeTrades, briefResource?.data?.calendarAhead, briefResource?.data?.session, displayCurrency, now, rowsBySymbol]);

  const handleImportFile = async (file: File) => {
    try {
      const text = await file.text();
      const raw: unknown = JSON.parse(text);
      const result = importVaultJson(raw);
      setImportNotice(result);
    } catch {
      setImportNotice({
        ok: false,
        source: 'invalid',
        message: 'JSON 파일을 읽을 수 없습니다.',
        warnings: [],
      });
    }
  };

  const handleExport = () => {
    const payload = exportVaultV2Json();
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `aio-vault-v2-${kstWallClock(Date.now()).date}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleAddTrade = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const sym = symbol.trim().toUpperCase();
    const sameDayMaxSeq = storeTrades
      .filter((t) => t.symbol.toUpperCase() === sym && t.date === date)
      .reduce((max, t) => Math.max(max, typeof t.seq === 'number' ? t.seq : 0), 0);
    const res = normalizeTrade(
      {
        id: `tr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        date,
        seq: sameDayMaxSeq + 1,
        symbol: sym,
        side,
        qty,
        price,
        fee,
        currency: tradeCurrency,
        reason,
        note,
      },
      { strictEntry: true },
    );
    if (!res.ok) {
      setFormError(TRADE_ERROR_KO[res.error] ?? `입력값을 확인해 주세요 (${res.error}).`);
      return;
    }
    addTrade(res.trade);
    setSymbol('');
    setQty('');
    setPrice('');
    setFee('0');
    setNote('');
    setTradeCurrency('USD');
    setTradeCurrencyManual(false);
    setTradeModalOpen(false);
  };

  const topWeight = portfolioCalc.concentration.topWeightPct;
  const topConcentrationAlert =
    portfolioCalc.concentration.alerts.find((a) => a.severity === 'over') ??
    portfolioCalc.concentration.alerts.find((a) => a.severity === 'watch') ??
    null;
  const currencyPrefix = tradeCurrency === 'KRW' ? '₩' : '$';

  return (
    <div className="flex flex-col">
      <div className="flex flex-wrap items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 md:px-5">
        <div className="flex h-[var(--tabbar-h)] max-w-full items-center gap-1 overflow-x-auto" role="tablist" aria-label="포트폴리오 탭">
          {(
            [
              ['holdings', '보유 현황'],
              ['journal', `매매일지 (${activeTrades.length})`],
              ['theses', `논지 · 관심 (${activeTheses.length})`],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              {...pageTab(id, tab)}
              onClick={() => setTab(id)}
              className="aio-tab-btn max-[440px]:px-2!"
            >
              {label}
            </button>
          ))}
        </div>

        {/* USD / KRW Display Currency Toggle */}
        <div className="ml-auto flex min-h-[var(--tabbar-h)] shrink-0 items-center gap-2 pl-2">
          {liveUsdKrw ? (
            <span className="hidden tabular text-[11px] text-[var(--text-muted)] md:inline">
              환율 {formatNumber(liveUsdKrw.rate, 1)}원/$ · {liveUsdKrw.asOf}
            </span>
          ) : null}
          <div
            className="inline-flex overflow-hidden rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-0.5"
            role="group"
            aria-label="표시 통화 전환"
          >
            {(['USD', 'KRW'] as const).map((curr) => (
              <button
                key={curr}
                type="button"
                aria-pressed={displayCurrency === curr}
                onClick={() => setBaseCurrency(curr)}
                className={`cursor-pointer rounded-[6px] border-0 px-2 py-0.5 font-mono text-[11px] font-semibold ${
                  displayCurrency === curr
                    ? 'bg-[var(--bg-surface)] text-[var(--accent)] shadow-xs'
                    : 'bg-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                {curr}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div {...pagePanel(tab)} className="mx-auto flex w-full max-w-[1440px] flex-col gap-4 p-4 sm:p-5">
        <input
          ref={fileInputRef}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void handleImportFile(file);
            e.target.value = '';
          }}
        />

        {/* Example Preview Banner — Hides destructive Delete All button! */}
        {examplePreview ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-card)] border border-[var(--border-strong)] bg-[var(--accent-soft)] px-4 py-3 text-[13px]">
            <div className="flex items-center gap-2 text-[var(--text-primary)]">
              <Eye className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
              <span>
                <strong>예시 포트폴리오 미리보기</strong> 중입니다. 실제 개인 데이터와 분리되어 표시됩니다.
              </span>
            </div>
            <button
              type="button"
              onClick={() => setExamplePreview(false)}
              className="cursor-pointer rounded-[var(--radius-control)] border-0 bg-[var(--accent)] px-3 py-1.5 text-[12px] font-semibold text-[var(--accent-ink)] hover:bg-[var(--accent-hover)]"
            >
              내 포트폴리오 시작하기
            </button>
          </div>
        ) : null}

        {importNotice ? (
          <div
            className={`rounded-[var(--radius-control)] border px-4 py-2.5 text-[13px] ${
              importNotice.ok
                ? 'border-[var(--status-good-border)] bg-[var(--status-good-bg)] text-[var(--status-good)]'
                : 'border-[var(--status-bad-border)] bg-[var(--status-bad-bg)] text-[var(--status-bad)]'
            }`}
          >
            {importNotice.message}
          </div>
        ) : null}

        {/* Empty State with 3 Clear Actions + Value Preview */}
        {isEmpty ? (
          <section className="aio-card flex flex-col items-center gap-6 px-6 py-10 text-center sm:py-12">
            <div className="space-y-1.5">
              <h2 className="m-0 text-[22px] font-bold text-[var(--text-primary)]">내 포트폴리오 시작하기</h2>
              <p className="m-0 max-w-[480px] text-[13.5px] leading-relaxed text-[var(--text-secondary)]">
                거래 기록·현금·논지는 외부 서버로 전송되지 않고 이 브라우저에만 안전하게 저장됩니다. 기존 AIO v1 백업 JSON도 그대로 불러올 수 있습니다.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => setTradeModalOpen(true)}
                className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-[var(--radius-control)] border-0 bg-[var(--accent)] px-4 text-[13px] font-semibold text-[var(--accent-ink)] hover:bg-[var(--accent-hover)]"
              >
                <Plus className="h-4 w-4" />
                첫 거래 기록하기
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 text-[13px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
              >
                <Upload className="h-4 w-4" />
                v1/v2 백업 가져오기
              </button>
              <button
                type="button"
                onClick={() => setExamplePreview(true)}
                className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-4 text-[13px] font-medium text-[var(--text-primary)] hover:border-[var(--border-strong)]"
              >
                <Eye className="h-4 w-4" />
                예시 포트폴리오 미리보기
              </button>
            </div>
            <div className="mt-4 grid w-full max-w-[820px] grid-cols-1 gap-3 border-t border-[var(--border-subtle)] pt-6 text-left sm:grid-cols-3">
              <div className="rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/45 p-3.5">
                <div className="text-[12.5px] font-bold text-[var(--text-primary)]">집중도 · 위험 진단</div>
                <p className="mt-1 mb-0 text-[11.5px] leading-relaxed text-[var(--text-secondary)]">
                  단일 종목·섹터 쏠림 경보와 원/달러 환율 연동 평가금액을 자동 계산합니다.
                </p>
              </div>
              <div className="rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/45 p-3.5">
                <div className="text-[12.5px] font-bold text-[var(--text-primary)]">거래 원장 · 손익 복기</div>
                <p className="mt-1 mb-0 text-[11.5px] leading-relaxed text-[var(--text-secondary)]">
                  매수·매도 사유와 당시 심리를 기록해 실현·미실현 손익과 판단 패턴을 점검합니다.
                </p>
              </div>
              <div className="rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/45 p-3.5">
                <div className="text-[12.5px] font-bold text-[var(--text-primary)]">투자 논지 · 반증 관리</div>
                <p className="mt-1 mb-0 text-[11.5px] leading-relaxed text-[var(--text-secondary)]">
                  종목별 핵심 가설과 반증 기준, 다음 확인일을 기록해 원칙 있는 대응을 돕습니다.
                </p>
              </div>
            </div>
          </section>
        ) : (
          <>
            {/* Action Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setTradeModalOpen(true)}
                  className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-[var(--radius-control)] border-0 bg-[var(--accent)] px-3 text-[12px] font-semibold text-[var(--accent-ink)] hover:bg-[var(--accent-hover)]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  거래 기록
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-[12px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
                >
                  <Upload className="h-3.5 w-3.5" />
                  백업 가져오기
                </button>
                {!examplePreview ? (
                  <button
                    type="button"
                    onClick={handleExport}
                    className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-[12px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
                  >
                    <Download className="h-3.5 w-3.5" />
                    v2 백업 내보내기
                  </button>
                ) : null}
              </div>

              {!examplePreview ? (
                <button
                  type="button"
                  onClick={() => {
                    if (window.confirm('저장된 거래·현금·논지·관심목록을 모두 삭제할까요?')) {
                      clearAllUserData();
                    }
                  }}
                  className="cursor-pointer rounded-[var(--radius-control)] border border-[var(--status-bad-border)] bg-transparent px-2.5 py-1 text-[12px] text-[var(--status-bad)] hover:bg-[var(--status-bad-bg)]"
                >
                  전체 삭제
                </button>
              ) : null}
            </div>

            {portfolioCalc.missing.length > 0 && (
              <p role="status" className="m-0 text-sm text-[var(--status-warn)]">
                일부 계산 보류 · {portfolioCalc.missing.join(' · ')}
              </p>
            )}
            {portfolioCalc.holdings.length > 0 && (
              <p className="m-0 text-xs text-[var(--text-muted)]">
                {portfolioCalc.dailyDeltaPct === null
                  ? '일간 비교 보류 · 같은 거래일의 종가와 수익률이 필요하며 거래·현금 변동이 있는 날은 제외합니다.'
                  : '종가 기준 · 일간 변동은 환율과 현금 잔고를 고정한 가격 효과입니다.'}
              </p>
            )}
            <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <div className="aio-card p-4">
                <div className="text-[12px] text-[var(--text-secondary)]">총 평가액 ({displayCurrency})</div>
                <div className="kpi-num mt-1 text-[24px] font-bold text-[var(--text-primary)]">
                  {formatCurrencyAmount(portfolioCalc.totalEquity, displayCurrency)}
                </div>
                <div className="mt-1 text-[11px] text-[var(--text-muted)]">
                  보유 {portfolioCalc.holdings.length}종목 · 현금 {formatCurrencyAmount(portfolioCalc.cashBase, displayCurrency)}
                </div>
              </div>
              <div className="aio-card p-4">
                <div className="text-[12px] text-[var(--text-secondary)]">일간 변동 (추정)</div>
                <div className="kpi-num mt-1 text-[24px] font-bold text-[var(--text-primary)]">
                  {formatCurrencyAmount(portfolioCalc.dailyDeltaBase, displayCurrency)}
                </div>
                <div className="mt-1 text-[12px]">
                  <SignedPctText value={portfolioCalc.dailyDeltaPct} />
                </div>
              </div>
              <div className="aio-card p-4">
                <div className="text-[12px] text-[var(--text-secondary)]">누적 평가손익</div>
                <div className="kpi-num mt-1 text-[24px] font-bold text-[var(--text-primary)]">
                  {formatCurrencyAmount(portfolioCalc.totalUnrealizedBase, displayCurrency)}
                </div>
                <div className="tabular mt-1 text-[11px] text-[var(--text-muted)]">
                  실현손익 {formatCurrencyAmount(portfolioCalc.totalRealizedBase, displayCurrency)}
                </div>
              </div>
              <div className="aio-card p-4">
                <div className="text-[12px] text-[var(--text-secondary)]">현금 비중</div>
                <div className="kpi-num mt-1 text-[24px] font-bold text-[var(--text-primary)]">
                  {portfolioCalc.cashWeightPct !== null ? `${portfolioCalc.cashWeightPct.toFixed(1)}%` : '—'}
                </div>
                <div className="mt-1">
                  {!portfolioCalc.showConcentration || portfolioCalc.concentration.status === 'unavailable' ? (
                    <StatusBadge tone="muted">집중도 확인 불가 (환율·시세 누락)</StatusBadge>
                  ) : topConcentrationAlert ? (
                    <StatusBadge tone={topConcentrationAlert.severity === 'over' ? 'bad' : 'warn'}>
                      {topConcentrationAlert.severity === 'over' ? <AlertTriangle className="h-3 w-3" /> : null}
                      {CONCENTRATION_KIND_KO[topConcentrationAlert.kind] ?? topConcentrationAlert.kind}{' '}
                      {topConcentrationAlert.severity === 'over' ? '초과' : '주의'} ({topConcentrationAlert.weightPct.toFixed(1)}% /{' '}
                      {topConcentrationAlert.thresholdPct}%)
                    </StatusBadge>
                  ) : (
                    <StatusBadge tone="good">
                      <ShieldCheck className="h-3 w-3" />
                      집중도 양호 (최대 {topWeight.toFixed(1)}% / 25%)
                    </StatusBadge>
                  )}
                </div>
              </div>
            </section>

            {/* FIFO / Valuation Integrity Warnings */}
            {(portfolioCalc.fifoAnomalies.length > 0 || portfolioCalc.concentration.heldSymbols.length > 0) ? (
              <div className="space-y-1 rounded-[var(--radius-control)] border border-[var(--status-warn-border)] bg-[var(--status-warn-bg)] px-3.5 py-2.5 text-[12px] text-[var(--status-warn)]">
                {portfolioCalc.fifoAnomalies.length > 0 ? (
                  <div>
                    <strong>매매 순서·수량 점검 필요: </strong>
                    {portfolioCalc.fifoAnomalies
                      .map((a) =>
                        `${a.symbol}(${a.date})${a.noBuyQty > 0 ? ` 매수 기록 없는 매도 ${a.noBuyQty}주` : ''}${a.ambiguousQty > 0 ? ` 당일 순서 미확정 ${a.ambiguousQty}주` : ''}`,
                      )
                      .join(', ')}
                  </div>
                ) : null}
                {portfolioCalc.concentration.heldSymbols.length > 0 ? (
                  <div>
                    <strong>평가 비중 보류 종목(시세·환율 누락): </strong>
                    {portfolioCalc.concentration.heldSymbols.join(', ')}
                  </div>
                ) : null}
              </div>
            ) : null}

            {tab === 'holdings' ? (
              <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
                <section className="aio-card p-4 sm:p-5">
                  <h3 className="mb-3 m-0 text-[16px] font-bold text-[var(--text-primary)]">보유 종목</h3>
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[600px] border-collapse text-[13px] tabular">
                      <thead>
                        <tr className="border-b border-[var(--border-subtle)] text-left text-[12px] text-[var(--text-secondary)]">
                          <th className="whitespace-nowrap py-2 pr-3 font-semibold">종목</th>
                          <th className="whitespace-nowrap px-2 py-2 text-right font-semibold">수량</th>
                          <th className="whitespace-nowrap px-2 py-2 text-right font-semibold">평균단가</th>
                          <th className="whitespace-nowrap px-2 py-2 text-right font-semibold">종가</th>
                          <th className="whitespace-nowrap px-2 py-2 text-right font-semibold">평가금액 ({displayCurrency})</th>
                          <th className="whitespace-nowrap px-2 py-2 text-right font-semibold">수익률</th>
                          <th className="whitespace-nowrap pl-2 py-2 text-right font-semibold">비중</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--border-subtle)]">
                        {portfolioCalc.holdings.map((pos) => {
                          const w = portfolioCalc.showConcentration ? portfolioCalc.concentration.weights[pos.symbol] : null;
                          const fx = resolveFxRate(activeFx, pos.currency, displayCurrency, portfolioCalc.asOfMs);
                          const mvDisplay = pos.marketValue !== null && fx.ok ? pos.marketValue * fx.rate : null;
                          return (
                            <tr key={`${pos.symbol}-${pos.currency}`} className="hover:bg-[var(--bg-subtle)]">
                              <td className="py-2 pr-3">
                                <Link
                                  to={`/stock/${encodeURIComponent(pos.symbol)}`}
                                  className="font-mono font-bold text-[var(--accent)] no-underline hover:underline"
                                >
                                  {pos.symbol}
                                </Link>
                              </td>
                              <td className="px-2 py-2 text-right">{pos.qty.toLocaleString('en-US')}</td>
                              <td className="px-2 py-2 text-right text-[var(--text-secondary)]">
                                {formatPrice(pos.avgCost, pos.currency)}
                              </td>
                              <td className="px-2 py-2 text-right">{formatPrice(pos.currentPrice, pos.currency)}</td>
                              <td className="px-2 py-2 text-right font-semibold">
                                {mvDisplay !== null
                                  ? formatCurrencyAmount(mvDisplay, displayCurrency)
                                  : formatCurrencyAmount(pos.marketValue, pos.currency)}
                              </td>
                              <td className="px-2 py-2 text-right">
                                <SignedPctText value={pos.unrealizedPnlPct} />
                              </td>
                              <td className="pl-2 py-2 text-right text-[var(--text-secondary)]">
                                {w !== null && w !== undefined ? `${w.toFixed(1)}%` : '—'}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </section>

                <div className="flex flex-col gap-4">
                  <section className="aio-card p-4 sm:p-5">
                    <h3 className="mb-3 m-0 text-[16px] font-bold text-[var(--text-primary)]">일간 수익 기여도 (%p)</h3>
                    <DivergingBarChart
                      items={portfolioCalc.dailyContrib}
                      unit="%p"
                      emptyText="일간 수익 기여도를 비교할 자료가 없습니다."
                    />
                  </section>

                  {/* Portfolio Health & Market Alignment Diagnostics */}
                  <section className="aio-card space-y-3 p-4 sm:p-5" aria-label="보유 종목 추세·위험 진단">
                    <h3 className="m-0 text-[15px] font-bold text-[var(--text-primary)]">보유 종목 상태 · 위험 진단</h3>
                    <div className="grid grid-cols-2 gap-2 tabular">
                      <div className="rounded-[var(--radius-control)] bg-[var(--bg-subtle)] p-2.5">
                        <div className="text-[11px] text-[var(--text-muted)]">50일선 위 보유</div>
                        <div className="mt-0.5 text-[16px] font-bold text-[var(--text-primary)]">
                          {portfolioCalc.diagnostics.above50} / {portfolioCalc.diagnostics.total50}
                        </div>
                      </div>
                      <div className="rounded-[var(--radius-control)] bg-[var(--bg-subtle)] p-2.5">
                        <div className="text-[11px] text-[var(--text-muted)]">200일선 위 보유</div>
                        <div className="mt-0.5 text-[16px] font-bold text-[var(--text-primary)]">
                          {portfolioCalc.diagnostics.above200} / {portfolioCalc.diagnostics.total200}
                        </div>
                      </div>
                    </div>

                    {portfolioCalc.diagnostics.sectorBreakdown.length > 0 ? (
                      <div className="space-y-1.5">
                        <div className="text-[11.5px] font-semibold text-[var(--text-secondary)]">섹터 비중</div>
                        {portfolioCalc.diagnostics.sectorBreakdown.slice(0, 5).map((sb) => (
                          <div key={sb.sector} className="grid grid-cols-[minmax(0,1fr)_110px_44px] items-center gap-2 text-[11.5px]">
                            <span className="truncate text-[var(--text-primary)]">{sectorLabelKo(sb.sector)}</span>
                            <div className="h-2 overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                              <div
                                className="h-full rounded-full bg-[var(--accent)]"
                                style={{ width: `${Math.min(100, sb.weight)}%` }}
                              />
                            </div>
                            <span className="tabular text-right font-semibold text-[var(--text-secondary)]">
                              {sb.weight.toFixed(1)}%
                            </span>
                          </div>
                        ))}
                      </div>
                    ) : null}

                    {portfolioCalc.diagnostics.upcomingEarnings.length > 0 ? (
                      <div className="rounded-[var(--radius-control)] border border-[var(--status-warn-border)] bg-[var(--status-warn-bg)] px-3 py-2 text-[11.5px] text-[var(--status-warn)]">
                        <strong>7일 이내 실적 발표: </strong>
                        {portfolioCalc.diagnostics.upcomingEarnings
                          .map((e) => `${e.symbol} (${formatShortDate(e.date)})`)
                          .join(', ')}
                      </div>
                    ) : null}

                    {portfolioCalc.diagnostics.cautionHoldings.length > 0 ? (
                      <div className="space-y-1 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/70 p-2.5 text-[11.5px]">
                        <div className="font-semibold text-[var(--text-primary)]">주의 표시 종목 점검</div>
                        {portfolioCalc.diagnostics.cautionHoldings.map((ch) => (
                          <div key={ch.symbol} className="flex flex-wrap items-center gap-1.5">
                            <Link
                              to={`/stock/${encodeURIComponent(ch.symbol)}`}
                              className="font-mono font-bold text-[var(--accent)] no-underline hover:underline"
                            >
                              {ch.symbol}
                            </Link>
                            <span className="text-[var(--text-secondary)]">
                              {ch.flags.map((f) => CAUTION_FLAG_KO[f] ?? f).join(' · ')}
                            </span>
                          </div>
                        ))}
                      </div>
                    ) : null}
                  </section>

                  {!examplePreview ? (
                    <section className="aio-card p-4">
                      <h3 className="mb-2 m-0 text-[14px] font-bold text-[var(--text-primary)]">현금 잔고 업데이트</h3>
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          const amt = Number(cashInput);
                          if (!Number.isFinite(amt) || amt < 0) return;
                          upsertCashBalance({
                            currency: cashCurrency,
                            amount: amt,
                            asOf: kstWallClock(Date.now()).date as TradeRecord['date'],
                          });
                          setCashInput('');
                        }}
                        className="flex flex-wrap gap-2"
                      >
                        <select
                          value={cashCurrency}
                          onChange={(e) => setCashCurrency(e.target.value as CurrencyCode)}
                          className="h-8 rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 text-[12px]"
                        >
                          <option value="USD">USD ($)</option>
                          <option value="KRW">KRW (₩)</option>
                        </select>
                        <input
                          type="number"
                          min={0}
                          step="any"
                          value={cashInput}
                          onChange={(e) => setCashInput(e.target.value)}
                          placeholder="현금 금액"
                          className="tabular h-8 flex-1 rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 text-[12px]"
                        />
                        <button
                          type="submit"
                          className="h-8 cursor-pointer rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3 text-[12px] font-semibold text-[var(--text-primary)] hover:border-[var(--accent)]"
                        >
                          적용
                        </button>
                      </form>
                    </section>
                  ) : null}
                </div>
              </div>
            ) : null}

            {tab === 'journal' ? (
              <div className="flex flex-col gap-4">
                <section className="aio-card p-4 sm:p-5">
                  <h3 className="mb-3 m-0 text-[16px] font-bold text-[var(--text-primary)]">거래 기록</h3>
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[680px] border-collapse text-[13px] tabular">
                      <thead>
                        <tr className="border-b border-[var(--border-subtle)] text-left text-[12px] text-[var(--text-secondary)]">
                          <th className="whitespace-nowrap py-2 pr-3 font-semibold">날짜</th>
                          <th className="whitespace-nowrap px-2 py-2 font-semibold">종목</th>
                          <th className="whitespace-nowrap px-2 py-2 font-semibold">구분</th>
                          <th className="whitespace-nowrap px-2 py-2 text-right font-semibold">수량</th>
                          <th className="whitespace-nowrap px-2 py-2 text-right font-semibold">가격</th>
                          <th className="whitespace-nowrap px-2 py-2 text-right font-semibold">수수료</th>
                          <th className="whitespace-nowrap px-2 py-2 font-semibold">사유</th>
                          <th className="whitespace-nowrap px-2 py-2 font-semibold">메모</th>
                          {!examplePreview ? <th className="whitespace-nowrap py-2 pl-2 text-right font-semibold">삭제</th> : null}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--border-subtle)]">
                        {activeTrades
                          .slice()
                          .sort((a, b) => b.date.localeCompare(a.date))
                          .map((tr) => (
                            <tr key={tr.id}>
                              <td className="py-2 pr-3 text-[var(--text-secondary)]">{tr.date}</td>
                              <td className="px-2 py-2 font-mono font-bold text-[var(--accent)]">{tr.symbol}</td>
                              <td className="px-2 py-2">
                                <StatusBadge tone={tr.side === 'buy' ? 'good' : 'warn'}>
                                  {tr.side === 'buy' ? '매수' : '매도'}
                                </StatusBadge>
                              </td>
                              <td className="px-2 py-2 text-right">{tr.qty}</td>
                              <td className="px-2 py-2 text-right">{formatPrice(tr.price, tr.currency)}</td>
                              <td className="px-2 py-2 text-right text-[var(--text-secondary)]">{formatPrice(tr.fee, tr.currency)}</td>
                              <td className="px-2 py-2">{TRADE_REASON_KO[tr.reason] ?? tr.reason}</td>
                              <td className="max-w-[220px] truncate px-2 py-2 text-[var(--text-secondary)]">{tr.note || '—'}</td>
                              {!examplePreview ? (
                                <td className="py-2 pl-2 text-right">
                                  <button
                                    type="button"
                                    onClick={() => deleteTrade(tr.id)}
                                    aria-label="거래 삭제"
                                    className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded border-0 bg-transparent text-[var(--text-muted)] hover:bg-[var(--status-bad-bg)] hover:text-[var(--status-bad)]"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </td>
                              ) : null}
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                </section>

                <section className="aio-card p-4 sm:p-5">
                  <h3 className="mb-3 m-0 text-[16px] font-bold text-[var(--text-primary)]">
                    선입선출(FIFO) 실현손익 내역 ({portfolioCalc.fifo.closed.length}건)
                  </h3>
                  {portfolioCalc.fifo.closed.length === 0 ? (
                    <p className="m-0 text-[12px] text-[var(--text-secondary)]">청산된 로트가 없습니다.</p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[600px] border-collapse text-[13px] tabular">
                        <thead>
                          <tr className="border-b border-[var(--border-subtle)] text-left text-[12px] text-[var(--text-secondary)]">
                            <th className="whitespace-nowrap py-2 pr-3 font-semibold">종목</th>
                            <th className="whitespace-nowrap px-2 py-2 font-semibold">매수일 → 매도일</th>
                            <th className="whitespace-nowrap px-2 py-2 text-right font-semibold">수량</th>
                            <th className="whitespace-nowrap px-2 py-2 text-right font-semibold">손익</th>
                            <th className="whitespace-nowrap px-2 py-2 text-right font-semibold">수익률</th>
                            <th className="whitespace-nowrap pl-2 py-2 text-right font-semibold">보유일</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--border-subtle)]">
                          {portfolioCalc.fifo.closed.map((lot) => (
                            <tr key={`${lot.buyId}-${lot.sellId}`}>
                              <td className="py-2 pr-3 font-mono font-bold">{lot.symbol}</td>
                              <td className="px-2 py-2 text-[var(--text-secondary)]">{lot.openDate} → {lot.closeDate}</td>
                              <td className="px-2 py-2 text-right">{lot.qty}</td>
                              <td className="px-2 py-2 text-right font-semibold">{formatCurrencyAmount(lot.pnl, lot.currency)}</td>
                              <td className="px-2 py-2 text-right"><SignedPctText value={lot.pnlPct} /></td>
                              <td className="pl-2 py-2 text-right text-[var(--text-secondary)]">{lot.holdDays}일</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
              </div>
            ) : null}

            {tab === 'theses' ? (
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <section className="aio-card p-4 sm:p-5">
                  <h3 className="mb-3 m-0 text-[16px] font-bold text-[var(--text-primary)]">기록한 투자 논지</h3>
                  {activeTheses.length === 0 ? (
                    <p className="m-0 text-[12px] text-[var(--text-secondary)]">
                      종목 워크스페이스의 &apos;내 논지 &amp; 복기&apos; 탭에서 가설을 남길 수 있습니다.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {activeTheses.map((th) => (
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
                  {activeWatchlists.flatMap((w) => w.symbols).length === 0 ? (
                    <p className="m-0 text-[12px] text-[var(--text-secondary)]">등록된 관심 종목이 없습니다.</p>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {Array.from(new Set(activeWatchlists.flatMap((w) => w.symbols))).map((sym) => {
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
            ) : null}
          </>
        )}
      </div>

      {/* Add Trade Modal with Currency Selector & $/₩ Prefix */}
      {tradeModalOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[1px]"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setTradeModalOpen(false);
          }}
          role="dialog"
          aria-modal="true"
          aria-label="거래 기록 추가"
        >
          <form
            onSubmit={handleAddTrade}
            className="w-full max-w-[460px] space-y-3 rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-popover)]"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="m-0 text-[16px] font-bold text-[var(--text-primary)]">거래 기록 추가</h2>
              <div className="inline-flex overflow-hidden rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-0.5">
                {(['USD', 'KRW'] as const).map((curr) => (
                  <button
                    key={curr}
                    type="button"
                    onClick={() => {
                      setTradeCurrency(curr);
                      setTradeCurrencyManual(true);
                    }}
                    className={`cursor-pointer rounded-[6px] border-0 px-2.5 py-0.5 font-mono text-[11px] font-semibold ${
                      tradeCurrency === curr
                        ? 'bg-[var(--bg-surface)] text-[var(--accent)] shadow-xs'
                        : 'bg-transparent text-[var(--text-muted)]'
                    }`}
                  >
                    {curr === 'USD' ? '$ USD' : '₩ KRW'}
                  </button>
                ))}
              </div>
            </div>

            {formError ? (
              <div className="rounded-[var(--radius-tag)] bg-[var(--status-bad-bg)] px-3 py-2 text-[12px] text-[var(--status-bad)]">
                {formError}
              </div>
            ) : null}

            <div className="grid grid-cols-2 gap-2.5 text-[12px]">
              <label className="relative flex flex-col gap-1">
                종목 티커·이름
                <input
                  required
                  value={symbol}
                  onFocus={() => setSymbolSuggestOpen(true)}
                  onBlur={() => window.setTimeout(() => setSymbolSuggestOpen(false), 140)}
                  onChange={(e) => {
                    const next = e.target.value;
                    setSymbol(next);
                    setSymbolSuggestOpen(true);
                    if (!tradeCurrencyManual) {
                      const inferred = inferListingCurrency(next.trim().toUpperCase());
                      if (inferred === 'KRW' || inferred === 'USD') setTradeCurrency(inferred);
                    }
                  }}
                  placeholder="NVDA, 삼성전자, 005930.KS"
                  className="h-9 rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 text-[13px]"
                />
                {symbolSuggestOpen && tradeSymbolSuggestions.length > 0 ? (
                  <div className="aio-scroll absolute left-0 right-0 top-[62px] z-30 max-h-[200px] overflow-y-auto rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)] py-1 shadow-[var(--shadow-popover)]">
                    {tradeSymbolSuggestions.map((s) => (
                      <button
                        key={s.symbol}
                        type="button"
                        onMouseDown={(ev) => {
                          ev.preventDefault();
                          setSymbol(s.symbol);
                          setTradeCurrency(s.market === 'KR' ? 'KRW' : 'USD');
                          setTradeCurrencyManual(false);
                          setSymbolSuggestOpen(false);
                        }}
                        className="flex w-full cursor-pointer items-center justify-between gap-2 border-0 bg-transparent px-2.5 py-1.5 text-left text-[12px] hover:bg-[var(--bg-subtle)]"
                      >
                        <span className="min-w-0 truncate">
                          <strong className="font-mono text-[var(--accent)]">{s.symbol}</strong>
                          {s.name && s.name !== s.symbol ? (
                            <span className="ml-1.5 text-[var(--text-secondary)]">{s.name}</span>
                          ) : null}
                        </span>
                        {s.price !== null ? (
                          <span className="tabular shrink-0 text-[11px] text-[var(--text-muted)]">
                            {formatPrice(s.price, s.market)}
                          </span>
                        ) : null}
                      </button>
                    ))}
                  </div>
                ) : null}
              </label>
              <label className="flex flex-col gap-1">
                매수 / 매도
                <select
                  value={side}
                  onChange={(e) => setSide(e.target.value === 'sell' ? 'sell' : 'buy')}
                  className="h-9 rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 text-[13px]"
                >
                  <option value="buy">매수</option>
                  <option value="sell">매도</option>
                </select>
              </label>
              <label className="flex flex-col gap-1">
                거래일
                <input
                  type="date"
                  required
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="h-9 rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 text-[13px]"
                />
              </label>
              <label className="flex flex-col gap-1">
                사유
                <select
                  value={reason}
                  onChange={(e) => setReason(e.target.value as TradeReason)}
                  className="h-9 rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 text-[13px]"
                >
                  {Object.entries(TRADE_REASON_KO).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-1">
                수량
                <input
                  type="number"
                  required
                  min={0}
                  step="any"
                  value={qty}
                  onChange={(e) => setQty(e.target.value)}
                  className="tabular h-9 rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 text-[13px]"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="flex items-center justify-between gap-1">
                  <span>단가 ({tradeCurrency})</span>
                  {matchedTradeStock?.price != null ? (
                    <button
                      type="button"
                      onClick={() => setPrice(String(matchedTradeStock.price))}
                      className="cursor-pointer border-0 bg-transparent p-0 text-[10.5px] font-semibold text-[var(--accent)] hover:underline"
                    >
                      종가 {formatPrice(matchedTradeStock.price, matchedTradeStock.market)} 적용
                    </button>
                  ) : null}
                </span>
                <div className="relative">
                  <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 font-mono text-[12px] text-[var(--text-muted)]">
                    {currencyPrefix}
                  </span>
                  <input
                    type="number"
                    required
                    min={0}
                    step="any"
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                    className="tabular h-9 w-full rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)] pl-7 pr-2.5 text-[13px]"
                  />
                </div>
              </label>
            </div>

            <label className="flex flex-col gap-1 text-[12px]">
              수수료 ({tradeCurrency})
              <div className="relative">
                <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 font-mono text-[12px] text-[var(--text-muted)]">
                  {currencyPrefix}
                </span>
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={fee}
                  onChange={(e) => setFee(e.target.value)}
                  className="tabular h-9 w-full rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)] pl-7 pr-2.5 text-[13px]"
                />
              </div>
            </label>

            <label className="flex flex-col gap-1 text-[12px]">
              메모
              <input
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="진입·청산 근거 간략 메모"
                className="h-9 rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 text-[13px]"
              />
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setTradeModalOpen(false)}
                className="h-9 cursor-pointer rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 text-[13px] hover:bg-[var(--bg-subtle)]"
              >
                취소
              </button>
              <button
                type="submit"
                className="h-9 cursor-pointer rounded-[var(--radius-control)] border-0 bg-[var(--accent)] px-4 text-[13px] font-semibold text-[var(--accent-ink)] hover:bg-[var(--accent-hover)]"
              >
                저장
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}
