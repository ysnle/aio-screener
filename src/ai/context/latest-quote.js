// "지금 얼마야" for one listing or instrument: the latest quote the screens themselves show, beside the completed close the
// chat tools give. A stock reads the page's live quote store (root._liveData, the 종목 머리 price and its Pre/After line,
// src/ui/pages/entity.js); an instrument reads the newer of that store and the published market snapshot (the 오늘 cards
// and the session bridge). The basis word comes from the market clock (session-bridge.js marketClock): 프리마켓, 장중,
// 시간외, 서울 장중, 정규장 종가, or 24시간 거래 for currencies, commodities and coins. With no quote the line says so,
// so a time=now question is never answered with a searched price while the app has one, nor with a close called "지금".
import { marketClock } from '../../domain/market/session/session-bridge.js';
import { kstMinute } from '../../domain/content/kst-stamp.js';
import { formatScreenerPrice } from '../../domain/instruments/listing-market.js';
import { marketInstrument, priceUnitOf } from '../../domain/instruments/market-instruments.js';
import { readNumber, signedText } from '../../domain/shared/number.js';

const DAY_MS = 86400000;
// A quote older than this is not "지금" in any market (a long weekend is three days).
const QUOTE_MAX_AGE_MS = 4 * DAY_MS;
// A quote stamped after now is a clock or feed error, not a newer price: past this skew it is not read.
const QUOTE_FUTURE_SKEW_MS = 5 * 60000;
const ALL_DAY_KINDS = new Set(['fx', 'commodity', 'crypto']);
const KR_INDEXES = new Set(['^KS11', '^KQ11']);
const isKr = (sym) => /\.K[SQ]$/.test(sym) || KR_INDEXES.has(sym);
const stamp = (value) => {
  const ms = typeof value === 'number' ? value : Date.parse(value || '');
  return Number.isFinite(ms) ? ms : null;
};

function liveQuote(root, sym) {
  const live = root?._liveData?.[sym];
  const price = readNumber(live?.price);
  if (!live || price == null || price <= 0) return null;
  const at = stamp(live.observedAt) ?? stamp(live.ts);
  const ext = root?._extHoursData?.[sym];
  const extPrice = readNumber(live.extPrice) ?? readNumber(ext?.price);
  const extSession = live.extSession || ext?.session || null;
  return { price, pct: readNumber(live.pct), at, currency: live.currency || null, ext: extPrice != null && extPrice > 0 ? { price: extPrice, pct: readNumber(live.extPct) ?? readNumber(ext?.pct), session: extSession, at: stamp(ext?.ts) ?? at } : null };
}

function snapshotQuote(root, sym) {
  let snapshot = null;
  try { snapshot = root?.AIO_ARCH?.getMarketSnapshot?.() || null; } catch (_) { snapshot = null; }
  const row = [...(snapshot?.quotes || []), ...(snapshot?.evidenceQuotes || [])].find((item) => item?.instrumentId === sym && Number.isFinite(item.value));
  return row ? { price: row.value, pct: readNumber(row.changePct), at: stamp(row.observedAt), session: row.session || null, delayed: /DELAYED/.test(String(row.session || row.quality || '')) } : null;
}

// The basis word is the observation's own: the session phase at the time the quote was taken, not at the time the question
// is asked. A Friday-noon print read on Saturday is a mid-session value, never "정규장 종가".
function basisWord(sym, quote, clock, observed) {
  const instrument = marketInstrument(sym);
  if (instrument && ALL_DAY_KINDS.has(instrument.kind)) return `24시간 거래 시세${quote.delayed ? '(지연)' : ''}`;
  // The feed's own session mark wins over the clock: a row marked closed is that market's close (a yield stops before the
  // stock close).
  const marked = /CLOSED/.test(String(quote.session || ''));
  if (isKr(sym)) {
    if (marked) return '서울 종가';
    if (observed.kr.phase === 'regular') return clock.kr.phase === 'regular' && observed.kstDate === clock.kstDate ? '서울 장중' : '서울 장중 관측값(종가 아님)';
    // A print from the closing auction window is the close once that window has passed.
    return observed.kr.phase === 'closing' && clock.kr.phase === 'closing' ? '서울 장 마감 직후(종가 확정 전)' : '서울 종가';
  }
  if (quote.session === 'AFTER_HOURS') return '시간외';
  if (!marked && observed.us.phase === 'regular') return clock.us.phase === 'regular' && observed.us.sessionDate === clock.us.sessionDate ? '장중' : '장중 관측값(종가 아님)';
  return '정규장 종가';
}

/**
 * The latest quote for `symbol` as one line, or the line that says there is none.
 * @returns {{ text: string, quote: object|null }}
 */
export function latestQuote(root, symbol, { now = Date.now() } = {}) {
  const sym = String(symbol || '').trim().toUpperCase();
  const instrument = marketInstrument(sym);
  const live = liveQuote(root, sym);
  const snap = instrument ? snapshotQuote(root, sym) : null;
  const pick = [live, snap].filter((quote) => quote && quote.at != null && now - quote.at <= QUOTE_MAX_AGE_MS && quote.at - now <= QUOTE_FUTURE_SKEW_MS)
    .sort((a, b) => b.at - a.at)[0] || null;
  if (!pick) return { quote: null, text: `${sym} 지금 시세: 앱에 지금 시세가 없습니다. 아래 완료된 종가가 가장 최근 값이며, 지금 가격으로 부르지 않고 웹에서 가격을 찾지 않는다.` };
  const clock = marketClock(now);
  const unit = instrument ? priceUnitOf(sym, 'USD') : priceUnitOf(sym, pick.currency || 'USD');
  const money = (value) => (unit === 'pt' ? value.toLocaleString('en-US', { maximumFractionDigits: 2 }) : unit === '%' ? `${value.toFixed(3)}%` : formatScreenerPrice(value, unit));
  const change = (pct) => (pct == null ? '' : `, ${signedText(pct, 2, '%')}`);
  // The extended-hours line the 종목 머리 shows (Pre/After) while the US session is in that phase.
  const extSession = pick.ext && (pick.ext.session === 'pre' || pick.ext.session === 'post' || pick.ext.session === 'after') ? pick.ext.session : null;
  const usExtended = !isKr(sym) && (clock.us.phase === 'pre' || clock.us.phase === 'post' || clock.us.phase === 'overnight');
  if (extSession && usExtended) {
    const word = extSession === 'pre' ? '프리마켓' : '시간외(애프터마켓)';
    return { quote: { ...pick.ext, basis: word }, text: `${sym} 지금 시세(종목 화면과 같은 값): ${word} ${money(pick.ext.price)}${change(pick.ext.pct)}(${kstMinute(new Date(pick.ext.at).toISOString())} KST 관측, 직전 정규장 종가 ${money(pick.price)} 대비). 정규장 종가가 아니다.` };
  }
  const word = basisWord(sym, pick, clock, marketClock(Math.min(pick.at, now)));
  // A US close read during the pre-market or after-hours says the app holds no extended-hours print for it.
  const noExtended = word === '정규장 종가' && usExtended && !instrument ?`, 앱에 ${clock.us.phase === 'pre' ? '프리마켓' : '시간외'} 시세는 없다` : '';
  return { quote: { ...pick, basis: word }, text: `${sym} 지금 시세(화면과 같은 값): ${word} ${money(pick.price)}${change(pick.pct)}(${kstMinute(new Date(pick.at).toISOString())} KST 관측${noExtended}).` };
}
