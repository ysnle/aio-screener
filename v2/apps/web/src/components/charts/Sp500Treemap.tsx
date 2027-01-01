import { readableInk } from '@/lib/contrast';
import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowUpRight, Search, X, ZoomIn } from 'lucide-react';
import type { Sp500MapItem } from '@aio/contracts';
import { useResearchCohortStore } from '@/lib/research-cohort';
import { useUserUniverse } from '@/lib/user-universe';
import { useVaultStore } from '@/store/vault';
import { formatPrice, formatSignedPct } from '@/lib/format';
import { SignedPctText } from '../StatusBadge';

type MapHorizon = '1d' | '5d' | '20d' | '3m';

const HORIZON_SPECS: Readonly<Record<MapHorizon, { readonly label: string; readonly steps: readonly [number, number, number] }>> = {
  '1d': { label: '1일', steps: [0.5, 1.5, 3] },
  '5d': { label: '5일', steps: [1, 3, 6] },
  '20d': { label: '1개월', steps: [2, 6, 12] },
  '3m': { label: '3개월', steps: [4, 12, 25] },
};

const ISSUER_ALIAS: Readonly<Record<string, string>> = {
  GOOG: 'GOOGL',
  GOOGL: 'GOOGL',
  FOX: 'FOXA',
  FOXA: 'FOXA',
  NWS: 'NWSA',
  NWSA: 'NWSA',
};

function issuerKeyOf(item: Sp500MapItem): string {
  const sym = item.symbol.toUpperCase();
  if (ISSUER_ALIAS[sym]) return ISSUER_ALIAS[sym]!;
  const clean = item.name.toUpperCase().replace(/[.,]/g, ' ').replace(/\s+/g, ' ').trim();
  const base = clean.replace(/\s(CLASS|CL)\s[A-Z]$/, '');
  return base && base !== clean ? `name:${base}` : sym;
}

interface Rect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

interface WeightedItem<T> {
  readonly item: T;
  readonly value: number;
}

interface Placed<T> extends Rect {
  readonly item: T;
}

/**
 * Bruls, Huizing, van Wijk (2000) Squarified Treemap layout.
 * Keeps tile aspect ratios close to squares so Finviz-style market maps stay crisp across all 503 stocks.
 */
function squarify<T>(rawItems: readonly WeightedItem<T>[], rect: Rect): Placed<T>[] {
  const list = rawItems.filter((it) => it.value > 0).slice().sort((a, b) => b.value - a.value);
  const total = list.reduce((sum, it) => sum + it.value, 0);
  if (total <= 0 || rect.w <= 0 || rect.h <= 0 || list.length === 0) return [];

  const scale = (rect.w * rect.h) / total;
  const nodes = list.map((it) => ({ item: it.item, area: it.value * scale }));
  const out: Placed<T>[] = [];

  const worst = (row: typeof nodes, side: number): number => {
    let sum = 0;
    let max = 0;
    let min = Infinity;
    for (const n of row) {
      sum += n.area;
      if (n.area > max) max = n.area;
      if (n.area < min) min = n.area;
    }
    if (sum <= 0 || min <= 0 || side <= 0) return Infinity;
    const s2 = sum * sum;
    const w2 = side * side;
    return Math.max((w2 * max) / s2, s2 / (w2 * min));
  };

  const placeRow = (row: typeof nodes, free: Rect): Rect => {
    const sum = row.reduce((t, n) => t + n.area, 0);
    if (free.w >= free.h) {
      const width = free.h > 0 ? sum / free.h : 0;
      let y = free.y;
      for (const n of row) {
        const h = width > 0 ? n.area / width : 0;
        out.push({ item: n.item, x: free.x, y, w: width, h });
        y += h;
      }
      return { x: free.x + width, y: free.y, w: Math.max(0, free.w - width), h: free.h };
    }
    const height = free.w > 0 ? sum / free.w : 0;
    let x = free.x;
    for (const n of row) {
      const w = height > 0 ? n.area / height : 0;
      out.push({ item: n.item, x, y: free.y, w, h: height });
      x += w;
    }
    return { x: free.x, y: free.y + height, w: free.w, h: Math.max(0, free.h - height) };
  };

  let free: Rect = { ...rect };
  let row: typeof nodes = [];
  let i = 0;
  while (i < nodes.length) {
    const side = Math.min(free.w, free.h);
    const next = nodes[i]!;
    if (row.length === 0 || worst([...row, next], side) <= worst(row, side)) {
      row.push(next);
      i += 1;
    } else {
      free = placeRow(row, free);
      row = [];
    }
  }
  if (row.length > 0) placeRow(row, free);
  return out;
}

