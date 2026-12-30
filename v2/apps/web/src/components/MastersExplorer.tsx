import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeftRight,
  Building2,
  Info,
  PieChart,
  Search,
  Sparkles,
} from 'lucide-react';
import { useMasterShard } from '@/data/hooks';
import { DataBoundary } from '@/components/DataBoundary';
import { SignedPctText, StatusBadge } from '@/components/StatusBadge';
import {
  decodeHtmlEntities,
  formatCompactMoney,
  formatFullDate,
} from '@/lib/format';
import { useResearchCohortStore } from '@/lib/research-cohort';
import { useUserUniverse } from '@/lib/user-universe';
import {
  actionBadgeTone,
  ConcentrationDonutSvg,
  getStyleGroup,
  getStyleMeta,
  normalizeShardHoldings,
  STYLE_GROUPS,
  type ManagerSort,
  type MasterSummary,
  type StyleGroupId,
} from './masters/masters-utils';
import { MastersComparePanel } from './masters/MastersComparePanel';
import { MastersHoldingsTable } from './masters/MastersHoldingsTable';

interface MastersExplorerProps {
  readonly snapshotId: string | null;
  readonly masters: readonly MasterSummary[];
  readonly selectedManagerId: string;
  readonly onSelectManager: (id: string) => void;
  readonly onAskAi?: (prompt: string) => void;
}

