import { readableInk } from '@/lib/contrast';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  Layers,
  RefreshCw,
  Sparkles,
  Zap,
} from 'lucide-react';
import type { AiEcosystemAtlas as AiEcoData } from '@aio/contracts';
import { StatusBadge } from './StatusBadge';

interface AiEcosystemAtlasProps {
  readonly eco: AiEcoData | undefined;
  readonly onAskAi?: (prompt: string) => void;
}

type EcoTab = 'value-chain' | 'datacenter' | 'capital';

const CAPEX_COLORS = ['#2563eb', '#d97706', '#0d9488', '#7c3aed', '#64748b'] as const;

const LAYER_COLORS: Readonly<Record<number, string>> = {
  7: '#7c3aed',
  6: '#6366f1',
  5: '#2563eb',
  4: '#d97706',
  3: '#0891b2',
  2: '#0d9488',
  1: '#475569',
};

const QUICK_GUIDE_STEPS = [
  { step: '1. 땅·전기·장비', layers: 'L1 · L4', desc: '발전소·변압기(L4)와 노광·식각 장비(L1)로 공장을 돌립니다.', color: '#d97706' },
  { step: '2. AI 칩·메모리', layers: 'L2', desc: '파운드리에서 GPU·ASIC·HBM 메모리를 제조합니다.', color: '#0d9488' },
  { step: '3. 초고속 연결', layers: 'L3 · L5', desc: '광통신·스위치(L3)로 수만 개 칩을 묶어 클라우드(L5)를 구축합니다.', color: '#2563eb' },
  { step: '4. 모델·앱 수익화', layers: 'L6 · L7', desc: '파운데이션 모델(L6)과 기업용·소비자 앱(L7)에서 최종 매출이 발생합니다.', color: '#7c3aed' },
] as const;

function CapexDonutSvg({
  layers,
  activeId,
  onSelect,
}: {
  readonly layers: readonly { readonly id: string; readonly label: string; readonly share: number; readonly parts: string }[];
  readonly activeId: string;
  readonly onSelect: (id: string) => void;
}) {
  const R = 64;
  const CX = 90;
  const CY = 90;
  const C = 2 * Math.PI * R;
  let acc = 0;

  return (
    <svg viewBox="0 0 180 180" className="h-[180px] w-[180px] shrink-0" role="img" aria-label="AI 설비투자 100달러 분배 도넛 차트">
      <circle cx={CX} cy={CY} r={R} fill="none" stroke="var(--bg-subtle)" strokeWidth={24} />
      {layers.map((l, idx) => {
        const frac = Math.max(0, l.share) / 100;
        const dash = frac * C;
        const offset = -acc * C;
        acc += frac;
        const isSelected = activeId === l.id;
        return (
          <circle
            key={l.id}
            cx={CX}
            cy={CY}
            r={R}
            fill="none"
            stroke={CAPEX_COLORS[idx % CAPEX_COLORS.length]}
            strokeWidth={isSelected ? 28 : 22}
            strokeDasharray={`${Math.max(1, dash - 1.5)} ${C}`}
            strokeDashoffset={offset}
            transform={`rotate(-90 ${CX} ${CY})`}
            className="cursor-pointer transition-all"
            onClick={() => onSelect(l.id)}
          >
            <title>{`${l.label}: $${l.share} (${l.parts})`}</title>
          </circle>
        );
      })}
      <text x={CX} y={CY - 5} textAnchor="middle" className="fill-[var(--text-primary)] text-[18px] font-bold tabular">
        $100
      </text>
      <text x={CX} y={CY + 13} textAnchor="middle" className="fill-[var(--text-muted)] text-[10px] font-medium">
        AI CapEx 분배
      </text>
    </svg>
  );
}

