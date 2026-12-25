import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeftRight,
  Building2,
  Info,
  PieChart,
  Search,
  Sparkles,
  Users,
} from 'lucide-react';
import type { LibrarySnapshot } from '@aio/contracts';
import { useMasterShard } from '@/data/hooks';
import type { MasterShard } from '@/data/snapshot-client';
import { DataBoundary } from '@/components/DataBoundary';
import { SignedPctText, StatusBadge } from '@/components/StatusBadge';
import {
  decodeHtmlEntities,
  formatCompactMoney,
  formatFullDate,
  MASTER_ACTION_KO,
} from '@/lib/format';

type MasterSummary = LibrarySnapshot['masters'][number];
type HoldingRow = MasterShard['holdings'][number];

interface MastersExplorerProps {
  readonly snapshotId: string | null;
  readonly masters: readonly MasterSummary[];
  readonly selectedManagerId: string;
  readonly onSelectManager: (id: string) => void;
  readonly onAskAi?: (prompt: string) => void;
}

type StyleGroupId = 'all' | 'legend' | 'activist' | 'tech' | 'quant' | 'giant';
type ActionBucket = 'new' | 'increased' | 'held' | 'reduced' | 'unknown';
type ActionFilter = 'all' | 'buy' | 'reduced' | 'held';
type ManagerSort = 'aum' | 'focused' | 'name';

const STYLE_GROUPS: readonly {
  readonly id: StyleGroupId;
  readonly label: string;
  readonly color: string;
  readonly hint: string;
}[] = [
  { id: 'all', label: '전체', color: 'var(--accent)', hint: '전체 13F 공시 기관' },
  { id: 'legend', label: '전설·매크로', color: '#2563eb', hint: '가치·거시 장기 투자자' },
  { id: 'activist', label: '행동주의·집중', color: '#7c3aed', hint: '소수 종목 집중·지배구조' },
  { id: 'tech', label: '테크·성장·AI', color: '#0d9488', hint: 'AI·소프트웨어·성장주' },
  { id: 'quant', label: '퀀트·멀티', color: '#d97706', hint: '시스템·멀티전략 헤지펀드' },
  { id: 'giant', label: '초대형 패시브·은행', color: '#64748b', hint: '초대형 자산운용사·IB' },
];

const MANAGER_STYLE_MAP: Readonly<Record<string, Exclude<StyleGroupId, 'all'>>> = {
  // 초대형 패시브·은행
  'blackrock-inc': 'giant',
  'vanguard-group': 'giant',
  'state-street-investment-management': 'giant',
  'jpmorgan-chase': 'giant',
  'goldman-sachs-group': 'giant',
  citigroup: 'giant',
  'fidelity-fmr': 'giant',
  'capital-international-investors': 'giant',
  't-rowe-price': 'giant',
  'wellington-management': 'giant',
  'dimensional-fund-advisors': 'giant',
  // 전설·매크로
  'berkshire-hathaway': 'legend',
  'duquesne-family-office': 'legend',
  'bridgewater-associates': 'legend',
  'soros-fund-management': 'legend',
  'appaloosa-management': 'legend',
  'oaktree-capital-management': 'legend',
  'baupost-group': 'legend',
  'scion-asset-management': 'legend',
  'fisher-asset-management': 'legend',
  'harvard-management-company': 'legend',
  // 행동주의·집중
  'pershing-square': 'activist',
  'trian-fund-management': 'activist',
  'third-point': 'activist',
  'elliott-investment-management': 'activist',
  'starboard-value': 'activist',
  'valueact-holdings': 'activist',
  'tci-fund-management': 'activist',
  // 퀀트·멀티
  'citadel-advisors': 'quant',
  'millennium-management': 'quant',
  'renaissance-technologies': 'quant',
  'two-sigma-investments': 'quant',
  'tudor-investment': 'quant',
  // 테크·성장·AI
  'tiger-global-management': 'tech',
  'viking-global-investors': 'tech',
  'ark-investment-management': 'tech',
  'situational-awareness': 'tech',
  'mark-minervini': 'tech',
};

function getStyleGroup(managerId: string): Exclude<StyleGroupId, 'all'> {
  return MANAGER_STYLE_MAP[managerId] ?? 'legend';
}

function getStyleMeta(groupId: Exclude<StyleGroupId, 'all'>) {
  return STYLE_GROUPS.find((g) => g.id === groupId) ?? STYLE_GROUPS[1]!;
}

