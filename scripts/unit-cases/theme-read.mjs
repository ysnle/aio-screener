// 테마 읽기 (src/domain/themes/theme-read.js): the theme screens' one sentence per theme, the 요약 money line and the
// 시나리오 head. Each is checked for its reading (the revisions clause reads the price direction) and for the screen-structure
// limits (a head of at most two figures, no sentence over three), which the face must keep with the AI reading empty.
export default async function run({ load, fail }) {
  const ok = (cond, msg, detail) => { if (!cond) fail(detail === undefined ? msg : `${msg}: ${JSON.stringify(detail)}`); };
  const tr = await load('src/domain/themes/theme-read.js');
  const { countNumbers, segmentsOf } = await load('scripts/lib/screen-structure.mjs');
  const most = (text) => Math.max(0, ...segmentsOf(text).map((seg) => countNumbers(seg.text)));
  const base = { subject: 'theme:US:semiconductor', asOf: '2026-12-02' };

  // Rising estimates under a falling price say what presses the price (the v60.85 clause said the move "had rising
  // estimates with it"); the cause named is one pushing the same way as the price.
  // The rate state is the 시장 상태 rates verdict (12/3: 금리 부담 with the 10-year +13bp over 20 sessions, under the old
  // 20bp line of the theme's own count), only on a rate-sensitive theme.
  const regime = (state, extra = {}) => ({ axes: [{ id: 'rates', state, ...extra }] });
  const rates = tr.themeRateState(regime('burden'), ['growth']);
  ok(rates?.name === '금리 부담' && rates.dir === 'up', 'v60.86 the rates axis at 부담 on a rate-sensitive theme is 금리 부담', rates);
  ok(tr.themeRateState(regime('burden'), ['defensive']) === null, 'v60.86 a theme without rate-sensitive exposure has no rate state');
  ok(tr.themeRateState(regime('neutral'), ['growth']) === null, 'v60.86 a neutral rates axis is no rate state');
  ok(tr.themeRateState(regime('favorable', { growthScare: { spx20: -4 } }), ['growth']) === null, 'v60.86 a fall in rates with falling stocks is no tailwind');

  // The cause on the real ledger (scripts/fixtures/theme-cause/2026-12-02.json: the 12/3 22:50 KST replay's market-day,
  // briefs and calendar, US session 12/2) through the session's 왜 rows: semis is the 엔비디아 hearing (-3.2%), not 마이크론's
  // report (-1.6%); software is 몽고DB's report reaction (-19.4% on 12/2), not 알파벳's deal (-2.8%) — and never
  // 세일즈포스 or C3.ai, whose reaction (장전, after the 12/2 close) is the next session's.
  const { readFileSync } = await import('node:fs');
  const fx = JSON.parse(readFileSync(new URL('../fixtures/theme-cause/2026-12-02.json', import.meta.url), 'utf8'));
  const { whyRows } = await load('src/domain/market/day/why-rows.js');
  const { readThemeMap } = await load('scripts/lib/classic-registries.mjs');
  const sessionRows = whyRows(fx.marketDay, { limit: 500, briefs: fx.briefs, calendar: fx.calendar, nowMs: Date.parse('2026-12-03T13:50:00Z') });
  const themeMap = readThemeMap();
  const themeOf = (id) => { const t = (Array.isArray(themeMap) ? themeMap : Object.values(themeMap)).find((row) => row.id === id); return { members: [...new Set([...(t.leaders || []), ...t.subThemes.flatMap((sub) => sub.tickers)])], leaders: t.leaderHighlight || [] }; };
  const event = tr.themeEventCause(sessionRows, { ...themeOf('semiconductor'), dir: -1 });
  ok(event?.name === '엔비디아 의회 청문회' && event.move === -3.16 && !event.results, 'v60.86 semis on the 12/2 ledger: the hearing, not 마이크론 실적', event);
  const soft = tr.themeEventCause(sessionRows, { ...themeOf('software'), dir: -1 });
  ok(soft?.name === '몽고DB 실적 반응' && soft.results, 'v60.86 software on the 12/2 ledger: 몽고DB report reaction, not 알파벳 or a next-session 장전 reaction', soft);
  // The 요약 head's group (rotation-read.js rotationMembers) reads the same rule: the semis group's 12/2 event is the hearing.
  const { rotationMembers } = await load('src/domain/market/rotation/rotation-read.js');
  const groups = rotationMembers(Array.isArray(themeMap) ? themeMap : Object.values(themeMap));
  ok(tr.themeEventCause(sessionRows, { members: groups.semis, leaders: themeOf('semiconductor').leaders, dir: -1 })?.name === '엔비디아 의회 청문회',
    'v60.86 the 요약 head names the semis group\'s 12/2 event by the detail\'s rule');
  ok(tr.themeEventCause(sessionRows, { ...themeOf('semiconductor'), dir: 1 }) === null, 'v60.86 no member event points up with an up month: no cause, never one invented');
  const softSaid = tr.themeReadSaid({ subject: 'theme:US:software', ret1m: -5.4, revisions: { up: 18, down: 4, dir: 'up' }, event: soft, rates });
  // v60.95: a session's member event never explains the month (12/8: one day's 마이크론 report named as 11/9~12/8's reason).
  ok(/— 실적보다 금리 부담이 누르는 쪽입니다\.$/.test(softSaid.text) && !/몽고DB/.test(softSaid.text), 'v60.95 the month names only a same-month cause, never a session event', softSaid.text);
  ok(tr.themeRevisionRead({ up: 18, down: 4 }, soft) === '4주 동안 이익 전망을 올린 종목이 18개, 내린 종목이 4개입니다 — 이익 전망은 받치고 있습니다.', 'v60.86 the 왜 block does not call a report reaction "실적 밖의 일"', tr.themeRevisionRead({ up: 18, down: 4 }, soft));
  const pressed = tr.themeReadSaid({ ...base, ret1m: -6.5, revisions: { up: 14, down: 3, dir: 'up' }, event, rates });
  ok(/^이익 전망은 오르는데\(상향 14종목·하향 3종목\) 주가는 11\/3~12\/2 한 달 -6\.5%입니다 — 실적보다 금리 부담이 누르는 쪽입니다\.$/.test(pressed.text), 'v60.86 down price × up revisions names what presses it', pressed.text);
  const open = tr.themeReadSaid({ ...base, name: '반도체', count: 50, ret1m: -2.6, revisions: { up: 20, down: 5, dir: 'up' } });
  ok(/— 이익 전망이 누른 하락은 아닙니다\.$/.test(open.text), 'v60.95 without a same-month cause the month leaves the reason open', open.text);
  // v60.95: a day cause only for a day past the one-session line against the all-theme reference.
  ok(!tr.themeDayOwnMove(-0.18, -0.04) && tr.themeDayOwnMove(-2.1, 0.2) && !tr.themeDayOwnMove(-3, -2.5) && tr.themeDayOwnMove(-1.6) && tr.DAY_BAND_PP === 1.5, 'v60.95 12/8 semis -0.2% is no day of its own');
  ok(tr.universeDayMedian({ dates: { US: ['2026-12-05', '2026-12-08'] }, rows: { A: [1, -1], B: [0, 0], C: [2, 1], D: [9, 9], 'X.KS': [0, -9] } }, '2026-12-08') === 0.5, 'v60.95 the reference is the non-Korean members\' median that session');
  ok(pressed.claims.length === 2 && most(pressed.text) === 3, 'v60.86 the theme sentence prints its three figures from two claims', { n: most(pressed.text), claims: pressed.claims.length });
  // int4: with the theme's name and member count the month says group, window and basis (themeMedianName), never a bare "한 달".
  const named = tr.themeReadSaid({ ...base, name: '반도체', count: 50, ret1m: -6.36 });
  ok(/^반도체 테마 11\/3~12\/2 한 달\(50종목 중앙값\)은 -6\.4%입니다\.$/.test(named.text), 'v60.86 int4 the theme month carries its group, window and basis', named.text);
  const backed = tr.themeReadSaid({ ...base, ret1m: 4.2, revisions: { up: 9, down: 2, dir: 'up' }, rates });
  ok(/실적이 받치는 상승입니다\.$/.test(backed.text) && !/청문회|금리/.test(backed.text), 'v60.86 an up month names no cause that pushed down', backed.text);
  ok(/실적이 꺾이는 하락입니다\.$/.test(tr.themeReadSaid({ ...base, ret1m: -4, revisions: { up: 1, down: 6, dir: 'down' } }).text), 'v60.86 down price × down revisions');
  ok(/실적 근거가 약한 상승입니다\.$/.test(tr.themeReadSaid({ ...base, ret1m: 4, revisions: { up: 1, down: 6, dir: 'down' } }).text), 'v60.86 up price × down revisions');
  ok(/거의 그대로/.test(tr.themeReadSaid({ ...base, ret1m: 0.4, revisions: { up: 2, down: 2, dir: 'even' } }).text), 'v60.86 a month inside ±1% is flat');
  ok(tr.themeReadSaid({ ...base, ret1m: null }).text === '', 'v60.86 no month, no sentence');

  // 요약: where the money left and went (two figures), then whether five sessions agree.
  const cells = (pairs) => Object.fromEntries(pairs.map(([id, median]) => [id, { median }]));
  const read = { asOf: '2026-12-02', labelOf: (id) => ({ semis: '반도체', saas: '소프트웨어', market: '전체' }[id] || id),
    windows: [
      { id: 'd1', state: 'diverging', cells: cells([['semis', -2.1], ['saas', 1.4], ['market', -0.2]]), rel: { semis: -1.9, saas: 1.6 }, leaders: ['saas'], laggards: ['semis'] },
      { id: 's5', state: 'diverging', cells: cells([['semis', 3], ['saas', -1], ['market', 0.5]]), rel: { semis: 2.5, saas: -1.5 }, leaders: ['semis'], laggards: ['saas'] }
    ] };
  const { ROTATION_GROUPS } = await load('src/domain/market/rotation/rotation-read.js');
  const ids = ROTATION_GROUPS.map((spec) => spec.id);
  ok(ids.includes('semis') && ids.includes('saas'), 'v60.86 the rotation groups the 요약 case names exist', ids);
  {
    const flow = tr.themeFlowSaid(read);
    ok(/^12\/2 반도체는 내렸고\(-2\.1%\) 소프트웨어는 올랐습니다\(\+1\.4%\)\. 하루 흐름은 소프트웨어가 이끌었습니다\. 5거래일로 보면 반도체가 아직 테마 전체보다 위에 있어/.test(flow.text), 'v60.86 the 요약 head compares returns', flow.text);
    ok(countNumbers(segmentsOf(flow.text)[0].text) <= 2, 'v60.86 the 요약 head keeps two figures', flow.text);
    // The group the money left carries its session event (the detail's cause rule), without another figure.
    const seen = [];
    const caused = tr.themeFlowSaid(read, { causeOf: (id, dir) => { seen.push([id, dir]); return id === 'semis' ? '엔비디아 의회 청문회' : null; } });
    ok(/^12\/2 반도체는 내렸고\(-2\.1%\) 소프트웨어는 올랐습니다\(\+1\.4%\)\. 반도체는 엔비디아 의회 청문회 영향으로 내렸습니다\./.test(caused.text) && seen[0]?.[1] === -1 && countNumbers(segmentsOf(caused.text)[0].text) <= 2,
      'v60.86 the 요약 head names the session event of the weaker group (its why), still two figures', caused.text);
    // v60.95 12/8: 반도체 -0.2% against -0.0% (inside the 1.5%p line) is no outflow and gets no cause; the head leads
    // with the groups ahead past the line.
    const band = { asOf: '2026-12-08', labelOf: (id) => ({ semis: '반도체', appSoftware: '그 밖 응용 소프트웨어', security: '사이버보안', market: '전체' }[id] || id),
      windows: [{ id: 'd1', state: 'none', cells: cells([['semis', -0.18], ['appSoftware', 4.98], ['security', 4.86], ['market', -0.04]]), rel: { semis: -0.14, appSoftware: 5.02, security: 4.9 } }] };
    const inside = tr.themeFlowSaid(band, { causeOf: (id) => (id === 'semis' ? '마이크론 AI 칩 자금 조달·자본' : null) });
    ok(/^12\/8 그 밖 응용 소프트웨어가 가장 크게 올랐습니다\(\+5\.0%\)\. 사이버보안도 \+4\.9%로 뒤를 이었고, 가장 약한 반도체도 -0\.2%로 테마 종목 전체와 차이가 작았습니다\./.test(inside.text)
      && !/돈이 빠|갔습니다|마이크론/.test(inside.text), 'v60.95 a weakest group inside the line is no outflow and has no cause', inside.text);
    for (const [bottom, top] of [[-3, 0], [0, 3]]) {
      const sample = { ...read, windows: [{ ...read.windows[0], cells: cells([['semis', bottom], ['saas', top], ['market', 1.6]]),
        rel: { semis: bottom - 1.6, saas: top - 1.6 } }] };
      const line = tr.themeFlowSaid(sample).text;
      ok(line.includes('보합') && !/돈이|자금이/.test(line), 'unchanged groups stay flat', line);
    }
    const notTo = tr.themeFlowSaid({ ...read, windows: [{ ...read.windows[0], rel: { semis: -1.9, saas: 1.2 } }] });
    ok(/^12\/2 반도체는 내렸습니다\(-2\.1%\)\./.test(notTo.text) && !/갔습니다/.test(notTo.text), 'v60.95 only a material leader is named', notTo.text);
    // Every tail ends on what to check next (C5), also when five and twenty sessions say nothing.
    const quiet = tr.themeFlowSaid({ ...read, windows: read.windows.filter((win) => win.id === 'd1') });
    ok(/5거래일.*뒤처지는지/.test(quiet.text), 'v60.86 the 요약 head without a longer-window tail still says what to check next', quiet.text);
  }

  // 시나리오: the lead scenario with its count, the burdened and favoured themes, and whether the month agreed.
  const crossroads = { available: true, leadId: 'soft', items: [{ id: 'soft', title: '연착륙 — 설명', fit: '3/4', met: 3, total: 4 }] };
  const themes = [{ market: 'US', label: '반도체', ret1m: -6, wind: { lead: 'head' } }, { market: 'US', label: '유틸리티', ret1m: 3, wind: { lead: 'tail' } }, { market: 'KR', label: '한국 반도체', ret1m: 9, wind: { lead: 'tail' } }];
  const scenario = tr.themeScenarioSaid(crossroads, themes);
  ok(scenario.text === "지금 가장 가까운 시나리오는 '연착륙'입니다(조건 4개 중 3개). 이 시나리오는 반도체를 누르고 유틸리티를 받치는데, 실제 한 달 성적도 그렇게 나왔습니다. 남은 조건 하나가 채워지는지가 다음에 볼 것입니다.", 'v60.86 the 시나리오 head ends on what to check next (C5)', scenario.text);
  ok(countNumbers(segmentsOf(scenario.text)[0].text) <= 2, 'v60.86 the 시나리오 head keeps two figures', scenario.text);
  ok(tr.themeScenarioSaid({ available: true, held: true }, themes).text === '', 'v60.86 no lead scenario, no head');
  const neutralThemes = [{ market: 'US', label: '반도체', ret1m: 1, wind: { lead: 'neutral' } }];
  const neutralScenario = tr.themeScenarioSaid(crossroads, neutralThemes);
  ok(/남은 조건 하나가 채워지는지가 다음에 볼 것입니다\.$/.test(neutralScenario.text), 'v61.18 scenario head keeps next check even when no US theme has head/tail wind', neutralScenario.text);
}
