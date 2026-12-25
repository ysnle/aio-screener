---
generated_by: scripts/generate-workspace-state.mjs
generated_from_build: 2026-12-24T21:52:00+09:00
auto_refresh: true
last_verified: 2026-12-24
---

# AIO Current State

이 문서는 저장소에서 생성되는 현재 작업 기준선이다. 직접 편집하지 말고 `node scripts/generate-workspace-state.mjs --write`를 실행한다. Git HEAD·dirty 상태·live 배포 상태는 세션마다 달라지므로 이 파일에 고정하지 않는다.

## Application

- Version: `v61.18`
- Architecture: `hybrid-static-shell-native-esm`
- Active routes: 20 (source: `architecture/route-owners.json`)
- App shell: 4,759 lines / 368,698 bytes

| Source | Lines | Bytes |
|---|---:|---:|
| `index.html` | 4,759 | 368,698 |
| `js/aio-core.js` | 9,010 | 561,330 |
| `js/aio-data.js` | 4,033 | 279,322 |
| `js/aio-ui.js` | 1,041 | 58,402 |
| `src/ui/chat/panel.js` | 2,435 | 177,891 |
| `js/aio-tests.js` | 5,375 | 427,222 |
| `js/aio-glossary.js` | 430 | 125,984 |

## Workspace

- Context documents: 32; use the AGENTS.md routing table to select references.
- Skills: 8; command wrappers: 10; agent profiles: 4.
- Workflows: 18; CI scripts: 226.
- Ledgers: latest rule R756; latest postmortem P3128; open QA 106 unique IDs (106 rows, 0 explicitly superseded).
- Canonical skills: `.claude/skills`; Codex mirror: `.agents/skills`.

## Knowledge Boundary

- Runtime status: `REFERENCE_PROGRESS_ONLY`.
- 455 units: 228 researched, 59 in progress, 168 research required; 160 articles.
- Human review complete: `false`; publication ready: `false`.
- These counts are structural/runtime evidence, not semantic or investment certification.

## Operations Boundary

- Repository operations artifact status is **not pinned here**: `overall` is derived from the latest refresh's freshness and changes on every data commit, so pinning it turned every scheduled refresh into a preflight failure (P1160). Read `public-data/operations-status.json` — its refresh timestamp, data revision and this status are all data-refresh-scoped (R603).
- Public stage: `RESEARCH_BETA_CONDITIONAL`; promotion decision: `BLOCKED_UNTIL_OPERATOR_CRITERIA_CLOSE`.
- Live deployment, provider health, and edge headers must be measured by live gates. Never infer them from this file.

## Read Policy

1. Consult this file for workspace facts; the routing table in `AGENTS.md` names what each task reads next. Reuse unchanged context.
2. For defects or policy questions search `RULES.md`, `BUG-POSTMORTEM.md`, `QA-CHECKLIST.md`, and `KNOWLEDGE-BASE.md` for matching IDs/terms; do not load the full ledgers by default.
3. Use `CONTEXT-CATALOG.json` to locate current handoffs and historical snapshots.
4. Re-run `node scripts/ci-workspace-contract-check.mjs` whenever docs, skills, agents, hooks, or workflows change.
