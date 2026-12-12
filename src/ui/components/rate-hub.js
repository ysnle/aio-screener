// 금리와 환율 › 금리: the one driver the macro scenarios share (rateHub of the shared crossroads model), after the curve
// card. (owner 2026-11-20, face never folded) the conditions for lower rates are the reading — one compact list on the face
// (label, state, next release); how rates reach stocks, the proxy caveat and whether lower rates are always good are the
// method fold; the auction rows are the raw-table fold. The scenarios themselves are 시장 상태 › 시나리오와 전망's.
import { foldSummary, kindFold, markFold } from './indicator-face.js';
import { coalescedRepaint } from '../behaviors/coalesced-repaint.js';
import { refreshSharedArtifact } from '../../data/shared-artifacts.js';
import { marketInterpretation } from '../../data/selectors/interpretation.js';
import { auctionLine, latestByTenor, AUCTION_METHOD } from '../../domain/macro/treasury-auctions.js';
import { TREASURY_AUCTIONS } from '../../data/artifact-registry.js';
import { buildMacroChain } from '../../domain/macro/macro-chain.js';
import { leadReleaseReading, releaseInputsOf, RATE_DAY_MOVE_BP } from '../../domain/macro/release-reading.js';
import { policyLean, policyPricing } from '../../domain/macro/macro-read.js';
import { signedText } from '../../domain/shared/number.js';
import { el } from './dom.js';
import { CROSSROAD_NAME } from '../../domain/content/display-names.js';

// What each condition's state means, one clause with no figure (macro-crossroads.js rateHub ids; oil is the chain's).
const PATH_PLAIN = Object.freeze({
  disinflation: { true: '근원 물가의 최근 속도가 내려오는 중입니다', false: '근원 물가의 최근 속도가 아직 내려오지 않았습니다' },
  cooling: { true: '고용·경기가 식는 쪽이라 금리 인하 근거가 쌓입니다', false: '고용이 버텨 금리 인하를 서두를 이유가 적습니다' }
});

// The result that would start a condition that is not moving yet, one clause with no figure.
const PATH_TURN = Object.freeze({
  disinflation: '물가 상승 속도가 내려오면 이 조건이 움직이기 시작합니다',
  cooling: '고용이 식으면 이 조건이 움직이기 시작합니다'
});

// Who is buying the new supply. The latest note and bond auction of each tenor
// against its own previous six, one line on the face and the per-tenor rows one fold down; a reference, never a condition.
// The hub's raw table: the policy path, the levels and the tension lines, then the latest auction summary and per tenor.
const AUCTIONS_MAX_AGE_MS = 21 * 86400000;
function auctionBlock(doc, root, open, lines = []) {
  const payload = root?.[TREASURY_AUCTIONS.key];
  const age = Date.now() - Date.parse(payload?.latestAuction || '');
  const fresh = payload?.summary && age >= 0 && age <= AUCTIONS_MAX_AGE_MS;
  const body = lines.filter(Boolean).map((text) => el(doc, 'p', text, 'xr-hub-now'));
  if (fresh) {
    const list = el(doc, 'ul', null, 'xr-evidence');
    for (const row of latestByTenor(payload.rows || [])) list.append(el(doc, 'li', auctionLine(row)));
    body.push(el(doc, 'p', `국채 입찰: ${payload.summary}`, 'xr-hub-now'), list, el(doc, 'p', AUCTION_METHOD, 'xr-path-evidence'));
  }
  if (!body.length) return null;
  const fold = markFold(el(doc, 'details', null, 'ind-fold xr-auctions-fold'), 'raw-table');
  fold.open = open;
  fold.append(foldSummary(doc, 'raw-table', fresh ? '정책 경로·금리 수준과 최근 국채 입찰' : '정책 경로와 금리 수준'), ...body);
  return fold;
}

// What the 2-year's gap to the policy midpoint says about the short end (macro-read.js policyLean, the policy axis's line).
const SHORT_END_SAID = Object.freeze({
  hike: (gap) => `2년 금리가 기준금리 중간값보다 ${signedText(gap, 2, '%p')} 높아, 추가 인상 기대가 단기 금리를 받치고 있습니다.`,
  cut: (gap) => `2년 금리가 기준금리 중간값보다 ${signedText(Math.abs(gap), 2, '%p', { plus: false })} 낮아, 인하 기대가 단기 금리를 누르고 있습니다.`,
  hold: () => '2년 금리는 기준금리 중간값 부근이라, 단기 금리는 동결 쪽을 가리킵니다.'
});
/**
 * 금리 view's release line (its own angle; 브리핑 quotes the release's rateLine): what the 10-year did on a release of the
 * last few days, then what the 2-year's gap to the policy midpoint holds up — "12/10 소비자물가(CPI) 뒤에도 10년 금리는 거의
 * 움직이지 않았습니다. 2년 금리가 기준금리 중간값보다 +0.91%p 높아, …". Two figures at most per sentence. '' without a release.
 */
