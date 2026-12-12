// Screener 사후 검증 view: factor weights, back-test, conditional evidence and the validation banner.
import { SCENARIO_STATE, loadArtifact } from '../../../data/artifact-registry.js';
import { renderScreenerValidation, readValidationState, renderValidationHero, modelIdentityText } from '../../components/screener-validation.js';
import { BACKTEST_EXCLUDED_FACTOR_REASONS, backtestFactorCoverage, buildPopulationRankingIdentity, modelIdentityRead } from '../../../domain/screener/model-fingerprint.js';
import { MODEL_DEFAULT_WEIGHTS } from '../../../domain/screener/factor-weights.js';
import { withTopicParticle } from '../../../domain/content/korean-particle.js';
import { measuredCandidateEntries, summarizeCandidateArchive } from '../../../domain/screener/candidate-record.js';
import { overlapSentence } from '../../../domain/screener/factor-overlap.js';
import { longrunIcDecay, longrunStudyAge, marketIcRows } from '../../../domain/screener/validation-records.js';
import { renderScreenerRead, reapplyScreenerNextLead } from '../../components/screener-read.js';
import { selectScreenerState } from '../../../state/selectors/screener.js';
import { FACTOR_LABELS, describeStaleDates } from '../../../domain/screener/row-presentation.js';
import { CONDITIONAL_EVIDENCE_DISCLAIMER, CONDITIONAL_EVIDENCE_VERSION } from '../../../domain/screener/conditional-evidence.js';
import { EVIDENCE_LINEAGE_VERSION } from '../../../domain/screener/evidence-lineage.js';
import { marketRankingMetadata } from '../../../domain/screener/factor-ranks.js';
import { refreshSharedArtifact } from '../../../data/shared-artifacts.js';
import { renderNextSteps } from '../../components/page-flow.js';
import { signedText, directionOf, finiteNumber as finite } from '../../../domain/shared/number.js';
import { evidenceStrength } from '../../../domain/shared/evidence-strength.js';
import { el } from './filters.js';
import { kindFold } from '../../components/indicator-face.js';
import { REGIME_DESCRIPTIONS, cell, currentOverlap, scopedRows, selectedValue, text, withThemeStages } from './model.js';
// The backtest's reason codes for the factors it leaves out, in words; an unknown code reads as the generic reason.
const EXCLUSION_REASON_WORDS = Object.freeze({
  'no-historical-shares-outstanding': '과거 발행주식 수 자료 없음',
  'no-point-in-time-fundamentals': '과거 시점의 재무 자료 없음'
});
const EXCLUSION_REASON_GENERIC = '과거 시점 자료 없음';
const WEIGHT_REGIME_WORDS = Object.freeze({ NEUTRAL: '기본(중립) 가중' });

// Factor keys the record leaves out: its own code list, else the factor names found in its English sentences, else the
// exclusion list the backtest is built with.
function excludedFactorCodes(backtest) {
  if (Array.isArray(backtest?.excludedFactors) && backtest.excludedFactors.length) return backtest.excludedFactors.map(String);
  const sentences = Array.isArray(backtest?.modelParity?.notValidated) ? backtest.modelParity.notValidated.map(String) : [];
  const named = Object.keys(FACTOR_LABELS).filter((factor) => sentences.some((sentence) => new RegExp(`\\b${factor}\\b`, 'i').test(sentence)));
  if (named.length) return named;
  return sentences.length ? [] : Object.keys(BACKTEST_EXCLUDED_FACTOR_REASONS);
}

export function excludedFactorsText(backtest) {
  const codes = excludedFactorCodes(backtest);
  if (!codes.length) return `일부 요인(${EXCLUSION_REASON_GENERIC})`;
  const groups = new Map();
  for (const factor of codes) {
    const reason = backtest?.excludedFactorReasons?.[factor] ?? BACKTEST_EXCLUDED_FACTOR_REASONS[factor];
    const words = EXCLUSION_REASON_WORDS[reason] || EXCLUSION_REASON_GENERIC;
    groups.set(words, [...(groups.get(words) || []), FACTOR_LABELS[factor]?.label || factor]);
  }
  return [...groups].map(([words, labels]) => `${labels.join('·')}(${words})`).join(', ');
}

// 개편 v2 (3c/5h): the validation state before the table (amber banner) and the 사후 검증 summary. One reading of the
// same back-test the 과거 검증 panel details: the gate file's status, the net top-minus-bottom spread, the net count of
// rebalances the top fifth led, and whether the sample can decide (12 rebalances and |t| ≥ 2).
export function renderValidationState(documentRef, root, metadata, listingMarket) {
  const banner = documentRef.getElementById('scr-validation-banner');
  const read = readValidationState({ metadata, root, listingMarket });
  if (banner) {
    banner.hidden = false;
    banner.dataset.validationState = read.state;
    // v60.85 (DESIGN §4 스크리너): the validation state is a badge under the candidates, not the page's first line: one
    // button on every device that opens 사후 검증, the full sentence in its hover.
    const word = read.chips.includes('판단 불가') ? '효과 판단 보류' : read.chips.join(', ') || '후보 목록';
    const badge = documentRef.createElement('button');
    badge.type = 'button';
    badge.className = 'scr-banner-link scr-validation-badge';
    badge.dataset.aioScreenerAction = 'tab';
    badge.dataset.aioScreenerArg = 'backtest';
    badge.textContent = `사후 검증: ${word} ›`;
    badge.title = read.sentence;
    banner.replaceChildren(badge);
    const split = documentRef.querySelector?.('#scr-tab-ranking .scr-split');
    const setup = documentRef.getElementById('scr-setup-cards');
    const after = setup && setup.previousElementSibling === split ? setup : split;
    if (after && banner.previousElementSibling !== after) after.after(banner);
  }
  renderValidationHero({ documentRef, read });
}
export function renderStaleNote(documentRef, body) {
  const table = body?.closest?.('table');
  if (!table) return;
  let note = documentRef.getElementById('scr-stale-note');
  const message = describeStaleDates([...body.querySelectorAll('[data-stale-as-of]')].map((cell) => cell.dataset.staleAsOf));
  if (!message) { if (note) note.hidden = true; return; }
  if (!note) {
    note = documentRef.createElement('div');
    note.id = 'scr-stale-note';
    note.setAttribute('role', 'note');
    note.className = 'scr-stale-note';
    const anchor = table.parentElement && table.parentElement !== body.ownerDocument?.body ? table.parentElement : table;
    anchor.parentElement?.insertBefore(note, anchor);
  }
  note.hidden = false;
  note.textContent = message;
}

