// Two 오늘 blocks beside the six-axis verdict — the market clock with the Korea↔US link check
// (domain/market/session/session-bridge.js) and the probabilistic lean (domain/market/regime/market-lean.js). Neither changes the
// verdict; both say what they are built from.
import { el } from './dom.js';
import { signedText, changeText } from '../../domain/shared/number.js';
import { kindFold, setFoldBody } from './indicator-face.js';
import { buildSessionBridge, renderSessionBridgeContext } from '../../domain/market/session/session-bridge.js';
import { buildMarketLean, renderMarketLeanContext } from '../../domain/market/regime/market-lean.js';
import { buildCloseSeries, closeBasis } from '../../domain/briefing/market-read.js';
import { refreshSharedArtifact, sharedArtifactIsStale } from '../../data/shared-artifacts.js';
import { announceInput } from '../../data/input-landed.js';
import { onRouteInputs } from '../route-inputs.js';
import { selectNewsItems } from '../../state/selectors/news.js';
import { quoteIsNow } from '../../domain/market/session/quote-now.js';
import { shortDate } from '../../domain/content/date-labels.js';
import { vixBandRecord, vixBandLedeSaid } from '../../domain/market/signal/vix-band-record.js';
import { EVENT_BRIEFS, KR_INDEX_WEIGHTS, MARKET_TEMPERATURE, STRESS_OUTCOMES, loadArtifact } from '../../data/artifact-registry.js';

const VERDICT_WORDS = Object.freeze({ supports: '근거 맞음', partial: '일부 맞음', against: '근거 약함', unknown: '판단 보류' });

// What the KOSPI pull line reads — screener rows, the KOSPI weights, briefs, Telegram posts and headlines.
function attributionOf(root, store) {
  const state = store?.getState?.() || {};
  let rows = state.screener?.rows;
  if (!Array.isArray(rows) || !rows.length) { try { rows = root?._aioGetCanonicalScreenerRows?.() || []; } catch (_) { rows = []; } }
  return { rows, krWeights: root?.[KR_INDEX_WEIGHTS.key] || null, briefs: root?.[EVENT_BRIEFS.key]?.briefs || [],
    telegram: [...(root?.AIO_TELEGRAM_CURRENT_ITEMS || []), ...(root?.AIO_TELEGRAM_BROAD_ITEMS || [])], signals: root?.AIO_TELEGRAM_SIGNALS || [], news: selectNewsItems(state) };
}

function snapshotOf(root, store) {
  return store?.getState?.()?.marketSnapshot || root?.AIO_ARCH?.getMarketSnapshot?.() || null;
}

// The AI context (src/ai/context/market-content.js) reads these two hooks so its boot module imports neither model.
const SESSION_QUESTION = /지금|오늘|현재|장전|프리마켓|선물|개장|마감|한국|코스피|코스닥|원화|환율|시장\s*(?:상황|흐름|어때)|왜\s*(?:빠|올|내|떨)/;
const LEAN_QUESTION = /우위|매수|매도|확률|가능성|유리|불리|앞으로|향후|전망|시장\s*(?:상황|흐름|어때)/;
// Both readers rebuild from the current regime and shared artifacts at question time, so a refresh made after the reader
// left 오늘 (a new temperature or stress artifact, a later close) reaches the answer.
// currentRegime comes from the caller (market-regime.js) so this lazy chunk does not re-split the boot selectors.
function exposeContextReaders(root, store, currentRegime) {
  if (!root || root.__aioMarketNowContext || typeof currentRegime !== 'function') return;
  root.__aioMarketNowContext = (text = '') => {
    const lean = () => { const regime = currentRegime(); return leanModel(root, regime?.available ? regime : null); };
    return [
      SESSION_QUESTION.test(text) ? renderSessionBridgeContext(buildSessionBridge({ nowMs: Date.now(), snapshot: snapshotOf(root, store), attribution: attributionOf(root, store) })) : '',
      LEAN_QUESTION.test(text) ? renderMarketLeanContext(lean()) : ''
    ].filter(Boolean).join('\n');
  };
}

