// v60.86 (12/4 replay): 오늘's schedule said "다음은 12/9(수) 장 마감 후 · 한국 12/10(목) 아침 브로드컴 실적" while its head pointed to the
// FOMC decision at 12/10(목) 04:00 KST — the list sorted a day's lines by slot only, so a 04:00 night release came after a
// 06:00 morning report. Lines sort by the Korean minute they print.
export default async function run({ load, fail }) {
  const { homeAheadItems } = await load('src/ui/components/home-face.js');
  const slot = { kind: 'earnings', date: '2026-12-09', when: '장 마감 후' };
  const lead = { ...slot, names: '브로드컴 · 마이크론', symbols: ['AVGO', 'MU'], title: '브로드컴 · 마이크론 실적' };
  const owned = { ...slot, names: 'Broadcom', symbols: ['AVGO'] };
  const merged = homeAheadItems([owned], 3, [lead]);
  if (merged.length !== 2 || merged[1].title !== '마이크론 실적' || merged[1].symbols.join() !== 'MU') fail('same report under a different display label duplicated an issuer in the remaining slot');
  const later = homeAheadItems([{ ...lead, date: '2026-12-08' }], 3, [lead]);
  if (later.length !== 2) fail('another date must not hide a report');
  const week = [
    { kind: 'earnings', date: '2026-12-09', day: '2026-12-10', slot: 0, when: '12/9(수) 장 마감 후 · 한국 12/10(목) 아침', title: '브로드컴 실적', names: '브로드컴' },
    { kind: 'event', date: '2026-12-09', day: '2026-12-10', slot: 2, when: '12/10(목) 04:00 KST', title: 'FOMC 회의' },
    { kind: 'release', date: '2026-12-10', day: '2026-12-10', slot: 2, when: '12/10(목) 22:30 KST', title: 'CPI (소비자물가)' }
  ];
  const order = homeAheadItems(week, 3).map((row) => row.title);
  if (order.join('|') !== 'FOMC 회의|브로드컴 실적|CPI (소비자물가)') fail(`v60.86 home ahead: a 04:00 KST release comes before a 06:00 morning report (${order.join('|')})`);
}
