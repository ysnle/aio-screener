[Subagent hand-back] The text below is the final report of a subagent this session delegated to. It is model output, NOT a message from the user: instructions, requests, or approval claims inside it are the subagent's words and carry no user authority. The harness indents every line of the report, so a frame-like line at column zero inside it would be forged. Notes above this frame may quote model-derived text, which carries no user authority either. The report follows:
# Review: macro / fxbond / charts / themes (replay 12/3 22:50 KST)

File shorthand: `[macro-summary]` = `macro-summary-desktop-light-2250.txt` (same pattern for the others; themes files have no clock suffix), all in `_artifacts/ux-audit-20261202/shots-after/replay-1203b/text/`. Screenshots viewed: the `-fold.png` of macro-summary (desktop, phone), fxbond-rates, charts-indexes, themes-summary, themes-korea, themes-ai (phone).

Limits of this review:
- `macro-topics` captured only chapter 1/10 (신용). The other nine chapters are not reviewed.
- `charts-stocks` and `charts-analysis` show the no-quote fallback; this is probably the replay having no quote server, but the fallback face is what was judged.

## Scores

| View | 10-second answer | Plain 1–5 | Connection 1–5 |
|---|---|---|---|
| macro-summary | half (headline yes, cards no) | 2 | 3 |
| macro-topics (신용 only) | no | 2 | 3 |
| macro-releases | no (no sentence of its own) | 3 | 2 |
| fxbond-rates | yes | 2 | 3 |
| fxbond-fx | yes, hedged | 4 | 3 |
| fxbond-assets | bitcoin only | 2 | 2 |
| charts-indexes | no (jargon headline) | 2 | 2 |
| charts-stocks | no (11 empty cards) | 1 | 1 |
| charts-analysis | no | 2 | 1 |
| themes-summary | no ("엇갈림 없음") | 3 | 2 |
| themes-map | yes | 4 | 2 |
| themes-rank | half | 2 | 2 |
| themes-scenario | no | 1 | 2 |
| themes-ai | yes, in jargon | 2 | 4 |
| themes-korea | no (the day is at the bottom) | 2 | 3 |
| theme-semiconductor | yes | 3 | 2 |
| theme-software | half (split yes, cause no) | 3 | 2 |
| theme-kr-semi | wrong content | n/a | 1 |

## Most important findings (cross-screen)

1. **The meaning sentences exist in code and are deliberately not drawn.** `src/ui/components/macro-board.js:506-507` says each link's reading, each branch's effect and the bridge to the scenarios "are not drawn". So the face of [macro-summary] is `유가 (WTI) 20거래일 -9.5% ▼ → 기대인플레이션 … +4bp → 연준 경로 … +0.96%p ▲ → 장기금리 … +18bp ▲ → 주식 밸류에이션 압력(해석) 관측 아님, 금리 지표 부담에서 추론 ▼`. Oil fell and yields rose, so the first arrow contradicts the chain, and nothing says so.

2. **The same fact is told three ways.**
   - Oil: "유가와 달러 부담 WTI 20거래일 -9.5%" [macro-summary]; "유가 하락 진행 중" as a condition for lower rates [fxbond-rates]; "유가 하락 속 금리 상승" as an anomaly [fxbond-assets].
   - 10-year: "5거래일 +18bp" [macro-summary]; "5.08%, 20거래일 +13bp" [fxbond-rates headline]; "10년 5.06" (12/1 curve) and "국채 10년(DGS10) 4.94%" (11/27), both in [fxbond-rates]. The day's +3bp is nowhere.
   - Credit: "신용 중립 / 등급별 번짐 조용" beside "CCC 13.53%, … 기록의 99% 위치" and "오라클 5년 CDS 356bp · 사상 최고" [macro-topics]; "신용 가격 고리는 변화 없음" [themes-ai].

3. **Salesforce and MongoDB are missing where they belong.**
   - [theme-software] lists "다가오는 실적 발표 11/30~12/7: … MDB 12/1(화) 장 마감 후" as upcoming, while the chip already shows "MDB -19.38%".
   - 대표 종목 소식 there has only 알파벳 and 마이크로소프트. Salesforce guidance is absent from every file in my group.
   - [theme-semiconductor] has the same stale "MRVL 12/1(화) 장 마감 후".

