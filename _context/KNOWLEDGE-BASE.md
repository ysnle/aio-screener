---
verified_by: P1518 structural ownership and evidence-boundary review; historical entries and semantic human review remain open
last_verified: 2026-10-08
confidence: high
---

## 2026-10-08 v57.29 shared ownership and evidence boundary (P1518)

- 공유 artifact 요청은 최초 화면의 취소 신호가 소유하지 않는다. provider가 single-flight와 성공 완료 TTL을 관리하고, orchestrator가 현재 generation/scope만 발행한다.
- mount·cleanup·이벤트 소비자는 다시 진입하거나 실패할 수 있다. 반환 시점에 현재 소유자를 확인하고 뒤늦은 disposer도 해제한다. 형제 소비자는 독립 실행한다.
- HTTP 성공 헤더는 본문 완료가 아니다. Worker와 브라우저 JSON 전송은 본문까지 제한 시간을 유지하는 공통 경계를 사용한다.
- 전체 QA 증명은 부분 검사 PASS·파일 hash 목록과 다르다. gate 범위와 manifest/runner identity, 실제 index 내용이 함께 일치해야 한다.
- 이번 날짜는 이 구조 경계와 생성 workspace 계약의 재검토 날짜다. 아래 과거 투자 연구·수치·지식 본문의 의미 검수 날짜를 갱신하지 않는다.

## 2026-08-23 v54.57 generated workspace and knowledge-layer boundary

- “현재 상태”는 prose가 아니라 계산 가능한 산출물이어야 한다. `workspace-state-lib.mjs`가 version, route registry, context inventory, skill/agent/workflow topology, QA open IDs, knowledge runtime status와 readiness artifact를 읽어 `CURRENT-STATE.md`/`CONTEXT-CATALOG.json`을 생성한다.
- 지식은 세 계층으로 소비한다: current operational facts는 생성 state/runtime artifact, durable principles와 재사용 insight는 KNOWLEDGE/typed corpus, dated audits/research integrations는 catalog의 targeted 또는 historical evidence다. 하위 계층의 오래된 숫자를 상위 current fact로 승격하지 않는다.
- 구조적 완전성은 의미적 완전성과 다르다. 파일·ontology·article/source 계약이 통과해도 human review와 publication readiness가 false이면 그 상태가 정본이다.
- 대형 RULES/BUG/QA/KNOWLEDGE 원장은 agent memory가 아니라 검색 가능한 ledger다. 기본 preflight는 64KiB 이하 hot set을 사용하고, 관련 ID/producer/consumer/gate 범위만 가져온다.
- 스킬/에이전트 품질도 topology와 behavior를 분리한다. mirror·router·fixture parity는 deterministic evidence이고, 동일 프롬프트의 독립 실행/채점 없이는 behavioral improvement를 주장하지 않는다.
- 훅은 권한 소유자가 아니다. destructive-command guard와 advisory context만 허용되며 자동 commit/push/deploy는 선순환이 아니라 사용자 변경을 섞는 위험한 숨은 mutation이다.
- 외부 선순환은 “실패 run 생성”으로 끝나지 않는다. 동일 workflow failure를 하나의 운영 issue로 집약하고 동일 workflow 성공 때 닫아야 실패가 관찰→소유→복구로 이어진다.

## 2026-08-23 v54.54 in-app interaction and financial missingness closure

- A holding with a valid quote must not inherit a stored/runtime `0` valuation. Portfolio price/value selection is positive-only; when quote evidence is absent, row P&L, aggregate value, percentage, exposure and related risk outputs stay unavailable instead of fabricating a loss.
- Theme detail is an owning-surface contract: native RRG chips are buttons only when they map to a catalog theme, and ticker-related theme controls carry a route bridge to the themes inline panel. A visible control without a terminating handler is a functional defect even if the legacy event name exists.
- Direct ticker context is `AIO / 종목 분석 / TICKER`; portfolio is a valid parent only when the user explicitly arrived from portfolio. The Guide now describes the v53.7 integrated Korean-market sections rather than retired KR-only routes.
- Glossary wording must separate educational signal labels from recommendations: BUY/SELL/HOLD are reference classifications, and VIX bands are rough context—not universal thresholds or a buy-the-fear instruction.
- In-app Browser work is evidence of actual route/control use, not recruited-user evidence. Provider/proxy failures remain visible and keep AI/currentness gates open.

## 2026-08-23 v54.55 AI request correlation and performance evidence boundary

- A browser page may issue multiple Worker requests for one visible route. Public AI transport gates must bind the cap/key assertion to the unique test prompt, not the last intercepted request; otherwise valid 1,500-token behavior can be falsely reported as a failure by background translation traffic.
- The public Worker fixture now passes with no personal key, `maxTokens=1500`, claim-level degradation and truncated-output recovery. This is local route evidence, not live deployed-provider certification.
- Boot performance is release evidence only from an isolated run: FCP 1,620ms, route 830ms and max long task 1,022ms. Concurrent browser jobs can inflate FCP and must be recorded as contention rather than silently averaged away.

## 2026-08-23 v54.50 visual surface and ticker-state closure

- The route screenshot audit (20 routes at the time; 19 since the options route retired in v56.79) found no desktop overflow or unlabelled large blank panels. Waiting, unavailable, pending and blocked states are intentionally visible and must not be upgraded to current evidence.
- Direct ticker entry now starts with `—` and `종목 선택 대기`; it no longer implies `NVDA` or a portfolio relationship before the user selects a symbol. The Korean symbol input has an accessible programmatic name.
- The second-pass audit establishes a cross-surface negative-control: live sentiment wins over reference snapshots, stale screener identity is `partial` with its last bulk-update date, unknown coverage remains `null`/`미확인`, news freshness is derived from the completed cycle, and macro/FX-bond topic rows suppress inferred security tickers.
- Hidden compatibility (narrow-viewport) overlays must not be focusable or role-bearing while closed. Generic `data-action` accessibility normalization now respects that boundary; signal mode exposes selected state and the AI close control has a specific accessible name.
- Screenshot review is an expert visual audit, not recruited-user evidence. Full headless, in-app Browser Tier 13, deployed parity and human usability gates remain separate.

## 2026-08-23 v54.49 residual audit closure

- HTTP caller cancellation, scheduler/page refresh ownership, modal focus return, source-confirmed LIVE state, FEDFUNDS monthly-average semantics and screener factor/SEC provenance are now treated as one cross-surface reliability boundary.
- PageShown hydration is now route-owned: entity/fundamental/options, screener, portfolio and analysis reads are skipped on unrelated routes and dropped after an active-scope transition. The final headless suite remains an explicit pre-release gate because its v54.49 run was interrupted.
- Static artifacts remain bounded by their own currentness: the screener identity universe is deduplicated but remains `STALE` until its declared refresh producer runs; SEC coverage remains partial with explicit failures; operator notes lacking source metadata remain `REFERENCE` only.
- Local Chromium route, accessibility, viewport, outage, service-worker and portfolio fixtures do not certify deployed GitHub Pages/Worker parity or recruited-user usability.

## 2026-08-22 v54.44 AI 추론 효율·AI 거래 순환·채권 위험 전이 통합

- 세 개의 사용자 X 자료와 Bloomberg `The Circular Nature of AI Deals` 이미지를 `REFERENCE`로 분리했다. X의 수치·예상·이벤트 날짜·옵션 포지셔닝·기업별 해석과 이미지의 2026-06-08 밸류에이션/원 크기는 현재 데이터가 아니다.
- 추론 효율은 `메모리 근접성(HBM↔SRAM/온칩) × 특화도(범용↔모델 특화)`와 `저배치 latency / 대규모 batch tokens/W·TCO / hybrid prefill·KV↔decode`의 두 단계 구조로 저장했다. Cerebras·Groq·Etched·Frozen v2는 reference archetype이며 독립 benchmark가 연결되기 전 순위나 성능을 주장하지 않는다.
- AI deal map은 services·investment·hardware 범례와 hyperscaler·model lab·accelerator·cloud/neocloud·power/data center·memory/networking·vertical application 역할로 정규화했다. 노드/엣지는 역할 수준 지도이고 계약·투자금액·소유관계를 의미하지 않는다.
- 매크로 위험 전이는 `funding supply → term premium/long-end yields → credit·CAPEX → breadth·volatility → hedge assets`로 모델링했다. 2Y/10Y/30Y·FRED HY OAS·VIX·시장폭·금/BTC/DXY는 관측 가능한 입력만 소비하고, term premium·Treasury/기업채 issuance·dealer gamma·China credit는 `BLOCKED`로 노출한다.
- 향후 데이터 갱신은 `/data-refresh`와 공식 Treasury/FRED/SEC/옵션/중국 통계 source contract를 별도로 통과해야 하며, 이 reference packet만으로 `LIVE`, 현재 밸류에이션 또는 매매 행동을 생성하지 않는다. 상세 Q1–Q5와 승격 조건은 `RESEARCH-INTEGRATION-AI-INFRA-MARKET-RISK-2026-08-22.md`에 보존했다.

## 2026-08-18 v54.36 authored depth, dated evidence and 13F raw identity aggregation

- `public-data/principles/lesson-library.json`의 112개 A~O lesson과 `public-data/atlas/foundation-lessons.json`의 48개 foundation lesson은 기존 짧은 요약을 `summary`로 보존하면서 1,200자 이상 심층 원문, 직관·형식모델·workedExample·실물경제·기업·재무제표·밸류에이션·시장·관찰적용·무효화·용어·claim ID를 갖는 semantic reference 원장으로 확장됐다. 화면은 짧은 summary를 기본으로 사용하고 심층 article은 점진 공개한다.
- 160개 핵심 lesson에 연결된 dated `research-facts`와 canonical source를 dossier의 `selectedSources`/`researchFactIds`로 반영했다. 현재 runtime status artifact의 전체 427 unit은 298 `RESEARCHED`, 4 `RESEARCH_IN_PROGRESS`, 125 `RESEARCH_REQUIRED`이며, `RESEARCHED`는 dated evidence 연결을 뜻할 뿐 독립적인 사람 검토나 사용자 검증을 뜻하지 않는다.
- `public-data/atlas/current-evidence-ledger.json`은 40개 dated primary-reference entry와 38개 source를 보유하고 Atlas 자료실에 표시한다. 제품·수치·기업 목표의 범위와 caution을 함께 보존하며 current operational/production-volume/financial claim은 0건이다.
- `public-data/masters/issuer-aggregates.json`은 SEC 현재·이력 13,629개 원문 행을 manager·normalized CUSIP·share type·put/call 단위로 2,500개 집계 record로 연결한다. 268개 review flag는 issuer 변형·share class·put/call·CUSIP 형식 검토 대상으로 남고 ticker·sector·기업행동은 승격하지 않는다.
- CI가 enrichment, deterministic article/dossier/coverage builders, strict encyclopedia-depth audit, Atlas evidence ledger, Masters issuer aggregate와 focused browser gates를 실행한다. 자동 구조 인증은 사람의 source/semantic 검토와 recruited-user validation을 대체하지 않는다.

## 2026-08-18 v54.35 sequential refresh, currentness and draft-quality boundary

- 13F reference data now selects SEC EDGAR Q2 2026 filings for Berkshire, Duquesne, Fisher, Appaloosa and Baupost; Pershing Q1 and Scion 2025-Q3 remain explicit latest/stale references. The connected artifact contains 1,290 full rows, 1,387 comparison rows, 84 periods and 12,339 historical rows.
- Duquesne’s Q2 cover total and information-table total differ by $4. This is a source reconciliation mismatch, not a rounding opportunity: the Masters UI holds total-based interpretation and keeps the original SEC evidence available.
- The historical collector is checkpoint/resume-aware and marks rows already present in a partial artifact as imported rather than silently leaving them pending. Review dates and revisions are run-derived.
- The generated 160-article corpus now has non-placeholder worked-example steps and retains each article’s verification question. It remains `STRUCTURED_REFERENCE_DRAFT`; the source lesson corpora still fail the 1,200-character/semantic/worked-example certification and require direct review and user validation.
- Atlas player/product currentness is reference-only. The artifact and UI now show a seven-day review window, 40 stale-reference rows, 43 official-reference rows, and zero current numeric, production-volume, generation-specific verified, or financial claims. No current production or revenue inference is allowed from `MATURE`, `RAMP`, or `RESEARCH` labels.

## 2026-08-16 v54.33 self-guided learning flow and scoped observations

- Principles·Atlas·Masters now use a self-guided reading flow: definition → mechanism → limits → connected nodes → dated evidence → specialist analysis. The UI does not render quizzes, verification questions, simulations, or forced answer prompts.
- Source artifacts may retain question-shaped editorial fields for research/search lineage, but user-facing consumers expose declarative exploration lenses, connection chips, source-status badges, and next-route guidance instead.
- `current-observations.json` remains a shared reference layer, but each page now passes the selected principle node, Atlas relationship node, or foundation lesson's related node IDs. Unrelated S&P/VIX/FOMC/CPI/SNDK cards are not shown as if they directly support every concept; empty states explicitly direct the learner to graph/source exploration.
- Masters adds a four-step 13F reading path (operator/strategy → filing as-of → reported-row change → current price/financial verification) and an explicit blind-spot boundary for shorts, cash, private assets, derivatives, and unreported assets.
- The encyclopedic depth gate remains separate and blocked: 160 core articles still require long-form semantic fields, worked examples, direct claim sources, and user validation. This release improves the learning surface and evidence routing without claiming encyclopedia completion.

## 2026-08-15 v54.27 실제 관측값을 시장 원리·AI 시대 화면에 연결

- `public-data/knowledge/current-observations.json`을 새 SSOT로 추가했다. S&P 500/VIX 최신 공개 스냅샷, FOMC 목표 중간값·SEP 장기 중앙값·BLS CPI/근원 CPI, Sandisk Investor Day의 FY27/FY28 NBM 커버리지와 FY28~30 조정 총마진·FCF 마진 목표를 값·단위·관측일·sourceKind·sourceId·allowedUse와 함께 보존한다.
- `시장 원리`와 `AI 시대 지식 지도`가 동일 원장을 capability로 로드한다. 기본 상세 화면과 AI 기초 레슨 상세에 `실제 관측값` 카드가 표시되고, 출처 링크와 `reference-only` 경계가 함께 노출된다. 회사 목표는 현재 실적·매매 신호가 아니라 날짜가 있는 forward-looking reference로만 렌더링한다.
- 새 `ci-knowledge-current-observations-check.mjs`(v58.86부터 `ci-knowledge-corpus-check.mjs`의 current-observations 구획), repository contract, Principles/Atlas Chromium gate가 양쪽 페이지 연결·값·출처·반응형 렌더링을 검증한다. 지식 원고의 영구 정의와 시점 데이터는 계속 분리된다.

## 2026-08-15 v54.26 source-linkage closure and residual data boundary

- Atlas 기초 48개 레슨의 `sourceIds`를 모두 레코드에 직접 기입했다. 기존 18개 `sourceCoverage`는 호환·감사 매핑으로 남기되, fallback만으로 source linkage를 통과할 수 없도록 `ci-atlas-contract-check.mjs`와 QA-REL8을 강화했다.
- 이 변경 뒤 근거 레지스트리·articles·learning graph·concept manifest·route targets·coverage·research/domain dossiers를 재생성했다. 현재 160 articles, 169 sources, 274 claims, 427 coverage units, 5 관계 지도/35 nodes/31 edges가 정합성을 갖는다.
- `ci-data-refresh-audit.mjs` 기준 현재 핵심 데이터는 17 PASS, 4 WARN, 5 주간/전문영역 SKIPPED를 유지한다. missing/licensed/rights-bound 데이터는 숫자를 합성하지 않고 `PARTIAL`, `BLOCKED`, `REFERENCE`로 남긴다. 현재 전문 데이터 gap은 historical universe/corporate actions, independent quote reconciliation, official exchange breadth, earnings revisions/guidance, short interest/options flow이며 각각의 확인 원천과 해소 조건을 별도 추적한다.
- 백과사전 심층 인증은 아직 완료가 아니다. 160개 generated article은 구조화된 장문 draft로 연결됐지만, 1200자/semantic field/직접성 검토와 실제 사용자 검증은 별도 human-review gate로 남아 있다.

## 2026-08-12 KA-11~15 content-source pass and product-scope correction

- `public-data/knowledge/research-source-seeds.json` records twenty-six directly inspected official/academic source pages, and `research-facts.json` contains twenty-four claim-scoped fact records from NIST, SEC/Investor.gov, FINRA, ASML, DOE, FRED, OECD, BLS, the Federal Reserve, KRX, Google, NVIDIA, TSMC, Micron, IBM, and academic papers. The facts are attached to all 159 core article records as evidence candidates with scope, as-of, and invalidation boundaries; they do not turn every article into a completed research publication.
- Research dossier generation now maps the new source families by topic. Current artifact count is 145 canonical sources, 280 `RESEARCH_IN_PROGRESS`, 143 `RESEARCH_REQUIRED`, and 0 `RESEARCHED`; the remaining counts are intentionally visible rather than fabricated away.
- Quantitative labs, quiz, and practice-task scope is explicitly excluded by the user. Existing generated lab files are not loaded by the Atlas page, repository, or CI. The product remains an encyclopedia/reference surface focused on explanation, evidence, market transmission, and limits.

## 2026-08-12 KA-11~15 implementation boundary

- `v54.8` now contains a canonical `coverage-matrix.json` with 423 inventoried units: 111 Principles lessons, 48 Atlas foundations, 60 Principles concept guides, 95 taxonomy nodes, 50 deep branches, 19 domains, 20 players and 20 products. Inventory is not content completion.
- Every unit has a research dossier contract. Web Search was used for twenty-six directly inspected official/academic source pages, but this does not promote unrelated claims: 0 dossiers are fully researched, 280 are `RESEARCH_IN_PROGRESS`, and 143 remain `RESEARCH_REQUIRED`.
- KA-13 remains bounded: all 159 articles have unique reconstruction seeds and progressive-disclosure fields, but remain `RECONSTRUCTION_REQUIRED`; no human-reviewed encyclopedia completion is claimed.
- KA-14 has 19 structural domain dossiers covering 95 taxonomy nodes and 73 linked deep branches. The previously generated quantitative-lab artifacts are outside the requested product scope and are no longer loaded or counted. Repository capabilities now load coverage, research dossiers, and domain dossiers with per-capability fallback. CI gates cover full corpus, research dossier shape, article uniqueness, sector/domain depth, market transmission, and currentness separation. KA-16 browser/live/user certification remains open until those gates and external validation are actually completed.

## 2026-08-11 백과사전 제품 사명: 구조는 기반이고 전체 콘텐츠가 제품이다

- 시장 원리와 AI 시대 지식 지도는 `주식·경제·금융·기술 백과사전`이다. 목표는 짧은 개념 설명이 아니라 `실물경제 → 산업·기술 가치사슬 → 기업·제품 → 재무제표·현금흐름 → 밸류에이션 → 금융시장·주가 → 트레이딩 관찰·무효화`의 학습·적용 폐쇄 경로다.
- 기존 KA-00~10 ontology/graph/evidence/draft/state/renderer 작업은 순차적으로 모두 완료한다. 이를 되돌리거나 다른 지식 체계를 병렬로 만들지 않는다.
- 그 뒤 KA-11~16에서 111 Principles lessons, 48 Atlas foundations, 60 concept guides, 95 taxonomy nodes, 50 deep branches, 19 domains와 모든 세부 sector/domain/category를 전수 보강한다. 대표 카테고리 몇 개의 상세화로 전체 완료를 선언하지 않는다.
- Web Search는 링크 수집이 아니라 concept별 research dossier다. 질의·검색일·후보·채택/기각·source tier/directness·claim coverage·consensus/disagreement·invalidation·currentness와 Q1~Q5 causal framework를 남긴다.
- 159 `STRUCTURED_REFERENCE_DRAFT`는 authoring scaffold다. 사람이 검토한 고유 설명·형식 모델/rationale·worked example·case study·시장 전달·직접 출처가 없으면 완성 article이 아니다.
- 1,200자는 탈락 하한일 뿐 품질 기준이 아니다. template 반복, broad source 재사용, 검색 snippet, vendor/discovery 단독 주장, 가상 최신값, 직접 매매 지시는 실패다.

## 2026-08-10 지식 그래프 운영 원칙: 개수보다 해석 경로가 정본이다

- graph는 node/edge 수가 맞아도 endpoint가 다른 ontology를 가리키거나 component가 분리되면 실패다. 실제 export를 읽어 endpoint·component·orphan을 계산해야 한다.
- typed edge는 필드 자동 채움으로 완료되지 않는다. type·direction·condition·source가 사람이 검토한 의미와 일치해야 하며 default 추론은 migration 상태로 남긴다.
- source ID는 CI 목록에 존재하는 것만으로 충분하지 않다. renderer가 쓰는 동일 resolver에서 URL까지 해석되고 namespace conflict가 없어야 한다.
- 회사의 capability와 특정 product의 역할을 분리한다. 회사가 foundry를 운영해도 HBM 제품 자체를 foundry process node에 연결하지 않고, 회사가 여러 연구 영역을 가져도 quantum product를 photonic product로 확장하지 않는다.
- 다중 artifact는 한 개 실패가 전체 지식 페이지를 지우지 않도록 capability별 상태를 가진다. 이 구조적 성공은 심층 원고·직접 근거·학습 효과의 성공과 별도다.

## 2026-08-10 지식 백과 원칙: 필드 존재는 설명 깊이가 아니다

- `AI Era Atlas`의 사용자 노출 명칭은 `AI 시대 지식 지도`다. 내부 route ID `atlas`는 호환용 구현 식별자일 뿐 사용자 개념명이 아니다.
- 시장 원리와 AI 시대 지식 지도는 지식 백과사전이자 실제 시장 분석으로 이어지는 학습 시스템이다. 현재 시장 원리 111개 핵심 설명 필드 합계 중앙값은 325자, AI 기초 48개는 275자이며 159/159가 1,200자 core 하한 미달이다. 이들은 유용한 요약 scaffold이지 완성된 장문 원고가 아니다.
- 심층 본문은 `정의·선수 개념 → 직관 → mechanism/형식 모델 → worked example → 반례·대체 설명 → typed 관계 → 실물경제 → 산업·기업 → 재무제표 → 밸류에이션 → 시장가격/금융시장 → 트레이딩 관찰·무효화 → claim 출처·용어·회상 질문`으로 닫는다. 모든 개념에 수식을 억지로 넣지 않고 해당 없으면 이유를 기록한다.
- 30초 요약과 5분/심층 본문을 분리해 점진 공개한다. 글자 수만 늘린 반복 문장, 포괄 출처 하나의 다수 주장 재사용, 교육 원고에서 직접 BUY/SELL 생성은 깊이 통과가 아니다.
- 초보자·중급 투자자·능동 트레이더·전문가·한국 투자자·재방문·접근성·위험 회피·시간 부족 사용자의 과업을 별도 검증한다. 자동화된 persona 시나리오는 휴리스틱이며 실제 참여자 연구 전에는 `USER_VALIDATED`를 선언하지 않는다.

## 2026-08-09 full-route audit closure: contracts are part of the evidence

- A page is trustworthy only when its content, source/provenance, currentness, unavailable state, and interaction path agree. The audit therefore treats route ownership, renderer output, data lineage, source vocabulary, shell assets, and release manifests as one contract.
- `REFERENCE` and `TG-REFERENCE` are valid editorial provenance labels, but neither is a current market fact. Telegram collection failure preserves the last-known-good digest and exposes the failure boundary; it does not create freshness.
- Calendar events are session-aware data. A completed event must roll forward to the next official release, while actuals, estimates, revisions, and price reaction remain separate evidence fields.
- Missing provider data is a state, not a zero. Native setup profiles, signals, currentness labels, and AI context remain candidate/blocked/unavailable until the required inputs are present.
- Visual grouping is part of analytical quality: native theme-detail sections now share spacing and hidden-safe host behavior so summary, composition, leadership, temperature, breadth, benchmark, and insight blocks are not perceived as one concatenated claim.

## 2026-08-09 구조 보완: 전력품질·AI 사이클·분배 신호·학습 출처의 검증 경계

- AI 데이터센터 전력은 총 사용량만으로 설명하지 않는다. `IT load ramp`, peak-to-average, PCC 전압 변동, sag/swell, flicker, 주파수, 고조파, 변압기 loading·temperature, interconnection·behind-the-meter를 별도 관찰축으로 둔다. “가정용 기기가 곧바로 망가진다” 같은 피해 확정 문장은 계측·유틸리티 자료·장비 기준이 없으면 `REFERENCE`에 머문다.
- AI 인프라 수요 논쟁은 매출·주가 서사 대신 `hyperscaler OCF 가속`, GPU 임대·중고 가격, frontier lab 합산 성장, DRAM/HBM 가격·LTA 배분, credit spread·refinancing, 전력·물·부지 제약을 서로 독립된 확인 창으로 나눈다. 반증은 영업현금흐름 가속 중단, GPU 가격의 지속 하락, frontier lab 성장 정체, 실제 interconnection 지연으로 정의한다.
- 오닐식 클라이막스 탑, railroad track, 고거래량·가격 정체, 연속 상승일, 200일선 대비 과도한 확장은 매도 지시가 아니라 distribution/exhaustion 위험 플래그다. 상대강도 눌림과 200일선 지지 역시 supply-side short와 support-side pullback을 분리하고, OHLCV·RVOL·benchmark-relative-strength가 없으면 `관찰` 또는 `unavailable`로 표시한다.
- 거시·실적 캘린더는 이벤트 전후의 catalyst/risk overlay로 연결한다. 일정이 있다는 사실만으로 방향을 만들지 않고, 이벤트명·발표시각·예상/실제·revision·가격 반응·breadth/credit 확인을 함께 기록한다.
- 자료 품질은 `primary source → official company/filing → structured reference → Telegram/X discovery → inference` 순서로 표시한다. 원문이 열리지 않는 링크, 현재값 없는 제품/기업 정보, Telegram 수집 실패 결과는 자동으로 CURRENT·매매 신호·목표가로 승격하지 않는다.
- 구현 반영: `public-data/atlas/foundation-lessons.json`의 18개 누락 레슨에 공식 source coverage map을 추가했고, `src/ui/pages/atlas.js`는 이를 실제 링크로 렌더링한다. `taxonomy-node-coverage.json#relationshipModel`은 19개 도메인·95개 노드·94개 구조 edge를 제공하며, `telegram-digest.json`은 4채널 SSOT로 실패 상태와 보존 원장을 함께 표시한다. `src/ui/pages/principles.js`의 Path는 generic SEC 검색 링크 대신 레슨·노드에 매핑된 원문만 노출한다.
- 사용자 관점의 표시 원칙: 기본 화면은 학습·구조를 먼저 보여주고, 출처·원장·currentness는 접힌 details로 제공한다. 2-hop 그래프의 비선택 edge label은 숨겨 겹침을 줄이고, 하단 고정 고지와 콘텐츠가 겹치지 않도록 페이지 하단 여백과 그래프 스크롤을 확보한다.

## 2026-08-09 코드 구현 환류: Telegram 4채널 감사·공급망/전력/수급 프레임 보강

- 네 채널을 역할별로 분리했다. Aether는 일본·미국 반도체/AI 인프라·수급, Insider Tracking은 미국 속보·기업·매크로, BornLupin은 한국 반도체·브로커 노트·ESS, HANA China는 중국·대만·신흥국 공급망 discovery 계층이다. 같은 뉴스의 재전달은 독립 확인으로 세지 않는다. (2026-11-15 갱신: `aetherjapanresearch`는 2026-10-26부터 공개 미리보기를 내지 않아 레지스트리에서 퇴역했다 — `scripts/lib/telegram-channels.mjs`의 `retired`. 수집 채널은 나머지다.)
- 브라우저 공개 페이지는 실제 게시물 창을 직접 읽을 수 있었지만 Telegram 자체는 `REFERENCE / secondary`다. 라이브 재감사에서 Aether는 2026-08-07, Insider Tracking은 2026-08-03, BornLupin은 2026-08-05, HANA China는 2026-08-09 / Today가 보였다. HANA는 이번 라이브 관측에서는 `REFERENCE`로 보정하되, 게시물의 최신성이 현재 펀더멘털·신호·사실성을 보증하지 않는다. 자동 digest는 여전히 `collectionStatus=failed`인 보존 원장이다.
- 공통 프레임은 `관찰 원문/시각 → canonical ticker/theme → 독립 primary 확인 → 촉매의 가격·거래량·breadth 수용 → 무효화/신선도 만료` Q1~Q5다. 구독자 수·전달량·목표가·forwarded 숫자는 신뢰도 또는 현재값이 아니다.
- AI 인프라 논지는 총 capex만 보지 않고 `GPU workload → load ramp/peak-to-average → 전력·물·interconnection → 가동률/임대료 → OCF → 감가상각·리스·조달비용`으로 분해했다. HBM/NAND/LTA/첨단 패키징, 한국 전력·용수, 중국/대만 AI·EV·ESS도 같은 방식으로 직접 관찰과 검증 대상을 분리한다.
- 현재 유니버스에 없는 중국 기업·한국 비등록 후보는 discovery/alias 후보로만 남긴다. SCREENER_DB에 들어간 memo는 투자추천이 아니라 `무엇이 보였나 / 왜 중요한가 / 무엇으로 확인하나 / 무엇이 틀리면 무효인가 / 다음 창` 구조다.
- 자동 Telegram fetch는 이 실행환경의 외부 네트워크 단계에서 실패했다. `public-data/telegram-digest.json`은 기존 성공 시각을 보존한 `collectionStatus=failed` 상태이며, 실패한 시도를 최신 데이터처럼 표시하지 않는다. 이후 재시도에서도 4채널 source catalog와 채널별 오류 row를 유지한다.
- 상세 원장: `_context/RESEARCH-INTEGRATION-2026-08-09-TELEGRAM.md`. 연결 표면은 `scripts/fetch-telegram-digest.mjs`, `js/aio-data.js`, `js/aio-chat.js`, `public-data/user-research-digest.json` 및 관련 CI 계약이다.

