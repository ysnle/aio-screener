// What the capability-claim audit decides: the manifest's own wordings pass, a forbidden claim and a malformed
// collection fail closed, and the audit's projections are frozen.
export default async function run({ load, fail }) {
  const { CAPABILITY_MANIFEST, auditCapabilityClaims } = await load('src/domain/content/capability-manifest.js');
  const safe = auditCapabilityClaims({ claims: CAPABILITY_MANIFEST.map((row) => ({
    dataset: { capability: row.id, claimMode: row.status === 'optional' ? 'optional' : row.status === 'conditional' ? 'conditional' : 'reference' },
    textContent: row.wording
  })) });
  if (!safe.ok) fail(`v58.74 the manifest's own capability wordings pass the audit: ${JSON.stringify(safe.issues)}`);
  const blocked = auditCapabilityClaims({ claims: [{ dataset: { capability: 'stage', claimMode: 'reference' }, textContent: 'Stage 2 = 매수' }] });
  if (blocked.ok || !blocked.issues.some((issue) => issue.issues.includes('forbidden-claim'))) fail('v58.74 a forbidden capability claim fails closed');
  const malformed = auditCapabilityClaims({ claims: 'not-an-array' });
  if (malformed.ok || !malformed.issues.some((issue) => issue.issues.includes('claims-invalid'))) fail('v58.74 a malformed capability collection fails closed');
  if (!Object.isFrozen(blocked.issues) || !Object.isFrozen(blocked.checked)) fail('v58.74 the capability audit projections are frozen');
}