// The published lean verdict (model-validation-status.json `marketLean`) is read here, in the lazy chunk, and passed
// as it is; market-lean.js decides what it allows. Until it arrives, or when it cannot load, the lean is not validated.
// One request per root; its landing is announced (input-landed.js) and the painted blocks repaint through their
// input registration below, whoever asked first.
const LEAN_VALIDATION_KEY = '_aioLeanValidation';
function loadLeanValidation(root) {
  if (!root || root[LEAN_VALIDATION_KEY] !== undefined) return root?.__aioLeanPending;
  root[LEAN_VALIDATION_KEY] = null;
  const settle = (status) => { root[LEAN_VALIDATION_KEY] = status || null; if (status) announceInput(root, LEAN_VALIDATION_KEY); };
  root.__aioLeanPending = loadArtifact(root, 'model-validation-status.json').then(settle, () => settle(null));
  return root.__aioLeanPending;
}

// A painted block repaints when an input it reads lands, on the route its anchor sits in (src/ui/route-inputs.js).
function repaintOnInputs(root, anchor, id, keys, rerender) {
  const route = String(anchor?.closest?.('.page')?.id || '').replace(/^page-/, '');
  if (route && typeof rerender === 'function') onRouteInputs(root, route, keys, rerender, id);
}

// The VIX band is read on the same completed US close as the verdict, not the after-hours print.
function vixClose(root, regime) {
  const history = root?._aioHistory || [];
  return buildCloseSeries(history, 'vix', { through: regime?.asOf || closeBasis(history) }).at(-1)?.value ?? null;
}
function leanModel(root, regime) {
  return buildMarketLean({ regime, stress: root?.[STRESS_OUTCOMES.key] || null, temperature: root?.[MARKET_TEMPERATURE.key] || null, vix: vixClose(root, regime), validation: root?.[LEAN_VALIDATION_KEY] || null });
}

// The base rate as bars: days at today's VIX band against every day, the share that fell 5% or more within a month and the
// share that was up a month later (vix-band-record.js; nothing under the sample floor).
function baseBars(doc, record) {
  if (record?.state !== 'current' || !record.risk?.strength?.figures) return [];
  const band = String(record.label || record.band?.label || '');
  const wrap = el(doc, 'div', null, 'mk-base__bars');
  for (const [title, key] of [[`한 달 안 ${record.drawdownAtPct}% 이상 하락`, 'drawdownShare'], ['한 달 뒤 상승', 'upShare']]) {
    const group = el(doc, 'div', null, 'mk-base__group');
    group.append(el(doc, 'p', title, 'mk-base__title'));
    for (const [label, value, cls] of [[`VIX ${band} 구간`, record.risk[key], 'is-now'], ['모든 날', record.baseRisk?.[key], 'is-base']]) {
      if (!Number.isFinite(value)) continue;
      const row = el(doc, 'div', null, `mk-base__row ${cls}`);
      const track = el(doc, 'span', null, 'mk-base__track');
      const fill = el(doc, 'span', null, 'mk-base__fill');
      fill.style.width = `${Math.max(0, Math.min(100, value)).toFixed(1)}%`;
      track.append(fill);
      row.append(el(doc, 'span', label, 'mk-base__label'), track, el(doc, 'span', `${Math.round(value)}%`, 'mk-base__value'));
      group.append(row);
    }
    wrap.append(group);
  }
  return [wrap];
}

const kstStamp = (iso) => { const ms = Date.parse(iso || ''); if (!Number.isFinite(ms)) return null; const s = new Date(ms + 9 * 3600000).toISOString(); return { md: `${Number(s.slice(5, 7))}/${Number(s.slice(8, 10))}`, hm: s.slice(11, 16) }; };
// A current quote names its time; an older one its date and time, so a Saturday print never reads as this morning's.
const obsNote = (row, now) => { const at = kstStamp(row?.observedAt); return !at ? '관측 시각 확인 안 됨' : now ? `${at.hm} 관측` : `${at.md} ${at.hm} 관측`; };
/**
 * The bridge's three cells: US futures (the Nasdaq-100 contract, the S&P 500 beside it), WTI, the won — each with its time.
 * One basis per cell (quote-now.js): the futures only while their quote is now and postdates the last US cash close
 * (otherwise they repeat that session's move and the cell is left out); the won's observed-now change on the 08:00 cut while
 * its quote is now, else its dated close with the close-to-close change from history (`history`: history.json rows).
 */