## 2026-08-09 코드 구현 환류: v53.91 AI 인프라 전력 품질·셋업·자료품질 2차 통합

- 사용자 제공 자료는 `REFERENCE` 입력으로 분류했다. X 원문은 독립 추출이 되지 않아 링크/본문/이미지의 관찰을 현재 사실로 승격하지 않으며, `power2026.ai`의 전력 제약·그리드 균형 설명만 외부 참고 링크로 별도 연결한다.
- AI 인프라 수요의 공통 분석축은 총 전력량만이 아니라 `부하 램프율 → peak-to-average → 변압기 열부하/수명 → 전압 flicker·주파수·고조파 → 주변 설비·interconnection`이다. 전력 품질 피해 규모와 가정용 기기 손상 주장은 계측·시설별 자료가 없으면 미확인으로 남긴다.
- 수요 강세 논지를 깨는 관찰값은 하이퍼스케일러 영업현금흐름 가속 중단, GPU 임대/중고 가격의 지속 하락, 프론티어 랩 합산 성장 정체, 메모리 가격·LTA 배분 약화, 크레딧/리스/전력 확보가 실제 용량 증설을 막는 상태다. 이들은 `AIO_AI_INFRA_CYCLE_REFERENCE`의 invalidation과 티커 memo에 동일하게 연결한다.
- 메모리 LTA는 공급량·선급금·배분·구매자 집중도 질문으로만 사용한다. NVIDIA/Google/Amazon/AMD 구매 경쟁, LTA 위반 비용, 가격·재고·고객 커밋먼트는 독립 공시/계약 검증 전 가설이다.
- 네이티브 Screener의 `setup-profile.v1`은 rank/수익률/50·200일선 거리/RSI/RVOL/benchmark 상대강도를 이용해 `상대강도 눌림`, `200일선 부근`, `클라이막스 관찰`을 연구용 라벨로 산출한다. RVOL·benchmark 데이터가 없으면 `추가 셋업 근거 필요`로 표시하고, 절대 매매 신호·확정 패턴으로 사용하지 않는다.
- O’Neil 자료의 클라이막스 체크는 200일선 70% 이상 확장, 기록적 하루 상승폭·거래량, 8/10일 급등, 주봉 railroad-track, 상방 채널 돌파를 보조 위험 체크로만 연결한다. 충분한 일봉/주봉 OHLCV가 없으면 해당 체크는 `unavailable`이다.
- 반영 표면: `js/aio-chat.js`(Q1~Q5·전력 품질·반증 조건), `js/aio-core.js`(기술 snapshot/클라이막스 보조 체크), `src/domain/screener/setup-profile.js` 및 native screener provider/normalizer/orchestrator/UI, `js/aio-data.js`(SCREENER_DB/MACRO_KW/TECH_KW/KNOWN_TICKERS). 단위 테스트는 후보/클라이막스/빈 데이터 fail-closed를 검증한다.
- TradingView 이미지의 조건은 UI 장식이 아니라 `scripts/fetch-data.mjs`의 nullable EOD 산출(`adrPct`, `pctFrom52wLow`, `dollarVolume30d`, `dollarVolume`, `ema8/21/60`)과 `winnerFilter`에 연결했다. 일곱 조건 중 하나라도 미수신이면 `unavailable`이며, 승자 필터 통과는 매수 신호가 아니다.
- 이미지 1~9와 텍스트/링크별 관찰·통합·한계는 `_context/RESEARCH-INTEGRATION-2026-08-09.md`와 `public-data/user-research-digest.json.sourceAudit`에 보존했다. X 독립 추출 실패, 스크린샷 시점, 인터뷰 추정치는 현재 데이터와 분리했다.
- 자료의 전달력은 `evidenceHierarchy → verdict → observed/reference/inference → confirmation/invalidation/missing/next window` 순서로 AI 응답 계약에 반영했다. 전력품질은 PCC THD·sag/swell/flicker·frequency·transformer temperature/load·interconnection model을 측정값으로 요구한다.

## 2026-08-03 코드 구현 환류: v53.89 hierarchical learning and 13F adjacency closure

- Atlas의 기본 학습 경로는 `6개 기초 층 → 선택 개념 → 단일 상세`, 산업 경로는 `19개 도메인 → 95개 노드 → 기업·제품`으로 한 단계씩 좁혀진다. `deep-taxonomy.json`은 10개 AI 시대 주제·50개 고유 가지·56개 canonical anchor를 점진 공개한다.
- 심층 분류는 파운드리 세대·수율, DUV/EUV/High-NA, 전·후공정, 첨단 패키징·유리기판, 광/Photonics, Open Source/Open Weights, HBM/CXL, AIDC 전력, Cloud/Neocloud CAPEX·ROIC, World Model/Physical AI, 방산·드론·우주·Artemis를 인과 관계와 관찰 지표·오해 방지 조건으로 연결한다.
- Principles의 선택 상세는 node별 guide/lesson/path를 사용하고 관계 동사를 노출한다. 출처·연구 상태는 기본 학습 수량에서 제거하고, 필요한 경우에만 접힌 보충 근거로 읽는다.
- Masters table builder는 row index를 전달해야 하며 manager 선택 button 안에 anchor를 중첩하지 않는다. 검색 rerender 후 focus/caret를 복원한다.
- 13F 비교분기는 latest보다 과거라는 조건만으로 충분하지 않다. history index에서 실제 인접 기간을 재계산해야 하며 resolver는 stdout 출력이 아니라 canonical `filings.json`을 갱신한다. Berkshire 2026-Q1은 2025-Q4 110행과 비교되어 45개 key, 전체 1,375개 comparison row로 대사된다.

## 2026-08-02 코드 구현 환류: v53.88 learner-first content-flow closure

- Market Principles 기본 화면은 전체 원고를 먼저 나열하지 않고 `세상과 희소성`부터 `전력·후속 산업·한국`까지 7개 대분류와 하위 학습 그룹을 펼치는 Tree를 먼저 보여준다. 선택한 노드는 `public-data/principles/node-guides.json`의 60개 개별 원고에서 정의·직관·작동 원리·KPI·앞뒤 연결·실패 조건을 읽는다.
- 기존 `lesson-library.json`은 111개 레슨을 유지하되 각 레슨의 정의·메커니즘·사례·반례·검증 질문·도식을 제목별로 다시 작성했다. `scripts/build-principles-lessons.mjs`와 contract가 6개 핵심 필드의 111개 고유성을 검사한다.
- 전체 A~O 챕터/레슨은 자료실 탭으로 분리하고, source/status/evidence ID는 기본 학습 흐름에서 접힌 근거 영역으로 이동했다. Graph는 관계 라벨과 실제 hop 깊이를 렌더링하고, 데스크톱 상세 패널을 browser gate로 검사한다(좁은 화면 1열 CSS는 호환 코드이며 인수 대상이 아니다, 데스크톱 전용 R474).
- AI Era Atlas의 기본 진입은 내부 packet/evidence 현황판이 아니라 48개 Foundations 모듈 학습 지도가 되었다. `산업·가치사슬`과 `근거 자료실`은 별도 탭이며, 모듈 source ID는 근거 details 안에 둔다.
- 검증: `ci-principles-contract-check.mjs`, `ci-principles-browser-check.mjs`, `ci-atlas-contract-check.mjs`, `ci-atlas-browser-check.mjs`, `ci-six-doc-coverage-check.mjs` PASS. 현재 수치·매매 신호·검증되지 않은 기업/생산 상태는 여전히 공개하지 않는다.

## 2026-08-02 코드 구현 환류: v53.87 reference layer + freshness closure

- Market Principles는 `public-data/principles/lesson-library.json`의 A~O 111개 authored reference lesson을 실제 검색 가능한 학습 카드로 연결했다. 60개 canonical node/71개 edge/8개 path와 별도 library를 구분해 유지한다.
- Foundations 48개 module은 `foundation-lessons.json`의 authored reference copy, source IDs, Atlas node IDs, visualization frame을 연결한다. 독립 interactive visualization이나 현재 성능 수치를 임의로 만들지 않는다.
- Atlas는 19개 domain packet, 57개 structural claim, 95개 taxonomy coverage, 20개 player/20개 product currentness overlay를 연결한다. current claim은 0건이며 production/출하/수율/매출 주장은 공식 기준일 검증 전 승격하지 않는다.
- Telegram은 2026-07-28~2026-08-01 5개 채널 window와 813개 observed lineage를 `telegram-reference-window.json`으로 연결한다. promoted claim은 0건이다.
- Masters는 7개 신고주체 × 12개 filing period(84개)와 과거 70개 분기의 SEC 정보표 원문 12,525행을 연결한다. 53개 issuer/ticker/sector reference mapping은 verified security master와 분리한다.
- 사용자 화면에서는 `MATURE/RAMP/RESEARCH`와 `metadata only` 같은 내부 enum을 의미 중심 한국어 라벨로 변환하지만, 원본 상태·기준일·출처 경계는 artifact와 data attribute에 보존한다.

## 2026-08-02 코드 구현 환류: 6개 기반 문서 커버리지와 콘텐츠 확장

### v53.83 현재 연결 상태

- Foundations: 48개 short-form authored reference lesson이 `public-data/atlas/foundation-lessons.json`으로 연결되며, 각 lesson은 정의·작동 원리·예시·한계·검증 질문·Atlas node/source edge를 가진다. 독립 장문 원고와 독립 시각화는 여전히 대기 상태다.
- Atlas: 19개 domain guide가 95개 taxonomy node 화면에 연결되어 정의·작동 경로·분석 단위·핵심 병목·검증 질문·공식 출처를 제공한다. 현재 기업 수치·생산·수율·밸류에이션 주장은 승격하지 않는다.
- Principles: A~O 15개 chapter artifact와 39개 lesson이 연결되어 60개 node 전체가 최소 하나의 lesson을 가진다. 구조적 교육 콘텐츠와 현재 시장 해석은 분리된다.
- Masters: `security-master.json`이 1,102개 CUSIP·1,122개 issuer-name 정규화 대기를 fail-closed로 기록한다. 검증 매핑 0건이므로 ticker·sector·sector weight는 계속 비공개다.

- `_artifacts/SIX-DOC-COVERAGE-AUDIT-2026-08-02.md`가 6개 SSOT 문서의 설계 범위·현재 코드/data 연결·미완료 콘텐츠를 분리한다. 구조 artifact가 있다고 해서 전체 문서 원고가 완료된 것으로 집계하지 않는다.
- Atlas의 95개 taxonomy node(19개 domain)는 이제 모두 정의·가치사슬 연결·역할·KPI·실패/반대 조건을 갖춘 사용자용 설명을 렌더링한다. 20개 role-reference player와 20개 product-family도 공식 URL과 함께 연결했지만, 생산상태·기준일은 검증 전 null이며 현재 claim으로 승격하지 않는다.
- v53.81의 Atlas 참조 레지스트리는 physical AI·방산 자율화·우주 시스템·기업 AI·핵심 소재·HBM·양자·산업 소프트웨어 영역까지 확장되었고, `ci-atlas-contract-check.mjs`가 출처 ID·taxonomy ID·player edge·현재성 경계를 모두 검증한다.
- Foundations의 48개 module은 모두 정의·작동 원리·예시·한계·출처 경계와 layer별 학습 질문·개념 시각화 프레임을 갖는다. 장문 원고·수식/도해·독립 visualization은 다음 단계다.
- Principles는 희소성·생산성·돈·물가·신용·금리·채권·재정·기업·가격발견·사이클·리스크·산업 가치사슬·전력·인접 산업·한국 시장·물리 AI·방산·우주·기업 AI·핵심 소재·HBM·양자·포토닉·데이터센터 금융을 60개 node·37개 lesson·8개 path로 확장했다. 전체 A~O·약 99개 lesson 완료와 혼동하지 않는다.
- `scripts/ci-six-doc-coverage-check.mjs`는 현재 확인된 16개 binary check와 남은 범위를 함께 출력한다. `--strict`는 전체 source-document completion 전까지 의도적으로 실패한다.

## 2026-08-02 코드 구현 환류: Market Principles claim-level analysis

- `src/ui/pages/principles.js` now renders a source-grounded analysis block in each selected node detail. It resolves the node's evidence IDs to connected claim packets and shows claim ID/status/title/summary, observation bullets, and official primary-source links.
- The same block adds node-specific reading questions so the page distinguishes observation from interpretation and keeps structural, educational, and market-current claims separate.
- The shared artifact remains `REFERENCE_CONNECTED`: 12 candidate nodes, 8 candidate claims, and 15 primary sources are available; current values, valuation targets, BUY/SELL signals, and live recommendations remain blocked. Nodes without claim overlap show an explicit structural-only state.
- `scripts/ci-principles-contract-check.mjs` and `scripts/ci-principles-browser-check.mjs` now require visible claim-level analysis, `TG-C08` plus observation rendering on the storage node, and desktop 1440x900 no-overflow/no-error behavior.

## 2026-08-02 코드 구현 환류: midpoint QA release hardening

- Berkshire의 최신 연결 filing은 SEC accession `0001193125-26-226661`, 보고분기 `2026-03-31`, 제출일 `2026-05-15`다. `public-data/masters/filings.json`과 holdings artifact가 같은 latest/prior 순서를 유지하도록 게이트를 추가했다.
- 현재 SEC 정보표 전체 행은 Berkshire 90, Duquesne 70, Fisher 1,016, Pershing 11, Appaloosa 31, Baupost 22, Scion 8로 총 1,248행이다. 비교 원장은 1,377행이며 compact 화면은 68개 top rows다.
- `holdings.json`은 `allHoldings`와 `comparisons`를 별도 공개해 Masters의 전체 보유·변화 원장·Exited 필터·페이지네이션이 실제 행 데이터를 사용한다. 섹터 master가 아직 없으므로 섹터 비중은 추정하지 않고 준비 상태로 표시한다.
- Scion의 SEC submissions 기준 최신 연결 보고분기는 `2025-09-30`이며 `STALE_REFERENCE`로 명시한다. 이는 누락을 숨기지 않는 freshness boundary다.
- Principles는 선택 노드의 실제 1-hop/2-hop subgraph, 12개 핵심 개념의 정의·작동·KPI·산업 연결·실패 조건, 15·30·45분 학습 순서를 제공한다. 출처 링크는 최소 24px 타깃과 focus-visible을 만족한다(모바일은 지원 대상이 아님, R474).
- Atlas는 `DESIGN_ONLY` 등 내부 상태를 기본 화면의 사용자용 라벨로 바꾸고, 95개 taxonomy node에 개념·연결 논리·기업 역할·KPI·검증 경계를 추가했다. current metric·수율·출하·목표가·매매 신호는 여전히 공개하지 않는다.

## 2026-08-02 코드 구현 환류: SEC 13F row connection

- `scripts/collect-13f-reference.mjs` fetches the canonical SEC EDGAR filing index, primary document XML, and information-table XML for all 7 LIVE_13F managers. Cover-page entry counts reconcile to 90 Berkshire, 70 Duquesne, 1,016 Fisher, 11 Pershing, 31 Appaloosa, 22 Baupost, and 8 Scion rows: 1,248 full rows total.
- `public-data/masters/holdings.json` publishes compact top-10 rows (68), plus `allHoldings` for the 1,248 full rows. Each row retains report period, CUSIP, reported value, shares, put/call, voting/discretion fields, evidence ID, and SEC source URL. This is a reference-period artifact, not a current portfolio or trading feed.
- `scripts/collect-13f-reference.mjs` also fetches and reconciles the verified prior 13F-HR for every manager. The comparison layer contains 1,377 normalized-CUSIP + put/call + share-type rows; 68 current display rows carry prior shares/value, deltas, and reported-period change labels.
- `src/ui/pages/masters.js` now loads the holdings artifact, exposes full holdings, change filters, quarter totals, original SEC links, and an explicit sector-master preparation state. Change labels are reported-period comparisons rather than current portfolio or trading claims.
- Scion's SEC CIK `0001649339` and its latest connected filing period `2025-09-30` are explicit; the period is older than the other six Q1 2026 records and is not silently presented as current. Issuer/ticker normalization and sector mapping remain MF-05 work.
- `scripts/ci-masters-contract-check.mjs` and `scripts/ci-masters-browser-check.mjs` are the binary gates: 8 profiles, 7 verified metadata records, 7 reconciled managers and prior periods, 1,248 full rows, 1,377 comparison rows, 68 displayed rows, freshness ordering, and desktop 1440x900 rendering must pass.

## 2026-08-01 코드 구현 환류: SEC 13F reference shell

- `src/ui/pages/masters.js`와 `public-data/masters/index.json`은 8개 프로필을 등록하되 7개 LIVE_13F를 `PENDING`, Mark Minervini를 `METHOD_ONLY`로 유지한다.
- SEC filer/CIK/accession/XML/summary reconcile 전에는 holdings·reported weight·분기 action을 생성하지 않는다. 인물과 법적 신고주체를 분리하고 SEC EDGAR를 canonical source로 둔다.
- `vs12-masters`와 `scripts/ci-masters-contract-check.mjs`가 lifecycle·DOM·출처·상태·가짜 holding row 금지 경계를 검사한다. SEC 수집기와 amendment/corporate-action 정규화는 MF-01~MF-04 운영 packet으로 남긴다.

## 2026-08-01 코드 구현 환류: AI Era Atlas reference shell

- `src/ui/pages/atlas.js`와 `public-data/atlas/index.json`이 Industry Atlas·Foundations·Deep Taxonomy 세 문서를 하나의 DESIGN_ONLY reference surface로 연결한다. 현재 packet 11개, reviewed node 0개다.
- UI에는 L0~L6 taxonomy, AI-0~AI-6 curriculum track, ATLAS-00~10 source packet 상태만 표시하며 current company·shipment·yield·valuation·매매 claim은 생성하지 않는다.
- Telegram은 keyword·framework·source-link discovery로만 사용하고, official primary source + evidence ledger + review gate 전에는 CURRENT/PUBLISHED로 승격하지 않는다. `vs13-atlas`와 `scripts/ci-atlas-contract-check.mjs`가 이 경계를 실행한다.

## 2026-08-01 코드 구현 환류: Atlas P0 source packet 연결

- `public-data/atlas/source-packets.json`이 Telegram 5일 discovery packet을 23개 공식 source, 14개 claim-level evidence ledger, 12개 candidate node, 7개 candidate edge로 구조화한다. v53.81 추가분은 physical AI·방산 자율화·우주·기업 AI·핵심 소재·HBM·양자에 한정하며, current production/valuation claim으로 승격하지 않는다.
- 같은 artifact의 `taxonomyDomains`는 문서의 P0 chain을 11개 domain/55개 structural node로 연결한다. 이 레이어는 조사 inventory이며 company/current metric을 의미하지 않는다.
- 출처에서 확인한 관측값은 reference observation으로 표시하고, `REVIEWED_CANDIDATE`를 `PUBLISHED/LIVE`로 승격하지 않는다. 현재 claim·매매 신호·13F holdings·가격/수율/출하 예측은 계속 차단한다.
- `src/ui/pages/atlas.js`는 공개 research artifact를 fetch하여 source packet 상태, claim별 evidence ID와 observations, primary source 링크를 실제 페이지에 렌더링한다. `scripts/ci-atlas-contract-check.mjs`와 데스크톱 `scripts/ci-atlas-browser-check.mjs`가 11 packet/8 claim/15 source를 검증한다.
- `public-data/masters/filings.json`은 MF-01의 SEC metadata layer다. 8개 manager 중 4개는 CIK/accession/period/filedAt/information-table URL까지 확인됐고, holdings는 `holdingRowsPublished: 0`으로 유지한다. `src/ui/pages/masters.js`와 `scripts/ci-masters-browser-check.mjs`가 이 artifact를 실제 화면에서 검증한다.

## 2026-08-01 코드 구현 환류: curriculum/evidence page connection

- `public-data/atlas/foundations.json`은 `AI-ERA-FOUNDATIONS-CURRICULUM-2026-08-01.md`의 7개 레이어와 48개 고유 모듈 인덱스를 `REFERENCE_CONNECTED` 교육 데이터로 고정한다. 레이어 선언의 모듈 참조 수 55와 고유 모듈 수 48은 다른 집계이므로 계약에서 분리한다.
- `src/ui/pages/atlas.js`는 source packet과 curriculum artifact를 함께 로드하며 AI foundations 탭에서 요약 track 7개, curriculum layer 7개, module 48개를 표시한다. 자료의 교육 구조와 시장의 current claim을 같은 상태로 취급하지 않는다.
- `src/ui/pages/principles.js`는 동일한 `source-packets.json`의 candidate node → `PS-xx` source registry를 노드 카드·상세·학습 path에 연결한다. 근거가 없는 노드는 `Evidence pending`로 남기고, source link가 있을 때만 공식 문서 URL을 노출한다.
- `ci-atlas-contract-check.mjs`, `ci-principles-contract-check.mjs`, `ci-atlas-browser-check.mjs`, `ci-principles-browser-check.mjs`가 데이터 개수·publication boundary·데스크톱 Chromium 연결을 이진 계약으로 검사한다.

# AIO Screener -- 기술 지식 베이스 (Knowledge Base)

> **목적**: 대화/작업 중 발견한 기술적 인사이트를 축적하여, 새 대화에서 같은 것을 재발견하는 비효율을 제거.
> BUG-POSTMORTEM이 "무엇이 고장났나"를 기록한다면, 이 파일은 "어떻게 동작하는가"를 기록한다.
>
> **환류 규칙 (R26)**: 새 인사이트 발견 시 이 파일에 추가. 반복 패턴이면 RULES.md 규칙 승격 검토.
> **카테고리**: API, 브라우저, Chart.js, DOM/CSS, JS 패턴, 데이터

## 2026-07-28~31 Telegram 3채널 시장 문맥 교차검증 (2026-07-31)

> 범위: `@insidertracking`, `@aetherjapanresearch`, `@bornlupin` 공개 채널의 2026-07-28 00:00 KST 이후 메시지. 브라우저 표본 642건과 공개 미러 1,738건을 분리 집계했다. Telegram은 아이디어/속보 계층이며, 수치·결과·일정은 Fed/BEA/BLS/BOJ/기업 IR 1차 소스로 재확인하기 전 현재 판단 근거가 아니다.

### 확인된 공통 축

- **Fed**: 7월 29일 FOMC는 3.50~3.75% 동결, 9대3 표결이며 3명은 25bp 인상을 선호했다. “매파적 동결”은 해석이고, 실제 다음 인상 여부는 확정 사실이 아니다. 다음 정례회의는 9월 15~16일, 7월 의사록은 8월 19일이다.
- **미국 물가/성장**: BEA의 7월 30일 발표에서 6월 PCE YoY 3.7%, core 3.3%, MoM -0.1%/+0.1%, 2분기 실질 GDP 연율 1.5%가 확인됐다. 기존 FRED LKG의 5월 PCE 4.1%/3.4%와 섞으면 안 된다.
- **AI capex/수익화**: Microsoft Azure +43%, Meta 매출 +28%와 2026 capex $130~145B는 AI 인프라 수요를 확인하지만, Meta FCF $0.784B처럼 capex·현금흐름 부담도 동시에 확인한다. `AI 수요 강함`과 `모든 AI 주식의 현금흐름 우호`는 같은 명제가 아니다.
- **메모리/반도체**: 3채널의 최대 빈도 축은 메모리·반도체였지만, 공급부족·가격·포지셔닝 주장은 업계/브로커 견해가 섞여 있다. 가격(P), 출하/가동률(Q), capex/depreciation/capital을 분리해서 실적과 공시로 확인한다.
- **한국 시장**: 7월 29~31일 급락·반등과 사이드카 관련 메시지가 집중됐다. 미국 완료 종가와 한국 장중 지수를 같은 일별 행에 넣지 않고, 장중은 라이브 세션·차트 일별값은 직전 완료 종가로 분리한다.
- **일본/BOJ**: 7월 30~31일 회의/Outlook 일정은 확인됐지만, 7월 31일 오전 수집 시점에는 결과 발표 전이었다. 일정과 결과를 혼동하지 않으며, 결과는 BOJ 공식 발표 후 갱신한다.
- **지정학·유가·중국/무역**: 빈도는 높지만 재전송·단일 출처 속보가 많다. 방향성 내러티브보다 WTI/DXY/금리/신용스프레드의 동시 반응과 공식 발표를 우선한다.

### 향후 확인 일정

- 8월 4일 미국 JOLTS·무역, 8월 7일 미국 고용, 8월 10일 BOJ Summary of Opinions, 8월 12일 CPI, 8월 13일 PPI, 8월 19일 FOMC 의사록, 8월 26일 미국 GDP 2차 추정·7월 PCE, 9월 15~16일 FOMC, 9월 17~18일 BOJ.
- Apple 배당 record date 8월 10일/pay date 8월 13일은 기업 IR에서 확인됐다. Telegram의 부품·메모리 파급 주장은 별도 공급망 증거가 필요하다.

### 스크리너 적용 원칙

- 모든 라우트의 “최근/현재” 뉴스 문맥은 서버 `kst-0800-completed-24h` 컷을 공유한다. 라이브 시세는 공통컷 위의 세션 라벨 오버레이이며, 페이지별 독립 날짜창을 만들지 않는다.
- FRED 서버 실패/LKG, BEA 현재 발표, BLS 관측은 서로 다른 evidence family다. LKG 존재는 개인 FRED 재시도를 막지 않으며, fetch time을 observation time으로 표시하지 않는다.
- Telegram 빈도는 관심도/내러티브 밀도이지 확률이나 사실 신뢰도의 대용물이 아니다. 중복 메시지와 독립 출처 수를 분리하고, 기업 실적·정책 결과·거시 수치는 1차 소스와 맞을 때만 현재 데이터로 승격한다.

## 2026-07-28~08-01 Telegram 5일 설계 연구 패킷 (2026-08-01)

### 2026-08-01 1차 출처 대조와 저충실도 경계

> 상세 원장: `_artifacts/telegram-primary-source-reconciliation-2026-08-01.md` 및 `_artifacts/market-principles-low-fi-validation-2026-08-01.md`

- Kioxia의 다년 LTA·매출 가시성, Kioxia/Micron의 추론·SSD·메모리 제품 연결, Microsoft/Meta/Oracle의 AI 인프라 비용·CAPEX, Fed의 유가→물가·금융여건 경로, METI의 일본 공급망 resilience는 **좁은 명제** 수준에서 `REVIEWED_CANDIDATE` 또는 `PARTIAL`로 대조했다.
- 고객집중 리스크, earnings surprise→positioning/forced flow, 전체 NAND/HBM 수급·가격·yield, 특정 기업 수혜는 공식 1차 출처가 부족해 `NEEDS_REVIEW` 또는 차단 상태다. 기업 발표를 산업 전체 사실로 일반화하지 않는다.
- 저충실도 MVP 입력은 12개 node로 제한하고 Tree=계층, Graph=인과, Path=학습 순서를 분리한다. 실제 브라우저의 3-click·데스크톱 overflow·deep-link 검증은 `LF-6`로 남겨 두며, `MP-00/KG-00` 승인 전 구현하지 않는다.
- 전체 결과는 `REFERENCE/DISCOVERY`이며 `PUBLISHED/LIVE/Trading Score/13F`로 승격하지 않는다. 13F는 SEC EDGAR pipeline을 계속 별도 유지한다.

> `_artifacts/telegram-5d-research-packet-2026-08-01.md`에 상세 기록. 기존 정식 rolling lineage는 3채널(`aetherjapanresearch`, `insidertracking`, `bornlupin`)만 포함하며, 조사 창 경량 관측은 235/465/113건이다. `survival_DoPB`는 2건으로 희소하고 `Onionfarmer`는 최신 관측이 2026-07-21이라 이번 창에서 stale이다. 5개 채널 전수 완료로 가장하지 않는다.

- 반복 framework 후보: 병목 이동, LTA·선급금·customer concentration, AI CAPEX·FCF·credit, 실적과 기대치·positioning 분리, 지정학·유가→금리 경로, correct-task 기준 AI 원가, 일본 장비/부품 공급망, inference→storage 수요.
- 이 결과는 `REFERENCE/DISCOVERY`이며 시장 원리·AI Atlas의 candidate node/edge/question 생성에만 사용한다. 수율·출하·CAPEX·가격·목표가·속보는 공식 IR/공시/정부/학술 원문으로 재검증 전 승격하지 않는다.
- 재사용 방지 규칙: Telegram 출처를 13F 보유내역, Trading Score, LIVE signal, current company fact로 사용하지 않는다. 13F는 SEC EDGAR 별도 pipeline이다.

