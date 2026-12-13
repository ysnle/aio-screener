import { createResourceBag } from '../../platform/lifecycle.js';
import { organizeGuideChapters } from '../components/guide-chapters.js';
import { RULES } from '../../domain/rules/thresholds.js';
import { BRENT_WTI_SPREAD_HOLD_USD, MACRO_SIGNAL_RULES } from '../../domain/macro/macro-signals.js';
import { AXIS_LABELS } from '../../domain/shared/market-vocabulary.js';
import { CAPABILITY_MANIFEST_VERSION, auditCapabilityClaims } from '../../domain/content/capability-manifest.js';
import { registerActions } from '../actions/registry.js';

function openAncestors(element) {
  let node = element?.parentElement || null;
  while (node) {
    if (node.tagName === 'DETAILS') node.open = true;
    if (node.matches?.('.aio-explain, .explain-section')) node.classList.add('is-open');
    node = node.parentElement;
  }
}

// v59.70 (wave2-f S23): the guide's own search box left for the one command search (src/ui/navigation/command-search.js),
// which lists guide paragraphs as one of its groups. The walk that found them stays here, beside the page it reads.
/** Up to `limit` guide paragraphs containing `keyword`: { id, label, text } (each paragraph gets an id to jump to). */
export function findGuideMatches(documentRef, keyword, limit = 10) {
  const guidePage = documentRef?.getElementById?.('page-guide');
  const normalized = String(keyword || '').trim().toLowerCase();
  if (!guidePage || normalized.length < 2) return [];
  // The rule table is filled from the rule constants, not written in the page; fill it now so a search from another
  // screen ('5일', '45%') reaches its rows before the guide was ever opened.
  renderRulesTable(documentRef);
  const matches = [];
  const seen = new Set();
  const walker = documentRef.createTreeWalker(guidePage, 4);
  let nextId = 0;
  let node;
  while ((node = walker.nextNode())) {
    const text = String(node.nodeValue || '').trim();
    if (text.length <= 2 || !text.toLowerCase().includes(normalized)) continue;
    if (node.parentElement?.closest?.('script, style, template, [hidden], [aria-hidden="true"]')) continue;
    // Match the paragraph rather than jumping to the whole page's nearest id.
    const element = node.parentElement?.closest?.('p, li, td, dd, dt, h2, h3, h4') || node.parentElement;
    if (!element || seen.has(element)) continue;
    if (!element.id) {
      while (documentRef.getElementById(`guide-match-${nextId}`)) nextId++;
      element.id = `guide-match-${nextId++}`;
    }
    seen.add(element);
    const container = element.closest?.('.explain-section, .aio-explain, section, article') || element;
    const labelElement = container.querySelector?.('.explain-label, .aio-explain-trigger-label span:last-child, h2, h3');
    const offset = Math.max(0, text.toLowerCase().indexOf(normalized) - 25);
    matches.push({ id: element.id, label: labelElement?.textContent?.trim()?.slice(0, 60) || '도움말', text: text.slice(offset, offset + 100) });
    if (matches.length >= limit) break;
  }
  return matches;
}

/** Opens the folds around a guide element, scrolls to it and moves focus there. */
export function jumpToGuide(documentRef, targetId) {
  const target = documentRef?.getElementById?.(targetId);
  if (!target) return false;
  openAncestors(target);
  target.classList?.add('is-open');
  target.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
  if (!target.hasAttribute('tabindex')) {
    target.setAttribute('tabindex', '-1');
    target.addEventListener('blur', () => target.removeAttribute('tabindex'), { once: true });
  }
  target.focus?.({ preventScroll: true });
  return true;
}

// P1428 + owner 2026-10-04: the guide's judgement section is the rule table itself, generated from the
// registry every verdict uses — numbers a user can check against the screen, not prose about them.
// Codex review 2026-10-05: every 부담 rule fires on any one condition, so those cells join with 또는;
// a "·" there read as "all of these" (HY 324bp + 5일 +44bp looked like it should not be 부담).
// Owner 2026-10-23: the cells list conditions with commas, so a burden cell turns its top-level commas (not those inside
// parentheses) into 또는.
const anyOf = (text) => { let depth = 0; let out = ''; for (let i = 0; i < text.length; i += 1) { const c = text[i]; depth += c === '(' ? 1 : c === ')' ? -1 : 0; if (!depth && (text.startsWith(', ', i) || text.startsWith(' · ', i))) { out += ' 또는 '; i += text[i] === ',' ? 1 : 2; } else out += c; } return out; };
export function guideRuleRows(R = RULES) {
  return guideRuleRowsRaw(R).map(([area, metric, favorable, burden, basis]) => [area, metric, favorable, burden === '—' ? burden : anyOf(burden), basis]);
}

