import { expect, it } from 'vitest';
import { IsoDaySchema } from '@aio/contracts';
import guides from './issuer-guides.json';
import { issuerGuide, newerAnnualNote } from './issuer-guide';

it('limits a dated business note to its issuer and never replaces full research', () => {
  expect(new Set(guides.entries.map(g => g.symbol)).size).toBe(guides.entries.length);
  for (const entry of guides.entries) {
    const note = { ...entry, profile: { secCik: entry.cik } };
    if (entry.cik) expect(issuerGuide({ ...note, profile: { secCik: 'other' } })).toBeUndefined();
    expect(new URL(note.url).protocol).toBe('https:');
    expect(issuerGuide(note)?.asOf).toBe(guides.asOf);
    expect(issuerGuide({ ...note, name: 'Different issuer' })).toBeUndefined();
    expect(issuerGuide({ ...note, symbol: 'OTHER' })).toBeUndefined();
    expect(issuerGuide({ ...note, research: { asOf: IsoDaySchema.parse('2026-12-29'), sections: [], sources: [], caveats: [] } })).toBeUndefined();
  }
});

it('only supplements an older matching annual report and retires on catch-up', () => {
  const cik = '0001046179';
  expect(newerAnnualNote('TSM', cik, 'TWD', '2024-12-31')?.end).toBe('2025-12-31');
  expect(newerAnnualNote('TSM', cik, 'TWD', '2025-12-31')).toBeUndefined();
  expect(newerAnnualNote('TSM', cik, 'USD', '2024-12-31')).toBeUndefined();
  expect(newerAnnualNote('TSM', 'other', 'TWD', '2024-12-31')).toBeUndefined();
});
