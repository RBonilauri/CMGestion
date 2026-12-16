import { test } from 'node:test';
import assert from 'node:assert/strict';
import { allocate, rateAt } from '../js/allocate.js';
import { parseOrder } from '../js/parse-order.js';
import { resolveOwner, DEFAULT_CODE_MAP } from '../js/accounts.js';
import { fixture } from './helpers.js';

const D = '2024-12-01';
const RATES = Object.entries({ vico: 0.15, rv: 0.15, coco: 0.2, ju: 0.15, orel: 0.15, raf: 0.15, yoyo: 0.15, vb: 0.15 })
  .map(([accountId, rate]) => ({ accountId, rate, effectiveFrom: D }));
const byId = (r) => Object.fromEntries(r.allocations.map((a) => [a.accountId, a]));

function fixtureInput() {
  const o = parseOrder(fixture('order-pcg.txt'));
  return {
    game: 'PCG', date: o.paidAt, profitCents: o.totalCents - o.shippingCents, refundCents: o.refundCents,
    lines: o.lines.map((l) => ({ qty: l.qty, unitCents: l.unitCents, accountId: resolveOwner(l.comment, DEFAULT_CODE_MAP).accountId })),
  };
}

test('rateAt prend le dernier taux en vigueur', () => {
  const rates = [{ accountId: 'coco', rate: 0.2, effectiveFrom: '2025-01-01' }, { accountId: 'coco', rate: 0.15, effectiveFrom: '2026-06-01' }];
  assert.equal(rateAt(rates, 'coco', '2026-05-31'), 0.2);
  assert.equal(rateAt(rates, 'coco', '2026-06-01'), 0.15);
  assert.equal(rateAt(rates, 'coco', '2024-01-01'), 0);
  assert.equal(rateAt(rates, 'lolo', '2026-06-01'), 0);
});

test('commande PCG réelle : bruts par détenteur', () => {
  const r = allocate(fixtureInput(), RATES);
  assert.deepEqual(r.errors, []);
  const a = byId(r);
  assert.deepEqual(
    Object.fromEntries(Object.entries(a).map(([k, v]) => [k, v.grossCents])),
    { rv: 182, raf: 91, vico: 31, coco: 30, ju: 15, commun: 2, orel: 2, yoyo: 2 },
  );
});

test('commande PCG réelle : commissions, remboursement, total au centime', () => {
  const r = allocate(fixtureInput(), RATES);
  const a = byId(r);
  assert.equal(a.rv.commissionCents, 27); assert.equal(a.rv.netCents, 155);
  assert.equal(a.raf.commissionCents, 14);
  assert.equal(a.commun.netCents, 2); // 5 c de cartes − 3 c remboursés
  assert.equal(r.cagnotteCents, 54);
  const net = r.allocations.reduce((s, x) => s + x.netCents, 0);
  assert.equal(net + r.cagnotteCents, 358 - 3);
});

test('arrondi : 3 × 5 c chez Vico à 15 %', () => {
  const r = allocate({ game: 'PCG', date: D, profitCents: 15, refundCents: 0, lines: [{ qty: 3, unitCents: 5, accountId: 'vico' }] }, RATES);
  assert.equal(byId(r).vico.commissionCents, 2);
  assert.equal(byId(r).vico.netCents, 13);
});

test('surcharge de taux sur une carte', () => {
  const r = allocate({ game: 'PCG', date: D, profitCents: 5100, refundCents: 0, lines: [
    { qty: 1, unitCents: 5000, accountId: 'raf', rateOverride: 0.5 },
    { qty: 1, unitCents: 100, accountId: 'raf' },
  ] }, RATES);
  assert.equal(byId(r).raf.commissionCents, 2500 + 15);
  assert.equal(byId(r).raf.netCents, 5100 - 2515);
});

test('surcharge de taux sur un compte pour la commande', () => {
  const r = allocate({ game: 'PCG', date: D, profitCents: 100, refundCents: 0, rateOverrides: { coco: 0.1 },
    lines: [{ qty: 1, unitCents: 100, accountId: 'coco' }] }, RATES);
  assert.equal(byId(r).coco.rate, 0.1);
  assert.equal(byId(r).coco.commissionCents, 10);
});

test('YGO : tout le bénéfice à la cagnotte', () => {
  const r = allocate({ game: 'YGO', date: D, profitCents: 1000, refundCents: 0, lines: [] }, RATES);
  assert.deepEqual(r.allocations, [{ accountId: 'cagnotte', grossCents: 1000, rate: 0, commissionCents: 0, netCents: 1000 }]);
  assert.equal(r.cagnotteCents, 0);
});

test('MTG : propriétaire VB par défaut, commission à la cagnotte', () => {
  const r = allocate({ game: 'MTG', date: D, profitCents: 2000, refundCents: 0, lines: [] }, RATES);
  assert.equal(byId(r).vb.netCents, 1700);
  assert.equal(r.cagnotteCents, 300);
  const r2 = allocate({ game: 'MTG', date: D, profitCents: 2000, refundCents: 0, lines: [], mtgOwner: 'lolo' }, RATES);
  assert.equal(byId(r2).lolo.netCents, 2000);
});

test('carte à attribuer bloque', () => {
  const r = allocate({ game: 'PCG', date: D, profitCents: 10, refundCents: 0, lines: [{ qty: 1, unitCents: 10, accountId: null }] }, RATES);
  assert.match(r.errors.join(' '), /attribuer/);
});

test('écart entre lignes et bénéfice bloque, montant affiché', () => {
  const r = allocate({ ...fixtureInput(), profitCents: 400 }, RATES);
  assert.match(r.errors.join(' '), /0,42/);
});

