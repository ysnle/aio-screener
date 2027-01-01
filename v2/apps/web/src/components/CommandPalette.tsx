import { stockNameMatches } from '@/lib/stock-names';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Briefcase,
  Building2,
  CalendarClock,
  Clock,
  LineChart,
  Search,
  SlidersHorizontal,
  Sparkles,
  Tag,
  X,
} from 'lucide-react';
import type { DailyBrief, LibrarySnapshot, ScreenerStockRow } from '@aio/contracts';
import { calendarDay, releaseDayKst } from '@/lib/brief-calendar';
import { kstWallClock } from '@aio/domain';
import { isValidExactTicker } from '@/data/chart-history';
import { computeDDay, formatShortDate, sectorLabelKo } from '@/lib/format';
import { DEFAULT_PRESETS } from '@/lib/screener-presets';
import { useUserUniverse } from '@/lib/user-universe';
import { useVaultStore } from '@/store/vault';
import { SignedPctText, StatusBadge } from './StatusBadge';

type GlossaryEntry = LibrarySnapshot['glossary'][number];

interface PaletteItem {
  readonly id: string;
  readonly group: 'my' | 'catalyst' | 'recent' | 'jump' | 'stock' | 'screen' | 'principle' | 'glossary' | 'manager' | 'ai';
  readonly title: string;
  readonly subtitle: string;
  readonly ret1d?: number | null;
  readonly onSelect: () => void;
}

const GROUP_LABEL: Readonly<Record<PaletteItem['group'], string>> = {
  my: '내 보유 · 관심 종목',
  catalyst: '다가오는 핵심 일정',
  recent: '최근 본 종목',
  jump: '빠른 이동',
  stock: '종목',
  screen: '스크리너 프리셋',
  principle: '투자 원리 글',
  glossary: '용어 사전',
  manager: '13F 운용사',
  ai: 'AI 리서치 질문',
};

interface CommandPaletteProps {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly stocks: readonly ScreenerStockRow[];
  readonly library: LibrarySnapshot | null;
  readonly brief?: DailyBrief | null;
  readonly onAskAi?: (prompt: string) => void;
}

