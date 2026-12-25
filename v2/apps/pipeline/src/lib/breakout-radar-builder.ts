import type {
  BreakoutCatalyst,
  BreakoutRadar,
  LeadingStockItem,
  ScreenerStockRow,
  SubThemeBreakoutItem,
  ThemeMemberRow,
  ThemeSummary,
} from '@aio/contracts';
import type { V1ScreenerExtendedFile } from './breadth-builder';
import { finiteOrNull, medianOf, nonEmptyStringOrNull, roundTo } from './fs-utils';
import { isLowQualityNoiseHeadline } from '../noise-filter';

export const CYBER_SW_SYMBOLS = ['PANW', 'CRWD', 'FTNT', 'ZS', 'S', 'NET', 'OKTA', 'RBRK', 'TENB', 'RPD', 'QLYS', 'CHKP'] as const;
export const CYBER_HW_NET_SYMBOLS = ['FFIV', 'AKAM', 'CSCO', 'RDWR', 'ATEN', 'OSPN', 'NTCT', 'GEN', 'HACK'] as const;
export const HEALTHCARE_PHARMA_SYMBOLS = ['LLY', 'ABBV', 'JNJ', 'MRK', 'AMGN', 'VRTX', 'GILD', 'REGN', 'BMY', 'PFE'] as const;
export const HEALTHCARE_PROVIDER_MEDTECH_SYMBOLS = ['UNH', 'THC', 'HCA', 'WELL', 'AHR', 'ISRG', 'BSX', 'SYK', 'TMO', 'DHR', 'MDT', 'EW', 'GKOS', 'CDNA', 'XLV'] as const;
const ALL_CYBER_SET = new Set<string>([...CYBER_SW_SYMBOLS, ...CYBER_HW_NET_SYMBOLS]);

const EXTENDED_NAMES: Readonly<Record<string, { readonly name: string; readonly role: string }>> = {
  RDWR: { name: 'Radware', role: '네트워크·DDoS 보안' },
  TENB: { name: 'Tenable', role: '취약점 관리' },
  ATEN: { name: 'A10 Networks', role: '보안 ADC·트래픽 방어' },
  RPD: { name: 'Rapid7', role: '위협 탐지·대응' },
  QLYS: { name: 'Qualys', role: '클라우드 보안 점검' },
  OSPN: { name: 'OneSpan', role: '하드웨어 인증·보안토큰' },
  CHKP: { name: 'Check Point', role: '방화벽·네트워크 보안' },
  NTCT: { name: 'NetScout', role: '네트워크 가시성·보안' },
  GKOS: { name: 'Glaukos', role: '안과 의료기기' },
  CDNA: { name: 'CareDx', role: '이식 진단·정밀의료' },
};

const CORE_ROLE_HINTS: Readonly<Record<string, string>> = {
  FFIV: 'ADC · 네트워크 보안',
  AKAM: 'CDN · 웹/API 보안',
  CSCO: '네트워크 · 방화벽',
  NET: '클라우드 보안 · 엣지 네트워크',
  PANW: '차세대 방화벽 · 보안 플랫폼',
  CRWD: '엔드포인트 · 클라우드 보안',
  FTNT: '방화벽 · 네트워크 보안',
  ANET: 'AI 데이터센터 네트워킹',
  LSCC: '저전력 FPGA · 인터페이스',
  HACK: '사이버보안 ETF',
  GEN: '개인 보안 SW',
  RGTI: '양자컴퓨팅',
  IONQ: '양자컴퓨팅',
  QBTS: '양자컴퓨팅',
  QUBT: '양자컴퓨팅',
  XNDU: '개별 급등주',
};

function toMemberRow(r: ScreenerStockRow): ThemeMemberRow {
  return {
    symbol: r.symbol,
    name: r.name,
    market: r.market,
    price: r.price,
    ret1d: r.ret1d,
    ret5d: r.ret1w,
    ret20d: r.ret1m,
    vs50: r.vs50,
    rsi: r.rsi,
    pe: r.pe,
    opMargin: r.opMargin,
    mcap: r.mcap,
  };
}

