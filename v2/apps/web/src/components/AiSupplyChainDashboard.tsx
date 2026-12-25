import { Fragment, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown, ChevronRight, Network, Sparkles } from 'lucide-react';
import type { AiSupplyChainDashboard as AiChainData } from '@aio/contracts';
import { formatPrice, formatSignedPct } from '@/lib/format';
import { SignedPctText, StatusBadge } from './StatusBadge';

interface AiSupplyChainDashboardProps {
  readonly data: AiChainData | undefined;
  readonly onAskAi?: (prompt: string) => void;
}

const LAYER_TONE = {
  compression: 'warn',
  damage: 'bad',
  confirmed: 'good',
  expected: 'accent',
  neutral: 'muted',
} as const;

export function AiSupplyChainDashboard({ data, onAskAi }: AiSupplyChainDashboardProps) {
  const [expandedLayerId, setExpandedLayerId] = useState<string | null>(null);
  const [selectedTwGroup, setSelectedTwGroup] = useState<string>('ALL');

  if (!data) {
    return (
      <section className="aio-card p-6 text-center text-[13px] text-[var(--text-secondary)]">
        AI 공급망 진단 데이터를 불러오는 중입니다.
      </section>
    );
  }

  const tw = data.taiwanRevenue;
  const bt = data.bigtechCapex;
  const activeTwCodes =
    selectedTwGroup === 'ALL'
      ? null
      : new Set(tw?.groups.find((g) => g.id === selectedTwGroup)?.codes ?? []);
  const visibleTwCompanies = (tw?.companies ?? []).filter((c) => !activeTwCodes || activeTwCodes.has(c.code));

  const maxAbs20d = Math.max(
    1,
    ...data.layers.map((l) => (l.ret20d !== null ? Math.abs(l.ret20d) : 0)),
  );

  const hasForwardPe = data.layers.some((l) => l.forwardPeMedian !== null);
  const hasBeats = data.layers.some((l) => l.beatMeasured > 0);
  const colSpan = 5 + (hasBeats ? 1 : 0) + 1;

  return (
    <div className="flex flex-col gap-4">
      {/* 1. Integrated Verdict Card */}
      <section className="aio-card p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="max-w-[72ch] space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center rounded-[var(--radius-pill)] bg-[var(--accent-soft)] px-2 py-0.5 text-[10.5px] font-bold tracking-wide text-[var(--accent)]">
                AI SUPPLY CHAIN
              </span>
              <StatusBadge
                tone={
                  data.verdictTone === 'good'
                    ? 'good'
                    : data.verdictTone === 'bad'
                      ? 'bad'
                      : 'warn'
                }
              >
                {data.verdictTitle}
              </StatusBadge>
            </div>
            <h3 className="m-0 text-[18px] font-bold text-[var(--text-primary)]">{data.verdictSummary}</h3>
            {data.fundingNote ? (
              <p className="m-0 text-[12.5px] leading-relaxed text-[var(--text-secondary)]">{data.fundingNote}</p>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onAskAi ? (
              <button
                type="button"
                onClick={() =>
                  onAskAi('AI 공급망 16개 층의 가격·이익전망 괴리, 대만 월간 매출, 빅테크 설비투자/현금흐름 비율을 종합해서 지금 AI 사이클 위치를 설명해 줘')
                }
                className="inline-flex cursor-pointer items-center gap-1 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-1.5 text-[12px] font-semibold text-[var(--accent)] hover:border-[var(--accent)]"
              >
                <Sparkles className="h-3.5 w-3.5" />
                AI 공급망 해설
              </button>
            ) : null}
            <Link
              to="/library?tab=atlas"
              className="inline-flex items-center gap-1 rounded-[var(--radius-control)] border border-[var(--accent)] bg-[var(--accent-soft)] px-3 py-1.5 text-[12px] font-semibold text-[var(--accent)] no-underline hover:opacity-90"
            >
              <Network className="h-3.5 w-3.5" />
              AI 생태계 지도(연결·자본순환) →
            </Link>
          </div>
        </div>
      </section>

      {/* 2. Bellwethers Key Technical Levels Strip */}
      {data.bellwethers.length > 0 ? (
        <section className="aio-card p-4 sm:p-5" aria-label="AI 대장주 핵심 레벨">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="m-0 text-[15px] font-bold text-[var(--text-primary)]">
              AI · 반도체 대장주 분기 레벨 점검
            </h3>
            <span className="text-[11.5px] text-[var(--text-muted)]">
              SOXX·NVDA·MU 등 대표 종목의 50·200일선 이격과 추세 상태
            </span>
          </div>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
            {data.bellwethers.map((b) => (
              <Link
                key={b.symbol}
                to={`/stock/${encodeURIComponent(b.symbol)}`}
                className="flex flex-col justify-between gap-1.5 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/65 p-3 no-underline hover:border-[var(--accent)]"
              >
                <div className="flex items-start justify-between gap-1.5">
                  <div>
                    <span className="font-mono text-[13.5px] font-bold text-[var(--text-primary)]">{b.symbol}</span>
                    <div className="text-[10.5px] text-[var(--text-muted)]">{b.role}</div>
                  </div>
                  <StatusBadge tone={b.statusTone} className="px-1.5 py-0 text-[10px]">
                    {b.statusLabel}
                  </StatusBadge>
                </div>
                <div className="flex items-baseline justify-between gap-2 tabular">
                  <span className="text-[14px] font-bold text-[var(--text-primary)]">
                    {formatPrice(b.price, 'US')}
                  </span>
                  <SignedPctText value={b.ret1d} decimals={1} className="text-[12px] font-semibold" />
                </div>
                <div className="flex items-center justify-between text-[10.5px] text-[var(--text-secondary)] tabular">
                  <span>5D {b.ret5d !== null ? formatSignedPct(b.ret5d, 1) : '—'}</span>
                  <span>1개월 {b.ret20d !== null ? formatSignedPct(b.ret20d, 1) : '—'}</span>
                  <span>고점 {b.pctFrom52wHigh !== null ? `${b.pctFrom52wHigh.toFixed(0)}%` : '—'}</span>
                </div>
                {b.supportNote ? (
                  <div className="text-[10.5px] leading-snug text-[var(--text-muted)]">{b.supportNote}</div>
                ) : null}
              </Link>
            ))}
          </div>
        </section>
      ) : null}

      {/* 3. Real Orders (Taiwan Monthly Rev) + Funding Capacity (BigTech CapEx vs OCF) */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        {/* Taiwan Monthly Revenue */}
        {tw ? (
          <section className="aio-card flex flex-col gap-3 p-4 sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h3 className="m-0 text-[15px] font-bold text-[var(--text-primary)]">
                  실물 주문 확인 · 대만 AI 공급망 월간 매출
                </h3>
                <p className="mt-0.5 mb-0 text-[11.5px] text-[var(--text-muted)]">
                  {tw.latestMonth} 기준 · {tw.tableDate ? `공시 ${tw.tableDate}` : '공식 월간 매출'}
                </p>
              </div>
              <div className="flex flex-wrap gap-1">
                <button
                  type="button"
                  onClick={() => setSelectedTwGroup('ALL')}
                  className={`cursor-pointer rounded-[var(--radius-pill)] border px-2 py-0.5 text-[10.5px] font-semibold ${
                    selectedTwGroup === 'ALL'
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'border-[var(--border-subtle)] bg-transparent text-[var(--text-muted)]'
                  }`}
                >
                  전체
                </button>
                {tw.groups.map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => setSelectedTwGroup(g.id)}
                    className={`cursor-pointer rounded-[var(--radius-pill)] border px-2 py-0.5 text-[10.5px] font-semibold ${
                      selectedTwGroup === g.id
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                        : 'border-[var(--border-subtle)] bg-transparent text-[var(--text-muted)]'
                    }`}
                  >
                    {g.name}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
              {tw.groups.map((g) => (
                <div
                  key={g.id}
                  className="rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-2 text-center"
                >
                  <div className="truncate text-[10.5px] text-[var(--text-muted)]">{g.name}</div>
                  <div className="mt-0.5 text-[13.5px] font-bold tabular text-[var(--text-primary)]">
                    <SignedPctText value={g.avgYoyPct} decimals={1} />
                  </div>
                  <div className="text-[10px] text-[var(--text-muted)] tabular">
                    MoM {g.avgMomPct !== null ? formatSignedPct(g.avgMomPct, 1) : '—'}
                  </div>
                </div>
              ))}
            </div>

            <div className="max-h-[260px] overflow-y-auto rounded-[var(--radius-control)] border border-[var(--border-subtle)]">
              <table className="w-full border-collapse text-[12px] tabular">
                <thead className="sticky top-0 bg-[var(--bg-subtle)] text-[11px] text-[var(--text-secondary)]">
                  <tr>
                    <th className="px-2.5 py-1.5 text-left font-semibold">기업</th>
                    <th className="px-2 py-1.5 text-right font-semibold">전년 대비(YoY)</th>
                    <th className="px-2 py-1.5 text-right font-semibold">전월 대비(MoM)</th>
                    <th className="px-2.5 py-1.5 text-right font-semibold">누계 YoY</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {visibleTwCompanies.map((c) => (
                    <tr key={c.code} className="hover:bg-[var(--bg-subtle)]/60">
                      <td className="px-2.5 py-1.5">
                        <span className="font-mono text-[11px] text-[var(--text-muted)]">{c.code}</span>{' '}
                        <strong className="text-[var(--text-primary)]">{c.name}</strong>
                      </td>
                      <td className="px-2 py-1.5 text-right font-semibold">
                        <SignedPctText value={c.yoyPct} decimals={1} />
                      </td>
                      <td className="px-2 py-1.5 text-right">
                        <SignedPctText value={c.momPct} decimals={1} />
                      </td>
                      <td className="px-2.5 py-1.5 text-right">
                        <SignedPctText value={c.ytdYoyPct} decimals={1} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        ) : null}

        {/* BigTech Hyperscaler CapEx vs OCF / FCF */}
        {bt ? (
          <section className="aio-card flex flex-col gap-3 p-4 sm:p-5">
            <div>
              <h3 className="m-0 text-[15px] font-bold text-[var(--text-primary)]">
                자금 체력 확인 · 빅테크 5사 CapEx vs 현금흐름
              </h3>
              <p className="mt-0.5 mb-0 text-[11.5px] leading-snug text-[var(--text-secondary)]">
                {bt.summary}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 tabular">
              <div className="rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-2.5">
                <div className="text-[10.5px] text-[var(--text-muted)]">합산 CapEx (TTM)</div>
                <div className="kpi-num mt-0.5 text-[16px] font-bold text-[var(--text-primary)]">
                  ${bt.capexUsdBn?.toFixed(1) ?? '—'}B
                </div>
                {bt.capexYoyPct !== null ? (
                  <div className="text-[10.5px] text-[var(--status-warn)]">
                    YoY {bt.capexYoyPct > 0 ? '+' : ''}{bt.capexYoyPct.toFixed(1)}%
                  </div>
                ) : null}
              </div>
              <div className="rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-2.5">
                <div className="text-[10.5px] text-[var(--text-muted)]">영업현금흐름(OCF)</div>
                <div className="kpi-num mt-0.5 text-[16px] font-bold text-[var(--text-primary)]">
                  ${bt.ocfUsdBn?.toFixed(1) ?? '—'}B
                </div>
              </div>
              <div className="rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-2.5">
                <div className="text-[10.5px] text-[var(--text-muted)]">CapEx / OCF</div>
                <div
                  className="kpi-num mt-0.5 text-[16px] font-bold"
                  style={{
                    color:
                      bt.capexToOcfPct !== null && bt.capexToOcfPct >= 100
                        ? 'var(--status-bad)'
                        : bt.capexToOcfPct !== null && bt.capexToOcfPct >= 75
                          ? 'var(--status-warn)'
                          : 'var(--status-good)',
                  }}
                >
                  {bt.capexToOcfPct?.toFixed(1) ?? '—'}%
                </div>
                {bt.yearAgoCapexToOcfPct !== null ? (
                  <div className="text-[10.5px] text-[var(--text-muted)]">1년 전 {bt.yearAgoCapexToOcfPct.toFixed(1)}%</div>
                ) : null}
              </div>
              <div className="rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-2.5">
                <div className="text-[10.5px] text-[var(--text-muted)]">잉여현금흐름(FCF)</div>
                <div className="kpi-num mt-0.5 text-[16px] font-bold text-[var(--text-primary)]">
                  ${bt.fcfUsdBn?.toFixed(1) ?? '—'}B
                </div>
              </div>
            </div>

            <div className="space-y-2">
              {(() => {
                const maxScale = Math.max(130, ...bt.issuers.map((x) => Math.ceil((x.capexToOcfPct ?? 0) / 10) * 10));
                return bt.issuers.map((it) => {
                  const ratio = it.capexToOcfPct ?? 0;
                  const clamped = Math.max(0, Math.min(maxScale, ratio));
                  const barTone = ratio >= 100 ? 'var(--status-bad)' : ratio >= 75 ? 'var(--status-warn)' : 'var(--status-good)';
                  return (
                    <Link
                      key={it.symbol}
                      to={`/stock/${encodeURIComponent(it.symbol)}`}
                      className="block rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 no-underline hover:border-[var(--accent)]"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] tabular">
                        <div>
                          <strong className="font-mono text-[var(--text-primary)]">{it.symbol}</strong>{' '}
                          <span className="text-[var(--text-secondary)]">{it.name}</span>
                          {it.endDate ? <span className="ml-1.5 text-[10.5px] text-[var(--text-muted)]">{it.endDate}</span> : null}
                        </div>
                        <div className="flex items-center gap-3 text-[11.5px]">
                          <span className="text-[var(--text-secondary)]">CapEx ${it.capexUsdBn?.toFixed(1) ?? '—'}B</span>
                          <span className="text-[var(--text-muted)]">FCF ${it.fcfUsdBn?.toFixed(1) ?? '—'}B</span>
                          <strong style={{ color: barTone }}>{it.capexToOcfPct?.toFixed(1) ?? '—'}%</strong>
                        </div>
                      </div>
                      <div className="relative mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                        <span
                          className="absolute bottom-0 top-0 w-[1.5px] bg-[var(--border-strong)]"
                          style={{ left: `${(100 / maxScale) * 100}%` }}
                          title="100% 기준선"
                        />
                        <div
                          className="h-full rounded-full"
                          style={{ width: `${(clamped / maxScale) * 100}%`, backgroundColor: barTone }}
                        />
                      </div>
                    </Link>
                  );
                });
              })()}
            </div>
          </section>
        ) : null}
      </div>

      {/* 4. 16-Layer Supply Chain Comparison Table (Click to Expand Members) */}
      <section className="aio-card p-4 sm:p-5">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h3 className="m-0 text-[16px] font-bold text-[var(--text-primary)]">
              AI 공급망 16개 층 · 가격 vs 이익전망 vs 밸류에이션
            </h3>
            <p className="mt-0.5 mb-0 text-[12px] text-[var(--text-muted)]">
              행을 클릭하면 해당 층의 구성 종목(미국·한국) 수익률과 이평선 이격이 펼쳐집니다.
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] border-collapse text-[12.5px] tabular">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] text-left text-[11.5px] text-[var(--text-secondary)]">
                <th className="py-2 pr-2 font-semibold">층</th>
                <th className="px-2 py-2 font-semibold">1개월 추이</th>
                <th className="px-2 py-2 text-right font-semibold">1일</th>
                <th className="px-2 py-2 text-right font-semibold">4주 이익전망(↑/↓)</th>
                {hasBeats ? <th className="px-2 py-2 text-right font-semibold">직전 실적 상회</th> : null}
                <th className="px-2 py-2 text-right font-semibold">{hasForwardPe ? 'PER (후행→선행)' : '후행 PER'}</th>
                <th className="pl-2 py-2 text-right font-semibold">판독</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {data.layers.map((layer) => {
                const isOpen = expandedLayerId === layer.id;
                const pct = layer.ret20d ?? 0;
                const wPct = Math.min(50, (Math.abs(pct) / maxAbs20d) * 50);
                return (
                  <Fragment key={layer.id}>
                    <tr
                      onClick={() => setExpandedLayerId((prev) => (prev === layer.id ? null : layer.id))}
                      className="cursor-pointer hover:bg-[var(--bg-subtle)]"
                    >
                      <td className="py-2.5 pr-2">
                        <button
                          type="button"
                          aria-expanded={isOpen}
                          onClick={(e) => {
                            e.stopPropagation();
                            setExpandedLayerId((prev) => (prev === layer.id ? null : layer.id));
                          }}
                          className="flex w-full cursor-pointer items-center gap-1.5 border-0 bg-transparent p-0 text-left"
                        >
                          {isOpen ? (
                            <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
                          ) : (
                            <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                          )}
                          <span className="font-mono text-[10.5px] text-[var(--text-muted)]">
                            {String(layer.order).padStart(2, '0')}
                          </span>
                          <div>
                            <button type="button" aria-expanded={isOpen} className="border-0 bg-transparent p-0 text-left font-semibold text-[var(--text-primary)]">{layer.name}</button>
                            <div className="text-[10.5px] text-[var(--text-muted)]">{layer.description}</div>
                          </div>
                        </button>
                      </td>
                      <td className="px-2 py-2.5">
                        <div className="flex items-center gap-2">
                          <div className="relative h-2.5 w-[100px] overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                            <span className="absolute bottom-0 left-1/2 top-0 w-px bg-[var(--border-strong)]" />
                            {layer.ret20d !== null ? (
                              <div
                                className={`absolute bottom-0 top-0 ${pct >= 0 ? 'bg-dir-up' : 'bg-dir-down'}`}
                                style={{
                                  left: pct >= 0 ? '50%' : `${50 - wPct}%`,
                                  width: `${wPct}%`,
                                }}
                              />
                            ) : null}
                          </div>
                          <SignedPctText value={layer.ret20d} decimals={1} className="w-[46px] text-right text-[12px] font-semibold" />
                        </div>
                      </td>
                      <td className="px-2 py-2.5 text-right">
                        <SignedPctText value={layer.ret1d} decimals={1} />
                      </td>
                      <td className="px-2 py-2.5 text-right text-[var(--text-secondary)]">
                        {layer.revisionsMeasured > 0
                          ? `↑${layer.revisionsUp} · ↓${layer.revisionsDown} / ${layer.revisionsMeasured}`
                          : '—'}
                      </td>
                      {hasBeats ? (
                        <td className="px-2 py-2.5 text-right text-[var(--text-secondary)]">
                          {layer.beatMeasured > 0 ? (
                            <span
                              className={
                                layer.beatCount / layer.beatMeasured >= 0.7
                                  ? 'font-semibold text-[var(--status-good)]'
                                  : 'text-[var(--text-secondary)]'
                              }
                            >
                              {layer.beatCount}/{layer.beatMeasured} 상회
                            </span>
                          ) : (
                            '—'
                          )}
                        </td>
                      ) : null}
                      <td className="px-2 py-2.5 text-right text-[var(--text-secondary)]">
                        {hasForwardPe
                          ? layer.trailingPeMedian !== null || layer.forwardPeMedian !== null
                            ? `${layer.trailingPeMedian !== null ? `${layer.trailingPeMedian.toFixed(1)}x` : '—'} → ${layer.forwardPeMedian !== null ? `${layer.forwardPeMedian.toFixed(1)}x` : '—'}`
                            : '—'
                          : layer.trailingPeMedian !== null
                            ? `${layer.trailingPeMedian.toFixed(1)}x`
                            : '—'}
                      </td>
                      <td className="pl-2 py-2.5 text-right">
                        <StatusBadge tone={LAYER_TONE[layer.statusTag]} className="px-2 py-0 text-[10.5px]">
                          {layer.statusLabel}
                        </StatusBadge>
                      </td>
                    </tr>
                    {isOpen ? (
                      <tr key={`${layer.id}-exp`} className="bg-[var(--bg-subtle)]/40">
                        <td colSpan={colSpan} className="px-4 py-3">
                          <div className="flex flex-wrap gap-2">
                            {layer.members.map((m) => (
                              <Link
                                key={m.symbol}
                                to={`/stock/${encodeURIComponent(m.symbol)}`}
                                className="inline-flex items-center gap-2 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-[11.5px] no-underline hover:border-[var(--accent)]"
                              >
                                <span className="font-mono font-bold text-[var(--text-primary)]">{m.symbol}</span>
                                <span className="text-[var(--text-secondary)]">{m.name}</span>
                                {m.market === 'KR' ? (
                                  <span className="rounded bg-[var(--accent-soft)] px-1 text-[9.5px] font-semibold text-[var(--accent)]">
                                    한국
                                  </span>
                                ) : null}
                                <SignedPctText value={m.ret20d} decimals={1} className="font-semibold" />
                                {m.vs50 !== null ? (
                                  <span className="text-[10.5px] text-[var(--text-muted)]">
                                    50선 {m.vs50 > 0 ? '+' : ''}
                                    {m.vs50.toFixed(0)}%
                                  </span>
                                ) : null}
                              </Link>
                            ))}
                          </div>
                        </td>
                      </tr>
                    ) : null}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