interface NormalizedHolding {
  readonly key: string;
  readonly rank: number;
  readonly symbol: string;
  readonly name: string;
  readonly cusip: string;
  readonly valueUsd: number | null;
  readonly weightPct: number | null;
  readonly changePct: number | null;
  readonly actionBucket: ActionBucket;
  readonly actionLabel: string;
}

function classifyAction(h: HoldingRow): { bucket: ActionBucket; label: string } {
  const raw = (h.action ?? h.activity ?? h.status ?? '').trim();
  const upper = raw.toUpperCase();

  if (upper === 'NEW' || raw === '신규' || raw.includes('신규')) {
    return { bucket: 'new', label: '신규' };
  }
  if (
    upper === 'ADDED' ||
    upper === 'INCREASED' ||
    raw === '확대' ||
    raw === '증액' ||
    raw === '추가' ||
    raw.includes('확대') ||
    raw.includes('증액')
  ) {
    return { bucket: 'increased', label: raw === '증액' ? '증액' : '확대' };
  }
  if (
    upper === 'REDUCED' ||
    upper === 'SOLD' ||
    raw === '축소' ||
    raw === '감액' ||
    raw === '매도' ||
    raw.includes('축소') ||
    raw.includes('매도')
  ) {
    return { bucket: 'reduced', label: upper === 'SOLD' || raw === '매도' ? '전량매도' : '축소' };
  }
  if (upper === 'HELD' || upper === 'UNCHANGED' || raw === '유지') {
    return { bucket: 'held', label: '유지' };
  }

  const chg = h.changePct ?? h.deltaPct ?? null;
  if (typeof chg === 'number' && Number.isFinite(chg)) {
    if (chg > 0.5) return { bucket: 'increased', label: '확대' };
    if (chg < -0.5) return { bucket: 'reduced', label: '축소' };
    return { bucket: 'held', label: '유지' };
  }

  const mapped = MASTER_ACTION_KO[upper];
  if (mapped) return { bucket: 'unknown', label: mapped };
  return { bucket: 'unknown', label: raw || '—' };
}

function normalizeShardHoldings(
  shard: MasterShard | null,
  fallbackTotalUsd: number | null,
): readonly NormalizedHolding[] {
  if (!shard) return [];
  const rawRows = shard.holdings.length > 0 ? shard.holdings : (shard.topHoldings ?? []);
  const totalUsd = shard.totalValueUsd ?? fallbackTotalUsd ?? null;

  return rawRows.map((h, i) => {
    const symbol = (h.symbol ?? h.ticker ?? '').trim().toUpperCase();
    const cusip = (h.cusip ?? '').trim().toUpperCase();
    const name = decodeHtmlEntities(h.name ?? h.issuer ?? '—');
    const valueUsd = h.valueUsd ?? h.value ?? null;
    const weightPct =
      h.weightPct ??
      h.weight ??
      (valueUsd !== null && totalUsd !== null && totalUsd > 0 ? (valueUsd / totalUsd) * 100 : null);
    const changePct = h.changePct ?? h.deltaPct ?? null;
    const { bucket, label } = classifyAction(h);
    const key = symbol || cusip || name.toUpperCase();

    return {
      key,
      rank: h.rank ?? i + 1,
      symbol,
      name,
      cusip,
      valueUsd,
      weightPct,
      changePct,
      actionBucket: bucket,
      actionLabel: label,
    };
  });
}

function actionBadgeTone(bucket: ActionBucket): 'accent' | 'good' | 'warn' | 'muted' {
  switch (bucket) {
    case 'new':
      return 'accent';
    case 'increased':
      return 'good';
    case 'reduced':
      return 'warn';
    default:
      return 'muted';
  }
}

