// Construction des lignes copiées dans le Google Sheets (format des onglets existants).
// {r} est remplacé par le numéro de ligne côté Apps Script.
import { toEuros, formatEuro } from './money.js';

/** Colonnes de parts de l'onglet Ventes (montants bruts, avant commission). */
export const VENTES_COLUMNS = { J: 'lolo', K: 'vico', L: 'commun', M: 'coco', N: 'orel', O: 'macron', P: 'rv', Q: 'ju', R: 'raf' };
const SHIPPER = { raf: 'R', yoyo: 'Y' };

/** Ventes A–U pour une commande et ses allocations. */
export function ventesRow(order, allocations) {
  const gross = Object.fromEntries(allocations.map((a) => [a.accountId, a.grossCents]));
  const refund = order.refundCents || 0;
  const pcg = order.game === 'PCG';
  // Le remboursement est retiré du compte commun dans l'app ; dans le Sheets on garde la valeur des cartes
  // et on le note en remarque, pour que la colonne S (reste = Yoyo) reste juste.
  const part = (id) => (pcg ? toEuros((gross[id] || 0) + (id === 'commun' ? refund : 0)) : 0);
  const remarks = [order.remark, refund ? `Remboursement ${formatEuro(refund)}` : null].filter(Boolean).join(' · ');
  return [
    order.buyer,
    order.date,
    order.game,
    order.articleCount ?? '',
    toEuros(order.priceCents),
    toEuros(order.shippingCents),
    '=E{r}-F{r}',
    '=IF(C{r}="YGO", G{r}, 0)',
    '=IF(C{r}="MTG", G{r}, 0)',
    ...Object.values(VENTES_COLUMNS).map(part),
    '=IF(C{r}="PCG", G{r}-SUM(J{r}:R{r}), 0)',
    SHIPPER[order.shipper] || '',
    remarks,
  ];
}

const KIND_PREFIX = { part: 'PCG', fdp: 'FDP', ajustement: 'Ajustement' };

/** Virements L–N : date, montant, receveur. */
export function virementsRow(payment, namesById) {
  const label = payment.label || (payment.kind === 'achat' ? 'Achat' : `${KIND_PREFIX[payment.kind]} - ${namesById[payment.accountId] || payment.accountId}`);
  return [payment.date, toEuros(payment.amountCents), label];
}
