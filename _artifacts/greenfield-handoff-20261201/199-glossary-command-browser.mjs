import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';

const [fixture, output] = process.argv.slice(2);
assert.ok(fixture && output, 'usage: node <script> <function-replay-result> <output>');
const reference = JSON.parse(readFileSync(fixture, 'utf8'));
const origin = 'https://ysnle.github.io/aio-screener';
const url = (hash) => `${origin}/?audit=${Date.now()}#${hash}`;
const report = { observations: [] };
const browser = await chromium.launch();
const commandOptions = '#aio-command-results [role="option"]';
const shown = '#glossary-body details[open]';

async function command(page, query) {
  await page.keyboard.press('Control+k');
  const input = page.locator('#aio-command-input');
  await input.waitFor({ state: 'visible', timeout: 18000 });
  await page.locator('#aio-command-search [data-cmd-scope="term"]').click();
  await input.fill(query);
  await page.waitForFunction(() => document.querySelector('#aio-command-results')?.getAttribute('aria-busy') !== 'true' &&
    !document.querySelector('#aio-command-results .aio-data-state--loading'), undefined, { timeout: 18000 });
  return input;
}

try {
  for (const viewport of [{ width: 1440, height: 950 }, { width: 390, height: 844 }]) {
    const run = { viewport, stage: 'init', errors: [] };
    report.observations.push(run);
    const context = await browser.newContext({ viewport, hasTouch: viewport.width < 500, locale: 'ko-KR', serviceWorkers: 'block', extraHTTPHeaders: { 'cache-control': 'no-cache' } });
    try {
      await context.addInitScript(() => localStorage.setItem('aio_disclaimer_ack_v1', '1'));
      const page = await context.newPage();
      page.on('pageerror', (error) => run.errors.push(error.message));
      await page.route('**/*', (route) => route.request().method() === 'GET' && route.request().url().startsWith(`${origin}/`) ? route.continue() : route.abort());
      const deployment = await page.request.get(`${origin}/deployment.json?audit=${Date.now()}`);
      const { sourceSha, appRevision, deploymentRunId, deployedAt, bundle } = await deployment.json();
      run.deployment = { sourceSha, appRevision, deploymentRunId, deployedAt };
      const legacy = await page.request.get(`${origin}/js/aio-glossary.js?audit=${Date.now()}`);
      run.publishedDigest = createHash('sha256').update(await legacy.body()).digest('hex');
      run.sourceMatches = legacy.ok() && run.publishedDigest === bundle.files['js/aio-glossary.js'];
      await page.goto(url('sentiment'), { waitUntil: 'domcontentloaded', timeout: 27000 });
      run.stage = 'command-search';
      const input = await command(page, '이동평균');
      const commandRow = page.locator(commandOptions).filter({ hasText: /이동평균 \(50일선 · 200일선\)/ }).first();
      await commandRow.waitFor({ state: 'visible', timeout: 18000 });
      run.picked = await commandRow.innerText();
      await commandRow.click();
      await page.locator(shown).first().waitFor({ state: 'visible', timeout: 18000 });
      run.opened = await page.locator(`${shown} .aio-glossary-term`).first().innerText();
      run.modal = await page.locator('#glossary-modal').evaluate((node) => ({ count: window.GLOSSARY?.length, activeElement: document.activeElement?.className, content: node.getAttribute('aria-modal') }));
      await page.keyboard.press('Escape');
      await page.locator('#glossary-modal').waitFor({ state: 'hidden', timeout: 12000 });
      run.stage = 'short-alias';
      await command(page, 'P/E');
      await page.locator(commandOptions).filter({ hasText: 'Tudor Investment' }).waitFor({ state: 'visible', timeout: 16000 });
      run.pSlashE = { count: await page.locator(commandOptions).count(), rows: await page.locator(commandOptions).allInnerTexts(), status: await page.locator('#aio-command-results').innerText(), value: await input.inputValue() };
      await page.keyboard.press('Escape');
      await page.locator('#aio-command-search').waitFor({ state: 'hidden', timeout: 12000 });
      run.stage = 'inline-mark';
      const mark = page.locator('.page.active .aio-term[data-term="공포·탐욕"]').first();
      await mark.waitFor({ state: 'attached', timeout: 18000 });
      const collapsed = await mark.locator('xpath=ancestor::details[not(@open)]').elementHandles();
      run.inlineFolds = [];
      for (const details of collapsed) {
        const toggle = await details.$(':scope > summary');
        if (toggle) { run.inlineFolds.push(await toggle.innerText()); await toggle.click(); }
      }
      await mark.waitFor({ state: 'visible', timeout: 22000 });
      if (viewport.width < 500) await mark.tap();
      else { await mark.focus(); await mark.press('Enter'); }
      const pop = page.locator('.aio-term-pop');
      await pop.waitFor({ state: 'visible', timeout: 12000 });
      run.inline = await pop.evaluate((node) => ({ title: node.querySelector('strong')?.textContent, first: node.querySelector('p')?.textContent,
        role: node.getAttribute('role'), focus: document.activeElement?.textContent }));
      await pop.getByRole('button', { name: '용어 사전에서 보기' }).click();
      await page.locator(shown).first().waitFor({ state: 'visible', timeout: 15000 });
      run.inline.destination = await page.locator(`${shown} .aio-glossary-term`).first().innerText();
      const body = page.locator(`${shown} .lu-gl-lead`).first();
      run.inline.definition = await body.innerText();
      run.stage = 'done';
    } catch (error) { run.failure = error.message; }
    finally { await context.close(); }
  }
} finally {
  await browser.close();
  writeFileSync(output, `${JSON.stringify(report, null, 2)}\n`);
}

assert.ok(report.observations.every((row) => row.stage === 'done' && row.errors.length === 0 && row.sourceMatches), JSON.stringify(report.observations.map(({ viewport, stage, errors, failure, sourceMatches }) => ({ viewport, stage, errors, failure, sourceMatches }))));
assert.ok(report.observations.every((row) => row.opened === '이동평균선(MA)'));
assert.ok(report.observations.every((row) => row.modal.count === reference.counts.full));
assert.ok(report.observations.every((row) => row.pSlashE.rows.every((option) => !option.includes('PER'))));
assert.ok(report.observations.every((row) => row.inline.destination === row.inline.title));
console.log(JSON.stringify({ views: report.observations.length, output }));
