# v60.86 요구사항 커버리지 감사 (읽기 전용, 2026-12-05 14:40 KST 기준)

작성 방식: 작업 트리(`git diff HEAD`, 미추적 새 모듈), 보류 기록(`_artifacts/pending-records/v60.86-*`), 렌더 outline(시장·매크로·금리·뉴스는 `shots-after/replay-v6086-r2-market/text/`(12/5 00:10), 차트는 `replay-v6086-r2-themes/text/`(00:10), 종목 머리 다섯은 `replay-v6086-r2-stock/text/`(00:02), 나머지는 `replay-v6086-n5/text/`(12/4 23:47)), 게이트 스크립트를 대조했다. "DONE"은 코드와 렌더 글자 양쪽 근거가 있을 때만 줬다. 에이전트 기록의 주장만 있는 것은 DONE이 아니다.

## 0. 먼저 알아야 할 것

- **작업 중인 파일.** 이 감사 중에도 밀도 2차 패스가 진행 중이다. 12/5 00:15 이후 고쳐진 파일 14개: `src/domain/briefing/macro-releases.js`, `src/domain/content/theme-stage-words.js`(새 파일), `src/ui/components/{ai-chain-flow,ai-funding-chain,briefing-day,briefing-report,event-briefs,macro-board,market-regime,theme-playbook-view}.js`, `src/ui/pages/themes.js`, `src/ui/pages/themes/sectors.js`, CSS 2개, 스크립트 5개. `replay-v6086-r2-themes/text/`에 14:40에 `themes-korea`·`themes-scenario`가 새로 써졌다. 이 파일들이 그리는 화면(브리핑 "움직인 것", 매크로, 테마 전 보기)은 아래 판정이 바뀔 수 있다.
- **렌더 근거가 코드보다 오래된 곳.** `src/domain/entity/segment-names.js`(00:04)와 `company-overview.js`(00:06)는 `replay-v6086-r2-stock`(00:02) 뒤에 고쳐졌다. 종목 사업부 이름은 다시 재생해야 판정할 수 있다.
- **회귀 의심 1건(최우선).** `replay-v6086-n1`까지 오늘 "왜 움직였나"·뉴스 "사건"·브리핑 "움직인 것"에 4~5행(비트코인 양자 암호 위험 보도 -12.3%, 몽고DB, C3AI, 엔비디아 청문회, 세일즈포스 다음 분기 전망 부진)이 있었다. `replay-v6086-int`부터 n5·r2까지는 **몽고DB 한 행만** 남는다(`home-desktop-light-2250.txt` `section#home-why`, `news-main` `section#news-events`). 비트코인 -12.3%는 이제 어느 얼굴에도 없다(브리핑 자산 줄에서도 빠짐). 원인은 확인하지 못했다. 후보: (1) 통합 기록 01이 `why-rows.js reportOf`를 `resultPlain`으로 바꿈, (2) ops2/09가 일정 등록부 행 `nvda-house-interview-20261201`을 지움, (3) 통합 재생에 쓴 자료 루트가 다름. 행 수를 지키는 검사는 없다.
- **줄 수.** `src` 146개 파일 +3,045 / -1,483(순증 1,562줄). NEXT-BATCH의 "줄 수 순감 목표"와 반대다. 지운 조립기도 있다: readingLead, rotationPlainSaid, themeReasons, rrgMoveOf, themeHeadlines, 매크로 mean 문장 8개, quoteMeaningMismatch, plainResult, page-flow 일부.
- **읽기 전용 실행.** `node scripts/ci-narrative-bridges-check.mjs` → 5/5 통과. `node scripts/ci-control-char-check.mjs` → 통과(이모지·제어문자 0). 브라우저 묶음과 `--face-words`는 돌리지 않았다(지시).

## 1. 상태 집계

| 출처 | 행 | DONE | PARTIAL | NOT DONE | DEFERRED-BY-DATA | OWNER-DECISION | CANNOT-VERIFY-LOCALLY |
|---|---|---|---|---|---|---|---|
| NEXT-BATCH N1 | 14 | 10 | 3 | 1 | 0 | 0 | 0 |
| NEXT-BATCH N2 | 10 | 8 | 1 | 0 | 0 | 1 | 0 |
| NEXT-BATCH N3 | 12 | 9 | 3 | 0 | 0 | 0 | 0 |
| NEXT-BATCH N4 | 23 | 13 | 5 | 0 | 0 | 2 | 3 |
| NEXT-BATCH N5 | 4 | 0 | 4 | 0 | 0 | 0 | 0 |
| v60.85 열린 항목·배포 뒤·소유자 결정 | 28 | 3 | 9 | 3 | 0 | 4 | 9 |
| DESIGN 6.1 규칙 10 + 6.2 검사 5 | 15 | 2 | 11 | 2 | 0 | 0 | 0 |
| 검토 A (오늘·브리핑·뉴스·시장) | 67 | 23 | 14 | 27 | 2 | 0 | 1 |
| 검토 B (매크로·금리·차트·테마) | 90 | 33 | 15 | 40 | 1 | 0 | 1 |
| 검토 C (종목·재무·스크리너·포트폴리오·AI) | 69 | 22 | 12 | 26 | 2 | 0 | 7 |
| HANDOFF(12/01) 열린 항목 | 36 | 4 | 2 | 16 | 0 | 8 | 6 |
| 소유자 요청 (a)~(g) | 12 | 5 | 7 | 0 | 0 | 0 | 0 |
| **합계** | **380** | **132** | **86** | **115** | **5** | **15** | **27** |

N1~N4의 골격(새 소유자 모듈, 새 머리 문장)은 대부분 들어갔다. 남은 것은 대부분 검토 A·B·C의 세부 문장·용어 항목, 얼굴에 남은 "못 한다" 문장, 게이트 등록이다. 이 세 가지가 아직 닫히지 않았다.

## 2. 요구사항 원장

표기: 파일은 outline 파일명(`-desktop-light-2250.txt` 생략). "r2m"=replay-v6086-r2-market, "r2t"=r2-themes, "r2s"=r2-stock, "n5"=replay-v6086-n5.

### 2.1 NEXT-BATCH N1 하루 이야기

| id | 요구 | 상태 | 근거 | 남은 것 |
|---|---|---|---|---|
| N1-01 | `day-narrative.js` {what,why,where,changed,next}, readingLead 삭제 | DONE | `src/domain/market/story/day-narrative.js`(150줄), narrative-bridges 검사가 readingLead 부재 단정 | — |
| N1-02 | 화면은 자기 절+이웃 절, 6화면 반복 제거 | PARTIAL | 세션 문장은 r2m `home` 머리와 `briefing` hero 두 곳만 | 브리핑 hero가 오늘 머리를 그대로 반복. 다리 문장이 두 화면에 같은 글자로 섬(§4 참조) |
| N1-03 | AI 비면 규칙 문장이 채움 | DONE | `screen-reading.js` `screen-reading__text--rule`; r2m `breadth`·`sentiment` 머리 문장 존재 | — |
| N1-04 | 원인을 장부 자료로 `cause:{topic,plainKo,reportId}`+종목·묶음 | PARTIAL | `cause-topics.js`, `facts.js:611 causeRecord`; CRM "보도는 다음 분기 전망 부진을 이유로 꼽습니다"(r2m `home` `#home-ahead`) | 비트코인↔양자 암호는 n1에서 보였다가 사라짐(N1-04b). AI 업계 소식은 뉴스 머리 한 줄뿐 |
| N1-04b | 12/3 사례 검증: 비트코인 -12.3% ↔ 양자 암호 | NOT DONE (회귀) | n1 `home`: "비트코인 양자 암호 위험 보도 -12.3%"; r2m `home`·`briefing`·`news-main`에 없음 | `why-rows.js`·재생 자료 루트 원인 규명, 12/3 고정 자료로 행 수 검사 추가 |
| N1-05 | 회전 양쪽(빠진 곳+간 곳) | DONE | r2m `home` "돈은 반도체·그 밖 응용 소프트웨어에서 빠져 헬스케어·유틸리티·소형주로 옮겨 갔습니다" | — |
| N1-06a | 충돌: 금리 지금 vs 시나리오 | DONE | r2m `signal-now` "금리 부담이 위험자산으로 번지지는 않았습니다", `signal-story` "긴축 부담 쪽" | — |
| N1-06b | 충돌: 달러 급등 vs 한국 외국인 매수·원화 강세 | DONE | r2m `signal-story`·`signal-korea` "달러는 올랐지만 원화는 강하고 외국인은 사고 있어…" | fxbond-fx와의 새 어긋남은 §4 |
| N1-06c | 충돌: 약화 신호 없음 vs 동반 약세 전환 확인 중 | DONE | r2m `breadth` 머리 "…주도주가 꺾인 뒤라 이 넓은 상승이 버티는지가 다음 확인입니다" | 구조 블록 문장은 그대로 |
| N1-06d | 충돌: 강한 냉각 vs 52주 72% | DONE | r2m `sentiment` "'빠른 냉각'은 … 가격은 1년 범위 위쪽에 있습니다" | 교과서식 풀이 문장(OA-g4) |
| N1-06e | 충돌: F&G 35 공포 vs 심리 중립 | DONE | r2m `sentiment` 머리 | — |
| N1-06f | 충돌: 200일선 조건 vs 표 | DONE | r2m `signal-now` 조건 2·3 분리 + "S&P 500은 200일선 위로 올라섰고, 나스닥 100은 아직 아래입니다" | — |
| N1-07 | "지금" 나이 규칙 | PARTIAL | `live-basis.js` LIVE_NOW_MAX_AGE_MS, `why-rows.js liveRow`, `fx-live-line.js`; r2m "지난 시세 12/3 22:40" | 통합 뒤 08:30 재생 없음(n1에만 0830 파일) |
| N1-08 | 뉴스 꼬리표(스노우플레이크/MS, C3.ai) | DONE | `stories.js` resolveIssuers 정렬·RESULT_WORDS; r2m `news-feed` "스노우플레이크 실적 발표"; `unit-cases/ai-leader-events.mjs:26` | — |
| N1-09 | 새 검사: 충돌 쌍 표 + 잇는 절 | DONE | `scripts/ci-narrative-bridges-check.mjs`, qa-pipeline contracts 등록, 통과 | 고정 자료와 정규식만 본다. 렌더 확인은 없다(§5) |

