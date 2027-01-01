import { formatNumber, fxRangeLabel } from '@/lib/format';
import { ExternalLink, Globe2 } from 'lucide-react';
import type { GlobalFxBoard as GlobalFxBoardData } from '@aio/contracts';
import { SparklineSvg } from './charts/SparklineSvg';
import { StatusBadge } from './StatusBadge';

interface GlobalFxBoardProps {
  readonly data: GlobalFxBoardData | undefined;
}

const BANK_TONE = {
  BOJ: 'bad',
  Fed: 'accent',
  ECB: 'warn',
  BOK: 'muted',
  Global: 'warn',
} as const;

export function GlobalFxBoard({ data }: GlobalFxBoardProps) {
  if (!data) return null;

  return (
    <section className="aio-card p-4 sm:p-5" aria-label="글로벌 환율 및 주요국 금리차">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Globe2 className="h-4 w-4 text-[var(--accent)]" />
            <h3 className="m-0 text-[16px] font-bold text-[var(--text-primary)]">
              주요 환율과 장기금리 차이
            </h3>
          </div>
          {!data.currencies.length && <p className="mt-1 mb-0 text-[12px] text-[var(--text-secondary)]">환율 관측 자료가 없습니다.</p>}
        </div>
        {data.spreadMonth && (data.usJpSpreadBp !== null || data.usKrSpreadBp !== null) ? (
          <div className="flex flex-wrap gap-1.5 text-[11px] tabular">
            <span>{data.spreadMonth.slice(0,7)} 월평균 기준</span>
            {data.usJpSpreadBp !== null ? (
              <StatusBadge tone="muted">
                미·일 금리차 {data.usJpSpreadBp > 0 ? '+' : ''}{data.usJpSpreadBp}bp
              </StatusBadge>
            ) : null}
            {data.usKrSpreadBp !== null ? (
              <StatusBadge tone="muted">
                미·한 금리차 {data.usKrSpreadBp > 0 ? '+' : ''}{data.usKrSpreadBp}bp
              </StatusBadge>
            ) : null}
          </div>
        ) : null}
      </div>

      {/* Currency positions within the available observation window */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
        {data.currencies.map((fx) => (
          <article
            key={fx.id}
            className={`flex flex-col justify-between gap-2 rounded-[var(--radius-control)] border p-3.5 ${
              fx.isNearExtreme === 'high'
                ? 'border-[var(--status-bad-border)] bg-[var(--status-bad-bg)]/25'
                : fx.isNearExtreme === 'low'
                  ? 'border-[var(--status-warn-border)] bg-[var(--status-warn-bg)]/25'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-subtle)]/40'
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-1.5">
                  <span className="text-[12.5px] font-bold text-[var(--text-primary)]">{fx.label}</span>
                  {fx.isNearExtreme === 'high' ? (
                    <StatusBadge tone="bad" className="px-1.5 py-0 text-[9.5px]">고점권</StatusBadge>
                  ) : fx.isNearExtreme === 'low' ? (
                    <StatusBadge tone="warn" className="px-1.5 py-0 text-[9.5px]">저점권</StatusBadge>
                  ) : null}
                </div>
                <div className="kpi-num mt-1 text-[20px] font-bold text-[var(--text-primary)]">
                  {formatNumber(fx.value, fx.decimals)}
                </div>
              </div>
              <SparklineSvg
                values={fx.sparkline}
                width={90}
                height={34}
                baseline="first"
                trendValue={fx.chg20dPct}
              />
            </div>

            {/* 1-Year Range Bar */}
            {fx.range1yPct !== null && fx.range1yMin !== null && fx.range1yMax !== null ? (
              <div className="space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-1 text-[10.5px] text-[var(--text-muted)] tabular">
                  <span>저 {formatNumber(fx.range1yMin, fx.decimals)}</span>
                  <span className="font-semibold text-[var(--text-secondary)]">
                    {fxRangeLabel(fx.range1yPct, fx.rangeObservations)}
                  </span>
                  <span>고 {formatNumber(fx.range1yMax, fx.decimals)}</span>
                </div>
                <div className="relative h-2 w-full overflow-hidden rounded-full bg-[var(--bg-surface)]">
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${fx.range1yPct}%`,
                      backgroundColor:
                        fx.isNearExtreme === 'high'
                          ? 'var(--status-bad)'
                          : fx.isNearExtreme === 'low'
                            ? 'var(--status-warn)'
                            : 'var(--accent)',
                    }}
                  />
                </div>
              </div>
            ) : null}

            <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px] tabular text-[var(--text-secondary)]">
              <span>
                5D {fx.chg5dPct !== null ? `${fx.chg5dPct > 0 ? '+' : ''}${fx.chg5dPct.toFixed(2)}%` : '—'}
                {' · '}
                20D {fx.chg20dPct !== null ? `${fx.chg20dPct > 0 ? '+' : ''}${fx.chg20dPct.toFixed(2)}%` : '—'}
                {' · '}
                60D {fx.chg60dPct !== null ? `${fx.chg60dPct > 0 ? '+' : ''}${fx.chg60dPct.toFixed(2)}%` : '—'}
              </span>
              <span className="text-[var(--text-muted)]">{fx.asOf.slice(5)}</span>
            </div>
            <div className="text-[11px] leading-snug text-[var(--text-secondary)]">{fx.note}</div>
          </article>
        ))}
      </div>

      {/* Sovereign Long Rates + Central Bank Headlines */}
      <div className="mt-4 grid grid-cols-1 gap-3 lg:grid-cols-[300px_minmax(0,1fr)]">
        {data.sovereignRates.length > 0 ? (
          <div className="rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/50 p-3">
            <h4 className="m-0 mb-2 text-[12.5px] font-bold text-[var(--text-primary)]">
              주요국 장기국채 금리 비교
            </h4>
            <div className="space-y-2 tabular text-[12px]">
              {data.sovereignRates.map((r) => (
                <div key={r.id} className="flex items-center justify-between rounded bg-[var(--bg-surface)] px-2.5 py-2">
                  <div>
                    <strong className="text-[var(--text-primary)]">{r.country}</strong>
                    <span className="ml-1.5 text-[10.5px] text-[var(--text-muted)]">
                      {r.frequency === 'daily' ? `일간 ${r.asOf.slice(5)}` : `${r.asOf.slice(0, 7)} 월평균`}
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="font-mono text-[13.5px] font-bold text-[var(--text-primary)]">
                      {r.valuePct.toFixed(2)}%
                    </span>
                    {r.delta3mBp !== null ? (
                      <span
                        className={`ml-1.5 text-[10.5px] font-semibold ${
                          r.delta3mBp > 0 ? 'text-[var(--status-bad)]' : 'text-[var(--status-good)]'
                        }`}
                      >
                        3M {r.delta3mBp > 0 ? '+' : ''}
                        {r.delta3mBp}bp
                      </span>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : null}

        {data.centralBankHeadlines.length > 0 ? (
          <div className="rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/50 p-3">
            <h4 className="m-0 mb-2 text-[12.5px] font-bold text-[var(--text-primary)]">
              중앙은행(BOJ · Fed · ECB · 한은) · 환율 핵심 소식
            </h4>
            <ul className="m-0 flex list-none flex-col divide-y divide-[var(--border-subtle)] p-0">
              {data.centralBankHeadlines.slice(0, 5).map((h, i) => (
                <li key={i} className="flex items-start justify-between gap-2 py-1.5 text-[12px]">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <StatusBadge tone={BANK_TONE[h.bank]} className="px-1.5 py-0 text-[9.5px]">
                        {h.bank}
                      </StatusBadge>
                      <span className="text-[var(--text-primary)]">{h.headline}</span>
                    </div>
                    <div className="mt-0.5 text-[10.5px] text-[var(--text-muted)]">
                      {h.source} · {h.date ?? '날짜 미확정'}
                    </div>
                  </div>
                  {h.url ? (
                    <a aria-label="관련 기사 원문 열기 (새 창)" href={h.url} target="_blank" rel="noreferrer" className="shrink-0 pt-0.5 text-[var(--accent)]">
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  ) : null}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </section>
  );
}
