// v58.75 (persona review, teach-and-check spec F4·F5): two checks of the reader's own book, facts only.
// F4 '포트폴리오 점검 기준' — five criteria an allocator checks, each with its one-line principle, the reader's current value
// and whether it is met (against the reader's own rule where one is written, else the app's published internal band). The
// header counts how many are met: a count, not a score or a grade.
// F5 '보유 종목 상태' — per holding: trend, thesis on estimates and the buy plan (holding-state.js, one definition each),
// the condition written at the buy, and the other signals on now (theme stage weak, earnings within two weeks). No instruction.
import { el } from './dom.js';
import { coalescedRepaint } from '../behaviors/coalesced-repaint.js';
import { holdingTrendState, TREND_LABEL, TREND_BREAK_STATES, holdingThesis, THESIS_BASIS, holdingPlan, PLAN_STATES, PLAN_GAP_NOTE } from '../../domain/portfolio/holding-state.js';
import { signedBar, signedScale } from './signed-bar.js';
import { signedText, thresholdText } from '../../domain/shared/number.js';
import { portfolioLens, leadScenarioExposures, loadedSp500Weights } from './portfolio-read.js';
import { readJournal } from '../panels/portfolio-trade-journal.js';
import { normalizeRules } from '../../domain/portfolio/trade-journal.js';
import { consensusRowFor, requestConsensusEstimates } from '../../data/consensus-estimates.js';
import { refreshSharedArtifact } from '../../data/shared-artifacts.js';
import { shortDate } from '../../domain/content/date-labels.js';
import { themeStagesFor } from '../../domain/scenarios/theme-stage.js';
import { themeCatalogFor, stockThemes } from '../../domain/entity/primary-theme.js';
import { EARNINGS_CALENDAR, EVENT_BRIEFS, SCENARIO_STATE } from '../../data/artifact-registry.js';
import { awaitingText, reportDueFor, whenText } from '../../domain/fundamental/earnings-schedule.js';
import { latestReportDay } from '../../domain/entity/stock-report-tie.js';
import { dateInTimezone } from '../../domain/market/session/market-calendar.js';
import { holdingListingKey } from '../../domain/portfolio/fx.js';
import { portfolioSpread, criterionStateWord } from '../../domain/portfolio/spread.js';
import { holdingBand, sectorBand, HOLDING_LINE_PCT, SECTOR_LINE_PCT } from '../../domain/portfolio/concentration-bands.js';

const EARNINGS_SOON_DAYS = 14;
const THESIS_CHECKS = 4; // 추세 · 테마 단계 · 이익 전망 · 실적일

function hostAfter(doc, id, anchorId, label) {
  let host = doc.getElementById(id);
  if (!host) {
    const anchor = doc.getElementById(anchorId);
    if (!anchor) return null;
    host = el(doc, 'section', null, 'aio-section pf-checklist');
    host.id = id;
    host.setAttribute('aria-label', label);
    anchor.after(host);
  }
  return host;
}

