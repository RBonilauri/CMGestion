// Historique des commandes : recherche, détail, modification, suppression.
import * as db from '../db.js';
import { formatEuro } from '../money.js';
import { activeReferrals } from '../allocate.js';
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
    const MONTHS = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'];
    let html = '';
    let cur = '';
    const shown = sel.slice(0, 200);
    for (const o of shown) {
      const m = o.date.slice(0, 7);
      if (m !== cur) {
        cur = m;
        const inMonth = sel.filter((x) => x.date.startsWith(m));
        const tot = inMonth.reduce((t, x) => t + x.priceCents - x.shippingCents - (x.refundCents || 0), 0);
        html += `<li class="month"><span class="grow">${MONTHS[+m.slice(5) - 1]} ${m.slice(0, 4)}</span><span class="num">${inMonth.length} commande${inMonth.length > 1 ? 's' : ''} · ${formatEuro(tot)}</span></li>`;
      }
      html += `
      <li class="tap" data-id="${o.id}"><div class="row">
        <span class="pill g-${o.game}">${o.game}</span>
        <div class="grow"><div class="t">${esc(o.buyer)} ${SYNC[o.syncStatus] || ''}</div>
          <div class="sub num">${fmtDate(o.date)} · ${o.articleCount ?? '?'} art. · payé ${formatEuro(o.priceCents)} · envoi ${esc(o.shipper === 'raf' ? 'Raf' : o.shipper === 'yoyo' ? 'Yoyo' : o.shipper)}</div></div>
        <div style="text-align:right"><div class="amount">${formatEuro(o.priceCents - o.shippingCents - (o.refundCents || 0))}</div><div class="sub">bénéfice</div></div></div></li>`;
    }
    $('#list').innerHTML = html + (sel.length > 200 ? '<li class="sub">… affine la recherche pour voir les plus anciennes</li>' : '');
    $$('#list li[data-id]').forEach((li) => (li.onclick = () => go('#/historique/' + li.dataset.id)));
  };
  $('#resend') && ($('#resend').onclick = async () => { for (const f of failures) await db.resendFailure(f.id); toast('Renvoi demandé'); go('#/historique'); });
  $('#q').oninput = draw;
  draw();
}

// Couleur stable par compte (même compte = même couleur sur toutes les commandes).
const ACC_COLOR = { raf: 'var(--raf)', yoyo: 'var(--yoyo)', commun: '#8b5cf6', rv: '#0ea5b7', lolo: '#c9a227', vico: '#00b894',
  coco: '#e11d48', orel: '#65a30d', macron: '#a16207', ju: '#6366f1', vb: '#f47230', cagnotte: 'var(--muted)' };
const color = (id) => ACC_COLOR[id] || '#8E98AA';
const pct = (r) => (r > 0 && r < 0.01 ? '< 1 %' : `${Math.round(r * 100)} %`);
const cardLine = (l) => `<li class="card-line"><span class="qty">${l.qty}×</span><span class="grow">${esc(l.name)}</span>
  <span class="num">${l.qty > 1 ? `<span class="muted">${formatEuro(l.unitCents)} pièce · </span>` : ''}${formatEuro(l.unitCents * l.qty)}</span></li>`;

