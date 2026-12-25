# AIO 위협 모델 (Threat Model)

> 소유자 결정([`AGENTS.md`](../AGENTS.md))·신뢰 평면([`architecture/adr-0007-product-identity-and-trust-planes.md`](../architecture/adr-0007-product-identity-and-trust-planes.md)) 기준.
> 에이전트와 리뷰어가 **무엇을 진짜 위협으로 막고, 무엇은 과잉 방어하지 않을지** 한눈에 판단하기 위한 기준 문서다.

## 1. 시스템 전제와 노출면

- **성격**: 가족·지인(~5명)을 위한 무료 공개 정적 리서치 터미널(GitHub Pages) + 공용 Cloudflare Worker AI 프록시(`POST /ai`) + 공개 GitHub 저장소 + 예약 GitHub Actions 데이터 프로듀서.
- **실행 권한 없음**: 주문 실행(`executionCapability: NONE`), 계좌 연동, 결제, 서버 측 사용자 DB가 없다. 개인 포트폴리오·관심 종목·대화 기록은 브라우저 `localStorage`/IndexedDB에만 저장된다.

## 2. 보호 대상 자산 (반드시 지켜야 할 경계)

| 자산 | 실제 위협 | 강제 통제와 검증 게이트 |
|---|---|---|
| Worker 비밀 (`ANTHROPIC_API_KEY`, 배포·디스패치 토큰) | 클라이언트 번들·로그·URL·실패 아티팩트·커밋을 통한 유출 | Worker Secrets 전용, `qa-runner.mjs` 실패 출력 시크릿 마스킹, `scripts/ci-worker-proxy-check.mjs` |
| 공용 AI 월 \$20 예산 원장 | Worker 원장을 우회하는 직접 호출 또는 비원자적 차감 | 모든 AI·번역·검색 호출은 단일 Worker Durable Object 원장 경유(경고 전용, 차단 안 함, R681), `scripts/ci-worker-ai-contract-check.mjs` |
| 클라이언트 DOM·저장소 무결성 | 외부 뉴스 제목·텔레그램·RSS·URL 해시를 통한 XSS 또는 저장소 오염 | 텍스트 삽입 우선·HTML 이스케이프, `architecture/security-sink-baseline.json`, `scripts/ci-structural-check.mjs`, `.github/workflows/codeql.yml` |
| 데이터 사실성·출처 경계 | 로컬 producer 실행으로 `public-data/` 오염, 결측을 0/추정으로 채움, 공급자 약관 위반(대량 재배포·페이월 우회) | 프로듀서는 GitHub Actions 전용, `scripts/ci-data-pipeline-check.mjs`, `architecture/product-charter.json` |
| 저장소·배포 무결성 | 무단 force-push, `_archive`/`_backup` 변조, 검증 없는 자동 커밋·배포 | `scripts/agent-hook.mjs`(`PreToolUse` 차단), `REVIEW.md` 위험 경로 소유자 승인 필수 |

## 3. 의도적 비대상 (Out of Scope — 과잉 방어 금지)

아래 항목을 이유로 불필요한 인증 층, 복잡한 암호화 추상화, 또는 리뷰 Important 오탐을 만들지 않는다.

1. **공개 SaaS 다중 테넌트 보안**: 회원가입, 세션 토큰 관리, 역할 기반 접근 제어(RBAC), 과금/결제 방어.
2. **금융 주문·자문 규제 절차**: 매매 지시 금지(R697/R698)는 제품 원칙으로 강제하되, 유료 자문사·증권사 수준의 컴플라이언스 절차는 차단 사유가 아니다.
3. **공개 읽기 데이터 기밀성**: `public-data/`와 정적 화면 자체는 공개 정보다. 비밀이 아닌 공개 시장 데이터에 불필요한 암호화나 접근 제한을 덧붙이지 않는다.
4. **이론적·극저확률 경합 가설**: 실제 실패 경로와 재현 시나리오 없이 "이론상 가능" 수준의 보안 가설을 Important로 올리지 않는다(`REVIEW.md` 기준).

## 4. 리뷰·변경 시 적용 규칙

- **위험 경로**(`.github/workflows/**`, `worker/**`, `cloudflare-worker-proxy.js`, `sw.js`, `_headers`, `.claude/settings*.json`, `scripts/agent-hook.mjs`)를 건드리는 변경은 이 문서의 §2 표를 기준으로 실패 시나리오와 롤백 방법을 명시하고 소유자 확인을 받는다.
- **일반 화면·도메인 변경**은 §2의 DOM/XSS 싱크와 데이터 사실성 경계만 확인하고, §3 비대상 항목에 대한 과도한 방어 코드를 추가하지 않는다.