function tilePaletteColor(
  value: number | null,
  steps: readonly [number, number, number],
  dirPalette: 'kr' | 'us',
  theme: 'light' | 'dark',
): { bg: string; text: string } {
  if (value === null || !Number.isFinite(value)) {
    return { bg: theme === 'dark' ? '#1e2633' : '#cbd5e1', text: theme === 'dark' ? '#94a3b8' : '#334155' };
  }
  const abs = Math.abs(value);
  const upIsRed = dirPalette === 'kr';
  const isUp = value > 0;
  if (abs < steps[0] * 0.25) {
    return { bg: theme === 'dark' ? '#2c3544' : '#7b8794', text: theme === 'dark' ? '#ffffff' : '#000000' };
  }

  const level = abs >= steps[2] ? 3 : abs >= steps[1] ? 2 : abs >= steps[0] ? 1 : 0;
  const useRed = (isUp && upIsRed) || (!isUp && !upIsRed);
  const useGreen = isUp && !upIsRed;

  if (useRed) {
    const dark = ['#6e2b31', '#992b33', '#bf2833', '#dc2626'];
    const light = ['#e18d93', '#d45f67', '#be3640', '#9f1239'];
    const bg = (theme === 'dark' ? dark : light)[level]!;
    return { bg, text: readableInk(bg) };
  }
  if (useGreen) {
    const dark = ['#1f593b', '#1b7a48', '#158f4d', '#16a34a'];
    const light = ['#6fba8f', '#3ea168', '#1f7a4a', '#166534'];
    const bg = (theme === 'dark' ? dark : light)[level]!;
    return { bg, text: readableInk(bg) };
  }
  // Blue down (KR convention)
  const dark = ['#1e437a', '#1d56a8', '#1d66cc', '#2563eb'];
  const light = ['#76a2dc', '#4a7fd1', '#275eb8', '#1e40af'];
  const bg = (theme === 'dark' ? dark : light)[level]!;
    return { bg, text: readableInk(bg) };
}

interface Sp500TreemapProps {
  readonly items: readonly Sp500MapItem[];
  readonly asOf?: string;
}

