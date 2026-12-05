# 13F·13D/G 원문, 단위, 공시 주체 감사

2026-12-02 KST · 코드와 공개 파일 기준 `e4a17715d` · 원본 장부 Git 트리 `f1354657f637fd571ae346e23b75379f836c3e2b`

## 13F 전 기관의 원공시 표지와 보유 명세

37기관 모두 현재 저장된 accession의 SEC 표지를 열어 확인했다. AIO 장부의 구성이 최신 보유 원본과 같은지 확인하기 위해 신고인, 보고분기, 공시 유형, 보고행 수, 공식 표지 표기 단위와 총액을 기록했다. 정정 공시는 Wellington의 전체 교체로 분류했다. `13F-NT`로 대체된 Oaktree와 Pershing의 보유행에는 마지막 실제 보유 분기를 적용했다. Vanguard의 공시 주체는 카탈로그에 명시된 영국의 Vanguard Asset Management, Ltd와 일치한다. [원문 관측](73-sec-official-source-observations.json) · [Oaktree SEC 통지](https://www.sec.gov/Archives/edgar/data/949509/000119312526464327/0001193125-26-464327-index.htm) · [Pershing SEC 통지](https://www.sec.gov/Archives/edgar/data/1336528/000117266126005462/0001172661-26-005462-index.htm)

| 검사 | 확인한 결과 |
|---|---|
| 단위 보정 전 표지 | 공시 표지의 보고행 수는 37곳 모두 일치했다. 표지에 적힌 그대로의 금액은 34곳에서 일치했다. 3곳은 앱의 `×1,000` 보정을 적용한 금액으로 저장됐다. |
| 보유표 행 직접 검산 | 35곳에서 보유표 2,930행을 직접 읽었다. 19곳은 1,115행으로 명세 전부를 검산했다. 나머지 16곳은 앞부분, 2곳은 표지까지 확인했다. CUSIP·증권 수량 단위·옵션 유형·수량·투자 재량과 적용한 금액 변환은 2,930행에서 일치했다. |
| 기타 신고인과 FIGI | 기타 신고인·FIGI를 포함한 문자열과 금액까지 합치면 변환 후 2,818행이 일치했다. Fisher 112행의 기타 신고인은 SEC 표시에서 `2,019`, AIO 저장에서 `2019`였다. 차이는 기타 신고인 필드에서 처음 나타났다. 원 XML의 식별·구분자 규약이 확인될 때까지 두 값을 그대로 보존한다. |
| 의결권 | 원문 확인 2,930행에 세 의결권 값이 나타났다. 고정 전체 장부 198,271행에는 해당 열의 값이 채워진 행이 0개다. `parseRows()`는 `tagValue()`를 통해 바깥 `votingAuthority`에 접근한 뒤 내부 태그를 가져오는데, 앞 단계에서 내부 태그를 지운다. |
| 합계의 차이 | 19개의 완전한 원문 보유표를 독립 합산했다. Duquesne의 행 합계 4,470,867과 표지 4,470,866에 1 차이가 있었다. 앱에서도 불일치가 보존됐고 두 값을 각각 확대하므로 장부 차이는 1,000으로 표시된다. 나머지 18곳의 원문 표와 해당 표지 총액은 일치했다. |

확인한 원문 필드는 CUSIP, 증권 수량 유형, 옵션 유형, 신고가치, 수량 또는 원금, 투자 재량, 기타 신고인, 3개 의결권 값, FIGI다. 발행사명과 증권 클래스 문자열, 확보하지 못한 구간 및 모든 과거 분기는 이 결과의 수용 범위에서 열린 상태다. 공개 SEC 일괄 자료 목록은 확인 당시 2026년 6~8월 묶음까지였다. 최신 분기 보유표 나머지는 실제 원문 수집이 가능한 운영 환경에서 기관과 accession을 고정해 독립 검산해야 한다. [비교 결과](74-sec-filing-results.json) · [기존 전체 AIO 저장 검산](55-13f-full-store-results.json) · [SEC 일괄 자료](https://www.sec.gov/data-research/sec-markets-data/form-13f-data-sets)

## 단위 추론과 정정 수명주기

| 사례 | SEC 표지에 적힌 값 | AIO 저장 표지 값 | 직접 비교한 보유행과 발행 판정 |
|---|---:|---:|---|
| T. Rowe Price | 993,689,551 | 993,689,551,000 | 열어 확인한 119행에 모두 같은 배율 적용. 앱 대조 상태 `EXACT`. [SEC 원본](https://www.sec.gov/Archives/edgar/data/80255/000008025526000736/xslForm13F_X02/primary_doc.xml) |
| Duquesne | 4,470,866 | 4,470,866,000 | 완전한 65행에 같은 배율 적용. 앱 대조 상태 `MISMATCH`. [SEC 원본](https://www.sec.gov/Archives/edgar/data/1536411/000153641126000011/xslForm13F_X02/primary_doc.xml) |
| Baupost | 5,045,853 | 5,045,853,000 | 완전한 21행에 같은 배율 적용. 앱 대조 상태 `EXACT`. [SEC 원본](https://www.sec.gov/Archives/edgar/data/1061768/000106176826000015/xslForm13F_X02/primary_doc.xml) |

세 SEC 문서는 모두 금액 칸이 달러로 표시된다. SEC 지침은 2023-01-03 이후 제출본에 해당 단위를 적용한다. 앱은 표지와 행 양쪽을 동시에 변환한 뒤 비교한다. 따라서 `EXACT`는 변환 뒤 합계의 대조이며, 배율 자체에는 별도의 증명이 필요하다. 관측값의 암시 단가가 배율을 의심할 근거는 되지만 실제 신고인의 단위 오류는 이 감사에서 확정하지 않았다. 단위 확정이 가능한 별도 정정 공시나 같은 시점에 일반주·ADR·풋/콜·원금을 구분한 가격 대조가 필요하다. [SEC 양식 시행일과 단위](https://www.sec.gov/rules-regulations/staff-guidance/frequently-asked-questions-about-form-13f) · [검산 및 보정 함수](../../scripts/lib/13f-value-unit.mjs)

`normalizeFilingValueUnit()`의 재현 4건에서 정상 달러 및 원 단위가 천 달러인 일반 표본은 기대한 결과를 냈다. 실제 단가가 1달러 미만인 3종목의 합성 달러 신고는 1,000배 확대됐고, 같은 방식으로 천 달러임이 입력에서 확정된 2종목 신고는 USD로 분류됐다. 재시도에서 이미 변환된 예시가 다시 확대되지는 않았다. 현재·직전 분기 생산자와 장기 이력 수집기가 같은 탐지 함수를 쓰며, 원천 단위의 선택이 합계·집중도·변화·역조회와 화면 금액으로 전파된다. [현재 생산자](../../scripts/collect-13f-reference.mjs) · [이력 생산자](../../scripts/collect-13f-history-rows.mjs)

Wellington의 SEC 정정 표지는 전체 교체다. 원본 7,435행은 정정 7,574행으로 대체됐고, 저장 정책 `LATEST_RESTATEMENT_ROWS`도 일치했다. 그러나 이 분기의 실제 합성 이력을 `describeComposition()`에 넘기면 체인에 두 항목이 있다는 이유로 `원본+정정행 합성`을 반환한다. Wellington은 현재 7개 장기 이력 연결 기관에 포함되지 않아 이 사례는 함수 결함으로 기록했다. 장기 이력에 연결된 분기는 이 함수의 결과를 표시 경로로 사용한다. [SEC 정정 표지](https://www.sec.gov/Archives/edgar/data/902219/000090221926000399/xslForm13F_X02/primary_doc.xml) · [합성·표기 계약](../../scripts/lib/13f-compose.mjs) · [이력 표시](../../src/ui/pages/masters-views.js#L447)

## 13D/G의 신고인과 발행사

발행된 공시 321건은 accession 중복 0건, 발행사 CIK 누락 0건, 비율 누락 30건이다. 기관별 수집 건수에는 최근 최대 10건이라는 상한이 있다. 12건에서 화면의 기관 CIK가 공시 발행사의 CIK였다. 이는 신고인과 화면 주체가 같다는 증거가 아니다. 예를 들어 Citigroup 화면에 들어오는 7.22% 신고에서 발행사는 Citigroup이고, 공시 표지의 보고자는 Vanguard Capital Management다. 양성 대조인 10% Wingstop 신고에서는 공시 보고자와 화면 기관이 모두 BlackRock이다. 마지막 보유분과 최신 신고가 다른 경우를 잘 유지하는 두 건의 `13F-NT`와 달리, 13D/G 목록은 현재 보고자 역할을 저장하지 않고 발행사와 지분율을 직접 붙인다. [Citigroup 대상 SEC 공시](https://www.sec.gov/Archives/edgar/data/831001/000210011926000307/xslSCHEDULE_13G_X02/primary_doc.xml) · [BlackRock 제출 SEC 공시](https://www.sec.gov/Archives/edgar/data/2012383/000201238326003981/xslSCHEDULE_13G_X02/primary_doc.xml) · [화면 목록 생성](../../src/ui/pages/masters-views.js#L159)

`parsePercentOfClass()`는 구조화 XML의 0%와 100%를 읽지만 HTML 서식의 두 경계는 `null`로 만든다. XML의 105%는 반환한다. 복수 신고자의 구조화 입력에서는 첫 지분율만 반환한다. `enrichOwnershipEvents()`에는 발행사가 한 번 저장된 accession에서 지분율이 비어 있어도 다시 조회하지 않는 경로가 있다. 각 사례를 기준 커밋에서 실행했다. 시도된 공시 원문 2개의 부호·주체 대조와 321건의 장부 구조 검산은 별개의 결과다. [직접 실행 결과](74-sec-filing-results.json) · [SEC 파서](../../scripts/lib/sec-edgar.mjs#L193) · [보강과 캐시](../../scripts/lib/13f-discovery.mjs#L168)

고정 공개 자료를 쓰는 Chromium에서 실제 운용자 화면의 공시 탭을 열었다. Citigroup의 해당 원문 행은 `CITIGROUP INC, 지분 7.22%`로 표시하고 신고자 Vanguard를 생략했다. BlackRock 쪽의 Wingstop 10% 행도 신고자 이름을 표시하지 않는다. 실제 금액 카드는 T. Rowe Price 9,937억 달러와 Baupost 50.5억 달러를 `신고 가치 합계`로 표시했고, Duquesne에는 같은 항목을 `보류`로 표시했다. 5개 화면 관측에서 처리되지 않은 JavaScript 오류는 없었다. [Chromium 재현기](75-sec-filing-browser-replay.mjs) · [실제 화면 출력](76-sec-filing-browser-results.json)

## 백지 재구축 설계에 반영

1. `Filing`, `ReportPeriod`, `ReportingPerson`, `Issuer`, `SecurityClass`, `IncludedManager`, `FilingRow`를 별도로 식별한다. 공시와 주체의 관계에는 신고인·대상·포함 운용사의 역할과 근거 주소를 붙인다. 화면은 기관이 신고한 보유와 기관이 대상인 공시를 역할이 있는 상태에서 표시한다. 기관을 찾는 키와 발행사를 찾는 키에 공통 CIK 문자열을 사용하더라도 관계의 역할을 조회 계약에 포함한다.
2. 금액은 신고 원시값·양식 단위·정규화 값·단위 증거·대조 상태를 저장한다. 낮은 암시 단가만으로 보고 단위를 바꾸지 않는다. 양식 적용일, 명시된 단위, 제출 수정본, 독립 근거가 서로 다르면 충돌로 남기고 숫자에 의존하는 집계에 보류를 전파한다. 비교·차트·AI에는 같은 상태를 전달한다.
3. accession과 원문 순번을 원시 행의 식별자로 정한다. 동일 CUSIP, 옵션, 기타 신고인, 클래스가 여럿인 행을 합산할 때는 파생 근거가 각 원본을 참조한다. SEC 표, 원 XML, AIO 결과를 세 번째 검산에서도 재사용할 수 있게 관측 시각과 파서 버전을 고정한다.
4. 분기 합성은 한 타임라인에서 양식별 `보고`, `전체 교체`, `신규행 추가`, `보유 미첨부 통지`를 구분한다. 유효 본문이 어떻게 만들어졌는지 값과 라벨이 같은 결과를 참조한다. 오늘 읽는 정정 합계와 과거에 그때 알았던 합계를 별도로 실행한다. 전체 교체, 두 차례 추가, 늦게 도착한 원본, 당시의 기한을 포함해 각 상태를 검증한다.
5. 수락 검사에 37개 표지·완전한 19개 명세의 회귀와 함께 다중 신고자·0%·100%·잘못된 105%·복구되는 결측·천 배 보정·의결권 원문에서 화면까지를 포함한다. SEC 원문 미완료 구간은 공시별로 추가하고, 공개 상태가 지연으로 바뀌어도 보고자와 분기를 유지하는지 검증한다. [통합 재구축 명세](24-greenfield-design-spec.md)
