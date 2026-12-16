// Construction des lignes copiées dans le Google Sheets (format des onglets existants).
// {r} est remplacé par le numéro de ligne côté Apps Script.
// Formules sans aucune fonction : le Sheets est en français et refuse IF / SUM écrits par setValues
// (#ERROR!). (condition)*valeur et des soustractions simples marchent dans toutes les langues.
import { toEuros, formatEuro } from './money.js';

/** Colonnes de parts de l'onglet Ventes (montants bruts, avant commission). */
export const VENTES_COLUMNS = { J: 'lolo', K: 'vico', L: 'commun', M: 'coco', N: 'orel', O: 'macron', P: 'rv', Q: 'ju', R: 'raf' };
const SHIPPER = { raf: 'R', yoyo: 'Y' };

/** Ventes A–U pour une commande et ses allocations. */
export function ventesRow(order, allocations, lines = []) {
  const mixed = lines.some((l) => l.game && l.game !== order.game);
  if (mixed) return mixedRow(order, lines);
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
    '=(C{r}="YGO")*G{r}',
    '=(C{r}="MTG")*G{r}',
    ...Object.values(VENTES_COLUMNS).map(part),
    '=(C{r}="PCG")*(G{r}-J{r}-K{r}-L{r}-M{r}-N{r}-O{r}-P{r}-Q{r}-R{r})',
    SHIPPER[order.shipper] || '',
    remarks,
  ];
}

// Commande mixte : H = cartes YGO, I = cartes MTG, J–R = cartes PCG par détenteur, S = reste PCG (Yoyo).
function mixedRow(order, lines) {
  const byGame = { PCG: 0, YGO: 0, MTG: 0 };
  const pcg = {};
  for (const l of lines) {
    const g = l.game || order.game;
    const c = l.qty * l.unitCents;
    byGame[g] += c;
    if (g === 'PCG') pcg[l.accountId] = (pcg[l.accountId] || 0) + c;
  }
  const refund = order.refundCents || 0;
  const split = Object.entries(byGame).filter(([, c]) => c).map(([g, c]) => `${formatEuro(c)} ${g}`).join(' + ');
  const remarks = [order.remark, `Commande mixte : ${split}`, refund ? `Remboursement ${formatEuro(refund)}` : null].filter(Boolean).join(' · ');
  return [
    order.buyer, order.date, order.game, order.articleCount ?? '', toEuros(order.priceCents), toEuros(order.shippingCents),
    '=E{r}-F{r}', toEuros(byGame.YGO), toEuros(byGame.MTG),
    ...Object.values(VENTES_COLUMNS).map((id) => toEuros(pcg[id] || 0)), // valeur des cartes ; le remboursement est en remarque
    '=(C{r}="PCG")*(G{r}-H{r}-I{r}-J{r}-K{r}-L{r}-M{r}-N{r}-O{r}-P{r}-Q{r}-R{r})',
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
