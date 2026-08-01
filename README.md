# YuzuruMarket (backend)

Registry service qui sert des **articles signés** (extensions & agents) à Yuzuru IDE, avec gestion
des versions et des mises à jour. Backend séparé de l'IDE.

Stack : **Fastify + TypeScript**, registre **file-backed** (JSON + bundles `.tgz`) — à remplacer par
Postgres + object storage en production (la surface d'API ne change pas). Bundles **signés ed25519**,
checksum **sha256**, vérifiés côté IDE avant installation (charte §6.6).

## Démarrer

```bash
npm install
npm run seed     # génère la clé éditeur + publie hello-tools (extension) et code-reviewer (agent)
npm run start    # http://localhost:8787
```

## API

- `GET /v1/catalog?type=extension|agent&q=` — liste des articles (+ clé publique de l'éditeur).
- `GET /v1/articles/:id` — détail + versions.
- `GET /v1/articles/:id/versions/:version/download` — bundle `.tgz` ; en-têtes `X-Checksum`,
  `X-Signature`, `X-Publisher-Key`.
- `GET /v1/updates?installed=id@ver,...` — versions plus récentes disponibles.

## Publier

```bash
npm run publish -- <extension|agent> <id> <name> <dir> [version]
```

Le dossier est empaqueté (`.tgz`), signé avec la clé de l'éditeur `yuzuru` (créée au premier `seed`),
puis ajouté au registre. Pour une **extension**, `<dir>` contient le `yuzuru.extension.json` + le code ;
pour un **agent**, `<dir>` contient un `agent.json` (preset).

## Interface web (comptes, publication, notes & commentaires)

Servie sur `http://localhost:8787/` (page unique auto-contenue, `public/index.html`) :

- **Compte** : création de compte + connexion (mots de passe hachés en **scrypt**, jetons **HMAC**).
- **Parcourir** : liste des articles avec **note moyenne** et **commentaires** ; une fois connecté,
  on peut **noter (1–5)** et **commenter**.
- **Publier** (connecté) : un **agent** (preset JSON) ou une **extension** (upload d'un bundle `.tgz`).
  Les articles publiés via le web sont signés par la clé « community » et attribués à l'auteur.

Endpoints correspondants : `POST /v1/auth/{register,login}`, `GET /v1/articles/:id/social`,
`POST /v1/articles/:id/{rating,comments}` (auth), `POST /v1/publish/{agent,extension}` (auth).

## Sécurité

Clés privées dans `data/keys.json` (jamais servi ; seules les clés publiques sont exposées).
Mots de passe hachés (scrypt), jetons signés (HMAC). En production : KMS/secret store, OAuth,
rate-limiting, scan des bundles, HTTPS.