### 2.2 N2 전달 경로

| id | 요구 | 상태 | 근거 | 남은 것 |
|---|---|---|---|---|
| N2-01 | macro-chain 마디 {state,plain,effectOnStocks,flipsWhen}, 유가↓금리↑ 문장 얼굴에 | DONE | `macro-chain.js` +245; r2m `macro-summary` "유가는 한 달 새 9.5% 내렸는데…연준이 금리를 더 올린다는 예상으로 보입니다" | — |
| N2-02 | 금리 허브·cross-asset·crossroads가 사슬 낱말 사용 | DONE | `macro-signals.js OIL_PATH_WORDS`; r2m `fxbond-rates` "유가 하락 하락 뒤 반등" | — |
| N2-03 | 축·장 soWhat, "10개 중 4개" 표시, 유가/달러 분리 | DONE | r2m `macro-summary` "4개(단기 자금 시장·물가·금리·달러)", 유가·달러 카드 분리 | "금리 부담 통화정책 부담" 두 칩이 한 줄에 있어 넷/다섯이 헷갈린다 |
| N2-04 | 10년 얼굴 값 하나 | DONE | r2m `fxbond-rates` 곡선 "10년 5.06"만 | — |
| N2-05 | 금리 네 카드 위 한 문장 | DONE | "최근 1주 10년물 상승은 기대 인플레이션보다 실질금리 쪽이 이끌었습니다" | — |
| N2-06 | `cross-asset-breaks.js` 대기 표지 삭제 | DONE | r2m `fxbond-assets`에 "해당 없음" 0 | — |
| N2-07 | 매크로›발표 머리 + 고용 카드 우선 | DONE | r2m `macro-releases` 머리, 고용보고서 첫 카드 | — |
| N2-08 | 환율 탭 외국인 순매수 연결 | DONE | r2m `fxbond-fx` "외국인은 같은 20거래일 코스피를 순매도했는데…" + 링크 | 결론이 시나리오 다리와 어긋남(§4) |
| N2-09 | 신용 한 문장 화해, 테마›AI 같은 문장 | PARTIAL | r2m `macro-topics` `p.mx-ch__sowhat`, n5 `themes-ai` 같은 문장 | 같은 화면의 자금 사슬 "4 신용 가격 변화 없음"이 그 문장과 어긋남 |
| N2-10 | 발표 예상치 수집 | OWNER-DECISION | 머리는 방향만("고용이 더 식으면…") | 소유자 결정 |

### 2.3 N3 테마·차트

| id | 요구 | 상태 | 근거 | 남은 것 |
|---|---|---|---|---|
| N3-01 | 한 조립기: 가격×전망×대표 사건×금리 | PARTIAL | `theme-read.js themeReadSaid`; n5 `theme-semiconductor` "…실적보다 마이크론 실적 발표가 누르는 쪽입니다", `theme-software` "…실적보다 알파벳 계약·제휴가 누르는 쪽입니다" | 사건 선택이 틀렸다(청문회 -3.2% 대신 마이크론 -1.6%). 실적 사건을 "실적보다"로 말하는 자기모순이고, 금리 상태도 빠졌다. `themes/detail.js`에서 leaderEventCause를 넘기는 쪽과 themeRateState 기준(20거래일 +0.13%p)을 고칠 것 |
| N3-02 | 틀린 revisions 문장 수정 | DONE | "이익 전망은 오르는데(상향 34종목·하향 4종목) 주가는 한 달 새 -6.5%"; `unit-cases/theme-read.mjs` | — |
| N3-03 | 단계 낱말 하나 | PARTIAL | THEME_STATES → 선도 지속/후행 지속/동행 | n5 `themes-summary` 섹터 표 "XLU 유틸리티 약화", "XLC 통신 선도"는 RRG 낱말 그대로 |
| N3-04 | 한 테마 수치 하나 기준, 49 vs 50 | PARTIAL | 1개월 중앙값 -6.5%가 요약·시나리오·상세에서 같음 | 순위 표 "+2.4%p"(필수소비재) vs 지도 "+0.7%". NVDA 머리 "반도체 테마(49종목 중앙값)" vs 테마 "반도체 50" |
| N3-05 | 지난 실적은 결과, 다가오는 것만 예정 | DONE | n5 `theme-software` "최근 실적 … 다음 실적 유아이패스 12/3" | — |
| N3-06a | 테마 요약 머리 | DONE | n5 `themes-summary` "12/2 반도체에서 돈이 빠지고(-3.1%) 사이버보안으로 갔습니다" | — |
| N3-06b | 테마 시나리오 머리 | DONE | r2t `themes-scenario` "지금 가장 가까운 시나리오는 '달러 급등'입니다(조건 4개 중 3개)…" | — |
| N3-06c | 테마 한국: 그날 이야기 위로 | DONE | r2t `themes-korea` `section#korea-story` y=0.28 | — |
| N3-06d | 차트 지수 머리(쉬운 말+판정 절) | DONE | r2t `charts-indexes` `#charts-conclusion` | — |
| N3-06e | 차트 종목 묶음 문장 + 종가 차트 대체 | DONE | r2t `charts-stocks` 머리, "최근 20거래일" 카드 | — |
| N3-07 | 가짜 이탈→저점 회복, 카드 한 줄 | DONE | r2t `charts-indexes` "저점 회복", "아래로 마감하면 약화 27,192(지금보다 -0.6%)" | — |
| N3-08 | theme-kr-semi가 미국 테마를 그림 | DONE | n5 `theme-kr-semi` 한국 16종목 표; 기록 n3/02 | 미국 상세 주소가 `theme=semiconductor&view=korea`로 남음(재생 순서 탓인지 확인) |

### 2.4 N4 종목 읽기

| id | 요구 | 상태 | 근거 | 남은 것 |
|---|---|---|---|---|
| N4-01 | `stock-read-lead.js`, 소비자 종목 머리·포트폴리오 행·오늘 왜 행·채팅 | PARTIAL | import: ticker-context, portfolio, portfolio-move-cause, stock-report-tie(채팅), fiscal-read, verdicts | 오늘 왜 행(`why-rows.js`)은 stock-read-lead를 쓰지 않는다(report-result만) |
| N4-02 | event-briefs가 검증된 `reactionReason` 저장 | CANNOT-VERIFY-LOCALLY | `fetch-event-briefs.mjs`, `event-brief-prompts.mjs` 변경 | 생산자 실행 뒤 확인. r2s `ticker-MDB`는 이유 없음 |
| N4-03 | 결과 낱말 통일 | DONE | r2m `home` "매출이 예상과 비슷(+0.2%)", r2s `ticker-CRM` "매출이 예상과 비슷" | — |
| N4-04 | 밸류에이션 뜻 낱말 머리에 | DONE | r2s CRM/NVDA/PATH "같은 업종 n곳 중 … 번째로 낮" ; n5 KO "이익 대비 가격 부담 무거운 편" | — |
| N4-05 | 판정 문장 셋 | DONE | n5 `fundamental-CRM` "재무는 튼튼한 편, 값은 동종보다 싼 편, 이번 실적은 엇갈린 편입니다" | — |
| N4-06 | EPS 일회성 표시(CRM 2026-07) | DONE | `quarter-read.js oneOffQuarters`; n5 `ticker-CRM-overview` "2026-07 분기 일회성 이익 포함" | — |
| N4-07 | 조사 글 화해(watch/guidance/decide→결과, 부문 막대) | PARTIAL | `story-reconcile.js`; n5 `ticker-CRM-outlook` 한 항목만 "→ 12/2 잉여현금흐름 15억 달러"; NVDA 막대 1,076억(11/17) | n5 `ticker-NVDA-outlook` "Q3 FY2027 가이던스 1,080억 달러의 결과는 2026-11-17에 나온다." 그대로. 산문(co-text)·쟁점 표 칸도 화해 대상에 넣을 것 |
| N4-08 | 부문 nameKo, 계약 검사 | PARTIAL | `segment-names.js`(435개, 'Agentforce Apps' 포함), `ci-company-profile-contract-check.mjs` +12 | r2s(00:02) CRM·MDB 막대가 영어("Agentforce Apps (구독·지원)", "Enterprise Advanced 및 기타 구독 (구독 - Atlas로 계산)"). 코드가 00:04에 바뀌었으니 다시 재생할 것 |
| N4-09 | 274 프로필 재조사 | OWNER-DECISION | — | — |
| N4-10 | NVDA 원인 누락 | DONE | r2s `ticker-NVDA` "의회 청문회·AI 칩 규제·조사 소식에 내렸습니다" | — |
| N4-11 | 삼성: 12/3 종가·외국인·종가 막대·밸류 | PARTIAL | r2s `ticker-005930.KS` "12/2 종가 +1.19% … 12/3 코스피는 +3.2%였습니다" | 12/3 종가는 생산자 수정(ops2/07)이 돈 뒤에 들어온다. PER·PBR은 원천이 없고, 종목별 외국인 수급도 없다 |
| N4-12a | 포트폴리오 하루 문장 | DONE | n5 `portfolio-seeded` `#pf-day` | — |
| N4-12b | 행마다 원인 | DONE | 같은 파일 NVDA "의회 청문회…", CRM "장전 -9.0%" | 005930 행은 원인 없이 "시세 대기" |
| N4-12c | 위험 한 줄 얼굴에 | DONE | `#pf-risk-line` | — |
| N4-12d | "합계 대기" 수정 | DONE | "37.2% (달러 안)" | — |
| N4-12e | 폰 숫자열 이름표 | CANNOT-VERIFY-LOCALLY | 기록 n4/05가 스크린숏 확인을 주장 | outline 글자로는 data-label을 볼 수 없다 |
| N4-13a | 스크리너 머리(조건과 이유) | DONE | n5 `screener-candidates` "균형 상대 순위: …지금 시장 상태는 '부담 우세'…" | — |
| N4-13b | 사후 검증 결론 위로 | DONE | n5 `screener-validation` `p.scr-vh-conclusion` | — |
| N4-13c | 행마다 이유 낱말 | DONE | "저변동·퀄리티 강함" | — |
| N4-13d | 돌파 대기 한국어 머리·섹터 | DONE | "돌파 가격까지 틀렸을 때 손실 폭 … TRV금융" | — |
| N4-14 | AI 칩 화면 상태로 | CANNOT-VERIFY-LOCALLY | `screen-questions.js` 'ticker-good-down'·'ticker-reported'·'portfolio-day' | 패널 재생 outline 없음 |
| N4-15 | 달력 결과 값으로 결과 줄(brief 없는 회사) | PARTIAL | 기록 n4/01 reportedCalendarRow | n5 `ticker-BF-B` "실적 12/3(목) 장 시작 전 … 발표됨"만 |
| N4-16 | 다음 분기 매출 예상치 | OWNER-DECISION | — | — |

