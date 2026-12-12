// P1419 (open-source comparison: xang1234 "Backtest" page validates published picks): how the
// screener's ranking has done after the fact. Source: public-data/backtest-history.json — each daily
// record re-runs the past rebalances of model-fingerprint.js BACKTEST_REBALANCE_OFFSETS (21-session hold) and reports the top
// quintile minus bottom quintile forward return (net of the modelled cost) and how often the top
// quintile won. The predictive-validity status (public-data/model-validation-status.json) is shown
// with it: a present-day universe means survivorship bias, so this is accountability, not proof.
import { createTrendChart } from './trend-chart.js';
import { modelIdentityRead } from '../../domain/screener/model-fingerprint.js';
import { marketIcRows } from '../../domain/screener/validation-records.js';
import { kindFold } from './indicator-face.js';
import { el } from './dom.js';
import { signedBar, signedScale } from './signed-bar.js';
import { signedText, thresholdText, readNumber } from '../../domain/shared/number.js';
import { VALIDATION_MIN_REBALANCES, VALIDATION_MIN_ABS_T, meanTStat, summarizeValidation, costStressRead, partialModelText, uncoveredText } from '../../domain/screener/validation-summary.js';

export { VALIDATION_MIN_REBALANCES, VALIDATION_MIN_ABS_T, meanTStat, summarizeValidation };
const pct = (value, digits = 2) => (value == null || !Number.isFinite(Number(value)) ? '—' : signedText(Number(value), digits, '%'));

// This block used to sit above the results table with its own verdict, spread, IC, sample and survivorship
// notes — the same back-test the 과거 검증 tab reports in full (renderBacktest in src/ui/pages/screener.js: verdict,
// per-factor IC, gross/net spread, sample, 10-year study, forward record). It now lives inside that tab and adds
// only what the tab lacks: the same-model history curve and the |t| decision rule.
export function renderScreenerValidation({ documentRef: doc, root }) {
  const host = doc?.getElementById('screener-validation');
  if (!host) return null;
  const summary = summarizeValidation(root?._aioScreenerBacktestHistory || [], root?._aioModelValidationStatus || null, root?._aioRankingWeights || null);
  host.replaceChildren(el(doc, 'h3', '날마다 다시 계산한 검증의 추이', 'stock-read-vis-title'));
  if (!summary.available) {
    host.append(el(doc, 'p', '사후 검증 기록 수신 대기', 'theme-strength-basis'));
  } else {
    if (!summary.modelMatch && summary.modelIdentity?.priceSubmodel) host.append(el(doc, 'p', `이 기록은 ${partialModelText(summary.modelIdentity)}입니다. 지금 순위 전체의 검증으로 읽지 않습니다.`, 'theme-strength-basis'));
    else if (!summary.modelMatch) host.append(el(doc, 'p', '이 기록은 지금 화면의 순위와 가중치·계산 방식이 다른 이전 모델로 계산되어, 지금 순위의 검증으로 읽지 않습니다.', 'theme-strength-basis'));
    if (summary.series.length >= 2) host.append(createTrendChart(doc, { series: summary.series, refLines: [0], format: (value) => `${value.toFixed(1)}%`, label: `상위−하위 20% 수익률 차이(비용 반영, 같은 모델 기록만, ${summary.seriesBasis === 'session' ? '날짜는 계산에 쓴 마지막 거래일' : '날짜는 계산을 돌린 날'}, 이웃한 날은 같은 시점들을 하루 밀어 다시 계산해 서로 겹침)` }));
    else host.append(el(doc, 'p', `같은 모델로 계산된 기록이 ${summary.sameModelRecords}개뿐이라 추이 그림은 기록이 쌓인 뒤 표시합니다.`, 'theme-strength-basis'));
    host.append(el(doc, 'p', summary.distinguishable
      ? `최근 기록 ${summary.date}, 상위−하위 20% ${pct(summary.spreadNet)} — ${summary.rebalances}회 표본에서 우연의 범위(|t| ${VALIDATION_MIN_ABS_T})를 넘은 차이입니다.`
      : `최근 기록 ${summary.date}, ${summary.undecided} — 앞섬·뒤처짐 판정은 기록이 ${VALIDATION_MIN_REBALANCES}회 이상 쌓이고 차이가 우연의 범위(|t| ${VALIDATION_MIN_ABS_T})를 넘을 때 합니다.`, 'theme-strength-basis'));
  }
  host.dataset.aioScreenerValidationRenderer = 'native';
  return summary;
}

