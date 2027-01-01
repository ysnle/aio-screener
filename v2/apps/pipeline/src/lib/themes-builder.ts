import {
  SNAPSHOT_SCHEMA_VERSION,
  ThemesSnapshotSchema,
  asIsoDay,
  type AiSupplyLayer,
  type IsoDay,
  type RrgPoint,
  type ScreenerStockRow,
  type SectorMetric,
  type SectorTopMember,
  type Sp500MapItem,
  type SubThemeSummary,
  type ThemeMemberRow,
  type ThemeSummary,
  type ThemesSnapshot,
} from '@aio/contracts';
import type {
  ClassicKrStockEntry,
  ClassicKrThemeMember,
  ClassicRrgSectorEntry,
  ClassicThemeEntry,
} from './registry-types';
import { finiteOrNull, isRecord, medianOf, roundTo } from './fs-utils';
import { buildAiSupplyChainDashboard } from './ai-chain-dashboard-builder';
import { buildBreakoutRadar, buildCybersecurityTheme, buildHealthcareTheme } from './breakout-radar-builder';
import type { V1ScreenerExtendedFile } from './breadth-builder';
import type { V1ConsensusEstimatesFile } from './dossiers-builder';

export interface V1RotationItem {
  readonly rsRatio?: number;
  readonly rsMomentum?: number;
  readonly quadrant?: string;
  readonly dailyPct?: number;
  readonly weeklyPct?: number;
  readonly sessionDate?: string;
}

export interface V1RotationDetailFile {
  readonly items?: Readonly<Record<string, { readonly trail?: readonly { readonly sessionDate?: string; readonly rsRatio?: number; readonly rsMomentum?: number }[] }>>;
}

export interface V1Sp500WeightsFile {
  readonly rows?: readonly { readonly sym?: string; readonly sector?: string; readonly weight?: number }[];
}

const SECTOR_ETF_TO_GICS: Readonly<Record<string, string>> = {
  XLK: 'Information Technology',
  XLF: 'Financials',
  XLE: 'Energy',
  XLV: 'Health Care',
  XLI: 'Industrials',
  XLY: 'Consumer Discretionary',
  XLP: 'Consumer Staples',
  XLRE: 'Real Estate',
  XLB: 'Materials',
  XLU: 'Utilities',
  XLC: 'Communication',
};

const SECTOR_ETF_TO_SCREENER_SECTOR: Readonly<Record<string, readonly string[]>> = {
  XLK: ['Technology', 'Information Technology'],
  XLF: ['Financials', 'Financial Services'],
  XLE: ['Energy'],
  XLV: ['Health Care', 'Healthcare'],
  XLI: ['Industrials'],
  XLY: ['Consumer Discretionary', 'Consumer Cyclical', 'Consumer'],
  XLP: ['Consumer Staples', 'Consumer Defensive'],
  XLRE: ['Real Estate'],
  XLB: ['Materials', 'Basic Materials'],
  XLU: ['Utilities'],
  XLC: ['Communication', 'Communication Services'],
};

const KR_THEME_NAMES: Readonly<Record<string, string>> = {
  defense: '방산 · 항공우주',
  semi: '반도체',
  semis: '반도체',
  hbm: 'HBM · 메모리',
  power: '전력기기 · 변압기',
  'power-grid': '전력망 · 변압기',
  nuclear: '원전',
  shipbuilding: '조선',
  bio: '바이오 · 헬스케어',
  battery: '2차전지',
  auto: '자동차 · 부품',
  robot: '로봇 · 자동화',
  robotics: '로봇 · 자동화',
  ai: 'AI · 소프트웨어',
  'ai-sw': 'AI · 소프트웨어',
  finance: '금융 · 밸류업',
  holding: '지주사',
  steel: '철강 · 소재',
  chem: '화학 · 소재',
  steel_chem: '철강 · 화학',
  food: '음식료 · K-푸드',
  kfood: 'K-푸드',
  beauty: '화장품 · K-뷰티',
  kbeauty: 'K-뷰티',
  kcontent: 'K-콘텐츠 · 엔터',
  entertainment: '엔터 · 미디어',
  gaming: '게임',
  telecom: '통신',
  construction: '건설 · 인프라',
  shipping: '해운 · 물류',
  logistics: '해운 · 물류',
  retail: '유통 · 소비',
  display: '디스플레이',
  space: '우주 · 항공',
  crypto: '가상자산 · 핀테크',
  medtech_kr: '의료기기 · 미용',
  energy_kr: '에너지 · 정유',
  photonics_kr: '광통신 · 포토닉스',
  wind_solar: '풍력 · 태양광',
  hydrogen: '수소 · 연료전지',
};

