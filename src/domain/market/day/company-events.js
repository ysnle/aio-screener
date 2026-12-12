// The leading companies' own events of a day, as typed records every reader shares (market-day.json facts of kind
// 'company-event'). Without them "NVIDIA–SpaceX orbital data center" and "Nvidia's 15
// announcements" were in twelve channel posts and no data.json row, Cerebras–Nvidia was a news row but no fact, so no
// face and no chat answer carried them. The leaders are derived, not listed: the largest index weights (S&P 500 and
// KOSPI), the leaders of the AI-chain themes (semiconductors, AI infrastructure, optical, power), and the market-mover
// list the earnings briefs tier by (market-movers.js). For each leader and day an event is read from
//   (1) the collected news rows, by the one headline rule (news/headline-event.js headlineEventKind),
//   (2) the channel digest's extracted event signals (kind 'event': who, counterparty, what, when — never the post text),
//   (3) the official results filings already summarised (event-briefs.json, kind 'earnings').
// One event told by several reports is one record with its corroboration count; no provider is named on a face.
// The AI·반도체·데이터센터 대표 기업 (news/ai-leaders.js) are leaders too, the unlisted labs
// (OpenAI, Anthropic, xAI) by their company-graph node with no symbol; a lab's record names the listed companies the
// company graph already links to it (`linked`), never a guessed ticker. Each record carries its evidence grade.
import { headlineEventKind } from '../../news/headline-event.js';
import { AI_LEADERS } from '../../news/ai-leaders.js';
import { companyMatcher } from '../../briefing/news-picks.js';
import { MARKET_MOVERS, MOVER_BY_SYMBOL } from '../../briefing/market-movers.js';
import { readRowNumber } from '../../../data/contracts/screener.js';
import { claim, say, sayJoin, NOTHING } from '../../shared/claim.js';
import { shortDate } from '../../content/date-labels.js';
import { isoDay } from '../../shared/session-date.js';
import { COMPANY_EVENT_KIND, EVENT_WORDS, EVENT_TOPICS, MORE_EVENTS, eventGrade, eventShown, isUnlistedSubject } from './company-event-words.js';
// The fixed words live in company-event-words.js (the faces that print a stored event load them alone); re-exported here.
export { COMPANY_EVENT_KIND, EVENT_WORDS, EVENT_TOPICS, isUnlistedSubject };

/** The theme ids whose leaders are leaders here: AI chips, AI infrastructure, optical networking, power. */
export const LEADER_THEMES = Object.freeze(['semiconductor', 'ai_infra', 'photonics', 'utilities']);
export const LEADER_LIMITS = Object.freeze({ indexTop: 20, krTop: 8, themeTop: 20 });

const KIND_OF_HEADLINE = Object.freeze({ deal: 'deal', product: 'product', guidance: 'results', regulatory: 'regulatory', capital: 'capital', statement: 'statement', research: 'research' });
const RUMOR = /(?:임박|협상\s?중|가능성|검토|추진|\btalks\b|\bnears?\b|\bweighs?\b|\bconsider(?:s|ing)?\b|\brumou?r)/i;

/** The event id of a headline or an extracted line: 'deal' | 'product' | 'results' | 'regulatory' | 'capital' | null. */
export function companyEventKind({ title = '', titleKo = '' } = {}) {
  return KIND_OF_HEADLINE[headlineEventKind({ title, titleKo })] || null;
}

