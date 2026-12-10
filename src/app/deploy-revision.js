// A tab keeps the build it loaded, but Pages serves only the newest one: after a deploy the old build's hashed chunks
// are gone and a lazily loaded screen fails. One reader compares the deployed revision with the running one and one
// notice (#update-banner) offers the reload. This module sits in the boot graph on purpose: a lazy chunk of the old
// build is exactly what can no longer load.
const FIRST_CHECK_MS = 2 * 60 * 1000;
const CHECK_MS = 15 * 60 * 1000;
const CHUNK_RE = /src\/chunks\/[^/?#"'\s]+\.(?:js|css)/;
const states = new WeakMap();

const readJson = (root, path) => root.fetch(new URL(path, root.location.href).href, { cache: 'no-store' })
  .then((response) => (response.ok ? response.json() : null)).catch(() => null);

// deployment.json is written by the Pages deploy (app version + every shipped code file and its hash); where no deploy
// step ran (local serving) version.json alone names the revision.
export async function readDeployedRevision(root) {
  const deployment = await readJson(root, 'deployment.json');
  if (deployment?.appRevision) return { version: deployment.appRevision, files: deployment.bundle?.files || null };
  const version = await readJson(root, 'version.json');
  return version?.version ? { version: version.version, files: null } : null;
}

// The one notice. A revision the reader closed stays closed; a newer one, or a screen that cannot open, shows again.
export function showNewVersionNotice({ documentRef, key = '', force = false } = {}) {
  const banner = documentRef?.getElementById?.('update-banner');
  if (!banner) return false;
  if (!force && banner.dataset.aioNoticeFor === key && !banner.classList.contains('show')) return false;
  banner.dataset.aioNoticeFor = key;
  const text = banner.querySelector('.banner-text');
  const sub = banner.querySelector('.banner-sub');
  if (text) text.textContent = '새 버전이 배포되었습니다';
  if (sub) sub.textContent = '새로고침';
  banner.classList.add('show');
  return true;
}

// True when the deployed build is not the one this tab runs: another version, a chunk this page loaded (or the URL that
// just failed) missing from the deployed files, or a code-file set unlike the first one this tab saw.
export async function checkForNewDeployment({ root, documentRef, failedUrl = '', force = false } = {}) {
  if (typeof root?.fetch !== 'function' || !root.location) return false;
  const deployed = await readDeployedRevision(root);
  if (!deployed) return false;
  let state = states.get(root);
  if (!state) states.set(root, state = {});
  const files = deployed.files;
  const fingerprint = files ? JSON.stringify(files) : '';
  const links = documentRef?.querySelectorAll?.('link[rel="modulepreload"],link[rel="stylesheet"]') || [];
  const loaded = [...links, { getAttribute: () => failedUrl }].map((link) => (String(link.getAttribute('href') || '').match(CHUNK_RE) || [])[0]).filter(Boolean);
  const running = String(root.AIO?.version || '');
  const changed = Boolean((running && deployed.version !== running)
    || (files && loaded.some((path) => !Object.hasOwn(files, path)))
    || (fingerprint && state.baseline && fingerprint !== state.baseline));
  if (!changed) state.baseline ||= fingerprint;
  else showNewVersionNotice({ documentRef, key: deployed.version + fingerprint, force });
  return changed;
}

// Every reader gets the periodic check (paused while the tab is hidden); `aio:deployCheck` asks for one now (a service
// worker takeover, the operator's repository poll).
export function installDeployWatch({ root, documentRef } = {}) {
  if (typeof root?.fetch !== 'function' || typeof root.setTimeout !== 'function' || typeof documentRef?.addEventListener !== 'function') return () => {};
  let last = Date.now();
  let timer = null;
  const check = () => {
    last = Date.now();
    void checkForNewDeployment({ root, documentRef });
  };
  const schedule = (ms) => {
    root.clearTimeout(timer);
    timer = root.setTimeout(() => {
      if (documentRef.visibilityState !== 'hidden') check();
      schedule(CHECK_MS);
    }, ms);
  };
  const onVisible = () => { if (documentRef.visibilityState === 'visible' && Date.now() - last >= CHECK_MS) check(); };
  schedule(FIRST_CHECK_MS);
  documentRef.addEventListener('visibilitychange', onVisible);
  root.addEventListener('aio:deployCheck', check);
  return () => {
    root.clearTimeout(timer);
    documentRef.removeEventListener('visibilitychange', onVisible);
    root.removeEventListener('aio:deployCheck', check);
  };
}