export function renderFactorTab(documentRef, metadata) {
  const ranking = metadata?.ranking || {};
  const bars = documentRef.getElementById('scr-factor-bars');
  const weights = ranking.appliedFactorWeights || ranking.activeFactorWeights || {};
  const factors = ranking.activeFactors || [];
  if (bars) {
    bars.replaceChildren();
    const maxWeight = Math.max(1, ...factors.map((key) => Number(weights[key]) || 0));
    factors.forEach((key) => {
      const item = FACTOR_LABELS[key] || { label: key, color: 'var(--color-text-secondary)', description: '' };
      const row = documentRef.createElement('div');
      row.className = 'scr-factor-row';
      row.title = item.description;
      const label = documentRef.createElement('span');
      label.textContent = item.label;
      label.className = 'scr-factor-label';
      label.style.color = item.color;
      const track = documentRef.createElement('div');
       track.className = 'scr-factor-track';
      const fill = documentRef.createElement('div');
      fill.className = 'scr-factor-fill';
      fill.style.background = item.color;
      fill.style.width = `${Math.round((Number(weights[key]) || 0) / maxWeight * 100)}%`;
      track.appendChild(fill);
      const value = documentRef.createElement('span');
      value.textContent = `${Math.round((Number(weights[key]) || 0) * 100)}%`;
      value.className = 'scr-factor-value';
      row.append(label, track, value);
      bars.appendChild(row);
    });
    if (!factors.length) bars.appendChild(text(documentRef, '활성 팩터 없음 — 팩터 자료 미수신'));
  }
  const regime = ranking.activeFactorRegime || '중립';
  const regimeNode = documentRef.getElementById('screener-regime-note');
  if (regimeNode) regimeNode.textContent = regime;
  const desc = documentRef.getElementById('scr-regime-desc');
  if (desc) desc.textContent = REGIME_DESCRIPTIONS[regime] || '검증·승인 전에는 중립 고정 가중치를 적용하고 국면 틸트는 후보 진단으로만 표시합니다.';
  const confidenceNode = documentRef.getElementById('screener-factor-confidence');
  if (confidenceNode) {
    const confidence = finite(ranking.confidence);
    const composite = finite(ranking.compositeConfidence);
    // D9: the run's input status in words, not the model's enum.
    const status = ({ ready: '정상', partial: '일부 제한', unavailable: '계산 불가' })[ranking.qualityStatus] || '계산 불가';
    confidenceNode.textContent = confidence == null
      ? '입력 신뢰도 산출 불가 — 미래 수익률 확률이 아닙니다.'
      : `행 근거 평균 ${Math.round(confidence * 100)}%, 횡단면 진단 ${composite == null ? '—' : `${Math.round(composite * 100)}%`}, 품질 ${status}, 미래 수익률 확률 아님`;
  }
  const diagnosticsNode = documentRef.getElementById('screener-factor-diagnostics');
  if (diagnosticsNode) {
    const sector = ranking.sectorNeutrality || {};
    const outliers = ranking.outlierDiagnostics || {};
    const turnover = ranking.turnoverStability || {};
    const regimeStability = ranking.regimeStability || {};
    // LC-41: Number(null) === 0 and Number.isFinite(0) === true, so a missing diagnostic rendered
    // as a measured zero ("상위군 회전 null%", "(0개 그룹)"). A count is only a count when the
    // producer actually sent a number — null/'' stay unmeasured.
    const countOrNull = (value) => (value == null || value === '' || typeof value === 'boolean') ? null : finite(Number(value));
    const sectorGroups = countOrNull(sector.groups);
    const sectorUnknown = countOrNull(sector.unknownRows);
    const outlierCount = countOrNull(outliers.totalOutliers);
    const turnoverPct = countOrNull(turnover.turnoverPct);
    const parts = [
      `섹터 중립 ${({ observed: '적용', partial: '일부 적용', unavailable: '확인 불가' })[sector.status] || '미확인'}${sectorGroups != null ? ` (${sectorGroups}개 그룹${sectorUnknown ? `, 미분류 ${sectorUnknown}` : ''})` : ''}`,
      `극단치 완화 ${outlierCount != null ? `${outlierCount}건` : '미확인'}`,
      // D10: no caller supplies a prior ranking or regime snapshot, so these two read
      // '이전 스냅샷 없음' on every visit. They appear only when they were actually measured.
      turnover.status === 'observed' && turnoverPct != null ? `상위군 회전 ${turnoverPct}%` : null,
      ['stable', 'transition'].includes(regimeStability.status) ? `국면 안정성 ${regimeStability.status === 'stable' ? '유지' : '전환'}` : null
    ].filter(Boolean);
    diagnosticsNode.textContent = `${parts.join(', ')}, 연구용 상대 순위이며 매매 신호/자동 가중 승격에 사용하지 않습니다.`;
    diagnosticsNode.dataset.decisionEligible = String(ranking.researchBoundary?.decisionEligible === true);
  }
}

