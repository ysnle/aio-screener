import { Link } from 'react-router-dom';
import { ExternalLink } from 'lucide-react';
import type { StockDossier } from '@aio/contracts';
import { PriceLineChart } from '@/components/charts/CandleChart';
import { axisStateToTone, SignedPctText, StatusBadge } from '@/components/StatusBadge';
import { TermTip } from '@/components/TermTip';
import { catalystLabel } from '@/lib/catalyst-time';
import { categoryLabelKo, isStrictTickerToken, valueChainLayerKo } from '@/lib/format';
import type { FundamentalCard, StockTab, StockTechnicals } from './stock-metrics';

interface StockOverviewTabProps {
  readonly dossier: StockDossier;
  readonly decimals: number;
  readonly tech: StockTechnicals | null;
  readonly fundamentalTrio: readonly [FundamentalCard, FundamentalCard, FundamentalCard];
  readonly nameBySymbol: ReadonlyMap<string, string>;
  readonly setTab: (tab: StockTab) => void;
}

export function StockOverviewTab({
  dossier,
  decimals,
  tech,
  fundamentalTrio,
  nameBySymbol,
  setTab,
}: StockOverviewTabProps) {
  const barsCount = dossier.recentBars.length;
  const priceChartTitle = barsCount >= 200 ? '1년 주가 추이' : `최근 ${barsCount}거래일 주가 추이`;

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
    <div className="flex flex-col gap-4">
      {/* 3-Column Executive Verdict Strip */}
      <section className="grid grid-cols-1 gap-3 md:grid-cols-3" aria-label="종목 핵심 요약">
        <div className="aio-card flex items-center justify-between gap-3 p-4">
          <div className="min-w-0">
            <div className="text-[11.5px] font-medium text-[var(--text-muted)]">재무 건전성</div>
            <div className="mt-0.5 truncate text-[17px] font-bold text-[var(--text-primary)]">
              {fundamentalTrio[0].value}
            </div>
          </div>
          <StatusBadge tone={axisStateToTone(fundamentalTrio[0].tone)}>
            {fundamentalTrio[0].badge}
          </StatusBadge>
        </div>

        <div className="aio-card flex items-center justify-between gap-3 p-4">
          <div className="min-w-0">
            <div className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[var(--text-muted)]">
              <span>시장 기대치 · Reverse DCF</span>
              <TermTip term="reverseDcf" />
            </div>
            <div className="tabular mt-0.5 truncate text-[17px] font-bold text-[var(--text-primary)]">
              {fundamentalTrio[2].value}
            </div>
          </div>
          <StatusBadge tone={axisStateToTone(fundamentalTrio[2].tone)}>
            {fundamentalTrio[2].badge}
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
                <h3 className="m-0 text-[15px] font-bold text-[var(--text-primary)]">실적 컨센서스 · 서프라이즈</h3>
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
  );
}