export function Sp500Treemap({ items, asOf }: Sp500TreemapProps) {
  const navigate = useNavigate();
  const dirPalette = useVaultStore((s) => s.dirPalette);
  const theme = useVaultStore((s) => s.theme);
  const universe = useUserUniverse();
  const setCohort = useResearchCohortStore((s) => s.setCohort);

  const [horizon, setHorizon] = useState<MapHorizon>('1d');
  const [selectedSector, setSelectedSector] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [highlightMyOnly, setHighlightMyOnly] = useState(false);
  const [hovered, setHovered] = useState<Sp500MapItem | null>(null);

  const spec = HORIZON_SPECS[horizon];
  const valueOf = (it: Sp500MapItem): number | null => {
    if (horizon === '1d') return it.ret1d;
    if (horizon === '5d') return it.ret5d;
    if (horizon === '20d') return it.ret20d;
    return it.ret3m ?? null;
  };

  const has3m = useMemo(() => items.some((it) => it.ret3m !== null && it.ret3m !== undefined), [items]);
  const q = searchQuery.trim().toUpperCase();

  const sectors = useMemo(() => {
    const map = new Map<string, { sector: string; sectorKo: string; weight: number; rows: Sp500MapItem[] }>();
    for (const item of items) {
      const entry = map.get(item.sector) ?? {
        sector: item.sector,
        sectorKo: item.sectorKo,
        weight: 0,
        rows: [],
      };
      entry.weight += item.weightPct;
      entry.rows.push(item);
      map.set(item.sector, entry);
    }
    return Array.from(map.values())
      .map((s) => ({ ...s, rows: s.rows.slice().sort((a, b) => b.weightPct - a.weightPct) }))
      .sort((a, b) => b.weight - a.weight);
  }, [items]);

  const activeRows = useMemo(
    () => (selectedSector === 'ALL' ? items : items.filter((it) => it.sector === selectedSector)),
    [items, selectedSector],
  );

  // Period-start weighted return, equal-weight return, Top-10 issuer concentration gap, sector leader/laggard
  const analytics = useMemo(() => {
    const weightedRet = (rows: readonly Sp500MapItem[]): number | null => {
      let num = 0;
      let den = 0;
      for (const r of rows) {
        const ret = valueOf(r);
        if (ret === null || ret <= -100 || r.weightPct <= 0) continue;
        // Back out start-of-period weight so winners aren't double-counted on longer horizons.
        const w0 = horizon === '1d' ? r.weightPct : r.weightPct / (1 + ret / 100);
        num += w0 * ret;
        den += w0;
      }
      return den > 0 ? num / den : null;
    };

    const withRet = activeRows.filter((r) => valueOf(r) !== null);
    const up = withRet.filter((r) => (valueOf(r) ?? 0) > 0).length;
    const down = withRet.filter((r) => (valueOf(r) ?? 0) < 0).length;
    const capWeighted = weightedRet(activeRows);
    const equalWeighted =
      withRet.length > 0 ? withRet.reduce((s, r) => s + (valueOf(r) ?? 0), 0) / withRet.length : null;

    // Group share classes (GOOGL+GOOG, FOXA+FOX, NWSA+NWS) as single issuers for Top-10 check
    const issuers = new Map<string, { weight: number; rows: Sp500MapItem[] }>();
    for (const r of items) {
      const k = issuerKeyOf(r);
      const cur = issuers.get(k) ?? { weight: 0, rows: [] };
      cur.weight += r.weightPct;
      cur.rows.push(r);
      issuers.set(k, cur);
    }
    const sortedIssuers = Array.from(issuers.values()).sort((a, b) => b.weight - a.weight);
    const top10Set = new Set(sortedIssuers.slice(0, 10).flatMap((g) => g.rows.map((r) => r.symbol)));
    const top10Ret = weightedRet(items.filter((r) => top10Set.has(r.symbol)));
    const restRet = weightedRet(items.filter((r) => !top10Set.has(r.symbol)));
    const concentrationGap = top10Ret !== null && restRet !== null ? top10Ret - restRet : null;

    const sectorRets = sectors
      .map((s) => ({ sectorKo: s.sectorKo, ret: weightedRet(s.rows) }))
      .filter((x): x is { sectorKo: string; ret: number } => x.ret !== null)
      .sort((a, b) => b.ret - a.ret);

    // Period-start normalized contribution (bp) matching capWeighted denominator
    let contribDen = 0;
    const contribRaw: Array<{ symbol: string; ret: number; w0: number }> = [];
    for (const r of withRet) {
      const ret = valueOf(r)!;
      if (ret <= -100 || r.weightPct <= 0) continue;
      const w0 = horizon === '1d' ? r.weightPct : r.weightPct / (1 + ret / 100);
      contribDen += w0;
      contribRaw.push({ symbol: r.symbol, ret, w0 });
    }
    const contrib = contribRaw.map((c) => ({
      symbol: c.symbol,
      ret: c.ret,
      bp: contribDen > 0 ? (c.w0 / contribDen) * c.ret * 100 : 0,
    }));

    return {
      up,
      down,
      withRetCount: withRet.length,
      upPct: withRet.length > 0 ? Math.round((up / withRet.length) * 100) : 0,
      capWeighted,
      equalWeighted,
      top10Ret,
      restRet,
      concentrationGap,
      bestSector: sectorRets[0] ?? null,
      worstSector: sectorRets.at(-1) ?? null,
      topPos: contrib
        .filter((c) => c.bp > 0)
        .sort((a, b) => b.bp - a.bp)
        .slice(0, 3),
      topNeg: contrib
        .filter((c) => c.bp < 0)
        .sort((a, b) => a.bp - b.bp)
        .slice(0, 3),
    };
  }, [activeRows, horizon, items, sectors]);

  // Squarified layout using virtual 1200 x 620 coordinate space so aspect ratios match actual screen canvas
  const MAP_W = 1200;
  const MAP_H = 620;

  const laidOut = useMemo(() => {
    const groups = selectedSector === 'ALL' ? sectors : sectors.filter((s) => s.sector === selectedSector);
    const sectorBoxes = squarify(
      groups.map((g) => ({ item: g, value: g.weight })),
      { x: 0, y: 0, w: MAP_W, h: MAP_H },
    );

    return sectorBoxes.map((box) => {
      const headerH = box.h >= 72 && box.w >= 96 ? 22 : 0;
      const pad = 2;
      const inner: Rect = {
        x: box.x + pad,
        y: box.y + headerH + pad,
        w: Math.max(0, box.w - pad * 2),
        h: Math.max(0, box.h - headerH - pad * 2),
      };
      // Render ALL 503 constituents inside their sector box!
      const tiles = squarify(
        box.item.rows.map((r) => ({ item: r, value: Math.max(0.015, r.weightPct) })),
        inner,
      );
      const secRet = (() => {
        let num = 0;
        let den = 0;
        for (const r of box.item.rows) {
          const ret = valueOf(r);
          if (ret === null || ret <= -100) continue;
          const w0 = horizon === '1d' ? r.weightPct : r.weightPct / (1 + ret / 100);
          num += w0 * ret;
          den += w0;
        }
        return den > 0 ? num / den : null;
      })();
      return { box, headerH, secRet, tiles };
    });
  }, [horizon, sectors, selectedSector]);

  const matchCount = useMemo(() => {
    if (!q) return 0;
    return activeRows.filter(
      (r) => r.symbol.toUpperCase().includes(q) || r.name.toUpperCase().includes(q),
    ).length;
  }, [activeRows, q]);

  const myMapOverlap = useMemo(() => {
    let heldCount = 0;
    let watchedCount = 0;
    for (const r of activeRows) {
      const sym = r.symbol.toUpperCase();
      if (universe.heldMap.has(sym)) heldCount += 1;
      else if (universe.watchedSet.has(sym)) watchedCount += 1;
    }
    return { heldCount, watchedCount, total: heldCount + watchedCount };
  }, [activeRows, universe.heldMap, universe.watchedSet]);

  const openStockFromMap = (item: Sp500MapItem, sectorPeers: readonly Sp500MapItem[]) => {
    setCohort({
      label: `S&P 500 · ${item.sectorKo}`,
      backTo: '/market?tab=themes',
      symbols: sectorPeers.map((p) => p.symbol),
      focusSymbol: item.symbol,
    });
    navigate(`/stock/${encodeURIComponent(item.symbol)}`);
  };

  if (items.length === 0) return null;

  return (
    <section className="aio-card p-4 sm:p-5" aria-label="S&P 500 시장 지도">
      {/* Header + Controls */}
      <div className="mb-3 flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center rounded-[var(--radius-pill)] bg-[var(--accent-soft)] px-2 py-0.5 text-[10.5px] font-bold tracking-wide text-[var(--accent)]">
              S&amp;P 500 MAP
            </span>
            <h3 className="m-0 text-[16px] font-bold text-[var(--text-primary)]">
              S&amp;P 500 종목 지도 ({activeRows.length}종목)
            </h3>
            {asOf ? <span className="tabular text-[11px] text-[var(--text-muted)]">{asOf} 종가</span> : null}
          </div>

          {/* Executive concentration & spread reading */}
          <p className="m-0 text-[12.5px] leading-relaxed text-[var(--text-secondary)] tabular">
            {analytics.capWeighted !== null ? (
              <>
                가중 평균 <strong className="text-[var(--text-primary)]">{formatSignedPct(analytics.capWeighted)}</strong>
                {' · '}동일가중 <strong className="text-[var(--text-primary)]">{formatSignedPct(analytics.equalWeighted)}</strong>
                {' · '}상승 <strong className="text-dir-up">{analytics.up}</strong> / 하락{' '}
                <strong className="text-dir-down">{analytics.down}</strong> ({analytics.upPct}%)
                {selectedSector === 'ALL' && analytics.concentrationGap !== null ? (
                  <>
                    {' · '}상위 10개사{' '}
                    <strong className="text-[var(--text-primary)]">{formatSignedPct(analytics.top10Ret)}</strong>
                    {' '}vs 나머지{' '}
                    <strong className="text-[var(--text-primary)]">{formatSignedPct(analytics.restRet)}</strong>{' '}
                    <span className="text-[var(--text-muted)]">
                      ({analytics.concentrationGap > 0 ? '+' : ''}
                      {analytics.concentrationGap.toFixed(1)}%p)
                    </span>
                  </>
                ) : null}
              </>
            ) : (
              '선택한 기간의 수익률 자료를 불러오는 중입니다.'
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="종목 찾기"
              aria-label="지도 내 종목 검색"
              className="h-8 w-[140px] rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)] pl-8 pr-6 text-[12px] text-[var(--text-primary)]"
            />
            {searchQuery ? (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="검색 지우기"
                className="absolute right-1.5 top-1/2 -translate-y-1/2 cursor-pointer border-0 bg-transparent p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            ) : null}
          </div>

          <select
            value={selectedSector}
            onChange={(e) => setSelectedSector(e.target.value)}
            aria-label="S&P 500 섹터 필터"
            className="h-8 rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 text-[12px] font-medium text-[var(--text-primary)]"
          >
            <option value="ALL">전체 11개 섹터 ({items.length})</option>
            {sectors.map((s) => (
              <option key={s.sector} value={s.sector}>
                {s.sectorKo} ({s.weight.toFixed(1)}% · {s.rows.length})
              </option>
            ))}
          </select>

          {selectedSector !== 'ALL' ? (
            <Link
              to={`/screener?market=US&sector=${encodeURIComponent(selectedSector)}`}
              className="inline-flex h-8 items-center gap-1 rounded-[var(--radius-control)] border border-[var(--accent)] bg-[var(--accent-soft)] px-2.5 text-[11.5px] font-semibold text-[var(--accent)] no-underline hover:bg-[var(--accent)] hover:text-[var(--accent-ink)]"
            >
              <span>스크리너에서 보기</span>
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          ) : null}

          {myMapOverlap.total > 0 ? (
            <button
              type="button"
              aria-pressed={highlightMyOnly}
              onClick={() => setHighlightMyOnly((v) => !v)}
              className={`h-8 cursor-pointer rounded-[var(--radius-control)] border px-2.5 text-[11.5px] font-semibold ${
                highlightMyOnly
                  ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-ink)]'
                  : 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--accent)]'
              }`}
            >
              내 종목 강조 ({myMapOverlap.total})
            </button>
          ) : null}

          <div className="inline-flex overflow-hidden rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-0.5">
            {(['1d', '5d', '20d', '3m'] as const).map((h) => {
              const disabled = h === '3m' && !has3m;
              return (
                <button
                  key={h}
                  type="button"
                  disabled={disabled}
                  onClick={() => setHorizon(h)}
                  className={`cursor-pointer rounded-[6px] border-0 px-2.5 py-1 text-[11.5px] font-semibold disabled:cursor-not-allowed disabled:opacity-40 ${
                    horizon === h
                      ? 'bg-[var(--bg-surface)] text-[var(--accent)] shadow-xs'
                      : 'bg-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {HORIZON_SPECS[h].label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Contribution + Sector Extremes Bar */}
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-[var(--text-secondary)]">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          {analytics.bestSector && analytics.worstSector && selectedSector === 'ALL' ? (
            <span>
              최강 <strong className="text-[var(--text-primary)]">{analytics.bestSector.sectorKo}</strong>{' '}
              <span className="text-dir-up tabular">{formatSignedPct(analytics.bestSector.ret)}</span>
              {' · '}최약 <strong className="text-[var(--text-primary)]">{analytics.worstSector.sectorKo}</strong>{' '}
              <span className="text-dir-down tabular">{formatSignedPct(analytics.worstSector.ret)}</span>
            </span>
          ) : null}
          {analytics.topPos.length > 0 ? (
            <span className="flex flex-wrap items-center gap-1.5">
              <span className="text-[var(--text-muted)]">기여 상위:</span>
              {analytics.topPos.map((c) => (
                <button
                  key={c.symbol}
                  type="button"
                  onClick={() => navigate(`/stock/${encodeURIComponent(c.symbol)}`)}
                  className="cursor-pointer border-0 bg-transparent p-0 font-mono font-semibold text-dir-up hover:underline"
                >
                  {c.symbol}(+{c.bp.toFixed(0)}bp)
                </button>
              ))}
            </span>
          ) : null}
          {analytics.topNeg.length > 0 ? (
            <span className="flex flex-wrap items-center gap-1.5">
              <span className="text-[var(--text-muted)]">하위:</span>
              {analytics.topNeg.map((c) => (
                <button
                  key={c.symbol}
                  type="button"
                  onClick={() => navigate(`/stock/${encodeURIComponent(c.symbol)}`)}
                  className="cursor-pointer border-0 bg-transparent p-0 font-mono font-semibold text-dir-down hover:underline"
                >
                  {c.symbol}({c.bp.toFixed(0)}bp)
                </button>
              ))}
            </span>
          ) : null}
        </div>

        {/* Normalized period legend */}
        <div className="flex items-center gap-1 text-[10.5px] text-[var(--text-muted)] tabular">
          {q ? <span className="mr-2 font-semibold text-[var(--accent)]">검색 일치 {matchCount}종목</span> : null}
          <span>-{spec.steps[2]}%</span>
          {[-spec.steps[2], -spec.steps[1], 0, spec.steps[1], spec.steps[2]].map((v, idx) => (
            <span
              key={idx}
              className="inline-block h-2.5 w-3.5 rounded-[2px]"
              style={{ backgroundColor: tilePaletteColor(v, spec.steps, dirPalette, theme).bg }}
            />
          ))}
          <span>+{spec.steps[2]}%</span>
        </div>
      </div>

      {/* Squarified Full-Constituent Map */}
      <div
        className="relative aspect-[1200/620] min-h-[340px] w-full overflow-hidden rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-canvas)]"
        onMouseLeave={() => setHovered(null)}
      >
        {laidOut.map(({ box, headerH, secRet, tiles }) => {
          const leftPct = (box.x / MAP_W) * 100;
          const topPct = (box.y / MAP_H) * 100;
          const widthPct = (box.w / MAP_W) * 100;
          const heightPct = (box.h / MAP_H) * 100;

          return (
            <div
              key={box.item.sector}
              style={{ left: `${leftPct}%`, top: `${topPct}%`, width: `${widthPct}%`, height: `${heightPct}%` }}
              className="absolute box-border border border-[var(--border-strong)]/90 bg-[var(--bg-surface)]"
            >
              {headerH > 0 ? (
                <button
                  type="button"
                  onClick={() => setSelectedSector((prev) => (prev === box.item.sector ? 'ALL' : box.item.sector))}
                  className="absolute left-0 right-0 top-0 z-10 flex cursor-pointer items-center justify-between gap-1 overflow-hidden border-0 bg-[var(--bg-surface)]/95 px-1.5 text-left text-[10.5px] font-bold text-[var(--text-primary)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent)]"
                  style={{ height: `${(headerH / box.h) * 100}%` }}
                  title={`${box.item.sectorKo} (${box.item.rows.length}종목 · 비중 ${box.item.weight.toFixed(1)}%) — 클릭하여 확대/해제`}
                >
                  <span className="inline-flex min-w-0 items-center gap-1 truncate">
                    {box.w >= 175 ? <ZoomIn className="h-3 w-3 shrink-0 opacity-60" aria-hidden="true" /> : null}
                    <span className="truncate">{box.item.sectorKo}</span>
                    {box.w >= 115 ? (
                      <span className="tabular shrink-0 font-normal text-[var(--text-muted)]">
                        {secRet !== null ? formatSignedPct(secRet, 1) : ''}
                      </span>
                    ) : null}
                  </span>
                  {box.w >= 175 ? (
                    <span className="hidden shrink-0 font-normal text-[var(--text-muted)] sm:inline tabular">
                      {box.item.weight.toFixed(1)}%
                    </span>
                  ) : null}
                </button>
              ) : null}

              {tiles.map((t) => {
                const ret = valueOf(t.item);
                const col = tilePaletteColor(ret, spec.steps, dirPalette, theme);
                const symUpper = t.item.symbol.toUpperCase();
                const isHeld = universe.heldMap.has(symUpper);
                const isWatched = universe.watchedSet.has(symUpper);
                const isMine = isHeld || isWatched;
                const isMatch = q.length > 0 && (symUpper.includes(q) || t.item.name.toUpperCase().includes(q));
                const isDimmed = (q.length > 0 && !isMatch) || (highlightMyOnly && myMapOverlap.total > 0 && !isMine);
                const localLeft = ((t.x - box.x) / box.w) * 100;
                const localTop = ((t.y - box.y) / box.h) * 100;
                const localW = (t.w / box.w) * 100;
                const localH = (t.h / box.h) * 100;

                // Show label strictly when virtual tile size comfortably fits text without clipping
                const showTicker = t.w >= 34 && t.h >= 20;
                const showPct = t.w >= 46 && t.h >= 34;
                const showName = t.w >= 92 && t.h >= 60;
                const fontSize = t.w >= 110 && t.h >= 72 ? 16 : t.w >= 72 && t.h >= 46 ? 12.5 : t.w >= 48 && t.h >= 30 ? 10.5 : 9;

                return (
                  <button
                    key={t.item.symbol}
                    type="button"
                    onMouseEnter={() => setHovered(t.item)}
                    onFocus={() => setHovered(t.item)}
                    onClick={() => openStockFromMap(t.item, box.item.rows)}
                    style={{
                      left: `${localLeft}%`,
                      top: `${localTop}%`,
                      width: `${localW}%`,
                      height: `${localH}%`,
                      backgroundColor: col.bg,
                      color: col.text,
                      opacity: isDimmed ? 0.16 : 1,
                      filter: isDimmed ? 'grayscale(45%)' : undefined,
                    }}
                    className={`absolute box-border flex cursor-pointer flex-col items-center justify-center overflow-hidden border p-0 text-center duration-75 hover:z-20 hover:brightness-110 ${
                      isMatch
                        ? 'z-30 border-2 border-amber-300 ring-2 ring-amber-400/70'
                        : isHeld
                          ? 'z-10 border-[1.5px] border-cyan-200 ring-1 ring-inset ring-white/80'
                          : isWatched && highlightMyOnly
                            ? 'z-10 border-[1.5px] border-amber-200'
                            : 'border-black/25'
                    }`}
                    title={`${t.item.symbol} (${t.item.name})${isHeld ? ' · 보유중' : isWatched ? ' · 관심종목' : ''} · ${t.item.sectorKo} · 비중 ${t.item.weightPct.toFixed(2)}% · ${spec.label} ${ret !== null ? formatSignedPct(ret) : '—'}`}
                  >
                    {isMine && t.w >= 20 && t.h >= 16 ? (
                      <span
                        className={`pointer-events-none absolute right-1 top-1 h-1.5 w-1.5 rounded-full shadow-xs ${
                          isHeld ? 'bg-cyan-200 ring-1 ring-black/40' : 'bg-amber-300 ring-1 ring-black/40'
                        }`}
                        aria-hidden="true"
                      />
                    ) : null}
                    {showTicker ? (
                      <span
                        className="max-w-full truncate px-0.5 font-mono font-bold leading-tight"
                        style={{ fontSize: `${fontSize}px` }}
                      >
                        {t.item.symbol}
                      </span>
                    ) : null}
                    {showName ? (
                      <span className="max-w-full truncate px-1 text-[10px] leading-tight">
                        {t.item.name}
                      </span>
                    ) : null}
                    {showPct && ret !== null ? (
                      <span
                        className="tabular max-w-full truncate px-0.5 font-semibold leading-tight"
                        style={{ fontSize: `${Math.max(9, fontSize - 2)}px` }}
                      >
                        {formatSignedPct(ret, 1)}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          );
        })}
      </div>

      {/* Live Hover / Focus Detail Strip */}
      <div className="mt-2.5 flex min-h-[36px] flex-wrap items-center justify-between gap-2 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-1.5 text-[12px]">
        {hovered ? (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono font-bold text-[var(--text-primary)]">{hovered.symbol}</span>
              {universe.heldMap.has(hovered.symbol.toUpperCase()) ? (
                <span className="rounded bg-[var(--accent)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--accent-ink)]">
                  보유 {universe.heldMap.get(hovered.symbol.toUpperCase())!.qty.toLocaleString('en-US')}주
                </span>
              ) : universe.watchedSet.has(hovered.symbol.toUpperCase()) ? (
                <span className="rounded bg-[var(--status-warn-bg)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--status-warn)]">
                  관심
                </span>
              ) : null}
              <span className="font-medium text-[var(--text-secondary)]">{hovered.name}</span>
              <span className="rounded bg-[var(--bg-surface)] px-1.5 py-0.5 text-[10.5px] text-[var(--text-muted)]">
                {hovered.sectorKo}
              </span>
              <span className="tabular text-[var(--text-muted)]">비중 {hovered.weightPct.toFixed(2)}%</span>
            </div>
            <div className="flex flex-wrap items-center gap-3 tabular">
              <span className="font-semibold text-[var(--text-primary)]">{formatPrice(hovered.price, 'US')}</span>
              <span>
                1D <SignedPctText value={hovered.ret1d} decimals={2} />
              </span>
              <span>
                5D <SignedPctText value={hovered.ret5d} decimals={1} />
              </span>
              <span>
                1개월 <SignedPctText value={hovered.ret20d} decimals={1} />
              </span>
              {hovered.ret3m !== undefined && hovered.ret3m !== null ? (
                <span>
                  3M <SignedPctText value={hovered.ret3m} decimals={1} />
                </span>
              ) : null}
            </div>
          </>
        ) : (
          <span className="text-[11.5px] text-[var(--text-muted)]">
            섹터 헤더 클릭으로 확대/복귀 · 타일에 마우스를 올리면 상세 수익률 표시 · 클릭 시 종목 상세 화면으로 이동 ({items.length}개 전종목 배치)
          </span>
        )}
      </div>
    </section>
  );
}
