// 오늘's 왜 block (DESIGN 2026-12-02 §4): the session's events as at most WHY_ROWS rows, one per company — the company,
// its top event in the ledger's own words (the scheduled event's label, else a company event: counterparty and event
// word, company-events.js) with "외 n건" for the rest, the company's move that session, and the report behind the top
// event with its link (day-cause.js moverCauses, kept only when it tells that event). No row without an event or an
// attributed report, plus the session's ranked after-close reports and a 24-hour asset's live move against its close, all
// in the ledger's materiality order. 브리핑's 움직인 것 and 뉴스's 사건 read the same rows.
// A row carries only what precedes or sits inside the move it explains: a report published after the session's close
// (an after-close report of that day) is not a reason for the regular-session change. It is the row's `after` line —
// "장 마감 뒤 실적: 매출이 예상보다 2.0% 낮음, 시간외 +0.6%" — with its own reaction (earnings-summary.js, the
// reportReaction owner's words). Loaded with 오늘's face, never at boot.
import { claim, say, sayJoin, figureText, NOTHING } from '../../shared/claim.js';
import { EVENT_WORDS, EVENT_TOPICS, COMPANY_EVENT_KIND, isUnlistedSubject } from './company-event-words.js';
import { moverCauses } from './day-cause.js';
import { earningsSummary } from '../../briefing/earnings-summary.js';
import { reportMoment, plainResult, weekdayBefore, reportReaction } from '../../briefing/brief-read.js';

export { reportMoment, plainResult };

export const WHY_ROWS = 4;
// A company event is shown as leaderEventRows shows it: an article or a filing carries it, or two channel posts repeat it.
const shown = (fact) => (fact.reports?.news || 0) + (fact.reports?.official || 0) >= 1 || (fact.reports?.telegram || 0) >= 2;
const EVENT_ORDER = Object.freeze(['results', 'deal', 'product', 'capital', 'regulatory', 'statement', 'research']);

// The latest earnings brief of `sym` on or before `asOf`, its first result clause (one figure at most) and its moment.
function reportOf(briefs, sym, asOf, calendar, afterHours) {
  const brief = (Array.isArray(briefs?.briefs) ? briefs.briefs : []).filter((row) => row?.kind === 'earnings' && row.symbol === sym
    && String(row.eventDate || '').slice(0, 10) <= asOf).sort((a, b) => String(b.eventDate).localeCompare(String(a.eventDate)))[0];
  const moment = brief ? reportMoment(brief, calendar) : reportMoment(null, calendar, { symbol: sym, date: asOf });
  const summary = brief ? earningsSummary(brief, { calendar, afterHours }) : null;
  const result = summary?.parts?.result;
  const first = result?.text?.split(', ')[0] || '';
  const said = first ? plainResult({ text: first, claims: result.claims.filter((one) => one.figures.some((figure) => first.includes(figureText(figure)))) }) : NOTHING;
  const reaction = summary?.parts?.reaction;
  const reacted = reaction?.text ? reaction.text.split(/, | · /)[0] : '';
  const claims = reacted ? reaction.claims.filter((one) => one.figures.some((figure) => reacted.includes(figureText(figure)))) : [];
  // The reaction as a number column: its one figure and the word in front of it ("장전 -18.9%" → 장전, the claim).
  const figure = claims.length === 1 && claims[0].figures.length === 1 ? claims[0].figures[0] : null;
  const priced = figure && Number.isFinite(figure.value) && reacted.endsWith(figureText(figure))
    ? { claim: claims[0], value: figure.value, word: reacted.slice(0, -figureText(figure).length).trim() } : null;
  return { found: !!brief, name: brief?.nameKo || '', day: brief ? String(brief.eventDate).slice(0, 10) : asOf, moment, said,
    reaction: reacted ? { text: reacted, claims } : NOTHING, priced };
}

const md = (date) => `${Number(date.slice(5, 7))}/${Number(date.slice(8, 10))}`;

/**
 * The S&P 500 members that reported after `asOf`'s close (their answer is the next session's), heaviest first:
 * [{ sym, name, when, title, result }] — `result` the plain result, the reaction so far and the guidance, said. 오늘's
 * 오늘 밤 block prints them as the last session's results (Salesforce 12/2 → 장전 -9.0% on 12/3).
 */