// Every number below is read from the rule owners' constants (RULES, MACRO_SIGNAL_RULES, BRENT_WTI_SPREAD_HOLD_USD); the
// conditions are the predicates as market-read.js, credit-read.js, macro-read.js, macro-signals.js and
// sentiment/metrics.js write them today. scripts/unit-cases/z8-search-guide-filings.mjs runs those rule functions at the
// boundaries each cell states, so a changed rule fails that test until the cell is changed with it.
// "이상/이하" are inclusive (≤, ≥), "넘게/미만" strict, as in the code. Inside a 부담 cell the top-level commas read 또는.
const signedPct = (value) => `${value < 0 ? '−' : '+'}${Math.abs(value)}%`;
function guideRuleRowsRaw(R, levelBufferPp = MACRO_SIGNAL_RULES.inflationLevelBufferPp) {
  const T = R.trend, L = R.leadership, V = R.volatility, B = R.breadth, K = R.rates, C = R.credit, O = R.oil, D = R.dollar, M = R.commodities, F = R.fx, G = R.growth, I = R.inflation, P = R.policy;
  const leaderBreak = `SOXX 5거래일 −${L.proxyDrop5dPct}% 이하 또는 ${T.maShort}일선보다 ${L.proxyBufferPct}% 넘게 아래 + 신저가 우위·분배일 등 확인 신호 ${L.minConfirmations}개`;
  return [
    ['시장 상태', `${AXIS_LABELS.trend} (S&P 500)`,
      `오르는 ${T.maShort}일선보다 ${T.bufferPct}% 이상 위, ${T.maShort}일선 > ${T.maLong}일선 (양호 뒤에는 ${T.maShort}일선 아래로 마감하기 전까지 유지; 러셀 2000이 ${T.maLong}일선보다 ${T.bufferPct}% 넘게 아래이면서 SOXX 5거래일 −${L.proxyDrop5dPct}% 이하면 중립)`,
      `${T.maLong}일선보다 ${T.bufferPct}% 이상 아래, 하락하는 ${T.maShort}일선보다 ${T.bufferPct}% 이상 아래, 주도 영역 이탈이 확인된 동안 ${T.maShort}일선 아래 (${leaderBreak})`, '이동평균 추세'],
    ['시장 상태', `${AXIS_LABELS.breadth} (${T.maShort}·${T.maLong}일선 위 종목 비율)`, `둘 다 ${B.broadAtLeast}% 이상`,
      `하나라도 ${B.weakBelow}% 미만 (${B.weakBelow}% 밑으로 간 뒤에는 둘 중 낮은 쪽이 ${B.holdExitAt}% 이상이 될 때까지 유지)`, '참여 폭'],
    ['시장 상태', `${AXIS_LABELS.volatility} (VIX, VIX÷3개월 VIX)`,
      `VIX ${V.calmBelow - V.calmBufferPt} 미만(또는 ${V.calmBelow} 미만이면서 5일 상승 없음), 비율 ${V.calmRatioBelow} 미만, 5일 상승 +${V.rise5dWatchPct}% 미만`,
      `VIX ${V.stressAt} 이상, 비율 ${V.invertedRatioAt} 이상, VIX ${V.spikeFloor} 이상에서 5일 +${V.spike5dPct}% 이상 (셋 다 풀리고 VIX ${V.spikeFloor} 미만이 될 때까지 유지)`, '기간 구조 역전'],
    [`시장 상태, ${AXIS_LABELS.rates}`, '10년물 20일·5일 변화',
      `20일 −${K.move20dBp}bp 이하 (같은 20일 S&P 500 ${signedPct(K.growthScareSpx20dPct)} 이하면 중립)`,
      `20일 +${K.move20dBp}bp 이상, 1년 범위 ${K.rangeHighAt * 100}% 이상에서 5일 상승 (1년 범위 ${K.rangeExitAt * 100}% 미만이나 20일 +${K.exit20dBp}bp 미만이 될 때까지 유지), 5거래일 상승이 자체 기록 상위 ${100 - K.shock5dPct}% (+${K.shock5dExitBp}bp 미만으로 줄 때까지 유지)`, '할인율'],
    [`시장 상태, ${AXIS_LABELS.credit}`, '하이일드 스프레드 (ICE BofA)',
      `${C.tightBelowBp}bp 미만, 5일 +${C.calm5dBp}bp 이하, 20일 확대 +${C.widen20dBp}bp 미만, ${C.dispersionSessions}거래일 CCC 확대가 하이일드보다 ${C.cccGap60dBp}bp 미만 더 큼`,
      `${C.stressAtBp}bp 이상, 5일 +${C.widen5dBp}bp 이상, 20일 확대 폭이 자체 기록 상위 ${100 - C.stress20dPct}% (20일 +${C.widen20dBp}bp 미만으로 줄고 5일 확대가 +${C.widenWatch5dBp}bp 미만일 때까지 유지)`, '신용 스트레스'],
    [`시장 상태, ${AXIS_LABELS.commodities}`, 'WTI, 달러 지수 (20일)',
      `WTI 20일 ${signedPct(O.fall20dPct)} 이하, 달러 20일 보합·하락, 브렌트·WTI 엇갈림 없음`,
      `WTI 20일 +${O.rise20dPct}% 이상, WTI 1년 범위 ${O.rangeHighAt * 100}% 이상, 달러 20일 +${D.rise20dPct + D.bufferPct}% 이상(1년 범위 ${D.rangeHighAt * 100}% 이상이면 +${D.rise20dPct}%) (브렌트·WTI 방향이 다르거나 브렌트만 크게 오르거나 같은 날 차이가 ${BRENT_WTI_SPREAD_HOLD_USD}달러를 넘으면 WTI 조건은 보지 않음; WTI 20일 +${M.oilExit20dPct}% 미만, 1년 범위 ${M.oilRangeExitAt * 100}% 미만, 달러 20일 +${M.dollarExit20dPct}% 미만이 모두 될 때까지 유지)`, '물가·금융 여건'],
    ['한국 참고', '원/달러, 엔/달러 (20일)',
      `원/달러 20일 −${F.krwMove20dPct}% 이하, 20일 평균도 ${F.krwMove20dPct * F.meanShareOfBar}% 이상 같은 방향 (직전 거래일 원/달러 +${F.krwFlatPct}% 이상이거나 코스피 20일 −${F.kospiContradict20dPct}% 이하·드문 하락이면 중립)`,
      `원/달러 20일 +${F.krwMove20dPct}% 이상(20일 평균도 ${F.krwMove20dPct * F.meanShareOfBar}% 이상 같은 방향), 엔/달러 20일 −${F.yenRally20dPct}% 이하(엔 강세)`, '2024년 8월 엔 캐리 청산'],
    [`매크로, ${AXIS_LABELS.growth}`, 'Sahm 지표, 일자리 3개월 평균, 해고',
      `Sahm ${G.sahmWatchAt}%p 미만, 일자리 3개월 평균 ${G.payrollSolidK / 10}만 명 이상`,
      `Sahm ${G.sahmRecessionAt}%p 이상, 일자리 3개월 평균 감소, JOLTS 해고 1년 전보다 증가, 실업수당 청구 4주 평균이 1년 저점보다 ${G.claimsRiseAbovePct}% 이상 높음`, 'Sahm (2019)'],
    // The axis (macro-read inflationAxis) needs 3% + the level buffer, or a re-acceleration that core PCE and core CPI agree
    // on from 2.5%; a direction holds until the pace gap is back within holdPp (macro-signals measureDirection).
    [`매크로, ${AXIS_LABELS.inflation}`, '근원 PCE (전년 대비), 근원 PCE·CPI 3개월 속도',
      `${I.nearTargetPct}% 이하, 3개월 속도가 1년치 이하, 근원 PCE·CPI 어느 쪽도 재가속 아님`,
      `${(I.missPct + levelBufferPp).toFixed(1)}% 이상(${I.missPct}% 선 + ${levelBufferPp}%p), ${I.nearTargetPct}% 이상에서 근원 PCE·CPI가 함께 재가속(3개월 속도가 1년치보다 ${I.reaccelPp}%p 이상 빠름, 한쪽만이면 엇갈림, 하나만 발표되면 그 하나로; 차이가 ${I.holdPp}%p 미만으로 줄 때까지 재가속 유지, 최근 ${I.latchMonths}개월)`, `FOMC 목표 ${I.targetPct}%`],
    [`매크로, ${AXIS_LABELS.policy}`, '2년물 − 기준금리, 실질 기준금리',
      `−${P.pricedMovePp}%p 이하 (물가·성장이 부담이 아닐 때)`, `+${P.pricedMovePp}%p 이상, 실질 ${P.restrictiveRealPct}% 이상`, 'FOMC 장기 금리 전망'],
    ['투자 심리', 'CNN 공포·탐욕 (참고 지표)', '판정에 넣지 않음', '판정에 넣지 않음',
      `참고 구간(발표 정수 기준): 극단 공포 <${R.fearGreed.extremeFearBelow}, 공포 <${R.fearGreed.fearBelow}, 탐욕 >${R.fearGreed.greedAbove}, 극단 탐욕 >${R.fearGreed.extremeGreedAbove}`]
  ];
}