export function portfolioCriteria({ surface, root, checks = null, rules = {}, sectorLabel = (name) => name }) {
  const lens = portfolioLens({ surface, stressInput: root?._aioPortfolioStressInput || null, history: root?._aioHistory || [], sp500: loadedSp500Weights(), sectorLabel });
  if (!lens.available) return { available: false };
  const r = normalizeRules(rules);
  const rows = (surface.rows || []).filter((row) => Number(row?.value) > 0);
  const total = rows.reduce((sum, row) => sum + Number(row.value), 0);
  const top = rows.reduce((best, row) => (!best || row.value > best.value ? row : best), null);
  const topPct = top && total > 0 ? top.value / total * 100 : null;
  const single = checks?.checks?.find?.((check) => check.id === 'single-holding');
  const exposure = leadScenarioExposures(root, surface); // A tie carries one exposure per tied branch
  const corr = lens.bonds?.correlation;
  // 실질 분산 is read on the book's own concentration: the effective number of holdings after S&P 500 trackers are
  // expanded into their members. An ETF that is not expanded still counts as one line, so a book that falls short only
  // with such a fund in it is left unjudged instead of failed.
  const spread = portfolioSpread({ surface, sp500: loadedSp500Weights(), checks });
  const bondPct = lens.bonds?.available ? lens.bonds.bondPct : null;
  const cashPct = Number.isFinite(Number(surface?.cashPct)) && surface?.cashPct != null ? Number(surface.cashPct) : null;
  const items = [
    { id: 'single', label: '한 종목 쏠림', principle: '한 종목이 크면 그 종목 하나의 일이 계좌 전체의 일이 됩니다.',
      value: topPct == null ? '미확인' : `가장 큰 ${top.symbol} ${topPct.toFixed(1)}%(보유 종목 중)`,
      basis: r.maxPositionPct != null ? `내 원칙 ${r.maxPositionPct}% 이하` : `앱 점검선 ${HOLDING_LINE_PCT}% 이하`,
      ok: topPct == null ? null : r.maxPositionPct != null ? topPct <= r.maxPositionPct : single ? single.status !== 'attention' : holdingBand(topPct) !== 'attention' },
    { id: 'sector', label: '업종 쏠림', principle: '같은 업종은 같은 뉴스에 함께 움직여, 종목 수가 많아도 한 번에 흔들립니다.',
      value: lens.topSector ? `가장 큰 ${lens.topSector.name} ${thresholdText(lens.topSector.pct, [SECTOR_LINE_PCT], { digits: 0, unit: '%' })}(주식 부분 중)` : '미확인',
      basis: `앱 점검선 ${SECTOR_LINE_PCT}% 이하`, ok: lens.topSector ? sectorBand(lens.topSector.pct) !== 'over' : null },
    { id: 'spread', label: '실질 분산', principle: '종목 수가 많아도 비중이 몇 종목에 몰리면 그 몇 종목이 계좌를 움직입니다.',
      value: spread.value, basis: spread.basis, ok: spread.ok, held: spread.held },
    { id: 'cushion', label: '채권 완충', principle: '주식이 내리는 주에 함께 내리지 않는 부분이 있으면 낙폭이 줄어듭니다.',
      value: bondPct == null ? '미확인' : !(bondPct > 0) ? '채권 ETF 없음' : `채권 ETF ${bondPct.toFixed(0)}%${corr?.available ? `, 주식 부분과의 주간 상관 ${corr.r.toFixed(2)}` : ', 상관은 가격 기록이 쌓이면 계산'}`,
      basis: '채권 부분과 주식 부분의 주간 상관이 0보다 작음', ok: corr?.available ? corr.r < 0 : null, held: bondPct != null && !(bondPct > 0) ? '채권 없음' : null },
    { id: 'scenario', label: '시나리오 노출', principle: '한 시나리오가 틀어졌을 때 계좌의 절반 이상이 같은 쪽으로 맞지 않게 둡니다.',
      value: exposure ? `${exposure.items.map((item) => `'${item.name}'에서 부담 쪽 ${item.share.head.toFixed(0)}%`).join(', ')}${exposure.state === 'tie' ? '(시나리오 동률)' : ''}` : '미확인',
      basis: `부담 쪽 영역이 평가액의 절반 미만${exposure?.state === 'tie' ? ', 동률인 시나리오 모두' : ''}`, ok: exposure ? exposure.items.every((item) => item.share.head < 50) : null },
    { id: 'cash', label: '현금 비중', principle: '현금은 수익 0이 아니라 다음 기회를 고를 수 있는 선택권입니다.',
      value: cashPct == null ? '현금 미입력' : `현금 ${cashPct.toFixed(1)}%`,
      basis: r.minCashPct != null ? `내 원칙 ${r.minCashPct}% 이상` : '내 원칙 미설정',
      ok: cashPct == null || r.minCashPct == null ? null : cashPct >= r.minCashPct, held: cashPct != null && r.minCashPct == null ? '원칙 미설정' : null }
  ];
  return { available: true, items, met: items.filter((item) => item.ok === true).length, unknown: items.filter((item) => item.ok == null).length, beta: lens.beta, betaNote: lens.betaNote };
}

