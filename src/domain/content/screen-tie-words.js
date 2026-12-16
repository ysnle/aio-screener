// The one sentence each screen's story tie leads with (domain/market/story/screen-tie.js): what the screen's own reading
// says beside what the latest session did. Keyed by the session's shape class and the screen's own state, both decided
// elsewhere — the shape by the session read's thresholds, the state by the screen's existing verdict. `{slot}` places take
// claims only (screen-tie.js fills them), so every number printed here is a claim. No definitions, no causes.
// A word that sizes a share or a level ({dsub}, {bw}, {rw} …) is never fixed in a sentence: screenTieWordSlots picks it
// from the claim it describes (content/value-bands.js), so "절반 이상" cannot stand beside 94% (12/10 replay, review A-03).
import { moveBand, rangeBand, shareOf, shareSubject, shareWord } from './value-bands.js';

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
  // Words from the figures (screenTieWordSlots): {dsub} the members that fell as a subject, {dof}/{uof} the members that
  // fell/rose, {bw} the 50-day share's word. A neutral or burden axis can stand on either line (40-60% rule on both), so
  // only {bw} sizes {b}; the axis word (바탕이 약합니다) is the verdict's.
  breadth: Object.freeze({
    'down:favorable': '오른 종목이 {a}에 그친 하락이었습니다. 그래도 종목 {b}가 아직 50일선 위에 남아 있습니다.',
    'down:neutral': '{dsub} 함께 내린 날입니다(오른 종목 {a}). 50일선 위 종목은 {b}로 {bw}입니다.',
    'down:burden': '{dsub} 함께 내려 약세가 넓습니다(오른 종목 {a}). 50일선 위 종목은 {b}로 바탕도 약합니다.',
    'down:narrow-favorable': '하락은 {dof}에 몰렸습니다(오른 종목 {a}). 종목 {b}가 50일선 위에 있어 바탕은 버팁니다.',
    'down:narrow-neutral': '하락은 {dof}에 몰렸습니다(오른 종목 {a}). 50일선 위 종목은 {b}입니다.',
    'down:narrow-burden': '오른 종목이 {a}로 하락은 {dof}에 몰렸습니다. 다만 50일선 위 종목은 {b}로 추세 바탕이 약합니다.',
    'up:favorable': '상승을 받치는 종목이 넓은 날입니다. 종목 {a}가 올랐고 {b}가 50일선 위에 있습니다.',
    'up:neutral': '종목 {a}가 함께 올랐습니다. 다만 추세 판정은 중립이고, 50일선 위 종목은 {b}입니다.',
    'up:burden': '종목 {a}가 올랐어도 추세 회복까지는 멀었습니다. 50일선 위 종목은 {b}에 머뭅니다.',
    'up:narrow-favorable': '상승이 {uof}에 몰렸습니다(오른 종목 {a}). 50일선 위 종목은 {b}로 많습니다.',
    'up:narrow-neutral': '나스닥 100은 올랐지만 S&P 500에서 오른 종목은 {a}였습니다. 50일선을 웃도는 종목은 {b}로 집계됐습니다.',
    'up:narrow-burden': '상승이 {uof}에 쏠렸습니다(오른 종목 {a}). 50일선 위 종목은 {b}로 추세 바탕이 약한 편입니다.',
    'flat:favorable': '지수는 크게 움직이지 않았고 종목 {b}가 50일선 위에 있습니다. 오른 종목은 {a}였습니다.',
    'flat:neutral': '지수가 잔잔한 날, 50일선 위 종목은 {b}로 {bw}입니다. 오른 종목은 {a}입니다.',
    'flat:burden': '지수는 잔잔했지만 추세 바탕이 약합니다. 50일선 위 종목은 {b}, 오른 종목은 {a}였습니다.'
  }),
  // State: the 심리 reference row (fear · even · greed). {n}: components read; {f} on the fear side; {g} on the greed side.
  sentiment: Object.freeze({
    // Every cell says why the mood stands where it does (DESIGN §6.2 C5): the share of components on the fear or greed
    // side is the reason, the session's shape the setting.
    'leadDown:fear': '나스닥 100이 동일가중 S&P 500보다 밀렸습니다. 심리 지표 {n} 중 {f}도 공포 쪽입니다.',
    'leadDown:even': '공포에 쫓긴 매도는 아직 넓지 않습니다. 주도주가 크게 내렸어도 심리 지표 {n} 중 공포 쪽이 {f}에 그쳤기 때문입니다.',
    'leadDown:greed': '주도주가 내린 날에도 낙관이 꺾이지 않았습니다. 심리 지표 {n} 중 {g}가 과열 쪽에 남은 탓입니다.',
    'broadDown:fear': '나스닥 100과 동일가중 S&P 500이 함께 내렸습니다. 심리도 약한 이유는 지표 {n} 중 {f}가 공포 쪽인 데 있습니다.',
    'broadDown:even': '고르게 내린 날인데도 공포는 크게 번지지 않았습니다. 심리 지표 {n} 중 공포 쪽이 {f}에 그쳤기 때문입니다.',
    'broadDown:greed': '시장 전체가 내렸는데도 낙관이 남아 있습니다. 심리 지표 {n} 중 {g}가 여전히 과열 쪽인 것이 이유입니다.',
    'up:fear': '나스닥 100은 올랐지만 심리는 위축됐습니다. 그 이유는 지표 {n} 중 {f}가 공포 구간에 있다는 점입니다.',
    'up:even': '오른 날이고 심리도 한쪽으로 기울지 않았습니다. 공포 쪽이 심리 지표 {n} 중 {f}에 머문 것이 이유입니다.',
    'up:greed': '오른 날 심리가 들뜬 쪽으로 기울었습니다. 심리 지표 {n} 중 {g}가 과열 쪽까지 올라 있는 영향입니다.',
    'flat:fear': '지수는 잔잔했어도 공포는 풀리지 않았습니다. 이유는 심리 지표 {n} 중 {f}가 공포 구간에 남은 데 있습니다.',
    'flat:even': '지수도 심리도 한쪽으로 기울지 않은 날입니다. 공포 쪽이 심리 지표 {n} 중 {f}에 그쳐 어느 쪽도 주도하지 못했습니다.',
    'flat:greed': '지수는 잔잔했지만 심리는 들뜬 쪽입니다. 심리 지표 {n} 중 {g}가 과열 쪽에 올라 있는 영향입니다.'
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
  // {rw}: on a neutral axis, what the 20-session change and the year-range position say (rateNeutralWords) — a neutral
  // 10-year near the top of its year with "장기 금리가 더한 부담은 없습니다" read as all clear (12/10, 72% of its range).
  fxbond: Object.freeze({
    'day:favorable': '{d.date} 10년 금리가 하루 {d}, 평소의 {x} 움직였습니다. 20거래일로는 내려와 부담을 덜었습니다.',
    'day:neutral': '{d.date} 10년 금리가 하루 {d}, 평소의 {x} 움직였습니다. 20거래일로는 중립입니다.',
    'day:growthScare': '{d.date} 10년 금리가 하루 {d}, 평소의 {x} 움직였습니다. 20거래일로는 내렸는데도 주가는 약합니다.',
    'day:burden': '{d.date} 10년 금리가 하루 {d}, 평소의 {x} 움직였습니다. 20거래일로는 부담 구간입니다.',
    'flat:favorable': '10년 금리가 내려와 할인율 부담이 줄었습니다. {r.date}까지 20거래일 {r}입니다.',
    'flat:neutral': '10년 금리는 중립 구간이고 {rw}. {r.date}까지 20거래일 {r}입니다.',
    'flat:growthScare': '10년 금리가 내렸는데 주가가 약해 성장 걱정 쪽입니다. {r.date}까지 20거래일 {r} 움직였습니다.',
    'flat:burden': '10년 금리가 먼 미래 이익에 기대는 성장주 값을 깎는 구간입니다. {r.date}까지 20거래일 {r}로 부담이 이어집니다.',
    'down:favorable': '주가는 내렸지만 할인율 쪽 부담은 덜었습니다. 10년 금리는 20거래일 {r}로 내려왔습니다.',
    'down:neutral': '주가는 내렸고 장기 금리는 {rw}. 10년 금리 영향은 중립입니다(20거래일 {r} 변동).',
    'down:growthScare': '금리가 내렸는데도 주가가 빠져, 성장 걱정이 앞섭니다. 10년 금리 20거래일 변화는 {r}였습니다.',
    'down:burden': '금리 부담과 주가 하락이 겹쳤습니다. 10년 금리는 부담 구간입니다(20거래일 {r}).',
    'up:favorable': '금리가 내려와 주가 상승을 받칩니다. 10년 금리는 20거래일 {r}로 내려왔습니다.',
    'up:neutral': '주가가 올랐고 장기 금리는 {rw}. 10년 금리 영향은 중립입니다(20거래일 {r} 변동).',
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

// A 20-session move of the 10-year under this many bp is "거의 그대로" (a fifth of the axis's ±25bp line).
export const RATE_FLAT_BP = 5;

/**
 * What a neutral 10-year says in words: its 20-session change (bp) and, when known, its year-range position (0-1 or
 * 0-100). Near the top of its year the level is said even when the month eased; otherwise the change alone.
 */
export function rateNeutralWords(change20Bp, position = null) {
  const move = moveBand(change20Bp, RATE_FLAT_BP);
  if (!move) return '';
  const pct = typeof position === 'number' && position <= 1 ? position * 100 : position;
  if (rangeBand(pct)?.id === 'upper') {
    return { up: '한 달 새 조금 올라 1년 범위 위쪽에 있습니다', flat: '한 달째 1년 범위 위쪽에 머뭅니다', down: '조금 내려왔지만 1년 범위 위쪽에 머뭅니다' }[move];
  }
  return { up: '조금 올랐지만 부담 기준 아래입니다', flat: '한 달 새 거의 그대로입니다', down: '한 달 새 조금 내려왔습니다' }[move];
}

const valueOf = (slot) => (Array.isArray(slot?.figures) && Number.isFinite(slot.figures[0]?.value) ? slot.figures[0].value : null);

/**
 * The word slots of a screen's sentence, each read off the claim it sizes: `slots` are the reader's claims (screen-tie.js),
 * `bands` the values a reader holds but does not print (금리: `position`, the 10-year's year-range position). A slot whose
 * value is missing is '' — a reader that returned a state always holds the claims its sentences size.
 */
export function screenTieWordSlots(screen, slots = {}, bands = {}) {
  if (screen === 'breadth') {
    const up = valueOf(slots.a), above = valueOf(slots.b);
    const down = up == null ? null : 100 - up;
    return { dsub: shareSubject(down), dof: shareOf(down), uof: shareOf(up), bw: shareWord(above) };
  }
  if (screen === 'fxbond') return { rw: rateNeutralWords(valueOf(slots.r), bands?.position ?? null) };
  return {};
}
