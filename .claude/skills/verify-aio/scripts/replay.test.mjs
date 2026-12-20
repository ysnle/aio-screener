// Local integration check. Run explicitly with Playwright installed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'node:net';
import { once } from 'node:events';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import { instance, evidenceRoot } from './lib/instance.mjs';
import { driveOne } from './lib/drive.mjs';
import shell from './features/shell.mjs';

test('old startup log, same phone journey with and without recording', async (t) => {
  const probe = createServer().listen(0, '127.0.0.1');
  await once(probe, 'listening');
  const { port } = probe.address();
  await new Promise(resolve => probe.close(resolve));
  const scratch = mkdtempSync(join(tmpdir(), 'aio-verify-replay-'));
  process.env.TEMP = process.env.TMP = process.env.TMPDIR = scratch;
  const dir = join(scratch, 'aio-verify', String(port));
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'server.log'), 'AIO local server: previous launch\n');
  const server = instance(port);
  t.after(() => assert.ok(server.cleanup()));
  assert.ok(await server.launch());
  const browser = await chromium.launch();
  try {
    const run = `replay-${port}-${Date.now()}`;
    const options = { baseUrl: server.baseUrl, viewport: 'phone', run };
    const before = await driveOne(browser, 'shell', shell, options);
    assert.ok(before.ok);
    assert.equal(before.videos, undefined);
    const after = await driveOne(browser, 'shell', shell, { ...options, run: run + '-video', video: true });
    assert.ok(after.ok);
    const observations = report => report.steps.map(({ step, observed }) => ({ step, observed }));
    assert.deepEqual(observations(after), observations(before));
    const path = join(evidenceRoot, run + '-video', 'shell-phone');
    const { videos } = JSON.parse(readFileSync(join(path, 'report.json'), 'utf8'));
    assert.equal(videos.length, 1);
    const player = await browser.newPage();
    await player.goto(pathToFileURL(join(path, videos[0].file)).href);
    await player.waitForFunction(() => document.querySelector('video')?.videoWidth === 390);
  } finally {
    await browser.close();
  }
});
