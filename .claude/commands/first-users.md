# /first-users

Test first-use journeys in fresh browser sessions. Use independent reviewers when available and authorized. Label simulated walkthroughs as such.

## Success criteria
- **First success** per persona, from _context/PRODUCT.md. Default: read today's one-line market conclusion and open its chart
  (오늘 → 시장 상태); search one US stock and read its chart and fundamentals (종목); add one holding (포트폴리오, local
  storage only); ask the AI panel one question. Adapt to the requested scope.
- Surface: `node .claude/skills/verify-aio/scripts/verify-aio.mjs launch` (127.0.0.1:8791, committed `public-data/`).
  Quotes and AI answers are in their degraded local state there (CORS); a persona records that as "not tested", never as a
  pass. AI questions spend the shared budget only on the deployed origin, so locally they test the degraded path.

## Personas
Each walkthrough starts with only the URL, its persona, its first success, its folder `_artifacts/first-users/run-N/<id>/` and the walkthrough
rules — no code, docs or hints.
- `impatient` — skims, clicks the first thing that looks like progress, gives each screen 10 seconds, quits at the first
  error, endless loading text (`…불러오는 중입니다`) or unclear field.
- `skeptic` — asks of every number "언제 값인가, 최신인가": looks for the date chip, the stale/없음 state, where the data
  came from (the folded 데이터 출처), whether a judgement says what it rests on, and whether anything reads as a buy/sell
  instruction or an unexplained grade.
- `phone` — 390px touch, slow 3G, CPU 4x: blank loads, layout jumps, sideways scroll, tap targets under 44px, sticky bars
  over the main control, folds or sheets that will not close, inputs that zoom (under 16px).
- `newcomer` — Korean speaker with no investing background who follows only what the screen literally says: flags jargon
  without a glossary mark, English or abbreviations (RRG, OAS, VIX) left unexplained, unlabelled icons, placeholder-only
  labels, errors that do not say what to do.
- `breaker` — pastes junk into the ticker search, portfolio inputs and the AI box (empty, 5,000 characters, emoji, Arabic,
  `O'Brien`, `<script>`, a SQL string, a lowercase or wrong ticker), double-clicks, goes back and refreshes mid-action, uses
  two tabs. Flags crashes, duplicates, lost input, unescaped output and any ticker the app rewrites to another issuer.

## Walkthrough rules
- From the first screen to first success, record the observed action and result.
- For a full walkthrough screenshot each screen, otherwise capture the relevant states as `NN-slug.png`. At each friction point log a one-line quote, the route, console errors,
  failed requests and a severity: 4 blocker (cannot finish), 3 major, 2 minor, 1 cosmetic.
- Record where progress stops. For a full benchmark use two attempts per blocker and a 60-action limit.
- Never send messages, export files or touch anything outside the app. Write only in your folder.
- End with: reached first success (yes/no), actions taken.

## Fix
Merge the reports into one list, one item per root cause: blockers first, then by how many personas hit it, then severity.
Give each its likely cause (file:line, via CODE-MAP and route owners). For a review, report findings. For implementation, correct the responsible modules within scope and run affected QA.

## Verify
Repeat affected journeys in clean sessions. Compare screenshots and observable outcomes with the original failures. Fix and retest remaining regressions until verified or blocked. Record unreachable paths separately.

## Output
`_artifacts/first-users/report.md`: what could not be tested (and why), a run-1 vs final scoreboard per persona, and the
ranked list with status, screenshots and files changed. No commit or push without the owner's request.
