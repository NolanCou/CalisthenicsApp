# Guide d'utilisation — Apex Calisthenics

L'application est organisée en **4 onglets limpides** pensés pour t'accompagner sans jamais te surcharger : **Entraînement · Setup · Progrès · Coach IA**.

---

## 1. Onglet **Setup** (préparer & adapter sans contrainte)

Tout ce qui entoure ta programmation est regroupé en 4 sous-vues :
- **Semaine** : planning interactif 7 jours avec **glisser-déposer (drag & drop)** via la poignée à gauche pour réorganiser instantanément (ou touche un jour pour *Échanger*, marquer *Escalade* ou *Indispo*, ou rééquilibrer la semaine), plus le toggle **Bonus #6**.
- **Séances** : **Gestionnaire de séances & Pool actif (Focus)**. Retrouve tes 10 séances types (avec vrais **circuits** par tours ou en intervalle `30s / 10s`), modifie l'ordre/séries/reps/repos, crée ou duplique une séance perso, et choisis quels exercices restent **Actifs** (32 par défaut) vs **En réserve** (38 autres, activables en 1 tap).
- **Forme** : **Check-in 10 s** (énergie + 4 voyants tendineux), **mini-log escalade 15 s** (avec boutons directs pour enchaîner un **complément abdos**) et gestion de la **décharge (Deload)**.
- **Matos** : choix du bloc actif (*Planche & HSPU*, *Streetlifting*, *Équilibré*, *Pic / Test 1RM*) et du profil matériel (*Salle Street*, *Parc*, *Maison*, *Vacances — Barre seule / Aucun matériel*, ou profil perso).

Un bandeau **Aujourd'hui** en haut te permet à tout moment de toucher **Lancer →** pour démarrer directement la séance prévue.

---

## 2. Onglet **Entraînement** (guidé, circuits visuels, lancement libre)

1. **Écran de lancement clair** : tu vois en un coup d'œil la **phase active**, la séance prévue par ton Setup, le nombre d'exercices et la durée estimée. Tu peux :
   - toucher **Lancer l'entraînement** immédiatement,
   - activer le mode **Express (~40 min)** si tu es pressé,
   - choisir librement **n'importe quelle séance ou catégorie** (*Pull & MU*, *Push #1*, *Push #2*, *Bonus #6*, *Abdos 30/10*, *Abdos Feeling*, *Lesté Top Set*, *Front Lever*, *Équilibre HS*, *Libre / Test*, ou tes séances perso),
   - ajouter un **Complément abdos** (*Feeling* ou *Circuit 30/10*) en fin de séance,
   - visualiser les **blocs Circuit** encadrés avec le nombre de tours et les stations `A / B / C / D…`.
2. **Mode actif (1 exercice à la fois)** :
   - Barre supérieure compacte avec **chrono live (`mm:ss`)**, progression `X/Y séries`, `% Rep Clean` et bouton **Terminer**.
   - **Bandeau Circuit** quand tu es dans un circuit : tour actuel (`Tour X / N`), pastilles des stations cliquables, bouton *Station suivante →*, et pour le **Circuit Abdos 30s / 10s**, un bouton **Chrono 30s / 10s** plein écran (bips audio + maintien d'écran + validation auto).
   - **Rail d'exercices en haut** + **`+ Exo`** (filtré par défaut sur ton **Pool actif**, avec bascule vers les **70 exercices** du catalogue).
   - Boutons **`Guide & Schéma`** (nom standard, schéma SVG 2 étapes y compris échauffements/préhab/abdos, lien démo YouTube, checklist Rep Clean) et **`Changer`** (clips récents, analyse IA, swap, retrait du jour).
   - **Chronos intégrés** : repos auto, isométrique dédié et intervalle `30s / 10s`.
3. **Bilan de fin de séance** : résumé chiffré, durée réelle, difficulté, avis sur chaque exercice, notes vocales et boutons rapides pour enchaîner un **complément abdos**.

---

## 3. Onglet **Progrès** (5 sous-vues)

- **Stats** : heures cumulées (Street + Escalade), séances, série active, `% Rep Clean`, tonnage lesté, isométrie cumulée, **équivalents fun**, répartition, Top exercices et **badges**.
- **Records** : ton **Mur des meilleurs records** uniquement (1 carte par discipline, `% PDC` sur le lesté, zéro ancien record mélangé).
- **Progrès** : barres vers les 5 objectifs (6 mois / 1 an + toggle **Réalistes / Stretch**), courbes e1RM / `% PDC` / tenues statiques, **historique complet des anciens records** (filtres + écarts de progression) et feux tendineux 4 semaines (1 colonne max par jour).
- **Forme** : coffre local de tes 15 clips vidéo récents, courbe de score de forme, enregistrement rapide et **comparateur vidéo Avant / Après au ralenti (`0,25× / 0,5× / 1×`)**.
- **Outils** : calculateur visuel de ceinture & disques `2,5 kg`, suivi poids de corps et Export / Import JSON.

---

## 4. Onglet **Coach IA**

- **Coach Chat** avec propositions structurées (`Appliquer / Annuler`),
- **Analyse Vidéo** (`.MOV` / `.MP4` : extraction **adaptative de 10 à 36 images clés selon la durée de la vidéo**, juge strict anti-faux-positif qui cite les timestamps exacts `#k · X.Xs`, champ *Point à vérifier*), archivée automatiquement dans **Progrès → Forme**,
- **Bilan & Réglages** (bilan de cycle, préférences exercices, profil, thème **Sombre / Plein soleil** amélioré, **Coffre privé** de ta clé API et option manuelle protégée de remise à zéro si jamais tu en as besoin — sinon **toutes tes vidéos, séances, records et clé API sont strictement conservés**).