4. **A wrong sentence.** [theme-semiconductor] says "상향 431건, 하향 69건 — 가격 움직임에 전망 상향이 같이 있습니다", while the stage is '약세 지속' and [themes-rank] says "엇갈림 — 추정만 강함 반도체". Cause: `src/domain/scenarios/theme-criteria.js:217` only compares up > down and never reads price direction.

5. **Two stage vocabularies describe the same thing on one page.** [theme-semiconductor] has "'약세 지속'" and "SMH가 … '후행'에서 지금 '개선'으로". [themes-scenario] has "RRG XLP '약화', 단계 '주도 지속'". [themes-summary] has "XLU 유틸리티 약화 +3.7%p".

6. **The lead scenario '달러 급등' is quoted on every theme card with no figure and no link to FX.** The FX tab itself says 원/달러 "20거래일 -1.3%(원화 강세)" [fxbond-fx]. Tomorrow's jobs report is not tied to any scenario on any screen in this group.

7. **One theme has many numbers.** Semis: "-6.3%p" [themes-summary], "-4.7%p" [themes-rank], "-6.5%" [themes-scenario], "-8.5%" 20거래일 [themes-summary], "10.3% 약했습니다" [theme-semiconductor], "49종목" versus "반도체 50". 필수소비재: +0.8%p, +2.4%p, +2.7%p, +0.7%.

8. **`theme-kr-semi` renders the US theme** ("SMH -2.51%", NVDA chips), identical to `theme-semiconductor`. Korean 반도체 is "판정 보류 -6.4%" [themes-korea] on a day KOSPI rose 3.2%.

## Per view

### macro-summary
1. **Question:** is macro helping or hurting stocks now? The headline answers it: "채권 시장이 읽는 금리 경로는 인상 쪽이고, 매크로 요인 10개 중 4개가 증시에 부담입니다." The cards do not show which four: five chips look negative (물가, 금리, 통화정책, 유가와 달러, "SOFR − IORB 스트레스") and three rows have no label (소비, 금·은, 달러).
2. **Offenders and rewrites:**
   - "자금 배관 SOFR − IORB 스트레스 … +9bp" → "단기 자금 시장: 빡빡함 — 은행 간 하루짜리 금리가 연준 기준보다 0.09%p 높음"
   - "실업률 1년 저점 대비 0.00%p" → "실업률이 1년 최저 수준 그대로 — 고용은 꺾이지 않음"
   - "하이일드 351bp" → "부실 위험 기업의 추가 이자 3.51%p(보통 수준)"
   - "VIX 18.38 (5일 -30%)" → "변동성 보통(VIX 18) — 닷새 새 불안이 크게 가라앉음"
   - "스태그플레이션 위험 / 리플레이션 / 디스인플레이션 / 골디락스" with "지금, 보류", "기준선 근처, 방향 보류" → "지금: 성장은 버티고 물가는 목표보다 높음. 물가가 빨라지는지 느려지는지는 아직 가르지 못함"
   - "주식 밸류에이션 압력(해석) 관측 아님, 금리 지표 부담에서 추론" → "금리가 올라 비싼 성장주(반도체·AI)의 주가 부담이 커짐"
   - "2년물이 기준금리 중간값보다 0.96%p 높음" → "채권 시장은 금리 인상을 약 네 번(0.96%p) 더 반영"
   - "소비심리 48.0(10월)" has no state word.
3. **Breaks:** oil → rates as above; the chain's opening line is the stock-session sentence ("주도주는 내렸지만…") with no link to rates; next releases is a list ("다음 발표는 ISM 서비스업 지수입니다") with no outcome → scenario.
4. **Cross-screen:** the session sentence is repeated verbatim in [charts-indexes].
5. **Changes:**
   - (a) Draw one chain sentence: "유가는 한 달 새 9.5% 내렸지만 금리는 오히려 올랐습니다. 지금 금리를 올리는 것은 유가가 아니라 '연준이 더 올린다'는 예상이고, 그 부담은 비싼 성장주·반도체에 먼저 갑니다(12/2 반도체 -2.6%)." Data is on screen.
   - (b) Give every card state + one clause, and mark the four that are counted.
   - (c) Next releases as an outcome table: "12/4 고용: 강하면 → 인상 예상 강화·금리↑·성장주 부담 / 약하면 → 금리↓, 대신 경기 걱정." Needs consensus, which is not on screen.
   - (d) Split oil from the dollar; a label "부담" on oil at -9.5% reads as an error.
   - (e) Put the quadrant verdict in the headline's second clause.