const AI_SUPPLY_CHAIN_LAYERS: readonly {
  readonly id: string;
  readonly order: number;
  readonly name: string;
  readonly description: string;
  readonly symbols: readonly string[];
}[] = [
  { id: 'ai-l01-fuel', order: 1, name: '연료·발전원(원전/가스)', description: '데이터센터 기저부하 전력 공급원', symbols: ['CEG', 'VST', 'TLN', 'NRG', 'OKLO', 'CCJ', 'EQT'] },
  { id: 'ai-l02-grid', order: 2, name: '송배전·전력기기', description: '고압 변압기·개폐장치·전력망 현대화', symbols: ['ETN', 'GEV', 'VRT', 'HUBB', 'PWR', 'EME', '267260.KS', '010120.KS'] },
  { id: 'ai-l03-cooling', order: 3, name: '냉각·열관리', description: '액체냉각·CDU·데이터센터 공조', symbols: ['VRT', 'TT', 'CARR', 'MOD', 'FIX', 'JCI'] },
  { id: 'ai-l04-dc-reit', order: 4, name: '데이터센터·부동산', description: '코로케이션 및 하이퍼스케일 캠퍼스', symbols: ['EQIX', 'DLR', 'IREN', 'CORZ', 'APLD', 'CIFR'] },
  { id: 'ai-l05-eda', order: 5, name: 'EDA·IP 설계툴', description: '첨단 칩 설계 소프트웨어 및 표준 IP', symbols: ['SNPS', 'CDNS', 'ARM', 'ANSS'] },
  { id: 'ai-l06-wfe', order: 6, name: '반도체 장비(WFE)', description: '노광·식각·증착·검사 핵심 장비', symbols: ['ASML', 'AMAT', 'LRCX', 'KLAC', 'TER', 'ONTO', '042700.KS'] },
  { id: 'ai-l07-materials', order: 7, name: '웨이퍼·소재', description: '특수가스·포토레지스트·기판 소재', symbols: ['LIN', 'APD', 'ENTG', 'MKSI', 'FORM', '357780.KQ'] },
  { id: 'ai-l08-foundry', order: 8, name: '파운드리(위탁생산)', description: '선단 공정 웨이퍼 제조 및 생산능력', symbols: ['TSM', 'INTC', 'GFS', 'UMC', '005930.KS'] },
  { id: 'ai-l09-packaging', order: 9, name: '첨단 패키징·테스트', description: 'CoWoS·HBM 적층 및 OSAT 테스트', symbols: ['TSM', 'AMKR', 'ASX', 'KLIC', 'CAMT', '042700.KS'] },
  { id: 'ai-l10-memory', order: 10, name: 'HBM·메모리 반도체', description: '고대역폭 메모리(HBM)·DDR5·eSSD', symbols: ['MU', '000660.KS', '005930.KS', 'WDC', 'STX', 'SNDK'] },
  { id: 'ai-l11-gpu', order: 11, name: 'GPU·범용 AI 가속기', description: '학습·추론용 병렬 연산 프로세서', symbols: ['NVDA', 'AMD', 'INTC'] },
  { id: 'ai-l12-asic', order: 12, name: '커스텀 ASIC·XPU', description: '하이퍼스케일러 맞춤형 AI 칩 설계', symbols: ['AVGO', 'MRVL', 'ALAB', 'LSCC'] },
  { id: 'ai-l13-optics', order: 13, name: '네트워킹·광통신', description: '800G/1.6T 광트랜시버·스위치·구리 인터커넥트', symbols: ['ANET', 'COHR', 'LITE', 'FN', 'CIEN', 'CRDO', 'APH'] },
  { id: 'ai-l14-servers', order: 14, name: '서버·OEM·EMS', description: 'AI 랙 통합 조립·ODM 공급망', symbols: ['DELL', 'SMCI', 'HPE', 'CLS', 'JBL', 'FLEX'] },
  { id: 'ai-l15-cloud', order: 15, name: '하이퍼스케일러·클라우드', description: 'AI 인프라 설비투자(CapEx) 최종 수요처', symbols: ['MSFT', 'AMZN', 'GOOGL', 'META', 'ORCL', 'CRWV', 'NBIS'] },
  { id: 'ai-l16-software', order: 16, name: '데이터·AI 소프트웨어', description: '엔터프라이즈 AI 플랫폼·보안·응용', symbols: ['PLTR', 'NOW', 'CRM', 'SNOW', 'DDOG', 'MDB', 'PANW', 'CRWD'] },
];

