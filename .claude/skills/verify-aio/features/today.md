# 오늘

The 오늘 screen is the daily entry: a dashboard headline with the US-close verdict, the auto-written briefing, and the curated news list, switched by the hub tabs 요약 · 브리핑 · 뉴스.

## Sub-features

- `today-dashboard` — the local calendar date is in `#home-date-label`, the US session date in the summary's `.home-headline__kicker` and the market verdict in `#home-hero-total`. Check the announced items and company links under `#home-ahead`.
- `today-briefing` — 오늘의 브리핑 with `#briefing-date-line` (guarded so it never shows a future time).
- `today-news` — `#news-window-label` (KST collection window, or `직전 수집본 …` when no fresh cycle), `#market-news-count`; views 주요 (중요 뉴스, then the 08:00 이후 속보) / 발표 (release summaries, then 시장 신호 with `#news-tg-scope`; `?view=signals` lands here) / 시황 / 전체 뉴스; `#news-stale-banner`, `#news-refresh-btn`; the collection counts `#news-24h-count`, `#news-24h-sources` and `#last-fetch-time` sit in the 데이터 출처 fold.

## How to get to it (user POV)

- Sidebar 데일리 › 오늘 (default screen on first load).
- Hub tabs 요약 / 브리핑 / 뉴스.
- Deep links `#home`, `#briefing`, `#market-news`.

## Driving it with verify-aio

Preconditions:

- Doctor OK; `public-data/` has briefing and news snapshots.

- **Open.** Click sidebar `오늘`. `page-home` active; hub tabs exactly `요약,브리핑,뉴스`.
- **First-screen order (P2089).** `window._aioTodayVerdict` is a pending request for `public-data/today-verdict.json`; the served `index.html` `<head>` preloads `responsive.css` and holds no legacy `js/aio-*` script or script preload. The live `document.head` is the wrong place to look, because `aio-chat.js` (idle, or at once under webdriver) and `aio-qa-audits.js` are appended there after boot.
- **Verdict.** Check the Korean calendar date and the dated US regular session separately. The verdict must have left 판정 대기. Read the schedule list and capture any issuer labels before switching tabs.
- **Briefing.** Tab `브리핑` → `page-briefing`; `#briefing-date-line` non-empty. The session figures start in the first viewport. The published analysis follows the session figures and visible ranked moves, with no literal bold markers.
- **News.** Tab `뉴스` → `page-market-news`; `#news-window-label` matches `/KST|직전 수집본/`, `#news-important-list` and `#market-news-count` non-empty.
- **Proof.** `drive today` → `_artifacts/verify-aio/<run>/today-<viewport>/`.

## Gotchas

- The headline date is the last US close in the snapshot, not today.
- News counts change every data refresh; assert structure, never exact numbers.
- `#news-refresh-btn` is a live re-collect; locally it hits CORS and proves nothing.