// Counterparties that are not listed in the universe (private companies, agencies) — a fixed vocabulary, printed in Korean.
export const COUNTERPARTIES = Object.freeze([
  // A private company is the other side of a deal or a launch; "SpaceX, CoreWeave tap structured deals" names two
  // borrowers, not a CoreWeave–SpaceX financing.
  ['SpaceX', /space\s?x|스페이스\s?X/i, '스페이스X', ['deal', 'product']], ['Cerebras', /cerebras|세레브라스/i, '세레브라스', ['deal', 'product']], ['OpenAI', /open\s?ai|오픈\s?AI/i, '오픈AI', ['deal', 'product']],
  ['Anthropic', /anthropic|앤트로픽|앤스로픽/i, '앤트로픽', ['deal', 'product']], ['xAI', /\bxAI\b/, 'xAI', ['deal', 'product']], ['Waymo', /\bwaymo\b|웨이모/i, '웨이모', ['deal', 'product']],
  ['USGov', /\b(?:US|U\.S\.) government|trump administration|미국? 정부|미 정부/i, '미 정부', ['deal', 'capital']],
  ['Congress', /\bcongress\b|lawmakers|\bsenate\b|\bhouse (?:panel|committee)\b|의회|상원|하원/i, '미 의회', ['regulatory']], ['Commerce', /commerce department|lutnick|상무부|러트닉/i, '미 상무부', ['deal', 'regulatory', 'capital']],
  // A country is the other side of a deal or a regulatory step, not of a launch ("…모델 출시, 중국 규제 우려 속").
  ['Israel', /\bisrael\b|이스라엘/i, '이스라엘', ['deal', 'regulatory', 'capital']], ['China', /\bchina\b|중국/i, '중국', ['deal', 'regulatory', 'capital']]
]);
// A person who speaks for one company (a hearing of its CEO is the company's regulatory step).
const PEOPLE = Object.freeze([['NVDA', /jensen huang|젠슨\s?황/i], ['AMD', /lisa su|리사\s?수/i]]);

const upper = (sym) => String(sym || '').toUpperCase();

/**
 * The leader set: Map symbol → { sym, why: string[] } — 'index' (S&P 500 top weights), 'kr-index' (KOSPI top
 * weights), 'theme:<id>' (a leader of an AI-chain theme), 'mover' (the market-mover list), 'ai-leader' (news/ai-leaders.js:
 * a listed member by symbol, an unlisted lab by its company-graph node, e.g. '@OPENAI').
 */
export function leaderSet({ themes = [], indexWeights = [], krWeights = null, movers = MARKET_MOVERS, limits = LEADER_LIMITS, aiLeaders = AI_LEADERS } = {}) {
  const out = new Map();
  const add = (sym, why) => { const key = upper(sym).replace('-', '.'); if (!key) return; const row = out.get(key) || { sym: key, why: [] }; if (!row.why.includes(why)) row.why.push(why); out.set(key, row); };
  [...(Array.isArray(indexWeights) ? indexWeights : [])].sort((a, b) => (Number(b.weight) || 0) - (Number(a.weight) || 0)).slice(0, limits.indexTop).forEach((row) => add(row.sym, 'index'));
  const kospi = krWeights?.markets?.KOSPI?.rows || [];
  kospi.slice(0, limits.krTop).forEach((row) => { if (/^\d{6}$/.test(String(row.code || ''))) add(`${row.code}.KS`, 'kr-index'); });
  for (const theme of Array.isArray(themes) ? themes : []) if (LEADER_THEMES.includes(theme?.id)) (theme.leaders || []).slice(0, limits.themeTop).forEach((sym) => add(sym, `theme:${theme.id}`));
  for (const mover of movers) if (Number(mover.tier) <= 2) add(mover.sym, 'mover');
  for (const member of aiLeaders) add(member.sym || member.node, 'ai-leader');
  return out;
}

/** The AI-set member of a leader key (a symbol or an unlisted lab's node), or null. */
const aiMemberOf = (key) => AI_LEADERS.find((row) => upper(row.sym || row.node) === upper(key)) || null;

/**
 * The one name a ledger fact prints for a company: its Korean name (the movers table, the shared ticker-name registry
 * `koreanNames`, the AI set), else the ticker — never the universe's English legal name ("Advanced Micro Devices" stood
 * beside "엔비디아" in the 12/4 rows).
 */
export const companyDisplayName = (sym, koreanNames = {}) => MOVER_BY_SYMBOL[sym]?.nameKo || koreanNames?.[sym] || aiMemberOf(sym)?.ko || String(sym || '');

/**
 * The listed companies the company graph (public-data/company-profiles/graph.json, entity/company-graph.js) links to an
 * unlisted lab — suppliers, buyers and partners its stories name, most-stated first — at most `max`. Rivals are no
 * beneficiaries. Empty without the graph: nothing is inferred.
 */
export function linkedListed(graph, node, { max = 6 } = {}) {
  const id = Object.keys(graph?.nodes || {}).find((key) => upper(key) === upper(node));
  if (!id) return [];
  const count = new Map();
  for (const edge of Array.isArray(graph.edges) ? graph.edges : []) {
    if (edge?.kind === 'rival' || (edge?.from !== id && edge?.to !== id)) continue;
    const other = edge.from === id ? edge.to : edge.from;
    if (!other || String(other).startsWith('@') || graph.nodes?.[other]?.private) continue;
    count.set(other, (count.get(other) || 0) + (Array.isArray(edge.said) ? edge.said.length : 1));
  }
  return [...count].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, max).map(([sym]) => sym);
}