async function detail(view, state, id) {
  const o = state.data.orders.find((x) => x.id === id);
  if (!o) { view.innerHTML = '<p class="muted">Commande introuvable.</p>'; return; }
  const names = Object.fromEntries(state.data.accounts.map((a) => [a.id, a.name]));
  const lines = await db.loadLines(id);
  const byAcc = {};
  for (const l of lines) (byAcc[l.accountId || 'cagnotte'] ||= []).push(l);
  const profit = o.priceCents - o.shippingCents;
  const net = profit - (o.refundCents || 0);
  // Ce qui part à la cagnotte : toutes les commissions + la part cagnotte (bénéfice YGO, ou retenue de parrainage négative).
  const potAlloc = o.allocations.find((a) => a.accountId === 'cagnotte');
  const potCents = o.allocations.reduce((s, a) => s + a.commissionCents, 0) + (potAlloc ? potAlloc.netCents : 0);
  // Un compte = une ligne : la vente de ses cartes et un éventuel parrainage sont regroupés.
  const merged = {};
  for (const a of o.allocations.filter((x) => x.accountId !== 'cagnotte')) {
    const m = (merged[a.accountId] ||= { accountId: a.accountId, grossCents: 0, commissionCents: 0, netCents: 0, rate: 0, referralCents: 0 });
    if (!a.grossCents && a.netCents > 0) m.referralCents += a.netCents;
    else { m.grossCents += a.grossCents; m.commissionCents += a.commissionCents; m.rate = a.rate || m.rate; }
    m.netCents += a.netCents;
  }
  const people = Object.values(merged).sort((a, b) => b.netCents - a.netCents);
  // Parrainages actifs à la date de la commande : qui donne à qui, et si c'est pris sur la commission ou sur la part.
  const refs = activeReferrals(state.data.referrals || [], o.date).filter((r) => merged[r.fromAccount] && merged[r.toAccount]?.referralCents);
  const nameOf = (x) => esc(names[x] || x);
  const share = (c) => (net > 0 ? Math.max(0, c) / net : 0);
  const games = ['PCG', 'YGO', 'MTG'].map((g) => [g, lines.filter((l) => (l.game || o.game) === g).reduce((t, l) => t + l.qty * l.unitCents, 0)]).filter(([, c]) => c);
  const segs = [...people.map((a) => [a.accountId, a.netCents]), ['cagnotte', potCents]].filter(([, c]) => c > 0);

  view.innerHTML = `
    <p><a href="#/historique">← Historique</a></p>
    <div class="stack">
      <div class="card">
        <div class="row"><span class="pill g-${o.game}">${o.game}</span>${games.length > 1 ? '<span class="pill soft">mixte</span>' : ''}<span class="grow"></span>${SYNC[o.syncStatus] || '<span class="badge ok">✓ Sheets</span>'}</div>
        <div class="buyer">${esc(o.buyer)}</div>
        <dl class="facts">
          <div><dt>Payée le</dt><dd>${fmtDate(o.date)}</dd></div>
          <div><dt>Articles</dt><dd>${o.articleCount ?? '?'}</dd></div>
          <div><dt>Envoyée par</dt><dd><span class="dot" style="background:${color(o.shipper)}"></span>${esc(names[o.shipper] || o.shipper)}</dd></div>
          ${o.cmOrderNo ? `<div><dt>N° Cardmarket</dt><dd class="num">${esc(o.cmOrderNo)}</dd></div>` : ''}
        </dl>
        ${o.remark ? `<p class="remark">${esc(o.remark)}</p>` : ''}
      </div>

      <div class="card">
        <h3>Le calcul</h3>
        <div class="calc num">
          <div class="row"><span class="grow">Payé par l'acheteur</span><span>${formatEuro(o.priceCents)}</span></div>
          <div class="row muted"><span class="grow">− Frais de port, avancés par ${esc(names[o.shipper] || o.shipper)}</span><span>−${formatEuro(o.shippingCents)}</span></div>
          ${o.refundCents ? `<div class="row muted"><span class="grow">− Remboursement à l'acheteur</span><span>−${formatEuro(o.refundCents)}</span></div>` : ''}
          <div class="row total"><span class="grow">Bénéfice à partager</span><span>${formatEuro(net)}</span></div>
          ${games.length > 1 ? `<div class="muted small">Cartes : ${games.map(([g, c]) => `${g} ${formatEuro(c)}`).join(' + ')}</div>` : ''}
        </div>
        ${segs.length ? `<div class="splitbar" role="img" aria-label="Répartition du bénéfice">${segs.map(([a, c]) => `<span style="flex:${c};background:${color(a)}" title="${esc(names[a] || a)}"></span>`).join('')}</div>` : ''}
      </div>

      <h2>Qui touche quoi</h2>
      <ul class="list">
        ${people.map((a) => {
          const cards = byAcc[a.accountId] || [];
          const parts = [];
          if (a.grossCents) parts.push(a.commissionCents ? `${formatEuro(a.grossCents)} de cartes − ${pct(a.rate)} commission (${formatEuro(a.commissionCents)})` : `${formatEuro(a.grossCents)} de cartes, sans commission`);
          for (const r of refs.filter((r) => r.fromAccount === a.accountId && r.source === 'net')) {
            const given = merged[r.toAccount].referralCents;
            parts.push(`− ${formatEuro(given)} : ${pct(r.rate)} de parrainage reversés à ${nameOf(r.toAccount)}`);
          }
          if (a.referralCents) {
            const from = refs.filter((r) => r.toAccount === a.accountId);
            parts.push(`+ ${formatEuro(a.referralCents)} de parrainage${from.length ? ` : ${from.map((r) => `${pct(r.rate)} des cartes de ${nameOf(r.fromAccount)}${r.source === 'net' ? '' : ', pris sur la commission'}`).join(' ; ')}` : ''}`);
          }
          if (a.netCents < 0) parts.push('remboursement retenu sur sa part');
          return `<li>
          <div class="row"><span class="dot big" style="background:${color(a.accountId)}"></span>
            <div class="grow"><div class="t">${esc(names[a.accountId] || a.accountId)}</div>
              <div class="sub num">${parts.join('<br>')}</div></div>
            <div style="text-align:right"><div class="amount ${a.netCents < 0 ? 'neg' : ''}">${formatEuro(a.netCents)}</div><div class="sub num">${a.netCents > 0 ? pct(share(a.netCents)) : ''}</div></div></div>
          ${cards.length ? `<details><summary>${cards.reduce((t, l) => t + l.qty, 0)} carte(s)</summary><ul class="cards">${cards.map(cardLine).join('')}</ul></details>` : ''}
          </li>`; }).join('')}
      </ul>

      <h2>Cagnotte R+Y</h2>
      <ul class="list">
        ${o.allocations.filter((a) => a.commissionCents).sort((a, b) => b.commissionCents - a.commissionCents).map((a) => `<li><div class="row">
          <span class="dot big" style="background:${color(a.accountId)}"></span>
          <div class="grow"><div class="t">Commission ${nameOf(a.accountId)}</div><div class="sub num">${pct(a.rate)} de ${formatEuro(a.grossCents)} de cartes</div></div>
          <div class="amount">${formatEuro(a.commissionCents)}</div></div></li>`).join('')}
        ${potAlloc?.netCents > 0 ? `<li><div class="row"><span class="dot big" style="background:var(--ygo)"></span>
          <div class="grow"><div class="t">Bénéfice YGO</div><div class="sub">cartes Yu-Gi-Oh communes</div></div>
          <div class="amount">${formatEuro(potAlloc.netCents)}</div></div>
          ${byAcc.cagnotte?.length ? `<details><summary>${byAcc.cagnotte.reduce((t, l) => t + l.qty, 0)} carte(s)</summary><ul class="cards">${byAcc.cagnotte.map(cardLine).join('')}</ul></details>` : ''}</li>` : ''}
        ${refs.filter((r) => r.source !== 'net').map((r) => `<li><div class="row"><span class="dot big" style="background:${color(r.toAccount)}"></span>
          <div class="grow"><div class="t">Parrainage ${nameOf(r.toAccount)}</div><div class="sub">${pct(r.rate)} des cartes de ${nameOf(r.fromAccount)}, pris sur sa commission</div></div>
          <div class="amount neg">−${formatEuro(merged[r.toAccount].referralCents)}</div></div></li>`).join('')}
        <li class="pot"><div class="row"><div class="grow"><div class="t">Total pour la cagnotte</div><div class="sub">reste sur Cardmarket</div></div>
          <div style="text-align:right"><div class="amount">${formatEuro(potCents)}</div><div class="sub num">${potCents > 0 ? pct(share(potCents)) : ''}</div></div></div></li>
      </ul>
      ${!lines.length ? '<p class="muted small">Commande importée de l\'ancien Sheets : le détail carte par carte n\'existe pas.</p>' : ''}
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