// Rendered inside the existing 포트폴리오 점검 section (#pf-checks), right under its heading; the share cards below it fold.
export function renderPortfolioCriteria({ documentRef: doc, root, surface, checks = null, sectorLabel }) {
  const section = doc?.getElementById('pf-checks');
  doc?.getElementById('pf-criteria')?.remove();
  if (!section || section.hidden || checks?.status !== 'current') return null;
  const model = portfolioCriteria({ surface, root, checks, rules: readJournal(root).rules, sectorLabel });
  if (!model.available) return model;
  const host = el(doc, 'div', null, 'pf-criteria');
  host.id = 'pf-criteria';
  const lead = el(doc, 'p', null, 'pf-criteria-lead');
  // '충족' next to '한 종목 쏠림' read as 'the risk is met'; the state says whether the value is inside the line.
  lead.append(el(doc, 'strong', `점검 기준 ${model.items.length}개 중 ${model.met}개 기준 이내`), doc.createTextNode(`${model.unknown ? `, ${model.unknown}개 판정 보류` : ''} — 기준 안에 든 개수이며 점수가 아닙니다.`));
  const list = el(doc, 'ul', null, 'pf-trade-mirror');
  const reasons = el(doc, 'div', null, 'pf-criteria-reasons');
  reasons.id = 'pf-criteria-reasons';
  const reasonList = el(doc, 'ul', null, 'stock-read-points');
  for (const item of model.items) {
    const li = el(doc, 'li', null, `pf-trade-mirror-row is-${item.ok == null ? 'unknown' : item.ok ? 'favorable' : 'burden'}`);
    li.append(el(doc, 'span', criterionStateWord(item.ok, item.held), 'pf-trade-mirror-state'), el(doc, 'strong', item.label),
      el(doc, 'span', ` — ${item.value}`));
    list.append(li);
    const reason = el(doc, 'li', null, 'stock-read-point is-neutral');
    reason.append(el(doc, 'span', item.label, 'stock-read-point-title'), el(doc, 'span', `기준: ${item.basis}. ${item.principle}`, 'stock-read-point-text'));
    reasonList.append(reason);
  }
  const drawdown = el(doc, 'p', model.beta == null ? `낙폭 감내(참고): 시장 민감도는 아직 계산되지 않았습니다 — ${model.betaNote || '주간 가격 기록이 더 필요합니다'}.` : `낙폭 감내(참고, 판정 없음): 과거 주간 기준으로 시장 지수가 10% 내릴 때 보유 종목 부분은 평균 약 ${(model.beta * 10).toFixed(1)}% 움직였습니다. 내가 견딜 수 있는 낙폭과 비교해 보는 값이며 앞으로의 낙폭을 뜻하지 않습니다.`, 'theme-strength-basis');
  reasons.title = '앱 점검선은 쏠림을 세는 선이며 권장 비중이 아닙니다. 한 종목 최대 비중과 현금 최소 비중을 매매일지의 ‘내 원칙’에 적으면 기준이 그 값으로 바뀝니다.';
  reasons.append(reasonList, drawdown);
  host.append(lead, list);
  section.querySelector(':scope > h2')?.after(host);
  doc.getElementById('pf-criteria-reasons')?.remove();
  const fold = section.querySelector(':scope > .pf-checks-fold');
  if (fold) fold.querySelector(':scope > summary')?.after(reasons); else host.append(reasons);
  return model;
}

