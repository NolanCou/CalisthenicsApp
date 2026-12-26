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

- **Gestionnaire de séances & Pool actif (Focus)** : 10 séances types fidèles à ta routine (avec vrais **circuits visuels** et tours répétés), modifiables librement tout en conservant l'adaptation automatique. Seuls **32 exercices** sont actifs par défaut pour te concentrer et progresser dessus ; les 38 autres restent en réserve, activables en 1 tap.
- **Compléments Abdos & Lancement libre** : ajoute un complément **Au feeling** (L-Sit, Dragon Flag, L-Sit barre/parallèles) ou **Circuit 30s / 10s** (7 stations dans ton ordre exact + chrono plein écran) en fin de séance ou après l'escalade. Lance librement n'importe quelle catégorie (Abdos, Front Lever, Équilibre au sol, Exploration/Test…).
- **100 % modulable, zéro blocage** : **glisse-dépose (drag & drop)** les jours de la semaine pour réorganiser ton planning, change la séance du jour en 1 tap, active le mode **Express 35 min** ou adapte tout au matériel de vacances.
- **Autorégulation tendineuse** : check-in pré-séance en 10 s (*Full Send / Standard / Protection*), feux tendineux sur 4 semaines (alerte dès 3 séances jaune/rouge consécutives), mini-log escalade 15 s et gestion du deload.
- **Double progression 2,5 kg** : validation stricte `Rep Clean` + `RPE ≤ 8,5`, paliers tempo/pause automatiques en cas de plateau, gammes d'échauffement et calculateur visuel de disques.
- **Statistiques & jalons fun** : heures cumulées (Street + Escalade), taux de propreté, tonnage lesté, temps isométrique, série active, top exercices, équivalents ludiques et badges à débloquer.
- **Mur des records séparé de la progression** : un onglet **Records** dédié aux seuls meilleurs PR stricts, et un onglet **Progrès** regroupant objectifs, courbes temporelles et historique complet des anciens records.
- **Suivi de la forme & juge vidéo strict adaptatif** : archive tes clips `.MOV` / `.MP4` localement, compare 2 tentatives côte à côte au ralenti et lance une vérification stricte dont le nombre d'images clés (**10 à 36 frames**) s'adapte automatiquement à la durée de chaque vidéo (démarrage direct rapide & anti-timeout).
- **Mobile-first & hors-ligne** : cibles tactiles ≥ 48 px, thèmes **Sombre sportif** et **Clair plein soleil** affinés, schémas SVG dédiés (échauffements, préhab & abdos), chronos repos, isométrique et intervalle `30s / 10s`.

## Structure épurée du dépôt

```text
CalisthenicsApp/
├── config/                 # Configurations Vite, Vitest, Playwright, ESLint et TS serveur
├── docs/                   # Guide utilisateur, déploiement et architecture détaillée
├── public/                 # Manifest PWA, Service Worker et icônes iOS
├── server/                 # Backend sécurisé (auth, coffre clé IA, config séances, analyse vidéo)
├── src/
│   ├── domain/             # Moteur métier 100 % pur (schémas Zod, templates, circuits, stats…)
│   ├── data/               # Catalogue (70 exercices standardisés) et profils matériel (dont Mode Vacances)
│   ├── lib/                # Synchronisation, audio/Wake Lock, extraction vidéo adaptative, coffre vidéo local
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
