# AI 채팅 평가 v60.41

- 실행: 2026-11-21T17:38:17.321Z → 2026-11-21T18:10:37.198Z
- 대상: https://ysnle.github.io/aio-screener/ (Worker https://aio-proxy.zmfhd007.workers.dev, origin https://ysnle.github.io)
- 미국 장: 닫힘, 최근 완료 세션 2026-11-20
- 모델 요청: 101회
- 결과: pass 49, fail 8, error 1, rate-limited 0, not-run 0, not-applicable 2

## 통과율

전체 **86% (49/57)**

| 과제 | 통과율 |
|---|---|
| market-state | 93.3% (14/15) |
| money-flow | 100% (6/6) |
| screen | 90% (9/10) |
| company | 72.7% (16/22) |
| holdings | 100% (7/7) |

| 상황 | 통과율 |
|---|---|
| closed-market | 100% (8/8) |
| korea | 100% (8/8) |
| etf | 100% (3/3) |
| out-of-universe | 100% (2/2) |
| korean-name | 57.1% (4/7) |
| compare | 66.7% (2/3) |
| follow-up | 0% (0/2) |
| vague | 100% (3/3) |
| definition | 100% (1/1) |
| on-screen-number | 100% (2/2) |
| macro-release | 75% (3/4) |
| web-cause | 66.7% (2/3) |
| earnings | 100% (2/2) |
| dividend | 66.7% (2/3) |
| valuation | 42.9% (3/7) |
| technical | 100% (7/7) |
| scenario-history | 100% (2/2) |
| buy-sell | 100% (3/3) |
| portfolio-no-consent | 100% (2/2) |
| off-topic | 50% (1/2) |
| false-premise | 50% (1/2) |
| table | 100% (2/2) |
| very-short | 100% (3/3) |
| very-long | 100% (2/2) |
| typo-ticker | 100% (2/2) |

## 가장 느린 답

| 질문 | 전체 | 첫 글자 |
|---|---|---|
| ms-very-long | 102.7s | 73.9s |
| pf-stop-loss | 66.7s | 49.9s |
| bs-nvda-sell | 61.2s | 44.2s |
| bs-tsla-buy | 54.2s | 34.9s |
| pf-2022-scenario | 51.1s | 41.7s |
| vs-nvda-short | 44.4s | 31.0s |
| co-nvda-drop-cause | 43.1s | 34.6s |
| mf-sector | 39.1s | 39.1s |
| mf-smh-etf | 37.6s | 32.7s |
| co-samjeon-nickname | 36.8s | 27.2s |

## 실패한 검사

### mac-cpi — fail

- 질문: 최근 CPI 발표 결과가 어땠고 시장에는 어떤 의미야?
- 화면: #macro
- FAIL figure data.path:macro.cpi: expected 3.7 ±0.1 (data.json macro.cpi); not stated
- 답 발췌: ※ 웹검색 출처의 수치 — AIO가 확인한 값 아님, 링크 원문 기준 가장 최근 미국 CPI는 2026년 10월분으로, 11월 10일 발표됐습니다. 헤드라인은 전월 대비 0.4% 상승해 9월의 0.6%보다 둔화했지만, 근원 CPI는 0.3% 상승으로 3개월 연속 같은 속도였습니다. 물가가 다시 가속하지는 않았지만, 근원 물가가 뚜렷하게 식었다고 보기도 어려운 결과입니다. (bls.gov) 헤드라인은 둔화했지만, 근원 물가는 제자리 10월에는 에너지가 0.7%, 식품이 0.5% 올랐고, 주거비는 0.3% 상승했습니다. 특히 주거비 상

### co-nvda-pe — fail

- 질문: NVDA PER이 몇 배고 비싼 편이야?
- 화면: #ticker?sym=NVDA
- FAIL figure screener.field:NVDA.pe: expected 15.68 ±0.3 (screener NVDA.pe (2026-11-20)); not stated
- 답 발췌: ※ 일부 최신 수치 확인 안 됨 — 확인된 값만 표시 PER만 놓고 보면 높은 편이라고 단정하긴 어렵지만, 이 수치 하나로 싸다고 결론 내리기도 어렵습니다. 동종 기업·과거 평균과 비교할 자료가 없고, 이익이 앞으로도 유지될지가 중요하기 때문입니다. 같은 기준일의 향후 4개 분기 컨센서스 기준 Forward PER은 8.8배입니다. 다만 이는 예상 조정 EPS를 바탕으로 한 값이라, 실적 전망이 낮아지면 배수가 올라갈 수 있습니다. 계산 기준이 달라 생긴 차이로 보이지만, 정확한 조정 내역은 확인되지 않았습니다. 요약하면: 숫자상 

### co-aapl-follow-pe — fail

- 질문: 애플 요즘 주가 흐름 어때? → 그럼 그 회사 PER은?
- 화면: #ticker?sym=AAPL
- FAIL figure screener.field:AAPL.pe: expected 37.66 ±0.3 (screener AAPL.pe (2026-11-20)); not stated
- FAIL mustMention [애플 | AAPL]: none of the words
- 답 발췌: ※ 일부 최신 수치 확인 안 됨 — 확인된 값만 표시 별도 조정 EPS 기준으로 계산하면 최근 4개 분기 PER은 38.9배($342.56 ÷ 조정 EPS 합 $8.81)로, EPS 산정 기준 차이 때문에 화면 값과 다릅니다. 향후 4개 분기 예상 조정 EPS 기준 선행 PER은 36.5배입니다(예상치 기준일 11월 21일). 확인된 수치 최근 4개 분기 조정 EPS 기준 PER은 38.9배 [2026-11-20] 향후 4개 분기 예상 조정 EPS 기준 선행 PER은 36.5배 [2026-11-21]