export { eventGrade, eventShown };

const channelOfPost = (post) => String(post || '').split('/')[0].toLowerCase() || String(post || '');
const etDate = (ms) => new Date(ms - 5 * 3600000).toISOString().slice(0, 10);
const stampOf = (row) => { const ms = Date.parse(row?.pubDate || row?.eventTime || row?.at || ''); return Number.isFinite(ms) ? ms : NaN; };
/** The fixed-vocabulary counterparty a text names for an event: an entry bound to event kinds (the US government for a
 *  stake, Congress for a hearing) only for those kinds. */
export function counterpartyFor(text, event, self = null) {
  return COUNTERPARTIES.find(([id, re, , kinds]) => (!kinds || kinds.includes(event)) && !sameCompany(id, self) && re.test(String(text || ''))) || null;
}
// A fixed-vocabulary counterparty that is the subject itself (Anthropic's own launch names Anthropic) is no counterparty.
const sameCompany = (id, self) => {
  if (!self) return false;
  const member = AI_LEADERS.find((row) => upper(row.sym || row.node) === upper(self));
  return upper(id) === upper(self) || (!!member && (member.re.test(String(id)) || upper(`@${id}`) === upper(member.node || '')));
};
const counterpartyOf = (text, self, matchers, event) => {
  const fixed = counterpartyFor(text, event, self);
  if (fixed) return { id: fixed[0], name: fixed[2] };
  const other = matchers.find(([sym, re]) => sym !== self && re.test(text));
  return other ? { id: other[0], name: null, sym: other[0] } : null;
};
const topicOf = (text) => { const hit = EVENT_TOPICS.find(([, re]) => re.test(text)); return hit ? hit[0] : null; };
// A headline leads with a company when its name sits in the title's first 48 characters.
const LEAD_CHARS = 48;
const leadsWith = (title, re) => { const head = String(title || '').slice(0, LEAD_CHARS); return !!head && (typeof re?.test === 'function') && re.test(head); };

/**
 * The day's company events of the leaders, as market-day facts: { id, kind: 'company-event', subjects: [sym], label,
 * date (ET), event, counterparty: { id, name, sym? } | null, topic, reports: { news, telegram, official }, corroboration,
 * change (the company's one-day move, %, from the screener row), unconfirmed, why (the leader reasons) }.
 */
