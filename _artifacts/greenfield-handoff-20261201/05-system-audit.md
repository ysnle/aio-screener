# v60.84 시스템 감사와 재설계 우선순위

[핸드오프 시작](README.md) · [전체 소스와 검증 인덱스](06-source-index.md) · [알고리즘과 판정](07-algorithms.md)

**판정.** 현재 AIO의 자료·도메인·화면·AI·발행 경계는 큰 틀에서 성립한다. 같은 관측을 누가 소유하는지, 어떤 입력 집합이 검증됐는지, 어느 시점에 새 값을 읽었는지가 경계마다 다르게 표현되는 문제는 남아 있다. 백지 설계의 첫 투자 대상은 이 세 계약과 후보 조사 재생이다. 정적 호스팅이나 단일 런타임 자체를 교체해야 하는 근거는 이번 조사에서 나오지 않았다.

## 고정 범위와 증거

`e4a17715db36dc9db2528dcdc3b3509af013ee09`의 Git archive를 별도 폴더에 풀어 현재 작업 트리의 동시 변경과 격리했다. 스냅숏에 들어 있는 데이터만 읽어 예정된 생산과 브라우저 동작을 검사했다. 공개 Pages·Worker·Actions 상태는 별도 외부 검사로 관측했다. 작업 트리의 검증과 공개 배포를 같은 증거로 합치지 않았다.

| 무엇을 조사했나 | 현재 확인값 | 이 증거의 의미 |
|---|---|---|
| 런타임 모듈 간선 | `src` JS 857개, 고유 리터럴 간선 3,383개, 그중 정적 3,296개. `bootstrap`에서 정적·리터럴 지연 임포트로 연결되는 파일 842개 | 현재 계층 규칙의 직접 의존과 순환을 검사했다. 전역, HTML, 네트워크로 전달되는 경계는 별도 추적 대상 |
| 계층 강제 | 검출된 정적 순환 0, 허가 없는 간선 0, 명시적 예외 14, 오래된 예외 0 | 예외는 UI→AI·저장소·앱으로 이어지는 정확한 쌍이다. 정적 정상은 쓰기 소유권과 화면 동작의 증거가 아니다 |
| 알고리즘 인덱스와 실제 실행 | `src/domain` 390개 모듈을 전부 색인. 통과한 Node 검사에 의해 377개가 적재되고 331개에서 모듈 내부 함수 호출 관측 | 331은 실행 경로의 최소 확인 규모다. 함수별 분기 커버리지, 결과의 수학적 정확성, 시장 예측력을 뜻하지 않는다 |
| 운영 정의 | 워크플로 20개·job 33개, QA manifest 15그룹·225게이트, `public-data` 파일 1,065개 | 모든 워크플로의 트리거와 직접 의존, 등록된 게이트를 색인했다. 모든 job 실행·모든 산출물 의미 확인은 별도의 층이다 |
| 브라우저 등록 표면 | 20/20 활성 주소 진입, 선언이 있는 13개 주소의 selector 일치, 선언 없는 7개 주소 | 7개는 sentinel 미선언이다. 화면 제거 또는 권한 실패를 뜻하지 않는다 |
| 공개 운영 | 12월 1일 23:00 KST 관측에서 Pages v60.84, source `7a9bdfd72`, AI Worker v60.84, 고속 시세 Worker 상태 응답 확인. 외부 스크립트 2개는 종료 성공, 종합 상태는 `DEGRADED` | Pages 배포 run과 SHA의 직접 대조는 통과했다. `actions:read`로 내려받는 CI attestation 원본을 확인할 수 없어 해당 항목은 경고다 |