export function MastersExplorer({
  snapshotId,
  masters,
  selectedManagerId,
  onSelectManager,
  onAskAi,
}: MastersExplorerProps) {
  const [styleFilter, setStyleFilter] = useState<StyleGroupId>('all');
  const [managerSearch, setManagerSearch] = useState('');
  const [managerSort, setManagerSort] = useState<ManagerSort>('aum');
  const [compareMode, setCompareMode] = useState(false);
  const [compareManagerId, setCompareManagerId] = useState<string>('');
  const universe = useUserUniverse();
  const setCohort = useResearchCohortStore((s) => s.setCohort);

  const styleCounts = useMemo(() => {
    const counts: Record<StyleGroupId, number> = {
      all: masters.length,
      legend: 0,
      activist: 0,
      tech: 0,
      quant: 0,
      giant: 0,
    };
    for (const m of masters) {
      counts[getStyleGroup(m.id)] += 1;
    }
    return counts;
  }, [masters]);

  const filteredManagers = useMemo(() => {
    const q = managerSearch.trim().toLowerCase();
    const list = masters.filter((m) => {
      if (styleFilter !== 'all' && getStyleGroup(m.id) !== styleFilter) return false;
      if (!q) return true;
      return (
        decodeHtmlEntities(m.firm).toLowerCase().includes(q) ||
        decodeHtmlEntities(m.name).toLowerCase().includes(q)
      );
    });
    return [...list].sort((a, b) => {
      if (managerSort === 'focused') return a.holdingCount - b.holdingCount;
      if (managerSort === 'name') return decodeHtmlEntities(a.firm).localeCompare(decodeHtmlEntities(b.firm));
      return (b.totalValueUsd ?? 0) - (a.totalValueUsd ?? 0);
    });
  }, [managerSearch, managerSort, masters, styleFilter]);

  const selectedManager = useMemo(() => {
    return (
      filteredManagers.find((m) => m.id === selectedManagerId) ??
      filteredManagers[0] ??
      masters.find((m) => m.id === selectedManagerId) ??
      masters[0] ??
      null
    );
  }, [filteredManagers, masters, selectedManagerId]);

  const resolvedCompareManager = useMemo(() => {
    if (!compareMode) return null;
    if (compareManagerId && compareManagerId !== selectedManager?.id) {
      const found = masters.find((m) => m.id === compareManagerId);
      if (found) return found;
    }
    const preferredOrder = [
      'duquesne-family-office',
      'situational-awareness',
      'pershing-square',
      'berkshire-hathaway',
    ];
    for (const id of preferredOrder) {
      if (id !== selectedManager?.id) {
        const hit = masters.find((m) => m.id === id);
        if (hit) return hit;
      }
    }
    return masters.find((m) => m.id !== selectedManager?.id) ?? null;
  }, [compareManagerId, compareMode, masters, selectedManager?.id]);

  const primaryShard = useMasterShard(snapshotId, selectedManager ? selectedManager.shardPath : null);
  const compareShard = useMasterShard(
    compareMode ? snapshotId : null,
    compareMode && resolvedCompareManager ? resolvedCompareManager.shardPath : null,
  );

  const primaryRows = useMemo(
    () => normalizeShardHoldings(primaryShard.data, selectedManager?.totalValueUsd ?? null),
    [primaryShard.data, selectedManager?.totalValueUsd],
  );

  const portfolioStats = useMemo(() => {
    const top10 = primaryRows.slice(0, 10);
    const top5Pct = primaryRows.slice(0, 5).reduce((sum, r) => sum + (r.weightPct ?? 0), 0);
    const top6to10Pct = primaryRows.slice(5, 10).reduce((sum, r) => sum + (r.weightPct ?? 0), 0);
    const restPct = Math.max(0, 100 - top5Pct - top6to10Pct);

    let newCount = 0;
    let incCount = 0;
    let heldCount = 0;
    let redCount = 0;
    for (const r of primaryRows) {
      if (r.actionBucket === 'new') newCount += 1;
      else if (r.actionBucket === 'increased') incCount += 1;
      else if (r.actionBucket === 'held') heldCount += 1;
      else if (r.actionBucket === 'reduced') redCount += 1;
    }

    const concentrationLabel =
      top5Pct >= 60 ? '초집중 베팅형' : top5Pct >= 35 ? '핵심 집중형' : '광범위 분산형';
    const maxTopWeight = Math.max(...top10.map((r) => r.weightPct ?? 0), 1);
    const myOverlapCount = top10.filter((r) => {
      const sym = r.symbol?.toUpperCase();
      return Boolean(sym && (universe.heldMap.has(sym) || universe.watchedSet.has(sym)));
    }).length;

    return {
      top10,
      top5Pct,
      top6to10Pct,
      restPct,
      concentrationLabel,
      maxTopWeight,
      myOverlapCount,
      newCount,
      incCount,
      heldCount,
      redCount,
      trackedActionTotal: newCount + incCount + heldCount + redCount,
    };
  }, [primaryRows, universe.heldMap, universe.watchedSet]);

  const selectedStyle = selectedManager ? getStyleMeta(getStyleGroup(selectedManager.id)) : STYLE_GROUPS[1]!;

  return (
    <div className="flex flex-col gap-4">
      {/* 1. Style Explorer & Visual Manager Picker */}
      <section className="aio-card p-4 sm:p-5">
        <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Building2 className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
              <h2 className="m-0 text-[16px] font-bold text-[var(--text-primary)]">
                월가 대가·기관 13F 포트폴리오 탐색 ({masters.length}개 기관)
              </h2>
            </div>
            <p className="mt-1 mb-0 text-[12.5px] text-[var(--text-secondary)]">
              투자 성향별 그룹을 고르고 기관을 클릭하면 <strong>상위 10종목 비중 막대·집중도 도넛·분기 매매 변화</strong>와 두 기관의 <strong>공통 보유 종목</strong>을 한눈에 비교할 수 있습니다.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setCompareMode((v) => !v)}
            className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-[var(--radius-control)] border px-3 text-[12px] font-semibold transition-colors ${
              compareMode
                ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-ink)]'
                : 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--accent)] hover:text-[var(--accent)]'
            }`}
          >
            <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{compareMode ? '2기관 비교 켜짐' : '다른 대가와 비교'}</span>
          </button>
        </div>

        {/* Style group filter pills + search + sort */}
        <div className="mb-3 flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="투자 스타일 필터">
            {STYLE_GROUPS.map((g) => {
              const active = styleFilter === g.id;
              return (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => setStyleFilter(g.id)}
                  title={g.hint}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-[var(--radius-pill)] border px-2.5 py-1 text-[12px] font-semibold transition-colors ${
                    active
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]'
                  }`}
                >
                  {g.id !== 'all' ? (
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: g.color }}
                      aria-hidden="true"
                    />
                  ) : null}
                  <span>{g.label}</span>
                  <span className="tabular text-[11px] opacity-80">{styleCounts[g.id]}</span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[190px] flex-1 sm:w-[220px] sm:flex-none">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
              <input
                type="text"
                value={managerSearch}
                onChange={(e) => setManagerSearch(e.target.value)}
                placeholder="운용사·매니저 검색"
                aria-label="13F 운용사 검색"
                className="h-8 w-full rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)] pl-8 pr-2.5 text-[12px]"
              />
            </div>
            <select
              value={managerSort}
              onChange={(e) => setManagerSort(e.target.value as ManagerSort)}
              aria-label="운용사 정렬 기준"
              className="h-8 rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 text-[12px] font-medium text-[var(--text-primary)]"
            >
              <option value="aum">운용자산(AUM) 큰 순</option>
              <option value="focused">소수 종목 집중 순</option>
              <option value="name">기관명 가나다/ABC 순</option>
            </select>
          </div>
        </div>

        {/* Visual Manager Card Grid */}
        <div className="aio-scroll grid max-h-[210px] grid-cols-1 gap-2 overflow-y-auto pr-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filteredManagers.map((m) => {
            const isSelected = selectedManager?.id === m.id;
            const isCompared = compareMode && resolvedCompareManager?.id === m.id;
            const styleMeta = getStyleMeta(getStyleGroup(m.id));
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => onSelectManager(m.id)}
                className={`flex cursor-pointer flex-col justify-between gap-1.5 rounded-[var(--radius-control)] border p-2.5 text-left transition-all ${
                  isSelected
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)]/70 shadow-xs'
                    : isCompared
                      ? 'border-[#0d9488] bg-[#0d9488]/10'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-subtle)]/50 hover:border-[var(--border-strong)] hover:bg-[var(--bg-subtle)]'
                }`}
              >
                <div className="flex items-start justify-between gap-1.5">
                  <div className="min-w-0">
                    <div className="truncate text-[13px] font-bold text-[var(--text-primary)]">
                      {decodeHtmlEntities(m.firm)}
                    </div>
                    <div className="truncate text-[11.5px] text-[var(--text-secondary)]">
                      {decodeHtmlEntities(m.name)}
                    </div>
                  </div>
                  <span
                    className="mt-0.5 h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: styleMeta.color }}
                    title={styleMeta.label}
                  />
                </div>
                <div className="flex items-center justify-between gap-2 text-[11px] tabular text-[var(--text-muted)]">
                  <span className="font-semibold text-[var(--text-primary)]">
                    {formatCompactMoney(m.totalValueUsd, 'USD')}
                  </span>
                  <span>{m.holdingCount.toLocaleString('en-US')}종목</span>
                </div>
              </button>
            );
          })}
          {filteredManagers.length === 0 ? (
            <p className="col-span-full m-0 py-6 text-center text-[12.5px] text-[var(--text-muted)]">
              조건에 맞는 운용사가 없습니다.
            </p>
          ) : null}
        </div>
      </section>

      {/* Honest 45-Day SEC 13F Lag Banner */}
      <div className="flex items-start gap-2 rounded-[var(--radius-control)] border border-[var(--status-warn-border)] bg-[var(--status-warn-bg)] px-3.5 py-2.5 text-[12px] text-[var(--status-warn)]">
        <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <span>
          SEC 13F 보고서는 분기 말 기준 최대 <strong>45일 지연 공시</strong>되며 미국 상장 매수(Long) 지분만 포함합니다. 공매도·옵션(일부 풋/콜)·비상장·해외 직접 상장 주식은 제외되므로 현재 실제 보유와 다를 수 있습니다.
        </span>
      </div>

      {/* 2. Primary Manager Visual Dashboard */}
      <DataBoundary
        status={primaryShard.status}
        error={primaryShard.error}
        asOf={primaryShard.asOf}
        retry={primaryShard.retry}
        skeletonHeight={320}
      >
        {primaryShard.data && selectedManager ? (
          <div className="flex flex-col gap-4">
            {/* Hero Summary Strip */}
            <section className="aio-card flex flex-wrap items-center justify-between gap-3 p-4 sm:p-5">
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className="inline-flex items-center gap-1 rounded-[var(--radius-pill)] px-2 py-0.5 text-[11px] font-bold text-white"
                    style={{ backgroundColor: selectedStyle.color }}
                  >
                    {selectedStyle.label}
                  </span>
                  <StatusBadge tone="muted">{portfolioStats.concentrationLabel}</StatusBadge>
                  <span className="font-mono text-[11px] text-[var(--text-muted)]">
                    CIK {selectedManager.cik}
                  </span>
                </div>
                <h3 className="m-0 text-[20px] font-bold tracking-[-0.02em] text-[var(--text-primary)]">
                  {decodeHtmlEntities(selectedManager.firm)}{' '}
                  <span className="text-[14.5px] font-semibold text-[var(--text-secondary)]">
                    · {decodeHtmlEntities(selectedManager.name)}
                  </span>
                </h3>
              </div>

              <div className="flex flex-wrap items-center gap-4">
                <div className="flex items-center gap-4 text-[12.5px] tabular">
                  <div>
                    <div className="text-[11px] text-[var(--text-muted)]">13F 총 평가액</div>
                    <div className="text-[16px] font-bold text-[var(--text-primary)]">
                      {formatCompactMoney(selectedManager.totalValueUsd, 'USD')}
                    </div>
                  </div>
                  <div className="h-7 w-px bg-[var(--border-subtle)]" />
                  <div>
                    <div className="text-[11px] text-[var(--text-muted)]">보유 종목 수</div>
                    <div className="text-[16px] font-bold text-[var(--text-primary)]">
                      {selectedManager.holdingCount.toLocaleString('en-US')}개
                    </div>
                  </div>
                  <div className="h-7 w-px bg-[var(--border-subtle)]" />
                  <div>
                    <div className="text-[11px] text-[var(--text-muted)]">분기 기준일</div>
                    <div className="text-[14px] font-bold text-[var(--text-primary)]">
                      {formatFullDate(selectedManager.latestFilingDate)}
                    </div>
                  </div>
                </div>

                {onAskAi ? (
                  <button
                    type="button"
                    onClick={() => {
                      const top5 = portfolioStats.top10
                        .slice(0, 5)
                        .map((h) => `${h.symbol || h.name} ${(h.weightPct ?? 0).toFixed(1)}%`)
                        .join(', ');
                      onAskAi(
                        `${decodeHtmlEntities(selectedManager.firm)}(${decodeHtmlEntities(selectedManager.name)})의 최신 13F 상위 보유(${top5})가 보여주는 핵심 투자 베팅과 섹터 편중을 쉽게 해설해줘.`,
                      );
                    }}
                    className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-[var(--radius-control)] border border-[var(--accent)] bg-[var(--accent-soft)] px-3 text-[12px] font-semibold text-[var(--accent)] hover:bg-[var(--accent)] hover:text-[var(--accent-ink)]"
                  >
                    <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>포트폴리오 AI 해설</span>
                  </button>
                ) : null}
              </div>
            </section>

            {/* Visual Grid: Top-10 Horizontal Bar Chart + Concentration Donut & Action Breakdown */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              <section className="aio-card flex flex-col gap-3 p-4 sm:p-5 lg:col-span-7">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="m-0 text-[15px] font-bold text-[var(--text-primary)]">
                      핵심 상위 10종목 비중 차트
                    </h4>
                    {portfolioStats.myOverlapCount > 0 ? (
                      <StatusBadge tone="accent" className="px-2 py-0 text-[10.5px]">
                        내 종목과 {portfolioStats.myOverlapCount}건 일치
                      </StatusBadge>
                    ) : null}
                  </div>
                  <span className="tabular text-[11.5px] text-[var(--text-muted)]">
                    상위 10종목 합계 {(portfolioStats.top5Pct + portfolioStats.top6to10Pct).toFixed(1)}%
                  </span>
                </div>

                {portfolioStats.top10.length === 0 ? (
                  <p className="m-0 py-8 text-center text-[13px] text-[var(--text-muted)]">
                    표시할 상위 보유 종목이 없습니다.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {portfolioStats.top10.map((h) => {
                      const wt = h.weightPct ?? 0;
                      const barWidth = Math.max(4, Math.min(100, (wt / portfolioStats.maxTopWeight) * 100));
                      return (
                        <div key={`${h.rank}-${h.key}`} className="space-y-1">
                          <div className="flex items-center justify-between gap-2 text-[12.5px]">
                            <div className="flex min-w-0 items-center gap-2">
                              <span className="w-4 shrink-0 font-mono text-[11px] font-semibold text-[var(--text-muted)]">
                                {h.rank}
                              </span>
                              {h.symbol ? (
                                <Link
                                  to={`/stock/${encodeURIComponent(h.symbol)}`}
                                  onClick={() => {
                                    const syms = portfolioStats.top10
                                      .map((item) => item.symbol)
                                      .filter((s): s is string => Boolean(s));
                                    if (syms.length >= 2) {
                                      setCohort({
                                        label: `13F · ${decodeHtmlEntities(selectedManager.firm)}`,
                                        backTo: `/library?tab=masters&manager=${encodeURIComponent(selectedManager.id)}`,
                                        symbols: syms,
                                      });
                                    }
                                  }}
                                  className="shrink-0 rounded-[4px] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-1.5 py-0.5 font-mono text-[11.5px] font-bold text-[var(--accent)] no-underline hover:border-[var(--accent)]"
                                >
                                  {h.symbol}
                                </Link>
                              ) : (
                                <span className="shrink-0 rounded-[4px] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-1.5 py-0.5 font-mono text-[10.5px] text-[var(--text-muted)]">
                                  CUSIP
                                </span>
                              )}
                              {h.symbol && universe.heldMap.has(h.symbol.toUpperCase()) ? (
                                <span className="shrink-0 rounded bg-[var(--accent-soft)] px-1 py-0 text-[9.5px] font-bold text-[var(--accent)]">
                                  보유
                                </span>
                              ) : h.symbol && universe.watchedSet.has(h.symbol.toUpperCase()) ? (
                                <span className="shrink-0 rounded bg-[var(--status-warn-bg)] px-1 py-0 text-[9.5px] font-bold text-[var(--status-warn)]">
                                  관심
                                </span>
                              ) : null}
                              <span className="truncate font-medium text-[var(--text-primary)]">
                                {h.name}
                              </span>
                            </div>

                            <div className="flex shrink-0 items-center gap-2 tabular">
                              <span className="hidden text-[11.5px] text-[var(--text-muted)] sm:inline">
                                {formatCompactMoney(h.valueUsd, 'USD')}
                              </span>
                              <span className="w-[46px] text-right font-mono text-[12.5px] font-bold text-[var(--text-primary)]">
                                {wt.toFixed(1)}%
                              </span>
                              {h.actionLabel !== '—' ? (
                                <StatusBadge
                                  tone={actionBadgeTone(h.actionBucket)}
                                  className="w-[50px] justify-center px-1 py-0 text-[10.5px]"
                                >
                                  {h.actionLabel}
                                </StatusBadge>
                              ) : null}
                            </div>
                          </div>

                          <div className="flex items-center gap-2 pl-6">
                            <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                              <div
                                className="h-full rounded-full transition-all"
                                style={{
                                  width: `${barWidth}%`,
                                  backgroundColor:
                                    h.actionBucket === 'new'
                                      ? '#2563eb'
                                      : h.actionBucket === 'increased'
                                        ? '#0d9488'
                                        : h.actionBucket === 'reduced'
                                          ? '#d97706'
                                          : selectedStyle.color,
                                }}
                              />
                            </div>
                            <div className="w-[58px] shrink-0 text-right font-mono text-[11px]">
                              <SignedPctText value={h.changePct} decimals={1} />
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              <div className="flex flex-col gap-4 lg:col-span-5">
                <section className="aio-card flex flex-col gap-3 p-4 sm:p-5">
                  <div className="flex items-center gap-2">
                    <PieChart className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
                    <h4 className="m-0 text-[15px] font-bold text-[var(--text-primary)]">
                      포트폴리오 집중도 구조
                    </h4>
                  </div>

                  <div className="flex flex-col items-center gap-4 sm:flex-row">
                    <ConcentrationDonutSvg
                      top5Pct={portfolioStats.top5Pct}
                      top6to10Pct={portfolioStats.top6to10Pct}
                      restPct={portfolioStats.restPct}
                    />
                    <div className="flex-1 space-y-2 text-[12.5px]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5 text-[var(--text-secondary)]">
                          <span className="h-2.5 w-2.5 rounded-sm bg-[#2563eb]" />
                          상위 1~5종목
                        </span>
                        <strong className="tabular text-[var(--text-primary)]">
                          {portfolioStats.top5Pct.toFixed(1)}%
                        </strong>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5 text-[var(--text-secondary)]">
                          <span className="h-2.5 w-2.5 rounded-sm bg-[#0d9488]" />
                          상위 6~10종목
                        </span>
                        <strong className="tabular text-[var(--text-primary)]">
                          {portfolioStats.top6to10Pct.toFixed(1)}%
                        </strong>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5 text-[var(--text-secondary)]">
                          <span className="h-2.5 w-2.5 rounded-sm bg-[#94a3b8]" />
                          그 외 {Math.max(0, selectedManager.holdingCount - 10).toLocaleString('en-US')}종목
                        </span>
                        <strong className="tabular text-[var(--text-primary)]">
                          {portfolioStats.restPct.toFixed(1)}%
                        </strong>
                      </div>
                      <p className="mt-2 mb-0 rounded-[var(--radius-control)] bg-[var(--bg-subtle)] px-2.5 py-2 text-[11.5px] leading-snug text-[var(--text-secondary)]">
                        {portfolioStats.top5Pct >= 60
                          ? '상위 5개 종목에 자산의 60% 이상을 싣는 강한 확신형(고집중) 전략입니다.'
                          : portfolioStats.top5Pct >= 35
                            ? '핵심 종목에 무게를 두되 리스크를 분산하는 중집중 전략입니다.'
                            : '수백~수천 종목에 고르게 분산하는 인덱스·멀티전략형 구조입니다.'}
                      </p>
                    </div>
                  </div>
                </section>

                <section className="aio-card flex flex-1 flex-col justify-between gap-3 p-4 sm:p-5">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="m-0 text-[15px] font-bold text-[var(--text-primary)]">
                        분기 매매 활동 요약
                      </h4>
                      <span className="tabular text-[11.5px] text-[var(--text-muted)]">
                        변동 추적 {portfolioStats.trackedActionTotal}건
                      </span>
                    </div>
                    <p className="mt-1 mb-0 text-[12px] text-[var(--text-secondary)]">
                      직전 분기 대비 신규 편입·비중 확대·유지·축소 분포입니다.
                    </p>
                  </div>

                  {portfolioStats.trackedActionTotal > 0 ? (
                    <>
                      <div className="flex h-3.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                        {[
                          { count: portfolioStats.newCount, color: '#2563eb', label: '신규' },
                          { count: portfolioStats.incCount, color: '#0d9488', label: '확대' },
                          { count: portfolioStats.heldCount, color: '#94a3b8', label: '유지' },
                          { count: portfolioStats.redCount, color: '#d97706', label: '축소' },
                        ].map((seg) =>
                          seg.count > 0 ? (
                            <div
                              key={seg.label}
                              title={`${seg.label} ${seg.count}건`}
                              style={{
                                width: `${(seg.count / portfolioStats.trackedActionTotal) * 100}%`,
                                backgroundColor: seg.color,
                              }}
                            />
                          ) : null,
                        )}
                      </div>

                      <div className="grid grid-cols-4 gap-2 text-center tabular">
                        <div className="rounded-[var(--radius-control)] bg-[var(--bg-subtle)] p-2">
                          <div className="text-[11px] font-semibold text-[var(--accent)]">신규</div>
                          <div className="text-[16px] font-bold text-[var(--text-primary)]">
                            {portfolioStats.newCount}
                          </div>
                        </div>
                        <div className="rounded-[var(--radius-control)] bg-[var(--bg-subtle)] p-2">
                          <div className="text-[11px] font-semibold text-[var(--status-good)]">확대</div>
                          <div className="text-[16px] font-bold text-[var(--text-primary)]">
                            {portfolioStats.incCount}
                          </div>
                        </div>
                        <div className="rounded-[var(--radius-control)] bg-[var(--bg-subtle)] p-2">
                          <div className="text-[11px] font-semibold text-[var(--text-muted)]">유지</div>
                          <div className="text-[16px] font-bold text-[var(--text-primary)]">
                            {portfolioStats.heldCount}
                          </div>
                        </div>
                        <div className="rounded-[var(--radius-control)] bg-[var(--bg-subtle)] p-2">
                          <div className="text-[11px] font-semibold text-[var(--status-warn)]">축소</div>
                          <div className="text-[16px] font-bold text-[var(--text-primary)]">
                            {portfolioStats.redCount}
                          </div>
                        </div>
                      </div>
                    </>
                  ) : (
                    <p className="m-0 rounded-[var(--radius-control)] bg-[var(--bg-subtle)] px-3 py-2.5 text-[12px] text-[var(--text-muted)]">
                      이번 공시 샤드에는 직전 분기 대비 매매 변동 태그가 포함되지 않았습니다.
                    </p>
                  )}
                </section>
              </div>
            </div>

            {compareMode && resolvedCompareManager ? (
              <MastersComparePanel
                masters={masters}
                primaryManager={selectedManager}
                compareManager={resolvedCompareManager}
                primaryRows={primaryRows}
                primaryTop5Pct={portfolioStats.top5Pct}
                compareShard={compareShard}
                onChangeCompareManager={setCompareManagerId}
              />
            ) : null}

            <MastersHoldingsTable
              key={selectedManager.id}
              rows={primaryRows}
              maxTopWeight={portfolioStats.maxTopWeight}
            />
          </div>
        ) : null}
      </DataBoundary>
    </div>
  );
}