### 2.5 N5 쉬운 말 층

| id | 요구 | 상태 | 근거 | 남은 것 |
|---|---|---|---|---|
| N5-01 | display-names·term-marks 얼굴 이름·풀이(칩·표 머리·카드 제목), 단위 %p | PARTIAL | `face-terms.js`(47줄, lazy), `term-marks.js` td 표시, 오늘 칩 "+0.03%p" | 얼굴 bp 대략 48회(12/3b 117회): r2m `signal-now` "351bp … 부담까지 +30bp", `macro-topics` 전반, `briefing` hero "미 10년 +3bp" |
| N5-02 | 사전 집계 용어 처리 | PARTIAL | 데스크톱 얼굴 대략 집계(전/후): 템플릿 12→0, 켜짐 6→0, 가이던스 66→33, 중앙값 51→36, 비GAAP 19→12, SOFR 12→4, cRPO 8→8, 배수 압축 8→16 | cRPO·ARR·DSO·ACIE(종목 쟁점), "희석 EPS, 비GAAP"(재무 공시), "배수 압축·층·고리"(테마 AI), "가격×추정"·"섹터 회전(약 50일)"(테마 표 머리) |
| N5-03 | 못 한다·수집 사정·내부 표지 → 접힘 | PARTIAL | 기록 n5/01 | 남은 얼굴 문장 목록은 §3 열 7과 P0-6 |
| N5-04 | 새 검사: 풀이 없는 용어 0, 머리 없는 보기 0, AI 비움 머리 네 요소 | PARTIAL | `ci-screen-structure-check.mjs --face-words`, `screen-structure.mjs collectFaceWords/faceWordFailures` | qa-pipeline·CI 미등록, 실행 결과 없음. "네 요소"는 검사하지 않는다(문장 형식만) |

### 2.6 v60.85에서 넘어온 열린 항목·배포 뒤 확인·소유자 결정

| id | 요구 | 상태 | 근거 / 남은 것 |
|---|---|---|---|
| O-01 | 오늘 머리 위계(18px) | PARTIAL | `responsive.css` 머리 28px(폰 18px). 스크린숏 확인 기록 없음 |
| O-02 | 왜 행 "보도" 두 번 | PARTIAL | `home-face.js` `/(?:^\|\s)보도$/`. 렌더 행이 몽고DB 하나뿐이라 확인할 수 없다 |
| O-03a | 브리핑 높이 3.7→3 | PARTIAL | r2m `briefing` screens=3.05(데스크톱). 폰 미측정 |
| O-03b | 금리 탭 첫 화면 숫자 22(기준 15) | CANNOT-VERIFY-LOCALLY | 브라우저 측정 필요 |
| O-03c | `rebuilt` 밖 상태 23개 | NOT DONE | `scripts/screen-structure-baseline.json` rebuilt 26개는 HEAD와 같다. 지금은 54개 중 28개가 rebuilt 밖 |
| O-04 | 부호·자릿수 "S&P 500 0.0%" | PARTIAL | 브리핑 폰은 "-0.04%"로 고쳐졌다. r2m `sentiment` "12/2 종가 0.0%", `news-releases` "S&P 500 0.0%"는 남음 |
| O-05 | 폰 최장 작업 1,202ms | CANNOT-VERIFY-LOCALLY | 측정 없음 |
| O-06 | 지연 로딩 후보(legacy-screen-bridges 동기 전역) | DONE | `legacy-screen-bridges.js` 동적 import(기록 ops2/01) |
| O-07 | 한국 12/3 가격 누락(refresh-screener 4회 실패) | CANNOT-VERIFY-LOCALLY | 원인 수정 ops/01. 생산자 실행 뒤 확인 |
| O-08 | ETH 열, SKEW·MOVE·VIX9D 지연 | PARTIAL | `history.mjs` eth, `market-calendar.js` US_CASH_INDEX. ETH 열은 HANDOFF B의 소유자 결정 항목이었는데 결정 없이 넣었다 |
| O-09 | `facts.js` 이름표 "나스닥100","반도체(SOXX)","러셀2000" | NOT DONE | `facts.js:37-38` 그대로 |
| O-10 | 반영성 브라우저 기준선 갱신·CI 주기 | PARTIAL | `reflection-browser-baseline.json` 변경. 주기는 소유자 결정 |
| O-11 | 약한 검사 P2833·P2834·P2841 | DONE | `unit-cases/term-marks.mjs`, `ci-architecture-browser-check.mjs`, `ci-version-check.mjs`+`lib/bump-sandbox.mjs`. 기록이 옛 코드에서 실패를 재현했다고 적음 |
| O-12 | CI·배포·daily·kr-investor-flows·code-properties·property-alert | CANNOT-VERIFY-LOCALLY | push 뒤 |
| O-13 | 비트코인 12/3 행, SOX·NDX 제시간 | CANNOT-VERIFY-LOCALLY | 생산자 |
| O-14 | 실화면(종목 머리, 한국 종목, 두 통화, 한국 참여도, AI 채팅) | CANNOT-VERIFY-LOCALLY | 라이브 |
| O-15 | 다섯 화면 rebuilt 되돌림(home, breadth, sentiment, charts-indexes, fxbond-rates) | NOT DONE | rebuilt에 없음. 고정·실제 자료 양쪽으로 측정한 기록도 없음 |
| O-16 | CI 고정 자료 조건으로 한 번 더 | CANNOT-VERIFY-LOCALLY | push 전 절차 |
| O-17 | AI 공급자 크레딧 | OWNER-DECISION | — |
| O-18 | brief 밖 실적 종목 결과 줄 | PARTIAL | N4-15와 같음 |
| O-19 | 스크리너 행 한 세션 뒤처짐(AES) | PARTIAL | AES·TECH 유니버스 제거(ops2/06, `public-data/screener-universe.json` 수정). I4 "behind" 40건 기준선은 확인하지 않음 |
| O-20 | 고정 자료 재고정 시 sweep 기준선 같은 커밋 | CANNOT-VERIFY-LOCALLY | 커밋 절차 |
| O-21 | watchdog 크레딧 실패 | OWNER-DECISION | — |
| O-22 | 한국 기준금리 "기한 지남 10/22" | PARTIAL | `korea-policy.js` basis 수정. 라이브 미확인 |
| O-23 | 미확인 생산자·라이브 항목 | CANNOT-VERIFY-LOCALLY | — |
| OD-1 | 매출·지표 예상치 수집원 | OWNER-DECISION | — |
| OD-2 | 프로필 재조사 주기 | OWNER-DECISION | — |
| OD-3 | 채팅 도구 12개 한도, 새 도구 없이 | DONE | `market-tools.js` 1줄, 새 도구 없음 |

### 2.7 DESIGN 6.1 규칙·6.2 검사

| id | 요구 | 상태 | 근거 / 남은 것 |
|---|---|---|---|
| R1 | 모든 머리가 AI 없이 무슨 일—왜—그래서—다음 | PARTIAL | "왜"가 없는 머리: `fxbond-assets`(3개월 순위), `themes-map`(평균 -0.03%), `theme-kr-semi`, `macro-summary`. "다음"이 있는 머리는 breadth·macro-releases·signal-story 정도 |
| R2 | 한 사실 한 소유자, 소유자 넷 | PARTIAL | 넷 모두 존재. 테마 조립기가 틀린 문장을 냄(N3-01). §4 충돌 남음 |
| R3 | 원인은 자료, reactionReason, "보도는 …전합니다" | PARTIAL | CRM만 확인. MDB 이유 없음. 비트코인 회귀 |
| R4 | 반대로 읽히는 이웃 블록은 잇는 절, 표로 강제 | PARTIAL | 8쌍. 표 밖 충돌이 남음(§4: fx 외국인, themes-ai 신용 고리, NVDA 쟁점, 매크로 "다음") |
| R5 | 첫 등장 풀이, %p, 한국어 부문·섹터 이름 | PARTIAL | N5-01·02, N4-08 |
| R6 | 같은 양 다른 날짜 값 하나 | PARTIAL | 10년 해결. `macro-topics` 하이일드 "351bp"·"3.51%"·"8.42%" 세 형태 |
| R7 | "지금"은 나이 한도 안 | PARTIAL | N1-07 |
| R8 | 못 한다·수집 사정·내부 표지 없음 | PARTIAL | §3 열 7 |
| R9 | 지난 일정은 결과로 | PARTIAL | 테마는 해결. NVDA 쟁점 "결과는 11/17에 나온다", BF-B "발표됨" |
| R10 | 매수·매도 지시 없음, 지어낸 수치 없음, 얼굴 접기 없음, 출처 없음, 3~5줄 | DONE | 제어문자 검사 통과. 지시 문구 없음("이 조건으로 매수 기록 시작"은 기록 버튼) |
| C1 | 머리 없는 보기 0 | PARTIAL | 게이트 미등록. 렌더상 머리 약하거나 없음: `news-main`(label), `fxbond-assets`(label), `themes-map`, `ticker-*-outlook`, `fundamental-005930.KS` |
| C2 | 충돌 쌍 잇는 절 없음 0 | DONE | narrative-bridges 통과 |
| C3 | 풀이 없는 용어 0(렌더) | PARTIAL | `--face-words` 구현됐지만 실행·등록 안 됨 |
| C4 | 40자 이상 문장 화면 간 복제 0 | NOT DONE | 다리·인용 문장이 두 화면에 같은 글자로 선다(§4-A). 기존 검사가 이를 잡는지 기준선을 다시 돌려 봐야 한다 |
| C5 | AI 비움 재생에서 머리 네 요소 | NOT DONE | 검사는 "한 문장인가"만 본다(`headSentence`) |

### 2.8 검토 A (오늘·브리핑·뉴스·시장 상태·시장 폭·투자 심리)

