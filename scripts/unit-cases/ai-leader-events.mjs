// v60.85 (owner 2026-12-03): the AI·반도체·데이터센터 대표 기업 set (src/domain/news/ai-leaders.js) — its launches, model
// and chip releases, policy statements, research and partnerships are collected as news (per-member feeds, event seats past
// a full lane) and become company-event facts, unlisted labs included (subject = company-graph node, linked listed names
// from the company graph only), each with its evidence grade. The 12/1 roundup's headlines are the cases.
export default async function run({ load, fail }) {
  const { headlineEventKind } = await load('src/domain/news/headline-event.js');
  const kinds = [
    ['Amazon releases its first open-weight model, Ergo, to protect enterprise ‘exhaust’', 'product'],
    ['SpaceX Rebrands Cursor As Grok Build in Its Push to Own AI Coding', 'product'],
    ['Anthropic delays the training of its latest AI model over safety concerns', 'product'],
    ['Meta’s Muse Charm will cost $299 as company tests whether consumers want AI hardware', 'product'],
    ['OpenAI echoes Anthropic’s call to pace AI, minus the details', 'statement'],
    ['Anthropic CEO Amodei outlines plan to put \'speed limit\' on AI improving itself', 'statement'],
    ['Anthropic’s AI Finds Crack in Quantum-Proof Encryption Standards', 'research'],
    ['Read Jensen Huang’s Full Statement to Congress on Nvidia and Alice Huang', 'regulatory'],
    // A stock's debut and its IPO highs are price talk, not a launch or a capital step.
    ['Anthropic shakes off post-IPO slump to surpass debut opening price', null],
    ['Anthropic shares are returning to their IPO highs. Traders are betting on even bigger gains', null]];
  const wrongKinds = kinds.filter(([title, kind]) => headlineEventKind({ title }) !== kind).map(([title]) => `${title} → ${headlineEventKind({ title })}`);
  if (headlineEventKind({ titleKo: '아마존은 연례 콘퍼런스에서 오픈웨이트 AI 모델 에르고(Ergo)와 AI 추론용 반도체 트레이니엄3 SR(Trainium3SR)을 공개.' }) !== 'product') wrongKinds.push('ko: 을 공개.');
  if (wrongKinds.length) fail(`AI set: event kinds (${JSON.stringify(wrongKinds)})`);
  // v60.86: a monthly sales print is no results report — no guidance kind, and on 뉴스 the chip feed's topic, not 실적.
  const { newsTopicOf } = await load('src/domain/news/stories.js');
  const monthly = [{ title: 'TSMC November revenue rises 25% from a year earlier', topic: 'semi' }, { title: 'TSMC Reports Higher November Sales', topic: 'semi' }, { title: 'x', ko_title: 'TSMC 11월 매출 30% 증가', topic: 'semi' }];
  const monthlyWrong = monthly.filter((item) => newsTopicOf(item) === 'earnings' || headlineEventKind({ title: item.title, titleKo: item.ko_title }) === 'guidance').map((item) => item.ko_title || item.title);
  if (newsTopicOf({ title: 'C3.ai revenue misses estimates, shares sink', topic: 'semi' }) !== 'earnings') monthlyWrong.push('C3.ai results stay 실적');
  if (monthlyWrong.length) fail(`monthly sales read as results (${JSON.stringify(monthlyWrong)})`);

  const { aiLeadersNamedIn, AI_INDUSTRY_RE } = await load('src/domain/news/ai-leaders.js');
  const named = (text) => aiLeadersNamedIn(text).map((row) => row.id).join(',');
  if (named('SIRI Dec 2026 33.000 put (SIRI261231P00033000) interactive stock chart') !== '' || named('Apple Teams Up With News Publishers to Improve Siri AI Responses') !== 'apple'
    || named('Altman Echoes Amodei’s Calls For Shared Safety Standards') !== 'openai,anthropic' || AI_INDUSTRY_RE.test('Amazon to buy 120 Blue Origin rocket launches') || !AI_INDUSTRY_RE.test('Google DeepMind launches lightweight CellGemma model'))
    fail('AI set: who a headline names, and what is an AI-industry headline');

  // Feeds: one query per member besides the wire query, and the grid; scoring files the AI industry under semis.
  const ns = await load('scripts/lib/news-selection.mjs');
  const sources = ns.NEWS_FEEDS.map((feed) => feed.source);
  const missingFeeds = ['Google News - Wires: AI labs/Big Tech', 'Google News - Wires: Power/Grid', 'Google News - AI set: openai', 'Google News - AI set: anthropic', 'Google News - AI set: google'].filter((source) => !sources.includes(source));
  if (missingFeeds.length) fail(`AI set: feeds (${missingFeeds.join(', ')})`);
  const scored = (title, source = 'SiliconANGLE', tier = 2) => { const it = { title, source, ts: Date.parse('2026-12-01T17:00:00Z'), scoringNowMs: Date.parse('2026-12-01T23:00:00Z'), topic: 'macro', country: 'us', feedTier: tier }; Object.assign(it, ns.scoreServerNewsItem(it)); it.topic = ns.newsHeadlineTopic(it); return it; };
  const cell = scored('Google DeepMind launches lightweight CellGemma model to accelerate cancer treatment research');
  const grid = scored('House passes BAAJA permitting bill sought by energy, tech sectors', 'Reuters', 1);
  if (cell.subject !== 'ai-industry' || cell.topic !== 'semi' || cell.subjectHits < 2 || grid.topic !== 'energy' || !(grid.topicHits > 0)) fail(`AI set: scoring (cell ${cell.subject}/${cell.topic}/${cell.subjectHits}, grid ${grid.topic}/${grid.topicHits})`);
  if (ns.companyEventSeat('Anthropic, OpenAI CEOs Call for Reining in Advanced AI Systems') !== 'statement|openai+anthropic') fail(`AI set: the entity event seat (got ${ns.companyEventSeat('Anthropic, OpenAI CEOs Call for Reining in Advanced AI Systems')})`);

  // A full AI lane: twenty market reports hold the seats; the members' own events take the event seats (two per member,
  // ten in all, tier 3 allowed with two subjects); a member's non-event headline stays out.
  const word = (n) => [...n.toString(26)].map((c) => String.fromCharCode(97 + parseInt(c, 26))).join('');
  const at = Date.parse('2026-12-01T20:00:00Z');
  const row = (title, i, extra = {}) => ({ title, link: `https://e.test/ai${i}`, source: `Pub${i}`, tier: 1, score: 70, topicHits: 2, subjectHits: 2, topic: 'semi', country: 'us', ts: at - i * 60000, eventTime: new Date(at - i * 60000).toISOString(), ...extra });
  const reports = Array.from({ length: 20 }, (_, i) => row(`report ${[0, 1, 2, 3].map((k) => `q${word(50000 + i * 4 + k)}`).join(' ')}`, i, { score: 90 }));
  const events = [
    row('Google DeepMind launches lightweight CellGemma model for cancer research', 30, { tier: 3, source: 'SiliconANGLE', score: 75 }),
    row('Gemini 4 Live brings real-time audio translation to Google phones, launched today', 31),
    row('Google introduces Pixel AI glasses with Project Aura', 32),
    row('Amazon unveils new open-weight AI model, faster chip at annual conference', 33),
    row('SpaceX Rebrands Cursor As Grok Build in Its Push to Own AI Coding', 34),
    row('Anthropic’s AI Finds Crack in Quantum-Proof Encryption Standards', 35),
    row('OpenAI expects cash burn to surge to $45 billion in 2026', 36)];
  const { out, laneHealth } = ns.selectNewsBundle([...reports, ...events], []);
  const seated = new Set(out.map((r) => r.link));
  const lane = laneHealth.find((h) => h.lane === 'ai-semis');
  const want = { ai30: true, ai31: true, ai32: false, ai33: true, ai34: true, ai35: true, ai36: false };
  const wrongSeats = Object.entries(want).filter(([id, yes]) => seated.has(`https://e.test/${id}`) !== yes).map(([id]) => id);
  if (wrongSeats.length || lane.leaderEventSeats !== 5 || out.filter((r) => r.lane === 'ai-semis').length !== 25) fail(`AI set: event seats past a full lane (wrong ${wrongSeats.join(',')}; ${JSON.stringify(lane)})`);

  // The day ledger: an unlisted lab is a company subject with its graph-linked listed names, graded by its evidence.
  const ce = await load('src/domain/market/day/company-events.js');
  const leaders = ce.leaderSet({ themes: [{ id: 'semiconductor', leaders: ['NVDA', 'CRDO'] }], indexWeights: [{ sym: 'AAPL', weight: 7 }] });
  if (!leaders.has('@ANTHROPIC') || !leaders.has('SPCX') || leaders.get('@OPENAI')?.why.join() !== 'ai-leader') fail(`AI set: leaders include the labs (got ${[...leaders.keys()].join(',')})`);
  const graph = { nodes: { '@Anthropic': { private: true }, AMZN: {}, AVGO: {}, GOOGL: {} }, edges: [
    { kind: 'supply', from: '@Anthropic', to: 'AMZN', said: [{}, {}] }, { kind: 'supply', from: '@Anthropic', to: 'AVGO', said: [{}] }, { kind: 'rival', from: '@Anthropic', to: 'GOOGL', said: [{}] }] };
  const nowMs = Date.parse('2026-12-02T01:00:00Z');
  const facts = ce.companyEventFacts({ leaders, graph, nowMs, universe: [{ sym: 'CRDO', name: 'Credo Technology' }], news: [
    { title: 'Anthropic CEO Amodei outlines plan to put \'speed limit\' on AI improving itself', link: 'n1', pubDate: 'Mon, 30 Nov 2026 17:25:00 GMT' },
    { title: 'CRDO Stock Gets Hit With Price Target Cuts: Jefferies Says SpaceX Demand Didn\'t Show Up in Guidance', link: 'n2', pubDate: 'Tue, 01 Dec 2026 13:36:00 GMT' }],
  signals: [{ kind: 'event', ticker: null, entity: '@Anthropic', event: 'research', counterparty: null, topic: 'encryption', date: '2026-12-01', at: '2026-12-01T07:00:00Z', post: 'c/1', posts: ['c/1', 'd/2'] },
    { kind: 'event', ticker: null, entity: '@OpenAI', event: 'statement', counterparty: null, topic: 'ai-safety', date: '2026-12-01', at: '2026-12-01T03:00:00Z', post: 'e/3' }] });
  const statement = facts.find((f) => f.id.startsWith('company-event:@ANTHROPIC:statement'));
  const research = facts.find((f) => f.id.startsWith('company-event:@ANTHROPIC:research'));
  const lone = facts.find((f) => f.subjects[0] === '@OPENAI');
  if (!statement || statement.grade !== 'reported' || statement.listed !== false || statement.linked.join() !== 'AMZN,AVGO' || statement.label !== '앤트로픽'
    || research?.grade !== 'relayed' || lone?.grade !== 'single' || facts.some((f) => f.subjects[0] === 'SPCX'))
    fail(`AI set: lab facts, graph links and grades (got ${JSON.stringify(facts.map((f) => [f.id, f.grade, f.linked]))})`);
  const rows = ce.leaderEventRows({ sessions: { us: '2026-11-30' }, facts: facts.map((f) => ({ ...f, materiality: f.corroboration })) }, { perCompany: true });
  const relayedRow = rows.find((r) => r.grade === 'relayed');
  if (rows.some((r) => r.sym === '@OPENAI') || relayedRow?.parts.count.text !== '채널 전언 2건' || relayedRow.listed !== false || relayedRow.parts.more
    || rows.find((r) => r.grade === 'reported')?.parts.count.text !== '보도 1건' || ce.companyEventLine(research) !== '앤트로픽 연구 발표 (암호 보안)')
    fail(`AI set: the face rows (got ${JSON.stringify(rows.map((r) => [r.sym, r.grade, r.said.text]))})`);

  // The channel extractor files an unlisted lab by its node, never a ticker.
  const tg = await load('scripts/lib/telegram-signals.mjs');
  const universe = tg.buildUniverseIndex([{ sym: 'NVDA' }, { sym: 'AMZN' }]);
  const [lab] = tg.extractCompanyEvents('앤트로픽 (ANT) — 다리오 아모데이 CEO는 AI 안전성과 보안 강화를 위해 차세대 프런티어 AI 모델의 사전학습 일정을 11월에서 1월로 연기', { universe, date: '2026-11-30', postId: 'p/1' });
  const [amazon] = tg.extractCompanyEvents('아마존은 연례 콘퍼런스에서 오픈웨이트 AI 모델 에르고(Ergo)와 AI 추론용 반도체 트레이니엄3 SR(Trainium3SR)을 공개.', { universe, date: '2026-12-02', postId: 'p/2' });
  if (lab?.entity !== '@Anthropic' || lab.ticker !== null || lab.event !== 'product' || amazon?.ticker !== 'AMZN' || amazon.event !== 'product')
    fail(`AI set: channel events of a lab and a hyperscaler (got ${JSON.stringify([lab, amazon])})`);
}
