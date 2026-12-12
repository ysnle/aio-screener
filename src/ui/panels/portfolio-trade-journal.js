// 매매일지 · 복기 panel. The record and the reader's rules are stored through the shell's
// portfolio vault path (root._aioPortfolioTrades: same PIN encryption and backup as holdings and the account ledger);
// the numbers come from src/domain/portfolio/trade-journal.js. The form is built once per page mount so a live-quote
// re-render never wipes what the reader is typing; only the summary, mirrors and list are redrawn.
import { consumeResearchHandoff } from '../navigation/research-handoff.js';
import { announce } from '../behaviors/announce.js';
import { TRADE_REASONS, TRADE_MOODS, TRADE_NOTE_MAX, QTY_MIN, journalIntake, nextTradeSeq, normalizeJournal, normalizeTrade, normalizeRules, realizeTrades, journalReview, rulesMirror, qtyText, sellCoverageLines } from '../../domain/portfolio/trade-journal.js';
import { signedText } from '../../domain/shared/number.js';
import { el } from '../components/dom.js';

const FIELD_ERRORS = Object.freeze({ symbol: '종목 코드를 확인하세요', date: '날짜를 확인하세요', time: '체결 시각을 확인하세요(예: 14:30)', side: '매수·매도를 고르세요', qty: '수량은 0보다 커야 합니다',
  'qty-small': `수량이 너무 작습니다(${qtyText(QTY_MIN)} 이상)`, price: '가격은 0보다 커야 합니다', fee: '수수료는 0 이상이어야 합니다', currency: '통화를 확인하세요' });
// The form control an error points at.
const ERROR_FIELD = Object.freeze({ 'qty-small': 'qty' });
const CURRENCY_OPTIONS = Object.freeze([['', '종목으로 정함(한국 원, 그 외 달러)'], ['USD', 'USD 달러'], ['KRW', 'KRW 원'], ['JPY', 'JPY 엔'], ['EUR', 'EUR 유로'], ['GBP', 'GBP 파운드'], ['HKD', 'HKD 홍콩달러'], ['TWD', 'TWD 대만달러'], ['CNY', 'CNY 위안']]);
// Rows the record list shows per step; 더 보기 adds the next step.
const LIST_STEP = 60;

function field(doc, label, input) {
  if (!input.getAttribute('aria-label')) input.setAttribute('aria-label', label);
  const wrap = el(doc, 'label', null, 'pf-trade-field');
  wrap.append(el(doc, 'span', label), input);
  return wrap;
}
function input(doc, id, { type = 'text', placeholder = '', step = null, min = null, value = '' } = {}) {
  const node = el(doc, 'input');
  node.id = id; node.type = type; node.placeholder = placeholder; node.value = value;
  if (step != null) node.step = step;
  if (min != null) node.min = min;
  if (type === 'number') node.inputMode = 'decimal';
  return node;
}
function select(doc, id, options) {
  const node = el(doc, 'select');
  node.id = id;
  for (const [value, label] of options) { const option = el(doc, 'option', label); option.value = value; node.append(option); }
  return node;
}
const money = (amount, currency) => `${amount < 0 ? '-' : amount > 0 ? '+' : ''}${currency === 'KRW' ? '₩' : currency === 'USD' ? '$' : ''}${Math.abs(amount).toLocaleString('en-US', { maximumFractionDigits: currency === 'KRW' ? 0 : 2 })}${currency === 'KRW' || currency === 'USD' ? '' : ` ${currency}`}`;
const pct = (value, digits = 1) => (value == null ? '—' : signedText(value, digits, '%'));
const todayKst = (now = Date.now()) => new Date(now + 9 * 3600000).toISOString().slice(0, 10);

function store(root) {
  const api = root?._aioPortfolioTrades;
  return api && typeof api.read === 'function' && typeof api.write === 'function' ? api : null;
}
export function readJournal(root) { return normalizeJournal(store(root)?.read?.() || null); }
function readIntake(root) { return journalIntake(store(root)?.read?.() || null); }

