import { useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  Download,
  Eye,
  Plus,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import type {
  ColumnarHistory,
  DailyBrief,
  FxLeg,
  ScreenerSnapshot,
  ScreenerStockRow,
} from '@aio/contracts';
import { kstWallClock, resolveFxRate, valuePortfolio } from '@aio/domain';
import type { DataResource } from '@/data/hooks';
import { pagePanel, pageTab } from '@/components/page-tabs';
import { SignedPctText, StatusBadge } from '@/components/StatusBadge';
import {
  formatCurrencyAmount,
  formatNumber,
  sectorLabelKo,
} from '@/lib/format';
import { latestValid } from '@/lib/history';
import { useRowsBySymbol } from '@/lib/user-universe';
import {
  EXAMPLE_CASH,
  EXAMPLE_FX_LEGS,
  EXAMPLE_THESIS_NOTES,
  EXAMPLE_TRADES,
  EXAMPLE_WATCHLISTS,
} from '@/lib/sample-data';
import { useVaultStore, type VaultImportResult } from '@/store/vault';
import { PortfolioHoldingsTab, useCashDraft, type PortfolioDiagnostics } from './portfolio/PortfolioHoldingsTab';
import { PortfolioJournalTab } from './portfolio/PortfolioJournalTab';
import { PortfolioThesesTab } from './portfolio/PortfolioThesesTab';
import { TradeEntryModal } from './portfolio/TradeEntryModal';

type PortfolioTab = 'holdings' | 'journal' | 'theses';

interface PortfolioPageProps {
  readonly now: number;
  readonly screenerResource: DataResource<{ readonly core: ScreenerSnapshot; readonly prev: ScreenerSnapshot | null }>;
  readonly coreRows?: readonly ScreenerStockRow[];
  readonly briefResource?: DataResource<DailyBrief>;
  readonly historyResource?: DataResource<ColumnarHistory>;
}

const CONCENTRATION_KIND_KO: Readonly<Record<string, string>> = {
  holding: '단일 종목',
  top3: '상위 3종목',
  sector: '단일 섹터',
};

function hasRecoveryCopy() {
  try { return !!localStorage.getItem('aio-v2-before-import'); } catch { return false; }
}

export function PortfolioPage({ now, screenerResource, coreRows, briefResource, historyResource }: PortfolioPageProps) {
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
  const updateThesisStatus = useVaultStore((s) => s.updateThesisStatus);
  const upsertCashBalance = useVaultStore((s) => s.upsertCashBalance);
  const importVaultJson = useVaultStore((s) => s.importVaultJson);
  const exportVaultV2Json = useVaultStore((s) => s.exportVaultV2Json);
  const clearAllUserData = useVaultStore((s) => s.clearAllUserData);

  const [params, setParams] = useSearchParams();
  const rawTab = params.get('tab');
  const tab: PortfolioTab = rawTab === 'journal' || rawTab === 'theses' ? rawTab : 'holdings';
  const setTab = (id: PortfolioTab) => {
    const next = new URLSearchParams(params);
    if (id === 'holdings') next.delete('tab');
    else next.set('tab', id);
    setParams(next, { replace: true });
  };
  const cashDraft = useCashDraft();
  // Escape and backdrop dismissal suspend the draft. Explicit cancel/save discard it.
  const [tradeState, setTradeState] = useState<'closed' | 'editing' | 'suspended'>('closed');
  const resetTrade = () => setTradeState('closed');
  const [importNotice, setImportNotice] = useState<VaultImportResult | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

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
    const observedAt = `${liveUsdKrw.asOf.slice(0, 10)}T00:00:00.000Z` as FxLeg['observedAt'];
    return [
      { from: 'USD', to: 'KRW', rate: liveUsdKrw.rate, observedAt, source: liveUsdKrw.source },
      ...base,
    ];
  }, [examplePreview, liveUsdKrw, storeFx]);

  const appliedFx = resolveFxRate(activeFx, 'USD', 'KRW', now);
  const isEmpty = !examplePreview && storeTrades.length === 0 && storeCash.length === 0;
  const allRows = screenerResource.data?.core.rows ?? [];

  const rowsBySymbol = useRowsBySymbol(allRows);

  const portfolioCalc = useMemo(() => {
    const valuation = valuePortfolio(activeTrades, activeCash, rowsBySymbol, activeFx, displayCurrency, now);
    const { holdings, concentration } = valuation;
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

    const fifoAnomalies = valuation.fifo.sells.filter((s) => s.ambiguousQty > 0 || s.noBuyQty > 0);
    const diagnostics: PortfolioDiagnostics = {
      above50,
      total50,
      above200,
      total200,
      sectorBreakdown: valuation.showConcentration ? sectorBreakdown : [],
      cautionHoldings,
      upcomingEarnings,
    };

    return { valuation, fifoAnomalies, diagnostics };
  }, [activeCash, activeFx, activeTrades, briefResource?.data?.calendarAhead, briefResource?.data?.session, displayCurrency, now, rowsBySymbol]);

  const handleImportFile = async (file: File) => {
    try {
      const text = await file.text();
      const raw: unknown = JSON.parse(text);
      const result = importVaultJson(raw);
      if (result.ok) {
        resetTrade();
        cashDraft.setCashInput('');
      }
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

  const handleExport = (recovery = false) => {
    const payload = recovery ? JSON.parse(localStorage.getItem('aio-v2-before-import') ?? 'null') : exportVaultV2Json();
    if (!payload) return;
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `aio-vault-v2-${recovery ? 'before-import-' : ''}${kstWallClock(Date.now()).date}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const { valuation, fifoAnomalies, diagnostics } = portfolioCalc;
  const allHeldHaveSnapshotQuote =
    valuation.concentration.heldSymbols.length > 0 &&
    valuation.concentration.heldSymbols.every((sym) => {
      const r = rowsBySymbol.get(sym.toUpperCase());
      return Boolean(r && typeof r.price === 'number' && r.price > 0);
    });
  const topWeight = valuation.concentration.topWeightPct;
  const topConcentrationAlert =
    valuation.concentration.alerts.find((a) => a.severity === 'over') ??
    valuation.concentration.alerts.find((a) => a.severity === 'watch') ??
    null;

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
          {appliedFx.ok && appliedFx.leg ? (
            <span className="hidden tabular text-[11px] text-[var(--text-muted)] md:inline">
              환율 {formatNumber(appliedFx.rate, 1)}원/$ · {appliedFx.leg.observedAt.slice(0, 10)}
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

        {!examplePreview && (
          <div className="flex flex-wrap gap-4 text-[13px]">
            <button type="button" className="inline-flex items-center gap-1" onClick={() => handleExport()}>
              <Download className="h-4 w-4" />백업 내보내기
            </button>
            {hasRecoveryCopy() && <button type="button" onClick={() => handleExport(true)}>복원 전 사본 내려받기</button>}
          </div>
        )}

        {/* Empty State with 3 Clear Actions + Value Preview */}
        {isEmpty && tab !== 'theses' ? (
          <section className="aio-card flex flex-col items-center gap-6 px-6 py-10 text-center sm:py-12">
            <div className="space-y-1.5">
              <h2 className="m-0 text-[22px] font-bold text-[var(--text-primary)]">내 포트폴리오 시작하기</h2>
              <p className="m-0 max-w-[480px] text-[13.5px] leading-relaxed text-[var(--text-secondary)]">
                기록은 이 브라우저에만 저장됩니다. 기기를 바꾸기 전에는 백업을 내려받으세요.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => setTradeState('editing')}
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
                백업 가져오기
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
                  어느 종목과 업종에 자산이 몰려 있는지 확인합니다.
                </p>
              </div>
              <div className="rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/45 p-3.5">
                <div className="text-[12.5px] font-bold text-[var(--text-primary)]">거래 내역과 손익</div>
                <p className="mt-1 mb-0 text-[11.5px] leading-relaxed text-[var(--text-secondary)]">
                  거래 이유와 손익을 함께 보며 지난 판단을 돌아봅니다.
                </p>
              </div>
              <div className="rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/45 p-3.5">
                <div className="text-[12.5px] font-bold text-[var(--text-primary)]">투자 이유와 점검일</div>
                <p className="mt-1 mb-0 text-[11.5px] leading-relaxed text-[var(--text-secondary)]">
                  어떤 변화가 생기면 판단을 다시 살펴볼지 기록합니다.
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
                  onClick={() => setTradeState('editing')}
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

              </div>

              {!examplePreview ? (
                <button
                  type="button"
                  onClick={() => {
                    if (window.confirm('거래·현금·환율·논지·관심목록·저장 조건·스크랩·개인 일정·최근 조회·비교 목록과 복원 전 사본을 모두 삭제할까요?')) {
                      cashDraft.setCashInput('');
                      resetTrade();
                      localStorage.removeItem('aio-v2-before-import');
                      clearAllUserData();
                    }
                  }}
                  className="cursor-pointer rounded-[var(--radius-control)] border border-[var(--status-bad-border)] bg-transparent px-2.5 py-1 text-[12px] text-[var(--status-bad)] hover:bg-[var(--status-bad-bg)]"
                >
                  전체 삭제
                </button>
              ) : null}
            </div>

            {!isEmpty && tab === 'holdings' && (
              <>
                {valuation.missing.length > 0 && (
                  <p role="status" className="m-0 text-sm text-[var(--status-warn)]">
                    일부 계산 보류 · {valuation.missing.join(' · ')}
                  </p>
                )}
                {valuation.holdings.length > 0 && (
                  <p className="m-0 text-xs text-[var(--text-muted)]">
                    {valuation.dailyDeltaPct === null
                      ? '일간 비교 보류 · 같은 거래일의 종가와 수익률이 필요하며 거래·현금 변동이 있는 날은 제외합니다.'
                      : '종가 기준 · 일간 변동은 환율과 현금 잔고를 고정한 가격 효과입니다.'}
                  </p>
                )}
                <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
                  <div className="aio-card p-4">
                    <div className="text-[12px] text-[var(--text-secondary)]">총 평가액 ({displayCurrency})</div>
                    <div className="kpi-num mt-1 text-[24px] font-bold text-[var(--text-primary)]">
                      {formatCurrencyAmount(valuation.totalEquity, displayCurrency)}
                    </div>
                    <div className="mt-1 text-[11px] text-[var(--text-muted)]">
                      보유 {valuation.holdings.length}종목 · 현금 {formatCurrencyAmount(valuation.cashBase, displayCurrency)}
                    </div>
                  </div>
                  <div className="aio-card p-4">
                    <div className="text-[12px] text-[var(--text-secondary)]">일간 변동 (추정)</div>
                    <div className="kpi-num mt-1 text-[24px] font-bold text-[var(--text-primary)]">
                      {formatCurrencyAmount(valuation.dailyDeltaBase, displayCurrency)}
                    </div>
                    <div className="mt-1 text-[12px]">
                      <SignedPctText value={valuation.dailyDeltaPct} />
                    </div>
                  </div>
                  <div className="aio-card p-4">
                    <div className="text-[12px] text-[var(--text-secondary)]">누적 평가손익</div>
                    <div className="kpi-num mt-1 text-[24px] font-bold text-[var(--text-primary)]">
                      {formatCurrencyAmount(valuation.totalUnrealizedBase, displayCurrency)}
                    </div>
                    <div className="tabular mt-1 text-[11px] text-[var(--text-muted)]">
                      실현손익 {formatCurrencyAmount(valuation.totalRealizedBase, displayCurrency)}
                    </div>
                  </div>
                  <div className="aio-card p-4">
                    <div className="text-[12px] text-[var(--text-secondary)]">현금 비중</div>
                    <div className="kpi-num mt-1 text-[24px] font-bold text-[var(--text-primary)]">
                      {valuation.cashWeightPct !== null ? `${valuation.cashWeightPct.toFixed(1)}%` : '—'}
                    </div>
                    <div className="mt-1">
                      {!valuation.showConcentration || valuation.concentration.status === 'unavailable' ? (
                        <StatusBadge tone="muted">
                          {allHeldHaveSnapshotQuote ? '확정 집중도 대기 (직전 종가 지연)' : '집중도 확인 불가 (환율·시세 누락)'}
                        </StatusBadge>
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

              </>
            )}

            {tab !== 'theses' && !isEmpty && (
              <>
                {/* FIFO / Valuation Integrity Warnings */}
                {(fifoAnomalies.length > 0 || valuation.concentration.heldSymbols.length > 0) ? (
                  <div className="space-y-1 rounded-[var(--radius-control)] border border-[var(--status-warn-border)] bg-[var(--status-warn-bg)] px-3.5 py-2.5 text-[12px] text-[var(--status-warn)]">
                    {fifoAnomalies.length > 0 ? (
                      <div>
                        <strong>매매 순서·수량 점검 필요: </strong>
                        {fifoAnomalies
                          .map((a) =>
                            `${a.symbol}(${a.date})${a.noBuyQty > 0 ? ` 매수 기록 없는 매도 ${a.noBuyQty}주` : ''}${a.ambiguousQty > 0 ? ` 당일 순서 미확정 ${a.ambiguousQty}주` : ''}`,
                          )
                          .join(', ')}
                      </div>
                    ) : null}
                    {valuation.concentration.heldSymbols.length > 0 ? (
                      <div>
                        <strong>
                          {allHeldHaveSnapshotQuote
                            ? '확정 종가 대기 종목(직전 스냅샷 지연 · 하단 X-Ray는 직전 종가 참고): '
                            : '평가 비중 보류 종목(시세·환율 누락): '}
                        </strong>
                        {valuation.concentration.heldSymbols.join(', ')}
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </>
            )}

            {tab === 'holdings' ? (
              <PortfolioHoldingsTab
                draft={cashDraft}
                valuation={valuation}
                diagnostics={diagnostics}
                rowsBySymbol={rowsBySymbol}
                coreRows={coreRows}
                allRows={allRows}
                activeCash={activeCash}
                activeTheses={activeTheses}
                activeFx={activeFx}
                displayCurrency={displayCurrency}
                examplePreview={examplePreview}
                onUpsertCash={upsertCashBalance}
              />
            ) : null}

            {tab === 'journal' ? (
              <PortfolioJournalTab
                trades={activeTrades}
                closedLots={valuation.fifo.closed}
                holdings={valuation.holdings}
                examplePreview={examplePreview}
                onDeleteTrade={deleteTrade}
              />
            ) : null}

            {tab === 'theses' ? (
              <PortfolioThesesTab
                theses={activeTheses}
                today={kstWallClock(now).date}
                watchlists={activeWatchlists}
                rowsBySymbol={rowsBySymbol}
                examplePreview={examplePreview}
                onUpdateThesisStatus={updateThesisStatus}
              />
            ) : null}
          </>
        )}
      </div>

      {tradeState !== 'closed' && <TradeEntryModal
        open={tradeState === 'editing'}
        onDiscard={resetTrade}
        storeTrades={storeTrades}
        rowsBySymbol={rowsBySymbol}
        allRows={allRows}
        onAddTrade={addTrade}
        onClose={() => setTradeState('suspended')}
      />}
    </div>
  );
}