// 개편 v2 (3c/5h): one reading of the validation state for the banner before the table and the 사후 검증 summary.
// Sources: public-data/screener-validation-gate.json (gate status and blockers), the screener artifact's backtest
// (net top-minus-bottom spread, net hit rate, per-rebalance IC) and the |t| decision rule above. A sign is never read
// as a finding below 12 rebalances or |t| < 2 ('판단 불가'), and the tiles stay neutral until it is.
const GATE_BLOCKER_WORDS = Object.freeze({
  pointInTimeUniverse: '과거 시점의 종목 구성',
  delistingAndCorporateAction: '상장폐지·기업 행위 처리',
  filingAvailableDate: '공시 공개일',
  turnoverModeled: '회전율',
  transactionCostsModeled: '거래비용',
  liquidityCapacityModeled: '유동성·체결 용량',
  liveBacktestParity: '실제 순위와 검증 정의의 일치'
});
const signedPp = (value, digits = 2) => signedText(value, digits, '%p');
const costWords = (stress) => `비용 두 배${stress.costBps != null ? `(편도 ${stress.costBps / 100}%)` : ''}`;
// The doubled-cost line: its own sample and period, and a lead or a loss only when that series passes the same |t| rule.
const costStressText = (stress) => `${costWords(stress)}면 ${stress.from}~${stress.to} ${stress.samples}회 시점 평균 ${signedPp(stress.mean)}, 상위가 앞선 것 ${stress.wins}회${stress.distinguishable ? (stress.leads ? ' — 앞섬 유지' : ' — 앞서지 못함') : ', 판단 불가'}`;

