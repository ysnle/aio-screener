# Weekly Hygiene & Optimization Routine

목표 중심으로 AIO 저장소의 코드 위생·성능·번들·CI 속도·worktree 상태를 주간 단위로 진단하고, 가장 레버리지가 큰 항목부터 수정·검증해 리뷰 가능한 변경(또는 PR 초안)을 준비한다.

## 실행 절차

1. 현재 작업 기준선과 유지보수 지표를 한 번에 수집한다.
   ```bash
   node scripts/weekly-hygiene-routine.mjs --markdown
   ```
2. 출력된 리포트에서 아래 우선순위대로 **수치 목표가 검증 가능한 항목**을 고른다(세부 구현은 목표에 맞게 자율 설계).
   - **불필요 코드·CSS 제거**: `dead-code.mjs report`, `prune-unreferenced-css.mjs` 결과 중 런타임 참조가 0인 항목 삭제 후 `ci-decomp-hotspot-check.mjs --write`로 래칫 조이기.
   - **부트/지연 번들 축소**: `architecture/boot-budget.json`의 상위 부트 입력(`ci-boot-bundle-budget-check.mjs --inputs 25`) 중 첫 화면에 필요 없는 모듈을 동적 `import()` 또는 얇은 리프 모듈로 분리하고, 줄어든 바이트만큼 예산을 낮춘다.
   - **CI·QA 속도 및 Flaky 원인 제거**: 느린 게이트나 간헐 실패 테스트의 근본 원인을 수정한다(검사 약화 금지).
   - **Worktree 위생**: 리포트가 `clean-merged` 또는 `prunable`로 분류한 항목만 정리 후보로 보고한다. 미병합 커밋이나 dirty 상태가 있는 worktree는 절대 자동 삭제하지 않는다.
   - **문서·스킬 드리프트**: `knowledge-lint` 기준으로 어긋난 경로·설명을 정리하고 생성기를 실행한다.
3. 변경 후 반드시 아래 검증을 통과시킨다.
   - `node scripts/generate-workspace-state.mjs --write` (문서/스킬/워크플로 변경 시)
   - `node scripts/sync-agent-skills.mjs` (스킬 변경 시)
   - `node scripts/qa-runner.mjs affected --files <수정파일목록>`
   - UI·CSS·부트 변경이 있으면 `verify-aio`로 실제 화면 동작과 시각 회귀를 확인한다.

## 경계

- `public-data/` 데이터 프로듀서는 로컬에서 실행하지 않는다.
- 자동 커밋·푸시·배포는 금지한다. 소유자에게는 측정 전/후 수치 비교표와 남은 정리 후보를 간결히 보고한다.
