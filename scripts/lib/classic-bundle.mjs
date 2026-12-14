// One classic transform for staging and measurement. The authored registry stays readable to
// producers. On Pages only, encode the two repeated vocabularies once for all identity rows.
import * as esbuild from 'esbuild';
import { GLOBAL_TARGET } from './pages-bundle-config.mjs';
import { literalText, readScreenerDb } from './classic-registries.mjs';

function expand(sectors, indices, rows) {
  return rows.map(([sym, name, sector, index, extra]) => ({
    sym, name, sector: sectors[sector], index: indices[index], ...extra
  }));
}

export function packUniverse(source) {
  const rows = readScreenerDb({ source });
  const sectors = [...new Set(rows.map(row => row.sector))];
  const indices = [...new Set(rows.map(row => row.index))];
  const encoded = rows.map(({ sym, name, sector, index, ...extra }) => {
    const tuple = [sym, name, sectors.indexOf(sector), indices.indexOf(index)];
    if (Object.keys(extra).length) tuple.push(extra);
    return tuple;
  });
  const args = [sectors, indices, encoded].map(value => JSON.stringify(value));
  if (JSON.stringify(expand(...args.map(arg => JSON.parse(arg)))) !== JSON.stringify(rows)) {
    throw new Error('Screener identity rows did not round-trip in source order');
  }
  return source.replace(literalText(source, 'SCREENER_DB'), () => '(' + expand.toString() + ')(' + args.join(',') + ')');
}

export function transformClassic(source, file) {
  return esbuild.transform(file === 'js/aio-data.js' ? packUniverse(source) : source, {
    loader: 'js', minify: true, charset: 'utf8', legalComments: 'none',
    target: GLOBAL_TARGET, sourcefile: file, logLevel: 'error'
  });
}
