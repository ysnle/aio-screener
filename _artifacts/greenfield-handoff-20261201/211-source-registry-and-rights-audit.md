# 211 원천 등록부·이용권·공개 발행 감사

2026-12-05에 원천 등록부의 22개 분류를 재계산하고 수집 증거, 데이터 발행, 브라우저 수신, 시장 판정까지 따라갔다. 관측 성공과 공개·판정 자격이 분리되어 기록되지만, 하이일드 옵션조정 스프레드(HY OAS)는 등록부에서 권리 검토 대기·승격 불가인 상태로 원자료와 이력이 공개됐고 시장 상태의 신용 판정에도 쓰였다. 원자료 한 곳에서 제거해도 이력의 같은 값이 판정에 다시 들어갔다. 공포·탐욕 지수는 동일한 권리 상태에서 공개됐으며, 입력을 1과 99로 바꾼 두 실행에서 참고값만 바뀌었다. [재현 결과](213-source-rights-replay-results.json) · [공개 화면 관측](215-source-rights-browser-results.json)

## 검증 기준과 분모

| 증거 | 기준 | 범위 |
|---|---|---|
| 고정 소스 | `8ea50e45e7fc7920e2c064e3e18199c354e07702`, v60.85 | 등록부, 발행 생산자, 공용 계약·저장소, 브라우저 데이터 로더, 시장 판정. 검토한 경로는 아래 Git 자료판까지 소스 차이 없음. |
| 고정 자료판 | GitHub `main` `f84e4a5423f38f534f2ffc7afc937d1b97433071`, 비교 시계 `2026-12-05 15:26:04 KST` | 등록부 22개와 origin 선언 42개, 일일 발행 판정 22개, 시세 21행, ICE 계열 5개 및 저장 관측 3,929행. 지문 대상 파일은 재현 JSON에 있다. |
| 공개 Chromium | Pages v60.85 `cdfda6973f985438e0ea8a45a7c8d61ecf287380`, 배포 실행 `47488737411`, 15:24:34 KST 배포 | 1440×950과 390×844에서 `#sentiment`, `#signal`, `#macro` 총 여섯 관측. 다섯 공개 파일 HTTP 200과 SHA-256이 고정 Git 자료판과 일치했다. |

