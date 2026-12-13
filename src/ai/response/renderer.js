
import { stampDay } from '../../domain/shared/session-date.js';

function line(value) { return String(value == null ? '' : value).trim(); }

// v57.48 #7: a bound value reads as the user sees it on screen — "VIX 종가: 15.21 [종가 기준 · 2026-10-12 종가]",
// not "15.21index [close-basis · 2026-10-12]". Official macro releases read "공식 발표 · 2026-09 기준월" (a monthly
// release's asOf is its reference month). Any other source is never named beside the value (it is in the folded
// evidence panel): the trace is the day only, "NVDA 종가: $125.53 [2026-11-20]". A unit word the reader does not use
// ("currency", "count, ratio") is not printed.
const UNIT_TEXT = Object.freeze({ index: '', usd: '달러', percent: '%', bp: 'bp', thousands: '천 명', usd_per_barrel: '달러', usd_per_ounce: '달러', krw_per_usd: '원', '%': '%', '배': '배', x: '배', multiple: '배', bps: 'bp', pp: '%p' });
const SOURCE_TEXT = Object.freeze({ 'close-basis': '종가 기준', 'macro-release': '공식 발표' });
const dayText = (asOf) => { const text = String(asOf || '').trim(); return (text.length > 10 && stampDay(text)) || text; };
// The monthly row's label already names its reference month ("CPI 전년 대비 (2026-09 기준월)"), so the trace does not repeat a date.
const traceText = (claim) => {
  if (!claim.asOf || !claim.source) return '';
  if (claim.source === 'close-basis') return ` [${SOURCE_TEXT[claim.source]} · ${claim.asOf} 종가]`;
  if (claim.source === 'macro-release') return /기준월\)?$/.test(String(claim.text || '').trim()) ? ` [${SOURCE_TEXT[claim.source]}]` : ` [${SOURCE_TEXT[claim.source]} · ${claim.asOf}]`;
  return ` [${dayText(claim.asOf)}]`;
};
const grouped = (value) => value.toLocaleString('en-US', { maximumFractionDigits: 6 });
const valueText = (value, unit) => {
  const key = String(unit || '').trim();
  if (key === 'USD') return `${value < 0 ? '-' : ''}$${grouped(Math.abs(value))}`;
  if (key === 'KRW') return `${grouped(value)}원`;
  const word = Object.prototype.hasOwnProperty.call(UNIT_TEXT, key) ? UNIT_TEXT[key] : /^[A-Za-z_,;\s]+$/.test(key) ? '' : key;
  return `${value}${word}`;
};
// A label that already writes its value ("PER 약 15.1배") does not print it a second time.
// The comparison is by number, not by spelling: "202.50" writes 202.5 and "38%" writes 38.0. `unitWord` narrows the
// match to a figure written with that unit ("38%", "$38"), which is what makes a one- or two-digit value the same figure.
const WRITTEN_NUMBER = /(\$)?(?<![\d.])(\d+(?:\.\d+)?)(?!\d)(\s?(?:%p|%|배|달러|원|(?<![A-Za-z])bp(?![A-Za-z])))?/g;
const writesValue = (text, value, unitWord = null) => {
  const target = Math.abs(value);
  for (const [, dollar, digits, suffix] of String(text || '').replace(/(\d),(?=\d{3}(?!\d))/g, '$1').matchAll(WRITTEN_NUMBER)) {
    if (Number(digits) !== target) continue;
    if (unitWord === null) return true;
    const written = String(suffix || '').trim();
    if (unitWord && (written === unitWord || (unitWord === '달러' && dollar))) return true;
  }
  return false;
};
// The unit words WRITTEN_NUMBER reads after a figure; a unit outside them is matched by the number alone.
const READ_UNIT_WORDS = new Set(['%p', '%', '배', '달러', '원', 'bp']);
const unitWordOf = (unit) => { const key = String(unit || '').trim(); return key === 'USD' ? '달러' : key === 'KRW' ? '원' : UNIT_TEXT[key] || ''; };

function safeUrl(value) {
  try {
    const url = new URL(line(value));
    return /^https?:$/.test(url.protocol) ? url.toString() : '';
  } catch (_) { return ''; }
}

