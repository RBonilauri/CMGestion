import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fromDbOrder, toDbOrder, fromDbPayment, toDbPayment } from '../js/rows.js';

const db = { id: 'u1', cm_order_no: '1311390072', buyer: 'Taarak69', date: '2026-11-04', game: 'PCG', article_count: 108,
  price_cents: 932, shipping_cents: 574, refund_cents: 3, shipper: 'raf', remark: null, sync_status: 'ok',
  allocations: [{ order_id: 'u1', account_id: 'vico', gross_cents: 31, rate: '0.150', commission_cents: 5, net_cents: 26 }] };

test('commande base → app', () => {
  const o = fromDbOrder(db);
  assert.equal(o.priceCents, 932);
  assert.equal(o.cmOrderNo, '1311390072');
  assert.deepEqual(o.allocations, [{ accountId: 'vico', grossCents: 31, rate: 0.15, commissionCents: 5, netCents: 26 }]);
});
test('commande app → base (aller-retour)', () => {
  const back = toDbOrder(fromDbOrder(db));
  assert.equal(back.cm_order_no, '1311390072');
  assert.equal(back.price_cents, 932);
  assert.equal(back.id, 'u1');
  assert.equal('allocations' in back, false);
});
test('versement aller-retour', () => {
  const p = { id: 'p1', date: '2026-08-30', amount_cents: 10000, kind: 'part', account_id: 'yoyo', label: null, sync_status: 'ok' };
  assert.deepEqual(toDbPayment(fromDbPayment(p)), { id: 'p1', date: '2026-08-30', amount_cents: 10000, kind: 'part', account_id: 'yoyo', label: null });
});
