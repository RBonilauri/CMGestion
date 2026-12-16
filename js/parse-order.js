// Lecture du texte d'une page de commande Cardmarket (copier-coller ou innerText).
import { parseEuro } from './money.js';

const GAME_HEADERS = [
  [/^Pokémon\b.*\(\d+\)\s*$/i, 'PCG'],
  [/^Yu-?Gi-?Oh!?\b.*\(\d+\)\s*$/i, 'YGO'],
  [/^Magic\b.*\(\d+\)\s*$/i, 'MTG'],
];

const PRICE_LINE = /^-?[\d\s  .]*\d(,\d{1,2})?\s*€$/;
const CARD_START = /^(\d+)x\s+(.+?)\s*$/;
const QTY_ONLY = /^(\d+)x$/; // copié depuis le téléphone : « 1x » seul, le nom sur la ligne suivante
const CONDITION = /^(MT|NM|EX|GD|LP|PL|PO)$/;

function amountAfter(lines, label) {
  const l = lines.find((x) => x.startsWith(label));
  return l ? parseEuro(l.slice(label.length)) : NaN;
}

function dateAfter(lines, label) {
  const i = lines.findIndex((x) => x.startsWith(label));
  if (i < 0) return null;
  const txt = (lines[i].slice(label.length).trim() || lines[i + 1] || '').trim();
  const m = txt.match(/(\d{2})\.(\d{2})\.(\d{4})/);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : null;
}

/**
 * @returns {{orderNo,buyer,paidAt,game,articleCount,itemsCents,shippingCents,totalCents,refundCents,lines:Array<{qty,name,unitCents,comment}>}|{error:string}}
 */
export function parseOrder(text) {
  const raw = String(text || '').replace(/\r\n?/g, '\n').split('\n');
  const lines = raw.map((l) => l.trim());

  const iNo = lines.findIndex((l) => /^Vente\s*#\d+/.test(l));
  if (iNo < 0) return { error: 'Commande non reconnue : « Vente #… » introuvable.' };
  const orderNo = lines[iNo].match(/#(\d+)/)[1];
  const buyer = lines.slice(iNo + 1).find((l) => l) || '';

  const totalCents = amountAfter(lines, 'Total');
  if (!Number.isFinite(totalCents)) return { error: 'Commande non reconnue : total introuvable.' };
  const shippingCents = amountAfter(lines, 'Frais de port');
  const itemsCents = amountAfter(lines, "Valeur de l'article");
  const countLine = lines.find((l) => /^Contenu\s*\d+\s*Articles?/i.test(l));
  const articleCount = countLine ? parseInt(countLine.match(/\d+/)[0], 10) : null;

  const refundCents = lines
    .map((l) => l.match(/^Remboursement\s+(.+€)\s+envoyé/i))
    .filter(Boolean)
    .reduce((s, m) => s + parseEuro(m[1]), 0);

  // Une commande peut mêler plusieurs jeux : une section « <Jeu> Cartes (n) » par jeu.
  const gameAt = (l) => GAME_HEADERS.find(([re]) => re.test(l))?.[1];
  const iCards = lines.findIndex((l) => gameAt(l));
  const game = iCards >= 0 ? gameAt(lines[iCards]) : null;
  const games = [...new Set(lines.map(gameAt).filter(Boolean))];

  // Cartes : de « Nx Nom » jusqu'à la ligne prix.
  const cards = [];
  let cur = null;
  let section = game;
  for (let i = Math.max(iCards, iNo); i < lines.length; i++) {
    const l = lines[i];
    const g = gameAt(l);
    if (g) { section = g; cur = null; continue; }
    const start = l.match(CARD_START);
    if (start) { cur = { qty: +start[1], name: start[2], body: [] }; continue; }
    const qty = l.match(QTY_ONLY);
    if (qty) { cur = { qty: +qty[1], name: null, body: [] }; continue; }
    if (!cur) continue;
    if (cur.name === null) { if (l) cur.name = l; continue; }
    if (PRICE_LINE.test(l)) {
      cards.push({ qty: cur.qty, name: cur.name, unitCents: parseEuro(l), comment: commentOf(cur.body), game: section });
      cur = null;
      continue;
    }
    cur.body.push(l);
  }
  if (!cards.length) return { error: 'Commande non reconnue : aucune carte trouvée.' };

  return {
    orderNo,
    buyer,
    paidAt: dateAfter(lines, 'Payée:') || dateAfter(lines, 'À payer:'),
    game,
    games,
    articleCount,
    itemsCents: Number.isFinite(itemsCents) ? itemsCents : totalCents - shippingCents,
    shippingCents: Number.isFinite(shippingCents) ? shippingCents : 0,
    totalCents,
    refundCents,
    lines: cards,
  };
}

// Corps d'une carte : [nom localisé?], "#n°", état, [commentaire?]
// (ou, sur téléphone / hors Pokémon : code d'extension au lieu de « #n° ») : le commentaire suit l'état.
function commentOf(body) {
  const iNum = body.findIndex((l) => /^#\S+$/.test(l));
  const iCond = iNum >= 0 ? iNum + 1 : body.findIndex((l) => CONDITION.test(l));
  if (iCond < 0) return null;
  const after = body.slice(iCond + 1).filter((l) => l);
  return after.length ? after[0] : null;
}
