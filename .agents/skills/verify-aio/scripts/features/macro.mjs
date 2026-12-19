// Map: features/macro.md
import { openFromNav, tabTo, expectText, expectCount, expectTabs, visibleText } from '../lib/drive.mjs';
import { hubForRoute } from '../../../../../src/ui/navigation/route-hubs.js';

const marketHub = hubForRoute('macro');

export default {
  title: '매크로 (국면 · 금리 곡선 · 환율)',
  steps: [
    ['시장과 매크로 → 매크로', async (p) => {
      await openFromNav(p, marketHub.label, 'page-signal');
      return tabTo(p, '매크로', 'page-macro');
    }],
    ['시장과 매크로의 허브 탭', (p) => expectTabs(p, marketHub.routes.map(({ label }) => label))],
    ['매크로 머리와 요인 집계', async (p) => ({
      ...(await expectText(p, '#macro-board-basis', { pattern: /금리 경로|매크로 요인/ })),
      ...(await expectText(p, '#page-macro', { pattern: /매크로 요인 \d+개 중 \d+개/ }))
    })],
    // 요약: the quadrant and the list of chapter heads (macro-chapters.js headList, grouped 위험한가 / 버틸 만한가 / 어느 쪽으로).
    ['사분면 + 요인 장 머리 목록', async (p) => ({ ...(await expectCount(p, '#macro-regime > *', 1)), ...(await expectCount(p, '#macro-axes .mx-heads__row', 1)),
      ...(await expectText(p, '#macro-axes', { pattern: /위험한가[\s\S]*버틸 만한가[\s\S]*어느 쪽으로 작용하나/ })) })],
    // A head row opens its topic in 주제별; the release cards are that chapter's raw-table fold.
    ['주제별 → 고용의 다음 발표, 수치, 발표 지표 접힘', async (p) => {
      await p.click('#macro-axes button[data-chapter="labor"]');
      const chapter = '#macro-chapters .mx-ch[data-chapter="labor"]:not([hidden])';
      const next = await expectText(p, `${chapter} .mx-ch__watch`, { pattern: /다음에 볼 것: .+/ });
      await expectText(p, `${chapter} .mx-ch__flip summary`, {pattern:/바뀌는 조건/});
      const numbers = await expectText(p, `${chapter} .mx-ch__more-title`);
      const fold = p.locator(`${chapter} details.macro-group-fold[data-fold="labor"]`);
      const heading = fold.locator(':scope > summary');
      await heading.waitFor({ state: 'visible' });
      if ((await fold.getAttribute('open')) === null) await heading.click();
      return { ...next, ...numbers, ...(await expectText(p, `${chapter} details.macro-group-fold[open] .macro-stat-grid`)) };
    }],
    // 자금 배관: the gauge chip, the three tanks and the gauge picture (the stress line shows when IORB is published).
    ['주제별 → 자금 배관의 게이지와 세 탱크', async (p) => {
      await p.getByRole('tab', { name: '요약', exact: true }).click();
      await p.click('#macro-axes button[data-chapter="plumbing"]');
      const chapter = '#macro-chapters .mx-ch[data-chapter="plumbing"]:not([hidden])';
      return { ...(await expectText(p, `${chapter} .mx-ch__verdicts`, { pattern: /SOFR − IORB/ })), ...(await expectCount(p, `${chapter} .mx-ch__tank`, 3)),
        ...(await expectText(p, `${chapter} .mx-ch__viz`, { pattern: /SOFR − IORB|4주 변화/ })), marks: await p.$$eval(`${chapter} .mx-ch__mark`, (n) => n.length) };
    }],
    ['지표와 발표 → 수십 년 속 위치와 유가·금', async (p) => {
      await p.getByRole('tab', { name: '지표와 발표', exact: true }).click();
      return { ...(await expectText(p, '#macro-board')), ...(await expectCount(p, '#macro-commodities > *', 1)) };
    }],
    ['탭 금리와 환율', (p) => tabTo(p, '금리와 환율', 'page-fxbond')],
    ['원자료 표 → 국채 5개 만기 (% · %p)', async (p) => {
      if (!(await p.locator('#rates-yields-fold').evaluate(el => el.open))) await p.click('#rates-yields-fold > summary');
      const r = await expectCount(p, '#rates-yields .rates-yield', 5);
      const basis = await expectText(p, '#rates-curve-basis', { pattern: /\d+\/\d+ 기준/ });
      const date = await visibleText(p, '#rates-curve .rates-curve-key.is-now');
      if (!date || !basis['#rates-curve-basis'].includes(date)) throw new Error('Curve date differs from the Treasury basis');
      return { ...r, ...(await expectText(p, '#rates-yields', { pattern: /%[\s\S]*%p/ })), ...basis };
    }],
    ['곡선 · 스프레드', async (p) => ({ ...(await expectText(p, '#rates-curve')), ...(await expectText(p, '#rates-spreads')) })],
    ['환율 카드', async (p) => {
      await p.getByRole('tab', { name: '환율', exact: true }).click();
      await p.locator('#rates-fx-grid > *').first().waitFor({ state: 'visible' });
      return expectCount(p, '#rates-fx-grid > *', 3);
    }]
  ]
};
