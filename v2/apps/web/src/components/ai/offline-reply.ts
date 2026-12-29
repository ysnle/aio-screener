import { calendarDay, releaseDayKst } from '@/lib/brief-calendar';
import { kstWallClock } from '@aio/domain';
import { currentBrief, regimeMeasure } from '@aio/domain';
import type {
  AiRequestContext,
  DailyBrief,
  NewsArchiveSnapshot,
  ScreenerStockRow,
  StockDossier,
  ThemesSnapshot,
} from '@aio/contracts';
import { formatMarketCloses, fxRangeLabel, CHECKPOINT_LABEL, AXIS_NAME_KO, formatNumber, formatUnitValue, CAUTION_FLAG_KO, formatPrice, sectorLabelKo } from '@/lib/format';

export const WORKSPACE_LABEL_KO: Readonly<Record<AiRequestContext['workspace'], string>> = {
  today: '브리핑',
  market: '시장·테마',
  screener: '스크리너',
  stock: '종목 분석',
  portfolio: '포트폴리오',
  library: '리서치',
};

export function findMentionedStock(
  prompt: string,
  stocks: readonly ScreenerStockRow[],
  activeSymbol: string | null,
): ScreenerStockRow | null {
  const upper = prompt.toUpperCase();
  for (const s of stocks) {
    const sym = s.symbol.toUpperCase();
    if (sym.length >= 2 && new RegExp(`(?:^|[^A-Z0-9.])${sym.replace('.', '\\.')}(?:$|[^A-Z0-9.])`).test(upper)) {
      return s;
    }
  }
  const lower = prompt.toLowerCase();
  for (const s of stocks) {
    const name = s.name.trim();
    if (name.length >= 2 && name !== s.symbol && lower.includes(name.toLowerCase())) {
      return s;
    }
  }
  if (activeSymbol) {
    return stocks.find((s) => s.symbol.toUpperCase() === activeSymbol.toUpperCase()) ?? null;
  }
  return null;
}

function formatStockSnapshotReply(
  stock: ScreenerStockRow,
  dossier?: StockDossier | null,
): { text: string; verifiedLabel: string } {
  const fmtPct = (v: number | null) => (v !== null ? `${v > 0 ? '+' : ''}${v.toFixed(1)}%` : '—');
  const title = stock.name && stock.name !== stock.symbol ? `${stock.symbol} ${stock.name}` : stock.symbol;
  const sector = stock.sector ? ` · ${sectorLabelKo(stock.sector)}` : '';
  const lines = [
    `### ${title}${sector} (${stock.asOf} 종가 기준)`,
    `- **종가:** ${formatPrice(stock.price, stock.market)} (1D ${fmtPct(stock.ret1d)} · 1주 ${fmtPct(stock.ret1w)} · 1개월 ${fmtPct(stock.ret1m)} · 3개월 ${fmtPct(stock.ret3m)})`,
    `- **추세 위치:** 50일선 ${fmtPct(stock.vs50)} · 200일선 ${fmtPct(stock.vs200)} · RSI(14) ${stock.rsi !== null ? Math.round(stock.rsi) : '—'}`,
    `- **펀더멘털·팩터:** 후행 P/E ${stock.pe !== null ? `${stock.pe.toFixed(1)}x` : '—'} · 영업이익률 ${stock.opMargin !== null ? `${stock.opMargin.toFixed(1)}%` : '—'} · 팩터 백분위 ${stock.rankPercentile !== null ? `${Math.round(stock.rankPercentile)}점` : '자료부족'}`,
  ];
  if (dossier && dossier.symbol.toUpperCase() === stock.symbol.toUpperCase()) {
    if (dossier.profile.summary) {
      lines.push(`\n### 사업·밸류체인 요약\n${dossier.profile.summary.slice(0, 260)}`);
    }
    if (dossier.thesisAngles.bull.length > 0 || dossier.thesisAngles.bear.length > 0) {
      lines.push('\n### 핵심 관점 (긍정 vs 리스크)');
      if (dossier.thesisAngles.bull[0]) lines.push(`- **긍정 근거:** ${dossier.thesisAngles.bull[0]}`);
      if (dossier.thesisAngles.bear[0]) lines.push(`- **반증·리스크:** ${dossier.thesisAngles.bear[0]}`);
    }
    if (dossier.filings.length > 0) {
      const latest = dossier.filings[0]!;
      lines.push(`\n### 최근 공시 (${latest.filedAt} · ${latest.form})\n- ${latest.summary || latest.accession}`);
    }
  }
  if (stock.cautionFlags.length > 0) {
    const flagsKo = stock.cautionFlags.map((f) => CAUTION_FLAG_KO[f] ?? f).join(', ');
    lines.push(`- **주의 표시:** ${flagsKo}`);
  }
  lines.push('\n종목 상세 화면에서 캔들 차트, 역 DCF 시뮬레이터, 실적 서프라이즈 및 투자 논지를 이어서 확인할 수 있습니다.');
  return {
    text: lines.join('\n'),
    verifiedLabel: dossier ? '종목 상세보고서·원장 통합 요약' : '스크리너 검증 스냅샷 요약',
  };
}

