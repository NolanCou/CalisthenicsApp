# Guide de mise en route & installation iPhone

## 1. Installer l'application sur l'écran d'accueil (iPhone)
1. Ouvre l'URL live de l'application dans **Safari** sur ton iPhone.
2. Appuie sur **Partager** (carré avec flèche vers le haut) → **Sur l'écran d'accueil**.
3. Valide **Ajouter** : l'icône s'ouvre ensuite en plein écran sans barre navigateur, avec chronomètres, bips audio et maintien de l'écran actif.

## 2. Connexion & sauvegarde automatique
- Tu peux parcourir l'interface et tester les calculateurs immédiatement.
- Au premier enregistrement (ou via le bouton **Se connecter avec Google** dans *Coach & Réglages*), connecte-toi avec ton compte Google : ton profil, tes séances, tes logs escalade, tes PRs et tes préférences sont synchronisés automatiquement entre PC et iPhone (et restent accessibles même en salle/parc avec réseau faible).

## 3. Activer le Coach IA (clé privée)
Pour qu'aucune clé secrète ne soit jamais exposée dans le dépôt ni dans la configuration publique :
1. Ouvre l'onglet **Coach & Réglages** → **Coffre privé**.
2. Colle ta clé API Gemini (`AIza...` ou `AQ....`) une seule fois et appuie sur **Enregistrer**.
3. Elle est stockée de manière privée pour ton compte uniquement, lue exclusivement côté serveur pour :
   - l'analyse vidéo `.MOV` iPhone (découpe locale en 12–16 images clés),
   - le chat d'adaptation avec propositions `Appliquer / Annuler`,
   - le bilan de fin de cycle toutes les 4–5 semaines.

## 4. Faire évoluer l'application avec un agent IA
Toute demande future (nouvel exercice, règle de progression, écran supplémentaire) doit suivre [AGENTS.md](./AGENTS.md) et valider :
```bash
npm run typecheck
npm run lint
npm test
npm run build
npm run test:e2e
```
