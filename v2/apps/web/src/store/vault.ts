import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import {
  UserVaultBackupV2Schema,
  type CashBalance,
  type CurrencyCode,
  type FxLeg,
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
  document.documentElement.dataset['theme'] = theme;
  document.documentElement.dataset['dirPalette'] = dirPalette;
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
          const first = lists[0] ?? makeDefaultWatchlist();
          const exists = first.symbols.includes(sym);
          const nextFirst: Watchlist = {
            ...first,
            symbols: exists ? first.symbols.filter((x) => x !== sym) : [sym, ...first.symbols],
            updatedAt: now,
          };
          return { watchlists: [nextFirst, ...lists.slice(1)] };
        });
      },

      isWatched: (rawSym) => {
        const sym = rawSym.trim().toUpperCase();
        return get().watchlists.some((w) => w.symbols.includes(sym));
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

      importVaultJson: (raw) => {
        const v2 = UserVaultBackupV2Schema.safeParse(raw);
        if (v2.success) {
          const data = v2.data;
          const nextTheme: ThemeMode =
            data.preferences?.theme === 'dark' || data.preferences?.theme === 'light'
              ? data.preferences.theme
              : get().theme;
          const nextDir: DirPalette = data.preferences?.colorConvention ?? get().dirPalette;
          applyDocumentPreferences(nextTheme, nextDir);
          set({
            examplePreview: false,
            trades: data.trades,
            cashBalances: data.cashBalances,
            fxLegs: data.fxLegs,
            thesisNotes: data.thesisNotes,
            watchlists: data.watchlists.length > 0 ? data.watchlists : [makeDefaultWatchlist()],
            savedScreens: data.savedScreens,
            rules: data.rules,
            theme: nextTheme,
            dirPalette: nextDir,
            baseCurrency: data.preferences?.baseCurrency ?? get().baseCurrency,
          });
          return {
            ok: true,
            source: 'v2',
            message: `v2 백업을 복원했습니다 (거래 ${data.trades.length}건, 관심목록 ${data.watchlists.length}개, 논지 ${data.thesisNotes.length}건).`,
            warnings: [],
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
          watchlists: b.watchlists.length > 0 ? b.watchlists : get().watchlists,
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
        }),
    }),
    {
      name: 'aio-v2-vault',
      onRehydrateStorage: () => (state) => {
        if (state) {
          applyDocumentPreferences(state.theme, state.dirPalette);
        }
      },
    },
  ),
);
