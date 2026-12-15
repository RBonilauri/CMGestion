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

import { series } from '../js/metrics.js';

test('série par jour : chaque jour de la période, même vide', () => {
  const s = series(ORDERS, { from: '2026-11-01', to: '2026-11-05' }, 'day');
  assert.deepEqual(s.map((x) => x.key), ['2026-11-01', '2026-11-02', '2026-11-03', '2026-11-04', '2026-11-05']);
  assert.deepEqual(s[1], { key: '2026-11-02', PCG: 0, YGO: 500, MTG: 0 });
  assert.equal(s[2].PCG, 2000);
});
test('série par semaine (lundi)', () => {
  const s = series(ORDERS, { from: '2026-11-01', to: '2026-11-30' }, 'week');
  assert.equal(s[0].key, '2026-10-26');
  assert.equal(s[1].key, '2026-11-02');
  assert.equal(s[1].PCG + s[1].YGO, 2500);
  assert.equal(s.find((x) => x.key === '2026-11-16').MTG, 1000);
});
test('série par mois', () => {
  const s = series(ORDERS, { from: '2026-10-01', to: '2026-11-30' }, 'month');
  assert.deepEqual(s.map((x) => x.key), ['2026-10', '2026-11']);
});
test('répartition des commandes par livreur', () => {
  assert.deepEqual(metrics(ORDERS, {}).byShipper, { raf: 2, yoyo: 2 });
  assert.deepEqual(metrics(ORDERS, { game: 'PCG' }).byShipper, { raf: 2, yoyo: 0 });
});
test('top acheteurs triés par total', () => {
  const m = metrics(ORDERS, {}, { buyersBy: 'total' });
  assert.equal(m.topBuyers[0].buyer, 'Misty');
});

test('bénéfice par jeu et parts PCG par compte (sans cagnotte ni VB)', () => {
  const m = metrics(ORDERS, {});
  assert.deepEqual(m.byGame, { PCG: 3000, YGO: 500, MTG: 1000 });
  assert.deepEqual(m.pcgByAccount, { vico: 2600, raf: 400 });
});

test('cartes vendues : total, par jeu, moyenne par commande', () => {
  const os = [
    { date: '2026-11-02', game: 'PCG', articleCount: 10, priceCents: 0, shippingCents: 0, allocations: [] },
    { date: '2026-11-03', game: 'YGO', articleCount: 3, priceCents: 0, shippingCents: 0, allocations: [] },
    { date: '2026-11-04', game: 'PCG', articleCount: null, priceCents: 0, shippingCents: 0, allocations: [] },
  ];
  assert.deepEqual(metrics(os).cards, { total: 13, byGame: { PCG: 10, YGO: 3, MTG: 0 }, perOrder: 6.5 });
});
