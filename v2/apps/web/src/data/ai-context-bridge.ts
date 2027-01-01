import { consistentBreadth, supportsBreadthReading } from '@/lib/breadth-evidence';
import { calendarDay, releaseDayKst } from '@/lib/brief-calendar';
import { kstWallClock } from '@aio/domain';
import {
  ok,
  asIsoDay,
  type AiRequestContext,
  type DailyBrief,
  type NewsArchiveSnapshot,
  type ObservationFact,
  type ScreenerStockRow,
  type StockDossier,
  type ThemesSnapshot,
  type TradeRecord,
} from '@aio/contracts';
import { latestCompletedSession, realizeFifoTrades } from '@aio/domain';
import { sectorLabelKo } from '../lib/format';
import { buildStockContextFacts } from './shared-ai';

export interface ActiveAiContextPacket {
  readonly facts: readonly ObservationFact[];
  readonly contextSummary: string;
  readonly allowedDates: readonly string[];
  readonly allowedSymbols: readonly string[];
  readonly connectedSources: readonly string[];
}

export interface BuildRichAiContextParams {
  readonly prompt: string;
  readonly screen?: string;
  readonly comparisons?: readonly ScreenerStockRow[];
  readonly workspace: AiRequestContext['workspace'];
  readonly nowMs?: number;
  readonly brief: DailyBrief;
  readonly newsArchive?: NewsArchiveSnapshot | null;
  readonly themes?: ThemesSnapshot | null;
  readonly stocks: readonly ScreenerStockRow[];
  readonly activeStock: ScreenerStockRow | null;
  readonly activeDossier?: StockDossier | null;
  readonly extraFacts?: readonly ObservationFact[];
  readonly extraContext?: string;
  readonly includePortfolioStructure?: boolean;
  readonly trades?: readonly TradeRecord[];
}

function buildDossierFacts(dossier: StockDossier | null | undefined): ObservationFact[] {
  if (!dossier) return [];
  const facts: ObservationFact[] = [];
  const sym = dossier.symbol.toUpperCase();
  const add = (
    id: string,
    label: string,
    val: number | null | undefined,
    unit: 'usd' | 'krw' | 'pct' | 'multiple' | 'score',
    asOf = dossier.asOf,
  ) => {
    if (val === null || val === undefined || !Number.isFinite(val)) return;
    facts.push({
      id: `dossier:${sym}:${id}`,
      label: `${dossier.name || sym} ${label}`,
      symbol: sym,
      observation: ok(Number(val.toFixed(2)), { asOf, unit, source: 'stock-dossier' }),
    });
  };
  const dcf = dossier.reverseDcfInputs;
  if (dcf.periodEnd) add('fcf', '잉여현금흐름(FCF)', dcf.fcf, dossier.market === 'KR' ? 'krw' : 'usd', dcf.periodEnd);
  add('mcap', '시가총액', dcf.marketValue, dossier.market === 'KR' ? 'krw' : 'usd');
  if (dcf.periodEnd) add('revCagr', '매출 CAGR', dcf.revenueCagr, 'pct', dcf.periodEnd);
  if (dossier.dupont.state === 'ready' && dossier.dupont.roe !== null) {
    add('roe', 'DuPont ROE', dossier.dupont.roe * 100, 'pct', dossier.dupont.periodEnd ?? dossier.asOf);
  }
  if (dossier.consensus?.impliedGrowthPct !== null && dossier.consensus?.impliedGrowthPct !== undefined) {
    const date = asIsoDay(dossier.consensus.asOf);
    if (date) add('epsGrowth', '컨센서스 EPS 성장률', dossier.consensus.impliedGrowthPct, 'pct', date);
  }
  const { trailing, monthlySales } = dossier.financials;
  if (trailing) {
    add('ttmGrowth', '최근 4분기 매출 증가율', trailing.revenueYoy, 'pct', trailing.through);
    add('ttmMargin', '최근 4분기 순이익률', trailing.margin, 'pct', trailing.through);
  }
  if (monthlySales) {
    add('monthlyYoY', monthlySales.month + ' 월매출 전년 대비', monthlySales.yoyPct, 'pct', monthlySales.tableDate);
    add('monthlyMoM', monthlySales.month + ' 월매출 전월 대비', monthlySales.momPct, 'pct', monthlySales.tableDate);
  }
  const kr = dossier.krIssuer?.statement;
  if (kr) add('dartRevenue', 'DART 매출', kr.revenue, 'krw', kr.periodEnd);
  const latestAnnual = dossier.financials.annual.at(-1);
  if (latestAnnual) {
    const label = latestAnnual.fiscalLabel;
    add('rev', `연간 매출(${label})`, latestAnnual.revenue, dossier.market === 'KR' ? 'krw' : 'usd', latestAnnual.periodEnd);
    if (latestAnnual.revenue && latestAnnual.revenue > 0 && latestAnnual.operatingIncome !== null) {
      add('opm', `영업이익률(${label})`, (latestAnnual.operatingIncome / latestAnnual.revenue) * 100, 'pct', latestAnnual.periodEnd);
    }
    if (latestAnnual.revenue && latestAnnual.revenue > 0 && latestAnnual.netIncome !== null) {
      add('netm', `순이익률(${label})`, (latestAnnual.netIncome / latestAnnual.revenue) * 100, 'pct', latestAnnual.periodEnd);
    }
  }
  return facts;
}

