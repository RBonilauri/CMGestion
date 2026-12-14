import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseOrder } from '../js/parse-order.js';
import { parseEuro, formatEuro } from '../js/money.js';
import { fixture } from './helpers.js';

test('parseEuro / formatEuro', () => {
  assert.equal(parseEuro('3,58 €'), 358);
  assert.equal(parseEuro('Total9,32 €'), 932);
  assert.equal(parseEuro('1 234,50 €'), 123450);
  assert.equal(formatEuro(358).replace(/\s/g, ' '), '3,58 €');
  assert.equal(formatEuro(-3).replace(/\s/g, ' '), '-0,03 €');
});

test('commande PCG réelle', () => {
  const o = parseOrder(fixture('order-pcg.txt'));
  assert.equal(o.error, undefined);
  assert.equal(o.orderNo, '1311390072');
  assert.equal(o.buyer, 'Taarak69');
  assert.equal(o.paidAt, '2026-11-04');
  assert.equal(o.game, 'PCG');
  assert.equal(o.articleCount, 108);
  assert.equal(o.itemsCents, 358);
  assert.equal(o.shippingCents, 574);
  assert.equal(o.totalCents, 932);
  assert.equal(o.refundCents, 3);
  assert.equal(o.lines.reduce((s, l) => s + l.qty, 0), 108);
  assert.equal(o.lines.reduce((s, l) => s + l.qty * l.unitCents, 0), 358);
  assert.equal(o.lines.find((l) => l.name.startsWith('Bill')).comment, 'rv');
  assert.equal(o.lines.find((l) => l.name.startsWith('Smoochum')).comment, null);
  assert.equal(o.lines.find((l) => l.name.startsWith('Raikou')).comment, 'v COSMOS');
  assert.equal(o.lines.find((l) => l.name.startsWith('Mucuscule')).qty, 2);
  assert.equal(o.lines.find((l) => l.name.startsWith('Ponyta')).comment, 'co');
});

test('texte non reconnu', () => {
  assert.ok(parseOrder('bonjour').error);
  assert.ok(parseOrder('Vente #123\nfoo').error);
  assert.ok(parseOrder('').error);
});

test('jeu détecté par en-tête, inconnu → null', () => {
  const base = fixture('order-pcg.txt');
  assert.equal(parseOrder(base.replace('Pokémon Cartes (108)', 'Yu-Gi-Oh! Cartes (108)')).game, 'YGO');
  assert.equal(parseOrder(base.replace('Pokémon Cartes (108)', 'Magic Cartes (108)')).game, 'MTG');
  assert.equal(parseOrder(base.replace('Pokémon Cartes (108)', 'Autre (108)')).game, null);
});

test('collage depuis le texte de page (lignes avec retours Windows)', () => {
  const o = parseOrder(fixture('order-pcg.txt').replace(/\n/g, '\r\n'));
  assert.equal(o.itemsCents, 358);
  assert.equal(o.lines.length > 0, true);
});

test('commande mixte : chaque carte porte le jeu de sa section', () => {
  const txt = fixture('order-pcg.txt').replace(/^.*1x\tRaikou/m, (m) => `Yu-Gi-Oh! Cartes (4)\n\t\t\tNom\tInfo.\tPrix\n${m}`);
  const o = parseOrder(txt);
  assert.equal(o.game, 'PCG');
  assert.deepEqual(o.games, ['PCG', 'YGO']);
  assert.equal(o.lines.find((l) => l.name.startsWith('Bill')).game, 'PCG');
  assert.equal(o.lines.find((l) => l.name.startsWith('Raikou')).game, 'YGO');
  assert.equal(o.lines.filter((l) => l.game === 'YGO').length, 4);
  assert.equal(o.lines.reduce((s, l) => s + l.qty * l.unitCents, 0), 358);
});