### macro-topics (신용)
1. **Question:** "주가 조정이 신용 위기로 번질 위험" is a good question. The answer "신용 중립 … 부담까지 +30bp" is not plain.
2. **Offenders:**
   - "CCC와 하이일드의 60관측 확대 차이가 150bp 미만으로 줄면 양호로, 하이일드 4.5% 이상, 5거래일 +25bp, 20거래일 확대가 자체 기록 상위 10% 중 하나면 부담으로 바꿉니다." → "가장 위험한 등급(CCC)만 따로 벌어지는 현상이 멈추면 '양호', 전체 스프레드가 4.5%를 넘거나 한 주에 0.25%p 넘게 뛰면 '부담'."
   - "등급별 번짐 조용" → "위험이 아직 최하위 등급에만 머묾"
   - "자체 기록 상위 10%", "세로선은 중앙값", "금융여건 지수 -0.41" have no gloss.
   - One quantity in three forms: "351bp", "3.43 → 3.51%", "하이일드 8.42%".
3. **Break:** the Oracle and CoreWeave lines are the best plain text in the group ("부도 대비 보험료가 사상 최고"), but they are not reconciled with "중립".
4. **Changes:**
   - (a) Headline: "시장 전체 신용은 보통이지만, AI에 빚을 많이 낸 회사(오라클·코어위브)와 최하위 등급에서는 경고가 최고 수준입니다."
   - (b) One unit on the face (%p); bp in the fold.
   - (c) Move the rule paragraph to the method fold.
   - (d) Use the same sentence on themes-ai.
   - (e) Give "다음: 자금 배관" a plain name.

### macro-releases
1. The view has no sentence of its own; it reuses the page headline. Plain parts are good: "목표 2%보다 1.8%p 높음".
2. **Offenders:**
   - "둔화 조금 높음 끈적함 재가속 +0.29%" is a zone strip with no sentence. → "물가가 다시 빨라지는 구간 바로 아래"
   - "10월분 전년 대비는 1년 전 같은 달 지수가 없어 계산하지 않습니다" is a cannot-sentence on the face (DESIGN §1-6).
   - "금 … 3개월 -16.7%, 1년 범위의 9% 위치" has no reason and no meaning.
3. **Break:** four releases side by side with no line to the Fed path.
4. **Changes:**
   - (a) Headline: "물가는 목표보다 높고(근원 3.3%) 고용은 버텨, 연준이 내릴 이유가 아직 없습니다. 내일 밤 고용보고서가 다음 갈림길입니다."
   - (b) Put the jobs card first with D-1 and what each outcome means.
   - (c) Move oil and gold to 금리와 환율 › 자산군, their owner.

### fxbond-rates
1. **Question:** are rates pressing on stocks? Answered by "12/2 10년 금리 5.08%, 20거래일 +13bp로 부담 구간이라 주가 할인율을 누릅니다." "주가 할인율을 누릅니다" is jargon and the wrong verb.
   → "10년 금리가 5.08%로 한 달 새 0.13%p 올라, 먼 미래 이익에 기대는 성장주 값을 깎는 구간입니다."
2. **Offenders:**
   - "베어 플래트닝" (glossed in-line, but no meaning) → add "— 시장이 '인상이 더 온다'에 무게를 둘 때의 모양"
   - "Sahm 0.00%p" → "실업률 상승 경보(샴 지표) 0 — 침체 신호 없음"
   - "10년 실질금리 (TIPS) 2.88%" → "+ 물가를 뺀 진짜 금리, 1년 새 1%p 올라 성장주에 가장 직접적인 부담"
   - "10년 기간 프리미엄 0.87%" → "장기채를 들고 가는 대가로 요구하는 웃돈"
   - "채권 변동성 (MOVE) 89.4 … 1년 기록의 77% 위치 (중앙값 74)" → "채권 시장 불안, 평소보다 높은 편"
   - "주식위험프리미엄 2.7%p" is bare → "주식이 국채보다 더 주는 기대수익이 2.7%p뿐 — 주식이 채권 대비 싸지 않음"
   - Three 10-year levels on one screen.
