---
title: Operator runbook — provisioning and manual boundaries
last_verified: 2026-11-15
auto_refresh: false
---

# Operator runbook

## 증상별 빠른 대응 (v58.84)

운영 이슈는 `aio-operations-alert`(워크플로 실패)와 `[Operations] 주간 점검`(토큰 만료·저장소 크기·AI 월 예산) 두 종류다. 사람이 할 일이 있을 때만 열린다.

| 증상 | 먼저 볼 곳 | 할 일 |
|---|---|---|
| 화면 숫자가 오래됨(지연 표시) | 열린 `[Operations] Refresh market data` 이슈의 "Failed jobs/gates" | 실패한 단계 이름을 Claude에게 그대로 전달한다. 화면은 마지막 값과 날짜를 계속 보여 주므로 급하지 않다. |
| 워치독 `pages-repository-revision`가 "data overlay on code …"를 적음 (v59.78) | `deployment.json`의 `releaseMode`·`codeSha`, main 최신 코드 커밋의 CI | 데이터는 정상 갱신 중이다(마지막 green 코드 위에 데이터만 올려 배포). 새 코드의 push CI 실패 원인을 고쳐 push하면 다음 갱신부터 직접 릴리스로 돌아온다. |
| 사이트가 안 열리거나 깨짐 | Actions → Deploy GitHub Pages 최근 실행 | 직전 변경이 원인이면 §5a대로 `git revert` 후 push. 과거 SHA 재배포는 쓰지 않는다. |
| AI가 답하지 않음 | `https://aio-proxy.zmfhd007.workers.dev/health` | `ai.ready`가 false면 `ai.configured`(`ANTHROPIC_API_KEY`)와 `ai.killSwitch`를 본다. 월 $20은 목표라 넘어도 거절하지 않는다(소유자 2026-10-27, `AI_MONTHLY_BUDGET_MODE=target`). 모든 요청이 거절되면 공급자 계정(선불 크레딧 소진: Claude API는 HTTP 400 `invalid_request_error`로 크레딧 잔액 부족을 알린다, 키 폐기·결제)을 먼저 본다 — 2026-11-10에 11시간 멈춘 원인(당시 OpenAI 429)이다. |
| 주간 점검에 토큰 만료 | 이슈 표의 안내 | 토큰을 재발급해 같은 이름의 저장소 Secret을 교체한다. 디스패치 토큰은 아래 "디스패치 토큰 갱신"을 따른다. |
| 워치독 `fast-plane-dispatch-token-accepted`·`-expiry`·`fast-plane-refresh-dispatch-accepted` 실패 (v60.96) | 워치독 실패 줄의 설명, 데이터 평면 `/health`의 `schedulerDispatch` | 토큰이 거절됐거나 21일 안에 만료되거나 refresh 실행 요청이 65분 넘게 접수되지 않았다. 앞의 둘은 아래 "디스패치 토큰 갱신", 마지막은 같은 줄의 `reason`을 Claude에게 전달한다. 토큰이 죽으면 갱신은 하루 약 3회, 워치독은 약 1.5회로 줄어든다. |

## 디스패치 토큰 갱신 (v60.96)

데이터 평면 Worker가 `refresh-data`·`event-briefs`·`data-watchdog`·스크리너 보강 실행을 요청할 때 쓰는 GitHub 토큰이다. 만료 21일 전부터 워치독이 실패로 알린다.

1. GitHub 오른쪽 위 프로필 → Settings → Developer settings → Personal access tokens → Fine-grained tokens → **Generate new token**. Expiration은 1년 이내, Repository access는 **Only select repositories → ysnle/aio-screener**, Repository permissions는 **Actions: Read and write**만 준다(Metadata: Read-only는 자동). 생성된 값은 이 화면에서 한 번만 보인다.
2. 저장소 Settings → Secrets and variables → Actions → `AIO_REFRESH_DISPATCH_TOKEN` → **Update secret**에 붙여 넣고 저장한다. 값을 채팅·코드·이슈에 붙이지 않는다.
3. 저장소 Actions → **Deploy fast data plane** → **Run workflow**(branch `main`, `ci_run_id`는 비워 둔다). Worker를 다시 배포하며 새 값을 `GITHUB_DISPATCH_TOKEN`으로 넘긴다.
4. 30분 뒤 `https://aio-screener-data-plane.zmfhd007.workers.dev/health`에서 `schedulerDispatch.lastObservation.httpClass`가 `ok`이고 `tokenExpiresAt`이 새 만료일인지 본다. 다음 워치독 실행에서 토큰 실패가 사라진다.
5. Fine-grained tokens 목록에서 이전 토큰을 **Revoke**한다.
| 주간 점검에 AI 월 예산 80% | Claude Console Usage·Billing | 실제 청구액과 선불 잔액을 확인한다. 잔액이 바닥나면 공급자가 요청을 거절하므로 자동 충전(월 상한 포함)을 켜 두거나 미리 충전한다. 원장은 경고만 하고 막지 않는다. |
| 주간 점검에 저장소 크기 | 이슈 표의 크기 | 900 MB 경고, 2 GB 조치. 큰 데이터 파일을 git 밖(Release 첨부 등)으로 옮기는 결정을 Claude와 논의한다. 이력 재작성은 되돌릴 수 없으므로 승인 없이 하지 않는다. |

