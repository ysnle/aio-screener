# 전체 소스와 검증 인덱스

[핸드오프 시작](README.md) · [시스템 감사](05-system-audit.md)

고정 기준선 `e4a17715db36dc9db2528dcdc3b3509af013ee09` · v60.84. 로컬 Node 검사에서 V8이 보고한 호출과 정적 파일의 연결을 찾는 인덱스다.

## 계층과 정적 경로

상대 리터럴 임포트 그래프의 소스 857개, 고유 간선 3383개(정적 3296개), bootstrap에서 정적 또는 리터럴 지연 임포트로 닿는 파일 842개다. 검출된 정적 순환 0개, 미허용 의존 0개, 명시된 예외 14개와 오래된 예외 0개다.

| 계층 | 파일 | bootstrap 임포트 경로 | Node 적재 | Node 내부 함수 호출 | 허용하는 다른 층 |
| --- | --- | --- | --- | --- | --- |
| `ai` | 87 | 87 | 86 | 82 | `domain`, `data`, `state` |
| `app` | 31 | 31 | 30 | 29 | `*` |
| `data` | 104 | 101 | 104 | 92 | `domain`, `platform` |
| `domain` | 390 | 380 | 377 | 331 | `data/contracts` |
| `legacy` | 2 | 2 | 2 | 2 | `domain`, `data` |
| `platform` | 6 | 6 | 6 | 5 | 없음 |
| `state` | 16 | 16 | 16 | 14 | `domain` |
| `storage` | 5 | 5 | 4 | 3 | `domain`, `platform` |
| `ui` | 216 | 214 | 177 | 123 | `domain`, `data`, `state`, `platform` |

도달 집계는 HTTP·전역·알려지지 않은 동적 경로·고전 JS를 포함하지 않는다. Node 적재는 통과한 표본 검사 프로세스에 파일이 나타난 경우다. 내부 함수 호출은 스크립트 최상위 범위를 제외한 V8 함수 호출 카운터의 양수 여부다. 실행한 분기 비율이나 독립 판정 수를 뜻하지 않는다.

## 워크플로 전체

| 워크플로 | 트리거 | job ID와 직접 의존 |
| --- | --- | --- |
| [ai-effort-experiment.yml](../../.github/workflows/ai-effort-experiment.yml) | `workflow_dispatch` | `experiment` |
| [ci.yml](../../.github/workflows/ci.yml) | `push`, `pull_request`, `workflow_dispatch` | `preflight`<br>`contracts` ← `preflight`<br>`browser` ← `preflight`<br>`attest` ← `preflight`, `contracts`, `browser` |
| [codeql.yml](../../.github/workflows/codeql.yml) | `push`, `pull_request`, `schedule`, `workflow_dispatch` | `analyze` |
| [data-watchdog.yml](../../.github/workflows/data-watchdog.yml) | `schedule`, `workflow_run`, `workflow_dispatch` | `check`<br>`manual-reference-expiry` |
| [deploy-ai-proxy.yml](../../.github/workflows/deploy-ai-proxy.yml) | `workflow_run`, `workflow_dispatch` | `deploy` |
| [deploy-data-plane.yml](../../.github/workflows/deploy-data-plane.yml) | `workflow_run`, `workflow_dispatch` | `deploy` |
| [event-briefs.yml](../../.github/workflows/event-briefs.yml) | `schedule`, `workflow_dispatch` | `briefs` |
| [exchange-calendar-review.yml](../../.github/workflows/exchange-calendar-review.yml) | `schedule`, `workflow_dispatch` | `report`<br>`issue` ← `report` |
| [knowledge-build-candidate.yml](../../.github/workflows/knowledge-build-candidate.yml) | `pull_request`, `workflow_dispatch` | `candidate` |
| [knowledge-lint.yml](../../.github/workflows/knowledge-lint.yml) | `schedule`, `workflow_dispatch` | `lint` |
| [live-user-journey.yml](../../.github/workflows/live-user-journey.yml) | `workflow_dispatch`, `push` | `journey` |
| [macro-calendar-review.yml](../../.github/workflows/macro-calendar-review.yml) | `schedule`, `workflow_dispatch` | `review` |
| [operations-alert.yml](../../.github/workflows/operations-alert.yml) | `workflow_run` | `reconcile` |
| [operations-weekly-review.yml](../../.github/workflows/operations-weekly-review.yml) | `schedule`, `workflow_dispatch` | `review` |
| [pages-deploy.yml](../../.github/workflows/pages-deploy.yml) | `workflow_run`, `workflow_dispatch` | `deploy` |
| [refresh-data.yml](../../.github/workflows/refresh-data.yml) | `schedule`, `workflow_dispatch` | `cadence`<br>`refresh` ← `cadence`<br>`daily-lane-alert` ← `refresh`<br>`converge` ← `cadence`, `refresh` |
| [refresh-screener.yml](../../.github/workflows/refresh-screener.yml) | `schedule`, `workflow_dispatch` | `refresh-screener`<br>`refresh-screener-extended` ← `refresh-screener`<br>`converge-extended` ← `refresh-screener-extended`<br>`converge` ← `refresh-screener` |
| [research-backtest.yml](../../.github/workflows/research-backtest.yml) | `workflow_dispatch` | `backtest` |
| [universe-review.yml](../../.github/workflows/universe-review.yml) | `schedule`, `workflow_dispatch` | `review` |
| [watchdog-browser.yml](../../.github/workflows/watchdog-browser.yml) | `schedule`, `workflow_dispatch` | `browser`<br>`clock-shift`<br>`repin` ← `browser` |

## 공개 산출물 폴더

| 경로 | 파일 수 | 대표 파일 |
| --- | --- | --- |
| `(top-level)` | 52 | [backtest-history.json](../../public-data/backtest-history.json), [bigtech-cashflow.json](../../public-data/bigtech-cashflow.json), [breadth-contributors.json](../../public-data/breadth-contributors.json), [consensus-estimates.json](../../public-data/consensus-estimates.json) |
| `atlas` | 15 | [capital-flows.json](../../public-data/atlas/capital-flows.json), [current-evidence-ledger.json](../../public-data/atlas/current-evidence-ledger.json), [deep-taxonomy.json](../../public-data/atlas/deep-taxonomy.json), [domain-claim-ledger.json](../../public-data/atlas/domain-claim-ledger.json) |
| `company-profiles` | 276 | [000270.KS.json](../../public-data/company-profiles/000270.KS.json), [000660.KS.json](../../public-data/company-profiles/000660.KS.json), [005380.KS.json](../../public-data/company-profiles/005380.KS.json), [005930.KS.json](../../public-data/company-profiles/005930.KS.json) |
| `freshness` | 2 | [refresh-data.json](../../public-data/freshness/refresh-data.json), [refresh-screener.json](../../public-data/freshness/refresh-screener.json) |
| `knowledge` | 653 | [ai-retrieval-index.json](../../public-data/knowledge/ai-retrieval-index.json), [aliases.json](../../public-data/knowledge/aliases.json), [articles.json](../../public-data/knowledge/articles.json), [advanced-packaging.json](../../public-data/knowledge/articles/atlas-foundations/advanced-packaging.json) |
| `masters` | 23 | [cusip-ticker-map.json](../../public-data/masters/cusip-ticker-map.json), [filing-discovery.json](../../public-data/masters/filing-discovery.json), [filings.json](../../public-data/masters/filings.json), [history-holdings.json](../../public-data/masters/history-holdings.json) |
| `objects` | 37 | [0b5bf776cafe7629bd9c3210084a42a45a0f6e8befc83bdb9ad5d28e85606cc9.json](../../public-data/objects/masters/0b5bf776cafe7629bd9c3210084a42a45a0f6e8befc83bdb9ad5d28e85606cc9.json), [3fc6f75a3e476f1ddebdf6750d7dc5ff155be757ed52fb73b5fb51ec7e66124d.json](../../public-data/objects/masters/3fc6f75a3e476f1ddebdf6750d7dc5ff155be757ed52fb73b5fb51ec7e66124d.json), [402f2c74b9c5099b07903cba7ed0cfb2c074659ef5b326ee81880cf6894500e3.json](../../public-data/objects/masters/402f2c74b9c5099b07903cba7ed0cfb2c074659ef5b326ee81880cf6894500e3.json), [4299e55f86145a79cc932b870859dce9f2a53618765d96a1ec52eefe897445f2.json](../../public-data/objects/masters/4299e55f86145a79cc932b870859dce9f2a53618765d96a1ec52eefe897445f2.json) |
| `principles` | 7 | [catalog.json](../../public-data/principles/catalog.json), [chapters.json](../../public-data/principles/chapters.json), [concept-stories.json](../../public-data/principles/concept-stories.json), [lesson-library.json](../../public-data/principles/lesson-library.json) |

## QA 등록 게이트 전체

실행 칸은 이 스냅숏에서 직접 실행한 Node 검사 결과다. 두 단독 재실행은 V8 집계에 포함하지 않았다. 브라우저 여정과 외부 증거는 시스템 감사 문서에 적었다.

### preflight

| 게이트 | 스크립트 | 종류 | 이번 Node 실행 |
| --- | --- | --- | --- |
| `syntax` | [ci-syntax-check.mjs](../../scripts/ci-syntax-check.mjs) | — | — |
| `workflow-yaml` | [ci-control-char-check.mjs](../../scripts/ci-control-char-check.mjs) | — | — |
| `release-source` | [ci-release-source-check.mjs](../../scripts/ci-release-source-check.mjs) | — | — |
| `version` | [ci-version-check.mjs](../../scripts/ci-version-check.mjs) | — | — |
| `product-charter` | [ci-product-charter-contract-check.mjs](../../scripts/ci-product-charter-contract-check.mjs) | — | — |
| `architecture` | [ci-architecture-contract-check.mjs](../../scripts/ci-architecture-contract-check.mjs) | — | PASS |
| `action-registry` | [ci-action-registry-check.mjs](../../scripts/ci-action-registry-check.mjs) | — | — |
| `section-visual-contract` | [ci-section-visual-contract.mjs](../../scripts/ci-section-visual-contract.mjs) | — | — |
| `fold-kind` | [ci-fold-kind-check.mjs](../../scripts/ci-fold-kind-check.mjs) | — | — |
| `capital-flows-contract` | [ci-capital-flows-contract-check.mjs](../../scripts/ci-capital-flows-contract-check.mjs) | — | — |
| `ai-chat-question-set` | [ci-ai-chat-question-set-check.mjs](../../scripts/ci-ai-chat-question-set-check.mjs) | — | — |
| `metric-consistency` | [ci-metric-consistency-check.mjs](../../scripts/ci-metric-consistency-check.mjs) | — | — |
| `headline-translation` | [ci-headline-translation-check.mjs](../../scripts/ci-headline-translation-check.mjs) | — | — |
| `native-decision` | [ci-native-decision-evidence-check.mjs](../../scripts/ci-native-decision-evidence-check.mjs) | — | — |
| `route-registry` | [generate-route-registry.mjs](../../scripts/generate-route-registry.mjs) | — | — |
| `generated-state` | [generate-workspace-state.mjs](../../scripts/generate-workspace-state.mjs) | — | — |
| `workspace-contract` | [ci-workspace-contract-check.mjs](../../scripts/ci-workspace-contract-check.mjs) | — | — |
| `qa-runner-behavior` | [ci-qa-runner-behavior-check.mjs](../../scripts/ci-qa-runner-behavior-check.mjs) | — | — |

### core

| 게이트 | 스크립트 | 종류 | 이번 Node 실행 |
| --- | --- | --- | --- |
| `market-session` | [ci-market-session-contract-check.mjs](../../scripts/ci-market-session-contract-check.mjs) | — | — |
| `phone-override-specificity` | [ci-phone-override-specificity-check.mjs](../../scripts/ci-phone-override-specificity-check.mjs) | — | — |
| `search-surface` | [ci-search-surface-contract.mjs](../../scripts/ci-search-surface-contract.mjs) | — | — |
| `event-briefs` | [ci-event-briefs-check.mjs](../../scripts/ci-event-briefs-check.mjs) | — | — |
| `news-ranking` | [ci-news-ranking-check.mjs](../../scripts/ci-news-ranking-check.mjs) | — | PASS |
| `telegram-channels` | [ci-telegram-channels-check.mjs](../../scripts/ci-telegram-channels-check.mjs) | — | — |
| `ai-spelled-terms` | [ci-ai-spelled-terms-check.mjs](../../scripts/ci-ai-spelled-terms-check.mjs) | — | — |
| `market-reading-week` | [ci-market-reading-week-fixture.mjs](../../scripts/ci-market-reading-week-fixture.mjs) | — | — |
| `screen-reading` | [ci-screen-reading-check.mjs](../../scripts/ci-screen-reading-check.mjs) | — | — |
| `market-investigation` | [ci-market-investigation-check.mjs](../../scripts/ci-market-investigation-check.mjs) | — | — |
| `boot-budget` | [ci-boot-bundle-budget-check.mjs](../../scripts/ci-boot-bundle-budget-check.mjs) | — | — |
| `csp-meta` | [ci-csp-meta-check.mjs](../../scripts/ci-csp-meta-check.mjs) | — | — |
| `inline-style-ratchet` | [ci-inline-style-ratchet-check.mjs](../../scripts/ci-inline-style-ratchet-check.mjs) | — | — |
| `design-token-ratchet` | [ci-design-token-ratchet-check.mjs](../../scripts/ci-design-token-ratchet-check.mjs) | — | — |
| `shared-primitive-ratchet` | [ci-shared-primitive-ratchet-check.mjs](../../scripts/ci-shared-primitive-ratchet-check.mjs) | — | — |
| `regex-term-ratchet` | [ci-regex-term-ratchet-check.mjs](../../scripts/ci-regex-term-ratchet-check.mjs) | — | — |
| `instruction-text-ratchet` | [ci-instruction-text-ratchet-check.mjs](../../scripts/ci-instruction-text-ratchet-check.mjs) | — | — |
| `research-reference-index` | [build-research-reference-index.mjs](../../scripts/build-research-reference-index.mjs) | — | — |
| `decomposition` | [ci-decomp-hotspot-check.mjs](../../scripts/ci-decomp-hotspot-check.mjs) | — | — |
| `esm-core` | [ci-esm-core-unit-check.mjs](../../scripts/ci-esm-core-unit-check.mjs) | — | PASS |
| `render-boundary` | [ci-render-boundary-fixture.mjs](../../scripts/ci-render-boundary-fixture.mjs) | — | — |
| `quant-reference` | [ci-quant-reference-check.mjs](../../scripts/ci-quant-reference-check.mjs) | — | — |
| `expect-output` | [ci-expect-output-check.mjs](../../scripts/ci-expect-output-check.mjs) | — | — |
| `pipeline-semantics` | [ci-pipeline-semantics-check.mjs](../../scripts/ci-pipeline-semantics-check.mjs) | — | — |
| `refresh-scheduler-model` | [ci-refresh-scheduler-model-check.mjs](../../scripts/ci-refresh-scheduler-model-check.mjs) | — | PASS |
| `state-machine-regression` | [ci-state-machine-regression-check.mjs](../../scripts/ci-state-machine-regression-check.mjs) | — | PASS |
| `data-boundary-fixture` | [ci-data-boundary-fixture.mjs](../../scripts/ci-data-boundary-fixture.mjs) | — | — |
| `artifact-cache-model` | [ci-artifact-cache-model-check.mjs](../../scripts/ci-artifact-cache-model-check.mjs) | — | PASS |
| `page-decision-reference` | [ci-page-decision-reference-check.mjs](../../scripts/ci-page-decision-reference-check.mjs) | — | — |
| `rotation-history` | [ci-rotation-history-check.mjs](../../scripts/ci-rotation-history-check.mjs) | — | — |
| `fundamental-watchlist-timeline` | [ci-fundamental-watchlist-timeline-check.mjs](../../scripts/ci-fundamental-watchlist-timeline-check.mjs) | — | — |
| `artifact-cache` | [ci-artifact-cache-check.mjs](../../scripts/ci-artifact-cache-check.mjs) | — | — |
| `service-worker-cache-policy` | [ci-service-worker-cache-policy-check.mjs](../../scripts/ci-service-worker-cache-policy-check.mjs) | — | PASS |
| `ai-intelligence` | [ci-ai-intelligence-contract-check.mjs](../../scripts/ci-ai-intelligence-contract-check.mjs) | — | PASS |
| `ai-evidence` | [ci-ai-evidence-contract-check.mjs](../../scripts/ci-ai-evidence-contract-check.mjs) | — | PASS |
| `domain-parity` | [ci-domain-parity-check.mjs](../../scripts/ci-domain-parity-check.mjs) | — | PASS |
| `research-model` | [ci-research-model-contract-check.mjs](../../scripts/ci-research-model-contract-check.mjs) | — | PASS |
| `research-validation` | [ci-research-validation-check.mjs](../../scripts/ci-research-validation-check.mjs) | — | PASS |
| `research-flow` | [ci-research-flow-contract-check.mjs](../../scripts/ci-research-flow-contract-check.mjs) | — | — |
| `proxy-continuity` | [ci-proxy-continuity-check.mjs](../../scripts/ci-proxy-continuity-check.mjs) | — | — |
| `data-continuity` | [ci-data-continuity-check.mjs](../../scripts/ci-data-continuity-check.mjs) | — | — |
| `desktop-continuity` | [ci-desktop-continuity-check.mjs](../../scripts/ci-desktop-continuity-check.mjs) | — | — |
| `storage-migration` | [ci-storage-migration-check.mjs](../../scripts/ci-storage-migration-check.mjs) | — | PASS |
| `csp` | [ci-csp-ratchet-check.mjs](../../scripts/ci-csp-ratchet-check.mjs) | — | — |
| `structural` | [ci-structural-check.mjs](../../scripts/ci-structural-check.mjs) | — | — |
| `qa-surface-boundary` | [ci-qa-surface-boundary-check.mjs](../../scripts/ci-qa-surface-boundary-check.mjs) | — | — |
| `published-artifacts` | [ci-published-artifacts-check.mjs](../../scripts/ci-published-artifacts-check.mjs) | — | — |
| `ai-chat-reliability` | [ci-ai-chat-reliability-contract-check.mjs](../../scripts/ci-ai-chat-reliability-contract-check.mjs) | — | PASS |
| `data-pipeline` | [ci-data-pipeline-contract-check.mjs](../../scripts/ci-data-pipeline-contract-check.mjs) | — | PASS |
| `page-timeline` | [ci-page-data-timeline-contract-check.mjs](../../scripts/ci-page-data-timeline-contract-check.mjs) | — | — |
| `reference-adoption-contract` | [ci-reference-adoption-contract-check.mjs](../../scripts/ci-reference-adoption-contract-check.mjs) | — | — |
| `conditional-native-search` | [ci-native-search-check.mjs](../../scripts/ci-native-search-check.mjs) | — | — |
| `entity-summary-fixture` | [ci-entity-summary-fixture.mjs](../../scripts/ci-entity-summary-fixture.mjs) | — | — |
| `screener-market-fixture` | [ci-screener-market-fixture.mjs](../../scripts/ci-screener-market-fixture.mjs) | — | — |
| `screener-presentation` | [ci-screener-presentation-check.mjs](../../scripts/ci-screener-presentation-check.mjs) | — | — |
| `screener-rank-redesign` | [ci-screener-rank-redesign-check.mjs](../../scripts/ci-screener-rank-redesign-check.mjs) | — | PASS |
| `stock-reading-defects` | [ci-stock-reading-defects-check.mjs](../../scripts/ci-stock-reading-defects-check.mjs) | — | — |
| `stock-producer-leftovers` | [ci-stock-producer-leftovers-check.mjs](../../scripts/ci-stock-producer-leftovers-check.mjs) | — | — |
| `market-reading-defects` | [ci-market-reading-defects-check.mjs](../../scripts/ci-market-reading-defects-check.mjs) | — | — |
| `market-story` | [ci-market-story-check.mjs](../../scripts/ci-market-story-check.mjs) | — | PASS |
| `day-cause` | [ci-day-cause-check.mjs](../../scripts/ci-day-cause-check.mjs) | — | — |
| `news-ticker-seed-model` | [ci-news-ticker-seed-model-check.mjs](../../scripts/ci-news-ticker-seed-model-check.mjs) | — | PASS |
| `judgement-rule-redesign` | [ci-judgement-rule-redesign-check.mjs](../../scripts/ci-judgement-rule-redesign-check.mjs) | — | — |
| `chat-screen-tool` | [ci-chat-screen-tool-check.mjs](../../scripts/ci-chat-screen-tool-check.mjs) | — | — |
| `chart-scenarios-fixture` | [ci-chart-scenarios-fixture.mjs](../../scripts/ci-chart-scenarios-fixture.mjs) | — | — |
| `chart-layers-fixture` | [ci-chart-layers-fixture.mjs](../../scripts/ci-chart-layers-fixture.mjs) | — | PASS |
| `scenario-guidance-fixture` | [ci-scenario-guidance-fixture.mjs](../../scripts/ci-scenario-guidance-fixture.mjs) | — | — |
| `index-longrun` | [ci-index-longrun-check.mjs](../../scripts/ci-index-longrun-check.mjs) | — | — |
| `decision-frame-check` | [ci-decision-frame-check.mjs](../../scripts/ci-decision-frame-check.mjs) | — | — |
| `interpretation-boundary-check` | [ci-interpretation-boundary-check.mjs](../../scripts/ci-interpretation-boundary-check.mjs) | — | PASS |
| `crash-replay-check` | [ci-crash-replay-check.mjs](../../scripts/ci-crash-replay-check.mjs) | — | PASS |
| `market-lean-validation` | [ci-market-lean-validation-check.mjs](../../scripts/ci-market-lean-validation-check.mjs) | — | PASS |
| `move-size-word` | [ci-move-size-word-check.mjs](../../scripts/ci-move-size-word-check.mjs) | — | — |
| `lookahead-check` | [ci-lookahead-check.mjs](../../scripts/ci-lookahead-check.mjs) | — | PASS |
| `codex-structure-regression-fixture` | [ci-codex-structure-regression-fixture.mjs](../../scripts/ci-codex-structure-regression-fixture.mjs) | — | — |
| `architecture-audit-regression-fixture` | [ci-architecture-audit-regression-fixture.mjs](../../scripts/ci-architecture-audit-regression-fixture.mjs) | — | — |
| `fiscal-quality-fixture` | [ci-fiscal-quality-fixture.mjs](../../scripts/ci-fiscal-quality-fixture.mjs) | — | — |
| `korea-participation-fixture` | [ci-korea-participation-fixture.mjs](../../scripts/ci-korea-participation-fixture.mjs) | — | — |
| `tw-monthly-revenue-fixture` | [ci-tw-monthly-revenue-fixture.mjs](../../scripts/ci-tw-monthly-revenue-fixture.mjs) | — | — |
| `research-reference` | [ci-research-reference-check.mjs](../../scripts/ci-research-reference-check.mjs) | — | — |
| `13f-figi-ticker-fixture` | [ci-13f-figi-ticker-fixture.mjs](../../scripts/ci-13f-figi-ticker-fixture.mjs) | — | — |
| `regime-scenarios-fixture` | [ci-regime-scenarios-fixture.mjs](../../scripts/ci-regime-scenarios-fixture.mjs) | — | — |
| `ui-vocabulary` | [ci-ui-vocabulary-check.mjs](../../scripts/ci-ui-vocabulary-check.mjs) | — | — |
| `glossary-vocabulary` | [ci-glossary-vocabulary-check.mjs](../../scripts/ci-glossary-vocabulary-check.mjs) | — | — |
| `sentence-join` | [ci-sentence-join-check.mjs](../../scripts/ci-sentence-join-check.mjs) | — | — |

### data

| 게이트 | 스크립트 | 종류 | 이번 Node 실행 |
| --- | --- | --- | --- |
| `sentence-claim-replay` | [ci-sentence-claim-replay-check.mjs](../../scripts/ci-sentence-claim-replay-check.mjs) | — | — |
| `macro-calendar-review` | [ci-macro-calendar-review-contract-check.mjs](../../scripts/ci-macro-calendar-review-contract-check.mjs) | — | — |
| `official-references` | [ci-official-references-check.mjs](../../scripts/ci-official-references-check.mjs) | — | — |
| `data-audit-contract` | [ci-data-audit-contract-check.mjs](../../scripts/ci-data-audit-contract-check.mjs) | — | — |
| `screener-workbench` | [ci-screener-workbench-contract.mjs](../../scripts/ci-screener-workbench-contract.mjs) | — | PASS |
| `screener-extended` | [ci-screener-extended-contract-check.mjs](../../scripts/ci-screener-extended-contract-check.mjs) | — | PASS |
| `conditional-evidence` | [ci-conditional-evidence-contract.mjs](../../scripts/ci-conditional-evidence-contract.mjs) | — | PASS |
| `market-snapshot` | [ci-market-snapshot-contract-check.mjs](../../scripts/ci-market-snapshot-contract-check.mjs) | — | PASS |
| `history-time` | [ci-history-field-time-contract-check.mjs](../../scripts/ci-history-field-time-contract-check.mjs) | — | — |
| `history-access` | [ci-history-access-check.mjs](../../scripts/ci-history-access-check.mjs) | — | — |
| `history-session-model` | [ci-history-session-model-check.mjs](../../scripts/ci-history-session-model-check.mjs) | — | PASS |
| `narrative-lifecycle-model` | [ci-narrative-lifecycle-model-check.mjs](../../scripts/ci-narrative-lifecycle-model-check.mjs) | — | PASS (재실행) |
| `market-session-model` | [ci-market-session-model-check.mjs](../../scripts/ci-market-session-model-check.mjs) | — | PASS |
| `data-plane` | [ci-data-plane-contract-check.mjs](../../scripts/ci-data-plane-contract-check.mjs) | — | — |
| `operations-status` | [ci-operations-status-check.mjs](../../scripts/ci-operations-status-check.mjs) | — | PASS |
| `operations-alert-policy` | [ci-operations-alert-policy-check.mjs](../../scripts/ci-operations-alert-policy-check.mjs) | — | — |
| `operations-weekly-review` | [ci-operations-weekly-review-check.mjs](../../scripts/ci-operations-weekly-review-check.mjs) | — | — |
| `fast-plane-consumer` | [ci-fast-plane-consumer-gate.mjs](../../scripts/ci-fast-plane-consumer-gate.mjs) | — | — |
| `operations-slo` | [ci-operations-slo-window-check.mjs](../../scripts/ci-operations-slo-window-check.mjs) | — | — |
| `reconciliation` | [ci-reconciliation-contract-check.mjs](../../scripts/ci-reconciliation-contract-check.mjs) | — | — |
| `source-registry` | [ci-source-registry-contract-check.mjs](../../scripts/ci-source-registry-contract-check.mjs) | — | — |
| `professional-gap` | [ci-professional-data-gap-check.mjs](../../scripts/ci-professional-data-gap-check.mjs) | — | — |
| `data-lineage` | [ci-data-lineage-audit.mjs](../../scripts/ci-data-lineage-audit.mjs) | — | PASS |
| `sec-runtime-projection` | [ci-sec-runtime-projection-check.mjs](../../scripts/ci-sec-runtime-projection-check.mjs) | — | PASS |
| `sec-ledger-store` | [ci-sec-ledger-store-check.mjs](../../scripts/ci-sec-ledger-store-check.mjs) | — | — |
| `sec-store-previous` | [ci-sec-store-previous-check.mjs](../../scripts/ci-sec-store-previous-check.mjs) | — | — |
| `candidate-archive` | [ci-candidate-archive-check.mjs](../../scripts/ci-candidate-archive-check.mjs) | — | PASS |
| `us-listings` | [ci-us-listings-check.mjs](../../scripts/ci-us-listings-check.mjs) | — | — |
| `review-integrity` | [ci-review-integrity-unit-check.mjs](../../scripts/ci-review-integrity-unit-check.mjs) | — | — |
| `static-data` | [ci-static-data-contract-check.mjs](../../scripts/ci-static-data-contract-check.mjs) | — | — |
| `artifact-refresh-path` | [ci-artifact-refresh-path-check.mjs](../../scripts/ci-artifact-refresh-path-check.mjs) | — | — |
| `artifact-semantics` | [ci-artifact-semantics-check.mjs](../../scripts/ci-artifact-semantics-check.mjs) | — | PASS |
| `static-db-expiry` | [ci-static-db-expiry-check.mjs](../../scripts/ci-static-db-expiry-check.mjs) | — | — |
| `manual-reference-expiry` | [ci-manual-reference-expiry-check.mjs](../../scripts/ci-manual-reference-expiry-check.mjs) | — | — |
| `data-refresh` | [ci-data-refresh-audit.mjs](../../scripts/ci-data-refresh-audit.mjs) | — | — |
| `refresh-integrity` | [ci-refresh-artifact-integrity-check.mjs](../../scripts/ci-refresh-artifact-integrity-check.mjs) | — | — |
| `producer-dry-run` | [ci-producer-dry-run.mjs](../../scripts/ci-producer-dry-run.mjs) | — | PASS (재실행) |
| `release-revision` | [ci-release-revision-check.mjs](../../scripts/ci-release-revision-check.mjs) | — | PASS |
| `13f-currentness` | [ci-13f-currentness-check.mjs](../../scripts/ci-13f-currentness-check.mjs) | — | — |
| `13f-semantic-noop` | [ci-13f-semantic-hash-check.mjs](../../scripts/ci-13f-semantic-hash-check.mjs) | — | — |
| `artifact-headroom` | [ci-artifact-size-headroom-check.mjs](../../scripts/ci-artifact-size-headroom-check.mjs) | — | — |
| `company-profile-contract` | [ci-company-profile-contract-check.mjs](../../scripts/ci-company-profile-contract-check.mjs) | — | — |

### knowledge

