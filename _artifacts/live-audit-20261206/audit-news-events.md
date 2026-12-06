# 뉴스·사건 누락 감사 — 2026-11-30 ~ 12-06 주간 (2026-12-06 일요일 KST 저녁)

읽기 전용 감사. 입력: `_artifacts/live-audit-20261206/*.txt` 화면 캡처, `public-data/data.json`(generatedAt 2026-12-06T09:21Z), `market-day.json`(09:23Z), `telegram-digest.json`, `event-briefs.json`, `kr-investor-flows.json`, `macro-calendar.json`, `history.json`, 그리고 비교용 git 이전본 두 개(`d6dd80ba5` 12/4 17:22Z, `923b04911` 12/5 17:22Z의 data.json·market-day.json). 외부 확인은 웹 검색.

## 요약 수치

| 항목 | 수 |
|---|---|
| 목록에 올린 사건 | 33 |
| 반영됨 (데이터에 있고 화면 첫 면에 보임) | 14 |
| 데이터에는 있으나 묻힘 (첫 면에 없음, 원인 문장이 틀리거나 빠짐, 접힌 곳에만 있음) | 13 |
| 빠짐 (지금 발행된 데이터에 없음) | 6 |

가장 큰 한 가지: **12/4 급락의 원인(WSJ의 OpenAI 매출 목표 미달 보도)은 토요일까지 사이트에 있었는데, 일요일 08:00 KST 뉴스 주기가 넘어가면서 사라졌다.** 12/5 17:21Z 원장(`923b04911`)은 반도체 묶음 하락에 `cause: ai-revenue "오픈AI 매출 부진"`을 붙였고 뉴스 묶음에는 관련 헤드라인이 20건 넘게 있었다. 지금 원장에는 그 원인이 없고, 오늘은 "엔비디아 — 뚜렷한 개별 소식 없이 반도체 동반 급락"으로, 브리핑은 "12/4 하락의 보도된 이유는 확인되지 않았고 … 시타임 주식 분할 발표와 연결되는 정도"로 쓰고 있다. 화면이 보여 주는 세션은 그대로 12/4인데, 뉴스 창은 토요일(12/5 08:00 → 12/6 08:00 KST)로 옮겨 갔다.

---

## A. 실제 사건 목록과 사이트 반영

외부 출처는 웹 검색으로 확인했다. "독립 확인 안 함"이라고 적은 줄은 사이트가 모은 기사에만 근거가 있다. 웹 결과가 얇아 날짜나 수치가 출처마다 다른 경우는 비고에 적었다.

