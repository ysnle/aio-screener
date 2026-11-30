# ADR-0004: 계층 의존 계약과 순환 금지

- 상태: 채택·구현 (2026-11-29, 브랜치 `arch-entropy-20261129`)
- 선행: `adr-0003-layered-ownership.md` §2 의존 규칙. 그 규칙은 문장과 정규식 한 줄(`/ui/` 임포트 금지)로만 지켜지고 있었다.
- 계약: `architecture/layer-dependencies.json`, 검사: `scripts/ci-architecture-contract-check.mjs`(그래프는 `scripts/lib/src-import-graph.mjs`).

## 측정 (2026-11-29, v60.72)

`src/` 814파일의 실제 임포트 그래프에서 계층 사이 엣지를 셌다.

| 어긋남 | 수 | 처리 |
|---|---:|---|
| 정적 순환 | 3 | 모두 제거 |
| domain → data (계약 밖) | 3 | 모두 제거 |
| data → ai | 1 | 제거 |
| ui → app | 39 | 37 제거, 2 예외 |
| ui → ai, ui → storage | 12 | 예외 12 (AI 화면 조각 6파일) |

## 결정

1. **계층 표가 정본이다.** 계층마다 자기 밖에서 임포트해도 되는 곳을 `layer-dependencies.json`에 적고, 검사는 정규식이 아니라 실제 그래프(정적·동적 임포트)를 읽는다.
2. **domain은 `src/data/contracts`만 읽는다.** contracts는 발행 아티팩트의 순수한 모양(행 읽기, 신선도 표)이고 fetch·저장소를 쓰지 않는다. domain 35파일이 `readRowNumber`를 그곳에서 읽는 것은 기존 `rawRowRead` 래칫이 유도한 방식이다. contracts를 domain 아래로 옮기는 안은 버렸다: 임포트 150여 줄이 바뀌고 동작은 같다.
3. **ui는 app을 임포트하지 않는다.** app은 조립 루트다. ui가 쓰던 app 모듈 넷은 조립이 아니라 도구였으므로 제 계층으로 옮겼다: 자원·차트 수명(`platform/lifecycle.js`), 지식 화면 주소 상태와 리서치 인계(`ui/navigation/`), 학습 진도 저장 연결(`data/knowledge/learning-state-store.js`).
4. **정적 순환은 0이다.** 예외 칸이 없다.
5. **예외는 정확한 엣지로 적고 줄어들기만 한다.** 없어진 예외가 남아 있어도 검사가 실패한다. 남긴 14개: 생성 파일 `app/routes.js`(게이트 23개가 경로를 고정), 클래식 채팅 패널의 전역 설치, AI 화면 조각이 자기 저장소·읽기 실행을 직접 읽는 12개. AI 조각을 app이 주입하게 바꾸는 안은 버렸다: 호출자는 그대로이고 전달 층만 하나 늘어난다.

## 옮긴 것과 이유

| 전 | 후 | 이유 |
|---|---|---|
| `domain/briefing/day-account.js` ↔ `news-picks.js` | `news-picks.js`가 `publishedAfterClose(at, date, market)`를 소유 | 시각 규칙 하나를 두 파일이 서로 빌렸고, 한쪽은 시장을 알리려고 가짜 종목(`005930.KS`/`SPY`)을 넘겼다 |
| `domain/macro/taylor-rule.js` ↔ `macro-read.js` | `sepNeutral`과 목표 물가 상수가 `macro-read.js`로 | 시계열 읽기 위에 선 읽기이고 정책 축과 테일러 준칙이 함께 쓴다 |
| `ui/pages/themes` sectors ↔ rrg | `EVIDENCE_TAB`이 `themes/shared.js`로 | 탭 키 하나 때문에 생긴 순환 |
| `domain/entity/summary-hydration.js` | `data/entity-summary.js` | 공급자 응답 정규화와 요청·캐시·전역 쓰기였다. domain이 아니다 |
| `domain/market/day/recent-returns.js`의 아티팩트 해제 | `scripts/build-market-day.mjs`가 파일을 읽을 때 해제 | "파일을 읽는 쪽이 해제한다"가 screener-extended의 계약인데 생산자만 인코딩된 채로 넘겼다. 실데이터로 원장 출력 동일 확인(145,337바이트 일치) |
| `ai/reading/reading-limits.js` | `domain/ai/reading-limits.js` | 생산자 검증·화면 게이트·AI가 함께 읽는 한도표(선례 `domain/ai/worker-contract.js`) |

## 하지 않은 것

- 폴더 사이 양방향 의존(예: `domain/briefing <-> domain/market` 35/23)은 이 계약의 대상이 아니다. 파일 수준 순환이 없으면 통과한다. 잘못된 폴더에 있는 모듈은 작업 풀(`architecture/architecture-entropy.md`)에서 하나씩 다룬다.
- `src/app/routes.js`의 위치는 그대로다(생성 파일, 게이트 23개).
