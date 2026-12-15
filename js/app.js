// Point d'entrée : connexion, état partagé, routes.
import * as db from './db.js';
import { $, $$, esc, sheet, toast } from './ui/dom.js';
import { renderLogin } from './ui/login.js';
import { renderDashboard } from './ui/dashboard.js';
import { renderNewOrder } from './ui/new-order.js';
import { renderBalances } from './ui/balances.js';
import { renderHistory } from './ui/history.js';
import { renderPayments } from './ui/payments.js';
import { renderAccounts } from './ui/accounts.js';
import { renderReconcile } from './ui/reconcile.js';

export const state = { profile: null, data: null, editor: false };

const ROUTES = [
  [/^#\/?$/, 'Tableau de bord', 'dashboard', renderDashboard],
  [/^#\/commande(?:\/(.+))?$/, 'Commande', 'new', renderNewOrder],
  [/^#\/import=/, 'Commande', 'new', renderNewOrder],
  [/^#\/soldes(?:\/(.+))?$/, 'Soldes', 'balances', renderBalances],
  [/^#\/historique(?:\/(.+))?$/, 'Historique', 'history', renderHistory],
  [/^#\/versements$/, 'Versements', null, renderPayments],
  [/^#\/comptes$/, 'Comptes et taux', null, renderAccounts],
  [/^#\/raccord$/, 'Raccord historique', null, renderReconcile],
];

export async function reload() {
  state.data = await db.loadAll();
}

export function go(hash) {
  if (location.hash === hash) route(); else location.hash = hash;
}

async function route() {
  const view = $('#view');
  if (!state.profile) return;
  const hash = location.hash || '#/';
  const hit = ROUTES.find(([re]) => re.test(hash)) || ROUTES[0];
  const [re, title, tab, render] = hit;
  $('#title').textContent = title;
  $$('#tabs a').forEach((a) => (a.dataset.tab === tab ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  try {
    await render(view, { state, param: hash.match(re)?.[1], hash });
  } catch (e) {
    console.error(e);
    view.innerHTML = `<div class="alert err">Erreur : ${esc(e.message || e)}</div>`;
  }
  window.scrollTo(0, 0);
}

function applyTheme() {
  let t = null;
  try { t = localStorage.getItem('cmg-theme'); } catch {}
  if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t;
  else delete document.documentElement.dataset.theme;
}

function openMenu() {
  const { panel, close } = sheet(`
    <h2 style="margin-top:0">Menu</h2>
    <ul class="list">
      <li class="tap" data-go="#/versements">Versements</li>
      <li class="tap" data-go="#/comptes">Comptes et taux</li>
      ${state.editor ? '<li class="tap" data-go="#/raccord">Raccord avec le Sheets (historique)</li>' : ''}
    </ul>
    <h2>Thème</h2>
    <div class="chips" id="theme">
      ${['auto', 'light', 'dark'].map((t) => `<button class="chip" data-t="${t}">${{ auto: 'Auto', light: 'Jour', dark: 'Nuit' }[t]}</button>`).join('')}
    </div>
    <p class="muted" style="font-size:.85rem;margin-top:18px">Connecté : ${esc(state.profile.display_name || '')} · ${state.editor ? 'éditeur' : 'lecteur'}</p>
    <button class="btn" id="logout">Se déconnecter</button>`);
  let cur = 'auto';
  try { cur = localStorage.getItem('cmg-theme') || 'auto'; } catch {}
  $$('#theme .chip', panel).forEach((b) => {
    b.setAttribute('aria-pressed', b.dataset.t === cur);
    b.onclick = () => { try { localStorage.setItem('cmg-theme', b.dataset.t); } catch {} applyTheme(); close(); };
  });
  $$('[data-go]', panel).forEach((li) => (li.onclick = () => { close(); go(li.dataset.go); }));
  $('#logout', panel).onclick = async () => { await db.signOut(); location.reload(); };
}

async function start() {
  applyTheme();
  const view = $('#view');
  if (!(await db.session())) return renderLogin(view, start);
  state.profile = await db.currentProfile();
  if (!state.profile) {
    view.innerHTML = `<div class="center"><div><p>Ce compte n'a pas encore accès à CMGestion.</p><p class="muted">Demande à Raf de t'ajouter.</p><button class="btn" id="out">Se déconnecter</button></div></div>`;
    $('#out').onclick = async () => { await db.signOut(); location.reload(); };
    return;
  }
  state.editor = state.profile.role === 'editor';
  document.body.classList.toggle('reader', !state.editor);
  if (!state.editor) {
    $$('.editor-only').forEach((el) => el.remove());
    $('#tabs .in').style.gridTemplateColumns = 'repeat(3, 1fr)';
  }
  $('#tabs').hidden = false;
  $('#btn-menu').hidden = false;
  $('#btn-menu').onclick = openMenu;
  await reload();
  window.addEventListener('hashchange', route);
  route();
}

// Service worker : toujours la dernière version publiée (voir sw.js).
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!reloaded) { reloaded = true; location.reload(); } });
}

start().catch((e) => { $('#view').innerHTML = `<div class="alert err">${esc(e.message || e)}</div>`; });

export { toast };