export function ratesReleaseLine(recent, pricing = null) {
  const reaction = recent?.reaction;
  if (!reaction || !recent.date) return '';
  const md = `${Number(recent.date.slice(5, 7))}/${Number(recent.date.slice(8, 10))}`;
  const ten = Math.abs(reaction.tnxBp) >= RATE_DAY_MOVE_BP
    ? `${md} ${recent.name} 뒤 10년 금리는 하루 ${signedText(reaction.tnxBp / 100, 2, '%p')} 움직였습니다.`
    : `${md} ${recent.name} 뒤에도 10년 금리는 거의 움직이지 않았습니다.`;
  const lean = policyLean(pricing);
  return [ten, lean === 'unknown' ? '' : SHORT_END_SAID[lean](pricing)].filter(Boolean).join(' ');
}

/**
 * "다음 갈림길: 12/4(금) 22:30 KST 고용보고서 — 고용이 식으면 …": the earliest first release among the conditions for lower
 * rates that are not moving yet, with what result would start it — this view's crossroads (display-names.js
 * CROSSROAD_NAME), not the day's one 다음 확인. None pending → ''.
 */
export function ratesWatchLine(paths = []) {
  const md = (text) => { const m = String(text).match(/(\d{1,2})\/(\d{1,2})/); return m ? Number(m[1]) * 100 + Number(m[2]) : Infinity; };
  const rows = paths.filter((path) => path.ok === false && path.next).map((path) => ({ path, first: String(path.next).split(/,\s*/)[0] }))
    .filter((row) => md(row.first) !== Infinity).sort((a, b) => md(a.first) - md(b.first));
  const top = rows[0];
  if (!top) return '';
  const turn = PATH_TURN[top.path.id];
  return `${CROSSROAD_NAME}: ${top.first}${turn ? ` — ${turn.replace('이 조건이', '금리가 내려갈 조건이')}` : ''}`;
}

