// Conversion lignes Supabase (snake_case) ⇄ objets de l'app (camelCase, centimes).

export const fromDbAllocation = (a) => ({
  accountId: a.account_id, grossCents: a.gross_cents, rate: Number(a.rate), commissionCents: a.commission_cents, netCents: a.net_cents,
});
export const toDbAllocation = (a) => ({
  account_id: a.accountId, gross_cents: a.grossCents, rate: a.rate, commission_cents: a.commissionCents, net_cents: a.netCents,
});

export const fromDbOrder = (o) => ({
  id: o.id, cmOrderNo: o.cm_order_no, buyer: o.buyer, date: o.date, game: o.game, articleCount: o.article_count,
  priceCents: o.price_cents, shippingCents: o.shipping_cents, refundCents: o.refund_cents, shipper: o.shipper,
  remark: o.remark, syncStatus: o.sync_status, createdAt: o.created_at, allocations: (o.allocations || []).map(fromDbAllocation),
});
export const toDbOrder = (o) => ({
  id: o.id, cm_order_no: o.cmOrderNo || null, buyer: o.buyer, date: o.date, game: o.game, article_count: o.articleCount ?? null,
  price_cents: o.priceCents, shipping_cents: o.shippingCents, refund_cents: o.refundCents || 0, shipper: o.shipper, remark: o.remark || null,
});

export const fromDbLine = (l) => ({ qty: l.qty, name: l.name, unitCents: l.unit_cents, accountId: l.account_id, rateOverride: l.rate_override == null ? undefined : Number(l.rate_override), game: l.game || undefined });
export const toDbLine = (l) => ({ qty: l.qty, name: l.name, unit_cents: l.unitCents, account_id: l.accountId, rate_override: l.rateOverride ?? null, game: l.game ?? null });

export const fromDbPayment = (p) => ({
  id: p.id, date: p.date, amountCents: p.amount_cents, kind: p.kind, accountId: p.account_id, label: p.label, syncStatus: p.sync_status,
});
export const toDbPayment = (p) => ({
  id: p.id, date: p.date, amount_cents: p.amountCents, kind: p.kind, account_id: p.accountId ?? null, label: p.label ?? null,
});