export function afterCloseReports(briefs, asOf, { calendar = null, afterHours = null, limit = 2 } = {}) {
  if (!asOf) return [];
  const weight = (sym) => Number((Array.isArray(calendar?.earnings) ? calendar.earnings : []).find((row) => row?.symbol === sym && row.date === asOf)?.indexWeight) || 0;
  return (Array.isArray(briefs?.briefs) ? briefs.briefs : [])
    .filter((brief) => brief?.kind === 'earnings' && String(brief.eventDate || '').slice(0, 10) === asOf && weight(brief.symbol) > 0 && reportMoment(brief, calendar) === 'amc')
    .sort((a, b) => weight(b.symbol) - weight(a.symbol)).slice(0, limit)
    .map((brief) => {
      const report = reportOf(briefs, brief.symbol, asOf, calendar, afterHours);
      const guidance = earningsSummary(brief, { calendar, afterHours })?.parts?.guidance;
      const guided = guidance?.text ? guidance.text.split(', ')[0] : '';
      // A latest trade carries its time in Korea, so the next morning does not read it as now.
      const at = Date.parse(reportReaction(brief.reaction || null, afterHours, brief.symbol, { reportDay: asOf })?.extendedAt || '');
      const kst = Number.isFinite(at) && !/^첫 거래일/.test(report.reaction.text || '') ? new Date(at + 9 * 3600000).toISOString() : '';
      const traded = kst ? say('{r}({d} {t} 체결)', { r: report.reaction, d: md(kst.slice(0, 10)), t: kst.slice(11, 16) }) : report.reaction;
      const result = sayJoin([report.said.text ? report.said : NOTHING, traded.text ? traded : NOTHING,
        guided ? { text: guided, claims: guidance.claims.filter((one) => one.figures.some((figure) => guided.includes(figureText(figure)))) } : NOTHING], ', ');
      const name = brief.nameKo || brief.symbol;
      return { sym: brief.symbol, name, when: `${md(asOf)} 장 마감 뒤`, title: `${name} 실적`, result };
    }).filter((row) => row.result.text);
}

// A report about the top event: its title names the event's counterparty or a word of its label. A market-wide headline
// that only mentions the company ("Nvidia 등 AI 주식, 손실 만회…") is the market's, not the row's.
function tellsEvent(title, top) {
  const text = String(title || '');
  if (!text || !top) return false;
  if (top.who && text.includes(top.who)) return true;
  return String(top.label || '').split(/\s+/).filter((word) => word.length >= 2 && !/^(계약|제휴|발표|조사|실적)/.test(word)).some((word) => text.includes(word));
}

const RANKED = ['lead', 'major'];
const kst = (iso) => { const at = Date.parse(iso || ''); return Number.isFinite(at) ? new Date(at + 9 * 3600000).toISOString() : ''; };

// What the reports the ledger links to a 24-hour asset's move are about, in fixed words (the record keeps the headline):
// the topic most of the linked headlines name, table order on a tie. Bitcoin 12/3 −12.3%: "Quantum stocks surge as
// encryption risk fears grip crypto market" and "Bitcoin Tumbles on Fears AI Could Crack Crypto" → 양자 암호 위험.
export const ASSET_CAUSE_TOPICS = Object.freeze([
  ['quantum', /quantum|post-quantum|encryption|crack(?:s|ing)?\s+(?:crypto|bitcoin|encryption)|양자|암호\s?(?:해독|위험)/i, '양자 암호 위험'],
  ['liquidation', /liquidat|leverag(?:e|ed) (?:unwind|flush)|청산/i, '레버리지 청산'],
  ['etf-flows', /\betfs?\b[^.]{0,40}\b(?:outflows?|inflows?|redemptions?)\b|ETF[^.]{0,20}(?:유출|유입)/i, 'ETF 자금 유출입'],
  ['regulation', /\bsec\b|regulat|crackdown|\bban\b|규제|단속/i, '규제'],
  ['hack', /\bhack(?:ed|ers?)?\b|exploit|stolen|해킹|탈취/i, '해킹']
]);
/** The linked headlines' topic: { word, headline } (the headline the row's 보도 link opens), or null when none names one. */
export function assetCauseTopic(headlines) {
  const rows = (Array.isArray(headlines) ? headlines : []).filter((row) => row?.title || row?.titleKo);
  const hits = ASSET_CAUSE_TOPICS.map(([id, re, word]) => ({ id, word, rows: rows.filter((row) => re.test(`${row.title || ''} ${row.titleKo || ''}`)) })).filter((hit) => hit.rows.length);
  const top = hits.sort((a, b) => b.rows.length - a.rows.length)[0];
  if (!top) return null;
  const headline = [...top.rows].sort((a, b) => (b.materiality || 0) - (a.materiality || 0) || String(b.at || '').localeCompare(String(a.at || '')))[0];
  return { id: top.id, word: top.word, headline };
}

