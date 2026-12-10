---
verified_by: qa-pipeline-contract
last_verified: 2026-10-09
confidence: high
auto_refresh: false
target_version: version.json
---

# QA And Delivery Pipeline Architecture

이 문서는 코드 수정 후 로컬 검증부터 GitHub Pages와 Cloudflare 운영 확인까지의 현재 실행 구조를 설명한다. 실행 정의의 단일 원본은 `architecture/qa-pipeline.json`이며 이 문서는 판단 기준과 운영 경계를 제공한다.

## Root Cause Closed

과거 CI는 값싼 정적 검사와 긴 브라우저 작업을 독립 job으로 동시에 시작했고, 각 job 안에서는 첫 실패 뒤 나머지 step을 건너뛰었다. 2026-08-24 감사 기준 최근 실패 run은 사전 구조 계약이 수초 안에 실패했지만 별도 headless job이 약 10분 동안 계속 실행된 뒤 두 번째 실패만 보고했다. 데이터 갱신 완료도 같은 전체 CI를 다시 호출해 이 비용과 실패를 30분마다 반복했다.

현재 구조는 다음 네 경계를 갖는다.

```text
local affected/cache
  -> CI preflight (cheap aggregate)
  -> static contract matrix (fail-fast: false)
  -> browser matrix (fail-fast: false)
  -> separate Pages deploy
  -> post-deploy Pages + Cloudflare + GitHub workflow verification
```

한 단계 안의 모든 오류를 수집하고, 실패 단계보다 비싼 단계만 차단한다. 따라서 하나를 고칠 때마다 전체를 처음부터 돌려 다음 오류를 찾는 방식이 아니다.

## Local Profiles

| Goal | Command | Contract |
|---|---|---|
| Task baseline | `node scripts/qa-runner.mjs session-start --session <task-id>` | 수정 전 파일 내용 해시를 저장해 기존 dirty 작업과 이번 변경을 분리 |
| Cheap feedback | `node scripts/qa-runner.mjs fast` | 정적 preflight만 실행; 성공 결과는 입력 내용 해시로 재사용 |
| Normal closeout | `node scripts/qa-runner.mjs affected --session <task-id> --explain`, then the same command without `--explain` | task baseline 이후 변경에서 정적·브라우저 소비자 그룹을 계산 |
| Baseline fallback | `node scripts/qa-runner.mjs affected --files path/a,path/b` | 이미 작업을 시작했을 때 정확한 task-owned 목록만 사용 |
| Failure retry | `node scripts/qa-runner.mjs rerun-failed` | 직전 실패 gate와 명시된 의존 gate만 재검사 |
| Source-contract audit | `node scripts/qa-runner.mjs contracts --no-cache` | 전체 비브라우저 계약을 실행하되 렌더링 PASS는 주장하지 않음 |
| Release certification | push 때의 CI 실행(소유자 2026-11-30). 로컬 `full --no-cache`는 소유자가 요청할 때만 | 전체 소스·headless 경계를 push마다 한 번 실행 |
| Deployed truth | `node scripts/qa-runner.mjs external --no-cache` | Pages, proxy, fast plane, Actions 상태를 현재 시점에 관찰 |

로컬 브라우저 검사는 서로 다른 포트·프로세스에서 기본 2개씩 실행한다. 부팅 시간 등 성능 측정 gate는 manifest의 `exclusive: true`로 단독 실행하고, CI는 기존 matrix shard 안에서 1개씩 실행한다. `--browser-jobs 1`로 직렬 재현할 수 있다.

등록된 검사 파일만 바꾸면 해당 gate·명시된 의존 gate·preflight·pipeline contract를 선택한다. 제품 코드나 producer가 함께 바뀌면 기존의 넓은 영향 규칙도 유지한다. 무거운 사전 검사는 실제 입력을 별도로 선언하며, 파일 내용 해시는 한 invocation 안에서 공유한다. 보고서 하나가 바뀌었다고 syntax·runner fixture를 다시 실행하지 않는다. 전체 릴리스 프로필과 assertion 기준은 유지한다.

캐시는 PASS만 저장하며 해당 gate 정의, cache schema, Node major, 선언된 입력 파일 내용과 gate script가 같을 때만 유효하다. 관련 없는 manifest 항목이나 runner 문구 변경은 모든 성공 gate를 무효화하지 않는다. CI와 release는 항상 `--no-cache`다. 결과는 `.cache/aio-qa/last-run.json`, task 기준선은 `.cache/aio-qa/sessions/`에 남고 저장소에는 커밋하지 않는다.

## GitHub Ownership

- `.github/workflows/ci.yml`: push/PR 소스 인증만 담당한다. 배포와 데이터-refresh 완료 트리거를 소유하지 않는다.
- `.github/workflows/pages-deploy.yml`: 성공한 CI가 업로드한 `aio-release-attestation`의 정확한 SHA만 checkout·배포한다. mutable branch checkout이나 version 문자열만 비교하는 우회 경로는 없다.
- `.github/workflows/data-watchdog.yml`: `watchdog` profile — `watchdog-local`·`external` 그룹에 더해 manifest에서 `watchdog`가 붙은 data gate를 실데이터로 캐시 없이 다시 실행한다(같은 단계라 한 plane 실패가 다른 plane을 건너뛰지 않는다).
- `.github/workflows/watchdog-browser.yml`: 하루 두 번 브라우저 그룹을 실데이터로 돌리고, 22:47 실행과 수동 실행에서만 `daily` 그룹(시계 이동 검사 `clock-shift`)을 돌린다. `clock-shift`는 push·affected 경로에서 돌지 않는다.
- `.github/workflows/operations-alert.yml`: CI, Pages, watchdog, 두 refresh와 두 Cloudflare deploy의 실패를 workflow별 단일 이슈로 소유한다.
- Cloudflare deploy workflows: 명시적 수동 권한, 직렬 concurrency, source contract, 고정 Wrangler 버전, Workers Logs sampling, 배포 후 health/provider smoke를 소유한다.

