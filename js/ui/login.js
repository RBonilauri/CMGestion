import * as db from '../db.js';
import { $, esc } from './dom.js';

export function renderLogin(view, onDone) {
  view.innerHTML = `
    <form class="card stack" id="login" style="margin-top:40px">
      <p style="margin:0">Connecte-toi pour accéder aux ventes.</p>
      <label class="f">E-mail<input type="email" name="email" autocomplete="username" required></label>
      <label class="f">Mot de passe<input type="password" name="password" autocomplete="current-password" required></label>
      <div id="err"></div>
      <button class="btn primary big" type="submit">Se connecter</button>
    </form>`;
  $('#login').onsubmit = async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    try {
      await db.signIn(f.get('email'), f.get('password'));
      onDone();
    } catch (err) {
      $('#err').innerHTML = `<div class="alert err">${esc(err.message === 'Invalid login credentials' ? 'E-mail ou mot de passe incorrect.' : err.message)}</div>`;
    }
  };
}
