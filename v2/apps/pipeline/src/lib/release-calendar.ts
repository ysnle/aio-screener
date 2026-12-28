import { asIsoDay, type CalendarEvent } from '@aio/contracts';

// Source-dated releases that are not in the recurring macro feeds. Dates are market-local.
// An announcement schedule is not a release value, a rate decision or a scenario input.
const census = 'https://www.census.gov/economic-indicators/calendar-listview-2026.html';
const treasury = 'https://home.treasury.gov/system/files/221/Tentative-Auction-Schedule.pdf';
const weekly = 'https://www.usbank.com/content/dam/usbank/en/documents/pdfs/corporate-and-commercial-banking/econ-weekly-pdf-12-23-26.pdf#page=8';
const korea = 'https://www.yna.co.kr/amp/view/AKR20261226016600002';

function release(date: string, market: CalendarEvent['market'], title: string, timeKst: string | null,
  url: string, source: string, kind: 'auction' | 'macro' = 'macro'): CalendarEvent {
  const iso = asIsoDay(date);
  if (!iso) throw new Error('Invalid release date for ' + title);
  return { id: 'release:' + market + ':' + date + ':' + title, date: iso, market, kind, title, timeKst, url,
    importance: kind === 'auction' ? 'medium' : 'high', detail: source + ' · 일정 기준' };
}

export const scheduledReleases: readonly CalendarEvent[] = [
  release('2026-12-28', 'US', '미국 11월 상품 무역수지·도소매 재고 속보', '22:30 KST', census, '미 인구조사국'),
  release('2026-12-28', 'US', '댈러스 연은 제조업 조사', '익일 00:30 KST', 'https://www.dallasfed.org/research/surveys/tmos/', '댈러스 연은'),
  release('2026-12-28', 'US', '미 국채 2년·5년물 및 13주·26주물 입찰', null, treasury, '미 재무부 잠정표', 'auction'),
  release('2026-12-29', 'KR', '한국 12월 기업경기조사·경제심리지수', null, korea, '연합뉴스 주간 전망'),
  release('2026-12-29', 'US', '미국 10월 FHFA 주택가격지수', '23:00 KST', 'https://www.fhfa.gov/data/hpi', '미 연방주택금융청'),
  release('2026-12-29', 'US', '미국 10월 케이스실러 주택가격지수', '23:00 KST', weekly, 'U.S. Bank 주간 전망'),
  release('2026-12-29', 'US', '댈러스 연은 서비스업 조사', '익일 00:30 KST', 'https://www.dallasfed.org/research/surveys/tssos', '댈러스 연은'),
  release('2026-12-29', 'US', '미 국채 7년물 및 6주물 입찰', null, treasury, '미 재무부 잠정표', 'auction'),
  release('2026-12-30', 'KR', '한국 11월 산업활동동향', '08:00 KST', 'https://www.kostat.go.kr/boardDownload.es?bid=5187&list_no=443314&seq=1', '국가데이터처'),
  release('2026-12-30', 'US', '미국 12월 시카고 PMI', '23:45 KST', weekly, 'U.S. Bank 주간 전망'),
  release('2026-12-30', 'US', '미국 주간 석유 재고', '익일 00:30 KST', 'https://www.eia.gov/petroleum/supply/weekly/schedule.php', '미 에너지정보청'),
  release('2026-12-30', 'US', '12월 FOMC 의사록 공개', '익일 04:00 KST', 'https://www.federalreserve.gov/newsevents/2026-december.htm', '미 연준'),
  release('2026-12-30', 'US', '미 국채 17주물 입찰', null, treasury, '미 재무부 잠정표', 'auction'),
  release('2026-12-31', 'KR', '한국 12월 및 연간 소비자물가동향', null, korea, '연합뉴스 주간 전망'),
  release('2026-12-31', 'US', '미국 신규 실업수당 청구', '22:30 KST', weekly, 'U.S. Bank 주간 전망'),
  release('2026-12-31', 'US', '미 국채 4주·8주물 입찰', null, treasury, '미 재무부 잠정표', 'auction'),
  release('2027-01-01', 'KR', '한국 12월 수출·무역수지', null,
    'https://file.hanaw.com/download/research/FileServer/WEB/strategy/market/2026/12/28/2701_Hana_Calendar_edit.pdf', '하나증권 월간 전망'),
];
