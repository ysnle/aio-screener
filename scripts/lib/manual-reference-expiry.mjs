// Manual reference expiry rules and evaluator (migrated from legacy js/aio-core.js).
// Reads hand-kept policy/calendar/event references from content/registries/manual-references.json.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { repoRoot } from './repo-fs.mjs';

export const MANUAL_REFERENCES_FILE = 'content/registries/manual-references.json';

export function readManualReferences({ rootDir = repoRoot } = {}) {
  return JSON.parse(readFileSync(join(rootDir, MANUAL_REFERENCES_FILE), 'utf8'));
}

export const AIO_MANUAL_REFERENCE_EXPIRY_RULES = Object.freeze({
  bokPolicy: Object.freeze({
    label: '한국은행 기준금리',
    where: `${MANUAL_REFERENCES_FILE} manualReference.bokPolicy`,
    graceDays: 1,
    maxAgeDays: 56,
    producer: 'public-data/official-references.json items.bokBaseRate',
    screen: '기준금리 값·결정 방향을 기한 지남으로 보류, 다음 회의일은 공식 일정에서 계속 표시',
  }),
  fomcEvent: Object.freeze({
    label: 'FOMC 결정 결과 서술',
    where: `${MANUAL_REFERENCES_FILE} eventFreshnessRegistry.fomc`,
    producer: 'public-data/data.json policyRates.fed (decision, decisionDate)',
    screen: '결정 결과를 과거 참고로만 표시(현재 판단 문구 차단, getEventClaimState)',
  }),
  krExports: Object.freeze({
    label: '한국 수출 잠정치',
    where: 'public-data/data.json officialWebReferences.krExports',
    maxAgeDays: 15,
    producer: 'public-data/official-references.json items.krExports',
    screen: '수출 잠정치 문구를 기한 지남으로 보류',
  }),
  structuralResearch: Object.freeze({
    label: '구조 데이터 원천 조사 기록',
    where: 'public-data/structural-data-research.json',
    maxAgeDays: 180,
    reviewLeadDays: 30,
    producer: null,
    screen: '화면 노출 없음(원천 경계 근거), 만료 시 날짜를 단 참고 기록으로 남고 발행은 계속됨',
  }),
  schedule: Object.freeze({
    label: '공식 발표 일정표',
    where: `${MANUAL_REFERENCES_FILE} macroOfficialSchedules`,
    graceDays: 0,
    reviewLeadDays: 21,
    producer: 'public-data/macro-calendar.json',
    screen: '그 발표의 다음 일정을 일정 확인 필요로 보류',
  }),
  holidays: Object.freeze({
    label: '거래소 휴장일 표',
    where: 'src/domain/market/session/market-calendar.js',
    asOf: '2026-12-10',
    reviewLeadDays: 61,
    reviewLeadDaysByMarket: Object.freeze({ NYSE: 365, KRX: 180 }),
    producer: null,
    screen: '미등록 연도는 거래일 판정을 unknown으로 보류',
  }),
});

function refDate(value) {
  const text = String(value == null ? '' : value).trim().slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(text) && Number.isFinite(Date.parse(`${text}T00:00:00Z`)) ? text : null;
}

function refAddDays(iso, days) {
  return new Date(Date.parse(`${iso}T00:00:00Z`) + days * 86400000).toISOString().slice(0, 10);
}

function refKstToday(now) {
  let ts = now == null ? Date.now() : (now instanceof Date ? now.getTime() : (typeof now === 'string' ? Date.parse(now) : Number(now)));
  if (!Number.isFinite(ts)) ts = Date.now();
  return new Date(ts + 9 * 3600000).toISOString().slice(0, 10);
}

