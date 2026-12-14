import { test } from 'node:test';
import assert from 'node:assert/strict';
import { metrics } from '../js/metrics.js';
import { ORDERS } from './data.js';

test('novembre', () => {
  const m = metrics(ORDERS, { from: '2026-11-01', to: '2026-11-30' });
  assert.equal(m.orderCount, 3);
  assert.equal(m.profitCents, 500 + 2000 + 1000);
  assert.equal(m.perDayCents, Math.round(3500 / 30));
  assert.equal(m.bestOrder.id, 'o3');
});
test('par mois et par jeu', () => {
  const m = metrics(ORDERS, {});
  assert.deepEqual(m.byMonth, [
    { month: '2026-10', PCG: 1000, YGO: 0, MTG: 0 },
    { month: '2026-11', PCG: 2000, YGO: 500, MTG: 1000 },
  ]);
});
test('top acheteurs', () => {
  const m = metrics(ORDERS, {});
  assert.deepEqual(m.topBuyers[0], { buyer: 'Ash', count: 2, profitCents: 1500 });
});
test('répartition par compte (nets + commissions dans la cagnotte)', () => {
  const m = metrics(ORDERS, {});
  assert.equal(m.byAccount.vico, 2210);
  assert.equal(m.byAccount.cagnotte, 500 + 600);
});
test('filtre par jeu et prix moyen par carte', () => {
  const m = metrics(ORDERS, { game: 'PCG' });
  assert.equal(m.orderCount, 2);
  assert.equal(m.avgCardCents.PCG, Math.round(3000 / 14));
});
test('période vide', () => {
  const m = metrics(ORDERS, { from: '2020-01-01', to: '2020-01-31' });
  assert.equal(m.orderCount, 0);
  assert.equal(m.bestOrder, null);
  assert.equal(m.perDayCents, 0);
});
