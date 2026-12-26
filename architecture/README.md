# AIO architecture contracts

This directory holds the executable contracts, fixtures, and ADRs governing
AIO's product boundaries, trust planes, data continuity, and QA pipeline. The
target shape is `target-architecture.md`; the open entropy items are
`architecture-entropy.md`.

The classic v1 browser shell (`index.html`, `js/*`, `sw.js`, `offline.html`)
has been retired. The active production frontend and snapshot converter live in
the `v2/` TypeScript monorepo (`v2/apps/web`, `v2/apps/pipeline`,
`v2/packages/contracts`, `v2/packages/domain`, plus standby `v2/apps/worker`).
Static registries formerly embedded in `js/*.js` live as pure JSON under
`content/registries/*.json`, while surviving ESM modules under `src/` back the
live `scripts/` data producers, Cloudflare Workers (`cloudflare-worker-proxy.js`,
`worker/*`), and CI contract gates.

Historical route/layer migration documents below remain as reference records.

Files in this directory are release inputs, not a progress diary:

- `product-charter.json` — product identity, non-goals, trust planes, evidence
  claims, deployment boundaries and promotion gates. Architecture changes must
  preserve this contract or change it explicitly before implementation.
- `golden-routes.json` — the supported route contract used by the boundary gate.
- `baseline.json` — AR-00 legacy coupling counters plus monotonic burn-down
  targets and retired-pattern contracts; equality is not sufficient for a
  declared cutover batch. Its counts are a v53.97 observation
  (`observedRevision`, 2026-08-10), not the current tree.
- `release-manifest.json` — app/data/evidence revision separation for AR-08.
- `layer-dependencies.json` — what each `src/` layer may import, with the
  exact exception edges (ADR-0004; gate `scripts/ci-architecture-contract-check.mjs`).

Decision records:

- `adr-0001-rebuild-foundations.md` — framework-neutral ESM foundations that
  keep the migration rollback-safe.
- `adr-0002-vite-typescript-and-state-access.md` — build tooling adoption
  (deferred) and the store state-access contract.
- `adr-0003-layered-ownership.md` — one owner per concern, by layer.
- `adr-0004-layer-dependency-contract.md` — the layer dependency contract and
  the no-cycle rule (`layer-dependencies.json`).
- `adr-0005-data-failure-shapes.md` — the failure shape of public data functions.
- `adr-0006-single-runtime.md` — one runtime: the classic `js/` layer leaves in steps.
- `adr-0007-product-identity-and-trust-planes.md` — product identity, trust planes,
  the market interpretation pipeline (prose for `product-charter.json`).

Local route retirement is recorded as `NATIVE_ROUTES_LOCAL`; live provider
rights, data-plane credentials, and the remaining legacy-shell coupling counters
are separately operator-gated and are not represented as live certification.

Market snapshot publication is fail-closed: a failed run may retain
`lastSuccessfulAt`, but a `published` snapshot with incomplete Tier 0 coverage
is rejected by the contract gate. Provider rights, independent scheduling, and
7-day SLO evidence remain operator/runtime responsibilities.
