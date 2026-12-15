// Versements : parts versées, FDP remboursés, achats, ajustements.
import * as db from '../db.js';
import { formatEuro } from '../money.js';
import { $, $$, esc, sheet, toast, fmtDate, today, eurosToCents } from './dom.js';
import { reload, go } from '../app.js';

const KINDS = { part: 'Part versée', fdp: 'FDP remboursés', achat: 'Achat / réinvestissement', ajustement: 'Ajustement' };

export function renderPayments(view, { state }) {
  const names = Object.fromEntries(state.data.accounts.map((a) => [a.id, a.name]));
  const all = [...state.data.payments].sort((a, b) => b.date.localeCompare(a.date));
  // Corrections : ajustements et lignes de raccord créées à l'import (aucun argent n'a bougé).
  const isCorrection = (p) => p.kind === 'ajustement' || /^(Raccord historique|Cartes YGO perso)/.test(p.label || '');
  const real = all.filter((p) => !isCorrection(p));
  const fixes = all.filter(isCorrection);
  const item = (p) => `<li class="${state.editor ? 'tap' : ''}" data-id="${p.id}"><div class="row"><div class="grow">
        <div class="t">${p.kind === 'achat' ? esc(p.label || 'Achat') : esc(names[p.accountId] || p.accountId)}
          ${p.syncStatus === 'error' ? '<span class="badge err">non synchronisé</span>' : p.syncStatus === 'pending' ? '<span class="badge warn">en attente Sheets</span>' : ''}</div>
        <div class="sub num">${fmtDate(p.date)} · ${KINDS[p.kind]}${p.label && p.kind !== 'achat' ? ' · ' + esc(p.label) : ''}</div></div>
        <div class="amount">${formatEuro(p.amountCents)}</div></div></li>`;
  view.innerHTML = `
    ${state.editor ? '<button class="btn primary big" id="add">Nouveau versement</button>' : ''}
    <h2>Versements</h2>
    <ul class="list">${real.map(item).join('') || '<li class="sub">Aucun versement</li>'}</ul>
    ${fixes.length ? `<details style="margin-top:16px"><summary class="muted">Corrections de raccord (${fixes.length})</summary>
      <p class="muted" style="font-size:.82rem">Écritures qui alignent les soldes de l'app sur ton Sheets (import de l'historique, ajustements). Aucun argent n'a bougé ; celles créées à l'import n'ont pas été copiées dans le Sheets.</p>
      <ul class="list">${fixes.map(item).join('')}</ul></details>` : ''}`;
  if (!state.editor) return;
  $('#add').onclick = () => form(state, names, { date: today(), kind: 'part' });
  $$('li[data-id]', view).forEach((li) => (li.onclick = () => form(state, names, state.data.payments.find((p) => p.id === li.dataset.id))));
}

export function form(state, names, p) {
  const accs = state.data.accounts;
  const { panel, close } = sheet(`
    <h2 style="margin-top:0">${p.id ? 'Modifier le versement' : 'Nouveau versement'}</h2>
    <form class="stack" id="pf">
      <label class="f">Type<select name="kind">${Object.entries(KINDS).map(([k, n]) => `<option value="${k}" ${p.kind === k ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
      <label class="f" id="acc">Pour<select name="account">${accs.map((a) => `<option value="${a.id}" ${a.id === p.accountId ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}</select></label>
      <div class="row"><label class="f grow">Montant (€)<input name="amount" inputmode="decimal" required value="${p.amountCents != null ? (p.amountCents / 100).toFixed(2).replace('.', ',') : ''}"></label>
        <label class="f grow">Date<input type="date" name="date" required value="${esc(p.date)}"></label></div>
      <label class="f">Libellé (ex. RA04, DUAD x2)<input name="label" value="${esc(p.label || '')}"></label>
      <p class="muted" id="hint" style="font-size:.82rem;margin:0"></p>
      ${p.id && p.syncStatus !== 'ok' ? '<button class="btn" type="button" id="resync">Renvoyer au Sheets</button>' : ''}
      <div class="row">${p.id ? '<button class="btn danger grow" type="button" id="del">Supprimer</button>' : ''}<button class="btn primary grow" type="submit">Enregistrer</button></div>
    </form>`);
  const sync = () => {
    const k = $('[name=kind]', panel).value;
    $('#acc', panel).hidden = k === 'achat';
    $('#hint', panel).textContent = k === 'ajustement' ? 'Montant positif : on lui doit plus. Négatif : on lui doit moins.' : k === 'part' && $('[name=account]', panel).value === 'cagnotte' ? 'Retrait depuis la cagnotte.' : '';
  };
  $('[name=kind]', panel).onchange = sync; $('[name=account]', panel).onchange = sync; sync();
  $('#pf', panel).onsubmit = async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    const kind = f.get('kind');
    const amountCents = eurosToCents(f.get('amount'));
    if (!Number.isFinite(amountCents) || (kind !== 'ajustement' && amountCents <= 0)) return toast('Montant invalide');
    try {
      await db.savePayment({ id: p.id, date: f.get('date'), kind, amountCents, accountId: kind === 'achat' ? null : f.get('account'), label: f.get('label').trim() || null });
      close(); await reload(); toast('Versement enregistré'); go('#/versements');
    } catch (err) { toast('Erreur : ' + err.message, 5000); }
  };
  $('#resync', panel) && ($('#resync', panel).onclick = async () => { await db.resync('payments', p.id); close(); toast('Renvoi demandé'); setTimeout(async () => { await reload(); go('#/versements'); }, 2500); });
  $('#del', panel) && ($('#del', panel).onclick = async () => {
    if (!confirm('Supprimer ce versement ?')) return;
    await db.deletePayment(p.id); close(); await reload(); toast('Versement supprimé'); go('#/versements');
  });
}