// The page's live won quote (price-store `_liveData['KRW=X']`: price, pct on the same 08:00 cut, observedAt or ts) as a
// reading, so the bridge cell and the 원/달러 card above it print one quote (-0.32% here beside -0.33% there).
function liveWon(quote) {
  const price = Number(quote?.price);
  const ts = Number(quote?.ts);
  const ms = Date.parse(quote?.observedAt || '') || (ts > 0 ? (ts < 1e12 ? ts * 1000 : ts) : NaN);
  if (!(price > 0) || !Number.isFinite(ms)) return null;
  const pct = quote?.pct == null || quote.pct === '' ? null : Number(quote.pct);
  return { id: 'KRW=X', value: price, change: Number.isFinite(pct) ? pct : null, observedAt: new Date(ms).toISOString() };
}

export function bridgeCells(model, { history = [], nowMs = Date.now(), liveKrw = null } = {}) {
  const base = model?.readings || {};
  // The newer of the snapshot's won and the page's live quote, one reading for the cell.
  const quoted = liveWon(liveKrw);
  const r = quoted && !(Date.parse(base.usdkrw?.observedAt || '') >= Date.parse(quoted.observedAt)) ? { ...base, usdkrw: quoted } : base;
  const cells = [];
  const fut = r.nq?.change != null ? r.nq : r.es?.change != null ? r.es : null;
  if (fut && quoteIsNow(fut.observedAt, { nowMs, afterUsClose: true })) cells.push({ id: 'futures', label: fut === r.nq ? '나스닥 100 선물' : 'S&P 500 선물', value: changeText(fut.change),
    note: `${fut === r.nq && r.es?.change != null ? `S&P 500 선물 ${changeText(r.es.change)} · ` : ''}${obsNote(fut, true)}`, stale: !!model.futuresStale });
  if (r.wti?.change != null) { const now = quoteIsNow(r.wti.observedAt, { nowMs }); cells.push({ id: 'oil', label: 'WTI 유가', value: changeText(r.wti.change), note: `직전 정산 대비 · ${obsNote(r.wti, now)}` }); }
  const won = (value) => `${Number(value).toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}원`;
  if (Number(r.usdkrw?.value) > 0 && quoteIsNow(r.usdkrw.observedAt, { nowMs })) {
    cells.push({ id: 'krw', label: '원/달러 지금', value: won(r.usdkrw.value),
      note: `${r.usdkrw.change != null ? `08:00 기준 대비 ${signedText(r.usdkrw.change, 2, '%')} · ` : ''}${obsNote(r.usdkrw, true)}` });
  } else {
    const closes = buildCloseSeries(history, 'usdkrw').filter((point) => Number(point.value) > 0);
    const last = closes.at(-1), prev = closes.at(-2);
    if (last) cells.push({ id: 'krw', label: '원/달러 종가', value: won(last.value),
      note: `${shortDate(last.date)} 종가${prev ? ` · 직전 종가 대비 ${signedText((last.value / prev.value - 1) * 100, 2, '%')}` : ''}` });
  }
  return cells;
}

