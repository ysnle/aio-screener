import { finiteNumber as finite } from '../../domain/shared/number.js';
// A caller-held WeakMap returns the copy already made for a provider row object (a quotes-only read reuses rows).
function cachedRow(rowCache, row, build) {
  if (!rowCache || !row || typeof row !== 'object') return build();
  let held = rowCache.get(row);
  if (!held) rowCache.set(row, held = build());
  return held;
}
// The provider's field readiness (buildFieldReadiness) is frozen to depth, so a frozen map or list is shared as is;
// anything else (a JSON row from a script or fixture) is copied so the normalized row never aliases a mutable input.
const sharedOr = (value, copy) => (Object.isFrozen(value) ? value : copy(value));
const copyFields = (fields) => Object.fromEntries(Object.entries(fields).map(([key, value]) => [key, { ...value }]));
const copyObservations = (list) => list.map((observation) => ({ ...observation }));

export function normalizeScreener(raw = {}, { rowCache = null } = {}) {
  const rows = Array.isArray(raw.rows) ? raw.rows.map((row) => normalizeScreenerRow(row, rowCache)).filter((row) => row.symbol) : [];
  return screenerEnvelope(raw, rows);
}

/** One row as normalizeScreener returns it (before the empty-symbol filter); the orchestrator maps rows in chunks. */
export function normalizeScreenerRow(row, rowCache = null) {
  // The optional keys are assigned between plain literals, in the same key order as before. A conditional spread inside
  // this ~160-key literal sent every later key down V8's slow path: 1,155 rows took about 440 ms instead of about 10 ms.
  return cachedRow(rowCache, row, () => {
    const out = {
      symbol: String(row?.symbol || row?.sym || '').toUpperCase(),
      sym: String(row?.symbol || row?.sym || '').toUpperCase(),
      name: row?.name || row?.company || '',
      index: row?.index || null,
      shareClassOf: row?.shareClassOf || null
    };
    // Present only when the extended shard is loaded (core|extended, and RUSSELL2000/NASDAQ/index tags).
    if (row?.universeTier) out.universeTier = row.universeTier === 'extended' ? 'extended' : 'core';
    if (Array.isArray(row?.membership)) out.membership = row.membership.map(String);
    // The filer's SEC SIC code when the extended shard carries one (blank checks 6770 leave the ranking).
    if (row?.sic) out.sic = String(row.sic);
    Object.assign(out, {
      market: row?.market || row?.instrumentRef?.market || null,
      currency: row?.currency || row?.instrumentRef?.currency || null,
      signal: row?.signal || null,
      memo: row?.memo || null,
      score: finite(row?.score),
      rank: finite(row?.rank),
      sector: row?.sector || null
    });
    // A sector translated from the SEC SIC code is marked, with the code as its industry text.
    if (row?.sectorSource === 'sec-sic') out.sectorSource = 'sec-sic';
    if (row?.industry) out.industry = String(row.industry);
    return Object.assign(out, {
    source: row?.source || 'screener-artifact',
    sourceKind: row?.sourceKind || null,
    allowedUse: row?.allowedUse || null,
    allowedUseCeiling: row?.allowedUseCeiling || null,
    rightsId: row?.rightsId || null,
    price: finite(row?.price),
    priceObservedAt: row?.priceObservedAt || null,
    priceFetchedAt: row?.priceFetchedAt || null,
    priceSource: row?.priceSource || null,
    priceSourceKind: row?.priceSourceKind || null,
    priceAllowedUse: row?.priceAllowedUse || null,
    priceAllowedUseCeiling: row?.priceAllowedUseCeiling || null,
    priceQuality: row?.priceQuality && typeof row.priceQuality === 'object' ? { ...row.priceQuality } : null,
    priceRightsId: row?.priceRightsId || null,
    priceRevision: row?.priceRevision || null,
    pctFrom52wLow: finite(row?.pctFrom52wLow),
    pctFrom52wHigh: finite(row?.pctFrom52wHigh),
    adrPct: finite(row?.adrPct),
    avgVolume30d: finite(row?.avgVolume30d),
    dollarVolume30d: finite(row?.dollarVolume30d),
    lastVolume: finite(row?.lastVolume),
    dollarVolume: finite(row?.dollarVolume),
    ema8: finite(row?.ema8),
    ema21: finite(row?.ema21),
    ema60: finite(row?.ema60),
    emaBasis: row?.emaBasis || null,
    mcap: finite(row?.mcap),
    nativeMarketCap: row?.nativeMarketCap ? { ...row.nativeMarketCap } : null,
    // artifact-derived reference size (SEC shares × artifact close) — size-bucket filter/display only.
    referenceMarketCap: row?.referenceMarketCap && Number.isFinite(row.referenceMarketCap.billions) ? { ...row.referenceMarketCap } : null,
    _mcapObservedAt: row?._mcapObservedAt || null,
    _mcapFetchedAt: row?._mcapFetchedAt || null,
    _mcapSource: row?._mcapSource || null,
    _mcapSourceKind: row?._mcapSourceKind || null,
    _mcapAllowedUse: row?._mcapAllowedUse || null,
    _mcapQuality: row?._mcapQuality && typeof row._mcapQuality === 'object' ? { ...row._mcapQuality } : null,
    _mcapRevision: row?._mcapRevision || null,
    rsi: finite(row?.rsi),
    // The S&P 500 map's 1일/1주 tabs read these; the normalizer dropped them, so the tabs never enabled.
    ret1d: finite(row?.ret1d),
    ret5d: finite(row?.ret5d),
    ret10d: finite(row?.ret10d), // 2주 on the theme ranking
    ret1m: finite(row?.ret1m),
    ret3m: finite(row?.ret3m),
    ret6m: finite(row?.ret6m),
    ret12m: finite(row?.ret12m),
    // The last 20 sessions' daily returns, dated by factorSessionDate (null before the producer publishes them).
    rets: Array.isArray(row?.rets) && row.rets.length ? row.rets.map(finite).filter((v) => v != null) : null,
    vol: finite(row?.vol),
    rvol20: finite(row?.rvol20 ?? row?.rvol),
    benchmarkRet: finite(row?.benchmarkRet),
    benchmarkRelativeStrength: finite(row?.benchmarkRelativeStrength),
    pctSma50: finite(row?.pctSma50),
    pctSma200: finite(row?.pctSma200),
    pctSma5: finite(row?.pctSma5), pctSma10: finite(row?.pctSma10), pctSma20: finite(row?.pctSma20), // 2026-10-14 custom conditions
    pctFromCloseHigh52w: finite(row?.pctFromCloseHigh52w),
    kalmanVel: finite(row?.kalmanVel),
    kalmanPt: finite(row?.kalmanPt),
    kalmanInnovZ: finite(row?.kalmanInnovZ),
    kalmanVelConf: finite(row?.kalmanVelConf),
    kalmanScale: row?.kalmanScale || null,
    vcpScore: finite(row?.vcpScore),
    vcpStage: row?.vcpStage || null,
    vcpPivot: finite(row?.vcpPivot),
    vcpContractions: finite(row?.vcpContractions), vcpShrinking: typeof row?.vcpShrinking === 'boolean' ? row.vcpShrinking : null, // 2026-10-14 custom conditions
    // Trend-template and setup-board inputs (technical/trend-template.js, setup-board.js).
    pctSma150: finite(row?.pctSma150), sma200Rise21Pct: finite(row?.sma200Rise21Pct), rsBenchmarkRet6m: finite(row?.rsBenchmarkRet6m),
    vcpDepths: Array.isArray(row?.vcpDepths) ? row.vcpDepths.map(finite).filter((depth) => depth != null) : null, vcpVolumeRatio: finite(row?.vcpVolumeRatio),
    // follow-through evidence (technical/follow-through.js)
    pocketPivotAgo: finite(row?.pocketPivotAgo), pocketPivots10: finite(row?.pocketPivots10), heavyDownDays25: finite(row?.heavyDownDays25),
    baseCount: finite(row?.baseCount), baseForming: typeof row?.baseForming === 'boolean' ? row?.baseForming : null, baseDepthPct: finite(row?.baseDepthPct),
    baseCountLowerBound: row?.baseCountLowerBound ?? null, breakoutAgo: finite(row?.breakoutAgo),
    climaxSigns: Array.isArray(row?.climaxSigns) ? row?.climaxSigns.filter((sign) => typeof sign === 'string') : null,
    downDayHoldPct: finite(row?.downDayHoldPct), downDayExcessPp: finite(row?.downDayExcessPp), downDayCount: finite(row?.downDayCount),
    pe: finite(row?.pe),
    pb: finite(row?.pb),
    evEbitda: finite(row?.evEbitda),
    roe: finite(row?.roe),
    margin: finite(row?.margin),
    revGrowth: finite(row?.revGrowth),
    _marginBasis: row?._marginBasis || null, _marginThrough: row?._marginThrough || null, // 'ttm' | 'fy' (absent = FY)
    _marginPriorFyMedian: finite(row?._marginPriorFyMedian), _marginPriorFyYears: finite(row?._marginPriorFyYears), // peak-earnings.js
    _revGrowthBasis: row?._revGrowthBasis || null, _revGrowthThrough: row?._revGrowthThrough || null,
    dividendTtm: finite(row?.dividendTtm), dividendYieldPct: finite(row?.dividendYieldPct), dividendLastExDate: row?.dividendLastExDate || null,
    dividendCount12m: finite(row?.dividendCount12m), dividendBasis: row?.dividendBasis || null,
    newsMemo: row?.newsMemo || null,
    newsMemoVerified: row?.newsMemoVerified === true,
    newsMemoSources: Array.isArray(row?.newsMemoSources) ? [...row.newsMemoSources] : [],
    newsStatus: row?.newsStatus || null,
    newsTs: row?.newsTs || null,
    newsObservedAt: row?.newsObservedAt || row?.newsTs || null,
    newsFetchedAt: row?.newsFetchedAt || null,
    newsSource: row?.newsSource || null,
    _fundamentalSource: row?._fundamentalSource || null,
    _fundamentalModel: row?._fundamentalModel || null,
    _fundamentalPeriod: row?._fundamentalPeriod || null,
    _fundamentalPeriodEnd: row?._fundamentalPeriodEnd || null,
    _fundamentalObservedAt: row?._fundamentalObservedAt || null,
    _fundamentalSourceKind: row?._fundamentalSourceKind || null,
    _fundamentalAllowedUse: row?._fundamentalAllowedUse || null,
    _fundamentalQuality: row?._fundamentalQuality && typeof row._fundamentalQuality === 'object' ? { ...row._fundamentalQuality } : null,
    _fundamentalFiledAt: row?._fundamentalFiledAt || null,
    _fundamentalFetchedAt: row?._fundamentalFetchedAt || null,
    _fundamentalAccession: row?._fundamentalAccession || null,
    // v58.63 (architecture audit SCR03/C06): the provider's canonical valuation close; consensus-read, index-earnings
    // and the stock page read it first, so dropping it here turned a Forward PER of 20 into "없음" after normalisation.
    _valuationPrice: finite(row?._valuationPrice),
    _valuationPePrice: finite(row?._valuationPePrice),
    _valuationPePriceBasis: row?._valuationPePriceBasis || null,
    _valuationPeEarningsBasis: row?._valuationPeEarningsBasis || null,
    _valuationPeEarningsThrough: row?._valuationPeEarningsThrough || null,
    _valuationPeEarningsConcept: row?._valuationPeEarningsConcept || null,
    _valuationPeOneOff: row?._valuationPeOneOff === true, _valuationPeLoss: row?._valuationPeLoss === true, _valuationPbDeficit: row?._valuationPbDeficit === true,
    _valuationPeEarningsLaterQuarter: row?._valuationPeEarningsLaterQuarter || null,
    _valuationPbPrice: finite(row?._valuationPbPrice),
    _valuationPbPriceBasis: row?._valuationPbPriceBasis || null,
    // The balance sheet the P/B equity was read from (its period end) and 'common' when preferred equity was taken out.
    _valuationPbEquityThrough: row?._valuationPbEquityThrough || null,
    _valuationPbEquityBasis: row?._valuationPbEquityBasis || null,
    _valuationSharesOutstanding: finite(row?._valuationSharesOutstanding),
    _valuationSharesObservedAt: row?._valuationSharesObservedAt || null,
    identityObservedAt: row?.identityObservedAt || null,
    identityFetchedAt: row?.identityFetchedAt || null,
    identitySource: row?.identitySource || null,
    observedAt: row?.observedAt || null,
    fetchedAt: row?.fetchedAt || null,
    factorObservedAt: row?.factorObservedAt || null,
    // The whitelist must pass the producer's time contract through —
    // a silent drop here re-derives every session/basis label from the bar start.
    factorBarStart: row?.factorBarStart || null,
    factorSessionDate: row?.factorSessionDate || null,
    // R3-05: a row the producer carried from the last publish (this run did not read it) says so.
    retainedFrom: row?.retainedFrom || null,
    factorSessionTimezone: row?.factorSessionTimezone || null,
    factorTimeBasis: row?.factorTimeBasis || null,
    factorBarCompleteness: row?.factorBarCompleteness || null,
    factorComputedAt: row?.factorComputedAt || null,
    factorSourceKind: row?.factorSourceKind || null,
    factorAllowedUse: row?.factorAllowedUse || null,
    factorQuality: row?.factorQuality && typeof row.factorQuality === 'object' ? { ...row.factorQuality } : null,
    // P1255 (07:M04 계열 잔여 D2): producer가 발행한 가격 기준(조정 범위) 선언을 화이트리스트가
    // 조용히 버리면 소비자는 조정 수익률과 raw 가격수익률을 구분할 수 없다 — 시간 계약 필드
    //  과 같은 규칙으로 가격 기준 계약도 통과시킨다.
    priceBasis: row?.priceBasis || null,
    adjustedCloseStatus: row?.adjustedCloseStatus || null,
    adjustedCloseCoveragePct: finite(row?.adjustedCloseCoveragePct),
    backtestEligible: row?.backtestEligible == null ? null : !!row.backtestEligible,
    instrumentRef: row?.instrumentRef && typeof row.instrumentRef === 'object' ? { ...row.instrumentRef } : null,
    // 명시적 화이트리스트가 선언된 필드를 조용히 버리면 provider가 발행한 식별
    // 검증 상태가 소비자에게 도달하지 않는다. 행 정규화는 같은 계약을 통과시킨다.
    identityValidation: row?.identityValidation && typeof row.identityValidation === 'object'
      ? { ...row.identityValidation, missing: Array.isArray(row.identityValidation.missing) ? [...row.identityValidation.missing] : [] }
      : null,
    fieldReadiness: row?.fieldReadiness && typeof row.fieldReadiness === 'object' ? {
      instrumentRef: row.fieldReadiness.instrumentRef ? { ...row.fieldReadiness.instrumentRef } : null,
      fields: row.fieldReadiness.fields && typeof row.fieldReadiness.fields === 'object' ? sharedOr(row.fieldReadiness.fields, copyFields) : {},
      coverage: row.fieldReadiness.coverage && typeof row.fieldReadiness.coverage === 'object' ? { ...row.fieldReadiness.coverage, counts: { ...(row.fieldReadiness.coverage.counts || {}) } } : null
    } : null,
    fieldObservations: Array.isArray(row?.fieldObservations) ? sharedOr(row.fieldObservations, copyObservations) : [],
    setupProfile: row?.setupProfile && typeof row.setupProfile === 'object' ? { ...row.setupProfile } : null,
    factorScores: row?.factorScores && typeof row.factorScores === 'object' ? { ...row.factorScores } : {},
    quantSignal: row?.quantSignal || null,
    _compositeZ: finite(row?._compositeZ)
    });
  });
}

/** The frozen read normalizeScreener returns around its rows. */
export function screenerEnvelope(raw = {}, rows = []) {
  return Object.freeze({
    rows,
    filters: raw.filters && typeof raw.filters === 'object' ? { ...raw.filters } : {},
    metadata: raw.metadata && typeof raw.metadata === 'object' ? { ...raw.metadata } : {},
    revision: raw.revision || null,
    snapshotId: raw.snapshotId || raw.metadata?.snapshotId || null,
    status: raw.status || (rows.length ? 'current' : 'unavailable'),
    updatedAt: raw.updatedAt || null
  });
}
