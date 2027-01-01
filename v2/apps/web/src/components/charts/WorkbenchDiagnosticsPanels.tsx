import type { ScreenerStockRow } from '@aio/contracts';
import {
  MA_ORDER_LABEL,
  type buildStructureDiagnosis,
  type computeAdx,
  type computeObv,
  type computePerformanceRiskMatrix,
  type computeVolatilitySqueeze,
} from '@aio/domain';
import { DisclosureCard } from '@/components/DisclosureCard';
import { axisStateToTone, SignedPctText, StatusBadge } from '@/components/StatusBadge';
import { VCP_STAGE_KO } from '@/lib/format';
import type { computeStockTechnicals } from '@/pages/stock/stock-metrics';

interface WorkbenchRiskDisclosureProps {
  readonly riskMatrix: NonNullable<ReturnType<typeof computePerformanceRiskMatrix>>;
}

export function WorkbenchRiskDisclosure({ riskMatrix }: WorkbenchRiskDisclosureProps) {
  return (
    <div className="border-t border-[var(--border-subtle)] pt-3">
      <DisclosureCard
        title="선택 구간 리스크 · 일봉 이력의 월별 수익률"
        summary={`${riskMatrix.startDate} ~ ${riskMatrix.endDate} MDD ${riskMatrix.mddPct.toFixed(1)}% · 연율화 변동성 ${riskMatrix.annVolPct !== null ? `${riskMatrix.annVolPct.toFixed(1)}%` : '—'} · 전체 일봉 완료월 승률 ${riskMatrix.monthlyWinRatePct !== null ? `${riskMatrix.monthlyWinRatePct.toFixed(0)}%` : '—'} (${riskMatrix.totalMonths}개월)`}
        defaultOpen={false}
      >
        <div className="space-y-3">
          <p>
            월별 수익률은 보유한 일봉 이력에서 전월 말과 해당 월 말 종가를 비교합니다. 마지막 관측 월은 제외하고 12개월이 모두 있을 때만 연간 수익률을 표시합니다.
          </p>
          <div className="grid grid-cols-2 gap-2 tabular sm:grid-cols-5">
            <div className="rounded-[var(--radius-control)] bg-[var(--bg-subtle)] p-2.5">
              <div className="text-[11px] text-[var(--text-muted)]">최대낙폭 (MDD)</div>
              <div className="mt-0.5 text-[15px] font-bold text-[var(--status-bad)]">
                {riskMatrix.mddPct.toFixed(1)}%
              </div>
              <div className="text-[10.5px] text-[var(--text-muted)]">
                {riskMatrix.mddRecoveryBars !== null ? `${riskMatrix.mddRecoveryBars}봉 만에 회복` : '고점 회복 진행 중'}
              </div>
            </div>
            <div className="rounded-[var(--radius-control)] bg-[var(--bg-subtle)] p-2.5">
              <div className="text-[11px] text-[var(--text-muted)]">기간 누적 / CAGR</div>
              <div className="mt-0.5 text-[15px] font-bold text-[var(--text-primary)]">
                <SignedPctText value={riskMatrix.totalReturnPct} decimals={1} />
              </div>
              <div className="text-[10.5px] text-[var(--text-muted)]">
                CAGR {riskMatrix.cagrPct !== null ? `${riskMatrix.cagrPct > 0 ? '+' : ''}${riskMatrix.cagrPct.toFixed(1)}%` : '—'}
              </div>
            </div>
            <div className="rounded-[var(--radius-control)] bg-[var(--bg-subtle)] p-2.5">
              <div className="text-[11px] text-[var(--text-muted)]">샤프 / 소르티노</div>
              <div className="mt-0.5 text-[15px] font-bold text-[var(--text-primary)]">
                {riskMatrix.sharpe !== null ? riskMatrix.sharpe.toFixed(2) : '—'}
                {' / '}
                {riskMatrix.sortino !== null ? riskMatrix.sortino.toFixed(2) : '—'}
              </div>
              <div className="text-[10.5px] text-[var(--text-muted)]">무위험 0% 기준 참고</div>
            </div>
            <div className="rounded-[var(--radius-control)] bg-[var(--bg-subtle)] p-2.5">
              <div className="text-[11px] text-[var(--text-muted)]">연율화 변동성</div>
              <div className="mt-0.5 text-[15px] font-bold text-[var(--text-primary)]">
                {riskMatrix.annVolPct !== null ? `${riskMatrix.annVolPct.toFixed(1)}%` : '—'}
              </div>
              <div className="text-[10.5px] text-[var(--text-muted)]">
                일간 수익률 하위 5% 경계 {riskMatrix.var95DailyPct !== null ? `${riskMatrix.var95DailyPct.toFixed(1)}%` : '—'}
              </div>
            </div>
            <div className="rounded-[var(--radius-control)] bg-[var(--bg-subtle)] p-2.5">
              <div className="text-[11px] text-[var(--text-muted)]">월간 상승 비율</div>
              <div className="mt-0.5 text-[15px] font-bold text-[var(--text-primary)]">
                {riskMatrix.monthlyWinRatePct !== null ? `${riskMatrix.monthlyWinRatePct.toFixed(1)}%` : '—'}
              </div>
              <div className="text-[10.5px] text-[var(--text-muted)]">완료월 {riskMatrix.totalMonths}개월 기준</div>
            </div>
          </div>

          {riskMatrix.years.length > 0 ? (
            <div tabIndex={0} className="overflow-x-auto">
              <table className="w-full min-w-[620px] border-collapse text-[11.5px] tabular">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] text-[var(--text-muted)]">
                    <th className="py-1.5 pr-2 text-left font-semibold">연도</th>
                    {Array.from({ length: 12 }, (_, idx) => (
                      <th key={idx} className="px-1 py-1.5 text-center font-medium">
                        {idx + 1}월
                      </th>
                    ))}
                    <th className="py-1.5 pl-2 text-right font-semibold">연간</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {riskMatrix.years.map((yr) => (
                    <tr key={yr.year}>
                      <td className="py-1.5 pr-2 font-mono font-bold text-[var(--text-primary)]">{yr.year}</td>
                      {yr.months.map((val, mIdx) => {
                        const intensity = val === null ? 0 : Math.min(1, Math.abs(val) / 14);
                        const bgStyle =
                          val === null
                            ? undefined
                            : val > 0
                              ? { backgroundColor: `color-mix(in srgb, var(--dir-up) ${Math.round(8 + intensity * 26)}%, transparent)` }
                              : val < 0
                                ? { backgroundColor: `color-mix(in srgb, var(--dir-down) ${Math.round(8 + intensity * 26)}%, transparent)` }
                                : undefined;
                        return (
                          <td
                            key={mIdx}
                            style={bgStyle}
                            className="px-1 py-1.5 text-center font-medium text-[var(--text-primary)]"
                          >
                            {val !== null ? `${val > 0 ? '+' : ''}${val.toFixed(1)}` : '—'}
                          </td>
                        );
                      })}
                      <td className="py-1.5 pl-2 text-right font-bold">
                        <SignedPctText value={yr.annualPct} decimals={1} className="text-[11.5px]" />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
        </div>
      </DisclosureCard>
    </div>
  );
}

interface WorkbenchDiagnosticSidebarProps {
  readonly structureDiagnosis: ReturnType<typeof buildStructureDiagnosis>;
  readonly tech: ReturnType<typeof computeStockTechnicals> | null;
  readonly rsiLatest: number | null;
  readonly volumeLatestMultiple: number | null;
  readonly adxResult: ReturnType<typeof computeAdx>;
  readonly squeezeResult: ReturnType<typeof computeVolatilitySqueeze>;
  readonly obvResult: ReturnType<typeof computeObv>;
  readonly rowMatch: ScreenerStockRow | null;
  readonly fmtVal: (v: number) => string;
  readonly canAskAi: boolean;
  readonly onAskAiChart: () => void;
}

export function WorkbenchDiagnosticSidebar({
  structureDiagnosis,
  tech,
  rsiLatest,
  volumeLatestMultiple,
  adxResult,
  squeezeResult,
  obvResult,
  rowMatch,
  fmtVal,
  canAskAi,
  onAskAiChart,
}: WorkbenchDiagnosticSidebarProps) {
  return (
    <aside className="aio-card flex flex-col gap-3.5 p-4 sm:p-5">
      <div className="flex items-center justify-between gap-2">
        <h3 className="m-0 text-[15px] font-bold text-[var(--text-primary)]">구조 진단 · 기술적 위치</h3>
        {canAskAi ? (
          <button
            type="button"
            onClick={onAskAiChart}
            className="cursor-pointer rounded-[var(--radius-pill)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--accent)] hover:bg-[var(--accent-soft)]"
          >
            AI 차트 해설
          </button>
        ) : null}
      </div>

      {/* Factual 3-line structure diagnosis */}
      {structureDiagnosis.length > 0 ? (
        <div className="flex flex-col gap-2" aria-label="구조 진단 체크리스트">
          {structureDiagnosis.map((item) => (
            <div
              key={item.id}
              className="rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/75 p-2.5"
            >
              <div className="mb-1 flex items-center justify-between gap-2">
                <span className="text-[12px] font-bold text-[var(--text-primary)]">{item.title}</span>
                <StatusBadge
                  tone={item.status === 'pass' ? 'good' : item.status === 'warn' ? 'warn' : 'muted'}
                  className="px-1.5 py-0 text-[10px]"
                >
                  {item.status === 'pass' ? '양호' : item.status === 'warn' ? '주의' : '참고'}
                </StatusBadge>
              </div>
              <p className="m-0 text-[11.5px] leading-relaxed text-[var(--text-secondary)]">
                {item.detail}
              </p>
            </div>
          ))}
        </div>
      ) : null}

      {/* Core technical metrics table */}
      {tech ? (
        <div className="divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)] pt-2 text-[12.5px]">
          {[
            {
              label: '일봉 추세',
              val: tech.trend ? (
                <StatusBadge tone={axisStateToTone(tech.trend.tone)}>{tech.trend.label}</StatusBadge>
              ) : (
                '—'
              ),
            },
            {
              label: '일봉 이동평균 배열',
              val: tech.alignment ? (
                <StatusBadge
                  tone={tech.alignment === 'up' ? 'good' : tech.alignment === 'down' ? 'bad' : 'muted'}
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
                  <span className={Math.abs(tech.ext50) >= 4 ? 'text-[var(--status-warn)]' : ''}>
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
                (rsiLatest ?? tech.rsi) !== null ? (
                  <span
                    className={
                      (rsiLatest ?? tech.rsi)! >= 70
                        ? 'text-[var(--status-warn)]'
                        : (rsiLatest ?? tech.rsi)! <= 30
                          ? 'text-[var(--accent)]'
                          : ''
                    }
                  >
                    {(rsiLatest ?? tech.rsi)!.toFixed(1)}
                  </span>
                ) : (
                  '—'
                ),
            },
            {
              label: '거래량 (20봉 평균 대비)',
              val: volumeLatestMultiple !== null ? `${volumeLatestMultiple.toFixed(2)}배` : '—',
            },
            ...(adxResult
              ? [
                  {
                    label: 'ADX (14) 추세 강도',
                    val: (
                      <span>
                        {adxResult.adx.toFixed(1)}{' '}
                        <span className="text-[11px] font-normal text-[var(--text-secondary)]">
                          ({adxResult.strengthLabel} · {adxResult.directionLabel})
                        </span>
                      </span>
                    ),
                  },
                ]
              : []),
            ...(squeezeResult
              ? [
                  {
                    label: '변동성 스퀴즈 (BB/KC)',
                    val: (
                      <StatusBadge
                        tone={
                          squeezeResult.isSqueezing
                            ? 'warn'
                            : squeezeResult.recentlyReleased
                              ? 'accent'
                              : 'muted'
                        }
                      >
                        {squeezeResult.label}
                      </StatusBadge>
                    ),
                  },
                ]
              : []),
            ...(obvResult
              ? [
                  {
                    label: 'OBV 수급 (20봉)',
                    val: (
                      <StatusBadge
                        tone={
                          obvResult.trend === 'inflow'
                            ? 'good'
                            : obvResult.trend === 'outflow'
                              ? 'bad'
                              : 'muted'
                        }
                      >
                        {obvResult.label}
                      </StatusBadge>
                    ),
                  },
                ]
              : []),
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
            {
              label: '52주 고가 / 저가',
              val:
                tech.range52?.high != null
                  ? `${fmtVal(tech.range52.high)} / ${tech.range52.low != null ? fmtVal(tech.range52.low) : '—'}`
                  : '—',
            },
            {
              label: '52주 고점 대비',
              val: <SignedPctText value={tech.range52?.pctFromHigh} decimals={1} />,
            },
          ].map((item) => (
            <div key={item.label} className="flex items-center justify-between gap-2 py-2 first:pt-0 last:pb-0">
              <span className="text-[var(--text-secondary)]">{item.label}</span>
              <span className="tabular font-semibold text-[var(--text-primary)]">{item.val}</span>
            </div>
          ))}
        </div>
      ) : structureDiagnosis.length === 0 ? (
        <p className="m-0 text-[12px] text-[var(--text-muted)]">
          기술적 위치를 계산할 가격 이력이 부족합니다.
        </p>
      ) : null}
    </aside>
  );
}