export function renderRateHub({ documentRef: doc, root }) {
  const curve = doc?.querySelector?.('#page-fxbond .mk-curve-card');
  if (!curve) return null;
  // index.html holds the host under the curve card (its height reserved while empty, v2-market.css), so the block does not
  // push the painted page down when it mounts; a page without it gets one made here.
  let hub = doc.getElementById('rates-hub');
  if (!hub) {
    hub = el(doc, 'section', null, 'briefing-block rates-block rates-hub');
    hub.id = 'rates-hub';
    hub.setAttribute('aria-labelledby', 'rates-hub-title');
    curve.insertAdjacentElement('afterend', hub);
  }
  if (!hub.__aioHubWired) {
    hub.__aioHubWired = true;
    const again = coalescedRepaint(hub, 'rates-hub', () => renderRateHub({ documentRef: doc, root })); // asked once per hub; kept on the shared primitive
    refreshSharedArtifact(root, TREASURY_AUCTIONS).then(({ changed }) => { if (changed) again(); }).catch(() => {});
  }
  const interpretation = marketInterpretation(root);
  const model = interpretation?.crossroads;
  const rate = model?.rateHub;
  hub.hidden = !model?.available || !rate;
  if (hub.hidden) { hub.replaceChildren(); doc.getElementById('rates-next-watch')?.remove(); return null; }
  // A repaint (an artifact arriving) keeps a reader's open folds.
  const auctionsOpen = !!hub.querySelector('.xr-auctions-fold')?.open;
  const methodOpen = !!hub.querySelector(':scope > .ind-fold--method')?.open;
  // 2026-12-02 (DESIGN §1.2): the block is the conditions for lower rates — its count in the title, one row per condition.
  // The policy-path, level and tension sentences (the curve card and 매크로 carry the same values) are its raw table.
  // The oil condition says what the transmission chain says about oil (macro-chain.js owns the word on every screen).
  const chain = root.__aioMacroChain || buildMacroChain({ macro: root._aioServerMacro || null, macroHistory: interpretation.inputs?.macroHistory || null, regime: interpretation.regime?.available ? interpretation.regime : null, history: interpretation.inputs?.history || [] });
  const oil = chain?.nodes?.find((node) => node.id === 'oil' && node.plain);
  const pathsDown = rate.pathsDown.map((path) => (path.id === 'oil' && oil ? { ...path, ok: oil.state === 'favorable', stateText: oil.state === 'neutral' || oil.held ? oil.word || null : null, plain: oil.plain } : path));
  const moving = pathsDown.filter((path) => path.ok === true).length;
  const title = el(doc, 'h2', `금리가 내려가려면 — ${moving ? `조건 ${pathsDown.length}가지 중 ${moving}가지 진행 중` : `조건 ${pathsDown.length}가지, 아직 진행 중인 것 없음`}`, 'briefing-h2');
  title.id = 'rates-hub-title';
  const parts = [title];
  const paths = el(doc, 'ul', null, 'xr-paths');
  for (const path of pathsDown) {
    const row = el(doc, 'li', null, `xr-path is-${path.stateText ? 'mixed' : path.ok == null ? 'unknown' : path.ok ? 'met' : 'unmet'}`);
    // State + one clause; the figures behind it are the row's hover (three rows of figures put 13 numbers on the first screen).
    const plain = path.plain || PATH_PLAIN[path.id]?.[String(path.ok)] || path.evidence;
    if (plain !== path.evidence) row.title = path.evidence;
    row.append(el(doc, 'b', path.label, 'xr-path-label'), el(doc, 'span', ` ${path.stateText || (path.ok == null ? '확인 불가' : path.ok ? '진행 중' : '아직 아님')}`, 'xr-path-state'),
      el(doc, 'p', plain, 'xr-path-evidence'));
    // The release that checks it and which result moves the condition (direction only: consensus is not collected).
    const turn = path.ok === false ? PATH_TURN[path.id] : '';
    if (path.next) row.append(el(doc, 'p', `확인: ${path.next}${turn ? ` — ${turn}` : ''}`, 'xr-path-evidence xr-path-next'));
    paths.append(row);
  }
  parts.push(paths);
  // The view's next check, under its head: the earliest release among the conditions not yet moving (the rows' own 확인).
  let watch = doc.getElementById('rates-next-watch');
  if (!watch) {
    watch = el(doc, 'p', null, 'rates-fx-watch');
    watch.id = 'rates-next-watch';
    // Inside the curve card (the 금리 view's own block), under its title, so the other views never show it.
    // (after the curve title: the view's head line is painted into the same card ahead of it)
    const anchor = curve.querySelector('#rates-treasury-title');
    if (anchor) anchor.insertAdjacentElement('afterend', watch); else curve.append(watch);
  }
  // A release of the last few days leads the line with what the 10-year did that day (release-reading.js) and what the
  // 2-year's gap to the policy midpoint holds up (ratesReleaseLine), before the next check.
  const recent = leadReleaseReading(releaseInputsOf(root));
  const pricing = root?._aioServerMacro ? policyPricing(root._aioServerMacro).pricing : null;
  watch.textContent = [ratesReleaseLine(recent, pricing), ratesWatchLine(pathsDown)].filter(Boolean).join(' ');
  watch.hidden = !watch.textContent;
  // How rates moved against the other assets is the one cross-asset block of 자산군 (macro-board.js relationsBlock).
  const link = el(doc, 'button', '자산 간 관계 — 자산군에서 보기 →', 'flow-next-link');
  link.type = 'button';
  Object.assign(link.dataset, { action: 'showPage', arg: 'fxbond', view: 'assets' });
  parts.push(link);
  const auctions = auctionBlock(doc, root, auctionsOpen, [rate.policy, rate.now, rate.tension]);
  if (auctions) parts.push(auctions);
  const method = [rate.whyHigherHurts, rate.pricingNote, rate.caveat].filter(Boolean);
  if (method.length) {
    const fold = kindFold(doc, 'method', '금리가 주가에 닿는 경로와 이 수치의 한계', method.map((text) => el(doc, 'p', text, 'xr-path-evidence')));
    fold.open = methodOpen;
    parts.push(fold);
  }
  hub.replaceChildren(...parts);
  hub.dataset.aioRateHub = 'native';
  return rate;
}
