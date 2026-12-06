# IMPOSSIBLE 후보 목록 (2026-12-06, 읽기 전용 감사)

기준: 저장소 기록에서 "시도했으나 이루지 못함", "원인 불명·미확인", "에이전트·모델이 할 수 없음", 14일 넘게 열린 QA 행.
판정 칸: **blocked** = 검사·근거는 있는데 외부 조건·자료·권한 때문에 통과시킬 수 없음 / **failed** = 검사가 돌았고 실패함 / **underspecified** = 통과를 판정할 실행 가능한 검사가 없음(사람 눈·수동 절차·문장만) / **stale** = 기록이 낡아 실제 상태와 다름.
나이는 2026-12-06 기준. QA 행 나이는 그 행이 속한 QA-CHECKLIST 절 제목의 날짜(없으면 행이 인용한 버전·P 번호의 날짜).

## A. 시도했고 검사가 실패한 것 (failed)

1. **스크리너 모델의 예측력 검증** — 시도: 백테스트·워크포워드·홀드아웃. 실패한 검사: `public-data/model-validation-status.json` status=BLOCKED, predictiveValidation=not-established, 막힌 항목 7개(pointInTimeUniverse, delistingAndCorporateAction, filingAvailableDate, turnoverModeled, transactionCostsModeled, liquidityCapacityModeled, liveBacktestParity), evidenceModelMatchesLive=false, 마지막 백테스트 2026-07-10(149일). 기록: public-data/model-validation-status.json; _context/ROADMAP.md:23("모델 v10의 검증 근거가 v9"). 판정: blocked(무료 자료로 시점 유니버스·상장폐지 자료를 구할 수 없음) + 근거 모델 불일치는 고칠 수 있음.
2. **시장 기울기(market-lean) 판정** — 시도: research-backtest 2026-11-15 실행(Actions 43716872941). 실패한 검사: validation-gates marketLean status=FAIL(buy·defend 모두 false; buy는 heldOutInterval·inSampleSign 실패). 기록: CHANGELOG.md:991, _context/QA-CHECKLIST.md:676(QA-LEAN-02, 21일 열림). 판정: failed — 규칙(market-lean.v1)이 홀드아웃을 통과하지 못함.
3. **줄 수 감축 목표** — 시도: v60.86 전 화면 서술 재구성. 실패: "줄 수는 순증했다(감축 목표 미달)", v60.87에서도 "손대지 않았다". 기록: _artifacts/ux-audit-20261202/NEXT-BATCH-v6087.md:34, :56. 판정: underspecified(감축 목표 수치나 게이트가 기록에 없음).
4. **부팅 번들 예산** — v60.86 한 배치에서 예산 초과 4번(P2843, P2845, P2882, P2903), 남은 여유 376 B(NEXT-BATCH-v6087.md:58) / 약 800 B(_context/ROADMAP.md:23). 검사: ci-boot-bundle-budget-check(존재). 판정: blocked에 가까움 — 새 부팅 코드는 무엇을 뺄지 먼저 정해야 함.
5. **문장 자유 서술 래칫** — 196건 남음, 검사 ci-sentence-claim-replay-check. 기록: _context/ROADMAP.md:23. 판정: failed(래칫이 0으로 내려가지 않음), 남은 수가 목표.

## B. 원인 불명·미확인으로 남은 것

6. **v60.82 채팅 답에서 환율 수치가 빠진 원인** — 시도: 실제 질문 재현. 원문 응답(`response.completed`)을 잡지 못해 원인을 확정하지 못했고, 12/1 v60.83에서 증상이 사라진 것만 확인. 기록: _artifacts/session-20261201-chat-structure/HANDOFF.md:23, :28. 판정: underspecified(원문 캡처 도구가 검사로 존재하지 않음).
7. **토요일 판정 개수 변화** — P2540(v60.18): "토요일 개수 변화도 원인 불명". 기록: _context/BUG-POSTMORTEM.md:3060. 판정: 미해결 여부 기록 없음(이후 항목이 닫았다는 기록 못 찾음).
8. **홈 '시장 상태' 알약 테두리** — "재생 중 포커스 링인지 실제 스타일인지 미확인"(NEXT-BATCH-v6087.md:25) → v60.87에서 "실제 기본 버튼 테두리였다"로 확정(같은 파일:49). 판정: 해결됨, 참고용.
9. **연구 참고 값 원문 미확인** — 은행 대출 매각·엔비디아 CDS 값의 원문을 확인하지 못함, 참고 행 25건 모두 10일 넘음. 기록: _context/ROADMAP.md:25. 판정: blocked(원문 접근).
10. **QA-SIGNAL-FACE-01이 옛 화면을 설명하는지** — "확인하지 못했다". 기록: HANDOFF.md:50. 판정: underspecified.
11. **CI browser-ai-public 간헐 실패** — 원인 P2746(v60.46)로 찾음. 기록: _context/BUG-POSTMORTEM.md:2033. 판정: 해결됨, 참고용(범위 안 flaky 기록은 이것 하나).

## C. 기록만 하고 고치지 않은 반례

12. **속성 검사 반례** — v60.77에서 9건을 기록만 함 → P2793(v60.78)이 9건 수정(_context/BUG-POSTMORTEM.md:1563). 그런데 HANDOFF.md:45는 v60.83 시점에도 "남긴 반례 9개"라고 적음. 2026-12-06에 13개 `scripts/unit-cases/properties-*.mjs`를 직접 실행해 `counterexamples` 배열을 셌더니 **0건**, fail 0건. 또 이 배열을 읽는 보고 경로가 저장소에 없다(내보내기만 하고 qa-runner·CI 어디서도 읽지 않음). 판정: HANDOFF 줄은 stale; 반례가 다시 생겨도 보이지 않는 구조라 underspecified.

## D. 에이전트·모델이 할 수 없다고 기록된 것