function toLeadingFromCore(r: ScreenerStockRow): LeadingStockItem {
  return {
    symbol: r.symbol,
    name: r.name,
    market: r.market,
    sector: r.sector,
    themes: [...r.themes],
    price: r.price,
    ret1d: r.ret1d,
    ret5d: r.ret1w,
    ret20d: r.ret1m,
    ret3m: r.ret3m,
    vs50: r.vs50,
    vs200: r.vs200,
    pctFrom52wHigh: r.pctFrom52wHigh ?? null,
    rvol: r.rvol20 ?? null,
    mcap: r.mcap,
    classified: r.themes.length > 0 || ALL_CYBER_SET.has(r.symbol),
    sourceUniverse: 'core',
    roleHint: CORE_ROLE_HINTS[r.symbol] ?? null,
  };
}

/**
 * Builds a standalone `사이버보안 · 하드웨어 보안` theme so surging security stocks
 * are never masked inside the broader `소프트웨어/클라우드` median (e.g. Enterprise SaaS drag).
 */
export function buildCybersecurityTheme(params: {
  readonly rowBySymbol: ReadonlyMap<string, ScreenerStockRow>;
  readonly screenerExtended: V1ScreenerExtendedFile | null | undefined;
}): ThemeSummary | null {
  const members: ThemeMemberRow[] = [];
  const seen = new Set<string>();
  const extData = params.screenerExtended?.data ?? {};
  const extNames = new Map<string, string>();
  for (const idRow of params.screenerExtended?.identity ?? []) {
    const sym = typeof idRow.sym === 'string' ? idRow.sym.toUpperCase() : '';
    const nm = nonEmptyStringOrNull((idRow as Record<string, unknown>).name);
    if (sym && nm) extNames.set(sym, nm);
  }

  for (const sym of [...CYBER_SW_SYMBOLS, ...CYBER_HW_NET_SYMBOLS]) {
    if (seen.has(sym)) continue;
    const core = params.rowBySymbol.get(sym);
    if (core) {
      seen.add(sym);
      members.push(toMemberRow(core));
      continue;
    }
    const ext = extData[sym];
    if (!ext) continue;
    seen.add(sym);
    members.push({
      symbol: sym,
      name: EXTENDED_NAMES[sym]?.name ?? extNames.get(sym) ?? sym,
      market: 'US',
      price: null,
      ret1d: finiteOrNull(ext.ret1d) !== null ? roundTo(finiteOrNull(ext.ret1d)!, 2) : null,
      ret5d: finiteOrNull(ext.ret5d) !== null ? roundTo(finiteOrNull(ext.ret5d)!, 2) : null,
      ret20d: finiteOrNull(ext.ret1m) !== null ? roundTo(finiteOrNull(ext.ret1m)!, 2) : null,
      vs50: finiteOrNull(ext.pctSma50) !== null ? roundTo(finiteOrNull(ext.pctSma50)!, 2) : null,
      rsi: finiteOrNull(ext.rsi) !== null ? roundTo(finiteOrNull(ext.rsi)!, 1) : null,
      pe: null,
      opMargin: finiteOrNull(ext.opMargin) !== null ? roundTo(finiteOrNull(ext.opMargin)!, 1) : null,
      mcap: null,
    });
  }

  if (members.length < 4) return null;
  members.sort((a, b) => (b.ret20d ?? -999) - (a.ret20d ?? -999));

  const ret1dMedian = medianOf(members.map((m) => m.ret1d).filter((v): v is number => v !== null));
  const ret5dMedian = medianOf(members.map((m) => m.ret5d).filter((v): v is number => v !== null));
  const ret20dMedian = medianOf(members.map((m) => m.ret20d).filter((v): v is number => v !== null));
  const with50 = members.filter((m) => m.vs50 !== null);
  const above50 = with50.filter((m) => (m.vs50 ?? 0) > 0).length;
  const pctAbove50d = with50.length > 0 ? roundTo((above50 / with50.length) * 100, 1) : null;

  const subGroup = (name: string, list: readonly string[]) => {
    const syms = list.filter((s) => seen.has(s));
    const subRows = members.filter((m) => syms.includes(m.symbol));
    return {
      name,
      symbols: syms,
      medianRet5d: medianOf(subRows.map((m) => m.ret5d).filter((v): v is number => v !== null)),
      medianRet20d: medianOf(subRows.map((m) => m.ret20d).filter((v): v is number => v !== null)),
    };
  };

  const strengthState: ThemeSummary['strengthState'] =
    ret20dMedian !== null && ret20dMedian >= 10 && (pctAbove50d ?? 0) >= 60
      ? 'leading'
      : ret20dMedian !== null && ret20dMedian > 0
        ? 'improving'
        : 'weakening';

  const ranked5d = members.filter((m) => m.ret5d !== null).sort((a, b) => (b.ret5d ?? 0) - (a.ret5d ?? 0));
  const strongest = ranked5d[0] ?? null;
  const weakest = ranked5d.at(-1) ?? null;

  return {
    id: 'cybersecurity',
    name: '사이버보안 · 하드웨어 보안',
    market: 'US',
    memberCount: members.length,
    leaders: members.slice(0, 6).map((m) => m.symbol),
    ret1dMedian: ret1dMedian !== null ? roundTo(ret1dMedian, 2) : null,
    ret5dMedian: ret5dMedian !== null ? roundTo(ret5dMedian, 2) : null,
    ret20dMedian: ret20dMedian !== null ? roundTo(ret20dMedian, 2) : null,
    pctAbove50d,
    strengthState,
    rrgTrail: [],
    etf: 'HACK',
    members,
    subThemes: [
      subGroup('클라우드·AI 보안 SW', CYBER_SW_SYMBOLS),
      subGroup('방화벽·네트워크·하드웨어 보안', CYBER_HW_NET_SYMBOLS),
    ],
    strongestSymbol: strongest?.symbol ?? null,
    weakestSymbol: weakest?.symbol ?? null,
    spread5dPp:
      strongest?.ret5d != null && weakest?.ret5d != null
        ? roundTo(strongest.ret5d - weakest.ret5d, 1)
        : null,
  };
}