function buildSkeleton(doc, host, root) {
  host.replaceChildren();
  host.dataset.aioTradeJournal = 'built';
  host.append(el(doc, 'h2', '매매일지, 복기', 'briefing-h2'),
    el(doc, 'p', '끝난 거래의 손익과 내 매매 습관을, 내가 적은 기록과 원칙으로만 보여 줍니다.', 'theme-strength-basis'));
  const form = el(doc, 'details', null, 'pf-trade-form');
  form.id = 'pf-trade-form';
  form.append(el(doc, 'summary', '거래 기록하기'));
  const grid = el(doc, 'div', null, 'pf-trade-grid');
  grid.append(
    field(doc, '날짜', input(doc, 'pf-trade-date', { type: 'date', value: todayKst() })),
    field(doc, '체결 시각(선택)', input(doc, 'pf-trade-time', { type: 'time' })),
    field(doc, '구분', select(doc, 'pf-trade-side', [['buy', '매수'], ['sell', '매도']])),
    field(doc, '종목', input(doc, 'pf-trade-symbol', { placeholder: '티커' })),
    field(doc, '수량', input(doc, 'pf-trade-qty', { type: 'number', min: '0', step: 'any' })),
    field(doc, '가격', input(doc, 'pf-trade-price', { type: 'number', min: '0', step: 'any' })),
    field(doc, '통화', select(doc, 'pf-trade-currency', CURRENCY_OPTIONS)),
    field(doc, '수수료·세금', input(doc, 'pf-trade-fee', { type: 'number', min: '0', step: 'any', placeholder: '0' })),
    field(doc, '이유', select(doc, 'pf-trade-reason', [['other', TRADE_REASONS.other], ...Object.entries(TRADE_REASONS).filter(([key]) => key !== 'other')])),
    field(doc, '그때 마음', select(doc, 'pf-trade-mood', [['', '적지 않음'], ...Object.entries(TRADE_MOODS)])),
    field(doc, '적어 둔 손절 가격(매수 시)', input(doc, 'pf-trade-stop', { type: 'number', min: '0', step: 'any' })),
    field(doc, '목표 가격(매수 시)', input(doc, 'pf-trade-target', { type: 'number', min: '0', step: 'any' }))
  );
  const note = el(doc, 'textarea');
  note.id = 'pf-trade-note'; note.maxLength = TRADE_NOTE_MAX; note.rows = 3; note.placeholder = '왜 사는가, 무엇이 깨지면 다시 보는가';
  note.setAttribute('aria-label', '근거와 깨지는 조건');
  const actions = el(doc, 'div', null, 'pf-trade-actions');
  const add = el(doc, 'button', '기록', 'aio-btn-table primary');
  add.type = 'button'; add.dataset.tradeAction = 'add';
  const status = el(doc, 'span', '기록은 보유 종목과 같은 방식(PIN 설정 시 암호화)으로 이 브라우저에만 저장됩니다.', 'sh-muted-note');
  status.id = 'pf-trade-status'; status.setAttribute('role', 'status');
  actions.append(add, status);
  form.append(grid, field(doc, '근거와 깨지는 조건', note), actions);

  const rules = el(doc, 'details', null, 'pf-trade-rules');
  rules.id = 'pf-trade-rules';
  rules.append(el(doc, 'summary', '내 원칙'));
  const r = readJournal(root).rules;
  const rulesGrid = el(doc, 'div', null, 'pf-trade-grid');
  rulesGrid.append(
    field(doc, '한 종목 최대 비중(%)', input(doc, 'pf-rule-max-position', { type: 'number', min: '1', step: 'any', value: r.maxPositionPct ?? '' })),
    field(doc, '현금 최소 비중(%)', input(doc, 'pf-rule-min-cash', { type: 'number', min: '1', step: 'any', value: r.minCashPct ?? '' })),
    field(doc, '내 손절 비율(-%)', input(doc, 'pf-rule-stop', { type: 'number', min: '1', step: 'any', value: r.stopLossPct ?? '' })),
    field(doc, '보유 종목 최대 개수', input(doc, 'pf-rule-max-positions', { type: 'number', min: '1', step: '1', value: r.maxPositions ?? '' }))
  );
  const saveRules = el(doc, 'button', '원칙 저장', 'aio-btn-table');
  saveRules.type = 'button'; saveRules.dataset.tradeAction = 'rules';
  rules.append(el(doc, 'p', '내가 정한 기준입니다. 아래에서 지금 보유 상태가 이 기준과 어긋나는지만 보여 줍니다(권고가 아닙니다).', 'theme-strength-basis'), rulesGrid, saveRules);

  const dynamic = el(doc, 'div', null, 'pf-trade-dynamic');
  dynamic.id = 'pf-trade-dynamic';
  host.append(form, rules, dynamic);
}