// One validation view. The legacy SVG under this panel read '계산 불가' while
// the same artifact carried ICs; it is removed. Shown here: per-factor and composite IC (Spearman rank
// correlation between the ranking and the next 21 sessions' return), the top-minus-bottom quintile spread
// gross and net of cost on the same ±1 exposure, how many rebalances the top quintile actually beat the
// bottom (not a per-stock direction accuracy), the 10-year 120-stock study, and what the result means.
/**
 * The verdict line over the rebalance count, through the shared evidence-strength rule: under its floor only the
 * figures are named, with no direction word (six rebalances with IC 0.04 are not "약하게 같은 방향").
 */
export function validationVerdict({ composite = null, net = null, rebalances = null } = {}) {
  if (composite == null) return '종합 IC가 계산되지 않았습니다.';
  const ev = evidenceStrength(rebalances);
  const figures = `종합 IC ${composite.toFixed(3)}, 상위−하위 비용 후 ${net == null ? '—' : `${net.toFixed(2)}%`}`;
  if (!ev.figures) return `리밸런스 ${rebalances ?? 0}번뿐이라 순위와 이후 수익률의 방향을 말하지 않습니다(${figures}).`;
  if (composite > 0.03 && net != null && net > 0) return `최근 ${rebalances}번의 시점에서 순위가 다음 21거래일 수익률과 약하게 같은 방향(IC ${composite.toFixed(3)})이었고 상위 20%가 하위보다 비용 후 ${net.toFixed(2)}% 앞섰습니다. 우연과 구분되지는 않습니다${ev.reference ? ` — ${ev.tag}` : ''}.`;
  return `최근 ${rebalances}번의 시점에서 순위와 이후 수익률의 관계가 확인되지 않았습니다(${figures}). 이 실험에서 순위의 우월성이 보이지 않았다는 뜻이며, 전략이 영구히 무효라는 증명은 아닙니다.`;
}

