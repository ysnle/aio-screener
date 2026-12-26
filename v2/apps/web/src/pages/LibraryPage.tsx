import { pagePanel, pageTab } from '@/components/page-tabs';
import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import type { LibrarySnapshot } from '@aio/contracts';
import type { DataResource } from '@/data/hooks';
import { DataBoundary } from '@/components/DataBoundary';
import { PrinciplesExplorer } from '@/components/PrinciplesExplorer';
import { AiEcosystemAtlas } from '@/components/AiEcosystemAtlas';
import { InstitutionalOutlooks2027 } from '@/components/InstitutionalOutlooks2027';
import { MastersExplorer } from '@/components/MastersExplorer';
import { GlossaryExplorer } from '@/components/GlossaryExplorer';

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

interface LibraryPageProps {
  readonly snapshotId: string | null;
  readonly libraryResource: DataResource<LibrarySnapshot>;
  readonly spxClose?: number | null;
  readonly onAskAi?: (section?: string, prompt?: string) => void;
}

export function LibraryPage({ snapshotId, libraryResource, spxClose, onAskAi }: LibraryPageProps) {
  const [searchParams, setSearchParams] = useSearchParams();
  const rawTab = searchParams.get('tab');
  const activeTab: LibraryTab =
    rawTab === 'atlas' || rawTab === 'outlooks' || rawTab === 'masters' || rawTab === 'glossary'
      ? rawTab
      : 'principles';

  const library = libraryResource.data;
  const [principleQuery, setPrincipleQuery] = useState(rawTab !== 'glossary' ? (searchParams.get('q') ?? '') : '');
  const [selectedLayer, setSelectedLayer] = useState<number | null>(null);
  const [selectedManagerId, setSelectedManagerId] = useState<string>(searchParams.get('manager') ?? '');
  const [glossaryQuery, setGlossaryQuery] = useState(rawTab === 'glossary' ? (searchParams.get('q') ?? '') : '');

  useEffect(() => {
    const q = searchParams.get('q');
    const tabParam = searchParams.get('tab');
    if (q !== null) {
      if (tabParam === 'glossary') {
        setGlossaryQuery(q);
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

  const handleSelectManager = (id: string) => {
    setSelectedManagerId(id);
    const next = new URLSearchParams(searchParams);
    next.set('tab', 'masters');
    next.set('manager', id);
    setSearchParams(next, { replace: true });
  };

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

  return (
    <div className="flex flex-col">
      <div className="aio-tabbar" role="tablist" aria-label="리서치 탭">
        {(
          [
            ['principles', `원리 글${library ? ` (${library.principles.length})` : ''}`],
            ['atlas', 'AI 생태계 지도'],
            [
              'outlooks',
              `2027 기관 전망${library?.institutionalOutlooks2027 ? ` (${library.institutionalOutlooks2027.reports.length})` : ''}`,
            ],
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
            <span className="sm:hidden" aria-hidden="true">{{principles:'원리',atlas:'AI 지도',outlooks:'전망',masters:'13F',glossary:'용어'}[id]}</span>
            <span className="max-sm:sr-only">{label}</span>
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
            <PrinciplesExplorer
              principles={library.principles}
              initialQuery={principleQuery}
              onAskAi={onAskAi ? (p) => onAskAi('principles', p) : undefined}
            />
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
                  <aside className="aio-card flex flex-col gap-1 p-3 lg:sticky lg:top-[calc(var(--topbar-h)+16px)] lg:self-start">
                    <h2 className="m-0 px-2 py-1.5 text-[13px] font-bold text-[var(--text-primary)]">
                      산업 계층 목차
                    </h2>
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
                        <span className="tabular shrink-0 text-[11px] text-[var(--text-muted)]">
                          {nodes.length}
                        </span>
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
                              <span className="mr-1.5 font-mono text-[13px] font-semibold text-[var(--accent)]">
                                L{layerNum}
                              </span>
                              {ATLAS_LAYER_KO[layerNum] ?? `Layer ${layerNum}`}
                            </h3>
                            <span className="tabular text-[11px] text-[var(--text-muted)]">
                              {nodes.length}개 노드
                            </span>
                          </div>
                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                            {nodes.map((node) => (
                              <div
                                key={node.id}
                                className="flex flex-col justify-between gap-2.5 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/80 p-3.5"
                              >
                                <div>
                                  <div className="text-[13.5px] font-bold text-[var(--text-primary)]">
                                    {node.label}
                                  </div>
                                  <p className="mt-1 mb-0 text-[12px] leading-snug text-[var(--text-secondary)]">
                                    {node.role}
                                  </p>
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
              spxClose={spxClose}
              onAskAi={onAskAi ? (p) => onAskAi('outlooks2027', p) : undefined}
            />
          ) : null}

          {library && activeTab === 'masters' ? (
            <MastersExplorer
              snapshotId={snapshotId}
              masters={library.masters}
              selectedManagerId={selectedManagerId}
              onSelectManager={handleSelectManager}
              onAskAi={onAskAi ? (p) => onAskAi('masters-13f', p) : undefined}
            />
          ) : null}

          {library && activeTab === 'glossary' ? (
            <GlossaryExplorer
              glossary={library.glossary}
              query={glossaryQuery}
              onQueryChange={setGlossaryQuery}
              onAskAi={onAskAi ? (p) => onAskAi('glossary', p) : undefined}
            />
          ) : null}
        </DataBoundary>
      </div>
    </div>
  );
}
