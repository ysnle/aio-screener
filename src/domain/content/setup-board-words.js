// The setup board's fixed words (technical/setup-board.js): the ladder's state words, the short reasons a row falls
// short, the 200-day bands and one caption per visual. Conditional wording only — a state names where a chart stands,
// never an order.
// Face names (src/domain/content/face-terms.js): the trend template is 추세 조건, a base 바닥 다지기, a pivot 돌파 가격.
export const SETUP_STATE_WORDS = Object.freeze({
  ready: '돌파 대기',
  base: '바닥 다지기 완료',
  template: '추세 조건 통과'
});

// One short reason per unmet check or setup condition, in the order the ladder reads them.
export const SETUP_REASON_WORDS = Object.freeze({
  aboveLongLines: '150·200일선 아래',
  line150Over200: '150일선 < 200일선',
  line200Rising: '200일선 하락',
  line50OverLong: '50일선 약함',
  above50: '50일선 아래',
  offLow: '52주 저점 근처',
  nearHigh: '52주 고점과 멂',
  relativeStrength: '지수보다 약함',
  noBase: '바닥 다지기 없음',
  abovePivot: '돌파 가격 위',
  farFromPivot: '돌파 가격까지 멂',
  stopWide: '마지막 눌림 깊음',
  volumeNotDry: '거래량 안 마름'
});

export const SETUP_BOARD_WORDS = Object.freeze({
  templateLabel: '상승 추세 조건',
  indexLabel: '상승 추세 조건',
  tiles: Object.freeze({ template: '추세 조건 통과', base: '추세 조건 + 바닥 다지기', ready: '돌파 대기' }),
  tileNotes: Object.freeze({ template: '8개 조건 모두', base: '바닥 다지기 완료', ready: '돌파 가격 5% 이내, 틀렸을 때 손실 폭 8% 이하' }),
  sectorTitle: '업종별 추세 조건 통과',
  sectorCaption: '막대 전체 = 추세 조건 통과, 진한 부분 = 그중 바닥 다지기 완료',
  defensive: '방어',
  themeTitle: '200일선 대비 위치',
  themeCaption: '강한 순, 테두리 색 = 200일선 거리 구간',
  candidatesTitle: '돌파 대기 후보',
  candidatesCaption: '시장이 돌아설 때 먼저 볼 후보',
  pivot: '돌파 가격까지',
  stop: '틀렸을 때 손실 폭',
  rs: '시장 대비 강도',
  contractions: '흔들림이 줄어든 정도',
  volume: '거래량(20일 평균 대비)',
  earnings: '다음 실적',
  waiting: '추세 조건 판정 전'
});