export function companyEventFacts({ koreanNames = {}, leaders = new Map(), news = [], signals = [], briefs = null, screener = null, universe = [], graph = null, nowMs = Date.now(), windowHours = 36 } = {}) {
  const names = new Map(universe.map((item) => [upper(item.sym), item.name || item.sym]));
  const matchers = [...leaders.keys()].filter((sym) => !/\.K[SQ]$/.test(sym)).map((sym) => {
    // An AI-set member is named by its products and people too (Trainium, Siri, DeepMind, Amodei); a lab only so.
    const member = aiMemberOf(sym);
    if (member) return [sym, member.re];
    const mover = MOVER_BY_SYMBOL[sym];
    const base = companyMatcher(sym, (mover?.newsNames || [])[0] || names.get(sym) || '', { aliases: mover?.newsNames || [] });
    const person = PEOPLE.find(([owner]) => owner === sym)?.[1];
    return base ? [sym, person ? { test: (text) => base.test(text) || person.test(text) } : base] : null;
  }).filter(Boolean);
  const aiOnly = (sym) => { const why = leaders.get(sym)?.why || []; return why.length > 0 && why.every((reason) => reason === 'ai-leader'); };
  const records = new Map();
  const from = nowMs - windowHours * 3600000;
  const put = (sym, { event, counterparty, topic, date, source, report, lineage = report, unconfirmed = false, filing = null }) => {
    // An unlisted lab files no results: "WSJ reports OpenAI fourth-quarter revenue weakness" is a report on its revenue
    // (cause-topics.js ai-revenue), not its 실적 발표 (12/4 printed "오픈AI 실적 발표" as an event row).
    if (event === 'results' && isUnlistedSubject(sym)) return;
    // One counterparty, one event that day: NVIDIA–SpaceX told as a partnership and as a product launch is one record, filed
    // under the kind most of its reports name. Two detail topics stay two records (12/11 NVDA and Congress: an export rule
    // and a hearing were one record of corroboration 4); a report without a topic joins the first record it fits.
    const base = counterparty?.id ? `${sym}|cp:${counterparty.id}|${date}` : `${sym}|${event}|${date}`;
    const fits = (row) => !topic || !row.topic || row.topic === topic;
    const key = [...records.keys()].find((id) => id.startsWith(`${base}|`) && fits(records.get(id))) || `${base}|${topic || '-'}`;
    const row = records.get(key) || { sym, event, counterparty, topic, date, kinds: new Map(), reports: { news: new Set(), telegram: new Set(), official: new Set() }, lineages: { news: new Set(), telegram: new Set(), official: new Set() }, unconfirmed: true };
    row.reports[source].add(report);
    row.lineages[source].add(lineage);
    row.kinds.set(event, (row.kinds.get(event) || 0) + 1);
    row.event = [...row.kinds].sort((a, b) => b[1] - a[1])[0][0];
    row.unconfirmed = row.unconfirmed && unconfirmed;
    if (!row.topic && topic) row.topic = topic;
    if (filing && !row.filing) row.filing = filing;
    records.set(key, row);
  };
  // (1) collected news rows (each also-reported outlet counts once more).
  const seen = new Set();
  for (const row of Array.isArray(news) ? news : []) {
    const at = stampOf(row);
    const title = String(row?.title || '');
    if (!title || !Number.isFinite(at) || at < from || at > nowMs + 3600000 || seen.has(row.link || title)) continue;
    seen.add(row.link || title);
    const event = companyEventKind({ title, titleKo: row.titleKo || '' });
    if (!event) continue;
    const text = `${title} ${row.titleKo || ''}`;
    // A member that is a leader only as an AI-set member is the subject only when the headline leads with it: "CRDO Stock
    // Gets Hit … Jefferies Says SpaceX Demand Didn't Show Up in Guidance" is Credo's story, not a SpaceX results event.
    const leads = (sym, re) => !aiOnly(sym) || leadsWith(title, re) || leadsWith(row.titleKo, re);
    const subjects = matchers.filter(([sym, re]) => re.test(text) && leads(sym, re)).map(([sym]) => sym);
    // One record per headline: under the first leader in the set's order (index, KOSPI, themes, movers), the other leader
    // its counterparty — Marvell–Lumentum is one event, not one per side.
    for (const sym of subjects.slice(0, 1)) {
      const counterparty = counterpartyOf(text, sym, matchers, event);
      // One story and the outlets that re-carried it (`also`) are one lineage: more copies are no more confirmation.
      const story = row.link || title;
      put(sym, { event, counterparty, topic: topicOf(text), date: etDate(at), source: 'news', report: story, unconfirmed: RUMOR.test(title) || row.verification === 'unconfirmed' });
      for (const also of Array.isArray(row.also) ? row.also : []) put(sym, { event, counterparty, topic: topicOf(text), date: etDate(at), source: 'news', report: also.link || also.title, lineage: story, unconfirmed: RUMOR.test(title) });
    }
  }
  // (2) channel event signals: typed facts only. An unlisted lab's signal carries its node (`entity`), not a ticker.
  for (const signal of Array.isArray(signals) ? signals : []) {
    const who = upper(signal?.ticker || signal?.entity);
    if (signal?.kind !== 'event' || !leaders.has(who)) continue;
    const at = Date.parse(signal.at || '') || Date.parse(`${signal.date}T12:00:00Z`);
    if (!Number.isFinite(at) || at < from || at > nowMs + 3600000) continue;
    const counterparty = signal.counterparty ? (COUNTERPARTIES.find(([id]) => id === signal.counterparty) ? { id: signal.counterparty, name: COUNTERPARTIES.find(([id]) => id === signal.counterparty)[2] }
      : { id: signal.counterparty, name: null, sym: signal.counterparty }) : null;
    // A channel is one lineage however many of its posts repeat the event ('channel/123' post ids).
    for (const post of [signal.post, ...(signal.posts || [])].filter(Boolean)) put(who, { event: signal.event, counterparty, topic: signal.topic || null, date: etDate(at), source: 'telegram', report: post, lineage: channelOfPost(post), unconfirmed: !!signal.unconfirmed });
  }
  // (3) official results filings summarised by the brief producer.
  for (const brief of Array.isArray(briefs?.briefs) ? briefs.briefs : []) {
    if (brief?.kind !== 'earnings' || !leaders.has(upper(brief.symbol)) || brief.source?.kind !== 'T1_OFFICIAL') continue;
    const at = Date.parse(brief.publishedAt || '');
    if (!Number.isFinite(at) || at < from || at > nowMs + 3600000) continue;
    put(upper(brief.symbol), { event: 'results', counterparty: null, topic: null, date: brief.publishedDateOnly ? brief.eventDate : etDate(at), source: 'official', report: brief.id });
  }
  for (const filing of Array.isArray(briefs?.periodicFilings) ? briefs.periodicFilings : []) {
    const sym = upper(filing?.symbol);
    const date = isoDay(filing?.date);
    const at = Date.parse(filing?.acceptedAt || `${date}T00:00:00-05:00`);
    if (!sym || (!leaders.has(sym) && !names.has(sym)) || !date || !Number.isFinite(at) || at < from || at > nowMs
      || !/^(?:10-[QK]|20-F|40-F)(?:\/A)?$/.test(filing.form) || !isEdgarFilingUrl(filing.url)) continue;
    put(sym, { event: 'filing', topic: filing.form, date, source: 'official', report: filing.accession, filing: { form: filing.form, url: filing.url } });
  }
  const out = [];
  // Two topics with one counterparty on one day are two records: their ids carry the topic (a lone record keeps its id).
  const split = new Map();
  for (const id of records.keys()) { const base = id.slice(0, id.lastIndexOf('|')); split.set(base, (split.get(base) || 0) + 1); }
  for (const [key, row] of records) {
    const cpId = row.counterparty?.id ? `${row.counterparty.id}${split.get(key.slice(0, key.lastIndexOf('|'))) > 1 && row.topic ? `/${row.topic}` : ''}` : null;
    const reports = { news: row.reports.news.size, telegram: row.reports.telegram.size, official: row.reports.official.size };
    // Independent lineages: stories (an article and its re-carriers), channels, filings. The corroboration counts these.
    const sources = { stories: row.lineages.news.size, channels: row.lineages.telegram.size, filings: row.lineages.official.size };
    const corroboration = sources.stories + sources.channels + sources.filings;
    const data = row.event === 'filing' ? null : screener?.data?.[row.sym] || null;
    const change = data ? readRowNumber(data, 'ret1d') : null;
    // The session the move is of (the screener's last US or KR session), kept so a carried record never prints a later
    // session's move as its own day's.
    const changeSession = String((/\.(KS|KQ)$/.test(row.sym) ? screener?.factorSessionDateByMarket?.KR : screener?.factorSessionDateByMarket?.US) || data?.factorSessionDate || '').slice(0, 10) || null;
    const mover = MOVER_BY_SYMBOL[row.sym];
    const nameOf = (sym) => companyDisplayName(sym, koreanNames);
    const cp = row.counterparty ? { ...row.counterparty, name: row.counterparty.name || (row.counterparty.sym ? nameOf(row.counterparty.sym) : null) } : null;
    const unlisted = isUnlistedSubject(row.sym);
    out.push({ id: `company-event:${row.sym}:${row.event}:${cpId || row.topic || '-'}:${row.date}`, kind: COMPANY_EVENT_KIND, subjects: [row.sym, ...(cp?.sym ? [cp.sym] : [])],
      label: mover?.nameKo || nameOf(row.sym), date: row.date, event: row.event, counterparty: cp, topic: row.topic || null, reports, sources, corroboration, grade: eventGrade(reports, sources),
      ...(unlisted ? { listed: false, linked: linkedListed(graph, row.sym) } : {}),
      ...(row.filing ? { filing: row.filing } : {}),
      change: Number.isFinite(change) ? Math.round(change * 100) / 100 : null, changeSession: Number.isFinite(change) ? changeSession : null, unconfirmed: row.unconfirmed && reports.official === 0, why: leaders.get(row.sym)?.why || [], topics: [],
      weight: Math.min(4, corroboration) + (reports.official ? 2 : 0) });
  }
  return out.sort((a, b) => b.weight - a.weight || a.label.localeCompare(b.label)).slice(0, 60);
}

