---
name: post-edit-qa
description: Verify AIO changes with risk-scoped gates and truthful evidence. Use for QA or closeout.
---

Use `.claude/skills/_shared/operating-contract.md`.

## Purpose

Run the minimum sufficient QA depth after edits, while preserving the option for full deep QA when shared surfaces or user-facing workflows changed.

## References

- Read `references/tiers.md` to choose and execute QA tiers.
- Read `references/scope-matrix.md` to map touched surfaces and risk to the minimum sufficient tier set.
- Read `references/report-contract.md` before writing the final QA report.
- Read `references/design-review.md` when a change is visible on screen (layout, copy, chart, card, panel).
- Read `_context/QA-CHECKLIST.md` before updating checklist coverage.
- Read `_context/RULES.md` for any rule named by the changed files.

## Core Workflow

0. Run focused reproductions and checks during implementation. Batch affected QA once the change is integrated.
1. Before editing, capture `node scripts/qa-runner.mjs session-start --session <task-id>`. This separates files changed after the baseline from dirty files that predate it; it is time-based change detection, not ownership isolation — another session's later edits also appear, so parallel work uses its own worktree or an explicit `affected --files` list. If work already began, keep an exact task file list and use `affected --files`.
2. Identify touched surfaces and likely blast radius.
3. Run `node scripts/qa-runner.mjs affected --session <task-id> --explain` (or `affected --files <paths> --explain`) and verify the impact selection before executing it.
4. Run the same command without `--explain`; this executes cheap preflight first, aggregates every failure in a phase, and uses content-keyed PASS cache locally.
5. Diagnose related failures, repair their causes and run `node scripts/qa-runner.mjs rerun-failed`. Confirm skipped phases ran. Recalculate affected scope when repairs change inputs or consumers.
6. Locally run only the affected gates. The push CI run is the one full certification (owner 2026-11-30); a red CI run is fixed at once and is part of closing the batch. `node scripts/qa-runner.mjs full --no-cache` runs locally only when the owner asks for it.
7. Use `node scripts/qa-runner.mjs external --no-cache` only for deployed/provider claims. A CI PASS is not an external PASS.
8. Update QA/RULES/BUG docs when the result creates a recurring check, then report PASS/WARN/FAIL with the JSON report path and blocked checks.

## Binary Self-Eval

| ID | Question |
|----|----------|
| QA1 | Was Tier 1 structural integrity checked? |
| QA2 | Were touched pages or consumers checked at the right depth? |
| QA3 | Were data producers and generated artifacts checked together? |
| QA4 | Were security/accessibility/performance risks considered when relevant? |
| QA5 | Are blocked checks separate from passing checks? |
| QA7 | For UI/UX-visible changes, did the report state whether Tier 13 (live browser, `references/tiers.md`) ran or was explicitly skipped? |
| QA8 | Were failures fixed as one phase batch and rechecked with `rerun-failed` instead of repeatedly restarting full QA? |
| QA9 | Was impact derived from a task session or explicit task-owned files rather than the whole pre-existing dirty tree? |
| QA10 | Did the relevant design checks cover the visible change and its risks? |

## Environment and loop notes (any harness)
- After pushing a producer change, read the next refresh-data run: local data hides shapes the live producer writes.
- Moving a file from `js/` into `src/` puts it under the src-only ratchets (inline style, regex terms, threshold literals, patch comments, design tokens): run them on the moved file first.
