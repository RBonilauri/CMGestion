# CMGestion Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Web app mobile-first où l'on colle une commande Cardmarket et qui calcule seule répartition, commissions, FDP, soldes et métriques, partagée R/Y, lecteurs en lecture seule, avec copie automatique dans le Google Sheets.

**Architecture:** Page statique (`index.html` + modules ES sans build) sur GitHub Pages ; logique métier en modules JS purs testés sous Node ; Supabase (Postgres + Auth + RLS) pour les données ; une Edge Function Supabase, déclenchée par des triggers `pg_net` sur `orders`/`payments`, construit les lignes et appelle un Apps Script qui écrit dans le Sheets.

**Tech Stack:** HTML/CSS/JS (ES2022 modules), `@supabase/supabase-js@2` via CDN jsDelivr, Node ≥ 20 `node --test`, Supabase (Postgres 15, Auth, Edge Functions Deno, `pg_net`), Google Apps Script, Python 3 + openpyxl (import ponctuel).

**Spec:** `docs/superpowers/specs/2026-12-14-cmgestion-design.md`

## Global Constraints

- Argent toujours en **centimes entiers** (`number` entier) dans le code et en `integer` en base ; conversion en euros uniquement à l'affichage (`fr-FR`, `€`).
- Bénéfice = prix (total payé par l'acheteur) − FDP. Aucune commission Cardmarket déduite.
- Code détenteur = premier mot du commentaire, en minuscules. Table : rb=Raf, ry=Commun R+Y, rv=RV, lb=Lolo, v=Vico, co=Coco, oa=Orel, ma=Macron, ju=Ju ; pas de commentaire → Yoyo **avec alerte** ; code inconnu → « à attribuer » (bloque la validation).
- Comptes spéciaux : `yoyo` (Y), `raf` (R), `commun` (ry, Pokémon seulement), `cagnotte` (commissions + tout le bénéfice YGO, jamais versée, moitié R / moitié Y), `rv`, `vb` (propriétaire Magic par défaut).
- Taux : par compte avec date d'effet, y compris Raf et Yoyo ; surcharge possible par commande×compte et par ligne de carte ; taux figés dans `allocations` à la validation.
- Remboursement acheteur → retiré du compte `commun`.
- FDP dus au livreur (`raf` ou `yoyo`).
- Le Sheets reçoit ajout / modification / suppression ; suppression = contenu A–U vidé, jamais la ligne ; identifiant app en **note** de la cellule A (Ventes) ou L (Virements).
- Rôles : `editor` (R, Y), `reader` (voit tout, aucune écriture). Inscription publique désactivée.
- Dépôt **public** : aucune donnée personnelle d'acheteur (adresse) ni clé secrète committée. Seule la clé `anon` Supabase est dans le front.
- Interface en français, navigation bas d'écran, thème jour/nuit/auto (comme SmartList).

## Review Focus

1. Collage partiel ou d'une autre page (pas de « Vente # », pas de total) → message clair « commande non reconnue », rien d'enregistré. *(Task 1)*
2. Somme des lignes ≠ (total − FDP) (copie tronquée, article manquant) → validation bloquée avec l'écart affiché. *(Tasks 1, 3)*
3. Même commande collée deux fois (ou par R puis par Y) → refus, lien vers la commande existante. *(Tasks 5, 7)*
4. Arrondis : 3 cartes à 0,05 € chez un ami à 15 % → parts + commissions retombent exactement sur le bénéfice au centime. *(Task 3)*
5. Échec d'appel au Sheets (script hors ligne) → l'app reste utilisable, la commande est marquée « non synchronisée » et un renvoi ne crée pas de doublon. *(Task 12)*

---

## File Structure

```
index.html                 coquille, CSS, nav bas, montage des écrans
js/money.js                centimes ⇄ texte
js/parse-order.js          texte Cardmarket → objet commande (pur)
js/accounts.js             table des codes, comptes spéciaux (pur)
js/allocate.js             commande + taux → allocations (pur)
js/ledger.js               soldes, cagnotte, FDP dus (pur)
js/metrics.js              agrégats du tableau de bord (pur)
js/sheet-rows.js           commande/versement → cellules Sheets (pur, partagé avec l'Edge Function)
js/db.js                   client Supabase, lecture/écriture
js/ui/*.js                 un fichier par écran
tests/*.test.js            node --test
tests/fixtures/            collages anonymisés
supabase/migrations/       SQL
supabase/functions/sheets-sync/index.ts
apps-script/Code.gs
scripts/import_history.py
bookmarklet/cm.js
```

---

### Task 1: Lecture d'une commande collée

**Files:**
- Create: `package.json` (`"type": "module"`, script `"test": "node --test tests/"`), `js/money.js`, `js/parse-order.js`, `tests/parse-order.test.js`, `tests/fixtures/order-pcg.txt`

**Interfaces:**
- Produces: `parseEuro(s: string): number` (centimes, `"3,58 €"` → 358), `formatEuro(cents: number): string`; `parseOrder(text: string): ParsedOrder | {error: string}` avec `ParsedOrder = {orderNo: string, buyer: string, paidAt: string /*YYYY-MM-DD*/, game: 'PCG'|'YGO'|'MTG'|null, articleCount: number, itemsCents: number, shippingCents: number, totalCents: number, refundCents: number, lines: Array<{qty: number, name: string, unitCents: number, comment: string|null}>}`

- [ ] **Step 1: Créer la fixture** `tests/fixtures/order-pcg.txt` = le collage de la commande #1311390072 fourni par Raf (`/mnt/user-data/uploads/8dab7a34-attachment.txt`) avec le bloc « Adresse de livraison » remplacé par `X\nX\nX\nFrance`.

- [ ] **Step 2: Écrire les tests**

```js
test('commande PCG réelle', () => {
  const o = parseOrder(fixture('order-pcg.txt'));
  assert.equal(o.orderNo, '1311390072');
  assert.equal(o.buyer, 'Taarak69');
  assert.equal(o.paidAt, '2026-11-04');
  assert.equal(o.game, 'PCG');
  assert.equal(o.articleCount, 108);
  assert.equal(o.itemsCents, 358);
  assert.equal(o.shippingCents, 574);
  assert.equal(o.totalCents, 932);
  assert.equal(o.refundCents, 3);
  assert.equal(o.lines.reduce((s,l)=>s+l.qty,0), 108);
  assert.equal(o.lines.reduce((s,l)=>s+l.qty*l.unitCents,0), 358);
  assert.equal(o.lines.find(l=>l.name.startsWith('Bill')).comment, 'rv');
  assert.equal(o.lines.find(l=>l.name.startsWith('Smoochum')).comment, null);
  assert.equal(o.lines.find(l=>l.name.startsWith('Raikou')).comment, 'v COSMOS');
  assert.equal(o.lines.find(l=>l.name.startsWith('Mucuscule')).qty, 2);
});
test('texte non reconnu', () => {
  assert.ok(parseOrder('bonjour').error);
  assert.ok(parseOrder('Vente #123\nfoo').error); // pas de Total
});
test('jeu détecté par en-tête', () => {
  // en-têtes « Yu-Gi-Oh! Cartes (n) » / « Magic Cartes (n) » : à confirmer sur de vrais collages ; inconnu → game null
});
```

- [ ] **Step 3: Lancer** `npm test` → FAIL (`parseOrder` absent).

- [ ] **Step 4: Implémenter** `parseOrder` ligne par ligne. Repères : `Vente #(\d+)` ; ligne non vide suivante = acheteur ; date après `Payée:` au format `dd.mm.yyyyHH:MM` ; `Contenu(\d+) Articles` ; `Valeur de l'article`, `Frais de port`, `Total` suivis du montant ; `Remboursement ([\d,]+) € envoyé` ; en-tête `(Pokémon|Yu-Gi-Oh!|Magic) Cartes \((\d+)\)`. Une carte commence à `^(\d+)x\s+` et se termine à la ligne `^[\d,]+ €$` ; le commentaire est la première ligne non vide après la ligne d'état qui suit `#n°`. Erreur si `orderNo`, `totalCents` ou aucune ligne.

- [ ] **Step 5: Lancer** `npm test` → PASS. **Commit** `git commit -m "Lecture des commandes Cardmarket collées"`.

### Task 2: Comptes et codes

**Files:** Create `js/accounts.js`, `tests/accounts.test.js`

**Interfaces:**
- Produces: `ACCOUNT_IDS` (`raf, yoyo, commun, cagnotte, rv, lolo, vico, coco, orel, macron, ju, vb`), `resolveOwner(comment: string|null, codeMap: Record<string,string>): {accountId: string|null, flag: 'ok'|'default-yoyo'|'unknown'}`, `DEFAULT_CODE_MAP` (`rb→raf, ry→commun, rv→rv, lb→lolo, v→vico, co→coco, oa→orel, ma→macron, ju→ju`).

- [ ] **Step 1: Tests** : `resolveOwner('rv HOLO')` → `{accountId:'rv',flag:'ok'}` ; `resolveOwner('V REVERSE')` → vico ; `resolveOwner(null)` → `{accountId:'yoyo',flag:'default-yoyo'}` ; `resolveOwner('zz')` → `{accountId:null,flag:'unknown'}`.
- [ ] **Step 2:** `npm test` → FAIL. **Step 3:** implémenter. **Step 4:** PASS. **Step 5: Commit.**

### Task 3: Répartition d'une commande

**Files:** Create `js/allocate.js`, `tests/allocate.test.js`

**Interfaces:**
- Consumes: `ParsedOrder.lines`, `resolveOwner`.
- Produces: `rateAt(rates: Array<{accountId, rate /*0..1*/, effectiveFrom /*YYYY-MM-DD*/}>, accountId, date): number` (dernier taux ≤ date, 0 si aucun) ; `allocate(input: {game, profitCents, refundCents, lines: Array<{qty, unitCents, accountId, rateOverride?: number}>, mtgOwner?: string, rateOverrides?: Record<string, number>, date}, rates): {allocations: Array<{accountId, grossCents, rate, commissionCents, netCents}>, cagnotteCents: number, errors: string[]}`.

Règles : PCG → brut par compte = Σ qty×unit ; commission = `Math.round(brut×taux)` calculée **par ligne** quand la ligne a une surcharge, sinon par compte ; net = brut − commission ; cagnotte = Σ commissions. YGO → une allocation `cagnotte` brut = net = bénéfice, taux 0. MTG → tout à `mtgOwner ?? 'vb'` avec son taux. Remboursement → allocation `commun` de −remboursement (taux 0). Erreurs : ligne sans compte ; Σ brut (hors remboursement) ≠ `profitCents` (message avec l'écart en €).

- [ ] **Step 1: Tests** : la commande de la fixture avec taux {vico 0.15, rv 0.15, coco 0.2, ju 0.15, orel 0.15, raf 0.15} → brut rv 182, raf 91, vico 31, coco 30, ju 15, commun 5, orel 2, yoyo 2 ; Σ net + cagnotte = 358 ; allocation commun inclut −3. Arrondi : 3×5 c chez vico 15 % → commission 2, net 13. Ligne surchargée à 0.5 sur une carte raf de 5000 → commission 2500. YGO 1000 → cagnotte 1000. MTG 2000 vb 15 % → vb net 1700, cagnotte 300. `rateAt` avec deux taux (0.2 depuis 2025-01-01, 0.15 depuis 2026-06-01) au 2026-05-31 → 0.2. Écart : profit 400 vs lignes 358 → erreur contenant « 0,42 € ».
- [ ] **Step 2:** FAIL. **Step 3:** implémenter. **Step 4:** PASS. **Step 5: Commit.**

### Task 4: Soldes et métriques

**Files:** Create `js/ledger.js`, `js/metrics.js`, `tests/ledger.test.js`, `tests/metrics.test.js`

**Interfaces:**
- Produces: `balances(orders: Array<{date, game, shipper:'raf'|'yoyo', priceCents, shippingCents, allocations}>, payments: Array<{date, amountCents, kind:'part'|'fdp'|'achat'|'ajustement', accountId: string|null}>): {accounts: Record<string,{grossCents, commissionCents, netCents, paidCents, dueCents}>, shippingDue: {raf:number, yoyo:number}, cagnotte: {totalCents, halfCents}, theoreticalCmCents: number}` ; `dueCents = netCents − paid(part) + ajustements` ; `shippingDue = Σ FDP livrés − paid(fdp)` ; `theoreticalCmCents = Σ priceCents − Σ refunds − Σ payments(part,fdp,achat)`.
- `metrics(orders, {from, to, game?}): {profitCents, orderCount, perDayCents, byMonth: Array<{month, PCG, YGO, MTG}>, byAccount: Record<string,number>, topBuyers: Array<{buyer, count, profitCents}>, bestOrder, avgCardCents: Record<game,number>}`.

- [ ] **Step 1: Tests** sur un jeu de 4 commandes et 3 versements écrits à la main : dû par compte, FDP dus, cagnotte et sa moitié, solde théorique, profit du mois, top acheteur, filtre par jeu. **Step 2:** FAIL. **Step 3:** implémenter. **Step 4:** PASS. **Step 5: Commit.**

### Task 5: Base Supabase

**Files:** Create `supabase/migrations/001_schema.sql`, `supabase/seed.sql`, `tests/sql/rls.sql`

Création du projet Supabase « cmgestion » (région UE) **avec l'accord de Raf** (MCP Supabase ou tableau de bord).

**Interfaces:**
- Produces tables : `accounts(id text pk, name, kind 'partner'|'friend'|'pot'|'owner', code text unique null)`, `rates(id, account_id, rate numeric(4,3), effective_from date)`, `orders(id uuid pk, cm_order_no text unique null, buyer, date, game, article_count, price_cents, shipping_cents, refund_cents, shipper, remark, sync_status 'pending'|'ok'|'error', created_by, timestamps)`, `order_lines(id, order_id fk cascade, qty, name, unit_cents, account_id, rate_override)`, `allocations(order_id fk cascade, account_id, gross_cents, rate, commission_cents, net_cents, pk(order_id, account_id))`, `payments(id uuid, date, amount_cents, kind, account_id null, label, sync_status)`, `cm_balance(id, amount_cents, noted_at)`, `profiles(user_id pk → auth.users, role 'editor'|'reader', display_name)`. Fonction `save_order(order jsonb, lines jsonb, allocations jsonb) returns uuid` en une transaction (insert ou update par `id`).
- RLS : `select` si l'utilisateur a un profil ; `insert/update/delete` si `role='editor'`.

- [ ] **Step 1:** écrire `tests/sql/rls.sql` : en tant que reader, `insert into orders` échoue ; en tant qu'editor réussit ; deuxième insert même `cm_order_no` → violation d'unicité.
- [ ] **Step 2:** appliquer la migration et le seed (comptes, codes, taux actuels du Sheets : coco .20, macron .20, orel .15, vico .15, ju .15, vb .15, lolo .05, raf .15, yoyo .15, à la date 2024-12-01) ; lancer `rls.sql` → tous les cas attendus.
- [ ] **Step 3:** désactiver l'inscription publique (Auth settings) ; créer les comptes R et Y (editor). **Commit.**

### Task 6: Coquille de l'app, connexion, Historique

**Files:** Create `index.html`, `js/db.js`, `js/ui/login.js`, `js/ui/history.js`, `js/config.js` (URL + clé anon)

**Interfaces:**
- Produces `db.js` : `signIn(email, password)`, `currentProfile(): Promise<{role, display_name}>`, `loadAll(): Promise<{accounts, rates, orders /*avec lines + allocations*/, payments, cmBalance}>`, `saveOrder({order, lines, allocations}): Promise<uuid>`, `deleteOrder(id)`, `savePayment(p)`, `deletePayment(id)`, `findOrderByNo(no)`, `saveCmBalance(cents)`, `saveRate(r)`, `resync(table, id)`.
- `index.html` : nav bas (Tableau de bord · + Commande · Soldes · Historique), menu ⋯, routeur par ancre `#/…`, masque toute action d'écriture si `role==='reader'`.

- [ ] **Step 1:** Historique : liste triée par date desc, recherche acheteur / n°, détail commande (lignes groupées par compte), boutons Modifier / Supprimer (editor). Badge « non synchronisé » si `sync_status!=='ok'` avec bouton Renvoyer.
- [ ] **Step 2: Vérification manuelle** sur `python3 -m http.server` : connexion editor → historique visible + boutons ; connexion reader → mêmes données, aucun bouton d'écriture. **Commit.**

### Task 7: Écran « + Commande »

**Files:** Create `js/ui/new-order.js`

**Interfaces:** Consumes `parseOrder`, `resolveOwner`, `allocate`, `rateAt`, `db.saveOrder`, `db.findOrderByNo`.

- [ ] **Step 1:** bouton « Coller la commande » (`navigator.clipboard.readText()`, repli zone de texte) ; affichage conforme à la maquette de la conception §5 ; livreur par défaut = utilisateur connecté ; lignes « sans commentaire » marquées ⚠ et réattribuables ; lignes « à attribuer » obligatoires ; tap sur un compte ou une carte → surcharge du taux ; MTG → choix du propriétaire (défaut VB) ; bouton Valider désactivé tant que `allocate().errors` non vide. Si l'URL contient `#import=` (Task 14), même flux avec ce texte.
- [ ] **Step 2:** saisie manuelle (acheteur, date, jeu, articles, prix, FDP, livreur, montants par compte) passant par le même `allocate`.
- [ ] **Step 3:** doublon : `findOrderByNo` avant enregistrement → message « déjà saisie le … par … » + lien.
- [ ] **Step 4: Vérification manuelle** : coller la fixture → répartition de la Task 3 affichée, enregistrement, réapparition dans Historique ; recoller → refus. **Commit.**

### Task 8: Soldes, versements, solde Cardmarket

**Files:** Create `js/ui/balances.js`, `js/ui/payments.js`

- [ ] **Step 1:** Soldes : une carte par compte (brut, commission, net, versé, reste dû — via `balances`), FDP dus R/Y, carte Cagnotte (total + « 50 % chacun ») ; tap sur une carte → détail ligne par ligne (commandes et versements qui composent le solde).
- [ ] **Step 2:** Versements : formulaire (date, montant, type, compte ou libellé pour Achat) + liste modifiable. Libellé envoyé au Sheets : `PCG - Yoyo`, `FDP - Raf`, ou le libellé d'achat.
- [ ] **Step 3:** Solde Cardmarket : saisie du montant affiché sur le site, date de saisie, écart avec `theoreticalCmCents`.
- [ ] **Step 4: Vérification manuelle** : un versement de 1,00 € à Vico baisse son dû de 1,00 €. **Commit.**

### Task 9: Tableau de bord

**Files:** Create `js/ui/dashboard.js`, `js/ui/charts.js` (SVG faits main : barres empilées, barres horizontales)

- [ ] **Step 1:** bandeau (bénéfice du mois, nb commandes, moyenne/jour, solde Cardmarket + écart), barres empilées par mois et par jeu, répartition par compte, top acheteurs, meilleure commande, prix moyen par carte ; filtres période (mois / année / tout) et jeu. Données via `metrics`.
- [ ] **Step 2: Vérification manuelle** après import (Task 11) : totaux par jeu = ceux du Sheets (Total YGO, Total PCG, Total MTG). **Commit.**

### Task 10: Comptes et taux

**Files:** Create `js/ui/accounts.js`

- [ ] **Step 1:** liste des comptes avec code et historique des taux ; ajout d'un taux avec date d'effet ; ajout d'un compte (nouvel ami + code). Vérifier qu'un nouveau taux n'altère aucune allocation existante. **Commit.**

### Task 11: Import de l'historique et raccord

**Files:** Create `scripts/import_history.py`, `js/ui/reconcile.js`

**Interfaces:** Produces `history.sql` (non committé, `.gitignore`) et `history-notes.json` (`[{sheet:'Ventes'|'Virements', row: int, id: uuid}]`).

Correspondance colonnes Ventes : A acheteur, B date, C jeu, D qté, E prix, F FDP, H→cagnotte (YGO), I→vb (MTG), J lolo, K vico, L commun (« Inv »), M coco, N orel, O macron, P rv, Q ju, R raf, S yoyo, T livreur (R→raf, Y→yoyo), U remarque. Parts importées comme `gross_cents` avec taux 0 (les commissions historiques sont dans Virements). Virements L–N → `payments` : `PCG - X` → part/compte X, `FDP - X` → fdp/X, sinon achat avec libellé.

- [ ] **Step 1:** test : `python3 scripts/import_history.py CM_GESTION.xlsx --check` affiche 521 commandes, Σ prix = Σ colonne E, Σ parts + S = Σ G à 1 centime près.
- [ ] **Step 2:** générer et appliquer `history.sql`.
- [ ] **Step 3:** écran Raccord : par compte, dû calculé vs « À percevoir » saisi depuis le Sheets ; bouton « Créer l'ajustement » (versement `ajustement` de l'écart). **Commit** (script + écran uniquement).

### Task 12: Synchro Google Sheets

**Files:** Create `js/sheet-rows.js`, `tests/sheet-rows.test.js`, `supabase/functions/sheets-sync/index.ts`, `supabase/migrations/002_sheets_sync.sql`, `apps-script/Code.gs`

**Interfaces:**
- `ventesRow(order, allocations): Array<string|number>` (A–U ; G = `=E{r}-F{r}`, H = `=IF(C{r}="YGO", G{r}, 0)`, S = `=IF(C{r}="PCG", G{r}-SUM(J{r}:R{r}), 0)` avec `{r}` remplacé par l'Apps Script ; montants en euros décimaux ; date au format date Sheets) ; `virementsRow(payment): [date, euros, libellé]`.
- Edge Function `sheets-sync` : reçoit `{table, op:'INSERT'|'UPDATE'|'DELETE', id}` du trigger, relit la commande/le versement, appelle l'Apps Script `POST {secret, sheet, op:'upsert'|'clear', id, values}`, met `sync_status`.
- Apps Script `doPost` : trouve la ligne dont la note de A (Ventes) / L (Virements) = `id` ; `upsert` → réécrit A–U (ou L–N) ou ajoute après la dernière ligne remplie de A/L et pose la note ; `clear` → vide A–U (L–N) et la note ; `op:'tag'` → pose les notes de `history-notes.json`.

- [ ] **Step 1: Tests** `sheet-rows` : la commande fixture validée → J..R contient `vico 0.31`, `coco 0.30`, `ju 0.15`, `orel 0.02`, `rv 1.82`, `raf 0.91`, `commun 0.05`, S formule (Yoyo = reste 0,02) ; YGO → C='YGO', J..R à 0 ; versement part Yoyo 100 € → `['2026-…', 100, 'PCG - Yoyo']`.
- [ ] **Step 2:** FAIL → implémenter → PASS.
- [ ] **Step 3:** déployer l'Edge Function (secrets `SHEETS_URL`, `SHEETS_SECRET`) et les triggers `pg_net` ; Raf colle `Code.gs` dans son Sheets et le déploie en application web.
- [ ] **Step 4: Vérification** sur une **copie** du Sheets : ajout, modification, suppression d'une commande ; tableaux de synthèse (colonnes V+) inchangés ; même événement rejoué → pas de doublon ; Apps Script arrêté → `sync_status='error'`, bouton Renvoyer OK. Puis bascule sur le vrai Sheets + `op:'tag'` de l'historique. **Commit.**

### Task 13: Mise en ligne

**Files:** Modify `README.md`

- [ ] **Step 1:** activer GitHub Pages (branche `main`, racine) ; `manifest.webmanifest` + icône pour l'ajout à l'écran d'accueil ; README : installation, comptes, Apps Script, ajout d'un lecteur.
- [ ] **Step 2: Vérification** sur le téléphone Android de Raf et un PC : connexion, collage d'une vraie commande, Sheets mis à jour. **Commit.**

### Task 14 (option, « on verra »): Favori magique

**Files:** Create `bookmarklet/cm.js`, page d'installation dans le menu ⋯

- [ ] **Step 1:** `javascript:` qui ouvre `https://rbonilauri.github.io/CMGestion/#import=` + `encodeURIComponent(document.body.innerText)` ; test : `parseOrder` sur `document.body.innerText` d'une page commande sauvegardée donne le même résultat que le collage. **Commit.**
