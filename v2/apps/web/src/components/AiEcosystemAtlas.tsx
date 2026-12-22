import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ChevronDown, ChevronRight, ExternalLink, Sparkles } from 'lucide-react';
import type { AiEcosystemAtlas as AiEcoData } from '@aio/contracts';
import { StatusBadge } from './StatusBadge';

interface AiEcosystemAtlasProps {
  readonly eco: AiEcoData | undefined;
  readonly onAskAi?: (prompt: string) => void;
}

type EcoTab = 'value-chain' | 'datacenter' | 'capital';

const CAPEX_COLORS = ['#2563eb', '#d97706', '#0d9488', '#7c3aed', '#64748b'] as const;

export function AiEcosystemAtlas({ eco, onAskAi }: AiEcosystemAtlasProps) {
  const [subTab, setSubTab] = useState<EcoTab>('value-chain');
  const [selectedLayerPair, setSelectedLayerPair] = useState<string | null>(null);
  const [showDownward, setShowDownward] = useState(false);
  const [selectedStageId, setSelectedStageId] = useState<string>('power');
  const [selectedCompanyId, setSelectedCompanyId] = useState<string>('NVDA');

  if (!eco) {
    return (
      <section className="aio-card p-6 text-center text-[13px] text-[var(--text-secondary)]">
        AI 생태계 지도 데이터를 불러오는 중입니다.
      </section>
    );
  }

  // Group supply pairs by "supplierLayer-buyerLayer"
  const { upwardByLayer, downwardLinks, withinByLayer } = useMemo(() => {
    const up = new Map<number, Map<number, typeof eco.supplyPairs>>();
    const downMap = new Map<string, { from: number; to: number; pairs: typeof eco.supplyPairs }>();
    const within = new Map<number, typeof eco.supplyPairs>();

    for (const pair of eco.supplyPairs) {
      if (pair.supplierLayer === pair.buyerLayer) {
        const list = within.get(pair.supplierLayer) ?? [];
        list.push(pair);
        within.set(pair.supplierLayer, list);
      } else if (pair.buyerLayer > pair.supplierLayer) {
        const inner = up.get(pair.supplierLayer) ?? new Map<number, typeof eco.supplyPairs>();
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
    return {
      upwardByLayer: up,
      downwardLinks: Array.from(downMap.values()).sort((a, b) => b.pairs.length - a.pairs.length),
      withinByLayer: within,
    };
  }, [eco.supplyPairs]);

  const layerTitleOf = (n: number) =>
    eco.valueChainLayers.find((l) => l.layer === n)?.title ?? `${n}층`;

  const selectedPairs = useMemo(() => {
    if (!selectedLayerPair) return null;
    const [fRaw, tRaw] = selectedLayerPair.split('-');
    const from = Number(fRaw);
    const to = Number(tRaw);
    return {
      from,
      to,
      pairs: eco.supplyPairs.filter((p) => p.supplierLayer === from && p.buyerLayer === to),
    };
  }, [eco.supplyPairs, selectedLayerPair]);

  const activeStage = eco.datacenter.stages.find((s) => s.id === selectedStageId) ?? eco.datacenter.stages[0];
  const maxLeadWeeks = Math.max(100, ...eco.datacenter.leadTimes.map((l) => l.maxWeeks));

  // Capital flows focus company
  const capNodeName = useMemo(() => {
    const m = new Map<string, { name: string; listed: boolean }>();
    for (const n of eco.capitalFlows.nodes) m.set(n.id, { name: n.name, listed: n.listed });
    return m;
  }, [eco.capitalFlows.nodes]);

  const capCompanyList = useMemo(() => {
    const deg = new Map<string, number>();
    for (const e of eco.capitalFlows.edges) {
      deg.set(e.from, (deg.get(e.from) ?? 0) + 1);
      deg.set(e.to, (deg.get(e.to) ?? 0) + 1);
    }
    return eco.capitalFlows.nodes
      .map((n) => ({ ...n, degree: deg.get(n.id) ?? 0 }))
      .filter((n) => n.degree > 0)
      .sort((a, b) => b.degree - a.degree);
  }, [eco.capitalFlows]);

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
      {/* Sub-navigation for the 3 AI Ecosystem Maps */}
      <section className="aio-card flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex overflow-hidden rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-0.5 text-[12px]">
            {(
              [
                ['value-chain', `밸류체인 7층 연결 (${eco.supplyPairs.length}쌍)`],
                ['datacenter', '데이터센터·전력 ($100 CapEx)'],
                ['capital', `자본순환 허브 (${eco.capitalFlows.edges.length}건)`],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setSubTab(id)}
                className={`cursor-pointer rounded-[6px] border-0 px-3 py-1.5 font-semibold ${
                  subTab === id
                    ? 'bg-[var(--bg-surface)] text-[var(--accent)] shadow-xs'
                    : 'bg-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        {onAskAi ? (
          <button
            type="button"
            onClick={() =>
              onAskAi('AI 밸류체인 7개 층, 데이터센터 전력·변압기 병목 리드타임, 빅테크-AI 연구소 간 자본순환 구조를 쉽게 연결해서 설명해 줘')
            }
            className="inline-flex cursor-pointer items-center gap-1 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-1.5 text-[12px] font-semibold text-[var(--accent)] hover:border-[var(--accent)]"
          >
            <Sparkles className="h-3.5 w-3.5" />
            AI 생태계 해설
          </button>
        ) : null}
      </section>

      {/* MAP 1: 7-Layer Value Chain Supply Links */}
      {subTab === 'value-chain' ? (
        <section className="aio-card p-4 sm:p-5">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h3 className="m-0 text-[16px] font-bold text-[var(--text-primary)]">
                AI 밸류체인 7개 층 · 기업 간 공급 연결 지도
              </h3>
              <p className="mt-0.5 mb-0 text-[12px] text-[var(--text-muted)]">
                아래층이 위층에 공급합니다. 각 층의 <strong>공급처 → 수요처</strong> 배지를 클릭하면 실제 회사 스토리 기반 공급 쌍과 근거 문장이 펼쳐집니다 (전체 {eco.supplyTotal}건 중 7층 내부 {eco.supplyPairs.length}건).
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-2.5">
            {eco.valueChainLayers.map((l) => {
              const upMap = upwardByLayer.get(l.layer);
              const upTargets = upMap
                ? Array.from(upMap.entries()).sort((a, b) => b[1].length - a[1].length)
                : [];
              const withinList = withinByLayer.get(l.layer) ?? [];

              return (
                <div
                  key={l.layer}
                  className="rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/40 p-3.5"
                >
                  <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
                    <div className="flex items-start gap-3">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-[var(--accent)] font-mono text-[13px] font-bold text-white">
                        L{l.layer}
                      </span>
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h4 className="m-0 text-[14.5px] font-bold text-[var(--text-primary)]">{l.title}</h4>
                          <span className="text-[11px] text-[var(--text-muted)] tabular">{l.nodeCount}개 기업</span>
                        </div>
                        <p className="mt-0.5 mb-0 text-[12px] text-[var(--text-secondary)]">{l.description}</p>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {l.symbols.slice(0, 8).map((sym) => (
                        <Link
                          key={sym}
                          to={`/stock/${encodeURIComponent(sym)}`}
                          className="rounded-[4px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[var(--text-primary)] no-underline hover:border-[var(--accent)] hover:text-[var(--accent)]"
                        >
                          {sym}
                        </Link>
                      ))}
                      {l.symbols.length > 8 ? (
                        <span className="self-center text-[11px] text-[var(--text-muted)]">+{l.symbols.length - 8}</span>
                      ) : null}
                    </div>
                  </div>

                  {/* Upward & Within Supply Badges */}
                  {(upTargets.length > 0 || withinList.length > 0) ? (
                    <div className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-[var(--border-subtle)] pt-2 text-[11.5px]">
                      <span className="text-[var(--text-muted)]">공급 연결:</span>
                      {upTargets.map(([toLayer, pairs]) => {
                        const key = `${l.layer}-${toLayer}`;
                        const active = selectedLayerPair === key;
                        return (
                          <button
                            key={key}
                            type="button"
                            onClick={() => setSelectedLayerPair(active ? null : key)}
                            className={`inline-flex cursor-pointer items-center gap-1 rounded-[var(--radius-pill)] border px-2.5 py-0.5 font-semibold ${
                              active
                                ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                                : 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--accent)]'
                            }`}
                          >
                            L{l.layer} → L{toLayer} {layerTitleOf(toLayer)} ({pairs.length}건)
                          </button>
                        );
                      })}
                      {withinList.length > 0 ? (
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedLayerPair(
                              selectedLayerPair === `${l.layer}-${l.layer}` ? null : `${l.layer}-${l.layer}`,
                            )
                          }
                          className={`inline-flex cursor-pointer items-center gap-1 rounded-[var(--radius-pill)] border px-2.5 py-0.5 font-medium ${
                            selectedLayerPair === `${l.layer}-${l.layer}`
                              ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                              : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                          }`}
                        >
                          층 내 거래 ({withinList.length}건)
                        </button>
                      ) : null}
                    </div>
                  ) : null}

                  {/* Expanded Supply Pairs right under the clicked layer */}
                  {selectedPairs && selectedPairs.from === l.layer ? (
                    <div className="mt-2.5 rounded-[var(--radius-control)] border border-[var(--accent)]/40 bg-[var(--bg-surface)] p-3">
                      <div className="mb-2 flex items-center justify-between">
                        <strong className="text-[12.5px] text-[var(--text-primary)]">
                          L{selectedPairs.from} {layerTitleOf(selectedPairs.from)} → L{selectedPairs.to}{' '}
                          {layerTitleOf(selectedPairs.to)} ({selectedPairs.pairs.length}건)
                        </strong>
                        <button
                          type="button"
                          onClick={() => setSelectedLayerPair(null)}
                          className="cursor-pointer border-0 bg-transparent text-[11px] font-semibold text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                        >
                          닫기
                        </button>
                      </div>
                      <ul className="m-0 grid list-none grid-cols-1 gap-2 p-0 md:grid-cols-2">
                        {selectedPairs.pairs.map((p, idx) => (
                          <li
                            key={`${p.supplier}-${p.buyer}-${idx}`}
                            className="rounded border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/50 px-2.5 py-2 text-[11.5px]"
                          >
                            <div className="flex flex-wrap items-center gap-1.5 font-semibold">
                              {p.supplierPrivate ? (
                                <span className="text-[var(--text-secondary)]">{p.supplierName}</span>
                              ) : (
                                <Link to={`/stock/${encodeURIComponent(p.supplier)}`} className="text-[var(--accent)] no-underline hover:underline">
                                  {p.supplierName} ({p.supplier})
                                </Link>
                              )}
                              <ArrowRight className="h-3 w-3 text-[var(--text-muted)]" />
                              {p.buyerPrivate ? (
                                <span className="text-[var(--text-secondary)]">{p.buyerName}</span>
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
                </div>
              );
            })}
          </div>

          {/* Collapsible Downward Links */}
          {downwardLinks.length > 0 ? (
            <div className="mt-4">
              <button
                type="button"
                onClick={() => setShowDownward((v) => !v)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-1.5 text-[12px] font-semibold text-[var(--text-secondary)]"
              >
                {showDownward ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
                위층 → 아래층 역방향 공급 관계 ({downwardLinks.reduce((s, d) => s + d.pairs.length, 0)}건)
              </button>
              {showDownward ? (
                <div className="mt-2 overflow-x-auto rounded-[var(--radius-control)] border border-[var(--border-subtle)]">
                  <table className="w-full border-collapse text-[12px]">
                    <thead className="bg-[var(--bg-subtle)] text-[11px] text-[var(--text-secondary)]">
                      <tr>
                        <th className="px-3 py-1.5 text-left font-semibold">공급하는 층</th>
                        <th className="px-3 py-1.5 text-left font-semibold">사는 층</th>
                        <th className="px-3 py-1.5 text-right font-semibold">건수</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-subtle)]">
                      {downwardLinks.map((d) => (
                        <tr key={`${d.from}-${d.to}`}>
                          <td className="px-3 py-1.5">L{d.from} {layerTitleOf(d.from)}</td>
                          <td className="px-3 py-1.5">L{d.to} {layerTitleOf(d.to)}</td>
                          <td className="px-3 py-1.5 text-right tabular font-semibold">{d.pairs.length}건</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : null}
            </div>
          ) : null}
        </section>
      ) : null}

      {/* MAP 2: Datacenter & Power Chain + $100 CapEx + Bottleneck Lead Times */}
      {subTab === 'datacenter' ? (
        <div className="flex flex-col gap-4">
          <section className="aio-card p-4 sm:p-5">
            <h3 className="m-0 text-[16px] font-bold text-[var(--text-primary)]">
              AI 설비투자 $100이 흘러가는 곳 · 5단계 전력→클라우드 체인
            </h3>
            <p className="mt-0.5 mb-3 text-[12px] text-[var(--text-muted)]">
              출처: {eco.datacenter.capexSource} (정적 참고 자료, 실시간 신호 아님)
            </p>

            {/* Stacked $100 CapEx Bar */}
            <div className="mb-3 flex h-8 w-full overflow-hidden rounded-[var(--radius-control)] border border-[var(--border-subtle)]">
              {eco.datacenter.capexLayers.map((c, idx) => (
                <div
                  key={c.id}
                  style={{ width: `${c.share}%`, backgroundColor: CAPEX_COLORS[idx % CAPEX_COLORS.length] }}
                  className="flex items-center justify-center overflow-hidden px-1 text-[11px] font-bold text-white"
                  title={`${c.label} $${c.share}: ${c.parts}`}
                >
                  {c.share >= 10 ? `${c.label} ${c.share}%` : `${c.share}%`}
                </div>
              ))}
            </div>
            <div className="mb-4 flex flex-wrap gap-3 text-[11.5px] text-[var(--text-secondary)]">
              {eco.datacenter.capexLayers.map((c, idx) => (
                <div key={c.id} className="flex items-center gap-1.5">
                  <span
                    className="h-2.5 w-2.5 rounded-sm"
                    style={{ backgroundColor: CAPEX_COLORS[idx % CAPEX_COLORS.length] }}
                  />
                  <strong>{c.label} ${c.share}</strong>
                  <span className="text-[var(--text-muted)]">({c.parts})</span>
                </div>
              ))}
            </div>

            {/* 5-Stage Visual Flow */}
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-5">
              {eco.datacenter.stages.map((st, idx) => {
                const active = activeStage?.id === st.id;
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setSelectedStageId(st.id)}
                    className={`flex cursor-pointer flex-col items-start gap-1 rounded-[var(--radius-control)] border p-3 text-left ${
                      active
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-subtle)]/50 hover:border-[var(--border-strong)]'
                    }`}
                  >
                    <span className="font-mono text-[10.5px] font-semibold text-[var(--accent)]">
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
            {activeStage ? (
              <div className="mt-3 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/40 p-3 text-[12.5px]">
                <strong className="text-[var(--text-primary)]">{activeStage.label}</strong>
                {activeStage.capexParts ? (
                  <p className="mt-1 mb-0 text-[var(--text-secondary)]">{activeStage.capexParts}</p>
                ) : (
                  <p className="mt-1 mb-0 text-[var(--text-secondary)]">
                    하이퍼스케일러의 설비투자(CapEx) 예산이 앞단 전력·냉각·네트워크·반도체 4개 단계로 흘러갑니다.
                  </p>
                )}
              </div>
            ) : null}
          </section>

          {/* Bottleneck Lead-Time Horizontal Range Bar Chart */}
          <section className="aio-card p-4 sm:p-5">
            <h3 className="m-0 text-[16px] font-bold text-[var(--text-primary)]">
              공급망 병목 리드타임 (대기 기간 · 주 단위)
            </h3>
            <p className="mt-0.5 mb-3 text-[12px] text-[var(--text-muted)]">
              기다리는 시간이 길수록 증설이 어려운 희소 병목입니다. · {eco.datacenter.leadTimesSource}
            </p>
            <div className="space-y-2.5 tabular">
              {eco.datacenter.leadTimes.map((lt) => {
                const leftPct = (lt.minWeeks / maxLeadWeeks) * 100;
                const widthPct = Math.max(2, ((lt.maxWeeks - lt.minWeeks) / maxLeadWeeks) * 100);
                const isSevere = lt.maxWeeks >= 100;
                return (
                  <div key={lt.item} className="grid grid-cols-[120px_minmax(0,1fr)_86px] items-center gap-3 text-[12px]">
                    <span className="truncate font-semibold text-[var(--text-primary)]">{lt.item}</span>
                    <div className="relative h-3.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                      <div
                        className="absolute bottom-0 top-0 rounded-full"
                        style={{
                          left: `${leftPct}%`,
                          width: `${widthPct}%`,
                          backgroundColor: isSevere ? 'var(--status-bad)' : lt.balanced ? 'var(--status-good)' : 'var(--accent)',
                        }}
                      />
                    </div>
                    <span className="text-right font-semibold text-[var(--text-secondary)]">
                      {lt.minWeeks}~{lt.maxWeeks}주
                    </span>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      ) : null}

      {/* MAP 3: Capital Circularity Hub (43 Dated Verified Edges) */}
      {subTab === 'capital' ? (
        <section className="aio-card p-4 sm:p-5">
          <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="m-0 text-[16px] font-bold text-[var(--text-primary)]">
                AI 자본순환 · 투자·구매 약정 허브 ({eco.capitalFlows.edges.length}건)
              </h3>
              <p className="mt-0.5 mb-0 text-[12px] text-[var(--text-muted)]">
                기준일 {eco.capitalFlows.reviewedAt} · {eco.capitalFlows.boundary}
              </p>
            </div>
          </div>

          {/* Company Selector Chips */}
          <div className="mb-4 flex flex-wrap gap-1.5">
            {capCompanyList.slice(0, 16).map((c) => {
              const active = c.id === effectiveCompanyId;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelectedCompanyId(c.id)}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-[var(--radius-pill)] border px-3 py-1 text-[12px] font-semibold ${
                    active
                      ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-primary)] hover:border-[var(--accent)]'
                  }`}
                >
                  <span>{c.name}</span>
                  <span className={`tabular text-[10.5px] ${active ? 'opacity-90' : 'text-[var(--text-muted)]'}`}>
                    {c.degree}
                  </span>
                </button>
              );
            })}
          </div>

          {/* 3-Column Inflow -> Center Hub -> Outflow */}
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1fr)_180px_minmax(0,1fr)]">
            {/* Incoming */}
            <div className="flex flex-col gap-2">
              <div className="text-[12px] font-bold text-[var(--status-good)]">
                들어오는 자금 · 공급 ({incomingEdges.length}건)
              </div>
              {incomingEdges.length === 0 ? (
                <div className="rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/40 p-4 text-center text-[12px] text-[var(--text-muted)]">
                  기록된 유입 거래 없음
                </div>
              ) : (
                incomingEdges.map((e) => {
                  const amt = fmtAmount(e.amount, e.unit);
                  const fromInfo = capNodeName.get(e.from);
                  return (
                    <article
                      key={e.id}
                      className="rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 text-[12px]"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <strong className="text-[var(--text-primary)]">{fromInfo?.name ?? e.from}</strong>
                        <div className="flex items-center gap-1.5">
                          <StatusBadge tone="good" className="px-1.5 py-0 text-[10px]">
                            {e.kindKo}
                          </StatusBadge>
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

            {/* Center Node */}
            <div className="flex flex-col items-center justify-center self-start rounded-[var(--radius-control)] border-2 border-[var(--accent)] bg-[var(--accent-soft)]/50 px-4 py-6 text-center lg:sticky lg:top-6">
              <div className="text-[10.5px] font-semibold uppercase tracking-wide text-[var(--accent)]">선택 허브</div>
              <div className="mt-1 text-[17px] font-bold text-[var(--text-primary)]">
                {capNodeName.get(effectiveCompanyId)?.name ?? effectiveCompanyId}
              </div>
              {capNodeName.get(effectiveCompanyId)?.listed ? (
                <Link
                  to={`/stock/${encodeURIComponent(effectiveCompanyId)}`}
                  className="mt-2 rounded-[var(--radius-control)] bg-[var(--bg-surface)] px-2.5 py-1 font-mono text-[11px] font-semibold text-[var(--accent)] no-underline hover:underline"
                >
                  {effectiveCompanyId} 종목 보기 →
                </Link>
              ) : (
                <span className="mt-1 text-[11px] text-[var(--text-muted)]">비상장</span>
              )}
            </div>

            {/* Outgoing */}
            <div className="flex flex-col gap-2">
              <div className="text-[12px] font-bold text-[var(--accent)]">
                나가는 투자 · 구매 약정 ({outgoingEdges.length}건)
              </div>
              {outgoingEdges.length === 0 ? (
                <div className="rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/40 p-4 text-center text-[12px] text-[var(--text-muted)]">
                  기록된 유출 약정 없음
                </div>
              ) : (
                outgoingEdges.map((e) => {
                  const amt = fmtAmount(e.amount, e.unit);
                  const toInfo = capNodeName.get(e.to);
                  return (
                    <article
                      key={e.id}
                      className="rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 text-[12px]"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <strong className="text-[var(--text-primary)]">→ {toInfo?.name ?? e.to}</strong>
                        <div className="flex items-center gap-1.5">
                          <StatusBadge tone="accent" className="px-1.5 py-0 text-[10px]">
                            {e.kindKo}
                          </StatusBadge>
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
        </section>
      ) : null}
    </div>
  );
}