13. **실제 생각(thinking) 토큰 분량** — 로컬 검사는 녹화된 응답만 써서 볼 수 없음. 남은 검사: QA-AI-CLAUDE-CEILING-01(다음 갱신). 기록: _context/BUG-POSTMORTEM.md:66, _context/QA-CHECKLIST.md:11. 판정: blocked(라이브에서만).
14. **비밀 키가 필요한 생산 단계를 로컬에서 실행** — FRED 이력, 13F, SEC, 실적 일정, 한국 수급, 이벤트 브리프; refresh-data 실패를 로컬에서 재현하지 못함. 기록: NEXT-BATCH-v6087.md:9, :12. 판정: blocked(설계상 로컬 producer 금지 + 키 없음).
15. **로컬 미리보기에서 차트 프록시·실제 분봉** — 로컬은 공용 Worker 중계가 막힘; 실제 사이트는 번들이라 모듈을 따로 못 부름. 기록: HANDOFF.md:28, :80; _context/QA-CHECKLIST.md:835. 판정: blocked.
16. **미국 종목 한글 이름** — 자료가 15개(MARKET_MOVERS)뿐, 음역을 지어내지 않으므로 손 조사 자료가 먼저 필요. 기록: NEXT-BATCH-v6087.md:55. 판정: blocked(자료).
17. **예산 절약 모드 동작** — "예산이 낮은 달이 오기 전에는 확인할 수 없다". 기록: HANDOFF.md:58. 판정: underspecified(강제로 그 상태를 만드는 고정 자료 검사가 없음).
18. **clock-shift 일일 작업** — GitHub에서 한 번도 돌지 않음(2026-12-01 기준). 기록: HANDOFF.md:48. 판정: 확인 필요(이후 기록 없음).
19. **저장소 밖 설정 확인** — Cloudflare `AIO_FAMILY_CODES` 삭제, GitHub Secret/Push protection, 이슈 #92: "저장소에서 확인할 수 없어 소유자 화면에서 본다". 기록: _context/ROADMAP.md:31. 판정: blocked(소유자 권한).
20. **Claude API 이전 후 생산 재가동** — `ANTHROPIC_API_KEY` 등록과 Worker 배포 전에는 시장 해석·조사·뉴스 읽기가 돌지 않고 data-watchdog도 실패. 기록: _context/ROADMAP.md:30. 판정: blocked(소유자 조치).
21. **AI 제공사 크레딧 소진(12/3~)** — S·PATH의 reactionReason이 빔. 기록: NEXT-BATCH-v6087.md:38. 판정: blocked(소유자 조치).
22. **없는 자료** — 다음 고용보고서 날짜(규칙으로 만들지 않음), 고용 예상치, 코스피·코스닥 하락 원인 기사, MSFT 개별 원인. 기록: NEXT-BATCH-v6087.md:39-40. 판정: blocked(자료원).
23. **개인화 요청의 적합성 전제** — "여전히 만족 불가": question-planner가 suitabilityProfile null을 넘김. 기록: _context/QA-CHECKLIST.md:1245(QA-EXHAUST-83, 78일). 판정: blocked by design(프로필 공급 경로 없음).
24. **사람만 할 수 있는 검증** — 모집 사용자 과업, 키보드·스크린리더·200% 확대 실사, 지식 원고 160편 사람 검수, 공용 Worker 실답변 품질(소유자 블라인드 점검). 기록: _context/QA-CHECKLIST.md:805-807. 판정: blocked(사람).

## E. 검사가 없다고 기록된 것 (underspecified)

25. 코드 검사가 발행 데이터·현재 시각을 읽지 못하게 하는 검사 — _context/ROADMAP.md:23.
26. 규칙 R16·R17·R515·R739 — "검사가 없어 글로 남음". _context/ROADMAP.md:24.
27. `getState`가 깊게 얼린 스냅숏을 돌려주는지 보는 게이트 — HANDOFF.md:49.
28. 화면 owner 사실 중 채팅 주제가 있는 수를 세는 검사 — _context/ROADMAP.md:21.
29. 의도 분류가 "지금 사도 돼?" 등을 UNKNOWN으로 읽음(질문 틀로 대체 예정) — HANDOFF.md:46. 이후 해소 기록은 찾지 못함.
30. '가격이 무엇을 반영하나' 절의 소유 모듈이 약함 — NEXT-BATCH-v6087.md:33, :56.

## F. 14일 넘게 열린 QA 행 (90행 / 열린 행 112)

분류(행의 verify_by 문구로 자동 분류 후 확인):
- **LIVE-MANUAL** = 배포 뒤 사람이 화면·자료를 보는 절차뿐, 닫는 실행 검사가 없음 → underspecified.
- **EXEC** = verify_by가 실행 가능한 명령(node, verify-aio)인데 행이 닫히지 않음 → 검사는 있음, 아무도 돌려 닫지 않음(또는 실패 상태).
- **EVENT** = 드문 사건(다음 충돌·차단·13F 실패·금요일 21Z 등)을 기다림 → blocked(시간).
- **EXTERNAL** = 시크릿 등록·승인 대기 → blocked(소유자).
- **BOUNDARY** = 상시 경계, 닫히지 않는 것이 설계.

집계: EXEC 15, LIVE-MANUAL 57, BOUNDARY 4, EVENT 11, EXTERNAL 3. 행마다 verify_by가 있다(없는 행 0).

