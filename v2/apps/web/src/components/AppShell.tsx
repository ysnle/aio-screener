import fontLicense from 'pretendard/dist/LICENSE.txt?raw';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import {
  Activity,
  Bookmark,
  BookOpen,
  Briefcase,
  ChevronLeft,
  ChevronRight,
  Download,
  LineChart,
  Moon,
  Newspaper,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Star,
  Sun,
} from 'lucide-react';
import type { FreshnessStatus, IsoDay, ScreenerStockRow } from '@aio/contracts';
import { formatShortDate, FRESHNESS_LABEL } from '@/lib/format';
import { useUserUniverse } from '@/lib/user-universe';
import { useVaultStore } from '@/store/vault';
import { SignedPctText, StatusBadge } from './StatusBadge';

interface NavItem {
  readonly to: string;
  readonly label: string;
  readonly shortLabel: string;
  readonly match: (pathname: string) => boolean;
  readonly icon: typeof Newspaper;
}

const FLAGSHIP_SHORTCUTS = ['NVDA', 'MSFT', 'AVGO'] as const;

const PRIMARY_NAV: readonly NavItem[] = [
  {
    to: '/today',
    label: '브리핑',
    shortLabel: '브리핑',
    match: (p) => p === '/' || p === '/today' || p.startsWith('/today/'),
    icon: Newspaper,
  },
  {
    to: '/market',
    label: '시장·테마',
    shortLabel: '시장',
    match: (p) => p === '/market' || p.startsWith('/market/'),
    icon: Activity,
  },
  {
    to: '/screener',
    label: '스크리너',
    shortLabel: '스크리너',
    match: (p) => p === '/screener' || p.startsWith('/screener/'),
    icon: SlidersHorizontal,
  },
  {
    to: '/stock',
    label: '종목',
    shortLabel: '종목',
    match: (p) => p === '/stock' || p.startsWith('/stock/'),
    icon: LineChart,
  },
  {
    to: '/portfolio',
    label: '포트폴리오',
    shortLabel: '포트폴리오',
    match: (p) => p === '/portfolio' || p.startsWith('/portfolio/'),
    icon: Briefcase,
  },
];

function workspaceTitleOf(pathname: string): string {
  if (pathname === '/market' || pathname.startsWith('/market/')) return '시장·테마';
  if (pathname === '/screener' || pathname.startsWith('/screener/')) return '스크리너';
  if (pathname === '/stock' || pathname.startsWith('/stock/')) return '종목 분석';
  if (pathname === '/portfolio' || pathname.startsWith('/portfolio/')) return '포트폴리오';
  if (pathname === '/library' || pathname.startsWith('/library/')) return '리서치';
  return '브리핑';
}

interface AppShellProps {
  readonly asOf: IsoDay | null;
  readonly freshness: FreshnessStatus;
  readonly hasError?: boolean;
  readonly pendingUpdate?: boolean;
  readonly onApplyUpdate?: () => void;
  readonly screenerRows?: readonly ScreenerStockRow[];
  readonly onOpenSearch: () => void;
  readonly onOpenScraps?: () => void;
  readonly onOpenAi: () => void;
  readonly children: ReactNode;
}

