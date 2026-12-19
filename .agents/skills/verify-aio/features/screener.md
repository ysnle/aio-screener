# 스크리너

스크리너는 선택한 시장의 조건 통과 수와 판정 제외 수를 표시한다. 시장과 종목 범위는 상단에 있고, 조건 편집 아래의 표에서 찾기·섹터·보기와 기간별 흐름은 표의 표시 범위를 바꾼다. 실행한 조건과 사후 검증 대상은 유지된다.

## Sub-features

- 수익률 흐름 — 같은 종가 기준으로 3개월과 최근 1개월을 비교한다. 두 기간이 모두 확인된 종목만 포함하며 보합은 따로 둔다. 좁은 화면에서는 흐름별 보기를 펼친다.

- `screener-market` — `#scr-listing-market` is a `<select>` (미국 default / 한국); changing it resets selection, compare and the page limit.
- `screener-rows` — ranked rows `#screener-results-body tr[data-aio-screener-ticker]`, 12 per page; `N개 더 보기` adds 12. The pass count is `#scr-conditions .scr-result-count`; `#scr-table-status` says how many rows the table shows and its order.
- `screener-conditions` — `조건 추가` (`#scr-add-condition`) opens the editor `#scr-condition-panel` in place inside the block: market/cap/setup, 백분위 하한, RSI, 모멘텀, 관심 종목만, 조건 통과만, and the custom condition chips. Each applied condition becomes one chip in `#scr-active-filter-chips`: the screen's own conditions (`remove-screen-condition`) first, then the editor's; its `×` (`clear-filter`) clears the same control.
- `screener-view` — `보기` (`#scr-view-button`, label `#scr-view-label`) opens `#scr-view-panel`: the five weight views (균형·모멘텀·스윙·가치·저리스크) each set the ranking weights and the table's columns together, plus 정렬 `#scr-order` and 종목 범위 `#scr-universe-scope`.
- `screener-search` — `#scr-text-search` (`/` focuses it) narrows rows; clearing restores them.
- `screener-why` — clicking a row opens `#scr-why-drawer` (`#scr-why-title` starts with the ticker); its `[data-aio-screener-action=open-ticker]` opens 종목 with exactly one visible return to the screener.
- `screener-developer` — `#scr-developer-drawer` (ScreenDefinition JSON, funnel `#scr-funnel-*`, run history) renders only with `body.aio-dev-mode`.

## How to get to it (user POV)

- Sidebar 내 투자 › 스크리너.
- Deep link `#screener`.

## Driving it with verify-aio

Open `.scr-flow-fold`, check column alignment, select a nonempty group by keyboard, compare the observed table size and pass count, and clear `#scr-flow` to restore the original list.

Preconditions:

- Doctor OK; screener snapshot in `public-data/`.

- **Open.** Click sidebar `스크리너`. `page-screener` active.
- **Market + rows.** Select `US` in `#scr-listing-market`; ≥1 ranked row.
- **Condition chip.** Click `조건 추가`, set `#scr-rsi-min` to 50, press Escape: the panel closes, focus returns to `조건 추가`, one RSI chip shows, and the passing count does not grow. Click the chip's `×`: the chip goes and the original row set comes back.
- **보기.** Click `보기`, choose `모멘텀`: `#scr-view-label` reads 모멘텀 and the table header changes. Choose `균형` again to restore.
- **Search.** Press `/` (focus lands in 표에서 찾기), type the first row's ticker: rows shrink and keep it; clearing restores the exact count.
- **More.** If `더 보기` is visible, clicking it adds rows; otherwise the step records `skipped` with the row count.
- **Why → 종목.** Click the first row's cell: drawer opens titled with the ticker. Click `open-ticker`: `page-ticker` names it.
- **Proof.** `drive screener` evidence folder.

## Gotchas

- The loading row is the shared skeleton (`.aio-state.is-loading`); wait for `data-aio-screener-ticker` rows.
- Producers run only in GitHub Actions. Once a newer US session has closed, a local `public-data/screener.json` marks every US row STALE and the table shows `… 최신 거래일 기준이 아니어서 순위 판정을 보류했습니다` (P1673). This is an environment state, not a regression: refresh public-data from origin's data commits before treating it as a failure.
- The funnel and the JSON editor are in the developer drawer, which only 개발자 모드 shows. A user-path drive does not read them.
- 12 rows is the page size, not the snapshot size.
- On a phone the block is the picker with the count, then one chip row that scrolls sideways. Escape closes the editor and the 보기 panel; a click outside closes only 보기.
- A row click opens the drawer, not 종목; the drawer button does that.
