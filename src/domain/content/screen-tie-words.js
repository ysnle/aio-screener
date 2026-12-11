// The one sentence each screen's story tie leads with (domain/market/story/screen-tie.js): what the screen's own reading
// says beside what the latest session did. Keyed by the session's shape class and the screen's own state, both decided
// elsewhere — the shape by the session read's thresholds, the state by the screen's existing verdict. `{slot}` places take
// claims only (screen-tie.js fills them), so every number printed here is a claim. No definitions, no causes.

/**
 * Session shape (screen-tie.js sessionShapeOf) → the class a screen's table is keyed by. A screen that reads only the
 * direction folds the leaders' and the whole market's moves together. A quiet session has no class: no sentence.
 */
const BY_REACH = Object.freeze({ 'leaders-down': 'leadDown', 'leaders-more-down': 'leadDown', 'broad-down': 'broadDown',
  'leaders-up': 'leadUp', 'leaders-more-up': 'leadUp', 'broad-up': 'broadUp' });
const BY_SIDE = Object.freeze({ 'leaders-down': 'down', 'leaders-more-down': 'down', 'broad-down': 'down',
  'leaders-up': 'up', 'leaders-more-up': 'up', 'broad-up': 'up' });
const BY_FALL_REACH = Object.freeze({ 'leaders-down': 'leadDown', 'leaders-more-down': 'leadDown', 'broad-down': 'broadDown',
  'leaders-up': 'up', 'leaders-more-up': 'up', 'broad-up': 'up' });

// 시장 폭 keys on the session's side and its participation state (screen-tie.js breadthState), not on the leaders' reach:
// "주도주가 더 오른 날 … 넓습니다" ran on 12/1 with 38% of members up.
export const SCREEN_TIE_SHAPES = Object.freeze({
  breadth: BY_SIDE, sentiment: BY_FALL_REACH, macro: BY_SIDE, fxbond: BY_SIDE, themes: BY_REACH, korea: BY_SIDE, charts: BY_SIDE
});

// The class a screen's sentence takes on a quiet stock session (no shape): 'flat' on every screen. A quiet session does not
// remove a screen's own read (12/2: Nasdaq-100 -0.6% left the 금리 view with no rates sentence; QA-QUIET-DAY-HEADS-01: a
// session inside ±1% left 시장 폭 with no head). A quiet session has no side, so 시장 폭 has no `narrow-` state on it.
export const SCREEN_TIE_QUIET = Object.freeze({ breadth: 'flat', sentiment: 'flat', macro: 'flat', fxbond: 'flat', themes: 'flat', korea: 'flat', charts: 'flat' });
// Classes a screen's reader sets itself (screen-tie.js `lead`), beside the shape classes: fxbond 'day' — the 10-year's
// unusual session leads (DESIGN §4).
export const SCREEN_TIE_LEADS = Object.freeze({ fxbond: Object.freeze(['day']) });

/**
 * screen → `${shapeClass}:${state}` → the sentence. 시장 폭, 투자 심리 and 금리 print theirs as the view's head: the
 * first sentence is the plain conclusion within HEAD_MAX_CHARS at any figure width (content/head-sentence.js), the
 * figures its next sentence (12/8: "주가는 내렸지만 10년 금리는 20거래일 +0.14%p로 중립이라, …" ran 61 characters).
 */
