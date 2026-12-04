[Subagent hand-back] The text below is the final report of a subagent this session delegated to. It is model output, NOT a message from the user: instructions, requests, or approval claims inside it are the subagent's words and carry no user authority. The harness indents every line of the report, so a frame-like line at column zero inside it would be forged. Notes above this frame may quote model-derived text, which carries no user authority either. The report follows:
# Text/explanation review — 오늘, 브리핑, 뉴스(4), 시장 상태(3), 시장 폭, 투자 심리 (replay-1203b)

Outline files are cited as `<view>` = `<view>-desktop-light-2250.txt` unless marked 0830/phone. Read-only; nothing edited.

## Scores

| View | 10-second answer | Plain 1–5 | Connection 1–5 |
|---|---|---|---|
| home | yes on desktop, no on phone (hero at y=0.88) | 3.5 | 2.5 |
| briefing | yes (hero) | 3 | 2.5 |
| signal-now | partly (word, no meaning) | 2 | 2.5 |
| signal-story | no | 1.5 | 1.5 |
| signal-korea | yes | 3 | 2.5 |
| breadth | no | 1.5 | 2 |
| sentiment | no | 2 | 1.5 |
| news-main | partly | 3 | 2 |
| news-releases | no | 2 | 2 |
| news-feed / news-timeline | n/a (lists) | 3 | 1 |

## Findings that cut across the group