export function paintSessionBridge(doc, root, store, anchor, rerender = null, { id = 'home-session-bridge' } = {}) {
  if (!doc || !anchor) return null;
  for (const spec of [KR_INDEX_WEIGHTS, EVENT_BRIEFS]) {
    if (sharedArtifactIsStale(root, spec.key, spec)) refreshSharedArtifact(root, spec).catch(() => {});
  }
  // The KOSPI pull line reads the screener rows and quotes; the clock reads the snapshot and history.
  repaintOnInputs(root, anchor, id, ['screenerRows', 'liveQuotes', 'serverData', '_aioHistory', KR_INDEX_WEIGHTS.key, EVENT_BRIEFS.key], rerender);
  const model = buildSessionBridge({ nowMs: Date.now(), snapshot: snapshotOf(root, store), attribution: attributionOf(root, store) });
  let box = doc.getElementById(id);
  if (!model.available) { if (box) box.hidden = true; return model; }
  // v59.51 (two layers): the bridge is the expert layer of the one Korea line — it opens inside that line's fold.
  if (!box) { box = el(doc, 'div', null, 'session-bridge'); box.id = id; anchor.append(box); }
  // 2026-12-04 (DESIGN §1): one sentence and a three-cell row (미국 선물, 유가, 원/달러), each cell with its observation
  // time; the clock, the Korean session read and the cause checks are the fold's. The day's cause on the face is the 한국
  // lede's (korea-session-read.js), so this face carries only the futures relation (model.next) when there is one.
  const sentence = model.next || '';
  const nodes = sentence ? [el(doc, 'p', sentence, 'session-bridge__head')] : [];
  const cells = bridgeCells(model, { history: root?._aioHistory || [], nowMs: Date.now(), liveKrw: root?._liveData?.['KRW=X'] || null });
  if (cells.length) {
    const row = el(doc, 'div', null, 'session-bridge__cells');
    for (const cell of cells) {
      const box2 = el(doc, 'div', null, `session-bridge__cell${cell.stale ? ' is-stale' : ''}`);
      box2.dataset.cell = cell.id;
      box2.append(el(doc, 'span', cell.label, 'session-bridge__cell-label'), el(doc, 'b', cell.value, 'session-bridge__cell-value'), el(doc, 'span', cell.note, 'session-bridge__cell-note'));
      row.append(box2);
    }
    nodes.push(row);
  }
  const raw = [el(doc, 'p', model.clockLine, 'session-bridge__clock')];
  if (model.koreaRead) {
    const head = el(doc, 'p', null, 'session-bridge__line');
    head.append(el(doc, 'strong', model.koreaHead ? `${model.koreaHead}.` : '한국장이 움직인 이유'), doc.createTextNode(` ${model.koreaRead}`));
    raw.push(head);
  }
  if (model.oil) raw.push(el(doc, 'p', model.oil, 'session-bridge__line'));
  if (model.links.length) {
    const list = el(doc, 'ul', null, 'session-bridge__links');
    for (const link of model.links) {
      const item = el(doc, 'li', null, 'session-bridge__link');
      item.dataset.verdict = link.verdict;
      item.append(el(doc, 'span', link.label, 'session-bridge__label'), doc.createTextNode(' '), el(doc, 'span', VERDICT_WORDS[link.verdict], 'session-bridge__verdict'), el(doc, 'span', ` ${link.evidence}. ${link.text}`, 'session-bridge__text'));
      list.append(item);
    }
    // Live layout (owner reading standard, 3-5 lines a block): the four checks fold under one summary on the face.
    raw.push(list);
  }
  // One raw fold, one style (indicator-face kindFold), holding the clock, the session read and the cause checks.
  const wasOpen = box.querySelector?.(':scope > details')?.open;
  const more = kindFold(doc, 'raw-table', model.links.length ? `장 시계와 원인 후보 ${model.links.length}가지 점검` : '장 시계', raw);
  more.classList.add('session-bridge__more');
  if (wasOpen) more.open = true;
  nodes.push(more);
  box.replaceChildren(...nodes);
  box.title = '판정(6개 지표)은 직전 미국 종가 기준입니다. 이 칸은 그 뒤 공개 시세(한국 종가, 미국 선물, 아시아 지수, 환율)를 이어 읽은 점검이며 판정 합계에 넣지 않습니다.';
  box.hidden = false;
  return model;
}

