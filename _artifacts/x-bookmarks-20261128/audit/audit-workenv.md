# 작업 환경 통합 재점검 — result-workenv-1.md(42개) · result-workenv-2.md(39개)

기준: 2026-11-29 작업 트리(HEAD 4a34d0992 + 다른 세션의 v60.70 미커밋 변경). 읽기 전용, 파일 읽기·grep·`node -e` JSON 읽기만 했다.
이 영역에서 "화면 도달"은 **실제 작업 흐름에서 강제되는가**로 읽었다: `훅`(PreToolUse deny·PostToolUse 주입) > `게이트`(qa-runner·CI) > `스킬/명령`(부르면 따름) > `산문`(지시 파일 문장뿐) > `없음`.

**먼저 볼 사실.** v60.69 CHANGELOG(`CHANGELOG.md` `## v60.69`)는 제품 화면 일곱 갈래와 단위 사례 분할만 적는다. 작업 환경 종합의 상 3개(1-#4 상시 문맥, 1-#7 역할별 모델, 1-#20/2-#18 검사 가치), 2-#3·2-#4 상 2개는 **하나도 적용되지 않았다**. `architecture/agent-profiles.json`, `AGENTS.md`, `REVIEW.md`, `scripts/agent-hook.mjs`, `ci-skill-contract-check.mjs`, `review-eval.mjs`는 HEAD 대비 바뀐 줄이 없다(`git diff --stat HEAD`). 그래서 아래 "구현됨"은 전부 **종합 이전부터 있던 것**이다. 통합으로 새로 들어온 작업 환경 규칙은 0개다.
진행 중인 v60.70(미커밋)은 Chrome Modern Web Guidance 원문 대조에서 나온 세 결함(한글 조합 중 Enter, 모션 감소 깜빡임, 입력란 포커스 윤곽)을 고친다. 하지만 그 QA 행이 인용한 게이트는 그 수정을 단언하지 않는다(3절).

---

## 1. 항목 표

`문서/#`의 1 = result-workenv-1.md, 2 = result-workenv-2.md.

| 문서/# | 방법(짧게) | 종합 우선 | 지금 상태 | 근거 파일:줄 | 화면 도달(강제) | 판정 |
|---|---|---|---|---|---|---|
| 1/1 | 지시와 코드가 어긋나면 코드 따르고 보고 | 하 | 구현됨 | AGENTS.md:12, CLAUDE.md 작업 규칙 첫 줄 | 산문 | 맞음 |
| 1/2 | 지킬 규칙은 훅·검사로 | 하 | 구현됨(파괴적 git·_archive만) | agent-hook.mjs:42-79,83-88; ci-workspace-contract-check.mjs:77-91 | 훅 | 맞음 (생성물 손편집은 2/2 참고) |
| 1/3 | 같은 교정 두 번이면 구조·검사로 | 하 | 구현됨 | retro.md 4단계 사다리; agent-hook.mjs:190-210(첫 편집 때 prior-fixes 주입); _context/CLAUDE.md Change policy 3 | 훅(prior-fixes) + 주간 retro 알림(agent-hook.mjs:140-148) | 맞음 (종합은 prior-fixes 훅을 빠뜨렸다) |
| 1/4 | 상시 문맥을 재고 줄인다 | **상** | 부분, 미적용 | ci-workspace-contract-check.mjs:47(AGENTS ≤16,000B, 지금 15,998), :49(CLAUDE ≤11,000B, 지금 10,991); CLAUDE.md 작업 규칙의 원문 두 개 = AGENTS.md:23,30; MEMORY.md 61줄 13,441B(종합 때 59줄 12.9KB보다 늘었다) | 게이트(바이트 상한만) | 맞음. 손대지 않았다 |
| 1/5 | 스킬 description은 '언제', Gotchas, 호출 로그 | 중 | 부분 | ci-skill-contract-check.mjs:89(description이 있는지만); knowledge-lint/references/workflow.md:20("trigger" 린트 기준이 산문으로 있음); Gotchas는 verify-aio/features/*만 | 스킬(knowledge-lint를 부를 때만) | 맞음 (knowledge-lint 기준은 놓쳤다) |
| 1/6 | 스킬 개선은 고정 입력·한 변수 | 하 | 구현됨 | .claude/skills/autoresearch/SKILL.md; architecture/skill-eval-cases.json | 스킬 | 맞음 |
| 1/7 | 서브에이전트 모델·effort를 역할별로 고정 | **상** | 미구현(설정 없음) | agent-profiles.json에 model·effort 키 없음(grep 0); .claude/agents/code-reviewer.md:1-9는 tools만; AGENTS.md:20 산문; 경계 "Default to read-only"(agent-profiles.json:10)인데 넷 다 Bash 보유 | 산문 | 맞음. 미적용 |
| 1/8 | 틀리면 입력→effort→모델 순으로 | 하 | 구현됨 | agent-prompt-anatomy.md:23-24 | 산문 | 맞음 |
| 1/9 | 작성자·검사자 분리 | 하 | 구현됨 | anatomy.md:17; AGENTS.md:65 | 산문 | 맞음 |
| 1/10 | 팬아웃은 자동 거부 검사·멈춤 있을 때만 | 하 | 구현됨 | anatomy.md:25-26 | 산문 | 맞음 |
| 1/11 | 병렬 편집은 파일 소유권·worktree 분리 | 하 | 구현됨 | AGENTS.md:115; anatomy.md:16 | 산문 | 맞음 |
| 1/12 | 완료 보고에 명령·미검증·가정 | 하 | 구현됨 | AGENTS.md:18-19,120; CLAUDE.md 배치 마감 세 질문; commands/assumptions.md | 산문·명령 | 맞음 |
| 1/13 | 착수 전 재진술 | 하 | 구현됨 | commands/restate.md:3-12 | 명령(수동) | 맞음 |
| 1/14 | 리뷰: 경로별 위험·라운드 상한 | 하 | 구현됨 | REVIEW.md:14-23,56-61 | 스킬(cstack) | 맞음 |
| 1/15 | 리뷰어를 심은 결함으로 반복 측정 | 중 | 부분, 미적용 | review-eval.mjs:81-90(1회 recall 한 줄); review-eval-cases.jsonl 13줄 | 명령(수동) | 맞음 |
| 1/16 | 되돌림률·라운드 수로 리뷰 효과 측정 | 하 | 미구현 | 집계 스크립트 없음 | 없음 | 맞음 |
| 1/17 | 큰 변경 뒤 새 맥락 삭제 패스 | 하 | 구현됨 | commands/trim-pr.md | 명령 | 맞음 |
| 1/18 | 얕은 모듈·삭제 테스트 | 하 | 구현됨 | skills/deepen; REVIEW.md:32-38 | 스킬 | 맞음 |
| 1/19 | 우회 주석은 지우거나 검사로 | 하 | 구현됨(릴리스·P 주석만) | ci-patch-comment-ratchet-check.mjs:3-8 | 게이트 | 맞음 |
| 1/20 | 값이 낮은 검사를 수치 목표로 정리 | **상** | 미구현, 미적용 | ci-*.mjs 230개, qa-pipeline 게이트 245개, retiredGateScripts 2개; 실패 이력 집계 스크립트 없음 | 없음 | 맞음 |
| 1/21 | 테스트 선택을 전체 실행과 대조 | 중 | 부분 | retro.md 출처 목록(2단계)에 "CI 실패 게이트 vs affected 선택" 없음 | 없음 | 맞음 |
| 1/22 | expect 고정 + 속성 테스트 | 하 | 부분 | ci-expect-output-check.mjs; fast-check 0건 | 게이트(expect만) | 맞음 |
| 1/23 | 상태 기계·모델 검사·반례 그림 | 하 | 구현됨(반례 그림 없음) | skills/model-check(6개 모델); _context/STATE-MACHINES.md; ci-state-machine-regression-check.mjs | 스킬+게이트 | 맞음 |
| 1/24 | 에이전트가 앱을 직접 조작해 검증 | 하 | 구현됨 | skills/verify-aio; visual-state-matrix.json states 5개 | 스킬+산문(CLAUDE.md 화면 검증 규칙) | 맞음 |
| 1/25 | 페르소나 파괴 시험 | 하 | 구현됨 | commands/first-users.md | 명령 | 맞음 |
| 1/26 | 디자인 숫자 규칙 + 간격 단계 | 중 | 부분, 미적용 | ci-design-token-ratchet-check.mjs:25 KEYS = radiusLiteral·offScale·important, 간격 없음 | 게이트(글자·모서리) | 맞음 |
| 1/27 | 보조 문구 대신 레이아웃 | 하 | 구현됨 | ci-secondary-text-budget-check.mjs | 게이트 | 맞음 |
| 1/28 | 모바일 결함 표(16px 입력, hover 조건) | 중 | 부분, 미적용 | ci-touch-ergonomics-browser-check.mjs:5-6(16px·44px만); `(hover: hover)` 검사 0건; index.html에 `(hover: hover)` 49곳 + src/ui/styles 여러 곳 | 게이트(16px·44px) | 맞음 |
| 1/29 | 옛 CSS → 최신 기법 대응표 | 하 | 미구현 | 없음 | 없음 | 맞음. 단 같은 주제의 1차 자료(Chrome 2121339675667309047)를 2번 문서가 버렸다. 우선순위는 3절 재심을 따라 올린다 |
| 1/30 | AI는 앱이 정한 그림 목록에서 고름 | 하 | 구현됨 | src/ai/response/answer-visual-choice.js | 코드(채팅 경로) | 맞음 |
| 1/31 | AI 숫자는 자료와 대조한 뒤에만 | 하 | 구현됨 | reading-core.js:92 unsupportedFigures, :115 coreReadingIssues; publication.js | 코드(차단) | 맞음 |
| 1/32 | AI 변경은 고정 질문 세트로 | 하 | 구현됨(세트 검증만 CI) | ci-ai-chat-question-set-check.mjs; ai-chat-eval.mjs:5("never in CI") | 게이트(세트 형식) + 수동(채점) | 맞음 |
| 1/33 | 프롬프트 캐시 고정 접두부·적중률 | 중 | 부분 | 접두부 순서 lean-prompt.js:8-16,36-41; **브라우저 채팅은 cached_tokens를 읽는다**: panel.js:941-945(콘솔 적중률), js/aio-ui.js:254-259(로컬 quota에 _realCacheRead); 생산자 sharedAiUsage(responses-payload.js:19-21)와 Worker 원장은 버림 | 코드(브라우저 콘솔·로컬 저장만) | 종합이 과소평가 (종합은 "읽지 않음"이라 했다). 공용 원장에는 여전히 없다 |
| 1/34 | 기억은 색인 + 한 줄, 저장소가 정본 | 하 | 구현됨 | CONTEXT-CATALOG.json documents 84 · readPolicy 84; memory "Repo is canonical" | 생성물+산문 | 맞음 |
| 1/35 | 최신 핸드오프 하나 + 상한 | 하 | 부분 | agent-hook.mjs:95-122(최신 3건); _artifacts 아래 HANDOFF*.md 64개, 길이 상한 없음 | 훅(안내만) | 맞음 |
| 1/36 | 결정 기록에 버린 대안 | 하 | 부분 | _context/OWNER-DECISIONS.md; scripts/why-trace.mjs | 명령 | 맞음 |
| 1/37 | 세션 회고 → 규칙·검사 | 하 | 구현됨 | commands/retro.md; agent-hook.mjs:140-148; RETRO-LOG.md 마지막 행 2026-11-22 | 훅(알림) + 명령 | 맞음 |
| 1/38 | 되돌릴 수 없는 명령 차단 | 하 | 구현됨 | agent-hook.mjs:58-79 | 훅(deny) | 맞음 |
| 1/39 | 비밀값 누출 패턴 검사 | 중 | 부분, 미적용 | ci-operator-secrets-contract-check.mjs(이름·사용처); scripts·.github에서 gitleaks·`AIza`·`ghp_` 0건; push protection 미확인 | 게이트(이름만) | 맞음 |
| 1/40 | 이벤트 트리거·조용한 실패 알림 | 하 | 구현됨 | workflow_run 7개 워크플로(data-watchdog, deploy-ai-proxy, deploy-data-plane, operations-alert, pages-deploy, refresh-data, refresh-screener) | CI | 맞음 (종합은 5개라 했다) |
| 1/41 | 주력 모델이 바뀌면 지시·스킬 감사 | 하 | 미구현 | retro.md 6단계는 주간 지시 충돌 비교뿐, 모델 변경 계기 없음 | 없음 | 맞음 |
| 1/42 | 노출 경로 전용 보안 감사 | 하 | 부분 | REVIEW.md:10,16-23; codeql.yml | 스킬+CI | 맞음 |
| 2/1 | 지시·코드 어긋남은 코드 따름 | 하 | 구현됨 | =1/1 | 산문 | 맞음 |
| 2/2 | 절대 규칙은 훅·deny로 | 하 | 부분 | guard-edit(agent-hook.mjs:83-88)는 `_backup`·`_archive`만 막는다. CLAUDE.md "생성 파일은 손으로 고치지 않는다" 목록(.agents/skills·CURRENT-STATE·CONTEXT-CATALOG·outcome-stamps·*.expect.md)은 편집 때 막지 않고 게이트(sync --check)에서만 잡힌다 | 게이트(사후) | 맞음 |
| 2/3 | 지시 파일엔 코드로 알 수 없는 것만 | **상** | 부분, 미적용 | CLAUDE.md:3 "복제하지 않는다" vs :6 `v60.69`, _context/CLAUDE.md:15 `v60.70`(다른 세션이 이미 올림); bump-version.mjs:294-295가 두 줄을 유지 | 게이트(bump가 유지) | 맞음 |
| 2/4 | 매 세션 주입층은 색인만 | **상** | 부분, 미적용 | MEMORY.md 61줄 13,441B, `project_` 줄 22개(종합 때 20) | 없음(저장소 밖) | 맞음. 더 나빠졌다 |
| 2/5 | 메모를 원시 기록과 대조, 신고 경로 | 하 | 부분 | retro.md; skills/knowledge-lint; 작업 에이전트용 신고 경로 없음 | 명령 | 맞음 |
| 2/6 | 모델 변경 시 감사 | 하 | 미구현 | =1/41 | 없음 | 맞음 (두 문서가 부분/없음으로 엇갈린다. 계기가 없으니 미구현) |
| 2/7 | 스킬 설명을 좁히고 '쓰는 때' 명시 | 하 | 부분 | bug-fix·knowledge-lint description에 "Use when/for" 없음(SKILL.md frontmatter); 게이트는 존재만(ci-skill-contract-check.mjs:89) | 스킬(knowledge-lint) | 맞음 |
| 2/8 | 자율·승인 문장 충돌 감사 | 중 | 부분(충돌 남음), 미적용 | AGENTS.md:100 "commit … only on explicit user request" vs :101 "integrate and commit main once"; CLAUDE.md "커밋은 사용자가 요청할 때와 배치 마감 때"; 훅 agent-hook.mjs:160 "Automatic commit/deploy is forbidden"; _context/CLAUDE.md Change policy 5 | 훅 문자열이 매 세션 옛 문장을 주입 | 맞음 |
| 2/9 | 하위 지시 네 절 + 정지점 | 하 | 구현됨 | anatomy.md:5-13 | 산문 | 맞음 |
| 2/10 | 깊게 만드는 네 질문 | 하 | 구현됨 | restate.md:13-20 | 명령 | 맞음 |
| 2/11 | 큰 작업은 재진술 확인 후 | 하 | 구현됨 | restate.md | 명령 | 맞음 |
| 2/12 | 가정을 확인/추정으로 표시 | 하 | 구현됨 | commands/assumptions.md | 명령 | 맞음 |
| 2/13 | 선례 없는 화면은 시안 2~3개 | 하 | 구현됨 | commands/prototype.md; AGENTS.md:25 | 명령 | 맞음 |
| 2/14 | 구조 우선·코드베이스 위임 문장 | 하 | 구현됨 | AGENTS.md:23,30 | 산문 | 맞음 |
| 2/15 | 읽기 전용 에이전트에 작은 모델 지정 | 중 | 미구현(설정 없음) | =1/7 | 산문 | 맞음 |
| 2/16 | 작업자 보고의 파일:줄을 검증자가 재대조 | 하 | 부분 | anatomy.md:17; 메모리 "Fable double-checks"; 인용 파일:줄 기계 확인 없음 | 산문 | 맞음 |
| 2/17 | 새 검사는 과거 결함에서 실패해야 채택 | 중 | 부분 | retro.md 4단계 "A proposed gate must be shown failing on one recorded past occurrence"(종합이 놓침); _context/CLAUDE.md Change policy 3; record-fix.mjs·ci-ledger-integrity-check.mjs에 failsOn류 필드 0건 | 산문·명령 | 맞음. **미강제의 실제 결과는 3절 Chrome 항목**: v60.70 QA-MWG 행의 verify_by가 수정을 단언하지 않는 게이트를 인용한다 |
| 2/18 | 실패할 수 없는 검사 제거(게이트 가치 원장) | **상** | 미구현, 미적용 | =1/20; report-qa-failures.mjs는 실행 1회 요약 | 없음 | 맞음 |
| 2/19 | diff 트리거로 해당 검사만 | 하 | 구현됨 | qa-pipeline.json groups.*.gates[].inputs, impactRules; qa-runner affected | 게이트 | 맞음 |
| 2/20 | 검사 규칙은 기준 브랜치에서 읽음 | 하 | 미구현 | qa-runner.mjs에 merge-base·origin/main 0건 | 없음 | 맞음 |
| 2/21 | 새 게이트는 관찰 모드로 시작 | 하 | 부분 | ci-rendered-copy-lint-check.mjs:6(기준선 래칫); reading-core.js:139-149(경고만) | 게이트 | 맞음 |
| 2/22 | 리뷰어 재채점·라운드 상한 | 하 | 구현됨 | review-eval.mjs:4-12; REVIEW.md:58-61 | 명령 | 맞음 |
| 2/23 | 상태 기계는 형식 모델로 | 하 | 구현됨 | =1/23 | 스킬+게이트 | 맞음 |
| 2/24 | 한 상태는 한 곳에서 파생 | 하 | 부분 | skills/deepen; REVIEW.md 설계 깊이 | 스킬 | 맞음 |
| 2/25 | 지연·실패·빈·긴 글·좁은 폭 다섯 상태 | 하 | 부분 | visual-state-matrix.json states = loaded·reference·blocked·stale-reference·empty; ci-viewport-matrix-check.mjs:203 "long network waits belong to fixture tests" | 게이트(일부) | 맞음 |
| 2/26 | 키보드·포커스 동작은 동작 모듈 하나로 | 중 | 부분, 미적용 | behaviors/roving.js:5 GROUPS에 `[role="tablist"]`; 그런데 screener/views.js:42-46, research-shell.js:780이 화살표를 따로 처리 | 코드(이중 구현) | 맞음 |
| 2/27 | 두 테마·두 폭 대비 | 하 | 부분 | ci-contrast-focus-browser-check.mjs:147 포커스 표본 = `.aio-term`·summary·button·a·tabindex. **input·textarea가 없다.** :158-161은 box-shadow 링도 통과로 본다 | 게이트(입력란 빠짐) | **종합이 과대평가**: "있음"이라 했지만 입력란 포커스 결함이 이 구멍으로 빠져나갔다 |
| 2/28 | 보조 라벨 대신 레이아웃 | 하 | 구현됨 | AGENTS.md:51-52; ci-rendered-copy-lint-check.mjs | 게이트 | 맞음 |
| 2/29 | 줄 수 증가 이유 보고·삭제 우선 사다리 | 하 | 부분 | CLAUDE.md 배치 마감 ③; trim-pr.md; retro.md 4단계(사다리는 retro에 있음) | 산문 | 맞음 |
| 2/30 | Stop 훅 회고·ROI | 하 | 미구현 | .claude/settings.json hooks = PreToolUse·PostToolUse·SessionStart | 없음 | 맞음 |
| 2/31 | 전후 표로만 효과 인정 | 하 | 부분 | agents/performance-analyzer.md 설명 수준; architecture/boot-budget.json 근거 칸 | 게이트(부팅 예산) | 맞음 |
| 2/32 | 프롬프트 변경은 골든셋 회귀로 | 중 | 부분, 미적용 | ai-chat-question-set.json 60문항; qa-pipeline.json:3155 patterns에 lean-prompt·answer-modes·answer-principles·request-pipeline 없음 | 수동 | 맞음 |
| 2/33 | 수치는 출처·기준일 있는 것만 | 하 | 구현됨 | lean-prompt.js ROLE_LINES '수치:'; reading-core.js:92; publication.js | 코드(차단) | 맞음 |
| 2/34 | 관측·가설·바뀌는 조건 분리 | 중 | 부분, 미적용 | 조사 스키마 kind enum(market-investigation.mjs:34-35); 채팅은 산문(lean-prompt.js '판단:' 줄); answer-envelope.js·claim-ledger.js에 basis 0건 | 코드(생산자) / 산문(채팅) | 맞음 |
| 2/35 | 결론은 생성 순서상 마지막 | 중 | 부분, 미적용 | INVESTIGATION_ANSWER_SCHEMA required = verdict, paragraphs, causes, unknowns(market-investigation.mjs:30-32), properties도 verdict 먼저 | 코드 | 맞음 |
| 2/36 | 전제 교정·아첨 금지 | **상** | 부분 | premise.js:97-108(가격 방향만, 금리·매출 등은 proxyOrOtherMetric로 미검증); request-pipeline.js:443-449(전제 반대·충돌 알림); ROLE_LINES에 전제 교정·입장 유지 규칙 없음. **평가 두 문항은 이미 자동 채점이다**: ms-false-ath·fp-nvda-pe-100에 checks.figures resolver + mustMention(v60.41부터) | 코드(가격 전제) + 수동(평가 실행) | **종합이 과소평가**(평가 쪽). 프롬프트 규칙이 없다는 지적은 맞다 |
| 2/37 | 한국어 AI 문체 경고 | 중 | 미구현 | coreReadingWarnings(reading-core.js:139-149) = 문장 수·출처명·url·거시경제·cheap만; READING_RULES:19가 스스로 "…것이 아니라 …" 문형을 쓴다 | 없음 | 맞음 |
| 2/38 | 선언형 UI 명세로 답 | 하 | 부분 | answer-envelope.js; answer-visual-choice.js | 코드 | 맞음 |
| 2/39 | 기업 분석 고정 절 | 하 | 부분 | answer-modes.js analysis 형태 | 산문 | 맞음 |

집계(81행): **구현됨 37 · 부분 33 · 미구현 11** · 있다고 했으나 없음 0 · 데이터 대기 0.
판정: 맞음 78 · 종합이 과소평가 2(1/33, 2/36) · 종합이 과대평가 1(2/27). 1/3·1/5·2/17은 종합이 근거 일부(prior-fixes 훅, knowledge-lint 기준, retro 4단계)를 놓쳤지만 상태 판정은 맞아 '맞음'으로 셌다. 기각 근거 약함은 버린 것 쪽에 몰려 있다(3절, 6건 + 고아 이관 6건).
종합의 코드 상태 판정은 대체로 정확했다. 문제는 판정이 아니라 **실행**이다. 상 5개, 중 13개 가운데 v60.69·v60.70에 들어간 것이 없다.

---

## 2. 빠진 것 — 상·중인데 미구현·부분 (경중 순)

데이터 계열 칸: 이 영역의 "데이터"는 저장소·CI 기록이다. 모두 무료이고 이미 손에 있다.

1. **검사 가치 원장(1/20 = 2/18, 상).** 지금은 래칫이 "늘지 않게"만 지키고 줄이는 장치가 없다. 게이트 245개 중 퇴역은 2개다.
   - 자료: `.cache/aio-qa` 실행 보고(aio-qa-run.v1), `gh run list` CI 실패 이력, BUG-POSTMORTEM `verify_by`가 인용한 게이트 이름, 게이트·대상 파일 동반 변경(git log).
   - 자리: `scripts/report-qa-failures.mjs` 옆의 읽기 전용 보고 하나. 퇴역은 기존 `qa-pipeline.json` `retiredGateScripts`로 한다.
2. **새 assertion의 음성 대조 강제(2/17, 중 → 상으로 올림).** 3절의 Chrome 사례가 증거다. 산문 규칙(retro.md 4단계, _context/CLAUDE.md:3항)은 있는데, v60.70 QA-MWG-6070-01·02의 verify_by가 그 수정을 단언하지 않는 게이트를 인용한 채 `[x]`로 들어갔다.
   - 자료: record-fix 항목 JSON, `git cat-file -e`.
   - 자리: record-fix 항목의 `failsOn`(옛 커밋) 필드와 `ci-ledger-integrity-check.mjs`의 존재 확인.
3. **서브에이전트 model·effort·읽기 전용을 설정으로(1/7 = 2/15, 상).**
   - 자리: `architecture/agent-profiles.json`(필드) → `sync-agent-profiles.mjs`(frontmatter `model:`, 읽기 전용 프로필은 Bash 제거 또는 명시적 예외) → `--check`.
   - 같은 자리에 넣을 것: 사용자 전역 `pstack-models.md`와 겹치지 않게 저장소 에이전트 4개만.
4. **상시 지시 중복·충돌 정리(1/4, 2/3, 2/4, 2/8, 상·중).** 같은 커밋 규칙이 다섯 곳에 서로 다른 말로 있고(AGENTS.md:100·101, CLAUDE.md, _context/CLAUDE.md Change policy 5, agent-hook.mjs:160), 훅이 옛 문장("Automatic commit/deploy is forbidden")을 매 세션 주입한다. 버전 줄 복제(CLAUDE.md:6, _context/CLAUDE.md:15)도 남아 있다. 두 파일 모두 바이트 상한에서 2~9B 남았다.
   - 자리: AGENTS.md가 정본, CLAUDE.md는 Claude 고유 사항만. 훅 문자열은 AGENTS 문장과 맞춘다. `ci-workspace-contract-check.mjs`에 "버전 문자열 없음"을 넣고 bump-version 5·6번 대상을 지운다.
5. **AI 채팅 전제 교정(2/36, 상).** 평가 쪽은 이미 자동이니 남은 것은 두 가지다. ROLE_LINES '판단:' 줄에 "질문의 수치·사건 전제가 자료와 다르면 먼저 바로잡고 새 근거 없는 반박엔 판단 유지"를 넣는다. `premise.js`의 proxyOrOtherMetric(금리·매출·PER 등)은 지금 미검증으로 떨어지는데, 도구 결과로 대조한다.
   - 자료: screener.json의 pe 등(이미 resolver가 읽음).
   - 자리: `src/ai/prompt/lean-prompt.js`, `src/ai/orchestrator/premise.js`.
6. **웹 플랫폼 결함을 기존 브라우저 게이트로(1/28, 1/29, 2/27 + Chrome 재심, 중).**
   - `ci-contrast-focus-browser-check.mjs:147` 표본에 input·textarea를 넣고, 링(box-shadow)만 있는 경우는 실패로 본다.
   - `ci-touch-ergonomics-browser-check`에 coarse pointer `:hover` 적용 요소 0을 넣는다.
   - IME 단언은 `data-on-enter` 디스패처(js/aio-core.js:1743-1746)에 넣는다. 지금 `ci-runtime-contract-check.mjs:902`는 screen-shortcuts만 본다.
   - `prefers-reduced-motion`은 scripts/ci-*.mjs에서 0건이다. 디자인 토큰 래칫에 "반복 애니메이션에 감소 규칙 짝"을 센다.
7. **프롬프트 파일 변경 → 평가 알림(2/32, 중).** 자리는 `qa-pipeline.json` impactRules다. 프롬프트 4개 파일이 diff에 있으면 "ai-chat-eval 라이브 필요"를 경고한다(차단하지 않음, 예산).
8. **동작 모듈 이중 구현 제거(2/26, 중).** `screener/views.js:42-46`, `research-shell.js:780` → roving(`data-roving`). v60.70 CHANGELOG의 "매크로 주제별 장 포커스 유지"도 같은 종류다(포커스 연속성이 컴포넌트마다 따로 있음).
9. **관측/추론 basis 필드(2/34)·결론 생성 순서(2/35)·한국어 문체 경고(2/37), 중.**
   - 자리: `answer-envelope.js` claims, `market-investigation.mjs` 스키마 키 순서, `reading-core.js` coreReadingWarnings.
   - 세 가지 모두 AI 읽기 품질 쪽이고 PRODUCT 원칙 5(해석은 사실 위에)에 걸린다.
10. **리뷰어 반복 측정(1/15)·테스트 선택 대조(1/21)·간격 단계(1/26)·비밀 패턴(1/39)·캐시 적중 원장(1/33), 중.** 모두 기존 스크립트·게이트에 항목 하나다. 1/39는 GitHub push protection 설정을 먼저 소유자에게 확인한다(운영 설정).

---

## 3. 버린 것 재심

`unread` 칸은 rows.json의 그 행 값이다. "있음"이면 본문 일부를 읽지 않았다.

### result-workenv-1.md §5

| id | 버린 이유(요약) | unread | 재심 |
|---|---|---|---|
| 1987118554064560598 L402 | 유료 API 안 씀 | 있음(영상 첫 장면만) | 이유 유효 |
| 2022922642110713963 텔레그램 요약 | channel-lines가 처리 | 없음 | 유효 |
| 2028651748412567840 5대 트렌드 | 원문 검증 없음 | 있음 | 유효 |
| 2036605440105259490 블룸버그 클론 | "화면 묶음 대상" | 있음(README 미열람) | **이관 고아**: 다른 종합 문서 11개 어디에도 이 id가 없다. Worker 방어(IP 레이트 리밋·입력 검증·도메인 화이트리스트)는 작업 환경 방법인데 대조하지 않았다 |
| 2038602860041240929 판단 파이프라인 | "시장 판정 묶음 대상" | 없음 | **이관 고아**(다른 종합에 없음). 규칙 "앞 단계 비면 뒤 단계 판정 안 냄"은 시장 상태 판정에 쓸 만하다 |
| 2046950514743529688 OI EMA | 파생 OI 무료 원천 없음 | 있음(프롬프트 본문 빠짐) | 지표는 유효. 다만 작업 방법("한 프롬프트 한 변경, 그려진 것 확인 후 다음")은 같이 버려졌다. 이관(기술적 분석)도 고아 |
| 2092528465539149835 gs-quant | 스택 불일치 | 있음 | 유효 |
| 2077822555159945507 RRF | 문서 84개에 과함 | 있음(블로그 미열람) | **기각 근거 약함**: 84개는 에이전트 문서 수다. 제품에는 `public-data/knowledge/ai-retrieval-index.json`·search-index.json이 있고, AI 채팅이 쓰는 검색이다. "정확한 문자열 일치를 의미 유사도 위에"를 그 색인에 대조하지 않았다 |
| 2041831075778019485 지정학 경보 | 운영 비용 | 있음 | 유효 |
| 2069605722573455804 대사 파이프라인 | 도메인 다름 | 없음 | 유효(규칙은 티커 추정 금지·없음 상태로 이미 있음) |
| 2040470801506541998 아이디어 파일 | 옮길 내용 없음 | 있음(gist 미열람) | 유효 |
| 2036115445464633364 옵시디언 이름 | CODE-MAP·CATALOG로 충분 | 없음 | 유효 |
| 2106240327569035424 SEO | 노출 목표 없음 | 없음 | 유효 |
| 2103946635831050740 외 2 진행 대시보드·오케스트레이션 | 하네스 기능 | 일부 있음 | 유효. 단 "질문+기본값 기록 후 진행"은 메모리 "One batch, no stopping"과 같은 방향이다 |
| 2076809818707570711 포트 계층 | 서버 없음 | 없음 | 유효 |
| 2117037940031496252 자료 배치 | 측정된 핫패스 없음 | 없음 | 대체로 유효. 메모리상 부팅 예산 여유가 없다는 사실과 대조했다면 약해진다 |
| 2115855028737200211 웹폰트 서브셋 | "웹폰트 사용 여부 미확인" | 있음(영상 첫 화면) | **기각 근거 약함(확인 없이 버림)**: index.html:31-32가 Pretendard v1.3.9를 unicode-range 서브셋으로 쓴다(P1756). 결과적으로 방법은 이미 적용돼 있었다. 남는 가치는 규칙의 "전후 픽셀 차이로만 완료" 쪽이다 |
| 2103927365977928019 인수 배수 | 투자 주장 | — | 유효(방법은 1/3에 들어감) |
| 2109410817556860944 주목도 등급 | 근거 없는 등급 | 있음 | 등급은 유효. 산출 전 점검 목록(출처 날짜·1차 출처·미래 정보 미사용)과 정산 원장은 따로 판정하지 않았다. 이관 고아 |
| 2095966874010046621·2107789940482621795 성능 주장 | 부팅 예산 게이트로 충분 | 없음 | 유효 |
| 2108271555822092483·2110039192365637985 차트 질의·KPI 원자료 | AGENTS.md:50 접힘 규칙, 화면 묶음 소관 | 있음 | 규칙은 유효. 화면 묶음 이관은 고아다(다른 종합에 없음) |

### result-workenv-2.md §5

| id | 버린 이유 | unread | 재심 |
|---|---|---|---|
| 2040086693701915009 SCQA | 결론 먼저 결정과 충돌 | 있음 | 유효 |
| 2041125496755470589 /TLDR 접두 | 근거 없음 | 있음 | 유효 |
| 2076683041754452274 행동 3개 이하 | 매매 지시 경계, 주장뿐 | 없음 | **근거 약함(작음)**: 메모리 "Action guidance allowed"로 조건부 안내는 허용이다. 나머지 규칙(사실/추측 표시, 반대 시나리오)은 2/34와 같다 |
| 2121374548519989423 모션 카탈로그 | "모션 요구 없음" | 있음(영상·외부 사이트) | **근거 약함**: 앱에는 채팅 점·커서·스피너 반복 모션이 있다. v60.70이 바로 그 모션 감소 결함을 고친다 |
| 2120260969750540327 홈 저장소 | 저장소 하나 | 없음 | 유효 |
| 2124797717834543167 메시지 보드 | pending-records 큐로 충분 | 있음 | 유효 |
| 2119640364466532839 여섯 문서 | 이미 있음 | 없음 | 유효 |
| 2124229492248019362 스크립트로 도구 묶기 | 하네스 사용법 | 있음(공식 문서 미열람) | 대체로 유효. "맥락에는 걸러낸 결과만"은 1/4(상시 문맥)와 anatomy의 반환 형식에 한 줄로 넣을 수 있다 |
| 2038884237840150941 외부 지시문 위험 평가 | /integrate가 거름 | 있음(저장소 규칙 전문 미열람) | **기각 근거 약함(순환)**: integrate 설명은 "not agent setup guides"(integrate/SKILL.md:3)로 이런 글을 **제외**한다. 그래서 외부 스킬·플러그인을 들이기 전 검토 절차는 어디에도 없다. 미인용 2038081442413236396도 같은 규칙이다 |
| 2038904037140238503 리뷰 선택지 | REVIEW.md로 충분 | 있음 | 유효 |
| 2122011755240984607 빈도×심각도 | 가능성 낮은 경계 규칙 | 없음 | 유효 |
| **2121339675667309047 Chrome Modern Web Guidance** | "회사 사례 연구 수치뿐", 반응형 결정으로 정해짐 | **있음(연결된 블로그·영상·평가 대시보드 본문)** | **기각 근거 약함, 확정.** 두 이유 모두 틀렸다. Baseline은 반응형 레이아웃이 아니라 웹 기능·접근성 패턴 지침이다. 원문 대조에서 결함 셋이 나왔고 v60.70(미커밋)이 고친다(CHANGELOG `## v60.70` 입력·접근성 줄, QA-MWG-6070-01·02). **하지만 회귀 방어가 없다**: 6070-01 verify_by의 `ci-runtime-contract-check.mjs`는 IME를 screen-shortcuts(:902)에서만 보고 `data-on-enter`(채팅 입력)는 보지 않는다. 6070-02 verify_by의 `ci-contrast-focus-browser-check.mjs`는 input·textarea를 표본에 넣지 않고(:147) 링도 통과로 본다(:158-161). `ci-design-token-ratchet-check.mjs`에는 모션 키가 없다(:25). scripts/ci-*.mjs 전체에 `prefers-reduced-motion` 0건. 결함이 고쳐져도 같은 클래스가 다시 들어오면 막을 게이트가 없다 |
| 2084259401524019631 AI 2040 | 주장 중심 | 있음 | 유효 |
| 2073583280038023598 복리 구조 판정 | 규칙 없음 | 있음 | 유효 |
| 2114503849826549842·2121422024283472102 | #10으로 합침 | 일부 | 유효 |
| 2098014011254325306 t>3 워크포워드 | 스크리너·백테스트 묶음 소관 | 있음(코드 블록 빠짐) | **이관 고아**: 스크리너 종합 문서 자체가 없다(synthesis/에 company·macro·technical·themes·today·workenv뿐). 다중 검정 문턱·시험 횟수 기록은 스크리너 백테스트(메모리 2026-11-18 감사)에 직접 걸리는 규칙인데 아무 데서도 판정되지 않았다 |
| 2011994544209080705 뉴스 브리핑 초판 | 오늘 묶음 소관 | 없음 | 이관 고아(result-today-*에 없음). 내용이 작아서 손실은 작다 |

**unread가 비지 않은 기각** 31건 중 25건(L402·트렌드·클론·OI·gs-quant·RRF·지정학·아이디어·대시보드 2·웹폰트·주목도·차트 2·SCQA·TLDR·모션·메시지 보드·도구 묶기·외부 지시문·리뷰 선택지·Chrome·2040·복리·워크포워드). 이 중 이유가 본문 내용과 무관해 유지되는 것이 대부분이다. **본문 미독 때문에 판단이 틀어진 것은 Chrome(확정), 웹폰트(확인 없이 버림), 모션(앱 사실 미확인) 3건이다.** 외부 지시문(순환 근거)과 RRF(대상 혼동)는 미독과 무관하게 이유가 약하다.

**이관 고아 6건**: 2036605440105259490, 2038602860041240929, 2046950514743529688, 2098014011254325306, 2011994544209080705, 2108271555822092483(+2110039192365637985). "다른 묶음 소관"으로 넘겼는데 받는 쪽 종합이 없다. 이관을 받는 쪽이 확인하는 장치가 없었다.

---

## 4. 인용되지 않은 규칙 (uncited.json, screen = 작업 환경 35건 · 리서치 라이브러리 0건)

| # | id | 규칙(요약) | 판정 |
|---|---|---|---|
| 1 | 2123159537016533493 | 원천 충돌은 우선 원천, 완료는 마지막 부수 효과 확인 뒤 | 포함(1/12, AGENTS.md:18 완료 정의). 버려도 됨 |
| 2 | 2122597168951497189 | 코드로 검사할 수 있으면 검사로 | 포함(1/2, 2/2) |
| 3 | 2119521036660314339 | 핵심 상태 기계는 형식 모델로 | 포함(1/23) |
| 4 | 2116593247854453244 | 촬영해 보고 고친 뒤에만 완료 | 포함(1/24, CLAUDE.md 화면 검증 규칙) |
| 5 | 2116302165702783320 | 반례 경로를 상태도에 표시 | 포함(1/23 "반례 그림 없음"). 가치 낮음 |
| 6 | 2116008451923230843 | 디자인 규칙은 숫자·금지 목록, 내용 구조 먼저 | 포함(1/26; 메모리 "Comp is foundation") |
| 7 | 2115964949935857869 | 승인 상태를 거치지 않는 합침 전이는 반례 | 포함(1/23). 우리 흐름에서는 "소유자 답 없이 push"가 그 전이다. 훅은 일반 `git push`를 막지 않는다(agent-hook.mjs:67은 force push만). 기록할 가치는 있으나 훅이 소유자 답을 알 수 없어 구현은 어렵다 |
| 8 | 2114772499686998221 | 매일 로그 분석, 2일 반복이면 맨 위로 | 포함(1/37 주간 retro). Actions 실패 쪽(메모리 "Failure ledger first")은 일 단위가 맞다. 따로 가져올 가치 중 |
| 9 | 2114469090979147966 | 원자료·외부 검증 없으면 지시 재작성 | 포함(2/10 restate 6) |
| 10 | 2114595009244930510 | 반복 차트는 데이터→코드로 | 이미 제품 사실(공용 SVG 차트). 버려도 됨 |
| 11 | 2114095406393036818 | 시각 결정을 한 문서에 | 포함(_context/DESIGN-TOKENS.md, 1/26) |
| 12 | 2113363042247512161 | 경계에서 한 번 검증, 안쪽에서 typeof 재검증 금지 | **따로 가져올 가치 있음(중)**. 종합에 없다. panel.js에만 `typeof window.AIO… === 'function'` 가드가 30곳이다. REVIEW.md에는 이 기준이 없고(:10은 비용·비밀 경계만), /deepen의 "호출자가 알아야 하는 전역" 점검과 합칠 수 있다 |
| 13 | 2113632785759973649 | 가설적 경계 사례는 설명·승인 뒤 | 구현됨(CLAUDE.md 작업 규칙, AGENTS.md:26) |
| 14 | 2110818314499072493 | 수명주기 UI 모듈은 리듀서/상태 기계 | 부분 포함(model-check의 refresh-scheduler·artifact-cache). 화면 컴포넌트에는 없다. 가치 중-하 |
| 15 | 2110623092808818980 | 큰 작업 지시는 고도·깊이·범위·검증 | 포함(restate 6, be-ambitious) |
| 16 | 2109410105246777492 | 수치 검증기 없는 작업은 장시간 자율 금지 | 포함(anatomy.md:25 fan-out 조건) |
| 17 | 2109163115627913394 | 설명 그림의 숫자는 그림을 움직이는 같은 계산에서 | **따로 가져올 가치 있음(리서치 라이브러리)**. v60.70이 "KV cache 계산 설명"을 바로잡았다(CHANGELOG v60.70 학습 내용, articles/atlas-foundations/kv-cache.json 수정 중). 원리 글 그림·예시 수치가 손으로 쓴 값이라 어긋난 것이 바로 이 클래스다. build-principles-lessons.mjs 쪽에서 예시 수치를 계산 함수로 만드는 자리 |
| 18 | 2108997241864159442 | 과거 결정은 색인 먼저, 없으면 '기록 없음' | 포함(1/36 /why) |
| 19 | 2105861729263686084 | 3초에 핵심 하나, 10개 넘으면 목록 | 구현됨(AGENTS.md:49 "3-second narrated visuals") |
| 20 | 2104216919033192746 | 스크린샷 축별 점수, 최하 3개 고침 | 포함(1/25 first-users) |
| 21 | 2096402872560976146 | 완료 결과·제약·검증·범위 없으면 보완 | 포함(2/9 anatomy) |
| 22 | 2094410943644241956 | UI 지시는 Design.md(간격 척도 포함) | 포함(1/26, 간격 빠진 것도 같음) |
| 23 | 2090859011365056720 | 놓치면 지도에 폴더·규칙이 있는지부터 | 포함(1/34, CODE-MAP·INDEX) |
| 24 | 2074606065170456777 | 조언자/지휘자 배치를 단일 큰 모델과 비용·정확도로 비교 | 포함(1/7, 1/10). 다만 pstack-models·AGENTS.md:20의 모델 선택은 측정 없이 정해졌다. 1/7을 구현할 때 같이 볼 가치(하) |
| 25 | 2074461349737124180 | raw 불변, lint로 깨진 링크·모순 0건 | 구현됨(agent-hook.mjs:84 _archive 읽기 전용, knowledge-lint 주간 워크플로) |
| 26 | 2042885988792565920 | 상단 요약이 타임라인 최신과 어긋나면 고침 대상 | 부분 포함(knowledge-lint). 메모리 색인 vs 파일, current-observations.json 같은 요약층에 쓸 수 있다. 가치 하 |
| 27 | 2042241063612502162 | 수집 끝 조건 = 연결·모순·변경 로그 | 포함(/integrate, 메모리 "Materials become rules") |
| 28 | 2040448463540830705 | 위키 주장은 raw 원천을 가리킨다 | 포함(지식 계약 계열; claims.json). 깊이 대조는 확인 못 함 |
| 29 | 2040136166641693080 | 질의 답을 위키로 되돌려 저장 | **버려도 됨**: AI 답은 검증 안 된 해석이다. 사실 정본 원칙(PRODUCT 원칙 1·5)과 부딪힌다 |
| 30 | 2039979361550622910 | 검증 통과한 것만 정본 저장소에 | 포함(메모리 "Repo is canonical", 게이트) |
| 31 | 2039716955268206880 | 항상 규칙만 CLAUDE.md, 작업별은 스킬, 차단은 훅 | 포함(1/4, 2/3). 이 규칙이 그대로 2절 4번의 근거다 |
| 32 | 2038081442413236396 | 외부 스킬·MCP는 설치 전 읽고 필요한 부분만 | **따로 가져올 가치 있음(중)**. 3절의 2038884237840150941과 같다. 지금 절차가 없다 |
| 33 | 2036279831298756800 | 분석 입력 채널과 저장 채널을 분리(자기 출력 재입력 금지) | **따로 가져올 가치 있음(중), 확인 못 함**. AI 읽기 출력이 다음 날 사실 묶음이나 채팅 문맥에 사실처럼 다시 들어가는지 대조하지 않았다(lean-prompt의 screenBasis는 코드 판정이라 괜찮아 보이지만 screen-reading.mjs 입력 전체는 열지 않았다) |
| 34 | 2036098438908293349 | 단계마다 독립 채점 통과해야 다음 단계 | 포함(reading-core buildReadingRetryPrompt, 검증 뒤 재작성) |
| 35 | 2025402887153877051 | 재시도는 외부 검증 신호 있을 때만, 교훈은 요약·망각 | 포함(읽기 재시도는 검증 결과로만; 메모리 정리 스킬) |

정리하면 35건 중 포함·구현 29, 따로 가져올 것 4(#12 경계 검증, #17 설명 그림 숫자, #32 외부 스킬 검토, #33 입력/저장 채널 분리), 버려도 됨 2(#10, #29).

---

## 5. 구조 판단 — 지시 파일·스킬·게이트의 구조가 이 방법들을 담기에 맞는가

PRODUCT.md 표에는 작업 환경 행이 없다. 종합이 정한 질문("에이전트가 사실을 틀리지 않고, 가볍게, 소유자 확인 없이 되돌릴 수 없는 일을 하지 않는가")을 기준으로 본다.

### 5.1 무엇이 어긋나 있나

1. **강제 수준이 방법의 중요도와 거꾸로다.**
   - 81개 중 훅이 강제하는 것은 파괴적 git·_archive·prior-fixes·회고 알림뿐이다.
   - 소유자가 가장 자주 지적한 것들은 산문이다: 생성물 손편집, 역할별 모델, 읽기 전용, push 전 질문, "verify_by가 실제로 단언하는가".
   - 소유자가 반복해 말한 "게이트 통과는 근거가 아니다 / Fable이 verify_by를 다시 확인한다"(메모리 All work, then QA)는 기계 장치가 없다. 그 결과가 v60.70 QA-MWG 행이다.
2. **같은 규칙이 여러 곳에서 서로 다르게 말한다.**
   - commit 권한은 다섯 곳(AGENTS.md:100·101, CLAUDE.md, _context/CLAUDE.md, agent-hook.mjs:160)에 있다.
   - 역할별 모델은 세 곳(AGENTS.md:20, anatomy.md:23, 사용자 전역 pstack-models.md)에 있다.
   - "생성 파일 목록"은 CLAUDE.md 산문과 각 sync 스크립트에 따로 있다.
   - 상한에 붙은 두 지시 파일(2B·9B 남음)은 넣을 때마다 즉흥으로 뺀다.
3. **검사의 수명주기가 한 방향이다.** 래칫·assertion-trace·text-pin 동결은 "늘지 않게, 출처를 달게"를 지킨다. "이 검사가 무엇을 잡았나, 옛 코드에서 실패하나"는 retro.md 4단계 산문뿐이다. PRODUCT 원칙 6("검사는 줄이는 쪽이 기본")을 실행할 자료가 없다.
4. **AI 채팅 규칙이 UI 파일에서 조립된다.** `panel.js:2124-2300`이 lean 프롬프트 뒤에 14개 블록을 붙인다(스크리너 결과·도메인 24,000자·포트폴리오·메모리·이전 턴·독자 메모·가격 기준·분석 슬라이스·원칙·형태·그림·외부 증거 계약·공개 행동 정책). 수치·매매·확률 규칙이 lean-prompt·answer-principles·request-pipeline·panel에 되풀이된다. 새 규칙(2/34·2/36)을 넣으면 일곱 번째 자리가 생기고, 평가 알림(2/32)이 볼 파일도 넷이다.
5. **기각·이관에 받는 쪽 확인이 없다.** "다른 묶음 소관" 6건이 고아가 됐다. 스크리너·포트폴리오·AI 채팅 종합 문서는 아예 없다.
6. **게이트와 제품 결정의 충돌 가능성(소유자 확인 필요).**
   - `scripts/lib/instruction-text-scan.mjs`는 "분할 접근은 … 확인된 뒤가 맞습니다"를 directive로 센다(:7-8, :17-18). `ci-instruction-text-ratchet-check.mjs`는 제품 코드 문자열에서 그 수가 늘면 막는다.
   - 그런데 AGENTS.md:55는 가지마다 "general choices (wait, stage in, hold, defend)"와 "the favoured one"을 말하라고 한다. READING_RULES(reading-core.js:24)도 AI에게 "…확인될 때마다 나눠 접근하는 쪽이 맞습니다"를 쓰라고 한다.
   - 그러면 코드가 쓰는 조건부 안내는 막히고 AI가 쓰는 것은 권장된다. R724와 AGENTS 결정 사이를 소유자가 정해야 한다(RULES 정책 vs 제품 결정이라 판단은 미룬다).

### 5.2 더 나은 구조 제안

| 무엇을 | 합칠 것 / 없앨 것 / 다시 지을 것 | 사용자(소유자·에이전트)가 얻는 것 |
|---|---|---|
| **작업 정책 레지스트리 하나** | 다시 지음. `architecture/agent-profiles.json`을 넓혀 역할별 model·effort·읽기 전용(도구 목록), 보호 경로(생성물 목록: .agents/skills, CURRENT-STATE, CONTEXT-CATALOG, outcome-stamps, *.expect.md, .claude/agents), 권한 문장(commit은 배치 끝, push·배포는 소유자 답 뒤)을 필드로 둔다. sync-agent-profiles가 frontmatter를 내보내고, agent-hook.mjs guard-edit이 보호 경로를 읽어 편집 때 막고(생성 스크립트 실행은 허용), SessionStart 문자열도 같은 필드에서 만든다. AGENTS.md:20·100, CLAUDE.md "생성 파일" 목록, anatomy.md:23, hook:160 옛 문장은 **지운다** | 규칙이 한 곳에 있고 같은 말을 한다. 생성물 손편집이 사후 게이트가 아니라 편집 때 막힌다. 서브에이전트가 부모 모델을 그냥 물려받지 않는다. 지시 파일 바이트가 준다 |
| **CLAUDE.md** | 줄임. Claude 고유(Windows·클라우드 환경 주의, 작업 유형 표)와 AGENTS 포인터만 둔다. 원문 인용 두 개·버전 줄·제품 결정 요약 줄을 지우고, 환경 함정 세 줄은 post-edit-qa·bug-fix Gotchas로 옮긴다. bump-version 5·6번 대상 삭제 | 상시 문맥 감소, 정본 하나 |
| **검사 수명주기** | 다시 지음. (a) 새 assertion은 record-fix 항목에 `failsOn: <sha>`를 두고, ledger-integrity가 커밋 존재를 본다. (b) 읽기 전용 `gate-value` 보고(최근 실패 수·인용 P 수·대상과 동반 변경률)로 0·0·높음을 퇴역 후보로 올리고, 퇴역은 retiredGateScripts로 한다. (c) verify_by가 인용한 게이트가 그 QA 행의 파일·심볼을 실제로 읽는지 확인하는 정적 대조를 ledger-integrity에 한 항목 둔다(이번 QA-MWG 같은 경우를 잡음) | "게이트 통과는 근거가 아니다"가 기계로 지켜진다. 검사가 줄 수 있는 근거가 생긴다(PRODUCT 원칙 6) |
| **웹 플랫폼 지침** | 합침. Chrome Baseline류 항목(IME Enter, reduced-motion, 입력란 focus-visible, coarse pointer hover, 16px 입력)을 새 게이트가 아니라 기존 두 브라우저 게이트(contrast-focus, touch-ergonomics)와 runtime-contract의 사례로 넣는다. accessibility-auditor 프로필 체크리스트에도 같은 다섯 줄을 둔다 | 같은 클래스가 다시 들어오면 막힌다. 게이트 수는 늘지 않는다 |
| **AI 채팅 프롬프트** | 다시 지음(소유자에게 먼저 알림: 화면 응답이 바뀔 수 있다, 메모리 "Pause before live-render regression risk"). 조립을 `src/ai/prompt/`로 옮기고 panel.js는 입력만 넘긴다. 행동·수치·판단·전제 규칙은 ROLE_LINES 한 표에 두고, 나머지 블록은 자료만 담는다. answer-principles·request-pipeline:526-536의 겹치는 정책 줄을 지운다. qa-pipeline impactRules가 이 모듈 하나를 보고 eval 알림을 낸다. 라이브 ai-chat-eval 전후 비교로 검증 | 2/33·2/34·2/36 규칙이 한 표의 줄이 된다. 프롬프트 바꿈 → 평가가 한 경로로 이어진다 |
| **종합·이관 절차** | 합침. 종합의 "버린 것"에 (a) unread가 비지 않으면 "본문 미독" 표시를 의무로 두고, (b) "다른 묶음 소관"은 받는 문서의 행 id를 적게 한다. /integrate 또는 X 북마크 재독 스크립트가 id가 종합 문서들 어디에도 없으면 경고한다 | 고아 이관과 미독 기각이 다음 배치 전에 보인다 |
| **외부 스킬·플러그인 들이기** | 새 절차 한 줄(새 파일 아님). knowledge-lint 또는 integrate 설명에 "외부 스킬·MCP 도입 전 실행 코드·네트워크·기존 규칙 충돌 점검"을 둔다(미인용 #32, 기각 2038884237840150941) | 사용자 전역에 깔린 pstack/cstack 같은 외부 지시가 저장소 규칙과 부딪히는지 확인하는 자리가 생긴다 |

작업 흐름의 순서(먼저 볼 것 → 확인 수단 → 틀렸다는 신호)로 다시 쓰면 이렇다.
- **착수**: /restate와 anatomy. 이미 있다.
- **확인**: qa-runner affected와 브라우저 게이트. 있으나 웹 플랫폼 구멍이 있다.
- **틀렸다는 신호**: 검사가 옛 코드에서 실패하는지, verify_by가 그 사실을 단언하는지, retro가 같은 클래스를 다시 찾는지. 이 마지막 칸이 비어 있다.

위 제안 셋(레지스트리, 검사 수명주기, 웹 플랫폼 합침)이 그 칸을 채운다.

---

## 6. 최종

- 결과 파일: `C:\Projects\AIO\_artifacts\x-bookmarks-20261128\audit\audit-workenv.md`
- 건수(81행): 구현됨 37 · 부분 33 · 미구현 11 · 있다고 했으나 없음 0 · 데이터 대기 0. 종합이 과대평가 1(2/27) · 과소평가 2(1/33, 2/36) · 기각 근거 약함 6(Chrome, 웹폰트, 모션, 외부 지시문, RRF, 행동 3개) + 이관 고아 6. v60.69·v60.70에 들어간 작업 환경 종합 제안 0개.
- 가장 큰 구멍 5개:
  1. **새 검사가 옛 코드에서 실패하는지 아무것도 강제하지 않는다.** v60.70의 Chrome 지침 수정(IME·모션 감소·입력란 윤곽)은 QA `[x]`로 들어갔지만, 인용 게이트가 그 수정을 단언하지 않는다. contrast-focus:147에는 input이 없고, runtime-contract:902는 shortcuts만 보고, reduced-motion 검사는 0건이다.
  2. **검사 가치 원장이 없다.** 게이트 245개, 퇴역 2개. 줄일 근거가 없다.
  3. **서브에이전트 model·effort·읽기 전용이 설정에 없다.** agent-profiles.json에 필드가 없어 모든 에이전트가 부모 모델과 Bash를 물려받는다.
  4. **상시 지시가 중복·충돌한다.** commit 권한 다섯 곳, 훅이 옛 문장을 매 세션 주입, 버전 줄 복제, 두 파일 바이트 상한 꽉 참, MEMORY.md는 더 늘었다.
  5. **기각·이관 절차에 받는 쪽 확인이 없다.** 이관 6건이 고아고, 본문 미독 기각 3건 중 Chrome은 실제 결함을 놓쳤다. AI 채팅 쪽은 전제 교정 규칙이 프롬프트에 없고 조립이 UI 파일에 흩어져 있다.

### 문서와 코드가 어긋난 곳(CLAUDE.md 규칙에 따라 모두 적음)
- CLAUDE.md:3 "버전을 복제하지 않는다" vs :6 `v60.69`. _context/CLAUDE.md:15는 이미 `v60.70`(다른 세션)이라 두 파일 버전이 지금 다르다.
- CLAUDE.md '작업 이어받기'는 훅이 HANDOFF·RESPONSE를 낸다고 하지만 실제로는 IMPLEMENTATION-REPORT도 낸다(agent-hook.mjs:104).
- AGENTS.md:20 "서브에이전트 Opus 5.5 medium/low" vs 생성된 .claude/agents/*.md에 model 없음.
- AGENTS.md:100 vs :101, CLAUDE.md, _context/CLAUDE.md Change policy 5, agent-hook.mjs:160 commit 문장이 서로 다르다.
- agent-profiles.json:10 "Default to read-only" vs 네 프로필 모두 Bash.
- 종합 1/33 "cached_tokens 읽지 않음" vs panel.js:941. 종합 2/36 "수동 채점" vs question set checks. 종합 1/40 "5곳" vs 7개. 종합 1·2 §5 "웹폰트 사용 미확인" vs index.html:31-32.
- post-edit-qa tiers.md의 "9 navigation screens"는 작업 트리에서 8개로 고치는 중이다(미커밋, 다른 세션).
- RULES R724 문장 스캔(instruction-text-scan.mjs:7-8) vs AGENTS.md:55 조건부 선택 허용. 정책 vs 제품 결정이라 결함 판단은 소유자 확인이 필요하다.

### 확인하지 못한 것
- GitHub secret scanning·push protection 설정.
- screen-reading.mjs 입력에 AI 출력이 다시 들어가는지(미인용 #33).
- screener/views.js와 roving.js가 한 키 입력에 이중으로 도는지(브라우저 미실행).
- knowledge claims.json의 원천 연결 깊이(미인용 #28).
- 게이트별 CI 실패 이력(`gh run` 미조회).
