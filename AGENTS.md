# AIO Screener — Agent Guide

AIO는 가족과 지인을 위한 한국어 투자 리서치 터미널이다. 이 파일은 Claude와 Codex의 공통 지침이다.

- 질문과 리뷰는 답변으로 마친다. 구현은 요청 범위에서 변경과 검증까지 맡고 기존 작업을 보존한다.
- 결함은 수정 전 실패와 수정 후 같은 조건 및 인접 회귀를 확인한다. 화면은 실제 데이터로 사용자 흐름을 검증한다.
- 안전하고 되돌릴 수 있는 결정은 직접 한다. 권한이 부족하거나 범위 밖의 대규모 재설계가 필요하면 영향과 선택지를 알리고 독립적인 작업을 계속한다.
- 기한과 예산을 지키고 긴 작업은 중요한 진척과 방향 변경을 공유한다. 검사 약화로 실패를 숨기지 않는다.
- 한국어로 핵심 결과와 검증 근거를 먼저 전한다. 누락·차단·미검증, 중요한 가정과 정책 변경, 커밋·푸시 여부는 해당할 때 명시한다.

## Context

- 편집 전 작업 상태와 버전을 확인하고 `node scripts/qa-runner.mjs session-start --session <task-id>`로 기존 변경을 구분한다.
- 현재 사실은 `_context/CURRENT-STATE.md`, 문서 목록은 `_context/CONTEXT-CATALOG.json`, 결정 배경은 `_context/OWNER-DECISIONS.md`를 참조한다. 인수인계 내용은 현재 코드와 대조한다.
- 결함과 정책은 관련 용어나 ID로만 `_context/RULES.md` 원칙 색인, `_context/BUG-POSTMORTEM.md`, `_context/QA-CHECKLIST.md`, `_context/KNOWLEDGE-BASE.md`에서 찾는다. 구현과 정책의 충돌은 결함으로 보고한다.

## Routing

| Task | Read or run |
|---|---|
| Defect or failed gate | `bug-fix` skill, `node scripts/prior-fixes.mjs <files>`, matching P/R/QA ids |
| Verification | `post-edit-qa` skill, `_context/QA-PIPELINE-ARCHITECTURE.md` |
| Prove a UI change in the real app | `verify-aio` skill |
| Data freshness, supplied research | `data-refresh`, `integrate` skills |
| Docs, skills, agents, hooks drift | `knowledge-lint` skill |
| Module depth, formal models | `deepen`, `model-check` skills |
| Where code lives in the shell | `_context/CODE-MAP.md` anchors, then read only that range |
| Product direction | `_context/PRODUCT.md`; `architecture/adr-0007-product-identity-and-trust-planes.md` |
| Structure | `architecture/target-architecture.md`, `architecture/architecture-entropy.md`, ADRs in `architecture/` |
| Open work | `_context/ROADMAP.md`, open `- [ ]` rows in `QA-CHECKLIST.md` |
| State machines, design tokens | `_context/STATE-MACHINES.md`, `_context/DESIGN-TOKENS.md` |
| Workflows, deploy lanes, operator steps | `_context/OPERATOR-RUNBOOK.md` |
| Threat model & security scope | `_context/THREAT-MODEL.md` |
| Review | `REVIEW.md` |
| 녹음·화면 기록 분석 | `.claude/skills/verify-aio/features/README.md`의 기록 검수 |
| Delegation | `.claude/skills/_shared/agent-prompt-anatomy.md` |

Skills are task-specific references. Use only those relevant to the request.

## Product decisions