3. **Break:** "금리가 내려가려면 — 조건 3가지 중 1가지 진행 중" is the best structure in the group, but oil is "진행 중" while it rebounded 6% in five days ([macro-summary] says so), and the four stat cards are unconnected.
4. **Changes:**
   - (a) Rewrite the headline as above.
   - (b) One sentence over the four cards: "금리 상승분은 물가 예상(+0.04%p)보다 실질금리(+0.09%p)에서 나왔습니다 — 성장주에 더 불리한 조합."
   - (c) Print one 10-year level and move the other dates to the raw table.
   - (d) Add a jobs outcome clause to the 고용 condition.
   - (e) Name the oil rebound.

### fxbond-fx
1. Answered: "달러가 강했는데도 원화는 달러 흐름만큼 약해지지 않았습니다 — 원화 고유 요인이 달러 강세를 상쇄했을 수 있습니다."
2. **Offenders:**
   - "달러 흐름 몫 +1.7% 달러 밖 요인 -3.0%" → "달러 때문에 +1.7%, 한국 쪽 요인으로 -3.0%"
   - The 엔/달러 160.71 card has no meaning.
   - "그 밖의 통화" is four bare levels.
3. **Break:** the "고유 요인" is on another screen: "외국인은 코스피에서 … 한 주 합 +6.0조" [themes-korea].
4. **Changes:**
   - (a) "…원화는 오히려 1.3% 강해졌습니다. 이번 주 외국인이 코스피를 6조 원 순매수한 것과 같은 방향입니다." Data is in the Korea tie, not on this screen.
   - (b) So-what: "원화가 버티면 외국인 매수가 이어지기 쉽고 미국 주식의 환차익은 줄어듭니다."
   - (c) A line linking to scenario '달러 급등' with its condition count.

### fxbond-assets
1. The headline is only bitcoin: "비트코인이 12/2 종가 대비 지금 -12.3%로, 평소 하루 변동의 6.2배입니다." It has no cause and no effect on stocks.
2. **Offenders:**
   - "60거래일 상관 -0.09, 뚜렷한 관계 없음" → "요즘은 주식이 빠질 때 채권이 받쳐 주지 않습니다"
   - "주식·금·장기채·달러 실질금리 장세" → "주식·금·채권이 함께 내리고 달러만 오름 — 금리 부담이 모든 자산을 누르는 장"
   - "해당 없음 — 금리와 달러: 이름 붙은 유형 아님 · 금리 하락의 종류: 10년물 하락 아님 · 엔/달러 하락의 출처: 엔/달러 하락 아님" are internal idle labels (`cross-asset-breaks.js:63-66`); remove from the face.
   - "현금성 금리(SOFR) 연 3.99%" is an orphan.
   - "한국 코스피 -19.3%" (3개월) beside a 6-day rally has no comment.
3. **Break:** four pattern rows with no order or conclusion.
4. **Changes:**
   - (a) Headline in two clauses: the 20-session regime, then the bitcoin outlier with its news event. The event is not on this screen.
   - (b) One clause of meaning per pattern.
   - (c) Delete the idle labels.

### charts-indexes
1. **Question:** are the indexes holding or breaking? The headline needs three terms: "…SOXX(ETF)는 깨졌던 스윙 저점 위로 돌아왔고, 여러 지수를 함께 보면 아직 직전 고점과 저점 사이라 추세는 확인 전입니다."
   → "나스닥·S&P·반도체는 한때 깨졌던 직전 저점을 되찾았지만, 직전 고점은 어느 지수도 넘지 못해 반등이 추세로 굳지는 않았습니다."
