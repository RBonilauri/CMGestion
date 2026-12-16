// Soldes : ce que l'on doit à chacun, FDP, cagnotte. Chaque carte se détaille ligne par ligne.
import { balances, toWithdraw, POTS } from '../ledger.js';
import { formatEuro } from '../money.js';
import { $$, esc, fmtDate } from './dom.js';
import { go } from '../app.js';

export function renderBalances(view, { state, param }) {
  const { orders, payments, accounts } = state.data;
  const b = balances(orders, payments);
  const names = Object.fromEntries(accounts.map((a) => [a.id, a.name]));
  if (param) return detail(view, state, b, names, param);

  const order = ['raf', 'yoyo', 'rv', 'lolo', 'vico', 'coco', 'orel', 'macron', 'ju', 'vb'];
  const ids = [...new Set([...order, ...Object.keys(b.accounts)])].filter((id) => !POTS.includes(id) && b.accounts[id]);
  const out = toWithdraw(b);
  view.innerHTML = `
    <div class="tile" style="margin-bottom:10px"><div class="k">Total à sortir</div><div class="v">${formatEuro(out.totalCents)}</div><div class="s">Reste dû ${formatEuro(out.dueCents)} + FDP ${formatEuro(out.shippingCents)} · hors cagnotte et RY</div></div>
    <div class="tiles">
      <button class="tile" data-go="cagnotte"><div class="k">Cagnotte R+Y</div><div class="v">${formatEuro(b.cagnotte.totalCents)}</div><div class="s">${formatEuro(b.cagnotte.halfCents)} chacun</div></button>
      <div class="tile"><div class="k">FDP à rembourser</div><div class="v" style="font-size:1.1rem">Raf ${formatEuro(b.shippingDue.raf)}</div><div class="v" style="font-size:1.1rem">Yoyo ${formatEuro(b.shippingDue.yoyo)}</div></div>
    </div>
    <h2>Reste dû</h2>
    <ul class="list">
      ${ids.map((id) => { const x = b.accounts[id]; return `
        <li class="tap" data-go="${id}"><div class="row"><div class="grow"><div class="t">${esc(names[id] || id)}</div>
          <div class="sub num">net ${formatEuro(x.netCents)}${x.commissionCents ? ` (commission ${formatEuro(x.commissionCents)})` : ''} · versé ${formatEuro(x.paidCents)}</div></div>
          <div class="amount ${x.dueCents < 0 ? 'neg' : ''}">${formatEuro(x.dueCents)}</div></div></li>`; }).join('')}
    </ul>
    ${state.editor ? '<p><a class="btn big primary" href="#/versements" style="display:block;text-align:center;text-decoration:none">Enregistrer un versement</a></p>' : ''}`;
  $$('[data-go]', view).forEach((el) => (el.onclick = () => go('#/soldes/' + el.dataset.go)));
}

function detail(view, state, b, names, id) {
  const ordersById = Object.fromEntries(state.data.orders.map((o) => [o.id, o]));
  let rows = [...(b.detail[id] || [])];
  if (id === 'cagnotte') {
    // Commissions de toutes les commandes + bénéfice YGO − versements reçus.
    rows = state.data.orders.flatMap((o) => {
      const c = o.allocations.reduce((s, a) => s + a.commissionCents + (a.accountId === 'cagnotte' ? a.netCents : 0), 0);
      return c ? [{ date: o.date, orderId: o.id, cents: c }] : [];
    }).concat(state.data.payments.filter((p) => p.kind === 'achat' || (p.accountId === 'cagnotte' && (p.kind === 'part' || p.kind === 'ajustement'))).map((p) => ({ date: p.date, paymentId: p.id, cents: p.kind === 'ajustement' ? p.amountCents : -p.amountCents })));
  }
  rows.sort((a, b2) => b2.date.localeCompare(a.date));
  const total = id === 'cagnotte' ? b.cagnotte.totalCents : b.accounts[id]?.dueCents ?? 0;
  const pay = Object.fromEntries(state.data.payments.map((p) => [p.id, p]));
  view.innerHTML = `
    <p><a href="#/soldes">← Soldes</a></p>
    <div class="tile"><div class="k">${esc(names[id] || id)}</div><div class="v">${formatEuro(total)}</div><div class="s">${rows.length} mouvement(s)</div></div>
    <ul class="list" style="margin-top:10px">
      ${rows.map((r) => {
        const o = r.orderId && ordersById[r.orderId];
        const p = r.paymentId && pay[r.paymentId];
        const label = o ? `${esc(o.buyer)} · ${o.game}` : p ? ({ ajustement: 'Ajustement', achat: 'Achat' }[p.kind] || 'Versement') + (p.label ? ' · ' + esc(p.label) : '') : '';
        return `<li ${o ? `class="tap" data-o="${o.id}"` : ''}><div class="row"><div class="grow"><div>${label}</div><div class="sub num">${fmtDate(r.date)}</div></div>
          <div class="amount ${r.cents < 0 ? 'neg' : ''}">${formatEuro(r.cents)}</div></div></li>`;
      }).join('')}
    </ul>`;
  $$('[data-o]', view).forEach((li) => (li.onclick = () => go('#/historique/' + li.dataset.o)));
}
