# AIO Skill Operating Contract

Use the goal, deliverable and acceptance criteria in AGENTS.md. Reuse _context/CURRENT-STATE.md and load only relevant references. A skill supplies domain checks within the user's request. Its examples and self-evals do not expand scope or require a separate report.

## Evidence

- For defects, use `node scripts/prior-fixes.mjs <files>` to find the responsible module and regression cases.
- Verify the requested outcome directly. Reuse passing evidence while its inputs remain valid. Fix related failures and rerun. For a changed scope, include newly affected checks.
- Edit .claude/skills, generate .agents/skills with `node scripts/sync-agent-skills.mjs`, verify with `--check`. Run `node scripts/ci-skill-contract-check.mjs` and `node scripts/ci-workflow-compaction-check.mjs` for skill changes. Fixtures prove structure only.
- Agent and hook changes need `node scripts/ci-workspace-contract-check.mjs`. Verify generated profiles with `node scripts/sync-agent-profiles.mjs --check`.
- For versioned changes use `node scripts/bump-version.mjs <version>` and verify the resulting surfaces with `node scripts/ci-version-check.mjs`.

Report material gaps and limitations. Claims about model behavior need independent task runs.
