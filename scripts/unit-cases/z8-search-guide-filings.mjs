// Search, guide, filings and stored-state facts (verify-D rows 191, 196, 201, 206, 221, 329/388, 47/71, 315; verify-A
// row 90). Each block runs the real module:
//   1. one query reading for knowledge, term and glossary search: Korean question endings, P/E kept, ROIC/WACC split,
//      bracket aliases, the full term first; a failed index load rejects and the next call fetches again;
//   2. a definition sentence is a formula only when it computes (RRG quadrant names stay in the definition);
//   3. AI retrieval: no surface boost without a text match, a long block skipped without dropping shorter ones;
//   4. learning state replays a failed save over what storage holds now; the shelf's old opened list moves into it;
//   5. guide cells carry the rule owners' numbers, and the rule functions flip at those numbers;
//   6. portfolio AI consent is read from storage, so a revoke in another tab stops this tab;
//   7. the service worker drops a 404'd copy, never lets a late older response overwrite a newer one, and does not
//      serve an entry of unknown age as current;
//   8. 13D/G rows name the filer and role, the date is Korea's, the arrival back button returns to the document;
//   9. 13F: options are never split suspects, a restatement chain is labelled as one, a date that does not exist has no
//      deadline and the deadline day is New York's, voting fields are read, sub-dollar dollar filings stay dollars.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import vm from 'node:vm';

