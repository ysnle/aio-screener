import { create } from 'zustand';

export interface ResearchCohort {
  readonly label: string;
  readonly backTo: string;
  readonly symbols: readonly string[];
}

export interface CohortPosition {
  readonly index: number;
  readonly total: number;
  readonly prevSymbol: string | null;
  readonly nextSymbol: string | null;
}

export function normalizeCohortSymbols(
  symbols: readonly string[],
  limit = 60,
  focusSymbol?: string | null,
): string[] {
  const seen = new Set<string>();
  const deduped: string[] = [];
  for (const raw of symbols) {
    const sym = raw.trim().toUpperCase();
    if (!sym || seen.has(sym)) continue;
    seen.add(sym);
    deduped.push(sym);
  }
  if (deduped.length <= limit) return deduped;

  const focus = focusSymbol?.trim().toUpperCase();
  if (!focus) return deduped.slice(0, limit);
  const focusIdx = deduped.indexOf(focus);
  if (focusIdx < 0 || focusIdx < limit) return deduped.slice(0, limit);

  // Center a window of size `limit` around `focusSymbol` so deep-ranked selections stay navigable.
  const half = Math.floor(limit / 2);
  let start = Math.max(0, focusIdx - half);
  if (start + limit > deduped.length) {
    start = Math.max(0, deduped.length - limit);
  }
  return deduped.slice(start, start + limit);
}

export function resolveCohortPosition(
  cohort: ResearchCohort | null,
  currentSymbol: string | null,
): CohortPosition | null {
  if (!cohort || !currentSymbol || cohort.symbols.length < 2) return null;
  const target = currentSymbol.trim().toUpperCase();
  const index = cohort.symbols.indexOf(target);
  if (index < 0) return null;
  return {
    index,
    total: cohort.symbols.length,
    prevSymbol: index > 0 ? cohort.symbols[index - 1]! : null,
    nextSymbol: index < cohort.symbols.length - 1 ? cohort.symbols[index + 1]! : null,
  };
}

interface ResearchCohortState {
  cohort: ResearchCohort | null;
  setCohort: (input: {
    readonly label: string;
    readonly backTo: string;
    readonly symbols: readonly string[];
    readonly focusSymbol?: string | null;
  }) => void;
  clearCohort: () => void;
}

export const useResearchCohortStore = create<ResearchCohortState>((set) => ({
  cohort: null,
  setCohort: ({ label, backTo, symbols, focusSymbol }) => {
    const normalized = normalizeCohortSymbols(symbols, 60, focusSymbol);
    if (normalized.length < 2) {
      set({ cohort: null });
      return;
    }
    set({
      cohort: {
        label: label.trim() || '탐색 목록',
        backTo: backTo || '/screener',
        symbols: normalized,
      },
    });
  },
  clearCohort: () => set({ cohort: null }),
}));
