# Apex Calisthenics

Application web progressive (PWA) mobile-first conçue comme projet personnel pour planifier, suivre et analyser ses entraînements sportifs au quotidien.

## Fonctionnalités

- **Planification par cycles** : organisation de cycles d'entraînement flexibles, réorganisation par glisser-déposer, gestion des séances types et des exercices.
- **Suivi de séance en direct** : interface mobile tactile (mode sombre et mode clair), chronomètres intégrés, validation rapide des séries et saisie numérique adaptée au téléphone.
- **Progression & historique** : actualisation des cibles à la demande selon les performances enregistrées, option de décharge, retour rapide à la base précédente, graphiques d'évolution et records personnels.
- **Journalisation & analyse assistées par IA** : dictée/saisie libre pour enregistrer une séance, coach conversationnel avec propositions validables avant application, et analyse technique de clips vidéo côté serveur.
- **Usage hors connexion** : installation sur l'écran d'accueil (PWA), mise en cache locale, sauvegarde locale de clips et export/import JSON.

## Stack technique

- **Frontend** : React 19, TypeScript (strict), Vite, Tailwind CSS, Recharts, Lucide React
- **Backend** : Node.js 22, Express, Google GenAI SDK (`@google/genai`)
- **Authentification & données** : Firebase Auth, Cloud Firestore (cache persistant)
- **Validation & qualité** : Zod, ESLint, Vitest, Playwright, GitHub Actions
- **Déploiement** : Google Cloud Run

## Structure du projet

```text
├── .github/        # Pipeline CI (GitHub Actions)
├── config/         # Configuration Vite, Vitest, Playwright, ESLint et TS serveur
├── docs/           # Documentation complémentaire
├── firebase/       # Configuration Firebase, schémas et règles de sécurité
├── public/         # Manifest PWA, Service Worker et icônes
├── server/         # API Express et services IA
├── src/
│   ├── domain/     # Logique métier pure et schémas Zod
│   ├── data/       # Données statiques de référence
│   ├── lib/        # Services client, état global et utilitaires
│   ├── components/ # Composants UI modulaires
│   └── pages/      # Écrans principaux
└── tests/          # Tests unitaires et E2E mobile
```

## Installation locale

```bash
bun install
cp config/.env.example .env.local # Optionnel : clé API pour tester les fonctions IA
npm run dev                       # Frontend Vite (proxy /api -> localhost:8080)
npm run dev:server                # Backend Express compilé sur http://localhost:8080
```

## Scripts disponibles

| Commande | Description |
| --- | --- |
| `npm run typecheck` | Vérification TypeScript client et serveur |
| `npm run lint` | Lint TypeScript et règles de sécurité Firestore |
| `npm test` | Tests unitaires (Vitest) |
| `npm run build` | Build de production (`dist/` et `dist-server/`) |
| `npm run test:e2e` | Tests bout-en-bout mobile (Playwright) |

## Documentation

- [Architecture](./docs/ARCHITECTURE.md)
- [Guide d'utilisation](./docs/USER_GUIDE.md)
- [Installation et déploiement](./docs/SETUP_DEPLOY.md)
