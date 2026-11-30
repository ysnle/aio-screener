// A value printed beside a threshold never lands on or across it unless it equals it, and a non-zero distance never
// prints as zero. The cases live in scripts/fixtures/threshold-text-cases.mjs (runnable alone); this file runs them
// with the unit runner so a failure stops the unit gate.
import { run as runThresholdCases } from '../fixtures/threshold-text-cases.mjs';

export default async function run({ fail }) {
  try { await runThresholdCases(); } catch (error) { fail(`threshold-text: ${error?.message || error}`); }
}
