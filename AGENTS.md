# AIO Screener — Agent Guide

AIO Screener is an investment research terminal (static GitHub Pages shell plus native ESM, Korean UI). This is the one canonical agent guide; CLAUDE.md points here. Versions, routes, sizes and counts are never copied here: read the generated `_context/CURRENT-STATE.md`. Dated reasons and replaced decisions: `_context/OWNER-DECISIONS.md`. When a document disagrees with the code, follow the code's convention and list every mismatch in the final reply; code that contradicts a product decision below or a RULES policy is a defect.

## Start of a task

1. `git status --short` and `version.json`: existing dirty changes belong to the user. Before editing, `node scripts/qa-runner.mjs session-start --session <task-id>`.
2. Read `_context/CURRENT-STATE.md` once. Product or screen work, and every subagent brief, starts from `_context/PRODUCT.md` (one page).
3. Ledgers are search-only, by id or term: `RULES.md` (principle index C1–C18 first), `BUG-POSTMORTEM.md`, `QA-CHECKLIST.md`, `KNOWLEDGE-BASE.md`.
4. A handoff (`_artifacts/**/HANDOFF*.md`, named by the SessionStart hook) is context, not evidence: re-check each open item at HEAD and decide continue, redesign or close, with the reason.

## Routing

| Task | Read or run |
|---|---|
| Defect or failed gate | `bug-fix` skill, `node scripts/prior-fixes.mjs <files>`, matching P/R/QA ids |
| Verification | `post-edit-qa` skill, `_context/QA-PIPELINE-ARCHITECTURE.md` |
| Prove a UI change in the real app | `verify-aio` skill |
| Data freshness, supplied research | `data-refresh`, `integrate` skills |
| Docs, skills, agents, hooks drift | `knowledge-lint` skill |
| Module depth, formal models | `deepen`, `model-check` skills |
| Where code lives in the shell | `_context/CODE-MAP.md` anchors, then read only that range |
| Product direction | `_context/PRODUCT.md`; `architecture/adr-0007-product-identity-and-trust-planes.md` |
| Structure | `architecture/target-architecture.md`, `architecture/architecture-entropy.md`, ADRs in `architecture/` |
| Open work | `_context/ROADMAP.md`, open `- [ ]` rows in `QA-CHECKLIST.md` |
| State machines, design tokens | `_context/STATE-MACHINES.md`, `_context/DESIGN-TOKENS.md` |
| Workflows, deploy lanes, operator steps | `_context/OPERATOR-RUNBOOK.md` |
| Review | `REVIEW.md` |
| Why code is shaped so; working commands | `/why`, `/restate`, `/assumptions`, `/prototype`, `/first-users`, `/trim-pr`, `/retro`, `/version-up` |
| Delegation | `.claude/skills/_shared/agent-prompt-anatomy.md` |

Skills are references invoked by name, not a trigger chain (R618). Old audits and plans live in Git history only.

## Working agreement

- **Architecture first (owner 2026-11-09, verbatim):** "Always build code cleanly, modularly, and with proper architecture and separation of concerns. Never simply bolt on a feature because I asked for it. If you can’t find an easy way to build it naturally, and you'd recommend a refactor to make the whole thing cleanly, stop your work ahead of time and say so." When structure is the cause, fix the structure: delete what moved from its old place; a partial patch is only for a single defect unrelated to structure (2026-11-19).
- **Delegation (owner 2026-11-11, verbatim):** "This codebase is yours: what it's for and how it's built are your call, and you'll keep building on it." Implementation, structure, cleanup, gates, process and records are decided with reasons and reported.
- **Product direction and these documents (owner 2026-11-30):** the agent may revise them from the user's seat, including past decisions and rules, and reports what changed and why. Asked first: push, deploy, irreversible deletions, operations changes.
- Push back with evidence (measurements, official docs) when a request, an existing design or earlier work conflicts with data integrity, cost, rights or user value; correct wrong premises (2026-10-01).
- User value first (2026-10-20): what helps several users → build it as far as possible → a rule that blocks it is re-examined and fixed if wrong → drop only for a real limit (rights, cost, technique, data honesty) and say why. Missing data is not a reason to drop: look for a free official source first. Secrets, the AI budget ledger, invented-number, ticker-guess and trade-order bans are never relaxed.
- Coding discipline (2026-10-12): state assumptions and a simpler option first; no speculative features, one-use abstractions or handling for impossible errors; rare race or security cases only after stating failure mode, likelihood and cost and getting agreement; turn work into checkable goals (a defect gets its reproducing gate first).
- Done = implemented, run, result checked, related failures fixed.
- Subagents run on Opus 5.5 at medium or low effort with a narrow brief and disjoint files (2026-11-15); the lead integrates and verifies their work itself.
- Reply in Korean, briefly, with evidence. Weigh importance in screens, paragraphs, lists and reports: the important first and large, the minor as support, noise dropped.
- Screen changes are judged on the real-data screen from a first-time user's seat; a passing gate or a subagent report is not evidence (2026-11-19).

## Product decisions

