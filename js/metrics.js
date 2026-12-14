// Agrégats du tableau de bord.
const profit = (o) => o.priceCents - o.shippingCents;
const GAMES = ['PCG', 'YGO', 'MTG'];

function daysBetween(from, to) {
  return Math.round((Date.parse(to) - Date.parse(from)) / 86400000) + 1;
}

/** filter: {from?, to?, game?} dates YYYY-MM-DD inclusives */
export function metrics(orders, { from, to, game } = {}) {
  const sel = orders.filter((o) => (!from || o.date >= from) && (!to || o.date <= to) && (!game || o.game === game));
  const profitCents = sel.reduce((s, o) => s + profit(o), 0);

  const dates = sel.map((o) => o.date).sort();
  const start = from || dates[0];
  const end = to || dates[dates.length - 1];
  const perDayCents = sel.length ? Math.round(profitCents / daysBetween(start, end)) : 0;

  const months = new Map();
  for (const o of sel) {
    const m = o.date.slice(0, 7);
    if (!months.has(m)) months.set(m, { month: m, PCG: 0, YGO: 0, MTG: 0 });
    months.get(m)[o.game] += profit(o);
  }
  const byMonth = [...months.values()].sort((a, b) => a.month.localeCompare(b.month));

  const byAccount = {};
  for (const o of sel) for (const a of o.allocations) {
    byAccount[a.accountId] = (byAccount[a.accountId] || 0) + a.netCents;
    byAccount.cagnotte = (byAccount.cagnotte || 0) + a.commissionCents;
  }

  const buyers = new Map();
  for (const o of sel) {
    const b = buyers.get(o.buyer) || { buyer: o.buyer, count: 0, profitCents: 0 };
    b.count++; b.profitCents += profit(o);
    buyers.set(o.buyer, b);
  }
  const topBuyers = [...buyers.values()].sort((a, b) => b.count - a.count || b.profitCents - a.profitCents).slice(0, 5);

  const bestOrder = sel.reduce((best, o) => (!best || profit(o) > profit(best) ? o : best), null);

  const avgCardCents = {};
  for (const g of GAMES) {
    const os = sel.filter((o) => o.game === g);
    const cards = os.reduce((s, o) => s + (o.articleCount || 0), 0);
    if (cards) avgCardCents[g] = Math.round(os.reduce((s, o) => s + profit(o), 0) / cards);
  }

  return { profitCents, orderCount: sel.length, perDayCents, byMonth, byAccount, topBuyers, bestOrder, avgCardCents };
}
