// v61.04 brief amounts (greenfield 2026-12-12 intelligence P1): 51 figures in 21 stored briefs were table cells without
// their caption ("$170,054", "(4,301)" from SNOW's 12/2 cash-flow table in thousands) and printed as dollars; a failed
// re-verification stamped the current verifier on the old content, so the brief left the queue as if checked.
// The exhibit below is shaped like SNOW's 12/2 EX-99.1 cash-flow table; its rows are the stored quotes, verbatim.
const EXHIBIT = [
  'Snowflake Reports Financial Results for the Third Quarter of Fiscal 2027.',
  'Product revenue was $1.16 billion, representing 29% year-over-year growth.',
  'Snowflake Inc. Condensed Consolidated Statements of Cash Flows (in thousands) (unaudited)',
  'Three Months Ended October 31, Nine Months Ended October 31,',
  '2026 2025 2026 2025',
  'Cash flows from operating activities:',
  'Net loss $ (228,789) $ (291,603) $ (716,080) $ (1,019,485)',
  'Net cash provided by operating activities 170,054 137,519 504,634 440,788',
  'Purchases of property and equipment (4,301) (23,905) (22,306) (85,559)'
].join('\n');
const OCF_ROW = 'Net cash provided by operating activities 170,054 137,519 504,634 440,788';
const CAPEX_ROW = 'Purchases of property and equipment (4,301) (23,905) (22,306) (85,559)';

