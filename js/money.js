// Argent en centimes entiers ; conversion texte uniquement aux bords.

/** "3,58 €", "Total9,32 €", "1 234,50 €" → 358, 932, 123450 */
export function parseEuro(s) {
  const m = String(s).match(/(-?[\d\s  .]*\d)(?:,(\d{1,2}))?\s*€/);
  if (!m) return NaN;
  const ent = m[1].replace(/[\s  .]/g, '');
  const dec = (m[2] || '0').padEnd(2, '0');
  const neg = ent.startsWith('-');
  const cents = Math.abs(parseInt(ent, 10)) * 100 + parseInt(dec, 10);
  return neg ? -cents : cents;
}

const fmt = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' });

/** 358 → "3,58 €" */
export function formatEuro(cents) {
  return fmt.format((cents || 0) / 100);
}

/** 358 → 3.58 (pour le Sheets) */
export const toEuros = (cents) => Math.round(cents) / 100;
