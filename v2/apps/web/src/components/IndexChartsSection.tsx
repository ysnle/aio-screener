import { useMemo, useState } from 'react';
import type { ColumnarHistory, IndexCard, ScreenReading } from '@aio/contracts';
import { classifyTrend, MA_ORDER_LABEL, maOrder, smaSeries } from '@aio/domain';
import { SeriesLineChart, type LineSeriesPoint } from './charts/CandleChart';
import { SectionReadingCard } from './SectionReadingCard';
import { axisStateToTone, SignedPctText, StatusBadge } from './StatusBadge';
import { formatNumber, formatShortDate } from '@/lib/format';

interface IndexChartsSectionProps {
  readonly selectedSymbol?: string | null;
  readonly indexCards: readonly IndexCard[];
  readonly history: ColumnarHistory | null;
  readonly reading: ScreenReading | undefined;
  readonly onAskAi?: (prompt: string) => void;
}

function resolveIndexHistoryKey(symbol: string, referenceProduct: string): string {
  const s = symbol.toUpperCase();
  if (s === '^GSPC' || s === 'SPX') return 'spx';
  if (s === '^NDX' || s === 'NDX') return 'ndx';
  if (s === '^SOX' || s === 'SOX') return 'sox';
  if (s === '^RUT' || s === 'RUT') return 'rut';
  if (s === 'RSP') return 'rsp';
  if (s === '^KS11' || s === 'KOSPI') return 'kospi';
  if (s === '^KQ11' || s === 'KOSDAQ') return 'kosdaq';
  if (s === '^IXIC' || s === 'IXIC') return 'nasdaq';
  if (s === '^DJI' || s === 'DJI') return 'dow';
  return referenceProduct.split(/\s+/)[0]?.toLowerCase() ?? '';
}

function findSwingSupportResistance(pts: readonly LineSeriesPoint[], span = 5): {
  support: number | null;
  resistance: number | null;
} {
  if (pts.length < span * 2 + 5) return { support: null, resistance: null };
  const lastClose = pts.at(-1)!.value;
  const lows: number[] = [];
  const highs: number[] = [];
  for (let i = span; i < pts.length - span; i += 1) {
    const val = pts[i]!.value;
    let isHigh = true;
    let isLow = true;
    for (let k = i - span; k <= i + span; k += 1) {
      if (k === i) continue;
      const other = pts[k]!.value;
      if (k < i) {
        if (other > val) isHigh = false;
        if (other < val) isLow = false;
      } else {
        if (other >= val) isHigh = false;
        if (other <= val) isLow = false;
      }
      if (!isHigh && !isLow) break;
    }
    if (isLow) lows.push(val);
    if (isHigh) highs.push(val);
  }
  const support = lows.filter((v) => v < lastClose).sort((a, b) => b - a)[0] ?? null;
  const resistance = highs.filter((v) => v > lastClose).sort((a, b) => a - b)[0] ?? null;
  return { support, resistance };
}

function buildOneLineSummary(params: {
  readonly name: string;
  readonly vs20: number | null;
  readonly vs50: number | null;
  readonly vs200: number | null;
  readonly alignment: 'up' | 'down' | 'mixed' | null;
  readonly fromHigh: number | null;
  readonly supportGapPct: number | null;
  readonly resistanceGapPct: number | null;
}): string {
  const parts: string[] = [];
  if (params.vs200 !== null && params.vs50 !== null) {
    if (params.vs50 >= 0 && params.vs200 >= 0) parts.push('중·장기 이평선 위 안정 구간');
    else if (params.vs50 >= 0 && params.vs200 < 0) parts.push('200일선 아래에서 50일선 회복 반등 시도');
    else if (params.vs50 < 0 && params.vs200 >= 0) parts.push('장기 추세 유지 속 단기 숨 고르기 조정');
    else parts.push('50·200일선 모두 하회해 추세 회복 확인 대기');
  } else if (params.vs20 !== null) {
    parts.push(params.vs20 >= 0 ? '20일선 상회' : '20일선 하회');
  }
  if (params.alignment) {
    parts.push(`이평 배열 ${MA_ORDER_LABEL[params.alignment]}`);
  }
  if (params.fromHigh !== null && params.fromHigh <= -20) {
    parts.push(`52주 고점 대비 ${params.fromHigh.toFixed(1)}% 약세권`);
  }
  if (params.supportGapPct !== null && params.resistanceGapPct !== null) {
    parts.push(`지지 ${params.supportGapPct.toFixed(1)}% / 저항 +${params.resistanceGapPct.toFixed(1)}%`);
  }
  return parts.length > 0 ? parts.join(' · ') : `${params.name} 종가 기준 추이입니다.`;
}