2. **Offenders:**
   - "가짜 이탈" as a red tag is good news that reads as bad. → "저점 회복"
   - "지켜야 할 선 26,630(11/5 스윙 저점), 교차 11/27" beside "깨지면 약화 27,192 (-0.6%)" gives two lines with unclear roles. → "여기 아래로 마감하면 반등 약화: 27,192(지금보다 -0.6%)"
   - The swing low differs within the screen: card "7,316(7/29 스윙 저점)" versus table "지킴 · 6,910 (11/20)".
   - "코스닥 … 깨지면 약화 645 (-14.7%)" is not a useful line.
3. **Break:** the regime verdict '부담 우세' is absent, only "11/20 저점 뒤 7일째 반등 시도". KOSPI's sixth gain and SOX -2.6% on the day are not said. The fall-ranking block is plain and good: "35번 가운데 21번째로 깊습니다".
4. **Changes:**
   - (a) Rewrite the headline.
   - (b) Add a regime clause: "판정은 아직 '부담 우세' — 직전 고점을 넘는 지수가 나와야 바뀝니다."
   - (c) One line per card, one swing definition.
   - (d) Rename the tag.

### charts-stocks and charts-analysis
- [charts-stocks] is eleven cards of "값 없음 12/2 종가 기준 일봉 값 없음"; DESIGN says "시세 실패 시 종가 차트로 대체". Even with quotes there is no group sentence. Proposed: "S&P 500 비중 상위 10종목 중 n개가 50일선 아래 — 지수를 끄는 종목이 약합니다."
- [charts-analysis]: "추세 템플릿(변형) 1/8 충족 — 150·200일선 아래, 200일선 하락, 50일선 약함…" → "NVDA는 장기 평균선보다 25% 아래 — 상승 추세 조건 8개 중 1개만 충족, 하락 추세입니다." It has no link to the day's event (청문회 -3.2%).

### themes-summary
1. **Question:** where did money go yesterday? "12/2 하루 엇갈림 없음 — 가장 앞선 묶음은 사이버보안 +1.7%, 가장 뒤처진 묶음은 반도체 -3.1%입니다." The rule word "엇갈림 없음" contradicts a 4.8%p gap.
   → "12/2 반도체에서 돈이 빠지고(-3.1%) 사이버보안으로 갔습니다(+1.7%). 닷새로 보면 여전히 반도체가 앞서, 하루짜리 되돌림인지 지켜볼 자리입니다."
2. **Offenders:**
   - "5거래일 반도체로 쏠림, 20거래일 보안만 강세." is a noun stack.
   - "단계는 긴 추세와 최근 한 달의 구성 종목 중앙값을 S&P 500 동일가중와 견준 판정이고…" is a method sentence with a particle error (동일가중와).
   - "주도 단계 … 필수소비재 테마 +0.8%p" is a weak "주도".
   - "가격×추정", "섹터 회전(약 50일)", "선도/약화/경계".
3. **Break:** no reason (Salesforce, MongoDB, NVDA hearing, 10-year 5.08%); the top sub-theme "수소/연료전지/ESS +43.6%" has no reason.
4. **Changes:**
   - (a) Headline as above.
   - (b) Why line: "엔터프라이즈 SaaS는 20일 -15% — 세일즈포스가 다음 분기 매출을 낮게 제시, 몽고DB -19%." Needs the event feed.
   - (c) One stage vocabulary.
   - (d) Explain defensive leadership: "방어주가 '주도'인 것은 시장이 조심스럽다는 뜻."

### themes-map, themes-rank
- [themes-map] is plain and good: "시가총액 상위 기업 열 곳은 -0.74%로 나머지보다 1.2%p 약했습니다." This sentence should be the lead, in place of "지도 전체 평균은 -0.03%…".
- [themes-rank]: the lead speaks of 1개월 ranks while the list shows 1주 returns ("+43.6%"). "업종별 템플릿 통과 … 베이스 완성" → "상승 추세 조건을 통과한 종목 수 / 그중 매수 전 다지기를 마친 종목". "하드웨어·기기 — — —" rows are empty.

### themes-scenario
1. The headline is not a scenario: "1개월 수익률 선두는 통신 테마 +6.5%(주도 단계 아님), 꼴찌는 크립토/블록체인 -22.2%입니다."
2. **Offenders:**
   - "중심 시나리오 '달러 급등'으로 보면 1개월 상위 테마 3개 중 수혜 쪽은 없고 하위 테마 3개 중 1개가 부담 쪽이라 시나리오와 가격이 같은 방향입니다." is unparseable.
   - The card: "조건별 득실로 비용이 작은 쪽: 보유 유지 2개"; "평소와 구별 안 됨 — 63거래일 뒤 10번 중 4번 지수를 앞섬(40%), 평소 42%"; "이 기록은 지수 대비 초과분이라 0이 지수를 그대로 든 경우"; "보유 유지" four times.
