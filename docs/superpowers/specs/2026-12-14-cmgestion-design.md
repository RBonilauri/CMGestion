# CMGestion — conception

Date : 2026-12-14 · Dépôt : github.com/RBonilauri/CMGestion · Statut : validée le 2026-12-14

## 1. Intention

Raf (R) et son collègue Yoyo (Y) vendent sur Cardmarket des cartes Pokémon (PCG), Yu-Gi-Oh (YGO) et Magic (MTG), dont beaucoup appartiennent à des amis. Aujourd'hui tout est dans un Google Sheets (onglets **Ventes** et **Virements**) : saisie à la main, répartition calculée à la main en additionnant les commentaires des cartes, versements soustraits en dur dans les formules (`=F2-200-150-40`).

But : une web app, utilisée surtout au téléphone, où l'on **colle le texte d'une commande Cardmarket** et où tout le reste se fait seul (répartition par détenteur, commissions, FDP, soldes dus, métriques), partagée entre R et Y, avec un accès lecteur pour des tiers, et qui **continue d'alimenter le Google Sheets**.

## 2. Objectifs / non-objectifs / anti-objectifs

**Objectifs**
- Saisir une commande en < 30 s depuis le téléphone (coller → vérifier → valider).
- Soldes dus à chaque personne toujours justes, sans formule bricolée.
- Métriques visibles dès l'ouverture.
- Historique complet (521 commandes depuis déc. 2024) importé.
- Google Sheets mis à jour automatiquement (copie, pas référence).

**Non-objectifs**
- Connexion directe à Cardmarket (API réservée aux pros) : on passe par le copier-coller.
- Gestion du stock / inventaire des cartes.
- Mettre à jour le bloc « À percevoir » de gauche de l'onglet Virements (formules à soustractions) : c'est l'app qui fait foi pour les soldes.

**Anti-objectifs** (échec même si « ça marche »)
- Un solde faux ou inexplicable : chaque solde doit pouvoir se détailler ligne par ligne.
- Une saisie plus lente que le Sheets.
- Une commande comptée deux fois.

## 3. Règles métier (données par Raf)

**Commande** : n° Cardmarket, acheteur, date (paiement), jeu, nb d'articles, **prix = total payé par l'acheteur**, FDP, livreur (R ou Y), remarque. **Bénéfice = prix − FDP** (= valeur des cartes ; aucune commission Cardmarket déduite).

**Comptes** (codes = premier mot du commentaire de la carte sur Cardmarket) :

| Code | Compte | Nature |
|---|---|---|
| rb | Raf (R) | associé |
| (vide) | Yoyo (Y) | associé — par défaut quand pas de commentaire, mais signalé « à vérifier » |
| ry | RY (pot commun) | uniquement les cartes Pokémon achetées ensemble par R et Y ; reste sur Cardmarket comme la cagnotte |
| — | Cagnotte R+Y | toutes les commissions + tout le bénéfice YGO ; l'argent reste sur Cardmarket, partagé 50/50 entre R et Y le jour où ils arrêtent |
| rv | RV | cartes achetées ensemble par Raf et Vico |
| lb | Lolo | ami |
| v | Vico | ami |
| co | Coco | ami |
| oa | Orel | ami |
| ma | Macron | ami |
| ju | Ju | ami |
| — | VB | propriétaire des cartes Magic |

Le commentaire peut contenir autre chose après le code (« rv HOLO », « v REVERSE ») : seul le premier mot compte. Code inconnu → ligne « à attribuer ».

**Par jeu**
- **PCG** : part de chaque compte = Σ (quantité × prix unitaire) de ses cartes. Somme des parts = bénéfice.
- **YGO** : tout le bénéfice va à la Cagnotte R+Y.
- **MTG** : tout le bénéfice appartient à un seul propriétaire (VB par défaut, modifiable par commande) ; R+Y ne touchent que la commission.