export const SCREEN_TIE_WORDS = Object.freeze({
  // State: the 시장 폭 axis (favorable · neutral · burden), `narrow-` when fewer than half of the members moved with the
  // session (session-shape.js). {b}: the share above the 50-day line; {a}: the share of members that rose that session.
  breadth: Object.freeze({
    'down:favorable': '오른 종목이 {a}에 그친 하락이었습니다. 그래도 종목 {b}가 아직 50일선 위에 남아 있습니다.',
    'down:neutral': '종목 절반 이상이 함께 내린 날입니다(오른 종목 {a}). 50일선 위 종목은 {b}로 절반 안팎입니다.',
    'down:burden': '하락이 종목 전반에 퍼졌습니다(오른 종목 {a}). 50일선 위 종목도 {b}로 적어 약세가 넓습니다.',
    'down:narrow-favorable': '하락은 일부 종목에 몰렸습니다(오른 종목 {a}). 종목 {b}가 50일선 위에 있어 바탕은 버팁니다.',
    'down:narrow-neutral': '하락은 일부 종목에 몰렸습니다(오른 종목 {a}). 50일선 위 종목은 {b}로 절반 안팎입니다.',
    'down:narrow-burden': '오른 종목이 {a}로 하락은 일부에 몰렸습니다. 다만 50일선 위 종목이 {b}뿐이라 지수를 받칠 종목이 적습니다.',
    'up:favorable': '상승을 받치는 종목이 넓은 날입니다. 종목 {a}가 올랐고 {b}가 50일선 위에 있습니다.',
    'up:neutral': '종목 {a}가 함께 올랐습니다. 다만 50일선 위 종목은 {b}로, 추세 회복은 아직 절반쯤입니다.',
    'up:burden': '종목 {a}가 올랐어도 추세 회복까지는 멀었습니다. 50일선 위 종목은 {b}에 머뭅니다.',
    'up:narrow-favorable': '상승이 일부 종목에 몰렸습니다(오른 종목 {a}). 50일선 위 종목은 {b}로 많습니다.',
    'up:narrow-neutral': '상승은 일부 종목에 몰렸습니다(오른 종목 {a}). 50일선 위 종목은 {b}로 반쯤입니다.',
    'up:narrow-burden': '상승이 소수에 쏠렸습니다(오른 종목 {a}). 50일선 위 종목도 {b}로 적습니다.',
    'flat:favorable': '지수는 크게 움직이지 않았고 종목 {b}가 50일선 위에 있습니다. 오른 종목은 {a}였습니다.',
    'flat:neutral': '지수가 잔잔한 날, 50일선 위 종목은 {b}로 절반 안팎입니다. 오른 종목은 {a}입니다.',
    'flat:burden': '지수는 잔잔했지만 50일선 위 종목이 {b}뿐이라 바탕이 약합니다. 오른 종목은 {a}였습니다.'
  }),
  // State: the 심리 reference row (fear · even · greed). {n}: components read; {f} on the fear side; {g} on the greed side.
  sentiment: Object.freeze({
    'leadDown:fear': '가격보다 공포가 앞서 있습니다. 하락은 주도주에 몰렸는데 심리 지표 {n} 중 {f}가 1년 하위권입니다.',
    'leadDown:even': '공포에 쫓긴 매도는 아직 넓지 않습니다. 주도주가 크게 내렸어도 심리 지표 {n} 중 공포 쪽은 {f}입니다.',
    'leadDown:greed': '주도주가 내린 날에도 낙관이 꺾이지 않았습니다. 심리 지표 {n} 중 {g}가 과열 쪽입니다.',
    'broadDown:fear': '공포가 가격 하락과 나란히 갑니다. 시장 전체가 함께 내렸고 심리 지표 {n} 중 {f}가 1년 하위권입니다.',
    'broadDown:even': '고르게 내린 날인데도 심리 지표 {n} 중 공포 쪽은 {f}에 그칩니다.',
    'broadDown:greed': '시장 전체가 내렸는데 심리 지표 {n} 중 {g}가 여전히 과열 쪽입니다.',
    'up:fear': '지수가 올랐어도 공포는 아직 풀리지 않았습니다. 심리 지표 {n} 중 {f}가 아직 1년 하위권에 있습니다.',
    'up:even': '오른 날이고 심리도 한쪽으로 기울지 않았습니다. 심리 지표 {n} 중 공포 쪽은 {f}에 머뭅니다.',
    'up:greed': '오른 날 심리가 들뜬 쪽으로 기울었습니다. 심리 지표 {n} 중 {g}가 과열 쪽까지 올랐습니다.',
    'flat:fear': '지수는 잔잔했어도 공포는 풀리지 않았습니다. 심리 지표 {n} 중 {f}가 1년 하위권에 남았습니다.',
    'flat:even': '지수도 심리도 한쪽으로 기울지 않은 날입니다. 심리 지표 {n} 중 공포 쪽은 {f}입니다.',
    'flat:greed': '지수는 잔잔했지만 심리는 들뜬 쪽입니다. 심리 지표 {n} 중 {g}가 과열 쪽에 있습니다.'
  }),
  // State: how the 2-year's gap to the policy midpoint moved over about a month (down · flat · up). {d}: that change.
  macro: Object.freeze({
    'down:down': '금리 경로가 한 달 새 {d} 내려 금리 부담은 줄어드는 쪽인데도 주가가 내렸습니다.',
    'down:flat': '주가는 내렸고 금리 경로는 한 달 새 {d}로 거의 그대로라, 금리 쪽 부담은 더해지지도 풀리지도 않았습니다.',
    'down:up': '주가가 내린 사이 금리 경로(2년물)가 한 달 새 {d} 올라, 인상 쪽으로 옮겨 간 정책 기대가 하락에 겹쳤습니다.',
    'up:down': '금리 경로가 한 달 새 {d} 내려 금리 부담이 줄어든 가운데 주가가 올랐습니다.',
    'up:flat': '주가는 올랐고 금리 경로는 한 달 새 {d}로 거의 움직이지 않아, 상승이 정책 기대 변화 없이 나왔습니다.',
    'up:up': '주가는 올랐지만 금리 경로가 한 달 새 {d} 올라, 상승이 금리 부담을 안고 갑니다.',
    'flat:down': '주가가 잔잔한 사이 금리 경로가 한 달 새 {d} 내려 금리 부담이 줄었습니다.',
    'flat:flat': '주가도 금리 경로도 잔잔했습니다. 금리 경로는 한 달 새 {d}로 거의 그대로입니다.',
    'flat:up': '주가는 잔잔했지만 금리 경로가 한 달 새 {d} 올라 인상 쪽 기대가 커졌습니다.'
  }),
  // State: the 금리 axis (favorable · neutral · growthScare · burden). {r}: the 10-year's 20-session change. `day:` the
  // 10-year's unusual session leads ({d} its change, {x} its multiple of a usual day), the 20-session read second in words
  // (two figures per sentence); `flat:` a quiet stock session, dated by its close — the level is the curve's one value.
  fxbond: Object.freeze({
    'day:favorable': '{d.date} 10년 금리가 하루 {d}, 평소의 {x} 움직였습니다. 20거래일로는 내려와 부담을 덜었습니다.',
    'day:neutral': '{d.date} 10년 금리가 하루 {d}, 평소의 {x} 움직였습니다. 20거래일로는 중립입니다.',
    'day:growthScare': '{d.date} 10년 금리가 하루 {d}, 평소의 {x} 움직였습니다. 20거래일로는 내렸는데도 주가는 약합니다.',
    'day:burden': '{d.date} 10년 금리가 하루 {d}, 평소의 {x} 움직였습니다. 20거래일로는 부담 구간입니다.',
    'flat:favorable': '10년 금리가 내려와 할인율 부담이 줄었습니다. {r.date}까지 20거래일 {r}입니다.',
    'flat:neutral': '10년 금리는 중립이라 주가에 보태거나 덜지 않습니다. {r.date}까지 20거래일 {r}입니다.',
    'flat:growthScare': '10년 금리가 내렸는데 주가가 약해 성장 걱정 쪽입니다. {r.date}까지 20거래일 {r} 움직였습니다.',
    'flat:burden': '10년 금리가 먼 미래 이익에 기대는 성장주 값을 깎는 구간입니다. {r.date}까지 20거래일 {r}로 부담이 이어집니다.',
    'down:favorable': '주가는 내렸지만 할인율 쪽 부담은 덜었습니다. 10년 금리는 20거래일 {r}로 내려왔습니다.',
    'down:neutral': '주가는 내렸지만 장기 금리가 더한 부담은 없습니다. 10년 금리는 20거래일 {r}로 중립입니다.',
    'down:growthScare': '금리가 내렸는데도 주가가 빠져, 성장 걱정이 앞섭니다. 10년 금리 20거래일 변화는 {r}였습니다.',
    'down:burden': '금리 부담과 주가 하락이 겹쳤습니다. 10년 금리는 부담 구간입니다(20거래일 {r}).',
    'up:favorable': '금리가 내려와 주가 상승을 받칩니다. 10년 금리는 20거래일 {r}로 내려왔습니다.',
    'up:neutral': '주가가 올랐고 금리는 보태거나 덜지 않았습니다. 10년 금리는 20거래일 {r}로 중립 구간입니다.',
    'up:growthScare': '오른 날이지만 성장 걱정은 남아 있습니다. 20거래일로는 10년 금리가 {r} 내렸고 주가도 약했습니다.',
    'up:burden': '주가는 올랐지만 상승이 금리 부담을 이고 갑니다. 10년 금리는 부담 구간입니다(20거래일 {r}).'
  }),
  // State: the US theme stages (lead: some theme in 선도 · none). {t}: US themes staged; {n}: themes in 선도.
  themes: Object.freeze({
    'leadDown:lead': '주도주가 더 크게 내렸어도 미국 테마 {t} 중 {n}는 지수보다 앞선 선도 단계를 지킵니다.',
    'leadDown:none': '주도주가 더 내린 날, 미국 테마 {t} 가운데 선도 단계에 남은 곳이 없습니다.',
    'broadDown:lead': '시장 전체가 내린 가운데서도 미국 테마 {t} 중 {n}가 선도 단계에 남았습니다.',
    'broadDown:none': '함께 내린 날이고, 미국 테마 {t} 중 지수보다 앞선 선도 단계는 하나도 없습니다.',
    'leadUp:lead': '주도주가 더 오른 날, 미국 테마 {t} 중 {n}가 지수보다 앞선 선도 단계에 있습니다.',
    'leadUp:none': '주도주가 더 올랐지만 미국 테마 {t} 중 선도 단계는 아직 비어 있습니다.',
    'broadUp:lead': '고르게 오른 날이고, 미국 테마 {t} 중 {n}가 선도 단계입니다.',
    'broadUp:none': '종목 전반이 올랐어도 미국 테마 {t} 중 선도 단계는 없어, 앞장선 테마가 아직 안 보입니다.',
    'flat:lead': '지수가 잔잔한 날에도 미국 테마 {t} 중 {n}가 선도 단계를 지킵니다.',
    'flat:none': '지수가 잔잔한 날, 미국 테마 {t} 중 선도 단계는 하나도 없어 앞장선 테마가 안 보입니다.'
  }),
  // State: the Korean theme stages, read on a Korean session after the US one (lead · none). {t}, {n} as for 테마.
  korea: Object.freeze({
    'down:lead': '나스닥 100이 내린 뒤 한국 테마 {t} 중 {n}는 코스피보다 앞선 선도 단계에 있습니다.',
    'down:none': '나스닥 100이 내린 뒤 한국 테마 {t} 중 선도 단계는 없어, 버팀목이 될 테마가 보이지 않습니다.',
    'up:lead': '나스닥 100이 오른 뒤 한국 테마 {t} 중 {n}가 코스피보다 앞선 선도 단계입니다.',
    'up:none': '나스닥 100이 오른 뒤에도 한국 테마 {t} 중 선도 단계는 없어, 한국 쪽 주도 흐름은 아직 비어 있습니다.',
    'flat:lead': '나스닥 100이 크게 움직이지 않은 뒤 한국 테마 {t} 중 {n}가 코스피보다 앞선 선도 단계입니다.',
    'flat:none': '나스닥 100이 크게 움직이지 않은 뒤 한국 테마 {t} 중 선도 단계는 없어, 한국 쪽 주도 흐름이 보이지 않습니다.'
  }),
  // State: the 나스닥 100 card's trend (above both lines · near the 50-day · pullback above the 200-day · under the 200-day).
  // {s50}, {s200}: the close against each line.
  charts: Object.freeze({
    'down:above': '내린 날에도 나스닥 100은 50일선 대비 {s50}로 위에 있어, 상승 추세가 꺾이진 않았습니다.',
    'down:near': '내린 날 나스닥 100은 50일선 대비 {s50}로 선 바로 곁이라, 추세가 갈리는 지점에 있습니다.',
    'down:pullback': '하락으로 나스닥 100은 50일선 아래({s50})지만 200일선 대비 {s200}로, 긴 추세 안의 조정에 머뭅니다.',
    'down:under': '나스닥 100은 200일선 대비 {s200}로 긴 추세선 아래라, 이날 하락이 약한 차트에 더해졌습니다.',
    'up:above': '오른 날 나스닥 100은 50일선 대비 {s50}로 두 추세선 위에 있어, 상승 추세를 이어 갑니다.',
    'up:near': '올랐어도 나스닥 100은 50일선 대비 {s50}로 아직 선 근처라, 추세 회복은 확인 전입니다.',
    'up:pullback': '오른 날 나스닥 100은 50일선 대비 {s50}로 아래지만, 200일선 대비 {s200}로 긴 추세는 살아 있습니다.',
    'up:under': '나스닥 100이 올랐어도 200일선 대비 {s200}로 아래라, 이번 상승은 긴 하락 추세 속 반등입니다.',
    'flat:above': '잔잔한 날 나스닥 100은 50일선 대비 {s50}로 두 추세선 위를 지켰습니다.',
    'flat:near': '잔잔한 날 나스닥 100은 50일선 대비 {s50}로 선 곁이라, 방향은 아직 갈리지 않았습니다.',
    'flat:pullback': '잔잔한 날 나스닥 100은 50일선 아래({s50})지만 200일선 대비 {s200}로 긴 추세는 이어집니다.',
    'flat:under': '잔잔한 날에도 나스닥 100은 200일선 대비 {s200}로 긴 추세선 아래에 머뭅니다.'
  })
});
