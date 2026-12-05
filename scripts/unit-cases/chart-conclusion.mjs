// 기술적 분석 › 종목 분석's head: one conclusion tying the trend, the six-month return against the index and what the
// setup state leaves to watch (no figure), an index without the stock's setup words, and the session's own event line
// read from the real 12/2 ledger (scripts/fixtures/theme-cause/2026-12-02.json).

export default async function run({ load, fail }) {
  const check = (ok, message, detail = '') => { if (!ok) fail(`${message}${detail ? ` — ${typeof detail === 'string' ? detail : JSON.stringify(detail)}` : ''}`); };
  const { chartConclusion, chartReading } = await load('src/domain/technical/chart-analysis.js');
  const base = { available: true, templatePass: 1, rs: -12, state: 'downtrend', subject: 'stock', last: { close: 100 }, bars: [] };
  const down = chartConclusion(base);
  check(down === '지금은 200일선 아래의 하락 추세이고, 6개월 성적도 지수보다 약해 추세를 누르는 쪽입니다. 200일선을 되찾는지가 다음 확인할 것이고, 그 전까지는 셋업을 볼 단계가 아닙니다.' && !/\d+(\.\d+)?%/.test(down),
    'v60.86 the analysis head ties the trend, the six-month return (its why) and the setup state (what next) in one figure-free conclusion', down);
  const { headElementsMissing } = await load('scripts/lib/screen-structure.mjs');
  check(headElementsMissing(down, down.split('. ')[0] + '.').length === 0, 'v60.86 the analysis head carries what, why, so-what and next (C5)', headElementsMissing(down, down));
  const upWeak = chartConclusion({ ...base, state: 'none', templatePass: 7, rs: -3 });
  check(upWeak.startsWith('지금은 장기 상승 추세지만 6개월 성적은 지수보다 약해 힘이 빠지는 쪽입니다.'), 'v60.86 a trend and a return that disagree are said with 지만', upWeak);
  const index = chartConclusion({ ...base, subject: 'index' });
  check(/^지금은 200일선 아래의 하락 추세입니다\./.test(index) && !/셋업|피벗|지수보다/.test(index), 'v60.86 an index head has no setup or index-relative words', index);
  check(/상위 시간대/.test(chartConclusion({ ...base, state: 'breakout', templatePass: 7, rs: 2, timeframeConflict: true })), 'v60.86 a weekly conflict stays in the head');
  const reading = chartReading({ ...base, weinstein: null, evidence: [] });
  check(reading.headline === down && /VCP 셋업 조건/.test(reading.state || ''), 'v60.86 the old state sentence moves under the head as its detail', reading);

  // Without candles (the screener fallback) the second line says why and what next from the same trend checks.
  const { fallbackNextLine } = await load('src/ui/components/stock-chart.js');
  check(fallbackNextLine([{ id: 'relativeStrength', ok: false }, { id: 'above50', ok: false }]) === '6개월 성적이 지수보다 약해 추세를 누르는 쪽이고, 50일선을 되찾는지가 다음 확인할 것입니다.'
    && fallbackNextLine([]) === '', 'v60.86 the fallback analysis says why and what next from its trend checks');

  // The session event line on the real ledger: NVDA's 12/2 hearing; another session prints nothing.
  const { readFileSync } = await import('node:fs');
  const fx = JSON.parse(readFileSync(new URL('../fixtures/theme-cause/2026-12-02.json', import.meta.url), 'utf8'));
  const { MARKET_DAY, EVENT_BRIEFS, EARNINGS_CALENDAR } = await load('src/data/artifact-registry.js');
  const { sessionEventLine } = await load('src/ui/components/stock-chart.js');
  const root = { [MARKET_DAY.key]: fx.marketDay, [EVENT_BRIEFS.key]: fx.briefs, [EARNINGS_CALENDAR.key]: fx.calendar };
  const line = sessionEventLine(root, 'NVDA', '2026-12-02');
  check(/^12\/2 소식: .*청문회.*, 그날 -3\.2%/.test(line), 'v60.86 the analysis view names the stock\'s own event of its last session', line);
  check(sessionEventLine(root, 'NVDA', '2026-12-01') === '', 'v60.86 a chart on another session prints no event line');
}
