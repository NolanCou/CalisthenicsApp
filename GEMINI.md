# GEMINI.md

Consulter et respecter strictement [AGENTS.md](./AGENTS.md) comme source de vérité unique pour l'architecture, les invariants domaine/sécurité, les commandes de vérification et les procédures d'évolution de ce dépôt.

Rappels rapides :
- `src/domain/` est 100 % pur (TypeScript strict + Zod, couvert par `npm test`).
- Toujours exécuter `npm run typecheck && npm run lint && npm test && npm run build` avant tout push.
- Ne jamais exposer de clé Gemini/Vertex côté client ni dans Git.
