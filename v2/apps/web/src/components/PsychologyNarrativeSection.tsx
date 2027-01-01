import { ExternalLink, Flame, ShieldAlert, TrendingUp } from 'lucide-react';
import type { PsychologyPulse, ScreenReading } from '@aio/contracts';
import { categoryLabelKo, formatShortDate } from '@/lib/format';
import { SectionReadingCard } from './SectionReadingCard';
import { StatusBadge } from './StatusBadge';

interface PsychologyNarrativeSectionProps {
  readonly pulse: PsychologyPulse | undefined;
  readonly reading: ScreenReading | undefined;
  readonly onAskAi?: (prompt: string) => void;
}

function fgRatingKo(rating: string): string {
  const r = rating.toLowerCase();
  if (r.includes('extreme fear')) return '극단적 공포';
  if (r.includes('fear')) return '공포';
  if (r.includes('extreme greed')) return '극단적 탐욕';
  if (r.includes('greed')) return '탐욕';
  return '중립';
}

function FearGreedTrendSvg({ points }: { readonly points: readonly { date: string; score: number }[] }) {
  if (points.length < 2) return null;
  const W = 320;
  const H = 86;
  const PAD = { t: 8, r: 8, b: 18, l: 26 };
  const pw = W - PAD.l - PAD.r;
  const ph = H - PAD.t - PAD.b;
  const xOf = (i: number) => PAD.l + (i / (points.length - 1)) * pw;
  const yOf = (v: number) => PAD.t + ((100 - Math.max(0, Math.min(100, v))) / 100) * ph;
  const d = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'}${xOf(i).toFixed(1)},${yOf(p.score).toFixed(1)}`)
    .join(' ');
  const last = points.at(-1)!;
  const stroke = last.score <= 35 ? 'var(--status-bad)' : last.score >= 65 ? 'var(--status-good)' : 'var(--status-warn)';

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="mt-2 h-[86px] w-full">
      {[25, 50, 75].map((lvl) => (
        <g key={lvl}>
          <line
            x1={PAD.l}
            x2={W - PAD.r}
            y1={yOf(lvl)}
            y2={yOf(lvl)}
            stroke={lvl === 50 ? 'var(--border-strong)' : 'var(--chart-grid)'}
            strokeDasharray={lvl === 50 ? '3 3' : undefined}
          />
          <text x={PAD.l - 4} y={yOf(lvl) + 3} textAnchor="end" className="fill-[var(--text-muted)] text-[9px] tabular">
            {lvl}
          </text>
        </g>
      ))}
      <path d={d} fill="none" stroke={stroke} strokeWidth={2} />
      <circle cx={xOf(points.length - 1)} cy={yOf(last.score)} r={3.5} fill={stroke} />
      <text x={PAD.l} y={H - 4} className="fill-[var(--text-muted)] text-[9px] tabular">
        {formatShortDate(points[0]?.date)}
      </text>
      <text x={W - PAD.r} y={H - 4} textAnchor="end" className="fill-[var(--text-muted)] text-[9px] tabular">
        {formatShortDate(last.date)}
      </text>
    </svg>
  );
}

