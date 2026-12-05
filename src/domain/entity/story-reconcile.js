// A researched story against the report that came after it (DESIGN §6.1-9: a past schedule item becomes a result). The
// profiles are one-off research (10/28–11/8); when a newer earnings brief exists, the story's past items read as results:
//   decides    — a 판가름할 것 item dated on or before the report: the report's result in the one wording (resultPlain) and the
//                company's guided numbers for that quarter against the reported ones; 'open' when no reported number decides it;
//   guidance   — a quarter's guided number given before the report: the reported figure against its range (met / missed);
//                a year's guided number the report restated: the new range;
//   keyNumbers — a number to watch the report printed (a figure label inside its name): the reported value and its change;
//   segments   — the report's segment rows (brief `details`) in place of the researched quarter's;
//   prose      — reconciledText: a dated forward sentence of the debate and outlook text the report decided.
// Pure; null when there is no newer report.
import { resultPlain } from './stock-report-tie.js';
import { summaryRows } from '../briefing/earnings-summary.js';
import { parseUsdAmount, koreanReleaseText } from '../briefing/brief-read.js';
import { shortDate } from '../content/date-labels.js';
import { isIsoDay, firstIsoDay } from '../shared/session-date.js';
import { say } from '../shared/claim.js';

const QUARTER = /^Q[1-4]\b/i;
const EOK = 1e8;
// "114.2억~115.0억 달러", "약 121억 달러": a guided dollar range in 억 달러 (the profiles' unit for amounts).
function guidedRange(value) {
  const text = String(value || '').replace(/,/g, '');
  const range = text.match(/(\d+(?:\.\d+)?)\s*억?\s*~\s*(\d+(?:\.\d+)?)\s*억\s*달러/);
  if (range) return { low: Number(range[1]) * EOK, high: Number(range[2]) * EOK };
  // "1,080억 달러 ±2%": the midpoint and its band.
  const one = text.match(/^\s*(?:약\s*)?(\d+(?:\.\d+)?)\s*억\s*달러(?:\s*±\s*(\d+(?:\.\d+)?)\s*%)?/);
  const band = one?.[2] ? Number(one[2]) / 100 : 0;
  return one ? { low: Number(one[1]) * EOK * (1 - band), high: Number(one[1]) * EOK * (1 + band) } : null;
}
// The profile's metric word against the brief's figure metric: only revenue is matched (the one figure every brief prints).
const REVENUE = /^매출$/;
const amountWord = (value) => koreanReleaseText(`$${(value / 1e9).toFixed(value >= 1e10 ? 1 : 2)} billion`);

// The report's total revenue: its revenue figure, else its segment rows when they are the whole company — the profile's
// own segments, as many as the report's rows, summed to its revenue within 1% (NVDA reports two platforms and no total).
function reportedRevenue(brief, story) {
  const figure = parseUsdAmount((brief.figures || []).find((item) => item?.metric === 'revenue')?.value);
  if (figure != null) return figure;
  const rows = (brief.details || []).map((item) => parseUsdAmount(item?.value)).filter((value) => value > 0);
  const e = story?.earnings || {};
  const segs = (e.segments || []).map((s) => Number(s.revenue)).filter((value) => value > 0);
  const whole = Number(e.revenue?.value) > 0 && segs.length >= 2 && Math.abs(segs.reduce((a, b) => a + b, 0) / Number(e.revenue.value) - 1) <= 0.01;
  return whole && rows.length === segs.length && rows.length === (brief.details || []).length ? rows.reduce((a, b) => a + b, 0) : null;
}

function resolvedGuidance(row, brief, day, story) {
  const given = String(row?.givenOn || '').slice(0, 10);
  if (!isIsoDay(given) || given >= day) return null;
  if (QUARTER.test(String(row.period || '')) && REVENUE.test(String(row.metric || '').trim())) {
    const range = guidedRange(row.value);
    const actual = reportedRevenue(brief, story);
    if (!range || actual == null) return { state: 'open', text: `${shortDate(day)} 발표됨` };
    const state = actual >= range.low ? 'met' : 'missed';
    const where = actual > range.high ? '회사 전망 상단보다 높음' : actual >= range.low ? '회사 전망 범위 안' : '회사 전망보다 낮음';
    return { state, text: `${shortDate(day)} 결과 ${amountWord(actual)}, ${where}` };
  }
  // A year's guided number the report restated (its guidance label names the same year and metric).
  const year = String(row.period || '').match(/FY\s?(?:20)?(\d{2})\b/i)?.[1];
  if (!year) return null;
  const restated = (brief.guidance || []).find((item) => new RegExp(`FY\\s?(?:20)?${year}\\b`, 'i').test(item?.label || '') && String(item.label).replace(/FY\s?(?:20)?\d{2}/i, '').trim() === String(row.metric || '').trim());
  return restated?.value ? { state: 'updated', text: `${shortDate(day)} 회사가 ${koreanReleaseText(restated.value)}로 다시 제시` } : null;
}

