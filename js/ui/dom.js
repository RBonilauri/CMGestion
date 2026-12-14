// Petits outils d'affichage.
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ESC[c]);
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export function toast(msg, ms = 2600) {
  const t = document.createElement('div');
  t.className = 'toast'; t.role = 'status'; t.textContent = msg;
  document.body.append(t);
  setTimeout(() => t.remove(), ms);
}

/** Ouvre une feuille modale en bas d'écran ; renvoie {panel, close}. */
export function sheet(html) {
  const s = document.createElement('div');
  s.className = 'sheet';
  s.innerHTML = `<div class="panel" role="dialog" aria-modal="true">${html}</div>`;
  const close = () => s.remove();
  s.addEventListener('click', (e) => { if (e.target === s) close(); });
  document.body.append(s);
  return { panel: s.firstElementChild, close };
}

export const fmtDate = (iso) => (iso ? iso.slice(0, 10).split('-').reverse().join('/') : '');
export const today = () => new Date().toLocaleDateString('sv-SE');
export const pct = (r) => `${Math.round(r * 1000) / 10} %`;

/** "12,5" ou "12.5" → centimes */
export function eurosToCents(s) {
  const n = Number(String(s).replace(/\s/g, '').replace(',', '.'));
  return Number.isFinite(n) ? Math.round(n * 100) : NaN;
}
