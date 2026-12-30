import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import {
  UserVaultBackupV2Schema,
  type CashBalance,
  type CurrencyCode,
  type FxLeg,
  type IsoDay,
  type PortfolioRules,
  type SavedScreen,
  type ScreenDefinition,
  type ThesisNote,
  type TradeRecord,
  type UserVaultBackupV2,
  type Watchlist,
} from '@aio/contracts';
import { migrateV1VaultBackup } from '@aio/domain';

export type ThemeMode = 'light' | 'dark';
export type DirPalette = 'kr' | 'us';

export interface ScrapItem {
  readonly id: string;
  readonly kind: 'news' | 'research' | 'filing' | 'principle';
  readonly headline: string;
  readonly summaryLines?: readonly string[];
  readonly source: string;
  readonly sourceUrl?: string;
  readonly date: string;
  readonly symbols: readonly string[];
  readonly savedAt: string;
}

export interface PersonalCalendarEvent {
  readonly id: string;
  readonly date: IsoDay;
  readonly title: string;
  readonly symbol?: string;
  readonly memo?: string;
  readonly createdAt: string;
}

export interface VaultImportResult {
  readonly ok: boolean;
  readonly source: 'v2' | 'v1' | 'invalid';
  readonly message: string;
  readonly warnings: readonly string[];
}

export interface VaultState {
  theme: ThemeMode;
  dirPalette: DirPalette;
  sidebarCollapsed: boolean;
  examplePreview: boolean;
  baseCurrency: CurrencyCode;
  trades: TradeRecord[];
  cashBalances: CashBalance[];
  fxLegs: FxLeg[];
  thesisNotes: ThesisNote[];
  watchlists: Watchlist[];
  savedScreens: SavedScreen[];
  rules: PortfolioRules;
  recentSymbols: string[];
  compareSymbols: string[];
  scraps: ScrapItem[];
  personalEvents: PersonalCalendarEvent[];

  setTheme: (theme: ThemeMode) => void;
  toggleTheme: () => void;
  setDirPalette: (palette: DirPalette) => void;
  toggleDirPalette: () => void;
  toggleSidebar: () => void;
  setExamplePreview: (enabled: boolean) => void;
  setBaseCurrency: (currency: CurrencyCode) => void;

  toggleWatchSymbol: (symbol: string) => void;
  isWatched: (symbol: string) => boolean;
  recordRecentSymbol: (symbol: string) => void;
  toggleCompareSymbol: (symbol: string) => void;
  removeCompareSymbol: (symbol: string) => void;
  clearCompareSymbols: () => void;

  addTrade: (trade: TradeRecord) => void;
  deleteTrade: (id: string) => void;
  upsertCashBalance: (entry: CashBalance) => void;
  removeCashBalance: (currency: CurrencyCode) => void;
  upsertFxLeg: (leg: FxLeg) => void;
  setRules: (rules: PortfolioRules) => void;

  addThesisNote: (note: Omit<ThesisNote, 'id' | 'createdAt' | 'updatedAt'>) => void;
  updateThesisStatus: (id: string, status: ThesisNote['status']) => void;
  deleteThesisNote: (id: string) => void;

  saveScreen: (definition: ScreenDefinition) => void;
  deleteSavedScreen: (id: string) => void;

  toggleScrap: (item: Omit<ScrapItem, 'savedAt'>) => void;
  removeScrap: (id: string) => void;
  isScrapped: (id: string) => boolean;
  addPersonalEvent: (event: Omit<PersonalCalendarEvent, 'id' | 'createdAt'>) => void;
  deletePersonalEvent: (id: string) => void;

  importVaultJson: (raw: unknown) => VaultImportResult;
  exportVaultV2Json: () => UserVaultBackupV2;
  clearAllUserData: () => void;
}

const DEFAULT_RULES: PortfolioRules = {
  maxPositionPct: 25,
  minCashPct: 10,
  stopLossPct: null,
  maxPositions: 20,
};

function makeDefaultWatchlist(): Watchlist {
  const now = new Date().toISOString() as Watchlist['createdAt'];
  return {
    id: 'default',
    name: '관심 종목',
    symbols: [],
    createdAt: now,
    updatedAt: now,
  };
}

export function applyDocumentPreferences(theme: ThemeMode, dirPalette: DirPalette): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const themeChanged = root.dataset['theme'] !== undefined && root.dataset['theme'] !== theme;
  if (themeChanged) {
    root.dataset['themeSwitching'] = 'true';
  }
  root.dataset['theme'] = theme;
  root.dataset['dirPalette'] = dirPalette;
  if (themeChanged) {
    // Force synchronous style flush so buttons/links snap directly to the new palette with zero flash.
    void root.offsetHeight;
    if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
      window.requestAnimationFrame(() => {
        delete root.dataset['themeSwitching'];
      });
    } else {
      delete root.dataset['themeSwitching'];
    }
  }
}

