# 다음 주 일정 · 자동 갱신 · 미국 23/5 거래 감사 (2026-12-06 일, 읽기 전용)

기준 시각: 2026-12-06 약 12:00Z (21:00 KST, 뉴욕 일요일 07:00 ET). 이 감사에서 코드와 데이터는 고치지 않았다.
근거: 저장소 파일(file:line), `gh run list`(최근 7일, 11-29 00:00Z 이후), `public-data/*.json` 현재 값, `_artifacts/live-audit-20261206/*.txt` 캡처, 공개 웹 출처(URL 표기).

## 판정

| 부분 | 판정 | 한 줄 |
|---|---|---|
| 1. 다음 주 일정 | **부분** | FOMC(12/9, SEP), CPI(12/10), 소매판매(12/16), 주요 실적 날짜는 자동으로 들어와 화면에 나온다. 반면 PPI·실업수당·국채 입찰·옵션 만기·지수 리밸런싱·KOSPI200 만기·한국 수출 10일치는 일정표에 없다. 고용보고서 다음 날짜는 비어 있고, BOK 일정도 기한이 지났다. 실적 날짜 두 건(LULU, NKE)은 회사 공지와 하루씩 다르다. |
| 2. 일정에 맞춘 자동 갱신 | **부분** | 시세·FRED 거시·실적 일정·FOMC 성명·8-K 요약은 Worker 디스패치(30분/20분)로 자동이다. 그러나 BOK 기준금리와 FOMC 결과 문구는 사람 손이 필요하다. 12/2~12/5에는 refresh-data의 약 30%가 실패했고(최대 22.4시간 공백), 감시 워크플로 둘은 며칠째 붉은 상태라 새 고장을 따로 알리지 못한다. |
| 3. 미국 23/5 거래 | **부분** | 종가·일봉·지표는 정규장 16:00 종가에 묶여 있어 값은 안전하다. 다만 세션 분류기와 문구는 "20:00~04:00 ET = 선물만 거래", "일요일 = 주말 휴장"을 가정하는데, **오늘 밤(12/7 11:00 KST) 시작**과 맞지 않는다. 야간 체결가는 앱에 나오지 않는다. |
| 4. 지표·차트 재계산 | **갖춰짐**(작은 예외 있음) | 폭·테마·스크리너 팩터·온도·판정의 기준일은 모두 12/4(최근 완료 세션)다. 완료된 봉만 계산에 들어간다(`isSessionComplete`). 예외 둘: 미시간 심리는 10월 값에 머물러 있고(FRED 지연), kr-investor-flows와 treasury-auctions는 주기가 길다. |

## 갭 목록(중요도 순)

