import { pagePanel, pageTab } from '@/components/page-tabs';
import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Info, Search } from 'lucide-react';
import type { LibrarySnapshot } from '@aio/contracts';
import { useMasterShard, type DataResource } from '@/data/hooks';
import { DataBoundary } from '@/components/DataBoundary';
import { AiEcosystemAtlas } from '@/components/AiEcosystemAtlas';
import { InstitutionalOutlooks2027 } from '@/components/InstitutionalOutlooks2027';
import { SignedPctText, StatusBadge } from '@/components/StatusBadge';
import {
  decodeHtmlEntities,
  formatCompactMoney,
  formatFullDate,
  MASTER_ACTION_KO,
} from '@/lib/format';

type LibraryTab = 'principles' | 'atlas' | 'outlooks' | 'masters' | 'glossary';

const ATLAS_LAYER_KO: Readonly<Record<number, string>> = {
  1: '전력·냉각·데이터센터 인프라',
  2: '반도체 설계·IP·EDA',
  3: '반도체 장비·소재',
  4: '파운드리·첨단 패키징',
  5: '연산·메모리·네트워킹 (GPU·HBM)',
  6: '파운데이션 모델·클라우드·플랫폼',
  7: 'AI 응용·소프트웨어·로보틱스',
};

function renderPrincipleBlocks(bodyMarkdown: string, summary: string) {
  const blocks = bodyMarkdown
    .split(/\n{2,}/)
    .map((b) => b.trim())
    .filter((b) => b.length > 0);
  const normSummary = summary.replace(/\s+/g, ' ').trim();
  const filtered =
    blocks.length > 1 && blocks[0]!.replace(/\s+/g, ' ').trim() === normSummary
      ? blocks.slice(1)
      : blocks;

  return filtered.map((block, idx) => {
    const lines = block.split('\n');
    const first = lines[0]?.trim() ?? '';
    const headingMatch = /^\*\*(.+?)\*\*$/.exec(first);
    if (headingMatch) {
      const rest = lines.slice(1).join('\n').trim();
      return (
        <section key={idx} className="space-y-1.5">
          <h3 className="m-0 text-[15px] font-bold tracking-[-0.015em] text-[var(--text-primary)]">
            {headingMatch[1]}
          </h3>
          {rest ? (
            <p className="m-0 whitespace-pre-wrap text-[14.5px] leading-[1.78] text-[var(--text-primary)]">
              {rest.replace(/\*\*(.+?)\*\*/g, '$1')}
            </p>
          ) : null}
        </section>
      );
    }
    return (
      <p key={idx} className="m-0 whitespace-pre-wrap text-[14.5px] leading-[1.78] text-[var(--text-primary)]">
        {block.replace(/\*\*(.+?)\*\*/g, '$1')}
      </p>
    );
  });
}

interface LibraryPageProps {
  readonly snapshotId: string | null;
  readonly libraryResource: DataResource<LibrarySnapshot>;
  readonly onAskAi?: (section?: string, prompt?: string) => void;
}

