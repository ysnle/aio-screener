---
name: data-refresh
description: Refresh stale AIO market data through its producer. Use for freshness tasks, not ordinary renderer edits.
---

Use `.claude/skills/_shared/operating-contract.md`.

## Purpose

Find stale AIO data structurally, refresh the correct producer/artifact/consumer path, and leave a gate or explicit blocked state.

## References

- Read `references/inventory.md` to identify affected categories; cover every category only for a complete freshness audit.
- Read `references/workflow.md` for refresh order, non-negotiables, and verification commands.
- Read `references/source-policy.md` before collecting or promoting external values.
- Read `_context/RULES.md` for R1, R14, R16, R17, R21, R22, R57, and any newer data rules relevant to the touched surface.
- Read `_context/QA-CHECKLIST.md` when adding or changing a data gate.

## Core Workflow

1. Identify freshness and source lineage for the requested categories.
2. Prioritize CRITICAL stale categories.
3. A freshness audit is read-only. Dispatch the relevant GitHub Actions workflow only for an authorized refresh. Never run data producers locally or edit their outputs.
4. Keep generated artifacts and consumers synchronized.
5. Mark unavailable live-source updates as BLOCKED, not OK.
6. Run data, runtime, version, workflow, and skill gates as applicable.

## Binary Self-Eval

| ID | Question |
|----|----------|
| DR1 | Does a full audit cover every category in the current inventory? |
| DR2 | Were all CRITICAL categories updated or explicitly BLOCKED? |
| DR3 | Are producer, artifact, consumer, and gate synchronized? |
| DR4 | Are stale live-source failures visibly marked rather than hidden? |