function readForm(doc) {
  const value = (id) => doc.getElementById(id)?.value ?? '';
  return { date: value('pf-trade-date'), time: value('pf-trade-time'), side: value('pf-trade-side'), symbol: value('pf-trade-symbol'), qty: value('pf-trade-qty'), price: value('pf-trade-price'),
    currency: value('pf-trade-currency'), fee: value('pf-trade-fee'), reason: value('pf-trade-reason'), mood: value('pf-trade-mood') || null, stop: value('pf-trade-stop'), target: value('pf-trade-target'), note: value('pf-trade-note') };
}
function setStatus(doc, text) { const node = doc.getElementById('pf-trade-status'); if (node) node.textContent = text; }

async function persist(doc, root, journal, okText, rerender) {
  const api = store(root);
  if (!api) { setStatus(doc, '저장 경로를 불러오지 못했습니다. 새로고침 후 다시 시도하세요.'); return false; }
  setStatus(doc, '저장 중…');
  let ack = null;
  try { const draft = readDraft(root); ack = await api.write({ version: journal.version, trades: journal.trades, rules: journal.rules, ...(draft ? { draft } : {}) }); } catch (_) { ack = null; }
  setStatus(doc, ack && ack.ok ? okText : '영구 저장에 실패했습니다 — 새로고침하면 이 기록이 사라질 수 있습니다.');
  rerender();
  return !!(ack && ack.ok);
}

/** Current-book inputs for the rule mirror: weights of total assets (cash included) and open P&L by holding. */
function bookOf(surface) {
  const rows = Array.isArray(surface?.rows) ? surface.rows : [];
  const total = Number(surface?.totalAssets);
  const weights = Number.isFinite(total) && total > 0 ? rows.filter((row) => Number(row.value) > 0).map((row) => ({ symbol: row.symbol, pct: row.value / total * 100 })) : [];
  // v58.63 (architecture audit UI-D02): an undeclared price currency fell through `!row.currency`, so a KRW cost was divided
  // into a USD close ("-99.9% 손절 위반") while the surface held that P&L. The price side uses the listing currency as the
  // surface does; a cost in another currency is not compared.
  const losses = rows.filter((row) => {
    const priceCurrency = row.currency || row.listingCurrency || null;
    return Number(row.price) > 0 && Number(row.avgCost) > 0 && (!row.costCurrency || row.costCurrency === priceCurrency);
  }).map((row) => ({ symbol: row.symbol, pnlPct: (row.price / row.avgCost - 1) * 100 }));
  // v58.63 (UI-D01): Number(null) is 0, so an unentered cash balance read "지금 현금 0.0% — 벗어남"; and the holding count
  // came from valued rows only ("지금 0개" with two holdings awaiting a value). Missing stays missing; the count is the book's.
  const cashPct = surface?.cashPct == null || !Number.isFinite(Number(surface.cashPct)) ? null : Number(surface.cashPct);
  const holdingCount = Number.isFinite(Number(surface?.holdingCount)) ? Number(surface.holdingCount) : rows.length;
  return { weights, cashPct, losses, holdingCount };
}

