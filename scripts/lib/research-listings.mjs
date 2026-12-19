import { readFile } from 'node:fs/promises';
import { indexUsListings, lookupUsListing } from '../../src/data/us-listings.js';

// Research follows the listed security. These additions do not affect index membership or rank denominators.
const targets = { CBRS: '0002021728', ONDS: '0001646188', NBIS: '0001513845', GOOG: '0001652044',
  SMR: '0001822966', ARM: '0001973239', COHR: '0000820318' };

export function verifiedResearchListings(payload) {
  const index = indexUsListings(payload);
  return Object.entries(targets).flatMap(([sym, cik]) => {
    const listing = lookupUsListing(index, sym);
    return listing.listed && !listing.etf && listing.cik === cik && listing.name
      ? [{ sym, cik, name: listing.name.split(' - ')[0] }] : [];
  });
}

export async function researchListings() {
  const source = new URL('../../public-data/us-listings.json', import.meta.url);
  return verifiedResearchListings(JSON.parse(await readFile(source, 'utf8')));
}

export async function withResearchListings(rows) {
  const symbols = new Set(rows.map(row => row?.sym));
  return rows.concat((await researchListings()).filter(row => !symbols.has(row.sym)));
}