export function renderBacktest(documentRef, metadata, root = globalThis, rows = null) {
  const panel = documentRef.getElementById('screener-backtest-panel');
  if (!panel) return;
  panel.replaceChildren();
  const el = (tag, text, className) => { const node = documentRef.createElement(tag); if (text != null) node.textContent = text; if (className) node.className = className; return node; };
  const labels = { momentum: '모멘텀', trend: '추세', lowvol: '저변동', kalman: '추세 속도', composite: '종합 순위' };
  const icBars = (ic) => {
    const bars = el('div', null, 'scr-ic-bars');
    // v59.69 (visual audit): half the track is 0.2 unless a value is larger — a larger IC used to clip silently at the edge.
    const icMax = Math.max(0.2, ...Object.keys(labels).map((key) => Math.abs(finite(ic[key]) ?? 0)));
    for (const [key, label] of Object.entries(labels)) {
      const value = finite(ic[key]);
      const line = el('div', null, 'scr-ic-row');
      const track = el('div', null, 'scr-ic-track');
      const dir = directionOf(value, 3);
      const fill = el('span', null, `scr-ic-fill ${dir === 'up' ? 'is-up' : dir === 'down' ? 'is-down' : ''}`);
      if (dir) { fill.style.width = `${Math.min(50, Math.abs(value) / icMax * 50).toFixed(1)}%`; fill.style[dir === 'up' ? 'left' : 'right'] = '50%'; }
      track.append(fill);
      line.append(el('span', label, 'scr-ic-label'), track, el('span', signedText(value, 3, '', { plus: false }), 'scr-ic-value'));
      bars.append(line);
    }
    return bars;
  };
  const backtest = metadata?.backtest;
  const marketIc = marketIcRows(backtest);
  const marketName = { US: '미국', KR: '한국' };
  const sampleOf = (row) => [row.dates != null ? `${row.dates}회` : null, row.meanStocks != null ? `평균 ${row.meanStocks}종목` : null].filter(Boolean).join(', ');
  if (metadata?.selectionMarket === 'KR') {
    const kr = marketIc.find((row) => row.market === 'KR');
    // The spread and the win count pool both markets, so the Korean view shows only what was measured on Korean rows alone.
    if (kr) panel.append(el('p', `한국 종목만의 IC${sampleOf(kr) ? `(${sampleOf(kr)})` : ''} — 상위−하위 수익률 차이는 미국·한국 합산뿐이라 한국 순위의 검증으로 표시하지 않습니다.`, 'theme-strength-basis'), icBars(kr.ic));
    else panel.append(el('p', '한국 시장 전용 사후 검증은 아직 없습니다. 미국/혼합 시장의 검증 수치를 한국 순위의 검증으로 표시하지 않습니다.', 'scr-empty-state'));
    return;
  }
  const hasObservedIC = backtest?.ic && Object.values(backtest.ic).some((value) => finite(value) != null);
  if (!hasObservedIC) {
    const message = el('div', '검증 데이터 없음', 'scr-empty-state');
    message.dataset.statusCode = 'NO_BACKTEST_DATA';
    if (metadata?.detail) message.appendChild(el('div', metadata.detail, 'scr-empty-detail'));
    panel.appendChild(message);
    return;
  }
  const ic = backtest.ic || {};
  // The "same calculation" claim must be proven by the stored model fingerprint, not by
  // prose — a hand-written parity sentence drifted from the applied weights once (37.0/27.4/
  // 21.9/13.7 vs 39.0/28.0/22.0/11.0 renormalized) while both claimed one model.
  // Three facts (model-fingerprint.js modelIdentityRead): the price-factor submodel can match while the full live model
  // (value and quality included) does not; the identity line says which holds.
  const identity = modelIdentityRead({ fingerprint: backtest.modelFingerprint ?? null, liveWeights: metadata?.ranking?.appliedFactorWeights, backtest });
  const fingerprintMatches = identity.priceSubmodel;
  const composite = finite(ic.composite);
  const net = finite(backtest.quantileSpreadNet);
  const gross = finite(backtest.quantileSpread);
  const rebalances = finite(backtest.rebalancesCounted) ?? (Array.isArray(backtest.rebalanceDates) ? backtest.rebalanceDates.length : null);
  // One count basis with the reading above (summarizeValidation uses netHitRate) — net of cost, named as such.
  // A record without the net rate shows the gross count labelled 비용 전, never unlabelled.
  const netWinRate = finite(backtest.netHitRate);
  const winBasis = netWinRate != null ? '비용 후' : '비용 전';
  const winRate = netWinRate ?? finite(backtest.hitRate);
  const wins = winRate != null && rebalances ? Math.round(winRate / 100 * rebalances) : null;
  // 2026-10-13 review S05: the fingerprint proves the factor definition and weights; the IC/spread sample itself
  // pools the US and KR rows (n=986), so the sentence names the pooled sample instead of claiming one population.
  // The backtest re-ranks the price factors only; the sentence names them and the live weight it leaves out.
  const coverage = backtestFactorCoverage(metadata?.ranking?.appliedFactorWeights || MODEL_DEFAULT_WEIGHTS);
  const factorNames = (list) => list.map((factor) => FACTOR_LABELS[factor]?.label || factor).join('·');
  const left = coverage.excluded.length ? ` — ${withTopicParticle(factorNames(coverage.excluded))} 넣지 않았습니다${coverage.excludedShare == null ? '' : `(지금 가중의 ${Math.round(coverage.excludedShare * 100)}%)`}` : '';
  const parity = identity.exactFull ? `지금 순위의 요인(${factorNames(coverage.covered)}) 전체를 같은 정의·같은 가중으로 과거 시점에 다시 매긴 결과입니다. 순위는 시장별로 매기지만 IC·분위 수익률은 미국·한국 합산 표본(${backtest.n ?? '—'}종목)입니다`
    : fingerprintMatches ? `가격 요인(${factorNames(coverage.covered)})만 지금 순위와 같은 정의·같은 상대 가중으로 과거 시점을 다시 매긴 결과입니다${left}. 순위는 시장별로 매기지만 IC·분위 수익률은 미국·한국 합산 표본(${backtest.n ?? '—'}종목)입니다`
    : backtest.modelFingerprint == null ? '이 검증 기록은 계산 방식 기록이 생기기 전에 만들어져 지금 화면 순위와 같은 모델인지 확인할 수 없습니다 — 지금 순위의 검증으로 읽지 않습니다'
      : '저장된 검증 기록의 계산 방식이 지금 화면 순위와 다릅니다(다른 가중치 프로필이거나 이전 모델) — 이 기록은 지금 순위의 검증으로 읽지 않습니다';
  // DESIGN §3 사후 검증: one reading sentence, the IC bars and one table; how the test was run is one method fold.
  const verdict = validationVerdict({ composite, net, rebalances });
  panel.append(el('p', verdict, 'briefing-read-headline'));
  // A record not proven to be the live model says so on the face; the matching case's definition is method.
  if (!fingerprintMatches) panel.append(el('p', `${parity}.`, 'theme-strength-basis'));
  panel.append(icBars(ic));
  const facts = el('table', null, 'scr-validation-table');
  facts.append(el('caption', '사후 검증 수치와 표본', 'sr-only'));
  const body = el('tbody');
  facts.append(body);
  const add = (k, v) => { const tr = el('tr'); const th = el('th', k); th.scope = 'row'; tr.append(th, el('td', v)); body.append(tr); };
  const method = fingerprintMatches ? [el('p', `${parity}.`, 'ind-method__text')] : [];
  if (marketIc.some((row) => row.composite != null)) add('시장별 종합 IC', marketIc.filter((row) => row.composite != null).map((row) => `${marketName[row.market] || row.market} ${signedText(row.composite, 3)}${sampleOf(row) ? `(${sampleOf(row)})` : ''}`).join(', '));
  add('상위−하위 20% (21거래일)', `비용 전 ${gross == null ? '—' : `${gross.toFixed(2)}%`}, 비용 후 ${net == null ? '—' : `${net.toFixed(2)}%`} (같은 ±1 노출 기준)`);
  add('상위가 하위를 앞선 횟수', wins == null ? '—' : `${winBasis} 기준 ${rebalances}번 중 ${wins}번`);
  method.push(el('p', '앞선 횟수는 종목별 방향 적중률이 아니라 분위 수익률 차이가 양수였던 리밸런스의 비율입니다.', 'ind-method__text'));
  add('표본', `미국·한국 합산 ${backtest.n ?? '—'}종목, 리밸런스 ${rebalances ?? '—'}회, 현재 종목 구성(생존 편향), 거래비용은 가정값`);
  add('검증하지 않은 요인', excludedFactorsText(backtest));
  add('모델 비교', modelIdentityText(identity));
  add('가중치', `${WEIGHT_REGIME_WORDS[backtest.weightRegime] || WEIGHT_REGIME_WORDS.NEUTRAL} 고정 — 국면 틸트 후보는 검증·적용되지 않음`);
  method.push(el('p', `${overlapSentence(currentOverlap(rows, metadata?.ranking))} 가중치는 바꾸지 않았습니다 — 겹침을 줄인 모델은 다른 모델이라 실제 순위 기록으로 따로 검증해야 합니다.`, 'ind-method__text'));
  panel.append(facts);
  const longrun = root?._aioFactorLongrun;
  const ref = longrun?.walkForward?.referencePeriod?.ic?.composite;
  const hold = longrun?.walkForward?.holdout?.ic?.composite ?? longrun?.walkForward?.holdoutPeriod?.ic?.composite;
  const fwd21 = longrun?.overallByHorizon?.fwd21d?.ic?.composite;
  if (longrun) {
    const age = longrunStudyAge(longrun);
    const studied = age.ageDays == null ? '' : `${String(longrun.generatedAt).slice(0, 10)} 계산${age.stale ? `, ${age.ageDays}일 지나 지금 모델·종목 구성과 다를 수 있음` : ''}, `;
    method.push(el('p', `10년 연구(${studied}시가총액 상위 현재 생존 ${longrun.universe?.fullUniverseSize ?? 120}종목, 이전 모델): 21거래일 종합 IC ${fwd21 == null ? '—' : Number(fwd21).toFixed(3)}, 기준 기간 ${ref == null ? '—' : Number(ref).toFixed(3)}, 따로 떼어 둔 검증 기간 ${hold == null ? '—' : Number(hold).toFixed(3)}. 기간이 길어도 현재 살아남은 대형주만 담은 실험이라 검증된 전략이라고 부를 수 없습니다.`, 'ind-method__text'));
    const decay = longrunIcDecay(longrun);
    if (decay.length) method.push(el('p', `보유 기간별 종합 IC — ${decay.map((row) => `${row.horizonDays}거래일 ${signedText(row.meanIc, 3)}${row.hacTStat == null ? '' : `(t ${row.hacTStat.toFixed(1)})`}`).join(', ')}`, 'ind-method__text'));
  }
  renderCandidateRecord(panel, el, root?._aioCandidateArchive, metadata?.populationRanking || metadata?.ranking, method);
  panel.append(kindFold(documentRef, 'method', '검증을 한 방법과 한계', method));
}