### 2026-08-01 구현 환류: `#principles` 시장 원리 MVP

- `src/ui/pages/principles.js`에 12개 노드·17개 엣지·7개 레슨·2개 Path를 구조화했다. Tree는 계층, Graph는 관계, Path는 초보자 순서를 담당하며 같은 콘텐츠를 세 화면에서 재사용한다.
- 각 노드/레슨은 `sourceUrl`, `status`, `reviewedAt`을 갖고, `REFERENCE` 성격을 유지한다. Telegram 후보 주장은 원문 1차 출처 확인 전 현재 수치·매매 신호·13F로 승격하지 않는다.
- 브라우저 구현의 데이터 경계는 `data-live-price`, 목표가, BUY/SELL, SEC 13F를 포함하지 않는 것으로 고정했다. 13F는 향후 SEC EDGAR 전용 라우트/파이프라인에서 별도 검토한다.
- 네이티브 라우트 추가 시 `routes.js` → `vertical-slices.js` → `bootstrap.js` → `aio-core.js` → `golden/owner` → `sw.js` → 정적 계약 검사 순으로 동기화한다. `node scripts/ci-principles-contract-check.mjs`를 구현 회귀 게이트로 유지한다.

---

## v51.80 Portfolio UX: 기록을 분석으로 바꾸는 루프 (2026-07-01)

### PF-UX-I. 포트폴리오 페이지의 핵심 가치는 "보유 현황"보다 "의사결정 개선"이다
- 사용자는 티커/수량/평단을 입력한 직후 자기 포트폴리오를 분석하고 싶어 한다. 따라서 AI 진입점은 글로벌 채팅에만 있으면 부족하고, 포트폴리오 페이지 내부에 있어야 한다.
- 좋은 포트폴리오 UX는 `입력 -> 현재 상태 -> AI 분석 -> 매매 복기 -> 다음 규칙/학습 과제` 흐름을 한 화면에서 닫는다.
- 복기 노트는 live market data가 아니라 user-supplied context다. AI 답변은 노트를 근거로 삼되, 현재 가격/뉴스/지표처럼 취급하면 안 된다.

### PF-UX-II. AI 답변은 P&L 평가보다 의사결정 품질 평가가 먼저다
- 손익이 좋았는지보다 ①진입 근거가 명확했는지 ②손절/무효화 기준이 있었는지 ③포지션 크기가 적절했는지 ④감정과 사실을 분리했는지 ⑤다음에 반복할 규칙이 생겼는지가 더 중요하다.
- 사용자가 "내 보유 종목 분석"을 누르면 전체 포트폴리오, 선택 종목, 최근 복기 노트, 백테스트 결과가 서로 다른 evidence layer로 들어가야 한다.
- UX regression gate는 DOM 존재만 보지 말고, AI 패널 context forcing, prompt injection, local journal storage, reflection prompt contract를 함께 확인해야 한다.

## v51.79 Portfolio Visualizer식 백테스트 결과 계약 (2026-07-01)
> 출처: Portfolio Visualizer Backtest Portfolio 페이지 직접 점검, AIO portfolio 페이지 비교

### BT-I. 백테스트는 "현재 보유 상태"가 아니라 "가정 기반 시간 경로"다
- 입력 계약은 초기 금액, 기간, 현금흐름, 인플레이션/인출, 리밸런싱, 레버리지, 배당 재투자, 벤치마크, 자산별 배분을 명시한다.
- AIO는 현재 단계에서 현금흐름/세금/수수료/레버리지까지 구현하지 않고, 월말 가격 기반 장기 경로와 리밸런싱 규칙을 명시한 `Portfolio Backtest Lab`으로 분리한다.
- 사용자에게는 live holdings/P&L과 historical simulation을 같은 판단 근거로 섞지 말고, 서로 다른 evidence layer로 보여줘야 한다.

### BT-II. 결과 표는 성과 요약 하나로 끝나면 안 된다
- 핵심 결과 묶음: performance summary(CAGR, stdev, best/worst year, MDD, Sharpe, Sortino), active risk(active return, tracking error, information ratio, benchmark correlation), risk metrics(beta/alpha, VaR/CVaR, capture), growth path, annual/monthly returns, drawdowns, stress/rolling context, attribution.
- AIO v51.79의 최소 계약은 `monthlyRows`, `annualRows`, `drawdowns`, `components`, `performance`이며 visible table은 `Performance Summary`, `Annual Returns`, `Worst Drawdowns`, `Return / Risk Attribution`을 같은 모델에서 렌더링한다.
- 드로다운은 단순 MDD 숫자가 아니라 Start, trough/end, recovery by, recovery months, underwater period를 보여줘야 실제 운용 리스크가 해석된다.

### BT-III. 회귀 방지 포인트
- factor ranking, ticker snapshot, 현재 손익률, 스크리너 점수는 portfolio backtest가 아니다. construction, holding path, rebalance, benchmark, assumptions가 있어야 백테스트로 부른다.
- AI 포트폴리오 컨텍스트는 마지막 성공 모델만 요약하고, 엔진 미실행/실패 상태를 추정으로 채우지 않는다.
- Runtime CI는 UI ID, 엔진 모델명, 월간/연간/드로다운/active risk 필드, deterministic test, AI context linkage를 동시에 확인해야 한다.

> **방법 주의 (v57.79)**: 여기부터 "DC 규제 전환 + 온사이트 발전"까지의 PT-* 패러다임과 2026-04~06 인사이트 블록은 각 출처·기준일 시점의 참고 기록이며 현재 주장이 아니다. 그 안의 "현재" 수치·판정은 당시 값이다.

## 🧠 v51.09 브리핑 통합 3개 패러다임 (2026-06-22)
> **출처**: 2026-06-22 미국 장 전 브리핑 8포인트 + BROS Minervini VCP 차트

### PT-I. 이중 안전망 동시 해소 = 구조적 리스크온 [Q2 패러다임 전환]
- **기존 틀**: US-이란 긴장 vs BOJ 금리인상 = 투자자가 처리해야 할 2개의 독립 꼬리위험.
- **새 틀**: 두 위험이 같은 주에 동시 해소(이란 60일 로드맵 확정 + BOJ 비둘기) → 단순 합산이 아닌 "이중 안전망" = 글로벌 레버리지 해제 위험 구조적 제거.
- **인접 파급**: 엔캐리 청산 2024.08 시나리오 재현 확률 대폭 하락 → 신흥국 외환·한국 수급 안정에 간접 기여. WTI $75 이하 = 추가 인플레 완화 보너스.
- **핵심 논쟁**: BOJ 스탠스 재전환(2026 하반기 인상 재개) 시 즉각 역전 가능 → 정기 재확인 필수.

### PT-II. 메모리 리더십 = 사이클주 → 성장주 리레이팅 [Q2 패러다임 전환]
- **기존 틀**: SK하이닉스 = 메모리 사이클주 밸류에이션(PBR 1~2x 등락).
- **새 틀**: HBM AI메모리 리더십 프리미엄 → SK하이닉스 시총이 삼성전자를 역전. 메모리 = AI 인프라 핵심 부품 공급자 = 구조적 성장주 재분류.
- **인접 파급**: HBM 공급망(AMAT/LRCX 장비, 소재주)도 사이클주→성장주 재평가 대상. LRCX/AMAT를 사이클 밸류에이션으로만 보면 저평가.
- **핵심 논쟁**: HBM 공급 과잉(MU 후발 추격 성공) 시 프리미엄 수렴 역전.

### PT-III. 정치 헤드라인 ≠ 실제 리스크: ASML EUV 사례 [Q4 구조적 논리]
- **구조적 논리**: 루턱 상무장관의 EUV 비난 = 정치적 포지셔닝. 실제 규제(ASML EUV 미반출 공식 확인)와 분리해서 읽어야 함.
- **일반화 원칙**: 수출통제 헤드라인이 나올 때마다 ①실제 제품 반출 여부 ②기존 라이선스 변경 여부 ③기업 공식 확인을 3단계로 확인. 헤드라인 노이즈로 오버프라이싱된 리스크 = 역매수 기회.
- **핵심 논쟁**: 향후 ASML 신규 라이선스 차단 조치 시 실제 리스크로 전환 가능.

---

## 🧠 v51.13 브리핑 통합 3개 패러다임 (2026-06-23)
> **출처**: 2026-06-23 미국 증시 브리핑 (insidertracking) + Market Summary

### PT-IV. 섹터 리더십 이전 — 순환매 패러다임 [Q2 패러다임 전환]
- **기존 틀**: S&P 강세 = 메가캡 기술주(M7) 주도. 대형성장주 비중이 클수록 유리.
- **새 틀**: 은행주·소형주 ATH(러셀2000 3,000선 시도) + 대형기술주 상대 약세. GS 경기침체 확률 15%로 하향이 촉매. 경기민감·금융·소재로 자금 이동.
- **분기점**: JPM 분기말 $1,650억 매도 + HF 레버리지 5년래 최고 = 단기 조정 가능. 순환매가 지속 또는 일시 되돌림 여부가 핵심 변수.
- **인접 파급**: KBW 은행주 ETF·IWM(러셀2000)이 선행 지표. M7 상대 성과 하락 지속 시 인덱스 리밸런싱 수요도 촉매.
- **발견 버전**: v51.13 | 2026-06-23

### PT-V. AI 투자 계층 이동 — GPU 독점 → 인프라 계층 확산 [Q4 구조적 논리]
- **구조적 논리**: 1차 AI 투자 사이클(GPU·데이터센터)이 성숙 단계 진입 → 2차 인프라 계층(광통신·메모리·안전·물리AI) 수혜 가속.
- **실증 사례**: ①CRDO Evercore PT$325·Stifel PT$350(광통신 AI 연결) ②Micron+Anthropic AI 메모리 아키텍처 공동개발(메모리) ③NVIDIA HALOS(물리AI 안전) ④유럽 35개 AI 팩토리 90%+ NVDA 인프라(소버린AI 생태계).
- **인접 파급**: ALAB·MRVL(광통신 스위칭), COHR·LITE(광학 부품), MU·SK하이닉스(AI 메모리), VRT·EATON(DC 전력). GPU에서 2-3단 아래 공급망이 재평가 대상.
- **핵심 논쟁**: 하이퍼스케일러 Capex 삭감 시 2차 계층 동반 하락 가능.
- **발견 버전**: v51.13 | 2026-06-23

### PT-VI. 이란 리스크 재프라이싱 — 지정학 프리미엄 → 공급 과잉 우려 [Q3 핵심 논쟁]
- **기존 틀**: 중동 긴장 = 유가 상방 압력. 이란/호르무즈 위기 프리미엄 = $5-15/bbl. (당시 범위. 2026-10 북마크 기준 추정치는 +$16 안팎까지 넓어져 고정 범위로 쓰지 않는다 — 실제 물동량 지표와 함께 역산)
- **새 틀**: 미 재무부 60일 일반면허 발급(이란산 원유 판매 허용) → 전쟁 프리미엄 대부분 제거. WTI $74.82(-2.32%). 시장이 "공급 부족 우려" → "공급 과잉 가능성"으로 관심 이동. SPR 1983년 이후 최저(추가 방출 여력 제한은 유가 하방 완충).
- **Bull**: 이란 협상 지속 + 유가 안정 = 인플레 완화 + 소비 여력 + 위험선호.
- **Bear**: 협상 불발(이란 핵 프로그램 신규 약속 없다 반박) + SPR 저점 + OPEC 생산 변수.
- **발견 버전**: v51.13 | 2026-06-23

---

## 🧠 v50.15 텔레그램 통합 4개 패러다임 (2026-06-08)
> **출처**: @insidertracking · @aetherjapanresearch · @bornlupin (2026-06-01~08 일주일치, 공개 t.me/s 프리뷰)

### PT-I. NVIDIA 한국 소버린 AI 인프라 동맹 — 메모리 넘어 "AI 팩토리 운영자"로
**통찰**: 젠슨 황 6/8 방한으로 한국 AI 밸류체인 전 계층 동맹 동시 발표 — SK하이닉스(차세대 메모리 다년 공동개발+Vera CPU 탑재), 삼성전자(HBM4/SOCAMM+HBM4E·파운드리·Groq 4-8nm), **네이버(1GW AI 팩토리: 55MW 2027 상반기→200MW 2027-28, $50-60B capex, 소버린 AI B2B 전환·5년 매출 20조 목표)**, SKT(DSX), 현대차(AV). 핵심은 네이버가 "자산경량 플랫폼→자본집약 AI 인프라 운영자"로 전환 = 비미국 소버린 AI 수요를 NVIDIA 스택으로 흡수.
**파급**: 한국 메모리 3사는 단순 부품공급사가 아닌 NVIDIA 로드맵 공동설계 파트너로 격상. 네이버는 구글 경쟁압을 NVIDIA 동맹으로 방어, 2030 매출 40-50조 전망. 소버린 AI = 신규 TAM 레이어(에너지→칩→인프라→모델→앱 5계층).
**관련**: PT-J(메모리 제약), SCREENER_DB 005930.KS/000660.KS/035420.KS/005380.KS
**발견 버전**: v50.15 | 2026-06-08

### PT-J. 메모리 = AI 인프라 확장의 1차 제약 (컴퓨트 아님) — CLSA/NH 리레이팅
**통찰**: CLSA "컴퓨트가 아니라 메모리가 AI 스케일링의 1차 제약" → 삼성 40만→54만/SK하이닉스 252만→370만/마이크론 $970→$1,320 목표 상향. 서버 DRAM +45%/+55%(26/27), DRAM 재고 역사적 저점 2-3주, HBM 블렌디드 ASP +30%. Meritz NVL72: SOCAMM2 192→96GB 축소에도 총 DRAM 주문 +10-20%(96GB 6배·Vera Rubin 우선) = 모듈 용량 축소가 곧 수요 감소가 아님.
**파급**: 메모리는 "사이클 산업"에서 "AI 인프라 구조적 병목"으로 재분류. ASP 상방이 공급사 마진 레버리지화. v49.99 PT-G(ASP 초급등) 연장선이나 이번엔 "용량 mix 변화 ≠ 수요 둔화" 오독 주의 프레임 추가.
**관련**: PT-G(ASP 사이클), PT-I, SCREENER_DB MU/SK하이닉스/삼성
**발견 버전**: v50.15 | 2026-06-08

### PT-K. "포지셔닝 청산 vs 구조적 전환" 진단 프레임 (6/5 셀오프)
**통찰**: 6/5 S&P -2.6%·나스닥 -4.2%·SOX -10% 급락은 5월 NFP 172K(예상 85K 상회)→2Y +12bp 4.17% 금리 쇼크가 트리거. JPM 진단: "AI 트레이드 + 이란 매크로 트레이드가 동시 청산된 **포지셔닝 언와인드**이지 구조적 금리 변곡 아님". 골드만은 2026 인하 전망 철회. 급락 시 "구조 훼손 vs 과열 포지션 정리"를 구분하는 게 핵심.
**파급**: 셀오프 대응은 (1)펀더멘털 훼손인지 (2)레버리지/포지션 청산인지 진단 후 분기 — 후자면 선별 매수(JPM: SPE/리더/중국AI/클라우드). 강한 고용=인하 후퇴=듀레이션·고밸류 성장주 단기 압박이나 AI capex 사이클 자체는 불변.
**관련**: AIO_SCENARIO_REGISTRY, NARRATIVE_ENGINE 레짐 분류
**발견 버전**: v50.15 | 2026-06-08

### PT-L. AI 에너지 수요 곡선 — 에이전트가 추론 전력을 50배로 (JPM)
**통찰**: DC 전력 485TWh(2025)→950TWh(2030) 2배. 동인은 단순 검색이 아니라 에이전트 워크플로/영상생성/상시 AI(추론수요 75-85%). 쿼리당 전력: 텍스트 0.24Wh→추론 1Wh→**에이전트 50Wh**. 2026-30 capex $3.9조 중 ~20%($780B) 에너지. 병목: 메모리·전력망 연계(4-5년)·가스터빈(2030+)·변압기.
**파급**: AI 효율 30-40%/년 개선에도 워크로드 복잡도 상승이 총수요를 끌어올림(efficiency paradox). 수혜 EMEA: Legrand/Schneider/Siemens Energy/Prysmian/ASML/Infineon. 전력=AI 다음 병목(실리콘 아님) 테제 강화 — KR power-grid 테마 직접 연결.
**관련**: KR_THEME_CATALYSTS power-grid, v48.87 PT(AIDC ESS)
**발견 버전**: v50.15 | 2026-06-08

### PT-M. ASIC 쓰나미 + 수요-공급 갭 = 구조적 메모리 부족 (Mizuho 프레임)
**통찰**: Mizuho — Google TPU 8-10배(2028), 출하 4.3M(26)→35M(28). 핵심 프레임은 **수요 증가율 >> 웨이퍼 투입 증가율**: DRAM 수요 +27%/+24%(26/27) vs 웨이퍼 +10%/+6%, NAND 수요 +18% vs 웨이퍼 -5%→+3%. 이 갭이 "사이클성 부족"이 아닌 **구조적 부족**을 만든다. AVGO TPU/인프라 TAM $600B+(28), HBM 시장 $246B(28). WSTS도 메모리 +250% $800B+(26) 동조. Musk "미국 대형 메모리 팹 부재(마이크론 아이다호 ~28·NY 29-30)=수요 못 따라감"이 공급측 제약 보강.
**파급**: 메모리 강세론의 정량 근거 = 수요·공급 증가율 격차. ASIC(AVGO)가 GPU 대비 생산성 우위로 TPU 물량 폭증 → HBM/DRAM 수요 이중화. 추천군 AVGO/MU/SNDK/STX/WDC. PT-J(메모리 1차 제약)의 정량 백본.
**관련**: PT-J, PT-I, SCREENER_DB AVGO/MU/SNDK
**발견 버전**: v50.15 | 2026-06-08

### PT-N. "노이즈 셀오프 vs 펀더멘털" 진단 — SOCAMM 오독 사례 + AVGO "beat but fell"
**통찰**: 6/4-5 반도체 급락(SOX -10%)의 트리거는 "NVIDIA가 SOCAMM2 용량 192→96GB 축소" 내러티브였으나, **SemiAnalysis 창업자 Dylan Patel이 직접 "TMT Breakout이 사적 메모를 오독했다"고 정정**. 실제(Meritz/한투/Daeshin): 96GB 모듈 6배 확대로 총 LPDDR 수요 +10-20%, 공급 180→290B Gb 불변, 설계/기판 불변 = 수요둔화 아닌 mix 변화. 동시에 **AVGO는 Q3 매출 $221.87B(+47.9%)·Q4 가이드 $294B로 컨센 상회했으나 "높아진 기대치 하회"로 -12.6% 하락**(Morgan Stanley는 오히려 TP $485→$502 상향, FY27 AI >$100B). 두 사례 모두 "펀더멘털 훼손 ≠ 주가 하락".
**파급**: 급락 진단 체크리스트 — (1)1차 소스 확인(오독·왜곡 여부) (2)펀더멘털 vs 기대치 괴리 (3)포지셔닝 청산(JPM: 콜옵션 정점·레버리지 70%ile)인지. 셋 다 "구조 훼손 아님"이면 노이즈 셀오프=선별 매수. PT-K(포지셔닝 청산)의 종목 단위 적용판.
**관련**: PT-K, 뉴스 surface 검증 정책(AIO_NEWS_SURFACE_CONTRACTS), SCREENER_DB AVGO/삼성/SK하이닉스
**발견 버전**: v50.15 | 2026-06-08

---

## 🧠 v49.99 5개 패러다임 전환 (2026-05-31 텔레그램 채널 통합)
> **출처**: @aetherjapanresearch · @insidertracking · @bornlupin (2026-05-24~31 일주일치)

### PT-G. 메모리 ASP 초급등 사이클 — 공급 제한이 아닌 구조적 수요 부족
**통찰**: Q2 DRAM ASP QoQ +50~60%, NAND ASP QoQ +75~100% (Susquehanna). SK하이닉스 고객 수요 충족률 50% — 이는 단순 공급 부족이 아닌 "HBM 팹 전용 전환으로 범용 DRAM 생산 의도적 축소" 결과. LTA 선지급(MS→삼성 $10B+)이 공급 희소성을 구조화.
**파급**: MU 목표가 $1,750 (Susquehanna, 기존 $600), SNDK $3,250 (기존 $2,000), DELL $700 (기존 $138). KB증권 SKH 목표가 380만원 (기존 300만원). 메모리 = 가격 결정권 전환 완료 신호.
**관련**: PT-B(메모리 LTA), PT-D(역SaaS), SCREENER_DB MU/SNDK/SKH/삼성
**발견 버전**: v49.99 | 2026-05-31

### PT-H. AI 서버 수요 = 메모리 희소 자원화 (Dell 실적 실증)
**통찰**: Dell FY1Q27 AI 서버 매출 $16.1B, 총매출 $43.8B (+88% YoY). CEO가 명시한 공급 제약 우선순위: ①NAND ②DRAM ③CPU ④HDD. GPU(NVDA)보다 메모리·스토리지가 오히려 더 강한 병목. "AI 가속기 수요 ≠ 메모리 수요"라는 분리 프레임 확인.
**파급**: AI 서버 사이클에서 NVDA·AMD보다 MU·SNDK·SKH가 상대적 희소성 우위. HDD(WDC·STX)도 4위 제약으로 재부각. CPU(INTC·AMD) 서버 수요 구조적 유지.
**관련**: PT-C(에이전틱 AI = CPU 필수재), PT-E(BootDrive), SCREENER_DB DELL/MU/WDC
**발견 버전**: v49.99 | 2026-05-31

### PT-I. 메모리 TAM 재산정 — 에이전틱 AI가 구조적 수요 트리거
**통찰**: TrendForce 2026E 메모리 TAM $889.3B (기존 추정 $551.6B에서 상향). 2027E $1.28T+. JP모건 독자 추산 2028E $1.7T. 에이전틱 AI 오케스트레이션이 "대기 상태 메모리" 수요를 폭발적으로 증가시키는 구조. 키옥시아 UBS 매수 개시, 목표 79,000엔 — "NAND 가격 6분기 상승 후 2027Q3 정점" 전망.
**파급**: 메모리 사이클 정점이 2027Q3로 밀림 → 현재는 초입 국면. 에이전트 AI 도입 가속 = 중국 점유율(DRAM 6→8~11%, NAND 12→16%) 확대에도 TAM 자체가 커져 공존 가능.
**관련**: PT-A(추론 칩), PT-C(에이전틱 AI), SCREENER_DB Kioxia/MU/SNDK
**발견 버전**: v49.99 | 2026-05-31

### PT-J. NVDA 베라 루빈 2H26 출하 + Windows PC 진출 — 수요 사이클 연장
**통찰**: 폭스콘 CEO 베라 루빈 2H26 출하 낙관. Computex GTC 타이페이에서 젠슨 황 기조연설 + Windows PC 진출 공식 발표 예정(MS 서피스·DELL 협력). 콴타 "AI 시장 계단식 성장, 2030년까지". 젠슨 황 2026년 매출 성장률 ~100%, 2027년도 동등 규모 전망. MLCC 가격 급등 — 전자부품 가격 인상 도미노 시작.
**파급**: 린스에쿼티 단기 $250 근접 전망. Computex 촉매로 PC OEM(DELL·HPQ)·부품(MLCC 공급사)·패키징(폭스콘·콴타) 동반 상승 가능. Vera Rubin = Blackwell 교체 사이클 → CoWoS·HBM3E 수요 2차 급증.
**관련**: PT-F(CapEx 1조), SCREENER_DB NVDA/DELL/폭스콘
**발견 버전**: v49.99 | 2026-05-31

### PT-K. 중동 지정학 리스크 재부상 — 호르무즈 + 에너지 공급 위협 복합
**통찰**: Trump-Iran MOU 불승인(NYT) + 이란 미사일 보트 "27 Rajab" 공개(700km 크루즈 미사일) + 오만 해안 이란 기뢰 300kg 발견 + 이스라엘-레바논 공습. EU가 러시아 원유 가격 상한 일시 동결 검토. 이란-미국 합의 서명 임박과 모순적으로 공존하는 군사 활동 = 협상 레버리지 극대화 전술.
**파급**: 호르무즈 봉쇄 리스크 = WTI 즉각 급등 트리거. 에너지 인프라(XOM·CVX·MRO) + 방산(LMT·RTX·NOC) 헤지 포지션. EU 러시아 제재 완화 검토 = 유럽 가스 가격 안정화 변수. 테헤란 증시 은행주 강세 = 합의 가능성 내재 신호.
**관련**: MACRO_KW '호르무즈', '이란 핵합의', SCREENER_DB XOM/CVX/LMT
**발견 버전**: v49.99 | 2026-05-31

---

## 🧠 v48.71 3개 패러다임 전환 (2026-05-02 /integrate)

### PT-D. 스토리지/메모리 "역SaaS" 재분류 (Melius/DA Davidson 수렴)
**통찰**: SaaS가 구독 모델로 PE 배수 10→25배 달성 → 메모리/스토리지 SCA(구독형 공급계약) 구조 도입 시 동일한 밸류에이션 방법론 적용 가능. "역SaaS"는 하드웨어가 소프트웨어 밸류에이션 방법론을 역으로 적용하는 현상.
**파급**: SNDK RPO $42B+ = 잠금 수익. WDC/STX HAMR = 마진 성장주 수준. DA Davidson MU FY30 $393B 경로 = 5년 SCA 복리 성장. G1-G4 계층별 가격 차별화 = 수익성 제고.
**관련**: PT-B(메모리 LTA), §74, §80, §83, SCREENER_DB MU/SNDK/WDC/STX
**발견 버전**: v48.71

### PT-E. BootDrive — AI 서버 OS 드라이브가 독립 성장 카테고리로 분리 (JPM/SIMO)
**통찰**: AI DC 서버에서 NVMe OS 드라이브(BootDrive)가 eSSD와 별개의 독립 성장 슬롯으로 분리. NVIDIA BlueField-4 NIC에 내장 의무화 → 서버당 신규 소켓 + ASP 2배+. SIMO = 팹리스 구조로 운영 레버리지 극대화.
**파급**: SIMO $30M → 2026E $160M/2027E $375M. DC SSD 비중 12%→19% 구조 전환 확인. "HDD vs SSD 제로섬" 프레임 폐기 — NL HDD(+16%YoY)와 eSSD(+134%YoY) 공존.
**관련**: §79, SCREENER_DB SIMO, TECH_KW 'BootDrive', 'BlueField-4'
**발견 버전**: v48.71

### PT-F. CapEx 1조 = 메모리 가격 인상이 CapEx 상향을 유발하는 역학 (BofA/MSFT)
**통찰**: CY27 $1조 CapEx의 일부는 순수 AI 수요 증가가 아닌 "메모리/스토리지 가격 상승에 따른 동일 용량 구매 비용 증가". MSFT $250억 명시. 메모리 회사 실적 상향 → CapEx 수치 상향 → 메모리 회사 재확인의 순환.
**파급**: CapEx 1조 수혜: (1)메모리(MU/SNDK) (2)전력인프라(GEV/VRT) (3)네트워킹(ANET) (4)네오클라우드(CRWV). META OW→N 하향 = "CapEx 정점 기업"과 "CapEx 수혜 기업" 분리 판단 필요 신호.
**관련**: §81, §82, SCREENER_DB META/AMZN/MSFT/GOOGL/CRWV
**발견 버전**: v48.71

---

## 🧠 v48.67 3개 패러다임 전환 (2026-04-26 /integrate)

### PT-A. 추론 칩 ≠ 학습 칩 파생
**통찰**: TPU 8i(추론) HBM 288GB > TPU 8t(학습) 216GB → 추론 워크로드가 독자 최적화 곡선 보유.
기존 "추론=학습 GPU 비용 최적화 버전" 프레임 폐기.
**파급**: HBM 수요 = "학습 수요" 단일구조 → "학습+추론 ASIC" 이중구조. NVDA 이외 HBM 수요처 다각화.
AVGO가 TPU 8t+8i 모두 파트너 → 추론 아키텍처 복잡성 증가할수록 AVGO 구조적 수혜. (반대 경로, v57.87 북마크 대조: 같은 고객 안에서 설계 파트너가 미디어텍 등으로 나뉘면 점유율이 깎일 수 있다 — 고객 수가 아니라 고객 안의 물량 배분을 확인.)

### PT-B. 메모리 LTA = 사이클주 → 성장주 재분류
**통찰**: 3~5년 LTA(물량+가격+선불) = 수익 가시성 구조화 → 성장주 배수 적용 논쟁 점화.
역학: HBM 팹 용량 3~4x 소진으로 공급 희소성 확정 → 고객이 먼저 LTA 요청.
MU 선두 발표 → SKH·삼성 2Q26 발표 예상. LTA = 하락 사이클 하한선 형성 효과.

### PT-C. 에이전틱 AI = CPU 필수재
**통찰**: AI 컴퓨팅 = GPU 독점이라는 컨센서스와 달리, 에이전틱 AI 오케스트레이션·제어·추론 관리에서 CPU 필수.
GPU:CPU 비율 1:8 → 1:4 → 대등 방향(INTC 경영진 가이던스). 서버 DRAM(SOCAMM2) TAM 확대.
INTC DCAI 2026E +22% YoY, 서버 두 자릿수 성장 2027 지속 전망.

