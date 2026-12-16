# CMGestion

Comptabilité des ventes Cardmarket (Pokémon, Yu-Gi-Oh, Magic) de Raf et Yoyo, cartes des amis comprises.
On colle la page d'une commande : l'app répartit le bénéfice entre les détenteurs des cartes, prélève les
commissions pour la cagnotte, suit les frais de port, les versements et les soldes, et recopie tout dans le
Google Sheets `CM_GESTION` (onglets **Ventes** et **Virements**).

- Site : <https://rbonilauri.github.io/CMGestion/> (web app installable sur le téléphone)
- Conception : `docs/superpowers/specs/2026-12-14-cmgestion-design.md`
- Plan : `docs/superpowers/plans/2026-12-14-cmgestion.md`
- Consignes pour Claude : `CLAUDE.md`

## Accès

| Personne | Rôle |
|---|---|
| Raf | éditeur |
| Yoyo | éditeur |
| Victor (Vico) | lecteur : voit tout, ne modifie rien |

## Les règles de calcul

- **Bénéfice d'une commande** = prix payé par l'acheteur − frais de port (FDP) − remboursement éventuel.
- **FDP** : avancés par celui qui expédie (Raf ou Yoyo) et remboursés à part (tuile « FDP à rembourser »).
- **Détenteur d'une carte** : premier mot du commentaire Cardmarket.

  | Code | Compte | | Code | Compte |
  |---|---|---|---|---|
  | `rb` | Raf | | `co` | Coco |
  | `ry` | RY : pot commun (cartes Pokémon achetées ensemble) | | `oa` | Orel |
  | `rv` | RV (cagnotte Raf + Vico) | | `ma` | Macron |
  | `lb` | Lolo | | `ju` | Ju |
  | `v` | Vico (= Victor) | | *(aucun)* | Yoyo, signalé comme oubli possible |

