// Market sentences state only what their inputs prove: the one "what is next" owner (earliest item still ahead, a passed
// release time no longer next), 브리핑's head of the day's largest moves, one 다음 확인 heading on 브리핑, a tilt that
// blames the news only over rows with a reason, one headline per story, a bridge only with a verdict of the same session,
// fund flows of one week without "money moved", funding runs of consecutive prints, the newest Treasury observation, a
// missing yield never 0, session counts without carried rows, quarter gaps that are quarters, "5거래일" spans of five
// sessions, the 2023-24 NYSE holidays, a VIX ratio printed on the side of the edge it is on, a range move of one session,
// Korean flow words that need the crossing, a KOSPI run of consecutive sessions, a flat KOSPI day with no "이유", the won
// move known before the session, the breadth denominator, the index strip on its own session axis and a temperature row
// set without weekend or holiday rows.
import { readFileSync } from 'node:fs';
import path from 'node:path';

export default async function run({ root, load, fail }) {
  const ok = (cond, label, detail = '') => { if (!cond) fail(`${label}${detail !== '' ? ` (${typeof detail === 'string' ? detail : JSON.stringify(detail)})` : ''}`); };
  const section = async (id, fn) => { try { await fn(); } catch (error) { fail(`z4 market sentences section ${id} threw: ${error.stack || error.message}`); } };

  // 1. One "what is next": the earliest item still ahead (12/11: the head said 12/16 소매판매 under a block that said
  // 12/14 오라클); a release whose clock has passed is not next; two timed items of one day in clock order; a no-clock
  // hearing before a minor report of the same day.
  await section('1', async () => {
    const { nextCheckFact, factReleaseMs } = await load('src/domain/briefing/schedule.js');
    const dn = await load('src/domain/market/story/day-narrative.js');
    const up = (id, date, rank, event, label, hour = undefined) => ({ id, kind: 'upcoming', date, rank, event, label, hour, materiality: 10 });
    const ledger = { facts: [up('upcoming:earnings:ORCL:2026-12-14', '2026-12-14', 'minor', 'earnings', '오라클', 'amc'), up('upcoming:us-retail:2026-12-16', '2026-12-16', 'minor', 'us-retail', '소매판매'),
      up('upcoming:earnings:MU:2026-12-17', '2026-12-17', 'major', 'earnings', '마이크론', 'amc')] };
    ok(nextCheckFact(ledger, '2026-12-11', Date.parse('2026-12-12T01:00:00Z'))?.label === '오라클', 'z4 the earliest item still ahead is 다음 확인, not a later ranked one', nextCheckFact(ledger, '2026-12-11', Date.parse('2026-12-12T01:00:00Z'))?.label);
    const cpi = { facts: [up('upcoming:us-cpi:2026-12-11', '2026-12-11', 'major', 'us-cpi', 'CPI'), up('upcoming:us-retail:2026-12-16', '2026-12-16', 'minor', 'us-retail', '소매판매')] };
    const after = Date.parse('2026-12-11T18:00:00Z');
    ok(nextCheckFact(cpi, '2026-12-10', after)?.label === '소매판매', 'z4 a CPI released at 08:30 ET is not next at 13:00 ET the same day', nextCheckFact(cpi, '2026-12-10', after)?.label);
    ok(dn.nextForkOf(cpi, '2026-12-10', after) === null, 'z4 the fork pick drops a released CPI too');
    ok(factReleaseMs(cpi.facts[0]) === Date.parse('2026-12-11T13:30:00Z'), 'z4 the CPI release clock is 08:30 New York');
    const sameDay = { facts: [up('upcoming:earnings:FCEL:2026-12-16', '2026-12-16', 'minor', 'earnings', '퓨얼셀', 'amc'), up('upcoming:us-retail:2026-12-16', '2026-12-16', 'minor', 'us-retail', '소매판매')] };
    ok(nextCheckFact(sameDay, '2026-12-11', Date.parse('2026-12-12T01:00:00Z'))?.label === '소매판매', 'z4 two items of one day: the 08:30 release before the after-close report');
    const hearing = { facts: [up('upcoming:earnings:KR:2026-12-03', '2026-12-03', 'minor', 'earnings', 'Kroger', 'bmo'), { id: 'event:hearing', kind: 'upcoming', event: 'hearing', label: '청문회', date: '2026-12-03', rank: 'lead', materiality: 70 }] };
    ok(nextCheckFact(hearing, '2026-12-02', Date.parse('2026-12-03T13:50:00Z'))?.label === '청문회', 'z4 an item of no announced clock goes by rank against a timed one of the same day');
  });

  // 2. 브리핑's head: the day's largest moves, one per family, the chip's own figure, never a Korean session's.
  await section('2', async () => {
    const { dayLargestMoves, dayMovesSaid } = await load('src/domain/market/story/day-moves.js');
    const day = { facts: [
      { kind: 'group-move', group: 'theme:crypto', label: '크립토/블록체인', date: '2026-12-11', change: -6.48, rank: 'lead' },
      { kind: 'price', asset: 'wti', assetKind: 'commodity', topics: ['energy'], label: 'WTI 유가', date: '2026-12-11', change: -6.1, changeUnit: 'pct', rank: 'major' },
      { kind: 'price', asset: 'brent', assetKind: 'commodity', topics: ['energy'], label: '브렌트 유가', date: '2026-12-11', change: -5.8, changeUnit: 'pct', rank: 'major' },
      { kind: 'group-move', group: 'theme:energy', label: '에너지', date: '2026-12-11', change: -5.07, rank: 'major' },
      { kind: 'group-move', group: 'theme:semiconductor', label: '반도체', date: '2026-12-11', change: 2.6, rank: 'minor' },
      { kind: 'price', asset: 'kospi', assetKind: 'index', topics: ['korea'], label: '코스피', date: '2026-12-11', change: -5.36, changeUnit: 'pct', rank: 'major' },
      { kind: 'price', asset: 'vix', assetKind: 'volatility', topics: ['volatility'], label: 'VIX', date: '2026-12-11', change: -11.4, changeUnit: 'pct', rank: 'minor' }] };
    const text = dayMovesSaid(dayLargestMoves(day, '2026-12-11', { indexes: [{ label: '반도체(SOX)', change: 4.2, family: 'ai-semis' }] }));
    ok(text === '크립토 관련주가 크게 내리고 유가도 내렸으며, 반도체는 올랐습니다.', 'z4 브리핑 head names the three largest moves of the day in words, 크게 only for a ledger-large move', text);
    const { countNumbers } = await load('src/domain/content/number-tokens.js');
    ok(countNumbers(dayMovesSaid(dayLargestMoves(day, '2026-12-11', { indexes: [{ label: '반도체(SOX)', change: 4.2, family: 'ai-semis' }] }), '2026-12-11')) === 0, 'z4 the moves head carries no figure (the rows and chips print them)');
    const allLarge = dayMovesSaid(dayLargestMoves({ facts: day.facts.map((fact) => ({ ...fact, rank: 'lead' })) }, '2026-12-11', { indexes: [{ label: '반도체(SOX)', change: 4.2, family: 'ai-semis', rank: 'lead' }] }));
    ok(allLarge === '크립토 관련주와 유가가 크게 내리고 반도체는 크게 올랐습니다.', 'z4 moves of one side and size are said together, grouped by direction', allLarge);
    const { headMoveRows } = await load('src/domain/market/story/day-moves.js');
    const long = [{ label: 'IP·인터페이스/FPGA·타이밍', change: -5, kind: 'group', large: true, family: 'a' }, { label: '아날로그/전원 IC·MCU/RF', change: 4, kind: 'group', large: true, family: 'b' }, { label: '스트리밍·미디어/엔터', change: -3.5, kind: 'group', large: false, family: 'c' }];
    const fitted = headMoveRows(long, '2026-12-11');
    ok(fitted.length < 3 && dayMovesSaid(fitted, '2026-12-11').length <= 45, 'z4 a head too long for 45 characters drops its smallest move', dayMovesSaid(fitted, '2026-12-11'));
    ok(dayMovesSaid(dayLargestMoves({ facts: [{ kind: 'group-move', group: 'theme:crypto', label: '크립토', date: '2026-12-11', change: 1.2, rank: 'lead' }] }, '2026-12-11')) === '', 'z4 a quiet day has no largest-move sentence');
    const { briefingHead } = await load('src/ui/components/briefing-report.js');
    const head = briefingHead({ asOf: '2026-12-11', word: '소폭 상승' }, { why: { text: '' } }, '', text);
    ok(!/소폭 상승/.test(head) && head === text, 'z4 the moves sentence replaces the S&P 500 day word on 브리핑', head);
    // The second sentence is the named moves' own linked causes, at most two, else nothing — never another subject's.
    const { dayMovesWhy } = await load('src/domain/market/story/day-moves.js');
    const caused = { facts: day.facts.map((fact) => fact.group === 'theme:crypto' ? { ...fact, cause: { word: '금리 인상 우려' } }
      : fact.asset === 'wti' ? { ...fact, cause: { word: '공급 과잉 보도' } }
        : fact.group === 'theme:semiconductor' ? { ...fact, cause: { word: '계약·제휴' } } : fact) };
    const rows = dayLargestMoves(caused, '2026-12-11', { indexes: [{ label: '반도체(SOX)', change: 4.2, family: 'ai-semis' }] });
    const why = dayMovesWhy(rows);
    ok(why === '크립토/블록체인 하락 뒤에는 금리 인상 우려 보도, WTI 유가 하락 뒤에는 공급 과잉 보도가 있었습니다.', 'z4 the head why names each named move\'s linked cause, at most two', why);
    ok(rows[2].cause === '계약·제휴', 'z4 a chip takes its family\'s linked cause', rows[2].cause);
    ok(dayMovesWhy(dayLargestMoves(day, '2026-12-11')) === '', 'z4 no named move with a linked cause: no why');
    const metaWhy = { why: { text: '큰 움직임 뒤에는 메타 전망 상향 보도가 있었습니다.' } };
    ok(briefingHead({ asOf: '2026-12-11', word: '소폭 상승' }, metaWhy, '', { said: text, why: '' }) === text, 'z4 the day\'s other cause never follows the moves sentence');
  });

  // 3. 브리핑 has one section named 다음 확인; the reading section is 시장 해설.
  await section('3', async () => {
    const html = readFileSync(path.join(root, 'index.html'), 'utf8');
    const page = html.slice(html.indexOf('id="page-briefing"'));
    const briefing = page.slice(0, page.indexOf('</main>') > 0 ? page.indexOf('</main>') : 40000);
    const heads = [...briefing.matchAll(/<h2[^>]*>([^<]*)<\/h2>/g)].map((m) => m[1]);
    ok(heads.includes('시장 해설') && heads.filter((h) => /다음 확인/.test(h)).length === 1, 'z4 브리핑 has 시장 해설 and one 다음 확인 heading', heads.join(' | '));
  });

  // 4. Day narrative: the tilt blames the news only over rows with a reason; one story counts once; the day-verdict bridge
  // needs a verdict of the same session.
  await section('4', async () => {
    const dn = await load('src/domain/market/story/day-narrative.js');
    ok(dn.tiltSaid([{ change: -3 }, { change: -4 }]).text === '큰 움직임은 모두 하락 쪽이었습니다.', 'z4 two causeless falls are not "소식이 주가에 부담"', dn.tiltSaid([{ change: -3 }, { change: -4 }]).text);
    const told = [{ change: -3, reason: { kind: 'own', word: '실적 부진' } }, { change: -4, reason: { kind: 'own', word: '감산' } }];
    ok(/소식이 주가에 부담/.test(dn.tiltSaid(told).text), 'z4 falls that carry their reasons still read as the news weighing', dn.tiltSaid(told).text);
    const copy = { kind: 'headline', date: '2026-12-11', title: 'Quantum computers could crack bitcoin encryption', link: 'https://x.test/a' };
    ok(dn.topicsSaid({ facts: [copy, { ...copy }] }, '2026-12-11', []).text === '', 'z4 one story carried twice is not "보도가 이어진 주제"');
    ok(/양자 암호 위험/.test(dn.topicsSaid({ facts: [copy, { ...copy, link: 'https://y.test/b', title: 'Post-quantum encryption fears hit crypto' }] }, '2026-12-11', []).text), 'z4 two different stories still make a topic');
    const regime = (asOf) => ({ available: true, asOf, overall: '부담 우세', axes: [{ id: 'credit', state: 'burden', title: '신용' }] });
    const narrate = (asOf) => dn.dayNarrative({ opening: { available: true, asOf: '2026-12-11', session: { shapeKey: 'broad-up' } }, regime: regime(asOf) });
    ok(narrate('2026-12-11').bridges.some((row) => row.id === 'day-verdict'), 'z4 a verdict of the same session ties to the day');
    ok(!narrate('2026-12-09').bridges.some((row) => row.id === 'day-verdict'), 'z4 a verdict of another date never pairs with the day');
  });

  // 5. Money words: fund flows of one week, no outlook row, no "옮겨 가는"; a yield fall is a strong bond, not money moving.
  await section('5', async () => {
    const { fundFlowRead } = await load('src/domain/market/sentiment/fund-flow-read.js');
    const row = (label, value, asOf) => ({ label, value: { claims: [{ figures: [{ value }] }] }, asOf });
    const mixed = fundFlowRead([row('글로벌 주식형 펀드 주간 자금', 592, '2026-12-02'), row('글로벌 머니마켓펀드 주간 자금', -139, '2026-11-18'), row('하이일드 채권형 펀드 전망', -5, '2026-11-25')]);
    ok(mixed === '', 'z4 rows of three weeks and an outlook row are not one week', mixed);
    const week = fundFlowRead([row('글로벌 주식형 펀드 주간 자금', 592, '2026-12-02'), row('글로벌 머니마켓펀드 주간 자금', -139, '2026-12-02')]);
    ok(/^12\/2까지 한 주/.test(week) && !/옮겨/.test(week), 'z4 one week of flows, no money said to move between funds', week);
    const story = readFileSync(path.join(root, 'src/domain/market/story/market-story.js'), 'utf8');
    ok(!/국채로 돈이 옮겨|국채로 피한/.test(story), 'z4 the rate read says the bond was strong, not that money moved into it');
  });

  // 6. Funding plumbing: a run needs consecutive prints; one floor print is not a held empty buffer; a build is paid by a
  // tank that fell.
  await section('6', async () => {
    const { plumbingRead, tgaSource } = await load('src/domain/macro/funding-plumbing.js');
    const mh = (series) => ({ schemaVersion: 'macro-history.v1', series });
    const obs = (rows, unit = 'percent') => ({ unit, observations: rows });
    const apart = plumbingRead(mh({ sofr: obs([['2026-10-01', 4.0], ['2026-10-31', 4.0]]), iorb: obs([['2026-10-01', 3.9], ['2026-10-31', 3.9]]) }));
    ok(apart.state !== 'stress' && apart.heldStress === 1, 'z4 two prints 30 days apart are not a held run', apart);
    const one = plumbingRead(mh({ treasuryAccount: obs([['2026-11-25', 800000], ['2026-12-02', 950000]], 'usd-millions'), reverseRepo: obs([['2026-12-01', 5]], 'usd-billions') }));
    ok(one.surge === null, 'z4 one floor print does not make a bare surge', one.surge);
    const allUp = tgaSource(mh({ treasuryAccount: obs([['2026-11-04', 800000], ['2026-12-02', 950000]], 'usd-millions'), reverseRepo: obs([['2026-11-04', 100], ['2026-12-02', 130]], 'usd-billions'), reserves: obs([['2026-11-04', 3000], ['2026-12-02', 3050]], 'usd-billions') }));
    ok(allUp?.kind === null, 'z4 a build while the reverse repo and reserves both rose is no 자리바꿈', allUp?.kind);
  });

  // 7. Treasury: a missing yield stays missing, one entry per date, the newest observation wins.
  await section('7', async () => {
    const { officialTreasuryDeltas } = await load('scripts/lib/macro-sources.mjs');
    ok(officialTreasuryDeltas({ observedAt: '2026-12-10', values: { dgs2: null }, series: [{ observedAt: '2026-12-09', values: { dgs2: 4.93 } }] }, 'dgs2').delta === null, 'z4 a null current yield is no -4.93 change');
    ok(officialTreasuryDeltas({ observedAt: '2026-12-10', values: { dgs2: 4.93 }, series: [{ observedAt: '2026-12-09', values: { dgs2: null } }] }, 'dgs2').delta === null, 'z4 a null prior yield is no +4.93 change');
    const dup = officialTreasuryDeltas({ observedAt: '2026-12-10', values: { dgs2: 4.9 }, series: [1, 2, 3, 4, 5].map((i) => ({ observedAt: '2026-12-09', values: { dgs2: 4.8 + i / 100 } })) }, 'dgs2');
    ok(dup.delta5 === null, 'z4 five copies of one date are not five sessions', dup);
    const { deriveTreasuryCurveEvidence } = await load('src/domain/macro/treasury-curve.js');
    const ev = JSON.stringify(deriveTreasuryCurveEvidence({ treasury: { observedAt: '2026-11-30', source: 'U.S. Treasury', values: { dgs2: 4.0, dgs10: 4.2, t10y2y: 0.2 } }, live: { tnx: { value: 4.5, observedAt: '2026-12-11' }, twoY: { value: 4.1, observedAt: '2026-12-11' } } }));
    ok(/"observedAt":"2026-12-11"/.test(ev), 'z4 a 12/11 live yield wins over an 11/30 Treasury cut listed first');
  });

  // 8. Counts and windows: sessions without carried rows, quarters of about 91 days, "5거래일" of five sessions, 2024
  // Thanksgiving closed.
  await section('8', async () => {
    const { historyFieldLast } = await load('src/domain/narrative/lens-registry.js');
    const rows = [{ date: '2026-12-08', spx: 1 }, { date: '2026-12-09', spx: 1, fieldMeta: { spx: { sessionDate: '2026-12-08' } } }, { date: '2026-12-10', spx: 2 }];
    ok(historyFieldLast(rows, 'spx').count === 2, 'z4 a carried row is not a session of its own', historyFieldLast(rows, 'spx'));
    const { annualizedQuarterlySeries } = await load('src/domain/macro/liquidity-growth.js');
    ok(annualizedQuarterlySeries([{ date: '2026-01-01', value: 100 }, { date: '2026-02-01', value: 102 }]).length === 0, 'z4 a one-month gap is not a quarter');
    ok(annualizedQuarterlySeries([{ date: '2026-01-01', value: 100 }, { date: '2026-04-01', value: 102 }]).length === 1, 'z4 a quarter gap is annualised');
    const { sessionPointBack } = await load('src/domain/market/session/close-series.js');
    const spx = ['2026-11-24', '2026-11-27', '2026-11-30', '2026-12-01', '2026-12-03'].map((date, i) => ({ date, value: 100 + i }));
    ok(sessionPointBack(spx, 5, 'US') === null, 'z4 a point six sessions back is not "5거래일"', sessionPointBack(spx, 5, 'US'));
    const { resolveMarketCalendarSession } = await load('src/domain/market/session/market-calendar.js');
    ok(resolveMarketCalendarSession({ market: 'US', date: '2024-11-28' }).status === 'closed' && resolveMarketCalendarSession({ market: 'US', date: '2023-04-07' }).status === 'closed', 'z4 2023-24 NYSE holidays are registered');
  });

  // 9. Volatility: the ratio prints on its side of the edge; the range move is one session or none.
  await section('9', async () => {
    const { termRatioText, termRatioDistance } = await load('src/domain/market/sentiment/sentiment-model.js');
    ok(termRatioText(0.996) === '0.996' && termRatioDistance(0.996) === '역전 기준 1.00까지 +0.004', 'z4 a 0.996 ratio never prints 1.00 beside "1.00 이상 역전"', [termRatioText(0.996), termRatioDistance(0.996)]);
    ok(termRatioText(0.87) === '0.87', 'z4 a ratio away from the edges keeps two digits');
    const { volatilityState } = await load('src/domain/market/sentiment/volatility-state.js');
    const dates = ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-07', '2026-12-08'];
    const history = dates.map((date, i) => ({ date, spx: i === 4 ? null : 100 + i, vix: 20, vix3m: 22 }));
    const read = volatilityState(history);
    ok(read && read.range == null, 'z4 with the previous close missing the session range is withheld', read?.range);
  });

  // 10. Korea: flow words need the crossing; a run of consecutive sessions; a flat day has no "이유"; the won move up to the
  // KOSPI day's cut; the breadth denominator; sums of consecutive sessions only.
  await section('10', async () => {
    const link = await load('src/domain/market/korea/korea-session-link.js');
    ok(link.flowMeaning(1, 3000, -147073, 1, 500) === 'buy-week' && link.flowMeaning(1, 3000, -147073, 1, -200) === 'buy-turning', 'z4 "돌아섰다" only on the session the 5-day sum crossed');
    const { KOREA_LINK_WORDS: W } = await load('src/domain/content/korea-link-words.js');
    ok(!Object.values(W.meaning).some((text) => /한 달 이어진/.test(text)), 'z4 a negative 20-day sum is not "한 달 이어진 매도"');
    const runRows = [{ date: '2026-12-01', kospi: 100 }, { date: '2026-12-02', kospi: 101 }, { date: '2026-12-03', kospi: 102 }, { date: '2026-12-07', kospi: 103 }, { date: '2026-12-08', kospi: 104 }, { date: '2026-12-09', kospi: 105 }];
    const run = link.koreaRunSaid(runRows);
    ok(run?.run === 2, 'z4 a run stops at a missing KRX close (12/4 missing: two sessions, not five)', run && run.said.text);
    const { koreaSessionRead } = await load('src/domain/market/korea/korea-session-read.js');
    const flat = [{ date: '2026-12-07', kospi: 5000, sox: 100 }, { date: '2026-12-08', kospi: 5001.5, sox: 101 }, { date: '2026-12-09', kospi: 5003, sox: 102 }];
    const read = koreaSessionRead({ history: flat });
    ok(read && !/이 상승의 이유|이 하락의 이유/.test(read.cause?.text || ''), 'z4 a +0.03% KOSPI session gets no "이 상승의 이유"', read?.cause?.text);
    const big = [{ date: '2026-11-18', sox: 100, kospi: 5000, usdkrw: 1400 }, { date: '2026-11-19', sox: 96, kospi: 5050, usdkrw: 1414 }, { date: '2026-11-20', sox: 97, kospi: 4747, usdkrw: 1450 }];
    const won = link.koreaBigMoveSaid({ history: big, kr: { date: '2026-11-20', move: -6 } }).text;
    ok(/원\/달러 \+1\.0%\(11\/20 08:00까지 하루\)/.test(won), 'z4 the won move is the one known before the KOSPI session, dated to its cut', won);
    const participation = readFileSync(path.join(root, 'src/domain/market/korea/korea-participation.js'), 'utf8');
    ok(/50일선 판정 \$\{breadth50\.count\}개 중/.test(participation), 'z4 the 50-day share names its own denominator');
    const { buildKrInvestorFlowView } = await load('src/domain/market/korea/kr-investor-flows.js');
    const days = ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-08', '2026-12-09', '2026-12-10'];
    const artifact = { schemaVersion: 'kr-investor-flows.v1', status: 'ok', markets: { kospi: { latestDate: '2026-12-10', investors: { foreign: { series: days.map((date) => ({ date, value: 100 })) } } } } };
    const view = buildKrInvestorFlowView(artifact, { nowMs: Date.parse('2026-12-10T09:00:00Z') });
    const trend = view.markets?.[0]?.trends?.[0];
    ok(trend && trend.sum5 === null, 'z4 five rows across a missing KRX session are not a 5거래일 합', trend);
    ok(Array.isArray(view.missingMarkets) && view.missingMarkets.includes('코스닥'), 'z4 a market the source did not carry is named', view.missingMarkets);
  });

  // 11. The index strip: an early close is its own axis, bars outside the session are dropped, a session without a settled
  // close stamp is a last observation with its tail counted, an open and a closed read of one day are two bases.
  await section('11', async () => {
    const { sessionModel, oneStripBasis } = await load('src/ui/components/home-index-strip.js');
    const open = Date.parse('2026-11-27T14:30:00Z') / 1000; // 09:30 New York on the 13:00 early close
    const times = [open - 1800, ...Array.from({ length: 19 }, (_, i) => open + i * 300)]; // a pre-market bar, then 09:30-11:00
    const vals = times.map(() => 100);
    const model = sessionModel({ timestamps: times, opens: vals, highs: vals, lows: vals, closes: vals, meta: { chartPreviousClose: 99 } }, open + 6 * 3600);
    ok(model.slots === 43 && model.bars.length === 19 && model.bars[0].slot === 0, 'z4 the 13:00 close draws 43 slots and drops the pre-market bar', model && { slots: model.slots, n: model.bars.length });
    ok(model.settled === false && model.missing === 43 - 19 && model.lastAt === '11:05', 'z4 bars to 11:00 with no close stamp are a last observation, the tail counted', model && { settled: model.settled, missing: model.missing, lastAt: model.lastAt });
    const at = (openFlag) => ({ session: { year: 2026, month: 12, day: 11 }, open: openFlag });
    ok(oneStripBasis([at(true), at(false), at(false), at(false)]).every((row) => row === null), 'z4 an open and a closed read of one day are not one strip basis');
  });

  // 12. The temperature rows: no Saturday and no registered holiday is a session.
  await section('12', async () => {
    const { mergeSessions } = await load('scripts/build-market-temperature.mjs');
    const merged = mergeSessions([['2026-11-25', 100], ['2026-11-26', 100], ['2026-11-27', 101], ['2026-12-04', 102], ['2026-12-05', 102]], [], 'spx', Date.parse('2026-12-10T00:00:00Z'));
    const dates = merged.rows.map(([date]) => date);
    ok(!dates.includes('2026-12-05') && !dates.includes('2026-11-26') && dates.includes('2026-11-27'), 'z4 a Saturday and Thanksgiving row are not sessions', dates.join(','));
  });
}
