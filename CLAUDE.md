# CLAUDE.md — CMGestion

Consignes pour Claude (ou tout agent) qui travaille sur ce dépôt. Les règles métier complètes et le mode
d'emploi sont dans `README.md` ; la conception d'origine dans `docs/superpowers/specs/2026-12-14-cmgestion-design.md`.

## À chaque commit (obligatoire)

1. `npm test` doit passer (et `tests/sql/run.sh` si une migration ou un trigger change).
2. Si le commit change un comportement visible, une règle de calcul, le schéma ou la mise en place :
   mettre à jour **dans le même commit** `README.md` (pour l'utilisateur) et ce fichier (pour l'agent),
   et ajouter une ligne en tête du **Journal** ci-dessous.
3. Si une décision métier change, la reporter aussi dans le doc du projet claude.ai
   `cmgestion/docs/superpowers/specs/2026-12-14-cmgestion-design.md`.
4. Messages de commit en français, à l'impératif ou au nominal court (« Soldes : ligne Total à sortir »).

## L'utilisateur

Raf (francophone, utilise surtout son téléphone Android). Répondre en français, simplement, sans jargon.
Associé : Yoyo. Lecteur : Victor (Vico). Les noms des comptes sont dans `js/accounts.js`.

## Architecture

- **Front** : `index.html` (CSS inclus) + modules ES dans `js/`, sans build ni dépendance npm ; supabase-js@2
  chargé par ESM depuis jsDelivr. Publié par GitHub Pages depuis `main` (racine). `sw.js` = service worker
  network-first (`cache: 'no-store'`) : un push est visible en 1–2 min, l'app se recharge une fois.