---

## 🧠 v48.61 5개 패러다임 전환 (2026-04-21 통합)

### 1. Apple 리더십 패러다임: 영업→하드웨어 회귀
**통찰**: Tim Cook(2011~) = 공급망/영업 중심. John Ternus(2026-09-01~) = 하드웨어/R&D 중심.
- Cook 재임 기간: 시총 $3000억 → $4조(13배), 서비스 매출 폭증, 규모 경제 극한 활용.
- Ternus 선택 배경: **"스마트폰 이후"(AI 글래스/로봇/XR) 폼팩터 경쟁 임박** → 하드웨어 CEO로 회귀는 **제품 혁신 가속 신호**.
- Cook은 Executive Chairman 잔류(정책/관세 관계). Johny Srouji(A4 설계자) Chief Hardware Officer = Apple Silicon 독립성 보강.
- **투자 시사**: AAPL 하드웨어 Capex 사이클 재가속 + AI 매개체(Siri 개인화 WWDC) 전략 전환. 현재 PE 조정에도 장기 재평가 가능성.

### 2. LLM 무기화 = 사이버 예산 패러다임 전환
**통찰**: Mythos(Anthropic)는 모델 무기화의 임계점. **"취약점 발견/악용 → 인간 개입 없이 자동화"**.
- Opus 4.7(의도적 축소) vs Mythos(제한 Project Glasswing 배포): Anthropic의 위험 관리 전략 = 제한적 엘리트 배포.
- OpenAI 대조: GPT-5.4-Cyber + TAC 14파트너 = "대중의 지혜" 접근.
- **구조 변화**: 탐지 중심 → **런타임 통제 중심**. CTEM(Continuous Threat Exposure Management) 지출 확대.
- **수혜 구조**: (a) 복수 인라인 제어포인트(CRWD/PANW/Cisco) (b) DDoS/WAF/API 보안(AKAM/NET) (c) 정부 표준화 경로(CAISI/AISI) = 예산 촉매 3중.
- **역설**: Mythos $25/$125 가격이 방어자도 제한 → 컴퓨팅 비용이 사이버 격차 심화.

### 3. 컴퓨팅 제약은 실리콘이 아닌 전력이다
**통찰**: AI 서밋 125개사 공통 메시지 = 2028년까지 용량 부족 지속. **병목은 GPU가 아닌 MW**.
- Lightning AI: 단일 기업 백만 에이전트 배포 시 추론 100배+, 컴퓨팅 1000배+.
- CoreWeave: 850MW → 3GW 계약 확보 필수.
- LTA 레버리지 역전: 과거 "LTA=정점" → 현재 "고객 선제안=공급사 레버리지"(AVGO 고객에 "연중반 HBM+CoWoS 주문 없으면 매진" 통지).
- **인접 수혜**: (a) 온사이트 발전(GEV/BE/CEG) (b) DC REIT(EQIX/DLR) (c) XPU 플랫폼(AVGO Broadcom 180억→500억→1000억 경로) (d) 피지컬 AI(로봇/자율차).

### 4. AV = 기존시장 잠식이 아닌 총량 확대
**통찰**: Goldman 보고서 핵심 프레임 — **로보택시는 UBER를 대체하지 않고 UBER 총예약을 키움**.
- 웨이모가 UBER 앱에 배치된 시장 = 차량당 일일 운행(TpVD) +30%.
- 2030년 AV 차량 62,750대로 UCAN 연 65억 건 수요 충족 불가 → 하이브리드 네트워크 필수.
- **수혜 구조**: (a) GOOGL(Waymo 2035 $200억+), (b) UBER/LYFT(2030 AV 라이드셰어 30%+ 중개), (c) AMZN(Zoox), (d) 부품(TEL/Hesai/APTV), (e) 중국 EV(XPEV).
- **중립/피해**: TSLA(FSD v14 중요 개입 2천마일 vs 웨이모 10만), AUR/RIVN/MBLY(실행 리스크), 전통 OEM(Ford/Daimler/Traton 밸류체인 위협).
- **극단 시나리오**: 모든 주행 공유 AV로 전환 시 SAAR 300-600만대 감소(자동차 판매).

### 5. 광통신 변곡점 = 구리 거리 한계 2028말~2029초
**통찰**: Lumentum CEO Michael Hurlston(Citi AI서밋) = **"3.2T 노드에서 구리 유효거리 1.5-2m로 급락 → 광학이 주 백플레인"**.
- 기존: 구리 인터커넥트 > 광학(비용 우위).
- 2028말: 대역폭 요구가 구리 물리 한계 초과 → **광학 유일 대안**.
- **공급 부족 2028-2029 지속**: InP(인듐 인화물) 공급이 수요 미따름 → Lumentum 7년 Sumitomo 약정.
- **산업 역사적 사건**: 광학 업계 사상 처음 공급자 가격 인상 + 원가 전가 구조.
- **수혜 구조**: (a) 광모듈(Innolight/Eoptolink/TFC) 1.6T→3.2T 업그레이드 사이클, (b) EML/CW 레이저(LITE InP), (c) CPO 장비(RoboTechnik), (d) OCS(광회로 스위치), (e) PCB 미드플레인(Victory Giant/WUS/EMC/Shengyi), (f) HCF(중공 광섬유) 적용 확대.
- **Broadcom 역설**: PA 레이저 용량 4배 확장 해도 판도 영향 미미 = LITE 경쟁 위치 확고.

---

---

## API 동작

> **방법 주의 (v57.79)**: 과거 기록이다. 생산자는 GitHub Actions에서만 돌고(로컬 실행 금지), 화면은 생성 산출물을 읽는다. SEC는 브라우저 프록시 경로가 아니라 정적 런타임 투영(`sec-runtime-projection`)으로 제공된다.

### Yahoo Finance API
- `meta` 객체에 `regularMarketChangePercent` 필드 **없음** -- `regularMarketPrice`와 `chartPreviousClose`에서 수동 계산 필요: `(price - prevClose) / prevClose * 100`
- `meta.regularMarketTime`은 Unix timestamp (초 단위). 장 마감 후에도 마지막 거래 시각 유지.
- pre/post market 데이터: `meta.preMarketPrice`/`meta.postMarketPrice` -- 장외 시간에만 존재, 정규 장 중에는 undefined.
- 쿼리 `range=1d&interval=5m` 시 미국 장 시간 기준 데이터 반환. 비미국 시장(KS, KQ)은 range=1d로도 전일 데이터가 올 수 있음.
- 한 번에 5개 이상 심볼 요청 시 일부 심볼 누락 가능 -- 배치 크기 조절 필요.
- ADR(20-F 기업)의 `financialData`에 IFRS 항목명이 올 수 있음 -- `us-gaap` 없으면 `ifrs-full` 폴백 필수 (R23).

### CoinGecko API
- 무료 티어 rate limit: 10-30 req/min. 초과 시 429 응답.
- `price_change_percentage_24h`가 null인 신규 상장 코인 존재 -- `|| 0` 패턴 사용 금지 (R15).

### SEC EDGAR (XBRL)
- CORS 차단됨 -- 직접 fetch 불가, Cloudflare Worker 프록시 필수.
- `companyfacts.json` 크기가 수 MB -- 무거운 종목(AAPL 등)은 파싱 지연 발생.
- 10-K(미국 기업) vs 20-F(외국 발행인) vs 20-F/A(수정본) -- formType 필터 시 셋 다 포함 필수 (R23).

### rss2json
- 무료 티어: 10,000 req/day, 단일 피드 10건 제한.
- 일부 RSS 피드의 `content` 필드에 HTML 태그 포함 -- `escHtml()` 또는 `textContent` 추출 필수.

---

## 브라우저 / DOM / CSS

### SPA 페이지 전환 패턴
- `showPage()` 호출 시 반드시 `destroyPageCharts()` 먼저 -- Chart.js 캔버스 해제 안 하면 메모리 누수.
- init 가드 변수(`_xxxInitDone`)는 destroy 시 반드시 `false`로 리셋 -- 안 하면 재진입 시 Dead Page (R9).
- `popstate` 핸들러는 `showPage()`와 **동일한 초기화 경로**를 타야 함 -- `aio:pageShown` 이벤트 발송 누락 시 12개 페이지 빈 화면.

### setInterval 관리
- 페이지에 `setInterval` 등록 시 반드시 `destroyPageCharts`에 대응 `clearInterval` 추가.
- `window._refreshSignalInterval` 같은 전역 타이머도 페이지 이탈 시 해제 필수.
- 타이머 ID는 변수에 저장, destroy 시 null 리셋.

### CSS 유의사항
- `* { scrollbar-width: thin }` -- 37,000+ 요소에 적용, `html` 셀렉터로 축소.
- `overflow: hidden` on parent -- 자식 콘텐츠 잘림 주의. 3중 방어: `overflow-x:hidden; overflow-y:auto; word-break:break-word` (R5).
- flex column에서 `overflow:auto` 사용 시 반드시 `min-height: 0` 추가 -- 없으면 전체 페이지 스크롤 불가.
- 인라인 `font-size: 11px` 미만 금지 -- CSS override가 자동 보정하지만 의도와 다른 크기 표시.
- 한국어 텍스트는 라틴 기준 grid 컬럼에서 오버플로우 -- `word-break: keep-all` + 최소 너비 확보 (R7).

### innerHTML 보안
- 사용자/외부 데이터를 `innerHTML`에 삽입 시 반드시 `escHtml()` 래핑 -- XSS 벡터.
- `textContent`는 안전하지만 HTML 구조가 필요하면 `escHtml()` + `innerHTML` 조합.
- `el.children.length > 0`이면 `textContent` 직접 설정 금지 -- 자식 DOM 파괴됨 (P24).

---

## Chart.js 패턴

### 데이터 방어
- `chartDataGate()` 통과 후에만 차트 생성 -- NaN, null, undefined, Infinity 방어.
- `_sanitizeChartData()` -- 배열 데이터 정제, NaN을 null로 변환 (Chart.js는 null을 gap으로 표시).
- `spanGaps: true` 설정 시 null 구간도 선으로 연결 -- 의도치 않으면 false 유지.

### 인스턴스 관리
- `destroyPageCharts(pageId)`로 페이지별 차트 인스턴스 정리 -- `chart.destroy()` 호출 후 변수 null 리셋.
- 캔버스 ID가 실제 해당 페이지 DOM과 일치하는지 확인 -- 불일치 시 다른 페이지 캔버스에 그림.
- CDN 로딩 지연 시 Chart.js 미로드 상태에서 차트 생성 시도 -- 텍스트 폴백 필수 (R8).

---

## JS 패턴

### 데이터 수집
- `_pct || 0` 패턴 **절대 금지** -- null(미수신)과 0%(보합)을 구분 불가 (R15).
- 올바른 패턴: `_pct != null ? _pct : null` (미수신 시 null 유지) 또는 `_pct != null ? _pct : 0` (폴백 명시).
- `_ldSafe(ticker, field)` -- `_liveData` 안전 접근 + `_SNAP_FALLBACK` 자동 폴백. raw `ld['XXX']` 직접 접근 금지.

### 키워드 필터링
- TECH_KW/MACRO_KW에 3글자 미만 단독 키워드 금지 (R17) -- `'S'`, `'QE'` 같은 단일/이중 문자가 모든 텍스트에서 오탐.
- 영어 일반 단어와 겹치는 티커(ARM, CAN, CASH 등)는 `_TICKER_WORD_OVERLAP`에 등록.
- `extractTickers()` 내 RegExp는 함수 밖에서 캐시 -- 반복문 내부 `new RegExp()` 금지 (P36).

### 에러 처리
- `const` 변수는 반드시 첫 사용 전에 선언 -- TDZ(Temporal Dead Zone) ReferenceError 방지.
- `fetch` 타임아웃: `{timeout: N}` 옵션은 **비표준** -- 반드시 `AbortController` 또는 `withTimeout()` 사용.
- `native confirm()` / `alert()` 사용 금지 -- `showConfirmModal()` 사용 (비동기 + 커스텀 UI).

---

## 데이터 정합성

### 하드코딩 vs 동적 데이터
- 하드코딩 차트 데이터(VIX/NAAIM/AAII/브레드쓰)는 `DATA_SNAPSHOT._updated`와 함께 관리.
- 3일+ 경과 시 `renderStaleWarning()` 경고 배지 자동 표시 (R21).
- 동적 전환 가능한 데이터(VIX/HYG/SPY/QQQ)는 Yahoo Finance API로 자동 교체, 하드코딩은 폴백.
- 동일 데이터가 여러 곳(home sidebar vs 전용 페이지)에 표시 시 **단일 원천** 원칙 -- grep으로 모든 표시 지점 확인.

### NARRATIVE_ENGINE 패턴 (v47.6 신설)
- **방법 주의 (v57.79)**: 과거 기록이다. 여기서 말하는 표면(§71·§72 채팅 프롬프트, rm-* 보드, CP3 카드, 분배 진단)은 은퇴했다. 현재 서술은 생성 산출물과 상단 AI 패널 하나에서 나온다.
- **문제**: DATA_SNAPSHOT 숫자만 갱신하면 분석 서술 텍스트(§71·§72 채팅 AI 프롬프트, DOM rm-* 꼬리위험 보드)가 자동 반영되지 않음 — 정적 문자열이기 때문. v47.4 P61 반복 위반의 근본 원인.
- **해결 패턴**: `NARRATIVE_ENGINE` 헬퍼 모듈을 `_snap` 아래 삽입. 3개 계층으로 구성:
  1. **레짐 분류기** (`getXxxRegime(v)`): 값 → `{level, label, color, bar%}` 객체 반환. 텍스트·DOM 색상·바 폭 모두 같은 레짐에서 파생.
  2. **동적 텍스트 생성기** (`getXxxText()`): DATA_SNAPSHOT 필드 + 레짐 분류기 조합으로 완성된 문단 생성. 템플릿 리터럴 + `_snap.fixed()` 포맷터.
  3. **DOM 렌더러** (`renderXxx()`): 분류기 결과를 DOM에 바인딩. DOMContentLoaded 훅에서 자동 실행.
- **효과**: DATA_SNAPSHOT.skew 141.86 → 150으로 바꾸면 SKEW 레짐이 자동으로 "꼬리위험 고점" → "극단 꼬리헤지 비쌈"으로 바뀌고, §72 트레이딩 규칙 문단의 모든 관련 수치·판정·모니터링 트리거가 동시에 갱신됨. P61 근본 해결.
- **CHAT_CONTEXTS 통합 포인트**: `NARRATIVE_ENGINE.getDistributionDiagnosisText(DATE_ENGINE.today())` — 14줄 정적 문자열이 2줄 함수 호출로 축약.
- **적용 범위**: 현재 F&G 내부 구조 + 분배 진단 + rm-* 보드. 확장 가능: CP3 매크로 카드, MACRO_KW 키워드 자동 생성, Wall Street IB 인용.
- **주의**: NARRATIVE_ENGINE은 DATA_SNAPSHOT 정의 이후 실행되어야 함. IIFE + `try { NARRATIVE_ENGINE.init() } catch(e)` 이중 안전장치로 순서 의존성 완화.

### KR_STOCK_DB 품질
- 비상장 종목 혼입 금지 -- 종목 추가 시 KOSPI(.KS)/KOSDAQ(.KQ) 상장 여부 확인 필수.
- `themes: []` 고아 엔트리 금지 -- 최소 1개 테마 배정.
- SUB_THEMES에 새 종목 추가 시 반드시 KNOWN_TICKERS에도 포함 (P37).

---

## 뉴스 파이프라인

### 선별 계층
- **홈 핵심**: 정적 큐레이션 (`HOME_WEEKLY_NEWS`), 2-3건 (R22).
- **브리핑**: score 45+, 5-20건, score 우선 선별 후 시간순 재정렬.
- **시장 뉴스**: score 30+, 150건 상한, 48h, 시간순.
- `scoreItem()`에 5대 토픽 부스트 + 비시장 정치 감점(-25) 필수.

### 텔레그램 소스
- rsshub 403 차단 채널: `_TG_DIRECT_ONLY`에 등록, CF Worker 직접 스크래핑.
- 공개 미리보기 비활성 채널: `_TG_UNAVAILABLE`에 등록, 즉시 스킵.
- `isFetching` 안전장치: 80개 소스 기준 180초 (60초는 부족).
- 광범위 키워드(`market`, `space`)만 1개 매칭 시 불통과 -- `_TG_BROAD_KW` 체크.

---

## 스킬 최적화 패턴 (Autoresearch)

### Karpathy Autoresearch 방법론
- 출처: Andrej Karpathy의 자율 실험 루프 → Claude Code 스킬 적용 버전
- 핵심: 스킬을 반복 실행 + 바이너리 yes/no eval + 변수 1개씩 변경 + 점수 하락 시 롤백
- 스킬 설치 위치: `.claude/skills/autoresearch/SKILL.md`
- 발견 버전: v43.5

### 바이너리 Eval 원칙 (eval-guide.md 핵심 요약)
- **척도 금지**: "1~7점" 대신 yes/no만. 척도는 가변성을 증폭시켜 신뢰 불가.
- **3~6개 최적**: 6개 초과 시 스킬이 eval만 앵무새처럼 반복하기 시작 (게임 현상).
- **측정 가능성**: "유용한가?" 금지. "수치 ≥3개 포함인가?" 처럼 관찰 가능한 신호로 변환.
- **독립성**: eval 간 중복 금지. 각 eval은 다른 차원을 측정.
- **게임 내성**: 스킬이 내용 개선 없이 eval만 통과할 수 없어야 함.

### AIO 스킬 자기평가 적용 현황
| 스킬 | Eval 추가 여부 | 주요 체크 항목 |
|------|---------------|---------------|
| `/integrate` | **완료** (v43.5) | TECH_KW ≥3, SCREENER_DB ≥1, CHAT_CONTEXTS, CHANGELOG, R17 |
| `/data-refresh` | 후보 (autoresearch SKILL.md에 eval 정의됨) | 22카테고리 스캔, CRITICAL 0 미처리, 배열 길이, 버전 범프 |
| `/qa` | 후보 (autoresearch SKILL.md에 eval 정의됨) | div 균형, 버전 6곳, Dead Page 없음, 스코어링 |

### 단일 변수 변경 원칙
- 좋은 변경: 가장 빈번한 실패를 다루는 지시사항 하나 추가/수정/이동/예시 추가
- 나쁜 변경: 동시에 여러 규칙 추가, 스킬 전체 재작성, "더 잘해" 같은 모호한 지시
- 점수 동일도 폐기: 복잡성만 추가하고 이득 없음

### /integrate 자기평가 5단계 (v43.5 적용)
통합 완료 전 5개 yes/no 체크 강제:
1. TECH_KW/MACRO_KW 신규 키워드 ≥3개
2. 원문 핵심 티커 SCREENER_DB 갱신 ≥1개
3. CHAT_CONTEXTS 해당 섹션 업데이트
4. CHANGELOG.md 항목 추가
5. 모든 신규 키워드 ≥3글자 (R17)

---

## 매크로 프레임워크 인사이트

### FOMC "수량 표현" 해석 계층 (2026.04 의사록 기준)
- "Vast majority" > "Most" > "Many" > "Several" > "Some" > "A few" > "A couple of"
- "Vast majority"가 고용 하방 + 인플레 상방 동시 경고 = 듀얼 리스크 인식 (일방향 해석 금지)
- "Some"이 양방향 금리 시그널(인상 포함) 언급 = 시장의 인하 일변도 기대와 괴리
- 발견 버전: v46.3

### 재무부-연준 힘겨루기 메커니즘 (2023년 증거)
- 연준 긴축(5% + QT $950억/월)에도 옐런 TGA 방출 + T-bill 발행으로 역레포→시장 유동성 이전 → S&P +24%
- TGA 변동 ≠ 시장 유동성 변동 (T-bill→MMF→역레포 인출 경로로 은행 준비금 거의 미감소) — 단, 같은 기간 역레포가 실제로 줄어 상쇄할 때만 성립한다(잔고가 넉넉해도 줄지 않으면 상쇄 없음). 역레포가 바닥(≈0)이고 다른 연준 자산·부채가 그대로면 TGA 증가가 은행 준비금을 직접 줄인다(2026-10 X 북마크 교차검증 · 2026-10-17 흐름/수준 구분 보완). SOFR−IORB는 자금시장 상태의 관측이지 이 경로만의 증거는 아니다. 준비금 감소와 위험자산 가격도 같은 것이 아니다
- 정치적 인센티브(선거 전) = 재무부 유동성 공급 의지의 충분조건
- 2026년 베센트(소로스 출신) = 발행 전략 조절 도구 보유, BUT 2023식 강제 TGA 방출 메커니즘(부채한도)은 없음
- 관련 규칙: 매크로 분석 시 연준 단독 해석 금지, 재무부 발행 전략 동시 고려
- 발견 버전: v46.3

### CSS overflow-x:hidden의 overflow-y 자동 변환 (P74)
- CSS 명세: `overflow-x: hidden`만 설정 → 브라우저가 `overflow-y`를 자동으로 `auto`로 변환
- 결과: 의도하지 않게 스크롤 컨테이너가 됨 → 부모의 스크롤과 충돌
- `.content(overflow-y:auto)` > `.page(overflow-x:hidden → overflow-y:auto 자동)` = 이중 스크롤 충돌
- 해결: `.page`에서 overflow-x:hidden 제거 (`.content`가 이미 처리)
- 발견 버전: v46.4

### 폴백값 구조화 원칙 (P72)
- 폴백값은 각 함수에 하드코딩 금지 → `DATA_SNAPSHOT._fallback` 단일 진실 원천
- /data-refresh 시 DATA_SNAPSHOT과 _fallback 동시 갱신 → 자동 동기화
- 발견: 3월 전쟁 피크 폴백값(F&G=18, breadth=27.1)이 4월 휴전 후에도 잔존 → 극단 공포 표시
- 발견 버전: v46.4

### 데이터 검증 3단계 원칙
- L1 입력: PriceStore.set() (symbol 유효성 + 가격 범위 + 급변 감지)
- L2 가공: _clamp(v, lo, hi) (VIX 5~150, DXY 80~130 등 합리 범위)
- L3 출력: escHtml() (XSS 방어) + isFinite() (NaN 노출 방지)
- FMP 전용: _validateFMPData() 7개 검증 (ticker 매칭, 가격 괴리, PE 범위, 이익의 질, 희석)
- 발견 버전: v46.4

---

## 인사이트 추가 규칙

### AI 인프라 패러다임 전환 (Cantor 2026.04)
- 기존 틀: AI DC = "서버가 들어간 부동산", 병목 = GPU 공급
- 새 틀: AI DC = "부동산이 딸린 전력 인프라 프로젝트", 병목 = "GPU를 꽂을 전력이 있는 부지" (time-to-power > time-to-build)
- NVDA 5년 39GW 추산 vs 미국 DC 21GW = 20GW 갭 → 네오클라우드(CRWV/CORZ/WULF/IREN) 구조적 기회
- 하이퍼스케일러가 내재화 못하는 이유: 자본이 아닌 전력조달+자본배분 경직성+리스크 이전 필요
- 크레딧 래퍼 구조: GOOGL 백스톱 → SOFR+600bp→250bp (WULF→CIFR→HUT 순차 확산)
- 관련: themes L0/L1.5 밸류체인, SCREENER_DB CRWV/CORZ/IREN
- 발견 버전: v46.5

### 소프트웨어 $100B AI Shock (Citi 2026.04)
- 기존 틀: AI 예산 = 기존 SW 예산에 추가 (additive)
- 새 틀: AI 비상장 기업 매출 $1,000억+가 전통 앱 SW 신규 ACV $500-600억 압도 → 역전 발생 (2026년 중)
- 에이전틱 AI → 좁은 워크플로우 앱 우회 → 좌석 기반 앱 구조적 위험
- 방어적: 시스템 오브 레코드, 데이터 플랫폼, 미션 크리티컬 인프라 (데이터 중력+컴플라이언스)
- 취약: 좌석 기반 앱(차별화 제한 시), 수직형 SW(의외의 위험 — 프리미엄 밸류에이션+AI 수직화 모델 출시)
- 상대적 안전: SMB 지향 SW (SHOP/KVYO/HUBS — AI 생산성 향상이 신규 사업 형성 촉진)
- 관련: themes L3 밸류체인, Citi 톱픽 MDB/MSFT/SNOW/PLTR/SHOP
- 발견 버전: v46.5

### 군사적 승리 ≠ 전략적 승리 — 호르무즈 역학 (돈스/JPM 원자재 전략 Kaneva 2026.04)
- 기존 틀: 군사 우위 = 협상 레버리지. 전쟁 승리 → 조건부 항복.
- 새 틀: 이란 해군/공군 파괴됐으나 IRGC가 호르무즈 통제 유지 = 생존 자체가 승리. 기뢰는 군대가 패배해도 바다에 남음.
- 물리적 현실: 14M bbl/d 공급 갭, 해협 11% 가동, 기뢰 제거 수개월, 미국 도착 42일. 헤드라인(시작됨)과 규모(얼마나 부족한지)의 괴리.
- 시간 = 이란 편: 이란이 협상 안 하는 건 미국이 더 절박해지길 기다리는 전술 (중간선거 7개월, 디젤 $8).
- 투자 함의: 유가 정상화 기대 시 "물리적 타임라인(분기 단위)" vs "헤드라인 타임라인(일 단위)" 구분 필수.
- 관련: macro §70, CP1/CP6, 유가 에스컬레이션 래더
- 발견 버전: v46.6

### 실질금리 마이너스 전환 리스크 — 2차 파급효과 (돈스/부산아재 2026.04)
- 기존 틀: 전쟁 종료 → 유가 안정 → 인플레 하락 → 금리 인하.
- 새 틀: 근원물가 3M 연율 4.4%(전쟁 전부터 가속). 전쟁은 불에 기름을 부은 것이지 불을 지른 게 아님. Warsh 5월 취임 시 인상 회피 → 실질금리 마이너스 → 1974-78 재현 리스크.
- 전이 경로: 에너지→연료비→항공료(서비스 물가) + WGT 상승 + 미시간대 장기 기대인플레 3.2→3.4% = 2차 파급 초기 신호.
- Inverse-L 필립스 함의: V/U<1(실업 민감) 구간에서도 기대인플레 반응함수는 여전히 작동 — 노동시장 약세가 기대인플레 방어를 보장하지 않음.
- 미국 순원유수입국(220만bbl/d), 셰일 반응 4-6개월, 퍼블릭 비중 75% = 자본규율 우선.
- 관련: macro §70, Fed 정책 경로, 금리 에스컬레이션 래더
- 발견 버전: v46.6

---

새 인사이트 추가 시 아래 형식 준수:
```
### {주제}
- {핵심 동작/제약/주의사항}
- 관련 규칙: R{N} / P{N} (있으면)
- 발견 버전: v{X.Y}
```

### NAND SCA 패러다임 — 사이클주→구조적 AI수혜주 전환 (Citi+Evercore 수렴, 2026.04)
- 기존 틀: NAND = 사이클주. 가격 정점→하락→마진 압축→재고소진→반등 반복.
- 새 틀: SCA(전략적 계약합의) = 가격 하한선 + 선급현금 보장. AI 수요 + 공급 절제 = 2028년까지 공급 제약 지속. 사이클 변동성 구조적 완화.
- TurboQuant 역설: 시장 "압축기술=메모리 수요↓" vs 경영진 "효율↑→AI 채택 가속→추론↑→스토리지 총수요↑" = DeepSeek 역설의 스토리지 버전.
- HDD도 멀티플 재평가 18x→21x: HAMR 44TB→140TB 로드맵 + 장기 GM50%+.
- 투자 함의: 메모리/스토리지 섹터를 사이클주 밸류에이션이 아닌 구조적 성장주로 재분류 필요. SNDK/MU/WDC/STX 공통.
- 관련: themes L1 밸류체인, fundamental §74
- 발견 버전: v46.8

반복 발견 3회 이상이면 RULES.md 규칙 승격 대상으로 `/knowledge-lint`에서 자동 플래그.

### PPI 수요파괴 3중 확인 — 마진 붕괴가 전달하는 신호 (2026.04 3월 PPI)
- 기존 틀: PPI 하락 = 인플레 완화 긍정. 헤드라인 MoM -0.4% = 호재.
- 새 틀: 헤드라인 하락의 원인이 수요파괴. 3중 확인: ① 무역 마진 MoM -1.4%(기업이 관세분 자체 흡수=마진 붕괴), ② 중간재 수요 MoM -0.4%(생산 투입 위축), ③ 원자재 MoM -1.9%(최종 수요 감소 역류).
- 투자 함의: PPI→PCE 전달 경로 분석 시 "수요파괴형 하락"과 "공급 개선형 하락"을 구분해야 함. 전자는 마진 압축→실적 하향→주가 하방, 후자는 비용 절감→마진 확대→주가 상방. 같은 PPI -0.4%도 원인에 따라 정반대 투자 결론.
- 관련: macro §71, MACRO_KW(margin compression, trade margin squeeze)
- 발견 버전: v47.1

