import { chromium } from 'playwright';
import { closeAll, startLocalServer, freePort } from './lib/browser-gate.mjs';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const port = (Number(process.env.AIO_SA03_PORT) || await freePort());
const baseUrl = `http://127.0.0.1:${port}/index.html`;
const appVersion = JSON.parse(readFileSync(resolve(root, 'version.json'), 'utf8')).version;
const oldVersion = 'v53.17';

const server = await startLocalServer(port, { label: 'sa03/server' });
let browser;
try {
  browser = await chromium.launch();
  const page = await browser.newPage();
  await page.addInitScript(({ oldVersion, appVersion }) => {
    const versionKey = '__aio_sa03_controller_version';
    const stateKey = '__aio_sa03_state';
    let controllerVersion = localStorage.getItem(versionKey) || oldVersion;
    const listeners = {};
    const state = JSON.parse(localStorage.getItem(stateKey) || 'null') || { version: controllerVersion, queries: 0, changes: 0, registrations: 0, reloads: 0 };
    if (!Number.isFinite(state.reloads)) state.reloads = 0;
    const persist = () => localStorage.setItem(stateKey, JSON.stringify(state));
    window.addEventListener('beforeunload', () => {
      state.reloads += 1;
      persist();
    }, { once: true });
    const controller = {
      postMessage(_message, transfer) {
        state.queries += 1;
        state.version = controllerVersion;
        persist();
        const port = transfer?.[0];
        if (port) setTimeout(() => port.postMessage({ version: controllerVersion }), 0);
      }
    };
    const serviceWorker = {
      get controller() { return controller; },
      addEventListener(type, listener) { (listeners[type] ||= []).push(listener); },
      register() {
        state.registrations += 1;
        persist();
        return Promise.resolve({
          scope: location.origin + '/',
          update() {},
          addEventListener() {}
        });
      },
      __triggerControllerChange() {
        controllerVersion = appVersion;
        localStorage.setItem(versionKey, controllerVersion);
        state.changes += 1;
        state.version = controllerVersion;
        persist();
        (listeners.controllerchange || []).forEach((listener) => listener());
      }
    };
    Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: serviceWorker });
    window.__aioSa03 = state;
    window.__aioSa03Trigger = () => serviceWorker.__triggerControllerChange();
  }, { oldVersion, appVersion });
  let navigations = 0;
  page.on('framenavigated', (frame) => {
    if (frame === page.mainFrame()) navigations += 1;
  });
  await page.route('**/*', (route) => route.request().url().startsWith(`http://127.0.0.1:${port}/`) ? route.continue() : route.abort());
  await page.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.waitForFunction((oldVersion) => window._aioSWVersion === oldVersion, oldVersion, { timeout: 30000 });
  const before = await page.evaluate(() => ({ version: window._aioSWVersion, state: window.__aioSa03 }));
  const navigationsBeforeControllerChange = navigations;
  // A takeover never reloads the page by itself (it cut chats short): the deployed revision is read and the reader is
  // offered the reload. Here the deploy named a newer version, so the notice must show; a second takeover reads again.
  const newerVersion = `${appVersion}.9`;
  await page.route('**/version.json', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ version: newerVersion }) }));
  await page.waitForFunction(() => typeof window.AIO_ARCH === 'object' && typeof window.AIO_ARCH.navigate === 'function', null, { timeout: 30000 });
  await page.evaluate(() => window.__aioSa03Trigger());
  await page.waitForFunction((appVersion) =>
    window._aioSWVersion === appVersion && !window._aioSWMismatchLogged,
    appVersion, { timeout: 30000 });
  await page.waitForFunction(() => document.getElementById('update-banner')?.classList.contains('show'), null, { timeout: 30000 });
  await page.waitForTimeout(500);
  const after = await page.evaluate(() => ({
    version: window._aioSWVersion,
    mismatch: window._aioSWMismatchLogged || '',
    state: window.__aioSa03,
    notice: document.querySelector('#update-banner .banner-text')?.textContent || '',
    noticeFor: document.getElementById('update-banner')?.dataset.aioNoticeFor || ''
  }));
  const ok = before.version === oldVersion && before.state.queries === 1
    && after.version === appVersion && after.mismatch === ''
    && after.state.changes === 1 && after.state.queries >= 2
    && after.state.reloads === 0 && navigations === navigationsBeforeControllerChange
    && after.notice === '새 버전이 배포되었습니다' && after.noticeFor === newerVersion;
  console.log(JSON.stringify({ ok, fixture: 'SA-03 SW-controller-fixture', appVersion, oldVersion, before, after, navigations, navigationsBeforeControllerChange }, null, 2));
  if (!ok) process.exitCode = 1;
} finally {
  await closeAll({ browser, server });
}
