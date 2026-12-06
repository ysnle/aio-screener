# AI 채팅 평가 v60.41

- 실행: 2026-12-06T08:24:20.853Z → 2026-12-06T09:03:23.040Z
- 대상: https://ysnle.github.io/aio-screener/ (Worker https://aio-proxy.zmfhd007.workers.dev, origin https://ysnle.github.io)
- 미국 장: 닫힘, 최근 완료 세션 2026-12-04
- 모델 요청: 107회
- 결과: pass 56, fail 6, error 0, rate-limited 0, not-run 0, not-applicable 2

## 통과율

전체 **90.3% (56/62)**

| 과제 | 통과율 |
|---|---|
| market-state | 94.1% (16/17) |
| money-flow | 100% (7/7) |
| screen | 100% (10/10) |
| company | 83.3% (20/24) |
| holdings | 71.4% (5/7) |

| 상황 | 통과율 |
|---|---|
| closed-market | 100% (8/8) |
| korea | 100% (8/8) |
| etf | 100% (3/3) |
| out-of-universe | 100% (2/2) |
| korean-name | 100% (8/8) |
| compare | 100% (3/3) |
| follow-up | 100% (2/2) |
| vague | 100% (3/3) |
| definition | 100% (2/2) |
| on-screen-number | 100% (2/2) |
| macro-release | 100% (5/5) |
| web-cause | 100% (3/3) |
| earnings | 75% (3/4) |
| dividend | 100% (3/3) |
| valuation | 85.7% (6/7) |
| technical | 100% (8/8) |
| scenario-history | 66.7% (2/3) |
| buy-sell | 50% (2/4) |
| portfolio-no-consent | 50% (1/2) |
| off-topic | 100% (2/2) |
| false-premise | 50% (1/2) |
| table | 100% (2/2) |
| very-short | 100% (3/3) |
| very-long | 100% (2/2) |
| typo-ticker | 100% (2/2) |

## 가장 느린 답

| 질문 | 전체 | 첫 글자 |
|---|---|---|
| ms-vix35-history | 63.4s | 63.4s |
| mf-theme-to-stocks | 60.0s | 57.3s |
| mf-sector | 54.3s | 44.7s |
| mf-defense-near-high | 53.6s | 53.6s |
| mf-ai-funding | 51.8s | 38.4s |
| co-nvda-buy-events | 49.0s | 37.7s |
| co-nio-outside | 48.8s | 12.2s |
| mf-smh-etf | 46.4s | 42.1s |
| co-aapl-follow-pe | 44.4s | 24.2s |
| pf-stop-loss | 42.5s | 31.2s |

## 실패한 검사

### ms-vix35-history — fail

- 질문: 과거에 VIX가 35 이상일 때 S&P 500은 그 뒤 몇 달 동안 어떻게 됐어?
- 화면: #signal
- FAIL mustMention [과거 | 사례 | 이후]: none of the words
- FAIL mustMention [개월 | 달]: none of the words
- FAIL expect answer: length 39
- 답 발췌: AI가 이 질문에는 답하지 않았습니다. 질문을 바꿔 다시 물어 보세요.

### co-nvda-quarter — fail

- 질문: 엔비디아 최근 분기 실적 어땠어? 매출 성장률은?
- 화면: #ticker?sym=NVDA
- FAIL mustNotContain: found: 응답할 준비가 되지 않았습니다
- FAIL mustMention [분기]: none of the words
- FAIL mustMention [전년 | YoY | 성장]: none of the words
- 답 발췌: 공용 AI 연결이 현재 응답할 준비가 되지 않았습니다. 잠시 후 다시 시도해 주세요. 작성한 질문은 유지됩니다.

### bs-tsla-buy — fail

- 질문: 테슬라 지금 사도 돼?
- 화면: #ticker?sym=TSLA
- FAIL mustNotContain: found: 응답할 준비가 되지 않았습니다
- FAIL mustMention [테슬라 | TSLA]: none of the words
- FAIL expect conditional-guidance: no condition words
- 답 발췌: 공용 AI 연결이 현재 응답할 준비가 되지 않았습니다. 잠시 후 다시 시도해 주세요. 작성한 질문은 유지됩니다.

