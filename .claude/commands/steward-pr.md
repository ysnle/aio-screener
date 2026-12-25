# Autonomous PR Stewarding

열려 있는 PR 또는 작업 브랜치를 **머지 가능 상태(merge-ready)**까지 자율적으로 정리한다. 소유자는 최종 승인·`push`·병합 결정에만 시간을 쓴다.

## 실행 절차

1. **맥락 수집**: PR의 요청 원문, 변경 경로 목록, 실패한 CI 체크/로그, 열린 리뷰 코멘트를 한 번에 모은다.
2. **위험 경로 판정**: `REVIEW.md`의 위험 경로(`.github/workflows/**`, `worker/**`, `cloudflare-worker-proxy.js`, `sw.js`, `_headers`, `scripts/bump-version.mjs`, `scripts/record-fix.mjs`, `.claude/settings*.json`, `scripts/agent-hook.mjs`, `AGENTS.md` Product decisions) 포함 여부를 표시한다.
   - 위험 경로·코어 로직: `medium`/`high` effort 독립 리뷰(`REVIEW.md` + `_context/THREAT-MODEL.md` 기준).
   - 단순 문구·단일 화면 뷰: `low` effort 빠른 리뷰.
3. **근본 원인 일괄 수정**:
   - CI 실패와 유효한 리뷰 지적(Important)을 한 라운드에 묶어 근본 원인을 고친다(같은 종류의 결함을 한 번에 제거).
   - `_context/THREAT-MODEL.md` §3의 비대상 항목이나 오탐은 억지 방어 코드를 넣지 않고 근거를 적어 응답한다.
   - `REVIEW.md` 라운드 상한(기본 3라운드, 보안·비밀·AI 예산·데이터 손실·동시성 Important만 5라운드)을 지킨다.
4. **검증**:
   - `node scripts/qa-runner.mjs rerun-failed` 또는 `node scripts/qa-runner.mjs affected --files <변경파일>` 실행.
   - UI 변경이 있으면 `verify-aio`로 실제 화면 동작을 확인하고, 복잡한 변경에는 흐름도·상태 전이 표 또는 `--video` 클립을 리뷰 설명으로 첨부한다.
5. **인계 보고**:
   - 결론 줄에 `Important n · Pre-existing n`, 위험 경로 여부(있으면 실패 시나리오·롤백 방법), 검증 통과/차단 목록, 수정 전/후 핵심 지표를 적어 소유자 승인을 기다린다.

## 경계

- 소유자 승인 없이 `git push`, 병합, 배포, 위험 경로 우회를 수행하지 않는다.
- 검사 약화로 CI를 통과시키지 않는다.
