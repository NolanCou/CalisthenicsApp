# Apex Calisthenics

Application web progressive (PWA) mobile-first de programmation, de suivi de performance et de coaching multimodal dédiée au **Streetlifting**, au **Calisthenics** et à l'**escalade de bloc**.

## Objectif

Concilier un entraînement de force lestée, des figures isométriques exigeantes (Planche, Handstand / HSPU, Muscle-Up) et de l'escalade impose de gérer la fatigue croisée, l'adaptation au matériel disponible et l'évolution continue des cycles. **Apex Calisthenics** est un projet d'ingénierie personnel conçu pour offrir un outil de terrain fiable, rapide hors connexion et strictement modulaire.

## Principes d'ingénierie & architecture

- **Moteur métier découplé (`src/domain/`)** : toute la logique de programmation (cycles flexibles sous contraintes, progression, autorégulation tendineuse, substitution d'exercices, statistiques) est isolée en fonctions TypeScript pures, sans dépendance UI, base de données ni serveur.
- **Typage strict & contrats partagés** : TypeScript `strict: true` côté client et serveur avec schémas **Zod** comme source de vérité unique entre interface, persistance, import/export JSON, API REST et sorties structurées d'IA.
- **Conception *offline-first* & mobile** : cache persistant, Service Worker applicatif, interactions tactiles pensées pour le téléphone (thèmes sombre et clair plein soleil, schémas vectoriels SVG, chronos audio et maintien d'écran).
- **IA multimodale résiliente & *Human-in-the-Loop*** : extraction locale adaptative d'images clés côté client pour l'analyse vidéo (sans transiter la vidéo brute vers le serveur), journalisation par dictée/texte libre, repli multi-modèles côté serveur et validation explicite des propositions avant application.
- **Sécurité déclarative & pyramide de tests** : isolation des données par propriétaire côté règles Firestore, coffre serveur pour les secrets, analyse statique, tests unitaires métier (Vitest) et tests bout-en-bout mobile (Playwright) exécutés en CI.

## Stack & organisation

**Stack** : TypeScript strict · React 19 · Vite · Tailwind CSS · Zod · Express (Node.js 22) · Firebase Auth / Firestore · Google GenAI · Cloud Run · Vitest & Playwright.

```text
CalisthenicsApp/
├── .github/        # Intégration continue (GitHub Actions)
├── config/         # Vite, Vitest, Playwright, ESLint, TS serveur & .env.example
├── docs/           # Architecture globale, guide d'utilisation & déploiement
├── firebase/       # Config Firebase, schéma Firestore & règles de sécurité
├── public/         # Manifest PWA, Service Worker & icônes mobiles
├── server/         # API Express (auth par jeton, coffre clé API, routes IA)
├── src/
│   ├── domain/     # Moteur métier pur & contrats Zod
│   ├── data/       # Catalogue standardisé & profils matériel
│   ├── lib/        # Persistance offline, audio/Wake Lock & pipeline vidéo local
│   ├── components/ # Composants UI modulaires (workout, planning, analytics, coach, ui)
│   └── pages/      # Vues principales (Entraînement, Setup, Progrès, Coach IA)
└── tests/          # Tests unitaires (Vitest) & E2E mobile (Playwright)
```

## Documentation

| Document | Contenu |
| --- | --- |
| [Architecture](./docs/ARCHITECTURE.md) | Grands axes techniques, choix d'architecture, pipeline vidéo et sécurité |
| [Guide d'utilisation](./docs/USER_GUIDE.md) | Parcours utilisateur des 4 onglets |
| [Installation & Déploiement](./docs/SETUP_DEPLOY.md) | Configuration locale, installation mobile et mise en ligne |

## Développement & vérifications

```bash
bun install                       # Installer les dépendances
cp config/.env.example .env.local # Optionnel : clé IA pour test local
npm run dev                       # Serveur Vite (proxy /api -> :8080)
npm run dev:server                # Backend Express compilé sur :8080

npm run typecheck                 # TypeScript strict (client + serveur)
npm run lint                      # ESLint (code + règles de sécurité Firestore)
npm test                          # Tests unitaires (Vitest)
npm run build                     # Build client + serveur
npm run test:e2e                  # Tests E2E mobile (Playwright)
```
