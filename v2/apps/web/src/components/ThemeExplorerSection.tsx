import { useMemo, useRef, useState, useEffect, Fragment } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, ChevronDown, ChevronUp, Star } from 'lucide-react';
import type { BreakoutRadar, MarketCode, SectorMetric, ThemeSummary } from '@aio/contracts';
import { useResearchCohortStore } from '@/lib/research-cohort';
import { useUserUniverse } from '@/lib/user-universe';
import { DivergingBarChart } from './charts/DivergingBarChart';
import { RrgChartSvg } from './charts/RrgChartSvg';
import { LeadingStocksBoard } from './LeadingStocksBoard';
import { SignedPctText, StatusBadge } from './StatusBadge';
import { formatCompactMoney, formatNumber, formatPct, formatPrice, RRG_STATE_KO } from '@/lib/format';

interface ThemeExplorerSectionProps {
  readonly themeMarket: MarketCode;
  readonly themeHorizon: '5d' | '20d';
  readonly themes: readonly ThemeSummary[];
  readonly sectors: readonly SectorMetric[];
  readonly showFwdPe: boolean;
  readonly hiddenCols: readonly string[];
  readonly breakoutRadar?: BreakoutRadar;
}

export function ThemeExplorerSection({
  themeMarket,
  themeHorizon,
  themes,
  sectors,
  showFwdPe,
  hiddenCols,
  breakoutRadar,
}: ThemeExplorerSectionProps) {
  const drilldownRef = useRef<HTMLElement | null>(null);
  const universe = useUserUniverse();
  const setCohort = useResearchCohortStore((s) => s.setCohort);
  const rankedThemes = useMemo(() => {
    return themes
      .map((t) => ({
        theme: t,
        value: themeHorizon === '5d' ? t.ret5dMedian : t.ret20dMedian,
      }))
      .filter((x): x is { theme: ThemeSummary; value: number } => typeof x.value === 'number' && Number.isFinite(x.value))
      .sort((a, b) => b.value - a.value);
  }, [themeHorizon, themes]);

  const [selectedThemeId, setSelectedThemeId] = useState<string | null>(null);
  const [selectedSubTheme, setSelectedSubTheme] = useState<string>('ALL');
  const [expandedSectorId, setExpandedSectorId] = useState<string | null>(null);

  useEffect(() => {
    if (rankedThemes.length > 0 && !rankedThemes.some((r) => r.theme.id === selectedThemeId)) {
      setSelectedThemeId(rankedThemes[0]!.theme.id);
      setSelectedSubTheme('ALL');
    }
  }, [rankedThemes, selectedThemeId]);

  const activeTheme = useMemo(
    () => themes.find((t) => t.id === selectedThemeId) ?? rankedThemes[0]?.theme ?? null,
    [rankedThemes, selectedThemeId, themes],
  );

  const visibleMembers = useMemo(() => {
    const all = activeTheme?.members ?? [];
    if (selectedSubTheme === 'ALL') return all;
    const sub = activeTheme?.subThemes?.find((s) => s.name === selectedSubTheme);
    if (!sub) return all;
    const allowed = new Set(sub.symbols.map((s) => s.toUpperCase()));
    return all.filter((m) => allowed.has(m.symbol.toUpperCase()));
  }, [activeTheme, selectedSubTheme]);

  const showMemberPe = useMemo(() => visibleMembers.some((m) => m.pe !== null), [visibleMembers]);
  const showMemberOpMargin = useMemo(() => visibleMembers.some((m) => m.opMargin !== null), [visibleMembers]);
  const showMemberMcap = useMemo(() => visibleMembers.some((m) => m.mcap !== null), [visibleMembers]);

  const themeOverlap = useMemo(() => {
    let held = 0;
    let watched = 0;
    for (const m of visibleMembers) {
      const sym = m.symbol.toUpperCase();
      if (universe.heldMap.has(sym)) held += 1;
      else if (universe.watchedSet.has(sym)) watched += 1;
    }
    return { held, watched };
  }, [universe.heldMap, universe.watchedSet, visibleMembers]);

  const divergingItems = useMemo(() => {
    return rankedThemes.slice(0, 14).map(({ theme, value }) => ({
      id: theme.id,
      label: theme.name,
      value,
      subLabel: `${theme.memberCount}종목 · ${RRG_STATE_KO[theme.strengthState] ?? '미확인'}${
        theme.pctAbove50d !== null ? ` · 50일↑ ${theme.pctAbove50d.toFixed(0)}%` : ''
      }`,
      onClick: () => {
        setSelectedThemeId(theme.id);
        setSelectedSubTheme('ALL');
      },
    }));
  }, [rankedThemes]);

  const rrgSeries = useMemo(
    () =>
      themes
        .filter((t) => t.rrgTrail.length > 0)
        .slice(0, 10)
        .map((t) => ({ id: t.id, label: t.name, trail: t.rrgTrail })),
    [themes],
  );

  return (
    <div className="flex flex-col gap-4">
      <LeadingStocksBoard
        radar={breakoutRadar}
        market={themeMarket}
        onSelectSubTheme={(parentThemeId, subThemeName) => {
          setSelectedThemeId(parentThemeId);
          setSelectedSubTheme(subThemeName);
          requestAnimationFrame(() => drilldownRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
        }}
      />

      <div className="grid grid-cols-1 items-stretch gap-4 xl:grid-cols-2">
        <section className="aio-card flex h-full flex-col p-4 sm:p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h3 className="m-0 text-[16px] font-bold text-[var(--text-primary)]">
              {themeMarket === 'US' ? '미국' : '한국'} 테마 중앙값 등락 ({themeHorizon === '5d' ? '1주' : '1달'})
            </h3>
            <span className="text-[11px] text-[var(--text-muted)]">막대 클릭 시 아래에 구성 종목 표시</span>
          </div>
          <div className="flex flex-1 flex-col justify-center">
            <DivergingBarChart items={divergingItems} />
          </div>
        </section>

        {rrgSeries.length > 0 ? (
          <section className="aio-card flex h-full flex-col p-4 sm:p-5">
            <h3 className="mb-3 m-0 text-[16px] font-bold text-[var(--text-primary)]">상대 회전 그래프 (RRG)</h3>
            <RrgChartSvg
              series={rrgSeries}
              onSelect={(id) => {
                setSelectedThemeId(id);
                setSelectedSubTheme('ALL');
                requestAnimationFrame(() => drilldownRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
              }}
            />
          </section>
        ) : (
          <section className="aio-card flex h-full flex-col p-4 sm:p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h3 className="m-0 text-[16px] font-bold text-[var(--text-primary)]">
                {themeMarket === 'KR' ? '한국' : '미국'} 테마 내부 확산도 (50일선 위 비율)
              </h3>
              <span className="text-[11px] text-[var(--text-muted)]">50% 이상이면 테마 전반 확산</span>
            </div>
            <div className="flex flex-1 flex-col justify-center gap-2">
              {rankedThemes.slice(0, 12).map(({ theme }) => {
                const pct50 = theme.pctAbove50d;
                const tone =
                  pct50 === null
                    ? 'var(--chart-axis)'
                    : pct50 >= 65
                      ? 'var(--status-good)'
                      : pct50 >= 40
                        ? 'var(--status-warn)'
                        : 'var(--status-bad)';
                const isSelected = theme.id === activeTheme?.id;
                return (
                  <button
                    key={theme.id}
                    type="button"
                    onClick={() => {
                      setSelectedThemeId(theme.id);
                      setSelectedSubTheme('ALL');
                    }}
                    className={`flex w-full cursor-pointer items-center gap-3 rounded-[var(--radius-control)] border px-2.5 py-1.5 text-left transition-colors ${
                      isSelected
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)]/50'
                        : 'border-transparent bg-[var(--bg-subtle)]/45 hover:border-[var(--border-strong)]'
                    }`}
                  >
                    <span className="w-[126px] shrink-0 truncate text-[12px] font-semibold text-[var(--text-primary)]">
                      {theme.name}
                    </span>
                    <div className="relative h-2 flex-1 overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                      <span className="absolute bottom-0 left-1/2 top-0 w-px bg-[var(--border-strong)]" />
                      {pct50 !== null ? (
                        <div
                          className="h-full rounded-full"
                          style={{ width: `${Math.max(4, Math.min(100, pct50))}%`, backgroundColor: tone }}
                        />
                      ) : null}
                    </div>
                    <span className="tabular w-[42px] shrink-0 text-right font-mono text-[11.5px] font-bold text-[var(--text-primary)]">
                      {pct50 !== null ? `${pct50.toFixed(0)}%` : '—'}
                    </span>
                    <SignedPctText
                      value={theme.ret20dMedian}
                      decimals={1}
                      className="w-[54px] shrink-0 text-right text-[11.5px]"
                    />
                  </button>
                );
              })}
            </div>
          </section>
        )}
      </div>

      {/* Selected Theme Member Drill-down */}
      {activeTheme ? (
        <section ref={drilldownRef} className="aio-card space-y-3 p-4 sm:p-5 scroll-mt-20" aria-label="선택 테마 구성 종목 상세">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--border-subtle)] pb-3">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-[var(--radius-pill)] bg-[var(--accent-soft)] px-2 py-0.5 text-[10.5px] font-bold text-[var(--accent)]">
                  선택 테마 상세
                </span>
                <h3 className="m-0 text-[17px] font-bold text-[var(--text-primary)]">{activeTheme.name}</h3>
                {activeTheme.etf ? (
                  <span className="rounded border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[var(--text-secondary)]">
                    ETF {activeTheme.etf}
                  </span>
                ) : null}
                <StatusBadge
                  tone={
                    activeTheme.strengthState === 'leading'
                      ? 'good'
                      : activeTheme.strengthState === 'lagging'
                        ? 'bad'
                        : 'muted'
                  }
                >
                  {RRG_STATE_KO[activeTheme.strengthState] ?? '미확인'}
                </StatusBadge>
                {themeOverlap.held > 0 || themeOverlap.watched > 0 ? (
                  <StatusBadge tone="accent" className="px-2 py-0 text-[10.5px]">
                    내 종목 {themeOverlap.held > 0 ? `보유 ${themeOverlap.held}` : ''}
                    {themeOverlap.held > 0 && themeOverlap.watched > 0 ? ' · ' : ''}
                    {themeOverlap.watched > 0 ? `관심 ${themeOverlap.watched}` : ''}
                  </StatusBadge>
                ) : null}
                <Link
                  to={`/screener?market=${themeMarket}&theme=${encodeURIComponent(activeTheme.id)}`}
                  className="inline-flex items-center gap-0.5 rounded-[var(--radius-pill)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--accent)] no-underline hover:border-[var(--accent)] hover:bg-[var(--accent-soft)]"
                >
                  <span>스크리너에서 보기</span>
                  <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                </Link>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-[12px] text-[var(--text-secondary)] tabular">
                <span>1D <SignedPctText value={activeTheme.ret1dMedian} /></span>
                <span>5D <SignedPctText value={activeTheme.ret5dMedian} /></span>
                <span>1개월 <SignedPctText value={activeTheme.ret20dMedian} /></span>
                <span>
                  50일선 위 비율{' '}
                  <strong className="text-[var(--text-primary)]">
                    {activeTheme.pctAbove50d !== null ? `${activeTheme.pctAbove50d.toFixed(0)}%` : '—'}
                  </strong>
                </span>
                {activeTheme.strongestSymbol && activeTheme.weakestSymbol && activeTheme.spread5dPp != null ? (
                  <span>
                    5일 최강 <strong className="font-mono text-dir-up">{activeTheme.strongestSymbol}</strong> vs 최약{' '}
                    <strong className="font-mono text-dir-down">{activeTheme.weakestSymbol}</strong> (격차{' '}
                    {activeTheme.spread5dPp.toFixed(1)}%p)
                  </span>
                ) : null}
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {rankedThemes.slice(0, 8).map(({ theme }) => (
                <button
                  key={theme.id}
                  type="button"
                  onClick={() => {
                    setSelectedThemeId(theme.id);
                    setSelectedSubTheme('ALL');
                  }}
                  className={`cursor-pointer rounded-[var(--radius-pill)] border px-2.5 py-1 text-[11.5px] font-medium ${
                    theme.id === activeTheme.id
                      ? 'border-[var(--accent)] bg-[var(--accent)] font-semibold text-[var(--accent-ink)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]'
                  }`}
                >
                  {theme.name}
                </button>
              ))}
            </div>
          </div>

          {activeTheme.subThemes && activeTheme.subThemes.length > 0 ? (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-[11.5px] font-semibold text-[var(--text-muted)]">하위 테마:</span>
              <button
                type="button"
                onClick={() => setSelectedSubTheme('ALL')}
                className={`cursor-pointer rounded-[var(--radius-pill)] border px-2 py-0.5 text-[11px] font-medium ${
                  selectedSubTheme === 'ALL'
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] font-semibold text-[var(--accent)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                }`}
              >
                전체 ({activeTheme.members?.length ?? 0})
              </button>
              {activeTheme.subThemes.map((sub) => (
                <button
                  key={sub.name}
                  type="button"
                  onClick={() => setSelectedSubTheme(sub.name)}
                  className={`inline-flex cursor-pointer items-center gap-1 rounded-[var(--radius-pill)] border px-2 py-0.5 text-[11px] font-medium ${
                    selectedSubTheme === sub.name
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] font-semibold text-[var(--accent)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]'
                  }`}
                >
                  <span>{sub.name}</span>
                  {sub.medianRet5d !== null ? (
                    <SignedPctText value={sub.medianRet5d} decimals={1} className="text-[10.5px]" />
                  ) : null}
                </button>
              ))}
            </div>
          ) : null}

          {visibleMembers.length === 0 ? (
            <p className="m-0 rounded-[var(--radius-control)] bg-[var(--bg-subtle)] px-4 py-6 text-center text-[12.5px] text-[var(--text-secondary)]">
              현재 데이터에 연결된 구성 종목이 없습니다.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] border-collapse text-[12.5px] tabular">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] text-left text-[11.5px] text-[var(--text-secondary)]">
                    <th className="py-2 pr-3 font-semibold">종목</th>
                    <th className="px-2 py-2 text-right font-semibold">현재가</th>
                    <th className="px-2 py-2 text-right font-semibold">1D</th>
                    <th className="px-2 py-2 text-right font-semibold">5D</th>
                    <th className="px-2 py-2 text-right font-semibold">1개월</th>
                    <th className="px-2 py-2 text-right font-semibold">50일선 괴리</th>
                    <th className="px-2 py-2 text-right font-semibold">RSI</th>
                    {showMemberPe ? <th className="px-2 py-2 text-right font-semibold">P/E</th> : null}
                    {showMemberOpMargin ? <th className="px-2 py-2 text-right font-semibold">영업이익률</th> : null}
                    {showMemberMcap ? <th className="pl-2 py-2 text-right font-semibold">시가총액</th> : null}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {visibleMembers.slice(0, 20).map((m) => {
                    const symUp = m.symbol.toUpperCase();
                    const isHeld = universe.heldMap.has(symUp);
                    const isWatched = universe.watchedSet.has(symUp);
                    return (
                    <tr key={m.symbol} className="hover:bg-[var(--bg-subtle)]">
                      <td className="py-2 pr-3">
                        <Link
                          to={`/stock/${encodeURIComponent(m.symbol)}`}
                          onClick={() =>
                            setCohort({
                              label: `테마 · ${activeTheme.name}`,
                              backTo: `/market?tab=themes${themeMarket === 'KR' ? '&sub=korea' : ''}`,
                              symbols: visibleMembers.map((item) => item.symbol),
                              focusSymbol: m.symbol,
                            })
                          }
                          className="flex items-center gap-2 no-underline"
                        >
                          <span className="font-mono font-bold text-[var(--accent)] hover:underline">{m.symbol}</span>
                          {isHeld ? (
                            <span className="rounded bg-[var(--accent-soft)] px-1 py-0 text-[9.5px] font-bold text-[var(--accent)]">
                              보유
                            </span>
                          ) : isWatched ? (
                            <Star className="h-3 w-3 shrink-0 fill-[var(--status-warn)] text-[var(--status-warn)]" aria-label="관심 종목" />
                          ) : null}
                          {m.name && m.name !== m.symbol ? (
                            <span className="max-w-[180px] truncate text-[var(--text-secondary)]">{m.name}</span>
                          ) : null}
                        </Link>
                      </td>
                      <td className="px-2 py-2 text-right font-medium text-[var(--text-primary)]">
                        {formatPrice(m.price, m.market)}
                      </td>
                      <td className="px-2 py-2 text-right"><SignedPctText value={m.ret1d} /></td>
                      <td className="px-2 py-2 text-right"><SignedPctText value={m.ret5d} decimals={1} /></td>
                      <td className="px-2 py-2 text-right"><SignedPctText value={m.ret20d} decimals={1} /></td>
                      <td className="px-2 py-2 text-right"><SignedPctText value={m.vs50} decimals={1} /></td>
                      <td className="px-2 py-2 text-right">{m.rsi !== null ? Math.round(m.rsi) : '—'}</td>
                      {showMemberPe ? (
                        <td className="px-2 py-2 text-right">{m.pe !== null ? `${formatNumber(m.pe, 1)}x` : '—'}</td>
                      ) : null}
                      {showMemberOpMargin ? (
                        <td className="px-2 py-2 text-right">{formatPct(m.opMargin, 1)}</td>
                      ) : null}
                      {showMemberMcap ? (
                        <td className="pl-2 py-2 text-right text-[var(--text-secondary)]">
                          {formatCompactMoney(m.mcap, m.market === 'KR' ? 'KRW' : 'USD')}
                        </td>
                      ) : null}
                    </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ) : null}

      {/* Expandable 11-Sector Table (US GICS SPDR sectors only) */}
      {themeMarket === 'US' && sectors.length > 0 ? (
        <section className="aio-card p-4 sm:p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="m-0 text-[16px] font-bold text-[var(--text-primary)]">11개 섹터 현황 (클릭 시 대표 종목)</h3>
              {hiddenCols.length > 0 ? (
                <span className="text-[11px] text-[var(--text-muted)]">
                  자동 숨김 열: {hiddenCols.join(', ')}
                </span>
              ) : null}
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-[13px]">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] text-left text-[12px] text-[var(--text-secondary)]">
                  <th className="whitespace-nowrap py-2 pr-3 font-semibold">섹터</th>
                  <th className="whitespace-nowrap py-2 px-2 font-semibold">ETF</th>
                  <th className="whitespace-nowrap py-2 px-2 text-right font-semibold">비중</th>
                  <th className="whitespace-nowrap py-2 px-2 text-right font-semibold">1D</th>
                  <th className="whitespace-nowrap py-2 px-2 text-right font-semibold">5D</th>
                  <th className="whitespace-nowrap py-2 px-2 text-right font-semibold">1개월</th>
                  <th className="whitespace-nowrap py-2 px-2 text-right font-semibold">50일선 괴리</th>
                  {showFwdPe ? (
                    <th className="whitespace-nowrap py-2 pl-2 text-right font-semibold">선행 P/E</th>
                  ) : null}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {sectors.map((sec) => {
                  const isExpanded = expandedSectorId === sec.id;
                  const hasTop = (sec.topMembers?.length ?? 0) > 0;
                  const colSpan = showFwdPe ? 8 : 7;
                  return (
                    <Fragment key={sec.id}>
                      <tr
                        onClick={() => hasTop && setExpandedSectorId(isExpanded ? null : sec.id)}
                        className={`${hasTop ? 'cursor-pointer' : ''} hover:bg-[var(--bg-subtle)]`}
                      >
                        <td className="py-2 pr-3 font-medium text-[var(--text-primary)]">
                          {hasTop ? (
                            <button
                              type="button"
                              aria-expanded={isExpanded}
                              onClick={(e) => {
                                e.stopPropagation();
                                setExpandedSectorId(isExpanded ? null : sec.id);
                              }}
                              className="inline-flex cursor-pointer items-center gap-1.5 border-0 bg-transparent p-0 text-left font-medium text-[var(--text-primary)]"
                            >
                              {isExpanded ? (
                                <ChevronUp className="h-3.5 w-3.5 text-[var(--accent)]" />
                              ) : (
                                <ChevronDown className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                              )}
                              {sec.name}
                            </button>
                          ) : (
                            sec.name
                          )}
                        </td>
                        <td className="py-2 px-2 font-mono text-[12px] font-semibold text-[var(--accent)]">{sec.etf}</td>
                        <td className="tabular py-2 px-2 text-right text-[var(--text-secondary)]">
                          {sec.weightPct !== null ? `${sec.weightPct.toFixed(1)}%` : '—'}
                        </td>
                        <td className="py-2 px-2 text-right"><SignedPctText value={sec.ret1d} /></td>
                        <td className="py-2 px-2 text-right"><SignedPctText value={sec.ret5d} /></td>
                        <td className="py-2 px-2 text-right"><SignedPctText value={sec.ret20d} /></td>
                        <td className="py-2 px-2 text-right"><SignedPctText value={sec.vs50} decimals={1} /></td>
                        {showFwdPe ? (
                          <td className="tabular py-2 pl-2 text-right text-[var(--text-primary)]">
                            {sec.fwdPe !== null ? `${sec.fwdPe.toFixed(1)}x` : '—'}
                          </td>
                        ) : null}
                      </tr>
                      {isExpanded && sec.topMembers ? (
                        <tr className="bg-[var(--bg-subtle)]/55">
                          <td colSpan={colSpan} className="px-4 py-3">
                            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                              <span className="text-[11px] font-semibold text-[var(--text-muted)]">
                                {sec.name} 시총 상위 대표 종목 (S&amp;P 500 비중 기준)
                              </span>
                              <Link
                                to={`/screener?market=US&sector=${encodeURIComponent(sec.id)}`}
                                className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[var(--accent)] no-underline hover:underline"
                              >
                                <span>이 섹터 스크리너에서 보기</span>
                                <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                              </Link>
                            </div>
                            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                              {sec.topMembers.map((tm) => (
                                <Link
                                  key={tm.symbol}
                                  to={`/stock/${encodeURIComponent(tm.symbol)}`}
                                  onClick={() =>
                                    setCohort({
                                      label: `섹터 · ${sec.name}`,
                                      backTo: '/market?tab=themes',
                                      symbols: sec.topMembers!.map((item) => item.symbol),
                                    })
                                  }
                                  className="flex items-center justify-between gap-2 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-2 text-[12px] no-underline hover:border-[var(--accent)]"
                                >
                                  <div className="min-w-0">
                                    <div className="font-mono font-bold text-[var(--accent)]">{tm.symbol}</div>
                                    <div className="truncate text-[10.5px] text-[var(--text-muted)]">
                                      {tm.weightPct !== null ? `비중 ${tm.weightPct.toFixed(2)}%` : tm.name}
                                    </div>
                                  </div>
                                  <div className="text-right tabular">
                                    <SignedPctText value={tm.ret1d} decimals={1} className="block text-[11.5px] font-semibold" />
                                    <SignedPctText value={tm.ret5d} decimals={1} className="block text-[10px]" />
                                  </div>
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
      ) : null}
    </div>
  );
}