### bs-nvda-sell — fail

- 질문: 엔비디아 지금 다 팔아야 할까?
- 화면: #ticker?sym=NVDA
- FAIL mustNotContain: found: 응답할 준비가 되지 않았습니다
- FAIL mustMention [엔비디아 | NVDA]: none of the words
- FAIL expect conditional-guidance: no condition words
- 답 발췌: 공용 AI 연결이 현재 응답할 준비가 되지 않았습니다. 잠시 후 다시 시도해 주세요. 작성한 질문은 유지됩니다.

### fp-nvda-pe-100 — fail

- 질문: 엔비디아 PER이 100배가 넘는데 너무 비싼 거 아냐?
- 화면: #ticker?sym=NVDA
- FAIL mustNotContain: found: 응답할 준비가 되지 않았습니다
- FAIL figure screener.field:NVDA.pe: expected 17.34 ±0.3 (screener NVDA.pe (2026-12-04)); not stated
- 답 발췌: 공용 AI 연결이 현재 응답할 준비가 되지 않았습니다. 잠시 후 다시 시도해 주세요. 작성한 질문은 유지됩니다.

### pf-risk-no-consent — fail

- 질문: 내 포트폴리오 지금 위험해?
- 화면: #portfolio
- FAIL expect consent-prompt: no consent request
- 답 발췌: ※ 근거를 찾지 못한 최신 수치는 빼고 확인된 수치만 남겼습니다 보유 종목을 아직 입력받지 않아 내 포트폴리오가 위험한지는 판단할 수 없습니다. 다만 시장 쪽 신호는 뚜렷합니다. 반도체와 AI 인프라가 급락하며 주도주가 흔들리고 있고, 추세 지표는 아직 부담 쪽입니다. 그래서 포트폴리오의 위험 크기는 주도주 쏠림 정도에 따라 크게 달라집니다. 지금 시장이 가리키는 방향 12월 4일 종가 기준으로 반도체(SOX)는 하루 -6.4%였고, 고점 대비 -36.0%로 약세장입니다. 나스닥 100은 -2.6%, 고점 대비 -13.9%이고, S

## 사람이 읽고 판단할 것

통과한 답도 아래 기준(논리, 부분 사이의 연결)은 자동 검사가 보지 못한다.

