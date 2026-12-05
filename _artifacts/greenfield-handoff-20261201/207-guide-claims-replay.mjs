import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const [code, reference, output] = process.argv.slice(2);
assert.ok(code && reference && output, 'usage: node <script> <published-source> <Git-reference> <output>');
const load = (file) => import(pathToFileURL(resolve(code, file)));
const { judgeKoreanTitle, translateHeadlines } = await import('../../scripts/producer/market-narrative.mjs');
const { translateDayHeadlines } = await import('../../scripts/build-market-day.mjs');
const { untranslatedMark } = await load('src/ui/pages/news.js');
const { buildDayAccount } = await load('src/domain/briefing/day-account.js');
const { personalGate, personalTurn } = await load('src/ai/context/personal-turn.js');
const { portfolioRowsLine } = await load('src/ai/context/portfolio-rows.js');
const { portfolioRowsForAI } = await load('src/domain/portfolio/portfolio-read.js');
const { buildSubjectPacket } = await load('src/ai/reading/subject-reading.js');
const { cachedSubjectReading, rememberSubjectReading } = await load('src/storage/subject-readings.js');
const { setConsent, appendTurn, loadSessions, sessionMessages } = await load('src/ai/session/chat-sessions.js');
const { savePendingTurn, readPendingTurn } = await load('src/ai/session/pending-turn.js');
const { relatedEarlierTurns, earlierTurnsPromptBlock } = await load('src/ai/session/earlier-turns.js');
const { setLearning, recordUsage, loadLearned } = await load('src/ai/session/usage-learning.js');

function storage() {
  const data = new Map();
  return { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, String(value)), removeItem: (key) => data.delete(key), keys: () => [...data.keys()] };
}
const headline = 'Oil jumps 5%';
const translated = '유가 5% 급등';
const translation = [];
for (const [id, free, shared] of [['primary-free', 'accepted', 'unused'], ['fallback-shared', 'unavailable', 'valid'], ['invalid-shared', 'unavailable', 'invalid'], ['both-unavailable', 'unavailable', 'unavailable']]) {
  const items = [{ title: headline }];
  const calls = [];
  const result = await translateHeadlines(items, { translate: async () => {
    calls.push('workers-ai');
    return free === 'accepted' ? { model: 'free-fixture', translations: [translated] } : { reason: 'fixture-unavailable' };
  }, request: async () => {
    calls.push('shared-openai');
    return shared === 'valid' ? { text: JSON.stringify([translated]) } : shared === 'invalid' ? { text: '["Oil jumps 5%"]' } : { reason: 'fixture-unavailable' };
  } });
  assert.deepEqual(calls, free === 'accepted' ? ['workers-ai'] : ['workers-ai', 'shared-openai']);
  assert.equal(Boolean(items[0].titleKo), free === 'accepted' || shared === 'valid');
  translation.push({ id, calls, result, output: items[0] });
}
const batch = [5, 6, 7, 8, 9].map((n) => ({ title: `Oil jumps ${n}%` }));
const lowYield = await translateHeadlines(batch, { translate: async () => ({ translations: ['유가 5% 급등', '유가 6% 급등', '유가 7% 급등', 'Bad', 'Bad'] }),
  request: async () => ({ reason: 'fixture-shared-unavailable' }) });
