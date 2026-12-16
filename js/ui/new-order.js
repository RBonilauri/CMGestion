// Écran « + Commande » : coller → vérifier → valider. Sert aussi à modifier une commande.
import * as db from '../db.js';
import { parseOrder } from '../parse-order.js';
import { resolveOwner, codeMapFrom } from '../accounts.js';
import { allocate, manualRest } from '../allocate.js';
import { findSimilar } from '../similar.js';
import { formatEuro } from '../money.js';
import { $, $$, esc, sheet, toast, fmtDate, today, pct, eurosToCents } from './dom.js';
import { reload, go } from '../app.js';

const GAMES = { PCG: 'PCG', YGO: 'YGO', MTG: 'MTG' };

export async function renderNewOrder(view, { state, param, hash }) {
  if (!state.editor) { view.innerHTML = '<p class="muted">Lecture seule.</p>'; return; }
  const accounts = state.data.accounts;
  const names = Object.fromEntries(accounts.map((a) => [a.id, a.name]));
  const codeMap = codeMapFrom(accounts);
  const me = /yoyo/i.test(state.profile.display_name || '') ? 'yoyo' : 'raf';

  let draft = null;

  if (hash.startsWith('#/import=')) {
    return fromText(decodeURIComponent(hash.slice('#/import='.length)));
  }
  if (param) {
    const o = state.data.orders.find((x) => x.id === param);
    if (!o) { view.innerHTML = '<p class="muted">Commande introuvable.</p>'; return; }
    const lines = await db.loadLines(o.id);
    draft = { ...o, lines: lines.map((l) => ({ ...l, flag: 'ok', manual: true })), rateOverrides: overridesFrom(o), mtgOwner: o.game === 'MTG' ? o.allocations[0]?.accountId : undefined };
    if (!lines.length) return manual(draft);
    return review();
  }
  return pasteScreen();

  // Les taux figés d'une commande existante restent ceux enregistrés.
  function overridesFrom(o) {
    return Object.fromEntries(o.allocations.filter((a) => a.accountId !== 'cagnotte').map((a) => [a.accountId, a.rate]));
  }

  function pasteScreen() {
    view.innerHTML = `
      <div class="stack">
        <button class="btn primary big" id="paste">Coller la commande</button>
        <p class="muted" style="font-size:.88rem">Sur la page de la commande Cardmarket : tout sélectionner, copier, puis toucher le bouton.</p>
        <details><summary class="muted">Le bouton ne marche pas ? Colle ici</summary>
          <textarea id="txt" placeholder="Texte de la commande"></textarea>
          <button class="btn" id="go">Lire</button>
        </details>
        <button class="btn" id="manual">Saisie manuelle</button>
        <div id="err"></div>
      </div>`;
    $('#paste').onclick = async () => {
      try { fromText(await navigator.clipboard.readText()); }
      catch { $('#err').innerHTML = '<div class="alert">Accès au presse-papier refusé : colle le texte dans la zone ci-dessous.</div>'; $('details').open = true; }
    };
    $('#go').onclick = () => fromText($('#txt').value);
    $('#manual').onclick = () => manual({ date: today(), game: 'PCG', shipper: me, lines: [], rateOverrides: {}, refundCents: 0 });
  }

  function fromText(text) {
    const p = parseOrder(text);
    if (p.error) {
      pasteScreen();
      $('#err').innerHTML = `<div class="alert err">${esc(p.error)}</div>`;
      return;
    }
    draft = {
      cmOrderNo: p.orderNo, buyer: p.buyer, date: p.paidAt || today(), game: p.game, articleCount: p.articleCount,
      priceCents: p.totalCents, shippingCents: p.shippingCents, refundCents: p.refundCents, shipper: me, remark: '',
      // Une seule section : les cartes suivent le jeu choisi ; plusieurs : chaque carte garde le sien.
      rateOverrides: {}, lines: p.lines.map((l) => ({ ...l, game: (p.games || []).length > 1 ? l.game : undefined })),
    };
    assignOwners();
    review();
  }

  // Détenteurs selon le jeu : Pokémon → code du commentaire (sans commentaire = Yoyo) ;
  // Yu-Gi-Oh → cagnotte, sauf code connu ou carte perso attribuée à la main. Les choix faits à la main sont gardés.
  // Commande mixte : chaque carte suit le jeu de sa section ; MTG → propriétaire Magic.
  function gameOf(l) { return l.game || draft.game; }
  function isMixed() { return new Set(draft.lines.map(gameOf)).size > 1; }
  function assignOwners() {
    for (const l of draft.lines) {
      if (l.manual) continue;
      const g = gameOf(l);
      if (g === 'YGO') {
        const r = resolveOwner(l.comment, codeMap);
        Object.assign(l, r.flag === 'ok' ? r : { accountId: 'cagnotte', flag: 'ok' });
      } else if (g === 'MTG') Object.assign(l, { accountId: draft.mtgOwner || 'vb', flag: 'ok' });
      else Object.assign(l, resolveOwner(l.comment, codeMap));
    }
  }

  function compute() {
    return allocate({
      game: draft.game, date: draft.date, profitCents: draft.priceCents - draft.shippingCents, refundCents: draft.refundCents,
      lines: draft.lines, mtgOwner: draft.mtgOwner, rateOverrides: draft.rateOverrides,
    }, state.data.rates, state.data.referrals || []);
  }

  function review() {
    const r = draft.game ? compute() : { allocations: [], cagnotteCents: 0, errors: ['Choisis le jeu.'] };
    const profit = draft.priceCents - draft.shippingCents;
    const flagged = draft.lines.filter((l) => gameOf(l) === 'PCG' && l.flag === 'default-yoyo');
    const unknown = draft.lines.filter((l) => !l.accountId);
    const mixed = isMixed();
    const split = {};
    for (const l of draft.lines) split[gameOf(l)] = (split[gameOf(l)] || 0) + l.qty * l.unitCents;
    const order = ['raf', 'yoyo', 'commun', 'rv', ...accounts.map((a) => a.id)];
    const allocs = [...r.allocations].filter((a) => !(a.accountId === 'cagnotte' && draft.game !== 'YGO')).sort((a, b) => order.indexOf(a.accountId) - order.indexOf(b.accountId));
    view.innerHTML = `
      <div class="stack">
        <div class="card">
          <div class="t"><b>${draft.cmOrderNo ? '#' + esc(draft.cmOrderNo) + ' · ' : ''}${esc(draft.buyer)}</b></div>
          <div class="muted num">${fmtDate(draft.date)} · ${draft.articleCount ?? '?'} articles</div>
          <div class="num" style="margin-top:6px">${formatEuro(draft.priceCents)} − FDP ${formatEuro(draft.shippingCents)} = <b>${formatEuro(profit)}</b></div>
        </div>
        <div><span class="f muted" style="font-size:.8rem;font-weight:600">Jeu</span>
          <div class="chips" id="game">${Object.entries(GAMES).map(([g, n]) => `<button class="chip" data-g="${g}" aria-pressed="${draft.game === g}"><span class="game g-${g}"></span>${n}</button>`).join('')}</div></div>
        <div><span class="f muted" style="font-size:.8rem;font-weight:600">Livreur (a payé les FDP)</span>
          <div class="chips" id="ship">${['raf', 'yoyo'].map((s) => `<button class="chip" data-s="${s}" aria-pressed="${draft.shipper === s}">${names[s]}</button>`).join('')}</div></div>
        ${mixed ? `<div class="alert">Commande mixte : ${Object.entries(split).map(([g, c]) => `<span class="game g-${g}"></span>${g} ${formatEuro(c)}`).join(' + ')}. Chaque carte est répartie selon son jeu.</div>` : ''}
        ${draft.game === 'MTG' || split.MTG ? `<label class="f">Propriétaire des cartes MTG<select id="mtg">${accounts.map((a) => `<option value="${a.id}" ${a.id === (draft.mtgOwner || 'vb') ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}</select></label>` : ''}
        ${flagged.length ? `<div class="alert">⚠ ${flagged.length} carte(s) sans commentaire attribuée(s) à Yoyo : ${flagged.map((l) => esc(l.name)).join(', ')}. Oubli ? Touche la carte pour changer.</div>` : ''}
        ${unknown.length ? `<div class="alert err">${unknown.length} carte(s) avec un code inconnu à attribuer : ${unknown.map((l) => `${esc(l.name)} (« ${esc(l.comment)} »)`).join(', ')}</div>` : ''}
        <h2>Répartition</h2>
        <ul class="list" id="allocs">
          ${allocs.map((a) => `
            <li class="tap" data-acc="${a.accountId}">
              <div class="row"><div class="grow"><span class="t">${esc(names[a.accountId] || a.accountId)}</span>
                <span class="sub">${a.commissionCents ? ` · ${pct(a.rate)}` : ''}</span></div>
                <div class="amount">${formatEuro(a.grossCents)}${a.commissionCents ? ` → ${formatEuro(a.netCents)}` : ''}</div></div>
            </li>`).join('')}
          <li><div class="row"><div class="grow sub">Commissions → Cagnotte R+Y${(state.data.referrals || []).length ? ' (après parrainages)' : ''}</div><div class="amount">${formatEuro(r.cagnotteCents)}</div></div></li>
        </ul>
        ${draft.refundCents ? `<p class="muted" style="font-size:.85rem">Remboursement acheteur ${formatEuro(draft.refundCents)} retiré de RY.</p>` : ''}
        ${(draft.game === 'YGO' || split.YGO) && draft.lines.length ? '<p class="muted" style="font-size:.85rem">Carte tirée par toi ou Yoyo ? Ouvre la liste et touche-la pour l\'attribuer avec sa taxe.</p>' : ''}
        ${(draft.game !== 'MTG' || mixed) && draft.lines.length ? `<details ${draft.game === 'YGO' || split.YGO ? 'open' : ''}><summary class="muted">Voir les ${draft.lines.length} cartes</summary>
          <ul class="list" id="lines">${draft.lines.map((l, i) => `
            <li class="tap" data-i="${i}"><div class="row"><div class="grow">${mixed ? `<span class="game g-${gameOf(l)}"></span>` : ''}${l.qty > 1 ? l.qty + '× ' : ''}${esc(l.name)}
              <div class="sub">${esc(l.comment || 'sans commentaire')} → ${esc(names[l.accountId] || 'à attribuer')}${l.rateOverride != null ? ' · ' + pct(l.rateOverride) : ''}</div></div>
              <div class="amount">${formatEuro(l.unitCents * l.qty)}</div></div></li>`).join('')}</ul></details>` : ''}
        <label class="f">Remarque<input id="remark" value="${esc(draft.remark || '')}"></label>
        ${r.errors.length ? `<div class="alert err">${r.errors.map(esc).join('<br>')}</div>` : ''}
        <button class="btn primary big" id="save" ${r.errors.length ? 'disabled' : ''}>${draft.id ? 'Enregistrer les modifications' : 'Valider la commande'}</button>
      </div>`;
    $$('#game .chip').forEach((b) => (b.onclick = () => { draft.game = b.dataset.g; assignOwners(); review(); }));
    $$('#ship .chip').forEach((b) => (b.onclick = () => { draft.shipper = b.dataset.s; review(); }));
    $('#mtg') && ($('#mtg').onchange = (e) => { draft.mtgOwner = e.target.value; assignOwners(); review(); });
    $('#remark').oninput = (e) => (draft.remark = e.target.value);
    $$('#allocs li[data-acc]').forEach((li) => (li.onclick = () => editAccountRate(li.dataset.acc)));
    $$('#lines li').forEach((li) => (li.onclick = () => editLine(+li.dataset.i)));
    $('#save').onclick = () => save(r);
  }

  function editAccountRate(accountId) {
    if (accountId === 'cagnotte' || accountId === 'commun') return;
    const cur = draft.rateOverrides[accountId];
    const { panel, close } = sheet(`
      <h2 style="margin-top:0">Taux de ${esc(names[accountId])} pour cette commande</h2>
      <label class="f">Taux en %<input id="r" inputmode="decimal" value="${cur != null ? Math.round(cur * 1000) / 10 : ''}" placeholder="taux habituel"></label>
      <div class="row" style="margin-top:12px"><button class="btn grow" id="reset">Taux habituel</button><button class="btn primary grow" id="ok">OK</button></div>`);
    $('#ok', panel).onclick = () => {
      const v = Number(String($('#r', panel).value).replace(',', '.'));
      if ($('#r', panel).value === '') delete draft.rateOverrides[accountId];
      else if (Number.isFinite(v) && v >= 0 && v <= 100) draft.rateOverrides[accountId] = v / 100;
      close(); review();
    };
    $('#reset', panel).onclick = () => { delete draft.rateOverrides[accountId]; close(); review(); };
  }

  function editLine(i) {
    const l = draft.lines[i];
    const { panel, close } = sheet(`
      <h2 style="margin-top:0">${esc(l.name)}</h2>
      <p class="muted">Commentaire : ${esc(l.comment || 'aucun')} · ${formatEuro(l.unitCents * l.qty)}</p>
      <label class="f">Détenteur<select id="acc"><option value="">— à attribuer —</option>${accounts.map((a) => `<option value="${a.id}" ${a.id === l.accountId ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}</select></label>
      <label class="f" style="margin-top:10px">${draft.game === 'YGO' ? 'Taxe convenue (%)' : 'Taux spécial pour cette carte (%)'}<input id="r" inputmode="decimal" value="${l.rateOverride != null ? Math.round(l.rateOverride * 1000) / 10 : ''}" placeholder="taux du détenteur"></label>
      <button class="btn primary big" id="ok" style="margin-top:12px">OK</button>`);
    $('#ok', panel).onclick = () => {
      l.accountId = $('#acc', panel).value || null;
      l.flag = l.accountId ? 'ok' : 'unknown';
      l.manual = true;
      const v = $('#r', panel).value;
      l.rateOverride = v === '' ? undefined : Number(v.replace(',', '.')) / 100;
      close(); review();
    };
  }

  function manual(d) {
    draft = d;
    const parts = {};
    for (const a of d.allocations || []) parts[a.accountId] = a.grossCents + (a.accountId === 'commun' ? d.refundCents || 0 : 0);
    const val = (c) => (c == null ? '' : (c / 100).toFixed(2).replace('.', ','));
    const friendRows = accounts.filter((a) => !['cagnotte', 'vb'].includes(a.id));
    view.innerHTML = `
      <form class="stack" id="mf">
        <label class="f">Acheteur<input name="buyer" required value="${esc(d.buyer || '')}"></label>
        <div class="row"><label class="f grow">Date<input type="date" name="date" required value="${esc(d.date)}"></label>
          <label class="f grow">Articles<input name="articles" inputmode="numeric" value="${d.articleCount ?? ''}"></label></div>
        <label class="f">Jeu<select name="game">${Object.entries(GAMES).map(([g, n]) => `<option value="${g}" ${d.game === g ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
        <div class="row"><label class="f grow">Prix payé (€)<input name="price" inputmode="decimal" required value="${val(d.priceCents)}"></label>
          <label class="f grow">FDP (€)<input name="ship" inputmode="decimal" required value="${val(d.shippingCents)}"></label></div>
        <label class="f">N° de commande Cardmarket (facultatif)<input name="no" inputmode="numeric" value="${esc(d.cmOrderNo || '')}"></label>
        <div id="pcg"><h2>Montants par détenteur (PCG)</h2>
          ${friendRows.map((a) => `<label class="f">${esc(a.name)}<input name="acc_${a.id}" inputmode="decimal" value="${val(parts[a.id])}"></label>`).join('')}
          <p class="num" id="sumInfo" style="margin:4px 0 0"></p></div>
        <button class="btn primary big" type="submit">Continuer</button>
      </form>`;
    // Somme des montants contre bénéfice (prix − FDP) : le reste va à Yoyo, un dépassement bloque.
    const check = () => {
      const pcg = $('[name=game]').value === 'PCG';
      const price = $('[name=price]').value, ship = $('[name=ship]').value;
      const amounts = friendRows.map((a) => eurosToCents($(`[name=acc_${a.id}]`).value || 0));
      const ready = price && ship && amounts.some((c) => c);
      const { restCents, overCents } = manualRest(eurosToCents(price || 0) - eurosToCents(ship || 0), amounts);
      $('#sumInfo').innerHTML = !pcg || !ready ? '' : overCents
        ? `<span class="neg">La somme dépasse le bénéfice (prix − FDP) de ${formatEuro(overCents)}.</span>`
        : restCents ? `<span class="muted">Reste ${formatEuro(restCents)} non réparti : il ira à Yoyo.</span>` : '<span class="muted">Tout est réparti ✓</span>';
      $('#mf [type=submit]').disabled = pcg && overCents > 0;
    };
    const showPcg = () => { $('#pcg').hidden = $('[name=game]').value !== 'PCG'; check(); };
    $('[name=game]').onchange = showPcg; showPcg();
    $('#mf').oninput = check;
    $('#mf').onsubmit = (e) => {
      e.preventDefault();
      const f = new FormData(e.target);
      Object.assign(draft, {
        buyer: f.get('buyer').trim(), date: f.get('date'), game: f.get('game'), articleCount: f.get('articles') ? +f.get('articles') : null,
        priceCents: eurosToCents(f.get('price')), shippingCents: eurosToCents(f.get('ship') || 0), cmOrderNo: f.get('no').trim() || null,
      });
      draft.lines = draft.game !== 'PCG' ? [] : friendRows
        .map((a) => ({ qty: 1, name: 'Saisie manuelle', unitCents: eurosToCents(f.get('acc_' + a.id) || 0), accountId: a.id, flag: 'ok' }))
        .filter((l) => l.unitCents);
      if (draft.game === 'PCG') {
        const { restCents, overCents } = manualRest(draft.priceCents - draft.shippingCents, draft.lines.map((l) => l.unitCents));
        if (overCents) return check();
        if (restCents) draft.lines.push({ qty: 1, name: 'Reste non réparti', unitCents: restCents, accountId: 'yoyo', flag: 'default-yoyo' });
      }
      review();
    };
  }

  async function save(r) {
    $('#save').disabled = true;
    try {
      if (draft.cmOrderNo) {
        const dup = await db.findOrderByNo(draft.cmOrderNo);
        if (dup && dup.id !== draft.id) {
          view.insertAdjacentHTML('afterbegin', `<div class="alert err">Commande déjà saisie le ${fmtDate(dup.date)} (${esc(dup.buyer)}). <a href="#/historique/${dup.id}">Voir</a></div>`);
          window.scrollTo(0, 0);
          return;
        }
      }
      const twin = !draft.cmOrderNo || !draft.id ? findSimilar(state.data.orders, draft) : null;
      if (twin && !window.confirm(`Une commande de ${twin.buyer} du ${fmtDate(twin.date)} au même prix existe déjà (peut-être saisie avant l'app). L'enregistrer quand même ?`)) {
        $('#save').disabled = false;
        return;
      }
      const order = { ...draft };
      const id = await db.saveOrder({ order, lines: draft.lines.map(({ qty, name, unitCents, accountId, rateOverride, game }) => ({ qty, name, unitCents, accountId, rateOverride, game })), allocations: r.allocations });
      await reload();
      toast(draft.id ? 'Commande modifiée' : 'Commande enregistrée');
      go(`#/historique/${id}`);
    } catch (e) {
      $('#save').disabled = false;
      toast('Erreur : ' + (e.message || e), 5000);
    }
  }
}
