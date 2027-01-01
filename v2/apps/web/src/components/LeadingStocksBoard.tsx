import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ExternalLink, Flame, Newspaper } from 'lucide-react';
import type { BreakoutRadar, MarketCode } from '@aio/contracts';
import { formatPrice, formatSignedPct, sectorLabelKo, themeLabelKo } from '@/lib/format';
import { SignedPctText, StatusBadge } from './StatusBadge';

interface LeadingStocksBoardProps {
  readonly radar: BreakoutRadar | undefined;
  readonly market: MarketCode;
  readonly onSelectSubTheme?: (parentThemeId: string, subThemeName: string) => void;
}

type StockTab = '20d' | '5d' | '1d' | 'unclassified';

export function LeadingStocksBoard({
  radar,
  market,
  onSelectSubTheme,
}: LeadingStocksBoardProps) {
  const [tab, setTab] = useState<StockTab>('20d');
  const effectiveTab: StockTab = market === 'KR' && tab === 'unclassified' ? '20d' : tab;

  const baseList = radar ? (market === 'KR' ? radar.leadingStocksKr : radar.leadingStocksUs) : [];
  const unclassifiedList = radar?.unclassifiedBreakouts ?? [];

  const rows = useMemo(() => {
    if (effectiveTab === 'unclassified' && market === 'US') return unclassifiedList;
    const key = effectiveTab === '1d' ? 'ret1d' : effectiveTab === '5d' ? 'ret5d' : 'ret20d';
    const copy = baseList.filter((row) => Number.isFinite(row[key]));
    if (effectiveTab === '1d') copy.sort((a, b) => (b.ret1d ?? -999) - (a.ret1d ?? -999));
    else if (effectiveTab === '5d') copy.sort((a, b) => (b.ret5d ?? -999) - (a.ret5d ?? -999));
    else copy.sort((a, b) => (b.ret20d ?? -999) - (a.ret20d ?? -999));
    return copy.slice(0, 16);
  }, [baseList, effectiveTab, market, unclassifiedList]);

  if (!radar) return null;

  const topSubs = radar.subThemeMovers
    .filter((s) => (s.medianRet20d ?? 0) > 0)
    .slice()
    .sort((a, b) => (b.medianRet20d ?? -999) - (a.medianRet20d ?? -999))
    .slice(0, 6);
  const weakSubs = radar.subThemeMovers
    .filter((s) => (s.medianRet20d ?? 0) < 0)
    .slice()
    .sort((a, b) => (a.medianRet20d ?? 999) - (b.medianRet20d ?? 999))
    .slice(0, 3);

  return (
    <section className="aio-card p-4 sm:p-5" aria-label="주도 하위 테마 및 주도 종목 레이더">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Flame className="h-4 w-4 text-[var(--accent)]" />
            <h3 className="m-0 text-[16px] font-bold text-[var(--text-primary)]">
              주도 하위 테마 · 주도 종목 레이더 ({market === 'KR' ? '한국' : '미국'})
            </h3>
          </div>
          <p className="mt-0.5 mb-0 text-[12px] text-[var(--text-muted)]">
            대분류 평균에 가려지는 급등 하위 테마(예: 사이버보안·하드웨어 보안)와 미분류·확장 유니버스 급등 종목을 자동으로 포착합니다.
          </p>
        </div>
      </div>

      {/* Sub-theme Breakout Pills (US) */}
      {market === 'US' && (topSubs.length > 0 || weakSubs.length > 0) ? (
        <div className="mb-4 space-y-2 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/45 p-3">
          <div className="flex flex-wrap items-center gap-1.5 text-[11.5px]">
            <span className="mr-1 font-bold text-[var(--status-good)]">급등 하위 테마 (1개월):</span>
            {topSubs.map((s) => (
              <button
                key={`${s.parentThemeId}-${s.subThemeName}`}
                type="button"
                onClick={() => onSelectSubTheme?.(s.parentThemeId, s.subThemeName)}
                className="inline-flex cursor-pointer items-center gap-1 rounded-[var(--radius-pill)] border border-[var(--status-good-border)] bg-[var(--bg-surface)] px-2.5 py-0.5 font-semibold text-[var(--text-primary)] hover:border-[var(--accent)]"
                title={`${s.parentThemeName} › ${s.subThemeName}: ${s.topSymbols.join(', ')}`}
              >
                <span>{s.subThemeName}</span>
                <span className="tabular text-dir-up">{formatSignedPct(s.medianRet20d, 1)}</span>
              </button>
            ))}
          </div>
          {weakSubs.length > 0 ? (
            <div className="flex flex-wrap items-center gap-1.5 text-[11.5px]">
              <span className="mr-1 font-bold text-[var(--status-bad)]">약세 하위 테마 (1개월):</span>
              {weakSubs.map((s) => (
                <button
                  key={`${s.parentThemeId}-${s.subThemeName}`}
                  type="button"
                  onClick={() => onSelectSubTheme?.(s.parentThemeId, s.subThemeName)}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-[var(--radius-pill)] border border-[var(--status-bad-border)] bg-[var(--bg-surface)] px-2.5 py-0.5 font-semibold text-[var(--text-primary)] hover:border-[var(--accent)]"
                  title={`${s.parentThemeName} › ${s.subThemeName}: ${s.topSymbols.join(', ')}`}
                >
                  <span>{s.subThemeName}</span>
                  <span className="tabular text-dir-down">{formatSignedPct(s.medianRet20d, 1)}</span>
                </button>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Stock Horizon / Unclassified Tabs */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex flex-wrap overflow-hidden rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-0.5 text-[11.5px]">
          {(
            [
              ['20d', '1개월 주도주'],
              ['5d', '1주 주도주 (5D)'],
              ['1d', '당일 강세 (1D)'],
              ...(market === 'US' ? ([['unclassified', `미분류·확장 급등 (${radar.unclassifiedBreakouts.length})`]] as const) : []),
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`cursor-pointer rounded-[6px] border-0 px-2.5 py-1 font-semibold ${
                effectiveTab === id
                  ? 'bg-[var(--bg-surface)] text-[var(--accent)] shadow-xs'
                  : 'bg-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <Link to="/screener" className="text-[12px] font-medium text-[var(--accent)] no-underline hover:underline">
          전체 스크리너 →
        </Link>
      </div>

      {/* Leading Stocks Table */}
      <div tabIndex={0} className="overflow-x-auto">
        <table className="w-full min-w-[740px] border-collapse text-[12px] tabular">
          <thead>
            <tr className="border-b border-[var(--border-subtle)] text-left text-[11px] text-[var(--text-secondary)]">
              <th className="py-2 pr-2 font-semibold">종목</th>
              <th className="px-2 py-2 font-semibold">분류 · 역할</th>
              <th className="px-2 py-2 text-right font-semibold">현재가</th>
              <th className="px-2 py-2 text-right font-semibold">1D</th>
              <th className="px-2 py-2 text-right font-semibold">5D</th>
              <th className="px-2 py-2 text-right font-semibold">1개월</th>
              <th className="px-2 py-2 text-right font-semibold">3M</th>
              <th className="px-2 py-2 text-right font-semibold">50일선</th>
              <th className="pl-2 py-2 text-right font-semibold">고점 대비</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-subtle)]">
            {rows.map((st) => (
              <tr key={`${st.sourceUniverse}-${st.symbol}`} className="hover:bg-[var(--bg-subtle)]/60">
                <td className="py-2 pr-2">
                  <div className="flex items-center gap-1.5">
                    {st.sourceUniverse === 'core' ? (
                      <Link
                        to={`/stock/${encodeURIComponent(st.symbol)}`}
                        className="font-mono font-bold text-[var(--accent)] no-underline hover:underline"
                      >
                        {st.symbol}
                      </Link>
                    ) : (
                      <span className="font-mono font-bold text-[var(--text-primary)]">{st.symbol}</span>
                    )}
                    {st.name && st.name !== st.symbol ? (
                      <span className="max-w-[140px] truncate text-[var(--text-secondary)]">{st.name}</span>
                    ) : null}
                  </div>
                </td>
                <td className="px-2 py-2">
                  <div className="flex flex-wrap items-center gap-1">
                    {st.sourceUniverse === 'extended' ? (
                      <StatusBadge tone="warn" className="px-1.5 py-0 text-[9.5px]">확장</StatusBadge>
                    ) : !st.classified ? (
                      <StatusBadge tone="muted" className="px-1.5 py-0 text-[9.5px]">미분류</StatusBadge>
                    ) : null}
                    {st.roleHint ? (
                      <span className="text-[11px] font-medium text-[var(--text-primary)]">{sectorLabelKo(st.roleHint)}</span>
                    ) : st.themes.length > 0 ? (
                      st.themes.slice(0, 2).map((t) => (
                        <span
                          key={t}
                          className="rounded bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[10.5px] text-[var(--text-secondary)]"
                        >
                          {themeLabelKo(t)}
                        </span>
                      ))
                    ) : (
                      <span className="text-[11px] text-[var(--text-muted)]">
                        {st.sector ? sectorLabelKo(st.sector) : '—'}
                      </span>
                    )}
                  </div>
                </td>
                <td className="px-2 py-2 text-right text-[var(--text-primary)]">
                  {st.price !== null ? formatPrice(st.price, st.market) : '—'}
                </td>
                <td className="px-2 py-2 text-right">
                  <SignedPctText value={st.ret1d} decimals={1} />
                </td>
                <td className="px-2 py-2 text-right">
                  <SignedPctText value={st.ret5d} decimals={1} />
                </td>
                <td className="px-2 py-2 text-right font-bold">
                  <SignedPctText value={st.ret20d} decimals={1} />
                </td>
                <td className="px-2 py-2 text-right">
                  <SignedPctText value={st.ret3m} decimals={1} />
                </td>
                <td className="px-2 py-2 text-right text-[var(--text-secondary)]">
                  {st.vs50 !== null ? `${st.vs50 > 0 ? '+' : ''}${st.vs50.toFixed(1)}%` : '—'}
                </td>
                <td className="pl-2 py-2 text-right text-[var(--text-secondary)]">
                  {st.pctFrom52wHigh !== null ? `${st.pctFrom52wHigh.toFixed(1)}%` : '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Matched Breakout Headlines (AI Hacking, PQC, Defense, etc.) */}
      {market === 'US' && radar.relatedCatalysts.length > 0 ? (
        <div className="mt-4 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/40 p-3">
          <div className="mb-2 flex items-center gap-1.5 text-[12.5px] font-bold text-[var(--text-primary)]">
            <Newspaper className="h-3.5 w-3.5 text-[var(--accent)]" />
            급등 배경 관련 확인 뉴스 (해킹 · 양자후 암호화 · 방산 등)
          </div>
          <ul className="m-0 grid list-none grid-cols-1 gap-2 p-0 md:grid-cols-2">
            {radar.relatedCatalysts.map((c, idx) => (
              <li
                key={idx}
                className="flex items-start justify-between gap-2 rounded bg-[var(--bg-surface)] px-2.5 py-2 text-[12px]"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <StatusBadge tone="accent" className="px-1.5 py-0 text-[9.5px]">{c.tag}</StatusBadge>
                    <span className="text-[var(--text-primary)]">{c.headline}</span>
                  </div>
                  <div className="mt-0.5 text-[10.5px] text-[var(--text-muted)]">
                    {c.source} · {c.date}
                  </div>
                </div>
                {c.url ? (
                  <a aria-label="관련 기사 원문 열기 (새 창)" href={c.url} target="_blank" rel="noreferrer" className="shrink-0 pt-0.5 text-[var(--accent)]">
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