test('YGO : carte perso de Raf taxée 20 %, le reste à la cagnotte', () => {
  const r = allocate({ game: 'YGO', date: D, profitCents: 2000, refundCents: 0, lines: [
    { qty: 1, unitCents: 1500, accountId: 'raf', rateOverride: 0.2 },
    { qty: 1, unitCents: 500, accountId: 'cagnotte' },
  ] }, RATES);
  assert.deepEqual(r.errors, []);
  assert.equal(byId(r).raf.grossCents, 1500);
  assert.equal(byId(r).raf.netCents, 1200);
  assert.equal(byId(r).cagnotte.netCents, 500);
  assert.equal(r.cagnotteCents, 300);
});

test('YGO sans carte perso : inchangé, tout à la cagnotte', () => {
  const r = allocate({ game: 'YGO', date: D, profitCents: 2000, refundCents: 0, lines: [
    { qty: 1, unitCents: 2000, accountId: 'cagnotte' },
  ] }, RATES);
  assert.deepEqual(r.allocations, [{ accountId: 'cagnotte', grossCents: 2000, rate: 0, commissionCents: 0, netCents: 2000 }]);
});

const REFERRALS = [
  { fromAccount: 'coco', toAccount: 'vico', rate: 0.05, source: 'commission', effectiveFrom: D },
  { fromAccount: 'macron', toAccount: 'vico', rate: 0.05, source: 'commission', effectiveFrom: D },
  { fromAccount: 'rv', toAccount: 'yoyo', rate: 0.05, source: 'net', effectiveFrom: D },
];

test('parrainage sur la commission : Coco paie 20 %, 15 % cagnotte, 5 % Vico', () => {
  const r = allocate({ game: 'PCG', date: D, profitCents: 1000, refundCents: 0, lines: [{ qty: 1, unitCents: 1000, accountId: 'coco' }] }, RATES, REFERRALS);
  assert.equal(byId(r).coco.netCents, 800);
  assert.equal(byId(r).vico.netCents, 50);
  assert.equal(byId(r).vico.grossCents, 0);
  assert.equal(byId(r).cagnotte.netCents, -50);
  assert.equal(r.cagnotteCents, 150);
  const net = r.allocations.reduce((s, a) => s + a.netCents + a.commissionCents, 0);
  assert.equal(net, 1000);
});

test('parrainage sur le net : RV garde 95 %, Yoyo touche 5 %', () => {
  const r = allocate({ game: 'PCG', date: D, profitCents: 1000, refundCents: 0, lines: [
    { qty: 1, unitCents: 1000, accountId: 'rv' }] }, RATES.filter((x) => x.accountId !== 'rv'), REFERRALS);
  assert.equal(byId(r).rv.grossCents, 1000);
  assert.equal(byId(r).rv.netCents, 950);
  assert.equal(byId(r).yoyo.netCents, 50);
  assert.equal(r.cagnotteCents, 0);
});

test('parrainage cumulé avec une part propre du bénéficiaire', () => {
  const r = allocate({ game: 'PCG', date: D, profitCents: 1100, refundCents: 0, lines: [
    { qty: 1, unitCents: 1000, accountId: 'coco' }, { qty: 1, unitCents: 100, accountId: 'vico' }] }, RATES, REFERRALS);
  assert.equal(byId(r).vico.grossCents, 100);
  assert.equal(byId(r).vico.netCents, 85 + 50);
});

test('parrainage pas encore en vigueur → ignoré', () => {
  const r = allocate({ game: 'PCG', date: '2024-01-01', profitCents: 1000, refundCents: 0, lines: [{ qty: 1, unitCents: 1000, accountId: 'rv' }] }, [], REFERRALS);
  assert.equal(byId(r).rv.netCents, 1000);
  assert.equal(byId(r).yoyo, undefined);
});

test('commande mixte : cartes PCG aux détenteurs, cartes YGO à la cagnotte', () => {
  const r = allocate({ game: 'PCG', date: D, profitCents: 304, refundCents: 0, lines: [
    { qty: 1, unitCents: 176, accountId: 'raf', game: 'PCG' },
    { qty: 1, unitCents: 128, accountId: 'cagnotte', game: 'YGO' },
  ] }, RATES);
  assert.deepEqual(r.errors, []);
  assert.equal(byId(r).raf.commissionCents, 26);
  assert.equal(byId(r).cagnotte.netCents, 128);
  assert.equal(r.allocations.reduce((s, a) => s + a.netCents + a.commissionCents, 0), 304);
});

test('commande mixte : carte YGO perso de Yoyo avec sa taxe', () => {
  const r = allocate({ game: 'PCG', date: D, profitCents: 1100, refundCents: 0, lines: [
    { qty: 1, unitCents: 100, accountId: 'coco', game: 'PCG' },
    { qty: 1, unitCents: 1000, accountId: 'yoyo', rateOverride: 0.25, game: 'YGO' },
  ] }, RATES);
  assert.equal(byId(r).yoyo.netCents, 750);
  assert.equal(r.cagnotteCents, 20 + 250);
});

test('saisie manuelle : reste à répartir et dépassement', async () => {
  const { manualRest } = await import('../js/allocate.js');
  assert.deepEqual(manualRest(1000, [300, 200]), { restCents: 500, overCents: 0 });
  assert.deepEqual(manualRest(1000, [600, 600]), { restCents: 0, overCents: 200 });
  assert.deepEqual(manualRest(1000, [1000]), { restCents: 0, overCents: 0 });
});
