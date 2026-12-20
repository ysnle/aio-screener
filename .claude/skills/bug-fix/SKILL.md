---
name: bug-fix
description: Fix AIO defects and regressions with root-cause tracing and prevention gates.
---

Use `.claude/skills/_shared/operating-contract.md`.

## Purpose

Fix the root cause, wire the prevention gate, and record the postmortem so the same bug class gets harder to repeat.

## References

- Read `references/workflow.md` for the root-cause sequence, postmortem fields, and structural fix test.
- Run `node scripts/prior-fixes.mjs <files>` for the files the symptom touches, and use relevant earlier cases; `record-fix` needs `p.files` so the next fix finds this one.
- Read `_context/QA-CHECKLIST.md` before adding or updating QA coverage.
- Read `_context/RULES.md` when a repeated pattern needs rule promotion.

## Core Workflow (phases with exit criteria)

- Reproduce the user-visible failure or document the strongest available failing evidence. Check prior fixes and locate the shared cause.
- Fix the responsible module and affected consumers. Keep reviews read-only.
- Add a regression check that rejects the original failing case and passes on the fix. Remove temporary diagnostics.
- Run affected QA. Recheck visible failures in the app on the affected devices.

## Binary Self-Eval

| ID | Question |
|----|----------|
| BF1 | Is the root cause named, not only the symptom? |
| BF2 | Does the fix cover sibling consumers or explain why none exist? |
| BF3 | Would an executable regression check catch the pre-fix state? |
| BF4 | Does the record follow the P rule (P entry only for a wrong value that reached users or a new class; else change-only)? |
| BF5 | Did `prior-fixes` list earlier fixes of the same class, and does this fix close the class at its owner instead of adding a branch beside them? |