export function PsychologyNarrativeSection({
  pulse,
  reading,
  onAskAi,
}: PsychologyNarrativeSectionProps) {
  if (!pulse) {
    return (
      <section className="aio-card p-6 text-center text-[13px] text-[var(--text-secondary)]">
        심리·내러티브 데이터를 불러오는 중입니다.
      </section>
    );
  }

  const fg = pulse.fearGreed;
  const aaii = pulse.aaii;
  const vol = pulse.volStructure;
  const nar = pulse.narrativeBalance;

  return (
    <div className="flex flex-col gap-4">
      {reading?.status === 'verified' ? (
        <SectionReadingCard
          title="시장 심리 · 포지셔닝 판독"
          paragraphs={reading.text.split(/\n+/).filter(Boolean)}
          onAskAi={
            onAskAi
              ? () => onAskAi('현재 공포·탐욕, AAII, VIX 기간구조, 뉴스 내러티브 균형이 역발상 관점과 추세 관점에서 각각 어떻게 읽히는지 분석해 줘')
              : undefined
          }
        />
      ) : null}

      {/* 3-Column Quantitative Sentiment Strip */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* Fear & Greed + 6M Trend */}
        <article className="aio-card flex flex-col justify-between p-4 sm:p-5">
          <div>
            <div className="flex items-center justify-between gap-2">
              <h3 className="m-0 text-[15px] font-bold text-[var(--text-primary)]">CNN 공포·탐욕 지수</h3>
              {fg ? (
                <StatusBadge
                  tone={
                    fg.score < 25
                      ? 'bad'
                      : fg.score < 45
                        ? 'warn'
                        : fg.score <= 55
                          ? 'muted'
                          : fg.score <= 75
                            ? 'good'
                            : 'warn'
                  }
                >
                  {fgRatingKo(fg.rating)}
                </StatusBadge>
              ) : null}
            </div>
            {fg ? (
              <>
                <div className="mt-2 flex items-baseline gap-3">
                  <span className="kpi-num text-[34px] font-bold leading-none text-[var(--text-primary)]">
                    {fg.score.toFixed(0)}
                  </span>
                  <div className="flex flex-wrap gap-2 text-[11.5px] text-[var(--text-secondary)] tabular">
                    {fg.previousScore !== null ? <span>전일 {fg.previousScore.toFixed(0)}</span> : null}
                    {fg.previousWeek !== null ? <span>1주 전 {fg.previousWeek.toFixed(0)}</span> : null}
                    <span className="text-[var(--text-muted)]">{fg.asOf}</span>
                  </div>
                </div>
                <div className="mt-2.5 h-2.5 w-full overflow-hidden rounded-full bg-gradient-to-r from-[#dc2626] via-[#f59e0b] to-[#16a34a] relative">
                  <span
                    className="absolute bottom-0 top-0 w-1.5 -translate-x-1/2 rounded-full border border-white bg-[var(--text-primary)] shadow"
                    style={{ left: `${Math.max(2, Math.min(98, fg.score))}%` }}
                  />
                </div>
                <FearGreedTrendSvg points={fg.history} />
              </>
            ) : (
              <p className="mt-3 text-[12px] text-[var(--text-muted)]">데이터 없음</p>
            )}
          </div>
        </article>

        {/* AAII Investor Survey */}
        <article className="aio-card flex flex-col justify-between p-4 sm:p-5">
          <div>
            <div className="flex items-center justify-between gap-2">
              <h3 className="m-0 text-[15px] font-bold text-[var(--text-primary)]">개인투자자 심리(AAII)</h3>
              {aaii ? <span className="tabular text-[11px] text-[var(--text-muted)]">참고 · {aaii.asOf}</span> : null}
            </div>
            {aaii ? (
              <div className="mt-3 space-y-3">
                <div className="flex items-baseline gap-2">
                  <span className="kpi-num text-[28px] font-bold text-[var(--text-primary)]">
                    {aaii.spread > 0 ? '+' : ''}
                    {aaii.spread.toFixed(1)}%p
                  </span>
                  <span className="text-[12px] text-[var(--text-secondary)]">강세 - 약세 스프레드</span>
                </div>
                <div className="flex h-4 w-full overflow-hidden rounded-full">
                  <div className="bg-[var(--status-good)]" style={{ width: `${aaii.bullish}%` }} title={`강세 ${aaii.bullish}%`} />
                  <div className="bg-[var(--chart-axis)]/40" style={{ width: `${aaii.neutral}%` }} title={`중립 ${aaii.neutral}%`} />
                  <div className="bg-[var(--status-bad)]" style={{ width: `${aaii.bearish}%` }} title={`약세 ${aaii.bearish}%`} />
                </div>
                <div className="grid grid-cols-3 gap-2 text-[12px] tabular">
                  <div className="rounded-[var(--radius-control)] bg-[var(--bg-subtle)] p-2 text-center">
                    <div className="text-[10.5px] text-[var(--text-muted)]">강세</div>
                    <strong className="text-[var(--status-good)]">{aaii.bullish.toFixed(1)}%</strong>
                  </div>
                  <div className="rounded-[var(--radius-control)] bg-[var(--bg-subtle)] p-2 text-center">
                    <div className="text-[10.5px] text-[var(--text-muted)]">중립</div>
                    <strong className="text-[var(--text-primary)]">{aaii.neutral.toFixed(1)}%</strong>
                  </div>
                  <div className="rounded-[var(--radius-control)] bg-[var(--bg-subtle)] p-2 text-center">
                    <div className="text-[10.5px] text-[var(--text-muted)]">약세</div>
                    <strong className="text-[var(--status-bad)]">{aaii.bearish.toFixed(1)}%</strong>
                  </div>
                </div>
                <p className="m-0 text-[11.5px] leading-relaxed text-[var(--text-secondary)]">
                  {aaii.spread <= -10
                    ? '개인 약세 쏠림이 뚜렷해 악재 선반영·역발상 반등 여건을 함께 점검합니다.'
                    : aaii.spread >= 15
                      ? '개인 낙관이 높아 추격 매수보다 실적·거래량 확인이 중요합니다.'
                      : '강세·약세 응답이 극단적 쏠림 없이 균형권에 있습니다.'}
                </p>
              </div>
            ) : (
              <p className="mt-3 text-[12px] text-[var(--text-muted)]">주간 AAII 설문 데이터 없음</p>
            )}
          </div>
        </article>

        {/* VIX Term Structure & Bond Volatility */}
        <article className="aio-card flex flex-col justify-between p-4 sm:p-5">
          <div>
            <div className="flex items-center justify-between gap-2">
              <h3 className="m-0 text-[15px] font-bold text-[var(--text-primary)]">변동성 기간구조 · 채권 공포</h3>
              <StatusBadge
                tone={
                  vol.termState === 'backwardation'
                    ? 'bad'
                    : vol.termState === 'flat'
                      ? 'warn'
                      : vol.termState === 'contango'
                        ? 'good'
                        : 'muted'
                }
              >
                {vol.termState === 'backwardation' ? '역전' : vol.termState === 'flat' ? '평탄' : vol.termState === 'contango' ? '정상' : '미확인'}
              </StatusBadge>
            </div>
            <p className="mt-1 mb-3 text-[11.5px] text-[var(--text-secondary)]">{vol.termLabel}</p>
            <div className="grid grid-cols-3 gap-2 tabular">
              {[
                { label: 'VIX 9일', val: vol.vix9d },
                { label: 'VIX 30일', val: vol.vix },
                { label: 'VIX 3개월', val: vol.vix3m },
              ].map((item) => (
                <div key={item.label} className="rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-2.5 text-center">
                  <div className="text-[10.5px] text-[var(--text-muted)]">{item.label}</div>
                  <div className="kpi-num mt-0.5 text-[18px] font-bold text-[var(--text-primary)]">
                    {item.val !== null ? item.val.toFixed(1) : '—'}
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-2.5 grid grid-cols-3 gap-2 text-[12px] tabular">
              <div className="flex flex-col items-center justify-center rounded-[var(--radius-control)] bg-[var(--bg-subtle)] px-2 py-2">
                <span className="text-[10.5px] text-[var(--text-muted)]">VVIX</span>
                <strong className="mt-0.5 text-[var(--text-primary)]">{vol.vvix !== null ? vol.vvix.toFixed(1) : '—'}</strong>
              </div>
              <div className="flex flex-col items-center justify-center rounded-[var(--radius-control)] bg-[var(--bg-subtle)] px-2 py-2">
                <span className="text-[10.5px] text-[var(--text-muted)]">MOVE(채권)</span>
                <strong className="mt-0.5 text-[var(--text-primary)]">{vol.move !== null ? vol.move.toFixed(1) : '—'}</strong>
              </div>
              <div
                className="flex flex-col items-center justify-center rounded-[var(--radius-control)] bg-[var(--bg-subtle)] px-2 py-2"
                title="Cboe SKEW: 140 이상은 하방 꼬리위험 헤지 수요 확대 구간"
              >
                <span className="text-[10.5px] text-[var(--text-muted)]">SKEW</span>
                <strong
                  className={`mt-0.5 ${
                    vol.skew != null && vol.skew >= 145 ? 'text-[var(--status-warn)]' : 'text-[var(--text-primary)]'
                  }`}
                >
                  {vol.skew != null ? vol.skew.toFixed(1) : '—'}
                </strong>
              </div>
            </div>
            {vol.skew != null ? (
              <p className="mt-2 mb-0 text-[11px] text-[var(--text-muted)]">
                {vol.skew >= 145
                  ? `SKEW ${vol.skew.toFixed(1)} — VIX 안정과 별개로 기관의 하방 꼬리위험(풋) 헤지 수요가 높은 구간입니다.`
                  : `SKEW ${vol.skew.toFixed(1)} — 옵션 시장의 꼬리위험 경계 수준은 보통입니다.`}
              </p>
            ) : null}
          </div>
        </article>
      </div>

      {/* Headline Narrative Tug-of-War (Fear vs Optimism) */}
      <section className="aio-card p-4 sm:p-5" aria-label="뉴스 내러티브 균형">
        <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="m-0 text-[16px] font-bold text-[var(--text-primary)]">
                공포 ↔ 긍정 내러티브 힘겨루기
              </h3>
              <StatusBadge tone={nar.balanceScore >= 20 ? 'good' : nar.balanceScore <= -20 ? 'bad' : 'warn'}>
                {nar.stanceLabel} · 긍정 {nar.positivePct}% vs 경계 {nar.negativePct}%
              </StatusBadge>
            </div>
            <p className="mt-0.5 mb-0 text-[12px] text-[var(--text-muted)]">
              실제 수집 헤드라인 {nar.corpusCount}건(중복 제거)을 한·영 긍정/경계 어휘 사전으로 투명하게 집계한 참고 지표입니다.
            </p>
          </div>
          <div className="flex items-center gap-3 text-[12px] tabular">
            <span className="font-semibold text-[var(--status-good)]">긍정·회복 {nar.positiveCount}건 ({nar.positivePct}%)</span>
            <span className="text-[var(--text-muted)]">중립 {nar.neutralCount}건</span>
            <span className="font-semibold text-[var(--status-bad)]">공포·경계 {nar.negativeCount}건 ({nar.negativePct}%)</span>
          </div>
        </div>

        {/* Dual-Pole Bar */}
        <div className="mb-4 flex h-4 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
          <div className="bg-[var(--status-good)]/85 transition-all" style={{ width: `${nar.positivePct}%` }} />
          <div className="bg-[var(--chart-axis)]/25 transition-all" style={{ width: `${nar.neutralPct}%` }} />
          <div className="bg-[var(--status-bad)]/85 transition-all" style={{ width: `${nar.negativePct}%` }} />
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <div className="rounded-[var(--radius-control)] border border-[var(--status-good-border)] bg-[var(--status-good-bg)]/30 p-3">
            <div className="mb-2 flex items-center gap-1.5 text-[12.5px] font-bold text-[var(--status-good)]">
              <TrendingUp className="h-4 w-4" />
              대표 긍정 · 회복 내러티브
            </div>
            <ul className="m-0 flex list-none flex-col gap-2 p-0">
              {nar.positiveSamples.map((s, i) => (
                <li key={i} className="text-[12.5px] leading-snug text-[var(--text-primary)]">
                  <div className="flex items-start justify-between gap-2">
                    <span>{s.headline}</span>
                    {s.url ? (
                      <a aria-label="근거 기사 원문 열기 (새 창)" href={s.url} target="_blank" rel="noreferrer" className="shrink-0 text-[var(--accent)]">
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    ) : null}
                  </div>
                  <div className="mt-0.5 text-[10.5px] text-[var(--text-muted)]">
                    {categoryLabelKo(s.category)} · {s.source} · {s.date ?? '날짜 미확정'}
                  </div>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-[var(--radius-control)] border border-[var(--status-bad-border)] bg-[var(--status-bad-bg)]/30 p-3">
            <div className="mb-2 flex items-center gap-1.5 text-[12.5px] font-bold text-[var(--status-bad)]">
              <ShieldAlert className="h-4 w-4" />
              대표 공포 · 경계 내러티브
            </div>
            <ul className="m-0 flex list-none flex-col gap-2 p-0">
              {nar.negativeSamples.map((s, i) => (
                <li key={i} className="text-[12.5px] leading-snug text-[var(--text-primary)]">
                  <div className="flex items-start justify-between gap-2">
                    <span>{s.headline}</span>
                    {s.url ? (
                      <a aria-label="근거 기사 원문 열기 (새 창)" href={s.url} target="_blank" rel="noreferrer" className="shrink-0 text-[var(--accent)]">
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    ) : null}
                  </div>
                  <div className="mt-0.5 text-[10.5px] text-[var(--text-muted)]">
                    {categoryLabelKo(s.category)} · {s.source} · {s.date ?? '날짜 미확정'}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* Top 5 Investor Focus Themes */}
      {pulse.investorFocus.length > 0 ? (
        <section className="aio-card p-4 sm:p-5" aria-label="투자자 핵심 관심사">
          <div className="mb-3 flex items-center gap-2">
            <Flame className="h-4 w-4 text-[var(--accent)]" />
            <h3 className="m-0 text-[16px] font-bold text-[var(--text-primary)]">
              지금 투자자들이 가장 많이 보는 핵심 쟁점
            </h3>
          </div>
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {pulse.investorFocus.map((f, idx) => {
              const isOrphanLast =
                pulse.investorFocus.length % 2 === 1 && idx === pulse.investorFocus.length - 1;
              return (
              <article
                key={f.id}
                className={`flex flex-col gap-2 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/50 p-3.5 ${
                  isOrphanLast ? 'lg:col-span-2' : ''
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[11.5px] font-bold text-[var(--accent)]">0{idx + 1}</span>
                    <h4 className="m-0 text-[13.5px] font-bold text-[var(--text-primary)]">{f.topic}</h4>
                  </div>
                  <StatusBadge tone={f.tone === 'positive' ? 'good' : f.tone === 'caution' ? 'bad' : 'warn'}>
                    {f.mentionCount}건 ({f.sharePct}%)
                  </StatusBadge>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-surface)]">
                  <div className="h-full rounded-full bg-[var(--accent)]" style={{ width: `${Math.min(100, f.sharePct)}%` }} />
                </div>
                <div className="grid grid-cols-1 gap-2 text-[11.5px] sm:grid-cols-2">
                  <div className="rounded bg-[var(--bg-surface)] p-2">
                    <div className="mb-0.5 font-semibold text-[var(--status-good)]">강세 조건</div>
                    <div className="leading-snug text-[var(--text-secondary)]">{f.bullCase}</div>
                  </div>
                  <div className="rounded bg-[var(--bg-surface)] p-2">
                    <div className="mb-0.5 font-semibold text-[var(--status-bad)]">경계 조건</div>
                    <div className="leading-snug text-[var(--text-secondary)]">{f.bearCase}</div>
                  </div>
                </div>
                <div className="text-[11px] text-[var(--text-muted)]">
                  <strong className="text-[var(--text-secondary)]">다음 확인: </strong>
                  {f.nextTrigger}
                </div>
              </article>
              );
            })}
          </div>
        </section>
      ) : null}
    </div>
  );
}