## 일반 사용자 입력과 운영자 토큰의 구분 (P1607)

일반 사용자는 공용 AI·정기 수집 자료를 이용하기 위해 운영 토큰을 입력하지 않는다. Cloudflare 배포 토큰과 Claude API 키를 브라우저 개인 데이터 연결에 넣지 않는다. `AIO_APP_TOKEN`은 공개 앱 억제용 값이며 계정 인증 토큰이 아니다.

예약 보강을 위한 `AIO_REFRESH_DISPATCH_TOKEN`은 운영자가 발급하는 별도 GitHub fine-grained PAT이다. GitHub 개인 Settings → Developer settings → Personal access tokens → Fine-grained tokens에서 **ysnle/aio-screener만** 선택하고 **Actions: Read and write** 권한을 설정한다. 만료일을 정하고 저장소 Settings → Secrets and variables → Actions의 **New repository secret**에 위 이름으로 저장한다. 토큰 값을 채팅·코드·브라우저 입력란에 붙여 넣지 않는다. 이후 명시적으로 승인된 데이터 평면 배포가 Worker의 `GITHUB_DISPATCH_TOKEN`으로 전달한다.

이 토큰이 없으면 기본 앱과 공용 AI는 계속 이용하며 GitHub 예약 수집에 의존한다. 설정 후에는 `/health.schedulerDispatch.configured`와 실제 dispatch 수신 기록으로 확인한다. Secret 등록만으로 배포·실행을 완료했다고 보지 않는다. Cloudflare 계정 내부 권한·토큰 만료 확인은 별도의 계정 인증 증거가 필요하다.

읽기 전용 점검: `node scripts/check-worker-setup.mjs --github`. 두 Worker 공개 health와 GitHub Secret **이름만** 확인하며 배포·Secret 변경·유료 AI 요청을 하지 않는다.

