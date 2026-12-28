// Server news backstop split out of scripts/fetch-data.mjs: the KST 08:00 completed-24h cycle, feed list,
// source-tier/impact scoring, same-event dedupe and topic caps, intraday selection, and per-ticker memo selection.
// Scoring and selection are pure (unit-testable without the producer); fetchNews/fetchTickerNewsItems do the RSS I/O.
// fetch-data.mjs imports and re-exports them.
import { reportIsUnconfirmed } from '../../src/domain/news/report-verification.js';
import { isQuestionHeadline, isListicleHeadline } from '../../src/domain/news/headline-form.js';
import { headlineEventKind, isCompanyEventKind, isViewHeadline } from '../../src/domain/news/headline-event.js';
import { AI_LEADERS, AI_INDUSTRY_RE, AI_LEADER_QUERY, aiLeadersNamedIn } from '../../src/domain/news/ai-leaders.js';
import { UP_WORDS, DOWN_WORDS } from '../../src/domain/news/direction-words.js';
import { round } from './producer-math.mjs';
import { readNumber } from '../../src/domain/shared/number.js';
import { _fetchRss, _fetchRssWithRetry } from './producer-http.mjs';
import { newsArticleKey, issuerNameMentioned, isNewsRevisionRow, NEWS_INTRADAY_MAX } from '../../src/domain/news/stories.js';

// ── WO-6 (ops): 서버측 뉴스 백스톱 (브라우저 CORS 프록시 전멸 대비) ──
// 왜: 클라이언트 뉴스는 제3자 프록시(allorigins 등, 자주 죽음)에 의존. 서버(Actions)는 CORS가
//     없으므로 안정적으로 RSS를 받아 data.json.news로 떨군다. 클라이언트는 자체 뉴스가 비었을
//     때만 이걸 폴백으로 렌더(작동 중이면 손대지 않음 — additive). Google News RSS는 서버 fetch에
//     안정적이고 <source> 태그로 실제 매체명을 준다.
function _googleNewsSearchUrl(query, hl = 'en-US', gl = 'US', ceid = 'US:en') {
  return 'https://news.google.com/rss/search?q=' + encodeURIComponent(query) + '&hl=' + hl + '&gl=' + gl + '&ceid=' + ceid;
}

const NEWS_CYCLE_POLICY = 'kst-0800-completed-24h';
const NEWS_CYCLE_CUTOFF_HOUR_KST = 8;
const KST_OFFSET_MS = 9 * 3600000;
const DAY_MS = 24 * 3600000;
export const MINIMUM_CURRENT_NEWS = 10;

export function deriveCyclePublication({
  marketSnapshotPublished = false,
  quoteCount = 0,
  requiredQuoteCount = 0,
  newsCount = 0,
  minimumNewsCount = MINIMUM_CURRENT_NEWS,
  historyUpdated = false
} = {}) {
  const blockers = [];
  if (marketSnapshotPublished !== true) blockers.push('market-snapshot-not-published');
  if (!(Number(requiredQuoteCount) > 0 && Number(quoteCount) >= Number(requiredQuoteCount))) blockers.push('quote-coverage-incomplete');
  if (!(Number(newsCount) >= Number(minimumNewsCount))) blockers.push('current-news-below-minimum');
  if (historyUpdated !== true) blockers.push('history-update-incomplete');
  return Object.freeze({
    complete: blockers.length === 0,
    status: blockers.length === 0 ? 'PUBLISHED' : 'DEGRADED',
    blockers: Object.freeze(blockers),
    components: Object.freeze({
      marketSnapshotPublished: marketSnapshotPublished === true,
      quoteCount: Number(quoteCount) || 0,
      requiredQuoteCount: Number(requiredQuoteCount) || 0,
      newsCount: Number(newsCount) || 0,
      minimumNewsCount: Number(minimumNewsCount) || MINIMUM_CURRENT_NEWS,
      historyUpdated: historyUpdated === true
    })
  });
}

function _fmtKstCycleDate(ms) {
  return new Date(ms + KST_OFFSET_MS).toISOString().slice(0, 10);
}

export function getKst0800NewsCycle(nowMs = Date.now()) {
  const kstNow = new Date(nowMs + KST_OFFSET_MS);
  const y = kstNow.getUTCFullYear();
  const m = kstNow.getUTCMonth();
  const d = kstNow.getUTCDate();
  let endMs = Date.UTC(y, m, d, NEWS_CYCLE_CUTOFF_HOUR_KST, 0, 0, 0) - KST_OFFSET_MS;
  if (nowMs < endMs) endMs -= DAY_MS;
  const startMs = endMs - DAY_MS;
  return {
    policy: NEWS_CYCLE_POLICY,
    cutoffHourKst: NEWS_CYCLE_CUTOFF_HOUR_KST,
    startMs,
    endMs,
    start: new Date(startMs).toISOString(),
    end: new Date(endMs).toISOString(),
    label: `${_fmtKstCycleDate(startMs)} 08:00 KST ~ ${_fmtKstCycleDate(endMs)} 08:00 KST`,
    nextRefresh: new Date(endMs + DAY_MS).toISOString(),
  };
}

export const NEWS_FEEDS = [
  // The original query (twelve AND-ed words) returned no item in 68 runs since 10/19. The market's own
  // move explainers ("Stocks climb as SpaceX results reignite AI trade", "Markets Wrap") are what the reading needs first.
  { query: '"stocks rally" OR "stocks fall" OR "stocks surge" OR "stocks slide" OR "market selloff" OR "markets wrap" OR "stock market today" when:2d', source: 'Google News - Market movers', topic: 'macro', country: 'us', tier: 1 },
  // 2026-10-19 data audit: the "Market movers" query names Reuters/Bloomberg/CNBC as words, which matches any outlet
  // quoting them; wire and tier-1 publishers held 3-6 of 32-40 slots across 10/16-10/19. This feed restricts the
  // publisher itself, so the bundle's tier-1 share no longer depends on aggregators reposting the wires.
  { query: '(stocks OR markets OR Fed OR Treasury OR oil OR earnings OR chips) (site:reuters.com OR site:apnews.com OR site:cnbc.com OR site:ft.com OR site:wsj.com OR site:bloomberg.com) when:2d', source: 'Google News - Wires', topic: 'macro', country: 'us', tier: 1 },
  { query: 'stock market OR S&P 500 OR Nasdaq OR Federal Reserve OR Treasury yield OR inflation when:2d', source: 'Google News - US markets', topic: 'macro', country: 'us', tier: 2 },
  { query: 'Nvidia OR Micron OR semiconductor OR AI stocks OR data center OR earnings guidance when:2d', source: 'Google News - AI/Semis', topic: 'semi', country: 'us', tier: 2 },
  { query: 'Iran OR Hormuz OR Red Sea OR oil prices OR geopolitics OR airstrikes OR "military strike" OR sanctions when:2d', source: 'Google News - Geopolitics/Energy', topic: 'geo', country: 'global', tier: 1 },
  { query: 'dollar OR yen OR Treasury yields OR bond market OR credit spreads OR gold when:2d', source: 'Google News - FX/Bonds', topic: 'fxbond', country: 'global', tier: 1 },
  // Unquoted multi-word terms are AND-ed across the ORs ("corporate (bonds OR credit) spreads ..."): on 2026-12-01 the
  // old query returned 3 items in 48 h and the watchdog reported the feed dead for 72 h; quoted phrases returned 54.
  { query: '"corporate bonds" OR "credit spreads" OR "high-yield bonds" OR "junk bonds" OR "investment-grade bonds" OR "bond sale" OR "rating downgrade" OR "data center financing" OR "AI capex" when:2d', source: 'Google News - Credit/Funding', topic: 'credit', country: 'global', tier: 1 },
  { query: 'upgrade OR downgrade OR price target OR analyst rating OR earnings guidance stock when:2d', source: 'Google News - Analyst/Earnings', topic: 'analyst', country: 'us', tier: 2 },
  { query: '"Cerebras Systems" OR "Ondas Inc" OR "Nebius Group" OR "NuScale Power" OR "Arm Holdings" OR "Coherent Corp" OR "Alphabet Inc" when:2d', source: 'Google News - US companies', topic: 'equity', country: 'us', tier: 2 },
  // The ko/KR edition was queried with English terms and returned no in-cycle items.
  { query: '코스피 OR 코스닥 OR 삼성전자 OR SK하이닉스 OR 외국인 순매수 OR 원달러 환율 when:2d', source: 'Google News - Korea markets', topic: 'korea', country: 'kr', tier: 2 },
  // Google News indexed no Korean article after 08:00 KST by 09:56 on a -6% KOSPI morning. The
  // wire's own market feed (newest first, minutes old) is read on the same refresh cadence; no per-user request.
  // v60.65: the feed lists about 100 items a day newest first, and the default read of 40 covered only the last few
  // hours, so by the evening few of them fell inside the closed 08:00 cycle (12 of 40 in window on 11/27).
  { url: 'https://www.yna.co.kr/rss/market.xml', source: '연합뉴스', topic: 'korea', country: 'kr', tier: 2, limit: 120 },
  // v60.65 Korean lane: 6-8 of 14 seats were filled and every row was a KOSPI close or a won headline (two feeds, 24
  // candidates, 14 passed by the index and currency entity caps). 조선비즈's own stock feed lists two days, so it still
  // holds the closed cycle at any hour: 48 items in the cycle on 11/27, 15 past the floor (company, policy and flow
  // stories), 4 seated. Measured and left out: 이데일리 (11 in the cycle, none past the floor) and 한국경제 (50 items
  // reach back 11 hours) list too little of a closed cycle, 연합인포맥스 dates carry no time zone, 매일경제 ran
  // trader-ranking columns, 머니투데이 had no dated item in 24 h and 서울경제 answered 404.
  { url: 'https://biz.chosun.com/arc/outboundfeeds/rss/category/stock/?outputType=xml', source: '조선비즈', topic: 'korea', country: 'kr', tier: 2, limit: 100 },
  // Owner 2026-10-18 (data-pipeline review): the week of 10/13 was driven by AI-infrastructure funding (CoreWeave bonds,
  // Anthropic's rating and IPO pricing), the memory cycle (CXMT) and deleveraging, and none of it reached the bundle — the
  // nine queries above name Nvidia/Micron and oil but no AI-funding, positioning, sovereign-debt or election terms, so
  // Google's relevance ranking returned oil and gold. Two narrative feeds; their lanes (NEWS_LANES) give them room.
  { query: 'CoreWeave OR OpenAI OR Anthropic OR neocloud OR "AI bubble" OR "AI spending" OR "data center debt" OR "memory prices" OR DRAM OR CXMT when:2d', source: 'Google News - AI narrative/Memory', topic: 'semi', country: 'us', tier: 1 },
  { query: '"hedge funds" OR deleveraging OR "margin calls" OR "private credit" OR gilts OR "French bonds" OR "European debt" OR "midterm elections" when:2d', source: 'Google News - Positioning/Sovereign/Politics', topic: 'credit', country: 'global', tier: 1 },
  // Coverage pass (owner-approved, free sources only): the 476 rows published since 10/20 carried no energy,
  // crypto, healthcare or Japan/China/Europe topic — only the oil words of the geopolitics feed. One query each, one seat
  // (each topic is a lane now, NEWS_LANES), and the Federal Reserve's own press releases (official, tier 1, scored by the same rules).
  { query: '"oil prices" OR "natural gas" OR OPEC OR "energy stocks" OR "copper prices" OR "power prices" OR uranium when:2d', source: 'Google News - Energy/Commodities', topic: 'energy', country: 'global', tier: 2 },
  { query: 'bitcoin OR ethereum OR "crypto market" OR stablecoin OR "bitcoin ETF" when:2d', source: 'Google News - Crypto', topic: 'crypto', country: 'global', tier: 2 },
  { query: '"FDA approval" OR "FDA approves" OR biotech stocks OR drugmaker OR GLP-1 OR "Eli Lilly" OR "Novo Nordisk" when:2d', source: 'Google News - Healthcare/Biotech', topic: 'healthcare', country: 'us', tier: 2 },
  { query: '"Bank of Japan" OR "BOJ rate" OR Nikkei OR "European Central Bank" OR "Stoxx 600" OR "China stocks" OR "Hang Seng" OR PBOC when:2d', source: 'Google News - Japan/China/Europe', topic: 'macro', country: 'global', tier: 1 },
  // The $115B Marvell-Lumentum all-stock deal (11/2) reached no screen. No feed asked for
  // corporate actions and no rule scored acquire/merger, so a deal headline could only win a seat as generic market news.
  // The election-sector trade (solar and healthcare names moving on midterm odds) had the same gap. One seat each.
  { query: 'acquire OR acquisition OR merger OR "all-stock deal" OR takeover OR buyout billion when:2d', source: 'Google News - Deals/M&A', topic: 'equity', country: 'us', tier: 1 },
  { query: '(midterm OR election OR Democrats OR Republicans) (solar OR "clean energy" OR healthcare OR insurers OR drugmakers OR defense OR banks) stocks when:2d', source: 'Google News - Election sectors', topic: 'equity', country: 'us', tier: 2 },
  // v60.62 company lane: 9 of 50 ledger headlines named a company (6 companies) and the one analyst/earnings feed placed
  // none on 11/26. Results and the price reaction to them are asked directly; a read-only run of these two queries
  // returned 82 events the other feeds did not have, and the banks query 34 (Reuters and Bloomberg among them).
  { query: 'earnings OR "quarterly results" OR "raises guidance" OR "cuts guidance" OR "profit warning" stock when:2d', source: 'Google News - Company results', topic: 'earnings', country: 'us', tier: 2 },
  { query: '(shares OR stock) (jumps OR plunges OR soars OR tumbles) after (earnings OR results OR forecast) when:2d', source: 'Google News - Results reactions', topic: 'earnings', country: 'us', tier: 2 },
  { query: 'banks OR JPMorgan OR "Goldman Sachs" OR "Bank of America" OR "regional banks" OR insurers (shares OR earnings OR stocks) when:2d', source: 'Google News - Banks/Financials', topic: 'macro', country: 'us', tier: 2 }, // a general feed since v60.65: its rows are filed by headline (the financials rule); as a topical feed it filed a European index wrap and a 401(k) column as 금융
  // v60.63 wires by subject: on 11/27 six publisher-restricted queries returned about 110 events the feeds above did not
  // have, every one from a wire or major outlet, while ratings, issuance and software asked of any publisher returned
  // trade sites (0 of 29, 5 of 21, 8 of 45 from a known outlet) and six official feeds (ECB, BLS, BEA, SEC, BoJ, BoE)
  // one item between them. Google returns up to 100 rows a query and matches the words loosely, so these are general
  // feeds (newsHeadlineTopic decides each row's topic) read to the full 100.
  ...[
    ['Chips/AI', 'Nvidia OR chip OR chips OR semiconductor OR "data center" OR OpenAI OR AI'],
    ['Companies', 'shares OR earnings OR results OR guidance OR profit OR forecast'],
    ['Energy/Commodities', 'oil OR gas OR OPEC OR LNG OR copper OR gold OR crude'],
    ['Banks', 'banks OR bank OR JPMorgan OR Goldman OR insurers OR lenders OR "Morgan Stanley"'],
    ['Credit/Bonds', 'bonds OR credit OR "bond sale" OR downgrade OR Moody\'s OR "private credit" OR yields OR loans OR debt'],
    ['Economy/Policy', 'economy OR jobs OR inflation OR "central bank" OR tariffs OR GDP OR "interest rates"'],
    ['Inflation previews', '("consumer price index" OR CPI OR "core inflation") (preview OR forecast OR consensus OR expected)'],
    ['Fiscal/Trade/Regulation', '("government shutdown" OR "government funding" OR "debt ceiling" OR "tariff ruling" OR "trade talks" OR "export controls" OR "antitrust ruling" OR "defense spending")'],
    ['Crypto', 'bitcoin OR crypto OR stablecoin OR ether'],
    // v60.85 (owner 2026-12-03): the AI set by name (src/domain/news/ai-leaders.js). On 12/3 the chips query returned
    // the Muse, Amodei and encryption stories 2/2/6 times and this one 0/6/15, plus Apple's Siri deals and Amazon's Ergo.
    ['AI labs/Big Tech', AI_LEADER_QUERY],
    // The US permitting and grid bill (House 12/1) behind Korean power-equipment strength on 12/3: no feed asked for the grid.
    ['Power/Grid', '"power grid" OR grid OR transmission OR permitting OR utilities OR electricity OR transformers'],
  ].map(([name, words]) => ({ query: `(${words}) (site:reuters.com OR site:bloomberg.com OR site:cnbc.com OR site:ft.com OR site:wsj.com OR site:apnews.com) when:2d`,
    source: `Google News - Wires: ${name}`, topic: 'macro', country: 'us', tier: 1, limit: 100 })),
  // The AI set asked of any publisher, one query per member: the labs announce on their own sites and in the tech press
  // (DeepMind's CellGemma, the Altman–Brockman essay and the OpenRouter usage figures had no wire story on 12/1-12/3), and
  // one query naming all of them returned 100 rows of a few members (CellGemma 0, Siri deals 0; per member 2 and 1).
  // Tier-3 publishers still need two subjects and hold at most a third of a lane.
  // General feeds (topic 'macro'): each row is filed by its headline (newsHeadlineTopic), so a Seoul apartment listing that
  // names Microsoft is not an AI story because the Microsoft query returned it.
  ...AI_LEADERS.filter((member) => member.query).map((member) => ({ query: `${member.query} when:2d`, source: `Google News - AI set: ${member.id}`, topic: 'macro', country: 'us', tier: 2, limit: 100 })),
  // The Journal's own markets feed (free, about 20 items a day, 10 the queries above did not return on 11/27).
  { url: 'https://feeds.content.dowjones.io/public/rss/RSSMarketsMain', source: 'WSJ', topic: 'macro', country: 'us', tier: 1, limit: 100 },
  // An official publisher's own feed goes quiet for days (10/29 FOMC → nothing until after the weekend), which is
  // not a dead feed. quietMaxHours lets the 72h dead-feed gate wait that long while the feed still answers with items.
  // 192h was a guess; the feed's own 9/18-11/05 history has a 291h gap (10/16 -> 10/28), so 14 days.
  { url: 'https://www.federalreserve.gov/feeds/press_all.xml', source: 'Federal Reserve', topic: 'macro', country: 'us', tier: 1, quietMaxHours: 336 },
].map(feed => feed.url ? feed : ({ ...feed, url: _googleNewsSearchUrl(feed.query, feed.country === 'kr' ? 'ko' : 'en-US', feed.country === 'kr' ? 'KR' : 'US', feed.country === 'kr' ? 'KR:ko' : 'US:en') }));

