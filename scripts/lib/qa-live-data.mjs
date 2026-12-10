// v59.70 (I8, actions-reliability ledger class B): CI used to fail on what the live data and the calendar said (news rows
// current, a staged theme, the 12 h data SLA, a 45-day document date). A refresh commit then stayed UNATTESTED, and on
// 11-04 the source push that fixed the data plane (432ac3eb) failed the same checks only because time had passed, so no
// release on top of it could be attested (owner 2026-11-04: "구조 변경도 넣어", approved in this session).
//
// Rule: every ci.yml contract shard runs with AIO_QA_ORIGIN=ci, source pushes included. There a gate declared
// `liveData: "content"` reports its failure (ADVISORY) and a gate that judges dates against the wall clock reports that
// judgement as a warning (the reconciliation 24 h window; knowledge-lint P1125 warns everywhere since v60.50). Producer pre-push runs, local runs and the watchdog set no origin, so the
// same checks still fail there; the watchdog twins (same script in watchdog-local) keep watching the live content.
// Source defects (control characters, YAML, code contracts) declare nothing and block everywhere.

// v60.50 (data-path split): every gate declares what its verdict depends on (`inputClass`), one of two:
//   data — the artifacts a producer writes (public-data/**; public-config.json and the architecture manifests are code);
//   code — code and pinned fixtures; a code test that only borrows a published file as realistic input is code too.
// A data run — a producer's pre-push gate (the data-commit profile, or --data-run) and the reduced-scope CI of a data-only
// commit — runs `data` gates only. The code under a data-only commit already passed full push CI (resolve-release-source.mjs
// rides the data on that code, direct or overlay), so a code assertion there can only repeat that verdict, or stop the live
// data for every reader on a calendar rule or a code fixture (a weekday fixture blocked every refresh for hours).
// A script that holds both kinds splits them into sections (scripts/lib/gate-sections.mjs): the runner sets DATA_RUN_ENV
// for a data run and runSections skips the `code` sections there. Such a gate is declared `data`.
//
// 2026-12-03 (third class, `property`): a code property evaluated over the published data — a reading must not change when
// later data is cut (as-of invariance), today's reading must not depend on how much history the file keeps (warm-up depth),
// a bound measured against the wall clock. Its verdict can turn red with no code change, by one more session or one more
// day, and it fails equally on any candidate data (from 12/02 21:22Z every refresh-data run failed 16 hours on the
// lookahead warm-up). It never blocks a data commit: a data run skips it, and the producer runs it after the data gates as a
// property report (PROPERTY_RUN_ENV) whose failure is reported and escalated (refresh-data.yml `code-properties` step and
// the property-alert job). Push CI runs it like any gate, blocking. A gate that keeps data facts and property sections
// side by side stays `data` and declares `propertySections: true`.
export const GATE_INPUT_CLASSES = Object.freeze(['data', 'code', 'property']);
export const DATA_RUN_ENV = 'AIO_QA_DATA_RUN';
export const PROPERTY_RUN_ENV = 'AIO_QA_PROPERTY_RUN';

/** true when this gate runs in a data run (a producer pre-push gate or the CI of a data-only commit). */
export function runsInDataRun(gate) {
  return gate?.inputClass === 'data';
}

/** true when this gate runs in a producer's property report: a property gate, or a data gate with property sections. */
export function runsInPropertyReport(gate) {
  return gate?.inputClass === 'property' || (gate?.inputClass === 'data' && gate?.propertySections === true);
}

/** true inside a gate process the runner started for a data run. */
export function isDataRun(env = process.env) {
  return env[DATA_RUN_ENV] === '1';
}

/** true inside a gate process the runner started for a property report (only property sections run). */
export function isPropertyRun(env = process.env) {
  return env[PROPERTY_RUN_ENV] === '1';
}

export const LIVE_DATA_KINDS = Object.freeze(['content']);
export const CI_ORIGIN = 'ci';

/** The validation origin of this run: 'ci' for a ci.yml contract shard, else 'source' (local, producer, watchdog). */
export function qaOrigin(env = process.env) {
  return env.AIO_QA_ORIGIN === CI_ORIGIN ? CI_ORIGIN : 'source';
}

// The data freshness watchdog is red only for what a reader sees: stale or missing live data, a live site or Worker
// that diverged from the repository. It runs no repository upkeep (the browser fixture's pin follows live data in
// watchdog-browser.yml's repin job).
export const WATCHDOG_PROFILE = 'watchdog';

/** The gates the watchdog profile runs: its own groups' gates and every gate flagged `watchdog` in another group. */
export function watchdogGates(manifest) {
  const groups = manifest?.profiles?.[WATCHDOG_PROFILE] || [];
  return Object.entries(manifest?.groups || {}).flatMap(([name, group]) => (group.gates || []).filter((gate) => groups.includes(name) || gate.watchdog));
}

// 2026-12-10 (publish guard): the three rules above each took one kind of gate out of a data run after it had stopped the
// live data (content 11/04, code 11/23, property 12/03), and every gate left in a data run still refused the whole
// publication: from 12/03 to 12/10, 57 of 67 failed refresh runs stopped at the pre-push gates — 22 hours on a sentence
// check (12/04-05) and 6 hours on a policy-meeting reference row (12/10) while quotes, history and the snapshot were valid.
// The default is now the other way round. In a data run a gate refuses the commit only when it is declared a publish
// guard: it reads the candidate artifacts themselves and its failure means a screen would show a wrong or broken core
// value (quotes, closes, history, the snapshot, screener rows, the SEC projection, the files a deploy is attested on).
// Every other data gate still runs there; its failure is reported (ADVISORY), written to the held-check list and
// escalated in an issue, and the data publishes. Every data gate declares `publishGuard` true or false
// (ci-qa-pipeline-contract-check.mjs), so a new gate cannot start blocking publication by default. Source runs — local,
// push CI of a code commit, the watchdog — are unchanged: every gate blocks there.
export const HELD_CHECKS_ENV = 'AIO_QA_HELD_CHECKS_FILE';

/** true when this data gate refuses a data commit (a producer's pre-push run or the CI of a data-only commit). */
export function guardsPublication(gate) {
  return gate?.inputClass === 'data' && gate?.publishGuard === true;
}

/** true when a failure of this gate fails the run (false = reported as ADVISORY). */
export function failureBlocks(gate, origin, { dataRun = false } = {}) {
  if (origin === CI_ORIGIN && gate?.liveData === 'content') return false;
  return dataRun ? guardsPublication(gate) : true;
}

/** true when a wall-clock date judgement (document age) fails the run here; in a CI contract shard it is a warning. */
export function clockJudgementBlocks(env = process.env) {
  return qaOrigin(env) !== CI_ORIGIN;
}