export function renderAnswerPlan(plan, { format = 'text' } = {}) {
  if (!plan || plan.schemaVersion !== 'answer-plan.v1') return format === 'text' ? 'AI 응답 계약을 확인할 수 없어 표시하지 않습니다.' : { status: 'blocked', text: 'AI 응답 계약을 확인할 수 없어 표시하지 않습니다.' };
  const parts = [];
  if (line(plan.summary)) parts.push(line(plan.summary));
  const claims = Array.isArray(plan.claims?.claims) ? plan.claims.claims : [];
  // Verified values read as one labelled list and each section title renders as a heading, so a longer
  // analysis keeps a visible structure instead of a run of plain paragraphs.
  // v59.45 (pipeline review P11-AI-01): a text claim is a sourced sentence, not a checked value; it no longer sits under
  // "확인된 수치" as if its meaning had been verified like a number tuple.
  // Only a finite number is a checked value; a claim whose value is a list or a phrase is listed as sourced text.
  const checked = (claim) => typeof claim.value === 'number' && Number.isFinite(claim.value);
  const claimLine = (claim) => {
    const value = !checked(claim) || writesValue(claim.text, claim.value) ? '' : `: ${valueText(claim.value, claim.unit)}`;
    return `- ${line(claim.text)}${value}${traceText(claim)}`;
  };
  // Each figure is said once: a value the prose already writes is not listed again (2026-12-01 live: seven figures listed,
  // then repeated two or three times in the body). A text claim whose sentence is in the prose is not listed either.
  const prose = [plan.summary, ...(Array.isArray(plan.sections) ? plan.sections.map((section) => (typeof section === 'string' ? section : section?.body)) : [])].map(line).join('\n');
  // A one- or two-digit value ("3") is too common in prose to count as the same figure unless it is written with the
  // claim's unit ("38%").
  const distinctive = (value) => String(Math.abs(value)).replace('.', '').length >= 3;
  // A value with a unit is the same figure only with that unit: "123.45%" in the prose is not the confirmed 123.45 달러.
  const inProse = (claim) => (checked(claim)
    ? (READ_UNIT_WORDS.has(unitWordOf(claim.unit)) ? writesValue(prose, claim.value, unitWordOf(claim.unit)) : distinctive(claim.value) && writesValue(prose, claim.value))
    : !!line(claim.text) && prose.includes(line(claim.text)));
  const shown = claims.filter((claim) => claim.status !== 'blocked' && !inProse(claim));
  const claimLines = shown.filter(checked).map(claimLine);
  const textLines = shown.filter((claim) => !checked(claim)).map(claimLine);
  if (claimLines.length) parts.push(`**확인된 수치**\n${claimLines.join('\n')}`);
  if (textLines.length) parts.push(`**출처가 달린 해석**\n${textLines.join('\n')}`);
  (Array.isArray(plan.sections) ? plan.sections : []).forEach((section) => {
    if (typeof section === 'string' && line(section)) parts.push(line(section));
    else if (section?.title && section?.body) parts.push(`### ${line(section.title).replace(/^#+\s*/, '')}\n${line(section.body)}`);
  });
  if (Array.isArray(plan.citations) && plan.citations.length) {
    const citationLines = plan.citations.slice(0, 8).map((citation) => {
      if (typeof citation === 'string') return safeUrl(citation) ? `- ${safeUrl(citation)}` : '';
      const url = safeUrl(citation?.url);
      const label = line(citation?.label || citation?.source || '원문');
      return label && url ? `- ${label}: ${url}` : label ? `- ${label}` : '';
    }).filter(Boolean);
    if (citationLines.length) parts.push(`출처\n${citationLines.join('\n')}`);
  }
  if (plan.scenario?.probabilities == null && plan.scenario) parts.push('시나리오 확률은 보정된 모델 근거가 없어 제시하지 않습니다. 조건과 재검증 신호를 확인하세요.');
  return format === 'text' ? parts.join('\n\n') : { status: 'ok', text: parts.join('\n\n'), viewModel: plan };
}