// The column names each cell carries for the stacked phone layout (v2-research.css reads data-label).
const RULE_COLUMNS = Object.freeze(['영역', '지표', '양호', '부담', '근거']);
// Filled once per page: the rules are constants, and a search may have filled it (and given its cells jump ids) first.
function renderRulesTable(documentRef) {
  const body = documentRef?.getElementById?.('guide-rules-table');
  if (!body || body.dataset?.rendered === 'true') return;
  if (body.dataset) body.dataset.rendered = 'true';
  body.replaceChildren(...guideRuleRows().map((cells) => {
    const tr = documentRef.createElement('tr');
    cells.forEach((cell, index) => {
      const td = documentRef.createElement('td');
      td.textContent = cell;
      td.setAttribute('data-label', RULE_COLUMNS[index]);
      if (index === 2) td.className = 'is-favorable';
      if (index === 3) td.className = 'is-burden';
      tr.append(td);
    });
    return tr;
  }));
}

export function createGuidePage({ documentRef, root = documentRef?.defaultView || globalThis } = {}) {
  return {
    route: 'guide',
    mount() {
      const bag = createResourceBag();
      const guidePage = documentRef?.getElementById('page-guide');
      if (!guidePage) return () => bag.dispose();
      organizeGuideChapters(documentRef, guidePage);
      renderRulesTable(documentRef);
      guidePage.dataset.aioArchitectureRoute = 'guide';
      guidePage.dataset.aioArchitectureRenderer = 'native';
      guidePage.dataset.aioCapabilityManifest = CAPABILITY_MANIFEST_VERSION;
      const capabilityAudit = auditCapabilityClaims({ documentRef: guidePage });
      guidePage.dataset.aioCapabilityAudit = capabilityAudit.ok ? 'pass' : 'blocked';
      const capabilityStatus = documentRef?.getElementById('guide-capability-status');
      if (capabilityStatus) {
        capabilityStatus.dataset.aioCapabilityStatus = capabilityAudit.ok ? 'pass' : 'blocked';
        // A passing content audit is not shown as '검증 통과 n/n' (it read as a quality certificate);
        // only a failure surfaces, as an operator note.
        capabilityStatus.hidden = capabilityAudit.ok;
        capabilityStatus.textContent = capabilityAudit.ok ? '' : `안내 문구 점검 필요, ${capabilityAudit.issues.length}건`;
      }
      // A jump button whose section is not on the page opens the command search on its name instead.
      const jump = (targetId) => jumpToGuide(documentRef, targetId) || root?._aioOpenCommandSearch?.({ scope: 'guide', query: String(targetId || '').replace(/^guide-/, '') });
      bag.add(registerActions({ _aioGuideJump: jump }, root));
      bag.add(() => {
        if (guidePage.dataset.aioArchitectureRoute === 'guide') delete guidePage.dataset.aioArchitectureRoute;
        if (guidePage.dataset.aioArchitectureRenderer === 'native') delete guidePage.dataset.aioArchitectureRenderer;
        delete guidePage.dataset.aioCapabilityManifest;
        delete guidePage.dataset.aioCapabilityAudit;
        if (capabilityStatus) {
          delete capabilityStatus.dataset.aioCapabilityStatus;
          capabilityStatus.textContent = '';
          capabilityStatus.hidden = true;
        }
      });
      return () => bag.dispose();
    }
  };
}
