// The market investigation gate (public-data/data.json `marketInvestigation`, scripts/producer/market-investigation.mjs).
// The boot loader keeps the raw block (window._aioMarketInvestigation, src/data/server-data-loader.js); this route-side
// reader admits it for the close a screen shows: a verified investigation with its text inside the face's sizes, or a quiet
// session (no lead, nothing investigated). Anything else is no investigation: the screen leaves the place empty. The chat
// reads the same admitted block (src/ai/context/investigation-context.js), so screen and chat say the same thing.
import { isIsoDay } from '../domain/shared/session-date.js';

export const INVESTIGATION_SCHEMA = 'market-investigation.v1';
const VERDICT_MAX = 160;
const PARAGRAPH_MAX = 400;
const KINDS = ['price', 'official', 'news', 'inference'];
const text = (value, max) => (typeof value === 'string' && value.trim() && value.trim().length <= max ? value.trim() : null);

/** { status: 'verified'|'quiet', session, verdict, paragraphs, causes, unknowns, leads, generatedAt } or null. */
export function serverInvestigation(root, { basis = null } = {}) {
  const block = root?._aioMarketInvestigation;
  if (!block || block.schemaVersion !== INVESTIGATION_SCHEMA || !isIsoDay(block.session?.us)) return null;
  if (basis && block.session.us !== basis) return null;
  const leads = (Array.isArray(block.leads) ? block.leads : []).map((lead) => text(lead?.text, 300)).filter(Boolean).slice(0, 8);
  if (block.status === 'quiet') return { status: 'quiet', session: block.session, verdict: null, paragraphs: [], causes: [], unknowns: [], leads, generatedAt: block.generatedAt || null };
  if (block.status !== 'verified') return null;
  const verdict = text(block.verdict, VERDICT_MAX);
  const paragraphs = (Array.isArray(block.paragraphs) ? block.paragraphs : []).map((row) => text(row, PARAGRAPH_MAX));
  if (!verdict || !paragraphs.length || paragraphs.length > 4 || paragraphs.some((row) => !row)) return null;
  const causes = (Array.isArray(block.causes) ? block.causes : []).filter((row) => row && KINDS.includes(row.kind) && text(row.claim, 400))
    .map((row) => ({ claim: row.claim.trim(), kind: row.kind, outlet: text(row.outlet, 40), date: isIsoDay(row.date) ? row.date : null, url: /^https:\/\//.test(String(row.url || '')) ? String(row.url) : null }))
    // A report or an official release is a confirmed cause only with its document: a link, or its outlet and date.
    // Without either it is the investigation's own reading and is kept as an inference.
    .map((row) => ((row.kind === 'news' || row.kind === 'official') && !row.url && !(row.outlet && row.date) ? { ...row, kind: 'inference' } : row));
  const unknowns = (Array.isArray(block.unknowns) ? block.unknowns : []).map((row) => text(row, 200)).filter(Boolean).slice(0, 4);
  return { status: 'verified', session: block.session, verdict, paragraphs, causes, unknowns, leads, generatedAt: block.generatedAt || null, retained: !!block.retained };
}

/**
 * 오늘's "AI 읽기" line: the investigation's verdict only when it is confirmed — verified, every question answered, and a
 * report or an official release behind it. An inference ("확인할 수 없어 추론으로 남는다") stays on 브리핑's 해설. Here
 * beside the admission rule so 오늘 reads it without the investigation's renderer (market-investigation.js re-exports it).
 */
export function confirmedVerdict(root, basis) {
  const investigation = basis ? serverInvestigation(root, { basis }) : null;
  if (investigation?.status !== 'verified' || investigation.unknowns?.length || !investigation.causes?.some((cause) => cause.kind === 'news' || cause.kind === 'official')) return null;
  return investigation.verdict || null;
}