export function buildVerifiedOfflineReply(params: {
  readonly prompt: string;
  readonly nowMs?: number;
  readonly brief: DailyBrief | null;
  readonly newsArchive?: NewsArchiveSnapshot | null;
  readonly themes?: ThemesSnapshot | null;
  readonly stocks: readonly ScreenerStockRow[];
  readonly activeSymbol: string | null;
  readonly activeDossier?: StockDossier | null;
  readonly sectionHint: string | undefined;
  readonly workspace: AiRequestContext['workspace'];
}): { text: string; verifiedLabel: string; datedInText?: boolean } | null {
  const { prompt, newsArchive, themes, stocks, activeSymbol, activeDossier, sectionHint, workspace } = params;
  if (!params.brief) return null;
  const brief = currentBrief(params.brief, Date.now());
  const q = prompt.toLowerCase();

  if (/온도|과열|냉각|기저율/.test(q) && brief.marketTemperature && brief.marketTemperature.markets.length > 0) {
    const rows = brief.marketTemperature.markets.map(
      (m) => `| ${m.label} | ${m.tempScore.toFixed(1)}° | ${m.stateLabel} | ${m.change1dPct !== null ? `${m.change1dPct > 0 ? '+' : ''}${m.change1dPct.toFixed(2)}%` : '—'} |`,
    );
    const spx = brief.marketTemperature.markets[0]!;
    const out63 = spx.outcomes?.cold63;
    const base63 = spx.outcomes?.base63;
    const statLine =
      out63 && base63
        ? `\n\n- **S&P 500 35년 비겹침 통계(냉각 63거래일, n=${out63.n}):** 중앙값 ${out63.median !== null ? `${out63.median > 0 ? '+' : ''}${out63.median.toFixed(2)}%` : '—'} · 상승비율 ${out63.hitRate ?? '—'}% (전체 기저율 ${base63.hitRate ?? '—'}%)`
        : '';
    return {
      text: [
        `### 글로벌 5대 지수 시장 온도 (${brief.marketTemperature.asOf} 기준)`,
        '| 지수 | 온도 | 상태 | 1D |',
        '| --- | --- | --- | --- |',
        ...rows,
        `\n- **산식:** ${brief.marketTemperature.formulaNote}${statLine}`,
      ].join('\n'),
      verifiedLabel: '시장 온도 원장(1991~2026) 요약',
    };
  }

  // Use only the named benchmark and the requested horizon. Never infer the
  // Nasdaq composite from Nasdaq 100, or substitute an ETF or another session.
  if (/종가|방향|등락|수익률|변동률/.test(q)) {
    const equalWeight = /동일\s*가중|\brsp\b/.test(q);
    const ids = new Set<string>();
    const benchmarks: [RegExp, string][] = [
      [/s\s*&\s*p\s*500(?!\d)/g, equalWeight ? 'RSP' : '^GSPC'],
      [/(?:나스닥|nasdaq)[ -]*100(?!\d)/g, '^NDX'],
      [/나스닥\s*종합/g, '^IXIC'],
      [/다우존스\s*30(?!\d)/g, '^DJI'],
      [/(?:필라델피아|phlx)\s*반도체/g, '^SOX'],
      [/(?:러셀|russell)\s*2000(?!\d)/g, '^RUT'],
      [/코스피|kospi/g, '^KS11'],
      [/코스닥|kosdaq/g, '^KQ11'],
    ];
    let stripped = q;
    for (const [pattern, symbol] of benchmarks) {
      const rest = stripped.replace(pattern, ' ');
      if (rest !== stripped) ids.add(symbol);
      stripped = rest;
    }
    const periods = [...stripped.matchAll(/(\d+)\s*(?:거래)?일/g)];
    const horizon = periods.length ? Number(periods[0]?.[1]) : 1;
    if (ids.size && (periods.length > 1 || ![1, 5, 20].includes(horizon)
        || /[0-9]|어제|지난주|작년|전월|연초|지난달|주간|월간|년간/.test(stripped.replace(/\d+\s*(?:거래)?일/g, '')))) {
      return { text: '현재 저장된 지수 자료에서는 직전 종가와 1일, 5거래일, 20거래일 등락률만 확인할 수 있습니다.', verifiedLabel: '지수 종가 요약', datedInText: true };
    }
    const rows = (brief.indexCards ?? []).filter(c => ids.has(c.symbol)).map(c => {
      const pct = horizon === 20 ? c.change20dPct : horizon === 5 ? c.change5dPct : c.change1dPct;
      const move = pct === null ? '변동률 미확인' : pct === 0 ? '보합'
        : (Math.abs(pct) < 0.01 ? '0.01% 미만' : Math.abs(pct).toFixed(2) + '%') + (pct > 0 ? ' 상승' : ' 하락');
      return c.name + ' · ' + c.asOf + ' 종가 ' + formatNumber(c.close, 2) + ' · ' + (horizon === 1 ? '전 거래일' : horizon + '거래일 전') + ' 대비 ' + move;
    });
    if (ids.size) {
      if (rows.length < ids.size) rows.push('일부 요청 지수의 종가 자료가 없습니다.');
      return { text: rows.join('\n\n'), verifiedLabel: '지수 종가 요약', datedInText: true };
    }
  }

  if (/7일|화두|트렌드|핵심\s*소식|pick|이번\s*주.*뉴스/.test(q) && newsArchive && newsArchive.items.length > 0) {
    const topTrends = newsArchive.trendKeywords
      .slice(0, 5)
      .map((t) => `${t.rank}. **${t.keyword}** (${t.count}건${t.linkedSymbols.length ? ` · ${t.linkedSymbols.slice(0, 2).join(', ')}` : ''})`)
      .join('\n');
    const topPicks = newsArchive.picks
      .slice(0, 4)
      .map((p) => `- **(${p.localDateKst})** ${p.headline}${p.summaryLines?.[0] ? `\n  · ${p.summaryLines[0]}` : ''}`)
      .join('\n');
    return {
      text: `### 최근 7일 핵심 화두 (${newsArchive.windowStart} ~ ${newsArchive.windowEnd})\n${topTrends}\n\n### AIO PICK 핵심 소식\n${topPicks}`,
      verifiedLabel: `7일 누적 뉴스 아카이브(${newsArchive.totalCount}건) 요약`,
    };
  }

  if (/일정|캘린더|휴장|반일장|조기\s*마감|크리스마스|성탄절|이번\s*주|다음\s*주/.test(q) && (brief.calendarAhead?.length ?? 0) > 0) {
    const upcoming = brief.calendarAhead.filter((e) => releaseDayKst(e) >= calendarDay(brief, kstWallClock(params.nowMs ?? Date.now()).date));
    if (!upcoming.length) return { text: '현재 자료에서 남은 일정이 확인되지 않습니다.', verifiedLabel: '캘린더 확인 범위' };
    const keyEvents = upcoming
      .filter((e) => e.importance === 'high' || e.kind === 'macro' || e.kind === 'holiday' || e.kind === 'central_bank')
      .slice(0, 8);
    const list = (keyEvents.length > 0 ? keyEvents : upcoming.slice(0, 6))
      .map((e) => `- **${e.date} [${e.market}]** ${e.title}${e.timeKst ? ` · ${e.timeKst}` : ''}${e.detail ? ` — ${e.detail}` : ''}`)
      .join('\n');
    const macroReading =
      /pce|물가/.test(q) && brief.screenReadings?.macro?.status === 'verified'
        ? `\n\n### 매크로 검증 해설\n${brief.screenReadings.macro.text}`
        : '';
    return {
      text: `### 다가오는 핵심 시장 일정 (KST 기준)\n${list}${macroReading}`,
      verifiedLabel: '스냅샷 캘린더 원장 요약',
    };
  }

  const mentionedStock = findMentionedStock(prompt, stocks, workspace === 'stock' ? activeSymbol : null);
  if (mentionedStock && (workspace === 'stock' || /주가|추세|이평|종가|재무|반증|요약|분석|어때|어떻/.test(q))) {
    return formatStockSnapshotReply(mentionedStock, activeDossier);
  }

  if (sectionHint === 'checkpoints' && (brief.checkpoints || brief.rallyTracking)) {
    const rt = brief.rallyTracking;
    const cps = (brief.checkpoints ?? [])
      .map((c) => `- **[${CHECKPOINT_LABEL[c.status]}] ${c.label}:** ${c.currentValue} (기준 ${c.threshold}) · ${c.detail}`)
      .join('\n');
    const div = brief.crossAssetDivergence
      ? `\n\n### 교차자산 판독\n**${brief.crossAssetDivergence.headline}**\n${brief.crossAssetDivergence.summary}`
      : '';
    return {
      text: `### 주요 지표${rt ? ' · ' + rt.phaseLabel : ''}\n${rt?.summary ?? ''}\n\n${cps}${div}`,
      verifiedLabel: '스냅샷 검증 해석 기반',
    };
  }
  if (sectionHint === 'outlooks2027') {
    return {
      text: `### 2027년 18개 기관 전망 요약\n- **공통 합의:** ① AI 구축→도입/수익화 선별, ② S&P 500 집중도 완화·비미국/균형 분산, ③ 5%대 장기금리 뉴노멀, ④ 전력·인프라·사모신용(ABF) 비중 확대.\n- **주요 의견 분기:** 연준 추가 인상(KKR/State Street) vs Q1 정점(Amundi), 미국 대형주 유지(BlackRock/AB) vs 비미국 확산(Invesco/Capital Group), AI 투자 지속 vs FCF·부채 부담(Apollo/Schroders).\n\n리서치 › 2027 기관 전망 탭에서 18개 리포트 원문과 수치를 확인할 수 있습니다.`,
      verifiedLabel: '리서치 원문 큐레이션 기반',
    };
  }
  if ((sectionHint === 'ai-chain' || /공급망|대만|capex/.test(q)) && themes?.aiSupplyChainDashboard) {
    const capex = themes.aiSupplyChainDashboard.bigtechCapex;
    const tw = themes.aiSupplyChainDashboard.taiwanRevenue;
    const parts = ['### AI 공급망 · 실물 지표 요약'];
    if (capex?.summary) parts.push(`- **빅테크 CapEx/OCF:** ${capex.summary}`);
    if (tw && tw.groups.length > 0) {
      const gStr = tw.groups
        .slice(0, 4)
        .map((g) => `${g.name} YoY ${g.avgYoyPct !== null ? `${g.avgYoyPct > 0 ? '+' : ''}${g.avgYoyPct.toFixed(1)}%` : '—'}`)
        .join(' · ');
      parts.push(`- **대만 월간 매출(${tw.latestMonth}):** ${gStr}`);
    }
    if (brief.screenReadings?.themes?.status === 'verified') {
      parts.push(`\n${brief.screenReadings.themes.text}`);
    }
    return { text: parts.join('\n'), verifiedLabel: 'AI 공급망 원장 요약' };
  }
  if (sectionHint === 'sentiment' && brief.psychologyPulse) {
    const pp = brief.psychologyPulse;
    const nar = pp.narrativeBalance;
    const topTopics = pp.investorFocus.slice(0, 3).map((t) => `${t.topic}(${t.mentionCount}건)`).join(', ');
    const readingText = brief.screenReadings?.sentiment?.status === 'verified' ? `\n\n${brief.screenReadings.sentiment.text}` : '';
    return {
      text: `### 시장 심리 · 내러티브 요약\n- **공포·탐욕:** ${pp.fearGreed ? `${pp.fearGreed.score.toFixed(0)} (${pp.fearGreed.rating})` : '—'}\n- **변동성 기간구조:** ${pp.volStructure.termLabel} (VIX9D ${pp.volStructure.vix9d ?? '—'} / VIX ${pp.volStructure.vix ?? '—'} / VIX3M ${pp.volStructure.vix3m ?? '—'})\n- **뉴스 내러티브(${nar.corpusCount}건):** ${nar.stanceLabel} (긍정 ${nar.positivePct}% · 경계 ${nar.negativePct}%)\n- **핵심 관심 쟁점:** ${topTopics}${readingText}`,
      verifiedLabel: '스냅샷 검증 해석 기반',
    };
  }

  const readings = brief.screenReadings ?? {};
  const matchKey = (() => {
    if (sectionHint && readings[sectionHint]) return sectionHint;
    if (/폭|breadth|sma|이평|참여|신고가|러셀/.test(q)) return 'breadth';
    if (/금리|국채|환율|달러|엔|fxbond|곡선|커브/.test(q)) return 'fxbond';
    if (/매크로|물가|pce|cpi|고용|실업|연준|fomc|경기|사분면/.test(q)) return 'macro';
    if (/테마|섹터|주도|반도체|rrg|ai\s*공급망/.test(q)) return 'themes';
    if (/한국|코스피|코스닥|korea/.test(q)) return 'korea';
    if (/차트|지수|지지|저항|돌파|반등|추세/.test(q)) return 'charts';
    if (/심리|공포|탐욕|vix|aaii/.test(q)) return 'sentiment';
    if (/뉴스|기사|사건|보도/.test(q)) return 'news';
    if (/시장\s*상태|판정|6축|시나리오|전환/.test(q)) return 'signal';
    if (workspace === 'market') return 'signal';
    return null;
  })();

  if (/달러|dxy|엔화|boj|일본은행|환율|usdjpy/.test(q) && brief.globalFxBoard) {
    const fxLines = brief.globalFxBoard.currencies
      .slice(0, 4)
      .map(
        (c) =>
          `- **${c.label}:** ${c.value.toFixed(c.decimals)} (${c.asOf} 관측 · ${fxRangeLabel(c.range1yPct, c.rangeObservations)} · 20거래일 ${c.chg20dPct !== null ? `${c.chg20dPct > 0 ? '+' : ''}${c.chg20dPct.toFixed(2)}%` : '—'})`,
      )
      .join('\n');
    const cb = brief.globalFxBoard.centralBankHeadlines.slice(0, 2).map((h) => `- **[${h.bank}]** ${h.headline}`).join('\n');
    return {
      text: `### 글로벌 환율 · 중앙은행 요약\n${brief.globalFxBoard.summary}\n\n${fxLines}${cb ? `\n\n### 관련 핵심 소식\n${cb}` : ''}`,
      datedInText: true,
      verifiedLabel: '스냅샷 검증 해석 기반',
    };
  }

  if (matchKey) {
    const labelMap: Record<string, string> = {
      signal: '시장 상태',
      breadth: '시장 폭',
      macro: '매크로',
      sentiment: '투자 심리',
      fxbond: '금리·환율',
      charts: '지수 차트',
      themes: '테마·섹터',
      korea: '한국 시장',
      news: '뉴스',
    };
    if (readings[matchKey]?.status !== 'verified' && matchKey !== 'signal') {
      return {
        text: `지금은 최신 ${labelMap[matchKey] ?? '관련'} 해설을 확인할 수 없습니다. 다음 갱신 후 다시 확인해 주세요.`,
        verifiedLabel: '해설 대기 중',
      };
    }
    if (readings[matchKey]?.status === 'verified') return {
      text: `### ${labelMap[matchKey] ?? matchKey} 검증 해설\n${readings[matchKey]!.text}`,
      verifiedLabel: '스냅샷 검증 해석 기반',
    };
  }

  if (brief.marketCommentary?.status === 'verified' && brief.marketCommentary.paragraphs.length > 0) {
    const header = brief.marketCommentary.diagnosis ? `### 시황 종합 · ${brief.marketCommentary.diagnosis}` : '### 시황 종합 해설';
    const scenarioLine = brief.scenarios?.headline ? `\n\n### 시나리오 점검\n${brief.scenarios.headline}` : '';
    return {
      text: `${header}\n${formatMarketCloses(brief)}\n\n${brief.marketCommentary.paragraphs.join('\n\n')}${scenarioLine}`,
      datedInText: true,
      verifiedLabel: '스냅샷 검증 해석 기반',
    };
  }

  const { verdict, counts, axes } = brief.marketRegime;
  const lines = axes.map((a) => `- **${AXIS_NAME_KO[a.axis] ?? a.axis}:** ${a.label} (${regimeMeasure(a)} ${formatUnitValue(a.value, a.unit)}${a.asOf && a.asOf !== brief.session ? ` · ${a.asOf} 관측` : ''})`).join('\n');
  return {
    text: `### 현재 시장 판정: ${verdict}\n양호 ${counts.favorable} · 중립 ${counts.neutral} · 부담 ${counts.burden} · 미확인 ${counts.unknown}\n\n${lines}`,
    verifiedLabel: '원장 사실 요약',
  };
}