### Michigan 기대인플레 탈앵커링 — 모델 무효화 리스크 (2026.04)
- 기존 틀: Michigan 서베이 = 소비자 심리 참고지표. 1Y 기대인플레가 높아도 5-10Y가 앵커되면 Fed 정책 여유.
- 새 틀: 1Y 기대인플레 4.8%(1993년 이후 최고) + 5-10Y 3.4%(2011년 이후 최고) = 장단기 동시 상승 = 앵커링 모델 자체가 무효화 위험. Fed가 의지하는 "장기 기대 안정" 논거 붕괴 시 매파 전환 강제.
- Bessent 재무장관 변화: 4월 초 "Recession OK"→4월 15일 "Big Beautiful Bill = biggest stimulus ever" = 성장 우선 선회. 재정 확대+인플레 기대 탈앵커링 동시 발생 = 1970년대 정책 실수 재현 리스크.
- 관련: macro §71, 실질금리 마이너스 전환 리스크(기존 인사이트), MACRO_KW(inflation expectation de-anchoring)
- 발견 버전: v47.1

### "Mission Accomplished" 자산괴리 — 주식 vs 모든 것 (2026.04 Week 3)
- 기존 틀: 자산시장은 하나의 내러티브로 수렴. 주식↑=리스크온=채권↓금↓달러↓.
- 새 틀: 주식만 "모든 위험 해소" 프라이싱, 채권·금·유가·VIX는 "위험 잔존" 프라이싱. F&G 68(탐욕) vs 금 $3,200+·10Y 4.3%+·유가 $60대(수요파괴 반영). 이런 괴리는 2000년 1월, 2007년 10월에도 관찰됨 — "주식이 맞거나, 나머지가 맞거나."
- CTA 매커니즘: Goldman $43.5B CTA 기계적 매수(가격 모멘텀 추종) vs 펀더멘탈 투자자 매도 = 수급 괴리가 가격 괴리를 만듦. 감마 만기(4/17) 후 CTA 지지 소멸 시 조정 리스크.
- SW vs Semi 로테이션(관측 구간: 2026년 4월 셋째 주): 소프트웨어가 반도체 대비 아웃퍼폼 = 시장이 "매출 가시성(구독)>Capex 사이클(반도체)"을 선호하는 방어적 성장 내 로테이션. (v57.91 대조: 직전 주(4/11 게시 자료)에는 소프트웨어가 반도체 대비 2015년 이후 최악의 주간 격차를 냈다는 자료가 있다(수치 미확인) — 이 줄은 셋째 주의 관측이며 4월 전체의 방향이 아니다. 로테이션 방향은 항상 관측 주간과 함께 적는다.)
- 관련: macro §71, F&G 데이터 갱신(32→68)
- 발견 버전: v47.1

### TD Cowen DC 채널체크 — 9.4GW 역대 최대 + 리싱 구조 전환 (2026.04)
- 기존 틀: DC 수요 = 하이퍼스케일러 직접 건설 중심. 리싱은 보조적.
- 새 틀: 1Q26 하이퍼스케일러 DC 리싱 9.4GW = 역대 최대(전분기 대비 +40%+). Powered shell(전력 확보된 빈 건물) + Triple-net pricing(모든 비용 임차인 부담) 구조 확산 = 자본 경직성 회피 수단으로 리싱 가속.
- 투자 함의: Cantor AI DC 패러다임("부동산이 딸린 전력 인프라")과 수렴. 리싱 가속 = DLR/EQIX/AMT 같은 DC REIT 재평가 + 네오클라우드(CRWV/CORZ/WULF) 구조적 수혜 재확인.
- 관련: AI 인프라 패러다임 전환(기존 인사이트), TECH_KW(DC leasing, powered shell, triple-net pricing)
- 발견 버전: v47.1

### QCOM 추론시장 리레이팅 — 모바일SoC에서 EdgeAI 플랫폼으로 (2026.04)
- 기존 틀: QCOM = 모바일SoC + 로열티. 밸류에이션 12-18x (성숙 반도체).
- 새 틀: 클라우드AI→디바이스AI 전환 구간에서 QCOM 재평가. Snapdragon X Elite/Plus = Windows on ARM + Copilot+ PC = AI PC 시장 게이트키퍼. 온디바이스 추론 = 레이턴시 0 + 프라이버시 + 오프라인 = 클라우드 추론 대비 구조적 우위 영역 존재. 모바일SoC(12-18x)→AI PC+EdgeAI+온디바이스추론 플랫폼(20-30x) 멀티플 재평가 가능.
- 리스크: Intel Lunar Lake/Arrow Lake, Apple M-series, MediaTek Dimensity = AI PC 경쟁 심화. ARM 라이선스 분쟁 잔존.
- 관련: SCREENER_DB QCOM 메모 갱신, TECH_KW(Snapdragon X Elite, on-device inference)
- 발견 버전: v47.1

### 실제 클릭 테스트의 중요성 (P82 교훈, v46.5)
- `typeof fn === 'function'` = true여도 내부에서 TypeError 발생 가능
- KNOWN_TICKERS가 Set인데 .indexOf() 호출 → 코드 레벨 검증으로는 발견 불가
- **수정 후 반드시 실제 브라우저에서 버튼 클릭 + 입력 + 결과 확인**
- placeholder(화면에 보이는 숫자) ≠ value(실제 입력값) — 폼 테스트 시 주의
- 관련 규칙: R28
- 발견 버전: v46.5

### AI 채팅 할루시네이션 방지 패턴 (v46.5)
- systemPrompt에 데이터 검증 태그 주입: ✓(수집됨) / ✗(미수집) / ⚠(경과)
- ✗ 표시된 소스에 대해 "확인되지 않음"이라고 밝히도록 강제
- 응답 하단에 데이터 소스 배지(📊재무/📰뉴스/🔍웹검색) 자동 표시
- 피드백 버튼(👍/👎) → localStorage에 100건 저장
- messages 60K자 초과 시 자동 trim → 토큰 폭발 방지
- API 실패 시 모델 폴백(sonnet→haiku) + 자동 재시도 2회
- 관련 규칙: R29
- 발견 버전: v46.5

### ZBT 부재 = 강세 검증 실패 진단 (v47.2, 2026.04.16)
- **정의**: Zweig Breadth Thrust = NYSE 10일 이평 상승종목/(상승+하락) 비율이 0.40→0.615로 10영업일 내 급등. 1945년 이후 14회 발생, 전부 강한 강세 사이클 시작점.
- **방법 주의 (v57.79)**: 표본은 n=14(발생 사례)뿐이고, "ZBT 부재"가 고점을 앞선 3건(2000·2007·2021)도 같은 방식으로 고른 사례다. ZBT가 없었는데 하락이 오지 않은 기간(오경보 비율)과 기저율이 없으므로 일화적 근거로 분류한다 — 경보나 현재 판정에 쓰지 않는다.
- **현재(2026.04.15)**: 비율 0.576, 트리거 0.615 미달. 마지막 트리거는 2025.04.25, 그 이후 1년간 부재.
- **의미**: 지수 신고가 + 모멘텀 지표 과열(CNN 모멘텀 80.6, UW 프리미엄 트렌드 100)에도 **브레드쓰가 확장되지 않음** = 상위 소수 종목이 지수를 떠받치는 **"Lock-out Rally" 가장(假裝) 상태**.
- **역사 회귀**: 2000.01, 2007.10, 2021.11 분배 단계도 ZBT 부재 + 신고가 + 내부 괴리 동반. 셋 다 대폭락 선행.
- **검증 근거**: DATA_SNAPSHOT.zbt.current=0.5756, status='no_trigger', breadth_0313=0.37→breadth_0330=0.44 (회복 진행 중이지만 임계 미달).
- **반영 위치**: §72 macro, technical CHAT_CONTEXT, sentiment CHAT_CONTEXT, CP3 카드
- **관련 규칙**: R13 (dual sourcing), R26 (환류)
- **발견 버전**: v47.2

### 분배 단계 3/3 체크리스트 (v47.2, 2026.04.16)
- **정의**: 시장 분배(Distribution, 매수→매도 전환) 단계의 3대 구조적 특징. 1950년 이후 주요 천정(2000.01, 2007.10, 2021.11) 모두 3/3 부합.
- **체크리스트**:
  1. **내부 괴리**: 지수 신고가 vs 브레드쓰/신고저가 비율 악화. 현재 CNN 모멘텀 80.6 vs 주가 강도 24.8 = 54점 괴리. F&G 68(탐욕)이나 구성 요소의 절반이 중립/공포권.
  2. **꼬리위험 역설**: 채권 변동성(MOVE 68)은 역사적 저점이나 주식 꼬리위험(SKEW 139) 고점. 자산군 간 리스크 인식 불일치 = 보호 매수가 주식에만 집중.
  3. **브레드쓰 부실 돌파**: ZBT 트리거 부재. Mag7 조정 중 SPX 신고가 = 지수 Top-Heavy, 섹터 순환 기능 마비.
- **방법 주의 (v57.79)**: 천정 사례만 골라 체크리스트를 맞춘 결과 기준 선택(outcome selection)이다 — 3/3이 부합했는데 천정이 아니었던 기간을 세지 않았다. 아래 2026.04.15 판정은 당시 기록일 뿐 현재 경보가 아니다.
- **(과거 기록, 2026.04.15 시점)**: 당시 3/3 부합으로 기록. 현재 상태 판단에 쓰지 않는다.
- **반례 주의**: 3/3 부합해도 시점은 1주~3개월 편차. 트리거(크레딧 스프레드 확대, 정책 실수, 블랙스완)까지 지연 랠리 가능 = "Pain Trade" 구간.
- **시그널 조합**: 분배 단계 + 숏 항복 완결 + VIX 커브 콘탱고 극대화 = 고점 임박.
- **반영 위치**: §72 macro, CP3 카드, KNOWLEDGE-BASE
- **관련 규칙**: R26 (환류)
- **발견 버전**: v47.2

### Pain Trade 완결 = 시장 고점 메커니즘 (v47.2, 2026.04.16)
- **방법 주의 (v57.79)**: 아래 4단계는 검증된 메커니즘이 아니라 가설·해석 틀이다. 단계 경계·F&G 수치는 사후에 맞춘 것이며 예측 검증(표본·오경보율)이 없다.
- **정의**: 최대 다수(특히 헤지펀드 숏)가 고통받는 방향으로 시장이 움직이는 기간. 숏 커버 → 순매수 전환 → "숏충이(bears) 항복"이 완결되면 마지막 지지층(FOMO 매수자) 소진.
- **메커니즘 4단계**:
  1. **초기 랠리**: 긍정 촉매(실적, 정책, 지정학 완화) → 숏 압박 시작 (F&G 50→65).
  2. **숏 커버 가속**: Net-Short 포지션 급감, Goldman 프라임북 "롱온리 +24%", CTA 기계적 매수 진입 (F&G 65→75).
  3. **FOMO 폭발**: 리테일 감마 스퀴즈, 0DTE 콜 과매수. 주가 강도↓인데 모멘텀↑ = 상위 5종목만 상승 (F&G 75→80, UW 프리미엄 트렌드 100).
  4. **항복 완결**: 숏 포지션 제로, 대기매수 소진, 내부자 매수 0.1% (Insider Sentiment 제로). **신규 매수자 부재 → 작은 충격에도 급락**.
- **현재(2026.04.15)**: 3단계 진입 중. UW 프리미엄 트렌드 100 + Insider Sentiment 0.1 = 4단계 근접.
- **역사 선례**: 2000.03 닷컴 고점(롱온리 +28%, 리테일 FOMO), 2007.10 CDO 고점(숏 플립 후 -55%), 2021.11 밈스톡 고점(리테일 FOMO + 숏 소진).
- **카운터 시그널**: 숏 비율 재증가, VIX 콘탱고 붕괴, 크레딧 스프레드 >75bps 확대 시 고점 확인.
- **반영 위치**: §72 macro, sentiment CHAT_CONTEXT
- **관련 규칙**: R26 (환류)
- **발견 버전**: v47.2

### ASML 가이던스 체계 전환 — 조기 상향 패턴 (v48.16, 2026.04.18)
- **정의**: 오더 비공시 체제 전환 이후 ASML이 "연초 보수적 가이던스 제시 → 연중 상향 조정" 방식으로 가이던스 철학을 변경. 과거는 반기 실적 발표 시점(7월)에 상향하는 패턴.
- **관찰**: 2026년 1분기 실적에서 FY26 매출 가이던스를 €340-390억 → €360-400억(중간값 €380억, +€15억) **조기 상향**. JPM/Citi 모두 이를 "수요 강도에 대한 자신감 신호"로 해석.
- **신호 메커니즘**: 1) 오더 공시 폐지 → 투자자들이 수요 강도를 직접 관찰 불가 → 2) 가이던스 상향 자체가 대체 신호 → 3) **조기 상향 = 강한 수요 + 회사 자신감**. 반대로 연중 상향 지연 = 수요 약화 경고.
- **동종업계 파급**: TSMC도 유사 패턴(2026 매출 가이던스 "30% 근접" → "30% 초과"로 상향). WFE 장비 전반 긍정 신호 — 한 공급사의 가이던스 상향이 전체 생태계 수요 검증.
- **반영 위치**: §70 macro/fxbond, CHAT_CONTEXT fundamental, CP2 CP 카드
- **관련 규칙**: R26 (환류)
- **발견 버전**: v48.16

### HBM+HBF 3계층 메모리 패러다임 (v48.16, 2026.04.18)
- **정의**: AI 메모리 아키텍처가 기존 2계층(HBM 고속 + SSD 대용량)에서 3계층(HBM 훈련 + HBF 추론 + SSD 아카이브)으로 재편. HBF = "고대역폭 플래시", TSV 적층 16레이어 NAND 기반.
- **스펙**: 스택당 512GB, HBM 대비 **동일 비용으로 8-16배 용량**. DRAM HBM과 용량 최적 SSD 사이 중간 계층.
- **트리거**: AI 워크로드 훈련 → 추론 전환. 추론은 용량 최적화가 핵심이고, HBM은 용량 대비 비용이 높아 추론에 부적합. SanDisk가 2025.08 기술 공개, 2026.04 파일럿 일정 6개월 앞당김(26H2 파일럿, 27초 양산).
- **구조적 영향**: 
  1. NAND 공급사 재평가 — SanDisk(선점), WDC, 키옥시아 JV.
  2. HBM 전용 플레이(SK하이닉스 HBM 점유 프리미엄) 부분 잠식 리스크.
  3. TSV 적층 장비 수요(LRCX/AMAT) 추가 확장.
  4. AI 추론 디바이스 메모리 아키텍처 표준 변화 → 기존 SSD 전환만으로 대응 불가.
- **반례 주의**: HBM이 16-20레이어로 용량 확장해 HBF 범위 잠식 시나리오 존재. 표준화 지연 리스크.
- **반영 위치**: §71 fundamental/themes, SNDK SCREENER_DB, TECH_KW 'HBF'
- **관련 규칙**: R26 (환류)
- **발견 버전**: v48.16

### LTA 레버리지 역전 — 메모리 공급사 협상력 (v48.16, 2026.04.18)
- **정의**: 장기공급계약(Long-Term Agreement)이 전통적으로 "산업 사이클 정점 신호"로 해석됐으나, 2026년 메모리 LTA는 역학이 반전. 공급 부족 극심 + 고객이 선제안 = 공급사 레버리지 확보 구간.
- **과거 패턴**: LTA 논의 시작 → 사이클 정점 → 고객이 합의 파기 → 다운사이클. 투자자들이 이 패턴을 이유로 LTA에 부정적.
- **이번 전환**: 
  1. 공급 부족으로 하이퍼스케일러(고객)가 먼저 LTA 제안.
  2. 공급사들이 선불금/공동투자/최저가 보장 등 구속력 강화 조건 포함 가능.
  3. 메모리 이익 가시성 확대 → 밸류에이션 배수 재평가 논거.
- **구조적 근거**: 2026 DRAM/NAND 공급 부족 극심 + 향후 12-18개월 웨이퍼 생산능력 추가 여지 제한(클린룸 공간 부족) + 삼성전자 1Q26 OP만으로 역대 최강 2017-2018 사이클 연간 평균 상회 = ROE 구조 전환.
- **반례 주의**: 
  1. 과거 사례(아시아 투자자들의 주 우려) — 고객이 계약 파기할 가능성.
  2. 2028 신규 캐파 공급과잉 우려.
  3. 중국 DRAM/NAND 공급 위협.
- **관찰 지표**: LTA 발표 시 공급사 주가 반응(상승 = 시장이 레버리지 역전 인정), 배당/자사주 매입 규모 확대.
- **반영 위치**: §72 fundamental, SEC/HXSCL SCREENER_DB, MACRO_KW 'LTA'
- **관련 규칙**: R26 (환류)
- **발견 버전**: v48.16

### CoreWeave 프론티어 랩 독점 메커니즘 (v48.16, 2026.04.18)
- **정의**: 네오클라우드 중 CoreWeave가 프론티어 AI 연구소(OpenAI, Meta, Anthropic, Perplexity) 인프라 수요의 압도적 다수를 차지하는 구조. NVIDIA와의 긴밀 관계(공급업체+고객+투자자 3중)가 핵심 차별점.
- **계약 스택 (2026.04)**: Meta $14B(기존) + Meta $21B(신규 2032) + OpenAI $22B + Anthropic 수십억 = 합산 **$58B+**.
- **메커니즘**:
  1. NVIDIA 3중 관계 → 대용량 GPU 우선 배정 → 프론티어 랩 선호.
  2. Nebius 대비 우위 = 대규모 신용도 높은 고객 집중 가능.
  3. 가격 인상 레버리지 — 2025말 +20% 인상 보고(WSJ), 장기 1-3년 계약 요구.
  4. 비NVDA 칩(TPU/Trainium) 호스팅은 NVIDIA 관계로 인해 사실상 차단.
- **Bear Case**: 
  1. 고객 집중도(OpenAI/Meta/MSFT 중심) 리스크 — IPO 시점 주요 우려.
  2. 금리/자본 조달 비용 상승 시 마진 압박.
  3. Anthropic Trainium/TPU 병행 사용 → NVIDIA 칩 범위 축소.
- **인접 파급**: 프론티어 랩 수요 → NVIDIA Blackwell/Vera Rubin 수요 → TSMC CoWoS 캐파 → AVGO 네트워킹. Nebius는 제2티어 네오클라우드로 차별화 필요.
- **반영 위치**: CRWV SCREENER_DB, TECH_KW '네오클라우드', themes CHAT_CONTEXT
- **관련 규칙**: R26 (환류)
- **발견 버전**: v48.16

### NVDA 제외 매그7 역전 — 이익 집중도 위험 (v48.18, 2026-04-18)
- **정의**: S&P 500 Q1 2026 실적 시즌에서 "매그7"을 하나의 덩어리로 보면 22.8% 성장이지만, NVDA를 제외하면 6.4%로 **급락**해 나머지 493개사 10.1%에 **역전**. CY 2026 전체로도 NVDA 제외 시 매그7 24.8%→13.2%로 하락해 493개사 15.9%에 역전.
- **메커니즘**:
  1. NVDA 단독이 S&P 500 이익 성장의 과반을 기여 → 지수 집중도 극단화.
  2. NVDA 다음 기여도 상위: SNDK, MU, LLY, AVGO 순 → AI 반도체 메모리 + GLP-1 헬스케어 쏠림.
  3. "매그7"은 이제 단일 카테고리가 아니라 "NVDA + 나머지 6"으로 분해해서 봐야 함.
- **시장 반응 변화 (핵심 신호)**: 긍정 EPS 서프라이즈 주가 반응 **-0.2%** (5년 평균 +1.0% 대비 크게 부진). "좋은 실적은 이미 가격에 반영" 해석 → 프리미엄 부담.
- **섹터 극단화**: IT 성장률 +45.1%(반도체 +95% 주도), 금융 +19.7%, 소재 +21.6% vs 에너지 -13.1%(Exxon EPS $1.83→$1.07) 헬스케어 -10.5%(Merck Cidara 일회성). 순이익률 IT 28.9% vs 에너지 6.8%(5년 평균 9.7% 하회).
- **반례 주의**: NVDA 실적 or 가이던스 한 번 삐끗하면 지수 전체 충격 전이. 2024년 NVDA 실적 미스 시 S&P 500 -3% 선례.
- **시그널 조합**: 지수 집중도 + 긍정 서프라이즈 주가 약반응 + 밸류에이션 프리미엄(S&P 500 NTM PE 20.9배, 5년 평균 19.9배 상회) = 시클리컬 로테이션 대신 **소수 리더 재집중 국면**.
- **반영 위치**: §75 market CHAT_CONTEXT, _generateAIBriefing 매크로 블록, HOME_WEEKLY_NEWS
- **관련 규칙**: R26 (환류)
- **발견 버전**: v48.18

### AI 밸류에이션 로테이션 — 광학→HDD/EMS/DELL (v48.18, 2026-04-18)
- **정의**: JPM 1Q26 하드웨어/네트워킹 프리뷰에서 확인된 구조 — AI 관련주 밸류에이션 프리미엄 과거 평균 **+83%**(직전 +79%)까지 확대. 광학(Corning/Fabrinet)·T&M·HDD로 프리미엄 쏠림, EMS/네트워킹/IT HW 프리미엄 완화.
- **재평가 궤적**:
  1. 광학은 2027년이 아닌 **2028년 이익**을 봐야 밸류에이션 정당화 — GLW NTM PE 50배+, FN PE 59배 등 극단.
  2. HDD는 가장 압도적 긍정 — STX/WDC가 "완만한 가격 인상↑ + HAMR 전환 가속 COGS↓" 동시 진행. 밸류에이션+펀더멘털 교차 정당화.
  3. 구리 인터커넥트(APH/CRDO)는 광학 대체 우려 과도 = 구리 공존 테시스로 재평가.
- **OW→N 하향 4건 (JPM)**: GLW PT$175(광학 과열), FN PT$700+Negative Catalyst(신규 고객 가시성 제한), NTAP PT$110(NAND 계약가 C4Q25 +36%→C2Q26 +73% 전례 없음→FY27 GPM -200bps), QCOM PT$140+Negative Catalyst(ARM AGI CPU+Nvidia Groq LPX 경쟁).
- **Rank Order Top10**: ANET(AFL 1위) → APH(AFL 2위) → CLS → STX → WDC → CRDO → CSCO → JBL → FLEX → COHR. HDD/EMS/DELL 상승, 광학주 하락.
- **구조적 원인**:
  1. AI 지출 증가는 지속 → 네트워킹/스위치(ANET) 지속 수혜.
  2. 메모리 원가 상승(NAND 계약가 CQ 기준 +36%/+88%/+73%)을 사후 반영하는 스토리지(NTAP)는 구조적 마진 압박.
  3. 스마트폰/IoT 시장 부진 + ARM/Nvidia 신규 경쟁 = QCOM 리레이팅 논거 단기 약화.
- **반영 위치**: §74 fundamental CHAT_CONTEXT, 관련 SCREENER_DB 10개 티커 메모
- **관련 규칙**: R26 (환류)
- **발견 버전**: v48.18

### DC 규제 전환 + 온사이트 발전 (v48.18, 2026-04-18)
- **정의**: 2026년 4월 Maine 주가 미국 최초 주 단위 대형 DC 금지 법안 통과(2027 가을까지 20MW+ 신규 DC 건설 중단). 최소 12개 주 유사 모라토리엄 검토 → DC 입지 제약 구조적 전환.
- **수요 재편 3요소**:
  1. **지역 집중**: Maine 금지 → Virginia/Ohio/Texas 쏠림 가속 → 전력망 부하 집중.
  2. **온사이트 발전 신수요**: Wartsila 34SG 엔진 412MW 오하이오 DC 공급(선박 엔진 DC 전력 첫 사례, 리드타임 2년). GEV/BE/CEG + Wartsila 수혜.
  3. **프로젝트 손실**: 지난해 반발로 무산된 DC 프로젝트 총 **$1,520억** = 매우 큰 억제된 투자 규모.
- **원인 구조**: 1개 DC = 인구 50만 도시 전력 소비 = 전력·수자원·농지 소비 우려 결집 + 미국 내 초당파적 문제화(재닛 밀스 메인 주지사 서명 대기).
- **인접 파급**:
  1. 하이퍼스케일러 Capex 속도 조절 리스크(2027-2028 DC 성장 둔화 가능).
  2. 전력 인프라주(GEV/VST/CEG/BE) 구조적 수혜.
  3. DC 디벨로퍼 중 온사이트 발전 가능한 사업자 우위.
  4. 반대로 AI Capex 사이클 강세가 전력 인프라 병목에 의해 제약되는 "time-to-power" 테시스 재부각.
- **반영 위치**: §76 macro/energy CHAT_CONTEXT, MACRO_KW 'DC moratorium'/'Wartsila', renderEconCalendar
- **관련 규칙**: R26 (환류)
- **발견 버전**: v48.18

---

## UX 실전성 원칙 (v48.62, 2026-04-22 통합)

### 결론→행동 흐름 우선 원칙
**통찰**: 금융 터미널에서 사용자가 가장 먼저 찾는 건 "지금 상태"와 그 근거다. 많은 설명보다 오늘 결론 한 줄, 그것을 보여 주는 차트, 업데이트 시각이 먼저 보여야 한다. 매매 행동 지시는 쓰지 않는다(v57.79 정정).
- 구조 원칙: 결론 → 차트 → 근거 순 (AGENTS Screen design). 현재 스크리너는 근거(설명)가 먼저 오는 페이지가 多.
- `.page-conclusion-bar` (3열: 결론·행동·업데이트)가 아이콘 고정 패턴.
- **실전 적용**: 각 initXxxPage() 완료 후 `_renderConclusionBar()` 호출, `updateMarketPulse()` 내에서 `_updateAllConclusionBars()` 트리거.
- 발견 버전: v48.62

### 데이터 시점 신뢰 원칙
**통찰**: 금융 도구는 신뢰가 한번 무너지면 활용성이 급감한다. 실시간/스냅샷/추정의 3단계 구분이 필수.
- `fb-live` = API 실시간, `fb-static` = 특정 날짜 종가 기준, `fb-estimated` = 모델 계산·보간값(amber 배지).
- 하드코딩 차트 옆 `fb-estimated` 배지 = "이 값은 추정치"라는 명시적 신호.
- 발견 버전: v48.62

### 정보 밀도 관리 원칙
**통찰**: font-size 10px/11px 대량 사용 자체보다, 콘텐츠 영역의 글자 크기가 핵심 — 메타 UI(배지·라벨)는 11px 허용, 카드 본문은 12px 이상.
- `aio-explain` 패널 기본 접힘 구조는 이미 올바름. 핵심 카드를 먼저 노출하고 설명을 선택적으로 열게 하는 패턴.
- 새 페이지 추가 시: (1) 결론 바 → (2) 핵심 카드 → (3) aio-explain 순 배치 의무.
- 발견 버전: v48.62


---

## 트레이딩 방법론 통합 (v51.55, 2026-06-29)

### TM-I. Qullamaggie 돌파매매 3셋업 [실전 핵심]
> 출처: https://qullamaggie.com/my-3-timeless-setups-that-have-made-me-tens-of-millions/ + @godkoiyo 한국어 번역본 (2026-06-26)

> **방법 주의 (v57.79)**: 참고 자료로만 둔다. 아래 진입·손절·분할 규칙은 원저자의 매매 방법이며, 제품은 주문을 보이지 않고 피벗·무효화 가격 같은 사실만 보인다(TM-XX와 같은 경계).

**핵심 철학**: 강한 주식이 더 강해진다. 큰 상승 후 타이트하게 쉬고, 이동평균선 위에서 저점을 높이며, 다음 박스를 돌파하는 순간을 산다. 승률 25~30%에 5~20R 손익비 구조.

**셋업 1 — 돌파(Breakout)**:
- 전제: 1~3개월 내 30~100%+ 선행 상승
- 구조: 10/20MA 서핑하며 Higher Lows + Tight Range 수축
- 진입: 박스 상단 돌파 초기 OR Opening Range High(1m/5m/60m 봉 고점)
- 손절: 진입 당일 저가 (ATR 이내여야 유효. ATR 초과 = 늦은 진입, 패스)
- 청산: 3~5일 후 1/3~1/2 익절 → 손절 본전 이동 → 나머지는 10일선 종가이탈까지 보유

**셋업 2 — 에피소딕 피벗(Episodic Pivot · EP)**:
- 조건: 예상 못한 호재(어닝 서프라이즈)로 10%+ 갭업 + 첫 15~30분 평균 거래량 소화
- 어닝 조건: YoY 중~세 자릿수 성장 + 컨센 대폭 상회 + 직전 3~6개월 횡보(진짜 서프라이즈)
- 진입: Opening Range High 돌파. 손절: 당일 저가 → 10/20MA 추세 추종

**셋업 3 — 파라볼릭 숏(고급, 초보 금지)**:
- 대형주 수일~수주 내 50~100%+, 소형주 300~1000%+ 급등 후 3~5일+ 연속 상승
- 첫 음봉/VWAP이탈 후 Opening Range Low. 목표: 10/20MA. 손익비 5~10R

**공통 원칙**: 1종목 최대 25% 비중. 야간 30% 한도. 나쁜 장(NASDAQ 10MA < 20MA)에서는 현금이 포지션. 실적 발표 2~3일 전 신규 진입 금지. ADR 5%+ 종목 우선. 스캔: 1M/3M/6M 상위 1~7%, 50종목 이내.

### TM-II. Minervini Triple Barrel 신호 [2026-06-25 LLY 사례]
> 출처: Mark Minervini Private Access (Minervini Markets 360), 2026-06-25 11:57AM EDT

