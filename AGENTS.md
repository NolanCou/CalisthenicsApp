# AGENTS.md — Guide d'ingénierie pour agents IA

Ce dépôt héberge une PWA mobile-first de suivi et de programmation **Streetlifting / Calisthenics / Escalade (bloc)** conçue pour être maintenue exclusivement par des agents IA de manière chirurgicale et sans régression.

## Carte du dépôt

```text
├── AGENTS.md / GEMINI.md            # Règles d'architecture et playbooks agent
├── SETUP_DEPLOY.md                  # Déploiement et installation écran d'accueil iPhone
├── firebase-blueprint.json          # Schéma logique des collections Firestore
├── firebase-applet-config.json      # Configuration Web Firebase (aucun secret backend)
├── firestore.rules                  # Règles de sécurité strictes (ownerId == auth.uid)
├── server.js                        # Point d'entrée Node.js production -> dist-server/server/index.js
├── server/
│   ├── firebase-admin.ts            # Initialisation Admin SDK + verifyIdToken
│   ├── ai-coach.ts                  # Client @google/genai (AI Studio & Vertex Express AQ.*) + prompts structurés
│   └── index.ts                     # Express API (/api/health, /api/ai/*) + static dist/
├── src/
│   ├── domain/                      # MOTEUR MÉTIER 100 % PUR (zéro dépendance React/Firebase/Node)
│   │   ├── schemas.ts               # Contrats Zod partagés client / serveur / IA
│   │   ├── seed-defaults.ts         # Profil initial vérifié, 5 objectifs, matériel, semaine de base
│   │   ├── calculators.ts           # Disques 2,5 kg, warm-ups auto, e1RM strict, % PDC
│   │   ├── progression.ts           # Double progression 2,5 kg, tempo/pause sur plateau, Clean & RPE <= 8.5
│   │   ├── autoregulation.ts        # Check-in 10 s, impact bloc dévers, Traffic Light 4 sem., deload 5–6 sem.
│   │   ├── substitution.ts          # Profils matériel, Mode Vacances, Pin/Exclude, Swap séance/permanent
│   │   ├── scheduler.ts             # Planificateur 7 jours sous contraintes + Bonus #6
│   │   ├── workout-generator.ts     # Génération complète d'une séance du jour
│   │   └── index.ts                 # Exports publics propres du moteur
│   ├── data/
│   │   ├── exercises.ts             # Catalogue riche (critères Rep Clean, tips, risques tendineux, fallbacks)
│   │   └── equipment-profiles.ts    # Presets Salle Street, Parc, Maison, Vacances
│   ├── lib/
│   │   ├── firebase.ts              # Auth Google (signInWithPopup uniquement) + Firestore persistentLocalCache
│   │   ├── firestore-errors.ts      # Erreurs structurées FirestoreErrorInfo
│   │   ├── training-store.tsx       # Provider React synchronisé Firestore (deferred sign-in, zéro fallback guest)
│   │   ├── export-import.ts         # Export / Import JSON complet validé par Zod
│   │   ├── audio-wakelock.ts        # Bips Web Audio API débloqués au 1er tap iOS + Screen Wake Lock
│   │   └── video-keyframes.ts       # Extraction client-side de 12–16 frames JPEG depuis .MOV iPhone
│   ├── components/                  # Composants tactiles modulaires (>= 48px)
│   │   ├── workout/                 # Séance Live, Check-in, chronos repos & iso, fiche exo
│   │   ├── planning/                # Semaine interactive, mini-log escalade, sélecteurs Bloc/Matériel
│   │   ├── analytics/               # Objectifs 6m/1an, courbes Recharts, Traffic Light, PRs, calculateur disques
│   │   ├── coach/                   # Chat diff + Apply/Undo, analyseur vidéo, bilan cycle, coffre clé API
│   │   └── ui/                      # Primitives accessibles (Dark / Soleil Clair)
│   └── pages/                       # Les 4 onglets principaux (Today, Planning, Progress, Coach)
└── tests/
    ├── unit/                        # Tests Vitest exhaustifs sur src/domain/
    └── e2e/                         # Tests Playwright viewport iPhone 15 Pro (393x852)
```

## Commandes de vérification obligatoires

Exécuter dans l'ordre avant tout commit / push :
1. `npm run typecheck` (TypeScript `strict: true`, zéro `any` toléré)
2. `npm run lint` (ESLint TypeScript + règles Firestore)
3. `npm test` (Vitest)
4. `npm run build` (Compilation `tsc` serveur + bundle `vite` client)
5. `npm run test:e2e` (Playwright mobile 393×852)

## Règles invariantes (ne jamais violer)

- **Domaine pur** : aucun import React, DOM, Firebase ou Express dans `src/domain/`. Toute nouvelle règle métier s'accompagne d'un test dans `tests/unit/domain.test.ts`.
- **Contrats uniques** : toute structure échangée entre UI, Firestore, import/export JSON ou IA passe par un schéma Zod dans `src/domain/schemas.ts`.
- **Sécurité des secrets** : ne jamais committer de clé API ni la passer en clair dans les variables publiques ou le frontend. Le client `@google/genai` tourne uniquement côté serveur dans `server/ai-coach.ts` et détecte automatiquement les clés Vertex AI Express (`apiKey.startsWith('AQ.')` → `{ vertexai: true, apiKey }`, sans `project`/`location`).
- **Auth & Firestore** : utiliser uniquement `signInWithPopup` + `GoogleAuthProvider` (jamais `signInWithRedirect` ni de fallback `localStorage`/guest pour les sauvegardes). Toute requête `onSnapshot`/`getDocs` doit filtrer par `where('ownerId', '==', user.uid)`.
- **UX métier** : aucune mention du stack technique (nom de BDD, cloud ou framework) dans les textes visibles par l'utilisateur. Cibles tactiles ≥ 48 px, thème sombre sportif + mode clair plein soleil, zéro violet sur fond sombre.
- **Évolution rapide** :
  - *Ajouter un exercice* : l'ajouter dans `src/data/exercises.ts` avec ses `requiredEquipment`, `fallbackExerciseIds`, `cleanRepChecklist`, `stressedTendons` et `allowedInMainSessions` (pas de jambes ni de Front Lever dans les séances principales).
  - *Modifier une règle de progression / récupération* : éditer le module pur correspondant (`progression.ts`, `autoregulation.ts` ou `scheduler.ts`) puis lancer `npm test`.
  - *Ajouter une action IA* : ajouter son type dans `AiProposedActionTypeSchema`, son handler Apply + Undo dans `src/lib/training-store.tsx` et sa description dans `server/ai-coach.ts`.