assert.equal(lowYield.freeReason, 'workers-ai-low-yield');
assert.ok(batch.every((item) => !item.titleKo));
translation.push({ id: 'low-yield-clears-accepted-translations-before-fallback', result: lowYield, output: batch });
const ledger = { facts: [{ id: 'headline:fixture', kind: 'headline', title: headline }] };
const translatedLedger = await translateDayHeadlines(ledger, { translate: async () => ({ reason: 'fixture-unavailable' }) });
assert.equal(ledger.facts[0].titleKoFailed, true);
const doc = { createElement: (name) => ({ name, className: '', title: '', textContent: '' }) };
assert.equal(untranslatedMark(doc, ledger.facts[0])?.textContent, '원문');
assert.equal(untranslatedMark(doc, { title: headline }), null);
const date = '2026-11-03';
const topicFacts = [
  { id: 'stock:AAA:2026-11-03', kind: 'stock-move', subjects: ['AAA'], label: 'Alpha', date, change: -8, rank: 'lead', materiality: 90, explainedBy: ['headline:ko', 'headline:en'] },
  { id: 'headline:en', kind: 'headline', title: 'Alpha shares fall on weak guidance', titleKoFailed: true, subjects: ['AAA'], at: `${date}T15:00:00Z`, date, rank: 'major', materiality: 60 },
  { id: 'headline:ko', kind: 'headline', title: 'Alpha falls', titleKo: '알파 주가, 약한 전망에 하락', subjects: ['AAA'], at: `${date}T16:00:00Z`, date, rank: 'major', materiality: 50 }
];
const account = buildDayAccount({ facts: topicFacts, links: [], coverage: { session: date } });
const accountTitles = account.stories.flatMap((story) => story.evidence || []).map((row) => row.title);
assert.ok(accountTitles.includes('알파 주가, 약한 전망에 하락'));
assert.ok(accountTitles.every((title) => !title.startsWith('Alpha shares')));

const hashes = {};
const artifact = (id) => {
  const bytes = execFileSync('git', ['show', `${reference}:public-data/${id}.json`], { maxBuffer: 25 * 1024 * 1024 });
  hashes[id] = createHash('sha256').update(bytes).digest('hex');
  return JSON.parse(bytes);
};
const data = artifact('data'), day = artifact('market-day'), briefs = artifact('event-briefs'), telegram = artifact('telegram-digest');
function audit(name, records) {
  const rows = (records || []).filter((row) => row?.title || row?.headline);
  const counts = { sourceKorean: 0, translated: 0, marked: 0, unmarkedRejected: 0, markWithValidKorean: 0 };
  const problems = [];
  for (const row of rows) {
    const verdict = judgeKoreanTitle(row.title || row.headline, row.titleKo);
    if (verdict.ok && row.titleKoFailed) counts.markWithValidKorean++;
    if (verdict.reason === 'source-korean') counts.sourceKorean++;
    else if (verdict.ok) counts.translated++;
    else if (row.titleKoFailed) counts.marked++;
    else { counts.unmarkedRejected++; problems.push({ id: row.id || row.symbol || null, reason: verdict.reason }); }
  }
  return { name, rows: rows.length, counts, problems: problems.slice(0, 20) };
}
const news = [audit('news', data.news), audit('intraday-news', data.newsIntraday), audit('timeline-current', data.marketTimeline?.current?.headlines),
  audit('timeline-sealed', (data.marketTimeline?.slots || []).flatMap((slot) => slot.headlines || [])), audit('market-day', day.facts?.filter((row) => row.kind === 'headline')),
  audit('event-briefs', briefs.briefs)];
const telegramSummaries = ['topItems', 'broadItems', 'current24hItems'].map((key) => ({ key, rows: telegram[key]?.length ?? 0,
  summaries: telegram[key]?.filter((row) => typeof row.summary === 'string' && row.summary.trim()).length ?? 0 }));

const surface = { totalAssets: 2000, observedAt: '2026-12-03T21:00:00Z', baseCurrency: 'USD', valuationCurrency: 'USD', cashPct: 20,
  cashBalances: [{ currency: 'USD', amount: 400.3 }], rows: [{ symbol: 'AAPL', sector: 'Information Technology', value: 1600, cost: 700, qty: 6.385710, memo: 'FIXTURE-MEMO-HIDE-1', account: 'FIXTURE-ACCOUNT-HIDE-7' }] };
