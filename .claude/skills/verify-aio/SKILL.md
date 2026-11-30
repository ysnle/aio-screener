---
name: verify-aio
description: Drive the local AIO Screener web UI like a user (8 screens / 20 routes, glossary, AI panel, shell) with Playwright and capture proof; also checks route-owners surfaces against the live DOM. Use to prove a UI change works in the real app.
---

## AIO Skill Operating Contract

Follow `.claude/skills/_shared/operating-contract.md`; reuse it if already read. This skill proves user-visible behavior; it does not replace `post-edit-qa` gates.

## Reference Loading Map

- Read `features/README.md` first (baseline, conventions, proof rules, index), then only the feature files the change touches.
- CLI: `scripts/verify-aio.mjs`. Lifecycle in `scripts/lib/instance.mjs`, shared waits/runner in `scripts/lib/drive.mjs`, one driver per map file in `scripts/features/<id>.mjs` (first line `// Map: features/<id>.md`).
- All commands below run from the repo root as `node .claude/skills/verify-aio/scripts/verify-aio.mjs <command>`.

## Launch

`launch [--port 8791]` starts `scripts/start-local-node.mjs` detached on `127.0.0.1:<port>` (default 8791, so the `aio-node` preview on 8765 is untouched), writes `<os tmp>/aio-verify/<port>/state.json`, then runs doctor. Ready = log line `AIO local server` plus doctor OK; each drive also waits for `window.showPage` and a `.page.active`. No build or seed step: the checkout's `public-data/` is the data. A port held by a pid this harness did not start is refused.

## Doctor

`doctor [--port]` is read-only: state file, our pid alive, the port's listener is our pid, served `version.json` = checkout, `/index.html` title `AIO Screener <version>` plus main navigation. Run it before the first drive and after any failed drive; `drive` and `registry` refuse to start on a failed doctor.

## Check (static, no browser)

`check` enforces the map contract: every `features/<id>.md` has `scripts/features/<id>.mjs` and vice versa, the README indexes every map file, each map keeps the four H2s, and each driver names its map. Run it after any map or driver edit.

## Drive

`drive <feature|all> [--viewport desktop|tablet|phone] [--run <id>] [--send-ai]`; `list` prints ids (`ai-panel charts glossary learn macro market portfolio screener shell stock themes today`).

- Each feature runs in a fresh Chromium context (service workers blocked, empty storage) that is closed afterwards.
- Handles are user-facing: sidebar `.nav-item[role=button]` by label, hub tabs `#aio-hub-tabs button.aio-hub-tab` by label, then ids and aria-labels. `--viewport phone` (390x844) and `--viewport tablet` (iPad portrait 820x1180) open the sidebar through the hamburger; desktop and phone runs alone do not certify the iPad layout.
- `expectText` never accepts loading copy (`—`, `판정 대기`, `…불러오는 중입니다.`); prefer element ids over page text length.
- `--send-ai` is the only path that can spend the shared AI budget; locally the Worker is unreachable, so the AI drive proves the free degraded path instead.

## Registry

`registry [--run <id>]` checks each route's active destination, including aliases, and looks for declared `nativePrimarySurface`/`nativeSecondarySurface` selectors in the DOM. The summary gives route entrances, matching declarations, undeclared routes and drift. Feature drives prove visibility and interaction. The static twin is the surface-exists block in `scripts/ci-architecture-contract-check.mjs` (R704).

## Evidence

- `_artifacts/verify-aio/<run>/<feature>-<viewport>/` (git-ignored): a screenshot per step, `final.aria.yml`, `report.json` (action and observed state per step, uncaught errors, unexpected console errors, CORS/network-noise count, local 4xx/5xx); `summary-<viewport>.json` and `registry.json` beside them.
- FAIL = a failed step, any uncaught page error, or any local 4xx/5xx. Console errors are classified on full text; CORS rejections of external providers are expected on 127.0.0.1 and only counted.
- Proof standard: real user path, never internal setters; action plus resulting state; side effects from a second view (portfolio storage, theme persistence); `—` is honest missing data, never a verified number.

## Cleanup

`cleanup [--port]` kills only the pid in the state file (`taskkill /T` on Windows), deletes the state dir, prints remaining listeners, and never touches `_artifacts/verify-aio/`. Never kill node by process name.

## Boundaries

- 127.0.0.1 is not allowed by the shared Worker or quote providers (CORS): live quotes, AI answers and provider refreshes show their degraded state locally. Claims about them need the Pages origin and the `post-edit-qa` external tier.

## Upkeep (keeping the map honest)

Run when screens change or on request; edit only this skill's directory, then `node scripts/sync-agent-skills.mjs`. Outcome is one of clean / changed (one local batch) / blocked (say what blocked it).

1. `check` for index hygiene.
2. One read-only subagent per `features/<id>.md` explains the feature from source and flags drift with file citations; it never drives the app or edits. Then look for user-facing surfaces missing from the map (a concrete source path is required to call one missing).
3. Live pass, even when source looks clean: `doctor`, `drive all` on desktop, `--viewport tablet` and `--viewport phone`, then `registry`; doctor again after any failed drive; evidence must survive `cleanup`.
4. Triage: a wrong description is map drift (fix the map); working behaviour the harness cannot drive is a harness gap (fix the driver); broken app behaviour is a product defect (report it, never paper over it in the map).

A new feature gets `features/<id>.md` with the four H2s (`Sub-features`, `How to get to it (user POV)`, `Driving it with <harness>`, `Gotchas`), an index line in `features/README.md` and its driver `scripts/features/<id>.mjs`. Prove a new or changed driver once end to end (launch, doctor, drive, cleanup, evidence still present). A journey whose precondition the data lacks reports a failure with the reason in `Gotchas`; never weaken it to pass.