function buildTemperatureFacts(brief: DailyBrief): ObservationFact[] {
  const mt = brief.marketTemperature;
  if (!mt) return [];
  const facts: ObservationFact[] = [];
  for (const m of mt.markets.slice(0, 5)) {
    facts.push({
      id: `temp:${m.id}`,
      label: `${m.label} 시장 온도`,
      observation: ok(m.tempScore, { asOf: m.asOf, unit: 'score', source: 'market-temperature' }),
    });
  }
  return facts;
}

function buildPortfolioStructureSummary(
  trades: readonly TradeRecord[],
  stocks: readonly ScreenerStockRow[],
  now: number,
): string | null {
  if (trades.length === 0) return null;
  const fifo = realizeFifoTrades(trades);
  if (fifo.sells.some(s => s.status !== 'full') || trades.some(t => t.date > kstWallClock(now).date)) {
    return '거래일 또는 매도 원가 확인 필요 · 비중 산출 보류';
  }
  if (fifo.open.length === 0) return null;
  const rowMap = new Map<string, ScreenerStockRow>();
  for (const r of stocks) rowMap.set(r.symbol.toUpperCase(), r);

  // Privacy-safe: compute ONLY relative weights (%) and health counts, NEVER emit currency amounts or cost basis!
  const qtyBySym = new Map<string, number>();
  for (const lot of fifo.open) {
    const sym = lot.symbol.toUpperCase();
    qtyBySym.set(sym, (qtyBySym.get(sym) ?? 0) + lot.qty);
  }
  const vals: Array<{ sym: string; val: number; row?: ScreenerStockRow }> = [];
  let total = 0;
  for (const [sym, qty] of qtyBySym.entries()) {
    const row = rowMap.get(sym);
    if (!row || row.price === null || row.price <= 0) continue;
    const session = latestCompletedSession(row.market, now);
    if (!session?.eodConfirmed || session.date !== row.asOf) continue;
    const v = qty * row.price;
    vals.push({ sym, val: v, row });
    total += v;
  }
  if (vals.length !== qtyBySym.size || new Set(vals.map(v => v.row?.market)).size > 1 || total <= 0) {
    return '총 ' + qtyBySym.size + '종목 · 시세 누락 ' + (qtyBySym.size - vals.length) + '건. 시세 또는 공통 통화 기준이 없어 비중 산출 보류';
  }
  vals.sort((a, b) => b.val - a.val);

  const topHoldings = vals
    .slice(0, 6)
    .map((x) => `${x.sym} ${((x.val / total) * 100).toFixed(1)}%`)
    .join(', ');

  const secMap = new Map<string, number>();
  let above50 = 0;
  let total50 = 0;
  for (const x of vals) {
    const w = (x.val / total) * 100;
    const sec = x.row?.sector ? sectorLabelKo(x.row.sector) : '기타';
    secMap.set(sec, (secMap.get(sec) ?? 0) + w);
    if (x.row?.vs50 !== null && x.row?.vs50 !== undefined) {
      total50 += 1;
      if (x.row.vs50 > 0) above50 += 1;
    }
  }
  const topSectors = Array.from(secMap.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([sec, w]) => `${sec} ${w.toFixed(1)}%`)
    .join(', ');

  return `사용자 포트폴리오 구조(금액 제외·비중만 동의 제공): 총 ${vals.length}종목 | 상위 비중: ${topHoldings} | 섹터 비중: ${topSectors} | 50일선 상회 비율: ${above50}/${total50}`;
}

