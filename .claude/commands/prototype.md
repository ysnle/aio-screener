# /prototype

Settle a design or behaviour question **with throwaway code before planning the real change**: two or three variants the
owner can see side by side, with screenshots and measurements, instead of one first design accepted on trust. Adapted from
pstack `playbooks/prototype.md` and mattpocock `prototype` (2026-10-25). The owner judges from screens, not specs.

## When
- A screen, chart or interaction with no precedent in the app, or an owner reference image (find the existing screen first,
  use the product question and design tokens).
- An empirical fork a run can answer (which chart reads in 3 seconds, which layout survives 390px, which rule flips less).
- For a clear fix, skip variants and verify the requested outcome directly.

## How
1. State the one decision the prototype exists to make. No decision, no prototype.
2. Fix the same data snapshot, starting state, device sizes and success criteria for each candidate. Build only the variants needed to resolve the question in `_artifacts/prototype-<topic>-<date>/` (local scratch, exclude from commits), never in `src/`
   or `js/`. Use the committed `public-data/` so numbers are real; no new producer, no AI spend.
3. Put the variants behind one switcher (buttons or `?v=a|b|c`), each labelled. A behavioural question gets the smallest
   script that prints the outcome instead (for a rule: replay it over `public-data/history.json` and count flips).
4. Observe on affected devices and themes. For cross-device comparisons include desktop, iPad portrait and phone (verify-aio viewports or the
   browser pane), light and dark. Measure what the decision turns on — visible text length against
   `architecture/secondary-text-budget.json`, overflow at 390px, time to first meaningful paint, flip count.
5. Show matching screenshots side by side. Score each criterion with observations or mark it untested. Recommend a variant and explain the trade-off. Keep evidence. Comparison alone ends here. For requested implementation, build the winner in the responsible module and recheck it there.

## Rules
- Speed over polish inside the scratch folder; the product rules still apply to what is shown (no emoji, no developer copy,
  no invented numbers, sources off screen).
- A variant that breaks a product decision is not — name the decision.
