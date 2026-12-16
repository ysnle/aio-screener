// 오늘's 왜 block (DESIGN 2026-12-02 §4): the session's moves with their reason as at most WHY_ROWS rows, one per company —
// the company, the reason of its move (move-reason.js: its own report first, else its group's move and cause, else its
// own reported story or events that point the move's way) with the count of the session's other company events
// (moreEventsText: "같은 날 소식 n건 더", never the reason), the company's move that session, and the report behind the reason with its link. No row
// without a move of the ledger (a company event alone explains no move: 12/4 "앤트로픽 암호 보안 계약·제휴") or without a
// reason, plus the session's ranked reports and a 24-hour asset's move (its session close, or its live move against that
// close), all in the ledger's materiality order. 브리핑's 움직인 것 and 뉴스's 사건 read the same rows; each row carries
// `reason` ({ kind, word, cause }) for the day narrative.
// A row carries only what precedes or sits inside the move it explains: a report published after the session's close
// (an after-close report of that day) is not a reason for the regular-session change. It is the row's `after` line —
// "장 마감 뒤 실적: 매출이 예상보다 2.0% 낮음, 시간외 +0.6%" — with its own reaction (earnings-summary.js, the
// reportReaction owner's words). Loaded with 오늘's face, never at boot.
import { claim, say, sayJoin, figureText, NOTHING } from '../../shared/claim.js';
import { EVENT_WORDS, COMPANY_EVENT_KIND, isUnlistedSubject, moreEventsText } from './company-event-words.js';
import { moverCauses } from './day-cause.js';
import { causeOf, causeTopicOf } from './cause-topics.js';
import { liveBasis } from './live-basis.js';
import { reasonText } from '../../news/reason-text.js';
import { moveReason, eventItems } from './move-reason.js';
import { closeSessionMarket } from '../session/close-series.js';
import { MOVER_BY_SYMBOL } from '../../briefing/market-movers.js';
import { withObjectParticle } from '../../content/korean-particle.js';
import { earningsSummary } from '../../briefing/earnings-summary.js';
import { reportMoment, weekdayBefore, reportReaction } from '../../briefing/brief-read.js';
import { resultPlain } from '../../entity/report-result.js';

export { reportMoment };

export const WHY_ROWS = 4;

// The latest earnings brief of `sym` on or before `asOf`, its first result clause (one figure at most) and its moment.
function reportOf(briefs, sym, asOf, calendar, afterHours) {
  const brief = (Array.isArray(briefs?.briefs) ? briefs.briefs : []).filter((row) => row?.kind === 'earnings' && row.symbol === sym
    && String(row.eventDate || '').slice(0, 10) <= asOf)
    // Of one day's briefs, the one with figures (12/3 SentinelOne: a pending 8-K brief without figures beside the calendar's).
    .sort((a, b) => String(b.eventDate).localeCompare(String(a.eventDate)) || (b.figures?.length || 0) - (a.figures?.length || 0))[0];
  const moment = brief ? reportMoment(brief, calendar) : reportMoment(null, calendar, { symbol: sym, date: asOf });
  const summary = brief ? earningsSummary(brief, { calendar, afterHours }) : null;
  // The result in the one wording 종목 and 브리핑 print (report-result.js resultPlain), its first side only.
  const result = brief ? resultPlain(brief) : null;
  const first = result?.text?.split(', ')[0] || '';
  const said = first ? { text: first, claims: result.claims.filter((one) => one.figures.some((figure) => first.includes(figureText(figure)))) } : NOTHING;
  const reaction = summary?.parts?.reaction;
  const reacted = reaction?.text ? reaction.text.split(/, | · /)[0] : '';
  const claims = reacted ? reaction.claims.filter((one) => one.figures.some((figure) => reacted.includes(figureText(figure)))) : [];
  // The reaction as a number column: its one figure and the word in front of it ("장전 -18.9%" → 장전, the claim).
  const figure = claims.length === 1 && claims[0].figures.length === 1 ? claims[0].figures[0] : null;
  const priced = figure && Number.isFinite(figure.value) && reacted.endsWith(figureText(figure))
    ? { claim: claims[0], value: figure.value, word: reacted.slice(0, -figureText(figure).length).trim() } : null;
  return { found: !!brief, name: brief?.nameKo || '', day: brief ? String(brief.eventDate).slice(0, 10) : asOf, moment, said,
    good: !!result?.good, bad: !!result?.bad, reaction: reacted ? { text: reacted, claims } : NOTHING, priced };
}

