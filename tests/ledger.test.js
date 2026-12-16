import { test } from 'node:test';
import assert from 'node:assert/strict';
import { balances } from '../js/ledger.js';
import { ORDERS, PAYMENTS } from './data.js';

const b = balances(ORDERS, PAYMENTS);

test('dû par compte = net − versé + ajustement', () => {
  assert.deepEqual(b.accounts.vico, { grossCents: 2600, commissionCents: 390, netCents: 2210, paidCents: 1000, dueCents: 1210 });
  assert.equal(b.accounts.vb.dueCents, 850 + 50);
  assert.equal(b.accounts.commun.dueCents, -10);
});
test('FDP dus au livreur', () => {
  assert.deepEqual(b.shippingDue, { raf: 600 - 300, yoyo: 400 });
});
test('cagnotte = commissions + bénéfice YGO − achats (réinvestissements), moitié chacun', () => {
  assert.deepEqual(b.cagnotte, { totalCents: 90 + 60 + 300 + 150 + 500 - 500, halfCents: 300 });
});
test('solde Cardmarket théorique', () => {
  assert.equal(b.theoreticalCmCents, 5500 - 10 - 1000 - 300 - 500);
});
test('détail ligne par ligne d\'un solde', () => {
  assert.deepEqual(b.detail.vico.map((d) => d.cents), [510, 1700, -1000]);
});
test('sans données', () => {
  const e = balances([], []);
  assert.deepEqual(e.shippingDue, { raf: 0, yoyo: 0 });
  assert.equal(e.cagnotte.totalCents, 0);
});

test('un versement depuis la cagnotte la diminue', () => {
  const b2 = balances(ORDERS, [...PAYMENTS, { date: '2026-11-30', amountCents: 100, kind: 'part', accountId: 'cagnotte', label: 'YGO - Raf' }]);
  assert.equal(b2.cagnotte.totalCents, 1100 - 500 - 100);
});

test('plusieurs ajustements sur un compte sans commande sont tous comptés', () => {
  const b3 = balances([], [
    { date: '2026-12-01', amountCents: 500, kind: 'ajustement', accountId: 'rv' },
    { date: '2026-12-02', amountCents: 300, kind: 'ajustement', accountId: 'rv' },
  ]);
  assert.equal(b3.accounts.rv.dueCents, 800);
});

test('un ajustement sur la cagnotte la modifie', () => {
  const b4 = balances(ORDERS, [...PAYMENTS, { date: '2026-11-30', amountCents: -1200, kind: 'ajustement', accountId: 'cagnotte' }]);
  assert.equal(b4.cagnotte.totalCents, 1100 - 500 - 1200);
});

test('total à sortir = restes dus positifs (hors cagnotte) + FDP', async () => {
  const { toWithdraw } = await import('../js/ledger.js');
  const b = { accounts: { raf: { dueCents: 1000 }, coco: { dueCents: 500 }, lolo: { dueCents: -200 }, cagnotte: { dueCents: 9999 } }, shippingDue: { raf: 300, yoyo: 100 } };
  assert.deepEqual(toWithdraw(b), { dueCents: 1500, shippingCents: 400, totalCents: 1900 });
});

test('total à sortir : RY (pot commun) ne compte pas, comme la cagnotte', async () => {
  const { toWithdraw } = await import('../js/ledger.js');
  const b = { accounts: { raf: { dueCents: 1000 }, commun: { dueCents: 500 } }, shippingDue: { raf: 0, yoyo: 0 } };
  assert.equal(toWithdraw(b).dueCents, 1000);
});
