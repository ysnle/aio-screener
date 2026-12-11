// QA-CHAT-EVAL-CLAUDE-01: replays answers through the chat's publication path without the model, and counts what the
// reader would get wrong. The path is the panel's (src/ai/response/request-pipeline.js _aioRunAIResponsePipeline): the
// answer plan parsed from the raw text, the publication filters against the material, the rendered text, and the header
// line from the same inputs the pipeline hands summarizeAnswerLimitations. Works against any checkout of src/ai/response
// (the HEAD copy measures "before"); a module without visibleRemovals is replayed the way the pipeline called it then.
//
// Counts: sourcedDeleted (a sourced figure missing from the published text), inventedKept (an invented figure published),
// holes (an orphan continuation published, an answer or a paragraph opening with a linking word whose antecedent was
// withheld, "둘째" without "첫째", a heading with no body), falseNotices (a withheld-figure line on an answer the reader sees
// whole), wrongNotices (a line that does not name the count of what was withheld, or no line when something was).
const HEADER_WITHHELD = /뺐습니다|빼고/;
const LINKING_START = /^(?:\*\*)?(?:그런데|그래서|그러나|하지만|다만|또한|따라서|그러므로|즉|반면|게다가|결국|둘째|셋째)[,\s]/;

export function replayCase(modules, item, { nowMs = Date.parse('2026-12-06T09:00:00Z') } = {}) {
  const { publication: pub, ledger, renderer } = modules;
  const audit = ledger.parseAnswerPlanText(item.answer, { currentSensitive: true });
  const published = pub.buildPublishableAnswerPlan(audit.plan, [], true, { nowMs, referenceText: item.reference, entities: item.entities || [], nameEntries: item.nameEntries || {}, searchCitations: [], toolBasis: null });
  const visible = renderer.renderAnswerPlan(published.plan, { format: 'text' });
  const counts = published.filterCounts || {};
  // The pipeline's limitation reasons (request-pipeline.js): a removed figure sentence, a dropped claim.
  const reasons = [];
  if (counts.removedNumericSentences > 0 && pub.hasCurrentNumericContent(item.answer)) reasons.push('current-numeric-claim-unverified');
  if (published.droppedClaims.length) reasons.push('answer-plan-claim-degraded');
  const figuresShown = pub.hasCurrentNumericContent(visible);
  const prose = [audit.plan.summary, ...(audit.plan.sections || []).map((section) => (typeof section === 'string' ? section : section?.body))].join('\n');
  const removed = typeof pub.visibleRemovals === 'function' ? pub.visibleRemovals({ filterCounts: counts, droppedClaims: published.droppedClaims, text: prose }) : null;
  const header = reasons.length ? pub.summarizeAnswerLimitations(reasons, { figuresShown, search: null,
    claimFiguresWritten: !!(pub.droppedFiguresWritten && pub.droppedFiguresWritten(published.droppedClaims, visible)), removed, topics: counts.withheldTopics }) : '';
  const text = visible;
  const lost = (item.sourced || []).filter((piece) => !text.includes(piece));
  const leaked = (item.invented || []).filter((piece) => text.includes(piece));
  const holes = [];
  for (const piece of item.orphans || []) if (text.includes(piece)) holes.push(`orphan published: ${piece}`);
  const lines = text.split('\n').map((line) => line.trim()).filter(Boolean);
  const originalLines = item.answer.split('\n').map((line) => line.trim()).filter(Boolean);
  // A line that starts with a linking word it did not start with in the answer, or that the answer had mid-line.
  for (const line of lines) {
    if (!LINKING_START.test(line.replace(/^(?:[-*+]\s+|\d+[.)]\s+)/, ''))) continue;
    if (!originalLines.includes(line)) holes.push(`opens with a linking word: ${line.slice(0, 40)}`);
  }
  if (/둘째/.test(text) && !/첫째/.test(text)) holes.push('둘째 without 첫째');
  lines.forEach((line, index) => { if (/^#{1,6}\s/.test(line) && (index === lines.length - 1 || /^#{1,6}\s/.test(lines[index + 1]))) holes.push(`empty heading: ${line}`); });
  const says = HEADER_WITHHELD.test(header);
  const count = Number((header.match(/문장 (\d+)개는/) || [])[1] || NaN);
  const falseNotice = item.notice === 0 && says;
  const wrongNotice = item.notice > 0 && !(says && count === item.notice);
  return { id: item.id, eval: item.eval, class: item.class, text, header, lost, leaked, holes, falseNotice, wrongNotice,
    invented: (item.invented || []).length, sourced: (item.sourced || []).length };
}

export function replayCases(modules, cases, options) {
  const results = cases.map((item) => replayCase(modules, item, options));
  const sum = (pick) => results.reduce((total, result) => total + pick(result), 0);
  return {
    results,
    totals: {
      cases: results.length,
      sourced: sum((r) => r.sourced),
      sourcedDeleted: sum((r) => r.lost.length),
      invented: sum((r) => r.invented),
      inventedBlocked: sum((r) => r.invented - r.leaked.length),
      holes: sum((r) => r.holes.length),
      falseNotices: sum((r) => (r.falseNotice ? 1 : 0)),
      wrongNotices: sum((r) => (r.wrongNotice ? 1 : 0))
    }
  };
}

export async function loadReplayModules(load) {
  return {
    publication: await load('src/ai/response/publication.js'),
    ledger: await load('src/ai/response/claim-ledger.js'),
    renderer: await load('src/ai/response/renderer.js')
  };
}
