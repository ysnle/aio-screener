import type { LibrarySnapshot } from '@aio/contracts';
import type { MasterShard } from '@/data/snapshot-client';
import { decodeHtmlEntities, MASTER_ACTION_KO } from '@/lib/format';

export type MasterSummary = LibrarySnapshot['masters'][number];
type HoldingRow = MasterShard['holdings'][number];

export type StyleGroupId = 'all' | 'legend' | 'activist' | 'tech' | 'quant' | 'giant';
export type ActionBucket = 'new' | 'increased' | 'held' | 'reduced' | 'unknown';
export type ActionFilter = 'all' | 'buy' | 'reduced' | 'held';
export type ManagerSort = 'aum' | 'focused' | 'name';

export const STYLE_GROUPS: readonly {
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

export function getStyleGroup(managerId: string): Exclude<StyleGroupId, 'all'> {
  return MANAGER_STYLE_MAP[managerId] ?? 'legend';
}

export function getStyleMeta(groupId: Exclude<StyleGroupId, 'all'>) {
  return STYLE_GROUPS.find((g) => g.id === groupId) ?? STYLE_GROUPS[1]!;
}

export interface NormalizedHolding {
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

export function normalizeShardHoldings(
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

export function actionBadgeTone(bucket: ActionBucket): 'accent' | 'good' | 'warn' | 'muted' {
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

export function ConcentrationDonutSvg({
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