// One row per holding: its trend, thesis and plan states (holding-state.js) and the condition the reader wrote at the buy
// (the newest open buy lot's note in the trade journal; the holding's own memo stands in only when no lot note exists).
// `openLots` are the journal's open buy lots (realizeTrades().open); the sample preview passes none.
export function thesisRows({ surface, root, holdings = [], bySymbol = new Map(), closeOf = () => null, openLots = [], nowMs = Date.now() }) {
  const memoOf = new Map((holdings || []).map((holding) => [String(holding?.symbol || holding?.ticker || '').toUpperCase(), String(holding?.memo || '').trim()]));
  // A holding is read against its own market's themes (primary-theme.js): a KRX listing against the Korean groups, as its
  // 종목 page lists them; the US THEME_MAP never names one, which read as "no theme" and counted the check as done.
  let screenRows = []; try { screenRows = root?._aioGetCanonicalScreenerRows?.() || []; } catch (_) { screenRows = []; }
  const maps = { themeMap: root?.THEME_MAP, krThemeMap: root?.KR_THEME_MAP, rows: screenRows };
  // The report window counts New York calendar days, the calendar's own dates.
  const todayNy = dateInTimezone(nowMs, 'America/New_York');
  const soonIso = todayNy ? new Date(Date.parse(`${todayNy}T00:00:00Z`) + EARNINGS_SOON_DAYS * 86400000).toISOString().slice(0, 10) : '';
  // Each of the four checks is either looked at or unknown: `checked` counts the checks that had data and `unknown` names
  // the rest, so a row with no data never reads like four clean checks.
  const calendarKnown = !!root?.[EARNINGS_CALENDAR.key];
  // The theme stage comes from the shared reader (theme-stage.js themeStagesFor), which refuses a pending or out-of-date
  // scenario state; reading the raw rows kept a stale 'weak' stage on as a live signal.
  return (surface?.rows || []).filter((row) => Number(row?.value) > 0).slice(0, 15).map((row) => {
    const symbol = String(row.symbol || '').toUpperCase();
    // Every data lookup uses the listing the reader resolved (005930 -> 005930.KS); the stored code is the label.
    const key = holdingListingKey(row);
    const signals = [];
    const unknown = [];
    const data = bySymbol.get(key) || null;
    const trendState = data ? holdingTrendState(data) : null;
    const trend = trendState ? { state: trendState, label: TREND_LABEL[trendState] } : null;
    if (!trend) unknown.push('추세');
    else if (TREND_BREAK_STATES.includes(trendState)) signals.push(trend.label);
    const catalog = themeCatalogFor(key, maps);
    const themes = stockThemes(catalog, key);
    // Not in any theme is a checked fact (no theme signal can apply); a theme without a published stage is unknown.
    const stages = themes.length ? themeStagesFor(root, { symbol: key, themeIds: themes.map((theme) => theme.id), nowMs }) : [];
    if (!catalog.length || (themes.length && !stages.length)) unknown.push('테마 단계');
    const weak = stages.filter((state) => ['weak', 'fading'].includes(state.state));
    if (weak.length) signals.push(`테마 단계 약함(${weak.map((state) => state.label).join(', ')})`);
    const estimate = consensusRowFor(root, key);
    const thesis = data && estimate ? holdingThesis({ ...data, sym: key }, { ...estimate, sym: key }, { now: nowMs }) : null;
    if (!thesis) unknown.push('이익 전망');
    else if (thesis.state === 'damaged') signals.push(`${thesis.label}(${THESIS_BASIS})`);
    if (!calendarKnown) unknown.push('실적일');
    // The briefs are read when another screen loaded them; the report clock alone already drops a passed report.
    // A report whose time passed with no result yet is still the holding's signal (the finder alone drops it that evening).
    const earnings = reportDueFor(root?.[EARNINGS_CALENDAR.key] || null, key, { nowMs, reportDay: latestReportDay(root?.[EVENT_BRIEFS.key] || null, key, { nowMs }) });
    if (earnings?.kind === 'awaiting') signals.push(`실적 ${awaitingText(earnings)}`);
    else if (earnings && earnings.date <= soonIso) signals.push(`실적 발표 ${whenText(earnings)}`);
    const close = closeOf(key);
    const plan = holdingPlan(openLots.filter((lot) => lot.symbol === key || lot.symbol === symbol),
      close ? { ...close, currency: row.currency || row.listingCurrency || null } : null);
    if (plan?.state === 'void') signals.push(PLAN_STATES.void);
    const memo = memoOf.get(symbol) || '';
    const condition = plan?.condition || (memo ? { text: memo, date: null } : null);
    return { symbol, memo, condition, trend, thesis, plan, signals, checked: THESIS_CHECKS - unknown.length, unknown };
  });
}

const planCell = (doc, plan) => {
  const cell = el(doc, 'td');
  if (!plan) { cell.textContent = '매수 기록 없음'; return cell; }
  for (const lot of plan.lots) {
    const line = el(doc, 'div');
    const head = el(doc, 'span', PLAN_STATES[lot.state], 'pf-trade-mirror-state');
    line.append(head);
    if (lot.r != null) line.append(signedBar(doc, lot.r, signedScale([lot.r], 1), { tone: 'verdict' }), doc.createTextNode(` ${signedText(lot.r, 1, 'R')}`));
    const price = (value) => value.toLocaleString('en-US', { maximumFractionDigits: 2 });
    const facts = [`${shortDate(lot.date)} 진입 ${price(lot.entry)}`, lot.stop != null ? `손절 ${price(lot.stop)}` : null, lot.close != null ? `${lot.closeDate ? `${shortDate(lot.closeDate)} ` : ''}종가 ${price(lot.close)}` : null].filter(Boolean);
    line.append(el(doc, 'span', ` ${facts.join(', ')}`, 'sh-muted-note'));
    cell.append(line);
  }
  return cell;
};