Google CSE는 기존 계정의 링크 발견용 호환 연결이다. 신규 고객 등록은 닫혔으며 2027-01-01 전환 기한이 있다([Google 공식 안내](https://developers.google.com/custom-search/v1/overview)). 소유자 2026-10-11 승인으로 공용 AI 월 $20 안에서 조건부 Claude 웹검색(Worker의 `web_search` 도구)을 사용한다(v60.88 전까지 OpenAI 웹검색). 사용자의 개인 검색 API 키는 필요하지 않으며, Worker의 검색 활성 설정과 실제 배포가 필요하다. 기존 자료가 충분하면 유료 검색을 생략한다.

이 문서는 **자동화가 스스로 채울 수 없는 것**의 정본이다. 어떤 시크릿·변수가 있어야 어느 레인이 도는지, 무엇이 의도적으로 수동인지, 그리고 수동 경계가 무너졌는지 어떻게 확인하는지를 기록한다.

`scripts/ci-operator-secrets-contract-check.mjs`가 이 문서를 기계적으로 검사한다. 워크플로가 참조하는 `secrets.*`/`vars.*`가 여기에 없으면 CI가 실패한다.

## 1. 저장소 Secrets

Settings → Secrets and variables → Actions → **Secrets**에 등록한다.

| 이름 | 사용하는 워크플로 | 없을 때 결과 |
|---|---|---|
| `FRED_API_KEY` | `refresh-data.yml`, `macro-calendar-review.yml`, `deploy-ai-proxy.yml`의 운영자 smoke | 정기 수집 실패 시 매크로는 LKG와 실패 상태를 유지한다. 사용자 개인 실시간 조회에는 대신 사용하지 않는다. 배포 후 운영자 자신의 FRED smoke에만 사용한다. |
| `ANTHROPIC_API_KEY` | `deploy-ai-proxy.yml`의 명시적 수동 Secret sync만 | Claude API(Anthropic) 전용 Console 작업공간 키. 공유 Worker에만 게시하며 `refresh-data`나 브라우저에 전달하지 않는다. 미설정이면 Worker AI가 503으로 거부한다. 공급자를 바꾼 첫 배포는 이 키를 수동 dispatch로 게시해야 하며, 자동 배포는 공급자가 다른 라이브 Worker를 바꾸지 않고 멈춘다. |
| `AIO_AUTOMATION_TOKEN` | `refresh-data.yml`, `deploy-ai-proxy.yml` | 32자 이상의 무작위 비밀값. Worker와 Actions에 같은 값을 설정한다. Origin 없는 Actions 요청을 인증하며, 없으면 시장 AI 서술은 검증된 관측치만 표시하는 보류 상태다. 사용자 브라우저에 전달하지 않는다. |
| `TWELVE_DATA_API_KEY` | `refresh-data.yml` | Yahoo 실패 시 2차 시세 폴백이 사라져 `CORE_QUOTE_COVERAGE_FAILED` 위험이 커진다. |
| `FINNHUB_API_KEY` | `refresh-screener.yml` | 실적/IPO 캘린더가 이전 파일을 유지한 채 갱신되지 않는다. |
| `DART_API_KEY` | `refresh-screener.yml` | 금융감독원 OpenDART 무료 인증키(opendart.fss.or.kr 회원가입 후 발급). 없으면 한국 종목 재무(kr-fundamentals.json)가 수집되지 않고 기업 요약은 '자료 없음'으로 남는다. 소유자 결정(2026-10-14): 등록하지 않는다 — 워크플로는 경고 대신 안내만 남긴다. |
| `BOK_API_KEY` | (없음 — 폐기) | **retired(v60.39).** 브라우저 호출은 v60.38, Worker `/relay`는 v60.39에 제거됐고 어떤 워크플로도 게시하지 않는다. 한국 기준금리는 생산자의 한국은행 공식 페이지 참조(`scripts/lib/web-reference-verify.mjs` `bokBaseRate`)에서만 온다. 저장소 Secret과 `aio-proxy` Worker secret에 남아 있다면 삭제해도 무해하다. |
| `OPENFIGI_API_KEY` | `refresh-data.yml` (13F 단계) | **선택(v58.56).** OpenFIGI 무료 키(openfigi.com 가입). 없으면 키 없는 한도로 회차당 더 적은 CUSIP만 조회해 대가 보유 종목의 티커 매핑이 천천히 늘어난다. 모호하거나 미국 보통주가 아닌 응답은 버린다. |
| `KOSIS_API_KEY` | (없음 — 폐기) | **retired(v60.39).** 위와 동일 — 한국 CPI는 통계청 보도자료 공식 참조(`krCpi`)에서만 온다. 남아 있다면 삭제해도 무해하다. |
| `AIO_OPERATOR_TOKEN` | `operations-weekly-review.yml` | **선택(v58.84).** §4의 `aio-proxy` Worker secret과 같은 값. 있으면 주간 점검이 `/_ops/ai-usage`로 이번 달 예약액이 예산의 80% 이상인지 상태만 이슈에 적는다(금액은 공개 이슈에 쓰지 않는다, R658). 없으면 그 항목은 '미설정'이다. |
| `AIO_REFRESH_DISPATCH_TOKEN` | `deploy-data-plane.yml` | **권장(P1578).** 이 저장소만 대상으로 Actions 읽기·쓰기 권한을 준 fine-grained PAT. 데이터 평면 Worker에 `GITHUB_DISPATCH_TOKEN`으로 복사되어 5분 cron이 :20/:50에 `refresh-data`를 디스패치한다. 없으면 GitHub 예약 실행에만 의존한다(실측 슬롯의 약 10%). `/health`의 `schedulerDispatch.configured`와 워치독 경고로 확인한다. |
| `CLOUDFLARE_API_TOKEN` | `deploy-ai-proxy.yml`, `deploy-data-plane.yml` | 두 Worker 배포가 `operator_required`로 즉시 실패한다. |
| `CLOUDFLARE_ACCOUNT_ID` | `deploy-ai-proxy.yml`, `deploy-data-plane.yml` | 위와 동일. |
| `AIO_QUOTES_KV_ID` | `deploy-data-plane.yml` | 패스트 플레인 배포가 중단된다. |
| `FMP_API_KEY` | (없음 — 폐기) | **retired.** 어떤 워크플로도 참조하지 않으며 `ci-data-pipeline-contract-check.mjs`가 `refresh-data.yml`/`refresh-screener.yml`로의 유입을 금지한다. 무료 SEC companyfacts로 대체되어 `data.json`의 fundamentals는 이 키 없이 채워진다. 저장소 시크릿 목록에 남아 있다면 삭제해도 무해하다. |

## 2. 저장소 Variables

같은 화면의 **Variables** 탭에 등록한다. Secrets와 달리 값이 로그에 노출되지 않아야 하는 항목이 아니다.

| 이름 | 사용하는 워크플로 | 없을 때 결과 |
|---|---|---|
| `VITE_QUOTES_WORKER_URL` | `ci.yml` | v2 빌드에 포함되는 공개 시세 주소다. 비어 있거나 허용 목록과 다르면 시세 띠를 숨긴다. 주소 변경은 다음 빌드부터 반영된다. |
| `SEC_USER_AGENT` | `refresh-data.yml`, `refresh-screener.yml` | SEC fair-access 정책상 필수다. 없으면 SEC 레인이 `operator_configuration_required`를 쓰고 **아무것도 수집하지 않은 채 통과**한다 — 조용한 결손이므로 가장 먼저 확인할 항목이다. |
| `AIO_PROXY_URL` | `deploy-ai-proxy.yml`, `refresh-data.yml` | 기본값(`https://aio-proxy.zmfhd007.workers.dev`)으로 검증한다. 커스텀 도메인이면 반드시 설정한다. |
| `AIO_FAST_QUOTES_URL` | `deploy-data-plane.yml` | 기본 Worker URL로 스모크 검사한다. |

## 3. 공유 자격증명과 사용자 자격증명의 경계

이 앱에는 두 종류의 자격증명이 있고, 둘은 서로 다른 경로를 탄다. 경계를 흐리면 "설정했는데 동작하지 않는다"가 조용히 생긴다(P1151).

**공유(운영자 소유)** — 저장소/Worker 시크릿으로 두고 사용자는 아무것도 입력하지 않는다.

- Claude 서버 키: `ANTHROPIC_API_KEY` → `aio-proxy`의 `POST /ai` → Claude Messages API(`anthropic-version: 2026-10-21`), 요청 모델은 `claude-haiku-5-5`만 허용한다. `/openai`와 `/anthropic`은 410이다. 채팅·번역·Actions 시장 서술은 모두 이 Worker를 경유하며 같은 월 예산 원장을 사용한다. 개인 AI 키나 다른 공급자 직접 호출 폴백은 사용하지 않는다.
- 자동화 인증: Actions는 `X-AIO-Automation-Token`으로 인증한다. 운영자 제공 HTTPS `AI_PROXY_URL`만 호출하고 리다이렉트를 거부한다. 실패·429·미완료 응답에는 제공자 직접 호출 재시도가 없다.
- 시장 데이터: Worker에는 BOK/KOSIS `/relay`가 없다(브라우저 호출 v60.38, Worker 라우트 v60.39 제거). FRED 공식 [API 키 지침](https://fred.stlouisfed.org/docs/api/api_key.html)은 애플리케이션 사용자별 키를 요구한다. 정기 수집 결과를 읽는 것과 개인 실시간 API 조회는 구분한다. 개인 FRED 조회는 본인 키로만 수행하며 공용 Worker 중계는 사용자 opt-in이 있어야 한다. 업스트림 host는 고정이고 키는 응답·로그·캐시에 남기지 않는다.

**사용자별 선택 설정** — Alpha Vantage, Finnhub, FMP, Twelve Data, NewsData, RSS2JSON, FRED, Google CSE(key+cx), CF Worker URL(선택적 자체 프록시)은 개인 설정이다. 필수 가입·입력은 아니며 키가 없으면 해당 기능의 무료·서버 수집·캐시 자료를 사용하거나 기능을 보류한다. 개인 키는 브라우저 localStorage(선택 시 Vault 암호화)에 저장된다. FRED의 명시적 opt-in 중계 외에는 제공자/본인 Worker로만 전송한다. FMP는 신규 무료 계정에 맞춰 `stable`을 사용하지만, 무료 키가 모든 데이터셋 접근권을 뜻하지 않는다. Twelve Data 묶음은 지표별 credit를 소비하고 브라우저 카운터는 계정 전체 소비를 보증하지 않는다. NewsData 무료 뉴스는 12시간 지연된다. Perplexity AI 경로는 비활성화하며 기존 저장키는 자동 삭제하지 않는다.

**규칙**: 개인 키가 URL에 실리는 요청은 제3자 공용 CORS 프록시로 보내지 않는다. FRED의 명시적 opt-in 예외는 `X-AIO-Provider-Key` 헤더로 신뢰된 AIO Worker에만 전달하고 서버 저장·캐시·리다이렉트를 금지한다. opt-in 없는 기존 저장키는 본인 Worker/직접 연결만 사용한다. 공용 수집 자료 열람에는 개인 키가 필요 없다. 시리즈별 재배포 권리는 키 등록이나 무료 제공 여부와 별도로 확인한다.

## 4. Cloudflare 대시보드 전용 설정 (저장소에 없다)

다음 항목은 코드로 표현되지 않으며 운영자가 대시보드에서 직접 만들어야 한다.

- **레이트리밋 (v56부터 코드에 포함, 대시보드 작업 불필요)** — `worker/wrangler.proxy.toml`이 Workers **Rate Limiting binding** 4개를 선언한다: `RATE_LIMIT_PROXY`(300/분), `RATE_LIMIT_AI`(20/분), `RATE_LIMIT_FEEDBACK`(5/분), `RATE_LIMIT_WORKERS_AI`(30/분). 모두 `period = 60`이다. v60.39에 `RATE_LIMIT_RELAY`(namespace 1003)는 빠졌다.
  - **존 단위 WAF 규칙은 이 배포에 쓸 수 없다.** 워커가 `aio-proxy.zmfhd007.workers.dev`(Cloudflare 공유 존)에만 있고 커스텀 도메인이 없어 규칙을 붙일 존이 없다. v56 이전의 "WAF 규칙이 실효 상한" 안내는 그 전제가 성립하지 않는 잘못된 안내였다(P1157).
  - **남는 한계는 정직하게 둘**: 바인딩은 Cloudflare **로케이션별**이라 전역 상한이 아니고, 설계상 eventually consistent다. 전역 권위는 여전히 DO 일일 캡(`AI_DAILY_CAP`)이다. 일반 `?url=` 프록시에는 일일 캡이 없다.
  - **바인딩은 대시보드에 보이지 않는다.** 429는 Workers Logs / Observability에서 확인한다(계정 화면의 Observability 지표).
  - 브라우저 경로(`?url=` 프록시, `/ai`, `/feedback`)는 **호출자를 인증하지 않는다** — Origin 허용목록은 비브라우저 클라이언트가 헤더를 위조하면 통과하고, `AIO_APP_TOKEN`은 공개 클라이언트 JS에 상수가 있으며 미설정이면 검사 자체가 없다(`/health`의 `ai.appTokenRequired`로 확인). Origin 없는 Actions AI 요청은 별도로 비밀 `AIO_AUTOMATION_TOKEN`을 요구한다.
  - 커스텀 도메인을 워커에 붙이면 그때는 존 WAF rate limiting rule을 **추가** 방어층으로 쓸 수 있다(예: `http.request.uri.path eq "/ai"` → 20/분 → Block). 필수는 아니다.
  - 배포가 `[[ratelimits]]` 바인딩에서 실패하면(계정 미지원) 그 블록들을 제거하면 된다 — 코드는 바인딩이 없으면 isolate 로컬 Map으로 폴백한다.
- **KV 네임스페이스** `aio-quotes-prod` — 바인딩 id를 `AIO_QUOTES_KV_ID`로 저장소에 전달한다.
- **Durable Object** `AIOQuotaDurableObject` (`AIO_QUOTA_DO` 바인딩) — 없으면 `/ai`가 503 fail-closed로 거부한다. `/feedback`도 같은 바인딩에 글을 남기므로, 없으면 503이다.
- **가족 코드는 없다 (v59.10, 소유자 결정 2026-10-26: "다 믿을만한 사용자")** — v58.82에서 넣었던 `AIO_FAMILY_CODES` 관문은 사용자 불편 때문에 뺐다. 브라우저 공용 AI는 허용 Origin + 앱 토큰 + 연결별 하루 몫 + 월 $20 원장으로만 보호된다. Worker에 `AIO_FAMILY_CODES` 비밀이 남아 있어도 읽지 않으므로 무해하며, 정리하려면 `wrangler secret delete AIO_FAMILY_CODES --config worker/wrangler.proxy.toml`.
- **가족 피드백 (v58.82, 로드맵 12)** — 각 화면 맨 아래 `이상해요` 버튼으로 가족이 짧은 글을 보낸다. 글에는 화면 이름과 앱 버전만 붙고, 공개 저장소·Actions 로그가 아니라 Worker(Durable Object)에 최근 300건까지 비공개로 남는다. 코드 없이 보내며, 연결(IP)마다 UTC 하루 10건·분당 5건까지다. 소유자는 앱의 연결 상태 카드 → `가족 피드백 보기`에 `AIO_OPERATOR_TOKEN`을 넣어 읽는다(토큰은 저장하지 않음). 같은 내용은 `curl -H "X-AIO-Operator-Token: …" https://<worker>/_ops/feedback`으로도 읽힌다. `보낸 사람`은 그날 연결의 HMAC 8자리 표시이며 IP 자체는 저장하지 않는다.
- **선택 Worker 설정** `AIO_CRON_SECRET`(수동 `/admin/run`만), `AIO_APP_TOKEN`(공개 클라이언트 억제용), `AIO_DEV_ORIGINS`(개발 origin 추가). 자동 cron과 일반 사용자에게는 입력이 필요 없다. `deploy-ai-proxy.yml`의 명시적 수동 dispatch가 `ANTHROPIC_API_KEY`·`AIO_AUTOMATION_TOKEN`을 게시한다. FRED 운영자 키는 Actions 수집/운영자 자신의 smoke용이며 사용자 대신 Worker에 게시하지 않는다.
- **비공개 AI 사용량 관측(선택)** — `AIO_OPERATOR_TOKEN`을 `aio-proxy` Cloudflare Worker secret으로 설정하면 `GET /_ops/ai-usage`에서 현재 UTC 날짜의 공유 AI Durable Object 요청 수와 `AI_DAILY_CAP`을 확인할 수 있다. 최소 32자 무작위 값으로 발급하고 Cloudflare에 직접 `wrangler secret put AIO_OPERATOR_TOKEN --config worker/wrangler.proxy.toml`로 설정한다. 이 명령은 저장소의 정본 config를 사용하며, `.deploy.toml`은 CI runner 안에서만 생성된다. 저장소·워크플로 로그·공개 이슈에 값이나 응답을 복사하지 않는다. 미설정 또는 인증 실패는 404이며 `/health`에는 사용량·AI cap이 추가되지 않는다. 코드 배포 후 A5에서 secret 설정과 인증된 200 응답을 운영자가 확인해야 한다.
- **월 AI 예산** — `AI_MONTHLY_BUDGET_USD=20`이며 코드에서 $20보다 큰 설정은 허용하지 않는다(소유자 승인 2026-10-11). 채팅·번역·Actions·배포 smoke가 같은 원장에 호출 최대 비용을 먼저 원자적으로 예약한다. 소유자 결정(2026-10-27)으로 $20은 목표다: `AI_MONTHLY_BUDGET_MODE=target`(worker/wrangler.proxy.toml)에서는 넘어도 요청을 거절하지 않고, 주간 운영 점검이 80%와 초과 때 경고한다. 설정을 지우거나 `hard`로 두면 예전처럼 상한에서 거절한다. `AI_WEB_SEARCH_ENABLED=true`로 내부/무료 근거가 부족할 때 Claude 웹 검색(`web_search_20250305`)을 보강한다. 사용자별 검색 할당량은 없다. 요청당 검색 최대 2회(`max_uses`), 검색당 $0.01 수수료($10/1,000회)와 검색당 결과 32,000토큰의 정책 예약을 유지한다. 단가(2026-12-06 확인): `claude-haiku-5-5` 입력 $0.10·출력 $0.50/1M 토큰(프롬프트 10만 토큰 이하), 그 이상 $0.50·$2.50. 검색 결과 토큰에는 공개 상한이 없어 이 예약은 청구액 보장이나 실측 사용액이 아니다. 다른 앱에서 같은 키를 사용하면 Worker 원장 밖에서 청구되므로 AIO 전용 Console 작업공간과 키를 사용한다.
- **Claude Console 쪽 설정** — 앱의 원장은 경고만 하므로, 청구가 실제로 멈추는 곳은 공급자다. 선불 크레딧이 바닥나면 모든 AI 요청이 HTTP 400(`invalid_request_error`, 크레딧 잔액 부족)으로 거절된다(OpenAI 시절 2026-11-10 사례는 429였고 11시간 멈췄다). 자동 충전을 켜고 충전 상한을 정해 두는 것이 소유자 조치다. 작업공간 지출 한도를 걸면 그 한도에서 AI가 멈춘다는 뜻이므로, 걸려면 $20보다 넉넉하게 둔다. 세금·환전과 다른 작업공간 사용은 Worker의 USD API 원장 범위 밖이다.
- **최초 전환 순서** — 운영자는 전용 Console 작업공간 키(`ANTHROPIC_API_KEY`)와 자동화 토큰을 Secret으로 등록한 후 성공한 main CI run id를 지정해 `deploy-ai-proxy.yml`을 명시적으로 실행한다. 공유 Worker `/health`의 provider/model/automationConfigured와 실제 upstream smoke 통과 후 Actions를 확인한다. 자동 코드 배포는 기존 Cloudflare Secret을 유지한다. 이 문서는 설정 절차이며 현재 Secret 등록·배포 완료를 뜻하지 않는다.
- **패스트 플레인 승격 플래그** — `architecture/worker-endpoints.json`의 `fastQuotes.rightsReviewed`(권리 검토 완료 시 `true`)와 `soakRequiredDays`. 승격은 운영자가 코드 커밋으로 `public-config.json`의 `marketData.fastQuotes.enabled`(와 `certification`)를 바꾸는 것이다(v60.50부터 데이터 갱신은 이 파일을 쓰지 않는다). `scripts/ci-fast-plane-consumer-gate.mjs`가 권리 검토 플래그·같은 주소·soak 규칙을 요구한다. 승격된 플레인이 멈추거나 오래되면 브라우저가 요청마다 확인해 durable 스냅샷으로 내려간다.
- **AI 경로 닫기** — 운영자가 `public-config.json`의 `ai.routeStatus`를 `DISABLED`로, `ai.routeReason`에 사유를 넣어 커밋한다. 다시 열 때는 `PUBLISHED`·`null`. Worker 준비 여부는 브라우저가 `/health`로 매번 확인하므로 데이터 갱신이 이 값을 바꾸지 않는다.

## 5. 의도적으로 수동인 배포 (자동 재배포 없음)

| 워크플로 | 트리거 | 이유 |
|---|---|---|
| `.github/workflows/deploy-ai-proxy.yml` | 성공한 strict main CI attestation 후 변경/미수렴 시 자동 실행; `workflow_dispatch`는 성공한 main CI run id 필수 | 성공한 main CI run의 exact-SHA attestation에서 배포한다. 자동 경로는 저장소 API 키를 다시 게시하지 않으며, 수동 secret sync는 dispatch에서만 실행한다. 실패 smoke는 캡처한 이전 Worker 버전으로 rollback하고 이전 source SHA/status를 확인한다. |
| `.github/workflows/deploy-data-plane.yml` | 성공한 strict main CI attestation 후 변경/미수렴 시 자동 실행; `workflow_dispatch`는 성공한 main CI run id 필수 | 성공한 main CI run의 exact-SHA attestation에서 배포하고 실패 smoke 시 캡처한 이전 Worker 버전으로 rollback한다. |

자동 배포는 exact successful main CI attestation을 소비하고, 현재 live `/health` source SHA부터 해당 CI SHA까지의 누적 Worker 변경을 비교해 취소되거나 대체된 실행의 변경을 회수한다. attested SHA가 계속 main HEAD이고 live SHA가 그 조상일 때만 자동 복구를 허용하며, 배포 직전에도 main HEAD를 재확인한다. 지연 이벤트나 더 최신·분기된 live Worker를 과거 SHA로 되돌리지 않는다. 데이터 플레인 감지는 정적 로컬 import graph를 포함한다. 변경된 Worker는 smoke 확인을 거치며 실패하면 명시된 이전 버전으로 rollback한다. live SHA를 확인할 수 없으면 자동 결정이 fail-closed된다. 저장소 측 revision은 `worker/wrangler.proxy.toml`의 `AIO_APP_REVISION`이 `version.json`을 따라가며 `ci-version-check.mjs`와 `bump-version.mjs`가 동기화를 강제한다. 첫 GitHub artifact handoff·자동 실행·live rollback은 아직 미검증이므로 외부 운영 증거가 추가될 때까지 운영자가 확인해야 한다.

### 5a. 되돌리기 (v57.54)

- **사이트(Pages)**: 표준 경로는 `git revert <문제 커밋>` → main push다. CI가 통과한 revert SHA만 attestation을 받아 배포된다. 과거 SHA를 `pages-deploy.yml` dispatch로 다시 올리는 방법은 쓰지 않는다 — §7의 라이브 수렴이 다음 refresh 주기에 main HEAD를 다시 배포하므로 오래가지 않는다.
- **데이터만 틀린 경우**: 해당 data-bot 커밋을 revert하면 다음 refresh가 같은 값을 다시 만들 수 있다. 생산자 원인을 고치기 전까지는 `workflow_dispatch`로 refresh를 수동 실행하지 말고, 화면이 값을 보류하는지(stale/기한 지남 표시) 먼저 확인한다.
- **Worker**: 배포 워크플로가 smoke 실패 시 캡처한 이전 버전으로 자동 rollback한다. 라이브에서 문제가 늦게 드러나면 Cloudflare 대시보드 Workers → 해당 Worker → Deployments에서 직전 버전으로 rollback한 뒤, 저장소에서도 원인 커밋을 revert해 다음 자동 배포가 문제를 되살리지 않게 한다.
- 되돌린 뒤 `/health`의 source SHA와 라이브 `deployment.json`의 `sourceSha`가 revert SHA와 같은지 확인한다.

## 6. 운영자 주기의 수동 데이터 작업

| 항목 | 주기 | 근거 |
|---|---|---|
| 손 큐레이션 정적 DB(S1~S6) | 월 단위 검토 | `ci-static-db-expiry-check.mjs`가 `screener-universe.json`에 대해 90일 하드 만료를 건다. 만료되면 preflight가 red가 되어 **배포가 정지**한다. |
| 공식 웹 리서치 스냅샷(`public-data/structural-data-research.json`) | 180일 계약 | `ci-web-research-contract-check.mjs`의 `MAX_AGE_DAYS=180`(만료 레지스트리 항목 `structuralResearch`, 30일 전 검토 예고). 이 파일은 원천 경계 근거 문서라 생산자가 없고 사람이 갱신한다. 값 자체는 자동이다: AAII는 `fetch-data.mjs`, 한국은행 기준금리·한국 CPI·한국 수출 잠정치는 refresh-data 안의 공식 웹 참조 lane(P1734, `public-data/official-references.json`)이 갱신한다. NAAIM은 2026-10-13 화면에서 퇴역했다(공식 페이지에 날짜 없는 3개월 지연 숫자만 있어 검증 불가). |
| 수동 참조 값 만료 레지스트리 | 상시 | `js/aio-core.js` P1736 블록이 남은 수동 값마다 기준일과 기한(다음 공표일·최대 경과일·표가 덮는 마지막 날)을 둔다. 기한이 지나면 화면은 '기한 지남'으로 보류하고, `data-watchdog.yml`의 `manual-reference-expiry` job이 이슈 하나를 열거나 갱신하며 모두 해소되면 닫는다(`ci-manual-reference-expiry-check.mjs`). |
| `public-data/operator-note.json` | 필요 시 | 사람이 GitHub UI에서 편집한다. |
| 지식 아티팩트 재생성 | 원문 수정 시 | 16개 `build-knowledge-*`/`build-principles-*` 빌더는 자동 실행되지 않는다. 실행을 빠뜨리면 `ci-knowledge-generated-parity-check.mjs`가 실패한다. |
| 버전 범프 | 릴리스 시 | `node scripts/bump-version.mjs <v>` — 유일한 버전 패치 경로이며 워크플로가 호출하지 않는다. |

## 7. 자동화된 것 (운영자가 개입하지 말아야 하는 것)

- 데이터 수집·검증·봇 커밋·CI 검증·attestation 생성은 스케줄로 자동이다.
- **라이브 수렴도 자동이다.** `scripts/ensure-live-convergence.mjs`가 매 refresh 주기마다 origin/main 리비전과 라이브 `deployment.json`의 `sourceSha`를 비교하고, 다르면 attestation을 가진 CI 실행 id를 `pages-deploy.yml`에 넘긴다. 배포는 그 워크플로만 수행하며 attestation 검증을 우회하지 않는다.
- **주간 운영 점검**(`operations-weekly-review.yml`, 월요일 09:41 KST)이 `AIO_REFRESH_DISPATCH_TOKEN`·`CLOUDFLARE_API_TOKEN` 만료(30일 전 경고), 저장소 크기, AI 월 예산 상태를 확인해 조치가 필요할 때만 이슈 하나를 열고 정상이 되면 닫는다. 토큰 값은 각 발급처에만 보낸다.
- 워치독이 red이면 먼저 `pages-data-freshness` / `pages-telegram-freshness` / `pages-source-matches-attested-ci` 중 무엇인지 확인한다. 앞의 둘은 위 수렴 경로가 막혔다는 뜻이다.

## 8. 경계

- 커밋·푸시·배포는 명시적 요청이 있을 때만 수행한다. 자동화도 이 경계를 지킨다.
- 이 문서는 검증 가능한 사실만 담는다. 시크릿 값·토큰·계정 식별자는 절대 기록하지 않는다.

## 9. 작업 분리와 릴리스 기록

- Work on `main`. A job of several days or a structure change runs alone on a worktree branch (bump and record there; after the push fast-forward the local `main`). Parallel threads use branches with disjoint files and put record entries in `_artifacts/pending-records/<thread>/` (no bump or record-fix). Before a push: `git fetch origin`, merge `origin/main` (a conflict under `public-data/` takes main's file: only producers write there); push only with no unmerged paths or conflict markers, as its own command.
- 다른 스레드와 병렬로 일할 때는 `bump-version`·`record-fix`를 돌리지 않고 기록 항목을 `_artifacts/pending-records/<스레드>/`에 둔다. 새 assertion은 다음 릴리스(현재 버전+1)를 인용한다. 통합 때 `node scripts/apply-pending-records.mjs --dry-run` 후 `--apply`로 그 릴리스에 한 번에 기록한다.
- Versions: `node scripts/bump-version.mjs <version>` only (R1). Records: `node scripts/record-fix.mjs`; a P entry only when a wrong value reached users or the defect class is new, otherwise a change-only entry. The rule ledger is open: record-fix adds an R when the entry carries `r`, but a new defect first adds a case to its principle's gate.
- New text pins on product source are refused (`ci-text-pin-ratchet-check`); checks state their own rows, never live values or expiring dates.
- Every recurring failure ends in an executable gate (CI script, runtime audit or regression test); a QA row or rule counts as prevention only with its `verify_by` gate. A deploy-only failure class also gets a predicate in `ci-live-invariant-check.mjs`.
- A batch that declares something complete and edits the gate that checks it re-derives the counts from source, says how, and fixes the declaration, never the gate.

### 생성 파일 — 손으로 고치지 않는다

- `.claude/agents/*`·`.codex/agents/*` ← `architecture/agent-profiles.json` → `node scripts/sync-agent-profiles.mjs`
- `.agents/skills/` ← `.claude/skills/` → `node scripts/sync-agent-skills.mjs`
- `_context/CURRENT-STATE.md`·`_context/CONTEXT-CATALOG.json` → `node scripts/generate-workspace-state.mjs --write`
- `outcome-stamps.js` → `node scripts/build-outcome-stamps.mjs --write`
- `*.expect.md` → `node scripts/ci-expect-output-check.mjs --update` (바뀐 출력 diff를 읽고 확인)

### 환경 준비

- 클라우드 환경의 의존성 또는 브라우저 준비가 필요할 때 `node scripts/cloud-session-setup.mjs`를 한 번 돌린다(세션 시작 안내가 필요 여부를 알려 준다).
- 얕은 클론 여부는 `git rev-parse --is-shallow-repository`, 커밋 존재 여부는 `git cat-file -e`로 확인한다.
