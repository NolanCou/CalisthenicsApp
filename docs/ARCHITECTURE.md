# Architecture technique

Ce document résume les choix d'architecture pensés pour garder l'application **limpide, strictement typée, testable et maintenable par des agents IA**.

## 1. Vue d'ensemble des couches

```text
UI Mobile-First (React 19 + Vite + Recharts)
        │
        ├── src/domain/        ← Moteur métier 100 % pur (zéro dépendance React/Firebase/Node)
        ├── src/data/          ← Catalogue statique (55 exercices) & presets matériel
        ├── src/lib/           ← État synchronisé, audio/Wake Lock, extraction & coffre vidéo local
        │
        ▼
Serveur Express Node.js 22 (server/index.ts -> dist-server/)
        ├── /api/health
        ├── /api/ai/key-status, /api/ai/save-key     (vérification Bearer ID token + coffre privé)
        ├── /api/ai/analyze-video                    (analyse Rep Clean sur images clés)
        ├── /api/ai/compare-form                     (comparaison Avant / Après de 2 clips)
        ├── /api/ai/coach-chat                       (propositions structurées + diff)
        └── /api/ai/cycle-review                     (bilan 4–5 semaines)
```

## 2. Dossiers à la racine (épurés)

- **`config/`** : toute la configuration d'outillage (`vite.config.ts`, `vitest.config.ts`, `playwright.config.ts`, `eslint.config.js`, `tsconfig.server.json`).
- **`docs/`** : documentation utilisateur, guide d'installation et architecture.
- **`public/`** : `manifest.json`, `sw.js`, icônes PWA (`180`, `192`, `512`).
- **`src/domain/`** :
  - `schemas.ts` — Contrats Zod uniques partagés client / serveur / IA / import-export JSON.
  - `seed-defaults.ts` — Profil athlète vérifié, 5 objectifs (*Réalistes / Stretch*), planning de base.
  - `calculators.ts` — Décomposition disques `2,5 kg`, warm-ups auto, e1RM strict, `% PDC`.
  - `progression.ts` — Double progression `2,5 kg`, validation `Clean` + `RPE ≤ 8,5`, pause auto sur plateau.
  - `autoregulation.ts` — Check-in 10 s, impact bloc dévers, feux tendineux 4 semaines, deload 5–6 semaines.
  - `substitution.ts` — Résolution selon matériel / Mode Vacances / Favoris / Exclus / Swaps.
  - `scheduler.ts` — Planificateur 7 jours sous contraintes + **`replanWeekAfterDayOverride`** (changement de séance en 1 tap + rééquilibrage des jours restants).
  - `workout-generator.ts` — Générateur complet + **`applyExpressModeToSession`** (mode 35–45 min).
  - `stats.ts` — Agrégateur des **statistiques cumulées & fun** (heures, séances, tonnage, temps isométrique, taux Clean, équivalents ludiques, badges).
- **`src/lib/form-video-vault.ts`** : stockage IndexedDB local des 15 clips vidéo récents (blob + miniatures + score/verdict) pour le comparateur ralenti `0.25×` / `0.5×` / `1×` sans surcoût cloud ni limite de taille serveur.
- **`tests/`** : suite Vitest (`tests/unit/domain.test.ts`) + Playwright mobile 393×852 (`tests/e2e/mobile-pwa.spec.ts`).

## 3. Sécurité & invariants

- **Secrets isolés** : aucune clé API côté client ni dans Git. Le serveur lit la clé depuis `user_ai_configs/{uid}` (inaccessible directement côté client via `firestore.rules`) ou `process.env.GEMINI_API_KEY` en dev local.
- **Isolation utilisateur** : toutes les collections métier sont filtrées par `ownerId == request.auth.uid` avec règles `firestore.rules` validées par ESLint et auditées.
- **Domaine pur** : aucune dépendance React, DOM ou Firebase dans `src/domain/`.