export function paintMarketLean(doc, root, regime, anchor, rerender = null) {
  if (!doc || !anchor) return null;
  for (const spec of [STRESS_OUTCOMES, MARKET_TEMPERATURE]) {
    if (sharedArtifactIsStale(root, spec.key, spec)) refreshSharedArtifact(root, spec).catch(() => {});
  }
  loadLeanValidation(root);
  repaintOnInputs(root, anchor, 'market-lean', ['_aioHistory', 'serverData', STRESS_OUTCOMES.key, MARKET_TEMPERATURE.key, LEAN_VALIDATION_KEY], rerender);
  const model = leanModel(root, regime);
  let box = doc.getElementById('home-lean');
  if (!model.us.available) { if (box) box.hidden = true; return model; }
  // 시장 상태 › 지금's base-rate block (DESIGN 2026-12-02 §4): one sentence on days at today's VIX band against every day
  // and its bars; the tilt's state, the votes, the risk line, what would change it and the Korea reference are the raw fold.
  // market-lean.js maps no lean to a choice, so there is no choice line to show.
  if (!box) { box = el(doc, 'div', null, 'market-lean'); box.id = 'home-lean'; anchor.insertAdjacentElement('afterend', box); }
  const record = vixBandRecord(root?.[STRESS_OUTCOMES.key] || null, vixClose(root, regime));
  const lede = vixBandLedeSaid(record).text || model.us.risk?.text || model.us.read;
  const head = el(doc, 'p', null, 'market-lean__head');
  const chip = el(doc, 'span', model.us.label, 'market-lean__state');
  chip.dataset.score = model.us.key;
  head.append(el(doc, 'span', model.us.spoken ? '앞으로 한 달, 미국 시장 기울기' : '미국 6개 지표 상태', 'market-lean__title'), chip);
  if (model.us.frequency) head.append(el(doc, 'span', model.us.frequency, 'market-lean__note'));
  // The VIX-band drawdown record beside the state (market-lean.js us.risk; '없음' until the weekly lane publishes it).
  if (model.us.risk) {
    const risk = el(doc, 'span', model.us.risk.text, 'market-lean__risk');
    risk.dataset.state = model.us.risk.state;
    head.append(risk);
  }
  const items = el(doc, 'ul', null, 'market-lean__items');
  for (const item of model.us.items) {
    const li = el(doc, 'li', item.text, 'market-lean__item');
    li.dataset.vote = String(item.vote);
    items.append(li);
  }
  const disclaimer = model.us.spoken ? '시장 전체의 조건부 설명이며 개별 종목의 매수·매도 지시나 가격 예측이 아닙니다.' : '시장 전체의 지표 상태이며 개별 종목의 매매 지시나 가격 예측이 아닙니다.';
  chip.title = disclaimer;
  const nodes = [el(doc, 'p', model.us.read, 'market-lean__read'), el(doc, 'h4', '근거', 'market-lean__sub'), items];
  if (model.us.basis) nodes.push(el(doc, 'p', model.us.basis, 'market-lean__note'));
  if (model.us.countNote) nodes.push(el(doc, 'p', model.us.countNote, 'market-lean__note'));
  if (model.us.flip) nodes.push(el(doc, 'p', `바뀌는 조건: ${model.us.flip}`, 'market-lean__note'));
  if (model.kr.available) {
    const list = el(doc, 'ul', null, 'market-lean__items');
    for (const item of model.kr.items) list.append(el(doc, 'li', item.text, 'market-lean__item'));
    nodes.push(el(doc, 'h4', `한국 참고: ${model.kr.label}`, 'market-lean__sub'), el(doc, 'p', model.kr.read, 'market-lean__read'), list);
  }
  nodes.push(el(doc, 'p', disclaimer, 'market-lean__note'));
  let fold = box.querySelector?.(':scope > details');
  if (!fold) fold = kindFold(doc, 'method', '기울기의 근거와 바뀌는 조건'); // the block's raw fold is the past-outcome table (stress-outcomes.js)
  setFoldBody(fold, [head, ...nodes]);
  box.replaceChildren(el(doc, 'p', lede, 'market-lean__lede'), ...baseBars(doc, record), fold);
  box.hidden = false;
  return model;
}

// The 오늘 hero call (src/ui/components/home-regime.js renderHomeRegime): the AI context's two readers only. 오늘's
// 한국장 block is home-face.js's; the clock and the Korea↔US checks are 시장 상태 › 한국's.
export function paintHome(doc, root, store, regime, rerender, currentRegime) {
  exposeContextReaders(root, store, currentRegime);
  return loadLeanValidation(root);
}
