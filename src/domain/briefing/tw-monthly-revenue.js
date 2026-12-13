import { signedText } from '../shared/number.js';
import { COMPANY_ALIASES } from '../entity/company-aliases.js';
import { claim, say, sayJoin, NOTHING } from '../shared/claim.js';
// v59.56 (X-bookmark gap 2, 2026-11-01): the read model of public-data/tw-monthly-revenue.json
// (scripts/fetch-tw-monthly-revenue.mjs, TWSE OpenAPI t187ap05_L). Taiwan's listed AI supply chain reports each month's
// revenue by the 10th, a month or more before the US quarterly results it feeds; the AI 공급망 흐름 block sets it under
// the US price medians. Sums and changes come from the source's own amounts; a group with no company in the latest
// month is left out, and companies on an older month never enter the latest month's sum.
// The browser loads it through src/data/artifact-registry.js TW_MONTHLY_REVENUE.
export const TW_MONTHLY_REVENUE_SCHEMA = 'tw-monthly-revenue.v1';
// The month M figure is due by the 10th of M+1; past the 15th of M+2 the latest month is a month late.
const LATE_AFTER_DAY = 15;

// tableDate is the MOPS table's generation date (出表日期), one day for every company — not a company's filing
// date, which TWSE t187ap05_L does not carry. An artifact or company record written before the rename names it publishedAt.
export const tableDateOf = (record) => record?.tableDate ?? record?.publishedAt ?? null;

const pct = (now, before) => (now == null || before == null || before <= 0 ? null : Math.round((now / before - 1) * 1000) / 10);
export const signedPct = (value) => (value == null ? '-' : signedText(value, 1, '%'));
const monthLabel = (month) => `${Number(String(month).slice(5, 7))}월`;

function monthsLate(month, nowMs) {
  const now = new Date(nowMs);
  const [y, m] = String(month).split('-').map(Number);
  const gap = (now.getUTCFullYear() * 12 + now.getUTCMonth()) - (y * 12 + (m - 1));
  return gap > 2 || (gap === 2 && now.getUTCDate() > LATE_AFTER_DAY);
}

/** States: loading · unavailable (fetch failed / schema / not ok) · pending (수집 전 marker) · ok. */
export function buildTwRevenueView(artifact, { nowMs = Date.now(), loadState = 'loading' } = {}) {
  if (!artifact) return loadState === 'failed' ? { state: 'unavailable', reason: 'fetch-failed' } : { state: 'loading' };
  if (artifact.schemaVersion !== TW_MONTHLY_REVENUE_SCHEMA) return { state: 'unavailable', reason: 'schema' };
  if (artifact.status === 'not-collected') return { state: 'pending', reason: artifact.reason || null };
  if (artifact.status !== 'ok' || !artifact.latestMonth) return { state: 'unavailable', reason: artifact.status || 'unknown' };
  const month = artifact.latestMonth;
  const current = (artifact.companies || []).filter((c) => c?.month === month && Number.isFinite(c.revenue));
  const groups = [];
  for (const group of artifact.groups || []) {
    const members = current.filter((c) => c.group === group.id);
    if (!members.length) continue;
    const paired = members.filter((c) => Number.isFinite(c.yearAgo) && c.yearAgo > 0);
    const yoyPct = paired.length ? pct(paired.reduce((s, c) => s + c.revenue, 0), paired.reduce((s, c) => s + c.yearAgo, 0)) : null;
    groups.push({ id: group.id, name: group.name, yoyPct, reported: members.length, paired: paired.length, listed: (group.codes || []).length,
      members: members.map((c) => ({ code: c.code, name: c.nameKo || c.sourceName, yoyPct: c.yoyPct ?? pct(c.revenue, c.yearAgo), momPct: c.momPct ?? pct(c.revenue, c.prevMonth) })) });
  }
  if (!groups.length) return { state: 'unavailable', reason: 'no-current-month' };
  const paired = current.filter((c) => Number.isFinite(c.yearAgo) && c.yearAgo > 0);
  const totalYoy = paired.length ? pct(paired.reduce((s, c) => s + c.revenue, 0), paired.reduce((s, c) => s + c.yearAgo, 0)) : null;
  const up = current.filter((c) => (c.yoyPct ?? pct(c.revenue, c.yearAgo)) > 0).length;
  const listed = (artifact.groups || []).reduce((n, g) => n + (g.codes || []).length, 0);
  const late = monthsLate(month, nowMs);
  const strongest = [...groups].filter((g) => g.yoyPct != null).sort((a, b) => b.yoyPct - a.yoyPct)[0];
  // "16개사 중 16개사가 늘었습니다" repeated the count; all or none is said as such.
  const upText = current.length === 1 ? '' : up === current.length ? `${current.length}개사 모두 늘었습니다` : up === 0 ? '늘어난 회사는 없습니다' : `${current.length}개사 중 ${up}개사가 늘었습니다`;
  // The year-over-year sum is over the companies with a year-ago month (paired), so that is the count it names.
  const reading = `대만 AI 공급망 ${paired.length}개사의 ${monthLabel(month)} 매출 합계는 1년 전보다 ${signedPct(totalYoy)}${upText ? `이고, ${upText}.` : '입니다.'}`
    + (strongest && strongest.yoyPct > 0 ? ` 가장 크게 늘어난 묶음은 ${strongest.name} ${signedPct(strongest.yoyPct)}입니다.` : '')
    + (late ? ` ${monthLabel(month)}이 최신이라 지연된 상태입니다.` : '');
  return { state: 'ok', month, tableDate: tableDateOf(artifact), generatedAt: artifact.generatedAt || null, reported: current.length, paired: paired.length, listed, up, totalYoy, late, groups, reading, source: artifact.source || null };
}