**Triple Barrel = 3개 독립 지표 동시 발화**:
- Minervini Pressure: 추세 압력 최상위
- Buy Risk Colors: 진입 위험도 최저(Green)
- TPR (Timing Price Range): 최상단(B 등급)
- 보강: RPR 87 / ER 90 / SR 96 → 더욱 강력한 복합 신호

**LLY 사례 (2026-06-25)**:
- 진입: ~,208, 손절: ,079(~11% risk), VCP 13.7% 수축 확인
- 현재가: ,208.54, Stage 2 상승 추세 유지

### TM-III. Apple CXMT 메모리 검토 → 단기 노이즈 판단 [2026-06-28]
> 출처: 운영자 분석 (2026-06-28)

**판단**: 반도체 지수 조정 유발 → 과민반응. 구조적으로 애플의 미국 시장 대규모 CXMT 채택 불가.
- 정치·규제 장벽: HBM·첨단 DRAM 국가전략자산 지정, BIS 수출통제
- CXMT 경쟁력: DDR5/LPDDR5X 중국 내수 OK, HBM 2~3세대 격차
- 뉴스 성격: 2026년 2월부터 반복 보도된 내용의 재소환 → 중국 시장용 한정 가능성
- 트럼프 CXMT 승인 로비 = 메모리 가격 협상 레버리지 성격

**구조적 수혜 (이중 공급망 분기)**:
- 중국 생태계: CXMT → 중국 브랜드 공급망
- US+동맹국 생태계: MU(CHIPS Act +, 미국 내 DRAM 40% 목표) / SK하이닉스(HBM 독점) / 삼성
- 5~10년 메가트렌드: 공급망 분기 = MU/LRCX/AMAT 구조적 수혜

### TM-IV. Trader Tactical Framework — Support/Reclaim + Short-Cover + Semi Rotation [2026-06-30 02:36 KST]
> 출처: 사용자 제공 트레이더 Telegram 스크린샷. 구현: `AIO_TACTICAL_TRADER_FRAMEWORK` (`sourceKind: REFERENCE`). 날짜·레벨은 당시 예시이며 현재 레벨로 사용 금지.

**핵심 판단 구조**:
- 방향성이 불명확하면 성급한 진입 금지. 기본값은 “확인 대기”이며, 신규 진입은 지수 리클레임/거래량/섹터 리더십이 같이 맞을 때만 강화.
- 지지·리클레임 구간에서 숏 금지. 종가 이탈, 거래량 동반 하락, failed retest가 확인되기 전까지 단순 약세로 단정하지 않는다.
- 상승의 질을 분리: 거래량 있는 상승 = 실수요 매수세 가능성, 거래량 없는 상승 = 숏 익절/커버 가능성. breadth와 leadership이 뒤따라야 지속성 인정.
- 반도체 약세는 “반도체 사망”이 아니라 분기말/포트 리밸런싱일 수 있음. SMH가 QQQ/SPY 대비 회복하고 IGV에서 SMH로 수급이 이동하면 semi leadership으로 재분류.
- 하단 이탈 후 재진입 + 반도체 리더십 회복은 failed breakdown/bear trap 가능성. 반대로 지지선 하회 + 거래량 매도 + 재돌파 실패면 “단순 눌림”이 아니다.

**스크리너 통합 위치**:
- `calcBreadthRotation()`: `SMH vs QQQ/SPY`, `IGV vs SMH`, `failedBreakdownReclaim`, `shortCoveringOnly` 입력 축 추가.
- `_aioBuildPageDecision()`: signal/technical/ticker/themes/market-news overlays.
- `CHAT_CONTEXTS`: `_aioTacticalTraderFrameworkContext()`로 AI 답변에 주입.
- `MACRO_KW`/`TECH_KW`: failed breakdown, support reclaim, volume-backed rally, software-to-semi rotation 감지.

### TM-V. AI Capex Funding Pulse + Semi Breadth Washout [2026-07-09]
> 출처: 사용자 제공 매크로/반도체/차트 프레임워크 1~6 및 이미지 1~7. 구현: `CHAT_CONTEXTS` macro/fundamental/technical/signal/breadth, `MACRO_KW`, `TECH_KW`, `SCREENER_DB` memo overlay. `sourceKind=REFERENCE`; 이미지 속 수치와 가격 레벨은 당시 예시이며 현재 레벨로 사용 금지.

**1. 경기침체 인식 5축**
- 시장이 침체를 반영하는 경로는 하나가 아니다. ① GDP/성장률 둔화 ② 인플레·유가·메모리 가격 압력으로 인하 기대 후퇴 또는 인상 사이클 위험 ③ 호르무즈·전쟁 등 지정학 리스크 ④ ECB/BOJ 등 글로벌 중앙은행 긴축 ⑤ Hartnett/MAGS ETF 같은 포지셔닝 리스크오프 신호로 분해한다.
- 적용: macro/signal 답변은 "침체인가 아닌가"보다 어떤 축이 시장 가격에 들어오고 있는지를 먼저 분해한다.

**2. AI CAPEX 자금조달 맥박**
- AI 인프라 투자는 수요만으로 지속되지 않고 자본조달 가능성에 의해 속도가 결정된다. 핵심 관찰 지표: 10Y+ 장기금리, LQD YTM, ICE BofA US Corporate OAS/IG OAS, HY OAS, 빅테크 신용등급 변화, WTI/Brent 유가 충격, 달러 유동성.
- 해석: CAPEX가 꺾이는 진짜 위험은 "AI 수요 소멸"보다 금리/스프레드/신용등급 변화로 ROI와 조달비용이 동시에 악화되는 경우다. 유가·sticky inflation·Fed 인상 사이클 위험은 이 맥박을 빠르게 악화시킨다.

**3. AI 밸류체인 long/short 구분**
- Burry-style debate는 AI 전체 부정으로 읽지 않는다. 인프라 판매자(NVDA/MU 등)는 고객 집중도, 선구매·맞춤 공급망 약정, 메모리 사이클, capex funding risk를 따지는 short-thesis 대상이 될 수 있고, 수익화·통행료 레이어(MSFT/Azure/Copilot/OpenAI exposure 등)는 ARR/계약잔고/가격결정력으로 AI 상용화를 증명하는 long-thesis 대상이 될 수 있다.
- 반례: MSFT식 상용화가 실제라면 GPU/HBM/네트워킹 인프라 수요를 다시 강화할 수 있다. 따라서 "인프라 붕괴 vs 플랫폼 번창" 단선 구조가 아니라 자금조달 비용과 ROI가 양쪽을 어떻게 연결하는지 본다.

**4. 20EMA / 50EMA / 100SMA / 200SMA 단계 지도**
- 20EMA: 상승 지속 기대, 단기 추세 탄력 확인.
- 50EMA: 과열 해소와 조정 마무리 후보, reversal-test zone.
- 100SMA: 조정의 최종선, 중기 추세 변곡점.
- 200SMA: 장기 추세 리셋, thesis re-underwriting line.

**5. SMH/XSD 반도체 breadth washout**
- 이미지 5/6은 SMH/XSD의 above-20EMA 0, above-50EMA 32, above-200EMA 84 예시를 보여준다. 이는 sourceKind=REFERENCE 예시이며 라이브 수치가 아니다.
- 알고리즘: above-20EMA가 0 근처까지 씻겼지만 above-200EMA가 높게 남으면 구조 붕괴가 아니라 tactical mean-reversion 후보로 본다. 단, 50EMA breadth가 40% 아래이면 중기 breadth 손상이며, 200EMA breadth까지 꺾이면 구조적 리스크오프로 승격한다.
- 실행: intraday Higher High/Higher Low, daily bullish close, 거래량 확인 전 선진입 금지. Low Volume Node를 지나 High Volume Node/overhead supply로 접근하면 짧은 바운스 플레이 중심으로 관리한다.

**6. Photonics / Meta cloud note**
- 광학·photonics 이미지는 AI 인프라의 병목과 테마 지속성을 확인하는 보조 자료다. Meta/cloud 뉴스 이미지는 "수요 약화" 단독 결론보다 고객·공급망·다이버전스와 반례(AWS leakage, 서버 부족, AI asset scarcity)를 함께 검토해야 한다는 프레임으로 사용한다.

### TM-VI. Agentic Loop 분류 + Standing-Invariant 운영 패턴 [2026-07-09]
> 출처: 사용자 제공 외부 자료 6건(Fable 5 에이전트 운영 가이드, Claude Code 공식 loops 문서, Managed Agents multi-agent API 문서, Karpathy LLM wiki 패턴 gist, 옵시디언 세컨드브레인 구축기 2건, n8n) 검토. 구현: `_context/WORKFLOW-GOVERNANCE.md`(Loop Vocabulary·Standing Invariant Rule), `_context/RULES.md` R290, `scripts/ci-live-invariant-check.mjs`, `scripts/ci-knowledge-lint-check.mjs`, `.github/workflows/knowledge-lint.yml`. P653 참조.

**1. 루프 4분류 (turn/goal/time/proactive)**
- turn-based: 프롬프트 1회, 모델이 완료/막힘을 스스로 판단 — 이 리포의 `/bug-fix`·`/integrate`·`/qa` 대부분.
- goal-based: 명시적 종료조건 + 턴 상한 — Claude Code `/goal` 기능. 예: "헤드리스 테스트 0 fail까지, 5회 제한".
- time-based: 스케줄 트리거, 취소되거나 작업 자체가 끝나야 정지 — `refresh-data.yml`(30분), `data-watchdog.yml`(1시간), 신규 `knowledge-lint.yml`(주간).
- proactive: 사람이 실시간으로 보지 않는 이벤트/스케줄, 개별 실행마다 목표 달성 시 종료하되 스케줄 자체는 계속 — `ci.yml`(push/PR 게이트), R290 라이브 불변식 잡.
- 적용: 새 반복 작업이 필요할 때 무엇을 만들지 정하기 전에 이 표로 먼저 분류한다. time/proactive는 사람이 없어도 돌아가야 하는 일에만 쓰고, 가능하면 기존 3개 GitHub Actions 워크플로 중 하나를 확장하는 쪽을 새 스케줄 발명보다 우선한다(Claude Code 자체의 `/schedule` 클라우드 루틴 같은 새 인프라 계열을 들여오기 전에, 이미 있는 무료·버전관리되는 cron 계열을 먼저 검토).

**2. Standing Invariant (source-gate와의 구분)**
- 소스 게이트(`ci-runtime-contract-check.mjs`, `ci-structural-check.mjs`)는 로컬 체크아웃 파일만 읽어 커밋 시점 정확성을 증명한다. 배포된 사이트가 그 상태를 계속 서빙 중인지는 별개 질문이며, 커밋이 없으면 소스 게이트는 애초에 실행되지 않는다.
- P638/C1(배포된 Worker가 리포보다 구버전)과 P572/R263(데이터 커밋은 쌓이는데 배포가 조용히 멈춤)는 둘 다 리포는 정상, 라이브만 어긋난 사례 — "한 번 통과한 목표는 타임스탬프 붙은 가정일 뿐"이라는 원칙이 실제로 이 리포에서 발생한 실패 계열.
- 판별 기준: 어떤 postmortem의 근본원인이 로컬 게이트 재실행으로는 재현되지 않고 라이브 사이트에서만 재현된다면, 그 회귀는 `scripts/ci-live-invariant-check.mjs`(R290) 후보다. 로컬에서 이미 잡히는 것은 여기 중복 추가하지 않는다 — 두 목록이 같은 사실을 각자 관리하면 서로 어긋나기 시작한다.

**3. 드리프트는 1순위 실패 요인**
- Karpathy LLM wiki 패턴 댓글 사례(약 4천 페이지 규모 운영)가 지목한 위키 유지보수의 #1 실패 요인은 정기 lint 없는 페이지 부실화. 이 리포의 `_context/`도 동일 구조의 위키이며, `/knowledge-lint`가 "주 1회+"라는 산문 권고만 있고 강제 스케줄이 없던 것이 동일한 취약점이었다.
- `scripts/ci-knowledge-lint-check.mjs` + `knowledge-lint.yml`(주간)이 결정적 하위집합(INDEX.md 파일목록 정합성, INDEX.md/`_context/CLAUDE.md` 표 정합성, `auto_refresh: true` 문서의 staleness)을 강제한다. 의미론적 판단(모순 탐지, 소유권 애매성)은 여전히 세션이 `/knowledge-lint` 전체를 수동 실행해야 한다.

**4. 스킬 지시문 누적은 그 자체로 감사 대상**
- Fable 5 공식 문서: "구모델용으로 쓰인 지시는 신모델 출력을 저하시킬 수 있다 — 기본 성능이 지시 없이 더 낫다면 지시를 삭제하라." 이 리포의 `WORKFLOW-GOVERNANCE.md`가 이미 갖고 있던 "Karpathy Loop For AIO" 안티패턴 목록(지시만 추가하고 eval 없음, 한 번에 열 개 지시 추가)과 같은 계열이지만, 신규 지시를 추가할 때만 점검했지 이미 쌓인 지시문 자체를 재점검하는 패스는 없었다.
- `/knowledge-lint` Pass 8(신규)이 이 재점검을 담당한다: reasoning-echo 요구 문구, eval 없이 누적된 지시, 이진 eval로 대체 가능한 과잉 절차.

### TM-IX. Factor 백테스트 10년/120종목 — composite는 전 구간 무의미, lowvol 서브팩터만 음의 상관(당시 계산 — 편향 미보정, 해석 보류) [2026-07-10]
> 출처: CODEX-COMPREHENSIVE-DIAGNOSIS-2026-07-10.md WO-3("Factor Model 검증") 축소 검증(사용자 확인). `scripts/backtest-factors-longrun.mjs` → `public-data/factor-backtest-longrun.json`. P666/R299 참조.
> **방법 주의 (v57.79)**: 유니버스를 오늘 시총 상위 120개로 고른 뒤 10년 전으로 소급했다 = 미래 정보(look-ahead)·생존 편향. 오늘까지 커진 고변동 성장주가 표본에 남으므로 lowvol의 음(-) IC는 이 편향과 정합하며, 팩터 자체에 대한 증거가 아니다. 시점별(PIT) 유니버스로 재측정하기 전에는 결론으로 쓰지 않는다.

**1. 발견 (실측, n=114~120 리밸런스 시점, 시총 상위 120종목·2016-2026 10년·월간 리밸런스)**
- 라이브 스크리너 팩터 랭킹(`_aioComputeFactorRanks`)이 실제 쓰는 momentum/trend/lowvol/kalman 4개(size/value/quality는 이미 무료 다년치 소스 부재로 라이브 코드 자체가 제외 중)를 NEUTRAL 고정 가중치로 블렌딩한 composite는 **1/5/21/63일 forward return 전 구간에서 통계적으로 무의미**(모든 신뢰구간이 0을 포함) — 나쁘게 작동하는 것도 아니고 확인 가능한 신호도 없음.
- 개별 팩터 중 **lowvol(트레일링 60일 연율화 변동성의 역수 — 낮을수록 고득점)만 5/21/63일에서 일관된 음의 상관(당시 t값 기준 유의 — 아래 3번의 look-ahead·생존 편향 때문에 해석 보류)**: 21일 ICIR=-0.191(t=-2.04, CI[-0.093,-0.002]), 63일 ICIR=-0.308(t=-3.27, CI[-0.126,-0.031]). Walk-forward holdout(최근 36개 시점)에서 오히려 강해짐(ICIR=-0.491, t=-2.95) — 특정 구간 우연이 아님. momentum/trend/kalman은 양(+) 방향이나 전 구간 신뢰구간이 0을 포함해 확정 불가.

**2. 유력 가설 두 가지(둘 다 미확정, 상호 배타적이지 않음)**
- 학술 문헌의 "저변동성 이상현상"은 보통 전체 시장 유니버스·수십 년·리스크조정(흔히 베타 기준) 변동성으로 측정한다. 이번 백테스트는 시총 상위 120개·단일 10년·원시(raw) 60일 변동성 — **정의와 표본이 다른 별개의 측정**이라 같은 주장의 재현 시도가 아니다.
- 이 특정 10년(2016-2026)은 대형 기술/AI 테마주 주도 장세였다는 것이 잘 알려진 사실인데, 표본이 시총 상위 120개(대형 기술주 비중 큼)라 "최근 조용했던(저변동성) 대형주"가 "최근 변동성이 컸던(고성장 테마주) 대형주"보다 후행 수익률이 낮은, 이 표본 구성에 고유한 현상일 가능성.

**3. 생존·look-ahead 편향이 이 결과를 설명할 수 있음(v57.79 정정)**: 원래 기록은 "생존 편향은 팩터 성과를 부풀리는 방향이라 음(-) 결과를 설명하지 못한다"고 적었으나, 오늘 시총으로 고른 표본은 지난 10년간 크게 오른(대개 변동성이 컸던) 종목을 과대 포함하므로 저변동성 순위를 체계적으로 불리하게 만든다 — 음(-) IC는 이 편향이 예측하는 방향과 같다. 편향이 없는 PIT 유니버스 재측정 전까지는 미확정이다.

**4. 이 발견을 라이브 코드에 즉시 반영하지 않은 이유**: WO-2(P665)와 동일한 원칙 — 4/7 팩터만 검증, 873종목 중 120개 부분표본, survivorship bias 미해결, RISK_OFF/RISK_ON 적응 가중치 미검증이라는 4중 제약이 있는 부분 검증 결과다. `_aioComputeFactorRanks()`의 가중치·팩터 방향을 코드로 바꾸지 않고 발견만 기록·보고 — "발견↔조치 분리" 원칙(WO-6에서 확립) 재적용.

**5. 일반화 가능한 교훈**: 학술 팩터 투자 문헌의 결과(저변동성 프리미엄, 모멘텀 프리미엄 등)를 인용해 스코어링 규칙을 정당화하거나, 백테스트 결과 하나로 팩터 개념 자체가 틀렸다고 결론짓기 전에, 그 백테스트의 유니버스(폭·시총가중·섹터구성)·lookback 기간(어떤 regime을 포함/제외하는지)·팩터 정의(원시 vs 리스크조정, lookback 길이)가 실제로 문헌과 일치하는지 먼저 확인할 것 — 참조: [[R299]](RULES.md).

### TM-VIII. computeTradingScore 10년 백테스트 — 매크로/변동성/추세 서브포뮬러가 forward return과 음의 상관(겹치는 창 미보정 — 유의성 미확정) [2026-07-10]
> 출처: CODEX-COMPREHENSIVE-DIAGNOSIS-2026-07-10.md WO-2("Trading Score 검증") 축소 검증(사용자 확인). `scripts/backtest-trading-score-longrun.mjs` → `public-data/score-backtest-longrun.json`. P665 참조.
> **방법 주의 (v57.79)**: 21/63일 forward 창을 매일 겹쳐 쓰면 관측치가 서로 독립이 아니어서 t값·CI가 부풀려진다(63일 기준 유효 n ≈ 2492/63 ≈ 40). 아래 "통계적으로 유의미"는 Newey-West 보정이나 겹치지 않는 표본으로 다시 확인하기 전까지 미확정이다. 0-100 시장 점수 자체는 은퇴했다(AGENTS "No grades").

**1. 발견 (실측, n=2492, 겹치는 창 미보정 — 유의성 미확정)**
- `computeTradingScore()`의 13개 입력 중 자유 소스로 10년치 PIT 데이터를 구할 수 있는 것(VIX/VVIX/SPX/TNX/DXY/WTI/HYG — volScore 25%+trendScore 20%+macroScore 10%, 합 55%)만 재구성해 2016-07~2026-07 10년(2,513거래일, 저변동성 상승장부터 고변동성 약세장까지 8개 데이터-도출 regime 포함)에 걸쳐 forward return과의 Spearman 상관을 측정한 결과: **21일 forward에서 rho=-0.165(95% CI [-0.203,-0.127]), 63일 forward에서 rho=-0.255(CI [-0.291,-0.217])** — 스코어가 높을수록(변동성 낮음+추세 강함+매크로 우호) 오히려 이후 수익률이 더 낮은, 통계적으로 유의미한 **역방향** 관계.
- Walk-forward(전반부 2016-2023 rho=-0.174, 후반부 2023-2026 rho=-0.184)로 시기를 나눠도 부호·크기가 일관됨 — 당시에는 특정 구간의 우연이 아니라고 해석했으나, 겹치는 창 보정 전이라 유의성과 안정성은 미확정이다.
- Regime별로는 균일하지 않음: 가장 흔한 "low-vol_bull"(전체의 54%, n=1366)에서는 상관이 사실상 0(rho=-0.011, CI가 0을 포함)이고, 음의 상관은 주로 "mid-vol" 구간(n=417+322+105)에서 나타나며, "high-vol_bear"(n=97, 가장 스트레스가 심한 구간)에서는 오히려 rho=+0.178(CI가 0에 걸쳐 있어 유의미하다 확정은 불가)로 부호가 반전되는 경향.

**2. 유력한 원인(가설 — 추가 데이터로 반증 가능, 확정 아님): 절대 임계값 고정 + 10년간의 구조적 레짐 시프트**
- `macroScore`가 쓰는 임계값(`dxy>107`, `tnx>4.5`)은 특정 시점 기준 절대 숫자다. 그런데 이 10년은 TNX가 ~1.5%(2016)에서 4%대 후반(2022 이후 대부분)까지 구조적으로 이동한 기간을 포함한다 — "2016년 기준 높은 금리"와 "2023년 기준 높은 금리"는 전혀 다른 레짐 위치인데 같은 절대 숫자로 판정한다. 이것이 `macro` 서브스코어 자체도 유의미한 음의 상관(21일 rho=-0.116, 63일 rho=-0.09)을 보이는 이유로 가장 그럴듯한 설명.
- `volScore`(VIX 낮을수록 고득점)도 vol 서브스코어 단독으로 가장 강한 음의 상관(21일 rho=-0.171, 63일 rho=-0.265)을 보임 — "VIX가 매우 낮다"는 변동성 문헌에서 이미 알려진 대로 자기만족적 국면(복지부동)의 신호일 수 있어, "낮은 VIX=강세 지속"이라는 암묵적 가정 자체가 여러 문헌에서 이미 도전받는 통념이라는 점과 방향이 일치.

**3. 이 발견을 라이브 스코어/조언 문구에 즉시 반영하지 않은 이유(의도적 범위 제한)**
- 이번 백테스트는 스코어 가중치의 55%(vol+trend+macro)만 검증했다 — momScore(F&G, 25%)·breadthScore(20%)·PCR/AAII 보정은 자유 다년치 소스가 없어 중립 상수로 고정한 채였다. 즉 "라이브 스코어 전체가 반대로 작동한다"가 아니라 "매크로/변동성/추세 서브포뮬러가 이 방식대로 재구성했을 때 그렇다"는, 훨씬 좁은 결론이다.
- Codex의 WO-2 완료 게이트 자체가 "음의 상관 또는 무효 결과일 때 라벨 자동 완화 정책"을 요구하지만, 이는 제품 동작(스코어 라벨/신뢰도 문구)을 바꾸는 결정이라 별도로 사용자 확인이 필요하다고 판단해 코드 변경 없이 발견만 기록·보고했다(WO-6에서 확립한 "발견↔조치 분리" 원칙과 동일).
- 결과가 기대와 달랐다고 삭제하지 않고 `public-data/score-backtest-longrun.json`에 그대로 유지 — Codex 게이트의 "결과가 나쁘더라도 삭제하지 않는 재현 가능한 artifact" 요구사항을 문자 그대로 충족.

**4. 일반화 가능한 교훈**: 손으로 정한 절대 임계값(특정 지표의 "높다/낮다"를 고정 숫자로 판정)에 의존하는 스코어는, 그 지표 자체의 장기 평균/분포가 구조적으로 이동하는 기간(금리 사이클, 인플레 레짐 등)에 걸쳐 백테스트하면 부호가 반전되거나 사라질 수 있다. 새 트레이딩/의사결정 스코어를 설계하거나 기존 스코어에 새 절대-임계값 규칙을 추가할 때는, 그 임계값이 검증 기간 내내 "같은 의미"였는지(상대적 위치/백분위 기준 재검토)를 먼저 확인할 것 — 참조: [[R298]](RULES.md).

### TM-VII. Mojibake 대량 복구 기법: git 히스토리 diff 대조 vs 인코딩 왕복 역산 [2026-07-10]
> 출처: WO-0(`CODEX-COMPREHENSIVE-DIAGNOSIS-2026-07-10.md`) 작업 중 CHANGELOG.md(6,386건)·BUG-POSTMORTEM.md(3,208건)·eval-guide.md(44건)에서 발견한 대규모 이중 인코딩 손상을 실제로 복구한 과정. P660 참조.

**1. "복구 불가능해 보이는 대량 손상"을 먼저 두 그룹으로 나눈다**
- 손상된 텍스트가 git 히스토리상 특정 커밋에서 "이전엔 깨끗했다가 그 커밋에서 깨진 것"인지, 아니면 "그 텍스트가 git에 처음 등장한 순간부터 이미 깨져 있었던 것"인지를 먼저 구분한다. 전자는 `git log -p -- <파일>` 전체 이력을 파싱해 `-`(이전)/`+`(이후) 라인을 블록 단위로 짝지으면(같은 길이의 연속 `-`/`+` 블록끼리 위치별로 매칭) 100% 정확한 원본 텍스트를 그대로 복구할 수 있다 — 실제로 CHANGELOG.md 2,941건, BUG-POSTMORTEM.md 1,035건, eval-guide.md 27건(전량)이 이 방식으로 완전 복구됐다.
- 후자("born corrupted", 원문이 git에 존재한 적이 없는 순수 추가분)는 diff 대조로 복구 불가능하다 — CHANGELOG.md 8,057건·BUG-POSTMORTEM.md 492건이 이 경우였다.

**2. "born corrupted" 잔여분에 대한 인코딩 왕복 역산은 시도할 가치는 있지만 성공을 가정하지 않는다**
- 알려진 clean/corrupted 쌍(diff로 이미 확보한 것)을 이용해 `clean_text.encode(A).decode(B)` 형태의 코덱 조합을 체계적으로 탐색하면 이론상 일반 복구 함수를 만들 수 있다. 이번 사례에서는 CP949/EUC-KR/CP1252/Latin-1 등 표준 조합과 2단계 체인을 시도했으나 정확히 일치하는 변환을 찾지 못했다 — 손상 프로파일(ASCII는 완전 보존, 일부 자리엔 유효한 엉뚱한 한글 문자, 일부 자리엔 리터럴 `?`, 진짜 잘못된 UTF-8은 0건)은 단일 코덱 재해석보다 스트림 청크 경계 분할 같은 손실성 처리 버그를 더 강하게 시사한다(정보 자체가 소실됐다면 어떤 코덱 조합으로도 원복 불가).
- 실무 판단: 반나절 이내에 정확히 일치하는 변환을 찾지 못하면 중단한다. "그럴듯해 보이는" 한국어 텍스트를 추측으로 채워 넣는 것은 정직한 손상 표시보다 나쁘다 — 특히 postmortem처럼 사실 기록이어야 하는 문서에서는.

**3. 대량 치환 후 구조적 무결성은 텍스트 내용과 무관한 불변량으로 검증한다**
- 라인 단위 문자열 치환을 수천 건 적용한 뒤, "## v버전" 헤더 개수나 "## P번호" 헤더 개수처럼 텍스트 내용과 무관하게 파일 전체에서 셀 수 있는 구조적 불변량이 치환 전후 정확히 일치하는지 확인한다. 이 프로젝트에서는 두 파일 모두 헤더 개수가 정확히 보존됐음을 확인해 "일부 항목이 통째로 사라지거나 중복되지 않았다"는 확신을 얻었다 — diff의 순수 삽입/삭제 라인 수 비교(±1줄 같은 사소한 오차)만으로는 이 확신을 주지 못한다.
### TM-X. AI 인프라 사이클: Capex 시차 가설 vs 재투자 함정 + Memory P vs Neocloud Q·Capital [2026-07-20]
> 출처: 사용자 제공 미국시장 정밀 분석 텍스트, Google Q2 capex 논쟁문, 메모리/네오클라우드 9-part thread, KOSPI/EWY 및 미국 지수 차트 8장, X 링크 9건. 구현: `AIO_AI_INFRA_CYCLE_REFERENCE`, `CHAT_CONTEXTS`, `SCREENER_DB` ticker memo, `MACRO_KW`/`TECH_KW`, `public-data/user-research-digest.json`. `sourceKind=REFERENCE`; 수치·차트 레벨·외부 링크 본문은 현재값으로 승격하지 않는다.

**1. 두 가설을 동시에 유지한다**
- **Capex-lag/illusion 가설**: 수요·계약·backlog가 이미 확인된 상태에서 TPU/GPU 재고·용량 선투입과 매출 인식 사이의 시차가 FCF를 먼저 누른다. 판정 질문은 backlog가 매출로 변환되는 속도가 비용·감가상각을 앞서는지다.
- **Reinvestment-trap 가설**: GPU/TPU의 경제적 수명이 짧고 frontier-model 경쟁이 재투자를 생존 조건으로 만든다면, capex 이후의 수확기가 오지 않거나 감가상각·차입비용 산이 수익화를 계속 압박한다. 동시다발 hyperscaler 증설은 공급과잉·가격하락의 꼬리위험을 만든다.
- 숫자(예: backlog, capex, hyperscaler 합산 전망)는 모두 사용자가 제공한 당시 참고값이며, SEC/기업 공시·실적·채권시장 데이터로 재확인하기 전까지 `REFERENCE`로만 남긴다.