export function readValidationState({ metadata = null, root = null, listingMarket = 'US' } = {}) {
  const gate = root?._aioScreenerValidationGate || null;
  const gateChip = !gate ? '검증 상태 없음' : gate.status === 'BLOCKED' ? '검증 요건 미충족' : null;
  const blockers = (Array.isArray(gate?.blockers) ? gate.blockers : []).map((key) => GATE_BLOCKER_WORDS[key] || key);
  // The gate is judged from the long-run study; its date is the study's, not the day the judgement was recomputed.
  const day = (value) => (value ? String(value).slice(0, 10) : null);
  const base = { gate, gateChip, blockers, gateObservedAt: day(gate?.observedAt), gateEvidenceAt: day(gate?.evidenceGeneratedAt) };
  if (listingMarket === 'KR') {
    // A record that measured Korean rows alone carries their IC only; the spread and the win count stay pooled.
    const krIc = marketIcRows(metadata?.backtest).some((row) => row.market === 'KR');
    return { ...base, state: 'kr', chips: [gateChip, '판단 불가'].filter(Boolean), sentence: `한국 순위는 ${krIc ? '한국 종목만의 IC 기록뿐이라' : '아직 사후 검증 기록이 없어'} 판단 불가입니다 — 미국 검증을 한국 순위의 근거로 쓰지 않습니다.` };
  }
  const backtest = metadata?.backtest || null;
  const dates = Array.isArray(backtest?.rebalanceDates) ? backtest.rebalanceDates : [];
  const samples = readNumber(backtest?.rebalancesCounted) ?? (dates.length || null);
  const net = readNumber(backtest?.quantileSpreadNet);
  if (!backtest || samples == null || net == null) {
    return { ...base, state: 'none', chips: [gateChip, '판단 불가'].filter(Boolean), sentence: `사후 검증 기록을 받지 못해 판단 불가입니다.` };
  }
  const netRate = readNumber(backtest.netHitRate);
  const rate = netRate ?? readNumber(backtest.hitRate);
  const wins = rate == null ? null : Math.round(rate / 100 * samples);
  // Review fix: t comes only from the record that supplies the sample count (the screener artifact's backtest); without it
  // the sample cannot decide.
  const icT = readNumber(backtest.ic?.compositeT);
  // Three facts, never one "일치": the exact full model, the price-factor submodel at the same relative weights, and the
  // sample/trading convention. modelMatch is the first only.
  const modelIdentity = modelIdentityRead({ fingerprint: backtest.modelFingerprint ?? null, liveWeights: metadata?.ranking?.appliedFactorWeights, backtest });
  const modelMatch = modelIdentity.exactFull;
  // The ranking is one model per market, so the per-date IC shown for US rows is the US-only series when the record
  // carries it; an older record has only the series pooled over US and Korean rows, and says so.
  const marketIc = Array.isArray(backtest.icByMarket?.US?.icByDate?.composite) && Array.isArray(backtest.icByMarket.US.dates) ? backtest.icByMarket.US : null;
  const icByDate = marketIc ? marketIc.icByDate.composite : Array.isArray(backtest.icByDate?.composite) ? backtest.icByDate.composite : [];
  // The producer names the dates its composite IC values belong to (a date with too few rows is skipped);
  // records before that keep the old positional reading only when the counts match.
  const icDates = marketIc ? marketIc.dates
    : Array.isArray(backtest.icCompositeDates) && backtest.icCompositeDates.length === icByDate.length ? backtest.icCompositeDates
      : icByDate.length === dates.length ? dates : [];
  // One top-minus-bottom reading per rebalance (percent, gross; net = after the modelled turnover cost).
  const byDate = (key) => (Array.isArray(backtest[key]) ? backtest[key] : []);
  const spreadPoints = (Array.isArray(backtest.spreadDates) ? backtest.spreadDates : []).map((date, index) => ({
    date,
    gross: readNumber(byDate('quantileSpreadByDate')[index]),
    net: readNumber(byDate('quantileSpreadNetByDate')[index]),
    top: readNumber(byDate('topQuintileMeanByDate')[index]),
    bottom: readNumber(byDate('bottomQuintileMeanByDate')[index]),
    cost: readNumber(byDate('transactionCostByDate')[index])
  })).filter((point) => point.gross != null && point.top != null && point.bottom != null);
  const spreadNets = spreadPoints.map((point) => point.net).filter((value) => value != null);
  const tStat = meanTStat(spreadNets);
  const distinguishable = spreadNets.length >= VALIDATION_MIN_REBALANCES && tStat != null && Math.abs(tStat) >= VALIDATION_MIN_ABS_T;
  const costStress = costStressRead(spreadPoints, { costBps: backtest.executionModel?.transactionCostBps });
  const sentence = [
    modelMatch ? null : modelIdentity.priceSubmodel ? `${partialModelText(modelIdentity)}입니다.` : '지금 가중치와 다른 모델로 계산된 기록입니다.',
    `과거 ${samples}회 시점 중 상위 20%가 하위 20%보다 앞선 것은 ${wins == null ? '—' : `${wins}회`}, 두 묶음의 평균 수익 차이는 ${signedPp(net)}(비용 반영)입니다.`,
    costStress ? `${costStressText(costStress)}.` : null,
    distinguishable ? null : `표본 ${samples}회로는 우연과 구별되지 않아 판단 불가입니다.`
  ].filter(Boolean).join(' ');
  return {
    ...base,
    state: distinguishable ? (net > 0 ? 'favorable' : 'burden') : 'undecided',
    chips: [gateChip, distinguishable ? null : '판단 불가'].filter(Boolean),
    sentence,
    samples, net, wins, winsBasis: netRate != null ? '비용 후' : '비용 전', tStat, icT, distinguishable, modelMatch, modelIdentity, costStress,
    fwdDays: readNumber(backtest.fwdDays) ?? 21,
    asOf: backtest.asOf ? String(backtest.asOf).slice(0, 10) : null,
    icScope: marketIc ? '미국 종목만' : '미국·한국 합산',
    points: icDates.map((date, index) => ({ date, ic: readNumber(icByDate[index]) })).filter((point) => point.ic != null),
    spreadPoints
  };
}

