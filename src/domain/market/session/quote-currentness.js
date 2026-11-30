// P1326/R671 (F-56): one vocabulary for "how current are the prices on screen".
// The header used to say "실시간 11:05" with the *current clock* whenever any row came from
// the live proxy — even when every observation was last night's US close. Currentness is a
// property of the observations and the US session calendar, never of the fetch time.
//
//   live    실시간 HH:MM   US regular session open and the newest US observation ≤ 20 min old
//   delayed 지연 N분        session open, newest observation 20–90 min old
//   close   종가 M/D        session closed and the newest observation is the latest completed close
//   stale   지난 시세 M/D   anything older than that basis
//   none    시세 미수신      no timestamped US observation
import { latestCompletedUsSession } from './market-calendar.js';

export const US_CORE_SYMBOLS = Object.freeze(['^GSPC', '^IXIC', '^DJI', '^VIX', 'SPY', 'QQQ']);

const LIVE_MAX_MS = 20 * 60000;
const DELAYED_MAX_MS = 90 * 60000;

let KST_PARTS_FORMAT = null; // built once: constructing a formatter per quote label costs more than formatting with it
function kstParts(ms) {
  KST_PARTS_FORMAT ||= new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const p = Object.fromEntries(KST_PARTS_FORMAT.formatToParts(new Date(ms)).map((part) => [part.type, part.value]));
  return { md: `${Number(p.month)}/${Number(p.day)}`, hm: `${p.hour}:${p.minute}` };
}

const result = (state, badge, detail, title) => Object.freeze({ state, badge, detail, title });

function mdOf(date) {
  const [, month, day] = String(date).split('-').map(Number);
  return `${month}/${day}`;
}

/**
 * @param {{ observations: Array<{symbol:string, observedMs:number}>, nowMs?: number, session?: object|null }} input
 */
export function describeQuoteCurrentness({ observations = [], nowMs = Date.now(), session, durableCount } = {}) {
  const basis = session === undefined ? latestCompletedUsSession(nowMs) : session;
  const us = observations.filter((row) => US_CORE_SYMBOLS.includes(row?.symbol) && Number.isFinite(row?.observedMs) && row.observedMs <= nowMs + 60000);
  const count = observations.filter((row) => Number.isFinite(row?.observedMs)).length;
  if (!us.length) {
    return result('none', '미수신', '시각 확인된 시세 없음', '시각이 확인된 미국 핵심 지수 시세가 없습니다.');
  }
  const newestMs = Math.max(...us.map((row) => row.observedMs));
  const ageMs = nowMs - newestMs;
  const at = kstParts(newestMs);
  // Name what the count is — the number of quotes with a confirmed observation time.
  const durable = Number.isFinite(durableCount) && durableCount > 0 ? durableCount : null;
  const suffix = durable != null
    // '시세 16종 (라이브 17종)' read as 17 of 16 — they are two different sets, named as such.
    ? `, 시세 ${durable}종` + (count ? `, 실시간 관측 ${count}종` : '')
    : (count ? `, 시세 ${count}종` : '');
  // The counts are not on the chip or its expanded detail; they stay in
  // the hover title, after the state sentence.
  const counted = suffix ? ` (${suffix.slice(2)})` : '';
  if (basis?.inSession) {
    if (ageMs <= LIVE_MAX_MS) return result('live', 'LIVE', `${at.hm} 기준`, `미국 정규장 중, 최신 관측 ${at.md} ${at.hm} KST${counted}`);
    if (ageMs <= DELAYED_MAX_MS) return result('delayed', '지연', `${Math.round(ageMs / 60000)}분 전`, `미국 정규장 중, 최신 관측 ${at.md} ${at.hm} KST${counted}`);
  } else if (basis && newestMs >= basis.closeMs - 5 * 60000) {
    return result('close', '종가', `${mdOf(basis.date)} 마감`, `미국 정규장 마감, ${mdOf(basis.date)} 종가 기준 (최신 관측 ${at.md} ${at.hm} KST)${counted}`);
  }
  return result('stale', '지난 시세', `${at.md} ${at.hm}`, `최신 관측이 ${basis?.inSession ? '90분 이상 지났습니다' : `${basis ? mdOf(basis.date) + ' 종가보다 오래됐습니다' : '거래 캘린더로 확인되지 않습니다'}`}, 증권사 앱에서 현재가를 확인하세요.${counted}`);
}
