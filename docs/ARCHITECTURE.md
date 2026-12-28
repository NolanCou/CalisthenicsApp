# Architecture & axes de développement

Ce document présente l'architecture globale d'**Apex Calisthenics**, les choix techniques structurants et les méthodes mises en œuvre pour combiner programmation sportive déterministe, expérience mobile hors-ligne et assistance vidéo multimodale.

---

## 1. Objectifs & principes directeurs

- **Séparation domaine / infrastructure** : toute la logique métier (progression, planification, autorégulation, substitutions, statistiques) réside dans des fonctions pures en TypeScript (`src/domain/`), sans aucune dépendance à React, au DOM, à Firebase ou à Express.
- **Contrats de données uniques** : les structures échangées entre l'interface, Firestore, l'export/import JSON, l'API REST et les sorties IA sont toutes validées par des schémas **Zod** centralisés dans `src/domain/schemas.ts`.
- **Conception *offline-first* & terrain** : l'application est pensée pour un usage mobile en salle ou en extérieur (réseau intermittent, mains magnésiées, plein soleil), avec persistance locale des données métier et stockage local des vidéos récentes.
- **Sécurité par isolation** : aucune clé API d'IA ne transite par le client ni dans le dépôt Git. L'accès aux données utilisateur est strictement cloisonné par propriétaire (`ownerId`) côté règles de base de données et vérifié côté serveur via jeton d'identité.

---

## 2. Architecture globale & flux de données

```text
┌─────────────────────────────────────────────────────────────────────┐
│ Client PWA Mobile-First (React 19 · Vite · Tailwind · Recharts)     │
│ 4 onglets : Entraînement · Setup · Progrès · Coach IA               │
│ Service Worker (shell offline) · Web Audio API · Screen Wake Lock   │
└───────────────┬─────────────────────────────────┬───────────────────┘
                │                                 │
┌───────────────▼──────────────────┐   ┌──────────▼───────────────────┐
│ Moteur métier pur (src/domain/)  │   │ Couche locale & sync         │
│ 13 modules zéro dépendance       │   │ (src/lib/)                   │
│ + catalogue statique (src/data/) │   │ • Firestore persistentCache  │
│   70 exercices & profils matos   │   │ • Hook DnD insertion GPU     │
└──────────────────────────────────┘   │ • Dictée audio (MediaRecorder│
                                       │ • Extraction frames <canvas> │
                                       │ • Coffre IndexedDB (15 clips)│
                                       └──────────┬───────────────────┘
                                                  │ HTTPS + Bearer ID Token
┌─────────────────────────────────────────────────▼───────────────────┐
│ Backend Express — Node.js 22 (server/ -> dist-server/)              │
│ • Distribution statique du bundle client (dist/)                    │
│ • Vérification Bearer ID Token via firebase-admin                   │
│ • Routes : /api/health, /api/account/training-config, /api/ai/*     │
│ • Client @google/genai (AI Studio & Vertex Express)                 │
└─────────────────────────────────────────────────┬───────────────────┘
                                                  │
                                       ┌──────────▼───────────────────┐
                                       │ Google Cloud / Firebase      │
                                       │ • Cloud Run (service unique) │
                                       │ • Auth Google + Firestore    │
                                       │ • Coffre privé user_ai_configs│
                                       └──────────────────────────────┘
```

Le client et le serveur sont livrés sur un **service Cloud Run unique** : Express sert à la fois les fichiers statiques générés par Vite (`dist/`) et les endpoints d'API (`/api/*`), ce qui simplifie le routage, la configuration CORS et l'exploitation.

---

## 3. Grands axes de développement & méthodes pratiques

### 3.1. Moteur métier pur & algorithmique d'entraînement (`src/domain/`)

Le cœur fonctionnel repose sur 13 modules déterministes et testables isolément :

