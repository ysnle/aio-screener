// v60.85 (owner 2026-12-02, US session 12/1): the earnings analysis summary of a brief (briefing/earnings-summary.js) and
// the leaders' company events (market/day/company-events.js, market-day facts of kind 'company-event').
export default async function run({ load, fail }) {
  const { summaryRows, earningsSummary, summaryTable, guidanceMidpoint, questionSubject, questionAnswer } = await load('src/domain/briefing/earnings-summary.js');
  // MRVL 12/1 as the re-verified brief holds it: revenue and both segment rows with the table's own growth columns.
  const brief = { kind: 'earnings', symbol: 'MRVL', nameKo: '마벨', eventDate: '2026-12-01', status: 'complete', publishedAt: '2026-12-01T21:06:11.000Z', source: { title: 'SEC 8-K EX-99.1' },
    reaction: { basis: 'latest-trade', baseDate: '2026-11-30', extendedPct: 0.6, extendedAt: '2026-12-02T00:59:55.000Z' },
    figures: [{ label: '3분기 순매출', value: '$3.155 billion; $3,155.2 million', text: '전년 대비 52% 늘었고 분기 최고 기록입니다.', metric: 'revenue' },
      { label: '3분기 희석 EPS', value: '$0.75 GAAP; $1.11 non-GAAP', text: '', metric: 'eps_diluted' },
      { label: '3분기 매출총이익률', value: '52.8% GAAP; 58.4% non-GAAP', text: '', metric: 'margin' }],
    details: [{ label: '데이터센터(Data Center)', value: '$2,650.4 million; 전년 대비 75%, 전분기 대비 22%', text: '' },
      { label: '통신 및 기타(Communications and other)', value: '$504.8 million; 전년 대비 (9)%, 전분기 대비 (11)%', text: '' },
      { label: '아틀라스(Atlas) 매출', value: '29% year-over-year', text: '' }],
    guidance: [{ label: '회계연도 2027년 4분기 매출', value: '$3.900 billion +/- 5%', text: '' }] };
  const prose = { label: '사업 부문 성장', value: 'three of four end markets', text: '네 곳 중 세 곳이 성장했습니다.' };
  const [words, amount] = summaryRows({ ...brief, figures: [], details: [prose, { ...prose, value: '15%' }] });
  if (words.value !== prose.text || amount.value !== '15%') fail('qualitative rows use the Korean account without replacing amounts');
  const calendar = { earnings: [{ symbol: 'MRVL', date: '2026-12-01', epsEstimate: 1.1133, revenueEstimate: 3220033175 }] };
  const summary = earningsSummary(brief, { calendar });
  const table = summaryTable(summary).map((cells) => cells.join('|'));
  const want = ['매출|31.6억 달러|+52%|-', '데이터센터|26.5억 달러|+75%|+22%', '통신 및 기타|5억 달러|-9%|-11%', '아틀라스 매출|-|+29%|-', '매출총이익률|52.8% GAAP; 58.4% 비GAAP|-|-'];
  if (JSON.stringify(table) !== JSON.stringify(want)) fail(`earnings summary: the figure table (got ${JSON.stringify(table)})`);
  const lines = summary.lines.map((line) => line.text);
  if (lines[0] !== '결과 매출 예상 대비 -2.0%, EPS 예상 대비 -0.3%, 매출 전년 대비 +52%'
    || lines[1] !== '다음 분기 매출 회사 전망 39억 달러 ±5%, 이번 분기 대비 +23.6%'
    || lines[2] !== '주가 시간외 +0.6%' || summary.question?.subject !== '맞춤형 AI 칩 가이던스') fail(`earnings summary: the read lines, v60.86 an unanswered question off the face (got ${JSON.stringify(lines)})`);
  // Every figure of a read line is a claim (no free number).
  if (summary.said.claims.length < 5) fail(`earnings summary: the lines carry their claims (${summary.said.claims.length})`);
  if (guidanceMidpoint('$3.241 billion to $3.245 billion') !== 3.243e9 || guidanceMidpoint('$3.900 billion +/- 5%') !== 3.9e9 || guidanceMidpoint('about 5%') !== null) fail('earnings summary: guidance midpoints');
  if (questionSubject('맞춤형 AI 칩 가이던스가 빅테크 설비투자가 이어지는지를 보여 줍니다.') !== '맞춤형 AI 칩 가이던스') fail('earnings summary: the question subject');
  const answered = questionAnswer({ ...brief, details: [...brief.details, { label: '맞춤형 AI 칩(Custom AI)', value: '전년 대비 두 배', text: '' }] }, '맞춤형 AI 칩 가이던스가 …를 보여 줍니다.');
  if (!answered?.startsWith('맞춤형 AI 칩') || questionAnswer(brief, '맞춤형 AI 칩 가이던스가 …를 보여 줍니다.') !== null) fail(`earnings summary: the brief's own answer or none (got ${answered})`);
  if (earningsSummary({ kind: 'fomc' }) !== null || earningsSummary({ ...brief, status: 'pending' }) !== null) fail('earnings summary: only a summarised earnings brief');

  // v60.85 (CRM 12/2): a reaction against the result is named with collected facts only — the reaction, the next quarter's
  // guide and whether an expectation exists for it, the report about the move as 보도. A raise is the company's own word.
  const { guidanceLabel } = await load('src/domain/briefing/reaction-read.js');
  const { earningsCells, earningsCellLines } = await load('src/domain/briefing/earnings-cells.js');
  const crm = { kind: 'earnings', symbol: 'CRM', nameKo: '세일즈포스', eventDate: '2026-12-02', status: 'complete', publishedAt: '2026-12-02T21:06:37.000Z', source: { title: 'SEC 8-K EX-99.1' },
    reaction: { basis: 'latest-trade', baseDate: '2026-12-02', extendedPct: -9.0, extendedAt: '2026-12-02T23:30:00.000Z' },
    figures: [{ label: '매출', value: '$11.6 billion', text: '전년 대비 13% 늘었습니다.', metric: 'revenue', estimate: { value: 11579922195, surprisePct: 0.2, basis: 'provider-consensus-reference' } },
      { label: '희석 EPS, 비GAAP', value: '$4.14', text: '', metric: 'eps_diluted', estimate: { value: 3.4723, surprisePct: 19.2, basis: 'provider-consensus-reference', actualBasis: 'adjusted' } }],
    guidance: [{ label: '4분기 FY27 매출', value: '$12.14 billion to $12.29 billion', text: '전년 대비 8% - 10% 증가를 제시했습니다.' },
      { label: 'FY27 매출', value: '$46.25 billion to $46.40 billion', text: '중간값을 상향했습니다.', quote: 'Raises midpoint of full year FY27 revenue guidance by $75M' },
      { label: 'FY27 구독 및 지원 매출 성장률', value: 'Slightly above 12%', text: '고정환율 기준 성장률 전망도 상향했습니다.' }] };
  const news = [{ title: 'Salesforce stock sinks 10% on weak earnings and revenue forecast', link: 'https://example.com/crm', pubDate: 'Wed, 02 Dec 2026 21:03:40 GMT', source: 'CNBC' }];
  const { headlineForCompany } = await load('src/domain/briefing/news-picks.js');
  const crmSummary = earningsSummary(crm, { reports: { news, telegram: [], signals: [], name: 'Salesforce', match: headlineForCompany } });
  if (guidanceLabel(crm) !== '연간 매출 전망 중간값 상향(회사 기준)') fail(`earnings summary: a raise names what was raised and on whose basis (got ${guidanceLabel(crm)})`);
  if (crmSummary?.gap?.said.text !== '결과와 반대 방향의 반응: 시간외 -9.0%. 다음 분기 매출 회사 전망 121억~123억 달러.'
    || crmSummary.gap.report?.row?.title !== news[0].title) fail(`earnings summary: beat, raise and a drop carry the gap line with its report (got ${JSON.stringify(crmSummary?.gap && { said: crmSummary.gap.said.text, report: crmSummary.gap.report?.row?.title })})`);
  const outlook = (earningsCellLines(earningsCells(crm)) || []).find((cell) => cell.term === '다음 전망')?.lines.join(', ');
  if (outlook !== '연간 매출 전망 중간값 상향(회사 기준)') fail(`earnings summary: the outlook cell carries no missing-expectation clause (DESIGN §6.1-8) (got ${outlook})`);
  const withEstimate = earningsSummary(crm, { calendar: { upcoming: [{ symbol: 'CRM', date: '2027-03-01', revenueEstimate: 12.4e9 }] } });
  if (!/다음 분기 컨센서스 대비 -1\.5%\.$/.test(withEstimate?.gap?.said.text || '')) fail(`earnings summary: with a next-quarter estimate the guide is held against it (got ${withEstimate?.gap?.said.text})`);
  // MRVL 12/1: revenue missed by 2.0%; the +6.0% regular session came before the after-close report, and the report's own
  // reaction (+0.6% after hours) is no gap. A miss that the first session takes up 6% is one.
  if (summary.gap !== null) fail(`earnings summary: a regular session before the report is not its reaction (got ${summary.gap?.said.text})`);
  const missRose = earningsSummary({ ...brief, reaction: { basis: 'close', baseDate: '2026-12-01', firstDate: '2026-12-02', firstPct: 6.0, latestPct: 6.0, sessions: 1 } }, { calendar });
  if (missRose?.gap?.said.text !== '결과와 반대 방향의 반응: 첫 거래일 +6.0%. 다음 분기 매출 회사 전망 39억 달러 ±5%.') fail(`earnings summary: a miss and a 6% rise carry the gap line (got ${missRose?.gap?.said.text})`);
  // A beat the price took up is no gap.
  if (earningsSummary({ ...crm, reaction: { basis: 'close', baseDate: '2026-12-02', firstDate: '2026-12-03', firstPct: 7.0, latestPct: 7.0, sessions: 1 } })?.gap !== null) fail('earnings summary: a beat and a rise carry no gap line');
  // v60.86: the index step of the reaction strip keeps the one sign rule — a -0.04% day reads -0.04%, never 0.0%.
  const { reactionRead } = await load('src/domain/briefing/earnings-cells.js');
  const flatDay = reactionRead({ ...crm, reaction: { basis: 'close', baseDate: '2026-12-02', firstDate: '2026-12-03', firstPct: -9.0, latestPct: -9.0, sessions: 1 } },
    { history: [{ date: '2026-12-02', spx: 6800 }, { date: '2026-12-03', spx: 6797.28 }] });
  const marketStep = flatDay?.steps?.find((step) => step.id === 'market')?.value;
  if (marketStep !== 'S&P 500 -0.04%') fail(`earnings summary: the index step keeps its side under 0.05% (got ${marketStep})`);

  const { leaderSet, companyEventFacts, companyEventKind, companyEventLine, leaderEventRows, counterpartyFor } = await load('src/domain/market/day/company-events.js');
  const leaders = leaderSet({ themes: [{ id: 'semiconductor', leaders: ['NVDA', 'AMD', 'MRVL'] }, { id: 'utilities', leaders: ['BE'] }, { id: 'staples', leaders: ['WMT'] }],
    indexWeights: [{ sym: 'AAPL', weight: 8 }, { sym: 'NVDA', weight: 5.8 }], krWeights: { markets: { KOSPI: { rows: [{ code: '005930', weightPct: 27 }] } } }, movers: [{ sym: 'MSFT', tier: 1 }, { sym: 'XYZ', tier: 3 }], aiLeaders: [] }); // the AI set: unit-cases/ai-leader-events.mjs
  const keys = [...leaders.keys()].sort().join(',');
  if (keys !== '005930.KS,AAPL,AMD,BE,MRVL,MSFT,NVDA' || !leaders.get('NVDA').why.includes('index') || !leaders.get('NVDA').why.includes('theme:semiconductor')) fail(`company events: the derived leader set (got ${keys})`);
  const kinds = [['Waymo Picks AMD Chips to Power Autonomous Ride-Hailing Fleet', 'deal'], ['Nvidia debuts supercomputer for space data centers amid lawmakers\' scrutiny of CEO', 'product'],
    ['White House says Lutnick to testify about Nvidia exports before Senate committee', 'regulatory'], ['Marvell forecasts quarterly revenue largely above estimates', 'results'],
    ['Amazon launches $15 billion bond sale', 'capital'],
    // v60.85 review: financing, debt, a credit line, a buyback, a dividend or a stake sale is capital, read before a deal.
    ['SpaceX, CoreWeave tap structured deals as AI financing shifts beyond bonds', 'capital'], ['Oracle secures $38 billion loan package for data centers', 'capital'],
    ['CoreWeave signs $2.6 billion credit facility', 'capital'], ['Meta prices $30 billion of bonds', 'capital'], ['Apple announces $100 billion share repurchase program', 'capital'],
    ['SoftBank sells its entire stake in Nvidia', 'capital'], ['Broadcom raises quarterly dividend 10%', 'capital'],
    ['Amazon taps AI startup Lila Sciences to find new materials in up to $100 million deal', 'deal'],
    ['Amazon is borrowing like it’s 1999: New $13B convertible bond sale comes as AI spending outruns cash', 'capital'],
    // A newsletter roundup is no event of the company's.
    ['Amazon showcases its AI prowess. Plus, why Cardinal Health is having its worst day of 2026', null],
    ['Nvidia and other AI stocks recover more of their losses as Wall Street\'s winning streak hits 3 days', null]];
  const wrong = kinds.filter(([title, kind]) => companyEventKind({ title }) !== kind).map(([title]) => title);
  if (wrong.length) fail(`company events: event kinds (${JSON.stringify(wrong)})`);
  if (companyEventKind({ titleKo: '오라클, 데이터센터 자금 조달 위해 회사채 발행' }) !== 'capital' || companyEventKind({ titleKo: '삼성전자, 자사주 소각 결정' }) !== 'capital') fail('company events: Korean capital headlines');
  if (companyEventKind({ title: 'Amazon releases open-weight AI model as potential China crackdown looms', titleKo: '아마존, 중국 규제 우려 속 오픈 웨이트 AI 모델 출시' }) !== 'product') fail('company events: a worry about a rule is not a regulatory step');
  if (counterpartyFor('트럼프, 미국 정부의 엔비디아 지분 인수 검토', 'deal')?.[0] !== 'USGov' || counterpartyFor('젠슨 황 의회 청문회', 'regulatory')?.[0] !== 'Congress' || counterpartyFor('젠슨 황 의회 청문회', 'deal') !== null) fail('company events: a counterparty bound to its event kinds');
  const nowMs = Date.parse('2026-12-02T01:50:00Z');
  const facts = companyEventFacts({ leaders, nowMs, universe: [{ sym: 'NVDA', name: 'NVIDIA' }, { sym: 'AMD', name: 'Advanced Micro Devices' }, { sym: 'BE', name: 'Bloom Energy' }], koreanNames: { AMD: 'AMD', BE: '블룸에너지' },
    screener: { data: { NVDA: { ret1d: 2.7 } } },
    news: [{ title: 'Waymo Picks AMD Chips to Power Autonomous Ride-Hailing Fleet', link: 'a', pubDate: 'Tue, 01 Dec 2026 17:43:00 GMT', also: [{ link: 'b' }] },
      { title: 'Nvidia and other AI stocks recover more of their losses', link: 'c', pubDate: 'Tue, 01 Dec 2026 20:00:00 GMT' }],
    signals: [{ kind: 'event', ticker: 'NVDA', event: 'deal', counterparty: 'SpaceX', topic: 'space', date: '2026-12-01', at: '2026-12-01T10:28:46.000Z', post: 'x/1', posts: ['x/1', 'y/2', 'z/3'] },
      { kind: 'event', ticker: 'NVDA', event: 'product', counterparty: 'SpaceX', topic: 'space', date: '2026-12-01', at: '2026-12-01T12:46:51.000Z', post: 'w/4' }],
    briefs: { briefs: [
      { kind: 'earnings', id: 'b1', symbol: 'MRVL', status: 'pending', source: { kind: 'T1_OFFICIAL' }, publishedAt: '2026-12-01T21:06:11.000Z' },
      { kind: 'earnings', id: 'b2', symbol: 'NVDA', status: 'provisional', source: { kind: 'T2_PROVIDER' }, publishedAt: '2026-12-01T21:06:11.000Z' }
    ] } });
  const byId = Object.fromEntries(facts.map((fact) => [`${fact.subjects[0]}:${fact.event}`, fact]));
  if (facts.length !== 3 || byId['NVDA:deal']?.corroboration !== 4 || byId['NVDA:deal'].reports.telegram !== 4 || byId['NVDA:deal'].change !== 2.7 || byId['AMD:deal']?.reports.news !== 2 || byId['MRVL:results']?.reports.official !== 1)
    fail(`company events: one record per company, counterparty and day; corroboration counted (got ${JSON.stringify(facts.map((fact) => [fact.id, fact.reports]))})`);
  if (companyEventLine(byId['NVDA:deal']) !== '엔비디아·스페이스X 계약·제휴 (우주 컴퓨팅)' || companyEventLine(byId['AMD:deal']) !== 'AMD·웨이모 계약·제휴 (자율주행)') fail(`company events: the line in the app's words (got ${companyEventLine(byId['NVDA:deal'])} / ${companyEventLine(byId['AMD:deal'])})`);
  const rows = leaderEventRows({ sessions: { us: '2026-12-01' }, facts: facts.map((fact) => ({ ...fact, materiality: fact.corroboration })) });
  // v60.85: channel posts alone are counted as 전언 (grade 'relayed'), not 보도.
  if (rows[0]?.said.text !== '12/1 엔비디아·스페이스X 계약·제휴 (우주 컴퓨팅) · 엔비디아 +2.7% · 채널 4곳 전언' || rows.length !== 3) fail(`company events: the face row (got ${JSON.stringify(rows.map((row) => row.said.text))})`);
  // A single channel post alone is not on a face; an article or a filing is.
  const lone = leaderEventRows({ sessions: { us: '2026-12-01' }, facts: [{ ...byId['NVDA:deal'], reports: { news: 0, telegram: 1, official: 0 }, sources: { stories: 0, channels: 1, filings: 0 }, corroboration: 1 }] });
  if (lone.length) fail('company events: one channel post alone stays off the faces');
  // v60.85 review: the producer carries five sessions of events (종목 회사 소식); the row's pieces lay out as columns.
  const { companyEventLog, eventLogSince } = await load('src/domain/market/day/company-events.js');
  const history = ['2026-11-21', '2026-11-24', '2026-11-25', '2026-11-26', '2026-11-28', '2026-12-01'].map((date) => ({ date }));
  const old = { ...byId['NVDA:deal'], id: 'company-event:NVDA:deal:old:2026-11-24', date: '2026-11-24', materiality: 30 };
  const stale = { ...old, id: 'company-event:NVDA:deal:stale:2026-11-21', date: '2026-11-21' };
  const log = companyEventLog([old, stale], facts, { history });
  if (eventLogSince(history) !== '2026-11-24' || log.some((fact) => fact.id === stale.id) || !log.some((fact) => fact.id === old.id) || log.length !== facts.length + 1) fail(`company events: the five-session log (got ${JSON.stringify(log.map((fact) => fact.id))})`);
  const week = leaderEventRows({ sessions: { us: '2026-12-01' }, facts: facts.map((fact) => ({ ...fact, materiality: fact.corroboration })), companyEvents: log }, { symbol: 'NVDA', since: '2026-11-24' });
  if (week.length !== 2 || week[1].date !== '2026-11-24' || leaderEventRows({ sessions: { us: '2026-12-01' }, facts, companyEvents: log }, { symbol: 'NVDA' }).length !== 1) fail(`company events: 회사 소식 reads the log only with since (got ${JSON.stringify(week.map((row) => row.said.text))})`);
  const parts = rows[0].parts;
  if ([parts.date.text, parts.line.text, parts.move.text, parts.count.text].join(' | ') !== '12/1 | 엔비디아·스페이스X 계약·제휴 (우주 컴퓨팅) | 엔비디아 +2.7% | 채널 4곳 전언') fail(`company events: the row's column pieces (got ${JSON.stringify(parts)})`);
  // perCompany (round 14-4): one company's several events of a day are one row — its most material — with "외 n건", so a
  // short list reaches the next company; off by default (종목 회사 소식 lists every event).
  const nvdaReg = { ...byId['NVDA:deal'], id: 'company-event:NVDA:regulatory:x:2026-12-01', event: 'regulatory', counterparty: 'Congress', materiality: 9, corroboration: 3 };
  const nvdaProd = { ...byId['NVDA:deal'], id: 'company-event:NVDA:product:x:2026-12-01', event: 'product', materiality: 8, corroboration: 2 };
  const crowd = [{ ...byId['MRVL:results'], materiality: 10 }, nvdaReg, nvdaProd, { ...byId['NVDA:deal'], materiality: 7 }, { ...byId['AMD:deal'], materiality: 6 }];
  const flat = leaderEventRows({ sessions: { us: '2026-12-01' }, facts: crowd }, { limit: 3 });
  const one = leaderEventRows({ sessions: { us: '2026-12-01' }, facts: crowd }, { limit: 3, perCompany: true });
  if (flat.filter((row) => row.sym === 'NVDA').length !== 2 || flat.some((row) => row.parts.more)) fail(`company events: without perCompany every event is a row (got ${JSON.stringify(flat.map((row) => row.sym))})`);
  if (one.map((row) => row.sym).join(',') !== 'MRVL,NVDA,AMD' || one[1].more !== 2 || one[1].parts.more?.text !== '같은 날 소식 2건 더' || one[0].more !== 0 || one[0].parts.more) fail(`company events: perCompany keeps one row per company and day, the rest counted as 같은 날 소식 n건 더 (got ${JSON.stringify(one.map((row) => [row.sym, row.more, row.parts.more?.text]))})`);
  const twoDays = leaderEventRows({ sessions: { us: '2026-12-01' }, facts: crowd, companyEvents: [{ ...old, materiality: 30 }] }, { symbol: 'NVDA', since: '2026-11-24', perCompany: true });
  if (twoDays.length !== 2 || twoDays[0].more !== 2) fail(`company events: perCompany groups by company and day, not company alone (got ${JSON.stringify(twoDays.map((row) => [row.date, row.more]))})`);

  // The channel extractor keeps typed facts only, per line; three channels repeating one event are one signal with its posts.
  const { extractCompanyEvents, mergeSignals, buildUniverseIndex } = await load('scripts/lib/telegram-signals.mjs');
  const universe = buildUniverseIndex([{ sym: 'NVDA' }, { sym: 'BE' }, { sym: 'AMD' }]);
  const post = (id, text) => extractCompanyEvents(text, { universe, date: '2026-12-01', postId: id, at: '2026-12-01T10:28:46.000Z' });
  const a = post('c1/1', '엔비디아와 스페이스X, 우주 궤도 데이터센터 구축을 위한 파트너십 체결.');
  const b = post('c2/2', '>>AI 내년 우주 진출! NVIDIA·SpaceX 대형 협력 발표');
  const c = post('c3/3', '미국 증시 마감 시황\n• 엔비디아 +2.7%\n• 블룸에너지, 스페이스X 데이터센터에 연료전지 도입 계획');
  const kept = [...a, ...b, ...c];
  if (a[0]?.event !== 'deal' || a[0].counterparty !== 'SpaceX' || a[0].topic !== 'space' || c.length !== 1 || c[0].ticker !== 'BE' || kept.some((row) => Object.keys(row).some((key) => /text|summary|title/.test(key))))
    fail(`company events: the channel extractor (got ${JSON.stringify(kept)})`);
  const merged = mergeSignals([], kept).filter((row) => row.kind === 'event' && row.ticker === 'NVDA');
  if (merged.length !== 1 || merged[0].posts?.length !== 2) fail(`company events: one event across channels, its posts counted (got ${JSON.stringify(merged)})`);

  // The news bundle: a company event of an entity already at its cap takes one event seat (12/1 Nvidia–SpaceX).
  const { companyEventSeat } = await load('scripts/lib/news-selection.mjs');
  if (companyEventSeat('Nvidia debuts supercomputer for space data centers') !== 'product|nvidia' || companyEventSeat('Nvidia and other AI stocks recover more of their losses') !== null) fail('news bundle: the event seat of a headline');
}
