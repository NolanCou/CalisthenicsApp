# Installation, Clés API & Déploiement

## 1. Mise en route sur mobile (PWA)

### Étape A — Installer la PWA sur iPhone
1. Ouvrir l'URL de production dans **Safari** sur iPhone.
2. Toucher **Partager** → **Sur l'écran d'accueil**.
3. Valider **Ajouter** : l'icône **Apex** se lance en plein écran sans barre navigateur, avec gestion des *safe areas*, chronos audio et maintien d'écran actif.

### Étape B — Connexion & synchronisation
1. Sélectionner **Se connecter avec Google** dans la bannière d'aperçu ou dans **Coach IA → Bilan & Réglages**.
2. Les séances, logs d'escalade, objectifs, records, check-ins et réglages sont synchronisés entre ordinateur et téléphone, avec persistance locale pour les périodes hors réseau.

### Étape C — Configuration de la clé API Coach IA
Aucune clé secrète n'est stockée dans le dépôt Git ni exposée côté client.
1. Ouvrir **Coach IA → Bilan & Réglages → Coffre privé**.
2. Renseigner une clé Gemini (**AI Studio `AIza...`** ou **Vertex AI Express `AQ....`**) puis enregistrer.
3. La clé est stockée dans la collection serveur `user_ai_configs` (inaccessible directement depuis le client via `firebase/firestore.rules`) et utilisée uniquement côté backend pour :
   - l'analyse vidéo `.MOV` / `.MP4` (sur images clés extraites localement),
   - la comparaison vidéo Avant / Après,
   - le Coach Chat avec diff `Appliquer / Annuler`,
   - le bilan de fin de cycle.

> **Routage modèle côté serveur** : `gemini-3.5-flash` en priorité pour la vision et les tâches courantes, avec repli automatique vers les modèles rapides secondaires (`gemini-3.5-flash-lite`, `gemini-3.8-flash`, `gemini-flash-latest`) et bascule automatique AI Studio / Vertex AI Express selon le préfixe de la clé.

### Étape D — Stockage des clips vidéo locaux
Les fichiers vidéo bruts (`.MOV` / `.MP4`) utilisés dans **Progrès → Forme** sont stockés **localement sur l'appareil** (IndexedDB, limite glissante des 15 clips les plus récents) afin d'éviter le transfert cloud de fichiers volumineux et de permettre la lecture hors réseau. Seuls les scores, verdicts et synthèses d'analyse sont synchronisés avec le compte.

---

## 2. Développement local

```bash
bun install                         # ou npm install
cp config/.env.example .env.local   # optionnel : GEMINI_API_KEY=... pour tester les routes IA en local
npm run dev                         # Frontend Vite sur http://localhost:5173 (proxy /api -> :8080)
npm run dev:server                  # Backend Express compilé sur http://localhost:8080
```

La configuration Firebase Web est centralisée dans `firebase/firebase-applet-config.json` (identifiants publics Web uniquement, aucun secret backend).

### Vérifications avant tout push
```bash
npm run typecheck
npm run lint
npm test
npm run build
npm run test:e2e
```

---

## 3. Intégration continue & déploiement (Cloud Run)

- Le workflow [.github/workflows/ci.yml](../.github/workflows/ci.yml) exécute automatiquement `typecheck`, `lint`, `test` et `build` à chaque push ou pull request sur `main`.
- Pour redéployer le service Cloud Run unique à partir du build local (`--no-build`) :
  1. Compiler le client et le serveur : `npm run build`.
  2. Installer uniquement les dépendances d'exécution : `rm -rf node_modules && bun install --production`.
  3. Déployer la source précompilée via `gcloud alpha run deploy` (`--no-build --base-image=nodejs22 --run-upload`).
  4. Vérifier `/api/health` (`200`) puis restaurer les dépendances de développement : `bun install`.