- **Logique pure, testée** (`node --test`) :
  - `money.js` (centimes ⇄ euros), `parse-order.js` (texte collé d'une commande Cardmarket),
  - `accounts.js` (comptes, codes de commentaire, `resolveOwner`),
  - `allocate.js` (répartition d'une commande : PCG par carte, YGO → cagnotte sauf cartes perso, MTG → VB,
    mixte ligne par ligne, remboursement, parrainages `source: 'commission' | 'net'`),
  - `ledger.js` (`balances` : soldes, FDP, cagnotte − achats ; `toWithdraw` : total à sortir hors `POTS`
    = cagnotte et `commun`, affiché « RY »),
  - `metrics.js` (tableau de bord, dont `cards`), `sheet-rows.js` (lignes Ventes A–U / Virements L–N),
    `rows.js` (base ⇄ app), `similar.js` (doublons).
- **Écrans** : `js/ui/*.js` (une fonction `render…` par écran ; `history.js` contient la fiche commande).
- **Base** : Supabase, projet `dxssagetzhgfxkuhqvpm` (org RBonilauri's Org). Tables `accounts`, `rates`,
  `orders`, `order_lines`, `allocations`, `payments` (kind `part` | `fdp` | `achat` | `ajustement`),
  `referrals`, `cm_balance`, `profiles` (rôle `editor` | `reader`), `app_config` (privée), `sync_failures`.
  RLS : lecture pour tout profil, écriture pour `editor` (`my_role()`). Les nouveaux projets Supabase n'ont
  pas de GRANT par défaut : toute nouvelle table a besoin de ses `grant` (voir 005/006).
  Enregistrement d'une commande via la RPC `save_order`.
- **Sync Sheets** : triggers `orders_sheets` / `payments_sheets` → `pg_net` → Edge Function `sheets-sync`
  (sans JWT, lit `app_config`) → Apps Script `apps-script/Code.gs`. Avant de redéployer la fonction :
  `scripts/build-function.sh` (copie `sheet-rows.js` et `money.js`).

## Pièges connus

- Montants **toujours en centimes entiers** ; jamais de flottants pour l'argent.
- Le Sheets est en français : une formule écrite par l'app avec `IF` / `SUM` y donne `#ERROR!`. Les formules
  de `sheet-rows.js` n'utilisent donc aucune fonction (`(C5="YGO")*G5`, soustractions) ; un test le vérifie.
  Après un changement de `sheet-rows.js` : `scripts/build-function.sh` puis redéployer `sheets-sync`.
- Les lignes du Sheets sont repérées par des notes : ne jamais insérer/trier côté Sheets.
- `apps-script/Code.gs` n'est pas déployé automatiquement : après une modification, Raf doit le recoller dans
  Apps Script puis Déployer → Gérer les déploiements → crayon → Nouvelle version (l'URL ne change pas).
- Corriger des données sans toucher au Sheets : `alter table … disable trigger …_sheets` dans une transaction,
  puis `enable`. C'est ce qui a été fait pour toutes les corrections de reprise.
- Les ~521 commandes importées de l'ancien Sheets n'ont pas de `order_lines` (pas de détail carte par carte).
- Une commande mixte compte dans son jeu principal sur le tableau de bord ; la saisie manuelle ne gère pas le mixte.
- La migration `007_import_map` a été appliquée directement sur Supabase (outil d'import, supprimé depuis) :
  elle n'est pas dans `supabase/migrations/`.
- Le dépôt est **public** : aucun secret (ils sont dans `app_config` et la propriété `SECRET` de l'Apps Script),
  aucun export `.xlsx`, aucune adresse d'acheteur. Les fixtures de test sont anonymisées.

## État des données (reprise de l'historique, 14–15/12/2026)

- Restes dus calés sur la colonne « À percevoir » du Sheets via des `ajustement` « Raccord historique … ».
- Cartes YGO perso : Raf +186,06 € (dont 87,50 € déjà passés dans le solde PKM) ; la cagnotte a −186,06 €.
- Les virements sans date du Sheets étaient prévisionnels : retirés de l'app (raccords compensés).
- Commande mixte glutohandz (24/04/2026) : 108 cartes (88 PCG + 20 YGO).

## Journal

Le plus récent en haut. Une ligne par commit qui change un comportement.

- 2026-12-16 — Saisie manuelle : FDP sans valeur par défaut (obligatoire) ; somme des montants > bénéfice bloquée, reste → Yoyo.
- 2026-12-16 — Compte « Commun R+Y » renommé « RY » ; retiré des Soldes et du Total à sortir (pot commun, comme la cagnotte).
- 2026-12-16 — Collage depuis le téléphone : « 1x » seul sur sa ligne, en-tête « Yugioh Cartes », commentaire après l'état.
- 2026-12-16 — Apps Script : une nouvelle ligne reprend la mise en forme de celle du dessus (Qte affichée en date).
- 2026-12-16 — Sheets : formules Ventes sans IF/SUM (#ERROR! dans le Sheets en français) ; fonction sheets-sync v4.
- 2026-12-15 — README réécrit et ajout de ce CLAUDE.md.
- 2026-12-15 — Tableau : tuile « Cartes vendues » (total, par jeu, par commande).
- 2026-12-15 — Fiche commande : bloc Cagnotte séparé (commissions, YGO, parrainages) ; parrainages expliqués.
- 2026-12-15 — Historique : liste groupée par mois, fiche commande refaite (calcul, barre, cartes par compte).
- 2026-12-15 — Soldes : ligne « Total à sortir » (restes dus positifs + FDP, hors cagnotte).
- 2026-12-15 — Cagnotte : les achats (réinvestissements) sont déduits.
- 2026-12-14 — Service worker : toujours la dernière version publiée.
- 2026-12-14 — Versements : corrections de raccord rangées à part ; graphique de répartition.
- 2026-12-14 — Commandes mixtes PCG + YGO ; parrainages ; tableau de bord (périodes, granularité, stats repliables).
- 2026-12-14 — Première version : saisie, répartition, soldes, versements, sync Sheets, import de l'historique.
