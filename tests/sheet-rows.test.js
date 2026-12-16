import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ventesRow, virementsRow, VENTES_COLUMNS } from '../js/sheet-rows.js';
import { allocate } from '../js/allocate.js';
import { parseOrder } from '../js/parse-order.js';
import { resolveOwner, DEFAULT_CODE_MAP, ACCOUNTS } from '../js/accounts.js';
import { fixture } from './helpers.js';

const col = (c) => c.charCodeAt(0) - 65;
const NAMES = Object.fromEntries(ACCOUNTS.map((a) => [a.id, a.name]));

function fixtureOrder() {
  const p = parseOrder(fixture('order-pcg.txt'));
  const order = { buyer: p.buyer, date: p.paidAt, game: 'PCG', articleCount: p.articleCount, priceCents: p.totalCents,
    shippingCents: p.shippingCents, refundCents: p.refundCents, shipper: 'raf', remark: null };
  const { allocations } = allocate({ game: 'PCG', date: p.paidAt, profitCents: p.totalCents - p.shippingCents, refundCents: p.refundCents,
    lines: p.lines.map((l) => ({ qty: l.qty, unitCents: l.unitCents, accountId: resolveOwner(l.comment, DEFAULT_CODE_MAP).accountId })) }, []);
  return { order, allocations };
}

test('commande PCG réelle → colonnes A–U du Sheets', () => {
  const { order, allocations } = fixtureOrder();
  const r = ventesRow(order, allocations);
  assert.equal(r.length, 21);
  assert.deepEqual(r.slice(0, 6), ['Taarak69', '2026-11-04', 'PCG', 108, 9.32, 5.74]);
  assert.equal(r[col('G')], '=E{r}-F{r}');
  assert.equal(r[col('H')], '=(C{r}="YGO")*G{r}');
  assert.equal(r[col('I')], '=(C{r}="MTG")*G{r}');
  assert.deepEqual(
    { J: r[col('J')], K: r[col('K')], L: r[col('L')], M: r[col('M')], N: r[col('N')], O: r[col('O')], P: r[col('P')], Q: r[col('Q')], R: r[col('R')] },
    { J: 0, K: 0.31, L: 0.05, M: 0.3, N: 0.02, O: 0, P: 1.82, Q: 0.15, R: 0.91 },
  );
  assert.equal(r[col('S')], '=(C{r}="PCG")*(G{r}-J{r}-K{r}-L{r}-M{r}-N{r}-O{r}-P{r}-Q{r}-R{r})');
  assert.equal(r[col('T')], 'R');
  assert.match(r[col('U')], /Remboursement 0,03/);
});

test('reste pour Yoyo = 0,02 € (G − Σ J:R)', () => {
  const { order, allocations } = fixtureOrder();
  const r = ventesRow(order, allocations);
  const parts = ['J','K','L','M','N','O','P','Q','R'].reduce((s, c) => s + Math.round(r[col(c)] * 100), 0);
  assert.equal(932 - 574 - parts, 2);
});

test('YGO : parts à 0, livreur Y', () => {
  const r = ventesRow({ buyer: 'x', date: '2026-12-08', game: 'YGO', articleCount: 2, priceCents: 186, shippingCents: 182, refundCents: 0, shipper: 'yoyo' },
    [{ accountId: 'cagnotte', grossCents: 4, rate: 0, commissionCents: 0, netCents: 4 }]);
  assert.equal(r[col('C')], 'YGO');
  for (const c of 'JKLMNOPQR') assert.equal(r[col(c)], 0);
  assert.equal(r[col('T')], 'Y');
  assert.equal(r[col('U')], '');
});

test('en-têtes attendus', () => {
  assert.equal(VENTES_COLUMNS.J, 'lolo');
  assert.equal(VENTES_COLUMNS.L, 'commun');
  assert.equal(VENTES_COLUMNS.R, 'raf');
});

test('versements → Virements L–N', () => {
  assert.deepEqual(virementsRow({ date: '2026-08-30', amountCents: 10000, kind: 'part', accountId: 'yoyo' }, NAMES), ['2026-08-30', 100, 'PCG - Yoyo']);
  assert.deepEqual(virementsRow({ date: '2026-08-30', amountCents: 10000, kind: 'fdp', accountId: 'raf' }, NAMES), ['2026-08-30', 100, 'FDP - Raf']);
  assert.deepEqual(virementsRow({ date: '2025-03-30', amountCents: 14400, kind: 'achat', accountId: null, label: 'RA04' }, NAMES), ['2025-03-30', 144, 'RA04']);
  assert.deepEqual(virementsRow({ date: '2025-03-30', amountCents: 500, kind: 'part', accountId: 'vico', label: 'PCG - Vico ' }, NAMES), ['2025-03-30', 5, 'PCG - Vico ']);
});

test('commande mixte → H = cartes YGO, parts J–R = cartes PCG seulement, S hors YGO', () => {
  const order = { buyer: 'glutohandz', date: '2026-04-24', game: 'PCG', articleCount: 108, priceCents: 928, shippingCents: 624, refundCents: 0, shipper: 'yoyo' };
  const lines = [
    { qty: 1, unitCents: 52, accountId: 'vico', game: 'PCG' },
    { qty: 1, unitCents: 104, accountId: 'rv', game: 'PCG' },
    { qty: 1, unitCents: 20, accountId: 'yoyo', game: 'PCG' },
    { qty: 1, unitCents: 100, accountId: 'cagnotte', game: 'YGO' },
    { qty: 1, unitCents: 28, accountId: 'raf', game: 'YGO' },
  ];
  const r = ventesRow(order, [], lines);
  assert.equal(r[col('H')], 1.28);
  assert.equal(r[col('I')], 0);
  assert.equal(r[col('K')], 0.52);
  assert.equal(r[col('P')], 1.04);
  assert.equal(r[col('R')], 0);
  assert.equal(r[col('S')], '=(C{r}="PCG")*(G{r}-H{r}-I{r}-J{r}-K{r}-L{r}-M{r}-N{r}-O{r}-P{r}-Q{r}-R{r})');
  assert.match(r[col('U')], /mixte/);
});

test('formules sans fonction ni séparateur (Sheets en français : SI, SOMME)', () => {
  const o = { buyer: 'B', date: '2026-12-16', game: 'YGO', articleCount: 1, priceCents: 247, shippingCents: 182, shipper: 'raf' };
  const rows = [ventesRow(o, []), ventesRow({ ...o, game: 'PCG' }, [], [{ qty: 1, unitCents: 100, game: 'PCG', accountId: 'raf' }, { qty: 1, unitCents: 50, game: 'YGO' }])];
  for (const r of rows) for (const v of r) if (typeof v === 'string' && v.startsWith('=')) assert.ok(!/[,;]/.test(v) && !/[A-Z]{2,}\(/.test(v), v);
});
