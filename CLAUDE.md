# AIO Screener — Claude Code 안내

AIO Screener는 GitHub Pages에서 제공되는 투자 리서치 터미널이다(정적 셸 `index.html` + `js/` 호환 모듈 + `src/` native ESM, 한국어 UI, 배포 `https://ysnle.github.io/aio-screener/`). 버전·라우트·파일 크기 같은 변하는 사실은 생성된 `_context/CURRENT-STATE.md`에서만 읽는다.

**정본은 `AGENTS.md`다.** 작업 순서, 라우팅 표, 제품 결정, 권한(커밋·push·배포), QA, 기록 규칙, 소유자 원문 인용은 모두 그 문서에 한 번씩만 있다. 이 파일은 Claude Code 환경에서만 필요한 내용을 더한다.

## 생성 파일 — 손으로 고치지 않는다

- `.claude/agents/*`·`.codex/agents/*` ← `architecture/agent-profiles.json` → `node scripts/sync-agent-profiles.mjs`
- `.agents/skills/` ← `.claude/skills/` → `node scripts/sync-agent-skills.mjs`
- `_context/CURRENT-STATE.md`·`_context/CONTEXT-CATALOG.json` → `node scripts/generate-workspace-state.mjs --write`
- `outcome-stamps.js` → `node scripts/build-outcome-stamps.mjs --write`
- `*.expect.md` → `node scripts/ci-expect-output-check.mjs --update` (바뀐 출력 diff를 읽고 확인)

## 기록 순서

`bump-version` → 항목별 `record-fix` → `generate-workspace-state --write` → 원장·버전·워크스페이스 게이트. 큰 배치는 구현을 모은 뒤 기록·검증을 한 번에 한다.

## 환경 주의 (Windows · Git Bash)

- 셸 heredoc·`sed`로 JS를 고치면 `\n` 같은 백슬래시가 사라지거나 실제 줄바꿈이 된다. Edit 도구로 고치고 `node --check`.
- Node에서 git을 부를 때 `execSync('git rev-parse X^')`는 cmd.exe가 `^`를 먹는다. `spawnSync('git', [...])`를 쓴다.
- `bump-version` 뒤 `qa-runner affected`는 `version.json` 때문에 브라우저까지 전 그룹(약 20분)을 고른다.

## 환경 주의 (클라우드 세션)

- 클라우드 컨테이너는 node_modules 없이, 저장소 Playwright보다 낮은 리비전의 브라우저로 시작한다. 브라우저 게이트 전에 `node scripts/cloud-session-setup.mjs`를 한 번 돌린다(세션 시작 안내가 필요 여부를 알려 준다).
- 다른 스레드와 병렬로 일할 때는 `bump-version`·`record-fix`를 돌리지 않고 기록 항목을 `_artifacts/pending-records/<스레드>/`에 둔다. 새 assertion은 다음 릴리스(현재 버전+1)를 인용한다. 통합 때 `node scripts/apply-pending-records.mjs --dry-run` 후 `--apply`로 그 릴리스에 한 번에 기록한다.
- 클라우드·로컬 클론 모두 얕은 클론이다. 얕은 클론이라는 이유로 검사를 건너뛰지 말고 커밋 존재는 `git cat-file -e`로 본다.