- **Cycles flexibles, bases stables & planification sous contraintes (`cycle.ts`, `cycle-progression.ts`, `scheduler.ts`)** : programmation de cycles rotatifs de **3 à 28 jours** avec réorganisation par insertion (`moveCycleSlot`, hook partagé `src/lib/use-pointer-reorder.ts`) et optimisation automatique respectant la récupération entre séances lourdes. Les séances s'exécutent sur une **base de cycle stable** (`CycleBaselineSnapshot`, échelles de variantes adaptatives, intensité `% 1RM` et actualisation sélective à la demande via `computeNextCycleBaseline` / `applyCycleBaselineRefresh`, option **Deload** `-40 % volume / -15 % charge`, et rollback glissant 1 étape `revertToPreviousCycleBaseline`).
- **Double progression & calculs de charge (`progression.ts`, `calculators.ts`)** : progression calibrée sur des paliers réels de `2,5 kg` (pas de micro-disques). La montée de charge exige une validation stricte `Rep Clean` sur toutes les séries avec `RPE ≤ 8,5`. En cas de plateau, un palier intermédiaire tempo/pause est introduit automatiquement. Le module de calcul gère également les gammes d'échauffement progressives, la décomposition visuelle des disques, l'estimation d'e1RM strict et la force relative (`% PDC`).
- **Autorégulation & prévention tendineuse (`autoregulation.ts`)** : croisement du check-in pré-séance (énergie + 4 zones articulaires) et du dernier retour d'escalade pour ajuster la séance (*Full Send / Standard / Protection*). Un suivi visuel sur 4 semaines (*Tendon Traffic Light*) signale toute zone sollicitée de façon prolongée et pilote les semaines de décharge (*deload*).
- **Templates structurels, circuits contigus & *Focus Pool* unifié (`templates.ts`, `substitution.ts`, `workout-generator.ts`)** : modèles configurables jusqu'à 30 entrées (blocs classiques, variantes auto, `% 1RM`, circuits par tours et intervalles `30s / 10s`), helpers purs de circuits et réordonnancement (`getTemplateCircuits`, `assignBlockToCircuit`, `updateCircuitGroupMetadata`, `reorderTemplateBlocks`), regroupement automatique des échauffements en **zones cibles**, builders purs depuis dictée IA (`buildCompletedSessionFromAiLog`, `buildTemplateFromAiLog` hors cycle), respect strict des templates explicites (pas de swap silencieux ni de déduplication destructive) et source de vérité unique sur les exercices actifs (*Focus Pool*).

### 3.2. Typage strict & contrats partagés (`src/domain/schemas.ts`)

- TypeScript est configuré en mode `strict: true` côté client comme côté serveur, avec interdiction explicite de `any` appliquée par ESLint.
- Les schémas Zod servent de source de vérité unique entre la sérialisation Firestore, la validation des imports/exports JSON, le contrôle des payloads Express et le typage des réponses structurées retournées par l'IA (*Structured Outputs*).

### 3.3. Pipeline vidéo multimodal adaptatif & approche *Human-in-the-Loop*

Analyser directement des vidéos `.MOV` iPhone côté serveur pose des contraintes fortes de taille de requête, de latence et de coûts de stockage. L'architecture contourne ces limites par un découpage client/serveur :

1. **Extraction locale adaptative en 2 passes** (`src/lib/video-keyframes.ts`, `computeAdaptiveVideoFramePlan` & `selectMotionRefinementTimestamps`) : le navigateur extrait **12 à 36 images clés JPEG** (`≤ 640 px`, budget *single-tile*) sur la fenêtre utile (avec cadrage optionnel début/fin), mesure l’énergie de mouvement sur grille `24×24` puis insère automatiquement les images supplémentaires sur les transitions rapides et les points d’inflexion (point bas d’un dip, passage au-dessus de la barre).
2. **Coffre vidéo local** (`src/lib/form-video-vault.ts`) : les 15 clips les plus récents sont conservés localement dans **IndexedDB** (blob, miniatures, score et verdict) pour alimenter un comparateur visuel côte à côte au ralenti (`0,25×`, `0,5×`, `1×`) utilisable même hors réseau.
3. **Résilience serveur & standards officiels** (`server/ai-coach.ts`) : cache de mode d’authentification par empreinte SHA-256 (`30 min`), cooldown temporaire des modèles congestionnés (`90 s`), budget de délai global borné (`62 s` vidéo / `55 s` comparaison / `42 s` transcription audio), plafond `maxOutputTokens` (`3200` pour le parser de séances), réparation JSON **texte seul** sans renvoi des images, index SSOT dérivé directement de `EXERCISE_CATALOG`, et barèmes alignés sur les règles officielles (**ISF v6.1 / FinalRep / WSWCF**, notamment dips valides à `90°` / humérus parallèle au sol).
4. **Validation *Human-in-the-Loop* & dictée audio/texte de séance** : toute proposition d'adaptation issue du coach conversationnel ou du bilan de cycle (incluant cycle, mode auto/manuel, blocs de séances et *Focus Pool*) est restituée sous forme de **diff structuré** soumis à validation explicite (`Appliquer / Annuler`). Une paire de routes dédiées (`POST /api/ai/transcribe-audio` alimentée par `src/lib/audio-recorder.ts` compatible iOS Safari `audio/mp4` / Chrome `audio/webm` + `POST /api/ai/parse-workout-log`) permet de dicter ou écrire librement sa séance, de modifier intégralement chaque exercice/série avant validation, de l'ouvrir en mode actif ou de l'ajouter au gestionnaire de séances (hors cycle).