const md = (date) => `${Number(date.slice(5, 7))}/${Number(date.slice(8, 10))}`;

/**
 * Confirmed S&P 500 reports around the last close, newest day first, then index weight:
 * [{ sym, name, when, title, result }] — `result` the plain result, the reaction so far and the guidance, said. 오늘's
 * 오늘 밤 block prints them as the last session's results (Salesforce 12/2 → 장전 -9.0% on 12/3).
 */
export function afterCloseReports(briefs, asOf, { calendar = null, afterHours = null, limit = 2, day = null, nowMs = Date.now() } = {}) {
  if (!asOf) return [];
  // Keep the result through its first regular close, only when the published reaction confirms the exact session.
  const all = Array.isArray(briefs?.briefs) ? briefs.briefs : [];
  const calendarRows = Array.isArray(calendar?.earnings) ? calendar.earnings : [];
  const dateOf = (brief) => String(brief.eventDate || '').slice(0, 10);
  const weight = (brief) => Number(calendarRows.find((row) => row?.symbol === brief.symbol && row.date === dateOf(brief))?.indexWeight) || 0;
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/New_York' }).format(nowMs);
  const candidates = all.filter((brief) => {
    if (brief?.kind !== 'earnings' || !(weight(brief) > 0)) return false;
    const date = dateOf(brief);
    const moment = reportMoment(brief, calendar);
    if (moment === 'bmo') return (date === today || date === asOf) && Date.parse(brief.publishedAt) <= nowMs;
    return moment === 'amc' && (date === asOf || (date < asOf && brief.reaction?.basis === 'close' && brief.reaction.firstDate === asOf));
  });
  return candidates.sort((a, b) => dateOf(b).localeCompare(dateOf(a)) || weight(b) - weight(a) || (b.figures?.length || 0) - (a.figures?.length || 0))
    .map((brief) => {
      const reportDay = dateOf(brief);
      const report = reportOf(briefs, brief.symbol, reportDay, calendar, afterHours);
      const summary = earningsSummary(brief, { calendar, afterHours });
      const guidance = summary?.parts?.guidance;
      const detail = summary?.rows.filter((row) => row.value && row.value !== '-' && (row.metric === 'revenue' || (!row.metric && /[0-9]/.test(row.value) && !/[a-z]{4,}/i.test(row.value))))
        .slice(0, 2).map((row) => row.label + ' ' + row.value).join(' · ');
      const guided = guidance?.text ? guidance.text.split(', ')[0] : '';
      // A latest trade carries its time in Korea, so the next morning does not read it as now.
      const at = Date.parse(reportReaction(brief.reaction || null, afterHours, brief.symbol, { reportDay })?.extendedAt || '');
      const kst = Number.isFinite(at) && !/^첫 거래일/.test(report.reaction.text || '') ? new Date(at + 9 * 3600000).toISOString() : '';
      const traded = kst ? say('{r}({d} {t} 체결)', { r: report.reaction, d: md(kst.slice(0, 10)), t: kst.slice(11, 16) }) : report.reaction;
      // What the reports say the price answered (cause-topics.js: "sinks 10% on weak … revenue forecast" → 다음 분기 전망 부진).
      const reason = day ? subjectCause(day, brief.symbol, reportDay) : null;
      // A reported guidance reason stands for the guidance figure, so the line keeps three figures at most (DESIGN §1-2).
      const guideReason = reason?.topic?.startsWith('guidance');
      const result = sayJoin([report.said.text ? report.said : NOTHING, traded.text ? traded : NOTHING,
        guided && !guideReason ? { text: guided, claims: guidance.claims.filter((one) => one.figures.some((figure) => guided.includes(figureText(figure)))) } : NOTHING,
        guideReason ? say(`보도는 ${withObjectParticle(reason.word)} 이유로 꼽습니다`) : NOTHING], ', ');
      const name = brief.nameKo || brief.symbol;
      return { sym: brief.symbol, name, when: md(reportDay) + (reportMoment(brief, calendar) === 'bmo' ? ' 장 시작 전' : ' 장 마감 뒤'), title: `${name} 실적`, detail, result };
    }).filter((row, i, rows) => row.result.text && rows.findIndex((r) => r.sym === row.sym && r.result.text) === i).slice(0, limit);
}

