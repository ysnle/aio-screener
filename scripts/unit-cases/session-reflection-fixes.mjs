// v61.00 screen pass on the 12/10 session (owner 2026-12-11: every screen read for what it says, its logic and whether
// the screens agree). Each case is a sentence a screen printed that morning and the rule that now owns it.
import { readFileSync } from 'node:fs';
import path from 'node:path';

export default async function run({ root, load, fail }) {
  const ok = (cond, label, detail = '') => { if (!cond) fail(`${label}${detail ? ` (${detail})` : ''}`); };

  // 1. A table value keeps its caption's scale: Ciena's operating income read "$237,024" from a table in thousands.
  const scale = await load('src/domain/briefing/quote-scale.js');
  const source = 'Condensed statements (in thousands, except per share data)\nRevenue 1,797,580 1,352,000\nIncome from operations 237,024 10,491 965,486 197,531\nProse. Revenue was $1.80 billion, up 33%.';
  const row = 'Income from operations 237,024 10,491 965,486 197,531';
  ok(scale.captionScaledValue('$237,024', row, source) === '$237,024 thousand', 'v61.00 a table value is restated at its caption scale', scale.captionScaledValue('$237,024', row, source));
  ok(scale.captionScaledValue('$1.80 billion', 'Revenue was $1.80 billion, up 33%', source) === null && scale.captionScaledValue('$237,024', 'Revenue was $1.80 billion, up 33%', source) === null,
    'v61.00 a scaled value or a prose quote is left as written');
  ok(scale.isBareAmount('$237,024') && !scale.isBareAmount('$3.21') && !scale.isBareAmount('$1.80 billion'), 'v61.00 a bare table amount is recognised for one more summary');

  // 2. A company-feed title of a few words with no event, no variable and no move is no reason: "Apple Futures Margins" stood for -3.1%.
  const cause = await load('src/domain/market/day/day-cause.js');
  const memo = (title, extra = {}) => ({ kind: 'headline', title, src: { kind: 'company-news' }, wordTopics: [], ...extra });
  ok(cause.isBareCompanyTitle(memo('Apple Futures Margins')) && cause.NO_EVENT_REASONS.includes('no-event'), 'v61.00 a company title that states no event is never a face cause row');
  ok(!cause.isBareCompanyTitle(memo('Apple shares slide')) && !cause.isBareCompanyTitle(memo('Marvell To Buy Lumentum for $10 billion'))
    && !cause.isBareCompanyTitle(memo('Apple Futures Margins', { wordTopics: ['rates'] })) && !cause.isBareCompanyTitle({ ...memo('Apple Futures Margins'), src: { kind: 'news' } }),
    'v61.00 a stated move, a sentence-length title, a cited variable or a bundle report stays a report');

  // 3. The AI chain's head names the ledger's own reason of the chip index: it said 중국 수출 통제 beside 오늘's 금리 인상 우려.
  const demand = await load('src/domain/briefing/ai-demand-read.js');
  const stamped = { facts: [{ kind: 'price', asset: 'soxx', date: '2026-12-10', change: -5, rank: 'lead', cause: { topic: 'ai-funding', also: 'rate-hike', word: 'AI 자금 조달 우려와 금리 인상 우려' } },
    { kind: 'headline', date: '2026-12-10', title: 'US weighs new export controls on AI chips to China' }] };
  const other = () => ({ topic: 'export-control', word: '중국 수출 통제' });
  const move = demand.aiDayMove(stamped, '2026-12-10', other);
  ok(move?.cause?.topic === 'ai-funding' && move.cause.also === 'rate-hike', 'v61.00 the chip index reason on the AI chain is the ledger stamp, not a second reading of the headlines', JSON.stringify(move?.cause));
  ok(!demand.dayFallOwnCause({ kind: 'funding' }, move) && demand.dayFallOwnCause({ kind: 'funding' }, { ...move, cause: { topic: 'ai-revenue' } })
    && !demand.dayFallOwnCause({ kind: 'funding' }, { ...move, cause: { topic: 'ai-revenue', also: 'rate-hike' } }), 'v61.00 a fall under a rate or funding reason is the funding kind\'s own day');

  // 4. A decision the same session did not move is tied to the next session when the ledger's reason names the rate path.
  const fixture = (name) => JSON.parse(readFileSync(path.join(root, 'scripts/fixtures/session-events-20261210', name), 'utf8'));
  const se = await load('src/domain/briefing/session-events.js');
  const briefs = fixture('event-briefs.json');
  const history = fixture('history.json').rows;
  const day = fixture('market-day.json');
  const fomc = briefs.briefs.find((brief) => brief.kind === 'fomc');
  const withCause = (causeOf) => ({ ...day, facts: [...day.facts.filter((fact) => !(fact.kind === 'price' && fact.asset === 'spx' && fact.date === '2026-12-10')),
    { kind: 'price', asset: 'spx', date: '2026-12-10', change: -2.91, cause: causeOf }] });
  const tied = se.fomcReading(fomc, { history, macroHistory: fixture('macro-history.json'), day: withCause({ topic: 'ai-funding', also: 'rate-hike', word: 'AI 자금 조달 우려와 금리 인상 우려' }) });
  ok(tied?.text.endsWith('다음 거래일(12/10) S&P 500은 -2.9%였고, 보도가 꼽은 이유는 AI 자금 조달 우려와 금리 인상 우려입니다.'), 'v61.00 the flat decision day names the next session whose reason is the rate path', tied?.text);
  const untied = se.fomcReading(fomc, { history, macroHistory: fixture('macro-history.json'), day: withCause({ topic: 'quantum', word: '양자 암호 위험' }) });
  ok(untied && !/다음 거래일/.test(untied.text) && !/다음 거래일/.test(se.fomcReading(fomc, { history, day: null })?.text || ''), 'v61.00 another reason, or no ledger, adds no next-session sentence');
}
