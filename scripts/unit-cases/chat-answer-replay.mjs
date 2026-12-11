// QA-CHAT-EVAL-CLAUDE-01 (2026-12-06 chat eval, judged 61.3%): the publication path replayed over answer cases rebuilt from
// the judged holes (scripts/fixtures/chat-answer-replay.mjs, one class per case; scripts/chat-answer-replay.mjs prints the
// counts for any checkout). Every sourced figure is published, every invented one is withheld, no withheld head leaves an
// orphan or a dangling linking word, and the header names the count of what the reader does not see, or is silent.
// On the v60.99 source: 10 sourced deletions, 1 invented figure published, 6 holes, 1 false and 10 uncounted notices.
import { REPLAY_CASES } from '../fixtures/chat-answer-replay.mjs';
import { loadReplayModules, replayCases } from '../lib/chat-answer-replay.mjs';

export default async function run({ load, fail }) {
  const { results, totals } = replayCases(await loadReplayModules(load), REPLAY_CASES);
  for (const result of results) {
    const problems = [...result.lost.map((p) => `sourced deleted: ${p}`), ...result.leaked.map((p) => `invented kept: ${p}`), ...result.holes,
      ...(result.falseNotice ? [`false notice: ${result.header}`] : []), ...(result.wrongNotice ? [`notice does not name the count: ${result.header || '(none)'}`] : [])];
    if (problems.length) fail(`chat-answer-replay ${result.id} (${result.eval}, ${result.class}): ${problems.join('; ')}`);
  }
  if (totals.inventedBlocked !== totals.invented) fail(`chat-answer-replay: ${totals.invented - totals.inventedBlocked} invented figures published`);
  // A company name beside another company's ticker (co-earnings-week "케이던스(CASY)", pf-worst-no-consent
  // "팔로알토네트웍스(PATH)") takes the ticker's registry name; a share class of the same company is left alone.
  const pub = await load('src/ai/response/publication.js');
  const entries = { CDNS: { en: 'Cadence', kr: '케이던스', alt: ['cadence', 'cdns'] }, CASY: { en: "Casey's General Stores", kr: '케이시스', alt: ["casey's", 'casy'] },
    PANW: { en: 'Palo Alto Networks', kr: '팔로알토네트웍스', alt: ['palo alto', 'panw'] }, PATH: { en: 'UiPath', kr: '유아이패스', alt: ['uipath', 'path'] },
    GOOGL: { en: 'Alphabet', kr: '알파벳', alt: ['google', 'alphabet', 'googl', 'goog'] }, AVGO: { en: 'Broadcom', kr: '브로드컴', alt: ['broadcom', 'avgo'] } };
  const names = (text) => (typeof pub.reconcileTickerNames === 'function' ? pub.reconcileTickerNames(text, entries).text : text);
  const pairs = [['오토존(AZO), 케이던스(CASY), 시놉시스(SNPS)', '오토존(AZO), 케이시스(CASY), 시놉시스(SNPS)'], ['팔로알토네트웍스(PATH)가 -8.5%', '유아이패스(PATH)가 -8.5%'],
    ['**케이던스**(CASY, 12/8 장 마감 후)', '**케이시스**(CASY, 12/8 장 마감 후)'], ['and Palo Alto Networks(PATH) fell', 'and UiPath(PATH) fell'],
    ['알파벳(GOOG)과 브로드컴(AVGO)', '알파벳(GOOG)과 브로드컴(AVGO)'], ['케이던스(CDNS)', '케이던스(CDNS)']];
  for (const [given, want] of pairs) if (names(given) !== want) fail(`chat-answer-replay ticker names: ${given} → ${names(given)} (want ${want})`);
  // The cases cover each class the judged answers show at least once.
  const classes = new Set(REPLAY_CASES.map((item) => item.eval));
  for (const id of ['co-nvda-quarter', 'sc-long-request', 'mf-theme-to-stocks', 'co-earnings-week', 'ms-fg-onscreen', 'co-samsung-vs-hynix']) {
    if (!classes.has(id)) fail(`chat-answer-replay: no case rebuilds the ${id} hole`);
  }
}
