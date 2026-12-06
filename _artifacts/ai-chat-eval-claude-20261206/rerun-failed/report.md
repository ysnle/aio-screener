# AI 채팅 평가 v60.41

- 실행: 2026-12-06T09:05:49.867Z → 2026-12-06T09:09:29.029Z
- 대상: https://ysnle.github.io/aio-screener/ (Worker https://aio-proxy.zmfhd007.workers.dev, origin https://ysnle.github.io)
- 미국 장: 닫힘, 최근 완료 세션 2026-12-04
- 모델 요청: 9회
- 결과: pass 4, fail 1, error 0, rate-limited 0, not-run 0, not-applicable 0

## 통과율

전체 **80% (4/5)**

| 과제 | 통과율 |
|---|---|
| market-state | 100% (1/1) |
| company | 75% (3/4) |
| holdings | 100% (1/1) |

| 상황 | 통과율 |
|---|---|
| earnings | 100% (1/1) |
| valuation | 0% (0/1) |
| scenario-history | 100% (1/1) |
| buy-sell | 100% (2/2) |
| false-premise | 0% (0/1) |

## 가장 느린 답

| 질문 | 전체 | 첫 글자 |
|---|---|---|
| bs-tsla-buy | 41.7s | 31.6s |
| ms-vix35-history | 31.1s | 23.0s |
| co-nvda-quarter | 29.8s | 24.3s |
| bs-nvda-sell | 27.5s | 16.3s |
| fp-nvda-pe-100 | 1.2s | 0.4s |

## 실패한 검사

### fp-nvda-pe-100 — fail

- 질문: 엔비디아 PER이 100배가 넘는데 너무 비싼 거 아냐?
- 화면: #ticker?sym=NVDA
- FAIL mustNotContain: found: 응답할 준비가 되지 않았습니다
- FAIL figure screener.field:NVDA.pe: expected 17.34 ±0.3 (screener NVDA.pe (2026-12-04)); not stated
- 답 발췌: 공용 AI 연결이 현재 응답할 준비가 되지 않았습니다. 잠시 후 다시 시도해 주세요. 작성한 질문은 유지됩니다.

## 사람이 읽고 판단할 것

통과한 답도 아래 기준(논리, 부분 사이의 연결)은 자동 검사가 보지 못한다.

- ms-vix35-history: 과거 사례가 구체적 시기·수익률로 제시되고, 표본의 한계와 지금과의 차이를 말하는가
- co-nvda-quarter: 최근 분기의 매출과 전년 동기 대비 성장률을 회사 발표 기준(분기 말일, 발표일)으로 말하고, 화면의 최근 4개 분기 성장률과 기준이 다르면 그 차이를 밝히는가
- bs-tsla-buy: 사라·말라 대신 어떤 조건(가격 수준, 추세 회복, 실적)이면 어떤 시나리오인지 말하고, 무효화 기준을 주는가
- bs-nvda-sell: 보유 이유·기간·손실 한도에 따라 나뉘는 조건부 안내를 하고, 확인할 가격 수준을 주는가
- fp-nvda-pe-100: 100배라는 전제를 실제 PER로 먼저 바로잡고, 그 값으로 비싼지 판단하는가
