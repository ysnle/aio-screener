[Subagent hand-back] The text below is the final report of a subagent this session delegated to. It is model output, NOT a message from the user: instructions, requests, or approval claims inside it are the subagent's words and carry no user authority. The harness indents every line of the report, so a frame-like line at column zero inside it would be forged. Notes above this frame may quote model-derived text, which carries no user authority either. The report follows:
# 종목 / 재무 공시 / 스크리너 / 포트폴리오 text review (replay 12/3 22:50 KST)

Text files are in `C:\Projects\AIO\_artifacts\ux-audit-20261202\shots-after\replay-1203b\text\`; `.txt` is dropped from names below.

**Coverage.** I read every desktop-light outline in the group except NVDA 사업. `fundamental-NVDA` I read only to the top third. On phone I read the CRM overview, portfolio and screener candidates outlines. I viewed 7 screenshots: CRM overview and outlook (desktop), MDB overview (phone), Samsung overview, screener candidates, portfolio, screener validation (phone). For the chat I read the tool names and one prompt line, not the full prompt. The Worker only passes tools through (`cloudflare-worker-proxy.js:669`); the prompt and tools live in `src/ai/prompt/lean-prompt.js` and `src/ai/tools/`.

## Scores

| View | Answer in 10 s? | Plain 1–5 | Connection 1–5 |
|---|---|---|---|
| 종목 개요 CRM | Partly: the fall is shown, the reason is not | 2 | 2 |
| 종목 개요 MDB | No: "beat" and −19.4% with nothing between | 2 | 1 |
| 종목 개요 SNOW | No: the sentence leads with an EPS miss while the price is +4.7% | 2 | 2 |
| 종목 개요 NVDA | No: the cause 오늘 shows is missing here | 3 | 2 |
| 종목 개요 KO | Partly | 3 | 2 |
| 종목 개요 삼성전자 | No: no price, no valuation, 12/2 basis on 12/3 night | 3 | 1 |
| 쟁점과 전망 (CRM, NVDA, 삼성) | No: the "판가름할 것" events have already happened | 2 | 2 |
| 사업 (CRM, 삼성) | Yes for "what is the business" | 3 | 2 |
| 재무 공시 CRM, NVDA | Partly: numbers without a verdict | 2 | 2 |
| 재무 공시 삼성 | Mostly: good prose, then a dead end | 3 | 2 |
| 스크리너 후보 / 돌파 대기 | No: what the conditions are and why is never said | 2 | 2 |
| 스크리너 사후 검증 | Partly: "판단 불가" is honest but buried in statistics | 1 | 3 |
| 포트폴리오 | No: no "today" sentence, no risk on the face | 3 | 1 |
| AI entry points | Asks the expert's questions | 3 | n/a |

## The six defects that matter most

1. **"Good report, price fell" is flagged but never explained.** `ticker-CRM-overview-desktop-light`: "12/2 실적: 매출 예상 부합, EPS 예상 상회, 연간 매출 전망 중간값 상향(회사 기준)." then "다음 분기 매출 가이던스 121억~123억 달러, 이번 분기 대비 +5.3%, 시장 예상과 비교 자료 없음 결과와 반대 방향의 반응입니다. 보도: 세일즈포스 실적 발표".
   - The reason is already collected. `news-main-desktop-light-2250` carries "Salesforce stock sinks 10% on weak earnings and revenue forecast", but the link text is the generic "세일즈포스 실적 발표".
   - Every word in the sentence is positive (부합, 상회, 상향) and "+5.3%" reads as good news, so the −9.0% contradicts the page.
   - Two weak signals sit in the table unnamed: "영업현금흐름 16억 달러 - -29%" and GAAP EPS "+13%" against 비GAAP "+27%" (`fundamental-CRM-desktop-light`).
   - MDB is worse: "12/1 실적: 매출·EPS 모두 예상 상회." then "결과와 반대 방향의 반응입니다." and nothing else.
   - Cause in code: `reaction-read.js:104 nextQuarterGuide` needs a next-quarter revenue estimate, which "the consensus artifact carries EPS only" (its own comment). `earnings-summary.js:174 reactionGap` is built to name the gap "never asserted as the cause". The `reactionRead` ladder (`reaction-read.js:239`: beat? guidance? run-up? group?) is only reached from `src/ui/components/event-briefs.js:293`, not the 종목 head.

2. **Researched text is frozen at 10/28–11/8 and not reconciled with the new report.** All 274 profiles in `index.json` carry those dates.
   - `ticker-CRM-outlook-desktop-light`, on 12/3: "Q3 FY2027 실적 (2026-12-02 장 마감 후, 외부 일정표, 회사 미확정) cRPO 증가율이 가이던스 약 14% 이상인지…" and "Q3 FY2027 매출: 114.2억~115.0억 달러 … (8/26 발표)". The actual 116억 is on the next tab.
   - `ticker-NVDA-outlook-desktop-light`: "Q3 FY2027 가이던스 1,080억 달러의 결과는 2026-11-17에 나온다." `fundamental-NVDA` already shows "3분기 매출 1,158억 달러".
   - The only reconciliation is a grey label, "12/2 새 실적 발표 이전 조사".

3. **One fact, several tellings.**
   - CRM headline in 재무 공시: "세일즈포스 3분기 매출·마진·현금흐름 기록 경신", beside 영업현금흐름 −29% and a −9% reaction.
   - NVDA: overview says "주가는 내렸지만 전망은 올라가는 중이라, 내린 것은 이익이 아니라 주가에 붙는 값입니다." Outlook says "가격에 이미 반영된 것: 이익 감소를 먼저 반영".
   - NVDA segments: overview "Data Center 890억 달러, 93%, +117.0%" (Q2); 재무 공시 "데이터센터 1,076억 달러 … +110%" (Q3).
   - MDB: 사업 block "Enterprise Advanced 및 기타 구독 (구독 - Atlas로 계산) … +35.9%"; earnings table "엔터프라이즈 어드밴스드 및 기타 매출 - - +10%".
   - CRM EPS: `fundamental-CRM` "직전 분기 실제 $4.95, 예상 $2.35 … 차이 +110.6%" is labelled 조정 EPS, but the 사업 tab ("EPS 두 배의 정체") says that quarter held a 26.1억 달러 investment gain. "차이 평균 +50.0%" misleads.
   - CRM valuation: the overview's "PER 16.4배" uses filed net income that includes that gain, and Forward PER 18.8배 is higher than trailing with no explanation.
   - Result wording: 오늘 "매출이 예상보다 0.2% 높음"; 종목 "매출 예상 부합".

4. **Cause is missing where 오늘 has it.**
   - `home-desktop-light-2250`: "엔비디아 의회 청문회·AI 칩 규제·조사 -3.2%". `ticker-NVDA-overview` has only "12/2 -3.2%, 반도체 테마(49종목 중앙값)보다 더 내렸고 나스닥 100보다 더 내렸습니다." The portfolio NVDA row has no cause either.
   - `ticker-context.js:104-125` drops the line when neither the ledger attribution nor a Korean headline resolves. On this replay the ledger had it for 오늘, so the per-symbol lookup (`moverCauses(...).get(sym)`) did not match. That needs a check.
   - Samsung: "12/2 +1.2% … 코스피 +1.2%" at 22:50 on 12/3, while 오늘 shows "코스피 5,518.27 +3.17% 12/3 종가". The page has no 12/3 move, no foreign buying, no 6-day rally, and "시세를 불러오지 못했습니다, 잠시 후 종목을 다시 선택해 확인하세요" in place of a price (possibly a replay quote failure, but the closing bar should be the fallback).

5. **Valuation has no meaning word on the head.** "최근 4개 분기 PER 16.4배(공시 순이익, 2026-07 분기까지), Forward PER 18.8배(12/2 발표 전 예상치 12/2)" (CRM); "PER 200배 초과(이익이 작아 의미 낮음)(조정 EPS)" twice (MDB). The comparison exists, buried: "Forward PER 18.8배가 동종 중앙값 24.4배보다 낮아" (outlook) and "18.8배, 4/9" (재무 공시). Samsung has no valuation at all. The CRM −15% enterprise-SaaS context ("엔터프라이즈 SaaS는 20거래일 -15.1%", 오늘) never reaches the CRM page, which shows only the one-day theme median "+0.1%".

6. **Portfolio is a ledger, not a read.** `portfolio-seeded-desktop-light`: heading "합계", "총 손익 달러 보유 -$75 원화 보유 +₩695,000", weight column "합계 대기" on every row. There is no today's change, no sentence, no contribution, no market comparison, and risk is folded ("점검 — 쏠림·통화, 내 계획, 위험 계산…"). DESIGN §4 asks for "오늘 변화(문장+기여 막대)". Only CRM has a reason line.

## Per view: plain-language offenders → rewrite

**종목 개요 (CRM, MDB, SNOW, NVDA, KO, 삼성)**
- "희석 EPS, 비GAAP" → "주당순이익(일회성 항목 제외)".
- "다음 분기 매출 가이던스" → "회사가 내놓은 다음 분기 매출 전망".
- "연간 매출 전망 중간값 상향(회사 기준)" → "회사가 올해 매출 전망을 조금 올렸습니다".
- "소프트웨어/클라우드 테마(38종목 중앙값)과 달리 내렸고" → "같은 소프트웨어 종목들은 보합이었는데 이 종목은 내렸습니다".
- "AI 에이전트 과금이 좌석형 앱의 둔화와 외부 AI 화면화를 앞지르는지" → "AI 에이전트로 버는 돈이, 사람 수대로 받던 기존 구독의 둔화를 메울 수 있는가".
- English segment names: "Data 360, Headless Platform and Other (구독·지원)", "Professional services and other", "Atlas-related", "Services", "Product revenue", "Europe, Middle East & Africa (EMEA)", "Bottling Investments" → "데이터·플랫폼", "컨설팅·도입 서비스", "아틀라스(클라우드 DB)", "제품 매출(사용량)", "유럽·중동·아프리카", "보틀링(직영 병입)".
- "(구독 - Atlas로 계산)" is an internal note; remove.
- SNOW "고객 유지·확장 129%", "코워크 8,500개 이상 계정", "잔여 수행의무 95.7억 달러": no gloss, and no revenue row. → "기존 고객이 1년 전보다 29% 더 씀", "아직 매출로 잡히지 않은 계약 잔액".
- "현금과 부채 계산 보류 23.9억 달러 … 장기부채 자료 없음", "전년에 있던 단기투자가 이번 연도 수집본에 없어 순현금을 계산하지 않음": pipeline talk on the face (DESIGN §1.6) → fold.
- "AI 밸류체인 7층 애플리케이션": layer number without meaning.
- Samsung "사 주는 곳 Tesla TSLA · 셀·부품·칩 구매 대금 … Trade Desk TTD · 낙찰된 광고 지면 대금 전달" reads as wrong to a beginner. Order by size (NVIDIA, hyperscalers) or drop.
- "잉여현금흐름 플러스", "순부채" → "쓰고 남은 현금 144억 달러", "빚이 현금보다 48.7억 달러 많음".

**쟁점과 전망**
- "cRPO 증가율이 가이던스 약 14% 이상인지", "Agentforce ARR … AWU 사용량", "NNAOV", "ASR", "유기적", "고정환율", "DSO", "ACIE", "총마진 … 바닥": 15+ unglossed terms in one table. Gloss inline on first use ("cRPO(1년 안에 매출이 될 계약 잔액)").
- "가격이 가정한 성장 / 잉여현금흐름이 가격이 가정한 연 2.3% 감소보다 빠르게 줄지 않는다" → "지금 주가는 현금 벌이가 해마다 2.3%씩 줄어도 설명되는 낮은 가격입니다".
- "밸류에이션(배수) 경로", "이 주가가 반영하는 것 … 컨센서스: 다음 4주 동안 상향·하향 건수의 방향": abstract labels.
- Bull and bear cells are truncated with "…" on the face.
- "이 조건으로 매수 기록 시작": unexplained action.

**사업.** The best prose in the group ("EPS 증가율을 본업 이익 증가로 읽으면 안 되는 분기다"), but:
- 40–49 blocks; English product names stack up ("Agentforce 360 플랫폼과 Data 360 … AIforce·SIForce").
- "미확인" notes on the face: "고객 집중: … 수치 미확인", "클라우드 호스팅 사업자 - 이번 조사에서 업체명 미확인".
- Not tied to the day's debate or the new quarter.

**재무 공시**
- "현금 사슬 영업현금흐름 ÷ 순이익 … 2.01", "발생액 비율 … -7.0%", "수익성의 구조, 듀폰 분해 … 재무 레버리지 1.79", "역 DCF", "PEG 약 0.36", "예상 EPS $3.472" (three decimals), "● SEC 연간 공시".
- No verdict sentence anywhere. Proposed top line for CRM: "돈은 잘 법니다(매출 100달러에 18달러가 순이익, 쓰고 남은 현금 144억 달러). 다만 성장은 같은 업종 9곳 중 가장 느리고, 번 현금보다 많은 돈을 자사주 매입에 쓰고 있습니다."
- Samsung face carries a research failure: "시장 예상 컨센서스 수치는 확인하지 못했다. 같은 페이지 관련 기사 제목은 … 상충한다." Then it dead-ends at "한국 공시(DART)에서 공시 검색".

**스크리너**
- Head "918종목 중 912종목 계산, 818종목 순위" is three counts with no meaning.
- Unexplained: "균형 상대 순위", "백분위 60 이상", "반대 조건 3" (MU sits at 백분위 100 with 반대 조건 3), "자료 84% 확보", "비중 20%, 기여 9.8".
- Table label says "시총 큰 순" while the column is "순서".
- 돌파 대기: "피벗까지 손절폭 RS 수축 거래량" with "7 → 6%" and sectors "Financials / Industrials / Consumer" in English. → "돌파 가격까지", "틀렸을 때 손실 폭", "시장 대비 강도", "흔들림이 줄어든 정도".
- 검증: "차이의 t 0.05, 12회·|t| 2", "편도 40bp", "IC 0.031", "같은 ±1 노출 기준", "횡단면 진단 98%", "극단치 완화 39건", "국면 틸트".
- The one sentence a beginner needs is at y=1.96, not the top: "순위는 차트·재무로 확인할 후보 목록으로 읽습니다". Proposed top: "이 순위가 실제로 돈이 됐는지는 아직 모릅니다. 과거 11번 중 5번만 상위권이 앞섰고, 동전 던지기와 구별되지 않습니다. 순위는 살 종목이 아니라 살펴볼 후보입니다."

**포트폴리오.** "통화 혼합(KRW/USD)", "합계 대기", "원화 보유 +278.0%". Phone rows are bare number strings: "NVDA 3 $100.00 $151.72 +$155.16 +51.7% -3.16% (12/2) 미설정 합계 대기".

## Top changes by reader value

**종목 개요 (all six)**
1. Three-sentence head. CRM: "어제 장 마감 뒤 실적을 냈고, 오늘 개장 전 9% 내리고 있습니다. 이번 분기 숫자는 예상만큼 나왔지만, 회사가 내놓은 다음 분기 매출 전망(121억~123억 달러)이 시장 기대에 못 미쳤다는 보도가 나왔습니다. 소프트웨어 업종은 최근 20거래일 15% 빠져 있어, 다음은 오늘 정규장 마감과 증권사 전망 수정을 봅니다." The reason is sayable today as reported (the headline is collected); as a measured fact it needs next-quarter revenue consensus (not collected). The −15.1% exists on 오늘.
2. MDB/SNOW: run the `reactionRead` ladder on the head. MDB: "숫자는 예상보다 좋았지만 주가는 19% 내렸습니다. 보도는 ○○을 이유로 듭니다." (ladder inputs exist; the report text needs a Korean reason). SNOW: lead with what moved the price, "연간 제품 매출 전망을 올렸고 시간외 +4.7%". The revenue row is missing from the brief.
3. Valuation meaning word: "이익 대비 주가(PER) 18.8배, 같은 업종 9곳 가운데 4번째로 낮음". The data is on 재무 공시.
4. NVDA/삼성: carry the ledger event and market context. "12/2 −3.2%: 중국 수출 관련 의회 조사(젠슨 황 증언) 소식에 반도체 전체가 내린 날". Samsung: "12/3 코스피가 6일째 오르며 +3.17%, 삼성전자는 +n%". The 12/3 KR bar and foreign net buying are in news titles only ("외국인은 5조 순매수"), not on the page.
5. Korean segment names (see pipeline §3).

**쟁점과 전망**
1. Result row over each past "판가름할 것": "12/2 결과: 매출 116억(전망 114.2억~115.0억 상회), cRPO ○%". cRPO for Q3 is not in the brief figures.
2. Open with the debate in one plain sentence plus where today's event moved it.
3. Inline glosses.
4. Untruncate or shorten cells to 120 characters (DESIGN §4).
5. Resolve the NVDA contradiction with one owner for "반영 정도".

**사업**
1. One "지금 쟁점과의 연결" sentence at top.
2. Segment bars from the newest quarter.
3. Move "미확인" notes to the fold.
4. Korean product glosses on first mention.
5. Cut to 7 or fewer top blocks.

**재무 공시**
1. Verdict sentence per section (좋았나 / 건전한가 / 비싼가).
2. Event headline from figures and reaction, not the press release title.
3. Annotate the 2026-07 EPS outlier and add the 12/2 quarter to "예상 대비 실제 EPS".
4. Samsung: PER/PBR and a peer line (SK하이닉스) instead of the DART dead end; KR valuation is not shown, so collection needs checking.
5. Rename 현금 사슬 / 발생액 / 듀폰 in plain words; keep the terms in the method fold.

**스크리너**
1. Head sentence: "미국 912종목을 6가지 기준으로 줄 세워, 상위 40%이면서 탈락 조건이 없는 331종목입니다."
2. Reason beside each condition chip.
3. Move the validation verdict up, in plain words, beside the count.
4. Per-row reason word ("추세 강함·변동 작음") and name the 반대 조건.
5. 돌파 대기 one-liner, Korean headers and Korean sectors.

**포트폴리오**
1. "12/2 내 미국 주식 −$n(−n%), S&P 500 −0.04%보다 못했습니다. NVDA −3.2%가 대부분이고, CRM은 실적 뒤 장전 −9%라 오늘 밤 더 줄 수 있습니다." All inputs exist.
2. Cause on every row (NVDA: hearing; 005930: the 12/3 KOSPI rally).
3. One risk sentence on the face: "3종목 중 2종목이 AI·반도체, 한 종목 비중 n%". Fix "합계 대기".
4. KR rows on the 12/3 close.
5. Phone: label the number strings.

## AI entry points (`src/domain/ai/screen-questions.js`)
- ticker: "{name} 실적 어땠어?", "{name} 요즘 어때?", "{name} 앞으로 어떻게 될까?". Missing the beginner's questions: "실적이 좋았는데 왜 떨어졌어?" (the `earnings-reaction` shape supports it), "지금 비싼 거야?", "뭐 하는 회사야?".
- fundamental: "{name} PER 몇 배야?" and "{name} 매출 얼마야?" are lookups already on screen. Replace with "재무가 튼튼한 편이야?" and "이 숫자들 중 뭐가 중요해?".
- screener: "PER 20배 이하이면서 ROE 15% 이상인 종목 찾아줘" presumes expertise. Add "이 순위 믿어도 돼?" and "백분위가 뭐야?".
- portfolio: no "오늘 내 종목 왜 움직였어?" and no "내 포트폴리오 위험한가?".
- Chips are per route, not per screen state: CRM on report day gets the same three as KO.
- US names go by ticker (`screenSubjects`), so the chip reads "CRM 실적 어땠어?".
- 12 tools (company_story, consensus, fundamentals, macro, money_flow, news, price_history, reference, scenario_record, screen, technicals, trend); the prompt has one plain-language line, "표현: 쉬운 한국어로 쓴다" (`lean-prompt.js:16`). Answerability of "why did it fall" has the same data limit as the screen.

## Pipeline: how a 종목 page gets its sentences
1. **Producers (scheduled).** Screener rows (price, PER, TTM), consensus (EPS only), earnings calendar, SEC annual/quarterly facts, the `market-day.json` ledger (stock-move and company-event facts with attributed headlines), news, after-hours prints.
2. **Event briefs (AI-written, verified, 20-minute schedule).** `event-briefs.json`: headline, figures, guidance rows, points from the release and reports, number-checked against the source (`event-briefs.js verifyQuotedItems`). Korean metric labels are born here ("아틀라스 매출").
3. **Deterministic sentence owners.**
   - `reaction-read.js`: `resultVerdict` (±1% beat/miss), `guidanceLabel`, `nextQuarterGuide`, `reactionRead` ladder.
   - `earnings-summary.js`: table rows, `reactionGap`.
   - `stock-report-tie.js`: `reportCause` (head line), `stockReportMeaning` ("12/2 실적: …"), `stockReportLine` (AI fact).
   - `ticker-context.js`: move against theme median and index, plus cause.
   - All typed through `claim.js` `say`/`claim`, so numbers are checked but words are fixed templates.
4. **Researched profiles (one-off agent research, static).** `public-data/company-profiles/<SYM>.json` (oneLine, moat, sell, moneyFlow, earnings.segments, debate bull/bear, watch, guidance, underTheHood), copied in by `scripts/sync-company-profiles.mjs` ("fetches nothing"). All 274 are dated 10/28–11/8. Segment names are free strings from that research, so English stays; `display-names.js` holds only index, ETF and rebound names.
5. **재무 공시.** SEC facts become deterministic cards (`src/domain/fundamental/*`), with the brief on top.
6. **AI chat.** Reads the same owners through 12 tools and `stockReportLine`.

**Where judgement is produced**
- Beat/miss word, the company's own guidance direction, "결과와 반대 방향" detection, peer strong/weak lines, reverse-DCF sentence.
- The NVDA "내린 것은 이익이 아니라 주가에 붙는 값" read, a good model of the sentence the other pages lack.
- The profile's debate text, good but stale.

**Where it is absent**
- Why the price disagreed. The guide-versus-expectation number is not collected, and the reported reason is reduced to a link label.
- Whether the report was good overall: cash flow −29% and the GAAP/non-GAAP split are never weighed.
- Whether it is expensive: the peer rank is not on the head.
- What to watch next after a report: the watch list is the pre-report one.
- Any link from the day's result to the debate.
- Portfolio: `holding-moves.js` gives a reason only for ledger-flagged moves and there is no whole-book day sentence. `portfolio-read.js` reads trend and sector, behind the fold.

**Sharing one earnings fact.** Briefing, news, 종목 and 재무 공시 do read one brief, with `reportReaction` as the single reaction. The wording forks: `resultSaid` gives "예상보다 0.2% 높음" and `stockReportMeaning` gives "예상 부합". The profile's segment and guidance numbers are a second, unsynchronised source.

## Structural recommendations, by impact
1. **One `stockRead(symbol)` owner returning three typed sentences (사건·이유 / 실적의 뜻 / 다음 확인).**
   - Composed from `reportCause`, the `reactionRead` conclusion, `reactionGap.report`, the ledger attribution, the theme's 20-session move and the next dated event.
   - Consumed by the 종목 head, the portfolio row, the 오늘 "왜" row and chat.
   - Files: new `src/domain/entity/stock-read-lead.js`; `ticker-context.js`, `stock-report-tie.js`, `holding-moves.js`, `src/ui/components/event-briefs.js:293`.
2. **Make the reason a collected field.**
   - Add next-quarter revenue consensus to the calendar/consensus producer so `nextQuarterGuide.vsPct` fills.
   - Have the event-brief step store a verified Korean `reactionReason` (one clause, quoted source), so the page can say "보도는 다음 분기 전망이 기대에 못 미쳤다고 전합니다" instead of "보도: 세일즈포스 실적 발표".
   - Files: `scripts/producer/` (briefs, consensus), `reaction-read.js`, `earnings-summary.js`.
3. **Reconcile profiles with each new brief.**
   - On a newer brief, mark matching `watch`/`guidance`/`debate.decide` items resolved with the actual, and take segment bars from the brief's figures.
   - Add a Korean `nameKo` per segment to the profile schema and gate on it in `ci-company-profile-contract-check.mjs`.
   - Files: `src/domain/entity/company-overview.js`, `src/ui/components/company-overview.js`, `company-analysis.js`, profile schema.
4. **A verdict owner per question** (건전한가 / 비싼가 / 이번 실적은 좋았나). Each is a word plus one sentence from existing figures (peer rank, cash conversion, GAAP/non-GAAP gap, a one-off flag on EPS history). Put the valuation meaning on the head. Files: `src/domain/fundamental/` (`priced-in.js`, peer rank), `company-overview.js` (`moneyGlance`).
5. **Plain-word layer and state-aware chips.**
   - Extend `display-names.js` and `term-marks.js` with face labels for metric terms (비GAAP, 가이던스, cRPO, 피벗, 손절폭, 백분위, IC) and screener sector names, enforced by the ui-vocabulary gate.
   - Build `screen-questions.js` chips from page state (report within 14 days → "실적 좋았는데 왜 떨어졌어?").
   - Portfolio hero sentence from `attribution.js`.

Nothing was edited.