// The forward record — what the default ranking listed each session, measured 21 of each
// stock's own sessions later. Unlike the back-test, the list was written before the outcome existed.
function renderCandidateRecord(panel, el, archive, populationRanking, method = null) {
  const box = el('section', null, 'scr-candidate-record');
  box.append(el('h3', '실제 순위 기록 — 앞으로 쌓이는 검증', 'stock-read-vis-title'));
  if (!archive || !Array.isArray(archive.entries)) { box.append(el('p', '기록 파일을 아직 받지 못했습니다.', 'theme-strength-basis')); panel.append(box); return; }
  const summary = summarizeCandidateArchive(archive);
  const measured = measuredCandidateEntries(archive, 30);
  // The record pools both markets under one identity of every market's model; compare it with the same population.
  const liveIdentity = populationRanking?.appliedFactorWeights || populationRanking?.byMarket ? buildPopulationRankingIdentity(populationRanking) : null;
  const sameModel = summary.identity && liveIdentity ? summary.identity === liveIdentity : null;
  if (!summary.recorded) {
    box.append(el('p', '첫 기록은 다음 스크리너 갱신에서 시작됩니다. 매 거래일 기본 순위의 상위·하위 20%를 먼저 적어 두고, 21거래일 뒤 실제 수익률을 채웁니다.', 'theme-strength-basis'));
  } else if (!summary.measured) {
    // Three scopes said apart: the whole archive, earlier models' outcomes, the latest model's days and their zero outcomes.
    // The first outcome's date comes from the market calendars (21 open sessions after the latest model's first entry).
    const due = summary.firstOutcome;
    const dueText = due ? ` 지금 모델의 첫 결과는 ${due.date} 종가 뒤${due.sessionsLeft == null ? '' : `, ${due.sessionsLeft}거래일 남음`}(${Object.keys(due.markets).length > 1 ? '미국·한국 거래일 중 늦은 쪽' : '거래일 기준'}).` : '';
    box.append(el('p', `전체 ${summary.recorded}일 기록(${summary.firstDate}부터) / 이전 모델 결과 ${summary.previousModelMeasured ?? 0}건 / 지금 모델 ${summary.sameModelRecorded}일(${summary.sameModelFirstDate ?? '—'}부터) 중 결과 0.${dueText}`, 'briefing-read-headline'));
  } else {
    const spread = summary.meanSpreadPct;
    const vsAll = summary.meanTopVsUniversePct;
    const ind = summary.independent;
    if (ind) {
      // Each market's IC comes from entries whose windows do not overlap in that market (its own count).
      const ic = (stat) => (stat?.mean == null ? '—' : `${signedText(stat.mean, 3)}(겹치지 않는 ${stat.n}개${stat.t != null ? `, t ${stat.t.toFixed(1)}` : ''})`);
      const verdict = ind.decision === 'supported' ? '미국 순위가 다음 21거래일 수익률과 통계적으로 같은 방향이었습니다.'
        : ind.decision === 'not-supported' && ind.icUS?.mean < 0 && ind.icUS?.t <= -2 ? `겹치지 않는 기록 ${ind.icUS.n ?? ind.n}개로 보면 미국 순위가 이후 수익률과 오히려 반대 방향이었습니다 — 순위를 매수 후보 근거로 쓰지 마세요.`
        : ind.decision === 'not-supported' ? `겹치지 않는 기록 ${ind.icUS?.n ?? ind.n}개로 보면 미국 순위와 이후 수익률의 관계가 우연과 구분되지 않습니다 — 순위를 매수 후보 근거로 쓰지 마세요.`
          : `기간이 겹치지 않는 기록이 ${Math.min(ind.n || 0, ind.icUS?.n ?? ind.n ?? 0)}개라 판단하지 않습니다(${ind.min}개부터 판단, 약 1년).`;
      box.append(el('p', `검증 판정: ${verdict} 순위 정보계수(IC, 순위와 이후 수익률의 순위상관) — 미국 ${ic(ind.icUS)}, 한국 ${ic(ind.icKR)}.`, 'briefing-read-headline'));
    }
    box.append(el('p', `결과가 나온 ${summary.measured}일 평균: 상위 20%가 하위 20%보다 ${signedText(spread, 2)}%p, 전체 평균보다 ${signedText(vsAll, 2)}%p(21거래일, 비용 제외). 상위가 전체를 앞선 날은 ${summary.measured}일 중 ${summary.topBeatUniverse}일입니다.${summary.measured < 20 ? ' 아직 날 수가 적고 이어지는 날끼리 기간이 겹쳐, 우연과 구분할 수 없습니다.' : ' 이어지는 날끼리 21거래일 기간이 겹쳐 독립된 표본 수는 날 수보다 훨씬 적습니다.'}`, 'briefing-read-headline'));
    const bars = el('div', null, 'scr-ic-bars');
    const max = Math.max(1, ...measured.map((entry) => Math.abs(entry.outcome.topVsUniversePct || 0)));
    for (const entry of measured.slice(-12)) {
      const value = entry.outcome.topVsUniversePct;
      const line = el('div', null, 'scr-ic-row');
      const track = el('div', null, 'scr-ic-track');
      const dir = directionOf(value, 2);
      const fill = el('span', null, `scr-ic-fill ${dir === 'up' ? 'is-up' : dir === 'down' ? 'is-down' : ''}`);
      fill.style.width = dir ? `${Math.min(50, Math.abs(value) / max * 50).toFixed(1)}%` : '0%';
      if (dir) fill.style[dir === 'up' ? 'left' : 'right'] = '50%';
      track.append(fill);
      line.append(el('span', entry.date.slice(5), 'scr-ic-label'), track, el('span', `${signedText(value, 2)}%p`, 'scr-ic-value'));
      bars.append(line);
    }
    box.append(bars, el('p', '막대 = 그날 기록한 상위 20%의 21거래일 수익률 − 같은 날 순위가 매겨진 전체 평균', 'theme-strength-basis'));
  }
  const notes = ['기본 가중 순위로 기록합니다'];
  if (sameModel === false) notes.push('지금 화면의 순위 모델(선택한 프로필의 가중치나 계산에 들어간 팩터)이 기록한 모델과 달라, 이 기록은 지금 화면 순위의 검증이 아닙니다');
  if (summary.sameModelRecorded < summary.recorded) notes.push(`모델이 바뀐 뒤의 ${summary.sameModelRecorded}일만 평균에 넣었습니다`);
  notes.push('종목마다 자기 시장의 거래일로 21일을 세고, 수정주가 기준·같은 비중·거래비용 제외입니다');
  const note = el('p', `실제 순위 기록: ${notes.join(', ')}.`, method ? 'ind-method__text' : 'theme-strength-basis');
  if (method) method.push(note); else box.append(note);
  panel.append(box);
}

