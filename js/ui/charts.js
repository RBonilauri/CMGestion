// Graphiques SVG faits main : barres empilées par mois, barres horizontales.
import { formatEuro } from '../money.js';
import { esc } from './dom.js';

const GAME_NAMES = { PCG: 'Pokémon', YGO: 'Yu-Gi-Oh', MTG: 'Magic' };
const MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const monthLabel = (m) => MONTHS[+m.slice(5) - 1] + (m.slice(5) === '01' ? ' ' + m.slice(2, 4) : '');

/** rows: [{month, PCG, YGO, MTG}] en centimes ; keys: jeux affichés. */
export function stackedBars(rows, keys) {
  if (!rows.length) return '<p class="muted">Pas de ventes sur la période.</p>';
  const W = 600, H = 220, L = 44, B = 22, T = 8;
  const totals = rows.map((r) => keys.reduce((s, k) => s + Math.max(0, r[k]), 0));
  const max = niceMax(Math.max(...totals, 1));
  const bw = (W - L) / rows.length;
  const y = (c) => T + (H - T - B) * (1 - c / max);
  const ticks = [0, max / 2, max];
  let svg = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Bénéfice par mois et par jeu">`;
  for (const t of ticks) svg += `<line class="grid" x1="${L}" x2="${W}" y1="${y(t)}" y2="${y(t)}"/><text class="axis" x="${L - 6}" y="${y(t) + 4}" text-anchor="end">${Math.round(t / 100)} €</text>`;
  rows.forEach((r, i) => {
    const x = L + i * bw + bw * 0.18, w = bw * 0.64;
    let acc = 0;
    keys.forEach((k, j) => {
      const v = Math.max(0, r[k]);
      if (!v) return;
      const y0 = y(acc), y1 = y(acc + v);
      const top = keys.slice(j + 1).every((k2) => !Math.max(0, r[k2]));
      const h = Math.max(0, y0 - y1 - (acc ? 2 : 0)); // 2 px d'écart entre segments
      svg += top ? `<path d="${roundTop(x, y1, w, h)}" fill="var(--${k.toLowerCase()})"/>` : `<rect x="${x}" y="${y1}" width="${w}" height="${h}" fill="var(--${k.toLowerCase()})"/>`;
      acc += v;
    });
    if (rows.length <= 14 || i % 2 === rows.length % 2) svg += `<text class="axis" x="${x + w / 2}" y="${H - 6}" text-anchor="middle">${monthLabel(r.month)}</text>`;
    const tip = `<b>${monthLabel(r.month)} ${r.month.slice(0, 4)}</b><br>` + keys.map((k) => `${GAME_NAMES[k]} : ${formatEuro(r[k])}`).join('<br>') + `<br>Total : ${formatEuro(totals[i])}`;
    svg += `<rect class="hit" x="${L + i * bw}" y="${T}" width="${bw}" height="${H - T - B}" data-tip="${esc(tip)}"/>`;
  });
  svg += '</svg>';
  const legend = keys.length > 1 ? `<div class="legend">${keys.map((k) => `<span><span class="game g-${k}"></span>${GAME_NAMES[k]}</span>`).join('')}</div>` : '';
  const table = `<details class="table"><summary>Voir le tableau</summary><table class="data"><tr><th>Mois</th>${keys.map((k) => `<th>${GAME_NAMES[k]}</th>`).join('')}<th>Total</th></tr>
    ${rows.map((r, i) => `<tr><td>${r.month}</td>${keys.map((k) => `<td>${formatEuro(r[k])}</td>`).join('')}<td>${formatEuro(totals[i])}</td></tr>`).join('')}</table></details>`;
  return `<div class="chart">${svg}${legend}${table}</div>`;
}

function roundTop(x, y, w, h) {
  const r = Math.min(4, h, w / 2);
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
}

function niceMax(v) {
  const p = 10 ** Math.floor(Math.log10(v));
  return [1, 2, 2.5, 5, 10].map((m) => m * p).find((m) => m >= v);
}

/** items: [{label, cents}] triés ; barres horizontales à une couleur. */
export function hbars(items) {
  const max = Math.max(...items.map((i) => i.cents), 1);
  return items.map((i) => `<div class="hbar"><span>${esc(i.label)}</span><div><div class="bar" style="width:${Math.max(0, (i.cents / max) * 100)}%"></div></div><span class="amount">${formatEuro(i.cents)}</span></div>`).join('');
}

/** Info-bulle au survol / toucher des zones [data-tip]. */
export function wireTips(root) {
  let tip = null;
  const hide = () => { tip?.remove(); tip = null; };
  root.querySelectorAll('[data-tip]').forEach((el) => {
    const show = (e) => {
      hide();
      tip = document.createElement('div');
      tip.className = 'tip';
      tip.innerHTML = el.dataset.tip;
      document.body.append(tip);
      const p = e.touches?.[0] || e;
      const x = Math.min(p.clientX + 12, window.innerWidth - tip.offsetWidth - 8);
      tip.style.left = `${Math.max(8, x)}px`;
      tip.style.top = `${Math.max(8, p.clientY - tip.offsetHeight - 12)}px`;
    };
    el.addEventListener('mousemove', show);
    el.addEventListener('touchstart', show, { passive: true });
    el.addEventListener('mouseleave', hide);
  });
  document.addEventListener('touchstart', (e) => { if (!e.target.closest?.('[data-tip]')) hide(); }, { passive: true });
}
