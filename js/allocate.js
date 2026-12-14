// Répartition d'une commande entre comptes, commissions vers la cagnotte.
import { formatEuro } from './money.js';

/** Taux en vigueur à `date` (YYYY-MM-DD) ; 0 si aucun. */
export function rateAt(rates, accountId, date) {
  let best = null;
  for (const r of rates) {
    if (r.accountId !== accountId || r.effectiveFrom > date) continue;
    if (!best || r.effectiveFrom > best.effectiveFrom) best = r;
  }
  return best ? Number(best.rate) : 0;
}

/**
 * @param {{game:'PCG'|'YGO'|'MTG', date:string, profitCents:number, refundCents:number,
 *          lines:Array<{qty:number, unitCents:number, accountId:string|null, rateOverride?:number}>,
 *          mtgOwner?:string, rateOverrides?:Record<string,number>}} input
 * @returns {{allocations:Array<{accountId,grossCents,rate,commissionCents,netCents}>, cagnotteCents:number, errors:string[]}}
 */
export function allocate(input, rates) {
  const { game, date, profitCents, refundCents = 0, lines = [], rateOverrides = {} } = input;
  const errors = [];
  const rateFor = (id) => (id in rateOverrides ? Number(rateOverrides[id]) : rateAt(rates, id, date));
  const acc = new Map(); // accountId → {gross, commission}
  const add = (id, gross, commission) => {
    const a = acc.get(id) || { gross: 0, commission: 0 };
    a.gross += gross; a.commission += commission;
    acc.set(id, a);
  };

  if (game === 'YGO') {
    // Cartes perso (tirées par Raf ou Yoyo) : au propriétaire moins la taxe, qui va à la cagnotte ; le reste à la cagnotte.
    let personal = 0;
    for (const l of lines) {
      if (!l.accountId || l.accountId === 'cagnotte') continue;
      const cents = l.qty * l.unitCents;
      const rate = l.rateOverride != null ? l.rateOverride : rateFor(l.accountId);
      add(l.accountId, cents, Math.round(cents * rate));
      personal += cents;
    }
    add('cagnotte', profitCents - personal, 0);
  } else if (game === 'MTG') {
    const owner = input.mtgOwner || 'vb';
    add(owner, profitCents, Math.round(profitCents * rateFor(owner)));
  } else {
    const unassigned = lines.filter((l) => !l.accountId);
    if (unassigned.length) errors.push(`${unassigned.length} carte(s) à attribuer.`);
    const plain = new Map(); // brut des lignes sans surcharge, par compte
    let sum = 0;
    for (const l of lines) {
      const cents = l.qty * l.unitCents;
      sum += cents;
      if (!l.accountId) continue;
      if (l.rateOverride != null) add(l.accountId, cents, Math.round(cents * l.rateOverride));
      else plain.set(l.accountId, (plain.get(l.accountId) || 0) + cents);
    }
    for (const [id, cents] of plain) add(id, cents, Math.round(cents * rateFor(id)));
    if (sum !== profitCents) {
      errors.push(`Les cartes font ${formatEuro(sum)} mais le bénéfice est ${formatEuro(profitCents)} (écart ${formatEuro(Math.abs(profitCents - sum))}).`);
    }
  }

  if (refundCents) add('commun', -refundCents, 0);

  const allocations = [...acc].map(([accountId, a]) => ({
    accountId,
    grossCents: a.gross,
    rate: rateFor(accountId), // taux du compte ; les surcharges par carte restent sur les lignes
    commissionCents: a.commission,
    netCents: a.gross - a.commission,
  }));
  const cagnotteCents = allocations.reduce((s, a) => s + a.commissionCents, 0);
  return { allocations, cagnotteCents, errors };
}
