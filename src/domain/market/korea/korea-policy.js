// The 한국 기준금리·물가·수출 facts the retired 매크로 fold (#kr-integrated-macro) showed now sit
// as one card on the 시장 상태 한국 board. Pure: reads the DATA_SNAPSHOT fields the snapshot writer (js/aio-core.js)
// already settles — a held or expired reference arrives there as null, so nothing here re-decides expiry.
import { readNumber, signedText } from '../../shared/number.js';

const md = (iso) => { const m = /^\d{4}-(\d{2})-(\d{2})/.exec(String(iso || '')); return m ? `${Number(m[1])}/${Number(m[2])}` : ''; };

const exportPeriod = (ref) => String(ref?.periodLabel || '공식 잠정치').replace(/^\d{4}-(\d{2})-(\d{2})~(\d{2})$/, (m, mo, d1, d2) => `${Number(mo)}/${Number(d1)}~${Number(d2)}`);

export function koreaExportText(ref) {
  const billion = readNumber(ref?.exportsBillionUsd);
  if (!ref || ref.status === 'stale-reference' || billion == null) return '';
  const period = exportPeriod(ref);
  const yoy = readNumber(ref.exportsYoyPct);
  const amount = Math.round(billion * 10).toLocaleString('ko-KR');
  const change = yoy != null ? `, 전년 같은 기간 대비 ${signedText(yoy, 1, '%')}` : '';
  // Same-period comparisons this large are mostly the calendar (holidays, working days).
  const calendar = yoy != null && Math.abs(yoy) >= 30 ? '(같은 날짜 구간 비교라 명절·조업일수 차이가 크게 섞일 수 있습니다)' : '';
  return `수출(${period} 잠정) ${amount}억 달러${change}${calendar}`;
}

/**
 * The export change in words a reader weighs (12/3: "전년 대비 +100%" said nothing of size): a rise of half or more is "1년 전의
 * 약 2.0배", the rest a signed percent; a change this large is mostly the calendar, which the note keeps.
 */
export function exportChangeWords(yoy) {
  const big = Math.abs(yoy) >= 30 ? '(조업일수 차이 포함)' : '';
  return yoy >= 50 ? `1년 전의 약 ${(1 + yoy / 100).toFixed(1)}배${big}` : `전년 대비 ${signedText(yoy, 0, '%')}${big}`;
}

/** { title, caption, value, lines } or null when no Korean policy, price or export fact is current. */
export function koreaPolicyCard(snapshot) {
  const s = snapshot || {};
  const rate = readNumber(s.bokRate);
  const cpi = readNumber(s.krCpi);
  const exportText = koreaExportText(s.krExportReference);
  if (rate == null && cpi == null && !exportText) return null;
  // A held rate keeps no decision date: the hand-kept 10/22 stood beside '기한 지남' until the produced 11/26 decision
  // (official-references.json) arrived, as if 10/22 were the last decision.
  const basis = rate != null ? md(s._fieldTs?.bok_rate) : '';
  const caption = ['한국은행 공식 발표', s.bokStatus ? `${s.bokStatus}${basis ? ` ${basis} 결정` : ''}` : (basis ? `${basis} 결정` : '')].filter(Boolean).join(', ');
  const lines = [];
  if (s.bokNext) lines.push(`다음 금통위 ${s.bokNext}`);
  if (cpi != null) {
    const gap = cpi - 2;
    lines.push(`소비자물가 전년 대비 ${signedText(cpi, 1, '%')}, ${Math.abs(gap) < 0.05 ? '목표 2%와 같은 수준' : `목표 2%보다 ${Math.abs(gap).toFixed(1)}%p ${gap > 0 ? '높음' : '낮음'}`}`);
  }
  if (exportText) lines.push(exportText);
  // The face is one row of three cells (기준금리, 물가, 수출): value and one short note each.
  const billion = readNumber(s.krExportReference?.exportsBillionUsd);
  const yoy = readNumber(s.krExportReference?.exportsYoyPct);
  const cells = [
    { id: 'rate', label: '기준금리', value: rate != null ? `${rate.toFixed(2)}%` : '기한 지남', note: [basis ? `${basis} 결정` : '', s.bokNext ? `다음 ${s.bokNext}` : ''].filter(Boolean).join(' · ') },
    cpi != null ? { id: 'cpi', label: '물가', value: signedText(cpi, 1, '%'), note: Math.abs(cpi - 2) < 0.05 ? '목표 2%와 같음' : `목표 2%보다 ${cpi > 2 ? '높음' : '낮음'}` } : null,
    exportText && billion != null ? { id: 'exports', label: '수출', value: `${Math.round(billion * 10).toLocaleString('ko-KR')}억 달러`,
      note: `${exportPeriod(s.krExportReference).replace(/^\d{4}-(\d{2})$/, (m, mo) => `${Number(mo)}월`)} 잠정${yoy != null ? `, ${exportChangeWords(yoy)}` : ''}` } : null
  ].filter(Boolean);
  return { title: '한국 금리·물가·수출', caption, value: rate != null ? `기준금리 ${rate.toFixed(2)}%` : '기준금리 기한 지남', lines, cells };
}
