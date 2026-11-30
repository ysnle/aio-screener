---
name: post-edit-qa
description: Verify AIO changes with risk-scoped gates and truthful evidence. Use for QA or closeout.
---

## AIO Skill Operating Contract

Follow `.claude/skills/_shared/operating-contract.md`; reuse it if already read. It owns common context loading, version sync, evidence closeout, and generated-mirror rules.

## Purpose

Run the minimum sufficient QA depth after edits, while preserving the option for full deep QA when shared surfaces or user-facing workflows changed.

## Reference Loading Map

Read only what the current task needs; this is not an all-files reading checklist.

- Read `references/tiers.md` to choose and execute QA tiers.
- Read `references/scope-matrix.md` to map touched surfaces and risk to the minimum sufficient tier set.
- Read `references/report-contract.md` before writing the final QA report.
- Read `references/design-review.md` when a change is visible on screen (layout, copy, chart, card, panel).
- Read `_context/QA-CHECKLIST.md` before updating checklist coverage.
- Read `_context/RULES.md` for any rule named by the changed files.

## Core Workflow

0. Batch first (owner 2026-10-12): finish every edit in the task, checking only syntax (`node --check`) and the one script you touched, then run QA once. Do not run `affected` after each small change.
1. Before editing, capture `node scripts/qa-runner.mjs session-start --session <task-id>`. This separates files changed after the baseline from dirty files that predate it; it is time-based change detection, not ownership isolation — another session's later edits also appear, so parallel work uses its own worktree or an explicit `affected --files` list. If work already began, keep an exact task file list and use `affected --files`.
2. Identify touched surfaces and likely blast radius.
3. Run `node scripts/qa-runner.mjs affected --session <task-id> --explain` (or `affected --files <paths> --explain`) and verify the impact selection before executing it.
4. Run the same command without `--explain`; this executes cheap preflight first, aggregates every failure in a phase, and uses content-keyed PASS cache locally.
5. Fix all reported failures from the phase together. Re-run only the exact failed gates and declared dependencies with `node scripts/qa-runner.mjs rerun-failed`; do not restart a group or the whole suite after each fix.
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
| QA6 | Is the `.agents` mirror still synced (`sync-agent-skills --check`)? |
| QA7 | For UI/UX-visible changes, did the report state whether Tier 13 (live browser, `references/tiers.md`) ran or was explicitly skipped? |
| QA8 | Were failures fixed as one phase batch and rechecked with `rerun-failed` instead of repeatedly restarting full QA? |
| QA9 | Was impact derived from a task session or explicit task-owned files rather than the whole pre-existing dirty tree? |
| QA10 | For a visible change, was every `references/design-review.md` item checked or named as not applicable? |

## Environment and loop notes (any harness)
- Windows shells: edit JS with the editor tool, not heredoc or sed (backslashes are eaten; then `node --check`); open repo files in Python with `newline=''` (text mode writes CRLF and breaks slice-based gates); call git from Node with `spawnSync('git', [...])`.
- After pushing a producer change, read the next refresh-data run: local data hides shapes the live producer writes.
- Weekly `/retro` (the session-start hook announces it): repeated mistake classes and instruction contradictions go to `_context/RETRO-LOG.md`; repo documents beat any private memory.
- QA cost: while implementing, run only the gates of the files you touched (`qa-runner affected --files a,b` — static phases now finish even after a failure, so one run lists every static failure). Run the browser phases once, after bump and record, when static is clean; after a failure use `rerun-failed`, never a second whole run. Moving a file from `js/` into `src/` puts it under the src-only ratchets (inline style, regex terms, threshold literals, patch comments, design tokens): run them on the moved file first.
