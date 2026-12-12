// Rank and validation semantics (validation audit 105, final handoff priority 2, queue row 34). Six facts:
//   1. a stored study is compared with the live ranking as three separate facts (exact full model, price-factor
//      submodel at the same relative weights, sample/trading convention); a partial match never reads as plain 일치;
//   2. the forward record's empty state says the whole archive, earlier models' outcomes and the latest model's days
//      apart, with the first outcome's date from the market calendars;
//   3. non-overlapping evidence is chosen per market from each market's own window, the pooled figure from entries
//      non-overlapping in both;
//   4. standing invariant: every trader profile × US/KR on the repo's public data, checked by a reference computation
//      written here (weights shown = applied, missing factors and ties as explained, the percentile population, the
//      default order is market cap and never the rank);
//   5. the validation wording states measured counts, never "a higher rank rises more";
//   6. the row's reason word names the comparison (within the sector) and momentum's 12-1 window.
import { readFileSync } from 'node:fs';
import path from 'node:path';

export default async function run({ root, load, fail }) {
  const ok = (cond, label, detail = '') => { if (!cond) fail(`${label}${detail ? ` (${detail})` : ''}`); };
  const section = async (id, fn) => { try { await fn(); } catch (error) { fail(`v61.04 rank-validation section ${id} threw: ${error.stack || error.message}`); } };
  const { MODEL_DEFAULT_WEIGHTS } = await load('src/domain/screener/factor-weights.js');
  const fp = await load('src/domain/screener/model-fingerprint.js');
  const sv = await load('src/ui/components/screener-validation.js');
  const { createFakeDocument } = await load('scripts/lib/fake-dom.mjs');

  // A study record over the four price factors at the default model's relative weights, pooled over both markets.
  const studyFingerprint = fp.buildScreenerModelFingerprint();
  const study = {
    modelFingerprint: studyFingerprint, rebalancesCounted: 11, quantileSpreadNet: 0.05, netHitRate: 45.5, n: 1149,
    icBasis: 'pooled-markets', universePolicy: { pointInTimeStatus: 'BLOCKED' }, executionModel: { status: 'scenario-only-not-live-execution', transactionCostBps: 20 },
    spreadDates: [], ic: { composite: 0.02 }
  };
  const sixFactor = { ...MODEL_DEFAULT_WEIGHTS };
  const priceOnly = { momentum: 1 / 3, trend: 1 / 6, lowvol: 1 / 3, kalman: 1 / 6 };

  // 1. Model identity as three facts.
  await section('1', async () => {
    const weightTotal = Object.values(sixFactor).reduce((sum, value) => sum + value, 0);
    const outside = (sixFactor.value + sixFactor.quality) / weightTotal;
    const partial = fp.modelIdentityRead({ fingerprint: studyFingerprint, liveWeights: sixFactor, backtest: study });
    ok(partial.exactFull === false && partial.priceSubmodel === true, 'v61.04 a four-price-factor study against the six-factor live model: submodel match, not the full model', JSON.stringify(partial));
    ok(Math.abs(partial.uncoveredShare - outside) < 1e-9 && partial.excluded.join() === 'value,quality', 'v61.04 the live weight the study does not cover is the value+quality share', JSON.stringify(partial));
    ok(partial.convention === false && partial.conventionGaps.includes('pooled-markets') && partial.conventionGaps.includes('retrospective-universe'), 'v61.04 a pooled, present-universe study does not match the per-market ranking convention', JSON.stringify(partial.conventionGaps));
    const exact = fp.modelIdentityRead({ fingerprint: studyFingerprint, liveWeights: priceOnly, backtest: study });
    ok(exact.exactFull === true && exact.priceSubmodel === true && exact.uncoveredShare === 0, 'v61.04 a price-only live model at the same weights is the exact full model', JSON.stringify(exact));
    const other = fp.modelIdentityRead({ fingerprint: studyFingerprint, liveWeights: { momentum: 0.6, trend: 0.1, lowvol: 0.1, kalman: 0.2 }, backtest: study });
    ok(other.exactFull === false && other.priceSubmodel === false, 'v61.04 other relative weights match neither fact');
    // The screen's reading of the same record: modelMatch is the full model only, and the line states each fact.
    const read = sv.readValidationState({ metadata: { backtest: study, ranking: { appliedFactorWeights: sixFactor } }, root: { _aioScreenerValidationGate: { status: 'BLOCKED', blockers: [] } } });
    ok(read.modelMatch === false && read.modelIdentity?.priceSubmodel === true, 'v61.04 readValidationState does not call a price-submodel study a model match', JSON.stringify({ modelMatch: read.modelMatch }));
    const line = sv.modelIdentityText(read.modelIdentity);
    ok(/가격 요인만 같은 가중/.test(line) && line.includes(`${Math.round(outside * 100)}%`) && /들어 있지 않습니다/.test(line) && /표본·거래 방식도 다릅니다/.test(line) && !/일치/.test(line), 'v61.04 the identity line states the three facts and the uncovered share', line);
    const conclusion = sv.validationConclusion(read);
    ok(/가격 요인만/.test(conclusion) && !/일치/.test(conclusion), 'v61.04 the head says the study covers the price factors only, never 일치', conclusion);
    const doc = createFakeDocument();
    sv.renderValidationHero({ documentRef: doc, read });
    const hero = doc.getElementById('scr-validation-hero').textContent;
    ok(hero.includes(line) && !/(^|[^\S])일치/.test(hero.replace(line, '')), 'v61.04 the 사후 검증 hero carries the identity line', hero.slice(0, 200));
    const summary = sv.summarizeValidation([{ date: '2026-12-01', n: 1149, dates: 11, quantileSpreadNet: 0.05, netHitRate: 45.5, modelFingerprint: studyFingerprint }], { status: 'BLOCKED' }, sixFactor);
    ok(summary.modelMatch === false && summary.modelIdentity.priceSubmodel === true && /가격 요인/.test(summary.verdict), 'v61.04 the screener-read summary keeps the same split', summary.verdict);
    const { buildScreenerRead } = await load('src/domain/screener/screener-read.js');
    const rows = Array.from({ length: 25 }, (_, index) => ({ sym: `R${index}`, sector: 'Technology', overallRank: index + 1, pctSma50: 5, adrPct: 2, ret5d: 1, factorScores: { trend: 70 } }));
    const trust = buildScreenerRead({ rows, validation: summary }).points.find((point) => point.id === 'trust');
    ok(trust && /가격 요인/.test(trust.text) && !/지문 불일치/.test(trust.text), 'v61.04 the screener reading names the price-factor scope, not a different model', trust?.text);
  });

  // 2. The forward record's three scopes and the calendar date of the latest model's first outcome.
  await section('2', async () => {
    const { summarizeCandidateArchive } = await load('src/domain/screener/candidate-record.js');
    const { MARKET_CALENDAR_REGISTRY } = await load('src/domain/market/session/market-calendar.js');
    const old = (date, kr) => ({ date, sessionDates: { US: date, KR: kr }, identity: 'old', outcome: { forwardDate: date, spreadPct: 1, topVsUniversePct: 1 } });
    const fresh = (date, kr) => ({ date, sessionDates: { US: date, KR: kr }, identity: 'new', outcome: null });
    const archive = { entries: [old('2026-10-05', '2026-10-06'), old('2026-10-06', '2026-10-07'), old('2026-10-07', '2026-10-08'),
      fresh('2026-11-18', '2026-11-19'), fresh('2026-11-19', '2026-11-19'), fresh('2026-11-20', '2026-11-23'), fresh('2026-12-11', '2026-12-11')] };
    const summary = summarizeCandidateArchive(archive);
    // Reference: walk the registered holidays and weekends here.
    const nthSession = (start, n, key) => {
      let cursor = Date.parse(`${start}T12:00:00Z`); let count = 0;
      while (count < n) {
        cursor += 86400000;
        const day = new Date(cursor).toISOString().slice(0, 10);
        const weekday = new Date(cursor).getUTCDay();
        if (weekday && weekday !== 6 && !MARKET_CALENDAR_REGISTRY[key][day.slice(0, 4)].holidays.includes(day)) count += 1;
      }
      return new Date(cursor).toISOString().slice(0, 10);
    };
    const due = [nthSession('2026-11-18', 21, 'NYSE'), nthSession('2026-11-19', 21, 'KRX')].sort().pop();
    ok(summary.recorded === 7 && summary.previousModelMeasured === 3 && summary.sameModelRecorded === 4 && summary.measured === 0 && summary.sameModelFirstDate === '2026-11-18', 'v61.04 the summary holds the three scopes apart', JSON.stringify(summary));
    ok(summary.firstOutcome?.date === due, 'v61.04 the first outcome date comes from the market calendars', `${summary.firstOutcome?.date} vs ${due}`);
    const { renderBacktest } = await load('src/ui/pages/screener/validation-tab.js');
    const doc = createFakeDocument();
    renderBacktest(doc, { backtest: study, ranking: { appliedFactorWeights: sixFactor }, populationRanking: null }, { _aioCandidateArchive: archive }, []);
    const text = doc.getElementById('screener-backtest-panel').textContent;
    ok(text.includes('전체 7일') && text.includes('이전 모델 결과 3건') && text.includes('지금 모델 4일') && text.includes('결과 0') && text.includes(due) && !/약 한 달/.test(text), 'v61.04 the empty state says the three scopes apart and the calendar date', text.slice(text.indexOf('실제 순위 기록'), text.indexOf('실제 순위 기록') + 260));
    ok(text.includes(sv.modelIdentityText(fp.modelIdentityRead({ fingerprint: studyFingerprint, liveWeights: sixFactor, backtest: study }))), 'v61.04 the 과거 검증 table states the identity facts');
  });

  // 3. Non-overlap per market; the producer records each market's window.
  await section('3', async () => {
    const { independentEvidence } = await load('src/domain/screener/candidate-record.js');
    const entry = (date, kr, usTo, krTo, icUS, icKR) => ({ date, sessionDates: { US: date, KR: kr }, outcome: { forwardDate: usTo, windows: { US: { from: date, to: usTo }, KR: { from: kr, to: krTo } }, rankIc: { US: { ic: icUS }, KR: { ic: icKR } }, topVsUniversePct: icUS } });
    // The US windows abut (B starts on A's last US bar); B's Korean window starts before A's ends.
    const pair = [entry('2026-10-01', '2026-10-02', '2026-10-30', '2026-11-03', 0.1, 0.2), entry('2026-10-30', '2026-10-31', '2026-11-30', '2026-12-01', 0.3, 0.4)];
    const ev = independentEvidence(pair);
    ok(ev.icUS.n === 2 && ev.icKR.n === 1 && ev.topVsUniverse.n === 1 && ev.byMarket?.KR?.n === 1 && ev.byMarket?.both?.n === 1, 'v61.04 the Korean and pooled evidence drop the entry that overlaps in Korea', JSON.stringify(ev));
    const legacy = independentEvidence([{ date: '2026-10-01', outcome: { forwardDate: '2026-10-30', rankIc: { US: { ic: 0.1 }, KR: { ic: 0.2 } } } }]);
    ok(legacy.icUS.n === 1 && legacy.icKR.n === 0 && legacy.byMarket.KR.undated === 1, 'v61.04 a record without a Korean window reads US evidence only and counts as undated in Korea', JSON.stringify(legacy));
    const { fillCandidateOutcomes } = await load('scripts/lib/candidate-archive.mjs');
    const dates = (start, n, skip = []) => { const out = []; let cursor = Date.parse(`${start}T12:00:00Z`); while (out.length < n) { const day = new Date(cursor).toISOString().slice(0, 10); const wd = new Date(cursor).getUTCDay(); if (wd && wd !== 6 && !skip.includes(day)) out.push(day); cursor += 86400000; } return out; };
    const us = dates('2026-03-02', 30); const kr = dates('2026-03-03', 30, ['2026-03-10']);
    const syms = [...Array.from({ length: 40 }, (_, i) => `U${i}`), ...Array.from({ length: 40 }, (_, i) => `${String(100000 + i)}.KS`)];
    const series = new Map(syms.map((sym, i) => [sym, { dates: sym.endsWith('.KS') ? kr : us, adjCloses: (sym.endsWith('.KS') ? kr : us).map((_, d) => 100 * (1 + (i % 7) / 200) ** d) }]));
    const q = 16;
    const archive = { entries: [{ date: us[0], sessionDates: { US: us[0], KR: kr[0] }, identity: 'x', top: syms.filter((_, i) => i % 5 === 0).slice(0, q).join(','), bottom: syms.filter((_, i) => i % 5 === 1).slice(0, q).join(','), universe: syms.join(','), outcome: null }] };
    fillCandidateOutcomes(archive, series);
    const windows = archive.entries[0].outcome?.windows;
    ok(windows?.US?.from === us[0] && windows.US.to === us[21] && windows?.KR?.from === kr[0] && windows.KR.to === kr[21], 'v61.04 the producer records each market\'s first and last observation', JSON.stringify(windows));
  });

  // 4. Standing invariant: every trader profile × US/KR on the repo's public data against a reference computation.
  await section('4', async () => {
    const { createScreenerProvider } = await load('src/data/providers/screener.js');
    const { normalizeScreener } = await load('src/data/normalize/screener.js');
    const { calculationRow } = await load('src/data/contracts/screener.js');
    const { computeFactorRanks } = await load('src/domain/screener/factor-ranks.js');
    const { deriveFactorWeights } = await load('src/domain/screener/factor-weights.js');
    const { TRADER_PROFILES } = await load('src/domain/screener/trader-profiles.js');
    const { withOverallRanks, overallRankedCount } = await load('src/domain/screener/overall-rank.js');
    const { screenerMarket } = await load('src/domain/instruments/listing-market.js');
    const { renderFactorTab } = await load('src/ui/pages/screener/validation-tab.js');
    const { SCREENER_COLUMN_REGISTRY, COLUMN_PRESETS } = await load('src/ui/pages/screener/model.js');
    const readJson = (rel) => JSON.parse(readFileSync(path.join(root, rel), 'utf8'));
    const asOf = Date.parse(readJson('public-data/screener.json').asOf);
    const httpClient = { requestJson: async (url) => { try { return { ok: true, data: readJson(String(url).replace(/^\.\//, '')) }; } catch (error) { return { ok: false, error: String(error.message) }; } } };
    const provider = createScreenerProvider({ httpClient, clock: { now: () => asOf, iso: () => new Date(asOf).toISOString() }, yieldImpl: () => Promise.resolve() });
    const normalized = normalizeScreener(await provider.readCurrent());
    const calcRows = normalized.rows.map(calculationRow);
    const marketOf = new Map(calcRows.map((row) => [String(row.sym || row.symbol).toUpperCase(), screenerMarket(row)]));
    const counts = { cells: 0, unavailable: 0, rows: 0, ties: 0, thin: 0, mismatches: 0 };
    const miss = (label, detail) => { counts.mismatches += 1; fail(`v61.04 rank invariant: ${label}${detail ? ` (${detail})` : ''}`); };
    for (const [key, profile] of Object.entries(TRADER_PROFILES)) {
      const resolved = deriveFactorWeights({ profile: key === 'balanced' ? null : profile });
      const requested = resolved.weights;
      const ranking = computeFactorRanks({ rows: calcRows, weights: requested, weightsPolicy: resolved.source === 'explicit-user-profile' ? 'explicit' : 'model-default', now: asOf, fundamentalCoveragePct: Number(normalized.metadata?.fundamentalCoveragePct) || 0, fmpOk: !!normalized.metadata?.fmpOk });
      for (const market of ['US', 'KR']) {
        counts.cells += 1;
        const result = ranking.byMarket?.[market];
        const cell = `${key}×${market}`;
        if (!result) { miss(`${cell} has no market result`); continue; }
        const marketRows = ranking.rows.filter((row) => marketOf.get(row.sym) === market);
        if (!result.available) {
          counts.unavailable += 1;
          if (marketRows.some((row) => row.rank != null) || !result.rankingUnavailableReason) miss(`${cell} unavailable ranking must hold every rank with its reason`);
          continue;
        }
        // Reference applied weights: the requested positive weights over the active factors, renormalized.
        const active = result.activeFactors.filter((factor) => Number(requested[factor]) > 0);
        const total = active.reduce((sum, factor) => sum + requested[factor], 0);
        const reference = Object.fromEntries(active.map((factor) => [factor, requested[factor] / total]));
        const applied = result.appliedFactorWeights;
        if (Object.keys(reference).sort().join() !== Object.keys(applied).filter((factor) => applied[factor] > 0).sort().join()
          || active.some((factor) => Math.abs(applied[factor] - reference[factor]) > 1e-12)) miss(`${cell} applied weights differ from the reference`, JSON.stringify({ applied, reference }));
        // Weights shown: the factor bars the 사후 검증 view draws for this market.
        const doc = createFakeDocument();
        renderFactorTab(doc, { ranking: result });
        const shown = doc.getElementById('scr-factor-bars').children.map((row) => row.children[2]?.textContent);
        const expectShown = result.activeFactors.map((factor) => `${Math.round((reference[factor] || 0) * 100)}%`);
        if (shown.join() !== expectShown.join()) miss(`${cell} weights shown differ from weights applied`, `${shown} vs ${expectShown}`);
        // Missing factors: a row below 80% of the applied weight has no composite; otherwise the composite is the
        // weighted mean of its usable z-scores, renormalized over them.
        const ranked = [];
        for (const row of marketRows) {
          if (row.populationExclusion) { if (row.rank != null) miss(`${cell} ${row.sym} excluded from the population but ranked`); continue; }
          counts.rows += 1;
          const usable = active.filter((factor) => row.factorScores?.[factor] != null && Number.isFinite(row[`_z_${factor}`]));
          const covered = usable.reduce((sum, factor) => sum + reference[factor], 0);
          const expected = covered + Number.EPSILON >= 0.8 ? usable.reduce((sum, factor) => sum + reference[factor] * row[`_z_${factor}`], 0) / covered : null;
          if (expected == null) counts.thin += 1;
          if ((expected == null) !== (row._compositeZ == null) || (expected != null && Math.abs(expected - row._compositeZ) > 1e-9)) miss(`${cell} ${row.sym} composite differs from the reference`, `${row._compositeZ} vs ${expected}`);
          if ((expected == null) !== (row.rankingEligibility === 'insufficient-row-factor-coverage')) miss(`${cell} ${row.sym} thin-evidence label differs from its coverage`);
          if (expected != null) ranked.push({ sym: row.sym, z: row._compositeZ, rank: row.rank });
        }
        // Ties and the population: midrank percentile among this market's ranked rows only.
        const sorted = [...ranked].sort((a, b) => a.z - b.z);
        const n = sorted.length;
        for (let start = 0; start < n;) {
          let end = start + 1;
          while (end < n && sorted[end].z === sorted[start].z) end += 1;
          if (end - start > 1) counts.ties += 1;
          const expected = n >= 5 ? Math.round(((start + end - 1) / 2 / (n - 1)) * 100) : null;
          for (let index = start; index < end; index += 1) if (sorted[index].rank !== expected) miss(`${cell} ${sorted[index].sym} percentile differs from the midrank reference`, `${sorted[index].rank} vs ${expected}`);
          start = end;
        }
        if (result.ranked !== n) miss(`${cell} ranked count differs from the reference population`, `${result.ranked} vs ${n}`);
        // The ordinal ("N종목 중 M위"): equal composites share a place, the next distinct one skips.
        const withMarket = marketRows.filter((row) => !row.populationExclusion).map((row) => ({ ...calcRows.find((calc) => String(calc.sym || calc.symbol).toUpperCase() === row.sym), ...row, rankingMarket: market }));
        const ordinals = withOverallRanks(withMarket);
        const desc = [...ranked].sort((a, b) => b.z - a.z);
        const place = new Map();
        desc.forEach((item, index) => place.set(item.sym, index && desc[index - 1].z === item.z ? place.get(desc[index - 1].sym) : index + 1));
        for (const row of ordinals) if ((place.get(row.sym) ?? null) !== row.overallRank) miss(`${cell} ${row.sym} ordinal differs from the competition-rank reference`, `${row.overallRank} vs ${place.get(row.sym)}`);
        if (overallRankedCount(ordinals, market) !== n) miss(`${cell} the screen's ranked count is not the percentile population`, `${overallRankedCount(ordinals, market)} vs ${n}`);
      }
    }
    // The default order is market cap, numbered in its own column, and the percentile column is the rank.
    const capColumn = SCREENER_COLUMN_REGISTRY.find((column) => column.key === 'capOrder');
    const rankColumn = SCREENER_COLUMN_REGISTRY.find((column) => column.key === 'rank');
    if (capColumn?.sortAs !== 'mcap' || /순위|백분위/.test(`${capColumn?.label}${capColumn?.headerLabel}`) || COLUMN_PRESETS.overview[0] !== 'capOrder' || rankColumn?.label !== '백분위') miss('the market-cap order column must not read as the rank');
    ok(counts.cells === Object.keys(TRADER_PROFILES).length * 2 && counts.rows > 0, 'v61.04 rank invariant ran every profile × market', JSON.stringify(counts));
    if (process.env.Y7_COUNTS) console.log(`y7 rank invariant ${JSON.stringify(counts)}`);
  });

  // 5. The validation head states measured counts on the re-ranked study, never that a higher rank rises more.
  await section('5', async () => {
    const promise = /높을수록|더 오르|더 올랐|더 나았|오를 것|유망/;
    const base = { samples: 12, wins: 7, net: 0.8, fwdDays: 21, chips: [], modelMatch: true, modelIdentity: { exactFull: true, priceSubmodel: true, conventionGaps: [], covered: ['momentum'], excluded: [] } };
    for (const state of [{ state: 'undecided', distinguishable: false }, { state: 'favorable', distinguishable: true }, { state: 'burden', distinguishable: true, net: -0.8 }]) {
      const text = sv.validationConclusion({ ...base, ...state });
      ok(!promise.test(text) && /과거 12번/.test(text), `v61.04 the ${state.state} head states the measured count, not a promise`, text);
    }
  });

  // 6. The row's reason word names the comparison and momentum's window: a 12-1 momentum strong inside its sector sits
  // beside a negative three-month return (MU 12/10: 3개월 -27.2%, 모멘텀 100) and must not read as a contradiction.
  await section('6', async () => {
    const { rankReasonWord } = await load('src/domain/screener/row-presentation.js');
    const word = rankReasonWord({ sector: 'Technology', ret3m: -27.2, factorScores: { momentum: 100, trend: 57, lowvol: 36, value: 73, quality: 82, kalman: 67 } }, MODEL_DEFAULT_WEIGHTS);
    ok(word === '모멘텀(12-1개월)·퀄리티 강함', 'v61.04 the reason word names the 12-1 window', word);
    ok(rankReasonWord({ factorScores: { lowvol: 82 } }, MODEL_DEFAULT_WEIGHTS) === '저변동 강함', 'v61.04 the row word carries no comparison prefix (the 근거 line names it)');
  });
}