const reduced = portfolioRowsForAI(surface);
assert.deepEqual(Object.keys(reduced.rows[0]), ['ticker', 'sector', 'allocationPct', 'returnPct']);
const portfolio = { portfolioCheckLines: () => [], getPortfolioData: () => [{ ticker: 'AAPL', memo: 'FIXTURE-MEMO-HIDE-1', cost: 700 }], _aioPortfolioAiRows: () => reduced };
let allow = false;
portfolio.AIO = { hasPortfolioAIConsent: () => allow, portfolioRowsLine };
const query = '내 포트폴리오 구조를 설명해줘';
const without = personalTurn({ root: portfolio, query, watchlist: ['FIXTUREWATCH'] });
assert.equal(personalGate({ root: portfolio, query }).ask, true);
assert.ok(!without.prompt.includes('AAPL') && !without.prompt.includes('FIXTUREWATCH'));
allow = true;
const withConsent = personalTurn({ root: portfolio, query, watchlist: ['FIXTUREWATCH'] });
assert.ok(withConsent.prompt.includes('AAPL') && withConsent.prompt.includes('현금 20%') && withConsent.prompt.includes('FIXTUREWATCH'));
assert.ok(!/FIXTURE-MEMO-HIDE-1|FIXTURE-ACCOUNT-HIDE-7|6\.385710|400\.3/.test(withConsent.prompt));
const packet = buildSubjectPacket('portfolio', { rows: reduced, read: { trendMix: [{ label: '상승', pct: 80 }] } });
assert.ok(packet.lines.some((line) => line.includes('현금 20.0%')));
assert.ok(packet.lines.some((line) => line.includes('평가액 기준 추세 상태')));
const packetStore = { localStorage: storage() };
rememberSubjectReading(packetStore, packet, { text: '합성 포트폴리오 검토' });
assert.equal(cachedSubjectReading(packetStore, packet)?.text, '합성 포트폴리오 검토');
assert.deepEqual(packetStore.localStorage.keys(), []);

const persisted = storage(), tab = storage();
const now = Date.parse('2026-12-05T05:46:02Z');
const userText = 'AAPL 및 FIXTURE-REPLAY-MEMORY-93 기록';
assert.equal(appendTurn(persisted, { sessionId: 'one', question: userText, answer: '합성 사적 응답', ents: ['AAPL'], at: now }).saved, false);
assert.ok(savePendingTurn(tab, { question: userText, startedAt: now, route: '#portfolio' }));
assert.equal(readPendingTurn(tab, { now: now + 14 * 60000 }).question, userText);
assert.equal(readPendingTurn(tab, { now: now + 15 * 60000 }), null);
setConsent(persisted, true);
assert.equal(appendTurn(persisted, { sessionId: 'one', question: userText, answer: '합성 사적 응답', ents: ['AAPL'], at: now }).saved, true);
const saved = loadSessions(persisted);
const same = sessionMessages(saved[0]);
const related = earlierTurnsPromptBlock(relatedEarlierTurns(saved, { entities: ['AAPL'], now, excludeSessionId: 'different' }));
const crossTopic = earlierTurnsPromptBlock(relatedEarlierTurns(saved, { entities: ['NVDA'], now }));
assert.ok(same[0].content.includes('FIXTURE-REPLAY-MEMORY-93') && related.includes('FIXTURE-REPLAY-MEMORY-93'));
assert.equal(crossTopic, '');
setLearning(persisted, true);
recordUsage(persisted, { kind: 'question', query: userText, text: userText }, now);
const learned = loadLearned(persisted);
assert.ok(!JSON.stringify(learned).includes('FIXTURE-REPLAY-MEMORY-93'));
setConsent(persisted, false);
assert.equal(loadSessions(persisted).length, 0);
setLearning(persisted, false);

const result = { reference, news, telegramSummaries, hashes, translation, ledger: { receipt: translatedLedger, mark: untranslatedMark(doc, ledger.facts[0]), accountTitles },
  privacy: { rawPortfolioFields: Object.keys(surface.rows[0]), reduced, without, withConsent, packetLines: packet.lines, portfolioReadingStorage: 'memory-only',
    memory: { savedPayloadIncludesFixtureText: same[0].content.includes('FIXTURE-REPLAY-MEMORY-93'), relatedExcerptIncludesFixtureText: related.includes('FIXTURE-REPLAY-MEMORY-93'),
      unrelatedExcerpt: crossTopic, learningContainsRawQuestion: JSON.stringify(learned).includes('FIXTURE-REPLAY-MEMORY-93'), finalKeys: persisted.keys(), expiredPendingKeys: tab.keys() } } };
writeFileSync(output, `${JSON.stringify(result, null, 2)}\n`);
console.log(JSON.stringify({ feeds: news.length, headlines: news.reduce((n, bundle) => n + bundle.rows, 0), translationCases: translation.length, output }));
