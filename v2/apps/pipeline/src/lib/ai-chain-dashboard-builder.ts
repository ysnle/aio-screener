import type {
  AiBellwether,
  AiChainLayerDetail,
  AiSupplyChainDashboard,
  ScreenerStockRow,
} from '@aio/contracts';
import { finiteOrNull, isRecord, medianOf, nonEmptyStringOrNull, roundTo } from './fs-utils';
import type { V1ConsensusEstimatesFile } from './dossiers-builder';

export interface AiLayerDef {
  readonly id: string;
  readonly order: number;
  readonly name: string;
  readonly description: string;
  readonly symbols: readonly string[];
}

const BELLWETHER_DEFS: readonly { readonly symbol: string; readonly name: string; readonly role: string }[] = [
  { symbol: 'SOXX', name: 'iShares 반도체 ETF', role: '반도체 대표' },
  { symbol: 'NVDA', name: '엔비디아', role: 'GPU 가속기' },
  { symbol: 'MU', name: '마이크론', role: 'HBM·메모리' },
  { symbol: 'AVGO', name: '브로드컴', role: '커스텀 ASIC·네트워크' },
  { symbol: 'TSM', name: 'TSMC', role: '선단 파운드리' },
  { symbol: 'MSFT', name: '마이크로소프트', role: '하이퍼스케일러' },
  { symbol: 'AMZN', name: '아마존', role: '클라우드·CapEx' },
  { symbol: 'META', name: '메타', role: 'AI 광고·인프라' },
  { symbol: 'ORCL', name: '오라클', role: 'AI 클라우드·부채 민감' },
  { symbol: 'VRT', name: '버티브', role: '전력·액체냉각' },
];

function parseBeatStats(histStr: unknown): { beat: number; measured: number } {
  if (typeof histStr !== 'string' || !histStr.trim()) return { beat: 0, measured: 0 };
  const parts = histStr.split(';');
  // Inspect latest quarter only (first segment: "period:actual:consensus")
  const first = parts[0]?.trim();
  if (!first) return { beat: 0, measured: 0 };
  const [, actualRaw, estRaw] = first.split(':');
  const actual = actualRaw !== undefined && actualRaw.trim() !== '' ? finiteOrNull(Number(actualRaw)) : null;
  const est = estRaw !== undefined && estRaw.trim() !== '' ? finiteOrNull(Number(estRaw)) : null;
  if (actual === null || est === null) return { beat: 0, measured: 0 };
  return { beat: actual > est ? 1 : 0, measured: 1 };
}