export const isEdgarFilingUrl = (url) => /^https:\/\/www\.sec\.gov\/Archives\/edgar\/data\/\d+\/\d{18}\/\d{10}-\d{2}-\d{6}-index\.html$/.test(url || '');

/**
 * One Korean line for an event, in the app's own words (no post or headline text): "엔비디아·스페이스X 계약·제휴
 * (우주 컴퓨팅)". The move and the report count are the reader's (claims), not part of the line.
 */
export function companyEventLine(fact) {
  if (fact?.kind !== COMPANY_EVENT_KIND) return '';
  const topic = EVENT_TOPICS.find(([id]) => id === fact.topic)?.[2] || null;
  const who = fact.counterparty?.name ? `${fact.label}·${fact.counterparty.name}` : fact.label;
  if (fact.event === 'filing' && fact.filing?.form) return `${who} ${fact.filing.form} 제출`;
  return `${who} ${EVENT_WORDS[fact.event] || '발표'}${topic ? ` (${topic})` : ''}${fact.unconfirmed ? ', 미확인 보도' : ''}`;
}

/** The theme group a reader files an event under: 반도체 / AI 인프라 / 광통신 / 전력 / 빅테크 / 기타. */
export function companyEventGroup(fact) {
  const why = fact?.why || [];
  if (why.includes('theme:semiconductor')) return '반도체';
  if (why.includes('theme:ai_infra')) return 'AI 인프라';
  if (why.includes('theme:photonics')) return '광통신';
  if (why.includes('theme:utilities')) return '전력';
  if (why.includes('index') || why.includes('mover')) return '빅테크·대형주';
  if (why.includes('kr-index')) return '한국 대형주';
  if (why.includes('ai-leader')) return 'AI 대표 기업';
  return '기타';
}