외부 Pages의 `7a9bdfd72`는 로컬 Git에서 찾을 수 있었고, `e4a17715d`와 `index.html`, `src`, `js`, `scripts`, 워크플로, 아키텍처, Worker의 Git diff는 0이었다. 둘의 공개 자료는 별도 리비전이다. [외부 소스 배포](https://github.com/ysnle/aio-screener/actions/runs/46661613000) · [관련 CI 실행](https://github.com/ysnle/aio-screener/actions/runs/46661181401) · [라이브 운영 근거](../../.cache/greenfield-audit-e4a17715d/.cache/aio-qa/external-pipeline-status.json)

## 브라우저 내부의 레이어와 책임

| 경계 | 현재 흐름과 소유자 | 선택 |
|---|---|---|
| HTML·초기 상호작용 | `index.html`의 인라인 첫 시황, 고전 스크립트, 작은 액션 진입, ESM `bootstrap`이 이어짐. 생산된 `today-verdict`가 먼저 보이고 도메인 모델이 넘겨받음 | 정적 첫 렌더는 사용. 한 날짜·대상·값의 초기와 갱신 시점은 동일한 읽기 모델에서 낸다 |
| 주소·페이지 수명 | `router.js`가 주소·페이지 scope의 취소·정리를 맡고 lazy page가 모듈 초기화 상태를 가짐. 라우트 목록은 `aio-core.js`에서 생성 | 새 앱에서 주소·화면·소유권 선언을 한곳에 둔다. 이주할 공개 별칭은 별도 표에 놓는다 |
| 플랫폼·스토리지 | 시간·HTTP·라우트 해시·수명 어댑터, 로컬/보안 저장 API, UI와 생산 코드가 만나는 시점 주입 | 함수에 시각을 넘기고, 개인 데이터 관측과 브라우저 정책을 런타임 어댑터에서 처리 |
| 수집과 적용 | 공급자 → 계약/정규화 → orchestrator → 명령·reducer → 상태/selector. 일부 가격·history·초기 로드가 여전히 호환 전역을 경유 | 상태가 옮겨갈 때 공급과 계산·표시를 따로 추적. 값 번역만 하는 어댑터는 합칠 후보 |
| 도메인 | 시장·기업·스크리너·기술·포트폴리오가 순수 계산에 가깝다. 허용된 `data/contracts` 경로가 있어 계층을 이름만 보고 강한 완전 분리로 이해하기 어렵다 | 공통 사실과 시점 타입은 UI와 Node가 함께 쓰고 계산과 외부 요청을 갈라 둔다 |
| AI | 별도 패널 지연 로드, 의도·기간·종목 구조, 앱 자료 도구, 요청 검증·본문 게시. 상단 공유 창은 접근 경로, 자동 생성은 생산 차선 | 챗봇을 떼더라도 동일 근거는 읽을 수 있어야 한다. AI가 제공한 숫자 검증과 본문은 같은 사실 ID를 읽는다 |
| 개인 기록·금고 | 포트폴리오에는 브라우저 저장과 백업, 금고와 복구 경계가 있다. 스크리너 한 번의 실행은 IndexedDB로 저장 가능하며 대화 저장은 다른 동의·기록 경계 | 실행 기록·개인 논지·계좌·대화는 추가/이전 단위를 명시. 새 origin 이전으로 인한 저장 공백을 첫 작품에서 시험 |
| 스케줄러·서비스 워커 | 가시성·세션·필요 종목별 갱신, 진행 중 합류, HTTP/산출물 캐시, 서비스 워커의 버전·캐시 정책이 각각 동작 | 취소와 합류, 새로고침 이후에 새 값을 약속하는지, 그리고 캐시 키가 어떤 리비전을 소유하는지 명시 |

[계층 계약](../../architecture/layer-dependencies.json) · [라우터](../../src/app/router.js) · [부팅](../../src/app/bootstrap.js) · [상태 전이 원장](../../_context/STATE-MACHINES.md)

## 발행 경로의 실제 경계

| 차선 | 입력 → 책임 → 결과 | 검증 판단 |
|---|---|---|
| 시장·뉴스 | 일정 또는 Worker dispatch → `refresh-data`: cadence 가드와 생산 job → 시세·history·거시·뉴스·AI 해설·운영 상태 → 자료별 검사와 커밋 → 수렴 job | 외부 검사에서 공개 자료 freshness와 최근 갱신 도착 확인. Stub producer로 실패 폴백·중단 검증 |
| 후보·공시 | `refresh-screener`: core와 extended 별도 job → 심볼/봉·SEC·팩터·검증·후보 기록 → 각각의 발행과 수렴 | 화면에서 현행 후보 조건을 읽고 코드가 집합과 권리를 지키는지 fixture 확인. 실제 승격 상태는 별도 |
| 이벤트 브리프 | 별도 스케줄 또는 디스패치 → 공식 일정·실적과 사건 → `event-briefs.json` → CI/Pages | YAML과 소비 경로 확인. 모든 생산 차선의 실제 공급자 응답을 강제 재현하지는 않았다 |
| 코드 CI와 Pages | preflight → contracts → browser → attest, Pages는 성공한 출처와 실행의 attestation 검증 → 정확한 소스 또는 관문이 허용한 data overlay → 배포 및 공개 확인 | `release-revision`, `qa-pipeline-contract`, 라이브 검증. 다듬어야 할 대상은 코드와 회전 자료가 한 Git 계보를 공유할 때의 중첩 비용 |
| Worker | 성공한 main CI와 정확한 SHA → 각각 프록시와 고속 시세 배포 → health/CORS·실패 시 이전 Worker 버전 | 이번 외부 검사에서 각 Worker의 source identity·health 확인. 배포 실행과 롤백 리허설은 운영 변경 없이 소스·테스트로 확인 |
| QA와 감시 | 변경 범위를 게이트/차선으로 매핑. 정적·모형·브라우저·외부를 분리. 실제 브라우저 watchdog 뒤 fixture 재고정 경로 존재 | 외부 스크립트의 PASS와 그 안의 경고가 동시에 가능. 되돌릴 때는 코드·자료·검증 근거 조합을 복구해야 함 |
| 지식·운영 보조 | knowledge 후보 및 lint, 캘린더 검토, universe/research backtest, 운영 주간 리뷰와 알림, 보안 검사 | 모두 YAML 인덱스에 포함. 문서·교육 의미의 인증, 표본·운영 측정의 결과는 각 산출물의 상태를 따라야 함 |

[시장 갱신](../../.github/workflows/refresh-data.yml) · [후보 갱신](../../.github/workflows/refresh-screener.yml) · [Pages](../../.github/workflows/pages-deploy.yml) · [CI](../../.github/workflows/ci.yml) · [전체 워크플로](06-source-index.md#워크플로-전체)

## 재현된 경계와 확인이 남은 의미

| 분류 | 조건 → 관측 | 설계에 반영 |
|---|---|---|
| 자료 호환 상태 경계 | 현재 팩터와 유니버스 자료에 모델 검증 HTTP 503을 조합하면 자료는 `current`, 집합은 `UNVERIFIABLE`. 유니버스의 스키마 표기를 없애면 집합은 `COHERENT`, `checked=true`, `unjudged=universe`다. 양쪽에서 모델 사용 등급은 계속 `BLOCKED` | 공개 자료의 freshness, 세트 호환 여부, 모델 승격을 각각 타입으로 표현. 필수로 선언한 멤버의 스키마가 불명확할 때는 그 호환을 단언할 수 없다. Optional 멤버 부재는 가격을 보이되 해당 판단만 보류 |
| 알려진 캐시 경합 | 진행 중인 요청에서 새 발행 → 수동 갱신 → 강제 읽기를 겹치면 두 소비자가 이전 값 1을 받고 요청 1회로 끝나는 사례를 재현. 모델에도 `F1` 예외가 기록돼 있다 | 진행 중인 요청은 원래 소비자에게 완료시키고 새로고침 이후 독자는 새 세대의 요청에 붙인다. 선택적으로 같은 응답을 받는 동작은 ‘새 결과 확인’과 구분 |
| 가격 봉의 포맷 절충 | 합성 봉 고가 101·종가 100을 앱 종가 104와 합치면 고가와 종가가 104가 된다. 앱 종가 110 입력은 5% 차이 제한을 넘어 공급자 종가 100을 유지하고 `basis=null` | 완결 OHLC의 계열을 하나로 삼고 별도 확정 종가의 값·시각·출처를 함께 제시. 현행 제한에 걸렸을 때 실제 사용자에게 보이는 영향은 종목별 원천 대조가 필요 |
| 검증의 이중 상태 | `ci-market-lean-validation`은 6개 판정, 516개 표면을 확인하고 성공했다. 그 검사와 산출물 안의 공개 lean 검증 판정은 `FAIL` | 검사 성공, 연구모형의 예측 근거, 화면의 허용 사용을 따로 인수 |
| 기존 검사와 UI 변경의 시간차 | v60.75 이후 공유 기준일을 상단에 두며 동일 기준일의 부제목은 비운다. verify-aio는 홈·차트·금리·심리의 과거 부제목을 기다린다. 테마는 화면에서 ‘근거’가 기본인데 드라이버에는 ‘1주’가 기본이라고 남아 있다 | 표시 위치 대신 사용자가 찾을 수 있는 종가 기준·포커스·자료 유무를 단언. 레이아웃·기본 보기 개편과 검증 레시피를 함께 버전 관리 |
| 선언 없는 브라우저 표면 | `sentiment`, `briefing`, `principles`, `masters`, `atlas`, `guide`, `screener`는 주소 진입이 성공했으나 registry의 주·보조 표면을 선언하지 않았다 | 마이그레이션의 주소 검증은 대상·핵심 근거·대표 동작까지 함께 증명하도록 설계 |

세 경계의 입력과 산출값은 [직접 재현 스크립트](../../.cache/greenfield-audit-e4a17715d/deep-proof/edge-probes.mjs)에서 볼 수 있다. [세트 판정](../../src/data/providers/publication-set.js) · [소비자 상태](../../src/data/providers/screener.js) · [캐시 모델](../../scripts/ci-artifact-cache-model-check.mjs) · [시세 봉](../../src/data/settled-daily-bars.js) · [가격 기준 표시](../../src/domain/market/session/page-close.js) · [시장 판단 검증 상태](../../public-data/model-validation-status.json)

## 현재 시스템에서 재설계할 때의 우선순위

1. **발행 집합과 관측의 계약을 고정한다.** 유니버스 크기뿐 아니라 집합 ID·회계/시장 시각·가용 컷오프·스키마를 명시한다. 유효한 이전 조합은 읽되 섞인 세대와 미판정 상태의 의미를 드러낸다.
2. **후보 화면과 대화가 같은 실행 결과를 공유한다.** 단일 필드 의미와 후보 조건은 이미 상당 부분 같고, 전체 실행 경로와 집합 정렬은 별개다. 사용자 조사는 화면·AI 어느 쪽에서도 동일한 결과 ID로 열어야 한다.
3. **수동 갱신의 의미와 OHLC 관측 범위를 명확히 한다.** 사용자에게 새 값이라고 알려 줄 경계와 같은 차트에서 함께 비교할 수 있는 값을 먼저 확인한다.
4. **증거의 진위를 CI에 보존한다.** 주소 진입, 렌더링, 숫자 검증, 예측 연구, 공개 배포 확인을 각 실패 이유와 함께 남긴다. 새 앱 첫 구현에서 깨진 고정 표본을 통과 처리하는 일은 금한다.
5. **현행의 순수 계산과 아카이브를 시험해서 옮긴다.** 현재 한 실행의 해시·재생과 후속 성과 기록은 이미 있다. 새 제품은 당시 출처·시각과 사용자의 논지, 두 회차 비교를 함께 제공하는지로 평가한다.

## 실행한 검사와 남은 범위

| 관측 수준 | 실행과 결과 | 남은 범위 |
|---|---|---|
| Node 검사 | QA 등록에서 고른 42개를 격리한 코드에서 직접 실행. V8 계측을 붙인 첫 배치는 40개 통과. `producer-dry-run`은 Windows junction 권한으로 중단되어 별도 권한에서 다시 통과. `narrative-lifecycle-model`은 계측 부모 제한 180초를 넘어 중단되어 계측을 뗀 단독 실행에서 통과 | 225개 게이트 전체 실행을 뜻하지 않는다. QA 등록과 실행 칸은 [전체 인덱스](06-source-index.md#qa-등록-게이트-전체)에 있다 |
| 상태 모델 | cache 19,180개 시퀀스(알려진 F1 포함), scheduler 10,920개, 세션 분류 167,444개 경우. history 기본 1,183상태와 별도 레인. narrative 깊이 3으로 2,916회, 별도 시드 540회. AI 원장 깊이 7에서 hard 183,115·target 395,398 상태. 의도적 반례 검출도 통과 | 선택한 모형의 이벤트와 한계 안에서의 실행. 실제 외부 지연, 권한·비용 변경과 무한 길이 증명은 이 결과에 포함되지 않는다 |
| 생산자 모의 실행 | 네트워크를 대체한 시장·스크리너·확장 세 차선의 `main` 실행과 자료 계약 통과 | 실제 원천의 결측 분포·응답 지연·재배포 권리의 독립 인증 |
| 독립 합성 검산 | 캐시·발행 세트·봉의 경계를 별도 입력으로 재현. RRG·역DCF·낙폭/상관·시나리오 기저율·스크리너 실행을 별도 기대값으로 검산 | 전체 분기와 전 종목에 대한 공식 원전 검산은 별도다. [합성 입력과 기대값](07-algorithms.md#독립-합성-표본) |
| 브라우저 기본 레시피 | `registry` 20/20 진입. `drive all`은 1440×1000·390×844·820×1180 각각 7/12 완료. 각 기기의 다섯 실패는 과거 기준일 부제목 또는 섹터 기본 보기 기대에서 멈춤 | 원본 레시피 수정은 이 문서 감사 범위 밖이다 |
| 브라우저 후속 관측 | 현재 기준일과 섹터 표시를 읽도록 검증 위치를 바꾼 별도 드라이버로 다섯 여정 전부를 세 폭에서 재실행. 15/15 여정의 기록된 조작 완료. 차트의 대표 종목 전환에서 세 폭 모두 `ResizeObserver` 알림 1건씩 기록 | 동일 Chromium의 뷰포트 변화다. 실제 Safari/iPad 터치·낭독·활성 AI 유료 답변 및 장시간 부하의 레이아웃 영향은 별도다 |
| 공개 운영 | `node scripts/qa-runner.mjs external --no-cache`에서 2개 게이트 통과. 공개 Pages 버전과 Worker·시세 상태를 직접 관측했고, CI 원본 증명서 읽기 권한 부족으로 종합 상태 `DEGRADED` | CI attestation 원본 검증, 외부 원자료 수치·제공자 권리, 전체 화면 도착과 조작·실제 유료 AI의 종단 검증 |
| 공유 작업 트리 문서 QA | 이번 문서의 영향 범위 검사 15개 통과, 캐시 3개, `generated-state` 1개 실패. 재실행에서 현재 CI 스크립트 수 220과 사용자 작업 중 생성 문서 219의 차이를 재현 | 현재 진행 중인 공유 작업의 생성 파일을 덮어쓰지 않았다. 핸드오프의 모듈·워크플로·게이트 행 수와 링크는 별도로 직접 검증했다 |

[개별 Node 실행 기록](../../.cache/greenfield-audit-e4a17715d/deep-proof/gates.json) · [단독 재실행](../../.cache/greenfield-audit-e4a17715d/deep-proof/rechecks.json) · [라우트 레지스트리 검사](../../.cache/greenfield-audit-e4a17715d/_artifacts/verify-aio/greenfield-system-e4a17715d/registry.json) · [기본 브라우저 결과](../../.cache/greenfield-audit-e4a17715d/_artifacts/verify-aio/greenfield-system-e4a17715d/summary-desktop.json) · [별도 검증 드라이버](../../.cache/greenfield-audit-e4a17715d/deep-proof/browser-recheck.mjs) · [별도 휴대폰 검증](../../.cache/greenfield-audit-e4a17715d/deep-proof/browser-rechecks-phone.json) · [별도 태블릿 검증](../../.cache/greenfield-audit-e4a17715d/deep-proof/browser-rechecks-tablet.json) · [공개 운영 검사](../../.cache/greenfield-audit-e4a17715d/.cache/aio-qa/runs/2026-12-01T14-00-32-847Z-4072-rycve7.json)

재현 명령은 격리 사본의 루트를 기준으로 한다. Node 검사 스크립트와 인자는 실행 기록에 남겼다. 브라우저 재검증은 로컬 포트 8799에서 수행하며, 기록은 해당 검증의 스크린샷과 단계별 로그를 포함한다. 환경 밖에서 읽을 때는 `.cache/greenfield-audit-e4a17715d`의 자료를 별도 보존하거나 같은 커밋에서 다시 생성한다.

```text
git archive --format=tar --output=<audit-dir>/source.tar e4a17715d
node deep-proof/edge-probes.mjs
node deep-proof/inventory.mjs
node .claude/skills/verify-aio/scripts/verify-aio.mjs registry --port 8798 --run greenfield-system-e4a17715d
node .claude/skills/verify-aio/scripts/verify-aio.mjs drive all --viewport desktop --port 8798 --run greenfield-system-e4a17715d
node deep-proof/browser-recheck.mjs phone
node scripts/qa-runner.mjs external --no-cache
```

이 업데이트는 고정 커밋의 읽기 전용 감사와 인수 문서 작성이다. 제품 코드·검사·배포 설정을 수정하지 않았다. 다시 구축하기로 하면 앞 절의 관측 집합·캐시 세대·실행 재생을 첫 인수 조건으로 삼는다.
