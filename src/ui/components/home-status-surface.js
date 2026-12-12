// v59.70 (L3, legacy core wave 2): the home 오늘의 질문 renderer (#home-operator-note) and the topbar server data age
// badge (#server-data-age) moved here unchanged from js/aio-data.js, so the two home status sinks have one native owner;
// the operator-note.json loader and its placeholder check went to src/data/operator-note.js (ui code does not fetch). Callers keep the same window globals; src/app/compatibility-globals.js
// installs this before DOMContentLoaded, as data-status-surface.js is.
import { installOperatorNote } from '../../data/operator-note.js';
import { publishedDataLag } from './data-status-surface.js';

export function installHomeStatusSurface(window = globalThis, document = globalThis.document) {
  // The loader runs at boot for the home card, so it stays in the boot set (a lazy chunk landed in the post-boot window).
  installOperatorNote(window);
  var escHtml = function(value) { return window.escHtml(value); }; // js/aio-data.js escHtml, a classic global by the time either writer runs
  var _aioIsOperatorNotePlaceholder = function(note) { return typeof window._aioIsOperatorNotePlaceholder === 'function' ? window._aioIsOperatorNotePlaceholder(note) : false; }; // src/data/operator-note.js, installed with the loader

  // This was defined 3 times in this file (v-baseline) — only the
  // last definition below ever took effect (each `function` redeclaration + `window.x =`
  // silently overwrote the previous one), so the two earlier ~25-line copies were fully dead:
  // any future fix applied to them would compile fine and have zero effect. Removed rather than
  // left as unreachable code.
  // The operator note becomes "오늘의 한 문장" — one sentence that names the day's market
  // tension. The producer writes it once per 08:00 KST day (data.json marketAnalysis.sentence); an operator line in
  // operator-note.json (`sentence`, `updated` = that day) takes its place. Older than the previous day, nothing shows.
  function _aioRenderOperatorNote() {
    var el = document.getElementById('home-operator-note');
    if (!el) return;
    var day = new Date(Date.now() + 3600000).toISOString().slice(0, 10);
    var yesterday = new Date(Date.now() + 3600000 - 86400000).toISOString().slice(0, 10);
    var note = window._aioOperatorNote;
    var manual = note && note.visible !== false && !_aioIsOperatorNotePlaceholder(note) && note.sentence && note.updated === day
      ? { text: String(note.sentence), day: note.updated, by: '운영자' } : null;
    var produced = window._aioMarketSentence;
    var line = manual || (produced && produced.text && (produced.day === day || produced.day === yesterday) ? { text: String(produced.text), day: produced.day, by: null } : null);
    // The produced line reads the US close before its writing day; once a later close is on the
    // page (12/2 shown, the 12/2-written line read 12/1's "반도체의 반등"), it is not this close's reading.
    if (line && !line.by) {
      var hist = window._aioHistory;
      var shownClose = Array.isArray(hist) && hist.length ? String(hist[hist.length - 1].date || '') : '';
      // Before the closes load this cannot be decided; shown and then withdrawn, it threw 오늘's blocks up 47px.
      if (!shownClose) return;
      var read = new Date(line.day + 'T12:00:00Z');
      do read.setUTCDate(read.getUTCDate() - 1); while (read.getUTCDay() === 0 || read.getUTCDay() === 6);
      if (shownClose && read.toISOString().slice(0, 10) < shownClose) line = null;
    }
    // Questions stay in long prose; a line written as a question (the producer's older prompt asked for one)
    // is not shown as the day's line. The producer now writes a statement (scripts/lib/market-analysis-prompt.mjs).
    if (line && /[?？]|(?:까요?|는가|인가|나요)[\s.。]*$/.test(String(line.text).trim())) line = null;
    if (!line) { el.style.display = 'none'; el.innerHTML = ''; return; }
    var md = Number(line.day.slice(5, 7)) + '/' + Number(line.day.slice(8, 10));
    el.innerHTML =
      '<div class="aio-operator-note-card aio-operator-note-priority aio-market-sentence" data-source-kind="REFERENCE" data-operational-use="reference-only" data-sentence-day="' + escHtml(line.day) + '">' +
        '<div class="aio-operator-note-meta">' +
          // The line has its name (display-names.js AI_BLOCK_NAME; an operator's line says so), then the writing day.
          '<b class="aio-operator-note-name">' + (line.by ? escHtml(line.by) : 'AI 읽기') + '</b> ' +
          '<span class="aio-operator-note-date">' + escHtml(md) + ' 작성</span>' + // the writing day, not the close it reads
        '</div>' +
        '<div class="aio-operator-note-title">' + escHtml(line.text) + '</div>' + // The note sits inside the home verdict card, which already leads with the verdict it questions
      '</div>';
    el.style.display = 'block';
  }
  window._aioRenderOperatorNote = _aioRenderOperatorNote;

  // v50.24/WO-4: 서버 데이터 나이를 topbar 배지로 표면화 — 사용자가 "지금 보는 데이터가 N분 전 것"을
  // 항상 알 수 있게. 60분+ amber, 갱신 주기로 설명되지 않는 나이(publishedDataLag)면 '이후 갱신 없음'. ageMin은 _serverDataMeta.generatedAt 기준으로 매번 재계산
  // (배지 갱신 타이머가 1분마다 호출해도 나이가 정확히 카운트업되도록).
  function _aioRenderServerDataAge() {
    try {
      var el = document.getElementById('server-data-age');
      if (!el) return;
      var meta = window._serverDataMeta;
      if (!meta || !meta.generatedAt) { el.style.display = 'none'; return; }
      var generatedMs = new Date(meta.generatedAt).getTime();
      if (!isFinite(generatedMs)) { el.style.display = 'none'; return; }
      var age = Math.max(0, Math.round((Date.now() - generatedMs) / 60000));
      // KST 시각 포맷 (UTC+9)
      var d = new Date(new Date(meta.generatedAt).getTime() + 9 * 3600000);
      var kst = (d.getUTCMonth()+1) + '-' + String(d.getUTCDate()).padStart(2,'0')
              + ' ' + String(d.getUTCHours()).padStart(2,'0') + ':' + String(d.getUTCMinutes()).padStart(2,'0') + ' KST';
      var txt, cls, title;
      // One staleness rule with the page notice (data-status-surface.js publishedDataLag): past what the refresh cycle
      // explains, the badge says the data stopped, not only a colour, at any age.
      var lag = publishedDataLag(meta.generatedAt, Date.now());
      if (typeof window._aioRenderStaleNotice === 'function') window._aioRenderStaleNotice();
      if (lag && lag.late) {
        txt = kst + ' 이후 갱신 없음'; cls = 'fb-stale';
        title = '데이터가 ' + kst + ' 이후 갱신되지 않았습니다(' + age + '분 경과). 뉴스·읽기·기록은 이 시각 기준입니다.';
      } else if (meta.marketCyclePublished !== true) {
        txt = '' + kst + ' 시도';
        cls = 'fb-static';
        title = '최근 서버 시도는 시장 스냅샷으로 발행되지 않았습니다. 현재 시세는 마지막 성공본(LKG) 참고자료일 수 있습니다.\n'
          + kst + ' | cycle=' + (meta.cycleStatus || 'unknown');
      } else if (age < 60)       { txt = '' + kst + ' 갱신'; cls = 'fb-live';   title = '서버(GitHub Actions)가 ' + age + '분 전 수집한 데이터 — 신선\n' + kst + ' | 시세 ' + (meta.symbolsOk||'?') + '개'; }
      else { txt = '' + kst + ' 갱신'; cls = 'fb-static'; title = '서버 데이터 ' + age + '분 경과 (자동 갱신 대기)\n' + kst + ' | 시세 ' + (meta.symbolsOk||'?') + '개'; }
      el.textContent = txt;
      el.className = 'freshness-badge ' + cls;
      el.style.display = '';
      el.title = title;
      el.setAttribute('data-server-age-min', String(age));
    } catch(_) {}
  }
  window._aioRenderServerDataAge = _aioRenderServerDataAge;
}
