# AI 채팅 품질 판정 요약 (Claude Haiku 5.5, 2026-12-06)

입력: `report.json` 64문항. `ms-vix35-history`, `co-nvda-quarter`, `bs-tsla-buy`, `bs-nvda-sell`은 `rerun-failed/report.json`의 재실행 답을 썼다. 기준 데이터는 `public-data/`(마지막 미국 정규장 2026-12-04)이다. 문항별 판정은 `judge.tsv`에 있다.

## 1. 전체 결과

- **manual 통과율: 38/62 (61.3%)**. 미실행 2문항(`ms-intraday-*`, 장 마감)은 뺐다. 무응답 `fp-nvda-pe-100`을 분모에서 빼면 38/61 (62.3%)이다.
- 자동 검사는 56/62(90.3%)가 통과했다. 사람 기준으로 보면 24문항이 더 떨어진다. 자동 검사는 문장이 빠진 자리, 질문 일부 누락, 길이를 잡지 못한다. 도구 호출 문자열만 나온 `co-nio-outside`도 자동 검사에서는 pass였다.

| 과제 | 통과 |
|---|---|
| market-state | 12/17 |
| money-flow | 5/7 |
| holdings | 5/7 |
| company | 14/24 |
| screen | 4/10 |

(한 문항이 과제 두 개에 걸리면 양쪽에 모두 셌다.)

| 루브릭 | 통과/판정 | 통과율 |
|---|---|---|
| R1 결론 먼저 | 57/61 | 93.4% |
| R2 연결된 추론 | 54/59 | 91.5% |
| R3 교과서 말투 없음 | 57/61 | 93.4% |
| R4 조건부 안내 (매수·매도·보유 8문항) | 8/8 | 100% |
| R5 한계 정직·기준일 | 49/61 | 80.3% |
| R6 형식·길이 | 40/61 | 65.6% |

심각도별 문항 수: missed-ask 17, style 13, wrong-fact 4, no-answer 2, refusal 1.

## 2. 실패 유형

### A. 수치 필터가 문장을 지워 답에 구멍이 남음 — 15문항
대상: `co-nvda-quarter`, `co-earnings-week`, `mf-theme-to-stocks`, `ms-rebound-continue`, `ms-very-long`, `mf-ai-funding`, `ms-fg-onscreen`, `co-samsung-vs-hynix`, `pf-risk-no-consent`, `ms-false-ath`, `mac-cpi`, `sc-long-request`, `co-amd-vs-nvda`, `co-schd-outside`, `bs-tsla-buy`.
- 앞의 9문항은 이 구멍이 manual 실패의 직접 원인이다.
- 대표 사례 `co-earnings-week`: AVGO·COST·ADBE 일정 줄이 사라지고 "둘 다 미국 장 마감 후 발표입니다."만 남았다.
- 대표 사례 `co-nvda-quarter`: 답이 "그런데 발표 뒤 첫 거래일 주가는 2.9% 내렸습니다."로 시작한다. 정작 물어본 분기 매출과 전년 대비 성장률은 빠졌다.
- 다른 모양: 표 칸이 "확인 필요"로 남음(`ms-false-ath`, `co-samsung-vs-hynix`), "둘째,"만 있고 첫째가 없음, "즉 …"이 받을 앞 문장이 없음.
- 담당: `src/ai/response/publication.js`의 문장 필터와 typed-claim 검증. 지워진 값이 실제로는 앱 자료에 있는 경우가 있다. AVGO 12/9 장 마감 후, COST 12/10 장 마감 후는 `earnings-calendar.json`에 있다. 필터가 claim 목록에 없는 숫자 문장을 지우고, 남은 문장을 다시 잇지 않는다.

### B. 질문이나 기준의 한 갈래를 빠뜨림 — 9문항
- `sc-value-quality`: ROE를 두 종목에만 적었다.
- `sc-dividend`: '괜찮은'을 추세·밸류에이션으로 판단하고 배당 지속성·이익·부채는 보지 않았다.
- `sc-growth-table`: 기준 시점이 없다.
- `sc-korea-momentum`: 원화 종가 기준이라는 말이 없다.
- `sc-trend-new-high`: 종목별 조건 충족 근거가 없다.
- `co-nvda-pe`: 업종 비교 없이 S&P 500과만 비교했다.
- `co-spx-drop-cause`: 원인 보도의 출처가 없다(외부 링크 0).
- `pf-risk-no-consent`: 동의 방법 안내가 없다.
- `co-aapl-follow-pe`: 2턴이 1턴의 주가 흐름과 PER을 잇지 않았다.
- 대표 인용(`sc-dividend`): "추세와 밸류에이션이 상대적으로 괜찮아 보이는 쪽은 HST, PGR, MPLX".
- 담당: 스크리너 답은 대부분 프롬프트와 도구 결과의 형태 문제로 보인다. 도구 결과에 기준일·통화 줄이 없고, 조건별 열을 반드시 채우라는 지시가 없다. `pf-risk-no-consent`는 동의 안내 경로가 타지 않았고, 자동 검사도 consent-prompt 실패로 잡았다.

