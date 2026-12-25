# Installation, Clés API & Déploiement

## 1. Mettre l'application en route (5 minutes)

### Étape A — Installer la PWA sur iPhone
1. Ouvre l'URL live de ton application dans **Safari** sur ton iPhone.
2. Appuie sur **Partager** (icône carré + flèche) → **Sur l'écran d'accueil**.
3. Valide **Ajouter** : l'icône **Apex** se lance ensuite en plein écran sans barre Safari, avec gestion des *safe areas*, chronos audio et maintien d'écran actif.

### Étape B — Te connecter et synchroniser
1. Appuie sur **Se connecter avec Google** dans la bannière d'aperçu ou dans **Coach IA → Bilan & Réglages**.
2. Tes séances, logs escalade, objectifs, PRs, check-ins et réglages sont automatiquement synchronisés entre PC et iPhone (et utilisables en mode dégradé sans réseau).

### Étape C — Renseigner ta clé API Coach IA (une seule fois)
Aucune clé secrète n'est stockée dans le dépôt GitHub ni dans les variables publiques du navigateur.
1. Ouvre **Coach IA → Bilan & Réglages → Coffre privé**.
2. Colle ta clé Gemini (**AI Studio `AIza...`** ou **Vertex AI Express `AQ....`**) puis appuie sur **Enregistrer**.
3. La clé est enregistrée exclusivement dans ton espace privé et lue uniquement côté serveur pour :
   - l'analyse vidéo `.MOV` / `.MP4` (images clés locales),
   - la comparaison vidéo Avant / Après,
   - le Coach Chat avec diff `Appliquer / Annuler`,
   - le bilan de fin de cycle.

> **Modèle utilisé automatiquement côté serveur** : `gemini-3.5-flash-lite` (avec repli automatique vers `gemini-3.5-flash` / `gemini-flash-latest` et bascule automatique Express Mode si la clé l'exige).

### Étape D — Notes sur les clips vidéo locaux
Les fichiers vidéo bruts (`.MOV` / `.MP4`) utilisés dans **Progrès → Forme & Vidéos** sont conservés **localement sur ton appareil** (limite automatique aux 15 clips les plus récents) afin de rester ultra-rapide, gratuit et privé, même en salle sans réseau. Les scores, verdicts et synthèses d'analyse IA sont eux synchronisés avec ton compte.

---

## 2. Développement local (PC)

```bash
bun install            # ou npm install
cp .env.example .env.local   # optionnel : GEMINI_API_KEY=... pour tester les routes IA en local
npm run dev            # Frontend Vite sur http://localhost:5173 (proxy /api -> :8080)
npm run dev:server     # Backend Node.js sur http://localhost:8080
```

### Vérifications obligatoires avant tout push
```bash
npm run typecheck
npm run lint
npm test
npm run build
npm run test:e2e
```

---

## 3. Intégration continue (GitHub Actions) & Redéploiement

- Le workflow [.github/workflows/ci.yml](../.github/workflows/ci.yml) exécute automatiquement `typecheck`, `lint`, `test` et `build` à chaque push/PR sur `main`.
- Pour redéployer en production après un `npm run build` propre :
  1. Passer en dépendances runtime uniquement : `rm -rf node_modules && bun install --production`.
  2. Déployer la source précompilée via `gcloud alpha run deploy` (`--no-build --base-image=nodejs22 --run-upload`).
  3. Réinstaller ensuite les dépendances de dev si besoin : `bun install`.
