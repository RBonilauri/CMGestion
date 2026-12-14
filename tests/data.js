// Jeu de données écrit à la main pour les tests de soldes et métriques.
const al = (accountId, grossCents, commissionCents) => ({ accountId, grossCents, rate: 0, commissionCents, netCents: grossCents - commissionCents });
export const ORDERS = [
  { id: 'o1', date: '2026-10-05', game: 'PCG', buyer: 'Ash', shipper: 'raf', priceCents: 1300, shippingCents: 300, refundCents: 0, articleCount: 10,
    allocations: [al('vico', 600, 90), al('raf', 400, 60)] },
  { id: 'o2', date: '2026-11-02', game: 'YGO', buyer: 'Ash', shipper: 'yoyo', priceCents: 700, shippingCents: 200, refundCents: 0, articleCount: 5,
    allocations: [al('cagnotte', 500, 0)] },
  { id: 'o3', date: '2026-11-03', game: 'PCG', buyer: 'Misty', shipper: 'raf', priceCents: 2300, shippingCents: 300, refundCents: 10, articleCount: 4,
    allocations: [al('vico', 2000, 300), al('commun', -10, 0)] },
  { id: 'o4', date: '2026-11-20', game: 'MTG', buyer: 'Brock', shipper: 'yoyo', priceCents: 1200, shippingCents: 200, refundCents: 0, articleCount: 1,
    allocations: [al('vb', 1000, 150)] },
];
export const PAYMENTS = [
  { date: '2026-11-10', amountCents: 1000, kind: 'part', accountId: 'vico' },
  { date: '2026-11-11', amountCents: 300, kind: 'fdp', accountId: 'raf' },
  { date: '2026-11-12', amountCents: 500, kind: 'achat', accountId: null, label: 'RA04' },
  { date: '2026-11-13', amountCents: 50, kind: 'ajustement', accountId: 'vb' },
];
