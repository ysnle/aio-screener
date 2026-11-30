# ADR-0007: 제품 정체성, 신뢰 평면, 시장 해석 파이프라인

- 상태: 채택 (2026-10-09 제품·아키텍처 헌장의 결정을 2026-11-30 이 기록으로 옮김. 헌장 전문은 Git 이력의 `_context/AIO-CURRENT-PRODUCT-ARCHITECTURE-CHARTER.md`)
- 기계 계약: `architecture/product-charter.json` (게이트 `scripts/ci-product-charter-contract-check.mjs`)
- 화면과 독자: `_context/PRODUCT.md`. 런타임 구조: ADR-0003~0006, `architecture/target-architecture.md`.

## 제품 정체성

AIO는 직접 판단하려는 개인 투자자를 위한 증거 기반 관찰·선별·의사결정 보조 도구다. 주문 실행기, 개인에게 내리는 매매 지시, 라이선스 실시간 단말, 범용 챗봇이 아니다. 실행 능력은 없다(`executionCapability: NONE`).

연구 흐름은 하나다: 시장 상태 관찰 → 기회·위험 선별 → 근거 비교 → 불확실성 설명 → 논지 기록 → 복기.

## 유지·재정의·폐기

| 처음 전제 | 결정 | 뜻 |
|---|---|---|
| 모든 것을 한 곳에 | 재정의 | 기능을 다 넣는 것이 아니라 한 연구 흐름에 필요한 증거를 잇는다 |
| 실시간 | 재정의 | 지연·권리·관측 시점이 측정된 원천만 실시간이라 부른다. 나머지는 지연 관측 또는 참고다 |
| 무료 공개 데이터 | 유지, 제한 | 출처 권리가 허용하지 않으면 판단용으로 올리지 않는다 |
| 단일 정적 파일 | 폐기 | 초기 배포 전술이었고 영구 원칙이 아니다 |
| 모든 것 자동화 | 재정의 | 판정 가능한 반복 작업만 자동화하고 권리·수동 접근성 평가·운영 승인은 사람에게 남긴다 |
| 실패하면 닫힌다 | 유지, 강화 | 없음은 0이 아니다. 오래되거나 참고인 자료는 판단으로 올리지 않는다. 불완전한 배포·측정 증거로 인증하지 않는다 |
| 개인 금고 | 보류 | 암호화·키 수명·복구 경계가 증명되기 전에는 금고라 부르지 않고 켜지 않는다 |

## 신뢰 평면

공개 셸, 오래 가는 현재 데이터, 빠른 시세 참고, 연구 자료, 개인 저장소, AI 합성, 운영 증거는 서로 다른 평면이다. 평면마다 소유자·허용 데이터·금지 데이터·승격 조건이 있고(`product-charter.json` `trustPlanes`), 한 평면의 통과가 다른 평면을 인증하지 않는다. 자료의 `allowedUse`는 출처 권리·신선도·명시 상한 가운데 가장 좁은 값이다.

## 시장 해석 파이프라인 (2026-10-19)

시장을 설명하는 모든 면(오늘, 시장 상태, 심리, 시장 폭, 매크로, 테마, 브리핑, AI, 서버 해석, `scenario-state.json`)은 한 번 만든 해석을 읽는다.

```text
입력 어댑터 (브라우저 src/data/selectors/interpretation.js · 생산자 scripts/lib/market-interpretation-inputs.mjs)
  → src/domain/market/interpretation/market-interpretation.js
     regime → marketRead → macroRead → crossroads → scenarios → groups → outlook → playbook → guide
  → 화면 · AI 문맥 · 서버 해석 · 상태 기록
```

- 단계 함수는 파이프라인 모듈 안에서만 부른다. 예외는 선언하고 이유를 쓴다(`scripts/ci-interpretation-boundary-check.mjs`).
- 여러 엔진이 함께 쓰는 개념은 한 모듈만 소유한다(축 이름·상태어는 `src/domain/shared/market-vocabulary.js`). 헌장이 적었던 `interpretation/concepts.js`는 지금 코드에 없다.
- 새 신호는 같은 입력을 받는 순수 함수로 만들고 파이프라인에 이름 있는 단계로 더한다.

## 완료의 정의

파일이 나뉘었다, 게이트가 통과했다, 새 어댑터가 생겼다는 완료가 아니다. 결정과 구현이 일치하고, 옛 쓰기 경로가 지워졌고, 현재 리비전에 묶인 브라우저·운영 증거가 있고, 배포와 원천 권리가 따로 확인됐을 때만 그 경계를 완료로 본다.
