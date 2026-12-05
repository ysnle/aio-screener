# AIO Screener 백지 재설계 핸드오프

2026년 12월 1일 KST 시작 · 구현 전 설계 · 초기 제품 기준 v60.84, 후속 VIX 감사 기준 v60.85

**내가 처음부터 짓는다면, AIO를 장 마감 뒤 한 종목의 판단을 내리고 그 판단이 언제 왜 바뀌었는지 다시 열어보는 조사 도구로 만든다.** 첫 화면은 저장한 조건과 조사에서 달라진 것을 보여 준다. 후보를 열면 통과 이유, 반대 근거, 다음 확인 사건을 한 자리에서 읽는다. 사용자가 결론을 저장하면 당시 볼 수 있었던 근거와 함께 남고, 다음 거래일에는 같은 질문을 새 관측으로 다시 열 수 있다.

첫 구현은 **미국 주식 한 범위, 저장 가능한 조건 하나, 두 완료장 비교, 종목 근거, 판단 저장과 복기**까지다. 시장과 테마의 깊이, 한국, 보유 분석, AI는 이 흐름에서 각자 가치를 증명한 순서에 따라 추가한다. 기능 규모를 줄여도 당시 알 수 있었던 값, 조건에서 제외된 이유, 정정으로 바뀐 결과는 첫 구현부터 기록한다.

**후속 시스템 감사**에서 v60.84의 계층·알고리즘·발행·브라우저를 고정 커밋으로 다시 확인했다. 첫 작업의 우선순위에는 자료 집합 검증, 캐시 세대, 종가와 봉의 일관성을 추가했다. 현재 적용 결과로 보이는 값과 개발자가 인증한 모델의 상태는 별도로 읽어야 한다. [감사와 재설계 우선순위](05-system-audit.md)

**직접 코드·의미 감사**에서는 기대값을 먼저 정한 58건을 사용했다. 실제 고정 발행 자료의 거래일 분모, 정확히 7%·20%인 조정 경계, 고정 뉴스 티커표와 개인 저장 읽기 등에서 불일치를 확인했다. 구현 명세에는 처음 만들 화면, 데이터와 시간 계약, 조건 평가, 발행·복구·AI와 인수 기준을 적었다. [직접 감사](23-direct-semantic-audit.md) · [재구축 구현 명세](24-greenfield-design-spec.md)

**장기 직접 감사의 재무·시세·계좌 작업**에서 고정·최신 SEC 원장을 각각 846개 종목에 걸쳐 재생했다. 최신 발행본과 원공시에서 AEHR의 회계연도 전환기 28일이 TTM 분자에서 빠지는 것을 확인했다. 계좌 IRR의 다중 해, 시세의 부호·세대, 반일장과 휴장 주봉을 별도 입력으로 직접 실행했다. [재무·시세·계좌 감사](28-financial-continuity-audit.md)

## 읽는 순서