/**
 * What carried an event, by lineage: "기사 1건 · 한 채널 전언", "채널 3곳 전언", "공시 1건". Articles are counted as
 * articles; channels as channels however many posts each ran. A record carried from before `sources` was stored names
 * its channel posts as posts ("채널 글 3건"), never a channel count it does not have.
 */
export function eventSourcesSaid(fact, subject = `stock:${fact?.subjects?.[0] || ''}`) {
  const reports = fact?.reports || {};
  const sources = fact?.sources || null;
  const n = (value, label) => claim({ subject, measure: 'eventReportCount', asOf: fact?.date, figures: [{ value, unit: 'level', digits: 0, basis: 'eventReportCount', label }] });
  const parts = [];
  if (fact?.event === 'filing') return say('공시 {c}건', { c: n(reports.official || 1, '공시') });
  if (reports.news > 0) parts.push(say('기사 {c}건', { c: n(reports.news, '기사') }));
  if (reports.official > 0) parts.push(say('공시 {c}건', { c: n(reports.official, '공시') }));
  if (reports.telegram > 0) {
    if (!sources) parts.push(say('채널 글 {c}건', { c: n(reports.telegram, '채널 글') }));
    else if (sources.channels === 1) parts.push(say('한 채널 전언'));
    else parts.push(say('채널 {c}곳 전언', { c: n(sources.channels, '채널') }));
  }
  return parts.length ? sayJoin(parts, ' · ') : NOTHING;
}

/** How many US sessions of company events market-day.json keeps (the 종목 page's 회사 소식). */
export const COMPANY_EVENT_LOG_SESSIONS = 5;
const LOG_LIMIT = 200;

/** The first of the last `sessions` US session dates in history rows ({ date }), or null. */
export function eventLogSince(history, sessions = COMPANY_EVENT_LOG_SESSIONS) {
  const dates = [...new Set((Array.isArray(history) ? history : []).map((row) => isoDay(row?.date)).filter(Boolean))].sort();
  return dates.length ? dates[Math.max(0, dates.length - sessions)] : null;
}

/**
 * The company-event log the producer carries from run to run (market-day.json `companyEvents`): the run's own company-event
 * facts plus the previous log's, by id (the newer record wins), kept from the first of the last five US sessions in
 * `history` on. The news and channel inputs reach back about a day, so a week of a company's events exists only here.
 */
