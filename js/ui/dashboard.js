// Tableau de bord : chiffres clés, bénéfice par période et par jeu, répartition, acheteurs.
import { metrics, series } from '../metrics.js';
import { balances } from '../ledger.js';
import { formatEuro } from '../money.js';
import { $, $$, esc, fmtDate, today } from './dom.js';
import { stackedBars, hbars, pie, wireTips, wirePie } from './charts.js';
import { go } from '../app.js';

const view_ = { period: 'month', game: '', unit: null, more: false, buyersBy: 'count', split: 'games' };
// Palette catégorielle fixe (ordre stable), une couleur par compte.
const CAT = ['#257de0', '#f47230', '#00b894', '#C2477A', '#8b5cf6', '#c9a227', '#0ea5b7', '#e11d48', '#65a30d', '#a16207', '#6366f1', '#8E98AA'];
const GAMES = { '': 'Tous', PCG: 'PCG', YGO: 'YGO', MTG: 'MTG' };
const PERIODS = { month: 'Ce mois', last: 'Mois dernier', year: 'Année', all: 'Tout' };
const UNITS = { day: 'Jour', week: 'Semaine', month: 'Mois' };

function range(period) {
  const t = today();
  const y = +t.slice(0, 4), m = +t.slice(5, 7);
  const pad = (n) => String(n).padStart(2, '0');
  const end = (yy, mm) => new Date(yy, mm, 0).getDate();
  if (period === 'month') return { from: `${y}-${pad(m)}-01`, to: t, label: 'ce mois' };
  if (period === 'last') { const yy = m === 1 ? y - 1 : y, mm = m === 1 ? 12 : m - 1; return { from: `${yy}-${pad(mm)}-01`, to: `${yy}-${pad(mm)}-${end(yy, mm)}`, label: 'le mois dernier' }; }
  if (period === 'year') return { from: `${y}-01-01`, to: t, label: `en ${y}` };
  return { label: 'depuis le début' };
}

// Mois en cours ou précédent : jour ou semaine ; année ou tout : jour, semaine ou mois.
const unitsFor = (period) => (period === 'month' || period === 'last' ? ['day', 'week'] : ['day', 'week', 'month']);

const seg = (id, options, current) => `<div class="seg" id="${id}" role="group">${Object.entries(options)
  .map(([k, n]) => `<button type="button" data-v="${k}" aria-pressed="${k === current}">${n}</button>`).join('')}</div>`;