export function buildAiSupplyChainDashboard(params: {
  readonly layerDefs: readonly AiLayerDef[];
  readonly rowBySymbol: ReadonlyMap<string, ScreenerStockRow>;
  readonly rawScreenerData?: Readonly<Record<string, Readonly<Record<string, unknown>>>> | null;
  readonly consensusEstimates?: V1ConsensusEstimatesFile | null;
  readonly twMonthlyRevenue?: Record<string, unknown> | null;
  readonly bigtechCashflow?: Record<string, unknown> | null;
  readonly hyOasBp?: number | null;
  readonly us10yPct?: number | null;
}): AiSupplyChainDashboard {
  const ceRows = isRecord(params.consensusEstimates?.rows) ? params.consensusEstimates.rows : {};

  // Build 16 enriched layer rows
  const layers: AiChainLayerDetail[] = params.layerDefs.map((def) => {
    const members = def.symbols
      .map((sym) => {
        const r = params.rowBySymbol.get(sym);
        if (!r) return null;
        return {
          symbol: r.symbol,
          name: r.name,
          market: r.market,
          ret1d: r.ret1d,
          ret5d: r.ret1w,
          ret20d: r.ret1m,
          vs50: r.vs50,
          vs200: r.vs200,
          pe: r.pe,
          fpe: r.fpe,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    const ret1d = medianOf(members.map((m) => m.ret1d).filter((v): v is number => v !== null));
    const ret5d = medianOf(members.map((m) => m.ret5d).filter((v): v is number => v !== null));
    const ret20d = medianOf(members.map((m) => m.ret20d).filter((v): v is number => v !== null));
    const margins = def.symbols
      .map((sym) => params.rowBySymbol.get(sym)?.opMargin ?? null)
      .filter((v): v is number => v !== null);
    const medianMargin = medianOf(margins);

    const trailingPes = members
      .map((m) => m.pe)
      .filter((v): v is number => v !== null && v > 0 && v < 150);
    const forwardPes = members
      .map((m) => m.fpe)
      .filter((v): v is number => v !== null && v > 0 && v < 150);

    let revisionsUp = 0;
    let revisionsDown = 0;
    let revisionsMeasured = 0;
    let beatCount = 0;
    let beatMeasured = 0;

    for (const sym of def.symbols) {
      const ce = isRecord(ceRows[sym]) ? ceRows[sym] : null;
      if (!ce) continue;
      const fwd = isRecord(ce.fwd) ? ce.fwd : null;
      const up = finiteOrNull(fwd?.up4w);
      const down = finiteOrNull(fwd?.down4w);
      if (up !== null || down !== null) {
        revisionsMeasured += 1;
        if ((up ?? 0) > (down ?? 0)) revisionsUp += 1;
        else if ((down ?? 0) > (up ?? 0)) revisionsDown += 1;
      }
      const b = parseBeatStats(ce.hist);
      beatCount += b.beat;
      beatMeasured += b.measured;
    }

    let statusTag: AiChainLayerDetail['statusTag'] = 'neutral';
    let statusLabel = '혼조·관찰';
    if (ret20d !== null && ret20d < -2 && revisionsUp > revisionsDown) {
      statusTag = 'compression';
      statusLabel = '전망↑ · 주가↓';
    } else if (ret20d !== null && ret20d < -2 && revisionsDown >= revisionsUp && revisionsMeasured > 0) {
      statusTag = 'damage';
      statusLabel = '전망·주가 동반↓';
    } else if (ret20d !== null && ret20d > 2 && beatMeasured > 0 && beatCount / beatMeasured >= 0.6) {
      statusTag = 'confirmed';
      statusLabel = '실적 확인·상승';
    } else if (ret20d !== null && ret20d > 5) {
      statusTag = 'expected';
      statusLabel = '기대 선반영';
    }

    return {
      id: def.id,
      order: def.order,
      name: def.name,
      description: def.description,
      ret1d: ret1d !== null ? roundTo(ret1d, 2) : null,
      ret5d: ret5d !== null ? roundTo(ret5d, 2) : null,
      ret20d: ret20d !== null ? roundTo(ret20d, 2) : null,
      medianMargin: medianMargin !== null ? roundTo(medianMargin, 1) : null,
      revisionsUp,
      revisionsDown,
      revisionsMeasured,
      beatCount,
      beatMeasured,
      trailingPeMedian: medianOf(trailingPes) !== null ? roundTo(medianOf(trailingPes)!, 1) : null,
      forwardPeMedian: medianOf(forwardPes) !== null ? roundTo(medianOf(forwardPes)!, 1) : null,
      statusTag,
      statusLabel,
      members,
    };
  });

  // Taiwan monthly revenue (real physical order proxy)
  let taiwanRevenue: AiSupplyChainDashboard['taiwanRevenue'];
  if (params.twMonthlyRevenue && Array.isArray(params.twMonthlyRevenue.companies)) {
    const rawCompanies = params.twMonthlyRevenue.companies as Record<string, unknown>[];
    const companyByCode = new Map<string, { code: string; name: string; industry: string; month: string; momPct: number | null; yoyPct: number | null; ytdYoyPct: number | null }>();
    const companies = rawCompanies
      .map((c) => {
        const code = nonEmptyStringOrNull(c.code);
        if (!code) return null;
        const item = {
          code,
          name: nonEmptyStringOrNull(c.nameKo) ?? nonEmptyStringOrNull(c.sourceName) ?? code,
          industry: nonEmptyStringOrNull(c.industry) ?? '',
          month: nonEmptyStringOrNull(c.month) ?? '',
          momPct: finiteOrNull(c.momPct) !== null ? roundTo(finiteOrNull(c.momPct)!, 1) : null,
          yoyPct: finiteOrNull(c.yoyPct) !== null ? roundTo(finiteOrNull(c.yoyPct)!, 1) : null,
          ytdYoyPct: finiteOrNull(c.ytdYoyPct) !== null ? roundTo(finiteOrNull(c.ytdYoyPct)!, 1) : null,
        };
        companyByCode.set(code, item);
        return item;
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    const rawGroups = Array.isArray(params.twMonthlyRevenue.groups)
      ? (params.twMonthlyRevenue.groups as Record<string, unknown>[])
      : [];
    const groups = rawGroups.map((g) => {
      const codes = Array.isArray(g.codes) ? g.codes.filter((x): x is string => typeof x === 'string') : [];
      const groupRows = codes.map((c) => companyByCode.get(c)).filter((x): x is NonNullable<typeof x> => Boolean(x));
      const yoys = groupRows.map((x) => x.yoyPct).filter((v): v is number => v !== null);
      const moms = groupRows.map((x) => x.momPct).filter((v): v is number => v !== null);
      return {
        id: nonEmptyStringOrNull(g.id) ?? '',
        name: nonEmptyStringOrNull(g.name) ?? '',
        codes,
        avgYoyPct: yoys.length > 0 ? roundTo(yoys.reduce((s, v) => s + v, 0) / yoys.length, 1) : null,
        avgMomPct: moms.length > 0 ? roundTo(moms.reduce((s, v) => s + v, 0) / moms.length, 1) : null,
      };
    });

    taiwanRevenue = {
      latestMonth: nonEmptyStringOrNull(params.twMonthlyRevenue.latestMonth) ?? '',
      tableDate: nonEmptyStringOrNull(params.twMonthlyRevenue.tableDate),
      source: nonEmptyStringOrNull(params.twMonthlyRevenue.source),
      groups,
      companies,
    };
  }

  // BigTech hyperscaler CapEx vs OCF / FCF
  let bigtechCapex: AiSupplyChainDashboard['bigtechCapex'];
  if (params.bigtechCashflow && isRecord(params.bigtechCashflow.hyperscalers)) {
    const hs = params.bigtechCashflow.hyperscalers;
    const yrAgo = isRecord(hs.yearAgo) ? hs.yearAgo : null;
    const capex = finiteOrNull(hs.capex);
    const ocf = finiteOrNull(hs.ocf);
    const fcf = finiteOrNull(hs.fcf);
    const yrCapex = finiteOrNull(yrAgo?.capex);
    const rawIssuers = Array.isArray(params.bigtechCashflow.issuers)
      ? (params.bigtechCashflow.issuers as Record<string, unknown>[])
      : [];
    const issuers = rawIssuers
      .filter((it) => it.group === 'hyperscaler' && isRecord(it.ttm))
      .map((it) => {
        const ttm = it.ttm as Record<string, unknown>;
        const c = finiteOrNull(ttm.capex);
        const o = finiteOrNull(ttm.ocf);
        const f = finiteOrNull(ttm.fcf);
        const ratio = finiteOrNull(ttm.capexToOcfPct);
        return {
          symbol: nonEmptyStringOrNull(it.symbol) ?? '',
          name: nonEmptyStringOrNull(it.nameKo) ?? nonEmptyStringOrNull(it.symbol) ?? '',
          endDate: nonEmptyStringOrNull(ttm.end),
          capexUsdBn: c !== null ? roundTo(c / 1e9, 1) : null,
          ocfUsdBn: o !== null ? roundTo(o / 1e9, 1) : null,
          fcfUsdBn: f !== null ? roundTo(f / 1e9, 1) : null,
          capexToOcfPct: ratio !== null ? roundTo(ratio, 1) : null,
        };
      })
      .filter((x) => x.symbol.length > 0);

    bigtechCapex = {
      summary: nonEmptyStringOrNull(params.bigtechCashflow.summary) ?? '',
      members: Array.isArray(hs.members) ? hs.members.filter((x): x is string => typeof x === 'string') : [],
      endRange: Array.isArray(hs.endRange) ? hs.endRange.filter((x): x is string => typeof x === 'string') : [],
      capexUsdBn: capex !== null ? roundTo(capex / 1e9, 1) : null,
      ocfUsdBn: ocf !== null ? roundTo(ocf / 1e9, 1) : null,
      fcfUsdBn: fcf !== null ? roundTo(fcf / 1e9, 1) : null,
      capexToOcfPct: finiteOrNull(hs.capexToOcfPct) !== null ? roundTo(finiteOrNull(hs.capexToOcfPct)!, 1) : null,
      yearAgoCapexToOcfPct:
        finiteOrNull(yrAgo?.capexToOcfPct) !== null ? roundTo(finiteOrNull(yrAgo?.capexToOcfPct)!, 1) : null,
      capexYoyPct: capex !== null && yrCapex !== null && yrCapex > 0 ? roundTo(((capex - yrCapex) / yrCapex) * 100, 1) : null,
      issuers,
    };
  }

  // Bellwethers with exact technical positioning
  const bellwethers: AiBellwether[] = BELLWETHER_DEFS.map((def) => {
    const r = params.rowBySymbol.get(def.symbol);
    const raw = isRecord(params.rawScreenerData?.[def.symbol]) ? params.rawScreenerData![def.symbol]! : null;
    const price = r?.price ?? finiteOrNull(raw?.price);
    const ret1d = r?.ret1d ?? finiteOrNull(raw?.ret1d);
    const ret5d = r?.ret1w ?? finiteOrNull(raw?.ret5d);
    const ret20d = r?.ret1m ?? finiteOrNull(raw?.ret1m);
    const vs50 = r?.vs50 ?? finiteOrNull(raw?.pctSma50);
    const vs200 = r?.vs200 ?? finiteOrNull(raw?.pctSma200);
    const pctHigh = r?.pctFrom52wHigh ?? finiteOrNull(raw?.pctFrom52wHigh);

    let statusTone: AiBellwether['statusTone'] = 'muted';
    let statusLabel = '관찰';
    let supportNote: string | null = null;

    if (vs50 !== null && vs200 !== null) {
      if (vs50 > 0 && vs200 > 0) {
        statusTone = 'good';
        statusLabel = '50·200일선 위';
        supportNote = `50일선 +${vs50.toFixed(1)}% · 200일선 +${vs200.toFixed(1)}%`;
      } else if (vs200 >= 0 && vs50 <= 0) {
        statusTone = 'warn';
        statusLabel = '200일선 사수 중';
        supportNote = `50일선 저항(${vs50.toFixed(1)}%) · 200일선 지지(+${vs200.toFixed(1)}%)`;
      } else if (vs50 > 0 && vs200 < 0) {
        statusTone = 'warn';
        statusLabel = '단기 반등·200일 하회';
        supportNote = `200일선 회복 필요(${vs200.toFixed(1)}%)`;
      } else {
        statusTone = 'bad';
        statusLabel = '50·200일선 동시 하회';
        supportNote = `50일 ${vs50.toFixed(1)}% · 200일 ${vs200.toFixed(1)}%`;
      }
    }

    return {
      symbol: def.symbol,
      name: r?.name ?? def.name,
      role: def.role,
      price: price !== null ? roundTo(price, 2) : null,
      ret1d: ret1d !== null ? roundTo(ret1d, 2) : null,
      ret5d: ret5d !== null ? roundTo(ret5d, 2) : null,
      ret20d: ret20d !== null ? roundTo(ret20d, 2) : null,
      vs50: vs50 !== null ? roundTo(vs50, 1) : null,
      vs200: vs200 !== null ? roundTo(vs200, 1) : null,
      pctFrom52wHigh: pctHigh !== null ? roundTo(pctHigh, 1) : null,
      supportNote,
      statusTone,
      statusLabel,
    };
  });

  // Top-level verdict integrating price, Taiwan order proof, and funding burden
  const upLayers20d = layers.filter((l) => l.ret20d !== null && l.ret20d > 0).length;
  const downLayers20d = layers.filter((l) => l.ret20d !== null && l.ret20d < 0).length;
  const avgTwYoy =
    taiwanRevenue?.groups && taiwanRevenue.groups.length > 0
      ? (() => {
          const vals = taiwanRevenue.groups.map((g) => g.avgYoyPct).filter((v): v is number => v !== null);
          return vals.length > 0 ? roundTo(vals.reduce((s, v) => s + v, 0) / vals.length, 1) : null;
        })()
      : null;

  const ordersStrong = avgTwYoy !== null && avgTwYoy >= 15;
  const capexHeavy = bigtechCapex?.capexToOcfPct !== null && (bigtechCapex?.capexToOcfPct ?? 0) >= 85;
  const fundingTight =
    (params.us10yPct !== null && params.us10yPct !== undefined && params.us10yPct >= 4.85) ||
    (params.hyOasBp !== null && params.hyOasBp !== undefined && params.hyOasBp >= 380) ||
    capexHeavy;

  let verdictTitle = '실적·자금 신호 혼조';
  let verdictTone: AiSupplyChainDashboard['verdictTone'] = 'warn';
  if (ordersStrong && upLayers20d >= Math.ceil(layers.length * 0.6)) {
    verdictTitle = '실매출·주가 동반 강세';
    verdictTone = 'good';
  } else if (ordersStrong && downLayers20d > upLayers20d && fundingTight) {
    verdictTitle = '주문은 견조, 자금·금리 부담 동반 조정';
    verdictTone = 'warn';
  } else if (ordersStrong && downLayers20d > upLayers20d) {
    verdictTitle = '실물 주문 대비 가격 선조정';
    verdictTone = 'warn';
  } else if (!ordersStrong && downLayers20d > upLayers20d) {
    verdictTitle = '주문·주가 동반 둔화 경계';
    verdictTone = 'bad';
  }

  const verdictSummaryParts: string[] = [];
  verdictSummaryParts.push(`16개 공급망 층 중 최근 한 달 상승 ${upLayers20d}개 · 하락 ${downLayers20d}개`);
  if (avgTwYoy !== null) verdictSummaryParts.push(`대만 공급망 평균 YoY +${avgTwYoy}%`);
  if (bigtechCapex?.capexToOcfPct !== null && bigtechCapex?.capexToOcfPct !== undefined) {
    verdictSummaryParts.push(`빅테크 5사 CapEx/OCF ${bigtechCapex.capexToOcfPct.toFixed(1)}%`);
  }
  const fundingNote = capexHeavy
    ? `하이퍼스케일러 설비투자가 영업현금흐름의 ${bigtechCapex?.capexToOcfPct?.toFixed(1)}%까지 올라와 FCF 여력이 크게 얇아졌습니다. 금리·신용 스프레드 변화에 민감한 구조입니다.`
    : '빅테크 영업현금흐름 대비 설비투자 비율과 10년물·HY OAS 부담을 함께 점검합니다.';

  return {
    verdictTitle,
    verdictTone,
    verdictSummary: verdictSummaryParts.join(' · '),
    upLayers20d,
    downLayers20d,
    totalLayers: layers.length,
    fundingNote,
    ...(taiwanRevenue ? { taiwanRevenue } : {}),
    ...(bigtechCapex ? { bigtechCapex } : {}),
    bellwethers,
    layers,
  };
}