export function buildRichWorkspaceContext(params: BuildRichAiContextParams): ActiveAiContextPacket {
  const {
    prompt,
    workspace,
    brief,
    newsArchive,
    themes,
    stocks,
    activeStock,
    activeDossier,
    extraFacts: injectedFacts = [],
    extraContext,
    includePortfolioStructure = false,
    trades = [],
  } = params;

  const connectedSources: string[] = ['브리핑 원장'];
  const summaryParts: string[] = [];
  const focus: string[] = [];
  const extraFacts: ObservationFact[] = [];
  const allowedDates = new Set<string>([brief.session]);
  const allowedSymbols = new Set<string>();

  for (const card of brief.indexCards) {
    allowedDates.add(card.asOf);
    allowedSymbols.add(card.symbol.replace(/^\^/, ''));
  }

  const sectionKeys: ReadonlyArray<[RegExp, string]> = [
    [/시장 폭|breadth/, 'breadth'], [/환율|채권|fxbond/, 'fxbond'], [/매크로|macro/, 'macro'],
    [/심리|sentiment/, 'sentiment'], [/한국 테마|korea/, 'korea'], [/테마|공급망|themes/, 'themes'], [/뉴스/, 'news'],
    [/주요 지수|charts/, 'charts'], [/시장 상태|signal/, 'signal'],
  ];
  const section = sectionKeys.find(([pattern]) => pattern.test(params.screen ?? ''))?.[1];
  const reading = section ? brief.screenReadings?.[section] : undefined;
  if (reading?.status === 'verified' && (section !== 'breadth' || supportsBreadthReading(reading)) && (!reading.validUntil || reading.validUntil > (params.nowMs ?? Date.now()))) {
    focus.push('[검증된 화면 해설] ' + reading.text.slice(0, 520));
  }

  // 1. Core Market Regime & Rally & Scenarios
  summaryParts.push(
    `[시장 상태 · ${brief.session}] ${brief.marketRegime.verdict} (양호 ${brief.marketRegime.counts.favorable} · 중립 ${brief.marketRegime.counts.neutral} · 부담 ${brief.marketRegime.counts.burden})`,
  );
  if (brief.rallyTracking) {
    summaryParts.push(`반등 추적: ${brief.rallyTracking.phaseLabel} — ${brief.rallyTracking.summary}`);
  }
  if (brief.scenarios?.headline) {
    summaryParts.push(`시나리오: ${brief.scenarios.headline}`);
  }

  // 2. Market Temperature (5 global indices + transparent components)
  if (brief.marketTemperature && brief.marketTemperature.markets.length > 0) {
    connectedSources.push('시장온도 ' + Math.min(5, brief.marketTemperature.markets.length) + '지수');
    extraFacts.push(...buildTemperatureFacts(brief));
    const tempLine = brief.marketTemperature.markets
      .slice(0, 5)
      .map((m) => `${m.label} ${m.tempScore.toFixed(0)}°(${m.stateLabel})`)
      .join(' · ');
    summaryParts.push(`[글로벌 시장 온도] ${tempLine}`);
  }

  // 3. Breadth summary (if available)
  if (brief.marketBreadth && brief.marketBreadth.indices.length > 0) {
    connectedSources.push('시장 폭');
    const axisValue = brief.marketRegime.axes.find(a => a.axis === 'breadth')?.value;
    const bLine = brief.marketBreadth.indices
      .filter(idx => consistentBreadth(idx, axisValue))
      .map((idx) => `${idx.name} 50일↑ ${idx.sma50Pct !== null ? `${idx.sma50Pct.toFixed(1)}%` : '—'}`)
      .join(' · ');
    summaryParts.push(`[시장 폭] ${bLine}`);
  }

  // 4. Calendar Ahead
  const topEvents = (brief.calendarAhead ?? [])
    .filter((e) => releaseDayKst(e) >= calendarDay(brief, kstWallClock(params.nowMs ?? Date.now()).date))
    .filter((e) => e.importance === 'high' || e.kind === 'macro' || e.kind === 'holiday' || e.kind === 'central_bank')
    .slice(0, 6);
  if (topEvents.length > 0) {
    for (const e of topEvents) allowedDates.add(releaseDayKst(e));
    summaryParts.push(
      '[핵심 일정] ' +
        topEvents.map((e) => `${releaseDayKst(e)} ${e.title}${e.timeKst ? `(${e.timeKst.replace(/^익일 /, '')} KST)` : ''}`).join(' / '),
    );
  }

  // 5. 7-Day Cumulative News Archive + Trend Keywords + AIO PICKs
  if (newsArchive && newsArchive.items.length > 0) {
    connectedSources.push(`7일 뉴스 ${newsArchive.totalCount}건`);
    for (const d of newsArchive.days) allowedDates.add(d.date);
    const trends = newsArchive.trendKeywords
      .slice(0, 5)
      .map((t) => `${t.rank}.${t.keyword}(${t.count}건)`)
      .join(', ');
    if (trends) summaryParts.push(`[최근 7일 화두] ${trends}`);

    // Match query/stock-relevant recent stories first, then fill with AIO PICKs
    const qTokens = prompt
      .toLowerCase()
      .split(/\s+/)
      .filter((t) => t.length >= 2);
    const symUpper = activeStock?.symbol.toUpperCase() ?? null;
    const matchedNews = newsArchive.items
      .filter((it) => {
        if (symUpper) return it.symbols.includes(symUpper);
        if (qTokens.length === 0) return false;
        const hay = `${it.headline} ${(it.summaryLines ?? []).join(' ')}`.toLowerCase();
        return qTokens.some((tok) => hay.includes(tok));
      })
      .slice(0, 4);
    const chosenNews = matchedNews.length > 0 || activeStock ? matchedNews : newsArchive.picks.slice(0, 4);
    if (activeStock && !matchedNews.length) focus.push('해당 종목에 일치하는 뉴스 근거 없음. 시장 뉴스를 기업 뉴스로 해석하지 말 것.');
    if (chosenNews.length > 0) {
      (activeStock || params.screen?.includes('뉴스') ? focus : summaryParts).push(
        '[관련 최근 7일 소식]\n' +
          chosenNews
            .map(
              (n) =>
                `- (${n.localDateKst}) ${n.headline}${n.summaryLines?.[0] ? ` — ${n.summaryLines[0].slice(0, 90)}` : ''}`,
            )
            .join('\n'),
      );
    }
  }

  // 6. Themes & AI Supply Chain Snapshot (when loaded)
  if (themes && (workspace === 'market' || /테마|섹터|공급망|ai|반도체|주도|대만|capex/i.test(prompt))) {
    connectedSources.push('테마·AI공급망');
    const korea = section === 'korea';
    const long = params.screen?.includes('20거래일');
    const key = long ? 'ret20dMedian' : 'ret5dMedian';
    const leaders = [...(korea ? themes.krThemes : themes.usThemes)]
      .filter(t => t[key] != null)
      .sort((a, b) => b[key]! - a[key]!)
      .slice(0, 4)
      .map(t => t.name + '(' + (long ? '20D ' : '5D ') + (t[key]! > 0 ? '+' : '') + t[key]!.toFixed(1) + '%)')
      .join(', ');
    if (leaders) focus.push('[주도 ' + (korea ? '한국' : '미국') + ' 테마] ' + leaders);
    const capex = themes.aiSupplyChainDashboard?.bigtechCapex;
    if (capex?.summary) summaryParts.push(`[빅테크 AI CapEx] ${capex.summary}`);
  }

  // 7. Active / Mentioned Stock + Full StockDossier (Reverse DCF, SEC Briefs, Value Chain!)
  if (activeStock) {
    connectedSources.push(`${activeStock.symbol} 지표`);
    allowedSymbols.add(activeStock.symbol.toUpperCase());
    allowedDates.add(activeStock.asOf);
    extraFacts.unshift(...buildStockContextFacts(activeStock));
    focus.push(
      `[대상 종목] ${activeStock.symbol} (${activeStock.name}, ${activeStock.market}, 기준일 ${activeStock.asOf}, 50일선 ${activeStock.vs50?.toFixed(1) ?? '—'}%, RSI ${activeStock.rsi !== null ? Math.round(activeStock.rsi) : '—'})`,
    );
  }
  if (activeDossier && (!activeStock || activeDossier.symbol.toUpperCase() === activeStock.symbol.toUpperCase())) {
    connectedSources.push(`${activeDossier.symbol} 상세보고서`);
    allowedSymbols.add(activeDossier.symbol.toUpperCase());
    extraFacts.unshift(...buildDossierFacts(activeDossier));
    const dossierNotes: string[] = [];
    const research = activeDossier.research;
    const reported = activeDossier.financials.reported;
    if (reported) {
      allowedDates.add(reported.periodEnd);
      dossierNotes.push([activeDossier.financials.reportingBasis, reported.currency, reported.periodEnd,
        reported.stale ? '과거 자료. 최신 실적으로 해석 금지' : '원통화 기준'].join(' '));
    }
    const monthly = activeDossier.financials.monthlySales;
    if (monthly) dossierNotes.push(monthly.month + ' 월매출 증감률은 대만달러 기준. 분기 실적과 별개.');
    if (research) {
      allowedDates.add(research.asOf);
      dossierNotes.push('조사일 ' + research.asOf + ' 당시 해석과 가정. 현재 사실로 단정 금지.');
      const money = research.sections?.find(s => s.key === 'moneyFlow');
      if (money) dossierNotes.push('수익 구조 ' + money.text.slice(0, 240));
      for (const link of (research.links ?? []).slice(0, 4)) {
        allowedSymbols.add(link.symbol);
        allowedDates.add(link.asOf);
        dossierNotes.push([link.by, link.kind, link.symbol, link.asOf, link.context.slice(0, 90)].join(' '));
      }
      if (research.question) dossierNotes.push('쟁점 ' + research.question.slice(0, 110));
    }
    if (activeDossier.profile.summary) {
      dossierNotes.push(`사업 요약: ${activeDossier.profile.summary.slice(0, 200)}`);
    }
    if (activeDossier.valueChain.layer || activeDossier.valueChain.peers.length > 0) {
      const vc = [
        activeDossier.valueChain.layer ? `위치=${activeDossier.valueChain.layer}` : null,
        activeDossier.valueChain.peers.length > 0 ? `경쟁·비교=${activeDossier.valueChain.peers.slice(0, 4).join(',')}` : null,
      ]
        .filter(Boolean)
        .join(' · ');
      if (vc) dossierNotes.push(`밸류체인: ${vc}`);
    }
    if (activeDossier.thesisAngles.bull.length > 0 || activeDossier.thesisAngles.bear.length > 0) {
      const bull = activeDossier.thesisAngles.bull[0];
      const bear = activeDossier.thesisAngles.bear[0];
      if (bull) dossierNotes.push(`긍정 가정: ${bull.slice(0, 90)}`);
      if (bear) dossierNotes.push(`반증 조건: ${bear.slice(0, 90)}`);
    }
    if (activeDossier.consensus && (activeDossier.consensus.up4w !== null || activeDossier.consensus.down4w !== null)) {
      dossierNotes.push(
        `4주 EPS 추정치 상향 ${activeDossier.consensus.up4w ?? '미확인'}건 / 하향 ${activeDossier.consensus.down4w ?? '미확인'}건`,
      );
    }
    if (activeDossier.filings.length > 0) {
      const latestFiling = activeDossier.filings[0]!;
      allowedDates.add(latestFiling.filedAt);
      dossierNotes.push(
        `연결된 공시(${latestFiling.filedAt} ${latestFiling.form}): ${latestFiling.summary?.slice(0, 120) || latestFiling.accession}`,
      );
    }
    if (dossierNotes.length > 0) focus.unshift(`[상세 보고서] ${dossierNotes.join(' | ')}`);
  }

  // 8. Opt-in Privacy-Safe Portfolio Structure (weights & sector ratio ONLY, never dollar/won amounts!)
  if (includePortfolioStructure) {
    const pfLine = buildPortfolioStructureSummary(trades, stocks, params.nowMs ?? Date.now());
    if (pfLine) {
      connectedSources.push('포트폴리오 구조(비중만)');
      focus.unshift(`[포트폴리오 구조] ${pfLine}`);
      for (const t of trades) if (pfLine.includes(t.symbol.toUpperCase() + ' ')) allowedSymbols.add(t.symbol.toUpperCase());
    }
  }

  for (const row of (params.comparisons ?? []).slice(0, 4)) {
    if (row.symbol === activeStock?.symbol) continue;
    allowedSymbols.add(row.symbol);
    allowedDates.add(row.asOf);
    const metrics = buildStockContextFacts(row).filter(f => /:(price|ret1m|vs50|pe|fpe|opMargin|rank)$/.test(f.id));
    extraFacts.unshift(...metrics);
    focus.push('[비교] ' + row.symbol + ' · ' + row.asOf);
  }

  // 9. Active Chart Workbench deterministic facts & summary (when launched from chart tools)
  if (extraContext && extraContext.trim()) {
    connectedSources.push('차트 도구 수치');
    focus.unshift(extraContext.trim().slice(0, 1400));
  }
  if (injectedFacts.length > 0) {
    extraFacts.unshift(...injectedFacts);
    for (const f of injectedFacts) {
      if (f.symbol) allowedSymbols.add(f.symbol.toUpperCase());
      if (f.observation.kind === 'ok' && f.observation.asOf) allowedDates.add(f.observation.asOf);
    }
  }

  // Merge & dedupe facts cleanly (capped at 48 inside askSharedAi)
  const factMap = new Map<string, ObservationFact>();
  for (const f of [...extraFacts, ...brief.facts]) {
    if (!factMap.has(f.id)) factMap.set(f.id, f);
  }

  return {
    facts: Array.from(factMap.values()).slice(0, 48),
    contextSummary: [params.screen && '[현재 화면] ' + params.screen, ...focus, ...summaryParts].filter(Boolean).join('\n').slice(0, 3_600),
    allowedDates: Array.from(allowedDates),
    allowedSymbols: Array.from(allowedSymbols),
    connectedSources,
  };
}

