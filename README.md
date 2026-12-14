# CMGestion

Comptabilité des ventes Cardmarket (Pokémon, Yu-Gi-Oh, Magic) de Raf et Yoyo, avec les cartes des amis :
on colle la page d'une commande, l'app répartit le bénéfice par détenteur, prélève les commissions,
suit les FDP, les versements et les soldes, et recopie tout dans le Google Sheets.

- Conception : `docs/superpowers/specs/2026-12-14-cmgestion-design.md`
- Plan : `docs/superpowers/plans/2026-12-14-cmgestion.md`

## Utilisation

- **+ Commande** : sur la page de la commande Cardmarket, tout sélectionner → copier → « Coller la commande ».
  Le premier mot du commentaire de chaque carte désigne son détenteur (`rb` Raf, `ry` commun, `rv` Raf+Vico,
  `lb` Lolo, `v` Vico, `co` Coco, `oa` Orel, `ma` Macron, `ju` Ju ; sans commentaire → Yoyo, signalé).
  Toucher un compte pour changer son taux sur cette commande, une carte pour changer son détenteur ou lui donner un taux spécial.
- **Soldes** : ce qui est dû à chacun (toucher pour le détail), FDP à rembourser, cagnotte.
- **Menu ⋯** : versements, comptes et taux, raccord avec le Sheets, thème.

## Mise en place (une fois)

1. **Supabase** : créer le projet, exécuter `supabase/migrations/*.sql` puis `supabase/seed.sql`.
   Dans *Authentication* : désactiver les inscriptions, créer les utilisateurs, puis pour chacun :
   `insert into profiles values ('<uuid>', 'editor' | 'reader', 'Nom');`
2. **Front** : renseigner `js/config.js` (URL et clé publiable), activer GitHub Pages (branche `main`, racine).
3. **Google Sheets** : Extensions → Apps Script, coller `apps-script/Code.gs`, propriété de script `SECRET`,
   Déployer → application web (exécuter en tant que moi, accès : tout le monde). Puis :
   - `scripts/build-function.sh` et déployer `supabase/functions/sheets-sync` (sans vérification JWT) avec les secrets
     `SHEETS_URL`, `SHEETS_SECRET`, `SYNC_SECRET` ;
   - `insert into app_config values ('sync_url', '<url de la fonction>'), ('sync_secret', '<SYNC_SECRET>');`
4. **Historique** : `python3 scripts/import_history.py CM_GESTION.xlsx --check`, puis sans `--check` →
   exécuter `history.sql` ; envoyer `history-notes.json` à l'Apps Script (`op: "tag"`) pour poser les identifiants
   sur les lignes existantes ; finir par l'écran *Raccord*. Ne pas trier ni insérer de lignes dans le Sheets entre l'export
   du fichier et cette étape : chaque note est vérifiée (acheteur / montant) et les lignes qui ne correspondent plus sont refusées et listées.

## Ajouter un lecteur

Créer l'utilisateur dans Supabase (*Authentication → Add user*), puis
`insert into profiles values ('<uuid>', 'reader', 'Prénom');`. Il voit tout, sans rien pouvoir modifier.

## Développement

- `npm test` : lecture des commandes, répartition, soldes, métriques, lignes du Sheets (Node ≥ 20, aucune dépendance).
- `tests/sql/run.sh` : migrations + RLS + triggers sur un Postgres 16 jetable.
- Montants toujours en centimes entiers.