export function renderDashboard(view, { state }) {
  const { orders, payments, accounts } = state.data;
  const names = Object.fromEntries(accounts.map((a) => [a.id, a.name]));
  const r = range(view_.period);
  const game = view_.game || undefined;
  const m = metrics(orders, { from: r.from, to: r.to, game }, { buyersBy: view_.buyersBy });
  const mAll = game ? metrics(orders, { from: r.from, to: r.to }) : m; // répartition par jeu : tous les jeux
  const b = balances(orders, payments);

  const units = unitsFor(view_.period);
  if (!units.includes(view_.unit)) view_.unit = units.length === 2 ? 'day' : 'month';
  const rows = series(orders, { from: r.from, to: r.to, game }, view_.unit);
  const keys = game ? [game] : ['PCG', 'YGO', 'MTG'];

  const accItems = Object.entries(m.byAccount).filter(([, c]) => c > 0).map(([id, cents]) => ({ label: names[id] || id, cents })).sort((a, c) => c.cents - a.cents);
  const avg = Object.entries(m.avgCardCents);

  view.innerHTML = `
    <div class="chips" id="period">${Object.entries(PERIODS).map(([k, n]) => `<button class="chip" data-p="${k}" aria-pressed="${view_.period === k}">${n}</button>`).join('')}</div>
    <div class="chips" id="games" style="margin-top:8px">${Object.entries(GAMES).map(([k, n]) => `<button class="chip" data-g="${k}" aria-pressed="${view_.game === k}">${k ? `<span class="game g-${k}"></span>` : ''}${n}</button>`).join('')}</div>
    <div class="tiles" style="margin-top:12px">
      <div class="tile"><div class="k">Bénéfice ${r.label}</div><div class="v">${formatEuro(m.profitCents)}</div><div class="s">${formatEuro(m.perDayCents)} / jour</div></div>
      <div class="tile"><div class="k">Commandes</div><div class="v">${m.orderCount}</div><div class="s">${m.orderCount ? formatEuro(Math.round(m.profitCents / m.orderCount)) + ' en moyenne' : '—'}</div></div>
      <div class="tile" style="grid-column:1/-1"><div class="row"><div class="grow"><div class="k">Cartes vendues ${r.label}</div><div class="v">${m.cards.total.toLocaleString('fr-FR')}</div></div>
        <div class="s" style="text-align:right">${m.cards.perOrder ? `${String(m.cards.perOrder).replace('.', ',')} par commande` : ''}</div></div>
        ${m.cards.total ? `<div class="splitbar">${['PCG', 'YGO', 'MTG'].filter((g) => m.cards.byGame[g]).map((g) => `<span class="g-${g}" style="flex:${m.cards.byGame[g]}"></span>`).join('')}</div>
        <div class="row" style="flex-wrap:wrap;gap:4px 14px;margin-top:8px">${['PCG', 'YGO', 'MTG'].filter((g) => m.cards.byGame[g]).map((g) => `<span class="s"><span class="game g-${g}"></span>${g} <b class="num">${m.cards.byGame[g].toLocaleString('fr-FR')}</b> · ${Math.round((m.cards.byGame[g] / m.cards.total) * 100)} %</span>`).join('')}</div>` : ''}
      </div>
      ${view_.more ? `
      <button class="tile" id="cag"><div class="k">Cagnotte R+Y</div><div class="v">${formatEuro(b.cagnotte.totalCents)}</div><div class="s">${formatEuro(b.cagnotte.halfCents)} chacun</div></button>
      <div class="tile"><div class="k">Commandes expédiées</div>${pie([
        { label: names.raf || 'Raf', value: m.byShipper.raf, color: 'var(--raf)' },
        { label: names.yoyo || 'Yoyo', value: m.byShipper.yoyo, color: 'var(--yoyo)' },
      ])}</div>
      <button class="tile" id="best"><div class="k">Meilleure commande</div><div class="v" style="font-size:1.15rem">${m.bestOrder ? formatEuro(m.bestOrder.priceCents - m.bestOrder.shippingCents) : '—'}</div><div class="s">${m.bestOrder ? esc(m.bestOrder.buyer) + ' · ' + fmtDate(m.bestOrder.date) : ''}</div></button>
      <div class="tile"><div class="k">Bénéfice moyen par carte</div>${avg.map(([g, c]) => `<div class="s"><span class="game g-${g}"></span>${g} : <b class="num">${formatEuro(c)}</b></div>`).join('') || '<div class="s">—</div>'}</div>` : ''}
    </div>
    <button class="btn" id="more" style="width:100%;margin-top:10px" aria-expanded="${view_.more}">${view_.more ? 'Moins de stats ▴' : 'Plus de stats ▾'}</button>
    <div class="h2row"><h2>Bénéfice</h2>${seg('unit', Object.fromEntries(units.map((u) => [u, UNITS[u]])), view_.unit)}</div>
    <div class="card">${stackedBars(rows, keys, view_.unit)}</div>
    <div class="h2row"><h2>Répartition</h2>${seg('split', { games: 'Par jeu', pcg: 'PCG / comptes' }, view_.split)}</div>
    <div class="card">${splitPie()}</div>
    <h2>Parts nettes par compte</h2>
    <div class="card">${accItems.length ? hbars(accItems) : '<p class="muted">—</p>'}<p class="muted" style="font-size:.8rem;margin:6px 0 0">Parts nettes de commission ; la cagnotte inclut les commissions.</p></div>
    <div class="h2row"><h2>Meilleurs acheteurs</h2>${seg('buyers', { count: 'Nb', total: 'Total' }, view_.buyersBy)}</div>
    <ul class="list">${m.topBuyers.map((x) => `<li><div class="row"><div class="grow">${esc(x.buyer)}<div class="sub">${x.count} commande(s)</div></div><div class="amount">${formatEuro(x.profitCents)}</div></div></li>`).join('') || '<li class="sub">—</li>'}</ul>`;

  const redraw = () => renderDashboard(view, { state });

  function splitPie() {
    if (view_.split === 'games') {
      return pie(['PCG', 'YGO', 'MTG'].map((g) => ({ label: g, value: Math.max(0, mAll.byGame[g]), color: `var(--${g.toLowerCase()})` })), 'de bénéfice', formatEuro);
    }
    const parts = Object.entries(m.pcgByAccount).sort((a, b2) => b2[1] - a[1]);
    return pie(parts.map(([id, c], i) => ({ label: names[id] || id, value: c, color: CAT[i % CAT.length] })), 'de cartes PCG', formatEuro);
  }
  $$('#period .chip').forEach((c) => (c.onclick = () => { view_.period = c.dataset.p; view_.unit = null; redraw(); }));
  $$('#games .chip').forEach((c) => (c.onclick = () => { view_.game = c.dataset.g; redraw(); }));
  $$('#unit button').forEach((c) => (c.onclick = () => { view_.unit = c.dataset.v; redraw(); }));
  $$('#split button').forEach((c) => (c.onclick = () => { view_.split = c.dataset.v; redraw(); }));
  $$('#buyers button').forEach((c) => (c.onclick = () => { view_.buyersBy = c.dataset.v; redraw(); }));
  $('#more').onclick = () => { view_.more = !view_.more; redraw(); };
  $('#cag') && ($('#cag').onclick = () => go('#/soldes/cagnotte'));
  if ($('#best') && m.bestOrder) $('#best').onclick = () => go('#/historique/' + m.bestOrder.id);
  wireTips(view);
  wirePie(view);
}