| id | 결함·제안 | 상태 | 근거 / 남은 것 |
|---|---|---|---|
| A-X1 | 한 문장 6블록 반복 | PARTIAL | 오늘 머리 = 브리핑 hero |
| A-X2a | 비트코인 원인 | NOT DONE (회귀) | N1-04b |
| A-X2b | 세일즈포스 원인 | DONE | r2m `home` |
| A-X2c | AI 업계 소식 0건 | PARTIAL | r2m `news-main` "보도가 이어진 주제는 양자 암호 위험·AI 업계 소식입니다." 묶음 띠·행 없음 |
| A-X2d | 고용보고서를 금리·판정에 연결 | PARTIAL | `macro-releases` 갈림 문장. 오늘·브리핑·시장 상태 지금에는 없음 |
| A-X3 | 블록 간 모순 | DONE | N1-06 |
| A-X4 | 회전 반쪽 | DONE | N1-05 |
| A-X5 | 08:30 "지금", 청문회 막다른 문장 | PARTIAL | 08:30 재생 없음 |
| A-X6 | 뉴스 꼬리표 | DONE | N1-08 |
| A-H1 | 확인 상승일·재진입 조건·FTD 쉬운 말 | PARTIAL | "반등 확인 신호(FTD)" 풀이. 단계 이름 그대로 |
| A-H2 | "(종가 대비 -8.5%)" → "지금보다 8.5% 아래" | NOT DONE | r2m `home` 그대로 |
| A-H3 | +3bp → +0.03%p | DONE | 오늘 칩 |
| A-H4 | "테마 종목 전체" → "추적 종목 가운데값" | NOT DONE | r2m `home` `#home-flow` |
| A-H5 | "미국 요인 6개 중 부담 3개" 뜻 낱말 | NOT DONE | 칩 그대로. 시장 상태는 "시장 상태 요인 6개 중 부담 3개"로 이름도 다르다 |
| A-H6 | 둘째 머리 문장(원인+자리 바꿈) | PARTIAL | 머리 둘째 문장은 판정 묶기. 원인은 없다 |
| A-H7 | 왜 행 원인·영향 | NOT DONE (회귀) | 한 행만 |
| A-H8 | 세일즈포스 행 이유 | DONE | `#home-ahead` |
| A-H9 | 판정 묶기 | DONE | "하루는 버텼지만 추세·금리·유가와 달러가 부담이라 판정은 '부담 우세'입니다." |
| A-H10 | 오늘 밤 줄 고용 갈림 | PARTIAL | "다음 확인은 12/3 젠슨 황 상원 공개 청문회입니다." 고용 갈림 없음 |
| A-H11 | 폰 머리 위치(y=0.88) | DONE | r2m `home-phone` 머리 y=0.35 |
| A-B1 | "확인 신호 4개 중 2개/풀립니다/중심 변수" | DONE | 브리핑 해설에서 사라짐 |
| A-B2 | 가이던스 좋다/나쁘다 | DEFERRED-BY-DATA | 컨센서스 없음 |
| A-B3 | 실질금리 문장 쉬운 말 | DONE | 해당 문장 삭제 |
| A-B4 | 자산 줄 해독 불가 | DONE | "나스닥 종합 -0.4% 코스피(12/3) +3.2%"(비트코인은 빠짐) |
| A-B5 | 고용 게이지 축 이름 | NOT DONE | "급랭 완만 과열 +16.5만 5만 7.5만 20만" 그대로 |
| A-B6 | 해설 네 문장, hero 반복 삭제 | PARTIAL | 해설은 "큰 움직임 뒤에는 몽고DB 실적이 있었습니다." + 판정 문장. 어디로·다음 절 없음. n1의 원인 셋이 하나로 줄었다 |
| A-B7 | 소프트웨어 묶음 줄 | NOT DONE | — |
| A-B8 | 전망 열 상향/하향 | DEFERRED-BY-DATA | — |
| A-B9 | 고용 게이지 설명 | NOT DONE | — |
| A-B10 | 스노우플레이크 이유 | NOT DONE | 브리핑 표에 이유 없음(종목 머리에는 있음) |
| A-B11 | 10년 +18bp를 실적·판정에 연결 | NOT DONE | `#briefing-read-points` 그대로 |
| A-S1 | 부담 우세 풀이 | DONE | `#regime-head-read` |
| A-S2 | 축 거리 쉬운 말 | NOT DONE | 보드 "중립까지 -2%p", "양호까지 -0.4pt" |
| A-S3 | 조건 2 분리 | DONE | — |
| A-S4 | 금리 읽기 하나 | DONE | — |
| A-S5 | "고용보고서가 바꾸는 것" | NOT DONE | 링크만 |
| A-S6 | 351bp/+30bp, "돈의 방향 업종별로 엇갈림", "매도 소진·회복 조건", 기저율 문장, 레이더 단위, "판정 합계 밖" | NOT DONE | r2m `signal-now` 모두 그대로 |
| A-T1 | "무슨 일이 있었나" 맨 위로 | NOT DONE | y=3.2 |
| A-T2 | 달러 급등 강등·한국 미해당 | DONE | — |
| A-T3 | 시나리오마다 한 줄, 기저율 접기 | NOT DONE | "101번 중 58번", "시장 가격 같은 방향 비용이 작은 쪽" |
| A-T4 | 고용 갈림 | PARTIAL | 머리에 "다음 갈림길"만 |
| A-T5 | SOFR/중앙값 → 예금 금리 | NOT DONE | n5 `signal-story` SOFR |
| A-K1 | 12/3 가격 옆 12/2 수급 | PARTIAL | "투자자별 매매·종목 참여도 12/2 기준" 표기 |
| A-K2 | 5거래일 기준 하나 | NOT DONE | "+17.1%"(12/3) vs "12/2까지 5거래일 코스피 +13.9%" 같은 화면 |
| A-K3 | 주도 종목 이름 | NOT DONE | — |
| A-K4 | 수출 +100% 뜻 낱말 | NOT DONE | — |
| A-K5 | -39.5% → "6월 고점에서 아직 40% 아래" | NOT DONE | — |
| A-K6 | 미국 반도체와 엇갈림 이름 | PARTIAL | `themes-korea`에만 |
| A-K7 | 선물 줄 다시 쓰기 | DONE | "…미국 정규장이 이 상승을 지켜 주는지 확인할 차례입니다" |
| A-K8 | 08:30 "고유 요인" 내용 | CANNOT-VERIFY-LOCALLY | 08:30 재생 없음 |
| A-BR1 | 머리 | DONE | — |
| A-BR2 | 구조 블록 화해 | DONE | 머리 다리 |
| A-BR3 | 표지 이름 | DONE | "신호 없음" |
| A-BR4 | 셋업 보드 풀이 | DONE | "상승 추세 조건" |
| A-BR5 | 그날 상승 비율 | NOT DONE | 입력으로만 쓰이고 얼굴에 없음 |
| A-BR6 | "(참고)", "HY 확대와 변동성 스트레스", "반증", "조건 충족 1/3, 아직 성립 아님" | NOT DONE | 그대로 |
| A-SE1 | 머리 문장 | DONE | — |
| A-SE2 | 냉각 이름·72% | DONE | — |
| A-SE3 | 시장 폭·판정 잇는 문장 | NOT DONE | — |
| A-SE4 | 자금 흐름 so-what 또는 접기 | NOT DONE | "11/18 갱신 전" 6회 |
| A-SE5 | 비율 풀이, "164거래일", "정크본드 수요 3", "3년 순위" | NOT DONE | — |
| A-NW1 | 92% 줄 위로 | DONE | r2m `news-releases` 머리 |
| A-NW2 | 중요 카드 한국어 요약 | PARTIAL | "채권·환율 해외 보도" 같은 일반 이름표 |
| A-NW3 | brief별 "왜 이렇게 반응" | NOT DONE | CRM brief "결과와 반대 방향의 반응: 장전 -9.0%." 이유 없음 |
| A-NW4 | AI 업계 묶음 띠 | PARTIAL | 머리 한 줄 |
| A-NW5 | 시황 자동 요약 교체 | NOT DONE | "주요 지표는 직전 회차와 같은 값이었고…" 그대로 |
| A-NW6 | "희석 EPS, 비GAAP", "결과와 반대 방향", "선반영", "원문 정리" | PARTIAL | 뉴스 EPS는 "주당순이익(일회성 항목 제외)". 나머지 그대로 |

(검토 A의 구조 권고 1~5는 N1·N5 행과 같아 따로 세지 않았다.)

### 2.9 검토 B (매크로·금리와 환율·차트·테마)