/**
 * Builds a standalone `헬스케어 · 의료·바이오` US theme covering large pharma,
 * medtech, hospital operators, and healthcare REITs so defensive/new-high rotation
 * in healthcare is surfaced directly beside tech/cyclical themes.
 */
export function buildHealthcareTheme(params: {
  readonly rowBySymbol: ReadonlyMap<string, ScreenerStockRow>;
  readonly screenerExtended: V1ScreenerExtendedFile | null | undefined;
}): ThemeSummary | null {
  const members: ThemeMemberRow[] = [];
  const seen = new Set<string>();
  const extData = params.screenerExtended?.data ?? {};
  const extNames = new Map<string, string>();
  for (const idRow of params.screenerExtended?.identity ?? []) {
    const sym = typeof idRow.sym === 'string' ? idRow.sym.toUpperCase() : '';
    const nm = nonEmptyStringOrNull((idRow as Record<string, unknown>).name);
    if (sym && nm) extNames.set(sym, nm);
  }

  for (const sym of [...HEALTHCARE_PROVIDER_MEDTECH_SYMBOLS, ...HEALTHCARE_PHARMA_SYMBOLS]) {
    if (seen.has(sym)) continue;
    const core = params.rowBySymbol.get(sym);
    if (core) {
      seen.add(sym);
      members.push(toMemberRow(core));
      continue;
    }
    const ext = extData[sym];
    if (!ext) continue;
    seen.add(sym);
    const dv = finiteOrNull(ext.dollarVolume);
    const lv = finiteOrNull(ext.lastVolume);
    const derivedPrice = dv !== null && lv !== null && lv >= 100 && dv > 0 ? roundTo(dv / lv, 2) : null;
    members.push({
      symbol: sym,
      name: EXTENDED_NAMES[sym]?.name ?? extNames.get(sym) ?? sym,
      market: 'US',
      price: finiteOrNull(ext.valuationPrice) ?? derivedPrice,
      ret1d: finiteOrNull(ext.ret1d) !== null ? roundTo(finiteOrNull(ext.ret1d)!, 2) : null,
      ret5d: finiteOrNull(ext.ret5d) !== null ? roundTo(finiteOrNull(ext.ret5d)!, 2) : null,
      ret20d: finiteOrNull(ext.ret1m) !== null ? roundTo(finiteOrNull(ext.ret1m)!, 2) : null,
      vs50: finiteOrNull(ext.pctSma50) !== null ? roundTo(finiteOrNull(ext.pctSma50)!, 2) : null,
      rsi: finiteOrNull(ext.rsi) !== null ? roundTo(finiteOrNull(ext.rsi)!, 1) : null,
      pe: finiteOrNull(ext.pe),
      opMargin: finiteOrNull(ext.margin) !== null ? roundTo(finiteOrNull(ext.margin)!, 1) : null,
      mcap: finiteOrNull(ext.mcap),
    });
  }

  if (members.length < 4) return null;
  members.sort((a, b) => (b.ret5d ?? -999) - (a.ret5d ?? -999));

  const ret1dMedian = medianOf(members.map((m) => m.ret1d).filter((v): v is number => v !== null));
  const ret5dMedian = medianOf(members.map((m) => m.ret5d).filter((v): v is number => v !== null));
  const ret20dMedian = medianOf(members.map((m) => m.ret20d).filter((v): v is number => v !== null));
  const with50 = members.filter((m) => m.vs50 !== null);
  const above50 = with50.filter((m) => (m.vs50 ?? 0) > 0).length;
  const pctAbove50d = with50.length > 0 ? roundTo((above50 / with50.length) * 100, 1) : null;

  const subGroup = (name: string, list: readonly string[]) => {
    const syms = list.filter((s) => seen.has(s));
    const subRows = members.filter((m) => syms.includes(m.symbol));
    return {
      name,
      symbols: syms,
      medianRet5d: medianOf(subRows.map((m) => m.ret5d).filter((v): v is number => v !== null)),
      medianRet20d: medianOf(subRows.map((m) => m.ret20d).filter((v): v is number => v !== null)),
    };
  };

  const strengthState: ThemeSummary['strengthState'] =
    (pctAbove50d ?? 0) >= 60 && (ret20dMedian ?? 0) >= 2
      ? 'leading'
      : (ret5dMedian ?? 0) > 0 && (pctAbove50d ?? 0) >= 45
        ? 'improving'
        : (pctAbove50d ?? 0) >= 50
          ? 'weakening'
          : 'lagging';

  const ranked5d = members.filter((m) => m.ret5d !== null).sort((a, b) => (b.ret5d ?? 0) - (a.ret5d ?? 0));
  const strongest = ranked5d[0] ?? null;
  const weakest = ranked5d.at(-1) ?? null;

  return {
    id: 'healthcare',
    name: '헬스케어 · 의료·바이오',
    market: 'US',
    memberCount: members.length,
    leaders: members.slice(0, 6).map((m) => m.symbol),
    ret1dMedian: ret1dMedian !== null ? roundTo(ret1dMedian, 2) : null,
    ret5dMedian: ret5dMedian !== null ? roundTo(ret5dMedian, 2) : null,
    ret20dMedian: ret20dMedian !== null ? roundTo(ret20dMedian, 2) : null,
    pctAbove50d,
    strengthState,
    rrgTrail: [],
    etf: 'XLV',
    members,
    subThemes: [
      subGroup('병원·의료기기·헬스케어 리츠', HEALTHCARE_PROVIDER_MEDTECH_SYMBOLS),
      subGroup('대형 제약·바이오', HEALTHCARE_PHARMA_SYMBOLS),
    ],
    strongestSymbol: strongest?.symbol ?? null,
    weakestSymbol: weakest?.symbol ?? null,
    spread5dPp:
      strongest?.ret5d != null && weakest?.ret5d != null
        ? roundTo(strongest.ret5d - weakest.ret5d, 1)
        : null,
  };
}

