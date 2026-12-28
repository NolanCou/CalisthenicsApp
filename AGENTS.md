# AGENTS.md — Architecture et conventions du dépôt

Ce dépôt héberge **Apex Calisthenics**, une PWA mobile-first de suivi et de programmation **Streetlifting / Calisthenics / Escalade (bloc)**. Ce fichier documente la carte exacte du projet, les commandes de vérification et les invariants techniques à respecter lors de toute évolution.

## Carte du dépôt

```text
├── AGENTS.md                        # Conventions d'architecture et invariants techniques
├── README.md                        # Présentation publique du projet et démarrage rapide
├── config/                          # Outillage (vite, vitest, playwright, eslint, tsconfig.server, .env.example)
├── docs/                            # ARCHITECTURE.md, USER_GUIDE.md, SETUP_DEPLOY.md
├── firebase/                        # firebase-applet-config.json, firebase-blueprint.json, firestore.rules, .firebaserc
├── public/                          # Manifest PWA, Service Worker et icônes iOS
├── server/
│   ├── firebase-admin.ts            # Initialisation Admin SDK + verifyIdToken
│   ├── ai-coach.ts                  # Client @google/genai (AI Studio & Vertex Express AQ.*) + prompts structurés + transcription audio
│   └── index.ts                     # Express API (/api/health, /api/ai/* dont transcribe-audio & parse-workout-log, /api/account/training-config) + static dist/
├── src/
│   ├── domain/                      # MOTEUR MÉTIER 100 % PUR (zéro dépendance React/Firebase/Node)
│   │   ├── schemas.ts               # Contrats Zod partagés client / serveur / IA (templates, circuits, config, logs IA)
│   │   ├── seed-defaults.ts         # Profil initial vérifié, 5 objectifs, matériel, semaine de base
│   │   ├── calculators.ts           # Disques 2,5 kg, warm-ups auto, e1RM strict, % PDC, plan frames & affinage mouvement
│   │   ├── progression.ts           # Double progression 2,5 kg, tempo/pause sur plateau, Clean & RPE <= 8.5
│   │   ├── autoregulation.ts        # Check-in 10 s, impact bloc dévers, Traffic Light 4 sem., deload 5–6 sem.
│   │   ├── substitution.ts          # Profils matériel, Mode Vacances, pool actif focus, Pin/Exclude, Swap
│   │   ├── scheduler.ts             # Planificateur 7 jours sous contraintes + replanWeekAfterDayOverride
│   │   ├── cycle.ts                 # Cycles flexibles N jours (3–28 j), moveCycleSlot, validation & optimisation
│   │   ├── cycle-progression.ts     # Bases de cycle stables, échelles variantes, %1RM, actualisation perfs, Deload & rollback 1 étape
│   │   ├── workout-generator.ts     # Génération séance, zones d'échauffement, builder log IA & mode Express
│   │   ├── templates.ts             # 10 séances types + helpers circuits/réordonnancement/shortName/buildTemplateFromAiLog + pool focus initial
│   │   ├── stats.ts                 # Statistiques cumulées, équivalents fun & jalons/badges
│   │   └── index.ts                 # Exports publics propres du moteur
│   ├── data/
│   │   ├── exercises.ts             # Catalogue riche (70 exos standardisés dont 9 abdos : Rep Clean, démo, fallbacks)
│   │   └── equipment-profiles.ts    # Presets Salle Street, Parc, Maison, Vacances
│   ├── lib/
│   │   ├── firebase.ts              # Auth Google (signInWithPopup uniquement) + Firestore persistentLocalCache
│   │   ├── firestore-errors.ts      # Erreurs structurées FirestoreErrorInfo
│   │   ├── training-store.tsx       # Provider React synchronisé Firestore (deferred sign-in, zéro fallback guest)
│   │   ├── use-pointer-reorder.ts   # Hook drag-and-drop par insertion GPU (Cycle & Séances)
│   │   ├── export-import.ts         # Export / Import JSON complet validé par Zod
│   │   ├── audio-recorder.ts        # Enregistrement MediaRecorder multi-plateforme (iOS mp4 / Chrome webm) pour dictée IA
│   │   ├── audio-wakelock.ts        # Bips Web Audio API débloqués au 1er tap iOS + Screen Wake Lock
│   │   ├── video-keyframes.ts       # Extraction adaptative 2 passes sensible au mouvement + trim (12–36 frames JPEG)
│   │   └── form-video-vault.ts      # Coffre IndexedDB local des 15 clips vidéo récents (comparateur ralenti)
│   ├── components/                  # Composants tactiles modulaires (>= 48px)
│   │   ├── workout/                 # Séance guidée, dictée IA (AiWorkoutLogSheet), schémas SVG, bilan, check-in, chronos
│   │   ├── planning/                # CyclePlanner (N jours insertion drag-and-drop), gestionnaire séances/pool focus, escalade, Bloc/Matos
│   │   ├── analytics/               # Stats & Fun, Objectifs, Courbes, Traffic Light, PRs, Labo Forme/Vidéos, Outils
│   │   ├── coach/                   # Chat diff + Apply/Undo, analyseur vidéo (trim, lightbox, retry), bilan cycle, coffre clé API
│   │   └── ui/                      # Primitives accessibles (Dark / Soleil Clair, NumericInput, ExerciseSearchPicker)
│   └── pages/                       # Les 4 onglets principaux (WorkoutPage, SetupPage, ProgressPage, CoachPage)
└── tests/
    ├── unit/                        # Tests Vitest exhaustifs sur src/domain/ et le juge vidéo
    └── e2e/                         # Tests Playwright viewport iPhone 15 Pro (393x852)
```