[고정 코드와 자료판의 Git 비교](https://github.com/ysnle/aio-screener/compare/8ea50e45e7fc7920e2c064e3e18199c354e07702...f84e4a5423f38f534f2ffc7afc937d1b97433071) · [Pages 배포 실행](https://github.com/ysnle/aio-screener/actions/runs/47488737411)

## 원장과 실제 변경 이력

| 이전 결정과 수정 | 최신 자료판에서 확인한 경계 |
|---|---|
| v52.86의 R327·P701은 AI 공급자 권한, 재배포, 보존을 명시 승인으로 다루었다. v53.2 P715는 공유 전환에서 `data.json`의 종목 원시 호가와 스크리너 원시 가격을 빼고 텔레그램 발행 범위를 줄였다. [원칙](../../_context/RULES.md#L1855) · [공유 전환 diff](https://github.com/ysnle/aio-screener/commit/5355723ec49261d7fa903b6072996a5b8bb04acf) | 이 파일의 현행 감사 분모는 별도 `market-snapshot.json`에 발행된 시장 지표·티어 시세 21행이다. 현행 행에서 출처별 승인 연결의 공백을 재현했다. |
| v55.22 P1144는 CPI/PCE와 고용·임금의 `rights`에 들어간 관측 상태를 고쳐 `REVIEW_REQUIRED`로 복귀시켰다. v56 P1152와 R503/R627은 빠른 데이터 공급의 게시·소비·승격, 참조·최신성·권리를 각각 증명하도록 했다. [P1144 diff](https://github.com/ysnle/aio-screener/commit/70e7a6bba376ccbdf3df0c53d45a69e47f4addf6) · [P1152 원장](../../_context/BUG-POSTMORTEM.md#L3427) | 현재 집계에서 두 분류 모두 `REVIEW_REQUIRED`, 고용·임금은 관측 `MATCH`다. 생산자의 두 상태는 구분되지만 소비 경로가 그 권리 상태를 수신·강제하는지는 별도로 검증해야 한다. HY OAS에서 실제 차이를 확인했다. |
| 2026-10-17의 native 로더 도입은 `data.json`과 조정 자료의 발행판 비교와 신선도 측정을 기존 전역 코드에서 옮겼다. v60.46은 화면에서 소비되지 않고 재배포 권리가 미확정인 VKOSPI의 브라우저 경로와 데이터 시드를 삭제했다. [로더 이전 diff](https://github.com/ysnle/aio-screener/commit/5ee89d59b40f6982bd4def275d85a0787d91ad80) · [VKOSPI 제거 diff](https://github.com/ysnle/aio-screener/commit/0eb13d3f5b1dd4a28252f741bb3fea876e332a6b) | 조정 자료판 일치·불일치·미수신은 재현에서 세 상태로 갈렸다. 한국 매크로/VKOSPI/수급은 차단이다. `QA-VKOSPI-RETIRED-01`의 `verify_by`는 현재 트리에 없는 `ci-runtime-contract-check.mjs`를 가리킨다. 현행 `ci-static-data-contract-check.mjs`에는 별도의 화면·수급 부재 검사가 있다. [QA 원장](../../_context/QA-CHECKLIST.md#L413) · [현행 정적 검사](../../scripts/ci-static-data-contract-check.mjs#L140) |

이 부분의 과거 소스 비교는 얕은 로컬 Git의 경계를 넘어 공개 GitHub의 원 커밋과 관련 diff를 다시 조회했다.

## 등록과 조정 계산

| 범위 | 직접 확인한 결과 |
|---|---|
| 원천 등록부 | 22개 분류에 origin 42개 선언, 일일 검증 연결 22/22. origin 수는 분류별 선언 수다. 같은 공급자가 여러 분류에 들어간다. 원천·장애 목록에서 중요 데이터 공백 8개가 별도로 집계됐고, 그중 P0 차단 2개와 부분 충족 1개를 확인했다. |
| 일일 조정 상태 | 고정 자료판의 22개 판정을 같은 생산자 함수에서 재계산했다. 22개 모두 공개 결과와 일치했다. `PARTIAL` 14, `MATCH` 4, `BLOCKED` 4이며 권리는 `REVIEW_REQUIRED` 17, `OPERATOR_REQUIRED` 5, 승격 가능 0이다. |
| 관측 일치 네 분류 | 변동성, 공포·탐욕, 미 국채 수익률 곡선, 고용·임금은 `MATCH`와 `REVIEW_REQUIRED`가 함께 기록됐다. 운영자 조치가 필요한 네 분류는 풋콜·NAAIM·Investors Intelligence·한국 매크로/VKOSPI/수급이다. |
| 시세 | `market-quotes`는 Tier 0 16행과 Tier 1 5행이 수신됐고 독립 원천 대조에서 탈락해 `PARTIAL`이다. 시세 21행 모두 `T3_PUBLIC_DELAYED`, `rightsId`는 전부 빠져 있다. 사용 표기 17개는 `current-with-session-and-delay-gate`, 4개는 참고다. 공용 `normalizeAllowedUse`는 앞의 표기를 `decision`으로 변환한다. 실제 17개 시세의 모든 소비 결정을 확인하려면 각 소비 경로를 추가로 추적해야 한다. |
| 운영 상태 | Yahoo, FRED, SEC 선언은 모두 `REVIEW_REQUIRED`다. 각각 `reference`, `official-series`, `filing-evidence`라는 이용 설명이 있다. 발행된 운영 스키마와 시장 스냅숏 스키마는 이 자료판에서 유효했다. |

`build-reconciliation-status`는 관측·대조와 권리 판단을 함께 기록하고 권리 검토 대기는 승격을 허용하지 않는다. `build-operations-status`는 공급자 상태를 운영 정보로 발행한다. `build-market-snapshot`은 시세 수신 범위와 관측시각을 스냅숏에 담는다. 이 생산 경계에서 공개할 개별 시세의 권리 ID가 필수 필드가 아니며, 실제 21행 모두 누락한 스냅숏도 스키마를 통과했다. 그러므로 수신 봉합, 같은 발행판임을 보여주는 Tier 0 운영 표기, 권리 승격은 세 가지 별도 결론으로 읽어야 한다. [원천 등록부](../../src/data/contracts/source-registry.js) · [조정 상태 생산자](../../scripts/build-reconciliation-status.mjs) · [운영 상태 생산자](../../scripts/build-operations-status.mjs) · [스냅숏 생산자](../../scripts/build-market-snapshot.mjs) · [시세 계약](../../src/data/contracts/market-snapshot.js)

## HY OAS가 참조에서 판정 입력으로 들어가는 경로

`data.json`의 `macro.hyOAS`는 2026-12-03 관측 3.48%를 담는다. 공개 `macro-history.json`에 HY·IG·BB·B·CCC 다섯 ICE 계열의 관측이 각각 786, 785, 786, 786, 786개 있고, 전체 범위는 2023-12-05부터 2026-12-03까지다. 다섯 계열에는 `rightsId`나 `allowedUse`가 없다. 조정 레코드 `hy-oas`는 점검 세 건 중 두 건 통과, 독립 대조 실패, `PARTIAL / REVIEW_REQUIRED / promotable=false`다. [조정 상태와 계열 증거](213-source-rights-replay-results.json)

`readReconciliationState`는 조정 자료를 `data.meta.marketSnapshotRevision`과 비교한다. 같은 판이면 22개가 `ready`, 다른 판이면 `stale`였다. 조정 요청에 503을 주면 해당 상태는 `unavailable`이지만 `fetchServerData`는 `data.json`을 수용해 `hyOAS=3.48`을 돌려줬다. 이 실시각의 발행 주기 상태는 발행 완료와 Tier 0 16/16이었고, 785분이 지나 신선도 기준에서 제외됐다. 권리 승격 미충족과 주기 신선도 미충족은 독립적으로 확인했다. [브라우저 데이터 경계](../../src/data/server-data.js) · [상태 고지](../../src/data/pipeline-notices.js)

`regimeMarketInput`은 수치와 날짜로 판정 입력을 구성한다. `alignMarketInputs`는 거래일 컷오프를 정하고, `hyObservation`이 그 시점의 스프레드를 선택한다. `creditState`는 수준과 추세 및 저신용 등급 확대를 사용한다. 2026-12-03 고정 실행에서 348bp, 5거래일 −29bp, 20거래일 +16bp였고 `CCC 등급 확대로 양호 제한`과 신용 `중립`이 나왔다. 시장 상태의 여섯 축은 양호 1·중립 2·부담 3·자료 없음 0이었다. [시장 입력](../../src/domain/market/interpretation/inputs.js) · [마감 시점 정렬](../../src/domain/briefing/market-read.js) · [신용 관측과 상태](../../src/domain/market/credit/credit-read.js)

| 반례 | 결과 |
|---|---|
| 현재 스냅숏의 HY 값·변화·날짜만 제거 | 이력에서 같은 값을 다시 선택했다. 신용 중립과 전체 여섯 축의 집계가 같았다. |
| 현재 스냅숏과 이력의 ICE 다섯 계열을 함께 제거 | 신용은 `unknown`, 기준 미수신으로 바뀌었다. 중립 2→1, 자료 없음 0→1이었다. 요약은 부담 우세를 유지했다. |
| `DENIED`와 `allowedUse: none`을 현재 매크로 객체에 합성 주입 | 그대로 신용 중립과 348bp. 입력 함수의 권리 필드 전파와 확인이 빠져 있음을 재현한 합성 실험이다. |
| 공포·탐욕 스냅숏과 과거 `fg`를 각각 1·99로 바꿈 | 근거 안의 ‘참고’ 값은 1과 99로 바뀌었다. 신용·전체 집계는 두 실험 모두 같았다. |

공개 화면의 두 폭에서 시장 상태는 `신용 / 중립 / 하이일드 스프레드 348bp`를 보였고, 심리 화면은 `공포·탐욕 지수 42 공포`를 보였다. 매크로 화면의 휴대전화 폭에는 348bp가 있었다. 데스크톱에서 접힌 출처 고지와 개별 외부 링크는 이 관측에서 열지 않았다. 세 경로 모두 페이지 오류와 가로 넘침이 관측되지 않았다. [실제 화면 텍스트와 지문](215-source-rights-browser-results.json)

## 공통 이용 자격과 철회

공용 `evaluateEvidence`에 출처 등급·신선도·필드를 모두 통과하는 합성 관측을 주고 권리 ID만 바꿨다. `REVIEW_REQUIRED`, `UNKNOWN`, `DENIED`, `BLOCKED`, `REVOKED`, 빈 문자열은 판정이 거부됐다. `VERIFIED`와 함께 `OPERATOR_REQUIRED`, `UNAVAILABLE`, `PUBLIC_REFERENCE`, 가짜 미등록 ID도 통과했다. 상태 코드와 승인 식별자가 모두 문자열이며, 일부 거부 토큰 외에는 승인 등록부 조회가 없었다. 이 합성 시험의 통과를 실제 발행 또는 실제 의사결정에 그대로 확대할 수 있는지는 소비자별로 봐야 한다. 참고 표시에서는 합성 `DENIED`, `BLOCKED`, `REVIEW_REQUIRED`, `UNAVAILABLE`, 빈 ID 모두 표시 자격이 생겼다. 브라우저 내부에서 참고로 읽는 권한과 공개 발행을 허가하는 권리는 별도 계약으로 모델링해야 한다. `degradeAllowedUseOnStatus`는 지연·실패·보관본·결측·차단에서 판정 자격을 참고용으로 줄이고 기존 자격을 보존했다. [공용 근거 계약](../../src/data/contracts/evidence.js) · [권리 반례 전체](213-source-rights-replay-results.json)

근거 저장소는 시간 비교 후보에 `rightsEffectiveAt`를 넣어 두었다. 동일한 관측과 수집 시각에 두 번째 권리를 `REVOKED`로 올리고 권리 적용 시각만 진행시키자 `createEvidence`가 그 필드를 보존하지 않아 이전 `VERIFIED`가 남았다. 수집 시각도 진행시킨 경우에는 철회가 반영됐다. 권리 변경은 동일 관측을 다시 수집하지 않아도 적용될 수 있으므로 사용 권한의 유효 구간과 관측의 세대를 독립적으로 저장해야 한다. [저장소 경합 순서](../../src/data/evidence-store.js) · [같은 관측의 철회 재현](213-source-rights-replay-results.json)

## 공급자 공개 조건과 확인 범위

| 원천 | 원문에서 확인한 범위 | 이 앱에서 남은 증거 |
|---|---|---|
| FRED를 통한 ICE BofA HY OAS | FRED 계열 상단의 ICE 공지는 재현에 사전 서면 허락을 요구하고 내부 이용 조건을 둔다. 해당 페이지는 2026년 4월부터 3년 범위 제공을 안내한다. [FRED 계열과 ICE 공지](https://fred.stlouisfed.org/series/BAMLH0A0HYM2) | 공개 5계열·3,929관측과 신용 판정을 확인했다. 해당 공개 및 가공을 허용하는 승인 문서나 승인 식별자를 검토한 저장소와 공개 자료에서 찾지 못했다. 운영자 보유 증빙은 미확인이다. |
| Cboe 일일 옵션 통계 | 일일 페이지는 이용 조건으로 연결된다. 일반 조건은 사전 동의와 적용되는 공정 이용 예외를 설명한다. 상품·계약별 범위는 별도 확인한다. [일일 통계](https://www.cboe.com/markets/us/options/market-statistics/daily) · [Cboe 조건](https://www.cboe.com/terms/) | 풋콜은 `BLOCKED / OPERATOR_REQUIRED`로 집계됐다. 이 경로의 원시 데이터 획득·저장 범위 및 사용자 화면의 모든 예외는 열린 상태다. |
| NAAIM | 공개 페이지는 석 달 지연과 상업적 이용의 명시적 동의를 안내한다. [NAAIM 원천](https://naaim.org/programs/naaim-exposure-index/) | 분류는 `BLOCKED / OPERATOR_REQUIRED`다. 허용 범위와 현재 시트·계열별 재배포 증빙을 대조할 필요가 있다. |
| Yahoo | 공식 API 조건은 그 계약에서 지정된 API 및 허락의 범위를 설명한다. [Yahoo API 이용 조건](https://legal.yahoo.com/us/en/yahoo/terms/product-atos/apitnc/index.html) | 현재 앱이 쓰는 차트 응답 경로에 적용되는 계약과 재배포 범위, 개별 ETF·변동성 지수 등 공급자별 추가 권리를 확인해야 한다. 공개 Tier 0·1 시세 수신과 현재 권리 검토 대기를 관측했다. |

저장소와 공개 바이트에서 확인할 수 있는 권리 상태만 기록했다. 운영자의 비공개 계약과 공급자 영수증을 받아야 실제 부여 범위를 확정할 수 있다.

## 백지 설계에서 바꿀 결정과 인수 순서

| 순서 | 구현 결정 | 완료를 판정할 사례 |
|---|---|---|
| 1 | 판정 입력의 자격과 외부 공개 허가를 분리한다. 공급자·상품·계열·필드에 정규 ID를 붙이고, 허가 기록에는 목적별 범위(`collect`, `retain`, `publishRaw`, `publishDerived`, `displayPublic`, `decision`, `externalAI`), 시작·종료와 철회, 공개 가능한 근거 버전을 둔다. 약정 원문 및 비밀은 운영자가 접근하는 위치에 둔다. | `VERIFIED`라는 문자열, 임의 ID, 필드 없는 승인, 지나간 허가를 같은 입력에서 모두 거부한다. 출처 등급·최신성·자격은 각 실패 사유를 남긴다. 적법한 승격 ID와 동일한 원천 자료는 허용 범위 안에서 통과한다. |
| 2 | 수집 직후 원천 조건에 따라 원자료를 보관하거나 허용된 영수증만 남긴다. 공개 전에 값과 계보, 권리 버전, 관측·수집·효력 시각을 결합하고 공개 발행 목록을 만든다. 변환의 출력에는 입력 모두가 허용하는 범위만 전달한다. 공개 근거가 없다면 값 없이 자료 미제공 상태와 승인된 대체 입력을 보낸다. | 공개 `data`, 스냅숏, 이력·샤드·캐시, 도구 응답, AI 요청과 일반 다운로드를 같은 자료판에서 조사한다. 권리 미기재·차단·만료·부분 허가의 원시 값이나 금지된 도출값은 어떤 경로에도 남지 않아야 한다. 동일 날짜의 승인된 대체 자료는 다른 원천임을 화면에서 확인한다. |
| 3 | 소비자는 발행된 허가 범위와 관측의 날짜·세션을 입력으로 명시한다. HTML과 판단은 각각 목적에 맞는 값만 받으며, 점수나 판단에 필수 입력이 없으면 결측과 사유를 표시한다. `last-known-good`와 브라우저 저장의 폴백에도 현재 유효한 목적 범위를 다시 검사한다. | HY 스냅숏만 제외, 이력만 제외, 조정 자료 실패·불일치, 일반 캐시·서비스워커 응답, 1·99 공포탐욕 참고를 행렬로 재생한다. 승인 정보가 없는 경로에서 판단값 복귀가 없고, 참고값은 표시 가능할 때만 나타나며 집계를 바꾸지 않는다. |
| 4 | 관측과 권리의 변경 기록을 독립 발행한다. 권리 이벤트는 동일 관측을 다시 받지 않아도 해당 파생 자료를 무효화한다. 같은 발행 ID로 스냅숏·이력·권리 목록을 확인하고, 전환·철회 때 정적 저장소, 서비스워커, 미리 생성한 발행본·AI 근거를 함께 검증한다. | 시각 세 가지의 도착 순서를 바꿔 재생한다. 동일 관측에서 철회가 승리하고, 더 늦게 내려온 오래된 허가가 복구를 일으키지 않아야 한다. 신규 사용자와 이미 열린 두 탭이 다음 유효 발행에서 같은 unavailable 상태를 본다. 기존 공개 복제본의 실제 회수 한계는 운영 기록에 명시한다. |

첫 구현은 `HY OAS → 원자료/이력 → 신용 판정` 한 세로 경로로 한다. 이어 `공포·탐욕 → 공개 참고`, `시세 → 차트·스크리너·발행`을 연결한 뒤 전체 22분류와 AI로 넓힌다. 원천 권한이 불명확할 때도 공개 열을 채우려는 폴백은 가장 먼저 테스트한다. 현행의 관측·조정 등록과 같은 자료판 식별은 재사용할 가치가 있다. 승인 조회와 사용 위치를 그 경계에 추가하면 운영상의 진단을 보존하면서 사용자에게 적용되는 계약을 강제할 수 있다.

## 재현과 남은 범위

- Node 재현은 고정 코드 디렉터리, 자료판 SHA, 출력 파일 경로를 차례로 받는다. Chromium 재현은 공개 Pages의 세 경로, 두 화면 폭, 공개 파일 지문과 배포 증명을 기록한다. 두 재현은 운영 코드를 수정하지 않는다. [Node 실행기](212-source-rights-replay.mjs) · [Node 결과](213-source-rights-replay-results.json) · [Chromium 실행기](214-source-rights-browser.mjs) · [Chromium 결과](215-source-rights-browser-results.json)
- 원천 등록부, 조정 스키마, native 판정 근거, 산출물 의미 및 정적 데이터 계약 22/22를 직접 실행해 통과했다. 공유 작업 트리의 영향 QA는 15 실행 통과, 3 캐시 성공, 2 실패였다. 실패 재실행에서도 생성 상태와 `metric-consistency`가 실패했다. 후자는 현행 문구의 3.40 → 3.48%p에서 8bp를 산출하는지 확인하는 검사로, 자료와 화면 문구의 산술은 +8bp와 일치했다. [영향 실행 보고서](../../.cache/aio-qa/runs/2026-12-05T06-44-49-658Z-27780-m5fxpf.json) · [실패 재실행](../../.cache/aio-qa/runs/2026-12-05T06-47-57-858Z-5372-bwkjcm.json)
- `external --no-cache`는 공개 불변식을 통과했고 발행 신선도 및 AI 제공자 확인은 시장 자료 798분·텔레그램 797분 경과와 공급자 HTTP 429로 실패했다. [외부 실행 보고서](../../.cache/aio-qa/runs/2026-12-05T06-38-34-267Z-26048-mnfe4l.json)
- 남은 전수 범위는 42개 origin마다 상품별 약관과 권리 영수증, 모든 공개 자산의 필드별 계보, 21개 시세의 소비자별 실제 사용, 백업·광역 배포·캐시 만료 이후의 철회, 각 화면과 보조기술에서 실제 출처 열기다. ICE 3,929행은 계열 수·시점·공개 여부를 집계했고 원문 제공 이력의 행별 수치 일치 판정이 남았다.