const SERVER_NEWS_PRIORITY_RULES = [
  { label: 'macro-rates', points: 14, re: /\b(fed|fomc|powell|rate cuts?|rate hikes?|(?:raises?|cuts?|holds?|lifts?|hikes?) (?:interest )?rates|interest rates?|central banks?|inflation|cpi|ppi|pce|gdp|(?:growth|economic) (?:outlook|forecast)|payrolls?|jobs report|recession|soft landing|treasury yield|bond yield)\b/i },
  { label: 'geopolitics-energy', points: 14, re: /\b(iran|hormuz|red sea|israel|lebanon|ukraine|sanction|tariff|export control|oil prices?|wti|brent|lng|opec|air\s?strikes?|military strikes?|missile attacks?|attacks? on (?:cuba|taiwan|venezuela)|cuba strike)\b|공습|폭격|군사\s*타격|미사일\s*공격/i },
  { label: 'ai-semis', points: 13, re: /\b(nvidia|nvda|semiconductor|chip|hbm|dram|sk hynix|samsung electronics|tsmc|asml|blackwell|rubin|data center|ai infrastructure)\b/i },
  { label: 'credit-funding', points: 12, re: /\b(lqd|hyg|oas|credit spreads?|corporate bonds?|investment grade|high yield|rating downgrade|debt financing|funding costs?|capex funding|project finance|data center financing|private credit|junk|defaults?)\b/i },
  // The narratives that moved the AI complex that week matched no rule, so a headline such as
  // "Anthropic IPO valuation cut" scored topicHits 0 and was dropped by the floor below before ranking.
  { label: 'ai-narrative-funding', points: 13, re: /\b(coreweave|crwv|nebius|neoclouds?|openai|anthropic|ai bubble|ai spending|ai capex|ai trade|hyperscalers?|data cent(?:er|re) (?:debt|bonds?|financing)|gpu[- ]backed)\b/i },
  // v60.85: the AI industry itself — a lab, a model or assistant, an AI product (src/domain/news/ai-leaders.js). "Google
  // DeepMind launches lightweight CellGemma model" and "Amazon releases its first open-weight model, Ergo" matched no subject.
  { label: 'ai-industry', points: 13, re: AI_INDUSTRY_RE },
  // v60.85: the grid and its permitting (the 12/1 House bill), the US side of the Korean power-equipment trade.
  { label: 'power-grid', points: 10, re: /\b(power grids?|electric(?:ity)? grids?|grid (?:bill|upgrades?|investment|operators?|connections?|reliability)|transmission (?:lines?|bill|projects?|capacity)|permitting (?:bill|reform|overhaul)|transformers? (?:shortage|demand|makers?)|electricity demand|data cent(?:er|re)s? (?:power|electricity))\b/i },
  { label: 'memory-cycle', points: 12, re: /\b(memory (?:chips?|prices?|makers?|stocks?)|dram|nand|micron|sandisk|cxmt|ymtc|kioxia)\b/i },
  { label: 'deleveraging-positioning', points: 12, re: /\b(deleverag\w*|hedge funds?|margin calls?|forced selling|liquidations?|unwind(?:s|ing)?|crowded trades?|short squeeze|momentum (?:crash|unwind)|risk parity)\b/i },
  { label: 'sovereign-fiscal', points: 10, re: /\b(gilts?|bunds?|jgbs?|sovereign debt|fiscal deficit|debt crisis|bond vigilantes|term premium|(?:french|european|italian|japanese) (?:debt|bonds?))\b/i },
  { label: 'politics-elections', points: 8, re: /\b(midterms?|midterm elections?|government shutdown|debt ceiling)\b/i },
  // A corporate action reprices both sides and its chain (MRVL-LITE moved optical names 8-19% on 11/2).
  { label: 'corporate-action', points: 12, re: /\b(acquir(?:e|es|ed|ing)|acquisition|merger|takeover|buyout|all-stock|tender offer|spin-?off)\b/i },
  // v60.65: a bank's results are a financials story (금융 lane), ahead of the earnings rule on a tie. A bank named as the
  // author of a call ("Goldman says…", "JPMorgan raises target") is not the subject, and "central banks" are macro.
  { label: 'financials', points: 10, re: /\b(?:(?<!central )banks|lenders|insurers|regional banks?|bank (?:stocks?|shares|earnings|profits?|results)|(?<!\b(?:by|at|from) )(?:jpmorgan|goldman sachs|morgan stanley|citigroup|wells fargo|bank of america|ubs|hsbc|barclays|deutsche bank|blackrock)(?!['’]s? (?:strategists?|analysts?|economists?)| (?:says|sees|expects|raises|cuts|lifts|upgrades|downgrades|predicts|forecasts|warns|strategists?|analysts?|economists?)))\b/i },
  // v60.65: bare "outlook" and "to upgrade" filed "South Korea's central bank raises rates, upgrades 2027 growth
  // outlook" as 실적 and "Britain signs £8 billion deal to upgrade submarine facilities" as an analyst action (11/27).
  { label: 'earnings-guidance', points: 10, re: /\b(earnings|revenue|eps|guidance|(?:profit|sales|revenue|full-year|annual|quarterly) (?:outlook|forecast)|outlook (?:cut|raised|lifted|lowered)|margins?(?! for error| calls?)|buyback|dividend|preannounces?)\b/i },
  { label: 'analyst-action', points: 8, re: /\b((?<!to )upgrade|downgrade|price target|(?<!(?:approval|economic|popularity|favorability) )rating|initiates|overweight|underweight|buy rating|sell rating)\b/i },
  // Coverage pass (476 published rows since 10/20): `won` matched "won't" 3 of 3 times, `rating` an approval or
  // economic rating 2 of 5, `margin` "margin for error" 2 of 6.
  { label: 'fx-bonds-commodities', points: 8, re: /\b(dollar|yen|euro|yuan|won(?!['’]t)|dxy|forex|gold|copper|credit spread|yield curve)\b/i },
  // Broad market vocabulary — counts toward the topic floor with a small weight so 'Nasdaq hits new high,
  // 10-year yield tops 5.3%' or 'global bond sell-off' are not dropped as off-topic.
  { label: 'market-general', points: 4, re: /\b(stocks?|stock market|wall street|equities|s&p 500|nasdaq|dow jones|russell 2000|yields?|bonds?|10-year|30-year|treasur(?:y|ies)|oil|crude|commodit(?:y|ies)|futures|markets?)\b/i },
  // Coverage pass: the topics the new feeds bring (a feed's topic is not evidence; the headline is).
  { label: 'energy-commodities', points: 8, re: /\b(natural gas|energy stocks?|power prices?|electricity prices?|uranium|coal|copper prices?|refin(?:ery|ers|ing) margins?)\b/i },
  { label: 'crypto', points: 6, re: /\b(bitcoin|btc|ether(?:eum)?|crypto(?:currenc(?:y|ies))?|stablecoins?|spot (?:bitcoin|ether) etfs?|coinbase|microstrategy)\b/i },
  { label: 'healthcare-biotech', points: 6, re: /\b(fda|biotech|pharma(?:ceuticals?)?|drugmakers?|glp-1|obesity (?:drug|pill)s?|weight[- ]loss drugs?|clinical trials?|eli lilly|lilly|novo nordisk)\b/i },
  { label: 'global-markets', points: 8, re: /\b(boj|bank of japan|ecb|european central bank|pboc|nikkei|topix|hang seng|shanghai composite|csi 300|stoxx(?: 600)?|dax|ftse|cac 40|china stimulus|jgb yields?)\b/i },
  { label: 'mega-cap', points: 8, re: /\b(aapl|apple|msft|microsoft|nvda|nvidia|amzn|amazon|meta|tesla|tsla|googl|google|avgo|broadcom|amd|oracle|orcl|jpm|exxon|xom)\b/i },
];

// 2026-10-13 news audit N13: "Adding Nvidia … is How Fortunes Are Made" and the same promise-of-wealth family.
const SERVER_NEWS_CLICKBAIT_RE = /\b(next nvidia|next tesla|must buy|guaranteed return|millionaire|hidden gem|penny stock|to the moon|won't believe|don't miss|best stocks? to buy now|fortunes? (?:are|is|was|were|could be|can be|will be) made|make you (?:rich|a fortune)|life[- ]changing (?:money|wealth|returns?)|generational wealth|set (?:you )?up for life|retire (?:rich|early|a millionaire)|turn \$?[\d,]+ into|just changed everything|changes everything)\b/i;
// 2026-10-19 data audit: video-farm reposts ("BE Stock Just Changed EVERYTHING … (rMCZTrTnh0)") end in an 11-char video id.
const SERVER_NEWS_VIDEO_REPOST_RE = /\([A-Za-z0-9_-]{10,11}\)\s*$/;
// Rumours stay labelled as rumours; a matching headline keeps its -8 and is published with verification
// 'unconfirmed' so the reader and the model see it. One shared rule for every producer and screen.
export function newsHeadlineUnverified(text) {
  return reportIsUnconfirmed(text);
}
// v60.85: the AI set's own newsrooms are the primary source of its launches and statements (blog.google announced
// CellGemma on 12/1); Google News labels them by host.
const SERVER_NEWS_TIER1_SOURCE_RE = /\b(Reuters|Bloomberg|Associated Press|AP News|Financial Times|Wall Street Journal|WSJ|CNBC|Federal Reserve|blog\.google|openai\.com|anthropic\.com|aboutamazon\.com|nvidianews\.nvidia\.com|news\.microsoft\.com|about\.fb\.com)\b/i; // The Fed's own press-release feed is official
// The Korean-edition feed labels these same tier-2 publishers in Korean (연합뉴스 = Yonhap), which `\b` never
// matches around Hangul, so a Yonhap headline ranked as tier 3. Same publishers, their Korean labels — not new sources.
// v57.69 (2026-10-15 crash audit): the intraday slot admits tier 1-2 only, and every Korean economic daily ranked
// tier 3 — on a -6% KOSPI morning the slot held one US headline. The national economic dailies, wire services and
// broadcasters are tier 2 (as MarketWatch/Barron's are); regional and single-topic outlets stay tier 3.
// v60.85: the tech press of record for the AI labs (the Cursor → Grok Build rename and the Altman essay reached no wire).
const SERVER_NEWS_TIER2_SOURCE_RE = /\b(?:MarketWatch|Barron's|Nikkei|Yonhap|Naver|Korea JoongAng|The Korea Herald|The Hill|Yahoo Finance|Chosunbiz|TechCrunch|The Information|The Verge|WIRED|Business Insider|Axios)\b|^(?:연합뉴스|연합인포맥스|뉴스1|뉴시스|중앙일보|조선일보|동아일보|한겨레|코리아\s?헤럴드|한국경제|한경닷컴|매일경제|서울경제|머니투데이|이데일리|파이낸셜뉴스|헤럴드경제|아시아경제|조선비즈|이투데이|KBS\s?뉴스|MBC\s?뉴스|SBS\s?뉴스|YTN)$/i;
// The list missed the spellings Google News actually returns ("AD HOC NEWS") and several content farms
// that filled the 2026-10-06 cycle (TradingKey ×4, livetradingnews, BBN Times, simplywall.st).
const SERVER_NEWS_LOW_QUALITY_SOURCE_RE = /\b(Ad[- ]?hoc[- ]?news|MSN|GuruFocus|IndexBox|Pluang|Bitget|Stocktwits|TradingPedia|The Vibes|WBFF|Benzinga|Zacks|TradingKey|livetradingnews|BBN Times|simplywall\.st|Simply Wall St(?:reet)?|Telangana Today|Goodreturns|Startup Fortune|BigGo Finance|Eurasia Business News|bitcoinmagazine|GoldSilver|Motley Fool|FX Leaders|Coinpedia|Blockchain\.News|TMGM|VT Markets|Markets\.com|Admirals?|Action Forex|Moomoo|Invezz|Capital\.com|Plus500|XTB|FXOpen|Exness|AvaTrade|eToro|MarketBeat|24\/7 Wall St|Vietnam\.vn|Univest|scanx(?:\.trade)?|NextBigFuture(?:\.com)?|Press Release Distribution\w*|Unisba Media|StoneX|Quantisnow|Crypto Briefing)\b/i;
// N12: the additions after Blockchain.News are CFD-broker and trading-app marketing desks (TMGM,
// VT Markets, Markets.com, Admirals, Action Forex, Moomoo, Invezz …) and template/listicle farms (MarketBeat,
// 24/7 Wall St). Matching runs on the host-normalised source label, so "www.tmgm.com" is caught as well.
// Google News sometimes returns the publisher as a bare URL; only its host is kept as the source label.
export function newsSourceLabel(raw) {
  const text = String(raw || '').trim();
  if (!/^https?:\/\//i.test(text) && !/^www\./i.test(text)) return text;
  try { return new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`).hostname.replace(/^www\./i, ''); } catch (_) { return text; }
}
// Korean headlines matched none of the English priority rules, so every Korean item scored on source and
// recency alone. The same topics in Korean.
const KR_INDEX_MOVE_RE = /^(?=.*(?:코스피|코스닥|KOSPI|KOSDAQ))(?=.*(?:폭락|급락|폭등|급등|최대\s*낙폭|사이드카|서킷\s*브레이커|패닉|붕괴|투매|plung|crash|tumbl|\brout\b|soar|surg|circuit breaker|sidecar)).*/i;
const SERVER_NEWS_PRIORITY_RULES_KO = [
  { label: 'ko-macro-rates', points: 14, re: /(금리|기준금리|물가|인플레|연준|FOMC|파월|국채|고용지표|경기침체|한국은행|금통위)/ },
  { label: 'ko-fx', points: 10, re: /(환율|원·?달러|원화|달러|엔화|외환)/ },
  { label: 'ko-semis', points: 13, re: /(반도체|메모리|HBM|D램|낸드|파운드리|삼성전자|SK하이닉스|하이닉스|삼전닉스)/ },
  { label: 'ko-earnings', points: 10, re: /(실적|영업이익|매출|가이던스|잠정|어닝)/ },
  { label: 'ko-flows', points: 9, re: /(외국인|기관|순매수|순매도|공매도|수급|리밸런싱|만기)/ },
  { label: 'ko-market', points: 8, re: /(코스피|코스닥|증시|지수|상장|공모)/ },
  { label: 'ko-geo-trade', points: 12, re: /(관세|제재|수출통제|중동|이란|호르무즈|전쟁|대미\s*투자)/ },
  // The same narratives in Korean (the 10/18 intraday "하루 800억씩 강제 청산" headline scored as plain 지수).
  { label: 'ko-ai-narrative', points: 13, re: /(코어위브|네오클라우드|오픈\s?AI|앤트로픽|앤스로픽|AI\s*(?:버블|거품|수익성)|데이터센터\s*(?:채권|부채))/i },
  { label: 'ko-power-grid', points: 11, re: /(전력망|송전망?|변압기|전력\s?(?:설비|기기|인프라)|초고압)/ },
  { label: 'ko-deleveraging', points: 12, re: /(디레버리징|헤지\s*펀드|반대\s*매매|마진\s*콜|강제\s*(?:청산|매도)|빚투|신용\s*융자|사모\s*(?:신용|대출))/ },
  { label: 'ko-sovereign-politics', points: 9, re: /(국채\s*발작|재정\s*적자|중간\s*선거|셧다운|부채\s*한도)/ },
  // v57.87 (10/15 KOSPI -7.6% audit): the three Korean slots went to won headlines (ko-fx+10 with macro words) while
  // the index's own crash story scored only ko-market+8. A headline naming the index together with a large-move word
  // is the session's main story.
  { label: 'ko-index-move', points: 14, re: KR_INDEX_MOVE_RE }
];
// The best-scored index-move headline takes the first Korean slot; the others follow in score order.
/** The Korean slot topic a headline belongs to (one per topic inside the reserved slots), or null. */
export function krSlotTopic(title) {
  const text = String(title || '');
  if (KR_INDEX_MOVE_RE.test(text)) return 'index-move';
  if (/환율|원[·\s]?달러|원\/달러|달러\/원|USD\/KRW|\bwon\b(?!['’]t)/i.test(text)) return 'fx';
  return null;
}

export function krIndexStoryFirst(items) {
  const list = Array.isArray(items) ? items.slice() : [];
  const at = list.findIndex((it) => KR_INDEX_MOVE_RE.test(String(it?.title || '')));
  if (at > 0) list.unshift(list.splice(at, 1)[0]);
  return list;
}

function getServerNewsSourceTier(source, feedTier) {
  const src = String(source || '');
  if (SERVER_NEWS_TIER1_SOURCE_RE.test(src)) return 1;
  if (SERVER_NEWS_TIER2_SOURCE_RE.test(src)) return 2;
  if (SERVER_NEWS_LOW_QUALITY_SOURCE_RE.test(src)) return 4;
  if (!src && feedTier) return Math.max(2, feedTier);
  return 3;
}

// Codex browser audit H04: weather and baccarat posts were published as 실적/한국 news. The topic
// rules ran over "title + source + feed topic", so every item from an earnings-query feed matched /earnings/
// through its own feed label, and the floor (topicHits > 0) passed it. Topic evidence now comes from the
// headline alone; the feed's topic and the source name are not evidence that the article is about markets.
const SERVER_NEWS_OFFTOPIC_RE = /(바카라|카지노\s*게임|슬롯\s*머신|토토|승률\s*계산|베팅\s*전략|날씨|기온|한파|폭설|폭우|\bweather\b|\bsnowfall\b|\bchinook\b|winter planning|\bbaccarat\b|casino games?|sports betting|\bhoroscope\b)/i;
// Owner 2026-10-12 (뉴스 30건 vs 50건): more slots would add noise, not news. Pages that are not articles — quote
// pages, auto-generated price-target "forecasts", filing-form listings — and reposts whose headline names a month
// two or more months before the cycle are dropped before ranking.
const SERVER_NEWS_NOT_ARTICLE_RE = /(Stock Price, News, Quote|Stock Quote|Quote Price and Forecast|Quote & History|Price Target\s*[—-]\s*Prediction|Forecast\s*[—-]\s*Price Target|^Form\s+\d|\bForm 4\b|Stock Price Today|interactive stock chart|Prices? Today\s*(?:\||$)|Price Prediction (?:for )?20\d\d|charts, data and news|Prediction for Tomorrow|^Opinion\s*\||Roundup: Market Talk|^Prediction:|^Final Trade:|\b401\(k\)|\bRoth IRA\b|^\[표\]|\[사설\]|\[인터뷰\]|\[부고\]|\[인사\]|초고수|코인 모닝콜)/i; // "Crude Oil Prices Today | OilPrice.com" is a quote page
const NEWS_MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
export function serverNewsHeadlineMonthStale(headline, nowMs = Date.now()) {
  const match = String(headline || '').toLowerCase().match(/\b(january|february|march|april|june|july|august|september|october|november|december)\s+\d{1,2}\b/);
  if (!match) return false;
  const named = NEWS_MONTHS.indexOf(match[1]);
  const current = new Date(nowMs).getUTCMonth();
  // v58.71 (pipeline audit): a month three or more ahead ("Fed eyes January 27 meeting" in October) read as 9 months
  // back and was dropped; only 2-6 months back counts as a repost.
  return ((current - named + 12) % 12) >= 2 && ((current - named + 12) % 12) <= 6;
}
const SERVER_NEWS_POLITICS_MARKET_RE = /\b(stocks?|markets?|investors?|wall street|economy|economic|tax(?:es)?|spending|deficit|tariffs?|data cent(?:er|re)s?|energy|oil|fed)\b/i;

// What an item is about, not how many keywords it hits.
// - Rules that name a subject (rates, chips, a company's earnings...) count once: the strongest one scores, a second distinct
//   subject adds CROSS_SUBJECT_POINTS. Summing every hit let "Nvidia Stock Falls as Citi Trims Price Target Ahead of Earnings"
//   (analyst + chips + mega-cap + earnings + "stock") outrank the CPI-day market story on 11/10 (84 vs 59-69).
// - Broad market vocabulary (CONTEXT_RULES) is context, not a subject: it keeps an article above the topic floor but is not
//   one of the two subjects a tier-3 headline needs. "Dollar rate in Pakistan today … open market Rs279.50" passed that rule on
//   11/14 through "dollar" + "market" and took a 거시 floor seat.
// - A headline whose subject is the market as a whole moving (index, the market, yields) or that names a release scheduled
//   for its day (the macro calendar) is what explains the session, and ranks above a single-name note.
// v3 (12/1): a company event (deal, guidance, regulatory step; src/domain/news/headline-event.js) naming a mega-cap adds
// COMPANY_EVENT_POINTS and a view or buy case loses VIEW_POINTS ("Cerebras Stock Jumps 25%. A Shock Nvidia Deal…" 64 sat
// under "BlackRock turns bullish on US stocks…" 71). The page's pick adds the ledger's own weights on top (news-picks.js).
// v4 (12/3): the five 중요 뉴스 were three yield wraps, a Wall Street wrap and "RBC Earnings Miss as Capital Markets Fall
// Short" (74, a market-scope hit on a bank's division) while "Salesforce stock sinks 10% on weak earnings and revenue
// forecast" (64) and four outlets' "Bitcoin crashes below $54K" (63-70) stayed in the later list. A company event whose
// headline states its stock's own move of REACTION_MIN_PCT or more adds REACTION_POINTS (statedStockReaction), and a move
// the day ledger calls unusual (a price fact's |z| past its usual daily range) reported by ASSET_MOVE_MIN_SOURCES
// publishers adds ASSET_MOVE_POINTS to each of them (liftReportedAssetMoves) — either outranks a wrap's market-scope term.
export const NEWS_RANKING_RULE = 'subject-session-v4'; // published as meta.newsRankingRule; v2: the subject rules changed (outlook alone is no earnings subject, financials is one), so a bundle cut under v1 is not held to them
const COMPANY_EVENT_POINTS = 6;
export const REACTION_POINTS = 14;
export const REACTION_MIN_PCT = 5;
export const ASSET_MOVE_POINTS = 14;
export const ASSET_MOVE_MIN_SOURCES = 2;
const VIEW_POINTS = 10;
const CONTEXT_RULES = new Set(['market-general']);
const CROSS_SUBJECT_POINTS = 4;
const MARKET_SCOPE_POINTS = 10;
const SCHEDULED_EVENT_POINTS = 8;
const MARKET_SCOPE_RE = new RegExp([
  String.raw`(?:(?:^|\b(?:u\.s\.|us|global|asian|european|world|chip|tech|bank)\s)stocks|\b(?:wall st(?:reet)?|s&p 500|nasdaq|dow(?: jones)?|equities|stock market|(?<!capital )markets|treasur(?:y|ies)|bond yields?|(?:10|30)-year(?: treasury)? yields?))\b[^|]{0,40}\b(?:rall(?:y|ies|ied)|rebound(?:s|ed)?|u-turn|slump(?:s|ed)?|slides?|slid|tumble[sd]?|plunge[sd]?|surge[sd]?|sinks?|sank|falls?|fell|drops?|dropped|rises?|rose|climb(?:s|ed)?|gain(?:s|ed)?|jump(?:s|ed)?|mixed|sell-?off|rout|nears?|tops?|hits?|wrap)\b`,
  // a group of stocks moving together ("sparks AI cloud stock rally", "chip stock selloff"), not one name rising
  String.raw`\bstocks? (?:rall(?:y|ies)|sell-?off|rout|slump|plunge|surge)\b`,
  String.raw`(?:뉴욕증시|美\s?증시|미\s?증시|코스피|코스닥|증시|국채\s?금리|장기\s?금리)[^|]{0,24}(?:급등|급락|반등|하락|상승|약세|강세|출렁|마감|최고|최저)`
].join('|'), 'i');
// Release names per macro-calendar schedule id (public-data/macro-calendar.json `schedules`).
const SCHEDULED_EVENT_NAMES = Object.freeze({
  'us-cpi': /\b(?:cpi|consumer prices?|inflation (?:report|data|reading))\b|소비자\s?물가|물가/i,
  'us-nfp': /\b(?:payrolls?|jobs report|nonfarm|unemployment rate)\b|고용\s?(?:지표|보고서)|실업률/i,
  'us-pce': /\bpce\b|개인소비지출/i,
  'us-retail': /\bretail sales\b|소매\s?판매/i,
  'us-fomc': /\b(?:fomc|fed (?:decision|meeting|holds|cuts|raises|hikes)|rate decision|powell)\b|금리\s?결정|파월/i,
  'us-ism-mfg': /\b(?:ism|pmi)\b|구매관리자/i,
  'us-ism-svc': /\b(?:ism|pmi)\b|구매관리자/i,
});
const NY_DATE = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' });
const nyDate = (ms) => NY_DATE.format(new Date(ms));
/** Schedule ids whose date is the item's New York publication date. */
export function scheduledEventsOn(schedules, ms) {
  if (!schedules || !Number.isFinite(ms) || ms <= 0) return [];
  const day = nyDate(ms);
  return Object.entries(schedules).filter(([id, dates]) => SCHEDULED_EVENT_NAMES[id] && Array.isArray(dates) && dates.includes(day)).map(([id]) => id);
}

// Session clock (weekdays; holidays are not modelled: on one the "session" is empty and only the gradient shifts by a day).
// US cash session 09:30-16:00 New York, Korean 09:00-15:30 KST.
function nyOffsetHours(y, m, d) {
  const hourAtNoonUtc = Number(new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: 'numeric', hourCycle: 'h23' }).format(new Date(Date.UTC(y, m, d, 12))));
  return 12 - hourAtNoonUtc;
}
function sessionOn(market, y, m, d) {
  const weekday = new Date(Date.UTC(y, m, d)).getUTCDay();
  if (weekday === 0 || weekday === 6) return null;
  if (market === 'kr') return { openMs: Date.UTC(y, m, d, 0, 0), closeMs: Date.UTC(y, m, d, 6, 30) };
  const offset = nyOffsetHours(y, m, d);
  return { openMs: Date.UTC(y, m, d, 9 + offset, 30), closeMs: Date.UTC(y, m, d, 16 + offset, 0) };
}
/** The latest session of `market` that opened at or before `anchorMs`, and the one before it. */
export function latestNewsSessions(market, anchorMs) {
  const found = [];
  const start = new Date(anchorMs + (market === 'kr' ? KST_OFFSET_MS : 0));
  for (let back = 0; back < 10 && found.length < 2; back += 1) {
    const day = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate() - back));
    const session = sessionOn(market, day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate());
    if (session && session.openMs <= anchorMs) found.push(session);
  }
  return { current: found[0] || null, previous: found[1] || null };
}
/**
 * Recency against the session the item covers, not hours before the cut: coverage after the latest session's close (the
 * wrap) 18, during it 15, between it and the previous close (pre-market, the other market's hours, a 08:30 ET release) 10,
 * during the previous session 4, older 2 within 48 h and -8 beyond.
 */
export function newsSessionRecency(ts, anchorMs, market = 'us') {
  if (!(ts > 0) || !Number.isFinite(anchorMs)) return 2;
  if (ts > anchorMs) return 18;
  const { current, previous } = latestNewsSessions(market === 'kr' ? 'kr' : 'us', anchorMs);
  if (current && ts >= current.closeMs && current.closeMs <= anchorMs) return 18;
  if (current && ts >= current.openMs) return 15;
  if (previous && ts >= previous.closeMs) return 10;
  if (previous && ts >= previous.openMs) return 4;
  return (anchorMs - ts) / 3600000 <= 48 ? 2 : -8;
}

export function scoreServerNewsItem(item) {
  // 2026-10-19 data audit: Google's raw title ends in " - <publisher>", so "… - Anthropic" or "… - Egypt Oil & Gas"
  // matched topic rules through the publisher's name (H04: topic evidence is the headline alone).
  const headline = cleanNewsTitle(item.title, item.source, item._sourceRaw);
  const text = `${headline} ${item.source || ''}`;
  if (SERVER_NEWS_CLICKBAIT_RE.test(headline) || SERVER_NEWS_VIDEO_REPOST_RE.test(headline)) return { score: 0, selectionReason: 'clickbait-filter' };
  if (SERVER_NEWS_NOT_ARTICLE_RE.test(headline)) { item.topicHits = 0; return { score: 0, selectionReason: 'not-article-filter' }; }
  if (serverNewsHeadlineMonthStale(headline, item.scoringNowMs || Date.now())) { item.topicHits = 0; return { score: 0, selectionReason: 'stale-repost-filter' }; }
  if (SERVER_NEWS_OFFTOPIC_RE.test(headline)) { item.topicHits = 0; return { score: 0, selectionReason: 'off-topic-filter' }; }

  let score = 20;
  const reasons = ['base+20'];
  const sourceTier = getServerNewsSourceTier(item.source, item.feedTier || item.tier);
  item.tier = sourceTier;
  const tierBonus = sourceTier === 1 ? 16 : sourceTier === 2 ? 9 : sourceTier === 3 ? 2 : -8;
  score += tierBonus;
  reasons.push(`source-tier${sourceTier}${tierBonus >= 0 ? '+' : ''}${tierBonus}`);

  const recency = newsSessionRecency(item.ts, item.scoringNowMs || Date.now(), item.country === 'kr' || item.topic === 'kr' ? 'kr' : 'us');
  score += recency;
  reasons.push(`recency${recency >= 0 ? '+' : ''}${recency}`);

  const matched = [...SERVER_NEWS_PRIORITY_RULES, ...SERVER_NEWS_PRIORITY_RULES_KO].filter((rule) => rule.re.test(headline));
  const subjects = matched.filter((rule) => !CONTEXT_RULES.has(rule.label)).sort((a, b) => b.points - a.points);
  const context = matched.filter((rule) => CONTEXT_RULES.has(rule.label));
  let topicHits = matched.length;
  let subjectHits = subjects.length;
  if (subjects.length) {
    score += subjects[0].points;
    reasons.push(`${subjects[0].label}+${subjects[0].points}`);
    if (subjects.length >= 2) { score += CROSS_SUBJECT_POINTS; reasons.push(`cross-subject+${CROSS_SUBJECT_POINTS}`); }
    for (const rule of [...subjects.slice(1), ...context]) reasons.push(`${rule.label}+0`);
  } else if (context.length) {
    score += context[0].points;
    reasons.push(`${context[0].label}+${context[0].points}`);
  }
  // 2026-10-19 data audit: the 10/19 bundle carried a county voting guide, a senate rally and a protest under the
  // midterm rule alone. An election headline is market news only when it also names a market topic.
  if (matched.length === 1 && matched[0].label === 'politics-elections' && !SERVER_NEWS_POLITICS_MARKET_RE.test(headline)) { topicHits = 0; subjectHits = 0; }
  if (topicHits > 0 && MARKET_SCOPE_RE.test(headline)) { score += MARKET_SCOPE_POINTS; reasons.push(`market-scope+${MARKET_SCOPE_POINTS}`); }
  const events = topicHits > 0 ? scheduledEventsOn(item.scheduleDates, item.ts).filter((id) => SCHEDULED_EVENT_NAMES[id].test(headline)) : [];
  if (events.length) { score += SCHEDULED_EVENT_POINTS; reasons.push(`scheduled-${events[0]}+${SCHEDULED_EVENT_POINTS}`); }
  // A headline that touches no market topic is not market news, whatever feed returned it.
  item.topicHits = topicHits;
  item.subjectHits = subjectHits;
  item.subject = subjectHits > 0 ? subjects[0].label : null;

  if (newsHeadlineUnverified(text)) {
    score -= 8;
    reasons.push('unverified-8');
    item.verification = 'unconfirmed';
  }
  if (/\b(opinion|sponsored|partner content|advertisement)\b/i.test(text) || /^press release\b/i.test(headline)) {
    score -= 18;
    reasons.push('promo-opinion-18');
  }
  if (sourceTier >= 4) {
    score -= 8;
    reasons.push('low-quality-source-8');
  }
  // Coverage pass: question headlines (17 of 476 published rows) and buy-list listicles (5) rank below news.
  if (isQuestionHeadline(headline)) { // anywhere since v60.65: "Buyer beware? Nvidia's volatile swings…" led the 11/27 list
    score -= 6;
    reasons.push('question-headline-6');
  }
  if (isListicleHeadline(headline)) {
    score -= 10;
    reasons.push('listicle-10');
  }
  const eventKind = headlineEventKind({ title: headline });
  if (isViewHeadline({ title: headline }) && !isListicleHeadline(headline)) {
    score -= VIEW_POINTS;
    reasons.push(`view-${VIEW_POINTS}`);
  } else if (isCompanyEventKind(eventKind) && (matched.some((rule) => rule.label === 'mega-cap') || aiLeadersNamedIn(headline).length)) {
    score += COMPANY_EVENT_POINTS;
    reasons.push(`event-${eventKind}+${COMPANY_EVENT_POINTS}`);
  }
  const reaction = isCompanyEventKind(eventKind) ? statedStockReaction(headline) : null;
  if (reaction && Math.abs(reaction.pct) >= REACTION_MIN_PCT) {
    score += REACTION_POINTS;
    reasons.push(`reaction-${eventKind}+${REACTION_POINTS}`);
  }

  score = Math.max(0, Math.min(100, Math.round(score)));
  return { score, selectionReason: reasons.slice(0, 10).join(' | ') };
}

// A single stock's own move the headline states with its figure: "Salesforce stock sinks 10%", "Macy's shares drop 15%",
// "Cerebras Stock Jumps 25%", "주가 12% 급락". A market's move ("Stocks fall 2%") is no company's; the caller asks only of a
// headline that reports a company event.
const REACTION_VERB = String.raw`(?:sinks?|sank|slumps?|plunges?|plummets?|tumbles?|drops?|dropped|falls?|fell|slides?|slid|dives?|tanks?|craters?|sheds?|loses?|lost|sink|jumps?|soars?|surges?|spikes?|climbs?|rises?|rose|gains?|pops?|leaps?|rockets?|skyrockets?|rall(?:y|ies|ied)|down|up)`;
const REACTION_EN = new RegExp(String.raw`\b(?:stock|shares)\b[^,;:|]{0,30}?\b${REACTION_VERB}\b\s+(?:as much as |more than |nearly |almost |over |about |by |roughly )?(\d+(?:\.\d+)?)\s?%`, 'i');
const REACTION_KO = /주가[^,.]{0,16}?(\d+(?:\.\d+)?)\s?%\s?(급락|급등|폭락|폭등|하락|상승|떨어|올라|뛰)/;
/** `{ pct, way }` for a stock's own stated move (way +1 a rise, -1 a fall), or null. */
export function statedStockReaction(title) {
  const text = String(title || '');
  const en = text.match(REACTION_EN);
  if (en) { const way = DOWN_WORDS.test(en[0]) && !UP_WORDS.test(en[0]) ? -1 : UP_WORDS.test(en[0]) && !DOWN_WORDS.test(en[0]) ? 1 : /\bdown\b/i.test(en[0]) ? -1 : 1; return { pct: way * Number(en[1]), way }; }
  const ko = text.match(REACTION_KO);
  if (ko) { const way = /급락|폭락|하락|떨어/.test(ko[2]) ? -1 : 1; return { pct: way * Number(ko[1]), way }; }
  return null;
}

// The day ledger's price facts whose instrument a headline's asset class prices (newsHeadlineSignature `assets`).
// Indexes are left out: an index's move is the market wraps' own subject (MARKET_SCOPE_POINTS).
const LEDGER_ASSET_CLASS = Object.freeze({ btc: 'crypto', eth: 'crypto', wti: 'oil', brent: 'oil', gold: 'metal', silver: 'metal', tnx: 'rates', dgs2: 'rates', dxy: 'fx', usdjpy: 'fx', usdkrw: 'fx' });
/** [{ asset, cls, way, date }] — the published market-day ledger's price moves beyond their usual daily range (`unusual`). */
export function newsAssetMovesOf(day) {
  return (Array.isArray(day?.facts) ? day.facts : [])
    .filter((fact) => fact?.kind === 'price' && fact.unusual === true && LEDGER_ASSET_CLASS[fact.asset] && Boolean(readNumber(fact.change)))
    .map((fact) => ({ asset: fact.asset, cls: LEDGER_ASSET_CLASS[fact.asset], way: Math.sign(readNumber(fact.change)), date: fact.date || null }));
}
/**
 * Adds ASSET_MOVE_POINTS to each scored candidate that reports one of `moves` (its asset class, the move's direction and
 * no other) when ASSET_MOVE_MIN_SOURCES or more publishers (tier 1-3) in `items` report it. Mutates and returns `items`.
 */
export function liftReportedAssetMoves(items, moves) {
  const list = Array.isArray(items) ? items : [];
  for (const move of Array.isArray(moves) ? moves : []) {
    const reports = list.filter((it) => it && it.score > 0 && Number(it.tier) <= 3 && !String(it.selectionReason || '').includes(`asset-move-${move.cls}`)).filter((it) => {
      const signature = newsHeadlineSignature(cleanNewsTitle(it.title, it.source, it._sourceRaw));
      return signature.assets.has(move.cls) && signature.way === move.way;
    });
    const publishers = new Set(reports.map((it) => newsOutletKey(it.source || it.feedSource)).filter(Boolean));
    if (publishers.size < ASSET_MOVE_MIN_SOURCES) continue;
    // A wrap that names the move already holds MARKET_SCOPE_POINTS for it: the move is counted once.
    for (const it of reports) {
      const points = String(it.selectionReason || '').includes('market-scope+') ? ASSET_MOVE_POINTS - MARKET_SCOPE_POINTS : ASSET_MOVE_POINTS;
      it.score = Math.min(100, it.score + points);
      it.selectionReason = `${it.selectionReason} | asset-move-${move.cls}+${points}`;
    }
  }
  return list;
}

// Tier 1 holds the wires and the major papers alike (Reuters, AP, Bloomberg beside CNBC, WSJ, FT): the label told every
// tier-1 row 'official-or-wire'. A wire or an official body is named so; the other tier-1 outlets are 'major-press'.
const WIRE_OR_OFFICIAL_RE = /^(?:reuters|ap|ap news|associated press|afp|bloomberg|dow jones|dow jones newswires|business wire|pr newswire|globenewswire|federal reserve|sec|u\.s\. treasury|bls|bea|연합뉴스|yonhap)$/;
function serverNewsSourceTierLabel(tier, source = '') {
  if (Number(tier) === 1) return WIRE_OR_OFFICIAL_RE.test(newsOutletKey(source) || '') ? 'official-or-wire' : 'major-press';
  return ({ 2: 'reputable-secondary', 3: 'aggregator-or-trade', 4: 'low-quality' })[Number(tier)] || 'unknown';
}
// One outlet, one key: "Bloomberg.com" and "Bloomberg", "www.reuters.com" and "Reuters", "The Wall Street Journal" and
// "WSJ" were separate keys, so one outlet's two feeds counted as two independent reports.
const OUTLET_ALIASES = Object.freeze({ 'wall street journal': 'wsj', 'the wall street journal': 'wsj', 'wsj.com': 'wsj', 'financial times': 'ft', 'ft.com': 'ft',
  'associated press': 'ap news', ap: 'ap news', 'cnbc.com': 'cnbc', 'bloomberg news': 'bloomberg', 'reuters.com': 'reuters' });
export function newsOutletKey(source) {
  let key = String(source || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/.*$/, '').replace(/\s+/g, ' ');
  if (!key) return null;
  if (OUTLET_ALIASES[key]) return OUTLET_ALIASES[key];
  key = key.replace(/\.(?:com|net|org|co|io|news|co\.uk|co\.kr|com\.au|kr|jp)$/, '').replace(/^the /, '');
  return OUTLET_ALIASES[key] || key || null;
}
function _decodeNewsEntities(s) {
  return String(s || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'").replace(/&apos;/g, "'").replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&')
    // v60.65: the Journal's own feed writes its apostrophes as numeric entities ("Fed&#x2019;s"), after &amp; so "&amp;#x2019;" decodes too.
    .replace(/&#(x[0-9a-f]{1,6}|\d{1,7});/gi, (whole, code) => { const point = /^x/i.test(code) ? parseInt(code.slice(1), 16) : Number(code); return point > 31 && point <= 0x10ffff ? String.fromCodePoint(point) : ' '; })
    .replace(/\s+/g, ' ').trim();
}

// RSS <item> 파서 — fetchNews/fetchTickerNewsItems 공용. needLink=true 시 link 없는 항목 제외.
export function _parseRssXml(xml, opts) {
  const limit = (opts && opts.limit) || 20;
  const titleLen = (opts && opts.titleLen) || 200;
  const needLink = !!(opts && opts.needLink);
  const items = [];
  for (const b of xml.split(/<item>/i).slice(1, limit + 1)) {
    const title = _decodeNewsEntities((b.match(/<title>([\s\S]*?)<\/title>/i) || [])[1]);
    const link  = _decodeNewsEntities((b.match(/<link>([\s\S]*?)<\/link>/i)  || [])[1]);
    const pub   = _decodeNewsEntities((b.match(/<pubDate>([\s\S]*?)<\/pubDate>/i) || [])[1]);
    const src   = _decodeNewsEntities((b.match(/<source[^>]*>([\s\S]*?)<\/source>/i) || [])[1]);
    if (!title || (needLink && !link)) continue;
    const ts = pub ? new Date(pub).getTime() : 0;
    const guid = _decodeNewsEntities((b.match(/<guid[^>]*>([\s\S]*?)<\/guid>/i) || [])[1]);
    // N13: a URL-shaped publisher becomes its host name; the raw value is kept only to strip the title suffix.
    items.push({ title: title.slice(0, titleLen), guid: guid || null, sourceArticleId: guid || null, fetchedAt: new Date().toISOString(), link: link || null, source: newsSourceLabel(src), _sourceRaw: src || '', pubDate: pub || null, ts: isFinite(ts) ? ts : 0 });
  }
  return items;
}

// The asset class a headline prices. "Treasury Yields Rise After Huang Returns as Nvidia CEO" and "Stocks Soar as Huang's
// Nvidia Return Fuels AI Bets" share the trigger and four words, and are two reports (another market's reaction).
const NEWS_ASSET_CLASSES = [['rates', /\b(?:treasur(?:y|ies)|yields?|bonds?|gilts?)\b/], ['equity', /\b(?:stocks?|shares|equities|futures|wall st(?:reet)?|nasdaq|dow|s&p)\b/],
  ['oil', /\b(?:oil|crude|brent)\b/], ['metal', /\b(?:gold|silver)\b/], ['crypto', /\b(?:bitcoin|crypto)\b/], ['fx', /\b(?:dollar|yen|euro|won)\b/]];
// +1 when the headline states a rise only, -1 a fall only, 0 when neither or both.
const headlineWay = (text) => { const up = UP_WORDS.test(text); const down = DOWN_WORDS.test(text); return up === down ? 0 : up ? 1 : -1; };
export function newsHeadlineSignature(title) {
  const raw = String(title || '').toLowerCase().replace(/\s+-\s+[^-]+$/, '');
  const text = raw.replace(/[^\p{L}\p{N}.%$ ]/gu, ' ');
  const compact = text.replace(/\s+/g, '');
  const grams = new Set();
  for (let i = 0; i < compact.length - 1; i += 1) grams.add(compact.slice(i, i + 2));
  // 2026-10-19 data audit: "Yardeni Lowers S&P 500 Target to 7,900" and "Yardeni Research Cuts S&P 500 Year-End Target
  // to 7,900" both ran; a comma-grouped figure (7,900 · $4,165) is as specific as a unit-bearing one.
  const figures = new Set((raw.match(/\$?\d+(?:\.\d+)?\s*(?:조|억|%|bp|billion|trillion|bn)|\$?\d{1,3}(?:,\d{3})+(?:\.\d+)?/g) || []).map((x) => x.replace(/[\s$]/g, '')));
  return { grams, figures, words: newsStoryWords(raw), assets: new Set(NEWS_ASSET_CLASSES.filter(([, re]) => re.test(raw)).map(([id]) => id)), way: headlineWay(raw) };
}
// Two wires word one story differently ("Spain's De Cos to take over as ECB president from Lagarde" / "Spain's de Cos to
// become ECB's next president, FT reports"), so the letter-pair overlap above stays under its mark; with seven
// publisher-restricted feeds one appointment held nine seats on 11/27. Three shared specific words are one story. Words
// every market headline uses (the verbs of a move, the subjects the scoring rules name) do not count, or two different
// central banks' rate decisions would read as one; Korean titles are left to the rules above (particles change a word).
const NEWS_STORY_COMMON_WORDS = new Set(('the and for from with that this than then but not its are was were has have had will would could should can may new next more most over under after before amid into out off says say said report reports sees see set gets get still again now just here why what how who when where while ahead back first one two three year years week month day today '
  + 'stock stocks share shares market markets investor investors trader traders trading price prices rise rises rose rising rally rallies rallied fall falls fell falling gain gains climb climbs drop drops slide slides surge surges jump jumps higher lower high low record data outlook focus big billion million percent pct '
  + 'rate rates hike hikes cut cuts inflation fed bank banks central oil gold yield yields bond bonds dollar tariff tariffs tech earnings global europe european asia asian china chinese japan').split(/\s+/));
const NEWS_STORY_SHARED_WORDS = 3;
function newsStoryWords(lowerTitle) {
  if (/[가-힣]/.test(lowerTitle)) return new Set();
  return new Set(lowerTitle.replace(/[’']s\b/g, '').replace(/[^\p{L}\p{N} ]/gu, ' ').split(/\s+/)
    .filter((word) => word.length >= 3 && !/^\d+$/.test(word) && !NEWS_STORY_COMMON_WORDS.has(word))
    .map((word) => (word.length > 4 ? word.replace(/s$/, '') : word)));
}
// Measured on labeled headline pairs of two windows (scripts/fixtures/news-same-event-pairs.json: 196 pairs of 11/18–11/27,
// 138 of 11/08–11/17): three shared words call two headlines one event and about half are (52% and 53%). That is the
// rule for giving one event one seat, where a wrong call costs a second headline on a subject already seated. A share
// threshold on the words leg raised that to 69% in the window it was chosen in and 57% in the other, at a fifth of the
// recall, so it is not used. `close` is the stricter question of showing a headline to the reader as another outlet of the
// same event: half of the longer headline's specific words, and a fourth shared word or NEWS_CLOSE_PAIRS of letter pairs,
// never across opposite directions ("breaks below $74,000" / "climbs back above $74,000"). 97% and 83% of those are one
// event, against 75% and 62% without the second condition.
export const NEWS_ALSO_WORD_SHARE = 0.5;
const NEWS_CLOSE_PAIRS = 0.41;
export function newsSameEvent(a, b, { close = false } = {}) {
  let shared = 0;
  for (const gram of a.grams) if (b.grams.has(gram)) shared += 1;
  const jaccard = shared / Math.max(1, a.grams.size + b.grams.size - shared);
  if (jaccard >= 0.6) return true;
  if (a.assets?.size && b.assets?.size && ![...a.assets].some((id) => b.assets.has(id))) return false;
  if (close && a.way * b.way < 0) return false;
  const sameFigure = [...a.figures].some((figure) => b.figures.has(figure));
  if (sameFigure && jaccard >= 0.25) return true;
  let sharedWords = 0;
  for (const word of a.words || []) if (b.words?.has(word)) sharedWords += 1;
  if (sharedWords < NEWS_STORY_SHARED_WORDS) return false;
  if (!close) return true;
  return sharedWords >= NEWS_ALSO_WORD_SHARE * Math.max(a.words.size, b.words.size) && (sharedWords > NEWS_STORY_SHARED_WORDS || jaccard >= NEWS_CLOSE_PAIRS);
}

// Google News appends " - Source" to every title; the source is shown separately (hover / folded sources only).
export function cleanNewsTitle(title, source, rawSource = '') {
  const text = String(title || '');
  for (const src of [String(source || '').trim(), String(rawSource || '').trim()]) {
    if (src && text.endsWith(` - ${src}`)) return stripColumnLabel(text.slice(0, -(src.length + 3)).trim());
  }
  return stripColumnLabel(text);
}

// An outlet's column label after the headline ("Stocks Soar as …: Markets Wrap") is not the headline either, and it
// survives translation as "…: 시장 마감" / "…: 시장 분석". Known labels only, each with the forms its translation took; a
// colon inside a headline stays.
export const NEWS_COLUMN_LABELS = Object.freeze([{ en: /\s*:\s*Markets Wrap$/i, ko: /\s*:\s*시장\s*(?:마감|분석|정리)$/ }]);
export const stripColumnLabel = (title) => NEWS_COLUMN_LABELS.reduce((text, label) => text.replace(label.en, ''), String(title || '')).trim();
/** A stored translation without the label its English original carries (only when the original carries it). */
export function stripTranslatedColumnLabel(title, titleKo) {
  const ko = String(titleKo || '');
  const label = NEWS_COLUMN_LABELS.find((row) => row.en.test(String(title || '')));
  return label ? ko.replace(label.ko, '').trim() : ko;
}

// N11: paraphrases of one story are not the same headline, so newsSameEvent let seven
// "oil rises on Saudi attacks" and eight "stocks wait for bank earnings and CPI" items through. Within one 24h
// cycle (the date is the cycle), a headline's key entities are its topic; at most two picks may share a pair of
// key entities and at most four (three for an index wrap) a single one.
const NEWS_KEY_ENTITIES = [
  ['oil', /\b(?:oil|crude|brent|wti|opec)\b|유가|원유/i],
  ['gold', /\b(?:gold|bullion|xau)\b|금값|금 가격/i],
  ['inflation', /\b(?:cpi|inflation|ppi|pce)\b|물가|인플레/i],
  ['fed', /\b(?:fed|fomc|powell|federal reserve)\b|연준/i],
  ['index-wrap', /\b(?:s&p 500|dow(?: jones)?|nasdaq|wall street|stock (?:index )?futures|us stocks|stock market today|new york stocks)\b|코스피|코스닥|뉴욕증시/i],
  ['bank-earnings', /\bbank(?:s'|s)? earnings\b|은행 실적/i],
  ['saudi', /\bsaudi\b|사우디/i],
  ['iran', /\b(?:iran|iranian|tehran)\b|이란/i],
  ['hormuz', /\bhormuz\b|호르무즈/i],
  ['houthi', /\b(?:houthis?|red sea)\b|후티|홍해/i],
  ['russia-ukraine', /\b(?:russian?|ukrain(?:e|ian)|kremlin)\b|러시아|우크라이나/i],
  ['israel', /\b(?:israeli?|gaza|hezbollah|lebanon)\b|이스라엘/i],
  ['china', /\b(?:china|chinese|beijing)\b|중국/i],
  ['tariff', /\btariffs?\b|관세/i],
  ['dollar-fx', /\b(?:dollar|dxy|yen|euro|yuan)\b|환율|원·?달러|엔화/i],
  ['treasury', /\b(?:treasur(?:y|ies)|bond yields?|10-year)\b|국채/i],
  // v60.85: each member of the AI set is its own entity (src/domain/news/ai-leaders.js), so one company's events take their
  // own event seats; OpenAI and Anthropic shared one key before.
  ...AI_LEADERS.map((row) => [row.id, row.re]),
  ['semis', /\b(?:semiconductors?|chips?|chipmakers?)\b|반도체/i],
  ['coreweave', /\b(?:coreweave|crwv)\b|코어위브/i],
  ['memory', /\b(?:dram|nand|hbm|memory chips?|memory prices?|cxmt)\b|메모리|D램|낸드/i],
  ['hedge-funds', /\b(?:hedge funds?|deleverag\w*)\b|헤지\s*펀드|디레버리징/i],
  ['ecb', /\b(?:ecb|european central bank|lagarde)\b|유럽중앙은행/i],
  ['boj', /\b(?:boj|bank of japan|ueda)\b|일본은행/i],
  ['bok', /\bbank of korea\b|한국은행|한은|금통위/i],
];
const NEWS_ENTITY_SINGLE_CAP = { 'index-wrap': 3 };
const NEWS_ENTITY_SINGLE_CAP_DEFAULT = 4;
const NEWS_ENTITY_PAIR_CAP = 2;
// v60.65: each lane counts its own entities, so one subject filed under several topics passed every lane's cap (gold in
// three lanes, tariffs 11 of 149 rows on 11/27). Outside the Korean lane (its index and currency rows are other
// subjects than the US ones) the bundle holds at most this many headlines of one entity; at 6 it emptied 41 seats.
export const NEWS_ENTITY_BUNDLE_CAP = 8;
// A central bank outside the US is one story on the day it is news (five outlets worded the ECB appointment five ways
// on 11/27, and no two shared three specific words).
const NEWS_ENTITY_BUNDLE_CAPS = Object.freeze({ ecb: 4, boj: 4 });
export function newsKeyEntities(title) {
  const text = String(title || '');
  return NEWS_KEY_ENTITIES.filter(([, re]) => re.test(text)).map(([key]) => key);
}
/** Entity counter: a lane's by default; `{ caps, fallback, pairs: false }` makes the bundle-wide one (no pair counting). */
export function createNewsTopicCap({ caps = NEWS_ENTITY_SINGLE_CAP, fallback = NEWS_ENTITY_SINGLE_CAP_DEFAULT, pairs: countPairs = true } = {}) {
  const single = new Map();
  const pairs = new Map();
  const pairKeys = (keys) => (!countPairs ? [] : keys.flatMap((a, i) => keys.slice(i + 1).map((b) => `${a}+${b}`)));
  return {
    full(title) {
      const keys = newsKeyEntities(title);
      if (keys.some((key) => (single.get(key) || 0) >= (caps[key] ?? fallback))) return true;
      return pairKeys(keys).some((key) => (pairs.get(key) || 0) >= NEWS_ENTITY_PAIR_CAP);
    },
    add(title) {
      const keys = newsKeyEntities(title);
      for (const key of keys) single.set(key, (single.get(key) || 0) + 1);
      for (const key of pairKeys(keys)) pairs.set(key, (pairs.get(key) || 0) + 1);
    }
  };
}

// v58.75 (persona review): the published topic is the feed's query topic, so "Hedge Funds Lift Bearish Euro Bets ..., CFTC
// Data Shows" (positioning feed) read 신용 and "Dollar Tree, Dollar General Stocks Slide" (market-movers feed) read 거시.
// Only these clear cases are corrected on the published row; selection, floors and scores still use the feed topic.
// A general feed's topic ('macro') is a default, not a claim about the article: the wire queries return whatever the
// wires published (a crypto-worded query returned Ukraine and tariff stories on 11/27), and oil and Nvidia stories sat
// in the macro lane. Such a row takes the topic of its headline's leading subject (the scoring rule that ranked it).
// A topical feed's rows, Korean rows and mover rows keep the feed's topic.
const NEWS_GENERAL_TOPIC = 'macro';
const NEWS_SUBJECT_TOPIC = Object.freeze({
  'ai-semis': 'semi', 'ai-narrative-funding': 'semi', 'memory-cycle': 'semi', 'ai-industry': 'semi', 'power-grid': 'energy',
  'credit-funding': 'credit', 'deleveraging-positioning': 'credit', 'sovereign-fiscal': 'credit', 'fx-bonds-commodities': 'fxbond',
  'geopolitics-energy': 'geo', 'energy-commodities': 'energy',
  'corporate-action': 'equity', 'earnings-guidance': 'earnings', 'analyst-action': 'analyst', 'mega-cap': 'equity',
  crypto: 'crypto', 'healthcare-biotech': 'healthcare', financials: 'financials',
});
export function newsHeadlineTopic(item) {
  if (item?.topic !== NEWS_GENERAL_TOPIC || item.mover) return item?.topic;
  return NEWS_SUBJECT_TOPIC[item.subject] || NEWS_GENERAL_TOPIC;
}

export function newsDisplayTopic(title, topic) {
  const text = String(title || '');
  if (/\bDollar (?:Tree|General)\b/.test(text) && ['macro', 'fxbond'].includes(topic)) return 'equity';
  if (topic === 'credit' && /\b(?:euro|yen|dollar|yuan|sterling|pound|currenc(?:y|ies)|forex|FX)\b/i.test(text)
    && /\b(?:bets?|positions?|positioning|CFTC|speculators?|shorts?)\b/i.test(text) && !/credit|bonds?|spreads?|debt|default|loans?/i.test(text)) return 'fxbond';
  return topic;
}

// The bundle is a table of lanes, each with its own seats. One score-ordered bundle let macro and semis take every
// seat (fxbond and credit got 0 of 40), and ten seat floors were added one by one to give the others room; on
// 11/26 the feeds returned 271 distinct events that passed the quality floor and 53 were published (97 of the 271
// from wires, major outlets and financial media), the rest lost to bundle-wide publisher and entity caps. A lane is a
// set of row topics, or one feed (`feeds`, read first): its seats are a maximum, never handed to another lane.
export const NEWS_KOREA_LANE = 'korea';
export const NEWS_LANES = Object.freeze([
  { id: NEWS_KOREA_LANE, seats: 14, topics: ['kr'] },
  { id: 'world', seats: 10, feeds: ['Google News - Japan/China/Europe'] },
  { id: 'macro', seats: 36, topics: ['macro'] },
  { id: 'rates-credit', seats: 20, topics: ['fxbond', 'credit'] },
  // v60.85 (owner 2026-12-03): `eventSeats` are held for the AI set's own events (src/domain/news/ai-leaders.js: a launch, a
  // model or chip release, a policy statement, a partnership) once the lane's seats are taken. On 12/2 01:51Z the AI lane
  // passed 43 candidates as lane-full while its 20 seats held stock-move and market-wrap reports.
  { id: 'ai-semis', seats: 20, eventSeats: 10, topics: ['semi'] },
  { id: 'companies', seats: 28, eventSeats: 4, topics: ['equity', 'earnings', 'analyst'] },
  { id: 'financials', seats: 8, topics: ['financials'] },
  { id: 'energy-geo', seats: 20, topics: ['energy', 'geo'] },
  { id: 'healthcare', seats: 6, topics: ['healthcare'] },
  { id: 'crypto', seats: 6, topics: ['crypto'] },
].map((lane) => Object.freeze(lane)));
/** The most rows a bundle can hold: every lane's seats and its AI-set event seats. */
export const NEWS_BUNDLE_SIZE = NEWS_LANES.reduce((sum, lane) => sum + lane.seats + (lane.eventSeats || 0), 0);
const NEWS_GENERAL_LANE = NEWS_LANES.find((lane) => lane.id === 'macro');
/** The lane a candidate competes in: its feed's own lane when the feed has one, else its topic's; null for neither. */
export function newsLaneOf(item) {
  return NEWS_LANES.find((lane) => lane.feeds?.includes(item?.feedSource)) || NEWS_LANES.find((lane) => lane.topics?.includes(item?.topic)) || null;
}
// Seats one publisher may hold. A wire or major outlet (tier 1) is counted per lane, up to a quarter of the lane: at
// three a lane, Reuters' OPEC+ and RBI stories and the FT's earnings piece lost their macro seats on 11/27 while 5 of
// the 28 stayed empty. The Korean lane counts its tier-2 outlets the same way (연합뉴스 is its wire). Every other
// publisher holds three in the whole bundle (Yahoo Finance had 40 stock-tip headlines waiting).
export const NEWS_SOURCE_CAP = 3;
export const NEWS_ALSO_MAX = 5; // other outlets of one event kept on its row
export const newsLaneSourceCap = (lane) => Math.max(NEWS_SOURCE_CAP, Math.ceil(lane.seats / 4));
export const NEWS_TIER3_SHARE = 0.3; // of a lane's seats
export const newsLaneTier3Cap = (lane) => Math.ceil(lane.seats * NEWS_TIER3_SHARE);
export const NEWS_KOREA_TOPIC_SEATS = 5; // the Korean lane's first seats: one headline per Korean topic
// The feeds above are fixed questions, so the day's story about one company reached the bundle only when a fixed query
// happened to return it: of 38 large stock moves across eight sessions (11/12-11/24) a headline named 15, and Micron's
// -13.9% and +19.0% days, Marvell's +18.4% and TSMC's +14.1% had none. The day's largest stock moves (the published
// market-day ledger's lead and major stock moves) are searched by company name, a headline is kept only when it names
// that company, and each company with one leads the companies lane (at most NEWS_MOVER_SEATS, one headline per company).
export const NEWS_MOVER_FEED = 'Google News - Movers';
export const NEWS_MOVER_QUERIES = 6;
export const NEWS_MOVER_SEATS = 4;
// The ledger prints a company by its Korean name ("엔비디아"), and that name went into the en-US search and the issuer
// check as it was: 21 runs, 0 kept, every parsed item dropped as other-company (12/5-12/6). The search and the check
// use the listing's English name (screener-universe.json), else the ticker; a Korean label never leaves this function.
const HANGUL = /[가-힣]/;
/** [{ sym, name }] — the latest US session's lead and major stock moves, largest first. `names`: sym -> English issuer name. */
export function newsMoversOf(day, { max = NEWS_MOVER_QUERIES, names = null } = {}) {
  const session = day?.sessions?.us;
  if (!session || !Array.isArray(day?.facts)) return [];
  return day.facts
    .filter((fact) => fact?.kind === 'stock-move' && fact.date === session && (fact.rank === 'lead' || fact.rank === 'major') && fact.subjects?.[0] && fact.label)
    .sort((a, b) => (b.materiality || 0) - (a.materiality || 0) || String(a.subjects[0]).localeCompare(String(b.subjects[0])))
    .slice(0, max).map((fact) => {
      const sym = String(fact.subjects[0]);
      const listed = String(names?.[sym] || names?.get?.(sym) || '').trim();
      return { sym, name: listed && !HANGUL.test(listed) ? listed : HANGUL.test(String(fact.label)) ? sym : String(fact.label) };
    });
}
const moverFeeds = (movers) => (Array.isArray(movers) ? movers : []).filter((mover) => mover?.sym && mover?.name).slice(0, NEWS_MOVER_QUERIES)
  .map((mover) => ({ source: NEWS_MOVER_FEED, topic: 'equity', country: 'us', tier: 2, mover,
    url: _googleNewsSearchUrl(`"${mover.name === mover.sym ? mover.sym : tickerNewsCoreName(mover.name)}" stock when:2d`, 'en-US', 'US', 'US:en') }));
// A headline that names the day's mover is about a market subject even when no topic rule knows the company.
function countMoverSubject(item) {
  if (item.mover && item.score > 0 && !(item.topicHits > 0)) { item.topicHits = 1; item.subjectHits = 1; item.selectionReason = `${item.selectionReason} | mover-subject`; }
  return item;
}
// 2026-10-19 data audit: 4 of 11 feeds returned nothing usable in a run and nothing recorded which, so a feed that died
// (a changed URL, a query Google stopped answering) would only show as a slowly thinner bundle. Each run publishes per-feed
// counts, a streak of consecutive runs without a usable current item and when it last had one; the watchdog warns when
// a feed has had none for a day (a quiet Korean weekend morning is not a dead feed).
// v59.57 (P-feed-quiet): per-source quiet allowance for low-cadence official feeds. It applies only while the feed still
// answers and parses items — none in the window ("no-current") or an in-window item the topic filter dropped ("ok",
// kept 0: the 11/10 Fed row that failed 15 watchdog runs); an error or an empty response keeps the default thresholds.
export const NEWS_FEED_QUIET_MAX_MS = Object.freeze(Object.fromEntries(NEWS_FEEDS.filter((feed) => feed.quietMaxHours > 0).map((feed) => [feed.source, feed.quietMaxHours * 3600000])));
export function newsFeedQuietAllowanceMs(row, defaultMs) {
  const quiet = ['no-current', 'ok'].includes(row?.status) && Number(row?.parsed) > 0 ? Number(NEWS_FEED_QUIET_MAX_MS[row.source] || 0) : 0;
  return Math.max(defaultMs, quiet);
}
// Why an in-window article missed the selection floor. Filter reasons come from scoreServerNewsItem.
export function newsFloorDropReason(item) {
  if (Number(item?.tier) >= 4) return 'low-quality-source';
  if (!(item?.score > 0)) return /^[a-z-]+-filter$/.test(String(item?.selectionReason || '')) ? item.selectionReason : 'zero-score';
  return 'no-market-topic';
}

// 2026-10-19 pipeline redesign: runs/keptTotal/selectedTotal accumulate across runs (reset when the feed's query changes
// name), so whether a feed earns its slot is read from its record instead of one run's snapshot.
export function mergeNewsFeedHealth(previous, current, at = new Date().toISOString()) {
  const before = new Map((Array.isArray(previous) ? previous : []).filter((row) => row?.source).map((row) => [row.source, row]));
  return (Array.isArray(current) ? current : []).map((row) => {
    const prior = before.get(row.source);
    const healthy = row.status === 'ok' && row.kept > 0;
    return { ...row, missStreak: healthy ? 0 : Number(prior?.missStreak || 0) + 1, lastHealthyAt: healthy ? at : (prior?.lastHealthyAt || prior?.firstSeenAt || at), firstSeenAt: prior?.firstSeenAt || at,
      countedSince: prior?.countedSince || at, runs: Number(prior?.runs || 0) + 1, keptTotal: Number(prior?.keptTotal || 0) + Number(row.kept || 0), selectedTotal: Number(prior?.selectedTotal || 0) + Number(row.selected || 0) };
  });
}

// A feed that has run for a week (counted from its first accumulated run, not a run count: refreshes come every 30
// minutes on weekdays and less often on weekends) and never placed an article in the bundle is a pruning candidate.
export const NEWS_FEED_IDLE_MS = 7 * 86400000;
export function idleNewsFeeds(feedHealth, nowMs = Date.now(), minAgeMs = NEWS_FEED_IDLE_MS) {
  return (Array.isArray(feedHealth) ? feedHealth : []).filter((row) => nowMs - Date.parse(row?.countedSince || '') >= minAgeMs && Number(row?.runs) > 0 && Number(row?.selectedTotal || 0) === 0);
}

/** Previous-run news rows of the same completed cycle, rebuilt as scoring candidates. */
export function carriedNewsCandidates(carry, cycle) {
  if (!Array.isArray(carry) || !cycle) return [];
  const out = [];
  for (const row of carry) {
    if (!row || !row.title || !row.link || row.newsCycleEnd !== cycle.end) continue;
    const ts = Date.parse(row.eventTime || row.pubDate || '');
    if (!Number.isFinite(ts) || ts < cycle.startMs || ts >= cycle.endMs) continue;
    out.push({
      title: row.title, link: row.link, source: row.source, _sourceRaw: '', guid: row.guid || null,
      sourceArticleId: row.sourceArticleId || null, fetchedAt: row.fetchedAt, evidenceKind: row.evidenceKind,
      pubDate: row.pubDate, ts, topic: row.topic, country: row.country, feedTier: row.tier, feedSource: row.feedSource,
      scoringNowMs: cycle.endMs, newsCyclePolicy: cycle.policy, newsCycleStart: cycle.start, newsCycleEnd: cycle.end,
      newsCycleLabel: cycle.label, carried: true, ...(row.mover ? { mover: row.mover } : {}),
    });
    // The other outlets of the row's event are candidates again (a later search may not return them), so the count
    // an event showed in the morning does not shrink by the evening.
    for (const other of Array.isArray(row.also) ? row.also : []) {
      const at = Date.parse(other?.publishedAt || '');
      if (!other?.title || !other.link || !other.source || !Number.isFinite(at) || at < cycle.startMs || at >= cycle.endMs) continue;
      out.push({ title: other.title, link: other.link, source: other.source, _sourceRaw: '', guid: null, sourceArticleId: null, fetchedAt: row.fetchedAt,
        pubDate: new Date(at).toUTCString(), ts: at, topic: row.topic, country: row.country, feedTier: other.tier, feedSource: row.feedSource,
        scoringNowMs: cycle.endMs, newsCyclePolicy: cycle.policy, newsCycleStart: cycle.start, newsCycleEnd: cycle.end, newsCycleLabel: cycle.label, carried: true });
    }
  }
  return out;
}

/**
 * v60.18 (weekly audit D5): the previous run's post-08:00 rows that the new cut has closed over, rebuilt as candidates.
 * The intraday slot says its articles "fall inside the next bundle's window", but the bundle was rebuilt from a fresh search
 * at the cut, so on 11/09 the four wraps of the +2.35% session it held at 22:24Z (Reuters "Wall St jumps as oil slide cools
 * inflation worries", AP, WSJ, Yahoo) were in neither list at 23:24Z (7564d42d6).
 */
export function carriedIntradayCandidates(intraday, cycle) {
  if (!Array.isArray(intraday) || !cycle) return [];
  const out = [];
  for (const row of intraday) {
    const ts = Date.parse(row?.publishedAt || '');
    if (!row?.title || !row?.link || !Number.isFinite(ts) || ts < cycle.startMs || ts >= cycle.endMs) continue;
    out.push({
      title: row.title, link: row.link, source: row.source, _sourceRaw: '', guid: null, sourceArticleId: null, fetchedAt: null,
      pubDate: new Date(ts).toUTCString(), ts, topic: row.topic, country: row.market || row.country, feedTier: row.tier, feedSource: row.feedSource || null,
      scoringNowMs: cycle.endMs, newsCyclePolicy: cycle.policy, newsCycleStart: cycle.start, newsCycleEnd: cycle.end,
      newsCycleLabel: cycle.label, carried: true,
    });
  }
  return out;
}

// The 08:00 bundle from scored candidates, lane by lane (NEWS_LANES): each lane fills its own seats in score order under
// its own publisher, entity and tier-3 caps, and one event holds one seat across the whole bundle; published in rank
// order. A lane short of candidates leaves its seats empty. Pure, so the expect suite can print what a fixed pool publishes.
/** The event seat a headline may take past the entity caps: `<kind>|<entities>` for a company event, else null. */
export function companyEventSeat(title) {
  const kind = headlineEventKind({ title });
  const entities = newsKeyEntities(title);
  return isCompanyEventKind(kind) && entities.length ? `${kind}|${entities.join('+')}` : null;
}
/** The AI-set member whose own event a headline reports (for a lane's `eventSeats`): the first member named, else null. */
export function aiLeaderEventSeat(title) {
  const [member] = aiLeadersNamedIn(title);
  return member && isCompanyEventKind(headlineEventKind({ title })) ? member.id : null;
}
/** Event seats one AI-set member may hold in a lane (12/1: Google's CellGemma and Gemini launches on one day). */
export const NEWS_LEADER_EVENT_SEATS_PER_MEMBER = 2;

export function selectNewsBundle(items, krItems) {
  const byScore = (a, b) => (b.score || 0) - (a.score || 0) || (a.tier || 9) - (b.tier || 9) || (b.ts || 0) - (a.ts || 0);
  const pool = new Map(NEWS_LANES.map((lane) => [lane.id, []]));
  // Korean rows compete in the Korean lane whatever their topic; a row whose topic has no lane competes in the general one.
  for (const it of krItems) pool.get(NEWS_KOREA_LANE).push(it);
  for (const it of items) pool.get((newsLaneOf(it) || NEWS_GENERAL_LANE).id).push(it);
  const seen = new Set();
  const out = [];
  const laneHealth = [];
  const sourceKey = (it) => String(it.source || it.feedSource || '').trim().toLowerCase();
  // Publisher seats: newsLaneSourceCap per lane for a lane's wires, NEWS_SOURCE_CAP in the whole bundle for the rest
  // (AD HOC NEWS held five of forty).
  const bundleSource = new Map();
  const bundleEntities = createNewsTopicCap({ caps: NEWS_ENTITY_BUNDLE_CAPS, fallback: NEWS_ENTITY_BUNDLE_CAP, pairs: false });
  // One event, one slot. Two outlets reporting the same story (same specific figure, or nearly
  // the same headline) used two of the slots; the higher-scored one is kept because candidates arrive score-ordered.
  const pickedGrams = []; // parallel to `out` until the final sort
  const pickedRows = [];
  const eventHolder = (it) => {
    // v59.45 (pipeline review P20-REVISION-01): a correction of a picked story is its newer version, not a second
    // outlet of it — "Correction: … fell 50%" is not dropped as the same event as "… rose 50%".
    if (isNewsRevisionRow(it)) return null;
    const mine = newsHeadlineSignature(it.title);
    const at = pickedGrams.findIndex((other) => newsSameEvent(mine, other));
    return at < 0 ? null : pickedRows[at];
  };
  // The other outlets of an event stay on the row that holds its seat (`also`, best-scored first): the reader sees one
  // card and how many outlets reported it, instead of the duplicates being dropped without a trace.
  const alsoReported = (holder, it) => {
    const publisher = sourceKey(it);
    const listed = holder.also || [];
    if (!newsSameEvent(newsHeadlineSignature(it.title), newsHeadlineSignature(holder.title), { close: true })) return;
    if (!publisher || Number(it.tier) >= 4 || publisher === sourceKey(holder) || listed.length >= NEWS_ALSO_MAX || listed.some((row) => sourceKey(row) === publisher)) return;
    holder.also = [...listed, { source: it.source, title: cleanTitle(it), link: it.link, tier: it.tier, publishedAt: isFinite(it.ts) && it.ts > 0 ? new Date(it.ts).toISOString() : null }];
  };
  // Google News appends " - Source" to every title; the source is shown separately.
  const cleanTitle = (it) => cleanNewsTitle(it.title, it.source, it._sourceRaw);
  let carriedPicked = 0;
  const carriedRows = new WeakSet();
  function pushItem(it, lane) {
    if (it.carried) carriedPicked += 1;
    pickedGrams.push(newsHeadlineSignature(it.title));
    bundleSource.set(sourceKey(it), (bundleSource.get(sourceKey(it)) || 0) + 1);
    out.push({
      title: cleanTitle(it), link: it.link, source: it.source,
      guid: it.guid, sourceArticleId: it.sourceArticleId, fetchedAt: it.fetchedAt, evidenceKind: it.evidenceKind,
      pubDate: it.pubDate, topic: newsDisplayTopic(cleanTitle(it), it.topic), lane: lane.id, country: it.country,
      tier: it.tier, score: it.score, selectionReason: it.selectionReason,
      feedSource: it.feedSource,
      ...(it.mover ? { mover: it.mover } : {}),
      ...(it.verification ? { verification: it.verification } : {}),
      ...(it.correctionOf ? { correctionOf: it.correctionOf } : {}), ...(it.retractionOf ? { retractionOf: it.retractionOf } : {}),
      ...(it.revisionType ? { revisionType: it.revisionType } : isNewsRevisionRow(it) ? { revisionType: /retract/i.test(it.title) || /철회/.test(it.title) ? 'retraction' : 'correction' } : {}),
      sourceTierLabel: serverNewsSourceTierLabel(it.tier, it.source || it.feedSource),
      contentDepth: 'headline-only',
      eventTime: isFinite(it.ts) && it.ts > 0 ? new Date(it.ts).toISOString() : null,
      eventTimeKind: 'published',
      independenceKey: newsOutletKey(it.source || it.feedSource),
      newsCyclePolicy: it.newsCyclePolicy,
      newsCycleStart: it.newsCycleStart,
      newsCycleEnd: it.newsCycleEnd,
      newsCycleLabel: it.newsCycleLabel,
    });
    pickedRows.push(out[out.length - 1]);
    if (it.carried) carriedRows.add(out[out.length - 1]);
  }
  // Each lane keeps its own seats and caps; candidates are then offered in one score order across every lane, so when two
  // outlets in different lanes report one event the higher-scored row holds it (filled lane by lane, a tier-3 row in an
  // earlier lane took a Bank of Japan story from Reuters in a later one).
  const lanes = new Map(NEWS_LANES.map((lane) => {
    const korean = lane.id === NEWS_KOREA_LANE;
    const state = { lane, korean, taken: 0, tier3Taken: 0, source: new Map(), moverTaken: new Set(), eventSeats: new Set(), leaderTaken: 0, leaderSeats: new Map(),
      // N11: paraphrases of one story share key entities ("oil" + "saudi"); see createNewsTopicCap.
      topicCap: createNewsTopicCap(),
      // Why a candidate did not take a seat, counted per lane (the run's receipt: meta.newsLaneHealth).
      health: { lane: lane.id, seats: lane.seats, candidates: pool.get(lane.id).length, taken: 0, passed: {} } };
    laneHealth.push(state.health);
    return [lane.id, state];
  }));
  const admitted = new Set();
  const admit = (it, state) => {
    const { lane, korean, health } = state;
    const pass = (why) => { health.passed[why] = (health.passed[why] || 0) + 1; return false; };
    // A full lane still seats an AI-set member's own event in one of its event seats, at most two per member.
    const leaderSeat = state.taken >= lane.seats && lane.eventSeats ? aiLeaderEventSeat(cleanTitle(it)) : null;
    if (state.taken >= lane.seats && (!leaderSeat || state.leaderTaken >= lane.eventSeats || (state.leaderSeats.get(leaderSeat) || 0) >= NEWS_LEADER_EVENT_SEATS_PER_MEMBER)) return pass('lane-full');
    const k = newsArticleKey(it);
    if (seen.has(k)) return pass('same-event');
    const holder = eventHolder(it);
    if (holder) { alsoReported(holder, it); return pass('same-event'); }
    // One headline per mover company, whether it led the lane or came in score order.
    if (it.mover && state.moverTaken.has(it.mover)) return pass('mover-second-headline');
    const laneCounted = Number(it.tier) <= (korean ? 2 : 1);
    if (laneCounted ? state.source.get(sourceKey(it)) >= newsLaneSourceCap(lane) : bundleSource.get(sourceKey(it)) >= NEWS_SOURCE_CAP) return pass('publisher-cap');
    // v60.85 (owner 2026-12-02, 12/1): a company's own event (a deal, a product or roadmap announcement, a results print,
    // a regulatory step: headline-event.js) is another story than the reports of its stock. Nvidia's four seats in the
    // AI lane held its rebound, the Lutnick testimony, Cerebras and the CFO, and "Nvidia debuts supercomputer for space
    // data centers" (Reuters, 71) and the SpaceX system (CNBC) were passed as entity-cap. One seat per entity and event
    // kind may go past the entity caps; same-event, publisher and lane seats still apply.
    const eventSeat = companyEventSeat(cleanTitle(it));
    const overCap = state.topicCap.full(cleanTitle(it)) ? 'entity-cap' : !korean && bundleEntities.full(cleanTitle(it)) ? 'entity-cap-bundle' : null;
    if (overCap && (!eventSeat || state.eventSeats.has(eventSeat))) return pass(overCap);
    if (overCap) { state.eventSeats.add(eventSeat); health.eventSeats = (health.eventSeats || 0) + 1; }
    // Coverage pass (owner-approved): aggregators and trade sites (tier 3) held 18 of 40 slots on 10/27. At most three
    // seats in ten of a lane, and outside the Korean lane (few Korean outlets) a tier-3 headline needs two subject hits
    // (broad market vocabulary is context, scoreServerNewsItem CONTEXT_RULES).
    // An AI-set event seat is outside the share: the labs' launches are told by the tech press (DeepMind's CellGemma had
    // its own blog and tier-3 outlets on 12/1, no wire); such a row still needs two subjects.
    if (Number(it.tier) >= 3 && !leaderSeat && state.tier3Taken >= newsLaneTier3Cap(lane)) return pass('tier3-share');
    if (Number(it.tier) >= 3 && !korean && !((it.subjectHits ?? it.topicHits) >= 2)) return pass('tier3-one-subject');
    seen.add(k);
    admitted.add(it);
    if (leaderSeat) { state.leaderTaken += 1; state.leaderSeats.set(leaderSeat, (state.leaderSeats.get(leaderSeat) || 0) + 1); health.leaderEventSeats = state.leaderTaken; } else state.taken += 1;
    health.taken = state.taken + state.leaderTaken;
    if (Number(it.tier) >= 3 && !leaderSeat) state.tier3Taken += 1;
    if (it.mover) state.moverTaken.add(it.mover);
    state.source.set(sourceKey(it), (state.source.get(sourceKey(it)) || 0) + 1);
    state.topicCap.add(cleanTitle(it));
    if (!korean) bundleEntities.add(cleanTitle(it));
    pushItem(it, lane);
    return true;
  };
  for (const state of lanes.values()) {
    const candidates = pool.get(state.lane.id).sort(byScore);
    // Three won-dollar headlines filled every Korean slot on the KOSPI −7.6% day: the lane's first seats take one
    // headline per Korean topic (환율 · 지수 움직임), the index story first; further ones compete in score order.
    if (state.korean) {
      const krTopicTaken = new Set();
      for (const it of krIndexStoryFirst(candidates)) {
        if (state.taken >= NEWS_KOREA_TOPIC_SEATS) break;
        const krTopic = krSlotTopic(it.title);
        if (krTopic && krTopicTaken.has(krTopic)) continue;
        if (admit(it, state) && krTopic) krTopicTaken.add(krTopic);
      }
    }
    // The day's movers lead their lane: one headline per company that has one, at most NEWS_MOVER_SEATS companies.
    for (const it of candidates) {
      if (!it.mover || admitted.has(it) || state.moverTaken.has(it.mover) || state.moverTaken.size >= NEWS_MOVER_SEATS) continue;
      admit(it, state);
    }
  }
  const everyCandidate = [...pool].flatMap(([laneId, rows]) => rows.map((it) => [it, lanes.get(laneId)])).sort((a, b) => byScore(a[0], b[0]));
  for (const [it, state] of everyCandidate) if (!admitted.has(it)) admit(it, state);
  // Lanes decide which articles get in, not where they stand. The bundle was published in seat order, so a
  // Korean index story of 11/11 08:05Z stood first ahead of every scored US story (dc712a5e9).
  out.sort((a, b) => (b.score || 0) - (a.score || 0) || (a.tier || 9) - (b.tier || 9) || String(b.eventTime || '').localeCompare(String(a.eventTime || '')));
  return { out, carriedPicked, carriedRows, laneHealth };
}

// The caller passes the run's attempt time so the collected cycle and meta.newsCycleEnd are one cut even when a
// run straddles 08:00 KST (23:00Z); otherwise newsIntraday is picked against the previous cut and fails the gate.
export async function fetchNews(nowMs = Date.now(), { carry = null, carryIntraday = null, schedules = null, movers = [], moves = [] } = {}) {
  const cycle = getKst0800NewsCycle(nowMs);
  const items = [];    // US/글로벌 피드
  const krItems = [];  // 한국 전용 (reserved slot)
  const intradayCandidates = []; // Published after cycle.endMs (08:00 KST)
  const feedHealth = [];
  const slotPool = []; // market timeline: every dated candidate of the last 30 h, cut per 6 h KST slot later
  for (const feed of [...NEWS_FEEDS, ...moverFeeds(movers)]) {
    const isKr = feed.country === 'kr';
    // 2026-10-19 pipeline redesign: `dropped` counts why in-window articles missed the floor and `lowQualitySources`
    // names the publishers behind 'low-quality-source', so a feed that parses 40 and keeps 0 says why.
    // The mover searches share one health row (the feed is the day's movers, whichever companies they are).
    const health = (feed.mover && feedHealth.find((row) => row.source === feed.source)) || { source: feed.source, status: 'ok', parsed: 0, inWindow: 0, kept: 0, selected: 0, dropped: {}, lowQualitySources: {} };
    if (!feedHealth.includes(health)) feedHealth.push(health);
    try {
      const feedUrls = [feed.url, feed.url.replace(/when%3A2d/i, 'when%3A7d')];
      let parsed = [];
      for (const feedUrl of feedUrls) {
        const candidate = _parseRssXml(await _fetchRssWithRetry(feedUrl, 12000), { limit: feed.limit || 40, titleLen: 200, needLink: true }) // A deeper candidate pool so the stricter filters below still fill the slots with real articles;
        parsed = candidate;
        const hasCurrent = candidate.some(p => {
          const ts = p.ts;
          return isFinite(ts) && ts >= cycle.startMs && ts < cycle.endMs;
        });
        if (hasCurrent || feedUrl === feedUrls[feedUrls.length - 1]) break;
      }
      health.parsed += parsed.length;
      for (const p of parsed) {
        const t = p.ts;
        if (feed.mover && !tickerNewsHeadlineNamesIssuer(cleanNewsTitle(p.title, p.source, p._sourceRaw), feed.mover.sym, feed.mover.name)) {
          health.dropped['other-company'] = (health.dropped['other-company'] || 0) + 1;
          continue;
        }
        if (isFinite(t) && t >= nowMs - 30 * 3600000 && p.title && p.link) {
          slotPool.push({ title: p.title, link: p.link, source: p.source || feed.source, _sourceRaw: p._sourceRaw, guid: p.guid,
            sourceArticleId: p.sourceArticleId, ts: t, topic: isKr ? 'kr' : feed.topic, country: feed.country, feedTier: feed.tier, feedSource: feed.source });
        }
        // Articles published after the 08:00 cut are kept aside for the provisional intraday slot; the
        // completed 08:00 bundle below stays the canonical window.
        if (isFinite(t) && t >= cycle.endMs) {
          intradayCandidates.push({ title: p.title, link: p.link, source: p.source || feed.source, _sourceRaw: p._sourceRaw,
            guid: p.guid, sourceArticleId: p.sourceArticleId, ts: t, topic: isKr ? 'kr' : feed.topic, country: feed.country,
            feedTier: feed.tier, feedSource: feed.source, scheduleDates: schedules });
        }
        if (!isFinite(t) || t < cycle.startMs || t >= cycle.endMs) continue;
        health.inWindow += 1;
        const item = {
          title: p.title, link: p.link, source: p.source || feed.source, _sourceRaw: p._sourceRaw,
          guid: p.guid, sourceArticleId: p.sourceArticleId, fetchedAt: p.fetchedAt, evidenceKind: p.evidenceKind,
          pubDate: p.pubDate, ts: isFinite(t) ? t : 0,
          topic: isKr ? 'kr' : feed.topic,  // 'korea' → 'kr' 정규화
          country: feed.country,
          tier: getServerNewsSourceTier(p.source || feed.source, feed.tier),
          feedTier: feed.tier,
          feedSource: feed.source,
          scheduleDates: schedules,
          scoringNowMs: cycle.endMs,
          newsCyclePolicy: cycle.policy,
          newsCycleStart: cycle.start,
          newsCycleEnd: cycle.end,
          newsCycleLabel: cycle.label,
          ...(feed.mover ? { mover: feed.mover.sym } : {}),
        };
        countMoverSubject(Object.assign(item, scoreServerNewsItem(item)));
        item.topic = newsHeadlineTopic(item);
        // Selection floor — off-topic headlines (a lacrosse team surfaced through a "Red Sea" query) and
        // low-quality sources are dropped before ranking instead of filling empty slots.
        if (!(item.topicHits > 0) || item.tier >= 4 || !(item.score > 0)) {
          const why = newsFloorDropReason(item);
          health.dropped[why] = (health.dropped[why] || 0) + 1;
          if (why === 'low-quality-source') health.lowQualitySources[item.source] = (health.lowQualitySources[item.source] || 0) + 1;
          continue;
        }
        health.kept += 1;
        if (isKr) { krItems.push(item); } else { items.push(item); }
      }
      health.status = !health.parsed ? 'empty' : !health.inWindow ? 'no-current' : 'ok';
    } catch (e) { health.status = 'error'; health.error = String(e?.message || e).slice(0, 120); /* 피드별 실패 무시 */ }
  }
  // 2026-10-19 data audit: the window is closed, but every refresh re-searched it from scratch and Google's `when:2d`
  // ranking drifts as the window ages, so the 10/19 bundle shrank from 40 to 32 between 01:21Z and 11:17Z and a manual
  // re-run once found 3. Articles the previous run already published for this same cycle stay candidates (re-scored
  // under the current rules, so a tightened filter still drops them); fresh results only add to the pool.
  for (const row of [...carriedNewsCandidates(carry, cycle), ...carriedIntradayCandidates(carryIntraday, cycle)]) {
    row.scheduleDates = schedules;
    countMoverSubject(Object.assign(row, scoreServerNewsItem(row)));
    row.topic = newsHeadlineTopic(row);
    if (!(row.topicHits > 0) || row.tier >= 4 || !(row.score > 0)) continue;
    (row.topic === 'kr' ? krItems : items).push(row);
  }
  liftReportedAssetMoves(items, moves); // the ledger's unusual asset moves, counted over the whole pool (krItems are Korean outlets' own lane)
  const { out, carriedPicked, carriedRows, laneHealth } = selectNewsBundle(items, krItems);
  Object.defineProperty(out, 'laneHealth', { value: laneHealth, enumerable: false });
  // The provisional intraday slot rides on the same array without entering its JSON (non-enumerable), so every
  // existing consumer of `news` keeps the canonical 08:00 bundle unchanged.
  // Published rows that came only from the previous run (no feed returned them this time): the receipt's `updated`.
  Object.defineProperty(out, 'carriedCount', { value: carriedPicked, enumerable: false });
  // A carried article counts toward this run's bundle but not as its feed answering: a feed that fails all day must not
  // look productive because its earlier articles are carried until the cycle rolls over.
  for (const row of out) { if (carriedRows.has(row)) continue; const health = feedHealth.find((h) => h.source === row.feedSource); if (health) health.selected += 1; }
  Object.defineProperty(out, 'feedHealth', { value: feedHealth, enumerable: false });
  Object.defineProperty(out, 'intraday', { value: selectNewsIntraday(intradayCandidates, { cycleEndMs: cycle.endMs, nowMs, canonical: out, moves }), enumerable: false }); // The run's clock, as the cycle
  Object.defineProperty(out, 'slotPool', { value: slotPool, enumerable: false }); // scripts/lib/market-timeline.mjs
  return out;
}

// The completed 08:00 KST bundle left a Korean session's events out until the next
// morning (KOSPI -5.46% on 10/13 had no headline all day). Articles published after the cut get a separate, provisional
// slot: tier 1-2 publishers only, the same clickbait/not-article/off-topic/stale filters and topic cap as the bundle,
// one slot per event (including events already in the bundle), a publisher at most a sixth of the slot, at most NEWS_INTRADAY_MAX. When the next
// 08:00 bundle is cut, these articles fall inside its window and leave this slot by construction.
export { NEWS_INTRADAY_MAX };
export const NEWS_INTRADAY_POLICY = 'kst-0800-after-provisional';
export const NEWS_INTRADAY_LABEL = '08:00 이후 장중 속보 · 잠정';
export function selectNewsIntraday(candidates, { cycleEndMs, nowMs = Date.now(), canonical = [], max = NEWS_INTRADAY_MAX, moves = [] } = {}) {
  if (!Number.isFinite(cycleEndMs)) return [];
  const scored = [];
  for (const raw of Array.isArray(candidates) ? candidates : []) {
    const ts = Number(raw?.ts);
    if (!raw?.title || !raw?.link || !Number.isFinite(ts) || ts < cycleEndMs || ts > nowMs + 15 * 60000) continue;
    const item = { ...raw, ts, scoringNowMs: nowMs };
    Object.assign(item, scoreServerNewsItem(item));
    item.topic = newsHeadlineTopic(item); // the topic the same article takes in the next 08:00 bundle
    if (!(item.topicHits > 0) || !(item.score > 0) || !(item.tier <= 2)) continue;
    scored.push(item);
  }
  liftReportedAssetMoves(scored, moves);
  scored.sort((a, b) => (b.score || 0) - (a.score || 0) || b.ts - a.ts);
  const seen = new Set((Array.isArray(canonical) ? canonical : []).map((row) => newsArticleKey(row)));
  const signatures = (Array.isArray(canonical) ? canonical : []).map((row) => newsHeadlineSignature(row?.title));
  const perSource = new Map();
  const sourceCap = Math.max(2, Math.ceil(max / 6)); // two of a 12-seat slot, five of thirty
  const topicCap = createNewsTopicCap();
  const picked = [];
  // As in the bundle (KR_SLOTS), Korean-session items take up to three slots first; the rest is score order.
  const take = (it) => {
    if (picked.length >= max) return;
    const title = cleanNewsTitle(it.title, it.source, it._sourceRaw);
    const key = newsArticleKey(it);
    const signature = newsHeadlineSignature(it.title);
    const publisher = String(it.source || '').trim().toLowerCase();
    if (seen.has(key) || (!isNewsRevisionRow(it) && signatures.some((other) => newsSameEvent(signature, other))) || (perSource.get(publisher) || 0) >= sourceCap || topicCap.full(title)) return;
    seen.add(key);
    signatures.push(signature);
    perSource.set(publisher, (perSource.get(publisher) || 0) + 1);
    topicCap.add(title);
    picked.push({
      title, link: it.link, source: it.source, publishedAt: new Date(it.ts).toISOString(),
      topic: newsDisplayTopic(title, it.topic), market: it.country, tier: it.tier, sourceTierLabel: serverNewsSourceTierLabel(it.tier),
      score: it.score, selectionReason: it.selectionReason, contentDepth: 'headline-only', provisional: true,
      ...(it.feedSource ? { feedSource: it.feedSource } : {}), // a carried row keeps its feed's lane (NEWS_LANES `feeds`)
      ...(it.verification ? { verification: it.verification } : {}),
    });
  };
  for (const it of krIndexStoryFirst(scored.filter((row) => row.country === 'kr'))) if (picked.length < 3) take(it);
  for (const it of scored) take(it);
  return picked.sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
}

// ── v51.15: 개별 종목 뉴스 enrichment — Google News RSS per-ticker → screener.json newsMemo ──
// _fetchRss + _parseRssXml 공용 헬퍼 기반으로 중복 없이 구현.
// 2026-10-13 news audit N01: the query was "<SYM> stock", so about one memo in five was another company's story
// (V → "NVDA vs AVGO", MA → MA Financial, DE → Edel SE, LIN → Lin Hsiu-ming, NOW → "Microsoft Now Has",
// LOW → "12-Year Low", BROS → Warner Bros.). The query now uses the company's core name, and a headline is kept
// only when it names the issuer (core name, "(SYM)", ":SYM", "$SYM" or "SYM stock"); otherwise the memo is empty.
export function tickerNewsCoreName(name) {
  const original = String(name || '').replace(/[’‘]/g, '\'').trim();
  let core = original.replace(/\s+Class\s+[A-C]$/i, '').replace(/\s+[A-C]$/, '');
  const suffix = /(?:,?\s+(?:Inc\.?|Incorporated|Corp\.?|Corporation|Co\.?|Company|Companies|Holdings?|Group|Ltd\.?|plc|PLC|N\.?V\.?|S\.?A\.?|AG|SE|Technologies|Technology|Tech|Systems|Platforms|Motor|Chase|Intl|International)|\s*&\s*Co\.?)$/;
  for (let prev = null; prev !== core && core;) { prev = core; core = core.replace(suffix, '').trim(); }
  return core || original;
}
export const TICKER_NEWS_WORD_SYMBOLS = new Set(['AI', 'IT', 'ON', 'ALL', 'NOW', 'SO', 'ARE', 'HAS', 'KEY', 'NET', 'APP', 'FAST', 'BE', 'LOW', 'CAT', 'DOW', 'ED', 'PEG', 'AN', 'ONE', 'OR', 'GO', 'MA', 'DE', 'LIN', 'BROS', 'CASH', 'GOLD', 'FUN', 'PLAY', 'MAIN', 'WELL', 'TECH', 'HOOD', 'PATH', 'RUN', 'SHOP', 'SNOW', 'TEAM', 'ZS', 'EV', 'US', 'UK', 'EU', 'CEO', 'IPO', 'ETF', 'GDP', 'CPI', 'FED']);
const _escTickerRe = (text) => String(text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** 'symbol' | 'name' | null — how (whether) the headline names this issuer. */
export function tickerNewsHeadlineNamesIssuer(title, sym, name) {
  const text = String(title || '').replace(/[’‘]/g, '\'');
  const S = String(sym || '').trim().toUpperCase();
  if (!text || !S) return null;
  const esc = _escTickerRe(S);
  // v59.45 (pipeline review P20-ISSUER-01): "$BRK.B" names the class-B line, not BRK; a sentence-final "$NVDA." still counts.
  const end = '(?![A-Za-z0-9]|\\.[A-Za-z0-9])';
  if (new RegExp(`\\$${esc}${end}|\\(\\s*(?:(?:NYSE|NASDAQ|Nasdaq|NYSEARCA|AMEX|OTC)\\s*:\\s*)?${esc}\\s*(?::\\s*(?:NYSE|NASDAQ|Nasdaq|NYSEARCA|AMEX|OTC)\\s*)?\\)|(?:NYSE|NASDAQ|Nasdaq|NYSEARCA|AMEX)\\s*:\\s*${esc}${end}`).test(text)) return 'symbol';
  // A ticker that is also a word or common abbreviation ("This AI Stock", "AI's power demand", "KEY stocks") does not
  // name its issuer by "SYM stock" / "SYM's"; those tickers need $SYM, (SYM) or an exchange prefix.
  if (S.length >= 2 && !TICKER_NEWS_WORD_SYMBOLS.has(S) && new RegExp(`(?:^|[^A-Za-z0-9$])${esc}(?=\\s+(?:Stock|stock|Shares|shares|Earnings|earnings)\\b|'s\\b)`).test(text)) return 'symbol';
  const core = tickerNewsCoreName(name);
  // A legal name shortened to one word ("Booking Holdings" → "Booking", "Cisco Systems" → "Cisco") must sit next
  // to a corporate cue (stock/shares/earnings/…), as an ordinary-word company name does.
  const shortened = core !== String(name || '').replace(/[’‘]/g, '\'').trim();
  return issuerNameMentioned(text, core, S, { requireCue: shortened }) ? 'name' : null;
}
const _kstMonthDay = (ms) => new Date(ms + KST_OFFSET_MS).toISOString().slice(5, 10);
export const TICKER_NEWS_MAX_AGE_MS = 3 * DAY_MS;
/**
 * N01/N05/N09/N10/N22: pick at most two recent headlines that name the issuer, from sources and page types the
 * market-news selection would also accept, one per event. Dates are KST; sources travel separately (never in the
 * memo text). Returns null when nothing qualifies (fail-closed: no memo rather than another company's story).
 */
export function selectTickerNewsMemo(items, { sym, name, nowMs = Date.now(), maxItems = 2 } = {}) {
  const candidates = (Array.isArray(items) ? items : [])
    .map((it) => ({ ...it, title: cleanNewsTitle(it?.title, it?.source, it?._sourceRaw).slice(0, 130) }))
    .filter((it) => it.title && Number.isFinite(it.ts) && it.ts > 0 && it.ts <= nowMs + 3600000 && nowMs - it.ts <= TICKER_NEWS_MAX_AGE_MS)
    .sort((a, b) => b.ts - a.ts);
  const picked = [];
  const signatures = [];
  for (const it of candidates) {
    if (picked.length >= maxItems) break;
    if (getServerNewsSourceTier(it.source, 3) >= 4) continue;
    if (SERVER_NEWS_NOT_ARTICLE_RE.test(it.title) || SERVER_NEWS_CLICKBAIT_RE.test(it.title) || serverNewsHeadlineMonthStale(it.title, nowMs)) continue;
    const issuerMatch = tickerNewsHeadlineNamesIssuer(it.title, sym, name);
    if (!issuerMatch) continue;
    const signature = newsHeadlineSignature(it.title);
    if (!isNewsRevisionRow(it) && signatures.some((other) => newsSameEvent(signature, other))) continue;
    signatures.push(signature);
    picked.push({ ...it, issuerMatch });
  }
  if (!picked.length) return null;
  return {
    memo: picked.map((it) => `[${_kstMonthDay(it.ts)}] ${it.title}`).join(' · '),
    sources: picked.map((it) => it.source || null),
    // Each title's own publication minute (UTC): the memo's [MM-DD] is a KST day, too coarse to tell a report before a
    // session's close from one after it, and the row's newsTs is the newest item's time, not every title's.
    at: picked.map((it) => `${new Date(it.ts).toISOString().slice(0, 16)}Z`),
    items: picked
  };
}

export async function fetchTickerNewsItems(sym, name, days) {
  const core = tickerNewsCoreName(name);
  const query = core ? `"${core}" stock when:${days || 3}d` : `${sym} stock when:${days || 3}d`;
  const url = 'https://news.google.com/rss/search?q=' + encodeURIComponent(query) + '&hl=en-US&gl=US&ceid=US:en';
  try { return { items: _parseRssXml(await _fetchRss(url, 8000), { limit: 15, titleLen: 220 }), error: null }; }
  catch (e) { return { items: [], error: String(e && e.message || e) }; }
}

// N04: the run cap stays at 90 requests; the targets rotate. The first ten universe names (the largest) are
// fetched every run and the rest move through in 80-name slices keyed by the 6-hour run slot, so every U.S. stock
// is reached within about ten runs (~2.5 days); a verified memo is kept for three days in between.
export const TICKER_NEWS_RUN_CAP = 90;
export const TICKER_NEWS_FIXED_HEAD = 10;
export const TICKER_NEWS_ROTATION_SLOT_MS = 6 * 3600000;
// The rotation reaches a stock once in about ten runs whatever it did that day, so a stock that fell 14% waited its
// turn for a memo. The session's notable movers are fetched in the run that publishes their move, on top of the cap.
export const TICKER_NEWS_MOVER_MAX = 30;
export function planTickerNewsTargets(eligible, nowMs = Date.now(), { cap = TICKER_NEWS_RUN_CAP, head = TICKER_NEWS_FIXED_HEAD, slotMs = TICKER_NEWS_ROTATION_SLOT_MS, movers = [] } = {}) {
  const list = [...new Set(Array.isArray(eligible) ? eligible : [])];
  if (list.length <= cap) return { targets: list, fixed: list.length, perRun: 0, cycleRuns: 1, offset: 0, movers: 0 };
  const fixed = list.slice(0, Math.min(head, cap));
  const rest = list.slice(fixed.length);
  const perRun = cap - fixed.length;
  const cycleRuns = Math.ceil(rest.length / perRun);
  const offset = (Math.floor(nowMs / slotMs) % cycleRuns) * perRun;
  const rotation = [...fixed, ...rest.slice(offset, offset + perRun)];
  const inRotation = new Set(rotation); const known = new Set(list);
  const extra = [...new Set(Array.isArray(movers) ? movers : [])].filter((sym) => known.has(sym) && !inRotation.has(sym)).slice(0, TICKER_NEWS_MOVER_MAX);
  return { targets: [...rotation, ...extra], fixed: fixed.length, perRun, cycleRuns, offset, movers: extra.length };
}

function _tickerNewsTimestampMs(value) {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
    const timestamp = value < 1e12 ? value * 1000 : value;
    return Number.isFinite(timestamp) && timestamp > 0 ? timestamp : null;
  }
  if (typeof value === 'string' && value.trim()) {
    const text = value.trim();
    if (/^\d+(?:\.\d+)?$/.test(text)) {
      const numeric = Number(text);
      const timestamp = numeric < 1e12 ? numeric * 1000 : numeric;
      return Number.isFinite(timestamp) && timestamp > 0 ? timestamp : null;
    }
    const timestamp = Date.parse(text);
    return Number.isFinite(timestamp) && timestamp > 0 ? timestamp : null;
  }
  if (value instanceof Date) {
    const timestamp = value.getTime();
    return Number.isFinite(timestamp) && timestamp > 0 ? timestamp : null;
  }
  return null;
}

// Keep publication/observation time separate from collection time. The RSS parser normally
// supplies `ts` derived from pubDate, but accepting either field keeps this boundary fail-closed
// when an upstream parser omits one representation or returns an invalid date.
export function deriveTickerNewsLineage(items, fetchedAt = new Date().toISOString()) {
  const fetchedTimestamp = _tickerNewsTimestampMs(fetchedAt);
  // v59.45 (pipeline review P20 기타): a publication stamp after the fetch (beyond the memo's one-hour allowance) is not
  // an observation; it cannot move the observed date forward.
  const timestamps = (Array.isArray(items) ? items : []).flatMap((item) => [
    _tickerNewsTimestampMs(item?.ts),
    _tickerNewsTimestampMs(item?.pubDate)
  ]).filter((timestamp) => timestamp != null && (fetchedTimestamp == null || timestamp <= fetchedTimestamp + 3600000));
  const latest = timestamps.length ? Math.max(...timestamps) : null;
  const newsObservedAt = latest == null ? null : new Date(latest).toISOString();
  const newsFetchedAt = fetchedTimestamp == null ? null : new Date(fetchedTimestamp).toISOString();
  return { newsObservedAt, newsTs: newsObservedAt, newsFetchedAt };
}