Le point d'entrée de production Node.js est `dist-server/server/index.js` (généré par `npm run build` et exécuté par `npm start`).

## Commandes de vérification obligatoires

Exécuter dans l'ordre avant tout commit / push :
1. `npm run typecheck` (TypeScript `strict: true`, zéro `any` toléré)
2. `npm run lint` (ESLint TypeScript via `config/eslint.config.js` + `firebase/firestore.rules`)
3. `npm test` (Vitest via `config/vitest.config.ts`)
4. `npm run build` (Compilation `tsc` serveur via `config/tsconfig.server.json` + bundle `vite` client)
5. `npm run test:e2e` (Playwright mobile 393×852 via `config/playwright.config.ts`)

## Règles invariantes (ne jamais violer)

- **Domaine pur** : aucun import React, DOM, Firebase ou Express dans `src/domain/`. Toute nouvelle règle métier s'accompagne d'un test dans `tests/unit/domain.test.ts`.
- **Contrats uniques** : toute structure échangée entre UI, Firestore, import/export JSON ou IA passe par un schéma Zod dans `src/domain/schemas.ts`.
- **Sécurité des secrets** : ne jamais committer de clé API ni la passer en clair dans les variables publiques ou le frontend. Le client `@google/genai` tourne uniquement côté serveur dans `server/ai-coach.ts` et gère automatiquement les clés AI Studio & Vertex AI Express (`AQ.`).
- **Auth & Firestore** : utiliser uniquement `signInWithPopup` + `GoogleAuthProvider` (jamais `signInWithRedirect` ni de fallback `localStorage`/guest pour les sauvegardes métier). Toute requête `onSnapshot`/`getDocs` doit filtrer par `where('ownerId', '==', user.uid)`.
- **UX métier** : aucune mention du stack technique (nom de BDD, cloud ou framework) dans les textes visibles par l'utilisateur. Cibles tactiles ≥ 48 px, thème sombre sportif + mode clair plein soleil, zéro violet sur fond sombre.
- **Anti-redondance (SSOT)** : avant d'ajouter un écran, un réglage, un état ou un fichier, vérifier s'il recouvre un élément existant ; ne garder que l'élément englobant ou fusionner en une seule source de vérité sans perte de données.