export function LibraryPage({ snapshotId, libraryResource, onAskAi }: LibraryPageProps) {
  const [searchParams, setSearchParams] = useSearchParams();
  const rawTab = searchParams.get('tab');
  const activeTab: LibraryTab =
    rawTab === 'atlas' || rawTab === 'outlooks' || rawTab === 'masters' || rawTab === 'glossary'
      ? rawTab
      : 'principles';

  const library = libraryResource.data;
  const [principleQuery, setPrincipleQuery] = useState(rawTab !== 'glossary' ? (searchParams.get('q') ?? '') : '');
  const [selectedPrincipleId, setSelectedPrincipleId] = useState<string | null>(null);
  const [selectedLayer, setSelectedLayer] = useState<number | null>(null);
  const [managerSearch, setManagerSearch] = useState('');
  const [selectedManagerId, setSelectedManagerId] = useState<string>(searchParams.get('manager') ?? '');
  const [glossaryQuery, setGlossaryQuery] = useState(rawTab === 'glossary' ? (searchParams.get('q') ?? '') : '');
  const [glossaryCat, setGlossaryCat] = useState('ALL');

  useEffect(() => {
    const q = searchParams.get('q');
    const tabParam = searchParams.get('tab');
    if (q !== null) {
      if (tabParam === 'glossary') {
        setGlossaryQuery(q);
        setGlossaryCat('ALL');
      } else {
        setPrincipleQuery(q);
      }
    }
    const mgr = searchParams.get('manager');
    if (mgr) setSelectedManagerId(mgr);
  }, [searchParams]);

  useEffect(() => {
    if (library && !selectedManagerId && library.masters[0]) {
      setSelectedManagerId(library.masters[0].id);
    }
  }, [library, selectedManagerId]);

  const setTab = (tab: LibraryTab) => {
    const next = new URLSearchParams(searchParams);
    next.set('tab', tab);
    setSearchParams(next, { replace: true });
  };

  const filteredPrinciples = useMemo(() => {
    if (!library) return [];
    const q = principleQuery.trim().toLowerCase();
    return library.principles.filter(
      (p) =>
        !q ||
        p.title.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.summary.toLowerCase().includes(q),
    );
  }, [library, principleQuery]);

  const activePrinciple = useMemo(() => {
    if (filteredPrinciples.length === 0) return null;
    return filteredPrinciples.find((p) => p.id === selectedPrincipleId) ?? filteredPrinciples[0]!;
  }, [filteredPrinciples, selectedPrincipleId]);

  const atlasLayers = useMemo(() => {
    if (!library) return [];
    const map = new Map<number, LibrarySnapshot['atlas']['nodes'][number][]>();
    for (const node of library.atlas.nodes) {
      const arr = map.get(node.layer) ?? [];
      arr.push(node);
      map.set(node.layer, arr);
    }
    return Array.from(map.entries()).sort((a, b) => a[0] - b[0]);
  }, [library]);

  const filteredManagers = useMemo(() => {
    if (!library) return [];
    const q = managerSearch.trim().toLowerCase();
    return library.masters.filter((m) => {
      const cleanFirm = decodeHtmlEntities(m.firm).toLowerCase();
      const cleanName = decodeHtmlEntities(m.name).toLowerCase();
      return !q || cleanFirm.includes(q) || cleanName.includes(q);
    });
  }, [library, managerSearch]);

  const selectedManager = useMemo(() => {
    if (!library) return null;
    return library.masters.find((m) => m.id === selectedManagerId) ?? filteredManagers[0] ?? null;
  }, [filteredManagers, library, selectedManagerId]);

  const shardResource = useMasterShard(
    activeTab === 'masters' ? snapshotId : null,
    activeTab === 'masters' && selectedManager ? selectedManager.shardPath : null,
  );

  // Merge both `holdings` and `topHoldings` so real 13F shard files render cleanly!
  const masterRows = useMemo(() => {
    const data = shardResource.data;
    if (!data) return [];
    if (data.holdings.length > 0) return data.holdings;
    return data.topHoldings ?? [];
  }, [shardResource.data]);

  const glossaryCategories = useMemo(() => {
    if (!library) return [];
    return Array.from(new Set(library.glossary.map((g) => g.category))).sort();
  }, [library]);

  const filteredGlossary = useMemo(() => {
    if (!library) return [];
    const q = glossaryQuery.trim().toLowerCase();
    return library.glossary.filter((g) => {
      if (glossaryCat !== 'ALL' && g.category !== glossaryCat) return false;
      if (!q) return true;
      return (
        g.term.toLowerCase().includes(q) ||
        g.definition.toLowerCase().includes(q) ||
        g.aliases.some((a) => a.toLowerCase().includes(q))
      );
    });
  }, [glossaryCat, glossaryQuery, library]);

  return (
    <div className="flex flex-col">
      <div className="aio-tabbar" role="tablist" aria-label="리서치 탭">
        {(
          [
            ['principles', `원리 글${library ? ` (${library.principles.length})` : ''}`],
            ['atlas', 'AI 생태계 지도'],
            ['outlooks', `2027 기관 전망${library?.institutionalOutlooks2027 ? ` (${library.institutionalOutlooks2027.reports.length})` : ''}`],
            ['masters', `대가 보유 종목 (13F)${library ? ` · ${library.masters.length}` : ''}`],
            ['glossary', `용어 사전${library ? ` (${library.glossary.length})` : ''}`],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            {...pageTab(id, activeTab)}
            onClick={() => setTab(id)}
            className="aio-tab-btn"
          >
            {label}
          </button>
        ))}
      </div>

      <div {...pagePanel(activeTab)} className="mx-auto w-full max-w-[1440px] p-4 sm:p-5">
        <DataBoundary
          status={libraryResource.status}
          error={libraryResource.error}
          asOf={libraryResource.asOf}
          retry={libraryResource.retry}
          skeletonCards={2}
          skeletonHeight={260}
        >
          {library && activeTab === 'principles' ? (
            <div className="grid grid-cols-1 gap-4 lg:h-[calc(100dvh-148px)] lg:min-h-[560px] lg:grid-cols-[330px_minmax(0,1fr)]">
              <aside className="aio-card flex min-h-0 flex-col gap-3 p-4">
                <div className="flex items-center justify-between">
                  <h2 className="m-0 text-[15px] font-bold text-[var(--text-primary)]">검증 완료 원리</h2>
                  <span className="tabular text-[12px] text-[var(--text-muted)]">총 {library.principles.length}편</span>
                </div>
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
                  <input
                    type="text"
                    value={principleQuery}
                    onChange={(e) => setPrincipleQuery(e.target.value)}
                    placeholder="원리·주제 검색"
                    className="h-8 w-full rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)] pl-8 pr-2.5 text-[12px]"
                  />
                </div>
                <div className="aio-scroll max-h-[50vh] flex-1 space-y-1 overflow-y-auto pr-2 lg:max-h-none">
                  {filteredPrinciples.map((entry) => (
                    <button
                      key={entry.id}
                      type="button"
                      onClick={() => setSelectedPrincipleId(entry.id)}
                      className={`w-full cursor-pointer rounded-[var(--radius-control)] border-0 px-3 py-2 text-left ${
                        activePrinciple?.id === entry.id
                          ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                          : 'bg-transparent text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]'
                      }`}
                    >
                      <div className="text-[11px] font-medium text-[var(--text-muted)]">{entry.category}</div>
                      <div className="text-[13px] font-semibold leading-snug">{entry.title}</div>
                    </button>
                  ))}
                  {filteredPrinciples.length === 0 ? (
                    <p className="m-0 px-2 py-4 text-center text-[12px] text-[var(--text-muted)]">일치하는 글이 없습니다.</p>
                  ) : null}
                </div>
              </aside>

              <article className="aio-card aio-scroll flex min-h-0 flex-col overflow-y-auto p-5 sm:p-7">
                {activePrinciple ? (
                  <div className="max-w-[68ch] space-y-5">
                    <header className="space-y-3 border-b border-[var(--border-subtle)] pb-4">
                      <div className="flex flex-wrap items-center gap-2">
                        <StatusBadge tone="accent">{activePrinciple.category}</StatusBadge>
                        <span className="tabular text-[12px] text-[var(--text-muted)]">
                          검증일 {formatFullDate(activePrinciple.verifiedAt)}
                        </span>
                      </div>
                      <h2 className="m-0 text-[22px] font-bold leading-snug tracking-[-0.025em] text-[var(--text-primary)]">
                        {activePrinciple.title}
                      </h2>
                      <div className="rounded-[var(--radius-control)] border-l-2 border-[var(--accent)] bg-[var(--bg-subtle)]/80 px-3.5 py-2.5 text-[13.5px] leading-relaxed text-[var(--text-secondary)]">
                        {activePrinciple.summary}
                      </div>
                    </header>
                    <div className="space-y-4">
                      {renderPrincipleBlocks(activePrinciple.bodyMarkdown, activePrinciple.summary)}
                    </div>
                    {activePrinciple.sources.length > 0 ? (
                      <footer className="border-t border-[var(--border-subtle)] pt-3 text-[12px] text-[var(--text-muted)]">
                        <strong className="text-[var(--text-secondary)]">참고 출처: </strong>
                        {activePrinciple.sources.join(' · ')}
                      </footer>
                    ) : null}
                  </div>
                ) : (
                  <p className="m-0 text-[13px] text-[var(--text-secondary)]">표시할 검증 완료 원리 글이 없습니다.</p>
                )}
              </article>
            </div>
          ) : null}

          {library && activeTab === 'atlas' ? (
            <div className="flex flex-col gap-5">
              <AiEcosystemAtlas
                eco={library.aiEcosystem}
                onAskAi={onAskAi ? (p) => onAskAi('ai-chain', p) : undefined}
              />

              <details className="aio-card p-4">
                <summary className="cursor-pointer text-[13.5px] font-bold text-[var(--text-primary)]">
                  세부 기술 분류 디렉토리 (L1~L7 전체 {library.atlas.nodes.length}개 노드)
                </summary>
                <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-[260px_minmax(0,1fr)]">
              {/* Always-visible desktop domain index */}
              <aside className="aio-card flex flex-col gap-1 p-3 lg:sticky lg:top-[calc(var(--topbar-h)+16px)] lg:self-start">
                <h2 className="m-0 px-2 py-1.5 text-[13px] font-bold text-[var(--text-primary)]">산업 계층 목차</h2>
                <button
                  type="button"
                  onClick={() => setSelectedLayer(null)}
                  className={`cursor-pointer rounded-[var(--radius-control)] border-0 px-2.5 py-1.5 text-left text-[12.5px] font-medium ${
                    selectedLayer === null
                      ? 'bg-[var(--accent-soft)] font-semibold text-[var(--accent)]'
                      : 'bg-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]'
                  }`}
                >
                  전체 계층 ({atlasLayers.length})
                </button>
                {atlasLayers.map(([layerNum, nodes]) => (
                  <button
                    key={layerNum}
                    type="button"
                    onClick={() => setSelectedLayer(layerNum)}
                    className={`flex cursor-pointer items-center justify-between gap-2 rounded-[var(--radius-control)] border-0 px-2.5 py-1.5 text-left text-[12.5px] font-medium ${
                      selectedLayer === layerNum
                        ? 'bg-[var(--accent-soft)] font-semibold text-[var(--accent)]'
                        : 'bg-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]'
                    }`}
                  >
                    <span className="truncate">
                      L{layerNum} · {ATLAS_LAYER_KO[layerNum] ?? `계층 ${layerNum}`}
                    </span>
                    <span className="tabular shrink-0 text-[11px] text-[var(--text-muted)]">{nodes.length}</span>
                  </button>
                ))}
              </aside>

              <div className="flex flex-col gap-4">
                {atlasLayers
                  .filter(([layerNum]) => selectedLayer === null || selectedLayer === layerNum)
                  .map(([layerNum, nodes]) => (
                    <section key={layerNum} className="aio-card p-4 sm:p-5">
                      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
                        <h3 className="m-0 text-[16px] font-bold text-[var(--text-primary)]">
                          <span className="mr-1.5 font-mono text-[13px] font-semibold text-[var(--accent)]">L{layerNum}</span>
                          {ATLAS_LAYER_KO[layerNum] ?? `Layer ${layerNum}`}
                        </h3>
                        <span className="tabular text-[11px] text-[var(--text-muted)]">{nodes.length}개 노드</span>
                      </div>
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                        {nodes.map((node) => (
                          <div
                            key={node.id}
                            className="flex flex-col justify-between gap-2.5 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/80 p-3.5"
                          >
                            <div>
                              <div className="text-[13.5px] font-bold text-[var(--text-primary)]">{node.label}</div>
                              <p className="mt-1 mb-0 text-[12px] leading-snug text-[var(--text-secondary)]">{node.role}</p>
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              {node.symbols.map((sym) => {
                                const isKr = /\.(KS|KQ)$/i.test(sym);
                                return (
                                  <Link
                                    key={sym}
                                    to={`/stock/${encodeURIComponent(sym)}`}
                                    className="inline-flex items-center gap-1 rounded-[4px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[var(--text-primary)] no-underline hover:border-[var(--accent)] hover:text-[var(--accent)]"
                                  >
                                    <span>{sym}</span>
                                    {isKr ? (
                                      <span className="rounded bg-[var(--accent-soft)] px-1 py-0 font-sans text-[9.5px] font-semibold text-[var(--accent)]">
                                        한국
                                      </span>
                                    ) : null}
                                  </Link>
                                );
                              })}
                            </div>
                          </div>
                        ))}
                      </div>
                    </section>
                  ))}
              </div>
            </div>
              </details>
            </div>
          ) : null}

          {library && activeTab === 'outlooks' ? (
            <InstitutionalOutlooks2027
              data={library.institutionalOutlooks2027}
              onAskAi={onAskAi ? (p) => onAskAi('outlooks2027', p) : undefined}
            />
          ) : null}

          {library && activeTab === 'masters' ? (
            <div className="flex flex-col gap-4">
              {/* ALWAYS-VISIBLE Manager Selector & Search Bar Above the Fold */}
              <section className="aio-card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex min-w-0 flex-1 flex-col gap-2 sm:flex-row sm:items-center">
                  <div className="relative shrink-0 sm:w-[220px]">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
                    <input
                      type="text"
                      value={managerSearch}
                      onChange={(e) => setManagerSearch(e.target.value)}
                      placeholder="운용사·매니저 검색"
                      aria-label="13F 운용사 검색"
                      className="h-10 w-full rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)] pl-8 pr-2.5 text-[13px]"
                    />
                  </div>
                  <select
                    value={selectedManager?.id ?? ''}
                    onChange={(e) => setSelectedManagerId(e.target.value)}
                    aria-label="13F 운용사 선택"
                    className="h-10 min-w-0 flex-1 truncate rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-[13px] font-semibold text-[var(--text-primary)] sm:max-w-[440px]"
                  >
                    {filteredManagers.map((m) => (
                      <option key={m.id} value={m.id}>
                        {decodeHtmlEntities(m.firm)} — {decodeHtmlEntities(m.name)} ({m.holdingCount.toLocaleString('en-US')}종목)
                      </option>
                    ))}
                  </select>
                </div>

                {selectedManager ? (
                  <div className="flex shrink-0 flex-wrap items-center gap-3 text-[12px] text-[var(--text-secondary)]">
                    <span className="tabular">
                      총 평가액{' '}
                      <strong className="text-[var(--text-primary)]">
                        {formatCompactMoney(selectedManager.totalValueUsd, 'USD')}
                      </strong>
                    </span>
                    <span className="tabular">공시일 {formatFullDate(selectedManager.latestFilingDate)}</span>
                  </div>
                ) : null}
              </section>

              {/* Honest 13F Lag Disclaimer */}
              <div className="flex items-start gap-2 rounded-[var(--radius-control)] border border-[var(--status-warn-border)] bg-[var(--status-warn-bg)] px-3.5 py-2.5 text-[12px] text-[var(--status-warn)]">
                <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  SEC 13F 보고서는 분기 말 기준 최대 <strong>45일 지연 공시</strong>되며 미국 상장 매수(Long) 지분만 포함합니다. 공매도·파생상품·해외 주식은 반영되지 않으므로 현재 보유와 다를 수 있습니다.
                </span>
              </div>

              <DataBoundary
                status={shardResource.status}
                error={shardResource.error}
                asOf={shardResource.asOf}
                retry={shardResource.retry}
                skeletonHeight={280}
              >
                {shardResource.data ? (
                  <section className="aio-card p-4 sm:p-5">
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                      <h3 className="m-0 text-[16px] font-bold text-[var(--text-primary)]">
                        {decodeHtmlEntities(selectedManager?.firm ?? shardResource.data.firm ?? '보유 종목')} 상위 보유 ({masterRows.length}건)
                      </h3>
                      {shardResource.data.totalValueUsd ? (
                        <span className="tabular text-[12px] text-[var(--text-muted)]">
                          전체 공시 {shardResource.data.holdingCount?.toLocaleString('en-US') ?? masterRows.length}종목 기준 비중
                        </span>
                      ) : null}
                    </div>
                    {masterRows.length === 0 ? (
                      <p className="m-0 py-6 text-center text-[13px] text-[var(--text-secondary)]">
                        표시할 보유 종목이 없습니다.
                      </p>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full min-w-[640px] border-collapse text-[13px] tabular">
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
                            {masterRows.slice(0, 60).map((h, i) => {
                              const sym = (h.symbol ?? h.ticker ?? '').toUpperCase();
                              const val = h.valueUsd ?? h.value ?? null;
                              const totalUsd = shardResource.data?.totalValueUsd ?? selectedManager?.totalValueUsd ?? null;
                              const wt =
                                h.weightPct ??
                                h.weight ??
                                (val !== null && totalUsd !== null && totalUsd > 0 ? (val / totalUsd) * 100 : null);
                              const chg = h.changePct ?? h.deltaPct ?? null;
                              const rawAction = (h.action ?? h.activity ?? h.status ?? '').toUpperCase();
                              const actionLabel = MASTER_ACTION_KO[rawAction] ?? (h.activity ?? h.status ?? h.action ?? '—');
                              const actionTone =
                                rawAction === 'NEW' || rawAction === 'ADDED' || rawAction === 'INCREASED'
                                  ? 'good'
                                  : rawAction === 'REDUCED' || rawAction === 'SOLD'
                                    ? 'warn'
                                    : 'muted';
                              return (
                                <tr key={`${sym || h.cusip || i}`} className="hover:bg-[var(--bg-subtle)]">
                                  <td className="py-2 pr-2 font-mono text-[11.5px] text-[var(--text-muted)]">
                                    {h.rank ?? i + 1}
                                  </td>
                                  <td className="px-2 py-2 font-mono font-bold">
                                    {sym ? (
                                      <Link
                                        to={`/stock/${encodeURIComponent(sym)}`}
                                        className="text-[var(--accent)] no-underline hover:underline"
                                      >
                                        {sym}
                                      </Link>
                                    ) : (
                                      <span className="text-[var(--text-muted)]">—</span>
                                    )}
                                  </td>
                                  <td className="max-w-[260px] truncate px-2 py-2 text-[var(--text-primary)]">
                                    {decodeHtmlEntities(h.name ?? h.issuer ?? '—')}
                                  </td>
                                  <td className="px-2 py-2 text-right font-medium">{formatCompactMoney(val, 'USD')}</td>
                                  <td className="px-2 py-2 text-right text-[var(--text-secondary)]">
                                    {wt !== null ? `${wt.toFixed(2)}%` : '—'}
                                  </td>
                                  <td className="px-2 py-2 text-right">
                                    <SignedPctText value={chg} decimals={1} />
                                  </td>
                                  <td className="pl-2 py-2 text-right">
                                    {actionLabel !== '—' ? (
                                      <StatusBadge tone={actionTone} className="px-1.5 py-0 text-[11px]">
                                        {actionLabel}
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
                    )}
                  </section>
                ) : null}
              </DataBoundary>
            </div>
          ) : null}
          {library && activeTab === 'glossary' ? (
            <div className="flex flex-col gap-4">
              <section className="aio-card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="relative flex-1 sm:max-w-[380px]">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                  <input
                    type="text"
                    value={glossaryQuery}
                    onChange={(e) => setGlossaryQuery(e.target.value)}
                    placeholder="용어, 영문 약어, 설명 검색 (예: PCE, OAS, VCP, RRG)"
                    className="h-9 w-full rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)] pl-9 pr-3 text-[13px]"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setGlossaryCat('ALL')}
                    className={`cursor-pointer rounded-[var(--radius-pill)] border px-2.5 py-1 text-[11.5px] font-medium ${
                      glossaryCat === 'ALL'
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] font-semibold text-[var(--accent)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                    }`}
                  >
                    전체 ({library.glossary.length})
                  </button>
                  {glossaryCategories.slice(0, 10).map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setGlossaryCat(cat)}
                      className={`cursor-pointer rounded-[var(--radius-pill)] border px-2.5 py-1 text-[11.5px] font-medium ${
                        glossaryCat === cat
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] font-semibold text-[var(--accent)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </section>

              {filteredGlossary.length === 0 ? (
                <div className="aio-card p-8 text-center text-[13px] text-[var(--text-secondary)]">
                  검색 조건에 맞는 용어가 없습니다.
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
                  {filteredGlossary.slice(0, 120).map((entry) => (
                    <article
                      key={`${entry.category}-${entry.term}`}
                      className="aio-card flex flex-col gap-2 p-4"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="m-0 text-[14.5px] font-bold text-[var(--text-primary)]">{entry.term}</h3>
                        <StatusBadge tone="muted" className="shrink-0 px-1.5 py-0 text-[10px]">
                          {entry.category}
                        </StatusBadge>
                      </div>
                      <p className="m-0 text-[13px] leading-relaxed text-[var(--text-secondary)]">
                        {entry.definition}
                      </p>
                      {entry.example ? (
                        <p className="m-0 rounded-[var(--radius-control)] bg-[var(--bg-subtle)] px-2.5 py-1.5 text-[11.5px] leading-snug text-[var(--text-muted)]">
                          예: {entry.example}
                        </p>
                      ) : null}
                      {entry.aliases.length > 0 ? (
                        <div className="text-[11px] text-[var(--text-muted)]">
                          관련어: {entry.aliases.slice(0, 4).join(', ')}
                        </div>
                      ) : null}
                    </article>
                  ))}
                </div>
              )}
            </div>
          ) : null}
        </DataBoundary>
      </div>
    </div>
  );
}