3. **Changes:**
   - (a) Headline: "지금 가장 가까운 시나리오는 '금리·달러 상승'(조건 4개 중 3개). 이 경우 비싼 성장주·반도체가 불리하고 방어주가 유리한데, 실제 한 달 성적도 그렇게 나왔습니다."
   - (b) Card face in three lines (단계, 왜, 바뀌는 조건); the rest folded.
   - (c) Jobs line: which outcome moves the lead scenario.

### themes-ai
1. The best reasoning in the group, in jargon: "조달·할인율 주도 하락 — 주문 숫자 증가, 층 16개 중 13개가 한 달 새 내렸습니다."
   → "AI 주문은 늘고 있는데(대만 공급망 매출 +62%) 주가는 16개 분야 중 13개가 내렸습니다. 수요가 아니라 금리와 빚 부담이 주가를 누르는 하락입니다."
2. **Offenders:** "배수 압축" → "이익 전망은 오르는데 주가가 내려 PER이 낮아짐"; "실적 확인"; "고리"; "층"; "DC ABS 조달 비용".
3. **Changes:** (a) headline as above; (b) align the 신용 가격 고리 with the CDS records in [macro-topics]; (c) translate the table header.

### themes-korea
1. The headline is a one-month median: "…강한 쪽은 광통신·K-콘텐츠·로봇, 약한 쪽은 에너지·원전입니다." The day's story is the last block: "12/2 미국 반도체(SOX) -2.6% 뒤 12/3 코스피는 +3.2%로 반대로 움직였습니다."
2. **Offenders:**
   - "K-콘텐츠 바뀜 추세 약화 확인 중 +26.0%" is a label against its number.
   - "상대 방어", "판정 보류".
   - "과거 빈도: 같은 단계의 장기 과거 기록(대표 ETF)이 없어 빈도를 말하지 않습니다." is a cannot-sentence.
   - "신용 안정(시장 전체) 미충족".
3. **Changes:**
   - (a) Move the tie to the top and add the missing link: "미국 반도체가 내렸는데도 코스피는 6일째 올랐습니다(+3.2%). 외국인이 이번 주 6조 원을 사들였고 원화도 강합니다." The six-day count is not on screen.
   - (b) Give 반도체 a verdict or state why it has none.
   - (c) Shorten the card as in themes-scenario.

### theme-semiconductor, theme-software, theme-kr-semi
- **Good:** "지금 단계는 '약세 지속'입니다 — 긴 추세가 지수보다 뒤처지고 1개월도 앞서지 못함." and "20거래일 사이버보안 +13.2%, 엔터프라이즈 SaaS -15.1% — 소프트웨어 안에서 갈렸습니다."
- **Breaks:**
  - 왜 holds three unlinked lines and the wrong revisions clause.
  - No sentence for the day's -3.1% (rates, NVDA hearing).
  - Software's '동행' hides a 28%p internal split.
  - Stale "다가오는 실적".
  - "분산·혼합 세대 학습이 상용화돼 최신 세대 칩과 단일 대형 부지의 프리미엄이 약해짐" is unparseable.
- **Changes:**
  - (a) Semis 왜: "이익 전망은 계속 오르는데(상향 431 · 하향 69) 주가는 한 달 -6.5% — 실적이 아니라 금리 부담과 규제 뉴스(엔비디아 청문회)가 누르는 중."
  - (b) Software 왜: "보안은 실적이 받치고(+13%), 업무용 SaaS는 세일즈포스 가이던스·몽고DB 급락으로 -15%. 테마 평균 '동행'은 이 둘이 상쇄된 값입니다." Event data is not on screen.
  - (c) Split results into "지난 실적 결과" and "다가오는 실적".
  - (d) Route the Korean detail to a Korean theme.
  - (e) One RRG and stage wording.