### 3.4. Persistance hybride, mode hors-ligne & sécurité

- **Authentification & vérification serveur** : connexion Google côté client via `signInWithPopup` et vérification systématique du jeton `Bearer ID Token` via `firebase-admin` sur chaque route protégée de l'API.
- **Isolation déclarative** : les règles `firebase/firestore.rules` limitent strictement la lecture et l'écriture des collections métier au propriétaire (`ownerId == request.auth.uid`). Elles sont contrôlées automatiquement par ESLint (`@firebase/eslint-plugin-security-rules`).
- **Isolation des secrets** : la clé API d'IA est conservée dans une collection inaccessible directement côté client (`user_ai_configs`), lue uniquement par le serveur (ou via `GEMINI_API_KEY` en développement local).
- **Continuité hors-ligne** : combinaison d'un Service Worker mettant en cache le shell applicatif, du cache persistant multi-onglets de Firestore et d'un export/import JSON complet validé par Zod.

### 3.5. Ergonomie mobile-first & contraintes terrain

- Interface conçue pour la navigation au pouce (cibles tactiles ≥ `48 px`, gestion des *safe areas* iOS `viewport-fit=cover`, navigation inférieure à 4 onglets).
- Double thème **Sombre sportif** et **Clair plein soleil** géré par variables CSS pour préserver la lisibilité en extérieur.
- Bibliothèque intégrée de **schémas SVG vectoriels en 2 temps** (mouvements de force, échauffements articulaires, préhab et exercices d'abdominaux), légère et nette sur tout écran Retina.
- Chronos intégrés (repos, maintien isométrique et intervalle `30s / 10s`) combinant **Web Audio API** (débloquée au premier tap pour compatibilité iOS) et **Screen Wake Lock** pour éviter la mise en veille pendant l'effort.

### 3.6. Stratégie de tests, CI & déploiement

La fiabilité du dépôt repose sur une pyramide de vérifications exécutées localement et en intégration continue (`.github/workflows/ci.yml`) :

| Niveau | Outil | Périmètre |
| --- | --- | --- |
| Analyse statique | `tsc` (client + serveur) & ESLint | Typage strict, zéro `any`, audit des règles `firebase/firestore.rules` |
| Tests unitaires | Vitest | **91 tests** couvrant le moteur métier pur (`src/domain/`), le juge vidéo et le parser/audio (`ai-judge.test.ts`) |
| Tests E2E mobile | Playwright (`393×852`) | **4 scénarios** en viewport iPhone 15 Pro (navigation, cycles, gestionnaire, circuits, dictée IA, zéro overflow) |
| Build & runtime | Vite + `tsc` serveur | Compilation `dist/` + `dist-server/` exécutée sur Node.js 22 (Cloud Run) |

---

## 4. Cartographie du dépôt

| Dossier | Rôle |
| --- | --- |
| `src/domain/` | Moteur métier pur (schémas Zod, calculateurs, progression, autorégulation, cycles, templates, stats) |
| `src/data/` | Catalogue des 70 exercices standardisés (critères *Rep Clean*, démos, alternatives) et profils matériel |
| `src/lib/` | SDK Firebase, store React synchronisé, export/import JSON, audio/Wake Lock, frames & coffre vidéo local |
| `src/components/` | Composants modulaires regroupés par domaine (`workout`, `planning`, `analytics`, `coach`, `ui`) |
| `src/pages/` | Les 4 vues principales (`WorkoutPage`, `SetupPage`, `ProgressPage`, `CoachPage`) |
| `server/` | API Express, initialisation `firebase-admin` et orchestration `@google/genai` |
| `firebase/` | Configuration Web Firebase, schéma logique Firestore, règles de sécurité et alias de projet |
| `config/` | Fichiers d'outillage centralisés (Vite, Vitest, Playwright, ESLint, TS serveur, `.env.example`) |
| `public/` | Manifest PWA, Service Worker et icônes d'installation mobile |
| `tests/` | Suites unitaires (`tests/unit/`) et bout-en-bout mobile (`tests/e2e/`) |
| `docs/` | Architecture, guide d'utilisation et documentation d'installation / déploiement |

---

## 5. Pistes d'évolution

- Intégration de métriques externes de récupération (sommeil, variabilité de fréquence cardiaque, suivi montre connectée).
- Synchronisation chiffrée optionnelle des clips vidéo clés entre appareils.
- Analyse comparative multi-cycles plus poussée (corrélation entre volume d'escalade en dévers, fatigue tendineuse et progression en traction lestée).
- Extension du moteur de templates vers le partage et l'import de cycles d'entraînement complets.
