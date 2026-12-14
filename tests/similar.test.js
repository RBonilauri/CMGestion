import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findSimilar } from '../js/similar.js';

const orders = [
  { id: 'a', buyer: 'Taarak69', date: '2026-11-04', priceCents: 932, cmOrderNo: null },
  { id: 'b', buyer: 'Taarak69', date: '2026-11-04', priceCents: 932, cmOrderNo: '999' },
];
test('commande importée sans n° : même acheteur, date et prix → signalée', () => {
  assert.equal(findSimilar(orders, { buyer: 'taarak69 ', date: '2026-11-04', priceCents: 932 })?.id, 'a');
});
test('commande différente → rien', () => {
  assert.equal(findSimilar(orders, { buyer: 'Taarak69', date: '2026-11-05', priceCents: 932 }), null);
});
test('ne se signale pas elle-même en modification', () => {
  assert.equal(findSimilar([orders[0]], { id: 'a', buyer: 'Taarak69', date: '2026-11-04', priceCents: 932 }), null);
});