// A 24-hour asset's live move against the session's close (facts.js: basis 'live', closeDate = the session): its own row
// in the rows' one grammar — the asset, the reason the ledger links ("양자 암호 위험 보도", none without a linked topic),
// the move in the number column with its basis under it ("12/2 종가 대비 · 22:40").
function liveRow(day, fact) {
  const at = kst(fact.observedAt);
  const linked = new Set((day.links || []).filter((link) => link.to === fact.id).map((link) => link.from));
  const topic = assetCauseTopic((day.facts || []).filter((row) => row?.kind === 'headline' && linked.has(row.id)));
  const report = topic?.headline || null;
  const link = report?.src?.link || '';
  const change = claim({ subject: `asset:${fact.asset}`, measure: 'liveChange', asOf: fact.date, figures: [{ value: fact.change, unit: 'pct', basis: 'liveChange', label: fact.label }] });
  const what = topic ? say('{w} 보도', { w: topic.word }) : NOTHING;
  const basis = at ? `${md(fact.closeDate)} 종가 대비 · ${at.slice(11, 16)}` : `${md(fact.closeDate)} 종가 대비`;
  return { sym: null, asset: fact.asset, page: 'fxbond', view: 'assets', ids: [fact.id], label: fact.label, what, more: 0, others: [], after: NOTHING,
    move: change, basis, change: fact.change, results: false, materiality: fact.materiality || 0, evented: false,
    cause: report ? { title: /[가-힣]/.test(report.titleKo || '') ? report.titleKo : '', word: topic.word, link: /^https?:\/\//.test(link) ? link : null } : null,
    said: sayJoin([what.text ? say('{n} {w}', { n: fact.label, w: what }) : say('{n}', { n: fact.label }), say('{m}({b})', { m: change, b: basis })], ' · ') };
}

export function whyRows(day, { limit = WHY_ROWS, briefs = null, calendar = null, afterHours = null } = {}) {
  const asOf = day?.sessions?.us;
  const all = Array.isArray(day?.facts) ? day.facts : [];
  const facts = all.filter((fact) => fact?.date === asOf);
  if (!asOf || !facts.length) return [];
  // The ledger's live moves of 24-hour assets against this session's close (dated the observation day, not the session).
  const live = all.filter((fact) => fact?.kind === 'price' && fact.basis === 'live' && fact.closeDate === asOf && RANKED.includes(fact.rank) && Number.isFinite(fact.change)).map((fact) => liveRow(day, fact));
  const rows = new Map();
  const row = (sym) => {
    if (!rows.has(sym)) rows.set(sym, { sym, label: '', events: [], kinds: new Map(), topics: new Map(), ids: [], change: null, materiality: 0, cause: null });
    return rows.get(sym);
  };
  for (const fact of facts) {
    const sym = fact.subjects?.[0];
    if (!sym) continue;
    if (fact.kind === COMPANY_EVENT_KIND && shown(fact)) {
      const entry = row(sym);
      entry.label ||= fact.label;
      const list = entry.kinds.get(fact.event) || [];
      // An unconfirmed counterparty stays in the evidence (the ledger, 종목's 회사 소식), not on the face row.
      if (fact.counterparty?.name && !fact.unconfirmed) list.push(fact.counterparty.name);
      else if (!fact.counterparty?.name) list.push(null);
      entry.kinds.set(fact.event, list);
      // What an unnamed event is about (company-events.js EVENT_TOPICS: 의회 청문회, AI 칩).
      const topic = EVENT_TOPICS.find(([id]) => id === fact.topic)?.[2];
      if (topic) entry.topics.set(fact.event, [...new Set([...(entry.topics.get(fact.event) || []), topic])]);
      if (Number.isFinite(fact.change) && entry.change == null) entry.change = fact.change;
      entry.materiality = Math.max(entry.materiality, fact.materiality || 0);
    } else if (fact.kind === 'event' && RANKED.includes(fact.rank) && fact.label) {
      const entry = row(sym);
      entry.events.push(fact.label);
      entry.materiality = Math.max(entry.materiality, fact.materiality || 0);
    } else if (fact.kind === 'brief' && fact.briefKind === 'earnings' && RANKED.includes(fact.rank)) {
      // A report of this session the ledger ranks (C3AI, 세일즈포스 after the 12/2 close): its own row, told by its timing.
      const entry = row(sym);
      entry.label ||= fact.label;
      if (!entry.kinds.has('results')) entry.kinds.set('results', []);
      entry.ids.push(fact.id);
      entry.materiality = Math.max(entry.materiality, fact.materiality || 0);
    }
  }
  const moves = new Map(facts.filter((fact) => fact.kind === 'stock-move' && fact.subjects?.[0]).map((fact) => [fact.subjects[0], fact]));
  const headlines = new Map(facts.filter((fact) => fact.kind === 'headline').map((fact) => [fact.id, fact]));
  for (const [sym, cause] of moverCauses(day, asOf)) {
    const move = moves.get(sym);
    const entry = rows.get(sym) || (move ? row(sym) : null);
    if (!entry) continue;
    const link = headlines.get(cause.id)?.src?.link || null;
    entry.cause = { title: cause.title, word: cause.word, link: /^https?:\/\//.test(String(link || '')) ? link : null };
    entry.materiality = Math.max(entry.materiality, move?.materiality || 0);
  }
  // A large move with a report behind it the ledger did not file as an event: the company's report before or inside
  // the session (the day before, after its close — MongoDB 12/1 → 12/2 -19.4%), or after this session's close.
  for (const [sym, move] of moves) {
    if (rows.get(sym)?.kinds.has('results') || !Number.isFinite(move.change)) continue;
    const report = reportOf(briefs, sym, asOf, calendar, afterHours);
    const prior = report.day === weekdayBefore(asOf) && report.moment === 'amc';
    if (!report.found || !(report.day === asOf || prior)) continue;
    const entry = row(sym);
    entry.label ||= report.name; // the brief's Korean name over the quote's English one
    entry.kinds.set('results', []);
    entry.materiality = Math.max(entry.materiality, move.materiality || 0);
  }
  const out = [];
  for (const entry of rows.values()) {
    const move = moves.get(entry.sym);
    if (Number.isFinite(move?.change)) entry.change = move.change;
    entry.materiality = Math.max(entry.materiality, move?.materiality || 0);
    // A scheduled event of the company (the hearing) stands for its regulatory company event, which reports the same thing.
    if (entry.events.length) entry.kinds.delete('regulatory');
    // The report: inside or before the session it explains, or after its close (then the `after` line, not a reason).
    let after = NOTHING;
    let reacted = null;
    const items = entry.events.map((label) => ({ label, said: say('{w}', { w: label }) }));
    for (const kind of EVENT_ORDER.filter((name) => entry.kinds.has(name))) {
      if (kind === 'results') {
        const report = reportOf(briefs, entry.sym, asOf, calendar, afterHours);
        if (report.found && report.day === weekdayBefore(asOf) && report.moment === 'amc') {
          // The previous session's after-close report comes before this session's move: its reason, dated.
          items.push({ label: EVENT_WORDS.results, said: report.said.text ? say('{d} 장 마감 뒤 실적: {r}', { d: md(report.day), r: report.said }) : say('{d} 장 마감 뒤 실적', { d: md(report.day) }) });
          continue;
        }
        if (report.day === asOf && report.moment === 'amc') {
          // Without a session move of its own the row is the report: its result is the reason and its reaction the number
          // ("C3AI | 장 마감 뒤 실적: 매출이 예상보다 2.7% 낮음 | 장전 -18.9%"), the same grammar as every other row.
          if (!Number.isFinite(moves.get(entry.sym)?.change) && !Number.isFinite(entry.change) && report.priced) {
            reacted = report.priced;
            items.unshift({ label: EVENT_WORDS.results, said: report.said.text ? say('장 마감 뒤 실적: {r}', { r: report.said }) : say('장 마감 뒤 실적 발표', {}) });
            continue;
          }
          const parts = [report.said.text ? report.said : NOTHING, report.reaction.text ? report.reaction : NOTHING];
          after = sayJoin([say('장 마감 뒤 실적:', {}), sayJoin(parts, ', ')], ' ');
          if (!parts.some((part) => part.text)) after = say('장 마감 뒤 실적 발표', {});
          continue;
        }
        items.push({ label: EVENT_WORDS.results, said: report.said.text ? say('실적: {r}', { r: report.said }) : say('{w}', { w: EVENT_WORDS.results }) });
        continue;
      }
      const who = entry.kinds.get(kind);
      const named = who.filter(Boolean);
      // Only unconfirmed counterparties: the event is not on the face.
      if (!named.length && !who.includes(null)) continue;
      if (!named.length) {
        const about = (entry.topics.get(kind) || []).join('·');
        const word = about ? `${about} ${kind === 'regulatory' ? '규제·조사' : EVENT_WORDS[kind]}` : EVENT_WORDS[kind];
        items.push({ label: word, said: say('{w}', { w: word }) });
        continue;
      }
      for (const name of named) items.push({ label: `${name} ${EVENT_WORDS[kind]}`, who: name, said: say('{w}', { w: `${name} ${EVENT_WORDS[kind]}` }) });
    }
    if (!items.length && !entry.cause && !after.text) continue;
    const label = entry.label || move?.label || entry.sym;
    const top = items[0] || null;
    // The report link belongs to the top event only when it tells that event; a market-wide headline is the market's.
    const cause = entry.cause && (!top || tellsEvent(entry.cause.title, top)) ? entry.cause : null;
    const marketCause = entry.cause && !cause ? entry.cause : null;
    const what = top ? top.said : cause ? say('{w}', { w: cause.word }) : NOTHING;
    const change = Number.isFinite(entry.change) ? claim({ subject: `stock:${entry.sym}`, measure: 'oneDayChange', asOf, figures: [{ value: entry.change, unit: 'pct', basis: 'oneDayChange', label: entry.sym }] })
      : reacted ? reacted.claim : null;
    // The number's basis when it is not the session's close-to-close change: the reaction's own word (장전, 시간외).
    const basis = !Number.isFinite(entry.change) && reacted ? reacted.word : '';
    const number = change ? (basis ? say('{b} {m}', { b: basis, m: change }) : say('{m}', { m: change })) : NOTHING;
    // An unlisted lab (`@ANTHROPIC`) has no stock page: its row is a plain name.
    out.push({ sym: entry.sym, listed: !isUnlistedSubject(entry.sym), label, what, more: Math.max(0, items.length - 1), others: items.slice(1).map((item) => item.label), after,
      ids: [...entry.ids, ...(move ? [move.id] : [])],
      move: change, basis, change: Number.isFinite(entry.change) ? entry.change : reacted ? reacted.value : null, results: entry.kinds.has('results'), cause, marketCause, materiality: entry.materiality, evented: !!top,
      said: sayJoin([what.text ? say('{n} {w}', { n: label, w: what }) : say('{n}', { n: label }), number, after], ' · ') });
  }
  // The ledger's order (facts.js materiality: the lead first), then the size of the move.
  return [...live, ...out].sort((a, b) => b.materiality - a.materiality || Math.abs(b.change ?? 0) - Math.abs(a.change ?? 0)).slice(0, limit);
}
