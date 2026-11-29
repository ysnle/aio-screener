# 매크로

매크로 places the economy on a growth/inflation quadrant with the next major release and how macro moves stocks, and shows the Treasury curve, spreads, real rates and the dollar/won/yen on the rates tab.

## Sub-features

- `macro-next` — `#macro-board-basis` names the next major release when the shared scenario model has one. The 주제별 view has topic-specific next-release and change-condition rows.
- `macro-regime` — quadrant `#macro-regime`; `#macro-axes` lists each chapter head (`.mx-heads__row`) under 위험한가 / 버틸 만한가 / 어느 쪽으로 작용하나; chain `#macro-chain` (oil→inflation→Fed→rates→valuation).
- `macro-chapters` — 주제별 shows one chapter at a time (`#macro-chapters .mx-ch[data-chapter]`): head axis row, 근거 chips (`.mx-ch__verdicts`), picture, next release and change condition (`.mx-ch__next`), 숫자, and the official release cards as the chapter's raw-table fold (`details.macro-group-fold[data-fold=<chapter>]`). 자금 배관 adds the three tanks (`.mx-ch__tank`) and, once IORB is published, the SOFR − IORB bars with the dashed stress line (`.mx-ch__mark`).
- `macro-board` — the 지표와 발표 view keeps the decades-long position cards in `#macro-board` and oil/gold in `#macro-commodities`.
- `rates-yields` — published Treasury tenors in `#rates-yields .rates-yield` with `%` and `bp`, basis `#rates-basis`.
- `rates-curve` — `#rates-curve`, `#rates-spreads`, levels `#rates-levels`, axes `#rates-axes`.
- `rates-fx` — `#rates-fx-grid` (USD index, USDKRW, USDJPY); the 10-year yield is in the Treasury curve above. `그 밖의 통화` shows `시세 대기` locally.

## How to get to it (user POV)

- Sidebar 시장과 매크로, then the 매크로 hub tab.
- The shared hub has 시장 상태 / 시장 폭 / 투자 심리 / 매크로 / 금리와 환율. The macro views are 요약 / 주제별 / 지표와 발표.
- Deep links `#macro`, `#fxbond`.

## Driving it with verify-aio

Preconditions:

- Doctor OK.

- **Open.** Click sidebar `시장과 매크로`, then hub `매크로`. `page-macro` active; tabs match the five routes in the market hub.
- **Basis and next release.** `#macro-board-basis` leaves loading and shows its macro reading or official-release/US-close basis. When a next major release is available, the returned text includes it.
- **Regime.** In 요약, `#macro-regime` has children and `#macro-axes` has head rows under the three question groups.
- **Topic.** Open 주제별 and choose 고용. The visible chapter has next-release and change-condition rows, the 숫자 heading, and its 발표 지표 fold opens to a card grid.
- **Funding.** Choose 자금 배관. The chips name SOFR − IORB, three tank rows are drawn, the picture is the gauge (or the four-week split while IORB is missing).
- **Indicators.** Open 지표와 발표. `#macro-board` has text and `#macro-commodities` has cards.
- **Rates.** Tab `금리와 환율` → `page-fxbond`. The initial `금리` view already shows the tenor changes. At least 5 `#rates-yields .rates-yield`, visible text has `%` and `bp`; `#rates-basis` matches `/종가|고시/`.
- **Curve.** `#rates-curve` and `#rates-spreads` real text.
- **FX.** Click the `환율` view. The visible `#rates-fx-grid` contains ≥3 cards.
- **Proof.** `drive macro` evidence folder.

## Gotchas

- Treasury yields are the official daily fixing, a day behind the market close; the basis line says so.
- There is no `#macro-rates` element; rates live on `#page-fxbond` as `#rates-*`.