| 문서 | 다음 작업자가 얻는 것 |
|---|---|
| [01 제품과 화면](01-product.md) | 대상 사용자, 첫 사용자 여정, 현행 20개 라우트 전부의 행선지, 기능을 되돌려 넣는 조건 |
| [02 데이터와 시스템](02-system.md) | 시점 데이터 모델, 조건 판정, 공시와 가격, 정적 발행, 로컬 저장, AI와 비용의 실제 계약 |
| [03 구축과 전환](03-delivery.md) | 첫 작업부터 배포 후보까지의 계획, 검증 픽스처, 이전·롤백, 중단 기준과 운영 절차 |
| [04 이력과 판단 근거](04-evidence.md) | 과거 재구축 시도와 변경 이력, 원장의 반복 실패, 현재 코드 대조, 증거 한계 |
| [05 시스템 감사](05-system-audit.md) | 계층·발행·상태 전이, 재현된 사례, 브라우저 및 라이브 증거 |
| [06 전체 소스와 검증 인덱스](06-source-index.md) | 857개 런타임 모듈, 225개 QA 게이트, 20개 워크플로의 전수 색인 |
| [07 알고리즘과 판정](07-algorithms.md) | 시장·선별·공시·시세·테마·개인·AI가 쓰는 계산, 한계와 이식 판단 |
| [08 코드 단위와 의미 대조](08-semantic-audit.md) | 공개 자료 교차 검산, 저장 조건·재무 조인·비교 표에서 재현한 의미 불일치 |
| [09 코드 단위 색인](09-code-units.md) | 44,337개 함수·메서드·콜백, 247개 워크플로 단계의 위치와 관측된 호출 |
| [12 전체 코드베이스 감사](12-whole-codebase-audit.md) | Git 추적 파일 3,250개, 브라우저 함수 호출, 배포 경계, QA 변경 영향과 개인 자료 복원 |
| [17 분기·완료장·운영 검증](17-residual-audit.md) | 함수보다 작은 실행 구간, 실제 3거래일과 동일 거래일 재발행, 원공시 검산, 등록 QA 결과 |
| [21 코드베이스 영역 지도](21-codebase-atlas.md) · [22 탐색기](22-codebase-explorer.html) | 전체 파일·함수·분기와 라우트·생산자·검사 사이를 검색하고 이동하는 오프라인 인수 자료 |
| [23 직접 코드·의미 감사](23-direct-semantic-audit.md) | 기대값, 실제값, 사용자까지의 코드 경로, 발행본의 영향 범위와 재설계에서 막을 조건 |
| [24 재구축 구현 명세](24-greenfield-design-spec.md) | 제품 선택, 각 화면의 소유권, 스키마와 판정, 발행·복구, 이행 순서, 단계별 완료 판정 |
| [25 실행 결과](25-direct-meaning-results.json) · [26 재현 스크립트](26-direct-meaning-replay.mjs) | 직접 실행 58건의 입력·기대값·실제값과 독립 검산 재현 |
| [27 브라우저 결과](27-direct-browser-results.json) | 데스크톱·휴대폰 너비에서 시장 상태 화면의 출처 범위 문구와 키보드 경로 |
| [28 재무·시세·계좌 감사](28-financial-continuity-audit.md) | SEC 원장 전체와 분기 연속성, 시간가중·금액가중수익률, 시세 입력·봉의 의미 |
| [29 재현 코드](29-financial-continuity-replay.mjs) · [30 고정본](30-financial-continuity-pinned.json) · [31 최신본](31-financial-continuity-current.json) | 실제 발행 원장 2개와 합성 입력의 결과, 자료 리비전·출처 증명 |
| [32 AI 근거와 운영 수집 기록](32-evidence-and-receipts-audit.md) · [33 재현 코드](33-evidence-and-receipts-replay.mjs) · [34 결과](34-evidence-and-receipts-results.json) | 답변의 값·주체·권한, Worker 정산, 발행 리비전 29개에서 캐시와 실제 수집의 차이 |
| [35 장기 감사 진행 기록](35-long-audit-progress.md) | 현재 직접 읽고 실행한 범위, 영역별 남은 검증과 완료 판정의 기준 |
| [36 저장·복원·갱신 수명주기](36-persistence-and-refresh-audit.md) · [38 Node 증거](38-persistence-results.json) · [40 Chromium 증거](40-persistence-browser-results.json) | 두 탭의 실제 저장 충돌, 구형 뉴스 이행, 금고 크기, 보관 실행의 정상 재현, 갱신 소유권과 캐시 세대 |
| [41 시나리오·매크로·테마 결합](41-market-joins-audit.md) · [43 직접 대조 증거](43-market-joins-results.json) | WTI 문턱, 기저 표본, 그룹 거래일과 동률, 국채 관측 단위, 상대회전 경로와 36개 실제 발행의 일치 범위 |
| [44 서비스 워커 발행 전환](44-release-transition-audit.md) · [46 브라우저 증거](46-release-browser-results.json) | 두 세대의 셸·자료 혼합, 온라인 교체 뒤 오프라인 가용성, 열린 탭 인계, 복구 상태 |
| [47 13F 원문부터 화면](47-13f-source-to-screen-audit.md) · [50 원문·코드 대조](50-13f-results.json) · [55 전체 저장 검산](55-13f-full-store-results.json) | SEC 두 분기 199행과 전체 저장·공개 자료, 금액·수량·의결권·근거 ID·옵션 표시 검증 |
| [51 AI 질문 계획·도구 수명주기](51-ai-tool-lifecycle-audit.md) · [53 실행 결과](53-ai-tool-lifecycle-results.json) | 가격과 원인 근거의 분리, 검색 주기와 횟수, 취소·중복 호출·프롬프트 입력 상한 |
| [56 브리핑·AI·지식 근거](56-evidence-lineage-audit.md) · [58 직접 대조](58-lineage-results.json) · [60 Chromium](60-lineage-browser-results.json) | 시장 원장 37개 발행본, 기사·촉매의 출처 전달, 지식·원칙의 출처와 214개 URL |
| [61 공개 발행과 갱신](61-publication-freshness-audit.md) · [63 갱신 원장](63-freshness-results.json) · [68 CI 배포 증명](68-live-ci-attestation.json) | 자동 35·수동 8 자료, 공개 32개 현재성 행, 출력 해시 105개, 선언과 실제 검사 커밋 |
| [69 전체 범위와 남은 완료 판정](69-coverage-and-open-items.md) | Git 전체 3,250개 파일의 소속과 범위, 도메인·운영별 직접 확인과 완료 수락 기준 |
| [70 감사 목표와 완료 조건](70-audit-objective-and-acceptance.md) | 코드·자료·배포·과거 기록의 고정 기준, 파일·함수·분기와 외부 증거별 완료 조건 |
| [71 SEC 전 기관 표지와 13D/G 주체](71-sec-filing-boundary-audit.md) · [72 재현기](72-sec-filing-replay.mjs) · [73 원문 관측](73-sec-official-source-observations.json) · [74 결과](74-sec-filing-results.json) · [76 Chromium](76-sec-filing-browser-results.json) | 37기관 공시 표지, 보유 행 2,930개, 달러 단위·정정·의결권, 13D/G 신고자와 발행사 구분 |
| [77 미국 재무부 공급 경로와 실제 관측](77-treasury-provider-transition-audit.md) · [78 재현기](78-treasury-provider-replay.mjs) · [79 결과](79-treasury-provider-results.json) | 기존 주소 404, 대체 공식 JSON·CSV·XML, 공개 지연, 2026년 겹치는 금리 값 600개와 결측·중복 날짜 반례 |
| [80 프론트엔드 UI·UX·디자인](80-frontend-ui-ux-audit.md) · [82 화면 DOM](82-frontend-surface-results.json.gz) · [88 소스 인벤토리](88-frontend-inventory.json.gz) · [89 재구축 설계](89-frontend-rebuild-spec.md) | 20라우트·7환경·100개 첫 화면, 공통 조작·디자인·레이어·터치·접근성, 결함과 화면별 열린 상태 |
| [84 키보드·레이어](84-frontend-interaction-results.json) · [86 상단·차트·테마·스크리너](86-frontend-detail-results.json) · [90 기존 게이트 대조](90-frontend-verification-results.json) · [92 복구 화면과 장애 상태](92-frontend-resilience-results.json) | 검색·용어사전·AI·뒤로가기, 320px 겹침, 검사 기대값 차이, 자료 실패 후 값과 포커스 |
| [93 화면 수치·시세·차트·문장](93-screen-content-audit.md) · [95 기준 화면](95-screen-content-capture.json.gz) · [97 두 자료판 재현 결과](97-screen-content-results.json) · [98 최신 Git 자료 화면](98-latest-screen-content-capture.json.gz) | 시장 원장, 홈·기술 차트·금리·스크리너·NVDA 수치의 근거 재현. AI 잠정 유가와 확정 종가를 잇는 근거, 날짜·단위·원천과 표시 계약 |
| [99 뉴스·공시·일정의 출처와 시간](99-event-content-audit.md) · [101 비교 원장](101-event-content-results.json) · [102 현재 자료판](102-current-event-screens.json.gz) · [103 장전](103-premarket-earnings-screens.json.gz) · [104 마감](104-close-earnings-screens.json.gz) | 제목 150행과 113개 번역 쌍, 공식 일정·실적 수치, 6개 회사 두 화면, 발표와 EDGAR 수리의 날짜 간격, 원장 중복과 발행 근거 |
| [105 순위·사후 검증·시장 점수](105-validation-semantics-audit.md) · [107 브라우저 확인](107-validation-browser.json) · [109 모델과 수치 재현](109-validation-results.json) | 기본 순위 1,057종목, 후보 기록 41행, 사후 이력 109행, 11개 보유 창과 비용·검정, 시장 점수 180행, 모델·모집단·시점 표시 |
| [110 조건 판정과 실행·재현 감사](110-screener-condition-unit-audit.md) · [112 단위 결과](112-screener-condition-unit-results.json) · [114 브라우저와 저장 기록](114-screener-condition-browser-results.json) | 맞춤 조건 35개, 문장 규칙 39개, 내장 정의 7개, 결측·괄호·엄격 경계, 표시 범위와 실행 범위, 조회·저장·재실행의 설계와 인수 조건 |
| [115 AI 조건과 실행 기록](115-ai-screener-and-archive-audit.md) · [117 단위 결과](117-ai-screener-unit-results.json) · [119 브라우저와 저장 기록](119-ai-screener-storage-browser-results.json) | AI 답변의 조건·시장·자료 실패·적용 순서, 복수 자식 논리 조합 7,290개, 자료 실패와 버전 교체, 두 탭의 저장·재생·복구와 새 설계 |
| [120 가격 원천과 조정 계열](120-price-lineage-audit.md) · [122 가격·발행 재현](122-price-lineage-results.json) · [124 Chromium 표](124-price-lineage-browser-results.json) | SNDK 결측 7일의 발행 수익률 재현, 3개 공식 분할과 공급자 일봉, 기본·확장 가격행 4,790개, 런타임 계보와 순위 판정 |
| [125 차트·종목·AI 가격 소비](125-chart-consumer-audit.md) · [127 단위 재현](127-chart-consumer-results.json) · [129 Chromium](129-chart-consumer-browser-results.json) | 실제 SNDK 종가와 결측 전후 일간 변동, 완료봉과 장중 고가의 출처, 주기 집계·한국 폴백·동일 종목 재시도 |
| [132 차트 지표·비교·작도](132-chart-study-audit.md) · [131 지표 재현](131-chart-study-results.json) | 볼린저 수렴과 신호 차이, RSI·MACD·피보나치·매물대·VWAP 경계, 비교 계열의 실제 날짜와 차트 키보드 조작 |
| [133 포트폴리오 환율·성과·ETF](133-portfolio-semantics-audit.md) · [135 함수·공개 자료](135-portfolio-semantics-results.json) · [137 Chromium](137-portfolio-semantics-browser-results.json) | AAPL 합성 장부의 원가와 총자산 보류, 벤치마크 날짜, 504개 실제 구성 행 및 SPLG→SPYM 변경의 화면과 AI 영향 |
| [138 시장 폭·시장 상태](138-market-breadth-audit.md) · [140 공개 80쌍과 경계 재현](140-market-breadth-results.json) · [142 Chromium](142-market-breadth-browser-results.json) | 과거 집계와 목록의 10개 수치 차이, 56개 분모 차이, SNDK 일일 여부, 최신 499개 표본과 AI·시장 상태의 기준일 |
| [143 한국 수급·참여](143-korea-flows-audit.md) · [145 원응답과 함수](145-korea-flows-results.json) · [147 Chromium](147-korea-flows-browser-results.json) | 외국인 순매수 전환 문구, 시장별 수집 결측과 지연, 국내 지수와 미국 장·원/달러의 관측 시각 |
| [148 투자 심리·변동성·신용](148-sentiment-basis-audit.md) · [150 시점 재현](150-sentiment-basis-results.json) · [152 Chromium](152-sentiment-basis-browser-results.json) | 12/03 심리 공포 2/6, 11/25 과거 집계 3/5와 4/6, 설문·채권의 관측일, VIX와 기간 결측 |
| [153 지수별 가격 온도·기저율](153-price-temperature-audit.md) · [155 원천과 통계](155-price-temperature-results.json) · [157 Chromium](157-price-temperature-browser-results.json) | 다섯 지수 41,475개 종가와 비중복 사례, 닛케이 종가 복구, 시간대·결측·미래 자료·지연 표시 |
| [158 신용 판정과 등급별 번짐](158-credit-history-audit.md) · [160 전 기간 검산](160-credit-history-results.json) · [162 Chromium](162-credit-history-browser-results.json) | 739개 판정일, 공식 NYSE 달력에서 8일 판정 변경, 등급별 기간과 정밀도, Git 발행 시차 및 지연 화면 |
| [163 VIX 과거 성과·저점 재시험](163-vix-stress-and-retest-audit.md) · [165 독립 집계](165-vix-stress-results.json) · [167 실제 Pages·로컬 Chromium](167-vix-stress-browser-results.json) | v60.85, 9,295개 종가쌍, 비중복 38/236, 288개 재시험 시점, 오래된 VIX의 ‘지금’ 표시 |
| [168 테마·섹터 회전](168-theme-rotation-audit.md) · [170 Pages 자료 재생](170-theme-rotation-results.json) · [172 실제 Chromium](172-theme-rotation-browser-results.json) · [173 후속 Git 자료 재생](173-theme-rotation-latest-git-results.json) | 원장 506행, 묶음 32칸, ETF 42종과 경로 840점, 실제 표의 분모·문장·모바일 정보와 자료판 결합 |
| [174 테마 근거·단계](174-theme-evidence-stage-audit.md) · [176 단계와 추정 재생](176-theme-evidence-stage-results.json) · [178 실제 Chromium](178-theme-evidence-stage-browser-results.json) · [179 후속 Git 자료 재생](179-theme-evidence-stage-latest-git.json) | 컨센서스 914개, 미국 테마 19개·섹터 11개, 시나리오 단계 44개, 과거 1,598개 겹친 관측, 휴장·실적 일정·수정 수집 계약 |
| [180 AI 공급망](180-ai-chain-audit.md) · [182 산식 재생](182-ai-chain-results.json) · [184 실제 Chromium](184-ai-chain-browser-results.json) · [185 최신 Git 자료 재생](185-ai-chain-latest-git.json) | 16층·97개 심볼의 가격, 14개 층 PER, 대만 16개사 월매출, 빅테크 5개사 현금흐름, 7개 조달 고리, 하락 문장의 인과 및 시점 경계 |
| [186 산업 지도](186-atlas-graph-audit.md) · [188 전체 그래프와 거래 재생](188-atlas-graph-results.json) · [190 실제 Chromium](190-atlas-graph-browser-results.json) | 기업 스토리 274개, 관계 953개, 투자·계약 43개, 구조 노드 95개, 원공시·보증 역할·딥링크·데이터센터 가용성 |
| [191 리서치 라이브러리 검색과 학습 기록](191-knowledge-search-learning-audit.md) · [193 전수 구조와 함수 재생](193-knowledge-search-learning-results.json) · [195 실제 Chromium](195-knowledge-search-learning-browser-results.json) | 브라우저 색인 476개, AI 색인 217개, 학습 경로 16개, 구두점·별칭과 잘못된 자료 가산, 503 복구, 다중 탭 기록 보존 |
| [196 용어 사전과 상단 검색](196-glossary-command-audit.md) · [198 조립 사전 전수 재생](198-glossary-command-results.json) · [200 실제 Chromium](200-glossary-command-browser-results.json) | 실제 레지스트리 443개, 밑줄 표제 76개, 정확 항목 오연결, 별칭과 정의·산식·한계의 의미 |
| [201 도움말 기준표와 판정](201-guide-rules-and-search-audit.md) · [203 판정 함수와 자료판 비교](203-guide-rules-replay-results.json) · [205 실제 Chromium](205-guide-rules-browser-results.json) | 기준표 11행, 합성 57사례, 실제 자료판 2개, 시장·매크로 조건의 의미, 첫 방문 전후의 검색, 키보드·터치 초점과 뒤로 가기 |
| [206 도움말 고지와 개인정보](206-guide-disclosures-and-privacy-audit.md) · [208 번역·기록 함수와 자료판](208-guide-claims-results.json) · [210 실제 Chromium과 모의 AI](210-guide-claims-browser-results.json) | 제목 423행, 번역 대체와 원문 표시, 채팅 동의·철회와 재전송, PIN 보호 범위, 대화 재사용과 15분 탭 복구 |
| [211 원천 등록부와 이용권·발행](211-source-registry-and-rights-audit.md) · [213 고정 자료판 재현](213-source-rights-replay-results.json) · [215 실제 Chromium](215-source-rights-browser-results.json) | 22개 분류 전체의 관측·이용 자격, 시세 21행, ICE 5계열 3,929관측, 공개 지문 5개, 신용 판정과 대체 입력, 승인 철회와 설계 수락 기준 |
| [216 공개 시세와 소비 경로](216-quote-consumer-audit.md) · [218 로더·시장·AI 함수](218-quote-consumer-results.json) · [220 공개 Worker와 정적 폴백](220-quote-consumer-browser-results.json) | 시세 21개별 소비, 두 공개 자료원의 16행·21행 차이와 장 연결, 관측 종류·단위·시각·저장 경합, 재구축 수락 기준 |
| [221 공개 자료 교체와 캐시 철회](221-public-cache-withdrawal-audit.md) · [223 서비스워커 및 열린 탭](223-public-cache-browser-results.json) · [225 고정 제품의 신용 카드](225-withdrawn-credit-screen-results.json) | 404·410·451과 오프라인, 늦은 응답의 캐시 재기입, 삭제 이후의 탭 상태, 두 폭의 신용 348bp 표시와 미수신, 오프라인 인수 기준 |
| [226 생산자 커밋과 배포 증명](226-release-proof-and-convergence-audit.md) · [228 코드 선택과 재시도](228-release-proof-replay-results.json) · [231 공개 바이트와 CI 증명](231-release-proof-paired.json) | 매니페스트 373개와 Git 자료·설정 10개, 축소·전체 CI의 연결, 조합 트리·HEAD·index의 차이, 재시도 선택의 반례와 인수 기준 |
| [235 시장 갱신 중단과 문장 기준](235-market-refresh-incident-and-claim-contract.md) · [236 운영 실패 전수](236-market-refresh-failure-window.json) · [238 BTC 기준 종가](238-market-claim-time-results.json) · [240 문장 검사 분모](240-market-claim-coverage-results.json) | 36개 운영 실행, BTC 날짜 오류 9회와 금리 순위 27회, 후보 미기록, 시장과 다른 발행의 지문, 7,284개 미비교 근거 분류 |
| [241 재무 공시 현금 사슬과 화면·AI 분류](241-earnings-quality-claim-audit.md) · [243 공개 재무 재계산](243-earnings-quality-claim-results.json) · [245 Chromium](245-earnings-quality-browser-results.json) | 발행사 795개, 연간 기록 4,643개, 화면 수치 9,103개 재계산 및 기존 검사에서 미비교 6,554개, 달러 차액의 처리, 화면·도구 분류 차이 |