export const useVaultStore = create<VaultState>()(
  persist(
    (set, get) => ({
      theme: 'light',
      dirPalette: 'kr',
      sidebarCollapsed: false,
      examplePreview: false,
      baseCurrency: 'USD',
      trades: [],
      cashBalances: [],
      fxLegs: [],
      thesisNotes: [],
      watchlists: [makeDefaultWatchlist()],
      savedScreens: [],
      rules: DEFAULT_RULES,
      recentSymbols: [],
      compareSymbols: [],
      scraps: [],
      personalEvents: [],

      setTheme: (theme) => {
        applyDocumentPreferences(theme, get().dirPalette);
        set({ theme });
      },
      toggleTheme: () => {
        const next: ThemeMode = get().theme === 'light' ? 'dark' : 'light';
        applyDocumentPreferences(next, get().dirPalette);
        set({ theme: next });
      },
      setDirPalette: (dirPalette) => {
        applyDocumentPreferences(get().theme, dirPalette);
        set({ dirPalette });
      },
      toggleDirPalette: () => {
        const next: DirPalette = get().dirPalette === 'kr' ? 'us' : 'kr';
        applyDocumentPreferences(get().theme, next);
        set({ dirPalette: next });
      },
      toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
      setExamplePreview: (examplePreview) => set({ examplePreview }),
      setBaseCurrency: (baseCurrency) => set({ baseCurrency }),

      toggleWatchSymbol: (rawSym) => {
        const sym = rawSym.trim().toUpperCase();
        if (!sym) return;
        const now = new Date().toISOString() as Watchlist['updatedAt'];
        set((s) => {
          const lists = s.watchlists.length > 0 ? s.watchlists : [makeDefaultWatchlist()];
          const existsAnywhere = lists.some((w) => w.symbols.some((x) => x.trim().toUpperCase() === sym));
          if (existsAnywhere) {
            return {
              watchlists: lists.map((w) => {
                const filtered = w.symbols.filter((x) => x.trim().toUpperCase() !== sym);
                return filtered.length === w.symbols.length ? w : { ...w, symbols: filtered, updatedAt: now };
              }),
            };
          }
          const first = lists[0] ?? makeDefaultWatchlist();
          const nextFirst: Watchlist = {
            ...first,
            symbols: [sym, ...first.symbols],
            updatedAt: now,
          };
          return { watchlists: [nextFirst, ...lists.slice(1)] };
        });
      },

      isWatched: (rawSym) => {
        const sym = rawSym.trim().toUpperCase();
        return get().watchlists.some((w) => w.symbols.some((x) => x.trim().toUpperCase() === sym));
      },

      recordRecentSymbol: (rawSym) => {
        const sym = rawSym.trim().toUpperCase();
        if (!sym) return;
        set((s) => ({
          recentSymbols: [sym, ...s.recentSymbols.filter((x) => x !== sym)].slice(0, 12),
        }));
      },

      toggleCompareSymbol: (rawSym) => {
        const sym = rawSym.trim().toUpperCase();
        if (!sym) return;
        set((s) => {
          if (s.compareSymbols.includes(sym)) {
            return { compareSymbols: s.compareSymbols.filter((x) => x !== sym) };
          }
          if (s.compareSymbols.length >= 5) return s;
          return { compareSymbols: [...s.compareSymbols, sym] };
        });
      },

      removeCompareSymbol: (rawSym) => {
        const sym = rawSym.trim().toUpperCase();
        set((s) => ({ compareSymbols: s.compareSymbols.filter((x) => x !== sym) }));
      },

      clearCompareSymbols: () => set({ compareSymbols: [] }),

      addTrade: (trade) =>
        set((s) => ({
          examplePreview: false,
          trades: [...s.trades, { ...trade, symbol: trade.symbol.trim().toUpperCase() }],
        })),

      deleteTrade: (id) => set((s) => ({ trades: s.trades.filter((t) => t.id !== id) })),

      upsertCashBalance: (entry) =>
        set((s) => ({
          examplePreview: false,
          cashBalances: [
            ...s.cashBalances.filter((c) => c.currency !== entry.currency),
            entry,
          ],
        })),

      removeCashBalance: (currency) =>
        set((s) => ({ cashBalances: s.cashBalances.filter((c) => c.currency !== currency) })),

      upsertFxLeg: (leg) =>
        set((s) => ({
          fxLegs: [
            leg,
            ...s.fxLegs.filter((x) => !(x.from === leg.from && x.to === leg.to && x.observedAt === leg.observedAt)),
          ].slice(0, 20),
        })),

      setRules: (rules) => set({ rules }),

      addThesisNote: (payload) => {
        const now = new Date().toISOString() as ThesisNote['createdAt'];
        const id = `th-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        const note: ThesisNote = {
          ...payload,
          symbol: payload.symbol.trim().toUpperCase(),
          id,
          createdAt: now,
          updatedAt: now,
        };
        set((s) => ({ thesisNotes: [note, ...s.thesisNotes] }));
      },

      updateThesisStatus: (id, status) => {
        const now = new Date().toISOString() as ThesisNote['updatedAt'];
        set((s) => ({
          thesisNotes: s.thesisNotes.map((n) => (n.id === id ? { ...n, status, updatedAt: now } : n)),
        }));
      },

      deleteThesisNote: (id) => set((s) => ({ thesisNotes: s.thesisNotes.filter((n) => n.id !== id) })),

      saveScreen: (definition) => {
        const now = new Date().toISOString() as SavedScreen['createdAt'];
        set((s) => {
          const id = definition.screenId;
          const existing = s.savedScreens.find((x) => x.id === id);
          if (existing) {
            return {
              savedScreens: s.savedScreens.map((x) =>
                x.id === id ? { ...x, definition, updatedAt: now } : x,
              ),
            };
          }
          return {
            savedScreens: [
              { id, definition, pinned: false, createdAt: now, updatedAt: now },
              ...s.savedScreens,
            ],
          };
        });
      },

      deleteSavedScreen: (id) => set((s) => ({ savedScreens: s.savedScreens.filter((x) => x.id !== id) })),

      toggleScrap: (item) => {
        const cleanId = item.id.trim();
        if (!cleanId) return;
        set((s) => {
          if (s.scraps.some((x) => x.id === cleanId)) {
            return { scraps: s.scraps.filter((x) => x.id !== cleanId) };
          }
          const next: ScrapItem = {
            ...item,
            id: cleanId,
            symbols: item.symbols.map((sym) => sym.trim().toUpperCase()).filter(Boolean),
            savedAt: new Date().toISOString(),
          };
          return { scraps: [next, ...s.scraps].slice(0, 120) };
        });
      },

      removeScrap: (id) => set((s) => ({ scraps: s.scraps.filter((x) => x.id !== id) })),

      isScrapped: (id) => get().scraps.some((x) => x.id === id),

      addPersonalEvent: (payload) => {
        const title = payload.title.trim();
        if (!title) return;
        const sym = payload.symbol?.trim().toUpperCase() || undefined;
        const memo = payload.memo?.trim() || undefined;
        const next: PersonalCalendarEvent = {
          id: `pe-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          date: payload.date,
          title,
          ...(sym ? { symbol: sym } : {}),
          ...(memo ? { memo } : {}),
          createdAt: new Date().toISOString(),
        };
        set((s) => ({
          personalEvents: [next, ...s.personalEvents]
            .sort((a, b) => a.date.localeCompare(b.date))
            .slice(0, 100),
        }));
      },

      deletePersonalEvent: (id) =>
        set((s) => ({ personalEvents: s.personalEvents.filter((x) => x.id !== id) })),

      importVaultJson: (raw) => {
        const isDeclaredV2 =
          typeof raw === 'object' &&
          raw !== null &&
          !Array.isArray(raw) &&
          (raw as Record<string, unknown>)['schemaVersion'] === 'aio-vault.v2';
        const v2 = UserVaultBackupV2Schema.safeParse(raw);
        if (v2.success) {
          const data = v2.data;
          const nextTheme: ThemeMode =
            data.preferences?.theme === 'dark' || data.preferences?.theme === 'light'
              ? data.preferences.theme
              : get().theme;
          const nextDir: DirPalette = data.preferences?.colorConvention ?? get().dirPalette;
          applyDocumentPreferences(nextTheme, nextDir);
          const normalizedTrades = data.trades.map((t) => ({ ...t, symbol: t.symbol.trim().toUpperCase() }));
          const normalizedTheses = data.thesisNotes.map((n) => ({ ...n, symbol: n.symbol.trim().toUpperCase() }));
          const normalizedWatchlists =
            data.watchlists.length > 0
              ? data.watchlists.map((w) => ({
                  ...w,
                  symbols: [...new Set(w.symbols.map((sym) => sym.trim().toUpperCase()).filter(Boolean))],
                }))
              : [makeDefaultWatchlist()];
          set({
            examplePreview: false,
            trades: normalizedTrades,
            cashBalances: data.cashBalances,
            fxLegs: data.fxLegs,
            thesisNotes: normalizedTheses,
            watchlists: normalizedWatchlists,
            savedScreens: data.savedScreens,
            rules: data.rules,
            theme: nextTheme,
            dirPalette: nextDir,
            baseCurrency: data.preferences?.baseCurrency ?? get().baseCurrency,
          });
          return {
            ok: true,
            source: 'v2',
            message: `v2 백업을 복원했습니다 (거래 ${normalizedTrades.length}건, 관심목록 ${normalizedWatchlists.length}개, 논지 ${normalizedTheses.length}건).`,
            warnings: [],
          };
        }
        if (isDeclaredV2) {
          return {
            ok: false,
            source: 'invalid',
            message: '손상된 v2 백업 파일입니다. 기존 데이터를 보호하기 위해 복원을 중단했습니다.',
            warnings: v2.error.issues.slice(0, 4).map((i) => `${i.path.join('.') || 'root'}: ${i.message}`),
          };
        }

        const migrated = migrateV1VaultBackup(raw);
        if (!migrated.ok || !migrated.backup) {
          return {
            ok: false,
            source: 'invalid',
            message: '지원되는 v1 또는 v2 백업 JSON 형식이 아닙니다.',
            warnings: migrated.warnings,
          };
        }
        const b = migrated.backup;
        set({
          examplePreview: false,
          trades: b.trades,
          cashBalances: b.cashBalances,
          fxLegs: b.fxLegs,
          thesisNotes: [],
          savedScreens: [],
          watchlists: b.watchlists.length > 0 ? b.watchlists : [makeDefaultWatchlist()],
          rules: b.rules,
        });
        return {
          ok: true,
          source: 'v1',
          message: `v1 백업을 변환·복원했습니다 (거래 ${b.trades.length}건${migrated.droppedTrades > 0 ? `, 제외 ${migrated.droppedTrades}건` : ''}).`,
          warnings: migrated.warnings,
        };
      },

      exportVaultV2Json: () => {
        const s = get();
        return {
          schemaVersion: 'aio-vault.v2',
          exportedAt: new Date().toISOString() as UserVaultBackupV2['exportedAt'],
          trades: s.trades,
          cashBalances: s.cashBalances,
          fxLegs: s.fxLegs,
          thesisNotes: s.thesisNotes,
          watchlists: s.watchlists,
          savedScreens: s.savedScreens,
          rules: s.rules,
          preferences: {
            theme: s.theme,
            colorConvention: s.dirPalette,
            baseCurrency: s.baseCurrency,
          },
        };
      },

      clearAllUserData: () =>
        set({
          examplePreview: false,
          trades: [],
          cashBalances: [],
          fxLegs: [],
          thesisNotes: [],
          watchlists: [makeDefaultWatchlist()],
          savedScreens: [],
          rules: DEFAULT_RULES,
          compareSymbols: [],
          scraps: [],
          personalEvents: [],
        }),
    }),
    {
      name: 'aio-v2-vault',
      merge: (persistedState, currentState) => {
        if (!persistedState || typeof persistedState !== 'object') return currentState;
        const p = persistedState as Partial<VaultState>;
        const safeWatchlists =
          Array.isArray(p.watchlists) && p.watchlists.length > 0
            ? p.watchlists.filter((w): w is Watchlist => Boolean(w && typeof w.id === 'string' && Array.isArray(w.symbols)))
            : currentState.watchlists;
        return {
          ...currentState,
          ...p,
          trades: Array.isArray(p.trades) ? p.trades : currentState.trades,
          cashBalances: Array.isArray(p.cashBalances) ? p.cashBalances : currentState.cashBalances,
          fxLegs: Array.isArray(p.fxLegs) ? p.fxLegs : currentState.fxLegs,
          thesisNotes: Array.isArray(p.thesisNotes) ? p.thesisNotes : currentState.thesisNotes,
          watchlists: safeWatchlists.length > 0 ? safeWatchlists : currentState.watchlists,
          savedScreens: Array.isArray(p.savedScreens) ? p.savedScreens : currentState.savedScreens,
          recentSymbols: Array.isArray(p.recentSymbols) ? p.recentSymbols : currentState.recentSymbols,
          compareSymbols: Array.isArray(p.compareSymbols) ? p.compareSymbols : currentState.compareSymbols,
          scraps: Array.isArray(p.scraps) ? p.scraps : currentState.scraps,
          personalEvents: Array.isArray(p.personalEvents) ? p.personalEvents : currentState.personalEvents,
          rules: p.rules && typeof p.rules === 'object' ? p.rules : currentState.rules,
        };
      },
      onRehydrateStorage: () => (state) => {
        if (state) {
          applyDocumentPreferences(state.theme, state.dirPalette);
        }
      },
    },
  ),
);