export function buildBreakoutRadar(params: {
  readonly usThemes: readonly ThemeSummary[];
  readonly krThemes: readonly ThemeSummary[];
  readonly screenerRows: readonly ScreenerStockRow[];
  readonly screenerExtended: V1ScreenerExtendedFile | null | undefined;
  readonly headlines: readonly { readonly headline: string; readonly source: string; readonly date: string; readonly url?: string }[];
}): BreakoutRadar {
  // 1. Collect all sub-themes across US themes so surging pockets (e.g. Cybersecurity +34%) float to the top!
  const allSubs: SubThemeBreakoutItem[] = [];
  const seenSubKey = new Set<string>();
  for (const th of params.usThemes) {
    for (const sub of th.subThemes ?? []) {
      if (sub.medianRet20d === null || !Number.isFinite(sub.medianRet20d)) continue;
      const key = `${th.id}:${sub.name}`;
      if (seenSubKey.has(key)) continue;
      seenSubKey.add(key);
      allSubs.push({
        parentThemeId: th.id,
        parentThemeName: th.name,
        subThemeName: sub.name,
        market: th.market,
        memberCount: sub.symbols.length,
        medianRet5d: sub.medianRet5d !== null ? roundTo(sub.medianRet5d, 1) : null,
        medianRet20d: roundTo(sub.medianRet20d, 1),
        topSymbols: sub.symbols.slice(0, 5),
      });
    }
  }
  allSubs.sort((a, b) => (b.medianRet20d ?? -999) - (a.medianRet20d ?? -999));
  const topSubs = allSubs.slice(0, 8);
  const bottomSubs = allSubs.slice(-4).reverse();
  const subThemeMovers = [...topSubs, ...bottomSubs.filter((b) => !topSubs.some((t) => t.subThemeName === b.subThemeName && t.parentThemeId === b.parentThemeId))];

  // Preserve each horizon's leaders even when their one-month result is missing or negative.
  const leaders = (market: 'US' | 'KR', limit: number) => {
    const eligible = params.screenerRows.filter(r => r.market === market &&
      (market === 'KR' || r.mcap === null || r.mcap >= 5e8));
    const union = new Map<string, ScreenerStockRow>();
    for (const key of ['ret1m', 'ret1w', 'ret1d'] as const) {
      for (const row of eligible.filter(r => Number.isFinite(r[key]))
        .sort((a, b) => b[key]! - a[key]!).slice(0, limit)) union.set(row.symbol, row);
    }
    return [...union.values()].map(toLeadingFromCore);
  };
  const leadingStocksUs = leaders('US', 24);
  const leadingStocksKr = leaders('KR', 20);

  // 3. Unclassified core breakouts + notable liquid extended-universe security/momentum breakouts
  const coreUnclassified = params.screenerRows
    .filter((r) => r.market === 'US' && r.themes.length === 0 && r.ret1m !== null && r.ret1m >= 15 && (r.mcap === null || r.mcap >= 3e8))
    .sort((a, b) => (b.ret1m ?? -999) - (a.ret1m ?? -999))
    .slice(0, 12)
    .map((r) => ({
      ...toLeadingFromCore(r),
      classified: false,
      roleHint: CORE_ROLE_HINTS[r.symbol] ?? r.sector ?? '미분류 급등',
    }));

  const coreSet = new Set(params.screenerRows.map((r) => r.symbol.toUpperCase()));
  const extIdentity = new Map<string, { name: string; sector: string | null }>();
  for (const idRow of params.screenerExtended?.identity ?? []) {
    const sym = typeof idRow.sym === 'string' ? idRow.sym.toUpperCase() : '';
    const rec = idRow as Record<string, unknown>;
    if (sym) {
      extIdentity.set(sym, {
        name: nonEmptyStringOrNull(rec.name) ?? sym,
        sector: nonEmptyStringOrNull(rec.sector),
      });
    }
  }

  const extCandidates: LeadingStockItem[] = [];
  for (const [rawSym, raw] of Object.entries(params.screenerExtended?.data ?? {})) {
    const sym = rawSym.toUpperCase();
    if (coreSet.has(sym)) continue;
    const isKnownCyber = sym in EXTENDED_NAMES;
    const ret1m = finiteOrNull(raw.ret1m);
    const dvol = finiteOrNull(raw.dollarVolume30d);
    if (ret1m === null) continue;
    // Filter out micro-cap pump spikes (>150% 1M with thin liquidity) unless known security leader
    if (!isKnownCyber && (ret1m < 25 || ret1m > 120 || dvol === null || dvol < 5e7)) continue;
    if (isKnownCyber && ret1m < 14) continue;
    extCandidates.push({
      symbol: sym,
      name: EXTENDED_NAMES[sym]?.name ?? extIdentity.get(sym)?.name ?? sym,
      market: 'US',
      sector: extIdentity.get(sym)?.sector ?? (isKnownCyber ? 'Cybersecurity' : null),
      themes: isKnownCyber ? ['cybersecurity'] : [],
      price: null,
      ret1d: finiteOrNull(raw.ret1d) !== null ? roundTo(finiteOrNull(raw.ret1d)!, 2) : null,
      ret5d: finiteOrNull(raw.ret5d) !== null ? roundTo(finiteOrNull(raw.ret5d)!, 2) : null,
      ret20d: roundTo(ret1m, 2),
      ret3m: finiteOrNull(raw.ret3m) !== null ? roundTo(finiteOrNull(raw.ret3m)!, 2) : null,
      vs50: finiteOrNull(raw.pctSma50) !== null ? roundTo(finiteOrNull(raw.pctSma50)!, 1) : null,
      vs200: finiteOrNull(raw.pctSma200) !== null ? roundTo(finiteOrNull(raw.pctSma200)!, 1) : null,
      pctFrom52wHigh: finiteOrNull(raw.pctFrom52wHigh) !== null ? roundTo(finiteOrNull(raw.pctFrom52wHigh)!, 1) : null,
      rvol: finiteOrNull(raw.rvol20) !== null ? roundTo(finiteOrNull(raw.rvol20)!, 2) : null,
      mcap: null,
      classified: isKnownCyber,
      sourceUniverse: 'extended',
      roleHint: EXTENDED_NAMES[sym]?.role ?? '확장 유니버스 급등',
    });
  }
  extCandidates.sort((a, b) => (b.ret20d ?? -999) - (a.ret20d ?? -999));

  // Combine core unclassified + notable extended-universe breakouts (tab: 미분류·확장 급등)
  const unclassifiedBreakouts = [
    ...coreUnclassified,
    ...extCandidates.slice(0, 10),
  ]
    .sort((a, b) => (b.ret20d ?? -999) - (a.ret20d ?? -999))
    .slice(0, 20);

  // 4. Match verified headlines explaining surging themes (cyber/AI hacking, quantum, security defense)
  const seenHl = new Set<string>();
  const relatedCatalysts: BreakoutCatalyst[] = [];
  for (const h of params.headlines) {
    if (isLowQualityNoiseHeadline(h.headline)) continue;
    const key = h.headline.toLowerCase().slice(0, 48);
    if (seenHl.has(key)) continue;
    let tag: string | null = null;
    if (/해킹|사이버|보안|파로알토|팔로알토|크라우드스트라이크|포티넷|\bcyber\w*|\bhack\w*|palo alto|crowdstrike|fortinet|cloudflare/i.test(h.headline)) {
      tag = '사이버보안·해킹';
    } else if (/양자|\bquantum\b|\bionq\b|\brigetti\b/i.test(h.headline)) {
      tag = '양자컴퓨팅';
    } else if (/방산|방위산업|군수|미사일|전투기|(?<![가-힣])드론|\bdefense\b|\bmissile\b|\bdrone\b/i.test(h.headline)) {
      tag = '방산';
    }
    if (!tag) continue;
    seenHl.add(key);
    relatedCatalysts.push({
      headline: h.headline,
      source: h.source,
      date: h.date,
      tag,
      ...(h.url ? { url: h.url } : {}),
    });
    if (relatedCatalysts.length >= 6) break;
  }

  return {
    subThemeMovers,
    leadingStocksUs,
    leadingStocksKr,
    unclassifiedBreakouts,
    relatedCatalysts,
  };
}
