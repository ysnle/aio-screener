import type { V1ScreenerExtendedFile } from './breadth-builder';
import type { StockDossier } from '@aio/contracts';
import { isRecord } from './fs-utils';
import { sectorFromSic } from './sector-mapping';

// A throttled history request must not hide independently filed statements.
export function lookupIssuers(reference: V1ScreenerExtendedFile | null, core: ReadonlyMap<string, unknown>) {
  const halted = new Set(reference?.tradingHalts?.rows.map(r => r.symbol));
  return (reference?.identity ?? []).flatMap(item => {
    const sym = item.sym;
    if (!sym || !item.name || core.has(sym) || halted.has(sym) || reference?.shortHistories?.[sym]) return [];
    const sector = item.sector || sectorFromSic(item.sic);
    return [{ sym, name: item.name, ...(sector ? { sector } : {}) }];
  });
}

type Notes = NonNullable<StockDossier['research']>;
type Connection = NonNullable<Notes['links']>[number];
const day = 86400000;

function median(values: number[]) {
  values.sort((a, b) => a - b);
  const middle = Math.floor(values.length / 2);
  return (values[middle]! + values[Math.floor((values.length - 1) / 2)]!) / 2;
}

// Use the same SEC definition and same peer set for both medians. Never compare an
// issuer with itself, a different type of business, or a materially older quarter.
function comparePeers(dossiers: ReadonlyMap<string, StockDossier>) {
  const groups = new Map<string, StockDossier[]>();
  for (const d of dossiers.values()) {
    const t = d.financials.trailing;
    if (!d.profile.secCik || d.financials.reportingBasis === 'unknown' || !t || t.margin == null || t.revenueYoy == null || !d.profile.sic || !/^\d{4}$/.test(d.profile.sic)
        || d.financials.anomalies.includes('stale_statement') || Date.parse(d.asOf) - Date.parse(t.through) > 180 * day) continue;
    const key = [d.profile.sic, d.profile.financialKind, d.financials.reportingBasis].join('/');
    const group = groups.get(key) ?? [];
    group.push(d);
    groups.set(key, group);
  }
  for (const group of groups.values()) for (const d of group) {
    const t = d.financials.trailing!;
    const candidates = group.filter(p => p.profile.secCik !== d.profile.secCik &&
      Math.abs(Date.parse(p.financials.trailing!.through) - Date.parse(t.through)) <= 35 * day);
    const peers = [...new Map(candidates.map(p => [p.profile.secCik, p])).values()];
    if (peers.length < 5) continue;
    t.comparison = {
      count: peers.length,
      margin: median(peers.map(p => p.financials.trailing!.margin!)),
      growth: median(peers.map(p => p.financials.trailing!.revenueYoy!)),
      examples: peers.sort((a, b) => Math.abs(a.financials.trailing!.revenue - t.revenue)
        - Math.abs(b.financials.trailing!.revenue - t.revenue)).slice(0, 3).map(p => p.symbol),
    };
  }
}

function citedContext(notes: Notes, field: string, text: string) {
  const key = field === 'dependsOn' || field === 'sellsTo' ? 'aiChain' : field;
  const detail = notes.details?.find(d => {
    if (field === 'rivals') return d.group === 'rivals' && text.startsWith(d.label + ': ');
    if (field === 'make' || field === 'customers') return d.group === (field === 'make' ? 'partners' : 'customers') && d.body === text;
    if (field === 'moneyFlow') return d.group === 'payments' && d.label + ': ' + d.body === text;
    return false;
  });
  const references = key === 'aiChain' ? notes.sections.find(s => s.key === key)?.references : detail?.references;
  return notes.sources.filter(s => references?.includes(s.id)).map(({ title, url }) => ({ title, url }));
}

// Graph edges are mentions in dated research, not proof of current contracts.
// In the V1 graph "supply" follows the payer, opposite to the flow of goods.
export function connectCompanies(dossiers: ReadonlyMap<string, StockDossier>, graph: unknown) {
  comparePeers(dossiers);
  if (!isRecord(graph) || !Array.isArray(graph.edges) || !isRecord(graph.nodes)) return;
  for (const edge of graph.edges) {
    if (!isRecord(edge) || !Array.isArray(edge.said) || typeof edge.from !== 'string' || typeof edge.to !== 'string'
        || edge.from === edge.to || !['supply', 'partner', 'rival'].includes(String(edge.kind))) continue;
    const from = dossiers.get(edge.from);
    const to = dossiers.get(edge.to);
    if (!from?.research || !to?.research) continue;
    const both = [from, to];
    const nodes = graph.nodes;
    if (!both.every(d => {
      const node = nodes[d.symbol];
      return isRecord(node) && node.researchedAt === d.research?.asOf;
    })) continue;
    for (const statement of edge.said) {
      if (!isRecord(statement) || typeof statement.text !== 'string' || typeof statement.field !== 'string') continue;
      const by = both.find(d => d.symbol === statement.by);
      if (!by?.research) continue;
      // A transfer of capital does not establish a purchase of goods or services.
      if (edge.kind === 'supply' && statement.field === 'moneyFlow' &&
          /배당|자사주|지분\s*투자|우선주|투자금|주주\s*환원|전환사채|차입금/.test(statement.text)) continue;
      const sources = citedContext(by.research, statement.field, statement.text);
      if (!sources.length) continue;
      for (const d of both) {
        const other = d === from ? to : from;
        const kind: Connection['kind'] = edge.kind === 'rival' ? 'rivals' : edge.kind === 'partner' ? 'partners'
          : d === from ? 'suppliers' : 'buyers';
        (d.research!.links ??= []).push({ kind, symbol: other.symbol, name: other.name,
          by: by.symbol, asOf: by.research.asOf, context: statement.text, sources });
      }
      break;
    }
  }
}