function extractTrail(
  detail: V1RotationDetailFile | null,
  sym: string,
): RrgPoint[] {
  const rawTrail = detail?.items?.[sym]?.trail;
  if (!Array.isArray(rawTrail)) return [];
  const points: RrgPoint[] = [];
  for (const pt of rawTrail.slice(-16)) {
    const date = asIsoDay(pt.sessionDate);
    const rsRatio = finiteOrNull(pt.rsRatio);
    const rsMomentum = finiteOrNull(pt.rsMomentum);
    if (!date || rsRatio === null || rsMomentum === null) continue;
    points.push({ date, rsRatio: roundTo(rsRatio, 2), rsMomentum: roundTo(rsMomentum, 2) });
  }
  return points;
}

function mapQuadrant(raw: string | undefined): ThemeSummary['strengthState'] {
  if (!raw) return 'unknown';
  const lower = raw.toLowerCase();
  if (lower.includes('lead')) return 'leading';
  if (lower.includes('improv')) return 'improving';
  if (lower.includes('weaken')) return 'weakening';
  if (lower.includes('lag')) return 'lagging';
  return 'unknown';
}

function inferStrengthFromTrail(trail: readonly RrgPoint[]): ThemeSummary['strengthState'] {
  const last = trail.at(-1);
  if (!last) return 'unknown';
  if (last.rsRatio >= 100 && last.rsMomentum >= 100) return 'leading';
  if (last.rsRatio < 100 && last.rsMomentum >= 100) return 'improving';
  if (last.rsRatio >= 100 && last.rsMomentum < 100) return 'weakening';
  return 'lagging';
}

function computePctAbove50(rows: readonly ScreenerStockRow[]): number | null {
  const valid = rows.filter((r) => r.vs50 !== null);
  if (valid.length === 0) return null;
  const above = valid.filter((r) => (r.vs50 ?? 0) > 0).length;
  return roundTo((above / valid.length) * 100, 1);
}

/**
 * Builds unified `themes.json` covering US themes, KR themes, 11 S&P 500 sectors
 * (with real `coveragePct` so UI auto-hides empty columns), RRG trails, and the
 * 16-layer AI supply chain.
 */
