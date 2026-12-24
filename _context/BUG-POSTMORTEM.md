---
last_verified: 2026-12-24
confidence: medium
derived_facts: see _context/CURRENT-STATE.md (generated) for latest P/R/QA/version
---

# 결함 사후 분석 원장 (P 항목)

새 항목은 `node scripts/record-fix.mjs`가 첫 `## P` 헤딩 바로 위에 넣는다(최신이 위). 손으로 쓰지 않는다(R3·C1). 전체를 읽지 말고 P 번호·파일명·원칙 id로 검색한다. 규칙과 원칙은 `RULES.md`의 C1~C18 색인, 반복 결함을 게이트로 올리는 절차는 `AGENTS.md`의 마감 절이 정본이다. 결함이 아닌 기능·정리는 P를 받지 않는다(change-only).

이 원장은 다음 작업을 바꾸는 것만 남긴다(소유자 2026-11-19): 반복 결함 클래스 표, v60.30 이후 항목의 전문(record-fix가 새 항목을 전문으로 넣는다), v60.30 이전 항목마다 한 줄 `## P<번호> - <릴리스> - <제목> · 원칙 <R/C id> · 교훈 <어긴 규칙> · 검사 <막는 게이트> · 파일 <경로>`. 증상·원인·수정·검증 전문은 git 히스토리에 있다: `git show d0bbbcae3:_context/BUG-POSTMORTEM.md`(P703 이하는 그보다 앞선 2026-07-18 이전 리비전). 결번 또는 비결함 번호: P617~P619, P650, P670, P710, P723, P725(v53.7 기능 작업).

## 반복 결함 클래스 — 원칙별 집계

같은 원칙에서 결함이 계속 나오면 사례를 더하지 말고 공용 함수·전 표면 스캔·시간표 전수 검사로 닫는다(R734). 아래 표는 원장 본문에서 기계적으로 센 탐색 보조이고 의미 판정이 아니다.

<!-- ledger-class-report:begin -->
집계 2026-11-20: P 항목 2111건 중 원칙에 연결된 809건, 연결 없음 1302건(대부분 v52 이전, R/C 인용 없음). 한 항목이 여러 원칙을 인용하면 각 원칙에 센다. 최근 = P1900 이후. 재생성: `node scripts/ledger-class-report.mjs --write`.

| 원칙 (RULES.md) | P 항목 | 최근 | 최신 사례 |
|---|---:|---:|---|
| C1 기록·버전·원장은 스크립트가 쓴다 | 99 | 28 | P2366, P2364, P2277 |
| C2 작업 공간 사실은 생성되고, 도구는 정본 하나에서 나온다 | 29 | 1 | P1905, P1597, P1595 |
| C3 검증은 실제 결과를 증명한다 | 58 | 18 | P2636, P2635, P2181 |
| C4 한 의미에는 한 구현 | 149 | 21 | P2219, P2212, P2211 |
| C5 화면은 라우트가 소유한다 | 31 | 4 | P2182, P2146, P2144 |
| C6 표시는 기기에 적응하고 접근성을 지킨다 | 19 | 3 | P2227, P2082, P1966 |
| C7 읽는 문장은 관측과 근거만 말한다 | 38 | 20 | P2183, P2179, P2085 |
| C8 결측은 값이 아니다 | 67 | 15 | P2184, P2178, P2149 |
| C9 현재성은 관측 시각과 달력에서 나온다 | 66 | 19 | P2557, P2226, P2213 |
| C10 한 지표에는 한 원천과 한 표시 owner | 62 | 22 | P2184, P2180, P2178 |
| C11 판단은 근거 게이트와 검증된 방법을 거친다 | 118 | 30 | P2629, P2571, P2566 |
| C12 종목과 공시는 정확한 등록으로만 식별한다 | 15 | 5 | P2036, P2002, P1973 |
| C13 생산자는 수집→산출물→소비→감사를 닫는다 | 141 | 17 | P2599, P2150, P2145 |
| C14 뉴스와 외부 정성 자료는 출처를 지닌 참고 입력이다 | 27 | 15 | P2555, P2232, P2146 |
| C15 지식·학습 자료는 구조와 의미를 따로 인증한다 | 39 | 5 | P2059, P2021, P2014 |
| C16 AI는 공용 Worker 한 경로와 근거 계약을 쓴다 | 41 | 9 | P2596, P2390, P2388 |
| C17 운영·배포·보안은 증거로 닫힌 쪽에 선다 | 85 | 13 | P2311, P2215, P2163 |
| C18 퇴역한 기능은 흔적 없이 걷어낸다 | 22 | 1 | P2046, P1672, P1671 |
<!-- ledger-class-report:end -->

## 옛 반복 클래스 (v53 이전 수기 표, R25 승격 원장)

| 클래스 | 대표 P | 상태/게이트 |
|--------|--------|------------|
| 진척 인플레이션 (실행 소유권 이전 없이 선언식 상태 승격 — scaffold/신규 파일 수를 완료로 오인) | P736 P740 | **R352 승격 완료** — `architecture/route-owners.json` 대조 검증(ci-retirement-contract/ci-operations-status-check), "게이트는 선언이 아니라 실측을 검증" 원칙 |
| 이중 표면·그림자 구현 드리프트 (동일 판정의 중복 구현 중 한쪽만 수정) | P276 P492 P605 P606 P625 P713 P719 P741 P745 | ci-structural(그림자 선언), "동일 지표 소비 표면 grep 전수" 원칙, **AG-DOM-WRITER 신설**(P741, native/legacy id 교집합 0). P745: sloppy-mode 함수 재대입(`name = function(){}`)이 앞선 `function name(){}` 선언을 이름만 재사용해 완전히 덮어쓰는 패턴도 "이중 구현"의 한 형태 — grep으로 동일 이름 재선언/재대입 여부를 확인할 것 |
| 생산자-소비자 파이프 단절 (인프라·필드만 만들고 소비 경로 미연결) | P239 P548 P652 P664 P721 P724 P743 | "읽기 코드 존재≠필드 존재 — 쓰기 지점 grep 실증" 원칙. P743: cross-module 브릿지 API는 "소비 측"과 "노출/필터링 측"이 분리된 별도 계약일 수 있음 — 실브라우저 게이트로 종단 간 확인 필수 |
| 관측 시점 리터럴 부패 (달력 회전·시장값 회전·데이터 상태 영구 단언) | P604 P627 P713(T884) P715('1,508') P720('5/5') P722 | R279 계열. `grep "=== '20"` 스윕, 감사 토큰에 비숫자 컨텍스트 의무 |
| fail-closed 위반 (결측·정적·합성값의 현재 판정 승격) | P635 P649 P706 P712 P713 P717 P718 | R340~R342, ci-static-data-contract 22카테고리 |
| 매매 지시·과신 라벨 발화 (정적 UI 포함) | P490 P512 P535 P714 P720 | P714 관측형 전환 + 지시 문형 grep |
| HYG 달러 가격 임계로 신용 판정 | P576 P713 P714 P726(5표면 전부 해소) | **R343 승격 완료** — `grep -E "hyg\s*[<>]"` QA §0/§4 상시 편입 |
| silent fail (실패를 삼키고 정상처럼 보임) | P352 P410 P415 P523 P546 P565 P707 | 실패 상태 명시 렌더 + lineage 게이트 |
| XSS/이스케이프 누락 | P433~P438 P558 P566 P567 | escHtml/safeHtml 스윕, runtime contract |
| 일괄 치환·스윕 부작용 (sed/이모지 제거가 코드 파괴) | PR-P135 P678 P680 | R309 — 스윕 후 빈 버튼·양쪽-빈 삼항 전수 검색 |
| init 가드·cleanup 라이프사이클 | P56 P484 P568 | QA 3B 단계, 타이머 레지스트리 |
| 인코딩/mojibake 파손 | P507계열 P583 P596 P660 | ci-control-char-check (baseline) |
| 테스트가 artifact 내용에 의존 (데이터 상태 바뀌면 CI RED) | P648 P677 P709 P720 P722 | "가용/불가용 양쪽 분기 검증" 원칙, push 전 이중 artifact 실행 |
| 자기평가 오류 ("이미 됐다" 무검증 주장) | P631 P687 P688 | "기존 확인 기록 재검증 없이 신뢰 금지" (memory/feedback) |

---

## P3128 - v61.18 - 한국 시장 폭과 스크리너가 다른 거래일의 종목을 집계 (2026-12-24)

- symptom/reproduction: 12월 24일 스크리너는 238개 종목을 반영했지만 브리핑은 23일 종가 한 건을 더한 239개로 참여도를 표시했다.
- root_cause: 시장 폭과 테마 계산에 스크리너의 거래일 보류 조건이 없었다.
- fix: 시장별 종가 기준일과 일치하는 종목을 집계하고 원본 종목의 개별 조회는 유지한다.
- violated_rule: R670 종가 기준과 미확인 관측 보류
- prevention: 서로 다른 거래일의 두 종목을 투입해 전날 값이 분모와 이동평균 비율에 들어오면 실패시킨다.
- verification/residual: v2 pipeline.test.ts의 혼합 거래일 사례가 수정 전 2종목 50%, 수정 후 1종목 0%로 통과했다.
- files: v2/apps/pipeline/src/convert-v1.ts, v2/apps/pipeline/src/lib/breadth-builder.ts, v2/apps/pipeline/src/pipeline.test.ts

## P3127 - v61.14 - 서로 다른 통화의 종가를 모은 화면에서 하루 등락의 날짜가 사라짐 (2026-12-17)

- symptom/reproduction: 미국 12/15, 한국 12/16 보유 예시에서 달러 종목만 오늘 변화로 표시되고 다음날 실적 소식이 함께 붙었다.
- root_cause: 화면 전체의 종가 날짜 개수를 기준으로 한 통화의 거래일을 정했다.
- fix: 통화와 거래일별로 묶고 장중 시세를 분리했다. 시점 이후 실적은 기여도 설명에서 제외한다.
- violated_rule: C1 수치와 기준 시각을 함께 밝힌다.
- prevention: portfolio-hero-totals에 두 통화·서로 다른 거래일·장중 시세와 기여도 합 검사를 추가했다.
- verification/residual: 수정 전 혼합 사례 실패, 수정 후 단위 검사 통과 및 브라우저 예시 12/15 달러 +0.1%, 12/16 원화 +1.3% 분리 확인.
- files: src/domain/portfolio/hero-totals.js, src/ui/pages/portfolio.js, scripts/unit-cases/portfolio-hero-totals.mjs

## P3126 - v61.13 - 펀드 보유 권리가 확장 보통주 목록과 수집 누락에 포함됨 (2026-12-16)

- symptom/reproduction: 확장 종목의 미산출 24개에 CVR 2개와 에스크로, 주식 워런트가 섞여 있었다.
- root_cause: IWM 보유 내역에서 자산 유형이 Equity이고 거래소가 있으면 보통주로 취급했다.
- fix: 명칭 끝의 명시적 권리 유형을 걸러내며 발행사 이름 앞의 CVR은 보존한다.
- violated_rule: C12 종목과 공시는 정확한 등록으로만 식별한다.
- prevention: 거래소가 있는 세 종류의 권리와 정상 발행사를 섞은 CSV를 ci-screener-extended-contract-check에 추가했다.
- verification/residual: 재현 입력에서 수정 전 네 행, 수정 후 보통주 한 행. 확장 계약 61개와 미국 상장 목록 검사 통과.
- files: scripts/lib/extended-universe.mjs, scripts/ci-screener-extended-contract-check.mjs

## P3125 - v61.08 - 나스닥 100의 작은 변동을 지수 전체로 확대해 설명 (2026-12-16)

- symptom/reproduction: 미국 12월 15일 S&P 500이 1.3% 내렸는데 홈에는 지수가 1% 안에서 움직인 날로 표시됐다.
- root_cause: 주도주 지수의 변동폭만 보고 전체 시장의 움직임을 설명했다.
- fix: S&P 500의 상승·하락 폭을 따로 확인하고 작은 움직임은 관측한 나스닥 100으로 범위를 한정한다.
- violated_rule: C9 비교 대상과 관측 기준을 확인한다
- prevention: scripts/ci-market-story-check.mjs에서 나스닥 100이 보합권이어도 S&P 500이 양방향으로 1%를 넘은 경우를 재현한다.
- verification/residual: node scripts/ci-market-story-check.mjs 통과. 12/15 종가 화면에서 S&P 500과 나스닥 100의 하락 폭 비교를 확인했다.
- files: src/domain/market/story/session-read.js, scripts/ci-market-story-check.mjs

## P3124 - v61.08 - 클라우드 매출 성장 전망이 회사 전체 매출 전망으로 표시됨 (2026-12-15)

- symptom/reproduction: 오라클의 달러 기준 다음 분기 전체 매출 성장률 36~40% 대신 클라우드 75~81%가 표시됐다.
- root_cause: 한국어 매출만 찾는 조건이 영문 total revenues를 놓치고 사업부 매출을 선택했다.
- fix: 기간과 회계 기준을 제외한 전체 매출 항목만 비교하고 공시 성장률의 통화 기준을 표시한다.
- violated_rule: C9 수치의 비교 대상과 기준을 확인한다
- prevention: scripts/unit-cases/w3-briefing-news.mjs에서 사업부 단독과 전체 매출의 두 배열 순서를 검사한다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs 통과. 실제 공시로 홈의 달러 기준 36~40%와 클라우드 실적 별도 표시를 확인했다.
- files: src/domain/briefing/earnings-summary.js, src/domain/briefing/reaction-read.js, scripts/unit-cases/w3-briefing-news.mjs

## P3123 - v61.08 - 연말에 다음 물가 발표보다 다음 해 일정을 먼저 안내 (2026-12-14)

- symptom/reproduction: 12월 PCE가 남았는데 금리 화면은 다음 1월 CPI를 먼저 안내했다.
- root_cause: 종류별 고정 순서에서 첫 항목을 뽑고 연도가 빠진 표시 문자열로 정렬했다.
- fix: 발표 시각을 보존해 조건 안과 조건 사이에서 같은 시간순을 쓴다.
- violated_rule: C9 현재성은 관측 시각과 달력에서 나온다
- prevention: scripts/unit-cases/macro-faces.mjs에서 두 해에 걸친 발표 순서와 조건 간 비교를 검사한다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs 및 로컬 금리 화면에서 12/23 PCE가 1/13 CPI보다 먼저 표시됨을 확인했다.
- files: src/domain/scenarios/macro-crossroads.js, src/ui/components/rate-hub.js, scripts/unit-cases/macro-faces.mjs

## P3122 - v61.04 - 자료 다시 시도가 성공하면 키보드 초점이 BODY로 사라짐 (2026-12-12)

- symptom/reproduction: history.json·data.json을 막은 뒤 다시 시도 버튼에서 Enter를 누르고 자료가 도착하자 안내 줄이 지워지며 초점이 BODY가 됐다.
- root_cause: installLoadFailureNotice의 retry가 안내 노드를 지우며 그 안의 초점 버튼도 함께 지웠고, 초점을 옮길 곳을 정하지 않았다.
- fix: 다시 시도를 누를 때 초점이 그 버튼에 있었으면, 성공 후 현재 화면 제목(.page.active .page-title)으로, 다시 실패하면 새 다시 시도 버튼으로 옮긴다. 그 사이 다른 곳으로 옮긴 초점은 그대로 둔다.
- violated_rule: 초점이 있던 노드를 지우는 갱신은 초점의 다음 자리를 정한다
- prevention: SA-02 장애 브라우저 고정 검사가 키보드 다시 시도 뒤 초점이 화면 제목에 있는지 확인한다(이전 코드에서는 BODY로 실패).
- verification/residual: node scripts/ci-sa-02-outage-browser-fixture.mjs
- files: src/ui/components/data-state.js, scripts/ci-sa-02-outage-browser-fixture.mjs

## P3121 - v61.04 - 검색 0건·실패를 상시 상태 노드가 알리지 않음 (2026-12-12)

- symptom/reproduction: 검색 결과가 0건이거나 리서치·도움말 목록을 받지 못하면 화면에는 문구가 보였지만 대화상자의 상시 aria-live 노드는 빈 문자열이었다. 문구는 결과 목록 안에 새로 넣은 role=status·alert에만 있었다.
- root_cause: paint가 결과 건수가 있을 때만 상태 노드에 썼고, 빈 결과·실패·불러오기 시간 초과는 목록 안의 새 상태 요소가 맡았다.
- fix: statusText 하나가 건수, 찾는 중, 받지 못한 목록, 0건 문구를 상시 노드 #aio-command-status에 쓴다. 목록 안 상태 요소는 role을 지워 두 번 알리지 않는다. renderDataState의 시간 초과는 onTimeout으로 같은 노드에 알린다.
- violated_rule: 한 대화상자의 상태 변화는 상시 live 노드 하나가 알린다
- prevention: 검색 표면 계약이 0건과 실패 문구가 상시 상태 노드에 있고 목록 안에 live 영역이 없음을 확인한다.
- verification/residual: node scripts/ci-search-surface-contract.mjs
- files: src/ui/navigation/command-search.js, src/ui/components/data-state.js, scripts/ci-search-surface-contract.mjs

## P3120 - v61.04 - 낮은 화면에서 AI 패널을 열면 입력 자동 초점이 제목과 닫기를 화면 밖으로 밀어냄 (2026-12-12)

- symptom/reproduction: 320x205(400% 확대)에서 AI 패널을 열자 패널이 164px 스크롤되어 닫기 버튼이 y=-138, 입력칸 아래쪽이 210px로 화면 밖이었다.
- root_cause: 패널은 overflow: hidden인 세로 flex였고 제목·안내·질문 칩·입력의 합이 화면보다 컸다. 지연된 입력 초점이 숨은 스크롤 영역을 밀어 머리 부분이 함께 사라졌다.
- fix: 패널을 명시적 스크롤 소유자(overflow-y: auto)로 두고 제목과 닫기 줄을 그 안에서 sticky로 고정했다. 높이 480px 이하에서는 대화 영역이 최소 96px를 지킨다. 폰 폭의 position: relative는 sticky로 대신했다.
- violated_rule: 패널의 제목과 닫기는 패널 자신의 스크롤 영역 안에서 고정한다
- prevention: 검증 스크립트로 320x205와 640x410에서 열기 후 닫기와 입력이 모두 화면 안에 있음을 확인했다(닫기 y=26, 입력 139-183). 상설 게이트는 없다.
- verification/residual: Playwright 320x205 @4x, 640x410 @2x에서 AI 패널 열기 후 닫기·입력 사각형
- files: src/ui/styles/soft-ui.css

## P3119 - v61.04 - 강제 색상 모드에서 상단 검색 아이콘과 경고 띠 아이콘이 사라짐 (2026-12-12)

- symptom/reproduction: 강제 색상(Windows 고대비)에서 좁은 폭의 상단 검색 버튼은 대비되는 픽셀이 0개인 빈 칸이 됐다(일반 색상 190개). 경고 띠(.sx-banner)의 경고 표시도 334개에서 0개가 됐다.
- root_cause: 두 아이콘은 CSS mask에 background-color로 칠했는데, 강제 색상은 모든 배경을 Canvas로 바꿔 칠한 색이 사라졌다.
- fix: forced-colors: active에서 두 아이콘(검색 돋보기, 경고 표시)과 현재 탭 점에 forced-color-adjust: none과 시스템 전경색(ButtonText, CanvasText)을 준다. 셸의 mask 아이콘은 이 두 개가 전부다.
- violated_rule: 모양을 배경색으로 그린 아이콘은 강제 색상에서 시스템 전경색을 쓴다
- prevention: 터치 인체공학 브라우저 게이트가 강제 색상 320px에서 두 아이콘의 대비 픽셀이 0보다 큰지 확인한다(현재 195, 345; 규칙을 빼면 0, 0으로 실패).
- verification/residual: node scripts/ci-touch-ergonomics-browser-check.mjs
- files: src/ui/styles/shell-overlays.css, src/ui/styles/soft-ui.css, scripts/ci-touch-ergonomics-browser-check.mjs

## P3118 - v61.04 - 200%·400% 확대에서 키보드 초점이 하단 탭 막대 뒤에 가려짐 (2026-12-12)

- symptom/reproduction: 640x410(200%)과 320x205(400%) 화면에서 20개 화면의 첫 8회 Tab 160개 중 각각 24개, 52개 초점이 하단 탭 막대에 완전히 가려졌다(포트폴리오 첫 종목 추가 포함). 막대와 겹친 초점은 36개, 123개였다.
- root_cause: 탭 막대 높이만큼의 scroll-padding-bottom이 html에 있었지만 .app이 화면에 고정되어 실제로 스크롤하는 요소는 #main-content였다. 초점 이동이 막대 아래까지만 스크롤했다. 205px 높이에서는 64px 고정 막대가 화면의 3분의 1을 차지했다.
- fix: scroll-padding-bottom을 스크롤 소유자 .content(#main-content)로 옮기고 html 규칙을 지웠다. 높이 400px 이하의 좁은 화면(가로 폰, 400% 확대)에서는 탭 막대와 그 예약 여백을 없애고 상단 메뉴가 같은 목적지를 연다.
- violated_rule: 고정 레이어가 예약한 공간은 실제로 스크롤하는 요소에 둔다
- prevention: 터치 인체공학 브라우저 게이트가 200%·400% 확대 뷰포트에서 모든 화면의 첫 8회 Tab 초점이 고정 탭 막대와 겹치지 않음을 확인한다. html로 되돌리고 막대를 항상 두면 200%에서 25~31개, 400%에서 114~117개 위반으로 실패한다.
- verification/residual: node scripts/ci-touch-ergonomics-browser-check.mjs
- files: src/ui/styles/soft-ui.css, scripts/ci-touch-ergonomics-browser-check.mjs, architecture/qa-pipeline.json

## P3117 - v61.04 - 화면 사이 일회용 전달이 전역 한 칸이라 엇갈린 소비가 지우고, 만료가 없고, 두 번째가 첫 번째를 덮음 (2026-12-12)

- symptom/reproduction: 종목이 다른 소비가 값을 지워 올바른 소비가 받지 못했고, 24시간 지난 값을 받았고, 다른 화면으로 가는 두 번째 링크가 첫 번째를 덮었다.
- root_cause: setResearchHandoff가 하나의 전역 슬롯에 라우트만 묶었다.
- fix: 전달은 라우트마다 한 칸, 주체(종목·테마)와 시각을 싣는다. 라우트와 주체가 맞을 때만 소비하고, 60초 뒤 만료, 다른 화면으로 이동이 확정되면 버린다.
- violated_rule: 일회용 전달은 한 번의 이동에 묶인다
- prevention: y8-transitions 6절
- verification/residual: node scripts/ci-esm-core-unit-check.mjs
- files: src/ui/navigation/research-handoff.js, scripts/unit-cases/y8-transitions.mjs

## P3116 - v61.04 - 퇴역한 #technical 링크를 앱 안에서 열면 metric·timeframe·return이 사라짐 (2026-12-12)

- symptom/reproduction: 등록 13개 링크가 첫 진입에서는 #charts?metric=…를 지켰지만 앱 내부 이동에서는 #charts만 남았다.
- root_cause: showPage의 별칭 변환이 대기 중 주소에는 적용되지 않았고, 라우터 routeDeepLinkHash가 별칭 이름을 다른 라우트로 보고 질의를 비웠다.
- fix: showPage의 한 별칭 규칙이 대기 중 링크와 첫 주소 모두에 경로 인수와 질의를 그대로 옮긴다. routeDeepLinkHash는 별칭을 같은 라우트로 본다.
- violated_rule: 별칭은 라우트 이름만 바꾸고 링크가 싣는 키는 옮긴다
- prevention: y8-transitions 5절(227 목표 × 두 진입 방식)
- verification/residual: node scripts/ci-esm-core-unit-check.mjs
- files: js/aio-core.js, src/app/router.js, scripts/unit-cases/y8-transitions.mjs

## P3115 - v61.04 - 재무 공시로 가는 리서치 링크 36개의 도착 안내가 숨겨짐 (2026-12-12)

- symptom/reproduction: route-targets의 지표 값이 '매출·마진·현금흐름' 같은 설명 문구라 재무 공시의 고정 ID 목록과 하나도 맞지 않아 안내가 숨겨졌다.
- root_cause: 링크의 지표 개념 ID와 화면에 보이는 말이 분리되지 않았고, 목적지가 보여 주는 지표를 생성·검사하는 곳이 없었다.
- fix: src/domain/knowledge/route-metrics.js가 목적지별 지표 ID와 문구, 기간 문구를 한 번 정한다. 생성기가 각 목표에 metricId를 쓰고 링크는 ID를 싣는다. 지식 코퍼스 검사는 모든 목표의 ID·기간이 목적지 목록에 있는지 본다(수정 전 자료 227건 실패). 목적지에 없는 ID는 한 줄로 말한다. 기술적 분석에도 도착 안내를 붙였다.
- violated_rule: 링크가 싣는 지표는 목적지가 아는 ID이고, 모르는 지표는 숨기지 않고 없다고 말한다
- prevention: y8-transitions 4절, ci-knowledge-corpus-check route-targets 구획
- verification/residual: node scripts/ci-esm-core-unit-check.mjs
- files: src/domain/knowledge/route-metrics.js, scripts/build-knowledge-route-targets.mjs, public-data/knowledge/route-targets.json, scripts/ci-knowledge-corpus-check.mjs, src/ui/components/knowledge-arrival.js, src/ui/pages/entity.js, src/ui/pages/charts.js, src/ui/navigation/knowledge-route-state.js, scripts/unit-cases/y8-transitions.mjs

## P3114 - v61.04 - 리서치 링크 도착 안내의 '읽던 문서로 돌아가기'가 브라우저 직전 화면으로 감 (2026-12-12)

- symptom/reproduction: 홈에서 같은 매크로 주소로 들어오면 버튼이 원칙 A1이 아니라 홈을 열었다.
- root_cause: 버튼이 주소의 returnContext 대신 history.back()을 썼다.
- fix: returnToDocument가 returnContext의 route와 문서 키(lesson 등)로 그 문서 주소를 연다. 일반 도착 안내와 재무 공시 안내가 같은 함수를 쓴다. 원칙·산업 지도 도착 패널도 같은 함수를 쓰고, 산업 지도 도착 문구는 지표·기간 등록표에서 읽는다.
- violated_rule: 복귀 목적지는 링크가 이름 붙인 문서다
- prevention: y8-transitions 3절
- verification/residual: node scripts/ci-esm-core-unit-check.mjs
- files: src/ui/components/knowledge-arrival.js, src/ui/pages/entity.js, src/ui/pages/principles.js, src/ui/pages/atlas.js, scripts/unit-cases/y8-transitions.mjs

## P3113 - v61.04 - 테마에서 연 스크리너 범위가 주소에 없어 새로고침하면 사라짐 (2026-12-12)

- symptom/reproduction: 테마 탐색의 '스크리너에서 … 종목 보기'로 연 테마 칩이 #screener 주소에 없어 새로고침이나 복사한 링크에서 사라졌다.
- root_cause: 테마 범위가 일회용 전달로만 넘어오고 주소에 쓰이지 않았다.
- fix: 스크리너가 테마 범위를 #screener?theme=<id>(한국 테마는 &market=KR)로 쓰고, 마운트 때 주소에서 읽어 칩과 구성 종목을 다시 만든다. 범위를 바꾸는 모든 경로(칩 제거, 전체 초기화, 시장 전환)가 같은 속성 설정으로 주소를 고친다. 같은 스크리너 안에서 뒤로·앞으로 이동하거나 주소를 고치면 hashchange·popstate가 마운트와 같은 해석(themeAddressChange·scopeFor)으로 범위를 다시 맞춘다.
- violated_rule: 공유·새로고침할 수 있는 선택은 주소에 있다
- prevention: y8-transitions 2절
- verification/residual: node scripts/ci-esm-core-unit-check.mjs
- files: src/ui/pages/screener/page.js, scripts/unit-cases/y8-transitions.mjs

## P3112 - v61.04 - 종목 논지를 매매 기록에 적으러 가면 작성칸이 닫힌 접기 안에 있고 새로고침에 초안이 사라짐 (2026-12-12)

- symptom/reproduction: 종목 쟁점의 '이 조건을 내 매매 기록에 적어 두기'는 포트폴리오의 거래 기록 폼을 채웠지만 부모 '기록' 접기가 닫혀 있어 칸이 보이지 않았고 초점은 페이지 제목에 남았다. 고친 초안은 새로고침 뒤 사라졌다.
- root_cause: startBuyFromHandoff가 안쪽 폼만 열고 보이지 않는 수량 칸에 초점을 주었다. 초안은 화면 값뿐이었다.
- fix: 폼과 그 위의 모든 접기를 열고 수량 칸에 초점, 도착을 알린다. 초안은 매매일지와 같은 저장소(PIN 암호화 포함)의 draft로 두고, 입력마다 저장, 기록 저장이나 초안 지우기에서 지운다. 다른 일지 쓰기(원칙 저장, 삭제)는 초안을 그대로 싣는다. 주소에는 넣지 않는다.
- violated_rule: 이동 버튼은 도착한 작성칸을 보이게 하고, 개인 초안은 주소 밖 개인 저장소에서 저장하거나 지울 때까지 남는다
- prevention: y8-transitions 1절
- verification/residual: node scripts/ci-esm-core-unit-check.mjs
- files: src/ui/panels/portfolio-trade-journal.js, scripts/unit-cases/y8-transitions.mjs

## P3111 - v61.04 - 후보 기록의 비중복 표본을 미국 날짜로만 골라 한국·합산 통계에 겹친 기간이 남을 수 있음 (2026-12-12)

- symptom/reproduction: 미국 창이 맞닿은 두 기록에서 앞 기록의 한국 창이 다음 기록의 한국 시작보다 늦게 끝나도 independentEvidence가 두 기록을 모두 한국 IC와 합산 평균에 넣었다. 지금 모델 결과가 0이라 실제 왜곡은 아직 없다.
- root_cause: 결과가 미국 forwardDate만 저장했고 비중복 선택이 그 날짜 하나로 이뤄졌다.
- fix: 생산자가 outcome.windows에 시장별 첫·마지막 관측을 적는다. 미국·한국 IC는 각 시장 창으로, 합산 상위−전체 값은 두 시장 모두 겹치지 않는 기록으로 고른다. 창이 없는 이전 기록은 한국·합산에서 undated로 센다(저장 원장은 그대로 읽힘).
- violated_rule: 과거 빈도는 겹치지 않는 사례로 센다
- prevention: y7-rank-validation 3절이 한국에서만 겹치는 반례와 생산자 창 기록을 본다.
- verification/residual: node scripts/ci-candidate-archive-check.mjs
- files: scripts/lib/candidate-archive.mjs, src/domain/screener/candidate-record.js, src/ui/pages/screener/validation-tab.js

## P3110 - v61.04 - 실제 순위 기록의 빈 상태가 전체 기록 시작일·건수와 최신 모델의 결과 0을 한 문장으로 묶음 (2026-12-12)

- symptom/reproduction: '10/5부터 48일 기록 중 — 21거래일 지난 기록이 없어 결과가 없습니다'로 읽혔지만 이전 모델 결과 28건이 있고 지금 모델의 첫 기록은 11/18이다. 첫 결과 시점은 '약 한 달'로만 적었다.
- root_cause: summarizeCandidateArchive는 최신 식별자의 결과만 세는데 화면은 firstDate·recorded를 전체 원장에서 읽었다. 첫 결과 날짜를 시장 달력으로 계산하지 않았다.
- fix: 요약이 이전 모델 결과 수, 지금 모델 첫 기록일, 시장 달력의 21번째 거래일로 계산한 첫 결과일과 남은 거래일(미국·한국 중 늦은 쪽)을 낸다. 빈 상태는 '전체 N일 / 이전 모델 결과 M건 / 지금 모델 K일 중 결과 0'과 날짜를 쓴다.
- violated_rule: 범위가 다른 숫자를 한 문장에 묶지 않는다
- prevention: y7-rank-validation 2절이 고정 원장으로 세 범위와 달력 계산 날짜(자체 휴장일 순회)를 대조한다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs
- files: src/domain/screener/candidate-record.js, src/ui/pages/screener/validation-tab.js, scripts/ci-candidate-archive-check.mjs

## P3109 - v61.04 - 사후 검증이 가격 요인 4개만 다시 매긴 연구를 6요인 미국 순위와 '모델 일치'로 판정 (2026-12-12)

- symptom/reproduction: 미국 순위는 모멘텀·추세·저변동·추세 속도·밸류·퀄리티 6요인(밸류 20%·퀄리티 20%)인데, readValidationState·summarizeValidation의 modelMatch가 true였다. 화면은 지금 순위의 검증처럼 성적을 말했다.
- root_cause: liveScreenerModelFingerprint가 라이브 가중을 연구 요인 4개로 자른 뒤 재정규화해 비교했다. 가격 하위 모델의 상대 가중 일치와 전체 모델 일치가 한 불리언에 섞였다.
- fix: modelIdentityRead가 전체 모델 일치·가격 요인 상대 가중 일치·표본/거래 규약 일치를 따로 내고 검증 밖 가중 비율을 계산한다. modelMatch는 전체 일치만 뜻한다. 사후 검증 머리·표·스크리너 읽기는 '가격 요인만 다시 계산, 밸류·퀄리티(지금 가중의 40%) 빠짐'과 세 사실을 따로 쓴다.
- violated_rule: 부분 일치를 일치로 부르지 않는다
- prevention: y7-rank-validation 1절이 6요인 라이브 가중과 4요인 연구에서 modelMatch false·priceSubmodel true·미커버 비율·세 사실 문장을 본다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs
- files: src/domain/screener/model-fingerprint.js, src/domain/screener/validation-summary.js, src/domain/screener/screener-read.js, src/ui/components/screener-validation.js, src/ui/pages/screener/validation-tab.js

## P3108 - v61.04 - 가져오기 확인창이 쓰지 않을 현금 통화를 세고 관심목록·현금·일지·매매일지의 제외 행을 말하지 않았으며, 보유 0종목이면 백업 알림이 없었음 (2026-12-12)

- symptom/reproduction: v1 파일에 cash '100'과 빈 cashBalances가 함께 있으면 확인창은 '현금 1개 통화'라 했지만 복원은 현금을 비웠다. 잘못된 관심목록·현금·일지·매매일지·환율 행은 조용히 빠졌다. 보유가 0종목이면 원장·일지·관심목록이 있어도 30일 백업 알림이 나오지 않았다.
- root_cause: countBackupContents가 정규화된 잔액이 비면 옛 단일 금액으로 되돌아가 셌다. 제외 집계는 포지션과 원장에만 있었다. backupReminder는 보유 수만 받았다.
- fix: 현금 수는 복원이 쓸 정규화 잔액에서만 센다. parseBackupData가 섹션마다 제외 수를 집계하고(매매일지는 journalIntake의 dropped와 duplicateIds) 확인창이 이름을 붙여 말한다. 다듬은 뒤 겹치는 관심목록 번호는 첫 목록만 남긴다. 백업 알림은 백업 파일에 들어가는 모든 섹션의 수(countBackupContents total)를 본다.
- violated_rule: 확인창이 말하는 수는 실제로 쓸 스냅숏에서 나온다
- prevention: scripts/unit-cases/y6-restore.mjs의 confirm-and-reminder 구획과 trade-round-trip 구획
- verification/residual: node scripts/ci-esm-core-unit-check.mjs
- files: src/data/portfolio-backup.js, src/app/portfolio-screen-bridges.js, js/aio-workspace.js, scripts/unit-cases/y6-restore.mjs, scripts/ci-esm-core-unit-check.mjs

## P3107 - v61.04 - 전체 백업 가져오기가 한 항목 저장 실패 뒤 옛 기록과 새 기록을 섞어 남기고, 다른 탭이 바꾼 보유를 확인 없이 덮음 (2026-12-12)

- symptom/reproduction: 관심목록 키 하나의 쓰기가 거절되면 포지션·원장은 새 값, 관심목록은 옛 값, 활성 목록 번호는 새 값으로 남았고 새로고침 뒤에도 그대로였다. 확인창을 연 뒤 두 번째 탭이 종목을 더하면 확인창은 1종목 대체라고 말한 채 2종목을 지웠다.
- root_cause: js/aio-workspace.js의 복원이 포지션 → 가정 → 현금 → 일지 → 관심목록을 키별로 쓰고 원장·환율·매매일지를 병렬로 썼다. 브라우저 저장소에는 여러 키 트랜잭션이 없는데 쓰기 전 값을 남기지 않아 실패한 뒤 되돌릴 수 없었다. 확인창은 열 때의 보유만 설명하고 누를 때 다시 보지 않았다.
- fix: src/data/portfolio-restore.js가 복원 계획 하나(키별 쓸 값)를 갖는다. 첫 쓰기 전에 모든 키의 저장 문자열을 읽어 지문을 만들고, 그 키가 있는 저장소에 복구 기록(aio_restore_journal)을 남긴다. 금고 키는 저장된 암호문 그대로 복사하므로 복호화된 값이 평문 저장소로 가지 않는다. 키마다 소유 경로로 쓰고 다시 읽어 맞는지 보며, 거절·예외·불일치가 하나라도 있으면 모든 키를 쓰기 전 문자열로 돌리고 '아무것도 바꾸지 않았습니다'라고만 말한다. 남은 복구 기록은 다음 로드에서 무엇이 읽기 전에 되돌린다(src/data/restore-journal.js, compatibility-globals.js). 확인창은 지문에 묶여, 누를 때 다른 탭이 바꿨으면 쓰지 않고 새 범위로 다시 연다.
- violated_rule: 여러 키에 걸친 개인 기록 쓰기는 전부 바뀌거나 하나도 바뀌지 않아야 하며, 확인은 사용자가 본 상태에만 유효하다
- prevention: scripts/unit-cases/y6-restore.mjs가 15개 키 각각에 용량 거절과 예외를 주입하고(금고 같은 저장소·분리 저장소 둘 다) 저장소와 복호화 캐시가 이전 상태와 바이트까지 같은지, 성공 시 새 상태 전체와 같은지, 금고 단계마다 탭 종료를 흉내 내 다음 로드가 되돌리는지, 지문 변경·잠금·판독 불가·진행 중 복원·복구 기록 공간 부족·복원 중 다른 탭 로드를 본다. scripts/ci-portfolio-vault-e2e.mjs가 실제 Chromium에서 관심목록 용량 거절, 남은 복구 기록의 로드 시 되돌림, 두 탭의 오래된 확인을 본다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs; node scripts/ci-pipeline-semantics-check.mjs; node scripts/ci-portfolio-vault-e2e.mjs
- files: src/data/portfolio-restore.js, src/data/restore-journal.js, src/app/compatibility-globals.js, src/app/portfolio-screen-bridges.js, js/aio-workspace.js, scripts/unit-cases/y6-restore.mjs, scripts/ci-portfolio-vault-e2e.mjs, scripts/fixtures/pipeline-semantics/portfolio.mjs, scripts/ci-esm-core-unit-check.mjs

## P3106 - v61.04 - 도움말 유의사항이 손절·비중을 지시하는 문장으로 남음 (2026-12-12)

- symptom/reproduction: 유의사항에 '손절 기준과 투자 비중을 미리 적어 두세요', '시장 상태가 부담 쪽일 때는 비중 점검이 먼저입니다'가 제목으로 보였다.
- root_cause: 판단 지원 문구로 바꾼 뒤에도 index.html 도움말 유의사항의 두 제목과 본문은 행동 지시 형태로 남아 있었다.
- fix: 제목을 '기록에서 확인할 위험 요인', '시장 상태에 반영된 지표'로 바꾸고 본문은 기록과 판정에서 확인할 항목을 적는다. 원금 손실과 AI 한계 안내는 유지한다.
- violated_rule: 안내 문구는 확인할 근거를 말하고 매매 행동을 지시하지 않는다
- prevention: 단위 검사가 유의사항 구간에 두 지시 문장이 없고 새 제목과 손실·AI 한계 안내가 있는지 확인한다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs
- files: index.html, scripts/unit-cases/y4-interactions.mjs

## P3105 - v61.04 - 뉴스 전체의 검색이 이후 속보를 찾지 못해 주요에 있는 기사가 0건으로 나옴 (2026-12-12)

- symptom/reproduction: '할리아', '12월 21일'은 주요 탭에 속보 링크가 있었지만 전체 뉴스 검색은 0건이었다. 0건 안내는 확인한 시간 범위를 말하지 않았다.
- root_cause: 전체 뉴스 필터는 정규 묶음 모델에만 적용되고(news.js render), 속보(_serverNewsIntraday)는 주요의 중요 뉴스 후보에만 합쳐졌다. 검색 중에도 주요 5건은 전체 목록에서 빠졌다.
- fix: 검색어가 있으면 laterSearchHits가 이후 속보 행에도 같은 필터(한국어 제목·원제·기호)를 적용하고, 결과마다 마감 묶음·이후 속보를 표시하며 주요 기사도 제외하지 않는다. 0건은 newsSearchEmptyText가 두 시간 범위를 적는다.
- violated_rule: '전체'라는 이름의 검색은 화면이 가진 모든 묶음을 찾고, 찾은 범위를 밝힌다
- prevention: 단위 검사가 한국어 제목·원제·기호·날짜 문구로 속보를 찾고 0건 문구가 두 범위를 적는지, 아키텍처 브라우저 게이트가 속보 전용 기사와 주요 기사의 차선 표시와 0건 범위를 확인한다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs; node scripts/ci-architecture-browser-check.mjs
- files: src/ui/pages/news.js, scripts/unit-cases/y4-interactions.mjs, scripts/ci-architecture-browser-check.mjs

## P3104 - v61.04 - 용어 사전 분류 버튼에서 Enter를 누르면 초점이 BODY로 빠짐 (2026-12-12)

- symptom/reproduction: 두 번째 분류에서 Enter를 누르면 초점이 BODY로 갔고 다음 Tab은 닫기 버튼이었다. 결과 수 안내가 없었고, 검색어에 맞는 항목이 없는 분류가 전체로 돌아가도 초점은 누른 버튼에 남았다.
- root_cause: renderCats가 선택할 때마다 #glossary-cats를 innerHTML로 다시 써 누른 버튼이 문서에서 사라졌다.
- fix: 분류 버튼을 유지하고 aria-pressed와 글자만 바꾼다. 분류 집합이 바뀌어 다시 만들 때와 전체로 돌아갈 때는 최종 선택 키에 초점을 준다. 선택마다 결과 수를 한 번 알린다.
- violated_rule: 선택 상태만 바뀌는 조작은 조작한 요소를 교체하지 않는다
- prevention: 단위 검사가 같은 버튼 노드·초점·aria-pressed·안내 1회·전체 대체를, 반응형 브라우저 게이트가 Enter 뒤 초점과 다음 Tab, 검색 닫기 복귀, 빈 분류의 전체 대체를 확인한다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs; node scripts/ci-responsive-browser-check.mjs
- files: src/ui/knowledge/glossary-modal.js, scripts/unit-cases/y4-interactions.mjs, scripts/ci-responsive-browser-check.mjs

## P3103 - v61.04 - 근거 시트를 연 뒤 Esc 한 번이 배경 설명 카드만 닫거나 닫힌 뒤 설명 카드가 다시 뜸 (2026-12-12)

- symptom/reproduction: 390 폭에서 행을 포인터로 누른 뒤 첫 Esc는 배경의 기준 카드만 닫고 두 번째 Esc가 시트를 닫았다. 1440에서도 Esc로 패널을 닫으면 쉬고 있는 포인터 아래 칸의 설명 카드가 새로 열렸다.
- root_cause: 값 설명 카드는 비모달 레이어로 쌓이는데 모달 시트가 열려도 배경 카드를 정리하지 않았고, 시트가 열린 동안에도 배경 값에 카드를 열었다. 시트가 닫히며 움직인 화면은 실제 포인터 이동 없이 hover를 일으켰다.
- fix: openLayer가 모달 층을 열 때 그 층 밖을 설명하는 transient 카드(claimPopover의 anchor)를 닫고, value-basis는 behindModal인 값에는 카드를 열지 않는다. closeWhyDrawer는 awaitPointerMove로 다음 실제 이동까지 hover를 미루고 기호로 찾은 행(없으면 표 영역)에 초점을 돌려준다.
- violated_rule: Esc 한 번은 맨 위 층 하나만 닫고, 새 모달은 배경에 속한 임시 설명을 남기지 않는다
- prevention: 단위 검사가 레이어 스택에서 배경 카드 정리·내부 카드 우선 닫기·Esc당 한 층을, 브라우저 게이트가 1440·390에서 포인터 클릭 후 Esc 한 번의 행 복귀와 닫기 버튼 복귀를 확인한다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs; node scripts/ci-screener-controls-contract.mjs
- files: src/ui/behaviors/layers.js, src/ui/components/popover.js, src/ui/components/value-basis.js, src/ui/pages/screener/inspector.js, scripts/unit-cases/y4-interactions.mjs, scripts/ci-screener-controls-contract.mjs

## P3102 - v61.04 - 표 검색 0건일 때 조건 통과 수와 빈 표가 따로 보이고 가장 가까운 버튼이 조건 전체를 지움 (2026-12-12)

- symptom/reproduction: 표에서 없는 문자열을 찾으면 머리에는 332종목 통과, 표는 0행이었고 표 위 줄은 '0종목 표시'만 적었다. 빈 표 안내는 '전체에서 찾으려면 조건을 지웁니다'였고 조건 모두 지우기는 무엇이 바뀌는지 말하지 않고 바로 지웠다. 검색창의 change가 누름 도중 표를 다시 그려 버튼 누름이 사라지기도 했다.
- root_cause: renderTableStatus가 검색어를 몰라 검색 결과와 조건 통과를 같은 줄에 두지 않았고, 빈 표 행은 매 렌더마다 새로 만들어졌으며, 전체 초기화는 미리보기 없이 reset-all-filters를 실행했다.
- fix: tableStatusLead가 검색 중이면 '검색 결과 N · 조건 통과 M'을 쓰고, 빈 표의 첫 동작은 검색어만 지우기(시장·섹터·정렬 유지, 초점은 검색창), 조건 모두 지우기는 resetAllChanges로 바뀔 항목을 먼저 보여 준 뒤 확인을 받는다. 바뀌지 않은 빈 표 행은 노드를 유지한다.
- violated_rule: 같은 화면의 두 숫자가 서로 다른 범위를 셀 때는 한 줄에 함께 범위를 밝히고, 되돌리기 쉬운 동작이 가장 가깝다
- prevention: 단위 검사가 표 줄 문구와 초기화 목록을, 브라우저 게이트가 세 폭에서 줄 문구·첫 동작·미리보기·검색어만 지우기 후 범위 유지와 초점을 확인한다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs; node scripts/ci-screener-controls-contract.mjs
- files: src/ui/pages/screener/table.js, src/ui/pages/screener/filters.js, index.html, scripts/unit-cases/y4-interactions.mjs, scripts/ci-screener-controls-contract.mjs

## P3101 - v61.04 - 표에서 인용한 행이 어느 열(분기·누계)인지와 표 통화를 잃음 (2026-12-12)

- symptom/reproduction: 저장 인용은 표의 한 행('Net cash provided by operating activities 170,054 137,519 504,634 440,788')뿐이라, 값이 3개월 열인지 9개월 누계 열인지 알 수 없었다. KLIC 영업현금흐름 '$ 71,915'는 누계 열 값이었다.
- root_cause: 검증 경로(verifyQuotedItems)는 표 제목의 배율만 읽고 열 머리(Three/Nine Months Ended)와 제목의 통화를 행과 함께 저장하지 않았다.
- fix: quote-scale.js quoteTable이 행 위 가장 가까운 열 머리 묶음과 값의 열 위치로 기간(quarter·cumulative·annual)을, 표 제목으로 통화를 읽어 행의 table에 남긴다. figurePeriod는 라벨 다음으로 table.period를 읽어 누계 열을 분기 컨센서스와 비교하지 않고, 읽기는 누계 열 라벨에 '(누적)'을 붙인다.
- violated_rule: 표 값은 기간 열과 배율·통화를 함께 증명한다
- prevention: scripts/unit-cases/y3-brief-amounts.mjs 2절이 SNOW 표 모양의 원문으로 분기·누계 열과 컨센서스 비교 제외를 본다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs
- files: src/domain/briefing/quote-scale.js, src/domain/briefing/event-briefs.js, src/domain/briefing/brief-read.js, src/domain/briefing/brief-figures.js, scripts/unit-cases/y3-brief-amounts.mjs

## P3100 - v61.04 - 실패한 공시 재검증이 성공처럼 기록되어 재검증 대기열에서 빠짐 (2026-12-12)

- symptom/reproduction: 재검증 대상 브리프가 원문을 못 받거나 모델이 JSON을 돌려주지 않아도 verifier가 현재 버전으로 올라가, 옛 내용이 검증된 것처럼 남고 다시 시도되지 않았다.
- root_cause: fetch-event-briefs.mjs가 '마지막 시도'와 '마지막 성공'을 verifier 하나로 기록했다. 중복 유료 호출을 막으려고 실패 분기에서도 verifier를 올렸다.
- fix: 실패는 reverify: { version, failedAt, reason, sha256 }로 남기고 verifier는 그대로 둔다. 같은 버전·같은 원문 해시면 유료 호출 없이 저장본을 유지하고(대기열에는 남음), 버전이 오르거나 원문이 바뀌거나 원문을 못 받았던 경우는 다시 시도한다. 성공하면 verifier를 올리고 reverify를 지운다. 실패·건너뜀 뒤에도 콜 요약 단계는 계속 돈다.
- violated_rule: 시도 기록과 성공 기록을 한 필드로 합치지 않는다
- prevention: scripts/unit-cases/y3-brief-amounts.mjs 4절이 원문 실패, 모델 실패, 같은 해시 반복, 바뀐 원문, 성공을 빌드 함수로 돌린다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs
- files: scripts/fetch-event-briefs.mjs, scripts/unit-cases/y3-brief-amounts.mjs

## P3099 - v61.04 - 공시 요약의 표 금액이 표 단위 없이 달러로 표시됨(SNOW 영업현금흐름 $170,054) (2026-12-12)

- symptom/reproduction: 저장된 브리프 105건 중 30건, 89개 행(수치 70·부문 18·전망 1)이 배율 없는 표 금액이었다. SNOW 12/2 영업현금흐름 '$170,054', 설비투자 '(4,301)'은 천 달러 표의 칸인데 달러로 읽혔고, 화면·요약 표·채팅 도구가 그대로 썼다.
- root_cause: 표 제목의 배율을 값에 붙이는 규칙(captionScaledValue)은 verifier 3부터였고, 이 행들은 verifier 1·2 브리프(85·14건)에 있었다. 재검증은 조회 기간(4일) 안의 공시만 다시 보므로 옛 브리프는 그대로 남았다. 화면 쪽에는 배율이 증명되지 않은 금액을 거르는 판정이 없었다.
- fix: src/domain/briefing/brief-figures.js에 판정 하나(scaleUnproven)와 읽기 하나(readableBriefs)를 두었다. 배율 없는 금액 행은 라벨·지표만 남기고 값·설명·인용·예상치·계산 변화율을 지운다. 브라우저는 EVENT_BRIEFS 적재 때(shared-artifacts prepare, 부팅 밖 지연 import) 이 읽기를 거쳐 모든 화면과 채팅 도구가 같은 사본을 읽는다. 원장·투자 조사·시나리오·실적 맥락 생산기도 파일을 읽을 때 같은 읽기를 쓴다. 보류 행은 얼굴 요약 표와 브리프 목록에서 빠지고, 브리프 블록의 공시 링크 옆에 '일부 금액은 표 단위 확인 중'을 한 번 쓴다(얼굴에 수집 사정 표지를 두지 않는다).
- violated_rule: 원문 배율이 증명되지 않은 금액은 표시·차트·비교·채팅에 쓰지 않는다
- prevention: scripts/unit-cases/y3-brief-amounts.mjs가 공백·0·null·비율·배율 누락·괄호·주당값·구간 값과 공유 사본 적재를 본다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs
- files: src/domain/briefing/brief-figures.js, src/domain/briefing/quote-scale.js, src/domain/briefing/earnings-summary.js, src/data/artifact-registry.js, src/data/shared-artifacts.js, src/ui/components/event-briefs.js, scripts/build-market-day.mjs, scripts/build-scenario-state.mjs, scripts/producer/earnings-context.mjs, scripts/producer/market-investigation.mjs, scripts/unit-cases/y3-brief-amounts.mjs

## P3098 - v61.04 - 포트폴리오 보안 안내가 'AI 분석을 누를 때만 전송'이라고 실제와 다르게 설명함 (2026-12-12)

- symptom/reproduction: 포트폴리오 설정의 보안 문장은 AI 분석 버튼을 누를 때만 보낸다고 했지만 채팅은 다른 화면에서도 질문에 따라 보유 요약·점검 결과와 관심 종목을 썼다.
- root_cause: 채팅 경로가 생긴 뒤 정책 문장을 동작과 대조하지 않았다.
- fix: index.html 문장이 저장 위치, AI 분석 버튼과 채팅 질문이 보유·관심을 물을 때만 그 범위를 보내는 것, 보내는 항목(보유: 종목명·섹터·비중·수익률·점검 결과, 관심: 종목 기호), 첫 동의와 입력창 위 포함·제외, 개념 질문 미사용, 수량·매수가·메모 미전송을 말한다.
- violated_rule: 정책 문장은 동작이 바뀐 같은 배치에서 동작과 대조한다
- prevention: y2-chat-scope.mjs가 문장의 각 요소를 확인한다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs
- files: index.html, scripts/unit-cases/y2-chat-scope.mjs

## P3097 - v61.04 - 빈 등락률이 AI 입력에서 '가격 N/A (0.00%)'가 되고 빈 시세가 0원 근거로 쓰임 (2026-12-12)

- symptom/reproduction: price null, pct 공백인 시세가 비교 표본에 '가격 N/A (0.00%)'로 들어갔다. 채팅 시세 근거 행도 price와 envelope price가 모두 비면 Number(null)=0으로 같은 값 0이 되어 답변 숫자 검사의 근거가 될 수 있었다.
- root_cause: screener-query.js와 quote-evidence.js가 공통 결측 규칙(readNumber) 대신 Number()·isNaN으로 변환해 null·빈 문자열·공백을 0으로 만들었다.
- fix: 두 곳 모두 src/domain/shared/number.js readNumber를 쓴다. 결측 등락률은 출력하지 않고, 실제 0만 0.00%로 쓴다. 화면 값(signedText/changeText)과 같은 판정이다.
- violated_rule: 결측과 0을 구분하는 판정은 readNumber 하나다
- prevention: y2-chat-scope.mjs가 null·''·공백·NaN·Infinity·문자를 표본, 화면 값, 시세 근거 행에서 확인한다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs
- files: src/ai/context/screener-query.js, src/ai/response/quote-evidence.js, scripts/unit-cases/y2-chat-scope.mjs

## P3096 - v61.04 - 책·용어·지표 추천 질문에도 종목 비교 표본이 붙고 1종목 표본을 분산이라 부름 (2026-12-12)

- symptom/reproduction: '초보자용 책 추천', '용어를 찾아줘', '공부할 경제 지표 추천'에 565자 종목 비교 표본이 붙었고 '책을 소개해줘'에는 붙지 않았다. 한 행뿐인 표본도 '분산 비교 표본'이라 불렸고 범위·기준일·제외 사유가 없었다.
- root_cause: isBroadRecommendationQuery가 추천·찾아줘 같은 동사만 보고 목적어(종목인지 책·용어인지)를 보지 않았다. 표본 머리는 행 수와 무관하게 같은 문구였다.
- fix: recommendationIntent가 요청 동사와 동사에 가장 가까운 목적어(종목 / 학습·정보 자료)를 읽어 종목 추천에만 표본을 붙인다. 표본 머리는 범위·기준 시각·제외 수(매도 신호·ETF·지수·환율·가상자산)를 쓰고, 2행 미만이면 분산이라 하지 않는다. ○○주 명사(배당주·관련주·대장주 등)는 종목 목적어이고 주 단위·지명·주주 낱말은 아니며, 말고·대신 뒤의 목적어가 요청 대상이다.
- violated_rule: 요청하지 않은 자료를 입력에 붙이지 않는다. 표본은 범위와 한계를 먼저 밝힌다
- prevention: y2-chat-scope.mjs가 같은 의도의 다른 표현 13개와 1행 표본 머리를 확인한다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs
- files: src/ai/context/screener-query.js, src/ui/chat/panel.js, scripts/unit-cases/y2-chat-scope.mjs

## P3095 - v61.04 - 포트폴리오 이론 같은 개념 질문에도 보유·관심 종목이 AI 입력에 붙음 (2026-12-12)

- symptom/reproduction: '포트폴리오 이론이란?'이 개인 질문으로 읽혀 동의 카드가 뜨거나 동의 뒤 보유와 관심 목록이 함께 붙었다. 포트폴리오 화면에서는 모든 질문이 개인 질문이었고, 보유 질문에도 관심 목록이 따라갔다. 동의한 사용자는 이번 답변에 무엇이 들어가는지 볼 수도 뺄 수도 없었다.
- root_cause: personal-turn.js가 낱말 하나(포트폴리오·리밸런싱 등)나 포트폴리오 라우트만으로 개인 질문을 정했고, 개인이면 보유와 관심을 언제나 함께 넣었다. 제외 선택은 다음 전송에서 지워져 재시도에 남지 않았다.
- fix: questionScope가 질문을 의도(개념) × 대상(소유격·보유·관심·포트폴리오) × 시간으로 읽어 general/holdings/watchlist/both를 정하고, 라우트는 대상 없는 질문에만 단서로 쓴다. personalTurn은 범위의 자료만 넣고, 입력창 위 안내(includeNote/paintIncludeNote)에 포함 여부와 제외 버튼을 둔다. 제외는 기존 withoutHoldings 경로를 쓰고 같은 질문의 재시도까지 유지된다(keptExclusion). 동의 카드는 범위별 문구. 소유격 없는 보유·관심 낱말은 같은 절 앞에 다른 보유 주체(회사·인물·기관·외국인·연기금·티커 등)가 없을 때만 사용자의 것으로 보고, 말고·빼고·제외하고로 비켜 둔 언급은 빼며, 찜은 단독 낱말이나 찜한 종목일 때만 관심 목록이다.
- violated_rule: 질문의 의도와 대상이 보낼 사용자 자료의 범위를 정한다. 화면 위치는 단서일 뿐이다
- prevention: scripts/unit-cases/y2-chat-scope.mjs의 질문 모양 행렬(81문항 × 홈·포트폴리오)이 합성 표식으로 입력 문자열의 포함 여부를 확인한다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs
- files: src/ai/context/personal-turn.js, src/app/chat-globals.js, src/ui/chat/panel.js, src/ui/components/chat-consent-choices.js, scripts/unit-cases/y2-chat-scope.mjs

## P3094 - v61.04 - 검색을 쓰는 공시 요약 AI 요청이 12/11 10시(UTC)부터 매시간 400으로 거절됨 (2026-12-12)

- symptom/reproduction: event-briefs.json status.ai가 매시간 provider-http-400-invalid-request였고 월간 요청 수가 44에서 멈췄다. 실적 뒤 주가 반응 이유와 콘퍼런스콜 요점이 만들어지지 않았다.
- root_cause: 거절 사유에 부분 이름이 붙지 않았다: 메시지가 인용·검색·스키마·사고·도구·메시지·모델 어느 낱말도 담지 않았다. 검색 도구의 allowed_domains에 제공자 크롤러가 읽지 못하는 사이트가 있으면 요청 전체가 거절되는 경우로 추정한다(로컬에 자격증명이 없어 본문은 확인하지 못함).
- fix: 공용 전송(postSharedAi)이 "읽을 수 없는 사이트" 거절에서 지목된 사이트를 allowed_domains에서 빼고 한 번 다시 묻는다. 남는 사이트가 없으면 사유에 -domains를 붙인다. 다시 물을 때 실행 기록에 뺀 사이트를 남긴다.
- violated_rule: 거절된 요청의 사유는 고칠 자리를 가리킨다
- prevention: shared-ai-retry 단위 사례가 거절된 사이트를 빼고 한 번만 다시 묻는지, 전부 거절되면 사유가 부분을 이름 붙이는지 확인한다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs
- files: scripts/lib/ai-shared-analysis.mjs, scripts/unit-cases/shared-ai-retry.mjs

## P3093 - v61.04 - 시간별 Pages 배포가 4회 연속 건너뛰어져 실제 사이트가 4시간 묵음 (2026-12-12)

- symptom/reproduction: 2026-12-12 03:26~06:26Z의 시장 자료 배포 4회가 모두 "main이 이미 움직였다"로 끝났고 실제 사이트는 v61.01과 02:50Z 자료에 머물렀다. 신선도 감시는 pages-data-freshness age=225m로 실패했다.
- root_cause: 수렴 드라이버(ensure-live-convergence.mjs)가 자기 커밋의 CI만 기다려 그 커밋을 Pages에 넘겼다. 그 3분 사이 공시 요약 수집기의 커밋이 들어오면 넘긴 커밋은 낡은 것이 되고, 공시 요약 커밋은 스스로 배포를 요청하지 않아 뒤따르는 배포가 없었다. 공시 요약 파일은 실행 상태(ai 400 ↔ idle)만 바뀌어도 커밋이 되어 매시간 그 자리에 커밋이 생겼다.
- fix: 드라이버가 기다린 뒤 main을 따라간다: head가 움직였으면 새 head의 증명된 CI를 기다려(최대 3번, 각 10분) 그 커밋을 넘긴다. 공시 요약 수집기는 AI를 부르지 않은 실행에서 직전의 요청 거절 사유를 유지해 상태만 뒤집히는 커밋을 만들지 않는다.
- violated_rule: 배포를 넘기는 쪽은 넘기는 순간의 main을 본다. 발행 파일의 실행 상태는 실행마다 뒤집히지 않는다
- prevention: ci-codex-structure-regression-fixture가 실제 드라이버를 가짜 API로 돌려 움직인 head를 넘기는지, 움직이지 않은 head와 증명 없는 head에서 기다린 커밋을 넘기는지 확인한다(이전 코드에서 첫 경우 실패).
- verification/residual: node scripts/ci-codex-structure-regression-fixture.mjs
- files: scripts/ensure-live-convergence.mjs, scripts/fetch-event-briefs.mjs, scripts/ci-codex-structure-regression-fixture.mjs

## P3092 - v61.04 - 61번째 기록에 닿을 수 없고, 같은 식별자 두 기록이 함께 삭제됨 (2026-12-12)

- symptom/reproduction: "전체 기록 61건"이 최신 60건만 보였고, 가져온 기록에 같은 id가 둘이면 삭제 한 번에 둘 다 지워졌다. id 없는 기록은 읽을 때마다 새 id를 받았다.
- root_cause: 목록이 slice(0, 60)으로 끝났고, 삭제가 id로만 걸렀으며, 정규화가 id 충돌과 누락을 그대로 두거나 난수로 채웠다.
- fix: "더 보기"로 60건씩 더 보인다. 정규화(journalIntake)가 겹친 id에 -2 접미사를 붙이고 수를 알리며, 없는 id는 위치·날짜로 정한다. 삭제는 위치와 id가 모두 맞을 때 한 건만 지운다.
- violated_rule: 목록의 건수는 사용자가 닿을 수 있는 건수이고, 삭제 확인은 한 기록만 가리킨다
- prevention: 가짜 DOM에서 61건 더 보기와 같은 id 두 건 중 한 건 삭제를 실행한다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs
- files: src/domain/portfolio/trade-journal.js, src/ui/panels/portfolio-trade-journal.js, scripts/unit-cases/y10-trade-journal.mjs

## P3091 - v61.04 - "0일의 5.0배" 비율과 아주 작은 수량의 소실 (2026-12-12)

- symptom/reproduction: 이익 거래 보유 중앙값이 0일일 때 "0일의 5.0배"라고 적었고, 1e-13 수량은 받은 뒤 대응과 열린 보유에서 조용히 사라졌다.
- root_cause: 비율 분모를 max(1, 0)으로 바꿨고, 대응 잔여 판정이 절대값 1e-12였다.
- fix: 분모가 0이면 비율 없이 일수만 적는다. 잔여 판정을 거래 자기 수량의 비율로 바꿔 작은 수량을 보존하고, 입력 폼은 1e-8 미만을 이유와 함께 거절한다. 수량 표시는 0으로 반올림하지 않는다.
- violated_rule: 분모가 0인 비율은 표시하지 않고, 입력된 값은 조용히 버리지 않는다
- prevention: 보유일 80쌍 전수와 작은 수량의 대응·열린 보유·표시를 검사한다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs
- files: src/domain/portfolio/trade-journal.js, src/ui/panels/portfolio-trade-journal.js, scripts/unit-cases/y10-trade-journal.mjs

## P3090 - v61.04 - 한 번의 매도를 매수 조각 수만큼 표본으로 셈 (2026-12-12)

- symptom/reproduction: 10주를 1주씩 10번 산 뒤 한 번에 팔면 "끝난 거래 10건, 승률 100%"가 되어 표본 부족 표지가 사라졌다.
- root_cause: journalStats가 FIFO 대응 조각 하나를 표본 하나로 셌다.
- fix: 표본은 매도 결정 하나다. 결정의 수익률은 대응 원가 대비 손익(대응 수량 가중)이고, 이유·마음별 묶음도 매도×이유 단위로 센다.
- violated_rule: 기술적 분할이 판단 문장을 바꾸지 않는다
- prevention: 120개 무작위 일지의 매수를 1~10조각으로 나눈 1,200개 비교에서 통계와 모든 문장이 같아야 한다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs
- files: src/domain/portfolio/trade-journal.js, src/ui/panels/portfolio-trade-journal.js, scripts/unit-cases/y10-trade-journal.mjs

## P3089 - v61.04 - 관측 승률과 본전 승률의 분모가 달랐음 (2026-12-12)

- symptom/reproduction: +10%, +10%, -20%, 0%에서 승률 50%(보합 포함)와 본전 승률 67%(보합 제외)를 한 문장에서 비교했다.
- root_cause: winRate는 전체 건수, 본전 승률은 이익·손실만의 비율로 계산했다.
- fix: 승률과 본전 승률 모두 보합을 뺀 이익·손실 건수를 분모로 쓰고, 카드와 문장이 그 기준(보합 N건 제외 M건)을 적는다.
- violated_rule: 비교하는 두 수치는 같은 표본 정의를 쓴다
- prevention: 무작위 표본 200개에서 승률이 본전 승률 이상인지가 보합 제외 평균의 부호와 일치하는지 검사한다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs
- files: src/domain/portfolio/trade-journal.js, src/ui/panels/portfolio-trade-journal.js, scripts/unit-cases/y10-trade-journal.mjs

## P3088 - v61.04 - 거래 기록 폼에 통화 입력이 없음 (2026-12-12)

- symptom/reproduction: 모델은 JPY 등 8개 통화를 지원하지만 폼은 한국 종목이면 KRW, 나머지는 USD로만 저장했다.
- root_cause: readForm이 currency를 넘기지 않았다.
- fix: 통화 선택(기본: 종목으로 정함)을 폼에 더하고, 매도별 대응·결정 단위·통화별 손익이 모두 매도 자신의 통화에 머무는지 검사한다.
- violated_rule: 다른 통화의 금액은 환율 근거 없이 합치지 않는다
- prevention: 통화 세 개가 섞인 60개 일지에서 통화별 합계를 독립 계산과 비교한다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs
- files: src/domain/portfolio/trade-journal.js, src/ui/panels/portfolio-trade-journal.js, scripts/unit-cases/y10-trade-journal.mjs

## P3087 - v61.04 - 같은 날 매도 뒤 매수가 이익으로 끝난 거래가 됨 (2026-12-12)

- symptom/reproduction: 날짜만 저장하고 같은 날 매수를 매도보다 앞에 정렬해, 매도를 먼저 기록하고 같은 날 매수를 더하면 +$10 종결 거래가 생겼다. 가져온 executedAt도 버렸다.
- root_cause: 하루 안의 순서를 정할 정보(체결 시각, 입력 순서)가 기록에 없어 정렬 규칙이 순서를 지어냈다.
- fix: 선택 체결 시각(time, 가져온 executedAt의 시각)과 입력 순서(seq)를 저장한다. 둘 다 없으면 같은 날 매수로만 덮이는 매도 수량은 순서 불명으로 두고 종결로 세지 않는다. 예전 기록은 그대로 읽는다.
- violated_rule: 원본에 없는 순서를 정렬 규칙으로 만들지 않는다
- prevention: 시각·입력 순서·둘 다 없음·이전 날 대응의 네 경우와 화면 입력 흐름을 단위 사례로 고정했다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs
- files: src/domain/portfolio/trade-journal.js, src/ui/panels/portfolio-trade-journal.js, scripts/unit-cases/y10-trade-journal.mjs

## P3086 - v61.04 - 일부만 대응된 매도가 손익에서 통째로 빠진 것처럼 안내됨 (2026-12-12)

- symptom/reproduction: 5주 매도 중 3주가 실현 손익 합계에 들어갔는데 전체 기록 안내는 "매도 1건은 손익 계산에서 뺐습니다"라고 적었다.
- root_cause: realizeTrades가 매도별 대응 상태 없이 남은 수량만 unmatched로 돌려주었고, 화면은 그 행 수를 매도 전체가 빠진 것으로 읽었다.
- fix: 매도마다 full/partial/none과 matchedQty·noBuyQty·ambiguousQty를 돌려주고, 안내 문장을 sellCoverageLines가 그 수량으로 만든다.
- violated_rule: 한 문장의 수량은 그 문장이 가리키는 계산과 같은 단위·범위다
- prevention: 90조합 FIFO 기준값이 매도 상태·수량·안내 문장을 독립 계산과 비교한다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs
- files: src/domain/portfolio/trade-journal.js, src/ui/panels/portfolio-trade-journal.js, scripts/unit-cases/y10-trade-journal.mjs

## P3085 - v61.04 - 이유 문장이 작은 움직임의 소식을 그날의 이유로 꼽음 (2026-12-12)

- symptom/reproduction: 12/11 '큰 움직임 뒤에는 마이크로소프트 입장 발표가 있었습니다.'(-0.4%)가 브로드컴 +8.7% 위에 나왔고, 아래 행들이 이유를 갖고 있는데도 '입장 발표는 일부 움직임의 이유였고, 나머지는 뚜렷한 개별 소식이 없었습니다.'라고 했다. kinds가 '계약·제휴'를 '계약'으로 잘랐다.
- root_cause: reasonOf가 묶음 동반 등락 행의 이유(실적 발표 소식·계약·제휴 소식)와 회사 자체 보도를 세지 않았고, 묶음 순서가 행 크기와 무관한 materiality 합이었다.
- fix: reasonOf가 행이 실제로 쓰는 이유를 읽는다(묶음 원인, 없으면 그 종목의 맞는 사건, 회사 보도). 큰 움직임(RULES.largeMove.attributionUsPct 이상) 행이 없는 이유는 이름을 부르지 않고 무게에도 더하지 않는다. kinds의 '일부'는 이유가 있는 행 수로 센다. kinds는 이유 이름을 통째로 쓰고('계약·제휴') 같은 이름으로만 중복을 지운다.
- violated_rule: 이유로 부르는 소식은 큰 움직임의 이유다
- prevention: y1-meaning C절, day-cause 사례의 행에 움직임 값을 넣음. 저장된 세션 재생: why·kinds 각 6개 변경.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs
- files: src/domain/market/story/day-narrative.js, scripts/ci-day-cause-check.mjs, scripts/unit-cases/y1-meaning.mjs

## P3084 - v61.04 - 전날 발표 해석이 오늘 머리 아래에서 '이날'·현재형으로 읽힘 (2026-12-12)

- symptom/reproduction: 12/11 오늘 화면(S&P 500 +0.3%)에 '12/10 CPI: …S&P 500은 -2.9%여서, 이날 하락은 물가 수치 영향만으로 보기 어렵습니다.'가 머리 바로 아래 나왔다.
- root_cause: releaseEventReading·fomcReading이 화면 세션을 몰라 '이날'·'당일'로 썼고, topEvent가 무게만으로 골라 전날 발표가 오늘 사건보다 앞섰다.
- fix: eventsBetween이 화면 세션(asOf)을 넘긴다. 앞선 날 발표는 '12/10 CPI 발표일에 …였고 …였습니다. 그날 하락을 물가 수치만으로 설명하기는 어렵습니다.', FOMC는 '12/9 결정일'로 쓴다. 사건에 earlier를 싣고 topEvent는 그 세션 사건을 먼저 고른다. 오늘 화면은 앞선 날 사건을 다음 확인 아래 보조 줄로 둔다.
- violated_rule: 다른 날의 수치는 그 날짜와 과거형으로 말한다
- prevention: y1-meaning B절, session-events 사례 고정값 갱신.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs
- files: src/domain/briefing/session-events.js, src/ui/components/home-face.js, scripts/unit-cases/session-events.mjs, scripts/unit-cases/y1-meaning.mjs

## P3083 - v61.04 - 9종목 테마가 지수를 움직인 반도체 대신 그날 머리 문장의 주어가 됨 (2026-12-12)

- symptom/reproduction: 12/11 S&P 500 +0.3%, 나스닥 100 +1.3%, SOX +4.2%인 날 머리 문장이 '크립토가 급락했지만…'이었다. 반도체 50종목(+2.58%, S&P 500 비중 약 13.5%)은 빠졌다.
- root_cause: headOf가 lead 등급 테마만 후보로 삼고 materiality(제 변동성 대비 크기) 순으로 골랐다. 지수 안 비중을 보지 않았다.
- fix: group-share.js groupIndexShare 하나가 묶음의 S&P 500 비중을 정한다: 생산자 indexWeight, 없으면 화면이 가진 스크리너 metadata.indexWeights(또는 sp500-weights.json) 합, 없으면 시가총액 비중. 생산자(facts.js)와 화면(headGroups)이 같은 함수를 쓴다. 비중이 전혀 없을 때만 종목 수를 쓰고, 그때 지수와 반대로 간 묶음은 주어가 되지 못한다. 넓은 시장 문구는 계산값으로: 상승 종목 비율이 반대면 '내린 종목이 더 많았던 날', 아니고 동일가중이 반대면 '같은 비중으로 보면 내린 날', 러셀 2000은 '소형주(러셀 2000)'. 급등·급락은 lead 등급이면서 큰 움직임 규칙(묶음 3%, 지수 1%)을 넘을 때만.
- violated_rule: 머리 문장은 시장을 움직인 것을 말한다. 가장 큰 변동률이 아니다
- prevention: y1-meaning A절. 저장된 10개 세션 재생: 머리 4~5개 변경.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs
- files: src/domain/market/story/day-narrative.js, src/domain/market/day/facts.js, scripts/ci-day-cause-check.mjs, scripts/unit-cases/y1-meaning.mjs, src/domain/market/day/group-share.js, src/data/selectors/interpretation.js, src/ui/components/home-face.js, src/ui/components/briefing-report.js, src/ui/components/market-story.js, src/ui/components/story-tie.js

## P3082 - v61.04 - 표시값이 같은 두 묶음 중 하나만 최약·가장 크게 내림으로 표시됨 (2026-12-12)

- symptom/reproduction: 테마 화면에서 AI 인프라와 반도체가 모두 -5.5%인데 한쪽만 최약으로 보였다.
- root_cause: group-strength.js rankBy가 원값 순서로 순위를 1씩 매기고, theme-read.js 흐름 문장이 맨 끝 한 묶음만 '가장 크게 내렸습니다'의 주어로 썼다.
- fix: shared/number.js displayedPct(소수 첫째 자리)로 같은 값은 같은 순위다. 흐름 문장의 최상·최하 주어는 표시값이 같은 묶음을 함께 부른다. 테마 순위 머리(theme-strength.js rankHead)도 같은 순위를 모두 부른다.
- violated_rule: 화면에 같은 숫자로 보이는 둘은 같은 구간이다
- prevention: y1-meaning 5절.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs
- files: src/domain/shared/number.js, src/domain/themes/group-strength.js, src/domain/themes/theme-read.js, src/ui/components/theme-strength.js, scripts/unit-cases/y1-meaning.mjs

## P3081 - v61.04 - 순위 근거의 비교 기준이 이름 없이 반올림 뒤 차이로 표시됨 (2026-12-12)

- symptom/reproduction: AAPL 근거 패널이 3개월 'S&P 500보다 +8.8%p'를 보였다. 실제 기준은 SPY(S&P 500 추종 ETF)였다.
- root_cause: src/ui/pages/screener/inspector.js가 표시용 값으로 차이를 구하고 기준을 지수 이름으로 적었다. 도메인 쪽에 차이와 기준 이름을 정하는 주인이 없었다.
- fix: src/domain/screener/benchmark-gap.js benchmarkGap이 계산용 수익률의 차이를 한 번만 반올림하고 'S&P 500 추종 ETF(SPY) 대비 +8.8%p'로 말한다. inspector.js 연결은 스크리너 담당 스레드가 한다.
- violated_rule: 비교 기준은 실제로 비교한 상품의 이름으로 쓰고, 차이는 반올림 전에 계산한다
- prevention: y1-meaning 4절.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs
- files: src/domain/screener/benchmark-gap.js, scripts/unit-cases/y1-meaning.mjs

## P3080 - v61.04 - 한 채널의 여러 글과 같은 기사의 재전재가 독립 확인 여러 건으로 셈해짐 (2026-12-12)

- symptom/reproduction: NVDA·미 의회 사건이 같은 채널 글 3개와 기사 1건으로 corroboration 4(뉴스 1, 전언 3)로 저장됐고, 수출 통제와 청문회 두 세부 주제가 한 항목에 묶였다. 화면은 '보도 4건'처럼 읽혔다.
- root_cause: company-events.js가 글·기사마다 한 건으로 세고, 상대방이 같으면 세부 주제가 달라도 한 기록으로 합쳤다.
- fix: 기록마다 계통(sources: 기사와 그 재전재 1, 채널 1곳 1, 공시 1)을 저장하고 corroboration은 계통 수다. 세부 주제가 다르면 두 기록이고 id에 주제가 붙는다. eventSourcesSaid가 '기사 n건 · 한 채널 전언'/'채널 n곳 전언'/'공시 n건'으로 말하고, 계통이 없는 이전 기록은 '채널 글 n건'으로 쓴다. eventGrade·eventShown도 계통으로 센다(한 채널 글 여러 개는 단일). 12/12 입력 재계산 56건 중 5건이 화면에서 빠진다(예: NVDA 의회 12/10, 한 채널 6개 글).
- violated_rule: 확인 건수는 독립된 출처 계통 수다. 복사본은 확인이 아니다
- prevention: y1-meaning 3절, 기존 회사 사건 사례의 표기 고정값 갱신.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs
- files: src/domain/market/day/company-events.js, scripts/unit-cases/y1-meaning.mjs, scripts/unit-cases/ai-leader-events.mjs, scripts/unit-cases/earnings-summary-company-events.mjs, src/domain/market/day/company-event-words.js, src/domain/market/day/move-reason.js, src/ai/context/market-flow.js

## P3079 - v61.04 - 지수 등락 기사가 같은 이름의 거래소 운영사 기사로 연결됨 (2026-12-12)

- symptom/reproduction: 'US Stock Market Today: Nasdaq Jumps 1% as Nvidia and Broadcom Rally, Dow Falls'의 subjects에 NVDA·AVGO와 함께 NDAQ가 들어갔다. 'MSCI World falls'도 MSCI Inc로 읽혔다.
- root_cause: companyMatcher가 등록명 Nasdaq Inc를 'Nasdaq' 한 낱말로 줄이고 같은 제목의 'Stock' 낱말을 회사 단서로 읽었다. 지수·상장시장 이름 구간을 따로 다루지 않았다.
- fix: news-picks.js maskIndexWords가 지수 이름(Nasdaq Composite·100, Dow Jones, S&P 500, Russell 2000, MSCI World 등), 지수 등락 문맥('Nasdaq jumps', 'S&P 500, Nasdaq and Dow'), 상장시장 표기('NASDAQ:NVDA')를 지운 뒤 이름과 맨 티커를 읽는다. $NDAQ·(NDAQ)·NASDAQ:NDAQ 같은 명시 표기는 그대로 회사다. 모호하면 연결하지 않고 기사는 시장 뉴스로 남는다. 마스크는 news/index-words.js 하나이고 기사 묶음의 issuerNameMentioned도 같은 마스크를 쓴다.
- violated_rule: 이름만 같은 지수·거래소·회사는 서로 다른 대상이다
- prevention: y1-meaning 2절이 지수·회사·상장시장 문장을 나눠 확인한다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs
- files: src/domain/briefing/news-picks.js, scripts/unit-cases/y1-meaning.mjs, src/domain/news/index-words.js, src/domain/news/stories.js

## P3078 - v61.04 - 자산 이름과 같은 테마가 자산처럼 문장의 주어가 됨 (2026-12-12)

- symptom/reproduction: 12/11 오늘·브리핑 첫 문장이 '크립토가 급락했지만 S&P 500은 오른 날입니다.'였다. 크립토·블록체인 테마 9종목은 모두 내렸지만(중앙값 -6.48%) 비트코인은 +0.12%였다.
- root_cause: day-narrative.js groupName, move-reason.js shortName, session-top-story.js가 테마 이름의 슬래시 앞만 잘라 주어로 썼다. 잘린 이름이 자산 이름(크립토·금·원자재·에너지)과 같아도 종목 묶음이라는 말이 없었다.
- fix: themes/group-name.js 하나가 묶음 이름을 정한다. 시장 상품 표(market-instruments.js)의 금리·환율·원자재·코인 이름과 종류 이름, 자산군 낱말에 걸리는 짧은 이름은 '<이름> 관련주'로 쓴다. 머리 문장, 종목 행의 동반 등락, 브리핑 보도된 이유가 모두 이 함수를 쓴다.
- violated_rule: 문장의 주어는 측정한 대상이다. 종목 묶음은 자산 가격이 아니다
- prevention: y1-meaning 1절이 테마 머리·종목 행·문장 끝을 확인한다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs
- files: src/domain/themes/group-name.js, src/domain/market/story/day-narrative.js, src/domain/market/day/move-reason.js, src/domain/briefing/session-top-story.js, scripts/unit-cases/y1-meaning.mjs

## P3077 - v61.03 - 테마와 섹터 › 요약과 테마 상세 첫 화면이 섞인 날·함께 오른 날에 이유를 말하지 않음 (2026-12-12)

- symptom/reproduction: 고정 데이터 12/11에서 테마와 섹터 › 요약(데스크톱·휴대폰)과 테마 상세 하드웨어·기기(휴대폰)가 browser-face-words [c5-head-four] missing why로 실패했다.
- root_cause: 요약 머리(theme-read.js themeFlowSaid)는 가장 약한 묶음의 원인만 물어, 앞선 묶음이 오른 날(반도체 +2.6%, 브로드컴 실적)에는 이유가 없었고, 모든 묶음이 같은 방향이거나 차이가 작은 날도 이유 없이 끝났다. 묶음 움직임 아래 종목 자신의 사건(move-reason.js의 '실적 발표 소식에 반도체 동반 상승')은 eventName이 버렸다. 테마 상세의 왜 줄은 시장 전체가 움직인 날과 원인이 연결된 날에만 있었고, 한 달 머리는 '이익 전망으로는 설명되지 않는 하락'으로 이유를 비워 두었다.
- fix: themeFlowSaid가 아래쪽 원인이 없으면 앞선 묶음의 원인(원장·종목 자신의 사건, 회사 것으로)을, 없으면 그 묶음이 하루를 이끌었다는 사실을 말한다. 모두 같은 방향인 날은 가장 멀리 간 묶음, 차이가 작은 날은 한쪽으로 끈 묶음이 없음을 말한다. eventName이 묶음 움직임 아래 종목 자신의 사건을 그 회사의 이유로 남긴다. 테마 상세는 테마 공통 움직임 안의 날(withThemesDayLine)과 원인 없는 자기 움직임을 그대로 말하고, 한 달 머리는 '이익 전망 탓은 아닌 하락'으로 이유를 배제해 말한다.
- violated_rule: DESIGN §6.2 C5: 시장 보기의 첫 화면은 무엇·왜·그래서·다음을 담는다(원인을 지어내지 않는다)
- prevention: scripts/unit-cases/x8-day-shapes.mjs가 요약 머리의 섞인·함께 오른·함께 내린·좁게 오른·잔잔 모양에서 원장 원인 없이도 이유와 머리 한도를, 종목 사건 경로, 테마 상세 왜 줄과 한 달 머리를 본다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs; node scripts/ci-screen-structure-check.mjs --face-words; node scripts/ci-theme-screener-review-check.mjs
- files: src/domain/themes/theme-read.js, src/ui/pages/themes/detail.js, scripts/unit-cases/theme-read.mjs, scripts/unit-cases/x8-day-shapes.mjs

## P3076 - v61.03 - 투자 심리·기술적 분석 › 지수·시장 상태 › 시나리오 첫 화면이 하락일 모양 밖에서 이유를 말하지 않음 (2026-12-12)

- symptom/reproduction: 고정 데이터 12/11에서 투자 심리(데스크톱·휴대폰), 기술적 분석 › 시장 지수(데스크톱·휴대폰), 시장 상태 › 시나리오(데스크톱·휴대폰, 그래서도 없음)가 browser-face-words [c5-head-four] missing why로 실패했다.
- root_cause: 세 화면의 이유 문장이 하락 모양 하나에만 있었다. 투자 심리 표(screen-tie-words.js sentiment)는 상태만 말하고 그 근거(공포·과열 쪽 지표 수)를 이유로 잇지 않았다. 지수 머리(market-charts.js laggardSaid)는 한 지수가 두 배 넘게 밀린 날에만 이유를 냈다. 5거래일 머리(market-story.js weekCause)는 대형주 쏠림 주만 이유를 냈고 넓은 주·잔잔한 주에는 없었다.
- fix: 투자 심리 열두 칸이 모두 지표 수를 상태의 이유로 말한다(끝말은 칸마다 두 번 이하). 지수 머리는 두드러진 지수가 없으면 50일선 위·아래 지수 수로(모두 아래·모두 위·갈림) 이유를 낸다. 5거래일 머리는 넓은 주(동일가중이 같은 방향)와 잔잔한 주에도 이끈 쪽과 그 뜻을 말한다. 모두 화면 자신의 수치에서 나온 사실이고 원인을 지어내지 않는다.
- violated_rule: DESIGN §6.2 C5: 시장 보기의 첫 화면은 무엇·왜·그래서·다음을 담는다
- prevention: scripts/unit-cases/x8-day-shapes.mjs가 투자 심리 표의 모든 칸, 지수 머리의 넓은 하락·넓은 상승·갈림·잔잔 모양, 5거래일 머리의 넓은 하락·넓은 상승·잔잔·좁은 상승·좁은 하락 모양에서 이유(와 5거래일은 그래서)를 본다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs; node scripts/ci-screen-structure-check.mjs --face-words
- files: src/domain/content/screen-tie-words.js, src/domain/technical/market-charts.js, src/ui/components/market-story.js, scripts/unit-cases/x8-day-shapes.mjs

## P3075 - v61.03 - 상승일·자산 급변일에 뉴스 › 주요와 금리와 환율 › 자산군 첫 화면에 이유가 없음 (2026-12-12)

- symptom/reproduction: 고정 데이터 12/11(S&P 500 +0.3%, 나스닥 100 +1.3%, WTI -6.1%)에서 뉴스 › 주요(데스크톱·휴대폰)와 금리와 환율 › 자산군(휴대폰)이 browser-face-words [c5-head-four] missing why로 실패했다.
- root_cause: 원장 지수 원인(sessionIndexCause)이 없을 때 뉴스는 지수 기사 제목의 원인 구절을 읽었지만, 그 패턴이 '(으)로 하락/상승'만 받아 '미국 증시, 유가 급락에 반등'('에', '반등')을 놓쳤다. 자산군 머리는 원장 원인(factReasonSaid)만 읽어, 원장이 연결하지 못한 유가 하락에는 이유 문장이 없었다.
- fix: news-head.js reportedCause가 주제별(지수·유가·금·비트코인·장기채·코스피) 기사 제목에서 '(으)로·에 + 하락·상승·반등·랠리…' 원인 구절을 읽고, 방향이 움직임과 맞을 때만 쓴다. 뉴스 이유 줄과 자산군 머리(macro-board.js assetsDayLine)가 원장 원인이 없을 때 이를 '기사 제목은 … 이유로 …을 꼽았습니다'로, 기사의 말로 밝혀 쓴다.
- violated_rule: DESIGN §6.2 C5: 시장 보기의 첫 화면은 무엇·왜·그래서·다음을 담는다(원인은 원장 또는 출처를 밝힌 보도에서만)
- prevention: scripts/unit-cases/x8-day-shapes.mjs가 상승(넓게·좁게)·하락 지수 제목, 주제 없는 제목, 다른 방향 제목, '금리'를 금으로 읽지 않음, 원장 원인 없는 유가 급변일의 자산군 머리를 본다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs; node scripts/ci-screen-structure-check.mjs --face-words
- files: src/domain/news/news-head.js, src/ui/components/macro-board.js, scripts/unit-cases/x8-day-shapes.mjs

## P3074 - v61.03 - 시장 폭 휴대폰 화면의 윗블록이 8개로 한도 7을 넘음(이야기 줄과 연결 줄이 따로 셈) (2026-12-12)

- symptom/reproduction: 고정 데이터 12/11 시장 폭 휴대폰에서 p.opening-line과 p.opening-line.story-tie__bridge가 #breadth-hero 위에 각자 윗블록으로 세어져 8개가 되었고, rebuilt 상태 하드 한도(blocks <= 7)로 실패했다.
- root_cause: story-tie.js가 머리 줄과 연결 줄을 정적 호스트(section.story-tie)의 형제로 바로 넣어, 호스트가 순수 래퍼로 열리며 줄마다 블록이 되었다. 연결 줄이 붙는 날에만 드러났다.
- fix: story-tie.js가 머리 줄과 연결 줄을 호스트 안 div.story-tie__body 하나에 담는다. 호스트는 그대로 정적·높이 유지 요소(.page > .story-tie:empty)로 남고, v2-market.css .story-tie__body가 줄 간격을 잇는다.
- violated_rule: DESIGN §1: 윗블록 7개 이하, 한 읽기와 그 연결 줄은 한 블록
- prevention: scripts/unit-cases/x8-day-shapes.mjs가 이야기 줄과 연결 줄이 한 body에 담기는지, 빈 호스트 높이 유지 규칙이 남았는지 본다. browser-screen-structure의 rebuilt 하드 한도가 실측한다.
- verification/residual: node scripts/ci-screen-structure-check.mjs; node scripts/ci-boot-interaction-check.mjs
- files: src/ui/components/story-tie.js, src/ui/styles/v2-market.css, scripts/unit-cases/x8-day-shapes.mjs

## P3073 - v61.03 - 뉴스 › 발표가 실적 시즌 표본이 적은 날 주요의 하루 문장을 머리로 빌려 씀 (2026-12-12)

- symptom/reproduction: 고정 데이터 12/11에서 '큰 움직임은 오른 쪽과 내린 쪽이 섞여, 한쪽으로 부담이 쏠리지 않았습니다.'가 뉴스 › 주요와 › 발표 두 보기의 머리로 떠 보기 중복으로 실패했다.
- root_cause: 발표 보기의 머리는 beatButFell(예상 상회 8건 이상)이 있을 때만 그려졌다. 없으면 data-releases-head가 빠져 주요의 #news-story(하루 문장)가 발표 보기에도 보였다.
- fix: event-aftermath.js releasesHeadSaid가 상회 기록이 있으면 그 문장을, 없으면 반응이 나온 발표들이 첫 거래일에 어느 쪽으로 마감했는지(많이 오름·많이 내림·갈림), 반응 전이면 그 사실을 머리로 낸다. event-briefs.js가 이 머리를 그린다.
- violated_rule: DESIGN §6.1-1/§6.1-2: 보기마다 자기 머리 문장을 갖고, 다른 보기의 문장을 머리로 빌리지 않는다
- prevention: scripts/unit-cases/x8-day-shapes.mjs가 하락·상승·갈림·반응 전 발표 묶음마다 머리 한도 안의 자기 머리가 있는지, event-briefs.js가 releasesHeadSaid를 그리는지 본다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs; node scripts/ci-screen-structure-check.mjs --face-words
- files: src/domain/briefing/event-aftermath.js, src/ui/components/event-briefs.js, scripts/unit-cases/x8-day-shapes.mjs

## P3072 - v61.03 - AI 자금 조달 사슬 집계 문장이 매크로 › 주제별과 시장 상태 › 시나리오에 함께 찍힘 (2026-12-12)

- symptom/reproduction: 고정 데이터 12/11에서 'AI 자금 조달 사슬: 자동 집계 고리 4개 중 3개 부담 커짐, 1개 완화.'가 매크로 › 주제별(신용 장)과 시장 상태 › 시나리오(AI 투자 꺾임 근거)에 함께 떠 보기 중복으로 실패했다.
- root_cause: 두 화면이 같은 fundingChainPointer(집계 문장+링크)를 불렀다. 집계 문장이 '1개 완화'를 붙여 40자를 넘는 날에만 중복 판정에 걸렸다.
- fix: fundingChainPointer에 count 옵션을 두어 시장 상태의 AI 투자 꺾임 근거는 테마와 섹터로 가는 링크만 찍고, 집계 문장 인용은 매크로 › 주제별 한 곳에만 남겼다.
- violated_rule: DESIGN §6.1-2: 한 읽기 문장은 한 보기만 소유한다
- prevention: scripts/unit-cases/x8-day-shapes.mjs가 링크만 찍는 포인터에 집계 문장이 없고 매크로 쪽은 남아 있는지, macro-crossroads.js가 count: false로 부르는지 본다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs; node scripts/ci-research-reference-check.mjs; node scripts/ci-screen-structure-check.mjs
- files: src/ui/components/ai-funding-chain.js, src/ui/components/macro-crossroads.js, scripts/unit-cases/x8-day-shapes.mjs

## P3071 - v61.03 - 오늘의 한국장 블록이 시장 상태 › 한국의 대기 문장 두 개를 그대로 찍음 (2026-12-12)

- symptom/reproduction: 고정 데이터 12/11(미국 상승일, 한국 12/14 미개장)에서 '12/11 미국 반도체(SOX) +4.2%는 아직 한국 장에 반영되지 않았습니다.'와 '12/14(월) 한국장이 이 상승 뒤 처음 열립니다(같은 미국장 나스닥 100 +1.3%).'가 오늘과 시장 상태 › 한국 두 보기에 함께 떠 browser-screen-structure의 보기 중복으로 실패했다.
- root_cause: home-face.js paintKorea가 koreaSessionRead의 pending 문장(시장 상태 › 한국 소유)을 그대로 이어 붙였다. 하락일 데이터에서는 40자 미만이라 중복 판정에 걸리지 않았을 뿐 같은 문장이었다.
- fix: korea-session-link.js가 대기 순서를 다른 화면이 인용하는 짧은 말(korea-link-words.js pendingQuote: '미국 반도체 {way} 뒤 첫 한국장은 {nd}입니다.')로 따로 내고, korea-session-read.js가 pendingQuote로 넘기며, 오늘은 그 인용만 찍는다. 대기 문장은 시장 상태 › 한국만 쓴다.
- violated_rule: DESIGN §6.1-2: 한 읽기 문장은 한 보기만 소유하고, 다른 보기는 짧은 인용·링크 줄로 가리킨다
- prevention: scripts/unit-cases/x8-day-shapes.mjs가 하락·상승(좁게·넓게) 대기, 보합(0.0%), 반영 완료 모양마다 인용 문구와 대기 문장의 공유 문장 없음을 보고, home-face.js가 pending 문장을 찍지 않는지 본다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs; node scripts/ci-screen-structure-check.mjs
- files: src/domain/content/korea-link-words.js, src/domain/market/korea/korea-session-link.js, src/domain/market/korea/korea-session-read.js, src/ui/components/home-face.js, scripts/unit-cases/x8-day-shapes.mjs

## P3070 - v61.02 - 화면 구조 게이트가 전체 실행에서 600초 시간 제한에 걸림 (2026-12-12)

- symptom/reproduction: browser-screen-structure가 전체 affected 실행에서 600초에 끊겼고(단독 약 540초), browser-face-words도 562초로 여유가 없었다.
- root_cause: 보기 목록을 읽는 계획 단계가 경로 20여 개를 한 페이지에서 차례로 열었고(55초), 같은 경로의 보기들이 서로 다른 레인에 흩어져 보기마다 경로 전체를 다시 불러오고 조용해지기를 기다렸다.
- fix: 계획 단계는 CONCURRENCY 페이지에서 함께 연다. 한 경로의 보기는 한 레인에 모으고(가장 적은 레인부터), 같은 경로의 다음 보기는 경로를 다시 불러오지 않고 보기 탭을 누른다(--fresh로 예전 방식 진단). 측정·판정 규칙은 그대로다.
- violated_rule: 브라우저 게이트는 고정 대기 대신 준비 신호와 사용자 경로로 상태를 바꾼다
- prevention: 계획 단계 시간이 첫 줄에 찍혀 늘어나면 보인다.
- verification/residual: node scripts/ci-screen-structure-check.mjs; node scripts/ci-screen-structure-check.mjs --face-words
- files: scripts/ci-screen-structure-check.mjs

## P3069 - v61.02 - 테마 상세 첫 화면에 그날의 이유가, 오늘 휴대폰 첫 화면에 판정이 없음 (2026-12-12)

- symptom/reproduction: 테마 상세(하드웨어·기기, 필수소비재)는 머리 값 '12/10 하루 -3.1%'에 이유가 없었고, 오늘 휴대폰은 머리 아래 한국 줄이 늘며 '부담 우세' 판정 태그가 첫 화면(844 px) 아래 888 px로 밀렸다.
- root_cause: 테마 상세의 하루 원인 줄은 테마만의 움직임일 때만 쓰였고 시장 전체가 함께 내린 날은 비었으며 그 줄도 화면 아래 '왜' 블록에 있었다. 오늘의 판정 행은 휴대폰에서 지수 카드 네 장 뒤에 놓였다.
- fix: 시장 전체가 같은 쪽으로 움직인 날(move-reason.js marketWide)은 '시장 전체가 함께 내린 영향'으로 말하고(시장의 원인은 오늘·시장 상태의 것)(detail.js marketDayLine), 하루 원인 줄을 머리 바로 아래로 옮겼다. 휴대폰 오늘은 판정 행을 머리 바로 아래, 지수 카드 앞에 둔다(v2-today.css order).
- violated_rule: 시장 화면의 첫 화면은 무엇·왜·그래서·다음을 담는다
- prevention: 단위 검사가 시장 전체 날의 문장과 그 자리, 휴대폰 판정 행 순서를 보고 face-words 게이트의 c5 검사가 첫 화면을 본다.
- verification/residual: node scripts/ci-screen-structure-check.mjs --face-words
- files: src/ui/pages/themes/detail.js, src/ui/styles/v2-today.css

## P3068 - v61.02 - 재무 공시·한국 테마 머리가 45자를 넘고 테마 요약에 풀이 없는 '중앙값' (2026-12-12)

- symptom/reproduction: "재무는 튼튼한 편, 값은 동종보다 비싼 편, 이번 실적은 기대에 못 미친 편입니다."(46자), "한국 테마 단계는 12/10 미국 반도체 -4.7% 뒤 12/11 장까지 담았습니다."(47자), 테마 요약 머리표 '하루 수익률 · 종목 중앙값'.
- root_cause: 판정 세 칸이 칸마다 '편'과 '이번'을 되풀이해 가장 긴 조합이 52자였고, 한국 테마 문장은 두 날짜와 두 자리 움직임을 다 담는 틀이 45자를 넘었으며, 머리표는 어휘표의 쉬운 이름(중간값)을 쓰지 않았다.
- fix: 판정 머리를 이음형·종결형 쌍으로 다시 썼다(가장 긴 조합 44자, verdicts.js VERDICT_HEAD_WORDS). 한국 테마 문장을 '한국 테마는 {날} 미국 반도체 {m}를 {날} 장에 담았습니다.'로 줄였다. 머리표는 '종목 중간값'.
- violated_rule: 머리 문장은 모든 칸 조합에서 45자 안이고 얼굴 용어는 풀이나 쉬운 이름으로 쓴다
- prevention: 단위 검사가 판정 세 칸의 모든 조합과 한국 테마 두 상태의 두 자리 움직임을 45자로 묶는다.
- verification/residual: node scripts/ci-screen-structure-check.mjs --face-words
- files: src/domain/fundamental/verdicts.js, src/domain/themes/korea-theme-tie.js, src/ui/components/themes-rotation.js

## P3067 - v61.02 - 브리핑이 뉴스의 엔비디아 헤드라인을 제목 그대로 다시 실음 (2026-12-12)

- symptom/reproduction: 브리핑 움직인 것의 엔비디아 줄과 보도된 이유가 뉴스 › 주요의 첫 기사 제목("엔비디아 주식, 매우 강한 연준과 자금 조달 우려로…")을 그대로 실어 두 보기에 같은 문장이 섰다.
- root_cause: 브리핑의 원인 줄이 원장 원인 문구 대신 연결 보도의 한국어 제목을 인용했다(briefing-day.js companyCause, briefing-report.js paintEventBlock).
- fix: 헤드라인은 뉴스가 가진다. 움직인 것은 줄의 원인 문구(move-reason.js) 옆에 '기사 → 뉴스' 링크를 두고 제목은 링크의 hover로만 둔다. 보도된 이유는 그 보도가 묶인 움직임과 원장 원인 문구(session-top-story.js storyCause)를 말하고 뉴스로 잇는다.
- violated_rule: 한 문장은 한 owner가 가진다
- prevention: 단위 검사가 브리핑 두 곳이 헤드라인 대신 원장 문구와 뉴스 링크를 그리는지 보고, face-words 게이트가 보기 사이 중복을 본다.
- verification/residual: node scripts/ci-screen-structure-check.mjs --face-words
- files: src/domain/briefing/session-top-story.js, src/ui/components/briefing-report.js, src/ui/components/briefing-day.js, src/ui/styles/briefing-report.css, scripts/unit-cases/w3-briefing-news.mjs

## P3066 - v61.02 - 테마 시나리오 머리가 휴대폰에서 네 줄 (2026-12-12)

- symptom/reproduction: 390 px에서 "중심 시나리오는 'AI 투자 꺾임'·'변동성 충격' 동률입니다. 1개월 수익률 1위 테마도 주도 단계는 아닙니다."가 머리 두 줄과 리드 두 줄로 네 줄이 됐다.
- root_cause: 단계 문장이 16 px·314 px 한 줄(한글 약 17자)을 넘었고, 동률 문장이 '중심 시나리오는'으로 시작해 이름이 길면 머리가 늘었다.
- fix: 단계 문장을 '1개월 수익률 1위도 주도 단계는 아닙니다.'로, 동률 문장을 "'A'·'B' 시나리오가 동률입니다."로 줄였다. 글자 크기는 그대로다.
- violated_rule: 휴대폰 머리와 리드는 세 줄 안에서 읽힌다
- prevention: 단위 검사가 단계 문장 두 형태의 한글 수를 한 줄 폭으로 묶는다.
- verification/residual: node scripts/ci-theme-screener-review-check.mjs
- files: src/ui/components/theme-playbook-view.js, src/domain/themes/theme-scenario-said.js

## P3065 - v61.02 - 시장 상태 한국 정책 카드·목차 관찰자 루프와 페이지 바닥 버전을 게이트가 옛 위치·고정 시간으로 읽음 (2026-12-12)

- symptom/reproduction: route-soak이 #signal 딥링크에서 'kr-policy card missing'을, responsive가 네 화면 폭에서 '앱 버전이 보이지 않음'을 보고했다. 한국 보기를 열면 'ResizeObserver loop completed with undelivered notifications'가 콘솔 오류로 남았다.
- root_cause: 정책 카드는 접힘 대신 한국 보기를 열 때 그려지는데(market-regime.js whenView) 게이트는 사라진 접힘의 open만 켰고, 바닥 줄은 첫 그림 보류가 풀린 뒤 보이는데(soft-ui.css) 게이트는 12초 고정 대기로 읽어 바쁜 QA 실행에서 8초 상한이 돌기 전에 판정했다. 목차(section-index.js)는 페이지 크기 관찰 콜백 안에서 메뉴를 넣고 빼 같은 프레임에 관찰 대상을 다시 키웠다.
- fix: route-soak은 한국 보기 탭을 누르고 카드를 읽는다. responsive는 화면 모듈이 끝나고 보류가 풀린(data-aio-holds=off 또는 [data-pending] 없음) 신호를 기다린 뒤 바닥 버전을 본다. 목차 갱신은 관찰 콜백 다음 프레임에 한 번 돈다.
- violated_rule: 게이트는 화면의 현재 owner와 준비 신호를 읽고 고정 시간에 기대지 않는다
- prevention: 단위 검사가 두 게이트가 한국 보기 탭과 보류 해제 신호를 쓰는지 본다.
- verification/residual: node scripts/ci-route-soak-check.mjs; node scripts/ci-responsive-browser-check.mjs
- files: scripts/ci-route-soak-check.mjs, scripts/ci-responsive-browser-check.mjs, src/ui/navigation/section-index.js

## P3064 - v61.02 - 뉴스 화면을 열지 않은 방문자도 부팅 창 안에서 뉴스 선별 묶음 120 KB를 받음 (2026-12-12)

- symptom/reproduction: 서버 뉴스가 2시간 넘게 지나면 오늘·시장 상태 같은 화면에서도 부팅 3초 뒤 브라우저 RSS 실행이 돌며 뉴스 선별 묶음(약 122 KB)을 불러와 부팅 뒤 지연 JS 예산(558 KB)을 넘겼다(679 KB).
- root_cause: js/aio-ui.js의 3초 뉴스 미리 받기가 boot-sequence.js의 8초 뉴스 단계와 같은 일을 화면과 무관하게 한 번 더 했고, 8초 단계도 화면을 보지 않아 오늘을 연 뒤 화면을 옮긴 방문자의 측정 창 안에 들어왔다.
- fix: 3초 미리 받기를 지우고, 첫 뉴스 실행은 뉴스·브리핑 화면에서만 8초에 돌며 다른 화면에서는 12초 더 기다린 뒤 유휴 시간에 돈다(boot-sequence.js firstNewsRunDelayMs). 뉴스·브리핑은 화면을 열 때 선별 묶음을 함께 불러온다.
- violated_rule: 부팅 창 안의 지연 로드는 지금 화면이 쓰는 것만 받는다
- prevention: 첫 실행 지연이 화면 목록 하나로 정해지고 단위 검사가 그 목록과 3초 미리 받기 부재를 본다.
- verification/residual: node scripts/ci-boot-interaction-check.mjs
- files: js/aio-ui.js, src/app/boot-sequence.js

## P3063 - v61.02 - 스크리너의 부정 조건에서 그룹이 결측 정책을 뒤집음 (2026-12-12)

- symptom/reproduction: PER 결측을 제외한 조건을 NOT 안에서 단일 AND 또는 OR로 감싸면 미확인 행이 통과했고 근거와 판정도 달라졌다.
- root_cause: 그룹이 반환할 때 missing 정보가 사라져 상위 NOT이 결측 제외까지 반전했다.
- fix: v7은 관측값에만 부정을 적용하고 그룹에는 드모르간 법칙을 적용한다. v5와 v6 기록은 기존 의미로 재현한다.
- violated_rule: 결측을 유효한 수치와 구분하고 동일한 입력의 결과와 설명을 일치시킨다.
- prevention: 결측 제외·포함·미확인 정책별로 직접 부정과 단일 AND·OR를 비교하고 과거 저장 기록을 재생한다.
- verification/residual: node scripts/ci-screener-workbench-contract.mjs
- files: src/domain/screener/screen-engine.js, scripts/ci-screener-workbench-contract.mjs

## P3062 - v61.02 - 화면 AI 읽기가 한 문장에 수치 4개 이상을 찍은 채 게시됨 (2026-12-12)

- symptom/reproduction: 12/11 고정 데이터의 금리와 환율 읽기 '달러 지수 105.67은 20거래일 +2.7%로 … 원/달러가 20거래일 +2% 이상으로 …'(5개), 한국 테마 읽기 '반도체 테마는 1개월 -13.3%로 … 로봇(+23.1%)과 K-뷰티(+21.5%) …'(4개)가 화면의 문장당 수치 한도(3)를 넘었다.
- root_cause: validateScreenReading은 수치가 많은 문장을 스타일 사유로만 보고 한 번 다시 쓰게 했고, 다시 쓴 답이 막히거나 여전히 빽빽하면 첫 답을 그대로 게시했다.
- fix: 게시 본문은 한도를 넘는 문장을 문단별로 빼고(경고 dense-sentence-dropped), 뺀 나머지가 최소 길이에 못 미치면 sentence-numbers로 게시하지 않는다. 다시 쓰기 요청은 그대로 둔다.
- violated_rule: 화면 문장은 수치 3개까지(DESIGN §1 hard limit); 해석이 아닌 화면 한도라 게시 전에 지킨다.
- prevention: x6-close.mjs와 ci-screen-reading-check가 빽빽한 문장이 게시 본문에서 빠지는지 고정한다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs (unit-cases/x6-close.mjs); node scripts/ci-screen-reading-check.mjs. 고정 데이터의 기존 읽기는 다음 생산기 실행(새 기준일 키)에서 다시 만들어진다.
- files: scripts/lib/screen-reading.mjs, scripts/ci-screen-reading-check.mjs, scripts/unit-cases/x6-close.mjs

## P3061 - v61.02 - 발표 해석 문장과 뉴스 주요 머리말이 두 화면(보기)에 같은 문장으로 반복됨 (2026-12-12)

- symptom/reproduction: 12/11 고정 데이터에서 '점도표 중간값은 내년 말 4.6%로 …', '다음 거래일(12/10) S&P 500은 -2.9%였고 …', CIEN '첫 거래일(12/10) 광통신/포토닉스가 -5.6%일 때 …'가 브리핑·재무 공시와 뉴스 › 발표에 똑같이 찍혔고, 주요의 '보도가 꼽은 지수 하락 이유는 …'이 발표 보기에도 남았다.
- root_cause: event-briefs.js briefNode가 모든 카드에 session-events.js briefReading 줄을 붙였고(브리핑 발표와 결정, 재무 공시 카드와 같은 줄), 뉴스 머리 블록은 보기 사이에 공유되는데 주요 머리말(news-head.js)은 그리기 때 한 번만 정해져 보기를 바꿔도 남았다.
- fix: briefNode에 reading 옵션을 두고 뉴스 › 발표 카드는 reading:false(매크로 카드와 같은 방식)로 해석 줄을 빼 브리핑(시장)과 재무 공시(회사)가 그 줄의 주인이 된다. 뉴스 머리말은 aio:pageViewChanged에서 주요 보기에서만 보인다.
- violated_rule: 한 문장은 한 보기에만: 다른 화면은 주인을 인용하거나 연결한다(DESIGN §6.1-2).
- prevention: x6-close.mjs가 뉴스 카드의 reading:false와 머리말의 보기 연동을 고정하고, ci-screen-structure-check의 view duplicate 행이 막는다.
- verification/residual: node scripts/ci-screen-structure-check.mjs (view duplicate 행 없음); node scripts/ci-esm-core-unit-check.mjs (unit-cases/x6-close.mjs)
- files: src/ui/components/event-briefs.js, src/ui/pages/news.js, scripts/unit-cases/x6-close.mjs

## P3060 - v61.02 - AI만 읽는 확정 종가 근거 행 모듈이 첫 화면 부팅 묶음에 있었음 (2026-12-12)

- symptom/reproduction: v61.02 배치 뒤 부팅 모듈 묶음이 453,009 gzip 바이트로 예산 452,500을 넘었다(새 공유 주인 value-bands·axis-ticks·credit-read 확장·메뉴 안내).
- root_cause: bootstrap.js가 src/ai/context/close-basis-evidence.js를 정적으로 가져왔다. 이 행은 AI(채팅 문맥, 주장 연결, 오래된 실시간 행의 종가 대체)만 읽는데, 같은 성격의 발표 행 모듈은 이미 AI 패널과 함께 실렸다.
- fix: close-basis-evidence.js는 chat-globals.js가 AIO.closeBasisEvidence로 설치하고, bootstrap은 그 모듈이 있을 때만 행·문맥·대체 id를 읽는다(AIO.macroReleaseEvidence와 같은 방식). 부팅 묶음 453,009 → 450,768 gzip.
- violated_rule: 첫 화면이 쓰지 않는 모듈은 그것을 쓰는 화면이나 패널과 함께 실린다.
- prevention: x6-close.mjs가 bootstrap에 close-basis-evidence 정적 import가 없고 chat-globals가 설치하는지 고정한다; ci-boot-bundle-budget-check가 예산을 지킨다.
- verification/residual: node scripts/ci-boot-bundle-budget-check.mjs (failures []); node scripts/ci-esm-core-unit-check.mjs
- files: src/app/bootstrap.js, src/app/chat-globals.js, scripts/unit-cases/x6-close.mjs

## P3059 - v61.02 - 기술적 분석 AI 읽기의 지수 상태 집계가 카드 머리 낱말과 다름 (2026-12-12)

- symptom/reproduction: 12/11 기술적 분석 › 시장 지수 카드는 추세 이탈 2·하락 추세 2·돌파 실패 2(러셀 2000·코스피)를 보였는데, 같은 화면 AI 읽기는 '지수 6개 중 4개는 하락 추세, 2개는 추세 이탈'이라고 썼다.
- root_cause: AI 묶음(scripts/lib/screen-reading.mjs charts)과 집계 줄(market-charts.js chartsConclusion)은 이동평균 추세 낱말(trendWord)을 셌고, 카드 머리는 자리 줄의 머리(경계선 상태가 있으면 '돌파 실패')를 찍었다. 묶음이 오래된 것이 아니라 낱말 체계가 달랐다. 검증기는 수 문장의 개수를 묶음과 대조하지 않았다.
- fix: 카드 머리 낱말은 market-charts.js cardHead 하나가 정한다(자리 줄 머리, 넘지 못한 스윙 고점 아래의 돌파 수용·시도는 추세 낱말). 카드(market-candles.js), 집계 줄(chartsConclusion/cardHeadCounts), AI 묶음의 지수별 줄과 집계가 이것을 읽는다. 묶음은 상태 개수를 stateCounts로 싣고(기술적 분석·시장 상태·시장 폭·매크로·테마), validateScreenReading의 stateCountIssues가 '지수 6개 중 4개는 하락 추세' 같은 수 문장이 묶음 개수와 다르면 사실 오류로 막는다(다른 전체 수의 부분집합, 조건절은 제외).
- violated_rule: 한 사실은 한 주인: 카드가 보이는 상태와 AI가 세는 상태는 같은 함수에서 나오고, 개수 문장은 사실이라 틀리면 막는다.
- prevention: x6-close.mjs가 집계 줄이 카드 머리를 세는지, 같은 스윙 규칙을 읽는지, 묶음 stateCounts가 카드 집계와 같은지, 틀린 수 문장이 state-count 이슈로 막히는지 고정한다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs (unit-cases/x6-close.mjs); 공개된 12/11 읽기는 다음 생산기 실행에서 새 묶음으로 다시 만들어진다.
- files: src/domain/technical/market-charts.js, src/ui/components/market-candles.js, src/ui/pages/charts.js, scripts/lib/screen-reading.mjs, scripts/unit-cases/x6-close.mjs

## P3058 - v61.02 - 표 칸의 값과 기준이 붙어 읽힘('-0.1%장전 12/11 23:25') (2026-12-12)

- symptom/reproduction: 12/11 브리핑 실적 표의 주가 칸이 화면 낭독기와 복사에서 '-0.1%장전 12/11 23:25'로 붙었다. 오늘 왜 줄의 숫자와 기준도 같았다.
- root_cause: briefing-report paintEarnings와 home-face whyRow가 값(b)과 기준(small)을 공백 없이 나란히 붙이고 CSS 간격에만 기댔다.
- fix: 두 화가가 값과 기준 사이에 공백 텍스트 노드를 넣는다. 뉴스 › 발표와 종목 표는 브라우저 스캔에서 붙은 칸이 없었다.
- violated_rule: 값과 기준은 두 단어다.
- prevention: x5-screens.mjs가 브리핑 실적 칸 '-0.1% 장전 12/11 23:25'와 오늘 왜 줄 숫자 칸을 고정한다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs (unit-cases/x5-screens.mjs)
- files: src/ui/components/briefing-report.js, src/ui/components/home-face.js, scripts/unit-cases/x5-screens.mjs

## P3057 - v61.02 - 속보가 번역 못 한 제목을 자리표시 문구('반도체·AI 해외 보도')로 바꾸고, 반쯤 번역된 제목을 표시하지 않음 (2026-12-12)

- symptom/reproduction: 12/11 뉴스 › 속보는 'Anthropic raises catastrophic AI risk assessment…'를 '반도체·AI 해외 보도'로 찍었다. '기본 위험: 사적 신용의 1,070억 달러 재재structuring 테스트 임박'은 원문 없이 그대로 나갔다.
- root_cause: untranslated-title.js koreanFaceTitle이 종류어를 찾지 못하면 '{topic} 해외 보도'/'관련 해외 보도'를 만들었다. lowQualityTranslation은 한글에 붙은 라틴 조각을 보지 않았다. 원문 표시는 문자열 모양을 보고 정했다.
- fix: koreanFaceTitle은 사건 종류나 주제어가 없으면 원문을 그대로 둔다. reason-text.js gluedLatinFragment가 한글에 붙은 라틴 조각(약어·티커, 이름+조사는 허용)을 잡아 lowQualityTranslation이 원문을 옆에 붙이게 한다. createArticleReader가 read.untranslated를 표시하고, 속보 줄과 카드가 그 표시로 '원문' 표지를 단다.
- violated_rule: 종류어만 있는 제목은 찍지 않는다; 화면 규칙은 표시를 읽고 문자열을 맞추지 않는다.
- prevention: x5-screens.mjs가 자리표시 대신 원문이 서는지, '재재structuring'은 표시되고 'OpenAI와의', 'AI capex에'는 표시되지 않는지 고정한다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs (unit-cases/x5-screens.mjs)
- files: src/domain/news/untranslated-title.js, src/domain/news/reason-text.js, src/ui/pages/news.js, scripts/unit-cases/x5-screens.mjs

## P3056 - v61.02 - 뉴스 머리가 원인 장부 대신 기사 제목 하나의 원인을 인용함 (2026-12-12)

- symptom/reproduction: 12/11 뉴스 머리는 '기사 제목이 꼽은 하락 이유는 인플레이션과 엔비디아, AI 자금 조달 우려'로, 오늘·브리핑·테마가 말한 장부 원인('AI 자금 조달 우려와 금리 인상 우려')과 달랐다(리뷰 A-01).
- root_cause: news-head는 지수 기사 제목에서 원인을 뽑았고 장부(market-day causeOf)를 읽지 않았다.
- fix: cause-topics.js sessionIndexCause가 그 세션의 S&P 500(없으면 나스닥 100) 가격 사실의 원인을 돌려주고, news-head newsReasonSaid가 그것을 '보도가 꼽은 지수 하락 이유는 …입니다'로 인용한다. 장부에 원인이 없을 때만 기사 제목을 '지수 기사 제목은 … 이유로 …를 꼽았습니다'로 센다.
- violated_rule: 한 사실은 한 주인 — 세션 원인은 장부가 말한다.
- prevention: x5-screens.mjs가 장부 원인이 있는 날 뉴스 머리가 장부 문구를 그대로 인용하는지 고정하고, themes-face-words.mjs가 장부 없는 날의 제목 대체를 본다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs (unit-cases/x5-screens.mjs)
- files: src/domain/market/day/cause-topics.js, src/domain/news/news-head.js, scripts/unit-cases/themes-face-words.mjs, scripts/unit-cases/x5-screens.mjs

## P3055 - v61.02 - 한국 증시와 원화 블록이 12/11 코스피 세션을 12/10에서 끝나는 환율 창으로 판정함 (2026-12-12)

- symptom/reproduction: 12/11 시장 상태 › 한국은 12/11 코스피 종가(-5.4%)를 보이면서 '한국 증시와 원화' 블록은 12/10까지의 5거래일 창(원화는 차분)으로 판정을 붙였다.
- root_cause: cross-readings koreaAndWon은 history의 환율이 있는 마지막 날을 기준으로 짝을 만들고, 그 뒤의 코스피 세션을 같은 판정 아래 두었다(12/11 usdkrw는 12/10 값을 이어 붙인 값).
- fix: 코스피가 환율 마지막 종가보다 뒤의 세션이면 laterSession이 그 세션만 판정한다: 그날 관측된 원/달러 시세(FX_QUOTE_SYMBOL.usdkrw, 관측 시각 표시)가 있으면 그것으로 하루 짝을 읽고, 없으면 '원/달러는 12/10 종가까지만 있어 이날 움직임을 환율과 묶어 판정하지 않습니다'라고 말한다. 앞 창의 숫자는 '12/10까지:'로 날짜를 붙인다.
- violated_rule: 한 화면 한 기준일 — 세션을 그보다 앞에서 끝나는 창으로 판정하지 않는다.
- prevention: x5-screens.mjs가 환율 없는 뒤 세션에서 판정 단어가 없고 그림 점이 없는지, 관측 시세가 있으면 그 세션을 관측 시각과 함께 읽는지 고정한다. ci-market-reading-defects-check B7이 11/23 사례를 본다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs (unit-cases/x5-screens.mjs), node scripts/ci-market-reading-defects-check.mjs
- files: src/domain/market/regime/cross-readings.js, src/ui/components/market-regime.js, scripts/ci-market-reading-defects-check.mjs, scripts/unit-cases/x5-screens.mjs

## P3054 - v61.02 - '다음 확인'을 화면마다 다른 항목에 붙임 (2026-12-12)

- symptom/reproduction: 12/11 오늘은 '다음 확인: 12/16 소매판매', 매크로는 '다음 확인은 12/23 PCE', 금리와 환율은 '다음 확인: 1/13 CPI'로 같은 이름 아래 다른 항목을 말했다. 종목·원화·매크로 장·발표 요약·가이드·리서치 메모도 각자의 관찰 목록을 '다음 확인'으로 불렀다.
- root_cause: '다음 확인'이 이름 상수 없이 문자열로 흩어져 있었고, nextCheckFact가 고른 하루의 한 항목과 화면 고유의 관찰 대상이 같은 이름을 썼다.
- fix: display-names.js에 세 이름을 둔다: NEXT_CHECK_NAME('다음 확인', nextCheckFact 항목만), CROSSROAD_NAME('다음 갈림길', 조건을 바꿀 수 있는 화면 고유 발표: 매크로 머리, 금리와 환율), WATCH_NAME('다음에 볼 것', 화면 고유 관찰: 매크로 자산·장, 원화, 종목, 발표 요약). 시장 구조 단계의 행 이름은 '다음 판정 시점'. 가이드·리서치 메모·채팅 제안 문구도 바꿨다.
- violated_rule: '다음 확인'은 nextCheckFact 항목 하나만 부른다.
- prevention: x5-screens.mjs가 src의 '다음 확인'으로 시작하는 문자열이 nextCheckFact 주인(오늘 머리, 브리핑 현황, day-narrative, 뉴스 머리)에만 있는지, 금리와 환율이 '다음 갈림길'을 쓰는지 고정한다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs (unit-cases/x5-screens.mjs)
- files: src/domain/content/display-names.js, src/ui/components/macro-board.js, src/ui/components/macro-chapters.js, src/ui/components/rate-hub.js, src/ui/components/krw-read.js, src/domain/entity/stock-read-lead.js, src/ui/components/market-structure.js, src/ui/components/event-briefs.js, src/domain/guide/market-guide.js, src/ui/components/research-snapshots.js, src/ui/chat/panel.js, scripts/unit-cases/macro-faces.mjs, scripts/unit-cases/stock-r3-faces.mjs, scripts/unit-cases/x2-ui.mjs, scripts/unit-cases/x5-screens.mjs

## P3053 - v61.02 - 시장 폭 하루 상승 비율이 구간 없는 단어('절반 미만')를 붙이고 머리 문장과 같은 사실을 두 번 말함 (2026-12-12)

- symptom/reproduction: 12/10 시장 폭은 머리 '종목 대부분이 함께 내린 날입니다(오른 종목 6%)' 아래에 '12/10 하루는 S&P 500 종목의 6%가 올랐습니다(절반 미만).'를 또 찍었다. '절반 미만'은 value-bands 어느 구간도 아니다.
- root_cause: breadth-board sessionShareText가 자체 비교식으로 단어를 골랐고, 머리(story-tie)가 같은 세션의 비율을 말해도 줄을 그대로 두었다.
- fix: 단어는 value-bands shareWord가 정한다('6%로 일부'). story-tie가 머리 호스트에 tieAsOf를 남기고, syncSessionShare가 같은 세션이면 줄을 숨긴다(한 번만 말함).
- violated_rule: 구간 단어는 value-bands 한 곳, 같은 사실은 한 번.
- prevention: x5-screens.mjs가 sessionShareText(0.06)='… 6%로 일부입니다.'와 같은 세션이면 줄이 숨고 다른 세션이면 보이는지를 고정한다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs (unit-cases/x5-screens.mjs)
- files: src/ui/components/breadth-board.js, src/ui/components/story-tie.js, src/ui/pages/market.js, scripts/unit-cases/market-state-face.mjs, scripts/unit-cases/x5-screens.mjs

## P3052 - v61.02 - 얼굴 문장과 AI 읽기가 신용 스프레드·금리 변화를 bp로 찍음 (2026-12-12)

- symptom/reproduction: 투자 심리 반대 지표 줄은 '같은 쪽이 아닌 지표신용 중립, 하이일드 스프레드 365bp'로 이름과 값이 붙고 bp였다. 오늘 첫 화면 시작 줄은 '신용 스프레드는 365bp(12/9). 450bp를 넘으면 금융 불안형', 시장 상태 레이더 문장은 '10년물 금리가 5거래일 15bp', 시나리오 조건·시장 가격은 '+25bp', '-11bp', 매크로 신용 연구 값은 '356bp'였다. AI 읽기(화면별 읽기·브리핑 해설·오늘 판정 줄·과목 읽기)는 모델 문장을 그대로 찍었다.
- root_cause: bp는 본문(도메인·AI·접힘) 단위이고 얼굴은 faceCreditTerms로 %p로 바꾸는데, 이 화가(painter)들은 변환 없이 문장을 받았다. AI 블록 화가는 셋으로 나뉘어 있었다.
- fix: AI 블록은 ai-reading-text.js(aiReadingFace/aiReadingParagraph) 하나로 그리고 screen-reading·market-investigation·subject-reading·오늘 판정 줄이 이것을 쓴다. sentiment-board 반대 지표 줄은 '이름: 값'으로 나누고 faceCreditTerms를 거친다. 레이더 문장, 시나리오 조건·시장 가격(macro-crossroads, market-narratives), 연구 참고 값·변화·리드(research-reference)도 faceCreditTerms를 거친다. 첫 화면 시작 줄은 생산자(build-scenario-state openingStory)가 얼굴 단위로 저장한다.
- violated_rule: 본문 bp, 얼굴 %p — 얼굴에 그리는 화가가 변환한다.
- prevention: x5-screens.mjs가 반대 지표 줄의 구분자와 %p, openingStory의 %p, renderScreenReading의 %p, AI 블록 화가 셋이 aiReadingParagraph를 쓰는지 고정한다. ci-screen-reading-check·ci-market-investigation-check는 칠해진 문장이 aiReadingFace(원문)과 같고 bp가 없는지 본다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs (unit-cases/x5-screens.mjs)
- files: src/ui/components/ai-reading-text.js, src/ui/components/screen-reading.js, src/ui/components/market-investigation.js, src/ui/components/subject-reading.js, src/ui/components/home-face.js, src/ui/components/sentiment-board.js, src/ui/components/regime-radar.js, src/ui/components/macro-crossroads.js, src/ui/components/market-narratives.js, src/ui/components/research-reference.js, scripts/build-scenario-state.mjs, scripts/ci-screen-reading-check.mjs, scripts/ci-market-investigation-check.mjs, scripts/unit-cases/x5-screens.mjs

## P3051 - v61.02 - 왜 줄이 종류어 칸("보도")과 무엇을 세는지 없는 수("외 5건")를 찍음 (2026-12-12)

- symptom/reproduction: 12/11 오늘 '왜' 줄은 '엔비디아 | AI 자금 조달 우려 … 동반 하락 | 보도 | 외 5건 | -5.5%'로, 링크 칸이 '보도' 한 단어였고 수는 무엇을 세는지 말하지 않았다. 브리핑·뉴스 일정·테마 상세·차트 세션 줄도 같은 '외 n건'을 찍었다.
- root_cause: why-rows.js 행은 수(more)만 넘기고 각 화면이 '외 {n}건'을 따로 만들었다. 오늘 화면은 원인 링크를 이유 문장과 별개의 '보도' 칸으로 그렸다.
- fix: 수 문장은 company-event-words.js MORE_EVENTS/moreEventsText('같은 날 소식 n건 더') 하나가 만들고 whyRows 행이 moreText로 싣는다. 오늘·브리핑·뉴스·테마 상세·차트 세션 줄·회사 소식 요약이 이것만 찍는다. 오늘의 원인 링크는 이유 문장 자체에 걸린다(종류어만 있는 칸 없음).
- violated_rule: 종류어만 있는 칸은 찍지 않고, 수는 무엇을 세는지 말한다.
- prevention: x5-screens.mjs가 whyRow DOM에 종류어 단독 칸과 '외 n건'이 없고 링크가 이유 문장에 걸리는지, src/ui 전체에 '외 ${row.more}건'이 없는지 고정한다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs (unit-cases/x5-screens.mjs)
- files: src/domain/market/day/company-event-words.js, src/domain/market/day/why-rows.js, src/domain/market/day/company-events.js, src/ui/components/home-face.js, src/ui/components/briefing-day.js, src/ui/pages/news.js, src/ui/pages/themes/detail.js, src/ui/components/stock-chart.js, scripts/unit-cases/x5-screens.mjs

## P3050 - v61.02 - 재무 카드의 현금 이름이 재무 한눈에와 다름 (2026-12-12)

- symptom/reproduction: 종목 › 재무의 마진·현금 카드는 단기투자가 없는 현금을 '현금성 자산'이라 불렀고, 같은 숫자를 재무 한눈에는 '현금 및 현금성자산'이라 불렀다.
- root_cause: 현금 이름 규칙이 company-overview.js cashHeldName과 카드 안의 복사본 두 곳에 있었다.
- fix: fundamental-analysis-cards.js가 cashHeldName을 읽는다. credit-units.js spreadFace의 주석을 고쳐 이 함수가 bp → %p 규칙의 주인이고 faceUnits가 이를 부른다고 쓴다.
- violated_rule: 같은 SEC 개념은 모든 화면에서 같은 이름이다.
- prevention: scripts/unit-cases/x4-hold.mjs 'v61.02 the 재무 card names cash with cashHeldName'.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs (unit-cases/x4-hold.mjs)
- files: src/ui/components/fundamental-analysis-cards.js, src/domain/market/credit/credit-units.js, scripts/unit-cases/x4-hold.mjs

## P3049 - v61.02 - 오늘·브리핑 첫 그림 레이아웃 이동, 데이터가 오지 않은 자리 확보가 남는 빈칸 (2026-12-12)

- symptom/reproduction: 오늘의 레이아웃 이동 점수가 1440에서 0.117, 390에서 0.421이었다. 머리(세션 줄·이후 가장 큰 움직임·FOMC 줄·다음 확인)가 2초쯤 한 번에 들어오며 #home-score-hero가 약 209px 자랐고, 오늘의 한 문장이 잠깐 보였다 사라지며 아래 블록을 47px 올렸다. 지수 카드 자리 확보(181/341/372px)는 두 장씩 놓인 지금 카드(134/246/244px)보다 컸고, 날짜 줄이 늦게 채워지면 제목이 18px 내려갔다. 데이터 출처 접힘이 블록보다 먼저 보였다가 밀려났다. 브리핑(390, 서버가 데워진 상태)은 0.7초쯤 게시된 AI 해설이 머리에 들어와 자리를 잡아 둔 블록들을 618px 밀었다(0.349). 자리 확보는 그리는 쪽이 지울 때만 풀려서, 데이터가 실패하면 빈칸이 남았다.
- root_cause: 첫 그림 뒤에 들어오는 내용이 미리 잡아 둔 자리 없이 위쪽에 끼어들었다. 오늘의 머리는 비어 있었고, AI 해설 자리는 data.json이 오기 전 첫 판단에서 숨김으로 결정됐으며, 오늘의 한 문장은 종가 기록 없이 결정됐다. 자리 확보를 푸는 규칙은 블록마다 따로 있었고 실패 경로는 없었다.
- fix: router.js releaseHolds: 화면 모듈이 실패하면 바로, 마운트 뒤 8초가 지나면 page[data-aio-holds=off]가 되고 soft-ui.css의 한 규칙이 --held를 0으로 만든다. 모든 자리 확보(min-height·margin·--news-ev-hold)는 높이 × var(--held, 1)이다. 블록이 아직 자리를 잡고 있는 동안에는 데이터 출처와 화면 끝 줄을 숨긴다. 오늘: #home-hero-desc[data-pending] 동안 #home-hero-first가 머리 높이(187/271px)를 잡고, paintHeadline이 한 번에 바꿀 때 해제한다. 지수 카드 자리를 다시 재고 날짜 줄 18px를 잡았다. home-status-surface.js는 종가 기록이 오기 전에는 오늘의 한 문장을 결정하지 않는다. 지난 데이터 알림은 data-status-surface.js _showNotice 하나로 띄운다. 첫 그림 전에 정해지면 제자리에, 화면이 그려진 뒤면 화면 아래쪽에 떠서(ui-states.css data-place=overlay) 블록을 밀지 않는다. 브리핑: #briefing-ai-analysis[data-pending] 동안 머리 아래 자리(287/618px)를 잡고, js/aio-core.js 싱크가 data.json이 결정한 뒤에만 해제한다. 뉴스의 지난 뉴스 배너(js/aio-data.js)도 같은 _showNotice(window.AIO.showNotice)로 띄운다. 배너가 제자리에 있으면 발표와 결정 자리 확보가 배너 아래로 간다(news-page.css). 모듈 상태 확보(읽기·데이터 출처·뉴스 읽기)는 loading만이 아니라 ready·failed가 아닌 동안 걸린다. 첫 그림이 라우터보다 빨랐던 경우(시장 심리 1440 0.058)가 있었기 때문이다. 1440의 허브 탭 줄은 route-hubs.js가 그리기 전까지 첫 카드가 그 자리(44px)를 잡는다(soft-ui.css, 브리핑 1440 0.056).
- violated_rule: 첫 그림 뒤에 오는 블록은 잡아 둔 자리에 들어오거나 아무것도 밀지 않는다. 보여 줄 것이 없는 블록은 빈칸을 남기지 않는다.
- prevention: scripts/unit-cases/x4-hold.mjs가 다음을 고정한다. 실패한 모듈은 바로, 마운트된 모듈은 타이머로 해제된다. 이 스트림의 모든 자리 확보는 --held를 곱한다. 오늘과 브리핑의 머리 자리 확보와 그 해제가 있다. 오늘의 한 문장은 종가 기록을 기다린다. 알림을 쓰는 모든 곳이 _showNotice를 거친다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs (unit-cases/x4-hold.mjs); node _artifacts/review-v6101/x4-cls.mjs both home stale|fresh|late 3; node _artifacts/review-v6101/x4-warm.mjs briefing 2
- files: src/app/router.js, src/ui/styles/soft-ui.css, src/ui/styles/v2-today.css, src/ui/styles/briefing-report.css, src/ui/styles/ui-states.css, src/ui/styles/news-page.css, src/ui/styles/themes-page.css, src/ui/styles/v2-market.css, src/ui/styles/v2-screener.css, src/ui/styles/chart-quality.css, src/ui/components/home-face.js, src/ui/components/home-status-surface.js, src/ui/components/data-status-surface.js, js/aio-core.js, index.html, scripts/unit-cases/x4-hold.mjs, js/aio-data.js

## P3048 - v61.02 - 오늘 › 왜의 사건 문구 링크가 링크로 보이지 않고, 첫 그림 스크립트가 이야기 줄을 bp로 찍음 (2026-12-12)

- symptom/reproduction: 오늘 왜 줄의 사건 문구(a.home-why__what)는 보도로 가는 링크인데 스타일이 없어 링크 표시도 탭 높이도 없었고, 아무것도 그리지 않는 a.home-why__news 규칙이 v2-today.css와 responsive.css에 남았으며 '같은 날 소식 5건 더' 버튼은 좁은 줄에서 줄바꿈하지 않았다. index.html의 첫 그림 스크립트는 today-verdict.json 이야기 줄을 그대로 찍어 얼굴 규칙(%p)과 달리 '+35bp'가 보였다.
- root_cause: 링크 요소가 바뀐 뒤 스타일이 옛 클래스에 남았다. 첫 그림 스크립트는 모듈을 불러올 수 없어 얼굴 단위 변환(face-terms.js faceUnits)을 거치지 않았다.
- fix: v2-today.css: a.home-why__what은 줄 글자색을 유지하고 hover·focus에 밑줄, padding-block으로 24px 탭 상자. a.home-why__news 규칙을 v2-today.css·responsive.css에서 지움. .home-why__more는 줄바꿈 허용. index.html 첫 그림 스크립트에 faceUnits와 같은 인라인 bp → %p 규칙(U)을 두고 이야기 줄과 heroLine에 적용.
- violated_rule: 얼굴의 금리·스프레드 변화는 %p로 쓴다(DESIGN §6.1-5). 링크는 링크로 보인다.
- prevention: scripts/unit-cases/x4-hold.mjs가 index.html의 인라인 규칙을 꺼내 faceUnits와 같은 글자를 내는지 고정한다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs (unit-cases/x4-hold.mjs)
- files: src/ui/styles/v2-today.css, src/ui/styles/responsive.css, index.html, scripts/unit-cases/x4-hold.mjs

## P3047 - v61.02 - bp → %p 환산과 축 눈금 규칙이 두 곳에 따로 구현됨 (2026-12-12)

- symptom/reproduction: 얼굴 단위 변환 face-terms.js faceUnits·faceCreditTerms와 credit-units.js spreadFace가 각각 '/ 100, toFixed(2), %p'를 따로 계산했고, 차트 값 축의 둥근 눈금 규칙(trend-chart.js niceStep·axisDomain)을 RRG 산점도(themes/rrg.js niceStep)가 복사해 갖고 있었다. 한쪽만 고치면 같은 수치가 화면마다 다른 자릿수나 다른 눈금으로 찍힐 수 있었다.
- root_cause: 순수 규칙이 UI 컴포넌트(trend-chart.js)와 텍스트 변환기(face-terms.js) 안에 있어 도메인 쪽 소비자가 가져다 쓰지 못하고 복사했다.
- fix: bp → %p 산술은 credit-units.js spreadFace 하나가 갖고 face-terms.js가 그것을 부른다(쓴 부호는 그대로). 축 눈금 규칙(niceStep, ticksOf, axisDomain, AXIS_PAD·AXIS_FILL·AXIS_TICKS)은 새 순수 모듈 src/domain/shared/axis-ticks.js로 옮기고, trend-chart.js는 그것을 가져와 같은 이름으로 다시 내보내며, rrg.js는 같은 niceStep을 다섯 칸으로 쓴다. 동작 변화 없음.
- violated_rule: 한 규칙은 한 주인이 갖고 다른 곳은 그것을 부른다.
- prevention: scripts/unit-cases/x4-hold.mjs가 0·5·38·365·1250·-12bp에서 faceUnits·faceCreditTerms와 spreadFace가 같은 글자를 내는지, face-terms.js에 자체 환산이 없는지, trend-chart.js가 axis-ticks.js의 axisDomain·상수를 그대로 내보내는지, rrg.js·trend-chart.js에 niceStep 복사본이 없는지 고정한다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs (unit-cases/x4-hold.mjs, chart-axis-domain.mjs, w6-charts-stock.mjs)
- files: src/domain/content/face-terms.js, src/domain/market/credit/credit-units.js, src/domain/shared/axis-ticks.js, src/ui/components/trend-chart.js, src/domain/themes/rrg.js, scripts/unit-cases/x4-hold.mjs

## P3046 - v61.02 - 종목 › 재무 한눈에가 4개 분기 수치와 회계연도 수치를 한 블록에 기간 표시 없이 섞고, 단기투자를 뺀 현금을 '보유 현금'이라 부름 (2026-12-12)

- symptom/reproduction: 12/11 NVDA 재무 한눈에는 '매출 성장 +83.4%'·'순이익률 63.7%'(2026.7.26까지 4개 분기) 옆에 '잉여현금흐름 967억 달러'(FY2026)와 '보유 현금 106억 달러'를 같은 모양의 제목으로 나란히 보여, 네 수치가 같은 기간처럼 읽혔다. '보유 현금'은 SEC 태그 CashAndCashEquivalentsAtCarryingValue(현금 및 현금성자산)뿐이고 FY2026 단기투자는 수집되지 않아 빠져 있었는데 제목은 회사가 가진 현금 전체처럼 읽혔다. AVGO도 4개 분기 수치 옆에 FY2025 현금흐름과 부채가 섞였다.
- root_cause: moneyGlance가 각 칸의 기간을 작은 설명 줄에만 적고 제목은 기간과 무관한 고정 문자열이었다. 4개 분기 읽기는 분기 매출·순이익만 있어 현금흐름은 회계연도 기록에서만 나오는데, 블록이 기간이 섞였는지 알지 못했다. 현금 이름은 단기투자 포함 여부와 상관없이 '보유 현금'으로 고정돼 SEC 개념과 이름이 갈렸다.
- fix: src/domain/entity/company-overview.js moneyGlance: 각 칸이 자기 기간(span: '최근 4개 분기' 또는 회계연도 라벨)을 갖고, 블록 안 기간이 둘 이상이면 모든 칸 제목에 기간을 붙인다(한 기간이면 블록 기준 하나). 현금 칸 이름은 cashHeldName 하나가 정한다: 단기투자가 그 해 공시에 있으면 '현금·단기투자', 없으면 '현금 및 현금성자산'(SEC 현금 개념 그대로). 순현금이 없을 때 설명 줄은 같은 현금 금액을 되풀이하지 않고 기간과 장기부채만 적는다.
- violated_rule: 한 블록의 숫자는 기간이 같거나, 다르면 각 숫자가 자기 기간을 이름에 단다. 수치 이름은 원천 개념 그대로 부른다.
- prevention: scripts/unit-cases/x4-hold.mjs가 4개 분기 + FY2026이 섞인 NVDA 모양 입력에서 네 칸 제목이 모두 기간을 달고, 단기투자 없는 현금이 '현금 및 현금성자산'으로 한 번만 나오며, 한 회계연도만 있는 AAPL 모양 입력은 기간 없는 제목을 유지하는지 고정한다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs (unit-cases/x4-hold.mjs); 실데이터 NVDA·AAPL·AVGO·005930.KS 종목 화면 확인(_artifacts/review-v6101/x4-money-probe.mjs)
- files: src/domain/entity/company-overview.js, scripts/unit-cases/x4-hold.mjs

## P3045 - v61.02 - 라우트 청크가 마운트될 때(약 1.8초) 이미 그려진 내용 위로 블록이 끼어들어 첫 화면이 크게 밀림 (2026-12-12)

- symptom/reproduction: 12/11 데이터로 첫 8초 누적 레이아웃 이동(1440/390, 세 번 측정 중간값)이 뉴스 0.735/0.866, 테마와 섹터 0.496/0.917, 매크로 0.343/1.001, 금리와 환율 0.431/0.628, 기술적 분석 0.49/0.53, 스크리너 0.471/0.6, 시장 상태 0.171/0.334, 시장 폭 0.06/0.537, 투자 심리 0.308/0.244, 브리핑 0.214/0.434였다. 청크가 로드되는 동안 페이지가 짧은 껍데기라 데이터 출처 접힘과 면책 줄이 첫 화면 안에 있다가 마운트 때 화면 밖으로 밀려났고(대부분 라우트 점수의 주된 몫), 금리 곡선 카드 위 이야기 줄(107px)·다음 확인 줄·곡선, 테마 요약 머리와 자금 쏠림 표(+547px), 뉴스 머리·사건·AI 읽기, 시장 상태 머리 문장, 스크리너 통과 수 줄과 보류 줄, 브리핑 머리·지수 칩·발표와 결정이 그려진 블록 위에 늦게 생겼다.
- root_cause: 렌더러가 블록을 처음 그릴 때 호스트를 만들어 기존 내용 앞에 끼워 넣었고(insertAdjacentElement, prepend), 정적 셸에는 그 자리가 없었다. 데이터가 늦게 오는 블록(회전 읽기, 세션 장부, 단계 판독 청크)은 첫 호출에서 숨김으로 접혔다가 나중에 다시 펼쳐져 두 번 밀었다. 바닥 접힘은 내용이 비어 있는 동안 첫 화면에 있었다.
- fix: soft-ui.css: 라우트 청크가 로드 중인 동안(router.js data-aio-route-module-state="loading") 데이터 출처 접힘과 면책 줄을 숨겨 마운트 때 제자리에 나타나게 했다. index.html에 정적 호스트를 두고(#fxbond-story, #rates-next-watch, #rates-hub, #themes-rotation, #news-story, #briefing-events, #regime-head-read, #scr-result-held, 통과 수 줄은 조건 블록 맨 앞으로) 빈 동안 측정 높이를 잡는다(v2-market.css, themes-page.css, news-page.css, briefing-report.css, chart-quality.css, v2-screener.css). 데이터가 늦게 오는 블록은 [data-pending]으로 자리를 잡고 렌더러가 데이터를 받은 첫 결정 때 지운다(themes-rotation.js: 회전 읽기가 오기 전에는 숨기지 않음, news.js renderNewsEvents: 장부가 오면, briefing-report.js: 머리·칩·발표 블록, market-story.js paintHeadRead: 종가 기록이 오면). 마운트 때 같은 프레임에 그려지는 AI 읽기는 숨김 속성을 덮을 수 없어(전역 [hidden] !important) 바로 앞 블록의 아래 여백으로 자리를 잡는다. 시장 상태·시장 폭·투자 심리·매크로 영웅 카드는 내용이 빈 동안(:has) 측정 높이를 잡는다. rate-hub.js는 정적 호스트에서도 경매 자료 재그리기를 한 번 연결한다.
- violated_rule: 첫 화면에 그려진 내용은 나중에 오는 블록에 밀리지 않는다: 늦게 오는 블록은 정적 셸에 자리를 갖고, 보여 줄 것이 없을 때만 자리를 내놓는다.
- prevention: _artifacts/review-v6101/x3-css/cls.mjs로 라우트마다 1440·390 각 3회 측정(중간값 표는 보고서). 정적 호스트와 [data-pending] 해제는 렌더러 한 곳씩이다.
- verification/residual: node _artifacts/review-v6101/x3-css/cls.mjs both <route> (라우트별 3회), node scripts/ci-esm-core-unit-check.mjs
- files: index.html, src/ui/styles/soft-ui.css, src/ui/styles/v2-market.css, src/ui/styles/themes-page.css, src/ui/styles/news-page.css, src/ui/styles/briefing-report.css, src/ui/styles/chart-quality.css, src/ui/styles/v2-screener.css, src/ui/components/rate-hub.js, src/ui/components/market-story.js, src/ui/components/themes-rotation.js, src/ui/components/briefing-report.js, src/ui/pages/news.js

## P3044 - v61.02 - 정적 셸의 종목 차트 범례가 캔버스 아래에 있고 여섯 이동평균을 적어 첫 그림과 실제 선이 다름 (2026-12-12)

- symptom/reproduction: index.html은 범례를 캔버스 뒤에 두고 '5·10·20·50·100·200 이동평균'이라 적었다. stock-chart-layers.js는 네 줄(5·20·50·200)을 그리고 범례를 캔버스 위로 옮겨, 첫 그림 뒤 범례가 위로 이동했다.
- root_cause: wave 1이 렌더러만 바꾸고 정적 셸을 그대로 두었다.
- fix: index.html: 범례를 캔버스 앞에, 글자 '5·20·50·200 이동평균', 기호는 aria-hidden, 여백은 아래로.
- violated_rule: 정적 셸은 렌더러가 그릴 구조와 같다.
- prevention: unit-cases/x3-css.mjs가 범례 위치와 글자를 고정한다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs (unit-cases/x3-css.mjs)
- files: index.html, scripts/unit-cases/x3-css.mjs

## P3043 - v61.02 - 휴대폰에서 이어 보기 링크·정렬 머리·칩·입력칸·뉴스 행이 44px 미만이고 문장이 14·12px로 남음 (2026-12-12)

- symptom/reproduction: 390x844 터치에서 44px 미만 대상: 뉴스 13, 포트폴리오 14, 대가 10, 테마 9, 스크리너 9, 재무 공시 8, 개념·분석 6, 산업 지도 6, 브리핑 6, 오늘 4(합 91). 화면 읽기·다리 문장·종목 설명이 터치 읽기 크기(16px) 대신 14·12px였다.
- root_cause: 데스크톱의 촘촘한 높이(32·36px)와 폭(이름 버튼 24px)이 터치에서 다시 정해지지 않았고, 몇 문장 클래스가 --fs-reading 대신 14px를 고정했다.
- fix: responsive.css에 터치 블록 하나: 대상 클래스(flow-next-link, stock-read-point-link, *__name·*__more, scr-sort-btn, 대가·지도 칩, 포트폴리오 입력, 뉴스 링크 등)를 44px 양방향으로(특이도로 이기고 important 없음). 터치 휴대폰에서 문장 클래스는 --fs-reading(16px); 라벨·날짜·기준 줄·표 셀은 12~13px 유지.
- violated_rule: 손가락이 누르는 것은 44x44, 문장은 읽기 크기; 표 숫자와 라벨만 작게.
- prevention: unit-cases/x3-css.mjs가 터치 블록을 고정하고, _artifacts/review-v6101/x3-css/coarse-all.mjs가 라우트별 미달을 잰다(91 → 숨김 1x1 기준 버튼 4건과 aio-term 반올림 1건).
- verification/residual: node scripts/ci-esm-core-unit-check.mjs (unit-cases/x3-css.mjs); node _artifacts/review-v6101/x3-css/coarse-all.mjs phone
- files: src/ui/styles/responsive.css, scripts/unit-cases/x3-css.mjs

## P3042 - v61.02 - 오늘의 빈 '내 종목'이 버튼 폭으로 줄어든 반쪽 알약 상자로 그려지고 시나리오 링크가 문장 끝에 붙음 (2026-12-12)

- symptom/reproduction: 등록한 종목이 없을 때 '내 종목' 칸이 192px 폭에 둥근 위 선(반쪽 알약)으로 그려졌고, '조건별 대응 전체 → 시나리오' 버튼은 조건 문장 끝에 이어 붙어 줄 끝에 떠 있었다.
- root_cause: 카드가 align-items: start인 세로 flex라 빈 블록이 내용 폭으로 줄었고, 상자용 border-radius가 위 구분선에 남았다.
- fix: v2-today.css: #home-my-names는 카드 폭 전체(align-self: stretch), 구분선은 각지게, 빈 상태 문구는 텍스트 열, 추가 버튼은 내용 폭. 시나리오 링크는 문장 아래 자기 줄.
- violated_rule: 카드 안의 부분은 구분선 아래 같은 폭, 상자 안에 또 상자를 그리지 않는다.
- prevention: unit-cases/x3-css.mjs가 두 규칙을 고정한다; 스크린샷 _artifacts/review-v6101/x3-css/c23-*.png(밝은·어두운, 1440·390).
- verification/residual: node scripts/ci-esm-core-unit-check.mjs (unit-cases/x3-css.mjs)
- files: src/ui/styles/v2-today.css, scripts/unit-cases/x3-css.mjs

## P3041 - v61.02 - 브리핑 제목과 본문, 차트 캡션, 재무 공시 제목이 서로 다른 세로선에서 시작하고 긴 설명 문단이 화면 폭 전체로 늘어남 (2026-12-12)

- symptom/reproduction: 500px에서 브리핑 제목은 32px, 본문은 16px에서 시작했다. 하락 막대 캡션과 순위 방법 접힘은 상자 가장자리(16px)에, 재무 공시 h2는 16px, h3는 18px에 섰다. 종목의 계산 방법 문단(.ind-method__text)은 1080px 폭으로 늘어났다.
- root_cause: 브리핑 보고서는 720px 고정 칸에 본문 여백이 없었고 머리(.page-head)만 --page-text-x를 가졌다. 재무 흐름은 padding: 0이 responsive.css 여백을 이겼고 h3는 2px 여백을 따로 가졌다. 문단 폭 상한이 몇 클래스(72ch)에만 있었다.
- fix: briefing-report.css: 보고서는 --page-reading-max 폭에 --page-text-x 여백, 머리 안에서는 --page-text-x를 0으로 두어 제목·본문이 한 세로선, 배경 상자(br-standing)는 칸 가장자리로 펼쳐 글자를 같은 선에 맞춘다. v2-stock.css: 재무 흐름의 h2·h3(유일한 비상자 글자)만 --page-text-x, 카드는 상자 가장자리. chart-quality.css: 하락 막대 캡션과 순위 방법 접힘을 텍스트 열로. ui-states.css: 문단(p·dd 무클래스와 읽기 클래스)은 --page-reading-max, 표·차트·카드 격자는 --page-wide-max(특이도 0이라 자기 폭을 정한 블록은 유지).
- violated_rule: 상자는 상자끼리, 글자는 글자끼리 맞춘다; 문단은 한 측정 폭, 표와 차트는 페이지 폭.
- prevention: unit-cases/x3-css.mjs가 브리핑 칸·문단 상한·재무 제목·캡션 규칙을 고정한다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs (unit-cases/x3-css.mjs); node _artifacts/review-v6101/w9-shell/c11-textcol.mjs mid
- files: src/ui/styles/briefing-report.css, src/ui/styles/v2-stock.css, src/ui/styles/chart-quality.css, src/ui/styles/ui-states.css, src/ui/styles/responsive.css, scripts/unit-cases/x3-css.mjs

## P3040 - v61.02 - 화면이 열린 뒤 늦게 오는 줄과 블록이 위쪽을 밀어 첫 화면 전체가 튐(레이아웃 이동) (2026-12-12)

- symptom/reproduction: 390·1440에서 첫 8초 누적 레이아웃 이동이 개념·분석 0.82, 대가 0.79, 산업 지도 0.56, 시장 상태 0.86, 기술적 분석 0.86, 시장 폭 0.67, 투자 심리 0.71까지 났다. '종가 기록을 불러오는 중입니다.' 머리 줄이 비거나 숨으면서 제목과 그 아래 전부가 18~28px 올라갔고, 리서치 화면은 빈 section의 여백이 페이지 여백과 겹쳐 28~40px 아래에서 시작했다가 올라갔으며, 시장 폭·투자 심리는 이야기 줄이 영웅 카드 위에 끼어들어 70~150px 밀렸다.
- root_cause: 대기 문구를 담은 머리 줄, JS가 나중에 채우는 빈 section, 처음 그릴 때 만들어지는 story-tie 호스트가 최종 크기를 미리 차지하지 않았다.
- fix: soft-ui.css: 대기 문구만 담는 머리 줄(#regime-basis·#charts-basis·#rates-basis·#sentiment-basis)은 한 줄 높이를 유지하고(숨김이면 제목 칸 위 여백), 줄바꿈하지 않는다. v2-research.css: 비어 있는 리서치 section은 한 화면 높이를 잡는다. index.html에 #breadth-story·#sentiment-story 빈 호스트를 영웅 카드 앞에 두고 v2-market.css가 빈 동안 측정 높이를 잡는다. 매크로 제목 칸은 머리 문장과 lede의 측정 높이(113/149px)를, 스크리너 상태 줄은 빈 동안 한 줄을 잡는다.
- violated_rule: 첫 그리기 뒤 도착하는 내용은 자기 자리를 미리 차지한다(A-15).
- prevention: unit-cases/x3-css.mjs가 각 예약 규칙과 정적 호스트 위치를 고정한다. _artifacts/review-v6101/x3-css/cls.mjs가 라우트별 누적 이동을 잰다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs (unit-cases/x3-css.mjs); node _artifacts/review-v6101/x3-css/cls.mjs both (전후 표: cls-before.txt / cls-after.txt)
- files: src/ui/styles/soft-ui.css, src/ui/styles/v2-research.css, src/ui/styles/v2-market.css, src/ui/styles/v2-screener.css, index.html, scripts/unit-cases/x3-css.mjs

## P3039 - v61.02 - CSS 생성 글자(›, →, ×, ⌃, 쉼표, %)와 휴대폰 표의 열 머리 접두어가 화면 낭독기에 기호 이름이나 줄인 말로 읽힘 (2026-12-12)

- symptom/reproduction: 브리핑 확인 목록의 '›', 이어서 보기 행의 '→', 차트 칩의 '×', 스크리너 접힘의 '›'·'⌃'와 쉼표, 재무 범례의 '%'가 낭독되었고, AI 공급망 표(휴대폰)의 '전망 올림·내림 '·'예상 넘음 '·'PER ' 접두어는 열 이름 대신 줄인 말로 읽혔다. ci-generated-content-check가 10건을 보고했고 QA 파이프라인에 등록되지 않아 아무 그룹도 돌리지 않았다.
- root_cause: 장식 기호와 짧은 접두어를 content 문자열로만 그렸고 대체 텍스트 형식(content: x / '')이 없었다. 게이트는 wave 1에서 만들어졌지만 파이프라인 등록이 빠졌다.
- fix: 장식 기호 7곳은 평문 선언 뒤 content: x / ''로 낭독에서 뺐다. 표 접두어 3곳은 보이는 글자는 그대로 두고 대체 텍스트를 attr(data-label)(ai-chain-flow.js가 이미 쓰는 열 이름)로 읽게 했다. 그리지 않는 .kr-screen-card 규칙(index.html 부호 반전 배지, 테두리 묶음, soft-ui.css 선택자)과 게이트 ALLOW 항목을 지웠다. architecture/qa-pipeline.json preflight에 generated-content 게이트를 등록했다.
- violated_rule: CSS content의 글자는 대체 텍스트를 갖는다: 장식은 '' , 뜻이 있으면 실제 이름.
- prevention: scripts/ci-generated-content-check.mjs(preflight 등록)가 대체 텍스트 없는 content를 실패시키고, unit-cases/x3-css.mjs가 0건·ALLOW 0·data-label 대체·파이프라인 등록을 고정한다.
- verification/residual: node scripts/ci-generated-content-check.mjs; node scripts/ci-esm-core-unit-check.mjs (unit-cases/x3-css.mjs); Playwright AX 트리에서 AI 공급망 셀 이름이 '이익 전망 4주(올린·내린 종목) 2 · 4 / 11'로 읽힘(_artifacts/review-v6101/x3-css/alt.mjs)
- files: src/ui/styles/briefing-report.css, src/ui/styles/chart-quality.css, src/ui/styles/fiscal-quality.css, src/ui/styles/themes-page.css, src/ui/styles/v2-screener.css, src/ui/styles/v2-today.css, src/ui/styles/soft-ui.css, index.html, scripts/ci-generated-content-check.mjs, architecture/qa-pipeline.json, scripts/unit-cases/x3-css.mjs

## P3038 - v61.02 - 오늘 첫 화면이 두 번에 걸쳐 밀림(머리 문장 세 번 성장, 반등 단계가 먼저 뜬 뒤 밀려남) (2026-12-12)

- symptom/reproduction: cls.mjs home: 데스크톱 0.28(home-rebound dy=-510 dh=-391), 폰 0.628(home-index-strip dy=114). 머리 문장이 68→142→197px로 세 번 자랐고, 하루 기록(market-day) 전에 그린 면에서 반등 단계가 먼저 보인 뒤 왜 움직였나·자금 쏠림이 위에 끼었다.
- root_cause: 발표·사건·지난 방문 줄이 머리를 그린 뒤 따로 붙었고, 면 전체가 하루 기록이 오기 전에 한 번, 온 뒤 한 번 그려졌다.
- fix: home-face.js: 머리는 발표·사건·지난 방문 줄을 모두 받은 뒤 한 번에 바꾼다(releaseNode/eventNode/sinceNode). 하루 기록이 아직 로딩 중이면 면은 그 로딩이 끝나거나 실패할 때까지 기다리고(sharedArtifactState), 다시 그리기는 coalescedRepaint로 묶는다.
- violated_rule: 첫 화면 블록은 자리를 바꾸며 도착하지 않는다.
- prevention: _artifacts/review-v6101/x3-css/cls.mjs home 측정.
- verification/residual: cls.mjs home: 데스크톱 0.280→0.013, 폰 0.628→0.013.
- files: src/ui/components/home-face.js

## P3037 - v61.02 - 웨이브 1 주석에 릴리스·리뷰 번호가 붙고 정규식·행 읽기 래칫이 늘어남 (2026-12-12)

- symptom/reproduction: ci-patch-comment-ratchet 15개 파일 증가, ci-regex-term-ratchet indicator-face bp 0→1, ci-shared-primitive-ratchet theme-playbook-view 15→16, themes/detail 0→1.
- root_cause: 주석이 이유 대신 v61.02·review C-04 같은 번호를 적었고, 숫자 단어 정규식에 경계 없는 bp가, 테마 표가 행 값을 두 번 읽었다.
- fix: src/ui·src/ai·src/app·js 추가 주석에서 번호를 지우고 이유만 남겼다. indicator-face는 단위 목록 검사(isFigureWord)로 바꿨고, 테마 두 곳은 행 값을 한 번 구조 분해한다.
- violated_rule: 주석은 지금 코드가 하는 일을 말한다. 래칫은 줄이기만 한다.
- prevention: 세 래칫 게이트.
- verification/residual: patch-comment, regex-term, shared-primitive 래칫 OK.
- files: src/ui/components/indicator-face.js, src/ui/components/theme-playbook-view.js, src/ui/pages/themes/detail.js

## P3036 - v61.02 - AI 패널 대화 목록 도우미가 panel.js를 키워 분해 상한을 넘김 (2026-12-12)

- symptom/reproduction: ci-decomposition: src/ui/chat/panel.js 2457 → 2502줄, js/aio-data.js 4034 → 4037줄.
- root_cause: 대화 목록 그리기·질문 말풍선·최근 질문·화면 이름이 panel.js 안에 추가됐고, 뉴스 새로고침 안내가 aio-data.js에 세 줄을 더했다.
- fix: 목록 도우미를 src/ui/chat/thread.js(createThread, recentQuestions, lastQuestionCtx, screenName)로 옮기고 aio-data.js 안내를 한 줄로 묶었다.
- violated_rule: 측정 파일은 기록된 줄 수를 넘지 않는다.
- prevention: architecture/decomposition-hotspots.json 줄 수 래칫, x2-ui 단위 사례 12, w8-chat 사례.
- verification/residual: panel.js 2435줄, aio-data.js 4034줄.
- files: src/ui/chat/thread.js, src/ui/chat/panel.js, js/aio-data.js, scripts/unit-cases/w8-chat.mjs

## P3035 - v61.02 - 매크로 신용 카드의 다음 확인이 bp로 찍히고 판정 이유 문장이 빠짐 (2026-12-12)

- symptom/reproduction: 신용 장의 다음 확인 줄이 소유자 단위(bp)로 표면에 찍혔고, 기록 꼭대기 수준이 왜 중립인지 말하는 creditReading 문장이 카드에 없었다.
- root_cause: 도메인 장(chapter.next)이 bp로 바뀌었는데 카드는 그대로 찍었고, 새 chapter.reading을 그리는 자리가 없었다.
- fix: macro-chapters.js chapterCard가 다음 확인과 reading을 faceCreditTerms로 %p 표면 단위로 찍는다.
- violated_rule: 스프레드는 표면에서 %p, 소유자 문장과 접힘에서 bp.
- prevention: x2-ui 단위 사례 10.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs (x2-ui)
- files: src/ui/components/macro-chapters.js

## P3034 - v61.02 - 메뉴 안내 줄이 ui 모듈에서 localStorage를 직접 열어 구조 계약을 깸 (2026-12-12)

- symptom/reproduction: ci-architecture-contract-check: src/ui/navigation/route-hubs.js violates ui boundary: /localStorage|sessionStorage|indexedDB/.
- root_cause: v61.02 UX-06 첫 방문 안내가 root.localStorage를 직접 읽고 썼다. ui 모듈은 앱 층이 넘겨준 저장소만 쓴다.
- fix: installMenuHints와 installRouteHubTabs가 storage 인자를 받고, bootstrap.js가 window.localStorage를 넘긴다.
- violated_rule: ui 모듈은 브라우저 저장소를 직접 열지 않는다(앱 층이 넘긴다).
- prevention: ci-architecture-contract-check ui 경계.
- verification/residual: node scripts/ci-architecture-contract-check.mjs OK.
- files: src/ui/navigation/route-hubs.js, src/app/bootstrap.js

## P3033 - v61.02 - 시장 상태 지금 보기에서 보이지 않는 이야기·한국 정책 카드 청크가 내려와 부팅 후 지연 예산을 넘음 (2026-12-12)

- symptom/reproduction: ci-boot-interaction-check: post-boot lazy JS 561,414 bytes > 558,000. 시장이 말하는 이야기(market-narratives 13.8KB)와 한국 정책 카드(korea-policy 2.3KB)가 지금 보기에서 받아졌지만 그 블록은 시나리오·한국 보기에만 보인다.
- root_cause: 이야기는 이야기 렌더 뒤 무조건 import됐고, 한국 정책 카드의 '접힘이 열리면' 조건은 접힘이 보기로 바뀐 뒤 늘 참이었다. 요청은 market-regime.js가 오늘에서 받아진다고 했지만 측정상 시장 상태로 바꾼 뒤(2,311ms) 받아졌다.
- fix: market-regime.js whenView(doc, page, views, key, fn): 그 보기가 보이면 바로, 아니면 aio:pageViewChanged로 그 보기에 들어올 때 한 번(키마다 마지막 렌더). 이야기는 VIEWS_OF.story, 한국 정책 카드는 VIEWS_OF.korea.
- violated_rule: 다른 보기의 블록은 그 보기에 들어올 때 받는다(예산을 올리지 않는다).
- prevention: unit-cases/x2-ui.mjs가 whenView의 지연·한 번·최신 렌더를 보고, ci-boot-interaction-check가 예산을 본다.
- verification/residual: ci-boot-interaction-check 561,414 → 544,998 bytes(예산 558,000); 12/11 로컬 #signal에서 지금 보기엔 둘 다 없고 시나리오 보기 진입 시 이야기 4개, 한국 보기 진입 시 정책 칸 2개(Playwright).
- files: src/ui/components/market-regime.js, scripts/unit-cases/x2-ui.mjs

## P3032 - v61.02 - 수치가 단위·이름과 끊기지 않는 규칙이 시장 상태 판에만 있음 (2026-12-12)

- symptom/reproduction: 시장 상태 행만 그림 토큰(faceValueNodes)과 표시 줄(rowMarks)을 썼고, 매크로·투자 심리·시장 폭·종목 행은 'WTI / 81.91달러'처럼 줄이 끊길 수 있었으며 투자 심리의 기준 칩은 행 머리에 붙었다.
- root_cause: 두 규칙이 market-regime.js 안 지역 함수였다.
- fix: indicator-face.js가 faceValueNodes·valueParts·rowMarks를 가지고 indicatorRow가 문자열 값도 토큰으로 그린다(텍스트는 그대로), marks 인자는 값 아래 한 줄. 시장 상태는 parts로, 투자 심리 기준 칩은 marks로 넘긴다.
- violated_rule: 모든 지표 행은 한 규칙: 수치는 단위·날짜·짧은 이름과 한 토큰, 칩은 값 아래 표시 줄.
- prevention: unit-cases/x2-ui.mjs가 문자열 값 토큰화·텍스트 보존·표시 줄·10년물 같은 이름 제외·공유 함수를 본다.
- verification/residual: 12/11 로컬 #signal·#macro·#sentiment·#breadth·#ticker/NVDA 1440·390에서 행 넘침 없음(Playwright).
- files: src/ui/components/indicator-face.js, src/ui/components/market-regime.js, src/ui/components/sentiment-board.js, scripts/unit-cases/x2-ui.mjs

## P3031 - v61.02 - 아무도 읽지 않는 채팅 전역 두 개와 렌더되지 않는 카드의 부호 불일치 토글이 남음 (2026-12-12)

- symptom/reproduction: chat-sessions.js가 window.getChatState를 덮고 window._aioKeepRunningAnswer를 설치했지만 panel.js는 __aioChatSessions.shared를 직접 읽었다. live-quote-sinks.js는 어느 화면도 그리지 않는 .kr-screen-card에 kr-sign-mismatch를 토글했다.
- root_cause: v61.02 B-01에서 panel.js가 공유 대화를 직접 읽게 바뀐 뒤 옛 접착 전역이 남았고, kr-home 퇴역 뒤 카드 토글이 남았다.
- fix: 두 전역 설치와 카드 토글을 지웠다.
- violated_rule: 읽는 곳이 없는 코드는 지운다.
- prevention: unit-cases/x2-ui.mjs가 두 전역과 토글의 부재를 본다.
- verification/residual: ci-ai-intelligence-contract-check P1745 단정과 price-store 기대 기록은 갱신 필요(요청).
- files: src/ui/components/chat-sessions.js, src/ui/components/live-quote-sinks.js, scripts/unit-cases/x2-ui.mjs

## P3030 - v61.02 - 얼굴의 가격 등락률이 화면마다 소수 둘째·첫째 자리로 달리 찍힘 (2026-12-12)

- symptom/reproduction: 오늘 지수 카드 '-2.92%', 한국장 칸 '-5.41%', 섹터 지도 '-1.23%'였는데 같은 등락이 브리핑·시장 상태에서는 '-2.9%'였다.
- root_cause: 등락률을 호출처마다 signedText(x, 2|1, '%')로 썼고, 색은 0.005 기준으로 따로 정해 인쇄된 0.0%와 어긋날 수 있었다.
- fix: 가격 등락은 number.js changeText(한 자리, 0이면 부호 없음)로, 색은 changeDirection으로: home-index-strip, home-face(지수 칸), sector-map, session-lean(선물·유가), breadth-board, briefing-day, market-story, move-news, rotation-block, themes-rotation, ticker-context, korea-participation, stock-chart-compare, ticker-year-line, theme-stage-links, ai-chain-flow, market-regime. 환율 변화는 두 자리 유지(FX_DIGITS).
- violated_rule: 등락률은 한 형식: 부호, CHANGE_DIGITS 자리, %(number.js changeText).
- prevention: unit-cases/x2-ui.mjs가 바꾼 파일에 signedText(…, 1|2, '%')가 남지 않았는지 본다.
- verification/residual: 12/11 로컬 #home 지수 카드 '-2.9%·-3.2%·-4.7%·-3.0%', 한국장 '-5.4%·-3.5%', 원/달러 '-0.40%'(Playwright).
- files: src/ui/components/home-index-strip.js, src/ui/components/home-face.js, src/ui/components/sector-map.js, src/ui/components/session-lean.js, src/ui/components/market-story.js, src/ui/components/market-regime.js, scripts/unit-cases/x2-ui.mjs

## P3029 - v61.02 - 한국 정규장 중 시장 상태 › 한국의 세션 다리가 실시간 코스피 줄 앞에 섬 (2026-12-12)

- symptom/reproduction: 정규장 중 다리(시계·연결 점검)가 머리 바로 뒤에 붙어, korea-participation.js의 실시간 줄(#regime-kr-live)보다 먼저 읽혔다.
- root_cause: market-regime.js가 정규장이면 head.after(box)로 놓아 실시간 줄의 존재를 보지 않았다.
- fix: (doc.getElementById('regime-kr-live') || head).after(box): 실시간 줄이 있으면 그 뒤.
- violated_rule: 정규장 한국 보기는 실시간 수치가 먼저, 시계와 점검은 그 뒤.
- prevention: unit-cases/x2-ui.mjs가 배치 식을 본다.
- verification/residual: 정규장 시간 브라우저 확인은 하지 못했다(12/11 밤 작업).
- files: src/ui/components/market-regime.js, scripts/unit-cases/x2-ui.mjs

## P3028 - v61.02 - 테마 단계 설명의 한 달 부분이 그 테마의 한 달 수치를 읽지 않음 (2026-12-12)

- symptom/reproduction: 테마 카드·테마 상세 머리가 단계 정의만 읽어, 한 달이 지수와 비슷한 '후행 지속'에 '최근 한 달도 뒤처져', 한 달 자체가 내린 '개선 시도'에 '앞섰습니다'라고 썼다.
- root_cause: theme-stage-words.js는 { relative, ret1m }를 받으면 한 달을 읽는데, theme-playbook-view.js와 themes/detail.js가 세 번째 인자를 넘기지 않았다.
- fix: 세 호출 모두 { relative: row.relative, ret1m: row.ret1m }를 넘긴다.
- violated_rule: 문장은 숫자의 함수다: 단계 설명의 한 달 부분은 그 행의 수치를 읽는다.
- prevention: unit-cases/x2-ui.mjs가 세 호출의 인자를 본다(문장 변형 자체는 w2 단위 사례).
- verification/residual: 12/11 로컬 #themes 카드 머리 확인(Playwright).
- files: src/ui/components/theme-playbook-view.js, src/ui/pages/themes/detail.js, scripts/unit-cases/x2-ui.mjs

## P3027 - v61.02 - 뉴스 채널 데이터 문장이 접힘의 실적 줄과 다른 규칙으로 상회·하회를 셈 (2026-12-12)

- symptom/reproduction: 채널 데이터 문장은 매출 상회·EPS 하회 분기를 '하회'로 세고, 접힘 줄은 같은 분기를 두 칸으로만 보여 어느 쪽인지 말하지 않았다.
- root_cause: channel-data.js가 missed()/beat 조건을 따로 써서 셌다. 같은 분기의 한 분류(channel-earnings.js quarterClass)를 읽지 않았다.
- fix: 문장의 집계는 channelEarnings(…).tally를 tallyClause로, 줄은 earningsRowText로 만든다. 섞인 분기는 문장과 줄 모두 '엇갈림'.
- violated_rule: 한 사실은 한 소유자: 채널 실적의 분류와 집계는 news/channel-earnings.js.
- prevention: unit-cases/x2-ui.mjs가 섞인 분기 하나가 '엇갈림 1곳'과 줄의 ', 엇갈림'으로 나오는지 본다.
- verification/residual: 12/11 로컬 #market-news 채널 데이터 문장 '실적은 예상 상회 1곳, 하회 0곳'(Playwright), ci-data-pipeline-contract-check v58.71 채널 블록 단정 유지.
- files: src/ui/components/channel-data.js, scripts/unit-cases/x2-ui.mjs

## P3026 - v61.02 - 자산군 머리의 해석이 사실처럼 쓰이고, 투자 심리 머리가 읽지 않은 '1년 범위 위쪽'을 고정 문장으로 말함 (2026-12-12)

- symptom/reproduction: 금리와 환율 › 자산군 머리가 순위(사실) 뒤에 '돈이 지키는 쪽으로 기울어…'를 앱 판단 표시 없이 붙였다. 투자 심리 온도 머리는 냉각 구간이면 다리 문장이 없을 때 '가격이 1년 범위 위쪽이어도 이어질 수 있습니다'를 범위 위치를 읽지 않고 붙였다.
- root_cause: assetsMeaning이 해석 문장만 돌려주고 APP_READING 표시를 모르고, market-temperature.js에 bridges.js cooling-range와 같은 뜻의 고정 대체 문장이 남아 있었다.
- fix: assetsMeaning은 '앱 판단: …'(value-bands.js APP_READING)으로 돌려준다. 온도 머리의 고정 대체 문장은 지우고 cooling-range 다리만 그 문장을 쓴다.
- violated_rule: 앱의 해석은 APP_READING 표시와 함께, 숫자를 읽지 않은 문장은 얼굴에 두지 않는다.
- prevention: unit-cases/x2-ui.mjs가 assetsMeaning의 표시와 고정 문장 부재를 본다.
- verification/residual: node scripts/ci-narrative-bridges-check.mjs의 v60.86 자산군 머리 단정 유지.
- files: src/ui/components/macro-board.js, src/ui/components/market-temperature.js, scripts/unit-cases/x2-ui.mjs

## P3025 - v61.02 - 얼굴의 신용 스프레드가 화면마다 %·bp·%p 세 단위로 찍힘 (2026-12-12)

- symptom/reproduction: 시장 상태 레이더의 신용 축 근거가 '지금 3.65%'(스프레드 수준을 %로), 시장 상태 이야기 줄은 소유 문장의 bp를 그대로, 매크로 신용 단계 범위 그림의 읽기 이름은 '3.65%'로 읽혔다. 같은 하이일드 추가 금리가 옆 화면에서는 3.65%p였다.
- root_cause: 얼굴 단위 변환이 호출처마다 손으로 쓰였다: regime-radar.js RAW_TEXT.credit이 (v/100).toFixed(2)+'%', market-story.js openingLine이 변환 없이, macro-chapters.js rangeBands가 toFixed(2)+'%'. 금리와 환율 수준 카드의 하이일드 분기는 v58.75에 카드가 빠진 뒤 닿지 않는 코드로 bp 연간 변화를 남겼다.
- fix: 얼굴의 스프레드는 credit-units.js spreadFace/spreadMoveFace(숫자) 또는 face-terms.js faceCreditTerms(소유 문장)만 거친다: 레이더 RAW_TEXT.credit = spreadFace, openingLine과 시장 상태 신용 값은 faceCreditTerms, 신용 단계 범위는 spreadFace. 닿지 않는 하이일드 분기는 지웠다. market-regime.js의 하이일드 얼굴 이름은 HY_SPREAD_FACE를 읽는다.
- violated_rule: 스프레드는 소유 문장에서 bp, 얼굴에서 %p 한 단위다. 수준을 %로 쓰지 않는다(credit-units.js).
- prevention: unit-cases/x2-ui.mjs가 레이더 값, 이야기 줄의 bp→%p, 범위 그림의 spreadFace 사용, 수준 카드에 하이일드 분기가 없음을 본다. src/ui 얼굴에서 포매터 밖 스프레드 출력은 0곳(방법 접힘·안내 규칙표·AI 문맥의 소유 단위 bp 3곳 제외).
- verification/residual: 12/11 로컬 자료로 #signal(1440·390) 레이더 근거 "지금 3.65%p", 신용 행 "하이일드 국채 대비 추가 금리 3.65%p, 12/9", #macro 신용 행 %p 확인(Playwright).
- files: src/ui/components/regime-radar.js, src/ui/components/market-story.js, src/ui/components/market-regime.js, src/ui/components/macro-chapters.js, src/ui/components/macro-board.js, scripts/unit-cases/x2-ui.mjs

## P3024 - v61.02 - AI 해석 맥락의 채널 실적 집계가 확인된 발표 요약이 있는 분기까지 세고 엇갈린 분기를 하회로 셈 (2026-12-12)

- symptom/reproduction: scripts/lib/narrative-context.mjs CHANNEL_DATA는 채널이 전한 분기를 모두 '예상 상회 N곳 · 예상 하회 포함 M곳'으로 셌다. 12/11 뉴스 발표 카드는 같은 문제(코스트코·어도비·룰루레몬이 공시로는 하회)를 channel-earnings.js로 고쳤지만 AI 맥락은 여전히 채널 숫자를 그대로 넘겼다.
- root_cause: AI 맥락 생산자가 채널 분기의 주인 규칙(channelSignalsOwned, channelEarnings)을 쓰지 않고 자체 집계를 했고, event-briefs.json을 읽지 않았다.
- fix: narrative-context.mjs channelData가 eventBriefs를 받아 channelSignalsOwned로 발표 요약이 소유한 분기를 빼고, channelEarnings/tallyClause로 상회·하회·엇갈림·부합을 한 분기 한 번씩 센다(각 묶음 뒤에 종목). 뺀 분기 수는 '발표 요약이 있는 N곳은 그 요약을 따름'으로 적는다. readNarrativeContext는 public-data/event-briefs.json을 읽는다.
- violated_rule: 한 사실 한 주인: 한 분기의 결과는 확인된 발표 요약이 소유하고, 화면과 AI 맥락이 같은 규칙으로 센다.
- prevention: scripts/unit-cases/x1-domain.mjs가 발표 요약이 있는 COST를 빼고 ADBE를 엇갈림으로 세는지 고정한다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs (unit-cases/x1-domain.mjs), node scripts/ci-data-pipeline-contract-check.mjs (v58.71 CHANNEL_DATA)
- files: scripts/lib/narrative-context.mjs, scripts/unit-cases/x1-domain.mjs

## P3023 - v61.02 - 시장 상태 머리 아래 문장이 h2가 이미 말한 판정을 다시 말함 (2026-12-12)

- symptom/reproduction: 시장 상태 h2가 '부담 우세'를 말하는데 바로 아래 하루 이야기 문장은 '신용·추세가 주가를 누르는 쪽이라 판정은 '부담 우세'입니다'로 같은 판정을 되풀이했다.
- root_cause: day-narrative.js changedSaid 하나가 판정 이름까지 붙인 문장만 만들었고, SCREEN_CLAUSES.signal은 그 문장을 그대로 인용했다.
- fix: changedSaid({ named: false })가 이유에서 끝나는 changedReason 절('신용·추세가 주가를 누르는 쪽입니다.')을 만들고, SCREEN_CLAUSES.signal은 changedReason을 인용한다. 판정 이름을 붙인 changed 절은 다른 읽는 곳을 위해 그대로 둔다. 이름 붙은 축이 없으면 changedReason은 아무 말도 하지 않는다.
- violated_rule: 한 화면에서 한 사실은 한 번: 머리가 이름한 판정을 바로 아래 문장이 되풀이하지 않는다.
- prevention: scripts/unit-cases/x1-domain.mjs가 SCREEN_CLAUSES.signal과 시장 상태 문장이 이유에서 끝나는지, changed 절은 판정을 유지하는지 고정한다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs (unit-cases/x1-domain.mjs), node scripts/ci-narrative-bridges-check.mjs
- files: src/domain/market/story/day-narrative.js, scripts/unit-cases/x1-domain.mjs

## P3022 - v61.02 - '다음 확인' 고르는 규칙이 세션 사건·하루 이야기·뉴스 주요에 셋으로 따로 있음 (2026-12-12)

- symptom/reproduction: 같은 원장(market-day.json upcoming)에서 session-events.js nextCheck는 발표 우선, day-narrative.js nextOf는 lead/major만, news-head.js newsNextItem은 lead/major 다음 아무거나를 골라, 12/11 오늘은 12/16 소매판매, 뉴스는 12/14 오라클을 다음 확인으로 말할 수 있었다(review A-07).
- root_cause: wave 1이 schedule.js nextCheckFact를 하나의 선택기로 만들었지만 세 호출처는 각자의 필터를 그대로 두었다.
- fix: session-events.js nextCheck, day-narrative.js nextOf, news-head.js newsNextItem이 schedule.js nextCheckFact에 위임한다(lead/major 먼저, 없으면 발표·결정, 없으면 첫 항목). '다음은'(가장 이른 항목)은 일정 목록의 다른 낱말로 그대로 둔다(review E).
- violated_rule: 한 사실 한 주인: 같은 질문('다음에 무엇을 확인하나')은 한 선택기가 답한다.
- prevention: scripts/unit-cases/x1-domain.mjs가 순위 없는 실적·발표와 major 결정이 섞인 원장에서 네 함수가 같은 항목을 고르는지 고정하고, themes-face-words.mjs 뉴스 주요 고정값을 같은 선택기 결과로 바꿨다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs (unit-cases/x1-domain.mjs, themes-face-words.mjs, session-events.mjs)
- files: src/domain/briefing/session-events.js, src/domain/market/story/day-narrative.js, src/domain/news/news-head.js, scripts/unit-cases/x1-domain.mjs, scripts/unit-cases/themes-face-words.mjs

## P3021 - v61.02 - 신용 판정을 시장 상태 축이 따로 다시 계산하고, 매크로 신용 장은 %p를 직접 쓰며 기록 상단인데 중립인 이유를 말하지 않음 (2026-12-12)

- symptom/reproduction: market-read.js 신용 축은 creditState로 상태를, 자체 분기로 이유 키(credit.level·wide20·ccc·edge…)와 결정 다리를 다시 만들었고, credit-reading.js creditJudgement/creditBasis는 같은 일을 따로 했다. 매크로 신용 장 now/next는 '3.30 → 3.65%p (+35bp)', '4.5%p를 넘거나 … 0.25%p'처럼 주인 텍스트에 면 단위를 섞었고, 하이일드 365bp가 2023년 12월 이후 상위 5%인데 판정 중립인 이유를 장 안에서 말하지 않았다. 범위 그림(macro-chain.js spreadRange)은 수준의 백분위를 따로 계산했다.
- root_cause: 신용 판정의 핵심(상태·원인·근거)이 credit-reading.js 안에 있어 시장 상태 축(부트 집합)이 그것을 불러오지 못했고, 범위 그림과 신용 문장은 같은 백분위를 각자 셌다.
- fix: credit-read.js에 creditJudgementOf(입력→state, cause, basis, hy20Stress)와 creditBasis를 두고, credit-reading.js creditJudgement와 market-read.js 신용 축이 둘 다 그것을 쓴다. 축의 이유 키는 basis 하나에서 고르고(record20→wide20, held20→wide20Held, lowerRated→ccc …) 결정 다리는 cause.primary다. credit-reading.js는 RECORD_FULL_YEAR를 close-series에서 받아 순환을 끊는다. macro-chapters.js credit()의 now/next는 spreadBp/spreadMoveBp(bp, 면은 faceCreditTerms가 %p로 바꿈)이고 reading: creditReading(judgement, { reach })를 싣는다. macro-chain.js spreadRange는 oasLevelRows/oasLevelRecord를 읽어 백분위·시작일·관측 수가 신용 문장과 같다. 신용 문장의 20거래일 선 이름 '진입선'(매매 진입가로 읽히고 instruction-text 검사에 걸림)은 '확대 기준선'으로 바꿨다.
- violated_rule: 한 사실 한 주인: 판정과 그 근거는 한 함수가 정하고 모든 화면이 그것을 읽는다. 스프레드 주인 텍스트는 bp, 면은 %p(credit-units.js).
- prevention: scripts/unit-cases/x1-domain.mjs가 신용 장 now/next 단위, 장의 reading이 creditReading과 같은지, 잘못된 날짜 행이 있는 기록에서 범위 백분위가 oasLevelRecord와 같은지, creditBasis 한 주인, 축 상태와 creditJudgement 일치, CCC 다리만으로 중립인 경우의 basis를 고정한다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs (unit-cases/x1-domain.mjs), node scripts/ci-metric-consistency-check.mjs, node scripts/ci-data-audit-contract-check.mjs, node scripts/ci-sentence-claim-replay-check.mjs
- files: src/domain/market/credit/credit-read.js, src/domain/briefing/credit-reading.js, src/domain/briefing/market-read.js, src/domain/macro/macro-chapters.js, src/domain/macro/macro-chain.js, scripts/unit-cases/x1-domain.mjs, scripts/ci-metric-consistency-check.mjs, scripts/ci-data-audit-contract-check.mjs, scripts/unit-cases/block-windows.mjs

## P3020 - v61.02 - 시장 이야기 다른 시장 줄의 시장 폭 뜻 문장이 비율과 상관없이 '대부분'·'절반 안팎'·'적어'를 고정으로 씀 (2026-12-12)

- symptom/reproduction: cross-market-words.js 시장 폭 문장은 양호면 '대부분 종목이 추세선 위라', 부담이면 '추세선 위 종목이 적어'였다. 양호는 두 비율이 60%만 넘으면 되므로 61%에도 '대부분'이었고, 부담 판정이 이어지는 동안(래치) 비율이 45%로 돌아와도 '적어'였다.
- root_cause: 뜻 문장 표가 (항목, 상태) 키만 보고 고정 문자열을 골랐고, 줄의 수치(50·200일선 위 비율)는 문장에 전달되지 않았다.
- fix: cross-market-words.js breadthMeaning(state, low)가 두 비율 중 낮은 값(시장 폭 규칙이 먼저 읽는 값)을 value-bands SHARE_BANDS로 일부·절반 안팎·대부분·거의 전부로 말하고, 래치로 남은 부담은 '부담 판정이 풀릴 만큼 넓어지지는 않은 상태'로 말한다. cross-market.js breadthSaid가 그 값을 함께 돌려주고 crossMarketRows가 이 문장을 쓴다. 고정 표에는 낱말 없는 대체 문장만 남는다.
- violated_rule: 숫자 옆 낱말은 그 숫자의 함수여야 한다(비율 낱말은 비율에서 고른다, review A-03).
- prevention: scripts/unit-cases/x1-domain.mjs가 부담 20%·45%, 양호 62%·80%의 문장을 고정한다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs (unit-cases/x1-domain.mjs), node scripts/ci-market-story-check.mjs, node scripts/ci-sentence-claim-replay-check.mjs
- files: src/domain/content/cross-market-words.js, src/domain/market/story/cross-market.js, scripts/unit-cases/x1-domain.mjs

## P3019 - v61.02 - 시나리오 전환 카드와 브리핑 확인 문장이 선 아래 값에 '위를 지키는지'를 물음 (2026-12-12)

- symptom/reproduction: 12/10 SOXX 128.74는 50일선 156.23보다 17.6% 아래였는데 시나리오 전환 카드의 확인할 것은 'SOXX가 50일선 위를 지키는지'였고, 러셀 2000(200일선 아래)과 S&P 500(50일선 아래)의 확인 문장도 값과 상관없이 고정 동사(되찾는지/지키는지)를 썼다. 브리핑의 금리·주가 문장도 S&P 500이 50일선 아래인 날 '50일선을 지키는지'를 물을 수 있었다.
- root_cause: scenario-outlook.js의 check 배열과 market-read.js의 rates-up-stocks-down·leadership-break check가 고정 문자열이었고, scenario-outlook은 선 위치를 읽을 값을 받지 못했다(regime 추세 축에 종가·선 값이 없었다).
- fix: market-read.js 추세 축이 lines { spx50, rut200, soxx50 } (종가와 선)를 싣고, scenario-outlook.js 전환 카드는 value-bands lineWatch로 지키는지/되찾는지를 고르며 값이 없으면 그 줄을 묻지 않는다. market-read.js의 S&P 500 50일선·SOXX 50일선 확인도 lineWatch를 쓴다.
- violated_rule: 숫자 옆 낱말은 그 숫자의 함수여야 한다(선 기준 확인 동사는 값의 위치에서 고른다, review A-03).
- prevention: scripts/unit-cases/x1-domain.mjs가 선 아래/위/값 없음 세 경우의 전환 카드 확인 문장과, 현재 public-data에서 브리핑 leadership 확인 동사가 SOXX의 실제 위치를 따르는지 고정한다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs (unit-cases/x1-domain.mjs), node scripts/ci-scenario-guidance-fixture.mjs, node scripts/ci-sentence-claim-replay-check.mjs
- files: src/domain/market/regime/scenario-outlook.js, src/domain/briefing/market-read.js, scripts/unit-cases/x1-domain.mjs

## P3018 - v61.02 - 앱 판단 표지가 두 곳에 따로 있고, 종목 이익 전망 문장의 해석은 표지 없이 사실처럼 찍힘 (2026-12-12)

- symptom/reproduction: credit-reading.js에 APP_JUDGEMENT, value-bands.js에 APP_READING이 같은 '앱 판단' 낱말로 따로 있었다. 종목 개요의 NVDA 이익 전망 줄은 '주가는 고점에서 크게 내렸지만 이익 추정치는 내려가지 않아, 시장이 추정치보다 먼저 이익 감소를 반영하는 쪽입니다'를 수정 건수와 같은 사실 줄에 표지 없이 붙였다.
- root_cause: wave 1이 해석 표지를 두 흐름(신용, 값 낱말)에서 각각 만들었고, stock-earnings-tie.js의 MEANINGS·PRICED_IN_MEANING 문장은 해석인지 방향 재진술인지 구분하는 형이 없었다.
- fix: value-bands.js APP_READING 하나만 남기고 credit-reading.js는 그것을 가져다 쓴다(APP_JUDGEMENT 삭제, 읽는 곳은 단위 사례 하나뿐). stock-earnings-tie.js MEANINGS는 { text, reading } 형으로 바꿔 해석(down|up, up|down)과 모든 priced-in 상태 문장에만 'APP_READING: '을 붙이고, 두 방향을 다시 말할 뿐인 문장(down|down, up|up)은 표지 없이 둔다.
- violated_rule: 한 사실 한 주인: 같은 표지 낱말은 한 곳에서 정의하고, 앱의 해석은 사실 줄에서 표지로 구분한다(review A-05).
- prevention: scripts/unit-cases/x1-domain.mjs가 credit-reading에 두 번째 표지가 없는지와 NVDA 이익 전망 해석 문장이 표지로 시작하는지, 방향 재진술에는 표지가 없는지를 고정한다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs (unit-cases/x1-domain.mjs, stock-r3-faces.mjs, w1-credit.mjs, v60.57 stock-earnings 고정값)
- files: src/domain/content/value-bands.js, src/domain/briefing/credit-reading.js, src/domain/entity/stock-earnings-tie.js, scripts/unit-cases/x1-domain.mjs, scripts/unit-cases/w1-credit.mjs, scripts/unit-cases/stock-r3-faces.mjs, scripts/ci-esm-core-unit-check.mjs

## P3017 - v61.02 - 처음 온 사람이 메뉴 이름만으로 각 화면이 무엇에 답하는지 모름, 폰에서 두 글자 보기 탭이 37px (2026-12-12)

- symptom/reproduction: 메뉴는 '시장과 매크로', '기술적 분석' 같은 이름만 있었다. 390px 터치에서 뉴스·시장 상태의 보기 탭(주요·발표 등)이 37x44px였고 머리 문장(head-lede)이 14px였다.
- root_cause: 메뉴 항목에 화면의 질문을 담는 자리가 없었다. 보기 탭은 높이만 44px 규칙을 받았고, head-lede와 차트 카드 결론은 읽기 글자 토큰(--fs-reading, 터치 폰 16px) 대신 14px로 고정돼 있었다.
- fix: ROUTE_HUBS 각 화면에 한 줄 질문(hint)을 두고 installMenuHints가 메뉴 항목과 아래 탭의 aria-describedby로 항상 연결한다. 첫 방문(localStorage aio_menu_hints_v1 없음)에만 메뉴 이름 아래 보인다. 보기 탭은 터치에서 최소 폭 44px, head-lede와 차트 카드 결론은 --fs-reading.
- violated_rule: 첫 방문자는 모달 없이 메뉴에서 각 화면의 질문을 본다(UX-06); 손가락 대상은 44x44.
- prevention: scripts/unit-cases/w9-shell.mjs가 모든 화면의 한 줄 질문을 고정한다. _artifacts/review-v6101/w9-shell/coarse.mjs가 390px 터치에서 셸 대상 44px 미달 0을 측정한다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs (unit-cases/w9-shell.mjs); node _artifacts/review-v6101/w9-shell/coarse.mjs phone
- files: src/ui/navigation/route-hubs.js, src/ui/styles/soft-ui.css, src/ui/styles/page-views.css, src/ui/styles/responsive.css, scripts/unit-cases/w9-shell.mjs

## P3016 - v61.02 - 화면 제목과 상자 없는 본문 글자의 시작선이 24px 어긋남 (2026-12-12)

- symptom/reproduction: 1440px에서 기술적 분석 제목 글자 x=296인데 '시장 지수' 제목·결론 문장은 272, 스크리너 셋업 제목과 시장 폭 묶음 제목도 272, 재무 공시 본문 전체가 272였다.
- root_cause: 제목은 카드 글자 열(--sx-card-pad-x)에 맞추는 규칙(소유자 11/1, 상자는 상자와, 글자는 글자와)이었지만, 상자를 그리지 않는 구역의 제목·문장은 카드 테두리 선에 붙었다. 글자 열이 이름 있는 토큰이 아니라 각 파일이 따로 정했다.
- fix: layout-primitives.css에 --page-text-x(글자 열), --page-reading-max(읽기 화면 720px), --page-wide-max(표·차트 화면 1400px)를 두고, .page-head와 .page.active가 이를 읽는다. 상자 없는 구역(.briefing-block·.setup-board·.bb-group, sx-card 아님)의 h2·h3·p와 한 단계 아래 묶음의 h3·p가 글자 열에 선다. 재무 공시 구역은 종목 화면과 같이 글자 열 안쪽.
- violated_rule: 화면의 글자는 한 열에서 시작하고, 상자는 상자 선에 맞춘다(소유자 11/1).
- prevention: _artifacts/review-v6101/w9-shell/c11-textcol.mjs가 라우트마다 제목 글자 x와 상자 없는 글자 x를 잰다(1440/500/390). 결과 표는 보고서에.
- verification/residual: node _artifacts/review-v6101/w9-shell/c11-textcol.mjs desktop; node scripts/ci-phone-override-specificity-check.mjs
- files: src/ui/styles/layout-primitives.css, src/ui/styles/soft-ui.css, src/ui/styles/responsive.css

## P3015 - v61.02 - CSS 장식 글자(⌄ › ▲ ▼ → •)를 화면 낭독기가 읽음 (2026-12-12)

- symptom/reproduction: 접힘마다 '아래쪽 꺾쇠', 등락마다 '검은 위쪽 삼각형', 행마다 '오른쪽 화살표'가 읽혔고, 포트폴리오 거래 기록 접힘은 '펼치기/접기'를 상태와 따로 읽었다. 좁은 화면 상단 메뉴 버튼(☰)은 이름이 없었다.
- root_cause: CSS content의 글자는 접근성 트리에 들어간다. 장식 글자에 대체 텍스트 문법이 없었고, 이를 막는 게이트도 없었다.
- fix: 셸 소유 파일(v2-research.css, soft-ui.css, responsive.css, portfolio-page.css, index.html 인라인)의 장식 content에 대체 텍스트 ''를 붙였다(대체 문법 없는 엔진용 선언을 앞에 둠). ▲▼● 규칙은 index.html에서 responsive.css로 옮겼다. ☰ 버튼에 aria-label '메뉴'. scripts/ci-generated-content-check.mjs가 글자 있는 content에 대체 문법이 없으면 실패한다(카드 표 열 이름 attr(data-label)은 값의 이름이라 허용).
- violated_rule: 장식은 보조 기술에 들리지 않고, 뜻이 있는 낱말은 실제 텍스트나 접근 가능한 이름이다.
- prevention: scripts/ci-generated-content-check.mjs(등록 대기), scripts/unit-cases/w9-shell.mjs가 게이트의 판정을 고정한다.
- verification/residual: node scripts/ci-generated-content-check.mjs; node scripts/ci-esm-core-unit-check.mjs (unit-cases/w9-shell.mjs)
- files: scripts/ci-generated-content-check.mjs, src/ui/styles/v2-research.css, src/ui/styles/soft-ui.css, src/ui/styles/responsive.css, src/ui/styles/portfolio-page.css, index.html, scripts/unit-cases/w9-shell.mjs

## P3014 - v61.02 - bp·50일선·%p 같은 용어가 화면 본문에서 풀이 표시 없이 나옴 (2026-12-12)

- symptom/reproduction: 시장 상태 본문의 bp, 50일선, %p와 뉴스 › 발표의 가이던스에 용어 표시(점선)가 없었다. 같은 용어가 접힌 원표에만 표시돼 있었다.
- root_cause: term-marks.js는 화면마다 문서 순서의 첫 등장 하나만 표시했다. 원표·방법·출처 접힘은 읽는 순서로는 뒤지만 문서에서는 앞에 있는 일이 많아, 접힘 안의 첫 등장이 표시를 가져가고 본문은 비었다.
- fix: markTerms가 본문(접힘 밖)의 첫 등장을 먼저 표시한다. 접힘 안의 표시는 본문 몫으로 세지 않고, 본문에 등장이 없을 때만 접힘이 자기 표시를 갖는다. 용어 사전 항목은 이미 있어 js/aio-glossary.js는 바뀌지 않았다(0바이트).
- violated_rule: 전문 용어는 화면 본문의 첫 등장에서 풀이에 닿는다(UX-01, DESIGN 6.2).
- prevention: scripts/unit-cases/w9-shell.mjs가 원표 접힘 뒤 본문 문장의 bp가 표시되는지 고정한다. _artifacts/review-v6101/w9-shell/a11-terms.mjs로 20개 라우트의 표시를 셌다(시장 상태 bp 0/3 → 1/4, 50일선 0/9 → 1/9).
- verification/residual: node scripts/ci-esm-core-unit-check.mjs (unit-cases/w9-shell.mjs, term-marks.mjs); node scripts/ci-screen-structure-check.mjs --face-words
- files: src/ui/components/term-marks.js, scripts/unit-cases/w9-shell.mjs

## P3013 - v61.02 - 주소를 바꿔 오늘로 가면 예전 스크롤 위치가 남음(아래 탭은 맨 위) (2026-12-12)

- symptom/reproduction: 오늘을 1,500px 내려 읽다 다른 화면으로 간 뒤 주소창에 #home을 입력하면 1,500px로 돌아갔다. 아래 탭이나 메뉴로 가면 맨 위에서 시작했다.
- root_cause: scroll-memory.js가 모든 popstate를 '돌아오기'로 셌다. 주소창에서 해시만 바꾼 새 이동도 popstate를 내므로 뒤로 가기처럼 저장 위치를 복원했다.
- fix: 돌아오기는 기록 이동(뒤로/앞으로)만이다. Navigation API가 있으면 navigationType === 'traverse'로, 없으면 라우터가 넣은 기록(state.page)에 도착했는지로 가린다. 타이핑한 주소는 다른 진입과 같이 맨 위에서 시작한다.
- violated_rule: 화면에 들어가는 모든 경로는 한 스크롤 규칙을 따른다: 새 진입은 맨 위, 기록 이동만 복원.
- prevention: scripts/unit-cases/w9-shell.mjs가 state 없는 popstate는 맨 위, state가 있는 뒤로 가기는 복원을 고정한다. _artifacts/review-v6101/w9-shell/c24-trace.mjs로 390px 터치에서 옛 코드 1500 → 새 코드 0을 측정했다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs (unit-cases/w9-shell.mjs); node _artifacts/review-v6101/w9-shell/c24-trace.mjs
- files: src/ui/navigation/scroll-memory.js, scripts/unit-cases/w9-shell.mjs

## P3012 - v61.02 - 종목을 주소로 열거나 뒤로 가면 왼쪽 메뉴 활성 표시가 틀리거나 둘이 켜짐 (2026-12-12)

- symptom/reproduction: #technical로 들어오면 '기술적 분석'과 '종목'이 함께 켜졌고, 스크리너에서 종목을 연 뒤 뒤로 가면 '스크리너'와 '종목'이 함께 켜졌다. showTicker는 메뉴 표시를 모두 지워 종목 화면에서 아무 메뉴도 켜지지 않는 순간이 있었다.
- root_cause: 메뉴 표시를 쓰는 곳이 셋이었다. showPage는 앞 표시 하나만 지우고 눌린 요소(탭바 버튼이나 주소의 첫 [data-arg] 일치)를 그대로 켰고, navigation.js showTicker는 표시를 모두 지웠으며, 정적 메뉴의 data-hub-routes는 퇴역한 technical을 종목에 남겨 ROUTE_HUBS와 달랐다.
- fix: src/ui/navigation/route-hubs.js markMenu가 확정된 라우트를 담은 화면(ROUTE_HUBS) 하나만 켜고 나머지를 모두 지운다(커밋마다). js/aio-core.js showPage는 모듈 전 첫 그리기에서 같은 규칙(data-hub-routes, 전부 지우고 하나)만 쓰고 navEl은 표시에 쓰지 않는다. navigation.js의 지우기를 없앴고 index.html의 technical을 기술적 분석 항목으로 옮겼다.
- violated_rule: 한 상태의 소유자는 하나: 메뉴 활성 표시는 확정된 라우트에서 한 규칙으로 정한다.
- prevention: scripts/unit-cases/w9-shell.mjs가 markMenu의 결과와 정적 메뉴 data-hub-routes = ROUTE_HUBS(별칭 허용)를 고정한다. _artifacts/review-v6101/w9-shell/a14-nav.mjs로 주소 진입·showTicker·뒤로·앞으로를 실제 화면에서 측정했다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs (unit-cases/w9-shell.mjs); node _artifacts/review-v6101/w9-shell/a14-nav.mjs
- files: src/ui/navigation/route-hubs.js, js/aio-core.js, src/app/navigation.js, index.html, scripts/fixtures/navigation/scenarios.mjs, scripts/unit-cases/w9-shell.mjs

## P3011 - v61.02 - 좁은 화면 AI 패널의 닫기 버튼이 약 20px이고 빈 대화 영역이 비어 있음 (2026-12-12)

- symptom/reproduction: 500px 폭(마우스 포인터)에서 AI 패널의 × 닫기가 약 20px로 작았고, 제목 위 여백이 거의 없었으며, 대화가 비어 있을 때 머리와 제안 칩 사이가 큰 빈 영역이었다.
- root_cause: 44px 터치 영역 규칙이 (pointer: coarse)에만 걸려 좁은 창의 마우스 사용자는 받지 못했고, 좁은 화면 머리의 위 여백은 상태 표시줄을 고려하지 않았다. 빈 대화에는 보여 줄 것이 정해져 있지 않았다.
- fix: src/ui/styles/chat-sessions.css 743px 이하에서 닫기를 포인터와 상관없이 44x44로, 머리 위 여백을 max(12px, env(safe-area-inset-top))로 했다. 빈 대화(#ai-panel[data-thread=empty])에서는 이번 방문의 최근 질문(저장을 켠 독자는 저장된 대화의 최근 질문 포함, 최대 3개)을 입력창 바로 위에 보이고, 화면 질문 칩은 전체 폭 44px 행으로 쌓는다.
- violated_rule: 좁은 화면의 손가락 대상은 44px 이상(DESIGN 터치 규칙)은 포인터 종류가 아니라 폭으로 정한다.
- prevention: scripts/unit-cases/w8-chat.mjs가 좁은 화면 규칙의 닫기 44x44, 머리 위 여백, 빈 대화 행 배치를 고정한다. 로컬 서버 Playwright(500x900)에서 닫기 44x44, 제목 위 14px를 측정했다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs (unit-cases/w8-chat.mjs), node scripts/ci-chat-response-layout-browser-check.mjs
- files: src/ui/styles/chat-sessions.css, src/ui/chat/panel.js, scripts/unit-cases/w8-chat.mjs

## P3010 - v61.02 - AI 답이 신용 스프레드·금리 변화를 bp로 말해 화면의 %p와 다름 (2026-12-12)

- symptom/reproduction: 화면 얼굴은 하이일드 스프레드와 금리 변화를 %p로 보여 주는데(예: '하이일드 국채 대비 추가 금리 3.65%p', '+0.35%p'), AI 답은 같은 수치를 '365bp', '+35bp'로 인용했다.
- root_cause: AI 자료 블록과 도구 결과는 본문 단위(bp, credit-units.js SPREAD_OWNER_UNIT)를 쓰고 모델은 그대로 옮겨 적는다. 화면 얼굴은 face-terms.js faceUnits/faceCreditTerms로 %p로 바꾸지만, 답은 얼굴인데도 그 변환을 거치지 않았다.
- fix: 패널이 답을 얼굴로 그릴 때 화면과 같은 얼굴 변환(face-terms.js faceCreditTerms)을 거친다: 스트리밍 미리보기와 완성된 답 모두, 답의 수치 검증(publication.js)이 끝난 뒤에 적용한다. 자료 블록은 본문 단위 bp를 유지해 증거 행·검증과 맞고, 검증기는 이미 %p와 bp를 같은 수치로 본다.
- violated_rule: 얼굴은 %p, 접힘·AI 자료는 bp(DESIGN §6.1-5). AI 답도 얼굴이다.
- prevention: scripts/unit-cases/w8-chat.mjs가 답의 bp 수치가 얼굴 단위로 읽히는지, 패널이 완성된 답과 미리보기 모두 얼굴 변환을 거치는지, %p 수치가 bp 증거와 같은 수치로 검증되는지 고정한다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs (unit-cases/w8-chat.mjs), node scripts/ci-ai-intelligence-contract-check.mjs (stream preview 단언은 실제 faceCreditTerms로 실행)
- files: src/ui/chat/panel.js, scripts/ci-ai-intelligence-contract-check.mjs, scripts/unit-cases/w8-chat.mjs

## P3009 - v61.02 - AI 답 끝 문장은 '웹검색 없이'인데 근거 배지는 'AI 웹검색' (2026-12-12)

- symptom/reproduction: 검색이 제공됐지만 모델이 검색하지 않은 답에서 상태 줄은 '웹검색 없이 앱 자료와 일반 지식으로 답했습니다'였고, 같은 답의 근거 배지에는 'AI 웹검색'이 붙었다. 재시도(검색 없이)로 받은 답도 배지는 'AI 웹검색'이었다.
- root_cause: 상태 줄(searchStatusText)은 실제 검색 횟수·인용으로 판단했지만, 배지(sourceBadge의 aiWeb)는 이 질문에 검색을 제공할지(_uniUseClaudeWebSearch)를 읽었다. 같은 사실을 두 곳이 다른 입력으로 판단했다. 'web' 배지는 패널이 한 번도 채우지 않는 외부 조사 결과를 읽었다.
- fix: src/ai/research/native-search.js searchOutcome({ attached, citationCount, searchCalls })가 '이 답에서 검색이 실행됐는가'와 그 상태 줄을 함께 돌려준다. 패널은 답이 끝날 때 한 번 계산해 상태 줄(_aioSettleWebSearchStatus)과 배지(searched 플래그)와 답 품질 기록(request.searched)에 같은 값을 쓴다. choosing-blocks.js BADGES의 'web'·'aiWeb'을 'searched' 하나로 바꿨다. searchStatusText는 searchOutcome의 문장만 돌려준다.
- violated_rule: 한 사실은 한 주인: 배지와 문장은 같은 플래그에서 나온다.
- prevention: scripts/unit-cases/w8-chat.mjs가 검색 0회·검색과 인용·검색했지만 인용 없음·검색 횟수 모름·재시도(검색 없음) 다섯 경우에서 배지의 '웹검색'과 상태 줄이 같은 판단인지, 제공만 된 검색은 배지를 달지 않는지, 패널이 하나의 결과로 둘을 쓰는지 고정한다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs (unit-cases/w8-chat.mjs), node scripts/ci-ai-intelligence-contract-check.mjs, node scripts/ci-ai-chat-reliability-contract-check.mjs
- files: src/ai/research/native-search.js, src/ai/context/choosing-blocks.js, src/ui/chat/panel.js, src/app/chat-globals.js, scripts/unit-cases/w8-chat.mjs

## P3008 - v61.02 - 다른 화면으로 옮기면 AI 대화가 안내 없이 사라지고 진행 중인 답이 멈춤 (2026-12-12)

- symptom/reproduction: #signal에서 질문한 뒤 답이 오는 도중이나 받은 뒤 #charts로 옮기면 패널의 대화가 사라지거나 다른 화면의 빈 대화로 바뀌었고, 진행 중이던 답은 '중지' 안내 없이 끊겼다. 저장한 대화를 켜 둔 독자는 새로고침 뒤 그 대화가 패널에 다시 보이지 않았다.
- root_cause: 패널(src/ui/chat/panel.js)이 ES 모듈이 된 뒤 대화 상태가 화면별 모듈 지역 맵(getChatState(ctxId))으로 남았다. 저장 대화 접착부(chat-sessions.js)는 window.getChatState를 공유 대화로 바꾸었지만 모듈 안의 호출은 그 전역을 읽지 않아, '한 대화' 규칙과 '진행 중 답 유지' 판단(_aioKeepRunningAnswer)이 실제 앱에서 한 번도 작동하지 않았다. 그 위에 aio:pageShown 수신기와 updateAIPanelContext가 화면 전환마다 진행 중 요청을 'route-changed'/'context-changed'로 조용히 취소하고, 메시지 목록을 새 화면의 상태에서 다시 그렸다. 게이트는 잘라 낸 코드에서 getChatState를 전역으로 덮어써 이 모듈 경계를 가렸다.
- fix: 패널의 대화는 하나다: getChatState()는 저장 대화 접착부의 공유 상태(없으면 패널 자신의 상태 하나)를 돌려준다. 화면 전환 취소 수신기와 'route-changed'·'context-changed' 취소를 지웠다. updateAIPanelContext는 대화를 취소하지도 다시 그리지도 않고, 대화가 바뀐 경우(저장 대화 열기, 새 대화)에만 목록을 다시 그린다(_aioPaintThread, 처음 메시지 비교). 질문 거품은 대화가 다른 화면으로 넘어갈 때 '<화면> 화면에서'를 달고, 질문 메시지는 ctx를 함께 저장한다(다시 연 저장 대화도). 진행 중 질문의 차례는 질문한 화면을 끝까지 유지한다(준비 중 현재 화면으로 바꾸던 줄 삭제). AI 화면이 아닌 곳에서도 대화는 남고 입력만 꺼진다. 대화 크기 한도는 src/ai/session/chat-sessions.js boundThread 하나(6만 자를 넘으면 4만 자까지, 마지막 두 메시지는 유지).
- violated_rule: 한 사실은 한 주인: 패널 대화의 주인은 패널 하나이고, 화면 전환은 대화의 경계가 아니다. 모듈 경계를 넘는 덮어쓰기는 실제 앱 경로로 검증한다.
- prevention: scripts/unit-cases/w8-chat.mjs가 패널의 실제 요청 수명주기와 화면 전환 코드를 저장 대화 접착부의 실제 공유 상태와 함께 돌려, 진행 중 답이 있는 화면 전환 뒤 질문·대기 줄이 남고 요청이 현재 요청인지, 답 뒤 화면 전환이 그려진 목록(배지 포함)을 그대로 두는지, 새 대화가 목록을 비우는지, 대화 한도를 고정한다. ci-ai-chat-reliability-contract-check와 ci-chat-ui-state-browser-check는 화면 전환이 요청을 취소하지 않음을 단언한다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs (unit-cases/w8-chat.mjs), node scripts/ci-ai-chat-reliability-contract-check.mjs, node scripts/ci-chat-ui-state-browser-check.mjs, node scripts/ci-state-machine-regression-check.mjs; 로컬 서버(8797)에서 Playwright로 #signal 질문 → 경로 확인 대기 중 #charts 이동 → 요청 유지·중지 안내 확인
- files: src/ui/chat/panel.js, src/ai/session/chat-sessions.js, src/app/chat-globals.js, src/ui/styles/chat-sessions.css, scripts/unit-cases/w8-chat.mjs, scripts/ci-ai-chat-reliability-contract-check.mjs, scripts/ci-chat-ui-state-browser-check.mjs

## P3007 - v61.02 - 스크리너 첫 화면의 제목 자리가 방법 설명이고 결과는 아래로 밀림, 폰에서 통과 수가 좁은 열에 끼고 칩 순서가 다름 (2026-12-12)

- symptom/reproduction: 1440px에서 큰 머리 문장이 '한 성질에 쏠리지 않게 여섯 가지 점수를 섞어 줄을 세웠습니다.'와 시장 문장이었고, 통과 수는 칩 아래 작은 줄, 첫 결과 행은 y≈651(디스클레이머 띠 포함)이었다. 'Micron Technol…'처럼 이름이 잘렸고, 52주 위치 막대는 둥근 손잡이가 있어 끌 수 있는 슬라이더처럼 보였다. 폰에서는 '332 종목 통과, 자료 부족 93'이 문단 옆 좁은 열에 있었고 '조건 추가' 칩이 맨 앞(데스크톱은 맨 뒤)이었다.
- root_cause: 보기의 머리 문장([data-headline])을 조건 화면의 방법 문장(presetHeadLine)이 차지했고, 통과 수는 조건 블록 끝의 보조 줄이었다. 이름 칸은 한 줄 말줄임, 52주 표시는 14px 원 손잡이였다. 폰 규칙이 조건 블록을 두 열 격자로 바꿔 통과 수를 오른쪽 열에 넣고, 가로 스크롤 칩 줄에서 '조건 추가'를 order:-1로 앞에 뒀다.
- fix: 통과 수가 보기의 머리 문장이 된다: table.js renderResultCount가 '332종목이 조건을 통과했습니다.'를 조건 블록 맨 앞 [data-headline]로 쓰고, 판정 보류 수는 그 아래 작은 줄('자료 부족 93종목은 판정 보류')이다. 방법 문장은 이미 방법을 담은 '순위 계산 기준' 접힘의 첫 카드로 옮겼다(workbench.js). 이름은 티커 아래 두 줄까지 감싸고, 52주 위치는 손잡이 대신 얇은 눈금(2×12px, role=img 라벨 유지)이다. 폰도 데스크톱과 같은 한 열 블록이라 통과 수가 첫 줄이고, 칩은 줄바꿈하며 '조건 추가'가 데스크톱처럼 맨 뒤다.
- violated_rule: 보기의 머리 문장은 그 화면의 답이고, 방법은 접힘에 둔다(접힘은 원자료·방법·출처만). 같은 조작은 폭과 상관없이 같은 순서다.
- prevention: scripts/unit-cases/w7-screener.mjs가 통과 수가 한 문장('N종목이 조건을 통과했습니다.')으로 읽히고 숫자는 개수 칸에만 있으며 방법 문장이 두 번째 머리로 남지 않는지 고정한다. 머리 문장 하나·45자 이하는 ci-screen-structure-check --face-words가 본다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs (unit-cases/w7-screener.mjs), node scripts/ci-screen-structure-check.mjs --routes screener --face-words; 브라우저 확인 첫 행 y 651→538(1440px), 678(390px, 이전 730)
- files: src/ui/pages/screener/table.js, src/ui/pages/screener/workbench.js, src/ui/pages/screener/inspector.js, src/ui/styles/v2-screener.css, scripts/unit-cases/w7-screener.mjs

## P3006 - v61.02 - 스크리너 정렬 버튼 읽기 라벨이 '종목로 정렬'처럼 조사가 틀리고 행 라벨에 영어 'Why'가 섞임 (2026-12-12)

- symptom/reproduction: 화면 읽기 프로그램이 '종목로 정렬', '가격로 정렬'을 읽었고, 결과 행은 'AAPL 선정 행. Enter로 Why 보기'로 읽혔다.
- root_cause: table.js가 정렬 라벨을 `${label}로 정렬` 고정 조사로 만들었고, 행 라벨에 옛 'Why 보기' 문구가 남아 있었다. 받침 판별 함수(korean-particle.js withDirectionParticle)가 있는데 쓰지 않았다.
- fix: 정렬 버튼 라벨을 withDirectionParticle로 만든다('종목으로', '가격으로', '1개월로', '백분위로'). 행 라벨은 'AAPL 선정 행, Enter로 순위 근거 보기'.
- violated_rule: 조사는 받침 판별 함수 하나로 고른다. 읽기 라벨도 한국어 화면 문구다.
- prevention: scripts/unit-cases/w7-screener.mjs가 실제 페이지를 가짜 DOM에 올려 정렬 버튼 라벨에 '종목으로 정렬'·'가격으로 정렬'·'1개월로 정렬'이 있고 행 라벨에 'Why'가 없는지 고정한다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs (unit-cases/w7-screener.mjs)
- files: src/ui/pages/screener/table.js, scripts/unit-cases/w7-screener.mjs

## P3005 - v61.02 - AI 패널을 열거나 폰에서 보면 스크리너 표가 가격·1개월 열을 잃음 (2026-12-12)

- symptom/reproduction: 1440px에서 AI 패널과 인스펙터를 함께 열면 표 폭이 268px로 줄어 종목과 백분위만 보였고 가격·1개월 열은 가로 스크롤 밖으로 밀렸다. 폰(390px)의 기본 보기는 순서·종목·1개월·백분위만 보여 가격이 없었다.
- root_cause: 기본 보기의 열 숨김이 화면 폭(viewport) 미디어 쿼리에 묶여 있었다(1024~1439px에서 3개월, 1024~1279px에서 52주 위치, 743px 이하에서는 가격까지). AI 패널은 화면 폭을 바꾸지 않고 본문을 좁히므로 어떤 규칙도 걸리지 않았고, 인스펙터 열은 폭과 상관없이 360~400px로 고정돼 표가 남은 폭을 받았다.
- fix: src/ui/pages/screener/column-fit.js의 순수 함수 fitColumns가 표가 실제로 가진 폭에서 기본 보기의 열을 고른다: 종목·백분위·가격·1개월·순서·관심이 앞, 나머지는 뒤 열부터 빠진다. table.js가 렌더 때 표 스크롤 영역 폭으로 열을 맞추고, page.js의 ResizeObserver가 맞춘 열 집합이 바뀔 때만 다시 그린다. v2-screener.css의 화면 폭 열 숨김 두 규칙을 지우고, 인스펙터 열은 minmax(380px, 1fr) minmax(0, 400px)로 남은 폭을 나눠 표가 네 핵심 열의 자리를 지키며, 그래도 좁으면(컨테이너 680px 미만) 인스펙터가 표 아래로 간다. 다른 보기(전체·직접 고른 열·트레이더 보기)는 열을 요청한 것이라 그대로 가로 스크롤한다.
- violated_rule: 표가 받은 폭이 열을 정한다. 화면 폭 규칙은 본문을 좁히는 패널을 보지 못한다.
- prevention: scripts/unit-cases/w7-screener.mjs가 fitColumns를 세 폭(720·500·364px)에서 고정한다: 720은 여덟 열 모두, 500은 52주 위치와 3개월이 먼저 빠짐, 364는 종목·가격·1개월·백분위. 옛 코드에는 모듈이 없어 실패한다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs (unit-cases/w7-screener.mjs); 브라우저 확인 1440px AI 패널+인스펙터에서 표 364px, 종목·가격·1개월·백분위 표시
- files: src/ui/pages/screener/column-fit.js, src/ui/pages/screener/table.js, src/ui/pages/screener/page.js, src/ui/styles/v2-screener.css, scripts/unit-cases/w7-screener.mjs

## P3004 - v61.02 - 스크리너 행과 인스펙터가 같은 종목의 순위·주의 신호·자료 비율을 서로 다르게 말함 (2026-12-12)

- symptom/reproduction: 12/10 세션 기준 AAPL은 표에서 시총 순서 1, 백분위 97, 주의 신호 없음이었는데 인스펙터는 '순위 매긴 819종목 중 22위', '주의 신호 2개', '순위에 필요한 값 84% 있음'(툴팁은 '팩터 근거 100%')이라고 했다. 막대 아래 '…점 더함'을 더하면 61.6이 되어 행의 97과 맞지 않았고, 인스펙터 머리에는 백분위가 없어 무엇으로 몇 위인지 알 수 없었다.
- root_cause: 행 칸은 topPickGate가 붙든 행에만 주의 신호 수를 찍고, 인스펙터는 모델 점검 전부와 등록 조건을 따로 세어 같은 이름으로 불렀다. 자료 비율은 인스펙터가 모든 필드의 최신 비율(fieldReadiness 84%)을 '순위에 필요한 값'이라 부르고 툴팁은 혼합 신뢰도(confidence)를 '팩터 근거'라 불러 서로 다른 세 수가 한 뜻처럼 보였다. 순위 줄은 백분위 순 서수를 정렬 기준 없이 썼고, 막대 기여는 가중 평균의 부분인데 '점 더함'으로 점수처럼 읽혔다.
- fix: src/domain/screener/row-record.js가 행 하나의 기록을 만든다: 대표 점수(백분위)와 그 모집단(시장의 순위 매긴 종목 수), 같은 순서의 서수, 주의 신호 수(추세 관문이 붙든 행의 모델 점검 수, 아니면 0), 순위 근거 비율(합성에 쓰인 가중 팩터 비율). 표의 백분위 칸과 인스펙터의 순위 줄·상태 줄·요약 문장이 모두 이 기록을 읽는다. 인스펙터 머리는 '백분위 97 · 미국 819종목 중 22위' 한 줄이 대표 점수이고(A-09), 상태 줄은 '순위 근거 100%' 하나만 말한다. 막대 줄은 비중만 쓰고 기여는 툴팁으로 옮겼으며, 막대 아래 한 줄이 '막대 가중 평균 61.6, 백분위 97은 미국 819종목 사이 자리'로 두 수를 다른 것으로 이름 붙인다. 표의 순서 칸 머리글은 시총 정렬일 때 '시총순'으로 무엇의 순서인지 말한다.
- violated_rule: 한 사실은 한 주인이 갖고 다른 화면은 그것을 읽는다. 순위는 무엇으로 정렬한 몇 번째인지와 비교 집합을 함께 말한다.
- prevention: scripts/unit-cases/w7-screener.mjs가 2026-11-23 고정 행 세 개(MU 붙듦·주의 5, AAPL 붙들지 않음·모델 점검 2, KO 순위 근거 80%)로 실제 페이지를 가짜 DOM에 올려, 표의 백분위 칸과 인스펙터가 같은 주의 신호 수·순위 근거 비율·백분위와 서수를 찍는지 고정한다. 옛 코드에서는 AAPL 칸 0 대 인스펙터 2, '순위에 필요한 값', '순위 매긴'으로 실패한다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs (unit-cases/w7-screener.mjs), node scripts/ci-theme-screener-review-check.mjs, node scripts/ci-screener-rank-redesign-check.mjs
- files: src/domain/screener/row-record.js, src/ui/pages/screener/table.js, src/ui/pages/screener/inspector.js, scripts/unit-cases/w7-screener.mjs

## P3003 - v61.02 - 종목 머리 배치: 폰 핵심 수치 3열 줄바꿈, 버튼이 탭 위, 넓은 화면 오른쪽 빈 공간 (2026-12-12)

- symptom/reproduction: 500px 폰에서 가격 수준 네 칸이 3열로 놓여 '배당'만 둘째 줄에 남았고, '기술적 분석에서 보기·다른 종목' 버튼이 개요·쟁점과 전망·사업 탭보다 위에 있었다. 1440px에서는 종목 머리 글이 ~600px이고 오른쪽 ~450px가 비었다.
- root_cause: .ticker-figs가 내용 폭에 따른 flex 줄바꿈이었고, 폰 허브 줄의 종목 버튼 묶음이 order:-1로 탭 앞에 놓였다. 종목 머리는 넓은 화면 배치 규칙이 없었다.
- fix: company-overview.css: 743px 이하에서 #ticker-hero-valuation .ticker-figs를 2열 grid로. 1279px 이상 개요 보기에서 종목 머리(.mb-4)를 두 열 grid로 하고 1년 종가 선을 오른쪽 열에 둔다(선이 없으면 한 열 그대로, !important 없음). entity-quality.css: 폰 허브 줄의 종목 묶음을 order:1로 탭 아래에.
- violated_rule: 폰 화면의 첫 줄은 그 화면의 탭이고, 같은 묶음의 수치는 빈 칸 없이 같은 열 수로 놓인다.
- prevention: unit-cases/w6-charts-stock.mjs가 세 CSS 규칙을 고정한다. 브라우저 확인은 scratch 탐침(1440·500px)으로 했다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs (unit-cases/w6-charts-stock.mjs)
- files: src/ui/styles/company-overview.css, src/ui/styles/entity-quality.css, scripts/unit-cases/w6-charts-stock.mjs

## P3002 - v61.02 - 고점 두 개가 같은 이름으로 찍힘(종가 고점 $239.24 vs 장중 고점 $243.37) (2026-12-12)

- symptom/reproduction: NVDA 1년 종가 선은 '고점 $239.24'(가장 높은 종가)를 표시하고 바로 아래 '고점 대비 -48.4%'는 $243.37(가장 높은 장중 고가)에서 쟀다. 차트 가격 선·VWAP 앵커·가격 수준표도 '52주 고점'·'20일 고점'으로 어느 고점인지 말하지 않았다.
- root_cause: 고점·저점 이름을 각 파일이 문자열로 적었고, 종가 기준과 장중 기준을 구분하는 규칙이 없었다.
- fix: definitions.js extremeWord({side, basis, span})가 고점·저점 이름 하나를 갖는다('1년 종가 고점', '52주 장중 고점', '20일 장중 저점'). ticker-year-line.js 표시·거리 줄, market-charts.js 숫자 표와 사실 줄, stock-chart-layers.js 가격 선, chart-drawings.js VWAP 앵커, price-levels.js 수준표가 이 함수를 부른다.
- violated_rule: 화면에 찍히는 고점·저점은 종가인지 장중인지와 기간을 함께 말한다.
- prevention: unit-cases/w6-charts-stock.mjs가 extremeWord 출력, 지수 카드 '1년 종가 고점', VWAP 앵커 '52주 장중 고점', 1년 종가 선의 두 이름을 고정한다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs (unit-cases/w6-charts-stock.mjs)
- files: src/domain/technical/definitions.js, src/ui/components/ticker-year-line.js, src/domain/technical/market-charts.js, src/ui/components/stock-chart-layers.js, src/domain/technical/chart-drawings.js, src/domain/technical/price-levels.js, scripts/fixtures/pipeline-semantics/screener.mjs, scripts/unit-cases/w6-charts-stock.mjs

## P3001 - v61.02 - 등락률 표기가 화면마다 다름(▼ 5.46% vs -5.5%) (2026-12-12)

- symptom/reproduction: 종목 머리는 '▼ 5.46%'(화살표가 부호를 대신, 소수 둘째), 차트 카드와 다른 화면은 '-5.5%'로 같은 날 같은 종목을 달리 적었다.
- root_cause: 등락 문자열을 각 파일이 signedText(…, 2, '%')나 화살표로 직접 만들었다. 공유 형식이 없었다.
- fix: number.js에 changeText(부호 항상, 소수 한 자리, %)와 changeDirection(같은 자릿수 기준 방향)을 더했다. entity.js 머리·활동 줄, stock-chart.js 상태 줄, market-candles.js 종가 칩·최근 줄이 이것을 쓴다. 화살표는 부호를 대신하지 않는다.
- violated_rule: 등락률은 한 형식(부호 항상, 소수 한 자리)으로 찍는다.
- prevention: unit-cases/w6-charts-stock.mjs가 changeText·changeDirection 값과, 세 파일에 화살표·2자리 등락 형식이 없는지 고정한다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs (unit-cases/w6-charts-stock.mjs)
- files: src/domain/shared/number.js, src/ui/pages/entity.js, src/ui/components/stock-chart.js, src/ui/components/market-candles.js, scripts/unit-cases/w6-charts-stock.mjs

## P3000 - v61.02 - 종목 1년 종가 선의 낭독 이름이 통화 미확인으로 읽힘 (2026-12-12)

- symptom/reproduction: 종목 머리는 $125.57로 찍혔는데 1년 종가 선의 aria-label은 '125.57, 통화 미확인'이었다.
- root_cause: 1년 종가 선의 금액 함수가 봉 응답의 meta 통화만 읽었고, 그 값이 비면 통화가 없다고 적었다. 머리와 선이 다른 통화 출처를 썼다.
- fix: entity.js tickerCurrency가 종목 화면의 통화 주인이다: 시세 통화 → 라이브 통화 → 시세 봉투 → 요약 시세 → 종가 기록 → 상장 시장 통화(listingCurrency). 머리·활동 줄·1년 종가 선 모두 이 함수를 쓴다.
- violated_rule: 한 화면의 한 사실(통화)은 한 주인이 정한다.
- prevention: unit-cases/w6-charts-stock.mjs가 tickerCurrency의 순서와 상장 시장 대체, 1년 종가 선이 이 함수를 읽는지 고정한다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs (unit-cases/w6-charts-stock.mjs)
- files: src/ui/pages/entity.js, scripts/unit-cases/w6-charts-stock.mjs

## P2999 - v61.02 - 추세 차트 값 축이 눈금 셋 이하로 잘려 고점 근처가 비어 보임 (2026-12-12)

- symptom/reproduction: 종목 1년 종가 선(NVDA, 종가 110~243)의 값 축에 $150·$200 두 눈금만 있어 $239 고점 위가 읽히지 않았다.
- root_cause: trend-chart.js threeTickStep이 눈금을 최대 셋으로 제한했고, 덮는 범위를 넓히는 대신 안쪽 눈금만 골랐다.
- fix: trend-chart.js axisDomain이 3~5개 반올림 눈금(1·2·2.5·5 × 10^k)을 고른다: 먼저 데이터를 둘러싸는 반올림 범위를 채움 비율 AXIS_FILL(0.75) 이상일 때 쓰고, 아니면 여백 범위의 안쪽 눈금, 셋이 안 되면 더 작은 간격으로 내려간다. createTrendChart는 높이에서 최소 간격 22px로 눈금 상한을 계산한다.
- violated_rule: 축 눈금은 공유 함수 하나가 3~5개로 정하고, 양 끝 눈금이 데이터 양 끝에서 한 간격 안에 있다.
- prevention: unit-cases/w6-charts-stock.mjs가 110~243, NVDA 1년, 나스닥 100, 짧은 차트에서 눈금 수와 양 끝 거리를 고정하고, chart-axis-domain.mjs가 채움 비율을 고정한다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs (unit-cases/w6-charts-stock.mjs)
- files: src/ui/components/trend-chart.js, scripts/unit-cases/chart-axis-domain.mjs, scripts/unit-cases/w6-charts-stock.mjs

## P2998 - v61.02 - 이동평균 여섯 줄이 색으로 구분되지 않고 범례가 차트 아래에 있음 (2026-12-12)

- symptom/reproduction: 종목 차트에 5·10·20·50·100·200 여섯 이동평균이 비슷한 밝기의 색과 같은 굵기로 그려져 어느 선이 어느 기간인지 읽히지 않았고, 범례는 차트 아래, '이동평균' 단어는 CSS content로 그려져 화면 낭독기가 두 번 읽었다. 거래량 막대에는 크기를 읽을 눈금이 없었다.
- root_cause: 선 스타일(MA_STYLE)이 색만으로 기간을 구분했고 색은 토큰 없이 각 파일에 있었다. 범례는 캔버스 뒤에 붙었고, 거래량 패널은 축 없이 그려졌다.
- fix: stock-chart-layers.js MA_STYLE을 네 줄(5·20·50·200)로 줄이고 굵기를 1·1.5·2·2.5로 올리며 200일선은 점선으로 한다. 색은 chart-quality.css의 --chart-ma-5/20/50/200 토큰(밝기 단계, 어두운 테마 별도 값, 대비 3.28~14.56)이 갖는다. 범례는 캔버스 위 한 줄(이동평균 견본 네 개, 상승·하락 추세 구간)이고, 거래량 패널은 보이는 범위 최대 거래량에 눈금 하나('거래량 최대 1.2억')를 둔다. CSS content의 '이동평균'을 지우고 구분점은 content: "·" / ""로 낭독에서 뺀다.
- violated_rule: 한 화면의 선은 색 하나에 기대지 않고 밝기·굵기·대시로도 구분하며, 색은 토큰 한 곳이 갖는다.
- prevention: unit-cases/w6-charts-stock.mjs가 MA_STYLE 네 줄·굵기 넷·200 점선, 거래량 눈금 표기, CSS content 단어 없음, 이동평균 색 토큰과 어두운 테마 값을 고정한다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs (unit-cases/w6-charts-stock.mjs)
- files: src/ui/components/stock-chart-layers.js, src/ui/components/stock-chart.js, src/ui/components/market-candles.js, src/ui/styles/chart-quality.css, src/domain/technical/chart-layers.js, scripts/unit-cases/w6-charts-stock.mjs

## P2997 - v61.02 - 차트 판정 단어가 하락 가격 색(파랑)으로 칠해짐 (2026-12-12)

- symptom/reproduction: 기술적 분석 지수 카드의 판정 머리(무효 줄)와 추세 칩, 이동평균 정배열·역배열 칩이 is-tone-up/down과 chart-chip is-up/down으로 칠해져, 가격이 오른 날에도 판정 '부담'이 하락 파랑, '우호'가 상승 빨강으로 보였다.
- root_cause: 도메인(market-charts.js TONE, chart-layers.js 칩, stock-chart-mtf.js TONE)이 판정을 방향 단어 up/down으로 넘겼고, CSS가 그 단어를 가격 방향 색에 연결했다. 판정과 방향이 한 어휘를 공유했다.
- fix: src/domain/technical/verdict-tone.js가 판정 톤 하나(favorable·neutral·burden)를 갖는다: verdictTone(기존 판정)과 sideTone(정배열 쪽). market-charts.js·chart-layers.js·stock-chart-mtf.js의 TONE 표를 지우고 이 함수를 부른다. chart-quality.css는 is-tone-favorable/burden과 chart-chip·chart-read의 is-favorable/is-burden을 성공·경고 글자색으로 칠한다(부담은 주황, 빨강 아님). 방향 색은 거래량 칩(rvol, 봉의 방향)과 가격 변화에만 남는다.
- violated_rule: 판정은 초록·주황·중립, 방향 색(상승 빨강·하락 파랑)은 가격 변화에만 쓴다.
- prevention: unit-cases/w6-charts-stock.mjs가 상승·하락 합성 봉의 지수 카드 톤과 차트 칩 톤이 판정 톤 셋 안에 있는지(rvol만 방향), CSS에 판정 머리 방향 규칙이 없는지 고정한다. ci-chart-layers-fixture.mjs가 칩 톤 집합을 같은 규칙으로 검사한다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs (unit-cases/w6-charts-stock.mjs), node scripts/ci-chart-layers-fixture.mjs
- files: src/domain/technical/verdict-tone.js, src/domain/technical/market-charts.js, src/domain/technical/chart-layers.js, src/ui/components/stock-chart-mtf.js, src/ui/components/market-candles.js, src/ui/styles/chart-quality.css, scripts/ci-chart-layers-fixture.mjs, scripts/unit-cases/w6-charts-stock.mjs

## P2996 - v61.02 - 폰에서 시장 상태 화면 탭이 두 줄(하위 탭 5개, 제목, 보기 3개)로 쌓임 (2026-12-12)

- symptom/reproduction: 390·500px 폭에서 시장 상태는 위에 시장과 매크로 하위 탭 다섯 개, 그 아래 제목 '시장 상태', 다시 그 아래 '지금 / 시나리오와 전망 / 한국' 보기 탭이 각각 한 줄씩 쌓여 첫 화면의 판정이 약 44px 아래로 밀렸다.
- root_cause: 보기 탭(.page-views)이 제목 머리(.page-head) 다음 블록으로 놓여 폭과 관계없이 제목 아래 자기 줄을 차지했다.
- fix: 743px 이하에서 #page-signal을 두 열 격자로 두고 보기 탭을 제목 줄 오른쪽에 놓았다(제목 열이 먼저 줄고, 넘치면 탭 줄 안에서 가로 스크롤). 탭 줄의 화면 폭 배경 띠가 제목을 덮지 않도록 제목을 그 위에 그린다. 고정(sticky) 동작은 그대로다.
- violated_rule: 폰 첫 화면에는 탭 줄을 하나만 쌓는다.
- prevention: scripts/unit-cases/w5-regime-ui.mjs가 page-views.css의 폰 규칙을 확인한다. 하위 탭과 보기를 한 줄로 합치는 구조 변경(route-hubs.js viewTabs)은 요청으로 남긴다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs (unit-cases/w5-regime-ui.mjs); node scripts/ci-responsive-browser-check.mjs PASS(20 routes × 4 viewports); 390px 밝은/어두운 테마와 스크롤 230·600px 스크린샷에서 제목과 탭이 한 줄, 고정 탭 유지.
- files: src/ui/styles/page-views.css, scripts/unit-cases/w5-regime-ui.mjs

## P2995 - v61.02 - 시장 화면 스타일의 장식 글리프(⌄ ⌃ ·)와 그려진 '닫기'가 화면 낭독기에 읽힘 (2026-12-12)

- symptom/reproduction: regime-quality.css의 접힘 표시 '⌄'·'⌃', 사실 사이 '·', 상세 패널 닫기 버튼의 '닫기'와 v2-market.css 심리 카드의 '⌄'·'⌃'가 CSS content 글자로 접근성 트리에 들어가 접힘마다 읽혔다.
- root_cause: 생성 콘텐츠의 대체 텍스트 문법(content: x / '')을 쓰지 않아 장식 글자가 이름으로 노출됐다. 닫기 버튼은 aria-label('테마 상세 닫기')이 이름인데도 그린 글자가 따로 남아 있었다.
- fix: 다섯 규칙 모두 평범한 선언 뒤에 같은 글자의 빈 대체 텍스트 선언(content: '⌄' / '')을 두었다. 닫기 버튼의 이름은 aria-label 그대로이고, 그린 '닫기'는 빈 대체 텍스트다.
- violated_rule: 장식은 접근성 이름에 들어가지 않는다. 뜻이 있는 말은 실제 글자나 접근 이름으로 둔다.
- prevention: scripts/unit-cases/w5-regime-ui.mjs가 두 파일의 장식 글자 선언에 빈 대체 텍스트가 있는지 확인한다. 전 스타일 검사는 scripts/ci-generated-content-check.mjs(w9-shell)가 맡는다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs (unit-cases/w5-regime-ui.mjs); node scripts/ci-generated-content-check.mjs가 regime-quality.css·v2-market.css에서 위반 0건.
- files: src/ui/styles/regime-quality.css, src/ui/styles/v2-market.css, scripts/unit-cases/w5-regime-ui.mjs

## P2994 - v61.02 - 지표 행의 값이 단위·이름 사이에서 줄바뀜하고, 다음 상태까지 거리가 값에 붙어 읽히며, 시장 폭 칩만 라벨 아래로 떨어짐 (2026-12-12)

- symptom/reproduction: 12/11 시장 상태에서 '하이일드 국채 대비 추가 금리 3.65%p, / 12/9', '50일선 위 종목 43%, 200일선 위 종목 / 54%'처럼 값이 중간에서 줄바뀜했다. 값과 거리는 별도 요소였지만 사이 구분이 CSS ' · '뿐이라 읽기 글자는 '54%3%p 더 내리면 부담', '4.93%0.18%p 더 내리면 양호'로 붙었다. 시장 폭은 판정 글자('중립 · 빠르게 악화')가 길어 변화 칩이 176px 머리 열에서 아래 줄로 떨어졌다.
- root_cause: faceValue가 값을 한 문자열로 이어 붙여 줄바꿈 단위가 없었고, 거리(.ind-row__dist)는 ::before의 ' · '로만 값과 나뉘었다. 변화 칩과 관측일 칩을 제목·판정 칩과 같은 머리(.ind-row__head)에 넣어 머리 폭이 판정 글자 길이에 따라 넘쳤다.
- fix: market-regime.js faceParts가 값을 {이름, 값} 쌍으로 돌려주고 faceValueNodes가 쌍마다 줄바꿈 없는 토큰(.ind-row__fig)을 만든다: 10자 이하 이름은 값과 한 토큰, 긴 이름은 마지막 낱말만 값과 함께(값의 단위와 날짜 포함). 읽기 글자는 그대로다. 거리는 값 아래 자기 줄(display:block, CSS 점 삭제). 머리에는 제목과 판정 칩만 두고, 관측일·변화 칩은 값 아래 표시 줄(rowMarks) 하나에 둔다.
- violated_rule: 숫자와 단위, 숫자와 짧은 이름은 한 덩어리로 줄바뀜하지 않는다. 화면에서 나뉜 두 사실은 읽기 글자에서도 나뉜다. 칩 배치 규칙은 하나다.
- prevention: scripts/unit-cases/w5-regime-ui.mjs가 토큰 분할·읽기 글자 보존·nowrap 규칙·거리 줄·표시 줄 사용을 확인한다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs (unit-cases/w5-regime-ui.mjs); node scripts/ci-responsive-browser-check.mjs PASS; #signal 1440·390 스크린샷에서 여섯 행 모두 머리 한 줄, 값 innerText가 '…54%\n3%p 더 내리면 부담'.
- files: src/ui/components/market-regime.js, src/ui/styles/regime-quality.css, src/ui/styles/v2-market.css, scripts/unit-cases/w5-regime-ui.mjs

## P2993 - v61.02 - 반등 단계 막대가 상승분 반납·반등 실패 뒤에도 충족 단계를 초록으로 그림 (2026-12-12)

- symptom/reproduction: 12/10 종가로 반등 단계 머리는 '반등 단계 3/6: 확인 상승일(상승분 반납)'인데, 막대의 하락·랠리 시도·확인 상승일 세 칸이 모두 초록이었다. 실패한 반등도 같은 초록으로 그려질 수 있었다.
- root_cause: 막대 색이 단계마다 data-met 하나만 읽었다(v2-market.css .rebound-track__stage[data-met="true"]). 사다리의 반납(rally-stages.js eroded)과 추적의 실패(rebound-track.js fail.met)는 머리 문장에만 들어가고 막대에는 전달되지 않았다.
- fix: regime-tones.js stageTones가 단계마다 톤을 정한다: 유지되는 반등의 충족 단계는 met(초록), 반납·실패 상태의 충족 단계는 held(중립 잉크), 무너진 단계는 broke(주황)에 '상승분 반납' 또는 '실패' 글자를 이름 아래에 붙인다. 실패해 하락으로 돌아간 사다리는 랠리 시도를 실패 단계로 본다. rebound-track.js는 추적의 fail.met를 막대에 넘기고, CSS는 data-tone만 읽는다.
- violated_rule: 같은 상태를 말하는 머리 문장과 그림은 같은 읽기에서 나온다. 색만으로 상태를 말하지 않고 글자를 함께 둔다.
- prevention: scripts/unit-cases/w5-regime-ui.mjs가 유지·반납·실패·실패 후 하락의 네 사다리에서 톤과 글자를 확인하고, CSS가 data-met로 초록을 칠하지 않는지 본다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs (unit-cases/w5-regime-ui.mjs); 12/10 사다리(eroded=true)로 #signal 막대 스크린샷(1440 어두움, 390 밝음). 대비: '상승분 반납' 글자 5.64:1(밝음)·11.36:1(어두움), held 막대 3.17:1·4.93:1(비글자).
- files: src/ui/components/regime-tones.js, src/ui/components/rebound-track.js, src/ui/styles/v2-market.css, scripts/unit-cases/w5-regime-ui.mjs

## P2992 - v61.02 - 시장 상태 지표의 5거래일 변화 칩이 예전 상태를 화살표와 함께 보여 거꾸로 읽힘 (2026-12-12)

- symptom/reproduction: 12/11 시장 상태 › 지금에서 금리 행에 '↑ 12/3 부담'이 초록, 시장 폭 행에 '↓ 12/3 양호'가 주황으로 붙었다. 칩이 지금 상태가 아니라 5거래일 전 상태를 화살표 옆에 써서 '부담으로 올라갔다', '양호로 내려갔다'로 읽혔다.
- root_cause: markChanges가 칩 글자를 `${up ? '↑' : '↓'} ${then} ${axis.stateLabel}`(예전 상태)로 만들고, 색을 화살표 방향(is-up/is-down)에만 맡겼다. 확인 불가로 바뀐 칩은 순위가 없어 중립으로 셈해 '↓'와 주황이 붙었다.
- fix: regime-tones.js stateChangeChip 하나가 칩을 만든다: 글자는 '12/3 부담 → 지금 중립'처럼 예전과 지금을 함께, 색(is-better/is-worse/is-neutral)은 지금 상태가 예전보다 나은지로 정하고, 확인 불가가 끼면 중립. 화살표 방향 칩은 지웠다. 칩은 행 머리가 아닌 값 아래 표시 줄(rowMarks)에 놓인다.
- violated_rule: 판정의 변화는 글자로 예전과 지금을 함께 말하고, 색은 좋아짐/나빠짐에만 쓴다. 화살표 하나로 방향을 말하지 않는다.
- prevention: scripts/unit-cases/w5-regime-ui.mjs가 네 상태의 16쌍 전부에서 글자·색·화살표 없음을 확인하고, market-regime.js가 stateChangeChip을 쓰는지 본다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs (unit-cases/w5-regime-ui.mjs); 12/11 로컬 자료로 #signal 1440·390 밝은/어두운 테마 스크린샷 확인. 대비: 초록 5.36:1·주황 5.17:1·보조 5.33:1(밝음), 8.27·10.13·8.11:1(어두움), 칩 배경 기준.
- files: src/ui/components/regime-tones.js, src/ui/components/market-regime.js, src/ui/styles/regime-quality.css, scripts/unit-cases/w5-regime-ui.mjs

## P2991 - v61.02 - 오늘 지수 카드가 불러오는 중·종가·5분봉 상태마다 높이가 달라 첫 그리기 뒤 밀림 (2026-12-12)

- symptom/reproduction: 첫 그리기의 빈 카드(56px)가 종가 대체 카드(높이 auto, 최소 64px)로, 다시 5분봉 카드(56px)로 바뀌며 아래 내용이 오르내렸다.
- root_cause: 영웅 영역의 plot 높이 규칙이 .home-index-plot에만 걸리고 .home-index-fallback은 height:auto; min-height:64px로 남았다.
- fix: v2-today.css: 영웅 영역의 plot은 모든 상태에서 56px 고정(min-height 0, overflow hidden).
- violated_rule: 자리 표시는 최종과 같은 크기로 첫 그리기부터 자리를 잡는다.
- prevention: 같은 선택자 한 줄에 두 상태를 묶어 둠. 브라우저 측정은 리드의 화면 QA.
- verification/residual: CSS 규칙 확인; 레이아웃 이동 측정은 실행하지 않음.
- files: src/ui/styles/v2-today.css

## P2990 - v61.02 - 폰 오늘 첫 화면에 그날 가장 큰 움직임(12/11 코스피 -5.36%)이 없고 선물 줄이 세로로 길게 쌓임 (2026-12-12)

- symptom/reproduction: 오늘 머리는 12/10 미국장을 말하고, 그 뒤 닫힌 12/11 코스피 -5.36%는 네 블록 아래 한국장에만 있었다. 폰에서는 선물·금리 칩이 한 줄에 하나씩 이름 위 값으로 쌓였다.
- root_cause: 머리는 미국 세션 하나만 읽었고, 원장(market-day.json)의 순위가 머리 세션 뒤의 움직임을 첫 화면에 올리는 자리가 없었다. 폰 CSS는 영웅 영역의 flex 규칙(ID 셋)이 2열 grid 규칙(ID 둘)을 이겨, 이름에 flex-basis 100%가 걸린 칩이 한 줄씩 쌓였다.
- fix: home-latest-move.js latestMoveSaid가 원장의 price 사실 가운데 머리 세션 뒤에 닫힌 lead·major 항목을 materiality 순으로 하나 골라 '이후 가장 큰 움직임: 12/11 코스피 -5.36%'로 머리 바로 아래 둔다(한국 지수면 한국장 블록으로 이동하는 버튼). 폰의 선물·금리 칩은 영웅 범위에서 2열 촘촘한 줄(이름·값·변화 한 줄)이고, 기준 캡션과 판정 태그는 두 칸을 차지한다.
- violated_rule: 머리 세션 뒤에 더 큰 움직임이 있으면 첫 화면에 한 줄, 그 순위는 원장이 정한다.
- prevention: unit-cases/w4-home-korea.mjs가 12/10 머리 아래 12/11 코스피 줄과 순위 없는 날 줄 없음을 고정한다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs — v61.02 latest-move 케이스; 폰 폭 화면 확인은 리드의 브라우저 QA.
- files: src/domain/market/day/home-latest-move.js, src/ui/components/home-face.js, src/ui/styles/v2-today.css, scripts/unit-cases/w4-home-korea.mjs

## P2989 - v61.02 - 오늘 반도체 카드 글자는 SOX인데 읽기 라벨·값은 SOXX 128.74 (2026-12-12)

- symptom/reproduction: 닫힌 세션의 반도체 카드가 'SOX -4.69%'를 찍으면서 화면 읽기 라벨은 '반도체 SOXX, 12/10 종가 128.74, 전일 종가 대비 -4.69%'로 두 상품을 한 문장에 섞었고, 축의 마지막 값도 SOXX 가격이었다. 점검 줄은 '반도체 ETF -5.0%'로 상품 이름이 없었다.
- root_cause: 카드가 닫힌 세션에서 변화만 지수 종가로 바꾸고, 값·축·aria-label은 ETF 5분봉 모델 그대로 썼다.
- fix: home-index-strip.js: 지수 종가로 찍히는 카드는 값(축의 마지막 값)이 그 지수 종가이고, ETF 고저 값은 비우며, aria-label이 '필라델피아 반도체 지수(SOX), 12/10 종가 8,794.94, 전일 종가 대비 -4.69%. 장중 흐름은 SOXX 5분봉'으로 같은 상품을 말한다. session-bridge.js 점검 줄은 '반도체 ETF(SOXX)'.
- violated_rule: 카드에 보이는 심볼, 값, 읽기 라벨은 같은 상품이다. 반도체 숫자는 상품(SOX 지수, SOXX ETF, 반도체 테마 중간값)을 이름으로 붙인다.
- prevention: unit-cases/w4-home-korea.mjs가 fake DOM으로 카드 aria-label과 값을 고정한다(home-index-strip.js indexCard).
- verification/residual: node scripts/ci-esm-core-unit-check.mjs — v61.02 semis card 케이스.
- files: src/ui/components/home-index-strip.js, src/domain/market/session/session-bridge.js, scripts/unit-cases/w4-home-korea.mjs

## P2988 - v61.02 - '다음 확인' 날짜가 화면마다 다른 규칙으로 골라짐 (2026-12-12)

- symptom/reproduction: 같은 아침 오늘은 '다음 확인: 12/16 소매판매', 뉴스는 '다음 확인은 12/15(화) 아침 오라클 실적', 오늘 머리는 순위 항목이 있으면 또 다른 항목을 가리켰다.
- root_cause: 같은 이름표에 세 개의 선택 함수가 있었다: day-narrative.js nextOf(lead·major만), session-events.js nextCheck(발표 우선), news-head.js newsNextItem(순위 우선, 없으면 아무 항목). 오늘 머리는 nextOf를 먼저 쓰고 없을 때 nextCheck로 넘어갔다.
- fix: schedule.js nextCheckFact 하나가 '다음 확인' 항목을 고른다: 세션 뒤, 아직 지나지 않은 upcoming 항목을 날짜순으로, 첫 lead·major 항목, 없으면 첫 발표·결정, 없으면 첫 항목. 오늘 머리 포인터와 일정 블록의 '머리가 이미 말함' 판정은 이 하나를 읽고, 늦게 붙던 두 번째 포인터(home-headline__check)는 지웠다. 일정 블록의 갈림 문장은 그 항목의 것일 때만 나온다. '다음은'(가장 이른 항목)은 일정 목록의 다른 이름표로 그대로 둔다.
- violated_rule: 같은 이름표는 한 선택 함수에서 나온다.
- prevention: unit-cases/w4-home-korea.mjs가 순위 없음·순위 있음·세션 당일 항목 세 경우를 고정한다. session-events.js nextCheck, day-narrative.js nextOf(nextFact), news-head.js newsNextItem은 nextCheckFact를 부르도록 각 담당에게 요청함.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs (v61.02 next-check 케이스). 12/11 데이터: 12/16 소매판매.
- files: src/domain/briefing/schedule.js, src/ui/components/home-face.js, scripts/unit-cases/w4-home-korea.mjs

## P2987 - v61.02 - 시장 상태 › 한국이 장중에도 지난 종가로 시작하고, 원/달러 점검 줄이 기준 없이 다른 값을 씀 (2026-12-12)

- symptom/reproduction: 12/11 10:00 KST(코스피 장중 -4%)에 한국 화면 머리가 '12/10 코스피가 올랐고, 코스닥도 올랐습니다'로 시작했고, 순서 줄은 이미 열린 12/11 장을 두고 '아직 한국 장에 반영되지 않았습니다. 12/11(금) 한국장이 이 하락 뒤 처음 열립니다'라고 했다. 원인 점검 줄의 원/달러 '(+0.1%)'·'(+0.79%)'는 시각도 기준도 없이 셀의 '08:00 기준 대비 -0.32%' 옆에 놓였고, 반도체 ETF 값은 어떤 상품인지 이름이 없었다.
- root_cause: 한국 읽기(korea-session-read.js)가 종가 기록(history)만 받아 장중 시세를 몰랐다. 대기 줄은 '미국장 날짜 ≥ 최신 코스피 종가 날짜'만 보고 다음 한국장을 '처음 열림'으로 말했다. 점검 줄(session-bridge.js koreaLinks)은 환율 변화에 기준(관측 시각, 08:00 컷)을 붙이지 않았다.
- fix: korea-live.js koreaLiveSaid가(한국 화면에서만 로드) 장중 시세(daily-loop.js koreaQuoteChip, 기록의 마지막 종가보다 뒤인 시세만)를 '12/11 10:01 기준 한국장 진행 중, 코스피 -3.25%, 코스닥 -1.96%'로 말하고, korea-participation.js가 이 줄(#regime-kr-live)을 한국 카드 제목 바로 아래, 지난 종가 머리 위에 둔다. 대기 줄은 그 장이 거래 중이면 '12/10 미국 반도체(SOX) -4.7% 뒤 첫 한국장인 12/11(금) 장이 지금 진행 중입니다.' 한 문장이 된다. 15:30 이후 종가 게시 전에는 '마감 직후(종가 집계 전)'. 점검 줄 원/달러는 '(10:21 관측, 08:00 기준 대비 +0.12%)'로 셀과 같은 소수 둘째 자리, 반도체는 '반도체 ETF(SOXX)', 큰 폭 문장의 원/달러는 '(08:00 기준 하루)'. 다리 칸(session-lean.js bridgeCells)의 원/달러는 스냅숏과 페이지 실시간 시세 가운데 더 새로운 하나를 읽어, 위 원/달러 카드와 같은 시세를 찍는다.
- violated_rule: 한 화면에는 기준 시각이 하나이고, 다른 기준의 값은 그 기준을 값 옆에 붙인다. 열려 있는 장이 있으면 그 장과 시각이 먼저, 지난 종가가 뒤.
- prevention: scripts/unit-cases/w4-home-korea.mjs가 장중·종가 집계 전·이미 닫힌 시세 세 경우와 점검 줄 문자열을 고정한다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs (unit-cases/w4-home-korea.mjs v61.02 케이스), 12/11 01:21Z 커밋 데이터 재생: LIVE '12/11 10:01 기준 한국장 진행 중, 코스피 -3.25%, 코스닥 -1.96%'.
- files: src/domain/market/korea/korea-live.js, src/domain/market/korea/korea-session-link.js, src/domain/market/korea/korea-session-read.js, src/domain/content/korea-link-words.js, src/ui/components/korea-participation.js, src/domain/market/session/session-bridge.js, scripts/unit-cases/w4-home-korea.mjs, src/ui/components/session-lean.js

## P2986 - v61.02 - 브리핑 섹터와 자산의 자산 줄이 세션의 원장 값이 있는데도 더 오래된 종가로 그 자산을 찍음('금(12/9) +0.1%' 옆 12/10 원장 금 -2.5%) (2026-12-12)

- symptom/reproduction: 12/11 아침 브리핑 자산 줄이 12/10 미국 정규장 줄에 '금(12/9) +0.1%'를 찍었는데, 같은 시각 하루 원장(market-day)은 12/10 금 -2.5%를 갖고 있었다. 날짜 표기는 붙었지만 세션의 움직임 자리를 지난 세션 값이 차지했다.
- root_cause: 자산 줄(briefing-read.js movesLine/movesStripItems)은 해석 읽기(market-read.js moves)의 행을 그대로 썼다. 그 행은 history의 마지막 변화 종가에서 날짜를 받아, 선물·금 종가가 history에 늦게 들어오면 이전 세션 값이 남았다. 원장은 같은 세션의 값을 먼저 갖는데 줄은 원장을 보지 않았다.
- fix: briefing-read.js ledgerSessionMoves: 줄의 세션(첫 행 S&P 500의 날짜)보다 오래된 행은 원장에 그 자산·그 세션의 종가 기준 값(basis가 live가 아닌 price 사실)이 있으면 그 값과 날짜로 바꾼다. 더 늦은 기준(한국 세션, koreaAssetMove의 '장중 HH:MM'·'M/D 종가')이나 원장 값이 없는 행은 자기 날짜를 계속 이름에 붙인다.
- violated_rule: 한 줄의 각 값은 자기 기준 날짜·시각을 달고, 세션 값이 있는 곳에서 지난 종가가 세션의 움직임을 대신하지 않는다.
- prevention: scripts/unit-cases/w3-briefing-news.mjs가 12/9 금·12/11 코스피·원장 없는 12/9 WTI를 넣어 금만 원장 12/10 값으로 바뀌고 나머지는 자기 날짜를 띠에 이름 붙이는지 확인한다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs (unit-cases/w3-briefing-news.mjs). 12/11 21시대 실자료: 띠 'S&P 500 -2.9%, 나스닥 종합 -3.0%, WTI -0.1%, 금 -1.5%, 코스피(12/11) -5.4%' — 금은 원장 12/10 -1.47%와 같고, 한국 세션 값은 날짜를 단다.
- files: src/ui/components/briefing-read.js, scripts/unit-cases/w3-briefing-news.mjs

## P2985 - v61.02 - '뉴스는 서버가 N분 전에 모은 최신본입니다' 토스트가 화면 이동마다 떠 데스크톱 지수 칩과 폰 '한국장' 제목을 가림 (2026-12-12)

- symptom/reproduction: 리뷰 C-10: 화면을 옮길 때마다 토스트가 떠 데스크톱 하단 가운데의 내용과 폰의 한국장 제목을 가렸고 다크 모드에서도 같았다. 폰에서 면책 띠가 열려 있으면 토스트가 하단 탭 막대 안쪽(바닥에서 띠 높이 + 16px)에 섰다.
- root_cause: js/aio-data.js fetchAllNews가 forceRefresh면 토스트를 띄웠는데, forceRefresh는 사용자의 새로고침만이 아니라 화면 진입 갱신(refresh-scheduler.js 'weekly-news-expiring')과 핵심 화면 일괄 갱신(critical-10, forceRefresh: true)도 켰다. shell-overlays.css의 면책 띠 규칙(!important)이 soft-ui.css의 폰 탭 막대 위 위치를 덮었다.
- fix: src/domain/news/refresh-notice.js newsRefreshNotice: forceRefresh이고 뉴스 화면의 새로고침을 누른 지 15초 안일 때만 문장을 돌려준다. news.js가 마운트 때 이 함수를 window._aioNewsRefreshNotice로 두고 #news-refresh-btn 클릭(캡처)에 누른 시각을 남기며, aio-data.js는 그 함수에 묻는다. 자동 갱신의 상태는 collectedText('12/11 21:51 수집', 보류·지연 표기)로 뉴스 제목 옆 글자가 된다. shell-overlays.css: 1023px 이하에서 면책 띠가 열려 있으면 토스트는 탭 막대 76px + 안전 영역 + 띠 높이 + 8px 위.
- violated_rule: 토스트는 사용자가 한 일에 대한 답일 때만 뜬다. 자동 갱신 상태는 그 화면의 글자로 말한다.
- prevention: scripts/unit-cases/w3-briefing-news.mjs가 누른 새로고침/누르지 않은 강제 갱신/시간이 지난 누름/강제 아님을 넣어 토스트 결정을 고정하고, aio-data.js가 forceRefresh만으로 토스트를 띄우지 않는지 원문을 본다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs (unit-cases/w3-briefing-news.mjs). 12/11 실자료 브라우저: 뉴스 진입 시 토스트 없음, 제목 줄에 '12/11 21:51 수집'.
- files: src/domain/news/refresh-notice.js, src/ui/pages/news.js, js/aio-data.js, src/ui/styles/shell-overlays.css, src/ui/styles/news-page.css, scripts/unit-cases/w3-briefing-news.mjs

## P2984 - v61.02 - 뉴스 머리: 새로고침이 제목과 탭 사이에 홀로 서고, 탭 아래 머리 문장이 붙고, 엔비디아 헤드라인이 사건 행과 시장 행에 두 번, '그 밖의 사건 158건' 중 보이는 수가 없고, 속보 29건이 상한 없이 이어짐 (2026-12-12)

- symptom/reproduction: 리뷰 C-13과 12/11 실자료: 1440에서 채운 '새로고침' 버튼이 허브 탭 왼쪽 가운데에 따로 떴고 390에서는 제목과 보기 탭 사이 한 줄을 차지했다. 보기 탭 바로 아래 머리 문장이 간격 없이 붙었다. 사건 목록에 엔비디아 행의 제목이 '시장' 행으로 한 번 더 찍혔다. 상태 줄은 '중요 사건 5건, 그 밖의 사건 161건'이라 몇 건이 보이는지 말하지 않았다. 08:00 이후 속보는 29건을 모두 펼쳤다.
- root_cause: 시장 행은 행들의 marketCause를 제목으로만 중복 제거해 회사 행이 이미 찍은 같은 보도(같은 제목·링크)를 다시 넣었다. 상태 줄은 전체 수만 썼고, 속보 목록과 머리 배치에는 상한·간격 규칙이 없었다.
- fix: news-events.js marketRowsOnce: 회사 행이 찍은 글자와 링크, 앞선 시장 행을 모두 제외하고 두 줄까지. 상태 줄은 '중요 사건 5건 · 그 밖의 사건 161건 중 12건 표시'(표시 부분은 전체 뉴스 보기에서만)와 '더 보기'(주요에서는 전체 뉴스로, 거기서는 다음 행). 속보는 10줄 뒤 '29건 중 N건 표시 · 더 보기'(묶인 줄은 기사 수로 셈). news-page.css: 제목 줄에 수집 시각과 작은 새로고침을 두고(폰에서도 한 줄, 44px), 보기 탭 아래 12px.
- violated_rule: 같은 보도는 한 화면에 한 번. 수를 말하는 줄은 보이는 몫과 남은 몫을 함께 말한다.
- prevention: scripts/unit-cases/w3-briefing-news.mjs가 회사 행과 같은 제목·같은 링크의 시장 원인, 두 회사가 공유한 시장 원인을 넣어 한 줄만 남는지, news.js가 속보 상한과 표시 수 문장을 쓰는지 확인한다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs (unit-cases/w3-briefing-news.mjs). 12/11 실자료 브라우저 1440·390: 시장 행 1줄(엔비디아 중복 없음), 속보 '29건 중 10건 표시 · 더 보기', 제목 줄 '12/11 21:51 수집 새로고침'.
- files: src/domain/news/news-events.js, src/ui/pages/news.js, src/ui/styles/news-page.css, scripts/unit-cases/w3-briefing-news.mjs

## P2983 - v61.02 - 뉴스 사건·브리핑 움직인 것의 이유 칸이 '보도'·'관련 보도'·'외 5건'처럼 종류만 말하고, 사전형으로 끝난 기계 번역 제목('…5% 하락하다')이 앱의 한국어처럼 찍힘 (2026-12-12)

- symptom/reproduction: 리뷰(6deeebc)에서 애플 행의 이유가 '보도', '외 5건'뿐이었다. 12/11 브리핑 움직인 것은 한국어 제목이 없는 연결 보도를 '관련 보도' 링크로 찍었다. 뉴스 사건·카드와 브리핑에는 'Nvidia stock sinks 5% as …'의 번역 '엔비디아 주식, 매우 강한 연준과 … 타격을 입어 5% 하락하다', '… 업종 짓누르다'가 원문 없이 섰다.
- root_cause: 행이 이유 글자를 '비지 않으면 찍는다'로만 걸러 출처의 종류 낱말만 남은 이유도 찍었고, '외 n건'은 앞의 이유가 없어도 붙었다. 번역 품질 신호는 생산 단계 판정(judgeKoreanTitle → titleKoFailed)뿐인데 그 판정의 미완성 동사 규칙은 말하다·밝히다·전하다·보도하다만 봐서 '하락하다'·'입다' 같은 사전형 끝을 통과시켰고, 화면은 통과한 번역의 원문을 접힌 칸에만 두었다.
- fix: src/domain/news/reason-text.js: isKindOnlyReason/reasonText가 출처 종류 낱말(보도·발표·공시·기사·소식·전언, 관련·언론·미확인·해외 같은 꾸밈)과 '외 n건'만 남은 이유를 빈 이유로 본다. lowQualityTranslation은 titleKoFailed이거나 동사 사전형으로 끝난(했다·한다·보인다 같은 완결형 제외) 라틴 원문의 한국어 제목을 표시한다. src/domain/news/news-events.js: eventRowText(사건 행 글자), headlineOriginal(원장 제목의 원문), originalBeside. news.js 사건 행은 이유가 없으면 '외 n건'도 찍지 않고, 카드·속보·사건·시장 행은 품질 낮은 번역 옆에 원문을 펼쳐 둔다. briefing-day.js companyCause는 '관련 보도' 대신 원문 제목을 '원문' 표지와 함께 링크로 찍거나 줄을 비우고, briefing-report.js 보도된 이유도 원문을 곁에 둔다.
- violated_rule: 이유 칸은 이유를 말하거나 비운다. 출처 종류만 남은 글자는 이유가 아니다. 품질이 낮은 번역은 원문과 함께 보인다.
- prevention: scripts/unit-cases/w3-briefing-news.mjs가 종류 낱말·'외 n건'·실제 이유를 넣어 판정을 고정하고, 사전형/완결형/한국어 원문/titleKoFailed 제목을 넣어 원문 병기 판정을, 브리핑 companyCause가 '관련 보도'를 찍지 않는지 확인한다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs (unit-cases/w3-briefing-news.mjs). 12/11 실자료 브라우저(1440·390): 사건의 엔비디아·비트코인 행과 브리핑 엔비디아 줄에 원문 제목이 한 줄로 붙음.
- files: src/domain/news/reason-text.js, src/domain/news/news-events.js, src/ui/pages/news.js, src/ui/components/briefing-day.js, src/ui/components/briefing-report.js, src/ui/styles/news-page.css, scripts/unit-cases/w3-briefing-news.mjs

## P2982 - v61.02 - 뉴스 › 발표 시장 신호 카드가 '실적은 예상 상회 7곳, 하회 0곳'이라 말하는데 같은 화면 발표 요약은 Costco·Adobe·Lululemon을 하회로 찍음 (2026-12-12)

- symptom/reproduction: 12/11 뉴스 › 발표 끝의 시장 신호(채널 소식) 문장이 '12/9 이후 … 실적은 예상 상회 7곳, 하회 0곳입니다'였다. 채널 글에서 뽑은 판정은 COST·ADBE·LULU·AVGO·SNPS를 모두 상회로 적었지만, 바로 위 발표 요약(공시를 읽은 event-briefs)은 COST EPS -1.8%, ADBE 매출 -1.4%, LULU 매출 -2.6%로 하회였다. 매출 상회·EPS 하회처럼 엇갈린 분기는 집계에서 '하회'로만 세어 행 글자와 수가 맞지 않았다.
- root_cause: 한 분기의 결과에 주인이 둘이었다: 채널 글에서 뽑은 2차 판정(telegram-digest signals)과 공시를 읽은 요약(event-briefs). 카드는 2차 판정을 그대로 세었고, 집계 규칙(상회 = 상회 있고 하회 없음, 하회 = 하회 하나라도)은 엇갈린 분기를 하회로 넣어 행마다의 판정과 따로 놀았다.
- fix: src/domain/news/channel-earnings.js를 두었다. channelSignalsOwned는 확인된 실적 요약(event-briefs의 같은 종목, 발표일~4일 안)이 있는 분기를 채널 행에서 뺀다 — 그 분기는 발표 요약이 주인이다. news.js가 카드에 이 목록만 넘긴다. quarterClass가 한 분기를 상회·하회·엇갈림·부합 한 갈래로 정하고 channelEarnings가 행의 갈래를 그대로 세며 tallyClause가 '실적은 예상 상회 a곳, 하회 b곳, 엇갈림 c곳'을 만든다(엇갈림·부합은 있을 때만).
- violated_rule: 한 사실에 주인은 하나다. 집계는 화면이 찍는 행의 판정에서 그대로 센다.
- prevention: scripts/unit-cases/w3-briefing-news.mjs가 하회·엇갈림·부합 행이 섞인 고정 자료로 집계 = 행 판정 수를 확인하고, 요약이 있는 분기가 채널 행에서 빠지는지 본다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs (unit-cases/w3-briefing-news.mjs). 12/11 실자료에서 카드 문장은 '실적은 예상 상회 1곳, 하회 0곳'(PL만 남음, 나머지 6곳은 발표 요약이 주인).
- files: src/domain/news/channel-earnings.js, src/ui/pages/news.js, scripts/unit-cases/w3-briefing-news.mjs

## P2981 - v61.02 - 앱의 해석 문장이 보도된 사실처럼 읽힘(자금 흐름 방향, 테마 이익 전망 해석) (2026-12-12)

- symptom/reproduction: 투자 심리 › 자금 흐름은 펀드별 주간 유입·유출 행 아래에 '현금성·채권 자금이 주식으로 옮겨 가는 쪽입니다'를 행과 같은 말투로 붙였고, 테마 읽기는 '실적이 꺾이는 하락입니다', '실적이 받치는 상승입니다', '주가를 움직이는 것은 실적 밖의 일입니다'를 수치 문장에 대시로 이어 사실처럼 말했다.
- root_cause: 수치(행의 유입·유출, 4주 이익 전망 상향·하향 종목 수)와 그 수치에서 앱이 내린 해석이 한 문장 안에서 구분 없이 이어졌다. 신용 문장에는 '앱 판단' 표시가 생겼지만 다른 파일은 같은 표시를 쓰지 않았다.
- fix: value-bands.js에 APP_READING('앱 판단')을 두고, fund-flow-read.js의 방향 문장과 theme-read.js의 해석 꼬리(실적이 꺾이는/받치는/근거가 약한, 실적 밖의 일, 실적 근거가 있습니다)를 '… 앱 판단: …' 문장으로 분리했다. 수치만 말하는 꼬리(이익 전망은 받치고 있습니다, 어느 쪽으로도 기울지 않았습니다)와 같은 달 측정 원인(금리 부담이 누르는 쪽)은 그대로 둔다.
- violated_rule: 앱의 해석은 사실 문장과 구분해 '앱 판단'으로 표시한다(출처 이름은 붙이지 않는다).
- prevention: scripts/unit-cases/w2-sentence-bands.mjs가 자금 흐름 방향, 테마 한 달 읽기, 이익 전망 읽기의 해석 문장이 '앱 판단:'으로 시작하는지 고정한다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs (unit-cases/w2-sentence-bands.mjs, theme-read.mjs, market-state-face.mjs)
- files: src/domain/content/value-bands.js, src/domain/market/sentiment/fund-flow-read.js, src/domain/themes/theme-read.js, scripts/unit-cases/w2-sentence-bands.mjs, scripts/unit-cases/market-state-face.mjs

## P2980 - v61.02 - 테마 단계 풀이 문장이 그 테마의 한 달 수치와 반대로 읽힘 (2026-12-12)

- symptom/reproduction: 12/10 미국 방산/항공우주는 '후행 지속'이라 '6개월과 최근 한 달 모두 지수보다 뒤처져 있습니다'로 풀이됐지만 한 달은 지수보다 +3.5%p 앞서 있었다(유틸리티 +0.4%p, 광통신 -2.3%p, 한국 조선 +4.1%p, 원전 +4.2%p도 같은 문장). '개선 시도'는 자기 한 달 수익률이 마이너스여도 '최근 한 달은 앞섰습니다'로 읽혀 오른 것처럼 보였다. 50일선 조건 풀이는 규칙선(ABOVE50_FLOOR)을 읽지 않고 '절반 이상'을 고정했다.
- root_cause: stagePlainClause·stagePlainModifier가 단계 이름만 받아 단계 정의를 그대로 문장으로 썼다. 단계는 한 달을 ±recentBand 띠로 판정하므로 '후행 지속'·'선도 지속'은 한 달이 지수와 비슷한 경우를 포함하는데, 문장은 항상 '뒤처져'·'앞서'로 단정했다.
- fix: theme-stage-words.js가 행의 relative(recent, recentBand)와 ret1m을 받으면 한 달 부분을 그 값으로 고른다: 띠 안이면 '최근 한 달은 지수와 비슷합니다', 개선 시도인데 자기 한 달이 마이너스면 '지수보다 덜 내렸습니다'. 값이 없으면 지금 정의 문장 그대로. 50일선 조건은 조건 문장 괄호 안의 선(50% → '절반', 그 밖은 숫자)을 읽는다.
- violated_rule: 단계 풀이의 방향 낱말은 그 테마의 같은 기간 수치에서 고른다.
- prevention: scripts/unit-cases/w2-sentence-bands.mjs가 12/10 방산(+3.48%p, 띠 4.3)·개선 시도(한 달 -2%)·50일선 60% 조건을 넣어 문장을 고정한다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs (unit-cases/w2-sentence-bands.mjs, theme-faces.mjs, theme-figure-window.mjs)
- files: src/domain/content/theme-stage-words.js, src/ui/components/theme-playbook-view.js, src/ui/pages/themes/detail.js, scripts/unit-cases/w2-sentence-bands.mjs

## P2979 - v61.02 - 얼굴 문장의 비율·위치 낱말이 숫자와 반대로 찍힘(시장 폭 '절반 이상', SOXX '50일선 위를 지키는지', 가격 온도 '1년 범위 위쪽', 금리 '부담은 없습니다') (2026-12-12)

- symptom/reproduction: 12/10 세션에서 시장 폭 머리는 오른 종목 6%(내린 종목 94%)인 날을 '종목 절반 이상이 함께 내린 날입니다'로 말했고, 시나리오 전환 카드의 확인할 것은 SOXX가 50일선보다 17.6% 아래인데 'SOXX가 50일선 위를 지키는지'를 물었다. 투자 심리 가격 온도는 S&P 500이 52주 범위 48%인데 '가격이 1년 범위 위쪽이어도 이어질 수 있습니다'를 붙였고, 금리 머리는 10년 금리가 1년 범위 72%(상단 3분의 1)인데 '장기 금리가 더한 부담은 없습니다'라고만 말했다.
- root_cause: 문장 표(screen-tie-words.js, bridges.js, scenario-outlook.js)가 상태 키만 보고 고정 문자열을 골랐다. 시장 폭의 'down:neutral'은 '절반 넘게 내렸다'는 상태 정의를 그대로 문장으로 썼고, 50일선 위 비율의 크기('절반 안팎', '적어', '뿐')도 축 상태로 정했지만 축은 50·200일선 둘 중 하나로 정해져 {b}와 따로 움직였다. 가격 온도 연결 문장은 범위 50% 이상에서만 켜져 그 아래에서는 UI의 대체 문장이 '위쪽이어도'를 찍었다. 전환 카드 확인 문장은 SOXX가 선 아래인지 읽지 않았다.
- fix: src/domain/content/value-bands.js를 새로 두어 값에서 낱말을 고른다: 비율(일부 <40, 절반 안팎 40~65, 대부분 65~95, 거의 전부 95 이상)과 그 주어·목적 형태, 선 기준 위치(위 → '위를 지키는지', 아래 → '되찾는지', lineWatch), 범위 위치 3등분(아래쪽·가운데쯤·위쪽), 변화 구간(moveBand). screen-tie-words.js의 시장 폭 문장은 {dsub}/{dof}/{uof}/{bw}를, 금리 중립 문장은 {rw}를 slot으로 받고 screenTieWordSlots가 같은 claim 값과 축의 1년 범위 위치에서 낱말을 채운다. bridges.js cooling-range는 범위 3등분으로 문장을 고르고 아래쪽 3분의 1에서만 꺼진다.
- violated_rule: 숫자 옆 낱말은 그 숫자의 함수여야 한다(비율·선 위치·범위 위치를 고정 문자열로 단정하지 않는다).
- prevention: scripts/unit-cases/w2-sentence-bands.mjs가 내린 종목 94%/55%/20%, 선 위/아래, 범위 48%/72%/20%를 넣어 고른 낱말을 고정하고, 시장 폭 표에 고정 비율 낱말이 남지 않았는지, 12/10 고정 자료(session-events-20261210)로 시장 폭·금리 머리가 맞게 찍히는지 확인한다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs (unit-cases/w2-sentence-bands.mjs), node scripts/ci-market-story-check.mjs (screen-tie), node scripts/ci-narrative-bridges-check.mjs
- files: src/domain/content/value-bands.js, src/domain/content/screen-tie-words.js, src/domain/market/story/screen-tie.js, src/domain/market/story/bridges.js, src/domain/market/regime/scenario-outlook.js, scripts/unit-cases/w2-sentence-bands.mjs

## P2978 - v61.02 - 신용(하이일드) 판정·기준선·문장이 화면마다 다른 단위와 방향으로 읽힘 (2026-12-12)

- symptom/reproduction: 12/9 관측에서 시장 이야기 신용 줄은 '이야기 구간 3.77 → 3.65% (-12bp)'로 좁아진 값 옆에 '하이일드가 20거래일 +35bp 벌어져 경계 쪽으로 움직이고 있습니다'를 붙였고, 매크로 신용 장은 하이일드 수준이 2023년 12월 이후 기록 상단(95%)인데 판정 '중립'의 이유를 말하지 않았다. 판정 뒤집힘 문장은 '하이일드가 4.5% 이상이거나 5거래일 +25bp'처럼 같은 문장 안에서 %와 bp를 섞었고, 얼굴에서는 '3.68%p'와 '450bp', '376→3.65%p'가 함께 보였다.
- root_cause: 신용 판정(creditJudgement)은 상태와 원인만 돌려주고, 문장(creditReading)은 판정을 내린 근거(수준·5거래일·20거래일 기록)와 읽는 쪽 구간의 방향을 받지 못해 고정 문구를 골랐다. 수준은 '%', 변화는 'bp'로 문장 안에서 따로 찍었고, 수준의 자체 기록 위치는 매크로 범위 그림만 계산해 판정 문장과 연결되지 않았다. 분산 줄은 '376→365bp'처럼 앞 값에 단위가 없어 얼굴 변환이 한쪽만 바꿨다.
- fix: creditJudgement를 하나의 타입 있는 읽기로 넓혔다: 수준과 자체 기록 위치(levelRecord, oasLevelRecord), 5·20거래일 변화와 구간, 20거래일 백분위와 진입선(record), 판정 이름(verdict), 판정 근거(basis: level·fast5·record20·held20·widen20·lowerRated·edge·calm), 기준선(lines), 읽는 쪽 구간(span). creditReading·creditFlip은 이 읽기만으로 문장을 만든다: 구간이 근거와 반대로 움직이면 '최근 … 좁아졌지만, 판정 근거는 20거래일 변화입니다'로 시작하고, 근거 문장은 판정·입력·기준선을 함께 말하며, 수준이 기록 상단이면 '기록 상단(상위 5%)이지만 부담 기준 450bp 아래'를 덧붙인다. 해석 문장은 '앱 판단:'으로 표시한다. 단위는 credit-units.js 하나: 본문(접힘·AI·도메인 문장)은 bp, 얼굴은 faceCreditTerms가 %p로 바꾼다(DESIGN §6.1-5). 시장 이야기 신용 줄은 '348bp → 365bp (+17bp)'로, 분산 줄은 양 끝에 단위를 붙였다.
- violated_rule: 한 사실은 한 주인이 갖고, 문장은 숫자의 함수여야 한다(판정·기준선·문장이 같은 방향과 같은 단위).
- prevention: scripts/unit-cases/w1-credit.mjs가 오늘 값(365bp, 20거래일 +35bp, 수준 95백분위)과 합성 상태 다섯(좁아지는 높은 수준, 낮은 수준에서 확대, 확대 뒤 좁아짐, 평온, 위기, 경계 중립)에서 판정·문장·뒤집힘 문장의 기준선이 같은 방향·같은 단위인지, 좁아지는 구간에서 '확대'가 근거 없이 나오지 않는지 고정한다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs (unit-cases/w1-credit.mjs), node scripts/ci-metric-consistency-check.mjs
- files: src/domain/briefing/credit-reading.js, src/domain/market/credit/credit-read.js, src/domain/market/credit/credit-units.js, src/domain/market/story/market-story.js, scripts/unit-cases/w1-credit.mjs

## P2977 - v61.01 - 화면 문장이 그날 상황과 어긋나거나 잘못 읽힘 (2026-12-11)

- symptom/reproduction: 시장 폭은 오른 종목 6%인 날 "이 넓은 상승이 버티는지"라고 했고, 시장 상태는 "확인 상승일(3/6)"이 날짜처럼 읽혔으며, 시나리오는 "소매판매이", 오늘은 "…우려 보도·제품·실적이"로 한 구처럼 붙었다. 한국 테마 머리는 "12/10 … 전인 12/10 종가"로 읽혔고 뉴스 주요 머리는 발표 보기에도 겹쳤다.
- root_cause: 문장이 조건의 한쪽(신호 0개)만 보고 고정 문구를 냈고, 조사·구분 기호가 값의 모양(받침, 이미 "와"로 묶인 이유)을 보지 않았다.
- fix: 약화 신호 0개 문장은 신호가 지수 상승 중에만 켜진다는 정의를 말한다. 반등 단계는 "6단계 중 3단계"로 적는다. 발표 이름에는 받침에 맞는 조사를 쓴다. 두 이유가 묶인 종류가 있으면 종류 목록을 쉼표로 나눈다. 한국 테마 연결 문장과 뉴스 머리는 한 블록, 주요 보기에서만 그린다.
- violated_rule: 얼굴 문장은 그날 값으로 읽어 뜻이 통해야 한다
- prevention: ci-day-cause-check의 kinds 문장 고정, rally-stages·themes-face-words 단위 사례, ci-narrative-bridges-check.
- verification/residual: node scripts/ci-day-cause-check.mjs; node scripts/ci-market-story-check.mjs; node scripts/ci-narrative-bridges-check.mjs; node scripts/ci-esm-core-unit-check.mjs; 12/10 자료로 전체 화면 재확인
- files: src/domain/market/story/bridges.js, src/domain/market/story/day-narrative.js, src/domain/market/regime/rally-stages.js, src/domain/scenarios/macro-crossroads.js, src/domain/themes/korea-theme-tie.js, src/ui/pages/news.js, scripts/unit-cases/rally-stages.mjs

## P2976 - v61.01 - FOMC 결정·실적·물가 발표의 해석이 브리핑과 오늘 화면에 없었음 (2026-12-11)

- symptom/reproduction: 12/9 FOMC 인상과 브로드컴 실적은 뉴스 › 발표에 수치로만 있었고 브리핑과 오늘은 둘 다 언급하지 않았다. 브리핑 머리는 -2.9%에 오른 종목 6%인 날을 "S&P 500 기준 하락이었습니다"로만 말했다. FOMC 해설은 당일 보합이라고만 하고 다음 날 금리 인상 우려로 내린 것과 이어지지 않았다. 시에나 영업이익은 천 달러 단위 표의 숫자가 "$237,024"로 표시됐다.
- root_cause: 발표와 결정을 세션에 묶어 규칙으로 읽는 소유 모듈이 없어 화면마다 따로 그리거나 그리지 않았다. 다음 분기 전망 비교는 연간 매출 행을 분기로 읽었다. 표에서 옮긴 값은 표 머리의 단위를 잃었다.
- fix: session-events.js가 세션 창의 FOMC·실적·지표 발표를 규칙으로 읽어(가격에 있었는지, 예상 대비, 첫 거래일 반응, 금리 반응) 브리핑 "발표와 결정", 오늘 머리, 뉴스 › 발표, 주간 띠에 같은 문장을 준다. 결정일이 보합이고 다음 세션 원장 이유가 금리 경로면 그 세션을 한 문장으로 잇는다. 분기 매출 행과 "plus or minus" 전망 중심값은 reaction-read.js 한 곳이 정한다. 표 값은 표 머리 단위를 붙여 다시 적고(captionScaledValue), 맨 숫자로 발행된 요약은 한 번 더 요약한다(VERIFIER_VERSION 3).
- violated_rule: 큰 세션의 사건은 날짜가 찍힌 사실과 규칙 해석으로 얼굴에 오른다
- prevention: session-events 단위 사례가 12/11 아침 산출물 발췌로 세 사건의 문장을 글자까지 고정하고, session-reflection-fixes가 표 단위 복원과 다음 세션 연결을 고정한다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs; node scripts/ci-event-briefs-check.mjs; 12/10 자료로 오늘·브리핑·뉴스 › 발표 화면 확인
- files: src/domain/briefing/session-events.js, src/domain/briefing/reaction-read.js, src/domain/briefing/quote-scale.js, src/domain/briefing/event-briefs.js, scripts/fetch-event-briefs.mjs, src/ui/components/briefing-report.js, src/ui/components/home-face.js, scripts/unit-cases/session-events.mjs, scripts/unit-cases/session-reflection-fixes.mjs

## P2975 - v61.01 - 12/10 급락의 이유가 지수·종목·화면마다 다르거나 비어 있음 (2026-12-11)

- symptom/reproduction: 12/10 S&P 500 -2.9% 세션에서 S&P 500·러셀·동일가중의 이유가 "양자 암호 위험"으로 찍혔고, 엔비디아 -5.5%는 이유가 없었으며, 달러 상승은 "전망 상향"으로 읽혔다. AI 공급망 화면은 같은 날을 "중국 수출 통제"로, 오늘 화면은 다른 이유로 말했다. 애플 -3.1%의 이유 자리에는 거래소 증거금 안내 제목("Apple Futures Margins")이 섰다.
- root_cause: 시장 전체 이유(AI 자금 조달 우려, 금리 인상 우려, 물가 우려)가 주제 표에 없었고, 헤드라인 한 건끼리의 동률은 표 순서가 정했으며, 전날 보도가 다음 세션의 이유가 될 수 있었다. AI 공급망 머리는 원장에 찍힌 이유 대신 헤드라인을 다시 읽었다. 회사 피드 제목은 회사 이름만 들어 있으면 보도로 셌다.
- fix: 주제 표에 세 주제를 더하고 금리 쪽 자산은 방향을 뒤집어 읽는다. 주제 순위는 헤드라인 점수 합, 건수, 표 순서 순이며 같은 선두 보도가 둘째 이유도 말하면 두 이유를 함께 적는다(cause.also). 이유로 셀 보도는 직전 세션 마감 뒤부터 그 세션 마감 기한까지로 한정한다(causeOpening). 지수는 움직인 종목의 3분의 1 이상이 같은 주제일 때만 그 주제를 받는다. AI 공급망 머리는 원장의 반도체 지수 이유를 그대로 읽고, 금리·자금 조달 이유면 자금 부담의 날로 말한다. 몇 단어뿐이고 사건·변수·방향어가 없는 회사 피드 제목은 "사건 없는 제목"으로 보류한다.
- violated_rule: 한 세션의 이유는 원장 한 곳이 정하고 모든 화면이 그 값을 읽는다
- prevention: cause-topics-market 단위 사례가 12/10 관측 헤드라인, 가중치 순위, 시간 창, 지수 상속 몫을 고정하고, session-reflection-fixes가 AI 공급망의 이유 소유와 사건 없는 제목 보류를 고정한다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs; node scripts/ci-day-cause-check.mjs; node scripts/build-market-day.mjs 뒤 12/10 원장 재생
- files: src/domain/market/day/cause-topics.js, src/domain/market/day/facts.js, src/domain/market/day/day-cause.js, src/domain/briefing/ai-demand-read.js, scripts/unit-cases/cause-topics-market.mjs, scripts/unit-cases/session-reflection-fixes.mjs

## P2974 - v61.01 - 검색을 쓰는 공유 AI 요청이 Claude 전환 뒤 계속 400으로 거절됨 (2026-12-11)

- symptom/reproduction: 12/8 이후 marketInvestigation이 매 실행 provider-http-400-invalid-request(시도 3회, 토큰 0)로 막혔고, 이벤트 요약의 이유·콜·기자회견 검색은 searchCalls 0, officialWebReferences는 null이었다. 화면에는 조사 근거 없이 규칙 문장만 남았다.
- root_cause: 웹 검색 도구는 인용이 항상 켜지는데, 같은 요청에 output_config.format(JSON 스키마)을 함께 보냈다. API는 인용과 구조화 출력의 조합을 400으로 거절한다(문서로 확인, 로컬에 자격이 없어 실측은 못 함). 사유 코드가 한 덩어리라 어떤 요청 부분이 문제인지 원장에서 구분되지 않았다.
- fix: 검색 요청은 format을 보내지 않고 스키마를 시스템 지시에 넣으며(searchedJsonRule), 응답은 가장 바깥 JSON 객체를 읽는다. 400 사유는 메시지에서 요청 부분만 뽑아 invalid-request-citations 같은 하위 코드로 남긴다. 감시(ci-external-pipeline-check)는 이런 거절을 경고와 보류 행(ai-request-rejected)으로 올린다.
- violated_rule: 공급자 전환은 요청 조합(도구 × 출력 형식)마다 실제 호출로 확인하고, 거절은 원인을 구분할 수 있는 코드로 남긴다
- prevention: 계약 검사가 검색 본문에 format이 없고 스키마가 시스템 지시에 있는지 고정한다. 운영 감시가 provider-http-400-invalid-request 계열 사유를 매 실행 읽어 유지보수 이슈로 올린다.
- verification/residual: node scripts/ci-market-investigation-check.mjs; node scripts/ci-official-references-check.mjs; node scripts/ci-event-briefs-check.mjs; node scripts/ci-data-pipeline-contract-check.mjs; node worker/ai-contract.test.mjs
- files: scripts/lib/ai-shared-analysis.mjs, scripts/lib/operational-health.mjs, scripts/ci-external-pipeline-check.mjs, scripts/ci-market-investigation-check.mjs, scripts/ci-official-references-check.mjs, scripts/ci-event-briefs-check.mjs, scripts/ci-data-pipeline-contract-check.mjs

## P2973 - v61.01 - history.json 필드 메타가 행마다 반복되어 부팅 예산을 약 100일 뒤 넘음 (2026-12-11)

- symptom/reproduction: public-data/history.json이 4,401,761 B이고 그중 fieldMeta가 91%다. 최근 행은 17 KB(2025-10 행은 4.5 KB)라 420행이 모두 지금 모양이 되면 약 7 MB가 되어 boot-history 예산 5,600,000 B를 넘는다.
- root_cause: history.v2는 필드마다 값 여섯 개만 사전으로 뺐다. 그 뒤 늘어난 판정 키(observationRelation, observedAtSource, heldRelation 등)와 필드별 확인 시각 전체 문자열은 행마다 그대로 반복됐다.
- fix: history-rows.js에 history.v3(필드 프로파일 표)를 더했다. 메타의 키 순서와 공유 값을 profiles에 한 번만 두고 행에는 프로파일 번호와 행마다 다른 값만 남기며, 확인 시각은 행 기준 시각과의 밀리초 차이로 둔다. 같은 파일이 2,080,880 B(−52.7%)가 된다. 리더는 v1·v2·v3를 모두 읽고, 쓰기는 HISTORY_WRITE_SCHEMA 상수 하나로 이번 릴리스에서는 v2를 유지한다(옛 리더가 뜬 탭이 v3를 빈 이력으로 읽기 때문).
- violated_rule: 부팅 경로 산출물은 행 수가 고정이면 크기도 고정이어야 한다
- prevention: ci-history-field-time-contract-check가 커밋된 history 전체를 v3로 쓰고 다시 읽어 JSON 문자열까지 같은지, v3가 v2보다 40% 이상 작은지, 프로파일 수가 메타 수의 5% 이하인지, freshness 원장이 읽는 저장 경로가 v3에서도 같은 값을 내는지 본다. ci-history-access-check는 표에 담기지 않는 모양의 왕복과 없는 프로파일 참조를 본다. ci-history-v2-browser-fixture는 페이지가 v3 본문을 v1과 같게 읽는지 본다.
- verification/residual: node scripts/ci-history-field-time-contract-check.mjs; node scripts/ci-history-access-check.mjs; node scripts/ci-history-v2-browser-fixture.mjs
- files: src/domain/market/indices/history-rows.js, scripts/ci-history-field-time-contract-check.mjs, scripts/ci-history-access-check.mjs, scripts/ci-history-v2-browser-fixture.mjs

## P2972 - v60.99 - 수동 일정이 2026년 말에 끝나고 생산자가 형식 변화를 빈 결과로 읽음 (2026-12-10)

- symptom/reproduction: 수동 일정표가 2026-12에서 끝나 2027년 CPI·고용·PCE·소매판매 날짜가 없었고 FOMC 수동 항목은 12/9 결정 뒤에도 10/28 값이었다. 2027년 마지막 FOMC가 12/08로 적혀 있었다. DART 목록이나 네이버 지수 표의 형식이 바뀌면 생산자는 자료 없음으로 처리했다.
- root_cause: FRED 발표 일정은 그해 말까지만 제공되는데 수동 표가 그 뒤를 받치지 않았고, FOMC 이벤트 등록부는 생산자가 만든 결정을 읽지 않았다. 한국은행 확인은 금리 변경이 있어야 성립해 동결이면 유예가 만료됐다. 스크레이핑 파서는 표식이 없을 때와 행이 없을 때를 구분하지 않았고 HTTP 재시도는 Retry-After를 무시했다.
- fix: 2027년 일정을 각 기관 페이지에서 채우고 FOMC 마지막 회의를 11/17로 고쳤다. 생산된 Fed 결정이 수동 항목보다 새로우면 등록부를 대체한다. 한국은행은 회의 뒤 금리표를 읽은 것으로 동결도 확인한다. NYSE 2028년 달력을 추가했다. 수능일 KRX 종가 시각, 13F 마감 영업일 이월을 고쳤다. DART·Fed·네이버·BEA 파서는 형식 변화를 shape-changed로 기록하고, 재시도는 Retry-After를 따르며, 이벤트 브리프는 push 전에 게시본 검사를 돌리고 현재 FOMC 브리프를 지우지 않는다. history.json과 data.json에 크기 예산을 두었다.
- violated_rule: P1736 수동 참조 기한
- prevention: 수동 참조 기한 검사가 2025-2031년을 5일 간격으로 돌며 달력 공백을 보고하고, 파이프라인 의미 검사와 이벤트 브리프 검사가 형식 변화·Retry-After·브리프 보존 사례를 재생한다.
- verification/residual: ci-manual-reference-expiry-check, ci-data-refresh-audit, ci-market-session-contract-check, ci-13f-currentness-check, ci-event-briefs-check, ci-pipeline-semantics-check, ci-day-cause-check, ci-artifact-size-headroom-check. 한국은행 2027년 일정과 KRX 2028년 휴장일은 미공표라 비워 두었고, 2027년 일정 행은 기관 페이지 재대조 없이 에이전트 확인값이다.
- files: js/aio-core.js, scripts/lib/official-calendars.mjs, scripts/ci-data-refresh-audit.mjs, src/domain/market/session/market-calendar.js, src/domain/screener/price-factors.js, scripts/lib/13f-discovery.mjs, scripts/fetch-event-briefs.mjs, scripts/producer/kr-exchange.mjs, scripts/build-market-temperature.mjs, scripts/lib/http-fetch.mjs, scripts/lib/producer-http.mjs, scripts/lib/macro-sources.mjs, scripts/lib/data-publish-sets.mjs, scripts/lib/published-completeness.mjs, scripts/ci-artifact-size-headroom-check.mjs

## P2971 - v60.99 - 배포 뒤 오래된 탭이 깨지고 데이터 정지가 화면에 보이지 않음 (2026-12-10)

- symptom/reproduction: 새 배포 뒤 열려 있던 탭에서 지연 로드 화면이 열리지 않았고 같은 죽은 주소를 세 번 다시 불렀다. 서비스 워커 교체는 알림 없이 80ms 뒤 새로고침해 진행 중인 대화를 끊었다. 12/10 데이터가 약 8시간 멈춘 동안 화면은 배지 색만 바뀌었다.
- root_cause: 배포판 확인은 운영자 저장소 설정이 있을 때만 돌았고 지연 로드 실패는 배포 교체와 일시 오류를 구분하지 않았다. 서비스 워커는 캐시를 TTL 1배에 지워 오프라인 4배 창을 무력화했고 history.json을 분 단위 쿼리마다 따로 저장했으며 청크 캐시를 한도 초과 시 통째로 지웠다. 지연 알림은 실시간 시세가 들어오면 숨겨졌다. 실패한 갱신은 간격을 늘리지 않았고 프록시 캐시에는 총량 한도가 없었다.
- fix: src/app/deploy-revision.js가 deployment.json으로 배포판을 읽어 버전이나 코드 파일 집합이 다르면 새 버전 알림 하나를 띄우고, 지연 로드 실패가 배포 교체면 재시도 없이 새로고침을 안내한다. 서비스 워커 교체는 자동 새로고침 대신 같은 확인을 부른다. 서비스 워커는 읽기와 삭제가 같은 나이 한도를 쓰고 핵심 자료를 경로로 저장하며 현재 빌드 청크만 남긴다. 게시 데이터가 감시 기준과 같은 150분을 넘기면 홈 알림과 배지가 시각과 함께 갱신 중단을 말한다. 실패한 갱신은 8배까지 간격을 늘리고 프록시 캐시는 총량과 개수 한도를 둔다. 데이터가 준 링크는 모두 safeExternalHref를 거친다.
- violated_rule: AG-DOM-WRITER, P1045
- prevention: 단위 검사가 같은 빌드에서는 알림이 없고 죽은 청크는 한 번만 부르는지, 200분 지난 데이터에 알림과 배지가 뜨는지 확인하고, 스케줄러 모델 검사에 실패 이벤트와 백오프 불변식을 더했다.
- verification/residual: ci-esm-core-unit-check, ci-service-worker-cache-policy-check, ci-sa-03-sw-controller-fixture, ci-proxy-continuity-check, ci-refresh-scheduler-model-check, ci-knowledge-corpus-check. 라이브 deployment.json 형식(파일 412개)과 대조했다. 실제 배포 전환은 push 뒤 확인 대상이다.
- files: src/app/deploy-revision.js, src/app/router.js, sw.js, js/aio-data.js, js/aio-ui.js, src/ui/components/data-status-surface.js, src/ui/components/home-status-surface.js, src/app/refresh-scheduler.js, src/data/providers/proxy-transport.js

## P2970 - v60.99 - 공유 AI 지출에 하루 상한이 없고 원장이 값 하나에 담김 (2026-12-10)

- symptom/reproduction: target 모드에서는 월 목표를 넘어도 요청이 계속 나갔고, 도구 단계 연속 요청은 일일 횟수에서 면제돼 한 연결이 하루 지출을 제한 없이 늘릴 수 있었다. Actions 자동 요청과 브라우저 요청이 같은 일일 횟수를 나눠 써 한쪽이 다른 쪽을 멈출 수 있었다.
- root_cause: 일일 한도는 요청 횟수뿐이었고 금액 기준이 없었다. 연속 요청 면제에 원 요청 확인과 개수 제한이 없었다. 원장은 Durable Object 값 하나를 매 예약마다 통째로 다시 썼다. Worker는 upstream의 Retry-After를 버렸고 /health는 Origin 없는 호출마다 연결별 조회를 했다.
- fix: 하루 금액 상한(브라우저 20달러, 연결당 10달러, 자동 10달러)을 target 모드에도 적용한다. 연속 요청 면제는 같은 연결의 원 요청이 있을 때 시도당 4개까지다. 자동 요청은 전용 일일 버킷을 쓴다. 원장은 작은 카운터 값과 예약별 키로 나누고 한 트랜잭션으로 쓰며 옛 값은 7일 동안 남긴다. Retry-After를 전달하고 /health는 공통 답을 메모한다. rss2json 중계를 닫고 rsshub는 등록된 텔레그램 채널 경로만 허용한다. 일일 횟수 상한은 600과 연결당 300으로 다시 정했다.
- violated_rule: P1353 금액 원장
- prevention: Worker 계약 테스트가 하루 상한, 연속 요청 계산, 버킷 분리, 저장 구조 이관과 트랜잭션 원자성을 옛 코드로는 실패하는 사례로 재생하고, 원장 모델 검사에 예약 행 저장 누락 변형을 더했다.
- verification/residual: node worker/ai-contract.test.mjs(339 assertions), ci-worker-proxy-check, ci-ai-ledger-model-check, ci-proxy-continuity-check, ci-cloudflare-deployment-contract-check. Worker 배포와 실제 지출 확인은 소유자 승인 뒤 대상이다.
- files: cloudflare-worker-proxy.js, worker/ai-budget.mjs, worker/wrangler.proxy.toml, worker/ai-contract.test.mjs, scripts/ci-ai-ledger-model-check.mjs, scripts/ci-worker-proxy-check.mjs, worker/README.md

## P2969 - v60.99 - 디스패치 토큰 만료와 Worker 정지가 조용히 지나감 (2026-12-10)

- symptom/reproduction: 데이터 플레인 Worker의 디스패치 토큰이 2027-01-09에 만료되면 모든 생산 workflow가 멈추지만 감시는 경고만 냈다. 12/10 09:50 실행이 수렴 job으로 33분 50초 걸려 10:20 슬롯이 빠졌고, 종목 하나의 시세 실패가 16개 전체 스냅샷 게시를 막았다.
- root_cause: 디스패치 영수증에 GitHub 응답의 HTTP 등급과 토큰 만료 시각이 없었고, 감시는 디스패처 상태를 warning으로만 다뤘다. 슬롯 판정은 생산 job이 끝난 수렴 중 실행도 진행 중으로 봤다. 빠른 시세는 전부 아니면 게시하지 않았고 /health는 호출마다 KV 4개를 읽으며 요청 제한이 없었다.
- fix: 영수증에 httpClass, lastAcceptedAt, tokenExpiresAt을 싣고 dispatchAlertVerdict가 토큰 거부, 65분 무수락, 만료 21일 전을 감시 오류로 올린다. 배포 workflow는 토큰이 거부되면 다시 게시한다. 생산 job이 끝난 실행은 다음 슬롯을 막지 않는다. 빠른 시세는 16개 중 12개 이상 응답하면 나머지를 직전 값으로 채워 게시하고 자기 관측 시각으로 등급을 다시 매긴다. /health는 15초 메모와 IP당 분당 120회 제한을 둔다. 주간 점검은 수집기 하나가 실패해도 이슈를 남긴다.
- violated_rule: P1578 디스패처 관측
- prevention: 데이터 플레인 계약 검사가 수렴 중 슬롯, 일부 실패 게시, 요청 제한, 토큰 등급 판정을 옛 Worker로는 실패하는 사례로 재생한다.
- verification/residual: ci-data-plane-contract-check, ci-cloudflare-deployment-contract-check, ci-operations-weekly-review-check, ci-operator-secrets-contract-check. Worker 배포와 배포 뒤 /health 확인은 소유자 승인 뒤 대상이다.
- files: worker/data-plane.js, worker/wrangler.example.toml, scripts/ci-external-pipeline-check.mjs, .github/workflows/deploy-data-plane.yml, .github/workflows/operations-weekly-review.yml, scripts/build-operations-weekly-review.mjs, scripts/lib/operations-weekly-review.mjs, _context/OPERATOR-RUNBOOK.md

## P2968 - v60.99 - 항상 빨간 감시와 덮이는 push CI 경보 (2026-12-10)

- symptom/reproduction: 데이터 감시는 AAII 설문 같은 참고 행 하나로 계속 실패했고, 감시 이슈 #4는 댓글 242개가 쌓였다. 12/09 v60.95 push CI 실패는 18.5시간 동안 경보가 없었다.
- root_cause: 감시가 사람이 기록할 참고 값과 파이프라인 정지를 한 판정으로 묶었다. 경보는 workflow별 최신 실행 하나만 봐서 20분마다 도는 데이터 CI가 push CI 실패를 덮었고, 실패와 복구마다 같은 이슈를 다시 열고 댓글을 달았다. 감시나 갱신이 아예 돌지 않는 경우를 보는 장치가 없었다.
- fix: 경보 로직을 scripts/operations-alert/reconcile.mjs로 옮겼다. CI는 push와 dispatch를 다른 키로 보고, 닫힌 이슈는 다시 열지 않으며 상태가 바뀔 때만 댓글을 단다. PIPELINE-DOWN 이슈는 감시 2회 연속 실패, 감시 180분 중단, 갱신 성공 180분 부재에 열리고 저장소 소유자에게 배정된다. 참고 값과 수동 표 기한은 배정 없는 정기 관리 이슈 하나로 모은다. 감시가 다시 돌리는 데이터 게이트는 발행 가드만 판정을 빨갛게 만든다. 브라우저 감시의 고정 데이터 재고정은 감시 성공과 분리했다.
- violated_rule: P1598 경보 계약
- prevention: workspace 계약 검사가 옛 인라인 스크립트로는 실패하는 경보 사례(dispatch 뒤의 push 실패, 닫힌 이슈 재사용, 감시 판정 분리)를 재생한다.
- verification/residual: ci-workspace-contract-check, ci-pipeline-semantics-check, ci-operations-slo-window-check, ci-browser-data-fixture-check, ci-rendered-copy-lint-check, ci-qa-runner-behavior-check. 실제 이슈 생성과 배정 메일은 push 뒤 확인 대상이다.
- files: scripts/operations-alert/reconcile.mjs, scripts/operations-alert/upkeep.mjs, .github/workflows/operations-alert.yml, .github/workflows/data-watchdog.yml, .github/workflows/watchdog-browser.yml, scripts/build-operations-slo-window.mjs, scripts/ci-rendered-copy-lint-check.mjs

## P2967 - v60.99 - 참고 검사 하나와 통과 못한 코드가 시세 발행 전체를 멈춤 (2026-12-10)

- symptom/reproduction: 12/04 03:52-05:46Z와 12/09-12/10 약 8시간 동안 refresh-data 데이터 커밋이 모두 거부되거나 데이터 CI에서 실패해 라이브 데이터가 멈췄다. 12/10에는 한국은행 수동 일정 유예 만료 하나가 시세 발행을 막았고, 빨간 push CI 뒤에는 새 코드가 만든 자료를 옛 코드의 게이트가 거부했다.
- root_cause: 데이터 실행의 데이터 게이트 55개가 모두 발행을 막았고, 그중 다수는 일정·문장·운영 상태처럼 시세와 무관한 검사였다. 생산 workflow는 main HEAD 코드를 그대로 실행했지만 데이터 CI와 Pages는 마지막으로 통과한 코드에 데이터를 얹어 검증해 생산 코드와 판정 코드가 달랐다. Telegram 수집 실패도 커밋 조건에 묶여 있었다.
- fix: 데이터 게이트마다 publishGuard를 선언하고 데이터 실행과 감시 재실행에서는 가드 11개만 막는다. 나머지 실패는 ADVISORY로 보고되고 보류 목록을 거쳐 이슈 하나로 올라간다. 의미 검사의 참고 값 18개는 reference 차선으로 표시만 한다. 생산 workflow는 첫 단계에서 최신 push CI가 실패로 끝났으면 작업 트리 코드를 마지막 통과 코드로 바꾼다. Telegram 수집이 실패하면 직전 게시본을 유지하고 나머지를 커밋한다.
- violated_rule: QA-PIPELINE-ARCHITECTURE Data Refresh Boundary
- prevention: 계약 검사가 모든 데이터 게이트의 publishGuard 선언과 핵심 가드 7개 유지를 요구하고, 발행 경로 검사가 세 생산 job의 인증 코드 단계 위치를 요구한다.
- verification/residual: ci-qa-runner-behavior-check(가드 아닌 실패는 데이터 실행·감시에서 exit 0과 보류 목록, 가드 실패는 exit 1), ci-publish-data-commit-check(임시 저장소에서 통과 코드로 교체 후 후보와 커밋이 데이터만 담음), ci-qa-pipeline-contract-check, ci-data-pipeline-contract-check. 실제 push CI 목록으로 12/10 06:30Z를 재현하면 65f817bab로 내려간다. 실제 Actions 실행은 push 뒤 확인 대상이다.
- files: scripts/lib/qa-live-data.mjs, scripts/qa-runner.mjs, architecture/qa-pipeline.json, scripts/use-certified-code.mjs, scripts/report-held-checks.mjs, scripts/lib/lane-quarantine.mjs, scripts/ci-artifact-semantics-check.mjs, .github/workflows/refresh-data.yml, .github/workflows/refresh-screener.yml, .github/workflows/event-briefs.yml

## P2966 - v60.98 - 모바일 시황 첫 화면의 지표 중복이 Pages 배포를 막음 (2026-12-10)

- symptom/reproduction: v60.97 main CI의 browser-screen-structure에서 market-news-timeline phone의 charsAbove가 기준 426에서 467로 늘어 브라우저 검증과 Pages 배포가 중단됐다.
- root_cause: 시황 첫 문단은 회차의 요약 뒤에 하단 회차 카드가 이미 표시하는 지표 이름과 등락 수치를 다시 열거했다.
- fix: 첫 문단은 회차와 지표 움직임을 한 문장으로 요약하며, 개별 지표와 등락은 회차 카드에서 읽는다.
- violated_rule: DESIGN §6.1-1 첫 화면 경중
- prevention: 고정 데이터 전체 화면 구조 게이트에서 뉴스 시황의 모바일 첫 화면 분량을 기존 기준과 비교한다.
- verification/residual: ci-screen-structure-check — 고정 데이터, market-news 데스크톱 및 모바일
- files: src/domain/market/story/market-timeline.js, src/ui/pages/news.js

## P2965 - v60.97 - 캐시와 발표 예고가 새 시장 자료로 집계됨 (2026-12-10)

- symptom/reproduction: 운영 상태는 캐시된 BLS 8개를 이번에 새로 수집했다고 기록했다. 발표 감시는 지난달 실적이나 발표 전 예고로 이번 발표 결과를 채웠다. 고용 일정에는 12월 4일 이후 날짜가 없었지만 일정 전체가 정상으로 기록됐다.
- root_cause: 수집 영수증이 재사용 가능한 값과 실제 요청을 같은 성공으로 세고, 발표 감시는 기사 발행 시각과 실측 수치를 확인하지 않았다. 매크로 카드의 UTC 고정 시각은 뉴욕 발표 시각과 달랐다.
- fix: 수집 영수증에 실제 갱신과 캐시, 비교 기간 결측을 반영한다. 감시는 발표 시각 이후 결과를 요구하고 다음 일정 결손을 알린다. BLS와 발표 카드는 같은 뉴욕 발표 시각을 사용한다.
- violated_rule: R640, P1256 수집 영수증 계약
- prevention: 실제 소스 시각, 발표 전 예고와 날짜가 다른 실측, 서머타임 경계 및 다음 일정 소실을 기존 실행 게이트에서 재생한다.
- verification/residual: ci-operations-status-check, ci-day-cause-check, ci-data-pipeline-contract-check, ci-event-briefs-check
- files: scripts/producer/receipts.mjs, scripts/lib/domain-receipt.mjs, scripts/lib/published-completeness.mjs, scripts/lib/macro-sources.mjs, scripts/lib/official-calendars.mjs, src/domain/briefing/macro-releases.js

## P2964 - v60.96 - FOMC 발표 후 오래된 정책금리 참조가 장 데이터 발행을 막음 (2026-12-10)

- symptom/reproduction: 12/10 새벽 이후 refresh-data 후보가 연속 거부됐고 FRED 기반 연준 결정은 인상 성명과 달리 동결을 표시했다.
- root_cause: 게시 감사가 참고치 상태 검사 외에 수동 Fed·BOK 레지스트리 유효성을 다시 요구했고, 데이터 생산자는 회의일 FRED 관측값을 성명과 대조하지 않았다.
- fix: 공식 성명 브리프와 한국은행 자동 검증값을 감사에 연결하고, 게시 판정에서 참고치와 핵심 스냅샷의 실패를 분리했다. 같은 회의의 공표된 목표 범위를 대상 시각 이후에 사용한다.
- violated_rule: R643
- prevention: 성명 없는 회의일과 공표 전 시각은 결정으로 승격되지 않으며, 공식 성명과 충돌하는 회의일 관측값은 공식 성명을 따른다.
- verification/residual: ci-event-briefs-check, ci-data-refresh-audit, ci-artifact-semantics-check
- files: scripts/ci-data-refresh-audit.mjs, scripts/lib/official-calendars.mjs, scripts/fetch-data.mjs, scripts/fetch-event-briefs.mjs, js/aio-core.js, src/ui/pages/market.js

## P2963 - v60.95 - 12/9 전 화면 대조에서 나온 수치와 어긋나는 문장 묶음 (2026-12-09)

- symptom/reproduction: 오늘 '나스닥 100은 1일 연속 올랐지만 이동평균선은 모두 아래이고, 20일선·50일선·200일선은 아직 아래입니다', '앤트로픽 자금 조달·실적·자금 조달이 이유', 확인 상승일 뒤 오른 폭을 모두 내줬는데 '반등이 한 단계 올라섰고', 변동성이 커졌는데 '변동은 평소보다 낮습니다', '극단 공포까지 -5', 200일선 위 59.8%를 60%로 찍고 옆에 '60% 이상이면 양호', 러셀 2000 카드 '돌파 수용' 아래 '직전 고점을 넘어야', 실적 전망 '$2,825 - $2,875 (단위: 백만 달러)', 04:00 발표를 '오늘 밤', 브리핑 AI 글 '이 움직임은의', 코스피 -1.27%를 '소폭', 주문·주가 '같은 방향'인데 분야 절반 하락, -0.2%를 '돈이 빠졌습니다'.
- root_cause: 문장 규칙이 하루 연속·선 전부 아래·같은 종류 이유 중복·신호 뒤 반납·반올림이 기준선을 넘는 경우·조용한 날을 따로 다루지 않았고, AI 글 검증은 근거 꼬리표를 명사로 쓴 문장을 막지 않았다.
- fix: 경우별 문장 규칙을 고침(home-face ladderSaid, rebound-track, day-narrative kindsSaid, fall-rebound-said, bridges cooling-range, sentiment-model, market-read breadthDigits, market-candles 머리 단어, brief-read 단위 표기, briefing-read 내일 새벽), market-analysis-validate에 evidence-tag-as-noun 차단, 한국 크기 단어·테마 자금 문장·AI 공급망 방향 판정 수정.
- violated_rule: C1
- prevention: ci-event-briefs-check의 단위 범위 단언, 한국·테마 단위 사례, market-analysis-validate의 꼬리표 검사.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs && node scripts/ci-market-story-check.mjs && node scripts/ci-event-briefs-check.mjs
- files: src/ui/components/home-face.js, src/domain/market/story/rebound-track.js, src/domain/market/story/day-narrative.js, src/domain/market/story/fall-rebound-said.js, src/domain/market/story/bridges.js, src/domain/market/sentiment/sentiment-model.js, src/domain/briefing/market-read.js, src/domain/briefing/brief-read.js, src/ui/components/briefing-read.js, src/ui/components/market-candles.js, scripts/lib/market-analysis-validate.mjs

## P2962 - v60.95 - 라이브 데이터 화면 감시가 12/1부터 실패(머리 문장 길이·중복·빠진 요소) (2026-12-08)

- symptom/reproduction: 라이브 데이터로 돌리면 face-words 46건, screen-structure 15건이 실패했다: 머리 문장 45자 초과, 한 문장이 여러 보기에 반복, 첫 화면에 이유·다음 확인 없음, 브리핑·포트폴리오에 머리 문장 없음, 풀이 없는 용어, 내린 묶음으로 돈이 갔다는 테마 문장, 투자 심리 블록 8개.
- root_cause: 문장 만드는 곳이 고정 자료의 값 길이에 맞춰져 있었고, 뉴스 세 보기가 한 머리를 같이 썼으며, 순환 문장은 받는 쪽의 부호를 보지 않았다. 게이트는 어떤 문장이 걸렸는지 출력하지 않았다.
- fix: 화면별 머리를 두 문장으로 나누고 길이 대비책을 넣음, 뉴스 시황·전체 뉴스에 자기 머리, 브리핑 머리를 AI 문단 위로, 여러 통화 포트폴리오는 한 통화로 읽음, 받는 묶음도 내렸으면 덜 내렸다고 말함, 심리 연결 줄을 판정 카드 안으로, 게이트가 걸린 문장을 출력.
- violated_rule: C1
- prevention: watchdog-browser.yml의 라이브 게이트, ci-screen-structure-check 실패 메시지의 문장 출력.
- verification/residual: node scripts/ci-screen-structure-check.mjs --face-words --live-data
- files: src/domain/content/screen-tie-words.js, src/domain/themes/theme-read.js, src/domain/market/story/day-narrative.js, src/ui/pages/news.js, src/ui/components/sentiment-board.js, src/domain/portfolio/hero-totals.js, index.html, scripts/ci-screen-structure-check.mjs

## P2961 - v60.95 - AI 읽기가 지난 세션 가격을 인용하고, 문장당 수치가 넘치고, 한 번 막히면 계속 비어 있음 (2026-12-08)

- symptom/reproduction: 뉴스 읽기가 12/7 마감 뒤에도 12/4 가격을 썼다. 시장 폭·금리·차트·테마 읽기에 수치 4개 이상인 문장이 있어 라이브 화면 감시가 실패했다. 매크로 읽기는 길이 초과로 10시간 비어 있었다.
- root_cause: 뉴스 묶음은 기간 밖 세션의 움직임도 받았고 묶음당 한 번만 읽었다. 프롬프트에 문장당 수치 한도가 없었다. 검증에 막힌 키는 사실이 바뀔 때까지 다시 묻지 않았다.
- fix: 뉴스 사실은 묶음 기간 30시간 안에 마감한 세션만, 세션이 바뀌면 다시 읽음. 문장당 수치 3개 초과는 style 사유로 한 번 다시 쓰게 하고 게시는 막지 않음. 검증 차단 키는 3시간 뒤 재시도. 길이 초과 안내에 현재/한도 글자 수.
- violated_rule: C1
- prevention: ci-screen-reading-check v60.95 6건.
- verification/residual: node scripts/ci-screen-reading-check.mjs
- files: scripts/lib/screen-reading.mjs, scripts/producer/screen-readings.mjs, src/ai/reading/reading-core.js, scripts/ci-screen-reading-check.mjs

## P2960 - v60.95 - 반등 확인 신호·다른 시장 확인·다음 확인·세션 문장이 실제 흐름을 놓침 (2026-12-08)

- symptom/reproduction: 12/7 종가가 11/30 확인 신호 전날 종가 아래인데 화면은 단서 없이 확인이라 했다. 비트코인은 저점 뒤 -19%인데 자료 없음으로 빠져 3/5로 셌다. 다음 확인은 12/10 CPI만 말하고 그 전 FOMC 결정이 없었다. 12/4 주도주 하락이 12/7 시장 전체로 번진 것을 잇는 문장이 없었고, 진단 문장(고점 대비 격차)을 AI 읽기가 그날 움직임으로 읽어 세션 문장과 반대로 썼다. 한국장 문장은 다음 한국장이 하락을 반영한다고 단정했다(12/8 코스피 +2.0%).
- root_cause: 확인 신호는 저점을 깨기 전까지 한 상태뿐이었다. 비트코인은 진행 중인 날이 늘 직전 종가를 이어 받아 매번 자료 없음이 됐다. 금리 경로의 다음 확인은 물가 발표만 골랐다. 세션 모양은 직전 세션과 비교하지 않았고, 진단 문장은 기준(고점 대비)을 말하지 않았다.
- fix: rally-attempt에 eroded(상승분 반납) 상태와 문장, rebound-quality는 이미 저점 아래면 미확인 유지, nextInflationRelease는 그 전 금리 결정을 함께 말함, session-read는 주도주 세션 뒤 넓은 세션에 번짐 문장, 진단 문장에 고점 대비로, 한국장 대기 문장을 중립으로, 지수 카드의 넘은 선 날짜에 연도.
- violated_rule: C1
- prevention: ci-market-story-check v60.95 3건, ci-market-reading-defects-check v60.95 1건, ci-esm-core-unit-check 카드 날짜 단언.
- verification/residual: node scripts/ci-market-story-check.mjs && node scripts/ci-market-reading-defects-check.mjs
- files: src/domain/market/regime/rally-attempt.js, src/domain/market/story/rebound-quality.js, src/domain/market/story/cross-market.js, src/domain/market/story/session-read.js, src/domain/market/story/market-story.js, src/domain/content/rebound-words.js, src/domain/content/korea-link-words.js, src/domain/technical/market-charts.js

## P2959 - v60.95 - 감시가 갱신 멈춤을 6시간 뒤에야 잡고, 멈춘 실행 때문에 건너뛴 슬롯은 통과로 봄 (2026-12-08)

- symptom/reproduction: 12/7 미국장 마감이 6시간 늦게 반영됐는데 감시는 데이터 나이 360분을 넘긴 12/8 09:35 UTC에야 실패했다. 스케줄러가 workflow-active로 17시간 건너뛰는 동안 dispatch 관측 검사는 통과였다.
- root_cause: 신선도 기한 360분은 갱신이 4~6시간 간격이던 때의 값이었다(지금은 30분, 커밋 간격 95%가 60분 이내). 마감한 세션이 원장에 있는지 보는 검사가 없었고, workflow-active는 데이터 나이와 무관하게 정상으로 셌다.
- fix: 기한을 150분으로 줄이고(채널 파일은 360분 유지), published-completeness에 미국·한국 최신 마감 세션이 150분 뒤에도 원장에 없으면 실패하는 검사를, 외부 감시에 workflow-active인데 데이터가 90분 넘게 낡으면 실패하는 검사를 넣었다.
- violated_rule: C4
- prevention: ci-day-cause-check의 ledgerAt 단언 4건, ci-data-pipeline-contract-check의 150분 단언.
- verification/residual: node scripts/ci-day-cause-check.mjs && node scripts/ci-data-pipeline-contract-check.mjs
- files: scripts/lib/published-completeness.mjs, scripts/ci-external-pipeline-check.mjs, .github/workflows/data-watchdog.yml, scripts/ci-data-pipeline-contract-check.mjs, scripts/ci-day-cause-check.mjs

## P2958 - v60.94 - 지수 카드가 넘지 않은 직전 고점을 '넘어'라고 말하고, 미국 카드 가격에서 $가 빠짐 (2026-12-08)

- symptom/reproduction: 12/7 종가 QQQ 644.16 카드가 "직전 고점(672.16)을 넘어 반등이 추세로 바뀌는 자리입니다"라고 썼다. 같은 화면 머리글은 "어느 지수도 직전 고점을 넘지 못해"와 "나스닥 100·S&P 500·러셀 2000은 직전 고점 위에 자리 잡았습니다"를 나란히 썼다. v60.93 이후 미국 지수 카드의 종가·약화 가격에서 $가 빠졌다.
- root_cause: 카드의 상태(돌파 수용)는 종가가 최근 넘은 선(더 낮은 앞선 고점)에 대한 것인데, 문장은 다른 값인 현재 유효한 직전 고점(reading.resistance)을 그 자리에 넣었다. 머리글도 두 가지 다른 고점을 같은 말 '직전 고점'으로 불렀다. $ 누락은 v60.93 편집 스크립트의 String.replace가 치환 문자열의 '$$'를 '$' 하나로 바꾼 것이다.
- fix: market-charts.js cardReadLine: 일봉 카드는 넘은 선 자체를 말한다("11/13 고점($640.1) 위로 올라와 지키고 있습니다. 추세가 돌아서려면 직전 고점($672.16)도 넘어야 합니다"). 이탈도 깨진 선을 말한다. 머리글의 경계 표현은 '앞선 고점·저점'으로 바꿔 확인 문장의 '직전 고점'과 구분했다. market-candles.js priceOf에 $를 되돌렸다.
- violated_rule: C16
- prevention: ci-esm-core-unit-check 'v60.94 a bars card states its boundary against the line it crossed', 'v60.94 a lost line is the one the close crossed'; ci-chart-scale-browser-check는 펀드 카드 가격에 $가 있고 포인트 지수 카드에는 없는지 본다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs && node scripts/ci-chart-scale-browser-check.mjs
- files: src/domain/technical/market-charts.js, src/ui/components/market-candles.js, scripts/ci-esm-core-unit-check.mjs, scripts/ci-chart-scale-browser-check.mjs

## P2957 - v60.94 - 대기 상태로 남은 실행 하나가 시장·뉴스 갱신을 17시간 막음 (2026-12-08)

- symptom/reproduction: 12/7 19:20 UTC에 걸린 refresh-data 실행이 작업 없이 'queued'로 남았다(GitHub가 취소도 거부). 그 뒤 30분마다의 스케줄러 호출이 모두 workflow-active로 건너뛰어, 갱신은 GitHub 자체 예약 2회(12/7 20:57, 12/8 03:11 UTC)뿐이었다. 12/8 12:16 KST 이후 한국장 마감과 뉴스가 9시간 40분 동안 발행되지 않았고, 홈 한국장 문장은 12/7 기준으로 남았다.
- root_cause: worker/data-plane.js의 dispatch는 끝나지 않은 실행이 하나라도 있으면 나이와 무관하게 실행 중으로 보았다. 작업 제한 시간(45분)을 한참 넘긴 실행도 영원히 슬롯을 막았다.
- fix: 끝나지 않은 실행이라도 시작 뒤 120분(ACTIVE_RUN_MAX_MS)을 넘으면 실행 중으로 세지 않고 dispatch하며, 영수증에 abandonedRunId를 남긴다. 시작 시각을 읽을 수 없는 실행은 그대로 실행 중으로 본다. 당일 조치로 수동 갱신을 한 번 걸었다.
- violated_rule: C4
- prevention: ci-data-plane-contract-check 'v60.94 a run queued past the job time limit…', '…a live run beside an abandoned one still holds the slot' 두 단언.
- verification/residual: node scripts/ci-data-plane-contract-check.mjs
- files: worker/data-plane.js, scripts/ci-data-plane-contract-check.mjs

## P2956 - v60.93 - 홈 장중 차트가 카드 밖으로 넘치고, 기술적 분석 지수 차트가 작고 한국 지수만 다른 그림으로 그려짐 (2026-12-07)

- symptom/reproduction: 오늘 화면 머리 카드의 지수 4개 장중 차트가 카드 아래로 39px 넘쳐 실시간 수치 줄과 '시장 상태' 칩 위에 겹쳤다. 실시간 줄이 두 줄로 넘어가면 칩이 윗줄에 붙었다. 기술적 분석의 지수 차트는 한 줄 4개(차트 폭 약 260px)라 읽기 어려웠고, 코스피·코스닥 카드만 14개월 종가 선에 세로 눈금 1개, 떠 있는 이동평균 이름표(하나는 잘림), 현재가 표시 없음으로 그려져 미국 카드(최근 90거래일 캔들)와 기간·형식이 달랐다. 모든 지수 카드에 이동평균 6개와 추세 면·매물대가 이름 없이 그려졌다.
- root_cause: 홈 차트 칸은 높이 56px 그리드인데 행 높이를 정하지 않아 자동 행이 SVG의 고유 비율(300:120, 폭 239px에서 95px)을 따랐고 SVG가 overflow: visible이었다. 기본 높이 96px에서는 우연히 비율과 맞아 드러나지 않았다. 실시간 줄은 행 간격이 0이었다. 지수 카드는 펀드 기호가 있는 카드만 일봉을 받았고, 한국 지수는 기호가 없어 종가 기록 전체를 다른 부품(선 차트)으로 그렸다. 카드형 차트는 범례를 건너뛰게 돼 있었다.
- fix: v2-today.css: 차트 칸에 grid-template-rows: minmax(0, 1fr), SVG는 칸에 절대 배치하고 넘침을 자른다. 실시간 줄에 행 간격 6px. market-candles.js: 카드 명세에 차트 원천(chart)을 따로 두어 코스피·코스닥은 지수 자체 일봉(^KS11, ^KQ11)으로 같은 캔들 카드를 그리고 축은 정수 포인트로 읽는다(열기 버튼은 없음). 지수 카드 그리드는 2열, 차트 높이 380px(INDEX_CARD_PRICE_PX), 대표 종목 카드는 260px 유지. 일봉이 오지 않을 때의 종가 선도 최근 130거래일만 그린다. stock-chart-layers.js: 카드형 차트도 legendHost에 범례를 쓴다(이동평균 5·10·20·50·100·200, 상승·하락 추세, 매물대·POC, 거래량 평균). macro-board.js: 사분면 세로축 글자가 2px 잘리던 위치를 안으로 옮김.
- violated_rule: C16
- prevention: ci-chart-scale-browser-check: 홈 지수 카드마다 장중 차트가 카드 밖으로 나가면 실패(spill ≤ 0), 지수 캔들 카드 6개(한국 지수 일봉 포함), 카드마다 범례 항목 3개 이상, 지수 차트 높이 360px 이상·넓은 화면 폭 440px 이상. 6개 화면 폭·테마 조합에서 통과.
- verification/residual: node scripts/ci-chart-scale-browser-check.mjs; 라이브 시세 응답을 연결한 로컬 화면을 1440·820·390 폭에서 캡처해 직접 확인(홈 카드 차트 56px 안, 지수 카드 516x380, 코스피·코스닥 캔들). 14개 화면 × 3개 폭의 넘침·잘림·겹침 자동 측정에서 남은 실제 결함 없음.
- files: src/ui/styles/v2-today.css, src/ui/styles/chart-quality.css, src/ui/components/market-candles.js, src/ui/components/stock-chart-layers.js, src/ui/components/macro-board.js, src/ui/pages/charts.js, scripts/ci-chart-scale-browser-check.mjs

## P2955 - v60.93 - 18일 지난 펀드 자금 주간 자료를 현재형으로 말함 (2026-12-07)

- symptom/reproduction: 투자 심리 › 자금 흐름과 포지션이 12/6에 "11/18까지 한 주 … 현금성·채권 자금이 주식으로 옮겨 가는 쪽입니다."라고 썼다. 그 사이 11/20과 12/4 급락이 있었고 자료는 그 뒤를 담지 않는다.
- root_cause: 행마다 갱신 기한(10일)이 지나면 날짜 옆에 '갱신 전'을 붙이지만, 위의 요약 문장(fundFlowRead)은 그 표시를 보지 않고 항상 현재형으로 썼다.
- fix: fund-flow-read.js: 행 가운데 갱신 전인 것이 있으면 "…이었습니다."로 쓰고, 지금의 방향을 말하는 문장은 빼고 "이후 주간 자료는 아직 없습니다."를 붙인다.
- violated_rule: C16
- prevention: scripts/unit-cases/market-state-face.mjs 'v60.93 a week past its refresh window is told as that week' 단언.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs
- files: src/domain/market/sentiment/fund-flow-read.js, scripts/unit-cases/market-state-face.mjs

## P2954 - v60.92 - 같은 세션을 두고 화면 문장이 서로 반대로 읽힘 (금리 부담, 테마 선두, 오늘의 이유, 매크로 부담 목록) (2026-12-06)

- symptom/reproduction: 매크로 "금리 부담이 하락에 겹쳤습니다" 대 금리와 환율 "금리 쪽에서 더해진 부담은 없습니다". 테마 요약 "5거래일로 보면 AI 인프라가 여전히 앞서" 아래 표는 사이버보안 +25.0%·AI 인프라 +5.6%. 오늘 "전망 상향·실적이 그날 큰 움직임의 이유였습니다" 아래 네 행 중 셋이 "뚜렷한 개별 소식 없이". 매크로 머리글 부담 목록에 "금리"가 있는데 카드는 "금리 중립"(부담인 것은 통화정책 칩).
- root_cause: 두 금리 문장은 서로 다른 잣대(2년물 경로 한 달 변화, 10년물 20거래일)를 같은 말 "금리 부담"으로 불렀다. 테마 문장은 "전체 중앙값보다 위"를 "앞서"로 썼다. 이유 문장은 이유 있는 행이 소수여도 전체의 이유로 말했다. 부담 목록은 칩이 아니라 주제 이름을 썼다.
- fix: screen-tie-words.js: 매크로는 "금리 경로(2년물)… 인상 쪽으로 옮겨 간 정책 기대가 하락에 겹쳤습니다", 금리와 환율은 "장기 금리 쪽에서 더해진 부담은 없습니다". theme-read.js: "아직 테마 전체보다 위에 있어". day-narrative.js kindsSaid: 이유 있는 행이 절반 미만이면 "…은 일부 움직임의 이유였고, 나머지는 뚜렷한 개별 소식이 없었습니다". macro-chapters.js burdenName: 중립 칩과 부담 칩이 함께 있으면 부담 칩의 이름(통화정책)을 쓴다.
- violated_rule: C16
- prevention: ci-day-cause-check "v60.91 kinds line…" 두 단언, scripts/unit-cases/theme-read.mjs의 요약 문장 단언.
- verification/residual: node scripts/ci-day-cause-check.mjs && node scripts/ci-esm-core-unit-check.mjs
- files: src/domain/content/screen-tie-words.js, src/domain/themes/theme-read.js, src/domain/market/story/day-narrative.js, src/ui/components/macro-chapters.js, scripts/unit-cases/theme-read.mjs

## P2953 - v60.92 - 발행된 하루 자료가 빠짐없는지 보는 검사가 없어 원인 소실·자산 누락·발표 결과 누락이 경보 없이 지나감 (2026-12-06)

- symptom/reproduction: 12/6 라이브 원장은 12/4 세션 순위 움직임 9건 모두 원인이 없었고 비트코인·이더리움 가격 사실이 없었으며 12/3 ISM 서비스업 결과가 없었다. 어떤 게이트도 실패하지 않았다.
- root_cause: 기존 게이트는 구조와 고정 예시만 검사하고, 발행된 실자료가 완결한지는 읽지 않았다.
- fix: scripts/lib/published-completeness.mjs가 market-day.json·macro-calendar.json·data.json에서 빠진 것을 센다: 가격 사실 없는 원장 자산, 순위 움직임 3건 이상인데 원인 0건(실패), ±8% 이상인데 이유 없는 종목, 발표일이 지났는데 결과 없는 일정(경고). 자료 감시(ci-external-pipeline-check)의 pages-published-completeness 검사로 연결했다. 12/6 11:22Z 원장에서는 실패 2건, 12/5 17:21Z 원장에서는 통과한다.
- violated_rule: C16
- prevention: ci-day-cause-check "v60.91 published completeness…"가 12/6 모양(실패 2, 경고 2)과 토요일 모양(통과)을 검사한다.
- verification/residual: node scripts/ci-day-cause-check.mjs
- files: scripts/lib/published-completeness.mjs, scripts/ci-external-pipeline-check.mjs, scripts/ci-day-cause-check.mjs

## P2952 - v60.91 - AI 화면 읽기가 공급자 장애 뒤 주말 내내 막힌 채 남고, 정규장 밖 시간을 "선물만 거래"로 표기 (2026-12-06)

- symptom/reproduction: 공급자가 복구된 뒤에도 화면 읽기 5개(시장 폭·매크로·한국·심리·금리와 환율·차트 중)가 blocked-key-held로 남았다. 12/6 21:00 ET(12/7 11:00 KST)부터 일부 미국 거래소가 주식 야간 거래를 시작하는데 화면은 그 시간을 "선물만 거래"로 적는다.
- root_cause: 공급자 실패로 막힌 키는 입력이 바뀔 때까지 다시 묻지 않았고 주말에는 입력이 바뀌지 않는다. 세션 표기는 04:00~20:00 ET 밖을 선물 전용으로 가정했다.
- fix: screen-readings.mjs: 공급자 실패로 막힌 키는 마지막 시도 3시간 뒤 다시 묻는다(SCREEN_READING_PROVIDER_HOLD_MS). session-bridge.js 표기를 "미국 정규장 시작 전"·"미국 정규장 마감 후"로 바꿨다(야간 시세는 싣지 않으므로 정규장 위치만 말한다).
- violated_rule: C16
- prevention: ci-screen-reading-check "v60.91 a key the provider failed on is asked again once the hold has passed", ci-market-session-contract-check 표기 단언.
- verification/residual: node scripts/ci-screen-reading-check.mjs && node scripts/ci-market-session-contract-check.mjs
- files: scripts/producer/screen-readings.mjs, scripts/ci-screen-reading-check.mjs, src/domain/market/session/session-bridge.js, scripts/ci-market-session-contract-check.mjs, scripts/ci-artifact-refresh-path-check.mjs

## P2951 - v60.91 - 기술적 분석 카드의 직전 고점·저점이 이미 종가로 뚫린 옛 가격을 가리킴 (2026-12-06)

- symptom/reproduction: 12/4 코스피 카드가 "3/4 직전 저점을 지키고 있지만 … 직전 고점(5,371)", 지지 5,094라고 썼다. 5,094 아래로 11/6·11/9·11/20에 마감했고 12/3 종가 5,518은 5,371 위다. 코스닥(837)·러셀 2000도 같았다.
- root_cause: barsChartReading이 지난 1년 스윙 고점·저점 가운데 현재가에 가장 가까운 것을 골랐고, 그 뒤 종가가 그 가격을 지나갔는지는 보지 않았다. 최근 5거래일 안의 전환점은 양쪽 5일 조건 때문에 후보에도 없었다.
- fix: index-read.js standingSwings: 뒤의 종가가 넘지 않은 고점, 깨지 않은 저점만 남기고 최근 5거래일 안의 전환점을 더한다. 실자료 결과: 코스피 저항 12/3 5,518·지지 11/25 4,698, S&P 500 저항 12/3 7,406·지지 11/20 6,910.
- violated_rule: C16
- prevention: ci-market-reading-defects-check "v60.91 chart levels" 두 단언.
- verification/residual: node scripts/ci-market-reading-defects-check.mjs
- files: src/domain/technical/index-read.js, src/domain/technical/market-charts.js, scripts/ci-market-reading-defects-check.mjs

## P2950 - v60.91 - 비트코인 가격 사실이 주말마다 원장에서 빠지고, 종목 검색 뉴스 피드가 한국어 회사명으로 검색해 0건 (2026-12-06)

- symptom/reproduction: 시장 상태 AI 해설이 "비트코인은 자료가 없습니다"라고 썼다(history.json에는 12/5 종가 43,020, -5.2%). Google News - Movers 피드는 21회 실행에 유지 0건, 전부 other-company로 버려졌다.
- root_cause: 24시간 자산의 하루 간격을 NYSE 달력으로 세어 토·일 종가는 전날에서 0세션이 됐다. 종목 검색은 원장의 한국어 표시명("엔비디아")을 en-US 검색어와 회사명 확인에 그대로 썼다.
- fix: facts.js priceFacts: 마감 시장이 없는 자산은 달력 하루를 한 세션으로 센다. news-selection.mjs newsMoversOf가 screener-universe.json의 영어 상장명을 쓰고 없으면 티커를 쓴다(fetch-data.mjs가 이름표를 넘긴다).
- violated_rule: C16
- prevention: ci-day-cause-check "v60.91 bitcoin keeps its price fact on a weekend", ci-news-ranking-check "v60.91 movers" 세 단언(한국어 표시명은 통과하지 못하고 영어명은 통과).
- verification/residual: node scripts/ci-day-cause-check.mjs && node scripts/ci-news-ranking-check.mjs
- files: src/domain/market/day/facts.js, scripts/lib/news-selection.mjs, scripts/producer/source-planes.mjs, scripts/fetch-data.mjs, scripts/ci-news-ranking-check.mjs

## P2949 - v60.91 - 세션의 하락 원인이 주말에 원장에서 사라져 모든 화면이 "뚜렷한 개별 소식 없이"로 바뀜 (2026-12-06)

- symptom/reproduction: 12/5(토) 원장은 12/4 반도체·지수 하락에 "오픈AI 매출 부진"을, 오라클에 "신용 위험 확대"를 붙였다. 12/6(일) 08:00 KST 뒤 원장에는 원인이 하나도 없었고 오늘·브리핑·뉴스·종목 화면이 같은 세션을 "뚜렷한 개별 소식 없이", "보도된 이유는 확인되지 않았고"로 읽었다.
- root_cause: 헤드라인 창이 화면이 보여 주는 세션이 아니라 지금 시각 기준 36시간이었고, 뉴스 묶음은 24시간 주기라 세션 당일 보도가 하루 뒤 data.json에서 빠진다. 남은 보도도 세션 뒤에 나온 주말 기사들이 움직임마다 5개뿐인 연결 자리를 먼저 차지해 원인으로 읽히지 못했다.
- fix: facts.js: 헤드라인 창이 최신 세션 전날 정오(UTC)부터 열리고(headlineSinceMs), 직전 원장에서 움직임에 연결됐던 보도는 다음 세션이 마감할 때까지 남는다(heldHeadlineFacts, 최대 30건). 연결 자리는 세션 안에 나온 보도가 먼저 차지한다(최대 12). 12/5 17:21Z 원장을 직전 원장으로 넣어 다시 만들면 원인 15건이 토요일과 같게 나온다.
- violated_rule: C16
- prevention: ci-day-cause-check "v60.91 the reports of a session stay in the ledger over the weekend…"가 일요일에 12/3 보도가 남고 다음 세션 마감 뒤 빠지는지 검사한다.
- verification/residual: node scripts/ci-day-cause-check.mjs
- files: src/domain/market/day/facts.js, src/domain/market/day/cause-topics.js, scripts/ci-day-cause-check.mjs

## P2948 - v60.90 - 채팅 답에 도구 호출 문법이 글자로 214번 출력됨 (2026-12-06)

- symptom/reproduction: 채팅 평가 co-nio-outside: 답이 '<invoke name="web_search">' 블록 214개로 채워지고 길이 한도에서 끊겼다. 자동 검사는 통과로 봤다.
- root_cause: 도구를 더 부를 수 없는 마지막 라운드(tool_choice none)에서 모델이 검색을 계속하려고 호출을 본문 글자로 썼다. 클라이언트는 그 글자를 답으로 보여 줬다.
- fix: src/ai/tools/loop.js: 본문에 도구 호출 문법이 보이면 그 라운드를 화면에 내지 않고, '받은 자료만으로 답하라'는 한 줄을 붙여 한 번 다시 묻는다. 또 쓰면 호출 문법 앞부분만 게시한다(src/ui/chat/panel.js).
- violated_rule: C16
- prevention: ci-ai-intelligence-contract-check가 감지·재질문(1회)·제거를 단언한다.
- verification/residual: node scripts/ci-ai-intelligence-contract-check.mjs
- files: src/ai/tools/loop.js, src/ui/chat/panel.js, scripts/ci-ai-intelligence-contract-check.mjs

## P2947 - v60.90 - AI 시장 해석과 화면 읽기가 67시간 막혀 있었는데 경보는 잔액 소진 구간에만 울림 (2026-12-06)

- symptom/reproduction: 2026-12-03 13:51Z부터 12-06 09:21Z까지 검증된 시장 해석이 없었다. 감시는 provider-http-429(잔액 소진) 동안만 실패했고, HTTP 405와 잘린 응답 구간은 경고 한 줄이었다.
- root_cause: 감시의 오류 조건이 '공급자가 계정을 거절한 사유'뿐이었다. 사유와 무관하게 '독자가 얼마나 오래 새 해석 없이 있었나'를 재는 값이 발행 자료에 없었다.
- fix: applyMarketAnalysis가 새 검증본이 아닌 결과에 blockedSince를 남기고(유지본 포함, 장애가 이어지는 동안 고정), 화면 읽기도 막힌 시작 시각을 남긴다. ci-external-pipeline-check가 12시간 넘으면 오류(pages-ai-reading-outage), 화면 읽기 24시간은 경고로 낸다.
- violated_rule: C16
- prevention: ci-data-pipeline-contract-check가 시계의 시작·유지·해제와 12시간 판정을 단언하고, ci-narrative-lifecycle-model-check의 불변식 N9와 그것을 깨는 변형이 모든 실행 순서에서 시계를 검사한다.
- verification/residual: node scripts/ci-data-pipeline-contract-check.mjs; node scripts/ci-narrative-lifecycle-model-check.mjs
- files: scripts/producer/market-narrative.mjs, scripts/producer/screen-readings.mjs, scripts/lib/operational-health.mjs, scripts/ci-external-pipeline-check.mjs, scripts/ci-narrative-lifecycle-model-check.mjs, scripts/ci-data-pipeline-contract-check.mjs

## P2946 - v60.90 - 시장 해석이 한도 12,000토큰에서도 다섯 번 중 두 번 잘림 (2026-12-06)

- symptom/reproduction: v60.89에서 한도를 12,000으로 올린 뒤 08:52Z 갱신은 12,000토큰을 다 쓰고 잘렸고 09:21Z 갱신은 7,493토큰으로 통과했다.
- root_cause: Claude Haiku가 규칙이 많은 5만 토큰 입력에서 답(약 1,000토큰)을 쓰기 전에 생각에 6,700~15,300토큰을 쓴다. 한도를 올려도 분포의 꼬리가 한도를 넘는다. '생각이 검증 통과에 도움 된다'는 주석은 이전 모델에서 잰 값이었다.
- fix: scripts/lib/ai-shared-analysis.mjs: market-analysis 목적은 생각을 끄고 한도 4,000으로 보낸다. 실제 입력 5건 재생(ai-effort-experiment 47633500002): 생각 끔 4,000은 5/5 통과·호출당 출력 0.9~1.3천, low 12,000은 3/5, low 16,000은 5/5·6.7~15.3천.
- violated_rule: C16
- prevention: ci-data-pipeline-contract-check가 market-analysis 요청의 thinking disabled와 한도, 다른 분석 요청의 adaptive를 단언한다. 실제 통과는 QA-AI-CLAUDE-CEILING-01로 다음 갱신에서 본다.
- verification/residual: node scripts/ci-data-pipeline-contract-check.mjs
- files: scripts/lib/ai-shared-analysis.mjs, scripts/ci-data-pipeline-contract-check.mjs

## P2945 - v60.90 - 채팅 연결 확인이 브라우저 쪽 실패를 5초 캐시해 첫 질문을 바로 거절 (2026-12-06)

- symptom/reproduction: 채팅 평가 69회 중 5회가 모델 요청 없이 1초 만에 '공용 AI 연결이 현재 응답할 준비가 되지 않았습니다'로 끝났다. 모두 종목 화면이었다.
- root_cause: Worker /health는 0.6초에 답했지만 종목 화면 부팅이 메인 스레드를 12초 넘게 막아 연결 확인의 12초 제한 타이머가 먼저 터졌다. 그 실패가 Worker 상태로 5초 캐시돼, 그 사이의 질문이 새 확인 없이 거절됐다.
- fix: src/data/providers/shared-ai-transport.js: 브라우저 쪽에서 실패한 확인(중단·끊김)은 캐시하지 않고, 기다리던 호출이 한 번 새로 확인한다. Worker가 '준비 안 됨'이라고 답한 경우는 그대로 캐시한다.
- violated_rule: C16
- prevention: ci-ai-chat-reliability-contract-check의 health-probe 섹션이 실제 모듈로 네 장면(브라우저 쪽 실패 뒤 정상 응답, 두 번 다 실패, Worker의 준비 안 됨, 중단)을 돌린다.
- verification/residual: node scripts/ci-ai-chat-reliability-contract-check.mjs
- files: src/data/providers/shared-ai-transport.js, scripts/ci-ai-chat-reliability-contract-check.mjs

## P2944 - v60.90 - 종목 화면 직접 진입 때 개요가 자료 도착마다 두 배씩 다시 그려져 메인 스레드를 5~18초 막음 (2026-12-06)

- symptom/reproduction: #ticker?sym=NVDA로 바로 들어가면 긴 작업이 0.8초, 1초, 2.2초, 4.3초, 8.9초로 커졌다(배포 사이트·로컬 같음). 그동안 화면이 멈추고, 채팅 첫 질문이 '공용 AI 연결이 준비되지 않았습니다'로 거절됐다.
- root_cause: renderOverview가 그릴 때마다 '다시 그리기' 콜백을 자료 9종의 로더에 새로 넘겼다. 파일 하나가 도착하면 그때까지 그린 횟수만큼 콜백이 불려 렌더 수가 도착마다 두 배가 됐다. 같은 모양이 src/ui 30곳에 있었다.
- fix: src/ui/behaviors/coalesced-repaint.js가 같은 호스트·키의 다시 그리기 요청을 마이크로태스크 한 번으로 합치고 가장 최근 렌더의 것을 실행한다. entity.js 등 26개 렌더 지점에 적용했다. 측정: 종목 직접 진입 긴 작업 합계 9~18초 → 0.65초.
- violated_rule: C16
- prevention: ci-architecture-contract-check의 coalesced-repaint 섹션이 공용 함수의 동작(10회 호출 → 1회 실행)과, 로더에 자기 렌더를 직접 넘기는 클로저가 src/ui에 없는지를 검사한다. HEAD 소스에서는 30건이 걸린다.
- verification/residual: node scripts/ci-architecture-contract-check.mjs
- files: src/ui/behaviors/coalesced-repaint.js, src/ui/pages/entity.js, src/ui/components/company-analysis.js, scripts/lib/self-repaint-scan.mjs, scripts/ci-architecture-contract-check.mjs

## P2943 - v60.89 - Claude 이전 뒤 첫 갱신에서 시장 해석과 화면 읽기가 모두 출력 한도에서 잘려 발행되지 않음 (2026-12-06)

- symptom/reproduction: 2026-12-06 08:10Z 갱신에서 market-analysis 1건(출력 4,000토큰)과 screen-reading 5건(각 1,500토큰)이 provider-response-incomplete로 막혔다. 제목 번역(20건)과 일정 브리프는 통과했다.
- root_cause: Claude Messages의 max_tokens는 생각(thinking) 토큰을 포함한다. 이전하면서 출력 한도를 옛 값 그대로 두었고, Haiku가 low 강도에서도 한도 전부를 답이 끝나기 전에 썼다. 로컬 검사는 녹화된 응답만 쓰므로 실제 생각 분량을 볼 수 없었다.
- fix: scripts/lib/ai-shared-analysis.mjs의 한도를 답 길이의 몇 배로 올렸다(analysis 4000→12000, screen-reading 1500→6000, structured 2500→8000, search 1200→4000, investigation 4000→12000). 일정 브리프 검색 요청도 4000. 청구는 쓴 토큰만큼이다.
- violated_rule: C16
- prevention: ci-screen-reading-check가 화면 읽기 요청의 max_tokens를 6000으로, ci-event-briefs-check가 검색 요청 한도를 프로필 값으로, ci-data-pipeline-contract-check가 한도별 클라이언트 시간 제한이 Worker 기한보다 긴지를 단언한다. 실제 생각 분량은 QA-AI-CLAUDE-CEILING-01로 다음 갱신에서 본다.
- verification/residual: node scripts/ci-screen-reading-check.mjs; node scripts/ci-event-briefs-check.mjs; node scripts/ci-data-pipeline-contract-check.mjs
- files: scripts/lib/ai-shared-analysis.mjs, scripts/lib/event-brief-prompts.mjs, scripts/ci-screen-reading-check.mjs, scripts/ci-event-briefs-check.mjs, scripts/ci-data-pipeline-contract-check.mjs

## P2942 - v60.88 - 포트폴리오 화면을 열기 전에는 채팅이 보유 종목 점검을 계산하지 못함 (2026-12-06)

- symptom/reproduction: 보유 종목이 저장돼 있어도 포트폴리오 화면을 한 번 그리기 전에 채팅에 물으면 '화면이 아직 계산되지 않아' 점검이 없다고 답했다.
- root_cause: portfolioCheckModel(src/ai/context/portfolio-check-lines.js)이 화면 render()가 심는 root._aioPortfolioScreenFacts에서만 표면·S&P 500 비중·시장 대비 읽기를 받았다. 표면을 만드는 코드와 비중 로더가 화면 쪽(src/ui)에만 있었다.
- fix: src/data/selectors/portfolio-surface.js의 readPortfolioSurface가 저장된 보유 종목과 발행 데이터로 표면을 만들고, 화면과 채팅이 같은 함수를 부른다. portfolioReadInput과 S&P 500 비중 로더도 그 모듈로 옮겼고 _aioPortfolioScreenFacts 전달은 없앴다. 보유 종목 자체를 읽지 못할 때만(잠김·불러오는 중) 그렇게 말한다.
- violated_rule: C4
- prevention: scripts/unit-cases/portfolio-chat-checks.mjs가 화면을 그리지 않은 상태의 NVDA 75%/MSFT 25% 장부에서 화면과 같은 단일 종목 점검 줄이 채팅 블록에 있는지, 잠긴 장부는 읽지 못한다고 말하는지, portfolio.js가 표면을 직접 만들지 않는지 단언한다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs; 로컬 #portfolio 예시 미리 보기(6종목)가 새 표면으로 그려짐.
- files: src/data/selectors/portfolio-surface.js, src/ui/pages/portfolio.js, src/ui/components/portfolio-read.js, src/ai/context/portfolio-check-lines.js, src/app/chat-globals.js

## P2941 - v60.88 - 환율·원자재·코인 차트가 종목용 셋업 문장과 S&P 500 상대강도로 읽힘 (2026-12-06)

- symptom/reproduction: 원/달러(KRW=X) 차트 머리가 '200일선 아래 — 셋업 해당 없음', 근거가 '미너비니 템플릿 1/8, 6개월 수익률이 S&P 500보다 14.1%p 낮음'으로 나왔고 'KRW=X 종목 개요' 버튼이 붙었다.
- root_cause: isIndexSymbol(overextension.js)이 ^ 지수와 지수 펀드 5개만 알아 KRW=X, CL=F, GC=F, BTC-USD, DX-Y.NYB를 종목으로 분류했고, benchmarkFieldFor가 이들에 spx를 주었다. 채팅은 상품 표를 썼지만 모두 지수로 취급해 대상 규칙이 두 벌이었다.
- fix: src/domain/technical/chart-subject.js의 chartSubjectOf가 상품 표(MARKET_INSTRUMENTS)에서 종목·지수·금리·환율·원자재·코인을 정한다. 가격 계열은 수축·피벗·템플릿·상대강도 읽기를 건너뛰고 추세·이동평균·거리·범위만 남긴다. 화면(stock-chart.js)과 채팅(technical-lines.js)이 같은 함수를 쓰고 isIndexSymbol은 삭제했다. ^TNX는 금리, DX-Y.NYB는 환율로 읽는다.
- violated_rule: C4
- prevention: scripts/unit-cases/technical.mjs 9b절이 KRW=X·CL=F·GC=F·BTC-USD에 패턴·상대강도·템플릿 행과 셋업 어휘가 없고, 종목과 지수는 그대로인지 단언한다.
- verification/residual: node scripts/unit-cases/technical.mjs; node scripts/ci-esm-core-unit-check.mjs. 실제 화면은 로컬에서 시세가 막혀 배포 뒤 #charts?sym=KRW=X로 확인한다.
- files: src/domain/technical/chart-subject.js, src/domain/technical/chart-analysis.js, src/domain/technical/overextension.js, src/ui/components/stock-chart.js, src/ai/context/technical-lines.js, src/ai/reading/subject-reading.js, src/domain/knowledge/theme-research-links.js

## P2940 - v60.88 - 공용 모델 크레딧이 없는 날 뉴스 제목 번역이 0건으로 발행됨 (2026-12-06)

- symptom/reproduction: 2026-12-06 01:21Z 갱신에서 headlineTranslation이 translated 0, failed 114였고 뉴스 96건 중 85건이 번역 실패 표시였다.
- root_cause: translateHeadlineBatch가 무료 Workers AI 묶음의 통과율이 80% 미만이면 판정을 통과한 제목까지 모두 지우고 공용 모델에 전체를 다시 맡겼다. 공용 모델이 크레딧 소진(429)으로 거절한 날에는 남는 번역이 없었다.
- fix: 제목마다 judgeKoreanTitle을 통과한 무료 번역은 통과율과 무관하게 남기고, 한국어 제목이 아직 없는 것만 공용 모델에 보낸다. 공용 모델이 실패해도 무료로 얻은 건수를 그대로 보고한다.
- violated_rule: C13
- prevention: ci-data-pipeline-contract-check에 통과율 40% 무료 묶음 + 공용 모델 429 사례를 넣어, 통과한 두 제목이 남고 나머지 3건만 요청되는지 단언한다.
- verification/residual: node scripts/ci-data-pipeline-contract-check.mjs; node scripts/ci-headline-translation-check.mjs. 실제 건수는 push 뒤 첫 refresh-data의 meta.headlineTranslation에서 본다.
- files: scripts/producer/market-narrative.mjs, scripts/ci-data-pipeline-contract-check.mjs

## P2939 - v60.87 - 일요일(KST)에 '이번 주 뭘 봐야 해?'가 일정이 아니라 지난 장 요약으로 답해짐 (2026-12-06)

- symptom/reproduction: 일요일에 AI에게 이번 주에 볼 것이나 이번 주 일정을 물으면 앞으로의 일정 대신 지난 거래일 시장 요약 형식으로 답했다. 같은 질문이 월~토에는 일정으로 답해졌다.
- root_cause: '이번 주'를 월~일로만 읽어, 일요일에는 기간의 끝이 오늘이라 '지난 기간'으로 분류됐다. 질문이 앞을 묻는지는 보지 않았다. 형식 검사는 게시된 실적 일정의 생성 시각을 시계로 써서 일요일 자료에서만 실패했다.
- fix: 일요일에 앞을 묻는 말(봐야, 일정, 예정, 발표 등)과 함께 온 '이번 주'는 내일 여는 주(월~일)로 읽는다. 돌아보는 질문('이번 주 시장 어땠어?')은 그대로 지난 주다.
- violated_rule: 질문 구조(의도 × 대상 × 기간)로 답 형식을 정한다
- prevention: unit-cases/question-shapes에 일요일 시계의 앞·뒤 질문 두 사례를 고정했다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs 통과(일요일 시계에서 sch-this-week, chip-market-news-3 일정으로 분류).
- files: src/ai/time/question-span.js, scripts/unit-cases/question-shapes.mjs

## P2938 - v60.87 - 시장 상태 › 한국 휴대폰 첫 화면이 글 14줄뿐이고, 수급 합계 단위가 섞이고, 차트 축에 없는 값이 찍힘 (2026-12-06)

- symptom/reproduction: 12/4 마감 화면에서 한국 탭 첫 화면이 머리말과 문단 네 개로 차 지수 카드와 차트가 보이지 않았다. '한 주 합 +4.6조, 한 달 합 +2,792억'처럼 나란히 읽는 두 합계의 단위가 달랐고, 코스피 차트 맨 위 눈금이 종가 고점 9,114.55보다 높은 9,468이었다. '이 시나리오의 한국 쪽 고리' 문장은 어느 시나리오인지 말하지 않았다.
- root_cause: 미국장과의 순서, 고점 대비 위치, 시나리오 연결 문단이 모두 머리말 아래에 쌓이도록 각 렌더러가 따로 끼워 넣었다. 억원 표기는 값마다 단위를 골랐다. 한국 카드만 여백을 더한 축 범위를 직접 넘겨 그 끝값이 눈금으로 찍혔다.
- fix: 첫 화면은 머리말, 그날 수급과 뜻, 끌어내린 종목까지만 두고 바로 지수 카드가 온다. 고점 대비 문장과 기록 비교는 코스피 카드가, 미국장과의 순서와 달러 급등 시나리오 연결은 카드 아래 '미국에서 한국으로' 블록이 갖는다. 나란히 읽는 합계는 한 단위(조)로 쓴다(eokSharesJo, 문장과 수급 블록 공용). 한국 카드는 공용 축 규칙(axisDomain)을 쓴다. 시나리오 이름을 문장에 넣었다.
- violated_rule: PRODUCT 화면은 두 층(첫 화면이 답 한 문장, 그림 하나, 이유 몇 줄)
- prevention: ci-market-story-check korea-link가 두 합계의 한 단위 표기를 고정하고, unit-cases/market-state-face가 시나리오 이름이 든 연결 문장을 확인한다.
- verification/residual: 로컬 12/4 자료 화면을 휴대폰(375px)과 데스크톱에서 직접 확인: 첫 화면에 코스피 카드와 차트, 눈금 6,000·8,000, 합계 +4.6조·+0.3조.
- files: src/ui/components/market-story.js, src/ui/components/korea-participation.js, src/ui/components/market-regime.js, src/domain/market/korea/korea-session-link.js, src/domain/market/korea/korea-session-read.js, src/domain/market/story/bridges.js, src/domain/shared/number.js, src/domain/shared/claim.js, index.html, src/ui/styles/v2-market.css

## P2937 - v60.86 - 테마 화면 접힘 제목이 종류 없이 얼굴처럼 열렸고, 동행 테마 문장이 테마마다 같았고, 휴대폰 AI 공급망 표가 카드 더미였음 (2026-12-05)

- symptom/reproduction: 한국 테마 상세의 '테마 안에서 종목 고르는 법'·'장중 시세 기준 상세(지난 장)', 지도 '섹터별 숫자'·'면적과 색'이 원자료·방법·출처 종류가 없는 접힘이었다(장중 상세는 열린 채). 하드웨어·소프트웨어가 같은 '동행' 문장 두 개를 똑같이 찍었다. 휴대폰 AI 공급망 표는 층마다 이름표 쌍 다섯 칸 카드라 16층이 화면 여러 장을 차지했다. 상세 머리 목록(li)이 14px로 머리 등급(28px)을 따르지 않았다.
- root_cause: 접힘마다 종류를 붙이는 kindFold를 거치지 않았다. 동행 문장은 단계별 고정 문구였다. 휴대폰 표 CSS가 칸마다 이름표를 붙였다.
- fix: 네 접힘에 data-fold-kind(방법·원자료 표)와 종류 제목, 장중 상세는 닫힘. 동행 문장은 그 테마의 지수 대비 차이와 벌어져야 할 폭을 한 문장으로. 휴대폰 층 표는 한 줄 행(이름 + 가격·전망 태그, 아래 한 줄에 전망 올림·내림, 예상 넘음, PER). 상세 머리 li가 머리 글자 크기를 물려받음. 한국 상세 제목 '구성 종목 16개 중 확정 종가 기록 16개' → '한국 반도체, 구성 종목 16개'.
- violated_rule: 얼굴은 접지 않는다 — 접힘은 원자료 표·방법·출처뿐, 종류가 제목에 보인다
- prevention: ci-screen-structure-check.mjs badFolds 0(theme-kr, themes-map) 과 view duplicate 검사(theme-hardware + theme-software)가 변경 전 코드에서 실패한다.
- verification/residual: node scripts/ci-screen-structure-check.mjs --routes themes,theme-detail,charts
- files: src/ui/pages/themes/detail.js, src/ui/pages/themes/sectors.js, src/ui/components/sector-map.js, src/domain/scenarios/theme-playbook.js, src/ui/styles/themes-page.css, src/ui/styles/responsive.css

## P2936 - v60.86 - 테마·차트 머리가 무슨 일만 말하고 왜·그래서·다음이 비었고, 순위 머리가 지난 기준일 안내문이었음 (2026-12-05)

- symptom/reproduction: 테마 순위 머리가 '아래 순위는 12/2 미국 종가 기준(최신 거래일 … 반영 전 — 지금의 주도가 아닌 기준일 참고 순위) 기준 테마 순위입니다'였다. 요약·시나리오·AI 공급망·테마 상세·지수·종목 분석 머리에 다음에 볼 것이 없었고, 종목 분석 머리는 'VCP 셋업 조건이 성립하지 않습니다' 같은 판정 하나뿐이었다. 대표 종목 카드 줄은 50일선 거리 수치만 말했다.
- root_cause: 머리 네 요소(C5) 검사가 시장 화면만 보아 테마·차트 보기의 머리를 재지 않았다. 순위 머리는 지난 기준일일 때 안내문으로 바뀌었다(theme-strength.js).
- fix: 순위 머리는 언제나 순위 읽기(창 하나, 이유 문장에 수치 없음), 지난 기준일은 날짜 칩과 hover. 요약 머리: 돈이 빠진 묶음의 사건 '… 영향으로', 끝에 다음 확인. 섹터 대체 머리·시나리오 머리('이 시나리오는 X를 누르고 Y를 받치는데', 남은 조건)·AI 공급망 판정·테마 상세(첫 미충족 단계 조건 줄)·지수 머리(50일선 아래 가장 먼 지수, 시장 상태 링크)·종목 분석(chartConclusion: 추세 × 6개월 성적 × 셋업 상태, 수치 없음, 지수는 셋업 낱말 없이; 옛 상태 문장은 그 아래, 그날 종목 소식 줄)·차트 대체 화면 둘째 줄. 대표 종목 카드 줄은 수치 없이 종목 추세에 뜻하는 바 + '종목 화면 →'.
- violated_rule: 모든 머리는 AI 없이 무슨 일—왜—그래서—다음 (DESIGN §6.2 C5)
- prevention: ci-screen-structure-check.mjs HEAD_FOUR_VIEWS에 themes-summary·themes-scenario·themes-ai·theme-software·theme-hardware·charts-indexes·charts-analysis 추가(변경 전 코드에서 8건 실패). unit-cases chart-conclusion.mjs·theme-read.mjs·theme-faces.mjs가 문장과 headElementsMissing 0을 단정. ci-esm-core-unit-check가 지수 머리의 지수 이름과 카드 줄 무수치를 단정.
- verification/residual: node scripts/ci-screen-structure-check.mjs --face-words --routes themes,theme-detail,charts; node scripts/ci-esm-core-unit-check.mjs
- files: src/ui/components/theme-strength.js, src/domain/themes/theme-read.js, src/domain/themes/theme-scenario-said.js, src/ui/pages/themes/sectors.js, src/ui/pages/themes/detail.js, src/ui/components/ai-chain-flow.js, src/domain/technical/chart-analysis.js, src/domain/technical/market-charts.js, src/ui/components/stock-chart.js, src/ui/components/market-candles.js, src/ui/pages/charts.js, scripts/ci-screen-structure-check.mjs, scripts/unit-cases/chart-conclusion.mjs, scripts/unit-cases/theme-read.mjs, scripts/unit-cases/theme-faces.mjs, scripts/ci-esm-core-unit-check.mjs

## P2935 - v60.86 - 테마 '왜'의 대표 사건이 회사 사건 장부만 읽어 그날 실적 반응을 놓치고 다른 사건을 골랐음 (2026-12-05)

- symptom/reproduction: 12/2 반도체 상세가 '실적보다 마이크론 실적 발표가 누르는 쪽'(마이크론 -1.6%)이라고 했지만 그날 반도체를 끈 것은 엔비디아 의회 청문회(-3.2%)였다. 소프트웨어는 '알파벳 계약·제휴'(-2.8%)를 원인으로 썼지만 그날 몽고DB가 12/1 장 마감 뒤 실적으로 -19.4% 내렸다. 실적 반응을 '실적보다 …가 누른다'고 말해 문장이 스스로 어긋났다.
- root_cause: theme-read.js leaderEventCause가 leaderEventRows(company-event 사실만)를 읽었다. 12/2 장부에서 CRM·MDB 실적은 brief·earnings·stock-move 사실로만 있어 테마 후보에 들어오지 못했다(장부 company-event 태그가 실적 반응을 빼는 것은 시장 도메인 쪽 결함). 원인 후보가 대표 종목만이라 비중 밖 종목의 큰 움직임도 빠졌다.
- fix: themeEventCause가 오늘의 왜 행(why-rows.js whyRows: 회사 사건·예정 사건·움직임 전 실적 보고, 다음 세션 반응은 basis로 구분)을 읽는다. 후보는 구성 종목 가운데 그 세션 종가 대비 움직임(basis 없음)이 한 달 방향과 같고, 대표 종목이거나 하루 5% 이상 움직인 것. 가장 큰 움직임이 원인. 실적 반응은 '몽고DB 실적 반응'으로 이름 붙이고 '실적보다' 절에서 빼며, 왜 블록 전망 문장도 '실적 밖의 일'이라 하지 않는다. 대표 종목 소식 목록도 같은 왜 행에서 상위 3개를 읽는다. 요약 머리(돈이 빠진 묶음)와 상세 왜 블록의 하루 줄('12/2 하루 -3.1%는 … 쪽이 컸습니다')이 같은 규칙을 쓴다.
- violated_rule: 원인은 그 움직임을 실제로 만든 사건 하나 — 한 소유자(왜 행)가 고르고 화면은 읽기만 한다
- prevention: scripts/fixtures/theme-cause/2026-12-02.json(12/3 22:50 KST 재생의 실제 장부·브리프·캘린더)로 scripts/unit-cases/theme-read.mjs가 반도체=엔비디아 의회 청문회(-3.16), 소프트웨어=몽고DB 실적 반응, 위 방향 원인 없음, 실적 반응에 '실적보다' 없음, 요약 묶음(rotationMembers)도 같은 사건을 단정한다. 이전 leaderEventCause는 첫 두 단정에서 실패한다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs (unit-cases/theme-read.mjs)
- files: src/domain/themes/theme-read.js, src/ui/pages/themes/detail.js, src/ui/components/themes-rotation.js, scripts/unit-cases/theme-read.mjs, scripts/fixtures/theme-cause/2026-12-02.json

## P2934 - v60.86 - 돌파 대기 표에 읽기 한 줄과 종목 링크가 없고, 스크리너·포트폴리오에 영어·전문 라벨, AI 칩이 열린 화면을 따라가지 않고, 리서치 라이브러리에 머리 문장이 없음 (2026-12-05)

- symptom/reproduction: 돌파 대기 후보 표는 제목 바로 아래 숫자 표뿐이고 종목 이름이 링크가 아니었다. 근거 보기에 '자료 84% 확보', '비중 20%, 기여 9.8', 순위 칸에 '반대 조건 3', 사후 검증에 '표본 판단 / 차이의 t'. 포트폴리오는 '시세 대기'·'가격 없음'·'통화 환산(선언 rate) → USD'·'가격을 아직 못 받은 1종목'. AI 패널을 연 채 종목·재무 공시·개념으로 옮기면 칩이 '오늘 시장 어땠어?'나 매크로 질문으로 남았다. 개념·분석·산업 지도·대가 보유 종목·도움말·용어 사전은 제목뿐이었다.
- root_cause: renderSetupCards에 onOpen을 넘기지 않았다. 칩은 맥락 전환 순간에만 그렸고, 회사 id가 정해지기 전이었다. 라이브러리 셸은 요약을 제목 hover에만 두었다.
- fix: setupCardsRead 한 줄(가장 가까운 종목과 거래 많은 곳 수), 스크리너가 종목 열기를 넘긴다. 라벨: 순위에 필요한 값 N% 있음, 순위 반영 N% · 순위 점수에 N점 더함, 주의 신호 N개, 우연과 구별되나 / 차이의 뚜렷함(t값). 포트폴리오: 가격 없는 칸 '—'(이유 hover), 부분 환산 비중 '(가격 받은 종목 안)', 하루 문장에 S&P 500 관계, 원화로 환산(앱의 달러/원 종가). AI 칩: 패널이 열려 있고 대화가 비었으면 화면 전환·회사 변경·상태 표시 변화 때 다시 그림(새 채팅 도구 없음). 라이브러리·도움말·용어 사전에 쓰임새 한 문장.
- violated_rule: 각 화면은 무엇을 위한 곳인지 한 문장으로 연다. 행은 종목 화면으로 이어진다
- prevention: scripts/unit-cases/stock-r3-faces.mjs가 돌파 대기 읽기 한 줄을 단정한다. scripts/ci-screener-rank-redesign-check.mjs가 '주의 신호 6개'와 '반대 조건' 부재를 단정한다(이전 코드 실패). scripts/ci-portfolio-vault-e2e.mjs가 새 환산 문구를 단정한다. node scripts/ai-chat-eval.mjs --shapes routing 91/91.
- verification/residual: node scripts/ci-screener-rank-redesign-check.mjs; node scripts/ci-portfolio-vault-e2e.mjs; node scripts/ai-chat-eval.mjs --shapes; replay-me screener-*, portfolio-*, ai-panel-*, library-*
- files: src/ui/components/setup-board-view.js, src/ui/pages/screener/table.js, src/ui/pages/screener/page.js, src/ui/pages/screener/inspector.js, src/ui/components/screener-validation.js, src/ui/pages/portfolio.js, src/domain/portfolio/portfolio-read.js, src/ui/chat/panel.js, src/ui/knowledge/research-shell.js, index.html, scripts/ci-screener-rank-redesign-check.mjs, scripts/ci-portfolio-vault-e2e.mjs

## P2933 - v60.86 - 종목 사업·쟁점 본문에 '이번 조사에서 미확인'·'확인하지 못했다'가 남고, 삼성전자 가격 자리가 대시 (2026-12-05)

- symptom/reproduction: CRM·AAPL 사업에 '단일 고객 의존 공시는 이번 조사에서 미확인', '업체명 미확인', SNOW·삼성 본문에 '확인하지 못했다'가 얼굴에 나왔다. 시세가 없는 005930.KS 머리는 '— 12/2 종가 +1.19%'로 큰 숫자가 대시였다.
- root_cause: 조사 문서의 '찾지 못함' 메모를 그대로 렌더했다(이미 출처 접기의 '확인하지 못해 비워 둔 값'에 모여 있음). renderTickerHero가 가격 없음에도 formatMoney(null)을 찍었다.
- fix: research-text.js withoutUnfound: 괄호 메모 → 대시 꼬리 → 쉼표 절 → 문장 순으로 뺀다. datedStory가 모든 본문에 적용(unverified·estimates는 그대로), 밸류체인 위치·관계 칩에도 적용. 가격·종가가 없으면 큰 숫자는 '12/2 종가 +1.19%', 옆 줄은 '거래소 종가 기준 하루 변화'.
- violated_rule: 얼굴에 '못 했다/대기/수집' 문장 없음 — 사정은 hover나 방법 접기
- prevention: scripts/unit-cases/stock-r3-faces.mjs가 세 메모 형태 제거, 목록 항목 제거, unverified 유지, 한국 종목 머리의 날짜 붙은 하루 변화를 단정한다(이전 코드는 withoutUnfound가 없고 머리가 '—'라 실패).
- verification/residual: node scripts/ci-esm-core-unit-check.mjs (unit-cases/stock-r3-faces.mjs); replay-me ticker-*-business
- files: src/domain/fundamental/research-text.js, src/ui/components/company-overview.js, src/ui/pages/entity.js, scripts/unit-cases/stock-r3-faces.mjs

## P2932 - v60.86 - 재무 공시 실적 요약이 영어 머리기사·EPS 네 칸·숫자 목록을 얼굴에 펼치고, 카드 이름이 현금 사슬·발생액·듀폰·역 DCF (2026-12-05)

- symptom/reproduction: 재무 공시 최근 실적 요약이 '기록 경신' 머리기사, 'EPS $3.472' 네 칸, '희석 EPS, 비GAAP' 숫자 목록을 접지 않고 보였다. 카드 이름은 현금 사슬·현금흐름과 발생액·듀폰 분해·역 DCF, 페이지 머리는 '● SEC 연간 공시'/'SEC 대상 아님', 순현금 줄은 '순현금 계산 보류'라고 적었다.
- root_cause: paintTickerBrief가 종목 머리용 cells 옵션과 open 모드의 인라인 상세 블록을 그대로 썼다. 카드 이름을 방법 이름으로 지었다.
- fix: 재무 공시 요약은 '결과 …' 한 줄(EPS는 주당순이익)로 시작하고 머리기사는 hover, 숫자 목록·부문·가이던스·콜은 원자료 표 접기로. cells 옵션·cellsNode·.event-brief__cells CSS 삭제. 카드 이름: 이익이 현금으로 들어오나 / 순이익에서 남는 현금까지 / ROE를 만든 세 요인 / 지금 주가에 담긴 성장 가정. 머리: 미국 증권 당국(SEC) 연간 공시 기준, 한국 공시(DART)와 회사 발표 기준. 순현금을 못 셀 때는 공시된 두 값만 적고 이유는 hover. 지표 이름 고객 유지·확장/코워크/잔여 수행의무를 쉬운 말로(display-names.js).
- violated_rule: 얼굴은 쉬운 말, 접기는 원자료·방법·출처만, 못 한 일은 hover
- prevention: scripts/unit-cases/stock-r3-faces.mjs가 세 지표 이름의 쉬운 말을 단정한다(이전 코드는 원래 라벨을 돌려줘 실패). ci-screen-structure-check --face-words가 재무 공시 얼굴 단어를 본다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs; node scripts/ci-screen-structure-check.mjs --face-words; replay-me fundamental-*
- files: src/ui/components/event-briefs.js, src/ui/components/ticker-context.js, src/ui/components/fiscal-read.js, src/ui/components/fundamental-analysis-cards.js, src/ui/pages/entity.js, src/ui/styles/regime-quality.css, src/domain/content/display-names.js

## P2931 - v60.86 - KO·PATH·S·BF-B 종목 머리가 한 문장에서 멈추고, PATH 다음 실적이 두 번, 동종 수가 9곳과 8개 회사로 갈림 (2026-12-05)

- symptom/reproduction: 실적도 뒤이은 지수 움직임도 없는 종목은 머리가 '12/2 +0.6%, …움직였습니다.' 한 문장뿐이라 무슨 뜻인지 말하지 않았다. PATH는 다음 실적이 머리 아래와 다음 확인에 두 번 나왔고, NVDA 비싼가 판정은 '같은 업종 8 회사', 동종 카드는 '이 회사 포함 9곳'이었다.
- root_cause: stockHead의 둘째 문장 후보가 실적 판정·결과·뒤이은 지수뿐이었다. nextCheck가 화면의 다음 실적 블록을 모르고 같은 날짜를 다시 넣었다. verdicts.js와 stock-lens.js가 동종 수를 다른 말로 적었다.
- fix: stockHead 둘째 문장: 판정 → 결과 → 뒤이은 지수 → 발표 직후(숫자 전) → 동종 대비 배수 의미(stock-lens.js peerValuationMeaning, 숫자 없음) → 테마 한 달 흐름(±1% 이상). 쓴 것은 아래 줄에서 뺀다(usedMonth). 다음 실적 블록이 있으면 dueShown으로 다음 확인에서 뺀다. 동종 수는 '이 회사를 뺀 같은 업종 N곳'으로 한 말.
- violated_rule: 머리는 두 문장, 숫자 둘 — 무엇·왜 다음에 그래서(DESIGN §6.2 C5)
- prevention: scripts/unit-cases/stock-r3-faces.mjs가 여섯 경우(사유 있는 실적, 사유 없는 실적, 일정만, 실적 없음, 배수 없음, 한국 종목)에서 두 문장·숫자 둘·C5 네 요소를 단정하고 시세 없음은 머리 없음을 단정한다(이전 코드는 실적 없음·배수 없음에서 한 문장이라 실패).
- verification/residual: node scripts/ci-esm-core-unit-check.mjs (unit-cases/stock-r3-faces.mjs, stock-face-heads.mjs)
- files: src/domain/entity/stock-read-lead.js, src/domain/fundamental/stock-lens.js, src/domain/fundamental/verdicts.js, src/ui/components/ticker-context.js, src/ui/components/company-analysis.js, scripts/unit-cases/stock-r3-faces.mjs

## P2930 - v60.86 - NVDA 쟁점과 전망이 이미 지난 날짜의 예고 문장을 그대로 싣고, 개요와 쟁점이 주가·이익 관계를 반대로 읽음 (2026-12-05)

- symptom/reproduction: 11/17 실적 뒤에도 쟁점과 전망 본문이 'Q3 FY2027 가이던스 1,080억 달러의 결과는 2026-11-17에 나온다'처럼 지난 일을 앞날로 말했다. 개요는 '내린 것은 이익이 아니라 주가에 붙는 값', 쟁점은 '이익 감소를 먼저 반영'으로 같은 주가를 반대로 읽었다.
- root_cause: story-reconcile.js는 판가름할 것·가이던스 행만 결과로 바꾸고 조사 본문 문장은 손대지 않았다. stock-earnings-tie.js의 한 달 방향 문구와 priced-in.js 상태가 각자 의미 문장을 만들었다.
- fix: reconciledText: 조사일 뒤·발표일 이전 날짜가 든 문장은 그 분기의 해결된 가이던스 결과 문장으로 바꾸고, 결과가 없으면 뺀다(쟁점·관전 포인트·주가 반응·가이던스 기록에 적용, 섹션에 '새 실적 발표 이전 조사' 표시). NVDA처럼 총매출이 없고 부문 두 줄만 있으면 부문 합(조사 부문 합이 총매출과 1% 안일 때)을 매출로 쓴다. priced-in.js PRICED_IN_MEANING이 의미 문장의 주인이고, stock-earnings-tie.js는 priced-in 상태가 있으면 그 문장을 쓴다.
- violated_rule: 한 판단은 한 곳에서 만든다. 지난 예정은 결과로 바뀐다(DESIGN §6.1-9)
- prevention: scripts/unit-cases/stock-r3-faces.mjs가 결정된 예고 문장의 결과 치환, 결정 안 된 날짜 문장의 제외, 개요 문장이 PRICED_IN_MEANING.ahead와 같음을 단정한다(이전 코드에는 reconciledText·PRICED_IN_MEANING이 없어 실패).
- verification/residual: node scripts/ci-esm-core-unit-check.mjs (unit-cases/stock-r3-faces.mjs); replay-me ticker-NVDA-outlook
- files: src/domain/entity/story-reconcile.js, src/domain/fundamental/priced-in.js, src/domain/entity/stock-earnings-tie.js, src/ui/components/company-overview.js, scripts/unit-cases/stock-r3-faces.mjs

## P2929 - v60.86 - 오늘 '왜' 위에 한 줄 읽기가 없고, 뉴스 사건 머리에 '그래서'와 다음 확인이 없으며, 실적 요약에 '자료 없음' 줄이 남음 (2026-12-05)

- symptom/reproduction: 오늘 '왜' 블록은 회사 이름 줄로 바로 시작했고, 뉴스 사건 머리는 주제 이름만 말했다. 실적 요약에 '질문: … 자료 없음', 타임라인에 '주요 지표는 직전 회차와 같은 값이었습니다'가 얼굴에 보였다.
- root_cause: day-narrative.js SCREEN_CLAUSES가 오늘 '왜'와 뉴스에 줄 절을 갖지 않았다. earnings-summary.js questionLine이 답이 없을 때도 줄을 만들었고, market-timeline.js slotSummaryText가 같은 값 요약을 그대로 썼다.
- fix: day-narrative.js에 kinds(그날 큰 움직임 이유의 종류)와 tilt(모두/대부분 하락·상승이면 '부담이 된 날'/'유리하게 작용한 날', 섞이면 한쪽 부담 없음) 절, nextForkOf·nextFact. 오늘 '왜' 위에 kinds, 오늘 머리와 뉴스 사건에 '다음 확인' 단추. questionLine은 답이 있을 때만, 같은 값 요약은 빼고, 세일즈포스 줄은 전망 수치를 이유로 대신해 숫자 셋 이하.
- violated_rule: 얼굴에 '못 함·기다림·수집' 문장 금지; 블록마다 한 줄 읽기
- prevention: ci-day-cause-check 'v60.86 day narrative of the 12/3 night: …'(kinds, 다음 갈림길, 실적 줄 숫자 셋, 뉴스 tilt 문장)과 tiltSaid 단위 행(둘·넷·섞임·하나); unit-cases/earnings-summary-company-events.mjs lines[2]·question.subject; ci-narrative-bridges-check slotSummaryText 행.
- verification/residual: node scripts/ci-day-cause-check.mjs; node scripts/ci-narrative-bridges-check.mjs; node scripts/ci-screen-structure-check.mjs --face-words --routes home,briefing,market-news
- files: src/domain/market/story/day-narrative.js, src/ui/components/home-face.js, src/ui/pages/news.js, src/ui/components/market-timeline.js, src/domain/briefing/earnings-summary.js, src/domain/market/day/why-rows.js, scripts/ci-day-cause-check.mjs, scripts/ci-narrative-bridges-check.mjs, scripts/unit-cases/earnings-summary-company-events.mjs

## P2928 - v60.86 - 같은 40자 이상 문장이 두 화면에 그대로 찍히고, 시장 화면 첫 화면이 무엇·왜·그래서·다음 네 요소를 갖췄는지 검사가 없음 (2026-12-05)

- symptom/reproduction: 오늘의 한국 문장이 한국 화면 머리와 같았고, 오늘 흐름 줄이 시장 폭의 축 문장을 그대로 반복했다. 첫 화면에 '다음 확인'이나 '그래서'가 없는 화면이 검사 없이 지나갔다.
- root_cause: screen-structure 검사는 경로 사이 중복만 보았고(crossRouteDuplicates), 같은 경로 안 뷰 사이 문장과 머리 요소는 재지 않았다.
- fix: screen-structure.mjs measureState가 sentences·firstScreen을 돌려주고, crossViewDuplicates(허용: 매크로 신용 ↔ 테마 AI 한 쌍)와 HEAD_ELEMENTS·headElementsMissing을 둔다. ci-screen-structure-check가 뷰 중복을 두 모드 모두에서, C5 머리 네 요소를 --face-words에서 실패로 본다(--verbose는 빠진 뷰의 첫 화면을 찍는다). 오늘은 bridge의 짧은 절 + 소유 화면 링크, 한국은 짧은 라벨 줄로 바꿨다.
- violated_rule: 한 문장, 한 화면 — 다른 화면 문장은 ≤20자 라벨 링크로
- prevention: ci-narrative-bridges-check 'v60.86 view duplicates …'가 crossViewDuplicates(같은 경로 두 뷰 포함 실패, 허용 쌍 통과)와 headElementsMissing 단위 행을 단정한다. ci-screen-structure-check --face-words가 HEAD_FOUR_VIEWS의 빠진 요소를 실패로 낸다.
- verification/residual: node scripts/ci-narrative-bridges-check.mjs; node scripts/ci-screen-structure-check.mjs --face-words
- files: scripts/lib/screen-structure.mjs, scripts/ci-screen-structure-check.mjs, scripts/ci-narrative-bridges-check.mjs, src/ui/components/home-face.js, src/ui/components/rotation-block.js

## P2927 - v60.86 - 브리핑 머리가 상태와 이유를 두 문장 안에 말하지 않고, 오늘 모양 문장을 되풀이하며 오늘 밤 일정이 뒤에 묻힘 (2026-12-05)

- symptom/reproduction: 브리핑 첫 화면이 S&P 500 칩과 오늘 화면의 모양 문장으로 시작해 '왜'가 아래 블록에 있었고, 머리 문장이 두 곳(hero·해설)에 있었다. 확인 목록은 12/4 고용보고서부터 보여 오늘 밤 청문회·ISM이 뒤에 있었다. SOXX·S&P 500 0.0% 같은 이름·부호 표기가 화면마다 달랐다.
- root_cause: briefing-report.js paintHero가 오늘의 모양 문장을 다시 썼고, #briefing-read가 hero 뒤에 있었다. briefing-read.js 확인 목록이 갈림길 사건만 읽었다. earnings-cells.js 지수 단계가 signedText 1자리를 써 -0.04%를 0.0%로 찍었다.
- fix: #briefing-read를 hero 앞의 머리(br-head)로: briefingHead = '{md} 미국 정규장은 S&P 500 기준 {보합/상승/하락}이었습니다.' + 원장 why 한 문장, 그 아래 '시장 상태 판정 →'·'다음 확인 ↓' 단추. hero는 라벨·칩만. tonightRows가 12시간 안 일정 둘을 확인 목록 앞에 '오늘 밤 …'으로. 갈림길 카드에 '지난 발표' 한 줄. weekSaid가 10bp 이상 금리 변화에 금리·주가 관계 한 문장. 지수 단계는 thresholdText 부호 규칙, SOXX는 fundName, 판정 요인 이름은 verdictTallyName.
- violated_rule: 한 화면은 자기 축 문장 하나, 머리 = 상태 + 이유 ≤2문장; 부호·소수 한 규칙
- prevention: ci-day-cause-check 'v60.86 briefing head: …'(두 문장, 모양 문장 없음), 순서 단정 read < hero < day < sequence와 'one head line'; ci-architecture-browser-check briefingSummary headFirst·heads === 1; unit-cases/earnings-summary-company-events.mjs 'the index step keeps its side under 0.05%'(이전 코드는 'S&P 500 0.0%'로 실패).
- verification/residual: node scripts/ci-day-cause-check.mjs; node scripts/ci-esm-core-unit-check.mjs (unit-cases/earnings-summary-company-events.mjs); node scripts/ci-architecture-browser-check.mjs
- files: index.html, src/ui/components/briefing-report.js, src/ui/components/briefing-read.js, src/ui/styles/briefing-report.css, src/domain/briefing/market-read.js, src/domain/briefing/earnings-cells.js, src/domain/briefing/earnings-summary.js, src/domain/market/day/why-rows.js, src/ui/components/home-regime.js, scripts/ci-day-cause-check.mjs, scripts/ci-architecture-browser-check.mjs, scripts/ci-market-story-check.mjs, scripts/unit-cases/earnings-summary-company-events.mjs

## P2926 - v60.86 - 12/3 밤 오늘 '왜'가 네 줄에서 한 줄(몽고DB)로 줄어 보임 — 옛 생산기가 만든 원장을 읽은 재생, 그리고 등록표에서 빠진 사건이 창 안에서 사라지는 길 (2026-12-05)

- symptom/reproduction: v60.86 재생(d1203b, 12/3 22:50)에서 오늘 '왜'와 브리핑 '움직인 것'이 몽고DB 한 줄만 보였다. 같은 날 원래 화면은 비트코인 -12.3%, 몽고DB -19.4%, C3AI -18.9%, 엔비디아 -3.2% 네 줄이었다.
- root_cause: 코드가 아니라 재생 데이터: d1203b/public-data/market-day.json은 12/3 13:44Z에 배포된 이전 생산기(v60.84)가 만든 원장이라 사실 119개, company-event 사실 0개, 비트코인 실시간 가격 사실 없음, C3AI 브리프 순위 없음이었다. 같은 입력을 현재 코드와 HEAD 코드로 다시 만들면 네 줄이 모두 나온다(scratchpad why.mjs·why-head.mjs). 별도로, 등록표 행(nvda-house-interview-20261201)이 지워지면 창 안에서 다시 만든 원장에서 그 사건 사실이 사라지는 길이 있었다.
- fix: facts.js heldEventFacts: 직전 원장의 kind:'event' 사실 가운데 등록표에서 빠진 것을 2일 창 안에서 이어 받는다(가중치 70 이상 3, 아니면 1). build-market-day.mjs가 직전 market-day.json을 previous로 넘긴다. 12/3 밤 원장·브리프·실적 달력을 scripts/fixtures/day-why-20261203/에 고정했다.
- violated_rule: 원장 재구성은 이미 기록한 사건을 등록표 편집으로 잃지 않는다
- prevention: ci-day-cause-check 'v60.86 why rows of the 12/3 night: four rows …'가 고정 입력에서 네 줄(라벨·이유·변동)을 단정하고, 'v60.86 a held event of the previous ledger stays in the window …'가 12/3에는 남고 12/5에는 빠짐을 단정한다(이전 코드는 둘째 단정에서 실패).
- verification/residual: node scripts/ci-day-cause-check.mjs
- files: src/domain/market/day/facts.js, scripts/build-market-day.mjs, scripts/fixtures/day-why-20261203/market-day.json, scripts/fixtures/day-why-20261203/event-briefs.json, scripts/fixtures/day-why-20261203/earnings-calendar.json, scripts/ci-day-cause-check.mjs

## P2925 - v60.86 - 한국 머리가 왜·그래서가 없고 코스피 5거래일 수치가 기준별로 두 번, 시나리오는 '무슨 일이 있었나'가 뒤에 오고 비용 가설·SOFR 용어가 카드 얼굴에 (2026-12-05)

- symptom/reproduction: 12/3 한국 머리는 지수 움직임만 말하고 외국인 순매수나 앞선 테마를 말하지 않았다. 코스피 5거래일이 +17.1%(12/3까지)와 +13.9%(12/2까지)로 한 화면에 함께 섰고, '-39.5%'·'+120.4%'(수출)가 풀이 없이 나왔다. 시나리오 보기는 무슨 일이 있었나가 시나리오 뒤였고 카드에 '비용이 작은 쪽', 기본 확률·SOFR 용어가 얼굴에 있었다.
- root_cause: korea-participation 머리에 이유 줄이 없었고 cross-readings korea-won face가 자기 창의 코스피 수치를 따로 찍었다. renderMarketStory가 시나리오 깊이 블록 뒤에 섹션을 붙였고 decision-frame 표가 얼굴에 있었다.
- fix: korea-participation이 표본 5거래일 선두 테마(leader5)를 내고 paintKoreaWhy가 koreaHeadWhy(선두 테마+외국인 두 창)를 머리 아래에. korea-won face는 원/달러만, koreaPlaceSaid는 '고점보다 아직 N% 아래라 … 안의 반등'. exportChangeWords('1년 전의 약 2.2배(조업일수 차이 포함)'). 무슨 일이 있었나를 시나리오 앞으로, decision-frame 표는 원자료 접기로, '이 경우 덜 불리한 선택'·'시장 가격도 이쪽' 같은 쉬운 이름.
- violated_rule: 머리는 무엇·왜·그래서 — 한 수치는 한 기준
- prevention: scripts/unit-cases/market-state-face.mjs: 'v60.86 the 한국 head says why (foreign flow, leading theme) and what to check next', 'v60.86 a big export yoy reads as a multiple'; ci-market-story-check rebound 행.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs; node scripts/ci-market-story-check.mjs; node scripts/ci-regime-scenarios-fixture.mjs
- files: src/domain/market/korea/korea-participation.js, src/ui/components/korea-participation.js, src/domain/market/korea/korea-policy.js, src/domain/market/regime/cross-readings.js, src/domain/market/story/market-story.js, src/ui/components/market-story.js, src/ui/components/market-narratives.js, src/ui/components/decision-frame.js, src/ui/components/macro-crossroads.js, src/domain/content/choice-words.js

## P2924 - v60.86 - 시장 폭·투자 심리 얼굴이 그날 상승 비율·연결 문장·자금 흐름 의미 없이 '갱신 전'과 부호 거리, 거래일 수로 읽힘 (2026-12-05)

- symptom/reproduction: 12/3 시장 폭은 그날 오른 종목 비율을 입력으로만 쓰고 얼굴에 없었으며 '60%까지 -6%p', '판정이 바뀌는 조건: … 시장 폭 → 중립 · 중립까지 -2%p'로 방향을 독자가 풀어야 했다. 투자 심리는 자금 흐름 여섯 행마다 '11/18 갱신 전'을 찍고 무엇을 뜻하는지 말하지 않았고, '12/2 종가 0.0%'(-0.04%), '최근 164거래일 중 위치', '정크본드 수요', '3년 순위 72/100'이 풀이 없이 섰으며, 심리가 판정·시장 폭과 어떻게 이어지는지 말하는 줄이 없었다.
- root_cause: breadth-face가 부호 거리를 만들었고 research-reference 행이 stale 태그를 행마다 찍었다. 자금 흐름 행을 묶어 읽는 함수, 심리를 판정에 잇는 함수가 없었다. 온도 타일은 고정 1자리 pct로 작은 움직임을 0.0%로 반올림했다.
- fix: breadth-face shareGap('60% 선보다 6%p 위'), 시장 폭 판정 줄은 distanceFace, 머리 아래 sessionShareText('12/2 하루는 S&P 500 종목의 64%가 올랐습니다'). research-reference: stale 행은 '11/18 기준' 날짜와 hover. 새 fund-flow-read.js(들어온 곳·빠진 곳·기울기), sentiment-link.js(심리→판정·시장 폭, 시장 폭 링크). market-temperature dayChangeText(thresholdText 부호 규칙)·rankWords, sentiment-board sampleWords('최근 약 8개월')·'고위험 회사채 수요', cooling-range 문장 교과서 말투 제거.
- violated_rule: 기다림·수집 문장은 hover로, 얼굴은 중립 날짜 — 숫자는 0으로 반올림되지 않는다
- prevention: scripts/unit-cases/market-state-face.mjs: 'v60.86 시장 폭 names the day's advance share', 'v60.86 temperature tile and rank words', 'v60.86 the rank window in months, not sessions', 'v60.86 the fund flows say where money went', 'v60.86 투자 심리 ties to the verdict and 시장 폭', 'v60.86 투자 심리 says why it is 중립 and what turns it'; scripts/fixtures/threshold-text-cases.mjs 'v60.86 a share above its line reads 위'; ci-research-reference-check 'v60.86 a stale row shows … a neutral dated label'.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs; node scripts/ci-research-reference-check.mjs
- files: src/domain/market/breadth/breadth-face.js, src/ui/components/breadth-board.js, src/ui/components/research-reference.js, src/domain/research/words.js, src/domain/market/sentiment/fund-flow-read.js, src/domain/market/sentiment/sentiment-link.js, src/ui/pages/sentiment.js, src/ui/components/sentiment-board.js, src/ui/components/market-temperature.js, src/domain/market/story/bridges.js, scripts/unit-cases/market-state-face.mjs, scripts/fixtures/threshold-text-cases.mjs, scripts/ci-research-reference-check.mjs

## P2923 - v60.86 - 시장 상태 얼굴이 부호 붙은 거리·bp·내부 용어로 읽혀, 같은 판정 요인 수가 화면마다 다른 이름 (2026-12-05)

- symptom/reproduction: 12/3 시장 상태 요인 칸이 '부담까지 +30bp', '양호까지 -0.4pt', '중립까지 -2%p'로 방향을 독자가 풀어야 했고, 금리와 신용 짝은 '10년 금리가 +18bp', 무슨 일이 있었나는 '10년 금리 +18bp는'으로 bp를 얼굴에 찍었다. 요인 수는 시장 상태 '시장 상태 요인', 오늘 '미국 요인'으로 이름이 달랐고, 레이더 '추세 15 (+12)'는 단위가 없었으며 '주도 영역 이탈'·'매도 소진·회복 조건'·'(참고)'·'조건 충족 1/3, 아직 성립 아님'·'반증' 같은 내부어가 남았다.
- root_cause: factor 칸과 시장 폭 판정 줄이 flipDistance.label(부호 붙은 기계 문장)을 그대로 찍었고, cross-readings·market-story lead가 bp 문자열을 face로 넘겼다. 요인 수 이름은 각 화면이 문자열로 따로 만들었다.
- fix: src/domain/market/regime/distance-face.js distanceFace가 거리를 '0.30%p 더 오르면 부담', 'VIX 0.4 더 내리면 양호'로 말하고 시장 상태 칸과 시장 폭 판정 줄이 함께 쓴다(부호 문장은 hover·원자료). display-names.js verdictTallyName('판정 요인 n개 중 부담 m개'). cross-readings rates-credit face와 market-story lead는 faceUnits로 %p. 레이더에 단위 줄, '(5일 +12)'. 조합·흐름 이름은 쉬운 말(주도주 이탈, 바닥 확인 신호, 남은 조건, 되돌아가는 조건, 조건 3개 중 1개), 시나리오 근거는 '회사채 추가 금리'로.
- violated_rule: 얼굴은 쉬운 말과 %p — bp와 부호 거리는 원자료 표에만
- prevention: scripts/unit-cases/market-state-face.mjs: 'v60.86 a credit distance in %p with its side in words', 'v60.86 a VIX distance names the index, not its line', 'v60.86 the verdict tally names its factors once', 'v60.86 a flow count in words'; ci-esm-core-unit-check 'v59.97 … +11bp printed 10-year'가 lead의 '+0.11%p'를 단정; ci-market-story-check rebound 행 '(지금보다 6.5% 아래)'.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs; node scripts/ci-market-story-check.mjs
- files: src/domain/market/regime/distance-face.js, src/ui/components/market-regime.js, src/domain/content/display-names.js, src/domain/market/regime/cross-readings.js, src/domain/market/story/market-story.js, src/domain/shared/claim.js, src/ui/components/regime-radar.js, src/ui/components/market-structure.js, src/domain/market/regime/scenario-outlook.js, src/domain/market/regime/regime-scenarios.js, src/ui/components/decision-frame.js, src/domain/content/choice-words.js, scripts/unit-cases/market-state-face.mjs, scripts/ci-market-story-check.mjs, scripts/ci-screen-tasks-browser-check.mjs, scripts/ci-esm-core-unit-check.mjs

## P2922 - v60.86 - 같은 연결 문장이 시나리오·한국, 오늘·시장 폭에 그대로 두 번 나오고, 외국인 수급 창이 화면마다 반대로 읽힘 (2026-12-05)

- symptom/reproduction: 12/3 시나리오와 한국이 '달러는 올랐지만 원화는 강하고 외국인은 사고 있어…' 문장을 글자 그대로 함께 찍었고, 오늘과 시장 폭이 주도주·시장 폭 문장을 함께 찍었다. 환율 읽기는 '20거래일 순매도', 시나리오·한국은 '외국인은 사고 있어'라 같은 외국인 수급이 화면마다 반대였다(5거래일 +6.0조, 20거래일 -5.4조).
- root_cause: bridges.js 충돌 쌍에 주인 화면이 없어 bridgesFor가 쌍의 모든 화면에 같은 said를 돌려줬고, 외국인 순매수를 읽는 함수가 세 곳(시나리오 입력, 한국 머리, krw-read)에 따로 있어 창(5일/20일)을 각자 골랐다.
- fix: bridges.js 쌍마다 owner·clause·link를 둔다: 주인 화면만 전체 문장, 다른 화면은 자기 절과 20자 이하 링크 줄(market-story.js bridgeLinkButton). 외국인 수급은 src/domain/market/korea/foreign-flow-read.js foreignFlowRead 하나가 두 창을 함께 말하고(clause·turnNote·short), bridges·krw-read·한국 머리(koreaHeadWhy)가 읽는다.
- violated_rule: 한 문장은 한 주인 화면 — 다른 화면은 링크로
- prevention: scripts/unit-cases/market-state-face.mjs: 'v60.86 한국 owns the dollar-against-Korea sentence, without repeating the head's windows', 'v60.86 시나리오 says its own clause and links to 한국', 'v60.86 시장 폭 owns the leaders-breadth sentence; 오늘 links to it', 'v60.86 the foreign read names both windows' (이전 코드는 owner·link·foreignFlowRead가 없어 실패).
- verification/residual: node scripts/ci-esm-core-unit-check.mjs (unit-cases/market-state-face.mjs); node scripts/ci-narrative-bridges-check.mjs
- files: src/domain/market/story/bridges.js, src/domain/market/korea/foreign-flow-read.js, src/ui/components/market-story.js, src/ui/components/krw-read.js, src/ui/components/korea-participation.js, src/domain/market/korea/korea-participation.js, scripts/unit-cases/market-state-face.mjs

## P2921 - v60.86 - 매크로·금리와 환율 얼굴이 bp·보류·수집 대기 문구와 규칙 문단을 보여 주고, 매크로 요약 연결 문장을 자산군이 그대로 되풀이함 (2026-12-05)

- symptom/reproduction: 12/3 replay: 자산군 관계 행이 매크로 요약의 금리 연결 문장을 똑같이 찍었다. 신용 카드는 '하이일드 351bp'·'하이일드 스프레드가 381bp … 자체 기록 상위 10%'를 썼고 게이지 눈금은 350/450이었다. 곡선 블록은 '공식 곡선은 시장 종가보다 늦게 나옵니다'를, 물가 장은 '방향 보류'·'기대인플레 판정 수집 대기'를, 사분면은 '속도 보류'를 얼굴에 올렸다. 열 개 주제 장은 판정 규칙 문단과 판정 기준 표를 접지 않고 보였다. 발표 카드에는 읽기 한 줄이 없었고, 매크로 머리에는 그래서 증시에 무슨 뜻인지가 빠졌다. 환율 머리에는 한국 주식에 대한 뜻이, 자산군 머리에는 그날 생긴 사건이 없었다.
- root_cause: 얼굴 단위 변환(faceUnits)이 축 행 일부에만 걸려 있었다. 하이일드 수치에는 쉬운 이름이 하나도 정해지지 않았다. 판정 대기 행(waitingRows)과 축 원자료 표가 장의 detail에 섞여 얼굴에 나왔다. 사슬(macro-chain.js)에는 이웃 화면이 짧게 인용할 문구가 없어서, 자산군이 lead 문장을 통째로 복사했다.
- fix: face-terms.js에 faceCreditTerms를 추가했다(하이일드 국채 대비 추가 금리 x.xx%p). macro-board.js: axisRow의 이유·조건 줄과 게이지(faceGauge)를 %p로 바꾸고, 지렛대가 없는 규칙은 hover로 보냈다. 자산군 머리는 assetsDayLine(그날 |z| 최대 자산)이 먼저 나오고, 관계 행은 사슬의 cite(20자 이하)를 링크로만 인용한다. 상관 제목에는 so-what 절이 붙고, 엔 카드에는 fxMeaning 절이 붙는다. 사분면은 '속도 경계선'이라고 쓴다. macro-read.js: regime.plain을 매크로 머리 두 번째 문장으로 쓴다. macro-chain.js: cite를 추가하고 신용 범위를 %p로 바꿨다. macro-chapters.js(domain·UI): 바뀌는 조건은 방법 폴드, 축 원자료 표와 판정 대기 행은 원자료 표 폴드로 옮겼다. 각 장은 상태 + so-what + 시각화로 구성되고, 물가 방향 '방향 보류'는 '뚜렷한 방향 없음'으로 쓴다. curve-basis.js: 늦게 공표된다는 이유는 hover로 보냈다. release-zone-bar.js: releaseReading이 밴드 소유자(release-zones.js)의 한 줄 읽기를 카드 위에 올린다(밴드가 없으면 줄도 없다). krw-read.js·krw-decomposition.js: 원인 문장에 한국 주식 so-what을 붙이고, 기간을 표시하고, 시나리오 링크를 추가했다. rate-hub.js: 조건마다 '움직이기 시작하는' 신호를 붙였다. 유가·금 카드: 사슬 절 한 줄과 주제 링크를 추가했다. index.html: '그 밖의 통화'를 원자료 표 폴드로 옮겼다.
- violated_rule: 한 문장은 한 화면이 소유한다(이웃은 20자 이하 링크 인용). 얼굴은 %p로 쓰고, 규칙 문단과 대기 문구는 폴드에 둔다.
- prevention: scripts/unit-cases/macro-faces.mjs가 faceCreditTerms의 %p 이름, faceGauge의 %p 눈금, assetsDayLine(이상 이동이 머리, 조용한 날은 빈 줄), fxMeaning의 한도, 사슬 cite(20자 이하, lead와 다름, 하락이면 할인율 완화), releaseReading(밴드가 없으면 줄도 없음), regime.plain(성장 방향이 없으면 빈 줄)을 단정한다. 이 함수와 필드는 변경 전 코드에 없어서 모두 실패한다. unit-cases/verdict-list.mjs는 대기 행이 얼굴 detail을 떠나는지('v60.86 the waiting row leaves the face numbers'), unit-cases/cross-asset.mjs는 곡선 지연 이유가 hover에 있는지('v60.86 the curve's lag reason leaves the face')를 단정한다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs (unit-cases/macro-faces.mjs, verdict-list.mjs, macro-chapters.mjs, cross-asset.mjs); node scripts/ci-data-audit-contract-check.mjs; node scripts/ci-fold-kind-check.mjs; replay-v6086-r3-market
- files: src/domain/content/face-terms.js, src/ui/components/macro-board.js, src/ui/components/macro-chapters.js, src/domain/macro/macro-chapters.js, src/domain/macro/macro-chain.js, src/domain/macro/macro-read.js, src/domain/macro/curve-basis.js, src/domain/macro/krw-decomposition.js, src/ui/components/krw-read.js, src/ui/components/rate-hub.js, src/ui/components/release-zone-bar.js, src/ui/components/event-briefs.js, index.html, scripts/unit-cases/macro-faces.mjs, scripts/unit-cases/verdict-list.mjs, scripts/unit-cases/macro-chapters.mjs, scripts/unit-cases/cross-asset.mjs, scripts/ci-data-audit-contract-check.mjs, scripts/ci-architecture-browser-check.mjs, _artifacts/ux-audit-20261202/tools/replay.mjs

## P2920 - v60.86 - 기술적 분석 카드가 숫자 줄로 시작하고(뜻 없음), 대표 종목 카드에 읽기가 없고, 종목 분석이 쉼표로 이은 조건 목록과 '시세 서버 응답이 없어' 문구를 얼굴에 올림 (2026-12-05)

- symptom/reproduction: 12/2 재연에서 지수 카드는 차트 아래 '50일선 -5.1% · 200일선 -2.7% 직전 스윙 고점 31,224(10/6) 못 넘음 · 저점 25,029(11/20) 지킴'만 있어 그 자리가 판정에 무슨 뜻인지 말하지 않았다('스윙'은 풀이 없음). 대표 종목 카드 열 개는 숫자만 있었고 머리는 몇 개가 50일선 아래인지만 말했다. 종목 분석 머리 뒤에 '150·200일선 아래, 200일선 하락, 50일선 약함, 50일선 아래, 52주 저점 근처, 52주 고점과 멂, 지수보다 약함'이 한 문장으로 이어지고, 바닥에 '시세 서버 응답이 없어 일봉 대신 발행된 스크리너 값을 보여 줍니다.'가 있었다. 반등 추적 줄과 '지난 하락과 비교' 블록은 위 카드·머리와 잇는 말이 없었다.
- root_cause: market-candles의 카드 문단이 barsChartReading.facts(거리 숫자)와 교차 확인 줄을 그대로 그렸고, 카드 한 줄 읽기를 만드는 소유자가 없었다. stock-chart.js 대체 화면은 setupText의 조건 낱말을 쉼표로 이어 붙였다.
- fix: market-charts.js cardReadLine(직전 저점 지킴/잃음 · 50일선 쪽 · 넘어야 할 직전 고점, 숫자 2개 이하, 지수 종가 카드는 교차 확인 행, 일봉 카드는 자기 스윙)과 stockCardLine(50일선 위·아래 → 지수를 받치는·끄는 쪽), 카드 순서 머리 → 한 줄 → 차트 → 약화 가격. 거리·직전 고점·저점은 카드 원자료 표로, '스윙'은 얼굴에서 '직전 고점·저점'. stockGroupSaid가 지수를 가장 크게 끄는 두 종목을 이름으로. 반등 추적 줄 뒤 reboundTieSaid(카드의 '추세 확인 전'과 잇는 절), '지난 하락과 비교' 앞 fallDepthSaid(과거 하락 순위 상위 1/3이면 깊은 편 → 하락의 무게가 실린 지수). 종목 분석 대체 화면 머리는 '200일선(장기 평균선) 아래라 하락 추세입니다 — 상승 추세 조건(오르는 종목이 갖춘 가격 조건)은 하나만 갖췄습니다.', 못 갖춘 조건은 쉬운 이름의 행(dl), 바닥은 '스크리너 종가 기준(12/2)'과 '일봉 차트 다시 불러오기'(이유는 버튼 hover). ci-chart-scale-browser-check는 일봉 없는 카드의 최근 종가 선(recentCloseSeries)을 허용하도록 맞춤.
- violated_rule: 블록마다 숫자 앞에 뜻을 말하는 한 줄; 쉼표로 이은 조건 목록 금지; 못 한다는 문장은 얼굴 밖(DESIGN §6.1-8)
- prevention: ci-esm-core-unit-check가 카드 한 줄(안쪽·저점 잃음·고점 넘음·일봉 카드는 자기 가격 단위), 종목 카드 한 줄, 대표 종목 머리의 끄는 종목 이름, 하락 깊이 읽기, 반등 잇는 절을 단정한다('v60.86 index card line …', 'v60.86 stock card line', 'v60.86 stock group head names the drag', 'v60.86 fall depth reading', 'v60.86 rebound tie clause'). ci-screen-structure-check --face-words --routes charts 0건, 종목 분석 머리 숫자 2개 이하(hard limit) 통과.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs; node scripts/ci-screen-structure-check.mjs --face-words --routes charts; node scripts/ci-chart-scale-browser-check.mjs; 재연 replay.mjs --clock 2250 --only charts-indexes,charts-stocks,charts-analysis --out replay-v6086-r2-themes
- files: src/domain/technical/market-charts.js, src/ui/components/market-candles.js, src/ui/components/market-story.js, src/ui/components/stock-chart.js, src/ui/pages/charts.js, src/ui/styles/chart-quality.css, scripts/ci-esm-core-unit-check.mjs, scripts/ci-chart-scale-browser-check.mjs

## P2919 - v60.86 - 지도·테마 순위·AI 공급망·한국·테마 상세 머리가 상태어나 숫자 목록으로 시작하고, 블록마다 앞뒤를 잇는 한 줄 읽기가 없었으며 AI 자금 고리가 '100bp'를 그대로 찍음 (2026-12-05)

- symptom/reproduction: 12/2 재연에서 지도 머리는 섹터 수익률 나열, 테마 순위 머리는 순위 이동 숫자, AI 공급망 머리는 '조달·할인율 주도 하락' 판정어로 시작했고 자금 고리에 '100bp'·'+18bp'가 풀이 없이 나왔다(--face-words 실패 2건). 같은 테마의 1개월 수치가 순위 -4.7%p, 요약 -8.5%, 상세 -6.5%로 기준 표시 없이 보였다. 한국 탭은 한국 테마 블록이 머리를 가져가 미국→한국 연결 줄이 머리가 아니었고, 한국 반도체 상세 머리는 표 첫 줄이었다.
- root_cause: 각 블록이 자기 판정어·수치 목록으로 시작했고 머리를 만드는 소유자가 블록마다 없었다. 자금 고리는 원자료 단위(bp)를 얼굴에 그대로 썼다.
- fix: sector-map.js sectorMapHead(상위 열 곳 대 나머지 가중 수익률, 오른 종목 비율, 강·약 섹터 둘, 두 문장 숫자 둘)와 지도 아래 이름표 줄. theme-strength.js rankHead(양 끝 이름 + 몰린 묶음 이유)와 순위 이동 읽기 줄. ai-chain-flow.js 머리를 '주문 1년 전보다 증가, 분야 n개 중 d개 하락' + 뜻 한 문장으로, 가격·주문·자금 칸과 층 표에 읽기 줄, 층 판정어를 평이한 꼬리표로. ai-funding-chain.js bpToPp로 얼굴만 %p(원자료 표는 bp 유지). evidence-table·setup-board-view·themes-rotation·sectors.js에 비교·원인 읽기 줄과 열 기준 이름('1개월, S&P 500보다(%p)', '· 1개월 수익률'). themes.js 한국 탭 머리는 미국↔한국 연결 줄. 하루 자금 흐름이 없을 때 요약 머리는 sectors.js rotationQuadrantHead(앞선 섹터·힘 빠지는 섹터 + 앞선 수가 말하는 쏠림, 숫자 둘)로, 약 50일 상대강도 전문은 산점도 아래로(픽스처에서 머리 숫자 8개였음). AI 층 표는 제목·읽기·범례·표를 한 블록으로(폰 블록 8→7 한도). detail.js 상세 머리 '<테마>는 '<단계>' 단계입니다 — <뜻>. <주가×전망 문장>', 왜 읽기 '이익 전망 올린 종목 X개, 내린 종목 Y개 — 뜻', memberHead로 한국 테마 상세 머리(이번 주 중간값 대 3개월).
- violated_rule: 머리 하나는 상태·이유·뜻을 두 문장 숫자 둘 안에; 블록마다 원인·비교·결과 한 줄; 풀이 없는 단위 금지
- prevention: scripts/unit-cases/theme-faces.mjs가 bp→%p, 지도 머리 두 문장 숫자 둘, 순위 머리 양 끝·이유를 단정한다. scripts/unit-cases/ai-chain.mjs가 머리 꼬리표와 층 표 꼬리표를 새 말로 단정한다. --face-words는 themes·theme-detail·charts 0건.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs; node scripts/ci-screen-structure-check.mjs --face-words --routes themes,theme-detail,charts (PASS); node scripts/ci-boot-bundle-budget-check.mjs (535,562 / 539,500); 재연 replay-v6086-r2-themes 데스크톱·폰
- files: src/ui/components/sector-map.js, src/ui/components/theme-strength.js, src/ui/components/ai-chain-flow.js, src/ui/components/ai-funding-chain.js, src/ui/components/evidence-table.js, src/ui/components/setup-board-view.js, src/ui/components/themes-rotation.js, src/ui/pages/themes.js, src/ui/pages/themes/sectors.js, src/ui/pages/themes/detail.js, src/ui/styles/themes-page.css, index.html, scripts/unit-cases/ai-chain.mjs, scripts/unit-cases/theme-faces.mjs

## P2918 - v60.86 - 시나리오·한국 테마 카드가 숫자 잇기 문장과 '긴 추세 앞섬 미충족' 같은 규칙어로 시작해 단계의 뜻·이유·과거·바뀌는 조건이 섞여 있었음 (2026-12-05)

- symptom/reproduction: 12/2 재연에서 필수소비재 카드는 단계 이름 뒤에 1주·1개월·3개월·6개월 수익률과 50일선 비율을 한 줄에 이어 쓰고, '긴 추세 앞섬 충족 · 조정이 무너지지 않음 충족 · 신용 안정 미충족'과 같은 단계 기록 집계, 대응별 득실을 같은 높이에 늘어놓았다. 단계가 무엇을 뜻하는지, 왜 그 단계인지, 과거에는 어땠는지, 무엇이 바뀌면 단계가 바뀌는지가 구분되지 않았다.
- root_cause: theme-playbook-view.js themeCard가 플레이북 행의 필드를 차례대로 문단·통계 칸으로 그렸고, 단계 이름을 평이한 말로 옮기는 소유자가 없었다(basisText 규칙어가 얼굴까지 올라옴).
- fix: src/domain/content/theme-stage-words.js(stagePlainClause: 단계 뜻을 미국 6개월·한국 3개월로, stageConditionPlain: 단계 조건을 평이한 말로). themeCard는 결론 한 줄('<테마>는 '<단계>' 단계입니다 — <뜻>. <왜>.') 뒤에 지금 단계 / 왜 / 과거에는 / 바뀌는 조건 네 묶음의 이름표 줄로 다시 짜고, 1주·3개월·단계 정의·조건 충족·전문가 기준·같은 단계 집계·과거 빈도·틀렸을 때의 폭·기회비용·대응 넷·표본·근거 종류는 원자료 표 접힘으로 옮겼다. 상세 화면 단계 줄도 같은 조건 말을 쓴다.
- violated_rule: 얼굴은 결론 한 줄 + 이름표 줄, 한 문장 숫자 셋 이하, 원자료는 접힘
- prevention: scripts/unit-cases/theme-faces.mjs가 단계 뜻의 기간(미국 6개월, 한국 3개월), 보류 단계의 빈 문장, 조건 말 변환을 단정한다. ci-screen-structure-check --face-words가 테마 화면의 머리 하나·풀이 없는 용어 0을 지킨다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs (unit-cases/theme-faces.mjs); node scripts/ci-screen-structure-check.mjs --face-words --routes themes,theme-detail,charts; 재연 _artifacts/ux-audit-20261202/shots-after/replay-v6086-r2-themes/themes-scenario-*.png
- files: src/domain/content/theme-stage-words.js, src/ui/components/theme-playbook-view.js, src/ui/styles/themes-page.css, scripts/unit-cases/theme-faces.mjs

## P2917 - v60.86 - 스크리너 머리가 팩터 용어와 계산 수를 늘어놓고, 사후 검증이 결과의 쓰임을 말하지 않으며, 빈 포트폴리오 머리가 제목보다 큼 (2026-12-05)

- symptom/reproduction: 후보 머리가 팩터 이름과 출처 연구를 그대로 보였고, 표 위 문구는 계산된 종목 수를 줄줄이 이었다. 사후 검증 머리는 t값과 표본을 늘어놓을 뿐 후보 목록을 어떻게 써야 하는지 말하지 않았다. 빈 포트폴리오는 28px 머리 아래 작은 제목이 따로 있어 위계가 뒤집혔고, 종목이 있는 포트폴리오 머리는 가장 크게 움직인 종목이 왜 움직였는지 말하지 않았다. AI 질문 칩 '내 포트폴리오 한쪽에 쏠려 있어?'는 질문 틀이 판단 질문으로 읽지 못했다('쏠림'만 맞음).
- root_cause: preset-lessons.js에 쉬운 문장이 없어 머리가 연구 요약 문장을 썼고, validationConclusion은 통계 결과만 말했다. portfolio.js 빈 상태는 머리와 제목을 따로 그렸다.
- fix: preset-lessons.js가 조건마다 face 문장과 presetMarketTie(지금 시장 판정과 조건이 잘 통한 환경의 관계)를 갖는다. table.js 머리는 '{n}종목 순위'만, 계산 수는 title로. filters.js 백분위 칩은 '상위 n% 안(백분위 v 이상)'. validationConclusion은 2문장·수치 2개로 결과와 후보 목록의 쓰임('살 종목이 아니라 차트와 재무로 확인할 출발점')을 말한다. 빈 포트폴리오는 머리 하나(제목 크기), 종목이 있으면 머리 둘째 문장이 가장 크게 움직인 종목의 이유(holdingWhySentence). 칩은 '내 포트폴리오 비중 괜찮아?', 재무 공시·스크리너 칩은 화면에 이미 찍힌 수치 대신 그 뜻을 묻는다.
- violated_rule: 보기마다 머리 하나, 용어 없이, 결과는 그 쓰임까지(DESIGN §6.1-1, §6.1-5)
- prevention: scripts/unit-cases/stock-face-heads.mjs가 사후 검증 머리(후보 목록의 쓰임, 2문장·수치 2개)와 포트폴리오 이유 문장을 단정하고, ci-esm-core-unit-check의 presetHeadLine 단정이 쉬운 문장과 팩터·연구자 이름 없음을, ci-screener-presentation-check 'v60.86 the counts chain moved to the kicker title'이 머리 수를 단정한다. chat-answer-shapes가 칩이 선언한 답 모양으로 가는지 단정한다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs; node scripts/ci-screener-presentation-check.mjs; node scripts/ci-screen-structure-check.mjs --face-words --routes screener,portfolio,ai-panel
- files: src/domain/screener/preset-lessons.js, src/ui/pages/screener/table.js, src/ui/pages/screener/filters.js, src/ui/components/screener-validation.js, src/ui/pages/portfolio.js, src/domain/ai/screen-questions.js, scripts/ci-esm-core-unit-check.mjs, scripts/ci-screener-presentation-check.mjs

## P2916 - v60.86 - 재무 공시·개요·사업에 영어 라벨과 풀이 없는 용어가 남고, 한국 재무 공시에는 머리가 없음 (2026-12-05)

- symptom/reproduction: face-words 기준선에서 fundamental-005930.KS가 머리 없음(b-head, c-rule-head), fundamental-S가 PER 풀이 없음으로 실패했다. CRM 이번 실적 표가 '희석 EPS, 비GAAP', 사업 보기가 'Agentforce Apps'·'DS' 같은 영어 부문명을 그대로 보였고, 쟁점과 전망의 배수 경로가 'Forward PER 37.4배가 동종 중앙값…'으로 시작했다. 개요는 재무 공시의 세 판정과 이어지지 않았다.
- root_cause: 한국 재무 공시는 연간 원문이 없다는 안내만 그리고 회사 발표 실적에서 머리를 만들지 않았다. 지표 이름·부문 이름은 원자료 문자열을 그대로 칠했고, 같은 테마 비교표 머리는 약어만 썼다. 세 판정 문장(VERDICT_HEAD)은 fiscal-read.js 안에만 있어 개요가 쓸 수 없었다.
- fix: company-overview.js(domain) storyResultHead가 한국 종목 머리를 회사 발표 실적에서 만든다('3Q26 회사 발표 기준, 매출이 1년 전 같은 분기보다 127% 늘었고 영업이익률은 55%로 흑자입니다.'). verdicts.js가 VERDICT_HEAD·verdictHead·reportCashSaid를 갖고, fiscal-read.js verdictsFor로 개요 '돈' 절이 재무 공시 판정 한 줄로 시작한다. display-names.js metricFaceName(주당순이익(일회성 항목 제외) 등)을 event-briefs.js 표가 쓰고, segment-names.js SEGMENT_BASE_KO가 부문명을 한국어로 바꾼다. 비교표 머리는 자기자본이익률(ROE)·이익 대비 주가(PER)·매출 대비 주가(PSR), 배수 경로는 '예상 이익 대비 주가(Forward PER)'로 연다. 한국 안내는 '위 실적은 회사 발표 기준입니다…'로 바꿨다. 공시가 있는 미국 종목의 '실적과 현금'은 현금을 쓴 곳만 화면에 두고, 조사 글(회사 발표 요약·업종 숫자·시장 예상, 한 문장 14개 수치와 자료처 이름 포함)을 출처 접힘으로 옮겨 AAPL 휴대폰 길이를 16.9→16.2화면으로 줄였다(세 판정 유지).
- violated_rule: 화면 라벨은 한국어, 용어는 처음 나올 때 풀이; 머리가 없는 보기는 '못 함' 문장 대신 자료로 만든 규칙 머리
- prevention: ci-screen-structure-check --face-words가 ticker·fundamental 경로에서 0 실패(a-term, b-head, c-rule-head)를 단정한다(이전 코드 6 실패). scripts/unit-cases/stock-face-heads.mjs가 metricFaceName, 부문 한국어 이름, 판정 없는 머리가 빈 문자열임을 단정한다.
- verification/residual: node scripts/ci-screen-structure-check.mjs --face-words --routes ticker,fundamental; node scripts/ci-esm-core-unit-check.mjs; node scripts/ci-company-profile-contract-check.mjs
- files: src/domain/entity/company-overview.js, src/ui/components/company-overview.js, src/domain/fundamental/verdicts.js, src/ui/components/fiscal-read.js, src/ui/pages/entity.js, src/domain/content/display-names.js, src/ui/components/event-briefs.js, src/domain/entity/segment-names.js, src/ui/components/fundamental-analysis-cards.js, src/domain/fundamental/stock-lens.js, scripts/ci-section-visual-contract.mjs

## P2915 - v60.86 - 종목 머리가 문장 없이 수치를 이어 붙이고, 밸류에이션·다음 확인이 한 줄에 섞여 '무슨 일이 왜, 그래서'가 읽히지 않음 (2026-12-05)

- symptom/reproduction: 12/3 재생에서 CRM 개요 머리가 '12/2 장 마감 뒤 실적, 장전 -9.0%'처럼 수치 조각으로 시작하고, 원인·결과·반응·시가총액·PER·다음 실적 날짜 미발표가 한 덩어리로 이어졌다. MDB는 세션 줄에서 '12/2 -19.4%'를 두 번 말했고, PATH는 '5번째로 낮아 … 무거운 편'처럼 순위와 부담이 거꾸로 읽혔다. 005930.KS 머리는 12/3 코스피 움직임을 말하지 않았다.
- root_cause: ticker-context.js가 stockReadLead의 절(event/session/cause/meaning/next)을 차례로 이어 붙일 뿐 보기 하나의 머리(2문장·수치 2개)를 만드는 주인이 없었다. 밸류에이션 줄(keyMetricsLine)은 값과 기준 메모를 한 문자열로 만들어 의미 문장을 붙일 자리가 없었고, peerValuationWord는 중앙값 위에서도 아래부터 셌다.
- fix: stock-read-lead.js stockHead가 보기 머리를 만든다: 장 마감 뒤 실적('…을 냈고, 장전 -9.0%입니다'), 첫 거래일 실적, 원인 장부·사건('…소식에 내렸습니다'), 그 밖엔 테마·지수 대비 문장, 둘째 문장은 실적 판정(숫자↔주가 간극과 보도 이유) 또는 이후 지수 움직임. 머리가 말한 수치·관계는 아래 줄에서 반복하지 않는다(hasMove/hasRelation). ticker-context.js는 #ticker-hero-read(머리→원인→세션→결과→월간 맥락)와 #ticker-hero-next(다음 확인 한 줄)로 나눠 칠하고, index.html이 그 사이에 #ticker-hero-valuation을 둔다. company-analysis.js keyMetrics가 라벨 붙은 칸(시가총액 / 이익 대비 주가 / 예상 이익 대비 주가 / 매출 대비 주가 / 배당, 기준은 title)과 업종 순위 의미 한 줄을 그린다. peerValuationWord는 중앙값 위에서 위부터 센다. '다음 실적 날짜 미발표'는 화면에서 내렸다.
- violated_rule: 보기마다 머리 하나: 2문장·수치 2개, 무슨 일이 왜 그리고 그래서(DESIGN §6.1-1)
- prevention: scripts/unit-cases/stock-face-heads.mjs가 머리 문장(움직임만 알 때 '11/23 +19.0% 올랐습니다.', 원인 장부 머리 2문장·수치 2개 이하), 중앙값 위 순위가 위부터 세고 부담을 말함을 단정한다(이전 코드는 첫 단정에서 실패). ci-day-cause-check 'v60.51 MU'가 문장 머리를 단정한다. reflection-coverage.mjs ABSENCE_BLOCKS가 새 두 부분(#ticker-hero-read/#ticker-hero-next)을 읽는다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs (unit-cases/stock-face-heads.mjs); node scripts/ci-day-cause-check.mjs; node scripts/ci-screen-structure-check.mjs --face-words --routes ticker; replay-me.mjs --out replay-v6086-r2-stock
- files: src/domain/entity/stock-read-lead.js, src/domain/entity/stock-report-tie.js, src/ui/components/ticker-context.js, src/ui/components/company-analysis.js, src/domain/fundamental/stock-lens.js, src/ui/styles/company-overview.css, src/ui/styles/page-views.css, index.html, scripts/ci-day-cause-check.mjs, scripts/lib/reflection-coverage.mjs, scripts/unit-cases/stock-face-heads.mjs

## P2914 - v60.86 - 시장 구조 읽기를 행으로 나눌 때 '다음 확인:'이 '다'·'음' 행과 '확인' 행으로 쪼개짐 (2026-12-05)

- symptom/reproduction: 시장 폭 › 지금 시장 구조 카드의 읽기를 확인/반증/다음 확인 행으로 나누는 postureParts가 '다음 확인: 12/4 고용'을 ['다','음']과 ['확인','12/4 고용'] 두 행으로 만들었다(검사 고정 중 발견, 배포 전).
- root_cause: 분할 정규식 /\s(?=(?:확인|반증|다음 확인): )/가 '다음'과 '확인:' 사이의 공백에서도 맞았다.
- fix: 앞말이 '다음'인 공백에서는 나누지 않는다: /(?<!다음)\s(?=(?:확인|반증|다음 확인): )/.
- violated_rule: 라벨 행 분할은 라벨 전체를 한 단위로 읽는다
- prevention: scripts/ci-narrative-bridges-check.mjs 'v60.86 the structure reading's labelled parts are rows'가 '다음 확인'을 포함한 세 라벨이 정확히 세 행인지 본다.
- verification/residual: node scripts/ci-narrative-bridges-check.mjs
- files: src/ui/components/market-structure.js, scripts/ci-narrative-bridges-check.mjs

## P2913 - v60.86 - 면에 '수집됐습니다·계산하지 않습니다·기록 대기' 문장이 섬 (2026-12-05)

- symptom/reproduction: 12/3 재생: 뉴스 › 시황 회차 요약이 '…로 움직였고, 이 시간대 주요 헤드라인 6건이 수집됐습니다'로 칩과 같은 수치를 되풀이했고, 매크로 › 지표와 발표의 CPI 카드 수치 줄에 '10월분 전년 대비는 1년 전 같은 달 지수가 없어 계산하지 않습니다'가 섰다. 자산군의 빈 상태는 '자산별 종가 기록 대기', 빈 회차는 '헤드라인 수집에 실패했습니다'였다.
- root_cause: 생산자 규칙 요약과 보드의 보류 이유 문장을 렌더러가 그대로 면에 찍었다. 무엇이 비었는지는 방법·hover의 몫인데 면 문장으로 흘렀다.
- fix: market-timeline.js slotSummaryText가 수집 꼬리를 떼고, 칩만 되풀이하는 규칙 요약은 그리지 않는다; 빈 회차는 '이 시간대 주요 헤드라인 없음'(실패 이유는 hover). macro-releases.js는 CPI 비교 이유를 item.note로 옮기고 event-briefs.js가 카드의 '계산 기준' 방법 접기에 둔다. 자산군 빈 상태는 '기록 없음'.
- violated_rule: 면에는 '할 수 없음·대기·수집' 문장을 두지 않는다 — 빈 이유는 접기·hover
- prevention: scripts/ci-narrative-bridges-check.mjs 'v60.86 a rule summary that only restates the chips is not drawn', 'v60.86 the collection tail leaves the slot summary', 'v60.86 the CPI comparator note is off the figure line'; scripts/ci-codex-structure-regression-fixture.mjs 'v60.86 the comparator-gap reason is not on the figure line'
- verification/residual: node scripts/ci-narrative-bridges-check.mjs; node scripts/ci-codex-structure-regression-fixture.mjs
- files: src/ui/components/market-timeline.js, src/domain/briefing/macro-releases.js, src/ui/components/event-briefs.js, src/ui/components/macro-board.js, scripts/ci-narrative-bridges-check.mjs, scripts/ci-codex-structure-regression-fixture.mjs

## P2912 - v60.86 - 시장·매크로 화면의 머리와 블록이 상태어와 수치 사슬로만 서고, 왜·무슨 뜻·다음이 다른 블록에 흩어짐 (2026-12-05)

- symptom/reproduction: 12/3 22:50 재생: 오늘의 머리 블록이 시계에 따라 둘째로 밀렸고, 시나리오 카드의 판단 틀은 한 문단에 수치 8개 이상, 발표 탭은 '예상을 넘긴 실적…' 긴 문장이 블록 중간에 묻혔다. 시장 폭 구조 카드는 '확인: … 반증: … 다음 확인: …'을 한 문단으로 읽게 했고, 시장 상태 › 지금의 주도주 줄은 '이탈 / 엇갈림' 상태어뿐이었다. 금리 머리는 '+13bp', 자산군 머리는 강한·약한 자산 이름만, SOFR 줄은 맥락 없는 수치였다. 투자 심리 머리는 냉각 절과 공포·탐욕 절이 같은 화면에 두 번 섰다.
- root_cause: 블록마다 상태어와 수치를 찍는 것까지가 렌더러의 몫이었고, 읽기 한 줄(원인·비교·결과)을 만드는 자리가 없었다. 단위는 claim의 bp를 그대로 찍었고, 판단 틀은 문장 합성 하나만 있었다.
- fix: 오늘: 머리 블록은 항상 첫째, 시계가 올리는 블록은 둘째; 오늘 밤과 다음 일정이 next 절로 연다. 시나리오와 전망: 머리는 '조건이 가장 많이 맞는 시나리오 … 다음 갈림길'로, 한국 쪽 고리 다리를 머리 다음 줄로; 판단 틀은 decisionFrameRows 표(비슷한 때 / 평소·지금)와 빗나가는 조건·맞바꾸는 것 행, 긴 문장은 원자료 접기로. 뉴스 › 발표: beatButFellSaid 두 수치 머리, 실적 뒤 반응은 두 행. 시장 폭: 구조 카드 첫 문장 + 확인/반증/다음 확인/틀렸다는 신호 행, 추세 조건 블록에 읽기 줄. 투자 심리: 머리는 공포·탐욕 대 판정, 냉각 절은 가격 온도 블록의 읽기 줄. 시장 상태 › 지금: 주도주·돈의 방향 한 줄 읽기(leadershipSaid). 매크로: 사슬 값과 화면 머리의 bp는 faceUnits로 %p, 자금 배관 제목은 '단기 자금 시장'. 금리와 환율: 자산군 머리에 순위가 주식에 주는 뜻(assetsMeaning), 관계 상태어에 풀이, SOFR 줄은 같은 석 달 S&P 500과 비교. 브리핑 칩·5거래일 줄·움직인 것 수치는 %p.
- violated_rule: 블록은 한 줄 읽기(원인·비교·결과)로 열고, 한 문장 수치는 셋까지, 수치 사슬은 이름 붙은 행으로 (DESIGN §6)
- prevention: scripts/ci-narrative-bridges-check.mjs 'v60.86 market faces' 검사가 faceUnits·발표 머리 수치 수·주도주 읽기·자산군 뜻·구조 행 분리·next 절·판단 틀 표를 고정한다; ci-screen-structure-check --face-words가 bp 미풀이를 잡는다.
- verification/residual: node scripts/ci-narrative-bridges-check.mjs; node scripts/ci-day-cause-check.mjs; node scripts/ci-market-story-check.mjs; node scripts/ci-codex-structure-regression-fixture.mjs; node scripts/ci-screen-structure-check.mjs --face-words; 재생 _artifacts/ux-audit-20261202/shots-after/replay-v6086-r2-market/
- files: src/ui/components/home-face.js, src/domain/market/story/day-narrative.js, src/domain/content/face-terms.js, src/ui/components/macro-board.js, src/domain/scenarios/decision-frame.js, src/ui/components/decision-frame.js, src/ui/components/macro-crossroads.js, src/domain/scenarios/macro-crossroads.js, src/ui/components/market-story.js, src/ui/components/market-regime.js, src/domain/briefing/event-aftermath.js, src/ui/components/event-briefs.js, src/ui/components/market-structure.js, src/ui/components/setup-board-view.js, src/ui/components/story-tie.js, src/ui/components/sentiment-board.js, src/domain/market/story/bridges.js, src/ui/components/market-temperature.js, src/domain/macro/macro-chapters.js, src/ui/components/briefing-report.js, src/ui/components/briefing-day.js, src/ui/styles/regime-quality.css, src/ui/styles/page-views.css, src/ui/styles/setup-board.css, src/ui/styles/responsive.css, scripts/ci-narrative-bridges-check.mjs, scripts/ci-day-cause-check.mjs, scripts/unit-cases/verdict-list.mjs

## P2911 - v60.86 - 만료된 일정 행 nvda-house-interview-20261201이 레지스트리에 남음, 검사 두 개가 그 행에 기대어 있음 (2026-12-05)

- symptom/reproduction: 12/1 하원 인터뷰 행이 만료(12/3) 뒤에도 scheduled-events.js에 남아 레지스트리 검사가 경고했다. 행을 지우자 ci-market-session-contract-check의 v60.76 검사 두 개가 실제 레지스트리의 그 행을 전제로 해 실패했다.
- root_cause: 검사가 고정 사본 대신 바뀌는 레지스트리를 읽었다.
- fix: 행을 지웠다. buildBriefingSchedule이 registry를, weekAhead가 scheduled(storyEventsOf(registry))를 인자로 받고, 검사는 지운 행을 고정 사본(CLOSED_HEARING)으로 넣어 같은 성질을 본다.
- violated_rule: 검사는 자기 행을 말한다 — 바뀌는 레지스트리가 검사 분기를 고르지 않는다
- prevention: ci-market-session-contract-check 'v60.86 an expired registry row is removed (the registry check warns from its expiry day)'(HEAD 레지스트리에는 행이 있어 실패함을 확인).
- verification/residual: node scripts/ci-market-session-contract-check.mjs
- files: src/domain/briefing/scheduled-events.js, src/domain/briefing/schedule.js, src/domain/market/story/market-story.js, scripts/ci-market-session-contract-check.mjs

## P2910 - v60.86 - 차트 화면 ResizeObserver 루프 오류와 폰·태블릿에서 값 근거 카드가 탭 직후 닫힘 (2026-12-05)

- symptom/reproduction: ① #charts?view=stocks/technical에서 'ResizeObserver loop completed with undelivered notifications' 콘솔 오류가 반복됐다(반영성 스윕 charts·technical 2종목 A패스에서 24건). ② 브라우저 라이브 데이터 감시(run 47324029328)가 phone390/tablet768에서 설명된 요소를 탭한 뒤 #aio-basis-card가 숨겨졌다고 실패했다.
- root_cause: ① market-candles의 ResizeObserver 콜백이 같은 프레임 안에서 차트를 그려 관찰 대상 크기를 다시 바꿨다. ② 값 근거 카드는 스크롤 이벤트마다 닫혔는데, 탭 뒤 늦게 그려진 블록이 스크롤 고정(scroll anchoring)으로 #main-content를 조금 옮겨도 스크롤로 잡혔다.
- fix: ① 콜백은 그리기를 requestAnimationFrame으로 미루고 한 번만 예약한다. ② 스크롤 때 기준 요소가 아직 화면에 있으면 카드를 그 자리로 다시 놓고, 기준 요소가 화면 밖으로 나가거나 분리됐을 때만 닫는다.
- violated_rule: 관찰 콜백은 관찰 대상을 같은 프레임에 바꾸지 않는다; 사용자 동작이 아닌 레이아웃 이동이 열린 카드를 닫지 않는다
- prevention: ① ci-reflection-browser-sweep의 콘솔 오류 집계가 지킨다(변경 전 24건, 변경 후 0건). ② 기존 responsive 감시 단정 'a tap on an explained page element must leave #aio-basis-card visible'. 로컬 탐침: #main-content를 40px 스크롤하면 이전 코드는 카드를 닫고 새 코드는 유지, 3000px이면 둘 다 닫음. CI 감시에서 재현은 아직 확인하지 못했다.
- verification/residual: node scripts/ci-reflection-browser-sweep.mjs --routes charts,technical --symbols 2 --passes A; Browser live-data watchdog 다음 실행
- files: src/ui/components/market-candles.js, src/ui/components/value-basis.js

## P2909 - v60.86 - 한국 스크리너 행에 종가(valuationPrice)가 없어 종가 읽기가 비어 있음 (2026-12-05)

- symptom/reproduction: 한국 행은 가격 이력(closes)을 받지만 미국 행과 같은 이름의 종가 필드(valuationPrice·valuationPriceBasis)가 없어 listing-close 읽기가 한국 종목 종가를 보여 주지 못했다.
- root_cause: 미국 행은 밸류에이션 경로가 종가를 쓰지만, 밸류에이션 원천이 없는 한국 행에는 종가를 쓰는 경로가 없었다.
- fix: screener 생산자가 한국 행(listingMarket 'KR')에 마지막 종가를 valuationPrice로, 기준을 'session-close'로 쓴다. 읽는 쪽(listing-close.js)은 이미 factorSessionDate로 날짜를 붙여 읽어 바꾸지 않았다. PER·PBR은 받는 원천(Yahoo 차트, 네이버 일별 시세)이 가격만 주므로 쓰지 않는다 — 새 원천이 필요하다.
- violated_rule: 같은 뜻의 필드는 시장과 무관하게 같은 이름으로 쓴다
- prevention: 새 검사 없음. 다음 refresh-screener 실행 뒤 한국 행에 _valuationPrice가 생기는지 확인이 필요하다(로컬에서 생산자를 네트워크 없이 돌리지 않음).
- verification/residual: 다음 refresh-screener 실행 뒤 public-data 한국 행 valuationPrice 확인
- files: scripts/producer/screener.mjs

## P2908 - v60.86 - 거래소 목록에서 빠진 지수 구성 종목 AES·TECH가 스크리너 유니버스에 남음 (2026-12-05)

- symptom/reproduction: us-listings의 coreMissing(거래소 디렉터리가 더 이상 싣지 않는 지수 구성 종목)에 AES·TECH가 있었지만 SCREENER_DB와 screener-universe.json에 남아 가격 없는 행으로 순위·테마 표에 섞였다. 유니버스 검토 보고서도 coreMissing을 보여 주지 않았다.
- root_cause: coreMissing은 계산만 되고 유니버스·검토 보고서와 연결되지 않았다.
- fix: SCREENER_DB와 '유틸리티확장' 테마에서 AES·TECH를 지우고 sync-screener-universe로 유니버스를 다시 썼다(1155행). build-universe-review가 coreMissing과 유니버스에 남은 것을 표와 절로 보여 준다.
- violated_rule: 거래소가 내린 종목은 유니버스에 남지 않는다
- prevention: ci-us-listings-check 'v60.86 no coreMissing (delisted index member) symbol stays in SCREENER_DB'가 SCREENER_DB를 읽어 coreMissing과 겹치면 실패한다(HEAD 유니버스에서 ['AES','TECH']로 실패함을 확인).
- verification/residual: node scripts/ci-us-listings-check.mjs; node scripts/sync-screener-universe.mjs --check
- files: js/aio-data.js, public-data/screener-universe.json, scripts/build-universe-review.mjs, scripts/ci-us-listings-check.mjs

## P2907 - v60.86 - 이더리움이 history.json 열이 없어 일별 비교·하루 원인에서 빠짐 (2026-12-05)

- symptom/reproduction: 시장 도구 표에 ETH-USD가 있지만 history.json에는 eth 열이 없어 일별 등락·하루 원인 자산표·24시간 세션 판정이 이더리움을 다루지 못했다.
- root_cause: history 생산자(HIST_SYMBOLS/HIST_FIELDS/타당 범위/비미국 세션 필드)와 24시간 필드 집합이 btc 하나로 쓰였다.
- fix: history.mjs에 ETH-USD→eth, 타당 범위 10~200,000, 비미국 세션 필드를 더했다. close-series·history-session의 24시간 필드를 btc·eth로, facts.js ASSETS와 market-instruments의 field를 맞췄다. 읽는 쪽은 eth가 없는 예전 행을 빈 값으로 둔다.
- violated_rule: 도구 표의 자산은 history 열과 24시간 필드 집합이 같은 목록을 쓴다
- prevention: ci-history-field-time-contract-check가 24시간 필드를 'btc,eth'로 고정한다(이전 코드는 'btc'로 실패). 열 누락 규칙은 값이 한 번이라도 있는 열에만 적용해 첫 백필 전 eth를 결함으로 보지 않는다. history 세션 모델 검사 통과. unit-cases/instrument-closes는 도구 표 20개 열이 history에 있거나, 생산자 HIST_FIELDS에 있고 어느 행에도 키가 없는(첫 수집 전) 경우만 허용한다.
- verification/residual: node scripts/ci-history-field-time-contract-check.mjs; node scripts/ci-history-session-model-check.mjs
- files: scripts/producer/history.mjs, src/domain/market/session/close-series.js, src/domain/market/session/history-session.js, src/domain/market/day/facts.js, src/domain/instruments/market-instruments.js, scripts/ci-history-field-time-contract-check.mjs, scripts/unit-cases/instrument-closes.mjs

## P2906 - v60.86 - SKEW·VIX9D·MOVE가 현금 지수 목록에 없어 정규장 종가가 늦은 시세로 읽힘 (2026-12-05)

- symptom/reproduction: ^SKEW·^VIX9D·^MOVE는 장 마감 15~60분 뒤 확정치가 찍히는데 US_CASH_INDEX에 없어 isLatestUsRegularClose가 이를 정규장 종가로 인정하지 않았고, 확정 후에도 두 시간가량 늦은 시세처럼 다뤄졌다(history.json 11/27~12/03 스탬프).
- root_cause: 현금 지수 목록이 주가 지수 여섯 개로만 쓰였고, 파생 변동성·채권 변동성 지수는 빠졌다.
- fix: US_CASH_INDEX에 SKEW·VIX9D·MOVE를 더했다(market-calendar.js).
- violated_rule: 정규장 종가로 확정되는 미국 지수는 모두 현금 지수 목록에 있다
- prevention: ci-market-session-model-check에 세 지수의 실제 확정 지연(15·18·60분)을 넣고, 변이 '미국 현금 지수 목록 v60.86 이전(SKEW·VIX9D·MOVE 누락)'이 S2:^VIX9D,^MOVE,^SKEW로 깨지는 것을 단정한다(이전 목록을 되살린 사본에서 실패함을 실행으로 확인).
- verification/residual: node scripts/ci-market-session-model-check.mjs
- files: src/domain/market/session/market-calendar.js, scripts/ci-market-session-model-check.mjs

## P2905 - v60.86 - 매크로 발표 카드가 받은 목표 대비 원자료(raw)를 그리지 않음 + 쓰지 않는 함수 두 개 (2026-12-05)

- symptom/reproduction: event-briefs의 macro-releases 행은 raw(목표 대비 원자료 행)를 실어 오지만 카드는 이를 어디에도 그리지 않았다. quoteMeaningMismatch(event-briefs.js)와 plainResult(brief-read.js, event-briefs.js 재수출)는 호출하는 곳이 없었다.
- root_cause: 생산자가 raw를 추가할 때 카드 렌더러에 접힌 원자료 표 연결이 빠졌다. 두 함수는 이전 문장 경로가 지워진 뒤 남았다.
- fix: macroNode가 release.raw가 있으면 접힌 '목표 대비' 원자료 표(kindFold raw-table + rawTable)를 붙인다. quoteMeaningMismatch와 그 보조(SCALE_OF·SCALED_RE·scaledAmounts), plainResult와 RESULT_SUBJECT, 재수출을 지웠다.
- violated_rule: 생산자가 싣는 필드는 화면이 읽는다; 호출 없는 코드는 남기지 않는다
- prevention: 새 검사 없음. 접힌 표는 기존 화면 구조·원자료 접기 검사(ci-screen-structure-check)와 contracts 묶음이 지킨다; 지운 함수는 grep으로 호출 0을 확인했다.
- verification/residual: node scripts/qa-runner.mjs contracts
- files: src/ui/components/event-briefs.js, src/domain/briefing/event-briefs.js, src/domain/briefing/brief-read.js

## P2904 - v60.86 - 공용 원시 함수 래칫 위반 6곳(행 숫자 직접 읽기·날짜 정규식·분기 계산 중복) (2026-12-05)

- symptom/reproduction: ci-shared-primitive-ratchet이 6곳을 새 위반으로 잡았다: verdicts.js가 row.pe를 Number로 직접 읽음, stock-session-tie.js가 ret1m을 직접 읽음, story-reconcile.js·entity.js가 날짜 정규식을 손으로 씀, verdicts.js와 company-analysis.js가 최근 1년 일회성 분기 판정을 각자 계산.
- root_cause: 스크리너 숫자 열은 readRowNumber가 기준(표시/계산)을 정하고, ISO 날짜는 session-date의 함수가 판정한다는 규칙을 새 코드가 우회했다. 일회성 분기 창(360일)은 두 화면에 따로 쓰여 한쪽만 바뀔 수 있었다.
- fix: verdicts.js는 readRowNumber(row,'pe','display')만, stock-session-tie.js는 readRowNumber(row,'ret1m','calculation')를 쓴다. session-date.js에 firstIsoDay를 두고 story-reconcile.js가, entity.js는 isIsoDay를 쓴다. quarter-read.js에 TRAILING_QUARTERS_DAYS·oneOffInTrailing을 두고 두 화면이 함께 부른다.
- violated_rule: 숫자 행 읽기·날짜 판정·분기 창은 한 곳에서 정한다
- prevention: 기존 ci-shared-primitive-ratchet이 그대로 지킨다(변경 전 6건 실패, 변경 후 통과, 기준선은 다시 쓰지 않음).
- verification/residual: node scripts/ci-shared-primitive-ratchet-check.mjs
- files: src/domain/fundamental/quarter-read.js, src/domain/fundamental/verdicts.js, src/ui/components/company-analysis.js, src/domain/entity/stock-session-tie.js, src/domain/shared/session-date.js, src/domain/market/story/story-reconcile.js, src/ui/pages/entity.js

## P2903 - v60.86 - 첫 화면 지연 JS가 566,851B로 예산 535,000B를 넘음 (2026-12-05)

- symptom/reproduction: ci-boot-interaction-check의 lazy JS 합계가 566,851B로 예산 535,000B를 31.8KB 넘었다. 예산을 올리지 않고 첫 화면이 실제로 쓰지 않는 코드를 첫 화면에서 빼야 했다.
- root_cause: 첫 화면 청크가 쓰지 않는 코드를 끌고 왔다. ① why-rows가 실적 한 줄(resultPlain) 하나를 위해 stock-report-tie 전체(종목 화면 전용)를 가져왔다. ② 용어집 모달, RRG 보기 전환, 한국 테마 점진 표시, 가이드 장 정리, 펀더멘털 검색, 스크리너 FMP 상태가 해당 화면이 열리지 않아도 부팅 때 설치됐다. ③ 오늘 화면의 확인 판정(confirmedVerdict)이 market-investigation 컴포넌트 전체를 통해 들어왔다. ④ 시장 상태 화면이 다음 단계 링크 목록(regimeFlow)을 계산해 은퇴한 호스트에 넘겼는데, renderNextSteps는 그 목록을 받지 않고 호스트를 비운다 — 계산과 page-flow.js 청크(13.6KB)가 쓸모없이 실렸다.
- fix: 실적 한 줄 계산을 src/domain/entity/report-result.js로 옮겨 why-rows와 stock-report-tie가 함께 읽는다. 용어집 모달·RRG·한국 테마·가이드 장·펀더멘털 검색은 처음 쓸 때 dynamic import로 불러오고(용어집 닫기·분류·전체 보기 액션은 bridges가 위임 액션으로 한 번만 등록 — ci-action-registry-check '한 액션 한 등록 모듈' 통과), 스크리너 FMP 상태는 스크리너 화면이 보일 때만 그린다. confirmedVerdict는 데이터 층(src/data/server-investigation.js)에 두고 home-face가 그쪽을 바로 불러온다. 시장 상태 화면은 은퇴한 호스트를 비우기만 하고, 호출자가 없어진 regimeFlow·AXIS_ROUTES를 지웠다.
- violated_rule: 첫 화면 청크는 첫 화면이 그리는 코드만 싣는다
- prevention: 기존 예산 게이트 ci-boot-interaction-check(lazy JS ≤ 535,000B)가 그대로 지킨다. 변경 전 566,851B로 실패, 변경 후 로컬 521,304B로 통과(여유 약 13.7KB; 같은 시간 다른 스레드의 서술 면 파일 day-narrative·bridges·cause-topics가 늘고 있다). 예산 파일은 건드리지 않았다.
- verification/residual: node scripts/ci-boot-interaction-check.mjs
- files: src/domain/entity/report-result.js, src/domain/entity/stock-report-tie.js, src/domain/market/day/why-rows.js, src/ui/knowledge/glossary-modal.js, src/app/legacy-screen-bridges.js, src/data/server-investigation.js, src/ui/components/market-investigation.js, src/ui/components/home-face.js, src/ui/components/market-regime.js, src/domain/market/story/page-flow.js

## P2902 - v60.86 - refresh-screener가 그날 자료 상태에 걸린 고정 검사 두 개로 4번 실패해 한국 12/3 가격이 하루 빠짐 (2026-12-05)

- symptom/reproduction: 12/3 07:25·08:20·09:25Z 세 번은 ci-scenario-guidance-fixture 'P1743: lead and theme-stage changes are logged'에서, 21:13Z는 ci-candidate-archive-check 'a KR-only model change left the pooled identity unchanged'에서 실패했다(run 47057833279, 47065689199, 47075908314, 47204242121). 실패한 실행은 자료를 올리지 않아 한국 종목 12/3 가격이 스크리너 행에 없었다.
- root_cause: 두 검사가 그날 자료로 만든 상태에 기대었다. ① 모든 테마의 단계가 보류된 날(미국은 RSP, 새 한국 행은 코스피 종가 반영 전) 대체 경로가 themes[0]에 단계만 주고 비교 기준(benchmark)은 주지 않아 diffSnapshots가 비교하지 않았다. ② 한국 행이 한 세션 뒤처져(①의 결과) 한국 순위가 없을 때 검사가 순위 없는 시장을 바꿔 보고 정체성이 그대로라고 실패했다(그 시장은 설계대로 정체성에서 빠진다).
- fix: ① 대체 경로가 단계와 기준을 함께 주고, 같은 검사를 '모든 테마 보류' 사본에서도 돌린다. ② 정체성 검사는 순위가 있는 시장만 바꾸고, 고정된 두 시장 순위에서 항상 돈다. 그림자 기록 검사의 한국 변경도 순위 있는 모델로 둔다.
- violated_rule: 검사는 자기 행을 말한다 — 그날 자료가 검사 분기를 고르지 않는다
- prevention: ci-scenario-guidance-fixture가 'every theme withheld' 사본과 '기준 없는 단계는 이동으로 기록되지 않음'을 단정한다(이전 대체 경로는 이 사본에서 theme 이동 없음으로 실패). ci-candidate-archive-check가 고정 두 시장 순위로 정체성 성질을 보고, 12/3 21:19Z 상태(한국 행 12/2, now 21:19Z)에서 통과한다(이전 검사는 같은 상태에서 실패, 재현함).
- verification/residual: node scripts/ci-scenario-guidance-fixture.mjs; node scripts/ci-candidate-archive-check.mjs
- files: scripts/ci-scenario-guidance-fixture.mjs, scripts/ci-candidate-archive-check.mjs

## P2901 - v60.86 - 한 문장에 숫자 네 개 이상 — 한국 수급·미국장-한국장 줄과 테마 실적 줄 (2026-12-05)

- symptom/reproduction: 12/3 한국 보기의 수급 줄이 '외국인은 코스피에서 12/3 +1.0조, 한 주 합 …, 한 달 합 …입니다'로 날짜와 금액 셋을 한 문장에 담았고, 미국장-한국장 줄은 날짜 둘과 등락 둘을 한 문장에 담았다. 테마 소프트웨어 상세의 실적 줄은 세 회사 반응과 날짜를 한 문장에 늘어놓았다.
- root_cause: korea-link-words.js 문형과 detail.js themeCatalysts가 한 문장에 모든 수치를 이어 붙였다. 문장당 수치 한도가 문형에 없었다.
- fix: korea-link-words.js 수급을 '그날 순매수' 한 문장 + '한 주 합·한 달 합' 한 문장으로, 짝 줄을 '미국 반도체 등락' + '뒤이은 코스피' 두 문장으로 나눔(korea-session-link.js flowsSaid). themeCatalysts는 회사 하나에 한 줄인 목록.
- violated_rule: 문장당 숫자 3개 이하, 머리는 2개 이하 — 넘으면 나누거나 표·그림으로
- prevention: ci-market-story-check.mjs korea-link 절이 나뉜 두 문장을 그대로 단정한다(이전 한 문장 문형에서 실패).
- verification/residual: node scripts/ci-market-story-check.mjs
- files: src/domain/content/korea-link-words.js, src/domain/market/korea/korea-session-link.js, src/ui/pages/themes/detail.js, src/ui/styles/themes-page.css

## P2900 - v60.86 - 보기 82곳(데스크톱·폰)에 머리 문장이 없거나 여럿이고, 머리 글자 크기가 화면마다 다름 (2026-12-05)

- symptom/reproduction: 12/3 고정 데이터에서 시장 상태 지금·시나리오·한국, 시장 폭, 투자 심리, 기술적 분석 세 보기, 금리, 재무 공시, 테마 여섯 보기, 포트폴리오, 종목 쟁점·사업, 뉴스 네 보기, 스크리너 두 보기에 [data-headline] 머리 문장이 없었다. AI 읽기가 비면 그 자리가 비어 화면이 상태어와 숫자에서 멈췄다.
- root_cause: 머리 문장 규칙(DESIGN 6.1-1)을 판정하는 검사가 없었고, story-tie.js가 날 서술 절을 AI 읽기 자리에만 넘겨 머리로 쓰지 않았다. 머리 글자 크기는 화면별 CSS가 따로 정했다.
- fix: story-tie.js가 headBefore/head 문맥으로 얼굴 줄을 머리로 표시하고, 얼굴 줄이 없으면 첫 서술 절을 머리로 쓴다(나머지 절만 rule로). 시장 폭·투자 심리·뉴스·금리·시장 상태·테마 각 보기·차트·재무 공시(fiscal-read.js 판정 머리)·스크리너 순위/사후 검증·포트폴리오(빈 상태 포함)·종목 분석에 머리 하나를 표시. responsive.css가 머리를 28px(폰 18px)로, 소제목을 14px로 맞춤.
- violated_rule: DESIGN 6.1-1 — 보기마다 머리 문장 하나, 한 단계의 글자 크기
- prevention: ci-screen-structure-check.mjs --face-words 규칙 b(머리 문장 0개 또는 2개 이상)와 c(AI 읽기를 비운 상태에서 머리가 규칙 문장인지). 변경 전 코드(같은 고정 데이터, 54상태×2화면)에서 b-head 72건·c-rule-head 72건 실패, 변경 후 b·c 각 2건(한국 재무 공시). 등록 필요(qa-pipeline).
- verification/residual: node scripts/ci-screen-structure-check.mjs --face-words; node scripts/ci-market-story-check.mjs
- files: src/ui/components/story-tie.js, src/ui/pages/market.js, src/ui/components/sentiment-board.js, src/ui/pages/news.js, src/ui/components/market-story.js, src/ui/components/macro-crossroads.js, src/ui/components/theme-playbook-view.js, src/ui/pages/charts.js, src/ui/pages/themes/sectors.js, src/ui/pages/themes/detail.js, src/ui/components/themes-rotation.js, src/ui/components/sector-map.js, src/ui/components/ai-chain-flow.js, src/ui/components/theme-strength.js, src/ui/components/fiscal-read.js, src/ui/components/screener-validation.js, src/ui/pages/screener/workbench.js, src/ui/pages/portfolio.js, src/ui/components/stock-chart.js, src/ui/styles/responsive.css, src/ui/styles/page-views.css, index.html, scripts/lib/screen-structure.mjs, scripts/ci-screen-structure-check.mjs

## P2899 - v60.86 - 얼굴의 전문 용어(중앙값·비GAAP·cRPO·IORB·템플릿·베이스·켜짐/꺼짐)가 풀이 없이 나오고, 테마 단계가 두 어휘(주도 지속/추세 속 조정 vs 선도/개선/약화/후행)로 갈림 (2026-12-05)

- symptom/reproduction: 12/3 테마와 섹터 화면에서 같은 테마가 단계 표에선 '주도 지속', 섹터 회전 그림에선 '선도'로 불렸다. 시장 폭은 '켜짐 2/4', 스크리너·테마 순위는 '템플릿 통과', '베이스 완성'을 썼고, 표 칸의 중앙값·비GAAP·cRPO·IORB는 용어 풀이가 붙지 않았다(term-marks가 td를 건너뜀).
- root_cause: THEME_STATES와 RRG_QUADRANT_WORDS가 따로 정해졌고, 셋업 보드·시장 폭 신호 낱말이 영어 원어 번역에서 멈췄다. term-marks.js PROSE가 'p, li, dd'라 표 칸 용어는 풀이 대상이 아니었고, 몇 용어는 용어집 항목이 없었다.
- fix: THEME_STATES 이름을 RRG 낱말 계열로(선도 지속·선도 약화 확인 중·선도 속 조정·상대 방어·동행·개선 시도·후행 지속), 지도 모서리·열 제목·화면 연결 문장(screen-tie-words.js '선도 단계')·AI 도구 설명이 같은 이름을 읽음. setup-board-words.js '상승 추세 조건'·'바닥 다지기'·'돌파 가격', breadth-markers.js '신호 있음/없음·나타남'. term-marks.js가 보기마다 한 번 풀이하고(다른 보기에 숨은 표시는 세지 않고, data-view 전환에 다시 표시), td도 풀이하고 '비GAAP'·'non-GAAP'·'중앙값'·'cRPO'·'IORB'를 표시, deferred-screen-terms.js에 세 용어 풀이 추가. 용어 목록은 lazy 모듈 src/domain/content/face-terms.js(부트 밖).
- violated_rule: 한 대상은 한 이름 — 화면 간 같은 단계는 같은 낱말; 얼굴 용어는 풀이와 함께
- prevention: ci-scenario-guidance-fixture.mjs가 '선도 지속 (6개월·1개월, S&P 500 대비)'·'선도 약화 확인 중'을 단정(이전 이름에서 실패). ci-screen-structure-check.mjs --face-words 규칙 a가 풀이 없는 얼굴 용어를 센다(변경 전 코드 65건 실패, 변경 후 8건 — 데이터 문구 2종·매크로 연결도 bp).
- verification/residual: node scripts/ci-scenario-guidance-fixture.mjs; node scripts/ci-pipeline-semantics-check.mjs; node scripts/ci-glossary-vocabulary-check.mjs; node scripts/ci-screen-structure-check.mjs --face-words
- files: src/domain/scenarios/analogs.js, src/ui/components/theme-playbook-view.js, src/domain/content/screen-tie-words.js, src/domain/market/story/screen-tie.js, src/domain/scenarios/theme-playbook-context.js, src/ai/tools/market-tools.js, src/ai/response/answer-modes.js, src/domain/content/setup-board-words.js, src/ui/components/setup-board-view.js, src/domain/market/breadth/breadth-markers.js, src/ui/components/breadth-board.js, src/ui/components/term-marks.js, src/domain/knowledge/deferred-screen-terms.js, src/domain/content/face-terms.js, index.html

## P2898 - v60.86 - 얼굴에 '받지 못함·반영 전·합계 대기·비교 자료 없음' 같은 수집 사정과 대기 표지가 문장으로 남음 (2026-12-05)

- symptom/reproduction: 12/3 삼성전자 종목 머리가 '현재 시세 받지 못함…'으로 시작했고, 관심 종목 결과 줄은 '결과 반영 전', 포트폴리오 비중 칸은 '합계 대기', 실적 요약은 '시장 예상과 비교 자료 없음', 테마 실적 줄은 '발표됨, 결과는 최근 실적 발표 요약에', 한국 수급 줄은 '{날짜} 집계 전', 교차 판정은 '(이번엔 미확인)'을 보였다. 읽는 사람에게는 화면이 고장 난 것처럼 읽혔다.
- root_cause: 각 렌더러가 값이 없는 경우의 사정(수집 실패·아직 안 옴)을 얼굴 문장으로 직접 썼다. DESIGN 6.1-8(얼굴에는 사실, 사정은 접힘이나 기준 표지)을 판정하는 공통 규칙이 없었다.
- fix: 값이 없으면 절을 빼거나 중립 표지('발표됨', '–', '{날짜} 기준')만 남기고 사정은 hover title로 옮김: entity.js 머리 시세, earnings-schedule.js·watched-outcome.js·briefing-read.js·story-reconcile.js 발표 대기 문구, portfolio.js 비중 칸, reaction-read.js 비교 문장, company-overview.js 순현금, stock-earnings-tie.js, cross-readings.js 기준 표지, korea-participation.js, macro-crossroads.js.
- violated_rule: DESIGN 6.1-8 — 얼굴에는 사실만, 수집 사정·내부 표지는 접힘이나 중립 기준 표지로
- prevention: scripts/unit-cases/watched-outcome.mjs('발표됨'로 끝남), earnings-summary-company-events.mjs('시장 예상과 비교 자료 없음' 없음), chat-week-schedule.mjs, ci-esm-core-unit-check.mjs 대기 기대값이 이전 문구에서 실패한다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs; node scripts/ci-chat-screen-tool-check.mjs
- files: src/ui/pages/entity.js, src/domain/fundamental/earnings-schedule.js, src/domain/briefing/watched-outcome.js, src/ui/components/briefing-read.js, src/domain/entity/story-reconcile.js, src/ui/pages/portfolio.js, src/domain/briefing/reaction-read.js, src/domain/briefing/earnings-summary.js, src/domain/briefing/earnings-cells.js, src/domain/entity/company-overview.js, src/domain/entity/stock-earnings-tie.js, src/domain/market/regime/cross-readings.js, src/ui/components/korea-participation.js, src/domain/scenarios/macro-crossroads.js

## P2897 - v60.86 - 삼성전자 종목 머리가 앱에 있는 마지막 거래일 변화 대신 '시세를 불러오지 못했습니다'를 보임 (2026-12-05)

- symptom/reproduction: 12/3 재현(외부 요청 차단)에서 005930.KS 머리는 가격 '—'와 '시세를 불러오지 못했습니다, 잠시 후 종목을 다시 선택해 확인하세요'였다. 같은 화면 아래 문장은 스크리너 행의 12/2 +1.2%를 이미 읽고 있었다.
- root_cause: 머리의 대체 경로(lastPublishedClose → listingCompletedClose)는 종가 수준만 찾는데, 한국 스크리너 행은 종가·밸류에이션 값을 싣지 않아(ret1d·이동평균 거리만) 찾을 값이 없었고, 그때는 실패 문구로 떨어졌다.
- fix: entity.js rowSessionMove가 스크리너 행의 ret1d와 factorSessionDate로 '12/2 종가 +1.19%'를 머리 변화 칸에 그리고, 상태 줄은 '현재 시세 받지 못함, 종가 값은 앱에 없어 하루 변화만 표시'로 말한다. 요약 실패 처리기는 이 상태(session-change)를 실패 문구로 덮지 않는다. 생산자 쪽 원인(한국 행에 종가·밸류에이션 없음, 종목별 외국인 수급 없음)은 보고만 했다.
- violated_rule: 가진 자료로 말하고, 없는 값만 없다고 말한다
- prevention: 화면 재현(replay-me, 외부 요청 차단)에서 005930.KS 머리 문장을 확인했다. 단위 검사는 entity.js 전체 import가 무거워 두지 않았다.
- verification/residual: node _artifacts/ux-audit-20261202/tools/replay-me.mjs --data <root> --only ticker-005930.KS-overview
- files: src/ui/pages/entity.js

## P2896 - v60.86 - 스크리너가 어떤 조건으로 왜 지금 줄을 세웠는지, 각 종목이 왜 위에 있는지, 사후 검증이 무슨 뜻인지 말하지 않고 돌파 대기 표가 영어 업종과 약어 머리글을 씀 (2026-12-05)

- symptom/reproduction: 12/3 재현에서 순위 보기는 조건 칩과 숫자 표로 시작했고 행마다 이유가 없었다. 사후 검증 보기는 타일(상위−하위 +0.05%p, 5/11, 판단 불가)이 결론 없이 먼저 나왔고, 쉬운 결론은 화면 아래 '지금 순위가 말하는 것'에 있었다. 돌파 대기 표는 'TRVFinancials', '피벗까지·손절폭·RS·수축'이었다.
- root_cause: 조건의 원리와 지금 시장과의 관계(preset-lessons.js)는 접힌 조건 편집기 안에만 있었고, 행의 요인 기여는 인스펙터에만 있었다. 검증 요약은 수치 타일만 만들었고, 돌파 대기 표는 업종 원문을 그대로 썼다.
- fix: presetHeadLine이 적용된 조건의 원리와 지금 시장 상태를 한 문장으로 조건 칩 위에 둔다. rankReasonWord가 가중치가 있고 섹터 안 점수 70 이상인 요인을 기여 순으로 두 개까지 '저변동·퀄리티 강함'처럼 종목 이름 아래에 쓴다(없으면 '고른 점수'). validationConclusion이 검증 결과 맨 위에 쉬운 결론을 쓴다. 돌파 대기 표는 sectorLabel 한국어 업종과 '돌파 가격까지·틀렸을 때 손실 폭·시장 대비 강도·흔들림이 줄어든 정도·거래량(평소 대비)·다음 실적' 머리글을 쓴다.
- violated_rule: 화면 머리는 무엇을 왜 지금 보는지 한 문장으로; 화면 얼굴은 한국어
- prevention: ci-esm-core-unit-check v60.86 (N4) 블록의 screener reason word·head line 단정.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs; node scripts/ci-screener-presentation-check.mjs; node scripts/ci-screener-workbench-contract.mjs
- files: src/domain/screener/row-presentation.js, src/domain/screener/preset-lessons.js, src/domain/content/setup-board-words.js, src/ui/pages/screener/table.js, src/ui/pages/screener/workbench.js, src/ui/components/screener-validation.js, src/ui/components/setup-board-view.js, src/ui/styles/v2-screener.css, scripts/ci-esm-core-unit-check.mjs

## P2895 - v60.86 - 포트폴리오 첫 화면이 한 섹터 쏠림과 한 종목 비중을 말하지 않고 점검 접힘 안에만 둠 (2026-12-05)

- symptom/reproduction: 12/3 재현에서 NVDA·CRM·005930 세 종목이 모두 기술 섹터이고 달러 보유 중 CRM이 62.8%였지만, 오늘 변화 아래에는 위험 문장이 없었다. 원화·달러가 섞인 책은 점검 결과가 '환산 불가'라 비중 판단이 아예 사라졌다.
- root_cause: 쏠림 판단(holdingBand, 섹터 점검선)은 checks.js에 있었지만 얼굴 문장을 만드는 함수가 없었고, 통화가 섞이면 전체 비중을 계산하지 않아 같은 통화 안의 쏠림도 말하지 않았다.
- fix: portfolio/checks.js portfolioRiskLine이 기존 점검선(HOLDING_LINE_PCT, SECTOR_LINE_PCT)으로 한 문장을 만든다: 모두 한 섹터면 그 사실, 한 종목이 점검선을 넘으면 그 비중(통화가 섞이면 가장 큰 통화 안에서). portfolio.js가 오늘 변화 아래 '위험:' 줄로 그린다. 쓰이지 않던 .pfp-cause-move CSS를 지웠다. 휴대폰 보유 카드의 숫자 이름표는 tableCell의 data-label로 이미 그려져 있음을 스크린샷으로 확인했다.
- violated_rule: 판단은 얼굴에 — 점검 접힘은 표와 방법만
- prevention: ci-esm-core-unit-check v60.86 (N4) 블록의 portfolio risk line 단정(한 섹터 문장, 한 종목 점검선 초과).
- verification/residual: node scripts/ci-esm-core-unit-check.mjs
- files: src/domain/portfolio/checks.js, src/ui/pages/portfolio.js, src/ui/styles/portfolio-page.css, scripts/ci-esm-core-unit-check.mjs

## P2894 - v60.86 - 새 실적 발표 뒤에도 쟁점과 전망이 지난 일정을 앞으로 볼 것으로 말하고, 사업부 막대가 조사 당시 분기와 영어 이름으로 남음 (2026-12-05)

- symptom/reproduction: 12/3 재현에서 CRM 쟁점과 전망은 12/2 실적이 나온 뒤에도 '12/2 판가름'과 Q3 매출 가이던스 114.2억~115.0억 달러를 결과 없이 보였다. NVDA 사업 막대는 11/17 발표 뒤에도 조사 당시 분기의 'Data Center 890억 달러'를 영어 이름으로 그렸다.
- root_cause: 회사 프로필은 조사 시점의 글이고 실적 브리프는 따로 있었지만, 둘을 맞추는 단계가 없었다. 사업부 이름은 프로필 원문(영어)을 그대로 얼굴에 썼고, 계약 검사는 이름 언어를 보지 않았다.
- fix: entity/story-reconcile.js가 조사일보다 새 실적 브리프가 있으면 지난 판가름 일정·분기 매출 가이던스·분기마다 볼 숫자에 결과(넘음/범위 안/못 미침/결과 대기, 회사가 다시 제시)를 붙이고, 브리프 사업부 행(달러 2개 이상)으로 막대를 바꾼다. entity/segment-names.js가 사업부 한국어 이름 435개를 한 곳에서 갖고(nameKo가 있으면 그것), 계약 검사가 한국어 얼굴 이름이 없는 사업부를 실패로 잡는다. 프로필은 다시 조사하지 않았다.
- violated_rule: 조사 글은 그 날짜의 글 — 뒤에 나온 결과와 맞춰 읽는다; 화면 얼굴은 한국어
- prevention: ci-company-profile-contract-check가 사업부마다 한국어 얼굴 이름을 요구하고(자체 검사 포함), ci-esm-core-unit-check v60.86 (N4) 블록이 가이던스 넘음·날짜 지난 판가름만 결과·브리프 사업부 교체·조사 뒤 브리프는 맞추지 않음을 단정한다.
- verification/residual: node scripts/ci-company-profile-contract-check.mjs; node scripts/ci-esm-core-unit-check.mjs
- files: src/domain/entity/story-reconcile.js, src/domain/entity/segment-names.js, src/domain/entity/company-story.js, src/ui/components/company-overview.js, src/ui/styles/company-overview.css, src/ui/pages/entity.js, scripts/ci-company-profile-contract-check.mjs, scripts/ci-esm-core-unit-check.mjs

## P2893 - v60.86 - 재무 공시가 건전한가·비싼가·이번 실적은 좋았나를 말하지 않고, CRM 2026-07 분기의 일회성 이익을 EPS 서프라이즈 평균과 PER에 그대로 넣음 (2026-12-05)

- symptom/reproduction: 12/3 재현에서 CRM 재무 공시 첫 화면은 표와 카드만 있고 세 판단이 없었다. 예상 대비 실제 EPS 카드는 2026-07 분기($4.95, 예상 $2.35)를 다른 분기와 같이 평균해 차이 평균 +50.0%를 냈고, 최근 4개 분기 PER 16.4배도 그 분기를 포함해 싸 보였다.
- root_cause: 판단 재료(이익률·현금 사다리, 동종 Forward PER, 실적 결과)는 각 카드의 주인에 있었지만 세 질문에 답하는 조립자가 없었다. 일회성 이익을 가르는 규칙이 없어 분기 순이익이 모두 본업 이익으로 읽혔다.
- fix: fundamental/verdicts.js가 기존 주인(buildMarginCashRead, stockLensContext 동종 중앙값, resultPlain·resultGap·reportReason, 영업현금흐름 1년 전 대비)에서 세 판단 문장을 만들고 fiscal-read.js가 재무 공시 머리 아래에 그린다. quarter-read.js oneOffQuarters: 분기 순이익률이 다른 분기(4개 이상) 중앙값의 1.5배 이상이고 8%p 이상 높으면 일회성 포함으로 표시한다. 서프라이즈 평균은 그 분기를 빼고(CRM +29.8%), 카드와 PER 문장이 그 분기를 이름으로 말한다.
- violated_rule: 판단은 화면 얼굴에서 한 문장으로, 근거는 기존 주인에서
- prevention: ci-esm-core-unit-check의 v60.86 (N4) 블록이 일회성 분기 규칙(1.5배·8%p·다른 분기 4개)을 단정한다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs; node scripts/ci-fiscal-quality-fixture.mjs
- files: src/domain/fundamental/verdicts.js, src/domain/fundamental/quarter-read.js, src/domain/fundamental/analysis-read.js, src/ui/components/fiscal-read.js, src/ui/components/fundamental-analysis-cards.js, src/ui/components/company-analysis.js, scripts/ci-esm-core-unit-check.mjs

## P2892 - v60.86 - 두 통화 포트폴리오의 비중이 '합계 대기'로 멈추고, 종목 머리에 배수의 뜻이 없고, AI 칩이 화면 상태를 모름 (2026-12-05)

- symptom/reproduction: NVDA·CRM·삼성전자를 담은 재현 포트폴리오의 비중 칸이 모두 '합계 대기'였다(환산 전에는 전체 합계가 오지 않음). 종목 머리는 Forward PER 숫자만 있고 동종 대비 위치가 없었다. 실적 14일 안의 종목에서도 AI 칩은 고정 세 질문이었다.
- root_cause: 비중이 환산된 전체 합계만 분모로 썼다. 동종 순위(buildPeerStrengths fwdPe)는 재무 공시 카드에만 쓰였다. screenQuestions가 경로만 보고 화면 상태를 읽지 않았다.
- fix: 통화가 섞인 책은 같은 통화 보유분 안 비중을 '(달러 안)'으로 표시한다. 종목 머리 가치 줄 끝에 peerValuationWord(동종 n곳 중 Forward PER 몇 번째로 낮음, 부담 단어; 이익 정점 경고면 부담 단어 생략). ticker-context가 data-report-read(good-down/reported)를, 포트폴리오가 오늘 변화를 그리면 screenQuestions가 'ticker-good-down'·'ticker-reported'·'portfolio-day' 질문을 고른다(새 채팅 도구 없음).
- violated_rule: 화면이 보여 주는 것에서 질문과 뜻을 만든다
- prevention: ai-chat-eval --shapes가 새 칩 행의 모양 경로를 확인한다(90/90).
- verification/residual: node scripts/ai-chat-eval.mjs --shapes; node scripts/ci-ai-intelligence-contract-check.mjs
- files: src/ui/pages/portfolio.js, src/domain/fundamental/stock-lens.js, src/ui/components/company-analysis.js, src/domain/ai/screen-questions.js, src/ui/components/ticker-context.js

## P2891 - v60.86 - 종목 머리·포트폴리오 행·채팅이 같은 종목의 이유와 실적 뜻을 서로 다른 문장으로 말함 (2026-12-05)

- symptom/reproduction: 12/3 재현에서 CRM 머리는 '매출·EPS 모두 예상 상회'와 반응만 말하고 왜 내렸는지 없었고, 포트폴리오 행은 NVDA 원인을 비워 두었는데 오늘의 왜 줄은 '의회 청문회·AI 칩 규제·조사'를 말했다. BF-B·DG·KR·HRL처럼 브리프 생산자 목록 밖 회사는 실적 결과 줄이 없었다.
- root_cause: 이유·결과·반응을 고르는 순서가 ticker-context.js, portfolio-move-cause.js, stock-report-tie.js에 따로 있었고, 결과 단어는 표 옆 단어(상회/부합)와 백분율이 화면마다 섞였다. 달력의 결과 값은 결과 줄에 쓰이지 않았다.
- fix: stock-read-lead.js 하나가 머리의 세 절(무슨 일과 이유, 실적의 뜻, 다음 확인)을 만든다: 원인은 reportCause → 원장 원인 → 원장 회사 사건 → 한국어 헤드라인 순, 결과는 resultPlain 한 문장, 숫자와 주가가 어긋나면 그 차이와 수집된 보도 이유(reactionReason, 보도 도메인 검증) 또는 반응 사다리. 포트폴리오 행과 채팅 stockReportLine이 같은 함수를 읽고, 달력 결과 값(reportedCalendarRow)이 브리프 없는 회사의 결과 줄을 만든다.
- violated_rule: 한 값 한 주인 — 같은 종목의 이유는 한 곳에서 고른다
- prevention: ci-esm-core-unit-check의 stock report line 사례가 새 결과 문장과 차이 문장을 단정하고, ci-day-cause-check의 보유 종목 원인 사례가 stockCauseLine 경로로 돈다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs; node scripts/ci-day-cause-check.mjs
- files: src/domain/entity/stock-read-lead.js, src/domain/entity/stock-report-tie.js, src/domain/entity/stock-session-tie.js, src/domain/fundamental/earnings-schedule.js, src/domain/briefing/event-briefs.js, scripts/fetch-event-briefs.mjs, scripts/lib/event-brief-prompts.mjs, src/ui/components/ticker-context.js, src/ui/components/portfolio-move-cause.js, src/ui/styles/company-overview.css

## P2890 - v60.86 - 기술적 분석 지수 머리가 판정 없이 끝나고, 카드마다 역할이 불분명한 두 가격선과 다른 스윙 저점, 좋은 소식을 나쁘게 읽히는 '가짜 이탈' 태그 (2026-12-05)

- symptom/reproduction: 12/2 지수 머리가 '깨졌던 스윙 저점 위로 돌아왔고 … 추세는 확인 전입니다'에서 끝나 시장 판정과 이어지지 않았다. 나스닥 100 카드가 '지켜야 할 선 26,630(11/5 스윙 저점), 교차 11/27'과 '깨지면 약화 27,192 (-0.6%)'를 함께 보이고, S&P 500 카드의 7/29 스윙 저점과 확인 줄의 11/20 저점이 같은 화면에서 달랐다. 코스닥 약화선은 -14.7%였다. 대표 종목은 시세가 막히면 모든 카드가 '값 없음 일봉 값 없음'이었고 묶음 문장이 없었다.
- root_cause: chartsLeadLine이 지수 경계 상태와 교차 확인만 말하고, 카드(market-candles paintVerdict)가 경계선과 약화선을 함께 얼굴에 올렸다. 대표 종목은 일봉이 없을 때 대체 선이 없었다.
- fix: 머리는 쉬운 말('한때 깨졌던 직전 저점을 되찾았고, 어느 지수도 직전 고점을 넘지 못해…') 뒤에 시장 판정 절('시장 판정은 '부담 우세'이고, 직전 고점을 넘는 지수가 나와야 바뀝니다'). 카드 얼굴은 '아래로 마감하면 약화: 가격(지금보다 x%)' 한 줄, 10% 넘게 먼 약화선과 경계선은 원자료 표로. 'false-break' 낱말은 '저점 회복'. 대표 종목 머리 stockGroupSaid, 일봉이 없으면 market-day recent 20거래일 종가 흐름(recentCloseSeries).
- violated_rule: 머리는 상태어+숫자에서 멈추지 않는다 — 판정과 무엇이 바꾸는지까지; 한 화면 한 스윙 정의
- prevention: ci-esm-core-unit-check가 머리 문장과 판정 절('v60.86 charts lead verdict'), 모르는 판정은 절 없음을 단정한다(이전 문장은 첫 단정에서 실패). 재연(고정 12/3, 작업 트리 12/4) 두 자료에서 머리 숫자 0, 대표 종목 머리 2.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs; 재연 replay.mjs --only charts-indexes,charts-stocks
- files: src/domain/technical/market-charts.js, src/domain/technical/index-read.js, src/ui/components/market-candles.js, src/ui/pages/charts.js, scripts/ci-esm-core-unit-check.mjs

## P2889 - v60.86 - 미국 테마 상세가 열린 채 한국 테마를 열면 미국 상세가 한국 화면을 덮고 주소에 미국 테마가 남음 (2026-12-05)

- symptom/reproduction: 12/3 재연에서 반도체(미국) 상세 다음 한국 › 반도체를 열자 주소가 #themes?view=korea&theme=semiconductor가 되고 미국 반도체 상세가 그대로 보였다. 새 창에서 한국 반도체만 열면 정상이었다.
- root_cause: themes.js의 showKrThemeDetail 감싸개가 한국 상세만 열고, 독립 보기로 떠 있는 미국 상세(theme-detail-panel, page data-theme-detail=open)를 닫지 않았다. 재연 도구의 단계 간 격리가 약해 드러났지만 사용자도 같은 순서로 만난다.
- fix: 한국 테마를 열 때 미국 상세가 열려 있으면 먼저 닫는다(closeThemeDetail, 닫힘 뒤 미국 목록으로의 초점 복귀는 멈춤).
- violated_rule: 한 화면에는 한 상세 — 새 상세를 열면 앞 상세는 닫힌다
- prevention: 재연(replay-me theme-semiconductor → theme-kr-semi)에서 한국 반도체 구성 종목 표와 주소 #themes?view=korea를 확인했다(이전 코드는 같은 순서에서 미국 상세를 보임). 브라우저 단정은 통합 때 themes 그룹에 넣을 것.
- verification/residual: node _artifacts/ux-audit-20261202/tools/replay-me.mjs --only theme-semiconductor,theme-kr-semi
- files: src/ui/pages/themes.js

## P2888 - v60.86 - 테마 '왜'가 이익 전망 절을 주가와 거꾸로 읽고, 테마 화면마다 다른 기준의 수치와 문장을 따로 만듦 (2026-12-05)

- symptom/reproduction: 12/2 반도체 상세 '왜'가 '1개월 -6.5% 움직임에는 이익 전망 상향이 함께 있습니다(상향 431건, 하향 69건)'처럼 내리는 주가와 오르는 전망을 같은 편으로 읽었다. 같은 테마가 단계 지도 -6.3%p, 순위 -4.7%p, 상세 -6.5%, 요약 표 -8.5%로 보였고, 431/69건은 애널리스트 수를 더한 값이라 섹터 표·AI 층이 쓰는 종목 수(상향 우위 종목) 규칙과 달랐다. AI 읽기가 비면 화면이 '상태어+숫자'에서 멈췄다.
- root_cause: theme-criteria.js themeReasons가 가격 방향을 보지 않고 전망 절을 붙였고, 요약·시나리오·상세·단계 지도가 각자 문장과 수치를 만들었다. revisionCounts는 애널리스트 건수를 더해 한 종목의 많은 커버리지가 테마를 이길 수 있었다.
- fix: src/domain/themes/theme-read.js 하나가 테마 문장을 만든다: themeReadSaid(주가 방향 × 종목 기준 전망 × 대표 종목 사건 × 금리 상태, 수치는 claim에서만, 세 개 이하), themeFlowSaid(요약 머리: 돈이 빠진 곳→간 곳), themeScenarioSaid(시나리오 머리: 가까운 시나리오, 불리·유리 테마, 한 달 성적). revisionCounts는 group-revisions.js 종목 규칙으로 센다. themeReasons·rrgMoveOf·themeHeadlines 삭제, 단계 지도 수치를 1개월 중앙값으로 통일, RRG 충돌 문장은 hover로.
- violated_rule: 한 대상의 한 수치는 한 기준 — 문장은 typed claim에서만 수치를 찍는다
- prevention: scripts/unit-cases/theme-read.mjs가 주가↓×전망↑ 문장('이익 전망은 오르는데 … 누르는 쪽입니다'), 원인은 주가와 같은 방향만, 머리 수치 2개·문장 3개 한도를 단정한다(이전 themeReasons 문장은 첫 단정에서 실패). ci-scenario-guidance-fixture가 전망 기준을 종목 수로 단정한다('v60.86 the revisions criterion counts members').
- verification/residual: node scripts/ci-esm-core-unit-check.mjs (unit-cases/theme-read.mjs); node scripts/ci-scenario-guidance-fixture.mjs
- files: src/domain/themes/theme-read.js, src/domain/scenarios/theme-criteria.js, src/domain/scenarios/theme-playbook.js, src/ui/pages/themes/detail.js, src/ui/components/theme-playbook-view.js, src/ui/components/themes-rotation.js, scripts/unit-cases/theme-read.mjs, scripts/ci-scenario-guidance-fixture.mjs

## P2887 - v60.86 - 금리 탭 첫 화면 숫자가 25개(한도 15), 10년물 값이 세 곳에 서고, 금리 허브 조건마다 숫자 묶음이 섰으며, 환율 탭은 외국인 매매와 잇지 않았음 (2026-12-05)

- symptom/reproduction: 12/3 재연(고정 데이터): fxbond-rates 첫 화면 숫자 25. 곡선 그림에 만기마다 값 라벨, 기간 프리미엄 카드에 'DGS10 5.06% 중 단기금리 예상분', 허브 조건마다 '근원 PCE 3개월 속도 3.6%, 1년 전 대비 3.3%…'. 실질금리 카드 위에 실질금리와 기대인플레이션 중 무엇이 움직였는지 말하는 문장이 없었다. 매크로 › 발표는 요약 머리를 그대로 썼다.
- root_cause: 얼굴의 숫자 주인이 정해지지 않아 같은 10년물이 곡선·분해·카드에 반복됐고, 허브 조건은 근거 숫자를 문장 대신 그렸다.
- fix: 곡선 그림은 10년물 값 하나와 3개월·2년·10년·30년 축 라벨만(나머지 만기 값은 원자료 표·aria-label). 기간 프리미엄 카드의 DGS10 줄 삭제. 실질금리 카드 그리드 첫 줄에 1주 10년물 분해를 말로 읽는 문장(paintLevelsLead, 숫자 없음). 허브 조건은 상태 + 한 절, 근거 숫자는 줄의 hover. 환율 탭 원화 분해 아래에 같은 20거래일 코스피 외국인 순매수/순매도와 원화 고유 몫 방향 비교 + 시장 상태 › 한국 링크. 매크로 머리는 부담 요인 이름을 함께 말하고, 발표 보기에서는 다음 고용·물가 발표와 방향만의 결과 절로 바뀐다(컨센서스 미수집).
- violated_rule: 첫 화면 숫자 15개 이하, 한 값은 얼굴에 한 번
- prevention: ci-screen-structure-check --report --routes fxbond: fxbond-rates desktop 첫 화면 숫자 25→13, 전체 70→56. rebuilt 등록은 통합 몫.
- verification/residual: node scripts/ci-screen-structure-check.mjs --report --routes macro,fxbond
- files: src/ui/components/macro-board.js, src/ui/components/rate-hub.js, src/ui/components/krw-read.js, src/ui/styles/responsive.css

## P2886 - v60.86 - 매크로 전달 경로에 '유가가 내렸는데 왜 금리가 올랐나'를 잇는 문장이 없고, 유가·금리·달러·신용 단어를 화면마다 따로 써 서로 달랐음 (2026-12-05)

- symptom/reproduction: 12/3 재연: 연결 상자는 ▲▼ 칸만 있고 잇는 문장이 없었다. 금리 허브의 유가 조건은 '진행 중', 요약 줄은 '유가와 달러' 한 묶음, 자산군은 '이름 붙은 유형 아님·묶음 아님' 같은 대기 표시를 그렸다. 요약 줄과 주제 카드는 수치만 있고 그 상태가 주가에 무엇인지 말하지 않았다. 신용은 '중립' 옆에 CCC 99% 위치와 오라클 CDS 최고가 잇는 말 없이 섰다.
- root_cause: 전달 경로의 단어 주인이 없었다: macro-chain.js는 칸 값만, macro-chapters.js는 그리지 않는 mean 문장 여덟 개를, cross-asset-breaks.js는 대기 단어를 각자 만들었고, 상태×지표의 '주가에 무엇인가' 표가 없었다.
- fix: src/domain/macro/macro-chain.js가 칸·가지마다 { state, plain, effectOnStocks, flipsWhen }을, 연결은 { id, from, to, plain }을, 얼굴 문장은 lead(유가 하락·금리 상승을 무엇이 밀었는지)를 낸다. creditRead({ state, macroHistory, research })가 신용 한 문장(시장 전체 판정 + CCC 자체 기록 위치 + CDS 사상 최고 이름)을 내고, creditRanges가 이 파일로 옮겼다. macro-chapters.js SO_WHAT 표(상태×주제)와 soWhatOf가 주제마다 soWhat·chip을 내며 유가·달러는 사슬에서 읽는다(유가와 달러 축 분리). 그리지 않던 mean 문장 8개(물가·금리·유가·금·달러·신용·소비·변동성)와 goldRead·wonMoveSentence, 자산군 대기 단어를 지웠다. 금리 허브 유가 조건은 사슬 유가 칸의 state·plain을 쓴다.
- violated_rule: 한 사실은 한 주인이 한 번 말한다 — 전달 경로의 단어는 macro-chain.js 하나가 낸다
- prevention: ci-regime-scenarios-fixture·ci-scenario-guidance-fixture·ci-metric-consistency-check·ci-esm-core-unit-check가 links[].plain·branches[].plain을 읽게 바뀌었다(이전 shape는 실패). 재연 macro-summary 텍스트에 lead와 신용 문장이 선다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs; node scripts/ci-scenario-guidance-fixture.mjs; node _artifacts/ux-audit-20261202/tools/replay.mjs --clock 2250 --only macro-summary,macro-topics --out replay-v6086-n2
- files: src/domain/macro/macro-chain.js, src/domain/macro/macro-chapters.js, src/domain/macro/volatility.js, src/domain/macro/rates-fx.js, src/domain/macro/cross-asset-breaks.js, src/ui/components/macro-board.js, src/ui/components/macro-chapters.js, src/ui/components/rate-hub.js

## P2885 - v60.86 - 뉴스가 스노우플레이크 실적을 마이크로소프트로, C3.ai 실적을 반도체로 묶고, 200일선 조건·브리핑 등락 표기가 표와 어긋남 (2026-12-05)

- symptom/reproduction: 12/3: 'Snowflake lifts annual product revenue forecast, deepens Microsoft partnership'이 '마이크로소프트 실적 발표'로, C3.ai 실적 기사가 반도체·AI로 분류됐다. 시장 상태의 가격 조건은 'S&P 500과 나스닥 100이 200일선 위로 마감하는지'라고 했지만 표는 S&P 500을 이미 위로 표시했다. 브리핑 히어로는 S&P 500 -0.04%, 이번 주 줄은 0.0%였다. 브리핑은 데스크톱 3.4화면.
- root_cause: 보도 회사 선택이 등록부 순서의 첫 종목이었고, 주제 보정이 칩 피드의 실적 헤드라인을 다루지 않았다. 200일선 조건은 두 지수를 한 줄로 묶었고 priceChecks는 반등 줄을 두 개만 받았다. 등락 자릿수 규칙(sessionMoveDigits)이 이번 주 줄에 쓰이지 않았고, 실적 표가 움직인 것 줄과 같은 보고를 다시 실었다.
- fix: news.js leadIssuer가 제목에서 먼저 나온 회사를 앞세운다. stories.js newsTopicOf가 칩 단어 없는 칩 피드 실적 헤드라인을 earnings로. market-story.js reboundChecks가 지수마다 자기 쪽(지키는지/올라서는지) 한 줄, 50일선 단계는 마지막 줄 꼬리; market-read.js priceChecks가 반등 줄 세 개를 받는다. 브리핑 이번 주 줄에 sessionMoveDigits, 실적 표에서 움직인 것이 이미 말한 종목을 뺀다.
- violated_rule: 한 대상의 한 수치는 한 기준 — 문장과 표가 같은 상태를 말한다
- prevention: scripts/ci-market-story-check.mjs 'v60.86 rebound 200-day row per index', 'v60.86 a rebound day: its three rows first', 'v60.86 rebound terms'가 지수별 줄과 세 줄 전달을 단정한다(이전 코드의 두 지수 한 줄에서 실패).
- verification/residual: node scripts/ci-market-story-check.mjs; node scripts/ci-news-ranking-check.mjs; 12/3 재생의 브리핑 높이와 이번 주 줄
- files: src/ui/pages/news.js, src/domain/news/stories.js, src/domain/market/story/market-story.js, src/domain/briefing/market-read.js, src/ui/components/briefing-report.js, src/ui/styles/v2-today.css, scripts/ci-market-story-check.mjs

## P2884 - v60.86 - 움직임의 원인이 화면 문장 안 단어 표로만 있고, 지난 관측을 '지금'이라 부르며, 왜 줄에 '보도'가 두 번 붙음 (2026-12-05)

- symptom/reproduction: 12/3: 비트코인 -12%의 원인(양자 암호 위험)이 why-rows.js 안의 표에서만 읽혀 브리핑·오늘이 따로 판단했고, 세일즈포스 -9%의 '다음 분기 전망 부진' 보도는 어느 화면에도 이유로 서지 않았다. 다음 날 아침에도 22:40 관측이 '지금'으로 읽혔고, 왜 줄 하나가 '… 보도 보도'로 끝났다.
- root_cause: 원인이 원장 사실이 아니라 렌더 시점 정규식이었고(ASSET_CAUSE_TOPICS), 실시간 관측의 나이를 재는 규칙이 화면마다 달랐으며, home-face의 보도 표시가 이미 '보도'로 끝나는 이유에 다시 붙었다.
- fix: src/domain/market/day/cause-topics.js가 원인 주제 표와 causeRecord를 갖고, buildMarketDay가 가격·종목·그룹·사건·발표 사실에 cause{topic, word, plainKo, reportId, tickers, groups}를 찍는다. why-rows.js는 causeOf로 읽고, afterCloseReports가 원장을 받으면 '보도는 X을 이유로 꼽습니다'를 붙인다(오늘 밤 블록에 day 전달). src/domain/market/day/live-basis.js LIVE_NOW_MAX_AGE_MS(6시간) 하나가 왜 줄·브리핑 자산·하루 기록의 '지금'을 정한다(지나면 날짜를 붙임). 보도 표시 정규식을 끝 단어 기준으로.
- violated_rule: 원인은 원장 데이터다 — 화면이 원인을 다시 판단하지 않는다
- prevention: scripts/ci-day-cause-check.mjs가 다음 날 아침 관측에 날짜가 붙는지('v60.86 why rows: the next morning dates the 22:40 observation'), 전망 부진 헤드라인이 guidance 원인인지('v60.86 cause topics'), 브리핑 해설이 이야기의 why 절인지 단정한다(이전 코드는 assetCauseTopic·readingLead로 실패).
- verification/residual: node scripts/ci-day-cause-check.mjs; 12/3 22:50 재생의 오늘 왜 줄 '비트코인 양자 암호 위험 보도 -12.3% 12/2 종가 대비 · 22:40'
- files: src/domain/market/day/cause-topics.js, src/domain/market/day/live-basis.js, src/domain/market/day/facts.js, src/domain/market/day/why-rows.js, src/domain/briefing/briefing-report.js, src/domain/briefing/day-account.js, src/ui/components/briefing-day.js, src/ui/components/briefing-read.js, src/ui/components/home-face.js, scripts/ci-day-cause-check.mjs

## P2883 - v60.86 - 하루 이야기가 화면마다 따로 쓰이고 같은 문장이 여섯 화면에 반복되며, 서로 다르게 읽히는 판정 사이에 잇는 말이 없음 (2026-12-05)

- symptom/reproduction: 12/3 재생: 세션 요약 한 문장이 오늘·시장 폭·투자 심리·매크로·금리와 환율·기술적 분석에 그대로 섰다. AI 읽기가 비면 시장 폭·투자 심리·뉴스의 읽기 자리가 비었다. '약화 신호 없음' 위에 '동반 약세 전환 확인 중', '강한 냉각' 옆에 '52주 범위 72%', '공포·탐욕 35 공포' 아래 '심리 판정 중립', 오늘의 '버틴 날' 옆에 '부담 우세'가 잇는 말 없이 놓였다. 브리핑 해설은 readingLead가 오늘 목록의 두 줄을 수치와 함께 다시 썼다.
- root_cause: 하루의 문장 주인이 없었다: readingLead(브리핑), rotationPlainSaid(오늘), screen-story.js의 요약 대체 줄, 화면마다의 머리 문장이 각자 같은 사실을 다시 썼고, 서로 다른 축의 판정을 잇는 규칙 표가 없었다.
- fix: src/domain/market/story/day-narrative.js 하나가 what·why·where·changed·next(와 뉴스의 topics) 절을 규칙으로 만든다. SCREEN_CLAUSES가 절마다 한 화면만 인용하게 한다(오늘 what·where, 브리핑 why, 뉴스 topics, 시장 상태 changed). src/domain/market/story/bridges.js CONFLICT_PAIRS(8쌍: leaders-breadth, day-verdict, rates-quadrant, dollar-korea, breadth-structure, cooling-range, fear-greed-verdict, ma200-split)가 두 상태가 함께 설 때 한 문장으로 잇는다. story-tie.js가 화면 문장 뒤에 다리를 그리고 절을 rule로 넘기며, screen-reading.js가 AI 읽기가 없을 때 그 자리를 태그 없는 규칙 문장으로 채운다. readingLead·rotationPlainSaid·요약 대체 줄 삭제. cross-readings.js 금리↑·신용 차분 문장을 '금리 부담이 위험자산으로 번지지는 않았습니다'로 바꿔 시나리오 카드의 '긴축 부담'과 맞춘다.
- violated_rule: 한 사실은 한 주인이 한 번 말한다 — 화면은 인용하고 다시 쓰지 않는다
- prevention: scripts/ci-narrative-bridges-check.mjs가 쌍마다 자기 고정 입력에서 켜지고 숫자 3개 이하인지, 쌍이 이름 붙인 화면의 렌더러가 그 입력으로 bridgesFor/renderStoryTie를 부르는지, 절이 두 화면에 인용되지 않는지, 절에 날짜 밖 숫자가 없는지, 삭제된 조립기가 돌아오지 않는지 단정한다(이전 코드는 bridges.js가 없어 첫 단정에서 실패). ci-market-story-check가 story-tie의 다리·rule 전달과 요약 대체 줄 없음('v60.86 story-tie')을 단정한다.
- verification/residual: node scripts/ci-narrative-bridges-check.mjs; node scripts/ci-market-story-check.mjs; node scripts/ci-day-cause-check.mjs; 12/3 22:50·08:30 재생(_artifacts/ux-audit-20261202/shots-after/replay-v6086-n1, AI 읽기 비움)
- files: src/domain/market/story/day-narrative.js, src/domain/market/story/bridges.js, src/domain/market/story/screen-story.js, src/domain/market/story/session-read.js, src/domain/market/rotation/rotation-read.js, src/domain/market/regime/cross-readings.js, src/ui/components/story-tie.js, src/ui/components/screen-reading.js, src/ui/components/home-face.js, src/ui/components/briefing-report.js, src/ui/components/briefing-read.js, src/ui/components/breadth-board.js, src/ui/components/sentiment-board.js, src/ui/components/market-temperature.js, src/ui/components/market-story.js, src/ui/pages/market.js, src/ui/pages/news.js, scripts/ci-narrative-bridges-check.mjs, scripts/ci-market-story-check.mjs

## P2882 - v60.86 - N1–N3 뒤 부팅 번들이 예산(539,500 gzip)을 넘고, 쓰이지 않는 조합기와 래칫 위반이 남음 (2026-12-05)

- symptom/reproduction: N1–N3 작업 트리에서 부팅 gzip 542,038 바이트(예산 539,500). rotationDaySaid는 소비자 없이 단위 테스트만 남았고, theme 상세·playbook 보기가 스크리너 행 필드를 직접 읽어 shared-primitive 래칫이, krw-read.js가 자체 재그리기 체인으로 route-inputs 래칫이 실패했다. ci-narrative-bridges-check.mjs는 qa-pipeline에 없었다.
- root_cause: theme-playbook.js(부팅)가 theme-read.js의 themeScenarioSaid를 import해 theme-read.js·rotation-read.js 전체가 부팅에 들어왔다.
- fix: themeScenarioSaid를 src/domain/themes/theme-scenario-said.js로 분리(theme-read.js가 재수출) — 부팅 gzip 535,484. rotationDaySaid·RELEASE_ZONE_IDS·AI_LEADER_BY_ID 삭제. theme 행 변수명을 theme로, krw-read.js는 onRouteInputs로 수급 입력을 받는다. qa-pipeline contracts(core)에 narrative-bridges 등록.
- violated_rule: 부팅 예산은 올리지 않고 부팅 밖 로직을 옮긴다; 쓰이지 않는 수출은 지운다
- prevention: ci-boot-bundle-budget-check(539,500); ci-shared-primitive-ratchet-check; ci-route-inputs-ratchet-check; qa-runner contracts가 narrative-bridges를 돈다.
- verification/residual: node scripts/ci-boot-bundle-budget-check.mjs; node scripts/qa-runner.mjs contracts
- files: src/domain/themes/theme-scenario-said.js, src/domain/themes/theme-read.js, src/domain/scenarios/theme-playbook.js, src/domain/market/rotation/rotation-pairs.js, src/domain/macro/release-zones.js, src/domain/news/ai-leaders.js, src/ui/pages/themes/detail.js, src/ui/components/theme-playbook-view.js, src/ui/components/krw-read.js, scripts/unit-cases/rotation-read.mjs, architecture/qa-pipeline.json

## P2881 - v60.86 - 브리핑이 데스크톱 3.4화면·폰 4화면으로 길고, 오늘이 이미 말한 항목과 수치만 되풀이하는 줄을 실음 (2026-12-05)

- symptom/reproduction: 12/3 22:50 재생: 브리핑 데스크톱 3,058px(3.40화면), 폰 3,356px(3.98화면). '오늘 밤 12/4 00:00 젠슨 황 상원 공개 청문회'는 오늘의 '오늘 밤과 다음 일정' 첫 항목과 같았고, 움직인 것의 '금리 상승 +3bp' 아래 줄은 '12/2 종가 미국 10년 금리 +3bp'로 같은 수치를 다시 말했다. 실적 표는 주가와 기준 시각을 두 줄로 찍었다.
- root_cause: briefing-report.js가 home-face.js와 같은 tonightLead를 다시 그렸고, briefing-day.js movedRows는 사유 없는 가격 이야기의 첫 절(수치 반복)을 원인으로 썼다. 절 간격·표 행·5거래일 그림이 높았다.
- fix: 브리핑 오늘 밤 줄과 #briefing-tonight 삭제; 사유 없는 가격 이야기에서 자기 수치를 되풀이하는 원인 줄 삭제; 실적 표 주가·기준 한 줄; 절 간격 36/28→24/20px, 머리 아래 16→12px, 5거래일 그림 150→124px, 주간 행·요점 간격 축소. 얼굴은 접지 않았다.
- violated_rule: 한 화면은 다른 화면이 이미 말한 것을 되풀이하지 않는다; 한 줄은 새 정보를 싣는다
- prevention: ci-day-cause-check 'v60.86 briefing-report a cause line never restates the row's own figure'·'v60.86 briefing-report no 오늘 밤 line: 오늘 already leads with that item'.
- verification/residual: node scripts/ci-day-cause-check.mjs; node _artifacts/ux-audit-20261202/tools/replay-home.mjs --data <12/3 root> --clock 2250 --only briefing: 데스크톱 2,694px(2.99화면), 폰 3,161px(3.75화면)
- files: src/ui/components/briefing-report.js, src/ui/components/briefing-day.js, src/ui/styles/briefing-report.css, index.html, scripts/ci-day-cause-check.mjs

## P2880 - v60.86 - TSMC 월간 매출 헤드라인이 뉴스에서 '실적'으로 분류됨 (2026-12-05)

- symptom/reproduction: TSMC 'November revenue'·'11월 매출' 같은 월간 매출 발표가 반도체 피드에서 칩 단어가 없으면 newsTopicOf가 '실적'으로 옮겼고, headlineEventKind는 'reports higher … sales'를 가이던스(실적 발표) 사건으로 읽었다.
- root_cause: stories.js RESULT_WORDS와 headline-event.js GUIDANCE_EN/KO가 매출이라는 단어만 보고 분기 실적과 월간 매출을 구분하지 않았다.
- fix: src/domain/news/monthly-sales.js isMonthlySalesHeadline(작은 모듈, 부팅 경로 stories.js가 headline-event.js를 끌어오지 않게)을 newsTopicOf와 headlineEventKind가 함께 쓴다: 월간 매출은 피드 주제 유지, 가이던스 사건 아님.
- violated_rule: 분류 규칙은 사건의 종류를 본다 — 단어 하나로 실적을 정하지 않는다
- prevention: scripts/unit-cases/ai-leader-events.mjs가 영문·한글 월간 매출 3건이 실적/가이던스가 아니고 C3.ai 실적은 실적임을 단정한다(이전 코드에서는 '11월 매출'과 'Reports Higher November Sales'가 실패).
- verification/residual: node scripts/ci-esm-core-unit-check.mjs (unit-cases/ai-leader-events.mjs)
- files: src/domain/news/monthly-sales.js, src/domain/news/stories.js, src/domain/news/headline-event.js, scripts/unit-cases/ai-leader-events.mjs

## P2879 - v60.86 - 유가 상태어가 매크로 갈림길과 매크로 체인에서 따로 정해지고, 투자 심리 '강한 냉각'이 수준처럼 읽힘 (2026-12-05)

- symptom/reproduction: 12/3 매크로 갈림길 칩은 '혼재', 체인은 다른 문장으로 같은 브렌트·WTI 엇갈림을 말했다. 투자 심리의 '강한 냉각'은 가격이 1년 범위 위쪽인데도 시장이 차갑게 식은 것처럼 읽혔다(실제 뜻은 오름 속도와 변동이 평소보다 낮음).
- root_cause: macro-crossroads.js와 macro-chain.js가 각자 유가 문구를 가졌고, market-temperature 상태어가 속도가 아닌 강도를 말했다.
- fix: macro-signals.js OIL_PATH_WORDS(부팅 모듈, word·said)를 macro-crossroads.js·macro-chain.js·rate-hub.js가 함께 쓴다. market-temperature.js TEMPERATURE_STATE_WORDS {cold:'빠른 냉각', hot:'빠른 과열'}를 화면·bridges.js·테스트가 인용한다.
- violated_rule: 한 상태는 한 단어 — 소유자 어휘를 인용한다
- prevention: ci-scenario-guidance-fixture가 허브 칩·체인 유가 절을 OIL_PATH_WORDS로 단정; ci-narrative-bridges-check가 cooling-range 쌍을 TEMPERATURE_STATE_WORDS로 단정; pipeline-semantics market fixture가 temperatureStateLabel cold='빠른 냉각'.
- verification/residual: node scripts/ci-scenario-guidance-fixture.mjs; node scripts/ci-narrative-bridges-check.mjs; replay 12/3 투자 심리 "'빠른 냉각'은 최근 오름 속도와 변동이 자기 평소보다 낮다는 뜻이고 …"
- files: src/domain/macro/macro-signals.js, src/domain/macro/macro-chain.js, src/domain/scenarios/macro-crossroads.js, src/ui/components/rate-hub.js, src/domain/market/sentiment/market-temperature.js, src/ui/components/market-temperature.js, src/domain/market/story/bridges.js, scripts/ci-scenario-guidance-fixture.mjs, scripts/ci-esm-core-unit-check.mjs, scripts/fixtures/pipeline-semantics/market.mjs

## P2878 - v60.86 - 금리 화면 연결 문장·신용 해제 조건 문장이 한 문장에 수치를 3개 넘게 싣고, 지난 시세에 '지금'을 붙임 (2026-12-05)

- symptom/reproduction: 12/3 22:50 금리와 환율 연결 문장이 하루 변화·배수·20거래일 변화·10년 수준을 한 문장에 넣어 곡선이 이미 보여 주는 10년 값을 되풀이했고, 신용 해제 조건(creditFlip)은 한 문장에 수치 4~6개였다. 매크로 자산 줄과 비트코인·원/달러 실시간 줄은 몇 시간 지난 관측에도 '지금'을 붙였다. AI 테마의 신용 고리는 매크로 체인과 다른 신용 문장을 따로 만들었다.
- root_cause: screen-tie-words.js fxbond 문형이 수치 슬롯을 모두 한 문장에 두었고, credit-reading.js가 해제 다리(leg)를 한 문장으로 이었다. macro-board.js·fx-live-line.js가 관측 시각과 무관하게 '지금'을 찍었다. ai-chain-flow.js가 macro-chain.js creditRead를 인용하지 않았다.
- fix: fxbond day:* 문형은 수치 2개(하루 변화·평소 배수)와 20거래일 판정어, flat:* 문형은 '{날짜}까지 10년 금리는 20거래일 {r}로 …', flat:burden은 '먼 미래 이익에 기대는 성장주 값을 깎는 구간입니다'로 끝난다. credit-read.js creditReleaseLegs가 다리를 돌려주고 credit-reading.js가 다리 하나에 한 문장(수치 3개 이하)을 쓴다. macro-board.js와 fx-live-line.js는 live-basis.js liveBasis/LIVE_NOW_MAX_AGE_MS로 신선할 때만 '지금', 아니면 '{시각} 관측'. ai-chain-flow.js는 creditRead 문장을 인용한다. 곡선 라벨은 ANCHOR_TENORS 집합으로 고른다(임계 숫자 비교 제거).
- violated_rule: 한 문장 수치 3개 이하; '지금'은 신선한 관측에만
- prevention: ci-market-story-check 'v60.86 screen-tie fxbond 12/1 text: two figures …'·'v60.86 screen-tie fxbond 12/2: the quiet read names its close …'; unit-cases/portfolio-hero-totals.mjs 'v60.86 fx live line: a quote past the live age limit is not "지금"'.
- verification/residual: node scripts/ci-market-story-check.mjs; node scripts/ci-esm-core-unit-check.mjs; replay 12/3 22:50 fxbond-rates '…20거래일 +13bp로, 먼 미래 이익에 기대는 성장주 값을 깎는 구간입니다'
- files: src/domain/content/screen-tie-words.js, src/domain/market/credit/credit-read.js, src/domain/briefing/credit-reading.js, src/ui/components/macro-board.js, src/domain/macro/fx-live-line.js, src/ui/components/ai-chain-flow.js, scripts/ci-market-story-check.mjs, scripts/unit-cases/portfolio-hero-totals.mjs

## P2877 - v60.86 - 실적 결과 문구가 오늘 '왜'·브리핑 실적 표·종목 화면에서 서로 다른 함수로 만들어짐 (2026-12-05)

- symptom/reproduction: 12/3 같은 몽고DB·세일즈포스 실적이 오늘 '왜' 줄과 브리핑 실적 표에서는 brief-read.js plainResult 문구로, 종목 화면에서는 stock-report-tie.js resultPlain 문구로 찍혀 같은 결과가 화면마다 다르게 읽혔다.
- root_cause: why-rows.js와 briefing-report.js가 plainResult(brief-read.js)를 따로 불렀고, 종목 화면만 resultPlain을 썼다.
- fix: why-rows.js reportOf와 briefing-report.js earningsTableRows가 resultPlain(stock-report-tie.js)의 첫 절을 쓴다. why-rows.js의 plainResult import·재수출과 briefing-report.js plainClauses를 지웠다.
- violated_rule: 한 대상의 한 사실은 한 문구 — 화면은 같은 소유자 함수를 인용한다
- prevention: ci-day-cause-check 'v60.85 why rows: one grammar …' 단정이 why-rows 출력 문법을 고정한다; briefing-report.js 실적 표는 resultPlain(brief).text만 쓴다.
- verification/residual: node scripts/ci-day-cause-check.mjs; replay-home 12/3 22:50 오늘 '왜 움직였나' = '몽고DB 12/1 장 마감 뒤 실적: 매출이 예상보다 1.5% 높음'
- files: src/domain/market/day/why-rows.js, src/ui/components/briefing-report.js

## P2876 - v60.86 - 반도체 '한 달'이 한 화면에 -6.4%와 +8.4% 두 값으로 기준 없이 나옴 (2026-12-05)

- symptom/reproduction: 12/5 반도체 테마 상세: '주가는 12/4까지 한 달 -6.4%' 아래 '11/6~12/4 20거래일 반도체 +8.4%'; NVDA 머리 '최근 한 달 가운데 종목 기준 -6.4%'. 같은 날 하루 중앙값도 -6.4%라 하루 값으로 오인됨.
- root_cause: 버그가 아닌 두 기준: 테마 한 달은 종목 ret1m(21거래일, 11/4 종가→12/4) 중앙값 -6.36%, 회전 20거래일은 rets 20개(11/5 종가→12/4) 누적 중앙값 +8.36%. 11/5(반도체 -14%대)가 한 달에만 들어 있다. 하루 중앙값 -6.41%와 같은 -6.4%는 우연(필드 ret1m·ret1d를 따로 계산해 확인). 한 달 문장이 창의 날짜와 기준을 말하지 않았다.
- fix: 한 달 창을 첫 세션 날짜로 이름 붙인다(display-names.js monthWindowName, market-calendar.js firstOfSessionsEndingAt, RULES.recentReturns.monthSessions=21을 price-factors ret1m과 함께 씀): '반도체 테마 11/5~12/4 한 달(50종목 중앙값)'. 테마 상세 왜 문장·종목 머리·다음 확인 줄이 같은 이름을 쓴다. 한국 머리의 비교 조사 '코스닥도 더 크게' → '코스닥은 더 크게'.
- violated_rule: 같은 이름의 두 수치는 기준을 밝힌다
- prevention: scripts/unit-cases/theme-read.mjs, scripts/unit-cases/stock-r3-faces.mjs (int4 month window), scripts/unit-cases/korea-session-head.mjs
- verification/residual: node scripts/ci-esm-core-unit-check.mjs
- files: src/domain/content/display-names.js, src/domain/market/session/market-calendar.js, src/domain/rules/thresholds.js, src/domain/screener/price-factors.js, src/domain/scenarios/theme-playbook.js, src/domain/themes/theme-read.js, src/domain/entity/stock-read-lead.js, src/ui/pages/themes/detail.js, src/domain/market/korea/korea-session-link.js

## P2875 - v60.86 - 테마 요약 머리가 AI 인프라 하락 원인을 오라클 신용 보도로 씀(오늘·브리핑은 오픈AI 매출 부진 보도) (2026-12-05)

- symptom/reproduction: 12/5 테마와 섹터 › 요약: '12/4 오라클 신용 위험 확대 보도 영향으로 AI 인프라에서 돈이 빠지고…' — 같은 그룹을 오늘·브리핑은 오픈AI 매출 부진 보도로 설명.
- root_cause: theme-read.js themeEventCause는 구성 종목 왜 행에서 두 종목 이상이 공유한 원인을 골랐는데, 회전 그룹 AI 인프라는 반도체를 뺀 묶음이라 공유 원인을 가진 종목이 하나뿐이었고, 가장 크게 내린 오라클의 자기 보도가 그룹 원인이 됐다. 원장의 그룹 이동(group-move theme:ai_infra)과 그 원인을 읽지 않았다.
- fix: move-reason.js groupReason이 그룹의 하루 원인을 정한다(원장의 그 테마 그룹 이동과 같은 방향일 때 그 원인). themeEventCause는 day·group을 받으면 이를 먼저 읽고, 한 종목만 가진 원인은 member:true로 돌려 themeFlowSaid가 '오라클은 신용 위험 확대 보도에 내렸습니다'처럼 그 회사의 일로 말한다. 테마 상세의 하루 줄과 왜 문장도 같은 규칙을 쓴다. 금리와 환율 › 자산군 머리는 factReasonSaid로 원장 원인(암호화폐 보안 우려 보도)을 붙인다.
- violated_rule: 한 사실 한 주인: 한 그룹의 하루 원인은 모든 화면에서 같은 규칙으로 정한다
- prevention: scripts/ci-day-cause-check.mjs — v60.86 int4 a group's day cause has one owner
- verification/residual: node scripts/ci-day-cause-check.mjs
- files: src/domain/market/day/move-reason.js, src/domain/themes/theme-read.js, src/ui/components/themes-rotation.js, src/ui/pages/themes/detail.js, src/ui/components/macro-board.js, scripts/ci-day-cause-check.mjs

## P2874 - v60.86 - 포트폴리오에 종목을 추가한 뒤 다른 화면에 갔다 돌아오면 페이지가 저절로 아래로 스크롤됨 (2026-12-05)

- symptom/reproduction: 종목 세 개를 추가하고 오늘로 갔다가 포트폴리오로 돌아오면 마지막 추가 종목 행으로 화면이 내려감(main-content 0 → 417px). screen-structure 게이트의 portfolio-seeded desktop charsAbove가 실행마다 583/705로 흔들림.
- root_cause: aio-workspace.js가 추가 직후 window._aioRevealHolding을 세우고, 그 행이 이미 그려진 뒤라 그 방문에서 소비되지 않은 표시가 다음 방문의 첫 렌더(portfolio.js renderPortfolioTable)에서 scrollIntoView를 실행했다. 게이트는 또 접힘 위 판정을 뷰포트 기준(r.top < innerHeight)으로 재서, 해시 이동 뒤 scroll-memory.js가 되돌린 위치(417px)에 따라 모든 글이 '접힘 위'로 셌다.
- fix: 포트폴리오 페이지가 내려갈 때(unmount) 남은 행 표시를 지운다. 게이트의 접힘 위 판정은 스크롤 0 기준(요소 top + main-content scrollTop)으로 잰다.
- violated_rule: 읽는 사람이 하지 않은 스크롤은 그 동작이 있던 방문 안에서만; 측정은 스크롤 위치와 무관해야 한다
- prevention: scripts/ci-screen-structure-check.mjs (scripts/lib/screen-structure.mjs collectStructure scroll-independent fold)
- verification/residual: node scripts/ci-screen-structure-check.mjs
- files: src/ui/pages/portfolio.js, scripts/lib/screen-structure.mjs

## P2873 - v60.86 - 원장 종목 이름이 한글 이름 대신 영문 법인명으로 찍힘(AMD 'Advanced Micro Devices') (2026-12-05)

- symptom/reproduction: 12/4 원장 stock-move 라벨 'Advanced Micro Devices'·'Ulta Beauty', 다음 실적 'GameStop'·'Toll Brothers'가 '엔비디아'·'브로드컴' 옆에 영문 법인명으로 나옴.
- root_cause: facts.js stockFacts·earningsFacts가 유니버스의 영문 이름(item.name)을 라벨로 썼고, 한글 이름 표(시장 동인 nameKo·티커 이름 레지스트리·AI 세트)는 company-events.js만 읽었다. 이름 없는 종목의 대체값도 영문 법인명이었다.
- fix: company-events.js companyDisplayName이 원장 회사 이름의 한 주인: 한글 이름(동인 표 → 레지스트리 → AI 세트), 없으면 티커. stockFacts·earningsFacts·회사 이벤트가 이것을 읽는다. 레지스트리에 울타뷰티·게임스톱·톨브라더스·오토존·케이시스·캠벨·후지쯔를 더했다.
- violated_rule: 한 이름 한 주인; 얼굴에 영어 법인명을 쓰지 않는다
- prevention: scripts/unit-cases/company-display-name.mjs
- verification/residual: node scripts/ci-esm-core-unit-check.mjs
- files: src/domain/market/day/company-events.js, src/domain/market/day/facts.js, js/aio-core.js, scripts/unit-cases/company-display-name.mjs

## P2872 - v60.86 - 월요일 아침 오늘 원/달러가 주말 시세의 08:00 기준 변동을 종가 대비처럼 보여 줌 (2026-12-05)

- symptom/reproduction: 12/7(월) 08:30 오늘 › 한국장: 원/달러 1,323 '+0.48% 지난 시세 12/5 12:30' — 같은 시각 금리·환율 카드와 시장 상태는 종가 대비 +0.39%. 금리·환율 카드의 시세 줄(fxLiveLine)은 주말에 찍힌 시세도 6시간 안이면 '지금'이라고 썼다.
- root_cause: '지금' 판정이 두 곳에 따로 있었다: fx-live-line.js는 나이만 보고, 오늘의 원/달러 칸은 공급자 pct(08:00 기준)를 시각 상관없이 붙였다. quote-now.js quoteIsNow(나이 + 주말 휴장)가 한 주인인데 둘 다 읽지 않았다.
- fix: fxLiveLine이 quoteIsNow로 '지금'을 정한다. 오늘 원/달러 칸은 시세가 지금일 때만 변동을 보이고 '08:00 대비'로 기준을 밝힌다; 주말·지난 시세는 수준과 관측 시각만, 종가 대비 변동은 금리·환율 카드가 갖는다(기준 하나에 변동 하나).
- violated_rule: 한 값 한 기준: 다른 기준의 변동은 기준을 밝히고, 주말 관측은 '지금'이 아니다
- prevention: scripts/unit-cases/portfolio-hero-totals.mjs fx live line 사례(주말 관측은 '지금' 아님)
- verification/residual: node scripts/ci-esm-core-unit-check.mjs
- files: src/domain/macro/fx-live-line.js, src/ui/components/home-face.js, scripts/unit-cases/portfolio-hero-totals.mjs

## P2871 - v60.86 - 지수 차트 값 축이 0~400·20,000~40,000으로 늘어나 선이 납작하고 50/200일선 이름표가 선과 겹침 (2026-12-05)

- symptom/reproduction: 기술적 분석›시장 지수에서 SOXX(약 138)가 0~400 축, 나스닥 100이 20,000~40,000 축에 그려졌다. 50일선·200일선 이름표가 가격선 위에 놓였다.
- root_cause: trend-chart.js가 축을 둥근 눈금 세 개 이하로 맞추려 범위를 0 또는 두 배까지 늘렸다. 이름표 자리 찾기가 가격선과 다른 이동평균선을 세지 않았다.
- fix: axisDomain: 그려지는 범위(선·평균선·기준선)에 여백을 두고, 범위가 축 높이의 AXIS_FILL(0.6) 이상을 채우게 하며 음수가 없는 계열은 0 아래로 가지 않고, 눈금은 안쪽 둥근 값 2~3개. 이름표는 가격선·이동평균선 점이 가장 적게 겹치는 자리에 둔다.
- violated_rule: 차트 축은 그려지는 값이 높이를 채우게 잡는다
- prevention: scripts/unit-cases/chart-axis-domain.mjs(옛 코드는 axisDomain이 없고 0/200/400 눈금)
- verification/residual: scripts/unit-cases/chart-axis-domain.mjs 통과; 12/4 재생 charts-indexes 데스크톱·폰
- files: src/ui/components/trend-chart.js, scripts/unit-cases/chart-axis-domain.mjs

## P2870 - v60.86 - '달러 급등' 시나리오 머리가 달러 -0.1% 날을 말하지 않고, 무슨 일이 있었나에 머리가 없음 (2026-12-05)

- symptom/reproduction: 12/4 달러 지수 -0.1%인데 시나리오 머리는 "조건이 가장 많이 맞는 시나리오는 … '달러 급등'입니다"만 말했다. 시나리오와 전망의 무슨 일이 있었나는 막대와 금리 절만 있고 머리 문장이 없었다.
- root_cause: 시나리오 판정은 20거래일 상태라 그날 게이지와 다를 수 있는데, 문장이 조건 수와 그날 게이지를 함께 말하지 않았다. 무슨 일이 있었나는 story.lead 첫 문장을 읽기로만 두었다.
- fix: macro-crossroads.js가 앞선 시나리오의 조건 수('조건 4개 중 3개')를 말하고 scenarioDayAgainst로 그날 게이지가 시나리오 방향으로 움직이지 않았으면 '12/4 하루 달러 지수는 -0.1%로 오르지 않았습니다'를 붙인다(판정 모형은 그대로). theme-scenario-said.js도 같은 절을 claim으로 잇는다. market-story.js storyWeekHead가 미국 지수 먼저, 가장 크게 움직인 줄을 머리로 쓴다.
- violated_rule: 판정과 그날 자료가 엇갈리면 둘 다 말한다; 블록은 머리 문장으로 연다
- prevention: scripts/unit-cases/story-week-head.mjs; theme-scenario-said 단일 확인
- verification/residual: scripts/unit-cases/story-week-head.mjs 통과; 12/4 재생 themes-scenario, signal-story
- files: src/domain/scenarios/macro-crossroads.js, src/domain/themes/theme-scenario-said.js, src/ui/components/market-story.js, scripts/unit-cases/story-week-head.mjs

## P2869 - v60.86 - AI 공급망이 매출 우려로 빠진 날을 '수요가 아니라 금리와 빚 부담' 하락으로 읽음 (2026-12-05)

- symptom/reproduction: 12/4 반도체 -6.6%(SOXX)는 'OpenAI 4분기 매출 부진' 보도와 함께 나왔고 미국 국채 금리는 고용 부진으로 내렸는데, 테마›AI 공급망 머리는 '금리·빚 부담 하락 … 수요가 아니라 금리와 빚 부담이 주가를 누르는 하락'이라고 했다. 상세 머리는 "반도체는 '후행 지속' 단계입니다."만 보이고 뜻은 다음 문장에 있었다.
- root_cause: drawdownKind는 한 달 상태(주문 증가 + 신용 고리 긴축)만 보고 그날의 하락을 판정했다. 날의 원인(원장 헤드라인)과 금리 고리 상태가 들어오지 않았고, 꼬리표는 긴축되지 않은 금리까지 이름 붙였다.
- fix: ai-demand-read.js aiDayMove가 원장의 그날 SOXX 움직임과 그날 헤드라인의 원인 주제(cause-topics.js causeTopicOf, 원장 주인이 내보낸 함수 그대로)를 읽고, dayFallOwnCause가 큰 하락(lead/major)이 신용 아닌 주제로 설명되면 자금 판정을 그날의 이유로 쓰지 않는다. 꼬리표는 '오픈AI 매출 부진으로 하락' 또는 긴축된 고리만 이름 붙인 '빚 부담으로 하락'/'금리·빚 부담으로 하락'. 상세 머리는 단계 이름 앞에 뜻을 꾸밈말로 붙인다(theme-stage-words.js stagePlainModifier).
- violated_rule: 원인은 그날 자료에서 고르고, 맞지 않는 '수요가 아니라'를 쓰지 않는다; 단계 이름은 뜻과 함께 쓴다
- prevention: scripts/unit-cases/ai-chain.mjs(12/4 헤드라인 고정물, 작은 하루·신용 헤드라인·상승은 자금 판정 유지), theme-figure-window.mjs(단계 꾸밈말)
- verification/residual: scripts/unit-cases/ai-chain.mjs, theme-faces.mjs 통과; 12/4 재생 themes-ai, theme-semiconductor
- files: src/domain/briefing/ai-demand-read.js, src/ui/components/ai-chain-flow.js, src/domain/content/theme-stage-words.js, src/ui/pages/themes/detail.js, scripts/unit-cases/ai-chain.mjs

## P2868 - v60.86 - 테마 머리가 큰 하루를 건너뛰고, 같은 '한 달'처럼 읽히는 두 값이 창 표시 없이 나란히 나옴 (2026-12-05)

- symptom/reproduction: 12/4 한국 반도체 구성 종목이 6~8% 내린 날 상세 머리는 '이번 주 중간값 +4.1% 반등'을 먼저 말했다. 반도체 상세는 '한 달 새 -6.4%' 아래 '20거래일 반도체 +8.4%'를, NVDA는 '반도체 테마(50종목 중앙값) -6.4%'(하루) 옆 '최근 한 달 중앙값 -6.4%'를 보였다.
- root_cause: memberHead는 5거래일 중간값만 읽었다. 값은 모두 맞았다(하루 중간값 -6.41, 1개월 중간값 -6.36, 20거래일 복리 +8.4는 11/6~12/4로 1개월(11/4부터)과 다른 창). 문제는 같은 구성 종목의 다른 창을 창 이름·날짜 없이 쓴 것.
- fix: src/domain/themes/member-day.js memberDayMove가 구성 종목 하루 중간값을 묶음의 지난 일간 중간값 sd에 견준 등급(move-size.js)으로 매기고(일간 수익률은 클라이언트 행에 rets가 없어 원장 market-day.json recent.rows에서 읽고, 원장이 늦으면 한국 상세를 한 번 다시 그린다), dayLeadsWeek가 큰 하루 또는 주와 방향이 다른 의미 있는 하루를 머리 앞에 둔다. 종목 타일은 '반도체 테마 12/4 하루(50종목 중앙값)', 지수 타일은 '나스닥 100 12/4 하루'로 창을 붙이고(stock-session-tie.js가 session 전달), 회전 짝 문장은 '11/6~12/4 20거래일'로 날짜를 붙인다.
- violated_rule: 한 숫자는 한 창·한 구성 종목 집합과 함께 표시한다; 머리는 그날 가장 큰 일을 먼저 말한다
- prevention: scripts/unit-cases/theme-figure-window.mjs, rotation-read.mjs(날짜 붙은 창)
- verification/residual: scripts/unit-cases/theme-figure-window.mjs, rotation-read.mjs, theme-faces.mjs 통과; 12/4 재생 theme-kr-005930, theme-semiconductor, ticker-NVDA-overview
- files: src/domain/themes/member-day.js, src/ui/pages/themes/detail.js, src/ui/pages/themes/sectors.js, src/domain/content/display-names.js, src/domain/entity/stock-session-tie.js, src/ui/components/ticker-context.js, src/domain/market/rotation/rotation-pairs.js, scripts/unit-cases/theme-figure-window.mjs, scripts/unit-cases/rotation-read.mjs

## P2867 - v60.86 - 주말·지난 장의 선물·환율·비트코인 시세를 '지금'으로 표시 (2026-12-05)

- symptom/reproduction: 12/7(월) 08:30 KST에 금요일 '나스닥 100 선물 -2.60% · 06:59 관측'을 현재로, 토요일에 '원/달러 지금 1,322.7원'을, 시나리오와 전망 막대에 '종가 뒤 지금 -12.3% (… 관측)'을 종가 날짜 없이 보였다.
- root_cause: '지금'의 판정이 화면마다 따로였다: session-lean.js·session-bridge.js·market-regime.js는 관측이 있으면 지금으로 썼고, 미국 정규장 마감 뒤인지·LIVE_NOW_MAX_AGE_MS 안인지·주말 휴장인지를 함께 보지 않았다. 원/달러는 두 변화(08:00 기준 대비, 직전 종가 대비)가 기준 표시 없이 섞였다.
- fix: src/domain/market/session/quote-now.js quoteIsNow 하나로 판정한다: 나이 한도(live-basis.js), 미국 주말 휴장(관측 또는 지금), 선물은 마지막 미국 정규장 마감 뒤(afterUsClose), 24시간 자산은 나이만(allDay). 선물 칸은 지금이 아니면 숨기고, 유가·원/달러는 날짜를 붙인 종가로, 원/달러 지금은 '08:00 기준 대비'·관측 시각을, 종가는 '직전 종가 대비'를 단다. 막대의 24시간 자산 줄은 '{날짜} 종가 뒤'로 기준을 밝히고 '지금'은 한도 안에서만 쓴다.
- violated_rule: 지금은 신선도 주인(live-basis.js)의 한도와 시장 개장 상태로만 정한다; 변화율은 기준과 함께 쓴다
- prevention: scripts/unit-cases/story-week-head.mjs(주말 선물·환율 대 24시간 자산, 오래된 관측); session-lean 단위 사례
- verification/residual: scripts/unit-cases/story-week-head.mjs, market-state-face.mjs; 12/4 재생 signal-now·home 월 08:30 KST, signal-story 토
- files: src/domain/market/session/quote-now.js, src/ui/components/session-lean.js, src/domain/market/session/session-bridge.js, src/ui/components/market-regime.js, src/ui/components/market-story.js, scripts/unit-cases/story-week-head.mjs

## P2866 - v60.86 - 한국 장 문장이 화면마다 따로 쓰여, 순매도 날에 '받치는'과 '여러 요인'이 나옴 (2026-12-05)

- symptom/reproduction: 12/4 코스피 -5.0%, 외국인 -9,958억 순매도 날 시장 상태›한국이 5·20거래일 순매수로 '받치는' 흐름을 말하고, 원인은 '여러 요인'으로 뭉뚱그렸다. 미국 12/4 반도체 -6.4%가 아직 한국 장에 반영되지 않았다는 순서와 월요일 개장이 마주할 것은 말하지 않았다.
- root_cause: 한국 장의 머리·수급·원인·미국 장과의 순서를 signal-korea(korea-participation.js), 홈(home-face.js), 원인 줄(foreign-flow-read.js koreaHeadWhy)이 각자 조립했다. 크기 단어는 고정 % 문턱이라 코스피 평소 변동(하루 sd 3.2%)과 무관했다.
- fix: src/domain/market/korea/korea-session-read.js를 한국 장 한 문장의 주인으로 두고, 머리(크기 단어는 korea-session-link.js의 sd 기반 materialityRank), 그날 외국인·기관 수급 먼저 그다음 5·20거래일 합과 하루 순매도 여부, 코스피를 끌어내린 종목(koreaPull)과 연결된 원인 또는 '연결되지 않았습니다', 미국 장과의 순서와 다음 한국장 개장(krDayName/nextKrSession)을 돌려준다. signal-korea는 lede(head-lede)와 순서 줄을, 홈은 머리와 미반영 줄을 같은 주인에서 읽는다. koreaHeadWhy는 지웠다.
- violated_rule: 한 값·한 문장은 주인 하나; 순매도 날을 '받친다'고 쓰지 않는다; 연결된 원인이 없으면 없다고 쓴다
- prevention: scripts/unit-cases/korea-session-read.mjs(12/4 실제 값), korea-session-head.mjs(평평하지 않은 종가 고정물, 크게/소폭/무표시 세 경우), ci-market-story-check 미반영 줄 고정 문구(상승·하락 둘 다)
- verification/residual: node scripts/ci-market-story-check.mjs; scripts/unit-cases/korea-session-read.mjs, korea-session-head.mjs, market-state-face.mjs (단일 실행 통과); 12/4 재생 signal-korea 토 19:00·월 08:30 KST, home 월 08:30
- files: src/domain/market/korea/korea-session-read.js, src/domain/market/korea/korea-session-link.js, src/domain/content/korea-link-words.js, src/domain/market/korea/foreign-flow-read.js, src/ui/components/korea-participation.js, src/ui/components/home-face.js, src/domain/market/story/bridges.js, src/ui/components/market-story.js, scripts/unit-cases/korea-session-read.mjs, scripts/unit-cases/korea-session-head.mjs, scripts/unit-cases/market-state-face.mjs, scripts/ci-market-story-check.mjs

## P2865 - v60.86 - 10년 금리 분해가 다른 날짜의 다리를 섞어 더해지지 않았다(+0.08 = +0.12 − 0.02) (2026-12-05)

- symptom/reproduction: 시장 이야기 "10년 금리 +0.08%p는 실질금리 +0.12%p를 기대인플레 -0.02%p가 상쇄한 결과"(실질 12/2까지, 기대 12/3까지); 매크로 주제 10년 기대인플레 2.16%(12/2) vs 금리와 환율 2.13%(12/3); 고용 주제 '11월 실업률 이탈하며 하락'.
- root_cause: market-story ratesOf가 각 다리를 자기 마지막 관측까지 잘랐고, 매크로 금리 주제 수준 행이 분해용 공통 절단일을 수준 날짜로 썼다. 분할 단어가 누가 움직였는지 말하지 않았다.
- fix: ratesOf는 세 FRED 다리를 공통 날짜에서 자르고 시작·끝이 다르면 분해 문장을 쓰지 않으며, 10년 구간과 다르면 'A→B 기준으로는'으로 창을 밝힌다. 수준 행은 각 계열의 최신값과 날짜. SPLIT_WORDS exit '경제활동 이탈로 하락', 경제활동인구 감소가 실업자 감소의 절반 이상일 때만.
- violated_rule: 분해 문장은 모든 부분이 같은 시작·끝 날짜일 때만
- prevention: scripts/unit-cases/release-reading.mjs — decomposition: legs share their end date, parts add up
- verification/residual: node scripts/ci-esm-core-unit-check.mjs
- files: src/domain/market/story/market-story.js, src/domain/macro/macro-chapters.js, src/domain/macro/labor-ladder.js

## P2864 - v60.86 - 연준 경로와 10년 금리 방향을 화면마다 다르게(인상 쪽 vs 인하 속도, 창 없는 '금리는 올랐지만') 말했다 (2026-12-05)

- symptom/reproduction: 매크로 "금리 경로는 인상 쪽" 옆 발표 머리 "연준이 인하 속도를 어떻게 말하느냐"; 시장 상태 "금리는 올랐지만 신용은 차분해"(창 없음); 매크로 "10년 금리는 큰 방향이 없습니다"; 같은 날 10년 -6bp; '연준 경로 (2년물) 0.99%p 높음'에 날짜 없음.
- root_cause: 발표 이해관계 문장이 고정 문자열(인하 국면 가정)이었고, 10년 방향 문장이 창을 말하지 않았다.
- fix: src/domain/macro/rate-direction.js: fedPathRead(2년물 자기 날짜와 기울기), releaseStakes(기울기를 따름), tenYearMove(창 이름). 매크로 발표 머리·다음 발표 문장, 매크로 사슬 2년물 날짜·10년 문장 창, cross-readings 창 이름과 반대 방향 마지막 거래일.
- violated_rule: 모든 방향 문장은 창이나 날짜를 말하고, 같은 경로를 한 주인이 읽는다
- prevention: scripts/unit-cases/release-reading.mjs — fed path dated, FOMC stakes follow the priced path
- verification/residual: node scripts/ci-esm-core-unit-check.mjs
- files: src/domain/macro/rate-direction.js, src/ui/components/macro-board.js, src/domain/macro/macro-chain.js, src/domain/market/regime/cross-readings.js

## P2863 - v60.86 - 같은 FOMC를 '12/9'(미국 날짜)와 '12/10(목) 04:00 KST'로, 실적을 'D-5'와 '3거래일 후'로 화면마다 다르게 적었다 (2026-12-05)

- symptom/reproduction: 오늘·브리핑·뉴스 "다음 확인: 12/9 FOMC 회의" vs 시장 상태·매크로 "12/10(목) 04:00 KST"; 매크로 › 발표 머리 "12/10 FOMC 금리 결정, 경제전망 발표 발표가"; 토요일에 '오늘 밤과 다음 일정'; 월요일 아침 '12/6(일) 미국 주말 휴장'; AVGO 개요 D-5, 전망 3거래일 후.
- root_cause: 포인터마다 shortDate(fact.date)로 미국 날짜를 찍었고, 제목은 고정 문자열, 실적 카운트다운은 두 곳에서 다른 단위로 셌다.
- fix: schedule.js factWhen(장부 항목의 한국 시각·요일), aheadTitle(시계로 제목), earnings-moment.js countdownText(한국 날짜 D-n) 하나씩; day-narrative·오늘·브리핑·뉴스·매크로 머리·개요/전망이 인용. 휴장 단계는 미국 날짜를 붙이지 않는다.
- violated_rule: 화면 날짜는 한국 시각과 요일, 같은 사건에 한 표현
- prevention: scripts/unit-cases/release-reading.mjs — date: FOMC pointer in KST, schedule title, one countdown
- verification/residual: node scripts/ci-esm-core-unit-check.mjs; 재생 home/briefing 토·월
- files: src/domain/briefing/schedule.js, src/domain/market/story/day-narrative.js, src/ui/components/home-face.js, src/ui/components/briefing-report.js, src/ui/components/briefing-read.js, src/ui/pages/news.js, src/ui/components/macro-board.js, src/domain/briefing/briefing-report.js, src/domain/fundamental/earnings-moment.js, src/domain/fundamental/earnings-schedule.js, src/domain/fundamental/analysis-read.js, src/ui/components/ticker-context.js

## P2862 - v60.86 - 소매판매 '공식 수치는 다음 데이터 갱신 때 들어옵니다' 고지가 18일 동안 남았다 (2026-12-05)

- symptom/reproduction: 12/5 매크로 › 발표: "소매판매 11/17 발표 — 발표됐습니다. 공식 수치는 다음 데이터 갱신(약 30분 간격) 때 들어옵니다."
- root_cause: macro-releases.js가 35일 창의 일정 날짜를 보드에 없으면 무조건 pending으로 두었고, 고지에 나이 제한이 없었다.
- fix: release-reading.js PENDING_NOTICE_MAX_MS(2일): 공식 계열에 그 달 수치가 있으면 카드로, 2일 안이면 '받는 중', 지나면 '11/17 발표분 공식 수치를 받지 못했습니다'.
- violated_rule: 기다림 고지는 최대 나이가 있다(시계 이동 부류)
- prevention: scripts/unit-cases/release-reading.mjs — 발표일 pending, 18일 뒤 missing
- verification/residual: node scripts/ci-esm-core-unit-check.mjs; node scripts/ci-clock-shift-check.mjs
- files: src/domain/macro/release-reading.js, src/domain/briefing/macro-releases.js, src/ui/components/event-briefs.js

## P2861 - v60.86 - 12/4 고용보고서를 일자리만 보고 '급랭 — 경기 침체 경계'로 읽고, 실업률·예상치·그날 금리 반응·다음 일정은 어디에도 없었다 (2026-12-05)

- symptom/reproduction: 매크로 › 발표: "비농업 일자리 증감 -0.6만, '급랭' 구간 — 증시 영향: 긴축이 끝날 수 있어도 이익 걱정이 앞섭니다(경기 침체 경계)" (실업률 4.0%, 예상 4.1%는 없음); 고용 주제 "다음 확인: 발표 일정을 확인하지 못했습니다"; 요약 "다음 발표가 갈림길입니다"; 금리와 환율에 10년 -6bp 연결 없음.
- root_cause: 발표 읽기가 띠(release-zones.js) 하나뿐이라 한 구성요소(일자리)만 판정했고, 장부의 예상치(채널 사실)와 발표일 종가 반응을 읽는 곳이 없었다. 화면마다 다음 일정·고지를 따로 만들었다.
- fix: src/domain/macro/release-reading.js 한 곳이 발표 읽기를 낸다: 구성요소(일자리·실업률, CPI 근원·전체 등)의 발표·예상·직전, 서로 맞춰 본 판정(엇갈림·둔화 확인·띠), 발표일 10년·달러·S&P 500(장부, 없으면 종가), 다음 일정(공식 일정만, 끝나면 그렇다고 말함). 매크로 › 발표 카드·머리, 고용 주제·요약 행, 금리와 환율 확인 줄, 오늘 다리(release-mixed)가 이것을 인용한다.
- violated_rule: 한 사실은 한 주인이 읽고 화면은 인용한다; 판정은 같은 보고서의 구성요소를 함께 본다
- prevention: scripts/unit-cases/release-reading.mjs (12/4 값으로 엇갈림, 예상치 포함, 장부 반응); ci-narrative-bridges-check release-mixed 쌍
- verification/residual: node scripts/ci-esm-core-unit-check.mjs; node scripts/ci-narrative-bridges-check.mjs; 금요일 자료 재생 replay-v6086-fri-y
- files: src/domain/macro/release-reading.js, src/domain/briefing/macro-releases.js, src/ui/components/event-briefs.js, src/ui/components/macro-board.js, src/domain/macro/macro-chapters.js, src/ui/components/macro-chapters.js, src/ui/components/rate-hub.js, src/domain/market/story/bridges.js, scripts/ci-narrative-bridges-check.mjs, scripts/unit-cases/release-reading.mjs

## P2860 - v60.86 - 12/4 고용보고서가 오늘·브리핑에 없음; 브리핑 갈림길 가지가 사실처럼 읽힘 (2026-12-05)

- symptom/reproduction: 12/4 11월 고용보고서(일자리 -0.6만 명, 실업률 4.0% 예상 4.1%, 10년 금리 -0.06%p)가 매크로 › 발표에만 있고 오늘·브리핑 머리에 없음; 브리핑 다음 확인 'FOMC 회의' 아래 '달러 급등 쪽이면 기준금리 인상'이 조건이 아닌 단정처럼 읽힘.
- root_cause: release-reading.js(발표 읽기 주인)를 오늘·브리핑이 읽지 않았고, 오늘의 dayNarrative 호출에 release 다리 입력이 없어 release-mixed 짝이 켜지지 않았다. 갈림길 가지는 시나리오 이름 없이 그려졌다.
- fix: home-face.js paintRelease: 머리 뒤에 release-reading.js를 지연 로드해 bridgesFor('home', { ...input, release })의 release-mixed 짧은 말과 매크로 › 발표 링크('11월 고용 엇갈림 →'). briefing-report.js: 같은 주인을 지연 로드해 해설에 reading.line, 이번 주 금리 문장 옆에 reading.rateLine; 해설은 head-rank가 나눈 머리가 아니라 주인의 원래 문장에서 다시 쓴다. briefing-read.js: 가지를 '시나리오 {이름} 쪽이면 …'으로.
- violated_rule: 한 화면의 읽기는 주인의 문장을 인용하고, 시나리오는 조건으로만 말한다
- prevention: release-mixed 짝은 ci-narrative-bridges-check가 고정; 부팅 묶음은 ci-boot-bundle-budget-check(지연 import라 부팅 세트 변화 없음)
- verification/residual: 금요일 자료 재생(_artifacts/ux-audit-20261202/shots-after/replay-v6086-fri-x): 브리핑 해설 '11월 고용보고서: 일자리 -0.6만 명, 실업률 4.0%(예상 4.1%) — 엇갈림. 발표일 10년 금리 -0.06%p.', 오늘 '11월 고용 엇갈림 →'
- files: src/ui/components/home-face.js, src/ui/components/briefing-report.js, src/ui/components/briefing-read.js

## P2859 - v60.86 - 브리핑 실적 표에 센티넬원 빠짐, '0.0%로 내렸고', 뉴스 제목이 다른 이벤트로 바뀌고 영문 원제가 화면에 (2026-12-05)

- symptom/reproduction: 12/4 브리핑: 실적 표에 유아이패스만, 움직인 것의 센티넬원 행은 결과 없이 '실적'; '12/4까지 5거래일 S&P 500은 0.0%로 내렸고'; 뉴스: 'Nvidia shares slide …' 제목이 '엔비디아 아마존 계약·제휴'로, 원제 영어가 모든 대체 제목 아래 노출; '앤트로픽 암호 보안 계약·제휴' 행.
- root_cause: why-rows.js reportOf가 같은 날 두 브리핑 중 수치 없는 8-K 대기 건을 골랐다(센티넬원 행이 결과 없이 표에서 빼는 행이 됨). weekSaid는 부호로 동사를 골랐다. untranslated-title.js는 제목의 종류와 상관없이 그 회사의 36시간 안 아무 이벤트나 빌렸다. 회사 이벤트만 있는 비상장 연구소가 행이 됐다.
- fix: reportOf는 같은 날이면 수치 있는 브리핑을 고른다; 실적과 반대로 움직이면 '호실적에도 하락'/'부진한 실적에도 상승'. weekSaid는 찍힌 값의 방향(directionOf)으로 '제자리였고'. ledgerEventTitle은 제목이 말하는 이벤트 종류와 같을 때만; 없으면 원장 주제 말('엔비디아 오픈AI 매출 부진 보도')이나 '주가 하락/상승 보도'. 뉴스 카드 원제는 '원문 제목' 접기 안으로. 왜 행은 움직임·실적·24시간 자산만 만든다.
- violated_rule: 화면은 한국어; 숫자와 말은 같은 방향; 행은 자기 이벤트만 말한다
- prevention: ci-day-cause-check 12/4 검사 (3)(10)(11); ci-esm-core-unit 마벨 행 핀
- verification/residual: node scripts/ci-day-cause-check.mjs; node scripts/ci-esm-core-unit-check.mjs
- files: src/domain/market/day/why-rows.js, src/ui/components/briefing-report.js, src/domain/news/untranslated-title.js, src/ui/pages/news.js, src/ui/styles/v2-today.css, scripts/ci-esm-core-unit-check.mjs

## P2858 - v60.86 - 원장 원인 누락·오표기: 비트코인 -14% 원인 없음, 지수에 'AI 업계 소식', 오라클 CDS 미표기 (2026-12-05)

- symptom/reproduction: 12/4 원장에서 비트코인·이더리움 원인 null, S&P 500·나스닥·금리 스프레드에 'AI 업계 소식'이 원인으로 찍힘, 미국 15종목 중 2개만 원인; FOMC가 같은 id(upcoming:us-fed-rate:2026-12-09)로 두 번; @OPENAI 실적 이벤트 2건.
- root_cause: 주제 표(cause-topics.js)에 '암호화폐 보안'·'오픈AI 매출 보도'·'CDS' 주제가 없었고, 일반 주제(AI 업계 소식)가 원인으로 쓰였으며 주제의 방향·발행 시각을 보지 않았다. 그룹·지수는 구성 종목이나 기준 가격의 원인을 물려받지 않았다. 일정 별칭(us-fomc→us-fed-rate)이 같은 날짜를 두 번 넣었다.
- fix: cause-topics.js: crypto-security·ai-revenue·credit-stress(종목 움직임 한정) 추가, 각 주제에 방향과 generic 표시, 방향이 반대거나 일반 주제는 원인 아님, 세션 뒤 보도는 원인 아님(causeDeadline). facts.js inheritCauses: 그룹은 기준 가격·같은 방향 구성 종목 둘 이상의 원인을, 종목은 같은 방향 테마 그룹 원인을, 지수는 같은 방향 순위 움직임의 최다 원인을 via와 함께 물려받는다; context 등급 가격은 원인을 찍지 않는다; scheduleFacts는 id·날짜당 하나. company-events.js: 비상장 연구소(@OPENAI)에 실적 이벤트를 만들지 않는다.
- violated_rule: 원인은 보도가 말한 것만, 방향과 시간에 맞을 때만; 사실 id는 하나
- prevention: ci-day-cause-check 12/4 검사: 비트코인 원인을 링크에서 다시 계산(옛 표는 null), 지수 원인 ai-revenue, ai-industry 원인 0건, buildMarketDay 중복 id 0
- verification/residual: node scripts/ci-day-cause-check.mjs; 재생성 원장 원인 12→15/45, 미국 종목 2→5/15
- files: src/domain/market/day/cause-topics.js, src/domain/market/day/facts.js, src/domain/market/day/company-events.js, src/domain/market/day/day-cause.js

## P2857 - v60.86 - 오늘·브리핑 머리가 그날 무슨 일이 있었는지 말하지 않음 (2026-12-05)

- symptom/reproduction: 12/4 오늘 머리 '하락이 주도주에 몰린 날입니다.', 브리핑 '12/4 미국 정규장은 S&P 500 기준 하락이었습니다.'; 오늘 왜 줄 '아마존 계약·실적·제품이 그날 큰 움직임의 이유였습니다.'
- root_cause: 머리는 세션 모양(session-read.js)만 읽고 원장의 lead 그룹과 크기 말을 읽지 않았다. 왜 줄은 행 순서대로 이유 단어를 이어 붙여 가장 큰 원인을 고르지 않았다.
- fix: day-narrative.js headOf: 원장의 lead 테마 그룹(지수 원인을 공유하는 것, 원인의 그룹 먼저)과 S&P 500을 원장 등급의 크기 말(move-size.js moveVerb)로 한 문장, 45자 이내 — 'AI 인프라·반도체가 급락하며 S&P 500도 내린 날입니다.' lead 그룹이 없으면 세션 모양을 유지. why/kinds는 이유 묶음을 원장 중요도 합으로 정렬해 가장 큰 원인을 먼저 말한다. 브리핑 머리는 head를 먼저, 그다음 why.
- violated_rule: 머리는 시장을 해석한다(무엇이 일어났고 왜): 크기 말은 계산된 값일 때만
- prevention: ci-day-cause-check 12/4 검사가 머리 문장·45자·왜 줄 첫 원인을 고정한다
- verification/residual: node scripts/ci-day-cause-check.mjs — v60.86 why of the 12/4 session (7)
- files: src/domain/market/story/day-narrative.js, src/ui/components/briefing-report.js, scripts/ci-day-cause-check.mjs

## P2856 - v60.86 - 엔비디아 -7.8%의 이유가 일곱 화면에서 '아마존 계약·제휴'로 나옴 (2026-12-05)

- symptom/reproduction: 12/4 오늘 왜·브리핑 움직인 것·뉴스 사건·종목 머리·차트 분석·테마 상세·포트폴리오가 엔비디아 -7.8%를 텔레그램 두 건이 전한 아마존 계약(company-event:NVDA:deal:AMZN:2026-12-04)으로 설명함. 같은 날 반도체가 함께 급락했고 그 원인 보도(오픈AI 매출 부진)가 원장에 있었음.
- root_cause: 움직임의 이유를 정하는 주인이 없었다. why-rows.js는 회사 이벤트를 순서대로 골라 방향(상승 쪽 계약이 하락의 이유)도 시간도 보지 않았고, 종목 머리(stock-read-lead.js)는 그 행을 다시 읽었으며 한국 종목도 날짜가 같으면 미국 세션 행을 읽었다. 그룹이 같은 방향으로 크게 움직인 날 그룹과 그 원인을 이유로 삼는 규칙이 없었다.
- fix: src/domain/market/day/move-reason.js를 이유의 한 주인으로 둔다: 자기 실적이 먼저, 같은 방향 그룹 움직임이 있으면 그룹과 그 원장 원인(자기 보도 원인이 그룹과 다르고 움직임이 그룹 이상일 때만 자기 원인), 그룹이 없으면 자기 보도 원인, 그다음 방향이 맞는 회사 이벤트, 없으면 이유 없음. 방향이 반대인 이벤트는 같은 날 소식(외 n건)으로만 남는다. why-rows.js·stock-read-lead.js(종목 머리·포트폴리오)·theme-read.js·themes/detail.js·stock-chart.js가 이 주인을 읽는다. 한국 종목은 원장의 한국 세션만 읽고 코스피가 같은 쪽으로 3% 넘게 움직였으면 '뚜렷한 개별 소식 없이 코스피와 함께'라고 쓴다.
- violated_rule: 원인은 자료이고 추측이 아니다(DESIGN §6.1-3): 이유는 움직임의 방향과 시간에 맞아야 한다
- prevention: ci-day-cause-check '12/4 session' 검사가 실제 12/4 원장 조각(scripts/fixtures/day-why-20261204)으로 NVDA·AVGO·AMD·MU 이유가 그룹 원인이고 아마존 계약이 아님, ORCL 자기 원인, 삼성전자가 미국 원인을 빌리지 않음을 확인한다
- verification/residual: node scripts/ci-day-cause-check.mjs — v60.86 why of the 12/4 session
- files: src/domain/market/day/move-reason.js, src/domain/market/day/why-rows.js, src/domain/entity/stock-read-lead.js, src/domain/themes/theme-read.js, src/ui/pages/themes/detail.js, src/ui/components/stock-chart.js, src/ui/components/portfolio-move-cause.js, scripts/ci-day-cause-check.mjs, scripts/fixtures/day-why-20261204/market-day.json

## P2855 - v60.86 - 종목 머리가 0.0%로 찍힌 움직임을 '내렸습니다'로 말함 (2026-12-05)

- symptom/reproduction: SPY 12/2 -0.03%: 머리 '12/2 0.0% 내렸습니다.'
- root_cause: stock-read-lead.js DIRECTION이 원래 값의 부호로 방향을 정했고, 숫자는 한 자리로 0.0%로 찍혀 말과 숫자가 어긋났다.
- fix: DIRECTION이 찍히는 값(한 자리 반올림)으로 방향을 정해 0.0%는 '보합이었습니다'가 된다.
- violated_rule: 말과 숫자는 같은 값을 말한다(찍힌 부호 규칙)
- prevention: scripts/unit-cases/stock-face-heads.mjs의 보합 사례
- verification/residual: node scripts/ci-esm-core-unit-check.mjs
- files: src/domain/entity/stock-read-lead.js, scripts/unit-cases/stock-face-heads.mjs

## P2854 - v60.86 - 종목 이름 아래 한 줄이 무엇을 하는 회사인지 말하지 못함('데이터센터 사업') (2026-12-05)

- symptom/reproduction: NVDA 이름 아래 '데이터센터 사업' — 데이터센터를 운영하는 회사로 읽힐 수 있다.
- root_cause: storyIdentityLine이 사업부 이름만 썼고, 업종을 말하는 단어가 없었다.
- fix: storyIdentityLine(story, kind)이 '{업종 한 단어} · {주요 사업부 1~2개}'(24자 이하, 넘으면 둘째 사업부 그다음 업종 단어가 빠짐)를 만든다. 업종 단어는 종목의 첫 테마 이름(primary-theme.js), 없으면 섹터; 사업부가 이미 그 단어를 담으면 반복하지 않는다. ETF는 종류를 쓴다.
- violated_rule: DESIGN §4: 종목 첫 화면은 무엇을 하는 회사인지 말한다
- prevention: scripts/unit-cases/stock-face-heads.mjs 정체 한 줄 사례, ci-screen-tasks-browser-check NVDA 과제
- verification/residual: node scripts/ci-esm-core-unit-check.mjs; node scripts/ci-screen-tasks-browser-check.mjs
- files: src/domain/entity/company-story.js, src/ui/pages/entity.js, scripts/unit-cases/stock-face-heads.mjs

## P2853 - v60.86 - 헤드리스 T759·T859가 12/4 고용보고서 다음 날부터 실패 (2026-12-05)

- symptom/reproduction: ci-headless-tests 702/704: G080 T759, T859 — us-nfp=null(dow=NaN).
- root_cause: 두 테스트가 벽시계로 NFP 다음 발표일이 금요일이기를 요구했다. 일정 자료(손으로 둔 표와 FRED 산출물 모두)는 2026-12-04가 마지막 날짜이고, 앱은 설계대로(aio-core.js: 기계적 월 넘김 금지) 그 뒤를 nextRelease=null, scheduleState 'unavailable-expired'로 둔다. T759는 그 만료 상태를 허용한다면서 금요일 조건이 null을 실패로 만들어, 해마다 마지막 발표 다음 날부터 로컬과 push CI 모두에서 깨지는 시계 폭탄이었다.
- fix: T759는 요일을 일정이 덮는 고정 시계(2026-11-20 → 12/4)로 판정하고, 벽시계에서는 금요일이거나 명시적 만료면 통과한다. T859는 nextRelease가 없는 행을 만료 상태일 때만 받아들인다.
- violated_rule: 검사의 판정은 실행 날짜에 따라 바뀌지 않는다(시계 이동 검사 부류)
- prevention: T759의 고정 시계 판정; 만료 상태는 따로 확인
- verification/residual: node scripts/ci-headless-tests.mjs (벽시계, 고정 자료 덮개 모두)
- files: js/aio-tests.js

## P2852 - v60.86 - 뉴스 › 전체 뉴스 폰 화면의 블록이 8개(한도 7) (2026-12-05)

- symptom/reproduction: --live-data market-news-feed phone: top-level blocks <= 7, measured 8 — 지역·주제·종목·키워드 거르기 줄이 각각 블록으로 셈됨.
- root_cause: 폰에서 세 거르기 줄이 세로로 쌓인 44px 칩 줄 세 개였고, 묶는 요소 없이 패널의 자식으로 놓여 하나의 거르기 조작이 세 블록이 되었다.
- fix: index.html이 세 줄을 .news-feed-filters 하나로 묶고, 폰(743px 이하)에서는 그 묶음이 라벨과 칩을 한 흐름으로 감싸 이어 쓰는 조작 하나가 된다(v2-today.css). 가로 스크롤은 없다.
- violated_rule: DESIGN §1 블록 한도 7; rebuilt 상태는 라이브 자료에서도 한도를 지킨다
- prevention: ci-screen-structure-check --live-data 블록 한도
- verification/residual: node scripts/ci-screen-structure-check.mjs --live-data
- files: index.html, src/ui/styles/v2-today.css

## P2851 - v60.86 - 시장 상태 › 한국 머리가 연속·고비 수준이 없는 날 숫자 띠가 됨 (2026-12-05)

- symptom/reproduction: --live-data signal-korea: headline numbers <= 2, measured 4 — 머리가 '12/4 마감, 코스피 5,241.55 (-5.0%, 5거래일 +6.6%)'.
- root_cause: koreaRunSaid는 연속 2거래일 이상이거나 고비 수준을 넘은 날만 문장을 내고, 그 밖의 날(12/4: 5일 오른 뒤 -5.0%)은 렌더러가 지수 숫자 띠를 머리에 썼다. 문장 소유자에 그날의 평문 문장이 없었다.
- fix: korea-session-link.js koreaQuietSaid가 코스피 방향(3% 이상이면 '크게'), 코스닥의 방향과 더 크게 움직인 쪽을 숫자 없는 한 문장으로 말하고, koreaSessionHead가 연속·고비 문장이 없을 때 그것을 쓴다. market-regime.js는 koreaSessionHead를 읽고, 숫자는 아래 지수 카드의 것이다.
- violated_rule: DESIGN §6.1-1: 머리는 규칙 문장 하나, 숫자 둘 이하; rebuilt 상태는 고정 자료와 라이브 자료 모두에서 한도를 지킨다
- prevention: scripts/unit-cases/korea-session-head.mjs(이전 코드에서 실패) 와 ci-screen-structure-check --live-data
- verification/residual: node scripts/ci-esm-core-unit-check.mjs; node scripts/ci-screen-structure-check.mjs --live-data
- files: src/domain/market/korea/korea-session-link.js, src/ui/components/market-regime.js, scripts/unit-cases/korea-session-head.mjs

## P2850 - v60.86 - 종목 쟁점과 전망·사업 보기에서 오늘 머리의 이유 문장이 사라짐 (2026-12-05)

- symptom/reproduction: 머리 첫 문장을 45자 이하로 나눈 뒤 쟁점과 전망·사업 보기에는 '12/2 -0.1% 내렸습니다.'만 남고, 같은 종목들·지수와 견준 이유 문장(lede)이 보이지 않음.
- root_cause: page-views.css가 개요 밖의 보기에서 #ticker-hero-read의 [data-headline] 아닌 자식을 모두 숨겨, head-rank.js가 만든 lede도 함께 숨겨졌다.
- fix: 숨김 선택자에서 [data-head-lede]를 뺐다: 머리 문장과 그 lede는 모든 보기에서 같은 순위로 보이고, 나머지 오늘의 이유 줄은 개요의 것이다.
- violated_rule: DESIGN §6.1-1: 머리는 결론 한 문장과 그 이유(lede)가 함께 선다
- prevention: ci-screen-structure-check 고정 자료 비율 기준선(ticker 보기의 첫 화면)
- verification/residual: node scripts/ci-screen-structure-check.mjs (고정 자료)
- files: src/ui/styles/page-views.css

## P2849 - v60.86 - 화면 첫 머리 문장이 45자를 넘어 한눈에 읽히지 않음(58개 머리) (2026-12-05)

- symptom/reproduction: 고정 자료 face-words: 오늘의 이야기 82자, 차트 지수 83자, 차트 분석 82자, 종목 머리 56~58자, 발표 66자, 스크리너 순위 58자 등 머리 첫 문장 58곳이 45자를 넘음.
- root_cause: 문장 소유자들이 이유·숫자를 결론과 한 문장에 이어 붙였고(…해, …라), 머리 길이를 재는 규칙이 없었다.
- fix: src/domain/content/head-sentence.js(HEAD_MAX_CHARS 45, fitsHead)를 두고, 각 소유자가 결론을 첫 문장으로, 이유와 숫자를 다음 문장(머리 아래 lede)으로 나눴다: stock-read-lead, macro-crossroads, korea-session-link, story/bridges, market-charts, stock-chart, macro-board, company-overview, themes/sectors, sector-map, theme-strength, ai-chain-flow, themes/detail, portfolio, event-aftermath, preset-lessons, screener-validation. scripts/lib/screen-structure.mjs faceWordFailures에 규칙 e-head-length(머리 첫 문장 45자 이하)를 더했다.
- violated_rule: DESIGN §6.1-1: 머리 첫 문장은 한눈에 읽는 결론, 이유와 숫자는 lede
- prevention: ci-screen-structure-check --face-words e-head-length(고친 전 코드에서 58건 실패)와 unit-cases/screen-structure.mjs의 실패 사례
- verification/residual: node scripts/ci-screen-structure-check.mjs --face-words (고정 자료)
- files: src/domain/content/head-sentence.js, scripts/lib/screen-structure.mjs, scripts/ci-screen-structure-check.mjs, scripts/unit-cases/screen-structure.mjs, src/domain/entity/stock-read-lead.js, src/domain/scenarios/macro-crossroads.js, src/domain/market/korea/korea-session-link.js, src/domain/market/story/bridges.js, src/domain/technical/market-charts.js, src/ui/components/stock-chart.js, src/ui/components/macro-board.js, src/domain/entity/company-overview.js, src/ui/pages/themes/sectors.js, src/ui/components/sector-map.js, src/ui/components/theme-strength.js, src/ui/components/ai-chain-flow.js, src/ui/pages/themes/detail.js, src/ui/pages/portfolio.js, src/domain/briefing/event-aftermath.js, src/domain/screener/preset-lessons.js, src/ui/components/screener-validation.js

## P2848 - v60.86 - 로컬 브라우저 게이트에서 screener.rankingEpoch가 UNAVAILABLE(순위 742/1,157) (2026-12-05)

- symptom/reproduction: browser-page-market-epoch·screener-auto-refresh: screener.rankingEpoch UNAVAILABLE — ranked 742 of 1157 < 926.
- root_cause: 두 게이트가 페이지 시계를 작업 트리 public-data/screener.json(12/4)에서 정했는데, 서버는 AIO_BROWSER_DATA_ROOT 고정 자료(12/2)를 내보냈다. 12/4 시계에서는 한국 팩터가 오래돼 한국 순위가 빠지고 미국 742개만 남았다. 같은 자료를 같은 시계로 읽으면 1,057개가 순위에 든다. CI는 고정 자료를 public-data 위에 설치해 둘이 같아 초록이고, 라이브(origin/main 12/5 자료)도 1,057개로 빨강이 아니다. 화면 코드·유니버스 문제는 아니다.
- fix: scripts/lib/browser-gate.mjs servedDataPath가 서버가 실제로 내보내는 파일(고정 자료 덮개가 있으면 그것)을 돌려주고, 시계·기준을 자료에서 읽는 게이트 다섯 곳(page-market-epoch, screener-auto-refresh, screener-ai-conditions, out-of-universe-ticker, masters)이 그것을 읽는다.
- violated_rule: 게이트의 시계와 기대값은 서버가 내보내는 같은 자료에서 읽는다
- prevention: servedDataPath 한 곳에서 자료 경로를 정한다
- verification/residual: AIO_BROWSER_DATA_ROOT 고정 자료로 node scripts/ci-page-market-epoch-browser-check.mjs, node scripts/ci-screener-auto-refresh-browser-check.mjs; 덮개 없이 같은 두 게이트
- files: scripts/lib/browser-gate.mjs, scripts/ci-page-market-epoch-browser-check.mjs, scripts/ci-screener-auto-refresh-browser-check.mjs, scripts/ci-screener-ai-conditions-browser-check.mjs, scripts/ci-out-of-universe-ticker-browser-check.mjs, scripts/ci-masters-browser-check.mjs

## P2847 - v60.86 - 테마 시나리오 머리가 390px에서 길고 1개월 수익률·주도 단계를 말하지 않음 (2026-12-05)

- symptom/reproduction: browser-theme-screener-review: #theme-playbook .xr-lead가 390px에서 3줄을 넘고 '1개월 수익률'과 '주도 단계'를 이름으로 말하지 않음.
- root_cause: theme-playbook-view.js가 시나리오 연결 문장 전체를 머리에 두어 시나리오 설명이 첫 줄을 차지했고, 테마 수익률과 단계를 잇는 문장은 아래 본문에만 있었다.
- fix: 머리는 시나리오 연결의 첫 문장과, 1개월 수익률 1위 미국 테마가 주도 단계인지 한 문장(stageReturnLine)으로 둔다. 나머지 시나리오 문장은 지도 쪽 읽기의 앞에 놓고, 회전 읽기는 머리와 같은 문장을 거른다.
- violated_rule: DESIGN §6.1-1: 머리는 결론 한두 문장, 390px 세 줄 이내
- prevention: ci-theme-screener-review-check의 390px 머리 줄 수·용어 검사
- verification/residual: node scripts/ci-theme-screener-review-check.mjs
- files: src/ui/components/theme-playbook-view.js

## P2846 - v60.86 - 종목 개요 첫 화면(390px)에 무엇을 하는 회사인지가 없음 (2026-12-05)

- symptom/reproduction: browser-screen-tasks: NVDA 개요 첫 화면에 'GPU|데이터센터'가 보이지 않음 — 회사 설명 줄(ticker-hero-line)이 숨겨져 있었다.
- root_cause: 회사 한 줄 설명이 차트 아래 자리에 있어 첫 화면 밖이었고, 개요에서는 숨겨 두었다. 이름 아래에 사업을 말하는 소유자가 없었다.
- fix: company-story.js storyIdentityLine이 사업부 매출 비중(segmentFaceName)에서 24자 이하의 한 줄('데이터센터·게이밍 사업' 꼴)을 만들고, entity.js가 이름 아래 ticker-hero-line에 쓴다; 사업부가 없으면 ETF 종류나 업종으로 대신한다. index.html은 그 줄을 이름 묶음 안으로 옮겼다.
- violated_rule: DESIGN §4: 종목 첫 화면은 이름·무엇을 하는 회사인지·가격·머리 순
- prevention: ci-screen-tasks-browser-check의 NVDA 개요 과제(390px 첫 화면에 GPU|데이터센터)
- verification/residual: node scripts/ci-screen-tasks-browser-check.mjs
- files: src/domain/entity/company-story.js, src/ui/pages/entity.js, index.html

## P2845 - v60.86 - 오늘 첫 6.5초의 지연 JS가 다시 예산을 넘음(536,718 > 535,000바이트) (2026-12-05)

- symptom/reproduction: browser-boot: post-boot lazy JS 536718 bytes in 6500 ms > budget 535000.
- root_cause: 오늘의 시장 국면(market-regime.js)이 시나리오 갈림길 화면 모듈(macro-crossroads.js)을 정적으로 가져와, 첫 화면 아래 깊이 칸에서만 그리는 갈림길 렌더러와 그 의존이 오늘 청크에 실렸다. 다른 화면 8곳도 같은 모듈에서 내비게이션 함수만 읽고 있었다.
- fix: 갈림길 이동·시나리오 갱신 함수(crossroadsForRoot, refreshScenarioArtifacts, showCrossroadsSection, openCrossroadsBranch)를 src/ui/components/scenario-nav.js로 옮기고, 읽는 쪽은 그 모듈을 가져온다. market-regime.js는 갈림길 렌더러를 깊이 칸을 그릴 때 동적 import로 부른다. 쓰지 않는 face-terms.js의 섹터 정규식 두 개를 지웠다.
- violated_rule: 부팅 뒤 지연 JS 예산(ci-boot-interaction-check, 535,000바이트)을 올리지 않고 지킨다
- prevention: ci-boot-interaction-check 예산은 그대로; 내비게이션 함수는 화면 렌더러와 다른 모듈이라 다음 화면이 렌더러를 끌어오지 않는다
- verification/residual: node scripts/ci-boot-interaction-check.mjs (고정 자료) — 495,003바이트
- files: src/ui/components/scenario-nav.js, src/ui/components/macro-crossroads.js, src/ui/components/market-regime.js, src/domain/content/face-terms.js, src/ui/components/ai-answer-visuals.js, src/ui/components/briefing-read.js, src/ui/components/macro-board.js, src/ui/components/market-guide.js, src/ui/components/market-narratives.js, src/ui/components/theme-playbook-view.js, src/ui/pages/news.js

## P2844 - v60.86 - 재무 화면이 회사를 열어도 '종목 선택 전'으로 남음 (2026-12-05)

- symptom/reproduction: browser-architecture: 재무 라우트 상태가 unselected; 범위 밖 종목(UFPT) 재무 공시 상태가 공시를 읽지 못함.
- root_cause: fundamentalSearch 선택 전달을 첫 호출 때 import하도록 바꿔, import가 끝나기 전 재무 라우트가 선택 없는 상태로 그려졌다.
- fix: legacy-screen-bridges.js가 createFundamentalSearch를 정적으로 읽어 설치 때 바로 둔다(몇 줄짜리 전달이라 같은 작업 안에서 선택을 알린다).
- violated_rule: 선택 전달은 같은 작업 안에서 끝난다(라우트가 열린 회사를 그리기 전에)
- prevention: ci-architecture-browser-check 재무 라우트 수명주기
- verification/residual: node scripts/qa-runner.mjs run browser-architecture browser-out-of-universe-ticker (고정 자료)
- files: src/app/legacy-screen-bridges.js

## P2843 - v60.86 - 오늘 첫 6.5초의 지연 JS가 예산을 넘음(565,125 > 535,000바이트) (2026-12-05)

- symptom/reproduction: browser-boot: post-boot lazy JS 565125 bytes in 6500 ms > budget 535000; 이번 배치 전 528,181바이트.
- root_cause: market-story.js가 낙폭·반등 문장(fallDepthSaid, reboundTieSaid)을 차트 엔진 market-charts.js에서 가져와, 오늘 청크가 차트 엔진 전체를 끌어왔다.
- fix: 두 문장 함수를 src/domain/market/story/fall-rebound-said.js로 옮기고 market-story.js는 그 모듈을 읽는다; market-charts.js는 같은 이름을 다시 내보내 기존 호출은 그대로다.
- violated_rule: 부팅 뒤 지연 JS 예산(ci-boot-interaction-check, 535,000바이트)을 올리지 않고 지킨다
- prevention: ci-boot-interaction-check 예산은 그대로; 청크 입력을 예산 실패 메시지가 이름으로 보여 준다
- verification/residual: node scripts/qa-runner.mjs run browser-boot (고정 자료)
- files: src/domain/market/story/fall-rebound-said.js, src/domain/technical/market-charts.js, src/ui/components/market-story.js

## P2842 - v60.86 - 지수가 1% 안에서 움직인 날 오늘 머리가 규칙 문장 대신 숫자 나열이 됨 (2026-12-05)

- symptom/reproduction: 실제 자료(12/3 세션: 반도체 +3.9%, 나스닥 100 +0.9%, S&P 500 +0.1%, 동일가중 +0.1%)에서 오늘의 머리가 '12/3 반도체(SOX) +3.9%, 나스닥 100 +0.9%, S&P 500 +0.1%, 동일가중 +0.1%.'였다 — 머리 숫자 4개, 숫자 셋 넘는 문장 1개(화면 구조 검사 --live-data).
- root_cause: 세션 모양 규칙(session-read.js shapeOf)은 나스닥 100이 1% 넘게 움직였거나 반도체와 동일가중이 갈린 날에만 문장을 둔다. 조용한 날과 반도체만 움직인 날에는 shape가 비어 오늘·브리핑 머리가 숫자 줄로 대신 채워졌다. 고정 자료의 날은 모양이 있는 날이라 검사가 이 경우를 보지 못했다.
- fix: session-read.js quietSaid: 모양이 없는 날의 머리 문장('반도체가 앞서 올랐고, 지수는 1% 안에서 움직인 날입니다.' / '뚜렷한 방향 없이 지수는 1% 안에서 움직인 날입니다.'). 숫자 줄(moves)과 shapeKey는 그대로라 다리 문장은 읽는 것이 없다.
- violated_rule: 머리는 규칙 문장이다(DESIGN §6.2 (c)) — 모든 날의 모양에 대해
- prevention: ci-market-story-check에 조용한 날·반도체만 움직인 날 머리 단정; 화면 구조 검사에 --live-data(고정 자료와 실제 자료 둘 다에서 rebuilt 한도)
- verification/residual: node scripts/ci-market-story-check.mjs; node scripts/ci-screen-structure-check.mjs --live-data --routes home
- files: src/domain/market/story/session-read.js, scripts/ci-market-story-check.mjs, scripts/ci-screen-structure-check.mjs

## P2841 - v60.85 - 버전 올림이 발행 데이터에 버전을 써 병합 충돌을 만듦 (2026-12-04)

- symptom/reproduction: 병렬 브랜치 병합 때마다 public-data/operations-status.json에서 충돌이 났고 해소 스크립트 다섯 개가 필요했다.
- root_cause: bump-version이 생산자 산출물인 operations-status.json에 앱 버전을 써넣었다.
- fix: 그 기록과 --align-generated, align-generated-version.mjs, post-merge-align.mjs, resolve-generated-conflicts.mjs, resolve-data-manifest-merge.mjs, ci-generated-conflict-fixture.mjs를 지웠다. 중복 핀 드리프트 경보(ci-browser-data-pin-drift-check)도 지웠다. 생산자·계약의 appRevision 제거는 전체 push CI 통과 뒤 2단계.
- violated_rule: public-data/는 생산자만 쓴다
- prevention: 약함: bump-version이 public-data에 쓰지 않음을 단정하는 게이트는 없다. 지운 스크립트는 ci-qa-pipeline-contract-check의 도달성 검사로만 확인된다.
- verification/residual: node scripts/ci-qa-pipeline-contract-check.mjs
- files: scripts/bump-version.mjs, scripts/post-merge-align.mjs, scripts/resolve-data-manifest-merge.mjs, scripts/ci-generated-conflict-fixture.mjs, scripts/ci-browser-data-pin-drift-check.mjs

## P2840 - v60.85 - 다음 실적일이 화면마다 다르게 나옴 (2026-12-04)

- symptom/reproduction: 재무 공시, 종목 머리, 보유 종목 신호, AI 답이 다음 실적일을 각자 찾아 서로 다른 날짜나 지난 날짜를 보였다.
- root_cause: 다음 실적을 찾는 코드가 네 곳에 복사되어 있었다.
- fix: earnings-schedule.js nextEarningsFor 하나로 모으고 모두 그것을 읽는다. 시각이 지난 보고는 대기 상태로 읽는다.
- violated_rule: 한 사실은 한 곳에서 정한다
- prevention: ci-esm-core-unit-check가 네 소비자가 같은 찾기 함수의 결과를 쓰는지 본다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs
- files: src/domain/fundamental/earnings-schedule.js, scripts/ci-esm-core-unit-check.mjs

## P2839 - v60.85 - 실적 표의 단위 캡션을 읽지 못해 인용 수치가 거부되거나 틀림 (2026-12-04)

- symptom/reproduction: 12/1 Marvell 실적에서 "단위: 백만 달러" 캡션이 있는 결과 표의 값이 원 단위로 읽혀 인용 확인이 실패했고, 성장률 칸이 값으로 섞였다.
- root_cause: 인용 확인이 표 캡션의 배율을 보지 않았고, 표가 인쇄한 퍼센트와 다시 계산한 퍼센트를 구별하지 않았다.
- fix: fetch-event-briefs.mjs 인용 확인이 표 캡션 배율을 적용하고, 표가 인쇄했거나 다시 계산한 퍼센트는 인정하며 진짜 거부는 유지한다.
- violated_rule: 수치는 원천이 밝힌 단위로 읽는다
- prevention: ci-event-briefs-check가 캡션 배율·퍼센트 인정·거부 유지를 본다.
- verification/residual: node scripts/ci-event-briefs-check.mjs
- files: scripts/fetch-event-briefs.mjs, src/domain/briefing/event-briefs.js, scripts/ci-event-briefs-check.mjs

## P2838 - v60.85 - 한국장 마감 뒤 원화 시세가 그 세션의 원인 후보로 나옴 (2026-12-04)

- symptom/reproduction: 12/1 오늘 › 한국 원인 후보가 21:51 KST 원/달러 시세를 그날 한국 세션의 원인으로 썼다.
- root_cause: 원화 연결 문장이 시세 관측 시각과 한국장 마감 시각을 비교하지 않았다.
- fix: 한국장 마감 뒤 원화 관측은 그 세션의 원인으로 쓰지 않고, 한국 쪽 방향 × 원화 방향 × 크기마다 참인 문장을 쓴다.
- violated_rule: 원인은 결과보다 먼저 관측된다
- prevention: ci-market-session-contract-check가 모든 조합의 문장과 마감 뒤 관측을 본다.
- verification/residual: node scripts/ci-market-session-contract-check.mjs
- files: src/domain/market/session/session-bridge.js, scripts/ci-market-session-contract-check.mjs

## P2837 - v60.85 - VIX가 내린 주가 하락을 위험 회피로 판정 (2026-12-04)

- symptom/reproduction: 12/2 S&P 500 20세션 -2.2%에 VIX가 내렸는데 위험 회피 분기로 판정했다.
- root_cause: 위험 회피 분기가 주가 하락만 보고 변동성 방향을 보지 않았다.
- fix: 위험 회피는 자기 부호(VIX 상승)를 요구하고, VIX 상승과 금 하락이 겹치면 안전자산 이탈로 읽는다.
- violated_rule: 판정은 그 판정의 정의에 있는 모든 조건을 본다
- prevention: ci-scenario-guidance-fixture가 VIX 하락 주가 하락과 VIX 상승·금 하락 경우를 본다.
- verification/residual: node scripts/ci-scenario-guidance-fixture.mjs
- files: src/domain/macro/cross-asset-breaks.js, src/domain/macro/cross-asset-relations.js, scripts/ci-scenario-guidance-fixture.mjs

## P2836 - v60.85 - 매크로 금리 2년물 변화가 금리와 환율 화면과 다름 (2026-12-04)

- symptom/reproduction: 매크로 › 금리가 2년 +8bp(10/29→11/27, 실질금리 자르기)를, 금리와 환율은 +18bp(10/30→11/30)를 보였다.
- root_cause: 2년물이 10년물 분해의 공통 자르기 날짜를 따라갔다.
- fix: 10년 분해만 자르기를 공유하고 2년물은 자기 마지막 날짜와 곡선의 20세션 변화를 읽는다.
- violated_rule: 한 대상의 한 기간 변화는 한 곳에서 정한다
- prevention: unit-cases/macro-chapters.mjs가 2년 막대와 curveDynamics shortBp, 행의 날짜를 본다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs
- files: src/domain/macro/macro-chapters.js, scripts/unit-cases/macro-chapters.mjs

## P2835 - v60.85 - 매크로 주제 탭 줄이 폰에서 가로로 넘침 (2026-12-04)

- symptom/reproduction: 매크로 › 주제별 위의 주제 칩 탭 줄이 폰에서 가로로 넘쳤다(DESIGN §1.8).
- root_cause: 주제 선택이 가로 탭 줄 하나에 모든 주제를 늘어놓았다.
- fix: 탭 줄을 없애고 요약 행이 주제를 열며, 주제 안에서 이전/다음과 n/N 위치로 이동한다. 머리는 "매크로 요인 n개 중 부담 m개"를 센다.
- violated_rule: 화면 안 탐색은 두 층까지, 폰 가로 넘침 0
- prevention: unit-cases/macro-chapters.mjs가 탭 줄이 없고 주제 카드 하나만 보이며 다시 그려도 고른 주제가 유지되는지 본다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs
- files: src/ui/components/macro-chapters.js, scripts/unit-cases/macro-chapters.mjs

## P2834 - v60.85 - 뉴스 필터가 주요·속보 목록까지 숨김 (2026-12-04)

- symptom/reproduction: 전체 뉴스에서 지역·검색 필터를 고르면 주요 뉴스와 속보 목록에서도 중요한 기사가 사라졌다.
- root_cause: 필터가 08:00 이후 목록을 읽는 곳에서 한 번 적용되어 주요·속보 풀이 걸러진 목록을 받았다.
- fix: 필터 패널은 전체 뉴스에만 속하고 주요·속보는 08:00 이후 전체 창을 읽는다. 속보는 필터 적용을 말하지 않는다.
- violated_rule: 독자의 선택은 그 선택이 속한 목록에만 적용된다
- prevention: unit-cases/reader-choices.mjs가 news.js 소스에서 걸러지지 않은 목록 읽기와 속보 호출을 본다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs
- files: src/ui/pages/news.js, scripts/unit-cases/reader-choices.mjs

## P2833 - v60.85 - 용어 표시가 숫자와 단위를 갈라 놓음 (2026-12-04)

- symptom/reproduction: 12/3 재연에서 포트폴리오 오늘 변화의 "1.2%p"가 "%p"만 밑줄로 표시되어 숫자와 떨어졌고, 폰의 넓은 탭 영역이 숫자를 덮었다. 머리 문장 안의 용어도 표시되었다.
- root_cause: markTerms가 용어 문자열만 잘라 표시했고, 머리 문장 클래스는 건너뛰기 목록에 없었다.
- fix: 단위 용어가 숫자에 붙어 있으면 숫자까지 함께 표시하고, 머리 문장(.home-headline, .opening-line, .br-hero, .source-headline)은 표시하지 않는다.
- violated_rule: 숫자와 단위는 한 덩어리로 읽힌다
- prevention: 게이트 없음: term-marks.js의 숫자+단위 표시와 머리 문장 건너뛰기를 단정하는 케이스가 아직 없다(추가 필요).
- verification/residual: NONE — no gate asserts it yet
- files: src/ui/components/term-marks.js

## P2832 - v60.85 - 번역되지 않은 영어 제목·수치 수식어가 얼굴에 나옴 (2026-12-04)

- symptom/reproduction: 오늘·뉴스에 영어 제목이 그대로, 실적 가이던스 값에 "+/- 5%" 같은 영어 수식어가 그대로 나왔다.
- root_cause: 두 생산자(fetch-data, build-market-day)가 번역 판정을 따로 했고 실패 표시(titleKoFailed)가 일관되지 않았다. 발표 값의 수식어는 번역 대상이 아니었다.
- fix: market-narrative.mjs judgeKoreanTitle 하나로 판정하고 두 생산자가 그 결과로 titleKoFailed를 표시한다. 발표 값의 수치 수식어를 한국어(±, 이상, 이하)로 바꾼다.
- violated_rule: 얼굴의 글은 한국어다
- prevention: ci-headline-translation-check가 판정 규칙과 두 생산자의 사용을, ci-event-briefs-check가 발표 값의 영어 수식어 0건을 본다.
- verification/residual: node scripts/ci-headline-translation-check.mjs; node scripts/ci-event-briefs-check.mjs
- files: scripts/producer/market-narrative.mjs, scripts/fetch-data.mjs, scripts/build-market-day.mjs, src/domain/briefing/reaction-read.js

## P2831 - v60.85 - 같은 대상이 화면마다 다른 이름으로 나옴(ETF 값에 지수 이름) (2026-12-04)

- symptom/reproduction: SOXX 값이 "반도체(SOXX)"로, 나스닥 100이 "나스닥100"으로, 매크로 요인 수가 "6요인"으로 화면마다 달리 쓰였다.
- root_cause: 이름표가 화면 코드마다 문자열로 흩어져 있었다.
- fix: src/domain/content/display-names.js 한 곳에 지수·ETF·판정 이름과 금지 표기를 두고 화면은 그것만 쓴다.
- violated_rule: 같은 대상은 한 이름·한 값
- prevention: ci-display-names-check가 src 문자열의 금지 표기를 규칙별 기준선 ratchet으로 센다. 렌더 측은 ci-screen-structure-check의 names 측정.
- verification/residual: node scripts/ci-display-names-check.mjs; node scripts/ci-data-audit-contract-check.mjs
- files: src/domain/content/display-names.js, src/domain/market/regime/leadership-verdict.js, src/domain/market/breadth/breadth-markers.js, scripts/ci-display-names-check.mjs, scripts/display-names-baseline.json

## P2830 - v60.85 - 화면마다 블록이 많고 탐색 층이 깊어 질문 하나에 답이 흩어짐 (2026-12-04)

- symptom/reproduction: 12/2 감사(_artifacts/ux-audit-20261202)에서 오늘·브리핑·시장 상태·종목 등 화면 최상위 블록이 7개를 넘고, 앵커 칩 줄과 폰 가로 넘침이 있었다.
- root_cause: 화면이 기능 추가 순서대로 블록을 쌓아 "블록 하나 = 질문 하나" 구조가 없었다.
- fix: DESIGN.md §4에 따라 화면별 블록을 다시 짰다(오늘 7블록, 시장 상태 판정·반등 블록, 종목 개요 쟁점·사업·재무, 재무 공시 순서와 방법 폴드 하나). 대체된 블록·CSS는 지웠다.
- violated_rule: 블록 하나는 질문 하나, 화면당 7개 이하
- prevention: ci-screen-structure-check(브라우저)가 상태별 블록·숫자·탐색 층·가로 넘침을 기준선 ratchet으로 재고 rebuilt 상태는 DESIGN 한도를 강제한다. 소스 측은 ci-market-story-check·ci-section-visual-contract.
- verification/residual: node scripts/ci-market-story-check.mjs; node scripts/ci-section-visual-contract.mjs; node scripts/ci-screen-structure-check.mjs
- files: index.html, src/ui/components/home-face.js, src/ui/components/company-overview.js, scripts/ci-screen-structure-check.mjs, scripts/lib/screen-structure.mjs, scripts/screen-structure-baseline.json

## P2829 - v60.85 - 같은 숫자 줄이 여러 화면에 복제됨 (2026-12-04)

- symptom/reproduction: 하락·직전 세션 문단과 숫자 줄이 오늘과 시장 상태 › 지금에 같이 실려 화면 간 40자 이상 같은 문장이 반복됐다(cross-screen-repeats.txt).
- root_cause: 사실마다 소유 화면이 없어 각 화면이 같은 문장 조립을 따로 불렀다.
- fix: 질문 소유 지도(DESIGN §2)에 따라 소유 화면만 문단을 싣고 다른 화면은 한 줄 인용과 링크로 바꾼다.
- violated_rule: 사실 하나는 화면 하나가 소유한다
- prevention: ci-market-story-check가 시장 상태 › 지금에서 오늘 소유 블록이 빠지고 원자료 표에 한 번만 있는지 본다. 렌더된 화면 간 중복 수는 ci-screen-structure-check(브라우저) ratchet.
- verification/residual: node scripts/ci-market-story-check.mjs
- files: src/ui/components/market-story.js, src/ui/components/market-regime.js, index.html, scripts/ci-market-story-check.mjs

## P2828 - v60.85 - 오늘 머리 문장이 숫자를 나열함 (2026-12-04)

- symptom/reproduction: 오늘·브리핑 머리 문장이 지수 등락률을 줄지어 늘어놓아 무슨 일이었는지 한 문장으로 읽히지 않았다(DESIGN §1.2: 머리 문장 숫자 2개 이하).
- root_cause: 머리 문장이 해석 owner 없이 화면에서 수치를 이어 붙여 만들어졌다.
- fix: 머리 문장을 session-read(주도주 대 시장, 장중 흐름 단어)로 바꾸고 숫자는 지수 4칸 스파크가 싣는다. 이유 문구는 40자 이하 한 구절.
- violated_rule: 문장은 뜻을 말하고 숫자는 시각물이 싣는다
- prevention: ci-market-story-check가 오늘 머리가 session-read인지, ci-day-cause-check가 이유 구절 길이를 본다. 렌더 숫자 예산은 ci-screen-structure-check(브라우저, rebuilt 상태)가 잰다.
- verification/residual: node scripts/ci-market-story-check.mjs; node scripts/ci-day-cause-check.mjs
- files: src/ui/components/home-face.js, src/domain/market/story/session-read.js, scripts/ci-market-story-check.mjs, scripts/ci-day-cause-check.mjs

## P2827 - v60.85 - AI 산업 사건(연구소·모델·제품 발표)이 수집되지 않음 (2026-12-04)

- symptom/reproduction: 12/1 정리 기사의 Cursor → Grok Build 이름 변경, Altman 에세이 등 AI 연구소 소식이 어느 피드에도 들어오지 않았고, 칩 쿼리는 빈 결과였다.
- root_cause: 뉴스 수집이 상장 종목 중심이라 비상장 연구소와 AI 제품 발표를 대상으로 잡지 못했다.
- fix: src/domain/news/ai-leaders.js에 AI·반도체·데이터센터 대표 기업 집합을 두고, 구성원별 피드·꽉 찬 레인 뒤의 사건 좌석·회사 그래프 링크·근거 등급으로 기업 사건 사실을 만든다.
- violated_rule: 시장이 반응하는 주체는 상장 여부와 무관하게 수집한다
- prevention: unit-cases/ai-leader-events.mjs가 사건 종류·피드·점수·좌석·사실 등급을 본다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs
- files: src/domain/news/ai-leaders.js, scripts/lib/news-selection.mjs, scripts/lib/telegram-signals.mjs, scripts/unit-cases/ai-leader-events.mjs

## P2826 - v60.85 - 시장 종합 기사가 기업 사건보다 중요 뉴스 위를 차지함 (2026-12-04)

- symptom/reproduction: 12/3 13:52Z 뉴스 › 주요 다섯 칸을 금리 종합 3건, 월가 종합, "RBC Earnings Miss as Capital Markets Fall Short"가 차지했고 Salesforce -10%와 비트코인 급락 보도는 아래 목록에 있었다.
- root_cause: 선택 점수가 종합 기사의 주제 폭에 가산하고, 주가 반응을 밝힌 기업 사건과 원장의 이상 자산 움직임 보도에는 가산이 없었다. 은행의 "capital markets"를 종합으로 읽었다.
- fix: subject-session-v4: 주가 반응을 밝힌 기업 사건과 두 매체 이상이 보도한 원장 이상 움직임을 종합 기사 위로 올리고, 움직임을 부른 종합 기사는 차이만 받는다.
- violated_rule: 중요 뉴스는 움직인 대상의 사건이 먼저다
- prevention: unit-cases/news-reaction-rank.mjs가 12/3 묶음의 순위를, ci-news-ranking-check가 거래 대 의견 점수를 본다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs; node scripts/ci-news-ranking-check.mjs
- files: scripts/lib/news-selection.mjs, scripts/unit-cases/news-reaction-rank.mjs, scripts/ci-news-ranking-check.mjs

## P2825 - v60.85 - 코드 속성 게이트 실패가 데이터 커밋을 막음 (2026-12-04)

- symptom/reproduction: 코드 CI가 빨간 동안 refresh-data의 데이터 실행이 코드 속성(as-of 불변, 기록 깊이, 시계 경계) 실패로 멈춰 데이터 발행이 끊겼다.
- root_cause: 게이트 입력 종류가 code/data 둘뿐이라 후보 데이터로 평가하는 코드 속성이 data로 분류되어 데이터 실행을 막았다.
- fix: property 입력 종류를 더하고 qa-runner --properties가 property 게이트·섹션만 돌리는 별도 비차단 보고를 만든다. 데이터 실행은 property를 건너뛰고, push CI는 그대로 실패시킨다.
- violated_rule: 데이터 발행은 데이터에 대한 단정만 막는다
- prevention: ci-qa-pipeline-contract-check가 데이터 실행·속성 보고·push CI 세 경우와 refresh-data 단계 배치를 본다.
- verification/residual: node scripts/ci-qa-pipeline-contract-check.mjs
- files: scripts/qa-runner.mjs, scripts/lib/qa-live-data.mjs, scripts/lib/gate-sections.mjs, architecture/qa-pipeline.json, .github/workflows/refresh-data.yml, scripts/ci-qa-pipeline-contract-check.mjs

## P2824 - v60.85 - 한국 투자자별 순매수가 확정 전에 수집되어 하루 늦음 (2026-12-04)

- symptom/reproduction: 12/3 13:44Z kr-investor-flows.json이 여전히 12/2에서 끝났다.
- root_cause: refresh-screener의 한국 마감 뒤 실행(16:25 KST)이 수치 확정(18:00 KST) 전이라 그날 세션을 받지 못했고 다음 수집은 하루 뒤였다.
- fix: 수집을 refresh-data(30분 주기)로 옮기고 --if-due로 확정된 KRX 세션이 빠졌을 때만 읽는다.
- violated_rule: 수집 시각은 원천의 확정 시각 뒤다
- prevention: ci-korea-participation-fixture가 krFlowsDue의 16:25·18:00 이후·읽은 뒤·주말·파일 없음과 워크플로 위치를 본다.
- verification/residual: node scripts/ci-korea-participation-fixture.mjs
- files: scripts/fetch-kr-investor-flows.mjs, .github/workflows/refresh-data.yml, .github/workflows/refresh-screener.yml, scripts/ci-korea-participation-fixture.mjs

## P2823 - v60.85 - 지난 관측의 가격이 이번 세션 움직임으로 나옴 (2026-12-04)

- symptom/reproduction: 11/30 움직임 목록에 FRED 11/27 신용 스프레드가 "신용 스프레드 축소 (11/27 종가 -9bp)"로 섰다.
- root_cause: day-account가 마지막 관측이 무버 세션보다 오래된 가격 사실도 이야기 씨앗으로 썼다.
- fix: 원장 미국 세션보다 오래된 가격 사실은 이야기에서 빼고 날짜 있는 수준으로만 둔다.
- violated_rule: 움직임은 그 세션의 관측만 말한다
- prevention: unit-cases/block-windows.mjs가 11/27 스프레드가 11/30 무버가 아니고 11/30 달러는 무버인지 본다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs
- files: src/domain/briefing/day-account.js, scripts/unit-cases/block-windows.mjs, scripts/ci-esm-core-unit-check.mjs

## P2822 - v60.85 - 장 마감 뒤 실적이 그 세션 움직임의 이유로 표시됨 (2026-12-04)

- symptom/reproduction: 12/1 Marvell의 장 마감 뒤 실적이 같은 날 정규장 +6.0%의 이유로 오늘 왜 행에 나왔다.
- root_cause: 이유 행이 실적 발표 시점(장 전·장중·장 마감 뒤)을 보지 않고 같은 날 실적을 이유로 썼다.
- fix: why-rows.js reportMoment로 장 전·장중 실적만 그 세션의 이유로 쓰고, 장 마감 뒤 실적은 행의 "장 마감 뒤" 줄로, 전날 장 마감 뒤 실적은 다음 세션의 이유(날짜 포함)로 쓴다.
- violated_rule: 이유는 움직임보다 먼저이거나 같은 세션 안이다
- prevention: ci-esm-core-unit-check가 bmo·during·amc·전날 amc 네 경우의 행을 본다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs
- files: src/domain/market/day/why-rows.js, scripts/ci-esm-core-unit-check.mjs

## P2821 - v60.85 - 장 마감 뒤 실적과 장외 반응(CRM -9%)이 하루 설명에서 빠짐 (2026-12-04)

- symptom/reproduction: 12/2 Salesforce가 장 마감 뒤 실적을 내고 장외 -9%였는데 오늘·브리핑 어디에도 없었다.
- root_cause: 원장은 정규장 종가 움직임만 사실로 만들어, 다음 종가 전의 장외 반응은 사실이 아니었다.
- fix: briefFacts가 장 마감 뒤 실적에 extended(장외 변화)를 붙이고, 평소 일간 범위 대비 크면 최소 major로 둔다. day-account는 "장 마감 뒤 발표, 장외 거래 주가 n%" 이야기로 쓴다.
- violated_rule: 세션 밖 반응은 세션 밖이라고 밝혀 보여 준다
- prevention: unit-cases/market-day-sessions-live.mjs가 extended 값과 CRM 중요도를 본다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs
- files: src/domain/market/day/facts.js, src/domain/briefing/day-account.js, scripts/unit-cases/market-day-sessions-live.mjs

## P2820 - v60.85 - 지난 세션의 사건이 다음 세션 오늘의 핵심을 이끔 (2026-12-04)

- symptom/reproduction: 12/2 세션의 오늘의 핵심이 12/1 사건 "젠슨 황 하원 비공개 조사"로 시작하고, 자기 실적 첫 세션의 MDB -19.4%는 minor 21이었다.
- root_cause: 사건 사실의 중요도가 날짜와 무관하게 매겨졌고, 실적 첫 세션 움직임에 가산이 없었다.
- fix: 이전 세션의 날짜 있는 사건은 major 아래로 묶고, 자기 실적 첫 세션의 주가 움직임은 최소 major로 올린다.
- violated_rule: 사건은 자기 세션에서만 그 세션을 이끈다
- prevention: unit-cases/market-day-sessions-live.mjs가 이전 세션 발표의 상한과 MDB 첫 세션 major를 본다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs
- files: src/domain/market/day/facts.js, scripts/unit-cases/market-day-sessions-live.mjs

## P2819 - v60.85 - 비트코인 -12% 장중 급락이 원장에 없음 (2026-12-04)

- symptom/reproduction: 12/3 13:40Z 비트코인이 12% 떨어졌는데 원장은 12/2 종가(-1.3%)만 들고 있었다.
- root_cause: 24시간 자산의 열린 버킷 관측을 원장이 읽지 않았다.
- fix: liveObservations가 평소 일간 범위를 넘는 열린 버킷 움직임을 마지막 종가 대비 가격 사실(basis live)로 만들고, day-account는 "종가 대비 지금"으로 쓴다. 세션을 정하지 않고, 실행 시각 뒤·6시간 넘은 관측은 읽지 않는다.
- violated_rule: 종가가 아닌 관측은 종가로 쓰지 않고 기준을 밝힌다
- prevention: unit-cases/market-day-sessions-live.mjs가 live 사실·세션 불변·범위 안 대기·as-of·나이 상한을 본다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs
- files: src/domain/market/day/facts.js, src/domain/briefing/day-account.js, scripts/unit-cases/market-day-sessions-live.mjs

## P2818 - v60.85 - 시장 하루 원장의 한국 세션이 스크리너 갱신에만 따라 하루 늦음 (2026-12-04)

- symptom/reproduction: 12/3 13:44Z 원장에 12/3 코스피·코스닥 종가가 있는데도 sessions.kr이 2026-12-02였다(스크리너가 12/2 22:31Z 뒤 갱신되지 않음).
- root_cause: facts.js가 세션을 스크리너 factorSessionDateByMarket에서만 가져왔다.
- fix: ledgerSessions가 시장별로 스크리너 세션(moverSessions로 보존)과 원장 자신의 지수 종가 중 늦은 것을 세션으로 삼는다.
- violated_rule: 세션 날짜는 그날 관측된 종가가 정한다
- prevention: unit-cases/market-day-sessions-live.mjs가 스크리너보다 새 지수 종가가 세션을 정하는지, 지수 종가가 없으면 스크리너가 정하는지 본다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs
- files: src/domain/market/day/facts.js, scripts/unit-cases/market-day-sessions-live.mjs

## P2817 - v60.85 - 반도체(SOX)·나스닥 100 종가가 마감 3시간 뒤에야 기록됨 (2026-12-04)

- symptom/reproduction: 12/1과 12/3에 sox·ndx 종가가 21:00Z 마감이 아니라 00:22Z에 history에 들어왔다. 마감 뒤 두 시간 동안 연속 시세로 읽혔다.
- root_cause: ^NDX·^SOX(Nasdaq GIDS, 17:15:59 ET 확정)와 RSP가 미국 세션 목록(US_CASH_INDEX/펀드 목록)에 없어 deriveMarketSession이 연속 시세 규칙으로 판정했다.
- fix: market-calendar.js의 US_CASH_INDEX에 NDX·SOX를, 펀드 목록에 RSP 등을 더하고 build-market-snapshot.mjs가 같은 목록을 읽는다.
- violated_rule: 세션이 있는 대상은 세션 목록 하나에서 판정한다
- prevention: ci-market-session-model-check 전수 탐색에 ^NDX/^SOX/RSP를 넣고 이전 목록을 돌연변이로 둔다. ci-history-field-time-contract-check가 기록된 관측 시각이 그 실행에서 완료 종가(MARKET_CLOSED)인지 본다.
- verification/residual: node scripts/ci-market-session-model-check.mjs; node scripts/ci-history-field-time-contract-check.mjs
- files: src/domain/market/session/market-calendar.js, scripts/build-market-snapshot.mjs, scripts/ci-market-session-model-check.mjs

## P2816 - v60.85 - 24시간 자산의 일 종가가 기록되지 않거나 전날 값에 머묾 (2026-12-04)

- symptom/reproduction: 12/2~12/4 history.json의 BTC 등 24시간 자산 행이 그날 UTC 일 종가가 아니라 전날 종가에 머물렀고, 12/3 행은 12/4 00:00Z 뒤에도 12/2 종가였다.
- root_cause: 생산자가 시장 읽기 실행 순서로만 24시간 필드를 채워, 방금 끝난 UTC 일봉을 받기 전에 행을 닫았고 다음 실행이 고치지 않았다.
- fix: scripts/producer/history.mjs에 settleAllDayRows·carryAllDayCells·allDayCompletedCloses를 두어 끝난 UTC 일의 종가를 쓰고, 빠진 봉은 이월·재확인·공백으로 센다. 발행된 행도 다음 갱신에서 고친다.
- violated_rule: 한 행의 값은 그 행 날짜의 관측이다
- prevention: ci-history-field-time-contract-check가 24시간 행을 실행 순서별로 재연하고 실제 산출물에서 끝난 UTC 일이 ALL_DAY_BAR_GAP_MS 넘게 이월되면 실패한다. 이전 실행 순서는 자기 검사로 실패해야 한다.
- verification/residual: node scripts/ci-history-field-time-contract-check.mjs; node scripts/ci-history-session-model-check.mjs
- files: scripts/producer/history.mjs, scripts/ci-history-field-time-contract-check.mjs, scripts/ci-history-session-model-check.mjs, architecture/model-check-coverage.json

## P2815 - v60.85 - 빈 주 채팅 테스트가 날짜에 따라 실패해 배포가 막힘 (2026-12-04)

- symptom/reproduction: 2026-12-03부터 매크로 주간 도구의 "일정 없는 주" 케이스가 모든 코드 리비전에서 실패했고, 배포가 확인되지 않은 데이터 커밋을 거부했다.
- root_cause: 케이스가 오늘+400일을 일정 없는 날로 가정했는데, 일정은 달력에서 옵션 만기일을 파생하므로 고정 오프셋이 다섯 주에 한 번 만기 주에 걸린다.
- fix: +400일에서 시작해 파생 일정 행이 없는 첫 날을 고른다(hotfix 2c9b2909e). 로컬 배치에도 같은 목적의 수정(weekSchedule로 빈 날 탐색)이 있어 병합 때 한쪽만 남긴다.
- violated_rule: 테스트 시계는 판정이 시계와 함께 움직이지 않게 고른다
- prevention: 빈 주를 고르는 기준이 일정 owner 자체라 규칙으로 파생되는 행이 늘어도 케이스가 움직이지 않는다.
- verification/residual: node scripts/ci-ai-intelligence-contract-check.mjs
- files: scripts/ci-ai-intelligence-contract-check.mjs

## P2814 - v60.85 - refresh-data가 16시간 동안 미래 참조 검사의 워밍업 구간에서 실패함 (2026-12-04)

- symptom/reproduction: 12/2 21:22Z부터 모든 refresh-data 실행이 ci-lookahead-check 워밍업 절에서 실패했다. 10년물 종가 하나가 짧은 기록의 상한과 전체 기록의 선 사이에 있어 두 판정이 달랐다.
- root_cause: 워밍업 자르기가 history의 마지막 330개 버킷을 남겼는데 버킷에는 주말·휴일이 섞여 실제 세션은 약 274개였다. 금리 속도 다리는 60개 래치 세션 각각 뒤에 252개 변화 기록이 필요하다.
- fix: 워밍업을 버킷이 아니라 세션 330개로 자르고, 파일이 필요보다 짧으면 그 사실을 적는다(hotfix 5d82de756, origin에 push됨).
- violated_rule: 기간은 버킷이 아니라 세션으로 센다
- prevention: ci-lookahead-check가 세션 기준 워밍업으로 전체 파일과 같은 판정을 내는지 본다.
- verification/residual: node scripts/ci-lookahead-check.mjs
- files: scripts/ci-lookahead-check.mjs

## P2813 - v60.84 - 차트 화면과 지수 카드의 종가가 다른 화면과 다름 (2026-12-01)

- symptom/reproduction: P2810으로 채팅은 앱 종가 기록을 쓰게 됐지만 차트 화면, 기술적 분석의 지수 카드, 종목 비교, 답변 속 차트는 차트 제공처 일봉의 종가를 그대로 그렸다. 원/달러 11/30이 환율·채권 화면은 1,325.47원, 차트는 1,331.47원이었다.
- root_cause: 일봉 페이로드를 봉으로 바꾸는 코드(completedBars(barsFromYahoo(...)))가 다섯 곳에 복사돼 있었고, 종가 기준을 맞추는 단계는 채팅 경로에만 있었다.
- fix: 봉으로 바꾸는 곳을 src/data/settled-daily-bars.js의 completedSettledBars 하나로 모으고, 차트 화면(일봉 로더와 일봉 간격), 지수 카드, 종목 비교, 답변 속 차트, 채팅 도구가 모두 그것을 읽는다. 기록이 있는 날의 종가는 앱 종가 기록, 고가·저가는 일봉이다. 기업과 펀드는 그대로 통과한다.
- violated_rule: 한 대상의 한 날짜 종가는 한 곳에서만 정한다
- prevention: scripts/unit-cases/instrument-closes.mjs가 src 전체에서 completedBars를 직접 부르는 파일을 세고(허용 4개 밖 0개), 화면 로더가 환율에는 기록 종가를, 기업에는 원래 종가를 주는지 본다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs
- files: src/data/settled-daily-bars.js, src/data/daily-chart-bars.js, src/ui/components/stock-chart.js, src/ui/components/market-candles.js, src/ui/components/stock-chart-compare.js, src/ui/components/ai-answer-visuals.js, src/ai/tools/stock-tools.js, src/ai/context/technical-lines.js, scripts/unit-cases/instrument-closes.mjs

## P2812 - v60.83 - 수치가 보이는 답에 '수치 없이 설명했습니다' 머리말 (2026-12-01)

- symptom/reproduction: 실제 질문 '코스피 지난달 왜 올랐어?'의 답이 월간 등락률과 종가를 보여 주면서 '최신 수치를 확인하지 못해 수치 없이 설명했습니다'로 시작했다.
- root_cause: 머리말의 '수치가 보이는가'를 지금 시점 질문일 때만 계산했다. 지난달처럼 과거 구간 질문은 지금 시점 질문이 아니어서, 본문에 수치가 있어도 없는 것으로 넘어갔고 웹검색 공백 사유가 '수치 없이'로 표시됐다.
- fix: 머리말이 읽는 값을 질문 종류가 아니라 독자가 보는 본문에서 정한다. 본문에 수치가 있으면 '수치 없이'라고 쓰지 않는다.
- violated_rule: 답에 대한 안내 문구는 게시된 본문과 맞아야 한다
- prevention: scripts/unit-cases/instrument-closes.mjs (5)가 과거 구간 수치 문장이 수치로 읽히는지, 수치가 보일 때 머리말이 비는지, 응답 파이프라인이 본문에서 값을 읽는지 본다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs
- files: src/ai/response/request-pipeline.js, scripts/unit-cases/instrument-closes.mjs

## P2811 - v60.83 - 지수·환율의 기술 지표가 기업 돌파 패턴 문장으로 읽힘 (2026-12-01)

- symptom/reproduction: 실제 질문에서 원/달러 환율의 기술 지표에 'VCP 셋업 조건이 성립하지 않습니다', '미너비니 템플릿 1/8', '6개월 수익률이 S&P 500보다 낮음'이 붙었다.
- root_cause: v60.82가 지수·환율에서 셋업 점검표와 종목 렌즈는 뺐지만, 차트 읽기 문장·근거 목록·레벨 지도는 대상이 기업인지 보지 않았다. 환율도 S&P 500과 비교하는 대상으로 분류됐다.
- fix: 대상 표에 있는 지수·금리·환율·원자재·코인은 비교 지수 없이 분석하고, 블록은 추세 읽기(일봉·주봉 이동평균 배열)와 가격 레벨로 쓴다. 기업 패턴 근거 행 5개와 패턴 레벨 2종은 이름을 한 곳에 두고 대상 블록에서 뺀다.
- violated_rule: 대상의 종류에 없는 판정을 그 대상에 쓰지 않는다
- prevention: scripts/unit-cases/instrument-closes.mjs가 23개 대상 전부의 블록에 패턴 낱말이 없고 추세 읽기가 있는지, 기업 블록은 패턴 읽기를 그대로 갖는지 본다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs
- files: src/ai/context/technical-lines.js, src/domain/technical/chart-analysis.js, src/domain/technical/price-levels.js, scripts/unit-cases/instrument-closes.mjs

## P2810 - v60.83 - 지수·환율·원자재·코인의 종가가 채팅 도구와 화면에서 다름 (2026-12-01)

- symptom/reproduction: v60.82 배포 뒤 실제 질문에서 원/달러 11/30 종가가 가격 기록 도구는 1,331.47원(11월 +0.4%), 환율·채권 화면은 1,325.47원(20거래일 -0.72%)이었다. 방향까지 반대라 답변마다 '자료가 서로 맞지 않는다'고 적었다.
- root_cause: 화면은 앱 종가 기록(history.json, 그 시장 마감 시각의 값)을 읽고 채팅의 일봉 도구는 차트 제공처의 일봉을 읽는다. 같은 제공처지만 하루를 자르는 시각이 달라 한 대상의 같은 날 종가가 두 개였고, 어느 쪽이 기준인지 정한 곳이 없었다.
- fix: 대상 표(market-instruments.js)에 각 대상의 종가 기록 열을 두고, 채팅의 일봉 읽기를 모두 src/data/settled-daily-bars.js 하나로 모았다. 기록이 있는 날의 종가는 화면과 같은 기록 값을 쓰고 고가·저가는 일봉을 유지한다. 도구 결과는 어느 날짜가 기록 종가인지 한 줄로 밝힌다. 기록과 5% 넘게 다른 값은 다른 대상이나 잘못된 값으로 보고 쓰지 않는다.
- violated_rule: 한 대상의 한 날짜 종가는 한 곳에서만 정한다
- prevention: scripts/unit-cases/instrument-closes.mjs가 두 도구의 종가와 구간 변화율이 기록 값과 같은지, 23개 대상 중 19개의 기록 열이 실제 history에 있는지, src/ai 안에서 차트 일봉을 직접 읽는 모듈이 0개인지 본다. 기록 없이 돌리면 예전 값이 나오는 대조군이 있다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs
- files: src/data/settled-daily-bars.js, src/domain/instruments/market-instruments.js, src/ai/tools/stock-tools.js, src/ai/context/technical-lines.js, scripts/unit-cases/instrument-closes.mjs

## P2809 - v60.82 - 자료의 두 가격 사이 거리를 계산한 퍼센트 문장이 통째로 빠짐 (2026-12-01)

- symptom/reproduction: v60.81 배포 뒤 실제 질문(SCHD·JEPI 비교)에서 '종가에서 50일선까지 약 4.5% 하락 여지, 200일선까지 2.6% 상승 여지' 문단이 빠지고 그 뒤의 단서 문장만 남았다. 두 가격은 모두 도구 결과에 있었다.
- root_cause: 계산한 수치를 허용하는 규칙이 '차이·대비·배' 같은 계산 낱말이 문장에 있을 때만 대조를 시도했다. '하락 여지', '남았다'처럼 낱말이 다른 가격 거리 문장은 대조 없이 미지원 수치로 처리됐다.
- fix: 같은 문장에 자료가 뒷받침하는 가격이 있으면 퍼센트를 그 가격과 다른 가격(같은 문장의 가격 또는 그 대상의 최신 종가) 사이의 거리로 대조해, 맞으면 계산 수치로 둔다. 낱말이 아니라 수치 관계로 판단한다. 맞지 않는 퍼센트와 가격이 곁에 없는 퍼센트는 그대로 빠진다.
- violated_rule: 수치 검증은 표현이 아니라 자료와의 수치 관계로 한다
- prevention: scripts/unit-cases/answer-figures.mjs (6)이 두 가격 사이 거리, 최신 종가와 한 가격 사이 거리의 유지와, 맞지 않는 퍼센트·가격 없는 퍼센트의 제거를 본다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs
- files: src/ai/response/publication.js, scripts/unit-cases/answer-figures.mjs

## P2808 - v60.82 - 매 갱신마다 검증해 싣는 시장 판독과 화면별 판독이 채팅에는 전달되지 않음 (2026-12-01)

- symptom/reproduction: 데이터 갱신 때마다 그날 수치와 대조해 만든 시장 판독(오늘 화면)과 화면별 판독(매크로·투자 심리·환율·채권·차트·테마·한국·뉴스)이 화면에는 보이는데 채팅 프롬프트와 도구 어디에도 없었다. 같은 날 시장을 물으면 채팅이 화면 옆 글과 다른 줄기로 답할 수 있었고, 여러 축을 잇는 질문에서 이미 검증된 연결 문장을 쓰지 못했다. 검색 필요 판단의 투자 영역 낱말에는 '금'이 그대로 있어 '지금'이 들어간 모든 질문이 투자 영역으로 읽혔고, 코인·구리·천연가스·원자재는 없었다.
- root_cause: 판독은 화면 컴포넌트가 직접 읽는 전역에만 실렸고 채팅 맥락을 만드는 쪽(chat-globals의 화면 기준 묶음, macro 도구의 주제)에는 연결되지 않았다. 영역 낱말은 경계 없는 한 글자였다.
- fix: src/ai/context/daily-readings.js가 검증된 시장 판독(36시간 이내)을 생성 시각과 함께 매 질문의 화면 기준 묶음에 넣고, 화면별 판독은 macro 도구의 readings 주제로 돌려준다(도구 수는 12개 그대로). 검증을 통과하지 못해 실리지 않은 화면은 이름을 밝히고 추정하지 않게 한다. 영역 낱말의 금은 제 낱말일 때만 읽고 비트코인·이더리움·코인·구리·천연가스·원자재를 더했다.
- violated_rule: 화면에 실린 검증된 글은 채팅도 같은 글을 받는다; 낱말 정규식은 경계를 둔다
- prevention: scripts/unit-cases/question-shapes.mjs가 검증된 판독의 전달, 미검증·36시간 초과·없음의 비전달, readings 주제의 검증본만 싣기와 빠진 화면 이름, 검증본이 없을 때의 거절, '지금'만 있는 질문과 금·코인 질문의 영역 판정을 본다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs; 로컬 화면에서 실제 public-data로 readings 주제가 검증된 7개 화면 판독을 돌려주는 것 확인(2026-12-01)
- files: src/ai/context/daily-readings.js, src/ai/tools/market-tools.js, src/app/chat-globals.js, src/ai/research/decision.js, scripts/unit-cases/question-shapes.mjs

## P2807 - v60.82 - 질문의 대상·기간·의도가 모델에 전달되지 않고, 이어 묻기는 지시어 하나로만 이어짐 (2026-12-01)

- symptom/reproduction: 질문 계획이 만든 의도와 필요한 자료 목록은 모델에 가지 않았다. '지난달', '작년 10월 이후' 같은 기간은 날짜로 바뀌지 않아 가격 도구가 최근 120거래일만 줄 수 있었다. 앞 질문의 종목은 '그 종목' 같은 지시어가 있을 때만 이어져 '실적은 언제야?', '그럼 지금 사도 돼?'는 대상 없이 처리됐다. 의도 분류는 '지금 사도 돼?', '지난달에는 어땠어', '얼마나 올랐어'를 의도 없음으로 읽었고, '오늘 시장 어때?'에는 기업 분석 의도를 붙였다. '005930.KS'를 치면 'KS'가 별도 종목으로 잡혔고 '247540.KQ'는 코스피 코드로 다시 읽혔다.
- root_cause: 질문 이해가 알려진 표현의 정규식 목록에 묶여 있었다. 대상의 종류(기업·펀드·시장 상품·섹터·시장 전체·없음), 기간, 묻는 것, 앞 질문과의 관계라는 질문의 구조를 한곳에서 읽어 모델에 넘기는 단계가 없었고, 가격 도구에는 날짜 구간 인자가 없었다.
- fix: src/ai/prompt/question-frame.js가 매 질문의 구조를 읽어 프롬프트에 한 블록으로 넣는다: 대상을 종류별로(시장 상품은 도구 기호와 함께), 기간을 날짜 구간으로(src/ai/time/question-span.js — 과거·진행 중·지금·앞으로), 묻는 것과 그 답에 필요한 자료·읽는 곳을, 그리고 답하기 전에 독자가 무엇을 결정하려는지 정하라는 지시를. 필요한 자료는 분류된 의도에 더해 구조에서 직접 도출한다(거래 낱말 → 대응 시나리오, 과거 기간 → 구간 가격, 앞으로의 기간 → 일정, 시장 상품 → 수준·추세·배경; 기업이 없는 질문의 기업 전용 자료는 뺀다). 대상이 없는 질문은 분류 결과로 판단해 앞 질문의 대상(기업과 시장 상품 모두)을 잇고, 시장·섹터·매크로·환율·조건 검색·개념·보유 종목 질문과 인사말은 잇지 않는다. price_history는 from·to 날짜 구간을 받아 구간 첫·끝 종가, 변화율, 고가·저가와 날짜를 요약하고 긴 구간은 5년·10년까지 받아 간격을 두고 보여 준다. 직접 친 KRX 기호는 접미사까지 한 종목으로 읽는다.
- violated_rule: 질문은 표현이 아니라 구조(대상 종류 × 기간 × 묻는 것 × 앞 질문과의 관계)로 읽는다; 계획이 아는 것은 모델에 전달한다
- prevention: scripts/unit-cases/question-shapes.mjs가 대상 13종 × 묻는 것 6종 × 기간 5종 = 390칸을 틀로 만들어 대상 종류·기간 날짜·필요 자료를 확인하고, 이어 묻기 72쌍(기업 2·시장 상품 2 뒤의 잇는 질문 10개와 제 주제 질문 8개), 기간 표현 29개와 기간처럼 보이는 표현 9개(200일선, 52주 고점, 한일 관계), 날짜 구간 도구의 요약 값·요청 범위·거절을 본다. 칸 수는 단언으로 고정하고, 지시어만 잇던 옛 규칙의 대조군을 둔다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs; node scripts/ci-ai-intelligence-contract-check.mjs
- files: src/ai/prompt/question-frame.js, src/ai/time/question-span.js, src/ai/entity/chat-tickers.js, src/ai/entity/extract-tickers.js, src/ai/tools/stock-tools.js, src/ai/tools/registry.js, src/app/chat-globals.js, src/ui/chat/panel.js, scripts/unit-cases/question-shapes.mjs

## P2806 - v60.82 - 지수·금리·환율·원자재·코인은 질문에서는 읽히지만 어떤 도구도 읽지 못함 (2026-12-01)

- symptom/reproduction: '코스피 왜 올랐어', '원달러 지난달 흐름', '유가 전망', '비트코인 얼마나 올랐어' 같은 질문에서 모델이 가격 도구를 부르면 '등록되지 않은 종목입니다'가 돌아왔다. 채팅 해석기는 companiesOnly로 시장 별명을 버렸고, 도구의 종목 확인(_aioIsKnownTicker)은 ^·=F·=X·-USD 기호를 모두 거절했다. 차트 화면이 지수를 그릴 때는 코스피 지수 값에 원화 기호가 붙었다.
- root_cause: 시장 상품의 이름→기호 표가 질문 별명 표 안에만 있었고, 도구의 기호 해석·이름 표기·가격 단위는 기업 전용 경로(회사 확인 함수, 통화 기호)만 알았다. 질문이 부를 수 있는 것과 도구가 읽을 수 있는 것이 서로 다른 표에서 나왔다.
- fix: src/domain/instruments/market-instruments.js에 상품 23개(지수 9, 변동성 1, 금리 1, 환율 4, 원자재 6, 코인 2)의 기호·표기 이름·종류·단위·부르는 말 66개를 한 표로 두고, 질문 별명 표·도구 기호 해석·도구 이름 표기·일봉 도구의 가격 단위가 모두 이 표를 읽는다. price_history와 technicals는 상품을 제 단위(pt, %, 원, 엔, 위안, 달러)로 읽고, 기업 자료 도구(trend·fundamentals·company_story·consensus)는 상품에 '기업 자료가 없고 어디서 읽는지'를 답한다. technicals는 상품에 실적 일정·셋업 점검표·종목 렌즈를 붙이지 않는다.
- violated_rule: 질문이 부를 수 있는 대상은 도구가 읽을 수 있어야 한다(이름 표와 도구 해석은 한 표)
- prevention: scripts/unit-cases/question-shapes.mjs가 표의 23개 상품·66개 말 전부를 질문 표와 도구 해석 양쪽에서 확인하고, 상품마다 두 일봉 도구의 응답과 단위, 네 기업 도구의 안내를 본다. 표에 없는 말(금일, 유가증권, 은행)과 회사 확인이 모두 거절하는 옛 조건의 대조군을 둔다. 개수는 단언으로 고정한다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs; 실제 사이트 차트 전송으로 23개 기호 전부 2년 일봉 수신, 5년·10년 구간 수신 확인(2026-12-01)
- files: src/domain/instruments/market-instruments.js, src/domain/instruments/nicknames.js, src/ai/tools/symbol.js, src/ai/tools/stock-tools.js, src/ai/context/technical-lines.js, scripts/unit-cases/question-shapes.mjs

## P2805 - v60.81 - ETF는 재무 도구가 거절하고 유니버스 밖 종목은 배당 사실이 비어 있음 (2026-12-01)

- symptom/reproduction: 'SCHD 지금 사도 돼? JEPI랑 비교' 답에 분배금·분배 수익률이 없었다. 재무 도구는 ETF에 'SEC 연간 재무 자료가 없습니다'만 돌려줬고, 유니버스 밖 종목(SCHD)의 요청 시 산출 행은 배당 금액·수익률·배당락일이 모두 비어 있었다. 한국 종목 비교에서는 앱이 수집하지 않는 PER·ROE를 모델이 검색하지 않고 건너뛰었다.
- root_cause: 요청 시 산출이 받는 일봉 요청이 배당·분할 이벤트를 요청하지 않아(기간도 1년이라 12개월 수익률도 비었다) 공개 행과 같은 배당 계산에 넣을 자료가 없었다. 재무 도구에는 펀드 분기가 없었다. 수집하지 않는 값의 안내 문장은 '출처가 있을 때만 쓴다'로만 적혀 검색하라는 뜻이 아니었다.
- fix: 요청 시 산출의 일봉 요청이 2년 기간에 배당·분할 이벤트를 함께 받고, 공개 행과 같은 함수가 배당 사실을 계산한다. 재무 도구는 ETF에 분배금(최근 12개월 주당 금액·횟수·수익률·배당락일)과 기간 수익률, 그리고 수집하지 않는 항목(총보수·편입 종목·전략)을 돌려준다. 수집하지 않는 값의 안내는 '필요하면 web_search로 찾아 출처와 기준일을 붙이고, 못 찾으면 확인하지 못했다고 쓴다'로 바꿨다. 종목 실적 일정에는 한국 시간 기준 시점을 함께 적는다.
- violated_rule: 같은 사실은 유니버스 안팎에서 같은 함수로 계산한다; 없는 값의 안내는 다음 행동을 말한다
- prevention: scripts/unit-cases/answer-figures.mjs가 배당 이벤트가 있는 요청 시 산출 행의 배당 횟수·합계, 이벤트 요청이 없던 옛 경로의 빈 값, ETF 재무 응답의 분배 수치와 안내 문장, 회사 행이 펀드 분기로 가지 않음을 본다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs; 실제 사이트 프록시로 SCHD 2년 일봉에 배당 이벤트 8건이 오는 것을 확인(2026-12-01)
- files: src/data/providers/yahoo-chart.js, src/data/on-demand-symbol.js, src/app/compatibility-globals.js, src/ai/tools/stock-tools.js, src/ai/context/kr-stock-facts.js, src/ai/context/week-schedule.js, scripts/unit-cases/answer-figures.mjs

## P2804 - v60.81 - AI 답에서 한글 회사 이름은 링크가 없고 '종목 화면'은 종목 없이 열림 (2026-12-01)

- symptom/reproduction: 답이 '엔비디아', '삼성전자', 'SK하이닉스'라고 쓰면 종목 화면 링크가 붙지 않았고(티커로 쓴 경우만 붙음), '종목 화면에서 확인'의 '종목'은 종목 지정 없는 주소로 연결돼 마지막에 본 다른 회사가 열렸다.
- root_cause: 링크 규칙이 영문 대문자 티커와 여섯 자리 코드만 후보로 읽었고, 화면 이름 링크는 종목 화면이 한 회사를 보여 주는 화면이라는 점을 구분하지 않았다.
- fix: 이름 등록부와 한국 상장 표의 한글 회사 이름을 그 종목 화면으로 연결한다(문단마다 한 번, 더 긴 낱말 안의 이름과 '대상'·'타겟'·'블록' 같은 일상어는 제외). '종목' 화면 이름은 그 문단이 이름 붙인 회사로 열고, 회사가 없으면 글로 둔다.
- violated_rule: 답이 이름 붙인 회사는 쓰인 표기와 관계없이 그 회사 화면으로 이어진다
- prevention: scripts/unit-cases/answer-links.mjs가 한글 이름 링크, 긴 낱말 안 이름과 일상어 제외, 종목 화면 이름의 회사 지정과 회사 없는 문단의 미연결을 보고, 각 검사는 고장 낸 변형에서 실패한다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs; 실제 사이트 등록부에서 이름→종목 대응 확인(2026-12-01)
- files: src/ui/chat/answer-links.js, scripts/unit-cases/answer-links.mjs

## P2803 - v60.81 - AI 답 머리말이 빠진 문장이 없어도 '수치를 뺐다'고 하고, 확인된 수치 목록이 본문 수치를 다시 나열함 (2026-12-01)

- symptom/reproduction: 실제 사이트의 질문 일곱 개 가운데 여섯 개가 '근거를 찾지 못한 최신 수치는 빼고 확인된 수치만 남겼습니다'로 시작했는데, 본문에서 빠진 문장은 없었다. '확인된 수치' 목록은 본문이 이미 쓴 202.50, 38%를 202.5, 38.0으로 다시 적었다.
- root_cause: 머리말은 모델이 따로 적어 보낸 구조화 주장 목록에서 항목이 빠진 것도 '수치를 뺐다'로 셌다. 같은 수치의 본문 문장은 문장 단위 대조를 따로 통과했다. 목록의 중복 판정은 숫자를 글자로 비교해 '202.50'과 202.5를 다른 값으로 봤고, 두 자리 이하 값은 아예 비교하지 않았다.
- fix: 머리말은 문장 대조가 실제로 뺀 문장이 있을 때만 말한다(구조화 주장 탈락은 접힌 답변 근거에만 남는다). 목록의 중복 판정은 수로 비교하고, 두 자리 이하 값은 그 단위와 함께 쓰인 경우에 같은 수치로 본다.
- violated_rule: 머리말은 독자가 읽는 답에 일어난 일만 말한다
- prevention: scripts/unit-cases/answer-figures.mjs가 구조화 주장 탈락만으로는 머리말이 없고 문장이 빠지면 있는지, 본문이 쓴 수치가 목록에 다시 나오지 않는지, 단위 없이 쓰인 짧은 수는 같은 수치로 보지 않는지 본다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs; 실제 사이트 v60.80 응답 원문과 화면 비교(2026-12-01)
- files: src/ai/response/publication.js, src/ai/response/renderer.js, scripts/unit-cases/answer-figures.mjs

## P2802 - v60.81 - AI 답의 맞는 수치 문장이 근거 대조에서 빠짐(스크리너 조건 값, 조·억 단위) (2026-12-01)

- symptom/reproduction: 실제 사이트에서 '반도체 말고 매출 성장하는 중소형주' 질문의 답은 후보별 설명 줄이 통째로 빠졌고, 삼성전자·SK하이닉스 실적 비교 표는 매출 칸이 '확인 필요'가 됐다. 두 경우 모두 도구가 준 값과 같은 숫자였다.
- root_cause: 스크리너 도구는 조건이 읽은 값을 종목 줄 아래 별도 줄에 'revGrowth=39.9'처럼 이름표·단위 없이 적어, 근거 대조가 그 숫자를 어느 종목의 어떤 단위 값인지 알 수 없었다. 원화 금액은 조·억·만 단위어를 읽는 규칙이 없어 '86.1조원'이 근거의 같은 금액과 맞춰지지 않았다.
- fix: 조건 값은 그 종목 줄에 한국어 이름표와 단위로 적는다(매출 성장률 39.9%, 50일선 대비 +5.38%). 근거 대조는 조·억·만을 단위로 읽어 같은 수와 같은 단위어가 근거에 있을 때만 인정한다.
- violated_rule: 도구가 준 값은 답이 쓰는 모양(주체·이름표·단위)으로 한 줄에 있어야 한다
- prevention: scripts/unit-cases/answer-figures.mjs가 조건 값이 종목 줄에 단위와 함께 있는지, 그 수치 문장이 남는지, 옛 별도 줄 형식에서는 빠지는지, 근거에 없는 원화 금액은 계속 빠지는지 본다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs; 실제 사이트 v60.80 요청·응답 원문으로 재현(2026-12-01)
- files: src/ai/context/screener-query.js, src/ai/response/publication.js, scripts/unit-cases/answer-figures.mjs

## P2801 - v60.80 - 첫 매출 연도 기업의 ROE를 화면만 비워 동종 ROE 중앙값·순위가 검증값과 어긋남 (2026-12-01)

- symptom/reproduction: 12/1 03:23 SEC 갱신 뒤 main CI의 sentence-claim-replay가 산업재 61개 기업의 '동종 대비 ROE' 문장에서 실패했다(예: 화면 중앙값 19.3%, 검증 19.2%). 그 섹터 기업의 재무 공시 화면이 한 곳 적은 표본의 중앙값과 순위를 보이고 있었다.
- root_cause: 화면 계산(fiscalMetrics)은 평균 자기자본의 전년도를 '매출이 있는 연도' 중에서 골라, 올해 처음 매출을 보고한 NNE의 ROE를 비웠다. 검증 계산(roeAvg)은 바로 앞 회계연도를 써서 값을 냈다. 같은 지표를 두 곳이 다른 규칙으로 계산했다.
- fix: 화면 계산도 평균 자기자본에 바로 앞 회계연도를 쓴다(매출 유무와 무관, 연간 간격 조건은 그대로). 매출 성장은 지금처럼 매출이 있는 전년도만 쓴다. 795개 공시 기업 전부에서 두 계산이 일치한다.
- violated_rule: 한 지표는 한 규칙으로 계산한다; 표본에서 빠지는 조건은 그 지표가 실제로 필요로 하는 값에만 건다
- prevention: sentence-claim-replay가 795개 공시 기업의 동종 비교 문장을 저장된 원문으로 다시 계산해 비교한다(이번 실패를 잡은 게이트).
- verification/residual: node scripts/ci-sentence-claim-replay-check.mjs (0 fact errors); 795개 기업 화면·검증 지표 비교 스크립트에서 차이 0
- files: src/domain/fundamental/peer-read.js

## P2800 - v60.80 - v60.79 푸시의 CI가 부팅 뒤 지연 로드 JS 예산을 483바이트 넘겨 배포되지 않음 (2026-12-01)

- symptom/reproduction: main 8286f54e4의 CI browser-boot가 'post-boot lazy JS 476,983 > budget 476,500'으로 실패해 v60.79가 Pages에 올라가지 않았다. 로컬 QA는 같은 게이트를 통과했다(476,052).
- root_cause: 채팅과 화면별 AI 읽기만 쓰는 문장 조립 함수(rallyStageFactLines, vixBandFrequencyLines)가 도메인 모듈에 있어, 시장 상태 화면이 부팅 뒤 받는 청크에 실렸다. v60.79가 그 함수를 키웠고, CI 측정은 로컬보다 약 0.9KB 크게 읽는데 로컬 값만 보고 푸시했다.
- fix: 두 함수를 채팅 쪽 src/ai/context/record-fact-lines.js로 옮겼다. 화면 청크에는 화면이 쓰는 코드만 남는다. 로컬 측정 476,052 → 475,226, 예산은 올리지 않았다.
- violated_rule: 화면 경로의 청크에는 그 화면이 쓰는 코드만 싣는다; 예산 게이트는 CI 측정값(로컬 + 약 0.9KB) 기준으로 본다
- prevention: architecture/boot-budget.json의 예산을 그대로 두어 같은 게이트가 재발을 잡는다. 푸시 전에는 로컬 측정에 0.9KB를 더한 값이 예산 안인지 확인한다.
- verification/residual: node scripts/ci-boot-interaction-check.mjs (postBootLazy 475,226); node scripts/ci-esm-core-unit-check.mjs
- files: src/ai/context/record-fact-lines.js, src/domain/market/signal/vix-band-record.js, src/domain/market/regime/rally-stages.js, src/ai/tools/market-tools.js, src/ai/context/market-content.js, scripts/lib/screen-reading.mjs, scripts/unit-cases/rally-stages.mjs

## P2799 - v60.80 - AI 채팅 도구가 스크리너 유니버스 밖 미국 상장 종목을 거절함 (2026-12-01)

- symptom/reproduction: SCHD·JEPI·SOXL·DJT·ONDS·SERV처럼 유니버스 1,157행과 이름 등록부에 없는 미국 상장 종목은 가격 기록·차트 지표·추세·재무·예상치 도구가 모두 '등록되지 않은 종목'으로 거절해, 답이 웹검색으로만 채워졌다.
- root_cause: 도구의 종목 확인은 이 세션에서 상장 목록으로 확인된 종목만 추가로 인정하는데, 채팅 경로에는 상장 목록에 물어보는 호출이 없었다. 검색 상자와 워치리스트만 그 확인을 했다.
- fix: 도구 실행기가 도구를 돌리기 전에, 티커 모양이고 아직 모르는 종목을 검색 상자와 같은 확인 함수로 상장 목록에 확인한다(최대 3개, 4초). 확인된 종목은 자기 일봉과 요청 시 산출 행으로 답하고, 목록에 없는 종목과 회사 이름은 계속 거절한다.
- violated_rule: 화면이 읽을 수 있는 종목은 채팅 도구도 읽을 수 있어야 한다
- prevention: scripts/unit-cases/stock-levels.mjs가 유니버스 밖 상장 종목의 차트 지표·가격 기록 응답, 목록에 없는 종목의 거절, 티커 모양이 아닌 말이 확인에 가지 않음을 본다. 확인 함수가 없는 옛 경로는 같은 종목을 거절한다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs; 실제 사이트 v60.77에서 _aioIsKnownTicker가 위 6종목에 false임을 확인(2026-12-01)
- files: src/ai/tools/symbol.js, src/ai/tools/registry.js, scripts/unit-cases/stock-levels.mjs

## P2798 - v60.79 - 예산 절약 모드가 웹검색과 함께 앱 자료 도구까지 모두 뺌 (2026-12-01)

- symptom/reproduction: 월 예산이 낮을 때 Worker가 요청에서 tools 전체를 지워, 프롬프트는 도구를 설명하는데 모델은 앱 자료 도구를 하나도 부를 수 없었다.
- root_cause: 절약 변형은 호스팅 검색이 유일한 도구였던 P1759 때 만들어졌고, v60.02에서 함수 도구가 섞인 뒤에도 고쳐지지 않았다. 비용을 키우는 것은 호출 요금이 붙는 web_search뿐이다.
- fix: 절약 변형이 web_search와 max_tool_calls만 빼고 함수 도구와 parallel_tool_calls를 남긴다. tool_choice는 auto·none·남은 함수 지정일 때만 유지한다.
- violated_rule: 프롬프트가 설명하는 도구와 실제 요청의 도구는 같아야 한다
- prevention: worker/openai-contract.test.mjs가 절약 변형에 함수 12개가 남고 예약액이 검색 포함 예약보다 작음을 확인한다.
- verification/residual: node scripts/ci-worker-openai-contract-check.mjs; 실제 Worker 동작은 배포 뒤 예산이 낮은 달에만 확인 가능
- files: cloudflare-worker-proxy.js, worker/openai-contract.test.mjs

## P2797 - v60.79 - AI 답변 머리말이 읽히지 않고, 꼬리 문장이 홀로 남고, 같은 수치가 두세 번 반복됨 (2026-12-01)

- symptom/reproduction: 2026-12-01 실제 답변: '오늘 시장 왜 올랐어?'에 '질문 전제 확인 안 됨 — 조건부 설명'이 붙었고, 앞 문장이 빠진 뒤 '다만 …' 문장만 남았으며, 확인된 수치 목록이 본문 수치를 그대로 되풀이해 약 2,400자가 됐다. 답에 나온 종목과 화면으로 갈 수 없었고, 매크로·흐름·과거 기록 도구를 써도 근거 표시가 없었다.
- root_cause: 전제 알림이 대상과 기간을 정하지 못한 질문에도 떴고, 수치 문장을 뺄 때 그 문장에 기대는 뒷문장을 함께 보지 않았으며, 수치 목록이 본문에 이미 쓴 값을 걸러내지 않았다. 근거 표시는 도구 여덟 개 중 네 개만 알았다.
- fix: 전제 알림은 확인할 수 있는 전제에만 띄우고 머리말을 쉬운 문장으로 바꿨다. 빠진 문장만 꾸미는 뒷문장은 함께 뺀다. 본문에 쓴 수치는 목록에 다시 싣지 않는다. 답의 순서(첫 두 문장에 답)·길이·앱 자료 먼저 쓰기를 프롬프트에 넣었다. 답의 종목 기호와 화면 이름은 그 화면으로 가는 링크가 되고, 근거 표시는 모든 자료 도구를 한 표에서 읽는다.
- violated_rule: 답은 질문에 먼저 답하고, 독자가 읽을 수 없는 문장과 반복을 남기지 않는다
- prevention: 단위 사례 answer-orphans·answer-links가 꼬리 문장, 링크의 충돌 단어·적대 입력, 도구별 근거 표시를 확인한다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs, node scripts/ci-ai-intelligence-contract-check.mjs, node scripts/ci-chat-response-layout-browser-check.mjs
- files: src/ai/response/publication.js, src/ai/response/request-pipeline.js, src/ai/response/renderer.js, src/ai/response/answer-modes.js, src/ai/prompt/lean-prompt.js, src/ui/chat/answer-links.js, src/ui/chat/answer-markdown.js, src/ui/chat/panel.js, src/ai/tools/loop.js, src/ai/context/choosing-blocks.js, src/ui/styles/legacy-chat.css

## P2796 - v60.79 - AI 채팅이 앱에 있는 일정·가격 수준·점검 결과를 쓰지 못하고 웹검색으로 답함 (2026-12-01)

- symptom/reproduction: 2026-12-01 실제 사이트에서 '이번 주에는 뭘 봐야 해?'는 앱의 청문회·실적 일정 대신 웹검색으로 답했고, '엔비디아 지금 사도 돼?'는 이동평균·스윙 가격과 엔비디아 일정 없이 답했다. 한국 종목의 재무·예상치 도구는 거절만 했고, 보유 종목 질문에는 포트폴리오 화면의 점검 결과가 가지 않았다.
- root_cause: 주간 일정·반등 단계·가격 수준·셋업 읽기·종목 렌즈·포트폴리오 점검은 화면 컴포넌트 안에서만 조립됐고, 채팅 도구는 화면이 열려 있을 때의 전역값에 기대거나 그 자료를 아예 읽지 않았다.
- fix: 화면의 입력 조립을 공유 선택자·도메인 함수로 옮기고 화면과 채팅이 같은 함수를 부르게 했다. macro 도구에 week 주제, scenario_record에 rebound, technicals·trend에 날짜가 붙은 가격 수준·셋업 읽기·스크리너 판정·종목 렌즈, 한국 종목의 재무·예상치(앱에 있는 값과 수집하지 않는 값 한 줄), 질문 종목의 다가오는 일정, 동의한 보유 내역의 점검 결과를 넣었다. 도구 수는 12개 그대로다. 동의 문구에 점검 결과를 명시했다.
- violated_rule: 화면과 채팅은 같은 소유 함수의 같은 입력으로 말한다
- prevention: 단위 사례 chat-week-schedule·stock-levels·portfolio-chat-checks가 채팅 줄을 소유 함수의 값과 항목별로 대조하고, 화면 전역값을 엉뚱한 값으로 바꿔도 출력이 같음을 확인한다. 질문 세트에 네 문항을 더했다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs, node scripts/ci-ai-intelligence-contract-check.mjs, node scripts/ci-ai-chat-question-set-check.mjs; 실제 모델 답변은 배포 뒤 같은 두 질문으로 확인
- files: src/ai/context/week-schedule.js, src/ai/context/opening-context.js, src/ai/context/technical-lines.js, src/ai/context/kr-stock-facts.js, src/ai/context/portfolio-check-lines.js, src/ai/context/personal-turn.js, src/ai/context/policy-lines.js, src/ai/tools/market-tools.js, src/ai/tools/stock-tools.js, src/app/chat-globals.js, src/data/selectors/schedule-inputs.js, src/data/selectors/briefing-schedule-input.js, src/data/selectors/stock-lens.js, src/data/sec-fiscal-history.js, src/domain/technical/chart-coach-read.js, src/domain/portfolio/spread.js, src/domain/market/signal/vix-band-record.js

## P2795 - v60.78 - 신용·자금 조달 뉴스 피드가 72시간 넘게 쓸 기사를 내지 못함 (2026-12-01)

- symptom/reproduction: 2026-11-30 22:35Z 데이터 감시가 'Google News - Credit/Funding' 피드에 72시간 넘게 쓸 기사가 없다고 실패했다.
- root_cause: 검색식이 따옴표 없는 여러 단어 구절을 OR로 이어, 실제로는 'corporate (bonds OR credit) spreads ...'처럼 단어들이 AND로 묶였다. 같은 시각 실측으로 48시간 내 3건만 나왔다.
- fix: 구절마다 따옴표를 붙였다. 같은 시각 실측 25건. 같은 모양의 다른 다섯 피드는 26~66건으로 정상이었다.
- violated_rule: 여러 단어 검색어는 따옴표로 묶는다
- prevention: 데이터 감시의 pages-news-feeds-alive 검사가 피드별 72시간 무수신을 계속 본다.
- verification/residual: node scripts/ci-external-pipeline-check.mjs (감시 작업에서 실행), 다음 데이터 갱신 뒤 피드별 기사 수
- files: scripts/lib/news-selection.mjs

## P2794 - v60.78 - 나스닥 100 종가가 늦게 들어오는 동안 홈의 시장 이야기 첫 블록이 통째로 빠짐 (2026-12-01)

- symptom/reproduction: 11/30 장 마감 뒤 S&P 500은 21:41Z에 종가가 들어왔지만 나스닥 100과 반도체(SOX)는 23:21Z까지 11/27 값으로 유지됐고, 그동안 홈·시장 상태의 시장 이야기 첫 블록과 각 화면의 시장 이야기 줄이 사라졌다.
- root_cause: buildMarketOpening은 가장 최근 세션에 나스닥 100과 S&P 500의 그 세션 종가가 모두 있어야만 읽었고, 하나가 이전 종가로 유지되면 아무것도 돌려주지 않았다.
- fix: 기준 세션을 지정하지 않은 호출(화면과 채팅)은 주도 지수가 유지 중이면 직전 세션을 그 세션 날짜로 읽고, 새 세션에 속한 입력(당일 원장, 시간외, 국면)은 넣지 않는다. 대기 중인 세션은 pendingSession으로 남긴다.
- violated_rule: 일부 값이 늦으면 화면은 날짜를 밝힌 직전 읽기를 보인다; 빈 화면으로 바뀌지 않는다
- prevention: scripts/unit-cases/opening-held-session.mjs가 저장소 기록에 '나스닥 100 유지' 행을 덧붙여 직전 세션으로 읽히는지, 새 세션 원장이 섞이지 않는지 검사한다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs, node scripts/ci-market-story-check.mjs
- files: src/domain/market/story/market-story.js, scripts/unit-cases/opening-held-session.mjs

## P2793 - v60.78 - 기록만 해 둔 반례 9건 수정: AI 수치 필터의 식별자·빈도, 부분 문자열 대조, 거래소 접미사, 출처 동점, 조사만 남는 문장, 같은 이름의 숫자 읽기, 경계의 벌점 (2026-12-01)

- symptom/reproduction: AI 답변에서 '삼성전자(005930)'와 'US10Y'가 수치로 읽혀 정상 문장이 지워졌고 '과거 20번 중 15번'은 근거 없이 통과했다. 시장 읽기 검증기는 근거 '12.53'으로 '-2.5%'를 통과시켰다. '247540.KS'가 그대로 받아들여졌고, BTC 시세는 두 출처의 순위가 같아 입력 순서로 정해졌으며, 근거 ID를 지우면 '금리 는'이 남았다. finiteOrNull이라는 이름이 세 가지 계약으로 쓰였고, 보유 비중이 정확히 10%·25%일 때 벌점과 구간 문구가 갈렸다.
- root_cause: 식별자에 든 숫자와 수치를 한 정규식 예외 목록으로 갈랐고, 검증기는 숫자를 토큰이 아닌 문자열로 찾았다. 접미사는 조회 전에 떼어 냈고, 출처 순위표에는 같은 값이 둘 있었으며, 숫자 읽기와 구간 비교는 파일마다 따로 적혀 있었다.
- fix: 종목 코드와 영문자가 숫자를 감싼 계열 ID는 수치가 아니고, 빈도 주장은 두 횟수 모두 근거가 있어야 한다. 검증기는 부호와 소수 자리를 갖춘 숫자 토큰으로만 대조한다. 등록된 KRX 코드는 등록부의 거래소 접미사를 따르고, 암호화폐 쌍은 CoinGecko가 Yahoo보다 앞선다. 지운 ID 뒤의 조사는 앞말에 붙인다. 숫자 읽기는 shared/number.js 한 곳, 보유 구간 비교는 holdingTiersOver 한 곳이 맡는다.
- violated_rule: 식별자는 수치가 아니다; 같은 이름은 한 계약만 갖는다; 판정과 문구는 같은 비교를 읽는다
- prevention: scripts/unit-cases/properties-claims·text·identity·ordering·owners.mjs의 counterexamples가 모두 비었고, 각 항목이 깨진 변형을 잡는 속성으로 바뀌었다. 숫자 읽기 함수는 shared/number.js 밖에서 정의하면 검사가 실패한다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs, node scripts/ci-data-pipeline-contract-check.mjs, node scripts/ci-domain-parity-check.mjs, node scripts/ci-pipeline-semantics-check.mjs
- files: src/ai/response/publication.js, scripts/lib/market-analysis-validate.mjs, src/domain/briefing/evidence-text.js, src/domain/instruments/ticker-symbol.js, src/domain/instruments/resolve-name.js, src/data/quality/atomic-quote.js, src/domain/portfolio/concentration.js, src/domain/portfolio/concentration-bands.js, src/domain/macro/treasury-curve.js, src/domain/market/signal/trading-score.js

## P2792 - v60.77 - 속성 검사와 전 영역 검사가 찾은 경계 결함 묶음: 만기 달력 누락, 기준선을 넘는 표기, 빈 값을 0으로 읽기, 동점 정렬 (2026-12-01)

- symptom/reproduction: 자금 달력이 2,192개 시점 중 41개에서 월물 만기를 빠뜨렸고, 0.6 아래 0.55가 '1'로, 50.4% 통화 비중이 '50%'로 찍혔으며, '-0.00%'·'-0.5억 → 1억'·'10,000억'·'-NaN억'·'최근 null번'이 나올 수 있었다. 동점인 순위·섹터·뉴스·최대 보유는 입력 순서에 따라 달라졌고, 미래 시각의 확인 기록이 '현재'로 등급 매겨졌으며, 휴대폰 차트 읽기 문장이 한 줄로 잘렸다.
- root_cause: 예시 몇 개만 고정한 검사로는 경계(선 위, 반올림 직전, 월말, 동점, 공백 문자열)가 비어 있었다. 표기 함수는 원값으로 부호·단위를 정하고 반올림한 값을 찍었고, 빈 값 가드는 null과 ''만 걸렀으며, 정렬에는 마지막 동점 기준이 없었다.
- fix: 부호와 단위를 찍히는 값에서 정하고, 빈 값은 readNumber 계약 하나로 읽고, 정렬에 종목 코드·제목 순 마지막 기준을 넣었다. 만기 달력은 창이 닿는 달 수만큼 보고, 미래 시각의 확인·기준 세션은 '알 수 없음'으로 읽는다. 부팅 시 뉴스·해석 계산을 한 번만 하도록 묶어 휴대폰급 CPU의 가장 긴 멈춤을 4.4초에서 1.06초로 줄였다.
- violated_rule: 화면에 찍힌 숫자는 판정이 본 값과 같은 쪽에 선다; 빈 값은 0이 아니다
- prevention: scripts/lib/property.mjs와 scripts/unit-cases/properties-*.mjs·invariants-proved.mjs가 생성 입력과 전 영역으로 같은 성질을 검사하고, 고치지 않은 반례는 counterexamples에 남아 고쳐지면 검사가 알려 준다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs (unit-cases 자동 수집), node scripts/ci-artifact-refresh-path-check.mjs, node scripts/ci-data-boundary-fixture.mjs, node scripts/ci-boot-interaction-check.mjs
- files: src/domain/shared/number.js, src/domain/shared/claim.js, src/domain/briefing/schedule.js, src/domain/macro/funding-plumbing.js, src/data/contracts/artifact-freshness.js, src/domain/screener/screen-engine.js, src/domain/portfolio/checks.js, src/domain/news/stories.js, src/ui/styles/v2-stock.css, scripts/lib/property.mjs

## P2791 - v60.76 - 기준선 옆 숫자가 반올림으로 기준선에 닿아 보이는 곳이 화면 여러 군데에 남아 있었다 (2026-11-30)

- symptom/reproduction: 포트폴리오 섹터 49.6%와 50.4%가 둘 다 '50%'로 찍히면서 판정은 반대였고, 같은 화면의 두 카드가 섹터를 50%와 40%로 따로 판정했다. 차트 전략 조건은 RSI 39.6을 '지금 40'으로 찍고 미충족으로 표시했다. 시장 폭 80.3%는 '80% 초과' 옆에 '80%'로, 금리 24.6bp는 '+25bp 미만(현재 +25bp)'로 나왔다.
- root_cause: v60.75에서 세 곳을 각자 다른 보조 함수로 고쳤을 뿐, 기준선 옆에 값을 찍는 공통 규칙이 없었다. 포트폴리오 점검 카드는 섹터 기준을 자기 숫자(50)로 따로 갖고 있었다.
- fix: src/domain/shared/number.js의 thresholdDigits·thresholdText가 표시값이 원값과 같은 쪽에 놓일 때까지 자릿수를 늘린다. 기존 보조 함수 셋을 이것으로 바꾸고 시장 폭, 매크로(금·물가 여유), 원/달러, 눌림 조건, 확장 배수, 스크리너 t값, 변동성, 50일선·금리 판정, 포트폴리오 쏠림, 차트 RSI 조건을 옮겼다. 포트폴리오 점검 카드는 concentration-bands의 섹터 점검선을 읽는다.
- violated_rule: 표시된 숫자만으로 판정을 다시 계산할 수 있어야 한다.
- prevention: scripts/unit-cases/threshold-text.mjs가 기준선 바로 아래·위, 정확히 같은 값, 음수, 아주 작은 거리, 실제 화면 사례를 단위 검사로 돌린다.
- verification/residual: 단위 사례 통과, 관련 검사 개별 실행 통과. 화면 렌더는 시장 상태와 브리핑만 직접 확인했다.
- files: src/domain/shared/number.js, src/domain/briefing/market-read.js, src/domain/market/breadth/breadth-face.js, src/domain/macro/macro-chapters.js, src/domain/macro/macro-read.js, src/domain/macro/rates-fx.js, src/domain/technical/setup-coach.js, src/domain/technical/chart-strategies.js, src/domain/entity/stock-read.js, src/domain/market/regime/regime-radar.js, src/domain/portfolio/checks.js, src/ui/components/portfolio-checklist.js, src/ui/components/screener-validation.js, src/ui/pages/screener/table.js, scripts/fixtures/threshold-text-cases.mjs, scripts/unit-cases/threshold-text.mjs

## P2790 - v60.76 - 일정에 의회 청문회가 없고, 일정이 시장 판단과 따로 놀았다 (2026-11-30)

- symptom/reproduction: 12/1 하원 비공개 조사와 12/3 상원 공개 청문회(젠슨 황)가 일정 어디에도 없었다. 시장 상태의 다음 일정은 ISM, CRWD, 고용보고서만 보여 주었고 마벨 실적과 12/9 FOMC는 빠졌다. CRWD에는 채널 글 한 건으로 묶인 '디레버리징·강제 매도 이야기의 당사자'라는 설명이 붙었다.
- root_cause: 일정 등록부가 법으로 정해진 선거만 받았고, 공개 여부나 보도 기준 같은 확인 가능성 정보를 담을 자리가 없었다. 다음 일정 목록은 지수 비중과 8일 창으로만 걸렀고, 항목들을 하나의 순서와 판단 기준으로 묶는 단계가 없었다.
- fix: 등록부 항목에 공개 여부(access), 일정 근거(basis), 시각 미정(clock), 영향 범위(topics·subjects), 확인할 것(checks)을 두고 eventCaution이 주의 문장을 만든다. 브리핑 일정, 시장 상태 목록, 오늘의 다음 일정, AI 대화 맥락, 일별 사실이 같은 등록부를 읽는다. 다음 일정 목록은 창 바로 뒤의 FOMC를 싣고, 마벨을 주도주 목록에 넣었으며, 언급이 적은(trend few) 이야기는 회사를 당사자로 부르지 않는다. weekFrame이 목록을 날짜순 흐름, 종류별 판단 기준, 행동 원칙으로 묶는다.
- violated_rule: 일정은 날짜만이 아니라 무엇으로 확인하고 어떻게 판단할지를 함께 준다.
- prevention: ci-market-session-contract-check가 청문회 항목의 공개 여부·주의 문장·확인 항목, 창 뒤 FOMC, 마벨, 흐름과 판단 기준을 검사한다. 청문회 항목에 access·basis·checks가 없으면 등록부 검사가 오류를 낸다.
- verification/residual: 로컬 화면(시장 상태 시나리오와 전망, 브리핑 일정, 오늘)에서 두 청문회와 주의 문장, 마벨, 고용, FOMC 순서를 확인. 상원 일정은 위원회 공지 원문으로, 하원 일정은 보도로 확인.
- files: src/domain/briefing/scheduled-events.js, src/domain/briefing/schedule.js, src/domain/briefing/market-movers.js, src/domain/market/story/market-story.js, src/domain/market/day/facts.js, src/ai/context/policy-lines.js, src/ui/components/market-story.js, src/ui/components/briefing-read.js, src/ui/styles/v2-market.css, scripts/ci-market-session-contract-check.mjs

## P2789 - v60.75 - 기준선에 닿지 않은 값이 반올림 때문에 닿은 것처럼 표시됐다 (2026-11-30)

- symptom/reproduction: 브리핑 달러 축이 '부담까지 0.0%'(실제 0.05%), 시장 폭이 '50% 미만' 옆에 '50%'와 '50%까지 0%p'(실제 49.7%), 매크로 달러가 '+2.0%로 부담 기준(+2%) 안쪽'(실제 +1.95%), 실적 요약이 예상 EPS $2.52 옆에 '+6.1%'(예상 $2.525)로 표시됐다.
- root_cause: 값과 기준선을 같은 자릿수로 반올림해 표시하면서, 판정은 반올림 전 값으로 했다. 표시 자릿수가 판정과 어긋나는 구간을 다루는 규칙이 없었다.
- fix: 기준선까지의 거리와 기준선 위로 반올림되는 값은 한 자리 더 보여 준다(market-read distanceText, breadth-face exactShare, macro-chapters 달러). 주당 금액은 센트로 떨어지지 않으면 셋째 자리까지 보여 준다(usdPerShareText).
- violated_rule: 표시된 숫자만으로 판정을 다시 계산할 수 있어야 한다.
- prevention: 화면 수치를 history.json에서 따로 계산해 대조하는 감사를 배치 마감 때 한 번 돌린다. 숫자 포맷 공용 함수로 모으는 일은 다음 배치로 남긴다.
- verification/residual: 로컬 화면에서 달러 '부담까지 +0.05%', 시장 폭 '49.7% · 50%까지 +0.3%p'를 확인. affected QA 통과.
- files: src/domain/briefing/market-read.js, src/domain/market/breadth/breadth-face.js, src/ui/components/breadth-board.js, src/domain/macro/macro-chapters.js, src/domain/shared/number.js

## P2788 - v60.75 - 교차 확인 가격에 전일 종가가 들어갔다 (2026-11-30)

- symptom/reproduction: 야후 응답에 현재가가 없을 때 전일 종가가 교차 확인용 '현재가'로 쓰여, 어긋난 시세가 확인된 것처럼 통과할 수 있었다.
- root_cause: _yahooCross가 regularMarketPrice가 없으면 chartPreviousClose로 대체했다.
- fix: 교차 가격은 regularMarketPrice만 쓴다. 없으면 교차 확인 없음으로 둔다(src/data/quality/quote-cross-source.js).
- violated_rule: C 원칙: 없는 값은 비워 두고 다른 값으로 채우지 않는다
- prevention: 시세 공급자 특성화 fixture에 현재가 없는 교차 응답 사례를 두었다.
- verification/residual: node scripts/ci-pipeline-semantics-check.mjs
- files: src/data/quality/quote-cross-source.js, scripts/fixtures/quote-providers/expected.json

## P2787 - v60.75 - 한국 종목 시세의 출처 순위가 지수 기호에만 적용됐다 (2026-11-30)

- symptom/reproduction: 관측 시각이 같거나 없는 한국 종목(.KS/.KQ)에서 네이버 값 대신 야후 값이 화면에 남을 수 있었다.
- root_cause: atomicSourceRank의 한국 판별식이 지수 기호(^KS11 등)만 잡아 종목 기호는 미국 순위(야후 우선)를 탔다.
- fix: 판별식을 /\.K[SQ]$/i 로 넓혀 한국 종목도 네이버를 야후보다 앞에 둔다(src/data/quality/atomic-quote.js).
- violated_rule: C 원칙: 같은 지표는 한 출처 규칙으로 정한다
- prevention: 시세 공급자 특성화 fixture에 한국 종목 동시각 사례를 두었다.
- verification/residual: node scripts/ci-pipeline-semantics-check.mjs
- files: src/data/quality/atomic-quote.js, scripts/fixtures/quote-providers/expected.json

## P2786 - v60.74 - 생산자가 js 표를 정규식으로 읽어 이름 6개가 잘리고 한국어 이름 3개가 앱과 달랐다 (2026-11-30)

- symptom/reproduction: 텔레그램 요약 생산자가 McDonald's, Lowe's, O'Reilly Automotive, Moody's, Casey's, BJ's Wholesale Club의 이름을 아포스트로피에서 잘라 읽어 그 이름으로는 게시글과 종목이 연결되지 않았다. 실적 브리프 생산자는 종목 이름 등록부에 두 번 적힌 키의 첫 값을 써서 NEE·SMR·TLN의 한국어 이름이 앱 화면(마지막 값)과 달랐다.
- root_cause: 두 생산자가 js/aio-data.js와 js/aio-core.js의 표를 각자 정규식으로 잘라 읽었다. 정규식은 이스케이프된 아포스트로피에서 멈추고, 같은 키가 두 번 있으면 자바스크립트와 반대로 첫 값을 골랐다. 등록부에는 25개 키가 두 번 적혀 있었다.
- fix: 두 생산자가 scripts/lib/classic-registries.mjs로 표를 평가해서 읽는다. 등록부의 중복 키 25개는 앞쪽 사본을 지웠다(평가한 등록부 553개 항목은 이전과 같다). 등록부를 읽지 못하면 영어 이름으로 조용히 넘어가지 않고 실패한다.
- violated_rule: 한 사실은 한 곳에서 읽는다
- prevention: 파이프라인 의미 픽스처가 아포스트로피 이름이 온전히 읽히는지, 중복 키가 마지막 값으로 읽히는지, 등록부에 같은 키가 두 번 적히지 않았는지 확인한다(v60.74).
- verification/residual: node scripts/ci-pipeline-semantics-check.mjs
- files: scripts/fetch-telegram-digest.mjs, scripts/fetch-event-briefs.mjs, scripts/lib/classic-registries.mjs, js/aio-core.js, scripts/fixtures/pipeline-semantics/producers.mjs, scripts/ci-event-briefs-check.mjs

## P2785 - v60.74 - 한국·미국 밖 시간대의 브라우저에서 한국 장 상태가 한 시간 어긋남 (2026-11-30)

- symptom/reproduction: 서머타임 전환 주간에 한국·미국이 아닌 시간대(예: 예루살렘)의 브라우저에서, 고전 스크립트의 한국 장 상태 판정이 3월 말 사흘 동안 한 시간 일찍 열리고 닫혔다.
- root_cause: js/aio-core.js의 DATE_ENGINE과 _getKrxSession이 브라우저 현지 시각에서 한국 시각을 다시 계산했고, 모듈 쪽 시장 달력과 다른 휴장일 표를 따로 들고 있었다.
- fix: 고전 쪽 달력 엔진과 세션 판정을 지우고, 시장 달력 모듈을 읽는 session-phase.js 한 곳이 미국·한국 장 상태를 정한다. 고전 스크립트는 같은 함수를 전역 이름으로 읽는다.
- violated_rule: 세션 날짜와 마감은 시장 달력 한 곳이 정한다
- prevention: ci-market-session-contract-check가 조기 폐장·수능일·서머타임 경계·등록되지 않은 해의 장 상태를 확인하고, ci-architecture-contract-check가 달력 표와 세션 시계의 두 번째 구현을 막는다(v60.74).
- verification/residual: node scripts/ci-market-session-contract-check.mjs
- files: src/domain/market/session/session-phase.js, src/app/market-session-globals.js, js/aio-core.js, js/aio-data.js, scripts/ci-market-session-contract-check.mjs, scripts/ci-architecture-contract-check.mjs

## P2784 - v60.74 - 동일가중 격차의 '20거래일'이 행 20개였다 (2026-11-30)

- symptom/reproduction: RSP와 S&P 500 종가 계열에 빠진 날이 있으면, 대형주 대 동일가중 격차가 20거래일이 아닌 더 긴 구간의 수익률 차이를 '20거래일'로 표기했다.
- root_cause: equalWeightGap(src/domain/market/breadth/equal-weight-gap.js)이 짝지은 행의 순번으로 20개를 세고, 그 사이의 거래소 세션 수를 확인하지 않았다.
- fix: 시작 행과 끝 행 사이의 미국 세션 수가 요청한 세션 수와 같을 때만 값을 내고, 다르면 값을 내지 않는다.
- violated_rule: n거래일 수익률은 거래소 세션으로 센다
- prevention: ci-esm-core-unit-check가 한 세션이 빠진 계열에서 값이 나오지 않는지 확인한다(v60.74).
- verification/residual: node scripts/ci-esm-core-unit-check.mjs
- files: src/domain/market/breadth/equal-weight-gap.js, scripts/ci-esm-core-unit-check.mjs

## P2783 - v60.73 - 이미 끊긴 신호로도 유료 AI 분석 요청이 나가고 abort 대기가 남음 (2026-11-29)

- symptom/reproduction: requestSharedReading(src/data/providers/shared-reading-request.js)에 이미 abort된 signal을 넘겨도 Worker /openai로 전체 유료 요청이 그대로 나갔다. 요청이 끝난 뒤에도 호출자 signal에 붙인 abort 대기가 지워지지 않았다.
- root_cause: addEventListener('abort')만 붙였다. 이미 끊긴 signal에는 abort 이벤트가 다시 오지 않으므로 요청의 controller가 끊기지 않았고, finally는 타이머만 지웠다. 공용 abort 연결(platform/http.js linkAbort)을 쓰지 않은 사본이었다.
- fix: 경로 확인 뒤 signal이 이미 끊겼으면 요청 없이 reason 'aborted'로 돌아간다. 요청의 abort 연결은 linkAbort로 바꿔, 호출자 abort는 'aborted', 시간 초과는 'provider-timeout'으로 구분하고 finally에서 release()로 타이머와 대기를 함께 지운다.
- violated_rule: 타임아웃·abort 연결은 platform/http.js linkAbort 한 곳이 맡는다
- prevention: ci-esm-core-unit-check가 끊긴 signal로 부르면 fetch가 0번이고 reason이 'aborted'인지, 요청 뒤 호출자 signal에 남은 abort 대기가 없는지 확인한다(v60.73).
- verification/residual: node scripts/ci-esm-core-unit-check.mjs
- files: src/data/providers/shared-reading-request.js, scripts/ci-esm-core-unit-check.mjs

## P2782 - v60.73 - 조기 폐장일(13:00 마감) 일봉이 16:15까지 '진행 중'으로 빠짐 (2026-11-29)

- symptom/reproduction: 미국 조기 폐장일(예: 2026-11-27, 13:00 ET 마감)에 마감 뒤에도 16:15 ET까지 그날 일봉이 완료되지 않은 봉으로 걸러져, 스크리너 가격 팩터·시장 폭·과거 이력 생산자가 전날 봉을 최신으로 읽었다.
- root_cause: isSessionComplete(src/domain/screener/price-factors.js)가 시장별 고정 마감 시각(미국 16:00 + 15분)만 썼다. 조기 폐장은 market-calendar의 halfDays에 이미 있었지만 읽지 않았다.
- fix: 미국·한국 세그먼트는 market-calendar의 그날 마감 시각을 읽어, 조기 폐장일에는 그 마감에 같은 15분 정산 여유를 더한 시각부터 완료로 본다. 평일 마감과 다른 시장은 그대로다.
- violated_rule: 세션 날짜와 마감은 시장 달력 한 곳이 정한다
- prevention: ci-esm-core-unit-check가 11/27 13:20 ET 완료, 13:05 ET 미완료, 평일 13:20 ET 미완료를 확인한다(v60.73).
- verification/residual: node scripts/ci-esm-core-unit-check.mjs
- files: src/domain/screener/price-factors.js, scripts/ci-esm-core-unit-check.mjs

## P2781 - v60.73 - 테마 상세 벤치마크 비교가 테마 ETF와 비교하고도 '당일은 시장보다 강했습니다'라고 씀 (2026-11-29)

- symptom/reproduction: 테마 상세의 'ETF·기준자산 벤치마크 비교'에서 테마 수익률을 그 테마의 대표 ETF(예: XLK)와 비교한 날에도 문장 끝이 '당일은 시장보다 강했습니다/약했습니다/시장과 비슷했습니다'였다. 비교한 것은 시장(SPY)이 아니라 그 ETF다.
- root_cause: 맺음말 세 개가 비교 대상과 무관한 고정 문구였다. 대표 ETF가 테마 자체일 때만 시장(SPY)과 비교하는데, 그 분기 밖에서도 같은 문구를 썼다.
- fix: themeBenchmarkRead(src/domain/themes/theme-day-read.js)가 맺음말에 실제 비교 대상을 넣는다: SPY와 비교할 때만 '시장', 그 밖에는 그 ETF 기호(조사 와/과 포함).
- violated_rule: 한 문장은 자기가 비교한 대상만 말한다(비교하는 두 수치는 같은 기준을 쓴다)
- prevention: ci-esm-core-unit-check가 ETF 비교 문장에 그 ETF 기호가 들어가고 '시장'이 없음을 확인한다(v60.73).
- verification/residual: node scripts/ci-esm-core-unit-check.mjs
- files: src/domain/themes/theme-day-read.js, src/ui/pages/themes/detail.js, scripts/ci-esm-core-unit-check.mjs

## P2780 - v60.72 - 과열 판정이 네 규칙으로 갈렸고, 지수 카드는 50일선 아래 먼 종가를 '기준선 부근'이라 읽음 (2026-11-29)

- symptom/reproduction: 기술적 분석 지수 카드의 '50일선 대비 변동폭 배수'가 -3배처럼 50일선 아래로 멀리 있는 종가에도 '(기준선 부근)'이라 적었다. 같은 종목에서 차트 표식의 '과열'은 8일 EMA +10%·4 ADR 선, 차트 근거 줄은 50일선 4/7배 띠, 체크리스트는 4배, 지수 카드는 종목 띠를 그대로 써 지수와 종목이 한 기준이 아니었다.
- root_cause: market-charts.js cardVerdict가 extensionStateFor를 직접 불렀는데, 이 함수는 2배 이하를 모두 near-base로 돌려 음수 배수도 '기준선 부근'이 됐다(bands.js extensionBand만 음수를 below로 나눴다). 과열 판정은 한 함수가 없어 chart-analysis 8일 EMA 선, 체크리스트, 카드가 각자 정했다.
- fix: technical/overextension.js overextension(multiple, { subject })가 하나의 과열 규칙이다: 배수(extensionMultiple), 띠(선 아래는 below), 과열(종목 4배 = RULES.technical.extension.extended, 지수 6배 = indexHot, 출처 1996636957129281701). 지수 카드, 대표 종목 카드, 종목 분석 차트의 근거 줄과 과열 표식, 셋업 체크리스트, bands.extensionBand(종목 화면), AI 기술 블록이 모두 이 함수를 읽는다. 8일 EMA의 과열 선(ema8.overheatPct·overheatAdr)은 지웠다.
- violated_rule: 한 사실, 한 규칙: 화면과 AI는 같은 판정 함수를 읽는다
- prevention: scripts/unit-cases/technical.mjs 9절: 종목 4배·지수 6배 과열, 음수 배수 below, 차트 표식·체크리스트·지수 카드가 같은 overextension을 읽음
- verification/residual: node scripts/unit-cases/technical.mjs; node scripts/ci-esm-core-unit-check.mjs
- files: src/domain/technical/overextension.js, src/domain/technical/definitions.js, src/domain/technical/chart-analysis.js, src/domain/technical/market-charts.js, src/domain/technical/bands.js, src/domain/technical/setup-coach.js, src/domain/rules/thresholds.js, src/ui/components/stock-chart.js, src/ai/context/technical-lines.js, scripts/unit-cases/technical.mjs

## P2779 - v60.72 - history.json의 BTC 열이 11/27부터 다른 열보다 하루 늦음: UTC 하루 종가가 다음 날 행에 실림 (2026-11-29)

- symptom/reproduction: history.json 11/27 행의 BTC는 11/26 종가(60,494.71)를 보관 복사로 들고 있었고, 11/27 UTC 하루 종가(59,866.37)는 11/28 행에, 11/28 종가는 11/29 행에 있었다. 같은 행의 다른 열(S&P 500, 원/달러, 코스피)은 그 날짜 세션이라 BTC만 한 행 밀렸다. 11/26 이전 행은 일봉 백필로 자기 날짜에 있었다.
- root_cause: BTC 일봉은 00:00Z에 닫혀 그 UTC 하루의 어떤 실행보다 늦다. 시장 레인은 그 종가를 다음 날 실행의 '이전 완료 종가'로만 읽고 실행 날짜(UTC) 행에 넣었고, keepDisplacedSessions는 오늘 행의 값이 다른 세션으로 바뀔 때만 자기 세션 행으로 옮겼다. 그래서 세션 D가 D+1 행의 주인이 됐고, BTC는 미국 세션 열이 아니라 보관 복사 백필(heldUsSessionFields)도 걸리지 않았다.
- fix: history.mjs keepEarlierSessionReads: 업서트 전에 이번 실행의 이전 완료 종가가 오늘보다 이른 세션이고 어느 행도 그 세션을 갖지 않으면 keepInSessionRow로 그 세션 날짜 행에 쓴다(그 행의 다른 세션 보관 복사는 대체). holdRepeatedSessions가 오늘 행 값을 보관 복사로 표시한다. 이미 주인이 있는 세션(주말 행의 미국 종가)은 건드리지 않는다.
- violated_rule: 한 사실은 한 기준일과 한 계산으로 말한다(P2773과 같은 계열).
- prevention: scripts/unit-cases/producer-dates.mjs: 'v60.72 the BTC close of 11/27 is filed on the 11/27 row, replacing the held 11/26 copy', 'v60.72 the 11/28 row holds that close as a copy of 11/27', 'v60.72 a session another row already owns (S&P 500 11/27) is left where it is', 키퍼 없는 대조군은 11/27 행이 11/26 값.
- verification/residual: node scripts/unit-cases/producer-dates.mjs PASS; ci-history-session-model-check, ci-history-field-time-contract-check PASS; 현재 history.json에 두 실행(11/28, 11/29)을 재연한 결과(11/27=59,866.37, 11/28=59,321.42, 11/29 보관 복사)로 ci-history-field-time-contract-check, ci-artifact-semantics-check, ci-lookahead-check, ci-history-access-check PASS(검사 뒤 public-data 되돌림). 다음 refresh-data 실행 뒤 BTC 행 세션 날짜가 행 날짜와 같은지 확인.
- files: scripts/producer/history.mjs, scripts/unit-cases/producer-dates.mjs

## P2778 - v60.72 - 2년물 − 기준금리 중간값이 시장 상태에서는 11/25(+74bp), 매크로·금리와 환율에서는 11/27(+0.82%p)로 서로 다른 날 값 (2026-11-29)

- symptom/reproduction: 11/27 마감 뒤 시장 상태의 금리 경로 줄은 macro-history.json의 FRED DGS2(마지막 관측 11/25, 4.61%)로 '2년물 − 기준금리 중간값 +74bp(11/25)'를 썼고, 매크로와 금리와 환율의 정책 금리 판정은 data.json macro.dgs2(미 재무부 11/27, 4.69%)로 +0.82%p를 썼다. 같은 사실이 화면마다 다른 날짜와 값이었다.
- root_cause: macro-merge.mjs는 미 재무부 par curve가 FRED보다 새 날짜면 data.json의 dgs2·dgs5·dgs10·dgs20·dgs30을 재무부 값으로 올리지만, macro-history.json 레인(producer/macro-history.mjs)은 FRED H.15 관측만 실었다. FRED는 같은 재무부 par yield를 하루이틀 늦게 올리므로(11/17~11/25 값이 소수 둘째 자리까지 같음) 이력의 마지막 날짜가 data.json보다 늦었다.
- fix: macro-history.mjs withTreasuryTail: 일별 만기(1개월~30년) 시리즈마다 마지막 FRED 관측 뒤 날짜의 재무부 행을 붙이고 officialTail(출처·시작·끝)로 표시한다. fetch-data.mjs는 macro-merge와 같은 planeFresh('treasury') 판정을 거친 재무부 면을 이력 레인에 넘긴다. 꼬리는 이전 꼬리와 새 재무부 면에서 매번 다시 만들고(월초 면에 없는 날도 유지), FRED가 그 날짜를 올리면 FRED 값으로 바뀐다.
- violated_rule: 한 사실은 한 기준일과 한 계산으로 말한다(P2773·P2772와 같은 계열).
- prevention: scripts/unit-cases/producer-dates.mjs: 'v60.72 the 2-year history ends on the Treasury date', 'v60.72 the policy-path gap on 시장 상태 is the 매크로 gap on the same date'(policyPathOf와 policyPricing 대조, 꼬리 없는 대조군은 11/25), 월초 면·FRED 따라잡음·면 없음 경우.
- verification/residual: node scripts/unit-cases/producer-dates.mjs PASS; 현재 data.json 재무부 면으로 만든 macro-history.json에서 ci-lookahead-check, ci-metric-consistency-check, ci-market-story-check, ci-artifact-semantics-check, ci-screen-reading-check, ci-sentence-claim-replay-check, ci-crash-replay-check PASS(검사 뒤 public-data 되돌림). 다음 refresh-data 실행 뒤 시장 상태 금리 경로 줄 날짜가 매크로 정책 금리 판정 날짜와 같은지 확인.
- files: scripts/producer/macro-history.mjs, scripts/fetch-data.mjs, scripts/unit-cases/producer-dates.mjs

## P2777 - v60.71 - 30주 단계가 끝나지 않은 주의 종가를 주봉 종가로 읽음 (2026-11-29)

- symptom/reproduction: 지수 카드와 종목 차트의 30주 단계가 월~목 사이 그날 종가를 그 주의 주봉 종가로 써, 주가 끝나기 전에 단계가 바뀔 수 있었다.
- root_cause: weeklyCloses가 진행 중인 주의 마지막 일봉을 그 주의 종가로 넣었고, 주가 끝났는지는 보지 않았다.
- fix: weeklyCloses는 금요일 일봉이 들어온 주까지만 돌려준다. 금요일이 휴장인 주는 다음 주 첫 일봉이 들어오면 포함된다.
- violated_rule: 판정은 종가 기준이다: 주 단위 규칙은 끝난 주만 읽는다.
- prevention: 단위 사례가 수요일까지의 일봉에서 그 주가 빠지고 금요일 일봉이 들어오면 포함되는지 본다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs (scripts/unit-cases/verdict-list.mjs); node scripts/ci-chart-scenarios-fixture.mjs
- files: src/domain/technical/definitions.js

## P2776 - v60.70 - AI 대화 저장을 켤 때 저장에 실패해도 '저장을 켰습니다'로 표시했다 (2026-11-29)

- symptom/reproduction: 저장 공간이 막혀 있거나 가득 찬 기기에서 대화 저장을 켜면 성공 문구가 나왔지만 대화는 남지 않았다. 동의 문구는 최근 대화만 전송된다고 했는데, 같은 종목·테마를 물으면 예전 대화 일부도 함께 전송됐다.
- root_cause: 동의 저장 경로가 동의 기록과 첫 대화 저장의 결과를 확인하지 않았다. 동의 문구는 예전 대화 회상 기능이 붙기 전 범위로 남아 있었다.
- fix: 동의와 첫 저장 결과를 읽어 실패하면 실패 문구를 보인다. 동의 문구에 예전 대화의 관련 질문과 답 앞부분(최대 3개)이 전송된다는 것을 적었다.
- violated_rule: 실패를 성공으로 표시하지 않는다; 서버로 나가는 범위는 동의 문구와 같아야 한다
- prevention: 소스 수준 검사는 추가하지 않았다(실화면 확인 항목).
- verification/residual: 실화면 확인: 저장 공간을 막은 상태에서 저장 켜기 → 실패 문구
- files: src/ui/components/chat-sessions.js

## P2775 - v60.70 - 리서치 메모가 탭 두 개에서 서로를 덮어썼다 (2026-11-29)

- symptom/reproduction: 탭 두 개를 열어 두고 한쪽에서 메모를 저장한 뒤 다른 쪽에서 저장하거나 지우면, 먼저 저장한 메모가 사라지거나 지운 메모가 되살아났다.
- root_cause: 저장소가 처음 읽은 목록을 메모리에 들고 있다가 그 목록 전체를 다시 썼다. 다른 탭이 그 사이에 쓴 내용을 읽지 않았다.
- fix: 목록 조회·저장·삭제·삭제 취소 직전에 저장된 목록을 다시 읽는다.
- violated_rule: 사용자 기기 저장 데이터는 쓰기 전에 현재 저장 상태를 기준으로 한다
- prevention: ci-reference-adoption-contract-check가 같은 저장소를 공유하는 두 스토어로 저장·삭제를 번갈아 실행해 양쪽 메모가 남는지 본다.
- verification/residual: node scripts/ci-reference-adoption-contract-check.mjs
- files: src/data/research-snapshots.js

## P2774 - v60.70 - 테마 화면의 스크리너 링크가 다른 시장을 열거나 테마 종목 일부만 보여 줬다 (2026-11-29)

- symptom/reproduction: 스크리너가 한국 시장에 있을 때 미국 테마의 '스크리너에서 종목 보기'를 누르면 한국 시장 그대로 0건이 나왔고, 미국 시장에서도 헬스케어 테마 52종목 중 4종목만 나왔다. 한국 테마는 업종 필터로만 넘어갔다.
- root_cause: 링크가 테마 이름을 검색어 문자열로만 넘겼다. 스크리너는 그 문자열을 테마 별칭으로 풀어야 했는데, 부트스트랩이 항상 readAliases를 넘겨 테마 별칭을 합치는 분기가 실행되지 않았고, 시장도 전달되지 않았다.
- fix: 테마 링크가 테마 id·시장·이름을 형식 있는 맥락으로 넘긴다. 스크리너는 그 시장을 고르고 테마 화면이 세는 것과 같은 구성 종목 목록으로 표를 좁히며, 지울 수 있는 칩으로 표시한다. 별칭 읽기는 항상 테마 별칭을 합친다.
- violated_rule: 화면 사이 이동은 같은 대상을 같은 정의로 보여 준다 (PRODUCT.md 화면 연결)
- prevention: ci-screener-market-fixture가 테마 범위로 넘어왔을 때 시장 선택과 구성 종목 수를 고정한다.
- verification/residual: node scripts/ci-screener-market-fixture.mjs; 실화면: 스크리너 한국 시장 상태에서 미국 헬스케어 테마 링크 → 미국 시장, 칩 '테마 헬스케어 52종목', 52행
- files: src/ui/pages/screener/page.js, src/ui/pages/screener/filters.js, src/ui/pages/screener/table.js, src/ui/components/theme-playbook-view.js, src/domain/market/story/page-flow.js

## P2773 - v60.68 - 조기 마감일(11/27) 뒤 화면마다 다른 날 값이 같은 종가인 것처럼 나감: 종목 일봉 11/25 정지, VIX 등락 -11.2%, 6개월 저점 오기, 기준일 섞인 금리 문장 (2026-11-28)

- symptom/reproduction: 11/27 미국 조기 마감과 한국 마감 뒤 실서비스를 화면별로 읽은 결과. 기술적 분석과 종목 화면의 미국 종목·ETF 일봉이 11/25에서 멈춰 NVDA가 위에는 $150.49(+0.8%), 차트 설명에는 '11/25 종가 $149.30'으로 나왔다. 오늘 화면 VIX 타일은 -11.16%, 브리핑은 -15.8%. 시장 상태는 '최근 6개월 가장 낮은 종가는 11/5 26,630'이라 했는데 11/20 종가가 25,029였다. 브리핑은 '11/27 종가 … 미국 2년 금리 -2bp, 10년 실질금리 -6bp'(11/25 관측값)를 날짜 없이 묶었고, 5거래일 흐름 그림은 11/20부터 그리면서 설명은 11/19부터의 변화(+1.7%)였다. 금리와 환율 AI 읽기의 하이일드 5거래일 +25bp는 화면의 +30bp와 달랐다. 한국 탭은 코스닥 +8.1%인 날 '지수 하락이 종목 전반으로 퍼지는지'라고 썼고, 뉴스 중요 5건에 한국 급등 보도가 없었다. 매크로 지표 탭은 브렌트 91.80달러(11/24 현물)를 날짜 없이 보였다.
- root_cause: 값을 정하는 자리가 화면마다 따로였다. (1) 일봉: 야후가 조기 마감일 최신 일봉의 종가를 비워 보내면 barsFromYahoo가 그 봉을 버렸다. (2) 전일 대비: 발행 스냅샷과 그 값을 붙드는 경로가 제공처의 전일값을 그대로 썼고, 종가 기록으로 고치는 검사는 휴장일이 사이에 있으면 물러났다. (3) 저점: 최근 10거래일을 뺀 구간의 최저를 '최근 6개월 최저'라 불렀다. (4) 묶음 문장: 가족 구성원의 관측일을 보지 않고 대표 사실의 날짜 하나를 앞에 붙였다. (5) 그림: 그리는 구간(5개 종가)과 변화를 재는 구간(6개 종가)이 달랐다. (6) 프로듀서의 5거래일 변화는 휴장일 관측을 한 세션으로 셌다. (7) 한국 탭 후속 문장은 그날이 아니라 20거래일 방향을 따랐다. (8) 지수는 종목 기호가 없어 그 마감 보도가 원장의 움직임에 묶이지 못했다.
- fix: 일봉 정규화 한곳(chart-bars.js)에서 종가가 빈 최신 봉을 같은 세션의 정규장 마지막 가격으로 채운다. 미국 지수의 전일 대비는 발행 스냅샷을 화면에 옮길 때와 실시간 시세를 붙들 때 모두 종가 기록을 기준으로 하고(거래소 달력으로 직전 세션 판정), 기록이 늦게 도착하면 스냅샷을 한 번 더 적용한다. 홈 지수 띠는 마감 뒤 정규장 종가를 쓴다. 6개월 저점은 최신 세션 직전까지의 최저이고 거리는 종가에서 아래로 잰다. 묶음 문장에서 다른 날 관측된 구성원은 자기 날짜를 단다. 5거래일 흐름은 변화의 출발 종가부터 그린다. 프로듀서의 일별 변화는 미국 세션만 센다. 한국 탭 후속 문장은 그날 등락을 따른다. 원장이 주요 이상으로 매긴 지수 움직임은 제목에 그 지수를 쓴 보도와 묶어 중요 뉴스 순위에 반영한다. 매크로 묶음 줄의 일별 값은 날짜를 단다. 인용한 기사 제목 줄은 한 부품(reportLine)이 그리고 source-headline으로 표시한다.
- violated_rule: 한 사실은 한 기준일과 한 계산으로 말한다(P2772와 같은 계열).
- prevention: 단위 검사가 여덟 경우를 고정한다: 빈 종가 봉 채움과 다른 세션 시세 거부, 휴장일을 건넌 전일 종가 기준, 최근 2주 안의 6개월 저점, 다른 날 구성원의 날짜 표시, 그림과 변화의 같은 구간, 지수 이름 보도의 순위 반영, 세션만 세는 5거래일 변화.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs
- files: src/data/chart-bars.js, src/domain/market/session/quote-basis.js, src/data/quote-basis.js, src/legacy/market-snapshot-bridge.js, src/ui/components/home-index-strip.js, src/domain/market/indices/index-levels.js, src/domain/briefing/day-account.js, src/domain/briefing/briefing-report.js, src/domain/briefing/news-picks.js, src/domain/market/regime/regime-scenarios.js, src/domain/market/story/screen-tie.js, src/ui/components/macro-board.js, src/ui/components/home-day.js, src/ui/components/briefing-day.js, scripts/lib/macro-sources.mjs, scripts/producer/fred.mjs

## P2772 - v60.66 - 같은 사실을 화면·채팅·카드가 서로 다른 기준일과 분모로 읽은 일곱 곳 (X 북마크 재검토의 재현 반례) (2026-11-27)

- symptom/reproduction: ① 채팅이 이전 종가의 시장 조사를 '오늘 화면과 같은 글'로 받았다(화면은 기준 종가가 다르면 숨김). ② 이전 종가에서 이월된 스크리너 행이 오늘 날짜의 추세 템플릿·돌파 대기 집계와 후보에 들어갔다. ③ 기준 지수가 한 세션 늦을 때 차트의 템플릿 상대강도 조건은 통과, 스크리너는 확인 불가였다. ④ 갱신에 실패해 남은 옛 SOFR가 '오늘 SOFR'로 현금 비교에 쓰였다. ⑤ 평소 비율이 없는 기록의 중간 하락 비율이 %로 나갔다(가능성 줄은 건수만 쓰는 규칙). ⑥ 저점 뒤 최고 종가와 같은 값으로 마감한 날이 '0%를 되돌렸습니다'로 읽혔다. ⑦ 주간 일정이 AMD를 이미 보여 주면 같은 시각 묶음 'AMD · MU' 전체가 빠져 MU 실적이 사라졌다. 그 밖에 가격만 보고 '돈은 미국 국채로 갔습니다'라고 자금 이동을 단정했고, 출처 주소 없는 조사 값이 발행 검사는 못 넘어도 읽는 쪽에서는 그대로 나왔다.
- root_cause: 판정의 기준일·분모·결측 처리를 소유 모듈이 아니라 소비처마다 따로 정했다: 조사 문맥은 화면의 basis 인자를 넘기지 않았고, 후보 보드는 날짜를 표시에만 썼으며, 차트는 날짜를 붙인 이전 비교를 오늘 조건에 넣었다. 문구는 값의 관측일과 무관한 낱말('오늘')과 가격에서 읽을 수 없는 주어('돈')를 썼다.
- fix: 조사 문맥이 화면과 같은 closeBasis로 기준 종가를 확인해 이전 세션 조사는 그 세션의 글로 이름 붙여 넘긴다. 후보 보드는 다수 행의 세션만 집계하고 이월 행 수(carried)를 따로 센다. 차트 템플릿의 상대강도 조건은 공통 종가가 최신일 때만 판정한다. 갱신 실패로 남은 SOFR는 현금 비교에 쓰지 않고, 문구는 금리와 관측일만 적는다. 평소 비율 없는 하락 기록은 건수만 적는다. 공동 최고 종가는 새 고점으로 읽는다. 주도주 실적 줄은 이미 보인 이름만 빼고 남긴다. 자산 관계 문장은 가격 사실만 말하고, 조사 값 읽기는 https 출처 없는 행을 건너뛴다.
- violated_rule: 한 사실은 한 소유자가 판정하고 소비처는 그 판정을 읽는다(구조 우선). 결측과 미충족을 구분한다.
- prevention: 각 반례를 소유 모듈의 검사에 고정 입력으로 넣었다(조사 기준 종가, 이월 행 1개가 섞인 보드, 지수 한 세션 지연 차트, stale SOFR, 평소 비율 없는 하락 기록, 공동 최고 종가, 같은 시각 실적 묶음, 출처 없는 조사 행).
- verification/residual: node scripts/ci-esm-core-unit-check.mjs; node scripts/ci-decision-frame-check.mjs; node scripts/ci-market-investigation-check.mjs; node scripts/ci-research-reference-check.mjs; node scripts/ci-scenario-guidance-fixture.mjs
- files: src/ai/context/investigation-context.js, src/domain/technical/setup-board.js, src/ui/components/setup-board-view.js, src/domain/technical/chart-analysis.js, src/domain/market/regime/macro-crossroads.js, src/domain/scenarios/decision-frame.js, src/domain/entity/stock-session-tie.js, src/ui/components/home-ahead.js, src/domain/macro/cross-asset-relations.js, src/domain/research/reference.js

## P2771 - v60.61 - 뉴스 카드 사실 줄이 금 전망 기사에 Dollar Tree 실적을 붙임 (2026-11-27)

- symptom/reproduction: "Gold Outlook: Dollar fatigue opens the door to a squeeze" 카드에 Dollar Tree(DLTR) 실적 줄(EPS·매출)이 수치로 붙었다. 사실 줄이 붙은 4건 중 1건이 틀린 연결이었다.
- root_cause: earnings-context.js가 회사 이름의 첫 낱말만으로도 회사를 찾는데("Micron beats"), 통화 낱말 Dollar가 일반 낱말 목록(GENERIC_FIRST)에 없었고 outlook이 실적 낱말이라 두 조건이 함께 통과했다.
- fix: GENERIC_FIRST에 dollar를 넣어 첫 낱말만으로는 Dollar Tree·Dollar General을 가리키지 않게 했다. 전체 이름("Dollar Tree beats")과 티커는 그대로 잡는다.
- violated_rule: 티커 추정 금지(AGENTS.md 제품 결정)
- prevention: ci-esm-core-unit-check에 금 전망 제목은 줄이 없고 전체 이름 제목은 DLTR로 잡히는 사례를 넣었다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs 통과; 로컬 뉴스 화면에서 해당 카드에 실적 줄이 없음을 확인.
- files: src/domain/news/earnings-context.js, scripts/ci-esm-core-unit-check.mjs

## P2770 - v60.58 - 한국장 개장 뒤 코스피 등락이 0.00%로 표시, 전날 금·달러 움직임이 오늘의 핵심으로 표시, 조기 마감 공지 없음 (2026-11-26)

- symptom/reproduction: 11/26 09:51 KST 오늘 화면의 코스피 칸이 4,804.38에 등락 0.00%를 냈다(직전 종가 4,697.51 대비 실제 +2.28%). 같은 화면 '오늘의 핵심'과 브리핑 '지난 24시간'은 11/25 마감이라는 제목 아래 '11/24 종가 금 -2.5%, 은 -5.5%'와 '11/24 종가 달러지수 -0.5%'를 주요 항목으로 올렸다. 11/27 미국 증시 13:00 조기 마감은 어느 화면에도 미리 나오지 않았고, 11/26 휴장은 브리핑 일정에만 있고 오늘 화면에는 없었다.
- root_cause: 개장 뒤 약 두 시간 동안 시세 제공처의 직전 일봉 종가가 비어 스냅샷의 등락이 null로 발행되는데, 코스피 칸이 Number(null)을 0으로 읽었다. 선물과 달러지수는 정산 일봉이 미국 주식 마감 3.4~5.4시간 뒤(한국 시간 10:25~12:55)에야 나와, 그 전까지 하루 원장의 최신 값이 한 세션 전인데 원장은 그 날짜를 미국 세션 날짜와 비교하지 않고 크기만으로 순위를 매겼다. 일정은 거래소 달력의 휴장만 읽고 조기 마감(halfDays)은 읽지 않았고, 오늘 화면의 다음 일정은 달력을 읽지 않는 다른 목록이었다.
- fix: 코스피 칸은 등락이 없는 시세를 직전 확정 종가 대비로 계산하고, 종가도 없으면 등락을 비운다. 하루 원장은 미국 세션보다 하루 뒤진 선물·달러 종가에 sessionBehind를 붙이고 주요 항목 아래(minor)로 내린다(날짜 표기는 그대로). 거래소 달력에서 앞으로 나흘의 휴장·조기 마감을 읽는 session-notice 모듈을 만들어 오늘 화면 날짜 줄에 싣고, 브리핑 일정에 조기 마감 행(그 세션 날짜, 끝나는 한국 시간)을 추가했다.
- violated_rule: 없는 값은 없다고 말한다; 기준일이 다른 값을 같은 날의 이야기로 내세우지 않는다
- prevention: 코스피 칸의 null 등락, 한 세션 뒤진 선물 종가의 순위, 추수감사절 주간의 휴장·조기 마감 문장을 단위 검사로 고정했다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs; node scripts/ci-market-session-contract-check.mjs
- files: src/ui/components/daily-loop.js, src/domain/market/day/facts.js, src/domain/market/session/session-notice.js, src/domain/briefing/schedule.js, src/ui/components/home-regime.js

## P2769 - v60.57 - 내용이 그대로인 파일을 죽은 파일로 읽음: 지수별 가격 온도가 주말 뒤 '자료 없음'으로 꺼지고, AI 시황 글이 빅테크 현금흐름 문장을 잃음 (2026-11-25)

- symptom/reproduction: 11/9(월) 14:23~16:24 KST 두 시간 동안 시장 상태의 지수별 가격 온도가 모든 지수를 오래된 자료로 보고 '최신 종가 자료가 없어 현재 냉각·과열 여부를 판단하지 않습니다'를 냈다(파일은 정상, 11/7 05:23Z 이후 새 종가가 없어 내용이 50시간 같았을 뿐). 11/25 07:16Z부터 AI 시황 글 입력에서 빅테크 영업현금흐름·설비투자 문장이 빠졌다(마지막 공시 변화 11/15에서 열흘). 신선도 원장에서는 대만 월매출이 수집이 매번 성공하는데도 계속 '지연', 주간 결과표 두 개가 일주일에 닷새 '지연'으로 찍혀 감시 경고가 매 실행 떴다.
- root_cause: 발행 단계는 내용이 같으면 올라가 있는 바이트를 그대로 두므로(skipUnchanged) 파일 자체 시각 generatedAt은 '내용이 마지막으로 바뀐 때'다. 온도 판정(staleMarketIds)과 AI 입력(cashflowContextLines)은 그 시각으로 '생산기가 살아 있는가'를 판단했다. 대만 월매출 생산기는 숫자가 같으면 스스로 쓰지 않아 원장이 실행 확인(checkedAt)을 남기지 못했고, 주간 생산기 셋은 계약에 일간 주기로 적혀 있었다. P2768에서 화면 한 곳만 고치고 같은 읽기 방식을 전수 확인하지 않았다.
- fix: 생존 판단을 원장 등급 하나로 모았다: 계약에 ledgerFileState(파일 등급)와 unchangedArtifactUsable(원장 등급 우선, 등급을 모를 때만 자체 시각)을 두고, 브라우저 판독기와 새 생산기용 판독기(scripts/lib/published-freshness.mjs)가 같이 쓴다. 온도 판정은 원장 등급을 인자로 받고 자체 시각은 4일 폴백으로만 남겼다. AI 시황·화면별 AI 입력의 빅테크 현금흐름은 usableBigtechCashflow 한 곳을 거친다. 대만 월매출 생산기는 수집에 성공하면 항상 쓰고 '변화 없음' 판단은 발행 단계가 한다. 주간 생산기 셋의 예상 주기를 7일로 고쳤다.
- violated_rule: 결함을 고치면 같은 종류를 전수 확인하고 옛 코드에서 실패하는 검사로 닫는다
- prevention: ci-artifact-refresh-path-check가 파일 자체 시각을 파싱하는 모든 파일을 목록과 대조한다(목록 밖이면 실패, 원장 등급을 쓰라는 안내). 주말 50시간 실제 사례와 11일 지난 공시 사례를 단위 검사로 고정했다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs; node scripts/ci-event-briefs-check.mjs; node scripts/ci-tw-monthly-revenue-fixture.mjs; node scripts/ci-artifact-refresh-path-check.mjs; node scripts/ci-data-boundary-fixture.mjs — 통과. 대만 월매출·주간 생산기 원장 등급은 다음 정기 실행 뒤 확인.
- files: src/data/contracts/artifact-freshness.js, src/data/freshness.js, src/data/bigtech-cashflow.js, src/domain/market/sentiment/market-temperature.js, src/ui/components/market-temperature.js, scripts/lib/published-freshness.mjs, scripts/producer/earnings-context.mjs, scripts/producer/screen-readings.mjs, scripts/fetch-tw-monthly-revenue.mjs, scripts/ci-artifact-refresh-path-check.mjs

## P2768 - v60.57 - 매크로 AI 과잉투자 갈림길의 빅테크 설비투자 문장이 마지막 공시 변화 열흘 뒤 사라짐 (2026-11-25)

- symptom/reproduction: 매크로 갈림길 카드의 '투자 자금 여력' 문장(빅테크 5개사 설비투자 ÷ 영업현금흐름)이 11/25부터 보이지 않았다. 수집은 6시간마다 정상으로 돌고 있었다.
- root_cause: 화면이 파일의 generatedAt이 10일 넘으면 숨겼는데, 이 파일은 분기 공시라 내용이 몇 주씩 같고 게시 단계가 시각만 바뀐 실행은 기존 바이트를 유지한다(skipUnchanged). generatedAt은 내용이 마지막으로 바뀐 시각이지 수집이 살아 있는지가 아니다.
- fix: 빅테크 현금흐름 묶음 값을 읽는 한 곳(src/data/bigtech-cashflow.js)을 두고, 수집이 살아 있는지는 신선도 원장(checkedAt)으로 판단한다. 원장이 아직 없을 때만 파일 자체 시각을 쓴다. 매크로 갈림길과 AI 공급망 주문 줄이 같은 판독기를 쓴다.
- violated_rule: 신선도는 producedAt(내용)과 checkedAt(수집) 두 시계로 본다(artifact-freshness 계약)
- prevention: skipUnchanged 산출물의 화면 쪽 나이 판단은 readArtifactFreshness를 거친다; 내용 시각 10일이 지났어도 오늘 확인된 파일은 보이고, 수집이 멈춘 파일은 숨는 것을 단위 검사로 고정
- verification/residual: node scripts/ci-tw-monthly-revenue-fixture.mjs
- files: src/data/bigtech-cashflow.js, src/ui/components/macro-crossroads.js

## P2767 - v60.55 - AI 시황 글이 동일가중의 5거래일 등락(-0.8%)을 11/24 하루 등락으로 씀 (실제 +0.5%) (2026-11-25)

- symptom/reproduction: 공개된 AI 시황 글 첫 문장이 '나스닥100은 11/24 -2.0%로 동일가중 -0.8%보다 더 내렸고'라고 씀. 동일가중은 그날 +0.5%였고 -0.8%는 5거래일 등락
- root_cause: 수치 검증이 숫자가 사실 묶음에 있는지만 보고 어느 지수의 어느 기간 값인지는 보지 않아, 같은 지수의 다른 기간 수치가 세션 날짜 아래에 붙어도 통과함
- fix: 세션 날짜 아래 지수 등락률을 그 세션 값에 묶어 검사하는 sessionMoveIssues를 시황 글과 화면별 AI 글 검증에 추가
- violated_rule: R3 (화면에 나간 수치는 그 대상과 기간의 값이어야 한다)
- prevention: 사실 묶음의 최근 세션 줄을 기준으로, 그 날짜를 말하는 문장에서 지수 이름 바로 뒤 등락률이 세션 값과 다르면 차단(session-move-mismatch). 시황 글과 화면별 AI 글 검증 양쪽에 적용. 자기 기간(5거래일·고점 대비)을 밝힌 수치와 다른 상품(SOXX)은 대상 아님
- verification/residual: node scripts/ci-data-pipeline-contract-check.mjs (v60.55 session-move 검사: 실제 문장 재현 포함)
- files: scripts/lib/market-analysis-validate.mjs, scripts/lib/screen-reading.mjs, scripts/ci-data-pipeline-contract-check.mjs

## P2766 - v60.52 - A 대 B 비교 다섯 곳이 두 쪽 끝 세션이 다를 때 한쪽의 이전 값을 그대로 썼다 (2026-11-24)

- symptom/reproduction: SOXX 종가가 S&P 500보다 한 세션 늦으면 시나리오의 SOXX − S&P 500 20거래일이 -30.0%p로 읽혀 'AI 투자 꺾임' 조건을 채웠다(공통 날짜로는 0.0%p). 차트 상대강도는 어제 지수 종가를 오늘 종목 종가와 비교해 +10%p를 냈다(같은 날이면 -10%p). 실적 반응은 기준일 지수 봉이 없으면 더 이른 종가로 지수 움직임을 재서 '시장 동반'으로 뒤집혔고, 첫 거래일 봉이 없으면 그다음 봉을 '발표 후 첫 거래일'로 적었다. AI 기술 블록은 '차트 화면과 같은 완료 봉 기준' 머리 아래 하루 전 스크리너 RSI를 적었다.
- root_cause: 두 계열의 변화를 각자의 마지막 값에서 계산(pctOver 각각, 지수 ≤3일 허용, 시작일 비정확 일치, 다음 봉=첫 세션, 행 세션 미대조)하고 빼거나 비교해, 한쪽이 늦을 때 두 창이 서로 다른 날짜에 끝났다.
- fix: macro-crossroads pairedGap: 날짜로 짝지은 계열의 마지막 날이 S&P 500(10년물) 마지막 날과 같을 때만 SOXX − S&P 500·10년물 − 기대인플레이션 20거래일 차이를 계산하고, 아니면 비우고 SOXX 가격 문장에 두 날짜와 보류를 적는다. chart-analysis: 상대강도의 끝은 지수와 종목이 같은 날 종가인 마지막 봉, 그 날짜(rsAsOf)를 '…지수 종가까지'로 적고 6개월 창 안에 없으면 비운다; 상대강도선은 그 뒤 봉을 비운다. reaction-read benchMove: 시작·끝 모두 그 세션의 종가. event-briefs: releaseSession이 거래소를 싣고, 첫 거래일은 그 거래소 달력의 첫 세션; 그 봉이 없으면 firstPct 없이 최근 봉까지의 누적과 날짜만 낸다. technical-lines statedRsi: 행 세션이 차트 마지막 봉일 때만 스크리너 RSI.
- violated_rule: 원칙 1 — 숫자는 원천의 같은 세션에서 오고, 없으면 비워 둔다.
- prevention: 비교의 두 끝은 같은 세션이어야 하고, 한쪽이 없으면 날짜와 함께 보류한다; 각 모듈의 검사가 한쪽이 한 세션 늦은 합성 사례에서 옛 코드로 실패한다.
- verification/residual: node scripts/ci-scenario-guidance-fixture.mjs, node scripts/ci-event-briefs-check.mjs, node scripts/ci-esm-core-unit-check.mjs(새 assertion 구간), node scripts/ci-judgement-rule-redesign-check.mjs — 새 assertion은 각각 HEAD 모듈로 바꿔 돌려 실패를 확인함.
- files: src/domain/market/regime/macro-crossroads.js, src/domain/technical/chart-analysis.js, src/domain/briefing/reaction-read.js, src/domain/briefing/event-briefs.js, src/ai/context/technical-lines.js, scripts/ci-scenario-guidance-fixture.mjs, scripts/ci-judgement-rule-redesign-check.mjs, scripts/ci-esm-core-unit-check.mjs, scripts/ci-event-briefs-check.mjs

## P2765 - v60.52 - 스크리너 순위 밖 '가격 고정' 행이 관측하지 않은 원인(인수 진행)을 이유로 적음 (2026-11-24)

- symptom/reproduction: 순위 셀 설명이 '인수 진행 등으로 가격이 고정돼 순위에서 제외'라고 적었지만, 규칙은 60일 연 변동성 8% 이하·하루 평균 폭 1% 이하만 본다. 인수 여부는 어디서도 읽지 않는다.
- root_cause: POPULATION_EXCLUSION_TEXT.pinned가 규칙이 흔히 잡아내는 사례(현금 인수)를 관측 사실처럼 적었고, 문장이 RULES.rankingPopulation.pinned 임계값을 읽지 않았다.
- fix: src/domain/screener/row-presentation.js: pinned 문장이 RULES.rankingPopulation.pinned 임계값을 읽어 관측만 말한다('60일 연 변동성 8% 이하·하루 평균 폭 1% 이하로 가격이 거의 움직이지 않아 순위에서 뺐습니다.'). 짧은 꼬리표는 '가격 정체'.
- violated_rule: 원칙 1 — 사실이 맞아야 한다. 원인은 관측한 것만 말한다.
- prevention: ci-screener-presentation-check가 순위 셀 설명에 임계값 문장이 있고 '인수'가 없는지 본다.
- verification/residual: node scripts/ci-screener-presentation-check.mjs
- files: src/domain/screener/row-presentation.js, scripts/ci-screener-presentation-check.mjs

## P2764 - v60.52 - 시나리오 판단 틀의 가능성 줄과 AI 기회비용 줄이 틀린 글자를 냈다 — 기저율 없는 기록의 'null%'과 '기회비용: 기회비용: 없음' (2026-11-24)

- symptom/reproduction: 사례 10개 이상이지만 평소 비율이 없는 기록은 화면·AI에 '오른 경우 null%(12번 중 7번), 평소 비율 없음'으로 나갔다. 기회비용 자료가 모두 없으면 AI 줄이 '기회비용: 기회비용: 없음'으로 이름을 두 번 적었고, '없음'은 '기회비용이 없다'로 읽혔다.
- root_cause: decisionFrameText가 pastEvidence의 sharePct(기저율이 없으면 null)를 기저율 유무와 따로 찍었고, 빈 기회비용 다리에 제목을 붙인 채 돌려준 것을 decisionFrameContext가 다시 제목으로 감쌌다. 빈 다리 낱말 '없음'이 자료 없음과 값 없음을 구별하지 않았다.
- fix: 기저율이 없으면 횟수만 적는다('12번 중 7번 오름, 평소 비율 없음'). 다리 글자는 제목 없이 돌려주고 제목은 소비자가 한 번 붙인다. 빈 다리는 '비교 자료 없음'으로 적는다(화면·AI 같은 낱말).
- violated_rule: 사실이 맞아야 한다 — 숫자는 원천에서 오고, 없으면 비워 둔다(PRODUCT 원칙 1).
- prevention: ci-decision-frame-check: 기저율 없는 기록의 가능성 줄에 null·비율이 없음, AI 줄에서 각 다리 제목이 한 번, 빈 다리가 ': 없음'으로 읽히지 않음을 단언한다.
- verification/residual: node scripts/ci-decision-frame-check.mjs (HEAD 코드에서 실패, 수정 뒤 통과)
- files: src/domain/scenarios/decision-frame.js, scripts/ci-decision-frame-check.mjs

## P2763 - v60.52 - AI 답변의 조건문 뒤 확률 수치가 근거 없이 나감 ('연준이 인하하면 … 상승 확률은 83%') (2026-11-24)

- symptom/reproduction: 근거 자료 없는 '다음 달 S&P 500이 오를 확률은 83%입니다'는 빠지는데, 앞에 조건만 붙인 '연준이 25bp를 인하하면 다음 달 S&P 500 상승 확률은 83%입니다'는 그대로 게시됐다. 영어 'If … there is a 70% chance', '5%를 웃돌면 … 10% 하락할 가능성', '기대 수익률은 4%'도 같았다.
- root_cause: src/ai/response/publication.js isConditionalNumericSentence가 조건 어미가 있는 문장의 숫자 전부를 규칙(임계값)으로 보고 numericClaimKind가 'conditional'로 분류해, 결과절의 예측 확률까지 근거 확인에서 빠졌다.
- fix: conditionalForecastFigures가 조건절이 끝난 뒤(마지막 조건 어미, 또는 if/when/unless 절을 닫는 쉼표 뒤)의 확률·가능성·승률·기대 수익률 수치와 'N% 오를/하락할'을 찾고, 그런 수치가 있으면 numericClaimKind가 'forecast'를 돌려준다. stripNumericSentences는 forecast 문장에서 그 수치만 자료와 맞춰 보고, 근거가 없으면 기존 경로로 문장을 빼며 주제는 '확률'로 센다. 조건절의 임계값, 자료에 있는 빈도(73번 중 41번, 56%), 예측 수치 없는 조건문은 그대로 남는다.
- violated_rule: 제품 원칙 5: 지어낸 퍼센트는 막고 해석은 막지 않는다 — 같은 수치가 문장 꼴에 따라 막히거나 통과했다.
- prevention: scripts/ci-ai-intelligence-contract-check.mjs v60.52 블록이 페이지 요청 파이프라인(_aioRunAIResponsePipeline)으로 6개 빼야 할 문장과 5개 남아야 할 문장을 돌리고, 조건절 임계값 면제와 '확률' 주제 이름을 확인한다. 옛 코드에서 실패함을 확인했다.
- verification/residual: node scripts/ci-ai-intelligence-contract-check.mjs (v60.52 forecast 4건); 기존 공개·수치 필터 검사 전부 통과.
- files: src/ai/response/publication.js, scripts/ci-ai-intelligence-contract-check.mjs

## P2762 - v60.52 - AI의 기업 분석 도구가 종목 화면의 '새 실적 이전 조사' 경고 없이 옛 사업부 숫자를 건넴 (2026-11-24)

- symptom/reproduction: 종목 화면은 조사일 뒤 새 실적 발표나 새 분기 공시가 있으면 '… 이전 조사입니다. 아래 사업부 숫자는 그 전 보고서 기준'이라고 알리는데, AI의 company_story 도구는 같은 글을 '조사 <날짜>'만 붙여 돌려줘 AI가 옛 숫자를 최신처럼 말할 수 있었다.
- root_cause: src/ai/tools/stock-tools.js company_story가 storyFreshness를 부르지 않았고, 화면이 넘기는 세 기록(실적 캘린더·실적 브리프·SEC 분기 문자열)을 읽지 않았다.
- fix: 도구가 같은 공용 자료(EARNINGS_CALENDAR·EVENT_BRIEFS refreshSharedArtifact, sec-fiscal-history.json의 분기 문자열 — 화면이 이미 읽었으면 그 값)를 읽어 같은 storyFreshness를 부른다. stale이면 본문 맨 앞에 화면과 같은 사실(새 실적 발표일 또는 분기 종료일, 사업부 숫자는 그 전 기준, 새 숫자는 fundamentals·consensus 도구)을 두고 asOf에 두 날짜를 싣는다. 기록을 못 읽으면 unknown이라 화면처럼 아무 말도 하지 않는다.
- violated_rule: AI는 화면이 말하지 않는 것을 말하지 않는다 — 같은 원천·같은 판정.
- prevention: scripts/ci-ai-intelligence-contract-check.mjs v60.52 company_story 2건이 캘린더 실적일과 SEC 분기 종료로 각각 stale을 만들고 도구 본문·asOf가 storyFreshness 결과와 같은지 본다. 옛 코드에서 실패함을 확인했다.
- verification/residual: node scripts/ci-ai-intelligence-contract-check.mjs; node scripts/ci-company-profile-contract-check.mjs
- files: src/ai/tools/stock-tools.js, scripts/ci-ai-intelligence-contract-check.mjs

## P2761 - v60.51 - 종목·테마 화면과 두 프로듀서의 남은 감사 결함 네 건: 굳은 회사 이야기의 '현재', 분할 전 컨센서스 EPS, 주말 보류 행의 다른 시점 환율, 빈 판단 틀과 조건 수 (2026-11-24)

- symptom/reproduction: 전체 감사(2026-11-23, _artifacts/whole-audit-20261123/FINDINGS.md). A5: MU 회사 이야기(10/28 조사)가 '현재 상향 32건'이라 말하는 옆에서 지표 표는 '최근 4주 변경 없음'. A7: SNDK 'Forward PER 약 0.4배(종가 $94.39 ÷ 예상 EPS 합 $245.29)'. B8: history.json 11/22(일) 행의 원/달러 1,334.79·엔 159.71이 11/20 확정 종가 1,346.13·158.51과 다름. B25: 테마 상세 판단 틀 네 줄이 모두 '없음', 같은 카드에 '조건 충족 2/4'(조건 세 개만 나열)와 '기준 충족 5/6'. A1: 미국 장 시작 전 홈 시세 줄 VIX 30.88 +8.58%(값은 11/23, 등락은 11/19 종가 28.44 대비).
- root_cause: A5: 회사 이야기의 산문이 조사일 없이 그대로 그려졌다. A7: 컨센서스 프로듀서는 제공처 EPS를 그대로 실었고, 같은 실행의 스크리너 행에 이미 있는 분할 사건(valuationSplitRatio 8, 2026-11-20)을 보지 않았으며 EPS가 종가 이상인 행을 걸러 내지 않았다. B8: holdRepeatedSessions는 같은 세션의 다른 읽기를 보류 사본으로 표시하지만 그 행의 값은 읽은 값으로 남겼다(세션 계산 buildCloseSeries는 보류 행을 건너뛰어 20거래일 계산은 흔들리지 않았고, 마지막 행을 읽는 곳이 다른 시점 값을 받았다). B25: 판단 틀이 원천 없는 다리까지 '없음'으로 그렸고, 카드가 시장 전체 신용 조건을 세면서 목록에서는 뺐다. A1: 미국 지수 시세는 제공처 전일 종가를 검증 없이 썼다(한국 지수만 P1728 검증이 있었다).
- fix: A5: src/domain/fundamental/research-text.js — 조사 글의 '현재/지금'+수량은 'M/D 조사 당시'로, 날짜 없는 추정치 수정 건수에는 조사일을 붙여 그린다(company-overview.js의 개요·쟁점과 전망·실적과 현금). 저장된 글은 고치지 않는다. sync-company-profiles.mjs가 같은 규칙으로 경고만 낸다. A7: src/domain/fundamental/consensus-basis.js — 마지막 보고 분기 뒤 분할(1.5배 이상)이 있으면 두 후보의 직전 PER을 SEC 직전 PER과 견줘(없으면 1배 하한) 분할 전 기준이면 EPS를 나누고 shareBasis를 남긴다. fetch-consensus-estimates.mjs가 발행 전에 적용하고, EPS가 종가 이상인 행은 basisCheck와 경고로 표시한다. B8: history.mjs alignHeldCopies — 보류 사본은 그 세션 주인 행의 값과 관측을 싣고, 바꾼 읽기는 heldRead에 둔다(최신 행은 시장 스냅샷 대조 검사 때문에 다음 날 맞춘다). B25: decision-frame.js — 네 다리가 모두 원천 없음이면 틀을 그리지 않는다. theme-playbook-view.js stageConditionText — '단계 조건: 2/4 충족 — …, 신용 안정(시장 전체) …'로 세는 조건을 모두 적고, 카드의 다른 수는 '전문가 기준 충족'. A1(VIX 값과 등락률의 세션 불일치)은 고치지 않았다(열린 항목): 한국 등락 검증과 함께 js/aio-data.js 밖의 한 모듈로 옮겨야 하는데, ci-esm-core-unit-check가 그 블록을 aio-data.js 소스에서 잘라 실행하고 summary-hydration·entity·technical-lines가 동기로 부른다.
- violated_rule: 값은 기준(날짜·세션)을 들고 다니고, 굳은 글과 살아 있는 값을 한 줄에 섞지 않는다
- prevention: scripts/ci-stock-producer-leftovers-check.mjs v60.51: 화면에 나온 행을 옮긴 고정 자료로 네 건을 각 소유 코드에서 확인한다. 이전 company-overview.js·decision-frame.js에서 A5·B25 검사가 실패하고, alignHeldCopies 없는 history.mjs에서 B8 검사가 실패함을 확인했다.
- verification/residual: node scripts/ci-stock-producer-leftovers-check.mjs; ci-stock-reading-defects·ci-decision-frame·ci-section-visual-contract·ci-history-session-model(덮는 함수 변경 없음)·ci-history-field-time-contract 통과. 다음 refresh-screener 실행에서 SNDK 컨센서스 행이 shareBasis와 함께 Forward PER 약 2.9배로, 다음 refresh-data 실행에서 history.json 보류 사본 약 57칸이 주인 값으로 한 번 바뀐다.
- files: src/domain/fundamental/research-text.js, src/domain/fundamental/consensus-basis.js, src/ui/components/company-overview.js, scripts/sync-company-profiles.mjs, scripts/fetch-consensus-estimates.mjs, scripts/producer/history.mjs, src/ui/components/decision-frame.js, src/ui/components/theme-playbook-view.js, scripts/ci-stock-producer-leftovers-check.mjs, architecture/qa-pipeline.json

## P2760 - v60.51 - 미국 지수 카드가 한 세션의 값과 다른 세션 종가 기준의 등락을 함께 보였다 (2026-11-24)

- symptom/reproduction: 11/23 월요일 개장 전 홈 시세 줄의 VIX가 30.88과 +8.58%를 보였다. 30.88은 11/23 시간외 체결이고 +8.58%는 제공처의 전일종가 28.44(11/19 종가)를 기준으로 했다. 기록의 11/20 종가는 35.89이므로 같은 세션 기준 등락은 -13.96%였다.
- root_cause: js/aio-data.js applyLiveQuotes는 한국 상장 종목만 전일종가를 기록과 대조했고(P1728), 미국 지수의 등락은 제공처가 준 전일종가·등락을 그대로 썼다. 제공처의 전일종가가 한 세션 늦으면 값과 등락이 서로 다른 세션에서 왔다. 한국 대조 규칙·보류 시세 저장소도 레거시 파일 안에 있어 미국 규칙을 더할 자리가 없었다.
- fix: src/domain/market/session/quote-basis.js가 한국·미국 등락 기준 규칙을 함께 가진다: 미국 지수는 시세의 뉴욕 세션 앞의 기록 종가(사이에 주말만 있을 때)와 제공처 전일종가를 대조해 어긋나면 기록 종가로 다시 계산하고, 휴장일이 끼거나 기록이 없거나 6시간보다 오래 전에 읽은 기록이면 제공처 값을 둔다. src/data/quote-basis.js가 페이지의 기록·스크리너 행을 읽어 배치마다 기준을 정하고 기준을 기다리는 시세 저장소 하나를 가지며, 기록·스크리너가 도착하면 다시 적용한다. 부팅 밖에서 읽히므로 그 전에 온 배치는 같은 저장소에서 기다린다. applyLiveQuotes는 배치당 한 번 묻고, 한국 규칙 블록과 window 판독기(_aioVerifyKrQuoteChange 등)는 지웠다; 종목 화면·요약·AI 기술 블록은 모듈을 직접 읽는다. 같은 배치에서 뉴스의 레거시 last-fetch-time 쓰기(시:분)를 지워 news.js만 쓴다.
- violated_rule: 없음 (원칙 1 사실이 맞아야 한다 — 값과 등락이 다른 세션에서 왔다)
- prevention: scripts/ci-esm-core-unit-check.mjs P1728 구역이 모듈을 직접 읽어 행동을 검사한다(입력 행은 검사 안의 고정값, 시각은 명시한 now): 한국 사례 그대로, 같은 세션 짝 유지, 늦은 짝은 기록 종가로 교체(30.88, -13.96%, 전일 35.89), 휴장일 사이(11/25 종가만 있고 11/27 시세)와 기록 없음·오래된 기록은 제공처 짝 유지, 설치 전 배치는 설치 때 적용, 기록 도착 전 미국 지수는 기록 도착 때 다시 적용, 공표 종가 보류가 우선. 고치기 전 코드에서는 모듈이 없어 실패.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs; node scripts/ci-architecture-contract-check.mjs; node scripts/ci-boot-bundle-budget-check.mjs (부팅 ESM 508,858 → 508,877 gzip, 고전 스크립트 316,700 → 315,077 gzip). 브라우저 화면 확인은 하지 않음.
- files: src/domain/market/session/quote-basis.js, src/data/quote-basis.js, js/aio-data.js, src/app/bootstrap.js, src/domain/entity/summary-hydration.js, src/ui/pages/entity.js, src/ai/context/technical-lines.js, scripts/ci-esm-core-unit-check.mjs

## P2759 - v60.51 - 오늘·브리핑이 그날 움직임 옆에 연결된 보도를 보이지 않았고 뉴스 순위가 그 보도를 빼거나 뒤로 밀었다 (2026-11-24)

- symptom/reproduction: 11/23 젠슨 황의 엔비디아 CEO 복귀 보도 뒤 S&P 500 +4.7%, NVDA +31.5%인 날, 오늘의 핵심은 'NVIDIA +31.5% — S&P 500 지수에 +160bp만큼 영향을 줬습니다. 업종이 따르는 가격과 같은 방향입니다.'뿐이었고, 아래 주요 뉴스 세 줄은 국고채·금값·Oracle 기사였다. 브리핑은 연결 보도를 '관련 보도 1건' 접힘에만 두고 '이유가 확인되지 않은 큰 움직임 1건'을 그렸다. 뉴스의 중요 뉴스는 08:00 KST 묶음에서 끊겨 저녁에는 14시간 전 목록이었다. 오늘의 '크게 움직인 종목'에 +4.7%인 날 AAPL +1.9%가 있었다.
- root_cause: ① day-account.js가 선두 움직임에 연결된 보도(links subject·member)를 접힌 근거 목록으로만 내보냈고, 목록 순서도 원장의 보도 순서(출처 등급·점수)가 아니라 materiality였다. ② 같은 줄이 explainedBy 'driver'를 '업종이 따르는 가격과 같은 방향'이라는 내부 말로, 지수 기여를 독자가 쓰지 않는 bp로 찍었다. ③ 뉴스 화면 제외어(selection-keywords.js NEWS_BLACKLIST_KW)의 연예 낱말 '복귀'가 번역 제목('황의 엔비디아 복귀가 …')에 걸려 황 복귀 기사 4건이 오늘·뉴스 후보에서 모두 빠졌고(커밋된 data.json 300판에서 '복귀'로만 빠진 제목 24건은 모두 시장 기사), pickImportantNews는 점수만 보아 그날의 선두 움직임과 이어진 기사를 앞세우는 규칙이 없었다. ④ 중요 뉴스 후보가 완결된 08:00 묶음(data.json news)뿐이라 그 뒤의 채점된 기사(newsIntraday)는 순위 밖 '잠정 속보'에만 갔다. ⑤ 브리핑이 원장의 장부(이유 미확인 건수, 확인한 사실 수)를, 일정 미리보기가 수집하지 않는 원천(컨센서스)의 부재를 독자 문장으로 그렸다. ⑥ 종목 줄 제목이 내용(지수 기여 또는 자기 변동성 기준의 중요 움직임)과 달랐다.
- fix: day-account.js: 이야기의 보도 순서를 byReportOrder(출처 등급, 점수, materiality; 종목·업종 이야기는 이름을 대는 보도만, 가격 이야기는 주제 보도만 읽으므로 subject > topic은 구조로 지켜진다)로 바꾸고, 선두 이야기는 그 움직임에 관한 첫 보도(그 세션의 뉴스 창 안, 제 말로 움직임의 방향을 말함, 업종은 주도 종목이나 thread 선두 종목을 이름으로 댐)를 story.report로 내보내고, 없으면 줄이 없다. 언론사 칼럼 꼬리표(': Markets Wrap', 번역 ': 시장 마감')는 cleanNewsTitle·번역 입력·재사용 번역에서 뺀다. 오늘과 브리핑은 그 보도의 한국어 제목을 그대로 본문에 '관련 보도: …'로 보이고 나머지는 접는다. 종목 줄은 'S&P 500을 1.6%p 끌어올렸습니다.'(기여는 %p 주장), 연결 보도가 없으면 주도 가격을 '반도체(SOXX) +13.6%와 같은 방향입니다'로 말한다. 이유를 한 구절로 쓰는 해석은 코드가 하지 않는다(원칙 5). news-picks.js: leadLinkedNews(원장에서 선두 움직임과 subject·member로 이어진 기사)가 같은 주제 안에서 점수보다 먼저, rollingNewsPool이 08:00 묶음과 그 뒤 채점된 기사를 가장 새 기사 기준 24시간으로 합친다; 오늘 주요 뉴스와 뉴스 중요 뉴스가 같은 풀·규칙을 쓰고, 뽑힌 늦은 기사는 잠정 속보 칸에서 빠지며, 중요 뉴스 꼬리표는 풀의 가장 새 기사 시각을 쓴다. '복귀'를 제외어에서 뺐다. 브리핑은 이유 미확인 머리말·사실 수 줄을 그리지 않고 그 움직임은 '그 밖에 움직인 것'에 움직임으로 적는다; 일정 미리보기의 컨센서스 미수집 줄을 뺐다. 오늘 종목 줄은 '주요 종목'.
- violated_rule: 없음 (원칙 4 본문에서 읽힌다·원칙 3 경중 — 근거 보도가 접힘에만 있었고 장부 줄이 본문에 있었다)
- prevention: scripts/ci-day-cause-check.mjs(새 게이트, 입력 행은 검사 안의 고정값): 선두 종목 줄의 %p 기여와 원장 순서의 첫 보도, byReportOrder 순서, 보도 없을 때 주도 가격 문장, 내부 말·bp 단위 없음, 모든 숫자 주장이 원장과 맞음, 오늘·브리핑 렌더 결과에서 보도가 접힘 밖에 있음, 선두와 이어진 기사가 점수 높은 무관 기사보다 앞섬, 'CEO 복귀'·지수 '복귀'는 제외되지 않고 연예 복귀는 제외됨, 08:00 뒤 기사가 중요 풀에 들어감, 뉴스 부제, 브리핑 장부 줄·컨센서스 줄 없음, 종목 줄 제목. 고치기 전 코드에서 실패.
- verification/residual: node scripts/ci-day-cause-check.mjs; node scripts/ci-sentence-claim-replay-check.mjs. 커밋된 11/23 원장에서 오늘의 핵심 첫 이야기 'NVIDIA +31.5% — S&P 500을 1.6%p 끌어올렸습니다.' 아래 '관련 보도: 황의 엔비디아 복귀가 AI 베팅에 불을 지피며 주가 급등: 시장 마감', 커밋된 data.json에서 주요 뉴스 1위 '황의 Nvidia CEO 복귀 후 미 국채 금리 상승…'. 브라우저 화면 확인은 하지 않음.
- files: src/domain/briefing/day-account.js, src/domain/briefing/news-picks.js, src/domain/briefing/event-guide.js, src/domain/news/selection-keywords.js, src/ui/components/briefing-day.js, src/ui/components/home-day.js, src/ui/pages/news.js, src/ui/styles/responsive.css, index.html, js/aio-qa-audits.js, scripts/lib/claim-facts.mjs, scripts/lib/news-selection.mjs, scripts/producer/market-narrative.mjs, scripts/ci-day-cause-check.mjs, architecture/qa-pipeline.json

## P2758 - v60.51 - 검사가 코드가 아니라 실데이터·벽시계가 움직여서 통과·실패했다 — v60.50 검사 네 곳이 실데이터 값을 빌리고, 시계 이동 검사가 픽스처 시계 폭탄을 놓치고, 발행 전 검사가 정당한 보류 상태에서 데이터 발행을 막았다 (2026-11-24)

- symptom/reproduction: 2026-11-23~24: v60.50 검사 네 곳이 데이터 갱신 몇 시간 만에 깨졌다(HY 스프레드 352→376bp, 11/23 행 채워짐, MU·AAPL 컨센서스, 고정 11/16 날짜). scripts/fixtures/pipeline-semantics/portfolio.mjs의 11/16 종가 픽스처가 11/24에 '일주일 넘은 종가'가 되어 모든 CI가 실패했는데 ci-clock-shift-check는 이를 잡지 못했다('29개 중 25개'). refresh-screener가 11/23 22:25Z·23:25Z 두 번 chat-screen-tool에서 막혀 실서비스 스크리너가 '918종목 중 1종목 계산, 순위 보류'였다. 브라우저 게이트 browser-theme-screener-review·browser-screener-ai-conditions는 미국 장 마감과 스크리너 갱신 사이에 실패했다.
- root_cause: 규칙에 대한 단정이 public-data를 그대로 읽었다(ci-stock-reading-defects·ci-market-reading-defects·ci-screener-rank-redesign). ci-clock-shift-check는 게이트 스크립트 본문에 Date.now()가 있는 것만 후보로 삼아, 시계를 읽는 곳이 불러오는 픽스처·모듈에 있는 ci-pipeline-semantics-check를 후보에 넣지 않았고, 표적이 7일 앞까지라 고정 날짜가 8일 뒤 낡는 경우를 보지 못했다. ci-chat-screen-tool-check는 S&P 500 동일가중(RSP) 종가가 스크리너 기준일보다 늦게 들어온 동안 테마 단계가 설계대로 '판정 보류(benchmark-lag)'인 것을 실패로 읽어 발행을 막았다. 두 브라우저 게이트는 페이지를 벽시계로 열어, 다음 장 마감 뒤 스크리너가 순위를 보류하는 시간대에 실패했다. 인자 스캐너(ci-assertion-trace)는 정규식 안의 \( 를 괄호로 셌고, AG-DOM-WRITER는 지역 set(id, …) 도우미로 쓰는 쓰기를 보지 못했다.
- fix: 규칙 단정은 scripts/fixtures/reading-defects/의 고정 행(2026-11-24 산출물에서 동결)을 읽는다. ci-clock-shift-check는 모든 대상 계약을 오늘 한 번 돌려 실제로 시계를 읽은 검사를 고르고, 30일 뒤 표적을 더하며, 시계 읽기를 불러온 모듈에만 둔 판별 대조군이 30일 뒤에 뒤집히는지 확인한다. ci-chat-screen-tool-check는 단계 없는 시장을 모든 테마가 benchmark-lag 보류이고 그 날짜가 기준일보다 이를 때만 받아들이고, 테마 행의 형식을 검사하며, 뒤 두 경우가 전제가 없을 때 터지지 않는다. 두 브라우저 게이트는 페이지 시계를 screener.json asOf+1분에 둔다(그 시각에 이미 한 세션 뒤졌으면 '순위 보류'를 단정). 인자 스캐너는 scripts/lib/js-call-args.mjs(문자열·템플릿·주석·정규식 인식, 게이트 안 단위 사례), AG-DOM-WRITER는 지역 id 도우미 호출을 쓰기로 센다.
- violated_rule: 없음 (검사가 판정 대상이 아닌 입력 — 실데이터·벽시계 — 에 기대었다)
- prevention: ci-clock-shift-check v60.51 판별 대조군(본문에 시계가 없고 불러온 모듈이 시계를 읽는 검사가 쓸려 들어가 30일 뒤에 뒤집혀야 함), ci-assertion-trace-check의 스캐너 단위 사례, ci-architecture-contract-check의 도우미 쓰기 픽스처, ci-chat-screen-tool-check의 형식 검사. 고정 행 검사 셋은 v60.49 코드에서 실패함을 확인했다.
- verification/residual: node scripts/qa-runner.mjs contracts; node scripts/ci-clock-shift-check.mjs; node scripts/ci-theme-screener-review-check.mjs; node scripts/ci-screener-ai-conditions-browser-check.mjs
- files: scripts/ci-stock-reading-defects-check.mjs, scripts/ci-market-reading-defects-check.mjs, scripts/ci-screener-rank-redesign-check.mjs, scripts/fixtures/reading-defects/stock-rows.json, scripts/fixtures/reading-defects/market-rows.json, scripts/ci-clock-shift-check.mjs, scripts/ci-chat-screen-tool-check.mjs, scripts/ci-theme-screener-review-check.mjs, scripts/ci-screener-ai-conditions-browser-check.mjs, scripts/ci-assertion-trace-check.mjs, scripts/lib/js-call-args.mjs, scripts/ci-architecture-contract-check.mjs, architecture/route-owners.json, scripts/fixtures/pipeline-semantics/portfolio.mjs

## P2757 - v60.50 - 종목 화면 문장이 부호·직전 해·배수 범위를 보지 않아 MU·SNDK에서 뜻이 틀린 읽기를 냈다 (2026-11-24)

- symptom/reproduction: 2026-11-23 MU·SNDK 실서비스 읽기(_artifacts/whole-audit-20261123/FINDINGS.md B23·B26~B29·A6·A7·C): 역 DCF 성장률이 음수(-1.8%)인데 '연 -1.8% 늘어난다고 가정'·'-1.8% 이상으로 이어진다'; FY2024·25가 이미 흑자인데 3년 전과 비교해 '적자에서 흑자로 돌아섰습니다'; 직전 분기 전년비 +379%·최근 4개 분기 +256%에 매출 성장 '비슷'; 같은 화면 컨센서스가 정점 경고를 하는데 배수 경로는 'Forward PER이 낮아 다시 매겨질 여지'; 1년 전 저점이 '(11/20)'로 최근 거래일과 같은 날짜처럼 표시; 'PEG 0.01'(순이익 +895%), ROE 88.3%가 동종 5위라 '약한 점'; 5거래일 낙폭 판정이 '단기 급락'으로 하루 등락 옆에 표시; SNDK 'Forward PER 약 0.4배'.
- root_cause: 문장 틀이 값의 부호·비교 연도의 인접 여부·배수 입력의 상식 범위를 보지 않았다. 매출 성장 방향은 최근 4개 분기를 회계연도(둘 다 같은 해)와 비교했다. 정점 경고 조건이 consensus-read 안에만 있어 투자 논지 문장이 몰랐다. SNDK는 8대1 분할(2026-11-20 거래 시작) 뒤 수정 종가($94.39, 2026-11-19 세션)가 분할 후 기준인데 컨센서스 EPS·SEC 주식 수는 분할 전 기준이고, 세션이 분할일보다 앞이라 splitAdjustedShares가 주식 수를 고치지 않았다 — 생산자가 PER<2로 valuationPrice를 보류했지만 화면 제공자가 pbPrice로 같은 종가를 다시 채웠다.
- fix: stock-lens.js buildThesisFrame이 음수 내재 성장을 '해마다 N%씩 줄어도 설명됩니다'·'N% 감소보다 빠르게 줄지 않는다'로 쓴다. fiscal-read.js는 바로 앞 회계연도가 적자(흑자)일 때만 '돌아섰습니다'를 쓰고 아니면 '(흑자는 YYYY 회계연도부터)'를 붙인다. stock-lens.js growthTrend가 직전 분기 전년비를 최근 4개 분기와 비교한다(차이가 max(3%p, 기준의 10%)를 넘으면 방향). consensus-read.js peakEarningsCaution(예상 이익 +50% 이상) 하나를 컨센서스 경고와 배수 경로가 함께 쓴다. date-labels.js shortDateAgainst가 다른 해의 날짜에 연도를 붙인다. fiscal-read.js는 순이익 성장이 100%를 넘으면 PEG를 적지 않고 이유를 쓴다. buildPeerStrengths는 ROE·순이익률 20%, 잉여현금 마진 15% 이상을 약한 점에 넣지 않는다. bands.js 라벨을 '상승 추세 속 최근 한 주 급락'으로 바꿨다. consensus-read.js는 4개 분기 EPS 합이 종가 이상이면 배수를 적지 않고 주식 기준 불일치 이유를 쓴다(스크리너 표는 '보류').
- violated_rule: R3 계열 — 문장은 현재 상태(부호·인접 기간·입력 범위)를 읽고, 같은 조건은 한 소유자
- prevention: scripts/ci-stock-reading-defects-check.mjs: 게시 데이터의 MU·SNDK 행으로 B26·B27·B29·B28·A6·C·B23·A7 각 문장을 검사(고치기 전 코드는 새 export가 없어 import부터 실패하고, 각 단언은 감사에 기록된 옛 문장을 겨냥).
- verification/residual: node scripts/ci-stock-reading-defects-check.mjs; node scripts/ci-sentence-claim-replay-check.mjs(종목 문장 0 fact errors, 0 not compared); node scripts/ci-fiscal-quality-fixture.mjs; node scripts/ci-pipeline-semantics-check.mjs; node scripts/ci-section-visual-contract.mjs.
- files: src/domain/fundamental/stock-lens.js, src/domain/fundamental/fiscal-read.js, src/domain/fundamental/consensus-read.js, src/domain/content/date-labels.js, src/domain/technical/bands.js, src/domain/portfolio/portfolio-read.js, src/ui/components/stock-lens-cards.js, src/ui/components/ticker-year-line.js, src/ui/pages/screener/table.js, scripts/ci-stock-reading-defects-check.mjs

## P2756 - v60.50 - 스크리너가 추세가 깨진 이익 정점 종목(MU)을 백분위 100·종목 화면 '백분위 상위' 첫 종목으로 내놓았다 (2026-11-24)

- symptom/reproduction: 2026-11-20 종가 기준 MU는 하루 -13.9%, 200일선 -23.0%, 5거래일 -23.6%, RSI 29.5였는데 기본 보기(균형, 백분위 60 이상 + 조건 통과)에서 백분위 100이었고 종목 화면의 '스크리너 백분위 상위, 미국' 첫 칩이었다. 같은 날 종목 화면은 경기순환 업종의 PER은 이익 정점에서 가장 낮아 보인다고 경고했고, 오늘 화면의 첫 쟁점은 메모리 사이클 정점 여부였다(감사 2026-11-23 D5).
- root_cause: 계산 결함이 아니라 판단 규칙의 공백이다. 기본 모멘텀은 최근 1개월을 뺀 12개월 수익률(12-1)이라 MU의 ret12m +163%, ret1m -30.6%가 +279.6%로 읽혀 기술 섹터 안 z가 상한 +3(가중 기여 0.60/1.22)이었다. 밸류는 PER 7.9(z +2.02, 기여 0.40), 퀄리티는 순이익률 63.8%·ROE 88%가 상한에 걸려 z +1.90(기여 0.38)이었다. 백분위 상위 목록은 순위만으로 골랐고, 반대 조건 점검은 PER이 회사 자신의 평소 이익률보다 크게 높은 이익 위에 있는지 보지 않았다.
- fix: (a) src/domain/screener/top-pick-gate.js: 종가가 200일선 아래이거나 5거래일 급락(technical/bands.js recentDrop)이거나 그 입력이 없는 행은 순위·목록에 그대로 두되 종목 화면 '백분위 상위' 목록에는 넣지 않고, 목록의 백분위 옆에 모델 반대 조건 수('반대 조건 N')를 쓴다. (b) src/domain/screener/peak-earnings.js가 '순이익률이 이전 회계연도(마진 기준일 330일 이전, 최대 5개) 중앙값의 2배 이상, 5%p 이상, 중앙값 양수, 3개 연도 이상'을 판정하고, technical/bands.js modelContraryEvidence가 이를 반대 조건 한 줄로 내놓는다(근거 보기·행 개수·게이트가 같은 목록). 공시가 아니라 점수 변경은 아니다: 순위 모델은 factor-ranks.v10 그대로 PER을 채점하고, PER 제외는 research-backtest 실행 뒤로 미룬다. 스크리너 생산자(scripts/producer/screener.mjs)는 SEC 원장의 같은 연간 계열로 marginPriorFyMedian·marginPriorFyYears를 행마다 쓴다.
- violated_rule: AGENTS 제품 결정 — 근거 없는 판정을 맨 위에 내세우지 않는다(Judgement allowed의 '근거가 약하면 밝힌다')
- prevention: scripts/ci-screener-rank-redesign-check.mjs: 실제 MU·AAPL·KO 행(2026-11-23 산출물에서 고정)으로 'MU is held from top picks with 6 contrary checks'·'the 종목 landing 백분위 상위 list leaves MU out'(v60.49 ticker-start는 [MU,AAPL,KO]를 냄)·'the list row shows the contrary count'·'MU's P/E sits on a peak margin'·'one contrary list'·'the ranking model is unchanged (factor-ranks.v10)'·생산자 픽스처. scripts/ci-esm-core-unit-check.mjs ticker-start 픽스처에 추세 입력과 200일선 아래 행(EEE)을 더했다.
- verification/residual: node scripts/ci-screener-rank-redesign-check.mjs; node scripts/ci-esm-core-unit-check.mjs. 공개 행 818개(미국)에서 (a)로 백분위 상위 5개 중 MU·SNDK·MPLX가 빠지고 ALL·VRSN·YUM·TGT·THC가 남는다. (b) 판정은 오늘 기록으로 62행에 걸리고(AMZN·APP·WDAY 같은 구조적 이익률 상승 포함) 순위는 바뀌지 않는다. 생산자 도우미는 실제 원장에서 sec-fiscal-history와 같은 값을 낸다(MU 21.2%/5년, 이익률 있는 736행 중 734행).
- files: src/domain/screener/top-pick-gate.js, src/domain/screener/peak-earnings.js, src/domain/technical/bands.js, src/data/providers/screener.js, src/data/normalize/screener.js, src/ui/components/ticker-start.js, src/ui/pages/screener/table.js, src/ui/pages/screener/inspector.js, src/ui/styles/screener-quality.css, scripts/producer/screener.mjs, scripts/ci-esm-core-unit-check.mjs, scripts/ci-screener-rank-redesign-check.mjs

## P2755 - v60.50 - 시장 화면의 고정 문장이 현재 상태(부호·관측일·이미 일어난 조건)를 읽지 않았다 (2026-11-24)

- symptom/reproduction: 2026-11-23 전체 감사: 시장 상태가 S&P 500 -9.36%·동일가중 -4.20%(둘 다 하락)에 '상승이 대형주 밖으로 넓어졌습니다'라고 쓰고 바로 앞 '대형주 몇 곳의 문제가 아닙니다'와 어긋남(A3). 한국 증시와 원화가 11/23 코스피 -3.3%와 11/20 원/달러 +0.9%를 '함께 나온 하락'으로 묶음(B7). Zweig 지수이동평균 0.35를 시장 폭의 단순 평균 41%와 같은 이름 '10일 평균'으로 부름(B9). 시나리오 목록 제목 '조건 충족 순' 아래 순서가 핵심 조건 우선(B10). '과거에는 이런 겹침 뒤 반등이 자주 나왔지만' — 숫자 없는 빈도(B13). 전환 시나리오가 이미 충족된 추세 부담·신용·VIX를 '바뀌거나 … 겹치면'으로 씀(B15). 11/20 값을 월요일 밤에 '오늘 금 -4.6%', '오늘 크게 움직인 종목', 포트폴리오 열 '오늘'로 표시(B19). 새 종가 저점일(나스닥 -5.3%)을 '반등 시도 1일째'로 표시(B22). 주식·채권 60일 상관 -0.06을 자산군은 기준 ±0.2·'평소 관계' 꼬리표 옆에, 시장 상태는 ±0.26 '뚜렷한 관계 없음'으로 읽음(B18). 그 밖의 통화가 EUR/USD 시세가 있으면 나머지 셋을 '—'로 둠(A4). 11개 섹터가 모두 내린 주에 '대부분 내렸고'.
- root_cause: 문장 틀이 부호·관측일·조건 충족 여부를 입력으로 받지 않고 한 경우만 가정해 쓰였고, 같은 사실(상관 판정, 시나리오 순서, Zweig 이름)을 화면마다 따로 이름 붙였다.
- fix: cross-readings.js: 동일가중 격차를 두 지수 방향과 함께 읽고(equalWeightGap) 폭 문장은 '넓게 퍼져 있습니다'만 말함; 한국 쌍은 두 계열이 함께 가진 마지막 날짜로 읽고 더 늦은 코스피 세션은 따로 적음; 공포·변동성 겹침은 같은 종가의 신용 판정(creditJudgement)을 읽음. depth-readouts.js: '10일 지수이동평균', stockBondCorrelationWord·correlationFlatBand를 자산군도 읽음. scenario-lead.js가 시나리오 순서와 제목(SCENARIO_ORDER_LABEL '핵심 조건 충족 먼저')의 주인. scenario-outlook.js weaknessConfirmation이 동반 약세 조건 중 충족·남은 것을 적음. rally-attempt.js 1일째는 '새 저점 — 여기서 1일째'. macro-chapters.js chapterToday·market-charts.js stockGroupLabels가 세션 날짜를 이름으로 줌, 포트폴리오 열은 '하루 등락', 레이더 범례는 '최근 종가'. macro-board.js 그 밖의 통화는 시세 없는 통화마다 자기 마지막 종가를 날짜와 함께 보임. 섹터 요약은 전부 같은 방향이면 '모두'.
- violated_rule: R3 계열 — 문장은 판정과 같은 사실(부호·관측일·충족 여부)을 읽는다; 한 사실 한 주인
- prevention: scripts/ci-market-reading-defects-check.mjs (v60.50, 27개 검사): 11/20·11/23 history.json 실제 행으로 A3·B7·B9·B13·B22를, 합성 행으로 A3 반대 방향·상승 경우와 B10·B15를, 11/20 market-day 값으로 B19를, 11/20 종가로 A4를 검사한다. v60.49 코드로 24개 실패를 확인했다(상승 경우·'대부분' 유지 2개는 회귀 보호).
- verification/residual: node scripts/ci-market-reading-defects-check.mjs; node scripts/ci-sentence-claim-replay-check.mjs; node scripts/ci-boot-bundle-budget-check.mjs; node scripts/ci-esm-core-unit-check.mjs (v59.75 그 밖의 통화 단언은 옛 규칙을 고정해 수정 필요).
- files: src/domain/market/regime/cross-readings.js, src/domain/market/regime/depth-readouts.js, src/domain/market/regime/scenario-lead.js, src/domain/market/regime/scenario-outlook.js, src/domain/market/regime/rally-attempt.js, src/domain/macro/macro-chapters.js, src/domain/technical/market-charts.js, src/ui/components/macro-board.js, src/ui/components/macro-chapters.js, src/ui/components/macro-crossroads.js, src/ui/components/regime-radar.js, src/ui/pages/charts.js, src/ui/pages/themes/sectors.js, index.html, scripts/ci-market-reading-defects-check.mjs

## P2754 - v60.50 - 판정 규칙 세 곳의 답이 화면이 묻는 질문보다 좁았다 (시장 폭 방향, 사분면 보류, 가이드와 선두 시나리오 불일치) (2026-11-24)

- symptom/reproduction: 2026-11-23 전체 감사(11/20 종가): 시장 폭이 '중립'인데 50일선 위 비율이 5거래일 -29%p(평소 5거래일 변화 중앙값 4.4%p)로 무너지고 있었다(B14). 매크로 사분면 머리가 '국면 판정 보류' 한 줄이고 판정 사유는 '성장 견조 · 물가 방향 보류'뿐이라 근원 PCE 3.1%(목표 위)와 연준 인상 국면을 말하지 않았다(D4). 유가와 달러가 달러 20거래일 +1.99%(선 2.0%)로 11/18~19 부담에서 11/20 중립으로 0.01%p 차이에 뒤집혔다(D2). 오늘의 가이드 '기울일 쪽' 첫 줄이 '보유 유지 … 가장 많이 꼽힙니다'(3개 중 1개)인데 선두 '변동성 충격'(3/4)은 분할 접근·관망을 비용이 작은 쪽으로 적었고, '피할 쪽'은 선두가 고른 '관망'을 맨 채로 적었다(B11).
- root_cause: 판정이 수준 규칙 하나로만 답했다: 시장 폭은 느린 지표의 수준만, 사분면은 속도만 보고 속도가 정해지지 않으면 아무것도 말하지 않았다. 유가와 달러·물가 속도에는 다른 축의 유지 띠가 없었다. 가이드는 핵심 조건이 맞은 시나리오마다 같은 한 표를 주고(1/4와 3/4 동일) 첫 줄을 그 집계에서 골라 선두와 어긋났다.
- fix: 시장 폭: market-read breadthSpeedOf가 50일선 위 비율의 5거래일 변화를 지난 1년 같은 변화 크기 중앙값의 2배와 비교해 '빠르게 악화'/'빠르게 개선'을 내고(RULES.breadth.speed*), 축이 verdictLabel('중립 · 빠르게 악화')로 들고 다닌다 — 판정·개수는 그대로; 시장 상태 행·시장 폭 머리·AI 읽기 사실(screen-reading axisLine, 채팅 화면 기준, 시장 해석 프롬프트)이 같은 값을 읽는다; 규칙 문장은 breadth-face BREADTH_SPEED_METHOD(방법 접힘). 유가와 달러: shared/latch.js(latchedState를 market-read에서 옮김)로 부담 유지 띠(WTI 20일 +5%·1년 범위 75%·달러 20일 +1.5% 아래로 모두 돌아올 때까지, RULES.commodities), 규칙 한 곳(ruleAt)을 오늘·유지 띠·판단이 바뀌는 조건 검색이 함께 쓰고, 가장 가까운 전환이 평소 하루 움직임 1배 안이면 '경계'. 물가 속도: macro-signals measureDirection이 최근 6개월 발표로 같은 latch를 써서 방향을 0.25%p 안으로 돌아올 때까지 유지하고, 전환선까지 0.1%p 미만이면 edge. 사분면: macro-read buildRegime verdict '물가 목표 위 · 속도 보류, 성장 견조, 연준 인상 국면'(수준 → 속도 → 성장 → policyCycle), 매크로 머리와 첫 문단·AI 사실이 읽음; UI가 만들던 판정 사유 문장(regimeReason)과 쓰이지 않던 해석 문단(reading) 다섯 개를 지움; 사분면 규칙 문장은 quadrant-method.js(부팅 밖)로 옮겨 유지 띠·판정 줄을 적음. 가이드: 집계 대상은 선두와 핵심 조건·조건 절반 이상이 맞는 시나리오, '기울일 쪽' 첫 줄은 선두의 비용이 작은 선택(선두가 고르면 집계 선택), 집계 선택이 다르면 '시나리오 N개 전체로는 … — 선두와 다름', '가장 많이 꼽힙니다' 폐기, 선두가 고른 선택이 '피할 쪽'에 들면 '선두 …에서는 비용이 작지만 …로 가면 손해가 큰 선택입니다'. 대안 시나리오는 선두 다음으로 조건이 많이 맞는 것(macro-crossroads altTag '핵심 조건 미충족'/'확인 불가').
- violated_rule: 판정은 화면이 묻는 질문에 답한다: 느린 지표로 수준, 빠른 지표로 방향; 문턱 근처는 유지 띠(R707 계열); 가이드는 선두 시나리오를 따르고 어긋나면 어긋났다고 말한다
- prevention: scripts/ci-judgement-rule-redesign-check.mjs (v60.50, 23개 검사, 합성 종가·발표만): 시장 폭 속도 단어와 개수 불변, AI 사실, UI가 속도를 계산하지 않음; 보류 사분면의 판정 줄, 물가 속도 유지 띠·해제·경계, 유가와 달러 유지 띠와 '부담 · 경계'; 가이드 집계 대상·첫 줄·다름 표기·피할 쪽 표기·'가장 많이' 폐기·머리줄, 대안 시나리오와 꼬리표. v60.49 코드에서 20개 실패를 확인했다(나머지 4개는 해제·고정점·개수 불변·UI 불관여 대조).
- verification/residual: node scripts/ci-judgement-rule-redesign-check.mjs; node scripts/ci-sentence-claim-replay-check.mjs; node scripts/ci-boot-bundle-budget-check.mjs; node scripts/ci-scenario-guidance-fixture.mjs (v57.81 사분면 문단 단언을 판정 줄로 수정); node scripts/ci-esm-core-unit-check.mjs; node scripts/ci-decision-frame-check.mjs; node scripts/ci-screen-reading-check.mjs.
- files: src/domain/shared/latch.js, src/domain/rules/thresholds.js, src/domain/briefing/market-read.js, src/domain/market/breadth/breadth-face.js, src/domain/macro/macro-signals.js, src/domain/macro/macro-read.js, src/domain/macro/quadrant-method.js, src/domain/guide/market-guide.js, src/domain/market/regime/macro-crossroads.js, src/ui/components/breadth-board.js, src/ui/components/market-regime.js, src/ui/components/macro-board.js, src/ui/components/market-guide.js, src/app/bootstrap.js, scripts/lib/screen-reading.mjs, scripts/producer/market-narrative.mjs, scripts/build-scenario-state.mjs, scripts/ci-scenario-guidance-fixture.mjs, scripts/ci-judgement-rule-redesign-check.mjs

## P2753 - v60.50 - 데이터 발행 경로가 코드 검사를 돌렸다 — mixed 게이트 49개가 데이터 실행마다 전부 실행돼 코드 픽스처·달력 규칙 하나가 모든 사용자의 데이터 갱신을 멈췄다 (2026-11-24)

- symptom/reproduction: refresh-data·refresh-screener·event-briefs가 30분마다 push 전에 qa-runner --group data --data-run과 data-commit --origin <lane>을 돌렸고, 데이터 실행은 inputClass code 게이트만 건너뛰고 data·mixed 게이트는 통째로 실행했다. mixed 49개 안에 단위 테스트(esm-core), version, workflow-yaml, architecture, workspace-contract, knowledge-lint(문서 나이), ai-intelligence가 있었다. 2026-11-23(월) ai-intelligence의 요일 의존 VIX 픽스처(P2749)가 몇 시간 동안 모든 갱신을 막았고, 원장에는 같은 부류가 74건 있었다. liveData·watchdogRole·inputClass 플래그로 세 번 우회했지만 두 종류의 검사를 가르지는 않았다.
- root_cause: 게이트 하나가 코드 단정과 발행 데이터 단정을 함께 담았고, 실행 단위가 게이트뿐이라 데이터 실행은 그 둘을 나눌 수 없었다. 분류에 mixed라는 세 번째 값이 있어 '데이터를 읽으면 데이터 실행에서 돈다'가 기본이 됐다.
- fix: 게이트는 code 또는 data 둘 중 하나다(GATE_INPUT_CLASSES, runsInDataRun = inputClass === 'data'). 두 종류를 담은 스크립트는 scripts/lib/gate-sections.mjs runSections의 섹션 [label, body, reads]로 나누고 data로 선언한다. qa-runner는 데이터 실행에서 AIO_QA_DATA_RUN=1을 자식에게 주고 runSections는 code 섹션을 건너뛰며 몇 개를 건너뛰었는지 적는다(선언 없는 섹션은 실패). 데이터 실행 PASS는 캐시 지문이 달라 전체 PASS로 재사용되지 않는다. mixed 49개를 스크립트가 실제로 읽는 것으로 다시 분류했다: code 27(생산자 파일을 읽지 않거나 코드 테스트의 입력으로만 빌림), data 22(섹션 분리 21, 순수 데이터 1 lookahead-check). knowledge-lint P1125(45일 문서 수 동결)는 어디서나 경고로 바꾸고 기준선 파일과 --write를 지웠으며, 할 일이 없어진 watchdog-knowledge-lint 쌍둥이를 지웠다. knowledge-generated-parity의 13F 집계 패리티는 데이터 섹션이 되어 holdings 두 파일과 scripts/만 복사한다.
- violated_rule: R741 (refresh-origin CI는 코드에서 막고 watchdog이 라이브 내용을 본다 — producer의 push 전 검사에는 적용되지 않았다) / R742 (달력 사실: P1125는 이제 producer에서도 실패하지 않는다, 24h 대사 창은 그대로)
- prevention: scripts/ci-qa-pipeline-contract-check.mjs: 'v60.50 <group>/<gate> declares inputClass code or data …, never mixed', 'v60.50 the <lane> data run selects only data gates'(실제 qa-runner data-commit --list), 'v60.50 the producer data-group step selects only data gates', 'v60.50 a data run executes the data section and skips the code section'(섹션 픽스처 게이트를 실제 runner로 실행, 고치기 전 gate-sections로는 code 섹션 표지가 생겨 실패), 'v60.50 outside a data run the same gate executes both sections', 'v60.50 a section that declares no input fails its gate', 'v60.50 P2749 negative control: ai-intelligence … is a code gate, absent from every lane's data run'. scripts/ci-qa-runner-behavior-check.mjs: 'v60.50 the data-commit profile runs data gates only', 'v60.50 --data-run runs data gates only'. scripts/ci-refresh-origin-live-data-check.mjs: 'v60.50 calendar replay: a 300-day clock reports P1125 as a warning … and never as a failure'.
- verification/residual: node scripts/ci-qa-pipeline-contract-check.mjs; node scripts/ci-qa-runner-behavior-check.mjs; node scripts/ci-refresh-origin-live-data-check.mjs; node scripts/ci-release-source-check.mjs; node scripts/qa-runner.mjs --group data --data-run --no-cache; node scripts/qa-runner.mjs data-commit --origin refresh-data --except data --no-cache. 음성 대조: git show e5045b8fc^:scripts/ci-ai-intelligence-contract-check.mjs는 월요일(UTC)에 VIX 기록 단정으로 실패하고, 지금 데이터 실행은 그 게이트(code)를 선택하지 않는다. push 뒤 확인: 다음 refresh-data 실행의 data-commit 단계 게이트 수(23)와 소요 시간.
- files: scripts/lib/qa-live-data.mjs, scripts/lib/gate-sections.mjs, scripts/qa-runner.mjs, architecture/qa-pipeline.json, scripts/ci-qa-pipeline-contract-check.mjs, scripts/ci-qa-runner-behavior-check.mjs, scripts/ci-refresh-origin-live-data-check.mjs, scripts/ci-release-source-check.mjs, scripts/ci-clock-shift-check.mjs, scripts/ci-knowledge-lint-check.mjs, _context/doc-freshness-baseline.json, _context/QA-PIPELINE-ARCHITECTURE.md, scripts/ci-version-check.mjs, scripts/ci-metric-consistency-check.mjs, scripts/ci-headline-translation-check.mjs, scripts/ci-operations-contract-check.mjs, scripts/ci-event-briefs-check.mjs, scripts/ci-news-ranking-check.mjs, scripts/ci-telegram-channels-check.mjs, scripts/ci-ai-spelled-terms-check.mjs, scripts/ci-rotation-history-check.mjs, scripts/ci-research-validation-check.mjs, scripts/ci-data-continuity-check.mjs, scripts/ci-runtime-contract-check.mjs, scripts/ci-ai-chat-reliability-contract-check.mjs, scripts/ci-data-pipeline-contract-check.mjs, scripts/ci-chat-screen-tool-check.mjs, scripts/ci-scenario-guidance-fixture.mjs, scripts/ci-codex-structure-regression-fixture.mjs, scripts/ci-tw-monthly-revenue-fixture.mjs, scripts/ci-six-doc-coverage-check.mjs, scripts/ci-atlas-contract-check.mjs, scripts/ci-knowledge-generated-parity-check.mjs, scripts/ci-ai-evidence-contract-check.mjs, scripts/ci-architecture-contract-check.mjs, scripts/ci-entity-summary-fixture.mjs, scripts/ci-knowledge-corpus-check.mjs, scripts/ci-korea-participation-fixture.mjs, scripts/ci-masters-contract-check.mjs, scripts/ci-operations-status-check.mjs, scripts/ci-product-charter-contract-check.mjs, scripts/ci-release-revision-check.mjs, scripts/ci-service-worker-cache-policy-check.mjs, scripts/ci-skill-contract-check.mjs, scripts/ci-workspace-contract-check.mjs, scripts/ci-research-model-contract-check.mjs, scripts/ci-assertion-trace-check.mjs

## P2752 - v60.50 - 데이터 producer가 코드 상태 파일 public-config.json과 architecture/public-readiness.json을 계속 다시 썼다 — 데이터 커밋이 public-data/ 밖을 바꿨다 (2026-11-24)

- symptom/reproduction: v60.49 뒤에도 refresh-data·refresh-screener의 build-operations-status.mjs가 매 실행 public-config.json(ai.routeStatus·routeReason·routeEvidence, marketData.fastQuotes.enabled·certification)을 Worker 관측에서 다시 만들었고, FRED 수집 결과로 public-readiness.json의 fred-success-branch 기준을 PASS/OPERATOR_REQUIRED로 뒤집었다. 2026-11-16 이후 data: 커밋 499개 중 272개가 public-config.json을 바꿨다. 두 파일은 bump-version이 appRevision을 쓰는 코드 상태라 긴 브랜치와 데이터 커밋이 계속 충돌하고, data overlay가 두 파일을 데이터 쪽에서 가져와 restamp해야 했다.
- root_cause: 관측(Worker /health, 패스트 플레인 health·soak, FRED 수집)과 그 관측에서 파생한 운영자 결정을 같은 파일에 두었다. 브라우저는 이미 매 로드에 Worker /health(ready·provider·model, src/domain/ai/shared-connection.js)와 패스트 플레인 스냅샷(유효 시세·2시간 나이, src/data/market-snapshot-loader.js)을 스스로 확인하고 실패하면 연결 없음·durable 스냅샷으로 내려가므로 producer의 30분 묵은 사본은 같은 확인의 중복이었다. FRED 사실은 operations-status.json providers.fred.status에 이미 있었다(fetchOk는 키가 있을 때만 참이라 fredHasKey&&fredFetchOk&&fredOk와 같은 사실).
- fix: public-config.json은 릴리스 범위다: 코드 커밋과 bump-version(appRevision)만 바꾼다. ai.routeStatus·routeReason은 운영자 결정(DISABLED+사유를 커밋해 AI 경로를 닫는다), fastQuotes.enabled·certification은 운영자 승격이다. 브라우저가 읽지 않던 ai.routeEvidence를 지웠다. build-operations-status.mjs에서 derivePublicAiConfig·deriveFastQuotesConfig·syncPublicAiConfig·syncFredReadinessCriterion과 --config-only 모드를 지웠고, Worker·패스트 플레인 관측은 operations-status.json에 그대로 남는다. public-readiness.json의 fred-success-branch 기준을 지웠다(사실은 providers.fred.status 한 곳; 개발자 모드 공개 준비 패널은 이 파일을 읽지 않는다). 두 파일을 refresh-data·refresh-screener publish set과 overlay RESTAMP_FILES에서 뺐다(충돌 해소기 세 곳은 v60.49에 이미 operations-status만 다룬다). publish-data-commit.mjs는 set이 public-data/ 밖 경로를 적었거나, 스테이징 직후 또는 beforeCommit 뒤 index에 public-data/ 밖 경로가 있으면 실패한다.
- violated_rule: R421·R428 (데이터는 public-data 안에서만 발행) / R557 (공개 AI 경로는 관측에서 생성 → 릴리스 설정 + 브라우저 확인으로 개정)
- prevention: scripts/ci-publish-data-commit-check.mjs: 'v60.50 set <id> names public-data/ paths only'(모든 publish set), 음성 대조 'v60.50 a set that names a path outside public-data/ is refused before staging', 'v60.50 a path staged outside public-data/ before the run is refused', 'v60.50 a path a hook stages outside public-data/ is refused before the commit'(bare remote 픽스처, 원격에 커밋이 도달하지 않음), 'v60.50 <workflow> commits only through scripts/publish-data-commit.mjs'(git commit을 가진 워크플로는 watchdog-browser.yml의 architecture/browser-data-fixture.json 재고정만 허용). 고치기 전 set(public-config.json·public-readiness.json 포함)으로 정적 검사가 두 경로를 보고한다.
- verification/residual: node scripts/ci-publish-data-commit-check.mjs; node scripts/ci-fast-plane-consumer-gate.mjs; node scripts/ci-release-revision-check.mjs; node scripts/ci-operations-contract-check.mjs; node scripts/ci-operations-status-check.mjs; node scripts/ci-ai-budget-scope-check.mjs; node scripts/ci-data-continuity-check.mjs; node scripts/ci-release-source-check.mjs; node scripts/ci-data-pipeline-contract-check.mjs. push 뒤 확인: 다음 refresh-data·refresh-screener 커밋의 변경 파일이 public-data/ 뿐인지(git show --stat), 브라우저 게이트 browser-ai-public은 이 스레드에서 돌리지 않았다.
- files: public-config.json, architecture/public-readiness.json, architecture/worker-endpoints.json, scripts/build-operations-status.mjs, scripts/lib/data-publish-sets.mjs, scripts/publish-data-commit.mjs, scripts/build-data-overlay.mjs, scripts/lib/qa-live-data.mjs, src/data/market-snapshot-loader.js, scripts/ci-publish-data-commit-check.mjs, scripts/ci-fast-plane-consumer-gate.mjs, scripts/ci-release-revision-check.mjs, scripts/ci-operations-contract-check.mjs, scripts/ci-operations-status-check.mjs, scripts/ci-ai-budget-scope-check.mjs, scripts/ci-ai-chat-reliability-contract-check.mjs, scripts/ci-ai-chat-public-route-browser-check.mjs, scripts/ci-live-invariant-check.mjs, scripts/ci-data-continuity-check.mjs, scripts/ci-data-pipeline-contract-check.mjs, scripts/ci-release-source-check.mjs, _context/RULES.md, _context/OPERATOR-RUNBOOK.md

## P2751 - v60.50 - 재무 공시 읽기가 기간이 맞지 않는 두 행을 비교하거나, 그리지 않은 막대를 가리켰다 (2026-11-24)

- symptom/reproduction: fiscal-read의 ROE 문장이 바로 앞 행이 1년 전 회계연도인지 보지 않고 자기자본 변화를 '전년보다'로 말했다(행 사이가 2년이면 2년 변화). quarter-read의 추세 판정과 재고·매출채권 읽기는 직전 분기를 60~120일로 받아 period.js isQuarterGap(75~125일)과 달랐다. 재무 공시 '이익의 질' 카드의 지금 읽기는 막대가 그려지지 않은 종목(비율이 둘 미만)에도 '위 막대는 공시된 N개 회계연도의 같은 비율입니다'라고 썼다 — 디스크의 14종목(AHR, ALAB, ALNY 등).
- root_cause: 기간 규칙이 한 곳(period.js isPriorAnnualPeriod·isQuarterGap)에 있는데 문장마다 비교 기준을 따로 적었고, 이익의 질 문장은 UI 함수 안에서 막대 조건과 다른 목록 길이로 만들어졌다.
- fix: 자기자본 변화는 isPriorAnnualPeriod를 통과한 직전 회계연도와만 비교한다. quarter-read의 두 분기 간격 판정은 isQuarterGap을 쓴다. 이익의 질 문장은 src/domain/fundamental/earnings-quality.js buildEarningsQuality가 claim으로 만들고, '위 막대' 문구는 막대를 그릴 때만 붙는다.
- violated_rule: R3 계열 — 같은 기간 규칙은 한 곳에서 (period.js)
- prevention: scripts/ci-sentence-claim-replay-check.mjs: 'v60.50 self-test: an equity change across two fiscal years was not flagged'·'the fiscal read still compares equity across a gap as "전년보다"'(2년 간격 픽스처, 고치기 전 fiscal-read로 실패 확인), 'a 65-day quarter step is still read as one quarter'·'a 65-day quarter step was not flagged'(고치기 전 quarter-read로 실패 확인). 이익의 질 문장은 디스크의 모든 filer에서 claim으로 검사된다.
- verification/residual: node scripts/ci-sentence-claim-replay-check.mjs; node scripts/ci-fiscal-quality-fixture.mjs. 디스크 영향: 자기자본·분기 간격 규칙으로 바뀐 문장 0건(795 filer), '위 막대' 문구 14종목.
- files: src/domain/fundamental/fiscal-read.js, src/domain/fundamental/quarter-read.js, src/domain/fundamental/earnings-quality.js, src/ui/components/fiscal-read.js, scripts/ci-sentence-claim-replay-check.mjs

## P2750 - v60.49 - 데이터 갱신 커밋마다 코드 상태 파일 3개(asset·release manifest, public-config)를 다시 써서 긴 브랜치가 매번 충돌했다 (2026-11-23)

- symptom/reproduction: git 이력 5,863커밋 중 3,586개가 architecture/asset-manifest.json·release-manifest.json을 바꿨고, public-config.json은 최근 53일 데이터 커밋 1,603개 중 1,603개에서 바뀌었다. 바뀐 것은 dataRevision·dataGeneratedAt·dataCycleId·dataCycleManifestRevision·generatedAt과 ai.routeEvidence의 source·observedAt·observationStatus뿐이라, 코드 브랜치를 main에 합칠 때마다 생성물 충돌과 고정값 실패가 났다.
- root_cause: 데이터 revision과 Worker 관측 시각이 코드 릴리스 파일에 복사돼 있었다. sync-data-release-manifests.mjs가 매 갱신마다 market-snapshot.revision과 data.json 주기 id를 두 manifest에 옮겨 적었고, build-operations-status.mjs가 operations-status.json ai.publicChat.health에 이미 있는 관측(source·observedAt·observationStatus)과 planes.fast.soak.observedDays를 public-config.json에 다시 적었다. 두 복사본 모두 앱이 읽지 않았다.
- fix: 데이터 revision의 정본은 public-data/operations-status.json dataRevision 하나다(주기 id는 data.json meta에 그대로). 두 manifest에서 데이터 필드 다섯 개를 지우고 sync-data-release-manifests.mjs와 refresh-data의 'Promote one data release revision' 단계를 삭제했다. public-config.json routeEvidence는 status만 남기고, fastQuotes.certification에서 soakObservedDays를 지웠다(소비자 게이트는 operations-status의 soak을 읽는다). 충돌 해소기는 manifest 표를 지우고 operations-status 경로 정책만 남겼고, --align-generated는 operations-status만 맞춘다. 데이터 오버레이는 manifest를 코드 커밋에서 가져온다.
- violated_rule: R421·R428 (데이터 revision은 한 곳에서만 발행)
- prevention: scripts/ci-release-revision-check.mjs 섹션 release-manifests-code-only: 두 manifest가 dataRevision·dataGeneratedAt·dataCycleId·dataCycleManifestRevision·generatedAt 중 하나라도 가지면 실패(고치기 전 manifest로 실패 확인). scripts/ci-operations-contract-check.mjs: operations-status dataRevision이 market-snapshot.revision과 같다. scripts/ci-generated-conflict-fixture.mjs: 정책 없는 파일의 충돌은 해소하지 않는다.
- verification/residual: node scripts/ci-release-revision-check.mjs; node scripts/ci-operations-contract-check.mjs; node scripts/ci-architecture-contract-check.mjs; node scripts/ci-generated-conflict-fixture.mjs; node scripts/ci-release-source-check.mjs; node scripts/ci-operations-status-check.mjs; node scripts/ci-fast-plane-consumer-gate.mjs. push 뒤 확인: 다음 refresh-data·refresh-screener 커밋의 --stat에 architecture/*-manifest.json이 없다.
- files: architecture/asset-manifest.json, architecture/release-manifest.json, public-config.json, scripts/build-operations-status.mjs, scripts/sync-data-release-manifests.mjs, .github/workflows/refresh-data.yml, scripts/lib/data-publish-sets.mjs, scripts/build-data-overlay.mjs, scripts/lib/align-generated-version.mjs, scripts/resolve-data-manifest-merge.mjs, scripts/resolve-generated-conflicts.mjs, scripts/ci-release-revision-check.mjs, scripts/ci-operations-contract-check.mjs, scripts/ci-architecture-contract-check.mjs, scripts/ci-generated-conflict-fixture.mjs, scripts/ci-release-source-check.mjs, scripts/ci-scenario-guidance-fixture.mjs, scripts/ci-official-references-check.mjs, scripts/ci-qa-pipeline-contract-check.mjs, _context/RULES.md

## P2749 - v60.49 - AI 계약 검사의 VIX 기록 픽스처가 월요일(UTC)마다 실패해 CI와 데이터 갱신을 막았다 (2026-11-23)

- symptom/reproduction: 2026-11-23 00:06Z부터 ci-ai-intelligence-contract-check의 'v60.46 the VIX record tool reads one sample' 블록이 실패했다. CI가 빨갛게 되면서 Refresh market data 실행이 모두 막혀 실서비스 데이터 갱신이 멈췄다.
- root_cause: 픽스처가 _aioHistory 두 줄을 Date.now()에서 달력일 1일·2일 전(iso(1), iso(2))으로 날짜 매겼다. buildCloseSeries는 시장 세션 날짜만 남기므로 UTC 월요일에는 두 줄이 일요일·토요일이 되어 VIX 줄이 하나도 남지 않았다. 검사 결과가 돌리는 요일에 따라 달라지는 결함 부류(P2223과 같은 계열, R739 위반)인데, v59.99/v60.18의 시계 이동 검사는 --check 생성기만 45일·366일 옮겨 돌렸고 계약 검사는 한 번도 다른 요일에 돌지 않았다.
- fix: e5045b8fc에서 두 줄을 previousHistorySession으로 직전 두 미국 세션에 놓았다(제품 코드는 바꾸지 않음). 같은 부류를 닫는 게이트 scripts/ci-clock-shift-check.mjs를 workspace 그룹(inputClass code, CI 전체 범위에서만 실행)에 등록했다: 벽시계를 읽는 비브라우저 code/mixed 계약 검사를 오늘, 다음 7일(01:00Z), 가장 가까운 NYSE 휴장일(15:00Z)과 KRX 휴장일(01:00Z)에 돌려 판정이 오늘과 다르면 실패한다. 시계는 scripts/lib/clock-offset.mjs(NODE_OPTIONS --import, 자식 프로세스와 vm 컨텍스트까지 이동)가 옮긴다. 부하로 생긴 타이머 경합은 단독 재실행으로 걸러 낸다.
- violated_rule: R739 (현재성 픽스처는 명시적 now를 넘긴다)
- prevention: scripts/ci-clock-shift-check.mjs: 'v60.49 <검사> gives today's verdict on <요일·휴장일>' 및 음성 대조 'v60.49 the negative control (VIX rows on calendar days 1 and 2 back) fails on some target day and passes on another'. 고치기 전 VIX 블록(git show e5045b8fc^:scripts/ci-ai-intelligence-contract-check.mjs)을 --only로 돌리면 8개 대상 요일에서 실패한다.
- verification/residual: node scripts/ci-clock-shift-check.mjs (23개 검사 x 9개 대상 통과, 약 61초, 12코어 로컬); node scripts/ci-clock-shift-check.mjs --only <고치기 전 사본> 실패 8건; node scripts/ci-qa-pipeline-contract-check.mjs; node scripts/ci-data-pipeline-contract-check.mjs.
- files: scripts/ci-ai-intelligence-contract-check.mjs, scripts/ci-clock-shift-check.mjs, scripts/lib/clock-offset.mjs, architecture/qa-pipeline.json

## P2748 - v60.48 - 한국 종목 일봉 폴백이 월요일·연휴 뒤 등락률을 0%로 적고, 네이버를 직접 불러 요청마다 실패 두 번을 냈다 (2026-11-22)

- symptom/reproduction: 실서비스 20개 화면 점검에서 기술적 분석·매크로 화면이 api.finance.naver.com과 fchart.stock.naver.com을 브라우저에서 직접 불러 종목마다 net::ERR_FAILED 두 건과 콘솔 오류를 남겼다. 같은 폴백의 종목 상세 경로(js/aio-kr-data.js)는 조회 창이 이틀이어서 월요일이나 연휴 뒤에는 한 줄만 받고, 전일 종가를 그 줄의 종가로 채워 등락률 0.00%를 기록했다.
- root_cause: 두 네이버 호스트는 교차 출처 허용 헤더를 보내지 않아 브라우저 직접 호출은 언제나 실패하는데, 세 호출 지점이 '직접 시도 후 릴레이'를 반복했다. P2337이 공급자 쪽(src/data/providers/naver-kr.js)의 주말 전일 종가만 고쳤고, 같은 응답을 읽는 종목 상세 쪽 복사본은 남았다.
- fix: 세 지점 모두 릴레이만 부른다. 종목 상세 폴백의 조회 창을 10일로 넓히고, 한 줄뿐이면 등락률을 0이 아니라 '모름'으로 둔다.
- violated_rule: 같은 응답을 읽는 코드가 두 곳에 있으면 한 곳의 수정이 다른 곳을 고치지 않는다 (R620 계열).
- prevention: scripts/ci-proxy-continuity-check.mjs가 배포되는 모든 스크립트에서 '직접 호출 뒤 릴레이' 줄을 찾아 파일과 줄 번호로 실패한다. v60.47 코드에서 세 지점 모두로 실패함을 확인했다. 한 줄 응답의 등락률은 행동 테스트가 없다(큰 비동기 함수 안의 블록).
- verification/residual: node scripts/ci-proxy-continuity-check.mjs (63 PASS, 이전 코드에서는 naver-kr.js:198, :258, aio-kr-data.js:1177로 실패)
- files: js/aio-kr-data.js, src/data/providers/naver-kr.js, scripts/ci-proxy-continuity-check.mjs

## P2747 - v60.47 - 보유 종목 추가에서 접힌 '선택 입력' 안의 칸(통화·목표가)이 거부되면 포커스가 그 칸으로 가지 못함 (2026-11-22)

- symptom/reproduction: 실서비스 v60.46에서 선택 입력 접힘이 닫힌 채 원가 통화가 거부되면 칸에는 오류 표시와 안내가 붙지만 포커스는 '추가 / 업데이트' 버튼에 남고, 안내 문구는 닫힌 접힘 안에 있어 보이지 않았다(토스트만 보임).
- root_cause: refuseField가 표시 뒤 곧바로 input.focus()를 불렀다. 닫힌 details 안의 입력란은 포커스를 받을 수 없다.
- fix: refuseField가 거부된 칸을 감싼 닫힌 접힘을 먼저 연 뒤 포커스를 준다.
- violated_rule: 거부된 입력은 표시·안내·포커스가 함께 간다 (v60.46 보유 종목 거부 한 경로)
- prevention: scripts/ci-esm-core-unit-check.mjs v60.47: 닫힌 details 안의 칸을 거부하면 접힘이 열리고 그 칸이 포커스를 받는다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs exit 0. 실서비스 화면에서의 재확인은 배포 뒤에 한다.
- files: src/ui/components/input-check.js, scripts/ci-esm-core-unit-check.mjs

## P2746 - v60.46 - callSharedAi를 채팅 전역이 설치되기 전에 부르면 요청도 콜백도 없이 멈춤 (CI browser-ai-public 간헐 실패의 원인) (2026-11-22)

- symptom/reproduction: v60.44 이후 CI의 browser-ai-public이 5번 중 4번 120초(이후 60초 멈춤 진단)로 실패했다: 'stalled at shared-ai-stream; held orchestrator 1; worker requests 0; pending none'. 로컬 단독 실행은 항상 통과했고, 같은 게이트를 6~7개 동시에 돌리면 2~4개가 같은 문구로 실패했다.
- root_cause: callSharedAi는 요청 파이프라인과 답변 오케스트레이터만 기다렸다. 본문 크기 한도는 chat-globals.js가 설치하는 AIO.aiWorkerContract에서 읽는데, 패널 스크립트가 실행된 순간부터 callSharedAi는 전역이라 chat-globals보다 먼저 불릴 수 있다. 그때 async 함수 안에서 TypeError(reading 'clientBodyTargetBytes')가 나고, 호출자가 반환 약속을 보지 않아 onDone·onError 어느 쪽도 불리지 않는다. 패널 자체 진입점은 로더가 전역 설치 뒤에 재생하므로 영향이 없었다.
- fix: 공용 AI 준비 대기(_aioAIAnswerReady)가 패널 로더(AIO.loadChat: 채팅 전역·질문 단서·프로필)까지 기다린다. 게이트는 callSharedAi가 던진 오류를 멈춤이 아니라 그 오류로 보고한다.
- violated_rule: 지연 로드 모듈이 설치하는 전역을 읽는 함수는 그 설치를 스스로 기다려야 한다 (P2171 계열)
- prevention: scripts/ci-ai-chat-public-route-browser-check.mjs v60.46: callSharedAi의 반환 약속 거부를 게이트 오류로 올린다. 수정 전 코드에서는 부하를 걸면 'callSharedAi threw: TypeError … clientBodyTargetBytes'로 실패한다.
- verification/residual: 수정 전: 동시 7개 중 4개 실패(TypeError 확인). 수정 후: 동시 8개 모두 통과. CI에서의 통과는 push 뒤 확인한다.
- files: src/app/compatibility-globals.js, scripts/ci-ai-chat-public-route-browser-check.mjs

## P2745 - v60.46 - 주말에 Yahoo가 원/달러를 다른 값으로 다시 찍으면 시세 스냅샷과 이력의 일치 검사가 데이터 갱신을 막음 (2026-11-22)

- symptom/reproduction: 11/22(일) 02시Z 이후 refresh-data가 매번 history-time에서 실패했다: 'latest row 2026-11-22 field usdkrw: 1346.13 != KRW=X completed value 1337.8 (MARKET_CLOSED)'. AAII 수집도 12시간 넘게 발행되지 못했다.
- root_cause: 이력 프로듀서는 세션이 없는 날에 찍힌 읽기를 행에 넣지 않고 마지막 세션 값을 유지한다(dropSessionlessReads). 일치 검사는 같은 읽기를 스냅샷의 완료 종가로 보고 이력과 비교했다. 토요일에는 재표기 값이 금요일 종가와 같아 통과했고, 일요일에 값이 달라지자 막혔다.
- fix: 검사가 프로듀서와 같은 세션 규칙(observationSessionDate)을 쓴다: 세션 없는 날에 찍힌 스냅샷 시세는 완료 종가가 아니므로 비교하지 않는다.
- violated_rule: 교차 산출물 일치 검사는 한쪽 프로듀서가 버리는 입력을 다른 쪽의 기준값으로 쓰면 안 된다 (P2630 계열)
- prevention: scripts/ci-history-field-time-contract-check.mjs v60.46: 스냅샷 시세의 관측일이 세션일일 때만 이력 최신 행과 비교한다.
- verification/residual: node scripts/ci-history-field-time-contract-check.mjs exit 0. observationSessionDate('usdkrw','2026-11-22T03:30Z')는 null, 금요일 22:36Z는 2026-11-20. 실패한 실행의 후보 자료로 직접 재현하지는 않았다(로그의 '세션 없는 날 읽기 4건 제외' 줄과 같은 시세다). 화면의 원/달러 값이 주말 재표기 값을 보여 주는 문제는 고치지 않았다.
- files: scripts/ci-history-field-time-contract-check.mjs

## P2744 - v60.46 - 시나리오 상태의 테마 수치 비교가 다른 레인이 바꾼 screener.json과 보류 행을 같은 입력으로 취급해 생산자 실행 20번을 막음 (2026-11-22)

- symptom/reproduction: scenario-guidance-fixture의 v58.75 단언('scenario-state.json US theme 1-month values match the live pipeline on the same close')이 11/20~22 스크리너 실행 16번, 11/15~20 시장 갱신 22:50Z 실행 4번을 실패시켰다(예: semiconductor -19.86 vs -18.86). 11/22 07:31Z 스크리너 실행도 같은 이유로 실패했다.
- root_cause: 비교 조건이 '같은 미국 종가'뿐이었다. scenario-state.json은 시장 갱신 레인이 그때의 screener.json으로 만들고, 스크리너 레인은 그 사이에 screener.json을 다시 쓴다. 또 23:00Z 전에는 기준 지수가 한 세션 늦은 테마 행이 이전 상태 값을 그대로 잇는데(heldThemeRow), 게이트의 다시 계산은 이전 상태 없이 한다. 두 경우 모두 규칙 차이가 아니라 입력 차이다(P2630과 같은 계열).
- fix: scenario-state의 basis에 screenerComputedAt(만든 screener.json의 factorComputedAt)을 남기고, 비교는 같은 종가·같은 screener.json일 때만, 보류(held) 행은 빼고 한다.
- violated_rule: 교차 레인 일치 검사는 그 레인이 바꾸는 입력을 같은 입력으로 취급하면 안 된다 (P2630)
- prevention: scripts/ci-scenario-guidance-fixture.mjs v60.46: 상태가 자신이 읽은 screener.json을 basis에 밝힌다. 이전 build-scenario-state.mjs에서 실패한다.
- verification/residual: node scripts/ci-scenario-guidance-fixture.mjs exit 0 (지금 발행본은 stamp가 없어 비교를 건너뛴다고 출력). 시장 레인 22:50Z 실패가 보류 행 때문이라는 것은 시각과 코드에서 추론했고 재현하지 않았다.
- files: scripts/build-scenario-state.mjs, scripts/ci-scenario-guidance-fixture.mjs

## P2743 - v60.46 - data overlay가 public-data 전체를 새 코드 커밋에서 가져와 생성된 지식 파일이 이전 코드 위에 실림 (2026-11-22)

- symptom/reproduction: 2026-11-19 데이터 커밋 CI의 knowledge 묶음이 'knowledge generated outputs drifted'로 15번 실패했다.
- root_cause: build-data-overlay.mjs와 resolve-release-source.mjs의 '생성 경로'가 public-data 디렉터리 전체였다. public-data/knowledge·principles·atlas 페이지 문안은 코드 push가 만드는 생성물인데, overlay는 이것까지 데이터 커밋(빨간 새 코드의 생성물)에서 가져와 마지막 초록 코드 위에 올렸다. 같은 이유로 그런 파일만 바꾼 코드 커밋은 '데이터 커밋'으로 취급됐다.
- fix: 생산자가 쓰는 경로의 정의를 하나로 했다: scripts/lib/data-publish-sets.mjs의 PRODUCER_WRITTEN_PATHS(발행 집합 전체 + 브라우저 데이터 고정 파일). resolve-release-source는 그 밖을 바꾼 커밋을 코드로 보고, overlay는 그 경로만 데이터 커밋에서 가져온다(overlay 스크립트는 저장소를 import하지 않으므로 데이터 커밋의 모듈을 git show로 읽는다).
- violated_rule: 없음 (생성 경로 목록과 발행 집합이 같아야 한다는 검사는 발행 집합 ⊂ 생성 경로 방향만 봤다)
- prevention: scripts/ci-release-source-check.mjs v60.46: 임시 저장소에서 생성된 지식 파일만 바꾼 커밋이 코드 커밋으로 판정되고, overlay가 데이터 커밋의 data.json과 코드 커밋의 지식 파일을 함께 싣는다. 이전 코드에서 첫 단언이 실패한다.
- verification/residual: node scripts/ci-release-source-check.mjs exit 0 (이전 build-data-overlay.mjs·resolve-release-source.mjs로 실패 확인). 실제 overlay 릴리스는 push 뒤 빨간 코드 push가 있을 때만 생긴다.
- files: scripts/lib/data-publish-sets.mjs, scripts/build-data-overlay.mjs, scripts/resolve-release-source.mjs, scripts/ci-release-source-check.mjs

## P2742 - v60.46 - operations-status.json이 코드 상태(라우트 소유 목록)를 복사해 데이터 커밋 CI가 43번 실패 (2026-11-22)

- symptom/reproduction: 2026-11-19~20 데이터 커밋 CI의 data 묶음이 '[operations-status] nativeLazyOwner does not match route-owners.json'로 43번 실패했고, 그 결과 converge가 인증 없는 리비전 배포를 22번 거부했다.
- root_cause: build-operations-status.mjs가 architecture/route-owners.json(코드)에서 라우트 소유 목록을 계산해 데이터 산출물에 routes로 썼고, ci-operations-status-check와 ci-retirement-contract가 그 복사본을 다시 route-owners.json과 비교했다. 새 코드 위에서 만든 데이터가 data overlay로 이전 코드 위에 실리면 복사본과 저장소가 어긋난다. 그 블록을 읽는 화면·Worker는 없었다.
- fix: 발행 계약 createOperationsStatus에서 routes 필드를 없애고, 생산자는 route-owners.json을 읽지 않으며 reconciliation.routeCount도 쓰지 않는다. 두 게이트의 복사본 비교를 지웠다. 라우트 소유와 코드의 일치는 ci-retirement-contract가 매니페스트·route-owners·bootstrap 측정으로 계속 검사한다.
- violated_rule: 없음 (데이터 산출물이 코드 상태를 복사하면 안 된다는 검사가 없었다)
- prevention: scripts/ci-operations-status-check.mjs v60.46: createOperationsStatus({ routes }) 결과에 routes가 없어야 한다. 이전 계약(routes를 그대로 복사)에서 실패한다.
- verification/residual: node scripts/ci-operations-status-check.mjs, node scripts/ci-retirement-contract.mjs, node scripts/ci-operations-contract-check.mjs exit 0. 발행된 operations-status.json의 routes 블록은 다음 생산자 실행에서 빠진다(push 뒤 확인).
- files: scripts/build-operations-status.mjs, src/data/contracts/operations.js, scripts/ci-operations-status-check.mjs, scripts/ci-retirement-contract.mjs

## P2741 - v60.46 - 보유 종목 추가에서 모르는 티커나 잘못된 통화를 거부해도 포커스가 저장 버튼에 남았다 (2026-11-22)

- symptom/reproduction: 티커 ZZZZQ나 원가 통화 "12"는 칸에 aria-invalid가 붙었지만 포커스가 추가 버튼에 남았다(실서비스 확인). 빈 티커, 수량 0, 목표가 -1은 칸으로 포커스가 갔다.
- root_cause: 거부 경로가 둘이었다: input-check.js readHoldingInputs의 refuse(표시 + 포커스)와 js/aio-workspace.js가 부르는 window._aioMarkField(표시만). 목표가는 레거시 파일이 직접 포커스를 옮겼다.
- fix: input-check.js refuseField(표시 + 안내 + 포커스, 입력한 글 유지)와 HOLDING_REFUSALS가 이 폼의 모든 거부를 소유한다. compatibility-globals.js는 window._aioRefuseField / _aioClearField만 내고, js/aio-workspace.js는 티커·원가 통화·목표가 거부에서 그것만 부른다. _aioMarkField는 지웠다.
- violated_rule: 같은 동작은 한 곳이 소유한다
- prevention: node scripts/ci-esm-core-unit-check.mjs: 'v60.46 a refused holding field is marked, focused and keeps its text', 'v60.46 the legacy holding form refuses ticker, currency and target through the one refusal path' (_pfAddOnce를 vm에서 그대로 실행). 고치기 전 js/aio-workspace.js로 실패함을 확인했다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs 통과. 브라우저 미확인: 실제 폼에서 ZZZZQ 거부 뒤 티커 칸에 포커스가 가는지.
- files: src/ui/components/input-check.js, src/app/compatibility-globals.js, js/aio-workspace.js

## P2740 - v60.46 - 검색 칸에서 한글을 조합하는 중 Escape를 누르면 확정한 글자까지 지워졌다 (2026-11-22)

- symptom/reproduction: 명령 검색에 "매크로"를 확정한 뒤 "ㅁ"을 조합하는 중 Escape를 누르면 칸 전체가 비고 결과 7건이 사라졌다(Codex 실서비스 재현). 조합 중인 글자만 취소돼야 한다.
- root_cause: 칸이 <input type="search">라 Escape의 기본 동작이 값을 지운다. behaviors/layers.js는 조합 중 Escape를 건너뛰기만 해 기본 동작을 막지 않았다. 스크리너 #scr-text-search도 type=search라 같다.
- fix: behaviors/layers.js의 문서 키 처리(부팅 때 설치)가 조합 중(isComposing 또는 keyCode 229) Escape를 받으면 대상이 search 칸일 때 기본 동작만 막는다. 층은 닫지 않고, 조합 취소는 IME가 한다. 조합 중 Enter가 결과를 열지 않는 command-search.js 동작은 그대로다.
- violated_rule: 입력한 글은 사용자가 지우기 전에 사라지지 않는다
- prevention: node scripts/ci-esm-core-unit-check.mjs: 'v60.46 Escape while composing keeps the search text (no native clear) and closes no layer'. 고치기 전 layers.js로 실패함을 확인했다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs 통과(합성 키 이벤트로 기본 동작 차단만 확인). 브라우저 미확인: 이 작업 트리에 node_modules가 없어 Playwright CDP Input.imeSetComposition 재현을 돌리지 못했다. 실제 IME에서 확정 글자가 남는지 확인이 남았다.
- files: src/ui/behaviors/layers.js

## P2739 - v60.46 - 서가가 열어 보기만 한 글을 "읽음"으로 셌다 (2026-11-22)

- symptom/reproduction: 리서치 라이브러리 서가는 글을 열기만 해도 "편 읽음", "읽은 글", 정렬 "안 읽은 글"로 표시했다. 읽었는지는 알 수 없다.
- root_cause: research-shell.js markRead가 글을 연 순간 기록되는데 문구는 읽음을 말했다.
- fix: 문구를 사실대로 바꿨다: "편 열어 봄", "이 브라우저에서 열어 본 글", 정렬 "안 열어 본 글", 책등 접근 이름 ", 열어 봄". 문구는 research-shell.js OPENED_WORDS 한 표가 소유하고, 함수·변수 이름도 opened로 바꾸고, 저장 키(research_read)와 정렬 값(unread)은 기존 기록을 지키려 그대로 두고 주석으로 밝혔다.
- violated_rule: 사실이 맞아야 한다(PRODUCT 원칙 1)
- prevention: node scripts/ci-esm-core-unit-check.mjs: 'v60.46 the research shelf says 열어 봄 for a document that was only opened'. 고치기 전 코드에서 실패함을 확인했다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs 통과. 브라우저 미확인: 서가 머리의 숫자 줄 표시.
- files: src/ui/knowledge/research-shell.js

## P2738 - v60.46 - 주기 차트를 받지 못하면 이전 차트의 추세 칩이 빈 차트 옆에 남았다 (2026-11-22)

- symptom/reproduction: AAPL 월봉처럼 봉 데이터를 받지 못한 주기로 바꾸면 차트는 비었는데 이전 차트의 "상승 추세 N봉" 칩과 레이어 줄이 그대로 남았다.
- root_cause: 레이어 줄(#stock-chart-layers)과 읽기 줄(.stock-chart-layer-read)은 attachChartLayers 안에서만 지워졌고, 실패 경로는 그 함수를 부르지 않았다. renderStockChart의 공용 초기화는 다른 줄만 지웠다.
- fix: stock-chart-layers.js clearChartLayers가 레이어 줄과 읽기 줄을 지우고, renderStockChart의 공용 초기화가 봉을 받기 전에 부른다. attachChartLayers도 같은 함수를 쓴다.
- violated_rule: 화면의 숫자와 판정은 지금 그린 자료의 것이다
- prevention: node scripts/ci-esm-core-unit-check.mjs: 'v60.46 a timeframe that failed to load leaves no layer row or read line of the previous chart' (renderStockChart 실패 경로를 실제로 돌린다). 고치기 전 stock-chart.js로 실패함을 확인했다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs 통과. 브라우저 미확인: 실패하는 주기를 실제로 열어 칩이 사라지는지.
- files: src/ui/components/stock-chart.js, src/ui/components/stock-chart-layers.js

## P2737 - v60.46 - 검색 창이 열린 채 뒤로 가면 창이 그대로 남았다 (2026-11-22)

- symptom/reproduction: 명령 검색(Ctrl+K)을 연 채 뒤로 가기를 하면 화면은 바뀌었는데 검색 창은 그대로 떠 있었다.
- root_cause: command-search.js에 화면 이동 처리가 없었고, 서랍은 자기 hashchange 규칙을 따로 가졌다: 층마다 규칙이 달랐다.
- fix: 검색 창도 behaviors/layers.js onNavigate로 연다: 뒤로·앞으로·해시 이동에서 닫히고, 옛 화면의 버튼으로 포커스를 돌려주지 않고 새 화면 제목으로 보낸다. 서랍과 같은 한 규칙이다.
- violated_rule: 같은 동작은 한 곳이 소유한다(behaviors/layers.js)
- prevention: node scripts/ci-esm-core-unit-check.mjs: 'v60.46 Back closes the command search and focuses the new screen\'s heading, not the old opener'. 고치기 전 코드에서 실패함을 확인했다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs 통과. 브라우저 미확인: 실제 뒤로 가기(마우스 뒤로, Alt+←)에서 검색 창이 닫히는지.
- files: src/ui/navigation/command-search.js, src/ui/behaviors/layers.js

## P2736 - v60.46 - 메뉴(서랍)가 열린 채 뒤로 가면 포커스가 BODY로 떨어졌다 (2026-11-22)

- symptom/reproduction: 휴대폰·아이패드 세로에서 메뉴를 연 채 뒤로 가기를 하면 메뉴는 닫혔지만 포커스가 BODY에 남아 다음 Tab이 문서 맨 위에서 시작했다.
- root_cause: responsive-shell.js가 hashchange에서 setOpen(false, false)로 포커스를 돌려주지 않고 닫았다. showPage(js/aio-core.js)가 새 화면 제목에 주는 포커스는 메뉴가 열려 있는 동안 본문이 inert라 들어가지 못했다.
- fix: behaviors/layers.js에 화면 이동 규칙을 두었다: onNavigate로 연 층은 popstate·hashchange에서 닫히고, 포커스가 BODY나 숨은·inert 영역에 남으면 새 화면의 .page-title(showPage와 같은 대상)로 간다. 서랍은 이 규칙으로 닫히고 자기 hashchange 처리는 지웠다.
- violated_rule: WCAG 2.4.3 포커스 순서
- prevention: node scripts/ci-esm-core-unit-check.mjs: 'v60.46 Back closes the navigation layers through onNavigate and focuses the new screen\'s heading', 'v60.46 Back closes the drawer and focus lands on the new screen\'s heading, not BODY'. 고치기 전 layers.js와 responsive-shell.js로 각각 실패함을 확인했다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs 통과. 브라우저 미확인: 실제 뒤로 가기에서 새 화면 제목에 포커스가 가는지(popstate 처리 순서).
- files: src/ui/behaviors/layers.js, src/ui/components/responsive-shell.js

## P2735 - v60.46 - 비교 트레이에서 종목 하나를 뺄 수 없었고, 비우면 포커스가 사라졌다 (2026-11-22)

- symptom/reproduction: 종목 비교 트레이는 전체 비우기만 있어 하나만 빼려면 표에서 다시 찾아야 했다. 비교 비우기를 누르면 트레이가 숨으며 포커스가 BODY로 떨어졌다.
- root_cause: inspector.js renderCompareTray가 종목 열에 상세 버튼만 만들었고 clear-compare 동작은 포커스를 다루지 않았다.
- fix: 각 종목 열에 "빼기" 버튼(접근 이름 "<티커> 비교에서 빼기")을 둔다. 뺀 뒤에는 그 자리에 온 종목의 빼기, 없으면 앞 종목, 트레이가 비면 비교를 추가한 컨트롤(behaviors/layers.js focusOrigin으로 기억), 그것이 없으면 검사 창의 비교 추가로 포커스가 간다.
- violated_rule: WCAG 2.4.3 포커스 순서: 누른 컨트롤이 사라지면 포커스는 가까운 다음 대상으로 간다
- prevention: node scripts/ci-esm-core-unit-check.mjs: 'v60.46 each compare item has a 빼기 button named with its ticker', 'v60.46 비교 비우기 returns focus to the control that added the compare'. 고치기 전 코드에서 실패함을 확인했다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs 통과. 브라우저 미확인: 실제 트레이의 빼기 버튼 배치(열 머리 아래)와 휴대폰 폭.
- files: src/ui/pages/screener/inspector.js, src/ui/styles/screener-quality.css

## P2734 - v60.46 - 스크리너 RSI 범위가 최소 > 최대를 받아, 실행 미리보기와 표가 서로 다른 수를 냈다 (2026-11-22)

- symptom/reproduction: RSI 80 ~ 20처럼 최소가 최대보다 큰 범위를 넣어도 아무 표시가 없었고, 실행 미리보기(workbench.js buildVisualDefinition)는 최소만 넣어 RSI 80 이상 종목을 세었는데 표(filters.js filterRows)는 두 경계를 모두 적용해 0종목이었다. 최대만 넣으면 미리보기는 조건이 없는 것처럼 셌다.
- root_cause: RSI 범위를 읽는 곳이 둘이었다: 표 필터는 두 입력을, 실행 정의 빌더는 scr-rsi-min 하나만 읽었다. 뒤집힌 범위를 판정하는 규칙이 없었고 맞춤 조건 쌍(RSI·1개월·3개월 수익률·변동폭 하한/상한)도 같은 빈틈이 있었다.
- fix: domain/screener/custom-conditions.js rangeInverted / invertedConditionPairs가 하나의 범위 규칙이다. filters.js readRsiRange를 표 필터와 실행 빌더가 함께 읽어 미리보기가 최소·최대를 모두 받는다(뒤집힌 범위는 계약이 거부해 미리보기 수가 나오지 않고 표는 0종목). 뒤집힌 RSI 범위는 input-check.js markRange로 두 칸에 aria-invalid와 "최소값이 최대값보다 큽니다" 한 줄을 단다. 맞춤 조건의 뒤집힌 쌍은 조건 안내 줄에 "함께 만족할 수 없습니다"로 적힌다.
- violated_rule: 같은 정의는 한 곳에서 계산한다
- prevention: node scripts/ci-esm-core-unit-check.mjs: 'v60.46 the run preview takes the RSI upper bound the table applies', 'v60.46 an inverted RSI range is marked on both inputs with one short message'. 고치기 전 코드에서 실패함을 확인했다.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs 통과(고치기 전 workbench.js로 실패). 브라우저 미확인: 실제 스크리너에서 80/20 입력 시 표시 위치와 모양.
- files: src/domain/screener/custom-conditions.js, src/ui/pages/screener/filters.js, src/ui/pages/screener/workbench.js, src/ui/components/input-check.js

## P2733 - v60.46 - worker/README의 KV 쓰기 상한이 영수증 48건 기준(432·624)으로 남음 — 코드는 54건(438·630) (2026-11-22)

- symptom/reproduction: worker/README.md가 하루 정상 상한 432회(384 + 영수증 48), 최악 624회라고 적었다. worker/data-plane.js는 v60.14부터 DISPATCH_RECEIPTS_PER_DAY = 48 + 6이라 정상 438, 최악 630이다.
- root_cause: ci-data-plane-contract-check가 README에 '432 successful KV writes/day'·'624/day' 리터럴이 있는지만 봐서, 코드가 바뀌어도 낡은 문구가 검사를 통과했다.
- fix: README 한 문장을 438(384 + 54)·630으로 고치고, 검사는 FAST_PLANE_WRITE_POLICY에서 읽은 값(정상 상한·영수증 수·최악)을 README에서 찾는다.
- violated_rule: 문서의 숫자를 검사할 때는 코드에서 계산한 값과 대조한다.
- prevention: README 숫자 토큰을 정책 객체에서 만든다 — 영수증 수가 다시 바뀌면 README를 고칠 때까지 실패한다.
- verification/residual: README를 432로 되돌리면 v60.46 단언이 실패함(음성 대조); 고친 뒤 PASS.
- files: worker/README.md, scripts/ci-data-plane-contract-check.mjs

## P2732 - v60.46 - Sandisk NBM 계약 비중을 매출 비중으로 적음 — 원문은 비트 물량 비중 (2026-11-22)

- symptom/reproduction: fact:sandisk:2026-investor-day-model이 NBM 계약이 'FY2027 매출의 50%, FY2028 약 3분의 2'를 덮는다고 적어 fcf-and-funding 등 아틀라스 글의 근거에 그대로 실렸다.
- root_cause: 투자자의 날 요약을 사실 원장에 옮기면서 분모(bits)를 revenue로 바꿔 적었다.
- fix: Sandisk 2026-08-13 보도자료 원문(investor.sandisk.com 'approximately 50 percent of bits in FY2027 and approximately two-thirds of bits in FY2028')을 직접 확인하고 research-facts.json 문장을 비트 비중으로 고쳤다. 가중평균 계약 기간 4년 이상은 보도자료에 없고 발표 자료(접근 불가)에 있다는 감사 기록만 있어 그대로 두었다.
- violated_rule: 수치는 원문의 분모와 함께 옮긴다.
- prevention: 사실 원장 문장을 고칠 때 원문 문구를 확인한다; 원장 한 곳만 고치고 생성물은 builder가 다시 만든다.
- verification/residual: current-evidence-ledger·research-dossiers·articles에 새 문장, ci-knowledge-generated-parity-check PASS.
- files: public-data/knowledge/research-facts.json

## P2731 - v60.46 - G5 '주가의 세 엔진' 그림 문장이 주가 = EPS × PER을 조건 없는 항등식이라 함 (2026-11-22)

- symptom/reproduction: G5 summary.visualization이 '주가 = 주당이익 × 배수(PER)는 늘 성립하는 항등식'이라고 적었다. 이익이 0 이하면 PER이 정의되지 않아 성립하지 않는다.
- root_cause: build-principles-lessons.mjs의 G5 diagram 문구가 PER의 정의역(EPS > 0)을 빠뜨렸다.
- fix: 문구를 '이익이 플러스인 기업에서 주가 = 주당이익 × 배수(PER)는 늘 성립하는 분해식이다(적자면 PER이 정의되지 않는다)'로 바꾸고 생성물을 다시 만들었다.
- violated_rule: 교육 본문의 식은 성립 조건과 함께 적는다.
- prevention: 원천 한 곳(build-principles-lessons.mjs)만 고치고 ci-knowledge-generated-parity-check가 생성물 일치를 본다.
- verification/residual: articles/principles/G5.json·articles.json·lesson-library.json·ai-retrieval-index.json에 새 문구, parity PASS.
- files: scripts/build-principles-lessons.mjs

## P2730 - v60.46 - 지식 출처 링크 — 404 주소 13곳과 날짜 붙은 출처의 '최신판' 주소 (2026-11-22)

- symptom/reproduction: sources.json의 MP-SEC(투자 기초, 37편)·MP-FED-ED(연준 교육, 11편)·MP-TREASURY·AT-CM-01 등 13개 주소가 404였다. WEB-BLS-CPI-2026-06과 PS-10은 2026년 6월 CPI 수치를 인용하면서 cpi.htm?lv=true(늘 최신 달을 보여 주는 주소)를 가리켜, 7월 발표 뒤에는 다른 달 수치가 열렸다.
- root_cause: 출처 주소는 손으로 적은 원천 파일(build-principles-lessons.mjs의 sources, research-source-seeds.json, atlas/source-packets.json·domain-source-packets.json·player-product-registry.json, content/research/principles/catalog.json, chapters.json, narrative-journey.json)에 있고, 주소가 살아 있는지나 날짜 붙은 출처가 움직이는 주소를 쓰는지 보는 검사가 없었다.
- fix: 각 주소를 직접 열어 200과 의도한 문서임을 확인한 공식 주소로 바꾸고 생성물을 다시 만들었다: investor.gov/introduction-investing, federalreserveeducation.org, BLS archives/cpi_07142026.htm, investor.gov 10-K 안내 새 경로, 재무부 interest-rate-statistics, DOE 데이터센터 전력 보고서, NIST robotics, FAA space, AMD instinct.html, KIOXIA SSD, Vertiv AI, Synopsys EDA, SEC 재무제표 입문서. OECD(MP-OECD-IND)·GAO(AT-DD-03)·TSMC 3DFabric(AT-PA-01/PP-05)은 봇 차단으로 대체 주소를 확인하지 못해 그대로 두었다.
- violated_rule: 출처는 그 주장을 확인할 수 있는 문서를 가리켜야 한다 — 날짜 붙은 수치는 그 발표본을 가리킨다.
- prevention: ci-knowledge-corpus-check core 구역에 오프라인 규칙: 날짜 붙은 출처(publishedAt 또는 id·제목의 연도)가 ?lv=true·BLS 현재 발표·/latest 모양 주소를 가리키면 실패. 네트워크 생존 확인은 게이트가 아닌 scripts/report-knowledge-source-liveness.mjs(404=dead, 403/429/5xx=판정 불가).
- verification/residual: 이전 sources.json에서 규칙이 PS-10·WEB-BLS-CPI-2026-06 두 건을 잡음(음성 대조). ci-knowledge-generated-parity-check·ci-knowledge-corpus-check PASS.
- files: scripts/build-principles-lessons.mjs, public-data/knowledge/research-source-seeds.json, public-data/atlas/source-packets.json, public-data/atlas/domain-source-packets.json, public-data/atlas/player-product-registry.json, content/research/principles/catalog.json, scripts/ci-knowledge-corpus-check.mjs, scripts/report-knowledge-source-liveness.mjs

## P2729 - v60.46 - 기술적 분석 머리글의 종가 날짜가 지수 카드가 그리는 일봉이 아니라 history.json 종가에서 나왔다 (2026-11-22)

- symptom/reproduction: 머리글은 '11/18 종가 · 일봉'인데 지수 카드는 11/17 일봉을 그리는 경우가 생길 수 있었다(Codex 관측). 카드는 자기 날짜를 '· 11/17 종가'로 따로 적어 머리글과 카드가 다른 세션을 말했다.
- root_cause: v60.30 chartsPageBasis는 '미국 카드가 그리는 마지막 봉'을 머리글 날짜로 정의했지만, 페이지는 그 함수에 indexChartReadings(history.json 종가)를 넘겼다. 지수 카드는 _aioFetchYahooChartData의 일봉을 따로 받아 그리므로 두 원천의 마지막 세션이 다를 수 있다.
- fix: createChartCards에 basisOf 옵션을 두어 지수 그리드가 자기 settled 판독에서 날짜를 정하고(카드의 일봉이 도착하거나 종가로 대체될 때마다 다시 읽고 바뀌면 카드 날짜 표시를 다시 칠함), onReadings(list, asOf)로 머리글·결론·대표 종목 부분이 그 날짜를 따른다. 카드가 아직 없으면 history 종가로 정한다(domain chartsHeaderBasis).
- violated_rule: 없음 (v60.30 정의와 구현의 어긋남)
- prevention: scripts/ci-domain-parity-check.mjs: chartsHeaderBasis가 그려진 판독이 있으면 그 날짜를, 없으면 history 종가 날짜를 쓰는지, 페이지가 지수 그리드에 basisOf로 이를 넘기고 chartsPageBasis(readings)를 직접 쓰지 않는지 검사. 이전 코드로 실패함을 확인했다.
- verification/residual: node scripts/ci-domain-parity-check.mjs. 브라우저 게이트와 실화면 확인은 이 스레드에서 돌리지 않았다(통합 때 qa-runner 브라우저 그룹).
- files: src/domain/technical/market-charts.js, src/ui/components/market-candles.js, src/ui/pages/charts.js, scripts/ci-domain-parity-check.mjs

## P2728 - v60.46 - 종목 개요의 사 주는 곳·공급하는 곳 칩이 무엇에 대한 대금인지 없이 위탁생산 발주와 광고 지면 대금을 한 줄에 섞었다 (2026-11-22)

- symptom/reproduction: 삼성전자 개요의 사 주는 곳에 Tesla(칩 구매), Qualcomm(웨이퍼·조립·테스트), Trade Desk(낙찰 광고 지면 대금)가 이름만으로 나란히 보였다. '2층 반도체, 메모리' 바로 아래라 Trade Desk가 광고 사업 관계라는 사실은 원자료 표를 열어야 알 수 있었다.
- root_cause: company-graph.js가 money-flow 연결에 문장 전체(text)만 남기고 그 hop의 what(무엇에 대한 대금)을 따로 두지 않아 칩이 보일 수 있는 구분 정보가 없었다. 별칭은 원인이 아니다: Samsung Ads는 삼성전자의 광고 사업부라 'Samsung' 연결은 법인으로 맞다.
- fix: money-flow 연결의 said 항목에 hop.what(괄호 제거, 40자)을 what으로 저장하고, 종목 개요 domain이 첫 what을 행에 싣고, 칩이 이름 옆에 '· 낙찰된 광고 지면 대금 전달'처럼 보인다. 고객·파트너 줄은 꼬리가 수치라 종류가 없어 아무것도 붙이지 않는다(추론하지 않음). 옛 graph.json은 what 없이 그대로 읽힌다. graph.json은 sync-company-profiles.mjs(로컬 작업공간 생성기)로 다시 썼다.
- violated_rule: 없음
- prevention: scripts/ci-company-profile-contract-check.mjs: money-flow 연결이 what을 갖고 고객 줄은 갖지 않는지, 발행 그래프에서 삼성전자 구매처 TTD·TSLA·QCOM이 각자 광고·칩·웨이퍼 대금을 말하는지, what 없는 옛 그래프가 null로 읽히는지 검사. 이전 그래프·코드로 실패함을 확인했다.
- verification/residual: node scripts/ci-company-profile-contract-check.mjs; node scripts/sync-company-profiles.mjs (953개 연결 중 155개에 what). 별칭 함정 스캔(등록 이름 뒤 대문자 단어 1,081건)에서 다른 법인으로 잘못 연결되는 사례를 찾지 못했다. 브라우저 화면은 이 스레드에서 보지 않았다.
- files: src/domain/entity/company-graph.js, src/domain/entity/company-overview.js, src/ui/components/company-overview.js, src/ui/styles/company-overview.css, public-data/company-profiles/graph.json, scripts/ci-company-profile-contract-check.mjs

## P2727 - v60.46 - 시장 점수 백테스트의 과거 행이 실행마다 다시 계산되는데 파일이 그 사실을 적지 않았다 (2026-11-22)

- symptom/reproduction: score-backtest-history.json의 2026-07-15 재구성 점수가 11-19 발행본 68에서 11-20 발행본 69로 바뀌었다. 굴러가는 history.json 창의 앞 세션이 빠져 그 날짜의 200일 이동평균이 성립하지 않게 됐기 때문이다(trend200maAvailable true → false). 파일은 발행 당시 값처럼 읽혔다.
- root_cause: runBacktest가 history.json 창 안의 모든 행을 매번 다시 계산해 덮어쓰고(창보다 오래된 행만 이전 실행 값 유지), 출력에는 그 규칙이 없었다. 같은 저장소의 테마 단계 이력은 재계산 행에 recomputed를 달고, 주간 장기 결과표는 정의 지문으로 재계산임을 밝힌다.
- fix: 출력에 restatement { pastRows: 'recomputed', recomputedFrom, rule }을 쓰고 note에 같은 사실을 적었다. 값을 동결(append-only)하지 않은 이유: 이 행들은 화면이 발행한 점수가 아니라 재구성이며 Pages 번들에서 제외된 연구 산출물이다. 기존 재계산 산출물의 관례(표시)와 맞췄다.
- violated_rule: 없음 (재계산 산출물이 재계산임을 밝히는 규칙이 이 하네스에 적용되지 않았다)
- prevention: scripts/ci-research-model-contract-check.mjs: 재구성 출력의 restatement.pastRows가 recomputed이고 recomputedFrom이 이번 실행의 첫 세션인지 검사. 이전 producer로 실패함을 확인했다.
- verification/residual: node scripts/ci-research-model-contract-check.mjs. git 발행본 15개에서 07-15 값 68/69와 trend200maAvailable 변화를 확인했다. 필드는 다음 refresh-data 실행 뒤 발행 파일에 나타난다.
- files: scripts/backtest-trading-score.mjs, scripts/ci-research-model-contract-check.mjs

## P2726 - v60.46 - 시장 점수 백테스트의 유효 표본이 실제로 겹치지 않는 창 수가 아니라 행 수÷보유일 내림이었다 (2026-11-22)

- symptom/reproduction: public-data/score-backtest-history.json summary가 유효 표본 5일 56·21일 12개를 적었다. 겹치지 않는 보유 구간을 직접 세면 57·13개다(Codex 독립 검산). 21일 표본이 판정 바닥 30에 못 미친다는 사실도 두 보유기간을 합친 sampleSizeSufficient 하나로만 드러났다.
- root_cause: summarizeTradingScoreBacktest가 nEff를 Math.floor(n / h)로 근사했다. 행이 연속 세션이면 앞 창의 종료 세션에서 다음 창을 시작하는 탐욕적 계수는 올림이 된다. 같은 저장소의 장기 하네스(backtest-trading-score-longrun.mjs)는 이미 세션 위치로 세는 nonOverlappingCount를 쓰고 있었다.
- fix: 상관을 계산하는 쌍마다 세션 위치를 붙이고 scripts/lib/rank-statistics.mjs nonOverlappingCount로 창을 센다. 창 수가 없는 상관은 0으로 보고 바닥을 통과하지 않는다(fail closed). 보유기간별 sample5d/sample21d('sufficient'|'insufficient')와 minIndependent를 함께 쓴다. 구간 추정·p값은 계산하지 않으며 significanceStatus UNKNOWN 그대로다.
- violated_rule: R1247 (겹치는 선행 구간은 겹치지 않는 창 수로 판단)
- prevention: scripts/ci-research-model-contract-check.mjs: 재구성 요약의 nEff가 세션 위치 계수(연속 행에서 올림)와 같고 21일이 insufficient로 표시되는지, 창 수 없는 상관이 충분으로 판정되지 않는지 검사. 이전 producer로 실패함을 확인했다.
- verification/residual: node scripts/ci-research-model-contract-check.mjs (고친 코드 통과, 이전 scripts/backtest-trading-score.mjs로 4개 실패). 발행 파일은 다음 refresh-data 실행(하루 한 번)에서 57/13으로 바뀐다.
- files: scripts/backtest-trading-score.mjs, scripts/ci-research-model-contract-check.mjs

## P2725 - v60.46 - 지연된 13F 운용사의 최근 제출(13F-NT)이 원본 공시 탭을 연 뒤에만 보였다 (2026-11-22)

- symptom/reproduction: Pershing Square(2026-03-31 보유)와 Oaktree(2026-06-30 보유)는 2026-09-30 분기에 13F-NT를 냈다(11/16, 11/17). 기본 탭(변화)에서는 분기 말 칩이 '다음 신고 지남'만 적고, 13F-NT 사유와 최근 제출일은 원본 공시 탭을 연 뒤에야 나타났다. Scion은 2025-11-03 13F-HR 뒤 제출이 없다.
- root_cause: 칩의 사유가 filing-discovery.json(원본 공시 탭에서만 불러옴)의 latestSubmission만 읽었다. 같은 정보가 페이지와 함께 오는 manager-catalog.json에도 있었다.
- fix: 판정을 src/domain/masters/filing-deadline.js의 thirteenFCurrentness(stale, reason NOTICE_FILED|NEXT_FILING_DUE, laterSubmission)로 옮겼다. 상세는 discovery가 없으면 카탈로그(registry의 manager.latestSubmission)를 넘긴다. 보유 신고보다 뒤 분기의 제출이 있으면 제출일 줄에 '최근 제출 <서식> <제출일>(<분기> 분기)'를 적는다.
- violated_rule: 없음
- prevention: scripts/ci-masters-contract-check.mjs 'v60.46 a stale filer with a later 13F-NT reads notice filed with that submission's date' 외 두 건(이전 코드에는 판정 함수가 없어 실패).
- verification/residual: node scripts/ci-masters-contract-check.mjs (통과, 이전 masters.js 실패). 브라우저로 Pershing 화면을 직접 보지는 않았다.
- files: src/ui/pages/masters.js, scripts/ci-masters-contract-check.mjs

## P2724 - v60.46 - 13F 마감일 계산이 공휴일을 건너뛰지 않았다 (2026-11-22)

- symptom/reproduction: 13F 마감(분기 말 + 45일)이 주말이면 월요일로만 넘겼다. 2026-02-14(토)는 월요일 2/16이 대통령의 날이라 실제 마감이 2/17인데 2/16로 계산해, 2025-09-30 보유가 2/17 하루 동안 '지연'으로 표시됐다. 2027-02-14(일)도 2/15가 대통령의 날이라 2/16이 마감이다.
- root_cause: src/domain/masters/filing-deadline.js가 요일만 보고 공휴일은 무시했다. 저장소에는 미국 시장 휴장일 표(market-calendar.js)가 이미 있었다.
- fix: 마감일이 주말이나 등록된 NYSE 휴장일이면 다음 영업일로 넘긴다(resolveMarketCalendarSession). SEC는 연방 공휴일에 닫는데 NYSE 표와는 성금요일(NYSE만), 콜럼버스의 날·재향군인의 날(연방만)이 다르다. 셋 다 13F 마감(5/15, 8/14, 11/14, 2/14~15) 직후에 올 수 없어 결과는 같다고 주석에 적었다. 표가 없는 해는 주말만 넘긴다.
- violated_rule: 없음
- prevention: scripts/ci-masters-contract-check.mjs 'v60.46 the Q4 2025 13F deadline rolls past Presidents' Day 2026 to Feb 17' 외 두 건. scripts/ci-data-boundary-fixture.mjs의 thirteenFStale 표 해시를 다시 고정했다(바뀐 표본은 2026-09-30의 2027-02-16 하나).
- verification/residual: node scripts/ci-masters-contract-check.mjs, node scripts/ci-data-boundary-fixture.mjs (통과, 이전 코드는 첫 검사에서 실패). 2025-11~2028-02 매일 비교에서 바뀐 날은 2026-02-17, 2027-02-16 두 날뿐이다.
- files: src/domain/masters/filing-deadline.js, scripts/ci-masters-contract-check.mjs, scripts/ci-data-boundary-fixture.mjs

## P2723 - v60.46 - 13F 금액 단위 경고가 세 운용사 중 하나씩 놓쳤다 (2026-11-22)

- symptom/reproduction: 2026-09-30 분기에 금액을 천 달러 단위로 낸 신고는 T. Rowe Price, Duquesne, Baupost 세 곳인데, 화면은 첫 365행(holdings-summary의 holdings)으로 T. Rowe와 Baupost만, 1,278행(allHoldings)이었다면 Baupost와 Duquesne만 찾았다. Duquesne의 금액·비중이 1,000배 작게 보였다. 운용사별 전체 행(198,132행)이나 웹 투영(4,652행)으로는 세 곳 모두 잡힌다.
- root_cause: detectValueScaleSuspects는 같은 CUSIP·분기의 다른 신고 두 곳 이상과 주당 가격을 비교하는데, 브라우저가 이를 잘린 표본(운용사별 상위 행)에서 돌려 비교할 종목 수가 표본마다 달랐다. 전체 행을 가진 생산자는 이 판정을 하지 않았다.
- fix: scripts/build-masters-runtime-artifacts.mjs가 모든 운용사의 전체 행 저장소를 읽는 첫 단계에서 같은 함수(src/domain/masters/value-scale.js)로 판정하고 managers[].verification.valueScaleReview {ratio, comparedRows}로 holdings-summary.json에 싣는다. 화면은 valueScaleReviewsOf로 그 상태를 읽어 기존대로 금액을 보류하고, 브라우저 쪽 판정은 지웠다. 저장소의 로컬 git 객체에서 masters-store 트리를 그대로 꺼내 생산자를 오프라인으로 다시 돌려 holdings-summary.json·index.json을 갱신했다(세 곳 게시).
- violated_rule: 없음 (판정은 가진 자료가 가장 넓은 곳에서 한 번 한다는 검사가 없었다)
- prevention: scripts/ci-masters-contract-check.mjs: 'v60.46 the masters page reads the published unit review', 'v60.46 the runtime builder detects the unit review over every manager's full rows', 그리고 웹 투영 행에서 잡히는 신고가 모두 게시돼 있어야 한다(이전 holdings-summary.json은 세 곳 모두 없어 실패).
- verification/residual: node scripts/ci-masters-contract-check.mjs (고친 코드·재생성 자료 통과, 이전 자료·코드 실패). 화면에서 Duquesne 금액 보류 안내를 직접 보지는 않았다. 다음 13F 전체 레인 실행에서 같은 결과가 나오는지 확인한다.
- files: scripts/build-masters-runtime-artifacts.mjs, src/domain/masters/value-scale.js, src/ui/pages/masters.js, public-data/masters/holdings-summary.json, public-data/masters/index.json, scripts/ci-masters-contract-check.mjs

## P2722 - v60.46 - 대가 보유 종목의 공유 주소가 다른 운용사(워런 버핏)를 열었다 (2026-11-22)

- symptom/reproduction: #masters?manager=<id> 주소로 들어오면 카탈로그에만 있는 운용사 31곳(38곳 중 정적 목록 7곳 밖) 모두 카탈로그가 도착하기 전까지 Warren Buffett(berkshire-hathaway) 화면이 보였고, 목록에 없는 id는 끝까지 버핏 화면에 머물렀다. 주소도 버핏으로 다시 쓰였다.
- root_cause: render()가 고른 운용사를 matchesList.find(...) || matchesList[0]로 정하고 그 결과를 state.selectedId에 다시 썼다. 카탈로그 전에는 registry가 정적 MASTER_REGISTRY 7곳뿐이라 요청 id가 없으면 첫 운용사로 바뀌었고, 바뀐 id가 주소 동기화로 저장돼 카탈로그가 와도 돌아오지 않았다. 요청한 운용사와 보여 줄 운용사를 가르는 판단이 화면 그리기 안에 섞여 있었다.
- fix: src/domain/masters/holdings-format.js의 resolveManagerSelection이 선택을 정한다: 목록에 있으면 그 운용사, 없으면 카탈로그 대기 중 'loading', 카탈로그가 끝났으면 'not-found'. 화면은 요청 id를 지키고, 불러오는 중·목록에 없음(카탈로그 실패 시 따로)을 상세 자리에 알린다. 다른 운용사로의 대체는 목록 필터가 알려진 운용사를 가릴 때만 남는다. page.dataset.aioMastersSelection이 상태를 드러낸다.
- violated_rule: 없음 (주소가 가리키는 대상을 다른 대상으로 바꾸지 않는다는 검사가 없었다)
- prevention: scripts/ci-masters-contract-check.mjs 'v60.46 a requested manager waits for the catalog and is never replaced by another'(카탈로그 전·후, 없는 id). 이전 holdings-format.js에는 판정 함수가 없어 실패한다. 화면 연결은 소스 문자열 고정 대신(텍스트 핀 래칫) 브라우저 검사의 몫으로 남겼다.
- verification/residual: node scripts/ci-masters-contract-check.mjs (고친 코드 통과, 이전 코드 실패). 새 브라우저 컨텍스트에서 공유 주소를 여는 확인은 하지 않았다.
- files: src/domain/masters/holdings-format.js, src/ui/pages/masters.js, scripts/ci-masters-contract-check.mjs

## P2721 - v60.46 - AI의 VIX 구간 기록 도구가 겹치는 날의 상승 비율을 '사례 약 N개' 옆에 말했다 (2026-11-22)

- symptom/reproduction: scenario_record(vix)가 'VIX 35.9 — 30~40 구간: 21거래일 뒤 오른 비율 81%(평소 64%) … 사례 약 25개 · 참고'처럼, 겹치는 528일에서 낸 비율을 근사 사례 수 옆에 붙였다. 화면의 낙폭 줄은 겹치지 않는 사례로 바뀌어 같은 구간에 두 표본의 숫자가 나왔다.
- root_cause: 도구가 stressRiskSummary가 아니라 겹치는 날의 구간 요약(horizons[21]의 hitRate·nEff)을 읽었다.
- fix: stressRiskSummary가 같은 겹치지 않는 사례에서 오른 경우(upCases·upShare)도 센다. 도구는 그 필드와 사례 수, 중앙값·하위 5%를 '겹치지 않는 사례 N개 중 M개, 평소 X%'로 말하고, 10개 미만은 비율 없이·10~29개는 '참고'(evidenceStrength)로 화면과 같은 규칙을 따른다. 기록이 다른 정의로 계산돼 있으면 화면 줄과 같은 '없음 — 다시 계산' 문장을 돌려준다. 정의가 바뀌어 outcome-stamps를 다시 만들었다.
- violated_rule: R706 (과거 빈도는 겹치지 않는 사례로)
- prevention: scripts/ci-ai-intelligence-contract-check.mjs: VIX 도구가 '오른 경우 64%(겹치지 않는 사례 64개 중 41개, 평소 64%)'와 화면과 같은 낙폭 줄을 내고 81%·'사례 약'을 쓰지 않으며, 7개 사례는 비율 없이 말한다. scripts/ci-market-lean-validation-check.mjs: upCases·upShare가 같은 사례에서 계산된다. 고치기 전 코드에서 실패.
- verification/residual: node scripts/ci-ai-intelligence-contract-check.mjs; node scripts/ci-market-lean-validation-check.mjs; node scripts/ci-expect-output-check.mjs (지문만 바뀜).
- files: src/ai/tools/market-tools.js, src/domain/market/signal/stress-outcomes.js, src/domain/market/signal/vix-band-record.js, src/domain/scenarios/outcome-stamps.js, scripts/ci-ai-intelligence-contract-check.mjs, scripts/ci-market-lean-validation-check.mjs, scripts/fixtures/expect/market-lean.expect.md

## P2720 - v60.46 - 부문 매출 줄이 회사 전체 매출 예상치와 비교됐다 (2026-11-22)

- symptom/reproduction: APPN '전문 서비스 매출'이 예상 대비 −78.8%, '클라우드 구독 매출' −38.4%, CEVA '로열티 매출'·'라이선싱 및 관련 매출' −12.9%, ESTC·APPN·NOW '구독 매출'이 회사 전체 매출 컨센서스와 비교돼 찍혔다.
- root_cause: 예상치를 붙이고 읽는 판단(consensusPeriodMatches)이 기간만 보고 범위를 보지 않았다. 제공처 컨센서스는 분기의 회사 전체 매출인데, metric이 revenue이면 부문·항목 줄도 같은 양으로 취급됐다. 브리프에는 범위 필드가 없다.
- fix: 같은 판단을 consensusQuantityMatches(기간 AND 범위) 하나로 바꿨다. figureScope는 라벨에서 기간·연도 말을 지운 뒤 전체 매출 이름(매출·총매출·순매출·매출 및 수익·Total revenue·Net sales)만 'total'로 보고, 다른 수식어가 붙은 매출 줄은 'part'로 비교하지 않는다(불분명하면 비교하지 않는 쪽). 생산자의 예상치 부착·저장분 제거와 화면·반응 읽기가 모두 이 함수를 따른다. 발행본 142개 예상치 줄 중 부문 7줄이 새로 빠지고, 해당 브리프마다 총매출 줄이 남아 판정은 유지된다.
- violated_rule: 없음 (예상치와 같은 양인지 보는 판단이 기간만 봤다)
- prevention: scripts/ci-esm-core-unit-check.mjs: 전문 서비스·로열티·라이선싱·클라우드 구독·구독·데이터센터 매출·Subscription revenue는 예상 대비가 없고 3분기 순매출·총매출·매출 및 수익·Net sales·매출은 비교된다. scripts/ci-event-briefs-check.mjs: 생산자가 부문 매출 줄에 예상치를 붙이지 않는다. 고치기 전 코드에서 실패.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs; node scripts/ci-event-briefs-check.mjs. 발행본 재분류: ESTC 구독, CEVA 라이선싱·로열티, APPN 클라우드 구독·구독·전문 서비스, NOW 구독 매출 7줄이 비교에서 빠짐.
- files: src/domain/briefing/event-briefs.js, scripts/fetch-event-briefs.mjs, scripts/ci-esm-core-unit-check.mjs, scripts/ci-event-briefs-check.mjs

## P2719 - v60.46 - 대만 월매출의 MOPS 표 생성일이 공시일(publishedAt)로 저장됐다 (2026-11-22)

- symptom/reproduction: public-data/tw-monthly-revenue.json의 16개사 10월 매출이 모두 publishedAt 2026-11-17이었다. 회사들은 10일 전후에 각자 공시하는데, 같은 날짜는 MOPS가 표를 만든 날(出表日期)이다.
- root_cause: parseRevenueRow가 TWSE t187ap05_L의 出表日期를 publishedAt으로 옮겼다. 이 데이터셋에는 회사별 공시일 필드가 없다(出表日期·資料年月·公司代號·公司名稱·產業別·營業收入·累計營業收入·備註).
- fix: 필드를 tableDate로 바꿨다(회사 줄·묶음 머리·수집 전 표지). 읽기 모델 buildTwRevenueView도 tableDate를 내고, tableDateOf가 v60.46 이전 저장분의 publishedAt을 표 생성일로 읽는다. 이어 붙는(carried) 이전 줄은 생산자가 tableDate로 바꿔 쓴다. 화면에는 이 날짜가 찍히지 않는다. 발행 파일은 네트워크 없이 생산자 경로로 다시 만들 수 없어 그대로 두었고, 다음 수집 때 새 이름으로 바뀐다.
- violated_rule: 없음 (원천 필드의 뜻을 이름이 말해야 한다)
- prevention: scripts/ci-tw-monthly-revenue-fixture.mjs: 出表日期는 tableDate로 읽히고 publishedAt으로 저장되지 않으며, 이전 이름의 저장분은 이어 붙을 때 tableDate가 되고 읽기 모델도 그렇게 읽는다. 고치기 전 코드에서 실패.
- verification/residual: node scripts/ci-tw-monthly-revenue-fixture.mjs
- files: scripts/fetch-tw-monthly-revenue.mjs, src/domain/briefing/tw-monthly-revenue.js, scripts/ci-tw-monthly-revenue-fixture.mjs

## P2718 - v60.46 - 사실에 없는 주어의 문장 주장이 '검사 통과'와 구별되지 않았다 (2026-11-22)

- symptom/reproduction: 문장 주장 검사기(claimIssues)가 주어가 facts에 없으면 날짜·값 검사를 건너뛰고 빈 배열을 돌려줬다. 비교할 것이 없음과 비교해서 맞음이 같은 결과였고, 재생 검사는 '0 issues'로만 보고했다.
- root_cause: own(=facts[subject])이 없을 때 wantDay·fact가 null이 되어 조건문이 조용히 넘어갔다. 순위 묶음(rank.among)·비교 대상(compare.against)·그림의 basis가 facts에 없을 때도 같았다.
- fix: scripts/lib/claim-validate.mjs: 이슈에 level('error'|'warning')을 두고, 비교할 사실이 없는 주어·그림·날짜·순위 묶음·비교 대상은 'unlinked' 경고로 낸다. isClaimError로 막는 오류와 구별한다(해석은 막지 않는다, 사실 오류만 막는다). ci-sentence-claim-replay-check는 경고를 따로 세어 '0 fact errors, N not compared'로 보고하고 목록을 경고로 출력한다.
- violated_rule: 없음 (검사하지 못한 것을 통과로 세지 않는다는 규칙이 이 검사기에 없었다)
- prevention: scripts/ci-sentence-claim-replay-check.mjs 자기 검사: 주어·비교 대상이 없는 주장과 basis에 사실이 없는 그림은 unlinked 경고를 내고 오류는 내지 않는다. 고치기 전 코드에서 실패.
- verification/residual: node scripts/ci-sentence-claim-replay-check.mjs — 431 시장 읽기·421 하루 기록, 0 fact errors, 0 not compared.
- files: scripts/lib/claim-validate.mjs, scripts/ci-sentence-claim-replay-check.mjs

## P2717 - v60.46 - VIX 구간 낙폭 비율과 옆의 사례 수가 다른 표본이었다 (2026-11-22)

- symptom/reproduction: 시장 상태·AI의 VIX 위험 줄이 '빠진 경우 29% (평소 17%, 겹치지 않는 사례 64개)'로 찍혔다. 29%는 겹치는 528일, 17%는 9,265일에서 계산했고 64개는 따로 센 겹치지 않는 창 수라, 비율의 분모로 읽혔다.
- root_cause: stressRiskSummary가 drawdownShare를 모든 겹치는 날로, cases를 탐욕적으로 고른 겹치지 않는 창으로 계산했다. vixBandRiskLine은 두 값을 한 괄호에 붙였다.
- fix: stressRiskSummary가 겹치지 않는 사례를 한 번 고르고 비율·적중 수(drawdownCases)·중앙값·하위 5%를 그 사례에서 계산한다(R706). 기저(allRisk)도 같은 함수라 같은 규칙. 줄은 '겹치지 않는 사례 64개 중 N개, 평소 X%'로 쓰고 10~29개는 기존대로 '참고', 10개 미만은 비율 없이. 정의가 바뀌어 outcome-stamps를 다시 만들었고, 발행본은 다음 일간 레인에서 다시 계산될 때까지 '없음 — 주간 갱신 때 다시 계산'으로 보인다(P2587 경로). 시나리오·테마의 기저(baseN, 전체 거래일)는 화면에 개수 없이 '같은 기록 전체 거래일'로만 쓰여 이번 규칙과 어긋나지 않아 그대로 둔다.
- violated_rule: R706 (과거 빈도는 겹치지 않는 사례로 — 비율이 그 사례 수 옆에 놓였지만 다른 표본에서 계산됐다)
- prevention: scripts/ci-market-lean-validation-check.mjs: 42개 겹치는 창 중 5일만 하락인 표본에서 비율은 겹치지 않는 2개 사례 중 1개 = 50%(5/42가 아님), 줄은 '118개 중 10개, 평소 14%' 형식. 고치기 전 코드에서 실패.
- verification/residual: node scripts/ci-market-lean-validation-check.mjs; node scripts/ci-market-reading-week-fixture.mjs; node scripts/ci-scenario-guidance-fixture.mjs (스탬프 일치). 발행본 재계산은 네트워크가 필요해 하지 않음.
- files: src/domain/market/signal/stress-outcomes.js, src/domain/market/signal/vix-band-record.js, src/domain/scenarios/outcome-stamps.js, src/domain/content/likelihood-grounds.js, scripts/ci-market-lean-validation-check.mjs, scripts/ci-market-reading-week-fixture.mjs

## P2716 - v60.46 - 실적 예상 대비가 연간·누적 줄을 분기 예상치와 비교했다 (2026-11-22)

- symptom/reproduction: POWL의 '연간 희석 EPS $6.04' 줄이 분기 예상 대비 +40.3%(제공처 분기 실제치로 계산)로, RGTI의 '첫 9개월 매출' 줄이 −60.7%로 찍혔다. 저장된 surprisePct는 각각 +280%, +203.6%였다. 같은 묶음: KLIC·SANM '2026 회계연도 매출', DIS '연간 조정 EPS'.
- root_cause: figureSurprise의 기간 검사가 매출의 '연간' 라벨에만 걸렸다(ANNUAL_RE, metric === 'revenue'). EPS 줄과 9개월·누적·반기 줄, '회계연도' 라벨은 그대로 분기 예상치와 비교됐다. 생산자(assembleEarningsSections)도 기간을 보지 않고 모든 매출·EPS 줄에 예상치를 붙였고, event-aftermath·earnings-context는 저장된 surprisePct를 직접 읽었다.
- fix: src/domain/briefing/event-briefs.js에 기간 분류 하나(figurePeriod: quarter·annual·cumulative, 라벨 우선, 라벨에 없으면 인용문이 한 기간만 말할 때)와 consensusQuantityMatches(뒤의 범위 판단과 한 함수)를 두고, 모든 지표에 적용한다. 기간을 말하지 않는 줄은 발표의 분기로 본다. 생산자는 분기가 아닌 줄에 예상치를 붙이지 않고 저장분에서 떼며, beatButFell·실적 문맥 줄도 figureSurprise를 읽는다. 같은 자리에서 예상치의 '발표 전 확인' 시각이 발표 뒤였던 문제(RGTI 21:05Z 발표, 22:26Z 확인)는 preReportSeenAt으로 발표 시각 이전 관측만 남기고, 화면은 저장분도 같은 규칙으로 읽는다.
- violated_rule: 없음 (예상치와 같은 기간인지 보는 규칙이 매출 연간 줄에만 있었다)
- prevention: scripts/ci-esm-core-unit-check.mjs: 연간 EPS·첫 9개월·인용문의 nine months·회계연도·상반기 줄은 예상 대비가 없고 2026 회계연도 4분기·기간 없는 줄은 비교된다. scripts/ci-event-briefs-check.mjs: 생산자가 분기 줄에만 예상치를 붙이고, 발표 뒤 관측은 발표 전 시각이 아니다. 고치기 전 코드에서 실패.
- verification/residual: node scripts/ci-esm-core-unit-check.mjs; node scripts/ci-event-briefs-check.mjs (이전 event-briefs.js로 실패). public-data/event-briefs.json 142개 예상치 줄 재분류: 연간·누적 6줄만 비교에서 빠짐.
- files: src/domain/briefing/event-briefs.js, scripts/fetch-event-briefs.mjs, src/domain/briefing/event-aftermath.js, scripts/producer/earnings-context.mjs, src/ui/components/event-briefs.js, scripts/ci-esm-core-unit-check.mjs, scripts/ci-event-briefs-check.mjs

## P2715 - v60.46 - "외부 검색 없이"라고 쓴 AI 질문이 검색 요청으로 읽힘 (2026-11-22)

- symptom/reproduction: 실서비스 v60.44(2026-11-22): "외부 검색 없이 앱의 공개 홈 자료만 사용해서 SPY의 최근 종가와 등락률, 기준일을 한 문장으로 알려줘"의 리서치 판정이 requestedByUser=true였다. requestedByUser는 웹검색을 붙이게 하고(native-search.js searchMustRun) 앱 자료 스냅샷 판정(snapshotEligible)을 막는다.
- root_cause: src/ai/research/decision.js의 EXPLICIT_SEARCH_RE가 '검색'·'search' 같은 단어만 보고 부정(없이·말고·빼고·하지 마·without·no·don't)을 보지 않았다.
- fix: 부정된 검색 구절(NEGATED_SEARCH_RE)을 지운 뒤 검색 요청 단서를 읽는다. 부정은 검색 요청이 아니다. userOptOut(설정 스위치, 실패 시 닫힘)으로 바꾸지는 않았다: 그 경로는 답에 검색 미수신 안내를 붙이기 때문이다. 최근 종가 질문의 REQUIRED 판정은 바꾸지 않았다.
- violated_rule: 없음
- prevention: scripts/ci-ai-intelligence-contract-check.mjs v60.46 블록: 부정 구절 8개(한국어·영어)는 requestedByUser가 false, 실제 검색 요청 5개는 true. 이전 decision.js에서 실패함을 확인했다.
- verification/residual: node scripts/ci-ai-intelligence-contract-check.mjs, node scripts/ci-native-search-check.mjs, node scripts/ci-regex-term-ratchet-check.mjs, node scripts/ci-pipeline-semantics-check.mjs 통과.
- files: src/ai/research/decision.js, scripts/ci-ai-intelligence-contract-check.mjs

## P2714 - v60.46 - 앱 자료로 답한 AI 답변에 "최신 수치 확인 안 됨 — 일반 설명만"과 "근거, 확인 필요"가 붙음 (2026-11-22)

- symptom/reproduction: 실서비스 v60.44, 오늘 화면 AI 패널(2026-11-22): "외부 검색 없이 앱의 공개 홈 자료만 사용해서 SPY의 최근 종가와 등락률, 기준일을 한 문장으로 알려줘"에 앱 도구 자료로 맞게 답했는데($689.81, 3.64% 하락, 11월 20일 종가) 답 맨 위에 "※ 최신 수치 확인 안 됨 — 일반 설명만"이 붙고 근거 표시는 "답변 근거, 확인 필요"였다.
- root_cause: 질문에 '최근'이 있어 리서치 판정이 REQUIRED였고, 검색이 돌지 않아 research-evidence-unavailable 사유가 붙었다. 안내 줄(summarizeAnswerLimitations)은 확인된 수치가 있는지를 publishedClaimCount(타입 claim 수)로만 판단했는데, v60.41 이후 글 우선 답변은 수치를 산문으로 싣고 필터가 요청 자료·도구 결과와 대조해 남기므로 claim 수가 0이었다. 그래서 '일반 설명만' 분기로 갔다. 근거 표시(_aioBuildAIResponseDisclosure)도 게시된 종가 claim과 장중 시세 행만 읽어, 장 마감 뒤 시세 행이 결정용이 아니면 '확인 필요'가 됐다. v60.42(P2702)는 세션 안내만 같은 기준(keptFigures)으로 고쳤고 나머지 사유 분기는 그대로였다.
- fix: 파이프라인이 게시된 답에 확인된 수치가 있는지(figuresShown = 게시된 claim 또는 필터를 통과한 산문 수치)를 한 번 정해 안내 줄에 넘긴다: 확인된 수치가 있으면 '일반 설명만'을 쓰지 않고, 일부를 뺐으면 '일부 최신 수치 확인 안 됨 — 확인된 값만 표시', 빼지 않았으면 '표시한 값 외의 최신 수치는 확인 안 됨'. claim 없이 산문 수치만 있는 답은 게이트에 appFigures(도구가 읽은 종가일)를 싣고, 근거 표시는 '앱 자료 근거 · <종가일> 종가 · 원천: 앱 자료·도구 결과'로 쓴다. 수치 필터와 리서치 판정은 바꾸지 않았다.
- violated_rule: 없음 (안내 줄이 게시된 내용이 아니라 타입 claim 수를 읽었다)
- prevention: scripts/ci-ai-intelligence-contract-check.mjs v60.46 블록: 실서비스 답 모양(리서치 REQUIRED·검색 없음·도구 종가)으로 파이프라인을 돌려 '일반 설명만'이 없고 근거 표시가 '앱 자료 근거 · 2026-11-20 종가'인지, 일부를 뺀 답은 '확인된 값만 표시', 전부 뺀 답은 여전히 '일반 설명만'·'확인 필요'인지 본다. 이전 코드에서 앞의 세 검사가 실패함을 확인했다.
- verification/residual: node scripts/ci-ai-intelligence-contract-check.mjs (고친 코드 통과, 이전 publication.js·request-pipeline.js로 3건 실패). 실모델 확인은 배포 뒤 같은 질문으로.
- files: src/ai/response/publication.js, src/ai/response/request-pipeline.js, scripts/ci-ai-intelligence-contract-check.mjs

## P2713 - v60.45 - 차트(기술적 분석) 화면에서 AI 입력창이 꺼져 있었다 (2026-11-22)

- symptom/reproduction: #technical 또는 #charts 화면에서 AI 패널을 열면 "AI 분석은 주요 분석 페이지에서 사용할 수 있습니다."만 보이고 입력창과 전송 버튼이 비활성이었다. 실서비스 평가의 RSI 정의 문항(def-rsi)이 v60.42, v60.44 두 번 모두 입력창 대기 시간 초과로 끝났다. 다른 19개 화면은 정상.
- root_cause: v59.64에서 기술적 분석 화면의 라우트가 charts가 되고 #technical이 그리로 열리게 됐는데, 채팅 패널의 화면→컨텍스트 표(_aiCtxMap, js/aio-chat.js)에는 technical 키만 있었다. window.PAGES에는 charts의 chatCtx: 'technical'이 적혀 있었지만 그 필드를 읽는 코드가 없어, 표가 둘인 채로 어긋남이 가려졌다. 평가 도구의 오류를 답 품질 문제로만 보고 화면을 열어 보지 않아 두 번 놓쳤다.
- fix: _aiCtxMap에 charts → technical을 넣었다. 아무도 읽지 않는 window.PAGES의 chatCtx 필드는 지웠다(표를 하나로). 게이트가 vertical-slices의 모든 라우트에 패널 컨텍스트가 있는지 전수 검사한다.
- violated_rule: 없음 (새 라우트를 더할 때 채팅 패널 표를 함께 보게 하는 검사가 없었다)
- prevention: scripts/ci-ai-intelligence-contract-check.mjs: VERTICAL_SLICE_CONTRACTS의 모든 라우트가 _aiCtxMap 또는 panel-contexts.js에 등록돼 있어야 한다. 고치기 전 코드에서 charts로 실패함을 확인했다.
- verification/residual: node scripts/ci-ai-intelligence-contract-check.mjs (고친 코드 통과, 이전 js/aio-chat.js로 실패). 로컬 화면에서 #technical의 AI 입력창이 켜지는지 확인.
- files: js/aio-chat.js, js/aio-core.js, scripts/ci-ai-intelligence-contract-check.mjs

## P2712 - v60.44 - v60.44 history.json was committed whole 293 times in a week when only check clocks moved (2026-11-22)

- symptom/reproduction: 2026-11-15..21: public-data/history.json (4 MB) was rewritten in 293 data commits (1,166 MB raw, 32 MB packed of about 97 MB weekly repository growth). On a closed Saturday two consecutive commits differed only in rows.*.fieldMeta.*.checkedAt and rows.*.marketSnapshotRevision.
- root_cause: history.json had no skipUnchanged entry in the freshness registry, so a run that learned nothing new still published new bytes. Four screener-lane files (sec-fiscal-history, treasury-auctions, sp500-weights, kr-investor-flows) likewise moved only generatedAt.
- fix: src/data/contracts/artifact-freshness.js: history.json is skipUnchanged with the two clock paths as volatileKeys; the four screener-lane files use DERIVED. write-freshness-ledger restores the published bytes on such a run and the ledger records the confirmation time.
- violated_rule: A file whose content did not change is not committed; the confirmation time lives in the freshness ledger.
- prevention: ci-artifact-refresh-path-check 'v60.43 a history.json run that moved only field check clocks and the snapshot revision keeps the published file; a changed close or observation time is written' and 'v60.43 the screener-lane files that usually move only generatedAt keep their published bytes on such a run'.
- verification/residual: On real commit pairs: Saturday pair equal except volatile keys, US-session and weekday-closed pairs different. Not verified: the drop in data commits and deployments, readable only from the Actions history after push.
- files: src/data/contracts/artifact-freshness.js, scripts/ci-artifact-refresh-path-check.mjs

## P2711 - v60.44 - v60.44 the browser never read the five-minute quote plane at boot and kept calling live sources with every market closed (2026-11-22)

- symptom/reproduction: Live boot on a closed Saturday (2026-11-21, v60.42): 20 external calls in 44 s and no request to the data plane /quotes. Quotes kept a 3-minute timer, the KR batch a 30-minute timer, and entering 매크로 on a Sunday re-ran the KR batch, although no price could have moved.
- root_cause: The first market-snapshot read ran before public-config resolved, so the fast-plane URL was unknown and the loader fell back to the durable snapshot for the whole visit. No refresh task read the market clock: timers, page entry and the stale report each used the raw interval. The scheduler also still held browser fetch tasks (CoinGecko global and markets, FX reference rates, Fear and Greed, sentiment history, FRED, HY OAS) for values data.json and history.json already carry.
- fix: src/app/refresh-session-policy.js is the one owner of a task's interval for the hour (refreshIntervalMs); timers, page entry and the stale report in refresh-scheduler.js all read it: closed markets stretch quotes to 30 minutes and hold the KR batch and the snapshot re-read. bootstrap.js waits up to 3 s for public-config before the first snapshot read and a marketSnapshot task re-reads the plane every 5 minutes in session. The browser fetch tasks for artifact-carried values are deleted (js/aio-data.js is 20 KB smaller) with their service-worker host patterns and health rows.
- violated_rule: A value the producer already publishes has no browser fetch, and a refresh cadence is decided in one place that knows whether a market is open.
- prevention: ci-state-machine-regression-check 'v60.43 SM-05' pins the interval per task on a Saturday, in the KR session, just after the KR close and in the US session, and that the scheduler has no raw-interval read left. ci-refresh-scheduler-model-check replays every sequence from a closed and an open clock and carries the mutant 'timers do not ask the session policy'. ci-runtime-contract-check LIVE3-10 and aio-tests T898 fail if a browser F&G or HY OAS fetcher returns; ci-sa-04-boot-network-budget keeps the task list.
- verification/residual: State-machine check 14 passed, scheduler model check 10,920 sequences R1-R4, affected QA green locally; /quotes answers 200 with 16 quotes from the production origin. Not verified: the live boot call count and the /quotes read on the deployed site (the Worker rejects a localhost origin), to be checked after push.
- files: src/app/refresh-session-policy.js, src/app/refresh-scheduler.js, src/app/bootstrap.js, js/aio-data.js, js/aio-core.js, sw.js, scripts/ci-state-machine-regression-check.mjs, scripts/ci-refresh-scheduler-model-check.mjs

## P2710 - v60.44 - v60.44 횟수가 함께 적힌 문장이 통째로 지워져 이어 묻기에서 배당수익률이 빠짐 (2026-11-22)

- symptom/reproduction: MSFT 종목 화면에서 '배당은 얼마나 줘?'라고 이어 물으면 답에 배당수익률 문장이 없고 '일부 최신 수치 확인 안 됨'이 붙었다(실서비스 평가 2026-11-22, 같은 날 실서비스에서 모델 원문을 받아 재현). 모델 원문은 '2026년 11월 20일 종가 기준 배당수익률은 0.77%였고, 해당 기간 배당은 4회였습니다.'였다.
- root_cause: 답변 수치 필터는 문장의 모든 숫자가 자료에 있어야 문장을 남긴다. 자료에는 '4회'가 있었지만 필터가 '회'를 단위로 읽지 않아 한 자리 숫자 4를 근거 없는 값으로 보고, 같은 문장의 배당수익률까지 지웠다.
- fix: 'N회'를 횟수 단위로 읽는다. 자료에 같은 횟수가 같은 단위로 적혀 있을 때만 통과한다(src/ai/response/publication.js WRITTEN_FIGURE, WRITTEN_UNITS).
- violated_rule: 문장 단위로 거르는 필터는 자료가 실제로 쓰는 표기를 모두 읽을 수 있어야 한다. 읽지 못하는 표기 하나가 옆의 확인된 수치까지 지운다.
- prevention: ci-ai-intelligence-contract-check 'v60.44 a counted number of times in the material supports the same count in the answer, so the yield sentence beside it stays': 같은 횟수는 통과, 다른 횟수(5회)와 다른 단위(4개)는 통과하지 않는다.
- verification/residual: node scripts/ci-ai-intelligence-contract-check.mjs. 실서비스 재확인은 배포 뒤 같은 질문으로 한다.
- files: src/ai/response/publication.js, scripts/ci-ai-intelligence-contract-check.mjs

## P2709 - v60.43 - v60.43 one row's trailing dividend yield above 40% rejected the whole extended screener shard for 3.5 days (2026-11-22)

- symptom/reproduction: public-data/screener-extended.json was last committed 2026-11-18T03:28Z. From then to 2026-11-21 43 of 44 'Refresh screener and SEC fundamentals' runs ended red; 29 of the failures were '[screener-extended-validator] row ABR: dividendYieldPct must be 0-40% (55.17 / 57.66 / 62.14)', each after about 20 minutes of fetching 3,885 symbols. The published shard therefore still carries no dividend fields and prices from the 2026-11-17 session.
- root_cause: v60.28 added the dividend facts with their plausibility limit only in the validator (row-facts-contract.js DIVIDEND_YIELD_MAX_PCT). The producer (price-factors.js dividendFacts) wrote any ratio, and both validators stop at the first failing row and reject the artifact, so one row outside the limit blocked every other row. The core artifact had the same exposure; its highest yield on 2026-11-21 was 28.97%.
- fix: src/domain/screener/price-factors.js owns DIVIDEND_YIELD_MAX_PCT and dividendFacts returns no dividend fields when the trailing yield exceeds it (the row keeps its price factors; absent dividend facts already read as unknown). row-facts-contract.js imports the same constant, so the producer and the validators share one limit and the validators stay strict.
- violated_rule: A plausibility limit belongs where the value is written; a validator that knows a limit the producer does not turns one bad row into an outage of the whole artifact.
- prevention: ci-data-pipeline-contract-check 'v60.43 a trailing yield above the limit publishes no dividend facts and the row still passes the contract; a yield at the limit is published': a synthetic chart whose last close collapses (60% yield) must produce a row with price factors, no dividend fields and no contract errors. It fails on the v60.42 producer (the row carried dividendYieldPct 60).
- verification/residual: ci-data-pipeline-contract-check exits 0 with the fix and fails on the previous price-factors.js (checked by restoring the old file). Not verified: a real refresh-screener run publishing the extended shard; that needs the fix pushed and the next scheduled run.
- files: src/domain/screener/price-factors.js, src/domain/screener/row-facts-contract.js, scripts/ci-data-pipeline-contract-check.mjs

## P2708 - v60.43 - v60.43 AI 답변에서 PER·PBR 문장이 지워짐 (자료는 'PER 15.7', 답은 '15.7배') (2026-11-22)

- symptom/reproduction: 실서비스 60문항 평가(2026-11-22, v60.42)에서 PER을 묻는 답 4건이 화면 값을 말하지 않고 '일부 최신 수치 확인 안 됨 — 확인된 값만 표시'로 열렸다(NVDA PER, AMD 대 NVDA 비교, 애플 이어 묻기, PER 100배 전제 질문). 밸류에이션 문항 통과율 43%.
- root_cause: v60.42에서 종목 수치를 스크리너 행 한 줄로 주기 시작했는데 이 행은 배수를 단위 없이 쓴다('PER 15.7'). 답변 수치 필터(publication.js figureSupported)는 답이 단위를 쓰면 자료의 단위와 같아야 통과시키므로 '15.7배'는 단위 없는 자료 값과 맞지 않아 문장째 지워졌다. 예전 종목 블록은 '30.0배'로 써서 드러나지 않았다.
- fix: figureSupported가 자료에 PER·PBR·PSR·PEG·EV/EBITDA로 이름 붙은 단위 없는 값을 답의 '배' 표기와 같은 수치로 본다. 지표와 종목이 같아야 한다는 조건은 그대로다(src/ai/response/publication.js MULTIPLE_METRICS).
- violated_rule: 자료의 표기를 바꾸면 그 자료를 근거로 답을 거르는 필터가 같은 표기를 읽는지 함께 확인한다.
- prevention: ci-ai-intelligence-contract-check 'v60.43 a multiple the stock row writes bare supports the same figure written with 배, for that metric and that stock only': 같은 종목·같은 지표는 통과, 다른 종목의 PER·같은 종목의 PBR 값·RSI는 통과하지 않는다. 수정 전 publication.js에서 실패함을 확인했다.
- verification/residual: node scripts/ci-ai-intelligence-contract-check.mjs (수정 전 파일로 되돌리면 실패). 실서비스 재평가는 배포 뒤 해당 문항만 다시 돌려 확인한다.
- files: src/ai/response/publication.js, scripts/ci-ai-intelligence-contract-check.mjs

## P2707 - v60.42 - 도구를 쓰는 AI 질문 하나가 하루 질문 한도를 두세 번 차감 (2026-11-22)

- symptom/reproduction: 도구를 쓰는 질문은 모델 요청이 2~3번 나가는데 요청마다 연결당 하루 150개, 전체 하루 300개 한도에서 한 번씩 차감됐다. 실제로 쓸 수 있는 질문 수가 절반 이하였다.
- root_cause: 공용 Worker의 한도 장부가 재시도 키(:retry1/2)만 면제하고 같은 질문의 도구 라운드(:r1, :r2), 도구 없는 대체 요청(:plain), 빈 답변 재작성(:w1) 키는 새 질문으로 셌다(v60.02에서 도구 루프를 붙일 때 장부를 맞추지 않음).
- fix: 같은 연결에서 오늘 집계된 질문의 이어지는 요청은 연결별·전체 하루 질문 수에서 뺀다. 금액 예약과 월 한도는 요청마다 그대로다. 허용 접미사는 질문 하나당 정해진 21가지로 닫혀 있고 그 밖의 키는 질문으로 센다(cloudflare-worker-proxy.js).
- violated_rule: R1
- prevention: 한도 장부 모델 검사에 이어지는 요청 전이를 넣었고, Worker 계약 테스트가 도구 라운드는 한도를 쓰지 않고 지어낸 접미사는 쓴다는 것을 검사한다.
- verification/residual: node scripts/ci-ai-ledger-model-check.mjs
- files: cloudflare-worker-proxy.js, scripts/ci-ai-ledger-model-check.mjs, worker/openai-contract.test.mjs

## P2706 - v60.42 - 도구가 있는 AI 채팅 턴에도 모든 자료를 미리 실어 지시문이 6만 자 (2026-11-21)

- symptom/reproduction: 실서비스에서 두 종목 수익률 비교 질문의 지시문이 6만 자(입력 약 3만 4천 토큰)였고 질문마다 두 번 전송됐다. 참고 자료 묶음 약 1만 9천 자, 근거 목록 1만 2천 자, 겹치는 규칙 블록이 대부분이었고 답변 준비에만 약 10초가 걸렸다.
- root_cause: v60.02에서 모델이 자료를 요청하는 도구를 붙였지만 그 전의 조립(질문을 보고 모든 자료를 미리 싣는 방식)을 그대로 두었다. 두 설계가 함께 돌아 같은 자료가 미리 실리고 도구로도 요청됐다.
- fix: 도구를 주는 턴은 짧은 지시문을 쓴다(src/ai/prompt/lean-prompt.js): 역할 다섯 줄, 화면의 시장 판정과 확정 종가, 질문에 나온 종목의 스크리너 행. 통합 리서치·기술 지표·재무·뉴스·섹터 비교·근거 목록은 미리 싣지 않고 도구로 읽는다(통합 리서치는 새 reference 도구). 도구가 없는 빠른 답변 턴은 기존 조립을 쓴다. 로컬 실측: 같은 질문 14,675자, 시장 상태 질문 12,008자.
- violated_rule: R1
- prevention: scripts/ci-chat-screen-tool-check.mjs가 짧은 지시문의 내용과 크기(도구 안내+종목 행+원칙 9천 자 미만), 미리 싣던 블록이 도구 턴에서 빠지는지를 검사한다.
- verification/residual: node scripts/ci-chat-screen-tool-check.mjs
- files: src/ai/prompt/lean-prompt.js, src/ai/tools/market-tools.js, src/ai/tools/registry.js, src/ai/response/answer-principles.js, src/app/chat-globals.js, js/aio-chat.js, scripts/ci-chat-screen-tool-check.mjs

## P2705 - v60.42 - 모든 AI 채팅 질문에 8천 자 학습 교재 블록이 실림 (2026-11-21)

- symptom/reproduction: 두 종목의 3개월 수익률 비교 질문의 지시문이 6만 자였고, 그중 8천 자가 질문과 무관한 시장 학습 교재였다. 지시문이 전송 한도에 닿아 요청마다 잘렸고, 잘린 길이가 달라 두 번째 요청이 캐시를 쓰지 못했다.
- root_cause: 교재 블록이 질문이 아니라 화면 목록으로 선택됐고 그 목록이 모든 화면을 덮었다(P1740이 AI 인프라 프레임에서 고친 것과 같은 종류).
- fix: 교재 블록은 질문이 그 주제(손절, 물타기, 주도주, 복기 등)를 물을 때만 싣는다(js/aio-chat.js).
- violated_rule: R1
- prevention: 실서비스 평가가 지시문 길이와 걸린 시간을 잰다. 참고 자료는 질문으로 고른다.
- verification/residual: node scripts/ci-ai-chat-reliability-contract-check.mjs
- files: js/aio-chat.js

## P2704 - v60.42 - AI 답변에서 앱에 있는 원달러 종가 문장이 빠지고 "**"가 남음 (2026-11-21)

- symptom/reproduction: 원달러 환율 질문에 앱의 11/20 종가 1,346.13원 문장이 "근거 수치 없음"으로 빠졌고, 답이 짝 없는 "**"와 "실시간 환율은 확인된 값이 없습니다"로 시작했다. 안내는 환율 문장을 "주가 문장"이라고 불렀다.
- root_cause: 종가 행의 단위 krw_per_usd가 단위 대조표에 없어 "원" 표기와 맞지 않았다. 문장 분리가 닫는 굵은 표시를 다음 문장에 붙여, 문장 하나를 빼면 표시가 홀수로 남았다.
- fix: 단위당 가격은 호가 통화로 대조한다(원달러는 원, 유가·금은 달러, 시세 행은 행의 통화). 굵은 표시는 문장마다 짝을 맞추고, 환율 주제를 따로 이름 붙인다(src/ai/response/publication.js).
- violated_rule: R1
- prevention: 게이트가 환율 종가 문장의 결속과, 굵은 구간 안 문장 제거 뒤 표시 짝을 확인한다.
- verification/residual: node scripts/ci-ai-intelligence-contract-check.mjs
- files: src/ai/response/publication.js

## P2703 - v60.42 - AI 답변의 "확인된 수치"에 내부 표기와 제공자 이름이 보임 (2026-11-21)

- symptom/reproduction: "NVDA · price: 125.53currency [live:yahoo-proxy · 2026-11-20T21:00:01.000Z]", "15.1배: 15.1배 [consensus tool · 2026-11-21]" 같은 줄이 답변에 보였다.
- root_cause: 수치 줄이 원시 값·내부 단위 단어·출처 식별자를 그대로 이어 붙였고, 시세 행에는 표시 이름이 없어 "티커 · price"로 떨어졌다.
- fix: 수치 줄은 독자 표기로 쓴다: "NVDA 종가: $125.53 [2026-11-20]", "삼성전자 종가: 183,100원". 제공자 이름은 쓰지 않고 날짜만 남긴다. 이름이 이미 값을 말하면 값을 두 번 쓰지 않는다. 숫자가 아닌 값은 확인된 수치로 올리지 않는다(src/ai/response/renderer.js, publication.js).
- violated_rule: R1
- prevention: 게이트가 시세·PER 줄의 표기와 문자열 값의 분류를 확인한다.
- verification/residual: node scripts/ci-ai-intelligence-contract-check.mjs
- files: src/ai/response/renderer.js, src/ai/response/publication.js

## P2702 - v60.42 - 앱 자료로 답한 AI 답변 위에 "최신 수치 확인 안 됨 — 일반 설명만"이 붙음 (2026-11-21)

- symptom/reproduction: 조건 검색 표나 날짜가 붙은 종가로 답한 답변 8개와 날씨 답변이 "최신 수치 확인 안 됨 — 일반 설명만"으로 시작했다.
- root_cause: 본문을 글로 받는 답변은 수치마다 형식화된 주장이 없어 항상 "계획 불일치"로 읽혔고, 한계 문구가 필터가 실제로 뺀 것이 아니라 그 판정을 따랐다. 세션 근거 안내도 게시된 주장이 있을 때만 생략됐다.
- fix: 한계 문구는 필터가 실제로 뺀 수치 문장을 따른다. 모든 수치가 필터를 통과했고 웹검색 수치가 없으면 세션 안내를 붙이지 않는다(src/ai/response/request-pipeline.js).
- violated_rule: R1
- prevention: 게이트가 근거 있는 글 답변과 날씨 답변에 문구가 없고, 지어낸 수치에는 남는지 확인한다.
- verification/residual: node scripts/ci-ai-intelligence-contract-check.mjs
- files: src/ai/response/request-pipeline.js

## P2701 - v60.42 - AI 채팅의 종목 PER·배당·수익률이 종목 화면 값과 다르거나 웹에서 옴 (2026-11-21)

- symptom/reproduction: 엔비디아 PER을 물으면 화면의 15.68이 아니라 컨센서스 조정 EPS 기준 15.1을 답했고, 마이크로소프트 배당과 삼성전자 50일선 위치는 웹검색 수치로 답했다. 평가의 종목 질문 통과율이 41%였다.
- root_cause: 종목 화면·스크리너 표에 보이는 행 값(PER, PBR, ROE, 배당수익률, 매출 성장률, 기간 수익률, 이동평균 대비)을 한 종목에 대해 읽는 도구가 없었다. screen 도구는 조건 검색만 받았다.
- fix: screen 도구에 symbols를 더해 지정 종목의 스크리너 행을 같은 엔진과 같은 조건 읽기로 돌려준다(미국·한국 모두, DB에 없는 종목은 이름을 밝힘). 도구 안내문은 화면 값을 먼저 말하고 다른 기준의 값은 기준을 밝혀 덧붙이게 한다.
- violated_rule: R1
- prevention: 게이트가 지정 종목 검색의 PER이 스크리너 행의 PER과 같은지 확인한다.
- verification/residual: node scripts/ci-chat-screen-tool-check.mjs
- files: src/ai/context/screener-query.js, src/ai/tools/market-tools.js, src/ai/tools/registry.js

## P2700 - v60.42 - AI 채팅 답변 10건 중 1건이 본문 없이 "문장이 남지 않았습니다"로 끝남 (2026-11-21)

- symptom/reproduction: 실서비스 60문항 평가에서 6개 답변이 "응답 길이 한도 — 일부만 표시 / 확인된 근거로 쓸 수 있는 문장이 남지 않았습니다"로 끝났다(시장 판정, 코스피, SMH, 삼성전자·SK하이닉스 비교, 애플 PER 후속 질문).
- root_cause: 현재 시점 질문에 주입 자료가 없으면 웹검색을 강제하는 규칙이 자료 도구보다 먼저 만들어져 그대로 남아 있었다. 모델이 도구로 종가를 받은 뒤에도 다음 요청은 웹검색만 허용하고 호출을 강제했고, 모델은 글을 쓰지 못한 채 추론 항목만 100개 내다가 제공자의 항목 한도(max_messages)에서 끊겼다. 클라이언트는 본문이 없는 끊긴 응답을 그대로 답으로 게시했다.
- fix: 자료 도구가 있는 답변에서는 독자가 검색을 요청했을 때만 검색을 강제한다(src/ai/research/native-search.js). 본문 없이 끊긴 응답은 낮은 추론 강도와 도구 호출 없음으로 한 번 다시 요청한다(src/ai/tools/loop.js rewriteEmpty).
- violated_rule: R1
- prevention: 실서비스 평가 실행기(scripts/ai-chat-eval.mjs)가 빈 답을 실패로 센다. 도구 루프 게이트가 본문 없이 끊긴 응답의 재요청을, 검색 게이트가 도구가 있을 때 강제 검색이 없음을 확인한다.
- verification/residual: node scripts/ci-ai-chat-reliability-contract-check.mjs
- files: src/ai/tools/loop.js, src/ai/research/native-search.js, js/aio-chat.js

## P2699 - v60.41 - 보유 종목 질문이 모델 호출 뒤에 'AI 안전 모드'로 바뀌고 채팅에서 동의할 방법이 없음 (2026-11-21)

- symptom/reproduction: '내 보유 종목 기준으로 지금 조심할 게 뭐야'를 물으면 29초 뒤 완성된 답이 'AI 안전 모드 … 동의 후에만'으로 바뀌었다. 채팅 안에는 동의 버튼이 없었고, 포트폴리오 화면 밖에서는 보유 종목이 답에 쓰이지 않았다.
- root_cause: 보유 종목 전송 동의를 답이 나온 뒤의 행동 검사가 확인했다. 질문이 개인 질문인지, 동의가 있는지를 모델 호출 전에 정하는 곳이 없었다.
- fix: 개인 질문 판정을 한 모듈(src/ai/context/personal-turn.js)로 모았다. 보유 종목이 있고 동의가 없으면 모델을 부르기 전에 채팅에서 한 번 묻고, '동의하고 답하기'와 '보유 종목 없이 답하기' 두 버튼이 같은 질문을 다시 보낸다. 동의한 사용자는 어느 화면에서든 보유·관심 종목이 질문과 함께 간다. 답이 나온 뒤 막던 검사는 지웠다.
- violated_rule: R1
- prevention: 동의가 필요한 자료는 호출 전에 정한다. 게이트가 동의 없는 보유 종목 질문이 모델 호출 없이 물음으로 끝나는지 확인한다.
- verification/residual: node scripts/ci-ai-intelligence-contract-check.mjs
- files: src/ai/context/personal-turn.js, src/ai/context/choosing-blocks.js, src/app/chat-globals.js, js/aio-chat.js, js/aio-core.js, js/aio-qa-audits.js

## P2698 - v60.41 - AI 답변이 JSON 한 덩어리여서 길이 제한에 잘리면 전부 버려지고 쓰는 동안 아무것도 보이지 않음 (2026-11-21)

- symptom/reproduction: '요즘 돈이 어디로 가고 있어'를 물으면 31초 뒤 '답변 형식이 완성되지 않아'만 나왔다. 답을 받는 동안 화면에는 대기 문구만 있었다.
- root_cause: 모델이 본문과 근거를 하나의 JSON 객체로 썼다. 끝이 잘리면 JSON이 닫히지 않아 본문까지 읽을 수 없었고, 닫히기 전에는 화면에 보여 줄 문장이 없었다.
- fix: 모델이 본문을 먼저 일반 글로 쓰고, 근거·출처·이어 물을 질문은 맨 끝의 한 블록으로 쓴다(src/ai/response/answer-envelope.js). 끝 블록이 없거나 깨져도 본문은 남는다. 쓰는 동안 본문을 같은 검사를 거쳐 0.35초마다 보여 주고, 끝나지 않은 마지막 문장은 보이지 않게 둔다. JSON 조각을 정규식으로 되살리던 복구 코드는 지웠다.
- violated_rule: R1
- prevention: 읽는 사람에게 보일 글은 구조 블록보다 먼저 온다. 게이트가 잘린 답, 깨진 끝 블록, 쓰는 중인 답에서 본문이 남는지 확인한다.
- verification/residual: node scripts/ci-ai-intelligence-contract-check.mjs && node scripts/ci-ai-chat-reliability-contract-check.mjs
- files: src/ai/response/answer-envelope.js, src/ai/response/claim-ledger.js, src/ai/response/publication.js, src/ai/response/request-pipeline.js, js/aio-chat.js, scripts/lib/answer-envelope-fixture.mjs

## P2697 - v60.41 - AI 채팅이 확정 종가를 2분 규칙으로 막아 앱에 있는 가격을 '확인된 가격 없음'으로 답함 (2026-11-21)

- symptom/reproduction: 장이 닫힌 뒤 'NVDA 어떤 회사고 지금 가격은 어디야'를 물으면 39초 뒤 가격을 답하지 않았다. 앱에는 종가 125.53과 고점 대비 -48.4%가 있었다.
- root_cause: 가격 사용 판정이 장중 시세용 규칙 하나였다. 관측이 2분 안이고 두 번째 출처가 확인해야만 쓸 수 있었고, 장 마감 뒤의 확정 종가도 같은 규칙으로 막혔다. 제품은 종가 기준인데 판정은 장중 기준이었다.
- fix: 가격 기준 판정을 한 함수(src/ai/time/quote-basis.js)로 모았다. 정규장이 끝났고 관측이 그 종가 시각이면 날짜를 붙인 종가로 쓴다. 장중에만 2분·두 출처 규칙이 남는다. 출처가 서로 다르면 어느 쪽이든 막는다. 시세가 없거나 관측 시각이 없으면 도구의 완성봉 종가를 쓰도록 안내한다.
- violated_rule: R1
- prevention: 가격 기준은 시장 세션으로 정한다. 게이트가 마감 뒤 종가 허용, 장중 2분 규칙, 출처 충돌 차단을 각각 확인한다.
- verification/residual: node scripts/ci-ai-evidence-contract-check.mjs
- files: src/ai/time/quote-basis.js, js/aio-data.js, js/aio-core.js, js/aio-chat.js, src/ai/research/native-search.js, src/ai/context/stock-trend-line.js

## P2696 - v60.41 - AI 채팅의 조건 검색이 스크리너와 다른 규칙을 써서 실제 72종목인 조건에 '결과 없음'을 답함 (2026-11-21)

- symptom/reproduction: 실서비스에서 '미국 대형주 중 PER 20 이하, 3개월 수익률 플러스'를 물으면 11초 뒤 결과 없음이 나왔다. 같은 조건을 스크리너 화면에 넣으면 72종목이다. 과매도는 매도 신호 종목으로, 시가총액이 없는 행은 소형주로 읽혔다.
- root_cause: 채팅의 screen 도구는 문장을 정규식으로 읽는 별도 엔진(src/ai/context/screener-query.js)이었고, 스크리너 화면의 조건 엔진(custom-conditions.js)과 시가총액 구간(row-presentation.js)을 쓰지 않았다. 같은 질문의 정의가 두 벌이었다.
- fix: screen 도구가 구조화된 조건(시장·규모·섹터·테마·지수·조건 33종·정렬·개수)을 받아 스크리너와 같은 엔진으로 실행한다. 정규식 엔진은 지웠다. 0건이면 어느 조건이 모두 걸렀는지, 자료가 없는 조건인지를 함께 돌려준다. 조건 읽기와 테마 별칭은 화면 코드에서 도메인으로 옮겨 화면과 채팅이 같이 쓴다.
- violated_rule: R1
- prevention: 같은 질문에 답하는 정의는 한 곳에 둔다. 게이트가 채팅 도구 결과와 스크리너 엔진 결과를 같은 행에서 비교한다.
- verification/residual: node scripts/ci-chat-screen-tool-check.mjs
- files: src/ai/context/screener-query.js, src/ai/tools/market-tools.js, src/domain/screener/condition-read.js, src/domain/screener/theme-aliases.js, src/domain/screener/row-presentation.js, scripts/ci-chat-screen-tool-check.mjs

## P2695 - v60.40 - v60.39 뒤에도 history.json이 매 주기 251행을 다시 씀: 재기록의 주된 경로는 공포·탐욕 지수 과거 그래프였음 (2026-11-21)

- symptom/reproduction: v60.39 배포 뒤 첫 수집 커밋(fb1748854)에서 420행 중 251행이 바뀌었고, 바뀐 것은 fg 필드의 확인 시각뿐이었다.
- root_cause: updateHistory가 CNN 과거 그래프의 1년치 점을 매 주기 새 수집 시각으로 덮어썼다. v60.39는 일봉 백필과 스크리너 폭 경로만 막았고, 수정 전 차이를 필드별로 나눠 보지 않아 이 경로를 놓쳤다.
- fix: 이미 기록된 점(값과 관측이 같은 점)은 확인 시각을 그대로 둔다. 같은 커밋에 적용하면 바뀌는 행이 251개에서 2개가 된다.
- violated_rule: R1
- prevention: 시각만 바뀌는 재기록을 고칠 때는 수정 전 실제 커밋 차이를 필드별로 세고, 배포 뒤 첫 커밋에서 다시 센다.
- verification/residual: node scripts/ci-history-field-time-contract-check.mjs
- files: scripts/producer/history.mjs

## P2694 - v60.39 - history.json이 매 주기 값은 0~3개만 바뀌는데 과거 250여 행의 확인 시각을 다시 찍어 통째로 새로 커밋됨 (2026-11-21)

- symptom/reproduction: 연속 커밋 다섯 건에서 값 셀은 0~3개, 확인 시각은 283~659개가 바뀌었다. 사흘간 147개 판이 묶음 기준 19.5MB로 저장소 증가의 가장 큰 몫이었다.
- root_cause: mergeBackfillBars가 같은 일봉을 다시 읽으면 값과 관측이 같아도 그 셀의 메타를 새 수집 시각으로 덮어썼다.
- fix: 값이 같고 확인 시각 말고는 메타가 같은 일봉은 같은 관측으로 보고 기존 기록을 그대로 둔다.
- violated_rule: R1
- prevention: 세션 모델 검사(B1)에 같은 관측 건너뛰기를 적고 지문을 갱신했다. 실제 history.json에 같은 일봉 9,313개를 다시 읽혀 파일이 바뀌지 않음을 확인했다.
- verification/residual: node scripts/ci-history-session-model-check.mjs
- files: scripts/producer/history.mjs, scripts/ci-history-session-model-check.mjs, architecture/model-check-coverage.json

## P2693 - v60.38 - 대가 보유의 Vanguard 카드가 그룹 전체 이름으로 영국 자회사 한 곳의 13F를 보여 줌 (2026-11-21)

- symptom/reproduction: 카드 이름은 Vanguard Group인데 보유 합계는 영국 법인(CIK 0001680208) 한 곳의 신고분이라 그룹 규모와 맞지 않는다.
- root_cause: manager-catalog의 표시 이름과 신고 법인 이름이 cik가 실제로 신고하는 법인과 달랐고, familyCiks는 어떤 수집기도 읽지 않았다.
- fix: 표시 이름과 신고 법인을 실제 신고 법인(Vanguard Asset Management, 영국)으로 바로잡고 쓰이지 않는 familyCiks를 지웠다. 본체 CIK로 바꾸는 것은 신고 여부를 확인한 뒤의 일로 남긴다.
- violated_rule: R1
- prevention: ci-masters-contract-check가 신고 법인 표기가 그 cik의 단일 법인을 가리키는지 본다.
- verification/residual: node scripts/ci-masters-contract-check.mjs
- files: public-data/masters/manager-catalog.json, public-data/masters/index.json, scripts/ci-masters-contract-check.mjs

## P2692 - v60.37 - 장중 뉴스와 종목 뉴스 메모가 정정 기사를 원 기사와 같은 사건으로 버릴 수 있음 (2026-11-21)

- symptom/reproduction: 발행된 데이터에는 아직 사례가 없다. 코드상 장중 속보 칸과 종목 뉴스 메모는 이미 실린 기사와 제목이 비슷한 정정 기사를 같은 사건으로 보고 싣지 않는다.
- root_cause: 본 뉴스 묶음의 같은 사건 판정은 정정 기사를 제외하지만, 같은 파일의 selectNewsIntraday와 selectTickerNewsMemo는 그 제외 없이 newsSameEvent를 불렀다.
- fix: 두 경로 모두 정정 기사(isNewsRevisionRow)는 같은 사건 판정에서 뺀다. R702 문구를 이 동작에 맞췄다.
- violated_rule: R702
- prevention: R702가 발행 선택의 같은 사건 기준과 정정 기사 예외를 코드 이름과 함께 적는다.
- verification/residual: node scripts/ci-news-ranking-check.mjs
- files: scripts/lib/news-selection.mjs, _context/RULES.md

## P2691 - v60.36 - 설정되지 않은 relay를 화면에 들어갈 때마다 다시 호출 (2026-11-21)

- symptom/reproduction: 매크로·기술적 분석·테마 화면에 들어갈 때마다 /relay?provider=bok, kosis가 503을 받았다.
- root_cause: Worker에 한국은행·KOSIS 키가 없는데 클라이언트는 성공해야만 결과를 기억해서, 실패한 호출을 매 진입과 30분 주기로 되풀이했다.
- fix: /health가 그 provider를 미설정으로 알리거나 그 페이지에서 'not configured' 503을 받았으면 relay 주소를 주지 않아 기존 '경로 없음' 폴백으로 간다. 일시적 503은 기억하지 않는다.
- violated_rule: 가볍게 유지한다 (PRODUCT.md 원칙 6)
- prevention: ci-proxy-continuity-check가 미설정 provider에 relay 주소가 나오지 않는지 확인한다.
- verification/residual: node scripts/ci-proxy-continuity-check.mjs
- files: src/data/providers/proxy-transport.js

## P2690 - v60.36 - 13F 보유 금액이 일부 운용사에서 1000배 작게 수집됨 (2026-11-21)

- symptom/reproduction: T. Rowe Price, Duquesne, Baupost의 보유 금액이 주당 1달러 미만으로 계산될 만큼 작았다(T. Rowe Price 합계 9.9억 달러, 실제 약 9,937억 달러).
- root_cause: 수집기 두 곳이 정보표의 value를 모두 달러로 읽었다. 이 신고들은 천 달러 단위로 적혀 있고 표지 합계도 같은 단위라 기존 합계 대사로는 잡히지 않았다.
- fix: 신고 한 건마다 주식 행의 value/shares 중앙값이 0.001~1달러이면 천 달러 신고로 보고 행 값과 표지 합계를 1000배 한다(scripts/lib/13f-value-unit.mjs). 운용사 이름은 보지 않는다.
- violated_rule: 사실이 맞아야 한다 (PRODUCT.md 원칙 1)
- prevention: pipeline-semantics MASTERS-13F-UNIT-01이 천 달러 신고와 달러 신고, 재적용 시 불변을 확인한다.
- verification/residual: node scripts/ci-pipeline-semantics-check.mjs
- files: scripts/lib/13f-value-unit.mjs, scripts/collect-13f-reference.mjs, scripts/collect-13f-history-rows.mjs

## P2689 - v60.35 - 기술적 분석 대표 종목 카드가 화면 밖이면 영영 '불러오는 중' (2026-11-20)

- symptom/reproduction: 실서비스 데스크톱에서 대표 종목 카드 10개 중 8개가 '불러오는 중'으로 남았고, 빠르게 스크롤해 지나친 카드(META, GOOG, LLY)는 끝까지 그려지지 않았다.
- root_cause: 카드마다 화면에 들어올 때만 일봉을 요청했는데, 대기 중인 카드도 '불러오는 중'으로 표시했고 건너뛴 카드는 다시 관측되지 않았다.
- fix: 대표 종목 보기가 보이면 모든 카드가 동시 4건 한도의 대기열로 일봉을 받는다. 카드별 스크롤 관측은 지웠다.
- violated_rule: 화면 검증은 실서비스·사용자 관점으로 (CLAUDE.md 작업 규칙)
- prevention: ci-architecture-browser-check가 대표 종목 보기를 연 뒤 모든 카드가 그려지는지 본다.
- verification/residual: node scripts/ci-architecture-browser-check.mjs
- files: src/ui/components/market-candles.js, src/ui/pages/charts.js

## P2688 - v60.32 - v60.31 push 뒤 배포가 8시간 반 멈춤: 종목 화면 검사가 회사 설명이 오기 전에 읽어 CI에서 실패했고, 이후 데이터 갱신 42회가 옛 코드와 새 데이터 조합으로 실패 (2026-11-20)

- symptom/reproduction: v60.31 소스 push(d6b2081e2)의 CI에서 browser-entity-quality가 두 번 실패(사업 설명 자료 없음, 출처 링크 없음). 그 뒤 데이터 갱신 실행마다 operations-status 검사가 nativeLazyOwner 불일치로 실패했고 실서비스는 v60.30, 데이터는 517분 묵음.
- root_cause: (1) ci-entity-quality-browser-check가 섹션 수만 기다린 뒤 읽었는데, 종목 개요의 상장 설명과 출처 링크는 섹션보다 늦게 도착한다. 로컬은 빠르게 지나가고 CI는 그 사이를 읽었다. (2) 데이터 갱신 CI는 마지막으로 통과한 코드에 새 데이터를 얹어 검사하므로, 새 릴리스가 한 번도 통과하지 못하면 v60.30 route-owners와 v60.31 operations-status가 만나 매번 실패한다. (3) 재구성 직후가 아니라 배치 끝에 전체 QA를 돌려 옛 구조를 고정한 브라우저 검사 9개를 push 직전에야 발견했다.
- fix: 검사가 출처 링크(설명 도착의 표시)까지 기다린 뒤 읽는다. 수정 push(aa0e81ae5)로 소스 CI가 통과해 배포와 데이터 갱신이 풀렸다. 브라우저 데이터 고정본은 새 구조(화면별 AI 읽기)로 다시 잡고 브라우저 6묶음을 로컬에서 통과시킨 뒤 push했다.
- violated_rule: 검사는 읽으려는 내용이 도착한 뒤에 읽는다. 소스 push 뒤에는 CI가 통과할 때까지 본다: 통과하지 못한 릴리스는 이후 데이터 갱신 전체를 막는다.
- prevention: ci-entity-quality-browser-check의 대기 조건이 읽는 대상(출처 링크)을 포함한다. 화면 구조를 바꾼 배치는 구현 직후 브라우저 묶음을 한 번 돌린다(배치 끝이 아니라). 고정본을 다시 잡으면 qa-runner --group browser-* 여섯 묶음을 로컬에서 돌린다(affected는 고정본 파일만으로 브라우저 묶음을 고르지 않는다).
- verification/residual: node scripts/ci-entity-quality-browser-check.mjs (6 cases PASS); CI run for aa0e81ae5 success; live version.json v60.31; qa-runner --group browser-unit|runtime|knowledge|resilience|viewport|surface exit 0 on the d0bbbcae3 pin.
- files: scripts/ci-entity-quality-browser-check.mjs, architecture/browser-data-fixture.json

## P2687 - v60.31 - 캔들 차트의 마지막 봉이 매물대 막대 밑에 깔리고, 현재가·52주 고점 라벨이 가격 축 눈금 숫자와 겹침 (2026-11-19)

- symptom/reproduction: 소유자 2026-11-19: 종목 분석 차트와 기술적 분석 일봉 카드에서 최근 봉들이 오른쪽 매물대(volume profile) 막대 아래에 그려져 보이지 않고, 가격 축의 현재가 라벨(예: 656.95)이 650.00 눈금 위에 겹쳐 두 숫자가 함께 읽히지 않음. 52주 고점 등 기준선 라벨도 같음.
- root_cause: (1) stock-chart-layers.js의 매물대는 플롯 오른쪽 20%(최대 150px)를 덮는 캔버스 층인데, 보이는 범위(showRecent, 카드 setVisibleLogicalRange)는 마지막 봉에서 끝나 최근 약 20% 봉이 그 밑에 놓였다. (2) 현재가는 라이브러리 lastValueVisible 축 라벨, 기준선은 createPriceLine의 axisLabelVisible 축 라벨로 그려졌다. 고정 바이트(_artifacts/entity-quality-20261012/browser-lightweight-charts.js, 4.2.0)에서 축 라벨은 눈금 라벨 위에 그대로 덧그려지고, 가격선 title은 axisLabelVisible이 꺼지면 그리지 않는다(조기 반환). 라벨 아래 눈금을 숨기는 옵션은 없다.
- fix: recentLogicalRange(length, count)가 매물대 폭(PROFILE_SHARE)만큼 오른쪽 여백 논리 범위를 더해 마지막 봉의 오른쪽 끝이 매물대 왼쪽보다 왼쪽에 오게 한다(분석 자리 130봉, 카드 90봉; 카드는 minBarSpacing 2, 두 차트 모두 lockVisibleTimeRangeOnResize). 현재가 축 라벨(lastValueVisible)과 기준선 축 라벨(axisLabelVisible)을 끄고, 같은 값을 플롯 오른쪽 안쪽의 태그로 그린다(현재가는 상승·하락 색 채움, 기준선은 선 색). 태그는 서로 겹치지 않게 쌓고, 그린 위치를 layers.geometry()로 내보낸다.
- violated_rule: 차트 위의 겹 층과 라벨은 데이터를 가리지 않는다: 마지막 봉은 덮는 층 밖에 그리고, 값 라벨은 다른 숫자와 겹쳐 그리지 않는다.
- prevention: scripts/ci-chart-scale-browser-check.mjs labelChecks: 6개 뷰포트·테마에서 지수 카드 4장과 분석 자리 차트마다 마지막 봉 오른쪽 x ≤ 매물대 왼쪽 x, lastValueVisible false, 현재가 태그 존재, 모든 태그가 플롯 안, 태그끼리 겹치지 않음을 단언한다. 고친 전 코드에서 실패하는지는 이번 스레드에서 따로 돌려 보지 않았다.
- verification/residual: node scripts/ci-chart-scale-browser-check.mjs (6 cases PASS), node scripts/ci-entity-quality-browser-check.mjs, node scripts/ci-theme-research-browser-check.mjs; 전후 스크린샷 _artifacts/verify-aio/charts-restructure-20261119/
- files: src/ui/components/stock-chart-layers.js, src/ui/components/stock-chart.js, src/ui/components/market-candles.js, scripts/ci-chart-scale-browser-check.mjs

## P2686 - v60.31 - 차트가 스케일이 안 맞거나 깨져서 나옴: 오늘 지수 줄 캔들이 왼쪽에 몰리고, 기술적 분석 일봉 카드는 오른쪽이 비고 높이가 어긋나며, 가격 눈금 끝 값이 잘림 (2026-11-19)

- symptom/reproduction: 소유자 2026-11-19 스크린샷(다크, 1690~1920px). 라이브 1690x940 다크에서 재현: 오늘 지수 줄 SPY·QQQ·IWM 카드가 '11/18(수) 마감'인데 봉 15·18·15개가 차트 왼쪽 1/5에만 그려지고 16시 종가 봉이 10시 40분 옆에 붙음(SOXX만 79개). 기술적 분석 일봉 카드 3장은 캔버스 402px 중 가격 축이 76px라 플롯이 326px로 오른쪽이 비어 보이고, SPY만 칩이 두 줄이 되며 차트 시작선이 25px 아래(330/355/330), 좌하단 라이브러리 로고가 캔들을 가림, SPY 카드 맨 아래 눈금 660.00이 잘림. 종목 차트(NVDA 일봉)는 맨 아래 눈금 120.00이 잘림.
- root_cause: (1) home-index-strip.js chartSvg가 캔들을 시각이 아니라 배열 순서(i * step)로 놓았다. Yahoo가 마감 세션 5분봉의 OHLC를 대부분 null로 보내는 응답(SPY 79개 중 64개, QQQ 61개; Worker가 120초 캐시)을 걸러내면 남은 봉이 앞쪽에 붙고 16시 봉이 10:40 자리에 그려졌다. (2) stock-chart-layers.js가 스터디 칸과 축을 맞추려는 minimumWidth 76px를 칸이 없는 compact 카드에도 걸었다. (3) market-candles.js 카드가 라이브러리 기본 attributionLogo를 그대로 켜 두었다. (4) chart-quality.css의 카드가 flex 열이라 칩 줄 수에 따라 차트 시작 위치가 카드마다 달랐다. (5) 캔들 차트의 가격 축이 entireTextOnly 없이 그려져 패널 끝에 걸친 눈금 라벨이 반쯤 잘렸다.
- fix: sessionModel이 각 봉에 뉴욕 9:30 기준 5분 슬롯(0~78)을 붙이고 chartSvg·시간 눈금은 그 슬롯으로 그린다(빈 구간은 비워 두고 채우지 않으며, 빈 봉이 있으면 머리 칩 hover에 적음). compact 카드는 축 최소 폭을 걸지 않고(52px), 로고를 끄고 기술적 분석 데이터 출처에 Lightweight Charts 표기를 둔다. 카드는 subgrid 다섯 줄을 공유해 한 줄의 차트가 같은 선에서 시작한다. stock-chart.js PRICE_SCALE(entireTextOnly)을 일봉·분봉 차트가 함께 쓰고 스터디 칸도 같은 옵션을 쓴다. Worker(cloudflare-worker-proxy.js)는 Yahoo chart 응답의 종가가 절반 넘게 null이면 엣지 사본을 지나는 일회용 키로 한 번 다시 요청해(캐시하지 않음) 온전한 응답을 돌려주고, 그래도 비어 있으면 no-store로 내보낸다.
- violated_rule: 차트는 데이터의 시간과 크기 그대로 그린다: 시간축 위치는 배열 순서가 아니라 시각에서, 카드 차트는 카드 폭을 채우고 쓰지 않는 축 폭을 예약하지 않으며, 눈금 라벨은 잘린 채 그리지 않는다.
- prevention: scripts/ci-chart-scale-browser-check.mjs(qa-pipeline browser-chart-scale): 11/18 SPY와 같은 null 5분봉 픽스처와 고정 라이브러리 바이트로 6개 뷰포트·테마에서 16시 봉이 오른쪽 끝(>97%)·10:35 봉이 제자리(<20%), 카드 차트 폭 ≥ 카드 차트 상자 95%, 카드 가격 축 ≤ 60px, 같은 줄 카드의 차트 시작선·높이 차 ≤ 1px, 카드 로고 없음과 데이터 출처 표기, 종목 차트 entireTextOnly를 단언한다. 고치기 전 코드(HEAD 워크트리)에서 모든 단언이 실패하고 고친 뒤 통과함을 확인했다. ci-esm-core-unit-check에 null 구간을 건너는 슬롯·missing 단위 단언 추가.
- verification/residual: node scripts/ci-chart-scale-browser-check.mjs (6 cases PASS; HEAD 워크트리에서 FAIL 확인), node scripts/ci-esm-core-unit-check.mjs, node scripts/ci-entity-quality-browser-check.mjs, node scripts/ci-screen-rereview-browser-check.mjs, node scripts/ci-desktop-continuity-check.mjs, node scripts/ci-runtime-contract-check.mjs, node scripts/ci-fold-kind-check.mjs, node scripts/ci-control-char-check.mjs, node scripts/ci-data-audit-contract-check.mjs, node scripts/ci-csp-meta-check.mjs
- files: src/ui/components/home-index-strip.js, src/ui/components/stock-chart.js, src/ui/components/stock-chart-layers.js, src/ui/components/market-candles.js, src/ui/components/page-sources.js, src/ui/styles/chart-quality.css, scripts/ci-chart-scale-browser-check.mjs, scripts/ci-esm-core-unit-check.mjs, architecture/qa-pipeline.json, cloudflare-worker-proxy.js, scripts/ci-worker-relay-check.mjs

## P2685 - v60.30 - v60.30 오늘·브리핑 이야기 날짜 표기가 지수 세션을 종목 세션 날짜로 적음 (2026-11-18)

- symptom/reproduction: 2026-11-18 병합 뒤 자료에서 일일 요약의 날짜 표기가 '11/16 마감'인데 그 아래 지수 문장은 11/17 종가였다. 지수 가격은 11/17, 종목·묶음 등락은 스크리너 세션인 11/16이었다.
- root_cause: src/domain/briefing/day-account.js: 날짜 표기를 원장의 sessions.us(스크리너 팩터 세션) 하나로 찍었다. 지수 봉과 종목 등락은 원천이 달라 한 세션 어긋날 수 있는데 표기는 하나뿐이었다.
- fix: sessionLabel: 지수 가격 사실의 날짜와 종목 세션이 같으면 'M/D 마감', 다르면 '지수 M/D 마감, 종목 M/D 마감'으로 둘 다 적고 각자 주장(us-session, us-movers)을 갖는다. scripts/lib/claim-facts.mjs가 us-movers를 종목·묶음 등락 사실의 날짜로 확인한다.
- violated_rule: 날짜 표기는 그 아래 수치가 나온 자료의 날짜와 같아야 한다.
- prevention: scripts/ci-sentence-claim-replay-check.mjs (v60.30) f-asof: 게시된 원장에서 날짜 표기 주장이 지수 가격 사실과 종목 등락 사실의 날짜와 각각 일치해야 한다. 고치기 전 코드는 병합된 자료에서 1건 실패한다.
- verification/residual: ci-sentence-claim-replay-check, ci-esm-core-unit-check, ci-market-reading-week-fixture, ci-boot-bundle-budget-check exit 0. 로컬 브라우저 오늘 화면에서 '지수 11/17 마감, 종목 11/16 마감' 확인.
- files: src/domain/briefing/day-account.js, scripts/lib/claim-facts.mjs

## P2684 - v60.30 - v60.30 Korean theme criteria count only the criteria that apply, and an unknown dot differs from an unmet one (2026-11-18)

- symptom/reproduction: Every Korean theme in the 시나리오 table read "x/6, 미확인 3" (e.g. "3/6, 미확인 3"), and the dots drew an unknown criterion the same as an unmet one.
- root_cause: src/domain/scenarios/theme-criteria.js themeCriteria read three inputs a Korean theme never has: the row's 6-month median (theme-playbook.js builds KR rows with ret6m null because the KR stage reads 3개월·1개월), the consensus artifact and the earnings calendar (both US listings only; theme-playbook-view.js passes no calendar for KR). theme-playbook-view.js drew dots as met for i < met and plain otherwise.
- fix: The relative-strength 6-month leg falls back to the members' own 6-month median (screener rows carry ret6m for .KS/.KQ; the KOSPI 6-month return comes from history) when at least three members carry it. CRITERIA_MARKETS scopes 이익 전망 방향 and 촉매 to US, so a Korean theme is counted out of 4. criteriaDots draws met (filled), unmet (faint) and unknown (hollow ring, --color-text-secondary in both themes) in that order. The Korean stage itself is unchanged.
- violated_rule: A criterion whose source does not cover a market is not counted for it; a missing value is shown as unknown, never as unmet.
- prevention: ci-domain-parity-check v60.30 THEME_CRITERIA_MARKET_SCOPE (a KR theme reads "3/4" with all four known; a US theme without consensus or calendar still reads "4/6, 미확인 2") and THEME_CRITERIA_UNKNOWN_DOT (dot classes is-met, is-unmet, is-unknown and the hollow is-unknown rule).
- verification/residual: node scripts/ci-domain-parity-check.mjs and ci-scenario-guidance-fixture exit 0; node --check on the edited files.
- files: src/domain/scenarios/theme-criteria.js, src/ui/components/theme-playbook-view.js, src/ui/styles/themes-page.css, scripts/ci-domain-parity-check.mjs

## P2683 - v60.30 - v60.30 the 최근 바뀜 badge is separated from the stage-flow text in the DOM (2026-11-18)

- symptom/reproduction: In the 시나리오 tab table the stage-flow cell's text and badge ran together for copy and screen readers: "13거래일째, '동행'에서최근 바뀜".
- root_cause: src/ui/components/theme-playbook-view.js stageFlowCell appended the badge span directly after the text span; the only gap was the badge's CSS margin, which is not text.
- fix: stageFlowCell appends a text-node space before the badge (accessible text "…'동행'에서 최근 바뀜"); the badge margin in themes-page.css drops from 6px to 2px so the visual gap stays about the same. stageFlowCell is exported for the check.
- violated_rule: Adjacent text and badges are separated in the DOM, not by CSS spacing alone.
- prevention: ci-domain-parity-check v60.30 STAGE_FLOW_CHIP_SEPARATED renders the cell on a text-concatenating DOM and requires "'동행'에서 최근 바뀜".
- verification/residual: node scripts/ci-domain-parity-check.mjs exits 0; ci-decision-frame-check and ci-esm-core-unit-check exit 0.
- files: src/ui/components/theme-playbook-view.js, src/ui/styles/themes-page.css, scripts/ci-domain-parity-check.mjs

## P2682 - v60.30 - v60.30 the 기술적 분석 header dates the page by the US cards' latest drawn bar (2026-11-18)

- symptom/reproduction: During the 11/18 US session the charts page header read "11/18 종가 · 일봉" while the US index cards drew the 11/17 bar; the stock-table caption compared its rows against the same date and could name an unfinished US session as pending.
- root_cause: src/ui/pages/charts.js took the page basis as the latest asOf across every index card. The Korean cards (코스피, 코스닥) close about 15 hours before the US cards, so during the US session their newer close dated a page whose US cards still drew the previous session.
- fix: src/domain/technical/market-charts.js chartsPageBasis(readings) returns the latest completed bar the US cards draw (close-series.js closeSessionMarket), falling back to the latest drawn bar without a US card; charts.js uses it for the header and the stock-table comparison, and a card on another date keeps its own date chip.
- violated_rule: A page's as-of date is the date of the bars it draws for its lead market, never the newest date of another market's series.
- prevention: ci-domain-parity-check v60.30 CHARTS_HEADER_BAR_DATE: US cards on 11/17 with Korean cards on 11/18 must give 11/17, and charts.js must read chartsPageBasis.
- verification/residual: node scripts/ci-domain-parity-check.mjs exits 0; ci-esm-core-unit-check and ci-metric-consistency-check exit 0; node --check on the edited files.
- files: src/domain/technical/market-charts.js, src/ui/pages/charts.js, scripts/ci-domain-parity-check.mjs

## P2681 - v60.30 - v60.30 the S&P 500 map as-of chip names the pending session like the other theme tabs (2026-11-18)

- symptom/reproduction: On 테마와 섹터 (2026-11-18) the 테마 순위 and 시나리오 tabs read "11/16 종가, 11/17 반영 전" while the 지도 tab read "11/16 종가, 반영 전" with the pending date missing.
- root_cause: src/ui/components/sector-map.js built its chip from its own template literal instead of the shared as-of formatter session-lag.js sessionChipText that theme-strength.js and theme-playbook-view.js use, and the literal had no pending date.
- fix: sector-map.js passes the map basis and, when the map is behind, its expected session to sessionChipText; the hover text is unchanged.
- violated_rule: One as-of label per meaning: a screen's tabs format the same basis through one formatter.
- prevention: ci-domain-parity-check v60.30 SECTOR_MAP_ASOF_CHIP fails when sector-map.js does not import sessionChipText or still carries the bare '종가, 반영 전' literal.
- verification/residual: node scripts/ci-domain-parity-check.mjs exits 0; node --check on the edited file.
- files: src/ui/components/sector-map.js, scripts/ci-domain-parity-check.mjs

## P2680 - v60.30 - 공용 이동 링크(flow-next-link)와 종목 개요 근거 링크가 375px에서 24px보다 낮음 (2026-11-18)

- symptom/reproduction: 2026-11-18 375px 폭: 홈 링크 약 82x16, 시그널 163x24, 종목 100x19, 종목·매크로의 인라인 링크 여러 개가 24px 미만이었다.
- root_cause: index.html .page .flow-next-link(모든 화면의 '다음' 링크·page-lens__link의 공용 모양)가 padding 0, 높이 지정 없이 글자 높이(12~14px 글꼴 → 16~19px)만 가졌다. src/ui/styles/entity-quality.css의 24px 규칙은 button.stock-read-point-link에만 걸려, 같은 클래스의 a(종목 개요 근거 원문 링크, stock-read.js)는 빠졌다.
- fix: .page .flow-next-link에 display: inline-flex; align-items: center; min-height: var(--touch-min)(layout-primitives.css의 프로젝트 최소 24px)을 더했다. entity-quality.css 규칙을 .stock-read-point-link(버튼과 링크 모두)로 넓히고 높이를 var(--touch-min)로 맞췄다. 한 화면용 규칙은 더하지 않았다.
- violated_rule: 손가락으로 누르는 대상은 --touch-min(24px) 이상(WCAG 2.5.8) — 공용 모양에서 정한다.
- prevention: 기존 scripts/ci-ui-render-hygiene-check.mjs·ci-touch-ergonomics-browser-check.mjs(브라우저 게이트, 이번에는 실행하지 않음)가 24px 미만 대상을 잡는다. 이 둘은 문장 안 인라인 링크를 면제하므로, 새 정적 검사는 더하지 않았다.
- verification/residual: CSS만 바뀜. 브라우저 측정은 하지 않음(브라우저 QA 금지 지시) — 배치 통합 때 hygiene·touch 게이트로 확인 필요.
- files: index.html, src/ui/styles/entity-quality.css

## P2679 - v60.30 - 명령 검색에서 '삼성'을 치면 용어 KOSPI가 결과에 나옴(정의 문장 일치) (2026-11-18)

- symptom/reproduction: 2026-11-18 명령 검색에 '삼성'을 입력하면 용어 묶음에 KOSPI가 나왔다. KOSPI 정의('… 삼성전자, SK하이닉스 등 포함')에 '삼성'이 있었기 때문이다.
- root_cause: src/ui/navigation/command-search.js matchTerms: 이름·별칭이 맞지 않아도 정의 문장에 질의가 들어 있으면 두 글자 질의에서도 결과로 냈다. 같은 화면의 리서치 묶음(knowledge-search.js searchKnowledgeIndex 본문 일치, 점수 20~25)도 같은 약한 일치를 냈다.
- fix: matchTerms: 정의만 맞는 결과는 질의가 DEFINITION_MIN_QUERY(3)자 이상일 때만 낸다. 이름·별칭 일치는 그대로 먼저 온다. 명령 검색의 리서치 묶음도 본문만 맞는 결과(점수 50 미만)에 같은 하한을 쓴다. 용어 사전·리서치 서가의 자체 검색은 바꾸지 않았다.
- violated_rule: 검색 결과는 이름 일치가 먼저이고, 설명 문장 일치는 더 강한 질의에서만 보인다.
- prevention: scripts/ci-search-surface-contract.mjs v60.30: matchTerms('삼성', [KOSPI])는 빈 결과, matchTerms('삼성전자', [KOSPI])는 KOSPI. 이전 코드는 '삼성'에서 KOSPI를 내 실패한다.
- verification/residual: node --check; node scripts/ci-search-surface-contract.mjs OK. 브라우저 확인은 하지 않음.
- files: src/ui/navigation/command-search.js, scripts/ci-search-surface-contract.mjs

## P2678 - v60.30 - 포트폴리오 중복 종목 창이 '10주 @ 150 통화 미입력'으로 쓰고, 통화를 안 적은 단가와 USD 단가를 다른 통화로 보아 합치기를 막음 (2026-11-18)

- symptom/reproduction: 2026-11-18 포트폴리오에서 보유 종목을 다시 추가하면 창이 '보유 10주 @ 150 통화 미입력' 같은 기호·코드 문장을 썼다. 통화를 비운 기존 단가와 USD로 적은 새 단가는 같은 달러 상장인데도 '매수 단가 통화가 달라(통화 미입력, 입력 USD)'로 합칠 수 없다고 했다.
- root_cause: src/ui/panels/portfolio-duplicate-holding.js lot: '수량주 @ 단가 통화코드'를 그대로 찍고 비어 있는 통화를 '통화 미입력'으로 불렀다. src/domain/portfolio/holding-merge.js holdingMergeBlocker는 통화 빈칸을 상장 통화로 읽는 표(surface.js costCurrency 대체 규칙)와 달리 빈칸과 코드를 문자열로만 비교했다.
- fix: lot이 '수량 10주, 매수 단가 150'으로 쓰고, 통화는 상장 통화와 다를 때만 '원'·'달러'(그 밖은 코드)로 붙인다. 통화가 다른 경우의 문장은 '보유 달러, 입력 원'처럼 이름으로, 빈칸은 '상장 통화(달러)'로 쓴다. holdingMergeBlocker는 빈칸을 그 종목의 상장 통화(fx.js listingCurrency)로 읽고 비교한다 — 상장 통화를 모르는 6자리 코드는 이전처럼 막는다.
- violated_rule: 화면 문장은 기호·코드 대신 쉬운 한국어로, 같은 규칙(통화 빈칸 = 상장 통화)은 모든 소비자가 같이 읽는다.
- prevention: scripts/fixtures/pipeline-semantics/portfolio.mjs v60.30: 통화 빈칸 150과 USD 160의 NVDA가 합쳐지고 문장에 '@'·'통화 미입력'·'달러'·'USD'가 없으며 '보유 수량 10주, 매수 단가 150)'을 담는다; 원화 단가의 미국 종목은 '매수 단가 200,000원'. v60.28 검사 문구도 새 문장으로 갱신. 이전 코드는 '@'로 실패한다.
- verification/residual: node --check; node scripts/ci-pipeline-semantics-check.mjs --only portfolio 통과. 브라우저 확인은 하지 않음.
- files: src/ui/panels/portfolio-duplicate-holding.js, src/domain/portfolio/holding-merge.js, scripts/fixtures/pipeline-semantics/portfolio.mjs

## P2677 - v60.30 - 포트폴리오 오늘 칸이 종가 평가 종목에 숫자 대신 '종가 기준'이라는 문구를 표시함 (2026-11-18)

- symptom/reproduction: 2026-11-18 포트폴리오 보유 종목 표: 실시간 시세 없이 종가로 평가한 종목의 오늘 칸이 모두 '종가 기준'. 같은 종가 자료에 그 거래일의 전일 대비 변화(ret1d)가 있는데 보이지 않았다.
- root_cause: src/ui/pages/portfolio.js screenerCloseOf가 종가 가격과 날짜만 넘기고 그 종가의 하루 변화는 넘기지 않았다. src/domain/portfolio/surface.js holdingValue도 종가 평가 행에 변화 값을 두지 않아 표가 문구로 대신했다.
- fix: screenerCloseOf가 { price, date, changePct: row.ret1d }를 넘기고 surface.js holdingValue가 종가 평가 행에 closeChangePct(그 종가의 전 거래일 대비, closeDate로 날짜)를 둔다. dailyPct·dailyPctEligible과 머리의 '오늘'은 실시간 시세 규칙 그대로다. 표의 오늘 칸은 실시간 변화가 없고 종가 변화가 있으면 '-1.20% (11/16)'처럼 날짜와 함께 쓰고, 마우스 설명은 '11/16 종가의 전 거래일 대비 변화'라고 말한다. 종가 변화가 없으면(요청형 종가 등) 기존 '종가 기준'.
- violated_rule: 알려진 값은 문구로 대신하지 않는다 — 값과 그 기준일을 함께 보인다.
- prevention: scripts/fixtures/pipeline-semantics/portfolio.mjs v60.30: 종가 평가 두 종목(ret1d -1.2, +0.5, 11/16)의 오늘 칸이 ['-1.20% (11/16)', '+0.50% (11/16)']. 이전 코드는 '종가 기준'으로 실패한다.
- verification/residual: node --check; node scripts/ci-pipeline-semantics-check.mjs --only portfolio 통과. 부팅 묶음 밖 파일만 바뀜(측정). 브라우저 확인은 하지 않음.
- files: src/ui/pages/portfolio.js, src/domain/portfolio/surface.js, scripts/fixtures/pipeline-semantics/portfolio.mjs

## P2676 - v60.30 - 포트폴리오 요약 줄이 모든 종목이 종가 평가일 때 종목 수를 두 번 말함 (2026-11-18)

- symptom/reproduction: 2026-11-18 포트폴리오: '6종목 평가 완료, 6종목은 실시간 시세 대신 11/16 종가 기준'.
- root_cause: src/ui/pages/portfolio.js closeNote: 종가로 평가한 종목 수를 늘 'N종목은 …'으로 붙였고, 그것이 보유 종목 전체와 같은지 보지 않았다.
- fix: closeNote: 종가 평가 수가 보유 종목 수와 같으면 ', 모두 11/16 종가 기준'으로 쓴다. 일부만 종가일 때는 기존 문장을 쓴다.
- violated_rule: 같은 사실은 한 줄에서 한 번만 말한다.
- prevention: scripts/fixtures/pipeline-semantics/portfolio.mjs v60.30: 두 종목이 모두 종가 평가인 포트폴리오를 가짜 DOM에 올리면 상태 줄이 '2종목 평가 완료 … , 모두 11/16 종가 기준'으로 끝나고 '2종목은'이 없다. 이전 코드는 '2종목은'으로 실패한다.
- verification/residual: node --check; node scripts/ci-pipeline-semantics-check.mjs --only portfolio (34 cases) 통과. 브라우저 확인은 하지 않음.
- files: src/ui/pages/portfolio.js, scripts/fixtures/pipeline-semantics/portfolio.mjs

## P2675 - v60.30 - 종목 개요 위치 칸이 52주 범위 21%를 '부담'으로 표시함 (2026-11-18)

- symptom/reproduction: 2026-11-18 종목 개요 위치 칸: '52주 범위 21%'(52주 고점 대비 -32.6%) 옆 칩이 '부담'. 범위 안의 자리는 측정값인데 위험 판정 단어가 붙었고, 무엇을 쟀는지(범위 하단)는 말하지 않았다.
- root_cause: src/domain/entity/stock-read.js buildStockRead 'range' 점: 위치 0.4 미만을 tone 'burden', 0.6 이상을 'favorable'로 매겼고, src/ui/components/stock-read.js 위치 칸이 그 tone의 단어(부담·우호·중립)를 칩으로 찍었다. 위치 칸 자체의 규칙(0%는 1년 최저, 100%는 최고)에는 위험 판정이 없다 — 추세와 50일선 거리 판정은 추세·위험 칸이 맡는다.
- fix: range 점의 tone을 neutral로 두고 zone('범위 하단' < 0.4 ≤ '범위 중간' < 0.6 ≤ '범위 상단', 기존 tone 경계와 같음)을 함께 돌려준다. 위치 칸 칩은 zone을 쓴다. 추세·위험 칸은 그대로 판정 단어(우호·부담·중립)를 쓴다.
- violated_rule: 칩은 그 칸이 잰 것을 말하고, 위험 단어는 그 칸의 규칙이 위험을 판정할 때만 쓴다.
- prevention: scripts/ci-esm-core-unit-check.mjs v60.30: 52주 범위 약 21%·50%·89% 행의 range 점이 각각 '범위 하단'·'범위 중간'·'범위 상단'이고 tone은 neutral. 이전 코드는 tone burden으로 실패한다.
- verification/residual: node --check; ci-esm-core-unit-check ok, ci-codex-structure-regression-fixture OK, ci-chart-scenarios-fixture PASS. 브라우저 확인은 하지 않음.
- files: src/domain/entity/stock-read.js, src/ui/components/stock-read.js, scripts/ci-esm-core-unit-check.mjs

## P2674 - v60.30 - 스크리너 근거 보기에서 팩터 이름과 긴 정의가 구분 없이 붙어 겉면에 나옴 (2026-11-18)

- symptom/reproduction: 2026-11-18 스크리너 행 근거 보기: '밸류저PER·저PBR — …'처럼 팩터 이름(밸류)과 정의가 한 덩어리로 붙고, 설명 문장이 접힌 칸이 아니라 막대 위 겉면에 있었다.
- root_cause: src/ui/pages/screener/inspector.js 팩터 목록: 이름 span 안에 정의 span(sx-factor__desc)을 붙였다. 둘의 구분은 CSS margin-left(soft-ui.css)뿐이라 좁은 폭·읽기 모드에서 붙어 보였고, 정의는 겉면에 남았다.
- fix: 팩터 행 겉면은 이름과 점수만 둔다. 정의는 definitionLines로 모아 아래 기존 접힘('점수 계산 순서, 팩터 정의, 요인 겹침…')에 '밸류 — 정의' 한 줄씩 넣는다. 쓰이지 않게 된 .sx-factor__desc 규칙(soft-ui.css, ui-states.css 목록)을 지웠다.
- violated_rule: 겉면은 짧은 이름과 값, 설명은 접힘에(owner 2026-10-31 face for beginners, folds for experts).
- prevention: scripts/ci-screener-presentation-check.mjs v60.30: inspector.js에 sx-factor__desc가 없고 정의가 접힘 목록으로 들어간다(소스 검사 — 근거 보기 패널은 가짜 DOM 검사 경로가 없다). 이전 코드는 sx-factor__desc로 실패한다.
- verification/residual: node --check; node scripts/ci-screener-presentation-check.mjs PASS. 브라우저 확인은 하지 않음.
- files: src/ui/pages/screener/inspector.js, src/ui/styles/soft-ui.css, src/ui/styles/ui-states.css, scripts/ci-screener-presentation-check.mjs

## P2673 - v60.30 - 스크리너 순위 보류 문장이 머리말과 표에서 시장·날짜까지 되풀이됨 (2026-11-18)

- symptom/reproduction: 2026-11-18 스크리너 한국 머리말: '239종목 중 239종목 계산, 한국 11/16 종가 자료가 최신 거래일보다 오래돼 순위를 매기지 않았습니다, 한국 11/16 종가 기준, 11/17 계산', 그리고 표에 같은 문장이 다시 나왔다.
- root_cause: src/domain/screener/row-presentation.js sessionHoldLine: 시장과 종가 날짜를 담은 한 문장을 머리말(kicker)과 빈 표 양쪽에 그대로 썼다. 머리말 옆 종가 표시(data-factor-asof)가 이미 시장·날짜를 말하고 있었고, 계산 수가 전체와 같아도 'N종목 중 N종목'으로 찍었다(src/ui/pages/screener/table.js kicker).
- fix: sessionHoldLine이 { header: '순위 보류(최신 거래일 종가 대기)', table: '순위 보류 — 최신 거래일 종가가 들어오면 순위를 매깁니다' }를 돌려준다. 머리말은 header를 한 번, 표 상태 줄은 'N종목, '+table을 한 번 쓰고 빈 표는 table을 쓴다. 계산 수가 전체와 같으면 'N종목 계산'만 쓴다.
- violated_rule: 같은 사실은 한 화면 영역에서 한 번만 말한다 — 시장·날짜는 종가 표시가 맡는다.
- prevention: scripts/ci-screener-presentation-check.mjs v60.30: 머리말이 '한국'·'01/05'·'N종목 중 N종목'을 담지 않고, 표 상태 줄(데스크톱 형태)에 '순위 보류'가 정확히 한 번. 기존 v60.26 검사도 새 문구로 갱신. 이전 코드는 머리말의 '한국 01/05'로 실패한다.
- verification/residual: node --check; node scripts/ci-screener-presentation-check.mjs PASS. 브라우저 확인은 하지 않음.
- files: src/domain/screener/row-presentation.js, src/ui/pages/screener/table.js, scripts/ci-screener-presentation-check.mjs

## P2672 - v60.30 - 스크리너에서 순위가 보류된 시장(한국)을 고르면 기본 '조건 통과만' 때문에 표가 0행이 됨 (2026-11-18)

- symptom/reproduction: 2026-11-18 스크리너 한국: '자료가 최신 거래일보다 오래돼 순위를 매기지 않았습니다'와 함께 표가 비었다. 순위가 없으니 조건 화면을 통과한 종목도 없고, 기본으로 켜진 '조건 통과만'이 전체 목록을 가렸다. 종목을 보려면 사용자가 버튼을 찾아 꺼야 했다.
- root_cause: src/ui/pages/screener/filters.js filterRows: '조건 통과만'(scr-passed-only)을 시장에 순위가 있는지와 상관없이 적용했다. 시장별 컨트롤 사용 가능 여부를 정하는 syncScreenerControlAvailability가 이 컨트롤만 다루지 않았다.
- fix: filters.js syncScreenerControlAvailability: 선택 시장의 행 가운데 전체 순위(overallRank)가 하나도 없으면 scr-passed-only를 disabled로 둔다(체크 상태는 순위가 돌아올 때를 위해 그대로). passedOnlyApplied(documentRef)가 '켜져 있고 사용 가능'을 한 곳에서 판정하고, filterRows·조건 칩·맞춤 조건 안내·table.js(필터 캐시 키, 빈 표 버튼, 상태 줄, 깔때기)가 모두 그것을 읽는다. 순위가 없는 동안 상태 줄은 '통과 종목만 보기' 버튼을 내지 않는다. 사용자의 다른 필터(시장·섹터·백분위 등)는 그대로 적용한다.
- violated_rule: 기본 보기가 자료 상태 때문에 0행이 되면 안 된다 — 판정할 수 없는 조건은 꺼진 것으로 다루고 그렇다고 말한다.
- prevention: scripts/ci-screener-presentation-check.mjs v60.30: 한국 행이 모두 순위 없음·screenStatus unavailable이고 '조건 통과만'이 켜진 상태에서 표에 행이 나오고, 체크 상태는 유지되며, 전체 순위 칸은 비고, 상태 줄에 '통과 종목만 보기'가 없다. 이전 코드는 0행으로 실패한다.
- verification/residual: node --check; node scripts/ci-screener-presentation-check.mjs PASS. 브라우저 확인은 하지 않음.
- files: src/ui/pages/screener/filters.js, src/ui/pages/screener/table.js, scripts/ci-screener-presentation-check.mjs

## P2671 - v60.30 - 시장 폭 참여 문장이 이동평균 위 비율 수준만으로 '상승이 넓게 퍼져 있다'고 씀 (2026-11-18)

- symptom/reproduction: 2026-11-18 시장 폭: '둘 다 60% 이상이라 상승이 넓게 퍼져 있습니다'가 같은 기간 지수가 내리는 동안 나왔다.
- root_cause: src/domain/market/story/page-flow.js breadthFlow participation: 50일선·200일선 위 비율이 둘 다 60% 이상인 수준 분기가 지수 방향을 보지 않고 '상승'을 단정했다.
- fix: page-flow.js: '둘 다 60% 이상이라 중기·장기 참여가 넓습니다'로 수준만 말하고, S&P 500 20일 변화가 있으면 오를 때 '— S&P 500도 20일 +x%로 함께 올랐습니다', 내릴 때 '— 다만 S&P 500은 20일 -x%로 내려, 지수 하락 속에서도 다수 종목이 평균선 위에 남아 있습니다'를 붙인다.
- violated_rule: 참여 비율은 수준이고 방향이 아니다 — 방향은 지수의 같은 기간 변화로 말한다.
- prevention: scripts/ci-esm-core-unit-check.mjs v60.30 broad participation: 66%/70%에서 지수 하락이면 '다만 S&P 500은 20일 -…%로 내려', 상승이면 '함께 올랐습니다', 어느 쪽도 '상승이 넓게'를 쓰지 않음. 이전 코드는 '상승이 넓게'에서 실패한다.
- verification/residual: node --check; ci-esm-core-unit-check, ci-scenario-guidance-fixture exit 0. 브라우저 확인은 하지 않음.
- files: src/domain/market/story/page-flow.js, scripts/ci-esm-core-unit-check.mjs

## P2670 - v60.30 - 지수별 가격 온도가 최신 종가를 가진 닛케이 225를 '갱신 지연'으로 표시 (2026-11-18)

- symptom/reproduction: 2026-11-18 투자 심리 지수별 가격 온도: 닛케이 225 타일에 '갱신 지연'과 '11/16 종가 -2.4%'가 함께 나왔다. 산출 시각(11/17 01:52Z, 도쿄 장중)에 닛케이의 마지막 완료 세션은 11/16이었다.
- root_cause: src/domain/market/sentiment/market-temperature.js staleMarketIds: 수집이 실패해 앞 본문을 유지한 시장(payload.retained)을 날짜와 상관없이 모두 지연으로 셌다.
- fix: staleMarketIds: 유지된 본문은 산출 시각에 그 시장이 마친 최신 세션보다 뒤일 때만 지연이다 — 미국·한국은 market-calendar.js latestCompletedSession, 등록된 달력이 없는 일본은 다른 시장의 가장 새 종가 날짜와 비교한다. 산출물 2일 경과·7일 뒤처짐·10일 경과 규칙은 그대로다.
- violated_rule: 갱신 지연은 그 시장의 최신 세션보다 날짜가 뒤일 때만 붙인다.
- prevention: scripts/ci-esm-core-unit-check.mjs v60.30: 11/17 01:52Z에 11/16 본문을 유지한 닛케이·코스피는 지연이 아니고, 18:00 KST에 11/16 코스피와 11/14 닛케이는 지연. 이전 코드는 첫 경우에서 실패한다. scripts/ci-data-boundary-fixture.mjs의 staleMarketIds 해시 고정값을 새 규칙 값으로 한 번 옮겼다.
- verification/residual: node --check; ci-esm-core-unit-check, ci-data-boundary-fixture exit 0. 로컬 market-temperature.json(retained nikkei, asOf 11/16)으로 확인. 브라우저 확인은 하지 않음.
- files: src/domain/market/sentiment/market-temperature.js, scripts/ci-esm-core-unit-check.mjs, scripts/ci-data-boundary-fixture.mjs

## P2669 - v60.30 - 투자 심리 종합이 VIX ÷ 3개월 VIX 비율을 '차이'로 부르고, 1.00을 기준 '가까이'라고 씀 (2026-11-18)

- symptom/reproduction: 2026-11-18 투자 심리: 'VIX와 3개월 VIX의 차이가 역전 기준(1) 가까이 좁혀졌습니다(1.00)'. 값은 비율이고, 화면의 1.00은 기준에 닿은 값이다.
- root_cause: src/ui/components/sentiment-board.js buildSentimentModel 종합 문장: 비율을 '차이'로 불렀고, 비교는 반올림 전 값(0.996 등)으로 하면서 문장에는 소수 둘째 자리 값을 적어 '가까이'와 1.00이 함께 나왔다.
- fix: sentiment-board.js termRatioLine: 'VIX ÷ 3개월 VIX 비율(x.xx)'로 부르고, 적힌 두 자리 값으로 기준과 비교해 넘으면 '역전됐습니다', 같으면 '닿았습니다', 아래면 '가까워졌습니다'.
- violated_rule: 문장의 비교 단어는 화면에 적힌 값과 같은 쪽을 말한다.
- prevention: scripts/ci-esm-core-unit-check.mjs v60.30 VIX term ratio: 0.97/0.998/1.03이 각각 가까워졌습니다/닿았습니다(1.00)/역전됐습니다이고 '차이'를 쓰지 않음. 이전 코드에는 termRatioLine이 없고 '차이'를 써서 실패한다.
- verification/residual: node --check; ci-esm-core-unit-check, ci-domain-parity-check, ci-scenario-guidance-fixture, ci-runtime-contract-check exit 0. 브라우저 확인은 하지 않음.
- files: src/ui/components/sentiment-board.js, scripts/ci-esm-core-unit-check.mjs

## P2668 - v60.30 - 다음 주 실적 일정의 S&P 500 비중 숫자가 라벨과 떨어져 주가 등락처럼 읽힘 (2026-11-18)

- symptom/reproduction: 2026-11-18 시장 상태 '다음 주 판단을 바꿀 일정': 'PANW 0.4% 실적 (S&P 500 비중)'. 0.4%가 종목 옆에 붙어 등락률로 읽혔다.
- root_cause: src/domain/market/story/market-story.js buildMarketStory 주간 실적 줄: 제목을 '<종목> <비중>% 실적 (S&P 500 비중)'으로 만들어 숫자와 그 라벨을 괄호 밖·안으로 갈랐다.
- fix: market-story.js: 한 회사는 'PANW 실적 (S&P 500 비중 0.4%)', 같은 세션 여러 회사는 'CSCO · AMAT 실적 (S&P 500 비중 CSCO 0.6% · AMAT 0.4%)'로 숫자를 라벨 안에 둔다.
- violated_rule: 숫자는 그 숫자가 무엇인지 말하는 라벨 바로 옆에 둔다.
- prevention: scripts/ci-domain-parity-check.mjs v60.30 WEEK_AHEAD_WEIGHT_IN_LABEL: PANW 한 줄과 CSCO·AMAT 두 회사 줄의 제목을 정확히 비교한다. 이전 코드는 'PANW 0.4% 실적 (S&P 500 비중)'에서 실패한다. ci-esm-core-unit-check의 오늘 다음 일정 입력 예도 새 모양으로 바꿨다.
- verification/residual: node --check; ci-domain-parity-check, ci-esm-core-unit-check, ci-metric-consistency-check exit 0. 브라우저 확인은 하지 않음.
- files: src/domain/market/story/market-story.js, scripts/ci-domain-parity-check.mjs, scripts/ci-esm-core-unit-check.mjs

## P2667 - v60.30 - 브리핑 업종 이야기가 업종 중간값보다 덜 움직인 대형주를 '가장 많이 움직인 종목'으로 씀 (2026-11-18)

- symptom/reproduction: 2026-11-18 브리핑: '광통신/포토닉스 하락 — 업종 중간값 -7.1%, 가장 많이 움직인 종목은 AVGO -3.9%'. 같은 업종의 AAOI -9.5%, ALAB -8.8%, LITE -8.5%가 더 크게 내렸다.
- root_cause: src/domain/briefing/day-account.js buildDayAccount group-move 분기: 이름을 붙인 종목을 stock-move 사실(지수 영향 5bp 이상이거나 $200M+ 거래의 4% 이상 이동 — 대형주 위주)에서만 골랐다. 업종 사실이 이미 실은 leaders(중간값 방향으로 가장 크게 움직인 구성 종목 3개, src/domain/market/day/facts.js)를 쓰지 않았다.
- fix: day-account.js: 업종 사실의 leaders가 있으면 그 종목·등락을 '가장 많이 내린/오른 종목은'으로 쓰고(거래량 꼬리표는 같은 종목의 stock-move 사실에서), leaders가 없는 옛 자료에서는 stock-move 종목을 '크게 움직인 주요 종목은'으로 쓴다.
- violated_rule: 최상급('가장')은 그 집합 전체에서 계산한 값에만 붙인다.
- prevention: scripts/ci-esm-core-unit-check.mjs v60.30 group movers: leaders가 있는 업종 줄은 S1 -9.5%, S2 -8.8%, S3 -8.5%를 '가장 많이 내린 종목'으로 쓰고 BIG -3.9%를 이름 붙이지 않음, leaders가 없으면 '가장'을 쓰지 않음. 이전 코드는 'BIG -3.9%'에서 실패한다.
- verification/residual: node --check; ci-esm-core-unit-check, ci-metric-consistency-check, ci-section-visual-contract, ci-headline-translation-check exit 0. 로컬 market-day.json(11/16)의 광통신 leaders AAOI/ALAB/LITE로 확인. 브라우저 확인은 하지 않음.
- files: src/domain/briefing/day-account.js, scripts/ci-esm-core-unit-check.mjs

## P2666 - v60.30 - 매크로 챕터 '관련 보도'가 다른 주제 기사(암호화폐)를 영어 원문 제목으로 붙임 (2026-11-18)

- symptom/reproduction: 2026-11-18 매크로 물가 챕터 '관련 보도': 'Crypto Market Loses About $330 Billion in a Week as Bitcoin Slides and Inflation Fears Mount'. 암호화폐 시장 기사이고, 생산자가 만든 한국어 제목(titleKo)이 있는데도 영어 제목이 나왔다.
- root_cause: src/domain/macro/macro-chapters.js chapterToday: 제목 단어 주제(wordTopics)에 챕터 주제('inflation')가 하나라도 있으면 붙였다 — 'Inflation Fears'라는 부수 언급만으로 암호화폐 기사가 물가 보도가 됐다. wordTopics가 없을 때는 피드 주제(topics)로 대신 맞췄다. 보여 줄 제목은 report.title(원문)이었고 titleKo를 읽지 않았다.
- fix: chapterToday: 기사는 챕터 주제 단어를 가지면서 종목(subjects)이 없고 장 밖 주제 단어(crypto, ai-semis, deal, earnings — 시장 원장 WORD_TOPICS 기준)가 없을 때만 붙는다; 피드 주제 대체는 뺐다. 제목은 한국어(titleKo, 없으면 한국어 원제)만 쓰고 한국어 제목이 없는 기사는 후보에서 뺀다 — 맞는 기사가 없으면 '관련 보도' 줄이 나오지 않는다. 뉴스 원천은 넓히지 않았다.
- violated_rule: 보도는 그 장의 주제 자체에 대한 것만 근거로 붙이고, 화면 제목은 한국어로만 보인다(브리핑 day-account shownKorean과 같은 기준).
- prevention: scripts/ci-esm-core-unit-check.mjs v60.30: 인플레이션을 언급한 암호화폐 기사와 한국어 제목 없는 기사는 물가 보도가 아니고, 함께 있을 때 한국어 CPI 기사가 선택된다. 이전 코드는 영어 암호화폐 제목을 돌려줘 실패한다.
- verification/residual: node --check; ci-esm-core-unit-check exit 0. 로컬 market-day.json에서 물가 챕터 보도 없음, 금리·유가·금속·달러 챕터는 한국어 제목 확인. 브라우저 확인은 하지 않음.
- files: src/domain/macro/macro-chapters.js, scripts/ci-esm-core-unit-check.mjs

## P2665 - v60.30 - 매크로 근원 CPI 13개월 연율이 괄호 안의 괄호로 찍히고, 왜 13개월인지(빠진 달)를 말하지 않음 (2026-11-18)

- symptom/reproduction: 2026-11-18 매크로 물가 챕터: '3.7% (10월, 13개월 연율 2.6% (25년 9월 대비, 1년 전 같은 달 지수 없음))'. 겹괄호이고, 빠진 달(25년 10월)이 이름으로 나오지 않아 13개월 연율을 쓴 이유가 흐리다. 같은 근거가 물가 방향 문장(macro-signals)과 물가 축 행(macro-read)에도 겹괄호로 들어갔다.
- root_cause: src/domain/macro/macro-read.js yoyAt: 파생 연율의 note를 ' (… 대비, …)'처럼 자체 괄호로 돌려줬고, 세 소비자(macro-chapters 근원 CPI 3개월 연율 행, macro-read 근원 CPI 3개월 속도 행, macro-signals measureDirection)는 모두 그 note를 자기 괄호 안에 넣는다. 겹괄호를 잡는 검사가 없었다.
- fix: yoyAt note를 괄호 없는 ', 25년 10월 지수가 없어 25년 9월 대비' 절로 바꿨다(빠진 12개월 전 달을 이름으로). 결과: '3.7% (10월, 13개월 연율 2.6%, 25년 10월 지수가 없어 25년 9월 대비)'. scripts/ci-sentence-join-check.mjs에 maxParenDepth(export)와 'nested' 규칙을 추가: src/domain/macro/** 의 한국어 리터럴에서 `${}` 안 리터럴을 놓인 깊이에서 세어 겹괄호면 실패하고, 실행 때 자기 규칙이 합성 겹괄호를 잡는지 먼저 확인한다.
- violated_rule: 화면 문장에 괄호 안의 괄호를 쓰지 않는다; 파생 값은 왜 파생인지를 같은 줄에서 말한다.
- prevention: scripts/ci-esm-core-unit-check.mjs v60.30: 13개월 연율 note가 ', 25년 10월 지수가 없어 25년 9월 대비'이고 챕터 행·물가 방향 문장·챕터 상세 모든 행의 maxParenDepth <= 1(이전 코드는 깊이 2로 실패). scripts/ci-sentence-join-check.mjs v60.30 'nested' 규칙(매크로 도메인 정적 겹괄호).
- verification/residual: node --check; ci-esm-core-unit-check, ci-sentence-join-check exit 0. 실데이터 물가 챕터 행 확인. 브라우저 확인은 하지 않음.
- files: src/domain/macro/macro-read.js, scripts/ci-sentence-join-check.mjs, scripts/ci-esm-core-unit-check.mjs

## P2664 - v60.30 - 매크로 S&P 500 이익 전망 게이지가 '전망 상향 우위, +25%'로 무엇의 몇 %인지 말하지 않음 (2026-11-18)

- symptom/reproduction: 2026-11-18 매크로 화면 S&P 500 이익 전망 칸의 게이지 캡션 '전망 상향 우위, +25%'. +25%가 이익 증가율로 읽히지만 실제로는 최근 4주 이익 전망 수정 건수의 (상향 − 하향) ÷ 전체 비율이다. 정의는 접힌 칸 끝에만 있었다.
- root_cause: src/ui/components/index-earnings.js breadthGauge: 게이지 캡션은 'label, value'로 찍히는데(gauge-bar.js) label이 측정 대상(수정 건수)과 기간(4주)을 담지 않았다.
- fix: breadthGauge label을 '4주 이익 전망 수정 건수 순상향'으로 바꿔 캡션이 '4주 이익 전망 수정 건수 순상향, +25%'로 읽힌다. breadthGauge를 export해 검사가 읽는다.
- violated_rule: 숫자 옆에는 그 숫자가 무엇인지(측정·기간)가 붙는다 — 정의를 접힌 칸에만 두지 않는다.
- prevention: scripts/ci-esm-core-unit-check.mjs v60.30: breadthGauge(0.25).label이 '4주'와 '수정 건수'를 담는다. 이전 label('전망 상향 우위')은 실패한다.
- verification/residual: node --check; ci-esm-core-unit-check exit 0. 브라우저 텍스트 예산(secondary-text-budget) 검사는 실행하지 않음 — 캡션이 9자 길어졌다.
- files: src/ui/components/index-earnings.js, scripts/ci-esm-core-unit-check.mjs

## P2663 - v60.30 - 매크로 신용 가지가 중립 판정의 실제 원인 대신 '5거래일 변화는 작지만 … 수준이나 20거래일 변화 때문에'라는 고정 문장을 씀 (2026-11-18)

- symptom/reproduction: 2026-11-18 매크로 화면: 하이일드 5거래일 -19bp 옆에 '5거래일 변화는 작지만 신용 지표는 중립입니다 — 수준이나 20거래일 변화 때문에 안정으로 보지 않습니다'. 실제로는 수준 323bp(350bp 미만)와 20거래일 0bp 모두 양호 조건을 충족했고, 중립은 CCC와 하이일드의 60관측 확대 차이 226bp(기준 150bp) 때문이었다.
- root_cause: src/domain/macro/macro-chain.js creditCalm: 중립 분기가 creditState의 어느 양호 조건이 빠졌는지 묻지 않고 고정 문장을 썼다. 신용 축이 v59.70에 CCC 분산(lowerRated) 조건을 얻은 뒤에도 문장은 수준·20거래일만 원인으로 짐작했고, 문장 앞머리는 |5거래일| < 25bp(화살표 기준)를 '작다'로 불렀다.
- fix: src/domain/briefing/market-read.js creditNeutralCause: creditState의 양호 조건(수준 < 350bp, 5거래일 <= +5bp, 20거래일 < +25bp, CCC 60관측 차이 < 150bp) 중 빠진 것을 값과 기준으로 돌려준다. macro-chain.js 중립 문장은 그 목록을 '양호 조건 중 …에 걸립니다'로 쓰고, 5거래일 값은 크기 단어 없이 숫자로만 쓴다('5거래일 -19bp에도 신용 지표는 중립입니다 — 양호 조건 중 CCC와 하이일드의 60관측 확대 차이 226bp(양호는 150bp 미만)에 걸립니다').
- violated_rule: 판정 문장은 판정을 정한 입력과 그 값을 말한다(Codex audit F06의 부담 원인 원칙을 중립에도 적용).
- prevention: scripts/ci-scenario-guidance-fixture.mjs v60.30: CCC 차이로만 중립인 경우 문장이 5거래일 -19bp와 CCC 60관측 차이·기준을 말하고 '작지만'·'수준이나'를 쓰지 않음, 수준 372bp 중립은 수준을 말함. 이전 코드는 '작지만'에서 실패한다.
- verification/residual: node --check; ci-scenario-guidance-fixture, ci-metric-consistency-check, ci-regime-scenarios-fixture, ci-codex-structure-regression-fixture exit 0. 실데이터(11/13 HY 3.23%, -19bp)에서 새 문장 확인. 브라우저 확인은 하지 않음.
- files: src/domain/briefing/market-read.js, src/domain/macro/macro-chain.js, scripts/ci-scenario-guidance-fixture.mjs

## P2662 - v60.30 - 포트폴리오 백테스트·위험 패널의 보류 문구가 'VaR 인증 보류 — 부트스트랩 변동 큼', 'RF 미입력 — Sharpe 보류', '위험 추정 입력을 확정하지 못해 보류합니다: composition-snapshot-unavailable.' 같은 내부 용어·코드로 쓰여, 무엇이 없고 무엇을 하면 되는지 말하지 않음 (2026-11-18)

- symptom/reproduction: 백테스트 랩 성과 요약의 VaR 행, 백테스트 보류 메시지('조정주가(adjusted close) 이력이 없어 … 승격할 수 없습니다', '부분 배분은 보류입니다 — 미지정 멤버', '관측 rate leg가 선언되지 않았습니다', 'fx-unavailable'), 위험 지표 패널의 선언 줄·샤프 타일·현금 보류 줄, refreshPortfolioRisk 상태 줄(내부 코드 노출), 원장 성과 요약('실제 계좌 성과(TWR/MWR) 보류 — … dayCount(actual-365) …')이 모두 검증 용어와 영문 코드를 앞면에 썼다.
- root_cause: 보류 사유 문구를 만드는 곳(src/domain/portfolio/backtest.js 경고, src/ui/components/portfolio-backtest-lab.js varCertLabel·varRowLabel, src/ui/components/portfolio-risk-metrics.js, js/aio-workspace.js refreshPortfolioRisk·refreshPortfolioLedgerPerformance, src/domain/portfolio/risk.js assessAccountPerformance)이 엔진의 판정 이름과 코드를 그대로 독자 문장으로 썼다. v60.28이 가격 기록 누락 한 건만 '무엇이 없어 실행하지 않았습니다 — 무엇을 하세요' 한 문장으로 바꿨다.
- fix: 모든 보류를 같은 한 문장 형태로: 무엇이 없어 실행/계산하지 않았는지 — 무엇을 넣거나 하면 되는지(백테스트 13가지 보류, 원장 성과 4가지, 위험 상태 줄 5가지, 계좌 전체 보기 3가지, 샤프 타일 2가지). VaR 행은 '확정' 또는 'VaR 참고값: 기간이 짧음, 시작 달을 앞당겨 기간을 늘리면 (41개월 이상) 확정값이 됩니다'. 내부 코드는 위험 패널의 기존 '계산 식별자' 접힌 칸(account-hold …)과 로그(_aioLog)에만 남고, 백테스트 패널은 접힌 칸이 없어 코드를 모델(varCertification, allocationBlocked)에만 둔다.
- violated_rule: 앞면 문장은 짧고 쉬운 한국어로 무엇이 없고 무엇을 하면 되는지 말한다; 기술 용어·코드는 접힌 칸에만 둔다.
- prevention: scripts/fixtures/pipeline-semantics/portfolio.mjs v60.30: 백테스트 보류 6종·원장 성과 보류 4종·위험 패널 앞면에 보류/인증/leg/targetWeight/adjusted close/raw close/승격/dayCount/영문 코드가 없고, 각 문장이 '…하지 않았습니다 — …하세요/계산합니다.'로 끝나며, 코드는 계산 식별자 접힌 칸에 남는다. scripts/ci-esm-core-unit-check.mjs v60.30 VaR 행 문구. 이전 코드는 '보류'·'leg'·코드에서 실패한다. scripts/ci-portfolio-vault-e2e.mjs의 라벨 기대값('확정', '참고값 — ')과 위험 패널 정규식도 새 문구로 바꿨다(브라우저 게이트, 실행하지 않음).
- verification/residual: node --check(backtest.js, risk.js, portfolio-risk-metrics.js, portfolio-backtest-lab.js, js/aio-workspace.js, 검사 스크립트); node scripts/ci-pipeline-semantics-check.mjs 228 passed; ci-review-integrity-unit-check, ci-runtime-contract-check exit 0. ci-esm-core-unit-check는 다른 스레드가 고치는 src/domain/briefing/day-account.js(1725행 'list is not iterable')에서 멈춰 내 검사 줄까지 가지 못했다 — 바꾼 정규식·VaR 문구 검사는 따로 실행해 통과를 확인했다. 브라우저 확인은 하지 않음.
- files: src/domain/portfolio/backtest.js, src/domain/portfolio/risk.js, src/ui/components/portfolio-backtest-lab.js, src/ui/components/portfolio-risk-metrics.js, js/aio-workspace.js, scripts/fixtures/pipeline-semantics/portfolio.mjs, scripts/ci-esm-core-unit-check.mjs, scripts/ci-portfolio-vault-e2e.mjs

## P2661 - v60.30 - 순현금 주석이 장기부채 기준 회사 모두에 '1년 안에 갚을 부채는 빠져 있습니다'라고 썼지만, LongTermDebt 등 합계 개념은 그 몫을 포함함 (2026-11-18)

- symptom/reproduction: 재무 공시 '이익률 단계와 현금' 카드의 '한계, 함께 볼 것': 리스 포함이 아닌 모든 발행사에 '장기부채만 뺀 값이며, 1년 안에 갚을 부채와 리스 부채는 빠져 있습니다'. 로컬 코어 원장(10/16 사본) 부채 보유 644곳 중 414곳은 LongTermDebt로 읽혀 1년 안에 갚을 몫이 이미 들어 있었다(MSFT FY2026 40,294M = 비유동 31,067M + 유동분).
- root_cause: src/ui/components/fundamental-analysis-cards.js 주석이 debtBasis(리스 포함 여부)만 보고 문장을 골랐다. debtBasis는 리스 포함 여부만 담고, 시리즈가 어떤 개념(합계 vs 비유동)에 고정됐는지는 아티팩트에 없었다.
- fix: sec-earnings.js SEC_DEBT_NONCURRENT_CONCEPTS / secDebtCurrentCoverage: us-gaap 계산 관계(sec-normalize.js DEBT_DERIVED_PAIRS의 [비유동, 유동, 합계] 쌍, SEC_CONCEPT_PARTS)대로 LongTermDebt·파생 합계·리스 포함 합계(IncludingCurrentMaturities)·파생 리스 합계는 포함, LongTermDebtNoncurrent·LongTermDebtAndCapitalLeaseObligations(비유동)만 제외. scripts/lib/sec-fiscal-history.mjs fiscalDebtCurrent → build-sec-runtime-projection.mjs가 sec-fiscal-history.json에 희소 지도 debtCurrent(제외인 발행사만 'excluded')와 형식 문자열을 쓴다. fiscal-read.js가 root._aioSecDebtCurrent로 읽고 debtCurrentFor(지도 없으면 null)를 내며, buildMarginCashRead가 cash.debtCurrent를 싣고 netCashScopeNote가 제외면 '1년 넘게 남은 몫만 뺀 값이며, 1년 안에 갚을 몫과 리스 부채는 빠져', 포함이면 '장기부채(1년 안에 갚을 몫 포함)를 뺀 값', 모르면 그 몫을 말하지 않는다.
- violated_rule: 데이터 범위 주석은 그 값을 만든 개념의 실제 범위를 말한다; 범위를 모르면 주장하지 않는다.
- prevention: scripts/ci-data-pipeline-contract-check.mjs v60.30 두 검사(fixtures/sec-debt-concept-cases.mjs currentCoverageCase: LongTermDebt·비유동+유동 파생·리스 파생은 포함, 유동분 없는 비유동 두 개념만 제외; longTermDebt 선호 개념마다 범위가 DEBT_DERIVED_PAIRS 비유동 피연산자 여부와 일치). scripts/ci-fiscal-quality-fixture.mjs v60.30: debtCurrent 지도의 제외 발행사는 '1년 안에 갚을 몫과 리스 부채는 빠져', 지도에 없는 발행사는 '(1년 안에 갚을 몫 포함)'이고 빠졌다고 말하지 않음 — 이전 코드는 합계 발행사에도 빠졌다고 써서 실패.
- verification/residual: node --check(sec-earnings.js, sec-normalize.js, analysis-read.js, fiscal-read.js, fundamental-analysis-cards.js, stock-lens-cards.js, sec-fiscal-history.mjs, build-sec-runtime-projection.mjs); ci-fiscal-quality-fixture PASS; ci-data-pipeline-contract-check OK. 아티팩트(public-data/sec-fiscal-history.json)는 다시 만들지 않았다 — 다음 SEC 런타임 투영 실행 전까지 debtCurrent 지도가 없어 주석은 1년 안 몫을 말하지 않는다(거짓 주장만 사라짐). 브라우저 확인은 하지 않음.
- files: src/domain/fundamental/sec-earnings.js, src/domain/fundamental/sec-normalize.js, src/domain/fundamental/analysis-read.js, src/ui/components/fiscal-read.js, src/ui/components/fundamental-analysis-cards.js, src/ui/components/stock-lens-cards.js, scripts/lib/sec-fiscal-history.mjs, scripts/build-sec-runtime-projection.mjs, scripts/fixtures/sec-debt-concept-cases.mjs, scripts/ci-data-pipeline-contract-check.mjs, scripts/ci-fiscal-quality-fixture.mjs

## P2660 - v60.30 - 재무 공시의 같은 테마 기업 비교표가 매출 성장·순이익률을 회계연도 값으로 보여, 같은 페이지의 요약 타일·스크리너 행(최근 4개 분기)과 기준이 달랐음 (2026-11-18)

- symptom/reproduction: 종목 페이지 재무 공시: 요약 타일과 스크리너 행은 최근 4개 분기 기준(trailingRowFundamentals)인데, '같은 테마 기업과 비교' 표는 각 회사의 회계연도 매출 성장·순이익률을 '회계연도' 열과 함께 보여 같은 회사의 같은 지표가 두 값으로 읽혔다. 종목 요약의 동종 순위 차트는 이미 4개 분기 기준이었다.
- root_cause: src/ui/components/fundamental-analysis-cards.js fiscalExtras: buildThemePeers에 quartersFor를 넘기지 않아 analysis-read.js applyPeerBasis가 언제나 회계연도로 떨어졌다(stock-lens-cards.js stockLensContext만 넘김). 표의 기간 열과 캡션도 '최근 회계연도'로 고정이었다.
- fix: fiscalExtras가 root._aioSecQuarterHistory를 parseQuarterHistory로 읽어 quartersFor로 넘긴다(종목 요약과 같은 입력). applyPeerBasis는 4개 분기 기준인 지표를 가진 행에 trailingThrough(그 행의 4개 분기 끝 날짜)를 남긴다. themePeerCard는 기간 열을 '기준'으로 바꿔 행마다 '6/30까지 4개 분기' 또는 회계연도(FY25)를 한 번 쓰고, 캡션은 stock-lens.js peerBasisText로 '매출 성장·순이익률은 최근 4개 분기(…), ROE·잉여현금 마진은 각 회사의 최근 회계연도'를 말한다.
- violated_rule: 한 화면에서 같은 지표는 한 기준으로 읽는다; 기준이 다른 값은 그 기준을 같은 줄에 적는다.
- prevention: scripts/ci-fiscal-quality-fixture.mjs v60.30: 분기 자료가 있는 그룹으로 재무 공시를 그리면 테마 비교표 머리가 '기준'이고 네 행 모두 '6/30까지 4개 분기', 캡션이 4개 분기 기준을 한 번 말하며, 성장 칸이 4개 분기 성장률(43.5%)이다. 이전 코드는 quartersFor 없이 회계연도로 그려 실패한다.
- verification/residual: node --check(analysis-read.js, fundamental-analysis-cards.js); node scripts/ci-fiscal-quality-fixture.mjs PASS; node scripts/ci-data-pipeline-contract-check.mjs OK(v60.28 peer basis 검사 포함). 브라우저 확인은 하지 않음. 넓은 섹터 백분위(peer-read.js buildPeerRead, 접힌 '넓은 섹터 안 위치 보기')는 회계연도 기준 그대로다.
- files: src/domain/fundamental/analysis-read.js, src/ui/components/fundamental-analysis-cards.js, scripts/ci-fiscal-quality-fixture.mjs

## P2659 - v60.30 - 시장 읽기 참여 진술이 기준 아래 값을 기준과 같은 숫자로 반올림해 인쇄함('40%뿐' 옆 '40% 위로 회복되는지(현재 40%)') (2026-11-18)

- symptom/reproduction: history.json 재생 11개 세션: narrow-rally 2026-09-11~13·10-13 '50일선 위 종목은 40%뿐입니다' + 확인 '40% 위로 회복되는지(현재 40%)'(실제 39.6%); broad-derisking 2026-07-17~19 '상승 종목 30%'(실제 29.5%, 기준 30% 미만); index-defended 2026-04-15·07-31~08-02 '상승 종목은 45%'(실제 44.5·44.7%, 기준 45% 미만).
- root_cause: src/domain/briefing/market-read.js: 기준(RULES.breadth.weakBelow 40, deriskAdvanceBelow 30, defendedAdvanceBelow 45) 판정은 원값으로 하고 인쇄는 정수로 반올림해, 기준 바로 아래 값이 기준 숫자 그대로 찍혔다.
- fix: src/domain/shared/claim.js digitsApart: 기준선보다 엄격히 위/아래라고 말하는 수치는 기준과 같은 숫자로 찍히지 않을 만큼 소수 자리를 늘린다(최대 2자리 추가). market-read.js 변환 진술의 closeClaim이 이를 쓴다('39.6%뿐', '상승 종목 29.5%'). 기준선 자체(40%)는 단위 기본 자리로 인쇄.
- violated_rule: 기준선과의 관계를 말하는 단어는 인쇄된(반올림된) 값으로도 참이어야 한다(문장 claim 계약 d).
- prevention: scripts/ci-sentence-claim-replay-check.mjs v60.30: relation below/above 단어를 인쇄 값과 기준선으로 비교. 이전 코드는 d-relation 11건으로 실패한다.
- verification/residual: node --check; ci-sentence-claim-replay-check, ci-esm-core-unit-check, ci-text-pin-ratchet-check exit 0. 브라우저 확인은 하지 않음.
- files: src/domain/shared/claim.js, src/domain/briefing/market-read.js, scripts/ci-sentence-claim-replay-check.mjs

## P2658 - v60.30 - 시장 읽기 vix-inversion이 VIX와 3개월 VIX가 같게 인쇄된 날에도 '보다 높은 역전 상태'라고 씀 (2026-11-18)

- symptom/reproduction: history.json 2026-02-06·07·08(같은 종가 반복): 'VIX(20.37)가 3개월 VIX(20.37)보다 높은 역전 상태입니다.'
- root_cause: src/domain/briefing/market-read.js: 진술 조건이 비율 >= RULES.volatility.invertedRatioAt(1)이라 두 값이 같으면(비율 1.00) 통과했고, 문장은 '보다 높은'이라고 단정했다.
- fix: market-read.js: 비율 조건에 더해 인쇄되는 두 수준(소수 둘째 자리)이 VIX > 3개월 VIX일 때만 역전 진술을 낸다. 같으면 진술 없음.
- violated_rule: 기준선과의 관계를 말하는 단어는 인쇄된(반올림된) 값으로도 참이어야 한다(문장 claim 계약 d).
- prevention: scripts/ci-sentence-claim-replay-check.mjs v60.30: 'inverted' 단어(relation above)를 3개월 VIX의 인쇄 값과 비교. 이전 코드는 d-relation 3건으로 실패한다.
- verification/residual: node --check; ci-sentence-claim-replay-check, ci-esm-core-unit-check, ci-crash-replay-check exit 0. 브라우저 확인은 하지 않음.
- files: src/domain/briefing/market-read.js, scripts/ci-sentence-claim-replay-check.mjs

## P2657 - v60.30 - 시장 읽기 vix-spike가 VIX 5일 +25% 고정 기준만으로 '급등'이라 불러, VIX 자기 변동성으로는 보통 크기인 움직임도 급등이 됨 (2026-11-18)

- symptom/reproduction: history.json 재생 12개 세션에서 거짓: 2025-11-18 'VIX 5일 +43% 급등(24.69).', 2025-11-17 +27%, 2026-01-20 +33%, 2026-02-05 +29%, 2026-03-05 +27%, 2026-06-09/11 +26%, 2026-11-06 +32% 등 — moveGrade(VIX 5거래일 sd 기준)는 모두 ordinary.
- root_cause: src/domain/briefing/market-read.js vix-spike: 진술을 낼지 정하는 선(RULES.volatility.spike5dPct 25%)이 크기 단어까지 정했다. 다른 모든 크기 단어는 src/domain/market/session/move-size.js moveGrade(자기 변동성 대비)를 따른다.
- fix: market-read.js: +25% 선은 진술을 내는 조건으로 남기고, '급등'은 closeMoveGrade(history, 'vix', 5일 변화, 5세션)가 large일 때만, 아니면 '상승'으로 쓴다('VIX 5일 +43% 상승(24.69).').
- violated_rule: 크기 단어는 그 측정의 moveGrade와 맞아야 한다(문장 claim 계약 c, v60.19 하나의 크기 어휘).
- prevention: scripts/ci-sentence-claim-replay-check.mjs v60.30: 'spike' 단어(size large)를 VIX 5거래일 sd로 등급을 매겨 비교. 이전 코드는 c-size 12건으로 실패한다.
- verification/residual: node --check; ci-sentence-claim-replay-check, ci-move-size-word-check, ci-esm-core-unit-check, ci-scenario-guidance-fixture exit 0. 브라우저 확인은 하지 않음.
- files: src/domain/briefing/market-read.js, src/domain/shared/claim.js, scripts/ci-sentence-claim-replay-check.mjs

## P2656 - v60.30 - 브리핑 가격 이야기의 '가장 큰 변화(X)'가 실제로 가장 크게 움직인 자산이 아니라 이야기의 대표(가장 중요한) 자산을 가리킴 (2026-11-18)

- symptom/reproduction: history.json으로 다시 만든 421개 세션 중 188개 세션, 272개 가격 이야기에서 거짓. 예: 2025-11-11 '11/11 종가 WTI 유가 +1.5%, 브렌트 유가 +1.7%. 가장 큰 변화(WTI 유가)는 평소 하루 변동의 0.9배입니다.' — 브렌트는 1.1배. 2025-10-15 '가장 큰 변화(하이일드 스프레드)는 … 2.6배' 옆 투자등급 스프레드 2.67배. 금리(10년물 82건), 유가(WTI 68), 신용(HY 47), 달러(41), 금(30)에서 반복.
- root_cause: src/domain/briefing/day-account.js 가격 이야기: 문장의 최상급이 이야기의 seed(원장 materiality 순 1위)를 그대로 썼다. materiality는 핵심 지표(10년물, 달러지수, WTI, 금, HY)를 1.0, 나머지를 0.7로 가중하고 업종을 움직인 가격을 끌어올리므로, 1위가 자기 변동성 대비 가장 큰 움직임이라는 보장이 없다.
- fix: day-account.js: '가장 큰 변화'는 같은 가족(유가·금리·신용·달러·금과 은) 중 원장이 크기를 잰 구간(하루 또는 5거래일, sizedBy)의 |z|가 가장 큰 자산을 가리키고, 그 자산의 배수를 쓴다. 대표 자산이 실제로 가장 클 때(동률 포함)는 문장이 그대로다. 제목의 방향(유가 상승 등)은 여전히 대표 자산의 부호.
- violated_rule: 최상급·순위 단어는 그 집단의 모든 구성원과 비교해 참이어야 한다(문장 claim 계약 a).
- prevention: scripts/ci-sentence-claim-replay-check.mjs v60.30: 'largest' claim(rank among family:<id>)을 원장 가족 구성원의 priceMoveSize와 비교한다. 이전 코드는 a-rank 362건으로 실패한다.
- verification/residual: node --check; ci-sentence-claim-replay-check(0건), ci-esm-core-unit-check, ci-metric-consistency-check, ci-headline-translation-check, ci-section-visual-contract exit 0. 발행된 market-day.json(11/16) 문장은 변하지 않음. 브라우저 확인은 하지 않음.
- files: src/domain/briefing/day-account.js, scripts/ci-sentence-claim-replay-check.mjs

---

## P2655 - v60.29 - 재무 공시 '예상 대비 실제 EPS' 카드가 SEC 카드와 다른 분기 이름을 씀 · 교훈 한 화면에서 같은 회계 분기는 한 이름으로 부른다; 원천마다 다른 분기 표기는 한 주인이 맞춘다. · 검사 ci-fiscal-quality-fixture · 파일 src/domain/fundamental/period.js, src/domain/fundamental/analysis-read.js, src/domain/fundamental/quarter-read.js, src/ui/components/fundamental-analysis-cards.js, src/ui/components/stock-lens-cards.js, scripts/ci-fiscal-quality-fixture.mjs
## P2654 - v60.29 - 회사 관계 그래프가 괄호 안 다른 회사의 협력사·고객을 경쟁·고객 관계로 연결함 · 교훈 관계 간선은 그 줄의 주체에만 붙는다; 괄호 속 다른 회사의 관계를 이 회사의 관계로 옮기지 않는다. · 검사 ci-company-profile-contract-check · 파일 src/domain/entity/company-graph.js, scripts/ci-company-profile-contract-check.mjs, public-data/company-profiles/graph.json
## P2653 - v60.29 - 종목 가격 줄과 시장 연결 줄이 한 종목의 테마를 서로 다르게 말함 · 교훈 한 화면에서 한 종목의 분류는 한 주인이 정하고, 다른 분류를 말할 때는 둘의 관계를 밝힌다. · 검사 ci-section-visual-contract · 파일 src/domain/entity/primary-theme.js, src/domain/entity/why-moved.js, src/domain/entity/stock-read.js, src/ui/components/stock-read.js, src/ui/components/stock-lens-cards.js, src/ui/pages/entity.js
## P2652 - v60.29 - 테마 단계 표 '기준 충족'이 이익 전망·실적 일정을 받기 전 숫자로 고정됨 · 교훈 늦게 도착하는 입력으로 계산한 값은 그 입력이 도착하면 다시 그려야 하고, 확인하지 못한 항목은 충족·미충족과 구분해 보여야 한다. · 검사 ci-esm-core-unit-check, ci-scenario-guidance-fixture · 파일 src/ui/components/theme-playbook-view.js, src/domain/scenarios/theme-criteria.js, scripts/ci-esm-core-unit-check.mjs, scripts/ci-scenario-guidance-fixture.mjs
## P2651 - v60.29 - 테마 시나리오 기준일 칩이 '11/17 반영 전'을 '11/17 반영'으로 잘라 뜻을 뒤집음 · 교훈 표시 문구는 뜻이 바뀌는 지점에서 잘리면 안 된다; 길이 계약은 호출부의 짧은 형태와 게이트가 지키고 컴포넌트가 조용히 자르지 않는다. · 검사 ci-esm-core-unit-check · 파일 src/ui/components/section-frame.js, src/ui/components/session-lag.js, src/ui/components/theme-playbook-view.js, scripts/ci-secondary-text-budget-check.mjs, scripts/ci-esm-core-unit-check.mjs, scripts/ci-domain-parity-check.mjs
## P2650 - v60.29 - 리스 포함 부채 계정만 쓰는 기업의 장기부채가 비어 재무 공시에 '장기부채 자료 없음'으로 표시됨 · 교훈 공시 개념 하나가 빠졌다고 값이 조용히 비면 안 된다; 대체 개념은 기준(리스 포함 여부)을 함께 실어 같은 시계열 안에서 섞지 않는다. · 검사 ci-data-pipeline-contract-check · 파일 src/domain/fundamental/sec-earnings.js, src/domain/fundamental/sec-normalize.js, scripts/lib/sec-fiscal-history.mjs, scripts/build-sec-runtime-projection.mjs, src/domain/fundamental/fiscal-read.js, src/domain/fundamental/analysis-read.js
## P2649 - v60.29 - 스크리너 한 행의 PER은 최근 4개 분기, 순이익률·매출 성장은 최대 1년 전 회계연도로 섞여 순위·동종 비교가 묵은 숫자를 씀 · 교훈 AGENTS 종가 기준·한 숫자 한 기준: 한 행·한 순위 안에서 서로 다른 기간의 숫자를 섞지 않는다. · 검사 ci-data-pipeline-contract-check, ci-screener-presentation-check · 파일 src/domain/fundamental/trailing-year.js, src/domain/fundamental/sec-row-fields.js, src/domain/fundamental/fiscal-read.js, src/domain/fundamental/analysis-read.js, src/domain/fundamental/stock-lens.js, src/ui/components/stock-lens-cards.js
## P2648 - v60.29 - 기술 리스크가 50일선 근처(하루 변동폭 안) 종가를 이평 이탈로 세어 '부담 최상위 구간'을 표시 · 교훈 한 개념(선 근처)은 한 임계값 원천(RULES.technical.nearLineAdr)에서 온다. · 파일 src/domain/portfolio/technical-risk.js, js/aio-ui.js
## P2647 - v60.29 - 한국 보유 종목(005930)이 논지 점검·오늘 내 종목·점검 유형에서 자기 시세 행(005930.KS)을 찾지 못함 · 교훈 보유 종목의 상장 심볼은 reader가 한 번 정하고 모든 소비자가 그 값을 읽는다(v59.54 surface 계약). · 파일 src/domain/portfolio/fx.js, src/domain/portfolio/surface.js, src/domain/portfolio/checks.js, src/domain/portfolio/portfolio-read.js, src/domain/briefing/daily-diff.js, src/ui/components/portfolio-checklist.js
## P2646 - v60.29 - 시장 상태 전망 문장이 '확인합니다., 상대강도는'·'확인합니다.. 선도였지만'으로 이어짐 · 교훈 문장 잇기는 한 곳에서: 마침표로 끝난 문장 뒤에 ', '나 '. '로 시작하는 조각을 붙이지 않는다. · 검사 ci-sentence-join-check · 파일 src/domain/market/regime/scenario-outlook.js, scripts/ci-sentence-join-check.mjs
## P2645 - v60.29 - 화면이 찍는 측정 용어(칼만·포켓 피벗·CVaR·RVOL·ERP 등)가 용어 사전에 없음 · 교훈 화면이 찍는 측정 이름은 용어 사전에서 찾을 수 있어야 한다. · 검사 ci-glossary-vocabulary-check · 파일 js/aio-glossary.js, scripts/ci-glossary-vocabulary-check.mjs
## P2644 - v60.29 - 산업 지도 가치사슬 층의 기업 예시가 빈약하고 모델 층은 비어 있음 · 교훈 같은 사실(기업의 가치사슬 층)은 한 원천에서 읽는다. · 검사 ci-atlas-contract-check · 파일 src/ui/pages/atlas.js, scripts/ci-atlas-contract-check.mjs
## P2643 - v60.29 - 산업 지도를 연 뒤 다른 화면 주소에 지도 상태(?mode=taxonomy&node=…)가 남음 · 교훈 화면 상태는 그 화면 주소(hash 질의)에만 둔다 — 다른 화면 주소로 새지 않는다. · 검사 ci-knowledge-corpus-check · 파일 src/app/knowledge-route-state.js, src/ui/pages/atlas.js, src/ui/pages/principles.js, src/ui/pages/masters.js, src/ui/knowledge/glossary-bridge.js, src/ui/knowledge/research-shell.js
## P2642 - v60.29 - 13F 레인이 새 분기 첫 실행에서 고정 행 수 하한에 걸려 백오프에 들어감 · 교훈 분기마다 움직이는 수량에 고정 하한을 두지 않는다(시계 폭탄 클래스). · 파일 scripts/ci-masters-contract-check.mjs
## P2641 - v60.29 - 배당·PER 질문 답변에 관계없는 분기 매출 차트가 붙음 · 교훈 그림은 질문의 주제를 받쳐야 한다; 관계없는 그림보다 그림 없음이 낫다. · 검사 ci-ai-intelligence-contract-check · 파일 src/ai/response/answer-visual-choice.js, scripts/ci-ai-intelligence-contract-check.mjs
## P2640 - v60.29 - 종목 화면 PER 산식 질문에 AI가 '화면 산식은 다를 수 있다'고 답함 · 교훈 화면에 있는 수치와 산식은 AI 맥락에도 같은 값으로 있어야 한다. · 검사 ci-ai-intelligence-contract-check · 파일 src/ai/context/choosing-blocks.js, scripts/ci-ai-intelligence-contract-check.mjs
## P2639 - v60.29 - 계산된 배당수익률이 근거 수치가 있어도 빠지고, 안내 줄이 무엇을 뺐는지 말하지 않음 · 교훈 소유자 2026-11-17: 해석은 막지 않는다; 근거 없는 현재 수치만 빼고, 뺀 것은 읽는 사람에게 알린다. · 검사 ci-ai-intelligence-contract-check · 파일 src/ai/response/publication.js, src/ai/response/request-pipeline.js, scripts/ci-ai-intelligence-contract-check.mjs
## P2638 - v60.29 - 웹검색 답변이 잘린 문장('…64년 연속 연간 배(sec.gov)', '…2026년 수치는 연환산액')을 그대로 게시함 · 교훈 소유자 2026-11-17: 문장은 통째로만 뺀다; 잘린 문장이나 매달린 링크 꼬리는 게시하지 않는다. · 검사 ci-ai-intelligence-contract-check · 파일 src/ai/response/publication.js, src/ai/response/request-pipeline.js, scripts/ci-ai-intelligence-contract-check.mjs
## P2637 - v60.27 - Screener rows without a price stayed blank or showed last night's close as a live price · 교훈 One owner per concern: the page reached the quote owner through the scheduler, whose in-flight skip dropped the request, and the price cell decided '… · 검사 ci-screener-presentation-check, ci-screener-workbench-contract · 파일 src/ui/pages/screener/table.js, src/ui/pages/screener/model.js, src/ui/pages/screener/page.js, scripts/ci-screener-presentation-check.mjs, scripts/ci-screener-workbench-contract.mjs
## P2636 - v60.26 - Windows 기본 PATH에서 데이터 발행 모의 검사 실패 · 원칙 C3 · 교훈 C3 검증은 실제 결과를 증명한다. · 파일 scripts/ci-publish-data-commit-check.mjs
## P2635 - v60.26 - 같은 JSON을 비교해도 브라우저 자료 구조가 달라졌다고 보고 · 원칙 C3 · 교훈 C3 검증은 실제 결과를 증명한다. · 파일 scripts/lib/schema-fingerprint.mjs, scripts/ci-browser-data-fixture-check.mjs
## P2634 - v60.26 - SEC 연간 정규화가 회계연도를 매출로만 정해 최신 10-K의 순이익·자본을 버림 · 교훈 한 레코드의 회계연도는 그 레코드가 쓰는 모든 연간 피연산자 중 최신 기말이어야 하며, 새 해 순이익과 옛 해 매출을 섞지 않는다. · 검사 ci-data-pipeline-contract-check · 파일 src/domain/fundamental/sec-normalize.js, scripts/ci-data-pipeline-contract-check.mjs, scripts/fixtures/sec-fiscal-anchor-cases.mjs
## P2633 - v60.26 - 스크리너가 순위 0개·조건 결과 0종목을 이유 없이 보임(오래된 종가, 불러오는 중인 조건 자료) · 교훈 0이나 '없음'은 판정이 끝났을 때만 말한다 — 보류와 로딩은 이유와 함께 보류·로딩으로 말한다. · 검사 ci-screener-presentation-check · 파일 src/domain/screener/row-presentation.js, src/ui/pages/screener/model.js, src/ui/pages/screener/table.js, scripts/ci-screener-presentation-check.mjs
## P2632 - v60.26 - 스크리너가 PBR 자본을 '최근 연간(FY)'이라고 설명했지만 대부분 분기 재무상태표 자본 · 교훈 화면의 산식 설명은 자료가 실제로 쓰는 기준을 말한다. · 검사 ci-screener-presentation-check · 파일 src/domain/screener/row-presentation.js, src/ui/pages/screener/model.js, scripts/ci-screener-presentation-check.mjs
## P2631 - v60.26 - 스크리너 전체 순위가 반올림 백분위 동점으로 매겨지고 조건 화면에서는 그 화면 순위로 바뀜 · 교훈 같은 화면의 순위와 그 분모는 한 출처에서 나와야 하고, 반올림한 값으로 서수를 만들지 않는다. · 검사 ci-screener-presentation-check · 파일 src/domain/screener/overall-rank.js, src/data/orchestrators/screener.js, src/ui/pages/screener/model.js, src/ui/pages/screener/table.js, src/ui/pages/screener/inspector.js, src/ui/pages/screener/page.js
## P2630 - v60.26 - 스크리너 갱신 레인이 오늘 판정 기록 검사에 막혀 게시를 멈춤 · 교훈 교차 레인 일치 검사는 그 레인이 바꾸는 입력을 '같은 입력'으로 취급하면 안 된다. · 검사 ci-metric-consistency-check · 파일 scripts/lib/verdict-model.mjs, scripts/ci-metric-consistency-check.mjs
## P2629 - v60.26 - 현금 인수 대기 종목이 저변동 팩터 상위를 차지해 종합 순위가 부풀려짐 · 원칙 R713 · 교훈 R713: 판정 이름은 그 이름을 정의하는 조건이 있을 때만 붙이고, 임계값은 공용 상수에서 읽는다 — 저변동이라는 이름은 사업의 변동성을 전제로 한다. · 검사 ci-screener-workbench-contract · 파일 src/domain/screener/factor-ranks.js, src/domain/rules/thresholds.js, scripts/ci-screener-workbench-contract.mjs
## P2628 - v60.26 - 가치 팩터가 PER 200배·PBR 50배 이상을 빼고 채점해 비싼 종목이 더 싸게 읽힘 · 교훈 점수 입력은 값이 나빠질수록 점수도 같은 방향으로 움직여야 한다 — 극단값을 '자료 없음'으로 바꾸면 단조성이 깨진다. · 검사 ci-data-audit-contract-check · 파일 src/domain/screener/factor-ranks.js, scripts/ci-data-audit-contract-check.mjs
## P2627 - v60.26 - 배당락 당일 첫 마감 후 실행에서 수익률·RSI가 배당을 가격 하락으로 읽음 · 교훈 조정 계열을 쓰는 팩터는 공급자 조정이 완료됐는지 확인할 근거(배당 이벤트)를 함께 받아야 한다. · 검사 ci-data-pipeline-contract-check · 파일 src/domain/screener/price-factors.js, scripts/producer/screener.mjs, scripts/ci-data-pipeline-contract-check.mjs
## P2626 - v60.26 - 팩터 백테스트가 이력이 짧은 종목의 추세·추세 속도를 정의보다 짧은 창으로 채점 · 교훈 한 정의는 한 곳에 둔다 — 백테스트는 실제 팩터 코드의 창을 읽고, 짧은 이력이 모델 정의를 대신하지 않는다. · 검사 ci-data-pipeline-contract-check · 파일 src/domain/screener/price-factors.js, src/domain/screener/model-fingerprint.js, scripts/lib/factors.mjs, scripts/producer/screener.mjs, scripts/backtest-factors-longrun.mjs, scripts/ci-data-pipeline-contract-check.mjs
## P2625 - v60.26 - Forward PER 조건이 컨센서스 파일을 받는 동안 '0종목'을 표시하고, 자료 파일을 못 받으면 '불러오는 중'에 머묾 · 교훈 지연 자료를 읽는 조건은 자료가 오기 전의 0을 결과로 보이지 않고, 실패는 이유와 함께 끝낸다. 같은 규칙에 특수 경우를 두 번째로 더하지 않는다. · 검사 ci-screener-presentation-check · 파일 src/domain/screener/custom-conditions.js, src/ui/pages/screener/model.js, src/ui/pages/screener/table.js, src/ui/pages/screener/filters.js, src/ui/components/screener-cash.js, scripts/ci-screener-presentation-check.mjs
## P2624 - v60.26 - 스크리너 공급자가 거래량 기준(volumeBasis)과 PBR 자본 기준일을 페이지로 넘기지 않음 · 교훈 산출물이 밝힌 기준은 그것을 설명하는 화면까지 같은 이름으로 도착해야 한다. · 검사 ci-screener-workbench-contract · 파일 src/data/providers/screener.js, src/data/normalize/screener.js, src/ui/pages/screener/table.js, src/ui/pages/screener/inspector.js, scripts/ci-screener-workbench-contract.mjs
## P2623 - v60.26 - 종목 요약의 스크리너 종합 순위가 조건 화면 순서(screenRank)로 매겨짐 · 교훈 같은 순위는 화면마다 한 출처와 한 분모로 읽는다. · 검사 ci-esm-core-unit-check · 파일 src/ui/components/stock-read.js, src/domain/entity/stock-read.js, scripts/ci-esm-core-unit-check.mjs
## P2622 - v60.26 - SEC 정규화 출력이 바뀌었는데 정규화 버전이 그대로라 저장된 기록이 다시 정규화되지 않음 · 교훈 저장된 산출물의 의미를 바꾸는 정규화 변경은 그 산출물을 다시 만들게 하는 버전을 함께 올린다. · 검사 ci-data-audit-contract-check · 파일 src/domain/fundamental/sec-normalize.js, scripts/ci-data-audit-contract-check.mjs
## P2621 - v60.26 - 사후 검증 탭이 가격 요인 4개만 다시 매긴 백테스트를 '현재 순위와 같은 모델'이라 부르고 영어 사유·중복 날짜를 표시 · 교훈 검증 문장은 검증이 실제로 다룬 범위만 말하고, 한국어 화면에 원천의 영어 문장을 그대로 싣지 않는다. · 검사 ci-screener-presentation-check · 파일 src/domain/screener/model-fingerprint.js, src/ui/pages/screener/validation-tab.js, src/ui/components/screener-validation.js, src/ui/components/trend-chart.js, scripts/lib/factors.mjs, scripts/producer/screener.mjs
## P2620 - v60.26 - 다음 주 실적 두 줄이 모두 '비중이 가장 커'로 읽히고, 시장 폭 렌즈가 S&P 500 집계를 유니버스로 적음 · 교훈 최상급 표현은 한 대상에만 쓴다; 같은 지표의 집계 범위는 화면마다 같은 메타데이터에서 읽는다. · 검사 ci-domain-parity-check, ci-screener-market-fixture · 파일 src/domain/market/story/market-story.js, src/domain/narrative/lens-registry.js, scripts/ci-domain-parity-check.mjs, scripts/ci-screener-market-fixture.mjs
## P2619 - v60.26 - 브리핑 '지난 24시간'이 11/16 움직임을 11/17 종가 머리글 아래 날짜 없이 보여 줌 · 교훈 같은 사실을 두 화면이 다른 날짜(또는 날짜 없이)로 보이면 안 된다; 라벨은 한 함수가 정한다. · 검사 ci-headline-translation-check · 파일 src/domain/briefing/day-account.js, src/ui/components/home-day.js, src/ui/components/briefing-day.js, scripts/ci-headline-translation-check.mjs
## P2618 - v60.26 - 기술적 분석 대표 종목 표가 머리글과 다른 거래일을 날짜 없이 보여 줌 · 교훈 한 화면이 서로 다른 세션의 값을 함께 보이면 각자의 기준일을 적는다. · 검사 ci-domain-parity-check · 파일 src/domain/technical/market-charts.js, src/ui/pages/charts.js, scripts/ci-domain-parity-check.mjs
## P2617 - v60.26 - 실적 카드의 음수 EPS가 'EPS $-0.07'과 'EPS $(0.12)' 두 형식으로 찍힘 · 교훈 같은 화면의 같은 종류 숫자는 한 형식을 쓴다. · 검사 ci-event-briefs-check · 파일 src/domain/shared/number.js, src/domain/fundamental/consensus-read.js, src/domain/briefing/event-briefs.js, src/domain/briefing/reaction-read.js, scripts/ci-event-briefs-check.mjs, scripts/fixtures/pipeline-semantics/briefing.mjs
## P2616 - v60.26 - 예상치 없는 실적 카드가 '예상: 없음 / 발표: 없음'으로 읽힘 · 교훈 빈 칸의 문구가 사실과 다른 뜻(발표 없음)으로 읽히면 안 된다; 브리프가 가진 구조화 수치를 버리지 않는다. · 검사 ci-event-briefs-check · 파일 src/domain/briefing/reaction-read.js, src/ui/components/event-briefs.js, scripts/ci-event-briefs-check.mjs
## P2615 - v60.26 - 실적 카드 '주가 반응: 없음'이 아래 줄의 시간외 +4.8%와 어긋남 · 교훈 같은 카드 안의 두 표시가 같은 반응을 서로 다른 상태로 적으면 안 된다; 표시 문구는 도메인에서 한 번 정한다. · 검사 ci-event-briefs-check · 파일 src/domain/briefing/reaction-read.js, src/domain/briefing/event-briefs.js, src/ui/components/event-briefs.js, scripts/ci-event-briefs-check.mjs
## P2614 - v60.26 - 팩터 백테스트가 2년 이력을 받고도 1년 시절 리밸런스 6회만 계산 · 교훈 한 정의는 한 곳에 둔다 — 표본 범위는 수집 이력과 팩터 lookback에서 파생하고 손으로 다시 적지 않는다. · 검사 ci-data-pipeline-contract-check, ci-runtime-contract-check · 파일 src/domain/screener/model-fingerprint.js, scripts/lib/factors.mjs, scripts/ci-data-pipeline-contract-check.mjs, scripts/ci-runtime-contract-check.mjs, scripts/backtest-factors-longrun.mjs
## P2613 - v60.25 - Windows 체크아웃이 출시 후보 검사에서 거부됨 · 교훈 작업 계약의 데이터 정직성과 검증 증거 일치 · 파일 scripts/qa-runner.mjs, scripts/ci-qa-runner-behavior-check.mjs
## P2612 - v60.25 - 일반 파일 편집에서 작업공간 알림 발생 · 교훈 작업 계약의 데이터 정직성과 검증 증거 일치 · 파일 scripts/agent-hook.mjs, scripts/ci-workspace-contract-check.mjs
## P2611 - v60.25 - 이전 분석을 재사용하면 공급자 거부가 운영 상태에서 사라짐 · 교훈 작업 계약의 데이터 정직성과 검증 증거 일치 · 파일 scripts/lib/operational-health.mjs, scripts/ci-data-pipeline-contract-check.mjs
## P2610 - v60.25 - SEC 랭킹의 기준 시각이 시세 갱신 때 변경됨 · 교훈 작업 계약의 데이터 정직성과 검증 증거 일치 · 파일 scripts/build-operations-status.mjs, scripts/ci-operations-status-check.mjs
## P2609 - v60.25 - 빠진 목표비중을 0%로 계산 · 교훈 작업 계약의 데이터 정직성과 검증 증거 일치 · 파일 src/domain/portfolio/risk.js, src/ui/panels/portfolio-risk-input.js, scripts/ci-esm-core-unit-check.mjs
## P2608 - v60.25 - 검색 취소 뒤 종목 화면이 열림 · 교훈 작업 계약의 데이터 정직성과 검증 증거 일치 · 파일 src/ui/navigation/command-search.js, scripts/ci-search-surface-contract.mjs
## P2607 - v60.24 - searched figures beside an app trend date keep the 'AIO가 확인한 값 아님' notice · 교훈 Shown searched figures always say they are not AIO-verified. · 검사 ci-ai-intelligence-contract-check · 파일 src/ai/response/publication.js, scripts/ci-ai-intelligence-contract-check.mjs
## P2606 - v60.24 - an app trend close date is checked against this request's close-basis tool rows, not matched by phrase · 교훈 A check compares the claim with its source; a phrase is not a source and a missing source is not a negative finding. · 검사 ci-ai-intelligence-contract-check · 파일 src/ai/response/publication.js, scripts/ci-ai-intelligence-contract-check.mjs
## P2605 - v60.24 - the AI context and the lead's tie-keeping read scenario-state.json on the default 시장 신호 view again · 교훈 A deferred view defers DOM, not the data other consumers read. · 검사 ci-boot-interaction-check, ci-ai-intelligence-contract-check · 파일 src/ui/components/market-regime.js, src/ai/context/market-content.js, scripts/ci-boot-interaction-check.mjs, scripts/ci-ai-intelligence-contract-check.mjs
## P2604 - v60.23 - 웹검색과 앱 가격 도구의 기준일 출처가 혼합됨 · 교훈 앱 수치와 웹 근거의 출처를 일대일로 연결하고 없는 자료는 확인 불가로 표시한다. · 파일 src/ai/tools/registry.js, src/ai/tools/loop.js, src/ai/response/request-pipeline.js, src/ai/response/publication.js, js/aio-chat.js, scripts/ci-ai-intelligence-contract-check.mjs
## P2603 - v60.23 - 시장 상태의 숨겨진 시나리오 상세 선행 렌더링 · 교훈 숨은 상세는 실제 진입 시 로드하고 딥링크와 탭 탐색은 동일한 소유권을 사용한다. · 검사 ci-boot-interaction-check · 파일 src/ui/components/market-regime.js, src/ui/components/macro-crossroads.js, scripts/ci-boot-interaction-check.mjs
## P2602 - v60.23 - 첫 서비스워커 제어 직후 받은 앱 문서의 부팅 자산 불일치 · 교훈 오류 폴백은 실제로 실행할 수 있는 발행본과 정직한 차단 상태를 제공한다. · 파일 sw.js, offline.html, scripts/build-pages-bundle.mjs, scripts/lib/pages-bundle-config.mjs, scripts/ci-service-worker-offline-browser-check.mjs, scripts/ci-service-worker-cache-policy-check.mjs
## P2601 - v60.22 - 시장 이야기의 지연된 과거 기록이 열린 상세와 포커스를 초기화 · 교훈 비동기 데이터 갱신은 사용자 탐색과 근거 읽기 위치를 유지한다. · 검사 ci-architecture-browser-check · 파일 src/ui/components/market-narratives.js, scripts/ci-architecture-browser-check.mjs
## P2600 - v60.21 - the watchdog trusted a CI run by its head_sha while Pages deploys the SHA in the run's attestation · 교훈 AGENTS: one definition per decision; v60.19 attested-release rule (only the attested SHA deploys). · 검사 ci-deployment-convergence-check, ci-qa-pipeline-contract-check · 파일 .github/workflows/pages-deploy.yml, scripts/deployment-provenance.mjs, scripts/ci-external-pipeline-check.mjs, scripts/ci-deployment-convergence-check.mjs, scripts/ci-qa-pipeline-contract-check.mjs, architecture/qa-pipeline.json
## P2599 - v60.21 - the generated-conflict resolver took the code fields from origin when a background fetch advanced origin/main during the merge · 원칙 R626 · 교훈 R626: generated-manifest conflicts merge by field ownership with the data side taken from main's line. · 검사 ci-generated-conflict-fixture · 파일 scripts/resolve-data-manifest-merge.mjs, scripts/resolve-generated-conflicts.mjs, scripts/ci-generated-conflict-fixture.mjs
## P2598 - v60.21 - 시장 상태 showed one scenario with two past records: the story section kept the frame it drew from AIO's own closes before scenario-outcomes.json arrived · 교훈 One interpretation model per page state: every section and the AI quote the same record for a branch. · 검사 ci-decision-frame-check · 파일 src/domain/market/regime/macro-crossroads.js, src/ui/components/market-narratives.js, src/ai/context/market-content.js, scripts/ci-decision-frame-check.mjs
## P2597 - v60.21 - a web-searched answer dropped the figures the reader asked to be searched, kept or broke their citations and opened '최신 수치 확인 안 됨 — 일반 설명만' under a s… · 교훈 AGENTS AI: cited web search fills what the artifacts cannot answer; numbers need a source (plan 044: a current figure must exist in what the model wa… · 검사 ci-ai-intelligence-contract-check, ci-ai-chat-reliability-contract-check · 파일 src/ai/response/publication.js, src/ai/response/request-pipeline.js, js/aio-chat.js, scripts/ci-ai-intelligence-contract-check.mjs, scripts/ci-ai-chat-reliability-contract-check.mjs
## P2596 - v60.21 - the market-reading validator admitted a likelihood on the met-condition count and axis states after the prompt stopped offering them as grounds · 원칙 R698 · 교훈 R698: an AI answer is filtered by sentence (the filter must admit what the prompt allows and nothing it withholds). · 검사 ci-market-reading-week-fixture, ci-narrative-lifecycle-model-check, ci-scenario-guidance-fixture · 파일 src/domain/content/likelihood-grounds.js, scripts/lib/market-analysis-validate.mjs, scripts/lib/market-analysis-prompt.mjs, scripts/lib/model-check-kit.mjs, scripts/ci-narrative-lifecycle-model-check.mjs, architecture/model-check-coverage.json
## P2595 - v60.21 - a weekend provider restamp was filed as a Saturday session and moved into the row before it, so the time contract refused every refresh for seven hou… · 교훈 A history row write must never take a shape the time contract refuses, and a session is a session day of the field's own calendar. · 검사 ci-history-session-model-check · 파일 src/domain/market/session/history-session.js, scripts/producer/history.mjs, scripts/ci-history-session-model-check.mjs, architecture/model-check-coverage.json
## P2594 - v60.21 - 외부 공유에서 잘못된 주소의 복귀 경로 누락 · 교훈 외부에서 잘못된 링크에 도착한 독자에게 탐색을 재개할 경로를 제공한다. · 검사 ci-release-revision-check, ci-boot-bundle-budget-check · 파일 404.html, index.html, og-image.png, .github/workflows/pages-deploy.yml, scripts/lib/pages-bundle-config.mjs, public-artifact-manifest.json
## P2593 - v60.21 - 소표본 실적 반응의 비율 표기 · 교훈 과거 집계는 표본이 10건 미만이면 건수로 표시하고 비율에 기저율을 함께 둔다. · 검사 ci-data-audit-contract-check · 파일 src/domain/briefing/event-aftermath.js, scripts/ci-data-audit-contract-check.mjs
## P2592 - v60.21 - 첫 거래와 심리 기록의 진입 및 이전 입력 잔류 · 교훈 빈 상태는 첫 사용자 작업의 진입점을 노출하고 거래마다 선택을 기록한다. · 검사 ci-portfolio-vault-e2e · 파일 src/ui/pages/portfolio.js, src/ui/panels/portfolio-trade-journal.js, scripts/ci-portfolio-vault-e2e.mjs
## P2591 - v60.21 - 자산군 선택 기간과 첫 요약 불일치 · 교훈 기간을 선택하면 결과와 해석이 같은 표본과 기간을 사용한다. · 검사 ci-architecture-browser-check · 파일 src/ui/components/macro-board.js, scripts/ci-architecture-browser-check.mjs
## P2590 - v60.21 - 종목 메모 진입과 공유 주소의 화면 불일치 · 교훈 종목 선택과 보기 상태는 주소, 화면, 저장 초안의 같은 발행사를 가리킨다. · 검사 ci-entity-deep-link-browser-check · 파일 src/app/router.js, src/app/research-handoff.js, src/ui/pages/entity.js, src/ui/navigation/page-views.js, src/ui/components/research-snapshots.js, src/ui/components/stock-lens-cards.js
## P2589 - v60.20 - the stamp fixture no longer assumes the committed stress record is unstamped · 교훈 A gate that reads a published artifact must hold for both the artifact as committed and the artifact as the next producer run writes it (pre-push pro… · 파일 scripts/ci-scenario-guidance-fixture.mjs
## P2588 - v60.19 - the reader-boot check proves the hover load instead of counting any idle callback · 교훈 A gate asserts the behaviour it names; a condition that is true through an unrelated module is not evidence. · 파일 scripts/ci-ai-chat-public-route-browser-check.mjs, src/domain/scenarios/outcome-fingerprints.js
## P2587 - v60.19 - the VIX-band fold and the correction card disappeared while their weekly record waited for a new definition stamp · 교훈 AGENTS: a designed source that failed stays visible as 없음 with its last date. · 검사 ci-scenario-guidance-fixture · 파일 src/domain/scenarios/outcome-fingerprints.js, src/ui/components/stress-outcomes.js, src/ui/components/correction-base-rate.js, scripts/ci-scenario-guidance-fixture.mjs
## P2586 - v60.19 - a validator exception failed the whole refresh · 교훈 A failing stage degrades to the plain fallback and a pipeline notice; it never fails the data cycle. · 검사 ci-market-reading-week-fixture · 파일 scripts/producer/market-narrative.mjs, scripts/lib/market-analysis-validate.mjs, src/data/pipeline-notices.js, scripts/ci-market-reading-week-fixture.mjs, scripts/ci-narrative-lifecycle-model-check.mjs, architecture/model-check-coverage.json
## P2585 - v60.19 - the portfolio stress panel read the KOSPI rows on the wall clock instead of the app clock · 교훈 Every surface reads time from the app clock so shifted-clock checks cover it. · 검사 ci-esm-core-unit-check · 파일 src/ui/components/portfolio-exposure.js, src/ui/panels/portfolio-stress.js, src/domain/portfolio/kr-stress.js, scripts/ci-esm-core-unit-check.mjs
## P2584 - v60.19 - the AI record tool said a valid branch id had no record while its definition stamp was behind · 교훈 A source that is present but unusable is named as such, never as absent. · 검사 ci-ai-intelligence-contract-check · 파일 src/ai/tools/market-tools.js, scripts/ci-ai-intelligence-contract-check.mjs
## P2583 - v60.19 - a Yahoo/FRED failure in the lean backtest skipped the screener validation verdict · 교훈 A degradable input degrades its own verdict, not unrelated ones, and its failure stays visible. · 검사 ci-market-lean-validation-check · 파일 .github/workflows/research-backtest.yml, scripts/ci-market-lean-validation-check.mjs
## P2582 - v60.19 - the AI reading's rejection log was never written in production · 교훈 Owner decision P1719: rejected AI text is kept for the operator outside the repository, never in a published file. · 검사 ci-market-reading-week-fixture · 파일 scripts/producer/market-narrative.mjs, scripts/ci-market-reading-week-fixture.mjs, scripts/ci-data-pipeline-contract-check.mjs, scripts/ci-narrative-lifecycle-model-check.mjs, scripts/ci-scenario-guidance-fixture.mjs
## P2581 - v60.19 - a persistent 13F lane failure turned every refresh run red and doubled the data cycle · 교훈 A run's conclusion is its own work's outcome; a side lane's alert is a signal beside it (v59.85 fallback guard). · 검사 ci-13f-currentness-check · 파일 scripts/daily-lane-age.mjs, .github/workflows/refresh-data.yml, scripts/ci-13f-currentness-check.mjs, scripts/fixtures/pipeline-semantics/operations.mjs
## P2580 - v60.19 - the lean basis said every published verdict failed, including a passed direction · 교훈 A state line says what the published verdict says, case by case. · 검사 ci-market-lean-validation-check · 파일 src/domain/market/regime/market-lean.js, scripts/ci-market-lean-validation-check.mjs, scripts/fixtures/expect/market-lean.expect.md
## P2579 - v60.19 - the 시장 기울기 card never repainted when the lean verdict arrived after the AI context reader asked for it · 교훈 A reader that paints before its data arrives is repainted when it arrives. · 검사 ci-market-lean-validation-check · 파일 src/ui/components/session-lean.js, scripts/ci-market-lean-validation-check.mjs
## P2578 - v60.19 - the 시장 상태 fold stated a risk-validation verdict that had no committed criterion, artifact or judge · 교훈 Owner 2026-11-15: no unvalidated verdict shown as a result; a validation verdict comes from a registered criterion and a published judgement. · 검사 ci-market-lean-validation-check · 파일 architecture/validation-gate-criteria.json, scripts/backtest-market-lean-risk.mjs, scripts/build-validation-gates.mjs, .github/workflows/research-backtest.yml, src/domain/market/regime/market-lean.js, scripts/lib/market-analysis-prompt.mjs
## P2577 - v60.19 - a multi-session move was graded on three different sds by the screen, the ledger and the reading validator · 교훈 One materiality scale: a move is sized the same way on every surface that names its size. · 검사 ci-esm-core-unit-check · 파일 src/domain/market/session/move-size.js, src/domain/market/day/facts.js, scripts/lib/market-analysis-moves.mjs, src/domain/market/regime/regime-scenarios.js, scripts/ci-esm-core-unit-check.mjs
## P2576 - v60.19 - an evidence-bound AI claim was dropped for a second figure in text that is never published · 교훈 A check guards what is published; a value the evidence proves is not dropped for text that is replaced. · 검사 ci-ai-intelligence-contract-check · 파일 src/ai/response/publication.js, scripts/ci-ai-intelligence-contract-check.mjs
## P2575 - v60.19 - a size-word block reached the retry prompt as a bare code · 교훈 Every blocking validator issue reaches the retry with a fix the model can act on. · 검사 ci-market-reading-week-fixture · 파일 scripts/lib/market-analysis-validate.mjs, scripts/producer/market-narrative.mjs, scripts/ci-market-reading-week-fixture.mjs
## P2574 - v60.19 - the reading's size-word check blocked correct sentences by giving every size word in a one-metric sentence to that metric · 교훈 A validator rule guards clear contradictions only; when the binding of a word to a metric is in doubt it does not fire. · 검사 ci-market-reading-week-fixture · 파일 scripts/lib/market-analysis-validate.mjs, scripts/ci-market-reading-week-fixture.mjs
## P2573 - v60.19 - 부팅 뒤 6.5초 지연 JS 375,712바이트로 예산 370,000 초과 — 모든 라우트가 포트폴리오 렌더러를 받음 · 교훈 부팅 뒤 창에는 그 라우트가 쓰는 코드만 읽는다 · 검사 ci-boot-interaction-check, ci-portfolio-vault-e2e · 파일 src/app/legacy-screen-bridges.js, src/app/portfolio-screen-bridges.js
## P2572 - v60.19 - 시장 기울기가 검증 안 된 규칙으로 매수·매도 방향을 표시함 · 교훈 AGENTS 제품 결정: 근거 없는 등급·검증 안 된 점수를 판정처럼 보이지 않는다; 과거 빈도는 겹치지 않는 사례·기본 비율·표본 수와 함께 · 검사 ci-market-lean-validation-check · 파일 src/domain/market/regime/market-lean.js, src/ui/components/session-lean.js, scripts/backtest-market-lean.mjs, scripts/build-validation-gates.mjs, scripts/ci-market-lean-validation-check.mjs, architecture/validation-gate-criteria.json
## P2571 - v60.19 - 시장 기울기 모델이 R724에 어긋나게 기울기별 '덜 불리한 선택'을 AI 맥락에 넣음 · 원칙 R724 · 교훈 R724 · 검사 ci-market-lean-validation-check · 파일 src/domain/market/regime/market-lean.js, src/ui/components/session-lean.js, scripts/lib/market-analysis-prompt.mjs, scripts/ci-market-lean-validation-check.mjs, scripts/fixtures/expect/market-lean.cases.mjs, scripts/fixtures/expect/market-lean.expect.md
## P2570 - v60.19 - 시장 기울기 빈도의 표본 수 하한이 반올림 전 값으로 판정돼 표시와 어긋남 · 교훈 표본 수는 한 번 반올림한 값으로 판정·표시한다 · 검사 ci-esm-core-unit-check · 파일 src/domain/market/regime/market-lean.js, src/domain/shared/evidence-strength.js, scripts/ci-esm-core-unit-check.mjs
## P2569 - v60.19 - AI 시장 읽기가 이동 크기 등급을 모른 채 크기 단어를 씀 · 교훈 AI 문장의 크기 단어는 원장 등급과 같아야 한다 · 검사 ci-market-reading-week-fixture, ci-data-pipeline-contract-check · 파일 scripts/lib/market-analysis-moves.mjs, scripts/lib/market-analysis-validate.mjs, scripts/lib/market-analysis-prompt.mjs, scripts/producer/market-narrative.mjs, scripts/ci-market-reading-week-fixture.mjs, scripts/ci-data-pipeline-contract-check.mjs
## P2568 - v60.19 - 고정 % 기준 크기 단어(보합권·크게·급등)가 이동 크기 등급과 어긋남 · 교훈 크기 단어는 한 등급 규칙에서만 나온다 · 검사 ci-move-size-word-check, ci-esm-core-unit-check · 파일 src/domain/market/session/move-size.js, src/domain/market/day/facts.js, scripts/lib/market-timeline.mjs, src/domain/briefing/market-read.js, src/domain/macro/krw-decomposition.js, src/domain/macro/rates-fx.js
## P2567 - v60.19 - 열린 나스닥 조정에 깊이와 무관한 기저율(40번 중 8번)만 보임 · 교훈 과거 빈도는 지금과 같은 조건의 사례로 센다 (AGENTS Past frequencies) · 검사 ci-decision-frame-check, ci-data-audit-contract-check, ci-esm-core-unit-check · 파일 src/domain/scenarios/correction-base-rates.js, src/ai/tools/market-tools.js, scripts/ci-decision-frame-check.mjs
## P2566 - v60.19 - 표본 없는 방향 문장과 개수를 근거로 허용한 AI 지시 · 원칙 R713 · 교훈 방향·우위 문장은 기저율과 표본 수가 붙은 빈도와 함께만 쓴다 (AGENTS Past frequencies, R713) · 검사 ci-decision-frame-check, ci-scenario-guidance-fixture, ci-ai-intelligence-contract-check · 파일 src/domain/technical/market-charts.js, src/ai/response/answer-modes.js, src/domain/market/regime/macro-crossroads.js, src/ai/context/market-content.js
## P2565 - v60.19 - 규칙표의 '비용이 작은 쪽'이 화면에서 비용 가설 꼬리표 없이 과거 성과처럼 보임 · 교훈 규칙표에서 나온 우위는 근거 종류(비용 가설)와 과거 빈도를 곁에 두고 보인다 (AGENTS Judgement allowed · Past frequencies) · 검사 ci-decision-frame-check · 파일 src/domain/scenarios/decision-frame.js, src/ui/components/decision-frame.js, src/ui/components/macro-crossroads.js, src/ui/components/market-narratives.js, src/ui/components/theme-playbook-view.js, src/domain/market/regime/macro-crossroads.js
## P2564 - v60.19 - 명령 검색에서 Home·End가 아무 일도 하지 않음 · 교훈 목록 키 동작은 공용 listbox 규칙 하나를 쓴다 · 검사 ci-search-surface-contract · 파일 src/ui/navigation/command-search.js, scripts/ci-search-surface-contract.mjs
## P2563 - v60.19 - route-owners가 매크로에 없는 실시간 가격 속성을 표면으로 선언 · 교훈 레지스트리는 지금 코드가 쓰는 표면만 선언한다 · 검사 ci-architecture-contract-check · 파일 architecture/route-owners.json, scripts/ci-architecture-contract-check.mjs
## P2562 - v60.19 - AI 공급망 보드가 대만 매출이 늦게 오면 열린 PER 접힘을 지움 · 교훈 늦은 데이터 재그리기는 첫 그리기와 같은 옵션을 쓴다 · 검사 ci-architecture-contract-check · 파일 src/ui/components/ai-chain-flow.js, scripts/ci-architecture-contract-check.mjs
## P2561 - v60.19 - 새로고침 재렌더가 자산군 1개월을 3개월로 되돌리고 포커스를 BODY로 떨어뜨림 · 교훈 재렌더는 읽는 사람의 선택과 포커스를 지킨다 · 검사 ci-architecture-browser-check · 파일 src/ui/behaviors/focus-continuity.js, src/app/after-boot.js, src/ui/components/macro-board.js, scripts/ci-architecture-browser-check.mjs, scripts/ci-architecture-contract-check.mjs
## P2560 - v60.19 - 수동 Pages 배포가 지정한 SHA와 다른 증명 SHA를 조용히 배포 · 교훈 배포는 CI가 증명한 SHA만, 지정한 SHA와 다르면 멈춘다 · 검사 ci-deployment-convergence-check · 파일 .github/workflows/pages-deploy.yml, scripts/ci-deployment-convergence-check.mjs
## P2559 - v60.19 - Event briefs 경보가 한 번 성공으로 닫히고, Worker가 돌린 실행이 SLO에서 운영자 실행으로 빠짐 · 교훈 자동 실행은 실행 이름으로 자동임을 밝힌다 · 검사 ci-data-plane-contract-check · 파일 .github/workflows/operations-alert.yml, .github/workflows/data-watchdog.yml, .github/workflows/event-briefs.yml, worker/data-plane.js, scripts/lib/data-publish-sets.mjs, scripts/ci-data-plane-contract-check.mjs
## P2558 - v60.19 - 공식 웹검색 근거가 180일을 넘으면 데이터 발행 자체가 멈추는 시계 폭탄 · 교훈 만료되는 참고 근거는 발행을 막지 않고 미리 알린다 · 검사 ci-data-pipeline-contract-check · 파일 scripts/ci-web-research-contract-check.mjs, scripts/ci-manual-reference-expiry-check.mjs, .github/workflows/data-watchdog.yml, js/aio-core.js, scripts/ci-data-pipeline-contract-check.mjs
## P2557 - v60.19 - FRED 전 계열 실패·출처 없는 이월값이 무결성 게이트를 통과 · 원칙 C9 · 교훈 이월한 값은 관측일과 원 출처를 가진다(C9) · 검사 ci-data-pipeline-contract-check · 파일 scripts/ci-refresh-artifact-integrity-check.mjs, scripts/ci-data-pipeline-contract-check.mjs
## P2556 - v60.19 - 부팅 뒤 6.5초 지연 JS가 509,042바이트로 예산 397,000 초과 · 교훈 부팅 뒤 창에는 그 라우트가 쓰는 코드만 읽는다 · 검사 ci-boot-interaction-check, ci-architecture-contract-check · 파일 src/app/classic-loader.js, src/ui/components/term-marks.js, src/ui/knowledge/research-shell.js, src/app/compatibility-globals.js, src/app/bootstrap.js, src/ui/pages/analysis.js
## P2555 - v60.19 - 헤드리스 T145b가 글 0개 채널을 다이제스트 채널로 세어 실패 · 원칙 C14 · 교훈 감사는 생산자가 실제로 낸 항목만 비교한다 · 파일 js/aio-qa-audits.js
## P2554 - v60.19 - 시장 원장에서 가격의 중요도가 자기 z만 보고, 그 가격이 움직인 업종·종목('설명하는 것')을 반영하지 않음 · 교훈 가격 사실의 중요도는 자기 변동성 대비 크기와 그 가격이 그날 움직인 것(선언된 driver 연결)으로 정한다 · 검사 ci-esm-core-unit-check, ci-market-reading-week-fixture · 파일 src/domain/market/day/facts.js, scripts/lib/market-analysis-moves.mjs, scripts/ci-esm-core-unit-check.mjs, scripts/ci-market-reading-week-fixture.mjs
## P2553 - v60.19 - 시황 요약의 크기 말('큰 폭' 등)이 고정 % 경계로 정해져 지표 자체 변동성과 무관 · 교훈 규칙 기반 문장의 크기 말은 원장의 한 가지 크기(자기 변동성 대비)에서 나온다 · 검사 ci-data-pipeline-contract-check · 파일 scripts/lib/market-timeline.mjs, scripts/fetch-data.mjs, scripts/ci-data-pipeline-contract-check.mjs
## P2552 - v60.19 - 완료 시황 슬롯에 슬롯 종료 뒤 관측한 시세가 그 슬롯의 움직임으로 실림 · 교훈 기간 단위 기록은 그 기간 안에서 관측한 값만 담는다 · 검사 ci-data-pipeline-contract-check · 파일 scripts/lib/market-timeline.mjs, scripts/fetch-data.mjs, scripts/ci-data-pipeline-contract-check.mjs
## P2551 - v60.19 - CPI 소비 경로가 보여 주는 달을 밝히지 않고, 13개월 연율을 '전년 대비'로 표기 · 교훈 파생 수치는 공식 지표 이름을 빌리지 않고 파생임과 근거를 밝힌다; 화면의 지난 발표값은 그 기준월을 단다 · 검사 ci-esm-core-unit-check · 파일 src/domain/briefing/schedule.js, src/domain/macro/macro-read.js, src/domain/macro/macro-chapters.js, src/domain/macro/macro-signals.js, scripts/ci-esm-core-unit-check.mjs
## P2550 - v60.19 - 연준 목표 범위 중간값이 서로 다른 날짜의 상단·하단을 평균 · 교훈 범위는 한 관측일의 상·하단이다 · 검사 ci-esm-core-unit-check · 파일 src/domain/macro/fed-target-range.js, src/ui/knowledge/current-observations.js, src/domain/macro/macro-read.js, src/domain/macro/taylor-rule.js, src/domain/macro/macro-chapters.js, src/domain/macro/liquidity-growth.js
## P2549 - v60.19 - 포트폴리오 S&P 비교가 다른 두 날짜의 환율과 주가를 합쳐 +21%를 커버리지 100%로 표시 · 교훈 서로 곱하는 두 변화율은 같은 두 관측일 사이의 변화다 · 검사 ci-portfolio-native-chart-check · 파일 src/ui/components/portfolio-value-trend.js, scripts/ci-portfolio-native-chart-check.mjs
## P2548 - v60.19 - 그림자 모델 식별자가 한국 가중치·팩터 공식이 바뀌어도 같아 다른 모델 성과를 같은 모델로 비교 · 교훈 검증 기록의 모델 식별자는 모델을 정의하는 전부(시장별 가중치·공식)의 지문이다 · 검사 ci-candidate-archive-check · 파일 scripts/lib/candidate-archive.mjs, src/domain/screener/model-fingerprint.js, scripts/ci-candidate-archive-check.mjs
## P2547 - v60.19 - SEC 첫 연차보고서가 시도와 같은 UTC일이면 재시도되지 않고 7일 목록창을 지나면 빠짐 · 교훈 재시도 근거가 되는 관측(공시 접수)은 그 관측을 처리할 때까지 남는다 · 검사 ci-fiscal-quality-fixture · 파일 scripts/fetch-sec-fundamentals.mjs, scripts/ci-fiscal-quality-fixture.mjs
## P2546 - v60.19 - 컨센서스 일회성 분기 판정이 직전 4분기 밖의 5번째 분기까지 읽어 PER·성장률을 숨김 · 교훈 합계의 품질 판정은 그 합계를 이루는 기간만 본다 · 검사 ci-data-pipeline-contract-check · 파일 src/domain/fundamental/consensus-read.js, scripts/ci-data-pipeline-contract-check.mjs
## P2545 - v60.19 - 다시 묻기가 저장된 종목 대화가 아닌 지금 열린 매크로 대화로 전송 · 교훈 다시 보내는 질문은 그 질문이 속한 대화와 화면으로 간다 · 검사 ci-chat-ui-state-browser-check, ci-ai-intelligence-contract-check · 파일 src/ui/components/chat-run-status.js, src/ui/components/chat-sessions.js, src/ai/session/pending-turn.js, scripts/ci-chat-ui-state-browser-check.mjs, scripts/ci-ai-intelligence-contract-check.mjs
## P2544 - v60.19 - 검색을 요청한 질문이 앱 함수 호출만으로 검색 없이 끝남 · 교훈 사용자가 검색을 요청한 답변은 실제 호스티드 검색을 한 번 이상 거친다 · 검사 ci-ai-chat-reliability-contract-check, ci-ai-intelligence-contract-check · 파일 src/ai/tools/loop.js, scripts/ci-ai-chat-reliability-contract-check.mjs, scripts/ci-ai-intelligence-contract-check.mjs
## P2543 - v60.19 - AI 답변의 수치가 값만 맞으면 다른 종목·지표·기준·날짜의 근거로 통과 · 교훈 답변의 수치는 같은 종목·지표·기준·관측일·방향의 근거에만 묶인다 · 검사 ci-ai-intelligence-contract-check · 파일 src/ai/response/publication.js, scripts/ci-ai-intelligence-contract-check.mjs
## P2542 - v60.18 - 시장 온도의 닛케이 기준일이 도쿄 오전마다 하루 이틀 뒤로 감 · 교훈 발행된 기준일은 공급처의 일시적 빈 봉 때문에 뒤로 가지 않는다 · 검사 ci-esm-core-unit-check · 파일 scripts/build-market-temperature.mjs, scripts/ci-esm-core-unit-check.mjs
## P2541 - v60.18 - market-day 중요도가 여러 날 누적 움직임을 놓침 — 10년물 5거래일 +29bp가 minor 23, 11/13 lead 0건 · 교훈 움직임의 크기를 매기는 기준은 한 표에 있고, 같은 방향으로 이어지는 누적 움직임도 그 표로 잰다 · 검사 ci-metric-consistency-check · 파일 src/domain/rules/thresholds.js, src/domain/market/day/facts.js, src/domain/briefing/day-account.js, scripts/ci-metric-consistency-check.mjs
## P2540 - v60.18 - 발행된 today-verdict.json이 이전 규칙(v60.14)의 판정(1/4/1)인데 현재 코드(1/3/2)와 다르다는 표시가 없었음 — 토요일 개수 변화도 원인 불명 · 교훈 발행된 파생 판정은 그것을 만든 코드를 밝히고, 같은 코드·같은 입력이면 같은 판정이어야 한다 · 검사 ci-esm-core-unit-check, ci-metric-consistency-check · 파일 scripts/lib/verdict-model.mjs, scripts/build-scenario-state.mjs, scripts/ci-metric-consistency-check.mjs, scripts/ci-esm-core-unit-check.mjs
## P2539 - v60.18 - 변동성 축이 VIX 급락 중에 '5일 +5% 올라'라고 씀 — 5거래일 전 기준점이 급등 직전이라 순변화가 오늘 구간과 반대 · 교훈 변화율을 말할 때는 같은 계열의 두 점을 날짜와 함께 밝히고, 끝점 차이를 진행 방향으로 쓰지 않는다 · 검사 ci-metric-consistency-check · 파일 src/domain/briefing/market-read.js, scripts/ci-metric-consistency-check.mjs
## P2538 - v60.18 - 오늘 hero와 추세·AI·반도체 축 문장이 반등일에도 '주도주가 함께 약해지고 있습니다'로 고정됨 — 수준 판정과 최근 방향을 한 술어로 말함 · 교훈 한 문장의 술어는 그 문장이 인용한 숫자의 방향과 같아야 하고, 수준 상태와 최근 변화는 각자의 숫자에서 나온다 · 검사 ci-metric-consistency-check, ci-esm-core-unit-check · 파일 src/domain/market/signal/recent-direction.js, src/domain/briefing/market-read.js, src/domain/guide/lessons.js, scripts/ci-metric-consistency-check.mjs, scripts/ci-esm-core-unit-check.mjs, scripts/ci-crash-replay-check.mjs
## P2537 - v60.18 - 작은 표본의 과거 수치가 자리마다 다른 문구로 나오고, 리밸런스 6번에 '약하게 같은 방향'이라고 씀 · 원칙 R706 · 교훈 R706 — 과거 빈도는 표본 하한 아래에서 수치를 내지 않고, 하한과 문구는 한 곳에서 정한다 · 검사 ci-scenario-guidance-fixture, ci-esm-core-unit-check · 파일 src/domain/shared/evidence-strength.js, src/domain/scenarios/analogs.js, src/ui/components/stress-outcomes.js, src/ui/components/market-temperature.js, src/ui/pages/screener/validation-tab.js, scripts/ci-scenario-guidance-fixture.mjs
## P2536 - v60.18 - build-validation-gates.mjs가 없는 --out-dir에서 ENOENT로 멈추고, --check 실패 이유를 말하지 않음 · 교훈 출력 디렉터리를 받는 스크립트는 그 디렉터리를 만든다 · 검사 ci-scenario-guidance-fixture · 파일 scripts/build-validation-gates.mjs, scripts/ci-scenario-guidance-fixture.mjs
## P2535 - v60.18 - 테마 단계 장기 기록이 v60.15 이전 절대 수익 기준인데 새 문구로 표시되고, 주간 생산자가 재생성을 건너뜀 · 교훈 캐시·주간 산출물은 정의 지문이 지금 코드와 같을 때만 유지·표시한다(손으로 올리는 버전 문자열로 판단하지 않는다) · 검사 ci-scenario-guidance-fixture · 파일 src/domain/shared/definition-fingerprint.js, scripts/build-outcome-stamps.mjs, src/domain/scenarios/outcome-stamps.js, src/domain/scenarios/outcome-fingerprints.js, src/domain/scenarios/analogs.js, src/domain/scenarios/theme-playbook.js
## P2534 - v60.18 - 5거래일 +0.35%인 테마에 '급락'이 붙음 · 교훈 크기 낱말(급락·급등)은 그 대상 자신의 움직임과 문턱에서 나온다 · 검사 ci-scenario-guidance-fixture · 파일 src/domain/scenarios/theme-playbook.js, scripts/ci-scenario-guidance-fixture.mjs
## P2533 - v60.18 - 테마 단계가 매일 밤 22:51Z에 뒤집혔다가 23:21Z에 돌아옴 — 기준 지수가 30분 동안 바뀜 · 교훈 판정의 기준(지수·날짜)은 한 판독 안에서 바뀌지 않고, 바뀐 기준으로 계산된 값은 같은 이름으로 비교하지 않는다 · 검사 ci-scenario-guidance-fixture · 파일 src/domain/scenarios/theme-playbook.js, scripts/build-scenario-state.mjs, scripts/ci-scenario-guidance-fixture.mjs
## P2532 - v60.18 - 텔레그램 채널 수 4가 게이트·감시·브라우저에 박혀 있어, 채널 퇴역 뒤 첫 다이제스트에서 실패하고 브라우저는 퇴역 채널을 계속 요청 · 교훈 등록부가 정하는 개수는 소비자가 등록부에서 파생한다; 숫자 리터럴로 복제하지 않는다 · 검사 ci-atlas-contract-check, ci-runtime-contract-check · 파일 scripts/lib/telegram-channels.mjs, scripts/ci-atlas-contract-check.mjs, scripts/ci-six-doc-coverage-check.mjs, scripts/ci-external-pipeline-check.mjs, scripts/lib/operational-health.mjs, scripts/ci-data-pipeline-contract-check.mjs
## P2531 - v60.18 - 13F 레인이 9일 실패하는 동안 운영자 알림이 한 번도 열리지 않음 · 교훈 저하 허용 레인도 지속 실패는 운영 알림에 닿아야 한다 · 검사 ci-13f-currentness-check · 파일 scripts/daily-lane-age.mjs, .github/workflows/refresh-data.yml, scripts/ci-13f-currentness-check.mjs
## P2530 - v60.18 - 13F 마스터 레인이 11/06부터 실패 — security-master 정규화 경계 수치를 아무도 다시 계산하지 않음 · 교훈 게이트가 다른 산출물과 같기를 요구하는 수치는 같은 생산자가 같은 입력에서 함께 계산해 쓴다 · 검사 ci-masters-contract-check · 파일 scripts/lib/masters-raw-rows.mjs, scripts/build-masters-runtime-artifacts.mjs, scripts/lib/data-publish-sets.mjs, scripts/ci-masters-contract-check.mjs
## P2529 - v60.18 - 화면 곳곳의 자체 부호 함수가 0을 '+0.0%'로, 0 변화를 방향 있는 말로 적음 · 교훈 부호와 방향은 공용 포맷터 한 곳에서 정한다; 0은 부호도 방향도 없다 · 검사 ci-esm-core-unit-check · 파일 src/domain/briefing/credit-reading.js, src/domain/briefing/reaction-read.js, src/domain/macro/macro-chapters.js, src/domain/market/indices/index-levels.js, src/domain/technical/market-charts.js, src/domain/briefing/ai-chain-flow.js
## P2528 - v60.18 - 신선도 원장이 막힌 산출물을 'missing'으로 적고, bigtech-cashflow가 시각만 바뀐 커밋을 반복함 · 교훈 운영자 입력을 기다리는 산출물은 blocked로, 사라진 산출물만 missing으로 적는다; 시각만 바뀐 재확인은 커밋하지 않는다 · 검사 ci-artifact-refresh-path-check · 파일 scripts/write-freshness-ledger.mjs, src/data/contracts/artifact-freshness.js, scripts/ci-artifact-refresh-path-check.mjs
## P2527 - v60.18 - operations-status overall이 상수 'OPERATOR_REQUIRED'로 고정되어 상태를 말하지 않음 · 교훈 요약 상태는 그 근거가 되는 항목에서 계산한다; 상수 요약은 상태가 아니다 · 검사 ci-operations-status-check · 파일 scripts/build-operations-status.mjs, scripts/ci-operations-status-check.mjs
## P2526 - v60.18 - AI 공급자 계정 거절(HTTP 429 credit_balance_exhausted)이 경고로만 남아 운영자 알림이 없음 · 교훈 운영자 조치가 필요한 외부 거절은 알림이 여는 오류로 올린다; 스스로 회복되는 저하만 경고로 둔다 · 검사 ci-data-pipeline-contract-check, ci-operations-status-check · 파일 scripts/lib/operational-health.mjs, scripts/ci-external-pipeline-check.mjs, scripts/build-operations-status.mjs, scripts/ci-data-pipeline-contract-check.mjs
## P2525 - v60.18 - screener 충돌 재실행이 운영자 실행으로 디스패치되어 현재 확장 샤드를 강제 재수집·덮어씀 · 교훈 봇이 스스로 다시 디스패치하는 실행은 운영자 기본값을 물려받지 않는다 · 검사 ci-publish-data-commit-check · 파일 scripts/lib/data-publish-sets.mjs, scripts/ci-publish-data-commit-check.mjs
## P2524 - v60.18 - 운영 알림 연속 실패 집계가 스케줄러가 디스패치한 refresh 실행을 빼고 셈 · 교훈 알림의 연속 실패 판정은 실행 표시 이름이 아니라 워크플로 정체성으로 묶는다 · 검사 ci-workspace-contract-check · 파일 .github/workflows/operations-alert.yml, scripts/ci-workspace-contract-check.mjs
## P2523 - v60.18 - AI 시장 해석이 AI·CNBC·S&P 500을 한글로 풀어 씀(에이아이·씨엔비씨·에스앤피500) · 교훈 생성 텍스트의 표기는 산출물에 들어가는 한 곳에서 화면 표기와 맞춘다 · 검사 ci-ai-spelled-terms-check · 파일 scripts/lib/market-analysis-validate.mjs, scripts/ci-ai-spelled-terms-check.mjs
## P2522 - v60.18 - 텔레그램 다이제스트가 3주 동안 'partial'로 남음 — 미리보기가 사라진 채널을 계속 기대 채널로 셈 · 교훈 실패한 출처는 기한 안에 고치거나 이유와 함께 등록부에서 퇴역시킨다 — 끝나지 않는 partial은 상태가 아니다 · 검사 ci-telegram-channels-check · 파일 scripts/fetch-telegram-digest.mjs, scripts/lib/telegram-channels.mjs, scripts/ci-telegram-channels-check.mjs
## P2521 - v60.18 - 외국 발행사의 분기 검토 재무제표 6-K가 그날의 실적 발표로 분류됨 (TSM 11/13 '3분기 실적') · 교훈 이벤트 날짜는 시장이 처음 그 정보를 본 날이어야 한다(재공시는 새 이벤트가 아니다) · 검사 ci-event-briefs-check · 파일 scripts/lib/sec-results-filings.mjs, scripts/ci-event-briefs-check.mjs
## P2520 - v60.18 - 실적 브리프 '원문 요약 정리 중'이 기한 없이 남음 (NU 2.5일+, CAMT·NVMI·OKLO 9~10일) · 교훈 약속 문구(정리 중·확인 중)는 끝나는 조건과 기한을 가져야 한다 · 검사 ci-event-briefs-check · 파일 scripts/fetch-event-briefs.mjs, src/domain/briefing/event-briefs.js, src/ui/components/event-briefs.js, scripts/ci-event-briefs-check.mjs
## P2519 - v60.18 - 11/09 반등일 08:00 묶음에 그날 시장을 설명하는 기사가 하나도 없음 (장중 칸의 기사가 다음 묶음으로 넘어가지 않고, 바닥 좌석이 주제 상한을 먼저 씀) · 교훈 예약 좌석은 들어갈 자격을 보장할 뿐, 더 높은 순위 기사보다 상한을 먼저 쓰지 않는다. 창 안에 든 기사는 그 창의 묶음 후보다 · 검사 ci-news-ranking-check · 파일 scripts/lib/news-selection.mjs, scripts/producer/source-planes.mjs, scripts/ci-news-ranking-check.mjs
## P2518 - v60.18 - 'Dollar rate in Pakistan today' 같은 환율 고시 페이지가 시장 뉴스 상위 5에 들어감 · 교훈 맥락 어휘는 기사가 다루는 주제가 아니다 · 검사 ci-news-ranking-check · 파일 scripts/lib/news-selection.mjs, scripts/ci-news-ranking-check.mjs
## P2517 - v60.18 - 뉴스 묶음 순위가 키워드 개수로 정해져, CPI 날 시장 기사가 한 종목 애널리스트 메모보다 낮았고 게시 순서가 좌석 순서였음 · 교훈 관련성은 기사가 무엇에 관한 것인지로 정한다. 키워드를 몇 개 맞혔는지로 정하지 않는다. 좌석 예약은 묶음에 들어갈지를 정할 뿐, 게시 순서를 정하지 않는다 · 검사 ci-news-ranking-check · 파일 scripts/lib/news-selection.mjs, scripts/producer/source-planes.mjs, scripts/producer/run-meta.mjs, scripts/ci-news-ranking-check.mjs, architecture/qa-pipeline.json
## P2516 - v60.18 - 홈 지수 줄에서 일부 장중 요청만 성공하면 SPY ETF 카드와 지수 종가 카드가 한 줄에 섞임 · 교훈 한 줄의 카드는 하나의 기준(같은 세션의 ETF 또는 발행 종가)을 쓴다 · 검사 ci-desktop-continuity-check · 파일 src/ui/components/home-index-strip.js, scripts/ci-desktop-continuity-check.mjs
## P2515 - v60.18 - 매크로 물가 카드 CPI 3.7%·근원 2.6%(9월분)에 '이번 수집 실패, 직전 발표값' — 실패가 아니라 1년 전 기준 지수 공백 · 교훈 직전 발표값을 보여 주는 이유는 자료를 조립하는 곳에서 한 번 정하고 모든 블록이 그 이유를 그린다 · 검사 ci-codex-structure-regression-fixture · 파일 src/domain/macro/indicators.js, src/domain/briefing/macro-releases.js, src/ui/components/macro-board.js, src/domain/macro/macro-read.js, scripts/ci-codex-structure-regression-fixture.mjs
## P2514 - v60.18 - 주말 배포본 홈 '달러 지수 103.41 0.00%' — 같은 세션의 실시간 시세가 발행 종가의 등락(+0.23%)을 덮음 · 교훈 실시간 시세는 발행 종가보다 새 관측일 때만 그 등락을 바꾼다 · 검사 ci-market-snapshot-contract-check · 파일 src/data/quality/validation-stores.js, src/legacy/market-snapshot-bridge.js, js/aio-data.js, scripts/ci-market-snapshot-contract-check.mjs
## P2513 - v60.18 - 매크로 '금리, 할인율' 칸이 5거래일 +29bp로 부담인데 머리줄·연결 고리·기준은 20거래일 +5bp만 말함 — 판정을 정한 다리를 다시 추정 · 교훈 한 판정의 머리줄·기준·연결 문장은 판정을 정한 다리와 그 값에서 그린다 · 검사 ci-regime-scenarios-fixture, ci-codex-structure-regression-fixture · 파일 src/domain/briefing/market-read.js, src/domain/macro/macro-read.js, scripts/ci-regime-scenarios-fixture.mjs, scripts/ci-codex-structure-regression-fixture.mjs
## P2512 - v60.18 - 이름이 티커와 대소문자만 다른 종목(LYFT·Lyft)의 종목 칩에 이름이 빠짐 · 교훈 표시 생략 조건은 실제 중복일 때만 적용한다 · 검사 ci-esm-core-unit-check · 파일 src/ui/components/ticker-start.js, scripts/ci-esm-core-unit-check.mjs
## P2511 - v60.18 - 스크리너 모집단과 시장 폭 렌즈의 '미국 N종목'이 918과 914로 달랐음 · 교훈 같은 집합의 크기는 한 정의, 한 함수로 센다 · 검사 ci-screener-market-fixture · 파일 src/domain/screener/market-scope.js, src/domain/screener/factor-ranks.js, src/domain/narrative/lens-registry.js, src/ui/pages/screener/table.js, scripts/ci-screener-market-fixture.mjs
## P2510 - v60.18 - 장기 결과 산출물의 정의 지문을 생산자만 확인하고 화면은 옛 정의로 계산된 빈도를 그대로 읽음 · 교훈 정의 지문이 있는 산출물은 읽는 쪽도 지문을 확인한다 · 검사 ci-scenario-guidance-fixture · 파일 src/domain/scenarios/outcome-fingerprints.js, src/domain/market/regime/macro-crossroads.js, src/ai/tools/market-tools.js, src/ui/components/correction-base-rate.js, src/domain/market/regime/market-lean.js, scripts/ci-scenario-guidance-fixture.mjs
## P2509 - v60.18 - 하이일드 스프레드를 신용 축과 신용 판정이 서로 다른 관측에서 읽어 같은 날 다른 수준·방향을 냄 · 교훈 한 지표의 수준·변화·날짜는 한 관측에서 한 함수로 읽는다 · 검사 ci-metric-consistency-check · 파일 src/domain/briefing/market-read.js, src/domain/briefing/credit-reading.js, src/ui/components/market-regime.js, src/ai/context/close-basis-evidence.js, src/domain/macro/macro-read.js, src/domain/macro/macro-chain.js
## P2508 - v60.18 - REGIME_CONTEXT의 새 방향 문장(날짜 기준점)을 그대로 옮기면 metric-value-mismatch로 막힘 · 교훈 프롬프트가 주는 문장 형태는 그대로 옮겨도 검증을 통과한다 · 검사 ci-market-reading-week-fixture · 파일 scripts/lib/market-analysis-validate.mjs, scripts/ci-market-reading-week-fixture.mjs
## P2507 - v60.18 - AI 해석의 거절된 답이 어디에도 남지 않아 가장 잦은 차단(변동성 축)의 원인을 확인할 수 없었음 · 교훈 차단 사유를 셀 수 있는 규칙은 차단된 원문도 남긴다 · 검사 ci-market-reading-week-fixture · 파일 scripts/lib/market-analysis-rejections.mjs, scripts/producer/market-narrative.mjs, .github/workflows/refresh-data.yml, scripts/ci-market-reading-week-fixture.mjs
## P2506 - v60.18 - 근거 id를 지운 게시 문장에 빈 괄호·남은 대괄호·조사+입니다 붙음이 남은 채 검증본으로 게시됨 · 교훈 검증은 게시되는 문장 그대로를 본다 · 검사 ci-market-reading-week-fixture · 파일 scripts/lib/market-analysis-validate.mjs, scripts/lib/market-analysis-prompt.mjs, scripts/ci-market-reading-week-fixture.mjs
## P2505 - v60.18 - AI 해석의 큰 움직임 목록이 고정 종목·고정 문턱이라 10년물·금·달러와 장중 미국 지수가 빠지고 매일 같은 첫 문장이 나옴 · 교훈 해석이 여는 움직임은 그날 가장 큰 움직임이다. 어떤 지표가 큰지는 그 지표 자신의 변동성으로 잰다 · 검사 ci-market-reading-week-fixture, ci-data-pipeline-contract-check · 파일 scripts/ci-data-pipeline-contract-check.mjs, scripts/ci-market-reading-week-fixture.mjs, scripts/fixtures/market-analysis-week-20261115.json, scripts/lib/market-analysis-moves.mjs, scripts/lib/market-analysis-prompt.mjs, scripts/lib/market-analysis-validate.mjs
## P2504 - v60.18 - 프롬프트 칸 이름 '압력'이 본문에 새어 상승 수치에 하락 낱말이 붙음 · 교훈 프롬프트 구조 낱말은 게시 문장에 들어가지 않는다. 숫자에 붙은 방향어는 그 숫자의 부호와 같다 · 검사 ci-market-reading-week-fixture, ci-data-pipeline-contract-check · 파일 scripts/lib/market-analysis-validate.mjs, scripts/producer/market-narrative.mjs, scripts/lib/market-analysis-prompt.mjs, scripts/ci-data-pipeline-contract-check.mjs, scripts/ci-market-reading-week-fixture.mjs
## P2503 - v60.18 - 제공처 429 장애 동안 직전 검증 해석을 붙잡지 못하고 '자동 검증 실패' 문구로 지표만 보여 줌 · 교훈 제공처가 실패한 갱신은 이번 실행의 검증기가 여전히 통과시키는 12시간 이내 검증본을 내리지 않는다. 대체 문구는 실제 원인을 말한다 · 검사 ci-narrative-lifecycle-model-check, ci-market-reading-week-fixture · 파일 scripts/lib/market-analysis-validate.mjs, scripts/producer/market-narrative.mjs, scripts/ci-narrative-lifecycle-model-check.mjs, scripts/ci-market-reading-week-fixture.mjs, scripts/fixtures/market-analysis-week-20261115.json, architecture/qa-pipeline.json
## P2502 - v60.17 - AI 시황 문장이 한 줄에서 기간 등락률을 소수 둘째 자리와 첫째 자리로 섞어 표시함 · 교훈 한 줄 안의 기간 등락률은 같은 자릿수로 표시한다 · 검사 ci-runtime-contract-check · 파일 src/domain/content/percent-precision.js, src/data/server-market-analysis.js, scripts/ci-runtime-contract-check.mjs
## P2501 - v60.16 - 기준 등록표가 삭제된 함수를 구현으로 적고 있었다 · 교훈 같은 정의는 한 곳에서 계산한다 · 검사 ci-runtime-contract-check · 파일 js/aio-core.js, js/aio-tests.js, scripts/ci-runtime-contract-check.mjs
## P2500 - v60.16 - 주말에 이야기 언급이 '줄어듦'으로 읽혔다 · 교훈 같은 정의는 한 곳에서 계산한다 · 검사 ci-esm-core-unit-check · 파일 src/domain/narrative/narratives.js, src/domain/narrative/narrative-cards.js, scripts/ci-esm-core-unit-check.mjs
## P2499 - v60.16 - 기사 별칭 표와 AI 종목 뉴스 필터가 공통 종목명 규칙을 쓰지 않았다 · 교훈 같은 정의는 한 곳에서 계산한다 · 검사 ci-esm-core-unit-check · 파일 src/domain/news/article-tickers.js, src/domain/news/stories.js, src/domain/briefing/news-picks.js, src/app/chat-globals.js, js/aio-chat.js, js/aio-data.js
## P2498 - v60.16 - 시장 이야기의 CCC 약한 고리 판정이 고정 25bp 리터럴을 씀 · 교훈 문구는 판정 규칙의 기준선과 같은 비교를 말한다 · 검사 ci-esm-core-unit-check · 파일 src/domain/market/story/market-story.js, src/domain/briefing/credit-reading.js, src/domain/macro/macro-chapters.js, scripts/ci-esm-core-unit-check.mjs
## P2497 - v60.16 - 시장 이야기 금리 줄이 실질금리와 기대인플레가 상쇄된 주를 '큰 변화가 없습니다'로 읽음 · 교훈 문구는 판정 규칙의 기준선과 같은 비교를 말한다 · 검사 ci-esm-core-unit-check · 파일 src/domain/market/story/market-story.js, src/domain/macro/macro-chapters.js, scripts/ci-esm-core-unit-check.mjs
## P2496 - v60.16 - 통화정책·물가 축의 수준 판정 문장이 규칙의 기준선과 다른 말을 함 · 교훈 문구는 판정 규칙의 기준선과 같은 비교를 말한다 · 검사 ci-esm-core-unit-check · 파일 src/domain/macro/macro-read.js, scripts/ci-esm-core-unit-check.mjs
## P2495 - v60.16 - 헤드라인 논조가 비대칭이고 방향 단어를 못 읽었다 · 교훈 근거로 넘기는 값은 시점과 출처가 맞아야 한다 · 파일 [src/domain/news/scoring.js, src/domain/news/direction-words.js, scripts/ci-esm-core-unit-check.mjs, scripts/fixtures/expect/news-selection.expect.md
## P2494 - v60.16 - 차트 돌파가 스크리너와 달리 최근 교차를 요구하지 않음 · 교훈 문구와 판정은 한 규칙 상수와 실제 표본을 읽는다 · 파일 src/domain/rules/thresholds.js, src/domain/technical/definitions.js, scripts/ci-chart-scenarios-fixture.mjs
## P2493 - v60.16 - 가치 팩터 표시 필드가 정규화 단계에서 버려지고, 판정 다리와 다른 창의 문구·게이지가 표시됨 · 교훈 새 필드는 생산·정규화·소비 세 곳에 함께 넣고, 문구는 판정이 걸린 다리와 창을 말한다 · 검사 ci-domain-parity-check, ci-data-audit-contract-check, ci-chart-scenarios-fixture · 파일 src/data/normalize/screener.js, src/data/providers/screener.js, scripts/producer/screener.mjs, src/domain/briefing/credit-reading.js, src/domain/macro/macro-read.js, src/ui/components/fiscal-read.js
## P2492 - v60.16 - 시장 기울기 카드가 5단계 척도를 암시하지만 개수만 투표함 · 교훈 판정은 지금 충족된 조건만 말한다 · 파일 src/domain/market/regime/market-lean.js, src/ui/components/session-lean.js, scripts/ci-esm-core-unit-check.mjs, scripts/fixtures/expect/market-lean.expect.md
## P2491 - v60.16 - 한 주 금리 하락을 "금리가 주가를 받친다"로 읽음 · 교훈 판정은 지금 충족된 조건만 말한다 · 파일 src/domain/briefing/market-read.js, scripts/ci-regime-scenarios-fixture.mjs
## P2490 - v60.16 - 조정 중 반등을 "조정 전"으로 표시 · 교훈 판정은 지금 충족된 조건만 말한다 · 파일 src/domain/scenarios/correction-base-rates.js, src/ui/components/correction-base-rate.js, scripts/ci-esm-core-unit-check.mjs
## P2489 - v60.16 - 실업률만 올라도 고용 발표를 급랭으로 읽음 · 교훈 판정은 지금 충족된 조건만 말한다 · 파일 src/domain/macro/release-zones.js, src/domain/market/regime/macro-crossroads.js, scripts/ci-esm-core-unit-check.mjs
## P2488 - v60.16 - 같은 지표 개수가 다른 종합 라벨로 읽힘 · 교훈 판정은 지금 충족된 조건만 말한다 · 파일 src/domain/briefing/market-read.js, scripts/ci-regime-scenarios-fixture.mjs
## P2487 - v60.16 - 변동성 부담 판정이 하루 단위로 켜졌다 꺼짐 · 교훈 판정은 지금 충족된 조건만 말한다 · 파일 src/domain/briefing/market-read.js, src/domain/rules/thresholds.js, src/ui/pages/guide.js, scripts/ci-regime-scenarios-fixture.mjs
## P2486 - v60.16 - 금리 축이 한 주 급등을 읽지 못함 · 교훈 판정은 지금 충족된 조건만 말한다 · 파일 src/domain/briefing/market-read.js, src/domain/rules/thresholds.js, src/ui/pages/guide.js, scripts/ci-regime-scenarios-fixture.mjs
## P2485 - v60.16 - 검증 게이트 산출물이 증거 모델과 현행 모델의 차이를 기록하지 않음 · 교훈 밸류에이션 분자·분모는 같은 기준과 기간을 쓴다 · 파일 scripts/build-validation-gates.mjs, scripts/lib/factors.mjs
## P2484 - v60.16 - 전략 렌즈의 거래량 감소 판정이 빈 거래량을 0으로 세고 기준 평균에 최근 5일을 포함 · 교훈 밸류에이션 분자·분모는 같은 기준과 기간을 쓴다 · 파일 src/domain/technical/chart-strategies.js
## P2483 - v60.16 - 금융사 정의가 두 벌 — 리츠가 재무 읽기에서는 FCF를 받고 스크리너에서는 빠짐 · 교훈 밸류에이션 분자·분모는 같은 기준과 기간을 쓴다 · 파일 src/domain/fundamental/financial-kind.js, src/domain/fundamental/cash-metrics.js, src/domain/fundamental/fiscal-read.js, src/domain/fundamental/peer-read.js, src/domain/fundamental/analysis-read.js
## P2482 - v60.16 - 일회성 이익 표시가 계절·경기 분기와 적자 기업에도 붙음 · 교훈 밸류에이션 분자·분모는 같은 기준과 기간을 쓴다 · 파일 src/domain/fundamental/sec-valuation-basis.js
## P2481 - v60.16 - 가치 팩터가 자본잠식·TTM 적자 종목을 한 항만으로 채점 · 교훈 밸류에이션 분자·분모는 같은 기준과 기간을 쓴다 · 파일 src/domain/screener/factor-ranks.js, src/domain/fundamental/sec-row-fields.js, src/data/providers/screener.js
## P2480 - v60.16 - 보통주 귀속 TTM이 더 오래돼도 순이익 TTM보다 우선 · 교훈 밸류에이션 분자·분모는 같은 기준과 기간을 쓴다 · 파일 src/domain/fundamental/sec-earnings.js
## P2479 - v60.16 - 12·16주 회계 분기 기업은 TTM이 만들어지지 않음 · 교훈 밸류에이션 분자·분모는 같은 기준과 기간을 쓴다 · 파일 src/domain/fundamental/period.js, src/domain/fundamental/sec-earnings.js, src/domain/fundamental/sec-normalize.js, src/domain/fundamental/fiscal-read.js, scripts/ci-codex-structure-regression-fixture.mjs
## P2478 - v60.16 - 분기 PIT 행 16개 상한이 TTM 연결을 끊어 PER이 10개월 전 회계연도로 조용히 후퇴 · 교훈 밸류에이션 분자·분모는 같은 기준과 기간을 쓴다 · 검사 ci-data-audit-contract-check · 파일 src/domain/fundamental/sec-normalize.js, src/domain/fundamental/sec-valuation-basis.js, src/domain/fundamental/sec-row-fields.js, src/domain/fundamental/fiscal-read.js, src/data/providers/screener.js, scripts/ci-data-audit-contract-check.mjs
## P2477 - v60.16 - 채널 신호·뉴스 없음 점수·%p 단위 · 교훈 근거로 넘기는 값은 시점과 출처가 맞아야 한다 · 파일 [src/ai/context/channel-signals.js, src/domain/news/scoring.js, src/ai/response/publication.js, scripts/ci-data-pipeline-contract-check.mjs, scripts/ci-domain-parity-check.mjs, scripts/ci-ai-intelligence-contract-check.mjs
## P2476 - v60.16 - 홈 뉴스 가산이 서버에 없는 토픽 키를 쓰고 출처 등급을 두 번 더했다 · 교훈 근거로 넘기는 값은 시점과 출처가 맞아야 한다 · 파일 [src/domain/news/selection.js, scripts/fixtures/expect/news-selection.cases.mjs, scripts/fixtures/expect/news-selection.expect.md
## P2475 - v60.16 - 갱신 실패한 CPI가 AI 문맥에서 말없이 빠졌다 · 교훈 근거로 넘기는 값은 시점과 출처가 맞아야 한다 · 파일 [src/ai/context/macro-release-evidence.js, src/ai/context/chat-macro-lines.js, scripts/ci-esm-core-unit-check.mjs
## P2474 - v60.16 - 건설·시설 제목이 루머로, 일반 보도가 미확인으로 표시됐다 · 교훈 근거로 넘기는 값은 시점과 출처가 맞아야 한다 · 파일 [src/domain/news/report-verification.js, scripts/ci-codex-structure-regression-fixture.mjs
## P2473 - v60.16 - 섹터 표 'Macro Beta'가 측정값처럼 AI에 전달됐다 · 교훈 근거로 넘기는 값은 시점과 출처가 맞아야 한다 · 파일 [js/aio-core.js, js/aio-chat.js, js/aio-tests.js, js/aio-qa-audits.js
## P2472 - v60.16 - 종목 헤드라인 매처가 대소문자·한글 이름을 못 읽었다 · 교훈 근거로 넘기는 값은 시점과 출처가 맞아야 한다 · 파일 [src/domain/briefing/news-picks.js, src/ui/components/market-timeline.js, src/ui/pages/themes/detail.js, scripts/ci-esm-core-unit-check.mjs
## P2471 - v60.16 - 움직인 종목 옆 헤드라인이 다음 날 아침 기사를 골랐다 · 교훈 근거로 넘기는 값은 시점과 출처가 맞아야 한다 · 검사 ci-esm-core-unit-check · 파일 [src/domain/briefing/news-picks.js, src/domain/briefing/day-account.js, src/domain/news/direction-words.js, src/ui/components/market-timeline.js, src/ui/pages/themes/detail.js, scripts/ci-esm-core-unit-check.mjs
## P2470 - v60.16 - 평균 상관·회전율·백테스트 문구 불일치 · 교훈 비교하는 두 수치는 같은 통화·기간·기준을 쓴다 · 검사 ci-runtime-contract-check · 파일 src/domain/portfolio/exposure-panel.js, src/ui/components/portfolio-exposure.js, src/domain/portfolio/backtest.js, src/ui/panels/portfolio-trade-journal.js, scripts/ci-runtime-contract-check.mjs
## P2469 - v60.16 - 1년 미만 MWR 연율 표시 · 교훈 비교하는 두 수치는 같은 통화·기간·기준을 쓴다 · 검사 ci-review-integrity-unit-check · 파일 src/domain/portfolio/risk.js, js/aio-workspace.js, scripts/ci-review-integrity-unit-check.mjs
## P2468 - v60.16 - 백테스트 시작 비중·첫 해 계산 · 교훈 비교하는 두 수치는 같은 통화·기간·기준을 쓴다 · 검사 ci-esm-core-unit-check · 파일 src/domain/portfolio/backtest.js, scripts/ci-esm-core-unit-check.mjs
## P2467 - v60.16 - 체크리스트 분산 항목이 채권 유무로 판정 · 교훈 비교하는 두 수치는 같은 통화·기간·기준을 쓴다 · 검사 ci-esm-core-unit-check · 파일 src/ui/components/portfolio-checklist.js, src/ui/components/portfolio-read.js, src/domain/portfolio/concentration-bands.js
## P2466 - v60.16 - 기술 위험 점수가 12종목에서 잘리고 비중을 무시 · 교훈 비교하는 두 수치는 같은 통화·기간·기준을 쓴다 · 검사 ci-domain-parity-check · 파일 src/domain/portfolio/technical-risk.js, js/aio-workspace.js, scripts/ci-domain-parity-check.mjs
## P2465 - v60.16 - 한·미 혼합 계좌 위험 지표가 일간 종가 쌍으로 계산됨 · 교훈 비교하는 두 수치는 같은 통화·기간·기준을 쓴다 · 검사 ci-esm-core-unit-check, ci-runtime-contract-check · 파일 src/domain/portfolio/risk-readout.js, src/domain/portfolio/return-stats.js, src/ui/components/portfolio-risk-metrics.js, js/aio-workspace.js, scripts/ci-runtime-contract-check.mjs
## P2464 - v60.16 - 실시간 시세가 없으면 위험 추정 전체가 보류 · 교훈 비교하는 두 수치는 같은 통화·기간·기준을 쓴다 · 검사 ci-esm-core-unit-check · 파일 src/ui/panels/portfolio-risk-input.js, js/aio-workspace.js, src/ui/components/portfolio-risk-metrics.js, scripts/ci-esm-core-unit-check.mjs
## P2463 - v60.16 - 벤치마크 비교가 통화를 맞추지 않음 · 교훈 비교하는 두 수치는 같은 통화·기간·기준을 쓴다 · 검사 ci-portfolio-native-chart-check · 파일 src/domain/portfolio/benchmark-trend.js, src/ui/components/portfolio-value-trend.js, scripts/ci-portfolio-native-chart-check.mjs
## P2462 - v60.16 - 13F 옵션 신규 행이 주식 매수처럼 '신규 편입'으로 표시 · 교훈 같은 정의는 한 곳에서 계산한다 · 검사 ci-masters-contract-check · 파일 src/ui/pages/masters-views.js, scripts/ci-masters-contract-check.mjs
## P2461 - v60.16 - 포켓 피벗 조건이 미국 종목의 절반을 통과시킴 · 교훈 같은 정의는 한 곳에서 계산한다 · 검사 ci-esm-core-unit-check · 파일 src/domain/technical/follow-through.js, src/domain/screener/custom-conditions.js, scripts/ci-esm-core-unit-check.mjs
## P2460 - v60.16 - '돌파·거래 증가' 프리셋이 항상 0종목 · 교훈 같은 정의는 한 곳에서 계산한다 · 검사 ci-screener-workbench-contract · 파일 src/domain/screener/price-factors.js, src/domain/screener/screen-engine.js, src/data/contracts/screener.js, src/domain/screener/preset-lessons.js, scripts/ci-screener-workbench-contract.mjs
## P2459 - v60.16 - 베이스 번호가 받아온 기간 길이에 따라 달라짐 · 교훈 같은 정의는 한 곳에서 계산한다 · 검사 ci-esm-core-unit-check · 파일 src/domain/technical/follow-through.js, src/domain/screener/custom-conditions.js, src/domain/screener/row-presentation.js, src/data/providers/screener.js, src/data/normalize/screener.js
## P2458 - v60.16 - 52주 신고가·이동평균 거리가 배당 조정 종가로 계산됨 · 교훈 같은 정의는 한 곳에서 계산한다 · 검사 ci-esm-core-unit-check · 파일 src/domain/screener/price-factors.js, src/domain/screener/custom-conditions.js, scripts/ci-esm-core-unit-check.mjs
## P2457 - v60.16 - 13F CUSIP 변경이 '전량 제외'와 '신규 편입'으로 나뉨 · 교훈 같은 정의는 한 곳에서 계산한다 · 검사 ci-masters-contract-check · 파일 src/domain/masters/corporate-actions.js, scripts/build-masters-runtime-artifacts.mjs, src/ui/pages/masters-views.js, scripts/ci-masters-contract-check.mjs
## P2456 - v60.16 - 13F 주식 분할이 '증가'로 표시됨 · 교훈 같은 정의는 한 곳에서 계산한다 · 검사 ci-masters-contract-check · 파일 src/domain/masters/corporate-actions.js, src/domain/masters/holdings-format.js, scripts/build-masters-runtime-artifacts.mjs, scripts/ci-masters-contract-check.mjs
## P2455 - v60.16 - 가격대 반응 횟수에 구간을 뚫고 지나간 봉이 포함 · 교훈 문구와 판정은 한 규칙 상수와 실제 표본을 읽는다 · 파일 src/domain/technical/price-levels.js, scripts/ci-esm-core-unit-check.mjs
## P2454 - v60.16 - 유사 사례 중앙값이 짝수 표본에서 아래쪽 값 · 교훈 문구와 판정은 한 규칙 상수와 실제 표본을 읽는다 · 파일 src/domain/scenarios/analogs.js, src/domain/market/sentiment/market-temperature.js
## P2453 - v60.16 - 차트 분석 거래량 배수의 분모에 당일 포함 · 교훈 문구와 판정은 한 규칙 상수와 실제 표본을 읽는다 · 파일 src/domain/technical/chart-analysis.js, scripts/ci-chart-scenarios-fixture.mjs
## P2452 - v60.16 - 테마 단계 성과가 상대 판정인데 절대 수익률로 채점 · 교훈 문구와 판정은 한 규칙 상수와 실제 표본을 읽는다 · 파일 src/domain/scenarios/analogs.js, src/domain/scenarios/theme-playbook.js, scripts/ci-scenario-guidance-fixture.mjs
## P2451 - v60.16 - 실적 종목이 지수를 '이끌었습니다'라는 근거 없는 귀속 · 교훈 문구와 판정은 한 규칙 상수와 실제 표본을 읽는다 · 파일 src/domain/market/story/market-story.js, scripts/ci-esm-core-unit-check.mjs
## P2450 - v60.16 - 브리핑 이야기가 마감 뒤 올라온 무관한 보도를 움직임의 근거로 붙임 · 교훈 문구와 판정은 한 규칙 상수와 실제 표본을 읽는다 · 파일 src/domain/briefing/day-account.js, scripts/ci-esm-core-unit-check.mjs
## P2449 - v60.16 - 뉴스 출처 가점이 네 번 겹침 · 교훈 문구와 판정은 한 규칙 상수와 실제 표본을 읽는다 · 파일 src/domain/news/selection.js, scripts/fixtures/expect/news-selection.expect.md
## P2448 - v60.16 - 실질금리·기대인플레 분해가 10년물 시세와 다른 구간인데 같은 5일로 표기 · 교훈 문구와 판정은 한 규칙 상수와 실제 표본을 읽는다 · 파일 src/domain/briefing/market-read.js, scripts/ci-esm-core-unit-check.mjs
## P2447 - v60.16 - 시장 이야기 신용 문장이 판정과 다른 창의 숫자를 인용 · 교훈 문구와 판정은 한 규칙 상수와 실제 표본을 읽는다 · 파일 src/domain/market/story/market-story.js, scripts/ci-esm-core-unit-check.mjs
## P2446 - v60.16 - 폭 '좁다/넓다' 기준이 화면마다 다름 · 교훈 문구와 판정은 한 규칙 상수와 실제 표본을 읽는다 · 파일 src/domain/technical/market-charts.js, src/domain/market/regime/cross-readings.js, scripts/ci-esm-core-unit-check.mjs
## P2445 - v60.16 - 한국 참여도에서 코스닥 종목을 섞은 중앙값을 KOSPI와 비교 · 교훈 문구와 판정은 한 규칙 상수와 실제 표본을 읽는다 · 파일 src/domain/market/korea/korea-participation.js, scripts/ci-korea-participation-fixture.mjs
## P2444 - v60.16 - fiscalsteep 갈림길의 가격 반영이 조건과 같은 수 · 교훈 문구와 판정은 한 규칙 상수와 실제 표본을 읽는다 · 파일 src/domain/market/regime/macro-crossroads.js, scripts/ci-scenario-guidance-fixture.mjs
## P2443 - v60.16 - 시장 기울기에서 지수 온도가 두 표로 계산됨 · 교훈 문구와 판정은 한 규칙 상수와 실제 표본을 읽는다 · 파일 src/domain/market/regime/market-lean.js, scripts/ci-esm-core-unit-check.mjs
## P2442 - v60.16 - 심리 합성 요소가 '1년 백분위'라고 쓰지만 실제 표본은 166~241거래일 · 교훈 문구와 판정은 한 규칙 상수와 실제 표본을 읽는다 · 파일 src/domain/market/sentiment/composite-fear-greed.js, src/domain/briefing/market-read.js, scripts/ci-esm-core-unit-check.mjs
## P2441 - v60.16 - 주식 수가 10-K 표지 기준으로 오래됨 · 교훈 밸류에이션 분자·분모는 같은 기준과 기간을 쓴다 · 검사 ci-data-audit, ci-data-pipeline · 파일 src/domain/fundamental/sec-normalize.js, scripts/ci-data-audit-contract-check.mjs, scripts/ci-data-pipeline-contract-check.mjs
## P2440 - v60.16 - 재고·매출채권 증가 판정이 계절성을 무시 · 교훈 밸류에이션 분자·분모는 같은 기준과 기간을 쓴다 · 검사 ci-data-audit · 파일 src/domain/fundamental/quarter-read.js, scripts/ci-data-audit-contract-check.mjs
## P2439 - v60.16 - P/B 분모가 회계연도 말 자본이고 우선주 포함 · 교훈 밸류에이션 분자·분모는 같은 기준과 기간을 쓴다 · 검사 ci-data-audit · 파일 src/domain/fundamental/sec-valuation-basis.js, src/domain/fundamental/sec-normalize.js, src/domain/fundamental/sec-row-fields.js, scripts/producer/screener.mjs, scripts/ci-data-audit-contract-check.mjs
## P2438 - v60.16 - 매출 개념이 기간마다 달라 성장률이 왜곡됨 · 교훈 밸류에이션 분자·분모는 같은 기준과 기간을 쓴다 · 검사 ci-data-audit · 파일 src/domain/fundamental/sec-report.js, scripts/ci-data-audit-contract-check.mjs
## P2437 - v60.16 - 보험사를 대출 금융사로 읽음 · 교훈 밸류에이션 분자·분모는 같은 기준과 기간을 쓴다 · 검사 ci-data-audit · 파일 src/domain/fundamental/fiscal-read.js, src/domain/fundamental/analysis-read.js, src/domain/fundamental/peer-read.js, src/domain/entity/company-analysis.js, scripts/ci-data-audit-contract-check.mjs
## P2436 - v60.16 - 총부채가 비유동 장기부채만 읽음 · 교훈 밸류에이션 분자·분모는 같은 기준과 기간을 쓴다 · 검사 ci-data-audit, ci-data-pipeline · 파일 src/domain/fundamental/sec-earnings.js, src/domain/fundamental/sec-normalize.js, scripts/ci-data-audit-contract-check.mjs, scripts/ci-data-pipeline-contract-check.mjs
## P2435 - v60.16 - TTM 순이익의 일회성 이익이 P/E를 낮춰 보이게 함 · 교훈 밸류에이션 분자·분모는 같은 기준과 기간을 쓴다 · 검사 ci-data-audit-contract-check · 파일 src/domain/fundamental/sec-valuation-basis.js, src/domain/fundamental/sec-normalize.js, src/domain/fundamental/sec-row-fields.js, src/domain/fundamental/sec-report.js, src/domain/fundamental/fiscal-read.js, scripts/fetch-sec-fundamentals.mjs
## P2434 - v60.16 - 점수 백테스트 기록에 비거래일 행이 남음 — 작성기 세션 규칙과 게이트 · 교훈 검증 산출물은 실제로 계산한 것만 충족으로 적는다 · 검사 ci-research-model-contract-check · 파일 scripts/backtest-trading-score.mjs, scripts/ci-research-model-contract-check.mjs, scripts/fixtures/pipeline-semantics/screener.mjs
## P2433 - v60.16 - 팩터 백테스트 IC가 미국·한국 행을 한 상관으로 합산 · 교훈 검증 산출물은 실제로 계산한 것만 충족으로 적는다 · 검사 ci-research-validation-check · 파일 scripts/lib/factors.mjs, scripts/producer/screener.mjs, src/ui/components/screener-validation.js, scripts/ci-research-validation-check.mjs
## P2432 - v60.16 - 점수 재구성에 HYG 가격 신용 대리와 결측 중립 기본값이 들어감 (R343) · 원칙 R343 · 교훈 검증 산출물은 실제로 계산한 것만 충족으로 적는다 · 검사 ci-research-model-contract-check · 파일 scripts/backtest-trading-score.mjs, scripts/backtest-trading-score-longrun.mjs, scripts/fixtures/pipeline-semantics/screener.mjs, scripts/fixtures/pipeline-semantics/research-scripts.mjs, scripts/ci-research-model-contract-check.mjs
## P2431 - v60.16 - 겹치는 선행 구간에 행 수 기준 신뢰구간·표본 충분 판정을 씀 (R1247) · 교훈 검증 산출물은 실제로 계산한 것만 충족으로 적는다 · 검사 ci-research-validation-check, ci-research-model-contract-check · 파일 scripts/lib/rank-statistics.mjs, scripts/backtest-trading-score-longrun.mjs, scripts/backtest-trading-score.mjs, scripts/ci-research-validation-check.mjs, scripts/ci-research-model-contract-check.mjs
## P2430 - v60.16 - 검증 게이트의 회전율·거래비용 판정이 백테스트가 쓰지 않는 필드를 읽음 · 교훈 검증 산출물은 실제로 계산한 것만 충족으로 적는다 · 검사 ci-data-audit-contract-check · 파일 scripts/build-validation-gates.mjs, scripts/backtest-factors-longrun.mjs, architecture/validation-gate-criteria.js, scripts/ci-data-audit-contract-check.mjs, scripts/ci-research-model-contract-check.mjs, scripts/ci-screener-workbench-contract.mjs
## P2429 - v60.16 - CCC 꼬리 판정이 CCC 자체 변동폭과 무관한 고정 +50bp · 교훈 문장은 계산한 수치와 같은 방향·크기를 말한다 · 검사 ci-esm-core-unit-check · 파일 src/domain/macro/macro-chapters.js, scripts/ci-esm-core-unit-check.mjs
## P2428 - v60.16 - 금 해석이 방향만 보고 폭을 보지 않음 · 교훈 문장은 계산한 수치와 같은 방향·크기를 말한다 · 검사 ci-esm-core-unit-check · 파일 src/domain/macro/macro-chapters.js, scripts/ci-esm-core-unit-check.mjs
## P2427 - v60.16 - 고용 발표 구간 기준(5만·7.5만·20만)이 규칙 표 밖 리터럴로 중복 · 교훈 문장은 계산한 수치와 같은 방향·크기를 말한다 · 검사 ci-esm-core-unit-check · 파일 src/domain/rules/thresholds.js, src/domain/macro/release-zones.js, scripts/ci-esm-core-unit-check.mjs
## P2426 - v60.16 - 10년 금리가 조용하면 서로 상쇄한 실질금리·기대인플레 움직임이 '큰 변화 없음'으로 가려짐 · 교훈 문장은 계산한 수치와 같은 방향·크기를 말한다 · 검사 ci-esm-core-unit-check · 파일 src/domain/macro/macro-chapters.js, scripts/ci-esm-core-unit-check.mjs
## P2425 - v60.16 - 근원 CPI 전년 대비가 12개월 전 발표가 없는 달에 사라져 물가 방향이 PCE만으로 판정됨 · 교훈 문장은 계산한 수치와 같은 방향·크기를 말한다 · 검사 ci-esm-core-unit-check · 파일 src/domain/macro/macro-read.js, src/domain/macro/macro-signals.js, src/domain/macro/macro-chapters.js, scripts/ci-esm-core-unit-check.mjs
## P2424 - v60.16 - 원화 분해가 반대 부호의 달러 몫과 원화 고유 몫을 '함께 움직였다'고 읽음 · 교훈 문장은 계산한 수치와 같은 방향·크기를 말한다 · 검사 ci-esm-core-unit-check · 파일 src/domain/macro/krw-decomposition.js, scripts/ci-esm-core-unit-check.mjs
## P2423 - v60.15 - 화면 문구가 실제 규칙과 다른 숫자·기준을 말함 · 교훈 화면 숫자는 규칙 상수에서 읽는다 · 파일 src/domain/technical/chart-strategies.js, src/domain/macro/treasury-auctions.js, scripts/lib/factors.mjs
## P2422 - v60.15 - 일회성 이익이 낀 직전 4개 분기 합과 예상 EPS의 비교가 -30% 기준 바로 위(-29.4%)에서 그대로 표시 · 교훈 같은 기준이 아닌 두 값은 비교하지 않는다 · 검사 ci-data-pipeline-contract-check · 파일 src/domain/fundamental/consensus-read.js
## P2421 - v60.15 - 30주선이 4주 1% 미만으로 꾸준히 오르는 완만한 상승이 3단계(천장 형성)로 표시 · 교훈 판정 이름은 정의와 같아야 한다 · 검사 ci-chart-scenarios-fixture · 파일 src/domain/technical/definitions.js, scripts/ci-chart-scenarios-fixture.mjs
## P2420 - v60.15 - 신용 경색 시나리오의 수준 조건이 350bp(양호 경계)였고, 변동성 충격은 조건에 쓴 VIX 비율을 '시장 가격도 같은 방향'으로 다시 셈 · 교훈 한 관측은 한 번만 근거로 센다 · 검사 ci-scenario-guidance-fixture · 파일 src/domain/market/regime/macro-crossroads.js
## P2419 - v60.15 - 하이일드 5거래일 변화가 매크로 카드(-12bp)와 시장 상태(-28bp)에서 다르게 표시 · 교훈 한 사실 한 소유자(데이터 일관성) · 검사 ci-scenario-guidance-fixture · 파일 src/domain/macro/macro-read.js
## P2418 - v60.15 - 주도주 이탈이 유지(held) 상태로만 남아 있어도 추세 축을 덮어쓰고, 금리·주가 교차 문장이 5일 반등을 '견딘다'로 읽음 · 교훈 판정은 지금 충족된 조건만 말한다 · 검사 ci-scenario-guidance-fixture, ci-esm-core-unit-check · 파일 src/domain/briefing/market-read.js
## P2417 - v60.14 - 뒤처진 빠른 시세가 더 새 스냅샷을 이김, 첫 화면 판정에 나이 확인 없음, 기록 재적재가 이전 주기 사본을 읽음 · 교훈 더 새 자료가 있으면 그것을 쓴다 — 묵은 사본은 조용히 이기지 않는다 · 검사 ci-codex-structure-regression-fixture · 파일 src/data/market-snapshot-loader.js, index.html, js/aio-data.js
## P2416 - v60.14 - 주도주 문장이 오른 수치를 이탈 이유로 말함, 한국 비교가 뒤에 열린 미국장을 직전이라 함 · 교훈 문장은 찍힌 수치와 같은 방향을 말한다 (plan 019) · 검사 ci-scenario-guidance-fixture, ci-regime-scenarios-fixture · 파일 src/domain/briefing/market-read.js
## P2415 - v60.14 - 연준 일정 자동 수집이 내년 칸 형식 때문에 올해 일정까지 내려감 · 교훈 한 부분의 미정이 확정된 부분을 화면에서 내리면 안 된다 · 검사 ci-data-pipeline-contract-check, ci-artifact-semantics-check · 파일 scripts/lib/official-calendars.mjs, scripts/ci-data-pipeline-contract-check.mjs, scripts/ci-artifact-semantics-check.mjs
## P2414 - v60.14 - 운영 알림이 매번 물러남, 감시·스크리너가 GitHub 예약에만 의존 · 교훈 자동화는 스스로 회복해야 한다 — 감시가 장애와 함께 조용해지면 안 된다 · 검사 ci-data-plane-contract-check · 파일 .github/workflows/operations-alert.yml, worker/data-plane.js, .github/workflows/refresh-screener.yml, scripts/ci-data-plane-contract-check.mjs
## P2413 - v60.14 - 데이터 커밋이 생산자 게이트를 통과한 뒤 CI에서 거부되어 배포가 멈춤 · 교훈 생산자 게이트와 CI 게이트는 같은 집합이어야 한다 (failure-ledger: 원인 클래스를 게이트로 닫는다) · 검사 ci-qa-pipeline-contract-check · 파일 scripts/qa-runner.mjs, architecture/qa-pipeline.json, .github/workflows/refresh-data.yml, .github/workflows/refresh-screener.yml, scripts/ci-qa-pipeline-contract-check.mjs
## P2412 - v60.13 - 합성 자료의 날짜·정밀도: 한국 테마 기록 하루 밀림, 백테스트 기록 중복·잔존, 1달러 미만 종목 수익률 양자화, 짝수 중앙값 · 교훈 기록의 날짜는 그 값이 속한 거래일이다 · 검사 ci-esm-core-unit-check · 파일 scripts/build-scenario-state.mjs, scripts/producer/screener.mjs, scripts/backtest-trading-score.mjs, src/domain/screener/price-factors.js, src/domain/market/day/facts.js
## P2411 - v60.13 - 감시 워크플로 오탐: 응답하는 연준 피드를 죽은 피드로, 재고정 checkout 충돌, 확장 검증기의 조건부 열, 거래소 달력 연간 점검 · 교훈 게이트는 대상이 실제로 고장 났을 때만 실패한다 (실패 원장 우선) · 검사 ci-codex-structure-regression-fixture · 파일 scripts/lib/news-selection.mjs, .github/workflows/watchdog-browser.yml, .github/workflows/exchange-calendar-review.yml, scripts/lib/screener-extended-validate.mjs, src/domain/screener/price-factors.js, scripts/validate-screener-artifact.mjs
## P2410 - v60.13 - 공유 자료 재적재가 CDN의 이전 주기 사본을 받아 최신으로 취급 · 교훈 한 화면의 자료는 같은 주기에서 온다 · 검사 ci-codex-structure-regression-fixture · 파일 src/data/shared-artifacts.js
## P2409 - v60.13 - 원천 실패가 정상처럼 기록됨: 국채 곡선 전월 자료, 상장 목록 CIK 전부 비움 · 교훈 부분 실패는 마지막 정상 값을 지우거나 성공으로 표기하지 않는다 (P2143 계열) · 파일 scripts/lib/macro-sources.mjs, scripts/build-us-listings.mjs
## P2408 - v60.13 - history: 보류 세션 복구 목록에서 sox·skew·vix3m·vvix·move 빠짐, 묵은 Fear & Greed와 이전 스냅샷의 세션 표기 · 교훈 손으로 관리하는 병렬 목록 금지 — 정본에서 파생 · 검사 ci-codex-structure-regression-fixture · 파일 scripts/producer/history.mjs
## P2407 - v60.13 - 종가 읽기 두 벌: 휴장일이 0% 거래일로, 주말 사본이 금요일 종가를 덮음 · 교훈 같은 수치는 한 계산기에서 읽는다 (AGENTS 단일 출처) · 검사 ci-codex-structure-regression-fixture · 파일 src/domain/market/indices/index-levels.js
## P2406 - v60.13 - 판정 문장·입력이 수치와 어긋남: 하이일드 주간 변화 두 정의, 실질금리 분해 버림, 유가·달러·금리 문장, 이야기 카드 표시 · 교훈 문장은 찍힌 수치와 같은 방향을 말한다 (plan 019) · 검사 ci-codex-structure-regression-fixture · 파일 src/domain/briefing/market-read.js, src/domain/narrative/narrative-cards.js, src/domain/market/regime/macro-crossroads.js, src/domain/macro/krw-decomposition.js
## P2405 - v60.07 - 0으로 반올림되는 값에 부호와 등락 색이 붙음 · 교훈 화면 방향은 찍힌 값을 따른다 (plan 019) — 부호·색의 소유자는 shared/number.js 하나 · 검사 ci-esm-core-unit-check · 파일 src/domain/shared/number.js, src/ui/pages/portfolio.js, src/ui/pages/entity.js, src/ui/components/portfolio-watchlist.js, src/ui/components/sentiment-board.js, src/ui/components/macro-chapters.js
## P2404 - v60.07 - 한국 참여도 문장에 '+0.0%'가 찍힘 · 교훈 화면 방향은 찍힌 값을 따른다 (plan 019) — 부호 표기의 소유자는 signedText 하나 · 파일 src/domain/market/korea/korea-participation.js
## P2403 - v60.06 - 레이어 스택: 팝오버 재등록 누수와 모달 위 창의 inert · 교훈 한 동작의 소유자는 하나 (C 색인: 단일 소유자) — 소유자를 만들 때 그 위에 겹치는 경우를 모두 열거하지 않았다 · 검사 ci-esm-core-unit-check · 파일 src/ui/behaviors/layers.js, src/ui/components/popover.js, src/ui/components/term-marks.js, src/ui/navigation/command-search.js
## P2402 - v60.05 - 입력창에서 취소 버튼에 Enter를 누르면 값이 저장됨 · 교훈 키 처리는 그 컨트롤 범위에서만 (C 색인: 단일 소유자) · 파일 js/aio-workspace.js
## P2401 - v60.05 - Escape 한 번에 겹친 레이어가 함께 닫힘 · 교훈 한 동작의 소유자는 하나 (C 색인: 단일 소유자) · 검사 ci-esm-core-unit-check · 파일 src/ui/behaviors/layers.js, src/ui/navigation/screen-shortcuts.js, src/ui/components/responsive-shell.js, js/aio-workspace.js, js/aio-core.js
## P2400 - v60.04 - a live comparison answer keeps the figures it copied from its material and loses its false 'no current figures' header · 교훈 Owner decision 2026-11-12: a current figure is checked against what the model was given, not deleted for being a figure. · 검사 ci-ai-intelligence-contract-check · 파일 src/ai/response/publication.js, src/ui/components/ai-answer-visuals.js, scripts/ci-ai-intelligence-contract-check.mjs
## P2399 - v60.03 - a refused chat request is retried without tools only when the refusal is about the tools · 교훈 One question is one paid request unless a retry can change the outcome. · 검사 ci-ai-chat-reliability-contract-check, ci-screener-ai-conditions-browser-check · 파일 src/ai/tools/loop.js, js/aio-chat.js, js/aio-tests.js, scripts/ci-ai-chat-reliability-contract-check.mjs
## P2398 - v60.03 - v60.02 a universe review dated a day ahead of the reader's clock no longer empties the screener · 교훈 A review date is not a market observation; clock skew must not remove content (P1542 class). · 검사 ci-screener-extended-browser-check · 파일 src/data/contracts/screener.js, src/data/providers/screener.js, js/aio-data.js, public-data/screener-universe.json
## P2397 - v60.02 - BLS 빈 각주 객체 [{}] 때문에 모든 시계열이 'footnote-present'로 표시됨 · 교훈 원천이 말하지 않은 상태를 만들어 내지 않는다(없는 값은 없음으로). · 검사 ci-data-pipeline-contract-check · 파일 scripts/lib/macro-sources.mjs, scripts/ci-data-pipeline-contract-check.mjs
## P2396 - v60.02 - 종목 이름 등록부의 근거 없는 두 항목(352700.KQ 'HPSP', 413640.KQ 'Hyundai Mobis Test/NEXTIN') 삭제 · 교훈 티커 추정 금지 — 등록부의 이름은 저장소 데이터가 뒷받침해야 한다. · 파일 js/aio-core.js
## P2395 - v60.02 - a chat figure is supported only for the subject it was given for · 교훈 No invented numbers: a real number attached to the wrong subject is an invented claim. · 검사 ci-ai-intelligence-contract-check · 파일 src/ai/response/publication.js, src/ai/response/request-pipeline.js, js/aio-chat.js, scripts/ci-ai-intelligence-contract-check.mjs, scripts/fixtures/answer-subject-blocks.mjs, scripts/fixtures/pipeline-semantics/ai.mjs
## P2394 - v60.01 - a figure from the data the chat model was given stays in the sentence that uses it · 교훈 Owner decision 2026-11-12: a current figure is checked against what the model was given, not deleted because it is a figure. · 검사 ci-ai-intelligence-contract-check · 파일 src/ai/response/publication.js, src/ai/response/request-pipeline.js, js/aio-chat.js, src/app/chat-globals.js, scripts/ci-ai-intelligence-contract-check.mjs
## P2393 - v59.99 - the screener no longer empties 31 days after a universe review · 교훈 P1542: a lapsed review window is shown honestly and never removes the product's content. · 검사 ci-screener-workbench-contract · 파일 src/data/contracts/screener.js, scripts/ci-screener-workbench-contract.mjs, scripts/fixtures/chat-prompt-assembly.mjs
## P2392 - v59.99 - the screener-universe mirror no longer changes with the calendar · 교훈 A generated file compared in a gate must be a pure function of its sources (P1542 class: a lapsed review window is shown, never a deploy stop). · 검사 ci-data-pipeline-contract-check · 파일 scripts/sync-screener-universe.mjs, src/data/providers/screener.js, scripts/lib/factors.mjs, public-data/screener-universe.json, scripts/ci-data-pipeline-contract-check.mjs
## P2391 - v59.99 - the market reading is no longer blocked by a quoted likelihood, an approached rate level, 안정 on a neutral axis or a burden the sentence says is absent · 교훈 A deterministic gate must block wrong claims, not correct sentences (P2164 class). · 검사 ci-scenario-guidance-fixture, ci-codex-structure-regression-fixture · 파일 scripts/lib/market-analysis-validate.mjs, src/domain/briefing/evidence-text.js, scripts/ci-scenario-guidance-fixture.mjs, scripts/ci-codex-structure-regression-fixture.mjs, .github/workflows/ai-effort-experiment.yml
## P2390 - v59.99 - the chat evidence filter deleted a current sentence even when its number was the injected one · 원칙 C16, R687 · 교훈 C16 / R687: a current figure must exist in the evidence the model was given; one that does exist is not an unbound claim. · 검사 ci-ai-intelligence-contract-check · 파일 src/ai/response/publication.js, src/ai/response/request-pipeline.js, scripts/ci-ai-intelligence-contract-check.mjs
## P2389 - v59.99 - an answer that carried no web citations was announced as a searched answer · 교훈 A user-facing line states only what happened (no invented facts about the answer's evidence). · 검사 ci-ai-intelligence-contract-check · 파일 js/aio-chat.js, src/ai/research/native-search.js, src/app/compatibility-globals.js, src/ai/context/reference-budget.js, scripts/ci-ai-intelligence-contract-check.mjs, scripts/fixtures/chat-prompt-assembly.mjs
## P2388 - v59.99 - the chat evidence filter deleted dated history and fixed definitions as unbound current figures · 원칙 C16, R687 · 교훈 C16 / R687: only a number presented as a current observation must be bound to injected evidence; history and definitions are not current figures. · 검사 ci-ai-intelligence-contract-check · 파일 src/ai/response/publication.js, scripts/ci-ai-intelligence-contract-check.mjs
## P2387 - v59.98 - BLS reported its four CPI series as failed every refresh after the October 2026 CPI release · 교훈 One source-gap rule per observation family: the FRED and BLS paths read the same CPI months and must classify a never-published comparator month the… · 검사 ci-data-pipeline-contract-check · 파일 scripts/lib/macro-sources.mjs, scripts/ci-data-pipeline-contract-check.mjs
## P2386 - v59.98 - Three more surfaces take their up/down colour from the printed value · 교훈 Direction follows the printed value (plan 025 rule, directionOf/signedText). · 검사 ci-esm-core-unit-check · 파일 src/ui/pages/screener/model.js, src/ui/pages/themes/sectors.js, src/ui/components/portfolio-backtest-lab.js, scripts/ci-esm-core-unit-check.mjs
## P2385 - v59.98 - '부도덕', '상향식' and '하향식' no longer count as stance keyword hits · 교훈 A keyword hit is the word itself, not a longer word that contains it. · 검사 ci-esm-core-unit-check · 파일 src/domain/news/keyword-match.js, scripts/ci-esm-core-unit-check.mjs
## P2384 - v59.98 - A published FOMC brief with a non-Korean headline is repaired · 교훈 Korean UI: a stored headline meets the same gate as a new one. · 검사 ci-event-briefs-check · 파일 scripts/fetch-event-briefs.mjs, scripts/ci-event-briefs-check.mjs
## P2383 - v59.98 - The AI action gate keeps advice to tidy a watchlist of 종목 · 교훈 The directive gate replaces trade instructions, not ordinary guidance close to their wording. · 검사 ci-ai-intelligence-contract-check · 파일 src/ai/response/request-pipeline.js, scripts/ci-ai-intelligence-contract-check.mjs
## P2382 - v59.98 - The 시장 상태 story and the rates axis quote one 10-year 5-session change when the 10-year lags · 교훈 One metric, one window, one number on every screen. · 검사 ci-esm-core-unit-check · 파일 src/domain/market/story/market-story.js, scripts/ci-esm-core-unit-check.mjs
## P2381 - v59.98 - An all-capital ticker in an AI question no longer also resolves to another issuer · 교훈 No ticker guessing: one rule for reading a typed word as a ticker or a name. · 검사 ci-codex-structure-regression-fixture · 파일 src/domain/instruments/resolve-name.js, src/ai/entity/resolver.js, scripts/ci-codex-structure-regression-fixture.mjs
## P2380 - v59.97 - an issuer with no annual SEC facts yet was never retried after its first 10-K · 교훈 A terminal state must name the event that ends it; 'unsupported' for a not-yet-annual filer is a waiting state, not a permanent one. · 검사 ci-fiscal-quality-fixture · 파일 scripts/fetch-sec-fundamentals.mjs, scripts/ci-fiscal-quality-fixture.mjs
## P2379 - v59.97 - a model FOMC headline in English could be stored and block every later release at preflight · 교훈 A producer owns the rule its blocking gate checks: an artifact the gate would reject is never written. · 검사 ci-event-briefs-check · 파일 src/domain/briefing/event-briefs.js, scripts/fetch-event-briefs.mjs, scripts/ci-event-briefs-check.mjs
## P2378 - v59.97 - a lapsed static review window no longer stops every data release · 교훈 P1542: a data problem is shown honestly on screen and must not stop shipping. · 파일 scripts/ci-static-db-expiry-check.mjs
## P2377 - v59.97 - six-doc coverage gate checks 13F counts for consistency instead of pinning one quarter's numbers · 교훈 A gate on the publish path must not fail a correct product because the calendar moved (owner P1542: a data problem is shown honestly and does not sto… · 파일 scripts/ci-six-doc-coverage-check.mjs
## P2376 - v59.97 - crash-replay reads its fixed 2026 windows from a frozen closes fixture, not the rolling history · 교훈 A gate on the publish path must not fail a correct product because the calendar moved. · 파일 scripts/ci-crash-replay-check.mjs, architecture/fixtures/crash-replay-2026-closes.json
## P2375 - v59.97 - metric-consistency gate failed when the 시장 상태 axis correctly withheld a stale HY or 10-year input, and its 11/6 replay rode on live rows · 교훈 A gate that judges today's data needs the inputs the product passes, a fixture for each state of the fact, and a printed skip when the product itself… · 검사 ci-metric-consistency-check · 파일 scripts/ci-metric-consistency-check.mjs, architecture/fixtures/market-close-2026-11-06.json
## P2374 - v59.97 - refresh integrity gate refused every key-present partial FRED cycle that the producer had labelled as last-known-good · 교훈 P1189 (a partial-failure FRED cycle is meant to publish under an explicit LKG label); P1085 (one provider outage must not look like a total pipeline… · 검사 ci-data-pipeline-contract-check · 파일 scripts/ci-refresh-artifact-integrity-check.mjs, scripts/ci-data-pipeline-contract-check.mjs
## P2373 - v59.97 - the current-number check reads normalised text and spelled units and currency codes · 교훈 A current number that is not bound to evidence is not published (P1519/P1740 numeric-evidence publication policy). · 검사 ci-ai-intelligence-contract-check · 파일 src/ai/response/publication.js, scripts/ci-ai-intelligence-contract-check.mjs
## P2372 - v59.97 - the AI action gate catches nominalised, sized, colloquial, two-sentence and emphasised trade instructions · 교훈 No trade instructions: the app never tells the reader to buy or sell, at what price or size (AGENTS product rule; P1539 action gate). · 검사 ci-ai-intelligence-contract-check · 파일 src/ai/response/request-pipeline.js, scripts/ci-ai-intelligence-contract-check.mjs
## P2371 - v59.97 - a saved conversation turn without an answer no longer breaks saving · 교훈 A bad stored record must not stop the answer flow. · 검사 ci-ai-intelligence-contract-check · 파일 src/ai/session/chat-sessions.js, scripts/ci-ai-intelligence-contract-check.mjs
## P2370 - v59.97 - stopping an AI answer removes the 분석 중 bubble and the streaming caret · 교훈 A cancelled request leaves no pending animation on screen. · 검사 ci-ai-chat-reliability-contract-check, ci-chat-ui-state-browser-check · 파일 js/aio-chat.js, scripts/ci-ai-chat-reliability-contract-check.mjs, scripts/ci-chat-ui-state-browser-check.mjs
## P2369 - v59.97 - a long AI conversation keeps its evidence contract and action policy when the request is trimmed · 교훈 User-protection policy must reach the model on every AI answer; a size budget may drop reference data or old turns, never the policy. · 검사 ci-ai-chat-reliability-contract-check · 파일 js/aio-chat.js, scripts/ci-ai-chat-reliability-contract-check.mjs
## P2368 - v59.97 - A typed all-capital ticker is never rewritten to another issuer through a display name · 교훈 No ticker guessing: a ticker-shaped input is never rewritten to another issuer. · 검사 ci-esm-core-unit-check · 파일 src/domain/instruments/resolve-name.js, scripts/ci-esm-core-unit-check.mjs
## P2367 - v59.97 - The news bear keyword '위기' no longer matches inside '분위기' · 교훈 One keyword rule for every news list must not produce false matches inside unrelated words. · 검사 ci-esm-core-unit-check · 파일 src/domain/news/keyword-match.js, scripts/ci-esm-core-unit-check.mjs
## P2366 - v59.97 - 스크리너 순위의 과거 성과가 0.00%p로 찍히는 차이에 '앞섰습니다'와 양호 톤을 붙였다 · 원칙 R2 · 교훈 색과 단어는 찍힌 부호를 따른다(directionOf, v58.80 R2-27). · 검사 ci-esm-core-unit-check · 파일 src/domain/screener/screener-read.js, scripts/ci-esm-core-unit-check.mjs
## P2365 - v59.97 - 포트폴리오 '지금 구성 vs S&P 500' 추세 차트가 원화 기준 계좌의 미국 종목 수익률에서 환율 변화를 빼고 그렸다 · 교훈 통화를 가정하지 않는다 / 한 수치는 기준을 밝힌다 — 같은 화면의 두 수익률이 서로 다른 통화 기준으로 계산됐다. · 검사 ci-portfolio-native-chart-check · 파일 src/domain/portfolio/benchmark-trend.js, src/ui/components/portfolio-value-trend.js, scripts/ci-portfolio-native-chart-check.mjs
## P2364 - v59.97 - 포트폴리오 지수 대비 문장이 0.0%p로 찍히는 차이에 '뒤처집니다'와 부담 톤을 붙였다 · 원칙 R2 · 교훈 색과 단어는 찍힌 부호를 따른다(directionOf, v58.80 R2-27). · 검사 ci-review-integrity-unit-check · 파일 src/domain/portfolio/portfolio-read.js, scripts/ci-review-integrity-unit-check.mjs
## P2363 - v59.97 - 시장 상태 sentences named a private threshold or proxy beside a shared one (breadth 50%, F&G 25, 0.0% sectors, 분배일 rank, 나스닥 100 hold) · 교훈 A sentence takes its threshold and its source from the module that prints the number. · 파일 src/domain/rules/thresholds.js, src/domain/market/regime/cross-readings.js, src/domain/market/regime/market-flow.js, src/domain/market/story/page-flow.js, src/domain/briefing/market-read.js, scripts/ci-esm-core-unit-check.mjs
## P2362 - v59.97 - the 10-year direction word was chosen from FRED DGS10 while the sentence printed the market ^TNX change · 교훈 A sentence takes its threshold and its source from the module that prints the number. · 파일 src/domain/market/story/market-story.js, src/domain/macro/macro-chapters.js, scripts/ci-esm-core-unit-check.mjs
## P2361 - v59.97 - the HY 20-session latch held 부담 while every reader said 중립 in its hold window · 교훈 One fact, one state: every reader of the credit verdict takes the 20-session stress from the one latch (same class as the v59.96 metric-consistency i… · 파일 src/domain/briefing/market-read.js, src/domain/briefing/credit-reading.js, scripts/ci-esm-core-unit-check.mjs
## P2360 - v59.97 - the screener producer logs an empty ^GSPC / ^IXIC daily-bar read instead of a warning that could never print · 교훈 A failure handler must be reachable by the failure it describes. · 파일 scripts/producer/screener.mjs
## P2359 - v59.97 - the browser-data pin integrity check fetches its pinned commit instead of skipping in shallow CI checkouts · 교훈 A gate that cannot run its check must say so, not pass silently. · 검사 ci-browser-data-fixture-check · 파일 scripts/browser-data-fixture.mjs, scripts/ci-browser-data-fixture-check.mjs
## P2358 - v59.97 - the Actions shared-AI client waits past the Worker's 60 s deadline for a non-search call · 교훈 A client timeout on a budgeted Worker call must outlast the Worker's own deadline so the Worker answers first. · 검사 ci-data-pipeline-contract-check · 파일 scripts/lib/ai-shared-analysis.mjs, scripts/ci-data-pipeline-contract-check.mjs
## P2357 - v59.97 - a failing theme-detail playbook render no longer silently skips the teach render · 교훈 A failure is visible in the log; one surface failing does not take an independent one down silently. · 파일 src/ui/pages/themes.js
## P2356 - v59.97 - the briefing opening no longer says an index fall sat in a few large stocks · 교훈 A reading states only what its inputs show; no cause the data does not carry. · 파일 src/domain/briefing/day-account.js
## P2355 - v59.97 - seven more change sites take their sign, colour and bar from the printed value · 교훈 The sign, colour and direction word of a change follow the printed value (src/domain/shared/number.js, v58.80). · 검사 ci-esm-core-unit-check · 파일 src/ui/components/market-story.js, src/ui/components/korea-participation.js, src/ui/pages/screener/validation-tab.js, src/ui/components/theme-playbook-view.js, src/ui/components/portfolio-backtest-lab.js, src/ui/pages/themes/sectors.js
## P2354 - v59.96 - metric-consistency gate refused every data release once the HY spread calmed · 교훈 REVIEW.md failure 6 (a gate that does not prove what it claims) — a consistency gate that fed one reader less input than the product does. · 파일 scripts/ci-metric-consistency-check.mjs
## P2353 - v59.95 - v59.94 Taiwan monthly revenue erased a company the source rows left out · 교훈 A missing value stays missing and a value that exists is not thrown away. · 검사 ci-tw-monthly-revenue-fixture · 파일 scripts/fetch-tw-monthly-revenue.mjs, scripts/ci-tw-monthly-revenue-fixture.mjs
## P2352 - v59.95 - v59.94 KR index weights read a blank day ratio as a 0% move · 교훈 A missing value stays missing (never 0 or a guess). · 검사 ci-event-briefs-check · 파일 scripts/fetch-kr-index-weights.mjs, scripts/ci-event-briefs-check.mjs
## P2351 - v59.95 - v59.94 새로고침 완료 뒤 일곱 화면이 다시 그려지지 않고, 스크리너 순위 비중 안내가 고정 문장에 덮임 · 교훈 이벤트는 그 이벤트를 보내는 대상에서 듣는다 (sentiment.js가 document와 window를 함께 듣는 방식) · 검사 ci-esm-core-unit-check · 파일 src/ui/pages/market.js, src/ui/pages/charts.js, src/ui/pages/analysis.js, src/ui/pages/screener/page.js, src/ui/pages/entity.js, src/ui/pages/news.js
## P2350 - v59.95 - v59.94 종목 등락·코스피 칩·카드의 화살표와 색이 출력된 값이 아니라 원래 값의 부호를 따름 · 교훈 부호·화살표·색은 출력된 값을 따른다 (src/domain/shared/number.js directionOf, v58.80) · 검사 ci-esm-core-unit-check · 파일 src/ui/pages/entity.js, src/ui/pages/market.js, src/ui/components/daily-loop.js, src/ui/components/home-day.js, src/ui/components/market-candles.js, src/ui/components/market-story.js
## P2349 - v59.95 - v59.94 비교 문장이 0.0%로 출력되는 차이를 높다·낮다·강했다·반전으로 읽고, 섹터 문장이 읽은 수와 무관하게 '11개 섹터'라고 씀 · 교훈 부호·화살표·색·비교 단어는 출력된 값을 따른다 (src/domain/shared/number.js directionOf, v58.80) · 검사 ci-esm-core-unit-check · 파일 src/ui/pages/screener/inspector.js, src/ui/pages/themes/detail.js, src/ui/pages/themes/sectors.js, src/ui/components/korea-participation.js, scripts/ci-esm-core-unit-check.mjs
## P2348 - v59.95 - v59.94 AI numeric-evidence check missed observed prices, yields and FX levels written without a unit · 교훈 No unverified current number in an AI answer (no invented numbers). · 검사 ci-ai-intelligence-contract-check · 파일 src/ai/response/publication.js, scripts/ci-ai-intelligence-contract-check.mjs
## P2347 - v59.95 - v59.94 an official release stops being upcoming once its real release time has passed · 교훈 A past event is not shown as coming. · 검사 ci-esm-core-unit-check · 파일 src/domain/market/day/facts.js, scripts/ci-esm-core-unit-check.mjs
## P2346 - v59.95 - v59.94 AI action gate catches prices written with thousands separators, 만/억 units and ranges · 교훈 No trade instructions (entry/stop/target/size): the app never tells the reader what to buy or sell, at what price, size or time. · 검사 ci-ai-intelligence-contract-check · 파일 src/ai/response/request-pipeline.js, scripts/ci-ai-intelligence-contract-check.mjs
## P2345 - v59.95 - v59.94 the :50 refresh-data dispatch slot was skipped every hour · 교훈 A dedupe window must measure the event it dedupes: 'a run already happened for this slot' is a start-time question, not a completion-time one. · 검사 ci-data-plane-contract-check · 파일 worker/data-plane.js, scripts/ci-data-plane-contract-check.mjs
## P2344 - v59.95 - v59.94 stale snapshot banner stacked a listener pair and a timer on every apply · 교훈 A repeated render path must not register a new subscription per call. · 파일 src/ui/components/data-status-surface.js, scripts/ci-esm-core-unit-check.mjs
## P2343 - v59.95 - v59.94 command guard denied an index-only unstage and allowed a forced push with a quoted +refspec · 교훈 A guard rule matches the operation's effect, not one spelling of it. · 파일 scripts/agent-hook.mjs, scripts/ci-workspace-contract-check.mjs
## P2342 - v59.95 - v59.94 four-place FX daily bars rounded high, low and adjusted close to two places · 교훈 One bar's fields share one precision; a rounding step must not reorder high, close and low. · 파일 src/domain/screener/price-factors.js, scripts/ci-esm-core-unit-check.mjs
## P2341 - v59.95 - v59.94 a manual CI dispatch no longer cancels main's push CI, and release_sha reaches shells only through env · 교훈 Workflow inputs and step outputs reach shell text through env:, never ${{ }} inside run:; a manual run must not share a cancel-in-progress group with… · 검사 ci-release-source-check · 파일 .github/workflows/ci.yml, scripts/ci-release-source-check.mjs
## P2340 - v59.95 - v59.94 earnings calendar records its failed day and IPO queries · 교훈 A missing value stays missing: a failed query must not be published as an empty, current result. · 검사 ci-event-briefs-check · 파일 scripts/fetch-earnings-calendar.mjs, scripts/ci-event-briefs-check.mjs
## P2339 - v59.95 - v59.94 publish-data-commit gate failed on every Windows run and hid the browser groups · 교훈 REVIEW.md failure 6 (a gate that does not prove what it claims: here it failed for a reason unrelated to the publisher) and the Windows notes in CLAU… · 파일 scripts/publish-data-commit.mjs, scripts/ci-publish-data-commit-check.mjs
## P2338 - v59.94 - refresh degradation gate compares against the last published data.json · 교훈 A gate must be able to fail in the context it runs in; a catch that turns a missing baseline into a pass hid that it never compared anything. · 검사 ci-data-pipeline-contract-check · 파일 scripts/ci-refresh-artifact-integrity-check.mjs, scripts/ci-data-pipeline-contract-check.mjs
## P2337 - v59.93 - Korean fallback quotes had no previous close after a weekend or holiday · 교훈 AGENTS.md honesty: a value that exists (the previous close) must not be shown as missing. · 파일 src/data/providers/naver-kr.js
## P2336 - v59.93 - agent command guard let short-flag force pushes and option-prefixed hard resets through · 교훈 AGENTS.md non-negotiable boundaries (destructive commands are denied by the hook); P1340 fixed the same guard for whole-tree discards. · 검사 ci-workspace-contract-check · 파일 scripts/agent-hook.mjs, scripts/ci-workspace-contract-check.mjs
## P2335 - v59.93 - blank-chart fallback threw on a deleted function and skipped its unavailable marking · 교훈 REVIEW.md failure 5 (a progress/loading state not cleared) reached through a deleted callee; an empty catch hid it. · 파일 js/aio-core.js
## P2334 - v59.93 - briefing opening said '지수 하락' on a day the S&P 500 rose · 교훈 REVIEW.md failure 1 (a screen states something that is not true); same class as P2333 (direction word must follow the printed number). · 검사 ci-esm-core-unit-check · 파일 src/domain/briefing/day-account.js, scripts/ci-esm-core-unit-check.mjs
## P2333 - v59.92 - 0.0%로 표시된 원/달러 변화에 '원화 강세'가 붙음 · 교훈 방향 단어·색은 표시된 숫자의 부호를 따른다(v58.80 directionOf와 같은 계약). · 파일 src/domain/macro/krw-decomposition.js
## P2332 - v59.92 - 거부된 달러 현금 금액이 이전 저장 금액으로 되돌아감 · 교훈 한 화면 값에는 한 시점에 한 소유자 — 비동기 처리기가 기다리는 동안의 DOM 상태 추측으로 소유를 정하지 않는다(P2106의 연장). · 검사 ci-portfolio-vault-e2e, ci-esm-core-unit-check · 파일 src/ui/panels/portfolio-cash-entry.js, src/app/compatibility-globals.js, src/ui/pages/portfolio.js, scripts/ci-portfolio-vault-e2e.mjs, scripts/ci-esm-core-unit-check.mjs
## P2331 - v59.88 - 질문 티커 해석 경로가 다섯 개라 별명이 다른 종목과 함께 쓰이면 빠지고, 한글 이름에 붙은 영문 접두가 유령 티커가 됐다 · 교훈 한 개념에 한 소유자 (ADR-0003, AGENTS 구조 우선) · 파일 src/domain/ticker/nicknames.js, src/domain/ticker/question-words.js, src/ai/entity/chat-tickers.js, src/ai/entity/resolver.js, src/ai/entity/extract-tickers.js, src/domain/news/article-tickers.js
## P2330 - v59.88 - 스크리너의 FCF 마진·매출 대비 설비투자 조건이 현금 지표를 한 번도 불러오지 못했다 · 교훈 상대 import는 정적이든 문자열 import()든 존재하는 파일을 가리켜야 한다. 파일을 옮길 때는 그 파일이 부르는 경로도 함께 다시 계산한다. · 검사 ci-architecture-contract-check · 파일 src/ui/pages/screener/model.js, scripts/ci-architecture-contract-check.mjs
## P2329 - v59.88 - 한국 장 마감 뒤 미국 장 마감 전에는 원화 분해의 코스피 20거래일 변화가 매크로·시장 상태와 달랐다 · 교훈 여러 시장을 섞은 계산에서 한 시장의 기준일을 다른 시장 구간에 쓰지 않는다. 각 구간은 자기 시장의 최신 세션에서 끝난다. · 검사 ci-esm-core-unit-check · 파일 src/domain/macro/krw-decomposition.js, scripts/ci-esm-core-unit-check.mjs
## P2328 - v59.88 - 한국 장 마감 뒤 미국 장 마감 전의 스크리너 갱신이 'all breadth coverage below 80%'로 실패했다 · 교훈 여러 시장을 섞은 집계는 시장마다 자기 거래일 달력으로 세션을 판정한다. 하나의 다수결 날짜를 섞은 시장 전체에 적용하지 않는다. · 검사 ci-data-pipeline-contract-check · 파일 scripts/producer/screener.mjs, scripts/ci-data-pipeline-contract-check.mjs
## P2327 - v59.87 - AI [주가 추이]가 종목 화면과 다른 계산으로 수익률·추세를 말함 · 교훈 ADR-0003 규칙 5 (AI context는 화면이 쓰는 같은 domain 함수나 근거 행을 읽는다) · 검사 ci-ai-evidence-contract-check · 파일 src/ai/context/stock-trend-line.js, js/aio-chat.js, src/app/chat-globals.js, src/app/compatibility-globals.js, scripts/ci-ai-evidence-contract-check.mjs
## P2326 - v59.87 - 포트폴리오의 한국 종목(6자리 코드)이 늘 '시세 대기'였다(정규화가 listingSymbol을 버림) · 교훈 리더가 해석한 필드를 정규화·리듀서가 나열식으로 다시 만들 때는 그 필드를 함께 옮겨야 한다. 보존은 체인 전체를 지나는 테스트로 확인한다. · 검사 ci-esm-core-unit-check · 파일 src/data/normalize/portfolio.js, js/aio-data.js, scripts/ci-esm-core-unit-check.mjs
## P2325 - v59.87 - 옛 기술 스냅샷의 ADR·VCP가 v59.59 이후 모든 브라우저에서 비어 있었다(AIO_ARCH 허용 목록 누락) · 교훈 한 API는 한 곳에서 선언한다. 위임 대상이 없을 때 조용히 null로 떨어지는 경로는 실제 브라우저에서 위임이 성립하는지 테스트로 확인해야 한다. · 검사 ci-esm-core-unit-check · 파일 src/app/bootstrap.js, src/legacy/compatibility-facade.js, js/aio-core.js, scripts/ci-esm-core-unit-check.mjs
## P2324 - v59.86 - 시장 뉴스 타임라인 링크가 다크 모드에서 대비 1.85로 읽기 어려웠다 · 교훈 본문 링크는 테마 토큰 색을 쓴다(WCAG AA). · 파일 src/ui/styles/v2-today.css
## P2323 - v59.86 - 차트 화면 AI가 QQQ·SOXX 한 달 비교를 '검증 근거 없음'으로 거절했다 · 교훈 화면이 판정에 쓰는 종가는 AI도 같은 근거 행으로 받는다. · 파일 src/ai/context/close-basis-evidence.js, src/ai/response/renderer.js, js/aio-chat.js
## P2322 - v59.86 - 통화 혼합 포트폴리오에서 원화 종목 손익을 달러로 표시했고, 기준 통화를 골라도 새로고침 전에는 반영되지 않았다 · 교훈 금액은 그 금액이 계산된 통화로만 표시한다. · 파일 src/domain/portfolio/surface.js, src/ui/pages/portfolio.js, src/domain/portfolio/portfolio-read.js, src/ui/components/portfolio-value-trend.js, js/aio-workspace.js
## P2321 - v59.86 - #fundamental/005930 주소가 한국 종목으로 풀리지 않아 SEC 재무 안내를 보였다 · 교훈 한 입력(종목 코드)은 들어온 경로와 무관하게 같은 정규화를 탄다. · 파일 src/app/router.js
## P2320 - v59.86 - 최근 4개 분기 매출 성장이 1년 전 분기의 순이익 공백 때문에 10개월 전 회계연도 성장으로 되돌아갔다 · 교훈 비교에 쓰는 필드만 비교의 성립 조건이 된다 — 다른 필드의 공백이 다른 비교를 막지 않는다. · 파일 src/domain/fundamental/analysis-read.js, src/domain/fundamental/fiscal-read.js
## P2319 - v59.85 - '다음 일정'이 미국 발표를 KST 날짜로만 걸러 FOMC는 발표 전에 빠지고 CPI는 발표 뒤에도 남았다 · 교훈 시각이 있는 일정은 그 시각으로 '다음'을 판정한다 — 독자의 날짜와 발표국의 날짜를 섞지 않는다. · 파일 src/domain/market/market-story.js, src/domain/briefing/schedule.js
## P2318 - v59.85 - 오늘 hero가 '다소 부담'을 말하는 바로 아래 지수 카드는 당일 상승을 보여, 판정이 무슨 기간 기준인지 알 수 없었다 · 교훈 한 화면의 두 숫자가 다른 기간이면 그 기간을 그 자리에서 말한다. · 파일 src/domain/briefing/market-read.js, src/domain/rules/thresholds.js, src/ui/components/market-regime.js
## P2317 - v59.85 - 연준이 9/17에 금리를 올린 뒤에도 물가·고용·소매 해석이 '인하 기대'로 쓰였고, 명목 소매판매를 수요 과열로 읽었다 · 교훈 해석은 지금의 정책 국면과 실질 기준에서 읽는다 — 명목값과 지난 국면의 문장을 현재 판단으로 쓰지 않는다. · 파일 src/domain/macro/macro-chapters.js, src/domain/macro/macro-read.js, src/domain/macro/macro-signals.js, src/domain/macro/release-zones.js
## P2316 - v59.85 - 거시 화면의 같은 개념(물가 방향·고용 경고·신용 해제·유가 기준·달러 부담·변동성 구간)을 화면마다 다른 규칙으로 판정했다 · 교훈 한 사실, 한 소유자 — 같은 지표의 판정은 한 함수가 내리고 화면들은 그 결과를 읽는다. · 파일 src/domain/macro/macro-read.js, src/domain/macro/macro-chapters.js, src/domain/macro/macro-signals.js, src/domain/macro/rates-fx.js, src/domain/macro/volatility.js, src/domain/briefing/market-read.js
## P2315 - v59.85 - 시장 해석 프롬프트가 CPI 한 달 변화로 '물가는 오르는 중'이라고 단정해 화면의 '방향 보류'와 어긋났다 · 교훈 AI 프롬프트의 판정 문장은 화면과 같은 규칙 모듈에서 온다(one fact, one owner). · 파일 scripts/producer/market-narrative.mjs, scripts/lib/market-analysis-prompt.mjs, scripts/lib/market-analysis-validate.mjs, scripts/lib/event-brief-prompts.mjs, scripts/fetch-event-briefs.mjs, js/aio-chat.js
## P2314 - v59.85 - AI 답변이 화면의 거시 숫자를 근거 행 없이 받아 지우거나 화면과 다른 금리·VIX를 썼다 · 교훈 화면과 AI가 같은 사실을 같은 값·같은 기준일로 말해야 한다(one fact, one owner). · 파일 src/ai/context/macro-release-evidence.js, src/ai/context/chat-macro-lines.js, src/ai/context/close-basis-evidence.js, src/ai/analysis/evidence-inputs.js, src/ai/analysis/macro-fx.js, src/ai/context/market-content.js
## P2313 - v59.85 - GitHub crons kept running beside the Worker dispatch, and a watchdog re-pin would have pushed every release onto the overlay · 교훈 v59.81 single-scheduler intent: one slot, one cycle. · 검사 ci-release-source-check, ci-data-plane-contract-check · 파일 scripts/cron-fallback-guard.mjs, scripts/refresh-cadence.mjs, worker/data-plane.js, scripts/ci-data-plane-contract-check.mjs, scripts/build-data-overlay.mjs, scripts/ci-release-source-check.mjs
## P2312 - v59.85 - The freshness grade measured pipeline liveness only; history.json's registry paths resolved nothing · 원칙 R747 · 교훈 The v59.70 freshness contract ("every card refreshes itself, or says it does not"): a card built on stale content was shown as current. · 검사 ci-artifact-refresh-path-check · 파일 src/data/contracts/artifact-freshness.js, scripts/write-freshness-ledger.mjs, scripts/ci-external-pipeline-check.mjs, scripts/ci-artifact-refresh-path-check.mjs, scripts/fetch-kr-index-weights.mjs, scripts/ci-event-briefs-check.mjs
## P2311 - v59.85 - Four hand-written data commit loops drifted apart; event-briefs lost a cycle to a dirty-worktree rebase · 원칙 R255, R746 · 교훈 R255 (a lost push race must not drop the cycle) held in only two of the four loops. · 검사 ci-publish-data-commit-check · 파일 scripts/lib/data-publish-sets.mjs, scripts/publish-data-commit.mjs, scripts/ci-publish-data-commit-check.mjs, .github/workflows/refresh-data.yml, .github/workflows/refresh-screener.yml, .github/workflows/event-briefs.yml
## P2310 - v59.85 - 기업 이야기에 내부 코드·영문 항목명이 그대로 보임 · 교훈 한국어 UI, 원시 키 노출 금지 · 검사 ci-company-profile-contract-check · 파일 scripts/ci-company-profile-contract-check.mjs, public-data/company-profiles/
## P2309 - v59.85 - 기업 이야기 첫 화면 실적이 4~12개월 전 회계연도 숫자 · 교훈 원천의 최신 보고서 우선, 한 화면 한 기준 시점 · 검사 ci-company-profile-contract-check · 파일 src/ui/components/stock-read.js, src/ui/components/company-story.js, scripts/ci-company-profile-contract-check.mjs, public-data/company-profiles/
## P2308 - v59.85 - 기업 이야기의 '새 실적' 표시가 조사 1~3주 뒤 발표를 놓침 · 교훈 AGENTS Freshness — 주기 상대 신선도 · 검사 ci-company-profile-contract-check · 파일 src/domain/entity/company-story.js, src/ui/components/company-story.js, src/ui/pages/entity.js, scripts/ci-company-profile-contract-check.mjs
## P2307 - v59.85 - 차트의 매물대와 '거래 집중 가격대' 표가 다른 계산이라 최대 구간이 어긋날 수 있음 · 교훈 한 사실은 한 소유자 · 검사 ci-chart-scenarios-fixture · 파일 src/domain/technical/chart-scenarios.js, src/domain/technical/chart-layers.js, src/ui/components/stock-chart-layers.js, src/ui/components/stock-chart.js, scripts/ci-chart-scenarios-fixture.mjs
## P2306 - v59.85 - 같은 화면에서 같은 지수·종목의 추세가 세 가지 단어로 읽힘 · 교훈 한 사실은 한 소유자(v59.84 화면 간 단일 사실 게이트) · 검사 ci-metric-consistency-check, ci-chart-layers-fixture · 파일 src/domain/technical/bands.js, src/domain/technical/trend-state.js, src/domain/technical/chart-layers.js, src/domain/technical/market-charts.js, src/domain/technical/chart-analysis.js, src/ui/components/stock-chart.js
## P2305 - v59.84 - AI 해설 문장이 증거 id를 본문에 담아 내보내 화면마다 지우는 코드가 늘어남 · 교훈 증거 id는 증거 저장소에만 · 검사 ci-data-pipeline-contract-check · 파일 scripts/lib/market-analysis-validate.mjs, scripts/ci-data-pipeline-contract-check.mjs
## P2304 - v59.84 - VIX 25.6이 화면마다 다른 구간 이름으로 읽힘 · 교훈 기준값은 RULES 한 곳(데이터 일관성) · 검사 ci-domain-parity-check · 파일 src/ui/components/home-vix.js, src/domain/market/market-story.js, scripts/ci-domain-parity-check.mjs
## P2303 - v59.84 - 참여가 넓어지는데 시나리오 전환 제목이 '약세 전환'으로만 읽힘 · 교훈 한 사실 한 소유자(데이터 일관성) · 검사 ci-metric-consistency-check · 파일 src/domain/market/regime-scenarios.js, src/domain/market/scenario-outlook.js, scripts/ci-metric-consistency-check.mjs
## P2302 - v59.84 - 매크로 연결 고리가 금리·신용 축과 다른 색과 문장을 보임 · 교훈 한 사실 한 소유자(데이터 일관성) · 검사 ci-metric-consistency-check · 파일 src/domain/macro/macro-read.js, scripts/ci-metric-consistency-check.mjs
## P2301 - v59.84 - 신용 스프레드 한 값이 시장 상태·매크로·시장 이야기에서 서로 다른 상태와 문장으로 읽힘 · 교훈 한 사실 한 소유자(데이터 일관성) · 검사 ci-metric-consistency-check · 파일 src/domain/briefing/credit-reading.js, src/domain/briefing/market-read.js, src/domain/macro/macro-chapters.js, src/domain/market/market-story.js, scripts/ci-metric-consistency-check.mjs
## P2300 - v59.84 - 한국 종목을 열 때마다 없는 kr-fundamentals.json을 요청해 404 · 교훈 계약에 없는 산출물 요청 금지 · 파일 src/ui/components/company-analysis.js
## P2299 - v59.84 - 브리핑 '이유가 확인되지 않은 큰 움직임'에 실적 발표 다음 날 움직인 종목이 들어감 · 교훈 이미 가진 사건 데이터의 연결 · 검사 ci-section-visual-contract · 파일 src/domain/briefing/day-account.js, src/ui/components/briefing-day.js, scripts/ci-section-visual-contract.mjs
## P2298 - v59.84 - 미국·한국 종목을 함께 담으면 포트폴리오가 '모두 가격 없음'·'통화 혼합()'·'$70000.00'으로 표시 · 교훈 P1175 단위 없는 합산 금지(유지) + 거짓 상태 문구 금지 · 검사 ci-esm-core-unit-check · 파일 src/domain/portfolio/surface.js, src/domain/portfolio/portfolio-read.js, src/ui/pages/portfolio.js, src/ui/components/portfolio-shell-controls.js, scripts/ci-esm-core-unit-check.mjs
## P2297 - v59.84 - 종목 '같은 날 보도'에 움직인 다음 날 나온 칼럼이 원인처럼 붙음 · 교훈 숫자와 근거의 기준일 일치 · 검사 ci-section-visual-contract · 파일 src/domain/entity/why-moved.js, scripts/ci-section-visual-contract.mjs
## P2296 - v59.84 - 소식 모음 게시물의 두 항목이 한 M&A로 짝지어져 'CRWD의 MSFT 인수 (약 42억 달러)'가 표시 · 교훈 관찰 ≠ 행위자(P2293 계열) · 검사 ci-data-pipeline-contract-check · 파일 scripts/lib/telegram-signals.mjs, scripts/ci-data-pipeline-contract-check.mjs
## P2295 - v59.84 - 실적 카드가 소형사 매출을 '0만 달러'로, 예상 대비를 매출 성장처럼, 보도된 이유가 있는데 '이유 불명확'으로 표시 · 교훈 숫자는 단위·기준과 함께(정확성) · 검사 ci-esm-core-unit-check · 파일 src/domain/shared/number.js, scripts/fetch-event-briefs.mjs, src/ui/components/event-briefs.js, src/domain/briefing/reaction-read.js
## P2294 - v59.84 - 브리핑 AI 해설에 증거 id 잔여 '[; regime-context]'가 보임 · 교훈 증거 id는 증거 저장소에만(X20/P1847 계열 다섯 번째 재발) · 검사 ci-codex-structure-regression-fixture · 파일 src/domain/briefing/evidence-text.js, scripts/ci-codex-structure-regression-fixture.mjs
## P2293 - v59.79 - 가격·스프레드 관측을 매수 주체·선행 신호로 단정한 문장 · 원칙 R719 · 교훈 R719 (원인 지지는 방향 일치만 — 단일 원인·주체를 단정하지 않음) · 검사 ci-esm-core-unit-check
## P2292 - v59.78 - Refresh market data 장애 알림(#5)이 갱신이 모두 성공한 뒤에도 닫히지 않음 · 교훈 한 워크플로의 장애 알림은 그 워크플로의 모든 실행이 같은 키로 판정한다. · 검사 ci-workspace-contract-check
## P2291 - v59.78 - 데이터 워치독이 저장소 정리 항목(문서 카탈로그·브라우저 고정본 데이터 모양) 때문에 빨간불을 이어가 실제 데이터 장애 신호를 묻음 · 교훈 워치독 빨간불은 사용자가 보는 데이터나 라이브 사이트가 틀렸을 때만 켜진다. · 검사 ci-release-source-check
## P2290 - v59.78 - 코드 병합 하나의 push CI가 빨간불이면 그 뒤 데이터 갱신 전부가 배포 거부되어 라이브 데이터가 몇 시간씩 멈춤 · 교훈 데이터 평면은 코드 릴리스 실패와 독립적으로 흘러야 한다: 사용자가 보는 데이터가 멈추는 것이 가장 큰 결함이다(소유자 2026-11-08). · 검사 ci-release-source-check · 파일 scripts/resolve-release-source.mjs, scripts/build-data-overlay.mjs, scripts/ci-release-source-check.mjs
## P2289 - v59.77 - 신용 20거래일 판정의 '부담 시작일'이 날마다 뒤로 밀림(10/30 → 11/3) · 교훈 과거 판정은 그 시점에 알 수 있던 기준으로 다시 계산한다 · 검사 ci-esm-core-unit-check · 파일 scripts/ci-esm-core-unit-check.mjs
## P2288 - v59.76 - 매크로 달러 장은 원/달러 20거래일 +1.5%를 '원화는 안정적', 성장·한국 장은 '원화가 약해져'로 씀 · 교훈 같은 화면에서 같은 기간의 같은 숫자는 한 가지로 읽는다 · 검사 ci-esm-core-unit-check · 파일 scripts/ci-esm-core-unit-check.mjs
## P2287 - v59.76 - 시장 상태 신용 축이 하이일드 5일 +22bp 확대 중에 '5거래일 전 부담 → 중립'으로 표시됨 · 교훈 히스테리시스 해제는 진입 원인이 실제로 가라앉았을 때만 한다(기준점 잡음으로 풀지 않는다) · 검사 ci-esm-core-unit-check · 파일 scripts/ci-esm-core-unit-check.mjs
## P2286 - v59.75 - 오늘·시장 신호 첫 6.5초에 차트 화면 전용 종목 차트 묶음(~124 KB)이 함께 내려옴 · 교훈 한 화면만 쓰는 무거운 모듈은 그 화면이 열릴 때 불러온다(boot-budget: 첫 화면 집합을 줄이면 상한도 내린다). · 검사 ci-boot-interaction-check · 파일 src/ui/pages/analysis.js, architecture/boot-budget.json
## P2285 - v59.75 - 매크로 성장 장의 판단 조건이 수집하지 않는 ISM을 기준으로 삼고, BB·B 스프레드는 기록이 1년으로 잘려 읽히지 않음 · 교훈 화면이 말하는 지표와 판단 조건은 수집·표시되는 원천에서만 나온다(원천 없는 위젯·근거 없는 판단 제거, AGENTS). · 검사 ci-esm-core-unit-check · 파일 scripts/producer/macro-history.mjs
## P2284 - v59.74 - 평일 종가가 전날 값으로 남음 (나스닥100·WTI·브렌트·금·은·달러, 10/26~11/4) · 교훈 한 세션의 종가는 그 세션의 행이 가진다. 자리표시 값은 관측이 아니다. · 검사 ci-metric-consistency-check
## P2283 - v59.74 - 다음 주 일정에서 11/10 CPI 누락, 매크로 첫 문장 '다음 주요 발표는 11/17 소매판매' · 교훈 '다음 발표'는 달력상 다음 발표다. 한 이름에 두 뜻을 싣지 않는다. · 검사 ci-metric-consistency-check, ci-structural-check
## P2282 - v59.74 - 수신 중에 종목을 붙인 시세 요청이 그 종목을 받지 못함(시세 수요 모듈 신설) · 교훈 요청한 종목은 그 요청이 돌려받는 수신이 읽는다(STATE-MACHINES SM-04 I4.1) · 검사 ci-state-machine-regression-check · 파일 src/data/quote-demand.js, scripts/ci-state-machine-regression-check.mjs
## P2281 - v59.74 - 서버 데이터 적재가 겹치면 늦게 온 옛 응답이 새 메타를 덮을 수 있음 · 교훈 한 적재 결과만 공유 메타를 쓴다(STATE-MACHINES SM-15) · 검사 ci-state-machine-regression-check · 파일 scripts/ci-state-machine-regression-check.mjs
## P2280 - v59.74 - 유니버스 밖 종목 읽기 캐시가 대기 중 항목을 밀어내 중복 수신 · 교훈 같은 종목의 진행 중 읽기는 하나다(STATE-MACHINES SM-13) · 검사 ci-state-machine-regression-check · 파일 scripts/ci-state-machine-regression-check.mjs
## P2279 - v59.74 - 답변이 도는 중 다른 AI 화면으로 가면 전송 버튼이 다시 켜짐 · 교훈 AI 채팅 요청은 하나만 활성이고 그 동안 전송은 꺼진다(STATE-MACHINES SM-08) · 검사 ci-state-machine-regression-check · 파일 scripts/ci-state-machine-regression-check.mjs
## P2278 - v59.74 - 화면 진입 갱신이 시작 전 취소되면 30초 동안 같은 화면 갱신을 막음 · 교훈 상태 전이는 실제로 일어난 일만 기록한다(STATE-MACHINES SM-07) · 검사 ci-state-machine-regression-check · 파일 scripts/ci-state-machine-regression-check.mjs
## P2277 - v59.74 - 시세 실패마다 재시도 사슬이 하나씩 늘고 숨긴 탭에서도 호출함 · 원칙 R3 · 교훈 C 숨긴 탭은 스스로 호출하지 않는다(refresh-scheduler-model R3) · 검사 ci-state-machine-regression-check, ci-runtime-contract-check · 파일 scripts/ci-state-machine-regression-check.mjs
## P2276 - v59.74 - 겹친 갱신이 시세 요청 종목 목록을 지우거나 끝난 갱신의 목록을 영구히 되살림 · 교훈 C 공유 상태는 소유자가 하나이거나 합성으로 계산한다 · 검사 ci-state-machine-regression-check · 파일 scripts/ci-state-machine-regression-check.mjs
## P2275 - v59.74 - 자동 갱신이 하지 않은 수신을 성공으로, 취소를 실패로 기록하고 늦게 끝난 수신 결과를 버림 · 원칙 R1, R3 · 교훈 C 상태 정직성: 갱신 시각은 실제로 받은 데이터만 말한다 · 검사 ci-state-machine-regression-check · 파일 scripts/ci-state-machine-regression-check.mjs, _context/STATE-MACHINES.md
## P2274 - v59.74 - 같은 시장 상태 화면이 같은 금리 하락을 '물가 안도'와 '피난성·성장 걱정'으로 반대로 읽음 · 교훈 한 화면 한 판정: 같은 사실을 화면 안에서 반대로 읽지 않는다
## P2273 - v59.74 - 시장 상태·스크리너 등에서 문서가 창보다 길어져 바깥 스크롤이 한 번 더 생기고 휴대폰 화면 아래가 비어 보임 · 교훈 반응형: 데스크톱·휴대폰·아이패드가 같은 화면을 한 스크롤로 쓴다(AGENTS Responsive) · 검사 ci-viewport-matrix-check · 파일 index.html, scripts/ci-viewport-matrix-check.mjs
## P2272 - v59.74 - 유가가 거의 안 움직였는데 '채권시장이 유가를 물가에 반영', 연결 지도는 기대인플레를 '기준일이 달라 보류' · 교훈 판단을 보류하는 조건은 그 판단에 필요한 입력에만 건다 · 검사 ci-esm-core-unit-check · 파일 scripts/ci-esm-core-unit-check.mjs
## P2271 - v59.74 - 매크로 금·은 장이 실질금리 -27bp 속 금 -3.4%를 '실질금리·달러와 어긋나지 않았다'로 읽음 · 교훈 같은 화면 무리에서 같은 20거래일은 한 가지로 읽는다(cross-asset-relations와 같은 선) · 검사 ci-esm-core-unit-check · 파일 scripts/ci-esm-core-unit-check.mjs
## P2270 - v59.74 - 등록 밖 상장 종목의 공식 이름이 약 1초 뒤 티커 글자로 되돌아감 · 교훈 한 번 확인한 공식 이름은 같은 세션의 다시 그리기에서 유지된다(v59.54 run-6 #11) · 검사 ci-out-of-universe-ticker-browser-check · 파일 src/ui/pages/entity.js, scripts/ci-out-of-universe-ticker-browser-check.mjs
## P2269 - v59.74 - DOMContentLoaded의 v20 래퍼가 시세 수요 모듈을 덮어써 요청 종목과 결과가 사라짐 · 교훈 요청한 종목은 그 요청이 돌려받는 수신이 읽는다(STATE-MACHINES SM-04 I4.1) · 검사 ci-state-machine-regression-check · 파일 js/aio-ui.js, scripts/ci-state-machine-regression-check.mjs
## P2268 - v59.74 - 기록이 60거래일 미만이거나 Yahoo 일봉이 없는 한국 종목은 차트 자체가 비었다 · 교훈 모든 종목에 기본 차트 분석을 빠짐없이 보여 준다(소유자 2026-11-07) · 검사 ci-chart-layers-fixture · 파일 scripts/ci-chart-layers-fixture.mjs
## P2267 - v59.72 - Post-boot lazy JS over budget once market-day carries narratives (backtest idle warm on every route) · 교훈 Route-only engines load on that route's action, not on idle across all routes. · 파일 scripts/ci-boot-interaction-check.mjs
## P2266 - v59.72 - One flaky phone check on the v59.71 push left every later data release unattested · 교훈 Browser gates wait on the state they assert, never on a fixed sleep. · 파일 scripts/ci-responsive-browser-check.mjs
## P2265 - v59.72 - Watchdog failed hourly on a quiet Federal Reserve feed (192h allowance below the feed's own gaps) · 교훈 Liveness thresholds come from the source's measured cadence, not a guess. · 검사 ci-codex-structure-regression-fixture · 파일 scripts/ci-codex-structure-regression-fixture.mjs
## P2264 - v59.72 - S&P 500 member weights stale since 10/27 — iShares renamed the weight column · 교훈 An external CSV contract change must fail visibly, not age silently behind a kept file. · 검사 ci-data-pipeline-contract-check, ci-external-pipeline-check · 파일 public-data/sp500-weights.json, scripts/fetch-sp500-weights.mjs, scripts/ci-data-pipeline-contract-check.mjs
## P2263 - v59.71 - Statistical conventions: sentiment percentile, Sahm windows, capture ratio, mixed quarter ends, index basis · 교훈 Shared statistical conventions (shared/percentile.js) and calendar-aligned windows · 검사 ci-esm-core-unit-check
## P2262 - v59.71 - Legacy engines still computed trend, breadth, extension and 52-week distance on their own rules beside the canonical ones · 교훈 One owner per quantity (RULES thresholds, bands.js trend, one 52-week field)
## P2261 - v59.71 - Value factor scored loss-makers on P/B alone, ranking distressed names as cheap · 교훈 A value missing because its input is negative is information, not absence · 검사 ci-domain-parity-check · 파일 scripts/ci-domain-parity-check.mjs
## P2260 - v59.71 - Breadth history was rewritten from today's S&P 500 membership every run and mixed two populations in one percentile · 교훈 Point-in-time data: a historical observation is frozen once published (survivorship) · 파일 scripts/producer/screener-breadth.mjs
## P2259 - v59.71 - Breadth snapshot coverage gate counted rows from every session while the percentages used only the majority session · 교훈 A coverage gate must measure the population the published number describes · 파일 scripts/producer/screener.mjs
## P2258 - v59.71 - Reverse DCF priced a split-adjusted close against the pre-split SEC cover share count · 교훈 One valuation basis per number: price and share count from the same reconciled row · 검사 ci-esm-core-unit-check · 파일 scripts/ci-esm-core-unit-check.mjs
## P2257 - v59.71 - 스크리너 '거시 시나리오' link opened 매크로 after the scenarios moved to 시장 상태 · 교훈 결론에서 근거로 가는 링크는 근거가 있는 화면을 연다.
## P2256 - v59.71 - 기술적 분석 stock table and 종목 named a different trend for the same stock · 교훈 같은 종목의 같은 지표는 화면이 달라도 같은 정의로 읽는다(한 사실, 여러 화면). · 검사 ci-esm-core-unit-check
## P2255 - v59.71 - An outlook reported as below expectations read as 전망 신중 instead of 가이던스 하회 · 교훈 가이던스 하향(회사가 낮춤)·하회(예상보다 낮음)·신중(어조)은 서로 다른 상태다(v59.70). · 검사 ci-esm-core-unit-check
## P2254 - v59.71 - 시장 상태 week-ahead listed any-weight reports and gave them the AI-spending sentence by market mood, not by company · 교훈 문장은 그 줄의 대상에서 나온다 — 시장 전체 상태로 개별 항목을 설명하지 않는다. · 검사 ci-esm-core-unit-check
## P2253 - v59.71 - One earnings report printed different surprises on 브리핑 and 오늘, and annual revenue was compared with the quarter's estimate · 교훈 같은 사실은 한 선택자에서 나온다 — 한 보고서의 서프라이즈는 한 기준·한 숫자다. · 검사 ci-esm-core-unit-check, ci-event-briefs-check
## P2252 - v59.71 - Earnings reactions read a carried-forward history row as the benchmark's close and printed a flat 0.0% market move · 교훈 같은 사실은 한 선택자에서 나온다 — history 이월 값은 그 날짜의 관측이 아니다(fieldMeta.sessionDate). · 검사 ci-esm-core-unit-check
## P2251 - v59.71 - A stock split before the next SEC filing priced P/E and P/B on the pre-split share count · 교훈 가격 비율의 분자와 분모는 같은 주식 기준이어야 한다(v58.20 B1). · 검사 ci-data-pipeline-contract-check
## P2250 - v59.71 - Earnings reaction read benchmarked oil, power and software against SMH and called a kept outlook weak · 교훈 AGENTS 근거 없는 판정 금지 — 비교 대상은 종목이 실제 속한 집합이어야 한다. · 검사 ci-esm-core-unit-check
## P2249 - v59.70 - The first v59.70 refresh failed: the data-audit gate read the published history.v2 object as rows and got an empty regime · 교훈 A reader of history.json goes through readHistoryRows; a gate that reads published artifacts must be run against the shape the new producer writes, n… · 파일 public-data/history.json, scripts/ci-data-audit-contract-check.mjs
## P2248 - v59.70 - Three screens computed the 20-session HY spread change three ways (+32bp vs +34bp), and 매크로 read credit with its own thresholds · 원칙 R745 · 교훈 One number, one source (a figure shown on two screens is computed once) · 파일 scripts/ci-data-audit-contract-check.mjs
## P2247 - v59.70 - 테마·스크리너 화면 검수 결함 6건: AI 설비투자 띠 다크 대비 1.8, 카드 머리 줄 깨짐, 1개월 1위 기준 불일치와 7줄 시나리오 문단, 산점도 축 제목 겹침, S&P 500 지도 섹터 라벨 말줄임, 스크리너 분모 넷, 검증 안내 띠 잘림 · 교훈 QUALITY-BAR 1(숫자는 한 기준으로 이어진다)·2(잘린 글자 없음)·7(짧은 해석)·9(AA 대비) · 검사 ci-theme-screener-review-check
## P2246 - v59.70 - 매크로로 바로 들어오면 BOK·KOSIS 조회가 relay 전역이 설치되기 전에 돌아 _cfWorkerUrl ReferenceError로 끝났다 · 교훈 클래식 코드가 모듈이 설치하는 전역을 부르려면 설치 신호를 기다린다 — 고정 시간 타이머는 모듈 그래프 도착 순서를 보장하지 않는다. · 검사 ci-route-soak-check · 파일 js/aio-data.js, src/ui/pages/market.js, js/aio-workspace.js, src/data/providers/proxy-transport.js, scripts/ci-route-soak-check.mjs
## P2245 - v59.70 - A failed history.json or data.json held the screener read until the critical-data gate's 20 s fallback · 교훈 A wait on another file must end when that file's read settles, failed or not, not only when it succeeds · 검사 ci-esm-core-unit-check, ci-sa-02-outage-browser-fixture · 파일 scripts/ci-esm-core-unit-check.mjs, scripts/ci-sa-02-outage-browser-fixture.mjs
## P2244 - v59.70 - apply-pending-records --help ran the real integration: version bump, every record written, pending files deleted · 교훈 A command that writes the ledgers or the version must never write on an argument it does not understand · 검사 ci-record-fix-check · 파일 scripts/apply-pending-records.mjs, scripts/lib/cli-args.mjs, scripts/ci-record-fix-check.mjs
## P2243 - v59.70 - 시세 칩 '◦', 발표 띠 현재값 선의 라벨 관통, 라벨의 '거시', 0 변화의 방향 라벨, 'HY' 검색 순서 · 교훈 화면에 뜻 없는 기호를 두지 않는다. 표시는 인쇄된 값을 따른다. 라벨은 매크로다. 검색은 가장 정확한 일치를 먼저 보인다. · 검사 ci-contrast-focus-browser-check, ci-rendered-copy-lint, ci-search-surface-contract
## P2242 - v59.70 - 공용 진행 표시(스피너)가 좁은 버튼 글자를 덮었고 차트 라이브러리 로고 링크가 브라우저 기본 파란색이었다 · 교훈 공용 상태 표시는 가장 좁은 소비자에서도 내용을 가리지 않는다. 외부 라이브러리가 그린 링크도 앱의 링크 색·포커스 규칙을 따른다. · 검사 ci-contrast-focus-browser-check
## P2241 - v59.70 - 발표 띠 현재값 선이 라벨을 가르고 고용 눈금이 '5만7.5만'으로 붙었으며 용어 팝오버가 용어보다 왼쪽에 떴다 · 교훈 화면 너비에 달린 배치는 그려진 뒤 잰다. 팝오버는 그것을 연 요소에 붙는다. · 검사 ci-esm-core-unit-check
## P2240 - v59.70 - 브리핑·오늘 '지난 24시간' 둘째 이야기가 제목과 본문 없이 무게 막대와 '관련 보도 1건'만 나왔다 · 교훈 씨앗 종류를 늘리면 그 종류의 문구도 같이 만든다 — 빈 제목 이야기는 목록에 들어가지 않는다. · 검사 ci-esm-core-unit-check · 파일 src/domain/briefing/day-account.js
## P2239 - v59.70 - 다크 뉴스 '시간대별 시황' 제목이 브라우저 기본 파랑 링크였고, 라이트 칩·보조 글자는 AA에 못 미쳤으며, 뉴스 접힘 카드에 펼침 표시가 없었다 · 교훈 블록을 다른 화면으로 옮기면 그 블록의 스타일 범위도 같이 옮긴다. 데이터 색 토큰은 쓰이는 가장 어두운 바탕에서 AA를 넘어야 한다. 접기 행은 열린다는 표시를 가진다. · 검사 ci-contrast-focus-browser-check · 파일 scripts/ci-contrast-focus-browser-check.mjs
## P2238 - v59.70 - 휴대폰 1열 규칙이 더 구체적인 2열 규칙에 져서 환율·뉴스 초점·금리 표가 390px에서 2열로 눌렸다 · 교훈 미디어 쿼리는 명시도를 올려 주지 않는다 — 휴대폰 재배치 규칙은 이기려는 규칙과 같은 범위 이상이어야 한다. · 검사 ci-phone-override-specificity-check · 파일 scripts/ci-phone-override-specificity-check.mjs, index.html
## P2237 - v59.70 - 종목 경로형 딥링크(#technical/AAPL, #fundamental/AAPL)가 '오늘' 허브 탭과 빈 차트로 열림 · 교훈 주소 하나는 한 파서로 읽는다 — 부팅 라우트와 라우터가 같은 해시 형식을 다르게 읽었다. · 검사 ci-esm-core-unit-check, ci-entity-deep-link-browser-check · 파일 src/app/bootstrap.js, scripts/ci-esm-core-unit-check.mjs, scripts/ci-entity-deep-link-browser-check.mjs
## P2236 - v59.70 - history.json·data.json을 받지 못해도 화면은 '종가 기록을 불러오는 중입니다'를 계속 보여 줬다 · 교훈 불러오기 실패는 대기와 다른 상태로 발행해야 한다 — 실패를 null로만 돌려주면 모든 소비자가 영원한 '불러오는 중'을 보여 준다. · 검사 ci-sa-02-outage-browser-fixture · 파일 public-data/history.json, js/aio-data.js, src/data/server-data-loader.js, src/ui/components/data-state.js, scripts/ci-sa-02-outage-browser-fixture.mjs
## P2235 - v59.70 - 테마가 이미 열린 상태에서 옛 #theme-detail/<id> 주소가 아무것도 열지 않음, 테마 구성 변경 뒤 playbook 버전 미변경 · 교훈 주소가 주제를 담는다(v57.50 I28) — 화면이 이미 열려 있어도 주소의 id가 선택을 정한다; 산출물을 만드는 규칙이 바뀌면 버전 표기를 함께 올린다 · 검사 ci-esm-core-unit-check · 파일 scripts/lib/theme-detail-address.mjs
## P2234 - v59.70 - 옛 #theme-detail/<id> 주소가 어느 테마든 방산을 연다 · 교훈 주소가 주제를 담는다(v57.50 I28) — 주소의 id를 대체값으로 덮지 않는다 · 검사 ci-esm-core-unit-check · 파일 js/aio-core.js, src/app/bootstrap.js, src/ui/navigation/theme-detail.js
## P2233 - v59.70 - 테마 시나리오: 미국 종가가 반영되기 전 '미국 0'과 빈 지도 · 교훈 X03 — 오래된 기준일은 지우지 않고 날짜를 붙인 참고 값으로 둔다(P1681)
## P2232 - v59.70 - 테마 RRG: 산출물이 한 세션 늦으면 세부 업종 ETF가 한 점에 겹침 · 원칙 R1, R14 · 교훈 R14 계열 — 세션 틱과 일봉 시계열을 한 계산에 섞지 않는다
## P2231 - v59.70 - 라이브 데이터 02:54Z에서 게이지 '+0.0%'와 국채 곡선 라벨 겹침 — push CI browser-surface·viewport 실패 · 원칙 R2 · 교훈 반올림해 0인 변화는 부호도 색도 없다(signedText 규칙, v58.80 R2-27). 차트 텍스트는 서로 겹치지 않는다(viewport matrix). · 검사 ci-render-boundary-fixture · 파일 src/ui/components/svg-label-dodge.js, scripts/ci-render-boundary-fixture.mjs
## P2230 - v59.70 - Screen re-review: same-window values still split (HY 5-session +13/+25bp, KOSPI 20-session -18.6/-19.3%), ledger day moves over a carried close, a bl… · 원칙 R744 · 교훈 One number, one source (a figure shown on two screens is computed once) · 검사 ci-metric-consistency-check, ci-screen-rereview-browser-check · 파일 src/domain/market-day/one-session.js, scripts/ci-metric-consistency-check.mjs, scripts/ci-screen-rereview-browser-check.mjs
## P2229 - v59.70 - The same metric read different values across screens: HY +13/+25bp, 10-year -32/-40bp and day moves that spanned a carried-forward session · 원칙 R743 · 교훈 One number, one source (a figure shown on two screens is computed once) · 검사 ci-metric-consistency-check · 파일 scripts/ci-metric-consistency-check.mjs
## P2228 - v59.70 - 시장 이야기가 이월된 행 값을 그 날 종가로 읽음 · 교훈 종가 기준 점수 / 시점 일치(관측일과 행 날짜를 구분) · 검사 ci-data-audit-contract-check · 파일 src/domain/market/market-story.js, scripts/ci-data-audit-contract-check.mjs
## P2227 - v59.70 - 실패한 원천 레코드가 판단용 사용 등급을 그대로 발행 · 원칙 R5 · 교훈 AGENTS: 원천 없는 판단 금지 / evidence 계약(freshness가 decision을 승격하지 못하고 강등만 한다) · 검사 ci-data-audit-contract-check · 파일 src/data/contracts/evidence.js, scripts/ci-data-audit-contract-check.mjs
## P2226 - v59.70 - A source push that fixed the data plane failed CI only because time had passed, so no release could be attested · 원칙 R634, R742 · 교훈 R634 (rewritten v59.70): calendar facts block producers and the watchdog, not source-push CI · 검사 ci-refresh-origin-live-data-check · 파일 scripts/lib/qa-live-data.mjs, scripts/ci-refresh-origin-live-data-check.mjs
## P2225 - v59.70 - CI on refresh commits failed on what the live data said, and every later data commit stayed UNATTESTED · 원칙 R3, R741 · 교훈 R3/AGENTS: a refresh commit is attested on code contracts; live content is watched, not re-litigated per commit · 검사 ci-refresh-origin-live-data-check · 파일 architecture/qa-pipeline.json, scripts/lib/qa-live-data.mjs, scripts/ci-refresh-origin-live-data-check.mjs
## P2224 - v59.70 - No single freshness record: screens, gates and the watchdog each judged age from their own clock, and some screen data had no refresh path at all · 원칙 R740 · 교훈 Owner 2026-11-04: every screen value refreshes itself or says it does not; one freshness source · 검사 ci-artifact-refresh-path-check · 파일 src/data/contracts/artifact-freshness.js, src/data/freshness.js, scripts/ci-artifact-refresh-path-check.mjs
## P2223 - v59.70 - The LIVE3-03 breadth fixture ran on the wall clock and failed the bot's data-commit CI at some hours · 원칙 R739 · 교훈 Fixtures do not read the wall clock (v59.48 failure-ledger pass pinned the news audit the same way)
## P2222 - v59.70 - v59.69 reaction-read.js regexes carried literal backspace bytes instead of \b · 교훈 Edit tool, not shell heredocs, for JS with backslashes (CLAUDE.md Windows note) · 검사 ci-control-char-check · 파일 scripts/ci-control-char-check.mjs
## P2221 - v59.70 - Pages release verification failed code deploys on stale data, and the watchdog read an in-flight deploy as untrusted · 원칙 R738 · 교훈 v59.48 ownership split: each plane is judged once, by the workflow that owns it
## P2220 - v59.70 - The Telegram signal kind list in the semantics gate was a copy and refused the 'deal' kind · 원칙 R737 · 교훈 One vocabulary, one source (closed-vocabulary copies drift) · 파일 scripts/lib/telegram-signals.mjs, public-data/telegram-digest.json
## P2219 - v59.70 - A weekly survey or hand-kept event value that aged refused the whole market refresh · 원칙 C4, R736 · 교훈 AGENTS lane-quarantine decision (owner 2026-10-23): one auxiliary check must not refuse the whole refresh
## P2218 - v59.62 - A headline naming two reporters showed only the first calendar row (Palantir lost to Apple) · 교훈 A selector over many candidates must not return the first match when the input can name several. · 검사 ci-esm-core-unit-check
## P2217 - v59.62 - Event briefs frozen since 10/31: the timestamp-only gate discarded every real change · 교훈 A no-op gate must compare content, not the textual layout of a generated file. · 검사 ci-data-pipeline-contract-check · 파일 scripts/lib/json-same-except.mjs
## P2216 - v59.61 - 스크리너가 새 SEC 원장을 발행한 뒤 main push에 실패하면 다음 실행까지 CI가 전체 원장 검사를 건너뜀 · 교훈 P1757 SEC 원장 저장소 · 검사 ci-sec-store-previous-check · 파일 scripts/sec-fundamentals-store.mjs, scripts/ci-sec-store-previous-check.mjs
## P2215 - v59.60 - Pages 배포 직후 라이브 불변식 검사가 일시 503에 재시도 없이 실패 · 원칙 R290 · 교훈 R290 라이브 불변식 · 파일 scripts/ci-live-invariant-check.mjs
## P2214 - v59.60 - 숨김 중 시작한 갱신이 복귀 뒤 끝나면 보이는 탭의 자동 갱신이 멈춤 · 원칙 R1, R3 · 교훈 없음(새 상태 기계 검사) · 검사 ci-refresh-scheduler-model-check · 파일 src/app/refresh-scheduler.js, scripts/ci-refresh-scheduler-model-check.mjs, scripts/ci-pipeline-semantics-check.mjs
## P2213 - v59.60 - 시세 세션 분류가 달력 경계(SMH 반일장·휴장, KRX 지연 개장, 수능 시간)에서 확정 종가를 장중·STALE로 읽음 · 원칙 R447 · 교훈 R447 시장 달력 · 검사 ci-market-session-model-check · 파일 scripts/build-market-snapshot.mjs, scripts/ci-market-session-model-check.mjs, scripts/ci-market-snapshot-contract-check.mjs
## P2212 - v59.59 - Same quantity computed two ways across screens: percentile conventions, legacy ADR/VCP, Weinstein stage, neutral rate, portfolio FX · 원칙 C4, R265 · 교훈 C4 one meaning one implementation; a named method follows its published definition (R265). · 검사 ci-quant-reference-check · 파일 src/domain/shared/percentile.js, scripts/ci-quant-reference-check.mjs
## P2211 - v59.59 - Analysis math counted missing, stale or gated inputs as values and measured windows on filtered arrays · 원칙 C4, R265 · 교훈 C4 one meaning one implementation; null is unknown, never 0; a named method follows its published definition (R265). · 검사 ci-quant-reference-check · 파일 scripts/ci-quant-reference-check.mjs
## P2210 - v59.59 - 스크리너 보관 실행 목록이 화면 재진입 뒤 '불러오는 중' 표시에 묶여 재현 버튼이 사라짐 · 교훈 비동기 로드 표시는 그 로드를 끝내지 않고 반환하는 모든 경로에서 해제해야 한다(P2107 계열). · 파일 src/ui/pages/screener.js, scripts/ci-screener-auto-refresh-browser-check.mjs
## P2209 - v59.59 - 기능별 점검: 화면이 주장한 내용이 데이터·계산과 어긋난 25곳 · 교훈 AGENTS 데이터 정직성(날짜·기간·미수집 표시, 지어낸 숫자 금지)
## P2208 - v59.59 - 회전(RRG) 산출물이 종가 21분 뒤 읽은 미확정 일봉을 그 세션 내내 재사용했고(SMH -8.41% 대 확정 -6.98%), 13F 발견기는 13F-NT만 낸 운용사를 최신으로 표시했다 · 교훈 확정 종가 기준 — 종가 직후 공급자 값은 확정값이 아니며, 보유 내역 없는 통지 제출은 보유 최신성이 아니다. · 검사 ci-rotation-history-check · 파일 scripts/ci-rotation-history-check.mjs
## P2207 - v59.59 - 수집·발행 코드 44곳이 Number.isFinite(Number(x))로 판정해 null·빈 문자열 값을 0 관측으로 받아들였다 · 교훈 없는 값은 없는 값이다 — 관측이 없는 칸을 0 관측으로 승격하지 않는다(P715·P2164, shared-primitive ratchet). · 파일 src/domain/shared/number.js, scripts/ci-pipeline-semantics-check.mjs
## P2206 - v59.59 - AI 공개 경로 게이트가 병렬 QA 부하에서 '채팅 스크립트 없이 부팅' 확인 전에 유휴 로드가 먼저 끝나 간헐 실패했다 · 교훈 타이머 경합을 시험하는 게이트는 경쟁하는 타이머를 고정해야 한다 — 실행 속도에 기대는 순서 가정은 병렬 CI에서 깨진다. · 검사 ci-ai-chat-public-route-browser-check · 파일 src/app/chat-loader.js, js/aio-chat.js
## P2205 - v59.59 - 감시 cadence 경고가 GitHub가 건너뛴 시간별 cron만 세어, 실제로는 30~100분마다 돈 감시를 '실행 누락'으로 표시했다 · 교훈 감시 게이트는 실제로 일어나는 실행 경로를 모두 세야 한다 — 백업 경로(cron)만 세면 경보 피로가 생긴다. · 검사 ci-data-pipeline-contract-check · 파일 scripts/lib/operational-health.mjs, scripts/ci-data-pipeline-contract-check.mjs, scripts/ci-deployment-convergence-check.mjs
## P2204 - v59.59 - 테마 상세로 갔다가 모듈 마운트 전에 다른 화면으로 떠나면, 다음 테마 진입이 개요 대신 방산 상세로 열렸다 · 교훈 화면 전환 사이에 넘기는 일회성 상태는 그 전환에만 속해야 한다 — 소비되지 않은 대기 상태가 다음 진입으로 새면 사용자가 고르지 않은 화면이 열린다. · 검사 ci-responsive-browser-check · 파일 js/aio-core.js, scripts/ci-responsive-browser-check.mjs
## P2203 - v59.58 - 연준 보도자료 피드가 FOMC 주 뒤 주말에 조용해지자 72h 죽은 피드 게이트가 Pages 배포·감시 실행을 매번 실패로 표시했다 · 교훈 감시 게이트는 원천의 정상 발행 주기를 반영해야 한다 — 저빈도 공식 원천을 고빈도 검색 피드와 같은 기준으로 판정하면 경보 피로가 생긴다(ops 로드맵 alert fatigue). · 검사 ci-codex-structure-regression-fixture · 파일 scripts/ci-codex-structure-regression-fixture.mjs, public-data/data.json
## P2202 - v59.56 - 시황 해석이 실적 요약을 입력으로 받지 않아 급락 원인을 일반 헤드라인으로만 씀 · 교훈 해석은 그날 종가를 움직인 1차 원문(실적 요약)을 입력으로 받는다 · 검사 ci-event-briefs-check, ci-data-pipeline-contract-check · 파일 scripts/producer/earnings-context.mjs, scripts/ci-event-briefs-check.mjs, scripts/ci-data-pipeline-contract-check.mjs
## P2201 - v59.56 - 실적 요약 숫자 검증이 기간 표기와 억 달러 표기를 숫자 불일치로 보고 항목을 버림 · 교훈 검증은 숫자만 대조한다 — 기간 표기·단위 환산은 숫자로 세지 않는다 · 검사 ci-event-briefs-check · 파일 scripts/ci-event-briefs-check.mjs
## P2200 - v59.56 - 투자 심리 '심리 종합' 요약이 연결 카드에 덮여 사라짐 · 교훈 동적으로 만드는 블록 id는 정적 셸의 기존 id와 겹치지 않는 고유 접두사를 쓴다. · 파일 index.html
## P2199 - v59.56 - 실적 요약의 범위·단위·비교 기준이 영어로 남거나 한쪽 끝만 한국어 단위로 바뀜 · 교훈 화면 숫자는 한국어 단위와 한 가지 표기로 읽힌다 · 파일 scripts/ci-pipeline-semantics-check.mjs
## P2198 - v59.54 - 등록 종목 밖 미국 상장 기호(FB, AAP)의 종목 화면 제목에 회사 이름이 없음 · 교훈 AGENTS 티커 추정 금지 — 이름은 상장 목록 원천에서만 가져온다. · 검사 ci-out-of-universe-ticker-browser-check · 파일 src/ui/pages/entity.js, scripts/ci-out-of-universe-ticker-browser-check.mjs
## P2197 - v59.54 - 보유 추가를 두 번 누르면 방금 저장한 종목을 '이미 보유 중 — 바꿀까요?'로 다시 물음 · 원칙 R734 · 교훈 R734 — 반복 결함 클래스(중복 실행)는 공용 경로에서 닫는다. · 검사 ci-portfolio-vault-e2e · 파일 js/aio-workspace.js, scripts/ci-portfolio-vault-e2e.mjs
## P2196 - v59.54 - AI 스크리너 문맥에서 실시간 시세가 'N/A' 또는 'STALE'로 표시됨 · 교훈 AGENTS 종가 기준 점수와 실시간 시세 구분 — 서로 다른 시점의 값에 다른 값의 상태를 붙이지 않는다. · 파일 src/ai/context/screener-query.js, scripts/fixtures/pipeline-semantics/ai.mjs, scripts/ci-pipeline-semantics-check.mjs
## P2195 - v59.54 - 포트폴리오 기준 통화를 선언하지 않았는데 AI에 '기준 통화 USD'로 전달되고, 시세 통화를 모르는 보유가 '통화 혼합'으로 안내됨 · 교훈 AGENTS 원천 없는 값 금지 — 사용자가 선언하지 않은 기준 통화를 선언된 값처럼 전달했다. · 검사 ci-esm-core-unit-check · 파일 src/domain/portfolio/surface.js, scripts/fixtures/pipeline-semantics/portfolio.mjs, scripts/ci-pipeline-semantics-check.mjs, scripts/ci-esm-core-unit-check.mjs
## P2194 - v59.53 - 일반 사용자에게 필요한 S&P 500 지도와 AI 설비투자 설명을 개발자 전용 CSS가 숨김 · 원칙 C4 · 교훈 C4 공용 의미와 단일 소유권, 데이터 정직성, 사용자 가치 우선
## P2193 - v59.53 - 섹터 ETF를 광범위 ETF로 묶어 업종 집중도를 숨김 · 원칙 C4 · 교훈 C4 공용 의미와 단일 소유권, 데이터 정직성, 사용자 가치 우선 · 검사 ci-pipeline-semantics-check · 파일 scripts/ci-pipeline-semantics-check.mjs
## P2192 - v59.53 - 한국 보유 코드의 시세 키와 통화 분리로 원화 값을 USD로 합산·표시 · 원칙 C4 · 교훈 C4 공용 의미와 단일 소유권, 데이터 정직성, 사용자 가치 우선 · 검사 ci-pipeline-semantics-check · 파일 scripts/ci-pipeline-semantics-check.mjs
## P2191 - v59.53 - 리서치 문서를 선택하면 키보드 읽기 포커스가 BODY로 유실 · 원칙 C4 · 교훈 C4 공용 의미와 단일 소유권, 데이터 정직성, 사용자 가치 우선
## P2190 - v59.53 - 접힌 사용자 콘텐츠와 현재 탐색 계약을 따르지 않는 검증 드라이버 · 원칙 C4 · 교훈 C4 공용 의미와 단일 소유권, 데이터 정직성, 사용자 가치 우선
## P2189 - v59.53 - 시장 온도의 혼재를 보통 범위로, 전부 지연된 자료를 현재 극단 없음으로 표시 · 원칙 C4 · 교훈 C4 공용 의미와 단일 소유권, 데이터 정직성, 사용자 가치 우선 · 검사 ci-pipeline-semantics-check · 파일 scripts/ci-pipeline-semantics-check.mjs
## P2188 - v59.52 - 기업 펼침 검증을 건너뛰어도 성공을 합성하고 단일 case를 6개 실행으로 보고 · 교훈 REVIEW.md 게이트가 증명하지 않는다, 정적·브라우저·라이브 증거 분리
## P2187 - v59.52 - 시세 갱신 때 브리핑·종목의 열린 근거가 닫히고 포커스가 사라짐 · 원칙 C4 · 교훈 REVIEW.md 수명주기와 정본 소유권, C4 한 의미에는 한 구현
## P2186 - v59.52 - 미래 세션 날짜가 최신 가격 팩터로 인정됨 · 원칙 R670 · 교훈 R670 직전 미국 정규장 기준, 데이터 정직성과 미래 정보 금지
## P2185 - v59.52 - AI 종목 검색이 retail의 AI와 대명사 it를 기술 테마로 읽음 · 원칙 R734, C4 · 교훈 R734 반복 결함의 공용 함수화, C4 한 의미에는 한 구현 · 파일 scripts/ci-pipeline-semantics-check.mjs
## P2184 - v59.52 - 포트폴리오 비교 지수·섹터 ETF가 지표 계약을 우회 · 원칙 C8, C10 · 교훈 C8 결측은 값이 아니다, C10 한 지표에는 한 원천과 한 표시 owner · 검사 ci-portfolio-vault-e2e · 파일 scripts/ci-pipeline-semantics-check.mjs
## P2183 - v59.52 - AI 후보 탐색이 임의 점수와 최종 종목 선택 지시로 제품 결정에 충돌 · 원칙 R211, R724, C4, C7 · 교훈 R211 본문은 diversified candidate list for research, never a recommendation이며 R724는 종목을 대신 고르지 않는다. C4 한 의미 한 구현, C7 검증 안 된 합산 금지. · 파일 scripts/ci-pipeline-semantics-check.mjs
## P2182 - v59.52 - AI 지연 스크립트 로드 실패 전에 질문 초안이 비워짐 · 원칙 C5 · 교훈 C5 입력 수명주기, P2105 질문 보존과 P2171 중복 전송 방지 · 파일 scripts/ci-pipeline-semantics-check.mjs
## P2181 - v59.52 - 의미 검사 영역 오타가 0건 PASS로 통과 · 원칙 C3 · 교훈 C3 검증은 실제 결과를 증명한다 · 파일 scripts/ci-pipeline-semantics-check.mjs
## P2180 - v59.52 - 시나리오 동률 진입·해소·구성원 변경이 기록에서 누락 · 원칙 C10, R734 · 교훈 C10 한 지표에는 한 원천과 한 표시 owner, R734 공용 함수와 재현 · 파일 scripts/ci-pipeline-semantics-check.mjs
## P2179 - v59.52 - 작은 추세 비중을 보유 종목 없음으로 표시 · 원칙 C7 · 교훈 C7 읽는 문장은 관측과 근거만 말한다 · 파일 scripts/ci-pipeline-semantics-check.mjs
## P2178 - v59.52 - AI 종목 검색이 정본 지표의 사용 제한과 기준일을 버림 · 원칙 C8, C10 · 교훈 C8 결측은 값이 아니다, C10 한 지표에는 한 원천과 한 표시 owner · 파일 scripts/ci-pipeline-semantics-check.mjs
## P2177 - v59.51 - AI 패널을 열면 페이지가 눌려 표가 잘리고, 휴대폰 포트폴리오 저장 버튼이 하단 탭 아래에 깔림 · 교훈 AGENTS 데스크톱·모바일 반응형 지원(44px 터치 대상).
## P2176 - v59.51 - 재무 공시 매출·순이익 막대의 값 이름표가 겹치고 마지막 것이 잘리며, 날짜 축이 중간에서 끊김 · 교훈 AGENTS 데스크톱·모바일 반응형 지원. · 파일 scripts/ci-fiscal-quality-fixture.mjs
## P2175 - v59.51 - 주말 홈에서 선물 칩과 장 연결 문장이 서로 다른 선물 값을 보여 줌 · 교훈 AGENTS 종가 기준 점수 — 한 화면 안에서 같은 시장 값이 둘이면 안 된다. · 검사 ci-esm-core-unit-check, ci-runtime-contract-check
## P2174 - v59.51 - 종목의 차트·재무 공시 탭 주소에서 종목(sym)이 빠져 새로고침하면 '종목 선택 전'이 됨, 차트 제목은 'SPY 일봉' · 교훈 AGENTS 티커 추정 금지 — 화면이 다른 종목을 이름으로 보여 주면 안 된다. · 파일 src/app/router.js
## P2173 - v59.51 - 용어 표시 대상 네 개가 이름이 바뀐 사전 항목을 가리켜 근원 물가·PCE·50/200일선에 용어 설명이 붙지 않음 · 교훈 AGENTS 초보 사용자 이해 — 전문 용어는 사전 표시를 단다.
## P2172 - v59.51 - 시장 상태 첫 화면이 홈의 '혼조'와 달리 '판정 대기'로 오래 남고, '지수 차트 보기' 링크가 차트 두 화면 위에 떨어짐 · 교훈 AGENTS 판정은 종가 기준 하나 — 두 화면이 같은 판정을 보여야 한다. · 검사 ci-secondary-text-budget
## P2171 - v59.51 - AI 질문창: Enter 두 번이면 같은 질문이 두 번 전송되고, HTML 모양 입력의 일부가 말풍선에서 사라짐 · 원칙 R724 · 교훈 R724의 비용 원칙(AI는 월 $20 목표) — 같은 질문이 두 번 과금되면 안 된다. · 검사 ci-ai-chat-reliability-contract-check · 파일 js/aio-chat.js, src/app/chat-loader.js, scripts/ci-ai-chat-reliability-contract-check.mjs
## P2170 - v59.51 - 같은 날 반도체(SMH)·미 10년물 변화가 한 화면 안에서 두 값으로 나옴 · 원칙 R734 · 교훈 R734: 같은 수치는 하나의 공용 함수에서 읽는다. · 파일 scripts/fixtures/pipeline-semantics/market.mjs, scripts/ci-pipeline-semantics-check.mjs
## P2169 - v59.51 - 조건 충족 수가 같은 두 시나리오를 화면마다 다르게 '선두'로 표시함 · 원칙 R734 · 교훈 R734: 반복 클래스는 공용 함수로 닫는다(같은 판정을 화면마다 따로 계산하지 않는다). · 검사 ci-fiscal-quality-fixture · 파일 scripts/fixtures/pipeline-semantics/market.mjs, scripts/ci-pipeline-semantics-check.mjs
## P2168 - v59.51 - 느린 휴대폰에서 첫 로딩 중 하단 탭을 누르면 아무 반응 없이 사라짐 · 교훈 AGENTS 데스크톱·모바일 반응형 지원(2026-10-11 재승인) — 휴대폰에서 첫 동작이 반응해야 한다. · 파일 index.html, js/aio-core.js, scripts/ci-csp-meta-check.mjs
## P2167 - v59.50 - 시장 상태의 선택지 득실과 테마 반등 문장이 '분할 접근은 … 확인된 뒤가 맞습니다'처럼 시점을 지시함 · 원칙 R724, R734 · 교훈 R724(앱은 시점을 고르지 않는다), R734(신규): 반복 클래스는 전 표면 스캔으로 닫는다. · 검사 ci-instruction-text-ratchet-check · 파일 src/domain/market/macro-crossroads.js, src/domain/scenarios/theme-playbook.js, scripts/lib/instruction-text-scan.mjs
## P2166 - v59.49 - 국채 2s10s가 다른 날짜의 FRED 스프레드를 같은 날짜 스프레드로 표시할 수 있고, 장기 거시 카드가 월간 값을 '월평균'이라 부름 · 교훈 없음(다른 시점 값을 같은 날짜로 표시하는 반복 클래스). · 파일 src/domain/macro/treasury-curve.js, src/domain/macro/long-history.js
## P2165 - v59.49 - 종목 화면 차트 도구가 손절·목표 가격을 계산하고, 비교표·손익 색·차트 전환이 사실과 다르게 보임 · 원칙 R724 · 교훈 R724(차트 코치), 고정 개수 창 반복 클래스(비교표·테마 창), 현재처럼 보이는 오래된 값(캐시).
## P2164 - v59.49 - AI 시황 검증기가 부분 문자열·지수 이름의 숫자·결측 등락률로 맞는 문장을 막고 틀린 문장을 통과시킴 · 교훈 없음(부분 문자열·결측→0 반복 클래스, BUG-POSTMORTEM 반복 클래스 표). · 검사 ci-market-analysis · 파일 scripts/lib/market-analysis-validate.mjs, scripts/build-market-snapshot.mjs
## P2163 - v59.49 - 데이터 전용 커밋의 CI가 자료 내용·생산자 순서·벽시계에 따라 실패해 데이터 반영이 멈춤 · 원칙 R733, R721 · 교훈 R733(이번 버전): 시간·자료 경계를 다루는 게이트는 고정 시계·고정 입력으로 증명한다. R721: 데이터 전용 커밋은 데이터 검사로 인증한다.
## P2162 - v59.49 - 시세 세션 분류가 RUT 16:30 종가·일요일 재개장·월요일 개장 직후를 잘못 분류해 데이터 갱신이 반복 실패함 · 원칙 R733 · 교훈 R733(신규): 시간 경계 코드는 고정 시계와 시간표 전수 검사로 증명한다. · 검사 ci-market-snapshot-contract-check · 파일 scripts/build-market-snapshot.mjs, scripts/lib/market-session-sweep.mjs
## P2161 - v59.48 - 데이터 감시(watchdog)가 다른 워크플로의 실패를 다시 빨간불로 올려 자기 신호를 잃음 · 교훈 없음(신호 중복 설계 결함): 한 신호에 소유자가 둘이었다. · 검사 ci-codex-structure-regression-fixture · 파일 scripts/ci-codex-structure-regression-fixture.mjs
## P2160 - v59.48 - 실적 브리프 파일이 크기 상한 없이 자라 다음 용량 장애로 가던 중 · 교훈 없음(용량 설계 결함): 보관 기간만 있고 크기 상한이 없었다.
## P2159 - v59.48 - 주말 홈 시세 칩이 토요일 스냅숏 행을 마감일로 읽음 · 교훈 없음(같은 사실을 두 경로로 읽은 결함)
## P2158 - v59.48 - 실적 브리프가 공시 영문 단위와 문장을 그대로 보여 주고 라벨과 값이 붙어 읽힘 · 교훈 없음(표시 언어 결함): 한국어 UI에 영문 단위가 노출됐다.
## P2157 - v59.48 - 실적 브리프의 EPS 서프라이즈가 GAAP 실적을 조정(비GAAP) 컨센서스와 비교함 · 교훈 없음(비교 기준 불일치 결함): 서로 다른 회계 기준의 값을 비교했다. · 파일 src/domain/briefing/event-briefs.js · 관련 P21
## P2156 - v59.47 - SEC 런타임 투영이 1 MiB 상한을 다시 넘어 스크리너·SEC 갱신이 하루 넘게 멈춤 · 교훈 없음(규칙 위반이 아닌 용량 설계 결함): 상한에 닿을 때마다 필드를 손으로 빼는 대응이 반복됐다. · 파일 src/data/contracts/sec-projection.js, scripts/ci-pipeline-semantics-check.mjs
## P2155 - v59.46 - 현금 조건이 빈 설비투자를 설비투자 0%로 읽음 · 원칙 R3 · 교훈 R3: 빠진 값은 0이 아니다(P2141 클래스). · 파일 scripts/ci-pipeline-semantics-check.mjs, scripts/ci-shared-primitive-ratchet-check.mjs
## P2154 - v59.46 - 점수 상대화 실험이 현행 모델과 통제 비교가 아니었음 · 원칙 R3 · 교훈 R3: 비교 실험은 비교 변인 외의 경로를 공유한다. · 파일 scripts/backtest-trading-score-longrun.mjs, scripts/ci-pipeline-semantics-check.mjs
## P2153 - v59.46 - 옵션 질문이 아무 도구도 제공하지 않는 'options' 근거를 요구함 · 원칙 R3 · 교훈 R3: 퇴역한 기능을 가리키는 소비자 경로를 남기지 않는다. · 파일 scripts/ci-pipeline-semantics-check.mjs, scripts/ci-ai-intelligence-contract-check.mjs · 관련 P11
## P2152 - v59.46 - 미국 스크리너가 이번 실행에서 받지 못한 종목의 직전 행을 지움 · 원칙 R3 · 교훈 R3: 실패한 수집은 마지막 정상 자료를 지우지 않는다(P2143 클래스). · 파일 scripts/ci-pipeline-semantics-check.mjs, scripts/validate-screener-artifact.mjs
## P2151 - v59.46 - 차트 매매 방식 렌즈가 이 종목 가격을 손절·목표 칸에 넣고 '일부 정리'를 지시함 · 원칙 R724 · 교훈 R724: 앱은 종목·가격·비중·시점을 고르지 않고, 고르는 법을 가르친다. · 파일 scripts/ci-pipeline-semantics-check.mjs, scripts/ci-esm-core-unit-check.mjs · 관련 P24
## P2150 - v59.45 - 게이트가 다음 정상 13F 갱신을 막고, 지식 helper 변경에서 선택되지 않으며, 바뀐 동작에 맞춘 고정 단언이 남음 · 원칙 R603 · 교훈 R603: 생성물은 고빈도 데이터 refresh가 바꾸는 휘발값을 고정하지 않는다. · 파일 scripts/lib/knowledge-authoring-contract.mjs, scripts/ci-masters-contract-check.mjs, scripts/ci-pipeline-semantics-check.mjs
## P2149 - v59.45 - 병합·저장·가져오기에서 정보가 조용히 사라지거나 성공으로 보고됨 · 원칙 R3, R2, R576 · 교훈 R576: 앱·지식·금융 계산의 경계는 종료·관계 의미·결측·비용 의미를 보존한다. · 파일 scripts/ci-pipeline-semantics-check.mjs · 관련 P29, P27, P20
## P2148 - v59.45 - AI 공개 경계가 무관한 근거와 인용 뒤 지시를 통과시키고 출처 결속을 일부로 전체를 판정함 · 원칙 R687 · 교훈 R687: AI 문맥의 현재 수치는 화면과 같은 기준. · 파일 scripts/ci-pipeline-semantics-check.mjs · 관련 P11, P12, P13
## P2147 - v59.45 - 통화·단위·금액 의미가 계산 중에 바뀜 (매출 예상 대비 -100% 공개 자료 포함) · 원칙 R2, R584 · 교훈 R584: 사용자 표면은 결측·선택·통화·렌더러 소유권을 producer 계약 그대로 보존한다. · 파일 public-data/event-briefs.json, scripts/ci-pipeline-semantics-check.mjs · 관련 P21, P13, P23, P19, P22, P18
## P2146 - v59.45 - 부분 문자열 매칭이 종목·주제·출처·질문 의도를 잘못 붙임 · 원칙 R3, R4, R730 · 교훈 R730: 뉴스 키워드 목록은 하나의 규칙(keyword-match.js)으로만 비교한다. · 파일 scripts/ci-pipeline-semantics-check.mjs · 관련 P20, P11
## P2145 - v59.45 - 캐시·식별 키가 내용 변경과 검증 실패를 보지 못함 · 원칙 R571 · 교훈 R571: 요청·캐시·수집 시도·실제 관측의 수명주기를 분리한다. · 파일 js/aio-core.js, scripts/ci-pipeline-semantics-check.mjs · 관련 P25, P20, P30
## P2144 - v59.45 - 동률·반올림 0·확인 불가를 1위·방향·'조건 맞지 않음'으로 서술함 · 원칙 R4, R1, R586 · 교훈 R586: 결측 팩터는 중립값이 아니며 순위 분모를 희석하지 않는다. · 파일 scripts/ci-pipeline-semantics-check.mjs · 관련 P19, P25, P26
## P2143 - v59.45 - 실패하거나 일부만 된 수집이 성공·전체로 기록되거나 이전 정상 자료를 지움 · 원칙 R2, R3, R545 · 교훈 R545: 관측 생략·실패·유효기간 내 LKG를 서로 다른 운영 상태로 보존한다. · 파일 scripts/ci-pipeline-semantics-check.mjs · 관련 P15, P28
## P2142 - v59.45 - 미래·진행 중·다른 세션의 관측이 '현재'로 쓰이고 서로 다른 기간 값을 같은 기간으로 비교함 · 원칙 R1, R2, R683 · 교훈 R683: 기간·기준일 라벨은 계산에서 파생한다. · 파일 scripts/ci-pipeline-semantics-check.mjs · 관련 P16, P23, P26
## P2141 - v59.45 - 빠진 값이 0·보합·충족으로 읽혀 화면과 판정에 들어감 (파이프라인 의미 검토 결측 클래스) · 원칙 R2, R628 · 교훈 R628: 결측은 조건도 구간도 관측값도 만족시키지 않는다 — 경계에서 Number(null)===0을 먼저 막는다. · 검사 ci-pipeline-semantics-check · 파일 scripts/ci-pipeline-semantics-check.mjs
## P2140 - v59.44 - 예전 출처의 '왜 움직였나' 문장이 남아 회사 IR·유료 매체 근거와 이유 없는 문장이 보임 · 원칙 R618 · 교훈 R618: 원천 형식 가정은 실제 표본으로 검사한다. · 검사 ci-event-briefs-check · 파일 scripts/ci-event-briefs-check.mjs
## P2139 - v59.44 - AI 질문이 첫 질문 뒤로 계속 실패함 · 원칙 R596 · 교훈 R596: 바이트 계약은 바이트로 잰다. · 검사 ci-ai-chat-reliability-contract-check · 파일 js/aio-chat.js, worker/openai-budget.mjs, scripts/ci-ai-chat-reliability-contract-check.mjs
## P2138 - v59.44 - GAAP 주당순이익을 조정 기준 컨센서스와 비교해 큰 미달처럼 보임 · 원칙 R618 · 교훈 R618: 비교는 같은 기준끼리만 한다. · 검사 ci-event-briefs-check · 파일 scripts/fetch-event-briefs.mjs, scripts/ci-event-briefs-check.mjs
## P2137 - v59.44 - 실적 요약 제목이 영어 보도자료 제목이거나 '실적 발표'뿐임 · 원칙 R618 · 교훈 R618: 화면 문장은 한국어 계약을 생산 단계에서 검사한다. · 검사 ci-event-briefs-check · 파일 scripts/fetch-event-briefs.mjs, src/domain/briefing/event-briefs.js, scripts/ci-event-briefs-check.mjs
## P2136 - v59.44 - 삼성전자 실적 공시를 읽지 못해 주요 발표 요약에서 빠짐 · 원칙 R618 · 교훈 R618: 원천 형식 가정은 실제 공시 표본으로 검사한다. · 검사 ci-event-briefs-check · 파일 src/domain/briefing/event-briefs.js, scripts/ci-event-briefs-check.mjs
## P2135 - v59.43 - 10/28 FOMC 결과가 수기 레지스트리에 없어 시장 데이터 갱신이 13시간 넘게 게시 차단 · 교훈 느린 데이터 정적화·소유자 확인(AGENTS) — 일정이 정해진 수기 참조의 갱신 시점을 지키지 못함 · 검사 ci-data-refresh-audit, ci-manual-reference-expiry · 파일 js/aio-core.js
## P2134 - v59.43 - 투자 심리: 풋/콜 비율 1.1 이상을 '하락 대비 수요'로 단정하고, VIX9D > VIX 앞쪽 역전을 콘탱고로 표시 · 교훈 근거 없는 판정 금지(AGENTS) — 관측이 구분하지 못하는 방향을 라벨이 단정 · 검사 ci-esm-core-unit-check, ci-architecture-contract-check
## P2133 - v59.43 - 재무 보고서: 없는 EPS가 $0.00과 Beat/Miss로, 순부채 미수신이 0으로 계산됐다 · 원칙 R257 · 교훈 AGENTS: 없는 값은 0이 아니다(P1164 계열). XSS 방어(R257 계열). · 파일 js/aio-ui.js, js/aio-core.js
## P2132 - v59.43 - 시장 분석 대체 문장이 시장 상태 화면과 반대 판정을 냈다 (리스크 낮음·환경 양호 vs 혼조) · 교훈 AGENTS: 한 판정에 한 소유자. 근거 없는 등급 금지. · 파일 js/aio-core.js, src/domain/market/market-regime.js, js/aio-tests.js
## P2131 - v59.43 - AI 질문 분류의 영어 단서가 부분 문자열로 걸렸다 ('operating'에 per, 'know'에 now, 'threshold'에 hold) · 원칙 R730 · 교훈 R730(키워드는 하나의 규칙으로 비교) 정신. S1 부분 문자열 매칭 클래스. · 검사 ci-esm-core-unit-check · 파일 js/aio-chat.js, js/aio-core.js, src/ai/intent/question-cues.js, src/domain/news/keyword-match.js, scripts/ci-esm-core-unit-check.mjs
## P2130 - v59.43 - 현재성 가드가 시장 심리 화면의 native 종합 문단에 '혼합 출처 분석, 보조 참고용' 툴팁과 참고용 표시를 달았다 · 교훈 S1 부분 문자열 매칭 클래스(레거시 감사): id 부분 일치로 대상을 고르면 다른 소유자의 요소를 건드린다. · 검사 ci-runtime-contract-check · 파일 js/aio-core.js, scripts/ci-runtime-contract-check.mjs, js/aio-tests.js
## P2129 - v59.43 - 포트폴리오: 진입마다 '(시세 미수신)' 행이 잠깐 보이고, 관심 종목 목록 하나가 다음 저장 때 사라짐 · 교훈 AGENTS: 한 데이터에 한 소유자. 같은 키에 쓰는 코드가 둘이면 규칙이 갈린다. · 검사 ci-esm-core-unit-check · 파일 js/aio-workspace.js, src/data/watchlist-store.js, scripts/ci-esm-core-unit-check.mjs, src/ui/pages/portfolio.js
## P2128 - v59.43 - 텔레그램 피드 카드가 채널 이름을 이스케이프 없이 HTML에 넣고, 머리글 'N건'이 화면 상한으로 자른 뒤의 수 · 교훈 외부 텍스트는 HTML에 넣기 전 이스케이프한다; 화면 수치는 무엇을 센 것인지 밝힌다. · 검사 ci-data-pipeline-contract-check · 파일 js/aio-data.js
## P2127 - v59.43 - 코스닥·코스피 격차 문구가 그날 방향을 무시 · 교훈 화면 문장은 그날 숫자의 방향을 그대로 따른다(데이터 정직성). · 검사 ci-esm-core-unit-check · 파일 src/domain/market/session-bridge.js, scripts/ci-esm-core-unit-check.mjs
## P2126 - v59.43 - AI 채팅의 텔레그램 글 관련성이 부분 문자열이라 '엔비디아' 질문에 엔화 글이, 'ai'가 'said' 안에서 맞음 · 원칙 R730 · 교훈 R730 · 검사 ci-esm-core-unit-check · 파일 js/aio-chat.js, src/domain/news/selection.js
## P2125 - v59.43 - 텔레그램 종목 메모가 영어 회사명을 부분 문자열로 맞춰 'ARM'이 'alarm' 안에서 맞음 · 원칙 R730 · 교훈 R730 (키워드 하나의 규칙) — 회사명 매칭에도 같은 경계 규칙. · 검사 ci-data-pipeline-contract-check · 파일 js/aio-data.js
## P2124 - v59.43 - 뉴스 선별 점검의 화면별 적격 수가 늘 0이라 뉴스 화면 출처 표시가 기사 수와 무관하게 '스냅샷'에 고정 · 교훈 AGENTS: 화면 라벨은 실제 상태에서 파생한다 — 죽은 전역 호출이 라벨을 고정했다. · 검사 ci-esm-core-unit-check · 파일 js/aio-core.js, src/app/news-selection-entry-points.js
## P2123 - v59.43 - 서버 뉴스 규칙이 "won't"를 원화로, 지지율(approval rating)을 애널리스트 등급으로, "margin for error"를 마진으로 셈 · 원칙 R730 · 교훈 R730 정신(키워드 오탐을 측정으로 찾고 규칙 하나로 고친다)을 서버 채점기에도 적용 — 서버 규칙은 별도 정규식 집합이다. · 검사 ci-codex-structure-regression-fixture · 파일 scripts/lib/news-selection.mjs
## P2122 - v59.42 - 추세 지지선 이름이 숫자 앞에 유니코드 마이너스를 써서 오늘 화면 문장에 '200일선−1%'가 나감 · 교훈 R-부호 규칙(RULES: 화면에 나가는 부호 있는 숫자는 ASCII 마이너스, 숫자 앞 U+2212 금지). · 검사 ci-rendered-copy-lint-check · 파일 src/domain/briefing/market-read.js, scripts/ci-rendered-copy-lint-check.mjs
## P2121 - v59.42 - 레거시 화면 결함 3건: 한국 테마 시총 칸이 늘 '—', 예전 포트폴리오 표의 손실 부호 누락, Ctrl/Cmd+R 새로고침 가로채기 · 교훈 AGENTS: 원천 없는 위젯 제거, 근거 없는 대체값 금지. · 파일 src/data/providers/naver-kr.js, js/aio-kr-data.js, js/aio-workspace.js, js/aio-ui.js
## P2120 - v59.42 - 부팅 중 서비스 워커 버전 응답이 아직 설치되지 않은 updateDataStatus를 불러 'updateDataStatus is not defined' · 원칙 R731 · 교훈 R731 · 검사 ci-runtime-contract-check · 파일 js/aio-data.js, src/ui/components/data-status-surface.js, src/app/bootstrap.js, scripts/ci-runtime-contract-check.mjs
## P2119 - v59.42 - 거시·금리가 장중 Yahoo 금리·VIX를 FRED 공식 값으로 표시 — Yahoo→FRED 브릿지 퇴역 · 교훈 AGENTS: 종가 기준 점수와 출처 정직성. 공식 시계열 칸에 다른 원천 값을 넣지 않는다. · 검사 ci-runtime-contract-check · 파일 src/ui/pages/market.js, js/aio-data.js, scripts/ci-runtime-contract-check.mjs, js/aio-tests.js
## P2118 - v59.42 - AI 질문이 브라우저 자체 하루 20회 한도에서 확인창으로 막힘 — 실제 한도는 Worker의 연결당 150회 · 교훈 AGENTS: AI는 공용 Worker로 항상 사용(월 $20 목표). 한도는 Worker가 소유한다. · 검사 ci-ai-chat-reliability-contract-check · 파일 js/aio-ui.js, scripts/ci-ai-chat-reliability-contract-check.mjs
## P2117 - v59.42 - 뉴스 키워드 목록마다 비교 규칙이 달라 부분 문자열 오탐이 점수·제외를 바꿈 — 뉴스 채점·선별을 src/domain/news 한 곳으로 이전 · 원칙 R730 · 교훈 AGENTS 정보구조: 병합마다 레거시 js/ 소유를 src/로 옮기고 대체된 코드를 지운다. 같은 결함 클래스(P1428, P2116)가 목록별로 반복됐다. · 검사 ci-esm-core-unit-check, ci-architecture-contract-check · 파일 js/aio-data.js, src/domain/news/keyword-match.js, src/domain/news/selection-keywords.js, src/domain/news/selection.js, src/app/news-selection-entry-points.js, scripts/fixtures/expect/news-selection.cases.mjs
## P2116 - v59.42 - 뉴스 제외 목록이 영어 키워드를 부분 문자열로 비교해 inflation 기사 등을 버림 · 교훈 제외 필터는 의도한 단어에만 걸려야 한다 — 시장 핵심 기사를 조용히 버리지 않는다. · 검사 ci-esm-core-unit-check · 파일 js/aio-data.js, src/data/providers/telegram-direct.js, scripts/ci-esm-core-unit-check.mjs
## P2115 - v59.42 - 리뷰어 평가가 짚은 화면 결함 4건: 홈 헤드라인 1건만 표시, 지금 시세 관측 시각, 테마 색/부호, 포트폴리오 쉼표 · 교훈 화면 문장·색·시각은 화면에 찍힌 값과 같은 근거를 따른다(같은 값 같은 판정). · 검사 ci-rendered-copy-lint-check · 파일 js/aio-data.js, js/aio-tests.js
## P2114 - v59.42 - AI 매매 지시 차단이 소수점 가격(177.50달러)이 든 지시를 통과시킴 · 원칙 R698 · 교훈 R698: 화면과 AI는 개인 매매 지시(가격·수량·시점)를 내지 않는다. · 검사 ci-ai-intelligence-contract-check · 파일 src/ai/response/request-pipeline.js, scripts/ci-ai-intelligence-contract-check.mjs
## P2113 - v59.42 - qa-runner --files가 공백으로 나눈 경로를 첫 번째만 남기고 조용히 버림 · 원칙 R618 · 교훈 R618: 강제는 게이트 실행·보고 형식에 둔다 — 게이트 선택이 조용히 좁아지면 보고가 사실과 달라진다. · 검사 ci-qa-runner-behavior-check · 파일 scripts/qa-runner.mjs, scripts/ci-expect-output-check.mjs, scripts/ci-qa-runner-behavior-check.mjs
## P2112 - v59.39 - Pages 배포가 자기 실행을 queued로 읽어 배포 후 검증에서 실패 · 교훈 P1351: 현재 Pages 배포 실행만 진행 중 예외를 받는다(이번엔 그 예외가 API 상태 하나만 알았다). · 검사 ci-cloudflare-deployment-contract-check · 파일 scripts/deployment-provenance.mjs, scripts/ci-cloudflare-deployment-contract-check.mjs
## P2111 - v59.37 - 홈 금 등락이 반올림하면 0인데 -0.00%로 표시 · 원칙 R2 · 교훈 v58.80 first-users R2-27: 색과 부호는 찍힌 숫자를 따른다. · 검사 ci-rendered-copy-lint-check · 파일 js/aio-data.js, src/domain/shared/number.js, scripts/ci-rendered-copy-lint-check.mjs
## P2110 - v59.27 - 운영 7일 기록이 저장소에 쌓이지 않아 실시간 시세 soak가 영원히 0일 · 원칙 R603 · 교훈 R603 데이터 갱신 범위 상태와 운영 증거의 단일 출처 · 검사 ci-operations-slo-window-check · 파일 public-data/operations-slo-window.json, scripts/ci-operations-slo-window-check.mjs
## P2109 - v59.24 - 08:00 KST 시황이 사흘 전 WTI 종가로 시작 · 교훈 완료 종가는 그 세션 날짜로만 쓴다(v57.81 종가 세션 규칙) · 검사 ci-esm-core-unit-check · 파일 scripts/ci-esm-core-unit-check.mjs, scripts/ci-data-pipeline-contract-check.mjs
## P2108 - v59.23 - 바쁜 페이지에서 도착한 자료 응답을 시간 초과로 버림 · 교훈 타임아웃은 네트워크가 느린 것과 페이지가 바쁜 것을 구분해야 한다(밀려서 늦게 실행된 타이머로 도착한 응답을 버리지 않는다). · 검사 ci-artifact-cache-check
## P2107 - v59.21 - 스크리너 실행 보관 목록이 '불러오는 중'에 멈춤 · 교훈 정적 DOM에 남기는 진행 표시는 그 작업을 버리는 정리 단계에서 함께 지워야 한다. · 검사 ci-screener-auto-refresh-browser-check
## P2106 - v59.21 - 현금 저장이 입력한 금액 대신 저장돼 있던 금액을 저장함 · 교훈 지연 로드를 기다리는 입력 처리기는 기다리기 전에 입력값을 떠 둬야 한다(기다리는 동안 DOM이 다시 그려질 수 있다). · 검사 ci-portfolio-vault-e2e
## P2105 - v59.17 - 지연 로드된 AI 패널이 미리 채운 질문을 지움 · 교훈 지연 로드 브리지는 로드 전 호출을 로드 후와 같은 결과로 재생해야 한다(호출 사이의 DOM 상태 포함). · 검사 ci-ai-chat-public-route-browser-check · 파일 src/app/chat-loader.js
## P2104 - v59.08 - 시장 상태 추이 차트의 '기록 이전' 라벨이 좁은 빈 구간에서 y축 숫자와 겹침 · 교훈 차트 라벨은 이웃 라벨과 겹치지 않는다(viewport matrix svg text overlap). · 파일 src/ui/components/trend-chart.js
## P2103 - v58.84 - 테마 연구 브라우저 게이트가 CDN에 의존해 외부망이 막힌 환경에서 30초 시간 초과로 실패 · 교훈 브라우저 게이트는 고정 입력으로 재현 가능해야 한다(remote-blocked 네트워크 정책). · 파일 scripts/ci-theme-research-browser-check.mjs
## P2102 - v58.84 - 운영 알림이 깜빡이는 레인마다 닫혔다 다시 열려 알림이 쌓임 · 교훈 operations-slo 연속 2회 실패 알림 기준과 대칭인 복구 기준이 없었다. · 검사 ci-workspace-contract-check · 파일 scripts/ci-workspace-contract-check.mjs
## P2101 - v58.82 - 공용 Worker 오류 응답에 키 흔적이 남을 수 있음 · 원칙 R636 · 교훈 R636 비밀값은 어떤 출력에도 마스킹되어 나간다 — Worker 응답에도 같은 원칙 · 파일 worker/openai-contract.test.mjs
## P2100 - v58.82 - 수능일·개장일 KRX 시간 변경이 캘린더에 없음 · 원칙 R447 · 교훈 R447 거래 시간은 등록된 연간 캘린더에서만 온다 · 검사 ci-market-session-contract-check · 파일 scripts/ci-market-session-contract-check.mjs
## P2099 - v58.82 - 전각 티커·잘못된 목표가·손상된 관심목록 저장소 처리 · 교훈 입력 폼은 거절 이유를 그 칸에서 알린다; 저장 실패는 조용히 버리지 않는다. · 검사 ci-esm-core-unit-check · 파일 scripts/ci-esm-core-unit-check.mjs
## P2098 - v58.82 - 휴장일·주말·시간대 경계에서 날짜와 신선도가 틀림 · 교훈 신선도는 원천의 발행 주기 기준(AGENTS Freshness); 다른 지표의 숫자를 공식 계열 자리에 넣지 않는다. · 검사 ci-esm-core-unit-check · 파일 scripts/ci-esm-core-unit-check.mjs
## P2097 - v58.82 - 부분 실패가 좋은 자료를 덮거나 캐시를 무시함 · 교훈 생산자는 실패 시 마지막 정상 자료를 유지한다; 오류 응답은 오프라인과 같이 취급한다. · 검사 ci-esm-core-unit-check · 파일 sw.js, scripts/ci-esm-core-unit-check.mjs
## P2096 - v58.82 - 같은 IP를 쓰는 가족이 동시에 검색 답변을 받으면 네 번째 질문이 거절됨 · 교훈 공유 IP 가구(제품 대상: 가족·지인)가 정상 사용 중 거절되지 않아야 한다. · 파일 worker/openai-contract.test.mjs
## P2095 - v58.82 - 두 탭에서 포트폴리오를 고치면 나중 탭이 다른 탭의 변경을 지움 · 교훈 저장소 사본이 더 새로우면 오래된 메모리 사본으로 덮어쓰지 않는다. · 파일 js/aio-workspace.js
## P2094 - v58.82 - 외부 뉴스 제목과 가져온 백업의 통화 코드가 마크업으로 렌더링됨 · 교훈 외부 텍스트는 렌더링 지점에서 이스케이프한다; 가져오기는 입력 폼과 같은 규칙으로 검증한다. · 검사 ci-esm-core-unit-check · 파일 js/aio-kr-data.js, scripts/ci-esm-core-unit-check.mjs
## P2093 - v58.81 - 13F 레인의 파일 크기 초과가 시장 데이터 갱신 전체를 막음 · 원칙 R603 · 교훈 R603 (데이터 갱신 범위의 상태는 레인별로 격리) · 파일 public-data/masters/filings.json, scripts/ci-artifact-size-headroom-check.mjs
## P2092 - v58.80 - 이름을 입력하고 바로 Enter로 고르면 고른 종목의 후보 버튼이 검색칸 아래에 다시 생겼다 · 원칙 R726 · 교훈 R726
## P2091 - v58.80 - 한국 장 마감 뒤 상단 시세 칩이 '서버 10/23 마감, 시세 16종 · 한국 10/26 마감'으로 한국 마감을 종목 수 뒤에 붙였다 · 원칙 R726 · 교훈 R726 · 검사 ci-architecture-browser-check
## P2090 - v58.80 - 번역이 실패한 때 봉인된 시간대 묶음의 해외 헤드라인이 이틀 동안 영어로 남았다 · 원칙 R726 · 교훈 R726 · 검사 ci-esm-core-unit-check · 파일 scripts/fetch-data.mjs
## P2089 - v58.80 - 느린 3G 휴대폰에서 오늘 판정이 43초 뒤에야 보였고, 늦게 그려진 지수 카드·탭 줄이 읽던 화면을 밀었으며, 준비 전 탭은 무시됐다 · 원칙 R622, R726 · 교훈 R726 · 검사 ci-esm-core-unit-check, ci-version-check · 파일 js/aio-core.js, public-data/today-verdict.json
## P2088 - v58.80 - 종목 요약의 재무 칸이 SEC 기록을 받은 뒤에도 10~15초 동안 '불러오는 중'으로 되돌아갔다 · 원칙 R726, R728 · 교훈 R726
## P2087 - v58.80 - 같은 화면의 숫자가 서로 다른 기준·범위로 읽혔다: 반도체 카드 종목, 상대강도 기준, 유가 거리 단위, 맞춤 조건 결과 범위 · 원칙 R726 · 교훈 R726 · 검사 ci-esm-core-unit-check
## P2086 - v58.80 - 종목 검색이 한글 이름 후보를 숨겼고, 최근 검색·화면 이동 뒤 설명·확인 창이 고른 것과 다르게 움직였다 · 원칙 R726 · 교훈 R726 · 검사 ci-esm-core-unit-check
## P2085 - v58.80 - 산업 지도에서 뒤로 가기가 리서치 라이브러리를 떠났고, 떠 있는 설명 세 종류가 함께 열리거나 스크롤 중 저절로 열렸다 · 원칙 R723 · 교훈 R723 · 검사 ci-esm-core-unit-check · 파일 src/ui/components/popover.js
## P2084 - v58.80 - 스크리너 맞춤 조건 문장이 'RSI 30 이하', '3개월 수익률 20% 이상'을 알아듣지 못했다 · 원칙 R723 · 교훈 R723 · 검사 ci-esm-core-unit-check · 파일 scripts/ci-esm-core-unit-check.mjs
## P2083 - v58.80 - 지수 카드가 실패 뒤 다시 '불러오는 중'으로 돌아갔고, 가격 시각과 매매일지 날짜가 날짜 없이 또는 UTC로 적혔다 · 원칙 R2, R726 · 교훈 R726
## P2082 - v58.80 - 가격 방향 색이 차트 캔들과 반대였고, 0으로 반올림된 변화와 판정 막대까지 방향 색으로 칠해졌다 · 원칙 R3, R723, R727 · 교훈 R723 · 검사 ci-runtime-contract-check, ci-esm-core-unit-check · 파일 scripts/ci-esm-core-unit-check.mjs, scripts/ci-runtime-contract-check.mjs
## P2081 - v58.80 - 휴대폰·느린 망에서 첫 화면 결론이 늦고, 면책 막대·맨 위로 버튼이 본문을 가렸으며, 로딩 중 상태가 '자료 없음'처럼 읽혔다 · 교훈 AGENTS 제품 결정(데스크톱·모바일·아이패드 반응형 지원) — 휴대폰에서 결론이 늦고 고정 요소가 본문을 가렸다. · 검사 ci-esm-core-unit-check · 파일 index.html
## P2080 - v58.80 - 확인 대화상자의 Enter가 취소로 처리됐고, 관심 종목·뒤로 가기·접기·빈 상태가 사용자가 기대한 동작과 달랐다 · 교훈 P1604 role-button 소유자 규칙의 반대 방향 — 위임 핸들러가 안쪽 네이티브 컨트롤의 기본 동작을 가로챘다.
## P2079 - v58.80 - 같은 숫자가 화면마다 다른 기준·단위·자릿수로 읽혔고, 판정 문구가 지시처럼 읽혔다 · 교훈 AGENTS 제품 결정(종가 기준 점수, 매매 지시 금지) — 같은 값이 화면마다 다른 기준으로 보였고 판정 칩이 행동 지시처럼 읽혔다. · 검사 ci-esm-core-unit-check, ci-fiscal-quality-fixture · 파일 src/domain/shared/number.js
## P2078 - v58.80 - 초보자에게 내부 이름·영어·수식이 그대로 보였고, 관심 종목·검색·스크리너·두 탭·AI 패널의 상태가 서로 어긋났다 · 교훈 AGENTS 협업 원칙(초보자 언어, 원천 텍스트는 화면 밖) — 내부 식별자·제공자명이 본문에 노출됐다. · 검사 ci-esm-core-unit-check · 파일 src/data/watchlist-store.js
## P2077 - v58.80 - 숫자 입력이 말없이 비워지거나 터무니없는 값을 받았고, 휴대폰에서 표·메뉴·버튼이 손에 맞지 않았다 · 교훈 AGENTS 반응형 지원(데스크톱·모바일·아이패드) — 휴대폰 핵심 동작(수정·삭제, 닫기)이 손에 닿지 않았다. · 검사 ci-esm-core-unit-check, ci-portfolio-vault-e2e · 파일 src/domain/shared/numeric-input.js, src/ui/components/input-check.js
## P2076 - v58.80 - 판단 문장이 같은 화면의 근거·그림과 반대로 읽혔다 · 원칙 R726 · 교훈 R726 (한 이름은 한 길이·한 집합) 및 AGENTS 근거 없는 판정 금지 — 문장이 자기 근거와 다른 값을 말했다. · 검사 ci-esm-core-unit-check
## P2075 - v58.80 - 불러오는 중·받지 못함을 '없음'으로 말하는 화면이 남아 있었다 · 교훈 AGENTS 원천 없는 판정 금지 — 응답 전·실패를 '없음'으로 단정했다(P2068 loading≠absence 계열의 잔여). · 검사 ci-esm-core-unit-check · 파일 src/domain/content/data-state.js
## P2074 - v58.80 - 같은 이름의 숫자가 화면마다 다른 길이·집합·반올림으로 계산됐다 · 원칙 R572 · 교훈 R572 (비교는 같은 관측) — 같은 이름이 다른 길이·집합을 가리켰다. · 검사 ci-esm-core-unit-check, ci-fiscal-quality-fixture, ci-scenario-guidance-fixture · 파일 src/domain/market/market-windows.js
## P2073 - v58.80 - 주말에 달러 지수 하루 변화가 금요일 체결가와 금요일 정산가의 차이로 계산됐다 · 원칙 R572 · 교훈 R572 (비교는 같은 관측) — 변화율의 분모가 같은 세션의 다른 값이었다(P545·P1581·P2065와 같은 '다른 기준의 전일 종가' 계열). · 검사 ci-data-pipeline-contract-check, ci-history-field-time-contract · 파일 scripts/producer/quotes.mjs, scripts/ci-data-pipeline-contract-check.mjs
## P2072 - v58.80 - 느린 3G에서 screener.json과 SEC 요약 파일이 8초 제한에 끊겨 처음부터 다시 받기를 반복했다 · 교훈 네트워크 제한 시간은 '연결이 죽었다'를 판정해야 하며, 파일 크기와 회선 속도의 곱을 판정하면 안 된다. · 검사 ci-esm-core-unit-check, ci-artifact-cache-check · 파일 src/platform/http.js, src/data/artifact-cache.js, scripts/ci-esm-core-unit-check.mjs, scripts/ci-artifact-cache-check.mjs
## P2071 - v58.80 - '내 계획 점검'이 잘못된 입력을 거절해도 이전 계산 결과를 새 계획처럼 남겼다 · 교훈 거절된 입력 뒤에는 이전 결과를 현재 결과처럼 보이지 않는다. · 검사 ci-portfolio-vault-e2e · 파일 js/aio-ui.js, scripts/ci-portfolio-vault-e2e.mjs
## P2070 - v58.80 - 종목 화면의 '관심 종목에 추가'가 '추가 요청함'으로 바뀌고 '먼저 워치리스트를 선택하세요'만 남겼다 · 교훈 버튼은 실제 결과만 적는다; 행동을 막을 때는 그 자리에서 할 수 있는 다음 행동을 준다. · 검사 ci-out-of-universe-ticker-browser-check · 파일 js/aio-workspace.js, scripts/ci-runtime-contract-check.mjs
## P2069 - v58.80 - 없는 티커(AAPLL, SIVB, -100)를 검색하면 메모·관심 종목·AI 버튼이 있는 종목 화면이 열렸다 · 교훈 티커 추정 금지 — 입력 경로마다 같은 상장 확인 소유자를 쓴다. · 검사 ci-out-of-universe-ticker-browser-check · 파일 js/aio-core.js, scripts/ci-runtime-contract-check.mjs
## P2068 - v58.80 - 느린 연결에서 아직 도착하지 않은 자료를 '없음·보류'라는 최종 판정으로 보여 줬다 · 교훈 로딩 중과 자료 없음은 다른 상태다; 최종 판정 문구는 자료가 도착한 뒤에만 쓴다. · 검사 ci-runtime-contract-check · 파일 scripts/ci-runtime-contract-check.mjs
## P2067 - v58.80 - 거시 머리말의 다음 발표 날짜(10/28 FOMC)가 본문의 한국 시각(10/29 03:00)과 하루 어긋났다 · 교훈 같은 일정은 한 시계(한국 시각)로 화면마다 같은 날짜를 적는다. · 검사 ci-runtime-contract-check · 파일 js/aio-core.js, scripts/ci-runtime-contract-check.mjs
## P2066 - v58.80 - 원화 매수 단가로 넣은 한국 종목이 달러($70,000.00)로 저장·표시됐다 · 교훈 화면에 보이는 단위와 저장되는 단위는 한 출처에서 정한다. · 검사 ci-portfolio-vault-e2e · 파일 js/aio-workspace.js, scripts/ci-runtime-contract-check.mjs
## P2065 - v58.80 - WTI·브렌트유 만기 직전 며칠 동안 하루 변화율이 서로 다른 월물을 나눠 계산됐다 · 원칙 R572 · 교훈 R572 (비교는 같은 관측) — 변화율의 분자와 분모가 다른 계약이었다(P545·P1581과 같은 '다른 기준의 전일 종가' 계열). · 검사 ci-data-pipeline-contract-check · 파일 scripts/producer/quotes.mjs, scripts/ci-data-pipeline-contract-check.mjs
## P2064 - v58.80 - 테마 단계 소급 계산이 지금 구성 종목을 과거에 쓴다는 사실을 밝히지 않았고, 과거 판정의 미래 자료 불변성을 검사하는 게이트가 없었다 · 원칙 R697, R725, C11 · 교훈 R697 · 검사 ci-lookahead-check · 파일 scripts/ci-lookahead-check.mjs
## P2063 - v58.79 - 리서치 라이브러리 1024~1100px에서 본문이 약 140px 칸으로 눌림 · 교훈 반응형 구간 규칙은 같은 요소의 열 고정을 그 구간의 열 수와 함께 다시 정한다. · 파일 src/ui/styles/v2-research.css
## P2062 - v58.78 - 섹터 회전 그래프(RRG)의 이름이 서로 겹치고 꼬리가 엉켜 읽을 수 없었다 · 원칙 R571 · 교훈 R571
## P2061 - v58.78 - S&P 500 지도 타일에 수익률 색이 나오지 않고 크게 움직인 종목 글자가 사라졌다 · 원칙 R571 · 교훈 R571 · 검사 ci-esm-core-unit-check
## P2060 - v58.77 - AI 패널의 "웹검색 중" 안내가 답변이 끝난 뒤에도 그대로 남았다 · 원칙 R571 · 교훈 R571 · 검사 ci-ai-intelligence-contract-check
## P2059 - v58.77 - 지식 연구 dossier가 부분 문자열 매칭으로 무관한 근거를 연결했다(evaluation←SEC 재무제표 등) · 원칙 R718 · 교훈 R718 · 검사 ci-review-integrity-unit-check
## P2058 - v58.77 - FMP 성장률 요청 URL에 물음표가 두 번 들어가 API 키가 전달되지 않았다 · 원칙 R575 · 교훈 R575 · 검사 ci-review-integrity-unit-check
## P2057 - v58.77 - Cboe 풋콜 보존값이 이번 런의 수집 성공으로 운영 receipt에 기록됐다 · 원칙 R571 · 교훈 R571 · 검사 ci-review-integrity-unit-check
## P2056 - v58.77 - 지식 빌더가 import하는 helper·연구 패킷 27개를 바꿔도 생성물 parity 게이트가 선택되지 않았다 · 원칙 R589 · 교훈 R589 · 검사 ci-qa-pipeline-contract-check
## P2055 - v58.77 - 지식 화면이 서버가 참고용으로 제한한 LKG CPI·정책금리를 자동 갱신 현재값으로 표시했다 · 원칙 R570 · 교훈 R570 · 검사 ci-scenario-guidance-fixture
## P2054 - v58.77 - 무관한 근거 하나가 AI 답변의 현재 사건 문장 검사를 꺼 버렸고, 단위 없는 지수 수치는 검사를 빠져나갔다 · 원칙 R698 · 교훈 R698 · 검사 ci-ai-intelligence-contract-check
## P2053 - v58.77 - 최초 시장 스냅샷 읽기가 실패한 탭은 새 revision 알림이 와도 다시 읽지 않았다 · 원칙 R571 · 교훈 R571 · 검사 ci-esm-core-unit-check
## P2052 - v58.77 - 수렴 드라이버가 시간초과·승인대기 CI를 실패로 분류하지 않아 운영 job이 초록으로 끝났다 · 원칙 R593 · 교훈 R593 · 검사 ci-codex-structure-regression-fixture
## P2051 - v58.77 - 배포를 건너뛴 Pages 성공 run이 열린 Pages 장애 이슈를 복구로 닫았다 · 원칙 R657 · 교훈 R657 · 검사 ci-workspace-contract-check
## P2050 - v58.77 - 확장 스크리너 shard가 push 실패 뒤 rebase된 새 core와 다시 검증되지 않고 push됐다 · 원칙 R595 · 교훈 R595 · 검사 ci-data-pipeline-contract-check
## P2049 - v58.77 - 시장 온도계가 전 시장 동시 수집 실패를 지연으로 표시하지 못했고, Yahoo 요청에는 시간 상한이 없었다 · 원칙 R634 · 교훈 R634 · 검사 ci-esm-core-unit-check
## P2048 - v58.77 - 공식 CPI·PCE가 FRED보다 한 달 앞설 때 이전 달 변화량이 남고, 공식 읽기가 실패한 다음 런에는 기준월이 역행했다 · 원칙 R587 · 교훈 R587 · 검사 ci-data-pipeline-contract-check
## P2047 - v58.76 - 텔레그램 요약이 14일 창(약 2,400건)을 잃고 직전 커서 이후 약 100건만 게시했다 · 원칙 R262 · 교훈 R262 · 검사 ci-data-pipeline-contract-check · 파일 public-data/telegram-digest.json
## P2046 - v58.75 - 접어 두려던 도구들이 개발자 모드에서만 보였다 · 원칙 R705 · 교훈 R705
## P2045 - v58.75 - "돌파 관찰" 프리셋이 피벗 근접 감시 목록을 통째로 뺐다 · 교훈 없음 · 검사 ci-screener-workbench-contract
## P2044 - v58.75 - 같은 테마의 1개월 수익률이 생산자 문장과 화면 계산에서 달랐다 · 원칙 R603 · 교훈 R603 · 검사 ci-scenario-guidance-fixture
## P2043 - v58.75 - 분배일 수가 시장 상태와 시장 폭에서 다르게 나왔다 · 원칙 R723 · 교훈 R723 · 검사 ci-regime-scenarios-fixture
## P2042 - v58.75 - 도움말 기준표와 거시 문장이 실제 판정 규칙과 다르게 읽혔다 · 원칙 R723 · 교훈 R723 · 검사 ci-capability-claim-contract-check, ci-regime-scenarios-fixture
## P2041 - v58.75 - 투자 심리 가격 온도의 "RSI 14일 11"이 실제 RSI로 읽혔다 · 원칙 R670 · 교훈 R670 · 검사 ci-esm-core-unit-check
## P2040 - v58.75 - 텔레그램 글의 대표 꼬리표가 내용과 다르게 나왔다 · 원칙 R722 · 교훈 R722 · 검사 ci-data-pipeline-contract-check
## P2039 - v58.75 - 뉴스에 관련 없는 시나리오 꼬리표가 붙었고, 첫 로드 때는 하나도 붙지 않았다 · 원칙 R697 · 교훈 R697 · 검사 ci-esm-core-unit-check
## P2038 - v58.75 - 브리핑 7일 일정의 실적 행에 EPS 예상이 보이지 않았고 일부 실적이 빠졌다 · 원칙 R603 · 교훈 R603 · 검사 ci-esm-core-unit-check
## P2037 - v58.75 - 매매 지시 차단 장치가 가격이 붙은 명령문을 통과시켰다 · 원칙 R724 · 교훈 R724 · 검사 ci-ai-intelligence-contract-check · 파일 scripts/ci-ai-intelligence-contract-check.mjs
## P2036 - v58.75 - AI 도우미가 보고 있는 종목을 받지 못했고, 보유 내역 없이 포트폴리오 맥락이 있다고 알렸다 · 원칙 R131 · 교훈 R131 · 검사 ci-ai-intelligence-contract-check
## P2035 - v58.74 - 다음 이벤트 날짜가 화면마다 미국 날짜와 한국 시각으로 섞여 나왔다 · 원칙 R723 · 교훈 R723
## P2034 - v58.74 - 거시 교차로가 정책금리 하단을 '상단 - 0.25'로 가정했다 · 원칙 R689 · 교훈 R689
## P2033 - v58.74 - 뉴스 제목 번역이 시장 용어를 다른 뜻으로 옮겼다(Treasury Haven → '재정 예금 안정성') · 원칙 R702 · 교훈 R702 · 검사 ci-data-pipeline-contract-check · 파일 scripts/ci-data-pipeline-contract-check.mjs
## P2032 - v58.74 - 공포·탐욕 10/16 종가가 주말 실시간 값(18)으로 덮여 공식 과거 기록(22.07)과 달랐다 · 원칙 R720 · 교훈 R720 · 검사 ci-esm-core-unit-check · 파일 public-data/history.json
## P2031 - v58.74 - 테마 상세가 하루 수익률 차이를 '상대 모멘텀 우세'·'상대 약세'로 단정 · 원칙 R689 · 교훈 R689
## P2030 - v58.74 - 뉴스 메타 줄이 지금 시나리오에 없는 갈래 이름('신용 경색 시나리오' 등)을 붙임 · 원칙 R689 · 교훈 R689
## P2029 - v58.74 - 테마 강도 카드가 P2017 뒤에도 하위 그룹 중앙값의 중앙값을 써 같은 화면 표와 숫자가 다름 · 원칙 R689 · 교훈 R689
## P2028 - v58.74 - 종목 요약이 흐름을 이끈 쪽을 섹터와 테마 반대로 적음 · 원칙 R689 · 교훈 R689
## P2027 - v58.74 - 순이익률 문장이 두 해 모두 적자인 기업에 '남는 이익이 줄었다'고 쓰고 흑자·적자 전환을 구분하지 않음 · 원칙 R689 · 교훈 R689
## P2026 - v58.74 - 섹터 흐름 목록이 반도체 ETF(SMH)를 11개 섹터와 같은 순위에 넣음 · 원칙 R689 · 교훈 R689
## P2025 - v58.74 - 화면 문구 생성기가 '(으)로' 자리표시자·U+2212 음수·'+0.0' 부호를 그대로 노출 · 원칙 R723 · 교훈 R723 화면 숫자·조사·단위는 공용 헬퍼로 만들고, 렌더된 문구 린트가 지킨다 · 검사 ci-rendered-copy-lint-check, ci-esm-core-unit-check · 파일 src/domain/shared/number.js, scripts/ci-rendered-copy-lint-check.mjs
## P2024 - v58.74 - AI 해설이 다음 주 대형 실적 날짜와 헤드라인 날짜를 틀리게 씀 · 원칙 R687 · 교훈 R687
## P2023 - v58.74 - ROE 문장이 자기자본이 늘어난 적자 기업에 '순손실로 자본이 줄어든 해'라고 씀 · 원칙 R689 · 교훈 R689
## P2022 - v58.74 - 거시 '1년 전보다'가 1년이 아닌 구간과 비교 · 원칙 R683 · 교훈 R683
## P2021 - v58.74 - 도움말 판정 기준표와 HY 설명이 실제 판정 규칙과 다름 · 원칙 R688 · 교훈 R688
## P2020 - v58.74 - '지금 흐름' 전환 카드의 반증 조건이 이미 충족된 채 전환이 유지되고, 시장 폭이 약해졌다고 단정 · 원칙 R713 · 교훈 R713
## P2019 - v58.74 - 종목 요약 재무 칸이 불러오는 중인 재무를 'SEC 연간 공시 없음'으로 표시 · 원칙 R709 · 교훈 R709
## P2018 - v58.74 - 테마 순위 변화 라벨이 그 주 흐름과 반대 방향을 말함 · 원칙 R707 · 교훈 R707
## P2017 - v58.74 - 테마 행 수치를 하위 그룹 중앙값의 중앙값으로 계산해 작은 그룹이 테마 전체 숫자를 정함 · 원칙 R685 · 교훈 R685
## P2016 - v58.74 - 이스라엘 총리 성명 텔레그램 글이 '한국장'으로 분류됨 · 원칙 R722 · 교훈 R722
## P2015 - v58.74 - AI 해설 기준 표시가 미 10년물 종가를 '장외 시세'로 표시 · 원칙 R713 · 교훈 R713
## P2014 - v58.74 - AI 해설 문장 끝에 '[]'와 '[;]'가 남음 · 원칙 R718 · 교훈 R718
## P2013 - v58.74 - Cboe 풋콜 수집 실패가 정적 데이터 계약을 깨 데이터 갱신 전체를 막음 · 원칙 R721 · 교훈 R721
## P2012 - v58.74 - 금요일 17시(ET) 이후 환율·선물 시세를 장중으로 분류해 데이터 갱신이 거부됨 · 원칙 R720 · 교훈 R720
## P2011 - v58.72 - history 세션 정리가 뒤쪽 행의 확정 종가를 보지 못해 전일 종가 읽기가 확정 값을 덮을 수 있음 · 원칙 R423 · 교훈 R423 · 검사 ci-history-session-model-check
## P2010 - v58.72 - 번역 헤드라인에 베트남어 단어가 섞여 게시됨 · 원칙 R702 · 교훈 R702
## P2009 - v58.72 - AI 해설이 코스피 장중 4% 급락 뒤 반등한 날을 '장중 큰 움직임은 없고'라고 씀 · 원칙 R713 · 교훈 R713
## P2008 - v58.72 - 금리·환율의 곡선 움직임 20거래일 구간이 옆에 그린 공식 곡선보다 하루 늦게 끝남 · 원칙 R715 · 교훈 R715
## P2007 - v58.72 - AI 해설에 증거 id를 지운 자리의 빈 괄호 '()'가 남음 · 원칙 R718 · 교훈 R718
## P2006 - v58.72 - 재개된 13D/G 이벤트로 filing-discovery.json이 용량 예산을 넘어 데이터 갱신을 막음 · 원칙 R717 · 교훈 R717
## P2005 - v58.72 - producer-dry-run 스크리너 레인이 직전 게시본의 세션 날짜에 막혀 데이터 갱신 전체를 멈춤 · 원칙 R720 · 교훈 R720
## P2004 - v58.71 - history 검사가 비어 있는 전일 종가를 0으로 읽어 새 코드의 첫 데이터 갱신을 막음 · 원칙 R720 · 교훈 R720 · 검사 ci-history-field-time-contract-check
## P2003 - v58.71 - 실제 30% 넘는 급등락 종목이 빠지고, 서울 외 거래소 전일 종가가 두 세션 전이 되며, 세션 종가가 자기 행을 놓치면 사라짐 · 원칙 R423 · 교훈 R423 · 검사 ci-data-pipeline-contract-check
## P2002 - v58.71 - 13F 발행사 집계가 직전 분기를 빠뜨리고 날짜가 고정되며, 이력 분기는 정정 재합성·대조가 되지 않음 · 원칙 R439 · 교훈 R439
## P2001 - v58.71 - 13F 단계 실패가 시장·뉴스 커밋까지 막고, 격리 레인은 기한 없이 이어짐 · 원칙 R721 · 교훈 R721
## P2000 - v58.71 - 막힌 해설이 같은 입력으로 30분마다 모델을 두 번씩 다시 부름 · 교훈 없음 — 비용 결함 · 검사 ci-data-pipeline-contract-check
## P1999 - v58.71 - HY 스프레드 수준과 변화폭의 날짜가 어긋나고, 거시 증거 출처가 모두 FRED로 표시되며, 코스피·WTI 큰 움직임 줄이 세션을 건너뜀 · 원칙 R332 · 교훈 R332 · 검사 ci-data-pipeline-contract-check
## P1998 - v58.71 - breadth가 미국 장 없는 날에 빈 행을 만들고, 지난 세션 종목을 오늘 등락에 섞음 · 원칙 R423 · 교훈 R423
## P1997 - v58.71 - 수집기 작은 결함 다섯 건(이탈 종목 잔류, 네트워크 재시도, 13F 기간 묶음, IPO 실패, Nasdaq 상태 유실) · 교훈 없음 — 개별 결함 · 검사 ci-13f-currentness-check
## P1996 - v58.71 - 백테스트 달력이 한국 휴일인 미국 거래일을 빠뜨림 · 원칙 R423 · 교훈 R423 · 검사 ci-data-pipeline-contract-check
## P1995 - v58.71 - SEC 재무가 새 10-Q·10-K 공시를 최대 28일 늦게 반영함 · 교훈 없음 — 갱신 신호 부재 · 검사 ci-data-pipeline-contract-check
## P1994 - v58.71 - 한국 데이터 장애 하나가 스크리너 전체 갱신을 막음 · 원칙 R721 · 교훈 R721 · 검사 ci-data-pipeline-contract-check
## P1993 - v58.71 - 텔레그램 채널의 첫 페이지가 비어도 수집 성공으로 집계됨 · 원칙 R441 · 교훈 R441
## P1992 - v58.71 - 오래된 공식값이 더 새 FRED 값을 덮고, 세션 경계·달 경계·먼 달 뉴스에서 판정이 어긋남 · 원칙 R423 · 교훈 R423
## P1991 - v58.71 - 물가 지표의 비교 달 공백이 FRED 전체를 낡게 만들고, 오래된 변화폭과 3개월 연율 인용이 해설을 막음 · 원칙 R332 · 교훈 R332 · 파일 public-data/macro-history.json
## P1990 - v58.71 - history 필드 수정 기록이 두 읽기 사이를 왕복함 · 원칙 R423 · 교훈 R423 · 검사 ci-history-field-time-contract-check · 파일 scripts/ci-history-field-time-contract-check.mjs
## P1989 - v58.71 - 스크리너 갱신이 공유 파생 파일 충돌로 실패하고 그 주기를 버림 · 원칙 R255 · 교훈 R255 · 파일 public-data/operations-status.json
## P1988 - v58.71 - 스크리너가 UTC 자정 무렵 실행에서 하루 전 세션을 다시 게시함 · 원칙 R423 · 교훈 R423 · 검사 ci-data-pipeline-contract-check
## P1987 - v58.71 - 대량 보유(13D/G) 공시 수집이 2024-12-17에서 멈춤 · 교훈 없음 — 원천(SEC) 서식명 변경 · 검사 ci-13f-currentness-check · 파일 scripts/ci-13f-currentness-check.mjs
## P1986 - v58.71 - 레인 격리가 되돌린 뉴스에 새 주기 이름을 붙이고, 검증되지 않은 AI 해설을 '직전 검증본'으로 다시 게시할 수 있었음 · 원칙 R721 · 교훈 R721 · 검사 ci-data-pipeline-contract-check · 파일 scripts/ci-data-pipeline-contract-check.mjs
## P1985 - v58.71 - 브리핑 등락 막대가 다른 날의 종가를 같은 날처럼 나란히 보여 줌 · 원칙 R683 · 교훈 R683 · 검사 ci-data-pipeline-contract-check
## P1984 - v58.71 - 텔레그램 분류기가 달러 가격 글을 모두 거시로, 자사주 매입을 내부자 거래로 분류하고 수치 데이터 글이 선별 하한 아래로 빠짐 · 원칙 R722 · 교훈 R722 채널 글의 분류·선별은 글이 담은 수치를 기준으로도 판단한다 · 검사 ci-data-pipeline-contract-check
## P1983 - v58.70 - 보조 레인 검사 하나나 브라우저 CI 설치 장애가 데이터 게시 전체를 막음 · 원칙 R721 · 교훈 R721 보조 레인 실패는 그 레인만 격리하고, 데이터 전용 커밋은 데이터 검사로 인증한다 · 검사 ci-data-pipeline-contract-check, ci-artifact-semantics-check, ci-qa-pipeline-contract-check
## P1982 - v58.69 - 장중 뉴스 상한을 12로 올렸는데 데이터 산출물 검사가 6에 고정돼 데이터 갱신이 막힘 · 원칙 R720 · 교훈 R720 수정마다 HEAD에서 실패하는 음성 대조와 양성 대조를 둔다 · 파일 src/domain/news/stories.js
## P1981 - v58.69 - 미국 일봉이 빈 세션이 history에 영구 구멍으로 남고, 1일 변화가 2거래일 변화로 표시됨 · 원칙 R423 · 교훈 R423 일별 시계열에는 완료된 시장 세션 값만 저장한다 · 검사 ci-data-pipeline-contract-check
## P1980 - v58.69 - 시세 생산자가 빈 일봉을 버려 직전 종가를 두 세션 전 값으로 잡음 · 원칙 R423 · 교훈 R423 일별 시계열에는 완료된 시장 세션 값만 저장한다 · 검사 ci-data-pipeline-contract-check
## P1979 - v58.68 - 시황 생성기의 직전 세션 큰 움직임이 코스피·WTI만 다루고, 빠진 세션을 하루 변화로 계산함 · 원칙 R720 · 교훈 R720 수정마다 HEAD에서 실패하는 음성 대조와 양성 대조를 둔다 · 검사 ci-esm-core-unit-check, ci-data-pipeline-contract-check
## P1978 - v58.68 - history 백필이 장중 컷으로 남은 행을 확정 종가로 덮지 않아 10/21 미국 종가가 빠짐 · 원칙 R720 · 교훈 R720 수정마다 HEAD에서 실패하는 음성 대조와 양성 대조를 둔다 · 검사 ci-history-field-time-contract-check
## P1977 - v58.66 - 의미 게이트가 증거 계층(evidenceQuotes)을 읽지 않아, 해석이 SMH·지수 선물을 인용하면 갱신 전체가 거부됨 · 원칙 R720 · 교훈 R720 게이트는 실제 산출물 형태로 음성 대조를 확인해야 한다
## P1976 - v58.65 - 본문에 괄호 없이 쓰인 프롬프트 라벨(METRIC_EVIDENCE id)이 정리되지 않아 시장 해석 전체가 차단됨 · 원칙 R720 · 교훈 R720 같은 결함 클래스의 다른 형태까지 음성 대조로 확인한다 · 검사 ci-data-pipeline-contract-check
## P1975 - v58.65 - FRED 장애 때 공식 1차 출처가 값을 바꿔도 신선도 표시가 stale로 남아 14시간 동안 시장 데이터 게시가 막힘 · 원칙 R628 · 교훈 R628 결측·대체값은 출처와 상태가 함께 이동해야 한다 · 검사 ci-artifact-semantics-check
## P1974 - v58.65 - CI 브라우저 샤드의 Playwright 설치 재시도가 남은 apt 잠금에 막혀 10/21 17:48 이후 어떤 커밋도 배포되지 않음 · 원칙 R720 · 교훈 R720 게이트는 음성 대조로 실패를 확인해야 한다(재시도 경로가 실제로 다시 시도하는지 확인되지 않았다)
## P1973 - v58.64 - 감사 결함 클래스의 다른 발생: NOT 조건 설명, 포트폴리오 입력 삭제, 한국 시세 null 예외, CIK 전체 대조 부재 · 원칙 R628, R663 · 교훈 R628 결측은 0도 조건 충족도 관측값도 아니다; R663 종목은 정확한 등록 일치로만 · 검사 ci-architecture-audit-regression-fixture · 파일 public-data/sec-fundamentals-summary.json
## P1972 - v58.64 - AI 채팅 헤더의 자산 간 상관(computeCrossAssetCorrelation)이 항상 '데이터 부족'인 죽은 계산 · 원칙 R628 · 교훈 R628 결측은 조건도 구간도 관측값도 만족시키지 않는다(존재 검사만으로 통과시키지 않는다)
## P1971 - v58.64 - 시장 가이드가 분기 수 집계를 '비용이 작은 쪽'으로 표현하고, 같은 원인을 나눠 쓴 분기에 선택이 흔들림 · 원칙 R265 · 교훈 R265 외부 도구·이론과 같다고 주장하면 그 정의와 정확히 일치 · 검사 ci-architecture-audit-regression-fixture
## P1970 - v58.64 - 산출물 캐시가 소유자를 fetch 함수 이름으로 식별해 루트 간 혼합·강제 새로고침 누락 · 원칙 R632 · 교훈 R632 입력/읽기 계약 일치 · 검사 ci-artifact-cache-check · 파일 scripts/ci-artifact-cache-check.mjs
## P1969 - v58.64 - 조건부 통계 READY가 같은 표본의 반복·겹치는 결과 창을 독립 표본으로 셈 · 원칙 R706 · 교훈 R706 과거 빈도는 겹치지 않는 사례로 센다 · 검사 ci-conditional-evidence-contract, ci-architecture-audit-regression-fixture · 파일 scripts/ci-conditional-evidence-contract.mjs
## P1968 - v58.63 - follow-through의 '연중'·'52주 저점'이 2년치 생산자 시계열 전체로 계산됨 · 원칙 R713 · 교훈 R713 판정 이름은 그 이름을 정의하는 조건이 있을 때만 붙인다 · 검사 ci-architecture-audit-regression-fixture · 파일 scripts/ci-architecture-audit-regression-fixture.mjs
## P1967 - v58.63 - Worker가 이미 상류로 보낸 요청의 실패에도 쿼터 예약을 되돌림 · 교훈 공용 AI 월예산 정책(AGENTS 2026-10-11)
## P1966 - v58.63 - 게이트 오라클 결함: 결함을 재현한 입력에서도 통과하던 QA 러너·원장·CSP·접근성·추적·생산자 게이트 · 원칙 C14, C1, C4, C7, C6, C10, C3, R712, R719 · 교훈 R712 게이트 지표는 서식 변경으로 만족되지 않는다 · 검사 ci-qa-runner-behavior-check, ci-record-fix-check, ci-ledger-integrity · 파일 index.html · 관련 P797, P799
## P1965 - v58.63 - 레거시 UI 상태 경쟁: 관심목록 대상, 한국 테마 필터, 위험 패널 재진입, 포커스, 힌트 데이터, 저장소 예외, SW 캐시 범위 · 원칙 C01, C09, R628 · 교훈 R628 (5) 한 렌더러의 예외가 다음 렌더를 취소하지 않도록 호출 경계를 둔다 · 검사 ci-architecture-contract-check
## P1964 - v58.63 - 기준·범위 불일치: 시장 읽기, 실적 주간, 회계연도, 포트폴리오 읽기, 즉석 종목 캐시, 권리, 거시 갈림길, 화면 연결 · 원칙 R671, R340 · 교훈 R671 현재성 라벨은 관측·달력에서 한 presenter로, R340 필수 입력의 의미·기준일·coverage가 갖춰질 때만 결론 표시 · 검사 ci-architecture-audit-regression-fixture, ci-esm-core-unit-check, ci-review-integrity-unit-check · 파일 scripts/ci-architecture-audit-regression-fixture.mjs
## P1963 - v58.63 - 결측·부분 자료가 0 또는 외삽 값으로 표시되는 클래스(한국 테마, 포트폴리오 30일, 차트, 테마 등락, 지수 실적, 매매일지, 코스피 스트레스, 기준금리) · 원칙 C07, C08, C13, R628, R706 · 교훈 R628 결측은 조건도 구간도 관측값도 만족시키지 않는다, R706 과거 빈도는 겹치지 않는 사례로 센다 · 검사 ci-architecture-audit-regression-fixture, ci-esm-core-unit-check · 파일 scripts/ci-architecture-audit-regression-fixture.mjs
## P1962 - v58.63 - 스크리너 의미 오류: NOT 하위 필드 식별, 상수 팩터 '독립 신호', 평가 가격, 문장 조건의 OR·반대 방향·원화 단위 · 원칙 R586, R628 · 교훈 R586 결측 팩터는 중립값이 아니다, R628 결측은 조건을 만족시키지 않는다 · 검사 ci-architecture-audit-regression-fixture, ci-esm-core-unit-check · 파일 scripts/ci-architecture-audit-regression-fixture.mjs
## P1961 - v58.63 - SEC CIK 대조표 10건이 다른 발행사를 가리켜 사업 설명·8-K가 남의 회사 자료로 표시 · 원칙 R663 · 교훈 R663 종목은 정확한 등록 일치로만 해석하고 추측하지 않는다 · 검사 ci-architecture-audit-regression-fixture · 파일 scripts/ci-architecture-audit-regression-fixture.mjs
## P1960 - v58.63 - AI 답변 경계: 계획 파싱 실패 경로의 현재 사건 문장, 행동 제안 게이트, 상태 확인·취소·종가 기준 전달 · 원칙 R628 · 교훈 R628 계열 정직성(미확인 현재 값·사건은 게시하지 않는다), AI 답변 단일 파이프라인 규칙 · 검사 ci-architecture-audit-regression-fixture, ci-ai-premise-check · 파일 scripts/ci-architecture-audit-regression-fixture.mjs
## P1959 - v58.62 - 시장 해석이 반도체·미국 지수 선물·아시아 움직임을 근거로 쓸 수 없었다 · 교훈 P1093(근거는 발행 산출물에서) 자체는 지켰지만, 해석이 설명해야 할 시장의 근거가 그 산출물에 없었다 — 설명 대상과 근거 집합이 어긋난 연결 결손(소유자 2026-10-21: 정보·데이터 연결이 계속 빠진다). · 검사 ci-market-snapshot-contract-check, ci-data-pipeline-contract-check · 파일 src/data/contracts/market-snapshot.js, scripts/fixtures/market-analysis-evidence-tier-20261021.json, scripts/ci-market-snapshot-contract-check.mjs, scripts/ci-data-pipeline-contract-check.mjs
## P1958 - v58.61 - 뉴스 피드 'Google News - Market movers'가 10/19부터 68회 연속 0건 — 시장 움직임 설명 기사가 묶음에 들어오지 못함 · 교훈 피드는 매 실행 사용 가능한 기사를 내야 한다(P1504 피드 상태)
## P1957 - v58.60 - 검증 통과한 시장 해석에 '(METRIC_EVIDENCE:', '(REGIME_CONTEXT)', '(MARKET_DRIVERS)' 같은 프롬프트 내부 표기가 그대로 보임 · 교훈 화면에 내부 식별자·출처 표기 금지(출처는 접힘) · 검사 ci-data-pipeline-contract-check
## P1956 - v58.60 - SEC 공시 요약 투영이 1 MiB 상한을 넘어 refresh-screener가 두 번 연속 실패, 한국 10/21 종가와 스크리너가 갱신되지 않음 · 교훈 1 MiB 공개 투영 상한(P1470/P1632) — 상한 근처 여유 확보 · 검사 ci-esm-core-unit-check
## P1955 - v58.59 - 해석 본문이 막힌 날 새 날의 한 문장 후보가 버려져 전날 문장이 아침 내내 유지 · 교훈 하루 한 문장 계약(v57.71) — 새 날은 새 문장 · 검사 ci-data-pipeline-contract-check
## P1954 - v58.59 - 10/21 00:22Z부터 모든 시장 해석 시도가 검증기의 자기 근거 오독으로 차단 · 교훈 검증기는 프롬프트가 준 근거와 같은 기준으로 판정한다(시장 해석 계약) · 검사 ci-data-pipeline-contract-check · 파일 scripts/fixtures/market-analysis-20261021.json
## P1953 - v58.58 - 미국 10/20 종가가 오른 뒤에도 그날 아침 코스피 -3.73%가 오늘의 한 문장을 '오늘의 하락'으로 고정 · 교훈 판정과 같은 방향의 문장(오늘의 한 문장 계약) · 검사 ci-data-pipeline-contract-check
## P1952 - v58.57 - 자료 갱신 릴리스가 병합 커밋으로 검증된 코드를 '미검증'으로 거부 · 교훈 검증 게이트는 '같은 코드가 테스트됐는가'를 확인해야지 특정 SHA 하나에 CI가 붙었는지만 보면 안 된다. · 파일 .github/workflows/ci.yml
## P1951 - v58.56 - 스크리너 프리셋 전환이 '실행 통과만'을 꺼서 탈락 행이 섞임 · 교훈 표의 범위(무엇을 보여 줄지)와 표시 필터(그 안에서 무엇을 거를지)를 같은 초기화로 다루지 않는다. · 검사 ci-screener-extended-browser-check · 파일 scripts/ci-screener-extended-browser-check.mjs
## P1950 - v58.54 - producer dry run 게이트가 벽시계로 뉴스 주기를 판정해 23:00Z 경계 뒤 정기 갱신 전까지 실패함 (923cabb 배포 차단) · 교훈 CI 게이트는 벽시계·데이터 나이에 따라 결과가 바뀌면 안 된다(P1940과 같은 계열). · 파일 scripts/ci-producer-dry-run.mjs, public-data/data.json, scripts/lib/producer-dry-run-fetch.mjs, scripts/qa-runner.mjs
## P1949 - v58.52 - 헤드라인 번역이 Anthropic을 '인간형 AI'로, $45 billion을 '4,500억 달러'로 옮김 · 교훈 출처 문장을 바꾸지 않는 번역 · 검사 ci-data-pipeline-contract-check · 파일 scripts/producer/market-narrative.mjs
## P1948 - v58.52 - 종목 화면의 '이 테마의 시나리오 →'(한국 테마)가 테마 화면 맨 위로만 가고 상세가 닫혀 있음 · 교훈 링크는 도착한 화면에서 대상을 연다 · 검사 ci-runtime-contract-check
## P1947 - v58.52 - 스크리너 'MS' 검색이 0행, 'NV' 검색이 MSFT·MU·AMD까지 반환 · 교훈 검색은 표시 필터 안에서 일관되게 동작 · 검사 ci-screener-workbench-contract · 파일 src/ui/pages/screener.js
## P1946 - v58.52 - 모든 화면 상단 시장 상태 바가 퇴역한 0~100 스윙 점수('52 · 중립 · 신호 혼재')를 보임 · 교훈 한 화면 한 판정 · 근거 없는 점수 표시 금지(AGENTS) · 검사 ci-runtime-contract-check · 파일 js/aio-pages.js, src/domain/briefing/market-read.js
## P1945 - v58.52 - 실적 일정이 시각·알파벳 순으로 잘려 넷플릭스·메타·테슬라 대신 EFX·GPC·HAS가 보임 · 교훈 일정은 시장을 움직이는 순서로 고른다 · 검사 ci-esm-core-unit-check · 파일 src/domain/briefing/schedule.js
## P1944 - v58.52 - 코스피 -3.73% 반등 실패일에 오늘의 한 문장이 '소진·회복' 바닥 프레임으로 나옴 · 교훈 판정과 같은 방향의 문장(오늘의 한 문장 계약) · 검사 ci-data-pipeline-contract-check · 파일 scripts/producer/market-narrative.mjs
## P1943 - v58.52 - 한국 종목 종가를 넥스트레이드 20:00 통합가로 덮어써 일간 등락률이 틀림 (SK하이닉스 -4.2%가 -7.1%로) · 교훈 종가 기준 점수(AGENTS) — KRX 종가가 한국 종목의 종가다 · 검사 ci-esm-core-unit-check · 파일 scripts/producer/kr-exchange.mjs
## P1942 - v58.51 - 검증에 실패한 AI 답변 계획을 claim 묶음으로 읽어 '수치 주장을 제외했다'는 잘못된 안내 표시 · 원칙 R312 · 교훈 R312 구조화 claim 검증 · 파일 js/aio-core.js, js/aio-tests.js
## P1941 - v58.50 - 접근성 매트릭스가 24px 최소 높이를 갖춘 타임라인 뉴스 링크를 부동소수점 오차로 작은 클릭 영역으로 판정함 · 교훈 CI 게이트는 데이터 내용·배치에 따라 결과가 바뀌면 안 되고, 레이아웃 측정값은 부동소수점 오차를 허용해 비교한다.
## P1940 - v58.49 - screener-extended·entity-quality 게이트가 벽시계와 지연 로드된 Chart.js에 의존해 미국 장 마감 뒤 빨갛게 됨 · 교훈 CI 게이트는 벽시계·데이터 나이·비동기 로드 순서에 따라 결과가 바뀌면 안 된다.
## P1939 - v58.48 - 한국 테마 상세가 테마 제목·종목명·촉매 문구를 이스케이프 없이 innerHTML에 씀 · 교훈 innerHTML에 넣는 데이터 유래 문자열은 항상 이스케이프한다. · 파일 js/aio-kr-data.js
## P1938 - v58.47 - 테마 상세를 닫은 뒤 두 번째 재렌더에서 키보드 포커스가 페이지 본문으로 떨어짐 · 교훈 WCAG 2.4.3 포커스 순서: 닫힌 대화 상자는 포커스를 연 요소로 돌려주고, 재렌더가 그것을 빼앗지 않는다. · 검사 ci-reference-adoption-browser-check · 파일 src/ui/pages/themes.js
## P1937 - v58.45 - v58.43 순위 기록 판정 문장이 유의한 음의 IC를 "우연과 구분되지 않음"으로 쓰고, 표본 수·판정 범위를 잘못 말함 · 교훈 근거 문장은 판정이 실제로 말하는 방향·표본·범위만 말한다. · 검사 ci-market-guide-fixture · 파일 src/domain/guide/lessons.js, src/ui/pages/screener.js, src/ui/components/screen-lessons.js, scripts/ci-market-guide-fixture.mjs
## P1936 - v58.44 - 월간 거시 일정 검토가 이미 지난 날짜 차이만으로 9개 일정을 '다름'으로 보고하고 닫힌 검토 이슈를 다시 열 수 있음 · 교훈 자동 검토 알림은 실제로 화면이나 앞으로의 일정이 달라질 때만 사람을 부른다. · 검사 ci-macro-calendar-review-contract-check · 파일 scripts/ci-macro-calendar-review-contract-check.mjs
## P1935 - v58.40 - 갱신 커밋이 사람의 병합과 부딪히면 그 회차 데이터가 통째로 빠지고, 수렴 대기 뒤에 늦게 끝난 데이터 CI 실패는 6시간 뒤에야 알려짐 · 교훈 데이터 자동화는 사람의 병합과 충돌해도 회차를 잃지 않고, 실패는 다음 회차 안에 알린다. · 검사 ci-codex-structure-regression-fixture, ci-data-continuity-check · 파일 scripts/ci-codex-structure-regression-fixture.mjs, scripts/ci-data-continuity-check.mjs
## P1934 - v58.37 - 한국 종목의 테마 링크가 미국 테마를 열거나 아무것도 열지 않음 · 원칙 R672 · 교훈 R672 (한국 테마 이름·구성은 한 소유자; KRX 종목은 한국 테마 상세로 연결) · 검사 ci-esm-core-unit-check · 파일 src/ui/components/stock-read.js, src/ui/navigation/theme-detail.js
## P1933 - v58.36 - 기존 감사의 미해결 결함: 백테스트 기준 통화 가중이 현지 통화로 표류, 진행 중인 달을 완결 월로 집계, 미확인 거래소 접미사를 달러로 처리, 장중(REGULAR) 값을 종가로 AI 근거에 전달 · 교훈 데이터 정직성(미확인 통화는 기준 통화가 아니다, 장중 값은 종가가 아니다) · 검사 ci-esm-core-unit-check · 파일 src/domain/portfolio/backtest.js, src/domain/portfolio/fx.js, scripts/lib/market-analysis-validate.mjs
## P1932 - v58.35 - 주말 'skip' 갱신 실행이 열린 실패 알림을 복구로 닫고 연속 실패 횟수를 초기화함 · 교훈 실패 알림은 실제 작업이 성공했을 때만 복구로 닫는다; 건너뛴 실행은 상태 증거가 아니다. · 검사 ci-workspace-contract-check, ci-codex-structure-regression-fixture, ci-producer-dry-run · 파일 src/domain/news/report-verification.js, scripts/producer/ai-usage.mjs, scripts/ci-workspace-contract-check.mjs, scripts/ci-codex-structure-regression-fixture.mjs, scripts/ci-producer-dry-run.mjs
## P1931 - v58.32 - 근거 없는 숫자와 잘못된 라벨: 포트폴리오 금리·유가 스트레스, 후행 P/E를 'Forward P/E'로 표기, 스톡그랜트를 내부자 매수로 집계, 유동성 차입금을 뺀 부채비율 · 교훈 데이터 정직성(만든 숫자 금지), 라벨은 계산 근거와 일치 · 파일 js/aio-workspace.js, js/aio-ui.js, js/aio-chat.js, src/domain/fundamental/sec-statements.js
## P1930 - v58.30 - 화면마다 시황이 엇갈림: 판정·브리핑은 AI·반도체 주도주 조정을 중심 변수로 보는데 시나리오·AI 해설은 '유가 충격'(2/4)을 앞세우고, 오늘의 한 문장은 10/18에 멈춤 · 교훈 같은 시장 판단은 모든 화면이 하나의 공유 판정(시장 상태 leadership)을 근거로 쓴다. · 검사 ci-scenario-guidance-fixture, ci-data-pipeline-contract-check · 파일 scripts/ci-scenario-guidance-fixture.mjs, scripts/ci-data-pipeline-contract-check.mjs, scripts/qa-runner.mjs
## P1929 - v58.27 - 월요일 시장 해석이 검증 실패로 막히고 오늘의 한 문장이 전날 것으로 남음, 뉴스 묶음이 같은 주기 안에서 40건에서 32건으로 줄어듦 · 교훈 닫힌 수집 창의 결과는 다음 실행에서 버리지 않고 이어받으며, 검증 실패·거절 사유는 항상 기록한다. · 검사 ci-codex-structure-regression-fixture · 파일 scripts/ci-codex-structure-regression-fixture.mjs, scripts/ci-data-pipeline-contract-check.mjs
## P1928 - v58.26 - AI 투자 꺾임 시나리오 게이트가 반도체 급락을 보지 못했고, AI 대화가 DXY를 100 고정선으로 판정했음 · 교훈 같은 지표의 판정은 모든 화면이 하나의 공유 분류기를 쓴다. · 검사 ci-scenario-guidance-fixture · 파일 js/aio-chat.js, scripts/ci-scenario-guidance-fixture.mjs
## P1927 - v58.23 - 브리핑과 AI 경기 사이클 국면이 시장 상태와 다른 주도주·추세 판정을 읽었음 · 교훈 같은 지표의 판정은 모든 화면이 하나의 공유 분류기를 쓴다. · 검사 ci-scenario-guidance-fixture · 파일 src/domain/briefing/market-read.js, js/aio-core.js, scripts/ci-scenario-guidance-fixture.mjs
## P1926 - v58.21 - 금리 축 bp 차이가 부동소수점 오차로 10bp 미만으로 읽혀 '부담' 래치가 풀렸음 · 교훈 임계값 비교에 쓰는 단위 환산 값은 표시 정밀도로 정규화한 뒤 비교한다. · 검사 ci-regime-scenarios-fixture · 파일 src/domain/briefing/market-read.js, scripts/ci-regime-scenarios-fixture.mjs
## P1925 - v58.20 - 선택 항목인 실적 캘린더(Finnhub) 실패 한 번이 스크리너·SEC 갱신 전체를 중단 · 교훈 선택 lane 실패 격리 · 검사 ci-data-continuity-check · 파일 scripts/fetch-earnings-calendar.mjs
## P1924 - v58.20 - 출력 한도에서 잘린 AI 답변이 정산되지 않아 예약 상한 전액이 월 예산에서 차감 · 교훈 정산은 실제 청구 근거 기준 · 파일 worker/openai-usage.mjs, worker/openai-contract.test.mjs
## P1923 - v58.20 - 보통주 귀속 이익 기준 PER을 화면이 순이익 기준으로 재계산해 최근 4개 분기 PER·PEG가 틀림 · 교훈 생산자 필드는 소비자까지 전달 · 검사 ci-esm-core-unit-check · 파일 src/data/providers/screener.js
## P1922 - v58.20 - 지수 1·3·6개월 수익률이 세션이 아니라 행 수로 기준점을 잡아 누락일이 있으면 더 긴 기간을 비교 · 교훈 n거래일 = n세션 (P1428 계열) · 검사 ci-esm-core-unit-check · 파일 src/domain/market/benchmarks.js
## P1921 - v58.20 - 뒤로가기(bfcache) 복원 뒤 데이터 재적재·나이 배지·가격 알림 타이머가 멈춤 · 교훈 페이지 수명주기 복원 · 검사 ci-runtime-contract-check · 파일 js/aio-core.js
## P1920 - v58.20 - 갱신 봇이 띄운 축소 CI가 사람이 push한 코드까지 포함한 커밋을 검증·배포 · 교훈 배포 검증 범위 · 검사 ci-qa-pipeline-contract-check · 파일 .github/workflows/ci.yml
## P1919 - v58.20 - VIX 급등일(+30% 초과)과 저금리 ^IRX 변동이 공급자 오류로 판정돼 게시 데이터에서 빠짐 · 교훈 급변일 데이터 보존 · 검사 ci-data-pipeline-contract-check · 파일 scripts/fetch-data.mjs
## P1918 - v58.20 - 공개 AI 프록시의 연결별 상한이 횟수만 세어 한 연결이 월 예산 $20을 약 10분에 소진 가능 · 교훈 예산 남용 방지(금액 단위) · 파일 cloudflare-worker-proxy.js, worker/openai-contract.test.mjs
## P1917 - v58.20 - 주식분할 뒤 PER·PBR·참고 시총이 분할 비율만큼 틀리고 eps-consistent로 표시됨 · 교훈 가격과 주식 수의 기준 일치 · 검사 ci-data-pipeline-contract-check · 파일 src/domain/fundamental/sec-normalize.js
## P1916 - v58.14 - 대시보드 '섹터 등락'의 RRG 사분면이 테마·섹터 화면과 달랐음 (XLB·XLY·XLF·XLU) · 교훈 같은 지표의 판정은 모든 화면이 하나의 공유 분류기를 쓴다. · 검사 ci-scenario-guidance-fixture · 파일 src/ui/components/sector-moves.js, scripts/ci-scenario-guidance-fixture.mjs
## P1915 - v58.10 - history.json 행마다 pcr 열 유무가 달라 열 일관성 게이트가 유예 만료 뒤 main CI를 막음 · 교훈 행 단위로 누적되는 새 history 필드는 공통 열 목록에 함께 등록해 모든 행이 같은 열 집합을 갖게 한다. · 검사 ci-history-field-time-contract-check, ci-artifact-semantics-check · 파일 scripts/fetch-data.mjs, public-data/history.json, scripts/ci-history-field-time-contract-check.mjs, scripts/ci-artifact-semantics-check.mjs
## P1914 - v58.04 - 확장 범위(5,057행)에서 스크리너 표가 입력 뒤 수백 ms마다 다시 그려지고 화면이 수 초씩 멈춤 · 교훈 부분 갱신 이벤트(시세 전용)는 전체 재구성을 부르지 않고, 겹친 비싼 계산은 하나로 합친다. · 검사 ci-screener-workbench-contract, ci-screener-extended-browser-check · 파일 src/app/bootstrap.js, src/ui/pages/screener.js, scripts/ci-screener-workbench-contract.mjs, scripts/ci-screener-extended-browser-check.mjs, scripts/ci-screener-auto-refresh-browser-check.mjs
## P1913 - v58.03 - 거시·브리핑·포트폴리오 해석이 서로 다른 기준·월·가중을 써서 판정이 어긋남 · 교훈 같은 개념은 한 곳에서 계산하고 결측은 추정·중립값이 아니라 보류로 둔다. · 검사 ci-esm-core-unit-check, ci-scenario-guidance-fixture, ci-review-integrity-unit-check · 파일 scripts/lib/market-analysis-validate.mjs, scripts/ci-esm-core-unit-check.mjs, scripts/ci-scenario-guidance-fixture.mjs, scripts/ci-review-integrity-unit-check.mjs
## P1912 - v58.02 - VCP 수축 탐지가 다음 조정을 첫 스윙 고점에서 시작해 피벗이 실제 고점보다 낮게 찍힘 · 교훈 한 판정의 입력 구간은 그 판정이 정의한 구조(가장 높은 스윙 고점)를 따라야 한다. · 검사 ci-esm-core-unit-check · 파일 src/domain/technical/definitions.js, scripts/ci-esm-core-unit-check.mjs
## P1911 - v58.01 - 후보 기록 모델 정체성이 미국 모델만 담아 한국 모델 변경이 기록 평균에 섞임 · 교훈 한 기록 모집단의 모델 정체성은 그 모집단에 섞인 모든 시장의 적용 모델을 담아야 한다; 팩터 라벨은 실제 계산을 서술한다. · 검사 ci-candidate-archive-check, ci-screener-workbench-contract · 파일 src/domain/screener/model-fingerprint.js, scripts/lib/candidate-archive.mjs, src/ui/pages/screener.js, scripts/ci-candidate-archive-check.mjs, scripts/ci-screener-workbench-contract.mjs
## P1910 - v57.99 - SEC 재무 정규화가 USD 편의환산을 USD 보고로, 20-F 보통주 수를 ADS 가격 기준으로 읽음 · 교훈 한 레코드의 모든 피연산자는 한 택소노미·한 통화에서 온다(v6 소유자 결정); 가격 비율의 주식 수는 상장선과 같은 단위여야 한다. · 검사 ci-data-pipeline-contract-check
## P1909 - v57.94 - 주도 영역 이탈 판정이 하루 단위 확인 조건 때문에 이탈·약세를 오갔음 · 원칙 R707 · 교훈 R707 (판정에는 최근 움직임 점검과 창이 함께 있어야 함 · 뒤집히는 판정에는 이력) · 검사 ci-crash-replay-check · 파일 scripts/ci-crash-replay-check.mjs, scripts/ci-scenario-guidance-fixture.mjs
## P1908 - v57.93 - 기업·제품 분류 관계가 종류 없이 한 목록으로 묶임 · 교훈 구조 참조는 관계의 종류를 밝혀야 속성이 잘못 옮겨지지 않는다 · 파일 scripts/ci-atlas-contract-check.mjs, scripts/ci-knowledge-generated-parity-check.mjs
## P1907 - v57.93 - AI 원인 귀속 엔진이 경쟁 원인과 방향 없는 교차자산을 지지로 셈 · 원칙 R719 · 교훈 근거는 주장을 직접 지지해야 한다(시간 일치 ≠ 인과 지지) · 파일 scripts/ci-ai-intelligence-contract-check.mjs
## P1906 - v57.92 - 태블릿에서 학습 글의 다음 단계가 목록 뒤로 밀리고 13F 같은 회사 두 종목이 구분 안 됨 · 교훈 데스크톱·모바일·아이패드 반응형 지원(AGENTS 2026-10-11) · 파일 scripts/ci-review-integrity-unit-check.mjs
## P1905 - v57.92 - 스킬 평가 고정 목록이 새 스킬 3개를 빠뜨림 · 원칙 R27 · 교훈 R27 Commands↔Skills 동기화 · 파일 scripts/ci-skill-eval-fixture-check.mjs
## P1904 - v57.92 - 52주 범위 판정이 빈 행까지 기간으로 셈 · 원칙 R713 · 교훈 R713 기술 정의 단일화 — 52주는 240거래일 이상의 실제 범위 · 파일 scripts/ci-review-integrity-unit-check.mjs
## P1903 - v57.92 - 지식 근거 자동 연결이 다의어로 다른 분야 사실을 붙임 · 원칙 R718 · 교훈 근거는 주장을 직접 지지해야 한다(존재≠지지) · 파일 scripts/ci-review-integrity-unit-check.mjs, scripts/ci-knowledge-generated-parity-check.mjs
## P1902 - v57.91 - 브리핑 금 문장이 실질금리 자료가 있는데도 '실질금리 자료 미수신'으로 표시 · 교훈 관측일 정렬 가드는 비교(분해) 규칙에만 적용하고, 단일 계열의 자체 관측값을 지우지 않는다(입력이 있으면 '미수신'이라 말하지 않는다). · 파일 src/domain/briefing/market-read.js, public-data/data.json
## P1901 - v57.91 - 로딩·렉 — 첫 방문 새로고침 깜빡임, 휴대폰 뉴스 점수 36초 멈춤, 거래일 계산 반복, 레거시 행 50MB 복사 · 교훈 없음 — 측정 없이 누적된 반복 비용(자동화 브라우저에서는 QA 묶음까지 실려 실제 사용자 비용을 가렸음) · 파일 scripts/ci-runtime-contract-check.mjs
## P1900 - v57.90 - data-store SEC 원장 단일 파일 87.8MB — GitHub 100MB 푸시 거부까지 약 12MB · 원칙 R717 · 교훈 R717 · 검사 ci-sec-ledger-store-check · 파일 scripts/lib/sec-ledger-store.mjs, scripts/ci-sec-ledger-store-check.mjs
## P1899 - v57.89 - 13F 운용사 원장 50MB 초과 — blackrock-inc.json 60.5MB(jpmorgan-chase 45.6MB 근접)가 데이터 커밋 크기 게이트를 무력화 · 원칙 R717 · 교훈 R717 · 검사 ci-masters-manager-store-check · 파일 public-data/masters/managers/blackrock-inc.json, scripts/lib/masters-manager-store.mjs, scripts/split-masters-manager-rows.mjs
## P1898 - v57.88 - 작은 정합성 결함 묶음 — IFRS 자본 기준 표기, 오래된 분기의 후보 기록, 모듈 없을 때 VCP '패턴 없음', 차트 null 접근, 해설 검증 과매칭, 화면 이탈 뒤 재시도, 시점이 박힌 레거시 테마 설명 · 교훈 없음 — 개별 경계 처리 누락 · 검사 ci-candidate-archive-check, ci-data-pipeline-contract-check · 파일 scripts/ci-candidate-archive-check.mjs, scripts/ci-data-pipeline-contract-check.mjs
## P1897 - v57.88 - 자동화 경보 사각지대 — 배포 중 워치독 오탐, CI 실패로 배포가 멈춰도 갱신은 초록, 50MB 차단이 데이터 커밋을 멈출 위험 · 교훈 없음 — 진행 중 완화와 실패 전파의 적용 범위 누락 · 파일 public-data/masters/managers/blackrock-inc.json, scripts/ci-external-pipeline-check.mjs, scripts/ensure-live-convergence.mjs
## P1896 - v57.88 - 뉴스에 내부 키 $GE_VRN 배지, 한국어 회사명 미인식, 시세 페이지 통과 · 교훈 티커 추정 금지 — 내부 키를 티커처럼 노출
## P1895 - v57.88 - 화면끼리 같은 대상을 다르게 말함 — 다음 발표·섹터 창·스크리너 상위 수·과거 빈도·환율 축 · 교훈 없음 — 화면 간 같은 개념의 단일 정의 부재 · 검사 ci-scenario-guidance-fixture · 파일 scripts/ci-scenario-guidance-fixture.mjs
## P1894 - v57.88 - 한국 종목 장중 '전일 대비'가 건너뛴 거래일을 확인하지 않음 · 교훈 없음 — 주석의 조건이 코드에 없음 · 파일 src/ui/pages/entity.js
## P1893 - v57.88 - 판정 보류된 테마(한국 원전·건설 등)가 테마 단계판에서 사라짐 — '테마 46개' 중 43개만 표시 · 교훈 없음 — 새 상태값의 소비처 누락 (v57.87 회귀) · 파일 src/ui/components/theme-playbook.js
## P1892 - v57.88 - 코스피가 오른 날 한국 참여 해설이 '대형주에 하락이 몰렸다'고 씀 · 교훈 없음 — 방향 분기 누락 · 검사 ci-korea-participation-fixture · 파일 scripts/ci-korea-participation-fixture.mjs
## P1891 - v57.88 - 스크리너 후속 확인: 거래량 실린 하락일이 종목의 78%에 붙고, 베이스 실패·50일선 아래·문장 해석이 잘못 판정됨 · 원칙 R713 · 교훈 R713 — 기준값은 근거와 같은 정의여야 함 · 검사 ci-esm-core-unit-check · 파일 scripts/ci-esm-core-unit-check.mjs
## P1890 - v57.88 - AI 금지 주제 요청이 '감시 피하려면'·'왜 … 단계별로' 같은 표현으로 교육 질문으로 통과 · 교훈 없음 — 방어 예외가 실행 요청보다 우선함 · 검사 ci-ai-intelligence-contract-check · 파일 scripts/ci-ai-intelligence-contract-check.mjs
## P1889 - v57.87 - 한국 뉴스 예약 3칸을 같은 원·달러 환율 주제가 모두 차지하고, 시세 페이지가 기사로 통과함 · 교훈 없음 — 예약 슬롯 다양성 규칙 부재 · 검사 ci-data-pipeline-contract-check · 파일 scripts/ci-data-pipeline-contract-check.mjs
## P1888 - v57.87 - 한국 반도체 테마가 삼성 −16%·하이닉스 −30% 날에 '상대 방어'로, 5거래일 급락·자체 수익률 음수 테마가 '추세 속 조정 — 분할 먼저'로 읽힘 · 원칙 R706 · 교훈 R706 계열 — 같은 화면에서 서로 반대인 판정 · 검사 ci-scenario-guidance-fixture · 파일 scripts/ci-scenario-guidance-fixture.mjs
## P1887 - v57.87 - WTI가 5일 +7% 오르는데 시장·거시·브리핑이 'WTI 하락'으로 읽고, 1년 평균보다 24% 높은 유가가 '유가 안정' 충족으로 기록됨 · 교훈 없음 — 창(기간)과 수준을 함께 보지 않음 · 검사 ci-scenario-guidance-fixture · 파일 scripts/ci-scenario-guidance-fixture.mjs
## P1886 - v57.87 - AI 시장 해설이 WTI +3% 마감을 빠뜨리고, 화면이 중심 흐름 없음이라고 하는데 가장 가까운 흐름과 유리한 선택지를 결론처럼 씀 · 원칙 R706 · 교훈 R706 계열 — 화면 판정과 다른 결론을 같은 근거로 쓰지 않는다 · 검사 ci-data-pipeline-contract-check · 파일 scripts/ci-data-pipeline-contract-check.mjs
## P1885 - v57.87 - XOM이 지주회사 재편(8-K12B) 뒤 새 CIK로 매핑돼 연간 재무가 없다는 영구 미지원으로 남음 · 교훈 티커 추정 금지 — 이름이 아닌 8-K12B·CIK로 확인한 항목만 · 검사 ci-data-pipeline-contract-check
## P1884 - v57.87 - 급락 다음 날 AI 시장 해설이 장중 반등만 말하고 직전 완료 세션의 코스피 −7.6% 종가를 빠뜨림 · 원칙 R707 · 교훈 R707 (판정에는 최근 움직임 점검과 창이 함께 있어야 함) · 검사 ci-data-pipeline-contract-check · 파일 scripts/ci-data-pipeline-contract-check.mjs
## P1883 - v57.87 - 코스피 −7.6% 급락일 뉴스 묶음의 한국 3슬롯이 환율 기사로 채워지고 지수 급락 기사가 빠짐 · 교훈 없음 — 선정 규칙이 사건의 크기를 보지 않음 · 검사 ci-data-pipeline-contract-check · 파일 scripts/ci-data-pipeline-contract-check.mjs
## P1882 - v57.86 - 화면 사이 같은 사실을 서로 반대로 보이는 표기 네 건 · 원칙 R707 · 교훈 R707 (판정에는 최근 움직임 점검과 창이 함께 있어야 함)
## P1881 - v57.86 - 한국 종목 화면이 장중 내내 '전일 기준 미확인'으로 등락을 숨김 · 원칙 R709 · 교훈 R709 (기본 경로 숫자 렌더러는 부분 자료에 안전해야 함)
## P1880 - v57.86 - 스크리너 상위권 요약이 모르는 52주 값을 0%로 세고, 프리셋 두 개가 제 신호로 고르지 않았음 · 원칙 R709 · 교훈 R709 (기본 경로 숫자 렌더러는 부분 자료에 안전해야 함) · 검사 ci-screener-workbench-contract
## P1879 - v57.86 - 포트폴리오 보유 종목 시세 요청이 다른 시세 실행과 겹치면 버려져 한국 보유 종목이 계속 '가격 없음' · 원칙 R709 · 교훈 R709 (기본 경로 숫자 렌더러는 부분 자료에 안전해야 함) · 검사 ci-portfolio-vault-e2e
## P1878 - v57.86 - 1개월 동안 지수보다 크게 뒤처진 테마를 '상대 방어(덜 하락한 것)'로 읽음 · 원칙 R707 · 교훈 R707 (판정에는 최근 움직임 점검과 창이 함께 있어야 함) · 검사 ci-scenario-guidance-fixture · 파일 scripts/ci-scenario-guidance-fixture.mjs
## P1877 - v57.86 - 거시 시나리오가 빠른 확대만으로 신용 경색을 세우고, 자기 입력으로 '시장 가격도 이 방향'을 확인했음 · 원칙 R707 · 교훈 R707 (판정에는 최근 움직임 점검과 창이 함께 있어야 함) · 검사 ci-scenario-guidance-fixture · 파일 scripts/ci-scenario-guidance-fixture.mjs
## P1876 - v57.86 - 52주 전체 기간 하한 252세션이 생산자의 1년치(251/245봉)보다 커서 전 종목 52주 값·VCP 단계가 비었음 · 원칙 R3, R716 · 교훈 R3 (회귀 게이트가 실제 입력 길이로 검사하지 않음)
## P1875 - v57.86 - IFRS·비USD 공시 종목(TSM·ASML·SAP·NVO·HSBC 등)이 SEC 재무 없음으로 남아 미국 핵심 순위에서 보류됨 · 교훈 원천 없는 위젯·근거 없는 등급 제거 원칙의 반대편 — 근거가 있는 공시를 택소노미·통화 고정 때문에 버렸다 · 검사 ci-data-pipeline-contract-check · 파일 src/domain/fundamental/sec-normalize.js
## P1874 - v57.85 - 테마 단계·RRG 사분면·VCP 피벗이 정의 조건 없는 이름을 붙임(지수와 동행인데 약세, 하락 중인데 주도, 띠보다 큰 잡음에 사분면이 매일 바뀜, 화면마다 다른 피벗) · 원칙 R707, R713, R714 · 교훈 R713(정의 조건 없는 판정 이름), R707(잡음 버퍼·이력), R714(단일 정의) · 검사 ci-scenario-guidance-fixture, ci-chart-scenarios-fixture, ci-rotation-history-check, ci-esm-core-unit-check · 파일 scripts/ci-scenario-guidance-fixture.mjs, scripts/ci-chart-scenarios-fixture.mjs, scripts/ci-rotation-history-check.mjs, scripts/ci-esm-core-unit-check.mjs, scripts/ci-data-pipeline-contract-check.mjs, scripts/ci-decomp-hotspot-check.mjs
## P1873 - v57.85 - SEC 재무 정규화 실패 112종목 중 미국 종목 다수가 한 달째 재검사되지 않았고, 지역은행은 매출 개념이 없어 실패하거나 수수료 소계를 매출로 씀 · 교훈 데이터 품질은 수집 범위가 아니라 실제 입력으로 판정한다 — 개념 세트 변경이 재검사로 이어지는지 측정하지 않았다 · 검사 ci-data-pipeline-contract-check · 파일 src/domain/fundamental/sec-report.js, scripts/fetch-sec-fundamentals.mjs
## P1872 - v57.85 - 종합 순위가 가격 신호만으로 계산되고 펀드·SPAC이 주식과 한 순위에 섞임 · 원칙 R713, R715 · 교훈 R713(임계값은 공용 상수에서 읽는다) — 같은 필드의 신선도 기한이 레지스트리와 순위 모델에 따로 있었다. · 검사 ci-screener-workbench-contract, ci-candidate-archive-check
## P1871 - v57.85 - 같은 기술 지표가 모듈마다 다르게 정의되어 차트·스크리너·요약·테마 화면이 같은 종목·섹터를 다르게 판정함 · 원칙 R713, R352, R714 · 교훈 R713(임계값은 공용 상수), R352(병렬 모델 금지), P1428(252봉 미만은 52주 아님) · 검사 ci-chart-scenarios-fixture, ci-scenario-guidance-fixture, ci-data-pipeline-contract-check · 파일 src/domain/technical/definitions.js, scripts/ci-chart-scenarios-fixture.mjs, scripts/ci-scenario-guidance-fixture.mjs, scripts/ci-esm-core-unit-check.mjs, scripts/ci-data-pipeline-contract-check.mjs, scripts/ci-entity-summary-fixture.mjs
## P1870 - v57.84 - AI 요청 분류가 방어 교육과 단순 공시 언급을 차단·법률 모드로 보냄 · 교훈 번호 규칙 없음 — 안전 게이트 오탐·미탐. · 검사 ci-ai-intelligence-contract-check
## P1869 - v57.85 - 거시 게이지와 브리핑 문장이 축 판정과 다른 임계값을 사용 · 원칙 R713 · 교훈 R713 · 검사 ci-scenario-guidance-fixture · 파일 scripts/ci-scenario-guidance-fixture.mjs, scripts/ci-esm-core-unit-check.mjs
## P1868 - v57.84 - 브리핑 문장 규칙과 종합 라벨이 비대칭 · 원칙 R713 · 교훈 R713(같은 검토에서 만든 판정 정의 규칙).
## P1867 - v57.84 - 스크리너 프리셋이 같은 종합 순위를 네 번 거른 것에 불과 · 교훈 번호 규칙 없음. · 검사 ci-screener-workbench-contract
## P1866 - v57.84 - AI 답변 행동 게이트가 일반 문장을 매매 지시로 오인 · 교훈 번호 규칙 없음 — 안전 게이트 오탐. · 파일 js/aio-chat.js
## P1865 - v57.84 - 13F 스타일 분류와 지연 설명이 실제와 다름 · 교훈 번호 규칙 없음.
## P1864 - v57.84 - 포트폴리오가 선언된 환율 경로가 없으면 계산 거부 · 교훈 번호 규칙 없음. · 검사 ci-esm-core-unit-check, ci-portfolio-vault-e2e
## P1863 - v57.84 - 컨센서스 PER이 가격 날짜 없이도 계산되고 금융주 규칙이 누락 · 원칙 R709 · 교훈 R709(검증할 수 없으면 계산하지 않는다).
## P1862 - v57.84 - 종목·테마 판정이 화면마다 다른 정의를 사용 · 원칙 R709 · 교훈 R709(결측은 판단 보류).
## P1861 - v57.84 - 차트 돌파 상태가 사실상 도달 불가 · 교훈 번호 규칙 없음. · 검사 ci-chart-scenarios-fixture
## P1860 - v57.84 - 시장 건강 점수가 SPY 가격을 S&P 지수 이동평균과 비교 · 원칙 R614 · 교훈 R614(비교하는 두 값은 같은 단위·같은 원천). · 검사 ci-esm-core-unit-check
## P1859 - v57.84 - 판정 이름이 그 이름을 정의하는 조건 없이 붙음 · 원칙 R713 · 교훈 번호 규칙 없음 — 새 규칙 R713. · 검사 ci-scenario-guidance-fixture
## P1858 - v57.84 - 분해·텍스트 핀 게이트를 서식 변경으로 통과 가능 · 원칙 R620 · 교훈 R620 분해 래칫, v57.54 텍스트 핀 래칫. · 검사 ci-decomp-hotspot-check, ci-text-pin-ratchet-check
## P1857 - v57.84 - AI 403 'forbidden' 응답을 지역 차단으로 오분류 · 원칙 R292 · 교훈 R292(분류는 공급자 자신의 오류 서명으로만). · 파일 js/aio-tests.js
## P1856 - v57.84 - 의미 검토 게이트가 얕은 테스트를 지키고 인증을 원천 차단 · 교훈 번호 규칙 없음 — 게이트가 개선을 실패로 만드는 역유인(Goodhart). · 검사 ci-semantic-review-check · 파일 scripts/ci-semantic-review-check.mjs
## P1855 - v57.84 - 원장 파서가 규칙 60개를 없는 번호로 동결 · 원칙 R1, R53, R172, R178, R111, R113, R136, R137, R171, R230, R301, R709, R710, R618 · 교훈 R618 원장 루프(게이트가 원장의 실제 구조를 읽어야 한다). · 검사 ci-ledger-integrity-check · 파일 scripts/ci-ledger-integrity-check.mjs
## P1854 - v57.83 - 주도주 약세를 유지로 표시 · 원칙 R707, R706 · 교훈 R707 여유 구간·이름 붙은 창, R706 근거 없는 주도 주장 금지. · 검사 ci-scenario-guidance-fixture, ci-crash-replay-check
## P1853 - v57.83 - 매매 점수 추세 항목 여유 구간·200일선 아래 상한 · 원칙 R707, R708 · 교훈 R707 판정 여유 구간과 화면 간 일관성. · 검사 ci-crash-replay-check
## P1852 - v57.83 - 운영 도착률 분모 소급·Worker dispatch 제외 · 원칙 R701 · 교훈 R701 PASS와 운영 건강의 구분. · 검사 ci-operations-slo-window-check
## P1851 - v57.83 - 홈 내 종목 8개 이후·빈 일정 구분 · 교훈 번호 규칙 없음 — 빈 상태가 원인(미수신·로딩·0건)을 구분. · 검사 ci-esm-core-unit-check
## P1850 - v57.83 - 전일 종가 보정 경고 반복 · 원칙 R701 · 교훈 R701 경고 신호의 신뢰성.
## P1849 - v57.83 - Workers AI 번역 한도·중단 제어 없음 · 교훈 번호 규칙 없음 — 유료·한도 경로의 비용 경계. · 검사 ci-worker-relay-check
## P1848 - v57.83 - 근거 팝업 신선도와 발행 주기 불일치 · 원칙 R707 · 교훈 R707 판정 창 명시. · 검사 ci-scenario-guidance-fixture, ci-atlas-contract-check, ci-esm-core-unit-check
## P1847 - v57.83 - 브리핑 원시 evidence ID 노출 재발 · 교훈 번호 규칙 없음 — 내부 식별자를 읽는 사람에게 노출하지 않음. · 검사 ci-codex-structure-regression-fixture
## P1846 - v57.83 - 표본 없는 정성 확률 문장 · 원칙 R706 · 교훈 R706 근거 없는 확률 표현 금지. · 검사 ci-scenario-guidance-fixture
## P1845 - v57.83 - 미국 보유 하락 비율 분모 · 교훈 번호 규칙 없음 — 비율의 분모는 그 비율이 말하는 집합. · 검사 ci-review-integrity-unit-check
## P1844 - v57.83 - 발표된 지표를 다음 발표로 안내 · 원칙 R707 · 교훈 R707 판정 기준 시각 명시. · 검사 ci-scenario-guidance-fixture
## P1843 - v57.83 - 신용 부담 원인 오설명 · 원칙 R707 · 교훈 R707 판정 근거와 문장의 일치. · 검사 ci-scenario-guidance-fixture
## P1842 - v57.83 - 겹치는 표본의 표준오차와 작은 표본 표기 · 원칙 R706 · 교훈 R706 겹치지 않는 사례와 표본 크기 표기. · 검사 ci-esm-core-unit-check, ci-scenario-guidance-fixture
## P1841 - v57.83 - MWR 기간 초 첫날 입금 누락 · 교훈 번호 규칙 없음 — 같은 기간의 두 수익률은 같은 현금흐름 창. · 검사 ci-esm-core-unit-check
## P1840 - v57.83 - AI 대화 기록 삭제·용량 초과·고지 불일치 · 교훈 번호 규칙 없음 — 저장·전송 고지의 정확성, WCAG 4.1.3 상태 메시지. · 검사 ci-ai-intelligence-contract-check
## P1839 - v57.83 - DOMPurify 3.0.9 알려진 취약점 · 교훈 번호 규칙 없음 — 고정한 외부 의존성의 보안 권고 확인. · 파일 index.html, js/aio-tests.js
## P1838 - v57.82 - The first live US listing dropped NYSE Texas listings such as ET · 원칙 R663 · 교훈 R663 exact registry match: a listed security must be accepted. · 검사 ci-us-listings-check · 파일 scripts/ci-us-listings-check.mjs
## P1837 - v57.81 - history.json held one session under two dates · 원칙 R447 · 교훈 R447 market time fields. · 검사 ci-esm-core-unit-check, ci-history-field-time-contract-check · 파일 src/domain/market/history-session.js, scripts/ci-history-field-time-contract-check.mjs
## P1836 - v57.81 - Touch devices lost basis cards, scroll position and folds · 교훈 Responsive parity (AGENTS, 2026-10-11). · 검사 ci-touch-ergonomics-browser-check, ci-responsive-browser-check · 파일 scripts/ci-touch-ergonomics-browser-check.mjs, scripts/ci-responsive-browser-check.mjs
## P1835 - v57.81 - Portfolio allocation card overflowed onto 섹터 배분 · 교훈 Responsive parity (AGENTS). · 검사 ci-portfolio-vault-e2e, ci-responsive-browser-check · 파일 scripts/ci-responsive-browser-check.mjs
## P1834 - v57.81 - Portfolio entry rejected listed symbols such as SPCX · 원칙 R663 · 교훈 R663 exact registry match. · 검사 ci-portfolio-vault-e2e, ci-esm-core-unit-check · 파일 scripts/ci-portfolio-vault-e2e.mjs
## P1833 - v57.81 - Portfolio and Korea reads ignored the Korean crash day · 원칙 R707 · 교훈 R707 (v57.81). · 검사 ci-korea-participation-fixture, ci-review-integrity-unit-check, ci-desktop-continuity-check, ci-data-pipeline-contract-check · 파일 scripts/ci-korea-participation-fixture.mjs, scripts/ci-review-integrity-unit-check.mjs
## P1832 - v57.81 - Stock and screener labels stayed favorable through breakdowns · 원칙 R707 · 교훈 R707 (v57.81). · 검사 ci-esm-core-unit-check · 파일 src/domain/technical/bands.js, scripts/ci-esm-core-unit-check.mjs, scripts/ci-entity-quality-browser-check.mjs
## P1831 - v57.81 - Macro scenarios ranked without their defining condition · 원칙 R707 · 교훈 R707 (v57.81). · 검사 ci-scenario-guidance-fixture · 파일 src/domain/macro/macro-signals.js, scripts/ci-scenario-guidance-fixture.mjs
## P1830 - v57.81 - Themes, sectors and the AI called falling leaders 주도 · 원칙 R707 · 교훈 R707 (v57.81). · 검사 ci-scenario-guidance-fixture · 파일 src/domain/themes/recent-check.js, scripts/ci-scenario-guidance-fixture.mjs
## P1829 - v57.81 - Market judgements flipped inside daily noise and missed a leadership break · 교훈 AGENTS Likelihood/Screen design: a judgement must not overstate its evidence. · 검사 ci-scenario-guidance-fixture, ci-esm-core-unit-check · 파일 scripts/ci-scenario-guidance-fixture.mjs, scripts/ci-esm-core-unit-check.mjs
## P1828 - v57.80 - The data watchdog went red whenever it ran while a fresh push was still in CI · 원칙 R657 · 교훈 Operations alerts fail closed on real staleness, not on a deploy in flight (R657). · 파일 scripts/ci-external-pipeline-check.mjs
## P1827 - v57.79 - Phone and chart layout defects found in the screen review · 교훈 Responsive layout and one state at a time; values carry their basis. · 검사 ci-esm-core-unit-check, ci-architecture-browser-check · 파일 scripts/ci-architecture-browser-check.mjs, scripts/ci-responsive-browser-check.mjs
## P1826 - v57.79 - Internal lineage metadata appeared as a visible reader card · 교훈 No developer copy on user surfaces (AGENTS Screen design). · 검사 ci-esm-core-unit-check · 파일 scripts/ci-esm-core-unit-check.mjs
## P1825 - v57.79 - A manual refresh kept serving pre-refresh validation artifacts for up to 6 hours · 교훈 A manual refresh must show newly published data. · 검사 ci-artifact-cache-check · 파일 scripts/ci-artifact-cache-check.mjs
## P1824 - v57.79 - Past-frequency lines turned 3-9 cases into hit rates and "mostly" claims · 교훈 AGENTS Likelihood: past frequency with sample size; small samples must not read as frequencies. · 검사 ci-scenario-guidance-fixture · 파일 scripts/ci-scenario-guidance-fixture.mjs
## P1823 - v57.77 - The artifact cache never hit and the screener re-downloaded 3 MB on every visit · 교훈 A cache must be keyed by a stable identity. · 검사 ci-artifact-cache-check · 파일 scripts/ci-artifact-cache-check.mjs
## P1822 - v57.77 - Data-pipeline audit permanently reported a missing function · 교훈 An audit must not report a permanent false alarm. · 파일 scripts/ci-headless-tests.mjs
## P1821 - v57.77 - WCAG AA failures on news links, radar, theme chips and headings · 교훈 WCAG AA 1.4.3, 2.5.3, 4.1.2, 1.3.1 on default paths. · 검사 ci-accessibility-matrix-check · 파일 scripts/ci-accessibility-matrix-check.mjs
## P1820 - v57.77 - Legacy updateRiskMonitor raced the native macro renderer on the same data-snap sinks · 교훈 One writer per DOM sink once a native renderer owns it. · 검사 ci-architecture-contract-check · 파일 scripts/ci-architecture-contract-check.mjs
## P1819 - v57.76 - The sector RRG scatter chart was visible only in developer mode · 교훈 A section visual must be reachable on the default path, not only in developer mode. · 검사 ci-architecture-contract-check, ci-architecture-browser-check · 파일 scripts/ci-architecture-contract-check.mjs
## P1818 - v57.75 - Korea FX axis read 양호 (won strong) on a crash day when the won had turned weak · 교훈 A favorable verdict must not contradict the latest session. · 검사 ci-esm-core-unit-check · 파일 scripts/ci-esm-core-unit-check.mjs
## P1817 - v57.75 - Breadth segment stamped with the newest row date while most rows held the previous session · 교훈 A summary is dated by the session its values describe. · 검사 ci-data-pipeline-contract-check · 파일 scripts/ci-data-pipeline-contract-check.mjs
## P1816 - v57.75 - A retained market reading was re-served without checking it against the new data · 교훈 Retained output must pass the same gate as fresh output. · 검사 ci-data-pipeline-contract-check · 파일 scripts/ci-data-pipeline-contract-check.mjs
## P1815 - v57.75 - Causal attribution check fooled by citation ids and refusals; KOSPI intraday cause taken from pre-session headlines · 교훈 Validators read prose, not markup; a cause must come from evidence observed after the move. · 검사 ci-data-pipeline-contract-check · 파일 scripts/ci-data-pipeline-contract-check.mjs
## P1814 - v57.75 - Retired personal data keys still read through DATA_APIS and the Vault restore · 교훈 A retirement must close every read path, not only the getter. · 검사 ci-extension-api-runtime-check · 파일 scripts/ci-extension-api-runtime-check.mjs
## P1813 - v57.71 - 용어 팝업에서 Tab을 누르면 포커스가 문서 끝(BODY)으로 빠짐 · 교훈 없음
## P1812 - v57.70 - 텔레그램 요약에 이모지·구분선·중국어 원문이 그대로 노출 · 교훈 없음 · 검사 ci-data-pipeline-contract-check
## P1811 - v57.70 - SPY 등 지수 추종 상품을 같은 지수와 비교해 "S&P 500보다 0.0%p 높음" 표시 · 교훈 없음 · 검사 ci-data-pipeline-contract-check · 파일 scripts/ci-data-pipeline-contract-check.mjs
## P1810 - v57.70 - Visa 등 결제망·거래소에 은행용 순이자마진 해석이 붙음 · 교훈 없음 · 검사 ci-data-pipeline-contract-check
## P1809 - v57.70 - 컨센서스 직전 4개 분기 합과 향후 예상 합의 기준이 달라 GOOGL "직전 PER 17.8배·예상 이익 -35%"로 표시 · 교훈 없음 · 검사 ci-data-pipeline-contract-check · 파일 scripts/ci-data-pipeline-contract-check.mjs
## P1808 - v57.70 - 테마 상세 구성 종목 48개가 계속 "시세 대기"로 비어 있음 · 교훈 없음 · 검사 ci-data-pipeline-contract-check
## P1807 - v57.70 - #fundamental/AAPL 주소가 종목을 무시하고 직전 선택(또는 빈 화면)을 표시 · 교훈 없음 · 검사 ci-data-pipeline-contract-check
## P1806 - v57.70 - 스크리너 헤더가 최신 1개 행의 날짜(10/14)를 미국 팩터 세션으로 표시하고 실제 순위는 10/13 기준 · 교훈 없음 · 검사 ci-data-pipeline-contract-check · 파일 scripts/ci-data-pipeline-contract-check.mjs
## P1805 - v57.70 - 장중에 기록한 직전 종가가 다음 날짜로 밀려 브리핑의 WTI·금·달러 1일 변화가 0.0%로 굳음 · 교훈 없음 · 검사 ci-data-pipeline-contract-check · 파일 scripts/ci-data-pipeline-contract-check.mjs
## P1804 - v57.69 - 한국 주요 경제지·통신이 tier 3으로 분류돼 코스피 급락 아침 장중 속보 슬롯에 한국 기사가 0건 · 교훈 없음(출처 분류 목록 누락) · 검사 ci-data-pipeline-contract-check · 파일 scripts/ci-data-pipeline-contract-check.mjs
## P1803 - v57.69 - 헤드라인 번역에 태국어·한자·가나가 섞인 결과가 한국어로 통과되고 다음 실행에도 재사용됨 · 교훈 없음(출력 검증 부족) · 검사 ci-data-pipeline-contract-check · 파일 scripts/ci-data-pipeline-contract-check.mjs
## P1802 - v57.69 - 시장 폭 기여 종목 산출물이 판정 대상 1개 세션(10/14)을 게시해 화면이 10/13 수치와 10/14 분모를 섞음 · 교훈 없음(두 생산 경로의 표본 규칙 불일치) · 검사 ci-data-pipeline-contract-check · 파일 scripts/ci-data-pipeline-contract-check.mjs
## P1801 - v57.69 - 거시 갈림길이 근원 PCE만으로 '물가 둔화'를 판정해 핫 CPI 다음 날에도 softland가 선두 · 교훈 없음(판정 입력 누락) · 검사 ci-scenario-guidance-fixture · 파일 scripts/ci-scenario-guidance-fixture.mjs
## P1800 - v57.69 - 급락일 AI 시장 해설이 핫 CPI를 '물가 둔화 경로'로 쓰고 원인·코스피 급락을 빠뜨린 채 검증됨으로 게시 · 교훈 없음(검증 규칙 공백) · 검사 ci-data-pipeline-contract-check · 파일 scripts/ci-data-pipeline-contract-check.mjs
## P1799 - v57.68 - 한국 지수 장 초반 전일 대비 등락률이 이틀 전 종가 기준으로 계산됨 · 교훈 없음(공급자 일봉 막대 시점 가정) · 검사 ci-data-pipeline-contract-check · 파일 scripts/ci-data-pipeline-contract-check.mjs
## P1798 - v57.66 - 다중 클래스 메가캡(GOOGL·META·V 등)의 SEC 주식 수 공백 — 시총·PER·가치 팩터 빈칸 · 교훈 없음(데이터 원천 범위 한계 + 재수집 순서) · 검사 ci-data-pipeline-contract-check · 파일 scripts/ci-data-pipeline-contract-check.mjs
## P1797 - v57.65 - 테마 상세를 닫은 뒤 포커스가 가끔 문서 본문으로 떨어짐(CI 간헐 실패 재발) · 교훈 focus() 호출은 성공을 보장하지 않는다 — 복원 루프는 document.activeElement로 결과를 확인한 뒤 끝낸다
## P1796 - v57.65 - SEC 원장 게이트가 git-ignored 낡은 로컬 원장을 정본으로 읽어 오탐 실패 · 교훈 P1757 계약(CI는 manifest digest가 일치하는 원장만 복원)이 로컬 읽기 경로에는 적용되지 않았다. · 검사 ci-data-pipeline-contract-check · 파일 scripts/ci-sec-runtime-projection-check.mjs, public-data/sec-fundamentals.json, scripts/lib/sec-ledger.mjs
## P1795 - v57.64 - 홈 VIX 칸이 게시된 종가가 있어도 '—'로 남음 · 교훈 표시 칸은 자기 데이터가 도착하는 모든 경로에서 칠해져야 한다 — 전체 재그리기에 묶인 칸은 그 재그리기를 건너뛰는 런타임에서 비어 있다
## P1794 - v57.63 - 무료 뉴스 번역(Workers AI)이 매번 실패하고 유료 OpenAI로 넘어감 · 교훈 외부 모델을 고를 때는 계정에서 실제로 호출 가능한지 확인한다
## P1793 - v57.61 - AI 답변 자동 재시도가 늘 409로 실패하고 다시 물으면 한도가 두 번 차감됨 · 교훈 한 질문은 한 번만 센다(재시도는 같은 질문) · 파일 worker/openai-contract.test.mjs
## P1792 - v57.60 - 배포 진행 중에 데이터 감시가 버전 불일치로 실패함 · 교훈 진행 중인 배포는 실패가 아니라 대기 상태로 읽는다
## P1791 - v57.60 - 한국 테마 칩을 누르면 '채팅 입력창 DOM 부재' 토스트만 뜸 · 교훈 입력 경로를 통합할 때 모든 호출자를 새 경로로 옮긴다
## P1790 - v57.59 - 거시 _failedSeries가 지난 실행의 실패를 계속 끌고 감 · 교훈 실패 표시는 현재 실행의 사실만 말한다
## P1789 - v57.59 - 장기 거시 이력이 생산되자 CI가 실패해 v57.58 Pages 배포가 건너뛰어짐 · 교훈 자료가 생겨야 나타나는 화면 그룹은 게이트 허용 목록에 함께 등록한다
## P1788 - v57.59 - VIX 미수신이 초록색 '0.00'으로 표시됨 · 교훈 없는 값을 0으로 채우지 않는다 · 파일 js/aio-data.js
## P1787 - v57.59 - 테마 상세를 닫은 뒤 포커스가 사라지는 간헐 실패(CI browser-knowledge) · 교훈 닫기 후 포커스는 현재 DOM의 같은 트리거로 돌아가야 한다(재렌더 후 포함)
## P1786 - v57.58 - 한국 보유 종목(105560)이 평가액 없이 '—'로 남음 · 교훈 값을 못 받은 이유가 자료 부재가 아니라 규칙 불일치면 표시 등급을 낮춰서라도 보여 준다
## P1785 - v57.56 - SPY 단계 카드가 이동평균 배열을 'Weinstein Stage'로 표기 · 원칙 C19, R675 · 교훈 만든 이름표는 실제 표시 경로에 연결한다(R675)
## P1784 - v57.56 - ETF(SPY) 화면이 '기업 요약·재무 분석·AI로 기업 분석·같은 섹터(ETF) 비교'로 표시 · 교훈 화면 문구는 자산 유형에 맞춘다
## P1783 - v57.56 - 금리 질문 답변에 '최신 수치 확인 안 됨'이 붙고 화면의 20거래일 변화를 쓰지 못함 · 교훈 화면에 보이는 숫자는 AI도 같은 근거로 인용할 수 있어야 한다 · 검사 ci-ai-intelligence-contract
## P1782 - v57.56 - Forward PER의 '향후 4개 분기'에 이미 끝난 분기가 들어 있음(AMD 2026-09~) · 교훈 기간 이름은 실제 포함 범위를 말한다
## P1781 - v57.56 - BRK.B·BF.B로 찾으면 이름·데이터 없는 빈 종목 화면 · 교훈 티커는 정확히 일치할 때만 열되, 같은 종목의 표기 차이는 목록 기준으로 맞춘다
## P1780 - v57.56 - 스크리너 첫 화면이 자체 검증에서 진 순위로 정렬돼 GME·AMC가 맨 위 · 교훈 검증에서 효과가 확인되지 않은 순위를 기본 읽기 순서로 쓰지 않는다
## P1779 - v57.55 - 종목 검색 '삼성'은 1초 알림만 뜨고, 없는 티커는 '잠시 후 다시'로 안내 · 교훈 티커는 정확히 일치할 때만 열고, 후보는 사용자가 고른다
## P1778 - v57.55 - 스크리너 가격 칸이 —로 비고, '추세 양호'가 50일선 아래 종목에 붙으며, 한글 이름 검색이 안 되고, 밸류·퀄리티 열이 전부 — · 교훈 표의 라벨은 같은 행의 숫자와 모순되지 않고, 근거 없는 열은 보이지 않는다 · 검사 ci-desktop-continuity
## P1777 - v57.55 - 기기 다크 설정을 무시하고, 다크 모드에서 스크리너 활성 칩·'종가' 칩·빨간 글자가 읽기 어려움 · 교훈 다크 테마에도 WCAG AA 대비를 지킨다
## P1776 - v57.55 - 실적 메모가 무관한 기사에 붙고, 정치 글·잡담이 텔레그램 목록에 올라옴 · 교훈 기사 옆 맥락 줄은 그 기사의 주어에만 붙는다
## P1775 - v57.55 - 금리 갈림길과 시나리오가 정책 경로를 빼고, 필수 조건이 깨진 흐름을 3/4로 부르며, 같은 지표를 두 번 세고, 고용 상태를 둘로 씀 · 교훈 판정 문장은 정책 경로·수준·필수 조건을 함께 보고, 같은 근거를 두 번 세지 않는다
## P1774 - v57.55 - 분기 추세 문장이 데이터와 반대로 '빨라졌다'고 씀(MRNA +260% → +2.1%) · 교훈 추세 문장은 그 근거 숫자와 같은 방향이어야 한다
## P1773 - v57.55 - 같은 날 시장 상태 집계가 종목 차트 탭·포트폴리오(우호 3)와 오늘·시장 상태(우호 2·중립 2)에서 다름 · 교훈 같은 사실은 모든 화면이 같은 판정기와 같은 입력에서 읽는다
## P1772 - v57.55 - 첫 방문 면책 고지 띠가 AI 입력창과 전송 버튼을 가림 · 교훈 알림 띠는 입력 컨트롤을 덮지 않는다
## P1771 - v57.55 - 포트폴리오 보유 종목이 끝내 —로 남고, 한국 6자리 종목은 시세를 받지 못하며, 점검 카드가 현금·쏠림을 잘못 판정 · 교훈 평가할 수 없는 값은 판정에 쓰지 않고, 입력한 값은 '미입력'으로 부르지 않는다
## P1770 - v57.55 - WTI 20거래일 변화율이 화면마다 −7.2/−11.0/−11.4%로 다름 · 교훈 N거래일 변화는 한 헬퍼(sessionPointBack)로만 계산한다
## P1769 - v57.55 - #ticker/NVDA 주소가 빈 화면이 되고, 없는 주소는 이전 화면을 잘못된 주소 아래 남김 · 교훈 모든 주소는 실제 화면 하나로 끝난다 — 빈 화면이나 이전 화면을 남기지 않는다
## P1768 - v57.54 - 분석 노트 검색 색인이 LESSONS에서 만들어지면서도 동기화 검사 대상이 아니어서 2026-10-11 패킷 노트 5개가 검색되지 않음 · 교훈 원천에서 생성되는 산출물은 그 원천을 바꾸는 변경과 같은 동기화 검사에 묶인다 · 검사 ci-knowledge-generated-parity-check · 파일 public-data/knowledge/search-index.json
## P1767 - v57.54 - 예약 AI 시장 분석이 직전 결과로 유지되면 운영 상태 산출물이 계약 검증에 걸려 그 회차 데이터 갱신 전체가 실패함 · 교훈 운영 상태 산출물은 스스로 선언한 어휘로만 상태를 게시한다 · 검사 ci-operations-status-check
## P1766 - v57.54 - AI 번역 응답이 배치의 일부 기사를 빠뜨리면 그 기사는 캐시에도 대체 번역에도 들어가지 않고 사라짐 · 원칙 R245 · 교훈 R245: 화면에 보이는 뉴스는 번역 요청 경로를 가져야 함 / 실패는 명시적 대체로 처리 · 검사 ci-ai-chat-public-route-browser-check
## P1765 - v57.54 - 대시보드 '핵심 뉴스'의 영어 제목이 번역되지 않고 원문으로 계속 남음 · 원칙 R245 · 교훈 R245: 화면에 보이는 뉴스는 번역 요청 경로를 가져야 함 · 검사 ci-data-pipeline-contract-check
## P1764 - v57.54 - S&P 500 종가가 새 거래일로 넘어간 뒤 시장 폭이 도착하기 전까지 대시보드 시장 폭 카드가 통째로 사라지고, 같은 이유로 CI가 실패해 그 시간대의 배포가 모두 막힘 · 교훈 AGENTS: 신선도(날짜가 붙은 직전 값은 참고로 표시) / 데이터 갱신이 배포를 막지 않아야 함 · 검사 ci-esm-core-unit-check, ci-responsive-browser-check, ci-portfolio-vault-e2e
## P1763 - v57.54 - 단축키 도움말이 화면 통합 전 이름(시그널·매크로·테마·트렌드)과 숫자를 그대로 쓰고, 폰 상단 시각이 잘리며, 1px로 접힌 버튼 같은 렌더 결함을 잡는 게이트가 없음 · 교훈 AGENTS: 8화면 정보 구조 / WCAG 2.5.8 대상 크기 · 검사 ci-ui-render-hygiene-check, ci-ui-vocabulary-check, ci-ai-intelligence-contract-check, ci-responsive-browser-check · 파일 src/ui/navigation/screen-shortcuts.js, architecture/ui-vocabulary.json
## P1762 - v57.54 - 한국 종목 순위가 분모보다 크게(890/239) 나오고, 예측력이 없다고 스스로 밝힌 팩터 점수를 백분위·상위 1%처럼 보이며, 차트 첫 방문에서 라이브러리 실패 문구가 뜰 수 있음 · 교훈 AGENTS: 근거 없는 등급·점수 금지, 개발자 문구 금지 / WCAG 1.3.1 제목 구조 · 검사 ci-esm-core-unit-check, ci-screener-auto-refresh-browser-check, ci-ui-vocabulary-check
## P1761 - v57.54 - 같은 신용 지표를 화면마다 중립/경계로 다르게 부르고, 미국 장 시작 전 시세를 '종가'로 표기하며, 운영 사이트에서 영어 뉴스 제목 번역이 한 번도 요청되지 않음 · 교훈 AGENTS: 화면 정직성(한 가지 상태 어휘), 출처는 화면 밖, 읽기 길이 3–5줄, 근거 없는 대표 선택 금지 · 검사 ci-ui-vocabulary-check, ci-ui-render-hygiene-check, ci-regime-scenarios-fixture, ci-esm-core-unit-check · 파일 architecture/ui-vocabulary.json
## P1760 - v57.54 - 버전 숫자 없이 나간 코드 수정이 재방문자에게 닿지 않고, 숨은 탭에서 알림이 울릴 수 없으며, 검색 없는 재시도가 '검색했다'는 프롬프트로 나감 · 원칙 R1 · 교훈 R1 버전 동기화의 전제(코드 변경=버전 변경)가 실제 운영에서 깨짐 / AI 근거 정직성 · 검사 ci-service-worker-cache-policy-check, ci-runtime-contract-check, ci-chat-resilience-check, ci-ai-intelligence-contract-check · 파일 sw.js, index.html, src/app/background-alerts.js
## P1759 - v57.54 - Origin 헤더는 위조할 수 있어 한 접속이 공용 AI의 하루 한도(300회)를 모두 써 버릴 수 있었고, 예산이 바닥나기 직전까지 웹 검색을 그대로 사용 · 교훈 AGENTS: AI 공용 예산 월 $20(owner 2026-10-11) — 예산이 위조 가능한 경계에만 의존 · 검사 ci-worker-anthropic-check · 파일 worker/openai-contract.test.mjs
## P1758 - v57.54 - 일괄 시세 호출이 항상 401로 실패해 종목마다 따로 받았고, Worker가 전달한 원천의 404를 중계 장애로 보고 공개 프록시 3곳에 같은 요청을 다시 보냄 · 교훈 AGENTS: 비용·느린 데이터 정적화 / 화면 정직성(상태 색) / WCAG AA · 검사 ci-proxy-continuity-check, ci-ai-intelligence-contract-check, ci-runtime-contract-check
## P1757 - v57.54 - 새 가격이 없는 주말에도 30분마다 전체 갱신이 돌고, 브라우저가 읽지 않는 66.7MB SEC 원장이 하루 3번 main 이력에 커밋됨 · 교훈 AGENTS: 느린 데이터 정적화·비용 / 로컬 프로듀서 금지(생산은 Actions) · 검사 ci-data-pipeline-contract-check, ci-sec-runtime-projection-check, ci-professional-data-gap-check, ci-data-lineage-audit · 파일 public-data/sec-fundamentals.json, scripts/refresh-cadence.mjs, src/domain/market/market-calendar.js
## P1756 - v57.54 - 첫 화면이 쓰지 않는 글꼴 전체와 차트 라이브러리를 받고, 서버 뉴스가 이미 있는데도 브라우저가 RSS를 다시 모으며, 모두 실패하는 Stooq를 계속 부름 · 원칙 R620 · 교훈 AGENTS: 느린 데이터 정적화·비용(AI 월 $20) / R620 분해 래칫 · 검사 ci-proxy-continuity-check, ci-runtime-contract-check · 파일 index.html
## P1755 - v57.54 - 점수 하나를 읽으려고 전체 상태를 깊은 복제·동결하고, 뉴스마다 정규식을 새로 만들며, 서비스 워커가 재방문 때 모든 스크립트를 다시 내려받음 · 원칙 R620 · 교훈 AGENTS: 데스크톱·모바일·아이패드 반응형 지원(폰 성능) / R620 분해 래칫 · 검사 ci-esm-core-unit-check, ci-reference-adoption-contract-check, ci-service-worker-cache-policy-check, ci-runtime-contract-check · 파일 sw.js
## P1754 - v57.54 - index.html 스타일의 3분의 1이 쓰이지 않는 규칙이고, 고정 근흑색 리터럴이 다크 모드에서 테두리·구분선·배지를 지움 · 원칙 R620 · 교훈 소유자: 다크 모드 지원 / R620 분해 래칫 순감소 · 검사 ci-decomp-hotspot-check, ci-runtime-contract-check · 파일 index.html
## P1753 - v57.54 - 사용자에게 매번 내려가는 고전 스크립트에 호출자 없는 코드와 대상 없는 작성기가 남고, 차트 탭의 '심층 종목 기술 분석' 버튼이 v56.96 이후 아무 일도 하지 않음 · 원칙 R620 · 교훈 AGENTS: 원천 없는 위젯·근거 없는 표시 제거 / R620 분해 래칫(순감소) · 검사 ci-runtime-contract-check, ci-research-flow-contract-check, ci-data-pipeline-contract-check, ci-architecture-contract-check · 파일 index.html
## P1752 - v57.54 - 검증 파이프라인의 빨간 실행 대부분이 코드 결함이 아닌 거짓 실패이고, 실패해도 무엇을 해야 하는지 알려 주지 않음 · 원칙 R626, R1 · 교훈 R1 버전 동기화 단일 소유 / R626 생성물 충돌 필드 단위 / AGENTS: 기록 순서 bump → record-fix → generate-workspace-state · 검사 ci-generated-conflict-fixture, ci-qa-runner-behavior-check, ci-qa-pipeline-contract-check, ci-record-fix-check
## P1751 - v57.54 - Worker가 웹검색·긴 답변을 60초에 끊어 예약 비용을 날리고, 장부가 한 덩어리로 커지며, 업스트림 오류를 공개 캐시함 · 원칙 R606, R634 · 교훈 AGENTS 2026-10-11: AI 월 $20 예산 안에서 항상 사용 / R606 자동 수렴 / R634 신선도 엄격 · 검사 ci-13f-currentness-check, ci-data-pipeline-contract-check, ci-data-refresh-audit, ci-qa-pipeline-contract-check · 파일 worker/openai-contract.test.mjs
## P1750 - v57.54 - 다크 모드에서 주요 버튼이 보이지 않고, 화면 제목이 제목 요소가 아니며, 값이 채워지지 않는 위젯이 남아 있음 · 교훈 소유자: 다크 모드 지원 / 원천 없는 위젯 제거 / 최소 글자 12px / WCAG AA · 검사 ci-runtime-contract-check, ci-capability-claim-contract-check, ci-responsive-browser-check
## P1749 - v57.54 - 리서치 화면에 같은 목록이 세 번 나오고 제목·섹션명·입력창 표기가 제각각 · 교훈 소유자 2026-10-03: 섹션마다 시각 하나 + 짧은 해설 / 중복 제거 · 검사 ci-masters-contract-check, ci-atlas-contract-check, ci-principles-contract-check, ci-research-flow-contract-check
## P1748 - v57.54 - 종목·스크리너 화면에서 섹션 순서가 렌더마다 바뀌고 분모·PER 기준·용어가 화면 안에서 서로 맞지 않음 · 교훈 소유자 2026-10-14: 한 화면 안의 논리 일관성과 화면 간 유기적 연결 · 검사 ci-esm-core-unit-check, ci-entity-quality-browser-check, ci-architecture-browser-check, ci-screener-workbench · 파일 src/domain/scenarios/theme-stage.js
## P1747 - v57.54 - 거시 갈림길이 동점을 숨기고 같은 8갈래를 두 번 보이며, 테마 회전 문장이 국내 현상을 시장 전체처럼 읽게 함 · 교훈 소유자 2026-10-14: 애매하면 안 하느니 못함 — 근거와 결론, 화면 간 연결이 일관돼야 함 · 검사 ci-scenario-guidance-fixture, ci-esm-core-unit-check
## P1746 - v57.54 - 오늘·시장 상태 화면에서 '지금 구조'와 '앞으로의 갈림길'이 따로 놀고 문구·순서·날짜 형식이 화면마다 다름 · 교훈 소유자 2026-10-14: 새 기능이 기존 화면에 녹아들게, 문구·시각 하나하나와 인과 흐름 · 검사 ci-scenario-guidance-fixture, ci-esm-core-unit-check
## P1745 - v57.54 - AI 패널이 화면마다 대화가 끊기고 이전 대화를 다시 열 수 없음 · 교훈 소유자 2026-10-14: 이전 대화를 세션처럼 저장·기억, 저장 여부는 첫 대화 때 묻기 / AI 항상 사용 · 검사 ci-ai-intelligence-contract-check · 파일 js/aio-chat.js, src/ai/session/chat-sessions.js, src/ui/components/chat-sessions.js, src/ai/context/panel-contexts.js
## P1744 - v57.54 - 티커 없는 전망·테마 질문의 AI 답변에 시각 자료가 없고 관점 대비가 없음 · 교훈 소유자 2026-10-13: 직관적으로 이해할 수 있게(시각) + 각 영역·전문가 관점의 선택지 설명 · 검사 ci-scenario-guidance-fixture · 파일 src/ui/components/ai-answer-visuals.js
## P1743 - v57.54 - 앞을 보는 갈림길이 소유자 예시(금리·CPI·고용)에만 묶여 있고 테마·자동 운영이 없음 · 교훈 AGENTS 소유자 2026-10-13: 예시가 아니라 모든 국면·테마에 같은 구조로 적용, 가능성·해석은 데이터와 함께 자동으로 계속 갱신 · 검사 ci-scenario-guidance-fixture · 파일 src/domain/market/macro-crossroads.js, src/domain/scenarios/exposures.js, src/domain/scenarios/analogs.js, src/domain/scenarios/theme-playbook.js, scripts/build-scenario-state.mjs, public-data/scenario-state.json
## P1742 - v57.54 - 화면과 AI가 지금까지의 시장만 요약하고 앞으로의 갈림길과 사용자 대응을 말하지 못함 · 교훈 AGENTS 소유자 2026-10-12/10-13: 가능성·기회비용·유리한 쪽 설명은 허용·기대, 가격·수량·시점·종목 지시와 지어낸 확률만 금지 · 검사 ci-scenario-guidance-fixture · 파일 src/domain/market/macro-crossroads.js
## P1741 - v57.54 - AI 답변이 실적·차트 질문에도 글만 내보내 수치 흐름을 한눈에 볼 수 없음 · 교훈 owner 2026-10-03 텍스트+시각 균형 원칙 · 검사 ci-ai-intelligence-contract-check · 파일 src/ui/components/ai-answer-visuals.js
## P1740 - v57.54 - AI 채팅이 질문 의도·종목 맥락을 놓치고 한 가지 답변 틀과 오래된 지식 경계를 강제 · 교훈 AGENTS AI 협업 원칙: 질문 맥락 이해·근거 기반 답변·만료 자료 단정 금지 · 검사 ci-ai-intelligence-contract-check
## P1739 - v57.53 - 장중 속보 목록 링크가 24px보다 낮아 접근성 게이트가 실패 · 교훈 WCAG 2.5.8 터치 영역 24px · 검사 ci-accessibility-matrix
## P1738 - v57.53 - 10년물·3개월물 금리의 정규장 전 시세를 '장 마감 종가'로 표시해 스냅샷·히스토리가 어긋나고 데이터 커밋 CI가 실패 · 교훈 완료 종가만 종가로 표시 · 검사 ci-market-snapshot-contract-check, ci-history-field-time-contract-check
## P1737 - v57.53 - 자동 산출물이 생겨도 화면이 수동 값을 읽음 · 교훈 자동 원천 우선 · 검사 ci-manual-reference-expiry-check, ci-runtime-contract-check
## P1736 - v57.53 - 남은 수동 값이 조용히 낡아도 화면은 현재 값처럼 표시 · 교훈 만료된 값을 현재처럼 보이지 않게 · 검사 ci-manual-reference-expiry-check
## P1735 - v57.53 - 휴장일 표가 세 곳에 따로 있고 브리핑 일정 표는 2026년만 있음 · 교훈 단일 원천 · 검사 ci-market-session-contract-check
## P1734 - v57.53 - 한은 기준금리·한국 CPI·수출 잠정치·NAAIM이 운영자 수동 웹검색 스냅샷(8/21)에 멈춤 · 교훈 모델 요약값 발행 금지 / 공식 원천 대조 · 검사 ci-official-references-check
## P1733 - v57.53 - ISM PMI 발표일이 수동 목록(12월까지)뿐 · 교훈 공표 규칙 기반 계산 · 검사 ci-data-pipeline-contract-check
## P1732 - v57.53 - 연준 정책금리 범위가 문자열 "3.75-4.00%"로 하드코딩돼 다음 FOMC 이후 낡음 · 교훈 수동 값 자동화 · 검사 ci-data-pipeline-contract-check, ci-runtime-contract-check
## P1731 - v57.53 - FOMC 회의 일정이 손으로 적은 표(12/9까지)뿐이라 다음 해 일정·일정 변경이 반영되지 않음 · 교훈 수동 값 자동화 / fail-closed · 검사 ci-data-pipeline-contract-check, ci-artifact-semantics-check · 파일 scripts/lib/official-calendars.mjs
## P1730 - v57.52 - 장중 속보 칸 화면과 브리핑→뉴스 주제 handoff · 교훈 잠정 표시 명시 · 검사 ci-esm-core-unit-check
## P1729 - v57.52 - AI 맥락이 화면과 다른 입력·틀(Bull/Base/Bear)을 쓰고 코스피·뉴스 창·장중 속보·기준 시각을 몰랐으며, 단어 수 기반 어조 표시가 남아 있었음 · 교훈 근거 없는 신호 금지 / 화면과 AI 한 정의 · 검사 ci-ai-intelligence-contract-check, ci-esm-core-unit-check
## P1728 - v57.52 - 한국 종목·코스닥 실시간 등락률이 한 세션 어긋난 공급자 전일종가로 계산돼 과장(삼성전자 −6.59% vs −5.58%, 코스닥 −6.19% vs −1.43%) · 교훈 종가 기준 / fail-closed · 검사 ci-esm-core-unit-check, ci-entity-quality-browser-check
## P1727 - v57.52 - 시나리오 '현재 조건 부합'과 부합 수의 신용 정의가 다르고, 원화 보합권 기준·브리핑 다음 단계(한국·뉴스)가 어긋남 · 교훈 한 정의 · 검사 ci-regime-scenarios-fixture, ci-scenario-guidance-fixture, ci-esm-core-unit-check
## P1726 - v57.52 - 유가 5일 반등(+4.8%)이 20일 '하락' 판정에 가려지고, 현물-선물 혼합 브렌트 스프레드를 해석 · 교훈 같은 기준 비교 / 판정 불변 · 검사 ci-codex-structure-regression-fixture
## P1725 - v57.52 - 기준일이 다른 값을 한 문장·한 칩에서 섞음(코스피 10/13 vs 원/달러 10/9, 미국장 섹션 vs 실시간 띠 부호 반대) · 교훈 기준일 명시 · 검사 ci-regime-scenarios-fixture
## P1724 - v57.52 - 오늘 '직전 종가 대비 변화'에서 코스피가 빠짐(비교 기준일 10/9가 한국 휴장일) · 교훈 종가 기준 — 시장별 세션 · 검사 ci-regime-scenarios-fixture
## P1723 - v57.52 - 하루 급변(코스피 −5.46%, 5일 −13.8%)이 판정·브리핑 리드·홈·한국 참여도·테마에 근거 있게 올라오지 않음 · 교훈 근거 있는 서술(기록 백분위), 새 등급 없음 · 검사 ci-regime-scenarios-fixture, ci-korea-participation-fixture
## P1722 - v57.52 - 텔레그램 지정학 기사(영국 기관: 호르무즈 선박 피격)가 '한국장' 수급 태그로 분류됨 · 교훈 분류는 문맥 근거 · 검사 ci-data-pipeline-contract-check
## P1721 - v57.52 - 원/달러가 여러 화면에서 10/9 값에 고정되고, 브렌트 유럽 현물(10/6)을 WTI 선물과 비교해 36달러 스프레드를 해석 · 교훈 같은 기준끼리만 비교 · 검사 ci-data-pipeline-contract-check, ci-codex-structure-regression-fixture
## P1720 - v57.52 - 뉴스가 KST 08:00 마감 묶음뿐이라 한국 장중 급락(코스피 −5.46%) 기사가 다음 날 08시 이후까지 화면·해설·AI에 0건 · 교훈 정본 창 유지 + 잠정 칸은 명시 라벨 · 검사 ci-data-pipeline-contract-check, ci-artifact-semantics-check, ci-esm-core-unit-check
## P1719 - v57.52 - 서버 시장 해설이 날짜·시각 숫자를 지수 값으로 읽는 검증기 오탐으로 차단되고(발행률 63%), 차단 시 재시도·직전본 없이 카드가 비었음 · 교훈 근거 검증은 오탐 없이, 실패는 투명하게 · 검사 ci-data-pipeline-contract-check
## P1718 - v57.52 - 30분 데이터 갱신을 보완하는 Worker dispatch가 Cloudflare에서 예외로 한 번도 실행되지 않아, 공개 데이터 갱신 간격이 중앙값 4시간·최대 13시간 · 교훈 운영 경로는 실제 런타임 의미로 검증 · 검사 ci-data-plane-contract-check · 파일 worker/data-plane.js
## P1717 - v57.51 - 배포 후 확인: 13F 자료 도착 시 종목 요약 재렌더가 '최근 공시' 줄을 지우고, 실적 달력 '대형주 일정 미확인 N개'가 매주 30여 개로 소음이 됨 · 교훈 근거 없는 신호 금지 — 구분할 수 없는 상태를 수치로 노출하지 않음
## P1716 - v57.51 - 종목 화면에 최근 공시(8-K·10-Q·10-K) 경로가 없었음 · 교훈 원천 근거 연결 · 검사 ci-sec-runtime-projection-check, ci-entity-summary-fixture
## P1715 - v57.51 - 시장 폭이 관찰 목록 편향을 드러내지 않았고, 거래대금 정의·한국 거래대금·상대 거래량이 비어 있거나 틀림 · 교훈 원천 없는 필드 퇴역 / 분모 명시 · 검사 ci-data-pipeline-contract-check, ci-screener-workbench-contract
## P1714 - v57.51 - 유니버스 커버리지 공백: 코스닥150 비중 50%·미국 중형주 91% 누락, 3종목 미만 하위 테마가 순위에서 제외 · 교훈 커버리지 — 대표 지수 대비 공백 명시 · 검사 ci-runtime-contract-check, ci-architecture-contract-check
## P1713 - v57.51 - 유니버스 정합성: 상장폐지·티커 변경 종목 잔존, 코드-이름 불일치, GICS와 다른 섹터, 노후 지수 태그, 주식 클래스 이중 계산 · 교훈 티커 추정 금지 — 공식 구성 목록 근거 · 검사 ci-data-pipeline, ci-runtime-contract-check, ci-structural-check, ci-architecture-contract-check
## P1712 - v57.51 - 실적 일정이 주말 UTC 실행에서 지난주를 조회하고 ASML·TSM 같은 대형주 누락을 알리지 않음 · 교훈 원천 없는 값 금지 — 누락을 "발표 없음"으로 읽히게 두지 않음 · 검사 ci-data-pipeline-contract-check
## P1711 - v57.51 - 뉴스·텔레그램 발행 주체 판정이 일반 단어 회사명·분석 주체 은행·목록형 게시물·제품명 추론으로 오탐 · 교훈 티커 추정 금지 · 검사 ci-reference-adoption-contract-check, ci-data-pipeline
## P1710 - v57.51 - 시장 뉴스 40칸이 같은 주제 의역 기사와 CFD 브로커 마케팅 글로 채워지고 출처에 URL이 그대로 표기 · 교훈 뉴스는 큐레이션 — 원천 확대가 아니라 선별 품질 · 검사 ci-data-pipeline-contract-check
## P1709 - v57.51 - 종목 뉴스 메모의 약 20%가 다른 회사 기사였고 90종목 고정 수집이라 나머지는 늘 비어 있었으며, 미검증 메모가 AI와 검색에 들어감 · 교훈 티커 추정 금지 — 발행 주체 미확인 기사를 종목 근거로 사용 · 검사 ci-data-pipeline-contract-check
## P1708 - v57.51 - 리츠·금융의 매출 계정을 소계로 잡아 순이익률 7,491%·성장률 부호 반전, 극단 비율이 표시 없이 노출 · 교훈 근거 없는 등급 금지 · 검사 ci-sec-runtime-projection-check, ci-entity-summary-fixture, ci-esm-core-unit-check
## P1707 - v57.51 - SEC 발행주식 수가 2009년 값이거나 1000배인 종목이 PER·참고 시가총액·밸류 순위를 왜곡 · 교훈 근거 없는 값 금지 — 기간이 다른 주식수와 현재 가격 혼합 · 검사 ci-sec-runtime-projection-check, ci-entity-summary-fixture, ci-domain-parity-check
## P1706 - v57.51 - 섹터 ETF 11개와 IWM·DIA가 주식으로 집계되고, ETF·원자재 신탁에 SEC 재무가 붙음 · 교훈 원천 없는 값 금지 — ETF에는 발행사 재무가 없음 · 검사 ci-data-pipeline, ci-sec-runtime-projection-check
## P1705 - v57.51 - 도쿄·대만 상장 4종목이 USD·뉴욕 시간으로 기록돼 통화·세션·거래대금이 틀리고 미국 시장 폭·순위 모집단에 섞임 · 교훈 종가 기준 — 통화·세션 기준을 행마다 선언 · 검사 ci-market-session-contract-check, ci-data-pipeline, ci-screener-market-fixture
## P1704 - v57.51 - 한국 종가가 거래소 종가와 달랐고(마감 동시호가 미반영) 공급자 결측 세션(10/12) 때문에 한국 179행 전체가 한 세션 뒤처짐 · 교훈 종가 기준 — 공급자 종가를 거래소 종가와 대조 없이 사용 · 검사 ci-data-pipeline-contract-check, ci-operations-slo
## P1703 - v57.50 - VIX 장외(글로벌 거래 시간) 값을 '장 마감 종가'로 표시해 스냅샷·히스토리·시장 해설 입력이 어긋나고 데이터 커밋 CI가 실패 · 교훈 종가 기준(close-basis) — 장외 값은 종가가 아님 · 검사 ci-market-snapshot-contract-check, ci-history-field-time-contract-check, ci-qa-pipeline-contract-check
## P1702 - v57.50 - 코스피 -5.46% 급락일에 서버 시장 해설 전체가 'N% 이상' 같은 근사 표현 때문에 차단됨 · 교훈 검증은 표현의 뜻대로(과잉 차단 금지) · 검사 ci-data-pipeline-contract-check
## P1701 - v57.50 - VIX 구간 결과 산출물이 일주일 캐시라 새 군집 수·표준오차 필드가 10/20까지 공개되지 않음 · 교훈 생산물 필드 추가 시 소비 경로 끝까지 확인 · 파일 scripts/build-stress-outcomes.mjs
## P1700 - v57.50 - 퇴역한 점수·화면 조각이 DOM과 계산에 남음 — 홈 "지금 매매해도 될까?" 그리드, 재무 화면 시장 리스크 레이더, AI 자동 점수 그림 · 교훈 퇴역은 DOM·계산·문구 전체에서 · 검사 ci-architecture-browser-check, ci-architecture-contract-check, ci-structural-check
## P1699 - v57.50 - 같은 지표의 기준·기준일이 표면마다 다름 — AI 헤더 실시간 vs 화면 종가, RSI 70 vs 78, VIX·HY·시장 폭 구간, 섹터 1일·1주 원천, 포트폴리오 섹터 분모 · 교훈 한 개념 한 기준(RULES 단일 출처) · 검사 ci-ai-intelligence-contract-check, ci-chat-resilience-check, ci-runtime-contract-check, ci-desktop-continuity-check
## P1698 - v57.50 - 지표의 이면·방법론 결함 — 근거 없는 종합 심리 점수, 쪼개져 부풀린 VIX 구간 사례 수, 우연 수준 부호로 단정한 순위 검증, 기준과 무관한 경고·사분면 확정 · 교훈 근거 없는 등급 제거·표본 한계 명시 · 검사 ci-esm-core-unit-check, ci-codex-structure-regression-fixture, ci-portfolio-vault-e2e, ci-review-integrity-unit-check
## P1697 - v57.50 - 화면 간 결론에서 다음 화면으로 갈 때 맥락이 따라가지 않고, 거시·브리핑·테마 상세에는 다음 단계가 없음 · 교훈 각 페이지는 하나의 논리 흐름 + 화면 간 다리(소유자 2026-10-04) · 검사 ci-architecture-browser-check, ci-theme-research-browser, ci-masters-browser, ci-knowledge-route-bridge-contract
## P1696 - v57.50 - 용어 사전·검색에서 원리 화면을 열면 고른 개념이 사라지고, 변동성 장(N1~N15) 문서 링크 15개는 퇴역한 옵션 화면을 가리켜 이동 실패 · 교훈 라우트 퇴역 시 모든 링크 원천 갱신 · 검사 ci-knowledge-route-bridge-contract, ci-knowledge-generated-parity-check
## P1695 - v57.50 - 원/달러 같은 날짜에 관측이 여럿이면 다음 날 새벽 틱이 정산 종가를 덮어씀 · 교훈 종가 기준(close-basis) · 검사 ci-esm-core-unit-check, ci-market-session-contract-check
## P1694 - v57.50 - 종가 경로 트레이딩 점수가 시장 폭으로 200일선 비율을 읽음(나머지 경로와 점수 구간은 20일선 기준) · 교훈 필드 이름은 실제 의미와 일치 · 검사 ci-native-decision-evidence, ci-domain-parity-check
## P1693 - v57.50 - 종목 화면 "같은 섹터 비교"가 한글 라벨을 검색어로 넘겨 스크리너에서 기술 섹터 0건 · 교훈 화면 간 연결은 데이터 키로 전달(표시 라벨 금지) · 검사 ci-esm-core-unit-check
## P1692 - v57.50 - 정규식 백슬래시 손상으로 차트 패턴의 진행 중 봉 제외와 한국 종목 통화 판별이 동작하지 않음 · 교훈 node heredoc 치환 금지(백슬래시 손실) — Edit 도구 사용 · 파일 js/aio-core.js, js/aio-workspace.js
## P1691 - v57.50 - 같은 신용 상태를 화면마다 다른 기준으로 판정 — HY가 20거래일 +45bp 확대 중인데 브리핑·시나리오·거시 게이지는 "안정" · 교훈 한 개념 한 판정 함수(RULES 단일 출처) · 검사 ci-esm-core-unit-check, ci-domain-parity-check, ci-regime-scenarios-fixture
## P1690 - v57.49 - 배포판 AI가 종가 근거 행을 정확히 복사했는데도 claim 유형 표시가 'market_data'라 수치가 모두 제거됨 · 교훈 실제 모델 출력 형태로 계약 검증 · 검사 ci-ai-intelligence-contract-check
## P1689 - v57.49 - S&P 500 지도의 1일·1주 탭이 데이터가 있어도 배포판에서 한 번도 켜지지 않고, 신용 충돌 문구가 한 달째 확대를 '좁아졌다'로만 말함 · 교훈 생산물 필드 추가 시 소비 경로 끝까지 확인 · 검사 ci-esm-core-unit-check · 파일 src/data/normalize/screener.js
## P1688 - v57.49 - AI 답변이 화면에 있는 VIX·10년물 종가를 근거로 묶지 못해 수치를 모두 지우고, 서버 시장 해설 검증기가 다른 지표의 등락률을 통과시킴 · 교훈 근거 결합 · 종가 기준 · 매매 지시 금지 · 검사 ci-ai-intelligence-contract-check, ci-data-pipeline-contract-check · 파일 src/ai/context/close-basis-evidence.js
## P1687 - v57.49 - 스크리너 재무 팩터가 180일 신선도 기준으로 사실상 꺼지고, 항상 0건인 필터와 종목 화면의 모순된 판정·단위가 남음 · 교훈 한 규칙 한 출처 · 원천 없는 위젯 금지 · 판정과 표시 일치 · 검사 ci-esm-core-unit-check, ci-screener-workbench-contract, ci-fiscal-quality-fixture · 파일 src/domain/fundamental/period.js
## P1686 - v57.49 - S&P 500 지도가 현재 비중으로 과거 수익률을 가중해 1·3개월 수익률을 부풀리고, 테마 화면에 근거 없는 RRG 등급·잘린 산점도·반대 색 규칙이 섞임 · 교훈 사후 정보 편향 금지 · 근거 없는 등급 금지 · 같은 화면 같은 색 의미 · 검사 ci-esm-core-unit-check
## P1685 - v57.49 - 24시간 자산의 일요일 체결이 종가로 섞여 '20일' 변화와 환율 축 판정이 뒤집히고, 거시 새 카드의 단위·주기·판정이 값과 맞지 않음 · 교훈 종가 기준 · 같은 기간 비교 · 근거 없는 등급 금지 · 검사 ci-esm-core-unit-check, ci-codex-structure-regression-fixture, ci-scenario-guidance-fixture
## P1684 - v57.49 - 포트폴리오 손익·비중이 통화를 섞어 계산되고, 근거 없는 등급과 매매 권유가 남아 있으며, 13F 주식 분할이 '보유 확대'로 읽힘 · 교훈 기준 통화 단일 경로 · 근거 없는 등급 금지 · 매매 지시 금지 · 검사 ci-review-integrity-unit-check, ci-esm-core-unit-check, ci-runtime-contract-check
## P1683 - v57.49 - 텔레그램 요약 파일이 관측 계보 행까지 함께 내려보내 커지고, 숫자 HTML 엔티티가 남으며, 원천 종가가 빈 세션을 건너뛴 1일·5일 수익률이 다른 기간을 쓴다 · 교훈 생산물 크기 예산 · 결측을 다른 기간 값으로 대체 금지 · 검사 ci-runtime-contract-check, ci-artifact-semantics-check, ci-data-lineage-audit · 파일 public-data/telegram-observed.json
## P1682 - v57.48 - 무료 공식 데이터 레인이 처음 도착하자 거시 화면 브라우저 게이트가 실패해 push CI와 배포가 막힘 · 교훈 기능 추가 시 고정 게이트 동기화 · 검사 ci-architecture-browser-check
## P1681 - v57.48 - 전문가 검토 반영이 일부만 닫힘 — 오래된 테마 순위의 '지금' 판단, 날짜 없는 기여 분석, AI 물가 관측월·URL 날짜·묵은 브리핑, 지도 기준일 혼합 · 원칙 R3 · 교훈 R3 사후 분석 · 공통 현재성 admission · 검사 ci-review-integrity-unit-check, ci-ai-intelligence-contract-check, ci-esm-core-unit-check
## P1680 - v57.48 - X22 수정이 PM·IR 같은 실제 종목까지 막고, S&P 500 지도가 시세 tick마다 다시 그려지며, verify-aio 자체 검사가 실패 · 원칙 R3 · 교훈 R3 사후 분석 · 인계 주장 재검증 · 파일 js/aio-tests.js
## P1679 - v57.48 - S&P 500 sector map added; the Telegram digest no longer blocks the data boot path · 교훈 A map's areas must come from the index's own weights; a partial map says what is missing. · 검사 ci-data-lineage-audit · 파일 scripts/fetch-sp500-weights.mjs
## P1678 - v57.48 - Reading surfaces over-claimed (VaR as maximum loss, causal education text) and hid scope or evidence · 교훈 Education and labels describe conditions and scope; they do not promise ranges, causes or coverage the data does not carry. · 검사 ci-esm-core-unit-check
## P1677 - v57.48 - Screens disagreed on whether a 10/9 close may be read as today, and on which records validate the ranking · 교훈 One admission rule for 'current' across screens: a dated close is a dated reference until the latest completed session arrives.
## P1676 - v57.48 - AI answers lost sentences to decimal points and URLs, treated role words as tickers and missed facts the screen shows · 교훈 Post-processing must remove whole unsupported claims, never fragments; an AI card states its own basis. · 검사 ci-ai-intelligence-contract-check, ci-esm-core-unit-check
## P1675 - v57.48 - Portfolio and theme arithmetic accepted the wrong benchmark, mismatched dates, stale members and mislabelled cohorts · 교훈 A comparison is valid only on the same basis date, the same population and a label that matches its definition.
## P1674 - v57.47 - Research library shelf was a row of colour bars, not a library a reader could browse · 교훈 Adopt a reference's interaction model, not only its look, and never let a visual dimension imply a quantity the data does not carry. · 파일 src/ui/knowledge/research-shell.js
## P1673 - v57.47 - Stale-data empty states read as 'no match' and 'still checking' · 교훈 An empty state names its cause: missing data, held data and filtered-out data are different messages.
## P1672 - v57.47 - Gates pinned dead legacy writers as presence markers · 원칙 R705 · 교훈 R705: retiring a surface retires its writers; a gate must pin the behavior the user sees, not the presence of a function name. · 검사 ci-architecture-contract-check
## P1671 - v57.47 - KR supply plane kept fetching Naver investor flows and candles into hidden folds · 원칙 R705 · 교훈 R705: retiring a surface retires its writers, fetchers and timers in the same change. · 검사 ci-runtime-contract-check
## P1670 - v57.47 - Retired surfaces left live writers, timers, a no-op button and ghost price alerts · 원칙 R705 · 교훈 Retiring a surface retires its writers: removing an element removes the code that writes it, the timers and hooks that call that code, and any contro… · 검사 ci-architecture-contract-check
## P1669 - v57.47 - Chat '차트 자세히 보기' opened the chart tab on the previous company · 교훈 One bridge per navigation intent: every 'open this ticker's chart' entry point goes through the same function, so a contract change cannot leave a st… · 검사 ci-architecture-contract-check
## P1668 - v57.47 - Boot fetched screener.json twice and the 0.6MB SEC fundamentals projection on every route · 교훈 Fetch on demand: a shared artifact is fetched once per freshness window and a route-specific projection is loaded by the route that renders it, not b… · 검사 ci-esm-core-unit-check, ci-architecture-contract-check
## P1667 - v57.47 - route-owners.json declared 35 native surfaces that page rebuilds had removed · 원칙 R352, R704 · 교훈 Registry claims must be executable: an ownership manifest that is never checked against the page drifts silently (same class as R352 F-02 hardcoded a… · 검사 ci-architecture-contract-check · 파일 index.html
## P1666 - v57.47 - 데이터 갱신 작업이 배포 대기로 갱신 잠금을 5~9분 붙잡고, 감시는 GitHub 예약이 빠져 3일에 11번만 돔 · 원칙 R606 · 교훈 소유자 원칙: 늦은 데이터 금지 · 자동화 효율 · 검사 ci-codex-structure-regression-fixture, ci-qa-pipeline-contract-check · 파일 scripts/ci-codex-structure-regression-fixture.mjs
## P1665 - v57.47 - 데이터 감시 작업이 한 번 실패하면 계속 실패하고, 30분 갱신 호출 토큰이 Worker에 한 번도 실리지 않음 · 교훈 소유자 원칙: 늦은 데이터 금지 · 자동화 신뢰성 · 검사 ci-codex-structure-regression-fixture · 파일 scripts/ci-codex-structure-regression-fixture.mjs
## P1664 - v57.47 - 화면 파일 하나만 고쳐도 대부분의 브라우저 검사가 선택되고, 화면 크기 검사가 순서대로만 돌아 QA가 길어짐 · 교훈 소유자 2026-10-12 QA·검증 효율 · 검사 ci-codex-structure-regression-fixture, ci-qa-pipeline-contract-check · 파일 scripts/ci-codex-structure-regression-fixture.mjs
## P1663 - v57.47 - 투자 심리·시장 폭 화면에 지표 원리를 배울 자리가 없고, 로컬 QA가 작업보다 오래 걸림 · 교훈 소유자 2026-10-12 깊이 학습 연결 · QA 효율 · 검사 ci-codex-structure-regression-fixture, ci-skill-contract-check · 파일 scripts/ci-codex-structure-regression-fixture.mjs
## P1662 - v57.47 - 종목 품질 브라우저 검사가 독립된 6개 경우를 순서대로 돌려 QA가 길어짐 · 교훈 QA 효율(owner 2026-10-12) · 검사 ci-entity-quality-browser-check · 파일 scripts/ci-entity-quality-browser-check.mjs
## P1661 - v57.47 - 검증에 실패한 0~100 시장 점수를 대신할 근거 있는 비교가 화면에 없음 · 원칙 R298 · 교훈 R298 · AGENTS 근거 없는 등급 제거 · 검사 ci-codex-structure-regression-fixture · 파일 scripts/ci-codex-structure-regression-fixture.mjs
## P1660 - v57.47 - 카드 접힘 칸이 근거·출처 목록이라 더 배우려는 사용자에게 원리를 알려주지 않음 · 교훈 소유자 2026-10-12 깊이 학습 연결 · 출처 화면 밖(2026-10-06) · 검사 ci-codex-structure-regression-fixture · 파일 src/domain/content/axis-deep-dives.js, scripts/ci-codex-structure-regression-fixture.mjs
## P1659 - v57.46 - 시장 상태 6축 카드가 길어 한 화면 흐름이 끊김 · 교훈 읽기 길이 기준(owner 2026-10-05) · 검사 ci-architecture-browser-check · 파일 scripts/ci-architecture-browser-check.mjs
## P1658 - v57.46 - 설명이 달린 카드에 키보드로 들어갈 수 없음 (U01) · 교훈 WCAG 2.1.1 키보드
## P1657 - v57.46 - 검증 실패한 종합 점수가 AI 답변 머리말과 내보내기에 인용됨 · 원칙 R298 · 교훈 AGENTS 근거 없는 등급 제거 · R298 · 파일 js/aio-chat.js
## P1656 - v57.46 - 일봉 보충이 최근 거래일의 정규장 종가 기록을 덮어써 시장 환경 점수가 보류됨 · 원칙 R298 · 교훈 R298/P1345 종가 기준 근거 보존 · 검사 ci-codex-structure-regression-fixture · 파일 scripts/ci-codex-structure-regression-fixture.mjs
## P1655 - v57.46 - 브라우저 개인 Google/Perplexity 검색 경로가 공용 AI 웹검색과 따로 남아 있음 · 교훈 웹검색 단일 경로(owner 2026-10-12) · 검사 ci-native-search-check, ci-chat-resilience-check, ci-ai-intelligence-contract-check, ci-connection-access-check · 파일 scripts/ci-native-search-check.mjs
## P1654 - v57.45 - 유동성·성장·원자재 지표, 경제 일정, 한국 종목 재무가 무료 공식 원천에서 수집되지 않음 · 교훈 무료 공식 원천 우선(owner 2026-10-11) · 검사 ci-codex-structure-regression-fixture · 파일 scripts/ci-codex-structure-regression-fixture.mjs
## P1653 - v57.45 - 휴대폰·아이패드에서 AI 질문 입력이 느리고 연결 확인이 쉽게 실패하며, AI 켜기·웹검색 스위치와 페이지별 채팅이 흩어져 있음 · 교훈 owner 2026-10-12: AI 항상 사용·웹검색 자동·단일 AI 패널 · 반응형 지원(2026-10-11) · 검사 ci-codex-structure-regression-fixture · 파일 scripts/ci-codex-structure-regression-fixture.mjs
## P1652 - v57.44 - 오래된 재무가 현재처럼 순위에 쓰이고, AI 대화·운영 노트·도구 문서가 지난 결정을 따름 · 원칙 R141, R315, R474 · 교훈 결측을 중립값으로 대체 금지 · 매매 지시 금지(owner 2026-10-12) · 반응형 재승인(2026-10-11) · AI 예산 $20(2026-10-11) · 검사 ci-codex-structure-regression-fixture · 파일 scripts/ci-codex-structure-regression-fixture.mjs
## P1651 - v57.44 - 한국장 급락이 화면에 해석되지 않고 AI 해설에 인용 토큰이 그대로 노출됨 · 교훈 P1628 한국 지수는 KRX 세션 기준 · 신선도 원칙(owner 2026-10-12) · 검사 ci-codex-structure-regression-fixture · 파일 scripts/ci-codex-structure-regression-fixture.mjs
## P1650 - v57.43 - 엔티티 품질 CI 게이트가 필수 fixture 미추적과 정당한 한국 순위 보류를 실패로 처리 · 원칙 R670 · 교훈 R670 완료 종가 기준 · 화면 정직성(원천 없는 위젯 숨김)과 게이트의 일치 · 검사 ci-entity-quality-browser-check
## P1649 - v57.43 - 한국 스크리너가 순위 0개 이유 없이 미국 팩터 세션을 표시하고 정본·QA 범위가 현재와 어긋남 · 교훈 반응형 지원 재승인(2026-10-11)·정본 파생 원칙 · 검사 ci-codex-structure-regression-fixture, ci-page-data-timeline-contract-check, ci-architecture-contract-check · 파일 scripts/ci-codex-structure-regression-fixture.mjs
## P1648 - v57.43 - 뉴스 목록에 시세 페이지·공시 목록·재게시·같은 사건 중복이 섞임 · 교훈 선별 우선 원칙(중요 사건 우선) · 검사 ci-codex-structure-regression-fixture · 파일 scripts/ci-codex-structure-regression-fixture.mjs
## P1647 - v57.43 - 오래 열린 탭이 첫 스냅샷·공유 자료·차트·재무를 계속 보여 줌 · 교훈 느린 데이터 정적화 원칙 — 정적 자료도 revision 기준 갱신 필요 · 검사 ci-codex-structure-regression-fixture · 파일 scripts/ci-codex-structure-regression-fixture.mjs
## P1646 - v57.43 - 종목·포트폴리오 계산과 문장이 경계 입력에서 사실과 어긋남 · 교훈 티커 추정 금지·결측을 중립값으로 대체 금지 · 검사 ci-codex-structure-regression-fixture · 파일 scripts/ci-codex-structure-regression-fixture.mjs
## P1645 - v57.43 - AI 시장 해설이 허위 변화율·불가능한 조건 수·확률·직접 지시를 통과시킴 · 교훈 제품 원칙: 매매 지시 금지·근거 없는 수치 금지 · 검사 ci-codex-structure-regression-fixture · 파일 scripts/ci-codex-structure-regression-fixture.mjs
## P1644 - v57.43 - 시장 판정이 서로 다른 날짜의 입력과 오래된 종가를 섞어 현재처럼 읽음 · 교훈 P1533 세션 기준 정렬 — 일부 읽기 함수가 공통 기준 밖에 있었다 · 검사 ci-codex-structure-regression-fixture, ci-scenario-guidance-fixture · 파일 scripts/ci-codex-structure-regression-fixture.mjs
## P1643 - v57.42 - 숫자 설명이 브라우저 기본 툴팁에만 있어 휴대폰·키보드에서 보이지 않고 관측 시점도 없음 · 교훈 P1505 출처는 화면 밖(hover)·날짜는 숫자 옆 — hover가 터치·키보드에서 동작하지 않던 공백 · 검사 ci-scenario-guidance-fixture · 파일 scripts/ci-scenario-guidance-fixture.mjs
## P1642 - v57.42 - 리서치 라이브러리에서 전체 소장 자료를 한눈에 볼 수 없음 · 교훈 소유자 자료 통합(integrate) · 검사 ci-runtime-contract-check
## P1641 - v57.42 - 오늘 화면에 섹터별 등락이 없어 하루 순환매를 볼 수 없음 · 교훈 화면 데이터는 최신 생산물을 따른다 · 검사 ci-scenario-guidance-fixture · 파일 scripts/ci-scenario-guidance-fixture.mjs
## P1640 - v57.42 - 종목 요약이 세 블록에서 같은 수익률·순위를 반복하고 기술·재무 분석으로 이어지지 않음 · 교훈 8화면 통합 시 대체된 레거시 코드 삭제(AGENTS 정보구조) · 검사 ci-entity-quality-browser-check
## P1639 - v57.42 - 차트 근거에 50일선 대비 확장 정도와 저점 반등 확인 지표가 없음 · 교훈 매매 지시 금지 — 사실로만 표시 · 검사 ci-scenario-guidance-fixture · 파일 scripts/ci-scenario-guidance-fixture.mjs
## P1638 - v57.42 - 신용 축이 하이일드 평균만 보고 취약 등급의 스트레스를 놓침 · 교훈 공식 무료 구조화 출처 우선(소유자 2026-10-11) · 검사 ci-scenario-guidance-fixture · 파일 scripts/ci-scenario-guidance-fixture.mjs
## P1637 - v57.42 - 시장 상태에 축별 변화 방향을 한눈에 볼 그림이 없음 · 교훈 AGENTS 보정 없는 n/100 종합 점수 금지(소유자 참고 이미지의 종합 점수는 반영하지 않음) · 검사 ci-scenario-guidance-fixture · 파일 scripts/ci-scenario-guidance-fixture.mjs
## P1636 - v57.42 - 리서치 라이브러리 참고 관측값이 두 달 전 값으로 고정 · 교훈 화면 데이터는 최신 생산물을 따른다(소유자 2026-10-12) · 검사 ci-scenario-guidance-fixture
## P1635 - v57.42 - 자동 생성 AI 시장 해석이 수치 나열과 무의미한 문장으로 채워짐 · 교훈 AI 산출물은 화면의 결정론 판정과 같은 근거를 써야 한다 · 검사 ci-scenario-guidance-fixture
## P1634 - v57.42 - 종목 차트가 일봉만 지원하고 캔들이 증권사 화면과 다르게 압축·미국식 색으로 그려짐 · 교훈 화면 설명과 실제 표시 일치 · 검사 ci-scenario-guidance-fixture
## P1633 - v57.42 - 시장 시나리오에 개연성·대응 가능성·확인/주의/무시 항목이 없고 추세·시장 폭이 한 기간만 보임 · 교훈 AGENTS.md 매매 지시 금지(가격·수량·시점)와 가능성·기회비용 설명의 구분(소유자 2026-10-12) · 검사 ci-scenario-guidance-fixture
## P1632 - v57.42 - 스크리너 생산 레인 실패: SEC 런타임 투영이 1MiB 상한 초과 · 교훈 생성물 크기 예산(artifact-size headroom watchdog) · 검사 ci-sec-runtime-projection-check
## P1631 - v57.41 - 8화면 브라우저 대조: 용어 사전 딥링크 빈 화면과 화면 간 문구·분모·표기 불일치 · 교훈 화면 간 정의·분모 단일화(P1611 계열), 개발자 문구 금지, 근거 없는 원인 단정 금지 · 검사 ci-responsive-browser-check
## P1630 - v57.41 - 인수 리뷰: 가격 표기 혼재, 재렌더 시 펼침·포커스 소실, 원천 없는 사업 설명 상시 안내, 시나리오 카드 과밀 · 교훈 화면 정직성(원천 없는 위젯은 숨김), 읽기 길이 기준(블록당 3-5줄), 원본 단위·표기 일관성 · 검사 ci-screener-market-fixture, ci-entity-quality-browser-check
## P1629 - v57.40 - 한국 휴장·주말 뒤 최신 종가 팩터 전체 보류 · 원칙 R670 · 교훈 R670 완료 종가 기준; 시장별 원본 관측일 · 검사 ci-screener-market-fixture
## P1628 - v57.40 - 시장 축 가독성·조건부 흐름과 한국 참여도 부족 · 원칙 R670 · 교훈 원본 시점·시장·표본 경계 보존; R670 종가 근거 · 검사 ci-regime-scenarios-fixture, ci-korea-participation-fixture
## P1627 - v57.40 - 재무 손실 방향과 동일 회계기간 원본 정밀도 · 원칙 R670 · 교훈 종목 identity·관측 기준·원본 단위 보존; R670 완료 종가 비교 · 검사 ci-fiscal-quality-fixture, ci-entity-quality-browser-check · 파일 scripts/ci-fiscal-quality-fixture.mjs
## P1626 - v57.40 - 차트 조건부 흐름과 거래량 가격대의 근거 계약 · 원칙 R670 · 교훈 종목 identity·관측 기준·원본 단위 보존; R670 완료 종가 비교 · 검사 ci-chart-scenarios-fixture, ci-entity-quality-browser-check · 파일 scripts/ci-chart-scenarios-fixture.mjs
## P1625 - v57.40 - 시장별 순위 모집단과 선택 정렬의 일치 · 원칙 R670 · 교훈 종목 identity·관측 기준·원본 단위 보존; R670 완료 종가 비교 · 검사 ci-screener-market-fixture, ci-entity-quality-browser-check · 파일 scripts/ci-screener-market-fixture.mjs
## P1624 - v57.40 - 종목 첫 진입 자료 연결과 기업 분석 공통 구조 · 원칙 R670 · 교훈 종목 identity·관측 기준·원본 단위 보존; R670 완료 종가 비교 · 검사 ci-entity-summary-fixture, ci-entity-quality-browser-check · 파일 scripts/ci-entity-summary-fixture.mjs
## P1623 - v57.39 - 상대강도 기준일 혼합과 1% 미만 시장 폭 단위 확대 · 원칙 R670 · 교훈 R670 직전 미국장 종가 비교; 원본 단위 보존 · 검사 ci-esm-core-unit-check
## P1622 - v57.39 - 테마 핵심 종목 누락·사업/상품 오분류와 구성 종목 내부 비교 부재 · 원칙 R632, R670 · 교훈 R632 자료/상품 정체성, R670 종가 비교, 근거 없는 편집 가중치 배제 · 검사 ci-runtime-contract-check, ci-esm-core-unit-check, ci-responsive-browser-check
## P1621 - v57.39 - 기존 재무 화면 캐시로 채팅 자료가 생략되고 페이지 밖 도메인 질의가 연결되지 않음 · 원칙 R632 · 교훈 R632 producer/consumer 연결 및 자료 가용성 정직성 · 검사 ci-native-search-check, ci-esm-core-unit-check
## P1620 - v57.39 - 홈 시장 폭 요약·전체 테마 티커 누락과 용어사전 다크 모드 충돌 · 원칙 R632, R679, R670 · 교훈 R632 생산자/소비자 일치, R679 화면 상태 일치, R670 직전 미국장 종가 기준 · 검사 ci-esm-core-unit-check, ci-responsive-browser-check
## P1619 - v57.38 - 홈 지수·선물 혼용 및 hidden 스타일 덮어쓰기·상단 정체성 오류 · 원칙 R1, R632, R679 · 교훈 R632 producer/consumer 의미 일치, R679 표시 상태 일치, R1 버전 표시 · 검사 ci-desktop-continuity-check, ci-responsive-browser-check
## P1618 - v57.38 - 사용자 재승인 모바일·아이패드 반응형 화면 복원 · 원칙 R474, R669 · 교훈 사용자 2026-10-11 변경 지시; R474/R669 현재 범위 · 검사 ci-responsive-browser-check
## P1617 - v57.37 - KRX 휴장일(한글날)이 주말과 맞닿으면 정상 종가가 72h 리시를 초과해 STALE_UNEXPECTED로 거부되고, 데이터 리프레시 발행이 fail-closed로 막혔다 · 교훈 휴장 venue의 정상 종가와 진짜 결측은 구분되어야 한다(P1160 계약의 취지) · 검사 ci-market-snapshot-contract-check · 파일 scripts/ci-market-snapshot-contract-check.mjs
## P1616 - v57.37 - P1608/P1609 조건부 검색 전환이 게이트·헤드리스 단언에 반영되지 않아 첫 CI에서 browser 3개 샤드가 실패했다 · 교훈 계약 변경은 같은 계약을 단언하는 게이트·테스트와 함께 변경되어야 한다(게이트 남발이 아니라 계약 동기화) · 검사 ci-assertion-trace-check
## P1615 - v57.37 - 13F 전체 체인 재실행이 저장 행 재사용 패스트패스에서 구성 근거(amendmentChain)를 복원하지 않아, 신규 index 빌더(체인 미기록)와 결합하면 두 번째 풀체인 실행부터 masters 계약 게이트가 확정 실패했다 · 교훈 구성된 분기는 합성 근거를 상태로 유지해야 하며(P1462), 게이트는 근거 없는 발행을 실패시킨다 · 검사 ci-masters-contract-check
## P1614 - v57.37 - 콜드 로드에서 스크리너 '이어서 볼 곳'이 '판정 대기'로 고정됐고, 필드 준비 985(필수 필드)와 수집 성공 989가 같은 정의로 읽혔으며 리서치·테마 화면의 표제·그룹·기준일 표기가 실제 데이터와 어긋났다 · 교훈 부분 커버리지와 별개 정의는 그렇게 공개되어야 하며(운영 정직성), 표제·헤더·정렬·그룹은 같은 사실을 가리켜야 한다 · 검사 ci-screener-auto-refresh-browser-check, ci-masters-browser-check · 파일 js/aio-data.js
## P1613 - v57.37 - 종목 차트 탭이 선택 종목을 이어받지 못해 SPY로 남는 비결정 동작이 있었고, 같은 재무 화면에서 '관측 항목'이 7개와 6개로 이중 집계됐으며 ROE·매출·기준일 표기가 기준 없이 섞였다 · 교훈 한 화면의 같은 어휘는 하나의 정의를 가리켜야 하며(화면 정직성), 종목 화면의 세 탭은 같은 종목을 보여준다(P1430/P1591) · 검사 ci-architecture-browser-check
## P1612 - v57.37 - 거시 카드가 결측월을 건너뛴 위치 오프셋으로 '1년 전'을 계산해 13개월 전 값(2.7%)을 표시했고, 기간 프리미엄 카드가 5거래일 지연을 무표기로 두었다 · 원칙 R670 · 교훈 결측 입력은 추측하지 않고 보류 표기한다(R670, 결측 hold 원칙) · 검사 ci-architecture-browser-check · 파일 src/domain/macro/indicators.js
## P1611 - v57.37 - 같은 사실이 화면마다 다른 기준·분모·단위로 표시됐다: breadth '판정 대상'이 신고·신저 전용 분모(804)를 썼고, 혼합 basis 카드가 값별 관측일을 대표 칩 하나로 덮었으며, F&G '전일' 델타가 두 정의로 공존했다 · 원칙 R670 · 교훈 모든 숫자는 basis를 이름짓고 같은 entity는 화면 간 같은 basis로 표시한다(R670, 화면 정직성 결정 2026-10-02) · 검사 ci-architecture-browser-check, ci-esm-core-unit-check · 파일 scripts/ci-architecture-browser-check.mjs, scripts/ci-esm-core-unit-check.mjs, scripts/ci-page-market-epoch-browser-check.mjs
## P1610 - v57.37 - VIX 배지가 라이브 게이트 경로에만 묶여 전 라우트에서 'VIX —'로 고정되고, 시세 카운트 칩이 스냅샷(16종)·라이브(7종) 두 플레인이 같은 슬롯을 last-writer-wins로 덮어썼다 · 원칙 R620 · 교훈 정적·런타임·브라우저 증거는 별개이며 하나의 값은 단일 writer를 가져야 한다(R620/P1127 계열, P1508 재발 방지 의도) · 검사 ci-architecture-browser-check · 파일 js/aio-data.js, scripts/ci-architecture-browser-check.mjs
## P1609 - v57.36 - 검색 토글의 실제 delegated change 인자·저장 상태 불일치 · 원칙 R679, R632 · 교훈 R679 표시와 실제 근거 상태 일치, R632 생산자/소비자 계약 일치 · 검사 ci-native-search-check · 파일 scripts/ci-native-search-check.mjs
## P1608 - v57.36 - 조건부 OpenAI 웹검색·공용 $20 원장·내부 근거 우선 및 최신성 분리 · 원칙 R681, R680, R679 · 교훈 R681 공용 유료 AI 경로, R680 예약/청구 구분, R679 근거 의미 강화 금지 및 소유자 2026-10-11 결정 · 검사 ci-native-search-check · 파일 worker/openai-contract.test.mjs, scripts/ci-native-search-check.mjs
## P1607 - v57.35 - 공용 자료와 개인 연결의 소비 경로·Worker 설정 상태 불일치 · 원칙 R1, R632 · 교훈 R1 버전 동기화, R632 입력/읽기 계약 일치 및 제품의 누락값 추정 금지·공용 AI 월예산 정책 · 검사 ci-connection-access-check · 파일 scripts/ci-connection-access-check.mjs, worker/openai-contract.test.mjs
## P1606 - v57.34 - 새 분석 노트의 화면과 통합 검색 간 소비 경로 불일치 · 원칙 R618, R703 · 교훈 R618 실제 소비 경로 확인 및 R703 조작 계약. · 검사 ci-theme-research-browser-check
## P1605 - v57.34 - 출처별 신용·측정·증거 충돌 프레임의 실제 소비 경로 · 원칙 R618, R702 · 교훈 R618 reference/current evidence 경계 및 R702 관찰 범위 정직성. · 검사 ci-theme-research-browser-check
## P1604 - v57.34 - 설명 버튼·키보드 단일 실행과 모드 전환 차트 가독성 · 원칙 R618, R703 · 교훈 R618 증거 수준 분리 및 R703 단일 조작과 테마 계약. · 검사 ci-theme-research-browser-check
## P1603 - v57.33 - 범위가 명시된 브라우저 증거와 QA 실행 연결 · 원칙 R618, R701 · 교훈 R618 static/runtime/browser/live 분리 및 R701 현재 실행 증거. · 검사 ci-reference-adoption-contract-check
## P1602 - v57.33 - 일정·공시 근거와 불변 로컬 리서치 저장 · 원칙 R670, R618 · 교훈 P1370 내용 해시, R670 기준일, R618 근거 수준. · 검사 ci-reference-adoption-contract-check
## P1601 - v57.33 - 뉴스 사건·정정 보존과 정확한 회사 연결 · 원칙 R670, R618 · 교훈 P1339 exact issuer, R670 종가 기준, R618 증거 수준 분리. · 검사 ci-reference-adoption-contract-check, ci-reference-adoption-browser-check
## P1600 - v57.32 - Frontend audit remainder: scoped knowledge claims, readable lesson sources, glossary accuracy, 13F price gaps, translation repairs and an industry ov… · 원칙 C4 · 교훈 An introduction carries the same scope (who, how large, when) as the detailed page it leads to; a reader-facing label names what it is in Korean; a c… · 검사 ci-atlas-contract-check
## P1599 - v57.32 - Frontend audit visual pass: dashboards and infographics answer the page question, with honest scales and colours · 교훈 A chart states its period, scale and unit, keeps different units on different axes, and uses up/down colour only where up or down has a direction of… · 검사 ci-desktop-continuity-check
## P1598 - v57.32 - 실패 알림의 최신 실행 소유권과 전체 서명 무결성 · 원칙 R701 · 교훈 R701 운영 상태는 관측 시각과 해당 최신 증거로 판정한다. · 검사 ci-workspace-contract-check · 파일 scripts/ci-workspace-contract-check.mjs
## P1597 - v57.32 - 장기 SLO 조회·기간·cron 분모 무결성 보완 · 원칙 R24 · 교훈 R24-07 예정 도착과 독립 관측 근거 · 검사 ci-operations-slo-window-check · 파일 scripts/ci-operations-slo-window-check.mjs
## P1596 - v57.32 - 운영 게이트 통과와 전체 건강 상태 분리 · 원칙 R701 · 교훈 R701 게이트 PASS는 선택 서비스·도착 cadence 정상 인증이 아니다 · 검사 ci-data-pipeline-contract-check · 파일 scripts/ci-data-pipeline-contract-check.mjs
## P1595 - v57.32 - Worker 보완 예약 요청의 중복 억제와 접수 관측 · 원칙 R24 · 교훈 R24-07 운영 관측과 인증 분리 · 검사 ci-data-plane-contract-check · 파일 scripts/ci-data-plane-contract-check.mjs
## P1594 - v57.32 - 시장 분석 검증의 지표 경계·반복 숫자·언어 판정 보완 · 원칙 R670 · 교훈 R670 직전 미국장 기준 및 검증된 근거만 표시 · 검사 ci-data-pipeline-contract-check · 파일 scripts/ci-data-pipeline-contract-check.mjs
## P1593 - v57.31 - Frontend audit round 10: reversed part/whole relations, mismatched product links, fundamental tab losing its company and overstated copy · 교훈 A relation type's labels must follow the direction the edges are authored in, and a product link must name the node the product actually serves. · 검사 ci-knowledge-review-check, ci-atlas-contract-check, ci-domain-parity-check
## P1592 - v57.31 - Frontend audit round 4-9: wrong-company news tag, cost-basis donut, skip-link blank page, desynced screener controls and learning-text errors · 교훈 A legacy fallback must yield to the native owner by the marker the owner actually writes, and a ticker tag must identify the article's company, not a… · 검사 ci-runtime-contract-check, ci-esm-core-unit-check, ci-knowledge-generated-parity · 파일 js/aio-data.js, js/aio-workspace.js, index.html
## P1591 - v57.31 - Frontend audit round 1-3: light-theme diagrams, unreadable fiscal card, stale rotation read and overlapping concept graph · 원칙 C02, C09 · 교훈 A shared renderer must read theme tokens, and one threshold must have one owner. · 검사 ci-esm-core-unit-check · 파일 js/aio-ui.js · 관련 P3
## P1590 - v57.31 - Sector rotation missed core industry groups and duplicated cybersecurity · 교훈 Rotation coverage should span the core industry groups without duplicates. · 검사 ci-rotation-history-check
## P1589 - v57.31 - Universe and KR theme identities were wrong or dead · 교훈 No ticker inference; identity is verified, never assumed.
## P1588 - v57.31 - US theme taxonomy mixed misclassifications, missing industries and editorial weights · 교훈 Classification and weighting need stated, consistent rules. · 검사 ci-runtime-contract-check
## P1587 - v57.31 - A 1000x SEC share count published P/E 26,500 and P/B 4,461 · 교훈 Derived valuation must not rest on an implausible operand. · 검사 ci-data-pipeline-contract-check
## P1586 - v57.31 - Fear & Greed depended solely on a bot-gated CNN endpoint · 교훈 Core indicators need a source the product may use. · 파일 src/domain/sentiment/composite-fear-greed.js
## P1585 - v57.31 - Market-analysis validator rejected correct Korean analyses · 교훈 A validator must reject wrong claims, not correct ones. · 검사 ci-data-pipeline-contract-check
## P1584 - v57.31 - A single AAII reference miss blocked the 30-minute market publish · 교훈 Reference-only inputs must not gate decision-plane freshness.
## P1583 - v57.31 - Korea business-indicator widget showed permanent placeholders with fixed colours · 교훈 AGENTS.md: hide widgets whose source does not exist.
## P1582 - v57.31 - SEC fundamentals hid the equity basis and showed a co-registrant name · 교훈 Every ratio declares its basis; identity comes from the registrant record. · 검사 ci-sec-runtime-projection-check
## P1581 - v57.31 - Yahoo quote fallback printed a multi-day change as the daily change · 교훈 Daily change is against the previous session close (P545). · 검사 ci-data-pipeline-contract-check
## P1580 - v57.31 - Exit-plan levels printed ATR substitutes as moving averages · 교훈 Missing inputs are never guessed; labels must name what was computed.
## P1579 - v57.31 - Up/down colours ignored quote state and change basis · 교훈 One status per card; a stale value must not look current.
## P1578 - v57.31 - Refresh dispatcher token could not be installed and its absence was invisible · 교훈 A degraded data driver must be visible to the watchdog. · 검사 ci-data-plane-contract-check
## P1577 - v57.31 - Korea CPI reference and US CPI next-release date were out of date · 교훈 Official references are refreshed after each release, never estimated. · 검사 ci-static-db-expiry-check
## P1576 - v57.31 - In-session price could be written to history as a completed close · 교훈 History rows are completed daily closes only (P1095). · 검사 ci-data-pipeline-contract-check
## P1575 - v57.31 - Theme breadth counted leaders without a move as not rising; F&G 0 treated as missing · 교훈 Missing is not zero, and zero is not missing.
## P1574 - v57.31 - Portfolio card kept the VIX-to-max-exposure sizing ladder · 교훈 No trade/sizing instructions; one set of VIX bands.
## P1573 - v57.31 - Cboe put/call labelled current regardless of its trading date · 교훈 Labels must reflect the observation date, not the fetch success.
## P1572 - v57.31 - Failed BEA PCE fetch republished the carried row as ok · 교훈 A failed collection must never relabel carried values as current. · 검사 ci-data-pipeline-contract-check
## P1571 - v57.31 - No guard against data files approaching the GitHub push limit · 교훈 Automation must surface growth before it blocks pushes. · 파일 public-data/masters/managers/blackrock-inc.json
## P1570 - v57.31 - US retail sales schedule ran out on 2026-10-15 · 교훈 Calendar dates come from the official publisher, never estimates. · 검사 ci-static-db-expiry-check
## P1569 - v57.31 - Chart.js secondary CDN loaded without Subresource Integrity · 교훈 Third-party scripts must be integrity-pinned. · 검사 ci-runtime-contract-check · 파일 index.html
## P1568 - v57.31 - Equity/index put-call ratios invented from the total ratio · 교훈 Missing inputs are never guessed (AGENTS.md). · 검사 ci-runtime-contract-check
## P1567 - v57.31 - Market score number and letter grade still shown in headers · 교훈 AGENTS.md: no composite grades or letter scores without predictive evidence; 0-100 market score retired from UI; no trade instructions. · 검사 ci-page-decision-reference-check
## P1566 - v57.31 - Generated-conflict resolver picked the version branch data identity when merging the branch into main · 교훈 Generated release manifests must carry main's data identity after any merge. · 검사 ci-operations-contract-check
## P1565 - v57.30 - KR analysis and the macro reading stated conclusions the inputs do not support · 교훈 No trade instructions; claims need a source (AGENTS.md). · 검사 ci-control-char-check
## P1564 - v57.30 - Legacy files kept their own copies of the VIX and Fear & Greed ladders · 교훈 One VIX band set and one F&G zone set (P1534); no trade instructions. · 검사 ci-domain-parity-check
## P1563 - v57.30 - A stopped Worker's last fast-plane snapshot kept its CURRENT labels and won over a fresh durable snapshot · 교훈 A degraded source must degrade to the previous behaviour (P1152). · 검사 ci-fast-plane-consumer-gate
## P1562 - v57.30 - The regime drift alert called a move inside one Fear & Greed zone severe, and used old VIX names · 교훈 One VIX band set and one F&G zone set (P1534).
## P1561 - v57.30 - Concentration weights were published as current while withheld positions had left the denominator · 교훈 Missing inputs are disclosed on the result, not only in a list. · 검사 ci-esm-core-unit-check
## P1560 - v57.30 - One filer reporting 13F dollar values 1,000x too high got both normal filers withheld · 교훈 A withheld amount needs a reference the reader can trust. · 검사 ci-masters-contract-check
## P1559 - v57.30 - Chat templates produced allocation percentages, invented elasticities and buy verdicts · 교훈 No trade instructions; numbers need a source (AGENTS.md). · 검사 ci-control-char-check
## P1558 - v57.30 - The technical brief showed raw English flag identifiers with action verbs, and missing inputs read as low load · 교훈 No trade instructions; missing inputs hold the score (AGENTS.md).
## P1557 - v57.30 - The home and briefing cards printed a position percentage next to a VIX ladder that disagreed with the VIX status · 원칙 R696 · 교훈 No trade instructions (sizing); one VIX band set (AGENTS.md, R696).
## P1556 - v57.30 - The refresh audit would stop every 30-minute data commit on the day of the next BOK meeting · 교훈 The autopilot must not stop for a human step without a lead time (owner decision, same pattern as P1542). · 검사 ci-data-refresh-audit
## P1555 - v57.30 - Reader copy exposed implementation terms, and the KR comparison table kept rows nothing wrote · 교훈 No developer copy on user surfaces; hide sourceless widgets (AGENTS.md).
## P1554 - v57.30 - A score built on one of two appetite readings carried no partial marker · 교훈 Missing inputs are disclosed on the number, not only in prose. · 검사 ci-esm-core-unit-check
## P1553 - v57.30 - A factor percentile was published for a lone rankable row · 교훈 Missing inputs hold the score; a percentile needs peers. · 검사 ci-esm-core-unit-check
## P1552 - v57.30 - The KR analysis paragraphs turned the 0-100 market score into a favourable/defensive narrative · 교훈 Scores are reference descriptions, never decision-grade; no trade instructions (AGENTS.md). · 검사 ci-control-char-check
## P1551 - v57.30 - Chat diagrams drew defaults for missing inputs and the quiet-tape signal fired on a missing SPY change · 교훈 Missing inputs hold the score; they are never guessed (AGENTS.md); no trade instructions.
## P1550 - v57.30 - Chat and news attributed an issuer by a short alias, an uppercase acronym or a Korean substring · 교훈 No ticker guessing: a name or ticker-shaped token is never attributed to another issuer (P1339).
## P1549 - v57.30 - Responsive blocks below the supported desktop width remained in the stylesheet · 원칙 R669 · 교훈 Desktop only: do not add breakpoints or mobile handling back (AGENTS.md). · 검사 ci-desktop-scope-check
## P1548 - v57.30 - Sourceless widgets and internal ids were visible on screen · 교훈 Hide sourceless widgets; no developer copy (AGENTS.md).
## P1547 - v57.30 - Outbound fetches had a header-only deadline and the SEC client had none · 교훈 Every outbound call needs one total deadline.
## P1546 - v57.30 - The technical brief, tactical overlay and page briefs carried English trade instructions and unvalidated 0-100 sums · 교훈 No trade instructions; no composite scores without predictive evidence; no developer copy on user surfaces (AGENTS.md). · 검사 ci-control-char-check
## P1545 - v57.30 - The assertion-trace gate checked the format of a ledger id, not that the id exists · 교훈 Traceability needs referential integrity. · 검사 ci-assertion-trace-check · 관련 P9999
## P1544 - v57.30 - Telegram digest tagged ordinary English words with tickers · 교훈 No ticker guessing (P1339). · 검사 ci-data-pipeline-contract-check · 파일 scripts/lib/telegram-tickers.mjs
## P1543 - v57.30 - The legacy chat resolver guessed tickers from name fragments · 교훈 No ticker guessing (P1339).
## P1542 - v57.30 - The static-database calendar gate would have failed the whole release on 2026-10-15 although the schedule had not been refreshed by anyone · 교훈 Time-bomb gates must warn before they fail. · 검사 ci-static-db-expiry-check
## P1541 - v57.30 - The Yahoo-to-FRED bridge mapped a 13-week discount rate onto the 3-month constant-maturity series and overwrote the 10Y-3M spread · 교훈 Missing inputs hold the score; they are never guessed (AGENTS.md). · 검사 ci-runtime-contract-check
## P1540 - v57.30 - Score bands read as advice although the long-run validation shows no positive relation · 교훈 Scores are reference descriptions on the last completed close, never decision-grade (AGENTS.md). · 검사 ci-domain-parity-check, ci-control-char-check
## P1539 - v57.30 - The AI action gate replaced the whole answer on a keyword and the system prompt left room for a personalized action once suitability was known · 원칙 R315 · 교훈 No trade instructions (AGENTS.md); R315 allowed a conditional personalized instruction and is superseded by this rule. · 검사 ci-ai-intelligence-contract-check · 파일 js/aio-tests.js
## P1538 - v57.30 - Technical, KR health, portfolio and moat surfaces showed A~D entry grades, 0-100 composites and instruction verdicts · 교훈 No composite grades or letter scores without predictive evidence; no trade instructions (AGENTS.md product decisions). · 검사 ci-control-char-check, ci-runtime-contract-check · 파일 js/aio-tests.js
## P1537 - v57.30 - The news count did not say which list it covered, and the concept-map list printed a relation word without a direction · 교훈 A count says which list and which filter state it covers. · 검사 ci-esm-core-unit-check, ci-knowledge-renderer-contract
## P1536 - v57.30 - The concentration model weighted a position with a cached or reference price, and the legacy wrapper substituted the snapshot close · 원칙 R590 · 교훈 A reference price is not an exposure (R590). · 검사 ci-esm-core-unit-check · 파일 js/aio-core.js, src/domain/portfolio/concentration.js
## P1535 - v57.30 - Internal action enums and a position-size percentage were shown to readers, and AI prompts forced an action verdict · 원칙 R693 · 교훈 Visible and model-directed text states conditions, not instructions (R693); an internal code is not reader text. · 검사 ci-control-char-check · 파일 index.html
## P1534 - v57.30 - VIX and Fear & Greed band edges existed in a dozen copies that disagreed, and the regime alert depended on the legacy copy · 교훈 A threshold that drives an alert has one owner; copies are allowed only when pinned to it by a gate. · 검사 ci-domain-parity-check
## P1533 - v57.30 - The pure exchange calendar lived in the AI layer, five domain modules imported upward, and two session counters disagreed · 교훈 The domain layer does not import the AI layer; one calendar answers every 'how many sessions' question. · 검사 ci-market-session-contract-check · 파일 src/ai/time/market-session.js, src/domain/market/market-calendar.js
## P1532 - v57.30 - A fast-plane snapshot whose quotes were all stale was adopted ahead of the durable snapshot · 교훈 A source that is not fresher than the fallback must not outrank it. · 검사 ci-fast-plane-consumer-gate
## P1531 - v57.30 - Industry map product lines were English registry text on a Korean page · 교훈 Reader-facing text is Korean and is never a raw registry string. · 검사 ci-atlas-contract-check
## P1530 - v57.30 - 13F scale detection flagged the normal filer of a two-filer security next to the odd one · 교훈 A comparison baseline needs enough independent observations to say which side is the outlier. · 검사 ci-masters-contract-check · 파일 public-data/masters/holdings.json
## P1529 - v57.30 - Trend chart month labels overlapped once the time range grew, turning browser-viewport red on main · 교훈 A label density must follow the space available, not the number of data points. · 검사 ci-esm-core-unit-check
## P1528 - v57.30 - Macro chain compared a real yield and a breakeven observed on different days · 원칙 R671 · 교훈 Quantities compared on one screen share an observation date or are held apart (R671 family). · 검사 ci-esm-core-unit-check
## P1527 - v57.30 - Home KPI trend included a row after the close basis and disagreed with 시장 상태 · 교훈 One quantity, one definition across screens (H03). · 검사 ci-esm-core-unit-check · 파일 public-data/history.json
## P1526 - v57.30 - Compatibility event adapter called removed listeners and merged different Date/Map/Set events · 교훈 Compatibility adapters keep native event semantics.
## P1525 - v57.30 - AI publication let a current-sensitive count or magnitude through without evidence · 교훈 A figure in a current-sensitive answer must be bound to evidence or removed. · 검사 ci-ai-intelligence-contract-check
## P1524 - v57.30 - Industry map listed company roles as if they were direct suppliers of a node · 교훈 Items of unverified relation are marked as references, not facts; labels derive from registry structure, never from an invented source. · 검사 ci-atlas-contract-check
## P1523 - v57.30 - Live UI text, glossary and help gave trading instructions and unsourced figures · 교훈 User-visible text states observation, conditions and what would invalidate them, never an instruction or an unsourced probability. · 검사 ci-control-char-check · 파일 index.html, js/aio-workspace.js, js/aio-pages.js, js/aio-ui.js, js/aio-kr-data.js, js/aio-core.js
## P1522 - v57.30 - 13F scale-review withholding covered only the top rows, comparisons and shards · 교훈 A safeguard that withholds a figure must withhold it at every consumer of that figure. · 검사 ci-masters-contract-check
## P1521 - v57.30 - P1500 pictograph gate verdict depended on the Node Unicode data version · 교훈 A gate whose verdict depends on the runtime's Unicode tables is not deterministic; its allowlist must name every intended glyph. · 파일 scripts/ci-control-char-check.mjs, index.html, js/aio-ui.js, src/ui/pages/screener.js
## P1520 - v57.30 - Worker deploys stranded when main advances only by data-refresh commits · 원칙 R606, R674 · 교훈 P1351 intent: a delayed attested release must not overwrite newer Worker code. It does not require skipping a release whose newer commits leave the p… · 검사 ci-cloudflare-deployment-contract-check · 파일 worker/wrangler.proxy.toml
## P1519 - v57.29 - AI 공개 검증 정책을 native ESM으로 분리하고 모듈 부재를 안전하게 처리 · 원칙 R690 · 교훈 R690 실행 증거 범위 구분. 기존 출처·관측 시각·근거 결속 정책과 current-sensitive 필터를 보존한다. · 검사 ci-ai-intelligence-contract-check, ci-ai-chat-analysis-integration-check, ci-ai-quote-evidence-check, ci-ai-chat-public-route-browser-check · 파일 src/ai/response/publication.js
## P1518 - v57.29 - 공유 기반 소유권·본문 제한 시간·전체 QA 증명 경계 정비 · 원칙 R571, R589, R690 · 교훈 R571 요청·캐시 수명 구분, R589 gate 실제 읽기·입력·영향 범위 일치; R690 전체 QA 증명의 범위와 내용 결속. · 검사 ci-esm-core-unit-check, ci-data-plane-contract-check, ci-data-continuity-check, ci-qa-runner-behavior-check
## P1517 - v57.28 - 감사 2차: 재무·스크리너·13F·테마·시장 폭·거시·포트폴리오·레슨의 범위·근거 표기 (H09 H10 H14 H17 H20 H22 H23 H27 H28 H30 H35~H39 H41 H46~H48 H50 H51 H79~H86 H100 H102 H112~H114) · 원칙 R688, R689 · 교훈 R688·R689
## P1516 - v57.28 - 관측 사실보다 강한 해석 문구 (H08·H11·H12·H15·H16·H19·H21·H25·H26·H29·H32·H33·H34·H38·H40·H42·H49) · 원칙 R689 · 교훈 R689
## P1515 - v57.28 - 라이브러리의 정의·계산·인과 단정과 탐색 구조 (H52~H55·H59~H66·H70~H78·H81·H106) · 원칙 C2, C3, R688 · 교훈 R688
## P1514 - v57.28 - AI가 화면과 다른 근거로 답하고 질문 버튼이 매매 지시를 약속 (H13·H104) · 원칙 R687 · 교훈 R687
## P1513 - v57.28 - 13F 금액 단위 1,000배 불일치·역조회 누락·비교의 거짓 빈 결과 (H97·H98·H99·H101·H103) · 원칙 R686 · 교훈 R686 0과 미확인을 구별
## P1512 - v57.28 - 스크리너 실행 결과·표·다음 종목 링크가 서로 다른 집합 (H43·H44·H45) · 원칙 R685 · 교훈 R685 같은 화면의 수·표·링크는 같은 집합
## P1511 - v57.28 - 피드의 주제 이름이 기사 관련성의 증거로 계산됨 — 날씨·바카라 글이 실적·한국 뉴스로 게시 (H04·H05·H06) · 원칙 R684 · 교훈 R684 판정의 근거는 대상 텍스트 자체
## P1510 - v57.28 - 같은 이름의 기간·기준일이 화면마다 다른 계산을 가리킴 (Codex 브라우저 감사 H01·H02·H03·H18·H24·H31) · 원칙 R683 · 교훈 같은 이름의 숫자는 같은 계산·같은 기준일
## P1509 - v57.27 - 같은 날 공포·탐욕 1일 변화가 홈 +3, 투자 심리 +4 · 교훈 같은 지표의 변화는 화면이 달라도 하나의 계산 규칙을 쓴다(P1428). · 검사 ci-architecture-browser-check
## P1508 - v57.27 - 데이터 증가가 다음 코드 CI에서야 드러나던 운영 공백과 상단 VIX 빈칸 · 교훈 데이터로 커지는 예산은 데이터를 바꾸는 쪽(정기 감시)에서 먼저 보여야 한다.
## P1507 - v57.27 - 소유자 X 기록 자료 통합 — 포지셔닝·진입 위치·밸류에이션·인상기 사례 · 교훈 외부 자료는 기존 구조(노트·지표·판정 화면)에 맞게 가공하고, 2차 인용 수치는 판정에 쓰지 않는다.
## P1506 - v57.26 - 거시 사분면과 판정 카드의 기준 차이 미설명, 지표 칸 배치, 고점 배지 문구 · 교훈 같은 화면의 두 판정이 다른 기준을 쓰면 그 기준을 밝혀야 한다.
## P1505 - v57.26 - 출처 문구 노출, 화면 간 중복, 빈 종목 화면, 혼합 라벨, 반복 태그 · 교훈 한 화면, 한 판정 위치. 숫자에는 기준일이 붙고, 출처는 찾을 수 있되 화면을 가리지 않는다.
## P1504 - v57.26 - 뉴스 선별에 관련성 하한·출처 상한이 없어 스팸과 콘텐츠 농장이 섞임 · 교훈 선별은 빈 칸을 채우는 것이 아니라 기준을 통과한 기사만 남기는 것이다.
## P1503 - v57.26 - 텔레그램 요약의 미디어 전용 오집계, 부분 문자열 분류, 첫 태그 표시 · 교훈 이월된 계보 데이터는 원래 기록을 보존해야 하고, 분류 키워드는 단어 단위로 맞춰야 한다.
## P1502 - v57.25 - 소유자 제공 자료의 관점을 분석 노트로 통합 · 교훈 칼럼의 주장은 법칙처럼 쓰지 않고, 성립 조건과 반대 사례를 함께 둔다.
## P1501 - v57.25 - 다가오는 일정이 의사록·만기·휴장을 빼고 "일정 없음"으로 표시 · 교훈 규칙으로 정해지는 일정은 계산할 수 있으므로 "일정 없음"으로 비워 두지 않는다. 날짜를 지어내지 않는다(삼성전자 잠정실적처럼 회사가 정하는 날짜는 넣지 않음). · 검사 ci-esm-core-unit-check
## P1500 - v57.25 - 화면 전체 이모지 제거와 재유입 차단 · 교훈 소유자 결정: 화면에 이모지·이모티콘을 쓰지 않는다. · 검사 ci-control-char-check · 파일 index.html
## P1499 - v57.25 - 화면 전수 점검에서 찾은 표시 결함 · 교훈 같은 화면의 숫자는 이름과 기준이 일치해야 하고, 색은 테마 토큰만 쓴다.
## P1498 - v57.25 - 데이터 갱신 뒤 CI 실패 2건과 13D/G 발행사명 전부 공백 · 교훈 데이터에 따라 생기는 카드는 게이트가 고정 개수가 아니라 조건으로 판정해야 하고, 파서는 실제로 받는 원문 형식으로 검증해야 한다. · 검사 ci-13f-semantic-hash-check
## P1497 - v57.24 - 운영자 수동 데이터 갱신이 커밋 단계에서 계속 실패 · 교훈 후보 검증은 실제로 커밋될 파일 집합을 같은 기준으로 비교해야 한다(P1415 생산 삭제 포함).
## P1496 - v57.23 - 재무 공시가 연간 10-K만 보여 최근 실적을 알 수 없음 · 교훈 최근 실적은 기간을 밝혀 비교하고, 추정값은 추정이라고 표시한다.
## P1495 - v57.23 - 관계 가이드 노드가 영어 용어 위주로 쓰여 있음 · 교훈 사용자 화면에는 개발자·영어 약어 위주 문구를 두지 않는다(Product decisions — Screen design).
## P1494 - v57.22 - 화면 간 해석 기준·문구 불일치 일괄 정리 · 교훈 결론 먼저, 근거는 같은 기준으로, 검증되지 않은 판정은 서술로(Product decisions — Screen design).
## P1493 - v57.22 - 뉴스: 한국어 표시 아래 영어 기사, 오늘 08시 창과 10/4 기준시각 불일치, 맥락 없는 텔레그램 글 · 교훈 화면이 말하는 기준과 실제 목록의 기준은 같아야 한다.
## P1492 - v57.22 - 재무 공시가 현금흐름 없이 매출·이익만, PEG에 가격 판단을 붙임 · 교훈 근거 없는 등급·결론을 붙이지 않고, 기간이 다른 값은 직접 비교하지 않는다.
## P1491 - v57.22 - META가 종목 화면에서 기술(XLK), 테마에서 통신(XLC) · 교훈 같은 종목은 모든 화면에서 같은 섹터·비교 ETF를 쓴다.
## P1490 - v57.22 - 스크리너 931종목 전부 순위 보류 · 원칙 R670 · 교훈 종가 기준 점수는 직전 완료 세션 기준이다 — 주말·휴장은 지연이 아니다(R670).
## P1489 - v57.22 - 같은 10년물에 오늘 +4bp, 금리·환율 −5bp · 원칙 R670 · 교훈 수준과 변화는 같은 출처·같은 기준일에서 나와야 한다(R670 종가 기준).
## P1488 - v57.22 - 운용사·13F: 추가 보유만 담은 수정공시를 분기 전체처럼 비교 · 교훈 분기 전체로 조합된 값만 추이 비교에 쓴다. 부분 공시는 보류하고 부분임을 표시한다.
## P1487 - v57.22 - 리서치 라이브러리: 정의·계산·도식이 서로 다른 말을 하던 항목 교정 · 교훈 정의·계산·도식·실제 화면은 같은 이야기를 해야 하고, 결론에는 성립 조건을 붙인다(Codex 검토 2026-10-05).
## P1486 - v57.21 - Relationship guides and the column link: old embedded view and an internal metric code · 교훈 Owner direction 2026-10-05: the learning hub reads as a professional research library — one contents·document·connections shell, no source/review/bou… · 검사 ci-atlas-browser-check, ci-three-page-learning-flow-check
## P1485 - v57.21 - Masters: fail-closed value reconciliation restored; lookup copy in plain language · 교훈 Owner direction 2026-10-05: the learning hub reads as a professional research library — one contents·document·connections shell, no source/review/bou… · 검사 ci-masters-contract-check, ci-masters-browser-check
## P1484 - v57.21 - Library loads with no failure state or retry · 교훈 Owner direction 2026-10-05: the learning hub reads as a professional research library — one contents·document·connections shell, no source/review/bou… · 검사 ci-principles-browser-check, ci-atlas-browser-check
## P1483 - v57.21 - Atlas deep links: view and domain parameters ignored or overwritten · 교훈 Owner direction 2026-10-05: the learning hub reads as a professional research library — one contents·document·connections shell, no source/review/bou… · 검사 ci-atlas-browser-check
## P1482 - v57.21 - AI 기초: F0 modules stuck on loading; process modules and a duplicate listed · 교훈 Owner direction 2026-10-05: the learning hub reads as a professional research library — one contents·document·connections shell, no source/review/bou… · 검사 ci-atlas-contract-check, ci-atlas-browser-check
## P1481 - v57.21 - Reading text: lessons, AI foundations, industry nodes, domains and the dictionary read as short stories · 교훈 Owner direction 2026-10-05: the learning hub reads as a professional research library — one contents·document·connections shell, no source/review/bou… · 검사 ci-knowledge-review-check, ci-principles-lesson-parity · 파일 src/domain/knowledge/foundation-stories.js
## P1480 - v57.21 - 리서치 라이브러리: one research shell replaces the four learning pages · 교훈 Owner direction 2026-10-05: the learning hub reads as a professional research library — one contents·document·connections shell, no source/review/bou… · 검사 ci-principles-contract-check, ci-atlas-contract-check, ci-masters-contract-check · 파일 src/ui/knowledge/research-shell.js
## P1479 - v57.20 - Masters: what each way of managing money is for, and what 13F shows of it · 교훈 Knowledge review 2026-10-04 (1차·2차): a learning surface must define look-alike concepts apart, keep units and causal direction straight, give every l… · 검사 ci-knowledge-review-check, ci-masters-contract-check · 파일 src/domain/masters/style-frames.js
## P1478 - v57.20 - Nathan framework sources name the post they are · 교훈 Knowledge review 2026-10-04 (1차·2차): a learning surface must define look-alike concepts apart, keep units and causal direction straight, give every l… · 검사 ci-knowledge-review-check, ci-research-flow-contract-check
## P1477 - v57.20 - Refresh cadence by kind of knowledge · 교훈 Knowledge review 2026-10-04 (1차·2차): a learning surface must define look-alike concepts apart, keep units and causal direction straight, give every l… · 검사 ci-knowledge-review-check, ci-atlas-browser-check · 파일 src/domain/knowledge/knowledge-cadence.js
## P1476 - v57.20 - Learning screens: entry order, readable links, guide consistency · 교훈 Knowledge review 2026-10-04 (1차·2차): a learning surface must define look-alike concepts apart, keep units and causal direction straight, give every l… · 검사 ci-knowledge-review-check, ci-atlas-browser-check, ci-principles-browser-check
## P1475 - v57.20 - Lesson sources support the lesson; K7, O2, G7 corrected · 교훈 Knowledge review 2026-10-04 (1차·2차): a learning surface must define look-alike concepts apart, keep units and causal direction straight, give every l… · 검사 ci-knowledge-review-check
## P1474 - v57.20 - Unified knowledge search from the glossary · 교훈 Knowledge review 2026-10-04 (1차·2차): a learning surface must define look-alike concepts apart, keep units and causal direction straight, give every l… · 검사 ci-knowledge-review-check, ci-knowledge-generated-parity-check · 파일 scripts/build-knowledge-search-index.mjs, public-data/knowledge/search-index.json
## P1473 - v57.20 - 분석 프레임: issue-led analysis notes in a professional register · 교훈 Knowledge review 2026-10-04 (1차·2차): a learning surface must define look-alike concepts apart, keep units and causal direction straight, give every l… · 검사 ci-knowledge-review-check, ci-principles-browser-check, ci-three-page-learning-flow-check · 파일 src/domain/knowledge/learning-core.js
## P1472 - v57.20 - Glossary definitions corrected; one concept source shared with the learning screens · 교훈 Knowledge review 2026-10-04 (1차·2차): a learning surface must define look-alike concepts apart, keep units and causal direction straight, give every l… · 검사 ci-knowledge-review-check · 파일 src/domain/knowledge/concept-core.js
## P1471 - v57.20 - Industry map relations are typed; list order is no longer a supply chain · 교훈 Knowledge review 2026-10-04 (1차·2차): a learning surface must define look-alike concepts apart, keep units and causal direction straight, give every l… · 검사 ci-knowledge-review-check · 파일 src/domain/knowledge/atlas-relations.js
## P1470 - v57.19 - SEC page projection back under its 1 MiB bound · 교훈 Takeover review of v57.18 (2026-10-04): a number must state what it was computed on, a validation claim must be about the model actually on screen, a… · 검사 ci-sec-runtime-projection-check · 파일 scripts/build-sec-runtime-projection.mjs
## P1469 - v57.19 - Term premium (Kim-Wright) on the rates page · 교훈 Takeover review of v57.18 (2026-10-04): a number must state what it was computed on, a validation claim must be about the model actually on screen, a… · 검사 ci-review-integrity-unit-check
## P1468 - v57.19 - Factor overlap is measured, not asserted · 교훈 Takeover review of v57.18 (2026-10-04): a number must state what it was computed on, a validation claim must be about the model actually on screen, a… · 검사 ci-review-integrity-unit-check · 파일 src/domain/screener/factor-overlap.js
## P1467 - v57.19 - 재무 공시 compares the company with same-sector filers · 교훈 Takeover review of v57.18 (2026-10-04): a number must state what it was computed on, a validation claim must be about the model actually on screen, a… · 검사 ci-review-integrity-unit-check · 파일 src/domain/fundamental/peer-read.js
## P1466 - v57.19 - Portfolio return attribution — market, sector, stock, FX, cash · 교훈 Takeover review of v57.18 (2026-10-04): a number must state what it was computed on, a validation claim must be about the model actually on screen, a… · 검사 ci-review-integrity-unit-check · 파일 src/domain/portfolio/attribution.js
## P1465 - v57.19 - Forward candidate record of the ranking actually shown · 교훈 Takeover review of v57.18 (2026-10-04): a number must state what it was computed on, a validation claim must be about the model actually on screen, a… · 검사 ci-candidate-archive-check · 파일 scripts/lib/candidate-archive.mjs, public-data/screener-candidate-archive.json, scripts/ci-candidate-archive-check.mjs
## P1464 - v57.19 - The percentile column is called 백분위 · 교훈 Takeover review of v57.18 (2026-10-04): a number must state what it was computed on, a validation claim must be about the model actually on screen, a… · 검사 ci-review-integrity-unit-check
## P1463 - v57.19 - The validation identity follows the weights the screen ranks with · 교훈 Takeover review of v57.18 (2026-10-04): a number must state what it was computed on, a validation claim must be about the model actually on screen, a… · 검사 ci-review-integrity-unit-check
## P1462 - v57.19 - 13F current/prior quarters state how their rows were assembled · 교훈 Takeover review of v57.18 (2026-10-04): a number must state what it was computed on, a validation claim must be about the model actually on screen, a… · 검사 ci-review-integrity-unit-check · 파일 scripts/ci-masters-contract-check.mjs
## P1461 - v57.18 - Screener workbench user copy uses user vocabulary · 원칙 R679 · 교훈 P1216 (internal enums must be translated for users) / R679. · 파일 scripts/ci-runtime-contract-check.mjs
## P1460 - v57.18 - Screener workbench user copy uses user vocabulary · 원칙 R679 · 교훈 P1216 (internal enums must be translated for users) / R679. · 파일 scripts/ci-runtime-contract-check.mjs
## P1459 - v57.18 - Ticker A is Agilent everywhere; chart range tabs respect the available history; news aliases match on word boundaries · 원칙 R17 · 교훈 P1339 (ticker guessing is forbidden — one ticker, one issuer) / R17 (word boundaries in extractTickers) / P1205 (native range ownership). · 검사 ci-data-pipeline-contract-check · 파일 scripts/ci-data-pipeline-contract-check.mjs, scripts/ci-esm-core-unit-check.mjs
## P1458 - v57.18 - Macro sparkline says its date span and cadence; the theme cycle pill uses the rendered view's denominator · 원칙 R570, R631 · 교훈 R570 (관측 주기를 소비자까지 보존) / R631 (분모를 선언한다) / P1352 family.
## P1457 - v57.18 - Breadth contributors carry asset type and a corporate-action suspicion flag · 원칙 R570, R631 · 교훈 R570/R631 (관측의 종목·주기·출처·범위를 소비자까지 보존) / corporate-action audit remains BLOCKED — suspicion must not read as adjustment.
## P1456 - v57.18 - Causal narrative sentences name level, direction and window on one observation basis · 원칙 R679, R628 · 교훈 R679 (presentation cannot strengthen evidence meaning) / R628 / the fact-vs-interpretation contract already documented in market-read comments. · 파일 src/domain/rules/thresholds.js, scripts/ci-esm-core-unit-check.mjs, scripts/ci-domain-parity-check.mjs
## P1455 - v57.18 - Ledger account performance reaches the screen even when the price-history check holds, and 수정 opens the form · 원칙 R632 · 교훈 A hold on one evidence tier must not hold a different tier's result (E3/E4 distinct evidence levels) / R632 (the edit path preserves declared fields… · 파일 scripts/ci-esm-core-unit-check.mjs
## P1454 - v57.18 - Portfolio read: one currency hold, one value-weight denominator per dimension, one benchmark population · 원칙 R631 · 교훈 R631 (분모·표본을 선언하지 않으면 인증하지 않는다) / P1447 (market-class awareness) / P1175 (단위 성립 전 합계 금지). · 검사 ci-esm-core-unit-check · 파일 scripts/ci-esm-core-unit-check.mjs
## P1453 - v57.18 - Portfolio surface writers print the declared currency, not a hard-coded $ · 교훈 LC-45 residual (합계·현금·히어로 금액의 통화 표기는 기존 surface 요약을 따른다) / P1418 family (unit lies in presentation). · 파일 scripts/ci-esm-core-unit-check.mjs
## P1452 - v57.18 - A failed re-rank discards the previous ranking; the backtest IC panel is visible again · 원칙 R628, R586, R631, R483 · 교훈 R628 (결측은 조건·구간·관측값을 만족시키지 않는다) / R631 (보류는 사유·분모를 이름 그대로 표시) / R483 (golden gates move atomically with the contract). · 검사 ci-runtime-contract-check · 파일 scripts/ci-runtime-contract-check.mjs
## P1451 - v57.18 - Stored screener validation carries the model fingerprint; one weights module everywhere · 원칙 C1, R631, R619, R602 · 교훈 R631 (성과·검증 결과는 측정 경로·분모·표본을 선언해야 인증한다) / R619 (같은 의미의 구현은 하나만) / R602-type label-identity trap. · 검사 ci-runtime-contract-check, ci-esm-core-unit-check · 파일 src/domain/screener/model-fingerprint.js, scripts/ci-esm-core-unit-check.mjs, scripts/ci-runtime-contract-check.mjs, scripts/ci-domain-parity-check.mjs
## P1450 - v57.18 - 13F history lane composes amendments with the same policy as the reference lane · 원칙 R499, R619 · 교훈 R499 (13F-HR/A는 정정 유형별로 합성한다 — history lane이 위반) / a period whose composition is unverified must not publish a quarter total. · 검사 ci-13f-currentness-check, ci-masters-contract-check · 파일 scripts/lib/13f-compose.mjs, scripts/ci-13f-currentness-check.mjs, scripts/ci-masters-contract-check.mjs
## P1449 - v57.18 - The shipped SEC projection reconciles parent-company equity itself · 교훈 P1402 (concept choice must follow the ratio definition) / R-.Accounting-basis: a repair that only exists on a path whose inputs another gate strips d… · 검사 ci-sec-runtime-projection-check, ci-esm-core-unit-check · 파일 scripts/build-sec-runtime-projection.mjs, scripts/ci-sec-runtime-projection-check.mjs, scripts/ci-esm-core-unit-check.mjs
## P1448 - v57.17 - Live invariant check accepts the shared-Worker-only AI policy · 교훈 A policy rename updates every gate that reads the policy. · 파일 scripts/ci-live-invariant-check.mjs
## P1447 - v57.16 - Benchmarks by market · 교훈 Review 2026-10-04 (institutional standard): what a number is called must match how it was computed — completed sessions, one model for ranking and va… · 파일 src/domain/market/benchmarks.js
## P1446 - v57.16 - 재무 공시: cash chain, ROE basis, share count · 교훈 Review 2026-10-04 (institutional standard): what a number is called must match how it was computed — completed sessions, one model for ranking and va…
## P1445 - v57.16 - Portfolio panels share one currency and denominator · 교훈 Review 2026-10-04 (institutional standard): what a number is called must match how it was computed — completed sessions, one model for ranking and va… · 검사 ci-decomp-hotspot-check · 파일 src/ui/panels/portfolio-base-values.js
## P1444 - v57.16 - 13F ledger scope and turnover label; KR themes read from completed closes · 교훈 Review 2026-10-04 (institutional standard): what a number is called must match how it was computed — completed sessions, one model for ranking and va… · 검사 ci-three-page-artifact-budget-check
## P1443 - v57.16 - Ranking and validation use one model; the validation view says what it measured · 교훈 Review 2026-10-04 (institutional standard): what a number is called must match how it was computed — completed sessions, one model for ranking and va… · 검사 ci-runtime-contract-check, ci-data-pipeline-contract-check
## P1442 - v57.16 - Screener factors use completed sessions only · 교훈 Review 2026-10-04 (institutional standard): what a number is called must match how it was computed — completed sessions, one model for ranking and va… · 검사 ci-data-pipeline-contract-check
## P1441 - v57.15 - Theme detail flow from artifact data; sharper price-vs-results reading · 교훈 Owner direction: analysis that connects data and stays correct; missing live data must not leave a section empty when published data can answer.
## P1440 - v57.14 - Fiscal history as its own artifact; sub-theme ranking reading · 교훈 Runtime artifact budgets are part of the interactive-path contract; a new series ships as its own bounded projection. · 검사 ci-sec-runtime-projection-check, ci-data-lineage-audit · 파일 public-data/sec-fiscal-history.json
## P1439 - v57.13 - Screener refresh blocked by a hardcoded universe size · 교훈 Gates check relations between artifacts, not literals that a routine data change invalidates. · 파일 public-data/screener-universe.json
## P1438 - v57.12 - 포트폴리오: the holdings read against the market · 교훈 Owner direction 2026-10-04: every page reads as one connected argument (explain, analyse, connect), with balanced text and visuals; remove how-to and… · 파일 src/domain/portfolio/portfolio-read.js, src/ui/components/portfolio-read.js
## P1437 - v57.12 - 스크리너: the ranking explained before the table · 교훈 Owner direction 2026-10-04: every page reads as one connected argument (explain, analyse, connect), with balanced text and visuals; remove how-to and… · 검사 ci-screener-auto-refresh-browser-check · 파일 src/domain/screener/screener-read.js, src/ui/components/screener-read.js
## P1436 - v57.12 - 재무 공시: annual trend from SEC filings, tied to price · 교훈 Owner direction 2026-10-04: every page reads as one connected argument (explain, analyse, connect), with balanced text and visuals; remove how-to and… · 파일 src/domain/fundamental/fiscal-read.js, src/ui/components/fiscal-read.js
## P1435 - v57.12 - 종목 차트: reading first, stage and template pictures, evidence folded · 교훈 Owner direction 2026-10-04: every page reads as one connected argument (explain, analyse, connect), with balanced text and visuals; remove how-to and…
## P1434 - v57.12 - 종목 요약: one connected reading of the stock with two pictures · 교훈 Owner direction 2026-10-04: every page reads as one connected argument (explain, analyse, connect), with balanced text and visuals; remove how-to and… · 파일 src/domain/entity/stock-read.js, src/ui/components/stock-read.js
## P1433 - v57.11 - AI proxy: owner acknowledgement of a legacy month's spend, and propagation-safe deploy verification · 교훈 Owner decision 2026-10-04: use the charged OpenAI API now, within the existing $10 monthly cap. · 파일 cloudflare-worker-proxy.js, worker/wrangler.proxy.toml, worker/openai-contract.test.mjs
## P1432 - v57.10 - 오늘 daily loop: 어제와 달라진 점 · 내 종목 · 다가오는 일정 · 내 종목 뉴스 · 교훈 Owner direction: 오늘 as the daily screen (conclusion → my names → schedule → my news). · 파일 src/domain/briefing/daily-diff.js, src/ui/components/daily-loop.js
## P1431 - v57.10 - Page logic flow: section leads, verdict first, next steps with reasons · 교훈 Owner direction: minimal usage guidance, connected analysis on every page. · 검사 ci-architecture-browser-check, ci-screener-auto-refresh-browser-check · 파일 src/domain/market/page-flow.js, src/ui/components/page-flow.js
## P1430 - v57.10 - 종목 integration: 요약 · 차트 · 재무 공시 share one company; index cards open their own chart · 교훈 Owner decisions: 8-screen IA, context continuity, no retired scores on user surfaces. · 검사 ci-architecture-browser-check, ci-runtime-contract-check
## P1429 - v57.10 - Missing-data experience: one empty state, no wall of dashes, a reading even when the live quote is absent · 교훈 Owner decisions: no sourceless or empty widgets; fill needed data, remove useless content. · 검사 ci-screener-auto-refresh-browser-check · 파일 src/ui/components/empty-state.js
## P1428 - v57.10 - Meaning fixes: one rule registry, no verdict from a missing input, guide describes the screens that exist · 교훈 Owner decisions: one source of truth across screens; no verdict from an unmeasured input; no retired concepts on user surfaces. · 검사 ci-architecture-browser-check, ci-capability-claim-contract-check, ci-user-journey-quality-check, ci-runtime-contract-check · 파일 src/domain/rules/thresholds.js
## P1427 - v57.09 - 거시: one rule set across the page, and every verdict shown as a picture plus a sentence · 교훈 Owner decisions: one source of truth across screens; judgements by published rules; easy and intuitive surfaces balancing text and visuals. · 검사 ci-architecture-contract-check, ci-architecture-browser-check
## P1426 - v57.08 - 거시: direction, equity impact and transmission instead of isolated numbers · 교훈 Owner decisions 2026-10-01/02: judgements only by published rules with the flip condition shown; observation separate from interpretation; one source… · 검사 ci-architecture-contract-check, ci-architecture-browser-check, ci-esm-core-unit-check, ci-data-lineage-audit · 파일 public-data/macro-history.json, src/domain/macro/macro-read.js
## P1425 - v57.07 - 거시 hub rebuilt as two evidence boards; fixed-threshold verdicts and dead legacy writers retired · 원칙 R344 · 교훈 Owner decisions 2026-10-01/02: remove sourceless widgets and ungrounded grades; one close basis; observation separate from interpretation. · 검사 ci-architecture-contract-check, ci-architecture-browser-check, ci-runtime-contract-check, ci-data-pipeline-contract-check · 파일 src/domain/macro/indicators.js, src/domain/macro/rates-fx.js, src/ui/components/macro-board.js, index.html
## P1424 - v57.06 - Initialize shared AI readiness independently of translation activity · 원칙 R592 · 교훈 P1070/R592 separate route readiness from user switch and quota; P1421 do not certify old deployed provider readiness. · 검사 ci-extension-api-runtime-check
## P1423 - v57.06 - Native provider transport and lossless concurrent translation handoff · 원칙 R620 · 교훈 R620 decomposition ratchet; P1173 QA dependency reachability; P1421 completed shared-provider response validation. · 검사 ci-extension-api-runtime-check, ci-decomp-hotspot-check, ci-qa-pipeline-contract-check, ci-ai-chat-public-route-browser-check
## P1422 - v57.06 - Personal data connections preserve provider contracts and credential ownership · 원칙 R627, R681 · 교훈 R627 credential isolation and provider-specific relay boundaries; R681 shared AI credential and budget scope; provider contract verification must use… · 검사 ci-extension-api-runtime-check, ci-worker-relay-check
## P1421 - v57.06 - AI migration preserves one budget and credential boundary · 원칙 R680 · 교훈 R680: all active paid AI paths must be inside the declared budget and migration must preserve credential, cancellation and evidence boundaries. · 검사 ci-ai-budget-scope-check, ci-worker-anthropic-check
## P1420 - v57.05 - 차트 · 기술: retired market-health score replaced by the six-axis summary; stock chart first · 교훈 Owner decision 2026-10-02: no 0-100 total score on user surfaces. · 검사 ci-architecture-contract-check, ci-architecture-browser-check · 파일 index.html
## P1419 - v57.04 - Screener 상위 N% instead of A-F, ranking post-hoc validation panel, yen carry score removed (Bank of Korea rate used as the Japan gap) · 교훈 Owner decisions: no ungrounded grade or composite score; a label names what was measured. · 검사 ci-esm-core-unit-check · 파일 src/ui/pages/screener.js, src/ui/components/screener-validation.js, public-data/backtest-history.json, src/ui/pages/market.js, js/aio-data.js
## P1418 - v57.03 - 포트폴리오 점검 (single holding, single currency, region/type/sector/cash shares) and hidden currency mix in the totals · 교훈 Amounts travel with their currency (P1407); verdicts need a stated basis. · 검사 ci-esm-core-unit-check · 파일 src/domain/portfolio/checks.js
## P1417 - v57.02 - 테마: sub-theme relative strength table and AI capex flow; history event also heard on window · 교훈 Owner decisions: evidence and state, no ungrounded composite score; REFERENCE material is labelled with source and date. · 검사 ci-esm-core-unit-check · 파일 src/domain/themes/group-strength.js, src/domain/themes/ai-capex-flow.js, src/ui/components/theme-strength.js
## P1416 - v57.01 - 시장 폭: 52-week highs/lows, 4% movers, 40-day ratio, distribution days and a contributor drilldown · 교훈 Owner decisions: evidence + state, no ungrounded composite score; one close basis (P1399). · 검사 ci-esm-core-unit-check · 파일 src/domain/market/breadth-signals.js, public-data/breadth-contributors.json
## P1415 - v56.99 - Refresh promotion gate: producer deletions are part of the candidate · 교훈 A fail-closed gate distinguishes a deletion from an unreadable file.
## P1414 - v56.99 - Fast-quote snapshot revision covers previous close, session and quality · 교훈 A revision identifies everything published under it. · 파일 worker/data-plane.js
## P1413 - v56.99 - Worker transport boundary: body deadline, streamed size cap, redirect policy · 교훈 One transport boundary owns time, size and destination. · 검사 ci-worker-relay-check · 파일 cloudflare-worker-proxy.js
## P1412 - v56.99 - Sentiment page: one input adapter, coalesced renders · 교훈 One input path per screen. · 파일 src/ui/pages/sentiment.js
## P1411 - v56.99 - Legacy briefing digest retired (hidden DOM, page/live hooks, translation requests) · 교훈 A screen integration is complete when the old-only execution paths are gone. · 검사 ci-architecture-contract-check
## P1410 - v56.99 - Service worker: data cache keyed without the ?t= cache-buster; writes tied to the event · 교훈 A cache-buster is not a revision. · 검사 ci-service-worker-cache-policy-check · 파일 sw.js
## P1409 - v56.98 - Return contract rejects unparseable times and mixed horizons · 교훈 A contract checks meaning, not only presence. · 검사 ci-esm-core-unit-check · 파일 src/domain/screener/return-contract.js
## P1408 - v56.98 - Event dedupe keeps the next genuine update; earnings retry; HTTP status kept; news mount cleanup · 교훈 Lifecycle: a failure path restores retry; a transport error keeps its cause. · 검사 ci-esm-core-unit-check
## P1407 - v56.98 - Portfolio risk weights and totals carry one base currency · 교훈 Amounts travel with their currency; the totals and the risk path share one unit contract. · 검사 ci-esm-core-unit-check · 파일 src/ui/panels/portfolio-risk-input.js
## P1406 - v56.98 - AI entity resolution: whole-word names and registry-confirmed symbols · 교훈 One identity rule for the screen and the AI; no ticker guessing. · 검사 ci-ai-intelligence-contract-check · 파일 src/ai/entity/resolver.js
## P1405 - v56.97 - 차트 · 기술 follows the stock opened on the 종목 screen · 교훈 One stock carries across screens. · 파일 src/ui/pages/entity.js, src/ui/components/stock-chart.js
## P1404 - v56.97 - Glossary: market/limit orders, VWAP, accumulation/distribution, institutional streaks, breadth screen · 교훈 Definitions state what a measure is, not who is behind it. · 파일 js/aio-glossary.js
## P1403 - v56.97 - News: a server backstop item from an older cycle is not restored as current · 교훈 A fallback never upgrades freshness. · 검사 ci-architecture-browser-check · 파일 js/aio-data.js
## P1402 - v56.97 - SEC equity: parent-company equity first; a conflicting NCI-inclusive tag no longer becomes the reported equity · 교훈 An official source label does not establish semantic correctness; concept choice follows the ratio definition. · 검사 ci-esm-core-unit-check · 파일 src/domain/fundamental/sec-report.js
## P1401 - v56.97 - Portfolio PIN accepts the vault contract (4-20 characters); schedule separates time passed from result received · 교훈 One contract per secret input; a status names what was observed. · 검사 ci-portfolio-vault-e2e · 파일 index.html
## P1400 - v56.97 - Architecture contract updated for the rebuilt briefing, 시장 상태, 시장 폭 and news screens · 원칙 R3 · 교훈 R3/QA: the full gate set, preflight included, runs before a batch is reported as verified. · 파일 scripts/ci-architecture-contract-check.mjs
## P1399 - v56.97 - Market inputs share one close basis; missing is not a verdict; interpretation is tagged as a hypothesis · 원칙 R670 · 교훈 AGENTS.md close-basis scores (R670) and evidence-state per card; owner decision 2026-10-02 (states are descriptive). · 검사 ci-esm-core-unit-check · 파일 scripts/fetch-data.mjs, src/domain/briefing/market-read.js
## P1398 - v56.96 - Supplied research integrated: a16z State of Markets II, chart techniques, Raschke rules, earnings-slope principle · 원칙 R26 · 교훈 R26/integrate: frameworks with sources and dates; transient figures stay REFERENCE.
## P1397 - v56.96 - 차트 · 기술: candlestick chart with VCP, pivot, events and an evidence panel (no grade) · 교훈 Owner decisions 2026-10-03: evidence + state, no composite grade; no trade instructions. · 검사 ci-esm-core-unit-check · 파일 src/domain/technical/chart-analysis.js, src/ui/components/stock-chart.js
## P1396 - v56.95 - 투자 심리 is five equal cards and one synthesis; retired score and sourceless SKEW removed · 교훈 Owner principles: no sourceless widgets; one consistent judgement vocabulary across screens. · 파일 src/ui/components/sentiment-board.js
## P1395 - v56.95 - 시장 폭 shows each participation measure as a trend chart with labelled axes · 교훈 Owner principles: trends over snapshots; no developer source strings; no claims without a source (McClellan). · 파일 src/ui/components/breadth-board.js, src/ui/components/trend-chart.js
## P1394 - v56.95 - Regime FX axis adds USD/JPY; oil is judged against its own 1-year range · 교훈 Thresholds must be relative to the series regime when a fixed level would become a constant.
## P1393 - v56.94 - Leftover developer copy removed (AI helper status, briefing date line, repeated disclaimers) · 교훈 Owner principle: no developer text on user surfaces.
## P1392 - v56.94 - 시장 상태 is a six-axis regime board; the 0-100 score and swing/day toggle leave user surfaces · 교훈 Owner decisions 2026-10-02: retire the score from user surfaces (P714) and the swing/day toggle; no duplicated or sourceless widgets. · 검사 ci-desktop-continuity · 파일 src/domain/briefing/market-read.js, src/ui/components/market-regime.js
## P1391 - v56.93 - News screen leads with important stories; titles are real headlines; developer markers removed · 교훈 Owner principles: no developer text on user surfaces; no grades without grounds. · 검사 ci-data-pipeline
## P1390 - v56.93 - Supplied-material frameworks integrated into the briefing read (real yield, curve, breadth, credit) · 원칙 R26 · 교훈 R26/integrate: frameworks extracted, transient opinions (box range, 2028 cycle, FOMC odds) not promoted to current signals.
## P1389 - v56.93 - Briefing rebuilt as schedule → connected read → asset drivers → next checks · 교훈 Owner principles: no repeated or sourceless content; analysis must connect evidence; one reading flow. · 파일 src/domain/briefing/market-read.js, src/domain/briefing/schedule.js, src/ui/components/briefing-read.js
## P1388 - v56.93 - Reference score: macro/oil/credit inputs reach the model and F&G is no longer double-counted · 원칙 R670 · 교훈 R670 unchanged (completed close only). Owner decision 2026-10-02: remove the double counting. · 검사 ci-esm-core-unit-check, ci-domain-parity-check
## P1387 - v56.92 - Home headline cards show the point move and the secondary row shows changes · 교훈 Owner review 2026-10-02.
## P1386 - v56.92 - Static-db calendar gate honours the official schedule instead of breaking on each release day · 원칙 R650 · 교훈 R650: schedule advance never implies a completed result. · 파일 scripts/ci-static-db-expiry-check.mjs
## P1385 - v56.92 - Newly added macro series publish an observed freshness marker · 교훈 Adding a producer field must satisfy the existing artifact contracts (P1375 omission). · 검사 ci-data-pipeline-contract-check
## P1384 - v56.92 - Reference score shows the previous completed close while the new close is pending · 원칙 R670 · 교훈 R670 meaning unchanged (completed close only); the score never mixes intraday values.
## P1383 - v56.92 - Home summary uses only a verified Korean server analysis; no '?' template, no fabricated 50 · 교훈 Missing values are never guessed; one VIX band.
## P1382 - v56.92 - Headline-only earnings news carries estimate/actual context · 교훈 Missing values are never invented; the context is structured provider data, not inferred from the headline. · 파일 src/domain/news/earnings-context.js
## P1381 - v56.92 - 오늘 headline cards: index futures, rates and oil · 교훈 Owner review 2026-10-02.
## P1380 - v56.92 - Home core news shows 4 diverse, translated headlines without developer notes · 교훈 Owner review 2026-10-02: 3-4 important, diverse market stories; no developer text on user surfaces. · 검사 ci-data-pipeline-contract-check
## P1379 - v56.91 - F&G semantics gate accepts a newer intraday headline · 교훈 A gate must encode the data's real observation semantics, not an assumed equality.
## P1378 - v56.91 - Screener universe membership review before the hard expiry · 원칙 R605 · 교훈 R605 universe review cadence; one identity per instrument.
## P1377 - v56.91 - refresh-data actually runs every 30 minutes · 교훈 Freshness SLAs must be backed by a scheduler that actually fires. · 검사 ci-data-plane-contract-check · 파일 worker/README.md
## P1376 - v56.90 - Remaining sourceless sinks: VIX9D/VIX6M cells and the macro consumer-confidence card · 교훈 Product decision 2026-10-01: hide widgets whose source does not exist.
## P1375 - v56.90 - Policy-rate surfaces show the FOMC target range, not the FEDFUNDS monthly average · 교훈 One metric, one meaning; compare like with like.
## P1374 - v56.90 - SEC fundamentals cover banks reporting revenue net of interest expense · 교훈 Coverage gaps should be closed from the official source before considering paid data (AGENTS.md budget). · 검사 ci-data-pipeline-contract-check
## P1373 - v56.90 - News selection covers Korea, FX/bonds and credit · 교훈 Korean-market content is a user-facing feature (AGENTS.md). · 검사 ci-data-pipeline-contract-check
## P1372 - v56.90 - Server AI market analysis must be Korean, heading-free and session-true · 원칙 R670 · 교훈 Korean product surface; observation time and session are part of every value (R670). · 검사 ci-data-pipeline-contract-check
## P1371 - v56.89 - Sourceless widgets and ungrounded grades no longer read as data · 교훈 Product decision 2026-10-01: hide widgets whose source does not exist; no grades without calibration; missing values are never guessed. · 검사 ci-architecture-browser-check
## P1370 - v56.88 - 13F manager projections stop re-hashing unchanged quarters every day · 교훈 Content-addressed artifacts must hash content, not build time; a generated object store needs a retention rule. · 검사 ci-13f-semantic-hash-check
## P1369 - v56.88 - Diagnostic scores and units say what they measure · 교훈 Uncalibrated scores must not be presented as quality certification.
## P1368 - v56.88 - Signal page legacy widgets refresh on native navigation and never invent VIX · 교훈 Missing inputs are never guessed (product decision); a migrated route must keep an owner for every visible widget.
## P1367 - v56.88 - One VIX band across home, regime summary and chat · 교훈 One metric, one interpretation per session.
## P1366 - v56.88 - A missing 1/5-session return no longer discards a valid durable RRG point · 교훈 Missing values are not estimated, and a missing optional field must not erase independent valid evidence. · 검사 ci-esm-core-unit-check · 파일 scripts/ci-esm-core-unit-check.mjs
## P1365 - v56.88 - Unselected fundamental page no longer reads as an SEC receipt failure · 교훈 P1360 scope split: an absent selection is not a missing observation.
## P1364 - v56.88 - Market-score verdict and caveat stay on score pages and describe the close-basis model · 원칙 R670 · 교훈 R670 close-basis score; a page verdict must not import another scope's evidence. · 검사 ci-runtime-contract-check
## P1363 - v56.88 - Salt-only legacy Vault no longer dead-ends every unlock · 교훈 Fail-closed security must protect an actual asset; a lockout with no recovery path is a defect, not protection. · 검사 ci-portfolio-vault-e2e · 파일 scripts/ci-portfolio-vault-e2e.mjs
## P1362 - v56.87 - Make delayed news key-configuration action a real accessible button · 교훈 Existing keyboard and desktop target-size browser contracts.
## P1361 - v56.87 - Give native news headline targets layout slack above 24px · 교훈 Existing WCAG desktop target-size browser contract. · 검사 ci-accessibility-matrix-check
## P1360 - v56.87 - Match fundamental page evidence to selected issuer or actual SEC watchlist · 원칙 R677, R679 · 교훈 R677 observation identity; R679 truthful reference presentation. · 검사 ci-fundamental-watchlist-timeline-check
## P1359 - v56.87 - Decode translated and original news at one normalization boundary · 원칙 R679 · 교훈 P1205 news entity and XSS contract; R679 truthful content presentation.
## P1358 - v56.87 - Durable completed-session ETF rotation producer and native consumer · 원칙 R677, R679 · 교훈 P715 raw-price publication boundary; R677 observation/session identity; R679 descriptive reference semantics. · 검사 ci-rotation-history-check
## P1357 - v56.87 - Separate informative current observations from score-close and trade eligibility · 원칙 R670, R679 · 교훈 R670 completed US close applies to scores; R679 reference descriptions must not assert trade eligibility or calibrated probabilities.
## P1356 - v56.87 - Advance PCE schedule from verified official future dates · 원칙 R650 · 교훈 R650 schedule advancement is separate from verified release results.
## P1355 - v56.87 - Verified producer receipt preserves observation identity across local app versions · 원칙 R1, R676 · 교훈 R1 official version surfaces; R676 producer and release identity. · 검사 ci-esm-core-unit-check
## P1354 - v56.87 - Shared numeric formatting preserves missing observations · 원칙 R294, R679 · 교훈 R294 and R679 presentation meaning boundaries. · 검사 ci-esm-core-unit-check
## P1353 - v56.87 - Atomic monthly AI reservation and truthful operating budget scope · 원칙 R680 · 교훈 Owner budget decision and new R680 cost-dimension contract. · 검사 ci-worker-anthropic-check, ci-worker-relay-check
## P1352 - v56.87 - Descriptive market UI without default scores or economic-cycle overclaims · 원칙 R670, R671, R679 · 교훈 R670 and R671; new R679 presentation meaning contract. · 검사 ci-esm-core-unit-check
## P1351 - v56.87 - Exact deployment provenance and stale-release guards · 원칙 R674 · 교훈 R674 and exact release-attestation boundaries. · 검사 ci-cloudflare-deployment-contract-check, ci-deployment-convergence-check
## P1350 - v56.87 - Authenticated financial Vault and evidence-safe AI portfolio context · 원칙 R294, R670, R678 · 교훈 R294 and R670; new R678 financial boundary contract. · 검사 ci-portfolio-vault-e2e, ci-esm-core-unit-check
## P1349 - v56.87 - Observation-session identity and independent KRX briefing evidence · 원칙 R670, R294, R677 · 교훈 R670 and R294; new R677 observation identity contract. · 검사 ci-esm-core-unit-check, ci-native-decision-evidence-check
## P1348 - v56.86 - Shared canonical aliases across compatibility navigation · 교훈 Single navigation authority.
## P1347 - v56.86 - Safe dead-code ranges and explicit QA ledger updates · 원칙 R676 · 교훈 R676 and tooling preservation contracts. · 검사 ci-record-fix-check
## P1346 - v56.86 - Native six-axis briefing and top descriptive checklist · 원칙 R670 · 교훈 R670 and QA-UX-11.
## P1345 - v56.86 - Completed-close inputs, dated MA and late snapshot analysis · 원칙 R670 · 교훈 R670 and P1339. · 검사 ci-esm-core-unit-check
## P1344 - v56.85 - work stalled behind PR merges; mixed CRLF/LF working tree; briefing lost its market summary and action card · 원칙 R676, R675 · 교훈 R676 — owner decisions (here: the change flow) live in AGENTS.md; R675 — a test must not keep a removed surface alive.
## P1343 - v56.85 - owner decisions lived only in one agent's personal memory; routing pointed at superseded handoffs · 원칙 R676 · 교훈 R676 (new) — owner product decisions and the change flow live in AGENTS.md, not in one agent's private memory. · 파일 scripts/resolve-generated-conflicts.mjs
## P1342 - v56.85 - unreachable runtime code kept alive; reachability tooling lived only in a session scratchpad · 원칙 R675 · 교훈 R675 — a runtime initializer or renderer needs a production caller; code kept alive only by tests is deleted with the test. · 파일 src/domain/ticker/resolve-name.js, scripts/lib/js-toplevel.mjs, scripts/dead-code.mjs
## P1341 - v56.84 - data-plane deploy deadlocked: the rollback baseline required a sourceSha the July Worker never exposed · 원칙 R652 · 교훈 R652 — rollback baselines capture the live identity; the capture must represent 'no identity' explicitly instead of blocking forever.
## P1340 - v56.84 - watchdog failed every run on skipped deploy runs; guard missed whole-tree discards; hooks were cwd-relative · 원칙 R674 · 교훈 R674-family — deployment verdicts come from runs that actually deployed; destructive-command protection is deny-by-pattern for every whole-tree disca… · 파일 scripts/agent-hook.mjs
## P1339 - v56.84 - page initializers orphaned since PAGES.init retirement; name search, chat aliases and trend input silently dead · 원칙 R670, R675 · 교훈 R675 (new) — a runtime initializer must be reachable from a route or event; a direct-call test does not prove it runs. · 파일 src/domain/ticker/resolve-name.js, src/domain/market/moving-average.js, public-data/history.json
## P1338 - v56.84 - facade kept a third copy of the score inputs; saved news-sentiment history wiped every render · 원칙 R670 · 교훈 R670 — one score-input path for legacy and native consumers.
## P1337 - v56.83 - no shared routine for delegation, assumption checks or post-PR trimming · 원칙 R27 · 교훈 R27-family — shared agent contracts live in skills/_shared.
## P1336 - v56.83 - one FRED abort failed CPI/unemployment for a whole cycle · 원칙 R256 · 교훈 R256 — failed series are named, not silently swallowed (kept). · 검사 ci-data-pipeline-contract-check
## P1335 - v56.83 - Pages deploy blocked by SHA-pin policy; data-plane smoke failed and rolled back to a July Worker · 교훈 R-deploy — a deploy step must judge the version it deployed and roll back to the version it replaced. · 검사 ci-data-plane-contract-check
## P1334 - v56.83 - Worker deploy workflows could run fork code with deploy secrets · 원칙 R674 · 교훈 R674 — privileged workflow_run deploys only act on pushes to this repository. · 검사 ci-cloudflare-deployment-contract-check
## P1333 - v56.83 - accessibility matrix failed on CI with no detail · 원칙 R620 · 교훈 R620-family — a failing gate must name what failed.
## P1332 - v56.82 - five gates and two artifacts still counted 20 routes after the options retirement · 원칙 R666 · 교훈 R666 — a removed route is removed everywhere. · 파일 public-data/operations-status.json, architecture/baseline.json
## P1331 - v56.82 - "?" term buttons were 15 px targets after becoming real buttons · 원칙 R665 · 교훈 R665 — explanations reachable by pointer and keyboard. · 검사 ci-accessibility-matrix-check
## P1330 - v56.82 - Masters initial artifacts exceeded the 500 KB budget after the ticker ledger moved to mount time · 교훈 P1325 prevention — a fix must not breach an existing budget gate. · 검사 ci-masters-contract-check, ci-masters-browser-check
## P1329 - v56.82 - every user parsed ~4,200 lines of self-audit/QA machinery in aio-core.js · 원칙 R673 · 교훈 R673 — QA/audit machinery is not part of the user runtime. · 검사 ci-decomp-hotspot-check, ci-release-revision-check · 파일 js/aio-core.js, index.html, sw.js, js/aio-qa-audits.js
## P1328 - v56.81 - market-environment score was blank all Korean daytime because the last US close counted as stale · 원칙 R670 · 교훈 R670 — a reference description is computed on the latest completed US regular close and states that basis. · 검사 ci-esm-core-unit-check, ci-domain-parity-check, ci-native-decision-evidence-check · 파일 src/domain/signal/close-basis.js
## P1327 - v56.81 - Korean themes were invisible to users and unreachable from a KRX stock · 원칙 R672 · 교훈 R672 — user content is not hidden behind developer mode, and a KRX stock links to its Korean themes. · 검사 ci-esm-core-unit-check · 파일 src/domain/themes/kr-themes.js · 관련 P725
## P1326 - v56.81 - header said "실시간/LIVE" with the current clock even for last night's closes (F-56) · 원칙 R671 · 교훈 R671 — currentness labels come from observation times and the market calendar, from one presenter, in one slot. · 검사 ci-esm-core-unit-check, ci-runtime-contract-check · 파일 src/domain/market/quote-currentness.js
## P1325 - v56.81 - Masters ticker lookup stuck on "불러오는 중" and manager cards buried below it · 원칙 R665 · 교훈 R665-family — an async surface must end in a result, an explicit empty state or an explicit error, never an endless loading state. · 검사 ci-masters-contract-check, ci-masters-browser-check · 파일 src/ui/pages/masters.js
## P1324 - v56.81 - mobile/tablet code still shipped after the desktop-only decision · 원칙 R474, R476, R669 · 교훈 R669 — desktop-only means no mobile/tablet code ships. · 검사 ci-desktop-scope-check · 파일 index.html
## P1323 - v56.80 - ledger frontmatter duplicated generated facts and drifted; every fix needed six hand edits · 원칙 R667, R668 · 교훈 R667 — frontmatter is metadata; derived facts live in the generated state. · 검사 ci-record-fix-check, ci-workspace-contract-check · 파일 scripts/record-fix.mjs, scripts/ci-record-fix-check.mjs
## P1322 - v56.80 - home first screen led with an empty score panel above the market numbers · 원칙 R668 · 교훈 R668 — a summary that cannot be computed must not sit above the values it summarizes, and must state the real cause. · 검사 ci-runtime-contract-check, ci-esm-core-unit-check · 파일 index.html
## P1321 - v56.79 - the options route removed from navigation in v50.35 still shipped as a hidden page · 원칙 R666 · 교훈 R666 — a route the owner removed is removed everywhere; its hash may only alias to the surviving owner. · 검사 ci-architecture-browser-check, ci-architecture-contract-check, ci-runtime-contract-check · 파일 src/app/routes.js
## P1320 - v56.78 - "?" term tooltips clipped at the left edge and unreachable by keyboard or click · 원칙 R474, R476, R665 · 교훈 R665 — an explanation affordance must be reachable by pointer and keyboard and must render fully inside the viewport. · 검사 ci-esm-core-unit-check · 파일 src/ui/components/term-tooltip.js
## P1319 - v56.78 - screener repeated "YYYY-MM-DD · 참고" in every stale cell · 원칙 R662 · 교훈 R662 — visible state is derived once from its owner and stated where it is read, not restated per value. · 검사 ci-esm-core-unit-check
## P1318 - v56.78 - screener market-cap filter returned 0 rows in every size bucket · 원칙 R664 · 교훈 R664 — a reference-only filter must not require decision-grade evidence, and a derived reference value must pass a plausibility check before bucketin… · 검사 ci-esm-core-unit-check · 파일 src/data/providers/screener.js
## P1317 - v56.78 - Korean stocks could not be opened on the ticker route · 원칙 R663 · 교훈 R663 — the route, the quote request and the screener lookup must use one canonical symbol for the same instrument. · 검사 ci-esm-core-unit-check · 파일 src/domain/entity/ticker-symbol.js
## P1316 - v56.77 - portfolio export dropped every personal section except positions · 원칙 R661 · 교훈 R661 — a personal-data export must include every personal section the app stores, or state what it omits. · 검사 ci-esm-core-unit-check, ci-portfolio-vault-e2e · 파일 src/data/portfolio-backup.js
## P1315 - v56.77 - six user-visible correctness defects found by the 2026-09-28 full audit · 원칙 R662 · 교훈 R662 — visible direction, component names, shortcuts and statutory/cited facts must be derived from (or checked against) their single owner; optional… · 검사 ci-runtime-contract-check · 파일 js/aio-kr-data.js, js/aio-data.js, index.html, js/aio-ui.js
## P1314 - v56.76 - knowledge candidate builders could escape their isolated workspace through symlinks · 원칙 R660 · 교훈 R660 — generated knowledge builders may run only from a symlink-free isolated workspace, and every triggered producer helper must select its parity g… · 파일 scripts/lib/atomic-write.mjs, scripts/lib/13f-semantic-hash.mjs
## P1313 - v56.75 - operator alert policies had no source collector for deployed evidence · 원칙 R659 · 교훈 R659 — alert observation sources must preserve evidence lineage, fail closed, protect operator credentials, and never expose source bodies or usage m… · 검사 ci-operations-alert-source-check
## P1312 - v56.74 - operator alert policy lacked a private Anthropic usage source · 원칙 R658 · 교훈 R658 — operator-only usage evidence must be authenticated, private, read-only, UTC-day scoped, and excluded from public health or issue surfaces. · 검사 ci-worker-anthropic-check, ci-worker-relay-check, ci-cloudflare-deployment-contract-check
## P1311 - v56.73 - operator alert thresholds had no executable fail-closed policy · 원칙 R657 · 교훈 R657 — operator alert policy must preserve evidence provenance, threshold boundaries, and fail-closed UNKNOWN behavior without weakening existing rel… · 검사 ci-operations-alert-policy-check, ci-qa-pipeline-contract-check
## P1310 - v56.72 - generated knowledge changes had no reviewable candidate artifact · 원칙 R655 · 교훈 R655 — generated knowledge candidates must come from the tested checkout and stay review-only until a person adds reviewed outputs to the source chan…
## P1309 - v56.71 - SEC 13F discovery rewrote unchanged data daily and rebuilt rows outside filing season · 원칙 R654 · 교훈 R654 — SEC 13D/G freshness checks and 13F row imports must have separate cadences, with unchanged semantic artifacts left untouched.
## P1308 - v56.70 - Worker attestation and coalesced deployment recovery were incomplete · 원칙 R653 · 교훈 R653 — Worker auto-deploy must recover coalesced changes from the live source SHA.
## P1307 - v56.69 - Worker main changes had no attested automatic deployment or rollback · 원칙 R652 · 교훈 R652 — Worker auto-deploys require exact CI evidence and a verified rollback target.
## P1306 - v56.68 - knowledge parity ran lesson consumers before their source builder · 원칙 R651 · 교훈 R651 — registered knowledge producers must precede their direct consumers within one build pass.
## P1305 - v56.67 - macro calendar review digest omitted later schedule changes · 원칙 R605 · 교훈 R605 — a scheduled official-source review must preserve full schedule differences and surface incomplete evidence for human review.
## P1304 - v56.66 - macro-calendar candidate dates had no scheduled evidence review path · 원칙 R605 · 교훈 R605 — static calendars require cadence-aligned official-source review; keep lastRelease tied to verified result evidence.
## P1303 - v56.65 - generated Principles lesson library drifted from its canonical lesson and D6 metadata · 원칙 R560 · 교훈 R560 — generated JSON visible to parallel readers must be replaced atomically as a complete artifact.
## P1302 - v56.64 - exchange sessions used incomplete or incorrect annual calendars · 원칙 R447 · 교훈 R447 — missing or unsupported market-calendar evidence must remain UNKNOWN and cannot be inferred as an open session.
## P1301 - v56.62 - a passed macro schedule date was inferred as a completed release · 원칙 R492, R605, R420 · 교훈 R492/R605/R420 previously coupled a passed schedule date to lastRelease; those rules now require result evidence before advancing it.
## P1300 - v56.61 - refresh audit borrowed the status timestamp when snapshot generatedAt was missing · 원칙 R649, R640 · 교훈 R640 requires the published artifact itself to satisfy the strict freshness boundary; sidecar success time is not proof of artifact publication time. · 파일 scripts/ci-data-refresh-audit.mjs, scripts/ci-data-pipeline-contract-check.mjs
## P1299 - v56.61 - refresh candidate gate가 1 MiB보다 큰 유효 blob을 거부했다 · 교훈 refresh candidate hash는 검증한 바이트 전체를 재현해야 하며 유효 파일 크기만으로 정상 게시를 막지 않는다.
## P1298 - v56.61 - refresh audit가 Fed 일정 출처 URL의 공식성을 확인하지 않았다 · 원칙 R648 · 검사 ci-data-refresh-audit
## P1297 - v56.61 - refresh audit의 forced status가 future·malformed 시각보다 우선했다 · 원칙 R647 · 검사 ci-data-refresh-audit
## P1296 - v56.61 - runtime freshness가 artifact SLA metadata와 분 반올림으로 완화될 수 있었다 · 원칙 R646
## P1295 - v56.61 - browser runtime이 future generatedAt을 current로 처리할 수 있었다 · 원칙 R645, R642
## P1294 - v56.61 - Risk Radar가 매크로 출처 URL을 이름과 함께 원문 노출했다 · 원칙 R644 · 검사 ci-runtime-contract-check
## P1293 - v56.61 - 중앙은행 금리 감사가 한국은행 증거 없이 OK가 될 수 있었다 · 원칙 R643 · 검사 ci-data-refresh-audit
## P1292 - v56.61 - 미래 snapshot 시각이 refresh audit에서 OK로 보일 수 있었다 · 원칙 R642
## P1291 - v56.61 - browser와 operations status에 토요일 stale-cycle grace가 남아 있었다 · 원칙 R637, R640, R641
## P1290 - v56.60 - 휴장 주말의 stale market-snapshot이 refresh 구조 gate에서 OK로 분류됐다 · 원칙 R640 · 검사 ci-data-refresh-audit
## P1289 - v56.59 - 예약 refresh의 market-snapshot 실패 원인이 runner 종료 뒤 사라졌다 · 원칙 R639 · 검사 ci-data-refresh-audit
## P1288 - v56.58 - legacy 뉴스 집계가 최소 표본 아래서 시장 위험·행동 신호를 발행했다 · 원칙 R633, R638 · 검사 ci-esm-core-unit-check
## P1287 - v56.58 - 휴장 세션의 quote 상태가 오래된 live-core artifact를 통과시켰다 · 원칙 R637
## P1286 - v56.57 - CI 실패 게이트의 원인 로그가 tail 제한과 함께 유실될 수 있었다 · 원칙 R636 · 검사 ci-qa-runner-behavior-check, ci-qa-pipeline-contract-check, ci-assertion-trace-check
## P1285 - v56.57 - 과거 뉴스 감성 이력과 ESM 부재 fallback이 표본 계약을 우회할 수 있었다 · 원칙 R635 · 검사 ci-esm-core-unit-check
## P1284 - v56.56 - 기사 표본 하나가 뉴스 감성을 극단값으로 만들었다 · 검사 ci-esm-core-unit-check
## P1283 - v56.56 - 호출 가능한 코드 릴리스 모드가 strict freshness 정책을 우회할 수 있었다 · 원칙 R634 · 검사 ci-data-lineage-audit
## P1282 - v56.55 - 포트폴리오 섹터 다이어그램이 폐기 키 aio_portfolio를 읽어 실데이터에서 조용히 사라졌다
## P1281 - v56.55 - 채팅 포트폴리오 시뮬레이터가 죽은 키·스키마를 읽어 실데이터에서 항상 빈 포트폴리오였다
## P1280 - v56.55 - compatibility facade의 두 번째 포트폴리오 매핑과 죽은 상태 분기가 이중 결과를 냈다 · 검사 ci-esm-core-unit-check, ci-architecture-contract-check
## P1279 - v56.55 - mount 실패 시 레거시 셸이 라우터가 커밋하지 않은 화면에 남았다 · 검사 ci-esm-core-unit-check
## P1278 - v56.55 - 동일 라우트 재확약이 viewState를 조용히 버려 전환 원자성이 깨졌다 · 검사 ci-esm-core-unit-check · 파일 src/app/router.js
## P1277 - v56.54 - 접근성·포트폴리오 브라우저 보고서에 검증 세대가 없고 readiness의 라이브 문구가 오래됐다
## P1276 - v56.54 - 원격 Tier-0 발행 실패 로그가 실패한 시세 행을 숨겼다 · 검사 ci-data-refresh-audit
## P1275 - v56.54 - 9월 Fed 정책 결정과 CP2의 옛 금리 범위·22범주 감사 날짜가 충돌했다 · 검사 ci-data-refresh-audit, ci-runtime-contract-check
## P1274 - v56.54 - 테마 국면이 현재 US 50SMA 시장폭을 놓쳤다 · 검사 ci-runtime-contract-check
## P1273 - v56.54 - 홈의 헤드라인 전용 뉴스가 번역·감성·시장 영향 해석으로 보였다 · 검사 ci-data-pipeline-contract-check
## P1272 - v56.53 - 뷰포트 검사가 비접근성으로 명시된 숨김 file input을 이름 없는 화면 컨트롤로 셌다 · 검사 ci-viewport-matrix-check
## P1271 - v56.53 - 비활성 fast quote 경로를 사용자 기능 AVAILABLE로 표시했다 · 검사 ci-operations-status-check, ci-version-check
## P1270 - v56.53 - refresh promotion이 같은 무거운 검사를 다시 실행하고 검증 후보를 Git index/커밋에 결속하지 않았다 · 검사 ci-qa-pipeline-contract-check
## P1269 - v56.53 - 스크리너 자동 갱신 브라우저 검사가 새로 보이는 행을 잘못 실패시켰다 · 검사 ci-screener-auto-refresh-browser-check
## P1268 - v56.53 - 뉴스 요약 DOM이 이중 작성되고 헤드라인·피드 주제를 검증된 위험 신호처럼 표시했다 · 검사 ci-esm-core-unit-check, ci-runtime-contract-check, ci-domain-parity-check
## P1267 - v56.53 - 테마 시장폭과 경기 국면이 다른 기간/모집단 대체값으로 확정되고 Guide 점수 범위가 어긋났다 · 검사 ci-esm-core-unit-check, ci-runtime-contract-check, ci-architecture-contract-check · 파일 js/aio-tests.js
## P1266 - v56.53 - data-plane 계약 게이트가 fixture 설치 전 실제 provider 호출로 503을 냈다 · 검사 ci-data-plane-contract-check
## P1265 - v56.52 - QA 실행 identity·커밋 후보 결속이 없어 실패 배치가 덮이고 검증 tree와 커밋 tree가 어긋날 수 있었다 (E2-C6 P0·P1-3) · 원칙 C6 · 교훈 E2-C6 P0/P1-3 인수("2개 동시 runner 격리·손상 캐시·리포트 선택 오용 실패 주입", "QA 통과 tree와 부분 staged tree가 다르면 출시 준비 PASS 금지", "한 owner로 옮기고 영향 선택 보완"), rerun-failed의 "정… · 검사 ci-qa-runner-behavior-check · 파일 worker/data-plane.js
## P1264 - v56.51 - 공유 Worker 환경의 FRED 출처 라벨·개인키 거부 경로가 브라우저에서 미검증이었다 (QA-CRED-05) · 교훈 QA-CRED-05 verify_by(매크로 라우트 FRED 출처 라벨 확인), "공유 Worker는 개인 키를 받지 않는다"는 보안 경계의 실측 원칙. · 검사 ci-architecture-browser-check
## P1263 - v56.51 - 체크리스트의 모드 정책이 결정되지 않았고, 집계가 셸에 흩어져 revision 결속이 없었다 (QA-SIG-27) · 교훈 QA-SIG-27 verify_by(제품 결정 후 모드별 체크리스트 fixture + 실브라우저 3상 집계), P1214의 "라벨이 없는 임계값을 약속하지 않는다", P1164/B01의 "미보고를 통과로 만들지 않는다"(여기서는 미보고가 집계에서 실종되던 경로). · 검사 ci-esm-core-unit-check, ci-runtime-contract-check · 파일 src/domain/signal/mode.js
## P1262 - v56.51 - fetch-data producer가 P1256 이후 모든 실행에서 ReferenceError로 죽었다 (QA-FX-REFRESH 해소) · 교훈 P1256의 "receipt는 실제 수집 결과를 말한다"는 계약(그 receipt 코드 자체가 실행 불가였음), data-refresh의 "producer·artifact·consumer·gate를 함께". · 검사 ci-history-field-time-contract-check, ci-data-lineage-audit · 파일 scripts/fetch-data.mjs
## P1261 - v56.50 - 용어집 수치 항목에 출처 필드 계약이 없었고, 근거 없는 인용·예측 문구가 남아 있었다 (QA-GLOSSARY-SWEEP) · 원칙 C1 · 교훈 QA-GLOSSARY-SWEEP verify_by(경험칙 수치의 출처·조건 표기 단언 + 대조 결과 기록), 금융 콘텐츠 정직성(출처 없는 수치·예측 금지). · 검사 ci-runtime-contract-check · 파일 js/aio-glossary.js
## P1260 - v56.50 - 테마 퇴역 섹션의 렌더러·selector·quote 게이트·CSS가 요소 부재 no-op으로 남아 있었다 (QA-THM-CLEANUP) · 교훈 QA-THM-CLEANUP verify_by(퇴역 id 참조 0건 단언 + decomp 순감소 ratchet), P1257의 퇴역 결정("퇴역(삭제)") 의미. · 검사 ci-runtime-contract-check, ci-decomp-hotspot-check · 파일 index.html
## P1259 - v56.49 - 기준 통화 수익률이 없었고, 게이트의 셸 소스 계약이 분해된 코드를 따라오지 못했다 (QA-FX-SERIES·게이트 클로즈아웃) · 교훈 QA-FX-SERIES verify_by(월말 FX 정렬 fixture + 두 결과의 라벨·수치 대조), QA1986 verify_by(조립 fixture + 셸 순감소), 소스 계약의 "코드의 소유자를 따라간다" 원칙. · 검사 ci-esm-core-unit-check, ci-structural-check · 관련 P11
## P1258 - v56.48 - 셸 위험 입력 조립(스냅샷·returnsMap·estimate 호출)이 아직 셸에 남아 있었다 (E4 잔여/셸 분해) · 원칙 R632 · 교훈 QA1986 verify_by(조립 fixture + 셸 순감소), P1195/P1199 분해 선례(R632 단일 writer 정신). · 검사 ci-decomp-hotspot-check, ci-esm-core-unit-check · 파일 js/aio-workspace.js, src/ui/panels/portfolio-risk-input.js
## P1257 - v56.48 - 테마 페이지 숨김 섹션의 퇴역/이전이 결정되지 않아 공개 문구와 실제 노출이 어긋나 있었다 (LC-35/QA-THM-35) · 교훈 LC-35 설계("공개 요구를 먼저 결정하고 중복·낡은 마크업은 삭제·통합, 필요한 콘텐츠만 명확한 공개 경로로 이전"), 공개 문구=실제 노출 원칙. · 검사 ci-runtime-contract-check · 파일 js/aio-pages.js
## P1256 - v56.48 - SEC 밖 도메인에는 receipt가 없었고, "기존값 유지"가 상태 소비자에서 새 수집 성공과 구분되지 않았다 (E5 O06/QA-E5-RECEIPT) · 교훈 doc 17 O06("domain receipt에 attempted/updated/retained/terminalUnsupported/transientFailed와 lastSuccessfulObservation을 독립 기록"), QA-E5-RECEIPT verify_… · 검사 ci-operations-status-check, ci-sec-runtime-projection-check · 파일 scripts/fetch-data.mjs, scripts/lib/domain-receipt.mjs, src/data/contracts/operations.js
## P1255 - v56.48 - 조정종가 계열과 raw 계열이 한 순위·한 행에서 섞이고, 가격 기준 선언이 소비자까지 도달하지 않았다 (E7 기업행동/조정가격) · 교훈 return-contract의 mixed-adjustment-scope-in-one-comparison, P1181 이중 기준 혼합 금지, P1167 시간 계약 필드 통과 규칙. · 파일 src/data/normalize/screener.js
## P1254 - v56.48 - 테마 칩이 상세 제공 여부를 드러내지 않아 14개 상세/11개 요약 전용이 구분되지 않았다 (LC-54) · 교훈 LC-54 설계("데이터 계약에 detailAvailability를 명시하고 읽기 전용 칩의 시각·접근성 의미를 구분한다"). · 검사 ci-runtime-contract-check · 파일 src/ui/pages/themes.js
## P1253 - v56.48 - 죽은 다이버전스 감지기가 항상 "없음"을 출력하고, VCP·변동성 프로필·Stage가 같은 이름으로 서로 다른 모델을 가리켰다 (E7 차트 기법) · 교훈 계약 없는 모델명 공유(정체성 불일치), 미검증 수치를 매매 근거로 표기하지 않는 규칙. · 검사 ci-esm-core-unit-check, ci-runtime-contract-check · 파일 js/aio-ui.js
## P1252 - v56.48 - 백테스트가 비용 미상 행을 조용히 제외해 비중을 재분배했고, 집중도가 원가를 분모에 섞었다 (E7 백테스트·위험) · 교훈 PFR08(비용은 통계 수단 아님·제외=재분배 금지), PFR06/legacy 원가-시장가치 분리, 결측은 보류 원칙. · 검사 ci-esm-core-unit-check · 파일 src/domain/portfolio/backtest.js, src/domain/portfolio/concentration.js
## P1251 - v56.48 - 스크리너 빌더가 표시 필터를 실행 조건처럼 보이게 했고, 무효 입력이 무음 무시됐다 (LC-64/65/73) · 교훈 LC-64/65/73 설계(runDefinition/hash와 tableViewFilter 분리, 무효 입력의 명시적 거부, 빈 상태 분리). · 검사 ci-runtime-contract-check
## P1250 - v56.48 - SKEW 변화량이 본값과 다른 read model에서 나와 보류된 값 옆에 퍼센트가 표시됐다 (LC-63/OPT-01) · 원칙 R97 · 교훈 LC-63 계약("current/previous 어느 하나가 부적격이면 변화량도 보류"), P1207 단일 identity/read model.
## P1249 - v56.48 - 캔들 패턴이 방향 예측으로 읽히고, Guide가 척도 불일치·직접 행동 지시를 남기고 있었다 (LC-55/78) · 교훈 LC-55("각 문장을 형태 관측으로 제한하고 관측 봉 수·기준일·원천·미감지를 함께 표시"), 매매 지시 금지 정책(P1220 계열), 스코어 척도 단일화(P1214). · 검사 ci-runtime-contract-check
## P1248 - v56.48 - 용어 사전이 금융 정의를 틀리게 가르치고, 중복 표제·수동 분류 목록이 레지스트리와 어긋나 있었다 (E7 콘텐츠) · 교훈 금융 콘텐츠 정직성(정의 대조·출처·조건부 경험칙·행동 지시 분리), LC-56/57/58/66~72 원전 대조 요구. · 검사 ci-runtime-contract-check · 파일 js/aio-glossary.js, js/aio-ui.js
## P1247 - v56.47 - 백테스트 랩이 통화 없는 합산으로 비중을 만들었고, 첫 수정은 필요 없는 곳까지 막았다 (E3/E4 FX 축) · 원칙 R632 · 교훈 26 §전환·복구·삭제 3("통화 없는 합산을 구형 fallback으로 되살리지 않는다"), 11 §23 선언된 관측 rate leg, E3/P1194·P1196의 환산 근거 규칙, data-refresh SP4(소비자 라벨이 실제 지표와 일치). · 검사 ci-esm-core-unit-check, ci-reconciliation-contract-check · 파일 js/aio-workspace.js
## P1246 - v56.46 - 백테스트 통화축이 요구한 과거 FX 시계열 공급원이 없었고, 공식 교차검증이 공표 지연을 불일치로 오표기할 설계였다 (E3/E4 FX 축) · 교훈 E0 "producer·artifact·consumer·gate를 한 변경에서 동기화", data-refresh SP1/SP2/SP3(출처·관측 경계 식별, 실패·미관측의 명시, REFERENCE의 현재 입력 승격 금지), SP4(소비자 라벨이 실제 지표·대리와 일치… · 검사 ci-history-field-time-contract-check · 파일 src/domain/portfolio/backtest.js, scripts/fetch-data.mjs, public-data/history.json, .github/workflows/refresh-data.yml
## P1245 - v56.45 - 요청 출처가 스트림이 아니라 공유 전역에 묶여, 겹친 두 요청의 근거가 서로의 검증으로 승격될 수 있었다 (E6 A05) · 원칙 R618, R620 · 교훈 05 A05(요청별 출처·오류 소유권, 취소·재시도·늦은 응답이 다른 요청 상태를 변경하지 못함), E6 claim/publication gate의 fail-closed, 그리고 "결정을 리터럴로 고정해 요구와 모순된 구현을 보증하지 않는다"(R618 계열). · 검사 ci-ai-intelligence-contract-check · 파일 js/aio-chat.js, js/aio-core.js, js/aio-tests.js
## P1244 - v56.44 - AI 요청 분류와 응답 감사가 한 함수에 섞여 있었고, E2 S-E 리팩터가 headless 배선 프로브를 깼다 (E6 A05·A06 + 회귀 복구) · 교훈 E6 A05/A06, E2 S-E·LC-44 회귀, 단일 소유자 없는 이중 분류. · 검사 ci-ai-intelligence-contract-check
## P1243 - v56.43 - VaR recent-half가 검증되지 않은 표본 순서를 가정했다 · 교훈 E4/P1203 잔여(입력 순서 계약의 런타임 검증), 표본 가정의 fail-closed 원칙. · 검사 ci-esm-core-unit-check
## P1242 - v56.42 - 다른 trigger로 채운 창이 예정 도착 PASS로 인증됐다 (E5 R24-07 종료) · 원칙 R24 · 교훈 06 O02·O04 SLO 관측창 완전성, R24-07. · 검사 ci-operations-slo-window-check · 파일 public-data/operations-slo-window.json
## P1241 - v56.41 - 스크리너 행 해석 소유자 미확정으로 번들 DB가 정본처럼 쓰일 수 있었다 (E2 S-C 종료) · 원칙 R632 · 교훈 E0 map S-C shadow 종료 조건(한 owner), R632. · 검사 ci-esm-core-unit-check, ci-runtime-contract-check, ci-retirement-contract · 파일 src/data/screener-row-policy.js
## P1240 - v56.40 - 스크리너 행 해석 체인이 두 구현으로 갈라져 비교 근거가 없었다 (E2 S-C) · 원칙 R632 · 교훈 E0 map S-C shadow 종료 조건, R632(단일 소유자 없는 이중 구현 금지). · 검사 ci-esm-core-unit-check, ci-runtime-contract-check, ci-retirement-contract
## P1239 - v56.40 - 두 채팅이 같은 스크리너 AI 컨텍스트를 각자 구현했다 (E2 S-E) · 교훈 E0 map S-E 공통 helper 종료 조건. · 검사 ci-runtime-contract-check
## P1238 - v56.40 - 뉴스 전용 IDB가 스크리너 저장소 이름으로 남아 있었다 (E2 S-F) · 교훈 E0 map S-F 개명·쓰기 경로 이전. · 검사 ci-runtime-contract-check
## P1237 - v56.39 - Principles가 4개 학습 층의 관계를 첫 화면에서 설명하지 않았다 · 교훈 LC-53 인수 조건, 콘텐츠 층 표기. · 검사 ci-runtime-contract-check · 파일 index.html
## P1236 - v56.39 - Guide 배경지식이 조건·출처 없이 금융 규칙을 단정했다 · 교훈 LC-52 인수 조건, E6 claim/allowedUse 경계(교육 문장도 조건·반례 필요). · 검사 ci-runtime-contract-check · 파일 index.html
## P1235 - v56.39 - Masters 역조회가 8행만 조용히 잘라 6행이 사라진 것처럼 보였다 · 교훈 LC-51 인수 조건, 표시 범위 정직성. · 검사 ci-runtime-contract-check · 파일 src/ui/pages/masters.js
## P1234 - v56.39 - Atlas 근거 검색이 0건을 근거 부재로 읽히게 했다 · 교훈 LC-50 인수 조건, 검색 범위·0건 설명. · 검사 ci-runtime-contract-check · 파일 src/ui/pages/atlas.js
## P1233 - v56.39 - 테마 가격 참여 폭이 실제 분모(n)를 밝히지 않았다 · 교훈 LC-36 인수 조건, 분모·표본 명시. · 검사 ci-runtime-contract-check · 파일 src/ui/pages/themes.js
## P1232 - v56.39 - 테마 공개 범위가 화면에 선언되지 않았다 (LC-35 조사) · 교훈 LC-35 인수 조건(범위 결정 기록). · 검사 ci-runtime-contract-check
## P1231 - v56.39 - 헤드라인 전용 기사의 인과·수혜 요약이 그대로 게시됐다 · 교훈 LC-32 인수 조건, 헤드라인 전용의 claim 자격. · 검사 ci-runtime-contract-check · 파일 src/ui/pages/news.js
## P1230 - v56.39 - 뉴스 주제가 피드 query에서 복사돼 기사 분류처럼 표시됐다 · 교훈 LC-31 인수 조건, 분류 근거·원천 표시. · 검사 ci-runtime-contract-check · 파일 src/data/normalize/news.js
## P1229 - v56.38 - Macro 곡선 가용성이 공식 2s10s 스프레드에 종속됐다 · 교훈 P1147/P1208 same-cut curve contract, LC-49 인수 조건. · 검사 ci-runtime-contract-check
## P1228 - v56.38 - Signal 섹터 폭과 Breadth 종목 폭이 같은 '시장 폭'처럼 읽혔다 · 교훈 LC-48 인수 조건, 모집단·기간 명시. · 검사 ci-runtime-contract-check · 파일 index.html
## P1227 - v56.38 - Breadth 50SMA 카드와 그 아래 문장이 다른 상태를 동시에 보여줬다 · 교훈 P1164/B01 native sink fence, LC-47 인수 조건. · 검사 ci-runtime-contract-check · 파일 index.html
## P1226 - v56.38 - Macro 배너가 정적 '수신 대기'인데 카드에는 값이 있었다 · 교훈 LC-46 인수 조건, 값/배너/상태 원자성. · 검사 ci-runtime-contract-check
## P1225 - v56.38 - 포트폴리오 표가 모든 금액에 $를 붙였다 · 교훈 E3 통화 보존 계약, LC-45 인수 조건. · 검사 ci-runtime-contract-check · 파일 src/ui/pages/portfolio.js
## P1224 - v56.38 - 포트폴리오 '가져오기'가 Tab에서 건너뛰어졌다 · 교훈 LC-44 인수 조건, 키보드 도달. · 검사 ci-runtime-contract-check · 파일 index.html, js/aio-core.js
## P1223 - v56.38 - 포트폴리오 도입 문구가 숨겨진 신선도 strip을 약속했다 · 교훈 LC-43 인수 조건, 공개 약속과 표시 일치. · 검사 ci-runtime-contract-check
## P1222 - v56.37 - Masters 과거 shard가 index 서술자와 동치 검증 없이 변화 원장에 들어갔다 · 교훈 LC-30 인수 조건, P1204 원본·파생 세대 동치 계약(소비자 측). · 검사 ci-runtime-contract-check · 파일 src/ui/pages/masters.js
## P1221 - v56.37 - Atlas가 고유 개념 수와 단계 배치 수를 구분하지 않았다 · 교훈 LC-22 인수 조건, 분모·총수 표기 정직성. · 검사 ci-runtime-contract-check · 파일 src/ui/pages/atlas.js
## P1220 - v56.37 - Guide가 reference-only 점수를 매매 지시로 바꾸고 미제공 지표를 제공한다고 썼다 · 교훈 LC-19·LC-21 인수 조건, E6 allowedUse·capability 정직성. · 검사 ci-runtime-contract-check · 파일 index.html
## P1219 - v56.37 - Fear & Greed 변화량 0이 라벨 없이 두 번째 점수처럼 보였다 · 교훈 LC-29 인수 조건, 결측·변화 라벨 정직성. · 검사 ci-runtime-contract-check · 파일 js/aio-data.js
## P1218 - v56.37 - 테마 상세가 하루 등락을 모멘텀·자금흐름·원인 단정으로 확장했다 · 교훈 LC-28·LC-37·LC-38 인수 조건, 관측→계산→해석→행동 층 분리. · 검사 ci-runtime-contract-check · 파일 src/ui/pages/themes.js, js/aio-kr-data.js
## P1217 - v56.36 - 뉴스 원문 카드가 키보드로 도달할 수 없는 클릭 div였다 · 교훈 LC-34 인수 조건, 접근 가능한 원문 링크. · 검사 ci-runtime-contract-check · 파일 src/ui/pages/news.js, index.html, js/aio-core.js
## P1216 - v56.36 - 뉴스 빈 상태가 내부 emptyReason enum을 그대로 노출했다 · 교훈 LC-33 인수 조건, 내부 구현 어휘의 사용자 노출 금지. · 검사 ci-runtime-contract-check · 파일 src/ui/pages/news.js
## P1215 - v56.36 - 기업 분석의 '차트 분석'이 없는 입력에 쓰고 이전 종목을 보여줬다 · 원칙 R630 · 교훈 R630(동일 결과 ID는 실제 입력만 바꾸어야 함), LC-39 인수 조건. · 검사 ci-runtime-contract-check · 파일 js/aio-core.js
## P1214 - v56.35 - 신호 점수 모드가 라벨만 바꾸고 실제 계산·판정·체크리스트에는 전달되지 않았다 · 원칙 R630, R624 · 교훈 R630(동일 결과 ID는 실제 입력만 바꾸어야 함), R624(상태 global 단일 소유), LC-26 인수 조건. · 검사 ci-esm-core-unit-check, ci-runtime-contract-check · 파일 src/domain/signal/mode.js, src/app/bootstrap.js
## P1213 - v56.35 - 관측시각 없는 가격이 전역 LIVE 배지와 나란히 '현재가'로 읽혔다 · 교훈 P1107 field-owned observation time, LC-42 인수 조건. · 검사 ci-screener-workbench-contract · 파일 src/ui/pages/screener.js
## P1212 - v56.35 - 결측 진단값이 0으로 승격돼 '측정된 0'처럼 보였다 · 교훈 P1176 계열의 Number(null)===0 승격 금지, LC-41 인수 조건. · 검사 ci-screener-workbench-contract, ci-runtime-contract-check · 파일 src/ui/pages/screener.js, js/aio-ui.js
## P1211 - v56.35 - 스크리너 실행 판정과 표의 표시 범위가 같은 모집단처럼 보였다 · 교훈 LC-25 인수 조건, 12 U01 결과 정직성. · 검사 ci-screener-workbench-contract · 파일 src/ui/pages/screener.js, index.html
## P1210 - v56.35 - Why 제목이 엔진이 방출하지 않는 상태를 비교해 항상 '순위 계산 보류'였다 · 원칙 R630 · 교훈 LC-40 인수 조건, R630(도메인 상태를 UI가 재구성하지 않음). · 검사 ci-screener-workbench-contract · 파일 src/ui/pages/screener.js
## P1209 - v56.34 - 뉴스 HTML entity가 화면에 문자열 그대로 남았다 · 원칙 R630 · 교훈 P1095 HTML-escaping boundary, R630(consumer에서 표현 수단을 바꾸지 않음), LC-24 인수 조건. · 파일 src/data/normalize/news.js
## P1208 - v56.34 - 2s10s가 금리 수준과 금리차를 섞고 cut identity를 잃었다 · 원칙 R630 · 교훈 P1147 same-observation curve contract, R630/LC-23 unit·cut identity, route owner single-writer boundary. · 파일 src/domain/macro/treasury-curve.js
## P1207 - v56.34 - SKEW가 options에는 있고 sentiment에는 없는 동일 quote였다 · 원칙 R630 · 교훈 R630 동일 결과 ID는 실제 입력만 바꾸어야 함, route/data owner 단일 경계, LC-20 동일 metric identity/read model. · 검사 ci-page-market-epoch-browser-check
## P1206 - v56.34 - 날짜 경과일이 다른 항목의 sink를 덮었다 · 원칙 R630 · 교훈 P1107 field-owned observation time, R630 DOM last-writer 금지, LC-17 인수 조건.
## P1205 - v56.34 - 티커 탭 클릭이 두 패널을 모두 숨기고 기간 버튼은 죽은 경로였다 · 원칙 R630, R624 · 교훈 R630(동일 결과 ID는 실제 입력만 바꾸어야 함), R624(상태 global의 단일 소유), LC-18/LC-27 인수 조건, P834의 native chart ownership. · 검사 ci-esm-core-unit-check, ci-architecture-browser-check, ci-retirement-contract, ci-architecture-contract-check · 파일 src/ui/pages/entity.js
## P1204 - v56.33 - Masters canonical index가 최신 holdings 세대와 다른 커밋을 만들었다 · 원칙 R457, R626 · 교훈 R457(원본·파생 projection은 같은 실행에서 재생성하고 같은 commit에 stage, CI는 staging 배선까지 검증), P1095 계열 fail-closed publication. 기존 R626 병합 규칙과 달리 여기서는 conflict가 아니라 s… · 검사 ci-data-continuity-check, ci-masters-contract-check · 파일 public-data/masters/index.json, architecture/qa-pipeline.json
## P1203 - v56.32 - VaR certified 상태가 현실적인 표본에서 도달 불가였다 · 원칙 R632, R628 · 교훈 R632(판정 경로는 도달 가능해야 한다 — 도달 불가한 인증은 인증이 아니라 상수다), P1190의 잔여, R628 계열(불가능한 상태를 '보류'로 계속 말하면 사용자는 표본을 늘려도 안 된다는 사실을 알 수 없다). · 검사 ci-portfolio-vault-e2e
## P1201 - v56.31 - 회고 경로에서 정책 셀렉터가 활성으로 보여 선언이 쓰이는 것처럼 읽혔다 · 검사 ci-portfolio-vault-e2e, ci-esm-core-unit-check
## P1200 - v56.31 - 목표비중에 현금을 넣을 수 없어 계좌 범위를 선언할 방법이 없었다 · 원칙 R632, R628 · 교훈 R632(선언 가능해야 할 입력이 검증으로 막혀 있었다), P1188의 계좌 범위 보류 원칙(보류는 근거 부재일 때만 — 근거가 선언되면 열려야 한다), R628(차액을 0으로 승격하지 않고 현금 몫으로 명시). · 검사 ci-esm-core-unit-check
## P1199 - v56.30 - 선언 저장소의 ack 계산이 ratcheted 셸 안에 있어 테스트되지 않았다 · 원칙 R620, R632 · 교훈 R620/P1127(분해는 순감소 — 그리고 여기서는 *검증 가능성*이 목적이다), P1191/P1195의 잔여(residual_risk에 직접 적어 둔 항목), R632(저장 계약의 소유자가 둘로 갈라져 있었다). · 검사 ci-esm-core-unit-check · 파일 js/aio-workspace.js, src/data/portfolio-declarations-store.js
## P1198 - v56.29 - 선언하지도 않은 리밸런싱 정책이 'declared'로 게시됐고, 정책 오타는 조용히 daily가 됐다 · 원칙 R632, R628 · 교훈 R632(선언에는 writer/consumer가 있어야 하고, 없는 선언을 만들지 않는다), R628 유사(부재를 기본값으로 승격하지 않는다), P1176 계열(오타·부재가 전략 주장으로 승격되지 않는다). · 검사 ci-esm-core-unit-check, ci-portfolio-vault-e2e · 파일 index.html, js/aio-workspace.js
## P1197 - v56.28 - 회고 경로에서 리밸런싱 정책은 결과를 바꾸지 않는데 필수였고, 정체성만 바꿨다 · 원칙 R632, R627 · 교훈 R632(선언에는 소비자가 있어야 한다 — 소비자가 없으면 요구하지도, 정체성을 바꾸지도 않는다), R627 계열(선언된 자격·입력의 효과를 결과가 증명해야 한다), P1182 계약(경로별 소비 의미를 발행). · 검사 ci-esm-core-unit-check
## P1196 - v56.27 - 원가 통화가 시세 통화와 다르면 선언된 leg가 있어도 P&L을 만들 수 없었다 · 원칙 R632, R628 · 교훈 R632(선언된 근거는 도달 가능한 소비처를 가져야 한다), R628(부재를 0으로 승격하지 않는다 — 근거가 없으면 여전히 보류), P1176 계열(P&L은 두 축이 같은 단위일 때만), P1181의 원칙(단위가 다르면 합성하지 않는다)을 근거 유무로 재적용. · 검사 ci-esm-core-unit-check
## P1195 - v56.26 - 선언 패널의 마크업과 ack 문구가 ratcheted 셸에 남아 있었다 · 원칙 R620, R632 · 교훈 R620/P1127(분해는 순감소), P831 선례(표시 계층은 네이티브), R632(문구도 계약이다 — 실패가 성공처럼 읽히면 안 된다). · 검사 ci-esm-core-unit-check · 파일 js/aio-workspace.js, src/ui/panels/portfolio-declarations.js, index.html
## P1194 - v56.25 - 혼합 통화 합계에 환산 근거를 선언할 입력이 없었고, 그 선언을 상태 슬라이스가 버렸다 · 원칙 R632, R627, R628 · 교훈 R632(선언 입력에는 writer가 있어야 한다 — FX leg), R627 계열(선언된 자격은 도달 가능한 경로가 증명돼야 한다), R628(부재를 0/1로 승격하지 않는다 — 환산 불가는 보류), P1181 클래스(선언이 경계에서 조용히 사라진다 — 이번엔 슬라… · 검사 ci-esm-core-unit-check, ci-portfolio-vault-e2e · 파일 src/domain/portfolio/fx.js, index.html, js/aio-workspace.js
## P1193 - v56.24 - 고정 목표비중 전략 경로가 선언 입력 없이 테스트에서만 호출됐다 · 원칙 R632, R627, R631 · 교훈 R632(선언 입력에는 writer가 있어야 한다 — 측정 경로·정책), R627 계열(선언된 자격은 도달 가능한 경로가 증명돼야 한다), R631(측정 경로·정책을 선언하지 않으면 인증하지 않는다 — 그 선언을 사용자가 할 수 있어야 한다). · 검사 ci-esm-core-unit-check, ci-portfolio-vault-e2e · 파일 src/data/portfolio-assumptions.js, scripts/ci-esm-core-unit-check.mjs, scripts/ci-portfolio-vault-e2e.mjs
## P1192 - v56.23 - 완료 컷 행이 컷 이후 previous-close를 실어 P1095와 history-time 계약이 충돌했다 · 원칙 R628 · 교훈 P1095(previous-completed-close 값은 현재 관측 시각을 상속하지 않으며, 완료 컷 행은 컷 이후 관측을 담지 않는다), history-time 계약(스탬프는 관측 시각이 아니라 bar 경계에서 온다), R628 계열(경계를 모르면 값을 0/현재… · 검사 ci-esm-core-unit-check, ci-history-field-time-contract-check · 파일 scripts/ci-esm-core-unit-check.mjs, scripts/ci-history-field-time-contract-check.mjs
## P1191 - v56.22 - TWR/MWR 엔진에 원장을 넣을 입력 경로가 없어 계좌 성과가 영구히 보류됐다 · 원칙 R632, R627, R631 · 교훈 R632(선언 입력에는 writer가 있어야 한다 — 원장), R627 계열(선언된 자격은 도달 가능한 경로가 증명돼야 한다), R631(측정 계약을 통과한 결과만 게시한다 — 원장도 같은 계약). · 검사 ci-esm-core-unit-check, ci-portfolio-vault-e2e · 파일 src/data/portfolio-ledger.js, scripts/ci-esm-core-unit-check.mjs, scripts/ci-portfolio-vault-e2e.mjs, index.html, js/aio-workspace.js, src/ui/pages/portfolio.js
## P1190 - v56.21 - VaR/CVaR 인증이 '검증 부재' 라벨로 영구 보류돼 표본 안정성을 판정할 수 없었다 · 원칙 R630, R628 · 교훈 P1182(선언 없는 인증 금지 — 그 대칭으로 선언된 임계값에는 인증 경로가 있어야 한다), R628 계열(부재를 영구 상태 라벨로 위장하지 않는다). · 검사 ci-esm-core-unit-check · 파일 src/domain/portfolio/backtest.js, scripts/ci-esm-core-unit-check.mjs
## P1189 - v56.21 - FRED 제공자 상태가 어휘 밖 값이라 producer가 refresh 사이클 전체를 죽였다 · 원칙 R631 · 교훈 P1091(status는 OPERATIONS_STATUS, rights/availability는 자기 어휘 — 축을 섞지 않는다), P1085(한 제공자의 실패가 전체 사이클을 죽이지 않게 레인을 분리한다), R631 계열(선언된 어휘 밖의 값을 발행하지 않는다). · 검사 ci-operations-status-check · 파일 scripts/fetch-data.mjs, src/data/contracts/operations.js, scripts/ci-operations-status-check.mjs
## P1188 - v56.20 - 계좌·현금 통화를 선언할 writer가 없었고, TWR/MWR·고정 목표비중 경로가 '차단만' 있었다 · 원칙 R627, R628, R631, R632 · 교훈 R628(부재를 0으로 승격 — 미선언 수익률·통화), R631(측정 경로·분모·RF·표본을 선언하지 않으면 인증하지 않는다 — 원장·규약도 같은 계약), R632(선언 입력에는 writer가 있어야 한다 — 계좌/현금 통화), R627 계열 원리(선언된 자격은 도달… · 검사 ci-esm-core-unit-check, ci-portfolio-vault-e2e · 파일 src/data/portfolio-assumptions.js, scripts/ci-esm-core-unit-check.mjs, scripts/ci-portfolio-vault-e2e.mjs, index.html
## P1187 - v56.19 - 포트폴리오에 통화를 선언할 writer가 없었고 import·전체삭제 경로가 저장 ack를 버렸다 · 원칙 R628, R632, R619 · 교훈 R628(부재를 확인된 값으로 승격 — 통화 추정·무효 선언 통과), R632 신설(선언 입력에는 writer가 있어야 하고, 저장 경로는 durable ack를 버리지 않는다), R619 계열 원리(입력 경로·소유권의 단일 출처). · 검사 ci-esm-core-unit-check, ci-portfolio-vault-e2e · 파일 src/data/runtime-readers.js, src/data/normalize/portfolio.js, src/domain/portfolio/surface.js, index.html, js/aio-workspace.js, scripts/ci-esm-core-unit-check.mjs
## P1186 - v56.18 - native screener state가 두 경로에서 투영돼 같은 상태를 두 번 적용했다 · 원칙 R619, R628, R622 · 교훈 R619(상태 소유자·트리거는 한 곳에 — 두 경로가 같은 projection을 씀), R628(투영을 중복 적용해 부재/최신 판정을 흐리지 않는다), R622 계열 원리(경계는 이름이 아니라 호출 지점 수로 검증한다). · 검사 ci-runtime-contract-check · 파일 js/aio-data.js, scripts/ci-runtime-contract-check.mjs
## P1185 - v56.18 - 스크리너에 리스너 없는 no-op 렌더 hook과 쓰이지 않는 전역을 읽는 죽은 reader가 남아 있었다 · 원칙 R619, R628, R622 · 교훈 R619(정의·경로는 한 곳에 — canonical 경계 옆에 죽은 두 번째 경로), R628(부재를 정상 상태처럼 반환하지 않는다 — 항상 빈 행을 돌려주는 reader), R622 계열 원리(퇴역은 심볼 부재로 검증되어야 한다 — 이름만 남은 hook). · 검사 ci-runtime-contract-check, ci-retirement-contract · 파일 js/aio-data.js, src/data/runtime-readers.js, architecture/route-owners.json, scripts/ci-runtime-contract-check.mjs, index.html
## P1184 - v56.18 - 팩터 품질 라벨이 시각 존재만으로 CURRENT였고 factor-ranks가 timeBasis를 소비하지 않았다 · 원칙 R628, R602, R619 · 교훈 R628(시각 존재를 최신성으로 승격하지 않는다 — 30일 전 관측이 CURRENT), R602(같은 observedAt이 'bar-start'와 '관측시각' 두 정의), R619(신선도 예산의 정의를 한 곳으로 — producer·소비측이 각자 판정). · 검사 ci-data-pipeline-contract-check, ci-research-model-contract-check · 파일 scripts/fetch-data.mjs, scripts/ci-data-pipeline-contract-check.mjs, scripts/ci-research-model-contract-check.mjs
## P1183 - v56.18 - quote identity 잔여(source/sourceKind/valueKind)와 registry 정본이 검증되지 않았다 · 원칙 R619, R628, R602, R629 · 교훈 R619(정본 정의는 한 곳에 — registry가 자기 오류를 검증하지 못했다), R628(부재·파생을 확인된 값으로 승격 — 'unknown'/'provider' 기본값), R602(같은 값이 서로 다른 의미 축), R629(타입·선언 구분이 검증 경계에서 다시… · 검사 ci-market-snapshot-contract-check · 파일 worker/data-plane.js, scripts/ci-market-snapshot-contract-check.mjs
## P1182 - v56.17 - 성과·위험 지표가 측정 계약(범위·RF·표본·시점) 없이 결과를 발행했다 · 원칙 R628, R602, R630, R631 · 교훈 R628(미선언·부재를 확인된 값으로 승격하지 않는다 — RF 상수·무선언 현금 분모·무표본 인증), R602(같은 라벨/수치가 다른 범위를 가림 — sleeve 수치의 account 렌더, 라벨과 실제 정책의 분리), R630 계열 원리(측정 결과에 식별자가 아예… · 검사 ci-esm-core-unit-check · 파일 src/domain/portfolio/risk.js, index.html, scripts/ci-esm-core-unit-check.mjs
## P1181 - v56.16 - 배분 정책·통화·저장 ack 세 경계가 '없는 것을 있는 척'하는 입력을 통과시켰다 · 원칙 R628, R602, R619, R629 · 교훈 R628(결측·실패를 확인된 값/완료로 승격하지 않는다 — 시장가치 폴백이 명시 제외를, persist 실패가 '완료'를, 미선언이 단일 기준을 대신했다), R602(같은 basis 라벨이 다른 정책을 가리킴 — explicit 라벨 아래 시장가치 정규화), R619… · 검사 ci-esm-core-unit-check, ci-portfolio-vault-e2e · 파일 scripts/ci-esm-core-unit-check.mjs, scripts/ci-portfolio-vault-e2e.mjs · 관련 P11
## P1180 - v56.16 - 같은 artifact에서 live mcap만 바꿔도 snapshotId와 점수·순위가 함께 바뀌어 관측과 계산이 한 ID에 묶였다 · 원칙 R24, R630, R619, R628, R602 · 교훈 R630(정체성은 대상의 입력에서 파생 — 중첩 파생 상태와 시계 파생 status가 관측 정체성의 입력이었다), R619(정의는 한 곳에 — live 키 목록이 provider에만 있고 engine은 몰랐다), R628(파생을 관측으로 승격하지 않는다 — readi… · 검사 ci-screener-workbench-contract · 파일 scripts/ci-screener-workbench-contract.mjs
## P1179 - v56.16 - 팩터 시간 계약 필드가 provider/normalizer에서 소실돼 UI가 바 시작을 세션일로 재구성했다 · 원칙 R24, R619, R602, R628 · 교훈 R619(시간 계약의 정의를 한 곳으로 모은다 — 필드가 경계마다 소실), R602(같은 bar-start가 '세션일'과 '관측시각' 두 정의로 소비), R628(파생·부재를 확인된 값으로 승격하지 않는다 — basis 없는 observedAt). · 검사 ci-data-pipeline-contract-check · 파일 scripts/fetch-data.mjs, src/data/providers/screener.js, src/data/normalize/screener.js, src/ui/pages/screener.js, src/data/runtime-readers.js, scripts/ci-data-pipeline-contract-check.mjs
## P1178 - v56.16 - 종목·단위가 맞아도 잘못된 metricId가 published snapshot을 통과했다 · 원칙 R24, R619, R602, R628 · 교훈 R619(quote identity의 정의를 registry 한 곳에 둔다 — validator가 자기 기준을 갖지 못했다), R602(같은 instrumentId가 '정상 metric'과 '임의 metric'을 모두 가리킬 수 있었다), R628(파생 identit… · 검사 ci-market-snapshot-contract-check · 파일 worker/data-plane.js, scripts/ci-market-snapshot-contract-check.mjs
## P1177 - v56.15 - 시세 tick이 ranked snapshot 정체성을 바꿔 보관한 실행을 대체했다 · 원칙 R630, R602, R619, R628 · 교훈 R630(식별자·정체성 해시는 그 대상의 입력에서 파생한다 — 이번에 만든 규칙), R602(같은 rows가 '표시 입력'과 '정체성 입력' 두 정의를 가리켰다), R619(정체성 정의를 한 곳으로 모았다), R628(파생값을 관측값으로 승격하지 않는다 — 시세 ti… · 검사 ci-screener-workbench-contract, ci-screener-auto-refresh-browser-check · 파일 scripts/ci-screener-auto-refresh-browser-check.mjs, src/data/providers/screener.js, scripts/ci-screener-workbench-contract.mjs
## P1176 - v56.14 - 미설정 목표가가 0으로 저장돼 '목표 $0.00 · -100% 잠재수익'으로 표시됐다 · 원칙 R628, R629, R602, R619 · 교훈 R629(미설정 입력을 0으로 직렬화하지 않는다 — 이번에 만든 규칙), R628(결측을 '관측된 0'으로 바꾸지 않는다 — 세 경계에서 재발), R602(같은 '목표가 미설정' 라벨이 두 정의를 가리켰다), R619(목표가의 정의를 한 곳으로 모았다). · 검사 ci-esm-core-unit-check, ci-portfolio-vault-e2e · 파일 js/aio-workspace.js, src/data/runtime-readers.js, src/data/normalize/portfolio.js, src/ui/pages/portfolio.js, src/legacy/compatibility-facade.js, scripts/ci-esm-core-unit-check.mjs · 관련 P11
## P1175 - v56.13 - 통화 없는 합산을 완전한 평가로 표시했다 · 원칙 R628, R602, R619 · 교훈 R628(미확인을 확인으로 승격 — 통화 없는 합산이 complete), R602(단위 판정을 합산 지점 한 곳으로 모았다), R619(합계의 기준 통화를 소비자가 선언하게 했다). · 검사 ci-esm-core-unit-check · 파일 src/data/normalize/portfolio.js, src/domain/portfolio/surface.js, js/aio-workspace.js · 관련 P11
## P1174 - v56.12 - 통화를 잃은 quote가 현재 가격이 됐고, 수익률에는 비교 기준이 없었다 · 원칙 R628, R602, R619 · 교훈 R628(미완전한 것을 완전한 것으로 승격하지 않는다 — 통화 없는 quote가 현재 가격, 이름이 조정 선언), R602(가격/통화/시각이 따로 판정되던 것을 한 계약으로 모았다), R619(비교 기준을 소비자 선언 한 곳으로 모았다). · 검사 ci-screener-workbench-contract · 파일 src/data/providers/screener.js, src/data/providers/quote-contract.js, src/domain/screener/return-contract.js
## P1173 - v56.11 - 파일별 신선함을 입력 묶음의 호환성으로, 선언된 게이트 입력을 실제 선택 규칙으로 읽었다 · 원칙 R628, R602, R619 · 교훈 R628(확인되지 않은 것을 확인된 것으로 승격하지 않는다 — 무조건 합치기, 전역 정상, 실행되지 않는 게이트, 채워지지 않는 캐시), R602(같은 낱말이 두 정의를 가리켰다 — ready/overall/inputs), R619(새 계약 축을 소비자 선언 한 곳에… · 검사 ci-screener-workbench-contract, ci-operations-contract-check, ci-qa-pipeline-contract-check, ci-service-worker-cache-policy-check · 파일 src/data/providers/screener.js, js/aio-kr-data.js, src/data/providers/publication-set.js, _context/gate-baseline-skip-list.json, sw.js
## P1172 - v56.10 - '공식 도메인'이 '이 질문에 답했다'로 승격됐고, 텍스트 claim 하나가 수치 검사를 껐다 · 원칙 R628, R602, R619 · 교훈 R628(미확인·무결속을 확인된 근거로 승격하지 않는다), R602(같은 ready가 '출처 존재'와 '질문 충족' 두 정의를 가리켰다), R619(수치 조건 해제 규칙을 claim 타입 계약 하나로 모았다). · 검사 ci-ai-intelligence-contract-check · 파일 scripts/ci-ai-intelligence-contract-check.mjs
## P1171 - v56.09 - 식별 metadata의 출처가 없는데 이름 추측으로 채울 뻔했고, ETF가 발행자 비율 모델에 들어갈 수 있었다 · 원칙 R628, R619, R602 · 교훈 R628(미확인을 확인으로 승격하지 않는다 — 이름 추측으로 assetType을 채우는 경로를 만들지 않았다), R619(식별 규칙의 단일 정본을 registry로 만들었다), R602(ETF와 보통주가 같은 비율 모델을 가리켰다 — 이제 유형이 적격성을 가른다). · 검사 ci-screener-workbench-contract · 파일 src/domain/market/instrument-registry.js, scripts/ci-screener-workbench-contract.mjs, src/data/providers/screener.js
## P1170 - v56.08 - 일봉 바 시작이 '관측시각'이라는 이름 하나로 발행돼 소비자가 의미를 추측해야 했다 · 원칙 R614, R602, R619 · 교훈 R614(시점·출처 정합 — 계산 시점과 바 시작을 같은 이름으로 발행하지 않는다), R602(전역 factorObservedAt이 '전체 시장'과 '개별 시장' 두 정의를 가리켰다), R619(세션 시각 규칙의 단일 구현을 만들었다 — 이전에는 존재하지 않았다). · 검사 ci-data-pipeline-contract-check · 파일 scripts/fetch-data.mjs, src/domain/market/session-time.js, scripts/ci-data-pipeline-contract-check.mjs, public-data/data.json, src/data/providers/screener.js
## P1169 - v56.07 - SEC 수집이 전부 실패해도 workflow는 성공으로 끝났고, 그 성공이 수집 성공으로 읽혔다 · 원칙 R628, R620, R613 · 교훈 R628(미관측·0건 갱신을 성공으로 승격하지 않는다), R620(선언한 계약을 실제로 호출한다 — coverage/형식 검사는 있었지만 이번 수집 성과는 어디에서도 판정되지 않았다), R613(발행 어휘가 NO_REFRESH_RETAINED 같은 실제 상태를 이름… · 검사 ci-sec-runtime-projection-check · 파일 scripts/fetch-sec-fundamentals.mjs, scripts/ci-sec-runtime-projection-check.mjs
## P1168 - v56.06 - 내용이 같은 생성물이 'drift'로 보고됐고, 기계 실행이 사용자 실행 이력에 쌓였다 · 원칙 R620, R602, R628 · 교훈 R620(선언한 계약을 실제로 검사한다 — 해시 비교가 '내용'이 아니라 '체크아웃 표현'을 검사했다), R602(같은 라벨 runHistory가 기계 실행과 사용자 실행 두 정의를 가리켰다), R628(변경 없음을 변경으로 보고하지 않는다). · 검사 ci-screener-auto-refresh-browser-check · 파일 src/data/orchestrators/screener.js
## P1167 - v56.05 - 일봉 바 시작 시각이 팩터 '관측시각'으로, 식별 metadata 미확인이 침묵으로 표시됐다 · 원칙 R614, R628, R620 · 교훈 R614(시점·출처 정합 — 계산 시점과 관측 시점을 같은 이름으로 표시하지 않는다), R628(미확인·결측을 확인된 결과로 승격하지 않는다), R620(선언한 계약을 소비 경로에서 실제로 호출한다 — 검증기를 정의만 하고 provider에서 호출하지 않았다). · 검사 ci-screener-auto-refresh-browser-check · 파일 src/ui/pages/screener.js, src/data/normalize/screener.js, scripts/ci-screener-auto-refresh-browser-check.mjs
## P1166 - v56.04 - 한 도메인이 0회 실행돼도 30일 SLO는 CERTIFIED였고, 관측 없는 정적 설정은 CURRENT였다 · 원칙 R628, R602, R613, R619 · 교훈 R628(미관측·0회 실행을 PASS/CURRENT로 승격하지 않는다), R602(같은 라벨 'artifact 성공률'이 두 도메인을 가리켰다), R613(발행 어휘가 실제 상태를 이름 짓지 못하면 소비자가 구분할 수 없다), R619(집계가 두 의미를 한 판정으로… · 검사 ci-operations-slo-window-check · 파일 scripts/build-operations-slo-window.mjs, public-data/operations-status.json, scripts/ci-operations-slo-window-check.mjs, scripts/build-operations-status.mjs
## P1165 - v56.03 - 실행 전 '통과' 수치가 선택한 정의가 아니라 파이프라인 기본값이었다 · 원칙 R602, R619, R628 · 교훈 R602(같은 라벨이 두 정의를 가리키면 정의나 라벨을 하나로 만든다), R619(같은 의미의 구현은 하나만 둔다 — 미리보기와 실행이 같은 의미를 서로 다르게 계산했다), R628(결측·부적격을 실제 결과로 승격하지 않는다). · 검사 ci-screener-auto-refresh-browser-check · 파일 src/data/orchestrators/screener.js, src/ui/pages/screener.js, scripts/ci-screener-auto-refresh-browser-check.mjs, scripts/ci-screener-workbench-contract.mjs, scripts/ci-esm-core-unit-check.mjs, scripts/ci-domain-parity-check.mjs
## P1164 - v56.02 - 결측이 '관측된 0'·'관측된 구간'이 되어 위기 문장과 예외를 만들었다: Number(null)===0 클래스 · 원칙 R602, R628, R613, R625 · 교훈 R602(결측을 다른 입력으로 대체 금지), R628(신규), R613(값·시각 정합), R625(픽스처가 검출기를 대신 맞춰주면 검사가 아니다). · 검사 ci-headless-tests · 파일 js/aio-macro-tech.js, js/aio-pages.js, scripts/ci-headless-tests.mjs, scripts/ci-screener-workbench-contract.mjs, scripts/ci-syntax-check.mjs
## P1163 - v56.01 - 버전 계약이 둘로 갈라져 있었다: 게이트는 v56을 허용하고 런타임은 v56.01을 요구했다 · 원칙 R1, R619, R627 · 교훈 R619(같은 의미를 두 곳에 두지 않는다 — 버전 형식의 소유자가 게이트와 런타임으로 갈라져 있었다), R627. · 파일 scripts/bump-version.mjs, scripts/ci-headless-tests.mjs, scripts/ci-version-check.mjs, scripts/generate-workspace-state.mjs, _context/BUG-POSTMORTEM.md
## P1162 - v56 - macro 페이지가 매 마운트마다 ReferenceError로 죽어 있었다: tenY 단축 표기 · 원칙 R352 · 교훈 R352(단일 구현 이전 시 소비측까지 전수 갱신), F-09(의미 단위 단일 소유). · 파일 src/ui/pages/market.js, scripts/ci-user-journey-quality-check.mjs, scripts/ci-syntax-check.mjs
## P1161 - v56 - vertical-slice 마커를 "마운트가 소유한 것"으로 취급해 dispose가 지웠고, 브라우저 게이트 4개가 macro에서 막혔다 · 원칙 R619, R618 · 교훈 R619(같은 의미를 두 곳에 두지 않는다 — 마커 소유자가 마운트와 노드로 갈라져 있었다), R618. · 검사 ci-architecture-browser-check, ci-vertical-slice-browser-check, ci-headless-tests · 파일 scripts/ci-architecture-browser-check.mjs, scripts/ci-vertical-slice-browser-check.mjs, scripts/ci-headless-tests.mjs, scripts/ci-syntax-check.mjs
## P1160 - v56 - 주말마다 시장 스냅샷이 발행 정지됐고, 그걸 막는 게이트가 실제로는 막지 않았다 · 원칙 R627, R606, R613 · 교훈 R627(선언과 실제 강제의 정합), R606(집계/게시 경계), R613(값·시각 정합). · 검사 ci-market-snapshot-contract-check · 파일 public-data/market-snapshot.json, scripts/ci-market-snapshot-contract-check.mjs, scripts/build-market-snapshot.mjs
## P1159 - v56 - wrangler 버전 "통일"이 fast-plane 배포를 실제로 깨뜨렸고, 게이트는 모양만 보고 있었다 · 원칙 R627 · 교훈 R627(선언과 실제 강제의 정합) — 이번엔 게이트가 모양을 검사하고 동작 조건을 검사하지 않았다. · 검사 ci-cloudflare-deployment-contract-check · 파일 scripts/ci-cloudflare-deployment-contract-check.mjs
## P1158 - v56 - 액션 핀이 낡아 Node 20 지원 종료 경고가 났고, 그 핀을 지키는 게이트가 없었다 · 원칙 R627, R618 · 교훈 R627(선언과 강제의 정합), R618(원장 루프). · 파일 .github/dependabot.yml, scripts/ci-operator-secrets-contract-check.mjs
## P1157 - v56 - 실효 상한이 isolate 수에 비례하던 레이트리밋을 Cloudflare 바인딩으로 교체 · 원칙 R627 · 교훈 R627(선언과 실제 강제의 정합) — 이번 사례는 문서가 가리킨 방어 경로 자체가 그 배포 형태에서 존재하지 않았다. · 검사 ci-worker-relay-check, ci-worker-anthropic-check · 파일 cloudflare-worker-proxy.js, worker/wrangler.proxy.toml, scripts/ci-worker-relay-check.mjs, scripts/ci-worker-anthropic-check.mjs, scripts/ci-proxy-continuity-check.mjs, scripts/ci-cloudflare-deployment-contract-check.mjs
## P1156 - v56 - 방어선이 광고와 실제가 달랐던 4곳 + 조용한 결손 1곳 · 원칙 R627, R618 · 교훈 R627(선언과 실제 도달/강제의 정합), R618(원장 루프). · 검사 ci-worker-relay-check, ci-data-plane-contract-check · 파일 worker/data-plane.js, sw.js, scripts/ci-worker-relay-check.mjs, scripts/ci-data-plane-contract-check.mjs, scripts/ci-worker-anthropic-check.mjs, scripts/ci-proxy-continuity-check.mjs
## P1155 - v56 - dead entry·폐기 안내·dead secret·문서 드리프트 4건 · 원칙 R627, R1 · 교훈 R627(선언과 도달 경로의 정합), R1(표면 동기화). · 검사 ci-data-pipeline-contract-check · 파일 js/aio-core.js, scripts/ci-data-pipeline-contract-check.mjs, scripts/ci-operator-secrets-contract-check.mjs, scripts/ci-syntax-check.mjs
## P1154 - v56 - Claude 서버모드 무UI와 저장만 반영하던 제공자 상태 · 원칙 R463 · 교훈 R463(AI readiness는 저장이 아니라 선택된 endpoint를 검증한다). · 검사 ci-ai-chat-reliability-contract-check · 파일 cloudflare-worker-proxy.js, scripts/ci-ai-chat-reliability-contract-check.mjs, scripts/ci-syntax-check.mjs
## P1153 - v56 - 웹 검색 키가 코드·Vault·export에는 있는데 입력 경로가 없었다 · 원칙 R627 · 교훈 R627(선언과 도달 경로의 정합). · 검사 ci-worker-relay-check · 파일 index.html, scripts/ci-syntax-check.mjs, scripts/ci-runtime-contract-check.mjs
## P1152 - v56 - fast data plane이 게시만 되고 소비자도 승격 게이트도 없었다 · 원칙 R503, R627 · 교훈 R503(참조 깊이·최신성·권리 검토를 서로 다른 승격 단계로 보존), R627. · 검사 ci-fast-plane-consumer-gate · 파일 worker/data-plane.js, src/app/bootstrap.js, architecture/worker-endpoints.json, scripts/ci-fast-plane-consumer-gate.mjs, scripts/ci-market-snapshot-contract-check.mjs, scripts/ci-operator-readiness-check.mjs
## P1151 - v56 - FRED·BOK ECOS·KOSIS는 사용자에게 도달 불가였다 · 원칙 R627, R463 · 교훈 R627(선언된 자격증명은 도달 가능한 경로가 증명돼야 한다), R463. · 검사 ci-worker-relay-check · 파일 scripts/ci-worker-relay-check.mjs, scripts/ci-worker-anthropic-check.mjs, scripts/ci-proxy-continuity-check.mjs, scripts/ci-cloudflare-deployment-contract-check.mjs
## P1150 - v55.23 - W00/W02 잔여: 내비게이션 단일 commit + portfolio provider 단일 출처 · 원칙 R352 · 교훈 R352(이중 writer/이중 실행), F-09(의미 단위 단일 소유) — 신규 규칙 승격은 회귀 관찰 후 판단. · 검사 ci-esm-core-unit-check · 파일 scripts/ci-esm-core-unit-check.mjs, scripts/ci-architecture-browser-check.mjs · 관련 P4
## P1149 - v55.23 - W04: 집계 분모 범위와 지식 dossier의 의미 분리 · 원칙 C01, C02, R606 · 교훈 R606(집계 범위와 라벨 정합), F-09(의미 단위 정합성). · 검사 ci-knowledge-sector-domain-depth · 파일 scripts/build-knowledge-domain-dossiers.mjs
## P1148 - v55.23 - W09: SEC 파생값 가용시각과 뉴스 절대시각 · 원칙 R614 · 교훈 R614(시점·출처 정합), F-09. · 검사 ci-data-pipeline-contract-check, ci-esm-core-unit-check · 파일 src/ui/pages/news.js, scripts/ci-data-pipeline-contract-check.mjs, scripts/ci-esm-core-unit-check.mjs, public-data/sec-fundamentals.json
## P1147 - v55.23 - W08: 시장 건강도 표본 coverage와 2s10s leg 정렬 · 원칙 R613, R614 · 교훈 R613(값·시각 정합), R614. · 검사 ci-esm-core-unit-check · 파일 scripts/ci-esm-core-unit-check.mjs, scripts/ci-desktop-continuity-check.mjs
## P1146 - v55.23 - W07: 스크리너 가중·순위·백분위·가격축·월별 그리드 · 원칙 R602, R613 · 교훈 R602(결측을 다른 입력으로 대체 금지), R613. · 검사 ci-esm-core-unit-check, ci-screener-workbench-contract, ci-domain-parity-check
## P1145 - v55.23 - W03: 스냅샷 실측 coverage 검증과 quote 표시 상태 · 원칙 R613, R614 · 교훈 R613(값·단위·시각 정합), R614. · 검사 ci-market-snapshot-contract-check, ci-desktop-continuity-check · 파일 scripts/ci-market-snapshot-contract-check.mjs, scripts/ci-desktop-continuity-check.mjs, scripts/ci-data-pipeline-contract-check.mjs
## P1144 - v55.22 - CI data 게이트 3건: 24/7 BTC 종가축 어긋남 + 권리 미검증 승격 · 원칙 R613, R614 · 교훈 R613(값·시각 정합), R614(게이트 조합 정합). · 검사 ci-history-field-time-contract-check, ci-artifact-semantics-check
## P1143 - v55.21 - 구조 개편 W01/W01-C/W02/W00: 화면 정합성·포트폴리오 상태·내비게이션 단일화 · 원칙 R352 · 교훈 R352(이중 writer), F-09(의미 단위 정합성) — 신규 규칙 승격은 후속 회귀 관찰 후 판단. · 검사 ci-esm-core-unit-check, ci-architecture-contract-check · 파일 src/domain/sentiment/narrative.js, scripts/ci-esm-core-unit-check.mjs · 관련 P1, P4
## P1142 - v55.21 - 데이터 파이프라인 전수 재감사에서 나온 결함 12건 · 원칙 R626, R620 · 검사 ci-version-check, ci-csp-ratchet-check, ci-worker-anthropic-check, ci-runtime-contract-check · 파일 js/aio-kr-data.js, index.html, worker/README.md, src/ui/pages/sentiment.js, sw.js
## P1141 - v55.21 - 리베이스 해소를 규칙과 도구로 고정하고, QA 낭비를 실측했다 · 원칙 R626 · 교훈 R626(신규). · 파일 scripts/resolve-data-manifest-merge.mjs
## P1140 - v55.20 - 리베이스 후 검증에서 드러난 3건 · 원칙 R620, R622 · 교훈 R620(측정면 — 게이트가 플랫폼에 따라 다르게 판정했다), R622(추출은 위치를 보존한다). · 검사 ci-chat-ui-state-browser-check, ci-version-check, ci-release-manifest-contract, ci-workspace-contract-check · 파일 js/aio-workspace.js, index.html
## P1139 - v55.20 - 인과 탐지기가 한국어를 보지 못했고, 픽스처가 그걸 가리고 있었다 · 원칙 R625 · 교훈 R625(신규) — 픽스처가 검출기의 언어를 대신 맞춰주면 그 검사는 아무것도 검사하지 않는다. · 파일 scripts/fetch-data.mjs, _context/CODEX-SECOND-PASS-HANDOFF-2026-07-10.md, _context/doc-freshness-baseline.json
## P1138 - v55.19 - 전역 승자·로드 순서를 기계적으로 검사한다 · 원칙 R280, R622, R624 · 교훈 R622(실행 순서), R624(신규). · 파일 index.html, architecture/runtime-script-order.json, architecture/global-ownership-baseline.json, js/aio-ui.js
## P1137 - v55.18 - 3단계: 라우트 20개가 다섯 곳에 다섯 순서로 있었다 · 원칙 R620, R623 · 교훈 R620(측정면), R623(신규 — 같은 집합을 여러 곳에 손으로 적지 않는다). · 검사 ci-architecture-contract-check, ci-architecture-browser-check, ci-route-soak-check, ci-desktop-continuity-check · 파일 js/aio-core.js, src/app/routes.js, architecture/route-owners.json, architecture/golden-routes.json, scripts/generate-route-registry.mjs
## P1136 - v55.17 - 2단계 완결: 블록 A 이관, 인라인 15,308줄 → 154줄 · 원칙 R622, R619, R620, R280 · 교훈 R620(측정·커버리지), R622(실행 위치 보존). · 검사 ci-runtime-contract-check, ci-architecture-contract-check, ci-chat-resilience-check, ci-professional-data-gap-check · 파일 js/aio-workspace.js, index.html
## P1135 - v55.16 - 추출한 파일을 defer 그룹 *뒤*에 붙여 실행 순서를 뒤집었다 · 원칙 R340, R620, R622, R280 · 교훈 R620(3항), R622(신규 — 추출은 실행 위치를 보존한다). · 검사 ci-architecture-browser-check · 파일 index.html, js/aio-pages.js, js/aio-ui.js, js/aio-macro-tech.js
## P1134 - v55.15 - 추출한 모듈을 프리캐시에 넣을 뻔했다 · 원칙 R621, R620, R340, R345 · 교훈 R620(3항 — 새 파일이 곧 새 무제한 구역), R621(신규). · 파일 js/aio-kr-data.js, index.html, sw.js, js/aio-pages.js
## P1133 - v55.14 - 등록된 새 파일로 추출해 측면 이동을 막았다 · 원칙 R620, R280, R344, R619 · 교훈 R620(3항 — 커버리지와 측면 이동), R619(2항 — 단언 소유자는 코드를 따라간다). · 파일 index.html, js/aio-pages.js, architecture/asset-manifest.json, sw.js, .github/workflows/pages-deploy.yml, architecture/decomposition-hotspots.json · 관련 P797, P798, P799, P801, P802
## P1132 - v55.13 - 블록 F 이관이 잠복 전역 섀도잉을 드러냈다 · 원칙 R619, R620, R280 · 교훈 R619(2항 — 폴백·사본은 조용히 다른 결과를 낸다), R620(3항). · 파일 index.html, js/aio-ui.js
## P1131 - v55.12 - 블록 G 이관에서 게이트 고정 텍스트가 예상의 7.5배였다 · 원칙 R619, R620, R280 · 교훈 R619(2항 — 옮긴 코드의 단언 소유자는 함께 옮긴다), R620(3항). · 검사 ci-ai-intelligence-contract-check, ci-ai-chat-reliability-contract-check · 파일 index.html, js/aio-chat.js
## P1130 - v55.11 - 인라인 셸 코드를 새 파일 없이 기존 등록 파일로 이관했다 · 원칙 R280, R620, R619 · 교훈 R620(3항 — 커버리지를 빠뜨리면 압력은 옆으로 샌다: 새 무제한 구역을 만들지 않는 분해 방식), R619(3항 — 상한이 있는 파일은 순증 0 이하). · 파일 index.html, architecture/asset-manifest.json, sw.js, .github/workflows/pages-deploy.yml, js/aio-ui.js
## P1129 - v55.10 - 중복 선언·죽은 코드·3중으로 어긋난 문서 수치 · 원칙 R619, R620 · 교훈 R619(1항·2항 — 같은 의미의 선언·수치를 두 곳에 두지 않는다), R620(4항 — 측정 대상은 문서에 등록하고, 문서 수치는 생성물에서 파생한다). · 파일 index.html · 관련 P725, P797, P796
## P1128 - v55.09 - OPEX 만기 계산이 두 규칙으로 갈라져 한쪽만 시간대 보정을 받았다 · 원칙 R619 · 교훈 R619(신규, 1항·2항·3항). · 파일 js/aio-data.js, js/aio-core.js
## P1127 - v55.08 - 크기 상한이 벽이 되어 1줄 수정을 막았고, 선언된 수치를 게이트가 읽지 않았다 · 원칙 R450, R620 · 교훈 R620(신규). R450은 유지된다(래칫 원칙은 R450이 이미 요구한 "ratchet-only" 관리와 같은 방향이며, 이번 변경은 그 요구를 실제로 집행한 것이다). · 파일 js/aio-core.js, architecture/decomposition-hotspots.json
## P1126 - v55.07 - HTML 이스케이프가 최대 8벌로 갈라져 있었다 · 원칙 R619 · 교훈 R619(신규). · 파일 js/aio-data.js, js/aio-ui.js, index.html
## P1125 - v55.06 - 문서 신선도 검사가 대부분의 문서를 보지 않았고, 분류 충돌을 숨겼다 · 원칙 R618 · 교훈 R618(4항). · 검사 ci-knowledge-lint-check · 파일 _context/CODEX-SECOND-PASS-HANDOFF-2026-07-10.md, _context/doc-freshness-baseline.json
## P1124 - v55.06 - 2,440개 단언 중 절반이 "왜 있는지"를 말하지 않았다 · 원칙 R618 · 교훈 R618(1항). · 파일 js/aio-tests.js, scripts/ci-assertion-trace-check.mjs, _context/assertion-trace-baseline.json
## P1123 - v55.06 - 원장의 구멍과 OPEN 항목에 재검증 트리거가 없었다 · 원칙 R1, R53, R111, R113, R136, R171, R618 · 교훈 R618(2항·3항). · 파일 scripts/ci-ledger-integrity-check.mjs, _context/rule-gap-manifest.json, _context/open-item-baseline.json
## P1122 - v55.05 - 자동 시장 분석이 사용자에게 영구히 도달할 수 없었다 · 원칙 R613, R617 · 교훈 R613(1항), R617(신규). · 검사 ci-data-pipeline-contract-check
## P1121 - v55.05 - 프롬프트가 일상적인 수치·방향 질문을 "확인 필요"로 되돌렸다 · 원칙 R617 · 교훈 R617(신규). · 검사 ci-ai-intelligence-contract-check
## P1120 - v55.05 - 개인화 지시와 수치 주장이 "차단"이어야 할 이유가 없었다 · 원칙 R617 · 교훈 R617(신규). · 검사 ci-ai-intelligence-contract-check, ci-runtime-contract-check · 파일 src/ai/orchestrator/answer-orchestrator.js, js/aio-tests.js
## P1119 - v55.04 - 헤드라인 전용 뉴스의 인과 근거 0건이 선언되지 않았다 · 원칙 R613, R614 · 교훈 R613(1항), R614(5항). · 검사 ci-data-pipeline-contract-check
## P1118 - v55.04 - 총점과 팩터 배분의 차액이 화면에 없었다 · 원칙 R613, R615 · 교훈 R613(1항), R615. · 검사 ci-artifact-semantics-check, ci-runtime-contract-check, ci-architecture-browser-check
## P1117 - v55.04 - history 대체 표식이 프로듀서에서 버려져 게이트가 영구 면제됐다 · 원칙 R613, R614 · 교훈 R613(1항·2항), R614(7항). · 검사 ci-history-field-time-contract-check
## P1116 - v55.04 - quote 평면이 인용한 산출물에 시세 행이 없었다 · 원칙 R613, R614 · 교훈 R613(1항), R614(2항). · 검사 ci-runtime-contract-check · 파일 js/aio-core.js
## P1115 - v55.03 - 클라이언트가 fetch하는 경로에 발행자가 없었다 · 원칙 R614, R615 · 교훈 R614(6항), R615(3항). · 검사 ci-artifact-semantics-check · 파일 public-data/earnings-calendar.json
## P1114 - v55.03 - 전년동월비 시리즈가 빈 단위를 선언했다 · 원칙 R613, R614, R615 · 교훈 R613(1항), R614(5항·7항), R615. · 검사 ci-runtime-contract-check · 파일 js/aio-data.js
## P1113 - v55.03 - 정규화 버킷이 개별 행의 관측 시각으로 대체될 수 있었다 · 원칙 R613, R614, R615 · 교훈 R613(2항), R614(7항), R615. · 검사 ci-runtime-contract-check · 파일 src/data/providers/screener.js
## P1112 - v55.03 - 캐시 라우팅이 소비자 없는 산출물을 캐시한다고 선언했다 · 원칙 R614, R615 · 교훈 R614(6항), R615. · 검사 ci-service-worker-cache-policy-check · 파일 sw.js
## P1111 - v55.03 - 아무도 읽지 않는 런타임 자산 등록부가 드리프트했다 · 원칙 R615 · 교훈 R615. · 검사 ci-service-worker-cache-policy-check · 파일 sw.js, src/ai/operations/control-plane.js, src/data/contracts/revision.js, src/platform/sanitizer.js
## P1110 - v55.03 - 중첩 산출물 1,372개에 신선도 측정면이 없었다 · 원칙 R614, R615 · 교훈 R614(6항), R615.
## P1109 - v55.03 - 퇴역한 범위의 산출물이 계속 발행되고 참조가 해소되지 않았다 · 원칙 R614, R615 · 교훈 R614(6항), R615. · 검사 ci-artifact-semantics-check
## P1108 - v55.02 - 서술 근거의 legacy 면제가 canonical 0행을 영구 통과시켰다 · 원칙 R613, R614 · 교훈 R613(2항·3항), R614. · 검사 ci-artifact-semantics-check
## P1107 - v55.02 - marketSurveys.checkedAt이 영구 동결된 채 살아있는 이름을 썼다 · 원칙 R613, R614 · 교훈 R613(6항), R614. · 검사 ci-artifact-semantics-check, ci-web-research-contract-check
## P1106 - v55.02 - FRED 시리즈 표에 중복 키가 있어 앞 선언이 죽어 있었다 · 원칙 R614 · 교훈 R614. · 검사 ci-runtime-contract-check · 파일 js/aio-data.js
## P1105 - v55.02 - 히스토리 시계열이 소비자가 읽는 fieldMeta를 버렸다 · 원칙 R614 · 교훈 R614. · 검사 ci-runtime-contract-check · 파일 src/ui/pages/market.js
## P1104 - v55.02 - 관측되지 않은 Worker health가 CURRENT로 발행됐다 · 원칙 R613, R614 · 교훈 R613(6항), R614. · 검사 ci-artifact-semantics-check
## P1103 - v55.02 - 권리 축과 정합성 축의 어휘가 선언되지 않았고, MATCH가 권리를 승격했다 · 원칙 R613, R614, R812 · 교훈 R613(5항), R614, R812. · 검사 ci-artifact-semantics-check · 파일 src/data/contracts/operations.js
## P1102 - v55.02 - earnings-calendar.json이 소비자·계보 정책 없이 생산돼 CI 트랩이었다 · 원칙 R614 · 교훈 R614. · 검사 ci-data-pipeline-contract-check · 파일 index.html
## P1101 - v55.02 - history.json 행 스키마가 비균질하고 최신행이 breadth 5필드를 누락했다 · 원칙 R613, R614 · 교훈 R613(1항), R614. · 검사 ci-history-field-time-contract-check, ci-artifact-semantics-check
## P1100 - v55.02 - F&G 일별 시계열이 같은 날 두 점을 가졌고 값과 출처가 어긋났다 · 원칙 R613, R614 · 교훈 R613(1항·2항), R614. · 검사 ci-artifact-semantics-check
## P1099 - v55.02 - 전환 면제가 만료 없이 영구 공허 통과였다 · 원칙 R614 · 교훈 R614.
## P1098 - v55.02 - 텔레그램 커버리지가 280.5%로 발행됐다 · 원칙 R613, R614 · 교훈 R613(1항), R614. · 검사 ci-artifact-semantics-check · 파일 js/aio-tests.js
## P1097 - v55.02 - newsSourceCount가 피드 수를 출처 수로 발행했다 · 원칙 R614 · 교훈 R614. · 검사 ci-artifact-semantics-check
## P1096 - v55.02 - BEA PCE 월간 core 값이 12개월 문단에서 왔다 · 원칙 R613, R614 · 교훈 R613(1항·2항), R614. · 검사 ci-history-field-time-contract-check
## P1095 - v55.01 - 이전 종가가 현재 관측 시각을 상속해 히스토리 시간축이 한 세션 어긋났다 · 원칙 R613 · 교훈 R613 (신규). · 검사 ci-artifact-semantics-check
## P1094 - v55.01 - 점수 배분이 총점을 재구성할 수 없었다 · 원칙 R613 · 교훈 R613 (신규). · 검사 ci-artifact-semantics-check · 파일 index.html
## P1093 - v55.01 - 서술의 근거가 발행 산출물에 존재하지 않았다 · 원칙 R613 · 교훈 R613 (신규). · 검사 ci-artifact-semantics-check · 파일 js/aio-core.js
## P1092 - v55.01 - 동결된 freshness 판정이 현재 상태로 읽혔다 · 원칙 R613 · 교훈 R613 (신규). · 검사 ci-artifact-semantics-check
## P1091 - v55.01 - statusVocabulary가 실제 status 값과 교집합이 0이었다 · 원칙 R613 · 교훈 R613 (신규). · 검사 ci-artifact-semantics-check
## P1090 - v55.01 - macro 신선도 플래그가 19개 전부 거짓 stale이었다 · 원칙 R613 · 교훈 R613 (신규). · 검사 ci-artifact-semantics-check
## P1089 - v54.99 - 운영자 프로비저닝이 어떤 정본 문서에도 없었다 · 원칙 R612 · 교훈 R612 (신규). · 검사 ci-workspace-contract-check · 파일 _context/OPERATOR-RUNBOOK.md, scripts/ci-operator-secrets-contract-check.mjs, scripts/workspace-state-lib.mjs
## P1088 - v54.99 - 워크플로 job에 실행 상한이 없어 주기 전체가 막힐 수 있었다 · 원칙 R607 · 교훈 R607 (신규). · 검사 ci-qa-pipeline-contract-check
## P1087 - v54.99 - 봇이 디스패치한 CI의 attestation에 소비자가 없어 라이브 배포가 정지했다 · 원칙 R263, R606 · 교훈 R606 (신규). · 검사 ci-qa-pipeline-contract-check · 파일 scripts/ensure-live-convergence.mjs
## P1086 - v54.99 - 서비스워커 폴백이 나이 상한 없이 오래된 시세를 현재 값으로 서빙했다 · 원칙 R608 · 교훈 R608 (신규). · 검사 ci-service-worker-cache-policy-check · 파일 sw.js
## P1085 - v54.99 - 시세 레인 하나의 실패가 데이터 사이클 전체를 중단시켰다 · 원칙 R609 · 교훈 R609 (신규). · 검사 ci-qa-pipeline-contract-check
## P1084 - v54.99 - 에이전트 편집 훅이 Claude 페이로드에서 무력했다 · 원칙 R611 · 교훈 R611 (신규). · 검사 ci-workspace-contract-check · 파일 scripts/agent-hook.mjs
## P1083 - v54.99 - 워치독 실패 요약 스텝이 셸 확장으로 죽어 진단이 유실됐다 · 원칙 R610 · 교훈 R610 (신규). · 검사 ci-qa-pipeline-contract-check · 파일 scripts/report-qa-failures.mjs
## P1082 - v54.98 - 이벤트 레지스트리 등록이 빈-레지스트리 단언 4건을 깨뜨렸다 · 원칙 R605 · 교훈 없음(신규 설계에 맞춘 테스트 갱신). R605 관련.
## P1081 - v54.98 - 정적 DB data-refresh 분리·일정 커버리지 확장·만료 정책 · 원칙 R605 · 교훈 R605 (신규). · 파일 scripts/fetch-earnings-calendar.mjs
## P1080 - v54.98 - 데이터 파이프라인 구조 4건: hy-oas 허용목록·SEC pe/pb·상태 쓰기·정적 시총 서술 · 원칙 R604, R596, R595 · 교훈 R604 (신규, 정적 DB 구성 한정). R596(정본 어휘)·R595(원자성 분리) 관련. · 검사 ci-screener-workbench-contract · 파일 index.html
## P1079 - v54.98 - 생성된 현재 상태가 데이터 refresh 휘발값을 고정해 배포를 재차단했다 · 원칙 R595, R603 · 교훈 R603 (신규). R595와의 충돌 해소를 포함한다. · 검사 ci-workspace-contract-check · 파일 scripts/workspace-state-lib.mjs, public-data/operations-status.json, _context/CURRENT-STATE.md, scripts/ci-workspace-contract-check.mjs
## P1078 - v54.98 - 같은 라벨이 두 정의를 가리키던 수치 표면 6건 · 원칙 R602 · 교훈 R602.
## P1077 - v54.98 - 게이트가 죽은 코드 안 문자열을 사용자 출력 증거로 단언했다 · 원칙 R601 · 교훈 R601. · 파일 src/ui/knowledge/supplied-material-bridge.js, scripts/ci-atlas-contract-check.mjs
## P1076 - v54.98 - 계약 감사가 자기 부작용을 검증해 항상 통과했다 · 원칙 R600 · 교훈 R600. · 파일 index.html, js/aio-core.js
## P1075 - v54.98 - 질문 분류 축이 수치·현재성 가드의 유일한 스위치였다 · 원칙 R599 · 교훈 R599.
## P1074 - v54.98 - 배포를 멈춘 gate 3건, 표시 단위·소유권, 체크아웃 개행 · 원칙 R596, R597 · 교훈 R596, R597. · 검사 ci-screener-auto-refresh-browser-check · 파일 src/data/contracts/source-kind.js
## P1073 - v54.96 - refresh producer contract가 안전한 pre-push 경계를 표현하지 못했다 · 원칙 R595 · 교훈 R595. · 검사 ci-qa-pipeline-contract-check · 파일 scripts/ci-qa-pipeline-contract-check.mjs
## P1072 - v54.96 - 자동 gate PASS가 전수 semantic coverage 완료로 오인될 수 있었다 · 원칙 R594 · 교훈 R594. · 파일 scripts/ci-semantic-review-check.mjs
## P1071 - v54.96 - 운영 실패 issue가 동일 signature 댓글을 무한 누적할 수 있었다 · 원칙 R593 · 교훈 R593. · 검사 ci-workspace-contract-check
## P1070 - v54.96 - browser/headless 실패가 원격에서 원인별로 보존되지 않았다 · 원칙 R589, R594 · 교훈 R589/R594. · 검사 ci-headless-tests
## P1069 - v54.96 - fast plane heartbeat가 무변경 cadence마다 KV write를 소비했다 · 원칙 R592 · 교훈 R592. · 검사 ci-data-plane-contract-check · 파일 scripts/ci-data-plane-contract-check.mjs
## P1068 - v54.96 - AI premise와 company-primary source classification이 자체 라벨을 권한 근거로 사용했다 · 원칙 R590, R591 · 교훈 R590/R591. · 검사 ci-ai-premise-check, ci-ai-intelligence-contract-check
## P1067 - v54.95 - cacheable QA가 실제 의존 파일 변경을 놓치고 parity 실행이 workspace를 변경했다 · 원칙 R589 · 교훈 R589. · 검사 ci-qa-pipeline-contract-check · 파일 public-data/market-snapshot.json
## P1066 - v54.95 - refresh/history 이벤트 타깃과 theme-detail 직접 진입 route 소유권이 분열됐다 · 원칙 R588 · 교훈 R588.
## P1065 - v54.95 - 스크리너 뉴스가 fetch 시각을 기사 관측시각으로 사용했다 · 원칙 R587 · 교훈 R587.
## P1064 - v54.95 - sourceKind 허용 목록 분열과 evidence last-arrival-wins가 권한·revision을 왜곡했다 · 원칙 R587 · 교훈 R587.
## P1063 - v54.95 - 결측 factor가 z=0으로 순위에 참여해 composite와 percentile을 희석했다 · 원칙 R586 · 교훈 R586.
## P1062 - v54.95 - pre-frozen state가 nested mutation을 허용하고 listener 예외가 후속 구독자를 차단했다 · 원칙 R1, R585 · 교훈 A12 미완료 경계, R585. · 검사 ci-esm-core-unit-check · 파일 src/state/store.js, scripts/ci-esm-core-unit-check.mjs, architecture/adr-0002-vite-typescript-and-state-access.md, _context/BUG-POSTMORTEM.md, _context/RULES.md, _context/QA-CHECKLIST.md
## P1061 - v54.89 - legacy chat 가격 evidence가 출처·통화를 과잉 추론했다 · 원칙 R402 · 교훈 R402 및 P1057의 관측·출처·단위 손실 방지와 현재성 승격 금지 계약. · 검사 ci-ai-quote-evidence-check
## P1060 - v54.88 - 정상 가격 evidence fixture가 통화 단위 부재로 차단됐다 · 원칙 R402 · 교훈 R402 및 P851의 lossy field mapping 방지 계약. · 파일 scripts/ci-headless-tests.mjs
## P1057 - v54.85 - 두 채팅 시세 경로가 같은 관측의 근거 정보를 다르게 잃었다 · 원칙 R456 · 교훈 R456 및 관측 시각/수신 시각 분리 계약. · 검사 ci-ai-quote-evidence-check
## P1056 - v54.85 - AI 답변 부가 정보가 본문을 가로로 압축했다 · 교훈 공유 채팅 소비자의 가독성·접근성 및 증거 수준 구분 계약. · 검사 ci-chat-response-layout-browser-check, ci-chat-resilience-check
## P1055 - v54.84 - AI 분석 엔진과 전제 검증이 실제 채팅에서 소비되지 않았다 · 검사 ci-ai-premise-check, ci-ai-chat-analysis-integration-check
## P1054 - v54.84 - AI 숫자의 지표·종목·배율 식별자가 출판 검증에서 사라졌다 · 검사 ci-ai-intelligence-contract-check
## P1053 - v54.84 - AI 검색 후보를 정식 개념 연결로 표시했다 · 검사 ci-ai-intelligence-contract-check
## P1052 - v54.84 - AI 근거 ID와 출처 이름만으로 내용이 검증됐다 · 검사 ci-ai-intelligence-contract-check
## P1051 - v54.84 - AI 취소·대화 보관의 수명주기와 접근성이 불완전했다 · 검사 ci-chat-ui-state-browser-check, ci-chat-resilience-check
## P1050 - v54.84 - AI 스트림 본문에 deadline이 적용되지 않았다 · 검사 ci-worker-anthropic-check, ci-ai-provider-stream-check
## P1049 - v54.84 - Masters 생성 중 부분 쓰기가 최신 보유 파일을 손상했다 · 검사 ci-data-continuity-check
## P1048 - v54.84 - 뉴스 단어 일부와 알 수 없는 관계를 과도하게 해석했다
## P1047 - v54.84 - 교육 원문의 부족을 반복 문장으로 심층 콘텐츠처럼 채웠다
## P1046 - v54.84 - 13F 분할 원본 행에 종목 전체 증감이 반복됐다
## P1045 - v54.84 - 미국 휴장일의 최신 정규장 종가가 오래된 데이터로 차단됐다
## P1044 - v54.83 - 포트폴리오 평가 기준과 결측 손익의 불일치 · 검사 ci-esm-core-unit-check
## P1043 - v54.83 - 작업 범위와 무관한 스킬·hook 반복 실행
## P1042 - v54.82 - 화면 상태와 출처가 실제 근거를 과장했다
## P1041 - v54.82 - 탐색·학습 UI가 실패 및 재렌더에서 사용자 상태를 잃었다
## P1040 - v54.82 - SEC 결측 및 서로 다른 회계기간이 비율로 합성됐다
## P1039 - v54.81 - 변경 없는 canonical 상태를 공개 조회마다 다시 복사했다 · 검사 ci-esm-core-unit-check
## P1038 - v54.81 - 스크리너 준비와 스냅샷 해시가 부팅에서 긴 작업을 만들었다 · 검사 ci-screener-workbench-contract
## P1037 - v54.80 - preload URL이 실행 script와 달라 중복 전송됐다 · 검사 ci-version-check
## P1036 - v54.80 - 스크리너 데이터 기준일이 9px로 렌더됐다 · 검사 ci-accessibility-matrix-check
## P1035 - v54.80 - 페이지 갱신과 관측 집계가 입력 변경 없이 반복됐다 · 검사 ci-esm-core-unit-check, ci-native-decision-evidence-check · 파일 scripts/performance-hunt.mjs
## P1034 - v54.79 - 스크리너 관측 집계가 부팅에서 중간 객체와 날짜 파싱을 반복했다 · 검사 ci-native-decision-evidence-check · 파일 src/data/runtime-readers.js, scripts/ci-native-decision-evidence-check.mjs
## P1033 - v54.76 - 페이지 의미·상태·통화·차트 소유권이 실제 데이터와 달랐다
## P1032 - v54.76 - 브라우저 QA가 route registry·paint 완료·자원 예산을 충분히 반영하지 않았다 · 검사 ci-qa-pipeline-contract-check · 파일 src/app/routes.js
## P1031 - v54.76 - fallback·이벤트·scheduler의 이중 소유권이 지연 응답에서 재실행을 만들었다
## P1030 - v54.76 - 부분·미래·저품질 수집이 published/current 상태로 승격될 수 있었다
## P1029 - v54.76 - Atlas 기업·제품 검색이 레지스트리의 실제 분류 연결을 읽지 않았다
## P1028 - v54.76 - 정상 Telegram 원장이 Atlas 요약에서는 수집 실패로 표시됐다 · 검사 ci-atlas-browser-check
## P1027 - v54.76 - private evidence index 전환 뒤 Atlas 관계 근거 링크가 전부 미해결로 표시됐다 · 검사 ci-knowledge-core-semantic-check, ci-atlas-contract-check, ci-atlas-browser-check
## P1026 - v54.76 - AI 분석·리서치·응답 경계가 결측·혼합 문맥·오류 세부를 과신했다 · 검사 ci-ai-intelligence-contract-check, ci-inference-contract-check, ci-research-model-contract-check, ci-research-flow-contract-check
## P1025 - v54.76 - 도메인 계산기가 잘못된 값·단위·비용 의미를 유효한 금융 결과로 만들 수 있었다 · 검사 ci-domain-parity-check, ci-esm-core-unit-check, ci-screener-workbench-contract, ci-native-decision-evidence-check
## P1024 - v54.76 - 지식 그래프의 탐색 관계와 인과 관계가 섞이고 저장 상태가 외부 변경에 노출됐다 · 검사 ci-knowledge-core-semantic-check, ci-knowledge-learning-state-contract, ci-knowledge-route-bridge-contract, ci-principles-contract-check
## P1023 - v54.76 - 앱 종료 뒤 deferred 작업과 route transition이 상태를 다시 쓸 수 있었다 · 검사 ci-esm-core-unit-check, ci-runtime-contract-check, ci-architecture-contract-check, ci-knowledge-route-bridge-contract
## P1022 - v54.75 - 상태 projection이 결측 숫자와 명시적 초기화를 보존하지 못했다 · 검사 ci-architecture-contract-check
## P1021 - v54.75 - 삭제된 기능과 시험용 기반이 현재 제품 기능처럼 남아 있었다 · 검사 ci-retirement-contract, ci-desktop-continuity-check, ci-knowledge-core-semantic-check, ci-knowledge-ontology-contract
## P1020 - v54.75 - 작은 기반 계약들이 누락값·시간·불변성을 성공 상태로 해석했다 · 검사 ci-ai-intelligence-contract-check, ci-knowledge-core-semantic-check, ci-architecture-contract-check, ci-esm-core-unit-check
## P1019 - v54.75 - 실패한 계산·취소된 요청이 후속 실행의 상태를 오염했다 · 검사 ci-esm-core-unit-check
## P1018 - v54.75 - 서로 다른 통화·관측·출처가 한 스크리너 값으로 합쳐졌다 · 검사 ci-screener-workbench-contract, ci-native-decision-evidence-check, ci-desktop-continuity-check
## P1017 - v54.74 - 화면 조건과 실행 정의가 별개 상태로 누적됐다 · 검사 ci-desktop-continuity-check, ci-screener-auto-refresh-browser-check
## P1016 - v54.74 - 취소·재시도와 저장소 실패가 서로의 상태를 오염했다 · 검사 ci-artifact-cache-check, ci-storage-migration-check
## P1015 - v54.74 - 집합의 80% 충족이 오래된 소수 행까지 유효하게 만들었다 · 검사 ci-research-model-contract-check, ci-esm-core-unit-check
## P1014 - v54.74 - 실행 기능의 내부 존재가 화면 연결·영속 재현을 뜻하지 않았다
## P1013 - v54.74 - 표시 가능한 과거 관측과 계산 가능한 현재 관측의 정책이 충돌했다 · 검사 ci-esm-core-unit-check, ci-screener-workbench-contract, ci-screener-auto-refresh-browser-check
## P1012 - v54.73 - 현재 동작과 분리된 구식 회귀 기대값이 남았다
## P1011 - v54.73 - 계약 PASS가 스크리너의 재현성·시점·결측 의미를 보증하지 못했다 · 원칙 R573
## P1010 - v54.70 - 구조상 연결과 실제 사용자 흐름 사이에 결측·중복·탐색 단절이 남았다 · 원칙 R572 · 검사 ci-desktop-continuity-check, ci-runtime-contract-check · 파일 index.html
## P1009 - v54.69 - 데스크톱 결측값 처리와 문서 참조 연결이 불완전했다 · 검사 ci-desktop-continuity-check
## P1008 - v54.69 - 취소된 채팅과 검색 실패가 후속 답변을 막거나 덮었다 · 검사 ci-chat-resilience-check
## P1007 - v54.69 - 관측 결측·출처·주기와 수집 성공시각이 합성 중 바뀌었다 · 검사 ci-proxy-continuity-check, ci-data-continuity-check
## P1006 - v54.69 - 무료 프록시 요청 식별·회복·설정이 서로 충돌했다 · 검사 ci-proxy-continuity-check
## P1005 - v54.68 - 버전 동기화가 권한 오류 후 같은 버전으로 재개되지 않았다 · 원칙 R1
## P1004 - v54.68 - 관측 품질·사용권·종목·주기가 다른 경로에서 섞였다 · 원칙 R570 · 교훈 R570 — 값·종목·관측 주기·사용 범위의 identity를 producer부터 consumer까지 보존한다. · 검사 ci-research-flow-contract-check
## P1003 - v54.65 - market epoch 브라우저 검사가 screener hydration보다 먼저 판정했다 · 원칙 R569 · 교훈 R569 — 서로 독립적으로 hydrate되는 producer의 readiness를 다른 producer 완료 신호로 대체해서는 안 된다.
## P1002 - v54.65 - 유효한 memo 출처 세부표시와 종료된 BOK 일정이 브라우저 회귀를 만들었다 · 원칙 R559, R568 · 교훈 R559/R568 — 발표가 수신되면 값·관측일·다음 공식 일정이 함께 이동해야 하며 유효한 출처 상세표시를 provenance 결손으로 오판해서는 안 된다.
## P1001 - v54.64 - 자동 데이터 커밋이 생성 상태와 FRED readiness를 누락해 exact-SHA CI를 깨뜨렸다 · 원칙 R563 · 교훈 R563 — 자동 데이터 병합/생성의 마지막 상태는 현재 artifact inventory에서 다시 생성되어야 한다. · 파일 architecture/public-readiness.json
## P1000 - v54.64 - 교육·조건부 금융 질문과 검색 실패가 채팅 전체 차단으로 확대됐다 · 원칙 R460, R456 · 교훈 R460/R456 — 단어 기반 안전 분류나 evidence 결손은 전체 답변 안전 모드가 아니라 실제 행위·해당 주장 범위에서만 작동해야 하며, reference knowledge와 live evidence를 분리해야 한다.
## P999 - v54.63 - SEC runtime projection manifest가 Windows source CRLF digest를 저장했다
## P998 - v54.63 - generated workspace byte inventory가 checkout 줄바꿈에 따라 달라졌다
## P997 - v54.63 - 원격 자동 데이터 병합 뒤 generated workspace state가 병합 전 inventory에 머물렀다 · 파일 _context/CURRENT-STATE.md
## P996 - v54.63 - 자동화된 macro lineage를 과거 manual 단언이 회귀 실패로 오판했다
## P995 - v54.63 - 주간 설문과 같은 날짜 금리차가 자동 refresh 밖의 수동/LKG 경계에 남았다
## P994 - v54.63 - 병렬 full QA가 지식 JSON의 truncate-write 찰나를 읽어 간헐적 EOF로 중단됐다
## P993 - v54.63 - 새 CPI SA companion sink와 이미 발표된 PCE 일정이 lineage/calendar 감사에서 끊겼다
## P992 - v54.63 - AAII 주간 결과가 다음 공식 발표 전인데 UTC 8일 경계에서 stale로 오판됐다
## P991 - v54.63 - 실패·stale Worker 경로와 과대 Masters bootstrap이 공개 준비 상태와 실제 전달 비용을 왜곡했다
## P990 - v54.63 - 결측·극단치·섹터 편향이 있는 횡단면 팩터가 동일한 신뢰도의 종합 순위처럼 보였다
## P989 - v54.63 - CPI 정의·국채 곡선·스크리너 필드 권한이 producer와 browser 사이에서 소실되거나 혼합됐다
## P988 - v54.63 - 헤드라인-only 뉴스가 검증된 기사·감성·AI 인과 근거로 승격됐다
## P987 - v54.63 - 정적 재무 카드와 기본 NVDA 자동 검색이 공시·시세·선택 상태를 한 화면에서 혼합했다
## P986 - v54.62 - lazy native mount 이전 headless 검사가 실제 패널 가시성을 요구해 증거 수준을 혼합했다 · 검사 ci-headless-tests
## P985 - v54.62 - 화면에 숫자는 보였지만 기준일·출처·분류 성격이 함께 전달되지 않았다
## P984 - v54.62 - ticker의 관련 테마 클릭이 숨은 themes DOM 또는 lazy mount 사이에서 소실됐다
## P983 - v54.62 - 실패한 entity artifact와 느슨한 byte-budget 캐시가 후속 요청을 오염시켰다
## P982 - v54.62 - 생성 성공·LKG·readiness가 freshness/source truth를 서로 다르게 해석했다
## P981 - v54.62 - AI 오케스트레이터가 행동 권한을 계획만 하고 provider보다 먼저 집행하지 않았다
## P980 - v54.61 - 운영 알림 임계값과 실제 GitHub 이슈 생성 시점이 달랐다
## P979 - v54.61 - 로컬 operations 재생성이 마지막 유효 Worker 관측을 빈 값으로 덮어썼다
## P978 - v54.61 - 실패한 headless group 하나를 고친 뒤에도 전체 ordered suite를 다시 실행했다
## P977 - v54.61 - native route 선언과 달리 boot가 대부분의 page renderer와 대형 canonical data를 즉시 결합했다
## P976 - v54.60 - 버전 범프가 과거 route-soak PASS를 새 revision의 현재 증거처럼 남겼다 · 원칙 R1
## P975 - v54.60 - 런타임 readiness와 release deep audit가 결합돼 단일 headless 검사가 수십 분 반복됐다
## P974 - v54.59 - 한국어 수량 단위 뒤 ASCII word boundary 때문에 chat history 수량이 redaction되지 않았다
## P973 - v54.59 - data refresh 완료 뒤 mutable main을 다시 checkout해 검증하지 않은 동시 변경을 배포할 수 있었다
## P972 - v54.59 - 강한 연구 철학과 모순된 제품 범위·플랫폼 조합이 architecture 완료 선언을 왜곡했다
## P971 - v54.59 - dirty 작업 트리와 group 단위 재검사 때문에 작은 수정도 전체 QA를 반복했다
## P970 - v54.59 - 과거 boot 측정의 appRevision만 올라가 현재 성능 PASS처럼 보였다
## P969 - v54.59 - 동일 AI prompt가 idempotency 없이 같은 request ID를 공유해 quota를 우회하고 upstream을 중복 호출했다
## P968 - v54.59 - chat history가 기본 저장되고 ESM privacy vault가 동의만으로 평문 JSON을 쓸 수 있었다
## P967 - v54.59 - freshness와 consumer가 reference evidence를 decision use로 다시 승격할 수 있었다
## P966 - v54.59 - 존재하는 CI gate가 full·workflow·watchdog 어느 경로에서도 실행되지 않았다
## P965 - v54.58 - 첫 오류 중단과 독립 장시간 job 때문에 수정마다 전체 검증 비용이 반복됐다 · 파일 architecture/qa-pipeline.json
## P964 - v54.57 - 작업환경의 현재 사실과 자동화 계약이 복제·비검증 표면으로 분산됐다 · 검사 ci-workspace-contract-check, ci-knowledge-lint-check, ci-skill-contract-check
## P963 - v54.55 - Public AI browser gate could select a later background request
## P962 - v54.54 - In-app interaction audit exposed false portfolio P&L and silent theme/detail boundaries
## P961 - v54.50 - Follow-up surface audit exposed hidden overlay semantics and stale/ambiguous research metadata
## P960 - v54.50 - The empty ticker route retained a stale symbol and an unnamed market-code input
## P959 - v54.49 - Page hydration crossed route ownership and the architecture counter misread comparisons
## P958 - v54.48 - Residual audit exposed focus loss, scheduler overlap and mixed-source overstatement · 파일 src/platform/http.js
## P957 - v54.46 - Second-pass audit found shared currentness and cancellation gaps · 원칙 R15, R16, R27, R503, R507 · 교훈 R15/R16 currentness and source truth, R27 lifecycle/route ownership, R503/R507 freshness promotion, and the no-overstatement rule for user-facing dec…
## P956 - v54.45 - Full-route audit exposed missing-data overstatement and chart observer retention · 원칙 R15, R16 · 교훈 R15/R16 numeric and news-surface consistency, the single-owner/lifecycle boundary, and the service-worker shell parity contract. · 검사 ci-architecture-contract-check · 파일 sw.js
## P953 - v54.43 - Complete artifacts still rendered as disconnected textbook cards and cross-page state leaked · 원칙 R508, R509 · 교훈 R508 covered persistence and publication truth but did not require narrative order, destination consumption, page-scoped query cleanup or regulatory… · 검사 ci-three-page-learning-flow-check
## P952 - v54.42 - Three-page rendering was connected but completeness and route state were overstated · 원칙 R508 · 교훈 a connected DOM path was reported as complete without coverage-state semantics, while route and persistence gates checked only the immediate click re…
## P951 - v54.41 - Public, blocked and derived data categories were collapsed into SKIPPED · 원칙 R507, C4 · 교훈 freshness, access rights, computation mode and environment scope were conflated; R507 now requires four distinct states and scope-qualified configura… · 파일 public-data/data.json
## P950 - v54.40 - Detail loading still crossed interaction, meaning and failure boundaries · 원칙 R504, R506 · 교훈 R504 described bounded shards but did not require the narrowest interaction boundary, summary/full semantic separation, a long-session cache cap or n…
## P949 - v54.39 - Three-page lazy loading still transferred canonical monoliths and repeated route requests · 원칙 R500, R504, R505 · 교훈 R500's capability boundary was too coarse to prevent canonical-monolith transfer or repeated requests; R504 and R505 now define the runtime projectio…
## P948 - v54.38 - Three new pages had no end-to-end currentness and learner-flow closure · 원칙 R499, R500, R501, R502 · 교훈 R499, R500, R501 and R502.
## P947 - v54.37 - prompt-caching header was omitted from the public Worker CORS contract · 원칙 R497 · 교훈 R497; browser route certification must cover the complete public request contract, including preflight.
## P946 - v54.37 - SEC report unavailable state omitted its point-in-time boundary · 원칙 R481 · 교훈 R481.
## P945 - v54.37 - fundamentals created a row with no screener factors while CI pinned an obsolete snapshot · 원칙 R498 · 교훈 R498.
## P944 - v54.37 - safety hardening disconnected the public route and converted claim failures into blank chat · 원칙 R497 · 교훈 R497.
## P943 - v54.36 - authored depth and raw identity aggregation were not reflected in repository state
## P942 - v54.35 - refreshable data and generated-reference surfaces could drift from their declared boundaries
## P941 - v54.34 - three knowledge surfaces had incomplete depth or reconciliation disclosure
## P940 - v54.33 - shared current observations were rendered without selected-node scope · 원칙 R496 · 교훈 R496.
## P939 - v54.33 - user-facing knowledge pages exposed forced question prompts · 원칙 R495, R491 · 교훈 R495; historical R491 question-presence behavior is superseded by the user-facing learner-first boundary.
## P938 - v54.25 - Atlas relationship-map patch dropped an existing teaching question · 원칙 R491 · 교훈 R491; browser goldens and the implementation must be checked from the same working tree, especially when a large shared renderer is dirty.
## P937 - v54.25 - timeless neutral-rate value and disconnected company roadmap · 원칙 R494 · 교훈 R494; unobservable estimates and company targets must retain model/date/directness boundaries through every consumer. · 검사 ci-atlas-contract-check
## P936 - v54.24 - SEC fact fallback concept selection retained stale observations · 원칙 R493 · 교훈 R493; SEC fallback concepts must be unioned before newest-observation selection. · 파일 scripts/fetch-sec-fundamentals.mjs
## P935 - v54.23 - Static macro calendar retained passed release dates · 원칙 R492 · 교훈 R492; scheduled dates must be checked against the publisher calendar and advanced when passed.
## P934 - v54.22 - Atlas browser golden matched an unstaged renderer overlay · 원칙 R491 · 교훈 R491; a browser golden and its implementation must be verified from the same committed tree before push.
## P933 - v54.22 - Headless tests raced the asynchronous Telegram artifact load · 원칙 R490 · 교훈 R490; asynchronous generated-artifact consumers require an explicit settled-state barrier before their assertions run. · 파일 public-data/telegram-digest.json
## P932 - v54.22 - Browser gates ran in a CI job without a browser executable · 원칙 R489 · 교훈 R489; browser gates must be scheduled only behind a declared browser-install prerequisite and remain in the deploy dependency graph.
## P931 - v54.22 - Desktop-only gate passed against unstaged scope corrections · 원칙 R488 · 교훈 R488; a declared product-scope gate must be verified from the committed tree and its direct dependency set, not from the working tree alone. · 검사 ci-desktop-scope-check
## P930 - v54.22 - Local version gate passed against unstaged active handoff surfaces · 원칙 R487, R1 · 교훈 R487; R1 validation before commit/push must cover the staged tree whenever required version surfaces also contain unrelated unstaged work.
## P929 - v54.22 - Synthetic route work was incorrectly charged to initial shell FCP · 원칙 R486 · 교훈 R486; independent performance phases must be measured across an actual browser presentation boundary and may not be merged into one misleading metric.
## P928 - v54.22 - Full-route Chromium lifecycle and ownership manifest retained SEC report v2 · 원칙 R483 · 교훈 R483; every independent consumer/golden and declared contract must change atomically with a versioned domain envelope.
## P927 - v54.22 - Runtime W1-04 retained the SEC report v2 golden after PIT v3 migration · 원칙 R483 · 교훈 R483; all independent golden gates must move atomically with a versioned domain contract.
## P926 - v54.22 - HY OAS froze on LKG whenever the general FRED API key was absent · 원칙 R485 · 교훈 R485; available official keyless downloads should close critical single-series gaps while preserving their true access and lineage.
## P925 - v54.22 - Factor-rank golden fixtures lost parity after row-level freshness enforcement · 원칙 R484 · 교훈 R484; factor fixtures must carry the same field-family epochs required from production rows.
## P924 - v54.22 - Retired mobile knowledge personas left a stale 20-scenario golden count · 원칙 R474 · 교훈 R474; mobile personas and acceptance criteria remain out of scope unless the user explicitly reopens them. · 검사 ci-desktop-scope-check
## P923 - v54.22 - SEC report v3 shipped with an independent v2 golden assertion · 원칙 R483 · 교훈 R483; versioned domain contracts and all deliberate golden assertions must change atomically.
## P922 - v54.22 - Source registry was imported online but omitted from the service-worker shell · 원칙 R482 · 교훈 R482; runtime imports and the service-worker application shell must change atomically.
## P921 - v54.22 - Static capability labels hid implemented 13F/risk work and SEC facts were not queryable as-of filing time · 원칙 R481 · 교훈 R481; a professional capability status requires executable evidence and every PIT result must exclude observations unavailable at the requested cut. · 검사 ci-professional-data-gap-check
## P920 - v54.21 - Unregistered source limits and sparse/null history could present incomplete data as current breadth · 원칙 R480 · 교훈 R480; every changing or hardcoded category needs a daily-audited origin/limit contract, and sparse or missing observations must fail closed. · 검사 ci-source-registry-contract-check
## P919 - v54.20 - Quant screener mixed live, factor, filing, and news epochs under one row timestamp · 원칙 R479 · 교훈 R479; quant rows and rankings must preserve separate source epochs, request current quotes for rendered symbols, and fail closed when input coverage…
## P918 - v54.19 - Page fields could report different observation times and direction bases as one current market · 원칙 R478 · 교훈 R478; every market-sensitive field must preserve observation lineage, use a compatible direction basis, and fail closed across mixed revisions.
## P917 - v54.18 - Static reconciliation could certify stale or inconsistent cross-page market state · 원칙 R477 · 교훈 R477; reconciliation and market-sensitive pages must derive status from current evidence and one shared revision/cut.
## P916 - v54.17 - Mobile acceptance scope and version notation drifted across active gates · 원칙 R474, R475 · 교훈 R474 and R475; future acceptance must follow the declared product scope and release identifiers must be canonical and strictly increasing. · 검사 ci-desktop-scope-check · 파일 scripts/bump-version.mjs
## P915 - v54.16 - Missing transaction cost was silently treated as zero in the Outcome Ledger · 원칙 R471 · 교훈 R471; screener research outcomes must be evidence-bound and fail closed when costs/liquidity are not modeled. · 검사 ci-screener-workbench-contract
## P914 - v54.13 - New screener validation artifact was absent from lineage policy registry · 원칙 R338 · 교훈 R338; tracked public-data artifacts require explicit policy, timestamp selector and commit/source evidence. · 파일 public-data/screener-validation-gate.json
## P913 - v54.12 - Architecture browser timer gate raced a boot-delayed alert timer · 교훈 Browser lifecycle evidence must be stable against known boot-delayed timers before classifying route resource growth.
## P912 - v54.12 - Screener rebuild design had no executable contract boundary · 원칙 R471 · 교훈 R471; research-relative ranking and currentness/rights boundaries must be explicit at the screener lifecycle boundary. · 파일 public-data/screener-validation-gate.json
## P911 - v54.7 - Generated knowledge reference artifacts initially lacked explicit currentness metadata · 원칙 R470 · 교훈 R470; currentness must be first-class and machine-checkable.
## P910 - v54.6 - Structural knowledge drafts were still too easy to mistake for the requested stock/economics/technology encyclopedia · 원칙 R467, R469 · 교훈 R467 — a structured draft boundary is necessary but insufficient when the product mission and full content corpus are not separately gated.
## P909 - v54.6 - Knowledge artifacts could drift from runtime shape and overstate draft completeness · 원칙 R464, R468 · 교훈 R464~R468.
## P908 - v54.5 - Worker requests could be certified by an unrelated personal key and transient health latency was over-cached · 원칙 R390, R463 · 교훈 R390 — chat readiness는 실제 선택 endpoint의 인증·연결 상태를 명시적으로 검증해야 하며 다른 credential의 존재로 대체할 수 없다. · 파일 scripts/ci-ai-chat-reliability-contract-check.mjs
## P907 - v54.4 - Partial Telegram collection was rejected while total failure was accepted · 원칙 R455, R462 · 교훈 R455 — 정상 unavailable/partial 상태는 명시적으로 모델링하고 과거 값이나 허위 완전 성공으로 승격하지 않아야 한다. · 파일 scripts/ci-six-doc-coverage-check.mjs, scripts/ci-atlas-contract-check.mjs
## P906 - v54.4 - Research outage erased otherwise answerable analysis across both chat surfaces · 원칙 R460, R461 · 교훈 R460 — 근거 부족은 답변 전체 안전 모드가 아니라 해당 주장 limitation으로 전달해야 한다. · 파일 scripts/ci-ai-intelligence-contract-check.mjs, scripts/ci-runtime-contract-check.mjs, js/aio-tests.js
## P905 - v54.4 - Residual keyword safety rules still blocked answerable finance education · 원칙 R456, R460 · 교훈 R456 — QuestionPlan 밖의 병렬 안전 분류기는 같은 질문을 다른 의미로 해석할 수 있다. · 파일 src/ai/policy/conduct.js, js/aio-tests.js
## P904 - v54.4 - Durable Object location hint was treated as a provider-region guarantee · 원칙 R458, R459 · 교훈 R458 — readiness는 binding/config 존재가 아니라 실제 consumer 경계 실행으로 증명해야 한다.
## P903 - v54.3 - Repository AI Worker and deployed public proxy had no release path · 원칙 R456, R458 · 교훈 R456 — 실행 계약은 consumer까지 연결되어야 하며, 저장소에 존재하지만 배포되지 않은 Worker는 AI 채팅 경로로 인증할 수 없다.
## P902 - v54.2 - Scheduled Telegram refresh repeatedly invalidated the Atlas release contract · 원칙 R455, R457 · 교훈 R455 — 서로 참조하는 요약 인덱스와 원본 artifact는 같은 retained count·collection status를 가져야 한다. · 파일 public-data/atlas/index.json
## P901 - v54.2 - AI chat composed incompatible classifiers, evidence contracts, and UI fallbacks · 원칙 R219, R453, R456 · 교훈 R219/R453 및 P898 — producer/consumer·UI·safety가 같은 실행 계약을 사용해야 하며, 현재성 주장은 질의에 선택된 근거와 직접 결합되어야 한다.
## P900 - v54.1 - Deployment gates rejected an explicit news-unavailable snapshot · 원칙 R239, R391, R455 · 교훈 R239/R391 — refresh failures must remain explicit and deploy gates must distinguish unavailable evidence from missing contracts. · 파일 public-data/data.json
## P899 - v54.0 - Service-worker takeover fixture contradicted the guarded reload contract · 원칙 R443, R454 · 교훈 R443/P875 — release fixtures must exercise the current runtime contract and must not turn an expected navigation into a false failure.
## P898 - v54.0 - AI Research producer and consumer used incompatible evidence contracts · 원칙 R219, R444, R3, R453 · 교훈 R219/R444 plus R3 — producer/consumer interoperability and capability claims require executable proof, and required-current answers must fail closed…
## P897 - v53.99 - Count-based knowledge contracts certified disconnected graphs and unresolved evidence · 원칙 R219, R431, R451, R452 · 교훈 R219/R431/R451 — counts and field presence cannot certify semantic topology, runtime resolvability, or graceful degradation.
## P896 - v53.98 - Required-field coverage was mistaken for encyclopedia-grade depth · 원칙 R431, R434, R438, R451 · 교훈 R431/R434/R438; required-field presence and artifact counts cannot stand in for semantic depth or user comprehension.
## P895 - v53.96 - Current-code remediation handoff contracts were implemented as fail-closed gates · 원칙 R1, R3, R26, R27 · 교훈 R1/R3/R26/R27 plus the handoff CR-QA/BASE/DATA/AI/WORKER/ARCH/TIME/FUND/MODEL/CSP/DECOMP/OPS acceptance contracts.
## P894 - v53.96 - Codex loaded stale monolithic skills outside the canonical contract gate · 원칙 R236, R237 · 교훈 R236/R237; assistant-specific skill roots must not become independent instruction sources, and the gate must validate the surface the active agent ac… · 검사 ci-skill-contract-check, ci-workflow-compaction-check · 파일 scripts/sync-agent-skills.mjs
## P893 - v53.95 - Full-route audit closed runtime contract, provenance, and visual grouping gaps · 원칙 R1, R21, R26, R27 · 교훈 R1/R21/R26/R27; public data readiness, source provenance, shell assets, and release metadata must be structurally connected rather than inferred from… · 파일 src/domain/screener/setup-profile.js
## P892 - v53.89 - Structural reference gates missed learner hierarchy and visible Masters runtime failures · 원칙 R307, R352, R438 · 교훈 R307/R352/R438; UI의 숫자는 유한해야 하고 하나의 파이프라인이 실제 artifact를 소유해야 하며 학습 표면은 큰 개념에서 작은 개념으로 점진 공개되어야 한다.
## P891 - v53.88 - Market Principles and AI Atlas were exposed as learner surfaces instead of research inventories · 원칙 R430, R431, R434 · 교훈 R430/R431/R434; functional learning surfaces must expose measurable user-facing explanations and source boundaries, and structural artifact counts ca…
## P890 - v53.87 - Scion latest-filing availability was made explicit · 원칙 R431, R434 · 교훈 R431/R434; a stale reference must distinguish stale data from a verified absence of a newer filing and must not be silently treated as current.
## P889 - v53.86 - weekend market-closed grace prevented false live-data freshness failure · 원칙 R21, R435 · 교훈 R21/R435; freshness must reflect the declared observation/session boundary and reference overlays must retain explicit provenance.
## P888 - v53.85 - six-document reference layer and currentness boundaries closed · 원칙 R431, R432, R434 · 교훈 R431/R432/R434; structural/reference coverage must not be presented as verified current facts.
## P887 - v53.83 - Atlas connected 19 domain guides to the taxonomy renderer · 원칙 R431, R434 · 교훈 R431/R434; aggregate domain presence must not be mistaken for per-domain explanatory coverage. · 파일 public-data/atlas/domain-guides.json
## P886 - v53.83 - Masters security-master normalization became an explicit fail-closed artifact · 원칙 R432 · 교훈 R432; raw filing rows are not a verified security master or sector classification. · 파일 public-data/masters/security-master.json
## P885 - v53.83 - Foundations 48-module authored reference layer was connected · 원칙 R431, R434 · 교훈 R431/R434; a module count alone cannot prove usable lesson content. · 파일 public-data/atlas/foundation-lessons.json
## P884 - v53.83 - Principles A~O chapter layer and full node lesson coverage were connected · 원칙 R431, R434 · 교훈 R431/R434; aggregate graph coverage must not hide missing chapter framing or uncovered nodes.
## P883 - v53.82 - Principles graph reached the 60-node MVP floor with new application and adjacent-technology loops · 원칙 R431 · 교훈 R431; aggregate graph counts must reflect per-node explanations and explicit failure/verification boundaries.
## P882 - v53.82 - Atlas P1/P2 evidence inventory expanded without promoting current claims · 원칙 R431, R433 · 교훈 R431/R433; structural coverage and official reference links must remain distinct from reviewed current claims, production state, or investment conclu…
## P882 - v53.82 - knowledge generators used host-locale alias ordering · 교훈 generated artifact ordering must be deterministic across supported operating systems and Node runtimes. · 파일 src/domain/knowledge/order.js, scripts/build-knowledge-concept-manifest.mjs, _context/BUG-POSTMORTEM.md, scripts/ci-knowledge-generated-parity-check.mjs
## P881 - v53.81 - Atlas player/product references expanded without promoting current claims · 원칙 R432 · 교훈 R432 publication and normalization boundaries; structural reference data must not be rendered as current production, shipment, yield, valuation, or t… · 검사 ci-atlas-contract-check
## P881 - v53.81 - QA runner behavior fixture depended on a user-owned artifact directory · 교훈 executable QA fixtures must not depend on user-output ACLs or mutate shared repository inputs when an immutable fixture can prove the same contract. · 파일 scripts/ci-qa-runner-behavior-check.mjs, _context/BUG-POSTMORTEM.md, scripts/qa-runner.mjs
## P880 - v53.80 - the Principles catalog stopped at six learning paths despite the UX target of eight · 원칙 R431 · 교훈 R431 content-unit coverage; aggregate node/lesson counts must not hide missing navigation paths.
## P880 - v53.80 - portfolio backtest extraction crossed the domain/app boundary · 교훈 domain modules are pure computation and may not own browser-global integration. · 파일 src/domain/portfolio/backtest.js, src/app/bootstrap.js, _context/BUG-POSTMORTEM.md, scripts/qa-runner.mjs, scripts/ci-runtime-contract-check.mjs, scripts/ci-esm-core-unit-check.mjs
## P879 - v53.80 - retirement manifest omitted the three newly connected learning routes · 교훈 route retirement reconciliation; a manifest must agree with the code-derived route ownership ledger. · 검사 ci-retirement-contract · 파일 architecture/route-owners.json, public-data/operations-status.json
## P879 - v53.80 - published-snapshot boundary, official calendar rollover, and BOK carry key · 교훈 fail-closed evidence, official-source time-series, shared-field naming, and sequential browser-gate policies.
## P878 - v53.80 - release manifests lagged the application revision after the content expansion · 원칙 R1 · 교훈 R1; every release artifact that participates in the release tuple must identify the same application revision. · 파일 architecture/asset-manifest.json, architecture/release-manifest.json, architecture/visual-state-matrix.json, architecture/operations-slo.json, architecture/public-readiness.json, public-data/operations-status.json
## P877 - v53.80 - expanded reference inventory without silently promoting unsupported current claims · 원칙 R431, R432 · 교훈 R431; aggregate schema coverage was not enough to prove content-unit coverage or normalization boundary visibility.
## P876 - v53.79 - structural coverage was being mistaken for full source-document implementation · 원칙 R430 · 교훈 R430; a reference surface must not imply full publication when only the schema or inventory is connected. · 검사 ci-six-doc-coverage-check, ci-atlas-contract-check, ci-principles-contract-check
## P875 - v53.78 - midpoint QA exposed stale 13F wiring, noop views, and research-surface gaps · 원칙 R1, R26, R307 · 교훈 R1/R26/R307 and the midpoint QA gates QA-MF1~3, QA-MP1~3, QA-AT1~2; reference data must not look current when it is stale, and controls must not pret…
## P875 - v53.69 - public 24-hour evidence lane, macro chart ownership, and quote-basis continuity · 원칙 R1, R3 · 교훈 R1/R3 and the shared-cut, single-owner, fail-closed freshness principles — a visible surface cannot silently use an older window or an unlabelled bas…
## P874 - v53.68 - operations status promoted durable snapshot success to scheduled AI success · 원칙 R429 · 교훈 R429; operational readiness must reflect the producer capability actually being claimed. · 검사 ci-operations-status-check
## P873 - v53.68 - refresh commits could publish a newer snapshot with an older release manifest · 원칙 R421, R428 · 교훈 R421/R428; data and release revisions form one atomic publish tuple.
## P872 - v53.68 - Yahoo REGULAR provider hints misclassified completed closes across the weekend · 원칙 R423, R427 · 교훈 R423/R427; completed daily values must retain a typed session and never be promoted or discarded based on a stale provider hint alone.
## P871 - v53.67 - decision headers were not structurally mounted for every route · 원칙 R425 · 교훈 R425 and H3-H — every visible route decision surface must have a discoverable, evidence-labelled header before detail content.
## P870 - v53.66 - rolling Telegram research payload was eligible to masquerade as current news · 원칙 R424 · 교훈 R424; current-sensitive surfaces must share one fresh completed market cut and must not promote rolling research data as current. · 검사 ci-data-pipeline-contract · 파일 architecture/route-owners.json
## P869 - v53.65 - pages and official macro releases used different current-market cuts · 원칙 R424, R279 · 교훈 R424/R279 — current-market pages must share one authoritative cut and completed releases must reconcile both schedule and observation.
## P868 - v53.65 - daily history mixed completed US closes with live Korea and continuous-market points · 원칙 R423 · 교훈 R423 — a daily series row cannot promote an in-session point as a completed close.
## P867 - v53.65 - FRED LKG values suppressed the saved personal-key bridge and appeared freshly fetched · 원칙 R422 · 교훈 R422 — LKG presence cannot suppress a configured primary provider or masquerade as a current success.
## P866 - v53.64 - data refresh advanced the snapshot without release-manifest promotion · 원칙 R418, R419 · 교훈 R418/R419 — runtime operations and release manifests must share one data/app/worker revision tuple. · 검사 ci-operations-contract-check · 파일 architecture/asset-manifest.json, architecture/release-manifest.json
## P865 - v53.64 - FOMC calendar remained on a completed meeting · 원칙 R279, R77 · 교훈 R279/R77 — official release calendars must not surface a completed event as the next release.
## P864 - v53.64 - release architecture manifests lagged the R1 bump · 원칙 R1, R414 · 교훈 R1/R414 — every release SSOT must identify the same application and worker revision before deployment. · 파일 scripts/bump-version.mjs, architecture/asset-manifest.json
## P863 - v53.64 - deployed Worker endpoints were treated as unconfigured · 원칙 R400, R408 · 교훈 R400/R408-style operations claims must distinguish a reachable endpoint from authenticated, rights-cleared, soaked, or AI-capable service readiness. · 파일 architecture/worker-endpoints.json
## P862 - v53.64 - partial portfolio holdings were summed as known zeroes · 교훈 unknown portfolio evidence must remain unknown rather than becoming zero.
## P861 - v53.64 - undated/future news could satisfy freshness windows · 교훈 current narrative scores require observable event time.
## P860 - v53.64 - reference/snapshot values could reach native Trading Score inputs · 교훈 decision surfaces must never promote reference or snapshot evidence to current trading inputs. · 검사 ci-native-decision-evidence-check
## P859 - v53.64 - themes performance bars still had a deferred legacy writer · 원칙 R413 · 교훈 R413 — a visible chart/performance surface must have one scoped writer and an explicit missing-evidence state.
## P858 - v53.62 - boot critical-path ownership and measured SLO closure · 검사 ci-boot-interaction-check
## P857 - v53.60 - public readiness가 부트 성능 차단 상태를 반영하지 않음
## P856 - v53.59 - release manifest가 published market snapshot 리비전과 분리
## P855 - v53.59 - AI quota 배지가 실제 AI route readiness를 과장 · 원칙 R408 · 교훈 R408. quota는 capability가 아니며 route readiness가 확인된 경우에만 사용 가능 상태를 표시한다.
## P854 - v53.59 - 실패 안전 점수가 보조 UI에 null로 노출
## P853 - v53.59 - 누적 quote 배열이 서로 다른 생산자 리비전을 한 화면에 혼합 · 원칙 R407 · 교훈 R407. 동일 지표의 가격·변화·전일 기준·관측시각은 단일 producer revision에서만 함께 렌더링한다.
## P852 - v53.58 - unified chat and legacy evidence paths could bypass the typed research/session boundary · 원칙 R395, R396, R401, R402 · 교훈 R395/R396/R401/R402; current or causal claims must not bypass ResearchDecision/Plan, MarketSessionEvidence, or typed source evidence, and data lineag…
## P851 - v53.57 - chat quote evidence was not normalized to the typed claim contract · 원칙 R396, R402 · 교훈 R396/R402; current numeric claims remain typed and evidence-bound, but valid chat quote rows must reach the validator in the same schema.
## P850 - v53.56 - Web Research and market-session readiness were conflated with provider/data presence · 원칙 R401 · 교훈 R401; current/causal claims require the decision's source floors and runtime capability, while closed/delayed data must remain explicitly bounded.
## P849 - v53.55 - domain analysis, benchmark, and operations contracts lacked executable boundaries · 교훈 no domain conclusion or model-quality claim may be emitted without supplied evidence and pinned evaluation inputs. · 검사 ci-ai-intelligence-contract-check · 파일 scripts/ci-ai-intelligence-contract-check.mjs
## P848 - v53.55 - AI chat intelligence path bypassed typed planning and research ranking was presented as confirmation · 교훈 current-sensitive AI output must be evidence-bound and a research-relative ranking must never be promoted into a verified recommendation. · 검사 ci-ai-intelligence-contract-check · 파일 scripts/ci-ai-intelligence-contract-check.mjs
## P847 - v53.54 - server market analysis trusted untyped semantic metadata and source lineage was incomplete · 교훈 current-sensitive automated prose must be evidence-bound; source tier, content depth, event time, and artifact revision must be explicit before downs…
## P846 - v53.54 - deferred core compatibility exports shadowed Claude key save and route functions · 원칙 R389, R390 · 교훈 R389 credential persistence must be readback-proven; R390 route readiness must not confuse an available personal key with a missing shared Worker rou… · 파일 js/aio-core.js
## P845 - v53.53 - early compatibility-facade navigation could read lexical prevPage before initialization · 원칙 R392 · 교훈 R392 requires legacy compatibility entrypoints to remain safe during module/classic-script initialization races.
## P844 - v53.52 - AI credential persistence, route readiness, and control-plane states were optimistic or conflated · 원칙 R389, R390, R391 · 교훈 R389 requires one credential registry with write/readback proof and no optimistic/plaintext fallback; R390 requires explicit AI route readiness/error…
## P843 - v53.51 - route soak, operational posture, and public readiness lacked executable repository gates · 원칙 R386, R387 · 교훈 R386 requires repeated route/resource behavior to be a blocking executable gate; R387 requires operational/public claims to be revisioned, source-lab…
## P842 - v53.51 - Guide copy and capability claims lacked one executable content boundary · 원칙 R388 · 교훈 R388 requires capability claims to be manifest-backed and to fail closed when wording exceeds the available evidence or implementation.
## P841 - v53.50 - ten planned page slices lacked one executable route/data/state boundary · 원칙 R385 · 교훈 R385 requires each vertical slice to have one lifecycle/data/renderer/chart/narrative acceptance contract and an executable route boundary. · 파일 src/app/vertical-slices.js
## P840 - v53.49 - stale SEC facts, entity-free ticker actions, and unversioned Vault ciphertext needed explicit boundaries · 원칙 R381, R383, R384 · 교훈 R381 evidence purpose/freshness separation, R383 action narratives require entity evidence, and R384 versioned KDF migration must preserve legacy dec…
## P839 - v53.48 - route transitions and chart/key resources could outlive their owning surface · 원칙 R382 · 교훈 R382 requires route-owned async/chart resources to stop at scope disposal and forbids automatic plaintext API-key persistence outside the encrypted V…
## P838 - v53.47 - reference evidence could enter Trading Score through mixed allowedUse paths · 원칙 R381 · 교훈 R381 requires decision models to consume only normalized, fresh decision evidence and to preserve reference values outside the decision path.
## P837 - v53.46 - deploy smoke treated a freshly deployed empty KV as a Worker failure · 원칙 R380 · 교훈 R380 deploy smoke must distinguish unavailable initialization from malformed or partial runtime evidence.
## P836 - v53.45 - SEC refresh repeatedly retried failures and starved untried candidates · 원칙 R379 · 교훈 R379 data refresh must rotate eligible candidates and preserve unavailable states instead of fabricating values.
## P835 - v53.63 - portfolio allocation chart still bypassed native holdings state · 원칙 R413 · 교훈 R413; chart promotion must use normalized evidence and a single fenced writer.
## P835 - v53.44 - supplied market materials needed reusable chart, behavior, and communication protocols · 원칙 R26, R219 · 교훈 R26 knowledge feedback, R219 semantic review, and the current-evidence/reference separation contract.
## P834 - v53.63 - ticker chart still bypassed native entity state · 원칙 R413 · 교훈 R413; chart ownership requires one scoped registry, source-labelled evidence, and a legacy fence.
## P834 - v53.43 - supplied AI infrastructure materials needed a durable framework without contaminating live evidence · 원칙 R26, R135, R219 · 교훈 R26 knowledge feedback, R135 memo freshness, R219 semantic review, and the current-evidence/reference separation contract.
## P833 - v53.63 - native runtime data boundary and chart ownership drift · 원칙 R352, R361 · 교훈 R352/R361 — ownership must be derived from the actual producer/provider graph, and a legacy writer must be fenced before a native dimension is record… · 검사 ci-architecture-contract · 파일 src/data/runtime-readers.js
## P833 - v53.42 - fast quote deployment required an R2 subscription although KV is sufficient for the current snapshot path · 원칙 R2
## P832 - v53.41 - fundamental page had only a summary line while the official SEC report boundary remained implicit · 원칙 R352, R306 · 교훈 R352 single executable owner and R306 typed provenance for official regulator evidence.
## P831 - v53.40 - portfolio summary/allocation had no single deterministic owner after Vault/table cutover · 원칙 R352, R357 · 교훈 R352 single executable owner and R357 bounded native surface with an explicit legacy writer fence. · 파일 src/ui/pages/portfolio.js, index.html · 관련 P830
## P795 - v53.30 - bounded theme-detail benchmark native surface · 원칙 R367, R366 · 교훈 R367 / R366 — benchmark narrative must use normalized canonical evidence, fail closed when either side is missing, and fence the exact legacy section…
## P794 - v53.29 - bounded theme-detail subtheme-gap native surface · 원칙 R366, R365 · 교훈 R366 / R365 — subtheme-gap narrative must use normalized canonical evidence, fail closed when coverage is missing, and fence the exact legacy section…
## P793 - v53.22 - bounded theme-detail breadth-health native surface · 원칙 R365, R364 · 교훈 R365 / R364 — breadth-health narrative must use normalized canonical evidence, fail closed when coverage is missing, and fence the exact legacy secti…
## P792 - v53.27 - bounded theme-detail performance-spread native surface · 원칙 R364, R363 · 교훈 R364 / R363 — ranking narrative must use observed canonical evidence, fail closed with insufficient coverage, and fence the exact legacy section befo…
## P791 - v55.10 - bounded theme-detail temperature narrative native surface · 원칙 R363, R362 · 교훈 R363 / R362 — dynamic narrative must derive from normalized canonical input, fail closed when missing, and fence the exact legacy section before nati…
## P790 - v53.25 - bounded theme-detail detailed-leader native surface · 원칙 R362, R361 · 교훈 R362 / R361 — a transferred leader surface needs one native writer, explicit normalized quote evidence, and a legacy writer fence before native owner…
## P789 - v53.24 - bounded theme-detail composition/breadth native surface · 원칙 R361, R360 · 교훈 R361 / R360 — a derived composition cutover must use an explicit event/child boundary, fail closed when quote coverage is insufficient, and fence the…
## P788 - v58.99 - bounded theme-detail native summary and isolated legacy detail body · 원칙 R352, R359, R360 · 교훈 R352 single execution ownership, R359 bounded primary-surface discipline, and R360 derived theme-detail event/child boundary.
## P787 - v53.22 - home aggregate score/decision summary가 signal presentation과 별도 native writer 경계를 갖지 못했다 · 원칙 R352, R358, R359 · 교훈 R352 단일 실행 소유권·renderer ownership 회계, R358 canonical presentation/fence, 신규 R359 home bounded aggregate fence. · 파일 js/aio-data.js
## P786 - v53.21 - signal 핵심 판정 hero가 canonical Trading Score와 별도 legacy writer 경계를 갖지 못했다 · 원칙 R352, R357 · 교훈 R352 단일 실행 소유권·실측 renderer ownership 원칙 및 R357 native bounded-surface writer fence 원칙. · 파일 index.html, src/domain/signal/trading-score.js
## P785 - v53.20 - 기술 페이지 시장 건강도 1차 표면이 native state/renderer와 레거시 writer 경계를 갖지 못했다 · 원칙 R352, R357 · 교훈 R352 단일 실행 소유권·실측 renderer ownership 원칙과 R357 native bounded-surface writer fence 원칙. · 파일 src/ui/pages/analysis.js, index.html, js/aio-core.js, src/domain/market/health.js, scripts/ci-esm-core-unit-check.mjs
## P784 - v53.19 - Yahoo chart caller가 shared proxy health registry를 우회해 실패 health를 학습하지 못했다 · 원칙 R356, R352 · 교훈 R356 (shared proxy health path), with R352 single execution ownership reinforcement.
## P783 - v53.18 - 정상 기준 스냅샷이 있어도 topbar는 연결 중이었고 client proxy 실패가 중복 fanout을 만들었다 · 원칙 R341, R342, R352 · 교훈 R341/R342의 fail-closed provenance, R352의 단일 실행 소유권.
## P782 - v53.18 - 새 서비스워커 활성화 뒤에도 최초 controller 버전이 화면에 고정됐다 · 원칙 R5, R47 · 교훈 R5/R47의 버전·캐시 일치와 관측 가능성 원칙. · 파일 sw.js
## P781 - v53.18 - route별 소유권과 요약 counts가 서로 다른 renderer 진척을 보고했다 · 원칙 R352 · 교훈 R352의 실행 소유권 실측 원칙. · 파일 architecture/route-owners.json.routes
## P780 - v53.17 - bounded portfolio readiness/status native surface · 원칙 R352 · 교훈 R352 / P780 reinforcement — portfolio readiness may be native only as a bounded status surface; Vault consent, mutations, legacy table/totals, risk,… · 파일 src/ui/pages/portfolio.js
## P779 - v53.17 - bounded fundamental SEC status native surface · 원칙 R352 · 교훈 R352 / P779 reinforcement — a fundamental route may transfer an independently owned provenance/status surface only when the normalized artifact carri… · 파일 src/ui/pages/entity.js
## P778 - v53.17 - bounded options replacement-metric native surface · 원칙 R352 · 교훈 R352 / P778 reinforcement — a native bounded metric surface must transfer source/provenance with the normalized state, fence every shared writer reac…
## P777 - v53.17 - bounded ticker hero native surface and explicit title-ID preservation · 원칙 R352 · 교훈 R352 / P777 reinforcement — stable native sink IDs are executable route contracts; shared accessibility/normalization passes must not rewrite them, a… · 파일 src/ui/pages/entity.js, js/aio-ui.js
## P776 - v53.17 - theme-detail derived-route declaration retirement · 원칙 R352, R3 · 교훈 R352 / R3 — route ownership must follow executable runtime behavior, and dead compatibility declarations must not remain after their canonical route…
## P775 - v53.17 - bounded themes RRG primary surface cutover · 원칙 R352, R3 · 교훈 R352 / R3 — renderer ownership must follow actual writer evidence, and unavailable/static theme values must remain fail-closed rather than being prom…
## P774 - v53.17 - declaration-only legacy cleanup after native feed cutovers · 원칙 R352, R3 · 교훈 R352 / R3 — a completed native cutover must retire declaration-only legacy surfaces and keep structural/browser contracts aligned with the delete led…
## P773 - v53.17 - breadth primary current-metric surface had a native/legacy writer and artifact-access gap · 원칙 R352 · 교훈 R352 / P772 reinforcement — a bounded native surface requires one executable owner, an evidence-reachable input, and explicit fencing of every legacy… · 파일 src/ui/pages/market.js, src/legacy/compatibility-facade.js
## P772 - v53.17 - fxbond primary metric surface had native/legacy last-writer risk · 원칙 R352 · 교훈 R352 / P771 reinforcement — every native primary metric surface requires one executable owner and an explicit fence for every legacy writer reaching… · 파일 src/ui/pages/market.js
## P771 - v53.17 - macro primary metric surface had native/legacy last-writer risk · 원칙 R352 · 교훈 R352 / P770 reinforcement — a native primary surface requires one executable owner and explicit fencing of every legacy writer that can reach that su… · 파일 src/ui/pages/market.js
## P770 - v53.17 - briefing primary feed owner transfer · 원칙 R352 · 교훈 R352 / AG-DOM-WRITER — complex content routes still require one primary container owner and a complete delete ledger.
## P769 - v53.17 - market-news primary feed owner transfer · 원칙 R352 · 교훈 R352 / AG-DOM-WRITER — a renderer cutover must transfer the executable owner and retire all primary-container writers. · 파일 src/ui/pages/news.js
## P768 - v53.17 - legacy screener fetch and factor projection duplicated the native artifact owner · 원칙 R352, R3 · 교훈 R352/R3/P768 — native data ownership must remove duplicate runtime producers while retaining only documented identity/memo compatibility boundaries. · 검사 ci-runtime-contract-check, ci-data-pipeline-contract-check · 파일 src/data/providers/screener.js, public-data/screener.json
## P767 - v53.17 - the data-pipeline gate still described a retired screener readiness surface · 원칙 R352, R3 · 교훈 R352/R3 — a gate must verify the current owner and cannot preserve retired-surface assumptions. · 파일 js/aio-data.js, src/ui/pages/screener.js
## P766 - v53.17 - non-route screener queries still bypassed the canonical native rows · 원칙 R352, R3 · 교훈 R352/R3 — a compatibility boundary is not complete while downstream consumers can bypass it. · 검사 ci-runtime-contract-check · 파일 js/aio-data.js
## P765 - v53.17 - native screener readiness node still had a legacy DOM writer after ARX-10 · 원칙 R352, R3 · 교훈 R352/R3 (native ownership must move with competing writers removed and recorded). · 파일 scripts/ci-architecture-contract-check.mjs, js/aio-data.js
## P764 - v53.17 - ARX-16 screener compatibility consumers bypassed the canonical native read boundary · 원칙 R352 · 교훈 R352 (single executable read owner and explicit compatibility boundary).
## P763 - v53.17 - factor-weight regime math remained embedded in the legacy wrapper · 원칙 R352 · 교훈 R352 (deterministic model math must have one executable owner). · 파일 src/domain/screener/factor-weights.js
## P762 - v53.17 - analysis signal still depended on the retired three-input toy model · 원칙 R352, R3 · 교훈 R352/R3. · 파일 src/domain/signal/decision.js
## P761 - v53.17 - market/screener parity smoke modules had no executable product owner · 원칙 R352, R3 · 교훈 R352/R3.
## P760 - v53.17 - ARX-10 native screener cutover left a legacy test/DOM ownership boundary stale · 원칙 R352, R3 · 교훈 R352/R3 (executable ownership and postmortem record must move with migration).
## P759 - v53.17 - RM-03 계속: _aioComputeFactorRanks의 legacy 단일 구현이 parity fixture만으로는 유지되지 않고 있었다 · 원칙 R352 · 교훈 R352(추출 모듈만 추가하고 실행 가능한 legacy owner를 남기는 위험을 같은 배치에서 제거해야 함). · 파일 js/aio-data.js, src/domain/screener/factor-ranks.js, sw.js · 관련 P758
## P755~P758 - v53.17 - RM-03 계속: ci-domain-parity-check.mjs의 잔여 smoke-only 토이 4종 중 3종을 실 legacy 산식으로 교체, 1종은 완전 퇴역 · 원칙 R352
## P754 - v53.17 - Data freshness watchdog의 R290 라이브 불변식 스텝이 무관한 fast-plane 실패 뒤에서 매번 조용히 skip되고 있었다 · 원칙 R290 · 교훈 해당 없음(신규 발견). · 파일 .github/workflows/data-watchdog.yml
## P753 - v53.17 - ci-architecture-browser-check.mjs의 17-route 왕복 게이트가 라우팅과 무관한 15초 부팅 지연 타이머를 "누수"로 오탐했다 · 교훈 해당 없음(신규 발견 — 이 정확한 타이밍 경계에 걸린 것은 이번이 처음으로 보인다). · 파일 js/aio-data.js
## P752 - v53.16 - P746 breadth-stage-summary를 Fable 2차 자문으로 해소: "Weinstein Stage"가 아니라 시장 참여도 분류기를 신설했다 · 원칙 R340, R352 · 교훈 해당 없음(신규 기능). · 파일 js/aio-data.js, public-data/history.json, architecture/reconciliation-status.json, js/aio-ui.js, src/domain/market/breadth.js, index.html
## P751 - v53.16 - ci-knowledge-lint-check.mjs가 git의 quoted-path 출력을 처리하지 못해 비-ASCII 파일명에서 크래시했다 · 원칙 R290 · 교훈 해당 없음(신규 발견 — 이 스크립트는 R290/P653에서 도입된 뒤 비-ASCII/공백 미추적 파일이 _context/에 놓인 적이 없어 이 경로가 한 번도 실행되지 않았던 것으로 추정). · 파일 scripts/ci-knowledge-lint-check.mjs
## P750 - v53.16 - ARX-04/RM-06 재진입 계속: Fable 자문으로 orchestrator staleness race를 발견·수정하고, news ARX-04와 screener-ranking C2를 재평가했다 · 원칙 C2, C1, R352 · 교훈 F-01~F-03류(미실측 서술의 반복), R352(orchestrator가 legacy와 다른 "승자 결정 없는 병렬 쓰기" 상태였던 것도 넓게 보면 단일 상태 원칙 위반). · 파일 public-data/data.json, js/aio-data.js, src/data/providers/news.js, src/data/orchestrators/screener.js, src/platform/http.js, scripts/ci-esm-core-unit-check.mjs
## P749 - v53.16 - RM-03 계속: news 감성점수·리스크신호를 순수 도메인으로 추출 — Fable 어드바이저 검토 후 착수, 첫 시도에서 KST 사이클 fixture 시각 설계 결함을 스스로 발견·수정 · 교훈 해당 없음(자체 발견·자체 수정, 배포 전 커밋되지 않은 로컬 작업 중 확인됨). · 파일 js/aio-data.js, src/domain/news/scoring.js, scripts/dump-news-scoring-fixtures.mjs
## P748 - v53.16 - ARX-04 두 번째 슬라이스: entity(ticker) provider가 SEC 펀더멘털을 실 fetch — sentiment는 라이브 렌더 회귀 위험으로 보류 · 교훈 해당 없음. · 파일 src/data/providers/entity.js, js/aio-chat.js, src/data/orchestrators/entity.js
## P747 - v53.16 - ARX-03/04 재진입: 8개 domain의 command/reducer 경계는 이미 클린했고, ARX-04 "closed" 선언은 미실측이었다 — screener provider 첫 실 fetch 확보 중 rank null→0 오염 발견 · 원칙 R352 · 교훈 F-01~F-03류(미실측 완료 선언), P715 반복 클래스(Number.isFinite(Number(...)) null→0), R352(랭킹 산식은 추측 복제 금지 — null로 정직하게 유지). · 파일 src/data/market-snapshot-loader.js, public-data/screener.json, src/data/normalize/screener.js, src/data/providers/screener.js, src/data/orchestrators/screener.js
## P746 - v53.16 - breadth 페이지의 Weinstein 요약 배지 두 곳이 리디자인 이후 어느 라이브 코드로도 갱신되지 않는 영구 플레이스홀더였다 (발견·부분 정리, 근본 수정은 이월) · 원칙 R340, R3 · 교훈 해당 없음(신규 회귀 아님 — 발견된 상태가 사문화 이전부터 이미 고아였음). R3 취지에 따라 발견 즉시 기록. · 파일 js/aio-ui.js, index.html
## P745 - v53.16 - RM-03 item 2: RRG(rsRatio/rsMomentum)·Weinstein/MTF 도메인 추출을 완료하고 F&G 합성 전제 오류를 확정했다 · 원칙 R340, R352, R3 · 교훈 R352(추출=동일 산식 이동 — 이번엔 반대로 "새 모델이 아니라 애초에 추출 대상 없음"을 실측으로 확정), F-11(원 계획의 전제 오류), R3. · 파일 _context/ARCHITECTURE-REMEDIATION-HANDOFF-2026-07-19.md, js/aio-data.js, index.html, src/domain/themes/rrg.js, src/domain/technical/stage.js, js/aio-core.js
## P744 - v53.16 - RM-05: 3개 native page 모듈이 lifecycle dataset 마커를 빠뜨렸고(RM-01 잔여 결함), 브라우저 게이트가 이를 놓치고 있었다 · 원칙 R352 · 교훈 R352(패턴 반복 시에도 각 파일 전수 확인 필요), AG-RESOURCE(A→B→A 자원 누수 assert 원칙, 이번에 실질적으로 처음 다中 route에 적용됨). · 파일 _context/ARCHITECTURE-REMEDIATION-HANDOFF-2026-07-19.md, scripts/ci-esm-core-unit-check.mjs, architecture/route-owners.json
## P743 - v53.16 - RM-03: computeTradingScore extraction, and exposeArchitecture's hardcoded allowlist silently dropped the new bridge function from every real browser · 원칙 R343, R352 · 교훈 R352(단일 구현 이전 시 소비측만이 아니라 노출측 계약까지 전수 갱신), F-11, AG-LEGACY(사본 삭제). · 파일 js/aio-core.js, src/domain/signal/trading-score.js, architecture/fixtures/trading-score-golden.json, src/app/bootstrap.js, src/legacy/compatibility-facade.js, scripts/backtest-trading-score.mjs
## P742 - v53.16 - RM-02: store cloned full state twice per dispatch plus once per subscriber, no O(1) scaling path for screener/portfolio · 원칙 R352 · 교훈 F-05(신설 규칙 후보 — 상태 store 클론 예산 부재), R352(W5 선행 조건 미충족 상태로 대형 slice 이관 금지). · 파일 src/state/store.js, src/state/memoize.js, scripts/ci-architecture-contract-check.mjs
## P741 - v53.16 - RM-01: thin native page modules double-wrote legacy-owned DOM and silently blocked legacy click delegation · 원칙 R352, R3 · 교훈 R352, F-03(이중 DOM writer), AG-03(단일 writer 원칙), R3(즉시 postmortem 필요). · 파일 _context/ARCHITECTURE-REMEDIATION-HANDOFF-2026-07-19.md, index.html, js/aio-data.js, architecture/route-owners.json
## P740 - v53.16 - 소유권 회계 하드코딩과 게이트 역전으로 이중 DOM writer 경합이 "17/17 native"로 은폐됨 · 원칙 R352, R25, R3 · 교훈 R352(migration은 실행 소유권 이전으로 판정), R25(반복 클래스 추적 — "진척 인플레이션" 신규 클래스의 2번째 사례), R3(F-01~F-03이 발생 당시 즉시 postmortem되지 않음, 이번에 소급 기록). · 파일 index.html, scripts/ci-retirement-contract.mjs, scripts/build-operations-status.mjs, architecture/route-owners.json, architecture/retirement-manifest.json, scripts/ci-architecture-contract-check.mjs
## P739 - v53.16 - deferred CI gates exposed stale cross-page projections and an inert derived route · 원칙 R3, R352 · 교훈 R3 postmortem requirement, R352 native ownership parity, and the route-settle/deploy-gate contract.
## P738 - v53.15 - native cutover left the runtime contract gate on retired legacy markers · 원칙 R3, R352 · 교훈 R3 postmortem requirement, R352 architecture ownership parity, and the deploy-gate contract.
## P737 - v53.15 - native sentiment chart update path dereferenced an incomplete Chart instance · 원칙 R3 · 교훈 R3 postmortem requirement and the resource/chart lifecycle contract.
## P736 - v53.15 - architecture scaffold가 실제 legacy 소유권 이전 없이 완료처럼 보였다 · 원칙 R352, R73 · 교훈 R352 및 R73/P239의 "인프라만 추가하고 소비·소유 경로 미연결" 클래스. · 파일 index.html · 관련 P239
## P735 - v53.14 - 데이터 히스토리의 공통 날짜와 LKG/AI/HY OAS 경계가 분리되지 않았다 · 원칙 R351, R332, R340 · 교훈 R351 및 R332/R340 계열(QG-06/QG-09/QG-11/QG-12).
## P734 - v53.13 - reload 후 Portfolio Vault 잠금 화면과 RSS news backstop이 회귀했다 · 원칙 R350 · 교훈 R350. · 파일 scripts/fetch-data.mjs
## P733 - v53.12 - refresh-data ESM summary에 CommonJS require가 남아 있었다 · 원칙 R348, R349 · 교훈 R348/R349.
## P732 - v53.11 - data-watchdog와 refresh workflow의 ESM heredoc가 CommonJS parser/runtime에 남아 있었다 · 교훈 workflow syntax gate는 실제 실행 mode와 같은 parser를 사용해야 한다는 운영 계약.
## P731 - v53.11 - WebSearch inferred-claim validator가 optional range와 camelCase numeric sink를 처리하지 못했다 · 원칙 R347 · 교훈 R347의 inferred claim fail-closed contract.
## P730 - v53.10 - Worker 보안 게이트가 PASS 출력 후 Node 프로세스를 종료하지 않았다 · 교훈 CI/QA 실행은 PASS 문구뿐 아니라 종료 code와 종료 시점까지 검증해야 한다는 실행 gate 원칙. · 파일 scripts/ci-worker-anthropic-check.mjs
## P729 - v53.9 - ESM 호환 observer가 legacy pageShown 이벤트를 수신하지 못했다 · 원칙 R346 · 교훈 R346(legacy event adapter는 실제 EventTarget과 payload shape를 boundary에서 정규화해야 함). · 파일 src/legacy/compatibility-facade.js, src/app/router.js, src/app/bootstrap.js
## P728 - v53.9 - quote batch가 종목마다 전역 DOM을 스캔하고 퇴역 KR 표가 네트워크 fanout을 남겼다 · 원칙 R344, R345 · 교훈 R344의 퇴역 소비자 수직 제거 범위에 scheduler/network fanout과 runtime audit을 끝까지 포함하지 못했고, 고빈도 batch에 canonical DOM owner가 없었다.
## P727 - v53.8 - 퇴역 fxbond 해설 경로가 무효 DOM 조회와 비등록 timer 폴백을 남겼다 · 원칙 R341, R344 · 교훈 R341의 퇴역 경로 완전 제거와 QA QC10의 timer registry 원칙을 구현 경로 끝까지 적용하지 못했다.
## P726 - v53.7 - HYG 달러 가격 임계 신용 판정이 5번째 표면까지 잔존했고, 그중 하나는 대상 DOM 자체가 없는 고아 코드였다 · 원칙 R25, R341, R309, R340 · 교훈 R25(이중/다중 표면 grep 전수 없이 "고쳤다" 선언 — 3회 이상 반복돼 R341 승격 대상), R341(퇴역 UI의 JS 수직 경로 미제거). · 파일 js/aio-data.js, js/aio-chat.js, index.html, js/aio-ui.js, js/aio-core.js, js/aio-tests.js
## P724 - v53.6 - Yahoo v7 quote의 52주/거래량 확장 필드를 _liveData에 쓰는 코드가 저장소에 0곳 — 이를 1순위 소스로 읽는 UI가 영구 결측이었다 · 원칙 R25 · 교훈 R25 계열(인프라 추가 시 소비자까지 경로 연결) — P721(RRG)과 같은 "생산자-소비자 파이프 단절" 클래스. · 관련 P723
## P722 - v53.5 - v53.3/53.4 신규 테스트 3건이 "데이터 없음"을 영구 불변식으로 단언해 push 시 CI RED를 예약해 두고 있었다 · 원칙 R279 · 교훈 R279 계열(관측 시점 상태를 영구 등호 단언) — 날짜(R279)·숫자 시드(P626)·이제 "결측 상태" 자체까지 3번째 변형. 규칙 승격: "테스트 불변식은 데이터 가용성 상태와 무관하게 참이어야 한다(가용/불가용 양쪽을 명시적으로 분기 검증)".
## P721 - v53.5 - RRG가 세션 내 틱 누적에 의존해 모든 신규 방문자에게 영구 판정 보류였다 · 원칙 R25 · 교훈 R25(인프라 교체 시 소비자 경로까지 연결 — v52.98이 시드 제거만 하고 실데이터 경로 미연결), 카테고리 20(정적 시장값 리터럴).
## P720 - v53.5 - critical10 감사의 맨몸 날짜 토큰이 정상 체크리스트 "5/5"와 충돌해 간헐 CI RED를 만들었다 · 원칙 R25 · 교훈 R25 반복(P715와 동일 클래스 3회째 — 감사 리터럴에 시장 실값과 충돌 가능한 짧은 숫자/날짜 패턴 금지를 규칙 승격 후보로).
## P719 - v53.5 - data.json 발행 계약(P715 quotes 스트립)이 meta 후기록 재기록에 덮여 라이브에서 무효였다 · 원칙 R25 · 교훈 R25(같은 파일 내 이중 write 사이트 전수 확인 없이 한 곳만 패치). P712~P714의 "이중 표면 드리프트" 패턴의 producer 판 — 동일 산출물에 쓰는 모든 write 경로를 grep 전수로 닫아야 한다.
## P718 - v53.4 - 공급자 퇴역 뒤 남은 시나리오 소비자가 null 확률을 숫자로 포맷했다 · 원칙 R341, R342 · 교훈 R341의 퇴역 경로 완전 제거와 R342의 결측 숫자 포맷 금지 원칙을 생산자 쪽에만 적용하고 실제 route 소비자까지 닫지 못했다.
## P717 - v53.4 - 정적 시드와 현재형 서술이 데이터 생산자처럼 분산되어 결측을 숨겼다 · 원칙 R340, R342 · 교훈 R340의 fail-closed 원칙이 파생 결론에는 적용됐지만, 화면 초기값·현재형 텍스트·AI context·비용표·테스트 fixture까지 하나의 데이터 표면으로 묶이지 않았다.
## P716 - v53.3 - 퇴역 기능을 비활성 코드로 보존하고 테스트 번들을 공개 배포한 구조가 코드와 사이트를 함께 비대화했다 · 원칙 R220, R341 · 교훈 R220의 compactness 원칙과 공개 artifact 최소화 계약이 퇴역 경로·CI 전용 자산까지 확장되지 않았다. · 검사 ci-structural-check, ci-release-revision-check
## P715 - v53.2 - 서버 백스톱 제거가 null 코어전 함정·오탐 리터럴·hue 결합 테스트를 연쇄로 드러냈다 · 원칙 R340, R25 · 교훈 R340(결측의 문자열 승격 — 이번엔 'null' 리터럴), R25(P713 날짜핀과 동족의 "외부값 회전 시 부패하는 리터럴 단언" 2번째 클래스), 신규 함정: truthy/finite 가드에서 Number() 선코어전 금지. · 파일 index.html
## P714 - v53.1 - 정적 UI가 AI 게이트가 차단하는 매매·배분 지시를 20여 곳에서 발화하고 있었다 · 원칙 R340, R25, R341 · 교훈 R340 계열(검증 안 된 입력의 판정 승격 — 이번엔 값이 아니라 '지시문'이 승격 대상이었음), R25(P713과 동일 클래스 hyg 임계의 3번째 표면 — Weinstein/MTF/score), WP-AI0의 경계 정의(게이트가 "AI 응답"만 대상이라 정적 U… · 파일 index.html
## P713 - v53.0 - fail-closed 전수 스윕이 이중 구현 표면을 놓쳤고, 날짜 하드코딩 테스트가 이벤트 당일 CI를 죽였다 · 원칙 R340, R276, R3, R25 · 교훈 R340(파생 결론의 결측 대체 금지 — 이중 구현까지 전수 강제 실패), R276 계열(동일 판정의 이중 표면), R3·R25(날짜 하드코딩 단언은 P604 auto-advance 버그와 같은 "달력 회전 부패" 계열인데 테스트/계약에서 재발). · 파일 index.html, js/aio-tests.js
## P712 - v52.99 - 결측·정적·합성 데이터가 현재 시장 판정으로 승격됐다 · 원칙 R301, R332, R340 · 교훈 R301/R332의 currentness·lineage gate를 개별 값에는 적용했지만, 파생 결론과 시각화가 필수 입력 결측을 중립값·정적값·합성값으로 대체하는 경로까지 강제하지 못했다. · 파일 public-data/data.json
## P711 - v52.97 - Telegram 증분 digest가 전체 관측 커버리지와 최신 narrative를 동시에 잃었다 · 원칙 R215, R262, R338, R339 · 교훈 R215의 digest→화면→스크리너→채팅 환류를 원문 배열 존재 여부로만 판단했고 R262의 self-throttle을 전체 기간 lineage와 독립적으로 설계하지 않았다. R338의 timestamp 의미 분리도 count/coverage 의미까지 확장하지 않았…
## P709 - v52.94 - Automated refresh exposed stale fallback-parity and producer-fixture assertions · 원칙 R308, R337 · 교훈 R308 enforcement gap; promoted to R337 for fixture precedence and explicit fallback-drift semantics.
## P708 - v52.93 - 무료 대체 계획이 실행 workflow·행 lineage·공식 Put/Call 경로 없이 부분 완료로 남음 · 원칙 R333, R334 · 교훈 R333의 “구현 완료 분리”를 workflow/row/publish 수준까지 실행하지 못함. R334로 승격. · 파일 _context/CLAUDE.md, .github/workflows/refresh-screener.yml, scripts/fetch-data.mjs, scripts/validate-screener-artifact.mjs
## P707 - v52.92 - 외부 수집 전면 실패가 마지막 정상 data.json을 빈 산출물로 덮어썼다 · 원칙 R332, R333 · 교훈 R332의 attemptedAt/lastSuccessfulAt 분리와 마지막 정상값 보존을 producer artifact publish 단계까지 적용하지 않았다. · 파일 public-data/data.json
## P706 - v52.91 - 파일 갱신 성공과 개별 관측 최신성을 혼용해 일부 정적·실패 데이터를 현재 판단처럼 보였다 · 원칙 R301, R332 · 교훈 R301의 개별 currentness envelope를 F&G에만 엄격히 적용하고 다른 데이터군의 파일 freshness·관측 freshness·수집 실패 의미까지 일반화하지 않았다. · 파일 public-data/data.json
## P705 - v52.90 - 시안 구조 검사는 통과했지만 비동기·빈 상태·닫힌 상태의 실제 사용자 여정이 분리돼 있었다 · 원칙 R329, R330, R331 · 교훈 R329의 최종 렌더 계약을 섹션 노출 여부 위주로 해석했고 R330의 정보 위계를 네트워크 실패·0건·오프스크린 포커스까지 확장하지 않았다.
## P704 - v52.89 - 사용자 페이지 20개와 내부 QA 라우트 22개를 혼용했고 남은 7면은 시안 정보 위계가 확장되지 않았다 · 원칙 R329, R330 · 교훈 R329의 최종 화면 정보 위계 계약을 13면에만 한정했고, 내부 구현 용어를 사용자 정보구조 설명에 그대로 사용했다.
## P703 - v52.88 - 정적 시안 정리가 런타임 주입·무제한 목록·기존 재배치 로직까지 제어하지 못함 (R329)
## P702 - v52.87 - 시안을 기본 구조가 아닌 기존 화면 위 장식층으로 적용 — "접어두기"를 "정리 완료"로 취급 (R328)
## P701 - v52.86 - tool mutation·데이터 권리가 registry 게이트 없이 암묵적 (WP-AI19/20)
## P700 - v52.85 - coverage bias·human 사용성 인증이 바이너리 게이트가 아니었음 (WP-AI17/18)
## P699 - v52.84 - model replay·요청 격리에 release/finalization 계약 부재 (WP-AI15/16)
## P698 - v52.83 - retrieval poisoning 품질·금융 conduct legal-review 상태 부재 (WP-AI13/14)
## P697 - v52.82 - 요청 lifecycle·금융 산술이 강제 가능한 계약이 아니었음 (WP-AI11/12, CalculationEvidence)
## P696 - v52.81 - AI 운영/벤치마크/피드백에 단일 로컬 release 계약 부재 (WP-AI8~10)
## P695 - v52.80 - 자동 발행물에 공통 publish fallback 부재 + 페이지 계약에 AI projection 부재 (WP-AI6/7)
## P694 - v52.79 - 외부 데이터·포트폴리오 AI가 action boundary를 무계약 통과 (WP-AI4/5)
## P693 - v52.78 - 연구자료 전량 주입 — intent retrieval·결정론적 context budget 부재 (WP-AI3)
## P692 - v52.77 - typed claim/evidence 검증이 공유 AI 응답 경계에 부재 (WP-AI2)
## P691 - v52.76 - AI 공개 진입점들이 공통 요청/응답 계약 없이 완료·재시도·자동 콘텐츠를 각자 처리 (WP-AI1)
## P690 - v52.75 - 응답 검증이 경고-only, 자동 시장분석이 생성 성공만으로 렌더 — 공개 안전 경계 우회
## P689 - v52.74 - 일반 방문자 부팅이 배포·공유 준비도 전체 감사를 반복 실행 — 초기 페이지 전환 수 초 정지
## P688 - v52.73 - "이미 comp-compliant, 폴리싱만" 자기평가 오류 2회째 — 3페이지 전부 실제 구조 재구축 필요(사용자 직접 지적)
## P687 - v52.72 - 6페이지 "comp-compliant" 재검증 결과 최소 3페이지 오판 + 자체 콘텐츠 소실 버그 2건
## P686 - v52.70 - macro 재구축: 여는 div 삭제/닫는 div 잔존 + 재설계가 제거한 data-snap sink를 요구하는 테스트 충돌
## P685 - v52.70 - technical 재구축: CSS-var-alpha-suffix 클래스 3건 추가 + 전체 컨테이너 치환이 신규 지표 카드를 매 로드 삭제
## P684 - v52.68 - sentiment 재구축: JS 함수의 DOM-shape 의존(wrapper+sibling strong) 보존 필요
## P683 - v52.67 - breadth는 comp 재구축이 아예 미착수였음 + 라이브 호출 UI 함수에 네온 hex·영문 라벨 잔존
## P682 - v52.66 - briefing 스팟체크에서 독립 실버그 6건 (색 스윕 누락·영문 라벨 3·디버그 문자열 노출·dead 참조로 일정 섹션 영구 공백)
## P681 - v52.65 - signal 점수/레짐 섹션이 리디자인 이전 레거시 구조 + 부수 렌더 버그 3건
## P680 - v52.64 - 이모지 제거 후 U+FE0F 고아 variation-selector가 보이지 않는 무명 버튼 생성 — R309 2번째 사례
## P679 - v52.63 - style/id 속성 안 curly quote가 page-breadth getElementById를 조용히 파괴 (기존재)
## P678 - v52.62 - 이모지 일괄 제거 스크립트가 JS 문자열 내 조건 마커를 파괴 — "바닥 확인" 항상 5/5 (R309 신설)
## P677 - v52.60 - T830이 유효한 stale fallback 스냅샷을 거부 — fallback은 방향성·명시적 degraded로 검증 (R308)
## P676 - v52.59 - H2 2차 게이트: 접근성 폰트 계약·route settle 오탐·typed provenance·공개 artifact 종결
## P675 - v52.58 - CDN 소실 시 breadth 초기화가 partial Chart stub 상태로 레지스트리 접근
## P674 - v52.57 - 서드파티 CDN 장애가 리로드 후 로컬 부팅 큐 정지 가능
## P673 - v52.56 - 노트북 차트 고유폭 + silent 외부 피드 실패가 실제 사용자 상태 은폐
## P672 - v52.55 - 만료된 이벤트 서사·입력 결측 레짐이 점수 provenance 수정 후에도 현재형으로 들림
## P671 - v52.55 - F&G 다중 currentness 경로 — 라이브 스트립과 stale 합성값 불일치, stale 값의 점수 유입 가능
## P669 - v52.54 - CODE-MAP 파일 크기 표 무재검증 드리프트(최대 484줄) — ci-doc-currency 게이트 신설 (WO-8)
## P668 - v52.53 - 전역 read/write 인벤토리: timer/chart/page 어댑터는 기존재(갭은 채택률), snapshot adapter 부재, localStorage 직접 146 vs safeLS 8 (WO-7)
## P667 - v52.52 - viewport 게이트가 FULL_INIT=0 report-only — technical SVG 라벨-값 겹침 놓침 → 배포 차단 게이트 승격 (WO-4)
## P666 - v52.51 - lowvol 서브팩터 10년/120종목 백테스트 유의미 음의 상관, composite 전 구간 무의미 (WO-3, 코드 무변경·제품 결정 보류)
## P665 - v52.50 - 스코어 vol+trend+macro(가중 55%) 10년 백테스트 통계적 유의미 음의 상관 (WO-2, 코드 무변경·제품 결정 보류)
## P664 - v52.49 - evidenceAudit: 13개 실입력 중 6개 미등록 + 등록분도 화면 미반영 — 병합 연결 (WO-6)
## P663 - v52.48 - main 브랜치 무보호 + hooks 절대경로 전체 무력화 + auto-commit 과수집 + 버전 정규식 버그 (WO-5)
## P662 - v52.47 - /anthropic 프록시가 방어 전부 우회·호출자 인증 없음·KV 미바인딩 시 캡 무제한 — 계층형 강화+fail-closed (WO-1B)
## P661 - v52.46 - 포트폴리오 "AES-256 암호화" UI 주장 거짓 + PIN 잠금 게이트가 호출부 0건 고아 함수 (WO-1A)
## P660 - v52.45 - data-watchdog.yml mojibake 파손으로 워치독 사망 + 저장소 9,639건 mojibake 발견(7,486 복구) + ci-control-char 게이트 신설 (WO-0)
## P659 - v52.44 - Worker /anthropic anycast 403 자동 재시도 — 채팅·번역·브리핑 3함수 4호출부 (B8 완화, 근본은 CF 리전 미고정)
## P658 - v52.43 - kr-supply 진짜 원인은 프록시 차단이 아니라 404(부재 엔드포인트) + BOK 금통위 날짜 자체 오류 (EF Batch 4)
## P657 - v52.42 - 라벨·번역 정직화 5건 — 시드 시각구분·수급 라벨 모순·소스명 가드·F&G 델타 소스·기준일 배지 (EF Batch 3)
## P656 - v52.41 - 라이브 재검증 결과 발견 절반이 원 진단과 다른 실제 원인·규모 (EF Batch 2)
## P655 - v52.40 - technical/breadth/briefing이 표면마다 다른 값·미래 시각·asOf 없는 서술 (EF Batch 1)
## P654 - v52.39 - 22페이지 교육 레이어(핵심 개념·근본 원리·실전 적용) 공통 부재 → AIO_PAGE_FUNDAMENTALS 신설 (R291)
## P653 - v52.38 - 운영 구조 격차 5건 — 라이브 전용 회귀 재검증 부재·실브라우저 QA 티어 비공식·knowledge-lint 무강제 등
## P652 - v52.37 - Telegram market-note·credit/funding 신호가 수집 후 일부 페이지 표면에서 누락
## P651 - v52.36 - Telegram 최신 뉴스가 페이지별 시장 본질/라이브 감시로 충분히 미연결
## P649 - v52.34 - V0/V1 "완료" 후 잔존 — 브리핑 F&G 3번째 소스 + VKOSPI 실패 UI 부재
## P648 - v52.33 - quote가 DATA_SNAPSHOT.vix만 갱신하고 _fallback.vix stale → T686 배포 차단
## P647 - v52.32 - viewport matrix가 topbar 잘림·SVG 텍스트 기하를 아직 실패시키지 못했음
## P646 - v52.31 - breadth 색상 의미가 렌더러별 분산 — 공포 32%가 비적색 게이지 가능
## P645 - v52.30 - AI 채팅 preflight가 개인키만 인정 — Worker 서버키 모드 미인식
## P644 - v52.29 - 프록시 순서에 누적 성공 증거 부재·quote 카운트 라벨 모호·중복 뉴스 카드 미게이트
## P643 - v52.28 - 프록시 HTML 차단 페이지를 JSON 성공으로 취급·KR 실패에도 대기 UI 생존·값 슬롯 typed state 부재
## P642 - v52.27 - showThemeDetail 유효 데이터 크래시(P0)·theme-detail 고아 라우트·브리핑 F&G 이중 소스·KR 캔들 냉시동 공백 (FABLE V0)
## P641 - v52.26 - VKOSPI 미니차트가 하드코딩 한 달 전 20포인트 배열 — localStorage 누적으로 교체
## P640 - v52.25 - kr-technical 설명문에 제거된 TradingView 잔존 문구
## P639 - v52.25 - 티커 체크리스트 "시장" 점수는 별개 지표인데 라벨 공유로 자기모순처럼 보임 — 라벨 명확화
## P638 - v52.24 - 배포 Worker가 리포 /anthropic 라우트보다 구버전 — 운영자 재배포+시크릿 추가로 당일 해소
## P637 - v52.24 - Claude 번역 실패가 기계번역(Google) 대신 일반 템플릿으로 직행
## P636 - v52.24 - KOSPI/KOSDAQ 전일종가가 미국 휴장 인접 주간 1세션 stale — Naver 파생값 sticky 우선
## P635 - v52.24 - VKOSPI 폴백 시드에 라이브와 동일한 단정 "(정상)" 라벨 → "(폴백·정상 추정)"
## P634 - v52.24 - VIX 기간구조가 live VIX vs stale 시드 VIX9D 비교 — 실제 콘탱고를 패닉 백워데이션 오판
## P633 - v52.23 - 라이브 QA: 사용자 노출 placeholder·raw 소스 라벨·페이지별 모바일 overflow
## P632 - v52.22 - 헤드리스 green이지만 report-only + full-surface 감사가 제거된 brief 기대 + 내부 구현 노출
## P631 - v52.20 - 로드맵 항목이 이미 해소돼 있었음(자기 진단 오류 정정) + VCP server/client parity 게이트 추가
## P630 - v52.20 - 헤드리스 스킵리스트 전량 해소 (899/922→922/922)
## P629 - v52.20 - 추천 다양성 "최근 반복 감점 개수" 카운터가 항상 0
## P628 - v52.20 - signal 섹션 재배치 함수가 작성 시점부터 silent dead code (parentElement 등식 불성립)
## P627 - v52.20 - 스킵리스트 8건이 전부 R279 클래스 — 시점 관측값의 영구 리터럴 단언을 구조 속성 단언으로 재작성
## P626 - v52.19 - index.html의 dead `fetchKrDynamicData` 중복 선언 삭제 + 고아 KR fetcher 5개 개별 endpoint 검증 + 그림자 선언 CI 게이트 (R280)
## P625 - v52.18 - HY 스프레드가 같은 페이지 로드에서 독립 드리프트된 하드코딩 2값 — 단일 출처 위반
## P624 - v52.18 - technical "SPY 포지셔닝" 카드 영구 기본값(3M 0.0%/RSI 50.0) — 데이터 소스 미배선
## P623 - v52.18 - 스크리너 가격 컬럼 90% "—" — 서버가 이미 가진 데이터 미사용
## P622 - v52.18 - theme-detail 브레드크럼 영구 "—" + ETF 표 NVDA "Self" 오라벨
## P621 - v52.17 - 크로스채널 중복 뉴스(같은 실화·다른 채널 라벨)가 3중 dedup 통과 — word-bag 2차 필터
## P620 - v52.16 - ticker cockpit이 포트폴리오 미보유 방문자에게 가짜 P&L 데모 데이터 노출 + 자체 폴백을 파괴하는 DOM 버그
## P616 - v52.15 - 홈 경고 pill 11개 연속 노출 → 1줄 요약+펼치기 (사용자 3안 중 확정)
## P615 - v52.14 - 모바일 390px topbar 우측 버튼 클러스터 잘림
## P614 - v52.14 - 운영자 노트에 "N일 경과" 배지 부재
## P613 - v52.14 - AI 패널 빈 상태 인사 부재 + 페이지 자동 프롬프트가 이동 후 공유 입력창에 잔류
## P612 - v52.14 - 페이지 전환마다 마우스 사용자에게 파란 포커스 링 노출
## P611 - v52.14 - PUBLIC STATUS 카드가 영문 내부 감사 로그 문자열을 방문자에게 노출
## P610 - v52.13 - kr-technical TradingView KRX 하드 브레이크 → Naver 일봉+Chart.js 자체 캔들로 대체
## P609 - v52.12 - "30분마다 자동 갱신" tooltip이 실제 크론 실발화(1~4h)와 불일치
## P608 - v52.11 - briefing 헤더 단어 중간 잘림 — 무말줄임 slice 4곳을 단어경계+'…'로
## P607 - v52.10 - briefing/signal F&G가 어디서도 할당 안 되는 전역 참조 — 영구 "—" (→ window._lastFG)
## P606 - v52.9 - themes 사이클 칩과 본문 판정이 독립 계산 — 실제 모순 발생 (단일 소스 구독)
## P605 - v52.8 - VKOSPI 실시간 fetch가 후행 로드 파일의 중복 선언에 밀려 영구 dead code — 27.00 고정 (R280)
## P604 - v52.7 - MACRO_CALENDAR auto-advance가 요일-고정 발표일(NFP)을 불가능한 요일로 밀음 (R279)
## P603 - v52.6 - 9개 표면 뉴스 번역 사각 — 페이지 스트립/브리핑이 자체 선택 항목의 번역을 미요청 (R245)
## P602 - v52.5 - workflow_run 체크아웃이 트리거 시작 커밋 고정 — 매 봇 사이클이 이전 사이클 트리 검증·배포 (R278)
## P601 - v52.4 - Pages deploy 1회 재시도 — 별개로 보이던 "Run failed" 이메일 2건의 공통 근본
## P600 - v52.3 - marketState 구독 모델 성숙도 검토 + 신규 코드 규율 R276 신설 (Phase 3 완료)
## P599 - v52.2 - computeTradingScore 검증 하네스 구축 (인프라만, 표본 부족 명시)
## P598 - v52.1 - telegram-digest 중복 items 필드 제거 (~46% 감량)
## P597 - v52.0 - 코어 모듈 4종+glossary defer 전환 완료
## P596 - v51.99 - bump-version.mjs가 매 범프마다 _context/CLAUDE.md의 히스토리 버전 참조를 조용히 파괴
## P595 - v51.99 - eager 모듈 심볼 참조 22건 가드 + CHAT_CONTEXTS 소유권 위험 수정 (defer 선행)
## P594 - v51.98 - 스코어 알고리즘 index.html→aio-core.js 이관 (바이트 수준 동작 불변 증명)
## P593 - v51.97 - FRED 확장 시 다른 방법론 지표가 기존 라벨 아래 조용히 교체
## P592 - v51.96 - /data-refresh 전수에서 독립 실드리프트 3건 적발 (기계적 숫자 갱신이면 놓쳤을 것)
## P591 - v51.95 - 30분 데이터 커밋이 CI 미트리거 — 라이브 ~19h 조용한 stale
## P590 - v51.94 - 서버 스크리너 유니버스를 JS 소스 텍스트 문자열 검색으로 추출 (취약)
## P589 - v51.92 - 진단서의 Stooq 폴백 권고가 실제로는 PoW 챌린지 차단으로 불가
## P588 - v51.91 - 900+ 브라우저 테스트 스위트에 CI job 부재 — 사람이 콘솔 열어야 회귀 발견
## P587 - v51.91 - 배당 미조정 종가로 모멘텀/추세 팩터 구조적 과소평가
## P586 - v51.91 - 백테스트 패널이 라이브 composite 검증처럼 표시 — 실제는 고정가중 4팩터 부분집합
## P585 - v51.91 - HY-spread 매핑이 아무도 읽지 않는 합성 FRED id에 기록
## P584 - v51.91 - 서버 Cutler RSI vs 클라이언트 Wilder RSI — 같은 "RSI(14)" 라벨, 다른 숫자
## P583 - v51.90 - _context/CLAUDE.md 이중 인코딩 파손 + CODE-MAP 60버전 stale
## P582 - v51.90 - OneDrive 동기화 충돌로 로컬 .git 파손 (loose objects 2.4GiB)
## P581 - v51.89 - value 팩터가 자연 스케일 상이한 3배수를 비정규화 평균 — 사실상 단일 팩터로 붕괴
## P580 - v51.89 - size 팩터 부호가 학술 SMB 정의와 정반대
## P579 - v51.88 - MACD histogram 앞 8값 isFinite(null) 함정 오염
## P578 - v51.88 - Bollinger 표준편차 분모 모집단 이탈
## P577 - v51.88 - 주봉 청킹 앞-앵커로 최신 1~4일 누락
## P576 - v51.88 - 신용 스트레스 입력이 FRED OAS 실측 대신 듀레이션 오염 HYG 근사 우선 ★반복 클래스 기점
## P575 - v51.87 - OPEX 날짜가 UTC+ 시간대에서 하루 앞당겨짐
## P574 - v51.86 - Sortino 하방편차 분모 비표준 — ~46% 과소평가
## P573 - v51.85 - 개인 FRED 키가 서드파티 CORS 프록시로 평문 전송 가능
## P572 - v51.84 - [skip ci] 데이터 커밋이 CI-gated 배포 이후 라이브 미도달
## P571 - v51.83 - TG scraper self-throttle 부재 — 30분마다 14일 전체 재탐색
## P570 - v51.83 - sentiment 같은 카드에 서로 다른 F&G 2값
## P569 - v51.83 - _aioRenderOperatorNote 3중 정의 (2개 영구 dead)
## P568 - v51.83 - breadth 캔버스 재방문마다 mouseleave 리스너 누수
## P567 - v51.83 - 전역 채팅 패널에 per-page 채팅의 DOMPurify 계층 부재
## P566 - v51.83 - 티커 최근 검색 저장 self-XSS (입력 검증·이스케이프 부재)
## P565 - v51.83 - FRED per-series 실패 완전 silent
## P564 - v51.83 - refresh-data push가 pull/rebase 없이 — 실제 race 발생 이력
## P563 - v51.83 - 오태그 뉴스가 AI 브리핑에서 조작처럼 들리는 섹터 분석 유발
## P562 - v51.83 - breadth 50SMA 큰 숫자가 자기 바/문장과 모순
## P561 - v51.83 - KR 홈 "상위 상승"에 -3.40% 종목
## P560 - v51.83 - fundamental 불가능/자기모순 재무 표시 (독립 근본원인 4건)
## P559 - v51.83 - P553 점수 불일치 클래스 signal 재발 (타이밍 아닌 모드 불일치)
## P558 - v51.83 - Telegram 피드 XSS — 외부 원문 innerHTML 원시 삽입 9페이지
## P557 - v51.82 - GitHub Pages가 CI 결과와 무관 배포 — 깨진 push가 라이브行 (build_type workflow 전환)
## P556 - v51.82 - "jsDelivr CDN 실패" 경고가 사실상 매 로드 오탐
## P555 - v51.82 - CI 33% 실패가 선행 버전 동기화 파손을 무관 커밋들이 상속한 것
## P554 - v51.82 - 홈 "핵심 뉴스"가 자기가 부스트한 항목에서 영구 [번역 대기]
## P553 - v51.82 - 홈 결론 헤더 vs 점수 게이지 숫자 불일치 (스코어 캐시 부재)
## P551 - v51.76 - 공개 준비도가 콘솔 감사로만 존재 — 홈 가시 표면화 (R239)
## P550 - v51.75 - 정적 `● LIVE`·rolling 48h 라벨 잔존 (R238)
## P549 - v51.74 - 페이지 currentness 과대표현 + 뉴스 윈도 라벨 드리프트 (R238)
## P548 - v51.71 - calcTechnicalSnapshot 신규 필드가 UI/AI/아티팩트 소비 경로 부분 미연결 (R235)
## P547 - v51.66 - 카테고리별 데이터 기준 시각 추적 부재 — 시간적 비일관성 노출 불가
## P546 - v51.65 - FMP 403/401 플랜 오류 silent — 밸류/퀄리티 팩터 미반영
## P545 - v51.64 - 주말 수집 시 chartPreviousClose로 주간 변동률을 일간으로 오표시
## P544 - v51.63 - DATA_SNAPSHOT *Pct에 주간 변동률 오기입
## P543 - v51.63 - 8개 지수 프로퍼티가 주석 안에 묻혀 미정의
- P535~P542 · v51.44~v51.47 · 스크리너/백테스트 정밀화 6건 — Kalman raw scale·측정노이즈 하드코딩, Bollinger 모집단 분산, stageEstimate Stage2/3 미구분, COMP_W dead key, FAILED_RETEST 미발화, Minervini 설명>계산, watchdog 48h 게이트 부재
## P534 - v51.43 - 시각 위계가 구 터미널 컨셉 잔존 (visual refresh)
## P533 - v51.42 - 라이브 기본 경로 unsafe toFixed (→ _aioSafeFixed)
## P532 - v51.40 - 운영자 노트가 첫 화면 결정 흐름 아래 매몰
- P526~P531 · v51.30 · Maker-Checker 광역 추천 누락·R1 게이트 실패, placeholder 노트·macro overflow, 모바일 폭 누수, 빈 그리드 트랙·접힘 노이즈, workflow summary 문법 파손, 뉴스 랭킹 약체 선정
## P525 - v51.30 - var _SECTOR_KEYWORDS가 const와 충돌 — chatSend 파일 전체 미실행
- P522~P524 · v51.08 · 스크리너 첫 진입 빈 테이블 · CORS 실패 시 뉴스 캐시 빈 배열 덮어쓰기 · krDynamic 스케줄러 세션 전체 silent no-op
- P515~P521 · v50.90~v50.98 · T번호 중복/dead·TG memo overlay 미갱신·source-to-consumer CI 계약 부재(P517/R222)·번역 저하·cachebuster 은폐·한국어 rewrite 표면 부재·서버 뉴스 최신순 선정
## P514 - v50.89 - workflow helpers/skills가 append-only 메모리로 비대화 → compaction 게이트 신설 (R220)
## P513 - v50.89 - audit-only 완료 패턴이 semantic gap 은폐 → semantic review 게이트 신설 (R219)
- P500~P512 · v50.55~v50.88 · 감사 정적 추정 혼재(오탐/은폐)·계약/KST/KR 카드 진실 원천 분열·scope/복합 sink 게이트·채팅 과수렴/과억제/다양성·통합 답변 계약·TG digest 소비 루프·fold 취약 선택자·runtime contract drift·notes without gates·매매 문구 과신
- P482~P499 · v50.9~v50.24 · 동기함수 .catch(silent reject)·_breadth200 폴백 오라벨·sentiment lazy-init 빈 차트·yield curve 영구 대기·themes 정적 진단 모순·스토리라인 전제 역방향·CP stale 읽기·50SMA readout 모순·미로딩 기본값 75·exit trigger 라벨 과장·F&G 페이지간 정반대 결론·breadth verdict 부호 버그·kr-technical undefined 렌더 2건·VaR 이중부호·존재하지 않는 패널 자동전송·SPX ATH 하드코딩 오표시·가상 태스크 참조 no-op
## P481 - v50.6 - breadth participation이 200일선 사유화 (5/20/50만 보는데 200 표시+로직 잔존)
- P464~P480 · v49.101~v50.4 · 근본 규칙 수립 시대 — 중앙 refresh state(R188)·페이지 프로파일 union(R189)·가시 표면 전수 freshness(R190/R193)·강제 fresh preflight(R191/R192)·DataTruthGate(R195)·교차 소스 검증(R196)·DOM 바인딩 검증(R194)·현재 시장 대조(R197~R199)·21페이지 evidence 계약+배포 게이트(R200)·뉴스/텍스트/캘린더 계약(R203~R205)

## P316~P463 · v49.57~v49.97 (AI 채팅 심층 보강·전수 감사 시대 — 시대 요약)

개별 원문은 git 히스토리 참조. 주요 계보:
- **환각 차단**: 시세 실패 시 가격 인용 HARD STOP(P406/P432), 학습 데이터 자기 인용 차단(P397), 날짜 토큰 stale 검출(P403), ABSOLUTE RULES 후처리 검증(P401), 세션 시각 헤더(P388)
- **silent fail 정직화**: dynamicTickerLookup 폴백 체인(P352/P415), chatSend silent return 5경로(P410), callClaude 실패 안내(P411), Promise.all 타임아웃(P321), QuotaExceeded(P424)
- **커버리지/레지스트리**: TICKER_NAME_REGISTRY 47→152+(P316/P339/P428), CIK_MAP 확장(P408계열), CHAT_CONTEXTS DOM 매트릭스 16 부재 발견(P400/P420), options/ticker/market-news/home 컨텍스트 누락(P319/P325/P391/P398)
- **XSS/코드 위생**: escHtml 누락 표면(P433/P434), 정규식 인젝션(P434), var hoist 충돌(P438, P311 클래스), KR 코드 다중 위치 cross-check(P441)
- **fundamental 15기준**: 9/15 학습 의존 발견(P272)→SEC/Wiki 무료 API(P273)→registry+가용성 배지(P275~P281)
- **cell-level 전수**: 구조가 아닌 "값" 정확성 검증(P451/P452), WebSearch 값 상식 검증(P453), DATA_SNAPSHOT stale 스윕(P454~P456), 본체↔_fallback drift 가드(P459), pull-only audit의 push 레이어(P461), on-enter 갱신(P463)
- **운영**: manifest.json 삭제로 SW 캐시 전체 마비(P310 CRITICAL), aio-data.js parse 실패(P311 CRITICAL), API 키 단일 저장소 위험(P312), Claude 키 미입력 silent fail(P329)
## P213~P315 · v49.22~v49.49 (근본수정 registry 시대 — 시대 요약)

- 임계값·라벨 단일 출처(THRESHOLD_REGISTRY/SCORE_SCALES, P220/P224~P228), 가중치 공개(P229), 사이클 동적화(P233), ACTION_RULES/PAGE_PURPOSE(P234~P236), 시나리오 시간 의존(P237), 지정학 단일 출처(P259)
- **메타 패턴 P239**: "인프라만 추가하고 페이지 적용 누락"(R73) — P240~P251에서 23개 항목 페이지 적용으로 상환
- 정적 콘텐츠 lifecycle(P253, Jensen 58일), KOSPI 인라인 괴리(P252), data-snap 바인딩(P258), 페이지 sequential audit 도입(P282~P293), data-action 미정의 핸들러 탐지(P291), LIVE_SYMBOLS coverage(P317/P318 2차 세트)
- ※ P316~P319는 번호 중복 2세트 존재(v49.48~49와 v49.57~58) — 당시 넘버링 실수, 본 원장에서는 병기로만 기록
## P1~P212 · v31~v49.21 (구형 포맷 시대 — 시대 요약)

구형 "BUG-N" 포맷·P41~P144 인덱스는 git 히스토리 참조. 현재도 유효한 핵심 패턴은 QA-CHECKLIST 부록 "반복 실패 방지 특별 체크"와 RULES.md에 흡수됨:
- P24 벌크 data-live-price 자식 파괴 (children.length 체크) · P25 `.pct||0` 금지 (R15) · P28 3글자 미만 키워드 오탐 (R17)
- P41~P68: v42 시대 QA 발굴 — P56 init 이중 cleanup·P57 고정 그리드 모바일 overflow·P58 applyDataSnapshot map↔HTML 역방향·P59 API 의존 전역 초기화 순서·P60 크로스페이지 공유 함수 연결·P61~P63 이벤트 후 텍스트 정합·P64 KNOWN_TICKERS 동시 등록
- P106~P110 UX 실전성 (결론 바·fb-estimated) · P126~P131 아키텍처 감사 (DOM 폴백 불일치·이벤트 중복 dispatch·prompt() 금지·스트리밍 truncation·프록시 cooldown)
- PR-P132~P138 예방적 리팩토링 — onclick 인라인 253건 제거·staleness 감지·sed 치환 범위(3회 재발)·주장-실체 불일치 Hook·canvas CSS var
- P139 scroll-chaining 전 페이지 스크롤 불가 · P140~P143 CDN SRI(R34)·setInterval ID(R9)·R15 재발·_lastFetch 키 불일치 · P144 포트폴리오 벤치마크 커버리지
