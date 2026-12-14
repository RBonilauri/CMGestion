// Comptes et codes détenteurs (premier mot du commentaire Cardmarket).

export const ACCOUNTS = [
  { id: 'raf', name: 'Raf', kind: 'partner', code: 'rb' },
  { id: 'yoyo', name: 'Yoyo', kind: 'partner', code: null },
  { id: 'commun', name: 'Commun R+Y', kind: 'pot', code: 'ry' },
  { id: 'cagnotte', name: 'Cagnotte R+Y', kind: 'pot', code: null },
  { id: 'rv', name: 'RV', kind: 'pot', code: 'rv' },
  { id: 'lolo', name: 'Lolo', kind: 'friend', code: 'lb' },
  { id: 'vico', name: 'Vico', kind: 'friend', code: 'v' },
  { id: 'coco', name: 'Coco', kind: 'friend', code: 'co' },
  { id: 'orel', name: 'Orel', kind: 'friend', code: 'oa' },
  { id: 'macron', name: 'Macron', kind: 'friend', code: 'ma' },
  { id: 'ju', name: 'Ju', kind: 'friend', code: 'ju' },
  { id: 'vb', name: 'VB', kind: 'owner', code: null },
];

export const ACCOUNT_IDS = ACCOUNTS.map((a) => a.id);

export const DEFAULT_CODE_MAP = Object.fromEntries(ACCOUNTS.filter((a) => a.code).map((a) => [a.code, a.id]));

/** Construit la table code → compte à partir des comptes en base. */
export const codeMapFrom = (accounts) => Object.fromEntries(accounts.filter((a) => a.code).map((a) => [a.code.toLowerCase(), a.id]));

/** @returns {{accountId: string|null, flag: 'ok'|'default-yoyo'|'unknown'}} */
export function resolveOwner(comment, codeMap) {
  const first = String(comment ?? '').trim().split(/\s+/)[0].toLowerCase();
  if (!first) return { accountId: 'yoyo', flag: 'default-yoyo' };
  const id = codeMap[first];
  return id ? { accountId: id, flag: 'ok' } : { accountId: null, flag: 'unknown' };
}