// The 사후 검증 view's first line: what the record says about the ranking, in plain words, before the tiles that prove it.
export function validationConclusion(read) {
  if (!read) return null;
  if (read.samples == null || read.state === 'kr' || read.state === 'none') return read.sentence;
  // The head (DESIGN §6.1-1): two sentences, two figures at most — what the record says, then what it means for using the
  // candidate list. The tiles below carry the record's numbers.
  // Every sentence is a measured past count on the re-ranked study, never "a higher rank rises more": the gate holds the
  // ranking to a current comparison.
  const use = '후보 목록은 차트와 재무로 하나씩 확인할 출발점으로 씁니다.';
  const partial = read.modelMatch === false && read.modelIdentity?.priceSubmodel;
  if (read.modelMatch === false && !partial) return `아래 성적은 지금 순위와 다른 계산 방식의 기록입니다. 지금 순위의 성적으로 읽지 않고, ${use}`;
  // Two sentences: the measured record (short enough for a head), then what the record covers and the use. What the
  // study leaves out in full is the identity line's job.
  const count = read.wins == null ? `과거 ${read.samples}번 다시 계산했지만` : `순위 상위 묶음이 과거 ${read.samples}번 중 ${read.wins}번 앞섰지만`;
  const measured = !read.distinguishable ? `${count}, 우연과 구별되지 않습니다.`
    : `순위 상위 묶음이 과거 ${read.samples}번 평균 ${read.state === 'favorable' ? `${signedPp(read.net)} 앞섰습니다` : `${Math.abs(read.net).toFixed(2)}%p 뒤졌습니다`}.`;
  if (partial) return `${measured} 가격 요인만 다시 계산한 기록이어서, ${use}`;
  return `${measured} ${use}`;
}

const CONVENTION_GAP_WORDS = Object.freeze({
  'pooled-markets': '미국·한국을 합친 표본',
  'retrospective-universe': '지금 종목 구성을 과거에 적용',
  'scenario-cost': '거래비용은 가정값',
  'population-policy': '시장 구분 방식이 다름'
});
/** How far the record is the ranking on screen: the full model, the price-factor part, the sample and trading terms.
 *  A partial match never reads as plain 일치. */
export function modelIdentityText(identity) {
  if (!identity) return null;
  const left = uncoveredText(identity);
  const model = identity.exactFull ? '이 기록은 지금 순위와 같은 모델로 계산했습니다.'
    : identity.priceSubmodel ? `이 기록은 지금 순위 중 가격 요인만 같은 가중으로 다시 계산했습니다${left ? `. ${left}는 들어 있지 않습니다` : ''}.`
      : '이 기록은 지금 순위와 가중치가 다른 모델로 계산했습니다.';
  const gaps = identity.conventionGaps || [];
  const terms = identity.convention ? '' : !gaps.length ? ' 표본·거래 방식은 확인하지 못했습니다.' : ` 표본·거래 방식도 다릅니다: ${gaps.map((gap) => CONVENTION_GAP_WORDS[gap] || gap).join(', ')}.`;
  return `${model}${terms}`;
}

// The t printed beside the |t| line it was judged on: 1.996 never reads "t 2.00" beside 판단 불가.
const tText = (t) => thresholdText(t, [-VALIDATION_MIN_ABS_T, VALIDATION_MIN_ABS_T], { digits: 2 });

