import type { MarketCode, ScreenerStockRow, StockDossier } from '@aio/contracts';
import { MA_ORDER_LABEL } from '@aio/domain';
import { CandleChart } from '@/components/charts/CandleChart';
import { axisStateToTone, SignedPctText, StatusBadge } from '@/components/StatusBadge';
import { formatPrice, VCP_STAGE_KO } from '@/lib/format';
import type { StockTechnicals } from './stock-metrics';

interface StockChartTabProps {
  readonly symbol: string;
  readonly dossier: StockDossier;
  readonly rowMatch: ScreenerStockRow | null;
  readonly market: MarketCode;
  readonly decimals: number;
  readonly tech: StockTechnicals | null;
  readonly onAskAi?: (section?: string, prompt?: string) => void;
}

export function StockChartTab({
  symbol,
  dossier,
  rowMatch,
  market,
  decimals,
  tech,
  onAskAi,
}: StockChartTabProps) {
  const rsiValue = tech?.rsi ?? null;
  const rsiClamped = rsiValue !== null ? Math.max(0, Math.min(100, rsiValue)) : null;

  return (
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
          {onAskAi ? (
            <button
              type="button"
              onClick={() =>
                onAskAi?.(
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
  );
}
