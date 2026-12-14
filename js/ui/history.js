// Historique des commandes : recherche, détail, modification, suppression.
import * as db from '../db.js';
import { formatEuro } from '../money.js';
import { $, $$, esc, toast, fmtDate } from './dom.js';
import { reload, go } from '../app.js';

const SYNC = { ok: '', pending: '<span class="badge warn">en attente Sheets</span>', error: '<span class="badge err">non synchronisée</span>' };

export async function renderHistory(view, { state, param }) {
  if (param) return detail(view, state, param);
  const orders = [...state.data.orders].sort((a, b) => b.date.localeCompare(a.date) || String(b.createdAt).localeCompare(String(a.createdAt)));
  const failures = state.editor ? await db.syncFailures().catch(() => []) : [];
  view.innerHTML = `
    ${failures.length ? `<div class="alert err" style="margin-bottom:10px">${failures.length} suppression(s) pas encore reportée(s) dans le Sheets. <button class="btn" id="resend" style="margin-top:6px">Renvoyer</button></div>` : ''}
    <input id="q" type="search" placeholder="Acheteur ou n° de commande" aria-label="Rechercher">
    <p class="muted num" id="n" style="font-size:.85rem"></p>
    <ul class="list" id="list"></ul>`;
  const draw = () => {
    const q = $('#q').value.trim().toLowerCase();
    const sel = q ? orders.filter((o) => o.buyer.toLowerCase().includes(q) || (o.cmOrderNo || '').includes(q)) : orders;
    $('#n').textContent = `${sel.length} commande(s)`;
    $('#list').innerHTML = sel.slice(0, 200).map((o) => `
      <li class="tap" data-id="${o.id}"><div class="row">
        <div class="grow"><div class="t"><span class="game g-${o.game}"></span>${esc(o.buyer)} ${SYNC[o.syncStatus] || ''}</div>
          <div class="sub num">${fmtDate(o.date)} · ${o.game} · ${o.articleCount ?? '?'} art.</div></div>
        <div class="amount">${formatEuro(o.priceCents - o.shippingCents)}</div></div></li>`).join('')
      + (sel.length > 200 ? '<li class="sub">… affine la recherche pour voir les plus anciennes</li>' : '');
    $$('#list li[data-id]').forEach((li) => (li.onclick = () => go('#/historique/' + li.dataset.id)));
  };
  $('#resend') && ($('#resend').onclick = async () => { for (const f of failures) await db.resendFailure(f.id); toast('Renvoi demandé'); go('#/historique'); });
  $('#q').oninput = draw;
  draw();
}

async function detail(view, state, id) {
  const o = state.data.orders.find((x) => x.id === id);
  if (!o) { view.innerHTML = '<p class="muted">Commande introuvable.</p>'; return; }
  const names = Object.fromEntries(state.data.accounts.map((a) => [a.id, a.name]));
  const lines = await db.loadLines(id);
  const byAcc = {};
  for (const l of lines) (byAcc[l.accountId || '?'] ||= []).push(l);
  const potAlloc = o.game === 'YGO' ? null : o.allocations.find((a) => a.accountId === 'cagnotte');
  const commission = o.allocations.reduce((s, a) => s + a.commissionCents, 0) + (potAlloc ? potAlloc.netCents : 0);
  view.innerHTML = `
    <div class="stack">
      <div class="card">
        <div class="t"><span class="game g-${o.game}"></span><b>${esc(o.buyer)}</b> ${SYNC[o.syncStatus] || ''}</div>
        <div class="muted num">${o.cmOrderNo ? '#' + esc(o.cmOrderNo) + ' · ' : ''}${fmtDate(o.date)} · ${o.articleCount ?? '?'} articles · livreur ${esc(names[o.shipper])}</div>
        <div class="num" style="margin-top:6px">${formatEuro(o.priceCents)} − FDP ${formatEuro(o.shippingCents)} = <b>${formatEuro(o.priceCents - o.shippingCents)}</b></div>
        ${o.refundCents ? `<div class="muted">Remboursement acheteur ${formatEuro(o.refundCents)}</div>` : ''}
        ${o.remark ? `<div class="muted">${esc(o.remark)}</div>` : ''}
        ${new Set(lines.map((l) => l.game || o.game)).size > 1 ? `<div class="muted">Commande mixte : ${['PCG','YGO','MTG'].map((g) => [g, lines.filter((l) => (l.game || o.game) === g).reduce((t, l) => t + l.qty * l.unitCents, 0)]).filter(([, c]) => c).map(([g, c]) => `${g} ${formatEuro(c)}`).join(' + ')}</div>` : ''}
      </div>
      <ul class="list">
        ${o.allocations.filter((a) => a !== potAlloc).map((a) => `<li><div class="row"><div class="grow"><span class="t">${esc(names[a.accountId] || a.accountId)}</span>
          ${a.commissionCents ? `<div class="sub">commission ${formatEuro(a.commissionCents)}</div>` : ''}</div>
          <div class="amount">${formatEuro(a.netCents)}</div></div>
          ${byAcc[a.accountId] ? `<details><summary class="sub">${byAcc[a.accountId].length} carte(s)</summary><div class="sub">${byAcc[a.accountId].map((l) => `${l.qty > 1 ? l.qty + '× ' : ''}${esc(l.name)} ${formatEuro(l.unitCents * l.qty)}`).join('<br>')}</div></details>` : ''}
          </li>`).join('')}
        <li><div class="row"><div class="grow sub">Commissions → Cagnotte R+Y</div><div class="amount">${formatEuro(commission)}</div></div></li>
      </ul>
      ${state.editor ? `<div class="row">
        ${o.syncStatus !== 'ok' ? '<button class="btn grow" id="resync">Renvoyer au Sheets</button>' : ''}
        <button class="btn grow" id="edit">Modifier</button><button class="btn danger grow" id="del">Supprimer</button></div>` : ''}
    </div>`;
  if (!state.editor) return;
  $('#edit').onclick = () => go('#/commande/' + id);
  $('#del').onclick = async () => {
    if (!confirmBox(`Supprimer la commande de ${o.buyer} du ${fmtDate(o.date)} ? Sa ligne sera vidée dans le Sheets.`)) return;
    await db.deleteOrder(id); await reload(); toast('Commande supprimée'); go('#/historique');
  };
  $('#resync') && ($('#resync').onclick = async () => { await db.resync('orders', id); toast('Renvoi demandé'); setTimeout(async () => { await reload(); go('#/historique/' + id); }, 2500); });
}

// confirm() natif : simple et fiable sur mobile.
const confirmBox = (msg) => window.confirm(msg);