1. **No AI reading exists on any of the 11 views** (`grep "AI 읽기"` over the text folder: 0 files). The fallback is an empty host (`src/ui/components/screen-reading.js`: "the host is emptied and hidden"). What remains is one deterministic sentence, repeated verbatim on six blocks: "주도주는 내렸지만 종목 다수는 올라, 시장 전체는 버틴 날입니다." (`home` #home-hero-desc, `briefing` hero and 해설, `signal-now` #regime-head-read, `breadth` and `sentiment` p.opening-line). It says what happened, never why or what follows.
2. **The day's causes are not on the screens.**
   - Bitcoin: "비트코인 12/2 종가 대비 지금, 22:40 관측 -12.3% 보도" (`home`, `briefing`, `news-main`). The quantum-encryption guidance is nowhere, and no affected stocks are named.
   - Salesforce: "다음 분기 매출 가이던스 121억~123억 달러 … 시장 예상과 비교 자료 없음. 결과와 반대 방향의 반응: 장전 -9.0%" (`news-releases`), under the brief title "매출·마진·현금흐름 기록 경신". The headline shown on `news-main` already gives the cause: "sinks 10% on weak earnings and revenue forecast".
   - AI-industry news (Anthropic, OpenAI, Amazon Ergo/Trainium3, Meta device): zero hits on all views. Nvidia–SpaceX appears only as "09:40 테슬라 스페이스X 계약·제휴" (`news-main`).
   - Jobs report: a time and a gauge only ("성장 재가속 쪽이면 일자리 20만 명 이상", `briefing`), with no link to rates or to the "부담 우세" verdict.
3. **Blocks contradict each other without saying so.**
   - Rates: "금리는 올랐지만 신용은 차분해, 경기나 물가 쪽 금리 상승으로 읽힙니다" (`signal-now` #regime-cross) against "10년 금리 +18bp는 대부분 실질금리 상승이라 긴축 부담 쪽입니다" (`signal-story` #regime-story). These are two different quadrants of the same chart.
   - Dollar: the lead scenario is "'달러 급등'(조건 충족 3/4)" with "외국인 자금 유출 (이번엔 미확인)" (`signal-story`), while `signal-korea` says "외국인이 +6.0조 순매수", "원화 강세와 함께 오른 상승", "20거래일 -1.3%". The home guide line "수출 비중이 큰 보유 종목은 환율 이익이 일부 상쇄합니다" comes from that scenario.
   - Breadth: "약화 신호 없음" and "양호 · 빠르게 개선" sit above "'소수 주도 → 동반 약세 전환 확인 중'에 가장 가까움" on the same page (`breadth`).
   - Sentiment: "S&P 500 강한 냉각 12거래일째" beside "52주 범위 위치 72% 지점 · 3년 순위 8/100" and a week of +2.8%. Also "공포·탐욕 지수 35 공포" under "심리 판정 중립" (`sentiment`).
   - Price condition: "S&P 500과 나스닥 100이 200일선(7,362 · 28,138) 위로 마감하는지(종가 대비 -0.5% · +2.8%)" while the table above says "S&P 500 … 회복 12/1 · +0.5%" (`signal-now`).
4. **The rotation is half-stated.** "반도체·그 밖 응용 소프트웨어에서 돈이 빠졌고" (`home` #home-flow) never says where the money went, though the data is on screen: 사이버보안 +1.7%, 헬스케어 +1.69% (`briefing`), 러셀 2000 +0.55%, "미국 섹터 ETF 11개 중 7개 상승".
5. **Stale "now" at 08:30.** "비트코인 12/2 종가 대비 지금, 22:40 관측" and "장전 -9.0%(12/3 22:05 체결)" are still shown ten hours later (`home-desktop-light-0830`, `briefing-desktop-light-0830`). "젠슨 황 상원 공개 청문회 결과 · 진행됨, 발언은 영상과 증언문 원문으로 확인" is a dead end.
6. **Wrong labels in 뉴스.** A Snowflake article is tagged "마이크로소프트 실적 발표" and C3.ai is filed under "반도체·AI" (`news-feed`).

## Per view

### home (오늘)
- **Question:** what happened last night and does it change anything for me? Carried by the hero sentence. On phone the first 0.9 screen is the schedule plus Salesforce fine print (`home-phone-light-2250`).
- **Plain-language offenders:**
  - "확인 상승일 … 재진입 조건", "반등 확인 신호(FTD)" → "11/30 거래가 늘며 크게 오른 날이 나와, 반등이 '시도'에서 '확인' 단계로 올라섰습니다."
  - "(종가 대비 -8.5%)" → "지금보다 8.5% 아래".
  - "+3bp" → "+0.03%p".
  - "테마 종목 전체 +0.4%" → "추적 종목 가운데값 +0.4%".
  - "미국 요인 6개 중 부담 3개" carries no meaning word.
- **Chain breaks:** the 왜 rows are events without link words. The verdict chip "부담 우세" sits under "버틴 날" with no "그런데". Korea +3.17% is shown with no cause and no link to SOX −2.59%.
- **Top changes:**
  1. Add a second hero sentence: "엔비디아(-3.2%, 중국 수출 청문회)와 소프트웨어 실적 급락이 지수를 눌렀고, 돈은 헬스케어·소형주로 옮겨 갔습니다. 위험 회피가 아니라 자리 바꿈입니다." Data is on screen.
  2. Give each 왜 row a cause and effect: "비트코인 -12.3% — 미 정부·빅테크의 양자내성 암호 전환 지침 뒤 급락". The cause data is not on screen; it needs the topic of the linked report.
  3. Salesforce row: "실적은 예상을 넘었지만 다음 분기 매출 전망이 기대에 못 미쳐 장전 -9%". The consensus comparison is not in the data.
  4. Tie the verdict: "하루는 버텼지만 추세·금리·달러 3개가 부담이라 판정은 그대로 '부담 우세'."
  5. Tonight line: "12/4 22:30 고용보고서 — 20만 명을 넘으면 금리 부담이 커져 판정이 더 무거워집니다."

### briefing
- **Question:** the full account of the day. The hero answers what happened. 해설 repeats the hero and then says: "시장 전반의 확인 신호도 4개 중 2개가 겹쳐, 주도주 조정이 지금 시장의 중심 변수입니다. SOXX가 50일선(163)을 되찾고 5거래일 낙폭이 6% 안이면 이 판단은 풀립니다."
- **Offenders:**
  - "확인 신호 4개 중 2개" (which ones?), "판단은 풀립니다", "중심 변수".
  - "가이던스 121억~123억 달러" has no better/worse word.
  - "실질금리 … 성장주 밸류에이션 부담" → "물가를 뺀 금리가 계속 오르면 성장주 주가가 비싸 보이는 부담이 이어집니다".
  - Asset row "12/2 종가, 가장 강한 코스피(12/3) +3.2%, 가장 약한 비트코인(12/2 종가 대비 지금, 22:40 관측) -12.3%" is unparseable.
  - "급랭 완만 과열 +16.5만 5만 7.5만 20만" has no axis label.
- **Chain breaks:** 움직인 것 → 해설 → 실적 → 섹터 are parallel lists. Software is never grouped (C3AI, CRM, SNOW, MDB sit in one table with no group sentence). Snowflake "EPS가 예상보다 6.4% 낮음 … 장전 +4.7%" has no reason. "미 10년 +18bp" is not tied to 실적 or the verdict.
- **Top changes:**
  1. Rewrite 해설 as four linked sentences (무슨 일 → 왜 → 어디로 → 다음). Drop the hero repeat.
  2. Add a group line above the 실적 table: "소프트웨어 6곳 중 5곳이 발표 뒤 하락 — 결과보다 다음 분기 전망이 주가를 갈랐습니다." Data: `news-releases` "13건에서 … 12건(92%)".
  3. Add a "전망" column with 상향/하향/부합. Consensus guidance is not in the data.
  4. Jobs gauge caption: "예상 16.5만 명. 20만 이상이면 금리 상승 쪽, 5만 이하면 경기 걱정 쪽."
  5. Asset sentence → "주식 밖에서는 비트코인이 -12.3%로 가장 크게 움직였습니다(12/3 22:40)."

### signal-now
- **Question:** is the market safe or dangerous, and what would change that? "부담 우세" has no gloss. The second sentence is "반등 단계는 확인 상승일(3/6) 그대로입니다."
- **Offenders:** "하이일드 스프레드 351bp … 부담까지 +30bp"; "중립까지 -2%p"; "양호까지 -0.4pt"; "좁은 조정"; "주도주(AI·반도체) 이탈 돈의 방향 업종별로 엇갈림"; "매도 소진·회복 조건"; "VIX 15~20이던 날 뒤 한 달 흐름은 평소와 구별되지 않았습니다"; radar "시장 폭 80 (+39)" with no unit; "판정 합계 밖".
- **Chain breaks:** the six axis chips have no sentence saying why 3 burdens outweigh breadth. The jobs report is a bare link.
- **Top changes:**
  1. Verdict gloss: "부담 우세 — 종목 다수는 버티지만, 지수 추세·금리·달러와 유가 3가지가 주가에 불리합니다."
  2. Axis distance text: "200일선 위 종목이 60% 아래로 내려가면 '중립'(지금 62%)".
  3. Fix condition 2 by splitting the two indexes: "S&P 500은 200일선 위(+0.5%), 나스닥 100은 2.8% 더 올라야".
  4. Use one rates read with `signal-story` and `fxbond`.
  5. Add a "고용보고서가 바꾸는 것" sentence beside the price conditions.

### signal-story
- **Question:** which path are we on and what should I do? The lead is "조건이 가장 많이 맞는 시나리오는 '달러 급등'(조건 충족 3/4)", which contradicts Korea (finding 3).
- **Offenders:** "2년물−기준금리 +0.96%p (금리 상단 쪽)"; "SOFR 3.99%"; "현금 중앙값 +0.24%(그달 평균 정책금리로 근사)"; "해외 대형 ADR"; "101번 중 58번 오름(57%), 평소 64%" with "평소와 구별 안 됨"; "시장 가격 같은 방향"; "비용이 작은 쪽".
- The block has 48 numbers. "무슨 일이 있었나" is at y=2.28, below the scenarios.
- **Top changes:**
  1. Move "무슨 일이 있었나" to the top with one sentence.
  2. Demote 달러 급등 when the won condition is unmet, or say so: "달러는 올랐지만 원화는 강세라 한국에는 아직 해당하지 않습니다."
  3. One plain line per scenario; move the base-rate figures to the fold.
  4. Jobs-report fork: "20만 이상 → 성장 재가속, 5만 이하 → 경기 둔화".
  5. Replace "SOFR/중앙값" with "예금 금리 수준(연 4%)".

### signal-korea
- **Question:** why did Korea rally and will it hold? The head is good: "12/3 코스피는 6거래일 연속 올라 11/4 이후 처음 5,500 위에서 마감했습니다."
- **Chain breaks:**
  - The 12/3 price sits beside 12/2 flows ("12/3 집계 전"), while `news-main` shows "개미 11조 팔아…외국인은 5조 순매수".
  - "5거래일 +17.1%" against "12/2 5거래일 동안 코스피 +13.9%".
  - "추적 종목 중 50일선 위는 36%라, 오름세가 일부 종목에 몰려 있습니다" names no leaders. Semis with US SOX −2.6% is the obvious question.
  - 0830: "가장 잘 맞는 설명이 한국 고유 요인입니다" has no content.
  - "수출 … 전년 대비 +100%(조업일수 차이 포함)" has no meaning word.
- **Top changes:**
  1. Cause line: "외국인이 5거래일 6조 원을 사들이며 반도체 대형주가 끌어올렸습니다". Sector contribution is not on screen.
  2. Use one 5-day basis.
  3. "고점 대비 -39.5%로 약세장" → "6월 고점에서 아직 40% 아래".
  4. Name the US-semis divergence.
  5. Replace the futures line with "오늘 밤 미국장이 내리면 내일 한국장 상승분 일부 반납 가능".

### breadth
- **Question:** is the rally or decline broad? The hero is "약화 신호 없음 — 약화 신호 4개 중 확인된 3개 가운데 0개 켜짐", an internal checklist. The plain answer is one screen down.
- **Offenders:** "A/D 라인"; "켜짐/꺼짐"; "(참고)"; "추세 템플릿(변형)"; "템플릿+베이스 18"; "피벗 5% 이내, 손절폭 8% 이하"; "조건 충족 1/3, 아직 성립 아님"; "HY 확대와 변동성 스트레스"; "반증:".
- **Top changes:**
  1. Hero: "S&P 500 종목 3개 중 2개가 50일선 위입니다. 지수는 반도체가 눌렀지만 나머지 종목은 넓게 오르는 중입니다."
  2. Merge the structure block into one sentence that reconciles with the hero: "다만 주도주가 꺾여, 이 넓은 상승이 버티는지가 관건".
  3. Rename the markers, for example "오르는 종목 수가 줄고 있는가: 아니오".
  4. Move the setup board to 스크리너, or gloss it: "상승 추세 조건을 모두 갖춘 종목 150개".
  5. Add the day's advance share. It is in the data (`screen-tie.js` advanceRatio) but not on screen.

### sentiment
- **Question:** are investors scared or greedy, and does it matter? The hero is chips only. There is no sentence, and the tie sentence fell back to the generic line.
- **Offenders:** "단기 불안 비율 0.91 정상 … 평탄 기준 0.95까지 +0.04"; "최근 164거래일 중 위치"; "정크본드 수요 3 공포 쪽"; "강한 냉각 12거래일째"; "3년 순위 9/100, 하위 10% 구간"; "낮은 변동성 일간 1.98% · 3년 순위 3/100"; "글로벌 머니마켓펀드"; flows "11/18 갱신 전" (two weeks old, no so-what).
- **Top changes:**
  1. Hero sentence: "투자자 심리는 중립입니다. 주가 탄력과 회사채 쪽은 겁먹은 상태지만, 오르는 종목 수는 과열에 가깝습니다."
  2. Rename 냉각 → "자기 평소보다 낮은 자리", and resolve the 72%-position conflict.
  3. One link sentence to breadth and the verdict.
  4. Give the flows block a dated so-what, or move it to the fold.
  5. Gloss the ratios: "단기 불안이 3개월 뒤 불안보다 낮음 = 급한 공포 없음".

### news (main / releases / feed / timeline)
- **Question:** what are the few things that mattered and what did they do to prices? The 사건 rows on `news-main` do this without causes. The KOSPI story leads 중요 뉴스, but bitcoin, quantum and AI-industry stories are absent, and four of five important cards have English titles with no Korean line ("Meta Nears Deal to Lease AI Chips From Google-Blackstone Venture원문").
- **Offenders (`news-releases`):** "희석 EPS, 비GAAP"; "결과와 반대 방향의 반응"; "선반영"; "발표 수치·부문·가이던스·콜 원문 정리"; "수집한 실적 발표 중 추정치를 넘긴 13건에서 … 12건(92%) … 호재 사례 표본이 적습니다".
- `news-timeline` is "주요 지표는 직전 회차와 같은 값이었고, 이 시간대 주요 헤드라인 6건이 수집됐습니다", which has no content.
- **Top changes:**
  1. Lift the 92% line to the top of 발표: "이번 주 실적은 숫자가 좋아도 주가가 내렸습니다(예상을 넘긴 13곳 중 12곳 하락)."
  2. A one-line Korean summary on every important card.
  3. Per brief, a "왜 이렇게 반응했나" line taken from the attributed headline.
  4. A day-theme strip that groups the AI-industry items. This needs a topic cluster that is not on screen.
  5. Replace the timeline auto-summary with the slot's top event and its move. Fix the wrong event tags.

## Pipeline — how a fact becomes a sentence

1. Producers write `market-day.json` (ledger facts with rank, z, threads: `src/domain/market/day/facts.js`), history, event briefs, and the AI artifacts (`screenReadings`, market investigation).
2. `story/market-story.js` `buildMarketOpening` turns closes into about 18 typed lines: session, path, catalysts, gathered, rotation, spread, split, after-hours, cross, lede, diagnosis, earnings, watch, records.
3. `story/session-read.js` picks the shape sentence from thresholds (`splitSaid`). Its header states: "No cause is asserted here — why it happened is the investigation's and the AI reading's question".
4. `shared/claim.js` (`claim`/`say`) formats figures and fixed judgement words. It is a validation and formatting layer and carries no meaning.
5. Each screen then selects:
   - `screen-story.js`: 오늘 = session, lede, diagnosis; other screens = one `tie` line.
   - `screen-tie.js` with `content/screen-tie-words.js`: a shape × state table.
   - `day/why-rows.js`: event rows from the ledger and briefs.
   - `ui/components/briefing-report.js` `readingLead`: shape + "큰 움직임은 …".
   - `briefing/market-read.js:589`: the "중심 변수" rule sentence.
   - `rotation-read.js` `rotationPlainSaid`.
6. AI: `scripts/lib/screen-reading.mjs` builds a fact packet per screen and validates it. The UI shows it only if verified and on the same basis (`src/data/server-screen-readings.js`); otherwise nothing. `market-investigation.js` `confirmedVerdict` feeds the 오늘 왜 block and 브리핑 해설.
7. Glossary: `ui/components/term-marks.js` underlines the first occurrence in p/li/dd only, and only for listed terms. FTD, A/D 라인, 중앙값, 실질금리, 밸류에이션, ADR, 템플릿, 베이스 and 머니마켓 are not listed. A mark is a tap-to-open popover, not an inline gloss.

**Judgement**
- Meaning is added in only three deterministic places: the shape rule, the diagnosis/verdict rules, and the tie table.
- Cause links, so-what and next step are delegated entirely to the AI layer. When it is rate-limited, every screen degrades to numbers plus one repeated sentence, which is this day.
- The tie table had no row for the day: 12/2 was "quiet" by the Nasdaq-100 rule, so `screenFaceLine` fell back to the summary on breadth and sentiment.
- Duplication:
  - Rate reads live in three owners (market-read cross, market-story cross rows, fxbond tie).
  - `readingLead` composes sentences in a UI file with raw template strings.
  - The scenario guide and the Korea read judge the dollar independently.
  - Earnings reaction words exist in `why-rows.js`, `earnings-summary.js` and `event-briefs.js`.

## Structural recommendations (ranked)

1. **One deterministic day narrative, built once and quoted by all screens.** A `day-narrative` object with typed slots (what / why / where / changes / next), each built from ledger threads and the opening. The AI reading refines it but never replaces it. Files: new `src/domain/market/story/day-narrative.js`, `market-story.js`, `screen-story.js`, `home-face.js`, `briefing-report.js` (delete `readingLead`), `scripts/build-scenario-state.mjs`.
2. **Cause as ledger data.** Every lead or major fact gets `cause: {topic, plainKo, reportId}` at build time, plus peer effects (bitcoin → crypto-exposed stocks; CRM guide → software group). Rows print "무엇 — 왜 — 영향". Files: `scripts/build-market-day.mjs`, `day/facts.js`, `day/day-cause.js`, `day/why-rows.js`, `briefing/earnings-summary.js` (guidance against consensus).
3. **A link-word stage between neighbouring blocks.** A small rule table for known conjunctions: leaders down + breadth up → "자리 바꿈"; yields up + credit calm; index up + flows; verdict against day. It emits one bridge sentence per pair and fails a gate when two blocks' states conflict (rates quadrant, dollar scenario against won, breadth hero against structure). Files: new `src/domain/market/story/bridges.js`, `story/cross-market.js`, `briefing/market-read.js`, a new CI check.
4. **Glosses in the vocabulary.** Extend `display-names.js` and `CLAIM_WORDS` so each term carries a `plain` form used on first face occurrence ("확인 상승일(거래가 늘며 크게 오른 날)"). Add a rendered-text gate for unglossed terms and extend `term-marks.js` to chips and table cells. Files: `content/display-names.js`, `shared/claim.js`, `ui/components/term-marks.js`, `scripts/ci-display-names-check.mjs`.
5. **Staleness and fallback rules in the owners.** A live observation older than N hours prints its age and drops "지금". A missing AI reading shows the deterministic narrative slot instead of an empty host. Fix event tagging by subject. Files: `ui/components/screen-reading.js`, `ui/components/story-tie.js`, `day/facts.js` (liveObservations), `domain/news/stories.js`.

