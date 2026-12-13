// The one Korean-session reading (DESIGN §6.1-1): 시장 상태 › 한국's head and lede, 테마와 섹터 › 한국's lines and 오늘's
// 한국장 line all read it, so no screen tells the KRX day another way. Built on korea-session-link.js's pieces:
//   head  — what the KOSPI did, sized against its own recent sessions (koreaSessionHead);
//   lede  — that day's foreign and institutional net purchases first and what the day means against the five- and
//           twenty-session sums; the sums themselves are the flow line's and the flow block's (koreaSessionLink
//           'korea-flows': a net-selling day is never read as foreigners holding
//           the market up), then the cause the data supports: the stocks that pulled the index (day/korea-pull.js) and
//           the day ledger's linked cause when there is one, else the session's closing wrap report and the reason it
//           gives (index-wrap-report.js, attributed to the reporting) — with neither it says none is linked, not
//           "several factors";
//   order — the US session the KRX day followed ('korea-pair') and the US session that ran after its close, with the KRX
//           session that first trades on it ('korea-pending').
// 12/4 (Friday): KOSPI -5.0% after 12/3 SOX +3.9%, foreign -9,958억 on the day after +4.6조 over five sessions, and the
// 12/4 US session (SOX -6.4%) ran after the Korean close; the old lede said "외국인 순매수가 받치는 가운데".
import { claim, say, sayJoin, NOTHING } from '../../shared/claim.js';
import { koreaSessionHead, koreaSessionLink } from './korea-session-link.js';
import { indexWrapReport } from './index-wrap-report.js';
import { withObjectParticle } from '../../content/korean-particle.js';

// The stocks that pulled the index (koreaPull's candidates, at most three), then the ledger's cause when one is linked,
// else the closing wrap report of the session (index-wrap-report.js) — its reason said as the reporting's, or only that it
// covered the move when its headline gives none. "없습니다" only when neither exists.
function causeSaid(pull, kr, linked, wrap) {
  // A session that prints 0.0% has no direction to explain: no "이 상승의 이유" on a +0.03% day.
  if (!Number.isFinite(kr.move) || Number(Math.abs(kr.move).toFixed(1)) === 0) return NOTHING;
  const names = (pull?.candidates || []).slice(0, 3).filter((row) => row?.name && Number.isFinite(row.change));
  const down = kr.move < 0;
  const move = down ? '하락' : '상승';
  const pieces = names.map((row) => say(`${row.name} {c}`, { c: claim({ subject: `stock:${row.subject || row.name}`, measure: 'change1d', asOf: kr.date, figures: [{ value: row.change, unit: 'pct', basis: 'change1d', label: row.name }] }) }));
  const who = pieces.length ? say(`코스피를 가장 많이 ${down ? '끌어내린' : '끌어올린'} 종목은 {list}입니다.`, { list: sayJoin(pieces, ', ') }) : NOTHING;
  const linkedText = String(linked || '').trim();
  const why = linkedText ? say('이날 원인으로 연결된 소식은 {t}입니다.', { t: linkedText })
    : wrap?.reason ? say('마감 시황 보도는 {r} 이유로 꼽습니다.', { r: withObjectParticle(wrap.reason) })
      : wrap ? say(`이 ${move}은 마감 시황 보도가 다뤘습니다.`)
        : say(`이 ${move}의 이유로 연결된 기사나 공시는 아직 없습니다.`);
  return sayJoin([who, why], ' ');
}

/**
 * @param {{history?: object[], flows?: object|null, pull?: object|null, cause?: string|null, news?: object[], live?: object|null}} input
 *   `flows`: buildKrInvestorFlowView; `pull`: day/korea-pull.js koreaPull (used only when it is of the same session);
 *   `cause`: the day ledger's cause label for the KOSPI fact, when one is linked; `news`: the page's news rows (data.json
 *   news, newsIntraday, the six-hour slots), read for the session's closing wrap report; `live`: the KRX session trading
 *   now (korea-live.js koreaLiveSaid, the 한국 view's) — while there is one it leads, the close's head follows it, and the
 *   pending line says that session is trading on the US move instead of "first opening".
 * @returns {null|{date: string, move: number, state: 'pending'|'reflected', live: object|null, head: object, flow: object, cause: object,
 *   lede: object, order: object, pending: object, pendingQuote: object, lines: Array<{id: string, label: string, said: object}>}}
 */
export function koreaSessionRead({ history = [], flows = null, pull = null, cause = null, news = [], live = null } = {}) {
  const link = koreaSessionLink({ history, flows, liveDate: live?.date || null });
  if (!link) return null;
  const line = (id) => link.lines.find((row) => row.id === id)?.said || NOTHING;
  const kr = link.kr;
  const head = koreaSessionHead(history);
  const flow = line('korea-flows');
  const flowDay = link.lines.find((row) => row.id === 'korea-flows')?.day || NOTHING;
  // A large move gets its cause line; a quiet session's lede is its flow alone.
  const wrap = cause ? null : indexWrapReport(news, { asset: 'kospi', date: kr.date, change: kr.move });
  const causeLine = causeSaid(pull?.sessionDate === kr.date ? pull : null, kr, cause, wrap);
  return {
    date: kr.date, move: kr.move, state: link.state, live: live || null,
    head: head?.date === kr.date ? head.said : NOTHING,
    flow, cause: causeLine, lede: sayJoin([flowDay, causeLine], ' '),
    // Chronological: the US session it followed, then the one it has not reflected yet.
    order: sayJoin([line('korea-pair'), line('korea-pending')], ' '),
    pending: line('korea-pending'),
    pendingQuote: link.pendingQuote || NOTHING,
    lines: link.lines
  };
}
