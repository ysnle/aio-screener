import { diffScreenRuns, runScreen } from '@aio/domain';
import type { IsoDay, MarketCode, ScreenDefinition, ScreenerSnapshot } from '@aio/contracts';

export function screenSession(snapshot: ScreenerSnapshot | null, market: MarketCode) {
  const universe = snapshot?.rows.filter(row => row.market === market) ?? [];
  const date = market === 'US' ? snapshot?.asOf : universe.reduce<IsoDay | undefined>(
    (latest, row) => !latest || row.asOf > latest ? row.asOf : latest, undefined,
  );
  const rows = universe.filter(row => row.asOf === date);
  return { snapshot, market, date, rows, held: universe.length - rows.length };
}

type Session = ReturnType<typeof screenSession>;

export function rankingIdentity(snapshot: Pick<ScreenerSnapshot, 'activeFactors' | 'modelVersion' | 'snapshotId'>, market: MarketCode) {
  const factors = snapshot.activeFactors?.[market];
  // An older snapshot cannot attest which factors were active.
  return JSON.stringify([snapshot.modelVersion, market, factors ? [...factors].sort() : snapshot.snapshotId]);
}

export function assessScreen(definition: ScreenDefinition, current: Session, previous: Session) {
  function evaluate({ snapshot, market, date, rows }: Session) {
    if (!date || !snapshot || !rows.length) return null;
    return runScreen({
      definition, rows, market, asOf: date,
      snapshotId: snapshot.snapshotId, rankingIdentity: rankingIdentity(snapshot, market),
    });
  }
  const run = evaluate(current);
  const prior = evaluate(previous);
  return { run, diff: run && prior ? diffScreenRuns(prior, run) : null };
}

export function screenLink(definition: ScreenDefinition, diff?: 'pass' | 'entered' | 'left' | 'unknown') {
  const params = new URLSearchParams({ market: definition.market ?? 'US', preset: definition.screenId });
  if (diff) params.set('diff', diff);
  return '/screener?' + params.toString();
}