| id | 결함·제안 | 상태 | 근거 / 남은 것 |
|---|---|---|---|
| MS1 | 넷이 어느 넷인지 | DONE | — |
| MS2 | SOFR−IORB 쉬운 말 | DONE | "단기 자금 시장이 빡빡합니다 — …" |
| MS3 | 실업률 문장 | DONE | "고용이 버텨…" |
| MS4 | 하이일드 %p 문장 | PARTIAL | 매크로 카드는 해결. 시장 상태 보드는 bp |
| MS5 | VIX 문장 | DONE | "불안은 보통 수준입니다" |
| MS6 | 사분면 "지금, 보류" 다시 쓰기 | NOT DONE | "기준선 근처, 방향 보류" 그대로 |
| MS7 | 밸류에이션 압력 문장 | DONE | — |
| MS8 | 2년물 +0.96%p 쉬운 말 | NOT DONE | "기준금리 대비 +0.96%p" |
| MS9 | 소비심리 상태어 | PARTIAL | "소비는 늘었다기보다 버티는 정도" |
| MS10 | 사슬 한 문장 | DONE | — |
| MS11 | 다음 발표 결과 표 | PARTIAL | 요약은 여전히 "다음 발표는 ISM 서비스업 지수입니다" 목록 |
| MS12 | 유가·달러 분리 | DONE | — |
| MS13 | 사분면 판정을 머리 둘째 절로 | NOT DONE | — |
| MS14 | 세션 문장이 차트에 반복 | DONE | 차트 머리 교체 |
| MT1 | 신용 머리 | DONE | — |
| MT2 | 얼굴 단위 %p | NOT DONE | "351bp", "+30bp", "381bp" |
| MT3 | 규칙 문단 → 방법 접힘 | NOT DONE | "CCC와 하이일드의 60관측 확대 차이가 150bp 미만으로…" 얼굴 |
| MT4 | "등급별 번짐 조용" | NOT DONE | — |
| MT5 | "자체 기록 상위 10%", "금융여건 지수" 풀이 | NOT DONE | — |
| MT6 | 한 양 세 형태 | NOT DONE | 351bp / 3.51% / 8.42% |
| MT7 | 테마 AI 같은 문장 | DONE | — |
| MT8 | "다음: 자금 배관" 쉬운 이름 | DONE | "다음: 단기 자금 시장" |
| MT9 | 장 2~10 검토 | CANNOT-VERIFY-LOCALLY | 재생은 1/10 신용만 찍는다. 아홉 장은 누구도 보지 않았다 |
| MR1 | 발표 보기 자기 머리 | DONE | — |
| MR2 | 구간 띠 한 문장 | NOT DONE | "둔화 조금 높음 끈적함 재가속 +0.29%" |
| MR3 | CPI "계산하지 않습니다" | NOT DONE | 얼굴 |
| MR4 | 금 뜻 | NOT DONE | — |
| MR5 | 고용 먼저 | DONE | — |
| MR6 | 유가·금 → 자산군 | NOT DONE | 발표 보기에 그대로 |
| MR7 | 결과 표(예상치 필요) | DEFERRED-BY-DATA | — |
| FR1 | 금리 머리 | DONE | "…먼 미래 이익에 기대는 성장주 값을 깎는 구간입니다." |
| FR2 | 베어 플래트닝 뜻 | PARTIAL | 모양 풀이만, 시장 해석 없음 |
| FR3 | 샴·TIPS·기간 프리미엄·MOVE·주식위험프리미엄 풀이 | PARTIAL | TIPS="실질금리", MOVE="채권 변동성". 기간 프리미엄·주식위험프리미엄은 뜻 없음 |
| FR4 | 10년 값 셋 | DONE | — |
| FR5 | 네 카드 한 문장 | DONE | — |
| FR6 | 고용 조건 결과 절 | PARTIAL | "고용이 버텨 금리 인하를 서두를 이유가 적습니다" |
| FR7 | 유가 반등 이름 | DONE | — |
| FF1 | 머리 + 외국인 6조 연결 | PARTIAL | 연결 문장은 있지만 머리는 "상쇄했을 수 있습니다" 그대로 |
| FF2 | so-what | NOT DONE | — |
| FF3 | 시나리오 링크 | NOT DONE | — |
| FF4 | "달러 흐름 몫/달러 밖 요인" 쉬운 말 | NOT DONE | — |
| FF5 | 엔/달러 뜻 | NOT DONE | — |
| FF6 | 그 밖 통화 | NOT DONE | — |
| FA1 | 머리 두 절(20일 장세 + 비트코인 사건) | NOT DONE | 머리가 "최근 3개월 가장 강한 자산…"으로 바뀌어 하루 사건이 빠졌다 |
| FA2 | 유형마다 뜻 절 | PARTIAL | 유가 행만 |
| FA3 | 대기 표지 삭제 | DONE | — |
| FA4 | 상관 문장 | NOT DONE | "60거래일 상관 -0.09, 뚜렷한 관계 없음" |
| FA5 | "실질금리 장세" 이름 | NOT DONE | — |
| FA6 | SOFR 고아 줄 | NOT DONE | "현금성 금리(SOFR) 연 3.99%" |
| FA7 | 코스피 -19.3% 설명 | NOT DONE | — |
| CI1 | 지수 머리 | DONE | — |
| CI2 | 판정 절 | DONE | — |
| CI3 | 카드 한 줄·스윙 하나 | DONE | — |
| CI4 | 꼬리표 이름 | DONE | — |
| CI5 | 코스피 6일째·SOX -2.6% | NOT DONE | — |
| CS1 | 종가 차트 대체 | DONE | — |
| CS2 | 묶음 문장 | DONE | — |
| CA1 | 종목 분석 쉬운 말 | DONE | r2t `charts-analysis` |
| CA2 | 그날 사건(청문회) 연결 | NOT DONE | — |
| TS1 | 요약 머리 | DONE | — |
| TS2 | "5거래일 반도체로 쏠림, 20거래일 보안만 강세." | NOT DONE | 그대로 |
| TS3 | "가격×추정", "섹터 회전(약 50일)", "선도/약화/경계" | NOT DONE | 섹터 표 |
| TS4 | 이유 줄(세일즈포스·몽고DB) | NOT DONE | — |
| TS5 | 단계 어휘 하나 | PARTIAL | N3-03 |
| TS6 | 방어주 주도 설명 | DONE | "선도 단계가 … 경기 방어 성격뿐이라, 시장이 조심스러운 쪽입니다." |
| TS7 | 수소 +43.6% 이유 | NOT DONE | — |
| TM1 | 지도 머리 → 상위 10곳 문장 | NOT DONE | "지도 전체 평균은 -0.03%이고…" |
| TR1 | 1개월 머리 vs 1주 목록 | NOT DONE | — |
| TR2 | 템플릿·베이스 이름 | DONE | "추세 조건 통과"·"바닥 다지기" |
| TR3 | 빈 행 "하드웨어·기기 — —" | NOT DONE | n5 `themes-rank` |
| TSC1 | 시나리오 머리 | DONE | — |
| TSC2 | 해독 불가 문장 | DONE | 사라짐 |
| TSC3 | 카드 세 줄 | NOT DONE | 카드 필드 그대로, "기회비용이 작습니다" |
| TSC4 | 고용 줄 | NOT DONE | — |
| TA1 | AI 머리 쉬운 말 | NOT DONE | "조달·할인율 주도 하락 — 주문 숫자 증가, 층 16개 중 13개…" 그대로 |
| TA2 | 신용 고리 정렬 | PARTIAL | N2-09 |
| TA3 | 표 머리 번역 | NOT DONE | "배수 압축", "실적 확인" |
| TK1 | 그날 이야기 위로 | DONE | — |
| TK2 | 6일째 + 외국인·원화 | PARTIAL | 외국인 줄 있음, 6일째 없음 |
| TK3 | 반도체 판정 또는 이유 | PARTIAL | n5 "판정 보류"; r2t(14:40, 작업 중)에서는 사라짐 |
| TK4 | "K-콘텐츠 바뀜 … +26.0%" 이름표 대 숫자 | NOT DONE | r2t `themes-korea` "선도 약화 확인 중 +26.0%" |
| TK5 | "빈도를 말하지 않습니다" | PARTIAL | n5에 있음, r2t(작업 중)에서는 사라짐 |
| TK6 | 카드 줄이기 | NOT DONE | — |
| TD1 | 반도체 왜 | PARTIAL | N3-01 틀린 사건 |
| TD2 | 소프트웨어 왜(세일즈포스·몽고DB) | NOT DONE | "알파벳 계약·제휴" |
| TD3 | 지난/다가오는 실적 분리 | DONE | — |
| TD4 | 한국 상세 자기 자리 | DONE | — |
| TD5 | RRG·단계 문구 하나 | PARTIAL | — |
| TD6 | 그날 -3.1% 문장 | NOT DONE | — |
| TD7 | "분산·혼합 세대 학습…" 해독 불가 | NOT DONE | n5 `theme-semiconductor` |

### 2.10 검토 C (종목·재무 공시·스크리너·포트폴리오·AI)