| 게이트 | 스크립트 | 종류 | 이번 Node 실행 |
| --- | --- | --- | --- |
| `knowledge-generated-parity` | [ci-knowledge-generated-parity-check.mjs](../../scripts/ci-knowledge-generated-parity-check.mjs) | — | — |
| `research-content-source` | [ci-research-content-source.mjs](../../scripts/ci-research-content-source.mjs) | — | — |
| `research-heading-wording` | [ci-research-heading-wording.mjs](../../scripts/ci-research-heading-wording.mjs) | — | — |
| `knowledge-corpus` | [ci-knowledge-corpus-check.mjs](../../scripts/ci-knowledge-corpus-check.mjs) | — | — |
| `six-doc-coverage` | [ci-six-doc-coverage-check.mjs](../../scripts/ci-six-doc-coverage-check.mjs) | — | — |
| `atlas-contract` | [ci-atlas-contract-check.mjs](../../scripts/ci-atlas-contract-check.mjs) | — | — |
| `principles-contract` | [ci-principles-contract-check.mjs](../../scripts/ci-principles-contract-check.mjs) | — | — |
| `masters-contract` | [ci-masters-contract-check.mjs](../../scripts/ci-masters-contract-check.mjs) | — | — |

### workspace

| 게이트 | 스크립트 | 종류 | 이번 Node 실행 |
| --- | --- | --- | --- |
| `knowledge-lint` | [ci-knowledge-lint-check.mjs](../../scripts/ci-knowledge-lint-check.mjs) | — | — |
| `publish-data-commit` | [ci-publish-data-commit-check.mjs](../../scripts/ci-publish-data-commit-check.mjs) | — | — |
| `workflow-compaction` | [ci-workflow-compaction-check.mjs](../../scripts/ci-workflow-compaction-check.mjs) | — | — |
| `skill-contract` | [ci-skill-contract-check.mjs](../../scripts/ci-skill-contract-check.mjs) | — | — |
| `agent-profiles` | [sync-agent-profiles.mjs](../../scripts/sync-agent-profiles.mjs) | — | — |
| `agent-skills` | [sync-agent-skills.mjs](../../scripts/sync-agent-skills.mjs) | — | — |
| `operator-provisioning` | [ci-operator-secrets-contract-check.mjs](../../scripts/ci-operator-secrets-contract-check.mjs) | — | — |
| `ledger-integrity` | [ci-ledger-integrity-check.mjs](../../scripts/ci-ledger-integrity-check.mjs) | — | — |
| `record-fix` | [ci-record-fix-check.mjs](../../scripts/ci-record-fix-check.mjs) | — | — |
| `generated-conflict-fixture` | [ci-generated-conflict-fixture.mjs](https://github.com/ysnle/aio-screener/blob/e4a17715db36dc9db2528dcdc3b3509af013ee09/scripts/ci-generated-conflict-fixture.mjs) | — | — |
| `text-pin-ratchet` | [ci-text-pin-ratchet-check.mjs](../../scripts/ci-text-pin-ratchet-check.mjs) | — | — |
| `patch-comment-ratchet` | [ci-patch-comment-ratchet-check.mjs](../../scripts/ci-patch-comment-ratchet-check.mjs) | — | — |
| `browser-data-fixture` | [ci-browser-data-fixture-check.mjs](../../scripts/ci-browser-data-fixture-check.mjs) | — | — |
| `qa-pipeline-contract` | [ci-qa-pipeline-contract-check.mjs](../../scripts/ci-qa-pipeline-contract-check.mjs) | — | PASS |
| `artifact-image` | [ci-artifact-image-check.mjs](../../scripts/ci-artifact-image-check.mjs) | — | — |
| `refresh-origin-live-data` | [ci-refresh-origin-live-data-check.mjs](../../scripts/ci-refresh-origin-live-data-check.mjs) | — | — |

### cloudflare

| 게이트 | 스크립트 | 종류 | 이번 Node 실행 |
| --- | --- | --- | --- |
| `ai-ledger-model` | [ci-ai-ledger-model-check.mjs](../../scripts/ci-ai-ledger-model-check.mjs) | — | PASS |
| `worker-openai-contract` | [ci-worker-openai-contract-check.mjs](../../scripts/ci-worker-openai-contract-check.mjs) | — | PASS |
| `extension-api-runtime` | [ci-extension-api-runtime-check.mjs](../../scripts/ci-extension-api-runtime-check.mjs) | — | — |
| `ai-budget-scope` | [ci-ai-budget-scope-check.mjs](../../scripts/ci-ai-budget-scope-check.mjs) | — | PASS |
| `worker-proxy` | [ci-worker-proxy-check.mjs](../../scripts/ci-worker-proxy-check.mjs) | — | PASS |
| `operations-alert-source` | [ci-operations-alert-source-check.mjs](../../scripts/ci-operations-alert-source-check.mjs) | — | — |
| `cloudflare-deployment` | [ci-cloudflare-deployment-contract-check.mjs](../../scripts/ci-cloudflare-deployment-contract-check.mjs) | — | — |

### browser-unit

| 게이트 | 스크립트 | 종류 | 이번 Node 실행 |
| --- | --- | --- | --- |
| `headless` | [ci-headless-tests.mjs](../../scripts/ci-headless-tests.mjs) | — | — |

### browser-runtime

| 게이트 | 스크립트 | 종류 | 이번 Node 실행 |
| --- | --- | --- | --- |
| `browser-ai-public` | [ci-ai-chat-public-route-browser-check.mjs](../../scripts/ci-ai-chat-public-route-browser-check.mjs) | — | — |
| `browser-contrast-focus` | [ci-contrast-focus-browser-check.mjs](../../scripts/ci-contrast-focus-browser-check.mjs) | — | — |
| `browser-chat-ui-state` | [ci-chat-ui-state-browser-check.mjs](../../scripts/ci-chat-ui-state-browser-check.mjs) | — | — |
| `browser-chat-response-layout` | [ci-chat-response-layout-browser-check.mjs](../../scripts/ci-chat-response-layout-browser-check.mjs) | — | — |
| `browser-market-epoch` | [ci-page-market-epoch-browser-check.mjs](../../scripts/ci-page-market-epoch-browser-check.mjs) | — | — |
| `browser-screener-refresh` | [ci-screener-auto-refresh-browser-check.mjs](../../scripts/ci-screener-auto-refresh-browser-check.mjs) | — | — |
| `browser-screener-extended` | [ci-screener-extended-browser-check.mjs](../../scripts/ci-screener-extended-browser-check.mjs) | — | — |
| `browser-screener-controls` | [ci-screener-controls-contract.mjs](../../scripts/ci-screener-controls-contract.mjs) | — | — |
| `browser-theme-screener-review` | [ci-theme-screener-review-check.mjs](../../scripts/ci-theme-screener-review-check.mjs) | — | — |
| `browser-screener-ai-conditions` | [ci-screener-ai-conditions-browser-check.mjs](../../scripts/ci-screener-ai-conditions-browser-check.mjs) | — | — |
| `browser-boot` | [ci-boot-interaction-check.mjs](../../scripts/ci-boot-interaction-check.mjs) | — | — |
| `browser-architecture` | [ci-architecture-browser-check.mjs](../../scripts/ci-architecture-browser-check.mjs) | — | — |
| `browser-vertical` | [ci-vertical-slice-browser-check.mjs](../../scripts/ci-vertical-slice-browser-check.mjs) | — | — |

### browser-knowledge

| 게이트 | 스크립트 | 종류 | 이번 Node 실행 |
| --- | --- | --- | --- |
| `artifact-budget` | [ci-three-page-artifact-budget-check.mjs](../../scripts/ci-three-page-artifact-budget-check.mjs) | — | — |
| `browser-atlas` | [ci-atlas-browser-check.mjs](../../scripts/ci-atlas-browser-check.mjs) | — | — |
| `browser-principles` | [ci-principles-browser-check.mjs](../../scripts/ci-principles-browser-check.mjs) | — | — |
| `browser-masters` | [ci-masters-browser-check.mjs](../../scripts/ci-masters-browser-check.mjs) | — | — |
| `browser-user-journey` | [ci-user-journey-quality-check.mjs](../../scripts/ci-user-journey-quality-check.mjs) | — | — |
| `browser-reference-adoption` | [ci-reference-adoption-browser-check.mjs](../../scripts/ci-reference-adoption-browser-check.mjs) | — | — |
| `browser-theme-research` | [ci-theme-research-browser-check.mjs](../../scripts/ci-theme-research-browser-check.mjs) | — | — |
| `browser-learning-flow` | [ci-three-page-learning-flow-check.mjs](../../scripts/ci-three-page-learning-flow-check.mjs) | — | — |

### browser-resilience

| 게이트 | 스크립트 | 종류 | 이번 Node 실행 |
| --- | --- | --- | --- |
| `browser-route-soak` | [ci-route-soak-check.mjs](../../scripts/ci-route-soak-check.mjs) | — | — |
| `browser-sa02` | [ci-sa-02-outage-browser-fixture.mjs](../../scripts/ci-sa-02-outage-browser-fixture.mjs) | — | — |
| `browser-sa03` | [ci-sa-03-sw-controller-fixture.mjs](../../scripts/ci-sa-03-sw-controller-fixture.mjs) | — | — |
| `browser-offline-shell` | [ci-service-worker-offline-browser-check.mjs](../../scripts/ci-service-worker-offline-browser-check.mjs) | — | — |
| `browser-sa04` | [ci-sa-04-boot-network-budget.mjs](../../scripts/ci-sa-04-boot-network-budget.mjs) | — | — |
| `browser-history-v2` | [ci-history-v2-browser-fixture.mjs](../../scripts/ci-history-v2-browser-fixture.mjs) | — | — |

### browser-viewport

| 게이트 | 스크립트 | 종류 | 이번 Node 실행 |
| --- | --- | --- | --- |
| `browser-viewport` | [ci-viewport-matrix-check.mjs](../../scripts/ci-viewport-matrix-check.mjs) | — | — |
| `browser-responsive` | [ci-responsive-browser-check.mjs](../../scripts/ci-responsive-browser-check.mjs) | — | — |
| `browser-screen-rereview` | [ci-screen-rereview-browser-check.mjs](../../scripts/ci-screen-rereview-browser-check.mjs) | — | — |
| `browser-entity-quality` | [ci-entity-quality-browser-check.mjs](../../scripts/ci-entity-quality-browser-check.mjs) | — | — |
| `browser-chart-scale` | [ci-chart-scale-browser-check.mjs](../../scripts/ci-chart-scale-browser-check.mjs) | — | — |
| `browser-screen-tasks` | [ci-screen-tasks-browser-check.mjs](../../scripts/ci-screen-tasks-browser-check.mjs) | — | — |
| `browser-touch-ergonomics` | [ci-touch-ergonomics-browser-check.mjs](../../scripts/ci-touch-ergonomics-browser-check.mjs) | — | — |
| `browser-out-of-universe-ticker` | [ci-out-of-universe-ticker-browser-check.mjs](../../scripts/ci-out-of-universe-ticker-browser-check.mjs) | — | — |
| `browser-entity-deep-link` | [ci-entity-deep-link-browser-check.mjs](../../scripts/ci-entity-deep-link-browser-check.mjs) | — | — |

### browser-surface

| 게이트 | 스크립트 | 종류 | 이번 Node 실행 |
| --- | --- | --- | --- |
| `browser-critical` | [ci-critical10-human-surface-check.mjs](../../scripts/ci-critical10-human-surface-check.mjs) | — | — |
| `browser-vault` | [ci-portfolio-vault-e2e.mjs](../../scripts/ci-portfolio-vault-e2e.mjs) | — | — |
| `browser-legacy-writers` | [ci-legacy-writer-probe.mjs](../../scripts/ci-legacy-writer-probe.mjs) | — | — |
| `browser-a11y` | [ci-accessibility-matrix-check.mjs](../../scripts/ci-accessibility-matrix-check.mjs) | — | — |
| `browser-ui-render-hygiene` | [ci-ui-render-hygiene-check.mjs](../../scripts/ci-ui-render-hygiene-check.mjs) | — | — |
| `browser-rendered-copy-lint` | [ci-rendered-copy-lint-check.mjs](../../scripts/ci-rendered-copy-lint-check.mjs) | — | — |
| `browser-secondary-text-budget` | [ci-secondary-text-budget-check.mjs](../../scripts/ci-secondary-text-budget-check.mjs) | — | — |

### watchdog-local

| 게이트 | 스크립트 | 종류 | 이번 Node 실행 |
| --- | --- | --- | --- |
| `watchdog-web-research` | [ci-web-research-contract-check.mjs](../../scripts/ci-web-research-contract-check.mjs) | — | — |
| `watchdog-browser-data-pin-drift` | [ci-browser-data-pin-drift-check.mjs](https://github.com/ysnle/aio-screener/blob/e4a17715db36dc9db2528dcdc3b3509af013ee09/scripts/ci-browser-data-pin-drift-check.mjs) | — | — |

### daily

| 게이트 | 스크립트 | 종류 | 이번 Node 실행 |
| --- | --- | --- | --- |
| `clock-shift` | [ci-clock-shift-check.mjs](../../scripts/ci-clock-shift-check.mjs) | — | — |

### external

| 게이트 | 스크립트 | 종류 | 이번 Node 실행 |
| --- | --- | --- | --- |
| `external-pipeline` | [ci-external-pipeline-check.mjs](../../scripts/ci-external-pipeline-check.mjs) | — | — |
| `live-invariants` | [ci-live-invariant-check.mjs](../../scripts/ci-live-invariant-check.mjs) | — | — |

## 모델의 함수 범위

| 게이트 | 고정 기준 | 지문을 점검하는 함수 또는 모듈 |
| --- | --- | --- |
| `history-session-model` | `2cc6a90fb` | [history.mjs](../../scripts/producer/history.mjs) `holdRepeatedSessions`, `mergeBackfillBars`, `keepDisplacedSessions`, `keepInSessionRow`, `dropSessionlessReads`, `withHistorySession`, `provisionalCloseTargets`, `provisionalCloseBar`, `withProvisionalCloses`<br>[history-session.js](../../src/domain/market/session/history-session.js) `observationSessionDate`, `historyObservationSession`, `historyHeldSessionDate` |
| `narrative-lifecycle-model` | `48fe2fae7` | [market-narrative.mjs](../../scripts/producer/market-narrative.mjs) `genMarketAnalysis`, `applyMarketAnalysis`<br>[market-analysis-validate.mjs](../../scripts/lib/market-analysis-validate.mjs) `reusableMarketAnalysis`, `retainVerifiedMarketAnalysis`, `lastVerifiedMarketAnalysis`, `retainedReadingIssues`<br>[lane-quarantine.mjs](../../scripts/lib/lane-quarantine.mjs) `applyLaneQuarantine` |
| `ai-ledger-model` | `24cf9ca7b` | [cloudflare-worker-proxy.js](../../cloudflare-worker-proxy.js) `AIOQuotaDurableObject.load`, `AIOQuotaDurableObject.save`, `AIOQuotaDurableObject.refundClientSpend`, `AIOQuotaDurableObject.prune`, `AIOQuotaDurableObject.mutateQuota` |
| `market-session-model` | `3d5e61d1c` | [build-market-snapshot.mjs](../../scripts/build-market-snapshot.mjs) `deriveMarketSession`, `scheduledSession`<br>[market-calendar.js](../../src/domain/market/session/market-calendar.js) `isLatestUsRegularClose`, `latestCompletedUsSession`, `latestCompletedKrSession` |
| `refresh-scheduler-model` | `4e128e2dc` | [refresh-scheduler.js](../../src/app/refresh-scheduler.js) `installRefreshScheduler` |
| `artifact-cache-model` | `5a96ff64` | [artifact-cache.js](../../src/data/artifact-cache.js) `loadJsonArtifact`, `clearArtifactCache` |

## 도메인 모듈 전체

총 390개다. 내보내기 칸은 모듈의 직접 함수·상수·클래스 선언 앞부분 최대 5개다. 들어오는 경로는 정적 그래프에서 확인된 직접 소비자 수와 앞 2개다. Node 호출 칸은 내부 함수가 한 번 이상 호출된 통과 검사 수와 검사 이름 앞 2개다. 대시는 이 범위에서 직접 호출을 입증하지 못한 경우다.

### ai

| 모듈 | 직접 export 선언 | 직접 소비자 | Node 호출 |
| --- | --- | --- | --- |
| [reading-limits.js](../../src/domain/ai/reading-limits.js) | `READING_LIMITS`, `SCREEN_READING_LIMITS`, `readingLimitsOf` | 2 · [server-screen-readings.js](../../src/data/server-screen-readings.js), [reading-core.js](../../src/ai/reading/reading-core.js) | 1 · `esm-core` |
| [responses-payload.js](../../src/domain/ai/responses-payload.js) | `extractCompletedResponseText`, `sharedAiUsage` | 1 · [shared-reading-request.js](../../src/data/providers/shared-reading-request.js) | 2 · `data-pipeline`, `esm-core` |
| [shared-connection.js](../../src/domain/ai/shared-connection.js) | `describeSharedConnection` | 2 · [compatibility-globals.js](../../src/app/compatibility-globals.js), [connections.js](../../src/ui/panels/connections.js) | 3 · `ai-budget-scope`, `ai-evidence` |
| [worker-contract.js](../../src/domain/ai/worker-contract.js) | `AI_PROVIDER`, `AI_MODEL`, `AI_REQUEST_MAX_BYTES`, `AI_CLIENT_BODY_TARGET_BYTES`, `AI_HEADERS` 외 1 | 5 · [chat-globals.js](../../src/app/chat-globals.js), [shared-reading-request.js](../../src/data/providers/shared-reading-request.js) | — |

### briefing

| 모듈 | 직접 export 선언 | 직접 소비자 | Node 호출 |
| --- | --- | --- | --- |
| [ai-chain-flow.js](../../src/domain/briefing/ai-chain-flow.js) | `LEADER_THEMES`, `AI_CHAIN_MIN_MEMBERS`, `leaderMembers`, `aiChainFlow` | 4 · [portfolio-read.js](../../src/domain/portfolio/portfolio-read.js), [ai-layer-read.js](../../src/domain/themes/ai-layer-read.js) | 1 · `esm-core` |
| [ai-demand-read.js](../../src/domain/briefing/ai-demand-read.js) | `CAPEX_STRETCH_PCT`, `aiDemandRead`, `aiDemandFactLine`, `DRAWDOWN_FUNDING_LINKS`, `DRAWDOWN_WORDS` 외 3 | 1 · [ai-chain-flow.js](../../src/ui/components/ai-chain-flow.js) | 1 · `esm-core` |
| [briefing-report.js](../../src/domain/briefing/briefing-report.js) | `dayName`, `weekFriday`, `dayWord`, `reportHero`, `sessionDetail` 외 4 | 2 · [briefing-read.js](../../src/ui/components/briefing-read.js), [briefing-report.js](../../src/ui/components/briefing-report.js) | 1 · `esm-core` |
| [credit-reading.js](../../src/domain/briefing/credit-reading.js) | `creditJudgement`, `tierTailLine`, `cccTailLine`, `CONTAGION_WORDS`, `creditContagion` 외 2 | 3 · [macro-chapters.js](../../src/domain/macro/macro-chapters.js), [cross-readings.js](../../src/domain/market/regime/cross-readings.js) | 3 · `data-pipeline`, `esm-core` |
| [daily-diff.js](../../src/domain/briefing/daily-diff.js) | `buildMyNames`, `previousRegime` | 2 · [daily-loop.js](../../src/ui/components/daily-loop.js), [market-regime.js](../../src/ui/components/market-regime.js) | — |
| [day-account.js](../../src/domain/briefing/day-account.js) | `changeClaim`, `priceFamilyOf`, `afterClose`, `agrees`, `byReportOrder` 외 4 | 3 · [news-story-link.js](../../src/domain/briefing/news-story-link.js), [briefing-day.js](../../src/ui/components/briefing-day.js) | 6 · `data-pipeline`, `esm-core` |
| [event-aftermath.js](../../src/domain/briefing/event-aftermath.js) | `AFTERMATH_RULE`, `eventAftermath`, `beatButFell` | 1 · [event-briefs.js](../../src/ui/components/event-briefs.js) | 1 · `esm-core` |
| [event-briefs.js](../../src/domain/briefing/event-briefs.js) | `EVENT_BRIEFS_SCHEMA`, `CALL_SEARCH_MAX_ATTEMPTS`, `PROVISIONAL_SUMMARY_WAIT_MS`, `provisionalHeadline`, `provisionalWaiting` 외 45 | 4 · [event-aftermath.js](../../src/domain/briefing/event-aftermath.js), [reaction-read.js](../../src/domain/briefing/reaction-read.js) | 2 · `esm-core`, `news-ranking` |
| [event-guide.js](../../src/domain/briefing/event-guide.js) | `SCENARIO_TITLE_TERMS`, `liveBranches`, `newsImpactChain`, `eventPreviews`, `buildEarningsWeek` | 2 · [briefing-read.js](../../src/ui/components/briefing-read.js), [news.js](../../src/ui/pages/news.js) | 1 · `esm-core` |
| [evidence-text.js](../../src/domain/briefing/evidence-text.js) | `stripEvidenceIds` | 1 · [compatibility-globals.js](../../src/app/compatibility-globals.js) | 2 · `data-pipeline`, `esm-core` |
| [headline-terms.js](../../src/domain/briefing/headline-terms.js) | `HEADLINE_GLOSSARY_PAIRS`, `fixKoreanTerms` | 2 · [move-news.js](../../src/ui/components/move-news.js), [news.js](../../src/ui/pages/news.js) | 1 · `esm-core` |
| [home-summary.js](../../src/domain/briefing/home-summary.js) | `HOME_MODEL_VERSION`, `deriveHomeSummary` | 1 · [analysis.js](../../src/data/normalize/analysis.js) | 1 · `esm-core` |
| [leader-earnings.js](../../src/domain/briefing/leader-earnings.js) | `LEADER_EARNINGS_SESSIONS`, `LEADER_EARNINGS_PREFIX`, `whenText`, `leaderEarnings`, `nextEarnings` 외 2 | 5 · [week-schedule.js](../../src/ai/context/week-schedule.js), [stock-earnings-tie.js](../../src/domain/entity/stock-earnings-tie.js) | 10 · `ai-chat-reliability`, `ai-evidence` |
| [macro-releases.js](../../src/domain/briefing/macro-releases.js) | `MACRO_RELEASE_TITLES`, `recentMacroReleases`, `macroReleasesFor` | 2 · [market.js](../../src/ui/pages/market.js), [news.js](../../src/ui/pages/news.js) | 1 · `esm-core` |
| [market-movers.js](../../src/domain/briefing/market-movers.js) | `MARKET_MOVERS`, `MOVER_BY_SYMBOL` | 5 · [week-schedule.js](../../src/ai/context/week-schedule.js), [event-briefs.js](../../src/domain/briefing/event-briefs.js) | 15 · `ai-chat-reliability`, `ai-evidence` |
| [market-read.js](../../src/domain/briefing/market-read.js) | `movingAverageStructure`, `krSessionThrough`, `typicalDailyMove`, `flipDistanceSearch`, `sessionChanges` 외 28 | 37 · [bootstrap.js](../../src/app/bootstrap.js), [close-basis-evidence.js](../../src/ai/context/close-basis-evidence.js) | 8 · `ai-intelligence`, `crash-replay-check` |
| [news-picks.js](../../src/domain/briefing/news-picks.js) | `isPromotionalTitle`, `pickImportantNews`, `ledgerHeadlinesOf`, `leadLinkedNews`, `rollingNewsPool` 외 6 | 8 · [chat-globals.js](../../src/app/chat-globals.js), [day-account.js](../../src/domain/briefing/day-account.js) | 2 · `esm-core`, `news-ranking` |
| [news-story-link.js](../../src/domain/briefing/news-story-link.js) | `newsStoryLinks` | 1 · [article-facts.js](../../src/domain/news/article-facts.js) | 2 · `esm-core`, `news-ranking` |
| [reaction-read.js](../../src/domain/briefing/reaction-read.js) | `resultVerdict`, `guidanceTone`, `guidanceLabel`, `earningsCells`, `ZERO_AMOUNT` 외 2 | 1 · [event-briefs.js](../../src/ui/components/event-briefs.js) | 1 · `esm-core` |
| [regime-pulse.js](../../src/domain/briefing/regime-pulse.js) | `regimePulse` | 1 · [bootstrap.js](../../src/app/bootstrap.js) | 1 · `esm-core` |
| [schedule.js](../../src/domain/briefing/schedule.js) | `formatPayrollChange`, `EARNINGS_FILTER_CLOCK`, `earningsFilterMs`, `reportedNumber`, `dedupeEarningsRows` 외 7 | 12 · [compatibility-globals.js](../../src/app/compatibility-globals.js), [policy-lines.js](../../src/ai/context/policy-lines.js) | 16 · `ai-chat-reliability`, `ai-evidence` |
| [scheduled-events.js](../../src/domain/briefing/scheduled-events.js) | `SCHEDULED_EVENTS`, `eventCaution`, `activeScheduledEvents`, `scheduledEventProblems` | 6 · [policy-lines.js](../../src/ai/context/policy-lines.js), [week-schedule.js](../../src/ai/context/week-schedule.js) | 13 · `ai-chat-reliability`, `ai-evidence` |
| [tw-monthly-revenue.js](../../src/domain/briefing/tw-monthly-revenue.js) | `TW_MONTHLY_REVENUE_SCHEMA`, `tableDateOf`, `signedPct`, `buildTwRevenueView`, `twCompanyFor` 외 1 | 2 · [ai-chain-flow.js](../../src/ui/components/ai-chain-flow.js), [entity.js](../../src/ui/pages/entity.js) | 1 · `esm-core` |

### content

| 모듈 | 직접 export 선언 | 직접 소비자 | Node 호출 |
| --- | --- | --- | --- |
| [briefing-report-words.js](../../src/domain/content/briefing-report-words.js) | `BRIEFING_REPORT_WORDS` | 3 · [briefing-report.js](../../src/domain/briefing/briefing-report.js), [briefing-day.js](../../src/ui/components/briefing-day.js) | — |
| [capability-manifest.js](../../src/domain/content/capability-manifest.js) | `CAPABILITY_MANIFEST_VERSION`, `CAPABILITY_MANIFEST`, `getCapabilityManifest`, `getCapability`, `auditCapabilityClaims` | 2 · [bootstrap.js](../../src/app/bootstrap.js), [guide.js](../../src/ui/pages/guide.js) | 1 · `esm-core` |
| [choice-words.js](../../src/domain/content/choice-words.js) | `CHOICE_WORDS`, `GROUND_LABELS` | 9 · [answer-modes.js](../../src/ai/response/answer-modes.js), [market-guide.js](../../src/domain/guide/market-guide.js) | — |
| [cross-market-words.js](../../src/domain/content/cross-market-words.js) | `CROSS_MARKET_LABELS`, `CROSS_MARKET_MEANING`, `POLICY_LEAN_WORDS`, `POLICY_PATH_MEANING` | 1 · [cross-market.js](../../src/domain/market/story/cross-market.js) | — |
| [data-state.js](../../src/domain/content/data-state.js) | `DATA_STATES`, `DATA_STATE_CHIPS`, `artifactState`, `dataStateText`, `entityFundamentalsState` | 6 · [analysis-read.js](../../src/domain/fundamental/analysis-read.js), [theme-strength.js](../../src/ui/components/theme-strength.js) | 3 · `ai-intelligence`, `esm-core` |
| [date-labels.js](../../src/domain/content/date-labels.js) | `monthLabel`, `shortDate`, `shortDateAgainst` | 85 · [daily-readings.js](../../src/ai/context/daily-readings.js), [investigation-context.js](../../src/ai/context/investigation-context.js) | 12 · `ai-chat-reliability`, `ai-evidence` |
| [day-read-words.js](../../src/domain/content/day-read-words.js) | `DAY_READ_WORDS` | 2 · [day-cause.js](../../src/domain/market/day/day-cause.js), [market-story.js](../../src/domain/market/story/market-story.js) | — |
| [earnings-read-words.js](../../src/domain/content/earnings-read-words.js) | `EARNINGS_TILT_WORDS`, `EARNINGS_READ_WORDS` | 1 · [earnings-read.js](../../src/domain/market/story/earnings-read.js) | — |
| [funding-chain-words.js](../../src/domain/content/funding-chain-words.js) | `FUNDING_CHAIN_WORDS` | 3 · [ai-funding-chain.js](../../src/domain/themes/ai-funding-chain.js), [ai-chain-flow.js](../../src/ui/components/ai-chain-flow.js) | — |
| [indicator-notes.js](../../src/domain/content/indicator-notes.js) | `INDICATOR_NOTES` | 2 · [macro-board.js](../../src/ui/components/macro-board.js), [principle-link.js](../../src/ui/components/principle-link.js) | — |
| [korea-link-words.js](../../src/domain/content/korea-link-words.js) | `KOREA_LINK_WORDS` | 1 · [korea-session-link.js](../../src/domain/market/korea/korea-session-link.js) | — |
| [korean-particle.js](../../src/domain/content/korean-particle.js) | `hasFinalConsonant`, `withObjectParticle`, `withTopicParticle`, `withDirectionParticle`, `withSubjectParticle` 외 1 | 40 · [compatibility-globals.js](../../src/app/compatibility-globals.js), [market-read.js](../../src/domain/briefing/market-read.js) | 7 · `ai-intelligence`, `crash-replay-check` |
| [likelihood-grounds.js](../../src/domain/content/likelihood-grounds.js) | `LIKELIHOOD_GROUNDS`, `likelihoodGroundOf`, `likelihoodGroundList` | — | 1 · `data-pipeline` |
| [percent-precision.js](../../src/domain/content/percent-precision.js) | `spanPercentOneDecimal` | 1 · [server-market-analysis.js](../../src/data/server-market-analysis.js) | 2 · `ai-chat-reliability`, `esm-core` |
| [publisher-attribution.js](../../src/domain/content/publisher-attribution.js) | `stripPublisherAttribution` | 1 · [server-screen-readings.js](../../src/data/server-screen-readings.js) | 2 · `data-pipeline`, `esm-core` |
| [reader-duty.js](../../src/domain/content/reader-duty.js) | `watchItem`, `dropReaderDuty` | 2 · [event-briefs.js](../../src/domain/briefing/event-briefs.js), [market-timeline.js](../../src/ui/components/market-timeline.js) | — |
| [rebound-words.js](../../src/domain/content/rebound-words.js) | `REBOUND_WORDS`, `FOLLOW_THROUGH_WORDS`, `REBOUND_QUALITY_WORDS`, `BOTTOM_WATCH_WORDS` | 13 · [market-tools.js](../../src/ai/tools/market-tools.js), [market-read.js](../../src/domain/briefing/market-read.js) | — |
| [screen-tie-words.js](../../src/domain/content/screen-tie-words.js) | `SCREEN_TIE_SHAPES`, `SCREEN_TIE_WORDS` | 1 · [screen-tie.js](../../src/domain/market/story/screen-tie.js) | — |
| [sector-words.js](../../src/domain/content/sector-words.js) | `GICS_KO` | 4 · [near-high.js](../../src/domain/themes/near-high.js), [index-earnings.js](../../src/ui/components/index-earnings.js) | — |
| [setup-board-words.js](../../src/domain/content/setup-board-words.js) | `SETUP_STATE_WORDS`, `SETUP_REASON_WORDS`, `SETUP_BOARD_WORDS` | 2 · [setup-board.js](../../src/domain/technical/setup-board.js), [setup-board-view.js](../../src/ui/components/setup-board-view.js) | — |

### entity

| 모듈 | 직접 export 선언 | 직접 소비자 | Node 호출 |
| --- | --- | --- | --- |
| [business-profiles.js](../../src/domain/entity/business-profiles.js) | `safeSourceUrl`, `businessProfileFor` | 3 · [company-analysis.js](../../src/domain/entity/company-analysis.js), [company-analysis.js](../../src/ui/components/company-analysis.js) | — |
| [company-aliases.js](../../src/domain/entity/company-aliases.js) | `COMPANY_ALIASES`, `PRIVATE_NODES`, `companiesNamedIn` | 3 · [tw-monthly-revenue.js](../../src/domain/briefing/tw-monthly-revenue.js), [company-graph.js](../../src/domain/entity/company-graph.js) | 4 · `data-pipeline`, `esm-core` |
| [company-analysis.js](../../src/domain/entity/company-analysis.js) | `COMPANY_ANALYSIS_MODEL_VERSION`, `companyAnalysisContext`, `buildCompanyAnalysis` | 2 · [market-content.js](../../src/ai/context/market-content.js), [company-analysis.js](../../src/ui/components/company-analysis.js) | 1 · `esm-core` |
| [company-debate.js](../../src/domain/entity/company-debate.js) | `debateIssues`, `debateContextLines` | 1 · [company-story.js](../../src/domain/entity/company-story.js) | 1 · `ai-intelligence` |
| [company-graph.js](../../src/domain/entity/company-graph.js) | `COMPANY_GRAPH_SCHEMA`, `counterpartiesNamedIn`, `shortCompanyName`, `buildCompanyGraph`, `periodYearFactor` 외 1 | 1 · [company-overview.js](../../src/domain/entity/company-overview.js) | — |
| [company-overview.js](../../src/domain/entity/company-overview.js) | `companyPlace`, `moneyGlance` | 1 · [entity.js](../../src/ui/pages/entity.js) | — |
| [company-story.js](../../src/domain/entity/company-story.js) | `AI_LAYERS`, `layerLabel`, `POSITION_LABEL`, `CASH_USE_LABEL`, `STORY_UNITS` 외 7 | 6 · [company-profiles.js](../../src/data/company-profiles.js), [kr-stock-facts.js](../../src/ai/context/kr-stock-facts.js) | 7 · `ai-chat-reliability`, `ai-evidence` |
| [industry-links.js](../../src/domain/entity/industry-links.js) | `LAYER_INDUSTRY`, `SYMBOL_INDUSTRY`, `industryFor` | 1 · [entity.js](../../src/ui/pages/entity.js) | — |
| [out-of-universe-read.js](../../src/domain/entity/out-of-universe-read.js) | `OUT_OF_UNIVERSE_TITLE`, `kstStamp`, `buildOutOfUniverseRead`, `outOfUniverseContext` | 2 · [compatibility-globals.js](../../src/app/compatibility-globals.js), [company-analysis.js](../../src/domain/entity/company-analysis.js) | 1 · `esm-core` |
| [primary-theme.js](../../src/domain/entity/primary-theme.js) | `themeCatalogFor`, `stockThemes`, `primaryTheme` | 2 · [stock-lens.js](../../src/data/selectors/stock-lens.js), [ticker-context.js](../../src/ui/components/ticker-context.js) | 2 · `ai-intelligence`, `esm-core` |
| [stock-earnings-tie.js](../../src/domain/entity/stock-earnings-tie.js) | `stockEarningsTie` | 1 · [ticker-context.js](../../src/ui/components/ticker-context.js) | 1 · `esm-core` |
| [stock-read.js](../../src/domain/entity/stock-read.js) | `RECENT_FILING_DISPLAY_DAYS`, `parseRecentFilings`, `filingLabel`, `recentFilingsPoint`, `SECTOR_ETF` 외 3 | 5 · [stock-trend-line.js](../../src/ai/context/stock-trend-line.js), [attribution.js](../../src/domain/portfolio/attribution.js) | 9 · `ai-chat-reliability`, `ai-evidence` |
| [stock-session-tie.js](../../src/domain/entity/stock-session-tie.js) | `TIE_MIN_MEMBERS`, `TIE_INDEX`, `themeSessionMove`, `indexSessionMove`, `reboundFromLow` 외 1 | 1 · [ticker-context.js](../../src/ui/components/ticker-context.js) | 1 · `esm-core` |

### fundamental

| 모듈 | 직접 export 선언 | 직접 소비자 | Node 호출 |
| --- | --- | --- | --- |
| [analysis-read.js](../../src/domain/fundamental/analysis-read.js) | `assetChainState`, `annualStaleReason`, `DUPONT_FACTORS`, `buildDupontRead`, `buildRdRead` 외 21 | 7 · [technical-lines.js](../../src/ai/context/technical-lines.js), [stock-lens.js](../../src/data/selectors/stock-lens.js) | 3 · `ai-intelligence`, `data-pipeline` |
| [cash-chain.js](../../src/domain/fundamental/cash-chain.js) | `CASH_CHAIN`, `FCF_BRIDGE_STATES`, `DILUTION_STATES`, `RUNWAY_STATE`, `cashChainMethod` 외 6 | 2 · [earnings-quality.js](../../src/domain/fundamental/earnings-quality.js), [fiscal-read.js](../../src/ui/components/fiscal-read.js) | 1 · `esm-core` |
| [cash-metrics.js](../../src/domain/fundamental/cash-metrics.js) | `CASH_METRICS_MAX_AGE_DAYS`, `cashMetrics` | 1 · [screener-cash.js](../../src/ui/components/screener-cash.js) | 1 · `esm-core` |
| [consensus-basis.js](../../src/domain/fundamental/consensus-basis.js) | `SPLIT_SIZED`, `alignConsensusSplit`, `consensusBasisMismatch` | — | — |
| [consensus-limits.js](../../src/domain/fundamental/consensus-limits.js) | `CONSENSUS_MAX_AGE_DAYS`, `CONSENSUS_PRICE_MAX_AGE_DAYS`, `CONSENSUS_NET_REVISION_FLOOR`, `SHARE_CLASS_OF`, `revisionDirOf` 외 3 | 5 · [consensus-read.js](../../src/domain/fundamental/consensus-read.js), [group-revisions.js](../../src/domain/themes/group-revisions.js) | 3 · `ai-intelligence`, `data-pipeline` |
| [consensus-read.js](../../src/domain/fundamental/consensus-read.js) | `CONSENSUS_THIN_ESTIMATES`, `CONSENSUS_PRICE_MOVE_PCT`, `CONSENSUS_BASIS_GAP`, `CONSENSUS_ONE_OFF_GAP`, `CONSENSUS_ONE_OFF_MULTIPLE` 외 8 | 15 · [choosing-blocks.js](../../src/ai/context/choosing-blocks.js), [screener-query.js](../../src/ai/context/screener-query.js) | 4 · `ai-intelligence`, `data-pipeline` |
| [earnings-quality.js](../../src/domain/fundamental/earnings-quality.js) | `cashRatioOf`, `CASH_RATIO_LOW`, `buildEarningsQuality`, `cashChainFactLines`, `commitmentNote` | 2 · [stock-tools.js](../../src/ai/tools/stock-tools.js), [fiscal-read.js](../../src/ui/components/fiscal-read.js) | 1 · `esm-core` |
| [financial-kind.js](../../src/domain/fundamental/financial-kind.js) | `financialKind`, `isLendingFinancial` | 3 · [cash-metrics.js](../../src/domain/fundamental/cash-metrics.js), [fiscal-read.js](../../src/domain/fundamental/fiscal-read.js) | 3 · `ai-intelligence`, `data-pipeline` |
| [fiscal-read.js](../../src/domain/fundamental/fiscal-read.js) | `FISCAL_FLAT_BAND`, `PEG_MAX_GROWTH`, `filerClaim`, `formatUsdShort`, `parseFiscalHistory` 외 3 | 13 · [stock-tools.js](../../src/ai/tools/stock-tools.js), [stock-lens.js](../../src/data/selectors/stock-lens.js) | 2 · `data-pipeline`, `esm-core` |
| [peer-read.js](../../src/domain/fundamental/peer-read.js) | `PEER_METRICS`, `fiscalMetrics`, `buildPeerRead` | 2 · [analysis-read.js](../../src/domain/fundamental/analysis-read.js), [fiscal-read.js](../../src/ui/components/fiscal-read.js) | 1 · `data-pipeline` |
| [period.js](../../src/domain/fundamental/period.js) | `finiteFact`, `sameFiscalPeriod`, `FUNDAMENTAL_MAX_PERIOD_AGE_DAYS`, `fundamentalPeriodTooOld`, `ANNUAL_FILING_GRACE_DAYS` 외 8 | 20 · [screener.js](../../src/data/contracts/screener.js), [screener.js](../../src/data/providers/screener.js) | 7 · `candidate-archive`, `data-pipeline` |
| [priced-in.js](../../src/domain/fundamental/priced-in.js) | `CYCLICAL_PER_TERM`, `PRICED_IN_STATES`, `pricedInMethod`, `buildPricedInRead` | 5 · [stock-tools.js](../../src/ai/tools/stock-tools.js), [stock-lens.js](../../src/data/selectors/stock-lens.js) | 2 · `ai-intelligence`, `esm-core` |
| [quarter-read.js](../../src/domain/fundamental/quarter-read.js) | `parseQuarterHistory`, `buildQuarterRead`, `buildWorkingCapitalRead` | 4 · [stock-lens.js](../../src/data/selectors/stock-lens.js), [fiscal-read.js](../../src/ui/components/fiscal-read.js) | 2 · `data-pipeline`, `esm-core` |
| [quarterly-cashflow.js](../../src/domain/fundamental/quarterly-cashflow.js) | `BIGTECH_CASHFLOW_SCHEMA`, `BIGTECH_ISSUERS`, `HYPERSCALERS`, `CASHFLOW_CONCEPTS`, `quartersSpanned` 외 9 | 2 · [ai-capex-quarters.js](../../src/domain/themes/ai-capex-quarters.js), [ai-funding-chain.js](../../src/domain/themes/ai-funding-chain.js) | 9 · `ai-chat-reliability`, `ai-evidence` |
| [research-text.js](../../src/domain/fundamental/research-text.js) | `researchDayLabel`, `researchTextWarnings`, `datedResearchText`, `storyResearchWarnings`, `datedStory` | 2 · [company-story.js](../../src/domain/entity/company-story.js), [company-overview.js](../../src/ui/components/company-overview.js) | 2 · `ai-intelligence`, `esm-core` |
| [sec-earnings.js](../../src/domain/fundamental/sec-earnings.js) | `SEC_COMMON_INCOME_CONCEPT`, `SEC_RD_CONCEPTS`, `SEC_CAPITAL_CONCEPTS`, `SEC_COMMITMENT_CONCEPTS`, `SEC_COMMITMENT_BALANCES` 외 17 | 7 · [fiscal-read.js](../../src/domain/fundamental/fiscal-read.js), [sec-normalize.js](../../src/domain/fundamental/sec-normalize.js) | 12 · `ai-chat-reliability`, `ai-evidence` |
| [sec-normalize.js](../../src/domain/fundamental/sec-normalize.js) | `tickerKey`, `DEBT_DERIVED_PAIRS`, `reportingBasis`, `SEC_NORMALIZER_VERSION`, `SEC_CONCEPT_SET_VERSION` 외 13 | 1 · [on-demand-symbol.js](../../src/data/on-demand-symbol.js) | 2 · `data-pipeline`, `esm-core` |
| [sec-report.js](../../src/domain/fundamental/sec-report.js) | `SEC_REPORT_MODEL_VERSION`, `SEC_FRESHNESS_POLICY`, `selectSecFundamentalsAsOf`, `reconcileSecEquity`, `SEC_SHARES_MAX_GAP_DAYS` 외 15 | 10 · [on-demand-symbol.js](../../src/data/on-demand-symbol.js), [sec-fundamentals.js](../../src/ai/context/sec-fundamentals.js) | 7 · `ai-evidence`, `ai-intelligence` |
| [sec-row-fields.js](../../src/domain/fundamental/sec-row-fields.js) | `splitAdjustedShares`, `secFundamentalRowFields` | 1 · [on-demand-symbol.js](../../src/data/on-demand-symbol.js) | 2 · `data-pipeline`, `esm-core` |
| [sec-valuation-basis.js](../../src/domain/fundamental/sec-valuation-basis.js) | `ONE_OFF_MARGIN_MULTIPLE`, `ONE_OFF_MIN_EXCESS`, `ONE_OFF_MIN_QUARTERS`, `ONE_OFF_REVERT_SHARE`, `oneOffQuarters` 외 4 | 1 · [sec-normalize.js](../../src/domain/fundamental/sec-normalize.js) | 2 · `data-pipeline`, `esm-core` |
| [sic-sector.js](../../src/domain/fundamental/sic-sector.js) | `SIC_SECTOR_MODEL`, `SIC_SECTOR_SOURCE`, `sectorFromSic`, `secClassification` | 3 · [on-demand-symbol.js](../../src/data/on-demand-symbol.js), [screener.js](../../src/data/providers/screener.js) | 3 · `data-pipeline`, `esm-core` |
| [stock-lens.js](../../src/domain/fundamental/stock-lens.js) | `STOCK_LENSES`, `lensIdFor`, `growthTrend`, `buildLensRead`, `metricLabel` 외 8 | 3 · [stock-lens.js](../../src/data/selectors/stock-lens.js), [fundamental-analysis-cards.js](../../src/ui/components/fundamental-analysis-cards.js) | 7 · `ai-chat-reliability`, `ai-evidence` |
| [trailing-year.js](../../src/domain/fundamental/trailing-year.js) | `trailingQuarters`, `buildTrailingYearRead`, `FUNDAMENTAL_BASIS`, `TRAILING_ROW_FIELDS`, `trailingRowFundamentals` | 5 · [company-overview.js](../../src/domain/entity/company-overview.js), [analysis-read.js](../../src/domain/fundamental/analysis-read.js) | 3 · `ai-intelligence`, `data-pipeline` |

### guide

| 모듈 | 직접 export 선언 | 직접 소비자 | Node 호출 |
| --- | --- | --- | --- |
| [lessons.js](../../src/domain/guide/lessons.js) | `LESSON_KINDS`, `LESSONS`, `ALL_LESSONS`, `LESSON_BY_ID`, `selectLessons` 외 2 | 3 · [market-guide.js](../../src/domain/guide/market-guide.js), [market-guide.js](../../src/ui/components/market-guide.js) | 14 · `ai-chat-reliability`, `ai-evidence` |
| [market-guide.js](../../src/domain/guide/market-guide.js) | `MARKET_GUIDE_VERSION`, `CHOICE_KEYS`, `choiceName`, `axisClusters`, `buildDirection` 외 3 | 3 · [market-content.js](../../src/ai/context/market-content.js), [market-guide.js](../../src/ui/components/market-guide.js) | 4 · `data-pipeline`, `esm-core` |

### instruments

| 모듈 | 직접 export 선언 | 직접 소비자 | Node 호출 |
| --- | --- | --- | --- |
| [instrument-registry.js](../../src/domain/instruments/instrument-registry.js) | `DECLARED_INSTRUMENT_ENTRIES`, `parseInstrumentRegistry`, `resolveInstrument`, `analysisEligibilityFor`, `INSTRUMENT_REGISTRY` | 2 · [screener.js](../../src/data/providers/screener.js), [company-analysis.js](../../src/domain/entity/company-analysis.js) | 9 · `ai-intelligence`, `candidate-archive` |
| [listing-market.js](../../src/domain/instruments/listing-market.js) | `MARKET_POPULATION_POLICY`, `MARKET_LABELS`, `listingMarket`, `screenerMarket`, `marketRows` 외 2 | 23 · [screener-query.js](../../src/ai/context/screener-query.js), [technical-lines.js](../../src/ai/context/technical-lines.js) | 12 · `ai-evidence`, `ai-intelligence` |
| [market-instruments.js](../../src/domain/instruments/market-instruments.js) | `INSTRUMENT_KINDS`, `MARKET_INSTRUMENTS`, `marketInstrument`, `priceUnitOf` | 6 · [settled-daily-bars.js](../../src/data/settled-daily-bars.js), [technical-lines.js](../../src/ai/context/technical-lines.js) | 11 · `ai-chat-reliability`, `ai-evidence` |
| [nicknames.js](../../src/domain/instruments/nicknames.js) | `COMPANY_NICKNAMES`, `MARKET_NICKNAMES`, `nicknameSymbol` | 4 · [compatibility-globals.js](../../src/app/compatibility-globals.js), [chat-tickers.js](../../src/ai/entity/chat-tickers.js) | 10 · `ai-evidence`, `ai-intelligence` |
| [question-words.js](../../src/domain/instruments/question-words.js) | `NON_TICKER_ACRONYMS`, `ROLE_OR_INDUSTRY_WORDS`, `ENGLISH_STOP_WORDS`, `isNonTickerWord` | 3 · [extract-tickers.js](../../src/ai/entity/extract-tickers.js), [resolver.js](../../src/ai/entity/resolver.js) | 3 · `ai-evidence`, `ai-intelligence` |
| [resolve-name.js](../../src/domain/instruments/resolve-name.js) | `resolveRegisteredName`, `typedAsTicker`, `typedNameMatches`, `searchCandidates`, `isKnownSymbol` 외 1 | 4 · [compatibility-globals.js](../../src/app/compatibility-globals.js), [runtime-readers.js](../../src/data/runtime-readers.js) | 2 · `ai-intelligence`, `esm-core` |
| [ticker-exact.js](../../src/domain/instruments/ticker-exact.js) | `EXACT_TICKER_RE`, `isNonCommonTitle`, `normalizeCusip`, `referenceTickerOf`, `buildReferenceTickerMap` 외 2 | 1 · [masters-views.js](../../src/ui/pages/masters-views.js) | — |
| [ticker-symbol.js](../../src/domain/instruments/ticker-symbol.js) | `normalizeTickerInput`, `tickerDisplayName` | 5 · [compatibility-globals.js](../../src/app/compatibility-globals.js), [resolver.js](../../src/ai/entity/resolver.js) | 2 · `ai-intelligence`, `esm-core` |

### knowledge

| 모듈 | 직접 export 선언 | 직접 소비자 | Node 호출 |
| --- | --- | --- | --- |
| [ai-capital-flows-note.js](../../src/domain/knowledge/ai-capital-flows-note.js) | `AI_CAPITAL_FLOWS_NOTE` | 1 · [learning-core.js](../../src/domain/knowledge/learning-core.js) | — |
| [ai-map.js](../../src/domain/knowledge/ai-map.js) | `AI_MAPS`, `AI_MAP_IDS`, `aiMapLayer`, `aiMapRouteParams`, `layerSupplyLinks` 외 19 | 6 · [company-overview.js](../../src/domain/entity/company-overview.js), [ai-chain-flow.js](../../src/ui/components/ai-chain-flow.js) | 1 · `esm-core` |
| [atlas-labels.js](../../src/domain/knowledge/atlas-labels.js) | `FOUNDATION_MODULE_LABELS`, `DOMAIN_LABELS`, `TAXONOMY_NODE_LABELS` | 1 · [atlas.js](../../src/ui/pages/atlas.js) | — |
| [atlas-relations.js](../../src/domain/knowledge/atlas-relations.js) | `RELATION_TYPES`, `nodeCategory`, `DOMAIN_RELATIONS`, `typedRelations`, `relationGroups` | 1 · [atlas.js](../../src/ui/pages/atlas.js) | — |
| [concept-core.js](../../src/domain/knowledge/concept-core.js) | `CONCEPT_CORE`, `conceptAliasIndex` | 5 · [analysis-frames.js](../../src/ui/knowledge/analysis-frames.js), [concepts-view.js](../../src/ui/knowledge/concepts-view.js) | 1 · `esm-core` |
| [concept-surfaces.js](../../src/domain/knowledge/concept-surfaces.js) | `CONCEPT_SURFACES`, `SCREEN_TERMS`, `SCREEN_ROUTE_LABELS`, `screenRoutesFor`, `conceptsForSurface` | 3 · [concepts-view.js](../../src/ui/knowledge/concepts-view.js), [glossary-bridge.js](../../src/ui/knowledge/glossary-bridge.js) | — |
| [deferred-screen-terms.js](../../src/domain/knowledge/deferred-screen-terms.js) | `DEFERRED_SCREEN_TERMS` | 1 · [glossary-bridge.js](../../src/ui/knowledge/glossary-bridge.js) | — |
| [evidence.js](../../src/domain/knowledge/evidence.js) | `createEvidenceRegistry`, `createClaimRegistry`, `unresolvedEvidenceIds` | 1 · [atlas.js](../../src/ui/pages/atlas.js) | — |
| [foundation-stories.js](../../src/domain/knowledge/foundation-stories.js) | `FOUNDATION_HIDDEN_MODULES`, `FOUNDATION_STORIES`, `foundationStory` | 1 · [industry-view.js](../../src/ui/knowledge/industry-view.js) | — |
| [graph.js](../../src/domain/knowledge/graph.js) | `EDGE_TYPES`, `normalizeKnowledgeEdge`, `normalizeKnowledgeEdges`, `inspectKnowledgeGraph` | — | 1 · `data-pipeline` |
| [integrated-market-ai-framework-pack.js](../../src/domain/knowledge/integrated-market-ai-framework-pack.js) | `INTEGRATED_MARKET_AI_FRAMEWORK_PACK_VERSION`, `INTEGRATED_MARKET_AI_FRAMEWORKS`, `INTEGRATED_KNOWLEDGE_CONCEPTS`, `INTEGRATED_KNOWLEDGE_ALIASES`, `INTEGRATED_MARKET_AI_ARTICLES` 외 2 | — | — |
| [knowledge-cadence.js](../../src/domain/knowledge/knowledge-cadence.js) | `KNOWLEDGE_CADENCE`, `ageDays`, `isOverdue` | — | — |
| [learning-core.js](../../src/domain/knowledge/learning-core.js) | `COLUMN_FRAME_LINKS`, `LESSONS`, `PATHS`, `KEY_ISSUES`, `COLUMN_FRAME` 외 3 | 3 · [analysis-frames.js](../../src/ui/knowledge/analysis-frames.js), [concepts-view.js](../../src/ui/knowledge/concepts-view.js) | 4 · `data-pipeline`, `esm-core` |
| [learning-state.js](../../src/domain/knowledge/learning-state.js) | `createLearningState` | 1 · [learning-state-store.js](../../src/data/knowledge/learning-state-store.js) | 1 · `esm-core` |
| [market-indicator-notes.js](../../src/domain/knowledge/market-indicator-notes.js) | `MARKET_INDICATOR_NOTES` | 1 · [learning-core.js](../../src/domain/knowledge/learning-core.js) | 4 · `data-pipeline`, `esm-core` |
| [nathan-framework-pack.js](../../src/domain/knowledge/nathan-framework-pack.js) | `NATHAN_FRAMEWORK_PACK_VERSION`, `NATHAN_FRAMEWORKS`, `NATHAN_KNOWLEDGE_CONCEPTS`, `NATHAN_KNOWLEDGE_ALIASES`, `matchNathanFrameworks` 외 3 | 2 · [registry.js](../../src/ai/analysis/registry.js), [question-planner.js](../../src/ai/orchestrator/question-planner.js) | 3 · `ai-evidence`, `ai-intelligence` |
| [order.js](../../src/domain/knowledge/order.js) | `compareStableText` | 7 · [theme-flow.js](../../src/data/selectors/theme-flow.js), [integrated-market-ai-framework-pack.js](../../src/domain/knowledge/integrated-market-ai-framework-pack.js) | 4 · `ai-evidence`, `ai-intelligence` |
| [principles-edge-semantics.js](../../src/domain/knowledge/principles-edge-semantics.js) | `PRINCIPLE_EDGE_SEMANTICS` | — | 1 · `data-pipeline` |
| [screen-term-additions.js](../../src/domain/knowledge/screen-term-additions.js) | `SCREEN_TERM_ADDITIONS`, `appendScreenTerms` | 1 · [glossary-bridge.js](../../src/ui/knowledge/glossary-bridge.js) | — |
| [screen-term-marked.js](../../src/domain/knowledge/screen-term-marked.js) | `SCREEN_TERM_MARKED` | 2 · [screen-term-additions.js](../../src/domain/knowledge/screen-term-additions.js), [glossary-bridge.js](../../src/ui/knowledge/glossary-bridge.js) | — |
| [theme-research-links.js](../../src/domain/knowledge/theme-research-links.js) | `THEME_RESEARCH`, `NOTE_TITLES`, `CHART_NOTES`, `researchForTheme`, `themesForNote` 외 1 | 4 · [stock-chart.js](../../src/ui/components/stock-chart.js), [theme-playbook-view.js](../../src/ui/components/theme-playbook-view.js) | 1 · `esm-core` |
| [value-chain-layers.js](../../src/domain/knowledge/value-chain-layers.js) | `VALUE_CHAIN_LAYERS`, `PROFILE_LAYER_TO_ATLAS`, `PROFILE_LAYERS_OUTSIDE_ATLAS`, `atlasLayerOf` | 2 · [company-overview.js](../../src/domain/entity/company-overview.js), [atlas.js](../../src/ui/pages/atlas.js) | — |

### macro

| 모듈 | 직접 export 선언 | 직접 소비자 | Node 호출 |
| --- | --- | --- | --- |
| [cross-asset-breaks.js](../../src/domain/macro/cross-asset-breaks.js) | `earningsTiltOf`, `CROSS_ASSET_LEG_NAMES`, `crossAssetLegsText`, `cashOrRealRate`, `ratesDollarKind` 외 5 | 4 · [market-content.js](../../src/ai/context/market-content.js), [macro-chapters.js](../../src/domain/macro/macro-chapters.js) | 2 · `data-pipeline`, `esm-core` |
| [cross-asset-relations.js](../../src/domain/macro/cross-asset-relations.js) | `CROSS_ASSET_STATES`, `crossAssetMoves`, `fredMove`, `anchoredMoves`, `verdict` 외 6 | 5 · [event-aftermath.js](../../src/domain/briefing/event-aftermath.js), [cross-asset-breaks.js](../../src/domain/macro/cross-asset-breaks.js) | 4 · `ai-intelligence`, `data-pipeline` |
| [expectations-anchor.js](../../src/domain/macro/expectations-anchor.js) | `ANCHOR_RULES`, `ANCHOR_WORDS`, `expectationsAnchor` | 1 · [macro-chapters.js](../../src/domain/macro/macro-chapters.js) | 1 · `esm-core` |
| [fed-target-range.js](../../src/domain/macro/fed-target-range.js) | `fedTargetRange` | 4 · [macro-chapters.js](../../src/domain/macro/macro-chapters.js), [macro-read.js](../../src/domain/macro/macro-read.js) | 5 · `ai-intelligence`, `data-pipeline` |
| [funding-plumbing.js](../../src/domain/macro/funding-plumbing.js) | `PLUMBING_RULES`, `PLUMBING_WORDS`, `TGA_SOURCE_WORDS`, `BUFFER_WORDS`, `TGA_SURGE_WORDS` 외 4 | 1 · [macro-chapters.js](../../src/domain/macro/macro-chapters.js) | 1 · `esm-core` |
| [indicators.js](../../src/domain/macro/indicators.js) | `FED_PCE_TARGET`, `MACRO_GROUPS`, `previousReleaseReason`, `buildMacroBoard` | 2 · [macro-releases.js](../../src/domain/briefing/macro-releases.js), [macro-board.js](../../src/ui/components/macro-board.js) | 1 · `esm-core` |
| [krw-decomposition.js](../../src/domain/macro/krw-decomposition.js) | `KRW_RULE`, `buildKrwDecomposition` | 1 · [krw-read.js](../../src/ui/components/krw-read.js) | 1 · `esm-core` |
| [labor-ladder.js](../../src/domain/macro/labor-ladder.js) | `LABOR_STAGES`, `SPLIT_WORDS`, `laborLadder`, `unemploymentSplit` | 1 · [macro-chapters.js](../../src/domain/macro/macro-chapters.js) | 1 · `esm-core` |
| [liquidity-growth.js](../../src/domain/macro/liquidity-growth.js) | `periodText`, `STALE_AFTER_DAYS`, `isStaleObservation`, `netLiquiditySeries`, `NET_LIQUIDITY_FLAT_BN` 외 4 | 6 · [funding-plumbing.js](../../src/domain/macro/funding-plumbing.js), [macro-chain.js](../../src/domain/macro/macro-chain.js) | 4 · `ai-intelligence`, `data-pipeline` |
| [long-history.js](../../src/domain/macro/long-history.js) | `LONG_HISTORY_ORDER`, `longHistoryRows` | 1 · [macro-board.js](../../src/ui/components/macro-board.js) | 1 · `esm-core` |
| [macro-chain.js](../../src/domain/macro/macro-chain.js) | `buildMacroChain` | 1 · [macro-board.js](../../src/ui/components/macro-board.js) | 1 · `esm-core` |
| [macro-chapters.js](../../src/domain/macro/macro-chapters.js) | `OIL_SHOCK_WORDS`, `oilShockKind`, `goldRead`, `chapterToday`, `creditRanges` 외 7 | 2 · [market-content.js](../../src/ai/context/market-content.js), [macro-chapters.js](../../src/ui/components/macro-chapters.js) | 5 · `ai-intelligence`, `data-pipeline` |
| [macro-read.js](../../src/domain/macro/macro-read.js) | `MACRO_AXIS_REASONS`, `signed`, `monthDay`, `seriesOf`, `TAYLOR_SEP_MAX_AGE_DAYS` 외 25 | 14 · [macro-release-evidence.js](../../src/ai/context/macro-release-evidence.js), [expectations-anchor.js](../../src/domain/macro/expectations-anchor.js) | 6 · `ai-intelligence`, `data-pipeline` |
| [macro-signals.js](../../src/domain/macro/macro-signals.js) | `MACRO_SIGNAL_RULES`, `changeOverDays`, `changeBand`, `bandDirection`, `INFLATION_DIRECTION_LABELS` 외 6 | 10 · [market-read.js](../../src/domain/briefing/market-read.js), [liquidity-growth.js](../../src/domain/macro/liquidity-growth.js) | 8 · `ai-intelligence`, `crash-replay-check` |
| [oil-sustain.js](../../src/domain/macro/oil-sustain.js) | `OIL_SUSTAIN_RULES`, `OIL_SUSTAIN_WORDS`, `oilMonthlyAverages`, `oilSustain` | 1 · [macro-chapters.js](../../src/domain/macro/macro-chapters.js) | 1 · `esm-core` |
| [quadrant-method.js](../../src/domain/macro/quadrant-method.js) | `REGIME_CRITERIA` | 1 · [macro-board.js](../../src/ui/components/macro-board.js) | — |
| [rates-fx.js](../../src/domain/macro/rates-fx.js) | `TEN_YEAR_SOURCE`, `tenYearClose`, `YEN_RALLY_RULE`, `TREASURY_TENORS`, `TREASURY_EXTRA_TENORS` 외 15 | 4 · [macro-chapters.js](../../src/domain/macro/macro-chapters.js), [macro-board.js](../../src/ui/components/macro-board.js) | 4 · `ai-intelligence`, `data-pipeline` |
| [release-zones.js](../../src/domain/macro/release-zones.js) | `RELEASE_ZONE_IDS`, `inflationRegime`, `releaseZones` | 3 · [briefing-read.js](../../src/ui/components/briefing-read.js), [event-briefs.js](../../src/ui/components/event-briefs.js) | 1 · `esm-core` |
| [taylor-rule.js](../../src/domain/macro/taylor-rule.js) | `TAYLOR_R_STAR_OPTIONS`, `TAYLOR_R_STAR_SEP`, `OKUN_COEFFICIENT`, `TAYLOR_MAX_INPUT_SPREAD_MONTHS`, `taylorRule` | 1 · [macro-board.js](../../src/ui/components/macro-board.js) | 1 · `esm-core` |
| [treasury-auctions.js](../../src/domain/macro/treasury-auctions.js) | `TREASURY_AUCTIONS_SCHEMA`, `AUCTION_TENORS`, `AUCTION_LOOKBACK`, `AUCTION_RULES`, `auctionTenor` 외 7 | 1 · [rate-hub.js](../../src/ui/components/rate-hub.js) | 1 · `esm-core` |
| [treasury-curve.js](../../src/domain/macro/treasury-curve.js) | `TREASURY_CURVE_MODEL_VERSION`, `TREASURY_CURVE_SPREAD_VERSION`, `buildTreasuryCurveSpread`, `deriveTreasuryCurveEvidence` | 1 · [bootstrap.js](../../src/app/bootstrap.js) | 2 · `domain-parity`, `esm-core` |
| [volatility.js](../../src/domain/macro/volatility.js) | `volatilitySource`, `volatilityChapter` | 2 · [macro-chapters.js](../../src/domain/macro/macro-chapters.js), [macro-board.js](../../src/ui/components/macro-board.js) | 1 · `esm-core` |

### market

| 모듈 | 직접 export 선언 | 직접 소비자 | Node 호출 |
| --- | --- | --- | --- |
| [breadth-consensus.js](../../src/domain/market/breadth/breadth-consensus.js) | `diagnoseBreadthConsensus` | 1 · [score-entry-points.js](../../src/app/score-entry-points.js) | 1 · `esm-core` |
| [breadth-face.js](../../src/domain/market/breadth/breadth-face.js) | `MEASURE_READS`, `BREADTH_SPEED_METHOD`, `measureFace` | 1 · [breadth-board.js](../../src/ui/components/breadth-board.js) | 1 · `esm-core` |
| [breadth-markers.js](../../src/domain/market/breadth/breadth-markers.js) | `BREADTH_MARKER_RULES`, `BREADTH_AXES`, `BREADTH_MARKER_WORDS`, `breadthMarkers`, `breadthMarkerCount` 외 1 | 2 · [market-content.js](../../src/ai/context/market-content.js), [breadth-board.js](../../src/ui/components/breadth-board.js) | 1 · `esm-core` |
| [breadth-signals.js](../../src/domain/market/breadth/breadth-signals.js) | `BREADTH_SIGNAL_MODEL_VERSION`, `RECENT_LOW_WINDOWS`, `MOVER_THRESHOLD`, `MOVER_MIN_VOLUME`, `NEW_HIGH_LOW_MIN_PRIOR` 외 6 | 1 · [index-read.js](../../src/domain/technical/index-read.js) | 1 · `esm-core` |
| [breadth-snapshot.js](../../src/domain/market/breadth/breadth-snapshot.js) | `buildBreadthSnapshot` | 1 · [market-content.js](../../src/ai/context/market-content.js) | 1 · `esm-core` |
| [breadth.js](../../src/domain/market/breadth/breadth.js) | `BREADTH_PARTICIPATION_MODEL_VERSION`, `classifyBreadthParticipation`, `breadthCounts` | 2 · [bootstrap.js](../../src/app/bootstrap.js), [korea-participation.js](../../src/domain/market/korea/korea-participation.js) | 1 · `esm-core` |
| [equal-weight-gap.js](../../src/domain/market/breadth/equal-weight-gap.js) | `EQUAL_WEIGHT_GAP_SESSIONS`, `equalWeightGap` | 3 · [breadth-markers.js](../../src/domain/market/breadth/breadth-markers.js), [cross-readings.js](../../src/domain/market/regime/cross-readings.js) | 3 · `data-pipeline`, `esm-core` |
| [movers.js](../../src/domain/market/breadth/movers.js) | `MOVER_RULES`, `MOVER_WORDS`, `moverCounts`, `moverRatioSeries`, `moverStateOf` 외 1 | 3 · [market-read.js](../../src/domain/briefing/market-read.js), [breadth-board.js](../../src/ui/components/breadth-board.js) | 6 · `crash-replay-check`, `data-pipeline` |
| [screener-breadth.js](../../src/domain/market/breadth/screener-breadth.js) | `SP500_BREADTH_SCOPE`, `breadthScopeOf`, `readScreenerBreadth` | 5 · [compatibility-globals.js](../../src/app/compatibility-globals.js), [market-content.js](../../src/ai/context/market-content.js) | 2 · `data-pipeline`, `esm-core` |
| [stock-falls.js](../../src/domain/market/breadth/stock-falls.js) | `FALL_DEPTHS`, `STOCK_FALL_RULES`, `STOCK_FALL_WORDS`, `oneInWord`, `STOCK_FALLS_METHOD` 외 2 | 1 · [breadth-board.js](../../src/ui/components/breadth-board.js) | 2 · `esm-core`, `market-story` |
| [credit-read.js](../../src/domain/market/credit/credit-read.js) | `oasDelta20Bp`, `commonDateSplit`, `hyDelta20Bp`, `hyObservation`, `hyWidening20Record` 외 5 | 13 · [briefing-report.js](../../src/domain/briefing/briefing-report.js), [credit-reading.js](../../src/domain/briefing/credit-reading.js) | 9 · `ai-intelligence`, `crash-replay-check` |
| [day-cause.js](../../src/domain/market/day/day-cause.js) | `CAUSE_LINES`, `CATALYST_RANKS`, `CATALYSTS_MAX`, `CAUSE_WORDS`, `DIVERGENCE_RULES` 외 8 | 6 · [day-account.js](../../src/domain/briefing/day-account.js), [briefing-day.js](../../src/ui/components/briefing-day.js) | 14 · `ai-chat-reliability`, `ai-evidence` |
| [facts.js](../../src/domain/market/day/facts.js) | `MARKET_DAY_VERSION`, `ASSETS`, `MACRO_SERIES`, `priceMove`, `priceMoveSize` 외 7 | — | 8 · `ai-intelligence`, `artifact-semantics` |
| [korea-pull.js](../../src/domain/market/day/korea-pull.js) | `krWeightRows`, `datedItemFor`, `koreaPull` | 1 · [session-bridge.js](../../src/domain/market/session/session-bridge.js) | 1 · `esm-core` |
| [one-session.js](../../src/domain/market/day/one-session.js) | `oneSessionDay` | 4 · [macro-chapters.js](../../src/domain/macro/macro-chapters.js), [briefing-day.js](../../src/ui/components/briefing-day.js) | 1 · `esm-core` |
| [recent-returns.js](../../src/domain/market/day/recent-returns.js) | `readRecentReturns`, `recentReturnsRowErrors`, `recentReturnDatesErrors`, `alignedReturns`, `KR_RECENT_THEME_IDS` 외 5 | 2 · [facts.js](../../src/domain/market/day/facts.js), [rebound-spread.js](../../src/domain/market/story/rebound-spread.js) | 1 · `esm-core` |
| [word-topics.js](../../src/domain/market/day/word-topics.js) | `WORD_TOPICS` | 2 · [day-cause.js](../../src/domain/market/day/day-cause.js), [facts.js](../../src/domain/market/day/facts.js) | — |
| [benchmarks.js](../../src/domain/market/indices/benchmarks.js) | `benchmarkOf`, `indexReturns`, `benchmarkRowFor` | 1 · [portfolio-read.js](../../src/ui/components/portfolio-read.js) | 1 · `esm-core` |
| [history-meta.js](../../src/domain/market/indices/history-meta.js) | `historyFieldMeta` | 11 · [runtime-readers.js](../../src/data/runtime-readers.js), [current-observations.js](../../src/ui/knowledge/current-observations.js) | 10 · `ai-intelligence`, `crash-replay-check` |
| [history-rows.js](../../src/domain/market/indices/history-rows.js) | `HISTORY_SCHEMA_V2`, `HISTORY_DICTIONARY_KEYS`, `readHistoryRows`, `compactHistoryRows` | 1 · [boot-sequence.js](../../src/app/boot-sequence.js) | 8 · `artifact-semantics`, `data-lineage` |
| [index-earnings.js](../../src/domain/market/indices/index-earnings.js) | `INDEX_EARNINGS_MIN_WEIGHT_PCT`, `SECTOR_MIN_MEMBERS`, `REVISION_TILT`, `revisionTiltOf`, `buildIndexEarnings` | 5 · [cross-asset-breaks.js](../../src/domain/macro/cross-asset-breaks.js), [sector-evidence.js](../../src/domain/themes/sector-evidence.js) | 4 · `ai-intelligence`, `data-pipeline` |
| [index-levels.js](../../src/domain/market/indices/index-levels.js) | `LEVEL_FIELDS`, `sessionCloses`, `indexLevel`, `indexLevels`, `levelValue` 외 1 | 5 · [index-read.js](../../src/domain/technical/index-read.js), [market-charts.js](../../src/domain/technical/market-charts.js) | 3 · `data-pipeline`, `domain-parity` |
| [long-run.js](../../src/domain/market/indices/long-run.js) | `INDEX_LONGRUN_SCHEMA`, `LONGRUN_DEFINITION`, `normalizeCloses`, `drawdownEpisodes`, `drawdownState` 외 6 | 3 · [day-account.js](../../src/domain/briefing/day-account.js), [market-story.js](../../src/ui/components/market-story.js) | 2 · `data-pipeline`, `market-story` |
| [moving-average.js](../../src/domain/market/indices/moving-average.js) | `spxMovingAveragesFromHistory` | 2 · [bootstrap.js](../../src/app/bootstrap.js), [runtime-readers.js](../../src/data/runtime-readers.js) | 2 · `esm-core`, `lookahead-check` |
| [sector-map.js](../../src/domain/market/indices/sector-map.js) | `SECTOR_MAP_VERSION`, `SECTOR_MAP_PERIODS`, `issuerKey`, `shadeOf`, `squarify` 외 2 | 1 · [sector-map.js](../../src/ui/components/sector-map.js) | 1 · `esm-core` |
| [inputs.js](../../src/domain/market/interpretation/inputs.js) | `regimeMarketInput`, `indexEarningsInput`, `interpretationInput` | 2 · [interpretation.js](../../src/data/selectors/interpretation.js), [market-inputs.js](../../src/data/selectors/market-inputs.js) | 4 · `ai-intelligence`, `data-pipeline` |
| [market-interpretation.js](../../src/domain/market/interpretation/market-interpretation.js) | `INTERPRETATION_VERSION`, `INTERPRETATION_STAGES`, `typedScreenerRows`, `outlookSectors`, `LAZY_INTERPRETATION_STAGES` 외 2 | 1 · [interpretation.js](../../src/data/selectors/interpretation.js) | 4 · `ai-intelligence`, `data-pipeline` |
| [leads.js](../../src/domain/market/investigation/leads.js) | `moveLine`, `moveLeads`, `stateLeads`, `nextStateRecord`, `selectLeads` | — | — |
| [korea-participation.js](../../src/domain/market/korea/korea-participation.js) | `koreanThemeGroups`, `SPREAD_SHARE`, `BIG_MOVE_SHARE`, `buildKoreaParticipation`, `koreaParticipationContext` | 5 · [market-content.js](../../src/ai/context/market-content.js), [primary-theme.js](../../src/domain/entity/primary-theme.js) | 1 · `esm-core` |
| [korea-policy.js](../../src/domain/market/korea/korea-policy.js) | `koreaExportText`, `koreaPolicyCard` | 1 · [market-regime.js](../../src/ui/components/market-regime.js) | 1 · `esm-core` |
| [korea-session-link.js](../../src/domain/market/korea/korea-session-link.js) | `KOREA_BIG_MOVE_PCT`, `koreaBigMoveSaid`, `koreaSessionLink` | 3 · [market-story.js](../../src/ui/components/market-story.js), [themes.js](../../src/ui/pages/themes.js) | 3 · `data-pipeline`, `esm-core` |
| [kr-index-record.js](../../src/domain/market/korea/kr-index-record.js) | `KR_MONTH_SESSIONS`, `krIndexMoveRecord`, `krIndexMoveText`, `krSeparateCheckTone` | 2 · [home-regime.js](../../src/ui/components/home-regime.js), [regime-scenarios.js](../../src/domain/market/regime/regime-scenarios.js) | 1 · `esm-core` |
| [kr-investor-flows.js](../../src/domain/market/korea/kr-investor-flows.js) | `KR_INVESTOR_FLOWS_SCHEMA`, `KR_FLOW_TREND_SESSIONS`, `buildKrInvestorFlowView`, `formatEok` | 2 · [kr-investor-flows.js](../../src/data/kr-investor-flows.js), [korea-participation.js](../../src/ui/components/korea-participation.js) | 1 · `data-pipeline` |
| [cross-readings.js](../../src/domain/market/regime/cross-readings.js) | `EQUAL_WEIGHT_WORDS`, `TREND_BREADTH_WORDS`, `VOL_SENTIMENT_WORDS`, `crossReadings` | 1 · [market-regime.js](../../src/ui/components/market-regime.js) | 1 · `esm-core` |
| [depth-readouts.js](../../src/domain/market/regime/depth-readouts.js) | `DEPTH_RULES`, `breadthThrust`, `creditEquityDivergence`, `stockBondCorrelation`, `correlationFlatBand` 외 7 | 2 · [macro-board.js](../../src/ui/components/macro-board.js), [cross-readings.js](../../src/domain/market/regime/cross-readings.js) | 1 · `esm-core` |
| [leadership-verdict.js](../../src/domain/market/regime/leadership-verdict.js) | `sessionMove`, `LEADERSHIP_STATE_LABELS`, `buildLeadershipVerdict` | 2 · [market-read.js](../../src/domain/briefing/market-read.js), [market-flow.js](../../src/domain/market/regime/market-flow.js) | 6 · `crash-replay-check`, `data-pipeline` |
| [market-flow.js](../../src/domain/market/regime/market-flow.js) | `AI_CAPEX_CHAIN_THEMES`, `AI_CAPEX_CHAIN_GROUPS`, `MARKET_FLOW_KINDS`, `buildMarketFlow`, `buildThemeFlow` | 2 · [market-interpretation.js](../../src/domain/market/interpretation/market-interpretation.js), [sectors.js](../../src/ui/pages/themes/sectors.js) | 2 · `data-pipeline`, `esm-core` |
| [market-lean.js](../../src/domain/market/regime/market-lean.js) | `MARKET_LEAN_VERSION`, `LEAN_RULES`, `LEAN_LABELS`, `leanValidation`, `countRiskNote` 외 6 | 1 · [session-lean.js](../../src/ui/components/session-lean.js) | 2 · `esm-core`, `market-lean-validation` |
| [rally-attempt.js](../../src/domain/market/regime/rally-attempt.js) | `RALLY_PHASE`, `RALLY_COUNT_MODEL`, `RALLY_COUNT_RULE`, `rallyAttemptSeries`, `RALLY_INDEX_LABEL` 외 3 | 5 · [market-tools.js](../../src/ai/tools/market-tools.js), [market-charts.js](../../src/domain/technical/market-charts.js) | 4 · `ai-intelligence`, `domain-parity` |
| [rally-base-rates.js](../../src/domain/market/regime/rally-base-rates.js) | `RALLY_STAGE_BASE_RATES`, `rallyStageBaseRates`, `rallyBaseRateFactLines` | 2 · [market-tools.js](../../src/ai/tools/market-tools.js), [distribution-strip.js](../../src/ui/components/distribution-strip.js) | 2 · `ai-intelligence`, `esm-core` |
| [rally-stages.js](../../src/domain/market/regime/rally-stages.js) | `RALLY_STAGE_RULES`, `RALLY_STAGE_WORDS`, `RALLY_STAGE_NAMES`, `volatilityRatios`, `monthEndCloses` 외 2 | 4 · [market-content.js](../../src/ai/context/market-content.js), [record-fact-lines.js](../../src/ai/context/record-fact-lines.js) | 2 · `ai-intelligence`, `esm-core` |
| [regime-radar.js](../../src/domain/market/regime/regime-radar.js) | `RADAR_AXES`, `buildRegimeRadar`, `defensiveYieldDrop` | 1 · [regime-radar.js](../../src/ui/components/regime-radar.js) | 3 · `architecture`, `esm-core` |
| [regime-scenarios.js](../../src/domain/market/regime/regime-scenarios.js) | `buildRegimeAxisHistory`, `TRANSITION_TITLE`, `ROTATION_TITLE`, `PARTICIPATION_WIDEN_PP`, `participationShift` 외 5 | 6 · [market-content.js](../../src/ai/context/market-content.js), [daily-loop.js](../../src/ui/components/daily-loop.js) | 3 · `data-pipeline`, `esm-core` |
| [scenario-lead.js](../../src/domain/market/regime/scenario-lead.js) | `SCENARIO_ORDER_LABEL`, `orderedScenarios`, `scenarioLead` | 11 · [event-guide.js](../../src/domain/briefing/event-guide.js), [stock-lens.js](../../src/domain/fundamental/stock-lens.js) | 5 · `ai-intelligence`, `data-pipeline` |
| [scenario-outlook.js](../../src/domain/market/regime/scenario-outlook.js) | `SCENARIO_OUTLOOK_VERSION`, `sectorRecentCheck`, `leaderFading`, `rrgBorder`, `fitLabel` 외 3 | 3 · [market-content.js](../../src/ai/context/market-content.js), [sector-moves.js](../../src/ui/components/sector-moves.js) | 3 · `data-pipeline`, `esm-core` |
| [composite-fear-greed.js](../../src/domain/market/sentiment/composite-fear-greed.js) | `COMPOSITE_FEAR_GREED_VERSION`, `shortRankSample`, `compositeSpread`, `computeCompositeFearGreed` | 2 · [market-read.js](../../src/domain/briefing/market-read.js), [sentiment-model.js](../../src/domain/market/sentiment/sentiment-model.js) | 6 · `crash-replay-check`, `data-pipeline` |
| [market-temperature.js](../../src/domain/market/sentiment/market-temperature.js) | `MARKET_TEMPERATURE_SCHEMA`, `TEMPERATURE_MARKETS`, `TEMPERATURE_COMPONENTS`, `TEMPERATURE_PATHS`, `TEMPERATURE_RULES` 외 4 | 1 · [market-temperature.js](../../src/ui/components/market-temperature.js) | 2 · `crash-replay-check`, `esm-core` |
| [metrics.js](../../src/domain/market/sentiment/metrics.js) | `fearGreedBand`, `vixTermStructure`, `deriveSentimentSummary` | 8 · [market-read.js](../../src/domain/briefing/market-read.js), [sentiment.js](../../src/state/selectors/sentiment.js) | 9 · `architecture`, `crash-replay-check` |
| [narrative.js](../../src/domain/market/sentiment/narrative.js) | `VIX_BANDS`, `vixBandRow`, `vixBand` | 5 · [briefing-report.js](../../src/domain/briefing/briefing-report.js), [volatility.js](../../src/domain/macro/volatility.js) | 8 · `crash-replay-check`, `data-pipeline` |
| [sentiment-model.js](../../src/domain/market/sentiment/sentiment-model.js) | `AAII_AVERAGE`, `fearGreedBand`, `fearGreedEdges`, `fearGreedDistance`, `termRatioDistance` 외 5 | 1 · [sentiment-board.js](../../src/ui/components/sentiment-board.js) | 2 · `domain-parity`, `esm-core` |
| [volatility-state.js](../../src/domain/market/sentiment/volatility-state.js) | `VOLATILITY_STATE_RULES`, `TERM_WORDS`, `RANGE_WORDS`, `RETEST_WORDS`, `termStateOf` 외 2 | 7 · [market-read.js](../../src/domain/briefing/market-read.js), [volatility.js](../../src/domain/macro/volatility.js) | 7 · `crash-replay-check`, `data-pipeline` |
| [close-series.js](../../src/domain/market/session/close-series.js) | `closeSessionMarket`, `isCloseSessionDate`, `buildCloseSeries`, `closeBasis`, `alignInput` 외 7 | 58 · [settled-daily-bars.js](../../src/data/settled-daily-bars.js), [investigation-context.js](../../src/ai/context/investigation-context.js) | 14 · `ai-intelligence`, `artifact-semantics` |
| [history-session.js](../../src/domain/market/session/history-session.js) | `isHistorySessionDay`, `previousHistorySession`, `inferPreviousCloseSession`, `historyFieldSessionDate`, `dailyBarSessionDate` 외 6 | 4 · [runtime-readers.js](../../src/data/runtime-readers.js), [regime-scenarios.js](../../src/domain/market/regime/regime-scenarios.js) | 11 · `ai-intelligence`, `crash-replay-check` |
| [market-calendar.js](../../src/domain/market/session/market-calendar.js) | `MARKET_TIME_VERSION`, `US_REGULAR_CALENDAR_2025`, `US_REGULAR_CALENDAR_2026`, `US_REGULAR_CALENDAR_2027`, `KRX_REGULAR_CALENDAR_2025` 외 20 | 60 · [bootstrap.js](../../src/app/bootstrap.js), [market-session-globals.js](../../src/app/market-session-globals.js) | 28 · `ai-budget-scope`, `ai-chat-reliability` |
| [market-windows.js](../../src/domain/market/session/market-windows.js) | `MARKET_WINDOWS`, `WINDOW_LABELS`, `windowLabel`, `seriesChange`, `closeChange` | 16 · [close-basis-evidence.js](../../src/ai/context/close-basis-evidence.js), [stock-lens.js](../../src/data/selectors/stock-lens.js) | 4 · `ai-intelligence`, `domain-parity` |
| [move-size.js](../../src/domain/market/session/move-size.js) | `sessionStep`, `sessionStepSd`, `materialityRank`, `moveGrade`, `spanStepSd` 외 6 | 8 · [briefing-report.js](../../src/domain/briefing/briefing-report.js), [market-read.js](../../src/domain/briefing/market-read.js) | 3 · `data-pipeline`, `esm-core` |
| [page-close.js](../../src/domain/market/session/page-close.js) | `pageCloseDate`, `isPageClose`, `otherCloseLabel` | 13 · [breadth-board.js](../../src/ui/components/breadth-board.js), [home-regime.js](../../src/ui/components/home-regime.js) | 2 · `esm-core`, `market-story` |
| [quote-basis.js](../../src/domain/market/session/quote-basis.js) | `KR_INDEX_HISTORY_FIELD`, `US_INDEX_HISTORY_FIELD`, `marketDay`, `krHistoryBasis`, `krIndexCloseRead` 외 4 | 1 · [quote-basis.js](../../src/data/quote-basis.js) | 1 · `esm-core` |
| [quote-currentness.js](../../src/domain/market/session/quote-currentness.js) | `US_CORE_SYMBOLS`, `describeQuoteCurrentness` | 1 · [compatibility-globals.js](../../src/app/compatibility-globals.js) | 1 · `esm-core` |
| [quote-presentation.js](../../src/domain/market/session/quote-presentation.js) | `deriveQuotePresentation`, `quoteDisplayKind` | 3 · [daily-diff.js](../../src/domain/briefing/daily-diff.js), [daily-loop.js](../../src/ui/components/daily-loop.js) | — |
| [session-bridge.js](../../src/domain/market/session/session-bridge.js) | `SESSION_BRIDGE_VERSION`, `BRIDGE_RULES`, `marketClock`, `koreaLinks`, `buildSessionBridge` 외 1 | 3 · [briefing-report.js](../../src/ui/components/briefing-report.js), [session-lean.js](../../src/ui/components/session-lean.js) | 2 · `esm-core`, `market-lean-validation` |
| [session-notice.js](../../src/domain/market/session/session-notice.js) | `sessionNotices`, `sessionNoticeText` | 2 · [briefing-report.js](../../src/ui/components/briefing-report.js), [home-regime.js](../../src/ui/components/home-regime.js) | 1 · `data-pipeline` |
| [session-phase.js](../../src/domain/market/session/session-phase.js) | `usSessionPhase`, `krxSessionPhase` | 3 · [market-session-globals.js](../../src/app/market-session-globals.js), [market-session.js](../../src/ai/time/market-session.js) | 3 · `ai-evidence`, `ai-intelligence` |
| [session-stats.js](../../src/domain/market/session/session-stats.js) | `seriesStats`, `bp`, `recordEnterLine` | 4 · [close-basis-evidence.js](../../src/ai/context/close-basis-evidence.js), [market-read.js](../../src/domain/briefing/market-read.js) | 9 · `ai-intelligence`, `crash-replay-check` |
| [session-time.js](../../src/domain/market/session/session-time.js) | `MARKET_TIME_ZONE`, `INTL_LISTING_TIME_ZONE`, `marketOfSymbol`, `listingMarketOfSymbol`, `usThenKorea` 외 5 | 12 · [screener.js](../../src/data/contracts/screener.js), [day-account.js](../../src/domain/briefing/day-account.js) | 11 · `ai-intelligence`, `candidate-archive` |
| [year-high.js](../../src/domain/market/session/year-high.js) | `closeYearRange`, `fromCloseYearHigh` | 5 · [macro-chapters.js](../../src/domain/macro/macro-chapters.js), [price-factors.js](../../src/domain/screener/price-factors.js) | 9 · `ai-intelligence`, `crash-replay-check` |
| [close-basis.js](../../src/domain/market/signal/close-basis.js) | `CLOSE_BASIS_QUOTE_KEYS`, `CLOSE_BASIS_DAILY_KEYS`, `resolveCloseBasis`, `evaluateCloseBasisInput`, `describeCloseBasis` 외 1 | 1 · [runtime-readers.js](../../src/data/runtime-readers.js) | 1 · `esm-core` |
| [mode.js](../../src/domain/market/signal/mode.js) | `SIGNAL_SCORE_MODES`, `DEFAULT_SIGNAL_SCORE_MODE`, `SIGNAL_SCORE_MODE_STORAGE_KEY`, `normalizeSignalScoreMode`, `describeSignalScoreMode` 외 1 | 3 · [bootstrap.js](../../src/app/bootstrap.js), [runtime-readers.js](../../src/data/runtime-readers.js) | 1 · `esm-core` |
| [page-decision.js](../../src/domain/market/signal/page-decision.js) | `finalizePageDecision` | 1 · [bootstrap.js](../../src/app/bootstrap.js) | — |
| [recent-direction.js](../../src/domain/market/signal/recent-direction.js) | `RECENT_DIRECTION_RULE`, `recentDirection`, `directionKey`, `directionPredicate`, `directionFacts` | 1 · [market-read.js](../../src/domain/briefing/market-read.js) | 6 · `crash-replay-check`, `data-pipeline` |
| [stress-outcomes.js](../../src/domain/market/signal/stress-outcomes.js) | `STRESS_BANDS`, `STRESS_HORIZONS`, `stressBandOf`, `summarizeBandReturns`, `CLUSTER_GAP_SESSIONS` 외 4 | 3 · [stress-outcomes.js](../../src/ui/components/stress-outcomes.js), [market-lean.js](../../src/domain/market/regime/market-lean.js) | 4 · `ai-intelligence`, `esm-core` |
| [trading-score.js](../../src/domain/market/signal/trading-score.js) | `TRADING_SCORE_MODEL_VERSION`, `SIGNAL_DECISION_MODEL_VERSION`, `SIGNAL_PRESENTATION_MODEL_VERSION`, `deriveTradingScoreComponents`, `computeTradingScoreModel` 외 2 | 3 · [bootstrap.js](../../src/app/bootstrap.js), [runtime-readers.js](../../src/data/runtime-readers.js) | 5 · `artifact-semantics`, `crash-replay-check` |
| [vix-band-record.js](../../src/domain/market/signal/vix-band-record.js) | `vixBandRecord`, `vixBandLedeSaid`, `vixBandLedeMethod`, `vixBandRiskLine` | 4 · [record-fact-lines.js](../../src/ai/context/record-fact-lines.js), [market-tools.js](../../src/ai/tools/market-tools.js) | 4 · `ai-intelligence`, `esm-core` |
| [cross-market.js](../../src/domain/market/story/cross-market.js) | `policyPathOf`, `nextInflationRelease`, `crossMarketRows` | 4 · [macro-chapters.js](../../src/domain/macro/macro-chapters.js), [macro-board.js](../../src/ui/components/macro-board.js) | 3 · `data-pipeline`, `esm-core` |
| [earnings-read.js](../../src/domain/market/story/earnings-read.js) | `EARNINGS_LEAD_SECTOR`, `earningsReadOf` | 1 · [market-story.js](../../src/domain/market/story/market-story.js) | 3 · `data-pipeline`, `esm-core` |
| [fall-frame.js](../../src/domain/market/story/fall-frame.js) | `stageOf`, `fallFrame` | 2 · [stock-falls.js](../../src/domain/market/breadth/stock-falls.js), [market-story.js](../../src/domain/market/story/market-story.js) | 3 · `data-pipeline`, `esm-core` |
| [market-story.js](../../src/domain/market/story/market-story.js) | `STORY_SESSIONS`, `STORY_RULE`, `ratesLegsOffset`, `SCHEDULED_EVENTS`, `dayLabel` 외 11 | 7 · [chat-globals.js](../../src/app/chat-globals.js), [opening-context.js](../../src/ai/context/opening-context.js) | 12 · `ai-chat-reliability`, `ai-evidence` |
| [market-timeline.js](../../src/domain/market/story/market-timeline.js) | `kstClock`, `latestSlotEnd`, `formatSlotMove`, `buildMarketTimelineView` | 1 · [market-timeline.js](../../src/ui/components/market-timeline.js) | 1 · `data-pipeline` |
| [page-flow.js](../../src/domain/market/story/page-flow.js) | `regimeFlow`, `briefingFlow`, `rotationLeaders`, `SECTOR_ETF_SCREENER_SECTOR`, `rotationFlow` 외 3 | 6 · [briefing-read.js](../../src/ui/components/briefing-read.js), [market-regime.js](../../src/ui/components/market-regime.js) | 1 · `esm-core` |
| [rebound-quality.js](../../src/domain/market/story/rebound-quality.js) | `reboundQualityOf`, `reboundCheckLines` | 1 · [market-story.js](../../src/domain/market/story/market-story.js) | 3 · `data-pipeline`, `esm-core` |
| [rebound-spread.js](../../src/domain/market/story/rebound-spread.js) | `KOREA_MEMORY`, `reboundSpreadOf` | 1 · [session-read.js](../../src/domain/market/story/session-read.js) | 3 · `data-pipeline`, `esm-core` |
| [rebound-track.js](../../src/domain/market/story/rebound-track.js) | `REBOUND_TRACK_WORDS`, `REBOUND_TRACK_INDEXES`, `retestSaid`, `reboundTrackOf` | 3 · [market-story.js](../../src/ui/components/market-story.js), [rebound-track.js](../../src/ui/components/rebound-track.js) | 3 · `data-pipeline`, `esm-core` |
| [rebound.js](../../src/domain/market/story/rebound.js) | `REBOUND_STANCE`, `episodeOf`, `reboundOf`, `reboundStanceSaid` | 1 · [market-story.js](../../src/domain/market/story/market-story.js) | 3 · `data-pipeline`, `esm-core` |
| [screen-story.js](../../src/domain/market/story/screen-story.js) | `SCREEN_STORY`, `SCREEN_FACE`, `HOME_LINES`, `screenFaceLine` | 1 · [story-tie.js](../../src/ui/components/story-tie.js) | 7 · `data-pipeline`, `esm-core` |
| [screen-tie.js](../../src/domain/market/story/screen-tie.js) | `SCREEN_TIE_IDS`, `sessionShapeOf`, `SCREEN_TIE_STATES`, `screenTieOf` | 1 · [story-tie.js](../../src/ui/components/story-tie.js) | 1 · `market-story` |
| [session-read.js](../../src/domain/market/story/session-read.js) | `sessionReadOf` | 1 · [market-story.js](../../src/domain/market/story/market-story.js) | 3 · `data-pipeline`, `esm-core` |

### masters

| 모듈 | 직접 export 선언 | 직접 소비자 | Node 호출 |
| --- | --- | --- | --- |
| [corporate-actions.js](../../src/domain/masters/corporate-actions.js) | `SPLIT_SHARE_RATIO`, `SPLIT_PRICE_RATIO`, `detectSplitSuspects`, `normalizeIssuerName`, `normalizeShareClass` 외 3 | 1 · [holdings-format.js](../../src/domain/masters/holdings-format.js) | 1 · `esm-core` |
| [filing-deadline.js](../../src/domain/masters/filing-deadline.js) | `thirteenFStale`, `thirteenFCurrentness` | 1 · [masters.js](../../src/ui/pages/masters.js) | — |
| [holdings-format.js](../../src/domain/masters/holdings-format.js) | — | 2 · [masters-views.js](../../src/ui/pages/masters-views.js), [masters.js](../../src/ui/pages/masters.js) | — |
| [style-frames.js](../../src/domain/masters/style-frames.js) | `STYLE_FRAMES`, `styleFrameOf`, `groupManagersByStyle` | 2 · [managers-view.js](../../src/ui/knowledge/managers-view.js), [masters.js](../../src/ui/pages/masters.js) | — |
| [value-scale.js](../../src/domain/masters/value-scale.js) | `detectValueScaleSuspects`, `valueScaleReviewsOf`, `withholdSuspectValues`, `managersUnderScaleReview`, `withholdManagerValues` 외 2 | 2 · [masters-views.js](../../src/ui/pages/masters-views.js), [masters.js](../../src/ui/pages/masters.js) | 1 · `esm-core` |

### narrative

| 모듈 | 직접 export 선언 | 직접 소비자 | Node 호출 |
| --- | --- | --- | --- |
| [lens-registry.js](../../src/domain/narrative/lens-registry.js) | `historyFieldLast`, `LENSES`, `LENS_BY_ID`, `PAGE_LENSES`, `pageLensReads` | 1 · [page-sources.js](../../src/ui/components/page-sources.js) | 1 · `esm-core` |
| [narrative-cards.js](../../src/domain/narrative/narrative-cards.js) | `branchSupport`, `lessonFrame`, `buildNarrativeCards` | 1 · [market-narratives.js](../../src/ui/components/market-narratives.js) | 1 · `esm-core` |
| [narratives.js](../../src/domain/narrative/narratives.js) | `NARRATIVE_WINDOW_HOURS`, `NARRATIVE_RECENT_HOURS`, `NARRATIVE_MAX_THEMES`, `NARRATIVE_TREND_MIN_MARKET_HOURS`, `NARRATIVE_NEWS_WEIGHT_CAP` 외 12 | 3 · [channel-signals.js](../../src/ai/context/channel-signals.js), [narrative-cards.js](../../src/domain/narrative/narrative-cards.js) | 4 · `data-pipeline`, `esm-core` |

### news

| 모듈 | 직접 export 선언 | 직접 소비자 | Node 호출 |
| --- | --- | --- | --- |
| [article-facts.js](../../src/domain/news/article-facts.js) | `ARTICLE_FACT_KINDS`, `articleFactReader` | 1 · [news.js](../../src/ui/pages/news.js) | 1 · `news-ranking` |
| [article-tickers.js](../../src/domain/news/article-tickers.js) | `articleSymbolAllowed`, `articleTickerText`, `articleTickers` | 2 · [compatibility-globals.js](../../src/app/compatibility-globals.js), [ticker-seed.js](../../src/domain/news/ticker-seed.js) | 2 · `esm-core`, `news-ticker-seed-model` |
| [channel-claims.js](../../src/domain/news/channel-claims.js) | `CHANNEL_KIND_LABELS`, `CHANNEL_CLAIM_MARK`, `channelRoleOf`, `channelClaimTag`, `isChannelClaimLine` 외 2 | 1 · [facts.js](../../src/domain/market/day/facts.js) | — |
| [channel-lines.js](../../src/domain/news/channel-lines.js) | `fmtNumber`, `fmtPrice`, `DIRECTION`, `RATING`, `VERDICT` 외 2 | 5 · [news-picks.js](../../src/domain/briefing/news-picks.js), [channel-claims.js](../../src/domain/news/channel-claims.js) | 1 · `esm-core` |
| [direction-words.js](../../src/domain/news/direction-words.js) | `UP_WORDS`, `DOWN_WORDS` | 4 · [day-account.js](../../src/domain/briefing/day-account.js), [news-picks.js](../../src/domain/briefing/news-picks.js) | — |
| [earnings-context.js](../../src/domain/news/earnings-context.js) | `earningsContextForHeadline` | 1 · [bootstrap.js](../../src/app/bootstrap.js) | 1 · `esm-core` |
| [feed-filter.js](../../src/domain/news/feed-filter.js) | `FEED_ENTITY_LIMIT`, `FEED_REGIONS`, `FEED_TOPICS`, `FEED_KEYWORDS`, `EMPTY_FEED_FILTER` 외 11 | 1 · [news.js](../../src/ui/pages/news.js) | 5 · `data-pipeline`, `esm-core` |
| [headline-form.js](../../src/domain/news/headline-form.js) | `isQuestionHeadline`, `isListicleHeadline`, `isExplainerHeadline` | 1 · [day-cause.js](../../src/domain/market/day/day-cause.js) | 4 · `data-pipeline`, `esm-core` |
| [keyword-match.js](../../src/domain/news/keyword-match.js) | `keywordHit`, `matchedKeywords`, `countKeywords`, `keywordMatcher` | 7 · [screener-query.js](../../src/ai/context/screener-query.js), [question-cues.js](../../src/ai/intent/question-cues.js) | 7 · `ai-intelligence`, `architecture` |
| [keyword-prefilter.js](../../src/domain/news/keyword-prefilter.js) | `textPairs`, `keywordMayMatch` | 1 · [selection.js](../../src/domain/news/selection.js) | — |
| [kr-close-note.js](../../src/domain/news/kr-close-note.js) | `krIndexCloseNote` | 1 · [news.js](../../src/ui/pages/news.js) | 1 · `esm-core` |
| [report-verification.js](../../src/domain/news/report-verification.js) | `reportVerification`, `reportIsUnconfirmed` | 4 · [narratives.js](../../src/domain/narrative/narratives.js), [selection.js](../../src/domain/news/selection.js) | 5 · `architecture`, `data-pipeline` |
| [scoring.js](../../src/domain/news/scoring.js) | `NEWS_SCORING_MODEL_VERSION`, `MIN_NEWS_ANALYSIS_SAMPLE`, `normalizeNewsSentimentHistory`, `classifyNewsTextStance`, `isNewsHeadlineOnly` 외 6 | 4 · [bootstrap.js](../../src/app/bootstrap.js), [news-selection-entry-points.js](../../src/app/news-selection-entry-points.js) | 2 · `domain-parity`, `esm-core` |
| [selection-keywords.js](../../src/domain/news/selection-keywords.js) | `MACRO_KW`, `TECH_KW`, `MED_KW`, `ANALYST_KW`, `NEWS_BLACKLIST_KW` 외 2 | 1 · [selection.js](../../src/domain/news/selection.js) | — |
| [selection.js](../../src/domain/news/selection.js) | `isBlacklistedNewsText`, `newsTextSentiment`, `isUnverifiedClaim`, `classifyTopic`, `calcNewsImpactVector` 외 14 | 2 · [news-selection-entry-points.js](../../src/app/news-selection-entry-points.js), [telegram-direct.js](../../src/data/providers/telegram-direct.js) | 3 · `architecture`, `esm-core` |
| [stories.js](../../src/domain/news/stories.js) | `isNewsRevision`, `isNewsRevisionRow`, `newsArticleKey`, `NEWS_INTRADAY_MAX`, `selectIntradayNews` 외 10 | 7 · [compatibility-globals.js](../../src/app/compatibility-globals.js), [news-picks.js](../../src/domain/briefing/news-picks.js) | 4 · `data-pipeline`, `esm-core` |
| [ticker-seed-model.js](../../src/domain/news/ticker-seed-model.js) | `NEWS_TICKER_SEED_MODEL` | 1 · [ticker-seed.js](../../src/domain/news/ticker-seed.js) | — |
| [ticker-seed.js](../../src/domain/news/ticker-seed.js) | `tickerSeedKey`, `newsTickerSeed`, `seededArticleTickers`, `seededNewsIssuers` | 1 · [compatibility-globals.js](../../src/app/compatibility-globals.js) | 2 · `esm-core`, `news-ticker-seed-model` |

### portfolio

| 모듈 | 직접 export 선언 | 직접 소비자 | Node 호출 |
| --- | --- | --- | --- |
| [asset-class.js](../../src/domain/portfolio/asset-class.js) | `ASSET_CLASS_MAP_VERSION`, `BOND_ETF_MAP`, `BOND_KIND_LABEL`, `assetClassOf`, `portfolioWeeklyStockBondCorrelation` 외 1 | 2 · [spread.js](../../src/domain/portfolio/spread.js), [portfolio-read.js](../../src/ui/components/portfolio-read.js) | 2 · `ai-intelligence`, `esm-core` |
| [attribution.js](../../src/domain/portfolio/attribution.js) | `fxReturnInto`, `buildAttribution` | 2 · [portfolio-read.js](../../src/domain/portfolio/portfolio-read.js), [portfolio-value-trend.js](../../src/ui/components/portfolio-value-trend.js) | 1 · `esm-core` |
| [backtest.js](../../src/domain/portfolio/backtest.js) | `buildPortfolioBacktestLab` | 1 · [compatibility-globals.js](../../src/app/compatibility-globals.js) | 1 · `esm-core` |
| [benchmark-trend.js](../../src/domain/portfolio/benchmark-trend.js) | `BENCHMARK_WINDOWS`, `BENCHMARK_MIN_COVERAGE`, `buildBenchmarkTrend` | 1 · [portfolio-value-trend.js](../../src/ui/components/portfolio-value-trend.js) | 1 · `esm-core` |
| [cash.js](../../src/domain/portfolio/cash.js) | `APP_FX_MAX_AGE_DAYS`, `appUsdKrwClose`, `viaAppClose`, `convertCashBalances` | 4 · [compatibility-globals.js](../../src/app/compatibility-globals.js), [surface.js](../../src/domain/portfolio/surface.js) | 1 · `esm-core` |
| [checks.js](../../src/domain/portfolio/checks.js) | `PORTFOLIO_CHECKS_MODEL_VERSION`, `SINGLE_CURRENCY_MAX`, `CHECK_STATE_WORD`, `checkLookups`, `checksHoldText` 외 1 | 2 · [portfolio-check-lines.js](../../src/ai/context/portfolio-check-lines.js), [portfolio.js](../../src/ui/pages/portfolio.js) | 1 · `esm-core` |
| [concentration-bands.js](../../src/domain/portfolio/concentration-bands.js) | `HOLDING_BAND_BASIS`, `SECTOR_BAND_NOTE`, `HOLDING_LINE_PCT`, `HOLDING_REFERENCE_PCT`, `SECTOR_LINE_PCT` 외 4 | 6 · [checks.js](../../src/domain/portfolio/checks.js), [exposure-panel.js](../../src/domain/portfolio/exposure-panel.js) | 1 · `esm-core` |
| [concentration.js](../../src/domain/portfolio/concentration.js) | `PORTFOLIO_CONCENTRATION_MODEL_VERSION`, `holdingTiersOver`, `concentrationPenaltyForWeight`, `deriveConcentrationRisk` | 3 · [bootstrap.js](../../src/app/bootstrap.js), [checks.js](../../src/domain/portfolio/checks.js) | 2 · `domain-parity`, `esm-core` |
| [exposure-panel.js](../../src/domain/portfolio/exposure-panel.js) | `baseValueRows`, `exposurePanelInput`, `deriveExposurePanel` | 3 · [portfolio-check-lines.js](../../src/ai/context/portfolio-check-lines.js), [portfolio-exposure.js](../../src/ui/components/portfolio-exposure.js) | 1 · `esm-core` |
| [fx.js](../../src/domain/portfolio/fx.js) | `FX_LEG_MAX_AGE_MS`, `holdingListingKey`, `withListingTickers`, `listingCurrency`, `listingRegion` 외 6 | 20 · [compatibility-globals.js](../../src/app/compatibility-globals.js), [portfolio-screen-bridges.js](../../src/app/portfolio-screen-bridges.js) | 2 · `ai-intelligence`, `esm-core` |
| [holding-merge.js](../../src/domain/portfolio/holding-merge.js) | `holdingMergeBlocker`, `mergeHoldingPair`, `mergeDuplicatePositions` | 2 · [portfolio-screen-bridges.js](../../src/app/portfolio-screen-bridges.js), [portfolio-duplicate-holding.js](../../src/ui/panels/portfolio-duplicate-holding.js) | — |
| [holding-moves.js](../../src/domain/portfolio/holding-moves.js) | `holdingMoveFacts` | 1 · [portfolio.js](../../src/ui/pages/portfolio.js) | — |
| [holding-state.js](../../src/domain/portfolio/holding-state.js) | `TREND_LABEL`, `TREND_BREAK_STATES`, `holdingTrendState`, `THESIS_BASIS`, `THESIS_STATES` 외 5 | 2 · [portfolio-read.js](../../src/domain/portfolio/portfolio-read.js), [portfolio-checklist.js](../../src/ui/components/portfolio-checklist.js) | 1 · `esm-core` |
| [kr-stress.js](../../src/domain/portfolio/kr-stress.js) | `STRESS_MIN_CASES`, `worstSessionMove`, `krIndexStressRows` | 1 · [portfolio-stress.js](../../src/ui/panels/portfolio-stress.js) | 1 · `esm-core` |
| [look-through.js](../../src/domain/portfolio/look-through.js) | `SP500_TRACKERS`, `lookThrough`, `lookThroughSentence` | 3 · [portfolio-check-lines.js](../../src/ai/context/portfolio-check-lines.js), [spread.js](../../src/domain/portfolio/spread.js) | 1 · `esm-core` |
| [portfolio-read.js](../../src/domain/portfolio/portfolio-read.js) | `portfolioSectorLabel`, `KR_BOOK_SHARE_PCT`, `leaderStanding`, `buildPortfolioRead`, `portfolioRowsForAI` | 2 · [portfolio-read.js](../../src/ui/components/portfolio-read.js), [portfolio.js](../../src/ui/pages/portfolio.js) | 1 · `esm-core` |
| [return-stats.js](../../src/domain/portfolio/return-stats.js) | — | 3 · [technical-engine-globals.js](../../src/app/technical-engine-globals.js), [backtest.js](../../src/domain/portfolio/backtest.js) | 1 · `esm-core` |
| [risk-readout.js](../../src/domain/portfolio/risk-readout.js) | `MIXED_MARKET_SESSIONS`, `MIXED_MARKET_MIN_PAIRS`, `blockReturns`, `riskContributions`, `buildRiskReadout` | 1 · [portfolio-risk-metrics.js](../../src/ui/components/portfolio-risk-metrics.js) | 1 · `esm-core` |
| [risk.js](../../src/domain/portfolio/risk.js) | `createCompositionSnapshot`, `deriveRiskEstimate`, `assessAccountPerformance` | 2 · [portfolio-screen-bridges.js](../../src/app/portfolio-screen-bridges.js), [portfolio-risk-input.js](../../src/ui/panels/portfolio-risk-input.js) | 1 · `esm-core` |
| [spread.js](../../src/domain/portfolio/spread.js) | `portfolioSpread`, `criterionStateWord` | 3 · [portfolio-check-lines.js](../../src/ai/context/portfolio-check-lines.js), [portfolio-checklist.js](../../src/ui/components/portfolio-checklist.js) | 1 · `esm-core` |
| [stress-sensitivity.js](../../src/domain/portfolio/stress-sensitivity.js) | `STRESS_MIN_WEEKS`, `bookWeights`, `regressOne`, `estimateBookSensitivities`, `scenarioImpact` 외 1 | 4 · [asset-class.js](../../src/domain/portfolio/asset-class.js), [spread.js](../../src/domain/portfolio/spread.js) | 1 · `esm-core` |
| [surface.js](../../src/domain/portfolio/surface.js) | `PORTFOLIO_SURFACE_MODEL_VERSION`, `PORTFOLIO_READ_STATES`, `derivePortfolioSurface` | 1 · [portfolio.js](../../src/ui/pages/portfolio.js) | 1 · `esm-core` |
| [trade-journal.js](../../src/domain/portfolio/trade-journal.js) | `TRADE_JOURNAL_VERSION`, `TRADE_REASONS`, `TRADE_MOODS`, `MIN_SAMPLE`, `TRADE_NOTE_MAX` 외 8 | 6 · [portfolio-backup.js](../../src/data/portfolio-backup.js), [portfolio-ledger.js](../../src/data/portfolio-ledger.js) | 1 · `esm-core` |

### research

| 모듈 | 직접 export 선언 | 직접 소비자 | Node 호출 |
| --- | --- | --- | --- |
| [corpus-loader.js](../../src/domain/research/corpus-loader.js) | `loadResearchCorpus` | 1 · [bootstrap.js](../../src/app/bootstrap.js) | — |
| [nathan-framework-ids.js](../../src/domain/research/nathan-framework-ids.js) | `NATHAN_PREVIOUS_THREADS_FRAMEWORK_IDS`, `nathanConceptId`, `NATHAN_ANALYSIS_PROTOCOL` | 5 · [bootstrap.js](../../src/app/bootstrap.js), [screener.js](../../src/data/orchestrators/screener.js) | 4 · `ai-evidence`, `ai-intelligence` |
| [nathan-frameworks.js](../../src/domain/research/nathan-frameworks.js) | `NATHAN_PREVIOUS_THREADS_IDENTITY`, `NATHAN_FRAMEWORK_SOURCE_TITLES`, `NATHAN_PREVIOUS_THREADS_FRAMEWORKS` | 2 · [nathan-framework-pack.js](../../src/domain/knowledge/nathan-framework-pack.js), [nathan-previous-threads.js](../../src/domain/research/nathan-previous-threads.js) | 4 · `ai-evidence`, `ai-intelligence` |
| [nathan-previous-threads.js](../../src/domain/research/nathan-previous-threads.js) | `NATHAN_PREVIOUS_THREADS_REFERENCE` | 1 · [supplied-materials.js](../../src/domain/research/supplied-materials.js) | 2 · `data-pipeline`, `esm-core` |
| [packet-20261011.js](../../src/domain/research/packet-20261011.js) | `PACKET_20261011_SOURCES`, `PACKET_20261011_FRAMES`, `PACKET_20261011_LESSONS`, `PACKET_20261011_CLAIMS` | 2 · [learning-core.js](../../src/domain/knowledge/learning-core.js), [supplied-materials.js](../../src/domain/research/supplied-materials.js) | 4 · `data-pipeline`, `esm-core` |
| [packet-20261014.js](../../src/domain/research/packet-20261014.js) | `PACKET_20261014_SOURCES`, `PACKET_20261014_IMAGES`, `PACKET_20261014_FRAMES`, `PACKET_20261014_LESSONS`, `PACKET_20261014_CLAIMS` | 2 · [learning-core.js](../../src/domain/knowledge/learning-core.js), [supplied-materials.js](../../src/domain/research/supplied-materials.js) | 4 · `data-pipeline`, `esm-core` |
| [packet-20261015.js](../../src/domain/research/packet-20261015.js) | `PACKET_20261015_SOURCES`, `PACKET_20261015_FRAMES`, `PACKET_20261015_LESSONS`, `PACKET_20261015_CLAIMS` | 2 · [learning-core.js](../../src/domain/knowledge/learning-core.js), [supplied-materials.js](../../src/domain/research/supplied-materials.js) | 4 · `data-pipeline`, `esm-core` |
| [packet-20261016-x-bookmarks.js](../../src/domain/research/packet-20261016-x-bookmarks.js) | `PACKET_20261016_AUDIT`, `PACKET_20261016_SOURCES`, `PACKET_20261016_FRAMES`, `PACKET_20261016_LESSONS`, `PACKET_20261016_CLAIMS` | 2 · [learning-core.js](../../src/domain/knowledge/learning-core.js), [supplied-materials.js](../../src/domain/research/supplied-materials.js) | 4 · `data-pipeline`, `esm-core` |
| [packet-20261018-x-bookmarks.js](../../src/domain/research/packet-20261018-x-bookmarks.js) | `PACKET_20261018_AUDIT`, `PACKET_20261018_SOURCES`, `PACKET_20261018_FRAMES`, `PACKET_20261018_LESSONS`, `PACKET_20261018_CLAIMS` | 2 · [learning-core.js](../../src/domain/knowledge/learning-core.js), [supplied-materials.js](../../src/domain/research/supplied-materials.js) | 4 · `data-pipeline`, `esm-core` |
| [packet-20261028-x-bookmarks.js](../../src/domain/research/packet-20261028-x-bookmarks.js) | `PACKET_20261028_AUDIT`, `PACKET_20261028_SOURCES`, `PACKET_20261028_FRAMES`, `PACKET_20261028_LESSONS`, `PACKET_20261028_CLAIMS` | 2 · [learning-core.js](../../src/domain/knowledge/learning-core.js), [supplied-materials.js](../../src/domain/research/supplied-materials.js) | 4 · `data-pipeline`, `esm-core` |
| [packet-20261030-x-bookmarks.js](../../src/domain/research/packet-20261030-x-bookmarks.js) | `PACKET_20261030_AUDIT`, `PACKET_20261030_SOURCES`, `PACKET_20261030_FRAMES`, `PACKET_20261030_LESSONS`, `PACKET_20261030_CLAIMS` | 2 · [learning-core.js](../../src/domain/knowledge/learning-core.js), [supplied-materials.js](../../src/domain/research/supplied-materials.js) | 4 · `data-pipeline`, `esm-core` |
| [packet-20261101-x-bookmarks.js](../../src/domain/research/packet-20261101-x-bookmarks.js) | `PACKET_20261101_AUDIT`, `PACKET_20261101_SOURCES`, `PACKET_20261101_FRAMES`, `PACKET_20261101_LESSONS`, `PACKET_20261101_CLAIMS` | 2 · [learning-core.js](../../src/domain/knowledge/learning-core.js), [supplied-materials.js](../../src/domain/research/supplied-materials.js) | 4 · `data-pipeline`, `esm-core` |
| [packet-20261102-x-bookmarks.js](../../src/domain/research/packet-20261102-x-bookmarks.js) | `PACKET_20261102_AUDIT`, `PACKET_20261102_SOURCES`, `PACKET_20261102_FRAMES`, `PACKET_20261102_LESSONS`, `PACKET_20261102_CLAIMS` | 2 · [learning-core.js](../../src/domain/knowledge/learning-core.js), [supplied-materials.js](../../src/domain/research/supplied-materials.js) | 4 · `data-pipeline`, `esm-core` |
| [packet-20261104-x-bookmarks.js](../../src/domain/research/packet-20261104-x-bookmarks.js) | `PACKET_20261104_AUDIT`, `PACKET_20261104_SOURCES`, `PACKET_20261104_FRAMES`, `PACKET_20261104_LESSONS`, `PACKET_20261104_CLAIMS` | 2 · [learning-core.js](../../src/domain/knowledge/learning-core.js), [supplied-materials.js](../../src/domain/research/supplied-materials.js) | 4 · `data-pipeline`, `esm-core` |
| [packet-20261108-x-bookmarks.js](../../src/domain/research/packet-20261108-x-bookmarks.js) | `PACKET_20261108_AUDIT`, `PACKET_20261108_SOURCES`, `PACKET_20261108_FRAMES`, `PACKET_20261108_LESSONS`, `PACKET_20261108_CLAIMS` | 2 · [learning-core.js](../../src/domain/knowledge/learning-core.js), [supplied-materials.js](../../src/domain/research/supplied-materials.js) | 4 · `data-pipeline`, `esm-core` |
| [reference-index.js](../../src/domain/research/reference-index.js) | `SUPPLIED_MATERIALS_META`, `SUPPLIED_MATERIAL_CLAIM_IDS` | 4 · [bootstrap.js](../../src/app/bootstrap.js), [screener.js](../../src/data/orchestrators/screener.js) | 9 · `ai-chat-reliability`, `ai-evidence` |
| [reference.js](../../src/domain/research/reference.js) | `RESEARCH_REFERENCE_SCHEMA`, `RESEARCH_GROUP_IDS`, `RESEARCH_KINDS`, `RESEARCH_STALE_DAYS`, `RESEARCH_DROP_DAYS` 외 6 | 2 · [research-reference.js](../../src/data/research-reference.js), [ai-funding-chain.js](../../src/domain/themes/ai-funding-chain.js) | 3 · `ai-intelligence`, `data-pipeline` |
| [supplied-materials.js](../../src/domain/research/supplied-materials.js) | `SUPPLIED_MATERIALS_REFERENCE`, `SUPPLIED_MATERIAL_CLAIM_IDS`, `getSuppliedMaterialClaims` | 1 · [corpus-loader.js](../../src/domain/research/corpus-loader.js) | 2 · `data-pipeline`, `esm-core` |
| [words.js](../../src/domain/research/words.js) | `RESEARCH_WORDS` | 4 · [reference.js](../../src/domain/research/reference.js), [ai-funding-chain.js](../../src/domain/themes/ai-funding-chain.js) | — |

### rules

| 모듈 | 직접 export 선언 | 직접 소비자 | Node 호출 |
| --- | --- | --- | --- |
| [thresholds.js](../../src/domain/rules/thresholds.js) | `RULES` | 87 · [portfolio-check-lines.js](../../src/ai/context/portfolio-check-lines.js), [credit-reading.js](../../src/domain/briefing/credit-reading.js) | — |

### scenarios

| 모듈 | 직접 export 선언 | 직접 소비자 | Node 호출 |
| --- | --- | --- | --- |
| [analogs.js](../../src/domain/scenarios/analogs.js) | `BRANCH_ANALOGS`, `analogScan`, `analogOutcome`, `baseRate`, `summarise` 외 14 | 13 · [market-tools.js](../../src/ai/tools/market-tools.js), [lessons.js](../../src/domain/guide/lessons.js) | 6 · `ai-intelligence`, `data-pipeline` |
| [correction-base-rates.js](../../src/domain/scenarios/correction-base-rates.js) | `CORRECTION_RULE`, `correctionEpisodes`, `correctionBaseRates`, `depthReached`, `correctionReading` | 2 · [market-tools.js](../../src/ai/tools/market-tools.js), [correction-base-rate.js](../../src/ui/components/correction-base-rate.js) | 1 · `esm-core` |
| [decision-frame.js](../../src/domain/scenarios/decision-frame.js) | `DECISION_FRAME_VERSION`, `GROUND_NOTES`, `buildDecisionFrame`, `branchDecisionFrame`, `themeDecisionFrame` 외 2 | 6 · [market-content.js](../../src/ai/context/market-content.js), [market-tools.js](../../src/ai/tools/market-tools.js) | 1 · `data-pipeline` |
| [exposures.js](../../src/domain/scenarios/exposures.js) | `EXPOSURE_TAGS`, `US_THEME_PROFILES`, `KR_THEME_PROFILES`, `themeProfile`, `windFor` 외 4 | 11 · [stock-lens.js](../../src/data/selectors/stock-lens.js), [event-guide.js](../../src/domain/briefing/event-guide.js) | 15 · `ai-chat-reliability`, `ai-evidence` |
| [macro-crossroads.js](../../src/domain/scenarios/macro-crossroads.js) | `MACRO_CROSSROADS_VERSION`, `eventWhenText`, `CHOICES`, `COUNT_WORDS`, `fomcDecisionDate` 외 15 | 15 · [market-content.js](../../src/ai/context/market-content.js), [stock-lens.js](../../src/domain/fundamental/stock-lens.js) | 15 · `ai-chat-reliability`, `ai-evidence` |
| [outcome-fingerprints.js](../../src/domain/scenarios/outcome-fingerprints.js) | `SCENARIO_OUTCOMES_SCHEMA`, `STRESS_OUTCOMES_SCHEMA`, `scenarioOutcomeFingerprints`, `scenarioOutcomesCurrent`, `stressOutcomesFingerprint` 외 4 | 6 · [market-tools.js](../../src/ai/tools/market-tools.js), [macro-crossroads.js](../../src/domain/scenarios/macro-crossroads.js) | 6 · `ai-intelligence`, `data-pipeline` |
| [outcome-history.js](../../src/domain/scenarios/outcome-history.js) | `DRAWDOWN_PCT`, `windowDrawdown`, `summariseOutcomes`, `analogOutcomeHistory`, `alignCloses` 외 2 | 1 · [decision-frame.js](../../src/domain/scenarios/decision-frame.js) | — |
| [outcome-stamps.js](../../src/domain/scenarios/outcome-stamps.js) | `OUTCOME_STAMPS` | 3 · [analogs.js](../../src/domain/scenarios/analogs.js), [outcome-fingerprints.js](../../src/domain/scenarios/outcome-fingerprints.js) | — |
| [theme-criteria.js](../../src/domain/scenarios/theme-criteria.js) | `THEME_CRITERIA_RULES`, `CRITERIA_MARKETS`, `themeMemberStats`, `upcomingEarnings`, `revisionCounts` 외 9 | 2 · [theme-playbook-view.js](../../src/ui/components/theme-playbook-view.js), [detail.js](../../src/ui/pages/themes/detail.js) | 2 · `domain-parity`, `esm-core` |
| [theme-playbook-context.js](../../src/domain/scenarios/theme-playbook-context.js) | `renderThemePlaybookContext` | 1 · [market-content.js](../../src/ai/context/market-content.js) | — |
| [theme-playbook.js](../../src/domain/scenarios/theme-playbook.js) | `THEME_BENCHMARKS`, `LEAD_CONFIRM_MET`, `ABOVE50_FLOOR`, `buildThemePlaybook`, `themeRotationRead` 외 3 | 3 · [theme-criteria.js](../../src/domain/scenarios/theme-criteria.js), [theme-playbook-view.js](../../src/ui/components/theme-playbook-view.js) | 3 · `ai-intelligence`, `esm-core` |
| [theme-stage.js](../../src/domain/scenarios/theme-stage.js) | `THEME_PLAYBOOK_VERSION`, `SCENARIO_STATE_CURRENT`, `SCENARIO_BASIS_MAX_LAG`, `scenarioBasisCurrent`, `scenarioStateCurrent` 외 3 | 8 · [stock-lens.js](../../src/data/selectors/stock-lens.js), [primary-theme.js](../../src/domain/entity/primary-theme.js) | 2 · `ai-intelligence`, `esm-core` |

### screener

| 모듈 | 직접 export 선언 | 직접 소비자 | Node 호출 |
| --- | --- | --- | --- |
| [candidate-record.js](../../src/domain/screener/candidate-record.js) | `summarizeCandidateArchive`, `INDEPENDENT_MIN`, `independentEvidence`, `measuredCandidateEntries` | 1 · [validation-tab.js](../../src/ui/pages/screener/validation-tab.js) | 1 · `candidate-archive` |
| [channel-signals.js](../../src/domain/screener/channel-signals.js) | `CHANNEL_SIGNAL_KEYS`, `channelSignalIndex`, `channelSignalValue` | 1 · [condition-read.js](../../src/domain/screener/condition-read.js) | 2 · `data-pipeline`, `esm-core` |
| [condition-read.js](../../src/domain/screener/condition-read.js) | `FILING_KEYS`, `conditionReader` | 3 · [screener-query.js](../../src/ai/context/screener-query.js), [model.js](../../src/ui/pages/screener/model.js) | 9 · `ai-chat-reliability`, `ai-evidence` |
| [condition-text-parser.js](../../src/domain/screener/condition-text-parser.js) | `parseConditionText` | 3 · [screener-query.js](../../src/ai/context/screener-query.js), [screener-ai-conditions.js](../../src/ui/components/screener-ai-conditions.js) | 2 · `data-pipeline`, `esm-core` |
| [conditional-evidence.js](../../src/domain/screener/conditional-evidence.js) | `CONDITIONAL_EVIDENCE_VERSION`, `CONDITIONAL_EVIDENCE_DISCLAIMER`, `CONDITIONAL_EVIDENCE_REGISTRY`, `normalizeEvidenceObservation`, `evaluateConditionalEvidence` | 2 · [screener.js](../../src/data/orchestrators/screener.js), [validation-tab.js](../../src/ui/pages/screener/validation-tab.js) | 1 · `conditional-evidence` |
| [custom-conditions.js](../../src/domain/screener/custom-conditions.js) | `CUSTOM_CONDITIONS`, `conditionSource`, `SOURCED_CONDITION_IDS`, `CONDITION_BOUNDS`, `rangeInverted` 외 10 | 8 · [market-content.js](../../src/ai/context/market-content.js), [screener-query.js](../../src/ai/context/screener-query.js) | 9 · `ai-chat-reliability`, `ai-evidence` |
| [dividend-text.js](../../src/domain/screener/dividend-text.js) | `dividendYieldText` | 2 · [row-presentation.js](../../src/domain/screener/row-presentation.js), [company-analysis.js](../../src/ui/components/company-analysis.js) | 1 · `esm-core` |
| [entry-timing.js](../../src/domain/screener/entry-timing.js) | `SECTOR_RELATIVE_PRICE_FACTORS`, `factorScoreBand`, `entryTiming` | 3 · [technical-lines.js](../../src/ai/context/technical-lines.js), [model.js](../../src/ui/pages/screener/model.js) | 2 · `ai-intelligence`, `esm-core` |
| [evidence-lineage.js](../../src/domain/screener/evidence-lineage.js) | `EVIDENCE_LINEAGE_VERSION`, `normalizeEvidenceLineage`, `classifyEvidenceLineage`, `summarizeEvidenceLineage` | 3 · [screener.js](../../src/data/orchestrators/screener.js), [conditional-evidence.js](../../src/domain/screener/conditional-evidence.js) | 1 · `conditional-evidence` |
| [factor-overlap.js](../../src/domain/screener/factor-overlap.js) | `spearmanPairs`, `FACTOR_LABELS`, `measureFactorOverlap`, `overlapSentence` | 3 · [inspector.js](../../src/ui/pages/screener/inspector.js), [model.js](../../src/ui/pages/screener/model.js) | 4 · `data-pipeline`, `esm-core` |
| [factor-ranks.js](../../src/domain/screener/factor-ranks.js) | `FACTOR_RANKS_MODEL_VERSION`, `QUALITY_INPUT_BASIS`, `FACTOR_RANKS_ALLOWED_USE`, `FACTOR_FRESHNESS_MS`, `momentumRawOf` 외 5 | 7 · [bootstrap.js](../../src/app/bootstrap.js), [on-demand-symbol.js](../../src/data/on-demand-symbol.js) | 9 · `candidate-archive`, `data-pipeline` |
| [factor-weights.js](../../src/domain/screener/factor-weights.js) | `FACTOR_WEIGHTS_MODEL_VERSION`, `LEGACY_BLEND_WEIGHTS`, `MODEL_DEFAULT_WEIGHTS`, `MODEL_DEFAULT_DEFINITIONS`, `LEGACY_BLEND_DEFINITIONS` 외 1 | 4 · [bootstrap.js](../../src/app/bootstrap.js), [factor-ranks.js](../../src/domain/screener/factor-ranks.js) | 1 · `esm-core` |
| [model-fingerprint.js](../../src/domain/screener/model-fingerprint.js) | `BACKTEST_ACTIVE_FACTORS`, `BACKTEST_EXCLUDED_FACTOR_REASONS`, `BACKTEST_FWD_DAYS`, `BACKTEST_FACTOR_LOOKBACK_SESSIONS`, `BACKTEST_HISTORY_SESSIONS` 외 12 | 3 · [validation-summary.js](../../src/domain/screener/validation-summary.js), [screener-validation.js](../../src/ui/components/screener-validation.js) | 7 · `candidate-archive`, `data-pipeline` |
| [overall-rank.js](../../src/domain/screener/overall-rank.js) | `withOverallRanks`, `overallRankedCount` | 3 · [screener.js](../../src/data/orchestrators/screener.js), [inspector.js](../../src/ui/pages/screener/inspector.js) | 2 · `esm-core`, `screener-extended` |
| [peak-earnings.js](../../src/domain/screener/peak-earnings.js) | `PEAK_MARGIN_MULTIPLE`, `PEAK_MARGIN_MIN_GAP_PP`, `PEAK_MARGIN_MIN_PRIOR_YEARS`, `PEAK_MARGIN_MAX_PRIOR_YEARS`, `priorFiscalMarginNorm` 외 2 | 2 · [bands.js](../../src/domain/technical/bands.js), [inspector.js](../../src/ui/pages/screener/inspector.js) | 2 · `esm-core`, `screener-rank-redesign` |
| [preset-lessons.js](../../src/domain/screener/preset-lessons.js) | `PRESET_LESSONS`, `presetMarketLine` | 1 · [workbench.js](../../src/ui/pages/screener/workbench.js) | — |
| [price-factors.js](../../src/domain/screener/price-factors.js) | `round`, `_mean`, `PRICE_FACTOR_WINDOWS`, `PRICE_FACTOR_MIN_CLOSES`, `withFullFactorLookback` 외 23 | 4 · [on-demand-symbol.js](../../src/data/on-demand-symbol.js), [model-fingerprint.js](../../src/domain/screener/model-fingerprint.js) | 7 · `data-pipeline`, `domain-parity` |
| [row-facts-contract.js](../../src/domain/screener/row-facts-contract.js) | `rowFactContractErrors` | — | 2 · `data-pipeline`, `screener-extended` |
| [row-presentation.js](../../src/domain/screener/row-presentation.js) | `FACTOR_LABELS`, `capFilterValue`, `capReading`, `CAP_BUCKETS`, `capBucketOf` 외 15 | 8 · [screener-query.js](../../src/ai/context/screener-query.js), [market-tools.js](../../src/ai/tools/market-tools.js) | 4 · `ai-intelligence`, `esm-core` |
| [saved-screens.js](../../src/domain/screener/saved-screens.js) | `SAVED_SCREEN_SCHEMA_VERSION`, `migrateSavedScreen`, `createSavedScreen`, `createSavedScreenCollection`, `exportSavedScreen` 외 3 | 2 · [bootstrap.js](../../src/app/bootstrap.js), [workbench.js](../../src/ui/pages/screener/workbench.js) | 2 · `esm-core`, `screener-workbench` |
| [screen-engine.js](../../src/domain/screener/screen-engine.js) | `SCREEN_ENGINE_VERSION`, `FACTOR_INPUT_POLICY`, `compileScreenDefinition`, `explainAdmission`, `runScreen` 외 4 | 4 · [bootstrap.js](../../src/app/bootstrap.js), [screener.js](../../src/data/orchestrators/screener.js) | 3 · `esm-core`, `screener-extended` |
| [screener-read.js](../../src/domain/screener/screener-read.js) | `buildScreenerRead` | 4 · [portfolio-read.js](../../src/domain/portfolio/portfolio-read.js), [screener-read.js](../../src/ui/components/screener-read.js) | 1 · `esm-core` |
| [sector-label.js](../../src/domain/screener/sector-label.js) | `SECTOR_KEY_ALIAS`, `normalizeSectorKey`, `sectorLabel` | 12 · [stock-read.js](../../src/domain/entity/stock-read.js), [checks.js](../../src/domain/portfolio/checks.js) | 6 · `ai-chat-reliability`, `ai-evidence` |
| [setup-profile.js](../../src/domain/screener/setup-profile.js) | `SCREENER_SETUP_MODEL_VERSION`, `deriveScreenerSetupProfile` | 2 · [technical-lines.js](../../src/ai/context/technical-lines.js), [screener.js](../../src/data/orchestrators/screener.js) | 3 · `ai-intelligence`, `esm-core` |
| [theme-aliases.js](../../src/domain/screener/theme-aliases.js) | `mergeThemeAliases` | 2 · [screener-query.js](../../src/ai/context/screener-query.js), [page.js](../../src/ui/pages/screener/page.js) | 2 · `ai-intelligence`, `esm-core` |
| [top-pick-gate.js](../../src/domain/screener/top-pick-gate.js) | `topPickGate`, `topRankedPicks` | 2 · [ticker-start.js](../../src/ui/components/ticker-start.js), [table.js](../../src/ui/pages/screener/table.js) | 2 · `esm-core`, `screener-rank-redesign` |
| [trader-profiles.js](../../src/domain/screener/trader-profiles.js) | `TRADER_PROFILES` | 1 · [trader-profiles.js](../../src/app/trader-profiles.js) | — |
| [validation-records.js](../../src/domain/screener/validation-records.js) | `LONGRUN_STALE_AFTER_DAYS`, `longrunStudyAge`, `longrunIcDecay`, `marketIcRows` | 2 · [screener-validation.js](../../src/ui/components/screener-validation.js), [validation-tab.js](../../src/ui/pages/screener/validation-tab.js) | 2 · `esm-core`, `research-validation` |
| [validation-summary.js](../../src/domain/screener/validation-summary.js) | `VALIDATION_MIN_REBALANCES`, `VALIDATION_MIN_ABS_T`, `meanTStat`, `COST_STRESS_MULTIPLIER`, `costStressRead` 외 1 | 1 · [screener-validation.js](../../src/ui/components/screener-validation.js) | 2 · `esm-core`, `research-validation` |

### shared

| 모듈 | 직접 export 선언 | 직접 소비자 | Node 호출 |
| --- | --- | --- | --- |
| [base-rate.js](../../src/domain/shared/base-rate.js) | `baseRate`, `sampleText`, `baseRateRow`, `baseRateFactLine` | 3 · [market-tools.js](../../src/ai/tools/market-tools.js), [distribution-strip.js](../../src/ui/components/distribution-strip.js) | 7 · `ai-chat-reliability`, `ai-evidence` |
| [claim.js](../../src/domain/shared/claim.js) | `CLAIM_WORDS`, `CLAIM_PERIODS`, `periodOf`, `periodId`, `figureDigits` 외 9 | 34 · [ai-demand-read.js](../../src/domain/briefing/ai-demand-read.js), [briefing-report.js](../../src/domain/briefing/briefing-report.js) | 5 · `ai-intelligence`, `data-pipeline` |
| [definition-fingerprint.js](../../src/domain/shared/definition-fingerprint.js) | `definitionFingerprint` | 1 · [ticker-seed.js](../../src/domain/news/ticker-seed.js) | 3 · `candidate-archive`, `esm-core` |
| [evidence-strength.js](../../src/domain/shared/evidence-strength.js) | `EVIDENCE_FLOOR`, `EVIDENCE_FULL`, `evidenceStrength` | 9 · [analogs.js](../../src/domain/scenarios/analogs.js), [correction-base-rates.js](../../src/domain/scenarios/correction-base-rates.js) | 6 · `ai-intelligence`, `data-pipeline` |
| [figure-agreement.js](../../src/domain/shared/figure-agreement.js) | `printedValueAgrees`, `signAgrees`, `directionAgrees`, `dayAgrees`, `sizeWordAgrees` 외 1 | 3 · [reading-core.js](../../src/ai/reading/reading-core.js), [claim-ledger.js](../../src/ai/response/claim-ledger.js) | 3 · `ai-intelligence`, `esm-core` |
| [freshness-policy.js](../../src/domain/shared/freshness-policy.js) | `FRESHNESS_POLICY` | 7 · [artifact-freshness.js](../../src/data/contracts/artifact-freshness.js), [screener.js](../../src/data/providers/screener.js) | — |
| [latch.js](../../src/domain/shared/latch.js) | `latchedState` | 3 · [market-read.js](../../src/domain/briefing/market-read.js), [macro-signals.js](../../src/domain/macro/macro-signals.js) | 7 · `crash-replay-check`, `data-pipeline` |
| [market-vocabulary.js](../../src/domain/shared/market-vocabulary.js) | `AXIS_LABELS`, `STATE_LABELS`, `US_AXIS_IDS`, `axisNames`, `creditStable` 외 3 | 23 · [credit-reading.js](../../src/domain/briefing/credit-reading.js), [market-read.js](../../src/domain/briefing/market-read.js) | 5 · `architecture`, `data-pipeline` |
| [number.js](../../src/domain/shared/number.js) | `finiteNumber`, `readNumber`, `isFiniteNumber`, `signedText`, `levelText` 외 17 | 271 · [inference.js](../../src/ai/inference.js), [entity-summary.js](../../src/data/entity-summary.js) | 25 · `ai-chat-reliability`, `ai-evidence` |
| [numeric-input.js](../../src/domain/shared/numeric-input.js) | `readNumericInput`, `NUMERIC_LIMITS` | 1 · [input-check.js](../../src/ui/components/input-check.js) | 1 · `esm-core` |
| [outcome-frequency.js](../../src/domain/shared/outcome-frequency.js) | `outcomeFrequency` | 4 · [setup-coach.js](../../src/domain/technical/setup-coach.js), [signal-history.js](../../src/domain/technical/signal-history.js) | 3 · `ai-intelligence`, `crash-replay-check` |
| [percentile.js](../../src/domain/shared/percentile.js) | `percentileOf` | 7 · [macro-chapters.js](../../src/domain/macro/macro-chapters.js), [macro-signals.js](../../src/domain/macro/macro-signals.js) | 7 · `crash-replay-check`, `data-pipeline` |
| [regexp.js](../../src/domain/shared/regexp.js) | `escapeRegExp` | 11 · [us-listings.js](../../src/data/us-listings.js), [resolver.js](../../src/ai/entity/resolver.js) | 9 · `ai-evidence`, `ai-intelligence` |
| [session-date.js](../../src/domain/shared/session-date.js) | `isoDay`, `isIsoDay`, `hasLeadingIsoDay`, `stampDay`, `latestSessionRows` | 93 · [macro-calendar.js](../../src/data/macro-calendar.js), [research-snapshots.js](../../src/data/research-snapshots.js) | 17 · `ai-chat-reliability`, `ai-evidence` |
| [verdict.js](../../src/domain/shared/verdict.js) | `verdict`, `shownVerdicts`, `waitingRows`, `verdictWords` | 5 · [macro-chapters.js](../../src/domain/macro/macro-chapters.js), [breadth-board.js](../../src/ui/components/breadth-board.js) | 2 · `ai-intelligence`, `esm-core` |

### technical

| 모듈 | 직접 export 선언 | 직접 소비자 | Node 호출 |
| --- | --- | --- | --- |
| [bands.js](../../src/domain/technical/bands.js) | `NEAR_LINE_ADR`, `RECENT_DROP_ADR`, `ENTRY_MIN_ADR_OVER_50`, `adrMultiple`, `extensionBand` 외 12 | 9 · [stock-read.js](../../src/domain/entity/stock-read.js), [holding-state.js](../../src/domain/portfolio/holding-state.js) | 7 · `ai-chat-reliability`, `ai-evidence` |
| [chart-analysis.js](../../src/domain/technical/chart-analysis.js) | `sma`, `ema`, `adx`, `TEMPLATE_LABEL`, `STOCK_PATTERN_EVIDENCE` 외 3 | 5 · [technical-lines.js](../../src/ai/context/technical-lines.js), [chart-read.js](../../src/domain/technical/chart-read.js) | 3 · `ai-intelligence`, `data-pipeline` |
| [chart-coach-read.js](../../src/domain/technical/chart-coach-read.js) | `chartLevelMap`, `levelMapView`, `rangeWithDates`, `setupCoachRead` | 2 · [technical-lines.js](../../src/ai/context/technical-lines.js), [stock-chart-coach.js](../../src/ui/components/stock-chart-coach.js) | 2 · `ai-intelligence`, `esm-core` |
| [chart-compare.js](../../src/domain/technical/chart-compare.js) | `COMPARE_WINDOW`, `COMPARE_PERIODS`, `COMPARE_MAX`, `chartPeers`, `alignCloses` 외 3 | 1 · [stock-chart-compare.js](../../src/ui/components/stock-chart-compare.js) | 1 · `esm-core` |
| [chart-contract.js](../../src/domain/technical/chart-contract.js) | `CHART_UPDATE_CAUSES`, `canonicalEpochMs`, `normalizeChartBar` | 4 · [entity-summary.js](../../src/data/entity-summary.js), [price-store.js](../../src/data/price-store.js) | — |
| [chart-drawings.js](../../src/domain/technical/chart-drawings.js) | `DRAWING_RULES`, `ruleTrendLines`, `anchoredVwap`, `vwapAnchors`, `nearestMappedLevel` | 1 · [stock-chart-drawings.js](../../src/ui/components/stock-chart-drawings.js) | 1 · `esm-core` |
| [chart-layers.js](../../src/domain/technical/chart-layers.js) | `CHART_LAYERS_VERSION`, `CHART_LAYERS`, `BASE_MA`, `LAYER_IDS`, `DEFAULT_LAYERS` 외 14 | 5 · [technical-lines.js](../../src/ai/context/technical-lines.js), [chart-read.js](../../src/domain/technical/chart-read.js) | 8 · `ai-chat-reliability`, `ai-evidence` |
| [chart-read.js](../../src/domain/technical/chart-read.js) | `sessionVwap`, `bandedRsi`, `priceVsAverage`, `chartReadCards`, `chartStructureRows` 외 1 | 2 · [technical-lines.js](../../src/ai/context/technical-lines.js), [stock-chart.js](../../src/ui/components/stock-chart.js) | 7 · `ai-chat-reliability`, `ai-evidence` |
| [chart-scenarios.js](../../src/domain/technical/chart-scenarios.js) | `VOLUME_PROFILE_ROWS`, `VALUE_AREA_SHARE`, `MIN_VOLUME_COVERAGE`, `valueArea`, `buildVolumeByPrice` 외 2 | 5 · [market-content.js](../../src/ai/context/market-content.js), [chart-layers.js](../../src/domain/technical/chart-layers.js) | 3 · `ai-intelligence`, `chart-layers-fixture` |
| [chart-strategies.js](../../src/domain/technical/chart-strategies.js) | `trendRead`, `STRATEGY_STYLES`, `strategyLenses`, `rewardRiskFacts`, `RR_GUIDE` | 3 · [chart-read.js](../../src/domain/technical/chart-read.js), [stock-chart-coach.js](../../src/ui/components/stock-chart-coach.js) | 2 · `ai-intelligence`, `esm-core` |
| [definitions.js](../../src/domain/technical/definitions.js) | `smaSeries`, `smaLast`, `emaSeries`, `emaLast`, `rsiWilder` 외 14 | 22 · [technical-lines.js](../../src/ai/context/technical-lines.js), [stock-read.js](../../src/domain/entity/stock-read.js) | 13 · `ai-evidence`, `ai-intelligence` |
| [follow-through.js](../../src/domain/technical/follow-through.js) | `FOLLOW_THROUGH_VERSION`, `pocketPivotAgo`, `heavyDownDays`, `baseCount`, `climaxSigns` 외 3 | 1 · [price-factors.js](../../src/domain/screener/price-factors.js) | 2 · `data-pipeline`, `esm-core` |
| [index-read.js](../../src/domain/technical/index-read.js) | `INDEX_READ_RULES`, `INDEX_READ_WORDS`, `movingAverage`, `swingPointsOf`, `boundaryState` 외 6 | 4 · [chart-analysis.js](../../src/domain/technical/chart-analysis.js), [market-charts.js](../../src/domain/technical/market-charts.js) | 2 · `domain-parity`, `esm-core` |
| [ma-order.js](../../src/domain/technical/ma-order.js) | `maOrder`, `MA_ORDER_WORD` | 7 · [market-read.js](../../src/domain/briefing/market-read.js), [custom-conditions.js](../../src/domain/screener/custom-conditions.js) | 9 · `ai-intelligence`, `chart-layers-fixture` |
| [market-charts.js](../../src/domain/technical/market-charts.js) | `CHART_INDEXES`, `TREND_WORDS`, `rsiOf`, `indexVolumeRead`, `yearCloseRead` 외 14 | 3 · [market-candles.js](../../src/ui/components/market-candles.js), [ticker-year-line.js](../../src/ui/components/ticker-year-line.js) | 2 · `domain-parity`, `esm-core` |
| [overextension.js](../../src/domain/technical/overextension.js) | `EXTENSION_WORDS`, `isIndexSymbol`, `overextension` | 4 · [technical-lines.js](../../src/ai/context/technical-lines.js), [bands.js](../../src/domain/technical/bands.js) | 3 · `ai-evidence`, `ai-intelligence` |
| [price-levels.js](../../src/domain/technical/price-levels.js) | `PATTERN_LEVEL_KINDS`, `PRICE_LEVEL_RULES`, `swingPoints`, `buildPriceLevels`, `checkPricePlan` | 6 · [technical-lines.js](../../src/ai/context/technical-lines.js), [chart-coach-read.js](../../src/domain/technical/chart-coach-read.js) | 3 · `ai-intelligence`, `chart-layers-fixture` |
| [setup-board.js](../../src/domain/technical/setup-board.js) | `SETUP_RULES`, `SETUP_LADDER`, `DEFENSIVE_SECTORS`, `pivotDistancePct`, `rowSetup` 외 10 | 4 · [screener-query.js](../../src/ai/context/screener-query.js), [setup-board-view.js](../../src/ui/components/setup-board-view.js) | 2 · `ai-intelligence`, `esm-core` |
| [setup-coach.js](../../src/domain/technical/setup-coach.js) | `DRY_UP_RATIO`, `setupFacts`, `SETUP_STAGES`, `setupLifecycle`, `breakoutChecklist` 외 5 | 3 · [chart-coach-read.js](../../src/domain/technical/chart-coach-read.js), [chart-strategies.js](../../src/domain/technical/chart-strategies.js) | 2 · `ai-intelligence`, `esm-core` |
| [signal-history.js](../../src/domain/technical/signal-history.js) | `SIGNAL_HORIZON`, `SIGNAL_MIN_COUNT`, `SIGNAL_KINDS`, `signalHistory`, `signalHistoryText` | 1 · [chart-analysis.js](../../src/domain/technical/chart-analysis.js) | 2 · `ai-intelligence`, `esm-core` |
| [snapshot.js](../../src/domain/technical/snapshot.js) | `cleanOhlcv`, `macd`, `bollinger`, `relativeVolume`, `closePosition` 외 9 | 1 · [technical-engine-globals.js](../../src/app/technical-engine-globals.js) | 2 · `data-pipeline`, `domain-parity` |
| [stage.js](../../src/domain/technical/stage.js) | `STAGE_MODEL_VERSION`, `MTF_MODEL_VERSION`, `classifyMovingAverageStructure`, `MA_STRUCTURE_LABELS`, `classifyDailyTrend` 외 4 | 3 · [compatibility-globals.js](../../src/app/compatibility-globals.js), [analysis.js](../../src/data/normalize/analysis.js) | 2 · `domain-parity`, `esm-core` |
| [trend-state.js](../../src/domain/technical/trend-state.js) | `TREND_STATE_VERSION`, `TREND_DIRECTION`, `barUnit`, `trendStateSeries`, `trendOfBars` | 4 · [chart-layers.js](../../src/domain/technical/chart-layers.js), [chart-read.js](../../src/domain/technical/chart-read.js) | 4 · `ai-intelligence`, `chart-layers-fixture` |
| [trend-template.js](../../src/domain/technical/trend-template.js) | `trendTemplateChecks`, `trendTemplateFromDistances` | 2 · [chart-analysis.js](../../src/domain/technical/chart-analysis.js), [setup-board.js](../../src/domain/technical/setup-board.js) | 2 · `ai-intelligence`, `esm-core` |
| [vcp.js](../../src/domain/technical/vcp.js) | `VCP_BREAKOUT_LOOKBACK`, `_calcVCPServer` | 2 · [price-factors.js](../../src/domain/screener/price-factors.js), [snapshot.js](../../src/domain/technical/snapshot.js) | 3 · `data-pipeline`, `domain-parity` |

### themes

| 모듈 | 직접 export 선언 | 직접 소비자 | Node 호출 |
| --- | --- | --- | --- |
| [ai-capex-flow.js](../../src/domain/themes/ai-capex-flow.js) | `AI_CAPEX_FLOW`, `AI_BOTTLENECK_LEAD_TIMES` | 1 · [atlas.js](../../src/ui/pages/atlas.js) | — |
| [ai-capex-quarters.js](../../src/domain/themes/ai-capex-quarters.js) | `AI_CAPEX_QUARTER_RULES`, `AI_CAPEX_PACE_WORDS`, `FCF_TURN_WORDS`, `hyperscalerQuarters`, `capexPace` 외 1 | 3 · [ai-demand-read.js](../../src/domain/briefing/ai-demand-read.js), [ai-funding-chain.js](../../src/domain/themes/ai-funding-chain.js) | 1 · `esm-core` |
| [ai-funding-chain.js](../../src/domain/themes/ai-funding-chain.js) | `FUNDING_CHAIN_RULES`, `FUNDING_CHAIN_RESEARCH_GROUPS`, `FUNDING_CHAIN_LINK_IDS`, `FUNDING_FACE_ROWS`, `chainRow` 외 3 | 3 · [market-tools.js](../../src/ai/tools/market-tools.js), [ai-demand-read.js](../../src/domain/briefing/ai-demand-read.js) | 3 · `ai-intelligence`, `data-pipeline` |
| [ai-layer-read.js](../../src/domain/themes/ai-layer-read.js) | `AI_LAYER_RULES`, `AI_LAYER_WORDS`, `aiLayerRead` | 1 · [ai-chain-flow.js](../../src/ui/components/ai-chain-flow.js) | 1 · `esm-core` |
| [ai-profit-share.js](../../src/domain/themes/ai-profit-share.js) | `AI_PROFIT_SHARE`, `aiProfitShareSaid`, `aiProfitShareFactLine`, `aiProfitShareMethod` | 1 · [ai-chain-flow.js](../../src/ui/components/ai-chain-flow.js) | 1 · `esm-core` |
| [group-revisions.js](../../src/domain/themes/group-revisions.js) | `GROUP_REVISION_WORDS`, `groupRevisions` | 4 · [ai-layer-read.js](../../src/domain/themes/ai-layer-read.js), [sector-evidence.js](../../src/domain/themes/sector-evidence.js) | 1 · `esm-core` |
| [group-strength.js](../../src/domain/themes/group-strength.js) | `GROUP_STRENGTH_MODEL_VERSION`, `GROUP_WINDOWS`, `STRENGTH_TABS`, `MIN_GROUP_MEMBERS`, `HEADLINE_MIN_MEMBERS` 외 6 | 8 · [market-content.js](../../src/ai/context/market-content.js), [kr-themes.js](../../src/domain/themes/kr-themes.js) | 5 · `ai-intelligence`, `data-pipeline` |
| [kr-themes.js](../../src/domain/themes/kr-themes.js) | `KR_THEME_LABELS`, `krThemeLabel`, `krCodeOf`, `krThemesForSymbol`, `KR_THEME_MIN_COVERED` 외 1 | 6 · [compatibility-globals.js](../../src/app/compatibility-globals.js), [market-tools.js](../../src/ai/tools/market-tools.js) | 2 · `esm-core`, `lookahead-check` |
| [layer-valuation.js](../../src/domain/themes/layer-valuation.js) | `LAYER_PER_MIN_MEASURED`, `LAYER_PER_MIN_COVERAGE`, `layerValuation` | 1 · [ai-layer-read.js](../../src/domain/themes/ai-layer-read.js) | 1 · `esm-core` |
| [near-high.js](../../src/domain/themes/near-high.js) | `NEAR_HIGH_PCT`, `NEAR_HIGH_MIN_MEASURED`, `SECTOR_ETF_GICS`, `gicsKeyOf`, `sectorMembers` 외 3 | 1 · [sector-evidence.js](../../src/domain/themes/sector-evidence.js) | 1 · `esm-core` |
| [produced-rotation.js](../../src/domain/themes/produced-rotation.js) | `selectProducedRotation`, `currentRotationItems` | 10 · [compatibility-facade.js](../../src/legacy/compatibility-facade.js), [themes.js](../../src/data/providers/themes.js) | 2 · `data-pipeline`, `esm-core` |
| [recent-check.js](../../src/domain/themes/recent-check.js) | `RECENT_SESSIONS`, `NOISE_MULTIPLE`, `RRG_NEUTRAL_BAND`, `RRG_BAND_MIN`, `RRG_BAND_MAX` 외 19 | 13 · [stock-read.js](../../src/domain/entity/stock-read.js), [portfolio-read.js](../../src/domain/portfolio/portfolio-read.js) | 17 · `ai-chat-reliability`, `ai-evidence` |
| [rotation-detail.js](../../src/domain/themes/rotation-detail.js) | `ROTATION_DETAIL_SCHEMA`, `ROTATION_DETAIL_FILE`, `ROTATION_DETAIL_FIELDS`, `splitRotationHistory`, `mergeRotationDetail` 외 1 | 1 · [server-data-loader.js](../../src/data/server-data-loader.js) | 1 · `state-machine-regression` |
| [rrg.js](../../src/domain/themes/rrg.js) | `RRG_MODEL_VERSION`, `RRG_RATIO_SESSIONS`, `RRG_MOMENTUM_LAG`, `RRG_DEFINITION`, `RRG_QUADRANT_WORDS` 외 11 | 10 · [bootstrap.js](../../src/app/bootstrap.js), [stock-read.js](../../src/domain/entity/stock-read.js) | 2 · `domain-parity`, `esm-core` |
| [sector-evidence.js](../../src/domain/themes/sector-evidence.js) | `evidenceMethodText`, `SECTOR_EVIDENCE_MODEL`, `SECTOR_SMA_FIELDS`, `PRICE_SIDE_WORDS`, `PRICE_ESTIMATE_WORDS` 외 9 | 3 · [evidence-table.js](../../src/ui/components/evidence-table.js), [setup-board-view.js](../../src/ui/components/setup-board-view.js) | 1 · `esm-core` |
| [theme-day-read.js](../../src/domain/themes/theme-day-read.js) | `THEME_DAY_LINES`, `themeDayMoveRead`, `themeSpreadRead`, `themeBreadthRead`, `themeBenchmarkRead` | 1 · [detail.js](../../src/ui/pages/themes/detail.js) | 1 · `esm-core` |
| [theme-medians.js](../../src/domain/themes/theme-medians.js) | `median`, `themeMedians` | 12 · [ai-chain-flow.js](../../src/domain/briefing/ai-chain-flow.js), [stock-session-tie.js](../../src/domain/entity/stock-session-tie.js) | 8 · `crash-replay-check`, `data-pipeline` |

## 나머지 런타임 모듈 전체

### ai

| 모듈 | 직접 소비자 수 | 직접 임포트 수 | bootstrap 경로 | Node 내부 호출 검사 수 |
| --- | --- | --- | --- | --- |
| [causal.js](../../src/ai/analysis/causal.js) | 1 | 0 | 있음 | 2 |
| [company.js](../../src/ai/analysis/company.js) | 1 | 0 | 있음 | 2 |
| [evidence-inputs.js](../../src/ai/analysis/evidence-inputs.js) | 1 | 1 | 있음 | 2 |
| [macro-fx.js](../../src/ai/analysis/macro-fx.js) | 1 | 0 | 있음 | 2 |
| [registry.js](../../src/ai/analysis/registry.js) | 1 | 4 | 있음 | 2 |
| [context-builder.js](../../src/ai/context-builder.js) | 1 | 2 | 있음 | — |
| [channel-signals.js](../../src/ai/context/channel-signals.js) | 1 | 1 | 있음 | 1 |
| [chat-macro-lines.js](../../src/ai/context/chat-macro-lines.js) | 3 | 2 | 있음 | 4 |
| [choosing-blocks.js](../../src/ai/context/choosing-blocks.js) | 1 | 7 | 있음 | 2 |
| [close-basis-evidence.js](../../src/ai/context/close-basis-evidence.js) | 1 | 5 | 있음 | 2 |
| [daily-readings.js](../../src/ai/context/daily-readings.js) | 2 | 4 | 있음 | 1 |
| [investigation-context.js](../../src/ai/context/investigation-context.js) | 1 | 3 | 있음 | — |
| [kr-stock-facts.js](../../src/ai/context/kr-stock-facts.js) | 1 | 4 | 있음 | 3 |
| [macro-release-evidence.js](../../src/ai/context/macro-release-evidence.js) | 2 | 3 | 있음 | 3 |
| [manifest.js](../../src/ai/context/manifest.js) | 1 | 0 | 있음 | — |
| [market-content.js](../../src/ai/context/market-content.js) | 1 | 25 | 있음 | 2 |
| [opening-context.js](../../src/ai/context/opening-context.js) | 1 | 2 | 있음 | 1 |
| [panel-contexts.js](../../src/ai/context/panel-contexts.js) | 1 | 0 | 있음 | 1 |
| [personal-turn.js](../../src/ai/context/personal-turn.js) | 1 | 1 | 있음 | 2 |
| [policy-lines.js](../../src/ai/context/policy-lines.js) | 1 | 3 | 있음 | 1 |
| [portfolio-check-lines.js](../../src/ai/context/portfolio-check-lines.js) | 1 | 5 | 있음 | 2 |
| [portfolio-rows.js](../../src/ai/context/portfolio-rows.js) | 1 | 0 | 있음 | 1 |
| [record-fact-lines.js](../../src/ai/context/record-fact-lines.js) | 2 | 2 | 있음 | 2 |
| [reference-budget.js](../../src/ai/context/reference-budget.js) | 1 | 0 | 있음 | — |
| [screener-query.js](../../src/ai/context/screener-query.js) | 3 | 13 | 있음 | 7 |
| [sec-fundamentals.js](../../src/ai/context/sec-fundamentals.js) | 1 | 1 | 있음 | 2 |
| [stock-trend-line.js](../../src/ai/context/stock-trend-line.js) | 3 | 3 | 있음 | 4 |
| [technical-lines.js](../../src/ai/context/technical-lines.js) | 1 | 25 | 있음 | 4 |
| [week-schedule.js](../../src/ai/context/week-schedule.js) | 2 | 12 | 있음 | 7 |
| [chat-tickers.js](../../src/ai/entity/chat-tickers.js) | 2 | 3 | 있음 | 2 |
| [company-symbols.js](../../src/ai/entity/company-symbols.js) | 3 | 0 | 있음 | 2 |
| [extract-tickers.js](../../src/ai/entity/extract-tickers.js) | 2 | 1 | 있음 | 2 |
| [resolver.js](../../src/ai/entity/resolver.js) | 1 | 5 | 있음 | 3 |
| [inference.js](../../src/ai/inference.js) | 1 | 1 | 있음 | 2 |
| [question-cues.js](../../src/ai/intent/question-cues.js) | 1 | 1 | 있음 | 2 |
| [taxonomy.js](../../src/ai/intent/taxonomy.js) | 1 | 0 | 있음 | 3 |
| [answer-orchestrator.js](../../src/ai/orchestrator/answer-orchestrator.js) | 1 | 11 | 있음 | 2 |
| [capability-planner.js](../../src/ai/orchestrator/capability-planner.js) | 2 | 0 | 있음 | 3 |
| [premise.js](../../src/ai/orchestrator/premise.js) | 2 | 1 | 있음 | 3 |
| [question-planner.js](../../src/ai/orchestrator/question-planner.js) | 1 | 11 | 있음 | 3 |
| [action-permission.js](../../src/ai/policy/action-permission.js) | 1 | 1 | 있음 | 2 |
| [budget.js](../../src/ai/policy/budget.js) | 1 | 0 | 있음 | 1 |
| [conduct.js](../../src/ai/policy/conduct.js) | 3 | 0 | 있음 | 3 |
| [evidence-use.js](../../src/ai/policy/evidence-use.js) | 1 | 1 | 있음 | 2 |
| [request-boundary.js](../../src/ai/policy/request-boundary.js) | 1 | 0 | 있음 | 2 |
| [suitability.js](../../src/ai/policy/suitability.js) | 1 | 0 | 있음 | 3 |
| [untrusted-block.js](../../src/ai/policy/untrusted-block.js) | 2 | 0 | 있음 | 2 |
| [lean-prompt.js](../../src/ai/prompt/lean-prompt.js) | 1 | 1 | 있음 | 1 |
| [question-frame.js](../../src/ai/prompt/question-frame.js) | 1 | 3 | 있음 | 1 |
| [reading-core.js](../../src/ai/reading/reading-core.js) | 2 | 3 | 있음 | 1 |
| [subject-reading.js](../../src/ai/reading/subject-reading.js) | 1 | 4 | 있음 | — |
| [capability.js](../../src/ai/research/capability.js) | 1 | 0 | 있음 | 1 |
| [decision.js](../../src/ai/research/decision.js) | 3 | 0 | 있음 | 3 |
| [evidence.js](../../src/ai/research/evidence.js) | 2 | 1 | 있음 | 2 |
| [native-search.js](../../src/ai/research/native-search.js) | 1 | 1 | 있음 | 2 |
| [plan.js](../../src/ai/research/plan.js) | 2 | 1 | 있음 | 3 |
| [answer-envelope.js](../../src/ai/response/answer-envelope.js) | 2 | 0 | 있음 | 2 |
| [answer-modes.js](../../src/ai/response/answer-modes.js) | 1 | 1 | 있음 | 1 |
| [answer-principles.js](../../src/ai/response/answer-principles.js) | 1 | 0 | 있음 | 1 |
| [answer-visual-choice.js](../../src/ai/response/answer-visual-choice.js) | 2 | 0 | 있음 | 1 |
| [chat-contracts.js](../../src/ai/response/chat-contracts.js) | 1 | 7 | 있음 | 2 |
| [claim-ledger.js](../../src/ai/response/claim-ledger.js) | 1 | 4 | 있음 | 1 |
| [error-contract.js](../../src/ai/response/error-contract.js) | 1 | 0 | 있음 | 2 |
| [publication.js](../../src/ai/response/publication.js) | 3 | 4 | 있음 | 4 |
| [quote-evidence.js](../../src/ai/response/quote-evidence.js) | 1 | 0 | 있음 | 3 |
| [renderer.js](../../src/ai/response/renderer.js) | 1 | 1 | 있음 | 2 |
| [request-pipeline.js](../../src/ai/response/request-pipeline.js) | 1 | 0 | 있음 | 1 |
| [request-records.js](../../src/ai/response/request-records.js) | 1 | 0 | 있음 | 2 |
| [evidence.js](../../src/ai/retrieval/evidence.js) | 1 | 0 | 있음 | 1 |
| [knowledge.js](../../src/ai/retrieval/knowledge.js) | 1 | 0 | 있음 | 4 |
| [research-retrieval.js](../../src/ai/retrieval/research-retrieval.js) | 1 | 0 | 있음 | 2 |
| [chat-sessions.js](../../src/ai/session/chat-sessions.js) | 3 | 0 | 있음 | 3 |
| [earlier-turns.js](../../src/ai/session/earlier-turns.js) | 3 | 0 | 있음 | 1 |
| [pending-turn.js](../../src/ai/session/pending-turn.js) | 1 | 0 | 있음 | 2 |
| [reader-notes.js](../../src/ai/session/reader-notes.js) | 3 | 1 | 있음 | 1 |
| [run-progress.js](../../src/ai/session/run-progress.js) | 1 | 0 | 있음 | 2 |
| [usage-learning.js](../../src/ai/session/usage-learning.js) | 1 | 0 | 있음 | 1 |
| [user-profile.js](../../src/ai/session/user-profile.js) | 1 | 0 | 있음 | 1 |
| [answer-quality-log.js](../../src/ai/telemetry/answer-quality-log.js) | 1 | 0 | 있음 | 1 |
| [market-session.js](../../src/ai/time/market-session.js) | 1 | 2 | 있음 | 3 |
| [question-span.js](../../src/ai/time/question-span.js) | 1 | 0 | 있음 | 1 |
| [quote-basis.js](../../src/ai/time/quote-basis.js) | 1 | 3 | 있음 | 1 |
| [loop.js](../../src/ai/tools/loop.js) | 1 | 1 | 있음 | 3 |
| [market-tools.js](../../src/ai/tools/market-tools.js) | 1 | 31 | 있음 | 7 |
| [registry.js](../../src/ai/tools/registry.js) | 2 | 3 | 있음 | 7 |
| [stock-tools.js](../../src/ai/tools/stock-tools.js) | 1 | 19 | 있음 | 7 |
| [symbol.js](../../src/ai/tools/symbol.js) | 4 | 1 | 있음 | 4 |

### app

| 모듈 | 직접 소비자 수 | 직접 임포트 수 | bootstrap 경로 | Node 내부 호출 검사 수 |
| --- | --- | --- | --- | --- |
| [after-boot.js](../../src/app/after-boot.js) | 1 | 5 | 있음 | 1 |
| [boot-sequence.js](../../src/app/boot-sequence.js) | 1 | 1 | 있음 | 1 |
| [bootstrap.js](../../src/app/bootstrap.js) | 0 | 130 | 있음 | 1 |
| [chat-globals.js](../../src/app/chat-globals.js) | 1 | 33 | 있음 | 2 |
| [chat-history-policy.js](../../src/app/chat-history-policy.js) | 1 | 2 | 있음 | 2 |
| [chat-loader.js](../../src/app/chat-loader.js) | 1 | 3 | 있음 | — |
| [classic-loader.js](../../src/app/classic-loader.js) | 1 | 0 | 있음 | 1 |
| [analysis.js](../../src/app/commands/analysis.js) | 1 | 1 | 있음 | 1 |
| [entity.js](../../src/app/commands/entity.js) | 1 | 1 | 있음 | 1 |
| [news.js](../../src/app/commands/news.js) | 1 | 1 | 있음 | 2 |
| [portfolio.js](../../src/app/commands/portfolio.js) | 1 | 1 | 있음 | 1 |
| [screener.js](../../src/app/commands/screener.js) | 1 | 1 | 있음 | 1 |
| [sentiment.js](../../src/app/commands/sentiment.js) | 1 | 1 | 있음 | 2 |
| [themes.js](../../src/app/commands/themes.js) | 1 | 1 | 있음 | 2 |
| [compatibility-events.js](../../src/app/compatibility-events.js) | 1 | 0 | 있음 | 1 |
| [compatibility-globals.js](../../src/app/compatibility-globals.js) | 1 | 81 | 있음 | 1 |
| [critical-data-gate.js](../../src/app/critical-data-gate.js) | 1 | 0 | 있음 | 1 |
| [data-engine-globals.js](../../src/app/data-engine-globals.js) | 3 | 7 | 있음 | 1 |
| [legacy-screen-bridges.js](../../src/app/legacy-screen-bridges.js) | 1 | 14 | 있음 | 1 |
| [market-session-globals.js](../../src/app/market-session-globals.js) | 1 | 2 | 있음 | 1 |
| [navigation.js](../../src/app/navigation.js) | 1 | 1 | 있음 | 1 |
| [news-selection-entry-points.js](../../src/app/news-selection-entry-points.js) | 1 | 2 | 있음 | 1 |
| [portfolio-screen-bridges.js](../../src/app/portfolio-screen-bridges.js) | 1 | 13 | 있음 | — |
| [refresh-scheduler.js](../../src/app/refresh-scheduler.js) | 1 | 4 | 있음 | 3 |
| [refresh-session-policy.js](../../src/app/refresh-session-policy.js) | 1 | 1 | 있음 | 2 |
| [router.js](../../src/app/router.js) | 1 | 7 | 있음 | 2 |
| [routes.js](../../src/app/routes.js) | 3 | 0 | 있음 | 2 |
| [score-entry-points.js](../../src/app/score-entry-points.js) | 1 | 1 | 있음 | 1 |
| [technical-engine-globals.js](../../src/app/technical-engine-globals.js) | 1 | 2 | 있음 | 1 |
| [trader-profiles.js](../../src/app/trader-profiles.js) | 1 | 1 | 있음 | 1 |
| [vertical-slices.js](../../src/app/vertical-slices.js) | 2 | 0 | 있음 | 4 |

### data

| 모듈 | 직접 소비자 수 | 직접 임포트 수 | bootstrap 경로 | Node 내부 호출 검사 수 |
| --- | --- | --- | --- | --- |
| [api-quota.js](../../src/data/api-quota.js) | 1 | 0 | 있음 | — |
| [artifact-cache.js](../../src/data/artifact-cache.js) | 6 | 1 | 있음 | 5 |
| [artifact-registry.js](../../src/data/artifact-registry.js) | 69 | 1 | 있음 | 19 |
| [bigtech-cashflow.js](../../src/data/bigtech-cashflow.js) | 2 | 3 | 있음 | 2 |
| [boot-prefetch.js](../../src/data/boot-prefetch.js) | 1 | 0 | 있음 | 1 |
| [chart-bars.js](../../src/data/chart-bars.js) | 5 | 0 | 있음 | 4 |
| [chart-period-bars.js](../../src/data/chart-period-bars.js) | 1 | 1 | 있음 | 1 |
| [company-profiles.js](../../src/data/company-profiles.js) | 2 | 4 | 있음 | 2 |
| [consensus-estimates.js](../../src/data/consensus-estimates.js) | 20 | 2 | 있음 | 3 |
| [artifact-freshness.js](../../src/data/contracts/artifact-freshness.js) | 2 | 3 | 있음 | 9 |
| [evidence.js](../../src/data/contracts/evidence.js) | 8 | 1 | 있음 | 12 |
| [market-snapshot.js](../../src/data/contracts/market-snapshot.js) | 2 | 1 | 있음 | 9 |
| [operations.js](../../src/data/contracts/operations.js) | 1 | 0 | — | 1 |
| [page-timeline.js](../../src/data/contracts/page-timeline.js) | 1 | 0 | 있음 | 1 |
| [reconciliation.js](../../src/data/contracts/reconciliation.js) | 0 | 1 | — | — |
| [screener.js](../../src/data/contracts/screener.js) | 54 | 5 | 있음 | 24 |
| [sec-projection.js](../../src/data/contracts/sec-projection.js) | 1 | 0 | 있음 | 3 |
| [source-kind.js](../../src/data/contracts/source-kind.js) | 8 | 0 | 있음 | 26 |
| [source-registry.js](../../src/data/contracts/source-registry.js) | 0 | 0 | — | 4 |
| [daily-chart-bars.js](../../src/data/daily-chart-bars.js) | 6 | 2 | 있음 | 4 |
| [earnings-calendar-snapshot.js](../../src/data/earnings-calendar-snapshot.js) | 2 | 2 | 있음 | 1 |
| [entity-summary.js](../../src/data/entity-summary.js) | 1 | 5 | 있음 | — |
| [evidence-store.js](../../src/data/evidence-store.js) | 1 | 2 | 있음 | 2 |
| [feedback.js](../../src/data/feedback.js) | 1 | 0 | 있음 | 1 |
| [freshness.js](../../src/data/freshness.js) | 5 | 3 | 있음 | 9 |
| [funding-chain.js](../../src/data/funding-chain.js) | 2 | 4 | 있음 | 2 |
| [learning-state-store.js](../../src/data/knowledge/learning-state-store.js) | 3 | 1 | 있음 | 1 |
| [load-capabilities.js](../../src/data/knowledge/load-capabilities.js) | 1 | 1 | 있음 | — |
| [kr-investor-flows.js](../../src/data/kr-investor-flows.js) | 4 | 3 | 있음 | — |
| [macro-calendar.js](../../src/data/macro-calendar.js) | 1 | 3 | 있음 | 2 |
| [market-snapshot-loader.js](../../src/data/market-snapshot-loader.js) | 1 | 2 | 있음 | 2 |
| [analysis.js](../../src/data/normalize/analysis.js) | 1 | 4 | 있음 | 1 |
| [entity.js](../../src/data/normalize/entity.js) | 1 | 2 | 있음 | 1 |
| [news.js](../../src/data/normalize/news.js) | 1 | 1 | 있음 | 2 |
| [portfolio.js](../../src/data/normalize/portfolio.js) | 1 | 1 | 있음 | 2 |
| [screener.js](../../src/data/normalize/screener.js) | 1 | 1 | 있음 | 6 |
| [sentiment.js](../../src/data/normalize/sentiment.js) | 1 | 3 | 있음 | 2 |
| [themes.js](../../src/data/normalize/themes.js) | 1 | 2 | 있음 | 1 |
| [on-demand-symbol.js](../../src/data/on-demand-symbol.js) | 1 | 8 | 있음 | 2 |
| [operator-note.js](../../src/data/operator-note.js) | 1 | 1 | 있음 | 1 |
| [entity.js](../../src/data/orchestrators/entity.js) | 1 | 1 | 있음 | 1 |
| [news.js](../../src/data/orchestrators/news.js) | 1 | 1 | 있음 | 2 |
| [normalized-sync.js](../../src/data/orchestrators/normalized-sync.js) | 1 | 0 | 있음 | 2 |
| [screener.js](../../src/data/orchestrators/screener.js) | 1 | 11 | 있음 | 2 |
| [sentiment.js](../../src/data/orchestrators/sentiment.js) | 1 | 2 | 있음 | 2 |
| [page-completeness.js](../../src/data/page-completeness.js) | 1 | 0 | 있음 | 1 |
| [pipeline-notices.js](../../src/data/pipeline-notices.js) | 1 | 0 | 있음 | — |
| [portfolio-assumptions.js](../../src/data/portfolio-assumptions.js) | 4 | 0 | 있음 | 1 |
| [portfolio-backup.js](../../src/data/portfolio-backup.js) | 1 | 2 | 있음 | 1 |
| [portfolio-cash.js](../../src/data/portfolio-cash.js) | 3 | 1 | 있음 | 1 |
| [portfolio-declarations-store.js](../../src/data/portfolio-declarations-store.js) | 1 | 0 | 있음 | 1 |
| [portfolio-ledger.js](../../src/data/portfolio-ledger.js) | 1 | 1 | 있음 | 1 |
| [price-store.js](../../src/data/price-store.js) | 3 | 3 | 있음 | 3 |
| [earnings.js](https://github.com/ysnle/aio-screener/blob/e4a17715db36dc9db2528dcdc3b3509af013ee09/src/data/providers/earnings.js) | 1 | 2 | 있음 | 2 |
| [entity.js](../../src/data/providers/entity.js) | 1 | 2 | 있음 | 2 |
| [live-quotes.js](../../src/data/providers/live-quotes.js) | 3 | 1 | 있음 | 1 |
| [live-symbols.js](../../src/data/providers/live-symbols.js) | 1 | 0 | 있음 | — |
| [naver-kr.js](../../src/data/providers/naver-kr.js) | 1 | 0 | 있음 | 1 |
| [naver-us.js](../../src/data/providers/naver-us.js) | 1 | 0 | 있음 | 1 |
| [news.js](../../src/data/providers/news.js) | 1 | 0 | 있음 | 2 |
| [personal-transport.js](../../src/data/providers/personal-transport.js) | 1 | 1 | 있음 | 1 |
| [portfolio.js](../../src/data/providers/portfolio.js) | 1 | 0 | 있음 | 1 |
| [proxy-transport.js](../../src/data/providers/proxy-transport.js) | 1 | 0 | 있음 | 1 |
| [publication-set.js](../../src/data/providers/publication-set.js) | 1 | 0 | 있음 | 8 |
| [quote-contract.js](../../src/data/providers/quote-contract.js) | 1 | 0 | 있음 | 4 |
| [screener.js](../../src/data/providers/screener.js) | 2 | 15 | 있음 | 4 |
| [shared-ai-transport.js](../../src/data/providers/shared-ai-transport.js) | 1 | 0 | 있음 | 2 |
| [shared-reading-request.js](../../src/data/providers/shared-reading-request.js) | 1 | 3 | 있음 | 1 |
| [telegram-direct.js](../../src/data/providers/telegram-direct.js) | 1 | 2 | 있음 | 1 |
| [themes.js](../../src/data/providers/themes.js) | 1 | 2 | 있음 | 3 |
| [yahoo-chart.js](../../src/data/providers/yahoo-chart.js) | 2 | 0 | 있음 | — |
| [api-health.js](../../src/data/quality/api-health.js) | 1 | 0 | 있음 | 1 |
| [atomic-quote.js](../../src/data/quality/atomic-quote.js) | 2 | 0 | 있음 | 2 |
| [freshness-engine.js](../../src/data/quality/freshness-engine.js) | 1 | 0 | 있음 | 1 |
| [freshness.js](../../src/data/quality/freshness.js) | 1 | 1 | 있음 | 2 |
| [quote-cross-source.js](../../src/data/quality/quote-cross-source.js) | 2 | 0 | 있음 | 1 |
| [validation-stores.js](../../src/data/quality/validation-stores.js) | 1 | 1 | 있음 | 2 |
| [quote-basis.js](../../src/data/quote-basis.js) | 4 | 2 | 있음 | 2 |
| [quote-demand.js](../../src/data/quote-demand.js) | 1 | 1 | 있음 | 2 |
| [research-reference.js](../../src/data/research-reference.js) | 5 | 3 | 있음 | 1 |
| [research-snapshots.js](../../src/data/research-snapshots.js) | 1 | 1 | 있음 | — |
| [runtime-readers.js](../../src/data/runtime-readers.js) | 2 | 14 | 있음 | 1 |
| [screener-extended.js](../../src/data/screener-extended.js) | 6 | 1 | 있음 | 5 |
| [screener-row-policy.js](../../src/data/screener-row-policy.js) | 1 | 0 | 있음 | 1 |
| [sec-fiscal-history.js](../../src/data/sec-fiscal-history.js) | 3 | 1 | 있음 | 2 |
| [briefing-schedule-input.js](../../src/data/selectors/briefing-schedule-input.js) | 2 | 0 | 있음 | 2 |
| [evidence.js](../../src/data/selectors/evidence.js) | 1 | 1 | 있음 | 1 |
| [interpretation.js](../../src/data/selectors/interpretation.js) | 37 | 7 | 있음 | 3 |
| [market-inputs.js](../../src/data/selectors/market-inputs.js) | 3 | 2 | 있음 | 3 |
| [schedule-inputs.js](../../src/data/selectors/schedule-inputs.js) | 2 | 0 | 있음 | 2 |
| [stock-lens.js](../../src/data/selectors/stock-lens.js) | 3 | 16 | 있음 | 2 |
| [theme-flow.js](../../src/data/selectors/theme-flow.js) | 5 | 3 | 있음 | 2 |
| [server-data-loader.js](../../src/data/server-data-loader.js) | 1 | 3 | 있음 | 2 |
| [server-data.js](../../src/data/server-data.js) | 1 | 1 | 있음 | 2 |
| [server-investigation.js](../../src/data/server-investigation.js) | 2 | 1 | 있음 | — |
| [server-macro.js](../../src/data/server-macro.js) | 1 | 1 | 있음 | 2 |
| [server-market-analysis.js](../../src/data/server-market-analysis.js) | 1 | 1 | 있음 | 2 |
| [server-screen-readings.js](../../src/data/server-screen-readings.js) | 2 | 3 | 있음 | 1 |
| [settled-daily-bars.js](../../src/data/settled-daily-bars.js) | 7 | 3 | 있음 | 4 |
| [shared-artifacts.js](../../src/data/shared-artifacts.js) | 57 | 1 | 있음 | 3 |
| [shell-prefs.js](../../src/data/shell-prefs.js) | 1 | 0 | 있음 | — |
| [stock-subject-store.js](../../src/data/stock-subject-store.js) | 1 | 0 | 있음 | 1 |
| [us-listings.js](../../src/data/us-listings.js) | 3 | 3 | 있음 | — |
| [watchlist-store.js](../../src/data/watchlist-store.js) | 3 | 0 | 있음 | 1 |

### legacy

| 모듈 | 직접 소비자 수 | 직접 임포트 수 | bootstrap 경로 | Node 내부 호출 검사 수 |
| --- | --- | --- | --- | --- |
| [compatibility-facade.js](../../src/legacy/compatibility-facade.js) | 1 | 4 | 있음 | 1 |
| [market-snapshot-bridge.js](../../src/legacy/market-snapshot-bridge.js) | 1 | 0 | 있음 | 2 |

### platform

| 모듈 | 직접 소비자 수 | 직접 임포트 수 | bootstrap 경로 | Node 내부 호출 검사 수 |
| --- | --- | --- | --- | --- |
| [clock.js](../../src/platform/clock.js) | 1 | 0 | 있음 | 1 |
| [http.js](../../src/platform/http.js) | 4 | 0 | 있음 | 3 |
| [lifecycle.js](../../src/platform/lifecycle.js) | 17 | 0 | 있음 | 3 |
| [route-hash.js](../../src/platform/route-hash.js) | 3 | 0 | 있음 | 2 |
| [storage.js](../../src/platform/storage.js) | 6 | 0 | 있음 | 3 |
| [with-timeout.js](../../src/platform/with-timeout.js) | 1 | 0 | 있음 | — |

### state

| 모듈 | 직접 소비자 수 | 직접 임포트 수 | bootstrap 경로 | Node 내부 호출 검사 수 |
| --- | --- | --- | --- | --- |
| [memoize.js](../../src/state/memoize.js) | 9 | 0 | 있음 | 1 |
| [analysis.js](../../src/state/selectors/analysis.js) | 1 | 0 | 있음 | 1 |
| [entity.js](../../src/state/selectors/entity.js) | 1 | 0 | 있음 | — |
| [news.js](../../src/state/selectors/news.js) | 4 | 0 | 있음 | 2 |
| [portfolio.js](../../src/state/selectors/portfolio.js) | 2 | 0 | 있음 | — |
| [screener.js](../../src/state/selectors/screener.js) | 5 | 0 | 있음 | 1 |
| [sentiment.js](../../src/state/selectors/sentiment.js) | 2 | 1 | 있음 | 2 |
| [themes.js](../../src/state/selectors/themes.js) | 4 | 0 | 있음 | 2 |
| [analysis.js](../../src/state/slices/analysis.js) | 2 | 0 | 있음 | 1 |
| [entity.js](../../src/state/slices/entity.js) | 2 | 0 | 있음 | 1 |
| [news.js](../../src/state/slices/news.js) | 2 | 0 | 있음 | 2 |
| [portfolio.js](../../src/state/slices/portfolio.js) | 2 | 0 | 있음 | 1 |
| [screener.js](../../src/state/slices/screener.js) | 2 | 0 | 있음 | 2 |
| [sentiment.js](../../src/state/slices/sentiment.js) | 2 | 0 | 있음 | 2 |
| [themes.js](../../src/state/slices/themes.js) | 2 | 0 | 있음 | 2 |
| [store.js](../../src/state/store.js) | 1 | 0 | 있음 | 2 |

### storage

| 모듈 | 직접 소비자 수 | 직접 임포트 수 | bootstrap 경로 | Node 내부 호출 검사 수 |
| --- | --- | --- | --- | --- |
| [financial-security.js](../../src/storage/financial-security.js) | 2 | 1 | 있음 | 1 |
| [news-cache.js](../../src/storage/news-cache.js) | 1 | 0 | 있음 | 1 |
| [screener-runs.js](../../src/storage/screener-runs.js) | 1 | 0 | 있음 | — |
| [subject-readings.js](../../src/storage/subject-readings.js) | 1 | 0 | 있음 | — |
| [vault-crypto.js](../../src/storage/vault-crypto.js) | 1 | 0 | 있음 | 1 |

### ui

| 모듈 | 직접 소비자 수 | 직접 임포트 수 | bootstrap 경로 | Node 내부 호출 검사 수 |
| --- | --- | --- | --- | --- |
| [classic-actions.js](../../src/ui/actions/classic-actions.js) | 1 | 0 | 있음 | — |
| [dispatcher.js](../../src/ui/actions/dispatcher.js) | 1 | 1 | — | 1 |
| [entry.js](../../src/ui/actions/entry.js) | 0 | 1 | — | — |
| [registry.js](../../src/ui/actions/registry.js) | 12 | 1 | 있음 | 1 |
| [announce.js](../../src/ui/behaviors/announce.js) | 1 | 0 | 있음 | 1 |
| [focus-continuity.js](../../src/ui/behaviors/focus-continuity.js) | 1 | 0 | 있음 | 1 |
| [layers.js](../../src/ui/behaviors/layers.js) | 8 | 0 | 있음 | 2 |
| [listbox.js](../../src/ui/behaviors/listbox.js) | 2 | 0 | 있음 | 1 |
| [master-detail.js](../../src/ui/behaviors/master-detail.js) | 1 | 0 | 있음 | 1 |
| [roving.js](../../src/ui/behaviors/roving.js) | 1 | 0 | 있음 | 1 |
| [toast.js](../../src/ui/behaviors/toast.js) | 1 | 0 | 있음 | 1 |
| [answer-links.js](../../src/ui/chat/answer-links.js) | 2 | 2 | 있음 | 1 |
| [answer-markdown.js](../../src/ui/chat/answer-markdown.js) | 1 | 1 | 있음 | 1 |
| [panel.js](../../src/ui/chat/panel.js) | 1 | 7 | 있음 | — |
| [ai-answer-visuals.js](../../src/ui/components/ai-answer-visuals.js) | 1 | 17 | 있음 | — |
| [ai-chain-flow.js](../../src/ui/components/ai-chain-flow.js) | 1 | 21 | 있음 | 1 |
| [ai-chip-fold.js](../../src/ui/components/ai-chip-fold.js) | 1 | 0 | 있음 | 1 |
| [ai-funding-chain.js](../../src/ui/components/ai-funding-chain.js) | 3 | 6 | 있음 | 1 |
| [ai-profile.js](../../src/ui/components/ai-profile.js) | 1 | 6 | 있음 | 1 |
| [ask-row.js](../../src/ui/components/ask-row.js) | 6 | 0 | 있음 | — |
| [breadth-board.js](../../src/ui/components/breadth-board.js) | 1 | 22 | 있음 | 1 |
| [briefing-day.js](../../src/ui/components/briefing-day.js) | 1 | 12 | 있음 | — |
| [briefing-read.js](../../src/ui/components/briefing-read.js) | 1 | 23 | 있음 | 1 |
| [briefing-report.js](../../src/ui/components/briefing-report.js) | 1 | 10 | 있음 | — |
| [cause-board.js](../../src/ui/components/cause-board.js) | 2 | 2 | 있음 | — |
| [channel-data.js](../../src/ui/components/channel-data.js) | 1 | 2 | 있음 | 1 |
| [chart-request.js](../../src/ui/components/chart-request.js) | 6 | 0 | 있음 | — |
| [chat-consent-choices.js](../../src/ui/components/chat-consent-choices.js) | 1 | 0 | 있음 | — |
| [chat-run-status.js](../../src/ui/components/chat-run-status.js) | 1 | 3 | 있음 | 2 |
| [chat-sessions.js](../../src/ui/components/chat-sessions.js) | 1 | 3 | 있음 | 2 |
| [color-theme.js](../../src/ui/components/color-theme.js) | 3 | 0 | 있음 | — |
| [company-analysis.js](../../src/ui/components/company-analysis.js) | 1 | 12 | 있음 | — |
| [company-overview.js](../../src/ui/components/company-overview.js) | 1 | 7 | 있음 | 1 |
| [correction-base-rate.js](../../src/ui/components/correction-base-rate.js) | 1 | 6 | 있음 | — |
| [daily-loop.js](../../src/ui/components/daily-loop.js) | 1 | 11 | 있음 | 1 |
| [data-state.js](../../src/ui/components/data-state.js) | 14 | 0 | 있음 | 1 |
| [data-status-surface.js](../../src/ui/components/data-status-surface.js) | 1 | 0 | 있음 | 1 |
| [decision-frame.js](../../src/ui/components/decision-frame.js) | 2 | 3 | 있음 | — |
| [distribution-strip.js](../../src/ui/components/distribution-strip.js) | 1 | 10 | 있음 | — |
| [dom.js](../../src/ui/components/dom.js) | 81 | 0 | 있음 | 6 |
| [earnings-calendar.js](../../src/ui/components/earnings-calendar.js) | 1 | 3 | 있음 | 1 |
| [empty-state.js](../../src/ui/components/empty-state.js) | 3 | 0 | 있음 | 1 |
| [event-briefs.js](../../src/ui/components/event-briefs.js) | 3 | 13 | 있음 | — |
| [evidence-table.js](../../src/ui/components/evidence-table.js) | 2 | 6 | 있음 | — |
| [fall-bars.js](../../src/ui/components/fall-bars.js) | 2 | 1 | 있음 | 1 |
| [feedback-form.js](../../src/ui/components/feedback-form.js) | 2 | 3 | 있음 | 1 |
| [figures.js](../../src/ui/components/figures.js) | 3 | 3 | 있음 | — |
| [fiscal-read.js](../../src/ui/components/fiscal-read.js) | 5 | 23 | 있음 | 1 |
| [freshness-badge.js](../../src/ui/components/freshness-badge.js) | 1 | 3 | 있음 | — |
| [fundamental-analysis-cards.js](../../src/ui/components/fundamental-analysis-cards.js) | 1 | 13 | 있음 | — |
| [fundamental-analysis-lazy.js](../../src/ui/components/fundamental-analysis-lazy.js) | 1 | 2 | 있음 | — |
| [fundamental-search.js](../../src/ui/components/fundamental-search.js) | 1 | 0 | 있음 | — |
| [gauge-bar.js](../../src/ui/components/gauge-bar.js) | 3 | 1 | 있음 | — |
| [guide-chapters.js](../../src/ui/components/guide-chapters.js) | 2 | 0 | 있음 | 1 |
| [home-ahead.js](../../src/ui/components/home-ahead.js) | 1 | 4 | 있음 | 1 |
| [home-day.js](../../src/ui/components/home-day.js) | 2 | 11 | 있음 | 1 |
| [home-index-strip.js](../../src/ui/components/home-index-strip.js) | 1 | 5 | 있음 | 1 |
| [home-kpi-trend.js](../../src/ui/components/home-kpi-trend.js) | 1 | 3 | 있음 | 1 |
| [home-regime.js](../../src/ui/components/home-regime.js) | 2 | 14 | 있음 | — |
| [home-status-surface.js](../../src/ui/components/home-status-surface.js) | 1 | 1 | 있음 | 1 |
| [home-vix.js](../../src/ui/components/home-vix.js) | 2 | 5 | 있음 | 1 |
| [index-earnings.js](../../src/ui/components/index-earnings.js) | 1 | 10 | 있음 | 1 |
| [indicator-face.js](../../src/ui/components/indicator-face.js) | 33 | 2 | 있음 | 3 |
| [input-check.js](../../src/ui/components/input-check.js) | 4 | 2 | 있음 | 1 |
| [knowledge-arrival.js](../../src/ui/components/knowledge-arrival.js) | 6 | 1 | 있음 | 1 |
| [korea-participation.js](../../src/ui/components/korea-participation.js) | 1 | 9 | 있음 | — |
| [kr-theme-progressive.js](../../src/ui/components/kr-theme-progressive.js) | 1 | 0 | 있음 | 1 |
| [krw-read.js](../../src/ui/components/krw-read.js) | 1 | 5 | 있음 | — |
| [lazy-fold.js](../../src/ui/components/lazy-fold.js) | 2 | 0 | 있음 | — |
| [live-quote-sinks.js](../../src/ui/components/live-quote-sinks.js) | 2 | 2 | 있음 | 1 |
| [macro-board.js](../../src/ui/components/macro-board.js) | 2 | 42 | 있음 | 1 |
| [macro-chapters.js](../../src/ui/components/macro-chapters.js) | 1 | 14 | 있음 | 1 |
| [macro-crossroads.js](../../src/ui/components/macro-crossroads.js) | 8 | 17 | 있음 | — |
| [market-candles.js](../../src/ui/components/market-candles.js) | 1 | 11 | 있음 | — |
| [market-guide.js](../../src/ui/components/market-guide.js) | 1 | 8 | 있음 | — |
| [market-investigation.js](../../src/ui/components/market-investigation.js) | 1 | 4 | 있음 | — |
| [market-narratives.js](../../src/ui/components/market-narratives.js) | 1 | 10 | 있음 | — |
| [market-regime.js](../../src/ui/components/market-regime.js) | 1 | 30 | 있음 | — |
| [market-story.js](../../src/ui/components/market-story.js) | 7 | 26 | 있음 | 1 |
| [market-structure.js](../../src/ui/components/market-structure.js) | 1 | 4 | 있음 | 1 |
| [market-temperature.js](../../src/ui/components/market-temperature.js) | 2 | 9 | 있음 | 1 |
| [market-timeline.js](../../src/ui/components/market-timeline.js) | 1 | 5 | 있음 | — |
| [move-news.js](../../src/ui/components/move-news.js) | 5 | 5 | 있음 | — |
| [news-controls.js](../../src/ui/components/news-controls.js) | 2 | 0 | 있음 | 2 |
| [news-progress.js](../../src/ui/components/news-progress.js) | 1 | 0 | 있음 | 1 |
| [node-graph.js](../../src/ui/components/node-graph.js) | 2 | 0 | 있음 | — |
| [page-flow.js](../../src/ui/components/page-flow.js) | 14 | 0 | 있음 | 1 |
| [page-sources.js](../../src/ui/components/page-sources.js) | 1 | 3 | 있음 | 1 |
| [pick-list.js](../../src/ui/components/pick-list.js) | 3 | 1 | 있음 | — |
| [pipeline-status.js](../../src/ui/components/pipeline-status.js) | 1 | 2 | 있음 | — |
| [popover.js](../../src/ui/components/popover.js) | 3 | 1 | 있음 | 1 |
| [portfolio-backtest-lab.js](../../src/ui/components/portfolio-backtest-lab.js) | 1 | 2 | 있음 | 1 |
| [portfolio-checklist.js](../../src/ui/components/portfolio-checklist.js) | 1 | 15 | 있음 | 1 |
| [portfolio-exposure-bar.js](../../src/ui/components/portfolio-exposure-bar.js) | 1 | 1 | 있음 | 1 |
| [portfolio-exposure.js](../../src/ui/components/portfolio-exposure.js) | 1 | 3 | 있음 | 1 |
| [portfolio-move-cause.js](../../src/ui/components/portfolio-move-cause.js) | 1 | 2 | 있음 | — |
| [portfolio-plan-check.js](../../src/ui/components/portfolio-plan-check.js) | 1 | 0 | 있음 | 1 |
| [portfolio-read.js](../../src/ui/components/portfolio-read.js) | 2 | 21 | 있음 | 1 |
| [portfolio-risk-metrics.js](../../src/ui/components/portfolio-risk-metrics.js) | 1 | 3 | 있음 | 1 |
| [portfolio-shell-controls.js](../../src/ui/components/portfolio-shell-controls.js) | 1 | 0 | 있음 | 1 |
| [portfolio-value-trend.js](../../src/ui/components/portfolio-value-trend.js) | 1 | 11 | 있음 | 1 |
| [portfolio-watchlist.js](../../src/ui/components/portfolio-watchlist.js) | 1 | 2 | 있음 | 1 |
| [principle-link.js](../../src/ui/components/principle-link.js) | 5 | 2 | 있음 | — |
| [rate-hub.js](../../src/ui/components/rate-hub.js) | 1 | 6 | 있음 | — |
| [rebound-track.js](../../src/ui/components/rebound-track.js) | 1 | 8 | 있음 | 1 |
| [refresh-progress.js](../../src/ui/components/refresh-progress.js) | 1 | 0 | 있음 | 1 |
| [regime-radar.js](../../src/ui/components/regime-radar.js) | 1 | 3 | 있음 | — |
| [release-zone-bar.js](../../src/ui/components/release-zone-bar.js) | 3 | 3 | 있음 | — |
| [research-reference.js](../../src/ui/components/research-reference.js) | 3 | 5 | 있음 | 1 |
| [research-snapshots.js](../../src/ui/components/research-snapshots.js) | 2 | 1 | 있음 | — |
| [responsive-shell.js](../../src/ui/components/responsive-shell.js) | 1 | 2 | 있음 | 1 |
| [rrg-view.js](../../src/ui/components/rrg-view.js) | 1 | 0 | 있음 | 1 |
| [screen-reading.js](../../src/ui/components/screen-reading.js) | 6 | 4 | 있음 | — |
| [screener-ai-conditions.js](../../src/ui/components/screener-ai-conditions.js) | 1 | 2 | 있음 | — |
| [screener-cash.js](../../src/ui/components/screener-cash.js) | 1 | 3 | 있음 | — |
| [screener-fmp-status.js](../../src/ui/components/screener-fmp-status.js) | 1 | 0 | 있음 | 1 |
| [screener-read.js](../../src/ui/components/screener-read.js) | 2 | 7 | 있음 | 1 |
| [screener-validation.js](../../src/ui/components/screener-validation.js) | 2 | 8 | 있음 | 2 |
| [scroll-cue.js](../../src/ui/components/scroll-cue.js) | 2 | 0 | 있음 | — |
| [section-frame.js](../../src/ui/components/section-frame.js) | 21 | 2 | 있음 | 1 |
| [sector-map.js](../../src/ui/components/sector-map.js) | 1 | 6 | 있음 | — |
| [sector-moves.js](../../src/ui/components/sector-moves.js) | 1 | 6 | 있음 | — |
| [sentiment-board.js](../../src/ui/components/sentiment-board.js) | 1 | 24 | 있음 | — |
| [session-lag.js](../../src/ui/components/session-lag.js) | 5 | 2 | 있음 | 2 |
| [session-lean.js](../../src/ui/components/session-lean.js) | 2 | 9 | 있음 | 1 |
| [setup-board-view.js](../../src/ui/components/setup-board-view.js) | 3 | 10 | 있음 | 1 |
| [shell-overlays.js](../../src/ui/components/shell-overlays.js) | 1 | 0 | 있음 | 1 |
| [sidebar-toggle.js](../../src/ui/components/sidebar-toggle.js) | 1 | 1 | 있음 | — |
| [signed-bar.js](../../src/ui/components/signed-bar.js) | 16 | 0 | 있음 | 1 |
| [stock-chart-coach.js](../../src/ui/components/stock-chart-coach.js) | 1 | 15 | 있음 | — |
| [stock-chart-compare.js](../../src/ui/components/stock-chart-compare.js) | 1 | 6 | 있음 | 1 |
| [stock-chart-controls.js](../../src/ui/components/stock-chart-controls.js) | 4 | 2 | 있음 | 1 |
| [stock-chart-drawings.js](../../src/ui/components/stock-chart-drawings.js) | 2 | 5 | 있음 | — |
| [stock-chart-layers.js](../../src/ui/components/stock-chart-layers.js) | 2 | 4 | 있음 | 1 |
| [stock-chart-mtf.js](../../src/ui/components/stock-chart-mtf.js) | 1 | 2 | 있음 | — |
| [stock-chart-strategies.js](../../src/ui/components/stock-chart-strategies.js) | 1 | 3 | 있음 | — |
| [stock-chart.js](../../src/ui/components/stock-chart.js) | 3 | 31 | 있음 | 1 |
| [stock-lens-cards.js](../../src/ui/components/stock-lens-cards.js) | 2 | 7 | 있음 | — |
| [story-tie.js](../../src/ui/components/story-tie.js) | 4 | 5 | 있음 | — |
| [story-weight.js](../../src/ui/components/story-weight.js) | 2 | 1 | 있음 | — |
| [stress-outcomes.js](../../src/ui/components/stress-outcomes.js) | 1 | 12 | 있음 | — |
| [subject-reading.js](../../src/ui/components/subject-reading.js) | 3 | 7 | 있음 | — |
| [svg-label-dodge.js](../../src/ui/components/svg-label-dodge.js) | 1 | 0 | 있음 | — |
| [term-marks.js](../../src/ui/components/term-marks.js) | 1 | 2 | 있음 | 1 |
| [term-tooltip.js](../../src/ui/components/term-tooltip.js) | 2 | 1 | 있음 | 1 |
| [theme-playbook-view.js](../../src/ui/components/theme-playbook-view.js) | 3 | 32 | 있음 | 2 |
| [theme-playbook.js](../../src/ui/components/theme-playbook.js) | 4 | 1 | 있음 | — |
| [theme-strength.js](../../src/ui/components/theme-strength.js) | 2 | 16 | 있음 | — |
| [ticker-context.js](../../src/ui/components/ticker-context.js) | 1 | 13 | 있음 | — |
| [ticker-start.js](../../src/ui/components/ticker-start.js) | 1 | 3 | 있음 | 2 |
| [ticker-year-line.js](../../src/ui/components/ticker-year-line.js) | 1 | 6 | 있음 | — |
| [trend-chart.js](../../src/ui/components/trend-chart.js) | 9 | 3 | 있음 | 1 |
| [value-basis.js](../../src/ui/components/value-basis.js) | 1 | 4 | 있음 | 1 |
| [html.js](../../src/ui/html.js) | 9 | 0 | 있음 | 1 |
| [ai-map-view.js](../../src/ui/knowledge/ai-map-view.js) | 1 | 7 | 있음 | — |
| [analysis-frames.js](../../src/ui/knowledge/analysis-frames.js) | 4 | 3 | 있음 | — |
| [capability-loader.js](../../src/ui/knowledge/capability-loader.js) | 2 | 1 | 있음 | 1 |
| [concepts-view.js](../../src/ui/knowledge/concepts-view.js) | 1 | 10 | 있음 | — |
| [current-observations.js](../../src/ui/knowledge/current-observations.js) | 3 | 4 | 있음 | 1 |
| [glossary-bridge.js](../../src/ui/knowledge/glossary-bridge.js) | 4 | 8 | 있음 | 1 |
| [glossary-modal.js](../../src/ui/knowledge/glossary-modal.js) | 1 | 2 | 있음 | 1 |
| [industry-view.js](../../src/ui/knowledge/industry-view.js) | 1 | 11 | 있음 | — |
| [knowledge-search.js](../../src/ui/knowledge/knowledge-search.js) | 2 | 2 | 있음 | 1 |
| [learning-controls.js](../../src/ui/knowledge/learning-controls.js) | 2 | 0 | 있음 | — |
| [managers-view.js](../../src/ui/knowledge/managers-view.js) | 1 | 3 | 있음 | — |
| [reference-curriculum.js](../../src/ui/knowledge/reference-curriculum.js) | 1 | 1 | 있음 | — |
| [research-shell.js](../../src/ui/knowledge/research-shell.js) | 4 | 8 | 있음 | 1 |
| [safe-external-link.js](../../src/ui/knowledge/safe-external-link.js) | 7 | 0 | 있음 | — |
| [supplied-material-bridge.js](../../src/ui/knowledge/supplied-material-bridge.js) | 11 | 1 | 있음 | 1 |
| [theme-stage-links.js](../../src/ui/knowledge/theme-stage-links.js) | 2 | 3 | 있음 | — |
| [command-search.js](../../src/ui/navigation/command-search.js) | 1 | 8 | 있음 | 1 |
| [knowledge-route-state.js](../../src/ui/navigation/knowledge-route-state.js) | 14 | 2 | 있음 | 1 |
| [open-signal-axis.js](../../src/ui/navigation/open-signal-axis.js) | 1 | 0 | 있음 | — |
| [page-views.js](../../src/ui/navigation/page-views.js) | 1 | 0 | 있음 | 1 |
| [research-handoff.js](../../src/ui/navigation/research-handoff.js) | 9 | 0 | 있음 | 1 |
| [route-hubs.js](../../src/ui/navigation/route-hubs.js) | 8 | 1 | 있음 | 4 |
| [screen-shortcuts.js](../../src/ui/navigation/screen-shortcuts.js) | 1 | 2 | 있음 | 1 |
| [scroll-memory.js](../../src/ui/navigation/scroll-memory.js) | 1 | 0 | 있음 | 1 |
| [section-index.js](../../src/ui/navigation/section-index.js) | 4 | 0 | 있음 | — |
| [theme-detail.js](../../src/ui/navigation/theme-detail.js) | 7 | 1 | 있음 | 1 |
| [analysis.js](../../src/ui/pages/analysis.js) | 1 | 18 | 있음 | 2 |
| [atlas.js](../../src/ui/pages/atlas.js) | 1 | 20 | 있음 | — |
| [charts.js](../../src/ui/pages/charts.js) | 1 | 19 | 있음 | — |
| [entity.js](../../src/ui/pages/entity.js) | 1 | 48 | 있음 | 1 |
| [guide.js](../../src/ui/pages/guide.js) | 2 | 7 | 있음 | — |
| [market.js](../../src/ui/pages/market.js) | 1 | 15 | 있음 | — |
| [masters-views.js](../../src/ui/pages/masters-views.js) | 1 | 7 | 있음 | — |
| [masters.js](../../src/ui/pages/masters.js) | 1 | 12 | 있음 | — |
| [news.js](../../src/ui/pages/news.js) | 1 | 30 | 있음 | 1 |
| [portfolio.js](../../src/ui/pages/portfolio.js) | 1 | 27 | 있음 | 1 |
| [principles.js](../../src/ui/pages/principles.js) | 1 | 11 | 있음 | — |
| [screener.js](../../src/ui/pages/screener.js) | 1 | 3 | 있음 | — |
| [filters.js](../../src/ui/pages/screener/filters.js) | 5 | 14 | 있음 | 4 |
| [inspector.js](../../src/ui/pages/screener/inspector.js) | 1 | 17 | 있음 | 1 |
| [model.js](../../src/ui/pages/screener/model.js) | 8 | 17 | 있음 | 4 |
| [page.js](../../src/ui/pages/screener/page.js) | 1 | 17 | 있음 | 1 |
| [table.js](../../src/ui/pages/screener/table.js) | 2 | 29 | 있음 | 2 |
| [validation-tab.js](../../src/ui/pages/screener/validation-tab.js) | 2 | 20 | 있음 | 1 |
| [views.js](../../src/ui/pages/screener/views.js) | 1 | 1 | 있음 | 1 |
| [workbench.js](../../src/ui/pages/screener/workbench.js) | 1 | 8 | 있음 | 1 |
| [sentiment.js](../../src/ui/pages/sentiment.js) | 1 | 10 | 있음 | — |
| [themes.js](../../src/ui/pages/themes.js) | 1 | 19 | 있음 | — |
| [detail.js](../../src/ui/pages/themes/detail.js) | 2 | 26 | 있음 | — |
| [rrg.js](../../src/ui/pages/themes/rrg.js) | 3 | 11 | 있음 | 1 |
| [sectors.js](../../src/ui/pages/themes/sectors.js) | 1 | 21 | 있음 | 1 |
| [shared.js](../../src/ui/pages/themes/shared.js) | 3 | 1 | 있음 | — |
| [ask-panel.js](../../src/ui/panels/ask-panel.js) | 1 | 1 | 있음 | 1 |
| [connections.js](../../src/ui/panels/connections.js) | 1 | 3 | 있음 | 1 |
| [portfolio-base-values.js](../../src/ui/panels/portfolio-base-values.js) | 1 | 1 | 있음 | — |
| [portfolio-cash-entry.js](../../src/ui/panels/portfolio-cash-entry.js) | 2 | 1 | 있음 | 1 |
| [portfolio-declarations.js](../../src/ui/panels/portfolio-declarations.js) | 1 | 1 | 있음 | 1 |
| [portfolio-duplicate-holding.js](../../src/ui/panels/portfolio-duplicate-holding.js) | 1 | 2 | 있음 | — |
| [portfolio-rf-fill.js](../../src/ui/panels/portfolio-rf-fill.js) | 1 | 2 | 있음 | — |
| [portfolio-risk-input.js](../../src/ui/panels/portfolio-risk-input.js) | 1 | 4 | 있음 | 1 |
| [portfolio-stress.js](../../src/ui/panels/portfolio-stress.js) | 1 | 4 | 있음 | 1 |
| [portfolio-trade-journal.js](../../src/ui/panels/portfolio-trade-journal.js) | 2 | 4 | 있음 | — |
