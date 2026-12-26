# Apex Calisthenics — Streetlifting · Calisthenics · Escalade PWA

Application Web Progressive (PWA) mobile-first conçue pour piloter ton entraînement **Streetlifting**, **Calisthenics** (Planche, Handstand / HSPU, Muscle-Up, Front Lever contrôlé en Bonus #6) et **Escalade (bloc)** — sans rigidité inutile, avec statistiques cumulées, replanification dynamique et suivi vidéo de la forme.

## Documentation

| Guide | Contenu |
| --- | --- |
| [Guide d'utilisation](./docs/USER_GUIDE.md) | Routine quotidienne, séance modulable (changer la séance du jour, mode Express, ajout/suppression d'exercices), stats fun, suivi forme & comparateur vidéo Avant/Après |
| [Installation & Déploiement](./docs/SETUP_DEPLOY.md) | Clés API (coffre privé), installation sur l'écran d'accueil iPhone, dev local, CI & mise en ligne |
| [Architecture](./docs/ARCHITECTURE.md) | Arborescence complète, moteur métier pur, modèle de données, routes IA & stockage vidéo local |
| [Guide Agents IA](./AGENTS.md) | Règles invariantes et playbooks pour faire évoluer le projet sans régression |

## Points forts

- **100 % modulable, zéro blocage** : change la séance du jour en 1 tap et laisse la semaine se rééquilibrer automatiquement (respect 48–72 h entre les gros Push et protection du tirage après bloc dévers). Ajoute ou retire des exercices/séries à la volée, ou active le mode **Express 35 min**.
- **Autorégulation tendineuse** : check-in pré-séance en 10 s (*Full Send / Standard / Protection*), feux tendineux sur 4 semaines (alerte dès 3 séances jaune/rouge consécutives), mini-log escalade 15 s et gestion du deload.
- **Double progression 2,5 kg** : validation stricte `Rep Clean` + `RPE ≤ 8,5`, paliers tempo/pause automatiques en cas de plateau, gammes d'échauffement et calculateur visuel de disques.
- **Statistiques & jalons fun** : heures cumulées (Street + Escalade), taux de propreté, tonnage lesté, temps isométrique, série active, top exercices, équivalents ludiques (voitures soulevées, tours Eiffel grimpées…) et badges à débloquer.
- **Mur des records séparé de la progression** : un onglet **Records** dédié aux seuls meilleurs PR stricts, et un onglet **Progrès** regroupant objectifs, courbes temporelles et historique complet des anciens records.
- **Suivi de la forme & juge vidéo strict** : archive tes clips `.MOV` / `.MP4` localement sur ton appareil, compare 2 tentatives côte à côte au ralenti (`0.25×` / `0.5×` / `1×`), suis ton score de forme et lance une vérification stricte (jusqu'à 20 images clés haute netteté, garde-fou anti-faux-positif).
- **Mobile-first & hors-ligne** : cibles tactiles ≥ 48 px (mains magnésiées), thème sombre sportif + mode clair plein soleil, schémas SVG dédiés (y compris échauffements & préhab), chronos repos et isométrique.

## Structure épurée du dépôt

```text
CalisthenicsApp/
├── config/                 # Configurations Vite, Vitest, Playwright, ESLint et TS serveur
├── docs/                   # Guide utilisateur, déploiement et architecture détaillée
├── public/                 # Manifest PWA, Service Worker et icônes iOS
├── server/                 # Backend sécurisé (auth, coffre clé IA, analyse & comparaison vidéo)
├── src/
│   ├── domain/             # Moteur métier 100 % pur (schémas Zod, planning, stats, progression…)
│   ├── data/               # Catalogue (61 exercices standardisés) et profils matériel (dont Mode Vacances)
│   ├── lib/                # Synchronisation, audio/Wake Lock, extraction vidéo, coffre vidéo local
│   ├── components/         # Composants UI modulaires (workout, planning, analytics, coach, ui)
│   └── pages/              # Les 4 onglets (Entraînement, Setup, Progrès, Coach IA)
├── tests/                  # Tests unitaires (Vitest) et E2E iPhone 15 Pro (Playwright)
├── AGENTS.md / GEMINI.md   # Source de vérité pour les agents IA
├── firestore.rules         # Règles d'isolation strictes par utilisateur
└── server.js               # Point d'entrée Node.js production
```

## Commandes

```bash
bun install          # Installer toutes les dépendances
npm run dev          # Lancer le serveur de développement client
npm run typecheck    # Vérifier TypeScript strict (client + serveur)
npm run lint         # ESLint (TypeScript + règles de sécurité)
npm test             # Exécuter les tests unitaires du moteur métier
npm run build        # Compiler le bundle client + le serveur Node.js
npm run test:e2e     # Lancer les tests Playwright (viewport iPhone 15 Pro)
npm start            # Démarrer le serveur de production (PORT=8080)
```
