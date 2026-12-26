# Apex Calisthenics

Application web progressive (PWA) mobile-first de suivi et de programmation pour le **Streetlifting**, le **Calisthenics** et l'**escalade de bloc**.

## Pourquoi ce projet

Combiner du streetlifting lesté (paliers de disques de `2,5 kg`), des figures techniques (Planche, Handstand / HSPU, Muscle-Up, Front Lever) et de l'escalade de bloc crée des contraintes qu'un carnet de musculation classique gère mal : fatigue tendineuse croisée entre les séances, validation stricte de l'amplitude, matériel variable selon le lieu et besoin de réorganiser la semaine sans perdre le fil.

**Apex Calisthenics** est un projet personnel développé en autonomie pour disposer d'un outil léger, rapide et directement utilisable sur iPhone à la salle, au parc ou en déplacement.

## Fonctionnalités principales

- **Programmation & modularité** : cycles flexibles de **3 à 28 jours** (1 semaine ou plus) réorganisables par glisser-déposer, modes **Auto-adaptatif**, **Manuel (fixe)** ou adaptation par le **Coach IA**, prise en compte des séances d'escalade, profils matériel (dont *Mode Vacances*), gestionnaire de séances (blocs classiques, circuits par tours, intervalles `30s / 10s`, lest cible) et *Focus Pool* unifié d'exercices actifs (32/70 par défaut).
- **Progression & prévention tendineuse** : double progression calibrée sur des paliers de `2,5 kg` (`Rep Clean` + `RPE`, paliers tempo/pause automatiques sur plateau), check-in pré-séance rapide, suivi articulaire sur 4 semaines (*Tendon Traffic Light*) et gestion du deload.
- **Interface séance mobile** : ergonomie pensée pour le téléphone (thèmes sombre et clair plein soleil, schémas vectoriels SVG, chronos repos / isométrique / `30s-10s` avec bips Web Audio API et Screen Wake Lock).
- **Suivi & analyse vidéo** : statistiques cumulées, mur des meilleurs records stricts séparé de l'historique de progression, coffre vidéo local (comparateur ralenti côte à côte via IndexedDB) et assistant d'analyse technique vidéo / adaptation de planning via l'API Gemini côté serveur.

## Stack & structure du dépôt

**Stack** : TypeScript strict · React 19 · Vite · Tailwind CSS · Zod · Express (Node.js 22) · Firebase Auth / Firestore · Cloud Run · Vitest & Playwright.

```text
CalisthenicsApp/
├── .github/        # Workflow d'intégration continue (GitHub Actions)
├── config/         # Configurations Vite, Vitest, Playwright, ESLint, TS serveur & .env.example
├── docs/           # Architecture globale, guide d'utilisation & déploiement
├── firebase/       # Configuration Web Firebase, schéma Firestore & règles de sécurité
├── public/         # Manifest PWA, Service Worker & icônes iOS
├── server/         # API Express (auth Bearer token, coffre clé API, routes IA Gemini)
├── src/
│   ├── domain/     # Moteur métier pur (règles d'entraînement, schémas Zod, stats)
│   ├── data/       # Catalogue de 70 exercices standardisés & profils matériel
│   ├── lib/        # Sync Firestore, audio/Wake Lock, extraction & coffre vidéo local
│   ├── components/ # Composants UI modulaires (workout, planning, analytics, coach, ui)
│   └── pages/      # Les 4 onglets (Entraînement, Setup, Progrès, Coach IA)
└── tests/          # Tests unitaires (Vitest) & E2E mobile (Playwright)
```

## Documentation

| Document | Contenu |
| --- | --- |
| [Architecture](./docs/ARCHITECTURE.md) | Grands axes de développement, choix techniques, pipeline vidéo et sécurité |
| [Guide d'utilisation](./docs/USER_GUIDE.md) | Fonctionnement des 4 onglets (Entraînement, Setup, Progrès, Coach IA) |
| [Installation & Déploiement](./docs/SETUP_DEPLOY.md) | Configuration locale, clés API, installation PWA sur iPhone et déploiement |

## Développement local & vérifications

```bash
bun install                       # Installer les dépendances
cp config/.env.example .env.local # Optionnel : GEMINI_API_KEY pour tester l'IA en local
npm run dev                       # Serveur de développement Vite (proxy /api -> :8080)
npm run dev:server                # Backend Express compilé sur http://localhost:8080

npm run typecheck                 # TypeScript strict (client + serveur)
npm run lint                      # ESLint (TypeScript + règles Firestore)
npm test                          # Tests unitaires Vitest
npm run build                     # Build de production (dist/ + dist-server/)
npm run test:e2e                  # Tests E2E Playwright (viewport iPhone 15 Pro)
```
