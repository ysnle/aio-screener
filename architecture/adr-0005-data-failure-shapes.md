# ADR-0005: data 공개 함수의 실패 모양

- 상태: 채택 (2026-11-29, architecture/architecture-entropy.md D5)
- 선행 문서: `adr-0003`(계층별 단일 소유자), `adr-0004`(계층 의존 계약)

## 결정

`src/data`의 공개 함수는 함수의 종류에 따라 다음 네 모양 중 하나로만 실패를 알린다. 호출자가 실패를 이유별로 나눠 다뤄야 하면 1, 값이 있거나 없거나만 보면 2를 쓴다.

1. **결과 객체**: `{ ok: false, reason, ...맥락 }` — 요청·저장·검증처럼 호출자가 실패 이유를 화면이나 로그에 옮기는 함수. 이유 필드 이름은 `reason`(가장 많이 쓰임: 포트폴리오 저장소·백업·원장·현금, `server-data` `fetchServerData`, `shared-reading-request` `readingRoute`). 네트워크 끊김·읽을 수 없는 본문도 같은 객체이고, 던지지 않는다.
2. **`null`**: "없음"과 "실패"를 호출자가 똑같이 다루는 읽기(`serverInvestigation`, `serverScreenReading`, `fetchEarningsCalendarSnapshot`, `normalize*`·`selectors/*`의 계산 불가). 실패 이유는 로그로만 남긴다.
3. **던짐**: 계층 안쪽의 원시 로더(`artifact-cache` `loadJsonArtifact`, `orchestrators/*` 의존성 검사). 공개 경계(`loadKeyed`, `refreshSharedArtifact`, `loadUsListings`)가 받아 1·2·대체값으로 바꾼다. 화면·AI 코드가 직접 받는 함수는 던지지 않는다.
4. **상태 레코드**: 한 대상의 수명이 있는 읽기는 `status` 필드로 결과를 실어 보낸다(`on-demand-symbol` `{ status: 'unavailable', reason }`, 스크리너·포트폴리오 슬라이스의 `status`). 호출자가 `status`로 분기하므로 1로 바꾸지 않는다.

## 그대로 둔 예외 (호출자가 분기함)

- `platform/http.js` `requestJson`과 그 흉내(`on-demand-symbol` 내부 httpClient): `{ ok, status, data, error: 'HTTP_*' }` — 수십 곳이 `error` 코드를 읽는다.
- `market-snapshot-loader` `{ ok: false, source, snapshot, error }`와 그것을 감싼 새로고침 작업 결과 `{ ok, updated, status, error }`(`quote-demand`, `_aioReloadMarketSnapshot`): 스케줄러가 `error` 문자열을 읽는다.
- `shared-reading-request` `requestSharedReading` `{ text: null, reason, usage, status }`: 성공도 같은 모양이고 호출자는 `reason`만 읽는다. 호출자가 끊으면 `reason: 'aborted'`이고 요청은 나가지 않는다.
- `feedback` `readFeedback` `{ ok: false, status }`: 호출자가 HTTP 404를 따로 말한다.

## 이번에 합친 것

- `fetchServerData`는 HTTP 실패에 `{ ok: false, reason }`, 연결 실패·본문 해석 실패에 던짐이었다. 유일한 호출자(`server-data-loader.js`)는 둘 다 `_aioServerDataFailed(reason)`로 같게 다뤘으므로, 모두 `{ ok: false, reason }`로 통일했다(`empty`는 형식이 틀린 payload에만 남는다).

새 공개 함수는 이 네 모양 중 하나를 고르고, 다섯 번째 모양을 만들지 않는다.
