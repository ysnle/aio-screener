# Domain-Specific Verification Routing

UI 변경은 이 스킬(`verify-aio`)의 Playwright 드라이버로 증명한다. 변경이 다른 하위 도메인(`worker/`, `scripts/producer/`, `scripts/qa-*`)을 건드리면 아래 도메인별 검증을 함께 실행해 수정 위치에 맞는 E2E·계약 증거를 남긴다.

| 변경 영역 | 1차 검증 명령 | 증명 대상 |
|---|---|---|
| `src/ui/**`, `index.html`, `src/ui/styles/**`, `js/**` | `node .claude/skills/verify-aio/scripts/verify-aio.mjs launch` → `drive <feature> --viewport desktop\|tablet\|phone` → `cleanup` | 실제 DOM·라우트·뷰포트·테마·콘솔 에러 0·로컬 4xx/5xx 0 |
| `worker/**`, `cloudflare-worker-proxy.js`, `src/domain/ai/worker-contract.js` | `node scripts/ci-worker-proxy-check.mjs` + `node scripts/ci-worker-ai-contract-check.mjs` + `node scripts/ci-ai-budget-model-check.mjs` | 비밀 경계, 공용 월 \$20 Durable Object 원장 원자성, 모델 계약(Threat Model §2) |
| `scripts/producer/**`, `scripts/fetch-*.mjs`, `scripts/lib/market-interpretation-inputs.mjs` | `node scripts/ci-data-pipeline-check.mjs` + `node scripts/ci-interpretation-boundary-check.mjs` + `node scripts/ci-history-session-model-check.mjs` | 결측≠0, 세션 경계, 파이프라인 단일 소유자(로컬 producer 실행 금지) |
| `architecture/boot-budget.json`, `src/app/bootstrap.js`, `scripts/lib/pages-bundle-config.mjs` | `node scripts/ci-boot-bundle-budget-check.mjs` + `node scripts/ci-boot-interaction-check.mjs` | 부트·클래식·지연 번들 예산, lazy-only 경계, 첫 화면 인터랙션 |
| `_context/**`, `.claude/**`, `.github/workflows/**`, `AGENTS.md`, `REVIEW.md` | `node scripts/generate-workspace-state.mjs --write` → `node scripts/sync-agent-skills.mjs` → `node scripts/ci-workspace-contract-check.mjs` + `node scripts/ci-skill-contract-check.mjs` | 생성 문서·미러·훅·워크플로 계약 일관성 |

## 원칙

- 정적 통과를 브라우저·라이브 증거로 보고하지 않는다.
- 실패가 나면 묶음으로 고친 뒤 `node scripts/qa-runner.mjs rerun-failed`로 재확인한다.
