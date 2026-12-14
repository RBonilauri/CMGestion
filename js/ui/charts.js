// Graphiques SVG faits main : barres empilées par période, barres horizontales, camembert.
import { formatEuro } from '../money.js';
import { esc } from './dom.js';

const MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const ddmm = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

/** Libellés d'axe et de bulle selon l'unité (day | week | month). */
function labels(key, unit) {
  if (unit === 'day') return { axis: String(+key.slice(8, 10)), tip: ddmm(key) + '/' + key.slice(0, 4) };
  if (unit === 'week') return { axis: ddmm(key), tip: `Semaine du ${ddmm(key)}` };
  const m = MONTHS[+key.slice(5) - 1];
  return { axis: m + (key.slice(5) === '01' ? ' ' + key.slice(2, 4) : ''), tip: `${m} ${key.slice(0, 4)}` };
}

/** rows: [{key, PCG, YGO, MTG}] en centimes ; keys: jeux affichés ; unit: day | week | month. */
export function stackedBars(rows, keys, unit = 'month') {
  if (!rows.length || rows.every((r) => keys.every((k) => !r[k]))) return '<p class="muted">Pas de ventes sur la période.</p>';
  const W = 600, H = 220, L = 44, B = 22, T = 8;
  const totals = rows.map((r) => keys.reduce((s, k) => s + Math.max(0, r[k]), 0));
  const max = niceMax(Math.max(...totals, 1));
  const bw = (W - L) / rows.length;
  const y = (c) => T + (H - T - B) * (1 - c / max);
  const every = Math.ceil(rows.length / (unit === 'day' ? 10 : 13)); // espace les libellés
  let svg = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Bénéfice par période et par jeu">`;
  for (const t of [0, max / 2, max]) svg += `<line class="grid" x1="${L}" x2="${W}" y1="${y(t)}" y2="${y(t)}"/><text class="axis" x="${L - 6}" y="${y(t) + 4}" text-anchor="end">${Math.round(t / 100)} €</text>`;
  rows.forEach((r, i) => {
    const x = L + i * bw + bw * 0.15, w = bw * 0.7;
    let acc = 0;
    keys.forEach((k, j) => {
      const v = Math.max(0, r[k]);
      if (!v) return;
      const y1 = y(acc + v);
      const top = keys.slice(j + 1).every((k2) => !Math.max(0, r[k2]));
      const h = Math.max(0, y(acc) - y1 - (acc ? Math.min(2, bw * 0.1) : 0)); // petit écart entre segments
      svg += top ? `<path d="${roundTop(x, y1, w, h)}" fill="var(--${k.toLowerCase()})"/>` : `<rect x="${x}" y="${y1}" width="${w}" height="${h}" fill="var(--${k.toLowerCase()})"/>`;
      acc += v;
    });
    const lab = labels(r.key, unit);
    if (i % every === 0) svg += `<text class="axis" x="${x + w / 2}" y="${H - 6}" text-anchor="middle">${lab.axis}</text>`;
    const tip = `<b>${lab.tip}</b><br>` + keys.map((k) => `${k} : ${formatEuro(r[k])}`).join('<br>') + (keys.length > 1 ? `<br>Total : ${formatEuro(totals[i])}` : '');
    svg += `<rect class="hit" x="${L + i * bw}" y="${T}" width="${bw}" height="${H - T - B}" data-tip="${esc(tip)}"/>`;
  });
  svg += '</svg>';
  const legend = keys.length > 1 ? `<div class="legend">${keys.map((k) => `<span><span class="game g-${k}"></span>${k}</span>`).join('')}</div>` : '';
  const table = `<details class="table"><summary>Voir le tableau</summary><table class="data"><tr><th>Période</th>${keys.map((k) => `<th>${k}</th>`).join('')}<th>Total</th></tr>
    ${rows.filter((r, i) => totals[i]).map((r) => `<tr><td>${labels(r.key, unit).tip}</td>${keys.map((k) => `<td>${formatEuro(r[k])}</td>`).join('')}<td>${formatEuro(keys.reduce((s, k) => s + r[k], 0))}</td></tr>`).join('')}</table></details>`;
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

/** Camembert : items [{label, value, color}] ; toucher une part affiche son nombre au centre. */
export function pie(items, unitLabel = 'commandes', format = (n) => String(n)) {
  const total = items.reduce((s, i) => s + i.value, 0);
  if (!total) return '<p class="muted" style="margin:8px 0 0">Aucune commande</p>';
  const R = 50, C = 60;
  let a0 = -Math.PI / 2, paths = '';
  for (const [i, it] of items.entries()) {
    if (!it.value) continue;
    const a1 = a0 + (it.value / total) * Math.PI * 2;
    const pct = Math.round((it.value / total) * 100);
    const data = `data-i="${i}" data-n="${esc(format(it.value))}" data-l="${esc(it.label)} · ${pct} %"`;
    if (it.value === total) paths += `<circle class="slice" cx="${C}" cy="${C}" r="${R}" fill="${it.color}" ${data}/>`;
    else {
      const large = a1 - a0 > Math.PI ? 1 : 0;
      paths += `<path class="slice" d="M${C},${C}L${C + R * Math.cos(a0)},${C + R * Math.sin(a0)}A${R},${R} 0 ${large} 1 ${C + R * Math.cos(a1)},${C + R * Math.sin(a1)}Z" fill="${it.color}" stroke="var(--surface)" stroke-width="2" ${data}/>`;
    }
    a0 = a1;
  }
  return `<div class="pie"><svg viewBox="0 0 120 120" role="img" aria-label="Répartition des ${unitLabel}">${paths}
      <circle cx="${C}" cy="${C}" r="28" fill="var(--surface)" pointer-events="none"/>
      <text pointer-events="none" class="pie-n" x="${C}" y="${C + 2}" text-anchor="middle" style="font-size:${String(format(total)).length > 6 ? 10 : 16}px">${esc(format(total))}</text>
      <text pointer-events="none" class="pie-l" x="${C}" y="${C + 14}" text-anchor="middle">${unitLabel}</text></svg>
    <div class="legend" style="justify-content:center">${items.map((it, i) => it.value ? `<span class="leg" data-i="${i}" role="button" tabindex="0"><span class="game" style="background:${it.color}"></span>${esc(it.label)}</span>` : '').join('')}</div></div>`;
}

/** Toucher une part : nombre et pourcentage au centre ; retoucher : total. */
export function wirePie(root) {
  root.querySelectorAll('.pie').forEach((p) => {
    const n = p.querySelector('.pie-n'), l = p.querySelector('.pie-l');
    const n0 = n.textContent, l0 = l.textContent;
    let cur = null;
    const pick = (s) => {
      p.querySelectorAll('.leg').forEach((g) => g.classList.toggle('on', cur !== s && g.dataset.i === s.dataset.i));
      if (cur === s) { n.textContent = n0; n.style.fontSize = n0.length > 6 ? '10px' : '16px'; l.textContent = l0; l.style.fontSize = ''; cur = null; return; }
      n.textContent = s.dataset.n; n.style.fontSize = s.dataset.n.length > 6 ? '10px' : '16px'; l.textContent = s.dataset.l; l.style.fontSize = s.dataset.l.length > 14 ? '5px' : ''; cur = s;
    };
    p.querySelectorAll('.slice').forEach((s) => (s.onclick = () => pick(s)));
    // Toucher un nom de la légende fait comme toucher sa part.
    p.querySelectorAll('.leg').forEach((g) => (g.onclick = () => { const s = p.querySelector(`.slice[data-i="${g.dataset.i}"]`); if (s) pick(s); }));
  });
}

/** Info-bulle au survol / toucher des zones [data-tip]. */
let tipEl = null;
const hideTip = () => { tipEl?.remove(); tipEl = null; };
document.addEventListener('touchstart', (e) => { if (!e.target.closest?.('[data-tip]')) hideTip(); }, { passive: true });
export function wireTips(root) {
  root.querySelectorAll('[data-tip]').forEach((el) => {
    const show = (e) => {
      hideTip();
      tipEl = document.createElement('div');
      tipEl.className = 'tip';
      tipEl.innerHTML = el.dataset.tip;
      document.body.append(tipEl);
      const p = e.touches?.[0] || e;
      tipEl.style.left = `${Math.max(8, Math.min(p.clientX + 12, window.innerWidth - tipEl.offsetWidth - 8))}px`;
      tipEl.style.top = `${Math.max(8, p.clientY - tipEl.offsetHeight - 12)}px`;
    };
    el.addEventListener('mousemove', show);
    el.addEventListener('touchstart', show, { passive: true });
    el.addEventListener('mouseleave', hideTip);
  });
}