function renderDynamic(doc, root, host, surface) {
  const target = doc.getElementById('pf-trade-dynamic');
  if (!target) return;
  const intake = readIntake(root);
  const journal = intake.journal;
  const { closed, open, sells: coverage } = realizeTrades(journal.trades);
  const review = journalReview(closed, journal.rules);
  const mirror = rulesMirror(journal.rules, bookOf(surface));
  const parts = [];
  if (mirror.length) {
    const box = el(doc, 'section', null, 'pf-trade-block');
    box.append(el(doc, 'h3', '내 원칙과 지금 상태', 'pf-trade-h3'));
    const list = el(doc, 'ul', null, 'pf-trade-mirror');
    for (const row of mirror) {
      const li = el(doc, 'li', null, `pf-trade-mirror-row is-${row.ok == null ? 'unknown' : row.ok ? 'favorable' : 'burden'}`);
      li.append(el(doc, 'span', row.ok == null ? '확인 불가' : row.ok ? '지킴' : '벗어남', 'pf-trade-mirror-state'), el(doc, 'strong', row.label), el(doc, 'span', ` — ${row.text}`));
      list.append(li);
    }
    box.append(list);
    parts.push(box);
  }
  const s = review.stats;
  const summary = el(doc, 'section', null, 'pf-trade-block');
  summary.append(el(doc, 'h3', '끝난 거래의 결과', 'pf-trade-h3'));
  if (!s.n) {
    summary.append(el(doc, 'p', journal.trades.length ? `매수 기록 ${open.length}건이 아직 열려 있습니다. ` : '아직 기록이 없습니다.', 'briefing-empty'));
  } else {
    const cards = el(doc, 'div', null, 'pf-trade-cards');
    const card = (label, value, sub) => { const node = el(doc, 'div', null, 'pf-trade-card'); node.append(el(doc, 'span', label, 'pf-trade-card-label'), el(doc, 'strong', value, 'pf-trade-card-value'), sub ? el(doc, 'span', sub, 'pf-trade-card-sub') : ''); return node; };
    cards.append(
      // One closing sell is one trade, however many buy lots it closed.
      card('끝난 거래(매도 기준)', `${s.n}건`, `이익 ${s.wins}, 손실 ${s.losses}${s.flats ? `, 보합 ${s.flats}` : ''}`),
      card('승률(보합 제외)', s.winRate == null ? '—' : `${s.winRate.toFixed(0)}%`, review.small ? `${s.n}건 기록, 표본 적음` : null),
      card('평균 이익, 손실', `${pct(s.avgWinPct)}, ${pct(s.avgLossPct)}`, s.payoff == null ? null : `손익비 ${s.payoff.toFixed(2)}`),
      card('실현 손익', Object.entries(s.pnlByCurrency).map(([currency, amount]) => money(amount, currency)).join(', ') || '—', '수수료·세금 반영'),
      card('보유 기간 중앙값', `이익 ${s.holdWinDays ?? '—'}일, 손실 ${s.holdLossDays ?? '—'}일`, null),
      // v58.75 (spec F6): shown only when some closed lot carried a stop price.
      ...(s.stopKept?.n ? [card('손절 가격 지킴', `${s.stopKept.kept}/${s.stopKept.n}건`, '매수 때 적은 손절 가격 이상에서 판 비율')] : [])
    );
    summary.append(cards);
    if (review.notes.length) {
      summary.append(el(doc, 'h4', '내 기록에서 보이는 것', 'pf-trade-h4'));
      const list = el(doc, 'ul', null, 'pf-trade-notes');
      for (const note of review.notes) list.append(el(doc, 'li', note.text, `is-${note.tone}`));
      summary.append(list);
    }
    if (s.byReason.length > 1) {
      const fold = el(doc, 'details', null, 'pf-trade-fold');
      fold.append(el(doc, 'summary', '매수 이유별 결과'));
      const list = el(doc, 'ul', null, 'pf-trade-notes');
      for (const row of s.byReason) list.append(el(doc, 'li', `${row.label} — ${row.n}건, 이익 ${row.wins}건, 평균 ${pct(row.avgPct)}`));
      fold.append(list);
      summary.append(fold);
    }
    // v58.75 (spec F6): results by the mood written at the buy, from the reader's own record (hidden with no mood written).
    if (s.byMood.length) {
      const fold = el(doc, 'details', null, 'pf-trade-fold');
      fold.append(el(doc, 'summary', '매수할 때 마음별 결과'));
      const list = el(doc, 'ul', null, 'pf-trade-notes');
      for (const row of s.byMood) list.append(el(doc, 'li', `${row.label} — ${row.n}건, 이익 ${row.wins}건, 평균 ${pct(row.avgPct)}`));
      fold.append(list);
      summary.append(fold);
    }
  }
  // Open buys are read against the close in the 보유 종목 상태 table; a lot whose symbol is not in the holdings is counted.
  const held = new Set((surface?.rows || []).flatMap((row) => [row.symbol, row.listingSymbol].filter(Boolean).map((symbol) => String(symbol).toUpperCase())));
  const unheld = open.filter((lot) => !held.has(lot.symbol));
  if (surface && unheld.length) summary.append(el(doc, 'p', `보유 목록에 없는 열린 매수 기록 ${unheld.length}건(${[...new Set(unheld.map((lot) => lot.symbol))].join(', ')})은 종가와 비교하지 않았습니다.`, 'theme-strength-basis'));
  parts.push(summary);
  if (journal.trades.length) {
    const fold = el(doc, 'details', null, 'pf-trade-fold');
    // A redraw (더 보기, 삭제, a live quote) keeps the record list as open as the reader left it.
    fold.id = 'pf-trade-records';
    fold.open = !!doc.getElementById('pf-trade-records')?.open;
    fold.append(el(doc, 'summary', `전체 기록 ${journal.trades.length}건${open.length ? `, 아직 열린 매수 ${open.length}건` : ''}`));
    // Each sell not wholly in the result says how much of it is in and why the rest is out.
    const uncovered = sellCoverageLines(coverage);
    if (uncovered.length) {
      const noBuy = coverage.some((sell) => sell.noBuyQty > 0);
      fold.append(el(doc, 'p', `손익에 다 들어가지 않은 매도 ${uncovered.length}건${noBuy ? '(매수 기록 없는 수량은 일지 시작 전에 산 것일 수 있습니다)' : ''}.`, 'theme-strength-basis'));
      const notes = el(doc, 'ul', null, 'pf-trade-notes');
      for (const line of uncovered.slice(0, 5)) notes.append(el(doc, 'li', line));
      if (uncovered.length > 5) notes.append(el(doc, 'li', `외 ${uncovered.length - 5}건`));
      fold.append(notes);
    }
    if (intake.duplicateIds || intake.dropped) {
      fold.append(el(doc, 'p', [intake.duplicateIds ? `식별자가 겹친 기록 ${intake.duplicateIds}건은 따로 구분했습니다.` : '', intake.dropped ? `읽을 수 없는 기록 ${intake.dropped}건은 목록과 계산에서 빠졌습니다.` : ''].filter(Boolean).join(' '), 'theme-strength-basis'));
    }
    const shown = Math.max(LIST_STEP, Number(host.dataset.tradeShown) || LIST_STEP);
    const rows = journal.trades.map((trade, index) => ({ trade, index })).reverse();
    const list = el(doc, 'ul', null, 'pf-trade-list');
    for (const { trade, index } of rows.slice(0, shown)) {
      const li = el(doc, 'li', null, 'pf-trade-row');
      li.append(el(doc, 'span', `${trade.date}${trade.time ? ` ${trade.time}` : ''} ${trade.side === 'buy' ? '매수' : '매도'} ${trade.symbol} ${qtyText(trade.qty)}주 @ ${money(trade.price, trade.currency).replace(/^\+/, '')}`, 'pf-trade-row-main'),
        el(doc, 'span', `${TRADE_REASONS[trade.reason] || ''}${trade.mood ? `, ${TRADE_MOODS[trade.mood]}` : ''}${trade.note ? `, ${trade.note}` : ''}`, 'pf-trade-row-sub'));
      const remove = el(doc, 'button', '삭제', 'aio-btn-table pf-trade-remove');
      remove.type = 'button'; remove.dataset.tradeAction = 'remove'; remove.dataset.tradeId = trade.id; remove.dataset.tradeIndex = String(index);
      remove.setAttribute('aria-label', `${trade.date} ${trade.symbol} 기록 삭제`);
      li.append(remove);
      list.append(li);
    }
    fold.append(list);
    if (rows.length > shown) {
      const more = el(doc, 'button', `더 보기(${Math.min(LIST_STEP, rows.length - shown)}건, 남은 ${rows.length - shown}건)`, 'aio-btn-table');
      more.type = 'button'; more.dataset.tradeAction = 'more';
      fold.append(el(doc, 'p', `최근 ${shown}건 표시`, 'sh-muted-note'), more);
    }
    parts.push(fold);
  }
  target.replaceChildren(...parts);
  const form = doc.getElementById('pf-trade-form');
  if (form && !journal.trades.length && !form.dataset.touched) form.open = true;
}

