// Comptes, codes et historique des taux.
import * as db from '../db.js';
import { $, $$, esc, sheet, toast, fmtDate, today, pct } from './dom.js';
import { reload, go } from '../app.js';

const KIND = { partner: 'associé', friend: 'ami', pot: 'commun', owner: 'propriétaire' };

export function renderAccounts(view, { state }) {
  const { accounts, rates } = state.data;
  const refs = state.data.referrals || [];
  const nameOf = (id) => accounts.find((a) => a.id === id)?.name || id;
  const SRC = { commission: 'pris sur la commission', net: 'pris sur sa part' };
  view.innerHTML = `
    <p class="muted" style="font-size:.88rem">Un nouveau taux s'applique aux commandes à partir de sa date ; les commandes déjà enregistrées gardent leur taux.</p>
    <ul class="list">
      ${accounts.map((a) => {
        const rs = rates.filter((r) => r.accountId === a.id).sort((x, y) => y.effectiveFrom.localeCompare(x.effectiveFrom));
        return `<li class="${state.editor ? 'tap' : ''}" data-id="${a.id}"><div class="row"><div class="grow">
          <div class="t">${esc(a.name)} <span class="sub">${KIND[a.kind]}${a.code ? ' · code « ' + esc(a.code) + ' »' : ''}</span></div>
          <div class="sub">${rs.map((r) => `${pct(r.rate)} depuis le ${fmtDate(r.effectiveFrom)}`).join(' · ') || 'pas de commission'}</div>
          ${refs.filter((r) => r.toAccount === a.id).map((r) => `<div class="sub">⤷ touche ${pct(r.rate)} sur ${esc(nameOf(r.fromAccount))} (${SRC[r.source]}) depuis le ${fmtDate(r.effectiveFrom)}</div>`).join('')}</div>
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
      <h2>Parrainage</h2>
      <p class="muted" style="font-size:.82rem;margin:0">${esc(a.name)} touche un pourcentage des ventes d'un autre compte (0 % pour arrêter).</p>
      <div class="row"><label class="f grow">Sur<select id="rf"><option value="">—</option>${accounts.filter((x) => x.id !== a.id && x.id !== 'cagnotte').map((x) => `<option value="${x.id}">${esc(x.name)}</option>`).join('')}</select></label>
      <label class="f grow">%<input id="rr" inputmode="decimal"></label></div>
      <label class="f">Pris sur<select id="rs"><option value="commission">la commission (la cagnotte reçoit moins)</option><option value="net">la part du compte parrainé</option></select></label>
      <button class="btn primary big" id="ok" style="margin-top:12px">Enregistrer</button>`);
    $('#ok', panel).onclick = async () => {
      try {
        const v = $('#r', panel).value;
        if (v !== '') {
          const r = Number(v.replace(',', '.'));
          if (!(r >= 0 && r <= 100)) return toast('Taux invalide');
          await db.saveRate({ accountId: a.id, rate: r / 100, effectiveFrom: $('#d', panel).value });
        }
        const rf = $('#rf', panel).value, rr = $('#rr', panel).value;
        if (rf && rr !== '') {
          const r = Number(rr.replace(',', '.'));
          if (!(r >= 0 && r <= 100)) return toast('Pourcentage invalide');
          await db.saveReferral({ fromAccount: rf, toAccount: a.id, rate: r / 100, source: $('#rs', panel).value, effectiveFrom: $('#d', panel).value });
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
