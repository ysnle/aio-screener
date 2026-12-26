declare module '*scripts/lib/classic-registries.mjs' {
  export interface ReadOptions {
    readonly source?: string;
    readonly file?: string;
    readonly rootDir?: string;
  }

  export function readClassicLiteral(name: string, options?: ReadOptions): unknown;
  export function readScreenerDb(options?: ReadOptions): import('../lib/registry-types').ClassicScreenerDbRow[];
  export function readThemeMap(options?: ReadOptions): import('../lib/registry-types').ClassicThemeEntry[];
  export function readSubThemes(options?: ReadOptions): import('../lib/registry-types').ClassicSubThemeEntry[];
  export function readRrgSectors(options?: ReadOptions): import('../lib/registry-types').ClassicRrgSectorEntry[];
  export function readRrgSubsectors(options?: ReadOptions): import('../lib/registry-types').ClassicRrgSubsectorEntry[];
  export function readKrThemeMap(options?: ReadOptions): Record<string, import('../lib/registry-types').ClassicKrThemeMember[]>;
  export function readKrStockDb(options?: ReadOptions): Record<string, import('../lib/registry-types').ClassicKrStockEntry>;
  export function readTickerNameRegistry(options?: ReadOptions): import('../lib/registry-types').ClassicTickerNameRegistry;
  export function readGlossary(options?: ReadOptions): unknown[];
  export function koreanTickerNames(registry: import('../lib/registry-types').ClassicTickerNameRegistry | null | undefined): Record<string, string>;
}
