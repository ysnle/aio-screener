// The policy rates, Korean official references and release calendar the screens already read,
// in the chat's domain block. Each value carries its own reference date; a held (expired) value is said to be held,
// never filled. includeKorea adds the BOK rate, Korean CPI and the export flash.
import { buildBriefingSchedule } from '../../domain/briefing/schedule.js';
import { hasLeadingIsoDay } from '../../domain/shared/session-date.js';
import { activeScheduledEvents, eventCaution } from '../../domain/briefing/scheduled-events.js';

const day = (iso) => (hasLeadingIsoDay(String(iso || '')) ? String(iso).slice(0, 10) : '');

export function buildChatPolicyLines({ root = globalThis, includeKorea = false, now = Date.now() } = {}) {
  const out = [];
  let snap = root.DATA_SNAPSHOT || {};
  const ts = snap._fieldTs || {};
  try {
    const fed = root.AIO?.getFedPolicyRange?.();
    if (fed?.range) out.push(`• 연준 목표금리 범위: ${fed.range}${day(fed.asOf) ? ` (기준 ${day(fed.asOf)})` : ''}`);
    else if (fed?.held) out.push('• 연준 목표금리 범위: 확인 기한이 지나 보류 — 수치를 추정하지 마라');
  } catch {}
  if (includeKorea) {
    // The expiry registry decides whether a hand-kept or produced value may still be read as current.
    let exportsHeld = false;
    try { exportsHeld = !!root.AIO?.getManualReferenceState?.('krExports')?.held; } catch {}
    const published = Date.parse(snap.krExportReference?.publishedAt || '');
    if (exportsHeld || (published && (now - published) / 86400000 > 15)) {
      const at = day(snap.krExportReference?.publishedAt);
      out.push(`• 한국 수출 잠정치: 마지막 확인값${at ? `(공표 ${at})` : ''}이 확인 기한을 넘겨 현재 값으로 쓰지 않는다 — 최신 잠정치는 미확인`);
      snap = { ...snap, krExportReference: null };
    }
    const next = snap.bokNext ? ` · 다음 금통위 ${snap.bokNext}` : '';
    if (snap.bokRate != null) out.push(`• 한국은행 기준금리: ${snap.bokRate}%${snap.bokStatus ? ` · ${snap.bokStatus}` : ''}${day(ts.bok_rate) ? ` (기준 ${day(ts.bok_rate)})` : ''}${next}`);
    else out.push(`• 한국은행 기준금리: 확인 보류${next}`);
    if (snap.krCpi != null) out.push(`• 한국 소비자물가(전년 대비): ${snap.krCpi}%${snap.krCoreCpi != null ? ` · 근원 ${snap.krCoreCpi}%` : ''}${day(ts.kr_cpi) ? ` (공표 ${day(ts.kr_cpi)})` : ''}`);
    const ex = snap.krExportReference;
    if (ex?.exportsYoyPct != null) out.push(`• 한국 수출 잠정치: 전년 대비 ${ex.exportsYoyPct}%${ex.exportsBillionUsd != null ? ` · ${ex.exportsBillionUsd}십억 달러` : ''}${ex.periodLabel || ex.period ? ` (${ex.periodLabel || ex.period})` : ''}${day(ex.publishedAt) ? ` · 공표 ${day(ex.publishedAt)}` : ''}`);
  }
  try {
    // The briefing schedule's release rows (schedule.js: one clock table and label per release, a passed release dropped,
    // and the calendar's us-fed-rate entry read as the same FOMC decision as us-fomc, listed once), over three weeks.
    const upcoming = buildBriefingSchedule({ releases: root.AIO_MACRO_CALENDAR?.releases || {}, policyRange: null, nowMs: now, days: 21 })
      .filter((row) => row.kind === 'macro' && !row.passed && (includeKorea || row.originalTimeZone !== 'Asia/Seoul')).slice(0, 8);
    if (upcoming.length) out.push(`• 다가오는 공식 일정(3주, KST):${upcoming.map((row) => `${row.when.replace(/ KST$/, '')} ${row.label}`).join(' · ')}`);
  } catch {}
  // Registered hearings and elections, each with how far reports of it can be trusted (scheduled-events.js), so an
  // answer about a closed session does not repeat a second-hand account as a statement.
  for (const event of activeScheduledEvents({ nowMs: now, days: 7 })) {
    out.push(`• 예정 일정: ${event.label} — ${event.why}. ${eventCaution(event)}${event.checks?.length ? ` 확인할 것: ${event.checks.join(', ')}` : ''}`.trim());
  }
  return out;
}