/** Called on every portfolio render. */
export function renderTradeJournal({ documentRef: doc, root, surface }) {
  const host = doc?.getElementById('pf-trades');
  if (!host) return;
  host.hidden = false;
  if (host.dataset.aioTradeJournal !== 'built') { buildSkeleton(doc, host, root); restoreDraft(doc, root); }
  renderDynamic(doc, root, host, surface);
  startBuyFromHandoff(doc, root);
}

// An unsaved record is a private draft: it is kept beside the journal in the same store (PIN encryption included),
// never in the address, until the reader saves it as a trade or discards it. Old journals simply have no draft.
const DRAFT_FIELDS = Object.freeze(['date', 'time', 'side', 'symbol', 'qty', 'price', 'currency', 'fee', 'reason', 'mood', 'stop', 'target', 'note']);
// Fields the form starts filled (today, 매수, 기타) do not make a draft by themselves.
const DRAFT_DEFAULTS = new Set(['date', 'side', 'reason']);
const draftOrNull = (draft) => (draft && typeof draft === 'object' && DRAFT_FIELDS.some((key) => !DRAFT_DEFAULTS.has(key) && draft[key]) ? draft : null);
export function readDraft(root) { return draftOrNull(store(root)?.read?.()?.draft); }
export function writeDraft(root, draft) {
  const api = store(root);
  if (!api || root?.isPortfolioLocked?.() === true) return Promise.resolve({ ok: false });
  const { draft: _previous, ...journal } = api.read() || {};
  return api.write(draft ? { ...journal, draft } : journal);
}
function formDraft(doc) {
  const values = readForm(doc);
  return draftOrNull(Object.fromEntries(DRAFT_FIELDS.map((key) => [key, String(values[key] ?? '')])));
}
// The form and every fold around it open (the 기록 fold of the page stayed closed, so the seeded form was invisible).
function openForm(doc) {
  const form = doc.getElementById('pf-trade-form');
  for (let node = form; node; node = node.parentNode) if (node.tagName === 'DETAILS') node.open = true;
  if (form) form.dataset.touched = '1';
  const discard = doc.getElementById('pf-trade-discard');
  if (discard) discard.hidden = false;
}
const formControl = (doc, key) => doc.getElementById(`pf-trade-${key}`);
function fillForm(doc, values) {
  for (const key of DRAFT_FIELDS) { const control = formControl(doc, key); if (control && values[key] != null) control.value = String(values[key]); }
}
// Typing keeps the draft (a short pause, then one write); 초안 지우기 empties the form and the stored draft. The
// listeners belong to the form element, which the next skeleton build replaces.
function watchDraft(doc, root) {
  const form = doc.getElementById('pf-trade-form');
  if (!form) return;
  let timer = null;
  const discard = el(doc, 'button', '초안 지우기', 'aio-btn-table');
  discard.type = 'button'; discard.id = 'pf-trade-discard';
  const sync = () => { discard.hidden = !formDraft(doc); };
  const save = () => { clearTimeout(timer); timer = setTimeout(() => { sync(); writeDraft(root, formDraft(doc)); }, 400); };
  discard.addEventListener('click', () => {
    clearTimeout(timer);
    fillForm(doc, Object.fromEntries(DRAFT_FIELDS.filter((key) => !DRAFT_DEFAULTS.has(key)).map((key) => [key, ''])));
    writeDraft(root, null);
    sync();
    setStatus(doc, '기록 초안을 지웠습니다.');
    formControl(doc, 'symbol')?.focus?.();
  });
  form.addEventListener('input', save);
  form.addEventListener('change', save);
  (form.querySelector('.pf-trade-actions') || form).append(discard);
  sync();
}
function restoreDraft(doc, root) {
  watchDraft(doc, root);
  const draft = readDraft(root);
  if (!draft) return;
  fillForm(doc, draft);
  openForm(doc);
  setStatus(doc, `${draft.symbol ? `${draft.symbol} ` : ''}저장하지 않은 기록 초안을 이어 씁니다.`);
}