- **Par jeu** :
  - **PCG** (Pokémon) : chaque carte va à son détenteur, moins sa commission.
  - **YGO** (Yu-Gi-Oh) : tout le bénéfice va à la **cagnotte R+Y**, sauf les cartes perso tirées par Raf ou
    Yoyo (attribuées à la main dans l'app, avec la taxe convenue, qui va à la cagnotte).
  - **MTG** (Magic) : tout appartient à VB, moins sa commission.
  - **Commande mixte** (PCG + YGO dans la même vente) : chaque carte suit la règle de son jeu.
- **Commissions** : un taux par compte, daté (Raf et Yoyo aussi sur leurs propres cartes), modifiable pour une
  commande ou une carte. Toutes les commissions vont à la cagnotte.
- **Parrainages** : Vico touche 5 % des cartes de Coco et de Macron, pris sur la commission (la cagnotte garde
  15 % au lieu de 20 %). Yoyo touche 5 % des cartes de RV, pris sur la part de RV (RV garde 95 %).
- **Remboursement à un acheteur** : retiré de RY, sauf si on précise un autre compte.
- **Cagnotte R+Y** : commissions + bénéfice YGO − parrainages pris sur commission − achats (réinvestissements
  payés avec l'argent commun) − parts sorties. Elle reste sur Cardmarket et sera partagée 50/50 à la fin.
- **Reste dû** d'un compte = sa part nette − ce qu'on lui a versé ± corrections. Il peut être négatif
  (versement d'avance) : la prochaine vente le comble.

## Les écrans

- **Tableau** : période (Ce mois, Mois dernier, Année, Tout) et jeu ; bénéfice, commandes, **cartes vendues**
  (total, détail par jeu, moyenne par commande), graphique par jour/semaine/mois, répartition (par jeu ou par
  compte PCG), parts nettes par compte, meilleurs acheteurs. « Plus de stats » : cagnotte, commandes
  expédiées par Raf/Yoyo, meilleure commande, bénéfice moyen par carte.
- **+ Commande** : sur la page Cardmarket, tout sélectionner → copier → « Coller la commande »
  (marche aussi avec un copier-coller depuis le téléphone). Toucher un compte
  pour changer son taux sur cette commande, une carte pour changer son détenteur ou lui donner un taux spécial.
  L'app prévient si la commande existe déjà ou ressemble à une autre. En **saisie manuelle**, les FDP sont
  obligatoires ; la somme des montants par détenteur ne peut pas dépasser le bénéfice (prix − FDP) et ce qui
  n'est pas réparti va à Yoyo.
- **Soldes** : **Total à sortir** (restes dus positifs + FDP), cagnotte, FDP à rembourser, reste dû de chaque
  compte (toucher pour le détail). Les pots communs (cagnotte et RY) restent sur Cardmarket : ni listés ni comptés.
- **Historique** : commandes groupées par mois. La fiche d'une commande montre le calcul, une barre de
  répartition, « Qui touche quoi » (cartes, commission, parrainage de chacun) et le bloc **Cagnotte R+Y**
  (commissions, bénéfice YGO, parrainages).
- **Menu ⋯** : versements (les corrections de raccord sont rangées à part), comptes, taux et parrainages,
  raccord avec le Sheets, thème.

## Synchronisation avec le Google Sheets

Chaque ajout, modification ou suppression d'une commande ou d'un versement est recopié dans le Sheets
(quelques secondes). Une ligne est repérée par une note posée sur sa cellule : **ne pas trier ni insérer de
lignes au milieu**. Une suppression vide la ligne sans la retirer. Une nouvelle ligne reprend la mise en forme de celle du dessus.
Après une modification de `apps-script/Code.gs`, il faut le recoller dans Apps Script et publier une nouvelle
version du déploiement existant (Déployer → Gérer les déploiements → crayon → Nouvelle version). Les envois ratés apparaissent dans
l'Historique avec un bouton pour les renvoyer.

Les corrections de reprise de l'historique (« Raccord historique », « Cartes YGO perso … ») ne sont écrites
que dans l'app, pas dans le Sheets.

## Mise en place (une fois)

1. **Supabase** : exécuter `supabase/migrations/*.sql` puis `supabase/seed.sql`. Dans *Authentication* :
   désactiver les inscriptions, créer les utilisateurs, puis pour chacun
   `insert into profiles values ('<uuid>', 'editor' | 'reader', 'Nom');`
2. **Front** : renseigner `js/config.js` (URL et clé publiable), activer GitHub Pages (branche `main`, racine).
3. **Google Sheets** : Extensions → Apps Script, coller `apps-script/Code.gs`, propriété de script `SECRET`,
   Déployer → application web (exécuter en tant que moi, accès : tout le monde). Puis :
   - `scripts/build-function.sh`, et déployer `supabase/functions/sheets-sync` sans vérification JWT ;
   - remplir la table privée `app_config` : `sync_url` (URL de la fonction), `sync_secret`,
     `sheets_url` (URL de l'Apps Script), `sheets_secret` (= `SECRET`).
4. **Historique** : `python3 scripts/import_history.py CM_GESTION.xlsx --check`, puis sans `--check` →
   exécuter `history.sql` et envoyer `history-notes.json` à l'Apps Script (`op: "tag"`), puis finir par
   l'écran *Raccord*.

## Ajouter un lecteur

Créer l'utilisateur dans Supabase (*Authentication → Add user*), puis
`insert into profiles values ('<uuid>', 'reader', 'Prénom');`

## Développement

- Pas de build : `index.html` + modules ES dans `js/`, publié tel quel par GitHub Pages.
- `npm test` : lecture des commandes, répartition, soldes, métriques, lignes du Sheets (Node ≥ 20, aucune dépendance).
- `tests/sql/run.sh` : migrations, droits (RLS) et triggers sur un Postgres 16 jetable.
- Montants toujours en centimes entiers.
- Ne jamais committer de données réelles (export `.xlsx`, `history.sql`, adresses d'acheteurs) : le dépôt est public.