export function companyEventLog(previous, facts, { history = [], sessions = COMPANY_EVENT_LOG_SESSIONS } = {}) {
  const since = eventLogSince(history, sessions);
  const byId = new Map();
  for (const fact of [...(Array.isArray(previous) ? previous : []), ...(Array.isArray(facts) ? facts : [])]) {
    if (fact?.kind === COMPANY_EVENT_KIND && fact.id && (!since || String(fact.date) >= since)) byId.set(fact.id, fact);
  }
  return [...byId.values()].sort((a, b) => String(b.date).localeCompare(String(a.date)) || (b.materiality || 0) - (a.materiality || 0)).slice(0, LOG_LIMIT);
}

/**
 * The rows every reader prints (오늘, 브리핑, 테마, 종목, the chat): the ledger's company events of the latest US session
 * and after — or, with `since`, the carried log's from that date on — each shown when an article or a filing carries it or
 * at least two channel posts repeat it. Sorted by materiality (by date first with `since`).
 * Each row: { sym, date, label, word, line, group, said (claim-typed: the line, the company's move that day, "보도 n건"),
 * parts: { date, line, move, count } (the same pieces, for a row laid out in columns) }.
 */
export function leaderEventRows(day, { limit = 12, symbol = null, since = null, perCompany = false } = {}) {
  const today = Array.isArray(day?.facts) ? day.facts.filter((fact) => fact?.kind === COMPANY_EVENT_KIND) : [];
  const pool = since ? [...new Map([...(Array.isArray(day?.companyEvents) ? day.companyEvents : []), ...today].map((fact) => [fact.id, fact])).values()] : today;
  const session = day?.sessions?.us || null;
  const from = since || session;
  const sorted = pool.filter((fact) => fact?.kind === COMPANY_EVENT_KIND && eventShown(fact) && (!from || String(fact.date) >= from) && (!symbol || fact.subjects?.includes(upper(symbol))))
    .sort((a, b) => (since ? String(b.date).localeCompare(String(a.date)) : 0) || (b.materiality || 0) - (a.materiality || 0) || (b.corroboration || 0) - (a.corroboration || 0));
  // perCompany: one row per company and day — its most material event — carrying how many more it had (`more`), so one
  // company's several events of a day do not fill a short list.
  const more = new Map();
  const picked = perCompany ? sorted.filter((fact) => {
    const key = `${fact.subjects?.[0]}|${fact.date}`;
    if (more.has(key)) { more.set(key, more.get(key) + 1); return false; }
    more.set(key, 0);
    return true;
  }) : sorted;
  return picked
    .slice(0, limit)
    .map((fact) => {
      const sym = fact.subjects[0];
      // An unlisted lab is a company subject with no stock page; its row names the listed companies linked to it.
      const unlisted = isUnlistedSubject(sym);
      const subject = unlisted ? `company:${sym}` : `stock:${sym}`;
      // The move is the company's on its own session (changeSession); dated beside it when that is not the event's day.
      const moveSession = fact.changeSession || session || fact.date;
      const move = Number.isFinite(fact.change) ? claim({ subject, measure: 'oneDayChange', asOf: moveSession, figures: [{ value: fact.change, unit: 'pct', basis: 'oneDayChange', label: sym }] }) : null;
      const line = companyEventLine(fact);
      const parts = { date: say('{d}', { d: shortDate(fact.date) }), line: say('{l}', { l: line }), move: !move ? NOTHING : moveSession !== fact.date ? say('{n} {s} {m}', { n: fact.label, s: shortDate(moveSession), m: move }) : say('{n} {m}', { n: fact.label, m: move }), count: eventSourcesSaid(fact, subject) };
      const said = sayJoin([say('{d} {l}', { d: shortDate(fact.date), l: line }), parts.move, parts.count], ' · ');
      const extra = more.get(`${sym}|${fact.date}`) || 0;
      if (extra && !unlisted) parts.more = say(MORE_EVENTS, { n: claim({ subject, measure: 'eventCount', asOf: fact.date, figures: [{ value: extra, unit: 'level', digits: 0, basis: 'eventCount', label: '사건' }] }) });
      return { sym, date: fact.date, label: fact.label, word: EVENT_WORDS[fact.event] || '', line, said, parts, group: companyEventGroup(fact), more: extra, listed: !unlisted, linked: fact.linked || [], grade: fact.grade || eventGrade(fact.reports, fact.sources), sourceUrl: isEdgarFilingUrl(fact.filing?.url) ? fact.filing.url : null };
    });
}