| id | 결함·제안 | 상태 | 근거 / 남은 것 |
|---|---|---|---|
| CD1 | 좋은 실적·주가 하락 설명(CRM) | DONE | r2s "숫자는 예상보다 좋았는데 주가는 내렸고, 보도는 다음 전망이 기대에 못 미쳤다고 전합니다" |
| CD2 | MDB 이유 | CANNOT-VERIFY-LOCALLY | 생산자 reactionReason 필요 |
| CD3 | 영업현금흐름 -29% 이름 | DONE | "다만 영업현금흐름이 1년 전 대비 -29%입니다" |
| CD4 | GAAP/비GAAP 차이 | NOT DONE | — |
| CD5 | 조사 글 화해 | PARTIAL | N4-07 |
| CD6 | CRM "기록 경신" 제목 | NOT DONE | n5 `fundamental-CRM`, r2m `news-releases` |
| CD7 | NVDA 개요 vs 쟁점 반영 정도 모순 | NOT DONE | "내린 것은 이익이 아니라 주가에 붙는 값" vs "이익 감소를 먼저 반영" |
| CD8 | NVDA 부문 Q2 vs Q3 | DONE | 1,076억(11/17) |
| CD9 | MDB 부문 +35.9% vs +10% | NOT DONE | r2s `ticker-MDB` |
| CD10 | CRM EPS 차이 평균 | DONE | 일회성 분기 제외 |
| CD11 | CRM PER에 투자 이익 | DONE | "일회성 이익 포함" |
| CD12 | 결과 낱말 | DONE | — |
| CD13 | NVDA 원인 | DONE | — |
| CD14 | 삼성 | PARTIAL | N4-11 |
| CD15 | 밸류 뜻 낱말 | DONE | — |
| CD16 | CRM에 SaaS 20일 -15% 맥락 | NOT DONE | 테마 전체 1개월 -5.4%만 |
| CD17 | 포트폴리오 읽기 | DONE | N4-12 |
| CO1 | "희석 EPS, 비GAAP"(종목) | DONE | 재무 공시에는 남음(CF7) |
| CO2 | 가이던스 → 회사 전망 | DONE | — |
| CO3 | 연간 전망 문장 | DONE | — |
| CO4 | 테마 중앙값 문장 | DONE | 칩 "(38종목 중앙값)"은 남음 |
| CO5 | 쟁점 문장 쉬운 말 | NOT DONE | "AI 에이전트 과금이 좌석형 앱의 둔화와 외부 AI 화면화를 앞지르는지" |
| CO6 | 영어 부문 이름 | PARTIAL | N4-08 |
| CO7 | "(구독 - Atlas로 계산)" | NOT DONE | r2s MDB |
| CO8 | SNOW "고객 유지·확장 129%" 등 풀이 | NOT DONE | n5 `ticker-SNOW` |
| CO9 | "계산 보류/자료 없음/순현금 계산하지 않음" | PARTIAL | MDB는 "보유 현금"으로 바뀜. n5 `fundamental-NVDA` "순현금 계산 보류" |
| CO10 | "AI 밸류체인 7층" | NOT DONE | — |
| CO11 | 삼성 "사 주는 곳 Tesla" | NOT DONE | — |
| CO12 | "잉여현금흐름 플러스","순부채" | PARTIAL | 재무 판정 문장은 풀었음. 개요 카드는 그대로 |
| CL1 | 쟁점 용어 풀이 | PARTIAL | 볼 숫자 목록은 콜론 풀이. 표 칸 cRPO·DSO·ACIE 그대로 |
| CL2 | "가격이 가정한 성장" | CANNOT-VERIFY-LOCALLY | CRM 표 칸이 잘려 outline에 없음 |
| CL3 | 추상 이름표 | NOT DONE | — |
| CL4 | 칸 "…" 잘림 | NOT DONE | "Agentforce ARR은…" |
| CL5 | "이 조건으로 매수 기록 시작" 설명 | NOT DONE | — |
| CL6 | 지난 판가름 위 결과 줄 | PARTIAL | 한 항목 |
| CL7 | 쟁점 한 문장 + 오늘 사건 | NOT DONE | — |
| CB1 | 사업: 쟁점 연결 문장 | NOT DONE | — |
| CB2 | 최신 분기 막대 | PARTIAL | NVDA만 |
| CB3 | "미확인" → 접힘 | NOT DONE | n5 `ticker-CRM-business` "이번 조사에서 미확인" |
| CB4 | 영어 제품명 풀이 | NOT DONE | — |
| CB5 | 블록 7개 이하 | CANNOT-VERIFY-LOCALLY | — |
| CF1 | 판정 문장 | DONE | — |
| CF2 | 사건 제목을 수치·반응에서 | NOT DONE | "기록 경신" |
| CF3 | 2026-07 이상치 표시 | DONE | — |
| CF4 | 12/2 분기 EPS 이력 | CANNOT-VERIFY-LOCALLY | — |
| CF5 | 삼성 PER·PBR·동종 | DEFERRED-BY-DATA | 원천 없음(ops2/07) |
| CF6 | 현금 사슬·발생액·듀폰 이름 | NOT DONE | n5 `fundamental-CRM` |
| CF7 | "EPS $3.472", "● SEC 연간 공시", "희석 EPS, 비GAAP" | NOT DONE | 같은 파일 |
| CF8 | 삼성 "확인하지 못했다…상충한다" + DART 막다른 길 | NOT DONE | n5 `fundamental-005930.KS` |
| CS1 | 스크리너 머리 | DONE | — |
| CS2 | 조건 칩 옆 이유 | PARTIAL | 프리셋 원리 한 줄 |
| CS3 | 검증 결론 위로 | DONE | — |
| CS4 | 행 이유 낱말 | DONE | — |
| CS4b | 반대 조건 이름 | NOT DONE | "반대 조건 3" |
| CS5 | 돌파 대기 | DONE | — |
| CS6 | 머리 "918종목 중 912종목 계산, 818종목 순위" | NOT DONE | — |
| CS7 | "백분위 60","자료 84%","비중 20%, 기여 9.8" | PARTIAL | — |
| CS8 | "시총 큰 순" vs "순서" | NOT DONE | — |
| CS9 | 검증 "t 0.05, 12회·\|t\| 2" | PARTIAL | 편도 0.4%로 바뀜, t는 얼굴 |
| CP1 | 하루 문장 | DONE | — |
| CP2 | 행마다 원인(005930 포함) | PARTIAL | 005930 없음 |
| CP3 | 위험 한 줄 | DONE | — |
| CP4 | 합계 대기 | DONE | — |
| CP5 | 한국 행 12/3 종가 | DEFERRED-BY-DATA | 생산자 실행 뒤 |
| CP6 | 폰 숫자열 이름표 | CANNOT-VERIFY-LOCALLY | N4-12e |
| CP7 | "통화 혼합(KRW/USD)" | NOT DONE | — |
| CP8 | S&P 500 대비 문장 | NOT DONE | "S&P 500 -0.04%보다 못했습니다" 없음 |
| CA1 | 화면 상태 칩(종목·포트폴리오·재무·스크리너) | CANNOT-VERIFY-LOCALLY | 코드는 `screen-questions.js`(재무 "재무 튼튼한 편이야?", 스크리너 "백분위가 뭐야?") |
| CA2 | 미국 종목 칩이 티커로 나옴("CRM 실적 어땠어?") | CANNOT-VERIFY-LOCALLY | 렌더 없음 |

### 2.11 HANDOFF(12/01) 열린 항목

| id | 항목 | 상태 | 비고 |
|---|---|---|---|
| HA-1 | 라이브 질문 유형 3 | CANNOT-VERIFY-LOCALLY | 크레딧 복구 뒤 |
| HA-2 | 라이브 질문 4 | CANNOT-VERIFY-LOCALLY | 같음 |
| HB-1 | 차트가 지수에 VCP를 보이는지 | CANNOT-VERIFY-LOCALLY | 라이브 |
| HB-2 | 닛케이·천연가스·구리·ETH 열 | OWNER-DECISION | ETH만 결정 없이 들어감(O-08) |
| HB-3 | fieldMeta 분리 | OWNER-DECISION | — |
| HB-4 | 뉴스·스크리너 지연 로드, CSS cache-first | OWNER-DECISION | 일부 지연 로드는 진행(O-06) |
| HB-5 | 주간 예정 자동 수집 | OWNER-DECISION | — |
| HB-6 | 훅 문구·guard-edit | OWNER-DECISION | 에이전트가 고치지 않음 |
| HB-7a | 브리핑 SOX(머리)·SOXX(본문) | NOT DONE | r2m `briefing` "반도체(SOX)" + "SOXX가 50일선(163)을 되찾는지" |
| HB-7b | 브리핑 한국 줄 날짜 | DONE | "코스피(12/3) +3.2%" |
| HB-7c | 재무 공시 시장 예상 블록 날짜 | CANNOT-VERIFY-LOCALLY | NVDA 사례 미확인 |
| HB-8 | BTC 동률, KRW=X, 새 출처 | OWNER-DECISION | — |
| HC-1 | 속성 반례 9개 | NOT DONE | 의도적 보류 |
| HC-2 | 의도 분류 UNKNOWN | NOT DONE | 의도적 보류 |
| HC-3 | pin drift | DONE | F1로 닫음 |
| HC-4 | today-verdict·clock-shift 미실행 | CANNOT-VERIFY-LOCALLY | — |
| HC-5 | getState 깊은 얼림 게이트 | NOT DONE | — |
| HC-6 | QA-SIGNAL-FACE-01이 옛 화면인지 | NOT DONE | — |
| HD-1 | 핵심 밖 종목 커버리지 | OWNER-DECISION | — |
| HD-2 | ETF·한국 재무 수집 | OWNER-DECISION | — |
| HD-3 | 포트폴리오 점검이 화면 뒤에만 채팅에 | NOT DONE | — |
| HD-4 | 표·세션 기억·^NDX 대체 | NOT DONE | — |
| HD-5 | 절약 모드 | CANNOT-VERIFY-LOCALLY | — |
| HD-6 | 도구 12개 상한 | DONE | 지킴 |
| HE-1 | 도메인 재편·여정·게이트 병합 | NOT DONE | 보류 |
| HE-2 | 워크플로 삭제 후보, data-watchdog | NOT DONE | — |
| HE-3 | 부팅 긴 작업 사전 계산 | NOT DONE | — |
| HE-4 | 북마크 123/407, 교훈 13개, 시장 폭 표지 | NOT DONE | — |
| HE-5 | /retro | DONE | 12/01 실행(메모리 기준) |
| HF-F2 | 지연 JS 예산 정적 게이트 | NOT DONE | ops2/01은 예산만 맞춤 |
| HF-F3b | operations 계약 2단계 | NOT DONE | 전체 CI 통과 뒤 |
| HF-F4 | public-data·Date.now 게이트 | NOT DONE | — |
| HF-F5 | 종류 전체 게이트 요구 | NOT DONE | — |
| HF-F6 | 한 사실 두 곳 계산(화면) | PARTIAL | 소유자 넷으로 일부 닫힘, §4 남음 |
| HF-F7 | 앱 자료를 채팅이 못 읽음 | PARTIAL | stockReportLine이 stock-read-lead를 읽음. 다른 소유자(day-narrative, macro-chain, theme-read)는 채팅 주제 수를 세지 않음 |
| HF-F8 | 라이브 전용 결함 녹화 | NOT DONE | — |

### 2.12 소유자 요청

| id | 요청 | 상태 | 근거 / 남은 것 |
|---|---|---|---|
| OA-a | 글 구조와 설명 파이프라인을 쉽고 빠르게 | PARTIAL | 소유자 넷이 생겼다. 그러나 화면당 남은 전문어와 숫자 문장은 §3 |
| OA-b | 흩어진 자료를 전문적으로 연결 | PARTIAL | 다리 8쌍, 사슬 lead, 환율↔외국인. 테마 원인 오류, fx↔시나리오 어긋남 |
| OA-c | 모든 화면 내용 최적화 | PARTIAL | 검토 A·B·C 182행 중 NOT DONE 93 |
| OA-d | 오늘만이 아니라 전 페이지·탭 | PARTIAL | 아무 묶음도 손대지 않은 보기: 리서치 라이브러리 넷(principles, masters, atlas, guide), AI 패널 본문(칩 제외), 용어집 모달 내용, 포트폴리오 기록·설정 접힘, 매크로 주제 장 2~10(재생 없음), 종목 사업 보기(부문 이름 외), 뉴스 전체 보기(꼬리표 외) |
| OA-e | 매일 모든 화면 시장 반영 확인 | PARTIAL | 12/3 22:50 한 시각만 재생. 08:30·장중·12/4~5 실제 자료 재생 없음. `theme-kr-semi`는 12/3 밤에 "12/2 한국 종가 기준"(생산자 실패 여파) |
| OA-f | 덧대기 아닌 구조 재구성 | PARTIAL | 새 소유자 넷+조립기 삭제. 하지만 src 순증 1,562줄. 머리 문장은 여전히 화면별 파일이 조립한다(macro-board, rate-hub, krw-read) |
| OA-g1 | 이모지 없음 | DONE | `ci-control-char-check` 통과 |
| OA-g2 | 출처 얼굴 밖 | DONE | outline 얼굴에 공급자 이름 없음(보도 링크만) |
| OA-g3 | 얼굴 접기 없음 | DONE | 접힘은 원자료·방법·출처뿐. 한국 테마 상세 접힘 제목 "지금은 국내 장중 시세가 없어…"는 R8 위반 |
| OA-g4 | 교과서 어조 없음 | PARTIAL | r2m `sentiment` "'빠른 냉각'은 최근 오름 속도와 변동이 자기 평소보다 낮다는 뜻이고", 스크리너 머리 "여러 팩터를 섞어 … 줄을 세웁니다" |
| OA-g5 | 화면 이름 매크로 | DONE | — |
| OA-g6 | 미국 먼저 | DONE | — |