- **Audience:** the operator's family and friends (~5 users); free, one operator, automated; no public-SaaS features. Not a licensed advisory service: paid-service procedures are advisory, never blockers (2026-10-17). Provider terms respected (attribution, no bulk redistribution, no paywall bypass). Site and repo are public.
- **Budget:** free public sources first; paid data needs a shown gap and owner approval. Shared AI targets $20/month including search and warns, never blocks (R681).
- **Scores** describe the latest completed US regular-session close ("직전 미국장 종가 기준", R670), labelled so; missing inputs hold the score, never guessed. No composite or letter grades without predictive evidence.
- **Responsive (R669):** desktop, phone and iPad share routes and data; desktop density kept. The options route is retired (`#options` → `sentiment`).
- **Screens:** 8 screens and the question each answers are in `_context/PRODUCT.md`; merges move `js/` code to `src/`, deleting what was replaced; old ids stay aliases. Conclusion first, then chart, then evidence; trends are charts with labelled axes; no developer copy, no quizzes; labels and cards are statements.
- **Two layers (2026-11-30, replaces "face unfolded" of 2026-11-20):** the first viewport answers the screen's question (one sentence, one visual, a few reasons); below it are titled detail sections, with a section index on screens longer than four viewports. The verdict and its reasons are never folded; detail sections, evidence lists, raw tables, method and sources may be, and a fold's title states its content or conclusion.
- **One owner per fact (2026-11-30):** what moved that day and why — 브리핑; the market verdict and what changes it — 시장 상태; which groups lead — 테마와 섹터; chart position — 기술적 분석. Other screens carry one line and a link, never the full block.
- **Judgement, not orders (R697/R698):** screens and AI may say which side the evidence favours, weigh scenarios and give likelihood in words; never an entry, stop, target or size for the reader, and no invented % odds. Scenarios branch from upcoming official events with cause→effect and the favoured general choice with its reason. Past frequencies count non-overlapping cases with point-in-time data, the base rate beside each rate.
- **Materiality (2026-11-03):** facts come from one ledger (`market-day.json`) ranked by market weight; never show a trivial item as important or bury a key one.
- **Honesty:** one status per card (최신/지연/참고/없음); a stale value shows its date; a designed source that failed stays visible as 없음; widgets without a designed source are removed. New features state producer and cadence.
- **No ticker guessing:** names resolve only by exact registry match.
- **Slow data is static:** 13F, knowledge, principles and glossary are versioned static JSON; figures with no machine source are hand-researched weekly into `research-reference.json`, dated, never scored.
- **Sources:** existing artifacts and free official sources first (FRED, Treasury, BLS, BEA, SEC, ECOS, KOSIS, KRX); cited OpenAI web search when they cannot answer. Search never feeds numbers to scores, tables or charts.
- **AI:** OpenAI `gpt-6-luna` through the shared Worker (key in Worker Secrets); translation tries Workers AI first. Chat, translation, Actions analysis and search share one atomic UTC-month ledger; nothing bypasses it. Always on, one top panel, at most 2 hosted searches per response.
- **Producers** (fetch-*, data build-*/refresh-*, sync-screener-universe) run only in GitHub Actions; workspace generators run locally. **Markets:** US first; Korean content is labelled '한국' and secondary.

## Boundaries

- No automatic commit, push or deploy. Commit at batch end or when the owner asks. Push and deploy only after the owner answers, asked once per batch. Right after that push, dispatch once each refresh/outcome lane whose artifacts the batch made stale and say which (2026-11-15); no other dispatch or settings change.
- Work on `main`. A job of several days or a structure change runs alone on a worktree branch (bump and record there; after the push fast-forward the local `main`). Parallel threads use branches with disjoint files and put record entries in `_artifacts/pending-records/<thread>/` (no bump or record-fix). Before a push: `git fetch origin`, merge `origin/main`, `node scripts/resolve-generated-conflicts.mjs` for generated manifests, then `node scripts/post-merge-align.mjs --check` (`--write` realigns operations-status revisions and re-pins the browser data fixture); push only with no unmerged paths or conflict markers, as its own command.
- Review: the lead reviews the batch diff with cstack per `REVIEW.md`.
- Versions: `node scripts/bump-version.mjs <version>` only (R1). Records: `node scripts/record-fix.mjs`; a P entry only when a wrong value reached users or the defect class is new, otherwise a change-only entry. The rule ledger is open: record-fix adds an R when the entry carries `r`, but a new defect first adds a case to its principle's gate.
- New text pins on product source are refused (`ci-text-pin-ratchet-check`); checks state their own rows, never live values or expiring dates.
- Generated files are never hand-edited: `generate-workspace-state.mjs --write`, `sync-agent-skills.mjs`, `sync-agent-profiles.mjs`. Hooks only deny destructive commands and give advice; they never stage, commit, push or deploy.
- Static, headless, browser and live evidence are separate levels; never promote one upward. LF line endings except `*.cmd`/`*.ps1`.

## Closeout

- **QA (owner 2026-11-30):** locally run only the affected gates (`node scripts/qa-runner.mjs affected --files a,b`, or `--session`), fix the whole failure batch, then `rerun-failed`. The push CI run is the single full certification; a red CI run is fixed immediately and is part of closing the batch. No local full QA before push. Deployed claims need `external --no-cache`.
- Every recurring failure ends in an executable gate (CI script, runtime audit or regression test); a QA row or rule counts as prevention only with its `verify_by` gate. A deploy-only failure class also gets a predicate in `ci-live-invariant-check.mjs`.
- A batch that declares something complete and edits the gate that checks it re-derives the counts from source, says how, and fixes the declaration, never the gate.
- The final report separates verified, blocked and unverified work, states commit and push, and opens with the three batch questions: what the owner asked that was not applied, which existing structure was accepted and why, and whether code, checks and docs grew or shrank (lines).