export function IndexChartsSection({ selectedSymbol, indexCards, history, reading, onAskAi }: IndexChartsSectionProps) {
  const [range, setRange] = useState<'63' | '126' | '252'>('126');
  const [showMa20, setShowMa20] = useState(true);
  const [showMa50, setShowMa50] = useState(true);
  const [showMa200, setShowMa200] = useState(true);
  const [showSr, setShowSr] = useState(true);

  const rangeCount = Number(range);

  const analyzedCards = useMemo(() => {
    // Bring the selected chart to the first position without changing the snapshot.
    const cards = selectedSymbol
      ? [...indexCards].sort((a, b) => Number(b.symbol === selectedSymbol) - Number(a.symbol === selectedSymbol))
      : indexCards;
    return cards.map((card) => {
      const seriesKey = resolveIndexHistoryKey(card.symbol, card.referenceProduct);
      const col = history?.series[seriesKey];
      const allPts: LineSeriesPoint[] = [];
      if (history && col) {
        for (let i = 0; i < history.dates.length; i += 1) {
          const d = history.dates[i];
          const v = col[i];
          if (!d || typeof v !== 'number' || !Number.isFinite(v)) continue;
          const dow = new Date(`${d}T00:00:00Z`).getUTCDay();
          if (dow === 0 || dow === 6) continue;
          if (card.asOf && d > card.asOf) continue;
          allPts.push({ time: d, value: v });
        }
      }

      const closes = allPts.map((p) => p.value);
      const ma20All = smaSeries(closes, 20);
      const ma50All = smaSeries(closes, 50);
      const ma200All = smaSeries(closes, 200);

      const startIdx = Math.max(0, allPts.length - rangeCount);
      const chartPoints = allPts.slice(startIdx);
      const sliceMa = (arr: readonly (number | null)[]): LineSeriesPoint[] => {
        const out: LineSeriesPoint[] = [];
        for (let i = startIdx; i < allPts.length; i += 1) {
          const v = arr[i];
          if (typeof v === 'number' && Number.isFinite(v)) {
            out.push({ time: allPts[i]!.time, value: v });
          }
        }
        return out;
      };

      const lastClose = closes.at(-1) ?? card.close;
      const lastMa20 = ma20All.at(-1) ?? null;
      const lastMa50 = ma50All.at(-1) ?? null;
      const lastMa200 = ma200All.at(-1) ?? null;
      const pctVs = (ma: number | null) =>
        ma !== null && ma > 0 ? ((lastClose - ma) / ma) * 100 : null;

      const vs20 = pctVs(lastMa20);
      const vs50 = pctVs(lastMa50);
      const vs200 = pctVs(lastMa200);
      const alignment = maOrder([lastClose, lastMa20, lastMa50, lastMa200]);
      const trend = classifyTrend({ vs50, vs200, positionOnly: true });
      const { support, resistance } = findSwingSupportResistance(allPts.slice(-180));
      const supportGapPct = support !== null && lastClose > 0 ? ((support - lastClose) / lastClose) * 100 : null;
      const resistanceGapPct = resistance !== null && lastClose > 0 ? ((resistance - lastClose) / lastClose) * 100 : null;
      const summaryLine = buildOneLineSummary({
        name: card.name,
        vs20,
        vs50,
        vs200,
        alignment,
        fromHigh: card.pctFrom52wHigh,
        supportGapPct,
        resistanceGapPct,
      });

      return {
        card,
        seriesKey,
        chartPoints,
        ma20Points: sliceMa(ma20All),
        ma50Points: sliceMa(ma50All),
        ma200Points: sliceMa(ma200All),
        vs20,
        vs50,
        vs200,
        alignment,
        trend,
        support,
        resistance,
        supportGapPct,
        resistanceGapPct,
        summaryLine,
      };
    });
  }, [history, indexCards, rangeCount, selectedSymbol]);

  return (
    <div className="flex flex-col gap-4">
      {reading?.status === 'verified' ? (
        <SectionReadingCard
          title="대표 지수 차트 AI 기술적 판독"
          paragraphs={reading.text.split(/\n+/).filter(Boolean)}
          onAskAi={
            onAskAi
              ? () => onAskAi('현재 S&P 500·나스닥 100·반도체·러셀 2000의 이동평균선 위치와 지지·저항 돌파 확인 조건을 비교해 줘')
              : undefined
          }
        />
      ) : null}

      {/* Controls Bar */}
      <div className="aio-card flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 text-[12px]">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 font-semibold text-[var(--text-muted)]">오버레이</span>
          <button
            type="button"
            onClick={() => setShowMa20((v) => !v)}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-[var(--radius-pill)] border px-2.5 py-0.5 ${
              showMa20 ? 'border-[var(--border-strong)] bg-[var(--bg-surface)] font-semibold text-[var(--text-primary)]' : 'border-transparent bg-[var(--bg-subtle)] text-[var(--text-muted)] line-through'
            }`}
          >
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: 'var(--chart-ma20)' }} />
            MA20
          </button>
          <button
            type="button"
            onClick={() => setShowMa50((v) => !v)}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-[var(--radius-pill)] border px-2.5 py-0.5 ${
              showMa50 ? 'border-[var(--border-strong)] bg-[var(--bg-surface)] font-semibold text-[var(--text-primary)]' : 'border-transparent bg-[var(--bg-subtle)] text-[var(--text-muted)] line-through'
            }`}
          >
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: 'var(--chart-ma50)' }} />
            MA50
          </button>
          <button
            type="button"
            onClick={() => setShowMa200((v) => !v)}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-[var(--radius-pill)] border px-2.5 py-0.5 ${
              showMa200 ? 'border-[var(--border-strong)] bg-[var(--bg-surface)] font-semibold text-[var(--text-primary)]' : 'border-transparent bg-[var(--bg-subtle)] text-[var(--text-muted)] line-through'
            }`}
          >
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: 'var(--chart-ma200)' }} />
            MA200
          </button>
          <button
            type="button"
            onClick={() => setShowSr((v) => !v)}
            className={`cursor-pointer rounded-[var(--radius-pill)] border px-2.5 py-0.5 ${
              showSr ? 'border-[var(--border-strong)] bg-[var(--bg-surface)] font-semibold text-[var(--text-primary)]' : 'border-transparent bg-[var(--bg-subtle)] text-[var(--text-muted)] line-through'
            }`}
          >
            지지·저항
          </button>
        </div>

        <div className="inline-flex overflow-hidden rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-0.5">
          {(
            [
              ['63', '3개월'],
              ['126', '6개월'],
              ['252', '1년'],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => setRange(k)}
              className={`cursor-pointer rounded-[6px] border-0 px-2.5 py-1 text-[11.5px] font-semibold ${
                range === k ? 'bg-[var(--bg-surface)] text-[var(--accent)] shadow-xs' : 'bg-transparent text-[var(--text-muted)]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* 6 Analyzed Index Chart Cards */}
      <section className="grid grid-cols-1 gap-4 md:grid-cols-2" aria-label="대표 지수 차트">
        {analyzedCards.map((item) => {
          const { card } = item;
          return (
            <article key={card.symbol} className="aio-card flex flex-col gap-2.5 p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <h3 className="m-0 text-[16px] font-bold text-[var(--text-primary)]">{card.name}</h3>
                    <span
                      title={card.referenceProduct}
                      className="rounded-[4px] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-1.5 py-0.5 font-mono text-[10.5px] font-semibold text-[var(--text-secondary)]"
                    >
                      {item.seriesKey.toUpperCase()}
                    </span>
                    {card.market === 'KR' ? (
                      <StatusBadge tone="accent" className="px-1.5 py-0 text-[10px]">한국</StatusBadge>
                    ) : null}
                    {item.trend ? (
                      <StatusBadge tone={axisStateToTone(item.trend.tone)} className="px-1.5 py-0 text-[10.5px]">
                        {item.trend.label}
                      </StatusBadge>
                    ) : null}
                    {item.alignment ? (
                      <StatusBadge
                        tone={item.alignment === 'up' ? 'good' : item.alignment === 'down' ? 'bad' : 'muted'}
                        className="px-1.5 py-0 text-[10.5px]"
                      >
                        {MA_ORDER_LABEL[item.alignment]}
                      </StatusBadge>
                    ) : null}
                  </div>
                  <span className="tabular text-[11px] text-[var(--text-muted)]">
                    {formatShortDate(card.asOf)} 종가 · 최근 {item.chartPoints.length}거래일
                  </span>
                </div>
                <div className="shrink-0 text-right">
                  <div className="kpi-num text-[20px] font-bold text-[var(--text-primary)]">
                    {formatNumber(card.close, 2)}
                  </div>
                  <SignedPctText value={card.change1dPct} className="text-[12px]" />
                </div>
              </div>

              {/* 1-line deterministic technical reading */}
              <p className="m-0 rounded-[var(--radius-control)] bg-[var(--bg-subtle)] px-2.5 py-1.5 text-[12px] leading-snug text-[var(--text-primary)]">
                {item.summaryLine}
              </p>

              <SeriesLineChart
                points={item.chartPoints}
                height={196}
                decimals={2}
                ma20Points={showMa20 ? item.ma20Points : undefined}
                ma50Points={showMa50 ? item.ma50Points : undefined}
                ma200Points={showMa200 ? item.ma200Points : undefined}
                supportPrice={showSr ? item.support : null}
                resistancePrice={showSr ? item.resistance : null}
              />

              {/* Moving average distance & support/resistance row */}
              <div className="grid grid-cols-3 gap-2 border-t border-[var(--border-subtle)] pt-2 text-[11.5px] tabular">
                <div>
                  <span className="text-[var(--text-muted)]">MA20 </span>
                  <SignedPctText value={item.vs20} decimals={1} />
                </div>
                <div>
                  <span className="text-[var(--text-muted)]">MA50 </span>
                  <SignedPctText value={item.vs50} decimals={1} />
                </div>
                <div className="text-right">
                  <span className="text-[var(--text-muted)]">MA200 </span>
                  <SignedPctText value={item.vs200} decimals={1} />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-[var(--text-secondary)] tabular">
                <span>5D <SignedPctText value={card.change5dPct} decimals={1} /> · 20D <SignedPctText value={card.change20dPct} decimals={1} /></span>
                <span>
                  지지 {item.support !== null ? formatNumber(item.support, 0) : '—'} · 저항{' '}
                  {item.resistance !== null ? formatNumber(item.resistance, 0) : '—'}
                </span>
                <span className={card.pctFrom52wHigh !== null && card.pctFrom52wHigh <= -20 ? 'font-semibold text-[var(--status-warn)]' : ''}>
                  고점 대비 {card.pctFrom52wHigh !== null ? `${card.pctFrom52wHigh.toFixed(1)}%` : '—'}
                </span>
              </div>
            </article>
          );
        })}
      </section>

      {/* Cross-confirmation Summary Table */}
      <section className="aio-card p-4 sm:p-5">
        <h3 className="mb-3 m-0 text-[16px] font-bold text-[var(--text-primary)]">지수 기술적 교차 확인표</h3>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] border-collapse text-[12.5px] tabular">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] text-left text-[11.5px] text-[var(--text-secondary)]">
                <th className="whitespace-nowrap py-2 pr-3 font-semibold">지수</th>
                <th className="whitespace-nowrap px-2 py-2 font-semibold">추세 판정</th>
                <th className="whitespace-nowrap px-2 py-2 font-semibold">이평 배열</th>
                <th className="whitespace-nowrap px-2 py-2 text-right font-semibold">종가</th>
                <th className="whitespace-nowrap px-2 py-2 text-right font-semibold">1D</th>
                <th className="whitespace-nowrap px-2 py-2 text-right font-semibold">MA20 괴리</th>
                <th className="whitespace-nowrap px-2 py-2 text-right font-semibold">MA50 괴리</th>
                <th className="whitespace-nowrap px-2 py-2 text-right font-semibold">MA200 괴리</th>
                <th className="whitespace-nowrap px-2 py-2 text-right font-semibold">지지 / 저항</th>
                <th className="whitespace-nowrap pl-2 py-2 text-right font-semibold">52주 고점 대비</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {analyzedCards.map((item) => (
                <tr key={item.card.symbol} className="hover:bg-[var(--bg-subtle)]">
                  <td className="py-2 pr-3 font-medium text-[var(--text-primary)]">{item.card.name}</td>
                  <td className="px-2 py-2">
                    {item.trend ? (
                      <StatusBadge tone={axisStateToTone(item.trend.tone)} className="px-1.5 py-0 text-[10.5px]">
                        {item.trend.label}
                      </StatusBadge>
                    ) : '—'}
                  </td>
                  <td className="px-2 py-2 text-[var(--text-secondary)]">
                    {item.alignment ? MA_ORDER_LABEL[item.alignment] : '—'}
                  </td>
                  <td className="px-2 py-2 text-right font-semibold">{formatNumber(item.card.close, 2)}</td>
                  <td className="px-2 py-2 text-right"><SignedPctText value={item.card.change1dPct} /></td>
                  <td className="px-2 py-2 text-right"><SignedPctText value={item.vs20} decimals={1} /></td>
                  <td className="px-2 py-2 text-right"><SignedPctText value={item.vs50} decimals={1} /></td>
                  <td className="px-2 py-2 text-right"><SignedPctText value={item.vs200} decimals={1} /></td>
                  <td className="px-2 py-2 text-right text-[var(--text-secondary)]">
                    {item.support !== null ? formatNumber(item.support, 0) : '—'} /{' '}
                    {item.resistance !== null ? formatNumber(item.resistance, 0) : '—'}
                  </td>
                  <td className={`pl-2 py-2 text-right ${item.card.pctFrom52wHigh !== null && item.card.pctFrom52wHigh <= -20 ? 'font-semibold text-[var(--status-warn)]' : 'text-[var(--text-secondary)]'}`}>
                    {item.card.pctFrom52wHigh !== null ? `${item.card.pctFrom52wHigh.toFixed(1)}%` : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