function ConcentrationDonutSvg({
  top5Pct,
  top6to10Pct,
  restPct,
}: {
  readonly top5Pct: number;
  readonly top6to10Pct: number;
  readonly restPct: number;
}) {
  const r = 46;
  const cx = 62;
  const cy = 62;
  const circ = 2 * Math.PI * r;

  const segments = [
    { label: 'Top 5', pct: Math.max(0, Math.min(100, top5Pct)), color: '#2563eb' },
    { label: 'Top 6~10', pct: Math.max(0, Math.min(100 - top5Pct, top6to10Pct)), color: '#0d9488' },
    { label: '기타', pct: Math.max(0, restPct), color: '#94a3b8' },
  ];

  let offset = 0;

  return (
    <svg
      viewBox="0 0 124 124"
      className="h-[118px] w-[118px] shrink-0"
      role="img"
      aria-label={`상위 5종목 집중도 ${top5Pct.toFixed(1)}%, 상위 6~10종목 ${top6to10Pct.toFixed(1)}%, 기타 ${restPct.toFixed(1)}%`}
    >
      <circle cx={cx} cy={cy} r={r} fill="none" stroke="var(--bg-subtle)" strokeWidth={14} />
      {segments.map((seg) => {
        if (seg.pct <= 0.1) return null;
        const len = (seg.pct / 100) * circ;
        const dashOffset = -offset;
        offset += len;
        return (
          <circle
            key={seg.label}
            cx={cx}
            cy={cy}
            r={r}
            fill="none"
            stroke={seg.color}
            strokeWidth={14}
            strokeDasharray={`${len} ${circ - len}`}
            strokeDashoffset={dashOffset}
            transform={`rotate(-90 ${cx} ${cy})`}
          />
        );
      })}
      <text
        x={cx}
        y={cy - 4}
        textAnchor="middle"
        className="fill-[var(--text-primary)] font-mono text-[15px] font-bold"
      >
        {top5Pct.toFixed(0)}%
      </text>
      <text
        x={cx}
        y={cy + 13}
        textAnchor="middle"
        className="fill-[var(--text-muted)] text-[9.5px] font-semibold"
      >
        Top 5 집중도
      </text>
    </svg>
  );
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
  const [holdingSearch, setHoldingSearch] = useState('');
  const [actionFilter, setActionFilter] = useState<ActionFilter>('all');
  const [showAllRows, setShowAllRows] = useState(false);

  // Side-by-side comparison mode
  const [compareMode, setCompareMode] = useState(false);
  const [compareManagerId, setCompareManagerId] = useState<string>('');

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
      const g = getStyleGroup(m.id);
      counts[g] += 1;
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
    // Default smart peer: Druckenmiller, or Situational Awareness if Druckenmiller is selected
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

  const compareRows = useMemo(
    () => normalizeShardHoldings(compareShard.data, resolvedCompareManager?.totalValueUsd ?? null),
    [compareShard.data, resolvedCompareManager?.totalValueUsd],
  );

  // Concentration & action stats for primary manager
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

    return {
      top10,
      top5Pct,
      top6to10Pct,
      restPct,
      concentrationLabel,
      maxTopWeight,
      newCount,
      incCount,
      heldCount,
      redCount,
      trackedActionTotal: newCount + incCount + heldCount + redCount,
    };
  }, [primaryRows]);

  // Overlap calculation for 2-manager comparison
  const comparisonOverlap = useMemo(() => {
    if (!compareMode || primaryRows.length === 0 || compareRows.length === 0) {
      return { overlaps: [], compareTop5Pct: 0 };
    }
    // Aggregate by normalized key (handles multiple share classes / entries cleanly)
    const mapB = new Map<string, { row: NormalizedHolding; totalWeight: number }>();
    for (const r of compareRows) {
      const prev = mapB.get(r.key);
      if (prev) {
        mapB.set(r.key, { row: prev.row, totalWeight: prev.totalWeight + (r.weightPct ?? 0) });
      } else {
        mapB.set(r.key, { row: r, totalWeight: r.weightPct ?? 0 });
      }
    }

    const seen = new Set<string>();
    const overlaps: {
      readonly key: string;
      readonly symbol: string;
      readonly name: string;
      readonly weightA: number;
      readonly weightB: number;
      readonly actionA: string;
      readonly actionB: string;
    }[] = [];

    for (const rA of primaryRows) {
      if (seen.has(rA.key)) continue;
      const matchB = mapB.get(rA.key);
      if (matchB) {
        seen.add(rA.key);
        const totalWeightA = primaryRows
          .filter((x) => x.key === rA.key)
          .reduce((s, x) => s + (x.weightPct ?? 0), 0);
        overlaps.push({
          key: rA.key,
          symbol: rA.symbol || matchB.row.symbol,
          name: rA.name,
          weightA: totalWeightA,
          weightB: matchB.totalWeight,
          actionA: rA.actionLabel,
          actionB: matchB.row.actionLabel,
        });
      }
    }

    overlaps.sort((a, b) => b.weightA + b.weightB - (a.weightA + a.weightB));
    const compareTop5Pct = compareRows.slice(0, 5).reduce((s, r) => s + (r.weightPct ?? 0), 0);
    return { overlaps, compareTop5Pct };
  }, [compareMode, compareRows, primaryRows]);

  // Filtered full holdings table
  const filteredHoldings = useMemo(() => {
    const q = holdingSearch.trim().toLowerCase();
    return primaryRows.filter((r) => {
      if (actionFilter === 'buy' && r.actionBucket !== 'new' && r.actionBucket !== 'increased') return false;
      if (actionFilter === 'reduced' && r.actionBucket !== 'reduced') return false;
      if (actionFilter === 'held' && r.actionBucket !== 'held') return false;
      if (!q) return true;
      return (
        r.symbol.toLowerCase().includes(q) ||
        r.name.toLowerCase().includes(q) ||
        r.cusip.toLowerCase().includes(q)
      );
    });
  }, [actionFilter, holdingSearch, primaryRows]);

  const displayedHoldings = showAllRows ? filteredHoldings : filteredHoldings.slice(0, 40);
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
                onClick={() => {
                  onSelectManager(m.id);
                  setShowAllRows(false);
                  setHoldingSearch('');
                  setActionFilter('all');
                }}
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
              {/* Left: WOLF-Style Top 10 Horizontal Weight Bar Chart */}
              <section className="aio-card flex flex-col gap-3 p-4 sm:p-5 lg:col-span-7">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h4 className="m-0 text-[15px] font-bold text-[var(--text-primary)]">
                    핵심 상위 10종목 비중 차트
                  </h4>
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
                                  className="shrink-0 rounded-[4px] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-1.5 py-0.5 font-mono text-[11.5px] font-bold text-[var(--accent)] no-underline hover:border-[var(--accent)]"
                                >
                                  {h.symbol}
                                </Link>
                              ) : (
                                <span className="shrink-0 rounded-[4px] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-1.5 py-0.5 font-mono text-[10.5px] text-[var(--text-muted)]">
                                  CUSIP
                                </span>
                              )}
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

              {/* Right: Concentration Donut + Quarterly Activity Stacked Bar */}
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

            {/* 3. Side-by-Side 2-Manager Comparison Panel */}
            {compareMode && resolvedCompareManager ? (
              <section className="aio-card border-2 border-[var(--accent)]/40 p-4 sm:p-5">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <Users className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
                    <h4 className="m-0 text-[15px] font-bold text-[var(--text-primary)]">
                      두 대가의 공통 보유 종목 비교
                    </h4>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[12px] font-semibold text-[var(--text-secondary)]">비교 대상:</span>
                    <select
                      value={resolvedCompareManager.id}
                      onChange={(e) => setCompareManagerId(e.target.value)}
                      aria-label="비교할 두 번째 운용사 선택"
                      className="h-8 max-w-[300px] rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 text-[12.5px] font-semibold text-[var(--text-primary)]"
                    >
                      {masters
                        .filter((m) => m.id !== selectedManager.id)
                        .map((m) => (
                          <option key={m.id} value={m.id}>
                            {decodeHtmlEntities(m.firm)} — {decodeHtmlEntities(m.name)}
                          </option>
                        ))}
                    </select>
                  </div>
                </div>

                {/* Paired KPI comparison strip */}
                <div className="mb-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <div className="rounded-[var(--radius-control)] border border-[var(--accent)]/35 bg-[var(--accent-soft)]/50 p-3">
                    <div className="text-[11px] font-bold text-[var(--accent)]">기준 기관 A</div>
                    <div className="text-[14px] font-bold text-[var(--text-primary)]">
                      {decodeHtmlEntities(selectedManager.firm)}
                    </div>
                    <div className="mt-1 flex flex-wrap gap-3 text-[12px] tabular text-[var(--text-secondary)]">
                      <span>AUM {formatCompactMoney(selectedManager.totalValueUsd, 'USD')}</span>
                      <span>{selectedManager.holdingCount.toLocaleString('en-US')}종목</span>
                      <span>Top 5 {portfolioStats.top5Pct.toFixed(1)}%</span>
                    </div>
                  </div>
                  <div className="rounded-[var(--radius-control)] border border-[var(--status-good)]/35 bg-[var(--status-good-bg)]/50 p-3">
                    <div className="text-[11px] font-bold text-[var(--status-good)]">비교 기관 B</div>
                    <div className="text-[14px] font-bold text-[var(--text-primary)]">
                      {decodeHtmlEntities(resolvedCompareManager.firm)}
                    </div>
                    <div className="mt-1 flex flex-wrap gap-3 text-[12px] tabular text-[var(--text-secondary)]">
                      <span>AUM {formatCompactMoney(resolvedCompareManager.totalValueUsd, 'USD')}</span>
                      <span>{resolvedCompareManager.holdingCount.toLocaleString('en-US')}종목</span>
                      <span>
                        Top 5 {compareShard.status === 'ready' ? `${comparisonOverlap.compareTop5Pct.toFixed(1)}%` : '…'}
                      </span>
                    </div>
                  </div>
                </div>

                <DataBoundary
                  status={compareShard.status}
                  error={compareShard.error}
                  asOf={compareShard.asOf}
                  retry={compareShard.retry}
                  skeletonHeight={120}
                >
                  {comparisonOverlap.overlaps.length === 0 ? (
                    <p className="m-0 rounded-[var(--radius-control)] bg-[var(--bg-subtle)] px-3.5 py-4 text-center text-[12.5px] text-[var(--text-secondary)]">
                      공개된 상위 보유 범위에서 두 기관이 공통으로 보유한 종목이 없습니다 — 서로 다른 섹터·스타일에 집중하고 있습니다.
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      <div className="text-[12px] font-semibold text-[var(--text-secondary)]">
                        공통 보유 종목 <strong className="text-[var(--text-primary)]">{comparisonOverlap.overlaps.length}개</strong> 발견 (합산 비중 순)
                      </div>
                      <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
                        {comparisonOverlap.overlaps.slice(0, 12).map((ov) => {
                          const scaleMax = Math.max(ov.weightA, ov.weightB, 5);
                          return (
                            <div
                              key={ov.key}
                              className="rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/60 p-3"
                            >
                              <div className="mb-2 flex items-center justify-between gap-2">
                                <div className="flex min-w-0 items-center gap-1.5">
                                  {ov.symbol ? (
                                    <Link
                                      to={`/stock/${encodeURIComponent(ov.symbol)}`}
                                      className="font-mono text-[12.5px] font-bold text-[var(--accent)] no-underline hover:underline"
                                    >
                                      {ov.symbol}
                                    </Link>
                                  ) : null}
                                  <span className="truncate text-[12px] font-medium text-[var(--text-primary)]">
                                    {ov.name}
                                  </span>
                                </div>
                              </div>
                              <div className="space-y-1.5 text-[11.5px] tabular">
                                <div className="flex items-center gap-2">
                                  <span className="w-6 shrink-0 font-bold text-[var(--accent)]">A</span>
                                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-[var(--bg-surface)]">
                                    <div
                                      className="h-full rounded-full bg-[#2563eb]"
                                      style={{ width: `${Math.max(4, (ov.weightA / scaleMax) * 100)}%` }}
                                    />
                                  </div>
                                  <span className="w-[44px] text-right font-mono font-semibold text-[var(--text-primary)]">
                                    {ov.weightA.toFixed(1)}%
                                  </span>
                                </div>
                                <div className="flex items-center gap-2">
                                  <span className="w-6 shrink-0 font-bold text-[var(--status-good)]">B</span>
                                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-[var(--bg-surface)]">
                                    <div
                                      className="h-full rounded-full bg-[#0d9488]"
                                      style={{ width: `${Math.max(4, (ov.weightB / scaleMax) * 100)}%` }}
                                    />
                                  </div>
                                  <span className="w-[44px] text-right font-mono font-semibold text-[var(--text-primary)]">
                                    {ov.weightB.toFixed(1)}%
                                  </span>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </DataBoundary>
              </section>
            ) : null}

            {/* 4. Searchable & Action-Filterable Full Holdings Table */}
            <section className="aio-card p-4 sm:p-5">
              <div className="mb-3 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-baseline gap-2">
                  <h4 className="m-0 text-[15px] font-bold text-[var(--text-primary)]">
                    전체 공시 보유 종목 표 ({filteredHoldings.length}건)
                  </h4>
                  <span className="tabular text-[11.5px] text-[var(--text-muted)]">
                    샤드 수록 {primaryRows.length}건
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center gap-1" role="group" aria-label="매매 변동 필터">
                    {(
                      [
                        ['all', '전체'],
                        ['buy', '신규·확대'],
                        ['reduced', '축소'],
                        ['held', '유지'],
                      ] as const
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setActionFilter(id)}
                        className={`cursor-pointer rounded-[var(--radius-pill)] border px-2.5 py-0.5 text-[11.5px] font-semibold ${
                          actionFilter === id
                            ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  <div className="relative w-[190px]">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
                    <input
                      type="text"
                      value={holdingSearch}
                      onChange={(e) => setHoldingSearch(e.target.value)}
                      placeholder="티커·종목명 검색"
                      aria-label="보유 종목 검색"
                      className="h-8 w-full rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)] pl-8 pr-2.5 text-[12px]"
                    />
                  </div>
                </div>
              </div>

              {displayedHoldings.length === 0 ? (
                <p className="m-0 py-6 text-center text-[13px] text-[var(--text-secondary)]">
                  필터 조건에 맞는 보유 종목이 없습니다.
                </p>
              ) : (
                <>
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[660px] border-collapse text-[13px] tabular">
                      <thead>
                        <tr className="border-b border-[var(--border-subtle)] text-left text-[12px] text-[var(--text-secondary)]">
                          <th className="whitespace-nowrap py-2 pr-2 font-semibold">#</th>
                          <th className="whitespace-nowrap px-2 py-2 font-semibold">종목</th>
                          <th className="whitespace-nowrap px-2 py-2 font-semibold">발행사</th>
                          <th className="whitespace-nowrap px-2 py-2 text-right font-semibold">평가액 (USD)</th>
                          <th className="whitespace-nowrap px-2 py-2 text-right font-semibold">비중</th>
                          <th className="whitespace-nowrap px-2 py-2 text-right font-semibold">전기 대비</th>
                          <th className="whitespace-nowrap pl-2 py-2 text-right font-semibold">변동 구분</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--border-subtle)]">
                        {displayedHoldings.map((h, i) => {
                          const wt = h.weightPct ?? 0;
                          return (
                            <tr key={`${h.rank}-${h.key}-${i}`} className="hover:bg-[var(--bg-subtle)]">
                              <td className="py-2 pr-2 font-mono text-[11.5px] text-[var(--text-muted)]">
                                {h.rank}
                              </td>
                              <td className="px-2 py-2 font-mono font-bold">
                                {h.symbol ? (
                                  <Link
                                    to={`/stock/${encodeURIComponent(h.symbol)}`}
                                    className="text-[var(--accent)] no-underline hover:underline"
                                  >
                                    {h.symbol}
                                  </Link>
                                ) : (
                                  <span className="text-[var(--text-muted)]">—</span>
                                )}
                              </td>
                              <td className="max-w-[260px] truncate px-2 py-2 text-[var(--text-primary)]">
                                {h.name}
                              </td>
                              <td className="px-2 py-2 text-right font-medium">
                                {formatCompactMoney(h.valueUsd, 'USD')}
                              </td>
                              <td className="px-2 py-2 text-right">
                                <div className="inline-flex items-center justify-end gap-2">
                                  <div className="hidden h-1.5 w-14 overflow-hidden rounded-full bg-[var(--bg-subtle)] sm:block">
                                    <div
                                      className="h-full rounded-full bg-[var(--accent)]"
                                      style={{
                                        width: `${Math.min(100, (wt / portfolioStats.maxTopWeight) * 100)}%`,
                                      }}
                                    />
                                  </div>
                                  <span className="w-[46px] text-right text-[var(--text-secondary)]">
                                    {h.weightPct !== null ? `${h.weightPct.toFixed(2)}%` : '—'}
                                  </span>
                                </div>
                              </td>
                              <td className="px-2 py-2 text-right">
                                <SignedPctText value={h.changePct} decimals={1} />
                              </td>
                              <td className="pl-2 py-2 text-right">
                                {h.actionLabel !== '—' ? (
                                  <StatusBadge
                                    tone={actionBadgeTone(h.actionBucket)}
                                    className="px-1.5 py-0 text-[11px]"
                                  >
                                    {h.actionLabel}
                                  </StatusBadge>
                                ) : (
                                  <span className="text-[12px] text-[var(--text-muted)]">—</span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                  {filteredHoldings.length > 40 ? (
                    <div className="mt-3 text-center">
                      <button
                        type="button"
                        onClick={() => setShowAllRows((v) => !v)}
                        className="cursor-pointer rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 py-1.5 text-[12px] font-semibold text-[var(--text-primary)] hover:border-[var(--accent)] hover:text-[var(--accent)]"
                      >
                        {showAllRows
                          ? '상위 40건만 접기'
                          : `나머지 ${filteredHoldings.length - 40}건 모두 보기`}
                      </button>
                    </div>
                  ) : null}
                </>
              )}
            </section>
          </div>
        ) : null}
      </DataBoundary>
    </div>
  );
}