export function buildThemesSnapshot(params: {
  readonly snapshotId: string;
  readonly asOf: IsoDay;
  readonly screenerRows: readonly ScreenerStockRow[];
  readonly themeMap: readonly ClassicThemeEntry[];
  readonly krThemeMap: Readonly<Record<string, readonly ClassicKrThemeMember[]>>;
  readonly krStockDb: Readonly<Record<string, ClassicKrStockEntry>>;
  readonly rrgSectors: readonly ClassicRrgSectorEntry[];
  readonly rotationItems: Readonly<Record<string, V1RotationItem>>;
  readonly rotationDetail: V1RotationDetailFile | null;
  readonly sp500Weights: V1Sp500WeightsFile | null;
  readonly rawScreenerData?: Readonly<Record<string, Readonly<Record<string, unknown>>>> | null;
  readonly consensusEstimates?: V1ConsensusEstimatesFile | null;
  readonly twMonthlyRevenue?: Record<string, unknown> | null;
  readonly bigtechCashflow?: Record<string, unknown> | null;
  readonly hyOasBp?: number | null;
  readonly us10yPct?: number | null;
  readonly kospiRet5d?: number | null;
  readonly kospiRet20d?: number | null;
  readonly screenerExtended?: V1ScreenerExtendedFile | null;
  readonly headlines?: readonly { readonly headline: string; readonly source: string; readonly date: string; readonly url?: string }[];
}): ThemesSnapshot {
  const rowBySymbol = new Map<string, ScreenerStockRow>();
  for (const row of params.screenerRows) rowBySymbol.set(row.symbol, row);

const GICS_TO_KO: Readonly<Record<string, string>> = {
  'Information Technology': '기술',
  Financials: '금융',
  Energy: '에너지',
  'Health Care': '헬스케어',
  Industrials: '산업재',
  'Consumer Discretionary': '경기소비재',
  'Consumer Staples': '필수소비재',
  'Real Estate': '부동산',
  Materials: '소재',
  Utilities: '유틸리티',
  Communication: '커뮤니케이션',
  'Communication Services': '커뮤니케이션',
};

function toThemeMemberRow(r: ScreenerStockRow): ThemeMemberRow {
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
    pe: r.pe ?? r.fpe,
    opMargin: r.opMargin,
    mcap: r.mcap,
  };
}

function buildSpreadStats(rows: readonly ThemeMemberRow[]): {
  strongestSymbol: string | null;
  weakestSymbol: string | null;
  spread5dPp: number | null;
} {
  const with5d = rows.filter((r): r is ThemeMemberRow & { ret5d: number } => r.ret5d !== null && Number.isFinite(r.ret5d));
  if (with5d.length < 2) {
    return { strongestSymbol: with5d[0]?.symbol ?? null, weakestSymbol: null, spread5dPp: null };
  }
  const sorted = with5d.slice().sort((a, b) => b.ret5d - a.ret5d);
  const top = sorted[0]!;
  const bot = sorted[sorted.length - 1]!;
  return {
    strongestSymbol: top.symbol,
    weakestSymbol: bot.symbol,
    spread5dPp: roundTo(top.ret5d - bot.ret5d, 2),
  };
}