export function renderThesisCheck({ documentRef: doc, root, surface, holdings = [], bySymbol = new Map(), closeOf = () => null, openLots = [], rerender = null }) {
  const host = hostAfter(doc, 'pf-thesis', 'pf-checks', '보유 종목 상태');
  if (!host) return null;
  if (rerender && !root.__aioThesisRequested) {
    root.__aioThesisRequested = true;
    // Three artifacts can land in one tick: one page repaint for them.
    const again = coalescedRepaint(root, 'portfolio-thesis', () => rerender());
    requestConsensusEstimates(root, again);
    refreshSharedArtifact(root, SCENARIO_STATE).then(({ changed }) => { if (changed) again(); }).catch(() => {});
    refreshSharedArtifact(root, EARNINGS_CALENDAR).then(({ changed }) => { if (changed) again(); }).catch(() => {});
  }
  const rows = thesisRows({ surface, root, holdings, bySymbol, closeOf, openLots });
  if (!rows.length) { host.hidden = true; host.replaceChildren(); return rows; }
  host.hidden = false;
  const noCondition = rows.filter((row) => !row.condition).length;
  const head = el(doc, 'h2', '보유 종목 상태', 'briefing-h2');
  head.append(el(doc, 'span', `${rows.length}종목, 조건 미기록 ${noCondition}, 신호가 켜진 종목 ${rows.filter((row) => row.signals.length).length}`, 'briefing-h2-note'));
  const table = el(doc, 'table', null, 'aio-table');
  const headRow = el(doc, 'tr');
  for (const label of ['종목', '추세', `논지(${THESIS_BASIS})`, '계획(적어 둔 손절 가격 대비 종가)', '근거와 깨지는 조건']) headRow.append(el(doc, 'th', label));
  const thead = el(doc, 'thead');
  thead.append(headRow);
  const tbody = el(doc, 'tbody');
  for (const row of rows) {
    const tr = el(doc, 'tr', null, `is-${row.signals.length ? 'burden' : 'unknown'}`);
    // 'no signal' only for checks that had data; with none, the row says it could not be checked.
    const state = row.signals.length ? `신호 ${row.signals.length}` : row.checked === 0 ? '확인 불가' : row.unknown?.length ? `신호 없음(${row.checked}/${THESIS_CHECKS} 확인)` : '신호 없음';
    const name = el(doc, 'td');
    name.append(el(doc, 'strong', row.symbol), el(doc, 'div', state, 'pf-trade-mirror-state'));
    const other = row.signals.filter((signal) => signal.startsWith('테마') || signal.startsWith('실적'));
    if (other.length || row.unknown?.length) name.append(el(doc, 'div', [other.join(', '), row.unknown?.length ? `자료 없음: ${row.unknown.join(', ')}` : ''].filter(Boolean).join('. '), 'sh-muted-note'));
    const thesis = !row.thesis ? '자료 없음' : row.thesis.label || '해당 없음';
    const condition = row.condition ? `${row.condition.text.length > 80 ? `${row.condition.text.slice(0, 80)}…` : row.condition.text}${row.condition.date ? ` (${shortDate(row.condition.date)} 매수 기록)` : ' (보유 메모)'}` : '조건 미기록';
    tr.append(name, el(doc, 'td', row.trend?.label || '자료 없음'), el(doc, 'td', thesis), planCell(doc, row.plan), el(doc, 'td', condition));
    tbody.append(tr);
  }
  table.append(thead, tbody);
  const scroll = el(doc, 'div', null, 'aio-table-scroll');
  scroll.append(table);
  // What the signals are is the table's hover, not a paragraph under it.
  table.title = '신호: 50일선 아래 하락 추세나 추세 속 조정, 추정치 하향이 따르는 하락, 손절 가격 아래 종가, 속한 테마의 단계 약함, 2주 안의 실적 발표';
  const parts = [head, scroll];
  if (rows.some((row) => row.plan?.lots.some((lot) => lot.r != null))) parts.push(el(doc, 'p', PLAN_GAP_NOTE, 'theme-strength-basis'));
  host.replaceChildren(...parts);
  return rows;
}