| # | 사건 | 날짜 | 출처 | 데이터 (위치) | 화면 (위치) | 판정 |
|---|---|---|---|---|---|---|
| 1 | WSJ: OpenAI 11월 말 연환산 매출이 약 500억 달러로 4분기 내부 목표보다 약 20% 낮다는 보도. 전 세계 AI·반도체 매도의 원인으로 지목됨 | 12/3 ET 밤 ~ 12/4 | [TNW](https://thenextweb.com/news/openai-revenue-target-wsj-ai-stocks-fall), [WinBuzzer](https://winbuzzer.com/2026/12/04/ai-stocks-fall-as-openai-reportedly-trails-revenue-target-xcxwbn/) | **지금은 없음.** 12/4~12/5 주기(`923b04911`)에는 "Neoclouds, chip stocks plunge as WSJ reports OpenAI fourth-quarter revenue weakness" 외 20여 건, 원장 반도체 묶음에 원인 `ai-revenue`. 텔레그램에는 일부 남음(HANAchina 등) | 오늘: "뚜렷한 개별 소식 없이". 브리핑: "보도된 이유는 확인되지 않았고". 시장 상태 AI 읽기: "쏠림 되돌림" | **빠짐** (주기가 넘어가며 사라짐) |
| 2 | 12/4 반도체 급락: SOX −6.4%, NVDA −7.8%, AVGO −7.8%, AMD −8.0%, ARM −10.2% | 12/4 | [TechFlow](https://www.techflowpost.com/en-US/newsletter/148313/us-semiconductor-stocks-plunge-nvidia-amd-broadcom-intel-drop-over-8-percent) | market-day 종목·묶음 움직임 (NVDA lead 100, 반도체 62) | 오늘·브리핑·뉴스 첫 면 | 반영됨 (가격). 원인은 #1에서 빠짐 |
| 3 | 엔비디아가 10-Q 마감을 넘김. 젠슨 황 관련 내부 조사를 공시할지가 이유로 보도됨 | 12/4 | [Motley Fool](https://www.fool.com/investing/2026/12/04/why-nvidia-just-dropped-again/), [investingLive](https://investinglive.com/stocks/nvidia-shares-tumble-on-a-report-they-will-delay-10-q-filing/) | news #2·#4 (CNBC·AP, 1등급, 점수 77). 번역 제목은 "황정음 증언"으로 잘못 나옴 | 뉴스 중요 1번 줄에 "엔비디아 급락"만 있음. 종목 NVDA 회사 소식에는 "규제·법적 절차 (의회 청문회)"로 묶여 10-Q라는 말이 없음. 오늘은 "뚜렷한 개별 소식 없이" | **묻힘** |
| 4 | 젠슨 황의 하원(비공개)·상원 은행위 증언. 대중국 칩 우회, Megaspeed 관련. 상원은 12/17 상무장관 청문회 소환을 의결 | 12/2~12/3 | [Axios](https://axios.com/2026/12/03/jensen-huang-hearing), [Roll Call](https://rollcall.com/2026/12/03/lawmakers-incensed-with-huangs-testimony-at-senate-banking) | news #3 (CNBC). 12/17 상무장관 청문회는 데이터에 없음 | 종목 NVDA에만 "의회 청문회" | **묻힘** |
| 5 | 오라클 −9.4%. 5년 CDS가 사상 최고, OpenAI 재무 우려 | 12/4 | [Bloomberg Gov](https://news.bgov.com/esg/openai-revenue-slowdown-report-fuels-global-ai-selloff) (OpenAI 영향. 오라클 수치는 사이트 원장 기준) | market-day 종목 움직임 minor 27, 원인 없음. "Oracle CDS widens to new peak" 헤드라인은 토요일 주기에만 있었음 | 첫 면 없음 ("그 밖의 움직임" 접힘) | **묻힘** |
| 6 | 소프트뱅크 −7.1% (도쿄). OpenAI의 주요 투자자 | 12/4 | [TNW](https://thenextweb.com/news/openai-revenue-target-wsj-ai-stocks-fall) | 없음 (일본 종목 원장은 6702.T만) | 없음 | **빠짐** |
| 7 | 코스피 −5.0%, 코스닥 −5.9%. "오픈AI 쇼크", 양 시장 매도 사이드카 발동 | 12/4 | [헤럴드](https://mbiz.heraldcorp.com/article/10959604), [Bloomingbit](https://en.bloomingbit.io/feed/news/125875) | price:kospi 40, 원인 없음. 현재 한국 헤드라인 "5700선 넘보던 코스피… 美 반도체 급락에"는 원인을 하루 뒤 미국장으로 잘못 돌림. "오픈AI 암초" 기사(연합)는 토요일 주기에만 있었음 | 오늘 한국장: 수치만 있고 원인 문장 없음 | **묻힘** |
| 8 | 외국인 코스피 약 1조 원 순매도 (전날까지 사흘 5조 원 넘게 순매수) | 12/4 | [헤럴드](https://mbiz.heraldcorp.com/article/10959604) | `kr-investor-flows.json` 외국인 −9,958억 | 캡처된 첫 면에 "외국인" 없음 (시장 상태 › 한국 탭은 캡처 안 됨) | **묻힘** |
| 9 | 삼성전자 −6.07%, SK하이닉스 −6.28% | 12/4 | [헤럴드](https://mbiz.heraldcorp.com/article/10959604) | market-day recent rows. 한국 종목 움직임 사실은 없음 | 종목 삼성전자: "계약·제휴, 미확인 보도 −6.1%" (하락에 딜을 붙임). 오늘 왜 줄에는 없음 | **묻힘** |
| 10 | 11월 고용 −6천 명 (예상 +8.6만~9만), 실업률 4.0%, 9·10월 합계 −7.8만 하향 수정 | 12/4 | [Fox Business](https://foxbusiness.com/economy/us-jobs-report-november-2026), [TheStreet](https://pro.thestreet.com/market-commentary/november-payrolls-fall-unexpectedly-but-unemployment-drops-to-4-0) | release 사실(실업률), news #74. 번역 제목 "예상 외의 실업자 증가"는 뜻이 틀림 (실업률은 내림) | 오늘 "11월 고용 엇갈림", 매크로 고용 칸, 브리핑 금리 반응 | 반영됨 |
| 11 | ISM 제조업 55.4 (10월 55.5, 11개월 연속 확장) | 12/1 | [ISM](https://www.ismworld.org/supply-management-news-and-reports/reports/ism-report-on-business/pmi/november/), [investingLive](https://investinglive.com/news/us-ism-manufacturing-pmi-for-november-55-4-versus-55-0-expected/) | `macro-calendar.json`에 12/1 일정만 있음. 값·헤드라인 없음 | 없음 | **빠짐** |
| 12 | 12/9 FOMC 인상 예상 (11/30 선물 96%) | 주간 | [247wallst](https://247wallst.com/investing/2026/12/01/traders-now-see-the-fed-hiking-rates-in-december-and-again-in-january/) | news "Fed, Bank of Canada to Kick Off Year-End Round of Rate Hikes", 원장 일정 | 모든 화면 "다음 확인 12/10 04:00 KST FOMC" | 반영됨 |
| 13 | 미 10년물 4.9~5.1%. 고용 발표 뒤 −6bp | 주간 | [247wallst](https://247wallst.com/investing/2026/12/01/traders-now-see-the-fed-hiking-rates-in-december-and-again-in-january/) | price:tnx | 브리핑 주간표, 채권 화면 | 반영됨 |
| 14 | 비트코인 12/3 약 −14%로 5.1만 달러(2024년 8월 이후 최저), 12/5 4.1만 달러 아래. AI·양자 암호 해독 우려, ETF 유출 | 12/3~12/5 | [PYMNTS](https://pymnts.com/cryptocurrency/2026/bitcoin-prices-fall-after-quantum-computing-warnings), [Cointelegraph](https://cointelegraph.com/news/bitcoin-crashes-28-month-low-52-crypto-diverges-security-risk) | crypto 차선 6건, 크립토 묶음 −8.7%. `history.json`에 BTC 58,868 → 45,358 (12/2→12/4)이 있지만 market-day에 `price:btc` 사실이 없음 | 시장 상태 AI 읽기: "비트코인은 자료가 없습니다". 뉴스 속보 줄의 "3년 만에 최저"는 출처들이 쓴 "2년"과 다름 | **묻힘** |
| 15 | OpenAI·Anthropic·구글이 NSA의 암호 교체 권고를 지지한 성명. 사이버보안주 급등 (12/3 PANW +14.2%, ZS +14.3%, CRWD +13.5%, NET +13.2%) | 12/3 | [PYMNTS](https://pymnts.com/cryptocurrency/2026/bitcoin-prices-fall-after-quantum-computing-warnings). 종목 등락은 원장 recent rows | 지금 news #7·#8·#12. "Palo Alto Stock Jumps 9% as OpenAI, Google and Microsoft Call for Encryption Upgrade"는 12/3 주기에만 있었음 | 오늘 자금 쏠림의 "사이버보안 +1.9%, 20거래일 +45.6%"에만 나옴. 왜 올랐는지는 없음 | **묻힘** |
| 16 | 마벨 3분기 상회 + 루멘텀 약 1,150억 달러 전액 주식 인수. 시간외 −5.6% | 12/1 | [INDmoney](https://www.indmoney.com/blog/us-stocks/marvell-q3-earnings-stock-fall-valuation) (출처 간 날짜 엇갈림) | 실적 브리프 MRVL은 있음. 루멘텀 인수는 데이터 어디에도 없음 | 없음 | **빠짐** (M&A) |
| 17 | 세일즈포스 3분기, 약한 4분기 가이던스로 하락 | 12/2~12/3 | 사이트 수집 기사(CNBC·Bernstein). 웹 검색으로는 확인 못 함 | news #0 "Salesforce fails to impress". 브리프 CRM 제목은 "매출·마진·현금흐름 기록 경신"으로 반대 느낌 | 뉴스 중요 1번 | 반영됨 (브리프 제목 방향 문제) |
| 18 | 몽고DB −19.4% | 12/2 | 원장 recent rows + 브리프 MDB. 독립 확인 안 함 | 브리프 MDB | 첫 면 없음 (지난 세션) | **묻힘** |
| 19 | C3.ai −34.5% | 12/3 | 원장 + 브리프 AI. 독립 확인 안 함 | 브리프 AI | 없음 | **묻힘** |
| 20 | 센티넬원 +20% (연간 전망 상향) | 12/4 | 사이트 수집 기사 | 브리프 S, 헤드라인 | 오늘·브리핑·뉴스 | 반영됨 |
| 21 | 유아이패스 −8.5% (실적) | 12/4 | 사이트 수집 | 브리프 PATH | 뉴스 사건 | 반영됨 |
| 22 | 메이시스 −15% (가이던스 실망) | 12/4 | 사이트 수집. 독립 확인 안 함 | news #10 | 뉴스 중요 | 반영됨 |
| 23 | 한국 11월 수출 1,216억 달러 사상 최대, 반도체 630억 달러 (+265%) | 12/1 | [Neoteo](https://www.neoteo.com/en/south-korean-chip-exports-hit-a-november-record), [AI Weekly](https://aiweekly.co/alerts/south-koreas-november-exports-nearly-double-to-record-1216b-as-ai-chip) (2차 출처뿐, 산업부 원문 미확인) | 수출 통계값은 없음. 지금은 3등급 기사 1건 "반도체 수출 호황에 원화 강세"뿐 | 없음 | **빠짐** |
| 24 | 코스피 12/1 +1.21% 5,284, 외국인 9,250억 순매수, 원·달러 1,326원 | 12/1 | [Korea Times](https://www.koreatimes.co.kr/economy/20261201/kospi-extends-4-day-winning-streak-as-strong-chip-exports-lift-investor-sentiment), [MTN](https://news.mtn.co.kr/article/2026120116031682780) | 원장 kospi, 수급 | 브리핑 "코스피 5거래일 +6.6%" | 반영됨 |
| 25 | SK하이닉스, 뉴욕 450억 달러 공장 계획 철회 | 12/4 | 사이트 수집 Reuters. 독립 확인 안 함 | news #29 (1등급, 67) | 없음 (삼성 종목 화면에도 없음) | **묻힘** |
| 26 | 삼성전자, 미국 데이터센터 냉각업체 Modexus 150억 달러 인수 근접 | 12/5 | 사이트 수집 (디지털투데이, 3등급). 독립 확인 안 함 | news #87 | 종목 삼성전자에 "계약·제휴, 미확인 보도"로만 | **묻힘** |
| 27 | 일본은행, 다음 주 1.5% 인상 계획을 정부에 통보 (교도) | 12/6 | 사이트 수집. 독립 확인 안 함 | newsIntraday | 뉴스 08:00 뒤 속보 목록 | 반영됨 (목록) |
| 28 | OPEC+ 산출 검토 2027년까지 연장 | 12/6 | 사이트 수집. 독립 확인 안 함 | newsIntraday | 뉴스 속보 목록 | 반영됨 (목록) |
| 29 | 이란 전쟁: 유조선 5척 폭발 주장, F-16 격추, CIA 국장 "연말까지 유가 수익 전액 상실" | 12/5~12/6 | 사이트 수집. 웹에서는 12월 보도를 찾지 못함 | energy-geo 14건 | 뉴스 중요 (지정학) | 반영됨 |
| 30 | 미국 증시 23시간 거래 12/7 시작 | 12/6 | 사이트 수집. 독립 확인 안 함 | newsIntraday | 뉴스 속보 목록 | 반영됨 (목록) |
| 31 | 다음 주 일정: 브로드컴 실적 12/9, CPI 12/10, 마이크론 12/17 | 예정 | 사이트 일정 | earnings-calendar, macro-calendar | 오늘·브리핑 다음 일정 | 반영됨 |
| 32 | Arm −10%, AI 매출 미스로 소프트뱅크 쪽에서 다시 문제가 됨 | 12/4 | [Coinpaper](https://coinpaper.com/39878/ai-chip-selloff-continues-nvidia-arm-amd-and-broadcom-slide-on-nasdaq) | market-day 헤드라인 2건 (43점) | 반도체 묶음 선두로만 | **묻힘** |
| 33 | 트럼프, 의회에 엔비디아 조사 종료 압박 (황 증언 중) | 12/3 | 12/3 주기 기사(`d6dd80ba5`). 독립 확인 안 함 | 지금 데이터에 없음 | 없음 | **빠짐** |

### 첫 면이 가장 큰 사건으로 시작하는가

- **오늘**: "크립토·AI 인프라가 급락하며 S&P 500도 내린 날"로 움직임은 맞게 잡았다. 그런데 왜 줄 네 개 가운데 세 개가 "뚜렷한 개별 소식 없이"다. 그 주의 가장 큰 원인(#1)과 엔비디아 고유 악재(#3·#4)가 첫 면에 없다.
- **브리핑**: 해설이 이유를 "확인되지 않았다"고 하고, 그 자리를 SiTime 주식 분할로 채운다. 다만 엔비디아 사례에서 보듯, 원인 사실이 데이터에 있어도 원장 규칙이 그것을 쓰지 않는 경우가 있다(B·C 참조).
- **뉴스**: 중요 5건이 토요일 기사다(사이버보안·엔비디아·코스피 주간 전망·국채·이란·메이시스). 12/4 세션을 다룬 기사들은 주기가 끝나 없어졌다.

---

## B. 사건이 들어오는 길과 빠지는 곳

### B-1. 수집 경로 (현재 코드)

| 경로 | 위치 | 주기·창 | 상한과 거르기 |
|---|---|---|---|
| Google News 주제 질의 (시장 움직임, 미국 시장, AI/반도체, 지정학/에너지, FX/채권, 신용, 실적, 한국, 크립토, 헬스케어, 일본·중국·유럽, M&A, 은행, 선거 업종 등) | `scripts/lib/news-selection.mjs` `NEWS_FEEDS` | 30분마다 refresh-data, `when:2d` (비면 7d) | 질의마다 40~100건 파싱 |
| Wire 사이트 제한 질의 (Reuters/AP/CNBC/FT/WSJ/Bloomberg), 주제별 7개 | 같은 곳 | 같음 | 1등급 |
| AI 기업 질의 (openai, anthropic, google, meta, amazon, microsoft, apple, spacex, xai) | 같은 곳 | 같음 | ai-semis 차선, 이벤트 자리 10개 |
| 출판사 RSS (연합뉴스, 조선비즈, WSJ, Federal Reserve) | 같은 곳 | 같음 | Fed는 `quietMaxHours 336` |
| 큰 움직임 종목 질의 (`Google News - Movers`): 원장 lead/major 종목 최대 6개 | `newsMoversOf` → `moverFeeds` | 같음 | 종목 머리 자리 4개, 헤드라인에 발행사 이름이 있어야 통과 |
| 텔레그램 3개 채널 | `scripts/fetch-telegram-digest.mjs` | 14일 연구 창, 24시간 현재 창 | 가공된 사실만 표시. 원장 사건은 글 2건이 같은 말을 해야 보임 |
| 공시·실적 브리프 (SEC 8-K/10-Q, DART) | `scripts/fetch-event-briefs.mjs` | 별도 주기 | 117건, 10-Q 기다리는 `reportWatch` |
| 실적 일정 / 매크로 일정 | `earnings-calendar.json`, `macro-calendar.json` | 일 단위 | ISM은 규칙으로 계산한 날짜만 있고 값은 없음 |
| 매크로 값 (FRED/BLS/BEA/Treasury) | `data.json` meta 수집 영수증 | 30분 | 고용·CPI·PCE는 있음. ISM·PMI·수출 통계는 없음 |

**선별 규칙** (`subject-session-v4`): 점수는 기본 20점에 출처 등급(+16/+9/+2), 최신성(+18), 주제(+10~+14), 사건 종류(+6), 시장 범위(+10) 등을 더한다. 차선은 10개이고 자리는 korea 14, world 10, macro 36, rates-credit 20, ai-semis 20(+이벤트 10), companies 28(+4), financials 8, energy-geo 20, healthcare 6, crypto 6, 합계 최대 182다. 발행사 상한은 차선 자리의 1/4(최소 3), 3등급 출처는 차선의 30%까지. 같은 사건은 한 줄로 합치고 다른 출처는 최대 5개까지 `also`에 붙인다. 이번 실행에서는 **105행 + 장중 27행(최대 30)**이 발행됐다.

**뉴스 주기**: `kst-0800-completed-24h`. 지금 주기는 12/5 08:00 → 12/6 08:00 KST다. 08:00 뒤에 나온 기사는 잠정 장중 목록(최대 30)에 들어간다. 번역은 Workers AI(Llama 3.3 70B)가 하고, 재사용 116, 새 번역 4, 대기 6, 실패 1이었다.

**원장(market-day) 헤드라인**: `scripts/build-market-day.mjs:354`에서 `data.news + newsIntraday` 가운데 **실행 시각 기준 36시간 안** 것만 쓴다.

### B-2. 사건 종류별로 어디서 잡히고 어디서 빠지는가

| 종류 (A 예시) | 잡는 경로 | 빠지는 곳 |
|---|---|---|
| 세션 전체의 원인 (#1) | Wires·AI set·Market movers | **주말·휴일 주기 이동.** 화면은 계속 12/4 세션을 읽는데, 뉴스 주기와 원장 36시간 창은 지금 시각에 묶여 있다. 일요일 08:00 KST에 금요일 세션 기사가 모두 빠지고 원인 표시도 함께 지워진다. 막는 게이트가 없다 |
| 종목 고유 악재 (#3·#4) | Wires, AI set, 회사 사건 추출 | 들어는 온다. 그러나 `move-reason.js` 규칙 2에서 같은 방향의 묶음 움직임이 있으면 회사 사건(regulatory)이 이유가 될 수 없고, 화면은 "뚜렷한 개별 소식 없이"를 쓴다. NVDA −7.8%가 묶음 −6.4%보다 더 빠졌는데도 그렇다. 10-Q 지연은 "의회 청문회" 아래로 합쳐져 따로 보이지 않는다 |
| 큰 움직임 종목 (#5·#9·#18·#19) | Movers 질의 | **Movers 질의가 지금 죽어 있다.** 원장 `label`이 한국어("엔비디아")인데 그대로 en-US Google News 질의(`"엔비디아" stock`)와 발행사 이름 확인에 쓰인다. 19번 실행에서 파싱 3, 유지 0, 선택 0이고 전부 `other-company`로 버려졌다. 원장은 가장 최근 세션의 움직임만 들고 있어서, 주중 이전 세션(MDB −19%, C3.ai −34%, DXCM −16%)의 원인 줄은 실적 브리프에만 남는다 |
| 정례 매크로 발표 (#10·#11) | BLS/FRED 값 + 기사 | 고용·CPI는 값이 있다. ISM 제조·서비스는 일정만 있고 값도 기사도 없다(`macro-calendar`에 12/1·12/3 일정). 발표 뒤 값이 있는지 보는 검사가 없다 |
| 정책·지정학 (#12·#29·#27) | macro / energy-geo / world 차선 | 대체로 잡힌다. 일본은행 기사는 world 차선(일본·중국·유럽 피드 하나) 대신 장중 목록에만 있다 |
| 한국 (#7·#8·#23) | 한국 시장 피드, 연합뉴스, 조선비즈 | 14자리, 발행사 상한 7, `lane-full` 12. 수출 통계 같은 공식 발표 경로가 없다. 한국 지수 원인 줄은 사실 단위로 붙지 않는다(price:kospi에 원인 없음). 주기가 넘어가며 "오픈AI 암초" 기사가 빠졌다 |
| 크립토 (#14) | crypto 차선 6자리 | 기사는 들어온다(37건 중 6건, `lane-full` 19). 그러나 원장에 `price:btc` 사실이 없어 시장 상태 AI가 "비트코인 자료 없음"이라고 쓴다. BTC는 history에 있다(12/4 −14%) |
| M&A (#16·#26) | Deals/M&A 질의 1개 | 이번 실행 선택 1건. 루멘텀 1,150억 달러 인수는 데이터에 없다. 삼성 인수 건은 3등급만 있어 "미확인" |
| 해외 장 (#6) | world 차선(피드 하나) | 일본·유럽 종목 움직임 원장이 거의 없다(6702.T 하나). 소프트뱅크 −7%가 없다 |
| 주말 뉴스 | 같은 피드 | 토요일 주기가 금요일 세션 주기를 대신한다. 위 첫 줄과 같은 원인 |
| 번역 | Workers AI | "Huang" → "황정음"(두 건), "job losses" → "실업자 증가"(뜻이 반대). 이름·방향을 검사하는 게이트가 없다 |

### B-3. 피드 상태 (meta.newsFeedHealth, 12/6 09:21Z)

| 피드 | 상태 | 마지막 정상 | 연속 실패 | 경고되는가 |
|---|---|---|---|---|
| **Google News - Movers** | no-current. 파싱 3, 유지 0, **누적 선택 0** | 정상이었던 적 없음 (firstSeen 12/5 16:31Z) | 19 | 24시간 경고(`newsFeedStaleMs`)까지 아직 약 5시간 남음. 7일 유휴 경고는 12/12 전에는 발동할 수 없다. 72시간이 지나야 실패로 처리된다. **지금 경고 없음** |
| Federal Reserve | no-current. 파싱 20, 창 안 0 | 12/2 20:51Z (약 86시간 전) | 76 | `quietMaxHours 336`(14일) 허용이라 경고 없음. FOMC 침묵 기간이라 정상일 수 있다. 다만 12/9 FOMC 발표가 이 피드에 걸려 있다 |
| AI/Semis (Google) | ok. 창 안 19 중 저품질 17, 선택 0 | 정상 | 0 | 품질 낮은 출처가 대부분이라는 점은 경고 대상이 아니다 |
| Analyst/Earnings | ok. 창 안 11 중 유지 1, 선택 0 | 정상 | 0 | 없음 |
| Results reactions | ok. 유지 4, 선택 0 | 정상 | 0 | 없음 |
| Wires: AI labs/Big Tech | ok. 유지 27, 선택 0 (누적 19/47회) | 정상 | 0 | 없음 |
| 나머지 37개 | ok | 정상 | 0 | — |

차선 단위로 보면 healthcare는 0/6(후보 8), ai-semis는 후보 320 중 19(같은 사건 148, entity-cap 59, 3등급 87). 토요일 주기 ai-semis는 후보 399 중 `lane-full` 251이었다.

---

## C. 구조적으로 빠진 것 (독자가 잃는 정도 순)

| 순위 | 빈틈 | 증거 | 담당 파일 | 가장 작은 구조 수정 | 게이트 |
|---|---|---|---|---|---|
| 1 | **뉴스 창과 원인 창이 화면의 세션이 아니라 지금 시각에 묶여 있다.** 주말·휴일에는 화면이 보여 주는 세션의 원인 기사가 빠지고 원인 표시도 사라진다 | #1, #7, #5, #33. 12/5 17:21Z 원장에는 있던 반도체 원인 `ai-revenue`가 12/6 09:23Z 원장에서 사라짐 | `scripts/lib/news-selection.mjs` `getKst0800NewsCycle`, `scripts/build-market-day.mjs:354` (36h), `src/domain/market/day/move-reason.js` | 원장 헤드라인 창을 `sessions.us`/`kr` 마감 기준(예: 마감 −18h ~ +36h)으로 바꾸고, 그 창에 해당하는 이전 주기 묶음을 이어 받는다. 세션이 바뀌지 않았으면 이미 붙은 묶음·지수 원인을 유지한다 | **없음.** 새 검사: "같은 세션인 동안 원인이 붙은 lead·major 사실이 원인을 잃으면 실패" |
| 2 | **lead 종목에 고유 악재가 있어도 묶음 움직임이 이기면 "뚜렷한 개별 소식 없이"가 된다** | #3. NVDA −7.8% > 반도체 −6.4%, 10-Q 지연과 청문회가 회사 사건으로 있었는데 첫 면 문장이 "개별 소식 없이" | `src/domain/market/day/move-reason.js` 규칙 2 (`distinct`는 `own`만 보고 `fits` 사건은 보지 않음) | 같은 방향의 regulatory·results 사건이 있고 종목이 묶음보다 더 움직였으면 "묶음 + 고유 사건"으로 둘 다 말한다. "개별 소식 없이"는 그 세션에 맞는 사건이 하나도 없을 때만 쓴다 | `ci-day-cause-check`는 fixture에서 lead 줄의 보도만 본다. 이 경우는 검사하지 않음 |
| 3 | **Movers 질의가 한국어 이름으로 나가서 죽어 있고, 경고도 없다** | 19번 실행 0건. #5 오라클, #9, #18, #19의 원인 줄 | `news-selection.mjs` `newsMoversOf`(fact.label), `moverFeeds`, `tickerNewsHeadlineNamesIssuer` | 질의와 이름 확인에 영문 회사명(`us-listings`/screener 이름)이나 심볼을 쓴다 | `ci-news-ranking-check:271`은 심볼만 확인한다. 새 검사: "mover 질의어가 ASCII" + "mover 피드가 하루 동안 0건이면 경고". 지금 24시간 경고는 firstSeen부터 세는데 이 피드는 정상이었던 적이 없다 |
| 4 | **±8% 대형주 움직임마다 원인 줄이나 "원인 못 찾음"이 있는지 보는 완결성 검사가 없다.** 원장은 마지막 세션만 다룬다 | 주간 ±8%가 108건(대부분 중소형). 오라클·AMD·ARM 원인 없음. 지난 세션(MDB, AI, DXCM)은 브리프에만 남음 | `src/domain/market/day/facts.js`, `build-market-day.mjs` | 원장에 세션 5개 분량의 종목 움직임과 원인을 남긴다. 원인 줄이 비면 "원인 못 찾음"을 명시한다 | 없음. `ci-reflection-sweep-check`는 수치 일관성만 보고 원인 유무는 보지 않음 |
| 5 | **비트코인 가격이 원장 사실에 없다** | #14. history에는 −14%가 있는데 시장 상태 AI가 "비트코인 자료 없음"이라고 씀 | `src/domain/market/day/facts.js` (btc 행은 정의돼 있지만 이번 원장 price 사실 22개에 없음) | btc를 미국 세션 기준 24시간 변화로 항상 넣고, 자료가 없으면 사실에 사유를 적는다 | 없음. 새 검사: "정의된 PRICE 자산이 모두 사실에 있거나 사유가 있다" |
| 6 | **정례 매크로 발표 결과 칸이 없다** (ISM, 한국 수출) | #11, #23 | `macro-calendar.json` 생산자, `data.json` macro | 일정이 있는 발표마다 N시간 안에 결과 행(값 또는 헤드라인)을 요구한다. ISM 값을 쓸 권리가 없으면 헤드라인으로 대신한다. 한국 수출은 산업부 보도자료나 연합 질의로 받는다 | 없음. 새 검사: "지난 일정 발표에 12시간 안에 결과 행이 있다" |
| 7 | **한국 지수 급변에 원인 줄이 없다** | #7. "오픈AI 쇼크"가 원인인데 지금 한국 헤드라인은 하루 뒤 미국 반도체로 돌린다 | `facts.js` price:kospi, `cause-topics.js` | 한국 지수 사실에도 `causeOf`를 붙이고, 원인 보도는 KST 같은 날 것만 쓴다 | 없음 |
| 8 | **번역에서 사람 이름과 방향이 틀린다** | "황정음"(2건), "실업자 증가" | `scripts/producer/market-narrative.mjs` `translateHeadlines` / `judgeKoreanTitle` | 원문에 고유명사가 있으면 고정 표기(젠슨 황 등)로 넣는다. job losses ↔ unemployment처럼 방향이 바뀌는지 검사하고, 틀리면 원문 제목을 쓴다 | 판정기는 있지만 이름·방향을 보지 않음 |
| 9 | **M&A와 해외 대형주 사건이 얇다** | #16 루멘텀 인수 없음, #6 소프트뱅크 없음 | `NEWS_FEEDS` Deals/M&A 하나, world 피드 하나 | wire 사이트 제한 "acquire OR merger OR deal $billion" 질의 추가. 원장에 일본·대만 상위 몇 종목 추가 | 없음 |
| 10 | **"그날의 상위 사건이 브리핑에 나오는가"를 보는 검사가 없다** | 브리핑 해설이 SiTime 분할을 12/4 헤드라인으로 든 것 | `src/domain/briefing/*` | 원장 materiality 상위 사건(가격·원인)이 브리핑 첫 면에 있는지 센다 | `ci-day-cause-check` 1번이 fixture에서 lead 줄만 본다. 실데이터 검사는 없음 |

### 지금 있는 게이트와 없는 게이트

- **있음**: 피드별 24시간 경고·72시간 실패와 7일 유휴 경고(`scripts/lib/operational-health.mjs`). 차선·발행사 상한·묶음 크기 고정(`ci-news-ranking-check`). lead 움직임의 보도 연결과 08:00 롤오버 fixture(`ci-day-cause-check`). 브리프 수치 검증(`ci-event-briefs-check`). 수치 일관성 sweep(`ci-reflection-sweep-check`).
- **없음**: 세션이 같은 동안 원인 유지(1). 고유 사건이 있는 종목의 "개별 소식 없이" 금지(2). mover 질의 언어와 한 번도 정상이 아닌 피드 경고(3). ±8% 움직임의 원인 완결성(4). 원장 가격 자산 완결성(5). 일정 발표의 결과 행(6). 한국 지수 원인(7). 번역의 이름·방향(8). 그날 상위 사건의 브리핑 노출(10). 지금 게이트는 모두 fixture나 구조를 보는 검사라서, 발행된 실데이터가 완결한지는 어느 것도 확인하지 않는다.

### 확인하지 못한 것

- 웹 결과가 얇은 항목: 세일즈포스·메이시스·달러트리·BoA·OPEC·일본은행·23시간 거래·이란 관련 12월 보도는 사이트 수집 기사만 근거다. 마벨 반응은 출처마다 날짜가 다르다. 한국 11월 수출은 2차 출처뿐이고 산업부 원문은 보지 못했다. ISM 서비스업(12/3) 값은 찾지 않았다.
- 캡처는 각 화면의 첫 탭뿐이다. 뉴스 "전체 뉴스" 98건, 시장 상태 › 한국, 브리핑 저장본은 보지 않았으므로, "묻힘"으로 판정한 항목 일부는 거기에 있을 수 있다.
- Movers 피드가 12/5 16:31Z 전에는 정상이었는지(상태 행이 그때 새로 생김)와, 원장 label이 한국어로 바뀐 시점은 추적하지 않았다.
- `price:btc`가 원장에서 빠진 정확한 코드 원인은 확인하지 않았다(history에는 값이 있음).
