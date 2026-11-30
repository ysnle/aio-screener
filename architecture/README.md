# AIO architecture rebuild

This directory is the executable contract for the strangler migration from the
classic `js/` layer to native ESM. The target shape is `target-architecture.md`;
the open entropy items are `architecture-entropy.md`.

The current release keeps the GitHub Pages shell. Code under `src/` is a native
ESM strangler layer over a legacy-first boot path. The route registry currently
contains 20 routes (`ROUTE_IDS` in `src/app/routes.js`) and records lifecycle/renderer/data ownership separately from
chart, narrative, storage and producer retirement. A route is not fully native
until every applicable surface is native or explicitly not applicable and its
legacy writer is removed. `fullNativeOwner` is therefore the completion signal;
lifecycle/renderer counts alone are not.

`window.AIO_ARCH` is still a transitional compatibility API, not a certified
minimal read-only facade. Native runtime readers also still adapt legacy globals.
The target direction remains source adapter → validation → canonical evidence
store → selector/view model → route UI, with no UI fetch/storage/private-global
access after each vertical slice is retired.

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