const usThemes: ThemeSummary[] = params.themeMap.map((theme) => {
    const memberSet = new Set<string>();
    for (const s of theme.leaders ?? []) memberSet.add(s.toUpperCase());
    for (const sub of theme.subThemes ?? []) {
      for (const s of sub.tickers) memberSet.add(s.toUpperCase());
    }
    const members = Array.from(memberSet);
    const matchedRows = members
      .map((sym) => rowBySymbol.get(sym))
      .filter((r): r is ScreenerStockRow => r !== undefined);

    const etfSym = theme.etf?.toUpperCase();
    const rotItem = etfSym ? params.rotationItems[etfSym] : undefined;
    const trail = etfSym ? extractTrail(params.rotationDetail, etfSym) : [];
    const strengthState =
      rotItem?.quadrant ? mapQuadrant(rotItem.quadrant) : inferStrengthFromTrail(trail);

    const ret1dMedian = medianOf(matchedRows.map((r) => r.ret1d).filter((v): v is number => v !== null));
    const ret5dMedian = medianOf(matchedRows.map((r) => r.ret1w).filter((v): v is number => v !== null));
    const ret20dMedian = medianOf(matchedRows.map((r) => r.ret1m).filter((v): v is number => v !== null));

    const memberRows = matchedRows
      .map(toThemeMemberRow)
      .sort((a, b) => (b.ret5d ?? -999) - (a.ret5d ?? -999));
    const spread = buildSpreadStats(memberRows);

    const subThemes: SubThemeSummary[] = (theme.subThemes ?? []).map((sub) => {
      const syms = sub.tickers.map((t) => t.toUpperCase());
      const subMatched = syms
        .map((s) => rowBySymbol.get(s))
        .filter((r): r is ScreenerStockRow => r !== undefined);
      const s5 = medianOf(subMatched.map((r) => r.ret1w).filter((v): v is number => v !== null));
      const s20 = medianOf(subMatched.map((r) => r.ret1m).filter((v): v is number => v !== null));
      return {
        name: sub.name,
        symbols: syms,
        medianRet5d: s5 !== null ? roundTo(s5, 2) : null,
        medianRet20d: s20 !== null ? roundTo(s20, 2) : null,
      };
    });

    return {
      id: theme.id,
      name: theme.nameKr,
      market: 'US',
      memberCount: members.length,
      leaders: (theme.leaders ?? []).slice(0, 8),
      ret1dMedian: ret1dMedian !== null ? roundTo(ret1dMedian, 2) : null,
      ret5dMedian: ret5dMedian !== null ? roundTo(ret5dMedian, 2) : null,
      ret20dMedian: ret20dMedian !== null ? roundTo(ret20dMedian, 2) : null,
      pctAbove50d: computePctAbove50(matchedRows),
      strengthState,
      rrgTrail: trail,
      etf: etfSym ?? null,
      members: memberRows,
      subThemes,
      strongestSymbol: spread.strongestSymbol,
      weakestSymbol: spread.weakestSymbol,
      spread5dPp: spread.spread5dPp,
    };
  });

  const krThemes: ThemeSummary[] = Object.entries(params.krThemeMap).map(([themeId, members]) => {
    const matchedRows: ScreenerStockRow[] = [];
    const leaders: string[] = [];
    for (const m of members) {
      const code = m.code.trim();
      const row = rowBySymbol.get(`${code}.KS`) ?? rowBySymbol.get(`${code}.KQ`);
      if (row) {
        matchedRows.push(row);
        if (leaders.length < 6) leaders.push(row.symbol);
      } else if (leaders.length < 6 && params.krStockDb[code]) {
        const suffix = params.krStockDb[code]?.market === 'KOSDAQ' ? '.KQ' : '.KS';
        leaders.push(`${code}${suffix}`);
      }
    }
    const ret1dMedian = medianOf(matchedRows.map((r) => r.ret1d).filter((v): v is number => v !== null));
    const ret5dMedian = medianOf(matchedRows.map((r) => r.ret1w).filter((v): v is number => v !== null));
    const ret20dMedian = medianOf(matchedRows.map((r) => r.ret1m).filter((v): v is number => v !== null));
    const memberRows = matchedRows
      .map(toThemeMemberRow)
      .sort((a, b) => (b.ret5d ?? -999) - (a.ret5d ?? -999));
    const spread = buildSpreadStats(memberRows);

    const pctAbove50d = computePctAbove50(matchedRows);
    const krBench5d = params.kospiRet5d ?? 0;
    const krBench20d = params.kospiRet20d ?? 0;
    const krStrengthState: ThemeSummary['strengthState'] = (() => {
      if (ret5dMedian === null && ret20dMedian === null && pctAbove50d === null) return 'unknown';
      const rel20 = ret20dMedian !== null ? ret20dMedian - krBench20d : 0;
      const rel5 = ret5dMedian !== null ? ret5dMedian - krBench5d : 0;
      const broad = (pctAbove50d ?? 0) >= 55;
      if (rel20 >= 0 && rel5 >= 0 && broad) return 'leading';
      if (rel5 > 0 && (rel20 < 0 || !broad)) return 'improving';
      if (rel20 >= 0 && rel5 < 0) return 'weakening';
      return 'lagging';
    })();

    return {
      id: `kr-${themeId}`,
      name: KR_THEME_NAMES[themeId] ?? themeId,
      market: 'KR',
      memberCount: members.length,
      leaders,
      ret1dMedian: ret1dMedian !== null ? roundTo(ret1dMedian, 2) : null,
      ret5dMedian: ret5dMedian !== null ? roundTo(ret5dMedian, 2) : null,
      ret20dMedian: ret20dMedian !== null ? roundTo(ret20dMedian, 2) : null,
      pctAbove50d,
      strengthState: krStrengthState,
      rrgTrail: [],
      etf: null,
      members: memberRows,
      subThemes: [],
      strongestSymbol: spread.strongestSymbol,
      weakestSymbol: spread.weakestSymbol,
      spread5dPp: spread.spread5dPp,
    };
  });

  // Aggregate S&P 500 sector weights & top constituents by GICS sector name.
  const weightByGics = new Map<string, number>();
  const weightsBySym = new Map<string, number>();
  const gicsBySym = new Map<string, string>();
  const sp500Map: Sp500MapItem[] = [];

  for (const row of params.sp500Weights?.rows ?? []) {
    if (!row.sym || !row.sector || typeof row.weight !== 'number' || !Number.isFinite(row.weight)) continue;
    const sym = row.sym.trim().toUpperCase();
    weightByGics.set(row.sector, (weightByGics.get(row.sector) ?? 0) + row.weight);
    weightsBySym.set(sym, row.weight);
    gicsBySym.set(sym, row.sector);
    const scRow = rowBySymbol.get(sym);
    sp500Map.push({
      symbol: sym,
      name: scRow?.name ?? sym,
      sector: row.sector,
      sectorKo: GICS_TO_KO[row.sector] ?? row.sector,
      weightPct: roundTo(row.weight, 3),
      price: scRow?.price ?? null,
      ret1d: scRow?.ret1d ?? null,
      ret5d: scRow?.ret1w ?? null,
      ret20d: scRow?.ret1m ?? null,
      ret3m: scRow?.ret3m ?? null,
      mcap: scRow?.mcap ?? null,
    });
  }
  sp500Map.sort((a, b) => b.weightPct - a.weightPct);

  const sectorEntries: ClassicRrgSectorEntry[] =
    params.rrgSectors.length >= 11
      ? [...params.rrgSectors]
      : [
          { sym: 'XLK', name: '기술' },
          { sym: 'XLF', name: '금융' },
          { sym: 'XLE', name: '에너지' },
          { sym: 'XLV', name: '헬스케어' },
          { sym: 'XLI', name: '산업재' },
          { sym: 'XLY', name: '경기소비재' },
          { sym: 'XLP', name: '필수소비재' },
          { sym: 'XLRE', name: '부동산' },
          { sym: 'XLB', name: '소재' },
          { sym: 'XLU', name: '유틸리티' },
          { sym: 'XLC', name: '커뮤니케이션' },
        ];

  const sectors: SectorMetric[] = sectorEntries.map((sec) => {
    const etf = sec.sym.toUpperCase();
    const gics = SECTOR_ETF_TO_GICS[etf];
    const weight = gics ? weightByGics.get(gics) : undefined;
    const aliases = new Set((SECTOR_ETF_TO_SCREENER_SECTOR[etf] ?? []).map((s) => s.toLowerCase()));
    const secRows = params.screenerRows.filter(
      (r) => r.market === 'US' && r.sector !== null && aliases.has(r.sector.toLowerCase()),
    );
    const etfRow = rowBySymbol.get(etf);
    const rot = isRecord(params.rotationItems[etf]) ? params.rotationItems[etf] : undefined;

    const validFpeCount = secRows.filter((r) => r.fpe !== null && r.fpe > 0).length;
    const fpeMedian = medianOf(secRows.map((r) => r.fpe).filter((v): v is number => v !== null && v > 0));
    const ret20dMedian = medianOf(secRows.map((r) => r.ret1m).filter((v): v is number => v !== null));
    const vs50Median = medianOf(secRows.map((r) => r.vs50).filter((v): v is number => v !== null));
    const coveragePct =
      secRows.length > 0
        ? roundTo((validFpeCount / secRows.length) * 100, 1)
        : 0;

    const topMembers: SectorTopMember[] = gics
      ? sp500Map
          .filter((item) => item.sector === gics)
          .slice(0, 8)
          .map((item) => ({
            symbol: item.symbol,
            name: item.name,
            weightPct: item.weightPct,
            ret1d: item.ret1d,
            ret5d: item.ret5d,
            ret20d: item.ret20d,
          }))
      : [];

    const rotAligned = rot && asIsoDay(rot.sessionDate) === params.asOf ? rot : undefined;
    return {
      id: etf.toLowerCase(),
      name: sec.name,
      etf,
      weightPct: weight !== undefined ? roundTo(weight, 2) : null,
      ret1d: finiteOrNull(rotAligned?.dailyPct) !== null ? roundTo(rotAligned?.dailyPct as number, 2) : (etfRow?.ret1d ?? null),
      ret5d: finiteOrNull(rotAligned?.weeklyPct) !== null ? roundTo(rotAligned?.weeklyPct as number, 2) : (etfRow?.ret1w ?? null),
      ret20d: etfRow?.ret1m ?? (ret20dMedian !== null ? roundTo(ret20dMedian, 2) : null),
      vs50: etfRow?.vs50 ?? (vs50Median !== null ? roundTo(vs50Median, 2) : null),
      fwdPe: fpeMedian !== null ? roundTo(fpeMedian, 1) : null,
      coveragePct: Math.max(0, Math.min(100, coveragePct)),
      rrgTrail: extractTrail(params.rotationDetail, etf),
      topMembers,
    };
  });

  // Unused lookup guards kept quiet.
  void weightsBySym;
  void gicsBySym;

  const aiSupplyChain: AiSupplyLayer[] = AI_SUPPLY_CHAIN_LAYERS.map((layer) => {
    const matched = layer.symbols
      .map((sym) => rowBySymbol.get(sym))
      .filter((r): r is ScreenerStockRow => r !== undefined);
    const medRet = medianOf(matched.map((r) => r.ret1m).filter((v): v is number => v !== null));
    const medMargin = medianOf(matched.map((r) => r.opMargin).filter((v): v is number => v !== null));
    return {
      id: layer.id,
      order: layer.order,
      name: layer.name,
      description: layer.description,
      symbols: [...layer.symbols],
      medianRet20d: medRet !== null ? roundTo(medRet, 2) : null,
      medianMargin: medMargin !== null ? roundTo(medMargin, 1) : null,
    };
  });

  const aiSupplyChainDashboard = buildAiSupplyChainDashboard({
    layerDefs: AI_SUPPLY_CHAIN_LAYERS,
    rowBySymbol,
    rawScreenerData: params.rawScreenerData,
    consensusEstimates: params.consensusEstimates,
    twMonthlyRevenue: params.twMonthlyRevenue,
    bigtechCashflow: params.bigtechCashflow,
    hyOasBp: params.hyOasBp,
    us10yPct: params.us10yPct,
  });

  const cyberTheme = buildCybersecurityTheme({
    rowBySymbol,
    screenerExtended: params.screenerExtended,
  });
  const healthcareTheme = buildHealthcareTheme({
    rowBySymbol,
    screenerExtended: params.screenerExtended,
  });
  const extraUsThemes = [
    ...(cyberTheme && !usThemes.some((t) => t.id === 'cybersecurity') ? [cyberTheme] : []),
    ...(healthcareTheme && !usThemes.some((t) => t.id === 'healthcare') ? [healthcareTheme] : []),
  ];
  const finalUsThemes =
    extraUsThemes.length > 0
      ? [...usThemes, ...extraUsThemes].sort((a, b) => (b.ret5dMedian ?? -999) - (a.ret5dMedian ?? -999))
      : usThemes;

  const breakoutRadar = buildBreakoutRadar({
    usThemes: finalUsThemes,
    krThemes,
    screenerRows: params.screenerRows,
    screenerExtended: params.screenerExtended,
    headlines: params.headlines ?? [],
  });

  return ThemesSnapshotSchema.parse({
    schemaVersion: SNAPSHOT_SCHEMA_VERSION,
    snapshotId: params.snapshotId,
    asOf: params.asOf,
    usThemes: finalUsThemes,
    krThemes,
    sectors,
    aiSupplyChain,
    ...(sp500Map.length > 0 ? { sp500Map } : {}),
    aiSupplyChainDashboard,
    breakoutRadar,
  });
}
