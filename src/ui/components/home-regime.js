// The 오늘 hero: the kicker, the six-axis verdict tag, and the loader of the page's seven blocks (home-face.js). Its own
// module (moved out of market-regime.js) so 오늘 does not download the 시장 상태 board — the axis rows, radar,
// crossroads, guide and deep dives — which loads with the signal route (src/app/bootstrap.js).
import { sessionPointBack } from '../../domain/briefing/market-read.js';
import { coalescedRepaint } from '../behaviors/coalesced-repaint.js';
import { marketInterpretation } from '../../data/selectors/interpretation.js';
import { refreshSharedArtifact, sharedArtifactIsStale } from '../../data/shared-artifacts.js';
import { buildKoreaIndexSeries } from '../../domain/market/regime/regime-scenarios.js';
import { sessionNoticeText, sessionNotices } from '../../domain/market/session/session-notice.js';
import { otherCloseLabel, headCloseLabel } from '../../domain/market/session/page-close.js';
import { signedText } from '../../domain/shared/number.js';
import { historyWaitText } from './data-state.js';
import { MACRO_HISTORY } from '../../data/artifact-registry.js';
import { verdictTallyName } from '../../domain/content/display-names.js';

export function summaryLine(regime) {
  const { favorable, neutral, burden, unknown } = regime.counts;
  return `양호 ${favorable}, 중립 ${neutral}, 부담 ${burden}${unknown ? `, 확인 불가 ${unknown}` : ''}`;
}

// Home reads the same credit axis (20-session HY change from macro-history) as 시장 상태; without it home
// showed '집중 유지 4/4' with credit '양호' while 시장 상태 showed 3/4 with credit '중립'.
export function requestRegimeMacroHistory(root, doc, pageId, rerender) {
  if (!sharedArtifactIsStale(root, MACRO_HISTORY.key, MACRO_HISTORY)) return;
  refreshSharedArtifact(root, MACRO_HISTORY).then(({ changed }) => {
    if (changed && doc.getElementById(pageId)?.classList?.contains('active')) rerender();
  }).catch(() => {});
}

// One line states the latest completed KRX session on its own date, so a large KOSPI day after the US close is not
// left to a small ticker number. Shared by the 오늘 line and the folded 한국 시장 summary on 시장 상태.
export function koreaIndexParts(history) {
  const part = (field, title) => {
    const series = buildKoreaIndexSeries(history, field);
    // One and five KRX sessions back, counted on the calendar (a missing close does not stretch them).
    const last = series.at(-1), prev = sessionPointBack(series, 1, 'KR'), prior5 = sessionPointBack(series, 5, 'KR');
    if (!last) return null;
    const pctOf = (base) => base?.value > 0 ? (last.value / base.value - 1) * 100 : null;
    const signed = (v) => v == null ? null : `${signedText(v, 1)}%`;
    const d1 = signed(pctOf(prev)), d5 = signed(pctOf(prior5));
    return { date: last.date, title, d1, text: `${title} ${last.value.toLocaleString('en-US', { maximumFractionDigits: 2 })}${d1 ? ` (${d1}${d5 ? `, 5거래일 ${d5}` : ''})` : ''}`, d5: pctOf(prior5) };
  };
  return { kospi: part('kospi', '코스피'), kosdaq: part('kosdaq', '코스닥') };
}

let sessionLean = null;
let homeFace = null;

