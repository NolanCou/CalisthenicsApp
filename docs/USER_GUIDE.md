# Guide d'utilisation — Apex Calisthenics

L'application est organisée autour de **4 onglets** conçus pour une navigation mobile rapide : **Entraînement · Setup · Progrès · Coach IA**.

---

## 1. Onglet **Setup** (programmation & adaptation)

Tout ce qui structure la semaine est regroupé en 4 sous-vues :
- **Semaine** : planning interactif sur 7 jours avec **glisser-déposer (drag & drop)** via la poignée gauche pour réorganiser l'ordre des séances (ou au tap pour échanger un jour, marquer une séance d'*Escalade*, une indisponibilité ou rééquilibrer automatiquement la semaine), ainsi que le toggle **Bonus #6**.
- **Séances** : **gestionnaire de séances & Focus Pool**. Regroupe les 10 séances types (blocs classiques, circuits par tours et intervalles `30s / 10s`), permet de modifier l'ordre, les séries, répétitions et temps de repos, de créer ou dupliquer des séances personnalisées, et de définir les exercices **Actifs** (32 par défaut) vs **En réserve** (38 autres, activables en 1 tap).
- **Forme** : **check-in pré-séance rapide** (énergie + 4 voyants tendineux), **mini-log escalade** (avec raccourcis pour enchaîner un **complément abdos**) et gestion de la semaine de **décharge (Deload)**.
- **Matos** : sélection du bloc actif (*Planche & HSPU*, *Streetlifting*, *Équilibré*, *Pic / Test 1RM*) et du profil matériel (*Salle Street*, *Parc*, *Maison*, *Vacances — Barre seule / Aucun matériel*, ou profil personnalisé).

Un bandeau **Aujourd'hui** en haut de l'écran permet à tout moment de lancer directement la séance prévue.

---

## 2. Onglet **Entraînement** (guidé, circuits visuels, lancement libre)

1. **Écran de lancement** : affiche la **phase active**, la séance prévue dans le Setup, le nombre d'exercices et la durée estimée. Il permet de :
   - démarrer la séance prévue en 1 tap,
   - activer le mode **Express (~40 min)** pour une séance condensée,
   - sélectionner librement **n'importe quelle séance ou catégorie** (*Pull & MU*, *Push #1*, *Push #2*, *Bonus #6*, *Abdos 30/10*, *Abdos Feeling*, *Lesté Top Set*, *Front Lever*, *Équilibre HS*, *Libre / Test*, ou séances personnalisées),
   - ajouter un **complément abdos** (*Feeling* ou *Circuit 30/10*) en fin de séance,
   - visualiser les **blocs Circuit** encadrés avec le nombre de tours et les stations `A / B / C / D…`.
2. **Mode actif (1 exercice à la fois)** :
   - Barre supérieure compacte avec **chrono en direct (`mm:ss`)**, progression `X/Y séries`, `% Rep Clean` et bouton **Terminer**.
   - **Bandeau Circuit** lorsqu'un exercice fait partie d'un circuit : tour en cours (`Tour X / N`), pastilles de stations cliquables, passage rapide à la station suivante, et pour le **Circuit Abdos `30s / 10s`**, accès au **chrono plein écran `30s / 10s`** (bips audio, maintien d'écran et validation automatique des séries).
   - **Rail d'exercices** en haut + bouton **`+ Exo`** (filtré par défaut sur le **Focus Pool**, avec bascule vers les **70 exercices** du catalogue).
   - Accès rapide à **`Guide & Schéma`** (nom standardisé, schéma SVG 2 étapes y compris échauffements, préhab et abdos, lien démo vidéo, checklist *Rep Clean*) et **`Changer`** (clips récents, analyse IA, swap, retrait du jour).
   - **Chronos intégrés** : repos automatique, maintien isométrique et intervalle `30s / 10s`.
3. **Bilan de fin de séance** : résumé chiffré, durée réelle, difficulté perçue, retour par exercice, notes vocales et raccourcis pour enchaîner un **complément abdos**.

---

## 3. Onglet **Progrès** (5 sous-vues)

- **Stats** : heures cumulées (Street + Escalade), volume de séances, série active, `% Rep Clean`, tonnage lesté, temps isométrique cumulé, **équivalents ludiques**, répartition par famille, top exercices et **badges**.
- **Records** : **Mur des meilleurs records** uniquement (1 carte par discipline, `% PDC` sur le lesté, sans mélange avec les anciennes marques).
- **Progrès** : barres de progression vers les 5 objectifs (6 mois / 1 an + bascule **Réalistes / Stretch**), courbes e1RM / `% PDC` / tenues statiques, **historique complet des anciens records** (filtres et écarts de progression) et grille de feux tendineux sur 4 semaines (1 colonne max par jour).
- **Forme** : coffre local des 15 clips vidéo les plus récents, courbe de score technique, enregistrement rapide et **comparateur vidéo Avant / Après au ralenti (`0,25× / 0,5× / 1×`)**.
- **Outils** : calculateur visuel de ceinture & disques `2,5 kg`, suivi du poids de corps et Export / Import JSON.

---

## 4. Onglet **Coach IA**

- **Coach Chat** : échange contextuel générant des propositions structurées applicables ou annulables en 1 tap (`Appliquer / Annuler`).
- **Analyse Vidéo** : traitement local de fichiers `.MOV` / `.MP4` avec extraction **adaptative de 10 à 36 images clés** selon la durée du clip, juge technique strict référençant les timestamps (`#k · X.Xs`), champ *Point à vérifier* et archivage automatique dans **Progrès → Forme**.
- **Bilan & Réglages** : bilan de fin de cycle, préférences exercices, profil, thème **Sombre / Plein soleil**, **coffre privé** pour la clé API et options de gestion des données (les vidéos, séances, records et la clé API sont conservés par défaut entre les mises à jour).