Pages 배포와 Cloudflare 배포는 서로 다른 권한 경계다. Pages 성공이 Worker 배포 권한을 부여하지 않으며, 로컬 PASS도 commit/push/deploy 권한을 부여하지 않는다.

## Data Refresh Boundary

시장 데이터와 screener refresh는 생성·검증·commit 후 자신이 실제 push한 SHA를 CI `workflow_dispatch` 입력으로 전달한다. 기본 `GITHUB_TOKEN` push가 후속 push workflow를 만들지 않는 GitHub 경계를 명시적 dispatch로 닫는다. CI는 market refresh에는 core/data/knowledge와 관련 browser shard, screener refresh에는 core/data와 관련 browser shard만 실행한 뒤 정확한 SHA attestation을 발행한다. Pages는 그 산출물만 배포하므로 동시 main 변경이나 같은 버전의 다른 내용이 섞이지 않는다.

**발행을 막는 검사는 선언된 것뿐이다(2026-12-10).** 데이터 실행(생산자의 push 전 검사, 데이터 전용 커밋의 CI)에서는 `architecture/qa-pipeline.json`에 `publishGuard: true`로 선언한 데이터 gate만 커밋을 거부한다. 기준은 하나다: 후보 산출물 자체를 읽고, 실패하면 화면의 핵심 값(시세·종가·히스토리·스냅샷·스크리너 행·SEC 투영·배포 증명 파일)이 틀리거나 깨지는가. 그 밖의 데이터 gate는 같은 실행에서 돌되 실패가 ADVISORY로 보고되고, `AIO_QA_HELD_CHECKS_FILE` 목록을 거쳐 "게시된 데이터에서 실패 중인 검사" 이슈 하나로 올라가며, 데이터는 게시된다. 모든 데이터 gate는 `publishGuard`를 true나 false로 적어야 한다(미선언은 계약 검사가 거부). 의미 검사 안의 참고 값 검사(공식 일정, 정책금리, 설문, 심리지수, 텔레그램 집계)는 `reference` 차선으로 표시만 한다. 코드 push CI, 로컬, 감시 실행은 그대로 모든 gate가 막는다.

**통과하지 못한 코드는 배포도 생산도 하지 않는다(2026-12-10).** 생산 workflow는 첫 단계에서 `scripts/use-certified-code.mjs`를 돈다. main의 최신 push CI가 실패로 끝났으면 작업 트리의 코드를 마지막으로 통과한 코드로 바꾸고(데이터와 커밋 대상은 main HEAD 그대로), 진행 중이거나 통과했으면 그대로 둔다. 데이터 CI와 Pages가 쓰는 오버레이 코드(`resolve-release-source.mjs`)와 같은 코드가 데이터를 만들게 되어, 새 코드가 쓴 형식을 옛 gate가 거부하는 일이 없다.

## External Evidence Boundary

`architecture/worker-endpoints.json`은 endpoint와 보안 요구사항만 담는다. 과거 health 응답을 현재 사실처럼 저장하지 않는다. `scripts/build-operations-status.mjs`는 refresh 시 proxy와 fast plane health를 다시 관찰하고, provider smoke는 AI proxy 수동 배포 workflow의 blocking gate로 분리한다. 최신 관찰 시점의 전체 외부 보고서는 `.cache/aio-qa/external-pipeline-status.json`에 기록한다.

## Ledger Loop Gates

`scripts/ci-ledger-integrity-check.mjs`가 R 번호 결번 집합과 `verify_by:` 없는 신규 OPEN을 베이스라인(`_context/rule-gap-manifest.json`, `_context/open-item-baseline.json`)에 동결하고 증가만 실패로 처리한다. `--write`는 승인된 일괄 변경에만 쓴다. 문서 신선도(45일, P1125)는 어디서나 경고만 한다.

## What A Gate May Check

gate는 사용자가 할 수 있는 일(제품 코드를 불러 결과를 본다, 브라우저를 몬다), 데이터 사실(발행 산출물을 읽는다), 구조 규칙(레이어 의존, 전역 하나의 주인, import 해석, 스크립트 순서)만 검사한다. 소스 텍스트를 정규식·`includes()`·`toString()`으로 고정하는 검사, 퇴역한 이름이 없다는 검사, 다른 검사가 있다는 검사는 두지 않는다 — 텍스트 고정은 `ci-text-pin-ratchet-check`가 줄이기만 허용한다. 로컬은 affected gate만 돌고, push CI가 전체 인증 한 번이다(소유자 2026-11-30).

## Change Rules

1. 새 gate는 manifest group, input scope, timeout, cache policy를 선언한다.
2. 값싼 gate에 Chromium/server 시작을 넣지 않는다. `ci-qa-pipeline-contract-check.mjs`가 이를 차단한다.
3. CI workflow에 긴 gate 목록을 다시 복사하지 않는다. manifest runner만 호출한다.
4. 같은 실패가 반복되면 P entry, RULE/QA 항목과 실행 gate를 함께 닫는다.
5. 배포 후 실패는 로컬 PASS와 별도로 보고하며 자동 source 수정이나 자동 deploy로 확대하지 않는다.
