// The ways into 시장 상태 › 시나리오와 전망 from other screens, and the scenario artifacts every view of 시장 상태 loads. Kept
// apart from the scenario map's renderer (macro-crossroads.js) so a screen that only links there, or 시장 상태's default
// view, does not download the map, the decision frames and the AI funding chain it draws (they load with the story view).
import { marketInterpretation } from '../../data/selectors/interpretation.js';
import { refreshSharedArtifact } from '../../data/shared-artifacts.js';
import { SCENARIO_OUTCOMES, SCENARIO_STATE } from '../../data/artifact-registry.js';

// The branches come from the shared interpretation, so 거시, 오늘, 브리핑, 테마 and the AI read one model.
export function crossroadsForRoot(root, { nowMs = Date.now() } = {}) {
  return marketInterpretation(root, { nowMs }).crossroads;
}

/** Load the weekly long-history outcomes and the per-refresh state once; repaint when either arrives. */
export function refreshScenarioArtifacts(root, repaint) {
  for (const spec of [SCENARIO_OUTCOMES, SCENARIO_STATE]) {
    refreshSharedArtifact(root, spec).then(({ changed }) => { if (changed) repaint?.(); }).catch(() => {});
  }
}

function showScenarioView(doc, root) {
  const page = doc?.getElementById?.('page-signal');
  const isCurrent = page?.classList.contains('active');
  root?._aioShowPageView?.('page-signal', 'story', { byReader: isCurrent });
  if (!isCurrent) root?.showPage?.('signal');
}

/** Open 시장 상태 at the scenario map. The blocks above can still grow after the route change, so the scroll repeats. */
export function showCrossroadsSection(doc, root) {
  showScenarioView(doc, root);
  for (const delay of [80, 400, 1200]) setTimeout(() => doc?.getElementById?.('macro-crossroads')?.scrollIntoView?.({ block: 'start' }), delay);
}

/** Open one branch's detail on 시장 상태 (from the 매크로 factor cards or another screen) and bring it into view. */
export function openCrossroadsBranch(doc, root, branchId) {
  const reveal = () => {
    const pick = doc?.querySelector?.(`#regime-depth-fold .xr-pick[data-branch="${branchId}"]`);
    if (pick) pick.click();
    const card = doc?.querySelector?.(`#regime-depth-fold .xr-branch[data-branch="${branchId}"]`);
    if (!card) return false;
    card.scrollIntoView?.({ block: 'start', behavior: 'smooth' });
    (pick || card).focus?.({ preventScroll: true });
    return true;
  };
  showScenarioView(doc, root);
  if (reveal()) return;
  // A branch outside the top three joins the list once asked for (renderMacroCrossroads reads the wish).
  root.__aioScenarioWish = branchId;
  doc?.getElementById?.('regime-depth-fold')?.__aioPaintDepth?.();
  if (reveal()) return;
  // The scenario map may still be mounting after the route change: try a few times, then give up quietly.
  const retry = (delays) => { if (!delays.length) return; setTimeout(() => { if (!reveal()) retry(delays.slice(1)); }, delays[0]); };
  retry([80, 300, 900]);
}