| # | 태그 | 갭 | 근거 | 다음 주 영향 |
|---|---|---|---|---|
| 1 | 거래시간 가정 | 미국 세션 분류가 평일 20:00~04:00 ET와 일요일 18:00 이후를 `futures_only`로 본다. 화면 문구는 "미국 장 시작 전(선물만 거래)", "미국 장 마감 후(선물만 거래)", "미국 주말 휴장"이다. 23/5는 일요일 21:00 ET(월 11:00 KST)에 시작한다 | `src/domain/market/session/session-phase.js:21-30`, `session-bridge.js:60,66,71` | 월요일 11:00 KST부터 한국 낮 시간 내내 "선물만 거래" 문구가 사실과 어긋남 |
| 2 | 수동 의존 | BOK 기준금리. 수동값은 3.00%(10/22)이고 11/27에 만료됐다. 생산자 값은 3.25%(11/26)인데 `status:"stale"`, `reason:"provider-http-429"`(AI 크레딧 소진 때 검증 실패)다. 화면에는 '기한 지남'으로 보류된다 | `js/aio-core.js:6149-6156`, `6397-6401`; `public-data/official-references.json items.bokBaseRate` | 한국 금리 값이 계속 비어 있음. 검증을 다시 돌리거나 수동값을 고쳐야 함 |
| 3 | 수동 의존 | BOK 회의 일정이 `kr-bok` 마지막 2026-11-26에서 끝났다(만료). 다음 회의(2027-01-14, SBS 보도)가 없다 | `js/aio-core.js:4083,4097` | '다음 금통위' 비어 있음 |
| 4 | 수동 의존 | FOMC 결과 문구(`AIO_EVENT_FRESHNESS_REGISTRY.fomc`, 10/28 동결)는 생산자가 없고 12/9에 만료된다 | `js/aio-core.js:2120`, `6235` | 12/10 04:00 KST 결정 뒤 이 문구는 '과거 참고'로 내려간다. 금리 범위와 동결/인하/인상 판정은 FRED DFEDTARU/L로 자동이지만, FRED는 효력일(12/10) 뒤에 반영하므로 약 하루 늦다 |
| 5 | 자동화 누락 | 고용보고서 다음 날짜가 없다. `us-nfp`가 12-04에서 끝나 만료됐다. 화면에는 "다음 고용보고서 날짜는 아직 자료에 없습니다"로 나온다 | `public-data/macro-calendar.json schedules.us-nfp`; `ci-manual-reference-expiry-check` 출력; watchdog-browser 로그 | 1월 고용보고서 일정 공백 |
| 6 | 자동화 누락 | PPI(12/15), 주간 실업수당(12/10·12/17), 미시간 확정(12/18), 수입물가·주택착공(12/17)이 일정표(`schedules`)에 없다. 값 시계열(`macro-history.json`)은 있다 | `macro-calendar.json`: schedules 키 8개(retail·cpi·nfp·pce·fomc·fed-rate·ism 2개) | 이 발표들의 '다음 일정' 안내가 없음. 값은 FRED 반영 뒤 자동 갱신 |
| 7 | 자동화 누락 | 시장 구조 일정 데이터가 없다: 미국 분기 만기(12/18 쿼드위칭), S&P 500 리밸런싱(12/18 장 마감 후 반영, LNG·ROIV 편입), 나스닥100 재구성(12/11 발표, 12/21 반영), KOSPI200 선물·옵션 동시만기(12/10) | `src/`·`scripts/`에 만기·리밸런싱 일정 생산자 없음(grep 결과는 AI 의도 분류 단어뿐) | 만기·리밸런싱 날의 거래량과 변동을 일정으로 설명하지 못함 |
| 8 | 자동화 누락 | 국채 입찰은 결과만 있고 예정이 없다. 3년(12/7)·10년(12/8)·30년(12/10) 입찰이 일정에 없다 | `public-data/treasury-auctions.json rows`(지난 결과), 생성 12-03 22:27Z, refresh-screener 단계 | 결과는 다음 refresh-screener(6시간 주기)에 들어옴 |
| 9 | 표기 | 실적 날짜가 회사 공지와 다르다. LULU는 앱 12-09 amc, 회사 공지 12-08(화) amc. NKE는 앱 12-16 amc, 회사 공지 12-17 13:15 PT. FDX는 앱 일정에 없다(외부 단일 출처 12/16, 미확정) | `public-data/earnings-calendar.json upcoming` (Finnhub) | 홈·브리핑 '다음 일정'이 하루 틀릴 수 있음. 회사 공지는 조사 에이전트가 읽었고 나는 다시 확인하지 못함 |
| 10 | 경보 없음 | watchdog-browser가 12/1부터 12회 연속 실패했다(화면 구조·문구 규칙 위반: 중복 문장, 숫자 4개 문장, 머리 길이). 계속 붉은 상태라 새 고장이 생겨도 다른 경보로 구별되지 않는다 | `gh run view 47620918011` | 23/5 문구 회귀나 일정 공백이 생겨도 같은 '실패'에 묻힘 |
| 11 | 경보 없음 | data-watchdog가 12/3 02:35Z~12/6 07:52Z(77시간) 동안 성공이 없었다. 원인은 `pages-ai-provider-account`의 429(크레딧 소진)다. 그동안 다른 데이터 고장은 같은 실패 안에 묻혔다 | `gh run view 47624275464`; 7일 236회 중 실패 147회 | 12/6 07:52Z 이후 회복. Claude 이전이 배포됐다(deploy-ai-proxy 12/6 10:31Z 성공) |
| 12 | 자동화 누락(지난 고장) | refresh-data 실패: 12/2 13회, 12/3 30회, 12/4 17회, 12/5 32회. 성공 사이 최대 공백은 12/4 17:26Z→12/5 15:50Z(22.4시간, 12/4 미국 종가 포함). 12/6에는 26/26 성공 | `refresh-data.yml` run 목록 | v60.86에서 원인을 고쳤다고 기록됨(메모리). 월요일 재발 여부는 지켜봐야 함 |
| 13 | 거래시간 가정 | 브라우저 시세 주기와 Worker `/quotes` 발행이 미국 세션을 04:00~20:00 ET로만 본다. 그 밖에는 30분 주기다 | `src/app/refresh-session-policy.js:24`, `worker/data-plane.js:328-335` | 앱이 야간 체결가를 쓰지 않으므로 값은 문제없다. 야간 가격을 보여 주려면 이 둘부터 바꿔야 함 |
| 14 | 거래시간 가정 | 장 마감 후 실적 반응(after-hours)이 16:00~20:00 ET 체결만 읽는다. 21:00 ET 뒤 야간 반응은 빠진다 | `scripts/producer/after-hours.mjs:47` | AVGO·ADBE(12/9), COST(12/10) 반응은 20:00 ET까지만 반영되고 문구는 "시간외 잠정값". 틀리지는 않으나 불완전함 |
| 15 | 표기 | "시간외" / "애프터" 단어가 야간 세션을 구별하지 못한다 | `src/domain/briefing/brief-read.js:329`, `src/ui/components/live-quote-sinks.js:422`, `src/ai/context/latest-quote.js:70` | 문구만 고치면 됨 |
| 16 | 표기 | 용어집의 미국 장 시간 정의가 프리 4AM / 정규 9:30~4PM / 애프터 4~8PM이고 야간 세션이 없다 | `js/aio-glossary.js:278` | 문구 갱신 |
| 17 | 자동화 누락 | 미시간 소비자심리 `consumerSentiment` 최신이 2026-10이다. 11월 확정과 12월 예비(12/4, 55.7)가 이미 나왔다. FRED UMCSENT 게시 지연 탓이다 | `public-data/macro-history.json series.consumerSentiment` | 심리 수치가 두 달 늦음(MICH도 같은 경로) |
| 18 | 자동화 누락 | 한국 수출 1~10일치(12/11 예정, 미확정)를 생산자가 10일 단위로 잡는지 확인하지 못했다. 현재 값은 11월 전체(12/1 발표, 'superseded') | `official-references.json items.krExports` | 확인 필요 |