export function CommandPalette({ open, onClose, stocks, library, brief = null, onAskAi }: CommandPaletteProps) {
  const navigate = useNavigate();
  const recentSymbols = useVaultStore((s) => s.recentSymbols);
  const savedScreens = useVaultStore((s) => s.savedScreens);
  const universe = useUserUniverse();
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const [peekGlossary, setPeekGlossary] = useState<GlossaryEntry | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
      setPeekGlossary(null);
      window.setTimeout(() => inputRef.current?.focus(), 10);
    }
  }, [open]);

  const items = useMemo<PaletteItem[]>(() => {
    const q = query.trim().toLowerCase();
    const out: PaletteItem[] = [];

    if (!q) {
      const myOrdered = Array.from(new Set([...universe.heldSymbols, ...universe.watchedSymbols])).slice(0, 5);
      const mySet = new Set(myOrdered);
      for (const sym of myOrdered) {
        const match = stocks.find((s) => s.symbol === sym);
        const held = universe.heldMap.get(sym);
        const tag = held ? `보유 ${held.qty.toLocaleString('en-US')}주` : '관심 종목';
        const nm = match?.name && match.name !== sym ? `${match.name} · ${tag}` : tag;
        out.push({
          id: `my-${sym}`,
          group: 'my',
          title: sym,
          subtitle: nm,
          ret1d: match?.ret1d,
          onSelect: () => {
            navigate(`/stock/${encodeURIComponent(sym)}`);
            onClose();
          },
        });
      }

      if (brief?.calendarAhead && brief.calendarAhead.length > 0) {
        const todayIso = kstWallClock(Date.now()).date;
        const floor = calendarDay(brief, todayIso);
        const nextMajor = brief.calendarAhead
          .filter(
            (ev) =>
              releaseDayKst(ev) >= floor &&
              (ev.kind === 'central_bank' || ev.kind === 'macro' || ev.importance === 'high'),
          )
          .sort((a, b) => releaseDayKst(a).localeCompare(releaseDayKst(b)))[0];
        if (nextMajor) {
          out.push({
            id: `cat-${nextMajor.id}`,
            group: 'catalyst',
            title: `${nextMajor.title} (${computeDDay(releaseDayKst(nextMajor), floor)})`,
            subtitle: `${formatShortDate(releaseDayKst(nextMajor))} · ${nextMajor.timeKst?.replace(/^익일 /, '') ?? nextMajor.market} · 브리핑 일정으로 이동`,
            onSelect: () => {
              navigate('/today?focus=calendar');
              onClose();
            },
          });
        }
      }

      for (const sym of recentSymbols.filter((s) => !mySet.has(s.toUpperCase())).slice(0, 4)) {
        const match = stocks.find((s) => s.symbol === sym);
        out.push({
          id: `recent-${sym}`,
          group: 'recent',
          title: sym,
          subtitle: match?.name ?? '종목 워크스페이스',
          ret1d: match?.ret1d,
          onSelect: () => {
            navigate(`/stock/${encodeURIComponent(sym)}`);
            onClose();
          },
        });
      }
      const jumps: Array<{ id: string; title: string; subtitle: string; to: string }> = [
        { id: 'jump-today', title: '브리핑', subtitle: '어젯밤 시장 요약 · 핵심 사건', to: '/today' },
        { id: 'jump-market', title: '시장·테마', subtitle: '6축 판정 · 매크로 · RRG · AI 공급망', to: '/market' },
        { id: 'jump-screener', title: '스크리너 워크벤치', subtitle: '조건 필터 · 전일 대비 변화 추적', to: '/screener' },
        { id: 'jump-portfolio', title: '포트폴리오', subtitle: '보유 현황 · 매매일지 · 백업', to: '/portfolio' },
        { id: 'jump-library', title: '리서치', subtitle: '원리 글 · AI 생태계 지도 · 13F 대가 보유', to: '/library' },
      ];
      for (const j of jumps) {
        out.push({
          id: j.id,
          group: 'jump',
          title: j.title,
          subtitle: j.subtitle,
          onSelect: () => {
            navigate(j.to);
            onClose();
          },
        });
      }
      return out;
    }

    const stockMatches = stocks
      .filter((s) => s.symbol.toLowerCase().includes(q) || stockNameMatches(s, q))
      .sort((a, b) => {
        const aSym = a.symbol.toLowerCase();
        const bSym = b.symbol.toLowerCase();
        const aScore = aSym === q ? 0 : stockNameMatches(a, q, true) || aSym.startsWith(q) ? 1 : a.name.toLowerCase().startsWith(q) ? 2 : 3;
        const bScore = bSym === q ? 0 : stockNameMatches(b, q, true) || bSym.startsWith(q) ? 1 : b.name.toLowerCase().startsWith(q) ? 2 : 3;
        return aScore - bScore;
      })
      .slice(0, 8);
    for (const s of stockMatches) {
      const displayName = s.name && s.name !== s.symbol ? s.name : '';
      const sectorKo = s.sector ? sectorLabelKo(s.sector) : '';
      const subParts = [displayName, sectorKo].filter(Boolean);
      out.push({
        id: `stock-${s.symbol}`,
        group: 'stock',
        title: s.symbol,
        subtitle: subParts.length > 0 ? subParts.join(' · ') : s.market === 'KR' ? '한국 상장' : '미국 상장',
        ret1d: s.ret1d,
        onSelect: () => {
          navigate(`/stock/${encodeURIComponent(s.symbol)}`);
          onClose();
        },
      });
    }

    const upperQ = query.trim().toUpperCase();
    if (
      upperQ.length >= 1 &&
      isValidExactTicker(upperQ) &&
      !stocks.some(s => s.symbol === upperQ || stockNameMatches(s, upperQ))
    ) {
      out.push({
        id: `direct-ticker-${upperQ}`,
        group: 'stock',
        title: upperQ,
        subtitle: '정확한 티커로 다년 차트 직접 열기 (참고용)',
        onSelect: () => {
          navigate(`/stock/${encodeURIComponent(upperQ)}?tab=chart`);
          onClose();
        },
      });
    }

    const allScreens = [
      ...DEFAULT_PRESETS.map((p) => ({ id: p.screenId, name: p.name, count: p.filtersAST.type === 'and' ? p.filtersAST.children.length : 1 })),
      ...savedScreens.map((s) => ({ id: s.id, name: s.definition.name, count: 0 })),
    ];
    for (const sc of allScreens.filter((x) => x.name.toLowerCase().includes(q)).slice(0, 4)) {
      out.push({
        id: `screen-${sc.id}`,
        group: 'screen',
        title: sc.name,
        subtitle: sc.count > 0 ? `기본 프리셋 · 조건 ${sc.count}개` : '저장된 조건',
        onSelect: () => {
          navigate(`/screener?preset=${encodeURIComponent(sc.id)}`);
          onClose();
        },
      });
    }

    if (library) {
      for (const p of library.principles
        .filter(
          (x) =>
            x.title.toLowerCase().includes(q) ||
            x.summary.toLowerCase().includes(q) ||
            x.category.toLowerCase().includes(q),
        )
        .slice(0, 4)) {
        out.push({
          id: `prin-${p.id}`,
          group: 'principle',
          title: p.title,
          subtitle: `${p.category} · ${p.summary.slice(0, 64)}`,
          onSelect: () => {
            navigate(`/library?tab=principles&q=${encodeURIComponent(p.title)}`);
            onClose();
          },
        });
      }
      const glossaryRank = (x: GlossaryEntry) => {
        const term = x.term.toLowerCase();
        const aliases = x.aliases.map((a) => a.toLowerCase());
        if (term === q || aliases.some((a) => a === q)) return 0;
        if (term.startsWith(q) || aliases.some((a) => a.startsWith(q))) return 1;
        if (term.includes(q) || aliases.some((a) => a.includes(q))) return 2;
        return 3;
      };
      for (const g of library.glossary
        .filter(
          (x) =>
            x.term.toLowerCase().includes(q) ||
            x.definition.toLowerCase().includes(q) ||
            x.aliases.some((a) => a.toLowerCase().includes(q)),
        )
        .sort((a, b) => glossaryRank(a) - glossaryRank(b))
        .slice(0, 5)) {
        out.push({
          id: `gloss-${g.term}`,
          group: 'glossary',
          title: g.term,
          subtitle: `${g.category} · ${g.definition.slice(0, 68)}`,
          onSelect: () => {
            setPeekGlossary(g);
          },
        });
      }
      for (const m of library.masters
        .filter((x) => x.name.toLowerCase().includes(q) || x.firm.toLowerCase().includes(q))
        .slice(0, 5)) {
        out.push({
          id: `mgr-${m.id}`,
          group: 'manager',
          title: m.firm,
          subtitle: `${m.name} · ${m.holdingCount}종목`,
          onSelect: () => {
            navigate(`/library?tab=masters&manager=${encodeURIComponent(m.id)}`);
            onClose();
          },
        });
      }
    }

    if (onAskAi && query.trim().length >= 2) {
      const promptText = query.trim();
      out.push({
        id: 'ask-ai-query',
        group: 'ai',
        title: `AI에게 "${promptText}" 묻기`,
        subtitle: '현재 화면 데이터와 스냅샷 원장을 바탕으로 AI 리서치 도우미에 질문합니다',
        onSelect: () => {
          onClose();
          onAskAi(promptText);
        },
      });
    }

    return out;
  }, [brief, library, navigate, onAskAi, onClose, query, recentSymbols, savedScreens, stocks, universe]);

  // A company may have multiple listed share classes. Require a selection then.
  const ambiguous = useMemo(() => {
    const key = query.trim().toUpperCase();
    return key !== '' && !stocks.some(s => s.symbol === key) &&
      stocks.filter(s => stockNameMatches(s, key, true)).length > 1;
  }, [stocks, query]);
  useEffect(() => {
    setActiveIndex(ambiguous ? -1 : 0);
  }, [query, ambiguous]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (peekGlossary) {
        return;
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((prev) => (items.length > 0 ? (prev + 1) % items.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((prev) => (items.length > 0 ? (Math.max(0, prev) - 1 + items.length) % items.length : 0));
      } else if (e.key === 'Enter') {
        if (e.isComposing || e.keyCode === 229) return;
        if (document.activeElement && document.activeElement !== inputRef.current && document.activeElement.tagName === 'BUTTON') {
          return;
        }
        const current = items[activeIndex];
        if (current) {
          e.preventDefault();
          current.onSelect();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeIndex, items, onClose, open, peekGlossary]);

  if (!open) return null;

  const grouped = new Map<PaletteItem['group'], Array<{ item: PaletteItem; flatIndex: number }>>();
  items.forEach((item, flatIndex) => {
    const arr = grouped.get(item.group) ?? [];
    arr.push({ item, flatIndex });
    grouped.set(item.group, arr);
  });

  const iconFor = (group: PaletteItem['group']) => {
    switch (group) {
      case 'my':
        return <Briefcase className="h-4 w-4 text-[var(--accent)]" />;
      case 'catalyst':
        return <CalendarClock className="h-4 w-4 text-[var(--status-warn)]" />;
      case 'recent':
        return <Clock className="h-4 w-4 text-[var(--text-muted)]" />;
      case 'jump':
        return <ArrowRight className="h-4 w-4 text-[var(--text-muted)]" />;
      case 'stock':
        return <LineChart className="h-4 w-4 text-[var(--accent)]" />;
      case 'screen':
        return <SlidersHorizontal className="h-4 w-4 text-[var(--text-muted)]" />;
      case 'principle':
      case 'glossary':
        return <BookOpen className="h-4 w-4 text-[var(--text-muted)]" />;
      case 'manager':
        return <Building2 className="h-4 w-4 text-[var(--text-muted)]" />;
      case 'ai':
        return <Sparkles className="h-4 w-4 text-[var(--accent)]" />;
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/45 px-4 pt-[10vh]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label="통합 검색"
    >
      <div className="w-full max-w-[600px] overflow-hidden rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-[var(--shadow-popover)]">
        <div className="flex items-center gap-2.5 border-b border-[var(--border-subtle)] px-4 py-3">
          <Search className="h-4 w-4 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setPeekGlossary(null);
              setQuery(e.target.value);
            }}
            placeholder="종목 티커·회사명, 프리셋, 용어, 13F 운용사 검색 또는 AI 질문"
            className="w-full border-0 bg-transparent text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="검색 닫기"
            className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-[var(--radius-tag)] border-0 bg-transparent text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="aio-scroll max-h-[60vh] overflow-y-auto p-2">
          {peekGlossary ? (
            <div className="space-y-3 p-2.5" aria-label="용어 빠른 보기">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setPeekGlossary(null);
                    inputRef.current?.focus();
                  }}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2.5 py-1 text-[12px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  검색 결과로
                </button>
                <StatusBadge tone="muted" className="px-2 py-0 text-[11px]">
                  {peekGlossary.category}
                </StatusBadge>
              </div>

              <div className="space-y-2">
                <h3 className="m-0 text-[16px] font-bold text-[var(--text-primary)]">
                  {peekGlossary.term}
                </h3>
                <p className="m-0 text-[13.5px] leading-[1.7] text-[var(--text-primary)]">
                  {peekGlossary.definition}
                </p>
                {peekGlossary.example ? (
                  <div className="rounded-[var(--radius-control)] border-l-2 border-[var(--accent)]/60 bg-[var(--bg-subtle)] px-3 py-2 text-[12.5px] leading-relaxed text-[var(--text-secondary)]">
                    <strong className="mr-1.5 text-[var(--text-primary)]">실전 예시</strong>
                    {peekGlossary.example}
                  </div>
                ) : null}
              </div>

              {peekGlossary.aliases.length > 0 ? (
                <div className="flex flex-wrap items-center gap-1.5">
                  <Tag className="h-3 w-3 text-[var(--text-muted)]" aria-hidden="true" />
                  {peekGlossary.aliases.slice(0, 6).map((alias) => (
                    <button
                      key={alias}
                      type="button"
                      onClick={() => {
                        setPeekGlossary(null);
                        setQuery(alias);
                        inputRef.current?.focus();
                      }}
                      className="cursor-pointer rounded-[4px] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--accent)]"
                    >
                      {alias}
                    </button>
                  ))}
                </div>
              ) : null}

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-2.5">
                {onAskAi ? (
                  <button
                    type="button"
                    onClick={() => {
                      const term = peekGlossary.term;
                      onClose();
                      onAskAi(
                        `투자 용어 '${term}'을(를) 현재 미국·한국 증시 흐름에 빗대어 초보자도 바로 이해할 수 있게 예시로 설명해 줘.`,
                      );
                    }}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-[var(--radius-control)] border-0 bg-[var(--accent)] px-3 py-1.5 text-[12px] font-semibold text-[var(--accent-ink)] hover:bg-[var(--accent-hover)]"
                  >
                    <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                    AI에게 현재 시장 예시 묻기
                  </button>
                ) : <span />}
                <button
                  type="button"
                  onClick={() => {
                    navigate(`/library?tab=glossary&q=${encodeURIComponent(peekGlossary.term)}`);
                    onClose();
                  }}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-[12px] font-semibold text-[var(--accent)] hover:bg-[var(--bg-subtle)]"
                >
                  용어 사전 전체 보기
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          ) : (
            <>
          {ambiguous && <p className="m-0 px-3 py-2 text-sm text-[var(--text-secondary)]" role="status">
            같은 이름의 종목이 여러 개입니다. 티커를 확인한 뒤 선택하세요.
          </p>}
          {items.length === 0 ? (
            <div className="px-4 py-8 text-center text-[13px] text-[var(--text-secondary)]">
              <p className="m-0 font-medium text-[var(--text-primary)]">일치하는 결과가 없습니다</p>
              <p className="mt-1 mb-0 text-[12px] text-[var(--text-muted)]">
                다른 티커(예: NVDA, AAPL), 용어, 운용사 이름으로 검색해 보세요.
              </p>
            </div>
          ) : (
            Array.from(grouped.entries()).map(([group, entries]) => (
              <div key={group} className="mb-2 last:mb-0">
                <div className="px-2.5 py-1 text-[11px] font-semibold tracking-wide text-[var(--text-muted)]">
                  {GROUP_LABEL[group]}
                </div>
                {entries.map(({ item, flatIndex }) => {
                  const selected = flatIndex === activeIndex;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onMouseEnter={() => setActiveIndex(flatIndex)}
                      onClick={item.onSelect}
                      className={`flex w-full cursor-pointer items-center justify-between gap-3 rounded-[var(--radius-control)] border-0 px-2.5 py-2 text-left transition-colors ${
                        selected ? 'bg-[var(--bg-subtle)]' : 'bg-transparent hover:bg-[var(--bg-subtle)]'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        {iconFor(item.group)}
                        <div className="min-w-0">
                          <div className="truncate text-[13px] font-semibold text-[var(--text-primary)]">
                            {item.title}
                          </div>
                          <div className="truncate text-[12px] text-[var(--text-secondary)]">
                            {item.subtitle}
                          </div>
                        </div>
                      </div>
                      {item.ret1d !== undefined ? (
                        <SignedPctText value={item.ret1d} className="shrink-0 text-[12px]" />
                      ) : item.group === 'glossary' ? (
                        <span className="shrink-0 rounded-[4px] bg-[var(--accent-soft)] px-1.5 py-0.5 text-[10.5px] font-semibold text-[var(--accent)]">
                          바로 보기
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            ))
          )}
            </>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-4 py-1.5 text-[11px] text-[var(--text-muted)]">
          <span>↑↓ 이동 · Enter 선택 · Esc 닫기</span>
          <span>AIO 통합 검색</span>
        </div>
      </div>
    </div>
  );
}