## 3. 화면 × 요구 분류 행렬

열: ①머리 문장 하나 ②머리 숫자 2개 이하 ③AI 비면 규칙 문장 ④잇는 문장 ⑤숫자 3개 넘는 문장 없음 ⑥풀이 없는 용어 없음 ⑦"못 한다·대기·수집" 문장 없음 ⑧12/3 22:50 세션 반영 정확. O=충족, △=부분, X=미충족, ?=렌더 근거 없음.

| 보기 | ① | ② | ③ | ④ | ⑤ | ⑥ | ⑦ | ⑧ | 근거 메모 |
|---|---|---|---|---|---|---|---|---|---|
| 오늘 | O | O | O | O | X | △ | O | X | 오늘 밤 CRM 줄 숫자 4개. 왜 행 1개, 비트코인 없음 |
| 브리핑 | △ | O | O | △ | O | X | O | X | hero가 오늘 반복. "+3bp", SOX/SOXX. 비트코인 없음 |
| 시장 상태 › 지금 | O | O | O | O | △ | X | X | O | 351bp, -0.4pt, "판정 합계 밖" |
| 시장 상태 › 시나리오 | O | O | O | O | X | X | △ | O | "101번 중 58번(57%), 평소 64%", SOFR |
| 시장 상태 › 한국 | O | O | O | O | O | △ | O | △ | 5거래일 17.1 vs 13.9, 수급 12/2 |
| 시장 폭 | O | O | O | O | X | X | O | O | "66%60%까지 -6%p 5일 +9.7%p, 20일 -1.0%p", HY·반증 |
| 투자 심리 | O | O | O | O | X | X | X | △ | 온도 막대 줄, "11/18 갱신 전"×6, "0.0%" |
| 뉴스 › 주요 | △ | O | O | X | O | △ | O | X | 머리가 label 표시. 사건 1행 |
| 뉴스 › 발표 | O | O | O | X | X | X | X | O | "13건 중 12건 (92%) 16건 중 14건 (88%)", "자료 없음" |
| 뉴스 › 시황 | △ | O | O | X | O | O | X | O | 자동 요약 문장 내용 없음 |
| 뉴스 › 전체 | X | — | — | X | O | △ | O | O | 꼬리표만 손댐 |
| 매크로 › 요약 | O | O | O | O | O | △ | X | O | "지금, 보류" |
| 매크로 › 주제(신용) | O | O | O | O | X | X | △ | O | 규칙 문단, bp. 장 2~10 ? |
| 매크로 › 발표 | O | O | O | △ | O | X | X | O | CPI "계산하지 않습니다" |
| 금리와 환율 › 금리 | O | X | O | O | △ | △ | X | O | 머리 숫자 3. "공식 곡선은 … 늦게 공표" |
| 금리와 환율 › 환율 | O | O | O | O | X | X | O | O | 원화 분해 문장 숫자 4개 |
| 금리와 환율 › 자산군 | X | O | △ | △ | X | X | O | X | 머리가 label, 하루 사건 없음 |
| 차트 › 지수 | O | X | O | O | X | △ | O | △ | 머리 숫자 4. "1985년 이후…35번 가운데 21번째" |
| 차트 › 종목 | O | O | O | △ | O | O | O | O | — |
| 차트 › 분석 | O | O | O | X | O | O | O | O | 청문회 연결 없음 |
| 테마 › 요약 | O | X | O | △ | O | X | O | O | 머리 숫자 5 |
| 테마 › 지도 | X | X | △ | X | O | O | △ | O | 평균 문장. "회색으로 두고 계산에서 뺐습니다" |
| 테마 › 순위 | O | X | O | X | O | X | O | △ | 1개월 머리 vs 1주 목록 |
| 테마 › 시나리오 | O | O | O | △ | X | X | △ | O | 카드, SOFR, "미충족" |
| 테마 › AI 공급망 | O | X | O | △ | X | X | O | O | 배수 압축·층·고리 |
| 테마 › 한국 | O | △ | O | O | O | △ | △ | O | r2t 작업 중 |
| 테마 상세(미국) | O | O | O | X | O | △ | O | △ | 왜 문장 원인 오류 |
| 테마 상세(한국) | △ | O | O | X | O | O | X | X | "12/2 한국 종가 기준", 접힘 제목 |
| 종목 › 개요 | O | X | O | O | X | X | △ | △ | KO·SNOW·BF-B 옛 머리 줄(숫자 5+), 영어 부문 |
| 종목 › 쟁점과 전망 | X | — | X | X | X | X | △ | X | NVDA "결과는 11/17에 나온다" |
| 종목 › 사업 | ? | ? | ? | X | ? | X | X | △ | "미확인" |
| 재무 공시(미국) | O | X | O | △ | X | X | X | O | 현금 사슬, "순현금 계산 보류" |
| 재무 공시(한국) | X | — | X | X | O | O | X | △ | "확인하지 못했다" |
| 스크리너 › 순위 | O | O | O | △ | X | X | O | △ | 머리 칩 3 카운트, 한국 행 12/2 |
| 스크리너 › 사후 검증 | O | X | O | X | X | X | △ | O | t 값 |
| 포트폴리오(보유) | O | O | O | △ | O | △ | X | △ | "시세 대기", 005930 가격 없음 |
| 포트폴리오(빈) | O | O | O | — | O | O | O | — | — |
| 리서치 라이브러리(원칙·대가·지도·도움말) | ? | ? | ? | ? | ? | ? | ? | — | 아무 묶음도 손대지 않음. 재생 없음. face-words 머리 검사 면제 |
| AI 패널 | ? | — | — | — | ? | ? | ? | ? | 칩 코드만 바뀜 |
| 용어집 모달·설정 | ? | — | — | — | ? | ? | ? | — | 지연 로드만 바뀜 |
| technical(차트 별칭) | — | — | — | — | — | — | — | — | 차트를 따름 |

**어떤 묶음도 손대지 않은 보기:** principles, masters, atlas, guide, AI 패널 본문, 용어집 모달 내용, 포트폴리오 기록·설정 접힘, 매크로 주제 장 2~10(코드 SO_WHAT 표는 바뀌었지만 렌더를 본 사람이 없음).

## 4. 남은 화면 간 충돌

A. 같은 글자 반복(DESIGN 6.2 "40자 이상 복제 0" 위반)
1. 오늘 머리 = 브리핑 hero: "12/2 미국 정규장 주도주는 내렸지만 종목 다수는 올라, 시장 전체는 버틴 날입니다."
2. 오늘 자금 쏠림 = 시장 폭 머리: "지수를 누른 것은 주도주였고 나머지 종목은 넓게 올라, 위험 회피보다는 자리 바꿈에 가깝습니다."
3. 매크로 요약 사슬 lead = 금리와 환율 › 자산군 유형 줄: "유가는 한 달 새 9.5% 내렸는데(최근 5일은 6.0% 반등) 장기 금리는 올랐습니다. …"
4. 매크로 주제 신용 = 테마 › AI 공급망 머리: "시장 전체 신용은 보통이지만, 최하위 등급(CCC)은 … 사상 최고입니다."
5. 시장 상태 › 시나리오 = 시장 상태 › 한국: "달러는 올랐지만 원화는 강하고 외국인은 사고 있어…"
DESIGN 6.1-2(인용)와 6.2(복제 0)가 서로 부딪친다. 인용을 한 줄 요약+링크로 할지, 복제 검사에서 소유자 인용을 허용할지 정해야 한다.

B. 같은 사실, 다른 말·숫자
6. 판정 요인 이름: 오늘 "미국 요인 6개 중 부담 3개" vs 시장 상태 "시장 상태 요인 6개 중 부담 3개".
7. 동종 수: 종목 CRM "같은 업종 9곳 중 … 4번째" vs 재무 공시 "같은 업종 8개 회사 중앙값 24.4배".
8. NVDA: 개요 "내린 것은 이익이 아니라 주가에 붙는 값" vs 쟁점 "이익 감소를 먼저 반영".
9. 반도체 하락 원인: 오늘·브리핑·종목은 엔비디아 청문회, 테마 상세는 "마이크론 실적 발표가 누르는 쪽". 소프트웨어: 종목·오늘은 세일즈포스 전망, 테마 상세는 "알파벳 계약·제휴".
10. 외국인과 원화: 시나리오·한국 "원화는 강하고 외국인은 사고 있어"(5거래일) vs 환율 "외국인은 같은 20거래일 코스피를 순매도했는데 … 원화를 움직인 힘은 주식 자금 밖에 있습니다". 기간이 다른데 그 사실을 말하지 않는다.
11. 코스피 5거래일: 시장 상태 › 한국 차트 "+17.1%"(12/3) vs 같은 화면 연결 차트 "12/2까지 5거래일 +13.9%".
12. 신용: 테마 › AI 머리 "CDS 사상 최고" vs 같은 화면 고리 "4 신용 가격 변화 없음".
13. 반도체 종목 수: 종목 머리 "49종목 중앙값" vs 테마 "반도체 50".
14. 유틸리티: 테마 시나리오 "후행 지속 +0.5%" vs 섹터 표 "XLU 유틸리티 약화 +3.7%p" vs 순위 표 "+2.2%p" vs 오늘 "돈은 … 유틸리티로 옮겨 갔습니다".
15. 10년 금리 단위: 오늘 "+0.03%p" vs 브리핑 "+3bp".
16. "다음": 오늘 "다음 확인은 12/3 젠슨 황 상원 공개 청문회", 매크로 요약 "다음 발표는 ISM 서비스업 지수", 매크로 발표 "고용보고서 발표가 다음 갈림길".
17. S&P 500 하루: 오늘·브리핑 "-0.04%" vs 투자 심리 타일 "0.0%".
18. 실적 제목: 재무 공시·뉴스 "세일즈포스 3분기 매출·마진·현금흐름 기록 경신" vs 종목 "영업현금흐름 -29%", 장전 -9.0%.