## 첫날 선택을 고른 이유

| 선택 | 내가 감수하는 비용 | 다시 열 조건 |
|---|---|---|
| 종목을 더 찾는 것보다 지난 조사에서 달라진 것을 먼저 보여 준다 | 첫 방문에는 개인 기록이 없으므로 예시 조건을 직접 실행하는 짧은 동선이 필요하다 | 실제 사용자가 반복 방문해도 저장 동작을 쓰지 않고 당일 탐색만 하는 경우 |
| 판단의 최소 단위를 대상·시점·근거·반증이 붙은 기록으로 삼는다 | 식별과 시점을 먼저 모델링해야 하고, 저장한 원자료를 모두 가져갈 수 없을 수 있다 | 재개 과업에서 날짜와 근거를 보존한 링크만으로 같은 성공률이 나오는 경우 |
| 새 앱은 격리해 첫 여정을 완주시키고 기존 서비스는 비교 기준으로 사용한다 | 운영자가 잠시 두 앱을 비교하고 차이를 판정해야 한다 | 현행에 두 세션 비교와 복기만 붙여 같은 과업을 더 적은 비용으로 완수하면 전면 재구축을 접는다 |
| 정적 배포와 단일 타입 검사 런타임으로 시작한다 | 새 빌드 도구와 파서에 유지 비용이 생긴다 | 대표 데이터를 처리할 때 네트워크·메모리·상호작용 예산을 반복해서 넘거나 공동 편집이 실제 요구가 되는 경우 |
| AI는 조사 화면에서 선택적으로 호출한다 | 빈 입력창으로 시작하는 유연성을 잃고 첫 방문의 해설은 짧아진다 | 같은 과업에서 선택적 AI가 조사 시간을 줄이고 근거 오류율과 비용 기준을 지킬 때 범위를 넓힌다 |

