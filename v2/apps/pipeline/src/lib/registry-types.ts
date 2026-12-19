export interface ClassicScreenerDbRow {
  readonly sym: string;
  readonly name: string;
  readonly sector?: string;
  readonly index?: string;
  readonly memo?: string;
}

export interface ClassicThemeEntry {
  readonly id: string;
  readonly nameKr: string;
  readonly etf?: string;
  readonly etfName?: string;
  readonly color?: string;
  readonly leaders?: readonly string[];
  readonly leaderHighlight?: readonly string[];
  readonly subThemes?: readonly {
    readonly name: string;
    readonly tickers: readonly string[];
  }[];
}

export interface ClassicSubThemeEntry {
  readonly id: string;
  readonly name?: string;
  readonly tickers: readonly string[];
  readonly etf?: string;
}

export interface ClassicRrgSectorEntry {
  readonly sym: string;
  readonly name: string;
  readonly color?: string;
}

export interface ClassicRrgSubsectorEntry {
  readonly sym: string;
  readonly name?: string;
  readonly benchmark?: string;
  readonly referenceOnly?: boolean;
}

export interface ClassicKrThemeMember {
  readonly code: string;
  readonly name?: string;
}

export interface ClassicKrStockEntry {
  readonly name: string;
  readonly market?: string;
  readonly sector?: string;
  readonly themes?: readonly string[];
}

export interface ClassicTickerNameRegistry {
  readonly version?: string;
  readonly entries: Readonly<Record<string, { readonly en?: string; readonly kr?: string; readonly alt?: readonly string[] }>>;
}
