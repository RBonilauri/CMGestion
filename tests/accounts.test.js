import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveOwner, DEFAULT_CODE_MAP, ACCOUNT_IDS } from '../js/accounts.js';

test('code = premier mot, insensible à la casse', () => {
  assert.deepEqual(resolveOwner('rv HOLO', DEFAULT_CODE_MAP), { accountId: 'rv', flag: 'ok' });
  assert.deepEqual(resolveOwner('V REVERSE', DEFAULT_CODE_MAP), { accountId: 'vico', flag: 'ok' });
  assert.deepEqual(resolveOwner('  co ', DEFAULT_CODE_MAP), { accountId: 'coco', flag: 'ok' });
});
test('sans commentaire → Yoyo signalé', () => {
  assert.deepEqual(resolveOwner(null, DEFAULT_CODE_MAP), { accountId: 'yoyo', flag: 'default-yoyo' });
  assert.deepEqual(resolveOwner('', DEFAULT_CODE_MAP), { accountId: 'yoyo', flag: 'default-yoyo' });
});
test('code inconnu → à attribuer', () => {
  assert.deepEqual(resolveOwner('zz', DEFAULT_CODE_MAP), { accountId: null, flag: 'unknown' });
});
test('table des codes de Raf', () => {
  assert.deepEqual(DEFAULT_CODE_MAP, { rb: 'raf', ry: 'commun', rv: 'rv', lb: 'lolo', v: 'vico', co: 'coco', oa: 'orel', ma: 'macron', ju: 'ju' });
  for (const id of ['raf','yoyo','commun','cagnotte','rv','lolo','vico','coco','orel','macron','ju','vb']) assert.ok(ACCOUNT_IDS.includes(id), id);
});
