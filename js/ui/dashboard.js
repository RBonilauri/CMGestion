// Tableau de bord : chiffres clés, bénéfice par mois et par jeu, répartition, acheteurs.
import * as db from '../db.js';
import { metrics } from '../metrics.js';
import { balances } from '../ledger.js';
import { formatEuro } from '../money.js';
import { $, $$, esc, sheet, toast, fmtDate, today, eurosToCents } from './dom.js';
import { stackedBars, hbars, wireTips } from './charts.js';
import { reload, go } from '../app.js';

const view_ = { period: 'month', game: '' };
const GAMES = { '': 'Tous', PCG: 'Pokémon', YGO: 'Yu-Gi-Oh', MTG: 'Magic' };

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

export function renderDashboard(view, { state }) {
  const { orders, payments, accounts, cmBalance } = state.data;
  const names = Object.fromEntries(accounts.map((a) => [a.id, a.name]));
  const r = range(view_.period);
  const game = view_.game || undefined;
  const m = metrics(orders, { from: r.from, to: r.to, game });
  const b = balances(orders, payments);

  // Graphique : 12 derniers mois (ou toute la période pour « Tout »).
  const t = today();
  const from12 = new Date(+t.slice(0, 4), +t.slice(5, 7) - 12, 1).toLocaleDateString('sv-SE');
  const chartM = metrics(orders, { from: view_.period === 'all' ? undefined : from12, game });
  const keys = game ? [game] : ['PCG', 'YGO', 'MTG'];

  const accItems = Object.entries(m.byAccount).filter(([, c]) => c > 0).map(([id, cents]) => ({ label: names[id] || id, cents })).sort((a, c) => c.cents - a.cents);
  const gap = cmBalance ? cmBalance.amountCents - b.theoreticalCmCents : null;

  view.innerHTML = `
    <div class="chips" id="period">${Object.entries({ month: 'Ce mois', last: 'Mois dernier', year: 'Année', all: 'Tout' }).map(([k, n]) => `<button class="chip" data-p="${k}" aria-pressed="${view_.period === k}">${n}</button>`).join('')}</div>
    <div class="chips" id="games" style="margin-top:8px">${Object.entries(GAMES).map(([k, n]) => `<button class="chip" data-g="${k}" aria-pressed="${view_.game === k}">${k ? `<span class="game g-${k}"></span>` : ''}${n}</button>`).join('')}</div>
    <div class="tiles" style="margin-top:12px">
      <div class="tile"><div class="k">Bénéfice ${r.label}</div><div class="v">${formatEuro(m.profitCents)}</div><div class="s">${formatEuro(m.perDayCents)} / jour</div></div>
      <div class="tile"><div class="k">Commandes</div><div class="v">${m.orderCount}</div><div class="s">${m.orderCount ? formatEuro(Math.round(m.profitCents / m.orderCount)) + ' en moyenne' : '—'}</div></div>
      <button class="tile" id="cm"><div class="k">Solde Cardmarket</div><div class="v">${cmBalance ? formatEuro(cmBalance.amountCents) : '—'}</div>
        <div class="s">${cmBalance ? `relevé le ${fmtDate(cmBalance.notedAt)} · théorique ${formatEuro(b.theoreticalCmCents)}${gap ? ` (écart ${formatEuro(gap)})` : ''}` : (state.editor ? 'Touche pour saisir' : 'non saisi')}</div></button>
      <button class="tile" id="cag"><div class="k">Cagnotte R+Y</div><div class="v">${formatEuro(b.cagnotte.totalCents)}</div><div class="s">${formatEuro(b.cagnotte.halfCents)} chacun</div></button>
    </div>
    <h2>Bénéfice par mois</h2>
    <div class="card">${stackedBars(chartM.byMonth, keys)}</div>
    <h2>Répartition ${r.label}</h2>
    <div class="card">${accItems.length ? hbars(accItems) : '<p class="muted">—</p>'}<p class="muted" style="font-size:.8rem;margin:6px 0 0">Parts nettes de commission ; la cagnotte inclut les commissions.</p></div>
    <h2>Meilleurs acheteurs</h2>
    <ul class="list">${m.topBuyers.map((x) => `<li><div class="row"><div class="grow">${esc(x.buyer)}<div class="sub">${x.count} commande(s)</div></div><div class="amount">${formatEuro(x.profitCents)}</div></div></li>`).join('') || '<li class="sub">—</li>'}</ul>
    <div class="tiles" style="margin-top:12px">
      <button class="tile" id="best"><div class="k">Meilleure commande</div><div class="v" style="font-size:1.15rem">${m.bestOrder ? formatEuro(m.bestOrder.priceCents - m.bestOrder.shippingCents) : '—'}</div><div class="s">${m.bestOrder ? esc(m.bestOrder.buyer) + ' · ' + fmtDate(m.bestOrder.date) : ''}</div></button>
      <div class="tile"><div class="k">Bénéfice moyen par carte</div>${Object.entries(m.avgCardCents).map(([g, c]) => `<div class="s"><span class="game g-${g}"></span>${GAMES[g]} : <b class="num">${formatEuro(c)}</b></div>`).join('') || '<div class="s">—</div>'}</div>
    </div>`;
  $$('#period .chip').forEach((c) => (c.onclick = () => { view_.period = c.dataset.p; renderDashboard(view, { state }); }));
  $$('#games .chip').forEach((c) => (c.onclick = () => { view_.game = c.dataset.g; renderDashboard(view, { state }); }));
  $('#cag').onclick = () => go('#/soldes/cagnotte');
  if (m.bestOrder) $('#best').onclick = () => go('#/historique/' + m.bestOrder.id);
  $('#cm').onclick = () => {
    if (!state.editor) return;
    const { panel, close } = sheet(`<h2 style="margin-top:0">Solde affiché sur Cardmarket</h2>
      <label class="f">Montant (€)<input id="v" inputmode="decimal" placeholder="329,63"></label>
      <button class="btn primary big" id="ok" style="margin-top:12px">Enregistrer</button>`);
    $('#ok', panel).onclick = async () => {
      const c = eurosToCents($('#v', panel).value);
      if (!Number.isFinite(c)) return toast('Montant invalide');
      await db.saveCmBalance(c); close(); await reload(); renderDashboard(view, { state });
    };
  };
  wireTips(view);
}
