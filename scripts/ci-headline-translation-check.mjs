#!/usr/bin/env node
// Headline translation belongs to the producers. Every headline a screen shows —
// 뉴스 and 시간대별 시황 (data.json news, newsIntraday, marketTimeline), 오늘의 핵심 and 브리핑 (market-day.json headline
// facts), 실적 요약 (event-briefs.json headline) — is Korean in the artifact, or its original carries titleKoFailed.
//   1. translateDayHeadlines on fixtures: reuse, the free path, the failure mark, and no paid fallback.
//   2. buildDayAccount passes over a report with no Korean title.
//   3. The published artifacts hold no unmarked English headline. market-day.json is held to it once a run of this
//      producer has written its headlineTranslation receipt (the ledger before that predates the lane).
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { runSections } from './lib/gate-sections.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const load = (path) => import(pathToFileURL(join(root, path)).href);
const json = (path) => { try { return JSON.parse(readFileSync(join(root, path), 'utf8')); } catch { return null; } };
const failures = [];
const check = (label, ok, detail = '') => { if (!ok) failures.push(`${label}${detail ? ` — ${detail}` : ''}`); };
const korean = (text) => (String(text || '').match(/[가-힣]/g) || []).length >= 2;
const shown = (row) => korean(row?.title) || korean(row?.titleKo) || row?.titleKoFailed === true;
const report = () => {
  const failed = failures.splice(0);
  if (!failed.length) return;
  console.error(`[headline-translation] ${failed.length} failure(s):\n- ${failed.join('\n- ')}`);
  process.exit(1);
};