**2. 분석 모델을 둘로 분리한다**
- **Memory = P game**: ASP/가격 상승률의 변화, 이익 추정치, 배수 압축/확장을 함께 본다. 낮은 PER은 싸다는 뜻일 수도 있지만 사이클 이익 붕괴를 선반영한 경고일 수도 있다.
- **Neocloud = Q·capital game**: Q(가동률·물량)가 하락하는 compute/token 가격을 이기는 동안 rental yield − funding cost − GPU depreciation − lease burden 스프레드가 유지되는지 본다. CoreWeave/Nebius/IREN은 같은 AI 인프라가 아니라 서로 다른 Q·spread·capital 조합으로 비교한다.

**3. 2026-07-20 시계열을 읽는 순서**
- 당일 반도체 반등은 1주/1개월 낙폭과 분리하고, 거래량·실적·가이던스·breadth가 뒤따르는지 확인한다. 일봉 반등만으로 바닥 확정하지 않는다.
- 지수는 SPY/QQQ와 RSP/IWM/IJH/QQEW를 함께 놓고, 상위 기술주 지지와 시장 내부 확장을 분리한다. AIO의 최신 `screener.json` breadth는 공식 거래소 breadth가 아닌 AIO 유니버스 연구값으로 라벨링한다.
- KOSPI/EWY 차트는 120일선·피보나치·추세지지에 대한 반응을 보여주는 참고 도식이다. V자/이중바닥·지지선 가격을 단정하지 말고 종가·거래량·추가 flow로 확인한다.
- 미국 지수 차트는 채널·추세선·리테스트·oscillator를 위험지도처럼 읽는다. 패턴명보다 failed retest, 거래량, 상대강도, breadth의 동시성을 우선한다.

**4. 판정 게이트(Q1~Q5)**
- `Q1`: capex 증가율이 revenue 증가율 아래로 내려오는가?
- `Q2`: backlog/계약 매출 인식이 depreciation·funding 비용보다 빠른가?
- `Q3`: memory P의 가격/이익/배수와 neocloud Q의 가동률/스프레드/자본을 분리 측정했는가?
- `Q4`: breadth 약화가 VIX·real yield·HY OAS·유가와 결합해 systemic deleveraging으로 번지는가, 아니면 credit가 안정된 selective rotation인가?
- `Q5`: power/cooling/optics/network/storage와 Korea/EWY leadership이 AI 수요·수익화·자금조달을 실제로 확인하는가?

**5. 운영 반영 원칙**
- 현재 AI 답변은 `AIO_AI_INFRA_CYCLE_REFERENCE`를 framework로만 주입하고, 현재 수치·판정은 `LIVE/SNAPSHOT/official` evidence에서만 만든다.
- `GOOGL`, `MU`, `AMD`, `CRWV`, `NBIS`, `IREN`, `SNDK`에는 `[2026-07-20 REFERENCE]` memo를 붙였지만, memo freshness와 최신 SEC/실적/news를 함께 표시한다.
- R2/Worker와 같은 운영 endpoint는 자료의 분석 근거와 분리한다. Worker health/soak은 배포 운영 gate이며 이 자료의 주장에 대한 검증으로 간주하지 않는다.

**6. 차트 판독과 행동 대응을 분리해 재사용한다**
- 차트는 `시장 맥락 → 추세/이동평균 → 구조적 지지·저항/채널·confluence → reclaim/failed retest → 거래량·breadth·상대강도·credit/volatility → oscillator → 무효화·다음 관찰창` 순서로 읽는다. 패턴명이나 한 개 캔들만으로 반전/바닥을 확정하지 않는다.
- 행동은 `wait → probe → hold → protect` 상태로 표현한다. wait는 좁은 breadth·저거래량 반등에서 추격하지 않고, probe는 독립 확인이 2개 이상일 때 가설을 단계적으로 시험하며, hold는 수익화·스프레드·자금조달이 함께 유지될 때 조건부 유지하고, protect는 breadth·VIX·HY OAS·실질금리·유가 스트레스 또는 계약/조달 훼손 시 레버리지와 노출을 재평가한다.
- 모든 답변은 `결론/국면 → 관측 evidence → reference evidence → 추론 → 변화/불변/누락 → 확인·무효화·시간창` 순서를 지킨다. 실행·비중은 자동화하지 않고 사용자 mandate에 남긴다.

### TM-XI. Daily briefing current/reference comparison bridge [2026-08-12]
> Source packet: user-supplied DeepDive Korea/US closes, Amit recap, and Ariel screenshot. Durable ledger: `RESEARCH-INTEGRATION-2026-08-12-DAILY-BRIEFING.md` and `public-data/user-research-digest.json`.

- The daily briefing is the first visible consumer. It compares the canonical current cut against dated reference observations instead of making the supplied report look like a live quote.
- The reusable narrative is `rates/oil/FX → duration and flow`, `AI demand → memory/compute/power`, and `earnings reaction → breadth/relative strength`. Each branch closes with a next check and an invalidation condition.
- Session chronology is first-class: US close, KST report publication, KRX close, screenshot post timestamp, and the CPI release window are distinct fields. A post timestamp is never silently used as the event timestamp.
- Secondary, attributed, and screenshot observations remain `REFERENCE`/`reference-only`; no exact social-post number, OCR level, flow, financing, dilution, shipment, or earnings claim is promoted without primary reconciliation.
- The same structured fields fan out to macro, FX/bond, technical, breadth, themes, fundamental, screener, ticker, portfolio, options, Korea pages, market news, and AI retrieval. This is a knowledge/context integration, not a quiz or practice feature.

### TM-XII. Relationship-first encyclopedia: r-star, AI storage and supply networks [2026-08-15]
> Sources: New York Fed r-star/HLW and market-comparison research, June 2026 FOMC/SEP, BLS June CPI, Sandisk 2026 Investor Day and technical releases, PagedAttention, NVMe, 3D NAND reliability research, SIA manufacturing/ecosystem, NIST SCRM, DOE data-center infrastructure and OIF co-packaging. Leonardo Boquillon's site is visual-information-architecture reference only.

**1. 지식 구조**
- 관계 지도는 `정의 → 중요성 → 작동 원리 → 확인 지표 → 반증 조건`을 node 계약으로, `from → to + type + label + criticality`를 edge 계약으로 사용한다.
- 초보자는 broad system/stage에서 시작하고, guide·criticality·검색으로 범위를 줄인 뒤 한 node의 상세와 근거를 읽는다. dense graph 자체보다 명시적 edge와 텍스트 대안이 우선이다.
- 제3자 지도에서 참고한 것은 graph/list 전환, group·tier·criticality 필터, chokepoint drill-down, detail rail이라는 상호작용 문법이다. 자체 회사 수·dependency 수·node 크기·병목 등급은 AIO 사실로 복제하지 않는다.

**2. 중립금리의 학문적 경계**
- 실질 중립금리 `r*`는 경제가 잠재 수준에 있고 물가가 안정적일 때의 이론적 실질 단기금리다. 직접 관측되지 않으므로 HLW·DSGE 등 모델, 데이터 vintage, 추정 오차를 함께 기록한다.
- 명목 중립금리는 근사적으로 `r* + 장기 기대인플레이션`이다. 당월 headline/core CPI는 현재 물가 구성의 evidence이지 장기 기대물가 자체가 아니다.
- 정책 스탠스는 `정책금리 − 추정 명목 중립금리`로 읽되 대차대조표·신용스프레드·재정·달러·전달 시차를 함께 본다. 2026-06 목표범위 중간값 3.625%와 SEP 장기 중앙값 3.1%의 약 +50bp 격차는 dated briefing example이다.
- 장기 TIPS·국채는 기대 단기금리 외 기간·유동성·인플레이션 위험 프리미엄을 포함할 수 있다. 시장값을 r*의 관측치로 치환하지 않고 모델-시장 불일치를 별도 반론으로 보존한다.

**3. AI 추론에서 NAND·FCF/share까지**
- 긴 context와 동시성은 KV cache 용량·대역폭을 키운다. PagedAttention은 paging과 fragmentation/sharing 문제를 뒷받침하지만 모든 cache가 SSD로 내려간다는 계수는 제공하지 않는다.
- SSD는 NAND만이 아니라 controller·FTL·ECC·firmware·NVMe·qualification의 시스템이다. 평가 단위는 IOPS·tail latency·bandwidth·endurance/retention·power/TB·cost/bit이다.
- Sandisk thesis는 `workload → KV cache/staging/fast data lake → enterprise SSD/NAND → NBM mix·volume·floor → bit/wafer·yield·JV·capital intensity → reported FCF/share → 자본환원`으로 검증한다.
- FY28~30 성장·non-GAAP margin·adjusted FCF 목표, NBM coverage·duration, HBF 성능·sample roadmap은 회사의 forward-looking claim이다. RPO/TCV≠매출≠현금, adjusted FCF≠모든 즉시 환원 가능 현금, HBF roadmap≠현재 매출이라는 경계를 유지한다.
- 반증은 계약/floor 수정, 고객 집중, mix·margin 정상화, BiCS yield·qualification 지연, capex·운전자본·세금 증가, diluted shares·고가 buyback, HBF 표준/샘플/채택 지연이다.

**4. 공급망·데이터센터·CPO**
- 반도체는 SIA의 R&D→설계→전공정→후공정→system/demand 뼈대를 쓰고, 각 관계에 qualified substitute·지역·tier·lead time·evidence·mitigation을 붙인다. node 크기나 회사 수만으로 chokepoint를 판정하지 않는다.
- 데이터센터는 `발전·송전 → 변전·배전 → 건설·전기 → 열관리 → rack → optical/network → 유료 수요·utilization·OCF/ROIC`로 본다. announced MW·CAPEX·GPU count·backlog·가동률·매출은 서로 다른 단계다.
- CPO는 switch ASIC, silicon photonics, III-V/InP laser, hybrid bond/package, fiber/connector, 표준·운영의 공동 시스템이다. demo/framework는 volume shipment·field reliability·supplier criticality 증거가 아니다.

**5. 실제 소비 경로**
- `public-data/knowledge/relationship-guides.json`이 5 guides/35 nodes/31 edges의 canonical relationship artifact다.
- Atlas `관계 지도` 탭이 guide rail, criticality filter, stage columns, explicit edge list, node detail과 source disclosure를 소비한다.
- 2차 학문 보강은 여섯 denominator를 고정한다: r*의 Kalman/one-sided/two-sided·data vintage, `KV bytes ≈ 2×layers×KV heads×head dimension×bytes×active tokens`, reported OCF→FCF 대사, 공급망 `time-to-qualify/recover/survive`, 연간 `PUE = facility energy / IT energy`와 WUE·CUE·useful work, CPO optical link budget·laser serviceability. 어느 식도 단독으로 기업 수요·매출·양산을 증명하지 않는다.
- Principles D6, glossary, SNDK screener memo, player/product/currentness registry, `user-research-digest.json`, knowledge sources/claims/articles가 같은 경계를 공유한다.
- current price·yield·CPI·financial·signal은 기존 canonical live/snapshot/official producer만 소유한다. 이 통합은 교육·분석 framework이며 주문·추천·현재값 승격을 수행하지 않는다.
### TM-XIII. 13F 기관 커버리지: SEC 검증 원장과 Telegram/X 발견 레이어의 분리 [2026-08-16]
> 출처: SEC EDGAR 2026-03-31 13F-HR/HRA 원문 색인·정보표, SEC Form 13F 데이터셋 설명, `@insidertracking` 공개 미러의 2026Q2 게시물 요약. 구현: `public-data/masters/manager-catalog.json`, `src/ui/pages/masters.js`, `public-data/masters/index.json`. X 검색 페이지는 브라우저 도구에서 본문을 반환하지 않아 소비하지 않았다.

**1. 현재 연결 상태**
- 큐레이션된 우선순위 기관·대가 23개를 카탈로그에 등록했다. 이 중 SEC 신고 메타데이터(기관명·CIK·보고분기·접수일·accession·정보표 URL)를 공식 색인으로 확인한 신규 기관은 15개이며, 기존 7개 기관의 원문 행·분기 비교 원장은 계속 `holdings.json`의 검증 레이어가 소유한다.
- 신규 15개는 Bridgewater, Citadel, Oaktree, Tiger Global, Soros, Lone Pine, Third Point, Coatue, TCI, Viking, Akre, ARK, Elliott, Altimeter, JPMorgan이다. 정보표 행·표지 합계·CUSIP 정규화·인접 전분기 비교를 아직 재실행하지 않았으므로 `PENDING_SEC_ROW_IMPORT`로 표시한다. 메타데이터를 보유한 것이 포트폴리오 행을 보유했다는 뜻은 아니다.
- Telegram `@insidertracking` 2026Q2 게시물 6건과 Harvard 요약 1건은 기관명·티커 힌트만 `discoveryLeads`에 보관한다. CIK/SEC accession/정보표가 없는 요약은 보유·비중·매수/매도 값으로 승격하지 않는다. X `13F` 검색은 본문을 읽지 못한 상태를 기록하고 추정하지 않는다.

**2. 학문적·법적 해석 프레임**
- Form 13F는 기관투자매니저가 분기 말 Section 13(f) 보고가능 증권을 신고하는 스냅샷이다. 제출은 분기 말 뒤 최대 45일 지연될 수 있고, 현금·대부분의 공매도·비상장 자산·비보고 파생·전체 해외 익스포저를 포함하지 않는다. 따라서 화면의 `reported value`는 전체 AUM이나 순노출이 아니다.
- 인물명(버핏·달리오·마크스 등)은 설명용 별칭일 뿐 법적 데이터 owner가 아니다. 실제 owner는 SEC filer와 CIK이며, 여러 운용법인·펀드·옵션·공동재량을 개인 계좌처럼 합산하지 않는다.
- 전분기 변화는 평가액 차이가 아니라 정규화된 CUSIP + put/call + share type의 주식 수 변화로 판정한다. 가격 변화, 분할·합병·CUSIP 변경·수정공시는 거래로 오인될 수 있으므로 corporate-action 보정 전에는 보류한다.

**3. 운용 연결 프레임**
`manager CIK → SEC submissions/filing index → 13F-HR 또는 13F-HR/A → information table XML → cover/table 합계 검산 → CUSIP·share class·put/call 정규화 → 인접 분기 비교 → masters·ticker·기관흐름 참고 레이어` 순서로 연결한다. 이 순서를 건너뛰는 Telegram/X 요약은 `DISCOVERY_SECONDARY`로만 남긴다.

**4. 반증·승격 게이트**
- 최신 분기 accession 부재, amendment 미반영, cover/table 총액 불일치, CUSIP 매핑 실패, 전분기 누락, row count 불일치가 하나라도 있으면 `PENDING_SEC_ROW_IMPORT` 또는 `STALE_REFERENCE`를 유지한다.
- `verifiedRowsConnected`와 `secMetadataVerified`를 별도 지표로 노출한다. 기관 수를 늘리는 것과 실제 행·수치가 검증되는 것은 다른 진척도다.

### TM-XIV. SEC 원문 행 미리보기와 전체 원장 승격 규칙 [2026-08-16]
> 출처: SEC EDGAR information-table XML의 연결된 행(Altimeter·TCI·Akre·Viking·Third Point). 구현: `public-data/masters/manager-row-previews.json` 및 Masters 페이지의 `SEC_ROW_PREVIEW` 렌더러. 미리보기 60행은 전체 포트폴리오가 아니다.

**1. 왜 미리보기와 원장을 분리하는가**
- SEC XML에서 issuer·title·CUSIP·reported value·shares·share type을 실제로 읽었다는 것은 해당 행의 원천 증거가 있다는 뜻이지, 해당 기관의 전체 보유 행·cover 총액·순노출을 재구성했다는 뜻이 아니다.
- 따라서 미리보기는 초보자가 `reported value`와 `shares`의 의미를 확인하고 원문으로 이동하는 교육 레이어다. 비교·섹터·비중·시그널·AI 행동 문구의 producer가 될 수 없다.

**2. Q1~Q5 검증 질문**
- Q1 사실성: 행의 issuer/CUSIP/title/value/shares가 공식 XML과 일치하는가?
- Q2 완결성: 정보표 전체 행 수와 cover page 합계가 일치하는가? 미리보기 행 수를 전체 행 수로 오인하지 않았는가?
- Q3 시간성: 보고분기·제출일·amendment·인접 전분기 accession이 분리되어 있는가?
- Q4 정규화: CUSIP share class, put/call, warrant, 분할·합병·티커 변경을 거래 변화로 오인하지 않았는가?
- Q5 사용범위: `SEC_ROW_PREVIEW`가 `VERIFIED_ROWS`로 승격되기 전에는 비교·sector·추천·현재가격과 결합하지 않는가?

**3. 승격 조건과 무효화**
- 다섯 질문을 모두 통과하고 cover/table 합계, row count, CUSIP 정규화, 인접 분기 비교를 재현한 경우에만 `CONNECTED_IN_HOLDINGS_ARTIFACT`로 이동한다.
- XML 접근 실패, amendment 발견, 합계 불일치, CUSIP 매핑 실패, 전분기 부재가 있으면 미리보기는 유지하되 `PENDING_FULL_RECONCILIATION`으로 되돌린다. 행을 삭제하거나 값·비중을 추정해 채우지 않는다.

### TM-XV. 대형 기관·대학기금·AI 신흥 펀드의 filer 분리 [2026-08-16]
> 출처: SEC EDGAR Q1 2026 filing index 및 `@insidertracking`/BlockBeats 공개 게시물. 구현: `public-data/masters/manager-catalog.json`. Telegram/X 언급은 후보 탐색용이며 SEC filer·CIK가 canonical owner다.

- BlackRock, Goldman Sachs, Citi, Harvard Management Company, Situational Awareness LP(Leopold Aschenbrenner)를 추가해 카탈로그를 28개로 확장했다. 다만 BlackRock·은행·대학기금은 결합 신고주체이므로 개인 또는 단일 전략 펀드의 포트폴리오로 해석하지 않는다.
- Situational Awareness는 Telegram/BlockBeats에서 Leopold의 AI·반도체 포트폴리오로 언급됐지만, 실제 runtime owner는 `Situational Awareness LP`, CIK `0002045724`의 SEC 13F다. 게시물의 Q2 요약과 SEC Q1 2026 신고를 섞지 않는다.
- BlackRock은 여러 법인과 13F-NT/13F-HR가 공존한다. 이번 카탈로그는 Q1 2026 결합 13F-HR CIK `0002012383`을 우선 연결하고, BlackRock Fund Advisors·BlackRock Institutional Trust 등의 별도 filer는 중복 집계하지 않는다.
- Goldman Sachs와 Citi도 고객·시장조성·은행 계정이 섞인 기관 신고주체다. SEC 행을 가져오기 전에는 `reported value`를 자체 운용 AUM, 고객 순노출 또는 개인 대가 포트폴리오로 표시하지 않는다.
- Harvard Management Company는 대학기금의 13F 신고주체다. 대학 전체 자산·비공개·대체투자를 대표하지 않으며, `Harvard Management Co Inc`와 대학의 교육기관 정체성을 데이터상 분리한다.
- SEC 정보표에서 실제로 연결한 preview 레이어도 Situational Awareness 10행과 Harvard 10행을 추가해 총 7개 기관·80행으로 확장했다. BlackRock·Goldman·Citi의 대용량 정보표는 우선 CIK/accession 메타데이터만 연결하고, 임의로 일부 행을 복사해 전체 포트폴리오처럼 보이지 않게 유지한다.

### TM-XVI. 초보자 핵심 기관 선별: 규모·운영자·전략의 3축 [2026-08-16]
> 출처: Vanguard, BlackRock, State Street, Fidelity, Capital Group, T. Rowe Price, Wellington, Dimensional, Citadel의 공식 리더십·회사·연차/실적 자료와 SEC EDGAR filing index. 수치는 회사 전체 AUM/AUA 또는 investment capital의 공식 발표값이며 13F reported value와 동일하지 않다.

**1. 왜 38개로 정리했는가**
- 초보자 화면은 유명세만 모은 목록이 아니라 `인지도·교육가치·규모·운영자 식별·SEC 추적 가능성`을 동시에 만족하는 BEGINNER_CORE 층으로 제한한다. Lone Pine, Coatue, Akre, Altimeter는 기본 목록에서 제거했고, 유명 대가 Mark Minervini는 별도 방법론 레이어로 복원했다.
- 38개는 `기관·패시브 → 액티브 장기 → 가치·매크로 → 퀀트·멀티전략 → 행동주의·성장 → 대학기금·AI 신흥`의 37개 SEC filer 학습 묶음과, 별도의 1개 방법론 프로필로 구성된다. 목록의 개수 자체가 우수성이나 추천 순위를 뜻하지 않는다.

**2. 운영 책임자와 법적 filer를 분리한다**
- 카드의 `운영 책임자`는 초보자가 전략의 대표 인물을 찾기 위한 교육용 연결이다. 법적 데이터 owner는 여전히 SEC filer·CIK·accession이다. 예: Berkshire는 2026년 CEO Greg Abel과 legacy capital allocator Warren Buffett를 분리하고, Bridgewater는 CEO Nir Bar Dea와 창업자 Ray Dalio를 분리한다.
- BlackRock·Vanguard·State Street·Fidelity·Capital Group처럼 여러 법인과 상품이 있는 플랫폼은 CEO/CIO가 회사의 운영 맥락을 설명할 뿐, 한 개인의 13F 포트폴리오라고 합산하지 않는다.

**3. 규모값을 AUM과 13F에서 분리한다**
- 공식 규모 참고값은 다음처럼 날짜·단위·범위를 같이 기록한다: BlackRock `$14T+ AUM`(2025년 말 회사 편지), Vanguard `$12.5T global assets`(2026-02-28), State Street `$6.3T AUM`(2026-06-30), Fidelity `$7.1T managed assets` 및 `$18.0T AUA`(2025-12-31), Capital Group `$3.3T+ AUM`(2025-12-31), T. Rowe Price `$1.83T client assets`(2026-04-30), Citadel `$71B investment capital`(2026-07-01).
- `AUM`, `AUA`, `client assets`, `investment capital`, custody/administration은 서로 다른 분모다. 13F의 `reported value`는 Section 13(f) 보고가능 증권의 분기말 스냅샷이며 회사 전체 규모·순노출·현금·공매도·비상장·비보고 파생을 포함하지 않는다. 따라서 화면은 수치를 같은 축으로 합산하지 않는다.
- 공식 단일 AUM이 공개되지 않거나 filer와 비교가 불가능한 경우에는 `공식 단일 AUM 미확인 · 규모 구간만 사용`으로 표시한다. 빈칸을 업계 추정치로 채우지 않는다.

**4. 전략 성격의 학습 분류**
- `패시브·인덱스`: Vanguard·State Street처럼 저비용·분산·장기 기준선을 학습한다.
- `액티브 기본분석`: Fidelity·Capital Group·Wellington·T. Rowe Price처럼 리서치·복리·분산의 조직적 운용을 본다.
- `팩터·퀀트·시스템`: Dimensional·Renaissance·Two Sigma처럼 규칙, 데이터, 모델, 자동화와 turnover/모델 위험을 본다.
- `멀티전략·매크로`: Millennium·Citadel·Tudor·Bridgewater처럼 레짐, 리스크 예산, 동적 헤지와 전략 분산을 본다.
- `가치·집중·행동주의`: Berkshire·Oaktree·Baupost·Pershing·ValueAct·Starboard·Trian처럼 하방, 촉매, 거버넌스, 장기 보유를 비교한다.
- `성장·테마·특수상황`: ARK·Tiger·Situational Awareness·Scion 등은 고변동·이벤트·테마 위험을 별도 학습한다. 전략 라벨은 13F 행만으로 추론한 현재 포지션이 아니라 공개된 조직/운용 철학을 요약한 것이다.
- Mark Minervini는 유명한 모멘텀·성장·손실 제한 교육자이므로 초보자 학습군에 남긴다. 다만 SEC filer/CIK/13F 행이 없는 `METHOD_ONLY` 프로필이며, 운영 규모·보유 종목·reported value를 생성하거나 기관 포트폴리오로 표시하지 않는다.

**5. 런타임 반영과 승격 경계**
- `manager-catalog.json`이 38개 profile(37개 SEC filer + 1개 method-only)의 `operator`, `scaleMetric`, `scaleTier`, `strategyProfile`, `teachingUse`를 canonical metadata로 소유하고, Masters 카드/상세 지표가 이를 소비한다. `index.json`, 정적 계약, Chromium 게이트는 38/30/7/5/55 수치를 검증한다.
- SEC metadata 30개는 CIK/accession/정보표 링크가 확인된 상태이고, 실제 원문 행이 연결된 manager는 7개다. 미리보기는 5개/55행이며 전체 행·cover 합계·CUSIP 정규화·인접분기 비교 전에는 `PENDING_FULL_RECONCILIATION`이다.
- 기관의 유명도·AUM·대표 운영자·전략 성격은 초보자 탐색을 돕는 분류다. 이 세 축 어느 것도 보유 종목, 수익률, 매수/매도 신호, 투자 권고를 생성하지 않는다.
### TM-XVII. 공개 시장 학습 아티클의 단계형 판단 루프 통합 [2026-08-23]
> 출처: 사용자가 제공한 `@blazingbees` 공개 게시물 9건 및 단계형 아티클 라이브러리 화면 6장. 상세 원장: `RESEARCH-INTEGRATION-MARKET-LEARNING-2026-08-23.md`. 런타임 구현: `public-data/principles/reference-curriculum.json`, `src/ui/knowledge/reference-curriculum.js`, `src/ui/pages/principles.js`.

- 이 자료의 durable contribution은 특정 종목이나 가격이 아니라 `가설 → 증거 → 시장 반응 → 포지션 크기 → 무효화 → 복기`의 반복 루프와 0~10단계 progressive disclosure 구조다. 원문 숫자·당시 시장 전망·특정 증권사 규칙은 현재 데이터로 승격하지 않았다.
- 시장 원리 자료실에 단계형 커리큘럼을 lazy-load로 추가했다. 각 단계는 `목표·핵심 질문·레슨·작동 구조·무효화·원문 source note·전문 화면 route target`을 가지며, 전문 화면 이동 시 원래 원리 페이지로 돌아오는 맥락을 보존한다.
- 기존 `CHAT_CONTEXTS` 관련 분석가 컨텍스트에도 동일한 루프를 `REFERENCE` 프레임으로 주입했다. 현재 수치·재무·거시 숫자·매매 행동은 주입된 LIVE/SNAPSHOT/공식 evidence만 사용하고, 아티클 프레임은 질문·반증·복기 구조로만 사용한다.
- `가격·가치·좋은 기업`, `지수·시장 전체`, `기관·외국인 수급`, `물타기·불타기`, `자발적 축소·반대매매`를 같은 라벨로 합치지 않는다. 구성·기준일·규칙·계좌 맥락·시장 반응을 분리해 읽는 경계를 유지한다.
- 스크리너에는 새 factor나 매수 점수를 추가하지 않았다. 주도성은 가격·거래량·상대강도·유동성으로 검증할 수 있는 학습 질문으로 연결하고, 실제 수치와 ranking은 기존 canonical producer만 소유한다.
- 리서치·공시·탐방 정보는 발견 레이어와 검증 레이어를 분리한다. 1차 자료·공식 통계·공시·시장 데이터가 없는 기간성 주장은 `REFERENCE`로만 표시한다. 정보량이 늘어도 반대 증거와 무효화 조건이 없어지면 에코챔버로 간주한다.
- 신용·담보·반대매매는 공식 거래소·증권사 문서 없이는 특정 시각·비율로 일반화하지 않는다. 지수·ETF·선물은 시가총액 가중·구성·유동성·바스켓 전달 경로를 확인한 뒤 현재 관측과 결합한다.
- 다음 승격 조건은 source tier, as-of, unit, allowed use, invalidation을 갖춘 canonical evidence다. 이번 코드 통합 후 테스트/브라우저 검사는 사용자 지시에 따라 실행하지 않았다.

### TM-XVIII. 고금리 국면의 교차자산 해석 규칙: 실질금리·장단기·시장 폭·신용 [2026-10-02]
> 출처(REFERENCE, 사용자 제공): 윤지호 인포맥스라이브 2026-09-30 방송 요약, X @laylaperfume 9/28·9/29·9/30 미국 증시 데일리 요약. 런타임 구현: `src/domain/briefing/market-read.js`(P1389/P1390), FRED `DFII10`·`T10YIE` 및 5관측 변화(`scripts/fetch-data.mjs`).