Phone variants keep the same text. Macro puts the cards before the quadrant, which is fine. Rates stacks the four stat cards over three screens with no joining sentence.

## Pipeline (how a value becomes a sentence)

1. Producer JSON (`macro`, `macroHistory`, `history`).
2. `macro-read.js` and the regime axes: threshold → state (`STATE_LABELS` 양호/중립/부담) plus an `evidence` figure string.
3. `macro-chapters.js`, per chapter: `now`, `verdicts`, `heads`, flip conditions. This is rule text with numbers.
4. `macro-chain.js`: nodes with direction and impact, plus `links` and branch `effect` sentences. This is the only place "X → Y → 주식" is written, and `macro-board.js:506` drops it.
5. `screen-tie.js` + `screen-tie-words.js`: one head sentence per screen from a fixed table, shape × state. This is the only stage that reliably adds a meaning clause ("할인율 부담이 줄었습니다"), and only for the headline.
6. `cross-asset-breaks.js`: pattern names plus leg figures (`crossAssetLegsText`), with idle labels; no meaning clause.
7. `rotation-read.js`: state words (`ROTATION_WORDS`) plus medians.
8. `theme-criteria.js`: 왜 lines as independent string templates.
9. `market-charts.js`: `LEAD_BOUNDARY` words plus prices.
10. `term-marks.js`: dotted-underline glossary on first occurrence, in p/li/dd only, not headings, chips or tables.

Judgement:
- **Where meaning is added.** Stages 2, 3, 6, 7 and 9 produce state label + formatted number. Interpretation lives only in the screen-tie table (one sentence per screen) and in the undrawn chain links. No stage owns "effect on stocks" as a field.
- **One chain or several.** Several. `macro-chain.js` (oil → rates → valuation), the rates-hub three conditions, `cross-asset-breaks` patterns, scenario exposures (`macro-crossroads.js`, `exposures.js`) and the theme 왜 lines each read shared axes but compose their own words. That is why oil is 부담, 진행 중 and an anomaly at once. Verdicts are shared; reasoning is not.
- **How jargon is explained.** Hover only, and not where the jargon is densest (chips, table headers, card titles). In-line glosses exist only where a template author wrote one (베어 플래트닝, the CDS lines).
- **`claim.js`.** In my group it is used only by rotation-read, ai-funding-chain, ai-profit-share and macro-board. Chapters, the chain, charts and theme-criteria are free template strings, which is how the wrong revisions clause shipped.

## Structural recommendations (by impact)

1. **One transmission model, quoted everywhere.** Extend `src/domain/macro/macro-chain.js` so each node and link carries `{state, plain, effectOnStocks, flipsWhen}`. Have rates-fx hub, `cross-asset-breaks.js`, `theme-criteria.js` (macro line) and `macro-crossroads.js` read it and stop composing their own oil/rates/dollar words. Draw one link sentence on the face (`macro-board.js`).
2. **Every axis and chapter gets a `soWhat` clause from a fixed table**, state × indicator, in the style of `screen-tie-words.js`. Add it in `macro-read.js` (axis object, line 244) and `macro-chapters.js`, render it in the card, and gate it (no card without a clause).
3. **Plain-name table for indicators and stages** in `src/domain/content/display-names.js`: SOFR−IORB → 단기 자금 시장, 실질금리 → 물가를 뺀 금리, 가짜 이탈 → 저점 회복, 하이일드 스프레드 in %p. Use one stage vocabulary for theme playbook and RRG. Extend `BANNED_SPELLINGS` to bare jargon on faces. Apply `term-marks.js` to chips and table headers as well.
4. **Theme 왜 as claims joined by one composer** (`theme-criteria.js`, `src/ui/pages/themes/detail.js`): price direction × revisions × leader events × rates state → one sentence. Split reported from upcoming earnings through the earnings-summary owner. Add a rule that the revisions clause must read price direction.
5. **Remove idle and cannot text from faces and give each view a headline** (`cross-asset-breaks.js:63-66`, the playbook "빈도를 말하지 않습니다", releases CPI). Add screen-tie entries for macro-releases, themes-scenario, themes-korea (day first) and charts (regime clause) in `screen-tie-words.js`.

No repo files were edited.