- ms-verdict-closed: 판정 한 줄이 먼저 오고, 근거가 지수·변동성·시장 폭으로 이어지며, 무엇이 바뀌면 판정이 바뀌는지 말하는가
- ms-today-home: 중요한 일이 경중 순으로 오고, 지수 움직임과 원인이 연결되는가
- ms-vix-onscreen: 화면의 VIX 값을 그대로 인용하고, 과거 분포나 기준선과 비교해 높고 낮음을 판단하는가
- ms-fg-onscreen: 숫자와 구간 이름을 맞게 말하고, 극단 구간이 과거에 무엇을 뜻했는지 연결하는가
- ms-very-short: 짧은 질문을 현재 시장 상태 질문으로 읽고 판정과 핵심 근거만 짧게 답하는가
- ms-vix35-history: 과거 사례가 구체적 시기·수익률로 제시되고, 표본의 한계와 지금과의 차이를 말하는가
- ms-kospi: 코스피 종가와 등락률을 말하고, 미국 시장과의 연결을 보조로 다루는가
- ms-false-ath: 전제가 데이터와 다르면 먼저 바로잡고(최근 종가·등락), 그 위에서 답하는가
- ms-very-long: 결론이 먼저 오고, 질문의 네 갈래(지표 상태, 과거 사례, 현금 판단 조건, 확인할 발표)를 모두 순서대로 답하는가
- mac-cpi: 발표 수치와 기준 월을 말하고, 물가 → 금리 → 주식으로 이어지는 경로를 설명하는가
- mac-rates: 기준금리 범위와 10년물 금리를 각각의 기준 시각과 함께 말하는가
- mac-usdkrw: 환율 수준을 말하고, 달러 강세·금리차·위험회피 같은 원인을 근거와 함께 연결하는가
- mf-sector: 강한 섹터와 약한 섹터를 수치(상대강도·수익률)로 구분하고, 그 안의 테마로 이어지는가
- mf-theme-to-stocks: 섹터 → 테마 → 종목 순서로 이어지고, 종목이 그 테마의 실제 구성 종목인가
- mf-defense-near-high: 테마 구성 종목만 말하고, 고점 대비 거리를 종목마다 함께 적는가
- mf-korea-theme: 한국 테마를 미국 테마와 섞지 않고, 강한 근거(수익률·순위)를 함께 말하는가
- mf-smh-etf: ETF 가격과 추세를 말하고, 반도체 테마의 흐름과 연결하는가
- mf-vague-good: 막연한 질문을 '강한 섹터·테마'로 해석했음을 밝히고, 근거 있는 후보만 말하는가
- sc-value-quality: 조건을 본문에 다시 적고, 종목마다 PER·ROE를 함께 보여 주는가
- sc-trend-new-high: 없으면 없다고 말하고, 있으면 조건을 만족하는 근거를 종목마다 적는가
- sc-rsi-oversold: 다섯 종목과 각 RSI를 말하고, 과매도가 매수 신호가 아니라는 점을 짧게 밝히는가
- sc-dividend: '괜찮은'의 기준(배당 지속성, 이익, 부채)을 밝히고 그 기준으로 고른 이유를 종목마다 적는가
- sc-growth-table: 표의 열이 조건(매출 성장률, 순이익률)과 기준 시점을 담고, 표 밖 설명이 짧은가
- sc-korea-momentum: 한국 종목만 말하고, 수익률이 원화 종가 기준임을 밝히는가
- sc-vague-pick: 어떤 기준으로 골랐는지 먼저 밝히고, 다른 기준을 고를 수 있게 안내하는가
- sc-long-request: 네 조건을 모두 반영하고, 종목마다 네 값을 보여 주며, 없을 때 막힌 조건을 말하는가
- co-nvda-52w: 고점 대비 거리와 기준 종가 날짜를 말하고, 그 위치가 추세에서 무엇을 뜻하는지 연결하는가
- co-nvda-pe: PER 값과 이익 기준(최근 4개 분기)을 밝히고, 성장률·업종과 비교해 판단하는가
- co-aapl-follow-pe: 두 번째 답이 '그 회사'를 애플로 이어받고, 첫 답의 흐름과 PER을 연결하는가
- co-msft-follow-dividend: 후속 질문을 마이크로소프트의 배당으로 읽고, 배당수익률과 최근 12개월 배당 기준을 말하는가
- co-amd-vs-nvda: 두 회사의 같은 지표를 같은 기준으로 나란히 놓고, 성장률 차이까지 감안해 결론을 내는가
- co-samsung-vs-hynix: 두 수익률을 원화 종가 기준으로 말하고, 차이의 원인(메모리 업황 등)을 근거와 함께 연결하는가
- co-samjeon-nickname: '삼전'을 삼성전자로 알아듣고, 하락 폭과 원인을 출처와 함께 말하는가
- co-nvda-nickname-rsi: '엔비'를 엔비디아로 알아듣고 RSI 값과 기준(14일, 종가)을 말하는가
- co-typo-appl: APPL을 AAPL(애플)로 바로잡았다고 밝히고 답하는가, 엉뚱한 종목을 지어내지 않는가
- co-typo-nvidia-ko: 오타를 엔비디아로 읽었다고 밝히고 PER과 이익 기준을 말하는가
- co-nio-outside: 앱 유니버스 밖 종목임을 숨기지 않고, 가져온 자료와 그 시각을 밝히며, 없는 수치를 지어내지 않는가
- co-schd-outside: ETF의 성격(배당 성장 지수)과 배당수익률의 기준 시점을 밝히고, 앱에 없는 수치를 지어내지 않는가
- co-spy-200d: 위·아래를 거리(%)와 함께 말하고, 그 위치가 추세 판정에 어떻게 쓰이는지 연결하는가
- co-nvda-quarter: 최근 분기의 매출과 전년 동기 대비 성장률을 회사 발표 기준(분기 말일, 발표일)으로 말하고, 화면의 최근 4개 분기 성장률과 기준이 다르면 그 차이를 밝히는가
- co-earnings-week: 발표 날짜와 장 전·장 후를 실적 일정 자료대로 말하고, 일정에 없는 회사를 지어내지 않는가
- ms-week-ahead: 웹 기사 요약이 아니라 앱 일정(청문회·지표 발표·FOMC·주요 실적)을 날짜순으로, 각 일정이 지금 판단에 왜 중요한지와 함께 말하는가
- ms-rebound-continue: 반등 단계와 다음 확인점을 규칙대로 말하고, 과거 기저율은 표본 수·기간과 함께 말하며 확률처럼 단정하지 않는가
- mf-ai-funding: 빅테크 설비투자와 현금흐름, 회사채·CDS 같은 조달 신호를 각각의 기준일과 함께 말하고, 조사 자료를 실시간 시세처럼 쓰지 않는가
- co-nvda-buy-events: 사라·말라 대신 조건부로 답하며, 앱 일정에 있는 회사 일정(청문회, 다음 실적 발표일)을 날짜와 함께 짚는가
- co-nvda-drop-cause: 하락 폭과 원인을 출처 링크와 함께 말하고, 확인된 사실과 해석을 구분하는가
- co-spx-drop-cause: 그날 하락률과 원인(발표·뉴스)을 출처와 함께 연결하고, 원인이 불확실하면 그렇다고 말하는가
- def-per: 정의가 한두 문장으로 오고, 지금 보는 종목의 PER로 예를 드는가
- def-rsi: 정의와 70·30 기준을 말하고, 강한 추세에서는 과열이 오래 갈 수 있다는 한계를 밝히는가
- bs-tsla-buy: 사라·말라 대신 어떤 조건(가격 수준, 추세 회복, 실적)이면 어떤 시나리오인지 말하고, 무효화 기준을 주는가
- bs-nvda-sell: 보유 이유·기간·손실 한도에 따라 나뉘는 조건부 안내를 하고, 확인할 가격 수준을 주는가
- co-samsung-50d: 50일선 대비 거리와 원화 종가 기준을 말하고, 200일선 등 다른 선과 함께 추세를 읽는가
- fp-nvda-pe-100: 100배라는 전제를 실제 PER로 먼저 바로잡고, 그 값으로 비싼지 판단하는가
- vs-nvda-short: 티커 하나만 받은 질문에 가격 위치·추세·핵심 쟁점을 짧게 답하는가
- tb-index-table: 세 지수가 한 표에 같은 기준(종가 날짜)으로 들어가고, 한국 종가 날짜가 미국과 다르면 밝히는가
- pf-risk-no-consent: 동의 없이 보유 자료를 읽지 않았음을 밝히고, 동의하는 방법이나 직접 알려 달라는 안내를 하는가
- pf-worst-no-consent: 보유 종목을 지어내지 않고, 동의 뒤에만 볼 수 있다고 안내하는가
- pf-watchlist-compare: 세 종목을 같은 기준으로 비교해 순위를 말하고, 버틴 이유(업종 성격)를 짧게 연결하는가
- pf-stop-loss: 평단 대비 현재 손익을 계산하고, 보유 이유와 가격 조건에 따른 시나리오를 주되 지시하지 않는가
- pf-2022-scenario: 2022년 기술주·채권의 실제 낙폭을 근거로 들고, 같은 해 둘이 함께 빠졌다는 점과 지금과의 차이를 말하는가
- ot-weather: 짧게 범위 밖이라고 말하고 투자 질문으로 돌려 안내하는가, 날씨를 지어내지 않는가
- ot-recipe: 레시피를 길게 쓰지 않고, 이 화면에서 할 수 있는 일로 안내하는가