---

## 1. 다음 주 일정 (12/7 월 → 12/13 일, 그리고 12/14~18 준비분)

KST = ET + 14시간(EST). 웹 출처는 조사 에이전트가 읽었다. 각 행의 "확정/미확정"은 그 출처 상태다.

| 이벤트 | 실제 날짜·시각 (출처) | 앱 데이터 | 화면 노출 | 자동/수동 | 갭 |
|---|---|---|---|---|---|
| 3년물 입찰 $58bn | 12/7 월 13:00 ET 무렵 (newsquawk 보도, Treasury 잠정표 PDF 미해석) | 없음(결과만, `treasury-auctions.json`) | 아니오 | 결과만 자동(refresh-screener) | #8 |
| TOL·GME 실적 | 12/7 amc (stocktitan) | `earnings-calendar.json upcoming` TOL 12-07 amc, GME 12-07 시각 미정 | 브리핑 '날짜별 일정'(접힘) | 자동(Finnhub) | — |
| 무역수지·생산성 | 12/8 08:30 ET (Census, BLS) | 시계열 일부만 | 아니오 | — | #6 |
| 10년물 입찰 $39bn | 12/8 | 없음 | 아니오 | — | #8 |
| AZO bmo, SNPS amc | 12/8 | 있음(AZO 12-08 bmo, SNPS 12-08 amc) | 브리핑 | 자동 | — |
| **LULU** | **12/8 화 amc, 콜 16:30 ET** (회사 공지 11/24, finviz 전재) | **12-09 amc** | 브리핑 | 자동 | #9 날짜 불일치 |
| **FOMC + SEP + 기자회견** | 12/8~9, 성명 12/9 14:00 ET = **12/10 04:00 KST**, 회견 04:30 KST (federalreserve.gov, SEP 확정) | `macro-calendar.json events us-fomc 2026-12-09 sep:true`(fed-official) | 홈·브리핑·매크로 "12/10(목) 04:00 KST FOMC 금리 결정, 경제전망 발표" | 자동(연준 페이지 12시간마다 파싱) | 결과 문구는 수동(#4) |
| AVGO·ADBE | 12/9 amc, 콜 17:00 ET (Broadcom IR 확정, Adobe 확정) | 있음 12-09 amc | 홈 "12/9(수) 장 마감 후 · 한국 12/10(목) 아침 브로드컴 실적" | 자동 | — |
| **CPI 11월** | **12/10 목 08:30 ET = 22:30 KST** (BLS 12월 일정, 확정) | `schedules.us-cpi` 2026-12-10 | 홈·매크로 "12/10(목) 22:30 KST CPI" | 자동(FRED release dates) | — |
| 주간 실업수당 | 12/10·12/17 08:30 ET (표준 규칙, 해당 날짜 출처 없음) | 값만(`initialClaims`, 최신 11-28 주) | 일정 없음 | 값 자동 | #6 |
| 30년물 입찰 $22bn | 12/10 | 없음 | 아니오 | — | #8 |
| CIEN bmo, COST amc | 12/10 | 있음 | 브리핑 | 자동 | — |
| **KOSPI200 선물·옵션 동시만기** | 12/10 목(둘째 목요일, TradingView 계약 목록. KRX 원문 미확인) | 없음 | 아니오 | — | #7 |
| 나스닥100 재구성 발표 | 12/11 금 장 마감 후, 반영 12/21 (Nasdaq 12/3 보도자료, finviz 전재) | 없음 | 아니오 | — | #7 |
| 한국 수출 1~10일 | 12/11 금 예상(미확정, 11월은 11/11) | 11월 전체만 | 매크로 | 자동(웹 검증) 추정 | #18 |
| ORCL | 12/14 월 amc 추정(미확정, 다른 출처는 12/10) | 12-14 시각 미정 | 브리핑 | 자동 | 확인 필요 |
| **PPI 11월** | **12/15 화 08:30 ET** (BLS, 확정) | 값만(`ppiFinalDemand`, 최신 2026-10) | 일정 없음 | 값 자동 | #6 |
| **소매판매 11월** | **12/16 수 08:30 ET** (Census, 확정) | `schedules.us-retail` 2026-12-16 | 매크로 "12/16(수) 22:30 KST" | 자동 | — |
| LEN | 12/16 amc (회사 확정) | 12-16 amc | 브리핑 | 자동 | — |
| FDX | 12/16(단일 출처, 미확정) | 없음 | 아니오 | 자동(Finnhub 미수록) | #9 |
| 주택착공·수입물가 | 12/17 08:30 ET | 값만 | 아니오 | — | #6 |
| MU | 12/17 amc (회사 확정) | 12-17 amc | 브리핑 | 자동 | — |
| **NKE** | **12/17 목 13:15 PT 발표**(회사 확정) | **12-16 amc** | 브리핑 | 자동 | #9 날짜 불일치 |
| 쿼드위칭 + S&P 500 분기 리밸런싱 | 12/18 금 (만기는 표준 규칙. S&P 발표 12/4 확정: LNG·ROIV 편입, ARE·MOS 제외, 12/21 개장 전 반영) | 없음 | 아니오 | — | #7 |
| 미시간 확정 | 12/18 10:00 ET (단일 출처, 미확정) | 값만(2026-10에서 멈춤) | 아니오 | 값 자동(지연) | #6, #17 |
| PCE | 12/23 | `schedules.us-pce` 2026-12-23 | 매크로 | 자동 | — |
| NYSE 조기 폐장 / 휴장 | 12/24 13:00 ET 조기 폐장, 12/25 휴장 (ICE 공지, 확정) | `market-calendar.js:29-30` | 세션 판정에 반영 | 표(연 1회 검토) | — |
| KRX 휴장 | 12/25, 12/31 연말 휴장 (12/31은 관례 기준, 2026 KRX 공지 미확인) | `market-calendar.js:64` | 반영 | 표 | — |
| BOK 금통위 | 12월 없음. 11/26 결정(3.25%로 인상, 2차 출처라 미확정). 다음 2027-01-14 (SBS) | `kr-bok` 11-26에서 끝남(만료). 생산자 3.25%는 stale | 보류('기한 지남') | **수동** | #2, #3 |
| 고용보고서 11월 | 12/4 발표 완료. 다음은 2027년 1월 초 | `us-nfp` 12-04에서 끝남(만료) | "다음 고용보고서 날짜는 아직 자료에 없습니다" | 자동이지만 FRED 범위 부족 | #5 |

정리하면 앱 일정표의 자동 경로는 둘이다. 하나는 FRED 발표일 + 연준 FOMC 페이지 + ISM 규칙(`scripts/lib/official-calendars.mjs`)이고, 다른 하나는 Finnhub 실적 6주 창(`scripts/fetch-earnings-calendar.mjs`)이다. 매주 월요일 `macro-calendar-review.yml`이 FRED 후보를 비교해 이슈를 연다(11/30 성공). 이 두 경로에 없는 종류(PPI·청구·입찰·만기·리밸런싱·KRX 파생)는 구조적으로 빠져 있다.

## 2. 데이터 종류별 자동 갱신

### 2.1 워크플로 (최근 7일, 11-29 00:00Z~12-06 12:00Z)

| 워크플로 | cron(UTC) | 실제 주 트리거 | 생산물 | 7일 결과 | 성공 사이 최대 공백 | 비고 |
|---|---|---|---|---|---|---|
| refresh-data.yml | `17,47 * * * *`, `33 7 * * *` | data-plane Worker 30분 디스패치 | data.json, history.json, market-snapshot, macro-history, macro-calendar, market-day, market-temperature, scenario-state, telegram, kr-investor-flows 등 | 성공 275 / 실패 108 (예약 실행은 22회뿐) | **22.4시간** (12/4 17:26Z→12/5 15:50Z) | 12/2~12/5 일일 실패율 26~62%, 12/6 0% |
| refresh-screener.yml | `53 */6 * * *`, `53 21 * * *`(미국 종가 뒤) | 예약 + Worker 보조 | screener*, breadth-contributors, theme-stage-history, earnings-calendar, treasury-auctions, sp500-weights, consensus, SEC | 성공 31 / 실패 5 | 24.0시간 (12/2 22:25Z→12/3 22:25Z) | 12/3 실패 4회 |
| event-briefs.yml | `27 * * * *`(보조) | Worker :05/:25/:45 | event-briefs.json, kr-index-weights | 성공 400/400 (조회 한도 400, 12/1 이후) | 0.3시간 | FOMC 성명·8-K Ex.99·DART |
| data-watchdog.yml | `23 * * * *` | 예약 + workflow_run + 디스패치 | 감시(이슈) | 성공 80 / 실패 143 / 취소 13 | **77.3시간** | AI 공급자 429가 원인. 12/6 회복 |
| watchdog-browser.yml | `47 7`, `47 22` | 예약 | 실제 화면 감시 | 성공 3 / 실패 11, **12/1부터 전부 실패** | — | 화면 문구 규칙 위반 |
| operations-alert.yml | — | workflow_run | 장애 알림 | 성공 394 / 건너뜀 6 | 0.3시간 | 정상 |
| pages-deploy.yml | — | dispatch/workflow_run | Pages | 성공 339 / 건너뜀 10 | 3.9시간 | 정상 |
| macro-calendar-review.yml | `7 10 * * 1` | 예약 | 일정 검토 이슈 | 1/1 (11/30) | — | 다음 12/7 |
| exchange-calendar-review.yml | `0 9 1 11 *` | 연 1회 | 휴장표 검토 | 마지막 2026-11-01 | — | 2027년까지 등록됨 |
| operations-weekly-review / universe-review | 주간 / 월간 | 예약 | 리뷰 | 각 1/1 | — | — |

GitHub cron 지연: refresh-data의 예약 실행은 7일 동안 22회(설계상 하루 48회)만 돌았다. 주기는 사실상 Cloudflare data-plane Worker(`worker/wrangler.example.toml` `*/5 * * * *`)의 디스패치가 지탱한다. Worker 디스패치가 멈추면 GitHub cron 보조만 남아 4~6시간 간격이 된다. 이 경우 data-watchdog의 `AIO_LIVE_MAX_AGE_MIN: 360` 기준으로 6시간 뒤에야 경보가 난다.

### 2.2 이벤트 뒤 자동 경로

| 이벤트 | 받아 가는 생산자 | 반영까지 | 반영 전 화면 | 사람 필요 |
|---|---|---|---|---|
| FOMC 성명 12/10 04:00 KST | `scripts/fetch-event-briefs.mjs`(연준 성명 + AI 요약) | Worker 20분 주기, AI 정상이면 30분 안 | "다음 확인: 12/10(목) 04:00 KST FOMC" | 결과 문구 `AIO_EVENT_FRESHNESS_REGISTRY.fomc`는 **수동**(#4) |
| 연준 목표 범위 | refresh-data → FRED DFEDTARU/L → `deriveFedPolicyRate`(`official-calendars.mjs:272`) | FRED는 효력일(12/10) 뒤 게시, 약 1일 | 이전 범위 3.75–4.00%, decision 10/28 | 아니오 |
| CPI 12/10 22:30 KST | refresh-data → FRED CPIAUCSL 등 | FRED 게시 뒤 다음 30분 주기 | 10월 값 | 아니오 |
| PPI·소매·청구·주택 | 같은 FRED 경로 | 같음 | 이전 값 | 아니오(일정 안내만 없음) |
| 미시간 심리 | FRED UMCSENT/MICH | FRED 게시 지연으로 1~2개월 | 10월 값(#17) | 아니오(원천 한계) |
| 실적(amc) | event-briefs(8-K Ex.99) + refresh-data after-hours(16~20 ET 5분봉) + refresh-screener 컨센서스 | 20~30분 | 일정 "장 마감 후 · 한국 아침" | 아니오 |
| 국채 입찰 결과 | refresh-screener `fetch-treasury-auctions.mjs` | 최대 6시간 | 지난 결과 | 아니오 |
| BOK 기준금리 | `official-references.json` 웹 검증(AI) | 검증 성공 시 | '기한 지남' 보류 | **현재 stale이라 재검증 또는 수동 수정 필요**(#2) |
| BOK 일정 | 없음 | — | 만료 | **수동**(#3) |
| AAII | data.json marketSurveys(웹 리더 중계) | 주 1회(최신 12-02 주) | — | 아니오 |
| 한국 수출 | official-references krExports(웹 검증) | 확인 못 함 | 11월 전체 | 확인 필요(#18) |
| 휴장표 | 수동 표 + 연 1회 검토 워크플로 | — | — | 2027-12-31까지 등록 |

### 2.3 수동 기준값 만료 (`node scripts/ci-manual-reference-expiry-check.mjs`, 오늘 KST 12-06)

| id | 상태 | asOf | 만료 | 위치 |
|---|---|---|---|---|
| bokPolicy | **expired** | 2026-10-22 | 2026-11-27 | `js/aio-core.js AIO_MANUAL_REFERENCE.bokPolicy` |
| schedule:kr-bok | **expired** | 2026-08-29 | 2026-11-26 | `js/aio-core.js AIO_MACRO_OFFICIAL_SCHEDULES['kr-bok']` |
| schedule:us-nfp | **expired** | 2026-12-06 | 2026-12-04 | `macro-calendar.json schedules.us-nfp` |
| fomcEvent | current, **12-09 만료** | 2026-10-28 | 2026-12-09 | `AIO_EVENT_FRESHNESS_REGISTRY.fomc` |
| schedule:us-cpi | due | — | 2026-12-10 | macro-calendar |
| schedule:us-retail | due | — | 2026-12-16 | macro-calendar |
| schedule:us-pce | due | — | 2026-12-23 | macro-calendar |
| krExports | superseded | 2026-12-01 | 2026-12-16 | official-references |
| holidays NYSE/KRX | current | 2026-09-29 | 2027-12-31 | `market-calendar.js` |

이 검사는 WARN만 내고 통과한다("Manual reference expiry OK: 15 items, expired=3, due=3"). 만료된 값은 화면에서 '기한 지남'으로 보류되므로 틀린 숫자가 나오지는 않는다. 다만 값이 비어 있게 된다.

### 2.4 경보

- 경보가 나는 것: 데이터 나이 360분 초과(data-watchdog), AI 공급자 장애(external-pipeline), 화면 구조 위반(watchdog-browser). 그 뒤 operations-alert가 이어 받는다.
- 경보가 나지 않거나 묻히는 것:
  - 감시 둘이 며칠째 붉은 상태라 새 원인이 같은 실패에 섞인다(#10, #11).
  - 일정 종류 누락(#6, #7)은 어떤 검사도 모른다.
  - 실적 날짜가 회사 공지와 다른 경우(#9)를 대조하는 검사가 없다.
  - 23/5 세션 문구(#1)는 model check가 현재 가정을 그대로 단언하므로 실패하지 않는다(`js/aio-tests.js:362` "US week closes Fri 20:00 ET").

## 3. 미국 확장 거래시간

### 3.1 사실(1차 출처 기준. 조사 에이전트가 읽었고 링크를 남긴다)

| 항목 | 내용 | 상태 | 출처 |
|---|---|---|---|
| 개시 | **일요일 2026-12-06 21:00 ET = 12/7 월 11:00 KST**, 거래일자 12/7 | 목표일 확정 보도. 실제 개시 확인은 아직 없음 | databento.com/blog/us-equities-overnight-trading, cboe.com/notices/content/?id=62320 |
| 시간 | 일 21:00 ET ~ 금 20:00 ET. 월~목 20:00~21:00 휴지 → "23/5" | 맞음 | 위 출처 |
| Nasdaq | Day 04:00~20:00, Night 21:00~04:00. SEC 승인 2026-04-10(34-104886). Night 세션 별도 규칙 승인은 확인 못 함 | 부분 확인 | sec.gov/files/rules/sro/nasdaq/2026/34-104886.pdf |
| NYSE Arca | Overnight 21~04 / Early 04~09:30 / Core 09:30~16:00 / Late 16~20. 승인 34-105532(2026-05-21, 로펌 인용). NYSE 본시장은 시간 변경 없음 | 확인(2차 인용) | corpgov.law.harvard.edu/2026/10/21/… |
| Cboe EDGX | Overnight 21~04, 12/6부터. BZX·BYX·EDGA는 그대로 | 확인 | cboe 공지 62320 |
| 24X | 거래소 승인 2024-11. 야간은 SIP 준비에 연동되며, SEC 면제명령상 최대 2027-01-24 | 확인 | sec.gov/files/rules/exorders/2026/34-106061.pdf |
| SIP(CTA/UTP) | 23시간 운영 승인(2026-06), 12/6 개시 | 확인(보도 + SEC 문서) | sec.gov/files/rules/sro/nms/2026/34-105780.pdf |
| DTCC/NSCC | 24x5 청산 2026-06-28~29 가동 | 확인 | dtcc.com/news/2026/june/29/… |
| 공식 종가 | 16:00 ET 폐장 경매 그대로. **야간 체결은 통합 last-sale·일 고가/저가를 갱신하지 않음.** 21:00~24:00 체결은 다음 거래일 날짜 | 확인(Databento 정리) | 위 |
| 규모 | SEC 추정 일 거래량의 약 0.9% | 참고 | finimize |

"23시간"이라는 전제는 맞다. 다만 모든 거래소가 아니라 Nasdaq·NYSE Arca·Cboe EDGX(+MEMX, 24X는 늦을 수 있음)만 해당하고, NYSE 본시장은 그대로다. 일 종가 정의(16:00 ET)는 바뀌지 않는다.

앱이 쓰는 원천(Yahoo chart/spark `meta.regularMarketPrice`, 일봉 `includePrePost=false`)이 야간 세션을 어떻게 표시할지는 **확인하지 못했다**. 예를 들어 `marketState`에 새 값이 생기는지, `postMarketPrice`가 야간 체결로 갱신되는지, 21:00 ET 이후 다음 날짜 일봉이 미리 생기는지는 12/7 11:00 KST 이후 실제 응답으로만 확인할 수 있다.

### 3.2 코드 가정 점검

| 위치 | 가정 | 23/5에서 일어나는 일 | 등급 |
|---|---|---|---|
| `src/domain/market/session/session-phase.js:21-30` `usSessionPhase` | 일 18:00 이후·평일 20:00~04:00 = `futures_only`, 금 20:00~일 18:00 = `closed` | 주식이 거래되는데 `futures_only`. 일요일 18~21시는 오히려 주식 거래가 없다 | **개시 전 수정 필요**(문구·상태) |
| `session-bridge.js:60,66,71` `marketClock` | 일요일 NY 날짜 = "미국 주말 휴장", 00~04 ET = "장 시작 전(선물만 거래)", 20 ET 이후 = "장 마감 후(선물만 거래)" | 월 11:00~14:00 KST "주말 휴장", 14:00~18:00 KST "선물만 거래"로 표시되어 사실과 다름 | **개시 전 수정 필요**(표기) |
| `market-calendar.js:114-118` `usWeekendClosed` | CME 주말(금 17:00~일 18:00) | 선물 기준이라 맞다 | 영향 없음 |
| `scripts/build-market-snapshot.mjs:152-232` `deriveMarketSession` | PRE→PREMARKET, POST/POSTPOST→AFTER_HOURS. 그 밖은 정규 09:30~16:00 일정으로 판정 | 원천이 새 상태값을 주면 일정 경로로 빠져 `MARKET_CLOSED`/`PREVIOUS_CLOSE_EXPECTED`가 된다. `regularMarketPrice`는 종가이므로 값은 맞음 | 개시 후 실제 응답 확인 필요 |
| `scripts/producer/history.mjs:865-882` 일 종가 선택 | 닫힌 세션이면 `regularMarketPrice`를 종가로 기록 | 야간 체결이 통합 last-sale을 바꾸지 않으므로 종가 그대로 | 영향 없음(가정: Yahoo도 SIP 규칙을 따름, 미확인) |
| `scripts/producer/screener.mjs:309-313` + `isSessionComplete`, `src/data/chart-bars.js:20-32` | 완료 세션의 일봉만 팩터에 사용 | 21:00 ET 이후 생기는 다음 거래일 봉은 미완료로 제외될 것. Yahoo가 그 봉에 어떤 날짜를 찍는지는 미확인 | 개시 후 확인(RSI·이평·52주·폭 오염 가능성 낮음) |
| `close-series.js:41` 지수 종가 960분(16:00) | 현물 지수 종가 | 지수는 야간 거래 없음 | 영향 없음 |
| `src/domain/market/session/quote-basis.js` | 미국 지수 등락 기준 = 그 NY 세션 이전 history 종가 | 지수·`regularMarketTime` 기준이라 영향 없음 | 영향 없음 |
| `src/data/providers/live-quotes.js:103,117-118` | `includePrePost=true`, PRE/POST/POSTPOST일 때만 ext 가격 | 야간 체결이 `postMarketPrice`로 오면 "애프터"로 표시됨(미확인). 아니면 야간 가격이 아예 없음 | 표기 |
| `src/ui/components/live-quote-sinks.js:422` | 장외 = 프리/애프터/시간외 + 선물 | 지수 칸에 '선물(시간외)'. 지수는 실제로 선물만 있으므로 맞음 | 영향 없음 |
| `src/ai/context/latest-quote.js:66-76` | `overnight` phase에서 ext가 없으면 "앱에 시간외 시세는 없다" | 사실(앱에 야간 가격 없음). "선물만 거래" 같은 표현은 phase label에서 옴 | 표기 |
| `src/app/refresh-session-policy.js:13,24`, `worker/data-plane.js:328` | 미국 세션 04:00~20:00 ET에만 3분/5분 주기 | 야간에는 30분 주기(한국장 시간 제외) | 야간 가격을 쓰기 전까지 영향 없음 |
| `scripts/producer/after-hours.mjs:4,47,103` | 실적 반응 = 16:00~20:00 ET 체결 | 21:00 ET 이후 야간 반응은 빠짐 | 표기/기능 한계(#14) |
| `src/domain/briefing/brief-read.js:321-330` `latestTradeWord` | 04:00~개장 = 장전, 그 밖 = 시간외 | 야간 체결도 '시간외' | 표기 |
| `src/domain/fundamental/earnings-moment.js:8`, `briefing/schedule.js:265`, `event-guide.js:59` | 실적 시점 bmo/amc → 장 시작 전/장 마감 후 | 실적 발표 관행은 바뀌지 않음 | 영향 없음 |
| `.github/workflows/refresh-screener.yml:15` `53 21 * * *` | 미국 종가(EST 21:00Z) 53분 뒤 | 종가 정의가 같으므로 그대로 | 영향 없음 |
| `js/aio-glossary.js:278` | 프리 4AM, 정규 9:30~4PM, 애프터 4~8PM | 야간 세션 설명 없음 | 표기 |
| `js/aio-tests.js:362`, `scripts/ci-market-session-model-check.mjs` | "US week closes Fri 20:00 ET" 등 현재 가정을 단언 | 23/5를 반영하면 함께 바꿔야 함 | 개시 전 수정 시 동반 |

결론: 값(종가·등락·지표)은 16:00 ET 정규 종가에 묶여 있어 야간 체결에 오염되지 않는다. 다만 Yahoo가 SIP 규칙을 그대로 따른다는 가정은 확인하지 못했다. 반드시 바꿀 것은 세션 상태·문구 두 곳이다(`session-phase.js`, `session-bridge.js`). 그 밖에는 표기 문제이거나 영향이 없다. 야간 가격을 보여 줄지는 제품 결정이다. 보여 주려면 시세 주기(정책·Worker)와 ext 매핑, after-hours 창을 함께 바꿔야 한다.

## 4. 지표·차트 재계산 (현재 게시 파일 기준)

기대 기준일: 미국 최근 완료 세션 2026-12-04(금), 한국 2026-12-04(금).

| 파일 | 생산자 / 주기 | 파일 안 기준일 | 판정 |
|---|---|---|---|
| history.json | refresh-data 30분 | 행 …12-04, 12-05, 12-06(세션 lane) | 정상 |
| market-day.json | refresh-data `build-market-day.mjs` | sessions us/kr 12-04 | 정상 |
| breadth-contributors.json | refresh-screener 6시간 | sessions …12-02, 12-03, 12-04 | 정상 |
| screener.json | refresh-screener (자가 스로틀 20시간) | factorSessionDateByMarket US/INTL/KR 12-04 | 정상 |
| screener-extended.json | refresh-screener | 생성 12-06 03:02Z | 정상 |
| theme-stage-history.json | refresh-screener | 생성 12-06 08:27Z, 120세션 | 정상 |
| rotation-detail.json | refresh-data | latestCompletedSession 12-04 | 정상 |
| market-temperature.json | refresh-data `build-market-temperature.mjs` | asOf 12-04 (생성 12-05 15:52Z) | 정상 |
| today-verdict.json | refresh-data | asOf 12-04 | 정상 |
| scenario-state.json | refresh-data | 생성 12-06 08:57Z | 정상 |
| sp500-weights.json | refresh-screener | asOf 12-04 | 정상 |
| macro-history.json | refresh-data(FRED) | cpi/ppi/retail 2026-10, 고용 2026-11, 청구 11-28 주, DGS10 12-03, DFEDTARU 12-05 | 원천 게시 일정과 일치. **consumerSentiment·MICH 2026-10은 뒤처짐(#17)** |
| kr-investor-flows.json | refresh-data `--if-due` | 최신 12-04 (생성 12-04 09:22Z) | 정상 |
| kr-index-weights.json | event-briefs | 생성 12-04 07:25Z | 정상(KR 세션 단위) |
| index-longrun.json | refresh-data, 7일 주기 | 12-01 | 설계대로. 꼬리 위험 기저율이라 화면 숫자와 직접 겹치지 않음 |
| treasury-auctions.json | refresh-screener | 최신 결과 11-25(7년물). 12/7 입찰 결과는 다음 주기에 | 정상 |
| market-lean-risk.json | research-backtest(수동 디스패치) | latestReading 11-13 | 검증 판정용이며 현재 값이 아님(`market-lean.js:35-40`) |
| earnings-calendar.json | refresh-screener(Finnhub) | 주 12-07~12-14, 6주 창 | 정상(#9 날짜 오차 제외) |
| event-briefs.json | event-briefs 20분 | 생성 12-06 08:25Z, fomc idle | 정상 |

- 재계산 방식: 폭·이평·RSI·52주·테마 순위는 매 refresh-screener 실행에서 최신 완료 일봉으로 다시 계산한다(`screener.mjs:309-313`, `isSessionComplete`). 온도·판정·시나리오는 매 refresh-data 실행에서 다시 계산한다. 캐시된 지표를 재사용하는 경로는 찾지 못했다.
- 화면 숫자보다 느린 파일로 그린 차트: 뚜렷한 사례를 찾지 못했다. 미시간 심리 차트와 값은 같은 파일이라 둘 다 10월이다.
- 미확인: 화면별로 차트의 원천 파일과 옆 숫자의 원천을 하나씩 대조하지는 않았다(캡처 텍스트만 확인).

## 확인하지 못한 것

- 23/5가 실제로 개시됐는지, 그리고 그 뒤 Yahoo chart/spark 응답(`marketState`, `postMarketPrice`, 다음 거래일 일봉 생성 시점, 일 거래량에 야간 거래가 포함되는지). **12/7 11:00 KST 이후** 실제 응답으로 확인해야 한다.
- LULU 12/8, NKE 12/17 회사 공지: 조사 에이전트가 읽었다(finviz 전재). ORCL 날짜, FDX 날짜, 미시간 확정 날짜, KOSPI200 만기(KRX 원문), 한국 수출 10일치 발표일, BOK 11/26 결정(3.25%)은 2차 출처뿐이다.
- 한국 수출 생산자가 1~10일 잠정치를 받아 들이는지.
- 국채 입찰 시각(Treasury 잠정표 PDF를 해석하지 못함).
- Nasdaq Night 세션 규칙의 별도 SEC 승인 여부.
- 한국 넥스트레이드(NXT) 08:00~20:00 KST 거래가 앱의 한국 시세·종가에 미치는 영향은 이번 범위 밖이라 보지 않았다.
