// Comptes, codes et historique des taux.
import * as db from '../db.js';
import { $, $$, esc, sheet, toast, fmtDate, today, pct } from './dom.js';
import { reload, go } from '../app.js';

const KIND = { partner: 'associé', friend: 'ami', pot: 'commun', owner: 'propriétaire' };

export function renderAccounts(view, { state }) {
  const { accounts, rates } = state.data;
  view.innerHTML = `
    <p class="muted" style="font-size:.88rem">Un nouveau taux s'applique aux commandes à partir de sa date ; les commandes déjà enregistrées gardent leur taux.</p>
    <ul class="list">
      ${accounts.map((a) => {
        const rs = rates.filter((r) => r.accountId === a.id).sort((x, y) => y.effectiveFrom.localeCompare(x.effectiveFrom));
        return `<li class="${state.editor ? 'tap' : ''}" data-id="${a.id}"><div class="row"><div class="grow">
          <div class="t">${esc(a.name)} <span class="sub">${KIND[a.kind]}${a.code ? ' · code « ' + esc(a.code) + ' »' : ''}</span></div>
          <div class="sub">${rs.map((r) => `${pct(r.rate)} depuis le ${fmtDate(r.effectiveFrom)}`).join(' · ') || 'pas de commission'}</div></div>
          <div class="amount">${rs[0] ? pct(rs[0].rate) : ''}</div></div></li>`;
      }).join('')}
    </ul>
    ${state.editor ? '<button class="btn big" id="new" style="margin-top:12px">Ajouter un compte</button>' : ''}`;
  if (!state.editor) return;
  $$('li[data-id]', view).forEach((li) => (li.onclick = () => rateForm(accounts.find((a) => a.id === li.dataset.id))));
  $('#new').onclick = accountForm;

  function rateForm(a) {
    const { panel, close } = sheet(`<h2 style="margin-top:0">${esc(a.name)}</h2>
      <div class="row"><label class="f grow">Nouveau taux (%)<input id="r" inputmode="decimal" required></label>
      <label class="f grow">À partir du<input type="date" id="d" value="${today()}"></label></div>
      <label class="f" style="margin-top:10px">Code sur Cardmarket<input id="c" value="${esc(a.code || '')}"></label>
      <button class="btn primary big" id="ok" style="margin-top:12px">Enregistrer</button>`);
    $('#ok', panel).onclick = async () => {
      try {
        const v = $('#r', panel).value;
        if (v !== '') {
          const r = Number(v.replace(',', '.'));
          if (!(r >= 0 && r <= 100)) return toast('Taux invalide');
          await db.saveRate({ accountId: a.id, rate: r / 100, effectiveFrom: $('#d', panel).value });
        }
        const code = $('#c', panel).value.trim().toLowerCase() || null;
        if (code !== (a.code || null)) await db.saveAccount({ ...a, code });
        close(); await reload(); toast('Enregistré'); go('#/comptes');
      } catch (e) { toast('Erreur : ' + e.message, 5000); }
    };
  }

  function accountForm() {
    const { panel, close } = sheet(`<h2 style="margin-top:0">Nouveau compte</h2>
      <label class="f">Nom<input id="n" required></label>
      <div class="row"><label class="f grow">Code Cardmarket<input id="c" placeholder="ex. lb"></label>
      <label class="f grow">Taux (%)<input id="r" inputmode="decimal" value="15"></label></div>
      <p class="muted" style="font-size:.82rem">Ce compte n'a pas de colonne dans l'onglet Ventes du Sheets : sa part y apparaîtra dans la colonne de Yoyo. Ajoute une colonne au Sheets si besoin.</p>
      <button class="btn primary big" id="ok">Créer</button>`);
    $('#ok', panel).onclick = async () => {
      const name = $('#n', panel).value.trim();
      if (!name) return toast('Nom requis');
      const id = name.toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '');
      try {
        await db.saveAccount({ id, name, kind: 'friend', code: $('#c', panel).value.trim().toLowerCase() || null });
        const r = Number($('#r', panel).value.replace(',', '.'));
        if (r > 0) await db.saveRate({ accountId: id, rate: r / 100, effectiveFrom: '2024-01-01' });
        close(); await reload(); toast('Compte créé'); go('#/comptes');
      } catch (e) { toast('Erreur : ' + e.message, 5000); }
    };
  }
}