| QA id | 줄 | 열린 날 | 나이(일) | 분류 | 무엇을 확인하려 했나 | verify_by |
|---|---|---|---|---|---|---|
| QA-EXHAUST-98 | _context/QA-CHECKLIST.md:1243 | 2026-09-19 | 78 | EXEC | `affected` 프로파일의 skip 의미를 감사한다(P1141). 이번 세션에서 블록 A 추출이 `browser-chat-ui-state`를 깨뜨렸는데, 그 게이트는  | ci-qa-runner-behavior-check + 회귀 픽스처(추출 파일만 바꿨을 때 해당 게이트가 반드시 실행되는지) |
| QA-EXHAUST-85 | _context/QA-CHECKLIST.md:1244 | 2026-09-19 | 78 | EXEC | 이스케이프 잔여 폴백 4곳을 수렴시킨다. P1126에서 문자 집합이 동일한 재구현 2건은 위임으로 합쳤고 ui의 3-char 사본은 동작 변경으로 처리했지만, `typeo | ci-assertion-trace-check + ci-decomp-hotspot-check (인라인 이스케이프 정규식이 정본 외에 남지 않았는지, core 라인  |
| QA-EXHAUST-83 | _context/QA-CHECKLIST.md:1245 | 2026-09-19 | 78 | EXEC | 개인화 요청의 suitability 전제는 여전히 만족 불가다. P1120은 차단을 공시로 우회했을 뿐, `question-planner.js:90`이 계속 `suitab | ci-ai-intelligence-contract-check (프로필 공급 경로가 생기면 limitation이 사라져야 한다) |
| QA-CRED-14 | _context/QA-CHECKLIST.md:1235 | 2026-09-20 | 77 | LIVE-MANUAL | `/relay`와 데이터 프록시의 실효 방어는 라이브에서 아직 검증되지 않았고, 위조 클라이언트 위험은 남아 있다. Origin 강제는 비브라우저 클라이언트가 헤더를 위조 | `deploy-ai-proxy.yml` 재배포 후 (a) `/health`가 `relay.appTokenRequired===true`·`relay.configur |
| QA-CRED-24 | _context/QA-CHECKLIST.md:1236 | 2026-09-20 | 77 | EVENT | `provider === 'POST'/'POSTPOST'` 경로에 같은 계열의 불일치가 남아 있다. 이 분기는 스케줄을 보지 않고 무조건 `AFTER_HOURS`를 반환하 | 이 분기를 타는 실제 피드가 관측되면(스냅샷 status의 `errors`에 `AFTER_HOURS`가 등장) 세션 스케줄과 정합화하고 `ci-market-sna |
| QA-CRED-17 | _context/QA-CHECKLIST.md:1238 | 2026-09-20 | 77 | LIVE-MANUAL | 알림 공백과 죽었을 가능성이 있는 감사. (a) `operations-alert.yml`은 `workflow_run` 이벤트로 동작하는데 `ensure-live-conve | (a) `ci-workflow-compaction-check.mjs` + 알림 경로에 디스패치 실행 포함 여부 확인, (b) `js/aio-core.js`의 호출 |
| QA-CRED-06 | _context/QA-CHECKLIST.md:1239 | 2026-09-20 | 77 | EXTERNAL | operator CI secrets `TWELVE_DATA_API_KEY`·`FINNHUB_API_KEY` (used only by producers in Actions: | `ci-operator-secrets-contract-check.mjs` + 운영자 시크릿 목록 대조(`_context/OPERATOR-RUNBOOK.md` §1 |
| QA-DATA-32 | _context/QA-CHECKLIST.md:1186 | 2026-09-27 | 70 | EXEC | market-snapshot 실패·불일치·12시간 stale 시에만 실패 진단 artifact를 남긴다. 값은 registry Tier-0 ID, 품질/세션 enum, b | `ci-data-refresh-audit.mjs` P1289/R639 redaction·size·freshness fixture와 static capture/up |
| QA-SEMANTIC-DEPLOY-02 | _context/QA-CHECKLIST.md:1109 | 2026-09-30 | 67 | EXTERNAL | Bot-advanced main converges Pages and both Workers using specifically approved dispatch CI cons | P1351 approved DEPLOYMENT-PROPOSAL.md implementation + isolated driver regression + CI-att |
| QA-SEMANTIC-ROTATION-01 | _context/QA-CHECKLIST.md:1110 | 2026-09-30 | 67 | LIVE-MANUAL | The durable derived RRG artifact reaches the native provider while preserving aligned completed | P1358 ci-rotation-history-check + ci-esm-core-unit-check + Actions producer run + real-dat |
| QA-V5731-19 | _context/QA-CHECKLIST.md:1084 | 2026-10-10 | 57 | EVENT | AAII degradation warns without blocking refresh. | next refresh-data run with AAII unavailable |
| QA-V5731-20 | _context/QA-CHECKLIST.md:1085 | 2026-10-10 | 57 | LIVE-MANUAL | Market analysis status is explained on every run — a verified run's claims match the published  | public-data/data.json marketAnalysis.status + reason over the next 10 refresh runs |
| QA-V5731-21 | _context/QA-CHECKLIST.md:1086 | 2026-10-10 | 57 | LIVE-MANUAL | the sentiment composite is a met-condition count (n of 7 conditions), not a calibrated score or | #sentiment composite card condition count after push |
| QA-V5731-22 | _context/QA-CHECKLIST.md:1087 | 2026-10-10 | 57 | LIVE-MANUAL | An extreme screener P/E is reconciled against the filing (shares class and scale, EPS period, u | after next SEC refresh: public-data/screener.json PKG pe vs SEC companyfacts |
| QA-DEEP-DIVE-02 | _context/QA-CHECKLIST.md:1034 | 2026-10-12 | 55 | EXEC | P1663: 투자 심리 지표 카드와 시장 폭 화면에 공용 깊이 보기 접힘이 있다. | verify-aio skill (시장 상태 화면 #sentiment .regime-axis-deep 6개; ci-responsive-browser-check는 이 |
| QA-WATCHDOG-LATCH-01 | _context/QA-CHECKLIST.md:1035 | 2026-10-12 | 55 | LIVE-MANUAL | P1665: 감시 실행은 자기 직전 실패만으로 실패하지 않고, Worker 갱신 호출 토큰이 없으면 data-plane이 재배포된다. | push 후 data-watchdog 다음 실행 + data-plane /health schedulerDispatch.configured |
| QA-REFRESH-LOCK-01 | _context/QA-CHECKLIST.md:1036 | 2026-10-12 | 55 | LIVE-MANUAL | P1666: 갱신 생산 job만 refresh-data 잠금을 갖고, 수렴 대기는 converge job에서 돌며, 감시는 Pages 배포 완료를 따라 실행된다. | push 후 Refresh market data 실행의 job 구성과 Data freshness watchdog 이벤트(workflow_run) 확인 |
| QA-BASIS-KEYBOARD-01 | _context/QA-CHECKLIST.md:1040 | 2026-10-12 | 55 | EXEC | P1658: 근거 설명 카드는 키보드 초점으로 근거를 열 수 있고, 평소 화면에는 버튼이 보이지 않는다. | verify-aio skill (Tab → 근거 버튼 → aio-basis-card 표시; ci-responsive-browser-check 미포함, 초점 크기만 |
| QA-SIGNAL-LENGTH-01 | _context/QA-CHECKLIST.md:1041 | 2026-10-12 | 55 | EXEC | P1659: 시장 상태 축 카드는 대표 수치 1행과 바뀌는 조건만 펼치고 나머지는 접는다. | verify-aio skill (#signal regime-board 높이·접힘; ci-responsive-browser-check는 6축 존재만 단언) |
| QA-VERIFY-19 | _context/QA-CHECKLIST.md:1016 | 2026-10-13 | 54 | LIVE-MANUAL | P1718~P1730: 배포 후 Worker /health의 schedulerDispatch.lastObservation이 accepted 또는 recent-success | push·배포 뒤 2~3시간 Worker /health·gh run list·운영 사이트 확인 |
| QA-VERIFY-14 | _context/QA-CHECKLIST.md:1029 | 2026-10-13 | 54 | LIVE-MANUAL | P1680: 테마 화면에서 '섹터별 숫자'를 열고 타일을 한 번 누른 뒤 시세 갱신이 와도 접힘과 선택이 유지된다. | 배포 사이트 테마 화면에서 장중 시세 갱신 후 확인 |
| QA-VERIFY-15 | _context/QA-CHECKLIST.md:1030 | 2026-10-13 | 54 | LIVE-MANUAL | P1681: 미국 종가가 최신 거래일보다 오래된 동안 테마 표·테마 상세·AI 테마 답변이 '지금 주도'를 단정하지 않고 기준일 참고로 말한다. | 데이터 갱신 전 시간대에 배포 사이트 테마 화면과 AI 테마 질문 1회 |
| QA-VERIFY-30 | _context/QA-CHECKLIST.md:980 | 2026-10-15 | 52 | LIVE-MANUAL | P1800 배포 후 다음 refresh-data 산출물의 marketAnalysis가 큰 움직임의 원인을 헤드라인에 귀속하고, CPI가 오른 달에 물가 둔화를 단정하지 않 | push 뒤 다음 refresh-data의 public-data/data.json marketAnalysis·semanticIssues 확인 |
| QA-VERIFY-29 | _context/QA-CHECKLIST.md:983 | 2026-10-15 | 52 | EVENT | P1799 배포 후 KRX 개장 직후(09:00~09:30 KST) refresh-data 1회 뒤 market-snapshot.json ^KS11/^KQ11 previo | push 뒤 다음 KRX 개장 직후 산출물과 운영 사이트 홈 확인 |
| QA-VERIFY-28 | _context/QA-CHECKLIST.md:986 | 2026-10-15 | 52 | EXTERNAL | v57.67 배포와 BOK_API_KEY·KOSIS_API_KEY Secret 등록, Deploy AI proxy 실행 후: 운영 사이트 설정에 개인 키 입력칸이 없고,  | Secret 등록·Worker 재배포 후 운영 사이트 설정·거시·재무 화면 확인 |
| QA-VERIFY-41 | _context/QA-CHECKLIST.md:963 | 2026-10-16 | 51 | EVENT | P1881 push 뒤 다음 KRX 장중에 운영 005930.KS 종목 화면이 '전일 기준 미확인' 대신 직전 완료 세션 일봉 종가 대비 등락을 보인다. | 다음 KRX 세션 09:30~15:30 KST에 운영 종목 화면 확인 |
| QA-VERIFY-35 | _context/QA-CHECKLIST.md:967 | 2026-10-16 | 51 | LIVE-MANUAL | P1873: push 뒤 refresh-screener 실행에서 sec-fundamentals failures의 required-us-gaap-annual-concepts | push 뒤 refresh-screener 2~3회 실행 후 data-store 원장과 screener.json 검사 |
| QA-VERIFY-36 | _context/QA-CHECKLIST.md:968 | 2026-10-16 | 51 | LIVE-MANUAL | P1874 push 뒤 첫 refresh-data에서 rotationHistory 행마다 trail 20점이 있고 테마 화면 산점도·카드·막대 배지가 같은 정착 사분면을  | push 뒤 public-data/data.json rotationHistory·screener.json·scenario-outcomes.json과 운영 사이트  |
| QA-LESSONS-RECORD-01 | _context/QA-CHECKLIST.md:919 | 2026-10-19 | 48 | LIVE-MANUAL | 배포 뒤 라이브 #screener 화면 원칙의 '순위가 높으면 오른다' 근거 문장이 screener-candidate-archive.json의 독립 표본 판정과 같은 말을 | 라이브 #screener 원칙 카드 + public-data/screener-candidate-archive.json summarize |
| QA-EVIDENCE-01 | _context/QA-CHECKLIST.md:922 | 2026-10-19 | 48 | LIVE-MANUAL | 배포 뒤 라이브 거시·오늘 화면의 과거 빈도 문장이 기준선과 구별되지 않는 경우 비율 없이 건수·기준선만 말하고, 다음 시나리오 성과 갱신의 scenario-outcome | 라이브 #macro #home 과거 빈도 문장 + public-data/scenario-outcomes.json method |
| QA-INTERPRETATION-01 | _context/QA-CHECKLIST.md:925 | 2026-10-19 | 48 | LIVE-MANUAL | 배포 뒤 라이브 오늘·거시·브리핑·테마의 중심 시나리오 이름이 서로 같고, public-data/scenario-state.json의 crossroads.leadId와도  | 라이브 #home #macro #briefing #themes + scenario-state.json leadId 비교 |
| QA-MARKET-GUIDE-01 | _context/QA-CHECKLIST.md:928 | 2026-10-19 | 48 | LIVE-MANUAL | 배포 뒤 라이브 오늘 화면에 '오늘의 가이드' 카드가 시나리오 블록 아래 보이고, 선택지 집계·지향/지양·오늘 해당하는 원칙이 나오며 '개념 배우기'가 해당 원리 레슨을  | 라이브 #home 확인 + public-data/scenario-state.json의 guide 필드 |
| QA-SCREEN-LESSONS-01 | _context/QA-CHECKLIST.md:929 | 2026-10-19 | 48 | LIVE-MANUAL | 배포 뒤 시장 상태·거시·차트·스크리너·포트폴리오 화면의 '이어서 볼 곳' 앞에 원칙 카드가 최대 3개 보이고, 차트·종목·스크리너 화면에는 시장 상태 근거 문장이 붙지  | 라이브 #signal #macro #technical #screener #portfolio 확인 |
| QA-VERIFY-59 | _context/QA-CHECKLIST.md:913 | 2026-10-21 | 46 | LIVE-MANUAL | P1954 push 뒤 첫 refresh-data 실행에서 marketAnalysis attempt 로그에 session-wording-mismatch:market.wti | push 뒤 다음 refresh-data 로그 grep 'marketAnalysis attempt' |
| QA-DRYRUN-SESSION-01 | _context/QA-CHECKLIST.md:869 | 2026-10-23 | 44 | LIVE-MANUAL | P2005: 직전 게시본의 세션이 합성 일봉보다 새로워도 dry-run 스크리너 레인이 screener.json을 다시 쓴다. | push 뒤 refresh-data의 producer-dry-run 단계 통과 |
| QA-CURVE-CUT-01 | _context/QA-CHECKLIST.md:870 | 2026-10-23 | 44 | LIVE-MANUAL | P2008: 곡선 움직임 문장의 끝 날짜가 화면의 공식 국채 곡선 날짜와 같다. | push 뒤 #fxbond '곡선 움직임' 날짜 확인 |
| QA-NARR-IDLE-01 | _context/QA-CHECKLIST.md:871 | 2026-10-23 | 44 | LIVE-MANUAL | P2009: 장이 닫힌 시간의 해설이 근거 없이 '장중 큰 움직임이 없었다'고 쓰지 않는다. | push 뒤 다음 한국 마감 후 AI 해설 확인 |
| QA-HEADLINE-LANG-01 | _context/QA-CHECKLIST.md:872 | 2026-10-23 | 44 | LIVE-MANUAL | P2010: 원문에 없는 악센트 라틴 단어가 섞인 번역 헤드라인은 게시되지 않는다. | push 뒤 뉴스 화면에서 'bác' 미노출 확인 |
| QA-SCR-COLLISION-01 | _context/QA-CHECKLIST.md:876 | 2026-10-23 | 44 | EVENT | P1989: refresh-screener의 rebase 충돌은 collision 재실행 1회로 이어지고, 재실행 충돌은 실패로 끝난다. | 다음 충돌 발생 시 refresh-screener 실행 로그의 'collision retry' 경고 확인 |
| QA-FRED-GAP-01 | _context/QA-CHECKLIST.md:877 | 2026-10-23 | 44 | EVENT | P1991: CPI 비교 달 공백 기간에 fredFailedSeries가 비고 cpiDelta가 이전 값으로 남지 않는다. | push 뒤 12/10 이전 refresh-data 실행의 public-data/data.json meta.fredFailedSeries·macro.cpiDelt |
| QA-MACRO-EDGE-01 | _context/QA-CHECKLIST.md:878 | 2026-10-23 | 44 | LIVE-MANUAL | P1992: push 뒤 refresh-data 실행에서 국채·BEA 값이 FRED보다 오래된 관측으로 덮이지 않는다. | public-data/data.json macro 필드의 fieldMeta 관측일과 FRED 관측일 비교 |
| QA-TG-EMPTY-01 | _context/QA-CHECKLIST.md:879 | 2026-10-23 | 44 | EVENT | P1993: 첫 페이지가 빈 채널은 오류로 기록되고 collectionStatus가 ok가 아니다. | 다음 차단 발생 시 telegram-digest.json channels[].error 확인 |
| QA-SEC-FILING-01 | _context/QA-CHECKLIST.md:880 | 2026-10-23 | 44 | LIVE-MANUAL | P1995: push 뒤 refresh-screener 로그에 periodic filers 수가 찍히고 새 공시 발행사가 갱신된다. | gh run view (refresh-screener) 로그의 '[sec-fundamentals:core] periodic filers' 줄 |
| QA-BREADTH-SESSION-01 | _context/QA-CHECKLIST.md:881 | 2026-10-23 | 44 | LIVE-MANUAL | P1998: push 뒤 history.json에 미국 breadth가 모두 빈 행이 새로 생기지 않는다. | public-data/history.json 최근 행의 breadth20/advanceRatio 확인 |
| QA-LANE-13F-01 | _context/QA-CHECKLIST.md:882 | 2026-10-23 | 44 | EVENT | P2001: 13F 단계가 실패한 주기도 시장·뉴스를 게시하고 13F 파일은 직전 게시로 남는다. | 다음 13F 실패 시 refresh-data 로그의 'Restore 13F files' 단계 확인 |
| QA-13F-AGG-01 | _context/QA-CHECKLIST.md:883 | 2026-10-23 | 44 | EVENT | P2002: 다음 13F 전체 실행 뒤 issuer-aggregates에 직전 분기가 들어가고 이력 분기의 countReconciled가 채워진다. | public-data/masters/issuer-aggregates.json periods와 history-index.json countReconciled 확인 |
| QA-HIST-NULLPREV-01 | _context/QA-CHECKLIST.md:884 | 2026-10-23 | 44 | LIVE-MANUAL | P2004: 스냅숏 전일 종가가 비어 있어도 history-time 검사가 0과 비교하지 않는다. | push 뒤 refresh-data 실행의 history-time 단계 통과 확인 |
| QA-DATA-LANE-02 | _context/QA-CHECKLIST.md:888 | 2026-10-23 | 44 | LIVE-MANUAL | P1983: push 후 첫 refresh-data 실행 요약에 Lane quarantine 행이 나오고, 데이터 커밋 CI가 Browser 잡을 건너뛴 채 Attest가 | gh run view (refresh-data, ci workflow_dispatch) |
| QA-OPS-EVTIER-01 | _context/QA-CHECKLIST.md:897 | 2026-10-23 | 44 | LIVE-MANUAL | P1977: 해석이 증거 계층(SMH·지수 선물)을 인용한 갱신이 의미 게이트를 통과해 게시된다. | gh run list --workflow refresh-data.yml --limit 3 |
| QA-OPS-CI-01 | _context/QA-CHECKLIST.md:901 | 2026-10-23 | 44 | LIVE-MANUAL | P1974: 브라우저 샤드 설치가 timeout된 뒤의 재시도가 dpkg 잠금 때문에 실패하지 않는다. v58.67: apt 네트워크 timeout·재시도 설정, 재시도  | gh run view <CI run> --log / grep 'playwright install attempt' |
| QA-AI-PF-CONSENT-01 | _context/QA-CHECKLIST.md:848 | 2026-10-24 | 43 | LIVE-MANUAL | P2036: 포트폴리오 질문은 동의 뒤에만 보유 행을 보내고, 보내지 않았으면 모델에 미전송을 알린다. | push 뒤 AI 패널 포트폴리오 칩 → 동의 창 → 답 확인 |
| QA-TG-LEAD-01 | _context/QA-CHECKLIST.md:849 | 2026-10-24 | 43 | LIVE-MANUAL | P2040: 채널 글의 대표 꼬리표가 첫 문장 주제를 따르고, 부정 표현은 꼬리표가 되지 않는다. | push 뒤 뉴스 채널 피드 대표 꼬리표 확인 |
| QA-HIDDEN-TOOLS-01 | _context/QA-CHECKLIST.md:850 | 2026-10-24 | 43 | EXEC | P2046: 백테스트(보유 시)·내 계획 점검·이번 주 실적·테마 상세 AI 칩이 일반 모드에서 보인다. | node .claude/skills/verify-aio/scripts/verify-aio.mjs drive today |
| QA-PERSONA-LIVE-01 | _context/QA-CHECKLIST.md:851 | 2026-10-24 | 43 | LIVE-MANUAL | v58.75 라이브: 실제 시세로 차트 레벨 지도·셋업 점검표·RS선, 생산자 갱신 뒤 마진·서프라이즈·6주 실적 일정이 나온다. | push 뒤 라이브 #technical·#fundamental NVDA 확인 |
| QA-FX-FRIDAY-01 | _context/QA-CHECKLIST.md:855 | 2026-10-24 | 43 | EVENT | P2012: 금요일 17시(ET) 이후 환율·선물 시세가 휴장 종가로 분류된다. | 다음 금요일 21Z 이후 refresh-data history-time 단계 통과 |
| QA-SCOPE-TNX-01 | _context/QA-CHECKLIST.md:856 | 2026-10-24 | 43 | LIVE-MANUAL | P2015: 해설 기준 표시에서 10년물 종가가 종가로 묶인다. | push 뒤 브리핑 AI 해설 기준 줄 확인 |
| QA-TG-KR-02 | _context/QA-CHECKLIST.md:857 | 2026-10-24 | 43 | LIVE-MANUAL | P2016: 직함 '국장'이 들어간 글이 한국장으로 분류되지 않는다. | push 뒤 뉴스 채널 피드 태그 확인 |
| QA-FUND-ABSENT-01 | _context/QA-CHECKLIST.md:858 | 2026-10-24 | 43 | EXEC | P2019: 공시가 있는 종목의 재무 칸이 로딩 중 '없음'으로 보이지 않는다. | node .claude/skills/verify-aio/scripts/verify-aio.mjs drive stock |
| QA-TRANSITION-01 | _context/QA-CHECKLIST.md:859 | 2026-10-24 | 43 | EXEC | P2020: 전환 카드의 반증 조건은 전환을 실제로 풀 수 있는 조건이다. | node .claude/skills/verify-aio/scripts/verify-aio.mjs drive today |
| QA-YEAR-WINDOW-01 | _context/QA-CHECKLIST.md:860 | 2026-10-24 | 43 | EXEC | P2022: '1년 전보다'는 날짜 기준 1년 전 관측과 비교한다. | node .claude/skills/verify-aio/scripts/verify-aio.mjs drive macro |
| QA-ROE-WORD-01 | _context/QA-CHECKLIST.md:861 | 2026-10-24 | 43 | EXEC | P2023: 적자 해의 ROE 문장이 실제 자기자본 변화와 맞는다. | node .claude/skills/verify-aio/scripts/verify-aio.mjs drive stock |
| QA-AI-DATES-01 | _context/QA-CHECKLIST.md:862 | 2026-10-24 | 43 | LIVE-MANUAL | P2024: AI 해설이 다음 주 대형 실적 날짜와 헤드라인 날짜를 자료대로 쓴다. | 푸시 후 다음 refresh-data의 marketAnalysis 본문 확인 |
| QA-VERIFY-61 | _context/QA-CHECKLIST.md:827 | 2026-10-25 | 42 | LIVE-MANUAL | 포트폴리오 ETF 펼쳐 보기: 라이브에서 SPY·VOO가 실시간 시세로 평가액을 받으면 읽는 법 첫 카드가 ETF 속까지 본 상위 종목 막대로 나오고, 실질 종목 수 타일 | live 포트폴리오에 NVDA·SPY·VOO 보유 입력 후 데스크톱·휴대폰 확인 (로컬은 ETF 시세가 없어 ci-esm-core-unit-check 고정 입력이 |
| QA-HOME-INDEX-STRIP-LIVE-01 | _context/QA-CHECKLIST.md:835 | 2026-10-25 | 42 | LIVE-MANUAL | v58.78 지수 띠를 배포본에서 확인한다(로컬은 공용 Worker 중계가 막혀 실제 분봉을 받지 못함): 4개 카드가 그려지고 등락이 시세와 맞는지, 장중 갱신되는지. | push 뒤 배포본 오늘 화면 → #home-index-strip 카드 4개·rect 그려짐, 장중 5분 뒤 다시 읽음 |
| QA-MACRO-MONTH-LIVE-01 | _context/QA-CHECKLIST.md:839 | 2026-10-25 | 42 | EVENT | P2048: push 뒤 다음 CPI·PCE 발표 갱신에서 data.json의 cpiDelta·pceDelta가 같은 기준월의 변화이고 서사 방향이 그 값과 맞는다. | push 뒤 refresh-data → public-data/data.json macro.cpi/_asOf_cpi/cpiDelta |
| QA-AI-CHIPS-DEVICE-01 | _context/QA-CHECKLIST.md:840 | 2026-10-25 | 42 | LIVE-MANUAL | v58.77 예시 질문 접기를 실제 iPhone·iPad(가상 키보드)에서 확인한다. | push 뒤 실기기에서 AI 패널 질문 1회 → 칩 접힘·입력 중 숨김 확인 |
| QA-AI-LEARN-LIVE-01 | _context/QA-CHECKLIST.md:841 | 2026-10-25 | 42 | LIVE-MANUAL | v58.77 사용 기록 학습을 배포본에서 켜고 며칠 사용한 뒤 요약이 실제 사용과 맞는지, 끄면 저장소에서 사라지는지 확인한다. | push 뒤 배포본 AI 패널 맞춤 시트 → 사용 기록 요약·끄기 후 localStorage aio_ai_learned_v1 부재 |
| QA-OPS-11 | _context/QA-CHECKLIST.md:812 | 2026-10-26 | 41 | LIVE-MANUAL | 주간 운영 점검은 디스패치·Cloudflare 토큰 만료(30일 전 경고·거절 시 조치), 저장소 크기(900 MB 경고·2 GB 조치), AI 월 예약액 80%를 상태로 | v58.84 ci-operations-weekly-review-check.mjs; 실제 Actions 실행과 토큰 응답은 미검증 |
| QA-PORT-BACKUP-01 | _context/QA-CHECKLIST.md:813 | 2026-10-26 | 41 | LIVE-MANUAL | 보유 종목이 있고 백업 기록이 없거나 30일 넘었으면 포트폴리오 화면에 한 줄 백업 안내가 보이고, 내보내기 직후 사라진다. | v58.84 ci-esm-core-unit-check.mjs backupReminder; 화면 표시는 브라우저 수동 확인 필요 |
| QA-EDGE-02 | _context/QA-CHECKLIST.md:820 | 2026-10-26 | 41 | LIVE-MANUAL | v58.82 다른 탭에서 보유 종목이 바뀐 뒤 이 탭에서 추가·수정·삭제하면 저장되지 않고 다시 불러오기 안내가 나온다(다른 탭 변경 보존). | 브라우저 두 탭으로 포트폴리오를 열고 한쪽에서 추가 후 다른 쪽에서 추가 시도 |
| QA-BOUNDARY-HUMAN-01 | _context/QA-CHECKLIST.md:805 | 2026-10-27 | 40 | BOUNDARY | 상시 경계: 모집 사용자 과업 검증과 키보드·스크린리더·200% 확대 실사는 자동화로 대신하지 않는다. 결과가 생기기 전까지 architecture/human-valida | architecture/human-validation.json sessions + ci-product-charter-contract-check의 human-val |
| QA-BOUNDARY-KNOWLEDGE-01 | _context/QA-CHECKLIST.md:806 | 2026-10-27 | 40 | BOUNDARY | 상시 경계: 지식 원고 160편과 연구 필요 단위의 사람 의미·출처 직접성 검수가 끝나기 전에는 지식 화면을 참고용으로만 말한다(v58.86에 v53~v56의 같은 항목  | _context/CURRENT-STATE.md Knowledge Boundary의 human review complete 값 |
| QA-BOUNDARY-AI-LIVE-01 | _context/QA-CHECKLIST.md:807 | 2026-10-27 | 40 | BOUNDARY | 상시 경계: 공용 Worker의 실답변 품질(후속 질문·인용·번역)은 로컬 fixture가 증명하지 않는다. 소유자가 배포본에서 블라인드 질문 묶음으로 점검한다(v58.8 | 소유자 블라인드 점검 기록 |
| QA-BOUNDARY-DATA-RIGHTS-01 | _context/QA-CHECKLIST.md:808 | 2026-10-27 | 40 | BOUNDARY | 상시 경계: 유료·면허 자료(심리 지표·추정치·옵션·보안 마스터·기업행위·섹터 매핑)와 공급자 권리는 확보 전까지 참고용이며 점수에 쓰지 않는다(v58.86에 같은 항목  | source-registry rightsStatus와 ci-research-model-contract-check |
| QA-NEWS-RULE-01 | _context/QA-CHECKLIST.md:786 | 2026-10-28 | 39 | LIVE-MANUAL | 다음 refresh-data 뒤 라이브에서 브라우저 RSS 기사가 섞였을 때 오늘·브리핑·시장 뉴스 선별이 expect 스위트와 같은 규칙으로 움직이는지(복수형·한국어 조 | push 뒤 라이브 시장 뉴스 화면에서 window._allNewsItems의 RSS 기사(_serverBackstop 아님)를 window.scoreItem·c |
| QA-NEWS-LABEL-01 | _context/QA-CHECKLIST.md:787 | 2026-10-28 | 39 | LIVE-MANUAL | 뉴스 화면 출처 표시가 기사가 있을 때 '스냅샷'이 아니라 계약 상한(DELAYED, 지연)으로 나오는지. | 로컬/라이브 시장 뉴스 화면에서 window.AIO.getNewsSelectionAudit().marketNewsEligible > 0과 페이지 sourceKin |
| QA-VERIFY-62 | _context/QA-CHECKLIST.md:789 | 2026-10-28 | 39 | LIVE-MANUAL | event-briefs.yml의 첫 Actions 실행이 10/18 이후 무버 실적(META 10/21, MSFT·GOOGL 10/28, SK하이닉스·삼성전자 DART 잠 | push 후 event-briefs.yml 실행 로그 + public-data/event-briefs.json의 briefs·costLedger·skippedFi |
| QA-VERIFY-63 | _context/QA-CHECKLIST.md:790 | 2026-10-28 | 39 | LIVE-MANUAL | kr-index-weights.json이 한국장 마감 뒤(16:10 KST 이후) 채워지고, 세션 브리지 한국 고유 요인 줄과 직전 미국장 줄이 지수를 끈 종목과 같은 날 | push 후 event-briefs.yml·refresh-screener.yml 실행 + public-data/kr-index-weights.json, publi |
| QA-OPS-ALERT-RECOVERY-01 | _context/QA-CHECKLIST.md:781 | 2026-10-31 | 36 | LIVE-MANUAL | push 뒤 Worker 배포 workflow가 실패 후 smoke 단계를 통과한 성공 두 번에만 운영 이슈를 닫고, jobs API 실패 실행은 이슈를 닫지 않는다. | GitHub Actions operations-alert 실행 로그와 열린 operations 이슈 상태 확인 |
| QA-EVENT-BRIEF-AMOUNT-01 | _context/QA-CHECKLIST.md:783 | 2026-10-31 | 36 | EXEC | push 뒤 첫 event-briefs 실행에서 매출 '예상 대비' -99%보다 낮은 비교가 하나도 남지 않는다(10/31 기준 DLR·ENTG·COHU·GEV·STX·V | node -e "const j=require('./public-data/event-briefs.json');console.log(JSON.stringify(j). |
| QA-BTCF-01 | _context/QA-CHECKLIST.md:750 | 2026-11-01 | 35 | LIVE-MANUAL | v59.56 빅테크 분기 현금흐름: 첫 refresh-screener 실행 로그에서 9개사 모두 status ok이고 하이퍼스케일러 5개사 합계(complete)가 나오는 | manual |
| QA-DATA-SENTENCE-STATEMENT | _context/QA-CHECKLIST.md:714 | 2026-11-08 | 28 | LIVE-MANUAL | v59.74: 다음 08:00 KST 시장 해석 실행 뒤 public-data의 오늘 문장이 질문이 아니고, 홈 판정 카드에 '오늘의 쟁점'으로 나온다. | 2026-11-09 |
| QA-DATA-SEMIS-EVIDENCE-SOXX | _context/QA-CHECKLIST.md:715 | 2026-11-08 | 28 | LIVE-MANUAL | v59.74: 다음 갱신 뒤 public-data/market-snapshot.json evidenceQuotes의 반도체 행이 SOXX이고, AI 시장 해석이 반도체를  | 2026-11-09 |
| QA-DATA-HEADLINE-GLOSSARY | _context/QA-CHECKLIST.md:716 | 2026-11-08 | 28 | LIVE-MANUAL | v59.74: Worker 배포 뒤 새로 번역된 뉴스 제목에 'Muted'→'미묘한', 'oil prices'→'오일 가격' 같은 직역과 ' : Finance : JKN' | 2026-11-10 |
| QA-LEAN-02 | _context/QA-CHECKLIST.md:676 | 2026-11-15 | 21 | EXEC | v60.19 research-backtest.yml을 실행한 뒤 market-lean-backtest 산출물과 validation-gates의 marketLean 판정을  | node scripts/build-validation-gates.mjs --check |
| QA-LIVE-CHG-LIVE-01 | _context/QA-CHECKLIST.md:680 | 2026-11-15 | 21 | LIVE-MANUAL | v60.18 배포 뒤 첫 주말 배포본 홈 교차자산 줄 달러 지수 등락이 브리핑·market-snapshot.json 값과 같다. | 배포본 홈 #home-cross-assets [data-live-chg="DX-Y.NYB"]와 public-data/market-snapshot.json chan |
| QA-THEME-BENCH-LIVE-01 | _context/QA-CHECKLIST.md:681 | 2026-11-15 | 21 | LIVE-MANUAL | v60.18 push 뒤 첫 22:5xZ refresh-data 실행의 scenario-state.json: 미국 테마 행이 held(benchmark-lag)로 직전 단 | git show <22:5xZ·23:2xZ 커밋>:public-data/scenario-state.json 의 themes[].held 와 transitions  |
| QA-VERDICT-DIR-LIVE-01 | _context/QA-CHECKLIST.md:683 | 2026-11-15 | 21 | LIVE-MANUAL | v60.18 push 뒤 첫 refresh-data의 today-verdict.json heroLine이 그날 SOXX·S&P 500의 50일선 위치와 마지막 구간 방향( | git show <첫 refresh 커밋>:public-data/today-verdict.json 과 history.json SOXX·S&P 500 대조 |
| QA-TEMP-BASIS-01 | _context/QA-CHECKLIST.md:686 | 2026-11-15 | 21 | LIVE-MANUAL | v60.18 push 뒤 도쿄 오전(00:00~06:00Z) refresh-data의 market-temperature.json 닛케이 asOf가 직전 산출물보다 과거가  | git log -p public-data/market-temperature.json 의 markets.nikkei.asOf 연속 확인 |
| QA-TOUCH-LINK-01 | _context/QA-CHECKLIST.md:617 | 2026-11-18 | 18 | EXEC | 공용 이동 링크(.flow-next-link)와 종목 개요 근거 링크(.stock-read-point-link)는 375px에서도 --touch-min(24px) 이상이다 | node scripts/ci-ui-render-hygiene-check.mjs |
