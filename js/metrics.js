// Agrégats du tableau de bord.
const profit = (o) => o.priceCents - o.shippingCents;
const GAMES = ['PCG', 'YGO', 'MTG'];

function daysBetween(from, to) {
  return Math.round((Date.parse(to) - Date.parse(from)) / 86400000) + 1;
}

/** filter: {from?, to?, game?} dates YYYY-MM-DD inclusives */
export function metrics(orders, { from, to, game } = {}, { buyersBy = 'count' } = {}) {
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
  const topBuyers = [...buyers.values()]
    .sort((a, b) => (buyersBy === 'total' ? b.profitCents - a.profitCents || b.count - a.count : b.count - a.count || b.profitCents - a.profitCents))
    .slice(0, 5);

  const byGame = { PCG: 0, YGO: 0, MTG: 0 };
  for (const o of sel) byGame[o.game] += profit(o);
  // Parts brutes des cartes PCG par compte (hors cagnotte et VB, propriétaire Magic).
  const pcgByAccount = {};
  for (const o of sel) if (o.game === 'PCG') for (const a of o.allocations) {
    if (a.accountId === 'cagnotte' || a.accountId === 'vb' || a.grossCents <= 0) continue;
    pcgByAccount[a.accountId] = (pcgByAccount[a.accountId] || 0) + a.grossCents;
  }
  const byShipper = { raf: 0, yoyo: 0 };
  for (const o of sel) if (o.shipper in byShipper) byShipper[o.shipper]++;

  const bestOrder = sel.reduce((best, o) => (!best || profit(o) > profit(best) ? o : best), null);

  const avgCardCents = {};
  for (const g of GAMES) {
    const os = sel.filter((o) => o.game === g);
    const cards = os.reduce((s, o) => s + (o.articleCount || 0), 0);
    if (cards) avgCardCents[g] = Math.round(os.reduce((s, o) => s + profit(o), 0) / cards);
  }

  // Cartes vendues (nombre d'articles) ; les commandes sans nombre connu ne comptent pas dans la moyenne.
  const counted = sel.filter((o) => o.articleCount);
  const cards = { total: 0, byGame: { PCG: 0, YGO: 0, MTG: 0 }, perOrder: 0 };
  for (const o of counted) { cards.total += o.articleCount; cards.byGame[o.game] += o.articleCount; }
  cards.perOrder = counted.length ? Math.round((cards.total / counted.length) * 10) / 10 : 0;

  return { cards, profitCents, orderCount: sel.length, perDayCents, byMonth, byAccount, topBuyers, bestOrder, avgCardCents, byShipper, byGame, pcgByAccount };
}

// Dates civiles en UTC pour éviter les décalages d'heure d'été.
const toDate = (iso) => new Date(`${iso}T00:00:00Z`);
const toIso = (d) => d.toISOString().slice(0, 10);
const addDays = (iso, n) => { const d = toDate(iso); d.setUTCDate(d.getUTCDate() + n); return toIso(d); };
const monday = (iso) => { const d = toDate(iso); return addDays(iso, -((d.getUTCDay() + 6) % 7)); };

/** Bénéfice par jour, semaine (clé = lundi) ou mois (clé = AAAA-MM), cases vides comprises. */
export function series(orders, { from, to, game } = {}, unit = 'month') {
  const sel = orders.filter((o) => (!from || o.date >= from) && (!to || o.date <= to) && (!game || o.game === game));
  const dates = sel.map((o) => o.date).sort();
  const start = from || dates[0];
  const end = to || dates[dates.length - 1];
  if (!start || !end) return [];
  const keyOf = (iso) => (unit === 'day' ? iso : unit === 'week' ? monday(iso) : iso.slice(0, 7));
  const next = (k) => (unit === 'day' ? addDays(k, 1) : unit === 'week' ? addDays(k, 7) : addDays(`${k}-01`, 32).slice(0, 7));
  const buckets = new Map();
  for (let k = keyOf(start), last = keyOf(end); k <= last; k = next(k)) buckets.set(k, { key: k, PCG: 0, YGO: 0, MTG: 0 });
  for (const o of sel) {
    const b = buckets.get(keyOf(o.date));
    if (b) b[o.game] += profit(o);
  }
  return [...buckets.values()];
}
