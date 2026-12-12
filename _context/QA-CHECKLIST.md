---
verified_by: browser and fixture QA per item (summary; latest evidence in CURRENT-STATE.md and the item rows)
last_verified: 2026-12-12
confidence: medium
---

v60.19 이하 절의 검증 끝난 행은 절마다 `- 완료 <n>건: <QA id 목록>` 한 줄로 줄였다(id 없는 행은 개수만). 열린 행(`- [ ]`)은 원문 그대로 둔다. 행 전문은 git 히스토리: `git show d0bbbcae3:_context/QA-CHECKLIST.md`.

## v61.04 v61.04 문장 대상·기준·확인 수의 의미 (2026-12-12)

- [x] QA-V6104-Y1-01: P3078 크립토 테마는 '크립토 관련주'로 말함 — 재발 검사. verify_by: scripts/unit-cases/y1-meaning.mjs — 'v61.04 head: a crypto theme day says 크립토 관련주, never 크립토 alone'; scripts/unit-cases/y1-meaning.mjs — 'v61.04 a member row names its group as 크립토 관련주'; scripts/unit-cases/y1-meaning.mjs — 'v61.04 a member clause says 크립토 관련주 once'; scripts/unit-cases/y1-meaning.mjs — 'v61.04 group name: an asset-word theme is its related stocks'; scripts/unit-cases/y1-meaning.mjs — 'v61.04 group name: other themes keep their short name'
- [x] QA-V6104-Y1-02: P3079 지수 기사·상장시장 표기는 운영사에 연결되지 않음 — 재발 검사. verify_by: scripts/unit-cases/y1-meaning.mjs — 'v61.04 an index headline never links the exchange operator'; scripts/unit-cases/y1-meaning.mjs — 'v61.04 the company itself still links'; scripts/unit-cases/y1-meaning.mjs — 'v61.04 NASDAQ:NVDA is the listing venue of Nvidia'; scripts/unit-cases/y1-meaning.mjs — 'v61.04 the index headline keeps its real company subjects'; scripts/unit-cases/y1-meaning.mjs — 'v61.04 MSCI World is an index, MSCI Inc a company'; scripts/unit-cases/y1-meaning.mjs — 'v61.04 stories: an index or venue word is not its issuer'; scripts/unit-cases/y1-meaning.mjs — 'v61.04 stories: the company itself still links'
- [x] QA-V6104-Y1-03: P3080 확인 수는 계통으로, 다른 세부 주제는 다른 기록 — 재발 검사. verify_by: scripts/unit-cases/y1-meaning.mjs — 'v61.04 export and hearing are two records'; scripts/unit-cases/y1-meaning.mjs — 'v61.04 one story re-carried and one channel of three posts are two lineages'; scripts/unit-cases/y1-meaning.mjs — 'v61.04 the face says 기사 n건 · 한 채널 전언'; scripts/unit-cases/y1-meaning.mjs — 'v61.04 grade: one channel of six posts is single, two channels are relayed'; scripts/unit-cases/y1-meaning.mjs — 'v61.04 a one-channel event of six posts stays off the faces'
- [x] QA-V6104-Y1-04: P3081 기준 상품 이름과 반올림 전 차이 — 재발 검사. verify_by: scripts/unit-cases/y1-meaning.mjs — 'v61.04 the gap names SPY and rounds once (1.0 - (-0.0) read +1.0%p)'; scripts/unit-cases/y1-meaning.mjs — 'v61.04 no gap across two sessions'
- [x] QA-V6104-Y1-05: P3082 표시값 동률은 같은 순위·같은 주어 — 재발 검사. verify_by: scripts/unit-cases/y1-meaning.mjs — 'v61.04 -5.52% and -5.48% (both -5.5%) share a rank'; scripts/unit-cases/y1-meaning.mjs — 'v61.04 the flow head names both groups at -5.5% as the largest fall'
- [x] QA-V6104-Y1-06: P3083 머리 주어는 지수 기여 순 — 재발 검사. verify_by: scripts/unit-cases/y1-meaning.mjs — 'v61.04 12/11 shape: semis lift the index while the broad market lags'; scripts/unit-cases/y1-meaning.mjs — 'v61.04 without index weights a nine-stock theme still cannot head the day'; scripts/unit-cases/y1-meaning.mjs — 'v61.04 the head reads the group share from the weights the page holds'; scripts/unit-cases/y1-meaning.mjs — 'v61.04 without weights the members' market cap weighs the group'; scripts/unit-cases/y1-meaning.mjs — 'v61.04 counting members, a group against the index cannot head an up day'; scripts/unit-cases/y1-meaning.mjs — 'v61.04 group share: the producer value first, then the members' published weights'; scripts/unit-cases/y1-meaning.mjs — 'v61.04 producer and reader rank by the same share'; scripts/unit-cases/y1-meaning.mjs — 'v61.04 breadth: fewer members up says more stocks fell'; scripts/unit-cases/y1-meaning.mjs — 'v61.04 breadth: the equal weight against the index without a members count to back it'; scripts/unit-cases/y1-meaning.mjs — 'v61.04 breadth: the Russell 2000 is 소형주'; scripts/unit-cases/y1-meaning.mjs — 'v61.04 breadth: no 동일가중 jargon, no 급등 for a 2.6% group, within HEAD_MAX'; scripts/unit-cases/y1-meaning.mjs — 'v61.04 a lead move past the large-move rule is 급락'
- [x] QA-V6104-Y1-07: P3084 앞선 날 발표는 날짜·과거형, 그 세션 사건이 먼저 — 재발 검사. verify_by: scripts/unit-cases/y1-meaning.mjs — 'v61.04 a release of 12/10 under the 12/11 face is dated and past'; scripts/unit-cases/y1-meaning.mjs — 'v61.04 on its own session the release keeps its present reading'; scripts/unit-cases/y1-meaning.mjs — 'v61.04 the session's own event leads an earlier, heavier one'
- [x] QA-V6104-Y1-08: P3085 이유 문장은 큰 움직임의 이유만 — 재발 검사. verify_by: scripts/unit-cases/y1-meaning.mjs — 'v61.04 why names the +8.7% row's cause first and not a -0.4% row's'; scripts/unit-cases/y1-meaning.mjs — 'v61.04 kinds counts the reasons the rows print'
- [x] QA-V6104-Y10-01: P3086 일부만 대응된 매도가 손익에서 통째로 빠진 것처럼 안내됨 — 재발 검사. verify_by: scripts/unit-cases/y10-trade-journal.mjs — 'v61.04 partial: each sell is full / partial (matched, unmatched) / none'; scripts/unit-cases/y10-trade-journal.mjs — 'v61.04 partial: the notice is worded from the matched and unmatched quantities'; scripts/unit-cases/y10-trade-journal.mjs — 'v61.04 panel: the partial sell is worded from its quantities'; scripts/unit-cases/y10-trade-journal.mjs — 'v61.04 FIFO reference: all 90 combinations match the independent computation'
- [x] QA-V6104-Y10-02: P3087 같은 날 매도 뒤 매수가 이익으로 끝난 거래가 됨 — 재발 검사. verify_by: scripts/unit-cases/y10-trade-journal.mjs — 'v61.04 same-day: a sell timed before the buy is not a closed winning trade'; scripts/unit-cases/y10-trade-journal.mjs — 'v61.04 same-day: a sell only a later-entered same-day buy covers is 순서 불명, not closed'; scripts/unit-cases/y10-trade-journal.mjs — 'v61.04 same-day: an old record without time or sequence reads, and its same-day order is unknown'; scripts/unit-cases/y10-trade-journal.mjs — 'v61.04 panel: a sell entered before a same-day buy is 순서 불명, not a closed trade'
- [x] QA-V6104-Y10-03: P3088 거래 기록 폼에 통화 입력이 없음 — 재발 검사. verify_by: scripts/unit-cases/y10-trade-journal.mjs — 'v61.04 panel: the form has an optional time and a currency defaulting from the symbol'; scripts/unit-cases/y10-trade-journal.mjs — 'v61.04 panel: an entry stores the chosen currency and the next sequence'; scripts/unit-cases/y10-trade-journal.mjs — 'v61.04 currency: 60 mixed-currency journals keep every total in its currency'
- [x] QA-V6104-Y10-04: P3089 관측 승률과 본전 승률의 분모가 달랐음 — 재발 검사. verify_by: scripts/unit-cases/y10-trade-journal.mjs — 'v61.04 break-even: win rate and break-even rate share the flat-excluded denominator'; scripts/unit-cases/y10-trade-journal.mjs — 'v61.04 break-even: the sentence states its sample'; scripts/unit-cases/y10-trade-journal.mjs — 'v61.04 break-even: at least 100 random samples agree'
- [x] QA-V6104-Y10-05: P3090 한 번의 매도를 매수 조각 수만큼 표본으로 셈 — 재발 검사. verify_by: scripts/unit-cases/y10-trade-journal.mjs — 'v61.04 sample: one sell against ten 1-share buys is one trade and still a small sample'; scripts/unit-cases/y10-trade-journal.mjs — 'v61.04 sample: 120 journals x 10 splits all read the same'
- [x] QA-V6104-Y10-06: P3091 "0일의 5.0배" 비율과 아주 작은 수량의 소실 — 재발 검사. verify_by: scripts/unit-cases/y10-trade-journal.mjs — 'v61.04 zero: a 0-day median winner gets no ratio'; scripts/unit-cases/y10-trade-journal.mjs — 'v61.04 zero: all 80 hold-day pairs print no ratio over 0'; scripts/unit-cases/y10-trade-journal.mjs — 'v61.04 tiny: a stored tiny quantity is matched and stays open, never dropped'; scripts/unit-cases/y10-trade-journal.mjs — 'v61.04 panel: a tiny quantity is refused with a plain reason'
- [x] QA-V6104-Y10-07: P3092 61번째 기록에 닿을 수 없고, 같은 식별자 두 기록이 함께 삭제됨 — 재발 검사. verify_by: scripts/unit-cases/y10-trade-journal.mjs — 'v61.04 panel: 61 records show 60 rows and offer 더 보기'; scripts/unit-cases/y10-trade-journal.mjs — 'v61.04 panel: 더 보기 reaches the 61st record'; scripts/unit-cases/y10-trade-journal.mjs — 'v61.04 panel: deleting one of two records sharing an id deletes one'; scripts/unit-cases/y10-trade-journal.mjs — 'v61.04 ids: a repeated id is renamed and counted, an unreadable record counted'; scripts/unit-cases/y10-trade-journal.mjs — 'v61.04 ids: a missing id is derived from the record and the same on every read'
- [x] QA-V6104-Y11-01: 지난 세션 비교의 판정 대수와 보관: 같은 정의·모델·시장의 더 늦은 완료 세션끼리만 비교하고, 신규·이탈·자료 부족 전이·유지·유니버스 변화가 합집합을 정확히 나누며, 뒤집힌 조건은 엔진의 잎 판정에서 읽고 이전 값이 없으면 조건만 말함. 화면별 두 세션 쌍은 같은 세션 재조회·같은 날짜 재발행에 회전하지 않고 12개 화면을 넘으면 가장 오래 안 본 화면부터 지움. verify_by: scripts/unit-cases/y11-session-diff.mjs — 'v61.04 session diff: the transitions partition the union exactly', 'v61.04 session diff: a symbol in one universe only is listed apart, not entered or left', 'v61.04 session diff: entered, left, toUnknown, fromUnknown and kept are the engine verdicts', 'v61.04 session diff: another definition is not compared', 'v61.04 session diff: another model is not compared', 'v61.04 session diff: another market is not compared', 'v61.04 session diff: the same session is not compared', 'v61.04 session diff: an older session is not compared', 'v61.04 session diff: a left row names the leaf that failed with its values', 'v61.04 session line: a value the previous session did not keep is not invented; the condition alone is said', 'v61.04 session store: the same session viewed twice does not rotate', 'v61.04 session store: a republished session replaces the current one', 'v61.04 session store: a third session evicts the oldest and the kept pair diffs', 'v61.04 session store: past the bound the least recently viewed screen goes', 'v61.04 session store: its own database, the run archive untouched', 'v61.04 session store: without IndexedDB the store is unavailable and the feature stays absent', 'v61.04 session diff property: over random pass sets the counts sum to the universe and the passed sets balance'
- [x] QA-V6104-Y11-02: 스크리너 순위 탭 머리 문장 아래 'M/D 종가 대비 새로 통과 N · 빠짐 N · 자료 부족으로 바뀜 N' 한 줄: 비교할 수 있을 때만, 조건을 고친 직후에는 표시 없음. 새로 통과는 표를 그 행으로 좁히고 행마다 '새로' 글자 표시, 빠짐·자료 부족은 뒤집힌 조건이나 빠진 입력을 적은 짧은 목록, 다시 누르거나 비교 해제로 복원, 초점은 누른 버튼으로. 점검기는 화면 로드 뒤에 불러와 부팅 번들에 들어가지 않음. verify_by: scripts/unit-cases/y11-session-diff.mjs — 'v61.04 session line: the flipped condition reads value then → now and the threshold', 'v61.04 session line: an entered row names the condition it now meets', 'v61.04 session line: a row that lost an input names the input, not a condition it failed', 'v61.04 session line: the three counts are new passes, pass→fail and pass→unknown'; scripts/ci-screener-controls-contract.mjs (the session line is excluded from the setup-control count as a result reading)
- [x] QA-V6104-Y12-01: v61.04 부팅 모듈 묶음과 첫 6.5초 지연 로드가 예산 안으로 돌아옴(예산 상향 없음): 미국 상장 목록·대화 저장소·데이터 출처 렌즈 목록·지식 링크 도착 메모가 쓰일 때만 로드됨. verify_by: node scripts/ci-boot-bundle-budget-check.mjs (gzip ≤ bootModuleBudget); node scripts/ci-boot-interaction-check.mjs (post-boot lazy JS ≤ postBootLazyBudget); scripts/ci-esm-core-unit-check.mjs — 'a screen with lenses needs 데이터 출처 provider rows'; scripts/ci-us-listings-check.mjs — 'the listing is not on the boot path'
- [x] QA-V6104-Y13-01: P3093 다른 수집기 커밋으로 main이 움직여도 최신 커밋이 Pages로 넘어감 — 재발 검사. verify_by: scripts/ci-codex-structure-regression-fixture.mjs — 'v61.04 a head that moved while CI ran is the revision handed to Pages'
- [x] QA-V6104-Y13-02: P3094 읽지 못하는 검색 사이트를 빼고 한 번 다시 물음 — 재발 검사. verify_by: scripts/unit-cases/shared-ai-retry.mjs — 'v61.04 shared-ai-retry: refused search sites are dropped and the request asked once more'
- [x] QA-V6104-Y2-01: P3095 개념 질문은 개인 자료 없이, 보유·관심 질문은 그 범위만 — 재발 검사. verify_by: scripts/unit-cases/y2-chat-scope.mjs — 'v61.04 the question decides the scope', 'v61.04 a consented turn carries only its scope's data', 'v61.04 the consent card is asked only for a personal scope', 'v61.04 no consent or a turn exclusion sends nothing personal', 'v61.04 the scope matrix covers every class on both routes, with time words'
- [x] QA-V6104-Y2-02: P3095 입력창 위 포함 안내와 이번 질문 제외가 재시도까지 유지 — 재발 검사. verify_by: scripts/unit-cases/y2-chat-scope.mjs — 'v61.04 the input note names what this answer includes and how to leave it out', 'v61.04 an exclusion holds for the same question (retry) and ends at another', 'v61.04 the panel keeps the exclusion for the turn and shows the include note, logging no question or list', 'v61.04 the consent card names the scope it sends', 'v61.04 the route is a hint only for a question with no subject'
- [x] QA-V6104-Y2-03: P3096 종목 추천에만 비교 표본, 1종목 표본은 분산이라 하지 않음 — 재발 검사. verify_by: scripts/unit-cases/y2-chat-scope.mjs — 'v61.04 the stock sample goes only with a stock-recommendation intent', 'v61.04 recommendation intent read by its object', 'v61.04 a one-row sample is not called 분산 and names its scope, date and exclusions', 'v61.04 the 주 suffix sweep: 22 stock nouns, 29 other 주 words'
- [x] QA-V6104-Y2-04: P3097 결측 값은 0이 아님(모델 입력·화면·답변 숫자 근거) — 재발 검사. verify_by: scripts/unit-cases/y2-chat-scope.mjs — 'v61.04 the sample and the screen print a missing move as nothing and a real 0 as flat', 'v61.04 the sample row keeps a blank move missing', 'v61.04 a missing quote never becomes a checked price of 0'
- [x] QA-V6104-Y2-05: P3098 보안 문장이 실제 전송 범위를 그대로 말함 — 재발 검사. verify_by: scripts/unit-cases/y2-chat-scope.mjs — 'v61.04 the security sentence says what is stored, when holdings, checks and watchlist are used, and what is never sent'
- [x] QA-V6104-Y3-01: P3099 배율 없는 표 금액이 화면·요약 표·채팅 도구에 숫자로 나가지 않음. verify_by: scripts/unit-cases/y3-brief-amounts.mjs — 'v61.04 a money row with no scale word is withheld, small or large', 'v61.04 parentheses or a sign do not prove a scale', 'v61.04 an explicit zero stays a zero', 'v61.04 a withheld row keeps label and metric only: no value, note, quote, estimate or computed change', 'v61.04 every screen and chat tool reading the shared copy gets the withheld rows', 'v61.04 a withheld row is left out of the face summary; the other rows stay', 'v61.04 the detail block lists no withheld row and appends the one note to the source line'
- [x] QA-V6104-Y3-02: P3100 재검증 실패가 verifier를 올리지 않고, 같은 원문으로 다시 과금하지 않으며, 성공만 verifier를 올림. verify_by: scripts/unit-cases/y3-brief-amounts.mjs — 'v61.04 an exhibit fetch failure records the attempt, keeps the verifier and the queue, pays nothing', 'v61.04 a model failure records the attempt with the exhibit hash and keeps the old content unverified', 'v61.04 the same version on the same exhibit is not paid for again and stays queued', 'v61.04 a changed exhibit, or one read after a fetch failure, is tried again', 'v61.04 a successful re-verification raises the verifier, clears the attempt and stores the scaled row with its column period'
- [x] QA-V6104-Y3-03: P3101 표 값의 기간 열이 저장되고 누계 열은 분기 컨센서스와 비교되지 않음. verify_by: scripts/unit-cases/y3-brief-amounts.mjs — 'v61.04 the first column of a three-and-nine-month table is the quarter', 'v61.04 the third column of a three-and-nine-month table is the year to date', 'v61.04 the checked row keeps its scale and its column period', 'v61.04 a year-to-date cell is never compared with the quarter consensus'
- [x] QA-V6104-Y3-04: 저장 브리프의 배율 없는 표 행을 자기 공시 원문에서 모델 호출 없이 다시 읽어 배율과 기간 열을 붙임. verify_by: scripts/unit-cases/y3-brief-amounts.mjs — 'v61.04 a stored row found in its exhibit takes the caption scale (thousands)', 'v61.04 a millions caption scales its row', 'v61.04 a recovered year-to-date cell is tagged cumulative', 'v61.04 a row whose quote is not in the exhibit verbatim stays unproven', 'v61.04 a caption with no scale word leaves the row unproven', 'v61.04 a row already scaled is left untouched', 'v61.04 the pass reads at most RESCALE_PER_RUN exhibits a run, oldest first', 'v61.04 a recovered scale costs no model call, leaves verifier and records the read', 'v61.04 the same exhibit is not fetched again; the next run takes the remaining brief'
- [x] QA-V6104-Y4-01: P3102 표 검색 0건의 결과 해석과 검색어만 지우기 — 재발 검사. verify_by: scripts/unit-cases/y4-interactions.mjs — 'v61.04 a search with no row says 검색 결과 0 beside 조건 통과 332 on the table line'; scripts/unit-cases/y4-interactions.mjs — 'v61.04 조건 모두 지우기 lists the search, sector, pass-only switch and custom conditions it changes'; scripts/ci-screener-controls-contract.mjs — 'v61.04 검색어만 지우기 must clear the search alone and return focus to it'
- [x] QA-V6104-Y4-02: P3103 근거 시트 Esc 한 번에 원래 행으로 복귀 — 재발 검사. verify_by: scripts/unit-cases/y4-interactions.mjs — 'v61.04 opening the sheet closes the explanation card of the row behind it'; scripts/unit-cases/y4-interactions.mjs — 'v61.04 the first Escape closes the card opened inside the sheet and leaves the sheet'; scripts/ci-screener-controls-contract.mjs — 'v61.04 one Escape must close the evidence and return focus to the'; scripts/ci-screener-controls-contract.mjs — 'v61.04 the close button must return focus to the'
- [x] QA-V6104-Y4-03: P3104 사전 분류 선택 뒤 초점과 선택 유지 — 재발 검사. verify_by: scripts/unit-cases/y4-interactions.mjs — 'v61.04 a category choice keeps its button: focus and the selection stay on it'; scripts/unit-cases/y4-interactions.mjs — 'v61.04 a category empty for the query falls back to 전체, which takes focus and the selection'; scripts/ci-responsive-browser-check.mjs — 'a glossary category choice must keep its button with focus and the selection (v61.04)'
- [x] QA-V6104-Y4-04: P3105 뉴스 전체 검색의 마감 묶음·이후 속보 범위 — 재발 검사. verify_by: scripts/unit-cases/y4-interactions.mjs — 'v61.04 a later row is found by its Korean title'; scripts/unit-cases/y4-interactions.mjs — 'v61.04 a later row is found by its ticker'; scripts/unit-cases/y4-interactions.mjs — 'v61.04 a search with no result names the bundle window and the later range it searched'; scripts/ci-architecture-browser-check.mjs — 'v61.04 전체 뉴스 search must find later rows by Korean and original title'
- [x] QA-V6104-Y4-05: P3106 도움말 유의사항의 판단 지원 문구 — 재발 검사. verify_by: scripts/unit-cases/y4-interactions.mjs — 'v61.04 the guide cautions carry no instruction to set stops and sizes or to check weights first'; scripts/unit-cases/y4-interactions.mjs — 'v61.04 the loss-risk and AI-limit notices stay'
- [x] QA-V6104-Y4-06: v61.04 순위 근거의 기준 대비 차이는 반올림 전 값에서 한 번 계산하고 요인 막대는 비교 기준과 기간을 말함; 스크리너 정적 표 머리는 th 안의 버튼. verify_by: scripts/unit-cases/y4-interactions.mjs — 'v61.04 the inspector reads the 3-month gap from the unrounded returns and names the benchmark as the ETF'; scripts/unit-cases/y4-interactions.mjs — 'v61.04 every static screener sort header is a button inside its th, no th carries role=button'
- [x] QA-V6104-Y6-01: P3107 복원 중 어느 키에서 실패·예외가 나도 저장소 전체가 이전 상태와 바이트까지 같고 문구는 '아무것도 바꾸지 않았습니다'뿐. verify_by: scripts/unit-cases/y6-restore.mjs — 'v61.04 quota at …', 'v61.04 throw at …': storage and cache equal the state before, byte for byte; scripts/ci-portfolio-vault-e2e.mjs — 'v61.04 restore_quota_on_one_key_changes_nothing', 'v61.04 restore_quota_state_survives_reload_unmixed'
- [x] QA-V6104-Y6-02: P3107 복원 도중 탭이 닫히면 다음 로드가 이전 기록으로 되돌린 뒤 한 번 새로고침하고 그 사실을 알림. verify_by: scripts/unit-cases/y6-restore.mjs — 'v61.04 tab closed at …: the next load rolls the journal back'; scripts/ci-portfolio-vault-e2e.mjs — 'v61.04 unfinished_restore_rolls_back_at_load'
- [x] QA-V6104-Y6-03: P3107 확인창을 연 뒤 다른 탭이 기록을 바꾸면 누름은 쓰지 않고 새 범위로 확인창을 다시 엶. verify_by: scripts/unit-cases/y6-restore.mjs — 'v61.04 a confirm opened before another tab saved writes nothing'; scripts/ci-portfolio-vault-e2e.mjs — 'v61.04 stale_confirm_reopens_with_other_tab_scope'
- [x] QA-V6104-Y6-04: P3108 확인창의 현금 수와 섹션별 제외 행이 복원할 정규화 스냅숏과 같음. verify_by: scripts/unit-cases/y6-restore.mjs — 'v61.04 the confirm does not promise a currency it will not write', 'v61.04 the confirm names dropped … rows'
- [x] QA-V6104-Y6-05: P3108 보유 0종목이어도 백업에 들어가는 기록이 있으면 30일 백업 알림이 나옴. verify_by: scripts/unit-cases/y6-restore.mjs — 'v61.04 a journal and a watchlist with no holding still get the backup reminder'
- [x] QA-V6104-Y6-06: P3108 매매일지의 time·seq가 내보내기 → 가져오기 → 복원에서 그대로 남음. verify_by: scripts/unit-cases/y6-restore.mjs — 'v61.04 time and seq survive export, parse and restore'
- [x] QA-V6104-Y7-01: P3109 사후 검증 모델 일치를 세 사실로 나눔 — 재발 검사. verify_by: scripts/unit-cases/y7-rank-validation.mjs — 'v61.04 a four-price-factor study against the six-factor live model: submodel match, not the full model'
- [x] QA-V6104-Y7-02: P3110 후보 기록 세 범위와 첫 결과일 — 재발 검사. verify_by: scripts/unit-cases/y7-rank-validation.mjs — 'v61.04 the empty state says the three scopes apart and the calendar date'
- [x] QA-V6104-Y7-03: P3111 시장별 비중복 표본 — 재발 검사. verify_by: scripts/unit-cases/y7-rank-validation.mjs — 'v61.04 the Korean and pooled evidence drop the entry that overlaps in Korea'
- [x] QA-V6104-Y7-04: 순위 상시 불변식: 5개 프로필 × 미국·한국을 공개 자료로 돌려 표시 가중=적용 가중, 결측 80% 기준, 동률 중앙 순위 백분위, 시장별 모집단, 시총순≠순위를 자체 참조 계산으로 대조. verify_by: scripts/unit-cases/y7-rank-validation.mjs — 'v61.04 rank invariant ran every profile × market' (실데이터, 불일치 0)
- [x] QA-V6104-Y7-05: 사후 검증 머리가 '순위가 높을수록 더 오름'을 암시하지 않고 측정 횟수만 말함; 행 이유 단어가 '섹터 내'와 모멘텀 12-1개월 창을 밝힘. verify_by: scripts/unit-cases/y7-rank-validation.mjs — 'v61.04 the undecided head states the measured count, not a promise' / 'v61.04 the reason word names the sector comparison and the 12-1 window'
- [x] QA-V6104-Y8-01: P3112 논지 초안이 열린 기록 접기·초점·새로고침 뒤 복원 — 재발 검사. verify_by: scripts/unit-cases/y8-transitions.mjs — 'v61.04 thesis draft: the parent 기록 fold opens'; scripts/unit-cases/y8-transitions.mjs — 'v61.04 thesis draft: focus moves to the first field left to fill'; scripts/unit-cases/y8-transitions.mjs — 'v61.04 thesis draft: the arrival is announced'; scripts/unit-cases/y8-transitions.mjs — 'v61.04 thesis draft: the draft is in the journal store'; scripts/unit-cases/y8-transitions.mjs — 'v61.04 thesis draft: a reload restores the draft'; scripts/unit-cases/y8-transitions.mjs — 'v61.04 thesis draft: another journal write keeps the draft restorable'; scripts/unit-cases/y8-transitions.mjs — 'v61.04 thesis draft: 초안 지우기 empties the form and the store'
- [x] QA-V6104-Y8-02: P3113 스크리너 테마 범위가 주소에 남고 칩 제거로 빠짐 — 재발 검사. verify_by: scripts/unit-cases/y8-transitions.mjs — 'v61.04 theme scope: the chip writes the theme into the address'; scripts/unit-cases/y8-transitions.mjs — 'v61.04 theme scope: a reload reads the theme and its words back'; scripts/unit-cases/y8-transitions.mjs — 'v61.04 theme scope: removing the chip removes the theme from the address'; scripts/unit-cases/y8-transitions.mjs — 'v61.04 theme scope: a Korean theme names its market'; scripts/unit-cases/y8-transitions.mjs — 'v61.04 theme scope: never written into another screen's address'; scripts/unit-cases/y8-transitions.mjs — 'v61.04 theme scope: the mount reads the address and every scope change writes it'; scripts/unit-cases/y8-transitions.mjs — 'v61.04 theme scope: back/forward and an edited address on the screener set the scope the address names (7 moves)'; scripts/unit-cases/y8-transitions.mjs — 'v61.04 theme scope: the mount listens to hashchange and popstate and reads with the same reader'
- [x] QA-V6104-Y8-03: P3114 돌아가기가 링크의 문서 주소를 엶 — 재발 검사. verify_by: scripts/unit-cases/y8-transitions.mjs — 'v61.04 return: the macro note reads the registered metric and period'; scripts/unit-cases/y8-transitions.mjs — 'v61.04 return: the button opens principles?lesson=A1, not history.back'; scripts/unit-cases/y8-transitions.mjs — 'v61.04 return: a return without a document key opens its route'; scripts/unit-cases/y8-transitions.mjs — 'v61.04 return: the principles and atlas arrival panels return with returnToDocument, not history.back'
- [x] QA-V6104-Y8-04: P3115 모든 리서치 링크 목표의 지표 ID·기간이 목적지에 있음 — 재발 검사. verify_by: scripts/unit-cases/y8-transitions.mjs — 'v61.04 metric ids: all 227 targets name a metric and period their destination lists'; scripts/unit-cases/y8-transitions.mjs — 'v61.04 metric ids: all 36 재무 공시 links show their arrival note'; scripts/unit-cases/y8-transitions.mjs — 'v61.04 metric ids: a metric the screen lacks is said in one line'; scripts/unit-cases/y8-transitions.mjs — 'v61.04 metric ids: a link written with the label before ids still reads'; scripts/unit-cases/y8-transitions.mjs — 'v61.04 metric ids: a frame link written in words is shown as written'; scripts/unit-cases/y8-transitions.mjs — 'v61.04 metric ids: 재무 공시 reads the one registry'; scripts/unit-cases/y8-transitions.mjs — 'v61.04 metric ids: 기술적 분석 shows the arrival note'
- [x] QA-V6104-Y8-05: P3116 두 진입 방식 모두 별칭 링크의 키를 지킴 — 재발 검사. verify_by: scripts/unit-cases/y8-transitions.mjs — 'v61.04 alias: 227 targets × 2 entry ways keep metric, timeframe and return'; scripts/unit-cases/y8-transitions.mjs — 'v61.04 alias: the 13 retired #technical targets reach #charts with their keys on both entry ways'
- [x] QA-V6104-Y8-06: P3117 일회용 전달이 이동 하나에 묶임 — 재발 검사. verify_by: scripts/unit-cases/y8-transitions.mjs — 'v61.04 handoff: a mismatched subject leaves the handoff for its own reader'; scripts/unit-cases/y8-transitions.mjs — 'v61.04 handoff: a second link to another screen does not overwrite the first'; scripts/unit-cases/y8-transitions.mjs — 'v61.04 handoff: an old handoff expires'; scripts/unit-cases/y8-transitions.mjs — 'v61.04 handoff: arriving at its own screen keeps it'; scripts/unit-cases/y8-transitions.mjs — 'v61.04 handoff: leaving for another screen drops it'
- [x] QA-V6104-Y9-01: P3118 확대 화면에서 초점이 하단 탭 막대에 가려지지 않음 — 재발 검사. verify_by: scripts/ci-touch-ergonomics-browser-check.mjs — 'v61.04 focused control under the fixed tab bar (scroll padding belongs on #main-content)'
- [x] QA-V6104-Y9-02: P3119 강제 색상에서 검색·경고 아이콘이 보임 — 재발 검사. verify_by: scripts/ci-touch-ergonomics-browser-check.mjs — 'v61.04 forced colors: a mask-drawn shell glyph paints no pixel'
- [ ] QA-V6104-Y9-03: P3120 낮은 화면에서 AI 패널의 닫기가 입력 초점 뒤에도 보임. verify_by: 수동: 320x205에서 AI 열기 후 닫기 버튼과 입력칸이 함께 화면 안에 있는지 확인
- [x] QA-V6104-Y9-04: P3121 검색 0건·로딩·실패가 상시 상태 노드에서 알려짐 — 재발 검사. verify_by: scripts/ci-search-surface-contract.mjs — 'v61.04 a search with no result says so in the persistent status node'; scripts/ci-search-surface-contract.mjs — 'v61.04 the result list adds no second live region'
- [x] QA-V6104-Y9-05: P3122 다시 시도 성공 뒤 초점이 화면 제목으로 이어짐 — 재발 검사. verify_by: scripts/ci-sa-02-outage-browser-fixture.mjs — core-file-failure focusAfterRetry === 'heading'
- [x] QA-V6104-Y9-06: 상단 줄의 시세 칩·검색·도움말·AI 겹침 0 — 상설 검사. verify_by: scripts/ci-touch-ergonomics-browser-check.mjs — 'v61.04 topbar: quote status, 검색, 도움말 and AI overlap or leave the screen'

## v61.03 v61.03 하루 모양별 화면 문장 (2026-12-12)

- [x] QA-V6103-X8-01: P3071 오늘의 한국장 블록은 대기 순서를 짧은 인용으로만 말하고, 대기 문장은 시장 상태 › 한국에만 있음. verify_by: scripts/unit-cases/x8-day-shapes.mjs — 'v61.03 down-broad: 오늘 quotes the pending order in its own words', 'v61.03 up-narrow: the quote shares no reading sentence with 시장 상태 › 한국', 'v61.03 오늘 prints the quote, never the pending sentences'
- [x] QA-V6103-X8-02: P3072 AI 자금 조달 사슬 집계는 매크로 › 주제별 한 곳에서만 인용되고 시장 상태는 링크만 둠. verify_by: scripts/unit-cases/x8-day-shapes.mjs — 'v61.03 the branch pointer is the way to 테마와 섹터 without the count sentence', 'v61.03 the AI-capex branch links without the count'
- [x] QA-V6103-X8-03: P3073 뉴스 › 발표는 어떤 시즌에도 자기 머리를 갖고 주요의 하루 문장을 쓰지 않음. verify_by: scripts/unit-cases/x8-day-shapes.mjs — 'v61.03 mixed: 발표 has a head sentence of its own within the head limit', 'v61.03 the head says which way the reports closed', 'v61.03 발표 paints releasesHeadSaid'
- [x] QA-V6103-X8-04: P3074 이야기 줄과 연결 줄은 한 블록이고 빈 호스트의 첫 그림 높이 유지는 그대로. verify_by: scripts/unit-cases/x8-day-shapes.mjs — 'v61.03 the story line and its bridges share one body', 'v61.03 the body keeps the line spacing and the empty host keeps its first-paint hold'
- [x] QA-V6103-X8-05: P3075 원장 원인이 없는 날 뉴스와 자산군은 기사 제목이 꼽은 이유를 기사의 말로 밝혀 씀. verify_by: scripts/unit-cases/x8-day-shapes.mjs — 'v61.03 up-broad: 뉴스 says the reason the index headline gave', 'v61.03 a headline pointing the other way is not the move's reason', 'v61.03 자산군: an unusual asset day without a ledger cause carries its headlines' reason'
- [x] QA-V6103-X8-06: P3076 투자 심리·지수·5거래일 머리가 모든 하루 모양에서 화면 수치로 이유를 말함. verify_by: scripts/unit-cases/x8-day-shapes.mjs — 'v61.03 every 투자 심리 head cell carries its why', 'v61.03 down-broad: the 지수 lead says what presses or holds the indexes', 'v61.03 down-broad: the week head carries why and so-what'
- [x] QA-V6103-X8-07: P3077 테마 요약과 테마 상세가 모든 하루 모양에서 이유를 말하고 원인은 원장·종목 사건에서만 가져옴. verify_by: scripts/unit-cases/x8-day-shapes.mjs — 'v61.03 mixed: the 요약 head says why without a ledger cause', 'v61.03 mixed: a member's own event explains the group ahead as that company's', 'v61.03 a theme day inside the themes' common move says so, with no cause of its own'

## v61.02 신용 읽기 하나 (2026-12-12)

- [x] QA-CREDIT-ONE-READING-01: 신용 판정·문장·뒤집힘 문장이 하나의 읽기(creditJudgement)에서 나오고, 좁아지는 구간은 판정 근거를 먼저 말하며, 수준이 기록 상단이면 부담 기준 아래인 이유를 함께 말한다(P2978). verify_by: node scripts/ci-esm-core-unit-check.mjs — 'v61.02 today: a narrowing window opens with the move and the basis', 'v61.02 today: the sentence says why a 95th-percentile level and a +35bp month are 중립'
- [x] QA-CREDIT-ONE-UNIT-01: 신용 스프레드 수치는 본문에서 bp 하나, 얼굴에서 %p 하나로 찍히고 '3.65%' 같은 세 번째 단위가 없다(P2978). verify_by: node scripts/ci-esm-core-unit-check.mjs — 'v61.02 [today] the owner sentence counts the spread in bp only (no "3.65%", no %p)', 'v61.02 [today] the face form prints every spread figure in %p'
- [x] QA-VALUE-BANDS-SHARE-01: 시장 폭 문장의 비율 낱말(일부·절반 안팎·대부분·거의 전부)은 같은 문장의 상승 종목·50일선 위 비율에서 고르고, 고정 '절반 이상'·'일부'·'소수'가 없다(P2979). verify_by: node scripts/ci-esm-core-unit-check.mjs — 'v61.02 the 12/10 시장 폭 head sizes 94% of members falling as 대부분', 'v61.02 a share word is the band of its value (94 대부분, 55 절반 안팎, 20 일부, 97 거의 전부)', 'v61.02 no 시장 폭 sentence fixes a share word or sizes {b} without reading it'
- [x] QA-VALUE-BANDS-LINE-01: 선을 확인하는 문장은 값이 선 위면 '위를 지키는지', 아래면 '되찾는지'를 쓴다(12/10 SOXX 50일선 -17.6% → '되찾는지')(P2979). verify_by: node scripts/ci-esm-core-unit-check.mjs — 'v61.02 the check on a line follows the side the value is on (12/10 SOXX -17.6% under its 50-day)'
- [x] QA-VALUE-BANDS-RANGE-01: 가격 온도 연결 문장과 금리 중립 머리는 1년 범위 위치를 3등분으로 읽는다(S&P 500 48% → 가운데쯤, 10년 금리 72% → 위쪽)(P2979). verify_by: node scripts/ci-esm-core-unit-check.mjs — 'v61.02 the cooling bridge says the 12/10 range (48%) as 가운데쯤', 'v61.02 the neutral rates words follow the 20-session change and the year-range third', 'v61.02 12/10 금리 head from the fixture'
- [x] QA-THEME-STAGE-MONTH-01: 테마 단계 풀이의 한 달 부분은 그 테마의 지수 대비 한 달 값과 띠에서 고르고, 띠 안이면 '지수와 비슷', 자기 한 달이 마이너스인 개선 시도는 '덜 내렸습니다'로 말한다(P2980). verify_by: node scripts/ci-esm-core-unit-check.mjs — 'v61.02 a 후행 stage whose month is inside the band says the month is even (12/10 US 방산 +3.5%p)', 'v61.02 개선 시도 with its own month down says it fell less, not that it rose'
- [x] QA-THEME-STAGE-LINE-01: '단계가 바뀌려면'의 50일선 조건은 규칙선 숫자를 읽어 풀이한다(P2980). verify_by: node scripts/ci-esm-core-unit-check.mjs — 'v61.02 the 50-day condition reads its own line'
- [x] QA-APP-READING-01: 자금 흐름 방향과 테마 이익 전망 해석 문장은 '앱 판단:'으로 표시되고, 수치 문장과 분리된다(P2981). verify_by: node scripts/ci-esm-core-unit-check.mjs — 'v61.02 the fund-flow lean is the app reading', 'v61.02 a theme month read as earnings is the app reading', 'v61.02 the revisions reading of the price is the app reading'
- [x] QA-CHANNEL-EARNINGS-01: 시장 신호 카드의 실적 집계는 카드가 찍는 행의 판정 수와 같고, 엇갈린 분기는 '엇갈림'으로 따로 센다(P2982). verify_by: node scripts/ci-esm-core-unit-check.mjs — 'v61.02 the earnings tally equals the count of the row verdicts', 'v61.02 a mixed quarter is its own class, never a beat or a miss', 'v61.02 the tally clause and the mixed row say 엇갈림'
- [x] QA-CHANNEL-EARNINGS-02: 확인된 실적 요약이 있는 분기는 채널 행과 집계에서 빠지고 발표 요약만 그 결과를 말한다(P2982). verify_by: node scripts/ci-esm-core-unit-check.mjs — 'v61.02 a quarter a checked brief summarises leaves the channel rows; other kinds stay', 'v61.02 뉴스 passes the channel card only the quarters no brief owns'
- [x] QA-REASON-CELL-01: 뉴스 사건·브리핑 움직인 것의 이유 칸은 출처 종류만 남은 글자('보도', '관련 보도', '외 5건')를 찍지 않는다(P2983). verify_by: node scripts/ci-esm-core-unit-check.mjs — 'v61.02 a kind-only reason is no reason; a reason that names its subject is', 'v61.02 a 사건 row with a kind-only reason prints no reason', 'v61.02 브리핑 prints no "관련 보도" cause line'
- [x] QA-REASON-CELL-02: 동사 사전형으로 끝났거나 생산 단계에서 실패로 표시된 번역 제목은 원문 제목을 곁에 펼쳐 둔다(뉴스 카드·속보·사건, 브리핑)(P2983). verify_by: node scripts/ci-esm-core-unit-check.mjs — 'v61.02 a dictionary-form or judge-failed translation is flagged; a finished headline or a Korean source is not', 'v61.02 the original title stands beside a poor translation on 뉴스 and 브리핑', 'v61.02 an untranslated linked report keeps its own headline, marked 원문'
- [x] QA-NEWS-HEAD-01: 뉴스 사건의 시장 행은 회사 행이 찍은 보도(제목·링크)를 다시 찍지 않고 같은 보도를 한 번만 찍는다(P2984). verify_by: node scripts/ci-esm-core-unit-check.mjs — 'v61.02 a headline a company row prints is no 시장 row, and each 시장 row is printed once'
- [x] QA-NEWS-HEAD-02: 뉴스 상태 줄은 '그 밖의 사건 N건 중 M건 표시'와 더 보기를, 08:00 이후 속보는 10줄 뒤 더 보기를 쓴다(P2984). verify_by: node scripts/ci-esm-core-unit-check.mjs — 'v61.02 뉴스 prints the 시장 rows once, caps 속보 at 10 with 더 보기 and says how much of the list is shown'
- [x] QA-NEWS-TOAST-01: 뉴스 '서버가 N분 전에 모은 최신본' 토스트는 뉴스 화면의 새로고침을 눌렀을 때만 뜨고, 화면 진입·일괄 갱신에는 뜨지 않는다(P2985). verify_by: node scripts/ci-esm-core-unit-check.mjs — 'v61.02 a pressed refresh says how old the server bundle is', 'v61.02 an automatic or page-entry refresh raises no toast', 'v61.02 fetchAllNews asks the refresh-notice rule instead of toasting every forced refresh'
- [x] QA-NEWS-TOAST-02: 자동 갱신 상태는 뉴스 제목 옆 '수집 시각' 글자로 보인다(P2985). verify_by: node scripts/ci-esm-core-unit-check.mjs — 'v61.02 the collection time is the text beside the 뉴스 title'
- [x] QA-BRIEFING-ASSET-BASIS-01: 브리핑 자산 줄은 세션보다 오래된 종가 대신 원장의 같은 세션 값을 쓰고, 다른 기준의 값은 자기 날짜·시각을 이름에 단다(P2986). verify_by: node scripts/ci-esm-core-unit-check.mjs — 'v61.02 a stale close never stands for the session move when the ledger has it; a later or unledgered basis keeps its own date', 'v61.02 each asset off the session names its own date on the strip'
- [x] QA-W4-KR-LIVE: 한국장 진행 중에는 시장 상태 › 한국이 그 장의 시각과 코스피·코스닥 변화로 시작하고, 대기 줄이 그 장을 '처음 열림'으로 말하지 않는다. verify_by: node scripts/ci-esm-core-unit-check.mjs — 'v61.02 the 한국 view leads with the live KRX session and its moment', 'v61.02 the pending US session is said to be trading in the live KRX session, not "first opening"'
- [x] QA-W4-KR-FX-BASIS: 원인 점검 줄의 원/달러 변화는 관측 시각과 08:00 기준을 값 옆에 적는다. verify_by: node scripts/ci-esm-core-unit-check.mjs — 'v61.02 the won check line names its moment and its 08:00 cut'
- [x] QA-W4-KR-FX-ONE-QUOTE: 한국 화면 다리 칸과 원/달러 카드는 같은(더 새로운) 시세 하나를 찍는다. verify_by: node scripts/ci-esm-core-unit-check.mjs — 'v61.02 the bridge won cell reads the newer live quote the 원/달러 card prints'
- [x] QA-W4-NEXT-CHECK: '다음 확인'은 schedule.js nextCheckFact 하나로 고른다(순위 항목, 없으면 발표, 없으면 첫 항목) verify_by: node scripts/ci-esm-core-unit-check.mjs — 'v61.02 with no ranked item the next release is the 다음 확인 item', 'v61.02 a ranked item leads the 다음 확인 selection'
- [x] QA-W4-CARD-INSTRUMENT: 지수 종가로 찍힌 오늘 지수 카드의 값과 aria-label은 그 지수의 종가다. verify_by: node scripts/ci-esm-core-unit-check.mjs — 'v61.02 the semis card label names the SOX close it prints, not SOXX 128.74', 'v61.02 the card value is the index close it names'
- [x] QA-W4-LATEST-MOVE: 머리 세션 뒤 닫힌 원장 순위 lead·major 움직임이 오늘 머리 아래 한 줄로 나온다. verify_by: node scripts/ci-esm-core-unit-check.mjs — 'v61.02 the largest ranked move after the head session is on 오늘\'s first screen'
- [x] QA-W4-STRIP-HEIGHT: 오늘 영웅 지수 카드의 plot 높이는 불러오는 중·종가·5분봉에서 같다. verify_by: node scripts/ci-chart-scale-browser-check.mjs — 기존 지수 카드 기하 검사(새 라벨 없음, 리드 확인 필요)
- [x] QA-W4-HOME-SINCE: 오늘 머리 끝에 지난 방문 뒤 상태가 바뀐 판정 축과 새로 잡힌 일정 한 줄, 첫 방문에는 줄 없음. verify_by: node scripts/ci-esm-core-unit-check.mjs — 'v61.02 a first visit has no since line', 'v61.02 the since line names the turned axis and the newly added item, not one that only came into view'
- [x] QA-REGIME-CHANGE-CHIP-01: 시장 상태 지표의 5거래일 변화 칩은 '12/3 부담 → 지금 중립'처럼 예전과 지금을 함께 쓰고, 지금이 나으면 초록·나쁘면 주황·확인 불가가 끼면 보조색이다(P2992). verify_by: node scripts/ci-esm-core-unit-check.mjs — 'v61.02 the state-change chip names then and now and is coloured by better or worse for all 16 state pairs', 'v61.02 the 시장 상태 board draws its change chip from stateChangeChip, not an arrow over the old state'
- [x] QA-REBOUND-STAGE-TONE-01: 반등 단계 막대는 상승분 반납이나 반등 실패 상태에서 충족 단계를 중립색으로, 무너진 단계를 주황과 '상승분 반납'/'실패' 글자로 그린다(P2993). verify_by: node scripts/ci-esm-core-unit-check.mjs — 'v61.02 a given-back follow-through turns the stages met neutral and the stage that gave way to the warning tone with its word', 'v61.02 a failed rebound marks the reached stage 실패 and no stage green', 'v61.02 the stage bar colour reads the tone, not data-met'
- [x] QA-REGIME-ROW-LAYOUT-01: 시장 상태 지표 값은 단위·날짜·짧은 이름과 떨어져 줄바뀜하지 않고, 다음 상태까지 거리는 값 아래 자기 줄이며, 변화·관측일 칩은 머리가 아닌 값 아래 한 줄에 놓인다(P2994). verify_by: node scripts/ci-esm-core-unit-check.mjs — 'v61.02 a short name stays with its figure and the text reads as before', 'v61.02 a long name breaks only inside itself; its last word, the figure and its date are one token', 'v61.02 the distance to the next state is its own line, not glued to the value behind a CSS dot', 'v61.02 the change and basis chips sit on the row's marks line, the head keeps title and state only'
- [x] QA-REGIME-GLYPH-ALT-01: 시장 화면 스타일의 장식 글리프와 그려진 '닫기'는 빈 대체 텍스트로 화면 낭독기에 읽히지 않는다(P2995). verify_by: node scripts/ci-esm-core-unit-check.mjs — 'v61.02 every decorative glyph and the drawn 닫기 word in the regime styles has empty alt text'
- [x] QA-SIGNAL-PHONE-TABS-01: 폰에서 시장 상태의 보기 탭은 제목과 같은 줄에 놓여 하위 탭 줄 아래에 탭 줄이 하나 더 쌓이지 않는다(P2996). verify_by: node scripts/ci-esm-core-unit-check.mjs — 'v61.02 the 시장 상태 view tabs sit on the title row on a phone'
- [x] QA-CHART-VERDICT-TONE-01: 차트 판정 단어(카드 머리·추세·정배열·RSI·MACD·다이버전스 칩)는 우호 초록·부담 주황·중립으로만 칠해지고, 방향 색은 가격 변화와 거래량 칩에만 쓰인다(P2997). verify_by: node scripts/ci-esm-core-unit-check.mjs — 'v61.02 the rising index card's verdict tones are favorable/neutral/burden', 'v61.02 a chart chip carries a verdict tone; only the volume chip a price direction'
- [x] QA-CHART-MA-LINES-01: 종목 차트의 이동평균은 네 줄(5·20·50·200)이 밝기·굵기·점선으로 구분되고, 범례는 차트 위 한 줄, 거래량은 최대 눈금 하나를 갖는다(P2998). verify_by: node scripts/ci-esm-core-unit-check.mjs — 'v61.02 four moving averages, each its own weight, the 200-day dashed', 'v61.02 the volume max tick reads in 억/만', 'v61.02 no word or glyph is drawn by CSS content for a screen reader to read twice'
- [x] QA-AXIS-TICKS-01: 추세 차트 값 축은 3~5개 반올림 눈금을 갖고, 첫·끝 눈금이 데이터 양 끝에서 한 간격 안에 있다(P2999). verify_by: node scripts/ci-esm-core-unit-check.mjs — 'v61.02 three to five value ticks for 110,243', 'v61.02 the first and last tick sit within one step of the data's ends for 110,243'
- [x] QA-TICKER-CURRENCY-01: 종목 머리와 1년 종가 선은 같은 통화 주인(tickerCurrency)을 읽고, 봉 응답에 통화가 없으면 상장 시장 통화로 적는다(P3000). verify_by: node scripts/ci-esm-core-unit-check.mjs — 'v61.02 the stock page has one currency owner that falls back to the listing', 'v61.02 the year line money reads the page currency owner'
- [x] QA-CHANGE-TEXT-01: 종목·차트 화면의 등락률은 changeText 하나로 '+1.2%'·'-5.5%'·'0.0%'처럼 찍히고 화살표가 부호를 대신하지 않는다(P3001). verify_by: node scripts/ci-esm-core-unit-check.mjs — 'v61.02 changeText writes a signed one-decimal percent', 'v61.02 src/ui/pages/entity.js prints a price change through changeText'
- [x] QA-HIGH-LABELS-01: 차트·종목 화면의 고점·저점은 extremeWord 하나로 종가 고점/장중 고점과 기간을 함께 적는다(P3002). verify_by: node scripts/ci-esm-core-unit-check.mjs — 'v61.02 every printed high or low says close or intraday', 'v61.02 the year line marks a closing high and measures from the intraday high, each named'
- [x] QA-STOCK-LAYOUT-01: 폰에서 종목 가격 수준 네 칸은 2×2, 종목 버튼은 탭 아래에 놓이고, 1279px 이상에서는 1년 종가 선이 오른쪽 열에 놓인다(P3003). verify_by: node scripts/ci-esm-core-unit-check.mjs — 'v61.02 four price-level figures sit two by two on a phone', 'v61.02 the phone subject buttons sit under the stock tabs', 'v61.02 the year line takes the right column from 1279px with no !important'
- [x] QA-SCR-ONE-RECORD-01: 스크리너 행의 백분위 칸과 인스펙터가 하나의 행 기록에서 주의 신호 수·순위 근거 비율·백분위와 서수를 읽어 서로 다른 수를 찍지 않는다(P3004). verify_by: node scripts/ci-esm-core-unit-check.mjs — 'v61.02 AAPL: the row cell and the inspector print one caution count', 'v61.02 KO: the inspector quotes the record's one coverage figure', 'v61.02 MU: the inspector's lead score is the row's percentile with its set and place'
- [x] QA-SCR-ONE-RECORD-02: 인스펙터의 대표 점수는 백분위 하나이고 그 모집단과 같은 순서의 서수를 함께 말하며, 막대 가중 평균은 백분위와 다른 수로 이름 붙는다(P3004). verify_by: node scripts/ci-esm-core-unit-check.mjs — 'v61.02 the rank names its score, the set it ranks within and its place there', 'v61.02 the bars' weighted average is its own named figure (AAPL 61.6 beside percentile 97)'
- [x] QA-SCR-COLUMN-FIT-01: 스크리너 기본 보기는 표가 받은 폭으로 열을 고르고, AI 패널·인스펙터·폰 어느 폭에서도 종목·가격·1개월·백분위가 남는다(P3005). verify_by: node scripts/ci-esm-core-unit-check.mjs — 'v61.02 at 720px the default view keeps all eight columns', 'v61.02 at 500px 52주 위치 and 3개월 go first', 'v61.02 at 364px (AI panel and inspector open, or a phone) 종목 · 가격 · 1개월 · 백분위 stay'
- [x] QA-SCR-SORT-LABEL-01: 스크리너 정렬 버튼과 결과 행의 읽기 라벨이 받침에 맞는 조사와 한국어로 읽힌다(P3006). verify_by: node scripts/ci-esm-core-unit-check.mjs — 'v61.02 the sort buttons read 종목으로 · 가격으로 · 1개월로 정렬', 'v61.02 the row label names the 순위 근거 in Korean'
- [x] QA-SCR-FIRST-SCREEN-01: 스크리너 순위 보기의 머리 문장은 통과 수이고 방법 문장은 '순위 계산 기준' 접힘에 있으며, 폰에서도 통과 수가 첫 줄·'조건 추가'가 맨 뒤다(P3007). verify_by: node scripts/ci-esm-core-unit-check.mjs — 'v61.02 the pass count reads as one sentence, its number alone in the count span', 'v61.02 the method sentence is not a second head above the conditions (it is the 순위 계산 기준 fold's first card)'
- [x] QA-CHAT-THREAD-ROUTE-01: 진행 중인 답이 있을 때 다른 화면으로 옮기면 대화에 질문과 대기 줄이 남고 답은 같은 대화로 계속 들어온다(P3008). verify_by: node scripts/ci-esm-core-unit-check.mjs — 'v61.02 a route change with a run in flight keeps the run (the answer keeps streaming into the thread)', 'v61.02 a route change with a run in flight leaves the question and its waiting line in the thread'
- [x] QA-CHAT-THREAD-ROUTE-02: 답을 받은 뒤 화면을 옮겨도 대화가 그려진 그대로(배지·출처 포함) 남고, 새 대화나 저장 대화 열기만 목록을 다시 그린다(P3008). verify_by: node scripts/ci-esm-core-unit-check.mjs — 'v61.02 a screen change after the answer keeps the thread as drawn (badges included), not a text repaint', 'v61.02 a new conversation clears the list'
- [x] QA-CHAT-THREAD-BOUND-01: 대화는 6만 자를 넘으면 오래된 차례부터 4만 자까지 줄이고 마지막 질문과 답은 남긴다(P3008). verify_by: node scripts/ci-esm-core-unit-check.mjs — 'v61.02 the conversation is bounded to 40,000 characters once it passes 60,000', 'v61.02 the newest question and answer are never trimmed'
- [x] QA-CHAT-SEARCH-BADGE-01: 답의 '웹검색' 배지는 상태 줄이 검색했다고 말할 때만 붙는다(P3009). verify_by: node scripts/ci-esm-core-unit-check.mjs — 'v61.02 an offered search alone puts no 웹검색 badge on the answer', 'v61.02 the panel writes the line and the badge from the one outcome'
- [x] QA-CHAT-FACE-UNITS-01: AI 답의 스프레드·금리 변화 수치는 화면과 같은 %p로 보인다(P3010). verify_by: node scripts/ci-esm-core-unit-check.mjs — 'v61.02 an answer's bp figures read in the face unit', 'v61.02 the finished answer and its streamed preview both pass the face formatter'
- [x] QA-CHAT-PHONE-CLOSE-01: 좁은 화면 AI 패널의 닫기는 44x44이고, 빈 대화는 최근 질문과 화면 질문으로 채워진다(P3011). verify_by: node scripts/ci-esm-core-unit-check.mjs — 'v61.02 the phone close button is 44x44 on any pointer', 'v61.02 an empty conversation shows recent questions and full-row screen questions'
- [x] QA-SHELL-MENU-ACTIVE-01: 어느 경로로 들어오든 왼쪽 메뉴는 그 라우트를 담은 화면 하나만 켠다(P3012). verify_by: node scripts/ci-esm-core-unit-check.mjs — 'v61.02 opening a stock marks 종목 alone and clears the previous screen', 'v61.02 the static menu item stock lists exactly its screen's routes'
- [x] QA-SHELL-SCROLL-ENTRY-01: 주소로 들어간 화면은 맨 위에서 시작하고, 뒤로 가기만 읽던 위치를 복원한다(P3013). verify_by: node scripts/ci-esm-core-unit-check.mjs — 'v61.02 entering 오늘 by a typed address starts at the top, like the tab bar', 'v61.02 Back to a screen still restores where the reader was'
- [x] QA-SHELL-TERM-FACE-01: 용어 표시는 화면 본문의 첫 등장에 붙고, 접힘 안의 표시가 본문 몫을 가져가지 않는다(P3014). verify_by: node scripts/ci-esm-core-unit-check.mjs — 'v61.02 a term is marked at its first use on the face, not only inside an earlier raw-table fold'
- [x] QA-SHELL-GENERATED-CONTENT-01: CSS content의 글자는 대체 텍스트 문법을 갖거나 허용 목록의 이유를 갖는다(P3015). verify_by: node scripts/ci-generated-content-check.mjs — '[generated-content] PASS'; node scripts/ci-esm-core-unit-check.mjs — 'v61.02 a decorative glyph in content: without alt text fails the generated-content gate'
- [x] QA-SHELL-TEXT-COLUMN-01: 상자 없는 본문 글자가 화면 제목과 같은 열에서 시작한다(차트·스크리너·시장 폭; 브리핑과 재무 공시 일부는 소유 파일 요청)(P3016). verify_by: node _artifacts/review-v6101/w9-shell/c11-textcol.mjs desktop — offLeft 0 on charts·screener·breadth
- [x] QA-SHELL-MENU-HINT-01: 메뉴 항목마다 화면의 한 줄 질문이 접근 가능한 설명으로 붙고 첫 방문에만 보인다(P3017). verify_by: node scripts/ci-esm-core-unit-check.mjs — 'v61.02 the menu item 오늘 carries its one-line question'
- [x] QA-APP-READING-OWNER-01: '앱 판단' 표지는 value-bands.js APP_READING 하나이고, 종목 이익 전망의 해석 문장(가격 대비 추정치, priced-in 상태)은 그 표지로 시작한다(P3018). verify_by: node scripts/ci-esm-core-unit-check.mjs — 'v61.02 credit-reading keeps no second app-reading label; value-bands APP_READING is the one owner', 'v61.02 the NVDA earnings outlook sentence labels the app reading (priced-in state and price-against-revisions pair)'
- [x] QA-LINE-WATCH-CHECKS-01: 시나리오 전환 카드와 브리핑의 선 확인 문장은 값이 선 위면 '위를 지키는지', 아래면 '되찾는지'이고 값이 없으면 묻지 않는다(12/10 SOXX -17.6% → '되찾는지')(P3019). verify_by: node scripts/ci-esm-core-unit-check.mjs — 'v61.02 12/10: SOXX 17.6% under its 50-day line is asked whether it regains it, not whether it holds', 'v61.02 above the line the transition card asks whether it holds', 'v61.02 with no close or line the card asks no side of a line', 'v61.02 the 브리핑 leadership check follows SOXX's side of its 50-day line'
- [x] QA-CROSS-BREADTH-SIZED-01: 다른 시장 줄의 시장 폭 뜻 문장은 50·200일선 위 비율 중 낮은 값으로 비율 낱말을 고르고, 래치로 남은 부담은 그렇게 말한다(P3020). verify_by: node scripts/ci-esm-core-unit-check.mjs — 'v61.02 a 부담 breadth clause says the share it reads (일부 at 20%, 절반 안팎 at 45% while the latch holds)', 'v61.02 양호 at 62% is not "대부분"'
- [x] QA-CREDIT-ONE-JUDGEMENT-01: 시장 상태 신용 축과 신용 문장은 credit-read.js creditJudgementOf 하나에서 상태·근거를 받고, 축 이유 키는 basis에서 고른다(P3021). verify_by: node scripts/ci-esm-core-unit-check.mjs — 'v61.02 the credit verdict core (creditJudgementOf, creditBasis) has one home beside creditState', 'v61.02 the credit axis and the credit sentences read one judgement', 'v61.02 the CCC leg alone holds 중립 under basis lowerRated'
- [x] QA-CREDIT-CHAPTER-BP-01: 매크로 신용 장 now/next는 bp로 쓰고(면은 faceCreditTerms), 장은 creditReading 문장을 reading으로 실어 기록 상단인데 중립인 이유를 말한다. 범위 그림의 백분위는 oasLevelRecord와 같다(P3021). verify_by: node scripts/ci-esm-core-unit-check.mjs — 'v61.02 the credit chapter writes the spread in bp (the face converts through faceCreditTerms)', 'v61.02 the credit chapter carries the one credit reading, which says why a level high in its record is not 부담', 'v61.02 the spread range reads oasLevelRecord: a malformed day is out of both, one percentile'
- [x] QA-ONE-NEXT-CHECK-01: 세션 사건·하루 이야기·뉴스 주요의 '다음 확인'은 schedule.js nextCheckFact 하나가 고른다(P3022). verify_by: node scripts/ci-esm-core-unit-check.mjs — 'v61.02 session events, the day narrative and 뉴스 name the one 다음 확인 item', 'v61.02 with no lead or major item ahead 주요's next is the one selector's release (it showed none, then the earlier report)'
- [x] QA-SIGNAL-REASON-CLAUSE-01: 시장 상태 h2 아래 하루 이야기 문장은 이유에서 끝나고 판정 이름을 되풀이하지 않는다(P3023). verify_by: node scripts/ci-esm-core-unit-check.mjs — 'v61.02 시장 상태 quotes the reason clause, not the verdict sentence', 'v61.02 시장 상태 ends at the reason; the full verdict sentence stays for other readers'
- [x] QA-AI-CONTEXT-CHANNEL-QUARTERS-01: AI 해석 맥락의 채널 실적 집계는 발표 요약이 소유한 분기를 빼고 channel-earnings.js 규칙으로 센다(P3024). verify_by: node scripts/ci-esm-core-unit-check.mjs — 'v61.02 the AI context leaves a brief-owned quarter to its brief and counts a mixed quarter as 엇갈림'
- [x] QA-SPREAD-FACE-UNIT-01: 얼굴의 하이일드 스프레드는 수준·변화 모두 %p로 찍히고 % 수준이나 bp는 얼굴에 없다(P3025). verify_by: node scripts/ci-esm-core-unit-check.mjs (unit-cases/x2-ui.mjs) — 'v61.02 the radar prints the HY spread in the face unit, never "3.65%"', 'v61.02 an opening line prints a spread and its move in %p on the face', 'v61.02 the credit tier range prints its level through spreadFace (its label read "3.65%")', 'v61.02 the 시장 상태 credit value prints through the credit face formatter'
- [x] QA-APP-READING-ASSETS-01: 자산군 머리의 해석은 '앱 판단:'으로 시작하고, 투자 심리 머리에는 읽지 않은 범위 문장이 없다(P3026). verify_by: node scripts/ci-esm-core-unit-check.mjs (unit-cases/x2-ui.mjs) — 'v61.02 the 자산군 meaning is labelled as the app reading', 'v61.02 the temperature lead keeps no fixed range sentence (bridges.js cooling-range owns it)'
- [x] QA-CHANNEL-TALLY-01: 채널 데이터 문장의 실적 집계와 접힘 줄은 channel-earnings.js 한 분류를 읽고, 섞인 분기는 둘 다 '엇갈림'이다(P3027). verify_by: node scripts/ci-esm-core-unit-check.mjs (unit-cases/x2-ui.mjs) — 'v61.02 the channel tally and rows come from channel-earnings.js (a mixed quarter is 엇갈림 in both)'
- [x] QA-STAGE-WORDS-FIGURES-01: 테마 카드와 상세의 단계 설명은 그 행의 한 달 수치를 넘겨 읽는다(P3028). verify_by: node scripts/ci-esm-core-unit-check.mjs (unit-cases/x2-ui.mjs) — 'v61.02 every stage-words call passes the row figures'
- [x] QA-KR-BRIDGE-ORDER-01: 한국 정규장 중 세션 다리는 실시간 코스피 줄 뒤에 놓인다(P3029). verify_by: node scripts/ci-esm-core-unit-check.mjs (unit-cases/x2-ui.mjs) — 'v61.02 the session bridge goes after #regime-kr-live when it exists'
- [x] QA-CHANGE-TEXT-FACES-01: 얼굴의 가격 등락률은 changeText 한 형식(한 자리)이고, 환율 변화만 두 자리다(P3030). verify_by: node scripts/ci-esm-core-unit-check.mjs (unit-cases/x2-ui.mjs) — 'v61.02 a converted face prints a percent change only through changeText', 'v61.02 the 한국장 cells print an index change through changeText and the won at two decimals'
- [x] QA-DEAD-UI-GLOBALS-01: chat-sessions는 읽지 않는 전역을 설치하지 않고, 시세 싱크는 없는 카드를 토글하지 않는다(P3031). verify_by: node scripts/ci-esm-core-unit-check.mjs (unit-cases/x2-ui.mjs) — 'v61.02 chat-sessions installs no unread globals (panel.js reads __aioChatSessions.shared)', 'v61.02 the quote sink toggles no class on a card no screen renders'
- [x] QA-INDICATOR-ROW-TOKENS-01: 모든 지표 행의 수치는 단위·이름과 끊기지 않는 토큰이고, 칩은 값 아래 표시 줄에 있다(P3032). verify_by: node scripts/ci-esm-core-unit-check.mjs (unit-cases/x2-ui.mjs) — 'v61.02 a string value is tokenised like the board: the figure stays with its unit and last name word, the text reads as before', 'v61.02 indicatorRow puts the marks on their own line; the head keeps title and state', 'v61.02 a name with digits (10년물, 20거래일) is not taken for the figure', 'v61.02 the 시장 상태 board and indicatorRow share one token rule'
- [x] QA-VIEW-CHUNKS-01: 시장 상태의 이야기와 한국 정책 카드는 그 보기에 들어올 때 받아진다(P3033). verify_by: node scripts/ci-esm-core-unit-check.mjs (unit-cases/x2-ui.mjs) — 'v61.02 a story-view block does not load on the 지금 view', 'v61.02 entering the view paints once, with the latest render'; node scripts/ci-boot-interaction-check.mjs — post-boot lazy JS budget
- [x] QA-UI-STORAGE-BOUNDARY-01: 메뉴 안내의 첫 방문 기록은 앱 층이 넘긴 저장소로 읽고 쓴다(P3034). verify_by: node scripts/ci-architecture-contract-check.mjs — ui boundary /localStorage|sessionStorage|indexedDB/
- [x] QA-CREDIT-CARD-READING-01: 매크로 신용 카드는 다음 확인을 %p로, 판정 이유 문장을 함께 보여 준다(P3035). verify_by: scripts/unit-cases/x2-ui.mjs 'v61.02 the 신용 card prints its next check in %p and its reading'
- [x] QA-CHAT-THREAD-MODULE-01: AI 패널 대화 목록은 thread.js 하나가 그린다(P3036). verify_by: scripts/unit-cases/x2-ui.mjs 'v61.02 recent questions read newest first, capped'; scripts/unit-cases/w8-chat.mjs
- [x] QA-WAVE1-RATCHETS-01: 웨이브 1 변경이 주석·정규식·행 읽기 래칫을 늘리지 않는다(P3037). verify_by: node scripts/ci-patch-comment-ratchet-check.mjs; node scripts/ci-regex-term-ratchet-check.mjs; node scripts/ci-shared-primitive-ratchet-check.mjs
- [x] QA-HOME-FIRST-PAINT-SHIFT-01: 오늘 첫 화면은 기록이 한 번에 바뀌고 블록이 뒤늦게 끼어들지 않는다(P3038). verify_by: node _artifacts/review-v6101/x3-css/cls.mjs both home (≤0.05)
- [x] QA-A11Y-GENERATED-CONTENT-02: CSS 생성 글자는 모두 대체 텍스트를 갖고, 휴대폰 표의 접두어는 열 이름으로 읽힌다(P3039). verify_by: node scripts/ci-esm-core-unit-check.mjs — 'v61.02 every text-bearing CSS content carries alt text with no exception left', 'v61.02 a phone card-table prefix is spoken as its column name (data-label)', 'v61.02 the generated-content gate is registered in the QA pipeline'
- [x] QA-LAYOUT-SHIFT-01: 대기 머리 줄, 리서치 빈 section, 시장 폭·투자 심리 이야기 줄은 도착 전에 자리를 잡아 첫 화면이 밀리지 않는다(P3040). verify_by: node scripts/ci-esm-core-unit-check.mjs — 'v61.02 a kicker that only waits keeps its line when it empties', 'v61.02 an empty research section does not collapse its margins into the page', 'v61.02 #breadth-story is a static host just before #breadth-hero', 'v61.02 an empty story host keeps about its height'
- [x] QA-LAYOUT-TEXT-COLUMN-02: 브리핑·차트·재무 공시의 비상자 글자가 페이지 텍스트 열에서 시작하고, 문단은 읽기 폭을 넘지 않는다(P3041). verify_by: node scripts/ci-esm-core-unit-check.mjs — 'v61.02 the briefing title and prose share the report column', 'v61.02 prose caps at the reading measure', 'v61.02 재무 공시 headings sit on the text column, not 2px off it', 'v61.02 the fall-bars caption and standings method start on the text column'
- [x] QA-HOME-MINE-EMPTY-01: 빈 '내 종목'은 카드 폭 전체에 구분선 하나, 시나리오 링크는 자기 줄(P3042). verify_by: node scripts/ci-esm-core-unit-check.mjs — 'v61.02 an empty 내 종목 spans its card without a half-pill rule', 'v61.02 the 시나리오 link is its own line under the guide sentence'
- [x] QA-TOUCH-TARGETS-03: 390 터치에서 화면 안의 누르는 대상은 44x44이고 문장은 16px(P3043). verify_by: node scripts/ci-esm-core-unit-check.mjs — 'v61.02 flow-next-link gets a 44px touch box', 'v61.02 scr-sort-btn gets a 44px touch box', 'v61.02 news-item-link gets a 44px touch box'
- [x] QA-CHART-MA-LINES-02: 정적 종목 차트 범례는 캔버스 위에서 네 이동평균을 적는다(P3044). verify_by: node scripts/ci-esm-core-unit-check.mjs — 'v61.02 the stock chart legend precedes its canvas', 'v61.02 the static legend names the four averages'
- [x] QA-FIRST-PAINT-HOLD-01: 뉴스·테마와 섹터·매크로·금리와 환율·기술적 분석·스크리너·시장 상태·시장 폭·투자 심리·브리핑의 첫 8초 누적 레이아웃 이동이 1440과 390에서 0.1 아래다(P3045). verify_by: node _artifacts/review-v6101/x3-css/cls.mjs both <route> — 'route | desktop | phone' 표의 값이 0.1 미만
- [x] QA-MONEY-GLANCE-PERIOD-01: 재무 한눈에의 수치가 서로 다른 기간(최근 4개 분기와 회계연도)이면 모든 칸 제목이 자기 기간을 단다(P3046). verify_by: node scripts/ci-esm-core-unit-check.mjs — 'v61.02 four-quarter figures beside fiscal-year figures each name their period'
- [x] QA-MONEY-GLANCE-CASH-01: 재무 한눈에의 현금 칸은 SEC 개념대로 '현금 및 현금성자산' 또는 '현금·단기투자'로 불리고 '보유 현금'이 없다(P3046). verify_by: node scripts/ci-esm-core-unit-check.mjs — 'v61.02 cash without short-term investments is named 현금 및 현금성자산, said once'
- [x] QA-BP-FACE-ONE-OWNER-01: 얼굴의 bp → %p 환산은 credit-units.js spreadFace 하나이고 faceUnits·faceCreditTerms가 같은 값을 낸다(P3047). verify_by: node scripts/ci-esm-core-unit-check.mjs — 'v61.02 faceUnits and spreadFace agree on 1250bp', 'v61.02 face-terms.js has no bp → %p arithmetic of its own (credit-units.js spreadFace owns it)'
- [x] QA-AXIS-TICKS-ONE-OWNER-01: 값 축 눈금 규칙은 src/domain/shared/axis-ticks.js 하나이고 추세 차트와 RRG 산점도가 그것을 쓴다(P3047). verify_by: node scripts/ci-esm-core-unit-check.mjs — 'v61.02 trend-chart.js re-exports the axis rule of axis-ticks.js (one owner)', 'v61.02 neither rrg.js nor trend-chart.js keeps its own copy of the tick rule'
- [x] QA-FIRST-PAINT-UNITS-01: 오늘 첫 그림 스크립트의 이야기 줄은 bp 대신 %p로 찍힌다(P3048). verify_by: node scripts/ci-esm-core-unit-check.mjs — 'v61.02 the first-paint story lines pass through an inline bp → %p rule', 'v61.02 the first-paint rule matches faceUnits on "348bp → 365bp (+17bp)"'
- [x] QA-HOLD-RELEASE-01: 데이터가 오지 않거나 모듈이 실패한 화면은 자리 확보를 하나의 규칙으로 푼다(P3049). verify_by: node scripts/ci-esm-core-unit-check.mjs — 'v61.02 a screen whose module fails releases its holds at once', 'v61.02 a mounted screen keeps its holds for its data and schedules their release'
- [x] QA-HOME-HEAD-HOLD-01: 오늘의 머리는 첫 그림부터 자리를 잡고 한 번에 바뀐다. 늦게 온 지난 데이터 알림은 블록을 밀지 않는다(P3049). verify_by: node scripts/ci-esm-core-unit-check.mjs — 'v61.02 오늘 holds the head from the first paint and releases it in the same swap', 'v61.02 every stale-notice writer places it through _showNotice; a late one floats'
- [x] QA-BRIEFING-AI-HOLD-01: 브리핑 머리의 AI 해설 자리는 data.json이 결정할 때까지 잡혀 있다(P3049). verify_by: node scripts/ci-esm-core-unit-check.mjs — 'v61.02 브리핑 holds the AI head until data.json decides it'
- [x] QA-CASH-NAME-02: 재무 카드와 재무 한눈에는 현금을 같은 이름으로 부른다(P3050). verify_by: node scripts/ci-esm-core-unit-check.mjs — 'v61.02 the 재무 card names cash with cashHeldName'
- [x] QA-WHY-ROW-COUNT-01: 왜 줄은 이유 문장에 보도 링크를 걸고, 같은 날 다른 소식 수를 '같은 날 소식 n건 더'로 말한다(P3051). verify_by: node scripts/ci-esm-core-unit-check.mjs — 'v61.02 오늘's why row prints no kind-only cell ("보도", "외 5건")', 'v61.02 a row's other events are counted with what they are', 'v61.02 no face prints a why row's other events as a bare "외 n건"'
- [x] QA-FACE-CREDIT-UNITS-01: 얼굴 문장·AI 읽기·연구 값·시나리오 조건은 스프레드와 금리 변화를 %p로 찍고, 반대 지표 줄은 이름과 값을 나눈다(P3052). verify_by: node scripts/ci-esm-core-unit-check.mjs — 'v61.02 the 심리 counter line has a separator and prints the spread in %p', 'v61.02 the shell's first-painted opening line carries the face unit', 'v61.02 a screen's AI reading prints spreads and rate changes in %p', 'v61.02 every AI block paints through the one AI reading painter (ai-reading-text.js)', 'v61.02 the radar lead, scenario conditions and prices and researched spreads print in %p'
- [x] QA-BREADTH-SHARE-BAND-01: 시장 폭 하루 상승 비율 단어는 shareWord 구간이고, 머리가 같은 세션을 말하면 따로 찍지 않는다(P3053). verify_by: node scripts/ci-esm-core-unit-check.mjs — 'v61.02 the day share's word is its band', 'v61.02 the day share is said once: the head when it reads the same session, else its own line'
- [x] QA-NEXT-CHECK-NAME-01: '다음 확인'으로 시작하는 얼굴 문자열은 nextCheckFact 항목만 싣고, 화면 고유 발표는 '다음 갈림길', 관찰 목록은 '다음에 볼 것'이다(P3054). verify_by: node scripts/ci-esm-core-unit-check.mjs — 'v61.02 every face string starting "다음 확인" is printed by a nextCheckFact owner', 'v61.02 금리와 환율's release that can change its condition is its 다음 갈림길'
- [x] QA-KOREA-WON-BASIS-01: 한국 증시와 원화 판정은 코스피 세션과 같은 날의 원화로만 읽고, 없으면 판정하지 않는다고 말한다(P3055). verify_by: node scripts/ci-esm-core-unit-check.mjs — 'v61.02 a KOSPI session past the won's last close is never judged on the older won window', 'v61.02 the session's observed won reads the session itself, its time named'
- [x] QA-NEWS-HEAD-CAUSE-01: 뉴스 머리의 지수 이유는 장부의 세션 원인이고, 장부가 없을 때만 기사 제목을 센다고 말한다(P3056). verify_by: node scripts/ci-esm-core-unit-check.mjs — 'v61.02 뉴스 quotes the ledger's cause of the session'
- [x] QA-UNTRANSLATED-ORIGINAL-01: 번역 못 한 제목은 원문과 '원문' 표지로 서고, 한글에 붙은 라틴 조각은 원문을 옆에 붙인다(P3057). verify_by: node scripts/ci-esm-core-unit-check.mjs — 'v61.02 a title that would say only its kind is never printed: the original stands', 'v61.02 a Latin fragment glued to Hangul marks a poor translation; a name with its particle does not'
- [x] QA-VALUE-BASIS-SEP-01: 표 칸의 값과 기준 사이에 공백이 있다(P3058). verify_by: node scripts/ci-esm-core-unit-check.mjs — 'v61.02 a table value and its basis are separate words', 'v61.02 오늘's why number and its basis are separate words'
- [x] QA-CHART-COUNT-WORDS-01: 기술적 분석 AI 읽기의 지수 상태 개수는 카드 머리 낱말의 개수와 같고, 다르면 게시되지 않는다(P3059). verify_by: node scripts/ci-esm-core-unit-check.mjs — 'v61.02 the index count line counts the card head words (돌파 실패 is not folded into 하락 추세)', 'v61.02 a count sentence that folds 돌파 실패 into 하락 추세 is a blocking fact error', 'v61.02 the 기술적 분석 packet carries the counts of the card heads'
- [x] QA-CLOSE-BASIS-LAZY-01: 확정 종가 근거 행은 AI 패널과 함께 실리고 부팅 모듈 묶음은 예산 안이다(P3060). verify_by: node scripts/ci-esm-core-unit-check.mjs — 'v61.02 the close-basis evidence rows load with the AI panel, outside the boot module set'
- [x] QA-VIEW-DUP-EVENT-READING-01: 발표·결정의 해석 문장은 브리핑과 재무 공시에만 있고 뉴스 › 발표 카드는 되풀이하지 않으며, 주요의 머리말은 다른 보기에 남지 않는다(P3061). verify_by: node scripts/ci-esm-core-unit-check.mjs — 'v61.02 뉴스 › 발표 brief cards leave the event reading to 브리핑 and 재무 공시', 'v61.02 뉴스 주요's lede is hidden on the other views'
- [x] QA-DENSE-READING-01: 게시되는 화면 AI 읽기에는 수치 4개 이상인 문장이 없다(P3062). verify_by: node scripts/ci-esm-core-unit-check.mjs — 'v61.02 a published screen reading leaves out a sentence with more than three figures'
- [x] QA-V6102-X7-01: P3064 부팅 창 안 뉴스 선별 묶음 로드 — 재발 검사. verify_by: scripts/unit-cases/x7-gates.mjs — 'v61.02 the first news run waits past the boot window except on 뉴스 and 브리핑'
- [x] QA-V6102-X7-02: P3065 한국 정책 카드·바닥 버전 게이트 읽기 — 재발 검사. verify_by: scripts/unit-cases/x7-gates.mjs — 'v61.02 route soak opens the 한국 view, not the fold the view replaced'
- [x] QA-V6102-X7-09: P3065 목차 관찰자 루프 — 재발 검사. verify_by: scripts/unit-cases/x7-gates.mjs — 'v61.02 the section index menu is placed on the next frame, not inside its resize observer'
- [x] QA-V6102-X7-03: P3066 테마 시나리오 휴대폰 리드 줄 수 — 재발 검사. verify_by: scripts/unit-cases/x7-gates.mjs — 'v61.02 the stage clause fits one 390 px line (17 Hangul)'
- [x] QA-V6102-X7-04: P3067 브리핑 헤드라인 중복 — 재발 검사. verify_by: scripts/unit-cases/x7-gates.mjs — 'v61.02 브리핑 links the report to 뉴스 instead of printing its headline'
- [x] QA-V6102-X7-05: P3068 판정 머리 45자 — 재발 검사. verify_by: scripts/unit-cases/x7-gates.mjs — 'v61.02 every verdict head combination fits the head limit'
- [x] QA-V6102-X7-06: P3068 한국 테마 머리 45자 — 재발 검사. verify_by: scripts/unit-cases/x7-gates.mjs — 'v61.02 the 한국 테마 head fits the head limit'
- [x] QA-V6102-X7-07: P3069 테마 상세 하루 이유·오늘 휴대폰 판정 — 재발 검사. verify_by: scripts/unit-cases/x7-gates.mjs — 'v61.02 the theme detail says a market-wide day as the market's'
- [x] QA-V6102-X7-08: P3070 화면 구조 게이트 실행 시간 — 재발 검사. verify_by: scripts/unit-cases/x7-gates.mjs — 'v61.02 screen structure drives one route's views in one lane'

## v61.01 history.v3 필드 프로파일 표 (2026-12-11)

- [x] QA-HISTORY-V3-01: P2973 history.v3 왕복이 원본 행과 JSON 문자열까지 같고 freshness 경로가 유지됨. verify_by: scripts/ci-history-field-time-contract-check.mjs — 'v61.01 history.v3 round trip: the committed history written as v3 and read back differs from the original rows'; scripts/ci-history-access-check.mjs — 'v61.01 shapes outside the profile table round-trip through history.v3 verbatim'
- [ ] QA-HISTORY-V3-02: P2973 쓰기 전환(HISTORY_WRITE_SCHEMA를 history.v3로) — 리더가 담긴 릴리스가 라이브에 하루 이상 있은 뒤 상수만 바꾸고, 첫 refresh-data 뒤 freshness 원장의 contractDrift와 라이브 홈 이력 로드를 확인. verify_by: src/domain/market/indices/history-rows.js 머리 주석 'Two-step switch'의 세 확인; 전환 뒤 scripts/ci-artifact-size-headroom-check.mjs boot-history 바이트
- [x] QA-AI-SEARCH-400-01: P2974 검색 요청 본문에 format이 없고 스키마는 시스템 지시에 있음. verify_by: scripts/ci-market-investigation-check.mjs, scripts/ci-official-references-check.mjs (P1734), scripts/ci-event-briefs-check.mjs — searched bodies pin: no output format, schema in the system text
- [ ] QA-AI-SEARCH-400-02: P2974 push 뒤 첫 refresh-data·event-briefs 실행에서 marketInvestigation 사유가 provider-http-400이 아니고 searchCalls가 0보다 큼(라이브에서만 확인 가능) verify_by: public-data/data.json _meta marketInvestigation, public-data/event-briefs.json searchCalls; scripts/ci-external-pipeline-check.mjs의 ai-request-rejected 경고가 없는지
- [x] QA-DAY-CAUSE-1210-01: P2975 동률 주제는 헤드라인 가중치가 정하고, 세션 밖 보도는 이유가 되지 못함. verify_by: scripts/unit-cases/cause-topics-market.mjs — 'v61.00 cause weight: table order still decides between one-headline topics (12/10 S&P 500 read 양자 암호 위험)'; 'v61.00 cause window: a weekend report cannot explain Monday'
- [x] QA-DAY-CAUSE-1210-02: P2975 AI 공급망 머리의 이유는 원장 값이고, 사건 없는 회사 제목은 이유 행이 되지 않음. verify_by: scripts/unit-cases/session-reflection-fixes.mjs — 'v61.00 the chip index reason on the AI chain is the ledger stamp, not a second reading of the headlines'; 'v61.00 a company title that states no event is never a face cause row'
- [x] QA-SESSION-EVENTS-01: P2976 결정일이 보합이면 금리 경로가 이유인 다음 세션을 잇고, 다른 이유면 잇지 않음. verify_by: scripts/unit-cases/session-reflection-fixes.mjs — 'v61.00 the flat decision day names the next session whose reason is the rate path'; 'v61.00 another reason, or no ledger, adds no next-session sentence'
- [x] QA-SESSION-EVENTS-02: P2976 표에서 옮긴 값은 표 머리 단위로 다시 적힘. verify_by: scripts/unit-cases/session-reflection-fixes.mjs — 'v61.00 a table value is restated at its caption scale'
- [ ] QA-SESSION-EVENTS-03: P2976 push 뒤 event-briefs 실행에서 시에나 영업이익이 억 달러 단위로 다시 요약되는지. verify_by: public-data/event-briefs.json CIEN figures value에 thousand 단위가 붙는지, 뉴스 › 발표 화면
- [x] QA-FACE-WORDS-1210-01: P2977 반등 단계 문장과 한국 테마 연결 문장이 고정된 모양을 지킴. verify_by: scripts/unit-cases/rally-stages.mjs — 'v61.00 a held stage keeps its words; the stage value carries the giveback'; scripts/unit-cases/themes-face-words.mjs — 'v61.00 pending: the stages do not carry the US session yet, and the next Korean session is the check'
- [x] QA-V6100-BATCH-01: v61.00 테마·뉴스·금리 얼굴 연결과 신용 고리 판정. verify_by: scripts/unit-cases/themes-face-words.mjs — 'v61.00 reflected: one line, the US session the stages carry'; scripts/ci-market-story-check.mjs — 'v61.00 12/4: CCC pulling away from high yield is 부담 커짐, not 변화 없음 from the 20-session HY change alone'
- [ ] QA-V6100-BATCH-02: v61.00 Worker 변경(rss2json 제거)은 소유자 승인 뒤 배포. verify_by: node worker/ai-contract.test.mjs; 배포 뒤 Worker /health

## v60.97 v60.97 자동 갱신과 발표 범위 추가 감사 (2026-12-10)

- [x] QA-DOMAIN-RECEIPT-CACHE-01: 캐시가 소스 성공 시각과 새 갱신 건수를 전진시키지 않고 비교 기준 누락 수를 표시한다. verify_by: scripts/ci-operations-status-check.mjs
- [x] QA-RELEASE-COVERAGE-DATE-01: 이전 실측이나 예고가 예정 발표의 결과를 채우지 않으며 다음 발표일이 빠진 일정표는 부분 상태로 기록한다. verify_by: scripts/ci-day-cause-check.mjs

## v60.96 v60.96 정책 발표와 SEC 정기 공시 (2026-12-10)

- [x] QA-FOMC-STATEMENT-SESSION-01: 공식 성명과 회의일 관측값이 다르면 성명을 우선하고, 브리핑은 해당 세션에 이미 발표된 성명만 원문과 연결한다. verify_by: scripts/ci-event-briefs-check.mjs
- [x] QA-SEC-PERIODIC-COMPANY-EVENT-01: EDGAR 정기 공시는 AI 응답 오류 중에도 유형과 원문을 회사 소식에 연결하고 실적 발표로 중복 발행하지 않는다. verify_by: scripts/ci-event-briefs-check.mjs

## v60.95 v60.95 감시 기한·판정 로직 대조·라이브 화면 문장 (2026-12-08)

- [ ] QA-WATCHDOG-150MIN-FALSE-ALARM-01: 150분 기한과 마감 반영 검사가 주말·휴장·정상 지연에서 오경보를 내지 않는지 일주일 실행 기록으로 확인한다. verify_by: gh run list --workflow data-watchdog.yml 7일 결과
- [ ] QA-NFP-NEXT-DATE-MISSING-01: 일정 원천에 다음 고용보고서 날짜가 없다(12/4까지). BLS 일정 페이지는 자동 수집을 403으로 막는다. 원천에 1월 날짜가 올라오는지 확인한다. verify_by: public-data/macro-calendar.json schedules.us-nfp
- [ ] QA-READING-REWRITE-LIVE-01: 배포 뒤 첫 갱신에서 매크로·한국 읽기가 게시되는지, 문장당 수치 경고가 줄었는지 data.json screenReadings로 확인한다. verify_by: public-data/data.json screenReadings.readings 상태·warnings
- [ ] QA-LIVE-FACE-GATES-FULL-RERUN-01: 마지막 두 수정 뒤 라이브 전체 face-words와 screen-structure를 다시 돌리지 않았다. 다음 Browser live-data watchdog 실행 결과로 확인한다. verify_by: gh run list --workflow watchdog-browser.yml
- [ ] QA-BRIEFING-HEAD-ABOVE-AI-01: 브리핑 머리 문장이 AI 문단 위에 항상 보이도록 바뀌었고(이전 결정과 다름), 여러 통화 포트폴리오의 오늘 등락은 한 통화만 읽는다. 소유자 확인이 필요하다. verify_by: 브리핑·포트폴리오 화면 확인
- [ ] QA-QUIET-DAY-HEADS-01: 지수가 1% 안에서 움직인 날(12/8)에는 시장 폭 화면에 머리 문장이 없고, 오늘(폰)·뉴스·시나리오 첫 화면에 이유나 판정 단어가 빠진다(라이브 face-words 13건 실패). screen-tie-words의 시장 폭에 조용한 날 문장을 넣고 오늘 머리에 지수끼리 갈린 내용을 더해야 한다. verify_by: node scripts/ci-screen-structure-check.mjs --face-words --live-data
- [ ] QA-MOVE-CAUSE-COVERAGE-01: 12/8 순위에 든 움직임 2건(마이크로소프트, 소프트웨어/클라우드)에 원인이 붙지 않았다. 완결성 검사는 3건부터 실패로 본다. verify_by: public-data/market-day.json의 12/9 세션 ranked move cause

## v60.94 v60.94 갱신 멈춤·지수 카드 문장 (2026-12-08)

- [ ] QA-STALE-REFRESH-DETECT-LATENCY-01: 신선도 감시는 갱신이 멈춘 지 6시간 뒤(09:35 UTC)에야 실패로 잡았다. 장중·한국장 마감 직후에는 더 짧은 기한으로 잡는지, 알림이 실제로 갔는지 확인한다. verify_by: 감시 기한 표와 12/8 실행 기록 대조, 알림 수신 확인
- [ ] QA-GHOST-RUN-47900128293-01: refresh-data 실행 47900128293이 여전히 queued로 남아 있다(취소·강제 취소 모두 거부). 스케줄러는 이제 무시하지만 목록에서 지울지 결정한다. verify_by: gh api repos/ysnle/aio-screener/actions/runs/47900128293 상태 확인
- [ ] QA-NEWS-READING-STALE-PRICES-01: 12/8 뉴스 AI 읽기가 12/7 세션 보도를 두고 12/4 가격(엔비디아 -7.8%, SOXX -6.6%)을 근거로 썼다. 읽기에 넘기는 가격 묶음이 최신 세션인지, 읽기의 기준일이 세션과 다르면 다시 쓰는지 확인한다. verify_by: screen-readings.json news 항목의 basis와 market-day 세션 대조

## v60.93 v60.93 차트 배치·지수 카드 정합성 (2026-12-07)

- [ ] QA-VISUAL-GEOMETRY-GATE-01: 이번에 임시 스크립트로 돌린 전 화면 넘침·잘림·겹침 측정(차트가 카드 밖, SVG 글자가 그림 밖, 글자끼리 겹침, 가로 넘침)을 상시 브라우저 게이트로 만든다. 화면 낭독용 숨김 요소는 제외한다. verify_by: 새 게이트가 v60.92 홈 화면(차트 39px 넘침)에서 실패하고 현재 화면에서 통과하는지 확인

## v60.92 v60.92 발행 자료 완결성·화면 간 모순 (2026-12-06)

- [ ] QA-PUBLISHED-COMPLETENESS-01: v60.92 배포 뒤 data-watchdog 실행 요약에 pages-published-completeness 검사가 나오고, ISM 서비스업(12/3) 결과 누락이 경고로 보인다. 발표 결과를 텔레그램 신호가 아닌 공식 자료에서 받는 경로는 아직 없다. verify_by: 다음 data-watchdog 실행 로그의 pages-published-completeness 줄과 warnings 확인
- [ ] QA-SCREEN-CONTRADICTION-AI-TEXT-01: AI가 쓴 문장의 모순은 남아 있다: 시장 상태 해설의 "나스닥 100이 동일가중보다 12.3%p 더 내렸습니다"(하루 차이 2.5%p, 12.3은 고점 대비 낙폭 차이), 뉴스 읽기 "시장 전체로 번져"(오른 종목 57%). 검증기가 하루 수치와 누적 수치의 기준 혼용을 잡는지 확인하고 규칙을 더한다. verify_by: scripts/lib/market-analysis-validate.mjs·screen-readings 검증에 기준 혼용 사례를 넣어 차단되는지 확인

## v60.91 v60.91 라이브 감사: 원인·수집·기준선 (2026-12-06)

- [ ] QA-DAY-CAUSE-WEEKEND-HOLD-01: v60.91 배포 뒤 주말(토 08:00 KST 이후) market-day.json에 금요일 세션 움직임의 cause가 금요일 밤 원장과 같은 수로 남아 있고, held 헤드라인이 다음 세션 마감 뒤 사라진다. verify_by: 12/12~12/13 public-data/market-day.json의 cause 수와 held 헤드라인 날짜 확인
- [ ] QA-NEWS-MOVERS-FEED-01: v60.91 배포 뒤 data.json meta.newsFeedHealth의 Google News - Movers 행이 keptTotal > 0이다(고치기 전 21회 0건). verify_by: 배포 뒤 첫 평일 refresh-data 실행 후 public-data/data.json meta.newsFeedHealth 확인
- [ ] QA-CHART-STANDING-LEVELS-01: v60.91 배포 뒤 기술적 분석의 코스피·코스닥·러셀 2000 카드가 말하는 직전 고점·저점이 그 뒤 종가로 뚫리지 않은 가격이다. verify_by: 배포 사이트 #charts 카드 문장을 history.json 종가와 대조
- [ ] QA-OVERNIGHT-SESSION-DATA-01: 12/7 11:00 KST 이후 Yahoo 응답(marketState, 야간 체결이 postMarketPrice·당일 봉에 섞이는지)을 확인하고, 종가·일봉·지표가 16:00 ET 정규장 종가 기준으로 유지되는지 본다. 세션 분류(session-phase.js futures_only, 일요일 closed)와 시간외 반응(after-hours.mjs 16~20시)은 야간 구간을 아직 모른다. verify_by: 12/7~12/8 refresh-data 산출물의 history.json 12/7 행과 market-snapshot.json 관측 시각·세션 값 확인

## v60.90 v60.90 종목 화면 부팅·채팅 연결 (2026-12-06)

- [ ] QA-TICKER-BOOT-LONGTASK-01: v60.90 배포 뒤 배포 사이트 #ticker?sym=NVDA 직접 진입의 긴 작업 합계가 1.5초 이하이고 300ms 넘는 작업이 없다(로컬 측정 0.65초, 고치기 전 배포 사이트 5.2~18.7초). verify_by: Playwright로 배포 사이트 #ticker?sym=NVDA를 열고 PerformanceObserver longtask 합계 측정
- [ ] QA-AI-READING-OUTAGE-01: v60.90 push 뒤 Data freshness watchdog 로그에 pages-ai-reading-outage 검사가 통과로 나오고, 발행된 data.json의 막힌 화면 읽기에 blockedSince가 있다. verify_by: gh run view <data-watchdog run> --log에서 pages-ai-reading-outage 확인, public-data/data.json screenReadings 확인
- [ ] QA-CHAT-EVAL-CLAUDE-01: Claude 이전 뒤 채팅 평가(64문항, 2026-12-06): 자동 검사 90.3%(56/62, 이전 모델 86%), 다른 모델이 문항별 기준으로 채점한 통과율 61.3%(38/62). 남은 실패 유형: 수치 필터가 근거 있는 문장을 지움 15문항, 불필요한 수치 안내문 18문항, 질문의 한 갈래 누락 9문항, 종목 이름 오류 4문항, 짧은 질문에 긴 답 3문항. v60.90 배포 뒤 필터 입력·출력 기록(__aioEvalTrace)과 함께 실패 문항을 다시 돌려 필터를 원인별로 고친다. verify_by: node scripts/ai-chat-eval.mjs --base https://ysnle.github.io/aio-screener/ 후 _artifacts/ai-chat-eval-claude-20261206/judge-summary.md와 같은 기준으로 재채점
- [ ] QA-BOOT-LAZY-NEWS-CHAT-01: v60.90 배포 뒤: #market-news와 #briefing 직접 진입이 뉴스 선별 모듈을 받아 정상 표시되고, 채팅 첫 질문이 뉴스 줄·SEC 근거·정책 줄을 포함해 답하며, 용어 사전 검색이 병합 뒤 항목을 찾는다. verify_by: 배포 사이트에서 #market-news 직접 진입, 채팅 질문 1회, 용어 사전 검색 1회

## v60.89 v60.89 Claude 출력 한도 (2026-12-06)

- [ ] QA-AI-CLAUDE-CEILING-01: v60.90 push 뒤 refresh-data에서 meta.aiUsage.purposes의 market-analysis가 verified이고 출력 토큰이 4,000보다 뚜렷이 작다(실험값 0.9~1.3천). 화면 읽기 9개 중 막힌 화면은 사유가 validation-failed뿐이다. 2026-12-06 09:21Z(v60.89): market-analysis verified 7,493토큰, 화면 읽기 signal·themes·news verified. verify_by: 발행된 public-data/data.json의 meta.aiUsage와 screenReadings 확인

## v60.88 v60.88 무료 번역 유지 (2026-12-06)

- [x] QA-HEADLINE-FREE-KEEP-01: v60.88 push 뒤 첫 refresh-data에서 meta.headlineTranslation.translated가 0보다 크다(공용 모델 크레딧이 없어도 무료 경로가 통과시킨 제목은 발행된다). 닫음 2026-12-06: first run after v60.88 (ff90d897c, 06:21Z): headlineTranslation translated=91 provider=workers-ai while shared reason=provider-http-405; ci-headline-translation-check OK. verify_by: node scripts/ci-headline-translation-check.mjs
- [ ] QA-CHART-SUBJECT-LIVE-01: v60.88 배포 뒤 #charts?sym=KRW=X와 CL=F, 지수(^GSPC) 차트에 셋업·템플릿·피벗·S&P 대비 행과 '종목 개요' 버튼이 없고, 추세·이동평균·거리 행은 남는다. verify_by: 배포 사이트에서 #charts?sym=KRW=X 화면 확인
- [x] QA-PF-CHAT-ROWS-01: 채팅의 보유 종목 줄(portfolioRowsLine)은 화면을 열지 않아도 readPortfolioSurface에서 비중·수익률과 함께 만들어진다(_aioPortfolioAiRows 전달 제거). verify_by: node scripts/ci-esm-core-unit-check.mjs
- [ ] QA-AI-CLAUDE-LIVE-01: Claude 이전 뒤 배포 사이트 확인. 2026-12-06 확인됨: Worker /health가 anthropic·claude-haiku-5-5, 채팅이 앱 자료로 답함, 제목 번역 20건 발행. 남음: 채팅 웹검색 한 번, 시장 해석·화면 읽기 발행(QA-AI-CLAUDE-CEILING-01), 정산 금액이 예약 금액 이하인지. verify_by: 배포 사이트 채팅과 발행된 public-data/data.json 확인

## v60.87 v60.87 한국 탭 첫 화면 (2026-12-06)

- [x] QA-KR-FACE-01: 한국 탭에서 나란히 읽는 수급 합계는 한 단위로 쓰고, 연결 문장은 시나리오 이름을 말한다 (P2938) verify_by: node scripts/ci-market-story-check.mjs; node scripts/ci-esm-core-unit-check.mjs
- [x] QA-CHAT-SPAN-01: 일요일에 앞을 묻는 '이번 주'는 다가오는 주, 돌아보는 '이번 주'는 지난 주로 읽는다 (P2939) verify_by: node scripts/ci-esm-core-unit-check.mjs

## v60.86 v60.86 통합 마감 (2026-12-05)

- [x] QA-V6086-CLOSE-01: 매크로의 모든 판정 축(유가와 달러 포함)은 주제 하나가 소유한다. verify_by: scripts/ci-scenario-guidance-fixture.mjs — 'v60.86 every 매크로 axis has an owning chapter'; scripts/ci-architecture-browser-check.mjs — P1425/P1426 impactAxes credit,growth,inflation,rates,policy,commodities
- [x] QA-V6086-CLOSE-02: 매크로 주제의 '다음 확인'은 조건이나 발표를 말하고, '매일' 같은 주기 낱말만 쓰지 않는다. verify_by: scripts/unit-cases/macro-chapters.mjs — 'v60.86 the credit chapter's next check is a condition, not a cadence word', 'v60.86 no chapter next check is a bare cadence word'
- [x] QA-V6086-CLOSE-03: 한 문장이 서로 다른 두 보기의 읽기가 되지 않는다 — 같은 경로의 다른 종목·프리셋은 한 보기, 종목 머리(탭 위)는 한 번, 방법 접힘 안 고정 문구는 읽기가 아님. verify_by: scripts/ci-narrative-bridges-check.mjs — 'v60.86 (i) other tickers on one view are one view', 'v60.86 (ii) entity chrome counts once', 'v60.86 (iii) method notes are not readings'; scripts/ci-screen-structure-check.mjs --face-words (qa-pipeline browser-face-words)
- [x] QA-V6086-CLOSE-04: 보기 머리는 첫 문장만 머리 크기이고, 나머지는 그 아래 리드 크기 줄이다. verify_by: scripts/unit-cases/screen-structure.mjs — 'a head-rank element with two sentences fails', 'the split leaves one sentence at head rank and the rest for the lede'; scripts/ci-screen-structure-check.mjs --face-words rule d-one-sentence
- [x] QA-V6086-CLOSE-05: 오늘: 머리의 '다음 확인'이 이름 붙인 일정을 아래 일정 블록이 다시 말하지 않는다 — 블록은 그 일정이 가르는 것만 말한다. verify_by: scripts/ci-day-cause-check.mjs — 'v60.86 the schedule block opens on the jobs fork', 'v60.86 the schedule block does not repeat the head's next item'; scripts/ci-narrative-bridges-check.mjs — 'v60.86 오늘 밤과 다음 일정 opens with the fork clause'
- [x] QA-V6086-CLOSE-06: 인라인 스크립트를 고치면 CSP 해시를 다시 쓴다; 보조 글자 예산은 올리지 않고 중복 줄을 지운다. verify_by: scripts/ci-csp-meta-check.mjs; scripts/ci-secondary-text-budget-check.mjs (guide 140/148, screener 516/551)
- [x] QA-V6086-CLOSE-07: 화면은 숫자 기준선을 스스로 두지 않고(RULES.faces), 매크로 판정 낱말은 도메인이 쓰며 UI가 바꿔 쓰지 않는다; 크기 낱말은 계산된 근거가 있을 때만. verify_by: scripts/ci-shared-primitive-ratchet-check.mjs (verdictLiteral 156 → 155, rawRowRead 77 → 74, nullAsZero 63); scripts/ci-judgement-rule-redesign-check.mjs — 'v60.50 D4: the 매크로 head draws the domain verdict line'; scripts/ci-move-size-word-check.mjs; scripts/ci-decomp-hotspot-check.mjs (src/ui/chat/panel.js 2450 → 2441)
- [x] QA-V6086-CLOSE-08: 모양 규칙이 문장을 두지 않는 날에도 머리는 규칙 문장이다(반도체만 1% 넘게 움직인 날, 뚜렷한 방향이 없는 날); 숫자 줄(moves)은 그대로 숫자만. verify_by: scripts/ci-market-story-check.mjs — 'v60.86 a quiet day still has a head sentence', 'v60.86 a semis-only day (12/3 live) has a head sentence', 'v60.86 the quiet head adds no shape key'
- [x] QA-V6086-CLOSE-09: 오늘·시장 폭·투자 심리·기술적 분석 지수·금리와 환율 › 금리는 고정 자료와 실제 자료 모두에서 화면 한도를 지키고 rebuilt로 돌아간다; 머리 리드는 따로 블록이 아니다. verify_by: scripts/screen-structure-baseline.json rebuilt; scripts/ci-screen-structure-check.mjs (pinned) and --live-data --routes home,breadth,sentiment,charts,fxbond
- [x] QA-V6086-CLOSE-10: 오늘 첫 6.5초의 지연 JS는 535,000바이트 아래; 오늘의 이야기 문장은 차트 엔진을 끌어오지 않는다. verify_by: scripts/ci-boot-interaction-check.mjs — post-boot lazy JS budget
- [x] QA-V6086-CLOSE-11: 재무 라우트는 열린 회사를 그 자리에서 선택 상태로 그린다. verify_by: scripts/ci-architecture-browser-check.mjs — content route lifecycle (fundamental selected)
- [x] QA-V6086-CLOSE-12: 포트폴리오 대기 행은 innerHTML 없이 DOM으로 만든다(T648); 헤드리스 묶음은 지연 모듈(도움말 장, 한국 테마, 용어 사전)을 읽은 뒤 시험한다(T869) verify_by: scripts/ci-headless-tests.mjs — T648, T869
- [x] QA-V6086-CLOSE-13: 테마·스크리너 리뷰의 리드 길이는 머리 리드를 머리의 일부로 센다. verify_by: scripts/ci-theme-screener-review-check.mjs — lead text
- [x] QA-V6086-CLOSE-14: 종목 개요의 사업부별 매출 막대는 새 실적 발표 분기에도 회사 매출 대비 비중을 적는다. verify_by: scripts/unit-cases/stock-r3-faces.mjs — 'v60.86 the report's segment rows carry its revenue'; scripts/ci-screen-tasks-browser-check.mjs NVDA 개요 /(억|조) 달러, \d+%/
- [x] QA-V6086-CLOSE2-01: 오늘 첫 6.5초의 지연 JS는 535,000바이트 아래; 갈림길 렌더러는 오늘 청크에 실리지 않고 깊이 칸을 그릴 때 불린다. verify_by: scripts/ci-boot-interaction-check.mjs — post-boot lazy JS budget
- [x] QA-V6086-CLOSE2-02: 390px 종목 개요 첫 화면의 이름 아래에 사업 한 줄(24자 이하)이 보인다. verify_by: scripts/ci-screen-tasks-browser-check.mjs — NVDA overview identity task
- [x] QA-V6086-CLOSE2-03: 테마 시나리오 머리는 390px에서 세 줄 이내이고 1개월 수익률과 주도 단계를 이름으로 말한다. verify_by: scripts/ci-theme-screener-review-check.mjs — themes scenario lead at 390px
- [x] QA-V6086-CLOSE2-04: 고정 자료 덮개로 돌려도 시장 시점·스크리너 자동 갱신 게이트의 시계가 서버가 내보내는 screener.json에서 정해져 순위가 기준(926) 이상이다. verify_by: scripts/ci-page-market-epoch-browser-check.mjs — screener.rankingEpoch
- [x] QA-V6086-CLOSE2-05: 모든 화면의 머리 첫 문장은 45자 이하의 결론이고, 이유와 숫자는 다음 문장에 있다. verify_by: scripts/ci-screen-structure-check.mjs — --face-words e-head-length
- [x] QA-V6086-CLOSE2-06: 종목 쟁점과 전망·사업 보기에도 머리 문장 아래 이유 문장(lede)이 보인다. verify_by: scripts/ci-screen-structure-check.mjs — ticker outlook/business first screen
- [x] QA-V6086-CLOSE2-07: 연속·고비 수준이 없는 KRX 거래일에도 한국 머리는 코스피·코스닥의 방향을 말하는 숫자 없는 한 문장이다. verify_by: scripts/unit-cases/korea-session-head.mjs — koreaSessionHead
- [x] QA-V6086-CLOSE2-08: 폰 전체 뉴스의 거르기는 블록 하나이고 화면 블록은 7개 이하다. verify_by: scripts/ci-screen-structure-check.mjs — market-news-feed phone blocks
- [x] QA-V6086-CLOSE2-09: NFP 요일 검사는 일정이 덮는 고정 시계에서 판정하고, 일정이 끝난 뒤의 명시적 만료 상태로는 실패하지 않는다. verify_by: js/aio-tests.js — T759, T859
- [x] QA-V6086-CLOSE2-10: 종목 이름 아래 한 줄은 '업종 · 주요 사업부' 꼴로 24자 이하다(NVDA: 반도체 · 데이터센터) verify_by: scripts/unit-cases/stock-face-heads.mjs — storyIdentityLine
- [x] QA-V6086-CLOSE2-11: 0.0%로 찍히는 종목 움직임은 머리에서 '보합'이다. verify_by: scripts/unit-cases/stock-face-heads.mjs — stockHead flat move
- [x] QA-V6086-FRIX-01: 12/4 엔비디아·브로드컴·AMD·마이크론의 이유는 '오픈AI 매출 부진 보도에 반도체 동반 급락'이고 아마존 계약은 같은 날 소식으로만 남는다; 오라클은 자기 원인(신용 위험 확대), 삼성전자는 미국 원인을 빌리지 않는다. verify_by: scripts/ci-day-cause-check.mjs — v60.86 why of the 12/4 session
- [x] QA-V6086-FRIX-02: 12/4 머리는 'AI 인프라·반도체가 급락하며 S&P 500도 내린 날입니다.'(45자 이내)이고 오늘 왜 줄은 '오픈AI 매출 부진 보도'를 첫 원인으로 말한다. verify_by: scripts/ci-day-cause-check.mjs — v60.86 why of the 12/4 session
- [x] QA-V6086-FRIX-03: 12/4 원장: 비트코인 원인 '암호화폐 보안 우려', S&P 500 원인 '오픈AI 매출 부진', 어떤 움직임도 'AI 업계 소식'을 원인으로 갖지 않고 사실 id가 겹치지 않는다. verify_by: scripts/ci-day-cause-check.mjs — v60.86 why of the 12/4 session
- [x] QA-V6086-FRIX-04: 센티넬원 행은 수치 있는 브리핑의 결과를 말하고, 유아이패스 행은 '호실적에도 하락'; 0.0% 주간은 '제자리'; 번역 못 한 제목은 자기 주제로 말하고 다른 이벤트를 빌리지 않는다. verify_by: scripts/ci-day-cause-check.mjs — v60.86 why of the 12/4 session
- [x] QA-V6086-FRIX-05: 고용보고서가 엇갈린 날 오늘 머리 아래에 '11월 고용 엇갈림 →'(매크로 › 발표), 브리핑 해설에 발표 한 문장과 이번 주에 10년 금리 반응이 나온다. verify_by: scripts/ci-narrative-bridges-check.mjs — release-mixed pair
- [x] QA-V6086-FRIY-01: 발표가 나온 공식 지표는 모든 머리 구성요소를 예상·직전과 함께 싣고, 구성요소가 엇갈리면 엇갈린다고 읽으며, 발표일 10년 금리 반응을 붙인다. verify_by: scripts/unit-cases/release-reading.mjs — release: the 12/4 jobs report reads as mixed
- [x] QA-V6086-FRIY-02: 발표 뒤 수치 대기 고지는 2일이 지나면 받지 못했다는 날짜 있는 문장으로 바뀐다. verify_by: scripts/unit-cases/release-reading.mjs — release: 18 days on the figures are not received
- [x] QA-V6086-FRIY-03: 다음 확인·일정·갈림길 문장의 날짜는 한 포매터(한국 시각, 요일)를 쓰고, 일정 제목은 시계로 정한다. verify_by: scripts/unit-cases/release-reading.mjs — date: FOMC pointer in KST
- [x] QA-V6086-FRIY-04: 연준 경로 문장은 2년물 날짜를, 10년 방향 문장은 창(하루·20거래일)을 말하고, 발표 이해관계는 반영된 경로를 따른다. verify_by: scripts/unit-cases/release-reading.mjs — fed path: the FOMC stakes follow the priced path
- [x] QA-V6086-FRIY-05: 금리 분해 문장은 같은 날짜 구간의 다리로만 쓰고, 10년 구간과 다르면 그 구간을 밝힌다. verify_by: scripts/unit-cases/release-reading.mjs — decomposition: the parts add up over the shared window
- [x] QA-V6086-FRIZ-01: 한국 장 머리·lede·순서는 korea-session-read.js 하나에서 나오고, 하루 순매도 날은 그날 수급을 먼저 말하며 '받치는'을 쓰지 않는다; 원인이 연결되지 않으면 그렇게 말한다. verify_by: scripts/unit-cases/korea-session-read.mjs — v60.86 Friday 12/4 lede and order
- [x] QA-V6086-FRIZ-02: 한국 장 크기 단어는 코스피 하루 변동(sd)에 견준 등급으로 정한다(크게/소폭/없음) verify_by: scripts/unit-cases/korea-session-head.mjs — v60.86 size word from the sd tier
- [x] QA-V6086-FRIZ-03: 선물·원/달러는 나이 한도 안, 주말 휴장 밖(선물은 미국 정규장 마감 뒤)일 때만 '지금'; 24시간 자산은 나이만 보고, 종가 날짜를 밝힌다. verify_by: scripts/unit-cases/story-week-head.mjs — v60.86 a 24-hour asset is live on the weekend; a futures or FX print is not
- [x] QA-V6086-FRIZ-04: 테마 타일·회전 문장의 값은 창(날짜 붙은 하루·20거래일)과 구성 종목 수를 함께 말한다. verify_by: scripts/unit-cases/theme-figure-window.mjs — v60.86 the theme tile names its session window
- [x] QA-V6086-FRIZ-05: AI 공급망 머리는 그날 큰 반도체 하락의 원장 원인이 신용이 아니면 그 원인으로 꼬리표를 달고, 긴축된 자금 고리만 이름 붙인다. verify_by: scripts/unit-cases/ai-chain.mjs — v60.86 a large semiconductor fall under revenue headlines is that topic's fall
- [x] QA-V6086-FRIZ-06: 무슨 일이 있었나는 미국 지수 먼저, 가장 크게 움직인 줄을 머리로 쓴다. verify_by: scripts/unit-cases/story-week-head.mjs — v60.86 the week head: US first, then the largest row
- [x] QA-V6086-FRIZ-07: 추세 차트의 값 범위는 축 높이의 60% 이상을 채우고, 가격선 축은 0이나 두 배로 늘지 않는다. verify_by: scripts/unit-cases/chart-axis-domain.mjs — v60.86 the drawn range fills at least
- [x] QA-V6086-INT3-01: 주말에 찍힌 원/달러 시세는 어느 화면에서도 '지금'이 아니고, 오늘 원/달러 칸의 변동은 지금 시세일 때만 '08:00 대비'로 붙는다. verify_by: scripts/unit-cases/portfolio-hero-totals.mjs — fx live line weekend
- [x] QA-V6086-INT3-02: 원장의 종목·실적 라벨은 한글 이름이고, 한글 이름이 없으면 티커다(영문 법인명 아님) verify_by: scripts/unit-cases/company-display-name.mjs
- [x] QA-V6086-INT3-03: 테마 한 달 중앙값은 끝 날짜와 종목 수를 밝힌다('12/4까지 한 달(50종목 중앙값)') verify_by: scripts/unit-cases/stock-r3-faces.mjs — theme month names its window
- [x] QA-V6086-INT3-07: 주간 머리는 말로만 미국 지수 방향을 쓰고 가장 크게 움직인 줄은 둘째 문장이다. verify_by: scripts/unit-cases/story-week-head.mjs — words-only week head
- [x] QA-V6086-INT3-08: 코스피 수급 문장은 signal-korea에만 있고 '순매매'로 읽힌다. verify_by: scripts/ci-market-story-check.mjs — 코스피 외국인 순매매 pins; scripts/ci-screen-structure-check.mjs view duplicates
- [x] QA-V6086-INT3-09: 홈 다음 일정은 시각 순이다. verify_by: scripts/unit-cases/home-ahead-order.mjs — ahead items sorted by aheadKey
- [x] QA-V6086-INT3-10: AI 인프라 묶음의 하루 원인은 두 종목이 함께 가진 오픈AI 매출 부진 보도다(가장 크게 내린 오라클의 개별 보도가 아니라) verify_by: scripts/ci-day-cause-check.mjs — a shared cause beats the largest member's own report
- [x] QA-V6086-INT3-11: 한국 화면의 머리 줄은 라벨 없이 문장으로 시작하고, 둘째 줄부터 라벨을 단다. verify_by: scripts/ci-market-story-check.mjs — korea-link paints its link lines (first line label-less)
- [x] QA-V6086-INT4-01: 반응형 게이트의 '카드 밖 탭'은 화면 전체에서 찾은 빈 지점에만 하고, 빈 지점이 없으면 실패로 보고하며 컨트롤(탭 바 더보기)을 누르지 않는다. verify_by: scripts/ci-responsive-browser-check.mjs — outside tap point search
- [x] QA-V6086-INT4-02: 접힘 위 글자 수는 측정 시점의 스크롤 위치와 상관없이 스크롤 0 기준으로 세고, 추가 종목 행 표시는 다음 방문으로 넘어가지 않는다. verify_by: scripts/ci-screen-structure-check.mjs — portfolio-seeded charsAbove
- [x] QA-V6086-INT4-03: 그룹의 하루 원인은 원장의 그룹 이동 원인을 먼저 읽고, 한 종목만 가진 원인은 그 회사의 일로 말한다; 자산군 머리는 원장 원인을 함께 쓴다. verify_by: scripts/ci-day-cause-check.mjs — v60.86 int4 group cause
- [x] QA-V6086-INT4-04: 그룹의 한 달 수치는 그룹 이름·창의 날짜·종목 중앙값 기준을 함께 말하고, 회전 20거래일과 같은 이름을 쓰지 않는다. verify_by: scripts/unit-cases/theme-read.mjs — int4 the theme month carries its group, window and basis
- [x] QA-V6086-INT-01: P2877 실적 결과 한 문구 — 재발 검사. verify_by: scripts/ci-day-cause-check.mjs — 'v60.85 why rows: one grammar (subject, one reason, the number with its basis); a live asset reads its linked topic; v60.86 the live basis dates an old observation and 브리핑 reads the day narrative'
- [x] QA-V6086-INT-02: P2878 문장당 수치·'지금' 기준 — 재발 검사. verify_by: scripts/ci-market-story-check.mjs — 'v60.86 screen-tie fxbond 12/1 text: two figures, the 20-session read in words'; scripts/unit-cases/portfolio-hero-totals.mjs — 'v60.86 fx live line: a quote past the live age limit is not "지금"'
- [x] QA-V6086-INT-03: P2879 유가·심리 상태어 한 어휘 — 재발 검사. verify_by: scripts/ci-scenario-guidance-fixture.mjs — OIL_PATH_WORDS.held.word/said 단정(hubOil.stateText, oilNode.plain); scripts/fixtures/pipeline-semantics/market.mjs — temperatureStateLabel cold '빠른 냉각'
- [x] QA-V6086-INT-04: P2880 월간 매출 ≠ 실적 — 재발 검사. verify_by: scripts/unit-cases/ai-leader-events.mjs — 'monthly sales read as results'
- [x] QA-V6086-INT-05: P2881 브리핑 높이·중복 — 재발 검사. verify_by: scripts/ci-day-cause-check.mjs — 'v60.86 briefing-report a cause line never restates the row's own figure', 'v60.86 briefing-report no 오늘 밤 line: 오늘 already leads with that item'
- [x] QA-V6086-INT-06: P2882 부팅 예산·래칫 — 재발 검사. verify_by: scripts/ci-boot-bundle-budget-check.mjs (gzipBytes ≤ 539500); scripts/ci-route-inputs-ratchet-check.mjs; architecture/qa-pipeline.json id 'narrative-bridges'
- [x] QA-V6086-N1-01: P2883 하루 이야기 한 주인과 판정 사이 다리 — 재발 검사. verify_by: scripts/ci-narrative-bridges-check.mjs — 'v60.86 bridges: every conflict pair fires', 'v60.86 bridges: every screen a pair names paints it', 'v60.86 day narrative: each clause is quoted by one screen only'; scripts/ci-market-story-check.mjs — 'v60.86 story-tie: no own line, no summary'
- [x] QA-V6086-N1-02: P2884 원인을 원장 데이터로, '지금' 나이 규칙 하나 — 재발 검사. verify_by: scripts/ci-day-cause-check.mjs — 'v60.86 why rows: the next morning dates the 22:40 observation', 'v60.86 cause topics: a weak forecast headline is the guidance cause', 'v60.86 briefing-report the 해설 is the narrative's why clause'
- [x] QA-V6086-N1-03: P2885 보도 회사·주제, 지수별 200일선 조건, 등락 표기 하나 — 재발 검사. verify_by: scripts/ci-market-story-check.mjs — 'v60.86 rebound 200-day row per index', 'v60.86 a rebound day: its three rows first'
- [x] QA-V6086-N2-01: P2886 사슬 칸·가지가 state·plain·effectOnStocks·flipsWhen을 갖고 얼굴은 lead 한 문장 — 재발 검사. verify_by: ci-regime-scenarios-fixture (links[].plain), ci-scenario-guidance-fixture (branches credit .plain), 재연 macro-summary 텍스트의 '금리를 끌어올린 쪽은'
- [x] QA-V6086-N2-02: P2887 금리 탭 첫 화면 숫자 15 이하 — 재발 검사. verify_by: ci-screen-structure-check fxbond-rates numbersAbove (desktop 13); fxbond-rates를 rebuilt에 넣으면 한도가 실패로 판정
- [x] QA-V6086-N3-01: P2888 테마 문장 하나로 — 재발 검사. verify_by: scripts/unit-cases/theme-read.mjs — 'v60.86 down price × up revisions names what presses it', 'v60.86 the 요약 head keeps two figures', 'v60.86 the 시나리오 head'; scripts/ci-scenario-guidance-fixture.mjs — 'v60.86 the revisions criterion counts members leaning each way'
- [x] QA-V6086-N3-02: P2889 한국 테마를 열면 미국 상세가 닫힘 — 재발 검사. verify_by: 재연 theme-kr-semi 텍스트: hash=#themes?view=korea, thp-member-table 한국 반도체 16종목 (브라우저 gate 단정은 통합 몫)
- [x] QA-V6086-N3-03: P2890 차트 머리 판정 절·카드 한 줄 — 재발 검사. verify_by: scripts/ci-esm-core-unit-check.mjs — 'v60.86 charts lead sentence', 'v60.86 charts lead verdict', 'v60.86 charts lead: an unknown verdict label adds no clause'
- [x] QA-V6086-N4-01: P2891 종목 머리의 이유·실적 뜻이 포트폴리오·채팅과 한 주인 — 재발 검사. verify_by: scripts/ci-esm-core-unit-check.mjs — 'v60.85 stock report line' 블록의 v60.86 결과 문장('매출이 예상보다 5.1% 높음, EPS가 예상을 크게 웃돎', '숫자는 예상보다 좋았는데 주가는 내렸습니다')
- [x] QA-V6086-N4-02: P2892 상태별 AI 칩 질문이 답 모양으로 이어짐 — 재발 검사. verify_by: scripts/lib/ai-chat-shape-eval.mjs — SCREEN_QUESTIONS 'ticker-good-down', 'ticker-reported', 'portfolio-day' 행의 routing
- [x] QA-V6086-N4-03: P2893 재무 공시 세 판단과 일회성 분기 표시 — 재발 검사. verify_by: scripts/ci-esm-core-unit-check.mjs — 'v60.86 one-off quarter' 단정 3개(2026-07 분기 표시, 다른 분기 4개 미만은 판단 없음, 1.4배는 일회성 아님)
- [x] QA-V6086-N4-04: P2894 조사 글과 새 실적의 맞춤, 사업부 한국어 이름 — 재발 검사. verify_by: scripts/ci-company-profile-contract-check.mjs — v60.86 (N4) 사업부 한국어 얼굴 이름 단정과 274개 프로필 통과; scripts/ci-esm-core-unit-check.mjs — 'v60.86 reconcile' 단정 4개
- [x] QA-V6086-N4-05: P2895 포트폴리오 위험 한 줄 — 재발 검사. verify_by: scripts/ci-esm-core-unit-check.mjs — 'v60.86 portfolio risk line' 단정
- [x] QA-V6086-N4-06: P2896 스크리너 머리 문장·행 이유·사후 검증 결론 — 재발 검사. verify_by: scripts/ci-esm-core-unit-check.mjs — 'v60.86 screener reason word'와 'v60.86 screener head line' 단정
- [x] QA-V6086-N4-07: P2897 한국 종목 머리가 종가 없이 하루 변화를 보임 — 화면 확인. verify_by: _artifacts/ux-audit-20261202/shots-after/replay-v6086-n4/text/ticker-005930.KS-overview-desktop-light.txt — '현재 시세 받지 못함, 종가 값은 앱에 없어 하루 변화만 표시 12/2 종가 +1.19%'
- [x] QA-V6086-N5-01: P2898 얼굴 대기·수집 사정 문구 — 재발 검사. verify_by: scripts/unit-cases/watched-outcome.mjs — v60.86 awaiting ends '발표됨'; scripts/unit-cases/earnings-summary-company-events.mjs — v60.86 no '시장 예상과 비교 자료 없음'
- [x] QA-V6086-N5-02: P2899 테마 단계 한 어휘·얼굴 용어 풀이 — 재발 검사. verify_by: scripts/ci-scenario-guidance-fixture.mjs — 'v57.81 the slow verdict names its windows and its index' (선도 약화 확인 중); scripts/ci-screen-structure-check.mjs --face-words rule a-term
- [x] QA-V6086-N5-03: P2900 보기마다 머리 문장 하나, AI 없이도 규칙 문장 — 재발 검사. verify_by: scripts/ci-screen-structure-check.mjs --face-words — rules b-head, c-rule-head; scripts/ci-market-story-check.mjs — 'v60.86 story-tie: the clauses go to the reading place, less the one that became the head'
- [x] QA-V6086-N5-04: P2901 수치 많은 문장 나눔 — 재발 검사. verify_by: scripts/ci-market-story-check.mjs — 'v60.57 korea-link: buy day inside a 20-session sell', 'v60.57 korea-link: same'
- [x] QA-V6086-OPS-01: P2902 refresh-screener가 그날 자료 상태에 걸린 고정 검사로 실패 — 재발 검사. verify_by: scripts/ci-scenario-guidance-fixture.mjs — 'P1743: lead and theme-stage changes are logged (every theme withheld)' 및 'v60.86 a stage without a benchmark is never logged as a move'; scripts/ci-candidate-archive-check.mjs — 'fixed two-market ranking: a … -only model change left the pooled identity unchanged'
- [x] QA-V6086-OPS2-01: P2903 첫 화면 지연 JS 예산 초과 — 재발 검사. verify_by: scripts/ci-boot-interaction-check.mjs — lazy JS 합계 예산(architecture/boot-budget.json 535,000B)
- [x] QA-V6086-OPS2-02: P2904 공용 원시 함수 우회 — 재발 검사. verify_by: scripts/ci-shared-primitive-ratchet-check.mjs
- [x] QA-V6086-OPS2-03: P2905 매크로 발표 원자료 표 미표시 — 확인. verify_by: scripts/qa-runner.mjs contracts — 전체 통과(새 단정 없음, 수동 확인)
- [x] QA-V6086-OPS2-04: P2906 변동성 지수 정규장 종가 미인정 — 재발 검사. verify_by: scripts/ci-market-session-model-check.mjs — 변이 '미국 현금 지수 목록 v60.86 이전(SKEW·VIX9D·MOVE 누락)'가 S2로 깨짐
- [x] QA-V6086-OPS2-05: P2907 이더리움 history 열 누락 — 재발 검사. verify_by: scripts/ci-history-field-time-contract-check.mjs — 'v60.86 the 24-hour fields are the instrument table's (closeSessionMarket null)'
- [x] QA-V6086-OPS2-06: P2908 상장폐지 지수 종목 유니버스 잔류 — 재발 검사. verify_by: scripts/ci-us-listings-check.mjs — 'v60.86 no coreMissing (delisted index member) symbol stays in SCREENER_DB'
- [x] QA-V6086-OPS2-07: P2909 한국 행 종가 — 생산자 실행 뒤 확인. verify_by: 다음 refresh-screener 실행 산출물(한국 행 valuationPriceBasis 'session-close')
- [x] QA-V6086-OPS2-08: P2910 차트 ResizeObserver 루프·값 근거 카드 닫힘 — 확인. verify_by: scripts/ci-reflection-browser-sweep.mjs 콘솔 오류 0; Browser live-data watchdog phone390/tablet768 basis-card 단정
- [x] QA-V6086-OPS2-09: P2911 만료 일정 행 잔류·레지스트리 의존 검사 — 재발 검사. verify_by: scripts/ci-market-session-contract-check.mjs — 'v60.86 an expired registry row is removed (the registry check warns from its expiry day)'
- [x] QA-V6086-R2M-01: P2912 시장·매크로 화면 블록마다 읽기 한 줄, 수치 사슬은 행 — 재발 검사. verify_by: scripts/ci-narrative-bridges-check.mjs — 'v60.86 a head reads a rate move in %p', 'v60.86 the 발표 head is two figures and what they mean', 'v60.86 the structure reading's labelled parts are rows', 'v60.86 the leaders line reads the state words', 'v60.86 the 자산군 head says what the ranking means for stocks', 'v60.86 오늘 밤과 다음 일정 opens with the next clause', 'v60.86 the scenario frame reads as a table'
- [x] QA-V6086-R2M-02: P2913 면의 수집·계산 불가 문장 제거 — 재발 검사. verify_by: scripts/ci-narrative-bridges-check.mjs — 'v60.86 a rule summary that only restates the chips is not drawn', 'v60.86 the collection tail leaves the slot summary', 'v60.86 the CPI comparator note is off the figure line'; scripts/ci-codex-structure-regression-fixture.mjs — 'v60.86 the comparator-gap reason is not on the figure line'
- [x] QA-V6086-R2M-03: P2914 구조 읽기 라벨 행 분할 — 재발 검사. verify_by: scripts/ci-narrative-bridges-check.mjs — 'v60.86 the structure reading's labelled parts are rows'
- [x] QA-V6086-R2S-01: P2915 종목 머리 2문장·수치 2개, 밸류에이션 칸 + 의미 한 줄, 다음 확인 따로 — 재발 검사. verify_by: scripts/unit-cases/stock-face-heads.mjs — 'v60.86 a head with nothing else known states the move as a sentence', 'v60.86 a ledger cause leads the head, two sentences and two figures at most', 'v60.86 above the median the place counts from the top and says the burden'; scripts/ci-day-cause-check.mjs — 'v60.51 the 종목 header shows a report only when it is about the move'
- [x] QA-V6086-R2S-02: P2916 재무 공시·개요·사업 한국어 라벨과 한국 재무 공시 머리 — 재발 검사. verify_by: scripts/ci-screen-structure-check.mjs --face-words (ticker, fundamental: 0 failures); scripts/unit-cases/stock-face-heads.mjs — 'v60.86 비GAAP 희석 EPS reads as a Korean label', 'v60.86 segment ... has a Korean name', 'v60.86 no verdict, no head sentence'; scripts/ci-section-visual-contract.mjs — 'v60.86 beside filed statements 재무 공시 folds the research account and 시장 예상 as a source'
- [x] QA-V6086-R2S-03: P2917 스크리너 세 보기·포트폴리오 머리와 칩 — 재발 검사. verify_by: scripts/unit-cases/stock-face-heads.mjs — 'v60.86 사후 검증 head says how to use the list', 'v60.86 포트폴리오 head names why the top holding moved'; scripts/ci-screener-presentation-check.mjs — 'v60.26 header ranked count'; scripts/unit-cases/chat-answer-shapes.mjs — chip routing
- [x] QA-V6086-R2-T01: P2918 테마 카드 결론 한 줄 + 네 묶음 — 재발 검사. verify_by: scripts/unit-cases/theme-faces.mjs — 'v60.86 a stage clause names its long window in months', 'v60.86 a stage condition reads in plain words without its met word'; scripts/ci-screen-structure-check.mjs --face-words
- [x] QA-V6086-R2-T02: P2919 테마 화면 머리·블록 읽기·bp 표기 — 재발 검사. verify_by: scripts/unit-cases/theme-faces.mjs — 'v60.86 the funding chain face prints basis points as %p', 'v60.86 the map head weighs the top ten against the rest in two sentences and two figures', 'v60.86 the rank head names both ends and why', 'v60.86 the 요약 fallback head names leaders and fading sectors', 'v60.86 an improving sector is named as catching up, never as ahead'; scripts/unit-cases/ai-chain.mjs — 'the card opens with which fall it is'; scripts/ci-screen-structure-check.mjs --face-words
- [x] QA-V6086-R2-CHARTS: P2920 차트 카드 한 줄 읽기·종목 분석 조건 행 — 재발 검사. verify_by: scripts/ci-esm-core-unit-check.mjs — 'v60.86 index card line (inside)', 'v60.86 index card line on bars uses the bars' scale', 'v60.86 stock card line', 'v60.86 stock group head names the drag', 'v60.86 fall depth reading', 'v60.86 rebound tie clause'
- [x] QA-V6086-R3-A-01: P2921 매크로·금리와 환율 얼굴 — 재발 검사. verify_by: scripts/unit-cases/macro-faces.mjs — 'v60.86 the high-yield spread reads as 국채 대비 추가 금리 in %p', 'v60.86 a bp gauge on the face reads in %p', 'v60.86 the 자산군 head opens with the day's most unusual asset close', 'v60.86 the chain carries a short quote apart from its lead', 'v60.86 a banded release reads its band on top', 'v60.86 no growth direction, no so-what clause'; scripts/unit-cases/verdict-list.mjs — 'v60.86 the waiting row leaves the face numbers for the raw-table fold'; scripts/unit-cases/cross-asset.mjs — 'v60.86 the curve's lag reason leaves the face for the hover'
- [x] QA-V6086-R3-B01: P2922 연결 문장 주인 화면과 외국인 수급 한 주인 — 재발 검사. verify_by: scripts/unit-cases/market-state-face.mjs — 'v60.86 한국 owns the dollar-against-Korea sentence, without repeating the head's windows', 'v60.86 시나리오 says its own clause and links to 한국', 'v60.86 the foreign read names both windows', 'v60.86 the 한국 head says why (foreign flow, leading theme) and what to check next'
- [x] QA-V6086-R3-B02: P2923 시장 상태 얼굴 쉬운 말 — 재발 검사. verify_by: scripts/unit-cases/market-state-face.mjs — 'v60.86 a credit distance in %p with its side in words', 'v60.86 a VIX distance names the index, not its line', 'v60.86 the verdict tally names its factors once', 'v60.86 a flow count in words'; scripts/ci-esm-core-unit-check.mjs — 'v59.97 a +11bp printed 10-year'
- [x] QA-V6086-R3-B03: P2924 시장 폭·투자 심리 얼굴 — 재발 검사. verify_by: scripts/unit-cases/market-state-face.mjs — 'v60.86 시장 폭 names the day's advance share', 'v60.86 the fund flows say where money went', 'v60.86 투자 심리 ties to the verdict and 시장 폭', 'v60.86 투자 심리 says why it is 중립 and what turns it', 'v60.86 temperature tile and rank words'; scripts/ci-research-reference-check.mjs — 'v60.86 a stale row shows value, change and a neutral dated label'
- [x] QA-V6086-R3-B04: P2925 한국 머리 이유와 시나리오 순서 — 재발 검사. verify_by: scripts/unit-cases/market-state-face.mjs — 'v60.86 the 한국 head says why (foreign flow, leading theme) and what to check next', 'v60.86 a big export yoy reads as a multiple'
- [x] QA-V6086-R3-L01: P2926 12/3 밤 '왜' 네 줄 — 고정 입력 재발 검사. verify_by: scripts/ci-day-cause-check.mjs — 'v60.86 why rows of the 12/3 night: four rows …', 'v60.86 a held event of the previous ledger stays in the window …'
- [x] QA-V6086-R3-L02: P2927 브리핑 머리 두 문장 · 오늘 밤 먼저 · 부호 규칙. verify_by: scripts/ci-day-cause-check.mjs — 'v60.86 briefing head: …'; scripts/ci-architecture-browser-check.mjs — briefingSummary headFirst, heads; scripts/unit-cases/earnings-summary-company-events.mjs — 'the index step keeps its side under 0.05%'
- [x] QA-V6086-R3-L03: P2928 뷰 사이 문장 중복 · C5 머리 네 요소. verify_by: scripts/ci-narrative-bridges-check.mjs — 'v60.86 view duplicates: a reading sentence on two views fails, two views of one route included; the credit quote pair is allowed'; scripts/ci-screen-structure-check.mjs --face-words — c5-head-four, view duplicate rows
- [x] QA-V6086-R3-L04: P2929 오늘·뉴스 한 줄 읽기와 다음 확인. verify_by: scripts/ci-day-cause-check.mjs — 'v60.86 day narrative of the 12/3 night: kinds line, next fork after the hearing, report line within three figures'
- [x] QA-V6086-R3S-01: P2930 지난 예고 문장 결과화와 의미 문장 주인 하나 — 재발 검사. verify_by: scripts/unit-cases/stock-r3-faces.mjs — 'v60.86 a decided forward sentence reads as its outcome', 'v60.86 far below the high with estimates not cut, 개요 says the priced-in owner's words'
- [x] QA-V6086-R3S-02: P2931 종목 머리 두 문장 행렬 — 재발 검사. verify_by: scripts/unit-cases/stock-r3-faces.mjs — 'v60.86 the stock head stays within two sentences and two figures', 'v60.86 C5 the head has its so-what sentence', 'v60.86 C5 the next check names the next report day'
- [x] QA-V6086-R3S-03: P2932 재무 공시 얼굴 쉬운 말과 원자료 접기 — 재발 검사. verify_by: scripts/unit-cases/stock-r3-faces.mjs — 'v60.86 report metric … has a plain face name'
- [x] QA-V6086-R3S-04: P2933 조사 '미확인' 메모와 가격 대시 — 재발 검사. verify_by: scripts/unit-cases/stock-r3-faces.mjs — 'v60.86 a story renders without not-found notes', 'v60.86 a Korean listing without a price shows the dated move and its basis'
- [x] QA-V6086-R3S-05: P2934 스크리너·포트폴리오 쉬운 라벨, 돌파 대기 링크, AI 칩 화면 추종 — 재발 검사. verify_by: scripts/unit-cases/stock-r3-faces.mjs — 'v60.86 the 돌파 대기 table opens on one reading'; scripts/ci-screener-rank-redesign-check.mjs — 'v60.50 the list row shows the contrary count'; scripts/ci-portfolio-vault-e2e.mjs — PFE2-19, PFE2-20
- [x] QA-V6086-R3T-01: P2935 테마 원인은 왜 행에서 — 재발 검사. verify_by: scripts/unit-cases/theme-read.mjs — 'v60.86 semis on the 12/2 ledger: the hearing, not 마이크론 실적', 'v60.86 software on the 12/2 ledger: 몽고DB report reaction, not 알파벳 or a next-session 장전 reaction', 'v60.86 a report reaction is never named in the "실적보다" clause', 'v60.86 the 요약 head names the semis group's 12/2 event by the detail's rule'
- [x] QA-V6086-R3T-02: P2936 테마·차트 머리 네 요소 — 재발 검사. verify_by: scripts/ci-screen-structure-check.mjs --face-words — c5-head-four rows for themes-summary, themes-scenario, themes-ai, theme-software, theme-hardware, charts-indexes, charts-analysis; scripts/unit-cases/chart-conclusion.mjs — 'v60.86 the analysis head carries what, why, so-what and next (C5)'; scripts/unit-cases/theme-faces.mjs — 'v60.86 a stale rank basis is a plain dated label with its circumstance as a hover note'; scripts/ci-esm-core-unit-check.mjs — 'v60.86 charts lead names the index pressing the rest'
- [x] QA-V6086-R3T-03: P2937 테마 접힘 종류와 동행 문장 — 재발 검사. verify_by: scripts/ci-screen-structure-check.mjs — badFolds 0 for theme-kr-005930.KS and themes-map; view duplicate rows for theme-hardware + theme-software

## v60.85 v60.85 화면 개편·종가 기록 배치 (2026-12-04)

- [x] QA-V6085-01: P2814 refresh-data가 16시간 동안 미래 참조 검사의 워밍업 구간에서 실패함 — 재발 검사. verify_by: scripts/ci-lookahead-check.mjs — 'warm-up: <axis> reads … on the full file but … with the last 330 sessions' (실데이터 검사; 고정 fixture 반례 없음)
- [x] QA-V6085-02: P2815 빈 주 채팅 테스트가 날짜에 따라 실패해 배포가 막힘 — 재발 검사. verify_by: scripts/ci-ai-intelligence-contract-check.mjs — 'v60.79 macro week with no schedule row fails plainly instead of guessing a date'
- [x] QA-V6085-03: P2816 24시간 자산의 일 종가가 기록되지 않거나 전날 값에 머묾 — 재발 검사. verify_by: scripts/ci-history-field-time-contract-check.mjs — 'v60.85 24-hour rows: … violation(s)' 및 'self-check: the pre-v60.85 run order must leave the 12/3 row on the 12/2 close'
- [x] QA-V6085-04: P2817 반도체(SOX)·나스닥 100 종가가 마감 3시간 뒤에야 기록됨 — 재발 검사. verify_by: scripts/ci-history-field-time-contract-check.mjs — 'v60.85 ${symbol} stamped … is the completed close at the … run'; scripts/ci-market-session-model-check.mjs mutation '미국 세션 목록 v60.85 이전(RSP 등 펀드 누락)' must be killed
- [x] QA-V6085-05: P2818 시장 하루 원장의 한국 세션이 스크리너 갱신에만 따라 하루 늦음 — 재발 검사. verify_by: scripts/unit-cases/market-day-sessions-live.mjs — 'market-day sessions: an index close newer than the screener names the session'
- [x] QA-V6085-06: P2819 비트코인 -12% 장중 급락이 원장에 없음 — 재발 검사. verify_by: scripts/unit-cases/market-day-sessions-live.mjs — 'market-day live: a -12% bitcoin observation after the 12/2 close is one live price fact against that close'
- [x] QA-V6085-07: P2820 지난 세션의 사건이 다음 세션 오늘의 핵심을 이끔 — 재발 검사. verify_by: scripts/unit-cases/market-day-sessions-live.mjs — 'market-day sessions: an earlier session's release is capped below major, the session's own is not'
- [x] QA-V6085-08: P2821 장 마감 뒤 실적과 장외 반응(CRM -9%)이 하루 설명에서 빠짐 — 재발 검사. verify_by: scripts/unit-cases/market-day-sessions-live.mjs — 'market-day briefs: an after-close report carries its extended move' 및 'market-day briefs: CRM -9% outside the session on a 2.5% daily range is at least major'
- [x] QA-V6085-09: P2822 장 마감 뒤 실적이 그 세션 움직임의 이유로 표시됨 — 재발 검사. verify_by: scripts/ci-esm-core-unit-check.mjs — 'v60.85: an after-close report is never the regular-session reason'
- [x] QA-V6085-10: P2823 지난 관측의 가격이 이번 세션 움직임으로 나옴 — 재발 검사. verify_by: scripts/unit-cases/block-windows.mjs — 'v60.85 an 11/27 spread is not an 11/30 mover; the 11/30 dollar is'
- [x] QA-V6085-11: P2824 한국 투자자별 순매수가 확정 전에 수집되어 하루 늦음 — 재발 검사. verify_by: scripts/ci-korea-participation-fixture.mjs — '2026-12-03 at 16:25 KST the 12/3 session is not final yet: nothing due'
- [x] QA-V6085-12: P2825 코드 속성 게이트 실패가 데이터 커밋을 막음 — 재발 검사. verify_by: scripts/ci-qa-pipeline-contract-check.mjs — '2026-12-03 a failing code property does not run in, or fail, a data run' 및 '2026-12-03 outside a data run (push CI) a failing code property fails the run'
- [x] QA-V6085-13: P2826 시장 종합 기사가 기업 사건보다 중요 뉴스 위를 차지함 — 재발 검사. verify_by: scripts/unit-cases/news-reaction-rank.mjs — 'v4: the lifted crash report outranks the yield wrap'; scripts/ci-news-ranking-check.mjs — 'v60.85 a deal naming a mega-cap outranks a view; a view or buy case is marked down'
- [x] QA-V6085-14: P2827 AI 산업 사건(연구소·모델·제품 발표)이 수집되지 않음 — 재발 검사. verify_by: scripts/unit-cases/ai-leader-events.mjs — 'AI set: feeds' 및 'AI set: lab facts, graph links and grades'
- [x] QA-V6085-15: P2828 오늘 머리 문장이 숫자를 나열함 — 재발 검사. verify_by: scripts/ci-market-story-check.mjs — 'v60.85 faces: the headline is session-read…'; scripts/ci-day-cause-check.mjs — 'v60.85 holding cause phrase at most 40 characters'
- [x] QA-V6085-16: P2829 같은 숫자 줄이 여러 화면에 복제됨 — 재발 검사. verify_by: scripts/ci-market-story-check.mjs — 'v60.85 faces: ${id} is not on 시장 상태 › 지금 (오늘 or the guide owns it)' 및 'v60.85 faces: one row to 오늘 for the fall and the session'
- [x] QA-V6085-17: P2830 화면마다 블록이 많고 탐색 층이 깊어 질문 하나에 답이 흩어짐 — 재발 검사. verify_by: scripts/ci-market-story-check.mjs — 'v60.85 faces: seven blocks'; scripts/ci-section-visual-contract.mjs — 'v60.85 종목 개요 is three company sections: issue, business, money'; scripts/ci-screen-structure-check.mjs (browser-viewport) rebuilt states
- [x] QA-V6085-18: P2831 같은 대상이 화면마다 다른 이름으로 나옴(ETF 값에 지수 이름) — 재발 검사. verify_by: scripts/ci-display-names-check.mjs (rule counts <= display-names-baseline.json); scripts/ci-data-audit-contract-check.mjs — 'v59.70 SOXX: the 무슨 일이 있었나 semiconductor bar is SOXX…'
- [x] QA-V6085-19: P2832 번역되지 않은 영어 제목·수치 수식어가 얼굴에 나옴 — 재발 검사. verify_by: scripts/ci-headline-translation-check.mjs — 'v60.85 judgeKoreanTitle names each rule'; scripts/ci-event-briefs-check.mjs — 'v60.85 no shown release value keeps an untranslated number qualifier'
- [x] QA-V6085-20: P2833 용어 표시가 숫자와 단위를 갈라 놓음 — 재발 검사. verify_by: scripts/unit-cases/term-marks.mjs (ci-esm-core-unit-check) — 'v60.86 a unit term written onto its number is marked with the number (1.2%p), not %p alone' 및 'v60.86 no word inside a .home-headline headline is marked' (v60.85 이전 term-marks.js에서 6건 실패, 재현함)
- [x] QA-V6085-21: P2834 뉴스 필터가 주요·속보 목록까지 숨김 — 재발 검사. verify_by: scripts/ci-architecture-browser-check.mjs — 'v60.86 a 전체 뉴스 filter must not reach 중요 뉴스 or the breaking list' (실제 화면에서 검색 필터 적용 후 중요 뉴스 유지; v60.85 이전 news.js에서 important:false로 실패, 재현함); 소스 글자 검사 scripts/unit-cases/reader-choices.mjs는 보조
- [x] QA-V6085-22: P2835 매크로 주제 탭 줄이 폰에서 가로로 넘침 — 재발 검사. verify_by: scripts/unit-cases/macro-chapters.mjs — 'v60.85 no topic tab row; one topic card shows'
- [x] QA-V6085-23: P2836 매크로 금리 2년물 변화가 금리와 환율 화면과 다름 — 재발 검사. verify_by: scripts/unit-cases/macro-chapters.mjs — 'v60.85 the rates chapter's 2-year reads its own last date and the curve's 20-session move'
- [x] QA-V6085-24: P2837 VIX가 내린 주가 하락을 위험 회피로 판정 — 재발 검사. verify_by: scripts/ci-scenario-guidance-fixture.mjs — 'v60.85 a stock fall with a falling VIX is not risk-off'
- [x] QA-V6085-25: P2838 한국장 마감 뒤 원화 시세가 그 세션의 원인 후보로 나옴 — 재발 검사. verify_by: scripts/ci-market-session-contract-check.mjs — 'v60.85 a won reading after the Korean close is not a cause of that session'
- [x] QA-V6085-26: P2839 실적 표의 단위 캡션을 읽지 못해 인용 수치가 거부되거나 틀림 — 재발 검사. verify_by: scripts/ci-event-briefs-check.mjs — 'v60.85 a table quote takes its caption scale; percents the exhibit prints or we recompute stand; true rejections stay'
- [x] QA-V6085-27: P2840 다음 실적일이 화면마다 다르게 나옴 — 재발 검사. verify_by: scripts/ci-esm-core-unit-check.mjs — 'v60.85 one next-earnings finder broke'
- [x] QA-V6085-28: P2841 버전 올림이 발행 데이터에 버전을 써 병합 충돌을 만듦 — 재발 검사. verify_by: scripts/ci-version-check.mjs section bump-leaves-public-data — 'bump leaves public-data' (scripts/lib/bump-sandbox.mjs가 사본에서 bump-version을 실행; v60.85 이전 스크립트는 public-data/operations-status.json을 써서 실패, 재현함)
- [x] QA-V6085-90: PSR 계산과 표시 — 적자 기업, 분기 수, 시총 동일성. verify_by: scripts/unit-cases/price-to-sales.mjs — 'v60.85 a loss-making row prints PSR as its only multiple'
- [x] QA-V6085-91: 반영성 전수 검사 노드 층이 기준선보다 나빠지지 않음. verify_by: node scripts/ci-reflection-sweep-check.mjs (ratchet vs scripts/reflection-sweep-baseline.json)

## v60.72 학습 출처 연결 (2026-11-29)

- [x] QA-LESSON-SRC-02: v60.72 학습 출처: 레슨 출처 변경(G1·G6·I2·J1·K9·L15·N15, 기초 레슨 병목·단위경제·ROIC)이 지식 생성물 전체에 반영돼 생성물이 빌더 출력과 같다. verify_by: node scripts/ci-knowledge-generated-parity-check.mjs
- [x] QA-LESSON-SRC-03: v60.72 옮겨 간 원문: PS-02·PS-16은 한 주소로만 등록되고(근거 등록부 충돌 0), 연구 카탈로그 기준선은 주소 변경을 기록한다. verify_by: node scripts/ci-knowledge-corpus-check.mjs
- [x] QA-GLOSSARY-ONE-01: v60.72 용어 사전: 하이일드 스프레드·HY 스프레드·OAS, 수익률 곡선·Yield Curve, 와인스타인 스테이지·Weinstein Stage Analysis, 신용잔고·신용융자·개인 신용융자, 공포·탐욕 지수·Fear & Greed Index는 각 묶음이 조립된 사전의 한 항목에만 속한다. verify_by: node scripts/ci-glossary-vocabulary-check.mjs
- [x] QA-MACRO-LIQ-01: v60.72 자금 배관: 역레포 바닥이 두 관측 이어질 때만 완충 없음, TGA 급증은 완충 유무로 갈리고 달력은 3번째 금요일 만기와 분기말을 날짜순으로 낸다. verify_by: node scripts/unit-cases/macro-chapters.mjs
- [x] QA-MACRO-LIQ-02: v60.72 유가 지속: 완결 월 둘이 100/140달러 위면 성장 감속/침체 위험, 한 달이 내려오면 풀리고 진행 중인 달은 세지 않는다. verify_by: node scripts/unit-cases/macro-chapters.mjs
- [x] QA-BREADTH-MARKERS-01: v60.72 시장 폭 머리 줄은 표지 개수 판정이고, 확인된 표지만 패널에 서며, 표지를 받치는 카드가 그 상태를 칩으로 쓴다; 러셀2000·동일가중 선은 history.json 종가로 그린다. verify_by: node scripts/unit-cases/breadth-markers.mjs
- [x] QA-SENTIMENT-CONTRIB-01: v60.72 투자 심리 구성 요소 카드는 판정과 같은 읽기에서 공포 쪽·과열 쪽 개수와 요소별 쪽을 내고, 평균 점수나 가중치를 만들지 않는다. verify_by: node scripts/unit-cases/sentiment-contributions.mjs
- [x] QA-RALLY-STAGES-01: v60.72 반등 단계는 제안 순서대로 서고, 변동성은 1.5배 이탈·1.0배 복귀, 10개월 평균은 두 달 이탈·한 달 복귀로 갈리며, 기준을 넘은 적 없는 규칙은 상태가 없다. verify_by: node scripts/unit-cases/rally-stages.mjs
- [x] QA-SCREENER-COST-STRESS-01: v60.72 스크리너 사후 검증의 타일과 검증 문장은 원리 글(백테스트를 기각하는 순서)의 비용 두 배 기준을 같은 시점별 기록(screener.json backtest의 quantileSpreadByDate·transactionCostByDate)에서 계산해 보인다: 시점마다 비용 전 차이 − 2 × 그 시점 거래비용, 평균·상위가 앞선 횟수·첫 시점~마지막 시점·표본 수, 편도 bp는 기록의 transactionCostBps × 2. 앞섬 유지/앞서지 못함은 기본 줄과 같은 12회·|t| 2 규칙을 넘을 때만 말하고 그 아래는 판단 불가; 시점별 비용이 없는 기록이면 타일도 문장도 없다. verify_by: node scripts/ci-esm-core-unit-check.mjs
- [x] QA-PORTFOLIO-TREND-ONE-01: v60.72 포트폴리오에는 옛 '차트로 본 보유 종목 위험'(기술 리스크 버튼, #pf-technical-risk 표, 부담 수준 배지)이 없고, 보유 종목의 추세는 보유 상태 표와 장부 읽기가 함께 쓰는 holding-state.js holdingTrendState(technical/bands.js bufferedTrend) 하나다; 기술 엔진(technical-engine-globals.js)은 calcSellPressure·calcPositionTechnicalRisk·calcPortfolioTechnicalRisk를 더 설치하지 않는다. verify_by: node scripts/ci-esm-core-unit-check.mjs; node scripts/ci-portfolio-native-chart-check.mjs; node scripts/ci-domain-parity-check.mjs
- [x] QA-THEMES-HEAD-6072-01: v60.72 테마와 섹터 요약 탭은 가격과 이익 추정이 같은 쪽 / 엇갈리는 섹터 판정(#rrg-rotation-read)으로 연다; '주도 대 나머지' 테마 종목 고점 대비 막대(paintThemesLeaderFalls·leaderFalls)는 지웠고, 주도 대 넓은 시장 읽기는 시장 상태 머리(OPENING_INDEXES leaders·broad)가, 종목 고점 대비 깊이는 시장 폭이 맡는다. verify_by: node scripts/ci-esm-core-unit-check.mjs; node scripts/ci-market-story-check.mjs
- [x] QA-FOLD-SUMMARY-SPACE-01: v60.72 공용 접힘 제목(indicator-face.js foldSummary)은 종류와 내용 사이에 공백을 둬 '계산 방법 하락 판정…'으로 읽힌다(글자 붙음 '계산 방법두 묶음…' 없음, .ind-fold 밖에서도). verify_by: node scripts/ci-esm-core-unit-check.mjs; node scripts/ci-fold-kind-check.mjs
- [x] QA-CASH-COMMITMENT-01: v60.72 현금 사슬 카드는 최근 회계연도가 약정 항목으로 수집된 US-GAAP 발행사에 '약정 층' 행을 붙인다(cash-chain.js commitmentRead): 남은 수행 의무와 연매출 대비 배수(직전 회계연도 값이 있으면 전년 대비), 감가상각 ÷ 설비투자, 이자비용과 영업이익 ÷ 이자비용(보험사 제외, 영업손실이면 배율 없음), 영업권 ÷ 총자산; 출처가 준 임계값이 없어 상태어는 붙이지 않는다. 수집 전이면 계산 방법 접힘에 '수집 대기' 한 줄, 태그가 없는 항목은 0이 아니라 이름만 적는다. verify_by: node scripts/ci-esm-core-unit-check.mjs; node scripts/ci-sentence-claim-replay-check.mjs
- [x] QA-CASH-COMMITMENT-AI-01: v60.72 채팅 fundamentals 도구의 현금 사슬 줄(cashChainFactLines)은 같은 행 빌더에서 약정 층 행과 '수집 대기'/태그 없음 한 줄을 받는다; 은행은 줄이 없고 보험사는 이자보상 줄이 없다. verify_by: node scripts/ci-esm-core-unit-check.mjs; node scripts/ci-ai-evidence-contract-check.mjs
- [x] QA-AI-PROFIT-SHARE-01: v60.72 AI 공급망 카드는 층 표 아래에 총이익 몫 기준선 한 줄과 막대를 보인다(ai-profit-share.js: 반도체 79%(2년 전 87%) · 인프라 14% · 앱 7%, 2026년 4월 외부 분석 추정, 북마크 2039409644431663147 재독); 계산(층 매출 × 총이익률)과 출처 종류는 계산 방법 접힘에, 상태어 없음; aiProfitShareFactLine이 같은 글을 낸다. verify_by: node scripts/ci-esm-core-unit-check.mjs

## v60.71 Codex 인계 자료 잔여 항목 (2026-11-29)

- [x] QA-HOR-6071-01: v60.71 포트폴리오 가져오기 확인 창은 들어올 종목(앞 5개와 나머지 수)과 대체될 보유 종목 수를 말한다. 빈 계좌에는 대체 문구가 없다. verify_by: node scripts/ci-esm-core-unit-check.mjs; 실화면 확인(7종목 배열 파일 가져오기 → 확인 창 문구, 취소)
- [x] QA-HOR-6071-02: v60.71 ETF 속 종목 카드는 구성 종목 자료가 없어 펼치지 못한 주식형 ETF를 이름으로 밝히고, 겹침이 숫자에 들어 있지 않다고 말한다. verify_by: node scripts/ci-esm-core-unit-check.mjs
- [x] QA-HOR-6071-03: v60.71 달러 단가 확인을 취소하면 원가 통화 칸이 열리고 초점을 받는다. 서가 컬렉션 칩은 좁은 화면에서 더 있는 쪽이 흐려진다. 사전 메뉴는 대화상자를 연다는 관계를 가진다. verify_by: 실화면 확인(단가 60000 입력 → 취소 → 초점 pf-add-cost-currency; 375px #principles 서가 칩 has-more-right)
- [x] QA-HOR-6071-04: v60.71 원리 레슨 112편 중 90편은 그 레슨의 문장을 받치는 공식 원문을 직접 가리키고, 원문을 찾지 못한 22편은 장 전체 배경으로 표시된다. 일부만 받치는 원문은 받치는 범위와 다루지 않는 범위를 함께 적는다. verify_by: node scripts/ci-knowledge-generated-parity-check.mjs; node scripts/ci-knowledge-corpus-check.mjs; 실화면 확인(#principles?lesson=A4 근거와 가정 보기 → 출처 이름과 범위 문구, G1은 장 전체 배경)
- [x] QA-HOR-6071-05: v60.71 AI 기초 레슨 14편은 주제에 맞는 논문·표준·공시를 가리키고, 기초 레슨 출처 목록은 19개다. verify_by: node scripts/ci-atlas-contract-check.mjs; node scripts/ci-six-doc-coverage-check.mjs
- [x] QA-MACRO-6071-01: v60.71 매크로 요인 판정은 그 장의 머리(요인 행 그대로)이고, 장은 위험(신용·자금 배관·변동성) → 버팀(고용·소비) → 방향(물가·금리·유가·금은·달러) 순서다. 요약 보기는 장 머리 목록이고 6요인 행과 발표 지표 카드 묶음은 원래 자리에 없다; 발표 지표 카드는 그 장의 원자료 접힘에 한 번만 있다. verify_by: node scripts/ci-esm-core-unit-check.mjs (scripts/unit-cases/macro-chapters.mjs); node scripts/ci-architecture-contract-check.mjs; node scripts/ci-architecture-browser-check.mjs
- [x] QA-MACRO-6071-02: v60.71 고용 둔화 5단계(해고 급증: JOLTS 해고 1년 전보다 증가, 실업수당 청구 4주 평균 1년 저점 +15% 이상, Sahm 0.5%p 이상)는 성장 축의 부담 다리이고 같은 함수(layoffSurge)를 읽어 장의 단계와 축 판정이 갈라지지 않는다. verify_by: node scripts/ci-esm-core-unit-check.mjs (scripts/unit-cases/macro-chapters.mjs)
- [x] QA-MACRO-6071-03: v60.71 신용 문장의 CCC 판독은 등급별 번짐 단계 하나뿐이다(CCC 꼬리·60관측 문장 삭제). verify_by: node scripts/ci-esm-core-unit-check.mjs
- [x] QA-MACRO-6071-04: v60.71 자산 간 관계는 cross-asset-breaks.js 한 목록(이름 붙은 유형 넷 + 평소 관계 어긋남 + 반도체 주도·장기채 완충)이고 금리와 환율 › 자산군 한 블록에만 그려진다; 금리 허브와 매크로 금리 장은 한 줄 링크만 둔다. 금리 하락의 종류는 S&P 500 4주 이익 추정 하향이면 '이익 하향 동반형'(신용 확대가 먼저)이고 금리 장의 근거 칩과 자산군 블록이 같은 종가 기준으로 같은 답을 낸다. verify_by: node scripts/ci-esm-core-unit-check.mjs (scripts/unit-cases/cross-asset.mjs); node scripts/ci-scenario-guidance-fixture.mjs
- [x] QA-MACRO-6071-05: v60.71 자금 배관 장은 준비금·TGA·역레포를 같은 눈금의 세 탱크로 그리고, 발표되지 않은 탱크는 '수집 대기', 역레포가 위험 주 선(100억 달러) 아래면 바닥으로 표시한다. verify_by: node scripts/ci-esm-core-unit-check.mjs (scripts/unit-cases/macro-chapters.mjs)
- [x] QA-TECH-6071-01: v60.71 지수·종목 카드는 판정을 자리 → 확인 → 무효 세 줄로 낸다: 머리 낱말은 경계선 상태(없으면 추세 낱말), 추세 낱말·50일선 대비 배수·10일선 반등·급락일은 자리의 보조, 분배일·거래량 비·30주 단계·지수 상호 확인 행·FTD는 확인, 아래 가격 하나가 무효. 따로 서던 꼬리표는 없고, 원자료 표는 세 줄이 말한 스윙 가격을 되풀이하지 않는다. verify_by: node scripts/ci-esm-core-unit-check.mjs; node scripts/ci-screen-reading-check.mjs
- [x] QA-TECH-6071-02: v60.71 반등 추적 표는 시장 상태만 그리고, 기술적 분석 시장 지수 탭은 그 머리와 상태어 한 줄과 시장 상태 링크만 둔다. verify_by: node scripts/ci-market-story-check.mjs
- [x] QA-TECH-6071-03: v60.71 랠리 시도 단계의 기저율은 표본 수·결과 정의·기간(하위 기간)을 가진 레코드만 시장 상태 FTD 줄의 계산 방법 접힘에 표로 보이고 본문 판정을 바꾸지 않는다; 표본 수나 결과 정의가 없는 수치는 레코드가 되지 않는다. verify_by: node scripts/ci-esm-core-unit-check.mjs
- [x] QA-TECH-6071-04: v60.71 시장 폭 표지 판정(도메인만): 원문 4표지(지수 상승 중 A/D 하락, 신고가 감소, 소형주 약세, 섹터 집중) 중 2개 이상이면 '겉은 건강, 안은 약화'; 계열이 없는 표지(섹터 집중, MTUM)는 수집 대기이고 개수에 들지 않는다. verify_by: node scripts/ci-esm-core-unit-check.mjs
- [x] QA-THEME-6071-01: v60.71 섹터·테마·AI 층의 4주 추정 방향은 종목 화면 규칙(순수정 2건 이상)으로 종목마다 정하고 묶음은 그 결과를 센다(상향 종목이 더 많으면 상향 우위). 섹터 근거 표의 가격×추정 칸과 회전 문장의 엇갈림 문장이 같은 섹터에 다른 말을 하지 않는다. verify_by: node scripts/ci-esm-core-unit-check.mjs (scripts/unit-cases/group-revisions.mjs, sector-evidence.mjs, ai-chain.mjs)
- [x] QA-THEME-6071-02: v60.71 테마 화면 머리는 가격만 말하는 1주 문장 대신 섹터 근거 표의 칸을 '같은 쪽 / 엇갈림'과 상태어·섹터 이름으로 말하고, 근거 표가 섹터 카드의 첫 탭이자 기본 탭이다. 칸이 없으면 회전 문장이 머리로 남는다. verify_by: node scripts/ci-market-reading-defects-check.mjs; node scripts/ci-esm-core-unit-check.mjs
- [x] QA-THEME-6071-03: v60.71 섹터 근거 표와 같은 함수가 테마별 미국 구성 종목을 모집단으로 테마 근거 표를 낸다(1개월 중앙값 − SPY, 20/50/200일선 위, 52주 저점·고점 근처, 4주 추정 상향·하향 종목, 가격×추정). 테마 순위 탭이 이 표를 쓰고, 한 테마의 200일선 타일 격자는 지웠다. 테마 칸은 AI 사실 줄(themeEvidenceFactLine)로도 낸다. verify_by: node scripts/ci-esm-core-unit-check.mjs (scripts/unit-cases/sector-evidence.mjs)
- [x] QA-COMPANY-6071-01: v60.71 재무 공시의 '이익의 질' 카드는 '현금 사슬'이고, 행은 사슬 순서(영업현금 ÷ 순이익 → 발생액 → 잉여현금 변화(영업현금·설비투자) → 잉여현금 마진 → 희석 → 런웨이)로 나온다. verify_by: node scripts/ci-esm-core-unit-check.mjs (scripts/unit-cases/company-cash.mjs)
- [x] QA-COMPANY-6071-02: v60.71 SEC 정규화가 US-GAAP 신고자의 남은 수행 의무·이자비용·영업권·감가상각을 읽고(빈 배열 = 미공시, 배열 없음 = 미수집), sec-fiscal-history는 최근 2개 회계연도에 네 칸을 자본 칸 뒤에 붙인다. 화면은 계열이 올 때까지 판정을 세우지 않는다. verify_by: node scripts/ci-fiscal-quality-fixture.mjs; node scripts/ci-data-audit-contract-check.mjs
- [x] QA-TODAY-6071-01: v60.71 '어느 종목이 지수를 끌었나'는 원인 모델의 규칙 하나(pullCandidates: 같은 세션, 지수 방향, 5bp 이상, 상위 3)로 답한다: S&P 500은 원장 stock-move, 코스피는 korea-pull.js가 같은 규칙을 읽는다. move-attribution.js는 지웠고 장 시계 칸의 '직전 미국장 … 가장 많이 움직인 종목' 줄도 없앴다. verify_by: node scripts/ci-esm-core-unit-check.mjs
- [x] QA-TODAY-6071-02: v60.71 오늘 머리의 세션 줄 바로 아래가 원인 판정(causeBoard): 귀속된 발표·헤드라인 최대 3개, 그다음 보류·제외 한 줄(결과·이유 낱말). 발표와 반응은 그 목록의 한 행이고 오늘의 핵심에서는 빠졌다. 해설·요약으로 보류된 헤드라인은 머리에 서지 않는다(브리핑 접힘에는 남는다). verify_by: node scripts/ci-esm-core-unit-check.mjs (scripts/unit-cases/day-cause.mjs)
- [x] QA-TODAY-6071-03: v60.71 지수 기여(%p, 부호 없음) 옆에는 그 종목·업종의 자기 등락(부호 있음)이 붙어, 내린 날의 기여가 오른 것처럼 읽히지 않는다(예: '기술 -2.7%(기여 0.9%p)'). verify_by: node scripts/ci-esm-core-unit-check.mjs (scripts/unit-cases/day-cause.mjs)
- [x] QA-VERDICT-6071-01: v60.71 자료가 아직 없는 판정(기대인플레, SOFR − IORB, 노동 둔화 단계)은 매크로 주제 머리의 칩으로 서지 않고 숫자 표의 '수집 대기' 한 줄이 된다; 세션별 돌파 기록이 없는 'FTD 뒤 주도주 돌파' 칸은 지수 카드에 서지 않는다. verify_by: node scripts/ci-esm-core-unit-check.mjs
- [x] QA-VERDICT-6071-02: v60.71 화면의 규칙 판정이 같은 함수에서 AI 묶음으로 간다: 매크로 주제 판정(매크로 화면 글, 채팅 시나리오 문맥), 지수 카드 판정 칸과 꼬리표(기술적 분석 글), 섹터 가격 × 추정 칸(테마 글), 현금 사슬 줄(채팅 fundamentals 도구). verify_by: node scripts/ci-esm-core-unit-check.mjs; node scripts/ci-screen-reading-check.mjs; node scripts/ci-ai-evidence-contract-check.mjs
- [x] QA-VERDICT-6071-03: P2777 30주 단계는 끝난 주의 종가만 읽는다(진행 중인 주는 금요일 일봉이 들어온 뒤 포함). verify_by: node scripts/ci-esm-core-unit-check.mjs
- [x] QA-VERDICT-6071-04: v60.71 재구성한 화면의 판정이 같은 함수에서 AI 묶음으로 간다: 매크로 주제 줄은 화면 머리의 요인 판정(성장·물가·금리·통화정책·신용·변동성·유가와 달러)으로 열고, 금리와 환율·채팅 문맥의 자산 간 관계는 이름 붙은 네 유형을 함께 읽으며(실질금리·이익 수정 입력 전달), 테마 글은 테마 근거 줄을, 기술적 분석 글은 반등 단계의 기저율 줄(표본 수·기간 포함)을, 시장 상태 글은 오늘 머리의 원인 판정(발표·헤드라인)을 받는다. verify_by: node scripts/ci-esm-core-unit-check.mjs; node scripts/ci-screen-reading-check.mjs

## v60.70 문장을 상태어로, 해설 제목 보류 (2026-11-29)

- [x] QA-SW-6070-01: v60.70 자산 간 관계는 문장이 아니라 판정으로 나온다: 어긋난 관계 일곱 가지, 반도체 주도, 장기채 완충이 각각 id·고정 상태어·읽은 다리(수치와 기간)를 갖는다. 어긋난 곳이 없으면 확인한 자산과 같은 기간 기록이 없는 자산을 한 줄로 적는다. 화면(금리와 환율 자산군)과 AI 문맥 세 곳(채팅, 시장 읽기 생산기, 화면 읽기)이 같은 줄을 쓴다. verify_by: node scripts/ci-scenario-guidance-fixture.mjs; node scripts/ci-esm-core-unit-check.mjs (scripts/unit-cases/cross-asset.mjs); node scripts/ci-pipeline-semantics-check.mjs --only market
- [x] QA-SW-6070-02: v60.70 질문형·해설형·장중 점검·매수 목록 제목은 하루 원인 판정에서 보류(해설·요약)되어 촉매 줄에 오르지 않는다. 사실 보도와 Markets Wrap은 귀속으로 남는다. 판단은 src/domain/news/headline-form.js 한 곳이고 뉴스 순위 점수는 바뀌지 않는다. verify_by: node scripts/ci-esm-core-unit-check.mjs (scripts/unit-cases/day-cause.mjs); node scripts/ci-day-cause-check.mjs; node scripts/ci-news-ranking-check.mjs
- [x] QA-SW-6070-03: v60.70 매크로 주제별 장을 다시 그릴 때 포커스가 섹션 안에 있었으면 선택된 탭으로 스크롤 없이 돌려주고, 밖에 있었으면 건드리지 않는다. verify_by: node scripts/ci-esm-core-unit-check.mjs (scripts/unit-cases/macro-chapters.mjs)
- [x] QA-MWG-6070-01: v60.70 data-on-enter 입력(AI 채팅, 관심종목 티커·메모, PIN)은 한글 조합 중 Enter(isComposing 또는 keyCode 229)에서 전송하지 않는다. 실화면: 조합 중 Enter 0회 호출, 일반 Enter 1회 호출. verify_by: 실화면 확인(#ai-panel-inp에 isComposing Enter와 일반 Enter를 보내 호출 수를 센다); node scripts/ci-contrast-focus-browser-check.mjs
- [x] QA-MWG-6070-02: v60.70 모션 감소 설정에서 반복 표시(채팅 점·커서·캐럿, 스피너)는 멈춰 선다. 입력란의 키보드 포커스는 전체 대비 윤곽선을 유지한다(옅은 후광만 남지 않는다). verify_by: node scripts/ci-design-token-ratchet-check.mjs; node scripts/ci-contrast-focus-browser-check.mjs
- [x] QA-HOR-6070-01: v60.70 테마 화면의 스크리너 링크는 테마 id·시장·이름을 넘기고, 스크리너는 그 시장에서 테마 구성 종목만 보여 주며 '테마 <이름> N종목' 칩으로 범위를 지울 수 있다. 시장을 바꾸거나 전체 초기화하면 범위가 풀린다. verify_by: node scripts/ci-screener-market-fixture.mjs; node scripts/ci-scenario-guidance-fixture.mjs
- [x] QA-HOR-6070-02: v60.70 상장 시장을 바꿔 비교에 담은 종목이 비워지면 그 사실과 종목 수를 알린다. verify_by: node scripts/ci-screener-market-fixture.mjs
- [x] QA-HOR-6070-03: v60.70 리서치 메모는 다른 탭이 저장한 메모를 덮어쓰지 않고, 다른 탭이 지운 메모를 되살리지 않는다. verify_by: node scripts/ci-reference-adoption-contract-check.mjs
- [x] QA-HOR-6070-04: v60.70 AI 대화 저장을 켤 때 동의 기록이나 첫 저장이 실패하면 실패 문구를 보이고, 동의 문구는 예전 대화의 관련 질문·답 앞부분(최대 3개)도 전송됨을 밝힌다. verify_by: 실화면 확인(localStorage.setItem을 막고 저장 켜기)
- [x] QA-HOR-6070-05: v60.70 관심종목 별표는 두 개 이상 목록에 들었거나 메모가 있는 종목을 지우지 않고 어디에 들어 있는지 알린다. verify_by: node scripts/ci-esm-core-unit-check.mjs
- [x] QA-HOR-6070-06: v60.70 입출금이 없다고 밝힌 계좌 원장도 기간 수익률을 계산하고, 평가액 추세는 지수와 기준일이 다른 보유 종목을 빼고 그 이름과 날짜를 적는다. verify_by: node scripts/ci-esm-core-unit-check.mjs; node scripts/ci-portfolio-native-chart-check.mjs
- [x] QA-HOR-6070-07: v60.70 AI 대화의 장 시작 맥락과 화면의 장 시작 읽기는 장 마감 뒤 실적 발표 종목의 정규장 등락과 한국 수급을 같은 선택자에서 읽는다. verify_by: node scripts/ci-esm-core-unit-check.mjs
- [x] QA-HOR-6070-08: v60.70 뉴스 속보 목록은 고른 필터를 따르고, 차트 비교는 한도를 넘는 종목을 받지 않고 이유를 말하며, 빈 계좌의 포트폴리오 머리 숫자는 0이 아니라 빈 표시다. verify_by: node scripts/ci-esm-core-unit-check.mjs; 실화면 확인(#news 한국 필터, 빈 계좌 #portfolio)
- [x] QA-HOR-6070-09: v60.70 용어 사전·단축키 창은 뒤로 가기로 닫힐 때 이전 화면으로 초점을 되돌리지 않고, 휴대폰 메뉴는 닫힐 때 연 단추로 초점이 돌아가며, 대가 검색은 카드만 좁힌다. verify_by: node scripts/ci-esm-core-unit-check.mjs; node scripts/ci-masters-contract-check.mjs
- [x] QA-HOR-6070-10: v60.70 용어 사전의 화면 링크는 선언한 이름과 정확히 같을 때만 붙고(낱말 일부 일치 없음), 화면 이름을 든 정의는 그 화면으로 이어지며, 첫 문장은 한국어 설명으로 시작한다. HY 스프레드 정의의 상태 구간은 신용 규칙에서 만든 문장과 같다. verify_by: node scripts/ci-glossary-vocabulary-check.mjs
- [x] QA-HOR-6070-11: v60.70 스크리너 문장 조건과 포트폴리오 입력은 한글 조합 중 Enter에서 실행하지 않는다. verify_by: 실화면 확인(#scr-custom 입력과 포트폴리오 종목 입력에 조합 중 Enter를 보내 실행되지 않는지 본다)

## v60.69 X 북마크 전수 재독 반영 (2026-11-28)

- [x] QA-XBM-6069-01: v60.69 하루 원인 판정: 발표는 2년·10년 금리가 서프라이즈 방향으로 움직인 날에만 귀속, 반대면 보류하고 지수를 끈 업종을 다른 후보로 싣는다. 같은 변수가 한 방향 움직임에 양쪽으로 인용되면 제외, 발언·미확인 보도는 보류. verify_by: node scripts/ci-esm-core-unit-check.mjs (scripts/unit-cases/day-cause.mjs); node scripts/ci-market-story-check.mjs
- [x] QA-XBM-6069-02: v60.69 매크로 주제별 장의 판정 줄: 자금 배관(SOFR−IORB·역레포·TGA·준비금), 고용 둔화 단계와 실업률 분자·분모, 기대인플레 고정 여부. 계열이 없으면 '확인 불가'로 두고 이웃 값을 빌리지 않는다. verify_by: node scripts/ci-esm-core-unit-check.mjs (scripts/unit-cases/macro-chapters.mjs, cross-asset.mjs); node scripts/ci-codex-structure-regression-fixture.mjs; node scripts/ci-scenario-guidance-fixture.mjs
- [x] QA-XBM-6069-03: v60.69 변동성 상태 한 곳: 기간 구조, 전일 VIX가 뜻한 하루 범위 대비 등락, 저점 재시험의 VIX 확인·비확인을 종가로 판정하고 투자 심리·시장 상태·오늘이 같은 값을 읽는다. 급등락 종목 비율과 고점 대비 하락 종목은 S&P 500 구성 종목을 분모로 센다. verify_by: node scripts/ci-esm-core-unit-check.mjs (scripts/unit-cases/volatility-breadth.mjs); node scripts/ci-market-reading-defects-check.mjs
- [x] QA-XBM-6069-04: v60.69 기술적 분석 지수 카드: 경계선 돌파 시도·수용·실패, 지수 다섯 개의 직전 스윙 고점·저점 상호 확인, 내려가는 10일선 아래 거래량 줄어든 급등은 과매도 반등. verify_by: node scripts/ci-esm-core-unit-check.mjs (scripts/unit-cases/technical.mjs)
- [x] QA-XBM-6069-05: v60.69 테마 근거 탭(섹터별 이동평균 위 비율·52주 고저 근처·추정 순수정·가격×추정)과 AI 공급망 카드(가격·주문·자금 세 열, 층별 표), 요약 탭의 주도 테마 대 나머지 하락 비교는 그대로 맨 앞. verify_by: node scripts/ci-esm-core-unit-check.mjs (scripts/unit-cases/sector-evidence.mjs, ai-chain.mjs); node scripts/ci-architecture-contract-check.mjs; node scripts/ci-theme-screener-review-check.mjs
- [x] QA-XBM-6069-06: v60.69 재무 공시 현금 사슬(영업현금→설비투자→잉여현금 다리, 주식 수 희석, 런웨이)과 포트폴리오 보유 종목 상태(추세·근거 유지·분할 계획). 종목 화면 '이 조건으로 매수 기록 시작'은 포트폴리오 매매 기록 메모를 채운다. verify_by: node scripts/ci-esm-core-unit-check.mjs (scripts/unit-cases/company-cash.mjs, portfolio-plan.mjs); node scripts/ci-fiscal-quality-fixture.mjs; node scripts/ci-section-visual-contract.mjs; node scripts/ci-pipeline-semantics-check.mjs --only portfolio

## v60.68 v60.68 마감 반영 점검 (2026-11-28)

- [x] QA-CLOSE-6068-01: v60.68 조기 마감일 최신 일봉의 종가가 비어 오면 같은 세션 정규장 마지막 가격으로 채우고, 다른 세션의 시세로는 채우지 않는다. 기술적 분석과 종목 화면 일봉이 최신 종가 날짜를 쓴다. verify_by: node scripts/ci-esm-core-unit-check.mjs
- [x] QA-CLOSE-6068-02: v60.68 미국 지수 전일 대비는 거래소 달력의 직전 세션 종가 기록을 기준으로 한다(휴장일을 건너도). 오늘 화면 VIX 타일과 브리핑·원장의 등락이 같다. verify_by: node scripts/ci-esm-core-unit-check.mjs
- [x] QA-CLOSE-6068-03: v60.68 6개월 최저 종가는 최신 세션 직전까지를 본다. 묶음 문장에서 다른 날 관측된 구성원은 날짜를 달고, 5거래일 흐름 그림은 변화의 출발 종가부터 그린다. 하이일드 5거래일 변화는 미국 세션만 센다. verify_by: node scripts/ci-esm-core-unit-check.mjs
- [x] QA-CLOSE-6068-04: v60.68 원장이 주요 이상으로 매긴 지수 움직임이 있는 날, 제목에 그 지수를 쓴 보도는 중요 뉴스 순위에서 주도 종목 보도와 같은 무게를 받는다. 인용한 기사 제목 줄은 source-headline으로 표시돼 문구 검사가 사이트 문구로 읽지 않는다. verify_by: node scripts/ci-esm-core-unit-check.mjs

## v60.67 v60.67 뉴스 같은 사건 판정 측정 (2026-11-27)

- [x] QA-NEWS-EVAL-6067-01: v60.67 같은 사건 판정을 발행 이력의 제목 쌍 334개(11/18~11/27 196개, 11/08~11/17 138개, 한 사람이 표시)로 잰다. '다른 매체' 판정은 긴 제목의 고유 단어 절반과 네 번째 공유 단어 또는 글자쌍 0.41, 반대 방향 제외: 정밀도 97%·83%(이전 75%·62%). 자리 판정(세 단어)은 정밀도 약 55%로 그대로 두고 자산군이 다른 제목만 제외한다. 표본이 다른 주간으로 늘면 다시 잰다. verify_by: node scripts/ci-news-ranking-check.mjs

## v60.66 X 북마크 재검토: 기준일·분모 정합 (2026-11-27)

- [x] QA-XBM-6066-01: v60.66 채팅의 시장 조사 문맥은 화면과 같은 기준 종가를 확인한다: 이전 종가의 조사는 '이전 세션의 시장 조사'로 넘기고 오늘 화면의 글이라고 하지 않는다. verify_by: node scripts/ci-market-investigation-check.mjs
- [x] QA-XBM-6066-02: v60.66 추세 템플릿 보드는 한 세션의 것이다: 이전 종가에서 이월된 행은 집계·후보에서 빠지고 carried로 센다. 차트의 템플릿 상대강도 조건은 기준 지수가 한 세션 늦으면 확인 불가다(스크리너와 같음). verify_by: node scripts/ci-esm-core-unit-check.mjs
- [x] QA-XBM-6066-03: v60.66 판단 틀: 갱신 실패로 남은 SOFR는 현금 비교에 쓰지 않고, 현금 줄은 금리와 관측일만 적는다('오늘' 없음). 평소 비율 없는 하락 기록은 건수만 적는다. verify_by: node scripts/ci-decision-frame-check.mjs
- [x] QA-XBM-6066-04: v60.66 공동 최고 종가는 새 고점으로 읽고, 다음 일정의 주도주 실적 줄은 주간 일정이 이미 보인 이름만 뺀다(AMD가 보이면 MU는 남는다). verify_by: node scripts/ci-esm-core-unit-check.mjs
- [x] QA-XBM-6066-05: v60.66 자산 관계 문장은 가격만으로 자금 이동을 말하지 않고, 조사 값 읽기는 https 출처 없는 행을 건너뛴다(옆의 정상 행은 남음). verify_by: node scripts/ci-scenario-guidance-fixture.mjs; node scripts/ci-research-reference-check.mjs
- [x] QA-XBM-6066-06: v60.66 AI 자금 조달 사슬의 현금 고리는 설비투자 ÷ 영업현금흐름 비율 옆에 영업현금흐름의 1년 전 대비 증가율을 적는다(이미 발행되는 합계에서 계산). 투자 고리의 설비투자 증가율과 나란히 읽힌다. 로컬 실데이터 화면: 설비투자 +93.5%, 영업현금흐름 +29.6%, 비율 95.5%(1년 전 64.0%). verify_by: node scripts/ci-research-reference-check.mjs

## v60.65 v60.65 뉴스 남은 약점 (2026-11-27)

- [x] QA-NEWS-WEAK-6065-01: v60.65 중앙은행 결정과 성장 전망은 매크로, 은행·보험 기사는 금융으로 분류된다(은행이 전망의 발신자일 때는 아님). 'outlook'·'to upgrade'만으로 실적·애널리스트가 되지 않는다. 은행 검색 피드는 제목으로 분류하는 일반 피드다. verify_by: node scripts/ci-news-ranking-check.mjs
- [x] QA-NEWS-WEAK-6065-02: v60.65 한 주제(유가·금·관세 등)는 묶음 전체에서 8건, 미국 밖 중앙은행(ECB·일본은행)은 4건까지다. 한국 차선은 자기 상한만 쓴다. 개인 재테크 칼럼·금리 표·사설·인터뷰는 기사가 아니고, 물음표가 든 제목은 감점, 중개사 홍보 데스크는 저품질 원천이다. verify_by: node scripts/ci-news-ranking-check.mjs
- [x] QA-NEWS-WEAK-6065-03: v60.65 연합뉴스 시장 피드와 조선비즈 증권 피드를 100건 이상 읽어, 저녁에도 닫힌 08:00 주기의 한국 기사가 후보에 남는다. push 뒤 첫 실행에서 한국 차선 채움과 두 피드의 kept를 확인한다. verify_by: node scripts/ci-news-ranking-check.mjs; node scripts/ci-data-pipeline-contract-check.mjs (확인 2026-12-06: 발행 data.json 뉴스에 연합·조선 기사 8건)
- [x] QA-NEWS-WEAK-6065-04: v60.65 제목이 가격 자산(금·유가·금리·환율·지수)의 움직임을 전하면 뉴스 카드가 그 자산의 원장 움직임을 잇는다: 원장이 값을 매긴 세션의 기사만, 방향이 어긋나면 잇지 않고, 보합(±0.05 미만)과 거래소 표기는 제외. 세션이 다른 두 움직임은 각각 날짜를 단다. verify_by: node scripts/ci-day-cause-check.mjs; node scripts/ci-news-ranking-check.mjs
- [x] QA-NEWS-WEAK-6065-05: v60.65 08:00 이후 장중 속보 칸은 30건이다(매체당 최대 5건, 주제 상한 유지). 화면 적재기는 건수를 따로 자르지 않고, 피드 제목의 숫자 문자 참조(&#x2019; 등)는 풀어서 싣는다. push 뒤 저녁 실행에서 속보 건수와 시장 해설 응답을 확인한다. 닫음 2026-12-06: newsIntradayCount 30/30 on every weekday sample 12-03..12-05, max 5 per publisher, 0 numeric entities in data.json; ci-news-ranking-check + ci-data-pipeline-contract-check OK. verify_by: node scripts/ci-news-ranking-check.mjs; node scripts/ci-data-pipeline-contract-check.mjs
- [x] QA-NEWS-WEAK-6065-06: v60.65 같은 사건을 보도한 다른 매체는 그 사건의 자리를 가진 행의 also에 남는다(매체당 한 건, 최대 5건, 낮은 등급 매체 제외, 같은 인물의 다른 기사처럼 느슨한 일치는 붙이지 않음). 이월 행은 also의 매체를 다시 후보로 올린다. 카드는 '다른 매체 N곳도 보도' 접힘으로 각 매체 제목을 원문 링크로 보인다. push 뒤 첫 실행에서 묶인 건수와 잘못 묶인 사례를 확인한다. verify_by: node scripts/ci-news-ranking-check.mjs (확인 2026-12-06: 발행 뉴스 5건이 also를 가짐)
- [ ] QA-NEWS-WEAK-6065-07: v60.65 뉴스 화면 AI 읽기: 닫힌 24시간 묶음의 주제 상위 네 묶음 제목 세 건씩과 시장 원장의 가격 움직임 여덟 건이 사실 묶음이고, 컷 날짜가 기준일이다. 한 컷은 한 번만 읽는다(같은 컷의 뒤 실행은 호출 없이 유지). 화면은 검증된 읽기가 지금 컷의 것일 때만 '08:00까지 24시간 보도 기준'으로 보이고, 아니면 자리를 비운다. push 뒤 첫 실행의 글과 검증 결과를 확인한다. verify_by: node scripts/ci-screen-reading-check.mjs

## v60.64 v60.64 뉴스 차선 리뷰 반영 (2026-11-27)

- [x] QA-NEWS-REVIEW-6064-01: v60.64 차선은 좌석과 상한만 따로 갖고, 후보는 전체 점수순 한 번으로 앉힌다: 같은 사건을 두 차선의 매체가 썼으면 점수 높은 쪽이 남는다. 급등락 종목은 회사마다 한 건이고, 차선 집계(newsLaneHealth)는 실제로 떨어진 후보만 사유별로 센다. verify_by: node scripts/ci-news-ranking-check.mjs
- [x] QA-NEWS-REVIEW-6064-02: v60.64 영어 제목 둘이 구체적인 낱말 세 개를 공유하면 같은 사건이다(시장 공통 낱말 제외, 한국어 제목 제외). ECB 총재 지명 두 통신사 기사는 한 사건, ECB와 일본은행의 금리 기사는 두 사건. verify_by: node scripts/ci-news-ranking-check.mjs; node scripts/ci-codex-structure-regression-fixture.mjs
- [x] QA-NEWS-REVIEW-6064-03: v60.64 08:00 이후 장중 속보도 제목의 주제로 분류되고 피드 이름을 지닌다. 뉴스 화면 상한(200)은 발행 좌석과 장중 자리 합보다 크고, 주제 칩·이름표·채팅 뉴스 맥락이 은행·금융을 안다. verify_by: node scripts/ci-news-ranking-check.mjs
- [ ] QA-NEWS-REVIEW-6064-04: v60.64 제목 번역은 한 실행에서 무료 모델에 30건씩 여러 번 물어 150건까지 옮긴다(유료 모델은 첫 요청에만). push 뒤 08:00 KST 직후 실행에서 번역 대기 건수와 Workers AI 응답을 확인한다. verify_by: node scripts/ci-headline-translation-check.mjs; node scripts/ci-data-pipeline-contract-check.mjs

## v60.63 v60.63 뉴스 통신사 주제 검색 (2026-11-27)

- [x] QA-NEWS-WIRES-6063-01: v60.63 통신사·주요 매체만 묻는 주제별 검색 일곱 개(반도체·AI, 기업, 에너지·원자재, 은행, 신용·채권, 경제·정책, 크립토)와 WSJ 시장 피드가 있다. 모두 일반 피드(topic macro, 1등급)이고 검색 결과 100건을 끝까지 읽는다. verify_by: node scripts/ci-news-ranking-check.mjs
- [x] QA-NEWS-WIRES-6063-02: v60.63 일반 피드에서 온 기사는 제목의 대표 주제(점수 규칙이 매긴 첫 주제)로 분류된다: OPEC 기사는 지정학·에너지, 엔비디아 기사는 반도체, 비트코인 기사는 크립토. 주제 피드·한국 기사·급등락 종목 기사는 피드 주제를 지킨다. 'Opinion |', 'Roundup: Market Talk', 'Prediction:', 'Final Trade:' 제목은 기사로 치지 않는다. verify_by: node scripts/ci-news-ranking-check.mjs
- [x] QA-NEWS-WIRES-6063-03: v60.63 차선 좌석은 매크로 36, 에너지·지정학 20, 해외 증시 10으로 합계 168석. 11/27 실측 발행 133건(통신사·주요 매체 97건). 로컬 화면에 새 묶음을 넣어 기사 128건과 주제 칩 분포 확인. push 뒤 첫 refresh-data 실행에서 발행 건수, 실행 시간, 제목 번역이 무료 한도 안인지 확인한다. 닫음 2026-12-06: newsCount 151 on 12-05T22:21Z, 105 on 12-06T08:10Z; elapsedMs ~20s; workers-ai requests <=3 per run; ci-news-ranking-check + codex-structure fixture OK. verify_by: node scripts/ci-news-ranking-check.mjs; node scripts/ci-codex-structure-regression-fixture.mjs

## v60.62 v60.62 뉴스 차선(주제별 좌석) (2026-11-27)

- [x] QA-NEWS-LANES-6062-01: v60.62 08:00 뉴스 묶음은 차선 표(NEWS_LANES, 10개 차선 152석)로 고른다. 모든 피드가 차선 하나에서 경쟁하고, 통신사·주요 매체는 차선마다 좌석의 4분의 1까지, 그 밖의 매체는 묶음 전체에서 3석, 3등급은 차선 좌석의 30%까지다. 빈 좌석은 다른 차선으로 넘기지 않고, 발행 행은 차선(lane)을 적는다. verify_by: node scripts/ci-news-ranking-check.mjs; node scripts/ci-codex-structure-regression-fixture.mjs
- [x] QA-NEWS-LANES-6062-02: v60.62 기업 실적·실적 반응·은행/금융 피드가 있고 각자 차선에 속한다. 화면 주제 칩 '업종'과 주제 이름표가 financials(은행·금융)를 안다. 로컬 화면에 새 묶음을 넣어 기사 80건·주제 칩 분포를 확인. verify_by: node scripts/ci-news-ranking-check.mjs
- [x] QA-NEWS-LANES-6062-03: v60.62 수집 실행마다 차선별 후보 수·채운 좌석·탈락 사유 집계(newsLaneHealth)가 실행 메타에 남는다. push 뒤 첫 refresh-data 실행에서 발행 건수와 차선별 집계를 확인한다. verify_by: node scripts/ci-news-ranking-check.mjs (확인 2026-12-06: data.json meta.newsLaneHealth 발행됨)

## v60.61 v60.61 뉴스 사실 줄 (2026-11-27)

- [x] QA-NEWS-FACT-6061-01: v60.61 통화 낱말(Dollar)만 있는 제목에는 Dollar Tree 실적 줄이 붙지 않고, 전체 이름이 있는 실적 제목에는 붙는다(P2771). verify_by: node scripts/ci-esm-core-unit-check.mjs
- [x] QA-NEWS-FACT-6061-02: v60.61 원장이 잇지 않은 기사라도 카드가 발행사를 정확히 하나로 잡았으면 그 종목의 움직임을 잇는다. 발행사가 둘이거나 움직임이 없으면 줄이 없고, 원장 연결이 있으면 그것이 먼저다. 주제(topic) 연결은 계속 잇지 않는다. verify_by: node scripts/ci-day-cause-check.mjs
- [x] QA-NEWS-FACT-6061-03: v60.61 '관련 움직임' 줄은 움직임들이 한 거래일이면 그 날짜(11/25)를 낱말 앞에 적는다. verify_by: node scripts/ci-news-ranking-check.mjs
- [x] QA-RESEARCH-6061-01: v60.61 research-reference.json 25행(연준 금융안정보고서 2026년 11월호 Box 2.2의 첨단 연산 인프라 관련 부채 발행 6,800억 달러 포함)이 스키마·기준일 규칙을 통과한다. verify_by: node scripts/ci-research-reference-check.mjs
- [x] QA-VIEWS-6061-01: v60.61 보기 전환 줄(.page-views)은 375px와 데스크톱에서 스크롤 중 상단 막대 바로 아래에 붙고, 화면 폭 전체의 불투명 띠 아래로 본문이 지나간다(줄 옆·위로 글이 비치지 않는다). 매크로·테마에서 화면으로 확인. verify_by: node scripts/ci-screen-rereview-browser-check.mjs
- [x] QA-FOLDS-6061-01: v60.61 매크로(수십 년 속 위치, 조사 출처, 이익 전망 원자료)와 테마 AI 공급망·재무 공시의 접힘은 자료 도착으로 다시 그려져도 열어 둔 상태를 유지한다(keepOpenFolds 한 곳). 검사는 다시 그린 뒤 열려 있던 접힘만 열려 있는지 본다(매크로 지표 묶음은 원래 한 번에 하나만 열린다). verify_by: node scripts/ci-fold-kind-check.mjs
- [x] QA-PORTFOLIO-6061-01: v60.61 포트폴리오로 바로 들어와 예시 미리 보기를 열어도 장 원장을 불러와 보유 종목 행 아래 '움직인 이유'가 그려지고, 휴대폰에서는 그 종목 카드의 마지막 줄로 카드 폭 전체에 붙는다. 로컬 화면 확인(NVDA). verify_by: node scripts/ci-screen-rereview-browser-check.mjs

## v60.60 v60.60 AI 채팅 — 자금 조달 사슬·조사 자료·추세 템플릿 (2026-11-26)

- [x] QA-CHAT-FUND-01: v60.60 채팅 macro 도구의 ai-funding 주제가 사슬의 조사 자료 줄과 사슬 밖 조사 자료(펀드 자금)를 줄마다 기준일과 함께 돌려주고, 기한이 지난 조사 줄은 빼며, 날짜 있는 줄이 없으면 실패로 답한다. verify_by: node scripts/ci-ai-intelligence-contract-check.mjs
- [x] QA-CHAT-FUND-02: v60.60 채팅 스크리너 결과가 추세 템플릿 조건이 모두 확인된 종목에만 충족 수·단계·못 미친 조건을 붙인다. verify_by: node scripts/ci-chat-screen-tool-check.mjs
- [x] QA-CHAT-FUND-03: v60.60 실제 데이터 화면에서 채팅 도구를 직접 실행해 오라클·코어위브 CDS, 펀드 자금 줄과 기준일이 나오는지 확인하고, 테마 화면의 AI 자금 조달 사슬이 그대로 그려지는지 본다. verify_by: 브라우저에서 직접 확인

## v60.59 AI 자금 조달 사슬(투자 → 현금 → 조달 → 신용 가격 → 대출 여건 → 장비 가격 → 금리·유동성) (2026-11-26)

- [x] QA-AI-FUNDING-01: v60.59 테마와 섹터 AI 공급망 흐름의 설비투자 문장 아래 'AI 자금 조달 사슬'이 번호 붙은 일곱 고리를 가는 연결선 하나로 세로로 잇는다(휴대폰도 같은 세로 목록). 고리마다 제목, 상태어 꼬리표, 숫자 행 1~3개(값 · 변화 · 날짜, 조사 행은 '조사' 표시), 확인된 자료가 없는 고리는 '확인된 자료 없음'. 접힘은 원자료 표·계산 방법·데이터 출처뿐이고, 이 화면에서 조사 행(메모리·개별 기업 신용)은 사슬에만 한 번 나온다. verify_by: node scripts/ci-research-reference-check.mjs; node scripts/ci-fold-kind-check.mjs
- [x] QA-AI-FUNDING-02: v60.59 고리 상태어(부담 커짐 · 변화 없음 · 완화 · 엇갈림)는 자동 행으로만 정한다: ① 설비투자 4분기 합계 1년 전 대비 ±10%, ② 설비투자 ÷ 영업현금흐름 1년 전 대비 ±5%p, ④ 하이일드 스프레드 20거래일 ±25bp(신용 축 선), ⑦ 10년 국채 20거래일 ±10bp와 순유동성 4주 ±1,000억 달러. 조사 행만 있는 고리(조달·대출 여건·장비 가격)는 상태어가 없고, 사슬 한 줄은 '자동 집계 고리 N개 중 M개 부담 커짐'만 말한다. verify_by: node scripts/ci-research-reference-check.mjs
- [x] QA-AI-FUNDING-03: v60.59 코어위브(CRWV, CIK 1769628)는 현금흐름 생산자의 neocloud 발행사로, 빅테크 5개사 합계에 들지 않고 현금 고리에 따로 한 행으로 선다(공개 파일에 들어온 뒤부터). verify_by: node scripts/ci-research-reference-check.mjs; node scripts/ci-event-briefs-check.mjs
- [x] QA-AI-FUNDING-04: v60.59 범위는 부호와 단위를 한 번만 쓴다(+8~13%, -0~5%, 7.00~8.65%), 자금 흐름(usdBn)은 부호가 붙고(+592억 달러) 발행 금액(amountUsdBn)은 붙지 않는다 — claim 층(figureRangeText, usdChange 단위)에서 만들고 문장 검사기도 범위를 claim이 실은 값으로 센다. verify_by: node scripts/ci-research-reference-check.mjs
- [x] QA-AI-FUNDING-05: v60.59 매크로 신용 챕터의 금리(수익률) 칸은 macro-history hyYield·cccYield·igYield에서 채우고 시리즈가 공개되기 전에는 비어 있다. 신용 챕터와 AI 과잉투자 시나리오 근거는 사슬의 판정 한 줄과 테마와 섹터로 가는 버튼 하나만 둔다. verify_by: node scripts/ci-research-reference-check.mjs
- [x] QA-AI-FUNDING-06: v60.59 AI 시장 읽기 입력(market-narrative.mjs)은 사슬 사실 줄(고리·종류·기준일)과 사슬이 싣지 않는 조사 묶음(자금 흐름)을 세션 일정 줄 곁에 받고, 검증기 맥락에도 같은 줄이 들어간다. 같은 조사 행은 두 번 들어가지 않는다. verify_by: node scripts/ci-research-reference-check.mjs
- [ ] QA-AI-FUNDING-07: v60.59 실제 데이터 화면(테마와 섹터, 매크로 신용 챕터, 시장 상태 AI 과잉투자 시나리오)을 휴대폰·데스크톱, 아이보리·다크로 처음 온 사용자처럼 읽고 사슬이 먼저 읽히는지, 연결선·번호·상태어 대비를 확인한다. verify_by: manual browser review
- [x] QA-BRIEF-RPT-01: v60.59 브리핑은 모든 화면 폭에서 최대 720px 가운데 한 단이고, 위에서부터 머리줄(기준 종가 · 미국 장 상태 · 휴장·조기 마감 안내) → S&P 500 기준 세션 등락(없으면 머리 수치 자체가 없음, 0을 쓰지 않음)과 상태어 · 나스닥 100 · 반도체(SOX) · 미 10년(bp) → 표제(시장 이야기 lede, 주장 낱말 강조) → 해설 한 문단 → 세 줄 → 구획들 순이다. verify_by: node scripts/ci-day-cause-check.mjs
- [x] QA-BRIEF-RPT-02: v60.59 AI 해설이 보이면 규칙 해설은 숨고, 막히거나 없으면 규칙 해설이 같은 자리에 선다(둘이 겹쳐 서지 않음). verify_by: node scripts/ci-day-cause-check.mjs
- [x] QA-BRIEF-RPT-03: v60.59 이번 주는 기준 세션이 든 주의 월~금 한 줄씩: 지난 세션은 S&P 500 등락 막대(공통 축)와 그날 종가로 만든 세션 읽기(지수 등락과 모양 문장), 그날 일일 장부의 핵심·주요 종목일 때만 실적 첫 반응, 휴장일은 휴일 이름, 기준 세션 뒤의 날은 그날 미국 날짜 일정만. 7일 띠는 이 주 다음 날부터. verify_by: node scripts/ci-day-cause-check.mjs
- [x] QA-BRIEF-RPT-04: v60.59 세부 수치 8개(미 10년 · 달러지수 · WTI · 금 · VIX · 하이일드 스프레드 · 원/달러 · 비트코인)는 2열, 값이 없으면 '—'와 '값 없음', 기준 세션과 날짜가 다르면 그 날짜를 붙인다. 휴대폰 340px에서도 2열. 고정 상태어가 있는 값(VIX 구간, 하이일드·달러의 교차 시장 판정어, 미 10년 세션 낱말)은 그 낱말 뒤에 변화를 쓴다. verify_by: node scripts/ci-day-cause-check.mjs
- [ ] QA-BRIEF-RPT-05: v60.59 실제 데이터 화면에서 휴대폰·아이패드·데스크톱, 아이보리·다크 테마로 보고서를 처음 온 사용자처럼 읽고, 세리프 머리 수치·표제·구획 제목, 강조색 대비, 타임라인 왼쪽 칸, 5거래일 선 아래 금리 줄 정렬을 확인한다. verify_by: manual browser review
- [x] QA-BRIEF-RPT-06: v60.59 5거래일 흐름은 세션마다 같은 간격(서수 축)이라 각 점이 아래 금리 줄의 칸 위에 서고 축 날짜는 없다. 섹터와 자산은 섹터·자산마다 0선 주위 눈금 하나, 가장 약한·강한 것의 이름과 등락을 단다. 조용한 세션(나스닥 100 ±1% 미만)에는 일일 장부의 첫 이야기가 '주도한 것' 줄이 된다. verify_by: node scripts/ci-day-cause-check.mjs
- [x] QA-CARRYOVER-01: v60.59 포트폴리오: 보유 종목이 원장(market-day.json)의 기준 세션 종목 움직임에 있고 그 움직임에 대한 보도가 있으면(종목 머리와 같은 규칙, move-news.js) 행 아래 '움직인 이유' 한 줄(날짜·등락·보도 시각·제목). 보도가 없거나 보유 종목이 없으면 그리지 않고, 보유 내역은 어디에도 기록·저장되지 않는다. verify_by: node scripts/ci-day-cause-check.mjs
- [x] QA-CARRYOVER-02: v60.59 종목 재무 한눈에: company-aliases가 이름으로 잇는 대만 회사(TSM→TSMC, ASX→ASE)는 tw-monthly-revenue.json의 최신 월·매출(억 대만달러)·전월 대비·1년 전 대비를 한 줄로, 없는 값은 빼고 쓴다. 이름이 이어지지 않는 종목은 줄이 없다. verify_by: node scripts/ci-tw-monthly-revenue-fixture.mjs
- [x] QA-CARRYOVER-03: v60.59 blockedBy가 걸린 산출물(kr-fundamentals)은 신선도 원장에 생산된 사본(producedAt)이 없으면 요청하지 않고, 원장에 사본이 생기면 그대로 읽는다. verify_by: node scripts/ci-artifact-refresh-path-check.mjs
- [x] QA-CARRYOVER-04: v60.59 market-snapshot 시세의 전일값: 시간봉 대체 종가(previousCloseApproximate)는 전일값·등락률로 쓰지 않고, history가 기록하는 지수(코스피·코스닥·S&P 500·나스닥·나스닥100·다우·러셀2000)는 그 거래소 달력의 직전 세션 확정 종가로 채운다. 기록이 없는 지수(닛케이 등)는 비워 둔다. verify_by: node scripts/ci-market-snapshot-contract-check.mjs (확인 2026-12-06: ci-market-snapshot-contract-check의 previousCloseApproximate 사례 통과)
- [x] QA-CARRYOVER-05: v60.59 providerCrossChecks.fx.latestProviderDate는 그 값이 관측된 날(sessionDate, 없으면 관측 시각의 날짜)이고 그 값을 이어 받은 행의 날짜가 아니다. verify_by: node scripts/ci-history-field-time-contract-check.mjs (확인 2026-12-06: ci-history-field-time-contract-check의 latestProviderDate 사례 통과)
- [x] QA-CARRYOVER-06: v60.59 AI 시황·화면 읽기의 '…에 따르면'·'(CNBC)' 출처 귀속에서 발행사 이름을 빼고 'publisher-named' 경고만 남긴다. 읽기를 막지 않는다. verify_by: node scripts/ci-screen-reading-check.mjs
- [x] QA-DAY-EXPLAIN-01: v60.59 오늘·시장 상태 이야기 면의 세션 줄 바로 아래 '촉매' 줄: 원장(market-day.json)이 그 세션 움직임에 링크로 잇고 자체 등급 major 이상이며 한국어 제목이 있는 헤드라인을 원장 materiality 순으로 최대 3개, 날짜와 함께 인용한다. 해당 없으면 줄이 없다. AI 사실 줄에도 같은 줄이 '촉매(…원인 단정 아님)'로 들어간다. verify_by: node scripts/ci-market-story-check.mjs
- [x] QA-DAY-EXPLAIN-02: v60.59 엇갈림 규칙 4개(뜨거운 물가 발표+10년 -3bp 이하, S&P 500 -1% 이하+하이일드 +1bp 이하, 달러 -0.3% 이하+금 -1% 이하, WTI +2% 이상+에너지 업종 -0.5% 이하)는 두 수치가 같은 세션 날짜에 있을 때만 '엇갈림' AI 사실 줄을 낸다. 이유는 쓰지 않고 면에는 그리지 않는다. verify_by: node scripts/ci-market-story-check.mjs
- [x] QA-DAY-EXPLAIN-03: v60.59 코스피가 하루 3% 이상 움직인 세션의 한국 줄은 앞선 미국 반도체(SOX) 세션, 그날 외국인·기관 순매수, 원/달러를 한 문장에 붙이고 없는 조각은 뺀다. verify_by: node scripts/ci-market-story-check.mjs; node scripts/ci-sentence-claim-replay-check.mjs
- [x] QA-DAY-EXPLAIN-04: v60.59 시장 폭·매크로·투자 심리·금리와 환율·테마·한국·기술적 분석의 이야기 묶음은 세션 문단을 그리지 않고 화면 질문에 맞는 한 줄(화면 문장, 테마는 쏠린 곳)만, 없으면 세션 요약 한 줄과 '오늘에서 보기' 버튼을 그린다. verify_by: node scripts/ci-market-story-check.mjs
- [x] QA-DAY-EXPLAIN-05: v60.59 미국·한국 밖 현지 시장의 가격 보도(MCX 금 시세, 닛케이·항셍·유럽 지수 마감 등)는 원장에서 세계 자산 움직임과 주제 링크를 맺지 않아 그 움직임의 몫으로 등급이 오르지 않는다. verify_by: node scripts/ci-day-cause-check.mjs
- [x] QA-PROVISIONAL-READ-01: v60.59 buildCloseSeries는 includeProvisional을 주지 않으면 잠정 종가(provisional-session-close) 값을 건너뛰고, 하루 원장의 가격 사실만 includeProvisional: true로 읽는다. verify_by: node scripts/ci-history-field-time-contract-check.mjs
- [x] QA-RESEARCH-VALIDITY-01: v60.59 조사 자료의 validDays는 22~120일 정수만 통과하고, 그 행은 유효 기간 안에서 '갱신 전' 꼬리표 없이 남으며 기간이 지나면 빠진다. verify_by: node scripts/ci-research-reference-check.mjs
- [x] QA-NEWS-FEED-01: v60.59 뉴스 주요·전체 뉴스 보기의 본문(접힘 없음)에 기사 N · 사실 추출 M / N · 수치 K 타일과 지역·주제·종목·키워드 세 줄 칩이 있고, 칩마다 그 칩을 누르면 보일 기사 수(다른 줄의 선택은 유지)를 이름에 담는다. 0건 칩은 숨기되 눌린 칩은 0이어도 남는다. verify_by: node scripts/ci-news-ranking-check.mjs
- [ ] QA-NEWS-FEED-02: v60.59 칩·토글은 aria-pressed 버튼이고 줄마다 이름 붙은 group이라 화살표 키로 이동한다(src/ui/behaviors/roving.js). 누른 칩은 다시 그려도 초점을 잃지 않는다. 휴대폰(480px 미만)에서 세 줄을 넘는 칩 줄은 옆으로 넘긴다. verify_by: manual browser review
- [x] QA-NEWS-FEED-03: v60.59 카드의 사실 한 줄은 이미 추출된 사실과의 연결에서만 나온다: 같은 회사 발표 요약(event-briefs, 36시간 안, 수치 있으면 수치·없으면 보도) → 실적 달력 예상·실제 줄 → 시장 하루 원장의 종목·묶음 움직임(수치) → 다음 10거래일 안 실적 발표(일정). 연결이 없으면 줄이 없다(제목에서 만들지 않음). verify_by: node scripts/ci-news-ranking-check.mjs
- [ ] QA-NEWS-FEED-04: v60.59 재무 공시에서 넘어온 종목은 그 종목 칩을 눌린 상태로 연다. 다음 일반 방문은 넘겨받아 눌린 칩만 푼다. 매크로·시장 상태의 '뉴스, 에너지/지정학/한국' 연결은 해당 주제·지역 칩을 눌린 상태로 연다. verify_by: manual browser review
- [x] QA-NEWS-FEED-05: v60.59 서버 뉴스 묶음은 80건(3등급 매체 최대 24건)이다. 첫 수집 뒤 data.json 크기(현재 약 330KB, news 약 66KB)와 번역 상한(회당 30건) 아래 titleKo 비율을 확인한다. verify_by: node scripts/ci-news-ranking-check.mjs (대체됨 2026-12-06: 80건 묶음은 v60.63 주제 차선으로 바뀜)
- [x] QA-PROVISIONAL-01: v60.59 history.json: 방금 끝난 미국 세션 D의 17:00 ET가 지났고 D의 정산 읽기가 아직 없으면 달러지수·WTI·브렌트·금·은은 16:00 ET 시간봉 종가를 D의 잠정 종가(observationRelation·valueBasis 'provisional-session-close', sessionDate D, 관측 17:00 ET)로 기록한다. 17:00 ET 전·정산이 이미 있는 경우·주말·휴장일 자기 날짜에는 쓰지 않고, 다섯 필드 밖은 손대지 않는다. verify_by: node scripts/ci-history-field-time-contract-check.mjs
- [x] QA-PROVISIONAL-02: v60.59 잠정 종가는 첫 정산 읽기(전일 종가·일봉 백필)가 값과 관계를 함께 대체하고 잠정 값은 revisions에 남는다. 잠정 읽기는 확정 값을 고치지 않고, 다음 세션으로 이어지지 않으며, 정산이 기록된 뒤 오래된 전일 종가 읽기가 잠정 값을 되살리지 않는다(history-session 모형 H5·P1~P4, 변형 6개). verify_by: node scripts/ci-history-session-model-check.mjs
- [x] QA-PROVISIONAL-03: v60.59 시장 원장 가격 사실: 마지막 종가가 잠정이면 provisional: true, 등급은 major 아래, 브리핑 가격 이야기는 수치 옆에 '(잠정)'. verify_by: node scripts/ci-esm-core-unit-check.mjs
- [ ] QA-PROVISIONAL-04: v60.59 발행 확인: 한국 아침 refresh-data 실행 뒤 history.json 최신 미국 세션 행의 dxy·wti·brent·gold·silver가 전 세션 값이 아니라 잠정 종가이고, 정산 뒤(KST 10:30~13:00) 실행에서 previous-completed-close로 바뀐다. verify_by: node scripts/ci-history-field-time-contract-check.mjs
- [x] QA-RESEARCH-REFERENCE-01: v60.59 public-data/research-reference.json은 수기 조사 자료다: 행마다 asOf·https sourceUrl·단위와 숫자 value 또는 [lo, hi] range 중 정확히 하나를 가지고, 오늘보다 뒤 날짜는 실패한다; 빈 묶음은 통과하고 화면에 아무것도 그리지 않는다. 행은 자기 기준일로 늙어 10일을 넘으면 날짜와 '갱신 전', 21일을 넘으면 본문에서 빠지고, 기간 합계·분기 전망처럼 validDays(22~120일)를 가진 행은 그 기간 동안 꼬리표 없이 남는다. verify_by: node scripts/ci-research-reference-check.mjs
- [x] QA-RESEARCH-REFERENCE-02: v60.59 조사 자료는 '조사 자료 · 기준일 각 행' 머리와 함께 자동 자료 곁에만 놓인다: 매크로 신용 챕터(개별 기업 신용·신용 시장), 테마 AI 자금 조달 사슬(조달·신용 가격·대출 여건·장비 가격·금리 고리), 투자 심리 '자금 흐름과 포지션', 종목 개요(그 티커 행). 출처는 데이터 출처 접힘에만 있고, 점수·순위·차트 계열 모듈은 이 읽기 모델을 들이지 않는다. verify_by: node scripts/ci-research-reference-check.mjs; node scripts/ci-architecture-contract-check.mjs; node scripts/ci-fold-kind-check.mjs
- [x] QA-SETUP-01: v60.59 추세 템플릿(변형) 8개 조건은 technical/trend-template.js 한 곳에서 정의되고, 종목 차트(chart-analysis.js)와 스크리너 행(setup-board.js, 발행된 거리값)이 같은 판정을 읽는다. 발행되지 않은 입력이 있는 조건은 미충족이 아니라 확인 불가이고, 그런 행은 상태가 없다. verify_by: node scripts/ci-esm-core-unit-check.mjs
- [x] QA-SETUP-02: v60.59 셋업 사다리: 돌파 대기(템플릿 통과 + 유효 베이스 + 피벗 5% 이내 아래 + 손절폭 8% 이하) ⊂ 베이스 완성 ⊂ 템플릿 통과 ⊂ n/8, 미충족 이유 낱말, ETF 제외 미국 종목 집계, 업종별 템플릿·베이스 수(방어 업종 표시), 테마 200일선 구간 타일. 판정된 행이 없으면 집계는 0이 아니라 비어 있다. verify_by: node scripts/ci-esm-core-unit-check.mjs
- [ ] QA-SETUP-03: v60.59 producer가 pctSma150, sma200Rise21Pct, rsBenchmarkRet6m(미국 S&P 500·KOSPI·KOSDAQ, 차트와 같은 비교 지수), vcpDepths, vcpVolumeRatio를 발행하고 provider·normalizer가 통과시킨다. 다음 refresh-screener 실행 뒤 screener.json 행에 다섯 필드가 있고 시장 폭 템플릿 타일·업종 막대·후보 상태 칸이 켜지는지 확인. verify_by: node scripts/ci-esm-core-unit-check.mjs
- [x] QA-SETUP-04: v60.59 시장 폭 첫머리 '오늘의 요점'(신고가·신저가, 템플릿·베이스 수와 가장 많은 업종, 돌파 대기 수, AI 인프라 200일선 위치, 후보의 실적 D-N)은 입력이 없는 줄을 빼고 그리며 매수·매도 지시가 없다. 테마 순위 보기의 테마 200일선 타일은 8종목 이상 테마를 고를 수 있다. verify_by: node scripts/ci-esm-core-unit-check.mjs
- [x] QA-BROWSER-FIXES-6059-01: v60.59 뉴스 검색창(#news-filter-query)은 aria-label로 이름을 갖고, 조사 출처 링크(.research-ref__source-list a)는 24px 이상 터치 영역과 테마 색을 쓴다(투자 심리·매크로·테마·종목·AI 자금 고리 접힘). verify_by: node scripts/ci-viewport-matrix-check.mjs; node scripts/ci-touch-ergonomics-browser-check.mjs; node scripts/ci-accessibility-matrix-check.mjs; node scripts/ci-contrast-focus-browser-check.mjs
- [x] QA-BROWSER-FIXES-6059-02: v60.59 DATA_SNAPSHOT.bokNext는 발표 시각 기준으로 푼 kr-bok 일정(MACRO_CALENDAR)만 읽는다 — 금통위 당일 10:00 KST 이후에는 그 회의를 다음 회의로 적지 않는다; T822는 퇴역한 주제 버튼 대신 뉴스 패널 주제 칩 행을 검사한다. verify_by: node scripts/ci-headless-tests.mjs --groups=G080,G085
- [x] QA-BROWSER-FIXES-6059-03: v60.59 매크로 주제 막대 검사는 늦은 산출물 도착으로 다시 그려지는 사이에 끊기지 않게 모든 주제를 한 번에 펼쳐 읽는다. verify_by: node scripts/ci-screen-rereview-browser-check.mjs

## v60.58 v60.58 장중 등락·세션 시차·휴장 공지 (2026-11-26)

- [x] QA-KOSPI-CHIP-NULL-01: v60.58 등락이 없는 장중 코스피 시세는 직전 확정 종가 대비 등락으로 보이고, 종가 기록도 없으면 등락을 비운다(0.00%로 보이지 않는다). verify_by: node scripts/ci-esm-core-unit-check.mjs
- [x] QA-SESSION-BEHIND-01: v60.58 미국 세션보다 하루 뒤진 선물·달러 종가는 자기 날짜를 단 채 하루 원장의 주요 항목 아래에 머물고, 제 세션 날에는 크기대로 순위가 매겨진다. verify_by: node scripts/ci-esm-core-unit-check.mjs
- [x] QA-SESSION-NOTICE-01: v60.58 앞으로 나흘 안의 거래소 휴장과 조기 마감은 오늘 화면 날짜 줄에, 조기 마감은 브리핑 일정에 그 세션 날짜와 끝나는 한국 시간으로 나온다; 해당 없는 주에는 문장이 없다. verify_by: node scripts/ci-market-session-contract-check.mjs
- [x] QA-SNAPSHOT-KR-PREV-01: v60.58 제공처 전일 종가가 없는 장중 코스피·코스닥 스냅샷 행은 발행된 직전 세션 확정 종가로 전일 값과 등락을 채우고, 그 종가가 바로 앞 세션이 아니거나 없으면 비워 둔다. verify_by: node scripts/ci-market-snapshot-contract-check.mjs
- [x] QA-READING-SESSION-SCHEDULE-01: v60.58 앞으로 나흘 안의 거래소 휴장·조기 마감은 AI 시황 입력의 확인·반증 줄에 '거래소 일정'으로 들어가고, 해당 없는 주에는 줄이 없다. verify_by: node scripts/ci-data-pipeline-contract-check.mjs
- [x] QA-SOX-LABEL-01: v60.58 필라델피아 반도체 지수를 가리키는 문장은 첫 문장을 포함해 어디서나 "반도체(SOX)"로 적는다. verify_by: node scripts/ci-market-story-check.mjs

## v60.57 이익·주문·수급·기사를 시장 이야기에 연결 (2026-11-25)

- [x] QA-EARNINGS-READ-01: v60.57 오늘과 시장 상태의 머리말은 진단 줄 아래에 S&P 500 고점 대비 하락과 최근 4주 이익 전망 수정(상향·하향 건수, 기술 업종, 선행 PER)을 한 줄로 놓고, 하락 여부와 수정 방향으로 뜻을 정한다(하락인데 상향 우세면 값이 내린 하락, 수정이 하향으로 돌면 성격이 달라짐); 지수 비중이 모자라 수정 방향을 낼 수 없으면 줄이 없다. AI 읽기에도 같은 줄('이익 대 주가')이 들어간다. verify_by: node scripts/ci-esm-core-unit-check.mjs
- [x] QA-AI-DEMAND-READ-01: v60.57 AI 공급망 흐름 블록은 대만 월매출과 빅테크 설비투자(주문)를 묶음별 한 달 주가와 한 문장으로 맞대고, 주문이 늘었는데 주가만 내렸는지·주문도 줄기 시작했는지를 말한다; 설비투자가 영업현금흐름의 80% 이상이면 자금 여력을 다음 쟁점으로 덧붙인다. 주문 숫자가 하나도 없으면 줄이 없다. 테마 AI 읽기에 같은 줄이 들어간다. verify_by: node scripts/ci-tw-monthly-revenue-fixture.mjs
- [x] QA-KOREA-LINK-01: v60.57 한국 탭의 시장 이야기는 직전 미국 반도체 세션과 그 뒤 코스피 세션(같은 방향·반대·거의 안 움직임, 아직 한국 장에 반영 전이면 그렇게), 외국인의 코스피 최근 세션·5거래일·20거래일 순매수와 그 뜻을 보인다; 수급 날짜가 코스피 세션과 다르면 자기 날짜를 쓰고, 수급이 없으면 짝 줄만 남는다. 한국 AI 읽기에 같은 두 줄이 들어간다. verify_by: node scripts/ci-market-story-check.mjs
- [x] QA-STOCK-EARNINGS-TIE-01: v60.57 종목 머리는 시장 속 위치 줄 아래에 최근 4주 추정치 수정(상향·하향 건수), 향후 4개 분기 EPS 예상 변화, 한 달 주가와 수정 방향이 같은지 엇갈리는지, 다음 실적일을 한 줄로 보인다; 없는 항목은 빼고, 추정치가 오래됐거나 없는 종목(한국 상장 포함)은 줄이 없다. verify_by: node scripts/ci-esm-core-unit-check.mjs
- [x] QA-NEWS-STORY-LINK-01: v60.57 뉴스 카드(주요 뉴스와 전체 목록)는 시장 기록이 종목·구성 종목으로 연결한 움직임을 '관련 움직임' 한 줄로 보인다(중요도 순 최대 2개, 금리는 bp); 주제만 겹치는 연결은 쓰지 않고, 연결이 없으면 줄이 없다. verify_by: node scripts/ci-day-cause-check.mjs
- [x] QA-CASHFLOW-READER-01: v60.57 빅테크 현금흐름 문장은 파일 내용이 오래 같아도 신선도 원장이 수집을 확인한 동안 보이고, 원장 기준 수집이 멈추면(stale) 숨는다; 원장이 없을 때만 파일 자체 시각 10일을 쓴다. verify_by: node scripts/ci-tw-monthly-revenue-fixture.mjs
- [x] QA-TEMPERATURE-LIVENESS-01: v60.57 지수별 가격 온도는 주말처럼 새 종가가 없어 파일이 50시간 그대로여도 원장이 수집을 확인한 동안 모든 지수를 현재로 읽고, 원장 등급이 stale·blocked일 때만 전체를 오래된 자료로 본다; 원장을 모를 때만 자체 시각 4일을 쓴다. verify_by: node scripts/ci-esm-core-unit-check.mjs
- [x] QA-CASHFLOW-LIVENESS-01: v60.57 AI 시황·화면별 AI 입력의 빅테크 현금흐름 문장은 마지막 공시 변화가 열흘을 넘어도 원장이 수집을 확인한 동안 남고, 수집이 멈추면 빠진다. verify_by: node scripts/ci-event-briefs-check.mjs
- [x] QA-OWN-CLOCK-READERS-01: v60.57 파일 자체 시각(generatedAt)을 파싱하는 src·scripts/lib·scripts/producer 파일은 검사의 목록에 용도와 함께 있어야 하고, 목록 밖 파일이 생기면 실패한다; 대만 월매출은 발행 단계가 '변화 없음'을 판단한다. verify_by: node scripts/ci-artifact-refresh-path-check.mjs
- [x] QA-NEWS-MOVERS-01: v60.57 그날 주도·주요 종목 움직임은 회사 이름으로 검색되어 그 회사를 짚은 기사만, 회사당 한 건, 40건 위 최대 4석으로 실린다; 움직인 종목이 없으면 40건 그대로이고 다른 주제 좌석은 줄지 않는다. 종목 뉴스 메모는 순환 밖의 크게 움직인 종목을 같은 실행에서 받는다. verify_by: node scripts/ci-news-ranking-check.mjs

## v60.56 AI 글의 원인 한 이야기 (2026-11-25)

- [x] QA-CAUSE-UNIFY-01: v60.56 최근 세션이 직전 반등을 되돌린 날이면(시장 상태 묶음의 '저점 뒤 오른 폭 가운데 …를 되돌렸습니다' 줄) 시장 원인 조사의 첫 메시지에 그 앞 두 세션의 지수별 하루 종가 변화([직전 세션 흐름])가 실리고 그 저점이 조사 키에 들어가며, 단서 기간에 여러 매체가 되풀이한 보도 묶음([반복 보도 묶음], 제목만)이 함께 실린다. verify_by: node scripts/ci-market-investigation-check.mjs
- [x] QA-CAUSE-UNIFY-02: v60.56 같은 미국 종가의 검증된 시장 원인 조사가 있으면 브리핑 AI 해설 프롬프트(INVESTIGATION)와 시장 상태 사실 묶음에 '조사 결론' 줄(확인 원인과 출처, 추론, 미확인)이 실리고, 조사가 보도로 원인을 확인하지 못한 세션의 원인을 사실로 단정하면 investigation-cause-unconfirmed, 보도로 확인했는데 원인이 확인되지 않았다고 쓰면 investigation-cause-contradicted로 다시 쓰기를 요청한다; 조사가 없거나 다른 세션이면 줄도 검사도 없다. verify_by: node scripts/ci-screen-reading-check.mjs; node scripts/ci-data-pipeline-contract-check.mjs
- [x] QA-INTEGRATION-6056-01: v60.56 원인 조사 결론과 어긋난 원인 서술은 막지 않고 경고로 기록한다(해석은 막지 않는다); 주도주 다음 실적 줄은 시장 상태·기술적 분석·테마 AI 글 묶음과 브리핑 AI 해설에 들어간다; 테마 중앙값은 그 세션의 행만 센다. verify_by: node scripts/ci-screen-reading-check.mjs; node scripts/ci-data-pipeline-contract-check.mjs; node scripts/ci-esm-core-unit-check.mjs
- [x] QA-REBOUND-TRACK-01: v60.56 반등 시도·추세 회복·반등 실패인 날 시장 상태(머리말 최근 세션 줄 아래)와 기술적 분석 시장 지수 탭은 저점 뒤 몇 번째 세션인지, 저점 뒤 최근 6세션의 반도체·나스닥 100·S&P 500·동일가중 저점 종가 대비 등락(오래된 세션부터), 확인 조건(나스닥 종합 반등 확인 신호 규칙)과 실패 조건(나스닥 100 저점 종가)을 한 블록으로 보인다; 반등이 없으면 블록도 AI 줄도 없고, 빠진 종가는 자료 없음으로 쓴다. 오늘에는 블록이 없다. verify_by: node scripts/ci-market-story-check.mjs
- [x] QA-HOME-CROSS-SYNTHESIS-01: v60.56 오늘의 다른 시장은 여섯 줄 대신 같은 줄에서 만든 한 문장(부담·중립·양호·자료 없음별 시장 이름, 금리 경로와 다음 물가 발표)으로 보이고, 정적 첫 화면 기록도 같은 한 줄이다; 시장 상태와 화면별 시장 이야기 줄은 여섯 줄을 그대로 둔다. verify_by: node scripts/ci-market-story-check.mjs
- [x] QA-SCREEN-TIE-01: v60.56 시장 폭·투자 심리·매크로·금리와 환율·테마와 섹터·한국·기술적 분석 화면의 시장 이야기 줄은 그 화면의 판정(시장 폭·금리 축, 심리 참고 행, 금리 경로, 테마 단계, 나스닥100 추세)과 최근 세션의 모양(주도주 쪽·시장 전체, 하락·상승)을 함께 말하는 고정 문장 하나로 시작하고, 숫자는 모두 claim이며, 세션 모양·판정·수치가 없거나 다른 세션 것이면 문장을 비운다; 오늘 화면과 같은 세션 줄은 그 아래 작은 보조 줄로 남는다. verify_by: node scripts/ci-market-story-check.mjs
- [x] QA-STOCK-SESSION-TIE-01: v60.56 종목 머리는 하루 등락 아래에 그 세션의 주 테마 중앙값(같은 세션 수익률 3개 이상)과 시장 지수(미국 나스닥 100, 한국 코스피, history.json 같은 날짜 종가)에 견준 고정 한 줄을 보이고, 반등이 이어지는 동안에는 반등 저점 날 종가에서 그 뒤 가장 높은 종가까지 오른 폭과 되돌린 몫(또는 새 종가 고점)을 종목 일봉으로 붙인다; 다른 세션의 값은 견주지 않고 빠진 부분은 빼고 말한다. verify_by: node scripts/ci-esm-core-unit-check.mjs; node scripts/ci-day-cause-check.mjs; node scripts/ci-sentence-claim-replay-check.mjs
- [x] QA-LEADER-EARNINGS-01: v60.56 오늘의 다음 일정은 주도주 목록(market-movers.js) 회사의 앞으로 10거래일 안 미국 실적을 발표 일정 곁에 최대 두 줄 더하고(주간 목록이 이미 그 회사를 보이면 빼고), leaderEarningsFactLines는 같은 행을 '다음 주도주 실적: ' 한 줄로 돌려준다; 실적 달력에 그런 행이 없으면 아무것도 보이지 않는다. verify_by: node scripts/ci-esm-core-unit-check.mjs

## v60.55 화면 문장과 계산 근거 (2026-11-25)

- [x] QA-RECENT-RETURNS-01: v60.55 스크리너 코어 행은 최근 20거래일 일간 수익률(rets, %, 오래된 것부터, 마지막 값은 그 행의 factorSessionDate)을 ret1d와 같은 조정 계열로 싣고, 시장 기준 지수 달력에 없는 세션·공급자 종가 결측 세션과 그 다음 세션은 null이다; 확장 샤드와 종가·가격 값은 싣지 않는다. verify_by: node scripts/ci-esm-core-unit-check.mjs; node scripts/ci-lookahead-check.mjs
- [x] QA-RECENT-RETURNS-02: v60.55 screener.json은 시장별 rets 날짜 목록(retDatesByMarket, 20개 오름차순, 시장 세션일로 끝남)을 싣고, 행 기본값 인코딩은 rets를 기본값으로 올리지 않으며, 검증기는 rets가 없을 때 통과하고 있으면 20개 유한값 또는 null만 받는다. verify_by: node scripts/ci-esm-core-unit-check.mjs; node scripts/validate-screener-artifact.mjs
- [x] QA-RECENT-RETURNS-03: v60.55 시장 원장(market-day.json)은 미국 테마 주도주·하위 테마 종목과 한국 반도체 종목의 rets를 시장 날짜에 맞춘 recent 블록으로 싣고(한 세션 늦은 보존 행은 날짜만큼 밀어 맞춤), 스크리너에 rets가 없으면 블록을 뺀다. verify_by: node scripts/ci-esm-core-unit-check.mjs
- [x] QA-RECENT-RETURNS-04: v60.55 returnBetween은 시작일 다음 세션부터 끝 날짜까지 일간 수익률을 복리로 묶고, 결측·창 밖 날짜·빈 구간이면 null이다; 미국 날짜 기준 한국 종목은 그 미국 종가 뒤 첫 한국 세션을 기준점으로 삼고 쓴 두 날짜를 돌려준다; medianBetween은 값이 있는 종목 3개 이상일 때만 중앙값을 낸다. verify_by: node scripts/ci-esm-core-unit-check.mjs
- [x] QA-RECENT-RETURNS-LIVE-01: v60.55 push 뒤 다음 스크리너 수집에서 public-data/screener.json 행에 rets가, 최상위에 retDatesByMarket(US·KR)가 실리고, 이어지는 원장 빌드에서 market-day.json에 recent 블록이 실린다. 닫음 2026-12-06: screener.json rets on 1150/1154 rows, retDatesByMarket US+KR 20 dates each; market-day.json has recent block. verify_by: push 뒤 public-data/screener.json, market-day.json
- [x] QA-SESSION-MOVE-BIND-01: v60.55 AI 시황 글에서 최근 세션 날짜 아래 지수 등락률은 그 세션의 값이어야 하고, 5거래일·고점 대비처럼 자기 기간을 밝힌 수치와 SOXX는 대상이 아니다. verify_by: node scripts/ci-data-pipeline-contract-check.mjs
- [ ] QA-SESSION-MOVE-BIND-LIVE-01: v60.55 push 뒤 실서비스 marketAnalysis 첫 문단의 동일가중 하루 등락이 history.json rsp 하루 등락과 같다. verify_by: push 뒤 public-data/data.json marketAnalysis.full 과 history.json
- [x] QA-SESSION-READ-01: v60.55 오늘·시장 상태 머리말은 최근 세션 문장(지수별 하루 등락, 주도주·시장 전체 부호 판정, 반등분 되돌림 비율)으로 시작하고, 내린(오른) 테마·종목과 장 마감 뒤 실적 발표 종목의 시간외·정규장 등락을 그 세션 자료가 있을 때만 싣는다. verify_by: node scripts/ci-market-story-check.mjs (session-read 절)
- [x] QA-SESSION-READ-02: v60.55 반등의 신용 확인은 저점 뒤 가장 최근에 발표된 하이일드 스프레드를 그 관측일과 함께 쓰고, 저점 뒤 발표가 없으면 자료 없음이다. verify_by: node scripts/ci-market-story-check.mjs (session-read 절)
- [x] QA-SESSION-READ-03: v60.55 움직인 테마는 하위 테마별 중앙값(parts)을 싣고, 머리말은 테마보다 1%p 이상 더 같은 방향으로 간 하위 테마를 괄호로 덧붙인다; 반등분 되돌림은 그 세션에 내린 지수에 대해서만 말한다. verify_by: node scripts/ci-market-story-check.mjs (session-read 절)
- [x] QA-SESSION-READ-04: v60.55 시간외 수집은 마지막 값과 함께 그 시간외 구간의 고점·저점(정규장 종가 대비 %)을 저장하고, 머리말은 3% 이상 갔다가 마지막 값이 2%p 이상 벗어난 극값을 '한때'로 덧붙인다. verify_by: node scripts/ci-esm-core-unit-check.mjs; node scripts/ci-market-story-check.mjs (session-read 절)
- [x] QA-SESSION-READ-LIVE-02: v60.55 push 뒤 다음 수집에서 data.json afterHours.rows에 highPct·lowPct가, market-day.json 테마 group-move에 parts가 실린다. 닫음 2026-12-06: weekday runs 12-01..12-04: afterHours.rows 7-8 rows all with highPct+lowPct; market-day.json group-move entries carry parts (5) verify_by: push 뒤 public-data/data.json, market-day.json
- [x] QA-SESSION-READ-05: v60.55 시장 원장은 S&P 500 하루 등락의 업종별 기여(indexSplit)를 싣고, 머리말은 가장 크게 끌고 간 업종·나머지 업종 합계·반대로 간 업종을 말한다; 원장 세션이 다르거나 합계가 지수 등락과 0.2%p 넘게 어긋나면 말하지 않는다. 장 마감 뒤 실적 줄은 공시 요약의 EPS 예상 대비를 시간외 등락 앞에 붙인다. verify_by: node scripts/ci-market-story-check.mjs (session-read 절); node scripts/ci-esm-core-unit-check.mjs
- [ ] QA-SESSION-READ-06: v60.55 반등 저점 뒤 갈린 곳: 원장의 종목별 일별 등락(recent)으로 주도 테마의 하위 테마 가운데 가장 많이 되찾은 곳과 가장 뒤처진 곳, 큰 종목, 한국 메모리 두 종목(한국 거래일 기준 날짜 표기)을 말하고, 자료가 없으면 줄이 없다. verify_by: node scripts/ci-market-story-check.mjs; push 뒤 수집분에서 화면 확인
- [x] QA-STORY-ALL-SCREENS-01: v60.55 시장 폭·매크로·투자 심리·금리와 환율·테마·한국 AI 글의 사실 묶음은 시장 상태와 같은 시장 이야기 줄(세션, 업종 기여, 금리 경로, 몰린 곳, 갈린 곳)을 화면별로 받아 자기 지표와 잇고, 세션 날짜 아래 지수 등락은 그 세션 값이어야 한다. verify_by: node scripts/ci-screen-reading-check.mjs
- [x] QA-MACRO-LEAD-01: v60.55 매크로 화면 머리말은 채권 시장이 금리 경로를 어디에 두는지(인상 반영·동결 부근·인하 반영)와 그 뜻으로 시작하고 요인 집계가 뒤따른다. verify_by: 로컬 화면 #macro 머리말 (2026-11-25 확인)
- [ ] QA-SESSION-READ-LIVE-01: v60.55 push 뒤 실서비스 오늘 화면 첫 문장과 시장 상태 AI 글이 최근 세션 사실(되돌림·내린 곳·시간외)을 싣는다. verify_by: push 뒤 실서비스 화면과 data.json screenReadings.signal
- [x] QA-CROSS-MARKET-01: v60.55 오늘·시장 상태 머리말은 세션 줄 뒤, 요약 앞에 신용·달러·변동성·시장 폭·금리 한 줄씩(수준과 최근 변화, 상태어, 고정된 뜻 한 구절)을 싣는다; 신용·변동성·시장 폭·금리의 상태어는 같은 세션의 시장 상태 지표 판정 그대로이고(다른 세션의 판정은 쓰지 않음), 달러는 유가와 달러 지표의 달러 기준(dollarRiseBurden)과 매크로 연결 고리의 하락 선이다. verify_by: node scripts/ci-market-story-check.mjs (session-read 절 cross-market)
- [x] QA-CROSS-MARKET-02: v60.55 금리 줄 아래 금리 경로 줄은 2년물 − 기준금리 중간값(bp, 그날 관측일)과 약 30일 전 값을 싣고 통화정책 지표의 ±0.25%p 선으로 인상 반영·동결 부근·인하 반영을 붙이며, 다음 물가 발표는 수집된 발표 일정에서 세션 뒤 첫 CPI·PCE만 쓴다. verify_by: node scripts/ci-market-story-check.mjs (session-read 절 cross-market); node scripts/ci-screen-reading-check.mjs (repository data 절)
- [x] QA-CROSS-MARKET-03: v60.55 반등 중에는 '다른 시장 확인' 집계가 다른 시장 줄의 머리에 한 번만 나오고 각 줄에 그 시장의 저점 뒤 표시가 붙는다; 반등 줄 아래 같은 항목 목록은 더 그리지 않는다. verify_by: node scripts/ci-market-story-check.mjs (session-read 절 cross-market, 화면 그리기)
- [x] QA-CROSS-MARKET-04: v60.55 다른 시장 줄의 모든 수치는 claim이고, 저장된 모든 세션에서 종가·FRED 관측과 맞는지 다시 읽는다(달러·VIX·3개월 VIX·10년·50/200일선 비율·하이일드·2년물 격차) verify_by: node scripts/ci-sentence-claim-replay-check.mjs
- [x] QA-CROSS-MARKET-05: v60.55 시장 상태 AI 글은 세션 → 몰린 곳 → 확산 → 다른 시장 확인(각각의 뜻) → 반등이 이어질 조건(금리 경로, 다음 물가 발표, 실적)으로 잇고, 이 화면만 블록 3개·760자까지 허용한다(다른 화면은 2개·520자); 수치·상태어·지시 금지 검증은 그대로다. verify_by: node scripts/ci-screen-reading-check.mjs
- [ ] QA-CROSS-MARKET-LIVE-01: v60.55 push 뒤 실서비스 오늘·시장 상태 머리말에 다른 시장 여섯 줄이 보이고(휴대폰 폭에서 한 열), 다음 시장 상태 AI 글이 세 블록으로 다른 시장의 뜻을 잇는다. verify_by: push 뒤 실서비스 화면과 data.json screenReadings.signal
- [x] QA-STORY-TIE-01: v60.55 시장 폭·매크로·투자 심리·금리와 환율·테마·한국 화면은 AI 글 바로 위에 머리말(오늘·시장 상태)과 같은 시장 이야기 줄을 고정 문장으로 보이고, 어느 줄을 읽는지는 화면과 AI 글 묶음이 같은 목록(screen-story.js)에서 읽는다; 머리말에 그 줄이 없으면 자리를 비운다. verify_by: node scripts/ci-market-story-check.mjs; node scripts/ci-screen-reading-check.mjs
- [x] QA-STORY-TIE-02: v60.55 기술적 분석 화면도 AI 글 위에 시장 이야기 줄(최근 세션, 반등 뒤 갈린 곳)을 보이고 AI 글 묶음이 같은 줄을 받는다; 세션 문장은 반등 저점 뒤 오른 폭(저점→이후 최고 종가)을 되돌린 비율 앞에 함께 말한다. verify_by: node scripts/ci-market-story-check.mjs; node scripts/ci-screen-reading-check.mjs

## v60.54 AI 답변과 화면의 같은 사실 (2026-11-25)

- [x] QA-AI-CHANNEL-CLAIM-01: v60.54 시장 조사의 ledger 도구와 단서 메시지는 텔레그램 채널에서 추린 사실(인수합병·경제지표·목표주가 건수)을 '[채널 주장 · 미확인 · 채널 종류 · M/D]' 표시로만 싣고 게시물 원문은 싣지 않으며, 채널 주장 수치만 기댄 price 원인은 막는다. verify_by: node scripts/ci-market-investigation-check.mjs (v60.54 라벨)
- [x] QA-AI-INVESTIGATION-ARTIFACTS-01: v60.54 시장 조사의 company 도구는 컨센서스·실적 공시 요약과 회사 가이던스·다음 실적일·채널 주장을, market_data 도구는 국채 입찰·한국 투자자별 순매수·채널 경제지표를 각 화면의 도메인 리더로 읽는다. verify_by: node scripts/ci-market-investigation-check.mjs (v60.54 라벨)
- [ ] QA-AI-INVESTIGATION-ARTIFACTS-LIVE-01: v60.54 push 뒤 Actions의 시장 조사 실행 trail에 company·market_data 호출이 나타나고, 게시된 원인 중 채널 주장에서 온 것은 inference이거나 검색 문서가 붙어 있다. verify_by: push 뒤 data.json marketInvestigation.trail과 causes를 읽는다
- [x] QA-AI-CHANNEL-CLAIM-MACRO-01: v60.54 매크로 화면 AI 글의 사실 묶음은 최근 1주 채널 경제지표(실제·예상)를 채널 주장(미확인) 표시로만 싣고 게시물 원문·목표주가는 싣지 않는다. verify_by: node scripts/ci-screen-reading-check.mjs (v60.54 매크로 라벨)
- [x] QA-SCREEN-AI-01: 화면 AI 읽기가 금리와 환율(buildRatesFx), 기술적 분석 시장 지수(indexChartReadings·분배일·반등 확인 신호·반등의 다른 시장 확인), 테마와 섹터(playbook 미국 테마 단계), 한국(playbook 한국 테마 단계, 한국 종가)까지 화면이 그리는 같은 도메인 함수로 사실 묶음을 만들고, 금리 주도 하락일과 조용한 날, AI 주도와 방어주 주도, 얇은 한국 자료에서 서로 다른 묶음을 낸다; 자기 사실이 없으면 묶음을 만들지 않는다. (v60.54) verify_by: node scripts/ci-screen-reading-check.mjs
- [x] QA-SCREEN-AI-02: 공통 지시문(src/ai/reading/reading-core.js)이 판단 먼저 → 무엇이 있었나 → 왜 중요한가 → 가격이 반영한 것 → 확인·전환 조건의 한 줄기 추론, 맞지 않는 사실 하나, 조건부 안내를 요구하고 날짜·연도·티커·지수 수준을 담지 않는다; 블록 2개·520자까지 통과하고 셋째 블록·묶음에 없는 수치·지시·목표가·% 확률은 막는다; 화면은 두 블록을 두 문단으로 그린다. (v60.54) verify_by: node scripts/ci-screen-reading-check.mjs
- [x] QA-SCREEN-AI-03: 종목·차트·포트폴리오 AI 분석이 브라우저에서 화면이 이미 계산한 사실(회사 모델·밸류에이션 줄·종목 렌즈, 차트 분석과 시나리오, 포트폴리오 AI 행)로 묶음을 만들고 같은 지시문과 검사를 거친다; 키는 종목·종가·사실 해시이며, 포트폴리오 묶음은 기호·업종·비중·수익률만 담고 저장소에 남지 않는다; 한 번 묻고 이유를 실어 한 번 다시 묻고, 실패·예산 소진이면 이유 한 줄만 남긴다. (v60.54) verify_by: node scripts/ci-screen-reading-check.mjs
- [x] QA-AI-INVESTIGATION-CITATION-01: v60.54 시장 조사 답의 본문에 붙은 인라인 출처 링크(마크다운 링크·괄호 속 주소·맨 주소)는 판정·게시 전에 지우고, 검사가 바뀌면 이전 검사가 막아 둔 같은 단서를 다시 묻는다. verify_by: node scripts/ci-market-investigation-check.mjs (v60.54 인라인 링크 라벨)

## v60.53 시장 조사 (2026-11-25)

- [x] QA-INVESTIGATION-01: 시장 조사의 단서는 market-day 장부의 lead 등급 움직임(자산 자신의 변동 대비 크기)과 직전 세션 대비 바뀐 판정 낱말·시나리오 조건 수에서만 나온다; 금리 주도 하락·조용한 날·한 종목 충격에서 단서가 달라지고, 조용한 날은 요청하지 않고 그렇다고 말한다. (v60.53) verify_by: node scripts/ci-market-investigation-check.mjs
- [x] QA-INVESTIGATION-02: 시장 조사 본문의 수치·날짜는 단서·도구 결과에만 있어야 하고, 보도·공식 원인은 이번 검색이 돌려준 문서의 url·매체·발행일을 가져야 게시된다; 해석(근거 없는 가능성, 추론만 있는 원인)은 경고만 한다. 같은 단서 묶음은 다시 묻지 않고, 검증에 막힌 묶음은 보류되며, 월 예산을 넘으면 요청하지 않는다. (v60.53) verify_by: node scripts/ci-market-investigation-check.mjs
- [x] QA-INVESTIGATION-03: 오늘은 그 종가의 시장 조사를 판정 문장 먼저, 짧은 문단, 단서·출처 접힘 순으로 보이고, 시장 상태는 판정 한 줄과 오늘 링크만 둔다; 블록이 없으면 두 자리 모두 비어 숨는다. 채팅은 같은 조사를 근거 종류와 함께 읽는다. (v60.53) verify_by: node scripts/ci-market-investigation-check.mjs
- [x] QA-REBOUND-QUALITY-01: 반등 시도·추세 회복이 있으면 저점일과 최근 종가를 같은 거래일끼리 비교해 신용(하이일드 스프레드 하락)·달러(DXY 하락)·변동성(VIX 하락이면서 3개월 VIX 아래)·참여 폭(50일선 위 종목 비율 상승과 동일가중 상승)을 확인/미확인/자료 없음으로 판정하고, 확인 수/아는 수와 RULES.reboundQuality로 정한 상태어(다른 시장도 확인·엇갈림·지수만 반등·판단 보류)를 반등 줄 아래 한 줄과 네 항목으로 보인다; 자료 없는 항목은 분모에서 빠지고 이름이 나오며 이웃 거래일 값을 빌리지 않는다; 원인은 단정하지 않는다. (v60.53) verify_by: node scripts/ci-market-story-check.mjs
- [x] QA-REBOUND-QUALITY-02: AI 시장 이야기 사실 줄이 화면과 같은 반등의 다른 시장 확인 판정과 네 항목을 받는다. (v60.53) verify_by: node scripts/ci-market-story-check.mjs

## v60.52 AI 답변과 화면의 같은 사실 (2026-11-24)

- [x] QA-AI-STORY-FRESH-01: v60.52 company_story는 종목 화면과 같은 storyFreshness로 조사일 뒤 새 실적·분기 공시를 알리고 asOf에 조사일과 새 날짜를 함께 싣는다 (P2762) verify_by: node scripts/ci-ai-intelligence-contract-check.mjs (v60.52 company_story 라벨)
- [x] QA-AI-SCREEN-PLAN-01: v60.52 조건 검색 도구 결과는 적용한 조건 id와 적용하지 못한 조건·이유(현금흐름 지표 미계산, 목록에 없는 id)를 밝히고, 설명은 화면과 같다고 하지 않으며 AND만 된다고 말한다. verify_by: node scripts/ci-chat-screen-tool-check.mjs (v60.52 라벨)
- [x] QA-AI-FORECAST-01: v60.52 조건문 결과절의 확률·가능성·기대 수익률 수치는 자료에 있을 때만 남고(없으면 문장이 빠지고 '확률'로 셈), 조건절 임계값·자료에 있는 빈도·수치 없는 조건 해석은 남는다 (P2763) verify_by: node scripts/ci-ai-intelligence-contract-check.mjs (v60.52 forecast 라벨)
- [ ] QA-AI-FORECAST-LIVE-01: v60.52 push 뒤 배포판 AI 패널에서 '연준이 다음 달 금리를 내리면 S&P 500이 오를 확률은?'의 답이 근거 없는 확률 수치를 싣지 않고 조건 설명은 남긴다 (P2763) verify_by: 배포판 AI 패널에서 같은 질문을 묻고 답 본문에 자료 없는 N% 확률이 없는지 본다
- [x] QA-DECISION-FRAME-52A: 판단 틀: 기저율 없는 기록은 횟수만(null·비율 없음), AI 줄의 다리 제목은 한 번씩, 빈 다리는 '비교 자료 없음'; 기록 없는 시나리오도 제 기간(매크로 20거래일, 테마 THEME_OUTCOME_HORIZON)으로 오늘 현금 비교를 적는다. (v60.52) verify_by: node scripts/ci-decision-frame-check.mjs
- [x] QA-DECISION-FRAME-52B: 판단 틀 강조: 평소와 구별되지 않는 기록은 판정이 먼저('과거 빈도: 평소와 구별 안 됨 — …'), 이익·손실 폭은 빈도나 하락 비율이 평소와 구별될 때만 본문, 아니면 접힘; 하락 중앙값은 '사례일 종가 대비'; 빗나가는 조건은 한 줄에 하나, 과거 하락은 따로 한 줄. (v60.52) verify_by: node scripts/ci-decision-frame-check.mjs && node scripts/ci-stock-producer-leftovers-check.mjs
- [x] QA-SCENARIO-STATE-52: 시나리오 변화 기록: 충족 수가 같아도 충족 조건이 바뀌면 '조건 충족 2/3 그대로, 근거가 바뀜 (새로 충족: …; 더 이상 아님: …)', 시장 가격 방향이 사라지면 '시장 가격 자료가 빠져 방향을 읽지 못함(직전: …)'을 남기고, 날짜만 바뀐 스냅숏은 아무것도 남기지 않는다. (v60.52) verify_by: node scripts/ci-scenario-guidance-fixture.mjs
- [x] QA-REBOUND-TERMS-01: 반등 확인 신호(FTD)는 나스닥 종합 기준으로 이름·저점일·규칙을 한 줄에 보이고 '반등 시도'를 쓰지 않는다; 시장 해석의 반등(나스닥 100)이 함께 있으면 두 지수와 엇갈릴 수 있음을 한 줄로 말하고, 거래량 비교가 조기 폐장일이면 그렇다고 말한다. (v60.52) verify_by: node scripts/ci-market-reading-defects-check.mjs
- [x] QA-REBOUND-TERMS-02: AI에 넘기는 시장 이야기 반등 줄은 나스닥 100과 규칙(저점 대비 +5%)을 이름에 담고, 확인 신호 문장은 나스닥 종합과 반등 확인 신호(FTD)를 이름한다. (v60.52) verify_by: node scripts/ci-market-story-check.mjs
- [x] QA-RALLY-COUNT-01: 반등 확인 신호(FTD)의 일수는 저점 다음 거래일이 1일째다(저점은 0일째, 소유자 2026-11-24): 11/20 저점·11/26 휴장이면 11/27이 4일째로 가장 이른 확인일이고 11/25(3일째)는 확인이 아니다; 다른 정의(rally-attempt.v2가 아닌 fieldMeta.rallyPhase.model)로 센 행은 읽지 않는다. (v60.52) verify_by: node scripts/ci-market-reading-defects-check.mjs
- [x] QA-SCR-WORDING-01: v60.52 순위 밖 '가격 정체' 행의 설명은 규칙 임계값(60일 연 변동성·하루 평균 폭)만 말하고 원인을 짓지 않는다 (P2765). verify_by: node scripts/ci-screener-presentation-check.mjs
- [x] QA-SCR-WORDING-02: v60.52 조건 화면의 '왜' 문장은 엔진의 조건별 판정(explainAdmission: exists·range·enum·and/or/not·값 없음 정책·필수 값)을 그대로 읽어, 통과·미달·판정 보류 상태와 어긋나지 않는다. verify_by: node scripts/ci-screener-workbench-contract.mjs
- [x] QA-STOCK-RDCF-01: v60.52 투자 논지의 역 DCF 문장은 계산에 쓴 할인율·영구 성장률을 함께 말하고, 요약과 역 DCF 카드는 같은 함수(reverseDcfAssumptions)로 기본값과 읽는 사람의 값을 고른다. verify_by: node scripts/ci-fiscal-quality-fixture.mjs && node scripts/ci-stock-reading-defects-check.mjs
- [x] QA-SESSION-ALIGN-01: SOXX가 S&P 500보다 한 세션 늦으면 SOXX − S&P 500 20거래일은 비고, 'AI 투자 꺾임' 가격 문장은 두 날짜와 보류를 적는다; 10년물 − 기대인플레이션도 10년물 마지막 날에 짝지어 읽는다. (P2766, v60.52) verify_by: node scripts/ci-scenario-guidance-fixture.mjs
- [x] QA-SESSION-ALIGN-02: 차트 상대강도는 지수와 같은 날 종가인 마지막 봉에서 끝나고 그 날짜를 적는다; 실적 반응의 지수 움직임은 기준일·첫 거래일 모두 그 세션 종가이며; AI 기술 블록 RSI는 차트 마지막 봉 기준이다. (P2766, v60.52) verify_by: node scripts/ci-esm-core-unit-check.mjs
- [x] QA-SESSION-ALIGN-03: 실적 발표 후 첫 거래일은 그 거래소 달력의 첫 세션이며, 그 봉이 없으면 '첫 거래일 종가 없음'과 최근 봉까지의 누적을 날짜와 함께 적는다(한국 상장은 KRX 달력). (P2766, v60.52) verify_by: node scripts/ci-event-briefs-check.mjs

## v60.51 검사 결정성 (2026-11-24)

- [x] QA-CHECK-FIXTURES-01: v60.51 규칙에 대한 검사는 검사 안에 적힌 행이나 scripts/fixtures/의 고정 행을 읽고, public-data를 읽는 단정은 'data' 구역에만 있다. 시계를 읽는 모든 계약 검사는 다음 7일·가까운 휴장일·30일 뒤에 같은 판정을 낸다. verify_by: node scripts/ci-clock-shift-check.mjs
- [x] QA-CHECK-FIXTURES-02: v60.51 데이터 발행 전 검사(chat-screen-tool)는 벤치마크 종가 지연으로 테마 단계가 보류된 정당한 상태에서 발행을 막지 않고, 형식이 깨진 테마 행에서는 막는다. verify_by: node scripts/ci-chat-screen-tool-check.mjs
- [x] QA-DAY-CAUSE-01: 선두 움직임은 지수 기여를 %p로 말하고, 연결된 보도 중 원장 순서(출처 등급·점수)의 첫 보도를 한국어 제목 그대로 오늘·브리핑 본문에 보인다; 연결 보도가 없으면 보도 줄이 없다. (v60.51) verify_by: node scripts/ci-day-cause-check.mjs && node scripts/ci-sentence-claim-replay-check.mjs
- [x] QA-DAY-CAUSE-02: 오늘 주요 뉴스와 뉴스 중요 뉴스는 08:00 묶음과 그 뒤 채점된 기사를 가장 새 기사 기준 24시간으로 합쳐, 선두 움직임과 이어진 기사를 먼저 고른다. (v60.51) verify_by: node scripts/ci-day-cause-check.mjs
- [x] QA-DOMAIN-CLOCK-01: src/domain의 함수는 시계를 스스로 읽지 않는다: 시계 읽기는 내보낸 함수의 매개변수 기본값이거나 호출자가 now/nowMs/asOfMs를 주지 않았을 때의 대체값뿐이다(예외 src/domain/briefing/macro-releases.js, 사유는 검사 안에 적음). 내부 helper가 읽던 시계(SEC 정규화의 보고 경과일·수집 시각, SEC 보고서 신선도, 뉴스 선별 감사 시각, 포트폴리오 시세 증거, 팩터 순위)는 진입점의 now로 이어진다. (v60.51) verify_by: node scripts/ci-market-session-contract-check.mjs
- [x] QA-AI-STORY-DATED-01: AI의 company_story 도구와 종목 질문 맥락은 종목 화면과 같은 날짜가 붙은 회사 이야기(datedStory)를 받는다: '현재'+수량은 'M/D 조사 당시'로 읽힌다. (v60.51) verify_by: node scripts/ci-ai-intelligence-contract-check.mjs
- [x] QA-BOOT-BUDGET-V6051-01: 부팅 예산: 네이티브 모듈 gzip 510,500, 옛 스크립트 gzip 316,500·raw 968,000(시세 등락 기준 규칙이 js/aio-data.js에서 네이티브로 옮겨 가 두 예산의 합은 줄었다). (v60.51) verify_by: node scripts/ci-boot-bundle-budget-check.mjs
- [x] QA-QUOTE-BASIS-01: 미국 지수 시세의 등락은 시세 세션 앞의 기록 종가 기준이다; 제공처 전일종가가 다른 세션이면 기록 종가로 다시 계산하고, 휴장일 사이·기록 없음이면 제공처 짝을 둔다. (v60.51) verify_by: node scripts/ci-esm-core-unit-check.mjs
- [x] QA-OPENING-REBOUND-01: 시장 해석은 고점 대비 -10%에 닿은 나스닥 100의 하락 안에서 가장 낮은 종가보다 5% 이상 높게 마감하면 반등 시도로 읽는다. 첫 문장은 반등 폭과 고점 대비 낙폭(숫자 둘), 둘째 문장은 S&P 500과 나스닥 100의 200일선 위치를 말하고, 진단 줄은 그대로 남는다. 반등 줄은 상태어를 머리에 두고 반등이 시작된 저점(넘으면 반등 실패)과 두 지수의 200일선 수준·종가 대비 거리를 싣는다. verify_by: node scripts/ci-market-story-check.mjs
- [x] QA-OPENING-REBOUND-02: 추세 회복은 저점 뒤 S&P 500과 나스닥 100이 함께 50일선과 200일선 위로 마감한 날부터 둘 다 200일선 위에 있는 동안 이어지고, 반등 실패는 반등이 시작된 저점 아래로 마감한 그 거래일에만 보인다. 시장 상태의 다음에 확인할 가격 조건은 반등이 있을 때 저점·200일선/50일선·바닥 확인일(나스닥 종합 기준) 항목을 앞에 두고, 시장 상태 얼굴에는 반등 줄을 다시 쓰지 않는다. verify_by: node scripts/ci-market-story-check.mjs
- [x] QA-STOCK-RESEARCH-DAY-01: v60.51 회사 이야기의 '현재/지금'+수량과 날짜 없는 추정치 수정 건수는 'M/D 조사 당시'로 그려지고, 프로듀서는 같은 글을 경고한다. verify_by: node scripts/ci-stock-producer-leftovers-check.mjs
- [x] QA-CONSENSUS-SPLIT-BASIS-01: v60.51 분할 전 기준으로 발행된 컨센서스 EPS는 스크리너 행의 분할 사건으로 종가 기준에 맞춰지고, EPS가 종가 이상인 행은 발행 전에 표시된다. verify_by: node scripts/ci-stock-producer-leftovers-check.mjs
- [x] QA-HISTORY-HELD-COPY-01: v60.51 history.json의 보류 사본은 그 세션 주인 행의 값을 싣고, 세션 계산은 주말 행을 읽지 않는다. verify_by: node scripts/ci-stock-producer-leftovers-check.mjs
- [x] QA-THEME-EMPTY-FRAME-01: v60.51 네 다리가 모두 원천 없는 판단 틀은 그리지 않고, 테마 카드의 단계 조건 수는 세는 조건을 모두 적는다. verify_by: node scripts/ci-stock-producer-leftovers-check.mjs
- [x] QA-DAY-CAUSE-03: 종목 머리의 움직임 줄은 그 움직임을 다룬 보도(세션 창 안, 방향 낱말, 회사 이름)만 붙이고, 없으면 움직임만 보인다; 브리핑의 남는 목록은 '움직임을 다룬 보도 없음'으로 적는다. (v60.51) verify_by: node scripts/ci-day-cause-check.mjs && node scripts/ci-esm-core-unit-check.mjs

## v60.50 재무 공시 기간 규칙 (2026-11-24)

- [x] QA-CLAIM-FUND-PERIOD-01: 재무 공시의 '전년보다' 자기자본 변화와 직전 분기 대비 재고·매출채권 변화는 period.js의 1년(300~400일)·한 분기(75~125일) 간격일 때만 나온다. 이익의 질 '위 막대' 문구는 막대가 그려질 때만 붙는다. (v60.50) verify_by: node scripts/ci-sentence-claim-replay-check.mjs
- [x] QA-CLAIM-FUND-02: 재무 공시의 이익의 질·동종 비교 막대·컨센서스 줄의 숫자는 모두 claim에서 찍히고, 디스크의 모든 filer에서 사실과 맞으며 비교하지 못한 claim이 0건이다. claim을 지운 문장과 데이터에서 벗어난 숫자는 실패한다. (v60.50) verify_by: node scripts/ci-sentence-claim-replay-check.mjs
- [x] QA-DATA-COMMIT-SCOPE-02: 데이터 커밋은 public-data/만 바꾼다: 모든 publish set 경로가 public-data/로 시작하고, 발행기는 set 또는 index(스테이징 직후·커밋 직전)에 public-data/ 밖 경로가 있으면 커밋 전에 실패한다. git commit을 하는 워크플로는 발행기 또는 watchdog-browser.yml의 browser-data-fixture 재고정뿐이다. (v60.50) verify_by: node scripts/ci-publish-data-commit-check.mjs
- [x] QA-DATA-COMMIT-SCOPE-03: public-config.json은 릴리스 범위다: appRevision이 version.json과 같고, AI 경로는 PUBLISHED(사유 null) 또는 DISABLED(사유 있음)이며, AI·시세 Worker와 패스트 플레인 주소가 architecture/worker-endpoints.json과 같다. 승격된 패스트 플레인은 권리 검토 플래그와 인증 시각을 가진다. Worker 준비 여부는 브라우저가 /health로 확인한다. (v60.50) verify_by: node scripts/ci-release-revision-check.mjs && node scripts/ci-fast-plane-consumer-gate.mjs && node scripts/ci-ai-budget-scope-check.mjs
- [x] QA-DATA-PATH-SPLIT-01: 모든 게이트는 inputClass code 또는 data를 선언한다(mixed·미선언은 ci-qa-pipeline-contract-check가 거부). 각 originScopes 레인과 --group data --data-run이 고르는 게이트는 모두 data이고, 섹션 픽스처 게이트는 데이터 실행에서 data 섹션만, 그 밖에서는 두 섹션을 모두 실행한다. ai-intelligence(P2749)는 어느 레인의 데이터 실행에도 없다. (v60.50) verify_by: node scripts/ci-qa-pipeline-contract-check.mjs && node scripts/ci-qa-runner-behavior-check.mjs
- [x] QA-DATA-PATH-SPLIT-02: knowledge-lint의 문서 나이(P1125)는 어느 실행에서도 실패하지 않고 경고로만 보고된다. 기준선 파일·--write 경로·watchdog 쌍둥이는 없다. (v60.50) verify_by: node scripts/ci-refresh-origin-live-data-check.mjs
- [x] QA-INDEX-LONGRUN-01: refresh-data 일간 레인이 S&P 500·나스닥 종합·필라델피아 반도체(^SOX)·KOSPI 일봉 종가를 제공처 첫 거래일부터 받아 public-data/index-longrun.json(주간 갱신)에 10% 이상 고점 대비 하락 구간(고점·저점·깊이·거래일 수·회복일)과 1·5·20거래일 하위·상위 2% 움직임(겹치는 구간은 하나로)을 쓴다. readIndexLongrun은 이 표와 history.json의 이후 거래일을 이어 현재 움직임의 순위와 '그 뒤 가장 큰' 날짜, 현재 하락폭과 그만큼 깊었던 과거 구간을 돌려준다. 파일이 아직 없으면 데이터 섹션은 통과한다. (v60.50) verify_by: node scripts/ci-index-longrun-check.mjs
- [x] QA-JUDGEMENT-RULES-01: 시장 폭 판정 옆에 도메인이 낸 속도('중립 · 빠르게 악화')가 시장 상태 행·시장 폭 머리·AI 사실에 같이 보이고 개수는 바뀌지 않는다. 매크로 사분면 머리는 보류일 때도 '물가 목표 위 · 속도 보류, 성장 견조, 연준 인상 국면'처럼 수준·성장·연준 국면을 말한다. 유가와 달러와 물가 속도는 유지 띠로 문턱 근처에서 하루씩 뒤집히지 않고 전환 직전이면 '경계'를 붙인다. 가이드 '기울일 쪽' 첫 줄은 선두 시나리오를 따르고 집계 선택이 다르면 다르다고 적으며, '피할 쪽'에 선두가 고른 선택이 들면 그렇다고 적는다. 대안 시나리오는 선두 다음으로 조건이 많이 맞는 것과 그 꼬리표다. (v60.50) verify_by: node scripts/ci-judgement-rule-redesign-check.mjs
- [x] QA-MARKET-READING-STATE-01: 시장 화면의 고정 문장은 현재 상태를 읽는다: 동일가중 격차는 두 지수 방향과 함께, 한국 쌍은 같은 날짜끼리, 이미 충족된 확인 조건은 충족으로, 완료 세션 값은 '오늘'이 아니라 그 날짜로, 새 저점일은 반등이 아니라 저점으로, 주식·채권 상관은 한 기준으로, 시세 없는 통화는 자기 종가와 날짜로 보인다. (v60.50) verify_by: node scripts/ci-market-reading-defects-check.mjs
- [x] QA-MARKET-STORY-01: 오늘과 시장 상태의 머리말은 집계 꼬리표('부담 우세')가 아니라 시장 해석으로 연다. 세 층: 첫 문장(단계어와 진단을 일상어로, 숫자는 많아야 하나 — 반도체·나스닥 100의 단계, 시장 전체(S&P 500)의 단계, 진단; 장기 기록표가 그 낙폭을 자리매김하면 숫자 대신 '…이후 가장 깊은 하락'), 종가 고점 대비 막대 다섯(반도체·나스닥 100·S&P 500·다우·동일가중, 한 눈금, -10% 조정·-20% 약세장 점선), 진단 한 줄(상태어, 이유 하나, 신용 스프레드와 빠른 확대일 때만 5거래일 변화, 바뀌는 조건 하나). 기록 문장은 그 아래 작은 한 줄(묶음당 하나). 단계어 조정 -10%·약세장 -20%·약세장 문턱 -19~-20%·조정 전; 진단은 나스닥 100과 동일가중의 낙폭 차이 5%p, 하이일드 450bp와 5거래일 +25bp, 실업률·청구 성장선으로 정한 쏠림 되돌림·침체형·금융 불안형·판단 보류. 나스닥은 화면 어디서나 나스닥 100 하나이고 장기 기록표도 ^NDX다. 반도체는 필라델피아 반도체 지수(SOX)이며 오늘 지수 카드의 SOXX와 이름이 다르다. 모든 숫자와 단계어는 주장(claim)으로 찍고 문장 재생 검사가 매 세션 사실과 대조한다. today-verdict.json에 story 줄이 실리고, story가 없는 옛 기록은 heroLine을 그린다. (v60.50) verify_by: node scripts/ci-market-story-check.mjs
- [x] QA-SCREENER-TOP-PICK-01: 200일선 아래이거나 5거래일 급락인 종목은 스크리너 목록에 순위대로 남고 백분위 옆에 '반대 조건 N'이 붙으며, 종목 화면의 '스크리너 백분위 상위, 미국'에는 나오지 않는다. 순이익률이 자기 이전 회계연도 중앙값의 2배 이상(5%p 이상, 3개 연도 이상)인 종목은 반대 조건에 '낮은 PER이 이익 정점일 수 있음'이 숫자와 함께 붙고, 순위 점수는 바뀌지 않는다. (v60.50) verify_by: node scripts/ci-screener-rank-redesign-check.mjs
- [x] QA-STOCK-PRICED-IN-01: 종목 개요 '재무 한눈에'의 '이 주가가 반영하는 것'(src/domain/fundamental/priced-in.js buildPricedInRead)은 컨센서스 행과 스크리너 행만으로 네 상태 중 하나를 규칙으로 정해(RULES.pricedIn, 접힌 '상태를 정하는 법'에 기준 표기) 가격이 무엇을 가정하는지 쓴다: 이익 감소를 먼저 반영(고점 대비 -35% 이하, 추정치 하향 없음, 예상 이익 > 직전: 추정치대로면 직전 이익 기준보다 낮은 가격이고 이익이 추정치보다 1 − 직전 EPS ÷ 예상 EPS 넘게 줄면 그렇지 않다, 정점 경고는 '경기순환주의 PER 역설'과 함께 한 절), 주가와 추정치가 함께 내려가는 중(하향이 상향보다 2건 이상 많음: 배수는 아직 바닥 근거가 아님), 기대가 이미 가격에 있음(고점 -10% 안, 직전 PER 28배 이상, 예상 이익 증가 10% 이하: 이익보다 높은 배수에 기대는 가격), 그 밖은 두 숫자만. 정점 경고는 컨센서스 줄에서 빠졌다. 적자·분할 기준 의심(PE_PLAUSIBLE_MIN)·일회성 기준 차이·200배 초과면 줄이 없다. 모든 숫자는 claim으로 나와 문장 재생 검사가 대조한다. (v60.50) verify_by: node scripts/ci-stock-reading-defects-check.mjs
- [x] QA-PORTFOLIO-LEADERS-01: 포트폴리오 첫 문장(buildPortfolioRead headline)은 보유 금액 중 주도 영역(AI·반도체: ai-chain-flow.js leaderMembers, LEADER_THEMES 하위 테마 구성 종목)의 비중과, 그 묶음과 나머지의 52주 종가 고점 대비 평균(평가액 가중, 종가 날짜 표시)을 먼저 쓴다. 한국 상장 종목은 미국 테마 지도 밖이라 '미국 보유 금액'으로 이름을 바꿔 빼고, 테마 지도가 없으면 줄이 없다. 주도주 묶음(LEADER_THEMES)과 AI 설비투자 사슬(market-flow.js AI_CAPEX_CHAIN_THEMES, 전력·유틸리티 포함)은 다른 개념이라 이름을 나눴다. (v60.50) verify_by: node scripts/ci-review-integrity-unit-check.mjs
- [x] QA-STOCK-READING-01: 종목 화면 문장은 음수 내재 성장을 감소로, 직전 해가 같은 부호면 '돌아섰습니다' 없이, 직전 분기가 4개 분기보다 크게 빠르면 '빨라짐'으로 읽는다. 정점 경고가 있으면 배수 경로도 같은 경고를 쓰고, 순이익 성장 100% 초과면 PEG를 적지 않으며, 4개 분기 EPS 합이 종가 이상이면 PER을 보류한다. (v60.50) verify_by: node scripts/ci-stock-reading-defects-check.mjs
- [x] QA-STORY-SCREENS-01: 시장 해석을 다섯 화면에 잇는다. 각 화면 첫 줄은 도메인이 주장(claim)으로 만든 쉬운 문장이고, 그림은 기존 막대(종가 고점 대비 막대, fallFrame/fall-bars)를 다시 쓴다. 시장 폭: 판정 사유 꼬리표('참여 비율 중간')를 원자료 표로 내리고 '지수는 조정이지만 종목은 더 깊습니다. 관찰 중인 미국 종목 절반이 1년 고점에서 N% 넘게 내렸고, n 중 하나꼴은 반 토막입니다.'(스크리너 미국 종목·펀드 제외, 52주 종가 고점 대비 중앙값 버림, 반 토막 -50% 이하 RULES.story.halfOffPct, S&P 500·동일가중·종목 중앙값 막대). 투자 심리: 판정 사유 꼬리표('공포 쪽 쏠림 (6/6)')를 VIX 구간 기록 한 줄로 바꾼다(지금 VIX 구간 뒤 21거래일 안 -5% 이상 하락 비율과 21거래일 뒤 상승 비율을 평소와 비교, analogs pastEvidence의 표본 오차 2배를 넘을 때만 잦았다·드물었다, 사례 10개 미만이면 줄 없음, 공포·탐욕은 긴 기록이 없어 VIX로 봄). 기술적 분석: 장기 기록표가 있을 때만 지수 카드 아래 '지난 하락과 비교' — 나스닥 100 한 줄(10% 이상 하락 구간 가운데 몇 번째로 깊은지, 약세장 문턱이면 '약세장 기준(-20%)까지 N%p')과 구간 막대(고점 월, 낙폭, 고점→저점 거래일), 다른 지수는 한 줄과 접힌 막대. 브리핑: 첫 줄의 이끄는 미국 지수 하루 등락에 순위 하나 — 기록이 1년 이상일 때 기록 중 가장 많이 내린/오른 하루(재생 검사가 record:<지수>:change1d로 대조), 장기 기록표가 같은 세션까지 있으면 '…이후 가장 큰 하루 하락'(같은 크기의 마지막 사례가 1년 넘게 전일 때만). 테마와 섹터: 요약 카드 첫 줄 '주도 테마(AI·반도체) 종목은 1년 고점에서 평균 N% 내렸고, 나머지 테마 종목은 평균 M%입니다.'(LEADER_THEMES leaderMembers, 단순 평균, 종목 수는 접힘). 크기 낱말은 계산으로 참일 때만, 매수·매도 지시 없음. (v60.50) verify_by: node scripts/ci-market-story-check.mjs

## v60.49 재무 숫자의 기간 계약 (2026-11-23)

- [x] QA-CLAIM-FUNDAMENTAL-01: 재무 공시의 재무 흐름 문장(fiscal-read buildFiscalRead)과 분기 문장(quarter-read buildQuarterRead·buildWorkingCapitalRead)은 숫자를 claim의 figure로만 찍고, 각 figure는 기간(FY·TTM·Q·SPAN·M6)과 변화의 기준 기간을 가진다. 디스크의 모든 SEC 공시 기업에 대해 문장마다 기간·값·기준 기간이 사실과 맞는다. (v60.49) verify_by: node scripts/ci-sentence-claim-replay-check.mjs
- [x] QA-CLAIM-FUNDAMENTAL-02: 검사기는 기간 없는 금액·비율 figure, 다른 종류 기간을 기준으로 한 변화(FY 대 분기), 한 단계가 아닌 기준(3년 전을 전년으로), 선언 없이 두 기간을 섞은 claim, 데이터가 다른 종류 기간에만 가진 값(4개 분기 PER을 회계연도로)을 각각 오류로 잡는다. (v60.49) verify_by: node scripts/ci-sentence-claim-replay-check.mjs
- [x] QA-CLOCK-SHIFT-01: 벽시계를 읽는 비브라우저 계약 검사는 다음 7일 모든 요일과 가장 가까운 NYSE·KRX 휴장일에도 오늘과 같은 판정을 낸다. (v60.49) verify_by: node scripts/ci-clock-shift-check.mjs
- [x] QA-DATA-COMMIT-SCOPE-01: asset·release manifest에는 데이터 revision 필드가 없고, 데이터 revision은 operations-status.json 한 곳에만 있다. (v60.49) verify_by: node scripts/ci-release-revision-check.mjs && node scripts/ci-operations-contract-check.mjs

## v60.48 v60.48 (2026-11-22)

- [x] QA-v6048-relay-only: v60.48 P2748 배포 스크립트 어디에도 '직접 호출 뒤 릴레이' 줄이 없다. verify_by: node scripts/ci-proxy-continuity-check.mjs
- [x] QA-v6048-panel-chunk: v60.48 AI 패널(src/ui/chat/panel.js)은 번들의 지연 청크이고, AI 컨트롤에 닿기 전에는 받지 않는다. verify_by: node scripts/ci-boot-interaction-check.mjs
- [x] QA-v6048-runner-static-through: v60.48 로컬 QA 실행은 앞 단계가 실패해도 정적 단계를 끝까지 돌고 브라우저 단계만 건너뛴다 (CI는 단계별 중단 유지) verify_by: node scripts/ci-qa-runner-behavior-check.mjs

## v60.47 보유 종목 입력 거부 (2026-11-22)

- [x] QA-HOLDING-REFUSAL-FOLD-FOCUS-01: 닫힌 접힘 안의 입력란이 거부되면 접힘이 열리고 그 칸이 포커스를 받는다. verify_by: node scripts/ci-esm-core-unit-check.mjs

## v60.46 AI 답변 안내 줄 (2026-11-22)

- [x] QA-AI-APP-FIGURES-NOTICE-01: v60.46 앱 자료·도구 결과로 확인된 수치를 보여 주는 AI 답변은 '일반 설명만' 안내를 달지 않고 근거 표시가 '앱 자료 근거'다. 일부 수치를 뺀 답은 '확인된 값만 표시', 모든 수치를 뺀 답만 '일반 설명만'. verify_by: node scripts/ci-ai-intelligence-contract-check.mjs
- [x] QA-AI-NEGATED-SEARCH-01: v60.46 "검색 없이"·"검색하지 말고"·"without search" 같은 부정 구절은 AI 리서치 판정에서 검색 요청(requestedByUser)이 아니고, "검색해줘"·"search"는 여전히 요청이다. verify_by: node scripts/ci-ai-intelligence-contract-check.mjs
- [x] QA-EARNINGS-PERIOD-01: 실적 줄의 예상 대비는 분기 줄에만 붙는다 — 연간·9개월·누적·반기·회계연도 줄은 발표 수치만 보이고, 예상치의 발표 전 확인 시각은 발표 시각보다 늦지 않다. (v60.46) verify_by: node scripts/ci-esm-core-unit-check.mjs && node scripts/ci-event-briefs-check.mjs
- [x] QA-VIX-RISK-SAMPLE-01: VIX 구간 낙폭 줄의 비율과 사례 수는 같은 겹치지 않는 사례에서 나온다 — '겹치지 않는 사례 N개 중 M개'. (v60.46) verify_by: node scripts/ci-market-lean-validation-check.mjs
- [x] QA-CLAIM-UNLINKED-01: 문장 주장 검사는 비교할 사실이 없는 주장을 'unlinked' 경고로 따로 세고, 검증됨으로 보고하지 않는다. (v60.46) verify_by: node scripts/ci-sentence-claim-replay-check.mjs
- [x] QA-TW-TABLE-DATE-01: 대만 월매출의 出表日期는 tableDate(표 생성일)로 저장되고 공시일로 쓰이지 않는다. (v60.46) verify_by: node scripts/ci-tw-monthly-revenue-fixture.mjs
- [x] QA-EARNINGS-SCOPE-01: 부문·항목 매출 줄(구독·로열티·서비스 등)은 회사 전체 매출 예상치와 비교하지 않고 발표 수치만 보인다. (v60.46) verify_by: node scripts/ci-esm-core-unit-check.mjs && node scripts/ci-event-briefs-check.mjs
- [x] QA-AI-VIX-SAMPLE-01: AI의 VIX 구간 기록은 화면과 같은 겹치지 않는 사례의 비율과 개수를 말한다. (v60.46) verify_by: node scripts/ci-ai-intelligence-contract-check.mjs
- [x] QA-MASTERS-SHARED-LINK-01: #masters?manager=<id>는 그 운용사를 연다. 카탈로그가 오기 전에는 '불러오는 중', 목록에 없는 id는 '목록에 없음'을 보이고, 다른 운용사로 바꾸거나 주소를 다시 쓰지 않는다(v60.46). verify_by: node scripts/ci-masters-contract-check.mjs
- [x] QA-MASTERS-VALUE-SCALE-01: 13F 금액 단위 판정은 생산자가 모든 운용사의 전체 행으로 하고 holdings-summary.json의 managers[].verification.valueScaleReview로 게시한다. 화면은 그 상태만 읽고 직접 판정하지 않는다(v60.46). verify_by: node scripts/ci-masters-contract-check.mjs
- [x] QA-13F-DEADLINE-HOLIDAY-01: 13F 마감일은 주말과 등록된 미국 휴장일을 건너 다음 영업일이다(2026-02-14 → 2/17). 등록 표가 없는 해는 주말만 건넌다(v60.46). verify_by: node scripts/ci-masters-contract-check.mjs
- [x] QA-MASTERS-STALE-SUBMISSION-01: 13F 보유가 다음 마감을 넘긴 운용사는 어느 탭에서든 분기 말 칩에 사유(13F-NT면 다른 신고자 보고)가 있고, 보유 신고보다 뒤의 제출이 있으면 그 서식·제출일·분기가 제출일 줄에 있다(v60.46). verify_by: node scripts/ci-masters-contract-check.mjs
- [x] QA-SCORE-BACKTEST-NEFF-01: 시장 점수 백테스트의 유효 표본은 세션 위치로 센 겹치지 않는 창 수이고, 보유기간마다 바닥 30 미만이면 insufficient로 표시된다. verify_by: node scripts/ci-research-model-contract-check.mjs
- [x] QA-SCORE-BACKTEST-RESTATE-01: 시장 점수 백테스트 파일은 과거 행이 실행마다 재계산된다는 것과 재계산 시작 세션을 적는다. verify_by: node scripts/ci-research-model-contract-check.mjs
- [x] QA-COMPANY-CHIP-PAYS-FOR-01: 종목 개요의 관계 칩은 money-flow 연결이면 이름 옆에 무엇에 대한 대금인지 이야기 원문 문구로 보여 주고, 그 문구가 없는 연결에는 아무것도 붙이지 않는다. verify_by: node scripts/ci-company-profile-contract-check.mjs
- [x] QA-CHARTS-HEADER-DRAWN-01: 기술적 분석 머리글의 종가 날짜는 미국 지수 카드가 실제로 그린 마지막 봉의 날짜이고, 카드가 아직 없을 때만 history 종가 날짜다. verify_by: node scripts/ci-domain-parity-check.mjs
- [x] QA-KNOW-SOURCE-URL-01: 날짜 붙은 지식 출처는 그 발표본 주소를 가리킨다(?lv=true·BLS 현재 발표·/latest 금지). 주소 생존은 report-knowledge-source-liveness로 출처 갱신 때 확인한다. verify_by: node scripts/ci-knowledge-corpus-check.mjs
- [x] QA-SCR-RANGE-01: RSI 최소가 최대보다 크면 두 칸이 잘못된 값으로 표시되고, 미리보기와 표는 같은 최소·최대를 쓴다. verify_by: node scripts/ci-esm-core-unit-check.mjs
- [x] QA-SCR-COMPARE-REMOVE-01: 비교 트레이의 종목마다 빼기가 있고, 빼거나 비운 뒤 포커스가 다음 종목이나 비교를 추가한 컨트롤에 있다. verify_by: node scripts/ci-esm-core-unit-check.mjs
- [x] QA-NAV-BACK-FOCUS-01: 메뉴를 연 채 뒤로 가면 메뉴가 닫히고 포커스가 새 화면 제목에 있다. verify_by: node scripts/ci-esm-core-unit-check.mjs
- [x] QA-NAV-BACK-SEARCH-01: 검색 창을 연 채 뒤로 가면 창이 닫히고 포커스가 새 화면 제목에 있다. verify_by: node scripts/ci-esm-core-unit-check.mjs
- [x] QA-CHART-LAYER-RESET-01: 봉 데이터를 받지 못한 주기에서 이전 차트의 레이어 칩과 읽기 줄이 남지 않는다. verify_by: node scripts/ci-esm-core-unit-check.mjs
- [x] QA-SHELF-OPENED-01: 서가는 연 글을 "열어 봄"으로 세고 "읽음"이라고 쓰지 않는다. verify_by: node scripts/ci-esm-core-unit-check.mjs
- [x] QA-SEARCH-IME-ESCAPE-01: 검색 칸에서 한글 조합 중 Escape는 조합 중인 글자만 취소하고 확정한 글자와 결과는 남는다(명령 검색, 스크리너 표에서 찾기). verify_by: node scripts/ci-esm-core-unit-check.mjs (확인 2026-12-06: ci-esm-core-unit-check의 조합 중 Escape 사례 통과)
- [x] QA-PF-REFUSAL-FOCUS-01: 보유 종목 추가의 모든 거부(빈 티커, 수량, 단가, 모르는 티커, 원가 통화, 목표가)가 그 칸에 표시하고 포커스를 옮긴다. verify_by: node scripts/ci-esm-core-unit-check.mjs
- [x] QA-DATA-RUN-CODE-GATES-01: architecture/qa-pipeline.json의 모든 게이트는 inputClass(data·code)를 선언한다(v60.50에 mixed 폐지). 데이터 실행(생산자의 push 전 검사 data-commit·--data-run, 데이터 전용 커밋의 축소 범위 CI)은 data 게이트만 돌리고 그 안의 code 섹션을 건너뛴다. 코드 push CI는 모든 게이트를 돌린다. 클래스 없이 등록된 게이트는 ci-qa-pipeline-contract-check가 거부한다. verify_by: node scripts/ci-qa-runner-behavior-check.mjs && node scripts/ci-qa-pipeline-contract-check.mjs
- [x] QA-OPS-STATUS-NO-CODE-COPY-01: public-data/operations-status.json은 라우트 소유 목록(routes, reconciliation.routeCount)을 싣지 않는다. 발행 계약이 그 필드를 버린다. verify_by: node scripts/ci-operations-status-check.mjs
- [x] QA-OVERLAY-PRODUCER-PATHS-01: data overlay 릴리스는 PRODUCER_WRITTEN_PATHS만 데이터 커밋에서 가져오고 나머지(생성된 지식 파일 포함)는 코드 커밋 그대로다. 그 밖의 경로를 바꾼 커밋은 코드 커밋이다. verify_by: node scripts/ci-release-source-check.mjs
- [x] QA-SCENARIO-STATE-SCREENER-BASIS-01: scenario-state.json의 basis.screenerComputedAt이 만든 screener.json을 가리키고, 테마 1개월 수치의 발행본·다시 계산 비교는 같은 종가·같은 screener.json·보류 아닌 행에서만 한다. verify_by: node scripts/ci-scenario-guidance-fixture.mjs
- [x] QA-FRED-RELEASE-THROTTLE-01: data.json의 FRED 월별 시리즈 중 공식 발표 일정이 있는 10개(CPI 4, PCE 2, 실업률, 고용, 시간당 임금, 소매판매에서 직전 값이 FRED 값인 것)는 발표 사이에 다시 받지 않고 이전 값을 관측일 그대로 잇는다. 발표일에는 08:30 ET부터 12시간 동안 매 실행 받으므로 새 값은 FRED가 올린 뒤 첫 실행에 들어온다. 일정이 없는 FEDFUNDS·HOUST와 일별 시리즈는 매 실행 받는다. macro-history도 같은 규칙(scripts/lib/series-fetch-due.mjs)을 쓴다. verify_by: node scripts/ci-data-audit-contract-check.mjs
- [x] QA-VKOSPI-RETIRED-01: 브라우저는 VKOSPI를 받지 않는다(fetchVkospiDynamic, 실패 상태, DATA_SNAPSHOT.vkospi 시드, VKOSPI 기호 시드 삭제). krDynamic 작업은 네이버 한국 시세만 받는다. 프로듀서도 VKOSPI를 발행하지 않는다: 읽는 화면이 없고 KRX 재배포 권리가 미확정이다(reconciliation 'kr-macro-vkospi-supply'). verify_by: node scripts/ci-runtime-contract-check.mjs
- [x] QA-FAST-QUOTES-CLOCK-01: 데이터 플레인 Worker는 미국(04:00-20:00 ET) 또는 한국 장이 열려 있을 때만 5분마다 시세를 발행하고, 그 밖에는 30분에 한 번(BTC/ETH) 발행한다. 장 판단은 브라우저와 같은 src/app/refresh-session-policy.js를 읽고, 워크플로 4종 실행은 5분 슬롯을 그대로 쓴다 (v60.46). verify_by: node scripts/ci-data-plane-contract-check.mjs
- [x] QA-PROXY-ALLOWLIST-01: AI 프록시 Worker 중계 허용 목록과 브라우저 사본(_AIO_SHARED_WORKER_HOSTS)에 호출처 없는 호스트(공포탐욕 3종, 환율 기준가 2종, 번역 2종, rss2json.com)가 없고, JSON 수용 규칙에도 없다 (v60.46). verify_by: node scripts/ci-proxy-continuity-check.mjs
- [x] QA-HISTORY-TIME-SESSIONLESS-QUOTE-01: 세션 없는 날에 찍힌 스냅샷 시세는 이력 최신 행과 비교하지 않는다(이력은 마지막 세션 값을 유지한다). verify_by: node scripts/ci-history-field-time-contract-check.mjs
- [x] QA-SHARED-AI-READY-PANEL-GLOBALS-01: callSharedAi는 패널 로더가 채팅 전역을 설치한 뒤에 요청을 만든다. 던져진 오류는 게이트에서 멈춤이 아니라 오류로 보인다. verify_by: node scripts/ci-ai-chat-public-route-browser-check.mjs

## v60.45 차트 화면 AI 패널 (2026-11-22)

- [x] QA-AI-CHARTS-PANEL-01: 기술적 분석 화면(#technical, #charts)에서 AI 패널을 열면 입력창과 전송 버튼이 켜져 있고, 모든 라우트에 패널 컨텍스트가 있다. verify_by: node scripts/ci-ai-intelligence-contract-check.mjs

## v60.32 축소 배치와 배포 정지 복구 (2026-11-20)

- [x] QA-CI-ENTITY-WAIT: 종목 화면 품질 검사는 상장 설명의 출처 링크가 나타난 뒤에 개요를 읽는다 (P2688) verify_by: node scripts/ci-entity-quality-browser-check.mjs

## v60.31 리서치 라이브러리 (2026-11-19)

- [x] QA-AI-MAP-01: 산업 지도 › AI 지도(#atlas?mode=aimap)는 세 지도다. 밸류체인은 7층 카드를 위(7층)에서 아래로 쌓고 카드 사이 연결선은 없다. 각 카드의 '공급하는 곳' 한 줄이 그 층이 공급하는 모든 위층과 공급 관계 수(company-graph.v1 supply 엣지, 공급하는 회사의 층 → 사는 회사의 층)를 많은 순으로 적고(위층 공급이 없으면 그 줄이 없다), 아래층으로 가는 관계는 원자료 표 접힘 하나에만 있다(layerUpwardSupply); 위층 이름을 누르면 카드 아래에 기업 쌍, 층을 누르면 그 층 기업, 기업 칩은 종목 개요를 연다. 데이터센터·전력은 공용 그래프 부품(src/ui/components/node-graph.js, 개념 지도와 공유)으로 그린다. 자본순환은 한 회사를 가운데 두고(기본은 거래가 가장 많은 회사, 거래 수 순 회사 버튼, &node= 주소) 왼쪽 들어오는 돈(그 회사가 받는 쪽인 거래, 보증은 의무를 지는 회사 쪽에도), 오른쪽 나가는 약정을 금액 순으로 놓고, 달러 금액만 열 안 막대, GW는 글자로, 양쪽에 모두 있는 상대 회사는 '양쪽에 있음'과 위의 한 줄로 이름을 적는다(capitalFocus); 금액은 기준이 달라 더하지 않는다. 390px에서 세 열은 들어오는 돈 → 회사 → 나가는 약정으로 쌓인다. 주소: &layer=1~7, &map=datacenter|capital, &node=<종목|@비상장|단계>. 접힘은 계산 방법·데이터 출처뿐이다(ci-fold-kind-check atlas-ai-map). 1440·820·390px 라이트·다크에서 가로 넘침과 페이지 오류가 없다(v60.31). verify_by: node scripts/ci-fold-kind-check.mjs && node .claude/skills/verify-aio/scripts/verify-aio.mjs drive learn --viewport desktop, then --viewport phone (AI 지도 step)
- [x] QA-CAPITAL-FLOWS-01: public-data/atlas/capital-flows.json(ai-capital-flows.v1)은 atlas 기준 자료와 따로 둔 날짜 있는 거래 자료다. scripts/ci-capital-flows-contract-check.mjs가 스키마, 모든 엣지의 https 출처·날짜·발표일, 상장 노드 id가 us-listings 또는 company-profiles index에 정확히 존재(비상장은 @), filing|company가 아닌 엣지의 status '보도', 금액의 unit·amountBasis, 평가어·매매 문구 금지를 강제하고, reviewedAt 180일 초과는 실패가 아니라 화면의 '기준일 지남' 칩으로 나오는지 오프라인 문서에 렌더해 확인한다(파일 없음은 통과, 지도는 숨김). 자기 시험 22건(가운데 회사 보기의 양쪽 판정·정렬·막대, 밸류체인 층별 위층 공급 포함)(v60.31). verify_by: node scripts/ci-capital-flows-contract-check.mjs
- [x] QA-AXIS-FACTS-01: 시장 상태 축(추세·시장 폭·변동성·금리·신용·달러와 원자재·환율, 심리·AI·반도체 집중)은 코드가 조립한 서술 문장(read)을 내지 않는다. 판정 이유는 고정 어휘 표(AXIS_REASONS)의 '판정 사유' 근거 행 하나로(유지 시작일·기록 순위·판정에서 제외한 관측일은 괄호 안 값), 최근 흐름은 '최근 흐름 (5거래일)' 행으로, 드문 코스피 움직임은 변동성 축의 '한국 (미국 종가 판정과 별도)' 행으로, 브렌트·WTI 보류 때는 '브렌트' 행으로 남는다. 판정 규칙은 그대로라 history.json 420개 세션 전부에서 각 축의 state·flip·flipDistances와 기존 evidence 행이 작업 전과 같다(v60.31). verify_by: node scripts/ci-scenario-guidance-fixture.mjs && node scripts/ci-regime-scenarios-fixture.mjs && node scripts/ci-metric-consistency-check.mjs && node scripts/ci-esm-core-unit-check.mjs
- [x] QA-AXIS-FACTS-02: 시장 상태 축 행의 '지금 읽기' 카드, 시장 폭 상단 줄(#breadth-read), 매크로의 공유 축 카드(금리·신용·유가·달러)는 '판정 사유' 값을 보여 주고 같은 값을 근거 표에서 두 번 적지 않는다. 문장이 없어도 1440·390px에서 가로 스크롤과 콘솔 오류가 없다(v60.31). verify_by: node .claude/skills/verify-aio/scripts/verify-aio.mjs drive market --viewport desktop, then --viewport phone; drive macro at both viewports
- [x] QA-BREADTH-FACE-01: 시장 폭은 판정(#breadth-state, 판정 사유 #breadth-read) → 반대 근거 한 줄(#breadth-counter, 판정이 선 쪽의 반대편에 있는 지표의 제목과 값, 없으면 숨김) → 판정이 바뀌는 조건과 거리(#breadth-flip) → AI 읽기(#breadth-screen-reading) → 그룹별 지표 행 9개(.bb-rows > .ind-row, 접힘 없음: 값·기준선 구간·가장 가까운 기준선까지·5/20일 변화) → 차트 9개 순서다. 축의 관측값·임계 거리·규칙·S&P 500 구성 종목 수치는 #breadth-raw, 신고가·신저가·급등락 종목 목록은 차트 아래 raw-table 접힘, 지표 정의와 시장 폭 원리는 #breadth-method에 있다. scripts/ci-fold-kind-check.mjs SCREENS.breadth가 v60.30 구조(기준 noteFold, 나머지 지표 보기, 종목 보기, deepDiveFold)에서 실패한다(v60.31). verify_by: node scripts/ci-fold-kind-check.mjs && node .claude/skills/verify-aio/scripts/verify-aio.mjs drive market --viewport desktop, then --viewport phone (시장 폭 접힘 종류 집계 step)
- [x] QA-SENTIMENT-FACE-01: 투자 심리는 공용 심리 판정(시장 상태 참고 행, #sentiment-state·판정 사유 #sentiment-read) → 상태어 집계 한 줄(#sentiment-synthesis, 문장 없음) → 반대 근거 또는 같은 쪽이 아닌 지표(#sentiment-counter) → 공포·탐욕 위치 막대 → AI 읽기(#sentiment-screen-reading) → 지표 행 4개(#sentiment-card-grid > .ind-row: 값·상태어·다음 경계까지·변화·경계 규칙) → 지표 추이 차트 → 지수별 가격 온도(타일·순위 막대·2년 차트는 본문, 과거 결과는 raw-table) 순서다. 카드 모델은 src/domain/market/sentiment/sentiment-model.js(buildSentimentModel·sentimentCounter·termRatioDistance)이고 AAII는 공용 시장 입력(inputs.js regimeMarketInput aaii, data.json marketSurveys.aaii)에서 읽는다. 접힘은 #sentiment-raw·#sentiment-method·온도 raw-table·데이터 출처뿐이며 ci-fold-kind-check SCREENS.sentiment가 v60.30 구조에서 실패한다(v60.31). verify_by: node scripts/ci-fold-kind-check.mjs && node scripts/ci-screen-reading-check.mjs && node .claude/skills/verify-aio/scripts/verify-aio.mjs drive market --viewport desktop (투자 심리 접힘 종류 집계 step)
- [x] QA-CHART-SCALE-01: 오늘 지수 줄의 5분봉 캔들은 각자의 시각 슬롯(9:30=0, 16:00=78)에 그려진다. 시세 제공처가 값 없이 보낸 구간은 비워 두고, 16시 종가 봉은 카드 오른쪽 끝에 있다. 기술적 분석 일봉 카드는 카드 폭을 채우고 가격 축이 라벨 폭(약 52px)이며 로고가 없고, 같은 줄 카드의 차트가 같은 선에서 같은 높이로 시작한다. 캔들 차트 가격 축은 라벨이 잘린 눈금을 그리지 않는다(v60.31). verify_by: node scripts/ci-chart-scale-browser-check.mjs && node scripts/ci-esm-core-unit-check.mjs
- [x] QA-CHART-SCALE-02: Worker 프록시는 종가가 절반 넘게 null인 Yahoo chart 응답을 받으면 캐시하지 않는 일회용 키로 한 번 다시 요청해 온전한 응답을 돌려주고, 그래도 비어 있으면 no-store로 내보낸다. 온전한 응답은 상위 요청 한 번, max-age 120 그대로다(v60.31). verify_by: node scripts/ci-worker-relay-check.mjs
- [x] QA-CHART-OVERLAP-01: 캔들 차트(기술적 분석 지수 카드·분석 자리)의 마지막 봉은 매물대 막대 왼쪽에 그려지고, 현재가·기준선 값은 가격 축 라벨이 아니라 플롯 안 태그로 그려져 눈금 숫자와 겹치지 않으며 태그끼리도 겹치지 않는다(v60.31). verify_by: node scripts/ci-chart-scale-browser-check.mjs
- [x] QA-CHARTS-PAGE-01: 기술적 분석(#page-charts)은 종목 검색(#charts-search-open) → 시장 지수 보기(일봉·지수 추세를 합친 카드 6장: 나스닥100·S&P 500·반도체·러셀2000은 ETF 일봉 캔들, 코스피·코스닥은 종가 선) → 대표 종목 보기(행마다 추세 단어, 누르면 분석 자리에 열림) → 분석 자리(#stock-chart-section, 페이지에 하나, 기본 SPY) 순서다. 카드 판정 단어는 분석 자리와 같은 분류기(src/domain/technical/trend-state.js trendOfBars)에서 나오고 카드 접힘은 원자료 표 하나다. 검색 결과·대표 종목 행·카드의 '분석 열기'는 같은 화면 분석 자리에 열리고 주소는 #charts?sym=<SYM>이 된다(v60.31). verify_by: node scripts/ci-architecture-browser-check.mjs && node scripts/ci-fold-kind-check.mjs && node .claude/skills/verify-aio/scripts/verify-aio.mjs drive charts --viewport desktop, then --viewport phone
- [x] QA-CHARTS-STOCKS-01: 대표 종목 보기는 시장 지수와 같은 카드 부품(src/ui/components/market-candles.js createChartCards)으로 종목마다 카드 하나를 'S&P 500 비중 상위'·'오늘 크게 움직인 종목' 묶음에 그린다: 판정 단어·사실 한 줄·칩·일봉 차트·원자료 표 접힘·분석 열기. 보기가 닫혀 있을 때는 종목 일봉을 요청하지 않고, 카드가 화면에 들어올 때만 요청하며 동시에 4개를 넘지 않는다. 일봉이 없는 종목은 빈 차트 없이 '11/18 종가 기준 일봉 값 없음'과 판정 '값 없음'을 보인다. 같은 줄 카드의 차트 시작선이 1px 안에서 맞고, 그린 카드는 마지막 봉·가격 태그 단언을 지킨다. 스크리너 수치 표는 보기 맨 아래 원자료 표 접힘이다(v60.31). verify_by: node scripts/ci-chart-scale-browser-check.mjs && node .claude/skills/verify-aio/scripts/verify-aio.mjs drive charts --viewport desktop, then --viewport phone
- [x] QA-CHARTS-PAGE-02: 종목 허브 탭은 개요·재무 공시 두 개이고 차트 탭이 없다. 허브 줄의 '기술적 분석에서 보기'는 그 종목을 기술적 분석 분석 자리에 연다. 옛 주소 #technical, #technical/<SYM>, #technical?sym=<SYM>과 showPage('technical')·openMarketChart·명령 검색의 차트 열기는 모두 기술적 분석의 그 종목으로 열리고 주소는 #charts?sym=<SYM>로 정리된다. #page-technical은 빈 껍데기이고 technical은 charts의 파생 보기다(v60.31). verify_by: node scripts/ci-entity-deep-link-browser-check.mjs && node scripts/ci-entity-quality-browser-check.mjs && node scripts/ci-esm-core-unit-check.mjs && node .claude/skills/verify-aio/scripts/verify-aio.mjs drive stock --viewport desktop
- [x] QA-MACRO-FACE-01: 매크로(macro)와 금리와 환율(fxbond)에서 접히는 것은 원자료 표(raw-table)·계산 방법(method)·데이터 출처(sources)뿐이다. scripts/ci-fold-kind-check.mjs SCREENS에 macro(macro-board, indicator-face, index-earnings, macro-chapters, release-zone-bar, gauge-bar, screen-reading, page-sources)와 fxbond(macro-board, krw-read, indicator-face, page-sources)가 들어 있고 index.html #page-macro·#page-fxbond 구간은 outer-close 주석까지 읽힌다. v60.30 코드(6요인 축 행, 지표 묶음, data-view-open 셸, 수익률 곡선 안내, 카드별 지표 정의 noteFold, 요인 원리 deepDiveFold, 자산배분 원리)에서는 실패한다(v60.31). verify_by: node scripts/ci-fold-kind-check.mjs
- [x] QA-MACRO-FACE-02: 매크로 요약의 6요인과 금리와 환율의 원·엔 요인은 접히지 않는 지표 행(article.ind-row.macro-axis: 제목·상태 칩·대표 수치·기준까지, 그 아래 판정 사유와 판정이 바뀌는 조건 두 줄, 게이지와 시나리오 버튼)이다. 성장·물가·정책 축의 해석 문장(read)은 고정 어휘 MACRO_AXIS_REASONS의 판정 사유 행으로 바뀌었고, history.json 420세션 × 2개 매크로 입력 × 3축 = 2,520 판정에서 상태·flip·헤드라인·게이지·기존 근거가 바뀌지 않는다. 지표 정의·원리는 페이지 끝 계산 방법 접힘 하나(#macro-method, #rates-method)에 있고, 1440·820·390px 라이트·다크에서 가로 넘침과 콘솔 오류(외부 CORS 제외)가 없다(v60.31). verify_by: node scripts/ci-architecture-browser-check.mjs (macro/fxbond 단계) && node .claude/skills/verify-aio/scripts/verify-aio.mjs drive macro --viewport desktop, then --viewport phone
- [x] QA-PRINCIPLES-LIBRARY-01: 시장 상태·시장 폭·투자 심리·매크로·금리와 환율의 계산 방법 접힘은 계산(무엇을 재는지·판정 기준·학술 근거)만 두고, 지표의 원리는 리서치 라이브러리 글 하나로 연결한다(principle-link.js principleLink, data-aio-principle). src/domain/content/indicator-notes.js의 모든 주소가 분석 노트(learning-core lessonById) 또는 원리 레슨(lesson-library.json)으로 풀리고, 다섯 화면 모듈(sentiment-board, breadth-board, market-regime, macro-board, stress-outcomes)은 principleLink를 쓰며 '전문가 해석'·'다른 축과의 연결' 같은 교육 블록을 갖지 않는다. v60.30 코드(axis-deep-dives.js·board-deep-dives.js의 원리 블록을 화면에 그림)에서는 실패한다(v60.31). verify_by: node scripts/ci-codex-structure-regression-fixture.mjs
- [x] QA-SCREEN-READING-01: 시장 상태·시장 폭·매크로의 AI 읽기 사실 묶음은 화면과 같은 해석(interpretationFromArtifacts)의 축 제목·상태 라벨·근거·전환 조건·기준일만 쓰고 축의 read 문장과 (참고) 근거는 넣지 않으며, 같은 사실이면 같은 key라 다시 부르지 않는다(검증 통과본 재사용, 검증 실패 key는 재호출 없음, 공급자 실패는 key당 3회까지). 검증은 묶음에 없는 수치·날짜, 묶음과 다른 상태 라벨, 매수·매도 지시, % 확률, 지시문 표시 누출, 한국어 아님, 400자 초과만 막고 근거 얇은 해석은 경고만 남긴다(v60.31). verify_by: node scripts/ci-screen-reading-check.mjs
- [x] QA-SCREEN-READING-02: 화면은 검증된 읽기의 basis가 지금 보여 주는 종가(regime asOf)와 같을 때만 판정 바로 아래 접지 않은 한 문단으로 그리고(textContent, 'AI 읽기'·M/D 종가 기준), 아니면 호스트를 비우고 숨긴다. data.json에 screenReadings가 없어도 콘솔 오류 없이 빈 자리로 남는다 — 1440·390px에서 확인(v60.31). verify_by: node .claude/skills/verify-aio/scripts/verify-aio.mjs registry, then open #signal and #breadth at 1440 and 390 px after the next refresh-data run publishes data.json screenReadings
- [x] QA-SCREEN-TASKS-01: 화면마다 독자가 할 수 있는 일을 실제 브라우저에서 확인한다: 첫 화면에서 판정 단어가 보이고, 접힘을 모두 닫은 채로 판정 근거가 읽히며, 보이는 접힘의 이름은 원자료 표·계산 방법·데이터 출처로 시작하고 키보드로 열리고, 보기 탭마다 내용이 다르고, 390px에서 가로로 넘치지 않고, 화면의 제 일(기술적 분석: 종목을 검색해 그 종목 제목 아래 차트가 열린다)이 된다. 요소의 id·class·위치는 확인하지 않는다. v60.30 화면(종류 이름 없는 접힘)에서는 실패한다(v60.31). verify_by: node scripts/ci-screen-tasks-browser-check.mjs
- [x] QA-FOLD-KIND-01: 시장 상태(signal)에서 접히는 것은 원자료 표(raw-table)·계산 방법(method)·데이터 출처(sources) 세 종류뿐이고 각 <details>는 data-fold-kind를 단다. scripts/ci-fold-kind-check.mjs가 SCREENS 레지스트리의 렌더 모듈과 index.html #page-signal 구간을 정적으로 읽어 표시 없는 접힘·허용 밖 종류·다른 접힘 제작 함수(noteFold, deepDiveFold)를 실패시키며, v60.30 코드(축 행·판정 근거·조합 접힘)에서는 실패한다(자기 시험 9건 포함, v60.31). verify_by: node scripts/ci-fold-kind-check.mjs
- [x] QA-SIGNAL-FACE-01: 시장 상태 지금 보기의 첫 카드는 판정(#regime-overall) → 합계 막대(#regime-tally) → 6개 지표 행(#regime-board, 합계 순서, article.ind-row 두 줄: 제목·상태 칩·대표 수치·기준까지, 그 아래 판정이 바뀌는 조건) → 5거래일 전 비교(#regime-previous)이고, 주도주 줄(#regime-leaders) → AI 읽기 → 참고 지표 2개(#regime-board-watch) → 지표 추이(#regime-history) → 1년 중 위치 → 같이 놓고 보면 → 엇갈리는 조합·가격 조건이 이어진다. 판정 사유와 축 관측값은 #regime-raw 하나, 계산 방법은 #regime-method에 있다. 1440·820·390px 라이트·다크에서 가로 넘침과 콘솔 오류가 없다. verify_by: node scripts/ci-regime-scenarios-fixture.mjs && node .claude/skills/verify-aio/scripts/verify-aio.mjs drive market --viewport desktop, then --viewport phone (fold census step)
- [x] QA-STOCK-COMPANY-01: 종목 개요(#page-ticker)는 이름·가격 줄·회사 한 줄 아래 사업(무엇을 파나·누구에게 파나·매출을 움직이는 것, 이야기가 없으면 분류·섹터·업종만) → 밸류체인 안의 자리(AI 지도 층, 사 주는 곳·공급하는 곳·겨루는 곳, 회사가 당사자인 자본순환과 보도 표시, AI 지도에서 보기 하나; 지도 밖 회사는 한 줄) → 재무 한눈에(매출 성장·순이익률·잉여현금흐름·현금과 부채, 숫자와 고정 상태어, 재무 공시로 가는 버튼) → 내 메모 순서다. 접힘은 원자료 표·계산 방법·데이터 출처뿐이고 가격 차트는 없다(기술적 분석에서 보기 링크 하나). 재무 공시는 최근 실적 발표 요약을 펼친 채 위에 두고 발견 사항을 행으로 펼치며 같은 세 종류만 접는다(v60.31). verify_by: node scripts/ci-screen-tasks-browser-check.mjs --only ticker && node scripts/ci-fold-kind-check.mjs && node scripts/ci-section-visual-contract.mjs

## v60.30 문장 claim 계약 (2026-11-18)

- [x] QA-CLAIM-REPLAY-01: 브리핑 지난 24시간(day-account)의 모든 수치·날짜·판정 단어와 시장 읽기 진술 11종(narrow-rally, broad-rally, broad-weakness, broad-derisking, index-defended, tech-leads, tech-lags, credit-widening, credit-stress, vix-inversion, vix-spike)은 claim(src/domain/shared/claim.js)에서만 문장이 되고, 저장된 모든 세션(history.json 약 420개, 크래시 재생 고정 종가 중 history에 없는 세션, 발행된 market-day.json)에서 검사기가 사실과 대조해 0건이다(v60.30). verify_by: node scripts/ci-sentence-claim-replay-check.mjs
- [x] QA-CLAIM-REPLAY-02: 검사기 자체 시험: 결함 유형 a(최상급·순위), b(참여 단어가 지수 방향을 거스름), c(크기 단어와 moveGrade), d(인쇄된 값과 기준선), e(라벨 없는 수치·claim 없이 인쇄된 수치), f(asOf와 자료 날짜)마다 거짓 claim 하나를 잡아야 통과한다(v60.30). verify_by: node scripts/ci-sentence-claim-replay-check.mjs
- [x] QA-CLAIM-REPLAY-03: 변환된 파일의 한글 템플릿 리터럴이 숫자 서식 함수를 직접 끼워 넣는 곳은 day-account.js 0, market-read.js 297(미변환 진술)에서 늘지 않는다(v60.30). verify_by: node scripts/ci-sentence-claim-replay-check.mjs
- [x] QA-CLAIM-LARGEST-01: 브리핑 가격 이야기의 '가장 큰 변화(X)'는 같은 가족 중 자기 변동성 대비 가장 큰 움직임을 가리킨다(v60.30). verify_by: node scripts/ci-sentence-claim-replay-check.mjs
- [x] QA-CLAIM-VIXSPIKE-01: 시장 읽기의 VIX 5일 문장은 VIX 자기 변동성으로 큰 움직임일 때만 '급등'이라 쓴다(v60.30). verify_by: node scripts/ci-sentence-claim-replay-check.mjs
- [x] QA-CLAIM-VIXINV-01: VIX 역전 진술은 인쇄된 VIX가 인쇄된 3개월 VIX보다 높을 때만 나온다(v60.30). verify_by: node scripts/ci-sentence-claim-replay-check.mjs
- [x] QA-CLAIM-THRESHOLD-01: 기준 아래·위라고 말하는 시장 읽기 수치는 기준과 같은 숫자로 찍히지 않는다(v60.30). verify_by: node scripts/ci-sentence-claim-replay-check.mjs
- [x] QA-PEER-TABLE-BASIS-01: 재무 공시의 같은 테마 기업 비교표는 매출 성장·순이익률을 종목 요약·스크리너와 같은 최근 4개 분기 기준으로 쓰고(그룹 70% 이상이 분기 자료를 가질 때), 행마다 'M/D까지 4개 분기' 또는 회계연도를 기준 열에 한 번 적는다(v60.30). verify_by: node scripts/ci-fiscal-quality-fixture.mjs
- [x] QA-EXT-QUARTER-BASIS-01: 확장 SEC 원장(sec-fundamentals-extended.json)의 압축 기록은 관측 배열 대신 8개 분기 문자열(quarterHistory, quarterlyHistory 출력)을 남기고, 확장 행의 순이익률·매출 성장은 코어 행과 같은 최근 4개 분기 기준을 쓴다(v60.30). 다음 프로듀서 실행부터 다시 읽힌 발행사에 붙는다. verify_by: node scripts/ci-data-pipeline-contract-check.mjs
- [x] QA-SEC-MAP-ACCESSOR-01: SEC fiscal-history 지도(issuerSic, debtBasis, debtCurrent)는 src/ui/components/fiscal-read.js만 root에서 읽고, 다른 컴포넌트는 issuerSic / debtBasisFor / debtCurrentFor를 쓴다(v60.30). verify_by: node scripts/ci-fiscal-quality-fixture.mjs
- [x] QA-NETCASH-CURRENT-PORTION-01: 순현금 주석은 부채 개념의 실제 범위를 따른다: 유동분 없는 비유동 개념만 '1년 안에 갚을 몫이 빠져 있다'고 하고, LongTermDebt 등 합계는 그 몫이 포함됐다고 하며, debtCurrent 지도가 없는 아티팩트에서는 그 몫을 말하지 않는다(v60.30). verify_by: node scripts/ci-data-pipeline-contract-check.mjs && node scripts/ci-fiscal-quality-fixture.mjs
- [x] QA-PF-HOLD-PLAIN-01: 포트폴리오 백테스트·위험·원장 성과의 보류 문구는 무엇이 없어 계산하지 않았는지와 무엇을 하면 되는지를 한 문장으로 쓰고, 보류·인증·leg·영문 코드 같은 내부 용어는 앞면에 없다(위험 패널은 계산 식별자 접힌 칸에만)(v60.30). verify_by: node scripts/ci-pipeline-semantics-check.mjs
- [x] QA-BOOT-PORTFOLIO-PANELS-01: 포트폴리오 전용 패널 계약(위험 입력 조립, 원장·계좌 성과, 선언 패널, 기준 통화 평가액, 백업 묶음)과 매매일지 도메인은 부팅 모듈 집합 밖(lazyOnlyInputs)에 있고 포트폴리오 화면 브리지(portfolio-screen-bridges.js)와 함께 설치된다(v60.30). verify_by: node scripts/ci-boot-bundle-budget-check.mjs
- [x] QA-MACRO-CREDIT-NEUTRAL-01: 매크로 신용 가지의 중립 문장은 빠진 양호 조건을 값·기준과 함께 말하고, 5거래일 변화를 '작다'고 부르지 않는다(v60.30). verify_by: node scripts/ci-scenario-guidance-fixture.mjs
- [x] QA-MACRO-EARN-BREADTH-01: 매크로 S&P 500 이익 전망 게이지 캡션은 측정(이익 전망 수정 건수)과 기간(4주)을 % 옆에 붙인다(v60.30). verify_by: node scripts/ci-esm-core-unit-check.mjs
- [x] QA-MACRO-NESTED-PAREN-01: 매크로 생성 문장(물가 챕터·물가 방향·물가 축)에 괄호 안의 괄호가 없고, 13개월 연율은 빠진 달과 기준월을 같은 괄호 안 절로 말한다(v60.30). verify_by: node scripts/ci-esm-core-unit-check.mjs && node scripts/ci-sentence-join-check.mjs
- [x] QA-MACRO-CHAPTER-REPORT-01: 매크로 챕터 '관련 보도'는 그 장 주제 자체에 대한 한국어 제목 기사만 보이고, 다른 주제(암호화폐·반도체·인수·실적·종목) 기사나 번역 없는 기사는 붙지 않는다(v60.30). verify_by: node scripts/ci-esm-core-unit-check.mjs
- [x] QA-MARKET-TEXT-01: 브리핑 업종 이야기의 '가장 많이 내린/오른 종목'은 업종 사실의 leaders이고, leaders가 없으면 최상급 없이 '크게 움직인 주요 종목'으로 쓴다(v60.30). verify_by: node scripts/ci-esm-core-unit-check.mjs
- [x] QA-MARKET-TEXT-02: 주간 실적 일정 제목은 S&P 500 비중 숫자를 '(S&P 500 비중 …%)' 라벨 안에 둔다(v60.30). verify_by: node scripts/ci-domain-parity-check.mjs
- [x] QA-MARKET-TEXT-03: 투자 심리의 VIX 기간 구조 문장은 '비율'로 부르고 적힌 값 기준으로 아래/닿음/넘음을 말한다(v60.30). verify_by: node scripts/ci-esm-core-unit-check.mjs
- [x] QA-MARKET-TEXT-04: 지수별 가격 온도는 수집 실패로 유지된 본문이 그 시장의 최신 완료 세션 종가면 '갱신 지연'을 붙이지 않는다(v60.30). verify_by: node scripts/ci-esm-core-unit-check.mjs
- [x] QA-MARKET-TEXT-05: 시장 폭 참여 문장은 비율 수준을 '참여가 넓다'로만 말하고, 지수 20일 방향이 있으면 그 조합을 사실대로 쓴다(v60.30). verify_by: node scripts/ci-esm-core-unit-check.mjs
- [x] QA-SCR-UNRANKED-01: 순위가 없는 시장을 고르면 '조건 통과만'이 켜져 있어도 전체 목록이 순위 없이 표시되고, 순위 칸은 비며, 사용자의 다른 필터는 유지된다(v60.30). verify_by: node scripts/ci-screener-presentation-check.mjs
- [x] QA-SCR-HOLD-ONCE-01: 순위 보류 시장의 이유는 머리말에서 한 번(시장·날짜는 종가 표시가 맡음), 표 상태 줄에서 짧게 한 번 말한다(v60.30). verify_by: node scripts/ci-screener-presentation-check.mjs
- [x] QA-SCR-FACTOR-FOLD-01: 스크리너 근거 보기의 팩터 행 겉면은 이름과 점수만, 팩터 정의는 아래 접힘에 '이름 — 정의'로 둔다(v60.30). verify_by: node scripts/ci-screener-presentation-check.mjs
- [x] QA-TICKER-RANGE-ZONE-01: 종목 개요 위치 칸 칩은 범위 하단·중간·상단으로 잰 것을 말하고 우호·부담 같은 판정 단어를 쓰지 않는다(v60.30). verify_by: node scripts/ci-esm-core-unit-check.mjs
- [x] QA-PF-CLOSE-ONCE-01: 포트폴리오 요약 줄은 모든 보유 종목이 종가 평가일 때 종목 수를 다시 말하지 않고 '모두 M/D 종가 기준'으로 쓴다(v60.30). verify_by: node scripts/ci-pipeline-semantics-check.mjs --only portfolio
- [x] QA-PF-CLOSE-DAY-01: 종가로 평가한 보유 종목의 오늘 칸은 그 종가의 전 거래일 대비 변화를 날짜와 함께 보인다(머리의 오늘 합계는 실시간 시세만)(v60.30). verify_by: node scripts/ci-pipeline-semantics-check.mjs --only portfolio
- [x] QA-PF-DUP-PLAIN-01: 중복 종목 창은 '수량 N주, 매수 단가 X'로 쓰고 상장 통화와 다를 때만 통화를 말하며, 통화 빈칸은 상장 통화로 읽어 합치기를 판단한다(v60.30). verify_by: node scripts/ci-pipeline-semantics-check.mjs --only portfolio
- [x] QA-SEARCH-DEF-FLOOR-01: 명령 검색은 두 글자 질의에 정의·본문만 맞는 용어·리서치를 내지 않는다(이름·별칭 일치는 그대로)(v60.30). verify_by: node scripts/ci-search-surface-contract.mjs
- [ ] QA-TOUCH-LINK-01: 공용 이동 링크(.flow-next-link)와 종목 개요 근거 링크(.stock-read-point-link)는 375px에서도 --touch-min(24px) 이상이다(v60.30). verify_by: node scripts/ci-ui-render-hygiene-check.mjs

## v60.29 AI 답변 게시 결함 (2026-11-18)

- [x] QA-AI-6028-WHOLE: 웹검색 답변에 잘린 문장·여는 괄호 없는 링크 꼬리·본문 없는 머리 줄이 게시되지 않는다(v60.29). verify_by: node scripts/ci-ai-intelligence-contract-check.mjs
- [x] QA-AI-6028-DERIVED: 근거 있는 피연산자로 맞게 계산한 수치(배당수익률 등)는 계산값으로 게시되고, 뺀 수치 문장은 안내 줄이 종류와 개수로 알린다(v60.29). verify_by: node scripts/ci-ai-intelligence-contract-check.mjs
- [x] QA-AI-6028-PER-CTX: 종목 화면 PER·배당 질문의 AI 맥락에 화면과 같은 PER 산식(종가·기준일·EPS 기준·Forward PER 예상치 날짜)과 행의 배당 필드가 실린다(v60.29). verify_by: node scripts/ci-ai-intelligence-contract-check.mjs
- [x] QA-AI-6028-DIV-LIVE: 다음 스크리너 생산 뒤 KO 행에 dividendTtm·dividendYieldPct가 있고, 종목 화면 배당 질문 맥락에 '배당수익률 …%(최근 완료 종가 기준)'가 나온다(v60.29). verify_by: node -e "const d=require('./public-data/screener.json').data.KO;console.log(d.dividendTtm,d.dividendYieldPct,d.dividendLastExDate,d.dividendCount12m)"
- [x] QA-AI-6028-VISUAL: 배당·PER처럼 밸류에이션만 묻는 AI 답변에는 분기 매출 그림이나 기본 주가 그림이 붙지 않는다(v60.29). verify_by: node scripts/ci-ai-intelligence-contract-check.mjs
- [x] QA-MASTERS-6028-QUARTER: 13F 계약 검사는 분기별 행 합계가 아니라 운용사별 보유·비교 행 존재와 내부 일치를 본다(v60.29). push 뒤 레인이 2026-09-30 분기를 게시하는지 확인한다. verify_by: node scripts/ci-masters-contract-check.mjs
- [x] QA-INTEGRATION-6028-PARITY: 기술 리스크의 이동평균 이탈은 추세 판정과 같은 선 근처 폭을 쓰며, 레거시 골든과 달라지는 시나리오(zero_volume_70)는 일치 검사에 선언돼 있다(v60.29). verify_by: node scripts/ci-domain-parity-check.mjs
- [x] QA-LIB-6028-ROUTE: 리서치 화면(산업 지도·개념·대가)의 열린 문서는 그 화면 hash 질의에만 있고, 다른 화면으로 가면 주소에 남지 않는다. 옛 ?mode=…#atlas 링크는 진입 때 한 번 읽힌다(v60.29). verify_by: node scripts/ci-knowledge-corpus-check.mjs
- [x] QA-LIB-6028-LAYERS: 산업 지도 가치사슬 7층이 기업 이야기 층(단일 표)에서 기업을 읽고, 모델 층을 포함해 빈 층이 없다(v60.29). verify_by: node scripts/ci-atlas-contract-check.mjs
- [x] QA-LIB-6028-GLOSSARY: 화면 어휘 목록과 스크리너 컬럼 라벨이 모두 조립된 용어 사전에 있거나 대응·평이 선언이 있다(v60.29). verify_by: node scripts/ci-glossary-vocabulary-check.mjs
- [x] QA-TEXT-6028-JOIN: 제품 코드의 한국어 문장 잇기에서 '.,'·'..'가 생기는 정적 패턴이 없다(다른 스레드 pending 목록 제외, 목록은 줄기만 함)(v60.29). verify_by: node scripts/ci-sentence-join-check.mjs
- [x] QA-PF-6028-KRKEY: 한국 보유 종목은 논지 점검·오늘 내 종목·점검·백테스트에서 상장 심볼(.KS/.KQ) 행으로 읽힌다(v60.29). verify_by: node scripts/ci-pipeline-semantics-check.mjs
- [x] QA-PF-6028-MERGE: 같은 종목 재추가는 합치기/바꾸기, 통화가 다르면 합치기 거부, 가져오기 중복 행은 합쳐져 알림에 표시(v60.29). verify_by: node scripts/ci-pipeline-semantics-check.mjs
- [x] QA-PF-6028-BAND: 기술 리스크의 이평 이탈은 추세 판정과 같은 선 근처 범위(ADR 1배) 밖에서만 센다(v60.29). verify_by: node scripts/ci-pipeline-semantics-check.mjs
- [x] QA-PF-6028-BTKO: 백테스트 결과에 영어·내부어가 없고 비교 지수 최고/최저 연도·최대 낙폭과 시작 비중 줄이 있다(v60.29). verify_by: node scripts/ci-pipeline-semantics-check.mjs
- [x] QA-PF-6028-RF: 무위험 수익률 칸에 SOFR 값·날짜 넣기 버튼이 있고 누를 때만 입력으로 저장된다(v60.29). verify_by: node scripts/ci-pipeline-semantics-check.mjs
- [x] QA-PF-6028-COPY: 포트폴리오 환율·계좌 성과·추세 문구에 실제와 다른 설명, '..', '.,', 같은 숫자 반복이 없다(v60.29). verify_by: node scripts/ci-pipeline-semantics-check.mjs
- [x] QA-SCR-6028-BASIS: 스크리너 행의 순이익률·매출 성장이 PER과 같은 최근 4개 분기 기준(없으면 FY)이고 기준·종료일을 발행하며, 표·검사창·동종 비교가 그 기준을 적는다(v60.29). verify_by: node scripts/ci-data-pipeline-contract-check.mjs && node scripts/ci-screener-presentation-check.mjs
- [x] QA-SCR-6028-DIVIDEND: 스크리너 행의 dividendTtm·dividendYieldPct·dividendLastExDate·dividendCount12m·dividendBasis가 최근 365일 배당락 이벤트와 맞고(0~40%), 이벤트 요청이 없거나 기간이 1년이 안 되면 비어 있다(v60.29). verify_by: node scripts/ci-data-pipeline-contract-check.mjs && node scripts/validate-screener-artifact.mjs public-data/screener.json
- [x] QA-SEC-6028-DEBT: SEC 장기부채는 리스 포함 계정만 쓰는 기업도 채우고, 한 시계열은 한 기준을 지키며, 부분 합계·채권별 개념은 기준이 되지 않는다(v60.29). verify_by: node scripts/ci-data-pipeline-contract-check.mjs
- [x] QA-SEC-6028-DEBT-LIVE: 다음 SEC 재정규화 뒤 AVGO 최근 회계연도 장기부채가 비어 있지 않고, 최근 연도 장기부채가 있는 발행사가 491/795보다 늘며, debtBasis 맵에 리스 포함 기업이 나타난다(v60.29). verify_by: node -e "const d=require('./public-data/sec-fiscal-history.json');const n=Object.values(d.data).filter(s=>s.split(';').at(-1).split(':')[6]!=='').length;console.log(n,Object.keys(d.data).length,d.data.AVGO.split(';').at(-1),Object.keys(d.debtBasis||{}).length)"
- [x] QA-SEC-6028-DEBT-UI: sec-fiscal-history.json의 debtBasis 맵이 재무 공시 화면까지 이어진다: 리스 포함 기업은 연간 금액표 열·순현금 줄·스톡 렌즈가 '장기부채(리스 포함)'로, 한계 문구가 금융리스 포함으로 바뀌고, 맵에 없는 종목은 '장기부채'와 리스 제외 문구를 유지한다(v60.29). verify_by: node scripts/ci-fiscal-quality-fixture.mjs
- [x] QA-THEMES-6028-ASOF: 기준일 칩은 글자를 자르지 않고, 시장 접두어가 붙은 세션 칩 최장 형태가 ASOF_MAX 안에 들며 '반영 전'으로 끝난다(v60.29). verify_by: node scripts/ci-esm-core-unit-check.mjs
- [x] QA-THEMES-6028-CRITERIA: 테마 단계 표 '기준 충족'은 늦게 온 컨센서스·실적 달력으로 다시 그려지고, 미확인 기준을 셀에 적으며, 로드 중에는 그 열로 정렬하지 않는다(v60.29). verify_by: node scripts/ci-esm-core-unit-check.mjs && node scripts/ci-scenario-guidance-fixture.mjs
- [x] QA-THEMES-6028-TWREV: 대만 월매출 문장은 전부 늘면 '모두', 하나도 없으면 '없습니다'로 쓰고 'N개사 중 N개사'를 쓰지 않는다(v60.29). verify_by: node scripts/ci-tw-monthly-revenue-fixture.mjs
- [x] QA-TICKER-6028-THEME: 종목 화면의 가격 줄·시장 연결 줄·테마 링크가 primary-theme.js 하나의 대표 테마를 말하고, 다른 테마 이야기는 대표 테마와 함께 말한다(v60.29). verify_by: node scripts/ci-section-visual-contract.mjs
- [x] QA-COMPANY-6028-EDGE: 회사 관계 간선은 줄의 주체만 연결하고, 괄호 속 다른 회사의 협력·계약·보증은 간선이 되지 않으며, 범주 괄호의 구성원은 연결된다(v60.29). verify_by: node scripts/ci-company-profile-contract-check.mjs
- [x] QA-FUND-6028-QLABEL: 재무 공시의 EPS 예상 대비 카드는 SEC 분기 말일이 45일 안에 있으면 SEC 카드와 같은 분기 이름을 쓰고, 없으면 원천 이름을 쓴다(v60.29). verify_by: node scripts/ci-fiscal-quality-fixture.mjs

## v60.26 프로젝트 감사 (2026-11-18)

- [x] QA-AUDIT-OPTIONAL-EMPTY: 저장한 구조와 원본·역순 행을 비교하고 모든 행에서 키가 사라지는 변경을 검출한다. verify_by: node scripts/ci-browser-data-fixture-check.mjs
- [x] QA-AUDIT-PUBLISH-BASH: Git Bash가 PATH에 없는 Windows 환경에서 임시 원격 저장소 발행 사례가 통과해야 한다. verify_by: node scripts/ci-publish-data-commit-check.mjs

## v60.25 프로젝트 감사 (2026-11-18)

- [x] QA-AUDIT-6025-SEARCH: 검색 취소 뒤 종목 화면이 열림 회귀 검사. verify_by: node scripts/ci-search-surface-contract.mjs
- [x] QA-AUDIT-6025-WEIGHT: 빠진 목표비중을 0%로 계산 회귀 검사. verify_by: node scripts/ci-esm-core-unit-check.mjs
- [x] QA-AUDIT-6025-SEC: SEC 랭킹의 기준 시각이 시세 갱신 때 변경됨 회귀 검사. verify_by: node scripts/ci-operations-status-check.mjs
- [x] QA-AUDIT-6025-RETAIN: 이전 분석을 재사용하면 공급자 거부가 운영 상태에서 사라짐 회귀 검사. verify_by: node scripts/ci-data-pipeline-contract-check.mjs
- [x] QA-AUDIT-6025-HOOK: 일반 파일 편집에서 작업공간 알림 발생 회귀 검사. verify_by: node scripts/ci-workspace-contract-check.mjs
- [x] QA-AUDIT-6025-CRLF: Windows 체크아웃이 출시 후보 검사에서 거부됨 회귀 검사. verify_by: node scripts/ci-qa-runner-behavior-check.mjs

## v60.21 history 주말 재스탬프 (2026-11-16)

- [x] QA-HIST-WEEKEND-01: v60.21 주말·휴장일에 공급자가 다시 찍은 시각의 값은 어느 세션의 종가도 되지 않고(보류 행), 어떤 행도 그 행의 UTC 날짜가 끝난 뒤 관측한 값을 담지 않는다(FX·미국 지수·코스피·BTC 달력별 전수 탐색). verify_by: node scripts/ci-history-session-model-check.mjs
- [x] QA-HIST-WEEKEND-LIVE-01: v60.21 push 뒤 첫 주말(토·일) 갱신이 모두 게시되고, history.json의 토·일 행 usdkrw가 carried-forward(heldReason no-session-on-stamp-day 또는 session-already-recorded)이며 sessionDate가 금요일이다. verify_by: 주말 Refresh market data 실행 결과와 public-data/history.json 토·일 행 fieldMeta.usdkrw 확인
- [x] QA-AI-SEARCH-FIG-01: v60.21 웹검색 답변에서 이 요청의 출처를 같은 문장에 단 수치는 링크와 함께 남고(표 칸·확인된 수치 목록 제외), 출처 없는 수치·다른 URL·모델 계산·AIO 값과 어긋난 수치는 문장째 빠지며 그 문장의 인용도 함께 빠진다. 여는 줄은 검색 수치를 'AIO가 확인한 값 아님'으로 밝히고 '일반 설명만'을 쓰지 않는다. verify_by: node scripts/ci-ai-intelligence-contract-check.mjs
- [x] QA-AI-SEARCH-FIG-LIVE-01: v60.21 push 뒤 배포판 AI 패널(홈)에서 '엔비디아 이번 주 실적 발표의 시장 예상치를 검색해서 알려줘'의 답이 컨센서스 수치를 출처 링크와 함께 보여 주거나 일관된 보류 문구를 쓰고, 답 본문에 '](https://' 같은 링크 원문이 남지 않는다. verify_by: 배포판에서 같은 질문 1회, getChatState().messages.at(-1).content와 말풍선 확인
- [x] QA-NARR-RECORD-01: v60.21 시장이 말하는 이야기의 시나리오 판단 틀은 장기 기록이 늦게 도착해도 같은 갈림길의 시나리오와 가이드 판단 틀과 같은 기록·같은 문장이고, AI 답변 블록은 그 기록을 기다린다. verify_by: node scripts/ci-decision-frame-check.mjs
- [x] QA-NARR-RECORD-LIVE-01: v60.21 push 뒤 배포판 시장 상태 → 이야기와 전망에서 이야기 섹션과 시나리오 섹션의 같은 갈림길 '가능성' 줄이 같고(장기 일봉 기록), 'AIO 종가 기록' 줄이 이야기 섹션에만 남지 않는다. verify_by: 배포판 시장 상태 새로고침 1회 뒤 두 섹션의 판단 틀 텍스트 비교

## v60.19 AI 수치 근거 대조 (2026-11-15)
- 완료 18건: QA-AI-FIG-01, QA-AI-SEARCH-01, QA-AI-SEARCH-LIVE-01, QA-AI-RETRY-01, QA-AI-RETRY-LIVE-01, QA-CONS-OOQ-01, QA-SEC-1STANNUAL-01, QA-SHADOW-ID-01, QA-PF-FXLEG-01, QA-FED-RANGE-01, QA-CPI-DERIVED-01, QA-TIMELINE-WINDOW-01, QA-SIZE-WORD-01, QA-MATERIALITY-EXPLAINS-01, QA-OPS-DOC-01, QA-MOVE-SIZE-01, QA-VIX-RISK-01, QA-LEAN-01
- [x] QA-VIX-RISK-02: v60.19 다음 주간 stress-outcomes 갱신 뒤 public-data/stress-outcomes.json이 새 지문(stress-outcomes:aa7e90509d8d94d0)과 밴드별 risk를 싣고, 시장 상태 카드와 VIX 낙폭 줄이 기록 없음 대신 숫자를 보인다. verify_by: node scripts/ci-market-lean-validation-check.mjs (갱신된 산출물로) (확인 2026-12-06: stress-outcomes.json에 fingerprint와 구간별 risk)
- [ ] QA-LEAN-02: v60.19 research-backtest.yml을 실행한 뒤 market-lean-backtest 산출물과 validation-gates의 marketLean 판정을 검토하고, 승격할 때 public-data/market-lean-backtest.json과 model-validation-status.json을 같은 검토 변경으로 올린다. verify_by: node scripts/build-validation-gates.mjs --check

## v60.18 매크로 판정 다리 (v60.18) (2026-11-15)
- 완료 15건: QA-MACRO-LEG-01, QA-LIVE-CHG-01, QA-MACRO-HELD-01, QA-HOME-STRIP-01, QA-THEME-BENCH-01, QA-THEME-BREAKWORD-01, QA-OUTCOME-STAMP-01, QA-GATES-OUTDIR-01, QA-EVIDENCE-STRENGTH-01, QA-VERDICT-DIR-01, QA-VERDICT-DIR-02, QA-VERDICT-VIX-01, QA-VERDICT-MODEL-01, QA-MARKETDAY-CUM-01, QA-VERDICT-WEEK-01
- [ ] QA-LIVE-CHG-LIVE-01: v60.18 배포 뒤 첫 주말 배포본 홈 교차자산 줄 달러 지수 등락이 브리핑·market-snapshot.json 값과 같다. verify_by: 배포본 홈 #home-cross-assets [data-live-chg="DX-Y.NYB"]와 public-data/market-snapshot.json changePct 대조
- [x] QA-THEME-BENCH-LIVE-01: v60.18 push 뒤 첫 22:5xZ refresh-data 실행의 scenario-state.json: 미국 테마 행이 held(benchmark-lag)로 직전 단계를 유지하고, 23:2xZ 실행의 transitions에 그날 테마 단계 되돌림이 없다. 닫음 2026-12-06: 3d6a9fad6 (12-03T22:52Z): all 19 US themes held reason benchmark-lag; 57893000a (23:22Z) transitions change US themes vs the 12-02 basis set at 13:44Z (pre-open), no same-cut reversal. verify_by: git show <22:5xZ·23:2xZ 커밋>:public-data/scenario-state.json 의 themes[].held 와 transitions 확인
- [x] QA-OUTCOME-STAMP-LIVE-01: v60.18 push 뒤 첫 refresh-data 일일 레인 실행이 scenario-outcomes.json(fingerprints, 테마 행 fingerprint, outcome 'excess')과 stress-outcomes.json(fingerprint)을 다시 쓰고, 테마 화면 과거 기록과 VIX 구간 표가 다시 보인다. verify_by: git log -1 -- public-data/scenario-outcomes.json public-data/stress-outcomes.json 와 두 파일의 fingerprint 필드 확인 (확인 2026-12-06: scenario-outcomes.json에 fingerprints·excess)
- [x] QA-VERDICT-DIR-LIVE-01: v60.18 push 뒤 첫 refresh-data의 today-verdict.json heroLine이 그날 SOXX·S&P 500의 50일선 위치와 마지막 구간 방향(반등 중/재하락 중/멈춤)을 같은 단어로 쓴다. 닫음 2026-12-06: today-verdict heroLine '주도주와 지수 모두 추세선 아래에서 재하락 중'; history 12-04: SOXX 137.6 < SMA50 160.81, S&P 7297.07 < SMA50 7560.99, both fell on 12-04 after a bounce. verify_by: git show <첫 refresh 커밋>:public-data/today-verdict.json 과 history.json SOXX·S&P 500 대조
- [x] QA-VERDICT-MODEL-LIVE-01: v60.18 push 뒤 첫 refresh-data의 today-verdict.json에 model이 있고 ci-metric-consistency-check가 STALE-MODEL 없이 통과한다. verify_by: git pull 뒤 node scripts/ci-metric-consistency-check.mjs (확인 2026-12-06: 발행 today-verdict.json에 model, ci-metric-consistency-check 통과)
- [x] QA-MARKETDAY-CUM-LIVE-01: v60.18 push 뒤 첫 refresh-data의 market-day.json 가격 사실에 zWeek·weekCounts·sizedBy가 있고 rules 문구가 5거래일 다리를 말한다. verify_by: git show <첫 refresh 커밋>:public-data/market-day.json (확인 2026-12-06: market-day.json에 zWeek·weekCounts·sizedBy)
- [x] QA-TEMP-BASIS-01: v60.18 push 뒤 도쿄 오전(00:00~06:00Z) refresh-data의 market-temperature.json 닛케이 asOf가 직전 산출물보다 과거가 아니다(그때는 retained에 nikkei). 닫음 2026-12-06: market-temperature commits 12-01..12-05: nikkei asOf never moves back; Tokyo-morning runs 12-02T01:52Z and 12-04T02:23Z keep prior asOf with retained=[nikkei]. verify_by: git log -p public-data/market-temperature.json 의 markets.nikkei.asOf 연속 확인

## v60.06 레이어 스택 검토 수정 (2026-11-14)
- 완료 1건: QA-A11Y-06

## v60.05 공용 동작 계층 (2026-11-13)
- 완료 1건: QA-A11Y-05

## v59.88 스크리너 산출물 계약 (2026-11-09)
- 완료 4건: QA-BREADTH-ALL-MARKET-SESSION, QA-KRW-KOSPI-OWN-SESSION, QA-IMPORT-RESOLUTION, QA-DESIGN-TOKEN-RATCHET

## v59.87 기술 지표 단일 정의 (2026-11-09)
- 완료 3건: QA-LEGACY-TECH-FACADE, QA-PORTFOLIO-KR-LISTING, QA-AI-SCREEN-FACTS-01

## v59.86 라이브 실사용 점검 (2026-11-09)
- 완료 5건: QA-FUND-TTM-REVENUE, QA-ROUTE-KR-CODE, QA-PF-MIXED-ROW-UNIT, QA-AI-LEADER-CLOSES, QA-A11Y-NEWS-LINK

## v59.85 Data publisher (v59.85) (2026-11-09)
- 완료 9건: QA-DATA-PUBLISH-01, QA-DATA-FRESH-01, QA-OPS-CRON-01, QA-AI-MACRO-RELEASE-ROWS, QA-AI-INFLATION-DIRECTION, QA-MACRO-ONE-OWNER-READS, QA-MACRO-POLICY-CYCLE-WORDING, QA-HOME-VERDICT-HORIZON, QA-WEEK-AHEAD-RELEASE-CLOCK

## v59.83 저장소 이력 증가: 데이터 브랜치 보류, 스크린샷 차단 (2026-11-08)
- 완료 1건: QA-REPO-ARTIFACT-IMAGE

## v59.79 관측과 해석의 구분 (X 북마크 11/08) (2026-11-08)
- 완료 1건: QA-KNOW-OBS-NOT-ACTOR

## v59.74 사이트 품질 점검 (2026-11-08)
- 완료 5건: QA-UI-OUTER-SCROLL, QA-UI-NO-QUESTION-LABEL, QA-UI-WEEK-ON-CARDS, QA-UI-WATCH-AXES-CAPTION, QA-DATA-NARRATIVE-NEWS
- [x] QA-DATA-SENTENCE-STATEMENT: v59.74: 다음 08:00 KST 시장 해석 실행 뒤 public-data의 오늘 문장이 질문이 아니고, 홈 판정 카드에 '오늘의 쟁점'으로 나온다. 대상 소멸 2026-12-06: '오늘의 쟁점' no longer in src/js; home line is now '오늘의 한 문장' (src/ui/components/home-status-surface.js:17-40) which drops question lines and lines older than yesterday; current sentence is a statement (12-02) verify_by: 2026-11-09
- [x] QA-DATA-SEMIS-EVIDENCE-SOXX: v59.74: 다음 갱신 뒤 public-data/market-snapshot.json evidenceQuotes의 반도체 행이 SOXX이고, AI 시장 해석이 반도체를 SMH로 적지 않는다. 닫음 2026-12-06: market-snapshot evidenceQuotes market.sector.semis instrumentId SOXX; last verified MA (12-02T20:21Z) and screenReadings contain 0 'SMH'. verify_by: 2026-11-09
- [x] QA-DATA-HEADLINE-GLOSSARY: v59.74: Worker 배포 뒤 새로 번역된 뉴스 제목에 'Muted'→'미묘한', 'oil prices'→'오일 가격' 같은 직역과 ' : Finance : JKN' 같은 매체 꼬리표가 없다. 닫음 2026-12-06: data.json (116 titleKo) and market-day.json: 0 hits for '미묘한', '오일 가격', 'JKN'. verify_by: 2026-11-10

## v59.71 Split-adjusted SEC share count (2026-11-07)
- 완료 2건: QA-DATA-70A, QA-DATA-70B

## v59.70 Actions reliability (v59.70) (2026-11-07)
- 완료 43건: QA-OPS-REFERENCE-ROWS, QA-OPS-TELEGRAM-KINDS, QA-OPS-RELEASE-DATA-AGE, QA-OPS-FIXTURE-CLOCK, QA-OPS-FRESHNESS-LEDGER, QA-OPS-REFRESH-ORIGIN-ADVISORY, QA-OPS-CONTROL-CHAR-HOOK, QA-OPS-CI-CLOCK-ADVISORY, QA-DATA-66A, QA-DATA-66B, QA-DATA-66C, QA-DATA-66D, QA-DATA-66E, QA-DATA-66F, QA-DATA-66G, QA-DATA-ONE-VALUE, QA-DATA-HEADLINE-KO, QA-DATA-REREVIEW-ONE-VALUE, QA-OPS-WAVE2-INTEGRATION-GATES, QA-OPS-PIN-DRIFT-LIVE-DATA, QA-DATA-HISTORY-V2-BROWSER, QA-PHONE-OVERRIDE-SPECIFICITY, QA-CONTRAST-FOCUS-BROWSER, QA-COPY-READER-DUTY, QA-GLOSSARY-MACRO-LABEL, QA-PERF-BOOT-DEPLOY-BUNDLE, QA-PERF-AI-ON-INTENT, QA-OPS-WRITER-ARGS, QA-DATA-CORE-FAIL-SETTLES, QA-OPS-GATE-FREE-PORTS, QA-OPS-BROWSER-DATA-PIN, QA-DEEPLINK-RELAY-ORDER, QA-DATA-HY20-ONE, QA-DATA-CREDIT-RANGE, QA-DATA-CORRECTION-RATES, QA-DATA-EVENT-FLOWS, QA-DATA-WORKING-CAPITAL, QA-UI-ENTITY-SECTIONS, QA-PORT-S16, QA-RESEARCH-CONTENT-SOURCE, QA-SHELL-COMMAND-SEARCH, QA-SHELL-COMMAND-SEARCH-FLOWS, QA-RESEARCH-XBM-20261104

## v59.65 v59.65 브리핑 24시간 (2026-11-03)
- 완료 1건: QA-DATA-65A

## v59.64 v59.64 macro assets and 기술적 분석 (2026-11-03)
- 완료 1건: QA-DATA-64A

## v59.63 v59.63 market-day ledger (2026-11-03)
- 완료 1건: QA-DATA-63A

## v59.62 v59.62 market reflection (2026-11-03)
- 완료 1건: QA-DATA-62A

## v59.61 SEC 원장 저장소 직전 칸 (v59.61) (2026-11-03)
- 완료 1건: QA-SEC-STORE-PREVIOUS

## v59.60 형식 검증 회차 (v59.60) (2026-11-03)
- 완료 2건: QA-MARKET-SESSION-MODEL, QA-SCHEDULER-PAUSE-MODEL

## v59.59 기능별 정합성 점검 (2026-11-02)
- 완료 3건: QA-FEATURE-AUDIT-01, QA-DECOMP-GLOSSARY, QA-CALC-01

## v59.57 X 북마크 11/02 — FTD·국채 입찰 (2026-11-02)
- 완료 2건: QA-DATA-FTD-01, QA-DATA-AUCTION-01

## v59.56 빅테크 분기 현금흐름 (2026-11-01)
- 완료 4건: QA-TEXT-RELEASE-01, QA-TW-REV-01, QA-EB-PERIOD-01, QA-MA-EARN-01
- [ ] QA-BTCF-01: v59.56 빅테크 분기 현금흐름: 첫 refresh-screener 실행 로그에서 9개사 모두 status ok이고 하이퍼스케일러 5개사 합계(complete)가 나오는지, AMZN·MSFT 최근 4분기 영업현금흐름·설비투자가 회사 실적 발표의 현금흐름표 합계와 맞는지(설비투자는 총액 기준이라 회사 FCF 정의와 차이는 허용) 확인. 집계 전 종목이 있으면 로그의 concepts 값으로 태그를 CASHFLOW_CONCEPTS에 더한다. verify_by: manual

## v59.54 포트폴리오 통화 (2026-11-01)
- 완료 4건: QA-PF-CCY-01, QA-AI-PRICE-01, QA-PF-ADD-01, QA-TICKER-NAME-01

## v59.53 기존 기능과 콘텐츠의 의미·사용성 (2026-11-01)
- 완료 6건: QA-TEMPERATURE-MEANING-01, QA-VERIFY-CURRENT-PATHS-01, QA-RESEARCH-READING-FOCUS-01, QA-HOLDING-LISTING-UNIT-01, QA-SECTOR-ETF-EXPOSURE-01, QA-THEME-USER-DISCLOSURES-01

## v59.52 v59 변경 재검토 (2026-11-01)
- 완료 12건: QA-AI-SCREENER-READINESS-01, QA-PORTFOLIO-TINY-TREND-01, QA-SCENARIO-LEADER-SET-01, QA-SEMANTICS-AREA-01, QA-AI-LAZY-DRAFT-01, QA-AI-COMPARISON-PURPOSE-01, QA-PORTFOLIO-BENCHMARK-READINESS-01, QA-RETIRED-FUND-RECENT-01, QA-AI-QUERY-WORD-BOUNDARY-01, QA-SESSION-FUTURE-VALIDITY-01, QA-RENDER-FOLD-OWNERSHIP-01, QA-BROWSER-EVIDENCE-SCOPE-01

## v59.51 휴대폰 첫 동작 (2026-10-31)
- 완료 11건: QA-BOOT-TAP-01, QA-SCENARIO-TIE-01, QA-ONE-SOURCE-01, QA-AI-DOUBLE-SEND-01, QA-SIGNAL-ENTRY-01, QA-TERM-MARKS-01, QA-STOCK-HASH-01, QA-WEEKEND-FUTURES-01, QA-FISCAL-LABELS-01, QA-PANEL-TOUCH-01, QA-TWO-LAYER-01

## v59.50 매매 지시 (2026-10-31)
- 완료 1건: QA-R724-CHOICES-01

## v59.49 시세 세션 (2026-10-31)
- 완료 2건: QA-SESSION-SWEEP-LIVE-01, QA-DATA-CI-ORIGIN-LIVE-01

## v59.48 실적 브리프 (2026-10-31)
- 완료 3건: QA-EB-EPS-BASIS-LIVE-01, QA-EB-BUDGET-LIVE-01, QA-WATCHDOG-OWNER-LIVE-01

## v59.47 데이터 경계 계약 (2026-10-31)
- 완료 2건: QA-BC-SESSION-LIVE-01, QA-SEC-PROJ-DEFAULTS-LIVE-01

## v59.46 v59.46 소유자 결정 반영 (2026-10-31)
- 완료 1건: QA-SCR-ROW-CARRY-01

## v59.45 파이프라인 의미 검토 통합 (2026-10-31)
- 완료 1건: QA-PIPE-SEM-01
- [x] QA-OPS-ALERT-RECOVERY-01: push 뒤 Worker 배포 workflow가 실패 후 smoke 단계를 통과한 성공 두 번에만 운영 이슈를 닫고, jobs API 실패 실행은 이슈를 닫지 않는다. 대상 소멸 2026-12-06: operations-alert.yml:124-128 (v60.19): the three deploy workflows close on ONE verified success; observed: issue #14 closed 07:52Z after one smoke-passing success following failures at 07:02/07:41. verify_by: GitHub Actions operations-alert 실행 로그와 열린 operations 이슈 상태 확인
- [x] QA-KR-WEIGHTS-RETAIN-01: push 뒤 event-briefs 실행에서 kr-index-weights.json이 KOSPI·KOSDAQ 두 시장을 모두 유지하고, 덜 읽힌 시장은 retained 표시와 함께 이전 값을 유지한다. verify_by: node -e "const j=require('./public-data/kr-index-weights.json');console.log(Object.keys(j.markets||{}))" (확인 2026-12-06: kr-index-weights.json markets에 KOSPI·KOSDAQ)
- [x] QA-EVENT-BRIEF-AMOUNT-01: push 뒤 첫 event-briefs 실행에서 매출 '예상 대비' -99%보다 낮은 비교가 하나도 남지 않는다(10/31 기준 DLR·ENTG·COHU·GEV·STX·V 등 8건). 닫음 2026-12-06: v60.90: 발행된 event-briefs.json에 매출 서프라이즈 -99% 이하·+9900% 이상이 0건이고 ci-event-briefs-check가 단언한다(EPS 부호 교차는 허용) verify_by: node scripts/ci-event-briefs-check.mjs

## v59.42 뉴스 키워드 규칙 단일화 (2026-10-28)
- [ ] QA-NEWS-RULE-01: 다음 refresh-data 뒤 라이브에서 브라우저 RSS 기사가 섞였을 때 오늘·브리핑·시장 뉴스 선별이 expect 스위트와 같은 규칙으로 움직이는지(복수형·한국어 조사 기사 포함, taxi·Surgery 같은 오탐 없음) 확인. verify_by: push 뒤 라이브 시장 뉴스 화면에서 window._allNewsItems의 RSS 기사(_serverBackstop 아님)를 window.scoreItem·classifyTopic으로 다시 매겨 expect 스위트 규칙과 비교, node scripts/ci-expect-output-check.mjs
- [ ] QA-NEWS-LABEL-01: 뉴스 화면 출처 표시가 기사가 있을 때 '스냅샷'이 아니라 계약 상한(DELAYED, 지연)으로 나오는지. verify_by: 로컬/라이브 시장 뉴스 화면에서 window.AIO.getNewsSelectionAudit().marketNewsEligible > 0과 페이지 sourceKind DELAYED 확인
- [x] QA-NEWS-COV-01: push 뒤 첫 refresh-data에서 새 피드 5개가 healthy이고 묶음에 에너지·암호화폐·헬스케어·일본/중국/유럽 기사가 실리며 3등급이 12건 이하인지. verify_by: public-data/data.json meta.newsFeedHealth의 새 피드 status/kept/selected와 news[].tier·topic 집계 (대체됨 2026-12-06: 3등급 12건 상한은 v60.59에서 24건으로 바뀜)
- [x] QA-VERIFY-62: event-briefs.yml의 첫 Actions 실행이 10/18 이후 무버 실적(META 10/21, MSFT·GOOGL 10/28, SK하이닉스·삼성전자 DART 잠정 실적)과 10/28 FOMC 성명·기자회견(녹취록이 있으면 녹취록(예비), 없으면 보도 기준)을 채우고, 글마다 costLedger에 비용이 남으며, 오늘 '주요 발표 요약'과 종목 화면에 보인다. 대상 소멸 2026-12-06: event-briefs.json holds 117 earnings briefs, earliest 2026-10-29: META 10/21, MSFT/GOOGL 10/28, KR DART and the 10/28 FOMC have aged out; no FOMC brief at all now. verify_by: push 후 event-briefs.yml 실행 로그 + public-data/event-briefs.json의 briefs·costLedger·skippedFilings 확인 + node scripts/ci-event-briefs-check.mjs
- [ ] QA-VERIFY-63: kr-index-weights.json이 한국장 마감 뒤(16:10 KST 이후) 채워지고, 세션 브리지 한국 고유 요인 줄과 직전 미국장 줄이 지수를 끈 종목과 같은 날 뉴스·텔레그램을 붙이며, 실적 달력의 미확정 대형주는 SEC 8-K 2.02로 이미 발표했는지 이유를 단다. verify_by: push 후 event-briefs.yml·refresh-screener.yml 실행 + public-data/kr-index-weights.json, public-data/earnings-calendar.json largeCapCoverage.recentlyReported·unconfirmedReasons 확인

## v59.32 사용자·운영 번거로움 제거 (2026-10-27)
- 완료 1건: QA-FRICTION-06

## v59.27 사용자·운영 번거로움 제거 (2026-10-27)
- 완료 5건: QA-FRICTION-01, QA-FRICTION-02, QA-FRICTION-03, QA-FRICTION-04, QA-FRICTION-05

## v59.10 가족 코드 제거 (v59.10) (2026-10-26)
- 완료 1건: QA-EDGE-13

## v58.89 퇴역 게이트 잔여 검사 복원 (2026-10-27)
- 완료 1건: QA-GOV-RETIRE-01

## v58.86 규칙·게이트 부채 정리 (2026-10-27)
- [ ] QA-BOUNDARY-HUMAN-01: 상시 경계: 모집 사용자 과업 검증과 키보드·스크린리더·200% 확대 실사는 자동화로 대신하지 않는다. 결과가 생기기 전까지 architecture/human-validation.json은 NOT_EXECUTED, certification은 OPERATOR_REQUIRED다(v58.86에 v54~v56의 같은 항목 12개를 합침) verify_by: architecture/human-validation.json sessions + ci-product-charter-contract-check의 human-validation 구획
- [ ] QA-BOUNDARY-KNOWLEDGE-01: 상시 경계: 지식 원고 160편과 연구 필요 단위의 사람 의미·출처 직접성 검수가 끝나기 전에는 지식 화면을 참고용으로만 말한다(v58.86에 v53~v56의 같은 항목 20개를 합침) verify_by: _context/CURRENT-STATE.md Knowledge Boundary의 human review complete 값
- [ ] QA-BOUNDARY-AI-LIVE-01: 상시 경계: 공용 Worker의 실답변 품질(후속 질문·인용·번역)은 로컬 fixture가 증명하지 않는다. 소유자가 배포본에서 블라인드 질문 묶음으로 점검한다(v58.86에 같은 항목 7개를 합침) verify_by: 소유자 블라인드 점검 기록
- [ ] QA-BOUNDARY-DATA-RIGHTS-01: 상시 경계: 유료·면허 자료(심리 지표·추정치·옵션·보안 마스터·기업행위·섹터 매핑)와 공급자 권리는 확보 전까지 참고용이며 점수에 쓰지 않는다(v58.86에 같은 항목 16개를 합침) verify_by: source-registry rightsStatus와 ci-research-model-contract-check

## v58.84 운영 알림 복구 히스테리시스 (2026-10-26)
- 완료 2건: QA-OPS-10, QA-TEST-HERMETIC-01
- [ ] QA-OPS-11: 주간 운영 점검은 디스패치·Cloudflare 토큰 만료(30일 전 경고·거절 시 조치), 저장소 크기(900 MB 경고·2 GB 조치), AI 월 예약액 80%를 상태로만 판정하고, 조치가 필요할 때만 이슈 하나를 열며 정상 주에 닫는다. 공개 이슈에 AI 금액을 쓰지 않는다. verify_by: v58.84 ci-operations-weekly-review-check.mjs; 실제 Actions 실행과 토큰 응답은 미검증
- [ ] QA-PORT-BACKUP-01: 보유 종목이 있고 백업 기록이 없거나 30일 넘었으면 포트폴리오 화면에 한 줄 백업 안내가 보이고, 내보내기 직후 사라진다. verify_by: v58.84 ci-esm-core-unit-check.mjs backupReminder; 화면 표시는 브라우저 수동 확인 필요

## v58.83 팩터 검증 외부 대조 (2026-10-26)
- 완료 2건: QA-RESEARCH-BENCH-01, QA-RESEARCH-BENCH-02

## v58.82 다중 사용자 엣지 케이스 점검 (2026-10-26)
- 완료 11건: QA-EDGE-01, QA-EDGE-03, QA-EDGE-04, QA-EDGE-05, QA-EDGE-06, QA-EDGE-07, QA-EDGE-08, QA-EDGE-09, QA-EDGE-10, QA-EDGE-11, QA-EDGE-12
- [ ] QA-EDGE-02: v58.82 다른 탭에서 보유 종목이 바뀐 뒤 이 탭에서 추가·수정·삭제하면 저장되지 않고 다시 불러오기 안내가 나온다(다른 탭 변경 보존). verify_by: 브라우저 두 탭으로 포트폴리오를 열고 한쪽에서 추가 후 다른 쪽에서 추가 시도

## v58.81 v58.81 레인 크기 격리 (2026-10-26)
- 완료 1건: QA-DATA-LANE-SIZE-01

## v58.80 미래 자료 누설 검사와 작업 방식 개선 (2026-10-25)
- 완료 33건: QA-LOOKAHEAD-01, QA-ROLL-01, QA-RELATION-01, QA-FU-01, QA-FU-02, QA-FU-03, QA-FU-04, QA-FU-05, QA-FU-06, QA-FU-07, QA-FU-08, QA-ROLL-02, QA-NUM-01, QA-NUM-02, QA-STATE-01, QA-NUM-03, QA-INPUT-01, QA-STATE-02, QA-BOOT-02, QA-UNITS-01, QA-STATE-03, QA-BOOT-03, QA-COLOR-01, QA-STATE-04, QA-PARSE-01, QA-NAV-02, QA-BOOT-04, QA-VOCAB-01, QA-SEARCH-05, QA-BASIS-07, QA-REPAINT-01, QA-BOOT-09, QA-NEWS-36
- [ ] QA-VERIFY-61: 포트폴리오 ETF 펼쳐 보기: 라이브에서 SPY·VOO가 실시간 시세로 평가액을 받으면 읽는 법 첫 카드가 ETF 속까지 본 상위 종목 막대로 나오고, 실질 종목 수 타일이 펼친 값과 보유 그대로 값을 함께 보이며, 가격 없는 추종 ETF는 문장에 이름이 남는다. verify_by: live 포트폴리오에 NVDA·SPY·VOO 보유 입력 후 데스크톱·휴대폰 확인 (로컬은 ETF 시세가 없어 ci-esm-core-unit-check 고정 입력이 대신 검증)

## v58.79 v58.79 섹션 틀, 보조 문구 상한 게이트, 오늘·테마와 섹터 문구 정리 (2026-10-25) (2026-10-25)
- 완료 18건: QA-FRAME-BUDGET-01, QA-FRAME-UNIT-01, QA-HOME-FRAME-01, QA-THEMES-FRAME-01, QA-BREADTH-SP500-01, QA-THEME-SPLIT-01, QA-MARKET-FRAME-01, QA-OTHER-FRAME-01, QA-RESEARCH-GRID-01, QA-THEME-BACKFILL-01, QA-THEME-BACKFILL-LIVE-01, QA-RESEARCH-LINKS-01, QA-CHART-DRAW-01, QA-CHART-DRAW-02, QA-CHART-REVIEW-01, QA-CHART-REVIEW-02, QA-CHART-REVIEW-03, QA-CHART-REVIEW-04
- [x] QA-BREADTH-SP500-LIVE-01: v58.79 push 뒤 첫 refresh-screener 실행에서 public-data/screener-breadth-history.json 최근 행의 fieldMeta.breadth50.universeScope가 sp500-members-not-official-index-breadth, eligible 480 이상이고, 시장 폭 화면 분모가 "S&P 500 N개 종목"으로 바뀌었는지 확인한다. verify_by: 라이브 확인(push 뒤 refresh-screener) (대체됨 2026-12-06: screener-breadth-history.json은 없어지고 screener.breadthHistory·history.json이 대신함)

## v58.78 v58.78 오늘 지수 띠, S&P 500 지도 색, 사이드바 검색 제거, 거시 머리 (2026-10-25) (2026-10-25)
- 완료 6건: QA-SECTOR-MAP-SHADE-01, QA-HOME-INDEX-STRIP-01, QA-RRG-LABELS-01, QA-THEME-TABLE-02, QA-THEME-RANK-02, QA-THEME-2W-LIVE-01
- [ ] QA-HOME-INDEX-STRIP-LIVE-01: v58.78 지수 띠를 배포본에서 확인한다(로컬은 공용 Worker 중계가 막혀 실제 분봉을 받지 못함): 4개 카드가 그려지고 등락이 시세와 맞는지, 장중 갱신되는지. verify_by: push 뒤 배포본 오늘 화면 → #home-index-strip 카드 4개·rect 그려짐, 장중 5분 뒤 다시 읽음

## v58.77 v58.77 파이프라인 감사 잔여 결함, AI 답변 맞춤, 모바일 예시 질문 (2026-10-25) (2026-10-25)
- 완료 16건: QA-MACRO-MONTH-01, QA-TEMP-STALE-01, QA-EXT-REBASE-01, QA-OPS-PAGES-RECOVER-01, QA-OPS-CI-TIMEOUT-01, QA-RUNTIME-SNAPSHOT-RETRY-01, QA-AI-EVENT-BIND-01, QA-KNOW-LKG-REF-01, QA-KNOW-PARITY-SELECT-01, QA-CBOE-RECEIPT-01, QA-FMP-QUERY-01, QA-DOSSIER-WORD-01, QA-AI-PROFILE-01, QA-AI-CHIPS-TOUCH-01, QA-AI-WEBSEARCH-STATUS-01, QA-AI-LEARN-01
- [ ] QA-MACRO-MONTH-LIVE-01: P2048: push 뒤 다음 CPI·PCE 발표 갱신에서 data.json의 cpiDelta·pceDelta가 같은 기준월의 변화이고 서사 방향이 그 값과 맞는다. verify_by: push 뒤 refresh-data → public-data/data.json macro.cpi/_asOf_cpi/cpiDelta
- [ ] QA-AI-CHIPS-DEVICE-01: v58.77 예시 질문 접기를 실제 iPhone·iPad(가상 키보드)에서 확인한다. verify_by: push 뒤 실기기에서 AI 패널 질문 1회 → 칩 접힘·입력 중 숨김 확인
- [ ] QA-AI-LEARN-LIVE-01: v58.77 사용 기록 학습을 배포본에서 켜고 며칠 사용한 뒤 요약이 실제 사용과 맞는지, 끄면 저장소에서 사라지는지 확인한다. verify_by: push 뒤 배포본 AI 패널 맞춤 시트 → 사용 기록 요약·끄기 후 localStorage aio_ai_learned_v1 부재

## v58.76 v58.76 파이프라인 복구와 개발자 전용 화면 정리 (2026-10-24) (2026-10-24)
- 완료 4건: QA-TG-MERGE-01, QA-TG-MERGE-LIVE-01, QA-DEVONLY-RETIRE-01, QA-CONSOLE-FN-RETIRE-01

## v58.75 v58.75 사용자 유형 검토 (2026-10-24) (2026-10-24)
- 완료 11건: QA-AI-SCREEN-01, QA-AI-PRICED-IMP-01, QA-BRIEF-EPS-01, QA-NEWS-SCN-TAG-01, QA-TEMP-RANK-01, QA-GUIDE-PCE-01, QA-DIST-DAYS-01, QA-THEME-ROT-01, QA-SCR-PIVOT-01, QA-PERSONA-LEVELS-01, QA-PERSONA-CHOOSE-01
- [ ] QA-AI-PF-CONSENT-01: P2036: 포트폴리오 질문은 동의 뒤에만 보유 행을 보내고, 보내지 않았으면 모델에 미전송을 알린다. verify_by: push 뒤 AI 패널 포트폴리오 칩 → 동의 창 → 답 확인
- [ ] QA-TG-LEAD-01: P2040: 채널 글의 대표 꼬리표가 첫 문장 주제를 따르고, 부정 표현은 꼬리표가 되지 않는다. verify_by: push 뒤 뉴스 채널 피드 대표 꼬리표 확인
- [ ] QA-HIDDEN-TOOLS-01: P2046: 백테스트(보유 시)·내 계획 점검·이번 주 실적·테마 상세 AI 칩이 일반 모드에서 보인다. verify_by: node .claude/skills/verify-aio/scripts/verify-aio.mjs drive today
- [ ] QA-PERSONA-LIVE-01: v58.75 라이브: 실제 시세로 차트 레벨 지도·셋업 점검표·RS선, 생산자 갱신 뒤 마진·서프라이즈·6주 실적 일정이 나온다. verify_by: push 뒤 라이브 #technical·#fundamental NVDA 확인

## v58.74 데이터 v58.74 (2026-10-24)
- 완료 25건: QA-PUTCALL-KEEP-01, QA-EVID-BRACKET-01, QA-POLITICAL-EVENTS-01, QA-MEMBER-SPLIT-01, QA-KR-CLOSE-NOTE-01, QA-HOME-WEEKEND-01, QA-THEME-POOL-01, QA-THEME-WEEK-01, QA-GUIDE-RULES-01, QA-WEEKEND-LABELS-01, QA-AUDIT-WORDING-01, QA-COPY-LINT-01, QA-FLOW-SMH-01, QA-CASH-CONV-01, QA-STOCK-TIE-01, QA-THEME-CARD-POOL-01, QA-NEWS-BRANCH-01, QA-THEME-DAY-01, QA-TEXT-FLOW-01, QA-FG-HISTORY-01, QA-NEWS-TERMS-01, QA-POLICY-LOWER-01, QA-EVENT-KST-01, QA-EXPERT-FLOW-01, QA-KR-EXPORT-LINE-01
- [x] QA-FX-FRIDAY-01: P2012: 금요일 17시(ET) 이후 환율·선물 시세가 휴장 종가로 분류된다. 닫음 2026-12-06: history rows 12-05/12-06: eurusd/wti/gold/dxy MARKET_CLOSED latest-completed-close (sessionDate 12-04); history-time PASS in every refresh-data run after Fri 21Z incl. 47535650992 and 47626504681. verify_by: 다음 금요일 21Z 이후 refresh-data history-time 단계 통과
- [ ] QA-SCOPE-TNX-01: P2015: 해설 기준 표시에서 10년물 종가가 종가로 묶인다. verify_by: push 뒤 브리핑 AI 해설 기준 줄 확인
- [ ] QA-TG-KR-02: P2016: 직함 '국장'이 들어간 글이 한국장으로 분류되지 않는다. verify_by: push 뒤 뉴스 채널 피드 태그 확인
- [ ] QA-FUND-ABSENT-01: P2019: 공시가 있는 종목의 재무 칸이 로딩 중 '없음'으로 보이지 않는다. verify_by: node .claude/skills/verify-aio/scripts/verify-aio.mjs drive stock
- [ ] QA-TRANSITION-01: P2020: 전환 카드의 반증 조건은 전환을 실제로 풀 수 있는 조건이다. verify_by: node .claude/skills/verify-aio/scripts/verify-aio.mjs drive today
- [ ] QA-YEAR-WINDOW-01: P2022: '1년 전보다'는 날짜 기준 1년 전 관측과 비교한다. verify_by: node .claude/skills/verify-aio/scripts/verify-aio.mjs drive macro
- [ ] QA-ROE-WORD-01: P2023: 적자 해의 ROE 문장이 실제 자기자본 변화와 맞는다. verify_by: node .claude/skills/verify-aio/scripts/verify-aio.mjs drive stock
- [ ] QA-AI-DATES-01: P2024: AI 해설이 다음 주 대형 실적 날짜와 헤드라인 날짜를 자료대로 쓴다. verify_by: 푸시 후 다음 refresh-data의 marketAnalysis 본문 확인

## v58.73 UI v58.73 (2026-10-24)
- 완료 2건: QA-UI-RADIX-01, QA-MODEL-SELFCHECK-01

## v58.72 데이터 v58.72 (2026-10-23)
- 완료 4건: QA-13DG-SIZE-01, QA-EVID-PAREN-01, QA-HIST-MODEL-01, QA-NARR-MODEL-01
- [x] QA-DRYRUN-SESSION-01: P2005: 직전 게시본의 세션이 합성 일봉보다 새로워도 dry-run 스크리너 레인이 screener.json을 다시 쓴다. 닫음 2026-12-06: refresh-data 47626504681 log: '[qa] PASS producer-dry-run (22361ms)'; also PASS on Friday-night failing runs. verify_by: push 뒤 refresh-data의 producer-dry-run 단계 통과
- [ ] QA-CURVE-CUT-01: P2008: 곡선 움직임 문장의 끝 날짜가 화면의 공식 국채 곡선 날짜와 같다. verify_by: push 뒤 #fxbond '곡선 움직임' 날짜 확인
- [ ] QA-NARR-IDLE-01: P2009: 장이 닫힌 시간의 해설이 근거 없이 '장중 큰 움직임이 없었다'고 쓰지 않는다. verify_by: push 뒤 다음 한국 마감 후 AI 해설 확인
- [x] QA-HEADLINE-LANG-01: P2010: 원문에 없는 악센트 라틴 단어가 섞인 번역 헤드라인은 게시되지 않는다. 닫음 2026-12-06: data.json (116 titleKo) and market-day.json: 0 accented Latin characters, 0 'bác'. verify_by: push 뒤 뉴스 화면에서 'bác' 미노출 확인

## v58.71 데이터 v58.71 (2026-10-23)
- 완료 15건: QA-TG-SIGNAL-01, QA-TG-SIGNAL-02, QA-TG-SIGNAL-03, QA-BRF-DATE-01, QA-LANE-02, QA-13DG-01, QA-13DG-02, QA-SCR-SESSION-01, QA-HIST-REV-01, QA-SCR-KR-RETAIN-01, QA-BT-CAL-01, QA-PROD-SMALL-01, QA-MACRO-EDGE-02, QA-AI-REPEAT-01, QA-QUOTE-SESSION-01
- [ ] QA-SCR-COLLISION-01: P1989: refresh-screener의 rebase 충돌은 collision 재실행 1회로 이어지고, 재실행 충돌은 실패로 끝난다. verify_by: 다음 충돌 발생 시 refresh-screener 실행 로그의 'collision retry' 경고 확인
- [x] QA-FRED-GAP-01: P1991: CPI 비교 달 공백 기간에 fredFailedSeries가 비고 cpiDelta가 이전 값으로 남지 않는다. 닫음 2026-12-06: 12-06 (before 12/10): meta.fredFailedSeries [] fredStatus complete; Oct-2025 CPI index absent so Oct-2026 YoY not computable; cpi 3.7 and cpiDelta 0.3 both on the 2026-09 base (Sep YoY 3.72 - Aug 3.35) verify_by: push 뒤 12/10 이전 refresh-data 실행의 public-data/data.json meta.fredFailedSeries·macro.cpiDelta 확인
- [x] QA-MACRO-EDGE-01: P1992: push 뒤 refresh-data 실행에서 국채·BEA 값이 FRED보다 오래된 관측으로 덮이지 않는다. 닫음 2026-12-06: macro._source_dgs* us-treasury-official-primary asOf 12-03 (treasuryObservedAt 12-03); pce/corePce bea-official-primary asOf 10-01 = macro-history last PCE; none overwritten by older FRED. verify_by: public-data/data.json macro 필드의 fieldMeta 관측일과 FRED 관측일 비교
- [ ] QA-TG-EMPTY-01: P1993: 첫 페이지가 빈 채널은 오류로 기록되고 collectionStatus가 ok가 아니다. verify_by: 다음 차단 발생 시 telegram-digest.json channels[].error 확인
- [x] QA-SEC-FILING-01: P1995: push 뒤 refresh-screener 로그에 periodic filers 수가 찍히고 새 공시 발행사가 갱신된다. 닫음 2026-12-06: refresh-screener 47622814315 log: '[sec-fundamentals:core] periodic filers in the last 7 days: 111 (5 daily indexes read)'. verify_by: gh run view (refresh-screener) 로그의 '[sec-fundamentals:core] periodic filers' 줄
- [x] QA-BREADTH-SESSION-01: P1998: push 뒤 history.json에 미국 breadth가 모두 빈 행이 새로 생기지 않는다. 닫음 2026-12-06: history.json last 90 rows: 65 non-carried rows, only 09-13 and 09-27 (Sundays, legacy rows without fieldMeta) lack breadth; every session row since has breadth20/advanceRatio. verify_by: public-data/history.json 최근 행의 breadth20/advanceRatio 확인
- [ ] QA-LANE-13F-01: P2001: 13F 단계가 실패한 주기도 시장·뉴스를 게시하고 13F 파일은 직전 게시로 남는다. verify_by: 다음 13F 실패 시 refresh-data 로그의 'Restore 13F files' 단계 확인
- [x] QA-13F-AGG-01: P2002: 다음 13F 전체 실행 뒤 issuer-aggregates에 직전 분기가 들어가고 이력 분기의 countReconciled가 채워진다. 닫음 2026-12-06: public-data/masters/issuer-aggregates.json (committed, excluded from Pages by pages-deploy.yml:215): 1200 aggregates latest 2026-09-30; history-index countReconciled true 84, false 0. verify_by: public-data/masters/issuer-aggregates.json periods와 history-index.json countReconciled 확인
- [x] QA-HIST-NULLPREV-01: P2004: 스냅숏 전일 종가가 비어 있어도 history-time 검사가 0과 비교하지 않는다. 닫음 2026-12-06: '[qa] PASS history-time' in refresh-data 47626504681 and every Friday-night run. verify_by: push 뒤 refresh-data 실행의 history-time 단계 통과 확인

## v58.70 데이터 v58.70 (2026-10-23)
- 완료 1건: QA-DATA-LANE-01
- [x] QA-DATA-LANE-02: P1983: push 후 첫 refresh-data 실행 요약에 Lane quarantine 행이 나오고, 데이터 커밋 CI가 Browser 잡을 건너뛴 채 Attest가 성공한다. 닫음 2026-12-06: refresh summary '| Lane quarantine | OK | none |'; dispatched CI 47626978582: Browser skipped, Attest exact tested release success. verify_by: gh run view (refresh-data, ci workflow_dispatch)

## v58.69 시장 v58.69 (2026-10-23)
- 완료 4건: QA-MKT-QUOTE-HOLE-01, QA-MKT-SESSION-HOLE-01, QA-MKT-WORDING-01, QA-NEWS-INTRADAY-MAX-01

## v58.68 시장 v58.68 (2026-10-23)
- 완료 4건: QA-HIST-BACKFILL-01, QA-MKT-LEAD-01, QA-MKT-READ-US-01, QA-MKT-FLOW-01

## v58.66 운영 v58.65 (2026-10-23)
- [ ] QA-OPS-EVTIER-01: P1977: 해석이 증거 계층(SMH·지수 선물)을 인용한 갱신이 의미 게이트를 통과해 게시된다. verify_by: gh run list --workflow refresh-data.yml --limit 3

## v58.65 운영 v58.65 (2026-10-23)
- 완료 2건: QA-OPS-MACRO-01, QA-OPS-LABEL-01
- [ ] QA-OPS-CI-01: P1974: 브라우저 샤드 설치가 timeout된 뒤의 재시도가 dpkg 잠금 때문에 실패하지 않는다. v58.67: apt 네트워크 timeout·재시도 설정, 재시도 전 남은 apt 정리. v58.68: apt 아카이브 캐시, 시도당 240초. verify_by: gh run view <CI run> --log | grep 'playwright install attempt'

## v58.64 아키텍처 감사 후속 v58.64 (2026-10-23)
- 완료 5건: QA-ARCH-AUDIT-10, QA-ARCH-AUDIT-11, QA-ARCH-AUDIT-12, QA-ARCH-AUDIT-13, QA-ARCH-AUDIT-14

## v58.63 아키텍처 품질 감사 v58.63 (2026-10-22)
- 완료 9건: QA-ARCH-AUDIT-01, QA-ARCH-AUDIT-02, QA-ARCH-AUDIT-03, QA-ARCH-AUDIT-04, QA-ARCH-AUDIT-05, QA-ARCH-AUDIT-06, QA-ARCH-AUDIT-07, QA-ARCH-AUDIT-08, QA-ARCH-AUDIT-09

## v58.62 시장 해석 증거 계층 (2026-10-21)
- 완료 1건: QA-VERIFY-60

## v58.59 실화면 점검 반영 2026-10-21 (2026-10-21)
- [ ] QA-VERIFY-59: P1954 push 뒤 첫 refresh-data 실행에서 marketAnalysis attempt 로그에 session-wording-mismatch:market.wti·metric-value-mismatch:macro.cpi(근원 CPI 인용)·axis-state-contradiction(조건 문구 인용)·no-lead-overstated(중심 흐름이 있는 날)가 다시 나오지 않고, public-data/data.json marketAnalysis.status가 verified다. verify_by: push 뒤 다음 refresh-data 로그 grep 'marketAnalysis attempt'

## v58.54 producer dry run 시계 고정 (2026-10-21)
- 완료 1건: QA-DATA-63

## v58.43 시나리오·학습 (2026-10-19)
- [ ] QA-LESSONS-RECORD-01: 배포 뒤 라이브 #screener 화면 원칙의 '순위가 높으면 오른다' 근거 문장이 screener-candidate-archive.json의 독립 표본 판정과 같은 말을 한다. verify_by: 라이브 #screener 원칙 카드 + public-data/screener-candidate-archive.json summarize

## v58.39 시나리오·학습 (2026-10-19)
- [ ] QA-EVIDENCE-01: 배포 뒤 라이브 거시·오늘 화면의 과거 빈도 문장이 기준선과 구별되지 않는 경우 비율 없이 건수·기준선만 말하고, 다음 시나리오 성과 갱신의 scenario-outcomes.json에 method가 기록된다. verify_by: 라이브 #macro #home 과거 빈도 문장 + public-data/scenario-outcomes.json method

## v58.38 시나리오·학습 (2026-10-19)
- [ ] QA-INTERPRETATION-01: 배포 뒤 라이브 오늘·거시·브리핑·테마의 중심 시나리오 이름이 서로 같고, public-data/scenario-state.json의 crossroads.leadId와도 같다. verify_by: 라이브 #home #macro #briefing #themes + scenario-state.json leadId 비교

## v58.31 시나리오·학습 (2026-10-19)
- [ ] QA-MARKET-GUIDE-01: 배포 뒤 라이브 오늘 화면에 '오늘의 가이드' 카드가 시나리오 블록 아래 보이고, 선택지 집계·지향/지양·오늘 해당하는 원칙이 나오며 '개념 배우기'가 해당 원리 레슨을 연다. 다음 데이터 갱신 뒤 scenario-state.json에 guide 항목이 생긴다. verify_by: 라이브 #home 확인 + public-data/scenario-state.json의 guide 필드
- [ ] QA-SCREEN-LESSONS-01: 배포 뒤 시장 상태·거시·차트·스크리너·포트폴리오 화면의 '이어서 볼 곳' 앞에 원칙 카드가 최대 3개 보이고, 차트·종목·스크리너 화면에는 시장 상태 근거 문장이 붙지 않는다. verify_by: 라이브 #signal #macro #technical #screener #portfolio 확인

## v57.99 SEC 재무 기준 (2026-10-17)
- 완료 2건: QA-SEC-BASIS-01, QA-SEC-BASIS-02

## v57.97 배포 번들링 (2026-10-17)
- 완료 1건: QA-DEPLOY-BUNDLE-01

## v57.95 스크리너 산출물 압축 (2026-10-17)
- 완료 1건: QA-SCR-43

## v57.94 주도 영역 이탈 안정화 (2026-10-17)
- 완료 1건: QA-REPLAY-02

## v57.92 지식 근거·전수 감사 반영 (2026-10-17)
- 완료 2건: QA-KNOW-EVID-01, QA-VERIFY-58

## v57.91 v57.91 로딩·렉 최적화 (2026-10-16)
- 완료 1건: QA-VERIFY-57

## v57.90 data-store SEC 원장 분할 (2026-10-16)
- 완료 1건: QA-VERIFY-56

## v57.89 13F 운용사 원장 분할 (2026-10-16)
- 완료 2건: QA-MASTERS-STORE-01, QA-VERIFY-55

## v57.88 v57.88 품질 점검 (2026-10-16)
- 완료 4건: QA-VERIFY-51, QA-VERIFY-52, QA-VERIFY-53, QA-VERIFY-54

## v57.87 한국 급락 뉴스·AI 해설 (2026-10-16)
- 완료 9건: QA-VERIFY-42, QA-VERIFY-43, QA-VERIFY-44, QA-VERIFY-45, QA-VERIFY-46, QA-VERIFY-47, QA-VERIFY-48, QA-VERIFY-49, QA-VERIFY-50

## v57.86 SEC IFRS·비USD 정규화 (2026-10-16)
- 완료 3건: QA-VERIFY-38, QA-VERIFY-39, QA-VERIFY-40
- [ ] QA-VERIFY-41: P1881 push 뒤 다음 KRX 장중에 운영 005930.KS 종목 화면이 '전일 기준 미확인' 대신 직전 완료 세션 일봉 종가 대비 등락을 보인다. verify_by: 다음 KRX 세션 09:30~15:30 KST에 운영 종목 화면 확인

## v57.84 기술 지표 정의 통일 (2026-10-16)
- 완료 7건: QA-TECHDEF-01, QA-VERIFY-33, QA-SCRMODEL-01, QA-VERIFY-34, QA-TECHDEF-02, QA-SCRMODEL-02, QA-VERIFY-37
- [x] QA-VERIFY-35: P1873: push 뒤 refresh-screener 실행에서 sec-fundamentals failures의 required-us-gaap-annual-concepts-unavailable 행이 모두 conceptSetVersion sec-annual-concepts.v5를 갖고, TFC·FITB·RF·GS·CRWD·VLO가 data로 옮겨지며, MTB·HBAN·EWBC 재수집 뒤 revenueConcept가 derived:InterestIncomeExpenseNet+NoninterestIncome이고 margin이 보류되지 않는지 확인한다. 미국 핵심 순위 수가 747 근처인지 본다. 닫음 2026-12-06: origin/data-store sec-fundamentals (12-06T00:25Z): unsupported-concept failures 7 (4 v7, 3 old ETF rows GLD/IBIT/UVXY unversioned); TFC/FITB/RF/GS/CRWD/VLO in data; MTB/HBAN/EWBC revenueConcept derived:InterestIncomeExpenseNet+NoninterestIncome, margin 29.4/27.1/45.2 not held. verify_by: push 뒤 refresh-screener 2~3회 실행 후 data-store 원장과 screener.json 검사
- [ ] QA-VERIFY-36: P1874 push 뒤 첫 refresh-data에서 rotationHistory 행마다 trail 20점이 있고 테마 화면 산점도·카드·막대 배지가 같은 정착 사분면을 보이며, 첫 스크리너 갱신에서 vcpStage 분포 변화(near_pivot·breakout 수)를 기록하고, 다음 주간 scenario-outcomes 갱신에서 themes[*].basis가 relative-banded가 된다. verify_by: push 뒤 public-data/data.json rotationHistory·screener.json·scenario-outcomes.json과 운영 사이트 테마 화면 확인

## v57.83 급변 구간 재생 (2026-10-16)
- 완료 1건: QA-REPLAY-01

## v57.71 오늘의 한 문장 (v57.71) (2026-10-15)
- 완료 1건: QA-VERIFY-32

## v57.70 직전 종가 세션 날짜 (v57.70) (2026-10-15)
- 완료 1건: QA-VERIFY-31

## v57.69 급락일 시장 해설 (v57.69) (2026-10-15)
- [ ] QA-VERIFY-30: P1800 배포 후 다음 refresh-data 산출물의 marketAnalysis가 큰 움직임의 원인을 헤드라인에 귀속하고, CPI가 오른 달에 물가 둔화를 단정하지 않으며, 코스피 3% 이상 움직인 날 코스피를 언급한다(또는 retained/blocked로 정직하게 표시). verify_by: push 뒤 다음 refresh-data의 public-data/data.json marketAnalysis·semanticIssues 확인

## v57.68 한국 지수 전일 종가 (v57.68) (2026-10-15)
- [ ] QA-VERIFY-29: P1799 배포 후 KRX 개장 직후(09:00~09:30 KST) refresh-data 1회 뒤 market-snapshot.json ^KS11/^KQ11 previousValue가 market-temperature.json의 직전 KST 종가와 같고, 홈 화면 한국 지수 등락률이 그 기준으로 표시된다. verify_by: push 뒤 다음 KRX 개장 직후 산출물과 운영 사이트 홈 확인

## v57.67 개인 데이터 키 퇴역 (v57.67) (2026-10-15)
- [x] QA-VERIFY-28: v57.67 배포와 BOK_API_KEY·KOSIS_API_KEY Secret 등록, Deploy AI proxy 실행 후: 운영 사이트 설정에 개인 키 입력칸이 없고, 거시 화면 한국은행 기준금리·KR CPI가 운영자 중계로 채워지며, 재무 화면 실적 캘린더가 공용 수집 자료로 보인다. 대상 소멸 2026-12-06: /relay removed v60.39 (cloudflare-worker-proxy.js:26-27); no BOK_API_KEY/KOSIS_API_KEY in repo secrets or workflows; BOK rate is a manual reference (ci-data-refresh-audit WARN 'BOK policy: next-meeting-passed-update-needed', issue #192 open) verify_by: Secret 등록·Worker 재배포 후 운영 사이트 설정·거시·재무 화면 확인

## v57.66 SEC 다중 클래스 주식 수 (v57.66) (2026-10-15)
- 완료 1건: QA-VERIFY-27

## v57.65 SEC 원장 digest 대조 (2026-10-15)
- 완료 1건: QA-SEC-STALE-LEDGER-01

## v57.61 라이브 10인 점검 후속 v57.56 (2026-10-14)
- 완료 1건: QA-VERIFY-26

## v57.59 라이브 10인 점검 후속 v57.56 (2026-10-14)
- 완료 1건: QA-VERIFY-25

## v57.58 라이브 10인 점검 후속 v57.56 (2026-10-14)
- 완료 1건: QA-VERIFY-24, QA-VERIFY-25

## v57.56 라이브 10인 점검 후속 v57.56 (2026-10-14)
- 완료 1건: QA-VERIFY-23

## v57.55 라이브 10인 점검 v57.55 (2026-10-14)
- 완료 1건: QA-VERIFY-22

## v57.54 검증 스킬 (2026-10-14)
- 완료 1건: QA-VERIFY-21

## v57.53 검증 스킬 (2026-10-13)
- 완료 1건: QA-VERIFY-20

## v57.52 검증 스킬 (2026-10-13)
- [ ] QA-VERIFY-19: P1718~P1730: 배포 후 Worker /health의 schedulerDispatch.lastObservation이 accepted 또는 recent-success이고 refresh-data 실행 간격이 1시간 이내로 줄며, data.json에 newsIntraday가 발행되고 marketAnalysis가 verified(또는 retained)로 나오며, 운영 사이트 005930 히어로 등락률이 스크리너 ret1d와 같다. verify_by: push·배포 뒤 2~3시간 Worker /health·gh run list·운영 사이트 확인

## v57.51 검증 스킬 (2026-10-13)
- 완료 1건: QA-VERIFY-18

## v57.50 검증 스킬 (2026-10-13)
- 완료 1건: QA-VERIFY-17

## v57.49 검증 스킬 (2026-10-13)
- 완료 1건: QA-VERIFY-16

## v57.48 verify-aio user-path verification (2026-10-13)
- 완료 5건: QA-VERIFY-09, QA-VERIFY-10, QA-VERIFY-11, QA-VERIFY-12, QA-VERIFY-13
- [ ] QA-VERIFY-14: P1680: 테마 화면에서 '섹터별 숫자'를 열고 타일을 한 번 누른 뒤 시세 갱신이 와도 접힘과 선택이 유지된다. verify_by: 배포 사이트 테마 화면에서 장중 시세 갱신 후 확인
- [ ] QA-VERIFY-15: P1681: 미국 종가가 최신 거래일보다 오래된 동안 테마 표·테마 상세·AI 테마 답변이 '지금 주도'를 단정하지 않고 기준일 참고로 말한다. verify_by: 데이터 갱신 전 시간대에 배포 사이트 테마 화면과 AI 테마 질문 1회

## v57.47 깊이 보기 학습 접힘 (2026-10-12)
- 완료 12건: QA-DEEP-DIVE-01, QA-STRESS-OUTCOMES-01, QA-SPEED-01, QA-QA-SPEED-01, QA-VERIFY-01, QA-VERIFY-02, QA-VERIFY-03, QA-VERIFY-04, QA-VERIFY-05, QA-VERIFY-06, QA-VERIFY-07, QA-VERIFY-08
- [ ] QA-DEEP-DIVE-02: P1663: 투자 심리 지표 카드와 시장 폭 화면에 공용 깊이 보기 접힘이 있다. verify_by: verify-aio skill (시장 상태 화면 #sentiment .regime-axis-deep 6개; ci-responsive-browser-check는 이 접힘을 단언하지 않음; 정적 구조는 ci-codex-structure-regression-fixture P1663)
- [x] QA-WATCHDOG-LATCH-01: P1665: 감시 실행은 자기 직전 실패만으로 실패하지 않고, Worker 갱신 호출 토큰이 없으면 data-plane이 재배포된다. 닫음 2026-12-06: data-watchdog 47624961257 success at 07:52Z right after failures (failures were real: pages-ai-provider-account 429); data-plane /health schedulerDispatch.configured true. verify_by: push 후 data-watchdog 다음 실행 + data-plane /health schedulerDispatch.configured
- [x] QA-REFRESH-LOCK-01: P1666: 갱신 생산 job만 refresh-data 잠금을 갖고, 수렴 대기는 converge job에서 돌며, 감시는 Pages 배포 완료를 따라 실행된다. 닫음 2026-12-06: refresh-data.yml: only job 'refresh' holds group refresh-data (l.92-93), 'converge' uses live-convergence (l.694-695); data-watchdog runs arrive as workflow_run from Pages deploy. verify_by: push 후 Refresh market data 실행의 job 구성과 Data freshness watchdog 이벤트(workflow_run) 확인

## v57.46 AI 웹검색 단일 경로 (2026-10-12)
- 완료 3건: QA-WEBSEARCH-SINGLE-01, QA-HISTORY-CLOSE-01, QA-SCORE-AI-01
- [ ] QA-BASIS-KEYBOARD-01: P1658: 근거 설명 카드는 키보드 초점으로 근거를 열 수 있고, 평소 화면에는 버튼이 보이지 않는다. verify_by: verify-aio skill (Tab → 근거 버튼 → aio-basis-card 표시; ci-responsive-browser-check 미포함, 초점 크기만 ci-accessibility-matrix-check P1658)
- [ ] QA-SIGNAL-LENGTH-01: P1659: 시장 상태 축 카드는 대표 수치 1행과 바뀌는 조건만 펼치고 나머지는 접는다. verify_by: verify-aio skill (#signal regime-board 높이·접힘; ci-responsive-browser-check는 6축 존재만 단언)

## v57.45 AI 패널·모바일 입력 (2026-10-12)
- 완료 3건: QA-AI-ALWAYS-ON-01, QA-MOBILE-TYPING-01, QA-FREE-DATA-01

## v57.44 한국장·AI 해설 표면 (2026-10-12)
- 완료 3건: QA-KR-SESSION-01, QA-FUND-AGE-01, QA-CHAT-CONTRACT-01

## v57.43 시장 읽기 시간 정렬 (2026-10-12)
- 완료 6건: QA-CODEX-TIME-01, QA-CODEX-AI-01, QA-CODEX-ENTITY-01, QA-CODEX-REFRESH-01, QA-CODEX-NEWS-01, QA-CODEX-CANON-01

## v57.42 생산 레인 크기 (2026-10-12)
- 완료 12건: QA-SEC-PROJECTION-01, QA-SCENARIO-GUIDANCE-01, QA-CHART-INTERVALS-01, QA-AI-REGIME-CONTEXT-01, QA-RESEARCH-LIVE-OBS-01, QA-REGIME-RADAR-01, QA-CREDIT-TIERS-01, QA-CHART-EXTENSION-01, QA-TICKER-SUMMARY-01, QA-HOME-SECTORS-01, QA-RESEARCH-SHELF-01, QA-BASIS-CARD-01

## v57.41 재렌더 상태 보존 (2026-10-12)
- 완료 2건: QA-RERENDER-DISCLOSURE-01, QA-OVERLAY-ROUTE-01

## v57.40 종목 분석 구조·시장 분리 (2026-10-12)
- 완료 6건: QA-ENTITY-SUMMARY-01, QA-SCREENER-MARKET-01, QA-CHART-SCENARIOS-01, QA-FISCAL-QUALITY-01, QA-REGIME-CONTINUITY-01, QA-KR-SESSION-FRESHNESS-01

## v57.39 시장 폭·테마·사전 (2026-10-11)
- 완료 4건: QA-BREADTH-THEME-GLOSSARY-01, QA-AI-CONTENT-COVERAGE-01, QA-THEME-MEMBERS-COMPARISON-01, QA-COMPARISON-BASIS-01

## v57.38 반응형 화면 (2026-10-11)
- 완료 2건: QA-RESPONSIVE-01, QA-MARKET-IDENTITY-01

## v57.36 조건부 공용 AI 웹검색 (2026-10-11)
- 완료 2건: QA-NATIVE-SEARCH-01, QA-SEARCH-TOGGLE-01

## v57.35 공용 연결과 개인 공급자 (2026-10-11)
- 완료 1건: QA-CONNECTION-01

## v57.34 모드와 자료 사고 체계 (2026-10-11)
- 완료 3건: QA-THEME-INTERACTION-01, QA-RESEARCH-REASONING-01, QA-RESEARCH-SEARCH-01

## v57.33 REA·SaveTicker 참조 적용 (2026-10-11)
- 완료 3건: QA-REFERENCE-NEWS-01, QA-REFERENCE-SNAPSHOT-01, QA-REFERENCE-EVIDENCE-01

## v57.32 운영 자동화·분석 검증 (2026-10-10)
- 완료 10건: QA-OPS-ANALYSIS-01, QA-OPS-DISPATCH-01, QA-OPS-HEALTH-01, QA-OPS-SLO-01, QA-OPS-ALERT-01, QA-V5732-01, QA-V5732-02, QA-V5732-03, QA-V5732-04, QA-V5732-05

## v57.31 v57.31 merge and decision batch (2026-10-10)
- 완료 30건: QA-V5731-01, QA-V5731-02, QA-V5731-03, QA-V5731-04, QA-V5731-05, QA-V5731-06, QA-V5731-07, QA-V5731-08, QA-V5731-09, QA-V5731-10, QA-V5731-11, QA-V5731-12, QA-V5731-13, QA-V5731-14, QA-V5731-15, QA-V5731-16, QA-V5731-17, QA-V5731-18, QA-V5731-23, QA-V5731-24, QA-V5731-25, QA-V5731-26, QA-V5731-27, QA-V5731-28, QA-V5731-29, QA-V5731-30, QA-V5731-31, QA-V5731-32, QA-V5731-33, QA-V5731-34, QA-WATCHDOG-LATCH-01, QA-VERIFY-19
- [ ] QA-V5731-19: AAII degradation warns without blocking refresh. verify_by: next refresh-data run with AAII unavailable
- [ ] QA-V5731-20: Market analysis status is explained on every run — a verified run's claims match the published inputs, a held run names the failed check, and the held/verified count over the window is reported (v57.84: 'verified on most runs' rewarded passing over correct holds). verify_by: public-data/data.json marketAnalysis.status + reason over the next 10 refresh runs
- [ ] QA-V5731-21: the sentiment composite is a met-condition count (n of 7 conditions), not a calibrated score or a likelihood; each missing condition shows as missing (never counted as met or unmet) and the card states n of available, not n of 7, when inputs are absent (v57.84 revision). verify_by: #sentiment composite card condition count after push
- [x] QA-V5731-22: An extreme screener P/E is reconciled against the filing (shares class and scale, EPS period, units) before it is kept or held — a very high P/E from a tiny profit is legitimate, a share-scale error is not (v57.84: 'above 5,000' is not the test). 닫음 2026-12-06: screener.json PKG pe 30.66; all 10 rows with pe>300 (CRWD 2851, PANW 842, AEHR 789, GPC 556, TSLA 504...) carry valuationSharesCheck eps-consistent (635 eps-consistent, 9 turnover-plausible overall) verify_by: after next SEC refresh: public-data/screener.json PKG pe vs SEC companyfacts

## v57.29 공유 기반 아키텍처 회귀 (2026-10-08)
- 완료 3건: QA-ARCH-1518, QA-RELEASE-1518, QA-AI-1519

## v57.28 Codex 브라우저 감사 v57.27 반영 (2026-10-08)
- 완료 13건: QA-BRW-01, QA-BRW-02, QA-BRW-03, QA-BRW-04, QA-BRW-05, QA-BRW-06, QA-BRW-07, QA-BRW-08, QA-BRW-09, QA-BRW-10, QA-BRW-11, QA-BRW-12, QA-BRW-13

## v57.08 거시 direction reads (2026-10-03)
- 완료 1건: QA-MACRO-HISTORY-LIVE-01

## v57.06 GPT-6 Luna shared AI migration (2026-10-03)
- 완료 6건: QA-AI-LUNA-01, QA-AI-LUNA-LIVE-01, QA-PROVIDER-OWNERSHIP-01, QA-PROVIDER-LIVE-01, QA-PROVIDER-STRUCTURE-01, QA-AI-READINESS-01, QA-BOUNDARY-AI-LIVE-01

## v56.89 Screen honesty (2026-10-01)
- 완료 1건: QA-UX-SOURCE-01

## v56.88 Page decision scope (2026-10-01)
- 완료 1건: QA-SEMANTIC-SCOPE-01

## v56.87 Semantic, financial and operating-budget audit (2026-09-30)
- 완료 8건: QA-SEMANTIC-DATA-01, QA-SEMANTIC-VAULT-01, QA-SEMANTIC-DEPLOY-01, QA-SEMANTIC-UI-01, QA-SEMANTIC-BUDGET-01, QA-SEMANTIC-FORMAT-01, QA-SEMANTIC-PRODUCER-01, QA-SEMANTIC-CURRENT-01
- [ ] QA-SEMANTIC-DEPLOY-02: Bot-advanced main converges Pages and both Workers using specifically approved dispatch CI consumption; proposal is pending and not applied. verify_by: P1351 approved DEPLOYMENT-PROPOSAL.md implementation + isolated driver regression + CI-attested live probe
- [ ] QA-SEMANTIC-ROTATION-01: The durable derived RRG artifact reaches the native provider while preserving aligned completed sessions, raw-price limits, failed observations and reference-only use. verify_by: P1358 ci-rotation-history-check + ci-esm-core-unit-check + Actions producer run + real-data themes screenshot

## v56.86 continued reconstruction audit (2026-09-30)
- 완료 3건: QA-OPS-AG-05, QA-OPS-NAV-01, QA-DATA-62

## v56.85 parallel dead-code trim, harness governance (2026-09-30)
- 완료 3건: QA-OPS-AG-03, QA-OPS-AG-04, QA-UX-11

## v56.84 facade trim, orphaned initializers, MA fallback (2026-09-30)
- 완료 5건: QA-UX-10, QA-DATA-60, QA-DATA-59, QA-OPS-AG-02, QA-DATA-61

## v56.83 deploy blockers, Worker rollback, FRED retry, delegation routines (2026-09-29)
- 완료 4건: QA-OPS-SEC-01, QA-OPS-DEP-01, QA-DATA-58, QA-OPS-AG-01

## v56.82 self-audit split, Masters budget, tooltip targets, route-count follow-up (2026-09-29)
- 완료 1건: QA-OPS-QA-01

## v56.81 close-basis score, one status vocabulary, desktop-only, Masters and KR themes (2026-09-29)
- 완료 5건: QA-UX-08, QA-UX-06, QA-DATA-57, QA-UX-07, QA-UX-09

## v56.80 home numbers-first first screen and record-fix ledger flow (2026-09-29)
- 완료 2건: QA-UX-05, QA-OPS-REC-01

## v56.79 options route retirement (2026-09-29)
- 완료 1건: QA-ROUTE-19

## v56.78 KR ticker route, reference size filter, stale-note and tooltip usability (2026-09-28)
- 완료 4건: QA-UX-02, QA-DATA-56, QA-UX-03, QA-UX-04

## v56.77 full-audit user-visible fixes and full personal-data backup (2026-09-28)
- 완료 2건: QA-UX-01, QA-DATA-55

## v56.76 knowledge candidate workspace symlink containment (2026-09-28)
- 완료 1건: QA-DATA-54

## v56.75 operations alert source collector (2026-09-28)
- 완료 1건: QA-OPS-03

## v56.74 private AI usage observation source (2026-09-28)
- 완료 1건: QA-OPS-02

## v56.73 operator alert policy (2026-09-28)
- 완료 1건: QA-OPS-01

## v56.72 knowledge build candidate artifact (2026-09-28)
- 완료 1건: QA-DATA-52

## v56.72 annual exchange-calendar review reminder (2026-09-28)
- 완료 1건: QA-DATA-53

## v56.67 macro calendar candidate review safeguards (2026-09-28)
- 완료 1건: QA-DATA-48

## v56.69 attested Worker auto-deploy and smoke rollback (2026-09-28)
- 완료 1건: QA-DATA-49

## v56.71 SEC 13D/G polling and 13F filing-season imports (2026-09-28)
- 완료 1건: QA-DATA-51

## v56.70 Worker deployment convergence recovery (2026-09-28)
- 완료 1건: QA-DATA-50

## v56.65 generated Principles lesson parity (2026-09-28)
- 완료 1건: QA-DATA-47

## v56.64 annual exchange calendar (2026-09-28)
- 완료 1건: QA-DATA-46

## v56.63 monthly screener-universe review report (2026-09-28)
- 완료 1건: QA-DATA-45

## v56.56 F-52 뉴스 분석 최소 표본 게이트 (2026-09-27)
- 완료 2건: QA-DATA-26, QA-DATA-27

## v56.58 live-core strict lineage·legacy F-52 표본 경계 (2026-09-27)
- 완료 4건: QA-DATA-30, QA-DATA-29, QA-DATA-31, QA-DATA-33
- [ ] QA-DATA-32: market-snapshot 실패·불일치·12시간 stale 시에만 실패 진단 artifact를 남긴다. 값은 registry Tier-0 ID, 품질/세션 enum, bounded count·coverage만 포함하고 provider 자유 문자열·payload·credential은 제외한다. 로컬 redaction·크기·freshness fixture와 capture/upload workflow contract가 통과했는지 확인한다. 원격 artifact 실제 내용은 캡처 workflow가 포함된 revision의 다음 scheduled refresh에서 인수한다. verify_by: `ci-data-refresh-audit.mjs` P1289/R639 redaction·size·freshness fixture와 static capture/upload contract; 다음 `Refresh market data` failure artifact read-only review.

## v56.61 strict freshness and macro-source contracts (2026-09-27–28)
- 완료 11건: QA-DATA-34, QA-DATA-35, QA-DATA-36, QA-DATA-37, QA-DATA-38, QA-DATA-39, QA-DATA-40, QA-DATA-41, QA-DATA-44, QA-DATA-42, QA-DATA-43

## v56.57 운영·저장 뉴스·CI 실패 증거 (2026-09-27)
- 완료 2건: QA-DATA-28, QA-CI-01

## v56.55 E0 원자 전환·portfolio reader 단일화 (2026-09-27)
- 완료 4건: QA-E0-ATOMIC, QA-E0-VIEWSTATE-PRODUCER, QA-E0-SHELL-EFFECT-ORDER, QA-E0-READERS

## v56.48 E7 잔여 — 감사 3종 결함 클러스터 + 큐 3종 (2026-09-25)
- 완료 3건: QA-THM-CLEANUP, QA-GLOSSARY-SWEEP, QA-THM-35, QA-E5-RECEIPT

## v56.47 E3/E4 FX 계획 4 — 백테스트 통화축 (2026-09-25)
- 완료 2건: QA-FX-CONSUMERS, QA-FX-SERIES, QA-FX-REFRESH

## v56.46 E3/E4 FX 통화축 선행 BLOCKER (2026-09-25)
- 완료 3건: QA-FX-AXIS, QA-FX-REFRESH, QA-FX-CONSUMERS

## v56.45 E6 A05 요청별 출처 소유권 (2026-09-25)
- 완료 2건: QA-AI-A05, QA-AI-A05-STREAM

## v56.42 E5 R24-07 SLO 예정 도착 집계 (2026-09-25)
- 완료 2건: QA-E5-SLO, QA-E5-RECEIPT

## v56.40 E2 잔여 S-C·S-E·S-F (2026-09-25)
- 완료 4건: QA-E2-SC, QA-E2-SE, QA-E2-SF, QA-E2-40

## v56.39 LC-31/32/35/36/50~53 기사·테마·근거·학습 정직성 (2026-09-25)
- 완료 9건: QA-NEWS-31, QA-NEWS-32, QA-THM-35, QA-THM-36, QA-ATL-50, QA-MST-51, QA-GUIDE-52, QA-PRN-53, QA-FINAL-39

## v56.38 LC-43~49 공개 포트폴리오·시장 표시 정직성 (2026-09-25)
- 완료 8건: QA-PORT-43, QA-PORT-44, QA-PORT-45, QA-MKT-46, QA-MKT-47, QA-MKT-48, QA-MKT-49, QA-PORT-MKT-38

## v56.37 LC-30/22/19/21/29/28/37/38 shard 동치·수량·문장 정직성 (2026-09-25)
- 완료 7건: QA-MST-30, QA-ATL-22, QA-GUIDE-19, QA-GUIDE-21, QA-SENT-29, QA-THM-28, QA-CONTENT-37

## v56.36 LC-39/33/34 교차 라우트 정체성·뉴스 접근성 (2026-09-25)
- 완료 4건: QA-ENT-39, QA-NEWS-33, QA-NEWS-34, QA-NEWS-35

## v56.35 E2 LC-25/26/40~42 스크리너·신호 결과 정직성 (2026-09-25)
- 완료 8건: QA-SCR-40, QA-SCR-25, QA-SCR-41, QA-SCR-42, QA-SIG-26, QA-SCR-28, QA-SIG-27, QA-DOC-01, QA-01, QA-EXHAUST-98, QA-02

## v56.14 스크리너 frozen-run 동일성 (2026-09-22)
- 완료 1건: QA-SCR-01

## v56 공유/사용자 자격증명 평면 (2026-09-20)
- 완료 22건: QA-CRED-01, QA-CRED-02, QA-CRED-03, QA-CRED-04, QA-CRED-05, QA-CRED-08, QA-CRED-18, QA-CRED-19, QA-CRED-21, QA-CRED-20, QA-CRED-30, QA-CRED-31, QA-CRED-33, QA-CRED-32, QA-CRED-22, QA-CRED-23, QA-CRED-25, QA-CRED-26, QA-CRED-27, QA-CRED-29, QA-CRED-15, QA-CRED-07, QA-VERIFY-28, QA-CRED-14, QA-DATA-29
- [x] QA-CRED-14: **`/relay`와 데이터 프록시의 실효 방어는 라이브에서 아직 검증되지 않았고, 위조 클라이언트 위험은 남아 있다.** Origin 강제는 비브라우저 클라이언트가 헤더를 위조하면 통과하고, `AIO_APP_TOKEN` 값은 공개 클라이언트 JS에 상수가 있으며(`_aioAppToken`), 레이트리밋 바인딩은 **로케이션별**이라 전역 상한이 아니다. 따라서 위조 클라이언트는 `/relay`로 운영자 FRED/BOK/KOSIS 쿼터를 하루 `RELAY_DAILY_CAP`(기본 2000)까지 소진시킬 수 있고, 일반 프록시에는 일일 캡이 아예 없다. 또한 대시보드 스크린샷 기준으로 라이브 `aio-proxy`는 **커밋 `6ef2561d`(2026-08-29)** 를 실행 중이고 `AIO_APP_TOKEN`·`RELAY_DAILY_CAP`·relay 키가 아직 없으며, 배포된 코드에 `/relay` 자체가 없다. 대상 소멸 2026-12-06: /relay route removed v60.39 (cloudflare-worker-proxy.js:26-27); /health has no relay block; verify_by (a)-(c) cannot run. verify_by: `deploy-ai-proxy.yml` 재배포 후 (a) `/health`가 `relay.appTokenRequired===true`·`relay.configured.fred===true`를 보고하고 `AIO_APP_REVISION`이 v56인지, (b) 위조 Origin + 무토큰 요청이 403/429로 막히는지, (c) `RELAY_RATE_LIMITER` 계열 429가 Workers Logs에 실제로 나타나는지
- [ ] QA-CRED-24: **`provider === 'POST'/'POSTPOST'` 경로에 같은 계열의 불일치가 남아 있다.** 이 분기는 스케줄을 보지 않고 무조건 `AFTER_HOURS`를 반환하는데, 품질 매퍼가 그 라벨을 24h로 제한한다. 실측된 실패 경로는 아니었으므로 관측 없이 바꾸지 않았다. verify_by: 이 분기를 타는 실제 피드가 관측되면(스냅샷 status의 `errors`에 `AFTER_HOURS`가 등장) 세션 스케줄과 정합화하고 `ci-market-snapshot-contract-check.mjs`에 힌트 `POST` 케이스를 추가
- [x] QA-CRED-16: 캐시 수명은 층마다 따로 선언되지만 같은 자원 종류에서 어긋나지 않는다(2026-12-06 측정: 뉴스 1,800초 일치, 서비스 워커는 프록시 응답과 빠른 시세를 저장하지 않음, 옛 FRED 1시간 층과 /relay는 없어짐). 층별 값은 ci-service-worker-cache-policy-check의 cache-lifetimes 절 표와 대조된다. verify_by: node scripts/ci-service-worker-cache-policy-check.mjs
- [ ] QA-CRED-17: **알림 공백과 죽었을 가능성이 있는 감사.** (a) `operations-alert.yml`은 `workflow_run` 이벤트로 동작하는데 `ensure-live-convergence.mjs`가 기본 `GITHUB_TOKEN`으로 디스패치한 CI/Pages 실행은 `workflow_run`을 발생시키지 않으므로, **봇이 스스로 만든 실행의 실패는 아무에게도 알려지지 않는다**. (b) `AIO.getShellAssetIntegrityAudit`(`js/aio-core.js:10576`)이 `sw.js`에서 `/SHELL_ASSETS\s*=\s*\[/`로 배열을 찾는데 이는 `CRITICAL_SHELL_ASSETS`의 **부분 문자열 우연**으로만 일치한다 — 이름을 바꾸면 감사가 조용히 `SHELL_ASSETS 패턴 미발견`이 되고, 게다가 이 함수를 호출하는 곳을 찾지 못했다(dead code 가능성). verify_by: (a) `ci-workflow-compaction-check.mjs` + 알림 경로에 디스패치 실행 포함 여부 확인, (b) `js/aio-core.js`의 호출부 존재 여부와 정규식이 실제 식별자를 요구하도록 고친 뒤 `ci-runtime-contract-check.mjs`
- [x] QA-CRED-06: operator CI secrets `TWELVE_DATA_API_KEY`·`FINNHUB_API_KEY` (used only by producers in Actions: `refresh-data.yml` 2차 시세 폴백, `refresh-screener.yml` 어닝 캘린더) must exist; the personal-key UI is retired, so these secrets are the only key path. 없으면 두 레인이 조용히 비므로 존재를 확인한다. 닫음 2026-12-06: gh secret list: TWELVE_DATA_API_KEY and FINNHUB_API_KEY present; ci-operator-secrets-contract-check OK. verify_by: `ci-operator-secrets-contract-check.mjs` + 운영자 시크릿 목록 대조(`_context/OPERATOR-RUNBOOK.md` §1)

## v55.06 작업 환경 루프 보강 (2026-09-19)
- 완료 22건: QA-EXHAUST-74, QA-EXHAUST-75, QA-EXHAUST-76, QA-EXHAUST-77, QA-EXHAUST-96, QA-EXHAUST-97, QA-EXHAUST-78, QA-EXHAUST-79, QA-EXHAUST-80, QA-EXHAUST-82, QA-EXHAUST-87, QA-EXHAUST-89, QA-EXHAUST-93, QA-EXHAUST-91/92, QA-EXHAUST-95, QA-EXHAUST-90, QA-EXHAUST-94, QA-EXHAUST-88, QA-EXHAUST-86, QA-EXHAUST-84, QA-EXHAUST-81, QA-EXHAUST-91, QA-AICHAT11
- [x] QA-EXHAUST-98: **`affected` 프로파일의 skip 의미를 감사한다(P1141).** 이번 세션에서 블록 A 추출이 `browser-chat-ui-state`를 깨뜨렸는데, 그 게이트는 `affected` 실행에서 **skip**되어 통과로 보였고, 리베이스 후 skip=0이 되면서 처음 실패가 드러났다. 즉 "affected PASS"가 추출 안전성의 증거가 되지 못한다. 확인할 것: (a) skip이 "그룹 미선택"인지 "입력 미변경"인지, (b) `inputs`를 선언하지 않은 게이트(예: `browser-chat-ui-state`는 `timeoutMs`·`usesLocalServer`만 있고 `inputs` 없음)가 어떤 규칙으로 선택·skip되는지, (c) `js/**` 패턴이 `browser-runtime` 그룹을 실제로 포함하는데도 왜 skip됐는지. 닫음 2026-12-06: qa-runner affected --files js/aio-core.js --list and --files src/ui/chat/panel.js --list both select browser-chat-ui-state (gate now inputClass code); ci-qa-runner-behavior-check OK. verify_by: ci-qa-runner-behavior-check + 회귀 픽스처(추출 파일만 바꿨을 때 해당 게이트가 반드시 실행되는지)
- [x] QA-EXHAUST-85: **이스케이프 잔여 폴백 4곳을 수렴시킨다.** P1126에서 문자 집합이 동일한 재구현 2건은 위임으로 합쳤고 ui의 3-char 사본은 동작 변경으로 처리했지만, `typeof escHtml === 'function' ? escHtml(x) : <인라인 이스케이프>` 방어 폴백이 아직 남아 있다 — `aio-core.js:4139`, `aio-core.js:4189`, `aio-core.js:27162`, `aio-data.js:11630`, `index.html:14133`(`_escHtmlSafe`). core는 상한까지 1줄이라 폴백 제거로 순감을 만들어야 하고, index.html은 2단계 인라인 추출 후에 다루는 것이 안전하다. 닫음 2026-12-06: v60.90: js/aio-core.js와 js/aio-qa-audits.js의 escHtml 대체 분기를 지웠고 ci-structural-check가 같은 분기를 막는다. verify_by: node scripts/ci-structural-check.mjs && node scripts/ci-shared-primitive-ratchet-check.mjs
- [ ] QA-EXHAUST-83: **개인화 요청의 suitability 전제는 여전히 만족 불가다.** P1120은 차단을 공시로 우회했을 뿐, `question-planner.js:90`이 계속 `suitabilityProfile: null, evidenceComplete: false`를 넘기므로 개인화/실행 요청은 **항상** `suitability-profile-required`+`current-evidence-required` limitation을 달고 나간다. 실제 프로필을 공급하는 경로가 없어 "조건부 허용"(`allowed: true`) 상태에는 도달할 수 없다 — R617(1)의 잔여 사례다. verify_by: ci-ai-intelligence-contract-check (프로필 공급 경로가 생기면 limitation이 사라져야 한다)

## v55.05 차단 경계 → 공시 재배치 (2026-09-19)
- 완료 3건: QA-EXHAUST-71, QA-EXHAUST-72, QA-EXHAUST-73

## v55.04 semantic fix residuals 종결 (2026-09-19)
- 완료 4건: QA-EXHAUST-67, QA-EXHAUST-68, QA-EXHAUST-69, QA-EXHAUST-70

## v55.03 중첩 산출물 전수 감사와 구조 보강 (2026-09-18)
- 완료 7건: QA-EXHAUST-60, QA-EXHAUST-61, QA-EXHAUST-62, QA-EXHAUST-63, QA-EXHAUST-64, QA-EXHAUST-65, QA-EXHAUST-66

## v55.02 데이터 의미·정합성 전수 감사 (2026-09-18)
- 완료 13건: QA-EXHAUST-47, QA-EXHAUST-48, QA-EXHAUST-49, QA-EXHAUST-50, QA-EXHAUST-51, QA-EXHAUST-52, QA-EXHAUST-53, QA-EXHAUST-54, QA-EXHAUST-55, QA-EXHAUST-56, QA-EXHAUST-60, QA-EXHAUST-57, QA-EXHAUST-65, QA-EXHAUST-58, QA-EXHAUST-66, QA-EXHAUST-59

## v54.96 QA 계약·감사 경계 (2026-09-15)
- 완료 16건: QA-EXHAUST-31, QA-EXHAUST-32, QA-EXHAUST-33, QA-EXHAUST-34, QA-EXHAUST-35, QA-EXHAUST-36, QA-EXHAUST-37, QA-EXHAUST-38, QA-EXHAUST-39, QA-EXHAUST-40, QA-EXHAUST-41, QA-EXHAUST-42, QA-EXHAUST-43, QA-EXHAUST-44, QA-EXHAUST-45, QA-EXHAUST-46, QA-BOUNDARY-KNOWLEDGE-01

## v54.95 상태 저장소 불변성·구독 격리 (2026-09-12)
- 완료 7건: QA-EXHAUST-24, QA-EXHAUST-25, QA-EXHAUST-26, QA-EXHAUST-27, QA-EXHAUST-28, QA-EXHAUST-29, QA-EXHAUST-30

## v54.85 채팅 가독성과 근거 전달 (2026-09-10)
- 완료 2건: QA-AI-RESPONSE-REFLOW, QA-AI-QUOTE-PROVENANCE

## v54.84 AI 및 데이터 의미 검증 (2026-09-09)
- 완료 9건: QA-AI-IDENTITY, QA-AI-KNOWLEDGE-LINK, QA-AI-ANALYSIS-WIRING, QA-AI-STREAM-LIFETIME, QA-AI-UI-STATE, QA-DATA-RAW-ATOMIC, QA-MARKET-CALENDAR, QA-KNOWLEDGE-DEEP-AUTHORING, QA-AI-LIVE-QUALITY, QA-BOUNDARY-KNOWLEDGE-01, QA-BOUNDARY-AI-LIVE-01

## v54.76 working-tree audit continuation (2026-09-05)
- 완료 7건: QA-PORTFOLIO-VALUATION, QA-PERF-OBSERVATION, QA-PERF-HYDRATION, QA-EXHAUST-20, QA-EXHAUST-21, QA-EXHAUST-22, QA-EXHAUST-23

## v54.76 exhaustive audit checkpoint (2026-09-02)
- 완료 19건: QA-EXHAUST-01, QA-EXHAUST-02, QA-EXHAUST-03, QA-EXHAUST-04, QA-EXHAUST-07, QA-EXHAUST-08, QA-EXHAUST-09, QA-EXHAUST-10, QA-EXHAUST-11, QA-EXHAUST-12, QA-EXHAUST-13, QA-EXHAUST-14, QA-EXHAUST-15, QA-EXHAUST-16, QA-EXHAUST-17, QA-EXHAUST-18, QA-EXHAUST-19, QA-EXHAUST-05, QA-EXHAUST-06, QA-BOUNDARY-KNOWLEDGE-01, QA-BOUNDARY-DATA-RIGHTS-01

## v54.73 independent code/history audit (2026-08-31)
- 완료 6건: QA-AUDIT-20260831-01, QA-AUDIT-20260831-02, QA-AUDIT-20260831-03, QA-AUDIT-20260831-04, QA-AUDIT-20260831-05, QA-AUDIT-20260831-06, QA-BOUNDARY-DATA-RIGHTS-01

## v54.72 deep supplied-materials structural pass (2026-08-31)
- 완료 6건: QA-REF-20260831-01, QA-REF-20260831-02, QA-REF-20260831-03, QA-REF-20260831-04, QA-REF-20260831-05, QA-REF-20260831-06

## v54.71 supplied research integration (2026-08-30)
- 완료 6건: QA-REF-20260830-01, QA-REF-20260830-02, QA-REF-20260830-03, QA-REF-20260830-04, QA-A11Y-20260830-01, QA-REF-20260830-05, QA-BOUNDARY-DATA-RIGHTS-01

## v54.70 actual desktop journey (2026-08-30)
- 완료 5건: QA-USER-01, QA-USER-02, QA-USER-03, QA-USER-04, QA-USER-05, QA-BOUNDARY-HUMAN-01

## v54.69 continuity repairs (2026-08-30)
- 완료 5건: QA-CONT-01, QA-CONT-02, QA-CONT-03, QA-CONT-04, QA-CONT-05

## v54.68 source-to-screen structural repairs (2026-08-30)
- 완료 5건: QA-FLOW-01, QA-FLOW-02, QA-FLOW-03, QA-FLOW-04, QA-FLOW-05

## v54.65 reference provenance and official-calendar rollover (2026-08-29)
- 완료 3건: QA-DATA-24, QA-DATA-25, QA-RUNTIME-01

## v54.64 AI Web Research, knowledge retrieval and useful-answer boundary (2026-08-28)
- 완료 8건: QA-AUTO01, QA-AICHAT11, QA-AICHAT12, QA-AICHAT13, QA-AICHAT14, QA-AICHAT15, QA-AICHAT16, QA-AICHAT17, QA-BOUNDARY-AI-LIVE-01

## v54.63 source-to-screen data and research-model reconstruction (2026-08-28)
- 완료 23건: QA-DATA-01, QA-DATA-02, QA-DATA-03, QA-DATA-04, QA-DATA-05, QA-DATA-06, QA-DATA-07, QA-DATA-08, QA-DATA-09, QA-DATA-10, QA-DATA-11, QA-DATA-12, QA-DATA-13, QA-DATA-14, QA-DATA-15, QA-DATA-16, QA-DATA-17, QA-DATA-18, QA-DATA-19, QA-DATA-20, QA-DATA-21, QA-DATA-22, QA-DATA-23, QA-BOUNDARY-DATA-RIGHTS-01, QA-BOUNDARY-HUMAN-01

## v54.62 data truth and end-to-end user-flow remediation (2026-08-26)
- 완료 15건: QA-TRUTH-01, QA-TRUTH-02, QA-TRUTH-03, QA-TRUTH-04, QA-TRUTH-05, QA-TRUTH-06, QA-TRUTH-07, QA-TRUTH-08, QA-TRUTH-09, QA-TRUTH-10, QA-TRUTH-11, QA-TRUTH-12, QA-TRUTH-13, QA-TRUTH-14, QA-TRUTH-15, QA-BOUNDARY-HUMAN-01

## v54.61 prioritized structural reconstruction (2026-08-25)
- 완료 9건: QA-REBUILD-01, QA-REBUILD-02, QA-REBUILD-03, QA-REBUILD-04, QA-REBUILD-05, QA-REBUILD-06, QA-REBUILD-07, QA-REBUILD-08, QA-REBUILD-09, QA-BOUNDARY-HUMAN-01

## v54.60 bounded audit execution and complete reverse-engineering ledger (2026-08-25)
- 완료 8건: QA-AUDIT-01, QA-AUDIT-02, QA-AUDIT-03, QA-AUDIT-04, QA-AUDIT-05, QA-AUDIT-06, QA-AUDIT-07, QA-AUDIT-08, QA-BOUNDARY-HUMAN-01

## v54.59 product, architecture and closed-loop redesign (2026-08-24)
- 완료 16건: QA-ARCH-01, QA-ARCH-02, QA-ARCH-03, QA-ARCH-04, QA-ARCH-05, QA-ARCH-06, QA-ARCH-07, QA-ARCH-08, QA-ARCH-09, QA-ARCH-10, QA-ARCH-11, QA-ARCH-12, QA-ARCH-13, QA-ARCH-14, QA-ARCH-15, QA-ARCH-16

## v54.58 phased QA and delivery pipeline redesign (superseded where noted, 2026-08-24)
- 완료 13건: QA-PIPELINE-01, QA-PIPELINE-02, QA-PIPELINE-03, QA-PIPELINE-04, QA-PIPELINE-05, QA-PIPELINE-06, QA-PIPELINE-07, QA-PIPELINE-08, QA-PIPELINE-09, QA-PIPELINE-10, QA-PIPELINE-11, QA-PIPELINE-12, QA-PIPELINE-13, QA-ARCH-09, QA-ARCH-16

## v54.57 workspace, knowledge and automation-loop redesign (2026-08-23)
- 완료 13건: QA-WORKSPACE-01, QA-WORKSPACE-02, QA-WORKSPACE-03, QA-WORKSPACE-04, QA-WORKSPACE-05, QA-WORKSPACE-06, QA-WORKSPACE-07, QA-WORKSPACE-08, QA-WORKSPACE-09, QA-WORKSPACE-10, QA-WORKSPACE-11, QA-WORKSPACE-12, QA-WORKSPACE-13

## v54.56 market-learning curriculum integration (2026-08-23)
- 완료 7건: QA-PRINCIPLES-REF-01, QA-PRINCIPLES-REF-02, QA-PRINCIPLES-REF-03, QA-PRINCIPLES-REF-04, QA-PRINCIPLES-REF-05, QA-AI-REFERENCE-01, QA-CODEONLY-01

## v54.55 AI public-route and isolated boot verification (2026-08-23)
- 완료 6건: QA-AI-07, QA-BOOT-08, QA-REGRESSION-07, QA-TIER13-07, QA-DEPLOY-08, QA-HUMAN-04, QA-BOUNDARY-HUMAN-01

## v54.54 in-app interaction and cross-route trust audit (2026-08-23)
- 완료 7건: QA-TRUST-06, QA-INTERACTION-06, QA-ROUTE-DETAIL-06, QA-COPY-06, QA-TIER13-06, QA-AI-06, QA-COPY-07, QA-HUMAN-04, QA-BOUNDARY-AI-LIVE-01

## v54.50 ticker-state and visual surface audit (2026-08-23)
- 완료 13건: QA-A11Y-03, QA-A11Y-04, QA-TRUST-04, QA-TRUST-05, QA-DATA-05, QA-VISUAL-01, QA-VIEWPORT-04, QA-VERTICAL-04, QA-SCREENER-04, QA-HEADLESS-05, QA-TIER13-05, QA-DEPLOY-07, QA-HUMAN-03, QA-HUMAN-04, QA-DEPLOY-08

## v54.49 route ownership and release-boundary closure (2026-08-23)
- 완료 8건: QA-RUNTIME-03, QA-CONTRACT-03, QA-FIXTURE-03, QA-BROWSER-03, QA-HEADLESS-04, QA-TIER13-04, QA-DEPLOY-06, QA-HUMAN-02, QA-HUMAN-04, QA-DEPLOY-08

## v54.48 residual-closure currentness/cancellation/accessibility (2026-08-23)
- 완료 8건: QA-TRUST-03, QA-RUNTIME-02, QA-A11Y-02, QA-DATA-03, QA-DATA-04, QA-TIER13-03, QA-DEPLOY-05, QA-HUMAN-01, QA-HUMAN-04, QA-DEPLOY-08

## v54.47 second-pass currentness/cancellation closure (2026-08-23)
- 완료 4건: QA-TRUST-01, QA-TRUST-02, QA-RUNTIME-01, QA-A11Y-01

## v54.43 narrative-first three-page closure (2026-08-22)
- 완료 10건

## v54.42 three-page completeness and route-state closure (2026-08-22)
- 완료 11건: QA-BOUNDARY-KNOWLEDGE-01

## v54.41 external-source state correction (2026-08-22)
- 완료 8건

## v54.40 interaction-scoped detail and current-data closure (2026-08-22)
- 완료 11건: QA-BOUNDARY-KNOWLEDGE-01

## v54.39 three-page runtime budget and completeness boundary (2026-08-22)
- 완료 10건: QA-PAGES-PERF-01, QA-PAGES-PERF-02, QA-PAGES-PERF-03, QA-PAGES-CACHE-01, QA-MASTERS-RUNTIME-01, QA-KNOWLEDGE-RUNTIME-01, QA-TIER13-02, QA-MASTERS-ONLINE-01, QA-KNOWLEDGE-HUMAN-01, QA-DEPLOY-04, QA-BOUNDARY-KNOWLEDGE-01, QA-DEPLOY-08

## v54.38 three-page currentness and learner-flow closure (2026-08-22)
- 완료 11건: QA-MASTERS-13F-29, QA-MASTERS-13F-30, QA-MASTERS-13F-31, QA-KNOWLEDGE-UX-01, QA-KNOWLEDGE-UX-02, QA-PAGES-VIEWPORT-01, QA-PAGES-REGRESSION-01, QA-MASTERS-13F-32, QA-MASTERS-13F-33, QA-KNOWLEDGE-UX-03, QA-DEPLOY-03, QA-BOUNDARY-DATA-RIGHTS-01, QA-BOUNDARY-KNOWLEDGE-01, QA-DEPLOY-08

## v54.37 live AI browser preflight repair (2026-08-21)
- 완료 3건: QA-AI-CORS-01, QA-AI-CORS-02, QA-AI-LIVE-02

## v54.44 user research integration: inference efficiency and macro transmission (2026-08-22)
- 완료 6건: QA-REF-AI-01, QA-REF-AI-02, QA-REF-MACRO-01, QA-REF-CHAT-01, QA-REF-DATA-01, QA-REF-DATA-02, QA-BOUNDARY-DATA-RIGHTS-01

## v54.45 full-route audit and fail-closed rendering fixes (2026-08-22)
- 완료 6건: QA-AUDIT-01, QA-AUDIT-02, QA-AUDIT-03, QA-AUDIT-04, QA-AUDIT-05, QA-AUDIT-DATA-01, QA-BOUNDARY-HUMAN-01

## v54.46 evidence-first copy hardening (2026-08-22)
- 완료 2건: QA-COPY-01, QA-COPY-02

## v54.37 public AI end-to-end reliability (2026-08-18)
- 완료 12건: QA-AIROUTE5, QA-AISTREAM1, QA-AIDEGRADE3, QA-AIDEGRADE4, QA-AIOPS1, QA-AIBROWSER1, QA-DATA-REFRESH-12, QA-SCREENER-FRESHNESS-02, QA-FUND-PIT-01, QA-AILOCAL-01, QA-TIER13-01, QA-AIRELEASE1, QA-HUMAN-04, QA-BOUNDARY-AI-LIVE-01

## v54.36 semantic/reference completion pass (2026-08-18)
- 완료 10건: QA-KNOWLEDGE-DEPTH-03, QA-KNOWLEDGE-RESEARCH-02, QA-ATLAS-EVIDENCE-02, QA-MASTERS-13F-27, QA-PAGES-STRUCTURE-02, QA-KNOWLEDGE-SELF-05, QA-MASTERS-13F-28, QA-DEPLOY-02, QA-DATA-REFRESH-03, QA-SCREENER-FRESHNESS-01, QA-BOUNDARY-KNOWLEDGE-01, QA-BOUNDARY-DATA-RIGHTS-01, QA-DEPLOY-08

## v54.35 sequential quality closure (2026-08-18)
- 완료 10건: QA-MASTERS-13F-23, QA-MASTERS-13F-24, QA-MASTERS-13F-25, QA-KNOWLEDGE-DEPTH-02, QA-ATLAS-CURRENTNESS-01, QA-KNOWLEDGE-FRESHNESS-01, QA-DATA-REFRESH-11, QA-KNOWLEDGE-SELF-04, QA-MASTERS-13F-26, QA-DEPLOY-01, QA-BOUNDARY-DATA-RIGHTS-01, QA-DEPLOY-08

## v54.34 structural quality and content-depth closure (2026-08-16)
- 완료 5건: QA-KNOWLEDGE-DEPTH-01, QA-ATLAS-FOUNDATION-01, QA-MASTERS-13F-22, QA-PAGES-STRUCTURE-01, QA-KNOWLEDGE-SELF-04

## v54.33 self-guided learning and observation scope (2026-08-16)
- 완료 5건: QA-KNOWLEDGE-SELF-01, QA-KNOWLEDGE-SELF-02, QA-KNOWLEDGE-SELF-03, QA-MASTERS-13F-21, QA-KNOWLEDGE-SELF-04

## v54.32 method-only master boundary (2026-08-16)
- 완료 3건: QA-MASTERS-13F-18, QA-MASTERS-13F-19, QA-MASTERS-13F-20

## v54.31 beginner-core Masters curation (2026-08-16)
- 완료 6건: QA-MASTERS-13F-13, QA-MASTERS-13F-14, QA-MASTERS-13F-15, QA-MASTERS-13F-16, QA-MASTERS-13F-16b, QA-MASTERS-13F-17

## v54.30 major filer expansion (2026-08-16)
- 완료 3건: QA-MASTERS-13F-10, QA-MASTERS-13F-11, QA-MASTERS-13F-12

## v54.29 SEC 13F row preview boundary (2026-08-16)
- 완료 4건: QA-MASTERS-13F-06, QA-MASTERS-13F-07, QA-MASTERS-13F-08, QA-MASTERS-13F-09

## v54.28 13F manager coverage and discovery separation (2026-08-16)
- 완료 5건: QA-MASTERS-13F-01, QA-MASTERS-13F-02, QA-MASTERS-13F-03, QA-MASTERS-13F-04, QA-MASTERS-13F-05

## v54.24 Exhaustive user-visible data and automation freshness (2026-08-15)
- 완료 7건: QA-DATA-REFRESH-06, QA-DATA-REFRESH-07, QA-DATA-REFRESH-08, QA-DATA-REFRESH-09, QA-AUTOMATION-01, QA-AUTOMATION-02, QA-DATA-REFRESH-10

## v54.23 Full data refresh and official calendar freshness (2026-08-14)
- 완료 5건: QA-DATA-REFRESH-01, QA-DATA-REFRESH-02, QA-DATA-REFRESH-03, QA-DATA-REFRESH-04, QA-DATA-REFRESH-05, QA-BOUNDARY-DATA-RIGHTS-01

## v54.22 Professional data partial-capability closure (2026-08-13)
- 완료 22건: QA-DESKTOP-SCOPE-01, QA-PRO-DATA-01, QA-PRO-DATA-02, QA-PRO-DATA-03, QA-PRO-DATA-04, QA-PRO-DATA-05, QA-PRO-DATA-06, QA-PRO-DATA-07, QA-PRO-DATA-08, QA-PRO-DATA-09, QA-PRO-DATA-10, QA-PRO-DATA-11, QA-PRO-DATA-12, QA-PRO-DATA-13, QA-PRO-DATA-14, QA-PRO-DATA-15, QA-PRO-DATA-16, QA-PRO-DATA-17, QA-PRO-DATA-18, QA-PRO-DATA-19, QA-PRO-DATA-20, QA-PRO-DATA-21

## v54.21 Daily source registry, history, and missing professional data closure (2026-08-13)
- 완료 7건: QA-SOURCE-DAILY-01, QA-SOURCE-DAILY-02, QA-SOURCE-DAILY-03, QA-SOURCE-DAILY-04, QA-SOURCE-DAILY-05, QA-SOURCE-DAILY-06, QA-SOURCE-DAILY-07

## v54.20 Quant screener source epochs and automatic refresh closure (2026-08-13)
- 완료 8건: QA-QUANT-AUTO-01, QA-QUANT-AUTO-02, QA-QUANT-AUTO-03, QA-QUANT-AUTO-04, QA-QUANT-AUTO-05, QA-QUANT-AUTO-06, QA-QUANT-AUTO-06B, QA-QUANT-AUTO-07

## v54.19 Field-level page timeline and automation consistency (2026-08-13)
- 완료 7건: QA-DATA-TIMELINE-01, QA-DATA-TIMELINE-02, QA-DATA-TIMELINE-03, QA-DATA-TIMELINE-04, QA-DATA-TIMELINE-05, QA-DATA-TIMELINE-06, QA-DATA-TIMELINE-07, QA-BOUNDARY-DATA-RIGHTS-01

## v54.18 Evidence-derived data reconciliation and shared market epoch (2026-08-13)
- 완료 6건: QA-DATA-EPOCH-01, QA-DATA-EPOCH-02, QA-DATA-EPOCH-03, QA-DATA-EPOCH-04, QA-DATA-EPOCH-05, QA-DATA-EPOCH-06

## v54.17 Desktop-only scope and canonical version gates (2026-08-13)
- 완료 3건: QA-SCOPE-01, QA-VERSION-01, QA-SCOPE-02

## v54.16 SCR-OS local contract closure and promotion safety (2026-08-13)
- 완료 5건: QA-SCR-OS14, QA-SCR-OS15, QA-SCR-OS16, QA-SCR-OS17, QA-SCR-OS18, QA-BOUNDARY-DATA-RIGHTS-01

## v54.15 SCR-UX-00~05 native screener UI/UX and visual workflow (2026-08-13)
- 완료 7건: QA-SCR-UX1, QA-SCR-UX2, QA-SCR-UX3, QA-SCR-UX4, QA-SCR-UX5, QA-SCR-UX6, QA-DATA-01

## v54.13 SCR-OS-00~13 Screener Workbench and lineage regression closure (2026-08-12)
- 완료 13건: QA-SCR1, QA-SCR2, QA-SCR3, QA-SCR4, QA-SCR5, QA-SCR6, QA-SCR7, QA-SCR8, QA-SCR9, QA-SCR10, QA-SCR11, QA-SCR12, QA-SCR13

## v54.11 Daily briefing reference-bridge integration (2026-08-12)
- 완료 6건: QA-BRIEFING1, QA-BRIEFING2, QA-BRIEFING3, QA-BRIEFING4, QA-BRIEFING5, QA-BRIEFING6

## v54.7 KA-11~16 execution gates (2026-08-12)
- 완료 6건: QA-KA11, QA-KA12, QA-KA13, QA-KA14, QA-KA15, QA-KA16

## v54.6 Knowledge Atlas structural implementation (2026-08-11)
- 완료 10건: QA-KA1, QA-KA2, QA-KA3, QA-KA4, QA-KA5, QA-KA6, QA-KA7, QA-KA8, QA-KA9, QA-KA10, QA-BOUNDARY-KNOWLEDGE-01

## v54.25 관계 지도·중립금리·SNDK 통합 (2026-08-15)
- 완료 8건: QA-REL1, QA-REL2, QA-REL3, QA-REL4, QA-REL5, QA-REL6, QA-REL7, QA-REL8

## v54.27 실제 관측값 연결 (2026-08-15)
- 완료 3건: QA-REL9, QA-REL10, QA-REL11

## v54.5 AI 선택 라우트·배포 게이트 일치 (2026-08-11)
- 완료 4건: QA-AIROUTE1, QA-AIROUTE2, QA-AIROUTE3, QA-AIROUTE4, QA-AIROUTE5

## v54.4 AI 안전 분류·US authority 구조 교정 (2026-08-11)
- 완료 10건: QA-AICONDUCT1, QA-AICONDUCT2, QA-AICONDUCT3, QA-AIDEGRADE1, QA-AIDEGRADE2, QA-AIDEGRADE3, QA-TGPARTIAL1, QA-AIAUTH1, QA-AIAUTH2, QA-AIAUTH3

## v54.3 AI 공유 Worker 배포 폐쇄 (2026-08-10)
- 완료 6건: QA-AIPROXY1, QA-AIPROXY2, QA-AIPROXY3, QA-AIPROXY4, QA-AIPROXY5, QA-AIPROXY6, QA-AIAUTH1, QA-AIAUTH, QA-AIAUTH3

## v54.2 AI 채팅 구조 일원화·오분류 종료 (2026-08-10)
- 완료 10건: QA-AICHAT1, QA-AICHAT2, QA-AICHAT3, QA-AICHAT4, QA-AICHAT5, QA-AICHAT6, QA-AICHAT7, QA-AICHAT8, QA-AICHAT9, QA-AICHAT10

## v54.1 배포 데이터 계약 보강 (2026-08-10)
- 완료 3건: QA-DATA1, QA-DATA2, QA-DATA3

## v54.0 AI Research reliability closure (2026-08-10)
- 완료 9건: QA-AIRC1, QA-AIRC2, QA-AIRC3, QA-AIRC4, QA-AIRC5, QA-AIRC6, QA-AIRC7, QA-AIRC8, QA-REL1

## v53.99 지식 코어 S0 기준 구현 (2026-08-10)
- 완료 10건: QA-KC1, QA-KC2, QA-KC3, QA-KC4, QA-KC5, QA-KC6, QA-KC7, QA-KC8, QA-KC9, QA-KC10, QA-BOUNDARY-KNOWLEDGE-01

## v53.98 지식 백과 심층도·명칭 감사 (2026-08-10)
- 완료 7건: QA-KB1, QA-KB2, QA-KB3, QA-KB4, QA-KB5, QA-KB6, QA-KB7, QA-BOUNDARY-KNOWLEDGE-01

## v53.96 current-code remediation closure (2026-08-10)
- 완료 10건: QA-CR1, QA-CR2, QA-CR3, QA-CR4, QA-CR5, QA-CR6, QA-CR7, QA-CR8, QA-CR9

## v53.95 full-route audit closure (2026-08-09)
- 완료 8건: QA-AUDIT1, QA-AUDIT2, QA-AUDIT3, QA-AUDIT4, QA-AUDIT5, QA-AUDIT6, QA-AUDIT7, QA-AUDIT8

## v53.93 구조 보완 closure (2026-08-09)
- 완료 6건: QA-STRUCT1, QA-STRUCT2, QA-STRUCT3, QA-STRUCT4, QA-STRUCT5, QA-STRUCT6

## v53.92 Telegram 4채널 integration closure (2026-08-09)
- 완료 6건: QA-TG1, QA-TG2, QA-TG3, QA-TG4, QA-TG5, QA-TG6

## v53.91 integration closure (2026-08-09)
- 완료 9건: QA-INT6, QA-INT7, QA-INT8, QA-INT9, QA-INT1, QA-INT2, QA-INT3, QA-INT4, QA-INT5

## Coverage expansion checkpoint: six source documents (v53.89)
- 완료 17건: QA-MP4, QA-AT3, QA-AT4, QA-AT5, QA-AI1, QA-AI2, QA-AT6, QA-MP5, QA-DOC1, QA-DOC2, QA-MF4, QA-DATA1, QA-MF5, QA-MP6, QA-AT7, QA-AT8, QA-MF6

## Midpoint QA handoff closure: Market Principles / Masters / Atlas (v53.78)
- 완료 10건: QA-MF1, QA-MF2, QA-MF3, QA-MP1, QA-MP2, QA-MP3, QA-AT1, QA-AT2, QA-MF4, QA-HUMAN-04

## P872-P874 Data session, publish tuple, and operations truth gates (v53.68)
- 완료 5건

## P871 Explicit decision-header mounting and first-view contract (v53.67)
- 완료 4건

## P870 Current Telegram lane and cycle-manifest coherence (v53.66)
- 완료 6건

## P867-P869 FRED·공통컷·시계열 정합성 (v53.65)
- 완료 10건

## P864 Release manifest synchronization (v53.64)
- 완료 4건

## P865 Official FOMC calendar rollover (v53.64)
- 완료 3건

## P866 Post-refresh release/data revision coherence (v53.64)
- 완료 3건

## P833-P835 Native runtime data boundary and chart lifecycle (v53.63)
- 완료 9건: QA-ARCH-14

## P852 Web Research, session, provenance, concurrency, and accessibility closure (v53.58)
- 완료 8건: QA-ARCH-14

## P853~P857 quote atomicity, presentation, route readiness, release parity, and SLO gate (v53.60)
- 완료 7건

## P858 boot critical path and measured SLO closure (v53.62)
- 완료 5건

## P859-P862 Native secondary evidence boundaries (v53.64)
- 완료 8건: QA-ARCH-14

## P850 Web Research, source evidence, and market-session closure (2026-07-28, v53.56)
- 완료 8건

## P849 AIQ-4 domain engines and AIQ-5/6 operator contracts (2026-07-28, v53.55)
- 완료 6건: QA-AI-LIVE-QUALITY

## P848 AIQ-0~3 intelligence rebuild (2026-07-28, v53.55)
- 완료 8건: QA-AI-LIVE-QUALITY

## P847 API/source/pipeline evidence hardening (2026-07-27, v53.54)
- 완료 6건

## P846 deployed API-key save and Claude route regression (2026-07-27, v53.54)
- 완료 5건: QA-AI-LIVE-QUALITY

## P845 early compatibility-facade navigation (2026-07-27, v53.53)
- 완료 4건

## P844 API/AI chat reliability remediation (2026-07-27, v53.52)
- 완료 10건: QA-AI-LIVE-QUALITY

## P843 Wave 5 route soak, operations, and public-readiness boundary (2026-07-27, v53.51)
- 완료 8건

## P842 Wave 4 capability/content boundary (2026-07-27, v53.51)
- 완료 4건

## P841 Wave 3 vertical slice boundary (2026-07-27, v53.50)
- 완료 6건

## P840 W1-04/W1-05/W2-05 freshness, narrative, and KDF remediation (2026-07-27, v53.49)
- 완료 6건

## P839 W2 Scope/chart/key-resource remediation (2026-07-27, v53.48)
- 완료 7건

## P838 W1 Decision-evidence boundary (2026-07-27, v53.47)
- 완료 6건

## P837 Fast-plane deploy smoke bootstrap (2026-07-27, v53.46)
- 완료 4건

## P836 Full data refresh (2026-07-27, v53.45)
- 완료 4건

## P835 Reference analysis protocol completion (2026-07-27, v53.44)
- 완료 3건

## P834 AI infrastructure cycle reference integration (2026-07-27, v53.43)
- 완료 4건

## P833 KV-only fast quote plane (2026-07-27, v53.42)
- 완료 4건

## P827~P830 current secondary-surface closure (2026-07-27, v53.39)
- 완료 7건

## P831 portfolio deterministic summary surface (2026-07-27, v53.40)
- 완료 4건

## P832 fundamental SEC core report surface (2026-07-27, v53.41)
- 완료 4건

## P781~P783 중간점검 회귀 체크
- 완료 6건

## P784 SA bounded packet 회귀 체크
- 완료 6건

## P785 ARX-11 bounded technical health 회귀 체크
- 완료 5건

## P786 ARX-11 bounded signal hero 회귀 체크
- 완료 5건

## P787 ARX-11 bounded home aggregate 회귀 체크
- 완료 5건

## P788 derived theme-detail summary 회귀 체크
- 완료 4건

## P789 theme-detail composition/breadth regression check
- 완료 4건

## P790 theme-detail detailed leaders regression check
- 완료 4건

## P791 theme-detail temperature narrative regression check
- 완료 4건

## P792 theme-detail performance-spread narrative regression check
- 완료 4건

## P793 theme-detail breadth-health narrative regression check
- 완료 4건

## P794 theme-detail subtheme-gap narrative regression check
- 완료 4건

## P795 theme-detail benchmark narrative regression check
- 완료 4건

## 2026-07-19 v53.13 최종 릴리스 증거 (P734)
- 완료 5건

## 2026-07-19 v53.14 data-reliability execution evidence (P735)
- 완료 5건

## 2026-07-19 v53.15 architecture ownership cutover evidence (P736/R352)
- 완료 11건

## 2026-07-19 ARX-09~16 local cutover
- 완료 12건

## 2026-07-22 RM-03 P755~P759 domain extraction evidence
- 완료 5건

## 2026-07-22 ARX-10/P760 native screener cutover evidence
- 완료 4건

## 2026-07-22 P761-P764 continuation evidence
- 완료 6건

## 2026-07-22 P768 native screener single-fetch compatibility bridge evidence
- 완료 4건

## 2026-07-22 P769 market-news primary feed renderer evidence
- 완료 4건

## 2026-07-22 P770 briefing primary feed renderer evidence
- 완료 4건

## 2026-07-22 P771 macro primary metric renderer evidence
- 완료 4건

## 2026-07-22 P772 fxbond primary metric renderer evidence
- 완료 4건

## 2026-07-22 P773 breadth primary current-metric renderer evidence
- 완료 5건

## 2026-07-22 P777 bounded ticker hero native surface evidence
- 완료 5건

## 2026-07-22 P780 bounded portfolio readiness/status native surface evidence
- 완료 5건: QA-ARCH-14

## 2026-07-22 P779 bounded fundamental SEC status native surface evidence
- 완료 5건: QA-ARCH-14

## 2026-07-22 P778 bounded options replacement-metric native surface evidence
- 완료 5건

## 2026-07-22 P776 theme-detail derived-route retirement evidence
- 완료 4건

## 2026-07-22 P775 themes bounded native surface evidence
- 완료 4건

## 2026-07-22 P774 declaration-only legacy cleanup evidence
- 완료 4건

## 2026-07-22 P767 native screener data-pipeline contract evidence
- 완료 3건

## 2026-07-22 P766 canonical screener helper migration evidence
- 완료 4건: QA-ARCH-14

## 2026-07-22 P765 native screener DOM ownership regression evidence
- 완료 4건

## §1. 열린 항목 (Open Backlog)
- 완료 15건: QA-AI-LIVE-QUALITY, QA-BOUNDARY-AI-LIVE-01, QA-BOUNDARY-HUMAN-01

## P875 structural freshness/lifecycle checks (2026-08-01)
- 완료 6건

## P1030 supplied research packet / time-series / architecture (2026-09-05)
- 완료 9건

## P1083~P1089 automation continuity (2026-09-17)
- 완료 4건

## 의미·정합성 검토 미해결 항목 (2026-09-17)
- 완료 7건

## semantic fix residuals (v55.01, 2026-09-17)
- 완료 11건: QA-EXHAUST-67

## E3·E4 portfolio 통화·수익률·성과 잔여 (v56.22, 2026-09-24)
- 완료 23건: QA-FX-CONSUMERS
- [ ] 전략 경로 **UX 잔여** — 회고 경로에서 정책 셀렉터는 여전히 노출되고(미사용·미선언을 표시한다), `unrecognized` 플래그는 발행만 하고 별도 문구를 쓰지 않으며(셀렉터가 미선언으로 되돌아가는 것으로 드러난다), 목표비중 합이 정확히 100%여야 해 현금을 목표비중에 포함한 계좌 범위 선언은 불가하다. verify_by: design-intake (전략 경로 폼 UX 결정 후)

## data-refresh 상태 (v56.32, 2026-09-24)
- 완료 4건

## §4. 부록: 반복 실패 방지 특별 체크 (2회+ 반복 패턴)

| 패턴 | 확인법 |
|------|--------|
| 함수 존재하지만 호출 안 됨 | grep 호출 지점 + 브라우저 breakpoint. 읽기 코드 존재≠필드 존재 — 쓰기 지점 grep 실증(P724) |
| 이중 표면/그림자 구현 | 동일 지표 소비 표면 grep 전수(`abv50`, `hyg`, `DATA_SNAPSHOT.vkospi` 등) — 함수 단위 수정 금지(P713) |
| 동일 산출물 이중 write | 출력 경로 write 사이트 전수 grep + write 헬퍼·read-back 단언(P719) |
| init 가드 미리셋 / 이중 cleanup | destroy flag=false · init 내 destroy 루프 1회만(P56) |
| API 필드 가정 | Network 탭 실제 응답 확인 |
| popstate/showPage 한 경로만 수정 | 두 경로 모두 테스트 |
| 채팅 가로 렌더링 | `.acp-msg.ai` 내 `.acp-bubble` 존재 + 자식 수 DOM 검사 |
| `.pct \|\| 0` 재도입 (P25/R15) | `grep -n '\.pct ||' ` → 신규 0건, `!= null ?` 사용 |
| div 균형 오판 | `grep -o '<div' \| wc -l` (grep -c는 줄당 1 카운트) |
| data-live-price 벌크 자식 파괴 (P24) | `el.children.length > 0` 체크 유지 |
| 시점 관측값 리터럴 단언 (R279) | 날짜/시장값/데이터 상태를 영구 등호로 고정 금지 — 구조 속성으로 재작성(P627/P715/P720/P722) |
| 테스트가 artifact 내용 의존 | push 전 "현재 origin artifact"와 "차기 producer 산출물" 양쪽 실행(P722) |
| 스윕/일괄 치환 부작용 (R309) | 빈 버튼·양쪽-빈 삼항·문자열 마커 전수 검색(P678/P680) |
| "이미 됐다" 자기평가 | 과거 확인 기록을 재검증 없이 신뢰 금지(P631/P687/P688) |
| var/const hoist 충돌 | 모듈 전체 parse 실패 유발(P311/P525) — `node --check` 필수 |
| 고정 열 그리드 모바일 overflow (P57) | `repeat(N,1fr)` N≥6 → auto-fit/minmax |
| Dead Page | page-* div마다 init·pageShown·liveQuotes 3종 확인 |

---