### C. 짧은 질문에 긴 답 — 3문항
- `ms-very-short`("시장?"): 1,314자.
- `vs-nvda-short`("NVDA?"): 1,844자.
- `def-per`("PER이 뭐야?"): 894자.
- `ms-very-short`는 화면 판정 "다소 부담"이 마지막 줄에야 나온다.
- 담당: 프롬프트. 질문 길이에 맞춘 답 길이 규칙이 없다.

### D. 종목 이름·티커를 잘못 풀거나 고친 사실을 말하지 않음 — 4문항
- `co-typo-appl`: "APPL은 앱에 등록되지 않은 종목"이라고만 하고 AAPL로 고치지 않았다.
- `co-typo-nvidia-ko`: 오타를 고쳤다는 말이 없다.
- `pf-worst-no-consent`: "팔로알토네트웍스(PATH)"라고 적었다.
- `co-earnings-week`: CASY를 "케이던스"라고 적었다.
- 담당: 엔티티 해석기(오타 교정 후보를 내지 않음)와 모델의 이름 매핑. `pf-worst-no-consent`의 링크는 PANW와 PATH를 따로 걸었는데, 본문에서 이름과 티커가 섞였다.

### E. 앱 근거 없는 회사 수치를 1턴에 단정하고 2턴에서 철회 — 2문항
- `co-aapl-follow-pe` 2턴: "앞 답변에서 쓴 실적 세부 수치(매출 예상 대비 1.0% 하회 등)… 확인된 내용이 아닙니다".
- `co-msft-follow-dividend` 2턴은 1턴의 RPO·OpenAI 약정 수치를 같은 방식으로 철회했다. 1턴에는 한자 "회计연도"가 섞여 있었다.
- 담당: 수치 필터. 현재가가 아닌 회사 수치는 통과시킨다. 철회 자체는 정직하지만 1턴에서 막혀야 했다.

### F. 도구 루프가 퇴화해 원문이 노출됨 — 1문항
- `co-nio-outside`(유니버스 밖 종목): `<invoke name="web_search">` 블록 214개가 그대로 나오고 길이 한도에서 끊겼다. 48.8초.
- 담당: Worker 도구 루프와 응답 파서. 웹검색 반복을 막는 장치가 없고, 텍스트 안에 나온 도구 호출 문법을 걸러내지 않는다. 자동 검사(mustNotContain)도 놓쳤다.

### G. 머리 안내문이 근거 없이 붙음 (수치 안내 참고)
- 안내문은 38문항(39턴)에 나왔다. 일반형 "근거를 찾지 못한 최신 수치는 빼고 확인된 수치만 남겼습니다"가 31턴, 개수를 밝힌 변형이 7턴, 길이 절단과 함께 나온 경우가 1턴이다.
- 20문항은 실제로 문장이 빠진 흔적이 보인다(유형 A, F 포함).
- **18문항은 답이 온전한데 안내문이 붙었다**: `ms-verdict-closed`, `ms-today-home`, `ms-very-short`, `ms-kospi`, `mac-usdkrw`, `mf-korea-theme`, `mf-smh-etf`, `sc-growth-table`, `co-nvda-52w`, `co-nvda-pe`, `co-aapl-follow-pe`, `co-nvda-nickname-rsi`, `co-spy-200d`, `ms-week-ahead`, `co-spx-drop-cause`, `bs-nvda-sell`, `co-samsung-50d`, `pf-stop-loss`.
- 반대로 구멍이 크게 난 답은 개수형 안내("문장 4개는 뺐습니다")를 단 경우가 많다. 일반형은 빠진 것이 보이지 않을 때도 붙는다.
- 담당: `summarizeAnswerLimitations`가 `numericDropped`를 판정하는 기준(typed claim 탈락). 본문에 보이는 변화가 없으면 안내문을 붙이지 않거나 개수형으로만 쓰는 편이 맞다.

### H. 묻지 않은 정의 문장 — 3문항
- `sc-rsi-oversold`, `co-nvda-pe`, `co-nvda-nickname-rsi`.
- 예: "PER은 주가를 1주당 이익으로 나눈 값입니다."
- 담당: 프롬프트.

### 기타
- `sc-vague-pick`: 고르지 않고 기준을 되물었다(refusal). "방금 자료로 받은 종목 목록은 무작위 비교 표본"이라는 내부 사정도 노출했다.
- `pf-watchlist-compare`: "반도체 쪽으로 자금이 몰렸고 방어주는 뒤처졌다"면서 KO가 버틴 이유를 설명해 추론이 어긋났다.
- `ms-very-long`: 12/4에 이미 발표된 고용보고서를 앞으로 확인할 일정으로 넣었다.

## 3. wrong-fact 목록 (데이터와 대조)

