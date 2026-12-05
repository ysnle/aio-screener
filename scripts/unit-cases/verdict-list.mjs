// One verdict shape for the screen and the AI contexts (src/domain/shared/verdict.js): a judgement waiting on data never
// stands on the face or in an AI packet; the screens' judgements reach the AI packets as fact lines; a weekly rule reads
// finished weeks only.
export default async function run({ load, fail }) {
  const ok = (cond, msg) => { if (!cond) fail(msg); };
  const { resolveMarketCalendarSession } = await load('src/domain/market/session/market-calendar.js');
  const sessions = (from, n) => {
    const out = [];
    for (let t = Date.parse(`${from}T12:00:00Z`); out.length < n; t += 86400000) {
      const date = new Date(t).toISOString().slice(0, 10);
      if (resolveMarketCalendarSession({ market: 'US', date }).status === 'open') out.push(date);
    }
    return out;
  };

  // ── The shape ──
  const { verdict, shownVerdicts, waitingRows, verdictWords } = await load('src/domain/shared/verdict.js');
  const list = [verdict({ id: 'a', name: '노동', label: '둔화 2단계' }), verdict({ id: 'b', name: '기대인플레', label: '확인 불가', known: false, waiting: '설문 자료 없음' })];
  ok(shownVerdicts(list).length === 1 && verdictWords(list) === '노동 둔화 2단계', 'v60.71 a judgement waiting on data is not among the shown ones');
  ok(waitingRows(list).length === 1 && waitingRows(list)[0][1] === '수집 대기 — 설문 자료 없음', 'v60.71 a waiting judgement is one raw-table row that says what is missing');

  // ── 매크로 chapters: the plumbing gauge without IORB waits on data ──
  const { buildMacroChapters, macroVerdictLines } = await load('src/domain/macro/macro-chapters.js');
  const days = sessions('2026-09-01', 30);
  const obs = (fn) => ({ unit: 'percent', observations: days.map((date, i) => [date, fn(i)]) });
  const chapterOf = (series) => buildMacroChapters({ macroHistory: { schemaVersion: 'macro-history.v1', series } }).chapters.find((chapter) => chapter.id === 'plumbing');
  const waiting = chapterOf({ sofr: obs(() => 4.05), fedTargetUpper: obs(() => 4), fedTargetLower: obs(() => 3.75) });
  ok(waiting && !waiting.verdicts.some((item) => item.id === 'plumbing'), 'v60.71 the SOFR − IORB chip leaves the face while IORB is not collected');
  ok(waiting.waitingRows?.some(([label, value]) => label === '단기 자금 금리 차(SOFR − IORB) 판정' && /^수집 대기/.test(value)), 'v60.71 the waiting gauge is a 수집 대기 row of the raw table');
  ok(!waiting.detail.some(([value]) => /판정$/.test(value)) && !waiting.detail.some(([, value]) => /수집 대기/.test(String(value))), 'v60.86 the waiting row leaves the face numbers for the raw-table fold');
  const model = buildMacroChapters({ macroHistory: { schemaVersion: 'macro-history.v1', series: { sofr: obs((i) => 3.9 + (i >= days.length - 2 ? 0.06 : 0)), iorb: obs(() => 3.9) } } });
  const lines = macroVerdictLines(model);
  ok(lines.length === 1 && lines[0].startsWith('주제 판정(규칙으로 정함) 단기 자금 시장: 단기 자금 금리 차(SOFR − IORB) 스트레스') && lines[0].includes('지금: SOFR − IORB +6bp'), `v60.71 the chapter's judgement and its latest numbers are one AI fact line (${lines[0]})`);
  ok(macroVerdictLines(buildMacroChapters({ macroHistory: { schemaVersion: 'macro-history.v1', series: { sofr: obs(() => 4.05) } } })).length === 0, 'v60.71 a waiting judgement has no AI fact line');
  // The head axis the screen draws on a chapter is in the same line: a caller that hands the axes gets the chapter's head.
  const headed = macroVerdictLines(buildMacroChapters({ macroHistory: { schemaVersion: 'macro-history.v1', series: { sofr: obs(() => 4.05), hyOas: obs((i) => 3 + i * 0.02), cccOas: obs((i) => 8 + i * 0.03) } },
    axes: [{ id: 'credit', title: '신용', stateLabel: '부담' }] }));
  ok(headed.some((line) => line.startsWith('주제 판정(규칙으로 정함) 신용: 신용 부담')), `v60.71 the chapter line opens with the head axis the screen shows (${headed.join(' | ')})`);

  // ── Weekly closes: finished weeks only ──
  const { weeklyCloses } = await load('src/domain/technical/definitions.js');
  const bars = (dates) => dates.map((time, i) => ({ time, close: 100 + i }));
  const twoWeeks = ['2026-11-16', '2026-11-17', '2026-11-18', '2026-11-19', '2026-11-20', '2026-11-23', '2026-11-24', '2026-11-25'];
  const open = weeklyCloses(bars(twoWeeks));
  ok(open.length === 1 && open[0].key === '2026-11-16' && open[0].close === 104, 'v60.71 a week still open (last bar Wednesday) is not a weekly close');
  const done = weeklyCloses(bars([...twoWeeks, '2026-11-27']));
  ok(done.length === 2 && done[1].close === 108, 'v60.71 the week counts once its Friday bar is in');

  // ── 테마: the sector table's cells as one fact line ──
  const { sectorEvidenceFactLine } = await load('src/domain/themes/sector-evidence.js');
  const line = sectorEvidenceFactLine({ session: '2026-11-27', sectors: [{ label: '기술', priceSide: 'behind', cell: 'estimates' }, { label: '금융', priceSide: 'ahead', cell: 'both' }, { label: '통신', priceSide: 'ahead', cell: null }, { label: '에너지', priceSide: 'inline', cell: null }] });
  ok(line.includes('가격·추정 함께 강함 — 금융') && line.includes('추정만 강함 — 기술') && line.includes('지수보다 강함(추정 수정 자료 없음) — 통신') && !line.includes('에너지'), `v60.71 the sector cells read as state words with their sectors (${line})`);
  ok(sectorEvidenceFactLine({ sectors: [{ label: '에너지', priceSide: 'inline', cell: null }] }) === '', 'v60.71 no sector away from the index is no line');

  // ── 종목: the cash chain as AI fact lines, from the screen's row builder ──
  const { cashChainFactLines } = await load('src/domain/fundamental/earnings-quality.js');
  const year = (periodEnd, revenue, netIncome, operatingCashFlow, capex, shares) => ({ periodEnd, revenue, netIncome, operatingCashFlow, capex, shares, equity: 1e9, margin: netIncome / revenue * 100 });
  const read = { available: true, symbol: 'TEST', points: [], history: [year('2024-12-31', 10e9, 1e9, 2e9, 1.5e9, 1e9), year('2025-12-31', 12e9, 1.5e9, 2.1e9, 0.9e9, 1e9)] };
  const chain = cashChainFactLines(read);
  ok(chain.some((row) => row.startsWith('잉여현금흐름 변화: ') && row.endsWith('주로 투자 삭감으로 개선')), `v60.71 the free-cash bridge reaches the AI with the screen's state word (${chain.join(' | ')})`);
  ok(cashChainFactLines({ ...read, points: [{ id: 'bank' }] }).length === 0, 'v60.71 a bank has no cash-chain lines, as on the screen');
  ok(chain.at(-1)?.endsWith('수집 대기'), `v60.72 a filer not yet read with the commitment items tells the AI so in one line (${chain.at(-1)})`);
  const latestCommitted = { ...read.history[1], commitmentChain: true, operatingIncome: 3e9, interestExpense: 0.5e9, remainingPerformanceObligation: null, goodwill: null, depreciationAmortization: null };
  const layerLines = cashChainFactLines({ ...read, history: [read.history[0], latestCommitted] });
  ok(layerLines.some((row) => row.startsWith('이자비용: ') && row.includes('이자보상 6.0배')) && !layerLines.some((row) => row.endsWith('수집 대기')), `v60.72 the commitment rows reach the AI from the card's builder (${layerLines.slice(-2).join(' | ')})`);
  ok(!cashChainFactLines({ ...read, points: [{ id: 'insurer' }], history: [read.history[0], latestCommitted] }).some((row) => row.startsWith('이자비용: ')), 'v60.72 an insurer has no interest-coverage line, as on the screen');
}