function refNumber(value) {
  if (value == null || typeof value === 'boolean' || (typeof value === 'string' && value.trim() === '')) return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

export function evaluateManualReferences(input = {}) {
  const R = AIO_MANUAL_REFERENCE_EXPIRY_RULES;
  const today = refKstToday(input.now);
  const manual = input.manual || {};
  const produced = { ...(input.produced || {}) };
  const schedules = input.schedules || {};
  const scheduleAsOf = input.scheduleAsOf || {};
  const producedAt = input.scheduleProducedAt || {};
  const items = [];

  function add(id, rule, fields) {
    const asOf = refDate(fields.asOf != null ? fields.asOf : rule.asOf);
    const next = refDate(fields.nextExpectedAt);
    const coverageEnd = refDate(fields.coverageEnd);
    let maxAge = fields.maxAgeDays != null ? Number(fields.maxAgeDays) : (rule.maxAgeDays != null ? Number(rule.maxAgeDays) : null);
    if (!Number.isFinite(maxAge)) maxAge = null;
    const expiresAt = coverageEnd || (next ? refAddDays(next, Number(rule.graceDays) || 0) : (asOf && maxAge != null ? refAddDays(asOf, maxAge) : null));
    const reviewLead = fields.reviewLeadDays != null ? fields.reviewLeadDays : rule.reviewLeadDays;
    const reviewFrom = expiresAt && reviewLead ? refAddDays(expiresAt, -Number(reviewLead)) : null;
    const replacement = produced[id] || null;
    const superseded = Boolean(replacement && (replacement.status === 'current' || replacement.status === 'verified'));
    const status = superseded ? 'superseded'
      : (!asOf && fields.neverVerified) ? 'unverified'
      : (!asOf || !expiresAt) ? 'invalid'
      : today > expiresAt ? 'expired'
      : (reviewFrom && today >= reviewFrom) ? 'due'
      : 'current';
    items.push({
      id,
      label: fields.label || rule.label,
      where: fields.where || rule.where,
      asOf,
      nextExpectedAt: next,
      maxAgeDays: maxAge,
      coverageEnd,
      expiresAt,
      reviewFrom,
      status,
      held: status === 'expired' || status === 'invalid' || status === 'unverified',
      screen: rule.screen,
      producer: rule.producer || null,
      producedAsOf: superseded ? refDate(replacement.asOf) : null,
    });
  }

  if (manual.bokPolicy) add('bokPolicy', R.bokPolicy, { asOf: manual.bokPolicy.asOf, nextExpectedAt: manual.bokPolicy.next });
  const fomcEvent = (input.eventRegistry || {}).fomc;
  if (fomcEvent) add('fomcEvent', R.fomcEvent, { asOf: fomcEvent.eventDate, maxAgeDays: fomcEvent.maxClaimAgeDays });
  const meta = input.serverMeta || {};
  if (input.structuralResearch) add('structuralResearch', R.structuralResearch, { asOf: input.structuralResearch.checkedAt });
  const exportsItem = produced.krExports || null;
  const exportsAsOf = exportsItem && exportsItem.asOf ? exportsItem.asOf : (meta.krExports ? (meta.krExports.publishedAt || meta.krExports.observedAt) : null);
  if (exportsItem || meta.krExports) {
    add('krExports', R.krExports, {
      asOf: exportsAsOf,
      neverVerified: Boolean(exportsItem) && !exportsAsOf,
      where: exportsItem ? R.krExports.producer : R.krExports.where,
    });
  }
  for (const key of Object.keys(schedules).sort()) {
    const dates = (Array.isArray(schedules[key]) ? schedules[key] : []).map(refDate).filter(Boolean).sort();
    add(`schedule:${key}`, R.schedule, {
      asOf: producedAt[key] || scheduleAsOf[key] || null,
      coverageEnd: dates.length ? dates[dates.length - 1] : null,
      label: `${R.schedule.label} ${key}`,
      where: producedAt[key] ? `public-data/macro-calendar.json schedules.${key}` : `${R.schedule.where}['${key}']`,
    });
  }
  const years = input.calendarYears || {};
  for (const market of ['KRX', 'NYSE']) {
    const list = (years[market] || []).map(Number).filter(Number.isFinite).sort();
    if (list.length) {
      add(`holidays:${market}`, R.holidays, {
        coverageEnd: `${list[list.length - 1]}-12-31`,
        reviewLeadDays: (R.holidays.reviewLeadDaysByMarket || {})[market],
        label: `${market === 'KRX' ? '한국' : '미국'} ${R.holidays.label}`,
      });
    }
  }
  return {
    schemaVersion: 'manual-reference-expiry.v1',
    today,
    items,
    expired: items.filter((item) => item.held).map((item) => item.id),
    due: items.filter((item) => item.status === 'due').map((item) => item.id),
  };
}

export function normalizeProducedReferences(previous, input = {}) {
  const P = { ...(previous || {}) };
  if (Object.prototype.hasOwnProperty.call(input, 'policyRates')) {
    const fed = input.policyRates && input.policyRates.fed;
    const lower = refNumber(fed && fed.lower);
    const upper = refNumber(fed && fed.upper);
    P.fedPolicy = fed && lower != null && upper != null && upper > lower
      ? {
          status: String(fed.status || 'unavailable'),
          value: `${lower.toFixed(2)}-${upper.toFixed(2)}`,
          lower,
          upper,
          asOf: refDate(fed.asOf),
          reason: fed.reason || null,
          source: fed.source || null,
          sourceUrl: typeof fed.sourceUrl === 'string' && /^https:\/\/www\.federalreserve\.gov\//.test(fed.sourceUrl) ? fed.sourceUrl : null,
          decision: typeof fed.decision === 'string' ? fed.decision : null,
          decisionDate: refDate(fed.decisionDate),
        }
      : null;
  }
  const refs = input.officialReferences;
  if (refs && refs.items && typeof refs.items === 'object') {
    const { items } = refs;
    const bok = items.bokBaseRate;
    const bokValue = refNumber(bok && bok.value);
    P.bokPolicy = bok && bokValue != null
      ? {
          status: String(bok.status || 'unverified'),
          value: bokValue,
          asOf: refDate(bok.effectiveDate || bok.publishedAt),
          next: refDate(bok.nextMeeting),
          decision: typeof bok.decision === 'string' ? bok.decision : null,
        }
      : null;
    const cpi = items.krCpi;
    const yoy = refNumber(cpi && cpi.yoy);
    P.krInflation = cpi && yoy != null
      ? {
          status: String(cpi.status || 'unverified'),
          headline: yoy,
          core: refNumber(cpi.coreYoy),
          observation: cpi.period || null,
          asOf: refDate(cpi.publishedAt),
        }
      : null;
    const exportsItem = items.krExports;
    const exportsHasFigure = Boolean(exportsItem) && refNumber(exportsItem.exportsBillionUsd) != null;
    P.krExports = exportsItem && typeof exportsItem === 'object'
      ? {
          ...exportsItem,
          status: exportsHasFigure ? String(exportsItem.status || 'unverified') : (exportsItem.status === 'verified' ? 'unverified' : String(exportsItem.status || 'unverified')),
          asOf: exportsHasFigure ? refDate(exportsItem.publishedAt) : null,
        }
      : null;
  }
  return P;
}

export function resolveProducedFomcEvent(fedPolicy, hand, schedule) {
  const p = fedPolicy || null;
  const date = p && typeof p.decisionDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(p.decisionDate) ? p.decisionDate : null;
  const lower = p ? Number(p.lower) : NaN;
  const upper = p ? Number(p.upper) : NaN;
  if (!date || !['인상', '인하', '동결'].includes(p.decision) || !Number.isFinite(lower) || !Number.isFinite(upper) || upper <= lower || (hand && hand.eventDate && hand.eventDate > date)) {
    return hand || null;
  }
  const range = `${lower.toFixed(2)}-${upper.toFixed(2)}%`;
  const next = (Array.isArray(schedule) ? schedule : []).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(String(d)) && d > date).sort()[0] || null;
  const maxAge = next ? Math.round((Date.parse(`${next}T00:00:00Z`) - Date.parse(`${date}T00:00:00Z`)) / 86400000) : (hand && hand.maxClaimAgeDays) || 42;
  return {
    eventDate: date,
    label: 'FOMC',
    result: `${p.decision}, ${range}`,
    policyRange: range,
    nextCheckpoint: next ? `${Number(next.slice(5, 7))}/${Number(next.slice(8, 10))} FOMC` : null,
    maxClaimAgeDays: maxAge,
    source: p.source || 'Federal Reserve FOMC statement',
    sourceUrl: p.sourceUrl || null,
    origin: 'produced',
  };
}
