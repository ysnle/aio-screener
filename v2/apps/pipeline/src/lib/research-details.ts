import type { StockDossier } from '@aio/contracts';
import { isRecord, nonEmptyStringOrNull as string } from './fs-utils';

type Details = NonNullable<NonNullable<StockDossier['research']>['details']>;
const records = (value: unknown) => Array.isArray(value) ? value.filter(isRecord) : [];
const section = (value: unknown): Record<string, unknown> => isRecord(value) ? value : {};
const join = (...values: unknown[]) => values.map(string).filter(Boolean).join(' · ');

// A profile is a dated interpretation, never a source of model or chart inputs.
export function researchDetails(p: Record<string, unknown>, ids: Set<string>): Details {
  const result: Details = [];
  function add(group: Details[number]['group'], label: unknown, body: unknown, src: unknown) {
    const references = [...new Set((Array.isArray(src) ? src : [src])
      .filter((id): id is string => typeof id === 'string' && ids.has(id)))];
    const key = string(label);
    const text = string(body);
    if (key && text && references.length) result.push({ group, label: key, body: text, references });
  }
  const flow = section(p.moneyFlow);
  // Steps, unlike independently sourced metrics, belong to the parent money-flow analysis.
  for (const step of records(flow.steps)) {
    if (string(step.from) && string(step.to)) {
      add('payments', step.from + ' → ' + step.to, step.what, 'src' in step ? step.src : flow.src);
    }
  }
  add('pricing', '가격이 정해지는 방식', flow.pricing, flow.src);
  const sell = section(p.sell);
  for (const [key, lines, src] of [
    ['partners', section(p.make).partners, section(p.make).src],
    ['customers', sell.customers, sell.src],
  ] as const) {
    if (Array.isArray(lines)) for (const line of lines) add(key, key === 'partners' ? '조달·협업' : '고객', line, src);
  }
  add('pricing', '고객 집중도', sell.concentration, sell.src);
  for (const row of records(section(p.competition).arenas)) {
    const rivals = Array.isArray(row.rivals) ? row.rivals.map(string).filter(Boolean).join(', ') : '';
    const standing = new Map([['leader', '선도 그룹'], ['challenger', '도전 기업'], ['follower', '후발 주자'], ['niche', '특화 시장']]);
    add('rivals', row.arena, join(standing.get(String(row.position)), row.share, rivals && '경쟁사 ' + rivals), row.src);
  }
  for (const row of records(section(p.strategy).roadmap)) add('roadmap', row.when, row.what, row.src);
  for (const row of records(p.underTheHood)) add('drivers', row.title, row.text, row.src);
  const earnings = section(p.earnings);
  for (const row of records(earnings.industryMetric)) add('metrics', row.name, row.value, row.src);
  for (const row of records(earnings.segments)) {
    if (!string(earnings.period) || !string(row.name)) continue;
    const amount = typeof row.revenue === 'number' && Number.isFinite(row.revenue) && string(row.unit)
      ? row.revenue + ' ' + row.unit : null;
    const share = typeof row.share === 'number' && row.share >= 0 && row.share <= 100 && !String(row.name).includes('%')
      ? '비중 ' + row.share + '%' : null;
    if (amount || share) add('segments', row.name, join(amount, share, earnings.period), row.src);
  }
  for (const row of records(section(p.guidance).latest)) {
    if (string(row.period) && string(row.metric)) add('guidance', join(row.period, row.metric), join(row.value, string(row.value) && row.givenOn), row.src);
  }
  return result;
}