// 종목's thesis conditions arrive as a buy draft: the condition is written on the buy record, the holding's one place for it.
// The same symbol's draft already in progress is continued, not replaced.
function startBuyFromHandoff(doc, root) {
  const context = consumeResearchHandoff({ root, routeId: 'portfolio' })?.context;
  if (!context?.memoTemplate) return;
  const current = formDraft(doc);
  if (!(current?.note && current.symbol === (context.symbol || ''))) {
    fillForm(doc, { side: 'buy', symbol: context.symbol || '', note: String(context.memoTemplate).slice(0, TRADE_NOTE_MAX) });
    writeDraft(root, formDraft(doc));
  }
  openForm(doc);
  formControl(doc, 'qty')?.focus?.();
  announce(`${context.symbol ? `${context.symbol} ` : ''}매수 기록 초안을 열었습니다. 수량과 가격을 적으면 기록할 수 있습니다.`, { documentRef: doc });
}

/** One delegated click handler per mount; returns its disposer. */
export function installTradeJournal({ documentRef: doc, root, getSurface = () => null }) {
  const host = doc?.getElementById('pf-trades');
  if (!host) return () => {};
  const rerender = () => renderDynamic(doc, root, host, getSurface());
  const onClick = async (event) => {
    const button = event.target?.closest?.('[data-trade-action]');
    if (!button || !host.contains(button)) return;
    const action = button.dataset.tradeAction;
    if (action === 'more') {
      host.dataset.tradeShown = String((Math.max(LIST_STEP, Number(host.dataset.tradeShown) || LIST_STEP)) + LIST_STEP);
      rerender();
      return;
    }
    const journal = readJournal(root);
    if (action === 'add') {
      const trade = normalizeTrade({ ...readForm(doc), seq: nextTradeSeq(journal.trades) }, { entry: true });
      if (trade.error) { setStatus(doc, FIELD_ERRORS[trade.error] || '입력을 확인하세요'); doc.getElementById(`pf-trade-${ERROR_FIELD[trade.error] || trade.error}`)?.focus?.(); return; }
      if (journal.trades.some((row) => row.id === trade.id)) trade.id = `${trade.id}-${trade.seq}`;
      journal.trades.push(trade);
      const ok = await persist(doc, root, normalizeJournal(journal), `${trade.date} ${trade.side === 'buy' ? '매수' : '매도'} ${trade.symbol} 기록을 저장했습니다.`, rerender);
      if (ok) {
        for (const field of ['symbol', 'time', 'currency', 'qty', 'price', 'fee', 'stop', 'target', 'note', 'mood', 'reason']) {
          const control = doc.getElementById(`pf-trade-${field}`);
          if (control) control.value = field === 'reason' ? 'other' : '';
        }
        writeDraft(root, null); // the saved record ends its draft
        if (doc.getElementById('pf-trade-discard')) doc.getElementById('pf-trade-discard').hidden = true;
      }
    } else if (action === 'remove') {
      // Position and id together: one button removes one record even when an imported file repeated an id.
      const id = button.dataset.tradeId;
      const index = Number(button.dataset.tradeIndex);
      if (!Number.isInteger(index) || journal.trades[index]?.id !== id) { setStatus(doc, '기록 목록이 바뀌었습니다. 다시 확인한 뒤 삭제하세요.'); rerender(); return; }
      if (typeof root?.confirm === 'function' && !root.confirm('이 거래 기록을 삭제할까요?')) return;
      journal.trades.splice(index, 1);
      await persist(doc, root, journal, '기록을 삭제했습니다.', rerender);
    } else if (action === 'rules') {
      const value = (id) => doc.getElementById(id)?.value ?? '';
      journal.rules = normalizeRules({ maxPositionPct: value('pf-rule-max-position'), minCashPct: value('pf-rule-min-cash'), stopLossPct: value('pf-rule-stop'), maxPositions: value('pf-rule-max-positions') });
      await persist(doc, root, journal, '내 원칙을 저장했습니다.', rerender);
    }
  };
  const onToggle = (event) => { if (event.target?.id === 'pf-trade-form') event.target.dataset.touched = '1'; };
  host.addEventListener('click', onClick);
  host.addEventListener('toggle', onToggle, true);
  return () => { host.removeEventListener('click', onClick); host.removeEventListener('toggle', onToggle, true); delete host.dataset.aioTradeJournal; };
}
