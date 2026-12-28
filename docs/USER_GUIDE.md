# Guide d'utilisation — Apex Calisthenics

L'application est organisée autour de **4 onglets** conçus pour une navigation mobile rapide : **Entraînement · Setup · Progrès · Coach IA**.

---

## 1. Onglet **Setup** (programmation & adaptation)

Tout ce qui structure la programmation est regroupé en 4 sous-vues :
- **Cycle** : planificateur flexible de **3 à 28 jours** (raccourcis `7 j`, `10 j`, `14 j`, barre d'accès rapide horizontale et ajustement `−/+`) avec **glisser-déposer par insertion** via la poignée gauche (glisse un jour entre deux autres avec ligne d'insertion animée, place *Escalade*, *Repos*, *Indispo*, ancre *Aujourd'hui* ou optimise automatiquement). Le cycle reste volontairement sur une **base stable** jusqu'à action explicite :
  - **`Actualiser selon perfs`** : ouvre un aperçu détaillé avec cases à cocher pour choisir quelles évolutions appliquer (charge `+2,5 kg` / recalibrage `% 1RM`, temps/reps ou passage à la variante supérieure),
  - **`Option Deload`** (proposée automatiquement quand la décharge ou ≥ 2 alertes tendineuses sont détectées) : volume `-40 %` et intensité `-15 %`,
  - **`Revenir au cycle précédent`** : retour en arrière glissant d'une étape (si tu valides une nouvelle base après une semaine, celle-ci devient la référence la plus récente).
- **Séances** : **gestionnaire structurel & Focus Pool**. Regroupe les 10 séances types et tes créations personnalisées (jusqu'à 30 séances : blocs classiques, circuits par tours et intervalles `30s / 10s`). L'éditeur met à jour automatiquement le **nom court** affiché dans `Entraînement` et le cycle (modifiable manuellement avec bouton **`Auto`**), et se concentre sur la **structure** (exercices, ordre par **glisser-déposer par insertion**, circuits unifiés via **`+ Rejoindre`**, séries, repos, bascule **`Variante auto` / `Exo fixe`** pour les familles de figures et intensité **`% 1RM`** sur le lesté avec aperçu en kg), sans encombrer avec les reps ou charges fixes. Intègre n'importe quelle séance dans le cycle via **`+ Cycle`**, sollicite **`Adapter avec IA`**, et gère la source unique des exercices **Actifs** (32 par défaut) vs **En réserve** (38 autres, activables en 1 tap).
- **Forme** : **check-in pré-séance rapide** (énergie + 4 voyants tendineux), **mini-log escalade** (avec raccourcis pour enchaîner un **complément abdos**) et gestion de la semaine de **décharge (Deload)**.
- **Matos** : sélection du bloc actif (*Planche & HSPU*, *Streetlifting*, *Équilibré*, *Pic / Test 1RM*) et du profil matériel (*Salle Street*, *Parc*, *Maison*, *Vacances — Barre seule / Aucun matériel*, ou profil personnalisé).

Un bandeau **Aujourd'hui** en haut de l'écran affiche le jour du cycle (`Jour X/N`), l'état de la base (`Base stable` / `Deload`) et permet de lancer directement la séance prévue.

---

## 2. Onglet **Entraînement** (guidé, circuits visuels, dictée IA)

1. **Écran de lancement** : affiche le jour du cycle, la base active (`Base #N` / `Deload actif`), un badge de rappel si une séance a déjà été enregistrée aujourd'hui, le nombre d'exercices et la durée estimée. Toute modification enregistrée dans **Setup → Séances** se reflète immédiatement ici. Il permet de :
   - démarrer la séance prévue en 1 tap (directement sur le 1er exercice principal après le résumé de **zone d'échauffement**),
   - **dicter ou écrire librement ta séance à l'IA** (`Dicter / Logger par IA`) : le bouton **`Dicter`** enregistre l'audio directement (compatible iPhone), transcrit en français et déduit la séance réellement effectuée. Avant de valider, tu peux **modifier librement** le titre, le type, la durée, le ressenti, remplacer/ajouter/retirer des exercices et ajuster chaque série (lest, reps/secondes, `Clean`/`No-rep`, RPE), puis choisir **`Valider et enregistrer`**, **`Ouvrir et modifier dans la séance`** ou **`Ajouter au gestionnaire de séances`** (hors cycle),
   - activer le mode **Express (~40 min)** pour une séance condensée,
   - choisir une séance via le sélecteur unifié (**`Mon cycle`** ou **`Toutes`** pour accéder aux séances libres : *Abdos 30/10*, *Abdos Feeling*, *Lesté Top Set*, *Front Lever*, *Équilibre HS*, *Libre / Test*, ou séances personnalisées),
   - ajouter un **complément abdos** (*Feeling* ou *Circuit 30/10*) en fin de séance,
   - visualiser la **zone d'échauffement** regroupée (détail dépliable à la demande) et les **blocs Circuit** unifiés avec les stations `A / B / C / D…`.
2. **Mode actif (1 exercice à la fois)** :
   - Barre supérieure compacte avec **chrono en direct (`mm:ss`)**, progression `X/Y séries`, `% Rep Clean` et bouton **Terminer**.
   - **Bandeau Zone d'échauffement** au-dessus du rail d'exercices : rappelle les zones à mobiliser avec validation en 1 tap (`Valider échauff.`) et guides dépliables.
   - **Bandeau Circuit** lorsqu'un exercice fait partie d'un circuit : tour en cours (`Tour X / N`), pastilles de stations cliquables, passage rapide à la station suivante, et pour le **Circuit Abdos `30s / 10s`**, accès au **chrono plein écran `30s / 10s`** (bips audio, maintien d'écran et validation automatique des séries).
   - **Navigation fluide** : rail d'exercices principaux, boutons *Précédent / Suivant* et **glissement horizontal au doigt** (swipe) sur la carte active, plus bouton **`+ Exo`** (filtré par défaut sur le **Focus Pool**, avec bascule vers les **70 exercices** du catalogue).
   - Validation rapide avec retour haptique discret, bouton **`Tout cocher / Tout décocher`** pour les séries de travail, et saisie directe au clavier numérique ou via `−/+` sur les répétitions, secondes et charges de lest.
   - Badges contextuels (`Deload`, `% 1RM`, `Variante auto`), accès rapide à **`Guide & Schéma`** (nom standardisé, schéma SVG 2 étapes y compris échauffements, préhab et abdos, lien démo vidéo, checklist *Rep Clean*) et **`Changer`** (clips récents, analyse IA, swap, bascule **Actif / En réserve** dans le Focus Pool, retrait du jour).
   - **Chronos intégrés** : repos automatique, maintien isométrique et intervalle `30s / 10s`.
3. **Bilan de fin de séance** : résumé chiffré, durée éditable au clavier ou via raccourcis, bouton **`Dicter à l'IA ce que j'ai fait`**, difficulté perçue globale et notes vocales. Une fois enregistrée, le bouton **`Modifier cette séance`** permet de la rouvrir et la corriger sans créer de doublon.

---

## 3. Onglet **Progrès** (5 sous-vues)

- **Stats** : heures cumulées (Street + Escalade), volume de séances, série active, `% Rep Clean`, tonnage lesté, temps isométrique cumulé, **équivalents ludiques**, répartition par famille, top exercices et **badges**.
- **Records** : **Mur des meilleurs records** uniquement (1 carte par discipline, `% PDC` sur le lesté, sélecteur d'exercice avec **barre de recherche**).
- **Progrès** : barres de progression vers les 5 objectifs (6 mois / 1 an + bascule **Réalistes / Stretch**), courbes e1RM / `% PDC` / tenues statiques, **historique complet des anciens records** (filtres et écarts de progression) et grille de feux tendineux sur 4 semaines (1 colonne max par jour).
- **Forme** : coffre local des 15 clips vidéo les plus récents (sélecteur d'exercice avec **barre de recherche**), courbe de score technique, enregistrement rapide et **comparateur vidéo Avant / Après au ralenti (`0,25× / 0,5× / 1×`)**.
- **Outils** : calculateur visuel de ceinture & disques `2,5 kg`, suivi du poids de corps et Export / Import JSON.

---

## 4. Onglet **Coach IA**

- **Coach Chat** : échange contextuel (incluant le cycle actif, les séances types et le Focus Pool) générant des propositions structurées applicables ou annulables en 1 tap (`Appliquer / Annuler`).
- **Analyse Vidéo** : **barre de recherche d'exercice** (insensible aux accents + raccourcis 1 tap), rappel dépliable des **critères officiels vérifiés** (Dips 90° / humérus parallèle au sol, traction menton au-dessus de la barre, Muscle-Up symétrique, figures statiques bras tendus), cadrage optionnel **Début / Fin** de l'extrait, extraction locale en **2 passes sensible au mouvement** (12 à 36 images clés ciblant les transitions et points bas/hauts avec barre de progression), zoom **plein écran** des images, compteur de temps écoulé, bouton **`Réessayer l'analyse`** en 1 tap et archivage automatique dans **Progrès → Forme**.
- **Bilan & Réglages** : bilan de fin de cycle, profil, thème **Sombre / Plein soleil**, **coffre privé** pour la clé API et options de gestion des données (les vidéos, séances, records et la clé API sont conservés par défaut entre les mises à jour).
