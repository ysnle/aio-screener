---
name: verify-aio
description: Verify the built AIO V2 app in isolated Chromium with the same driver used by CI.
---

Use `.claude/skills/_shared/operating-contract.md` and the V2 section of `features/README.md`.

## Run

From the repository root use `node .claude/skills/verify-aio/scripts/verify-aio.mjs list` or `check`.
Run `node .claude/skills/verify-aio/scripts/verify-aio.mjs drive all --out .cache/browser-proof`
or `npm run verify:browser -- --out .cache/browser-proof`. Both use scripts/verify-v2-browser.mjs.
The V2 runner owns the local server, browser and cleanup. A separate launch is unnecessary.
It tests desktop, tablet and phone together, with blocked external AI and disposable storage.
Use the existing converted snapshot and a local production web build. Never run a producer locally.
If no snapshot exists, use the authorized CI artifact or report the missing prerequisite.

## Evidence

Read summary.json and inspect the screenshots and navigation. Keep local results separate from live-site evidence.
For recording inspection see features/README.md. V1 feature files are historical, not V2 coverage.
