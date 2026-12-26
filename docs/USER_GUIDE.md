# Guide d'utilisation — Apex Calisthenics

L'application est organisée autour de **4 onglets** conçus pour une navigation mobile rapide : **Entraînement · Setup · Progrès · Coach IA**.

---

## 1. Onglet **Setup** (programmation & adaptation)

Tout ce qui structure la programmation est regroupé en 4 sous-vues :
- **Cycle** : planificateur flexible de **3 à 28 jours** (raccourcis `7 j`, `10 j`, `14 j` ou ajustement `−/+`) avec **glisser-déposer par insertion** via la poignée gauche (glisse un jour entre deux autres avec ligne d'insertion animée, ou utilise *Monter / Descendre* au tap, place *Escalade*, *Repos*, *Indispo*, ancre *Aujourd'hui* ou optimise automatiquement). Permet de basculer entre **Auto-adaptatif** (progression + fatigue/deload), **Manuel (fixe)** (suit exactement les réglages des séances types) et **Coach IA** pour adapter le cycle à la demande.
- **Séances** : **gestionnaire de séances & Focus Pool**. Regroupe les 10 séances types et les créations personnalisées (jusqu'à 30 séances : blocs classiques, circuits par tours et intervalles `30s / 10s`), permet d'éditer durée, séries, répétitions, **lest cible (`kg`)** et repos avec saisie tactile adaptée au clavier iPhone, affiche les **zones d'échauffement** de chaque séance, intègre n'importe quelle séance dans le cycle via **`+ Cycle`**, sollicite **`Adapter avec IA`**, et gère la source unique des exercices **Actifs** (32 par défaut) vs **En réserve** (38 autres, activables en 1 tap).
- **Forme** : **check-in pré-séance rapide** (énergie + 4 voyants tendineux), **mini-log escalade** (avec raccourcis pour enchaîner un **complément abdos**) et gestion de la semaine de **décharge (Deload)**.
- **Matos** : sélection du bloc actif (*Planche & HSPU*, *Streetlifting*, *Équilibré*, *Pic / Test 1RM*) et du profil matériel (*Salle Street*, *Parc*, *Maison*, *Vacances — Barre seule / Aucun matériel*, ou profil personnalisé).

Un bandeau **Aujourd'hui** en haut de l'écran affiche le jour du cycle (`Jour X/N`), le mode (`Auto` / `Manuel`) et permet de lancer directement la séance prévue.

---

## 2. Onglet **Entraînement** (guidé, circuits visuels, dictée IA)

1. **Écran de lancement** : affiche le jour du cycle, la phase active, le mode (`Auto` / `Manuel`), le nombre d'exercices et la durée estimée. Il permet de :
   - démarrer la séance prévue en 1 tap (directement sur le 1er exercice principal après le résumé de **zone d'échauffement**),
   - **dicter ou écrire librement ta séance à l'IA** (`Dicter / Logger par IA`) : l'IA déduit automatiquement quelle séance a réellement été effectuée (même différente de celle lancée) et pré-remplit les séries/charges,
   - activer le mode **Express (~40 min)** pour une séance condensée,
   - choisir une séance via le sélecteur unifié (**`Mon cycle`** ou **`Toutes`** pour accéder aux séances libres : *Abdos 30/10*, *Abdos Feeling*, *Lesté Top Set*, *Front Lever*, *Équilibre HS*, *Libre / Test*, ou séances personnalisées),
   - ajouter un **complément abdos** (*Feeling* ou *Circuit 30/10*) en fin de séance,
   - visualiser la **zone d'échauffement** regroupée (détail dépliable à la demande) et les **blocs Circuit** encadrés avec les stations `A / B / C / D…`.
2. **Mode actif (1 exercice à la fois)** :
   - Barre supérieure compacte avec **chrono en direct (`mm:ss`)**, progression `X/Y séries`, `% Rep Clean` et bouton **Terminer**.
   - **Bandeau Zone d'échauffement** au-dessus du rail d'exercices : rappelle les zones à mobiliser avec validation en 1 tap (`Valider échauff.`) et guides dépliables.
   - **Bandeau Circuit** lorsqu'un exercice fait partie d'un circuit : tour en cours (`Tour X / N`), pastilles de stations cliquables, passage rapide à la station suivante, et pour le **Circuit Abdos `30s / 10s`**, accès au **chrono plein écran `30s / 10s`** (bips audio, maintien d'écran et validation automatique des séries).
   - **Rail d'exercices** principaux + bouton **`+ Exo`** (filtré par défaut sur le **Focus Pool**, avec bascule vers les **70 exercices** du catalogue).
   - Saisie directe au clavier numérique ou via `−/+` sur les répétitions, secondes et charges de lest.
   - Accès rapide à **`Guide & Schéma`** (nom standardisé, schéma SVG 2 étapes y compris échauffements, préhab et abdos, lien démo vidéo, checklist *Rep Clean*) et **`Changer`** (clips récents, analyse IA, swap, bascule **Actif / En réserve** dans le Focus Pool, retrait du jour).
   - **Chronos intégrés** : repos automatique, maintien isométrique et intervalle `30s / 10s`.
3. **Bilan de fin de séance** : résumé chiffré, durée éditable au clavier ou via raccourcis, bouton **`Dicter à l'IA ce que j'ai fait`**, difficulté perçue globale et notes vocales.

---

## 3. Onglet **Progrès** (5 sous-vues)

- **Stats** : heures cumulées (Street + Escalade), volume de séances, série active, `% Rep Clean`, tonnage lesté, temps isométrique cumulé, **équivalents ludiques**, répartition par famille, top exercices et **badges**.
- **Records** : **Mur des meilleurs records** uniquement (1 carte par discipline, `% PDC` sur le lesté, sans mélange avec les anciennes marques).
- **Progrès** : barres de progression vers les 5 objectifs (6 mois / 1 an + bascule **Réalistes / Stretch**), courbes e1RM / `% PDC` / tenues statiques, **historique complet des anciens records** (filtres et écarts de progression) et grille de feux tendineux sur 4 semaines (1 colonne max par jour).
- **Forme** : coffre local des 15 clips vidéo les plus récents, courbe de score technique, enregistrement rapide et **comparateur vidéo Avant / Après au ralenti (`0,25× / 0,5× / 1×`)**.
- **Outils** : calculateur visuel de ceinture & disques `2,5 kg`, suivi du poids de corps et Export / Import JSON.

---

## 4. Onglet **Coach IA**

- **Coach Chat** : échange contextuel (incluant le cycle actif, les séances types et le Focus Pool) générant des propositions structurées applicables ou annulables en 1 tap (`Appliquer / Annuler`).
- **Analyse Vidéo** : traitement local de fichiers `.MOV` / `.MP4` avec extraction **adaptative de 10 à 36 images clés** selon la durée du clip, juge technique strict référençant les timestamps (`#k · X.Xs`), champ *Point à vérifier* et archivage automatique dans **Progrès → Forme**.
- **Bilan & Réglages** : bilan de fin de cycle, profil, thème **Sombre / Plein soleil**, **coffre privé** pour la clé API et options de gestion des données (les vidéos, séances, records et la clé API sont conservés par défaut entre les mises à jour).