**Commissions** : chaque compte a un taux négocié, **y compris Raf et Yoyo sur leurs propres cartes** (ex. Raf PCG 15 %, cartes chères à 50 %/20 %) (ex. actuels : Coco 20 %, Macron 20 %, Orel 15 %, Vico 15 %, Ju 15 %, VB 15 %, Lolo 5 %). Le taux change avec le temps → stocké avec une **date d'effet** ; la commande prend le taux en vigueur à sa date. Le taux peut être **surchargé** sur une commande ou sur une carte précise (cartes chères à 50 %, 20 %, 25 %…). Part nette du compte = part × (1 − taux). Toute commission prélevée va à la **Cagnotte R+Y** : elle n'est jamais versée, reste sur Cardmarket, et l'app affiche sa valeur et la moitié revenant à chacun (R, Y).

**FDP** : les FDP sont avancés par le livreur → dus au livreur (R ou Y).

**Remboursement à l'acheteur** (ex. « Remboursement 0,03 € envoyé ») : retiré du compte RY, sauf indication contraire.

**Versements** (journal, remplace les soustractions en dur) : date, montant, type, libellé.
- *Part* : versement à un compte (ex. « PCG – Yoyo »).
- *FDP* : remboursement de FDP à R ou Y (« FDP – Raf »).
- *Achat* : réinvestissement en produits (« RA04 », « DUAD x2 »), non lié à un compte ; diminue l'argent restant sur Cardmarket.
- *Ajustement* : écriture de correction (sert au raccord avec l'historique).

**Solde dû à un compte** = Σ parts nettes − Σ versements « part » (+ ajustements). **FDP dus** = Σ FDP livrés − Σ versements « FDP ». Chaque solde est cliquable et se détaille ligne par ligne.

## 4. Approches envisagées

- **A. Page HTML unique + Supabase + script Google (retenue).** Même recette que SmartList : un `index.html` sur GitHub Pages, installable sur l'écran d'accueil ; Supabase pour données, connexion et rôles ; calculs en vues SQL ; Supabase notifie un script Google qui ajoute les lignes au Sheets. Rapide au téléphone, partage et mode lecteur propres, synchro en arrière-plan.
- B. Google Sheets comme seule base (via Apps Script). Moins de pièces, mais lent à 500+ lignes, pas de vraies connexions/lecteurs, risque d'écrasement à deux, formules fragiles conservées.
- C. Framework (React / Flutter web) + Supabase. Plus structuré mais étape de build et CI à maintenir ; surdimensionné et éloigné de l'existant.

Choix de Raf : **A** (validé le 2026-12-14).

## 5. Ce que l'utilisateur voit

Navigation par barre en bas (pouce) : **Tableau de bord · + Commande · Soldes · Historique**. Menu ⋯ : Comptes & taux, Versements, Import, Thème.

**Tableau de bord** (écran d'accueil)
- Bandeau : bénéfice du mois, nb commandes du mois, moyenne/jour, **solde Cardmarket** (le solde réel affiché sur le site, ex. 329,63 €, saisi d'un tap avec sa date de mise à jour ; l'app montre à côté le solde théorique = encaissé − versements − achats, et l'écart).
- Graphique bénéfice par mois, empilé par jeu.
- Répartition du bénéfice par compte (période choisie : mois / année / tout).
- Top acheteurs, meilleure commande, prix moyen par carte par jeu.
- Filtres : période, jeu.

**+ Commande**
```
[ Coller la commande ]  ← gros bouton, lit le presse-papier
#1311390072 · Taarak69 · 04/11/2026 · Pokémon
108 articles · 9,32 € − FDP 5,74 € = 3,58 €
Livreur : (R) Y
 rv  RV        1,82 €  15 %  → 1,55
 rb  Raf       0,91 €
 v   Vico      0,31 €  15 %  → 0,26
 ...
 ⚠ 1 carte sans commentaire → Yoyo (Smoochum 0,02 €)  [changer]
 Remboursement 0,03 € → RY
[ Valider ]
```
Variante (à faire en dernier, « on verra ») : un **favori magique** « CM → CMGestion » qui, lancé sur la page de commande Cardmarket déjà ouverte, envoie son texte à l'app (ouverture de l'app avec le texte dans l'ancre d'URL) — même lecture que le collage. Lire la commande à partir de sa seule URL est exclu (page derrière la connexion Cardmarket, interdit par leurs conditions). Saisie manuelle possible (formulaire court) si le collage échoue. Contrôle bloquant : Σ parts = bénéfice ; n° de commande déjà connu → refus.

**Soldes** : une carte par compte (part brute, commission, net, versé, reste dû) + FDP dus à R et Y. Bouton « Enregistrer un versement ».

**Historique** : liste des commandes (recherche acheteur / n°), détail, modification, suppression.

## 6. Comment c'est construit (décisions)

- **Front** : un `index.html` (HTML/CSS/JS sans build), style SmartList/nihongo, thème jour/nuit/auto, déployé sur GitHub Pages depuis le dépôt CMGestion. Graphiques en SVG faits main ou une petite lib via CDN.
- **Données** : un nouveau projet Supabase. Tables : `accounts` (code, nom, nature), `rates` (compte, taux, date_effet), `orders`, `order_lines` (carte, qté, prix unitaire, compte, taux surchargé), `allocations` (commande × compte : part, taux, commission, net — figées à la validation), `payments`, `profiles` (rôle). Vues SQL pour soldes et métriques.
- **Rôles** : `editor` (R, Y) tout faire ; `reader` voit tout (tableau de bord, soldes, historique) en lecture seule, sans bouton de saisie. Connexion e-mail + mot de passe ou lien magique ; RLS sur toutes les tables.
- **Lecture du collage** : fait dans la page (JS). Repères du texte Cardmarket : « Vente #n », ligne suivante = acheteur, « Payée: » + date, « Frais de port », « Total », « Remboursement x € envoyé », en-tête « Pokémon Cartes (n) » / équivalent YGO/MTG pour le jeu, puis par carte `Nx Nom (SET n°)`, nom localisé optionnel, `#n°`, état, commentaire optionnel, prix `x,xx €`. Vérifié sur une vraie commande : 108 articles, 3,58 € retrouvés exactement.
- **Synchro Sheets** : un webhook de base Supabase sur **ajout, modification et suppression** dans `orders` et `payments` appelle un **Apps Script** (déployé en application web, protégé par un secret partagé). Il ajoute dans **Ventes** une ligne au format actuel (A–T : valeurs + mêmes formules que les lignes existantes, colonnes de parts J–S) et dans **Virements** une ligne du journal (L–N : date, montant, receveur). Chaque ligne du Sheets porte l'identifiant de l'app dans une **note** sur sa cellule A (Ventes) ou L (Virements), posée aussi sur les lignes historiques lors de l'import : modification = réécriture de la ligne trouvée par cette note ; suppression = **effacement du contenu** de la ligne (A–U) et non suppression de la ligne, car les tableaux de synthèse à droite de l'onglet Ventes (colonnes V et au-delà) partagent les mêmes lignes et seraient décalés. Ajout = après la dernière ligne remplie de la colonne A. Rejouer un même événement ne crée pas de doublon. En cas d'échec, l'app affiche « non synchronisé » avec un bouton « Renvoyer ».
- **Import de l'historique** : script ponctuel lisant `CM_GESTION.xlsx` → 521 commandes avec leurs parts telles qu'enregistrées dans les colonnes J–S, journal des virements (L–N) → `payments`. Puis écran de raccord : solde calculé vs « À percevoir » du Sheets par compte, avec création d'un *ajustement* pour aligner.

## 7. Laissé au constructeur

- Mise en page fine, couleurs, choix de la lib de graphiques.
- Détails de la lecture des collages YGO/MTG (à valider sur un exemple réel de chaque).
- Nommage SQL, découpage du JS.

## 8. Choix faits par Claude (à vérifier)

- Carte sans commentaire → Yoyo, avec alerte « oubli ? » avant validation.
- Taux figés sur la commande au moment de la validation (changer un taux ne réécrit pas le passé).
- Solde Cardmarket saisi à la main (Cardmarket ne le fournit pas autrement), comparé au solde théorique.
- Suppression dans le Sheets = ligne vidée plutôt que supprimée (protège les tableaux de synthèse).
- Historique importé avec les parts telles qu'enregistrées dans le Sheets, puis raccord des soldes par écritures d'ajustement.