- **Q1 논지:** "금리가 5%를 넘었는데도 폭락하지 않았다"는 안이한 해석과 달리, 문제는 금리 **수준과 원인**이다. 명목금리 상승이 실질금리 주도이면 물가보다 주식 멀티플에 직접 부담이다(윤지호). 데일리 요약은 같은 국면을 "지수는 대형 기술주가 방어하지만 하락 종목이 우세하고, 장기금리가 위험선호 전환을 막는다"로 관찰했다.
- **Q2 모델 전환:** "유가만 잡히면 된다"(물가 단일 경로) → 명목금리 = 실질금리 + 기대인플레로 분해하고, 단기금리(정책 기대)와 장기금리(기간 프리미엄·성장·국채 수급)를 분리해 읽는다.
- **엔진 규칙으로 승격(관측 데이터로 검증 가능):** 실질금리 vs 기대인플레 주도(`real-yield-led`/`breakeven-led`), 베어 스티프닝/플래트닝(2Y vs 10Y 5일 변화), 달러 약세 속 장기금리 상승(내부 요인), 지수 보합인데 상승 종목 45% 미만(대형주 방어), 전 종목 고른 하락(전반적 디리스킹), 소형주 소외 + HY 안정 = 신용이 아닌 금리 부담, 금 약세 + 금리 상승 = 안전자산보다 긴축 공포, 금리 1년 최고권 + VIX 20 미만 = 질서 있는 조정, HY 5일 +15bp 확대 = 조달 여건 악화.
- **출처 간 이견 보존:** 윤지호는 HY 3% 초과를 "돈 구하기 어려워짐"으로, 데일리 요약은 HYG 개선을 "신용 위험 자체는 감소"로 본다. 엔진은 평균을 내지 않고 **수준(3%대 = 조달 부담)과 추세(5일 변화)**를 함께 표기한다.
- **Q3 무효화:** 실질금리 상승이 멈추거나 기대인플레 주도로 바뀌면 멀티플 부담 논지는 약해진다. 시장 폭(50일선 위 비율)이 40% 위로 회복되면 "좁은 장세" 판정은 해제된다. HY 350bp 돌파는 "공포는 신용으로 번지지 않았다" 판정을 뒤집는다.
- **Q4 구조:** AI 투자 자금 수요 → 국채 5%·회사채 7~10% 조달 비용 → "그보다 높은 마진을 낼 수 있나"(ROIC vs 조달비용) → 하이퍼스케일러·엔비디아 자금 구조(지분투자·GPU 판매·외상 공급) 의심 → 금리와 연동된 변동성.
- **Q5 인접 영향:** 고금리·원화 강세 → 한국 실적 시즌 부담, 중소형·금리 민감 업종 소외, 메모리는 가격(P)보다 물량(Q) 사이클(2028 전망, 의견).
- **승격하지 않은 것(데이터 공백·의견):** 일드갭(10Y 5% ≈ PER 20배 vs S&P 선행 PER 19.7배)은 선행 PER 원천이 없어 미구현. 10월 FOMC 인상 확률(70%→52%→37%)·MU 내재 변동폭(7.5%) vs 실제 반응(0.5% 미만, 선반영)·크립토 청산 비율은 원천이 없어 미구현. 박스권·2028 Q 사이클·코스피 8천 불가·"우려가 쏟아질 때 매수"·한국 주주가치(솔리다임 해외상장·시행령 후퇴)·프랑스 신용 리스크는 날짜가 붙은 의견이며 현재 신호로 표시하지 않는다.

### TM-XIX. a16z State of Markets II (2026-09-30): 이익 주도 시장·AI 설비투자·비트→아톰 [2026-10-03]
> 출처(REFERENCE, 사용자 제공 PDF 90쪽 + 뉴스레터): a16z "State of Markets II" (David George, 2026-09-30). 수치는 각 차트의 원출처·기준일을 따른다(CapIQ 8/28·8/30, Vanguard/Bloomberg 7/31, JPMAM 8월, BofA 8월, BNP Paribas 8월, TrendForce 9/14, Silicon Data 9/7, S&P/CapIQ 9/14). 현재 데이터로 승격하지 않는다.

- **Q1 논지 — "버블이라 부르기 어렵다":** S&P 500 연초 대비 가격 +12.7%는 EPS +27.7%와 PER −11.7%의 합이다(기술 +22.1% = EPS +55.7%, PER −21.6%). 신고가는 가격이 아니라 이익이 만든다. 기술주는 S&P 500 이익의 약 49%·시가총액의 약 55%, 2026년 이익 증가분의 약 76%. 기술주 이익 증가율은 높은 기저에서 49%→71%(26년 3·4분기)로 가속.
- **Q2 모델 전환 — 비트에서 아톰으로:** 지난 사이클은 소프트웨어(자본 경량)였고, 이번엔 반도체·메모리·전력·광통신·냉각·건설(자본 집약). 미국 GDP 대비 하드웨어 투자가 0.5%대에서 약 1.5%로 급증(Deutsche Bank). 하이퍼스케일러 설비투자 2024 $241B → 2025 $416B → 2026 약 $777~791B → 2027E 약 $1.07~1.1T(Vanguard·JPMAM 집계). 매년 시장 추정치가 실제보다 낮았다.
- **Q3 구조 — 돈의 흐름:** AI 설비투자 $100 = 반도체 50(가속기 25 · 메모리 15 · CPU·서버 10; 이 중 반도체 장비 WFE 약 8) · 전력 20(전력 분배 6.5 · 계통 연결·자가발전 10 · 현장 배전 3.5) · 네트워크 15(네트워크 칩 3 · 케이블 2 · 스위치 4.5 · 광 트랜시버 5.5) · 냉각 7.5 · 시설·건설 7.5 (BNP Paribas 추정, 2026-08). WFE 하위 항목 중 리소그래피 표기는 원 도표에서 합계와 맞지 않아 값을 인용하지 않는다.
- **병목 지도(TrendForce 2026-09-14 리드타임):** 가스터빈 260~420주, 변압기 104~260주, MW 스위치기어 52~104주, 니어라인 HDD 50~104주, ABF 기판 48~56주, CoWoS 40~60주, HBM 40~52주, 800G 광 40~60주, DRAM 20~40주, NAND 16~26주, MLCC 12~30주, GPU 시스템 20~30주(균형). "칩은 제때 오지만 만들고 전원을 넣는 것이 문제"다. 원 자료에 기재된 공급사명만 연결하고 추정 매핑은 하지 않는다.
- **자금 조달:** 하이퍼스케일러 FCF/매출이 약 2~5%로 바닥(2026~27), 컨센서스는 2028 이후 회복. 부족분은 회사채·장외(SPV)로 조달하며, 장기물 공급(10년 환산 듀레이션)에서 하이퍼스케일러 비중이 급증. 다만 ROIC 약 20%가 WACC 약 10%·차입 비용 약 4%를 웃돈다(BofA). → TM-XVIII의 "금리·조달 비용 vs AI 마진" 질문과 같은 축이다.
- **수요 근거:** GPU 임대료(B200 $5.69, H200 $3.29, H100 $2.63, A100 $1.59/시간, 2026-09)가 하락하지 않고 올라 "구형 GPU 감가" 우려를 반박. (v57.87 대조: H100 $2.63은 5월 말 하락 뒤 저점과 같은 수준이라 "올랐다"는 비교 창에 달려 있다 — 기준 시점을 함께 적을 것.) 토큰 수요는 상위 1% 이용자가 주도(넓지만 얕은 도입), 제번스 역설.
- **반도체는 아직 싼가:** 핵심 반도체 NTM PER 약 19.5배, NVDA·AVGO·MU·SNDK는 CY27 EPS 성장 60~80%에도 PER 10~25배. 시장은 사이클 정점 위험을 할인하고 있다(설비투자 의존). 동시에 "좁은 반도체 사이클"(ISM 제조업보다 이익이 먼저 오름).
- **소프트웨어 — 몰락이 아닌 증명 국면:** 고성장(20%+) 비중 약 30%, 흑자 기업 약 75%. 멀티플은 성장률에 비례(수평형 SaaS R² 0.78). 사이버·관측(observability) > 버티컬 > 수평형 순으로 프리미엄.
- **개인 투자자 레버리지:** 레버리지 ETF AUM $192B(반도체 $43B·22%)로 6월 고점권 — 합의된 테마에 레버리지가 쏠려 변동성을 키운다.
- **Q4 무효화:** 하이퍼스케일러 설비투자 가이던스 하향, GPU 임대료 하락 전환, 리드타임 단축(공급 과잉 신호), FCF 회복 지연과 차입 비용 상승이 겹치면 논지가 약해진다.
- **스크리너 반영:** 테마 화면 "AI 설비투자 흐름도"(정적, 출처·기준일 표시), 병목 리드타임 표, 반도체 PER vs 성장 관점은 기업 분석의 질문으로 사용.

### TM-XX. 차트 분석 기법 통합: 셋업 상태·사건 표시·추세 템플릿 [2026-10-03]
> 출처(REFERENCE, 사용자 제공): LazyAlpha 차트 화면 이미지(삼성전자·SK하이닉스·제주반도체·알에프머트리얼즈·에이치피에스피·티엘비·DB하이텍), 린다 라슈케 "12 Technical Trading Rules"(Ian Lee 해설, 2026-09-28), 트레이더 제씨(2026-10-02). 런타임 구현: `src/domain/technical/chart-analysis.js`, `src/ui/components/stock-chart.js`(P1397).

- **구현한 공개 기법:** 미너비니 VCP(최근 연속 수축 구간·깊이 표시)와 추세 템플릿 8조건(n/8 충족과 미충족 항목), 오닐 피벗 돌파(피벗 위 + 50일 평균 1.4배 거래량), 와일더 ADX, S&P 500 대비 6개월 상대강도, 8일 EMA 이탈·회복, 거래량 동반 갭(+4%·2배), 볼린저 밴드 폭 6개월 최저(변동성 압축), 8일선 대비 +10% 이상 과열, 20일 상승일/하락일 거래량 비, 라슈케의 전일 고가·저가 피벗.
- **상태(등급 아님):** 셋업 형성 중 / 돌파 / 돌파 실패 / 피벗에서 멀어진 상승 / 하락 추세 / 뚜렷한 셋업 없음 + 전환 조건. 소유자 결정(2026-10-03)에 따라 A~D 종합 등급·점수는 만들지 않는다(예측력 미검증).
- **반영하지 않은 것(경계):** 진입 GO/HALF, 손절·목표가·손익비, 분할 진입(피라미딩 50/25%)·분할 익절(Trim)·청산 지시는 매매 지시라 표시하지 않는다. 대신 "무효화 가격(마지막 수축 저점)", "8일선 대비 과열"을 사실 정보로 보여 준다. LazyAlpha는 유료·비공개이며 코드·지표를 복제하지 않았다. OpenMarket은 약관상 스크래핑·리버스 엔지니어링 금지로 도입하지 않고, 셸이 이미 로드하는 TradingView Lightweight Charts(Apache-2.0)를 사용한다.
- **라슈케 12원칙 중 일봉으로 검증 가능한 것:** 신고가 뒤 첫 눌림목, 큰 갭은 추세 지속 신호, 전일 고저가 피벗, 수축과 확장의 반복(다우 원칙 4). 장중 원칙(첫 1시간·마지막 1시간·장 막판 거래량)은 장중 데이터가 없어 학습 자료로만 둔다. 공통 결론: 추세는 반전보다 지속될 확률이 높고, 성배는 없다(베이지안 대응).
- **트레이더 제씨 — 이익의 크기가 아니라 기울기와 기대 변화:** 기업 분석에 "이익 추정치 변화 방향"이 필요하다. 현재 추정치 수정 이력을 수집하지 않으므로, 실적 달력 예상치를 매 실행 저장해 변화를 쌓는 것이 다음 단계다(미구현). (v57.87 대조: 이후 consensus-read.js가 최근 4주 추정치 상향·하향 수를 집계해 종목 화면에 보여 준다 — 이 서술의 '미수집'은 과거 상태.)
- **정보 전달 원칙(사용자 제공):** 짧고 잘 정리된 글 → 3초 안에 이해되는 이미지 → 시각자료를 설명하는 음성 순으로 전달력이 높다. 화면 설계는 결론 한 줄 → 차트 → 근거 순서를 따른다(AGENTS.md 협업 원칙에 반영).

### TM-XXI. X 북마크 전수 대조: 시장 폭 확인·차트 단계·준비금 완충·사모신용·AI 물리 병목 [2026-10-16]
> 출처(REFERENCE, 소유자 북마크 834건 직접 확인): 본문·작성자 스레드·인용·Article·이미지 전부. 항목별 원장 `_artifacts/x-bookmarks-20261016/ledger.json`, 분석 노트 `src/domain/research/packet-20261016-x-bookmarks.js`(19개), 정리 `_context/RESEARCH-INTEGRATION-X-BOOKMARKS-2026-10-16.md`.

- **대조 결과:** 투자 관련 732건 중 반영 162 · 부분 331 · 누락 85 · 충돌 5. 수치 주장 1,266건은 AIO 자료로 확인 25 · 방향 일치 284 · 미확인 957 — 날짜가 붙은 가격·잔고·추정치는 현재 데이터로 승격하지 않는다.
- **정정한 충돌:** TGA≠유동성 규칙은 역레포 완충이 있을 때만 성립(바닥이면 준비금 직접 감소, SOFR−IORB로 확인) · 중앙청산은 완충이면서 전환기·급변 때 담보 수요 증폭 · 호르무즈 프리미엄 $5–15는 당시 범위 · 추정치 수정 이력은 이미 4주 집계 제공 · 10/14 패킷 이미지 출처.
- **새 판단 틀(분석 노트):** 지수 돌파는 시장 폭·두 지수 상호 확인으로 검증 / 조정의 질 = 가격 × 이익 추정치 방향 6칸 / 천장 = 이익·멀티플·포지션 세 층 + 조달 악화 결합 / 바닥 4유형(소진·흡수·청산 연쇄·고갈)과 확인 지점 / 클라이맥스 징후와 이동평균 대비 ATR 배수 / 돌파는 사건이고 판단은 후속·베이스 순번 / Kell 가격 순환 단계 / 지수 하락 종가일 상대 회복력 / 준비금 완충 상태의존 / 유동성 세 층(자금 이동·신용 창출·담보) / 사모신용 환매 대기열·평가 지연 / 고용·물가 성분 분해(해고형·이직형, 공통·개별, 분자·분모) / 네 자산 같은 날 조합 / 유가 = 비용 프리미엄 + 물량 손실 / AI 전력 = 전달 병목(I²R) / 구리·광학 = 거리 × 시기 / 가격 결정력 = AI 노출 × 기존 고객 가격민감도 / 백로그 질과 조달원 / 사실·관측·추론·가설과 반증 조건.
- **소유자 결정 대기(스크리너 규칙 후보, 미구현):** 포켓 피벗, 분배일 집계, 베이스 번호, ADR% 하한, 하락 종가일 상대 회복력, Stockbee 5·10일 비율, 분기 ±25% 종목 수, 주봉 클라이맥스 징후. 매수·매도 지점·손절·목표가 표시는 여전히 범위 밖.
- **작성자 오독(수치 미사용):** 비상장 BDC의 PIK·자산 커버리지 해석, 이미지의 거래 규모 10배 표기, 분기 EPS 4배 연환산 PER — 프레임만 쓰고 숫자는 버린다.

### TM-XXII. X 북마크 지식 항목 개별 반영: 기존 노트 심화·개념 4개·용어 15개 [2026-10-16]
> 출처(REFERENCE): TM-XXI 원장에서 `integrate = knowledge`이고 상태가 부분·누락·충돌인 185건. 항목별 처리 결과는 v57.91 기록 초안과 함께 남긴다. 화면 문구에는 출처 이름을 쓰지 않고, 날짜가 붙은 숫자는 쓰지 않았다.

- **반영 위치(새 블록 추가가 아니라 기존 노트 심화):** 분석 노트 15개(`learning-core.js` — 변동성 손실 σ²/2·본전 회복표, 신용 위기 = 청구권 분배, 국채 입찰 스톱스루·테일, 자금시장 긴장의 단계(2019년 9월형 대 전면 위기), 일시 인상 대 인상 사이클·논쟁 단계, 수요측 물가·품목 분포, 매출 대 마진 서프라이즈·이벤트 급등의 후속 기한, 가격가중 함정·쏠림의 반대 읽기, 계좌 영향으로 성과 기록, 적층 수율 곱셈·메모리 벽, 이익이 쌓이는 층, 은행의 레버리지·CECL, 데이터센터 임대, AI 예산 잠식, 항로 단축 ≠ 비용 절감) · 개념 사전 20개 이야기 심화 + 새 개념 4개(사모대출·PSR·SOTP·매몰 비용과 재매수 질문) · 산업 지도 노드 33개 · 용어 15개(`screen-term-additions.js`).
- **산업 지도 핵심 보강:** 네오클라우드(결속 운영 환경을 판다·필요 매출 대 귀속 매출·가동 시점 = 전력 붙은 부지 + 자금 붙은 발주·최대 고객 내재화), 메모리(HBM 웨이퍼 대 비트·LTA = 공급 잠금·과점이 진폭을 키움·종료 신호 = 재고와 납기·NAND 접합 전환·HBF는 보완 계층), 파운드리(설계 규칙집 재설계 = 전환비용·신규 팹 장벽·내재화 선언 = 협상 카드·정책 자산 ≠ 투자 매력), 광(모듈 송수신 부품·테스트와 수율 병목·레인 수 = 대역폭 ÷ 레인 속도·패키지 안 광은 가장 늦게), 전력(54V → 800V 직류·SiC/GaN 두 수요·상시 전원 대 평탄화), 자원(한계 수요·부산물 회수·가격 하한 의존), 양자(방식별 강점·공통 요소 쪽 보기).
- **화면에 집이 없는 규칙(참고·미검증, 승격 조건 명시):**
  - 유가와 10년물이 반대로 움직이는 다이버전스는 금리 고점 신호라는 관찰 — WTI·10년물 이력으로 과거 빈도를 확인하기 전에는 시장 해석 규칙으로 쓰지 않는다. 패턴은 여러 시간축에서 완성됐는지 함께 본다.
  - 10년물 금리 대 명목 성장(GDP 디플레이터 포함) 스프레드가 역사 평균보다 좁으면 금리가 성장 대비 낮다는 판단 — 원천이 없어 미구현, 작성자 수치(평균 200~250bp, 최근 약 100bp)는 미확인.
  - 한국 레버리지 배관 사이클: 해외 합성 레버리지 상품 → 스왑 상대방의 국내 현물·선물 헤지 → 확대기에는 대형 반도체 상승·원화 약세, 청산기에는 헤지·환헤지 되감기와 해외 조달 달러 환전으로 주가 하락·원화 강세가 함께 나올 수 있다. 펀더멘털은 방향, 레버리지는 속도와 폭을 정한다. 바닥 점검은 레버리지 상품 거래 급감, 신용잔고·반대매매 감소, 선물 베이시스 정상화. 거래대금이 두 종목과 그 레버리지 상품에 쏠린 시장은 경로 의존 변동성이 커진다(한국 우선순위 2순위).
  - 시스템 매도 소진: 추세추종·위험균형 자금의 매도가 쌓였는데 재량 보유자가 팔지 않았다면 작은 완화 뉴스에도 급반등이 나올 수 있다 — 포지셔닝 위젯은 P1628로 퇴역했으므로 원리만.
  - 시장 포지션 구조: 자금 대부분은 지수와 비슷한 현물 매수이고, 큰 공매도·파생 잔고는 방향 베팅보다 헤지·차익일 가능성을 먼저 둔다.
  - 촉매 문구 대 공식 일정: "착수"·"내재화" 발표는 완공이 아니다. 채용·조직 같은 선행 신호와 제품 일정 대 칩 양산 일정의 공백을 함께 본다.
  - 쏠림의 반대 읽기: 구성 종목 대다수가 고점 대비 크게 빠졌는데(작성자 집계 미확인) 지수를 끄는 대형 기술주의 선행 PER이 시장 평균 수준으로 수렴했다면 이익 주도 집중일 수 있다 — `index-weight` 노트 반론에 붙였다. 쏠림 극단 노트(`packet-20261014.js` crowding-breadth-extreme)의 반론 보강은 research 담당 파일이라 이번 범위 밖이다.
  - 차트 원칙: 다이버전스는 범위 가설이며 금리 결정·물가 발표 같은 1급 이벤트에 무효화된다 / 섹터 폭 0% 극단은 반등 후보이지 신호가 아니며 단기 반전과 일봉 평균회귀가 겹칠 때만 의미 / 한 번 꺾인 추세는 시간과 손상 구간 회복이 필요하다 / 같은 자산군 안에서는 변동성 큰 하위 종목이 먼저 깨진다 / VIX 상단 극단은 평균회귀가 잦지만 하단 극단은 단독 경고가 아니며, 추세 초기의 저VIX는 후발주가 따라붙는 시간이었다는 관찰(10일 유예 통계는 미확인) / 변동성 수축은 방향이 아니라 이동 크기를 예고하고 방향은 시장 국면과 맞춰 본다(표본 짧음).
  - 효율 기술 충격 점검(메모리): 그 기술이 줄이는 메모리가 전체의 몇 %인지 × 절감률, 학습인지 추론인지, 효율이 수요를 늘리는 반동, 메모리 스팟 가격이 실제로 꺾였는지 — 네 단계를 거치기 전에는 급락을 수요 붕괴로 읽지 않는다.
  - 크립토: 네트워크 성장과 토큰 가치 귀속은 다르다. 스테이블코인은 유통 총량이 단기 국채 수요가 되고 거래량은 아니다(용어로 반영). 가격·공급 수치는 쓰지 않는다.
- **정정:** 855행 소프트웨어 대 반도체 로테이션에 관측 주간을 붙여 같은 달 반대 방향 자료와의 충돌을 해소. 샌디스크 분기 가이던스 연환산 PER·PEG 사례는 경기순환주 PER 개념의 반례로 기록(저장소 판단 유지).
- **반영하지 않은 것:** 개인 비중 배분 공지, 개인 도구 홍보, 유료 설문 시점 수치, 하루 시황 리캡, 과거 선례 차트 겹쳐 보기(재현 자료 없음), 13F 수렴 분석(레지스트리에 해당 운용사 없음), 작성자 스스로 추정이라 밝힌 메모리 풀 가설, 반복 보도 노이즈, 목표가·매수 인증·옵션 전략.

### TM-XXIII. X 북마크 11/04: 조정 기저율·사이클 고점 두 시계·신용 층위·매도 뒤 대안 [2026-11-04]
> 출처(REFERENCE, 소유자 북마크 25건 직접 확인 — 투자 17·에이전트 실무 8): 본문·Article 이미지 전부·작성자 스레드·인용 2단계·댓글. 구독자 전용 인용 1건은 읽지 못함. 원장 `_artifacts/x-bookmarks-20261104/ledger.json`, 분석 노트 `src/domain/research/packet-20261104-x-bookmarks.js`(4개), 정리 `_artifacts/x-bookmarks-20261104/PACKET.md`.

- **AIO 자료로 확인한 것:** 11/02 나스닥 -1.07%·S&P 500 -0.51%·다우 +0.41%, 나스닥 10/6 고점 대비 10/30 -7.8%, 합성 공포·탐욕 18.95(외부 19). 신용 스프레드 8/04 → 10/30: CCC 10.19 → 13.27%, 하이일드 2.73 → 3.44%, 투자등급 0.78 → 0.94% — 스트레스가 아래층에 몰려 있다는 해석과 일치. 스크리너 11/03 52주 종가 고점 5% 안 비율: 헬스케어 39%, 기술 5%.
- **다음 관측으로 갈릴 것:** 11/02 종가가 10/30 종가 아래라 반등 시도 1일째가 11/02로 다시 셈. "VIX 종가 20 위 마감 없음" 관찰은 11/02 종가 21.15로 깨짐.
- **새 판단 틀:** 조정은 사건을 숫자로 정의하고 같은 정의의 과거 빈도와 경로가 닮은 사례로 읽는다 / 사이클 업종 고점은 가속도 시계(11/02)와 부호 시계(11/04 증권사 전망)를 함께 두고 이익 전망 방향·후행→선행 PER 간격·재고·매출채권으로 어느 쪽인지 가린다 / 신용은 CCC → 하이일드 → 투자등급 순서와 차환·담보·국유 발행사 상환 실패 경로로 번지는지 본다 / 매도는 다음 보유의 선택(현금·숏·다른 자산)이고 재진입 조건을 함께 적는다.
- **정정한 충돌:** 11/02 "증가율 가속이 꺾이면 고점"과 11/04 "증가율이 마이너스로 돌 즈음 고점"을 어느 한쪽 정답이 아니라 관측으로 가르는 두 시계로 정리.
- **재계산 결과:** 나스닥 1986년 이후 7% 조정 40번 중 8번 약세장, 빠른 조정 32번 중 4번은 Yahoo ^IXIC 일봉으로 같은 정의를 돌려 숫자와 약세장 시작 고점 8개가 모두 같았다. QQQ "하락 장악형 월봉 6번 중 4번"은 고가↑·저가↓·종가 < 전월 저가(바깥 반전)일 때만 재현되고, 글의 도식인 몸통 장악형으로 세면 21번이다 — 패턴 통계는 이름이 아니라 정의를 함께 적어야 한다.
- **구조 대조에서 찾은 것:** 신용 층위 읽기(CCC가 HY보다 먼저, IG 조용)는 AIO에 이미 있다. 매크로 신용 장은 공용 신용 기준값 대신 숫자를 직접 써서 시장 상태와 다른 문턱으로 읽을 수 있다(구현 제안). 유동성은 작성자 합성 지표의 수준 상관보다 AIO의 공개 원천 변화량 읽기가 낫다고 판단해 바꾸지 않았다.
- **반영하지 않은 것:** 관찰 종목 12개·분할 매수 가격, 애널리스트 추천 순위·목표가, 선거 예측시장 확률, 헤지펀드 수급·공매도 잔고, 작성자 자체 합성 지표(유동성·토큰·연산 공급), 증권사 비중 의견.

### TM-XXIV. X 북마크 전수 재독(1,305건): 원인 판정·자금 배관·고용 단계·변동성 재시험·현금 사슬 [2026-11-28]
> 출처(REFERENCE, 소유자 북마크 1,305건을 로그인한 화면에서 직접 읽음 — 본문·스레드·인용·이미지·Article): `_artifacts/x-bookmarks-20261128/`의 행 원장 `rows.json`, 묶음 요약 `batch-summaries/`, 주제별 종합 `synthesis/`. Codex 원장 대조: 맞음 515, 부분 오류 63, 틀림 1, 원장에 없음 726.

- **새 판단 틀(코드가 된 것):** 하루 원인은 후보마다 귀속·보류·제외로 가린다 — 발표는 2년·10년 금리가 서프라이즈 방향으로 움직였을 때만 귀속, 같은 변수가 양방향으로 인용되면 제외(`market/day/day-cause.js`) / 자금 배관은 SOFR−IORB·역레포·TGA·준비금을 같은 주의 변화로 함께 읽고 TGA 증가만으로 흡수라 하지 않는다(`macro/funding-plumbing.js`) / 고용 둔화는 구인→채용→임금→재진입→해고 다섯 단계, 실업률 변화는 분자·분모로 가른다(`macro/labor-ladder.js`) / 기대인플레는 시장 지표와 설문이 함께 오를 때만 탈앵커링 감시(`macro/expectations-anchor.js`) / 지수 저점 재시험 때 VIX가 직전 급등 고점을 못 넘으면 비확인, 당일 등락은 전일 VIX÷√252 범위와 비교(`market/sentiment/volatility-state.js`) / 지수 카드는 돌파 시도·수용·실패와 지수 간 확인·괴리, 10일선 아래 거래량 줄어든 급등은 과매도 반등(`technical/index-read.js`) / 기업 현금은 영업현금→설비투자→FCF 다리, 주식 수 희석, 런웨이를 한 사슬로(`fundamental/cash-chain.js`) / 테마는 가격만이 아니라 층별 실적 근거로(`themes/sector-evidence.js`, `ai-layer-read.js`, `ai-capex-quarters.js`) / 보유 종목은 추세 상태·근거 유지 여부·분할 계획(`portfolio/holding-state.js`). 경로는 모두 `src/domain/` 아래.
- **원문과 다르게 둔 것:** VIX 재시험은 글의 장중 값 대신 종가(같은 공급자·같은 시각 조건을 지키려고). FTD 상승 폭은 글마다 1%와 1.25%로 갈려 기존 기준값을 유지(소유자 확인 대기).
- **답글에서 얻은 것(규칙 근거 글 9건의 답글을 직접 읽음, 2026-11-29):** 대부분 감사 인사·잡담이고 규칙을 바꿀 내용은 없었다. 쓸 만한 것은 과매도 반등 글의 답글 한 건 — S&P 500 하루 4.5% 이상 상승은 1950년 이후 37번, 앞의 36번 모두 지수가 고점 대비 5% 이상 아래일 때였고 다음 거래일 상승은 14번(답글 작성자 집계, AIO에서 재계산하지 않음). '지수 속 약세장' 글에는 이익 증가의 상당 부분이 영업 외 이익이라는 반론 답글이 있다(반증 후보, 미확인).
- **종합 단계의 오류 정정:** `annualVolMoveGrade`는 죽은 코드가 아니라 `scripts/lib/narrative-context.mjs`가 쓴다. 50일선 규칙은 이미 같은 완충을 쓰고 있었다.
- **반영하지 않은 것:** 개별 종목 추천·목표가·매매 시점, 유료 자료가 필요한 수급·옵션 포지션, 작성자 자체 합성 지표, RPO·수주잔고(무료 원천 없음), 미시간 5~10년 기대인플레(원천 확인 전).