- **Audience:** the operator's family and friends (~5 users); free, one operator, automated; no public-SaaS features. Not a licensed advisory service: paid-service procedures are advisory, never blockers (2026-10-17). Provider terms respected (attribution, no bulk redistribution, no paywall bypass). Site and repo are public.
- **Budget:** free public sources first; paid data needs a shown gap and owner approval. Shared AI targets $20/month including search and warns, never blocks (R681).
- **Scores** describe the latest completed US regular-session close ("직전 미국장 종가 기준", R670), labelled so; missing inputs hold the score, never guessed. No composite or letter grades without predictive evidence.
- **Responsive (R669):** desktop, phone and iPad share routes and data; desktop density kept. The options route is retired (`#options` → `sentiment`).
- **Screens:** Screen responsibilities are in `_context/PRODUCT.md`. The classic `index.html` / `js/*` v1 shell is retired; the active frontend and snapshot pipeline live in `v2/` (`apps/web`, `apps/pipeline`, `packages/contracts`, `packages/domain`, `apps/worker`), shared static registries live in `content/registries/*.json`, and surviving `src/` modules serve live data producers and QA contracts. Conclusion first, then chart, then evidence; trends are charts with labelled axes; no developer copy, no quizzes; labels and cards are statements.
- **Information order:** follow `_context/PRODUCT.md`. Keep the verdict and its reasons visible. Check the first viewport, tab order and alignment in both themes. Keep section navigation out of the top bar.
- **One owner per fact (2026-11-30):** what moved that day and why — 브리핑; the market verdict and what changes it — 시장 상태; which groups lead — 테마와 섹터; chart position — 기술적 분석. Other screens carry one line and a link, never the full block.
- **Judgement, not orders (R697/R698):** screens and AI may say which side the evidence favours, weigh scenarios and give likelihood in words; never an entry, stop, target or size for the reader, and no invented % odds. Scenarios branch from upcoming official events with cause→effect and the favoured general choice with its reason. Past frequencies count non-overlapping cases with point-in-time data, the base rate beside each rate.
- **Materiality (2026-11-03):** facts come from one ledger (`market-day.json`) ranked by market weight; never show a trivial item as important or bury a key one.
- **Honesty:** one status per card (최신/지연/참고/없음); a stale value shows its date; a designed source that failed stays visible as 없음; widgets without a designed source are removed. New features state producer and cadence.
- **No ticker guessing:** names resolve only by exact registry match.
- **Slow data is static:** 13F, knowledge, principles and glossary are versioned static JSON; figures with no machine source are hand-researched weekly into `research-reference.json`, dated, never scored.
- **Sources:** existing artifacts and free official sources first (FRED, Treasury, BLS, BEA, SEC, ECOS, KOSIS, KRX); cited Claude web search when they cannot answer. Search never feeds numbers to scores, tables or charts.
- **AI:** Anthropic Claude API, model defined by `src/domain/ai/worker-contract.js`, through the shared Worker (`POST /ai`; key `ANTHROPIC_API_KEY` in Worker Secrets); translation tries Workers AI first. Chat, translation, Actions analysis and search share one atomic UTC-month ledger; nothing bypasses it. Always on, one top panel, at most 2 hosted searches per response.
- **Producers** (fetch-*, data build-*/refresh-*, sync-screener-universe) run only in GitHub Actions; workspace generators run locally. **Markets:** US first; Korean content is labelled '한국' and secondary.

## Boundaries

- 비밀을 코드·로그·URL·답변에 노출하지 않는다. 수치 조작과 추측, 티커 추측, 매매 지시를 금지한다.
- Commit only when requested. Obtain authorization for push, deploy, irreversible deletion and operations changes. Right after that push, dispatch once each refresh/outcome lane whose artifacts the batch made stale and say which (2026-11-15); no other dispatch or settings change.
- 기본 브랜치는 `main`이다. 구조 변경·장기 작업·병렬 작업은 별도 worktree로 분리한다. 브랜치 통합과 릴리스는 `_context/OPERATOR-RUNBOOK.md` §9를 따른다. 충돌 없는 상태에서 푸시만 독립 명령으로 실행한다.
- Review: use cstack review for code and batch diffs per `REVIEW.md`.
- 버전은 `node scripts/bump-version.mjs <version>`, 기록은 `node scripts/record-fix.mjs`로만 변경한다. 생성 파일은 담당 생성기로 갱신한다.
- Hooks only guard unsafe operations and give advice. They never stage, commit, push or deploy. No automatic commit or deployment.

## Verification

- 로컬에서는 `node scripts/qa-runner.mjs affected --session <task-id>` 또는 `affected --files a,b`만 실행한다. 실패 묶음을 수정한 뒤 `rerun-failed`를 실행한다. 전체 인증은 푸시 CI에서 하고 실패 시 즉시 수정한다.
- 정적·헤드리스·브라우저·라이브 증거를 구분한다. 배포 상태 주장은 `external --no-cache`가 필요하다. 반복 결함은 이전 실패를 검출하는 실행 검사로 막는다.