export default async function run({ root, load, fail }) {
  const ok = (cond, label, detail = '') => { if (!cond) fail(`${label}${detail ? ` (${detail})` : ''}`); };
  // A section that throws on a missing export is that section's failure, so every later section still runs.
  const section = async (id, fn) => { try { await fn(); } catch (error) { fail(`v61.04 brief-amounts section ${id} threw: ${error.message}`); } };

  // 1. One predicate: blank, zero, null, ratios and per-share values print; a bare amount on a money row does not.
  await section('1', async () => {
    const { scaleUnproven } = await load('src/domain/briefing/brief-figures.js');
    const row = (value, metric = 'operating_cash_flow', label = '영업현금흐름') => ({ label, metric, value });
    ok(!scaleUnproven(row('')) && !scaleUnproven(row(null)) && !scaleUnproven(null) && !scaleUnproven(row(undefined)), 'v61.04 a blank or null value is not a withheld amount');
    ok(!scaleUnproven(row('0')) && !scaleUnproven(row('$0')) && !scaleUnproven(row('$ 0.00')), 'v61.04 an explicit zero stays a zero');
    ok(!scaleUnproven(row('39.5%', 'margin', '영업이익률')) && !scaleUnproven(row('1.2x', 'other', '배수')) && !scaleUnproven(row('29% year-over-year', 'revenue', '매출')), 'v61.04 a ratio or percent is not a scale question');
    ok(scaleUnproven(row('$170,054')) && scaleUnproven(row('4,064,730', 'operating_cash_flow')) && scaleUnproven(row('$ 111.1', 'operating_income', '영업이익')),
      'v61.04 a money row with no scale word is withheld, small or large');
    ok(scaleUnproven(row('(4,301)', 'capex', '설비투자')) && scaleUnproven(row('$ (228,789)', 'net_income', '순손실')) && scaleUnproven(row('(75,253 )', 'operating_income', '영업손실')) && scaleUnproven(row('-4,301', 'capex', '설비투자')),
      'v61.04 parentheses or a sign do not prove a scale');
    ok(!scaleUnproven(row('$ (0.65)', 'eps_diluted', 'GAAP 희석 EPS')) && !scaleUnproven({ label: '연간 비GAAP EPS 가이던스', value: '$0.34' }) && !scaleUnproven(row('$170,054 thousand')) && !scaleUnproven(row('$1.80 billion', 'revenue', '매출')),
      'v61.04 a per-share value or a scaled amount prints');
    ok(scaleUnproven({ label: '신호 무결성 매출', value: '$ 182.4' }) && !scaleUnproven({ label: '고객 수', value: '512' }), 'v61.04 a segment row: a dollar amount without scale is withheld, a plain count is not');
  });

  // 2. Quarter against year to date: the table's column header goes with the row; the year-to-date column is not the quarter.
  await section('2', async () => {
    const { quoteTable } = await load('src/domain/briefing/quote-scale.js');
    const { normalizeSourceText, verifyQuotedItems } = await load('src/domain/briefing/event-briefs.js');
    const { figurePeriod, consensusQuantityMatches } = await load('src/domain/briefing/brief-read.js');
    const source = normalizeSourceText(EXHIBIT);
    ok(quoteTable('$170,054', OCF_ROW, source)?.period === 'quarter', 'v61.04 the first column of a three-and-nine-month table is the quarter', JSON.stringify(quoteTable('$170,054', OCF_ROW, source)));
    ok(quoteTable('504,634', OCF_ROW, source)?.period === 'cumulative', 'v61.04 the third column of a three-and-nine-month table is the year to date', JSON.stringify(quoteTable('504,634', OCF_ROW, source)));
    ok(quoteTable('$1.16 billion', 'Product revenue was $1.16 billion, representing 29% year-over-year growth.', source) === null, 'v61.04 a prose quote carries no table');
    const { kept } = verifyQuotedItems([{ label: '영업현금흐름', metric: 'operating_cash_flow', value: '$504,634', text: '', quote: OCF_ROW }], EXHIBIT);
    ok(kept[0]?.value === '$504,634 thousand' && kept[0]?.table?.period === 'cumulative', 'v61.04 the checked row keeps its scale and its column period', JSON.stringify(kept[0]));
    const revenue = { label: '매출', metric: 'revenue', value: '$504,634 thousand', table: { period: 'cumulative' }, estimate: { surprisePct: 3 } };
    ok(figurePeriod(revenue) === 'cumulative' && !consensusQuantityMatches(revenue), 'v61.04 a year-to-date cell is never compared with the quarter consensus');
  });

  // 3. One reader: the withheld row keeps its label, loses every number, and the filing link stays.
  await section('3', async () => {
    const { readableBriefs, hasWithheldRows, SCALE_PENDING_NOTE } = await load('src/domain/briefing/brief-figures.js');
    const { summaryRows } = await load('src/domain/briefing/earnings-summary.js');
    const { EVENT_BRIEFS } = await load('src/data/artifact-registry.js');
    const { refreshSharedArtifact } = await load('src/data/shared-artifacts.js');
    const brief = { id: 'earnings-SNOW-x', kind: 'earnings', symbol: 'SNOW', status: 'complete', eventDate: '2026-12-02', source: { url: 'https://www.sec.gov/Archives/edgar/data/1640147/x-index.htm' },
      figures: [{ label: '매출', metric: 'revenue', value: '$410,281', text: '전년 대비 늘었습니다.', quote: 'Net revenue $ 410,281 $ 177,558', estimate: { value: 400000000, surprisePct: -99.9 } },
        { label: '영업현금흐름', metric: 'operating_cash_flow', value: '$170,054', text: '', quote: OCF_ROW, computed: [{ value: '23.7', basis: 'change', from: ['170054', '137519'] }] },
        { label: '희석 EPS', metric: 'eps_diluted', value: '$ (0.65)', text: '' }],
      details: [{ label: '제품 매출', value: '$ 1,160.4' }], guidance: [{ label: '다음 분기 제품 매출', value: '$1.195 billion to $1.2 billion' }] };
    const file = { schemaVersion: 'event-briefs.v1', generatedAt: '2026-12-12T05:26:07.087Z', briefs: [brief] };
    const read = readableBriefs(file).briefs[0];
    const [revenue, ocf, eps] = read.figures;
    ok(revenue.withheld && ocf.withheld && !eps.withheld && read.details[0].withheld && !read.guidance[0].withheld, 'v61.04 the reader withholds exactly the unproven rows');
    ok(['value', 'text', 'quote', 'estimate', 'computed'].every((key) => !(key in revenue) && !(key in ocf)) && revenue.label === '매출' && ocf.metric === 'operating_cash_flow',
      'v61.04 a withheld row keeps label and metric only: no value, note, quote, estimate or computed change');
    ok(read.source.url === brief.source.url && brief.figures[0].value === '$410,281', 'v61.04 the filing link stays and the stored artifact is not mutated');
    ok(readableBriefs(readableBriefs(file)).briefs[0].figures[0].withheld && readableBriefs({ ...file, briefs: [] }).briefs.length === 0, 'v61.04 the reader is idempotent');
    const rows = summaryRows(read);
    const forecastRows = summaryRows({ ...read, details: [{ label: '부문 매출', value: '$10 billion', quote: 'We now expect revenue of $10 billion.' }, { label: '실제 매출', value: '$2 billion', quote: 'Revenue exceeded expectations.' }] });
    ok(!forecastRows.some((r) => r.label === '부문 매출') && forecastRows.some((r) => r.label === '실제 매출'), 'A business outlook cannot be a quarterly actual');
    ok(!rows.some((row) => row.label === '매출' || /170|410|확인 중/.test(String(row.value))) && rows.some((row) => /0\.65/.test(String(row.value))), 'v61.04 a withheld row is left out of the face summary; the other rows stay', JSON.stringify(rows));
    ok(hasWithheldRows(read) && !hasWithheldRows(brief) && SCALE_PENDING_NOTE === '일부 금액은 표 단위 확인 중', 'v61.04 the brief block says the pending scale once, beside its filing link');
    const ui = (await import('node:fs')).readFileSync(`${root}/src/ui/components/event-briefs.js`, 'utf8');
    ok(/hasWithheldRows\(brief\)\) source\.append/.test(ui) && !/표 단위 확인 중/.test(ui) && /shownRows\(brief\.figures\)/.test(ui), 'v61.04 the detail block lists no withheld row and appends the one note to the source line');
    ok(read.figures.filter((figure) => figure?.label && figure.value).length === 1, 'v61.04 a chat tool listing label and value (stock-tools.js) gets only the proven row');
    ok(typeof EVENT_BRIEFS.prepare === 'function' && (await EVENT_BRIEFS.prepare()) === readableBriefs, 'v61.04 the browser descriptor reads the artifact through the one reader (loaded beside it, outside the boot set)');
    const host = { fetch: async () => new Response(JSON.stringify(file), { status: 200, headers: { 'content-type': 'application/json' } }) };
    const { payload } = await refreshSharedArtifact(host, EVENT_BRIEFS);
    ok(payload?.briefs?.[0]?.figures?.[1]?.withheld && host[EVENT_BRIEFS.key]?.briefs?.[0]?.figures?.[0]?.value === undefined, 'v61.04 every screen and chat tool reading the shared copy gets the withheld rows');
    const { readEventBriefs } = await load('scripts/producer/earnings-context.mjs');
    ok(typeof readEventBriefs === 'function', 'v61.04 the reading producer reads briefs through the reader');
  });

  // 4. Re-verification: a failure records the attempt and keeps `verifier`; the same exhibit is not paid for twice; a changed
  //    exhibit retries; a success raises `verifier` and clears the attempt.
  await section('4', async () => {
    const { buildEventBriefs, needsReverify, VERIFIER_VERSION } = await load('scripts/fetch-event-briefs.mjs');
    const { EVENT_BRIEFS_SCHEMA } = await load('src/domain/briefing/event-briefs.js');
    const accession = '0001640147-26-000099';
    const id = `earnings-SNOW-${accession}`;
    const stored = { id, kind: 'earnings', symbol: 'SNOW', nameKo: '스노우플레이크', tier: 2, scope: 'release', layer: 'software', eventDate: '2026-12-02', publishedAt: '2026-12-02T21:05:00.000Z',
      source: { kind: 'T1_OFFICIAL', title: 'SEC 8-K EX-99.1', url: 'https://www.sec.gov/x-index.htm', accession, fetchedAt: '2026-12-02T21:30:00.000Z', sha256: 'old' },
      ai: [], status: 'complete', basis: 'primary-source', headline: '스노우플레이크 3분기 실적', verifier: 2, details: [], guidance: [], watch: [], dropped: [],
      // Quotes as an older summary stored them, not verbatim in the exhibit: scale recovery cannot read them, re-verification must.
      figures: [{ label: '영업현금흐름', metric: 'operating_cash_flow', value: '$170,054', text: '', quote: 'Net cash provided by operating activities $ 170,054' }, { label: '설비투자', metric: 'capex', value: '(4,301)', text: '', quote: 'Purchases of property and equipment $ (4,301)' }] };
    const previous = (briefs) => ({ schemaVersion: EVENT_BRIEFS_SCHEMA, generatedAt: '2026-12-03T11:40:00.000Z', briefs, skippedFilings: [], periodicFilings: [], reportWatch: {} });
    const json = { headline: '스노우플레이크 3분기 실적', watch: [], segments: [], guidance: [],
      figures: [{ label: '영업현금흐름', metric: 'operating_cash_flow', value: '$170,054', text: '', quote: OCF_ROW }, { label: '설비투자', metric: 'capex', value: '(4,301)', text: '', quote: CAPEX_ROW }] };
    const harness = ({ exhibit, ai }) => {
      const calls = { ai: 0 };
      const sources = { secReason: null, async secTickers() { return new Map([['SNOW', 1640147]]); },
        async secFilings() { return [{ accession, form: '8-K', items: '2.02,9.01', filingDate: '2026-12-02', acceptedAt: '2026-12-02T21:05:00.000Z' }]; },
        async secExhibit() { return exhibit == null ? null : { type: 'EX-99.1', url: 'https://www.sec.gov/x-index.htm', text: exhibit }; },
        async ai() { calls.ai += 1; return ai; }, async dartList() { return []; }, async dartDocument() { return null; }, async fedStatement() { return null; }, async fedTranscript() { return null; }, async prices() { return null; } };
      return { calls, run: (briefs) => buildEventBriefs({ previous: previous(briefs), sources, nowMs: Date.parse('2026-12-03T12:00:00.000Z'), earningsRows: [{ symbol: 'SNOW', date: '2026-12-02' }],
        extended: [{ sym: 'SNOW', tier: 2, extended: true, layer: 'software', nameKo: '스노우플레이크', irDomains: [] }] }).then((out) => out.briefs.find((brief) => brief.id === id)) };
    };
    ok(VERIFIER_VERSION === 3 && needsReverify(stored), 'v61.04 a stored brief with bare table amounts is queued for re-verification');

    const unreadable = harness({ exhibit: null, ai: { reason: 'unused' } });
    const afterFetchFail = await unreadable.run([stored]);
    ok(afterFetchFail?.verifier === 2 && afterFetchFail.reverify?.reason === 'exhibit-unavailable' && afterFetchFail.reverify.version === VERIFIER_VERSION && afterFetchFail.reverify.sha256 === null && unreadable.calls.ai === 0 && needsReverify(afterFetchFail),
      'v61.04 an exhibit fetch failure records the attempt, keeps the verifier and the queue, pays nothing', JSON.stringify(afterFetchFail?.reverify));

    const failing = harness({ exhibit: EXHIBIT, ai: { reason: 'upstream-timeout' } });
    const afterModelFail = await failing.run([stored]);
    ok(afterModelFail?.verifier === 2 && afterModelFail.reverify?.reason === 'upstream-timeout' && /^[0-9a-f]{64}$/.test(afterModelFail.reverify.sha256 || '') && failing.calls.ai === 1 && afterModelFail.figures[0].value === '$170,054' && needsReverify(afterModelFail),
      'v61.04 a model failure records the attempt with the exhibit hash and keeps the old content unverified', JSON.stringify(afterModelFail?.reverify));

    const repeat = harness({ exhibit: EXHIBIT, ai: { reason: 'upstream-timeout' } });
    const afterRepeat = await repeat.run([afterModelFail]);
    ok(repeat.calls.ai === 0 && afterRepeat?.verifier === 2 && afterRepeat.reverify?.sha256 === afterModelFail.reverify.sha256, 'v61.04 the same version on the same exhibit is not paid for again and stays queued');
    const changed = harness({ exhibit: `${EXHIBIT}\nAmended.`, ai: { reason: 'upstream-timeout' } });
    await changed.run([afterModelFail]);
    const afterFetch = harness({ exhibit: EXHIBIT, ai: { reason: 'upstream-timeout' } });
    await afterFetch.run([afterFetchFail]);
    ok(changed.calls.ai === 1 && afterFetch.calls.ai === 1, 'v61.04 a changed exhibit, or one read after a fetch failure, is tried again');

    const succeeding = harness({ exhibit: EXHIBIT, ai: { json, usage: { inputTokens: 10, outputTokens: 10, searchCalls: 0 } } });
    const afterSuccess = await succeeding.run([afterFetchFail]);
    const ocf = afterSuccess?.figures?.find((figure) => figure.metric === 'operating_cash_flow');
    ok(succeeding.calls.ai === 1 && afterSuccess?.verifier === VERIFIER_VERSION && !('reverify' in afterSuccess) && ocf?.value === '$170,054 thousand' && ocf?.table?.period === 'quarter' && !needsReverify(afterSuccess),
      'v61.04 a successful re-verification raises the verifier, clears the attempt and stores the scaled row with its column period', JSON.stringify(ocf));
  });
  // 5. Scale recovery: the stored row's scale read again from the brief's own exhibit, with no model call.
  await section('5', async () => {
    const { buildEventBriefs, rescaleRows, rescaleDue, RESCALE_PER_RUN, VERIFIER_VERSION } = await load('scripts/fetch-event-briefs.mjs');
    const { EVENT_BRIEFS_SCHEMA } = await load('src/domain/briefing/event-briefs.js');
    const MILLIONS = 'Costco Wholesale Corporation Condensed Consolidated Statements of Cash Flows (amounts in millions) (unaudited)\n12 Weeks Ended November 23, 2026 November 24, 2025\nNet cash provided by operating activities 5,426 4,688';
    const NO_SCALE = 'Snowflake Inc. Condensed Consolidated Statements of Cash Flows (unaudited)\nThree Months Ended October 31,\n2026 2025\n' + OCF_ROW;
    const row = (value, quote, metric = 'operating_cash_flow') => ({ label: '영업현금흐름', metric, value, text: '', quote });
    const scaled = row('$170,054 thousand', OCF_ROW);
    const brief = { kind: 'earnings', figures: [row('$170,054', OCF_ROW), row('504,634', OCF_ROW), row('(4,301)', 'Purchases of property and equipment $ (4,301)', 'capex'), scaled] };
    const read = rescaleRows(brief, EXHIBIT);
    const [quarter, cumulative, missing, kept] = read.brief.figures;
    ok(quarter.value === '$170,054 thousand' && quarter.table?.period === 'quarter', 'v61.04 a stored row found in its exhibit takes the caption scale (thousands)', JSON.stringify(quarter));
    ok(cumulative.value === '504,634 thousand' && cumulative.table?.period === 'cumulative', 'v61.04 a recovered year-to-date cell is tagged cumulative', JSON.stringify(cumulative));
    ok(missing === brief.figures[2] && read.missing === 1 && read.rows === 2, 'v61.04 a row whose quote is not in the exhibit verbatim stays unproven');
    ok(kept === scaled, 'v61.04 a row already scaled is left untouched');
    const millions = rescaleRows({ figures: [row('5,426', 'Net cash provided by operating activities 5,426 4,688')] }, MILLIONS);
    ok(millions.brief.figures[0].value === '5,426 million' && millions.rows === 1, 'v61.04 a millions caption scales its row', JSON.stringify(millions.brief.figures[0]));
    const bare = rescaleRows({ figures: [row('$170,054', OCF_ROW)] }, NO_SCALE);
    ok(bare.noScale === 1 && bare.rows === 0 && bare.brief.figures[0].value === '$170,054', 'v61.04 a caption with no scale word leaves the row unproven');

    // The producer pass: oldest first, RESCALE_PER_RUN a run, no model call, verifier unchanged, the same exhibit not fetched twice.
    const stored = (i, quote = OCF_ROW) => ({ id: `earnings-OLD${i}-0001640147-26-00000${i}`, kind: 'earnings', symbol: `OLD${i}`, nameKo: `옛${i}`, tier: 2, scope: 'release', eventDate: `2026-09-0${i + 1}`,
      publishedAt: `2026-09-0${i + 1}T21:00:00.000Z`, status: 'complete', basis: 'primary-source', headline: '옛 실적', verifier: 1, details: [], guidance: [], watch: [], dropped: [], ai: [],
      source: { kind: 'T1_OFFICIAL', title: 'SEC 8-K EX-99.1', url: `https://www.sec.gov/Archives/edgar/data/1640147/00016401472600000${i}/0001640147-26-00000${i}-index.html`, accession: `0001640147-26-00000${i}`, sha256: `s${i}` },
      figures: [row('$170,054', quote), row('(4,301)', 'Purchases of property and equipment $ (4,301)', 'capex')] });
    const olds = Array.from({ length: RESCALE_PER_RUN + 1 }, (_, i) => stored(i));
    const fetched = [];
    let aiCalls = 0;
    const sources = { secReason: null, async secTickers() { return new Map(); }, async secFilings() { return []; },
      async secExhibit(_cik, accession) { fetched.push(accession); return { type: 'EX-99.1', url: 'x', text: EXHIBIT }; },
      async ai() { aiCalls += 1; return { reason: 'unused' }; }, async dartList() { return []; }, async dartDocument() { return null; }, async fedStatement() { return null; }, async fedTranscript() { return null; }, async prices() { return null; } };
    const runOnce = (briefs) => buildEventBriefs({ previous: { schemaVersion: EVENT_BRIEFS_SCHEMA, generatedAt: '2026-12-03T11:40:00.000Z', briefs, skippedFilings: [], periodicFilings: [], reportWatch: {} }, sources, nowMs: Date.parse('2026-12-03T12:00:00.000Z') });
    const first = await runOnce([...olds].reverse());
    ok(fetched.length === RESCALE_PER_RUN && fetched[0] === olds[0].source.accession && !fetched.includes(olds[RESCALE_PER_RUN].source.accession), 'v61.04 the pass reads at most RESCALE_PER_RUN exhibits a run, oldest first', fetched.join(','));
    const one = first.briefs.find((b) => b.id === olds[0].id);
    ok(aiCalls === 0 && first.costLedger.requests === 0 && one.ai.length === 0 && one.verifier === 1 && one.figures[0].value === '$170,054 thousand' && one.rescale?.rows === 1 && one.rescale.missing === 1 && one.rescale.basis === 's0',
      'v61.04 a recovered scale costs no model call, leaves verifier and records the read', JSON.stringify(one.rescale));
    ok(rescaleDue(olds[0]) && !rescaleDue(one), 'v61.04 a brief read at this version for the same summary is not due again');
    fetched.length = 0;
    await runOnce(first.briefs);
    ok(fetched.length === 1 && fetched[0] === olds[RESCALE_PER_RUN].source.accession, 'v61.04 the same exhibit is not fetched again; the next run takes the remaining brief', fetched.join(','));
    ok(VERIFIER_VERSION === 3, 'v61.04 scale recovery leaves the verifier version alone');
  });
}
