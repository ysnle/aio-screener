export type OwnershipFilter = 'all' | 'held' | 'watched' | 'unowned';

const SECTOR_ALIASES: Readonly<Record<string, string>> = {
  xlk: 'Technology',
  'information technology': 'Technology',
  technology: 'Technology',
  xlf: 'Financials',
  financials: 'Financials',
  xle: 'Energy',
  energy: 'Energy',
  xlv: 'Healthcare',
  'health care': 'Healthcare',
  healthcare: 'Healthcare',
  xli: 'Industrials',
  industrials: 'Industrials',
  xly: 'Consumer',
  'consumer discretionary': 'Consumer',
  consumer: 'Consumer',
  xlp: 'Consumer Defensive',
  'consumer staples': 'Consumer Defensive',
  'consumer defensive': 'Consumer Defensive',
  xlre: 'Real Estate',
  'real estate': 'Real Estate',
  xlb: 'Materials',
  materials: 'Materials',
  xlu: 'Utilities',
  utilities: 'Utilities',
  xlc: 'Communication Services',
  communication: 'Communication Services',
  'communication services': 'Communication Services',
};

export function resolveSectorQueryParam(
  raw: string | null | undefined,
  availableSectors: readonly string[],
): string {
  const trimmed = raw?.trim();
  if (!trimmed || trimmed.toUpperCase() === 'ALL') return 'ALL';
  if (availableSectors.includes(trimmed)) return trimmed;

  const lower = trimmed.toLowerCase();
  const aliased = SECTOR_ALIASES[lower];
  if (aliased && availableSectors.includes(aliased)) return aliased;

  const ciMatch = availableSectors.find((s) => s.toLowerCase() === lower);
  return ciMatch ?? 'ALL';
}

export function resolveThemeQueryParam(
  raw: string | null | undefined,
  availableThemes: readonly string[],
): string {
  const trimmed = raw?.trim();
  if (!trimmed || trimmed.toUpperCase() === 'ALL') return 'ALL';
  if (availableThemes.includes(trimmed)) return trimmed;
  const lower = trimmed.toLowerCase();
  const ciMatch = availableThemes.find((t) => t.toLowerCase() === lower);
  if (ciMatch) return ciMatch;
  // themes.json uses "kr-<id>" for Korean themes while screener-core stores raw "<id>".
  if (lower.startsWith('kr-')) {
    const stripped = lower.slice(3);
    const krMatch = availableThemes.find((t) => t.toLowerCase() === stripped);
    if (krMatch) return krMatch;
  }
  return 'ALL';
}

export function parseOwnershipFilter(raw: string | null | undefined): OwnershipFilter {
  if (raw === 'held' || raw === 'watched' || raw === 'unowned') return raw;
  return 'all';
}