## 기준선과 작업의 경계

직접 감사의 코드는 `e4a17715d`의 **v60.84**로 고정했다. 2026-12-02 21:39 KST의 공개 Pages 관측은 v60.84, `feeea853a`, 배포 실행 `46880516395`였다. 2026-12-03 조건 감사에서는 GitHub `main` `01f1b3df`, 가격 원천 감사에서는 `44d5d11c`의 공개 자료를 고정 소스에 겹쳐 로컬에서 실행했다. 공개 바이트 105개와 CI 증명을 확인한 이전 관측은 배포 감사에 남아 있다. [고정 소스와 12월 3일 Git 자료 비교](https://github.com/ysnle/aio-screener/compare/e4a17715db36dc9db2528dcdc3b3509af013ee09...44d5d11cd9c19023491682990634365f2b80031e) · [공개 배포 기록](https://ysnle.github.io/aio-screener/deployment.json) · [이전 공개 바이트 검증](61-publication-freshness-audit.md)

2026-12-03 23:05 KST에 확인한 Pages는 v60.84 `2c9b2909`였다. 기본·확장 가격 파일의 바이트가 `44d5d11c` 자료판과 같았고 해당 범위의 소스도 동일했다. 별도 외부 검사에서는 공개된 AI 제공자 HTTP 429 상태가 두 번 관측됐다. [가격 파일과 배포·외부 검사](120-price-lineage-audit.md)

2026-12-05 최신 기준으로 추가한 라이브러리 감사는 GitHub `main` `ad48bfeff`와 Pages v60.85 `bda2aafa`를 고정했다. 공개 지식 파일 4개의 바이트를 다시 대조했다. 학습 그래프는 제작 전용이어서 저장소에서 직접 검산했다. [최신 기준과 재현 도구](191-knowledge-search-learning-audit.md)

백지 재설계의 대상으로 기존 화면 수, 점수, 도구, 공개 범위, 대상 시장, 예산 정책, 검증 체계를 모두 열었다. 지금 운영 중인 서비스의 승인된 규칙과 공개 설정은 소유자가 전환하기까지 적용된다. 외부 데이터 권리, 비밀, 개인 기록 보존은 구현 계약의 입력이다. 이 배치는 설계와 근거 문서이며 구축과 배포는 [인수 순서](03-delivery.md)에 있다.

## 다음 작업자의 시작점

1. `version.json`, `git status --short`, 현재 라우트와 실제 배포 버전을 분리해 적는다.
2. [03의 0단계](03-delivery.md)에서 동일한 자료를 쓰는 현행 작업과 새 여정의 비교 과업을 고정한다.
3. 재배포 가능한 시점 자료가 있으면 첫 후보에 대해 **왜 통과했는지, 이후 왜 달라졌는지**를 한 건 끝까지 재생한다. 자료가 부족하면 합성 예시로 코드 계약을 검증하고 실제 비교는 보류한다.
4. 두 거래일의 입력, 조건 버전, 기대 결과, 개인 데이터 이전 가능성을 먼저 남긴 뒤 UI를 연결한다.
