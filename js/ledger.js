// Soldes : ce que l'on doit à chaque compte, FDP dus, cagnotte, solde Cardmarket théorique.

const empty = () => ({ grossCents: 0, commissionCents: 0, netCents: 0, paidCents: 0, dueCents: 0 });

/**
 * orders: [{id,date,shipper,priceCents,shippingCents,refundCents,allocations:[{accountId,grossCents,commissionCents,netCents}]}]
 * payments: [{id?,date,amountCents,kind:'part'|'fdp'|'achat'|'ajustement',accountId,label?}]
 */
export function balances(orders, payments) {
  const accounts = {};
  const detail = {};
  const get = (id) => (accounts[id] ||= empty());
  const note = (id, d) => (detail[id] ||= []).push(d);
  const shippingDue = { raf: 0, yoyo: 0 };
  let commissions = 0;
  let cm = 0;

  for (const o of [...orders].sort((a, b) => a.date.localeCompare(b.date))) {
    cm += o.priceCents - (o.refundCents || 0);
    if (o.shipper in shippingDue) shippingDue[o.shipper] += o.shippingCents;
    for (const a of o.allocations) {
      const x = get(a.accountId);
      x.grossCents += a.grossCents;
      x.commissionCents += a.commissionCents;
      x.netCents += a.netCents;
      commissions += a.commissionCents;
      note(a.accountId, { date: o.date, orderId: o.id, cents: a.netCents });
    }
  }
  for (const p of [...payments].sort((a, b) => a.date.localeCompare(b.date))) {
    if (p.kind === 'part') { get(p.accountId).paidCents += p.amountCents; note(p.accountId, { date: p.date, paymentId: p.id, cents: -p.amountCents }); }
    if (p.kind === 'ajustement') note(p.accountId, { date: p.date, paymentId: p.id, cents: p.amountCents });
    if (p.kind === 'fdp' && p.accountId in shippingDue) shippingDue[p.accountId] -= p.amountCents;
    if (p.kind !== 'ajustement') cm -= p.amountCents;
  }
  // Ajustements : un seul passage, y compris pour un compte sans commande ni versement.
  const adj = {};
  for (const p of payments) if (p.kind === 'ajustement') adj[p.accountId] = (adj[p.accountId] || 0) + p.amountCents;
  for (const id of Object.keys(adj)) get(id);
  for (const [id, x] of Object.entries(accounts)) x.dueCents = x.netCents - x.paidCents + (adj[id] || 0);

  // Les achats (réinvestissements) sont payés avec l'argent commun : ils diminuent la cagnotte.
  const purchases = payments.filter((p) => p.kind === 'achat').reduce((t, p) => t + p.amountCents, 0);
  const cagnotteTotal = commissions + (accounts.cagnotte?.netCents || 0) - (accounts.cagnotte?.paidCents || 0) + (adj.cagnotte || 0) - purchases;
  return {
    accounts,
    detail,
    shippingDue,
    cagnotte: { totalCents: cagnotteTotal, halfCents: Math.round(cagnotteTotal / 2) },
    theoreticalCmCents: cm,
  };
}

// Pots communs : restent sur Cardmarket, jamais « à sortir » ni listés dans les restes dus.
export const POTS = ['cagnotte', 'commun'];

/** Ce qu'il faut sortir de Cardmarket : restes dus positifs (hors pots communs) + FDP. */
export function toWithdraw(b) {
  const dueCents = Object.entries(b.accounts).filter(([id, x]) => !POTS.includes(id) && x.dueCents > 0).reduce((t, [, x]) => t + x.dueCents, 0);
  const shippingCents = Object.values(b.shippingDue).reduce((t, c) => t + Math.max(0, c), 0);
  return { dueCents, shippingCents, totalCents: dueCents + shippingCents };
}
