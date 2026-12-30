import type { StockDossier } from '@aio/contracts';
import guides from './issuer-guides.json';

// Short editorial notes, reviewed with quarterly releases. A full profile takes precedence.
// Keep out of financial facts, scores and model inputs. A reused ticker must not inherit a note.
export function issuerGuide(d: Pick<StockDossier, 'research' | 'name' | 'symbol'> & { profile?: { secCik?: string } }) {
  if (d.research) return;
  const entry = guides.entries.find(e => e.symbol === d.symbol && e.name === d.name && (!e.cik || e.cik === d.profile?.secCik));
  return entry && { ...entry, asOf: guides.asOf };
}

// Reviewed issuer text only. Automatically retire it as soon as the structured
// annual feed catches up. Never supply editorial figures to ratios or charts.
export function newerAnnualNote(symbol: string, cik: string | undefined, currency: string | undefined, latestEnd: string) {
  return guides.annualNotes.find(n => n.symbol === symbol && n.cik === cik &&
    n.currency === currency && n.end > latestEnd);
}
