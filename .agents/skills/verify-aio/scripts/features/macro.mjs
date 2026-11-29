// Map: features/macro.md
import { openFromNav, tabTo, expectText, expectCount, expectTabs } from '../lib/drive.mjs';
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
    ['매크로 기준과 표시된 다음 주요 발표', async (p) => {
      const basis = '#macro-board-basis';
      const reading = await expectText(p, basis, { pattern: /성장·물가|공식 발표와 미국 종가 기준/ });
      const nextRelease = await p.evaluate(async () => {
        const { marketInterpretation } = await import(new URL('./src/data/selectors/interpretation.js', location.href).href);
        const nextEvent = marketInterpretation(window).crossroads?.nextEvent;
        return nextEvent ? `${nextEvent.when || nextEvent.date} ${nextEvent.name}` : null;
      });
      if (!nextRelease) return { ...reading, nextRelease };
      await p.waitForFunction(({ basis, nextRelease }) => document.querySelector(basis)?.textContent.includes(`다음 주요 발표는 ${nextRelease}`), { basis, nextRelease });
      return { ...reading, nextRelease };
    }],
    // 요약: the quadrant and the list of chapter heads (macro-chapters.js headList, grouped 위험한가 / 버틸 만한가 / 어느 쪽으로).
    ['사분면 + 요인 장 머리 목록', async (p) => ({ ...(await expectCount(p, '#macro-regime > *', 1)), ...(await expectCount(p, '#macro-axes .mx-heads__row', 1)),
      ...(await expectText(p, '#macro-axes', { pattern: /위험한가[\s\S]*버틸 만한가[\s\S]*어느 쪽으로 작용하나/ })) })],
    // A head row opens its topic in 주제별; the release cards are that chapter's raw-table fold.
    ['주제별 → 고용의 다음 발표, 수치, 발표 지표 접힘', async (p) => {
      await p.getByRole('tab', { name: '주제별', exact: true }).click();
      await p.getByRole('tab', { name: '고용', exact: true }).click();
      const chapter = '#macro-chapters .mx-ch[data-chapter="labor"]:not([hidden])';
      const next = await expectText(p, `${chapter} .mx-ch__next`, { pattern: /다음 발표[\s\S]*바뀌는 조건/ });
      const numbers = await expectText(p, `${chapter} .mx-ch__more-title`);
      const fold = p.locator(`${chapter} details.macro-group-fold[data-fold="labor"]`);
      const heading = fold.locator(':scope > summary');
      await heading.waitFor({ state: 'visible' });
      if ((await fold.getAttribute('open')) === null) await heading.click();
      return { ...next, ...numbers, ...(await expectText(p, `${chapter} details.macro-group-fold[open] .macro-stat-grid`)) };
    }],
    // 자금 배관: the gauge chip, the three tanks and the gauge picture (the stress line shows when IORB is published).
    ['주제별 → 자금 배관의 게이지와 세 탱크', async (p) => {
      await p.getByRole('tab', { name: '자금 배관', exact: true }).click();
      const chapter = '#macro-chapters .mx-ch[data-chapter="plumbing"]:not([hidden])';
      return { ...(await expectText(p, `${chapter} .mx-ch__verdicts`, { pattern: /SOFR − IORB/ })), ...(await expectCount(p, `${chapter} .mx-ch__tank`, 3)),
        ...(await expectText(p, `${chapter} .mx-ch__viz`, { pattern: /SOFR − IORB|4주 변화/ })), marks: await p.$$eval(`${chapter} .mx-ch__mark`, (n) => n.length) };
    }],
    ['지표와 발표 → 수십 년 속 위치와 유가·금', async (p) => {
      await p.getByRole('tab', { name: '지표와 발표', exact: true }).click();
      return { ...(await expectText(p, '#macro-board')), ...(await expectCount(p, '#macro-commodities > *', 1)) };
    }],
    ['탭 금리와 환율', (p) => tabTo(p, '금리와 환율', 'page-fxbond')],
    ['국채 5개 만기 (% · bp)', async (p) => {
      const r = await expectCount(p, '#rates-yields .rates-yield', 5);
      return { ...r, ...(await expectText(p, '#rates-yields', { pattern: /%[\s\S]*bp/ })), ...(await expectText(p, '#rates-basis', { pattern: /종가|고시/ })) };
    }],
    ['곡선 · 스프레드', async (p) => ({ ...(await expectText(p, '#rates-curve')), ...(await expectText(p, '#rates-spreads')) })],
    ['환율 카드', async (p) => {
      await p.getByRole('tab', { name: '환율', exact: true }).click();
      await p.locator('#rates-fx-grid > *').first().waitFor({ state: 'visible' });
      return expectCount(p, '#rates-fx-grid > *', 3);
    }]
  ]
};