export function buildSmartFollowUpChips(params: {
  readonly workspace: AiRequestContext['workspace'];
  readonly activeSymbol: string | null;
  readonly lastReplyText: string;
}): readonly string[] {
  const { workspace, activeSymbol, lastReplyText } = params;
  if (activeSymbol) {
    return [
      `${activeSymbol}의 핵심 반증 조건 3가지와 리스크만 추려줘`,
      `최근 7일 ${activeSymbol} 관련 뉴스·공시 흐름 요약해 줘`,
      `현재 시장 국면에서 ${activeSymbol} 추세 위치를 어떻게 해석할까?`,
    ];
  }
  if (/금리|pce|cpi|물가|연준|fomc/i.test(lastReplyText)) {
    return [
      '다음 물가·FOMC 발표 시나리오별 확인 지표를 표로 정리해 줘',
      '현재 글로벌 시장 온도(5대 지수)와 국채금리 흐름을 연결해 줘',
      '이 거시 환경에서 강한 테마와 부담 받는 섹터는?',
    ];
  }
  if (workspace === 'screener') {
    return [
      '현재 시장 상태에서 피해야 할 주의 표시(플래그) 3가지는?',
      '50일선 위 고수익 종목과 저평가 종목 중 지금 어느 쪽 근거가 더 유리해?',
      '최근 7일 화두와 연결되는 주도 섹터를 정리해 줘',
    ];
  }
  return [
    '지금 판단이 바뀌는 핵심 전환 조건(반증 조건)만 3줄로 정리해 줘',
    '최근 7일 핵심 화두(AIO PICK)가 시장 방향에 주는 시사점은?',
    '글로벌 5대 지수 시장 온도와 과거 기저율 관점에서 현재 위치를 짚어줘',
  ];
}