export function renderValidationHero({ documentRef: doc, read }) {
  const host = doc?.getElementById('scr-validation-hero');
  if (!host || !read) return;
  const tile = (label, value, sub, className = '') => {
    const node = el(doc, 'div', null, `sx-card sx-card--tile scr-vh-tile ${className}`.trim());
    node.append(el(doc, 'span', label, 'scr-vh-label'), el(doc, 'strong', value, 'sx-kpi scr-vh-value'), el(doc, 'span', sub, 'sx-meta'));
    return node;
  };
  const parts = [];
  if (read.samples != null) {
    const half = read.samples / 2;
    const kpis = el(doc, 'div', null, 'sx-grid sx-grid--3 scr-vh-kpis');
    kpis.append(
      tile('상위 − 하위 평균', signedPp(read.net), `비용 반영, ${read.fwdDays}거래일 뒤, 같은 비중`, read.distinguishable ? `is-${read.state}` : ''),
      tile('상위가 앞선 횟수', read.wins == null ? '—' : `${read.wins} / ${read.samples}`, read.wins == null ? '기록 없음' : `${read.winsBasis}, 동전 던지기 기댓값 ${Number.isInteger(half) ? half : half.toFixed(1)}회${read.wins < half ? '보다 적음' : read.wins > half ? '보다 많음' : '와 같음'}`),
      tile('우연과 구별되나', read.distinguishable ? '구별됨' : '아직 구별 안 됨', `검증 ${read.samples}회, 차이의 뚜렷함 ${read.tStat != null ? tText(read.tStat) : '계산 전'}(t값), ${VALIDATION_MIN_REBALANCES}회 이상이고 뚜렷함 ±${VALIDATION_MIN_ABS_T}를 넘으면 구별`)
    );
    // The principles article's cost test on the same per-rebalance record; without per-date costs there is no tile.
    const stress = read.costStress;
    if (stress) kpis.append(tile(costWords(stress), signedPp(stress.mean),
      `${stress.from}~${stress.to} ${stress.samples}회 중 상위가 앞선 것 ${stress.wins}회, ${stress.distinguishable ? (stress.leads ? '앞섬 유지' : '앞서지 못함') : '판단 불가'}`,
      stress.distinguishable ? `is-${stress.leads ? 'favorable' : 'burden'}` : ''));
    parts.push(kpis);
  } else {
    const card = el(doc, 'div', null, 'sx-card scr-vh-empty');
    card.append(el(doc, 'span', read.chips.join(', '), 'sx-chip sx-chip--sm sx-chip--warn'), el(doc, 'p', read.sentence, 'sx-lede'));
    parts.push(card);
  }
  // v58.56 (#6, design 5h): the per-date card is the top-minus-bottom spread — what the ranking's top fifth did against its
  // bottom fifth at each past rebalance. The IC (a rank correlation) stays below it in a fold.
  if (read.samples != null || read.points?.length) {
    const card = el(doc, 'div', null, 'sx-card scr-vh-dates');
    const head = el(doc, 'div', null, 'sx-card__head');
    head.append(el(doc, 'h3', '시점별 상위 20% − 하위 20%', 'sx-card__title'), el(doc, 'span', `${read.fwdDays}거래일 뒤 수익률, 같은 비중, 비용 전`, 'sx-card__meta'));
    card.append(head);
    const spread = read.spreadPoints || [];
    if (spread.length) {
      const max = signedScale(spread.map((point) => point.gross), 0.5);
      for (const point of spread) {
        const up = point.gross >= 0;
        const line = el(doc, 'div', null, 'scr-vh-row scr-vh-spread-row');
        line.title = `상위 20% 평균 ${pct(point.top)} − 하위 20% 평균 ${pct(point.bottom)} = ${signedPp(point.gross)}${point.net != null ? `, 거래비용(회전율 기준 ${point.cost != null ? `${point.cost.toFixed(2)}%` : '—'}) 반영 ${signedPp(point.net)}` : ''}`;
        // The shared two-sided bar; a spread is a verdict on the model (양호 green, 부담 amber).
        const track = signedBar(doc, point.gross, max, { tone: 'verdict', digits: 2, trackClass: 'scr-vh-track' });
        const legs = el(doc, 'span', null, 'scr-vh-legs');
        legs.append(el(doc, 'span', `상위 ${pct(point.top)}`), el(doc, 'span', `하위 ${pct(point.bottom)}`));
        line.append(el(doc, 'span', point.date, 'scr-vh-date'), track, legs, el(doc, 'span', signedPp(point.gross), `scr-vh-ic ${up ? 'scr-tone-up' : 'scr-tone-burden'}`));
        card.append(line);
      }
      card.append(el(doc, 'p', `막대 = 그 시점 상위 20% 평균 − 하위 20% 평균(비용 전). 위의 평균 ${signedPp(read.net)}은 시점마다 바뀐 종목만큼의 거래비용을 뺀 값입니다.`, 'sx-meta scr-vh-note'));
    } else {
      // Records written before the per-date arrays carry only the average; the next screener refresh adds the dates.
      card.append(el(doc, 'p', `시점별 상위·하위 평균은 다음 스크리너 갱신부터 표시됩니다 — 지금 받은 기록${read.asOf ? `(${read.asOf})` : ''}에는 ${read.samples ?? '—'}회 평균만 있습니다.`, 'sx-meta scr-vh-note'));
    }
    if (read.points?.length) {
      const fold = el(doc, 'details', null, 'sx-disclosure scr-vh-ic-fold');
      // Open while the per-date spreads have not arrived (the IC is then the only per-date reading); a re-render keeps the reader's choice.
      const previous = host.querySelector('.scr-vh-ic-fold');
      if (previous?.dataset.userToggled) fold.dataset.userToggled = '1';
      fold.open = previous?.dataset.userToggled ? previous.open : !spread.length;
      const summary = el(doc, 'summary', null);
      summary.append(el(doc, 'span', '시점별 종합 IC', 'scr-vh-ic-title'), el(doc, 'span', `${read.icScope}, 순위와 ${read.fwdDays}거래일 뒤 수익률의 순위상관, 0 = 관계 없음`, 'sx-meta'));
      summary.addEventListener('click', () => { fold.dataset.userToggled = '1'; });
      fold.append(summary);
      const body = el(doc, 'div', null, 'scr-vh-ic-body');
      const maxIc = signedScale(read.points.map((point) => point.ic), 0.1);
      for (const point of read.points) {
        const line = el(doc, 'div', null, 'scr-vh-row');
        const track = signedBar(doc, point.ic, maxIc, { tone: 'verdict', digits: 3, trackClass: 'scr-vh-track' });
        line.append(el(doc, 'span', point.date, 'scr-vh-date'), track, el(doc, 'span', signedText(point.ic, 3), `scr-vh-ic ${point.ic >= 0 ? 'scr-tone-up' : 'scr-tone-burden'}`));
        body.append(line);
      }
      fold.append(body);
      card.append(fold);
    }
    parts.push(card);
  }
  //  the gate state is the face; why the check comes first (IC, the t 3 proposal, this screen's
  // rule) and its references are the method fold.
  if (read.gateChip) parts.push(el(doc, 'p', read.gate ? `검증 게이트 ${read.gateChip}${read.blockers.length ? ` — 아직 확인되지 않은 항목: ${read.blockers.join(', ')}` : ''}${read.gateEvidenceAt ? ` (근거 연구 ${read.gateEvidenceAt}, 현재 살아남은 대형주 표본${read.gateObservedAt ? `; 판정 ${read.gateObservedAt}` : ''})` : read.gateObservedAt ? ` (${read.gateObservedAt} 기준)` : ''}.` : '검증 게이트 파일을 받지 못했습니다 — 없음.', 'scr-vh-gate'));
  const identityLine = modelIdentityText(read.modelIdentity);
  if (identityLine) parts.push(el(doc, 'p', identityLine, 'scr-vh-gate scr-vh-identity'));
  const rule = `이 화면은 ${VALIDATION_MIN_REBALANCES}회 이상·|t| ${VALIDATION_MIN_ABS_T} 이상에서 앞섬·뒤처짐을 판단합니다(학술 제안인 t 3보다 느슨한 기준).`;
  const undecided = read.samples != null && !read.distinguishable
    ? ` 표본 ${read.samples}회${read.tStat == null ? '(t 미계산)' : `(t ${tText(read.tStat)})`}로는 이 기준에 못 미쳐, 순위는 계속 후보 목록으로 표시합니다.` : '';
  const evidence = el(doc, 'div', null, 'sx-evidence scr-vh-evidence');
  evidence.append(el(doc, 'span', '근거, Grinold(1989) 기본 법칙, Harvey·Liu·Zhu(2016) …and the Cross-Section of Expected Returns'), el(doc, 'span', `데이터, 스크리너 결과 사후 검증${read.asOf ? ` ${read.asOf}` : ''}`), el(doc, 'span', `상태, ${read.chips.join(', ') || '기록 있음'}`));
  const principle = kindFold(doc, 'method', '왜 검증을 먼저 보여주나', [
    el(doc, 'p', `요인 점수의 예측력은 정보 계수(IC) — 점수 순위와 이후 수익률 순위의 상관 — 로 잽니다. 학술 연구에서도 '발견된' 요인 상당수가 데이터 마이닝의 산물일 수 있어, 새 요인에는 t 값 3 이상을 요구해야 한다는 제안이 있습니다. ${rule}${undecided}`, 'sx-disclosure__text'),
    evidence]);
  principle.classList.add('scr-vh-principle');
  // Round 14-5 follow-up: the tiles, the per-date card and the gate line are one 검증 결과 block under its heading, then
  // the method fold — one block where three stood.
  const result = el(doc, 'div', null, 'scr-vh-result');
  const conclusion = validationConclusion(read);
  const lead = conclusion ? el(doc, 'p', conclusion, 'sx-lede scr-vh-conclusion') : null;
  if (lead) lead.dataset.headline = ''; // 스크리너 › 사후 검증's head sentence (DESIGN §6.1-1)
  result.append(el(doc, 'h3', '검증 결과', 'sx-card__title scr-vh-result-title'), ...(lead ? [lead] : []), ...parts);
  host.replaceChildren(result, principle);
  host.dataset.validationState = read.state;
}
