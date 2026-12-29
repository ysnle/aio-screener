import { expect, it } from 'vitest';
import { IsoDaySchema } from '@aio/contracts';
import guides from './issuer-guides.json';
import { issuerGuide } from './issuer-guide';

it('limits a dated business note to its issuer and never replaces full research', () => {
  expect(new Set(guides.entries.map(g => g.symbol)).size).toBe(guides.entries.length);
  for (const note of guides.entries) {
    expect(new URL(note.url).protocol).toBe('https:');
    expect(issuerGuide(note)?.asOf).toBe(guides.asOf);
    expect(issuerGuide({ ...note, name: 'Different issuer' })).toBeUndefined();
    expect(issuerGuide({ ...note, symbol: 'OTHER' })).toBeUndefined();
    expect(issuerGuide({ ...note, research: { asOf: IsoDaySchema.parse('2026-12-29'), sections: [], sources: [], caveats: [] } })).toBeUndefined();
  }
});