// 1 and 2 test code on fixtures; 3 validates the published artifacts and also runs in a data run.
await runSections('headline-translation', [
['producer-lane', async () => {
const { translateDayHeadlines } = await load('scripts/build-market-day.mjs');
// v59.74 (site QA 11/7): feed tails (' : Finance : JKN', ' | Reuters') are not sent for translation; a lowercase clause after
// a colon is part of the headline.
{
  const { headlineForTranslation } = await load('scripts/producer/market-narrative.mjs');
  check('v59.74 feed tails are cut before translation, headline clauses are kept',
    headlineForTranslation('Gold hits 2-week high; market eyes Fed policy : Finance : JKN') === 'Gold hits 2-week high; market eyes Fed policy'
    && headlineForTranslation('Stocks fall | Fox Business') === 'Stocks fall'
    && headlineForTranslation('Fed holds : what it means for rates') === 'Fed holds : what it means for rates'
    && headlineForTranslation('Exclusive | Major Investors Are Skeptical') === 'Exclusive | Major Investors Are Skeptical');
}
// v60.85: one judge for both producers (market-narrative.mjs judgeKoreanTitle; fetch-data.mjs and build-market-day.mjs
// mark titleKoFailed by it). Each rule has its case; a Korean outlet's 美/證 abbreviation is not another script (four
// stored Korean titles were marked failed for it).
{
  const { judgeKoreanTitle, isFaithfulKoreanTitle } = await load('scripts/producer/market-narrative.mjs');
  const cases = [
    ['삼성전자 PBR 1배·美 공포지수 정점…DB증권 “증시 반등 여지”', '', 'source-korean'],
    ['KB證 “11월 반도체 수출 사상 최대”', '', 'source-korean'],
    ['Nvidia stock rises', '', 'missing'],
    ['Nvidia stock rises', '엔 stock', 'few-hangul'],
    ['Nvidia stock rises', '엔비디아 株価 상승', 'other-script'],
    ['Sources say Fed will hold', '소식통은 말하다 연준 동결', 'unfinished-verb'],
    ['Treasury haven demand rises', '재정 예금 안정성 수요 증가', 'market-term'],
    ['Bessent dismisses AI bubble fears', '베선트, AI 버블 우려 bác함', 'accented-word'],
    ['Anthropic and Nscale in talks', '인간형 AI와 엔스케일 협상', 'company-name'],
    ['Firms plan multibillion-dollar deal', '기업들, 수천억 달러 규모 거래 계획', 'scaled-amount'],
    ['Anthropic raises $45 billion', '앤트로픽, 4,500억 달러 조달', 'amount-mismatch'],
    ['Anthropic raises $45 billion', '앤트로픽, 450억 달러 조달', 'translated'],
    // Live audit 2026-12-06: a surname alone became another real person's full name, and job losses became an increase.
    ['Nvidia\'s 10-Q delay adds to investor anxiety over Huang testimony', '엔비디아 10-Q 지연, 황정음 증언에 투자자 불안', 'person-name'],
    ['Nvidia CEO Huang told House lawmakers he couldn’t recall key details about Megaspeed, closed-hearing transcripts show', '엔비디아 CEO 황정음, 의회 청문회서 메가스피드 관련 내용 기억 못해', 'person-name'],
    ['Nvidia CEO Huang told House lawmakers he couldn’t recall key details about Megaspeed, closed-hearing transcripts show', '엔비디아 CEO 황, 의회 청문회서 메가스피드 관련 내용 기억 못해', 'translated'],
    ['Nvidia’s Huang to Be Pressed by Congress on Chinese Spying Risks', '엔비디아 황대표, 중국 스파이 위험성에 대해 의회에서 압박받고 있다', 'translated'],
    ['Lee Jae-myung meets Nvidia chief', '이재명, 엔비디아 대표와 회동', 'translated'],
    ['US suffers surprise job losses in November, but labor market not unraveling', '예상 외의 실업자 증가', 'direction-flip'],
    ['US suffers surprise job losses in November, but labor market not unraveling', '미국 11월 예상 밖 일자리 감소, 고용 시장 붕괴는 아냐', 'translated'],
    ['Wells Fargo CEO says US consumers remain strong, sees pickup in lower-income spending', '웰스 파고 CEO, 미국 소비자 강세 유지, 저소득층 지출 증가 전망', 'translated'],
    ['Stocks fall as yields rise', '금리 상승에 주가 하락', 'translated']
  ];
  const wrong = cases.map(([title, ko, reason]) => [title, judgeKoreanTitle(title, ko).reason, reason]).filter(([, got, want]) => got !== want);
  check('v60.85 judgeKoreanTitle names each rule', !wrong.length, JSON.stringify(wrong));
  check('v60.85 isFaithfulKoreanTitle is the judge on the translation', isFaithfulKoreanTitle('Anthropic raises $45 billion', '앤트로픽, 450억 달러 조달') && !isFaithfulKoreanTitle('Anthropic raises $45 billion', '앤트로픽, 4,500억 달러 조달'));
  for (const file of ['scripts/fetch-data.mjs', 'scripts/build-market-day.mjs']) {
    check(`v60.85 ${file} marks titleKoFailed by judgeKoreanTitle`, /judgeKoreanTitle\(/.test(readFileSync(join(root, file), 'utf8')));
  }
}
{
  const { translateHeadlines } = await load('scripts/producer/market-narrative.mjs');
  const items = Array.from({ length: 3 }, () => ({ title: 'Stocks fall as yields rise' }));
  let sent = [], paid = 0;
  const receipt = await translateHeadlines(items, {
    translate: async titles => { sent.push(...titles); return null; },
    request: async () => { paid++; return { text: '["금리 상승에 주가 하락"]' }; },
  });
  check('duplicate feed titles use one free slot and one fallback slot', sent.length === 1 && paid === 1 &&
    items.every(item => item.titleKo === '금리 상승에 주가 하락') && receipt.reused === 2);
  const many = Array.from({ length: 35 }, (_, i) => ({ title: 'Stocks rise ' + i }));
  sent = [];
  await translateHeadlines(many, {
    translate: async titles => {
      sent.push(...titles);
      return { translations: titles.map(t => t.endsWith(' 0') ? '' : '미국 증시 상승 ' + t.split(' ').at(-1)) };
    },
  });
  check('later free batches do not retry rejected rows', sent.length === 35 && new Set(sent).size === 35);
}
const { buildDayAccount } = await load('src/domain/briefing/day-account.js');

// ── 1. The producer lane.
const headline = (id, title, extra = {}) => ({ id: `headline:${id}`, kind: 'headline', title, ...extra });
const day = { facts: [headline('a', 'Nvidia stock rises on data center demand'), headline('b', 'Micron leads chip stocks rebound'),
  headline('c', '엔비디아 실적 발표'), headline('d', 'Old story already translated'), headline('e', 'Untranslatable line here')] };
const previous = { facts: [headline('d', 'Old story already translated', { titleKo: '이미 번역된 기사' })] };
let calls = 0; let asked = [];
const translate = async (titles) => { calls += 1; asked = titles; return { translations: titles.map((title) => (title.startsWith('Untranslatable') ? 'Untranslatable' : title.startsWith('Nvidia') ? '엔비디아 주가, 데이터센터 수요에 상승' : '마이크론, 반도체주 반등 주도')), model: 'fixture' }; };
const receipt = await translateDayHeadlines(day, { previous, translate });
const byId = Object.fromEntries(day.facts.map((fact) => [fact.id, fact]));
check('v59.70 1 a Korean title is not sent', !asked.some((title) => /[가-힣]/.test(title)) && !asked.includes('Old story already translated'), JSON.stringify(asked));
check('v59.70 1 the last ledger\'s Korean title is reused', byId['headline:d'].titleKo === '이미 번역된 기사' && receipt.reused === 1, JSON.stringify(receipt));
check('v59.70 1 Workers AI titles are kept', byId['headline:a'].titleKo?.startsWith('엔비디아') && byId['headline:b'].titleKo?.startsWith('마이크론') && calls === 1);
check('v59.70 1 a rejected title keeps its original and is marked titleKoFailed', !byId['headline:e'].titleKo && byId['headline:e'].titleKoFailed === true && receipt.failed === 1, JSON.stringify(byId['headline:e']));
check('v59.70 1 a Korean or translated headline carries no failure mark', ['a', 'b', 'c', 'd'].every((id) => !byId[`headline:${id}`].titleKoFailed));
const offline = { facts: [headline('x', 'Fed holds rates steady')] };
const offReceipt = await translateDayHeadlines(offline, { translate: async () => ({ translations: null, reason: 'shared-ai-not-configured' }) });
check('v59.70 1 no translation path: the title is marked, nothing paid is called', offline.facts[0].titleKoFailed === true && offReceipt.failed === 1 && !offline.facts[0].titleKo, JSON.stringify(offReceipt));

// ── 2. The account passes over an English report.
const date = '2026-11-03';
const facts = [
  { id: 'stock:AAA:2026-11-03', kind: 'stock-move', subjects: ['AAA'], label: 'Alpha', date, change: -8, rank: 'lead', materiality: 90, explainedBy: ['headline:ko', 'headline:en'] },
  { id: 'headline:en', kind: 'headline', title: 'Alpha shares fall on weak guidance', titleKoFailed: true, subjects: ['AAA'], at: `${date}T15:00:00Z`, date, rank: 'major', materiality: 60 },
  { id: 'headline:ko', kind: 'headline', title: 'Alpha falls', titleKo: '알파 주가, 약한 전망에 하락', subjects: ['AAA'], at: `${date}T16:00:00Z`, date, rank: 'major', materiality: 50 }
];
const account = buildDayAccount({ facts, links: [], coverage: { session: date } });
const cited = (account.stories || []).flatMap((story) => story.evidence || []).map((row) => row.title);
check('v59.70 2 the day account cites the Korean report', cited.includes('알파 주가, 약한 전망에 하락'), JSON.stringify(cited));
check('v59.70 2 the day account passes over the untranslated report', !cited.some((title) => /^Alpha shares/.test(title)), JSON.stringify(cited));

// v60.26 (cross-screen, 11/18): 브리핑's 지난 24시간 showed the 11/16 movers under the page's "11/17(화) 미국 종가 기준"
// with no date, while 오늘's 오늘의 핵심 labelled the same cards "11/16 마감". One label, from the account, on both screens.
{
  const dated = buildDayAccount({ facts, links: [], sessions: { us: '2026-11-16' } });
  const read = (file) => readFileSync(join(root, file), 'utf8');
  // v60.85: 오늘의 핵심 left 오늘; 브리핑 is the one screen printing the account's label.
  const usesLabel = ['src/ui/components/briefing-day.js'].filter((file) => /account\.asOf\b/.test(read(file)));
  check('v60.26 the day account carries the one dated label 브리핑 prints', dated.asOf === '11/16 마감' && usesLabel.length === 1, JSON.stringify({ asOf: dated.asOf, usesLabel }));
}

report();
console.log('[headline-translation] OK — producer lane (reuse, free path, failure mark, no paid fallback), account passes over English');
}, 'code'],
// ── 3. The published artifacts.
['published-artifacts', async () => {
const data = json('public-data/data.json') || {};
const bundle = [['뉴스', data.news], ['시간대별 시황 (진행 중)', data.newsIntraday], ['시간대별 시황 현재', data.marketTimeline?.current?.headlines],
  ['시간대별 시황 봉인', (data.marketTimeline?.slots || []).flatMap((slot) => slot?.headlines || [])]];
for (const [name, rows] of bundle) {
  const bad = (Array.isArray(rows) ? rows : []).filter((row) => row?.title && !shown(row));
  check(`v59.70 3 ${name}: every headline is Korean or marked titleKoFailed`, !bad.length, bad.slice(0, 3).map((row) => row.title.slice(0, 60)).join(' | '));
}
const ledger = json('public-data/market-day.json');
let ledgerNote = 'market-day.json missing';
if (ledger?.headlineTranslation) {
  const bad = (ledger.facts || []).filter((fact) => fact.kind === 'headline' && !shown(fact));
  check('v59.70 3 오늘의 핵심·브리핑 (market-day): every headline is Korean or marked titleKoFailed', !bad.length, bad.slice(0, 3).map((fact) => fact.title.slice(0, 60)).join(' | '));
  ledgerNote = `market-day ${ledger.headlineTranslation.failed ?? '?'} marked`;
} else if (ledger) ledgerNote = 'market-day.json predates the translation lane (held to it from the first run that writes headlineTranslation)';
const briefs = json('public-data/event-briefs.json');
const badBriefs = (briefs?.briefs || []).filter((brief) => brief.headline && !korean(brief.headline));
check('v59.70 3 실적 요약: every brief headline is Korean', !badBriefs.length, badBriefs.slice(0, 3).map((brief) => `${brief.symbol}: ${brief.headline}`).join(' | '));

report();
console.log(`[headline-translation] OK — artifacts clean; ${ledgerNote}`);
}, 'data'],
]);