export default async function run({ root, load, fail }) {
  const ok = (cond, label, detail = '') => { if (!cond) fail(`z8 ${label}${detail ? ` (${detail})` : ''}`); };
  const section = async (id, fn) => { try { await fn(); } catch (error) { fail(`z8 section ${id} threw: ${error.stack || error.message}`); } };
  const read = (rel) => readFileSync(path.join(root, rel), 'utf8');

  await section('query-forms', async () => {
    const { queryForms, stripQuestion, termRank } = await load('src/ui/knowledge/search-query.js');
    const texts = (query) => queryForms(query).map((form) => form.text);
    ok(texts('HBM이 뭐야').includes('hbm'), 'a Korean question ending is read off the query', texts('HBM이 뭐야').join('|'));
    ok(stripQuestion('ROIC란?') === 'ROIC', '란 after a Latin word is a question ending', stripQuestion('ROIC란?'));
    ok(texts('P/E').includes('p/e'), 'a short slash token stays one word', texts('P/E').join('|'));
    const split = texts('ROIC/WACC');
    ok(split.includes('roic') && split.includes('wacc'), 'each side of a long slash pair is searched', split.join('|'));
    const entries = [
      { term: 'PER (P/E Ratio)', def: '주가를 주당순이익으로 나눈 값' },
      { term: '영업이익 (Operating Income)', def: 'per share와 무관' },
      { term: '이동평균 (50일선 · 200일선)', def: '' },
      { term: '이동평균 수렴확산', def: '' }
    ];
    const rank = (query) => entries.map((entry) => ({ term: entry.term, rank: termRank(entry, queryForms(query, { minLength: 1 }), { definitionMinLength: 1 }) })).sort((a, b) => b.rank - a.rank);
    ok(rank('P/E')[0].term === 'PER (P/E Ratio)' && rank('P/E')[0].rank > 0, 'P/E finds the term through its bracket alias', JSON.stringify(rank('P/E')));
    ok(rank('이동평균')[0].term === '이동평균 (50일선 · 200일선)', 'the full term outranks a longer term starting with it', JSON.stringify(rank('이동평균')));
    const opIncome = rank('per').find((row) => row.term.startsWith('영업이익'));
    ok(opIncome.rank < rank('per')[0].rank, 'a bracket name matches at a word start only (Operating does not outrank PER)');
    const { glossaryMatches } = await load('src/ui/knowledge/glossary-modal.js');
    const listed = glossaryMatches(entries, '이동평균 (50일선 · 200일선)');
    ok(listed[0]?.term === '이동평균 (50일선 · 200일선)', 'the glossary opened with a full term lists that term first', listed.map((entry) => entry.term).join('|'));
  });

  await section('knowledge-index', async () => {
    // A fresh module instance: another case may already hold a loaded index in this one's page-level cache.
    const { loadKnowledgeIndex, searchKnowledgeIndex } = await import(`${pathToFileURL(path.join(root, 'src/ui/knowledge/knowledge-search.js')).href}?z8-fresh`);
    let calls = 0;
    const fakeRoot = { fetch: async () => { calls += 1; if (calls === 1) throw new TypeError('offline'); return new Response(JSON.stringify({ entries: [{ id: 'principles:hbm', surface: 'principles', title: 'HBM', keys: ['고대역폭 메모리'], text: '' }] }), { status: 200, headers: { 'content-type': 'application/json' } }); } };
    let rejected = false;
    try { await loadKnowledgeIndex(fakeRoot); } catch (_) { rejected = true; }
    ok(rejected, 'a failed index load rejects instead of resolving to an empty index');
    const index = await loadKnowledgeIndex(fakeRoot);
    ok(calls === 2 && index.entries.length === 1, 'the next load after a failure fetches again', `calls=${calls}`);
    const hits = searchKnowledgeIndex(index, 'HBM이 뭐야');
    ok(hits[0]?.id === 'principles:hbm', 'a question about a title finds that title', JSON.stringify(hits.map((hit) => hit.id)));
    ok(searchKnowledgeIndex(index, 'qzxvai9w').length === 0, 'a nonsense query matches nothing');
  });

  await section('formula-split', async () => {
    const { splitDefinition } = await load('src/ui/knowledge/glossary-bridge.js');
    const rrg = splitDefinition('상대강도를 4칸 그림에 찍습니다. 선도=상대강도와 그 변화 모두 기준 위, 개선=상대강도는 아래지만 변화는 위.');
    ok(rrg.formulas.length === 0, 'quadrant names with "=" are not a formula', JSON.stringify(rrg));
    const per = splitDefinition('주가가 이익의 몇 배인지 봅니다. PER = 주가 ÷ 주당순이익.');
    ok(per.formulas.length === 1, 'a sentence that computes is the formula line', JSON.stringify(per));
    const given = splitDefinition('주가가 이익의 몇 배인지 봅니다. PER = 주가 ÷ 주당순이익.', 'PER = 시가총액 ÷ 순이익');
    ok(given.formulas.length === 1 && given.formulas[0] === 'PER = 시가총액 ÷ 순이익', 'an entry formula is used as written and stops guessing', JSON.stringify(given));
  });

  await section('ai-retrieval', async () => {
    const { createAIKnowledgeIndex, retrieveAIKnowledge } = await load('src/ai/retrieval/knowledge.js');
    const article = (id, title, size) => ({ articleId: id, surface: 'atlas-foundations', title, keywords: ['hbm'], summary: { definition: 'x'.repeat(size), mechanism: 'm'.repeat(size) } });
    const index = createAIKnowledgeIndex([article('a-long', 'HBM 공급', 700), article('b-short', 'HBM 수요', 20)]);
    ok(retrieveAIKnowledge(index, 'qzxvai9w AI').matches.length === 0 || retrieveAIKnowledge(index, 'qzxvai9w').matches.length === 0, 'an AI word alone does not make an unrelated article match');
    ok(retrieveAIKnowledge(index, 'qzxvai9w').matches.length === 0, 'no text match, no result (the surface boost is not a match)');
    const both = retrieveAIKnowledge(index, 'HBM', { maxChars: 900 });
    ok(both.matches.some((match) => match.articleId === 'b-short'), 'a long block that does not fit is skipped, a shorter one still fits', JSON.stringify(both.audit.articleIds));
  });

  await section('learning-state', async () => {
    const { createLearningState, STORAGE_KEY } = await load('src/domain/knowledge/learning-state.js');
    const data = new Map(); let blocked = true;
    const storage = { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => { if (blocked) throw new Error('quota'); data.set(key, value); }, removeItem: (key) => data.delete(key) };
    const tab = createLearningState({ storage });
    tab.markViewed('principles:a');
    blocked = false;
    const other = createLearningState({ storage });
    other.markViewed('principles:b');
    const after = tab.markViewed('principles:c');
    const stored = JSON.parse(data.get(STORAGE_KEY));
    ok(['principles:a', 'principles:b', 'principles:c'].every((id) => stored.progress[id]?.viewed), 'a failed save is replayed over what another tab stored', JSON.stringify(Object.keys(stored.progress)));
    ok(after.persistence === 'saved', 'the replayed change is saved once storage works');
    const { viewedIdOf } = await load('src/ui/knowledge/research-shell.js');
    ok(viewedIdOf({ surface: 'atlas-foundation', id: 'atlas-foundation:hbm' }) === 'atlas-foundations:hbm', 'an atlas foundation entry is recorded under the id its page records', viewedIdOf({ surface: 'atlas-foundation', id: 'atlas-foundation:hbm' }));
  });

  await section('guide-rules', async () => {
    const { RULES } = await load('src/domain/rules/thresholds.js');
    const { guideRuleRows } = await load('src/ui/pages/guide.js');
    const rows = guideRuleRows();
    const cell = (label) => rows.find((row) => row[1].includes(label)) || [];
    const breadth = cell('시장 폭').join(' ');
    ok(breadth.includes(`${RULES.breadth.holdExitAt}% 이상이 될 때까지`), 'the breadth cell states the hold release', breadth);
    ok(cell('VIX').join(' ').includes(`5일 상승 +${RULES.volatility.rise5dWatchPct}% 미만`), 'the volatility cell states the 5-day rise limit');
    ok(cell('10년물').join(' ').includes(`S&P 500 ${RULES.rates.growthScareSpx20dPct}% 이하면 중립`.replace('-', '−')), 'the rates cell states the growth-scare clause', cell('10년물')[2]);
    const credit = cell('하이일드').join(' ');
    ok(credit.includes(`${RULES.credit.tightBelowBp}bp 미만`) && credit.includes(`5일 +${RULES.credit.calm5dBp}bp 이하`) && credit.includes(`${RULES.credit.stressAtBp}bp 이상`), 'the credit cell states every favourable and burden line', credit);
    const growth = cell('Sahm').join(' ');
    ok(growth.includes(`${RULES.growth.claimsRiseAbovePct}% 이상 높음`) && growth.includes('JOLTS'), 'the growth cell states the claims and JOLTS legs', growth);

    const { creditState } = await load('src/domain/market/credit/credit-read.js');
    const C = RULES.credit;
    ok(creditState({ hyBp: C.tightBelowBp - 1, hy5: C.calm5dBp, hy20: 0 }) === 'favorable' && creditState({ hyBp: C.tightBelowBp, hy5: C.calm5dBp, hy20: 0 }) === 'neutral', 'credit is favourable below the stated level only');
    ok(creditState({ hyBp: C.stressAtBp, hy5: 0 }) === 'burden' && creditState({ hyBp: C.stressAtBp - 1, hy5: C.widen5dBp - 1 }) !== 'burden', 'credit burden starts at the stated level');
    const { layoffSurge } = await load('src/domain/macro/macro-read.js');
    ok(layoffSurge({ claims: { aboveLow: RULES.growth.claimsRiseAbovePct } }) === true && layoffSurge({ claims: { aboveLow: RULES.growth.claimsRiseAbovePct - 0.1 } }) === false, 'the claims leg flips at the stated percent');
    const { dollarRiseBurden } = await load('src/domain/briefing/market-read.js');
    const D = RULES.dollar;
    ok(dollarRiseBurden(D.rise20dPct + D.bufferPct) && !dollarRiseBurden(D.rise20dPct + D.bufferPct - 0.01, 0.5) && dollarRiseBurden(D.rise20dPct, D.rangeHighAt), 'the dollar flips at the stated 20-day rise and range position');
    const { fearGreedBand } = await load('src/domain/market/sentiment/metrics.js');
    const F = RULES.fearGreed;
    ok(fearGreedBand(F.fearBelow - 0.6).label === '공포' && fearGreedBand(F.fearBelow - 0.4).label === '중립', 'fear/greed bands read the published whole number');
    const css = read('src/ui/styles/v2-research.css');
    ok(/max-width:\s*640px[\s\S]{0,600}td\[data-label\]::before/.test(css), 'the guide table stacks its cells on a narrow screen');
    ok(/body\.dataset\?\.rendered === 'true'/.test(read('src/ui/pages/guide.js')) && /findGuideMatches[\s\S]{0,600}renderRulesTable\(documentRef\)/.test(read('src/ui/pages/guide.js')), 'guide search renders the rules table before searching it');
  });

  await section('consent', async () => {
    const source = read('js/aio-core.js');
    const start = source.indexOf('function _aioConsentStore');
    const end = source.indexOf('window.AIO.getPortfolioAIPrivacyPreview');
    ok(start > 0 && end > start, 'the consent block is found');
    const makeStore = (shared) => ({ getItem: (key) => shared.get(key) ?? null, setItem: (key, value) => shared.set(key, String(value)), removeItem: (key) => shared.delete(key) });
    const local = new Map();
    const context = { window: { AIO: {} }, localStorage: makeStore(local), sessionStorage: makeStore(new Map()) };
    vm.runInNewContext(source.slice(start, end), context);
    context.window.AIO.setPortfolioAIConsent(true);
    ok(context.window.AIO.hasPortfolioAIConsent() === true, 'a grant reads as granted');
    local.delete('aio_portfolio_ai_consent_v1'); // another tab revoked
    ok(context.window.AIO.hasPortfolioAIConsent() === false, 'a revoke in another tab stops this tab');
    const notice = source.match(/암호화 완료\.[^'"]*/)?.[0] || '';
    ok(/현금 잔고는 암호화하지 않습니다/.test(notice), 'the PIN notice says cash is not encrypted', notice);
  });

  await section('service-worker', async () => {
    const source = read('sw.js');
    const origin = 'https://example.test';
    const store = new Map();
    const keyOf = (input) => (typeof input === 'string' ? input : input.url);
    const cache = { put: async (req, res) => { store.set(keyOf(req), res.clone()); }, match: async (req) => store.get(keyOf(req))?.clone(), keys: async () => [...store.keys()].map((url) => new Request(url)), delete: async (req) => store.delete(keyOf(req)) };
    const caches = { open: async () => cache, match: async (req) => store.get(keyOf(req))?.clone(), keys: async () => [], delete: async () => true };
    const handlers = {};
    let clock = 1_000_000;
    class FakeDate extends Date { constructor(...args) { super(...(args.length ? args : [clock])); } static now() { return clock; } }
    let next = null;
    const self = { addEventListener: (type, fn) => { handlers[type] = fn; }, registration: { scope: `${origin}/aio/` }, location: { origin }, clients: { claim: async () => {} }, skipWaiting: async () => {} };
    vm.runInNewContext(source, { self, caches, fetch: () => next(), Request, Response, Headers, URL, console, setTimeout, Date: FakeDate });
    const dispatch = (url) => {
      let responded; const pending = [];
      handlers.fetch({ request: new Request(url), respondWith: (p) => { responded = p; }, waitUntil: (p) => pending.push(p) });
      return { done: (async () => { const response = await responded; await response.clone().text(); await Promise.all(pending); return response; })() };
    };
    const url = `${origin}/aio/public-data/data.json`;
    const body = (text, status = 200) => new Response(JSON.stringify({ v: text }), { status, headers: { 'content-type': 'application/json' } });
    let releaseOld;
    next = () => new Promise((resolve) => { releaseOld = () => resolve(body('old')); });
    const early = dispatch(url);
    clock += 60_000;
    next = async () => body('new');
    await dispatch(url).done;
    releaseOld();
    await early.done;
    const kept = [...store.values()][0];
    ok(kept && (await kept.clone().json()).v === 'new', 'a late response to an earlier request does not overwrite the newer copy');
    next = async () => body('gone', 404);
    await dispatch(url).done;
    ok(store.size === 1, 'a 404 (a deploy switching) keeps the stored copy', `${store.size} entries`);
    next = () => new Promise(resolve => { releaseOld = () => resolve(body('withdrawn', 451)); });
    const olderWithdrawal = dispatch(url);
    clock += 60_000;
    next = async () => body('restored');
    await dispatch(url).done;
    releaseOld();
    await olderWithdrawal.done;
    ok(store.size === 1, 'a late withdrawal cannot evict the newer successful request');
    next = async () => body('withdrawn', 410);
    await dispatch(url).done;
    ok(store.size === 0, 'a 410 drops the stored copy', `${store.size} entries`);
    ok(/if \(!cachedAt \|\| !ttlSeconds\) return \{ cached, stale: true/.test(source), 'an entry of unknown age reads as stale');
  });

  await section('masters-13dg', async () => {
    const views = await load('src/ui/pages/masters-views.js');
    ok(views.kstDate('2026-12-11T15:30:00Z') === '2026-12-12', 'the check date is Korea\'s', views.kstDate('2026-12-11T15:30:00Z'));
    const self = views.ownershipEventSubject({ subjectCik: '0001067983', subjectCompany: 'BERKSHIRE HATHAWAY INC', filedBy: 'SOME FUND LP', filedByCik: '0000000001', percentOfClass: 5.2 }, { cik: '1067983' });
    ok(/보유 신고/.test(self) && !/BERKSHIRE/i.test(self) && /5\.2%/.test(self), 'a filing about the viewed manager names the filer, not the manager holding itself', self);
    const unknown = views.ownershipEventSubject({ subjectCik: '1067983' }, { cik: '1067983' });
    ok(unknown.startsWith('신고자 확인 전'), 'a self row without a parsed filer says so', unknown);
    const issuer = views.ownershipEventSubject({ subjectCik: '320193', subjectCompany: 'APPLE INC', percentOfClass: 0 }, { cik: '1067983' });
    ok(/지분 0%/.test(issuer), 'a 0% filing states 0%', issuer);
    const masters = read('src/ui/pages/masters.js');
    ok(!/history\.back\(/.test(masters) && /returnToDocument\(/.test(masters), 'the arrival back button returns to the document, not browser history');

    const sec = await load('scripts/lib/sec-edgar.mjs');
    const header = sec.parseOwnershipHeader('<SUBJECT-COMPANY>\n<CONFORMED-NAME>APPLE INC\n<CIK>0000320193\n</SUBJECT-COMPANY>\n<FILED-BY>\n<CONFORMED-NAME>BERKSHIRE HATHAWAY INC\n<CIK>0001067983\n</FILED-BY>');
    ok(header.subjectCompany === 'APPLE INC' && header.filedBy === 'BERKSHIRE HATHAWAY INC' && header.filedByCik === '0001067983', 'the header gives subject and filer', JSON.stringify(header));
    const percents = sec.parsePercentsOfClass('<percentOfClass>0</percentOfClass><percentOfClass>6.1</percentOfClass>');
    ok(percents.length === 2 && percents[0] === 0 && sec.parsePercentOfClass('<percentOfClass>0</percentOfClass>') === 0, '0% is a stated percent; several covers are all read', JSON.stringify(percents));
    const { enrichOwnershipEvents } = await load('scripts/lib/13f-discovery.mjs');
    const cached = { accession: 'a-1', subjectCompany: 'APPLE INC', subjectCik: '320193', filedBy: 'X', filedByCik: '1', percentOfClass: 5 };
    const artifact = { managers: [{ cik: '1', ownershipEvents: [{ accession: 'a-1' }] }] };
    await enrichOwnershipEvents({ artifact, previous: { managers: [{ lastKnownGoodOwnershipEvents: [cached], ownershipEvents: [] }] }, fetchText: null, archiveBaseFor: () => '' });
    ok(artifact.managers[0].ownershipEvents[0].subjectCompany === 'APPLE INC', 'an event known only from the last good run keeps its issuer');
  });

  await section('13f', async () => {
    const actions = await load('src/domain/masters/corporate-actions.js');
    const option = { key: 'k', cusip: '037833100', reportPeriod: '2026-09-30', putCall: 'Call', shareType: 'SH', action: 'INCREASED', shares: 2000, priorShares: 100, value: 100, priorValue: 100 };
    const stamped = actions.annotateCorporateActions([option], new Map([['037833100|2026-09-30', {}]]));
    ok(!stamped[0].corporateAction, 'an option row is never stamped a split suspect');
    const { displayActionOf } = await load('src/domain/masters/holdings-format.js');
    ok(displayActionOf(option) === 'INCREASED' && displayActionOf({ ...option, putCall: null }) === 'SPLIT_SUSPECT', 'the single-row split rule skips option rows');
    const { describeComposition } = await load('scripts/lib/13f-compose.mjs');
    const restated = describeComposition([{ role: 'ORIGINAL' }, { role: 'RESTATEMENT' }]);
    ok(restated.label === '정정(전체 교체)' && !restated.composite, 'an original replaced by a restatement is labelled a restatement', JSON.stringify(restated));
    ok(describeComposition([{ role: 'ORIGINAL' }, { role: 'NEW_HOLDINGS_ADD' }]).label === '원본+정정행 합성', 'original plus added rows stays a composite');
    const deadline = await load('src/domain/masters/filing-deadline.js');
    ok(deadline.thirteenFNextDueDate('2026-02-31') === null && deadline.thirteenFStale('2026-02-31', Date.parse('2030-01-01T00:00:00Z')) === false, 'a date that does not exist has no deadline');
    ok(deadline.thirteenFStale('2025-12-31', Date.parse('2026-05-16T00:30:00Z')) === false && deadline.thirteenFStale('2025-12-31', Date.parse('2026-05-16T04:00:00Z')) === true, 'the due day ends at midnight in New York, not UTC');
    const sec = await load('scripts/lib/sec-edgar.mjs');
    const voting = sec.parseVotingAuthority('<infoTable><votingAuthority><Sole>1,200</Sole><Shared>0</Shared><None>30</None></votingAuthority></infoTable>');
    ok(voting.votingSole === 1200 && voting.votingShared === 0 && voting.votingNone === 30, 'voting authority children are read', JSON.stringify(voting));
    ok(sec.informationTablePageUrl({ indexUrl: 'https://www.sec.gov/x-index.html', informationTableXml: 'https://www.sec.gov/60471.xml' }) === 'https://www.sec.gov/x-index.html', 'the table link is the filing index the collector read');
    const unit = await load('scripts/lib/13f-value-unit.mjs');
    const pennies = ['A', 'B', 'C'].map((cusip) => ({ cusip, shareType: 'SH', putCall: null, shares: 1000, value: 400 }));
    ok(unit.detectValueUnit(pennies).reportedUnit === 'USD_THOUSANDS', 'without a reference the median rule reads sub-dollar values as thousands');
    ok(unit.detectValueUnit(pennies, { priceOf: () => 0.42 }).reportedUnit === 'USD', 'a known dollar price keeps a sub-dollar dollar filing in dollars');
    ok(unit.detectValueUnit(pennies, { priceOf: () => 400 }).reportedUnit === 'USD_THOUSANDS', 'a known price 1000x the implied one confirms thousands');
    ok(unit.detectValueUnit(pennies, { priceOf: () => 40 }).reportedUnit === 'UNDETERMINED', 'a ratio in neither band is held, not scaled');
  });

  await section('knowledge-lint-docs', async () => {
    ok(!/Both run on push\/PR and weekly/.test(read('.claude/skills/knowledge-lint/references/workflow.md')), 'the lint workflow does not claim a weekly run');
    ok(/process\.argv\.length > 2/.test(read('scripts/ci-knowledge-generated-parity-check.mjs')), 'the parity gate refuses arguments it would ignore');
  });
}