## 5. 게이트: 옛 코드에서 실패하는 것과 없는 것

옛 코드에서 실패하는 검사가 있는 새 동작:
- 조립기 삭제, 다리 8쌍 고정 자료, 절 단일 인용, 절에 숫자 없음: `ci-narrative-bridges-check.mjs`(contracts 등록).
- 일회성 분기, 조사 화해 규칙, 위험 줄, 스크리너 이유 낱말·머리, 차트 머리·카드 줄·묶음·하락 깊이: `ci-esm-core-unit-check.mjs`의 v60.86 단정들.
- 테마 문장 규칙(가격×전망, 수치 3개 이하): `scripts/unit-cases/theme-read.mjs`.
- 뉴스 C3.ai·월간 매출 분류: `unit-cases/ai-leader-events.mjs:23-26`.
- 동종 밸류 낱말: `unit-cases/stock-face-heads.mjs`.
- 부문 한국어 이름 강제: `ci-company-profile-contract-check.mjs`(+12줄).
- P2833·P2834·P2841: `unit-cases/term-marks.mjs`, `ci-architecture-browser-check.mjs`, `ci-version-check.mjs`. 옛 코드에서의 실패는 기록이 주장할 뿐이고, 이 감사에서 재현하지 않았다.

검사가 없거나 효력이 없는 것:
- 오늘·뉴스·브리핑 왜 행 수와 비트코인 live 행. 그래서 회귀가 조용히 지나갔다.
- 테마 조립기에 실제 대표 종목 사건 목록을 넣었을 때 어느 사건을 고르는지. 단위 테스트는 청문회 사건을 직접 넣는다. 렌더는 마이크론을 골랐다.
- `--face-words`(풀이 없는 용어, 머리 하나, 규칙 머리): qa-pipeline에 없고 CI에서 돌지 않는다. "머리 네 요소"는 아예 검사하지 않는다.
- 다리가 렌더에 실제로 섰는지: 정규식 배선 검사만 있다.
- live-basis 6시간 규칙이 모든 "지금" 자리(브리핑 자산, 하루 기록)에 걸렸는지.
- story-reconcile이 쟁점 산문·표를 덮는지. NVDA 쟁점이 증거다.
- 화면 상태 AI 칩(`screen-questions.js` state).
- 한국 행 valuationPrice 생산(ops2/07), ETH 열(ops2/05). 단위 케이스 instrument-closes는 일부만 본다.
- 화면 간 다리 문장 복제(§4-A).
- `rebuilt` 되돌림(O-15): 기준선 파일을 바꾸지 않았다.

## 6. 요청 밖 변경과 회귀 의심

요청 밖 변경(아무 요구도 묻지 않았거나, 소유자 결정 항목을 결정 없이 진행한 것):
- ETH history 열 추가(`history.mjs`, facts ASSETS, market-instruments): HANDOFF B의 소유자 결정 항목.
- `public-data/screener-universe.json` 손 갱신과 SCREENER_DB에서 AES·TECH 삭제(ops2/06): 데이터 파일 변경이다. 생산자 다음 실행과 겹치는지 확인할 것.
- 차트 ResizeObserver, 값 근거 카드 닫힘(ops2/08), 만료 일정 행 삭제(ops2/09), 매크로 발표 원자료 접힘(ops2/03), 공용 원시 함수 래칫(ops2/02).
- 새 파일 `src/domain/content/theme-stage-words.js`(12/5 작업 중), `src/domain/news/monthly-sales.js`(TSMC 분류 결함).
- 브리핑 오늘 밤 블록 삭제(통합 05): 높이를 맞추려고 지웠다. DESIGN §4 브리핑 6번 "일정: 오늘 밤 먼저"와 부딪친다. 지금 브리핑은 "오늘 밤과 다음 확인"에 고용보고서 한 건뿐이다.

v60.85 대비 회귀 의심:
1. 오늘 왜·뉴스 사건·브리핑 움직인 것이 몽고DB 한 행으로 줄었고, 비트코인 -12.3%가 사라졌다(§0).
2. 브리핑 해설 원인이 n1의 "비트코인 양자 암호 위험 보도, 엔비디아 의회 청문회·AI 칩 규제·조사, 몽고DB·C3AI 실적"에서 "몽고DB 실적" 하나로 줄었다.
3. 금리와 환율 › 자산군 머리가 하루 사건(비트코인 6.2배)에서 3개월 순위로 바뀌어 그날 정보가 빠졌다.
4. 테마 상세 왜 문장이 틀린 원인을 단정한다(N3-01). v60.85의 틀린 revisions 문장을 다른 틀린 문장으로 바꾼 셈이다.
5. 종목 머리 형식이 둘이다(r2s CRM·MDB·NVDA·PATH의 칩형 vs n5 KO·SNOW·BF-B의 한 줄 숫자형). 밀도 패스가 진행 중이라 그럴 수 있다. 끝난 뒤 전 종목을 다시 재생해야 한다.

## 7. push 전에 닫을 것 (우선순위)

P0: 이것 없이 push하지 않는다
1. 왜 행 회귀: `src/domain/market/day/why-rows.js`(reportOf→resultPlain 변경, liveRow), `scripts/ui/pages`가 아니라 일정 등록부 삭제(ops2/09)의 영향, 재생 자료 루트를 차례로 가린다. 12/3 고정 자료에 "왜 행 ≥3, 비트코인 live 행 존재"를 거는 단정을 `scripts/ci-day-cause-check.mjs`에 넣는다.
2. 테마 왜 문장 원인 선택: `src/ui/pages/themes/detail.js`가 넘기는 대표 사건을 |등락| 최대의 비실적 사건으로 고른다. 실적 사건이면 "실적보다" 절을 쓰지 않는다. `theme-read.js themeRateState` 기준이 20거래일 +0.13%p를 놓치는지 본다. 실제 leader 행으로 `unit-cases/theme-read.mjs` 케이스를 추가한다.
3. `--face-words`를 `architecture/qa-pipeline.json` 브라우저 묶음에 등록하고 한 번 돌린다. 실패 목록으로 4~6을 닫는다. "네 요소"는 최소한 머리에 판정어나 "다음" 절이 있는지로 넓힌다.
4. 얼굴의 못 한다·대기 문장을 접힘이나 hover로 옮긴다: `macro-releases.js`(CPI), `fiscal-read.js`(삼성 "확인하지 못했다", DART), 투자 심리 자금 흐름 "11/18 갱신 전", 포트폴리오 "시세 대기", 시장 상태 "판정 합계 밖", 뉴스 발표 "자료 없음", 금리 곡선 "늦게 공표", NVDA 재무 "순현금 계산 보류", 사업 "미확인", 한국 테마 접힘 제목.
5. 얼굴 bp → %p: `market-regime.js` 보드(351bp, +30bp), `macro-chapters.js` 신용 장, 브리핑 hero "+3bp".
6. 화면 간 같은 글자(§4-A) 처리 방침을 정하고 복제 검사를 다시 돈다.

P1: 같은 배치에서
7. `story-reconcile.js`가 쟁점 산문(co-text)·판가름 표·"분기마다 볼 숫자"를 덮게 한다. NVDA "결과는 11/17에 나온다", NVDA 개요·쟁점 모순(§4-8)을 한 소유자로 정리한다.
8. 종목 보기 전체 재생(밀도 패스 뒤): 부문 한국어 이름, MDB "(구독 - Atlas로 계산)", KO·SNOW·BF-B 머리 형식 통일, 동종 수 8 vs 9(`stock-lens.js` vs `verdicts.js`).
9. 시장 상태 › 시나리오: "무슨 일이 있었나"를 위로, 시나리오 카드 기저율·"비용이 작은 쪽"·SOFR를 접는다(`market-story.js`, `decision-frame.js`).
10. 시장 상태 › 한국: 5거래일 기준 하나(17.1 vs 13.9), 주도 업종 이름, "-39.5%로 약세장" 쉬운 말(`market-story.js`, `korea-session-link.js`).
11. 금리와 환율 › 자산군 머리를 장세+그날 사건 두 절로(`cross-asset-breaks.js`). 환율 so-what과 시나리오 링크. 외국인 기간 차이를 말하는 절(`krw-read.js`).
12. 재무 공시: 사건 제목을 수치·반응에서(`event-briefs.js`, "기록 경신" 대신), "희석 EPS, 비GAAP"·"$3.472"·"● SEC 연간 공시", 현금 사슬·발생액·듀폰 이름.
13. 매크로 주제: 규칙 문단을 방법 접힘으로, 하이일드 한 형태. 장 2~10 재생 추가(`tools/replay.mjs`).
14. `rebuilt` 되돌림 측정(home, breadth, sentiment, charts-indexes, fxbond-rates)을 고정·실제 자료 양쪽에서 하고, 오늘 밤 CRM 줄(숫자 4개)·차트 하락 순위 문장(숫자 4개)·금리 머리(숫자 3개)를 나눈다.
15. 남은 이름표·단위: `facts.js:37-38` 이름표, 브리핑 SOX/SOXX 병기, 투자 심리·뉴스의 "0.0%" 부호 규칙, 오늘 "미국 요인" 칩 이름을 시장 상태와 하나로.

P2: 기록하고 다음 배치로
- 검토 A·B·C의 남은 문장 다시 쓰기(테마 지도·순위 머리, 테마 AI 머리·표 머리, 시장 폭 "(참고)/HY/반증", 투자 심리 비율 풀이, 스크리너 머리 카운트·"시총 큰 순", 포트폴리오 S&P 대비·"통화 혼합").
- 리서치 라이브러리 넷·AI 패널·용어집의 v60.86 규칙 적용 여부(재생 추가부터).
- 08:30·장중 시각 재생(N1-07, A-X5, A-K8).
- ETH 열 결정의 소유자 보고. 생산자 실행 뒤 확인(한국 종가, reactionReason, 달력 결과 줄, 기준금리 날짜).
- 순증 1,562줄: 화면별 조립 코드(macro-board, rate-hub, krw-read, company-overview)를 소유자 인용으로 줄인다.