export function renderConditionalEvidence(documentRef, metadata) {
  const panel = documentRef.getElementById('screener-conditional-evidence-panel');
  if (!panel) return;
  panel.replaceChildren();
  const evidence = metadata?.conditionalEvidence;
  const researchContext = metadata?.researchContext || {};
  const evidenceContractValid = evidence && typeof evidence === 'object'
    && evidence.version === CONDITIONAL_EVIDENCE_VERSION
    && evidence.lineageVersion === EVIDENCE_LINEAGE_VERSION
    && evidence.decisionEligible === false
    && evidence.sample && typeof evidence.sample === 'object'
    && (evidence.lineage?.status === 'CURRENT_CANDIDATE' || evidence.status === 'NO_DATA');
  const statusLabels = {
    READY: '연구용 표시 가능',
    LOW_SAMPLE: '표본 경고',
    LOW_SAMPLE_BLOCKED: '표본 부족으로 보류',
    // v59.45 (P6-STAT-01): overlapping, open or reversed outcome windows are not independent trials.
    INDEPENDENCE_UNVERIFIED: '결과 기간 확인 안 돼 보류',
    BLOCKED: '출처·이용 권리·거래 세션 확인 안 됨',
    NO_DATA: '검증 자료 없음'
  };
  const status = statusLabels[evidenceContractValid ? evidence.status : evidence ? 'BLOCKED' : 'NO_DATA'] || '조건별 통계 미수신';
  panel.dataset.statusCode = evidenceContractValid ? evidence.status : evidence ? 'BLOCKED' : 'NO_CONDITIONAL_EVIDENCE';
  // With no conditional statistics at all, the card was an empty '검증 자료 없음' box in 사후 검증;
  // it stays out of the view until a statistic exists (a blocked one still shows why it is withheld).
  panel.closest?.('#scr-tab-evidence')?.classList.toggle('is-empty', !evidence);
  const header = documentRef.createElement('div');
  header.className = 'scr-evidence-header';
  const title = documentRef.createElement('strong');
  title.textContent = evidence?.conditionLabel || '이 조건의 검증 자료';
  title.style.color = 'var(--color-text-secondary)';
  const badge = documentRef.createElement('span');
  badge.textContent = status;
  badge.className = `scr-evidence-badge ${evidence?.status === 'READY' ? 'scr-tone-up' : 'scr-tone-warn'}`;
  header.append(title, badge);
  panel.appendChild(header);
  if (!evidenceContractValid) {
    const message = documentRef.createElement('div');
    message.className = 'scr-empty-state';
    message.dataset.statusCode = evidence ? 'BLOCKED' : 'NO_CONDITIONAL_EVIDENCE';
    // Codex browser audit H47: the empty state spoke in pipeline terms (artifact, lineage, PIT). The reader is told
    // what this tab would show and why it is empty; pipeline identifiers move to the hover title.
    message.textContent = evidence ? '이 조건의 과거 통계가 검증을 통과하지 못해 표시하지 않습니다' : '이 조건의 과거 발생 빈도 통계는 아직 제공하지 않습니다';
    const detail = documentRef.createElement('div');
    detail.className = 'scr-empty-detail';
    detail.title = `파이프라인 ${researchContext.pipelineVersion || 'market-evidence-pipeline.v1'}`;
    detail.textContent = evidence
      ? '자료 버전·출처·이용 권리·거래 세션 정보가 모두 맞을 때만 통계를 보여 줍니다. 지금 스크리너 값으로 대신 계산하지 않습니다.'
      : '분 단위 가격과 거래 세션 자료가 연결되면, 같은 조건이 과거에 몇 번 나타나 몇 번 맞았는지를 표본 수와 신뢰 구간으로 보여 줍니다. 지금 스크리너 값으로 확률을 대신 계산하지 않습니다.';
    detail.title += `, lineage ${researchContext.evidenceLineageVersion || EVIDENCE_LINEAGE_VERSION}`;
    message.appendChild(detail);
    panel.appendChild(message);
    return;
  }
  const query = documentRef.createElement('div');
  query.className = 'scr-evidence-query';
  // Plain words on screen; the source ids move to the hover title (sources stay off the numbers).
  query.textContent = `조건: ${evidence.queryEcho || '조건 내용 미수신'}, 마지막 관측: ${evidence.lastObservedAt ? String(evidence.lastObservedAt).slice(0, 16).replace('T', ' ') : '—'}`;
  query.title = `자료 출처 ${evidence.lineage?.sourceIds?.join(', ') || '—'}`;
  panel.appendChild(query);
  const grid = documentRef.createElement('div');
  grid.className = 'scr-evidence-grid';
  const sample = evidence.sample || {};
  // A rate over windows that are not independent (or not yet closed) is not shown as a hit rate.
  const withheld = evidence.status === 'INDEPENDENCE_UNVERIFIED';
  const ci = withheld ? null : sample.confidenceInterval;
  const metricValues = [
    ['나타난 횟수', sample.trials ?? '—'],
    ['맞은 횟수', withheld ? '—' : (sample.successes ?? '—')],
    ['맞은 비율', withheld || sample.estimate == null ? '—' : `${(sample.estimate * 100).toFixed(1)}%`],
    ['95% 범위', ci ?`${(ci.low * 100).toFixed(1)}~${(ci.high * 100).toFixed(1)}%` : '—']
  ];
  metricValues.forEach(([label, value]) => {
    const card = documentRef.createElement('div');
    card.className = 'scr-evidence-card';
    const name = documentRef.createElement('div');
    name.textContent = label;
    name.className = 'scr-evidence-label';
    const result = documentRef.createElement('strong');
    result.textContent = String(value);
    result.className = 'scr-evidence-result';
    card.append(name, result);
    grid.appendChild(card);
  });
  panel.appendChild(grid);
  const details = documentRef.createElement('div');
  details.className = 'scr-evidence-details';
  const stability = evidence.stability || {};
  const recency = evidence.recency || {};
  const distribution = evidence.distribution || {};
  // Plain Korean on screen; the pipeline identifiers (lineage status, rights/calendar ids, allowed use) go to the hover title.
  details.textContent = `앞·뒤 절반 기간의 결과가 비슷한지 ${stability.status || '—'}${stability.intervalOverlap == null ? '' : `, 두 기간의 범위 겹침 ${stability.intervalOverlap ? '예' : '아니오'}`}, 최근 나타난 횟수 ${recency.trials ?? '—'}, 최근 맞은 비율 ${recency.estimate == null ? '—' : `${(recency.estimate * 100).toFixed(1)}%`}, 맞은 경우의 결과 하위 25%/중앙/상위 25% ${[distribution.p25, distribution.median, distribution.p75].map((value) => value == null ? '—' : Number(value).toFixed(3)).join(' / ')}, 제외 ${evidence.excludedObservationCount ?? 0}건`;
  panel.appendChild(details);
  const boundary = documentRef.createElement('div');
  boundary.className = 'scr-evidence-boundary';
  boundary.textContent = `참고용 통계, ${evidence.blockedReasons?.length ? `보류 사유 ${evidence.blockedReasons.length}건` : evidence.lineage?.status === 'CURRENT_CANDIDATE' ? '자료 출처·이용 권리·거래 세션 확인됨' : '자료 출처 확인 전'}`;
  // Lineage tokens are machine metadata, not reader text ([title] becomes a visible basis card).
  boundary.dataset.aioLineage = `${evidence.lineage?.status || 'LINEAGE_UNCONFIRMED'}, 권리 ${evidence.lineage?.rightsIds?.join(', ') || '미확인'}, 캘린더 ${evidence.lineage?.calendarIds?.join(', ') || '미확인'}, ${evidence.allowedUse || 'reference-only'}${evidence.blockedReasons?.length ? `, ${evidence.blockedReasons.join(', ')}` : ''}`;
  panel.appendChild(boundary);
  const disclaimer = documentRef.createElement('div');
  disclaimer.className = 'scr-evidence-disclaimer';
  disclaimer.textContent = evidence.disclaimer || CONDITIONAL_EVIDENCE_DISCLAIMER;
  panel.appendChild(disclaimer);
}

