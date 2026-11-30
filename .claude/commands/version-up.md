# /version-up

Use the project script for version synchronization.

## Required Workflow

1. Choose the next monotonically increasing version (R475; R2 is superseded): `v{major}.{patch}` with the canonical form enforced by `bump-version.mjs`; two-digit patches are valid.
2. Run `node scripts/bump-version.mjs vX.Y` with the bundled Node runtime when `node` is not on PATH.
3. Write the change summary through `record-fix` (below): it writes `version.json.note` and the CHANGELOG bullets. Do not hand-edit either.
4. Ensure `CHANGELOG.md` has the current version heading (created by `bump-version`).
5. Regenerate `_context/CURRENT-STATE.md`/`CONTEXT-CATALOG.json` and run `node scripts/ci-version-check.mjs` plus `node scripts/ci-workspace-contract-check.mjs`.

## Ledger Recording Flow (record-fix)

Use this instead of hand-editing the P/R/QA/CHANGELOG/note surfaces. The existing steps above still apply.

1. `node scripts/bump-version.mjs vX.Y` (creates the `## vX.Y (date)` CHANGELOG heading with its placeholder).
2. Write an `entry.json` (scratch location, not committed) with `version`, `date`, `p` {title, symptom, root_cause, fix, violated_rule, prevention, verification, files [repo-relative paths the fix changed]}, `r` {title, rule, validation} or null, `qa` [{id, text, verify_by, done}], `qa_section`, `changelog` [bullets] and `note` (`status` is retired and refused). Add `p` only when a wrong value reached users or the defect class is new. Use `{P}`/`{R}` in any text for the allocated ids; never hardcode them. A feature or cleanup (not a defect) omits `p` and `r`: it is a change-only entry that writes the CHANGELOG/note/version state and allocates no P id.
3. Preview, then record: `node scripts/record-fix.mjs entry.json --dry-run`, then `node scripts/record-fix.mjs entry.json`. Ids are computed from the ledger bodies (max + 1); duplicate QA ids, missing `verify_by`, a missing version heading and unmanifested R gaps are refused with no files changed. It writes every file atomically and preserves each file's line endings.
4. Run the gates: `node scripts/ci-record-fix-check.mjs`, `node scripts/ci-ledger-integrity-check.mjs`, `node scripts/ci-knowledge-lint-check.mjs`, workspace state (record-fix regenerates it; with `--no-regen` on a batch, run `node scripts/generate-workspace-state.mjs --write` once at the end), then `node scripts/ci-version-check.mjs` and `node scripts/ci-workspace-contract-check.mjs`.

## R1 Surfaces

R1 is the set of surfaces `scripts/bump-version.mjs` patches (listed in its header): title, badge, APP_VERSION, `version.json`, `sw.js`, the `?v=` cachebusters, the runtime and deploy revision metadata (public-config, architecture manifests, wrangler, operations-status) and the CHANGELOG heading. `ci-version-check.mjs` verifies them.

## Final Output

Report the new version and the exact validation command result.