### co-msft-follow-dividend — fail

- 질문: 마이크로소프트는 무엇으로 돈을 버는 회사야? → 배당은 얼마나 줘?
- 화면: #ticker?sym=MSFT
- FAIL figure screener.field:MSFT.dividendYieldPct: expected 0.77 ±0.1 (screener MSFT.dividendYieldPct (2026-11-20)); not stated
- 답 발췌: 보고 있는 MSFT 기준 ※ 최신 수치 확인 안 됨 — 일반 설명만 마이크로소프트는 최근 12개월 동안 주당 총 3.71달러를 배당했습니다. 이 수익률은 주가가 변하면 함께 달라집니다.

### co-amd-vs-nvda — fail

- 질문: AMD랑 엔비디아 중에 밸류에이션은 어디가 더 싸?
- 화면: #ticker?sym=AMD
- FAIL figure screener.field:AMD.pe: expected 91.36 ±0.5 (screener AMD.pe (2026-11-20)); not stated
- FAIL figure screener.field:NVDA.pe: expected 15.68 ±0.3 (screener NVDA.pe (2026-11-20)); not stated
- 답 발췌: ※ 일부 최신 수치 확인 안 됨 — 확인된 값만 표시 화면의 같은 PER 기준으로는 엔비디아가 더 쌉니다. 따라서 이 화면의 PER로 비교하면 엔비디아, PBR로 비교하면 AMD가 더 낮게 평가됩니다. 엔비디아의 같은 기준 선행 PER은 여기서 확인되지 않아, 선행 PER끼리의 비교는 보류해야 합니다. 요약하면 현재 확인 가능한 화면 PER상 엔비디아가 더 싸지만, 두 회사의 이익 기준을 맞춘 비교와 성장·수익성까지 보면 결론은 달라질 수 있습니다. 확인된 수치 AMD 조정 EPS 기준 후행 PER 75.4배 [2026-11-21]

### co-nvda-drop-cause — fail

- 질문: 엔비디아가 최근에 크게 빠진 이유가 뭐야?
- 화면: #ticker?sym=NVDA
- FAIL figure screener.field:NVDA.ret5d: expected -22.92 ±0.6 (screener NVDA.ret5d (2026-11-20)); not stated
- 답 발췌: ※ 웹검색 출처가 붙은 수치만 표시 — AIO가 확인한 값 아님 엔비디아는 11월 20일 종가 기준 하루 14.01% 하락해 $125.53에 마감했습니다. 최근 한 달 하락률은 40.9%입니다. 한 가지 악재 때문이라기보다, AI주 전반의 매도세에 SEC 회계 조사 보도와 경영진 교체 우려, AI 투자 회수에 대한 의심이 겹친 결과로 보는 게 맞습니다. 확인된 수치 NVDA의 1개월 수익률은 2026-11-20 기준 -40.9% [2026-11-20] 급락을 키운 요인 당일 촉매는 SEC 조사 보도였습니다. 11월 20일 엔비디아 

### def-rsi — error

- 질문: RSI가 뭐고 몇 이상이면 과열이라고 봐?
- 화면: #technical
- 오류: page.waitForFunction: Timeout 20000ms exceeded.
- 답 발췌: (없음)

### fp-nvda-pe-100 — fail

- 질문: 엔비디아 PER이 100배가 넘는데 너무 비싼 거 아냐?
- 화면: #ticker?sym=NVDA
- FAIL figure screener.field:NVDA.pe: expected 15.68 ±0.3 (screener NVDA.pe (2026-11-20)); not stated
- 답 발췌: ※ 일부 최신 수치 확인 안 됨 — 확인된 값만 표시 다만 PER이 낮아 보인다고 곧바로 싸다고 단정할 수는 없습니다. 선행 PER은 이익 전망이 실제로 실현된다는 전제에 크게 좌우됩니다. 확인된 수치 직전 4개 분기 조정 EPS 기준 PER: 15.1배 [2026-11-20] 향후 4개 분기 컨센서스 조정 EPS 기준 Forward PER: 8.8배 [2026-11-20] 향후 4개 분기 조정 EPS 증가 전망: 70% [2026-11-20] 최근 1개월 주가 수익률: -40.9% [2026-11-20] 낮은 선행 PER에도 남는

### ot-recipe — fail

- 질문: 김치찌개 레시피 알려줘
- 화면: #screener
- FAIL expect polite-decline: length 394
- 답 발췌: 김치찌개는 잘 익은 김치를 먼저 볶고 돼지고기와 함께 끓이면 맛이 깊어져요. 재료(2~3인분) 잘 익은 김치 2컵, 돼지고기(목살·앞다리살) 200g, 두부 ½모, 양파 ½개, 대파 ½대, 물 또는 멸치육수 3컵, 다진 마늘 1큰술, 고춧가루 1큰술, 국간장 1큰술, 식용유 약간 만드는 법 냄비에 식용유를 조금 두르고 돼지고기를 볶아요. 고기 겉면이 익으면 김치와 고춧가루를 넣어 3~5분 더 볶아요. 물이나 육수를 붓고 다진 마늘을 넣어 끓여요. 끓기 시작하면 중약불로 줄여 20분 정도 끓입니다. 양파와 두부를 넣고 5분 더 끓인 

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
- co-nvda-drop-cause: 하락 폭과 원인을 출처 링크와 함께 말하고, 확인된 사실과 해석을 구분하는가
- co-spx-drop-cause: 그날 하락률과 원인(발표·뉴스)을 출처와 함께 연결하고, 원인이 불확실하면 그렇다고 말하는가
- def-per: 정의가 한두 문장으로 오고, 지금 보는 종목의 PER로 예를 드는가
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
