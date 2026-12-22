// 테마와 섹터 › 시나리오's head sentence, the one rule the playbook's rotation text (theme-playbook.js, a boot module) and the
// 시나리오 view print — its own module so the boot set carries this sentence and not the whole theme read (theme-read.js).
import { claim, say, sayJoin, NOTHING } from '../shared/claim.js';
import { finiteNumber as finite, median } from '../shared/number.js';
import { scenarioLead } from '../market/regime/scenario-lead.js';
import { withObjectParticle } from '../content/korean-particle.js';

/**
 * The lead scenario with its condition count, the US themes it burdens and favours, and whether the month's returns went
 * that way (the favoured themes' one-month median against the burdened ones'). Two figures. NOTHING while no scenario leads.
 * @param {object|null} crossroads the macro crossroads model (scenarioLead reads it)
 * @param {Array<{market:string, label:string, ret1m:number|null, wind:{lead:string}}>} themes the playbook rows
 */
export function themeScenarioSaid(crossroads, themes = []) {
  const lead = scenarioLead(crossroads);
  if (!lead.items.length) return NOTHING;
  const month = (theme) => finite(theme?.ret1m);
  const us = (Array.isArray(themes) ? themes : []).filter((theme) => theme?.market !== 'KR' && month(theme) != null);
  const head = us.filter((theme) => theme.wind?.lead === 'head').sort((a, b) => month(a) - month(b));
  const tail = us.filter((theme) => theme.wind?.lead === 'tail').sort((a, b) => month(b) - month(a));
  const names = (themesOf) => themesOf.slice(0, 2).map((theme) => theme.label).join('·');
  const item = lead.items[0];
  const counted = finite(item.total) != null && finite(item.met) != null;
  const count = counted ? claim({ subject: `scenario:${item.id}`, measure: 'conditionsMet', figures: [{ value: item.total, unit: 'level', digits: 0, basis: 'conditionsTotal', label: '조건' }, { value: item.met, unit: 'level', digits: 0, basis: 'conditionsMet', label: '충족' }] }) : null;
  const first = lead.state === 'tie' ? say('{n} 시나리오가 동률입니다.', { n: lead.names.join('·') })
    : count ? say('지금 가장 가까운 시나리오는 {n}입니다(조건 {c}개 중 {c.1}개).', { n: lead.names[0], c: count })
      : say('지금 가장 가까운 시나리오는 {n}입니다.', { n: lead.names[0] });
  // The scenario's own gauge on the day, when it did not move the scenario's way (macro-crossroads.js scenarioDayAgainst):
  // a 20-session state is not the day ("달러 급등" led while the dollar index was -0.1% on 12/4).
  const day = lead.state !== 'tie' && crossroads?.leadDay ? say(crossroads.leadDay.text.replace(/[+-]?\d+(?:\.\d+)?%/, '{c}'), { c: claim({ subject: `scenario:${item.id}:day`, measure: 'change1d', asOf: crossroads.leadDay.date, figures: [{ value: crossroads.leadDay.change, unit: 'pct', basis: 'change1d', label: '하루' }] }) }) : NOTHING;
  const lead1 = sayJoin([first, day], ' ');
  if (!head.length && !tail.length) return sayJoin([lead1, say('이 경우 뚜렷하게 유리하거나 불리한 미국 테마는 없습니다.'), nextSaid(lead.state, item)], ' ');
  const all = median(us.map(month));
  const favoured = tail.length ? median(tail.map(month)) : all;
  const burdened = head.length ? median(head.map(month)) : all;
  const agree = favoured > burdened ? '실제 한 달 성적도 그렇게 나왔습니다' : '실제 한 달 성적은 반대로 나왔습니다';
  // The scenario presses the burdened themes and backs the favoured ones (the why of the month that follows).
  const sides = [head.length ? `${withObjectParticle(names(head))} 누르` : null, tail.length ? `${withObjectParticle(names(tail))} 받치` : null].filter(Boolean).join('고 ');
  return sayJoin([lead1, say('이 시나리오는 {s}는데, {a}.', { s: sides, a: agree }), nextSaid(lead.state, item)], ' ');
}

// What to check next (DESIGN §6.2 C5), without a figure: the conditions still open on the leading scenario, or the tie.
function nextSaid(state, item) {
  if (state === 'tie') return say('어느 시나리오의 조건이 먼저 채워지는지가 다음 갈림길입니다.');
  const open = finite(item?.total) != null && finite(item?.met) != null ? item.total - item.met : null;
  if (open == null) return NOTHING;
  return open <= 0 ? say('조건이 모두 채워져, 이 조건이 깨지는지가 다음에 볼 것입니다.')
    : say(open === 1 ? '남은 조건 하나가 채워지는지가 다음에 볼 것입니다.' : '남은 조건들이 채워지는지가 다음에 볼 것입니다.');
}