export function AppShell({
  asOf,
  freshness,
  hasError = false,
  pendingUpdate = false,
  onApplyUpdate,
  screenerRows = [],
  onOpenSearch,
  onOpenScraps,
  onOpenAi,
  children,
}: AppShellProps) {
  const location = useLocation();
  const theme = useVaultStore((s) => s.theme);
  const dirPalette = useVaultStore((s) => s.dirPalette);
  const sidebarCollapsed = useVaultStore((s) => s.sidebarCollapsed);
  const recentSymbols = useVaultStore((s) => s.recentSymbols);
  const scrapsCount = useVaultStore((s) => s.scraps.length);
  const toggleTheme = useVaultStore((s) => s.toggleTheme);
  const toggleDirPalette = useVaultStore((s) => s.toggleDirPalette);
  const toggleSidebar = useVaultStore((s) => s.toggleSidebar);
  const universe = useUserUniverse();
  const [isMac, setIsMac] = useState(false);
  const [installPrompt, setInstallPrompt] = useState<{ prompt: () => Promise<void> } | null>(null);

  useEffect(() => {
    setIsMac(typeof navigator !== 'undefined' && /mac/i.test(navigator.platform));
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as unknown as { prompt: () => Promise<void> });
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    return () => window.removeEventListener('beforeinstallprompt', onBeforeInstall);
  }, []);

  const title = workspaceTitleOf(location.pathname);

  useEffect(() => {
    document.title = `${title} · AIO Screener`;
  }, [title]);

  const rowsBySymbol = useMemo(() => {
    const map = new Map<string, ScreenerStockRow>();
    for (const r of screenerRows) map.set(r.symbol.toUpperCase(), r);
    return map;
  }, [screenerRows]);

  const sidebarStocks = useMemo(() => {
    const held = universe.heldSymbols;
    const watched = universe.watchedSymbols;
    const recent = recentSymbols.map((s) => s.toUpperCase());
    const merged = Array.from(new Set([...held, ...watched, ...recent]));
    if (merged.length > 0) {
      return {
        isDefault: false,
        hasHeld: held.length > 0,
        items: merged.slice(0, 6).map((sym) => ({
          symbol: sym,
          held: universe.heldMap.has(sym),
          watched: universe.watchedSet.has(sym),
          due: universe.dueThesisSymbols.has(sym),
          row: rowsBySymbol.get(sym) ?? null,
        })),
      };
    }
    return {
      isDefault: true,
      hasHeld: false,
      items: FLAGSHIP_SHORTCUTS.map((sym) => ({
        symbol: sym,
        held: false,
        watched: false,
        due: false,
        row: rowsBySymbol.get(sym) ?? null,
      })),
    };
  }, [recentSymbols, rowsBySymbol, universe]);

  const effectiveFreshness: FreshnessStatus = hasError ? 'missing' : freshness;
  const freshnessTone =
    effectiveFreshness === 'fresh'
      ? 'good'
      : effectiveFreshness === 'delayed'
        ? 'warn'
        : effectiveFreshness === 'missing'
          ? 'bad'
          : 'muted';

  const statusDotColor =
    freshnessTone === 'good'
      ? 'var(--status-good)'
      : freshnessTone === 'warn'
        ? 'var(--status-warn)'
        : freshnessTone === 'bad'
          ? 'var(--status-bad)'
          : 'var(--chart-axis)';

  const isLibraryActive = location.pathname === '/library' || location.pathname.startsWith('/library/');

  return (
    <div className="aio-shell" data-sidebar={sidebarCollapsed ? 'collapsed' : 'expanded'}>
      <aside className="aio-sidebar" aria-label="주 내비게이션">
        <div className="flex h-[var(--topbar-h)] shrink-0 items-center justify-between border-b border-[var(--border-subtle)] px-3">
          <NavLink
            to="/today"
            title="AIO Screener"
            aria-label="AIO Screener 홈"
            className="flex min-w-0 items-center gap-2.5 text-[var(--text-primary)] no-underline"
          >
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[var(--radius-control)] bg-[var(--accent)] font-mono text-[12px] font-bold tracking-tight text-[var(--accent-ink)] ring-1 ring-inset ring-white/15">
              A
            </span>
            {!sidebarCollapsed ? (
              <span className="aio-sidebar-label flex min-w-0 flex-col leading-none">
                <span className="truncate text-[14px] font-bold tracking-[-0.025em] text-[var(--text-primary)]">
                  AIO Screener
                </span>
                <span className="mt-0.5 truncate font-mono text-[9px] font-semibold uppercase tracking-[0.12em] text-[var(--text-muted)]">
                  Research Desk
                </span>
              </span>
            ) : null}
          </NavLink>
          <button
            type="button"
            onClick={toggleSidebar}
            title={sidebarCollapsed ? '사이드바 펼치기' : '사이드바 접기'}
            aria-label={sidebarCollapsed ? '사이드바 펼치기' : '사이드바 접기'}
            className="aio-sidebar-collapse-btn inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-[var(--radius-tag)] border-0 bg-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
          >
            {sidebarCollapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        </div>

        <nav className="flex flex-1 flex-col gap-0.5 p-2.5">
          {PRIMARY_NAV.map((item) => {
            const Icon = item.icon;
            const active = item.match(location.pathname);
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/today'}
                title={item.label}
                aria-label={item.label}
                aria-current={active ? 'page' : undefined}
                className={`aio-sidebar-link flex items-center gap-2.5 rounded-[var(--radius-control)] px-2.5 py-2 text-[14px] no-underline ${
                  active
                    ? 'bg-[var(--accent-soft)] font-semibold text-[var(--accent)]'
                    : 'font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]'
                } ${sidebarCollapsed ? 'justify-center' : ''}`}
              >
                <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                {!sidebarCollapsed ? (
                  <span className="aio-sidebar-label flex min-w-0 flex-1 items-center justify-between gap-1">
                    <span className="truncate">{item.label}</span>
                    {item.to === '/portfolio' && universe.dueThesisCount > 0 ? (
                      <span
                        className="tabular rounded-full bg-[var(--status-warn-bg)] px-1.5 py-0 font-mono text-[10px] font-bold text-[var(--status-warn)]"
                        title={`점검일 도래 논지 ${universe.dueThesisCount}건`}
                      >
                        {universe.dueThesisCount}
                      </span>
                    ) : null}
                  </span>
                ) : null}
                <span className="aio-sidebar-rail-label">{item.shortLabel}</span>
              </NavLink>
            );
          })}

          {!sidebarCollapsed ? (
            <div className="aio-sidebar-section mt-5 border-t border-[var(--border-subtle)] pt-4">
              <div className="mb-1.5 flex items-center justify-between px-2">
                <span className="text-[11px] font-semibold tracking-wide text-[var(--text-muted)]">
                  {sidebarStocks.isDefault
                    ? '주요 바로가기'
                    : sidebarStocks.hasHeld
                      ? '보유 · 관심 · 최근'
                      : '관심 · 최근 종목'}
                </span>
                {!sidebarStocks.isDefault ? (
                  <span className="tabular text-[10px] text-[var(--text-muted)]">
                    {sidebarStocks.items.length}
                  </span>
                ) : null}
              </div>
              <div className="flex flex-col gap-0.5">
                {sidebarStocks.items.map(({ symbol, held, watched, due, row }) => {
                  let activeRouteSym: string | null = null;
                  if (location.pathname.toUpperCase().startsWith('/STOCK/')) {
                    const seg = location.pathname.slice('/stock/'.length).split('/')[0] ?? '';
                    try {
                      activeRouteSym = decodeURIComponent(seg).toUpperCase();
                    } catch {
                      activeRouteSym = seg.toUpperCase();
                    }
                  }
                  const symActive = activeRouteSym === symbol.toUpperCase();
                  return (
                    <NavLink
                      key={symbol}
                      to={`/stock/${encodeURIComponent(symbol)}`}
                      className={`flex items-center justify-between gap-2 rounded-[var(--radius-control)] px-2.5 py-1.5 text-[12px] no-underline ${
                        symActive
                          ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                          : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-1.5">
                        {held ? (
                          <span className="shrink-0 rounded-[4px] bg-[var(--accent-soft)] px-1 py-0 text-[9.5px] font-bold text-[var(--accent)]">
                            보유
                          </span>
                        ) : watched ? (
                          <Star className="h-3 w-3 shrink-0 fill-[var(--status-warn)] text-[var(--status-warn)]" aria-hidden="true" />
                        ) : (
                          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--border-strong)]" aria-hidden="true" />
                        )}
                        <span className="truncate font-semibold text-[var(--text-primary)]">{symbol}</span>
                        {due ? (
                          <span
                            className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--status-warn)]"
                            title="논지 점검일 도래"
                            aria-label="논지 점검일 도래"
                          />
                        ) : null}
                      </span>
                      {row?.ret1d !== null && row?.ret1d !== undefined ? (
                        <SignedPctText value={row.ret1d} decimals={1} className="shrink-0 text-[11px]" />
                      ) : (
                        <span className="truncate text-[10px] text-[var(--text-muted)]">
                          {row?.name ?? ''}
                        </span>
                      )}
                    </NavLink>
                  );
                })}
              </div>
            </div>
          ) : null}
        </nav>

        <div className="border-t border-[var(--border-subtle)] p-2.5 pb-3">
          <NavLink
            to="/library"
            title="리서치"
            aria-label="리서치"
            aria-current={isLibraryActive ? 'page' : undefined}
            className={`aio-sidebar-link flex items-center gap-2.5 rounded-[var(--radius-control)] px-2.5 py-2 text-[14px] no-underline ${
              isLibraryActive
                ? 'bg-[var(--accent-soft)] font-semibold text-[var(--accent)]'
                : 'font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]'
            } ${sidebarCollapsed ? 'justify-center' : ''}`}
          >
            <BookOpen className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
            {!sidebarCollapsed ? <span className="aio-sidebar-label truncate">리서치</span> : null}
            <span className="aio-sidebar-rail-label">리서치</span>
          </NavLink>
          {!sidebarCollapsed ? (
            <p className="aio-sidebar-footer-text mt-2 mb-0 px-2.5 text-[11px] leading-snug text-[var(--text-secondary)] opacity-80">
              투자 판단을 위한 참고 자료
              <a className="mt-1 block w-fit text-[var(--text-muted)] underline-offset-4 hover:underline"
                href={'data:text/plain;charset=utf-8,' + encodeURIComponent(fontLicense)}
                download="Pretendard-OFL.txt">서체 이용 조건</a>
            </p>
          ) : null}
        </div>
      </aside>

      <div className="aio-main-column">
        <header className="aio-topbar">
          <div className="flex min-w-0 items-center gap-2 max-[440px]:flex-col max-[440px]:items-start max-[440px]:gap-1 sm:gap-2.5">
            <h1 className="m-0 shrink-0 whitespace-nowrap text-[16px] font-bold leading-none tracking-[-0.02em] text-[var(--text-primary)]">
              {title}
            </h1>

            {/* Desktop/Tablet full session badge */}
            <span className="hidden sm:inline-flex">
              <StatusBadge tone={freshnessTone} className="items-center py-[3px] leading-none">
                <span
                  className="h-1.5 w-1.5 shrink-0 rounded-full"
                  style={{ backgroundColor: statusDotColor }}
                  aria-hidden="true"
                />
                <span className="tabular leading-none">
                  {hasError
                    ? '데이터 연결 오류'
                    : `${asOf ? `${formatShortDate(asOf)} 종가` : '기준일 확인 중'} · ${FRESHNESS_LABEL[effectiveFreshness]}`}
                </span>
              </StatusBadge>
            </span>

            {/* Mobile compact session pill so H1 never truncates */}
            <span
              className="inline-flex shrink-0 items-center gap-1 rounded-[var(--radius-pill)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[11px] font-medium leading-none text-[var(--text-secondary)] sm:hidden"
              title={
                hasError
                  ? '데이터 연결 오류'
                  : `${asOf ? `${formatShortDate(asOf)} 종가` : '기준일 확인 중'} · ${FRESHNESS_LABEL[effectiveFreshness]}`
              }
            >
              <span
                className="h-1.5 w-1.5 shrink-0 rounded-full"
                style={{ backgroundColor: statusDotColor }}
                aria-hidden="true"
              />
              <span className="tabular leading-none">
                {hasError ? '오류' : asOf ? formatShortDate(asOf) + ' ' + FRESHNESS_LABEL[effectiveFreshness] : '—'}
              </span>
            </span>
            {/* Live auto-refresh notification pill when a newer CI snapshot is published */}
            {pendingUpdate && onApplyUpdate ? (
              <button
                type="button"
                onClick={onApplyUpdate}
                className="inline-flex cursor-pointer items-center gap-1 rounded-[var(--radius-pill)] border border-[var(--accent)] bg-[var(--accent-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--accent)] transition-opacity hover:opacity-90"
              >
                <RefreshCw className="h-3 w-3" aria-hidden="true" />
                새 데이터 반영
              </button>
            ) : null}
          </div>

          <div className="flex shrink-0 items-center gap-1 sm:gap-2">
            {installPrompt ? (
              <button
                type="button"
                onClick={() => {
                  void installPrompt.prompt();
                  setInstallPrompt(null);
                }}
                title="홈 화면에 앱으로 설치"
                className="inline-flex h-9 cursor-pointer items-center gap-1 rounded-[var(--radius-control)] border border-[var(--accent)]/40 bg-[var(--accent-soft)] px-2 text-[11.5px] font-semibold text-[var(--accent)] hover:border-[var(--accent)] sm:h-8"
              >
                <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="hidden sm:inline">앱 설치</span>
              </button>
            ) : null}
            {onOpenScraps ? (
              <button
                type="button"
                onClick={onOpenScraps}
                title="내 스크랩함"
                aria-label={`내 스크랩함 (${scrapsCount}건)`}
                className="relative inline-flex h-9 min-w-[36px] cursor-pointer items-center justify-center gap-1 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2 text-[12px] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] sm:h-8"
              >
                <Bookmark className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="hidden md:inline">스크랩</span>
                {scrapsCount > 0 ? (
                  <span className="tabular rounded-full bg-[var(--accent)] px-1.5 py-0 font-mono text-[10px] font-bold leading-4 text-[var(--accent-ink)]">
                    {scrapsCount}
                  </span>
                ) : null}
              </button>
            ) : null}
            <button
              type="button"
              onClick={onOpenSearch}
              title="통합 검색"
              aria-label="통합 검색 열기"
              className="inline-flex h-9 min-w-[36px] cursor-pointer items-center justify-center gap-2 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2 text-[12px] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] sm:h-8 sm:px-2.5"
            >
              <Search className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">검색</span>
              <kbd className="hidden rounded-[4px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1.5 py-0.5 font-mono text-[10px] font-medium leading-none text-[var(--text-muted)] md:inline-block">
                {isMac ? '⌘K' : 'Ctrl+K'}
              </kbd>
            </button>

            <NavLink
              to="/library"
              title="리서치"
              aria-label="리서치 열기"
              className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[var(--radius-control)] border md:hidden ${
                isLibraryActive
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]'
              }`}
            >
              <BookOpen className="h-4 w-4" aria-hidden="true" />
            </NavLink>

            <button
              type="button"
              onClick={onOpenAi}
              title="AI 도우미"
              aria-label="AI 도우미 열기"
              className="inline-flex h-9 min-w-[36px] shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 text-[12px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] sm:h-8 sm:px-2.5"
            >
              <Sparkles className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" aria-hidden="true" />
              <span className="hidden sm:inline">AI 도우미</span>
            </button>

            <button
              type="button"
              onClick={toggleDirPalette}
              title={
                dirPalette === 'kr'
                  ? '현재: 한국식(상승 빨강·하락 파랑) — 클릭 시 미국식 전환'
                  : '현재: 미국식(상승 초록·하락 빨강) — 클릭 시 한국식 전환'
              }
              aria-label="등락 색상 관행 전환"
              className="hidden h-9 shrink-0 cursor-pointer items-center gap-1 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-[12px] font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] min-[420px]:inline-flex sm:h-8"
            >
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: 'var(--dir-up)' }}
                aria-hidden="true"
              />
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: 'var(--dir-down)' }}
                aria-hidden="true"
              />
              <span className="ml-0.5 leading-none">{dirPalette === 'kr' ? '한' : '미'}</span>
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              title={theme === 'light' ? '다크 모드로 전환' : '라이트 모드로 전환'}
              aria-label={theme === 'light' ? '다크 모드로 전환' : '라이트 모드로 전환'}
              className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] sm:h-8 sm:w-8"
            >
              {theme === 'light' ? (
                <Moon className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Sun className="h-4 w-4 text-amber-400" aria-hidden="true" />
              )}
            </button>
          </div>
        </header>

        <main className="aio-content" tabIndex={-1}>{children}</main>
      </div>

      <nav className="aio-bottom-nav" aria-label="모바일 내비게이션">
        {PRIMARY_NAV.map((item) => {
          const Icon = item.icon;
          const active = item.match(location.pathname);
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/today'}
              aria-current={active ? 'page' : undefined}
              className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 px-1 py-1.5 text-[11px] no-underline ${
                active ? 'font-semibold text-[var(--accent)]' : 'font-medium text-[var(--text-secondary)]'
              }`}
            >
              <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
              <span className="whitespace-nowrap">{item.shortLabel}</span>
            </NavLink>
          );
        })}
      </nav>
    </div>
  );
}