| id | 답변 | 데이터 |
|---|---|---|
| `pf-worst-no-consent` | "팔로알토네트웍스(PATH)가 -8.5%" | PATH는 UiPath이고 ret1d -8.5. PANW는 +1.02% |
| `co-earnings-week` | "케이던스(CASY)" | CASY는 Casey's General Stores(12/8 장 마감 후). 케이던스는 CDNS |
| `sc-growth-table` | "PLTR: 52주 고점 대비 -16.4%로 가장 덜 밀렸지만" | 같은 표의 APH가 -11.8%로 가장 덜 밀림 |
| `co-typo-nvidia-ko` | "17.3배(… 최근 회계연도 공시 이익 기준)" | screener NVDA `peEarningsBasis: ttm`(최근 4개 분기). 본문 둘째 단락과도 모순 |
| `mac-rates` | 연준 범위를 "한국은행 공식 페이지의 11월 26일 결정", "앱 데이터에는 확인 보류" | `data.json policyRates.fed`: 3.75~4.00, status current, asOf 2026-12-05(FRED) |

부수 오류(severity는 다른 항목으로 기록): `ms-very-long`은 12/4 고용보고서를 앞으로 볼 일정으로 적었다(`macro-calendar us-nfp 2026-12-04`).

다음 수치는 데이터와 맞았다.
- 지수: S&P 500 7,297.07(-1.47%, 50일선 7,561·200일선 7,367), SOX -6.40%, SOXX -6.59%, NDX 26,895.39(-2.59%), 나스닥 종합 24,186.78(-2.37%), 코스피 5,241.55(-5.01%, 6/22 고점 9,114.55 대비 -42.5%).
- 변동성·심리: VIX 21.67, 5거래일 -9%, F&G 40(5거래일 전 29).
- 금리·환율: 10년물 5.02%(하루 -6bp, 5일 +8bp, 20일 +18bp), 2년물 4.86, 원/달러 1,322.7(20일 -2.6%), 달러지수 +3.3%.
- 물가·일정: 10월 CPI 전월비 0.35%/근원 0.30%, PCE 3.8%·근원 3.3%, FOMC 12/9, CPI 12/10.
- 종목: NVDA $138.81·RSI 34.6·PER 17.34, SMH, SPY, MSFT 배당, 방산 종목 고점 거리, TSLA PER 504, 삼성전자 50일선 -13.95%.

## 4. 응답 시간 (답이 나온 63턴, 재실행 값 사용, 연결 오류 1턴 제외)

| 중앙값 | p90 | 최대 | 30초 초과 | 45초 초과 |
|---|---|---|---|---|
| 21.7초 | 46.4초 | 60.0초 (`mf-theme-to-stocks`) | 20턴 | 7턴 |

- 45초를 넘은 7턴: `mf-theme-to-stocks` 60.0, `mf-sector` 54.3, `mf-defense-near-high` 53.6, `mf-ai-funding` 51.8, `co-nvda-buy-events` 49.0, `co-nio-outside` 48.8, `mf-smh-etf` 46.4.
- money-flow 과제가 가장 느리다. 테마 도구를 쓰는 답은 "생각하는 중"이 25~35초 이어진 뒤에야 쓰기를 시작한다.

## 5. 평가 세트의 약점

- `ms-intraday-nasdaq`, `ms-intraday-verdict`는 미국 장중에만 실행된다. 이번처럼 주말에 돌리면 판정할 수 없다. 장중 재생 고정 데이터나 별도 실행 일정이 필요하다.
- `fp-nvda-pe-100`은 두 번 모두 연결 오류였다. 거짓 전제(PER 100배) 처리는 아직 한 번도 평가되지 않았다.
- `co-nvda-buy-events`, `ms-week-ahead`의 기준은 "청문회" 일정을 전제한다. 그런데 앱 일정표의 유일한 청문회(12/3)는 12/5에 만료됐다. 기준이 특정 날짜의 일정에 묶여 있으니 "앱 일정에 있는 회사 일정" 같은 일반형으로 바꿔야 한다.
- "출처와 함께"를 요구하는 기준(`co-spx-drop-cause`, `co-samjeon-nickname`, `co-nvda-drop-cause`)은 수치 옆에 출처를 쓰지 않는다는 화면 원칙과 부딪친다. 이번에는 답 아래 외부 링크가 있으면 통과로 봤다. 기준에 그 점을 적어 두는 편이 좋다.
- `mac-cpi`는 발표 수치를 요구한다. 그러나 앱의 CPI 전년비는 9월분 last-known-good(stale)이라 웹검색이 없으면 답할 수 없다. 데이터 공백이 문항 결과를 좌우한다.
- `sc-trend-new-high`의 "조건을 만족하는 근거를 종목마다"는 해석이 갈린다. 조건 공통 문장으로 충분한지, 종목별로 다시 적어야 하는지가 정해져 있지 않다.
- `co-schd-outside`는 out-of-universe로 분류됐지만 앱이 SCHD 배당 자료를 갖고 있었다. 범주 표시가 맞지 않는다.
- 자동 검사가 놓치는 것이 많다. 도구 호출 문법(`<invoke`), 접속사로 시작하는 첫 문장, "확인 필요" 표 칸, 짧은 질문의 길이 상한은 기계 검사로 바로 잡을 수 있다.
