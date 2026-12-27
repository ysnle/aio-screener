import type { ScreenerStockRow } from '@aio/contracts';
import { classifyTrend } from '@aio/domain';
import { StockChartWorkbench } from '@/components/charts/StockChartWorkbench';
import type { ChartAiContextPayload } from '@/components/charts/chart-workbench-types';
import { axisStateToTone, SignedPctText, StatusBadge } from '@/components/StatusBadge';
import { formatFullDate, formatPct } from '@/lib/format';
import type { StockTab } from './stock-metrics';

interface StockScreenerFallbackViewProps {
  readonly symbol: string;
  readonly rowMatch: ScreenerStockRow;
  readonly activeTab: StockTab;
  readonly setTab: (tab: StockTab) => void;
  readonly onAskAi?: (section?: string, prompt?: string, extra?: ChartAiContextPayload) => void;
}

export function StockScreenerFallbackView({
  symbol,
  rowMatch,
  activeTab,
  setTab,
  onAskAi,
}: StockScreenerFallbackViewProps) {
  const rowTrend = classifyTrend({
    vs50: rowMatch.vs50,
    vs200: rowMatch.vs200,
    adrPct: rowMatch.adrPct,
    ret5d: rowMatch.ret1w,
    positionOnly: rowMatch.ret1w === null,
  });

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--accent-soft)]/50 px-4 py-3 text-[12.5px] text-[var(--text-secondary)]">
        <span>
          <strong className="text-[var(--text-primary)]">{symbol}</strong>은 아직 개별 상세 분석 리포트(일봉·재무 원자료·공시)가 생성되지 않아{' '}
          <strong>스크리너 최신 스냅샷({formatFullDate(rowMatch.asOf)})</strong> 기준으로 요약 표시합니다.
        </span>
        {onAskAi ? (
          <button
            type="button"
            onClick={() => onAskAi?.(undefined, `${symbol} (${rowMatch.name})의 핵심 사업·실적 쟁점과 현재 주가 위치를 요약해 줘`)}
            className="shrink-0 cursor-pointer rounded-[var(--radius-control)] border border-[var(--accent)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11.5px] font-semibold text-[var(--accent)] hover:bg-[var(--accent-soft)]"
          >
            AI로 종목 조사
          </button>
        ) : null}
      </div>

      {activeTab === 'chart' ? (
        <StockChartWorkbench
          symbol={symbol}
          market={rowMatch.market}
          decimals={rowMatch.market === 'KR' ? 0 : 2}
          fallbackBars={[]}
          rowMatch={rowMatch}
          onAskAi={onAskAi}
        />
      ) : null}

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
              ? '상단 워크벤치에서 Yahoo Finance 다년 일봉·주봉·월봉 차트와 원클릭 기술적 도구를 바로 사용할 수 있습니다.'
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
  );
}

export function StockCloseSummaryCard({
  rowMatch,
  activeTab,
}: {
  readonly rowMatch: ScreenerStockRow;
  readonly activeTab: StockTab;
}) {
  return (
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
  );
}