/**
 * The story reconciled with `brief` (an earnings brief newer than the research day), or null.
 * @returns {{ day: string, decides: object[], guidance: object[], keyNumbers: object[], segments: object|null }|null}
 */
export function reconcileStory(story, brief) {
  const researched = String(story?.researchedAt || '').slice(0, 10);
  const day = String(brief?.eventDate || '').slice(0, 10);
  if (brief?.kind !== 'earnings' || !isIsoDay(researched) || !isIsoDay(day) || day < researched) return null;
  const guidance = (story.guidance?.latest || []).map((row) => ({ ...row, result: resolvedGuidance(row, brief, day, story) }));
  const result = resultPlain(brief);
  // A deciding item dated on or before the report is the report: its result, and the quarter's guided numbers that resolved.
  const quarterResults = guidance.filter((row) => QUARTER.test(String(row.period || '')) && row.result && row.result.state !== 'open');
  const decides = (story.debate?.decides || []).map((item) => {
    const when = firstIsoDay(item?.when);
    if (!when || when > day) return { ...item, result: null };
    const resolved = quarterResults.filter((row) => String(item.when).includes(String(row.period).trim()));
    const parts = [result.text ? `${result.text}` : null, ...resolved.map((row) => `${row.metric} ${row.result.text.replace(/^\d+\/\d+\s*(?:결과\s*)?/, '')}`)].filter(Boolean);
    return { ...item, result: { state: resolved.some((row) => row.result.state === 'missed') ? 'missed' : resolved.length ? 'met' : 'open', text: parts.length ? `${shortDate(day)} 결과: ${parts.join('. ')}` : `${shortDate(day)} 발표됨` } };
  });
  const rows = summaryRows(brief);
  const figureRows = [...rows, ...(brief.figures || []).filter((item) => item?.label && item.value).map((item) => ({ label: String(item.label), value: koreanReleaseText(String(item.value)), yoy: null }))];
  const keyNumbers = (story.watch?.keyNumbers || []).map((m) => {
    // A bare "매출" is the company total: it never stands for a named part of it ("유기적 매출 성장률", "Atlas 매출").
    const hit = figureRows.find((row) => { const label = String(row.label || '').replace(/,.*$/, '').trim(); return label.length >= 3 && String(m?.name || '').includes(label); });
    return { ...m, result: hit ? { state: 'reported', text: `${shortDate(day)} ${hit.label} ${hit.value}${hit.yoy ? say(', 1년 전 대비 {p}', { p: hit.yoy }).text : ''}` } : null };
  });
  // The report's segment rows, in dollars, as the bars' input (company-overview.js segmentBars). The report's revenue is
  // the shares' base: with it each bar prints its share (share left undefined), without it the share is unknown (null).
  const total = reportedRevenue(brief, story);
  const details = (brief.details || []).map((item) => {
    const name = String(item?.label || '').replace(/\s*\([^)]*\)/g, '').trim();
    return { name, revenue: (parseUsdAmount(item?.value) || 0) / 1e9, unit: 'USD bn', ...(total > 0 ? {} : { share: null }), yoy: rows.find((row) => row.label === name)?.yoy?.figures?.[0]?.value ?? null };
  }).filter((item) => item.name && item.revenue > 0);
  const segments = details.length >= 2 ? { period: `${shortDate(day)} 발표 분기`, segments: details, ...(total > 0 ? { revenue: { value: total / 1e9, unit: 'USD bn' } } : {}) } : null;
  return { day, researched, decides, guidance, keyNumbers, segments };
}

// A sentence of researched prose ("…다." up to the next space); a decimal point never ends one.
const SENTENCES = /(?<=[.!?])\s+/;
const ISO_DAYS = /\b20\d{2}-\d{2}-\d{2}\b/g;
/**
 * Researched prose with every dated forward statement the report has since decided (DESIGN §6.1-9): a sentence naming a
 * day after the research day and on or before the report ("…의 결과는 2026-11-17에 나온다.") becomes the outcome of the
 * resolved guidance row it names ("Q3 FY2027 매출: 11/17 결과 1,158억 달러, 회사 전망 상단보다 높음."), else it is left
 * out (the section's "발표 이전 조사" label dates the rest). The text unchanged without a reconciliation.
 */
export function reconciledText(text, reconciled) {
  const s = String(text ?? '');
  if (!reconciled || !s) return s;
  const { researched, day } = reconciled;
  const decided = (sentence) => (sentence.match(ISO_DAYS) || []).some((d) => d > researched && d <= day);
  const outcome = (sentence) => {
    const row = (reconciled.guidance || []).find((item) => item.result && item.result.state !== 'open' && item.period && sentence.includes(String(item.period).trim()));
    return row ? `${String(row.period).trim()} ${row.metric}: ${row.result.text}.` : '';
  };
  return s.split(SENTENCES).map((sentence) => (decided(sentence) ? outcome(sentence) : sentence)).filter(Boolean).join(' ');
}
