// Raccord après import : soldes calculés vs « À percevoir » du Sheets, ajustements.
import * as db from '../db.js';
import { balances } from '../ledger.js';
import { formatEuro } from '../money.js';
import { $, $$, esc, toast, today, eurosToCents } from './dom.js';
import { reload, go } from '../app.js';

export function renderReconcile(view, { state }) {
  const b = balances(state.data.orders, state.data.payments);
  const ids = Object.keys(b.accounts).filter((id) => id !== 'cagnotte').concat('cagnotte');
  const due = (id) => (id === 'cagnotte' ? b.cagnotte.totalCents : b.accounts[id].dueCents);
  const names = Object.fromEntries(state.data.accounts.map((a) => [a.id, a.name]));
  view.innerHTML = `
    <p class="muted" style="font-size:.88rem">Pour chaque compte, saisis le « À percevoir » de l'onglet Virements. L'écart avec le solde calculé par l'app devient un ajustement, visible dans le détail du solde.</p>
    <ul class="list">${ids.map((id) => `<li data-id="${id}"><div class="row"><div class="grow"><div class="t">${esc(names[id] || id)}</div>
      <div class="sub">calculé : <b class="num">${formatEuro(due(id))}</b></div></div>
      <input style="width:7.5em" inputmode="decimal" placeholder="Sheets €"><button class="btn" type="button">Ajuster</button></div>
      <div class="sub gap"></div></li>`).join('')}</ul>`;
  $$('li[data-id]', view).forEach((li) => {
    const id = li.dataset.id;
    const input = $('input', li), out = $('.gap', li);
    const gap = () => eurosToCents(input.value) - due(id);
    input.oninput = () => { const g = gap(); out.textContent = Number.isFinite(g) ? `écart ${formatEuro(g)}` : ''; };
    $('button', li).onclick = async () => {
      const g = gap();
      if (!Number.isFinite(g) || !g) return toast('Aucun écart à ajuster');
      await db.savePayment({ date: today(), kind: 'ajustement', accountId: id, amountCents: g, label: 'Raccord historique' });
      await reload(); toast(`Ajustement de ${formatEuro(g)} pour ${names[id]}`); go('#/raccord');
    };
  });
}
