// Doublon probable sans n° de commande (historique importé) : même acheteur, même date, même prix.
const norm = (s) => String(s || '').trim().toLowerCase();

export function findSimilar(orders, draft) {
  return orders.find((o) => o.id !== draft.id && norm(o.buyer) === norm(draft.buyer)
    && o.date === draft.date && o.priceCents === draft.priceCents) || null;
}