/** The ranking reading and the validation artifacts read once per mount. */
export function createValidationController(ctx) {
  const { documentRef, root, store, page, bag, workbench, sortState, visibleLimit, columnState, selectedSymbols, compareSymbols, liveReader, watchlistReader, profileReader, onWatchlistToggle, onProfileChange, onUniverseScopeChange } = ctx;
      // The lead reading of the ranking — recomputed only when the ranked set or validation changes.
      ctx.readSignature = '';
      // v58.63 (architecture audit UI-03): the signature samples only the first five ranks, so new rows with the same top
      // five (other top-quintile trend/high data changed) kept the old reading. The store replaces the rows array on
      // every update; a different array is a different input.
      let readRowsRef = null;
      ctx.renderRead = () => {
        const sourceRows = selectScreenerState(store?.getState?.() || {})?.rows || [];
        const rows = scopedRows(sourceRows, selectedValue(documentRef, 'scr-listing-market') || 'US');
        const signature = `${selectedValue(documentRef, 'scr-listing-market')}|${root?._aioScenarioState?.status || ''}:${root?._aioScenarioState?.generatedAt || ''}|${rows.length}|${rows.slice(0, 5).map((row) => `${row?.sym}:${row?.overallRank}`).join(',')}|${(root?._aioScreenerBacktestHistory || []).length}|${(root?._aioHistory || []).length}|${Object.keys(root?._serverDataMeta?.rotationHistory?.items || {}).length}`;
        if (signature === ctx.readSignature && sourceRows === readRowsRef) return;
        ctx.readSignature = signature;
        readRowsRef = sourceRows;
        const listingMarket = selectedValue(documentRef, 'scr-listing-market') || 'US';
        const validation = documentRef.getElementById('screener-validation');
        if (validation) validation.hidden = listingMarket === 'KR';
        if (listingMarket === 'KR') {
          const host = documentRef.getElementById('screener-read');
          if (host) {
            const heading = documentRef.createElement('h2'); heading.className = 'briefing-h2'; heading.textContent = '한국 종목끼리 비교하는 순위';
            const note = documentRef.createElement('p'); note.textContent = `한국 상장 ${rows.length}종목을 독립 비교합니다. 팩터 비중·데이터 범위는 아래에 표시하며 미국 업종 회전과 과거 검증을 이 순위의 근거로 섞지 않습니다.`;
            host.replaceChildren(heading, note);
          }
          // The KR ranking also continues somewhere — the Korean themes it sits in and its first name
          // (the table-lead sync below re-points the ticker link to the filtered table's first row).
          const ranked = rows.filter((row) => finite(row?.overallRank) != null).sort((a, b) => a.overallRank - b.overallRank); // the overall order
          const lead = ranked[0] || null;
          renderNextSteps(documentRef, documentRef.getElementById('screener-next'), [
            { route: 'themes', label: '한국 테마', why: '상위권 한국 종목이 몰린 테마가 확정 종가 기준으로 어떻게 움직였는지', ctx: { anchor: 'kr-integrated-themes' } },
            ...(lead ? [{ action: 'showTicker', arg: lead.sym, route: 'ticker', label: `순위 맨 앞 ${lead.sym}`, why: `${lead.name || lead.sym} — 한국 순위 맨 앞 종목을 개요·차트·재무로 확인(검증 전이라 후보로 읽음)` }] : [])
          ]);
          reapplyScreenerNextLead(documentRef);
        } else {
          const next = documentRef.getElementById('screener-next'); if (next) next.hidden = false;
          renderScreenerRead({ documentRef, root, rows: withThemeStages(root, rows) });
        }
      };
      // 2026-10-14 audit #5: theme stage rows for the reading's "상위권의 테마 단계" (nothing renders until status is ok).
      // The table's 테마 단계 column reads the same state, so the table redraws too.
      refreshSharedArtifact(root, SCENARIO_STATE).then(({ changed }) => { if (changed && ctx.mountActive) { ctx.readSignature = ''; ctx.renderRead(); ctx.renderNow(); } }).catch(() => {});
      // post-hoc validation of the default ranking (small daily artifacts, read once per mount).
      renderScreenerValidation({ documentRef, root });
      {
        const fetchFn = root?.fetch || globalThis.fetch;
        if (typeof fetchFn === 'function') {
          Promise.all([
            loadArtifact(root, 'backtest-history.json').catch(() => null),
            loadArtifact(root, 'model-validation-status.json').catch(() => null),
            loadArtifact(root, 'factor-backtest-longrun.json').catch(() => null),
            loadArtifact(root, 'screener-candidate-archive.json').catch(() => null),
            // 개편 v2 (3c/5h): the validation gate's status and blockers drive the banner before the table.
            loadArtifact(root, 'screener-validation-gate.json').catch(() => null)
          ]).then(([history, status, longrun, candidates, gate]) => {
            if (gate && typeof gate === 'object') root._aioScreenerValidationGate = gate;
            if (candidates && typeof candidates === 'object') root._aioCandidateArchive = candidates; // Forward candidate record
            if (Array.isArray(history)) root._aioScreenerBacktestHistory = history;
            if (status && typeof status === 'object') root._aioModelValidationStatus = status;
            if (longrun && typeof longrun === 'object') root._aioFactorLongrun = longrun; // 10-year study shown with its limits
            if (ctx.mountActive) {
              renderScreenerValidation({ documentRef, root }); ctx.readSignature = ''; ctx.renderRead();
              // The 10-year study and the candidate record arrive after the first render of the 검증 view.
              const latest = selectScreenerState(store?.getState?.() || {});
              renderBacktest(documentRef, { ...latest?.metadata, populationRanking: latest?.metadata?.ranking || null, selectionMarket: selectedValue(documentRef, 'scr-listing-market') || 'US', ranking: marketRankingMetadata(latest?.metadata, selectedValue(documentRef, 'scr-listing-market') || 'US') }, root, scopedRows(latest?.rows || [], selectedValue(documentRef, 'scr-listing-market') || 'US'));
              renderValidationState(documentRef, root, latest?.metadata, selectedValue(documentRef, 'scr-listing-market') || 'US');
            }
          });
        }
      }
}
