# /trim-pr

Use cstack review to identify unnecessary complexity in the requested diff. Rank findings by benefit and risk with file, caller evidence, verdict (CUT / SIMPLIFY / KEEP) and the check that would detect a regression.

Review alone is read-only. When cleanup is requested, verify callers and policy, apply safe changes within scope and run affected checks. Preserve behavior and useful coverage.

## Lenses (2026-10-16, from reviewed X/pstack materials)
- **Deletion test:** if this function/module/option were deleted, would its complexity reappear in callers? No → CUT.
  Prefer delete over simplify, simplify over optimise, optimise over automate. "Nothing to cut" is a valid answer.
- **Comments:** this repo keeps "why" comments with a version/P tag and notes on browser, provider or data-source
  quirks. Flag only: stale comments the code contradicts, comments that restate the next line, and workaround comments
  with no P/R reference or removal condition (agents copy these). A "do not change" comment whose constraint a cheap
  gate or test could hold is a SIMPLIFY candidate: encode it, then shorten the comment to the reference.
- **Low-signal tests/gates:** a check that restates the implementation (text pin, snapshot of its own output) and would
  not catch a real defect the behaviour gates miss. Name the defect it would catch or mark it CUT-candidate.

## Tooling
- `node scripts/dead-code.mjs report [js/<file>.js]` lists top-level names with no runtime reference (RULES-named ones are flagged keep; test/gate-only refs are listed). `node scripts/dead-code.mjs remove <file> <name,name>` deletes them CRLF-safely. Re-grep string-built references before removing.
- Parallel trims: one worktree per file group (`git worktree add <dir> -b <branch> <base>`), disjoint ownership, integrate and gate once.

## Rules for the reviewer
- Read-only; no git writes; never run fetch-/build-/sync-/refresh-/generate-/bump-version/record-fix or `--write`.
- A CUT needs verified evidence of no runtime caller. A test- or gate-only caller does not keep code alive: per R675 such code is cut together with its test when no product path reaches it. Otherwise mark it `guessed`.
- Do not trim ledgers/CHANGELOG history. The core rules listed at the top of `_context/RULES.md` and rules with a current body are contracts — name the rule a cut would violate. Header-only entries are recurrence history, not by themselves a reason to keep code.