export function AiEcosystemAtlas({ eco, onAskAi }: AiEcosystemAtlasProps) {
  const [subTab, setSubTab] = useState<EcoTab>('value-chain');
  const [selectedLayerNum, setSelectedLayerNum] = useState<number>(2);
  const [selectedLayerPair, setSelectedLayerPair] = useState<string | null>(null);
  const [showDownward, setShowDownward] = useState(false);
  const [selectedStageId, setSelectedStageId] = useState<string>('power');
  const [selectedCompanyId, setSelectedCompanyId] = useState<string>('NVDA');

  const supplyPairs = eco?.supplyPairs ?? [];
  const valueChainLayers = eco?.valueChainLayers ?? [];
  const capNodes = eco?.capitalFlows.nodes ?? [];
  const capEdges = eco?.capitalFlows.edges ?? [];

  // Group supply pairs by "supplierLayer-buyerLayer"
  const { upwardByLayer, downwardLinks, withinByLayer, topHighways } = useMemo(() => {
    const up = new Map<number, Map<number, typeof supplyPairs>>();
    const downMap = new Map<string, { from: number; to: number; pairs: typeof supplyPairs }>();
    const within = new Map<number, typeof supplyPairs>();
    const highways: Array<{ key: string; from: number; to: number; count: number }> = [];

    for (const pair of supplyPairs) {
      if (pair.supplierLayer === pair.buyerLayer) {
        const list = within.get(pair.supplierLayer) ?? [];
        list.push(pair);
        within.set(pair.supplierLayer, list);
      } else if (pair.buyerLayer > pair.supplierLayer) {
        const inner = up.get(pair.supplierLayer) ?? new Map<number, typeof supplyPairs>();
        const list = inner.get(pair.buyerLayer) ?? [];
        list.push(pair);
        inner.set(pair.buyerLayer, list);
        up.set(pair.supplierLayer, inner);
      } else {
        const key = `${pair.supplierLayer}-${pair.buyerLayer}`;
        const cur = downMap.get(key) ?? { from: pair.supplierLayer, to: pair.buyerLayer, pairs: [] };
        cur.pairs.push(pair);
        downMap.set(key, cur);
      }
    }
    for (const [from, inner] of up.entries()) {
      for (const [to, pairs] of inner.entries()) {
        highways.push({ key: `${from}-${to}`, from, to, count: pairs.length });
      }
    }
    highways.sort((a, b) => b.count - a.count);
    return {
      upwardByLayer: up,
      downwardLinks: Array.from(downMap.values()).sort((a, b) => b.pairs.length - a.pairs.length),
      withinByLayer: within,
      topHighways: highways.slice(0, 10),
    };
  }, [supplyPairs]);

  const layerTitleOf = (n: number) =>
    valueChainLayers.find((l) => l.layer === n)?.title ?? `${n}층`;

  // Sort L7 at top -> L1 at bottom for intuitive architectural pyramid reading
  const orderedLayers = useMemo(
    () => valueChainLayers.slice().sort((a, b) => b.layer - a.layer),
    [valueChainLayers],
  );

  const selectedLayerObj =
    orderedLayers.find((l) => l.layer === selectedLayerNum) ?? orderedLayers[0] ?? null;

  const selectedPairs = useMemo(() => {
    if (selectedLayerPair) {
      const [fRaw, tRaw] = selectedLayerPair.split('-');
      const from = Number(fRaw);
      const to = Number(tRaw);
      return {
        label: `L${from} ${layerTitleOf(from)} → L${to} ${layerTitleOf(to)}`,
        pairs: supplyPairs.filter((p) => p.supplierLayer === from && p.buyerLayer === to),
      };
    }
    if (!selectedLayerObj) return null;
    const list = supplyPairs.filter(
      (p) => p.supplierLayer === selectedLayerObj.layer || p.buyerLayer === selectedLayerObj.layer,
    );
    return {
      label: `L${selectedLayerObj.layer} ${selectedLayerObj.title} 관련 전체 공급망 연결`,
      pairs: list,
    };
  }, [selectedLayerObj, selectedLayerPair, supplyPairs, valueChainLayers]);

  // Capital flows focus company & radial graph nodes
  const capNodeName = useMemo(() => {
    const m = new Map<string, { name: string; listed: boolean }>();
    for (const n of capNodes) m.set(n.id, { name: n.name, listed: n.listed });
    return m;
  }, [capNodes]);

  const capCompanyList = useMemo(() => {
    const deg = new Map<string, number>();
    for (const e of capEdges) {
      deg.set(e.from, (deg.get(e.from) ?? 0) + 1);
      deg.set(e.to, (deg.get(e.to) ?? 0) + 1);
    }
    return capNodes
      .map((n) => ({ ...n, degree: deg.get(n.id) ?? 0 }))
      .filter((n) => n.degree > 0)
      .sort((a, b) => b.degree - a.degree);
  }, [capEdges, capNodes]);

  // Radial SVG positions for top 14 capital loop hubs
  const graphNodes = useMemo(() => {
    const top = capCompanyList.slice(0, 14);
    const CX = 280;
    const CY = 210;
    const RX = 205;
    const RY = 158;
    return top.map((c, idx) => {
      const angle = -Math.PI / 2 + (idx / Math.max(1, top.length)) * Math.PI * 2;
      return {
        ...c,
        x: CX + RX * Math.cos(angle),
        y: CY + RY * Math.sin(angle),
      };
    });
  }, [capCompanyList]);

  const graphNodeMap = useMemo(
    () => new Map(graphNodes.map((n) => [n.id, n])),
    [graphNodes],
  );

  if (!eco) {
    return (
      <section className="aio-card p-6 text-center text-[13px] text-[var(--text-secondary)]">
        AI 생태계 지도 데이터를 불러오는 중입니다.
      </section>
    );
  }

  const activeStage = eco.datacenter.stages.find((s) => s.id === selectedStageId) ?? eco.datacenter.stages[0];
  const maxLeadWeeks = Math.max(120, ...eco.datacenter.leadTimes.map((l) => l.maxWeeks));

  const effectiveCompanyId = capCompanyList.some((c) => c.id === selectedCompanyId)
    ? selectedCompanyId
    : capCompanyList[0]?.id ?? '';

  const incomingEdges = eco.capitalFlows.edges.filter((e) => e.to === effectiveCompanyId);
  const outgoingEdges = eco.capitalFlows.edges.filter((e) => e.from === effectiveCompanyId);

  const fmtAmount = (amount: number | null, unit: string | null) => {
    if (amount === null) return null;
    if (unit === 'usd-bn') return `$${amount.toLocaleString('en-US')}B`;
    if (unit === 'gw') return `${amount}GW`;
    return `${amount} ${unit ?? ''}`;
  };

  return (
    <div className="flex flex-col gap-4">
      {/* Beginner 10-Second Visual Orientation Strip */}
      <section className="aio-card space-y-3 p-4 sm:p-5" aria-label="AI 생태계 한눈에 이해하기">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center rounded-[var(--radius-pill)] bg-[var(--accent-soft)] px-2 py-0.5 text-[10.5px] font-bold text-[var(--accent)]">
                AI ECOSYSTEM ATLAS
              </span>
              <h2 className="m-0 text-[18px] font-bold text-[var(--text-primary)]">
                AI 산업 지도 — 전기·칩·클라우드·자본순환 시각화
              </h2>
            </div>
            <p className="mt-0.5 mb-0 text-[12px] text-[var(--text-secondary)]">
              복잡한 AI 산업을 <strong>① 7층 공급망 아키텍처</strong>, <strong>② 데이터센터 $100 설비투자 &amp; 병목</strong>, <strong>③ 빅테크-AI 연구소 자본순환 그래프</strong> 세 가지 그림으로 분해했습니다.
            </p>
          </div>
          {onAskAi ? (
            <button
              type="button"
              onClick={() =>
                onAskAi('AI 밸류체인 7개 층, 데이터센터 전력·변압기 병목 리드타임, 빅테크-AI 연구소 간 자본순환 구조를 초보자도 이해하기 쉽게 연결해서 설명해 줘')
              }
              className="inline-flex cursor-pointer items-center gap-1 rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-[12px] font-semibold text-[var(--accent)] hover:bg-[var(--accent-soft)]"
            >
              <Sparkles className="h-3.5 w-3.5" />
              AI 생태계 쉽게 해설
            </button>
          ) : null}
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {QUICK_GUIDE_STEPS.map((g, idx) => (
            <div
              key={g.step}
              className="relative rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/50 p-3"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[12.5px] font-bold text-[var(--text-primary)]">{g.step}</span>
                <span
                  className="rounded px-1.5 py-0.5 font-mono text-[10px] font-bold text-white"
                  style={{ backgroundColor: g.color, color: readableInk(g.color) }}
                >
                  {g.layers}
                </span>
              </div>
              <p className="mt-1 mb-0 text-[11.5px] leading-snug text-[var(--text-secondary)]">{g.desc}</p>
              {idx < 3 ? (
                <ArrowRight
                  className="pointer-events-none absolute -right-2.5 top-1/2 hidden h-4 w-4 -translate-y-1/2 rounded-full bg-[var(--bg-surface)] text-[var(--text-muted)] lg:block"
                  aria-hidden="true"
                />
              ) : null}
            </div>
          ))}
        </div>

        {/* 3 Visual Map Sub-tabs */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3">
          <div className="inline-flex flex-wrap overflow-hidden rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-0.5 text-[12px]">
            {(
              [
                ['value-chain', Layers, `① 7층 공급망 아키텍처 (${eco.supplyPairs.length}건)`],
                ['datacenter', Zap, '② 데이터센터 $100 CapEx · 병목'],
                ['capital', RefreshCw, `③ 자본순환 네트워크 (${eco.capitalFlows.edges.length}건)`],
              ] as const
            ).map(([id, Icon, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setSubTab(id)}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-[6px] border-0 px-3 py-1.5 font-semibold ${
                  subTab === id
                    ? 'bg-[var(--bg-surface)] text-[var(--accent)] shadow-xs'
                    : 'bg-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                {label}
              </button>
            ))}
          </div>
          <span className="text-[11px] text-[var(--text-muted)]">
            그림 속 층·노드·화살표를 클릭하면 실제 기업 연결과 근거가 열립니다
          </span>
        </div>
      </section>

      {/* MAP 1: Interactive 7-Layer SVG Value Chain Architecture + Inspector */}
      {subTab === 'value-chain' ? (
        <section className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.18fr)_minmax(0,1fr)]">
          {/* Left: Interactive 7-Tier Architectural Stack SVG */}
          <div className="aio-card p-4 sm:p-5">
            <div className="mb-2 flex items-center justify-between gap-2">
              <h3 className="m-0 text-[15.5px] font-bold text-[var(--text-primary)]">
                7층 AI 밸류체인 구조도 (클릭해 공급망 탐색)
              </h3>
              {selectedLayerPair ? (
                <button
                  type="button"
                  onClick={() => setSelectedLayerPair(null)}
                  className="cursor-pointer rounded-[var(--radius-pill)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--accent)]"
                >
                  선택 경로 해제
                </button>
              ) : null}
            </div>

            <div tabIndex={0} className="overflow-x-auto">
              <svg
                viewBox="0 0 620 434"
                className="h-auto w-full min-w-[460px]"
                role="img"
                aria-label="AI 밸류체인 7층 공급망 구조도"
              >
                <defs>
                  <marker id="vc-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
                    <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--accent)" />
                  </marker>
                  <marker id="vc-arrow-muted" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="4.5" markerHeight="4.5" orient="auto-start-reverse">
                    <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--border-strong)" />
                  </marker>
                </defs>

                {/* Upward Supply Highway Arcs on the right side */}
                {topHighways.map((hw, idx) => {
                  const fromIdx = orderedLayers.findIndex((l) => l.layer === hw.from);
                  const toIdx = orderedLayers.findIndex((l) => l.layer === hw.to);
                  if (fromIdx < 0 || toIdx < 0) return null;
                  const y1 = 16 + fromIdx * 59 + 24;
                  const y2 = 16 + toIdx * 59 + 24;
                  const ctrlX = 432 + (idx % 5) * 34 + Math.abs(fromIdx - toIdx) * 8;
                  const isActive =
                    selectedLayerPair === hw.key ||
                    (!selectedLayerPair && (selectedLayerNum === hw.from || selectedLayerNum === hw.to));
                  const strokeW = Math.min(4.2, 1.2 + hw.count / 12);
                  return (
                    <g
                      key={hw.key}
                      className="cursor-pointer"
                      onClick={() => setSelectedLayerPair(selectedLayerPair === hw.key ? null : hw.key)}
                    >
                      <path
                        d={`M 416 ${y1} C ${ctrlX} ${y1}, ${ctrlX} ${y2}, 420 ${y2}`}
                        fill="none"
                        stroke={isActive ? 'var(--accent)' : 'var(--border-strong)'}
                        strokeWidth={isActive ? strokeW + 0.8 : strokeW}
                        opacity={isActive ? 0.92 : 0.35}
                        markerEnd={isActive ? 'url(#vc-arrow)' : 'url(#vc-arrow-muted)'}
                      />
                      <title>{`L${hw.from} ${layerTitleOf(hw.from)} → L${hw.to} ${layerTitleOf(hw.to)} (${hw.count}건)`}</title>
                    </g>
                  );
                })}

                {/* 7 Architectural Layer Blocks */}
                {orderedLayers.map((l, idx) => {
                  const y = 16 + idx * 59;
                  const active = selectedLayerNum === l.layer && !selectedLayerPair;
                  const color = LAYER_COLORS[l.layer] ?? '#2563eb';
                  const topSyms = l.symbols.slice(0, 5).join(' · ');
                  return (
                    <g
                      key={l.layer}
                      className="cursor-pointer"
                      onClick={() => {
                        setSelectedLayerNum(l.layer);
                        setSelectedLayerPair(null);
                      }}
                    >
                      <rect
                        x={10}
                        y={y}
                        width={404}
                        height={48}
                        rx={10}
                        fill={active ? 'var(--accent-soft)' : 'var(--bg-subtle)'}
                        stroke={active ? color : 'var(--border-subtle)'}
                        strokeWidth={active ? 2 : 1}
                      />
                      <rect x={10} y={y} width={44} height={48} rx={10} fill={color} />
                      <text x={32} y={y + 29} textAnchor="middle" fill="#ffffff" className="font-mono text-[13px] font-bold">
                        L{l.layer}
                      </text>
                      <text x={66} y={y + 21} className="fill-[var(--text-primary)] text-[13px] font-bold">
                        {l.title}
                      </text>
                      <text x={402} y={y + 20} textAnchor="end" className="fill-[var(--text-muted)] text-[10.5px] font-semibold tabular">
                        {l.nodeCount}개사
                      </text>
                      <text x={66} y={y + 38} className="fill-[var(--text-secondary)] font-mono text-[10.5px]">
                        {topSyms || l.description.slice(0, 38)}
                      </text>
                    </g>
                  );
                })}

                {/* Right-side legend */}
                <text x={515} y={14} textAnchor="middle" className="fill-[var(--text-muted)] text-[10px] font-semibold">
                  상향 공급 경로 (클릭)
                </text>
              </svg>
            </div>

            {/* Highway Quick Filter Pills */}
            <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-[var(--border-subtle)] pt-3 text-[11px]">
              <span className="font-semibold text-[var(--text-muted)]">핵심 공급 고속도로:</span>
              {topHighways.slice(0, 6).map((hw) => {
                const active = selectedLayerPair === hw.key;
                return (
                  <button
                    key={hw.key}
                    type="button"
                    onClick={() => setSelectedLayerPair(active ? null : hw.key)}
                    className={`cursor-pointer rounded-[var(--radius-pill)] border px-2 py-0.5 font-semibold ${
                      active
                        ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-ink)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:border-[var(--accent)]'
                    }`}
                  >
                    L{hw.from}→L{hw.to} ({hw.count})
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right: Selected Layer / Highway Inspector */}
          <div className="aio-card flex flex-col gap-3 p-4 sm:p-5">
            {selectedLayerObj && !selectedLayerPair ? (
              <div className="space-y-2 border-b border-[var(--border-subtle)] pb-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className="rounded px-2 py-0.5 font-mono text-[12px] font-bold text-white"
                    style={{ color: readableInk(LAYER_COLORS[selectedLayerObj.layer] ?? '#2563eb'), backgroundColor: LAYER_COLORS[selectedLayerObj.layer] ?? '#2563eb' }}
                  >
                    L{selectedLayerObj.layer}
                  </span>
                  <h3 className="m-0 text-[16px] font-bold text-[var(--text-primary)]">{selectedLayerObj.title}</h3>
                  <span className="tabular text-[11.5px] text-[var(--text-muted)]">
                    {selectedLayerObj.nodeCount}개 핵심 기업
                  </span>
                </div>
                <p className="m-0 text-[12.5px] leading-relaxed text-[var(--text-secondary)]">
                  {selectedLayerObj.description}
                </p>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {selectedLayerObj.symbols.slice(0, 12).map((sym) => (
                    <Link
                      key={sym}
                      to={`/stock/${encodeURIComponent(sym)}`}
                      className="rounded-[4px] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2 py-0.5 font-mono text-[11px] font-semibold text-[var(--text-primary)] no-underline hover:border-[var(--accent)] hover:text-[var(--accent)]"
                    >
                      {sym}
                    </Link>
                  ))}
                </div>
                {/* Upward & Within buttons for this layer */}
                <div className="flex flex-wrap gap-1.5 pt-1 text-[11px]">
                  {Array.from(upwardByLayer.get(selectedLayerObj.layer)?.entries() ?? [])
                    .sort((a, b) => b[1].length - a[1].length)
                    .map(([toLayer, pairs]) => (
                      <button
                        key={toLayer}
                        type="button"
                        onClick={() => setSelectedLayerPair(`${selectedLayerObj.layer}-${toLayer}`)}
                        className="cursor-pointer rounded-[var(--radius-pill)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 py-0.5 font-semibold text-[var(--accent)] hover:bg-[var(--accent-soft)]"
                      >
                        → L{toLayer} {layerTitleOf(toLayer)} ({pairs.length})
                      </button>
                    ))}
                  {(withinByLayer.get(selectedLayerObj.layer)?.length ?? 0) > 0 ? (
                    <button
                      type="button"
                      onClick={() => setSelectedLayerPair(`${selectedLayerObj.layer}-${selectedLayerObj.layer}`)}
                      className="cursor-pointer rounded-[var(--radius-pill)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2 py-0.5 font-medium text-[var(--text-secondary)]"
                    >
                      층 내 거래 ({withinByLayer.get(selectedLayerObj.layer)!.length})
                    </button>
                  ) : null}
                </div>
              </div>
            ) : null}

            {selectedPairs ? (
              <div className="flex flex-1 flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <strong className="text-[13px] text-[var(--text-primary)]">
                    {selectedPairs.label} ({selectedPairs.pairs.length}건)
                  </strong>
                </div>
                <ul className="aio-scroll m-0 flex max-h-[380px] list-none flex-col gap-2 overflow-y-auto p-0 pr-1">
                  {selectedPairs.pairs.slice(0, 30).map((p, idx) => (
                    <li
                      key={`${p.supplier}-${p.buyer}-${idx}`}
                      className="rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/50 px-3 py-2 text-[12px]"
                    >
                      <div className="flex flex-wrap items-center gap-1.5 font-semibold">
                        <span className="rounded bg-[var(--bg-surface)] px-1 font-mono text-[10px] text-[var(--text-muted)]">
                          L{p.supplierLayer}
                        </span>
                        {p.supplierPrivate ? (
                          <span className="text-[var(--text-primary)]">{p.supplierName}</span>
                        ) : (
                          <Link to={`/stock/${encodeURIComponent(p.supplier)}`} className="text-[var(--accent)] no-underline hover:underline">
                            {p.supplierName} ({p.supplier})
                          </Link>
                        )}
                        <ArrowRight className="h-3 w-3 text-[var(--text-muted)]" />
                        <span className="rounded bg-[var(--bg-surface)] px-1 font-mono text-[10px] text-[var(--text-muted)]">
                          L{p.buyerLayer}
                        </span>
                        {p.buyerPrivate ? (
                          <span className="text-[var(--text-primary)]">{p.buyerName}</span>
                        ) : (
                          <Link to={`/stock/${encodeURIComponent(p.buyer)}`} className="text-[var(--accent)] no-underline hover:underline">
                            {p.buyerName} ({p.buyer})
                          </Link>
                        )}
                      </div>
                      {p.note ? (
                        <div className="mt-1 text-[11px] leading-snug text-[var(--text-muted)]">{p.note}</div>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            {/* Collapsible Downward Links */}
            {downwardLinks.length > 0 ? (
              <div className="border-t border-[var(--border-subtle)] pt-2">
                <button
                  type="button"
                  onClick={() => setShowDownward((v) => !v)}
                  className="inline-flex cursor-pointer items-center gap-1 border-0 bg-transparent p-0 text-[11.5px] font-semibold text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                >
                  {showDownward ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
                  위층 → 아래층 역방향 공급 ({downwardLinks.reduce((s, d) => s + d.pairs.length, 0)}건)
                </button>
                {showDownward ? (
                  <div className="mt-2 flex flex-wrap gap-1.5 text-[11px]">
                    {downwardLinks.map((d) => (
                      <button
                        key={`${d.from}-${d.to}`}
                        type="button"
                        onClick={() => setSelectedLayerPair(`${d.from}-${d.to}`)}
                        className="cursor-pointer rounded border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2 py-0.5 text-[var(--text-secondary)] hover:border-[var(--accent)]"
                      >
                        L{d.from}→L{d.to} ({d.pairs.length})
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
        </section>
      ) : null}

      {/* MAP 2: Datacenter & Power Chain + Interactive Donut + Bottleneck Gantt */}
      {subTab === 'datacenter' ? (
        <div className="flex flex-col gap-4">
          <section className="aio-card space-y-4 p-4 sm:p-5">
            <div>
              <h3 className="m-0 text-[16px] font-bold text-[var(--text-primary)]">
                AI 설비투자 $100 분배 구조 &amp; 5단계 데이터센터 체인
              </h3>
              <p className="mt-0.5 mb-0 text-[12px] text-[var(--text-muted)]">
                출처: {eco.datacenter.capexSource} (정적 참고 자료, 실시간 신호 아님)
              </p>
            </div>

            {/* Interactive Donut + Allocation Breakdown */}
            <div className="flex flex-col items-center gap-5 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/35 p-4 md:flex-row">
              <CapexDonutSvg
                layers={eco.datacenter.capexLayers}
                activeId={selectedStageId}
                onSelect={(id) => setSelectedStageId(id)}
              />
              <div className="grid w-full flex-1 grid-cols-1 gap-2 sm:grid-cols-2">
                {eco.datacenter.capexLayers.map((c, idx) => {
                  const active = selectedStageId === c.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setSelectedStageId(c.id)}
                      className={`flex cursor-pointer flex-col gap-1 rounded-[var(--radius-control)] border p-3 text-left transition-colors ${
                        active
                          ? 'border-[var(--accent)] bg-[var(--bg-surface)] shadow-xs'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]/70 hover:border-[var(--border-strong)]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-[13px] font-bold text-[var(--text-primary)]">
                          <span
                            className="h-2.5 w-2.5 rounded-sm"
                            style={{ backgroundColor: CAPEX_COLORS[idx % CAPEX_COLORS.length] }}
                          />
                          {c.label}
                        </span>
                        <span className="tabular font-mono text-[14px] font-bold text-[var(--text-primary)]">
                          ${c.share} ({c.share}%)
                        </span>
                      </div>
                      <span className="text-[11.5px] leading-snug text-[var(--text-secondary)]">{c.parts}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 5-Stage Connected Flow Diagram */}
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-5">
              {eco.datacenter.stages.map((st, idx) => {
                const active = activeStage?.id === st.id;
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setSelectedStageId(st.id)}
                    className={`relative flex cursor-pointer flex-col items-start gap-1 rounded-[var(--radius-control)] border p-3 text-left ${
                      active
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-subtle)]/50 hover:border-[var(--border-strong)]'
                    }`}
                  >
                    <span className="font-mono text-[10.5px] font-bold text-[var(--accent)]">
                      STEP {idx + 1}
                    </span>
                    <span className="text-[13.5px] font-bold text-[var(--text-primary)]">{st.label}</span>
                    {st.capexShare > 0 ? (
                      <span className="tabular text-[11.5px] font-semibold text-[var(--text-secondary)]">
                        $100 중 ${st.capexShare}
                      </span>
                    ) : (
                      <span className="text-[11px] text-[var(--text-muted)]">최종 수요·집행</span>
                    )}
                    {st.nextLabel ? (
                      <span className="mt-0.5 text-[10.5px] text-[var(--text-muted)]">→ {st.nextLabel}</span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Bottleneck Lead-Time Gantt Chart with 1Y / 2Y Reference Lines */}
          <section className="aio-card p-4 sm:p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="m-0 text-[16px] font-bold text-[var(--text-primary)]">
                  공급망 물리적 병목 리드타임 (대기 기간 · 주 단위)
                </h3>
                <p className="mt-0.5 mb-0 text-[12px] text-[var(--text-muted)]">
                  빨간 막대(2년 이상 대기)일수록 증설이 가장 느린 핵심 병목 품목입니다 · {eco.datacenter.leadTimesSource}
                </p>
              </div>
              <div className="flex items-center gap-3 text-[11px]">
                <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full bg-[var(--status-bad)]" />심각 병목 (100주+)</span>
                <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full bg-[var(--accent)]" />주의</span>
                <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full bg-[var(--status-good)]" />균형</span>
              </div>
            </div>

            <div className="space-y-2.5 tabular">
              {/* Scale reference labels */}
              <div className="grid grid-cols-[130px_minmax(0,1fr)_86px] items-center gap-3 text-[10.5px] text-[var(--text-muted)]">
                <span />
                <div className="relative h-4">
                  <span className="absolute left-0">0주</span>
                  <span className="absolute -translate-x-1/2" style={{ left: `${(52 / maxLeadWeeks) * 100}%` }}>
                    1년 (52주)
                  </span>
                  <span className="absolute -translate-x-1/2 font-semibold text-[var(--status-bad)]" style={{ left: `${(104 / maxLeadWeeks) * 100}%` }}>
                    2년 (104주)
                  </span>
                </div>
                <span />
              </div>

              {eco.datacenter.leadTimes.map((lt) => {
                const leftPct = (lt.minWeeks / maxLeadWeeks) * 100;
                const widthPct = Math.max(3, ((lt.maxWeeks - lt.minWeeks) / maxLeadWeeks) * 100);
                const isSevere = lt.maxWeeks >= 100;
                return (
                  <div key={lt.item} className="grid grid-cols-[130px_minmax(0,1fr)_86px] items-center gap-3 text-[12px]">
                    <span className="truncate font-semibold text-[var(--text-primary)]">{lt.item}</span>
                    <div className="relative h-4 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                      <span
                        className="pointer-events-none absolute bottom-0 top-0 w-px bg-[var(--border-strong)]"
                        style={{ left: `${(52 / maxLeadWeeks) * 100}%` }}
                      />
                      <span
                        className="pointer-events-none absolute bottom-0 top-0 w-px bg-[var(--status-bad)]/60"
                        style={{ left: `${(104 / maxLeadWeeks) * 100}%` }}
                      />
                      <div
                        className="absolute bottom-0.5 top-0.5 rounded-full"
                        style={{
                          left: `${leftPct}%`,
                          width: `${widthPct}%`,
                          backgroundColor: isSevere ? 'var(--status-bad)' : lt.balanced ? 'var(--status-good)' : 'var(--accent)',
                        }}
                      />
                    </div>
                    <span className={`text-right font-semibold ${isSevere ? 'text-[var(--status-bad)]' : 'text-[var(--text-secondary)]'}`}>
                      {lt.minWeeks}~{lt.maxWeeks}주
                    </span>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      ) : null}

      {/* MAP 3: Interactive SVG Capital Circularity Network Graph */}
      {subTab === 'capital' ? (
        <section className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
          {/* Left: Radial SVG Network Constellation */}
          <div className="aio-card flex flex-col gap-3 p-4 sm:p-5">
            <div>
              <h3 className="m-0 text-[16px] font-bold text-[var(--text-primary)]">
                AI 자본순환 네트워크 그래프 (노드 클릭 시 자금 흐름 강조)
              </h3>
              <p className="mt-0.5 mb-0 text-[12px] text-[var(--text-muted)]">
                기준일 {eco.capitalFlows.reviewedAt} · <span className="font-semibold text-[var(--status-good)]">초록 화살표 = 유입</span> · <span className="font-semibold text-[var(--accent)]">파란 화살표 = 투자/구매 유출</span>
              </p>
            </div>

            <div className="overflow-x-auto rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/30 p-2">
              <svg viewBox="0 0 560 420" className="h-auto w-full min-w-[420px]" role="img" aria-label="AI 자본순환 네트워크 그래프">
                <defs>
                  <marker id="cap-in" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5" markerHeight="5" orient="auto">
                    <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--status-good)" />
                  </marker>
                  <marker id="cap-out" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5" markerHeight="5" orient="auto">
                    <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--accent)" />
                  </marker>
                </defs>

                {/* Edges */}
                {eco.capitalFlows.edges.map((e) => {
                  const src = graphNodeMap.get(e.from);
                  const dst = graphNodeMap.get(e.to);
                  if (!src || !dst) return null;
                  const isIn = e.to === effectiveCompanyId;
                  const isOut = e.from === effectiveCompanyId;
                  const active = isIn || isOut;
                  const mx = (src.x + dst.x) / 2;
                  const my = (src.y + dst.y) / 2;
                  // Curve gently toward center (280, 210)
                  const cx = mx * 0.72 + 280 * 0.28;
                  const cy = my * 0.72 + 210 * 0.28;
                  return (
                    <path
                      key={e.id}
                      d={`M ${src.x.toFixed(1)} ${src.y.toFixed(1)} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${dst.x.toFixed(1)} ${dst.y.toFixed(1)}`}
                      fill="none"
                      stroke={isIn ? 'var(--status-good)' : isOut ? 'var(--accent)' : 'var(--border-strong)'}
                      strokeWidth={active ? 2.2 : 1}
                      opacity={active ? 0.9 : 0.2}
                      markerEnd={isIn ? 'url(#cap-in)' : isOut ? 'url(#cap-out)' : undefined}
                    >
                      <title>{`${capNodeName.get(e.from)?.name ?? e.from} → ${capNodeName.get(e.to)?.name ?? e.to}: ${e.kindKo}`}</title>
                    </path>
                  );
                })}

                {/* Nodes */}
                {graphNodes.map((node) => {
                  const selected = node.id === effectiveCompanyId;
                  const connected =
                    selected ||
                    incomingEdges.some((e) => e.from === node.id) ||
                    outgoingEdges.some((e) => e.to === node.id);
                  const r = Math.min(26, 15 + node.degree * 1.1);
                  return (
                    <g
                      key={node.id}
                      className="cursor-pointer"
                      onClick={() => setSelectedCompanyId(node.id)}
                      opacity={connected ? 1 : 0.45}
                    >
                      <circle
                        cx={node.x}
                        cy={node.y}
                        r={selected ? r + 3 : r}
                        fill={selected ? 'var(--accent)' : 'var(--bg-surface)'}
                        stroke={selected ? 'var(--accent)' : 'var(--border-strong)'}
                        strokeWidth={selected ? 2.5 : 1.5}
                      />
                      <text
                        x={node.x}
                        y={node.y + 3.5}
                        textAnchor="middle"
                        className={`text-[9.5px] font-bold ${selected ? 'fill-white' : 'fill-[var(--text-primary)]'}`}
                      >
                        {node.name.length > 8 ? node.id.replace('@', '').slice(0, 7) : node.name}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>

            {/* Quick Selector Chips */}
            <div className="flex flex-wrap gap-1.5">
              {capCompanyList.slice(0, 16).map((c) => {
                const active = c.id === effectiveCompanyId;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setSelectedCompanyId(c.id)}
                    className={`inline-flex cursor-pointer items-center gap-1 rounded-[var(--radius-pill)] border px-2.5 py-0.5 text-[11.5px] font-semibold ${
                      active
                        ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-ink)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-primary)] hover:border-[var(--accent)]'
                    }`}
                  >
                    <span>{c.name}</span>
                    <span className="tabular text-[10px] opacity-80">{c.degree}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right: Selected Hub Deal Ledger (Inflow + Outflow) */}
          <div className="aio-card flex flex-col gap-3 p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-3">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wide text-[var(--accent)]">선택 허브 자금 흐름</div>
                <h3 className="m-0 text-[18px] font-bold text-[var(--text-primary)]">
                  {capNodeName.get(effectiveCompanyId)?.name ?? effectiveCompanyId}
                </h3>
              </div>
              <div className="flex items-center gap-2">
                <StatusBadge tone="good">유입 {incomingEdges.length}건</StatusBadge>
                <StatusBadge tone="accent">유출 {outgoingEdges.length}건</StatusBadge>
                {capNodeName.get(effectiveCompanyId)?.listed ? (
                  <Link
                    to={`/stock/${encodeURIComponent(effectiveCompanyId)}`}
                    className="rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1 font-mono text-[11px] font-semibold text-[var(--accent)] no-underline hover:bg-[var(--accent-soft)]"
                  >
                    {effectiveCompanyId} →
                  </Link>
                ) : null}
              </div>
            </div>

            <div className="aio-scroll grid max-h-[460px] grid-cols-1 gap-3 overflow-y-auto pr-1">
              {/* Incoming */}
              <div className="space-y-2">
                <div className="text-[12px] font-bold text-[var(--status-good)]">
                  들어오는 자금 · 공급 ({incomingEdges.length}건)
                </div>
                {incomingEdges.length === 0 ? (
                  <p className="m-0 rounded bg-[var(--bg-subtle)]/50 p-3 text-[12px] text-[var(--text-muted)]">
                    기록된 유입 거래 없음
                  </p>
                ) : (
                  incomingEdges.map((e) => {
                    const amt = fmtAmount(e.amount, e.unit);
                    const fromInfo = capNodeName.get(e.from);
                    return (
                      <article key={e.id} className="rounded-[var(--radius-control)] border border-[var(--status-good-border)]/60 bg-[var(--bg-surface)] p-3 text-[12px]">
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <strong className="text-[var(--text-primary)]">{fromInfo?.name ?? e.from} →</strong>
                          <div className="flex items-center gap-1.5">
                            <StatusBadge tone="good" className="px-1.5 py-0 text-[10px]">{e.kindKo}</StatusBadge>
                            {amt ? <span className="tabular font-mono font-bold text-[var(--text-primary)]">{amt}</span> : null}
                          </div>
                        </div>
                        <p className="mt-1 mb-1 text-[11.5px] leading-snug text-[var(--text-secondary)]">{e.what}</p>
                        <div className="flex items-center justify-between text-[10.5px] text-[var(--text-muted)]">
                          <span>{e.announced ?? ''}{e.status ? ` · ${e.status}` : ''}</span>
                          {e.sourceUrl ? (
                            <a href={e.sourceUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 text-[var(--accent)] no-underline hover:underline">
                              {e.sourceName ?? '출처'} <ExternalLink className="h-3 w-3" />
                            </a>
                          ) : null}
                        </div>
                      </article>
                    );
                  })
                )}
              </div>

              {/* Outgoing */}
              <div className="space-y-2">
                <div className="text-[12px] font-bold text-[var(--accent)]">
                  나가는 투자 · 구매 약정 ({outgoingEdges.length}건)
                </div>
                {outgoingEdges.length === 0 ? (
                  <p className="m-0 rounded bg-[var(--bg-subtle)]/50 p-3 text-[12px] text-[var(--text-muted)]">
                    기록된 유출 약정 없음
                  </p>
                ) : (
                  outgoingEdges.map((e) => {
                    const amt = fmtAmount(e.amount, e.unit);
                    const toInfo = capNodeName.get(e.to);
                    return (
                      <article key={e.id} className="rounded-[var(--radius-control)] border border-[var(--accent)]/40 bg-[var(--bg-surface)] p-3 text-[12px]">
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <strong className="text-[var(--text-primary)]">→ {toInfo?.name ?? e.to}</strong>
                          <div className="flex items-center gap-1.5">
                            <StatusBadge tone="accent" className="px-1.5 py-0 text-[10px]">{e.kindKo}</StatusBadge>
                            {amt ? <span className="tabular font-mono font-bold text-[var(--text-primary)]">{amt}</span> : null}
                          </div>
                        </div>
                        <p className="mt-1 mb-1 text-[11.5px] leading-snug text-[var(--text-secondary)]">{e.what}</p>
                        <div className="flex items-center justify-between text-[10.5px] text-[var(--text-muted)]">
                          <span>{e.announced ?? ''}{e.status ? ` · ${e.status}` : ''}</span>
                          {e.sourceUrl ? (
                            <a href={e.sourceUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 text-[var(--accent)] no-underline hover:underline">
                              {e.sourceName ?? '출처'} <ExternalLink className="h-3 w-3" />
                            </a>
                          ) : null}
                        </div>
                      </article>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        </section>
      ) : null}
    </div>
  );
}