// A US listing reads a Taiwan company's line only through a name both sides already hold: the file's own Korean name for
// the company (nameKo, scripts/fetch-tw-monthly-revenue.mjs) is one of the listing's company aliases (company-aliases.js,
// TSM → TSMC). No code or ticker is matched by shape.
const usableArtifact = (artifact) => artifact?.schemaVersion === TW_MONTHLY_REVENUE_SCHEMA && artifact.status === 'ok' && Array.isArray(artifact.companies);
export function twCompanyFor(artifact, symbol) {
  const names = COMPANY_ALIASES[String(symbol || '').toUpperCase()];
  if (!usableArtifact(artifact) || !Array.isArray(names)) return null;
  return artifact.companies.find((company) => company?.nameKo && names.includes(company.nameKo)) || null;
}

/** 종목's one monthly line for a listing whose company reports to TWSE ({text, claims, month, code}), or null. */
export function twRevenueLine(artifact, symbol) {
  const company = twCompanyFor(artifact, symbol);
  const month = String(company?.month || '');
  if (!company || !/^\d{4}-\d{2}$/.test(month) || !Number.isFinite(company.revenue) || company.revenue <= 0) return null;
  const subject = `tw:${company.code}`;
  const asOf = tableDateOf(artifact) || tableDateOf(company) || null;
  // The source amount is in thousand NT$; 억 대만달러 is the amount / 1e5.
  const revenue = claim({ subject, measure: 'monthRevenue', asOf, figures: [{ value: company.revenue / 1e5, unit: 'level', digits: 0, basis: 'monthRevenue', label: '월 매출' }] });
  const change = (value, label, basis) => (Number.isFinite(value) ? say(`${label} {c}`, { c: claim({ subject, measure: basis, asOf, figures: [{ value, unit: 'pct', basis, label }] }) }) : NOTHING);
  const said = say('대만 월 매출 {month} {revenue}억 대만달러{changes}', {
    month: `${month.slice(0, 4)}년 ${Number(month.slice(5, 7))}월`, revenue,
    changes: (() => { const parts = sayJoin([change(company.momPct, '전월 대비', 'mom'), change(company.yoyPct, '1년 전 대비', 'yoy')], ', '); return parts.text ? say(', {parts}', { parts }) : NOTHING; })()
  });
  return { text: said.text, claims: said.claims, month, code: company.code };
}