// Home: one line plus the axis states, linking to the full board.
// The market inputs are gathered once per render; the returned regime is handed to renderDailyLoop. The macro-history
// request readMarketRegime made is the same deduplicated request requestRegimeMacroHistory makes below.
export function renderHomeRegime({ documentRef: doc, root, store = null }) {
  const hero = doc?.getElementById('home-score-hero');
  if (!hero) return null;
  const interpretation = marketInterpretation(root, { store });
  const { regime } = interpretation;
  // Each render while the file loads joins it; the arrival repaints once (behaviors/coalesced-repaint.js).
  requestRegimeMacroHistory(root, doc, 'page-home', coalescedRepaint(hero, 'home-regime', () => renderHomeRegime({ documentRef: doc, root, store })));
  const set = (id, text) => { const node = doc.getElementById(id); if (node) node.textContent = text; return node; };
  // The page kicker above the 오늘 title — today's date (KST) · the close the verdict is based on.
  // The static shell may have painted the produced verdict (index.html, today-verdict.json); an unavailable regime
  // (closes still loading) leaves it, and the first real render takes the fields over.
  const heroTotal = doc.getElementById('home-hero-total');
  const held = !regime.available && !!heroTotal?.dataset?.firstPaint;
  if (!held && heroTotal?.dataset) delete heroTotal.dataset.firstPaint;
  const kicker = held ? null : doc.getElementById('home-date-label');
  if (kicker) {
    let today = '';
    try { today = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', month: 'long', day: 'numeric', weekday: 'long' }).format(new Date()); } catch (_) { today = ''; }
    // A closure or short session in the next few days is said here: it is why the basis close stays where it is.
    // The topbar names the close; the kicker repeats it only when the verdict is on another close.
    // While a close is coming in, the head's own (page-close.js headCloseLabel: on the new close once the S&P 500 and the
    // Nasdaq 100 hold it, the columns still out named) over the verdict's.
    const basis = headCloseLabel(root?._aioHistory) || (regime.available && regime.asOf ? otherCloseLabel(regime.asOf, undefined, undefined, root?._aioHistory) : '');
    const text = [today, basis, sessionNoticeText(sessionNotices())].filter(Boolean).join(', ');
    if (text) kicker.textContent = text;
  }
  if (!held) set('home-hero-total', regime.available ? regime.overall : '판정 대기');
  // The close date is in the topbar and the six counts are the axis chips below, so this line speaks only when the
  // verdict is held (why); empty (hidden) otherwise.
  // The "판정은 하루 등락이 아닌 …" horizon sentence is not drawn; the verdict
  // chip's hover says which horizon it reads.
  if (!held) set('home-hero-headline', regime.available ? (regime.holdReason || (regime.overall === '판정 보류' ? `미국 6개 지표 ${summaryLine(regime)}` : '') || '') : historyWaitText(root));
  const verdictNode = held ? null : doc.getElementById('home-hero-total');
  if (verdictNode) verdictNode.title = regime.available && !regime.holdReason && regime.horizonLine ? `${regime.horizonLine.text} ${regime.horizonLine.detail || ''}`.trim() : '';
  // The verdict word is a small tag with its counts in the hero's chip row, the entry to the six indicators.
  // The chip names what it counts with 시장 상태's one name (display-names.js verdictTallyName): "판정 요인 6개 중 부담 2개".
  if (!held) set('home-hero-counts', regime.available ? verdictTallyName(Object.values(regime.counts).reduce((sum, n) => sum + (Number(n) || 0), 0), regime.counts.burden) : '');
  // The seven blocks (home-face.js, a lazy chunk): the session, why, the money, the rebound, 한국장, the schedule, the guide.
  if (!held) (homeFace ||= import('./home-face.js')).then((mod) => mod.renderHomeFace({ documentRef: doc, root, interpretation, regime })).catch(() => { homeFace = null; });
  // The AI context's session-bridge and lean readers (session-lean.js); 오늘 paints neither block.
  root.__aioLoadMarketNowContext = () => (sessionLean ||= import('./session-lean.js')).then((mod) => mod.paintHome(doc, root, store, regime, () => renderHomeRegime({ documentRef: doc, root, store }), () => marketInterpretation(root, { store }).regime)).catch(() => { sessionLean = null; });
  hero.dataset.aioRegimeRenderer = 'native';
  hero.dataset.state = regime.available ? 'regime' : 'pending';
  return regime;
}