const RANKED = ['lead', 'major'];

// A cause record (cause-topics.js) as the row's report: the headline the 보도 link opens, its Korean title and the topic word.
function reportOfCause(day, cause) {
  const report = cause ? (day.facts || []).find((row) => row?.id === cause.reportId) : null;
  if (!report) return null;
  const link = report.src?.link || '';
  return { title: /[가-힣]/.test(report.titleKo || '') ? report.titleKo : '', word: cause.word, plainKo: cause.plainKo, topic: cause.topic, link: /^https?:\/\//.test(link) ? link : null };
}

// A 24-hour asset's move: its live move against the session's close (facts.js: basis 'live', closeDate = the session),
// else its own close of the session's date (12/4 bitcoin −14.0%, the day's largest move, had no row): its own row in the
// rows' one grammar — the asset, the reason the ledger links ("암호 보안 우려 보도", none without a cause), the move in the
// number column with its basis under it when it is live ("12/2 종가 대비 · 22:40"; a print past the "지금" age names its day).
function assetRow(day, fact, nowMs) {
  const live = fact.basis === 'live';
  const cause = reportOfCause(day, causeOf(day, fact));
  const measure = live ? 'liveChange' : 'change1d';
  const change = claim({ subject: `asset:${fact.asset}`, measure, asOf: fact.date, figures: [{ value: fact.change, unit: 'pct', basis: measure, label: fact.label }] });
  const what = cause ? say('{w} 보도', { w: cause.word }) : NOTHING;
  const stamp = live ? liveBasis(fact, nowMs) : null;
  const basis = !stamp ? '' : stamp.at ? `${stamp.close} · ${stamp.at}` : stamp.close;
  return { sym: null, asset: fact.asset, page: 'fxbond', view: 'assets', ids: [fact.id], label: fact.label, what, more: 0, moreText: '', others: [], after: NOTHING,
    move: change, basis, change: fact.change, results: false, materiality: fact.materiality || 0, evented: false, cause,
    reason: { kind: cause ? 'own' : 'none', word: what.text, cause },
    said: sayJoin([what.text ? say('{n} {w}', { n: fact.label, w: what }) : say('{n}', { n: fact.label }), basis ? say('{m}({b})', { m: change, b: basis }) : say('{m}', { m: change })], ' · ') };
}

// A company's report row without a move of its own: the cause its headlines of the session name (Salesforce 12/2 "sinks
// 10% on weak earnings and revenue forecast" → 다음 분기 전망 부진), as the move facts carry theirs.
function subjectCause(day, sym, asOf) {
  const headlines = (day.facts || []).filter((row) => row?.kind === 'headline' && (row.subjects || []).includes(sym) && row.date >= asOf);
  const found = causeTopicOf(headlines);
  return found ? reportOfCause(day, { reportId: found.headline.id, word: found.word, plainKo: found.plainKo, topic: found.topic }) : null;
}

export function whyRows(day, { limit = WHY_ROWS, briefs = null, calendar = null, afterHours = null, nowMs = Date.now() } = {}) {
  const asOf = day?.sessions?.us;
  const all = Array.isArray(day?.facts) ? day.facts : [];
  const facts = all.filter((fact) => fact?.date === asOf);
  if (!asOf || !facts.length) return [];
  // The ledger's 24-hour assets: a live move against this session's close (dated the observation day), else the asset's
  // own close of the session's date.
  const assets = all.filter((fact) => fact?.kind === 'price' && RANKED.includes(fact.rank) && Number.isFinite(fact.change)
    && (fact.basis === 'live' ? fact.closeDate === asOf : !fact.basis && fact.date === asOf && closeSessionMarket(fact.asset) === null)).map((fact) => assetRow(day, fact, nowMs));
  // A company's Korean name: its own event record's, the brief's, else the quote's.
  const nameOf = new Map();
  for (const fact of [...(Array.isArray(day?.companyEvents) ? day.companyEvents : []), ...all]) if (fact?.kind === COMPANY_EVENT_KIND && fact.subjects?.[0] && fact.label && !nameOf.has(fact.subjects[0])) nameOf.set(fact.subjects[0], fact.label);
  const rows = new Map();
  const row = (sym) => {
    if (!rows.has(sym)) rows.set(sym, { sym, label: nameOf.get(sym) || MOVER_BY_SYMBOL[sym]?.nameKo || '', ids: [], results: false, materiality: 0 });
    return rows.get(sym);
  };
  for (const fact of facts) {
    const sym = fact.subjects?.[0];
    if (sym && fact.kind === 'brief' && fact.briefKind === 'earnings' && RANKED.includes(fact.rank)) {
      // A report of this session the ledger ranks (C3AI, 세일즈포스 after the 12/2 close): its own row, told by its timing.
      const entry = row(sym);
      entry.label ||= fact.label;
      entry.results = true;
      entry.ids.push(fact.id);
      entry.materiality = Math.max(entry.materiality, fact.materiality || 0);
    }
  }
  const moves = new Map(facts.filter((fact) => fact.kind === 'stock-move' && fact.subjects?.[0]).map((fact) => [fact.subjects[0], fact]));
  // A company the ledger holds a shown event of with its session move but no ranked move fact (AMD 웨이모 +8.4%): the
  // event's move stands for it. Its events weigh in its row's place, as the move's own materiality does.
  const eventWeight = new Map();
  for (const fact of facts) {
    const sym = fact.subjects?.[0];
    if (!sym || !(fact.kind === COMPANY_EVENT_KIND || (fact.kind === 'event' && RANKED.includes(fact.rank)))) continue;
    if (!eventItems(day, sym, asOf).length) continue;
    eventWeight.set(sym, Math.max(eventWeight.get(sym) || 0, fact.materiality || 0));
    if (fact.kind === COMPANY_EVENT_KIND && Number.isFinite(fact.change) && !moves.has(sym)) moves.set(sym, { id: null, subjects: [sym], label: fact.label, change: fact.change, materiality: fact.materiality || 0 });
  }
  const headlines = new Map(facts.filter((fact) => fact.kind === 'headline').map((fact) => [fact.id, fact]));
  const attributed = moverCauses(day, asOf);
  for (const [sym, move] of moves) {
    const entry = row(sym);
    entry.materiality = Math.max(entry.materiality, move.materiality || 0, eventWeight.get(sym) || 0);
    // The company's report before or inside the session (the day before, after its close — MongoDB 12/1 → 12/2 -19.4%),
    // or after this session's close, is its own row's report.
    const report = reportOf(briefs, sym, asOf, calendar, afterHours);
    if (report.found && (report.day === asOf || (report.day === weekdayBefore(asOf) && report.moment === 'amc'))) { entry.results = true; entry.label ||= report.name; }
  }
  const linkOf = (id) => { const link = headlines.get(id)?.src?.link || null; return /^https?:\/\//.test(String(link || '')) ? link : null; };
  const out = [];
  for (const entry of rows.values()) {
    const move = moves.get(entry.sym);
    const moved = Number.isFinite(move?.change) ? move.change : null;
    const label = entry.label || move?.label || entry.sym;
    let after = NOTHING;
    let reacted = null;
    let what = NOTHING;
    let cause = null;
    let marketCause = null;
    let reason = { kind: 'none', word: '', cause: null };
    let also = [];
    if (entry.results) {
      // The report: before the session it explains (its reason, dated), inside it, or after its close (the `after` line).
      const report = reportOf(briefs, entry.sym, asOf, calendar, afterHours);
      // The session's other company events; its results event is this row's report itself.
      also = eventItems(day, entry.sym, asOf).filter((item) => item.kind !== 'results').map((item) => item.label);
      // A report row's own headlines may name why the price answered the result the other way (다음 분기 전망 부진).
      const guided = subjectCause(day, entry.sym, asOf);
      const guide = guided && guided.topic.startsWith('guidance') ? guided : null;
      // The price against the numbers, said once (UiPath 12/4: a beat and −8.5%).
      const against = Number.isFinite(moved) && ((report.good && moved < 0) ? '호실적에도 하락' : (report.bad && moved > 0) ? '부진한 실적에도 상승' : '');
      if (report.found && report.day === weekdayBefore(asOf) && report.moment === 'amc') {
        what = report.said.text ? say('{d} 장 마감 뒤 실적: {r}', { d: md(report.day), r: report.said }) : say('{d} 장 마감 뒤 실적', { d: md(report.day) });
      } else if (report.day === asOf && report.moment === 'amc') {
        // Without a session move of its own the row is the report: its result is the reason and its reaction the number
        // ("C3AI | 장 마감 뒤 실적: 매출이 예상보다 2.7% 낮음 | 장전 -18.9%"), the same grammar as every other row.
        if (!Number.isFinite(moved) && report.priced) {
          reacted = report.priced;
          what = report.said.text ? say('장 마감 뒤 실적: {r}', { r: report.said }) : say('장 마감 뒤 실적 발표', {});
        } else {
          const parts = [report.said.text ? report.said : NOTHING, report.reaction.text ? report.reaction : NOTHING];
          after = parts.some((part) => part.text) ? sayJoin([say('장 마감 뒤 실적:', {}), sayJoin(parts, ', ')], ' ') : say('장 마감 뒤 실적 발표', {});
        }
      } else what = report.said.text ? say('실적: {r}', { r: report.said }) : say('{w}', { w: EVENT_WORDS.results });
      if (what.text && guide) what = say('{t}, {w}', { t: what, w: guide.word });
      else if (what.text && against) what = say('{t}, {a}', { t: what, a: against });
      cause = guide;
      reason = { kind: 'report', word: what.text ? '실적' : '', cause: guide ? { topic: guide.topic, word: guide.word } : null };
      // A session move with its report after the close: the move's own reason too, when it has one.
      if (!what.text && Number.isFinite(moved)) {
        const read = moveReason(day, entry.sym, { session: asOf, change: moved, attributed: attributed.get(entry.sym) || null });
        // Its results event is the after-close report on its own line, never the session's reason.
        const reportOnly = read.kind === 'event' && read.items.every((item) => item.kind === 'results');
        if (read.kind !== 'none' && !reportOnly) { what = say('{w}', { w: read.word }); reason = { kind: read.kind, word: read.word, cause: read.cause }; also = read.also; }
      }
    } else if (Number.isFinite(moved)) {
      const read = moveReason(day, entry.sym, { session: asOf, change: moved, attributed: attributed.get(entry.sym) || null });
      if (read.kind === 'none') continue;
      // An article without a specific event label may still have an observed peer move.
      const coMove = read.group ? read.group.label + ' 동반 ' + read.group.verb : '';
      what = say('{w}', { w: reasonText(read.word) || coMove || read.word });
      reason = { kind: read.kind, word: read.word, cause: read.cause };
      also = read.also;
      const own = read.attributed ? attributed.get(entry.sym) : null;
      const topical = read.cause?.reportId ? reportOfCause(day, read.cause) : null;
      cause = own ? { title: own.title, word: own.word, link: linkOf(own.id) } : topical;
      // The attributed report of a move whose reason is its group's: the market's headline, not the row's.
      const market = !own && attributed.get(entry.sym);
      if (market) marketCause = { title: market.title, word: market.word, link: linkOf(market.id) };
    }
    if (!what.text && !after.text) continue;
    const change = Number.isFinite(moved) ? claim({ subject: `stock:${entry.sym}`, measure: 'oneDayChange', asOf, figures: [{ value: moved, unit: 'pct', basis: 'oneDayChange', label: entry.sym }] })
      : reacted ? reacted.claim : null;
    // The number's basis when it is not the session's close-to-close change: the reaction's own word (장전, 시간외).
    const basis = !Number.isFinite(moved) && reacted ? reacted.word : '';
    const number = change ? (basis ? say('{b} {m}', { b: basis, m: change }) : say('{m}', { m: change })) : NOTHING;
    // An unlisted lab (`@ANTHROPIC`) has no stock page: its row is a plain name.
    out.push({ sym: entry.sym, listed: !isUnlistedSubject(entry.sym), label, what, more: also.length, moreText: moreEventsText(also.length), others: also, after,
      ids: [...entry.ids, ...(move?.id ? [move.id] : [])],
      move: change, basis, change: Number.isFinite(moved) ? moved : reacted ? reacted.value : null, results: entry.results, cause, marketCause, reason, materiality: entry.materiality, evented: reason.kind === 'event',
      said: sayJoin([what.text ? say('{n} {w}', { n: label, w: what }) : say('{n}', { n: label }), number, after], ' · ') });
  }
  // The ledger's order (facts.js materiality: the lead first), then the size of the move.
  return [...assets, ...out].sort((a, b) => b.materiality - a.materiality || Math.abs(b.change ?? 0) - Math.abs(a.change ?? 0)).slice(0, limit);
}
