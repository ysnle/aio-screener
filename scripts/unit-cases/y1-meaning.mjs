// v61.04 meaning: a sentence names what it measured. A theme group is its stocks (크립토 관련주, not 크립토); an index or a
// listing venue is not the company of the same name (Nasdaq Composite is not Nasdaq Inc); a confirmation count counts
// lineages, not copies; a rank gap names its benchmark fund and is taken before rounding; two values that print the same
// are one band; the head names the groups that moved the index; an earlier release is said in its own past; a why line
// names the cause of a large move. Each section runs on its own rows (no live data).
export default async function run({ load, fail }) {
  const ok = (cond, label, detail = '') => { if (!cond) fail(`${label}${detail ? ` (${detail})` : ''}`); };
  const section = async (id, fn) => { try { await fn(); } catch (error) { fail(`v61.04 y1 section ${id} threw: ${error.message}`); } };
  const D = '2026-12-11';
  const price = (asset, change, rank = 'minor') => ({ id: `price:${asset}:${D}`, kind: 'price', asset, date: D, change, rank });
  const group = (id, label, change, rank, members, extra = {}) => ({ id: `group:theme:${id}:${D}`, kind: 'group-move', group: `theme:${id}`, label, date: D, change, rank, members, ...extra });
  const syms = (prefix, n) => Array.from({ length: n }, (_, i) => `${prefix}${i}`);

  // 1. A theme named like an asset is said as its related stocks, on every sentence that names the group.
  await section('1', async () => {
    const { headOf } = await load('src/domain/market/story/day-narrative.js');
    const day = { facts: [price('spx', -0.28, 'context'), group('crypto', '크립토/블록체인', -6.48, 'lead', syms('C', 9))] };
    const head = headOf(day, D).text;
    ok(/^크립토 관련주가 /.test(head) && head.length <= 45, 'v61.04 head: a crypto theme day says 크립토 관련주, never 크립토 alone', head);
    const { groupOf, reasonClause } = await load('src/domain/market/day/move-reason.js');
    const moved = { facts: [group('crypto', '크립토/블록체인', -6.48, 'lead', ['MARA', ...syms('C', 8)]), { id: `stock:MARA:${D}`, kind: 'stock-move', subjects: ['MARA'], date: D, change: -8.7, themes: ['crypto'] }] };
    const g = groupOf(moved, 'MARA', -8.7, D);
    ok(g?.label === '크립토 관련주', 'v61.04 a member row names its group as 크립토 관련주', g?.label);
    const clause = reasonClause({ kind: 'group', group: g, lead: '뚜렷한 개별 소식 없이' }, '내렸');
    ok(clause.includes('크립토 관련주') && !clause.includes('관련주 종목들'), 'v61.04 a member clause says 크립토 관련주 once', clause);
    const { groupSubjectName, groupStocksName } = await load('src/domain/themes/group-name.js');
    ok(groupSubjectName('크립토/블록체인') === '크립토 관련주' && groupSubjectName('금/은 광산') === '금 관련주' && groupSubjectName('원자재/광업') === '원자재 관련주',
      'v61.04 group name: an asset-word theme is its related stocks', groupSubjectName('크립토/블록체인'));
    ok(groupSubjectName('반도체') === '반도체' && groupSubjectName('AI 인프라/데이터센터') === 'AI 인프라' && groupStocksName('반도체') === '반도체 종목들' && groupStocksName('크립토/블록체인') === '크립토 관련주',
      'v61.04 group name: other themes keep their short name');
  });

  // 2. An index or a venue word is not the company of the same name.
  await section('2', async () => {
    const { companyMatcher } = await load('src/domain/briefing/news-picks.js');
    const ndaq = companyMatcher('NDAQ', 'Nasdaq Inc'), nvda = companyMatcher('NVDA', 'NVIDIA Corp'), msci = companyMatcher('MSCI', 'MSCI Inc');
    const index = ['US Stock Market Today: Nasdaq Jumps 1% as Nvidia and Broadcom Rally, Dow Falls', 'Nasdaq Composite rises', 'Nasdaq jumps 1%', 'S&P 500, Nasdaq and Dow close higher'];
    ok(index.every((title) => !ndaq.test(title)), 'v61.04 an index headline never links the exchange operator', index.filter((title) => ndaq.test(title)).join(' | '));
    ok(ndaq.test('Nasdaq Inc reports results') && ndaq.test('$NDAQ rises'), 'v61.04 the company itself still links');
    ok(nvda.test('NASDAQ:NVDA climbs') && !ndaq.test('NASDAQ:NVDA climbs'), 'v61.04 NASDAQ:NVDA is the listing venue of Nvidia');
    ok(nvda.test(index[0]), 'v61.04 the index headline keeps its real company subjects');
    ok(!msci.test('MSCI World falls on rate worries') && msci.test('MSCI Inc earnings beat'), 'v61.04 MSCI World is an index, MSCI Inc a company');
    // The story issuer link reads through the same mask (index-words.js), so 기사 묶음 and 브리핑 agree.
    const { issuerNameMentioned } = await load('src/domain/news/stories.js');
    const wrong = [['Nasdaq Jumps 1% as Stock Market Rallies', 'Nasdaq', 'NDAQ'], ['Dow Falls 300 Points; Stock Market Slips', 'Dow', 'DOW'],
      ['S&P 500 hits record as shares rally', 'S&P Global', 'SPGI'], ['CME FedWatch shows stocks pricing a cut', 'CME Group', 'CME'],
      ['ICE Brent futures rise; energy shares up', 'Intercontinental Exchange', 'ICE'], ['MSCI World index falls as stocks slide', 'MSCI', 'MSCI'],
      ['NASDAQ:NVDA shares climb', 'Nasdaq', 'NDAQ']].filter(([text, name, sym]) => issuerNameMentioned(text, name, sym, { requireCue: true }));
    ok(!wrong.length, 'v61.04 stories: an index or venue word is not its issuer', wrong.map(([text]) => text).join(' | '));
    const right = [['Nasdaq Inc reports quarterly results', 'Nasdaq', 'NDAQ'], ['Dow Inc shares fall after guidance cut', 'Dow', 'DOW'],
      ['S&P Global earnings beat', 'S&P Global', 'SPGI'], ['CME Group revenue rises', 'CME Group', 'CME'], ['MSCI Inc earnings beat', 'MSCI', 'MSCI']].filter(([text, name, sym]) => !issuerNameMentioned(text, name, sym, { requireCue: true }));
    ok(!right.length, 'v61.04 stories: the company itself still links', right.map(([text]) => text).join(' | '));
  });

  // 3. Corroboration counts lineages; two detail topics are two records; the face says what carried it.
  await section('3', async () => {
    const { companyEventFacts, leaderEventRows } = await load('src/domain/market/day/company-events.js');
    const leaders = new Map([['NVDA', { sym: 'NVDA', why: ['index'] }]]);
    const at = '2026-12-11T15:00:00.000Z';
    const facts = companyEventFacts({ leaders, nowMs: Date.parse('2026-12-11T20:00:00Z'), universe: [{ sym: 'NVDA', name: 'NVIDIA' }], koreanNames: { NVDA: '엔비디아' },
      news: [{ title: 'Lawmakers probe Nvidia chip exports to China', link: 'a', pubDate: at, also: [{ link: 'a2' }] }],
      signals: [{ kind: 'event', ticker: 'NVDA', event: 'regulatory', counterparty: 'Congress', topic: 'export', date: D, at, post: 'ch/1', posts: ['ch/1', 'ch/2', 'ch/3'] },
        { kind: 'event', ticker: 'NVDA', event: 'regulatory', counterparty: 'Congress', topic: 'hearing', date: D, at, post: 'ch/4' }] });
    const exp = facts.find((fact) => fact.topic === 'export'), hear = facts.find((fact) => fact.topic === 'hearing');
    ok(facts.length === 2 && exp && hear && exp.id !== hear.id, 'v61.04 export and hearing are two records', JSON.stringify(facts.map((fact) => [fact.id, fact.topic])));
    ok(exp?.corroboration === 2 && exp.reports.news === 2 && exp.reports.telegram === 3 && exp.sources?.channels === 1 && exp.sources?.stories === 1,
      'v61.04 one story re-carried and one channel of three posts are two lineages', JSON.stringify(exp && { c: exp.corroboration, r: exp.reports, s: exp.sources }));
    const rows = leaderEventRows({ sessions: { us: D }, facts: [{ ...exp, materiality: 10 }] });
    ok(rows[0]?.parts.count.text === '기사 2건 · 한 채널 전언', 'v61.04 the face says 기사 n건 · 한 채널 전언', rows[0]?.parts.count.text);
    // The face threshold counts lineages: six posts of one channel stay off the faces; two channels are relayed.
    const { eventGrade, eventShown } = await load('src/domain/market/day/company-events.js');
    const one = { reports: { news: 0, telegram: 6, official: 0 }, sources: { stories: 0, channels: 1, filings: 0 } };
    const two = { reports: { news: 0, telegram: 2, official: 0 }, sources: { stories: 0, channels: 2, filings: 0 } };
    ok(eventGrade(one.reports, one.sources) === 'single' && !eventShown(one) && eventGrade(two.reports, two.sources) === 'relayed' && eventShown(two),
      'v61.04 grade: one channel of six posts is single, two channels are relayed');
    const relayed = { id: `company-event:NVDA:regulatory:Congress:${D}`, kind: 'company-event', subjects: ['NVDA'], label: '엔비디아', date: D, event: 'regulatory', counterparty: { id: 'Congress', name: '미 의회' }, ...one, corroboration: 1, rank: 'major', materiality: 52 };
    const listed = leaderEventRows({ sessions: { us: D }, facts: [relayed] });
    ok(!listed.length, 'v61.04 a one-channel event of six posts stays off the faces', listed.map((row) => row.said.text).join(' | '));
  });

  // 4. A rank gap names its benchmark fund and is taken from unrounded returns.
  await section('4', async () => {
    const { benchmarkGap } = await load('src/domain/screener/benchmark-gap.js');
    const gap = benchmarkGap({ sym: 'X', ret3m: 1.04, factorSessionDate: D }, { sym: 'SPY', ret3m: -0.04, factorSessionDate: D }, 'ret3m');
    ok(gap?.text === 'S&P 500 추종 ETF(SPY) 대비 +1.1%p', 'v61.04 the gap names SPY and rounds once (1.0 - (-0.0) read +1.0%p)', gap?.text);
    ok(benchmarkGap({ sym: 'X', ret3m: 1, factorSessionDate: D }, { sym: 'SPY', ret3m: 1, factorSessionDate: '2026-12-10' }, 'ret3m') === null, 'v61.04 no gap across two sessions');
  });

  // 5. Two groups that print the same value share a rank and a superlative.
  await section('5', async () => {
    const { buildGroupStrength } = await load('src/domain/themes/group-strength.js');
    const member = (sym, ret1m) => ({ sym, ret1m, factorSessionDate: D });
    const sub = (name, prefix, value) => ({ name, tickers: syms(prefix, 4) });
    const themes = [{ id: 't', nameKr: '테마', subThemes: [sub('가', 'A'), sub('나', 'B'), sub('다', 'C')] }];
    const rows = [...syms('A', 4).map((s) => member(s, -5.52)), ...syms('B', 4).map((s) => member(s, -5.48)), ...syms('C', 4).map((s) => member(s, 2))];
    const model = buildGroupStrength({ themes, rows, sortKey: 'ret1m' });
    const rank = (name) => model.groups.find((g) => g.name === name)?.rank;
    ok(rank('다') === 1 && rank('가') === 2 && rank('나') === 2, 'v61.04 -5.52% and -5.48% (both -5.5%) share a rank', JSON.stringify(model.groups.map((g) => [g.name, g.rank])));
    const { themeFlowSaid } = await load('src/domain/themes/theme-read.js');
    const cells = { market: { median: -1.5 }, semis: { median: -5.52 }, aiInfra: { median: -5.48 }, security: { median: -1.2 }, saas: { median: -1 }, appSoftware: { median: -0.9 } };
    const rel = Object.fromEntries(Object.entries(cells).map(([id, cell]) => [id, Math.round((cell.median + 1.5) * 100) / 100]));
    const labels = { semis: '반도체', aiInfra: 'AI 인프라', security: '사이버보안', saas: '엔터프라이즈 SaaS', appSoftware: '그 밖 응용 소프트웨어', market: '테마 종목 전체' };
    const read = { asOf: D, labelOf: (id) => labels[id], windows: [{ id: 'd1', state: 'none', cells, rel, leaders: [], laggards: ['semis', 'aiInfra'] }] };
    const text = themeFlowSaid(read).text;
    ok(/반도체·AI 인프라|AI 인프라·반도체/.test(text), 'v61.04 the flow head names both groups at -5.5% as the largest fall', text);
  });

  // A. The head names the groups that moved the index, not the largest move of a small group.
  await section('A', async () => {
    const { headOf } = await load('src/domain/market/story/day-narrative.js');
    const facts = [price('spx', 0.28, 'context'), price('rsp', -0.16), price('rut', -0.26), group('crypto', '크립토/블록체인', -6.48, 'lead', syms('C', 9), { indexWeight: 0.13 }),
      group('semiconductor', '반도체', 2.58, 'minor', syms('S', 50), { indexWeight: 13.49 }), group('energy', '에너지', -5.07, 'major', syms('E', 28), { indexWeight: 3.57 })];
    const head = headOf({ facts }, D).text;
    ok(/^반도체가 오르며 S&P 500은 올랐지만 /.test(head) && /같은 비중으로 보면 내린|소형주\(러셀 2000\)는 내린/.test(head) && head.length <= 45, 'v61.04 12/11 shape: semis lift the index while the broad market lags', head);
    const bare = facts.map(({ indexWeight, ...fact }) => fact);
    const counted = headOf({ facts: bare }, D).text;
    ok(!/^크립토/.test(counted), 'v61.04 without index weights a nine-stock theme still cannot head the day', counted);
    // The share is resolved at read time from what the page holds (no producer rerun): the screener's weights block, then
    // the rows' market cap; member counts only last, and then an up day's subject went up.
    const weights = { columns: ['sym', 'sector', 'weight', 'name'], rows: [...syms('S', 50).map((sym) => [sym, 'IT', 0.27, sym]), ...syms('E', 28).map((sym) => [sym, 'Energy', 0.13, sym]), ...syms('C', 9).map((sym) => [sym, 'IT', 0.01, sym])] };
    const read = headOf({ facts: bare }, D, { weights }).text;
    ok(/^반도체가 /.test(read), 'v61.04 the head reads the group share from the weights the page holds', read);
    const rows = [...syms('S', 50).map((sym) => ({ sym, valuationPrice: 100, valuationSharesOutstanding: 3e9 })), ...syms('E', 28).map((sym) => ({ sym, valuationPrice: 100, valuationSharesOutstanding: 1e9 }))];
    const capped = headOf({ facts: bare }, D, { rows }).text;
    ok(/^반도체가 /.test(capped), 'v61.04 without weights the members\' market cap weighs the group', capped);
    const fallback = headOf({ facts: [price('spx', 0.28, 'context'), group('energy', '에너지', -5.07, 'lead', syms('E', 28)), group('semiconductor', '반도체', 2.58, 'minor', syms('S', 9))] }, D).text;
    ok(!/^에너지/.test(fallback), 'v61.04 counting members, a group against the index cannot head an up day', fallback);
    const { headGroups } = await load('src/domain/market/story/day-narrative.js');
    const { groupIndexShare, shareSources } = await load('src/domain/market/day/group-share.js');
    ok(groupIndexShare({ indexWeight: 2, members: ['S0'] }, shareSources({ weights })).share === 2 && Math.abs(groupIndexShare({ members: syms('S', 50) }, shareSources({ weights })).share - 13.5) < 1e-9,
      'v61.04 group share: the producer value first, then the members\' published weights');
    ok(headGroups({ facts: bare }, D, shareSources({ weights }))[0]?.label === '반도체', 'v61.04 producer and reader rank by the same share', headGroups({ facts: bare }, D, shareSources({ weights })).map((fact) => fact.label).join());
  });

  // A2. The breadth clause in plain words: members up first, the equal weight next, the Russell 2000 as 소형주.
  await section('A2', async () => {
    const { headOf } = await load('src/domain/market/story/day-narrative.js');
    const base = [price('spx', 0.28, 'context'), group('semiconductor', '반도체', 2.58, 'lead', syms('S', 50), { indexWeight: 13.49 })];
    const fewer = headOf({ facts: [...base, price('rsp', -0.16)] }, D, { advanceRatio: 0.486 }).text;
    ok(fewer === '반도체가 오르며 S&P 500은 올랐지만 내린 종목이 더 많았던 날입니다.', 'v61.04 breadth: fewer members up says more stocks fell', fewer);
    const equal = headOf({ facts: [...base, price('rsp', -0.16)] }, D, { advanceRatio: 0.55 }).text;
    ok(equal === '반도체가 오르며 S&P 500은 올랐지만 같은 비중으로 보면 내린 날입니다.', 'v61.04 breadth: the equal weight against the index without a members count to back it', equal);
    const small = headOf({ facts: [...base, price('rut', -0.26)] }, D).text;
    ok(small === '반도체가 오르며 S&P 500은 올랐지만 소형주(러셀 2000)는 내린 날입니다.', 'v61.04 breadth: the Russell 2000 is 소형주', small);
    ok(![fewer, equal, small].some((text) => /동일가중|급등/.test(text)) && [fewer, equal, small].every((text) => text.length <= 45), 'v61.04 breadth: no 동일가중 jargon, no 급등 for a 2.6% group, within HEAD_MAX');
    const large = headOf({ facts: [price('spx', -1.6, 'lead'), group('semiconductor', '반도체', -5.5, 'lead', syms('S', 50), { indexWeight: 13.49 })] }, D).text;
    ok(large === 'S&P 500과 반도체가 함께 급락했습니다.', 'the index and sector share one large-move verb', large);
    const rally = headOf({ facts: [price('spx', 3.2, 'lead'), group('semiconductor', '반도체', 8.6, 'lead', syms('S', 50), { indexWeight: 13.49 })] }, D).text;
    ok(rally === 'S&P 500과 반도체가 함께 급등했습니다.', 'a broad rally names both subjects without repeating 급등', rally);
  });

  // B. An earlier session's release is said in its own past with its date; it ranks below the session's own events.
  await section('B', async () => {
    const { releaseEventReading, topEvent } = await load('src/domain/briefing/session-events.js');
    const release = { id: 'us-cpi', name: 'CPI', date: '2026-12-10', state: 'in', reaction: { tnxBp: -1, spxPct: -2.9 } };
    const later = releaseEventReading(release, { asOf: D })?.text || '';
    ok(later.startsWith('12/10 CPI 발표일에 ') && !/이날|여서/.test(later) && /였습니다/.test(later), 'v61.04 a release of 12/10 under the 12/11 face is dated and past', later);
    const same = releaseEventReading(release, { asOf: '2026-12-10' })?.text || '';
    ok(/이날 하락은 물가 수치 영향만으로 보기 어렵습니다/.test(same), 'v61.04 on its own session the release keeps its present reading', same);
    const top = topEvent([{ id: 'r', date: '2026-12-10', weight: 2, earlier: true }, { id: 'e', date: D, weight: 1, earlier: false }]);
    ok(top?.id === 'e', 'v61.04 the session\'s own event leads an earlier, heavier one', top?.id);
  });

  // C. The why line names the cause of the large moves; the kinds line counts what the rows print.
  await section('C', async () => {
    const { whySaid, kindsSaid } = await load('src/domain/market/story/day-narrative.js');
    const rows = [{ label: '브로드컴', change: 8.7, materiality: 66, reason: { kind: 'group', items: [{ label: '실적 발표' }] } },
      { label: '엔비디아', change: 1.56, materiality: 52, reason: { kind: 'group', items: [{ label: '계약·제휴' }] } },
      { label: '마이크로소프트', change: -0.38, materiality: 44, reason: { kind: 'event', word: '입장 발표' } },
      { label: '엑손모빌', change: -5.26, materiality: 36, reason: { kind: 'own', word: '보도' } }];
    const why = whySaid(rows).text;
    ok(why.startsWith('큰 움직임 뒤에는 브로드컴 실적 발표') && !why.includes('입장 발표'), 'v61.04 why names the +8.7% row\'s cause first and not a -0.4% row\'s', why);
    const kinds = kindsSaid(rows).text;
    ok(kinds.startsWith('실적 발표, 계약·제휴') && !kinds.includes('입장 발표') && kinds.includes('주요 변동 종목과 관련해 보도됐습니다'), 'v61.04 kinds counts the reasons the rows print', kinds);
  });
}
