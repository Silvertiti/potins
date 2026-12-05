# Potins — Spécification API REST & WebSocket (Rust / Axum)

> API **100% souveraine** exposée par le backend Rust (`Axum` + `SQLx` + `PostgreSQL`) et consommée par l'app iOS **React Native (Expo + TypeScript)**.
> Alignée avec [`SPEC.md`](SPEC.md), [`CHARTE_GRAPHIQUE.md`](CHARTE_GRAPHIQUE.md) et [`DATABASE_SCHEMA.md`](DATABASE_SCHEMA.md).

---

## 1. Conventions générales

- **Préfixe** : `/api/v1`
- **Format** : `application/json` (UTF-8), dates ISO-8601 (`YYYY-MM-DD` pour `happened_at`, RFC-3339 UTC pour les timestamps).
- **Authentification** : header `Authorization: Bearer <access_token>` sur toutes les routes sauf `/auth/*`.
  - `access_token` (JWT signé Ed25519 / HS256) : durée courte (`15 min`).
  - `refresh_token` (chaîne aléatoire cryptographique, stockée hashée SHA-256 en BDD) : `30 jours` avec **rotation** à chaque refresh, conservé côté iOS dans `expo-secure-store` (Keychain).
- **Erreurs uniformes** :
  ```json
  {
    "error": {
      "code": "VAULT_CODE_INVALID",
      "message": "Aucun coffre-fort ne correspond à ce code."
    }
  }
  ```
- **Rate-limiting** (middleware Rust `tower_governor`) :
  - `/auth/login`, `/auth/register` : max `10 req / 15 min` par IP.
  - `/vaults/join` : max `5 req / 15 min` par utilisateur/IP (protection anti brute-force des codes).

---

## 2. Authentification & Compte

> Note iOS (App Store) : la route `DELETE /me` est obligatoire dès lors qu'une app permet la création de compte.

| Méthode | Route | Description |
|---|---|---|
| `POST` | `/api/v1/auth/register` | Inscription **Email + mot de passe** (`argon2id`). Crée automatiquement le coffre `solo`. |
| `POST` | `/api/v1/auth/login` | Connexion **Email + mot de passe**. |
| `POST` | `/api/v1/auth/apple` | Connexion / inscription via **Sign in with Apple** (`identity_token` vérifié via JWKS Apple). |
| `POST` | `/api/v1/auth/google` | Connexion / inscription via **Google Sign-In** (`id_token` vérifié via JWKS Google). |
| `POST` | `/api/v1/auth/refresh` | Renouvelle `access_token` + fait tourner `refresh_token`. |
| `POST` | `/api/v1/auth/logout` | Révoque le `refresh_token` courant. |
| `GET` | `/api/v1/me` | Récupère le profil utilisateur (`display_name`, `avatar_url`, `avatar_color`, `bio`) + `solo_vault_id`. |
| `PATCH` | `/api/v1/me` | Met à jour `display_name`, `bio` et `avatar_color`. |
| `PUT` | `/api/v1/me/avatar` | Upload photo de profil (PP, `multipart/form-data`, convertie en JPEG `512×512`). |
| `DELETE` | `/api/v1/me/avatar` | Supprime la photo de profil (revient à l'initiale + couleur perso). |
| `GET` | `/api/v1/media/avatars/:filename` | Sert une photo de profil utilisateur (utilisateurs authentifiés). |
| `DELETE` | `/api/v1/me` | Supprime le compte, son espace solo et révoque ses sessions. |

### Exemples de payloads Auth

**`POST /api/v1/auth/register`**
```json
// Requête
{
  "display_name": "Théo",
  "email": "theo@example.com",
  "password": "MotDePasseSolide123!"
}

// Réponse 201 Created
{
  "access_token": "eyJhbGciOi...",
  "refresh_token": "rt_9f8a7c...",
  "expires_in": 900,
  "user": {
    "id": "uuid",
    "display_name": "Théo",
    "email": "theo@example.com",
    "solo_vault_id": "uuid-solo"
  }
}
```

**`POST /api/v1/auth/apple`** *(et identique pour `/auth/google` avec `id_token`)*
```json
// Requête
{
  "identity_token": "eyJraWQiOi...",
  "display_name": "Théo" // optionnel : Apple ne le fournit qu'à la toute première connexion
}
```

---

## 3. Espaces : Solo & Coffres-forts partagés

| Méthode | Route | Description |
|---|---|---|
| `GET` | `/api/v1/vaults` | Liste l'espace `solo` + tous les coffres-forts `shared` rejoints (avec compteurs). |
| `POST` | `/api/v1/vaults` | Crée un coffre-fort partagé (`name`) → génère son `code` unique à 6 chiffres. |
| `POST` | `/api/v1/vaults/join` | Rejoint un coffre-fort en entrant son `code` (rate-limité). |
| `GET` | `/api/v1/vaults/:vault_id` | Infos du coffre-fort + liste des membres (`role`, `display_name`, `joined_at`). |
| `PATCH` | `/api/v1/vaults/:vault_id` | Modifie le `name` ou régénère le `code` (`regenerate_code: true`, owner uniquement). |
| `POST` | `/api/v1/vaults/:vault_id/leave` | Quitte un coffre-fort partagé *(les potins déjà importés en Solo restent intacts)*. |
| `DELETE` | `/api/v1/vaults/:vault_id` | Supprime un coffre-fort partagé (owner uniquement). |

### Exemples Coffres-forts

**`POST /api/v1/vaults`**
```json
// Requête
{ "name": "Bande du Lycée" }

// Réponse 201 Created
{
  "id": "uuid-vault",
  "kind": "shared",
  "name": "Bande du Lycée",
  "code": "482910",
  "role": "owner",
  "members_count": 1,
  "people_count": 0,
  "links_count": 0
}
```

**`POST /api/v1/vaults/join`**
```json
// Requête
{ "code": "482910" }

// Réponse 200 OK → renvoie l'objet vault rejoint (ou 404 VAULT_CODE_INVALID / 429 RATE_LIMITED)
```

---

## 4. Graphe complet & Recherche

| Méthode | Route | Description |
|---|---|---|
| `GET` | `/api/v1/vaults/:vault_id/graph` | Charge **tout le graphe en 1 appel** : `people` (avec surnoms + positions), `links` (multigraphe) et `link_types`. |
| `GET` | `/api/v1/vaults/:vault_id/search?q=...` | Recherche rapide par **prénom**, **nom** ou **surnom**. |

### Exemple `GET /api/v1/vaults/:vault_id/graph`
```json
{
  "vault": { "id": "uuid", "kind": "shared", "name": "Bande du Lycée", "code": "482910" },
  "link_types": [
    { "id": "lt-1", "slug": "hookup", "label": "Couché ensemble", "color_hex": "#FF4D6D", "stroke_style": "solid", "icon_name": "flame.fill" },
    { "id": "lt-2", "slug": "ex",     "label": "Ex",              "color_hex": "#8B5CF6", "stroke_style": "dashed", "icon_name": "heart.slash.fill" }
  ],
  "people": [
    {
      "id": "p-1",
      "first_name": "Emma",
      "last_name": "Laurent",
      "nicknames": ["Em", "La Boss"],
      "photo_url": "/api/v1/media/people/p-1.webp",
      "pos_x": 120.5,
      "pos_y": 84.0
    }
  ],
  "links": [
    {
      "id": "l-1",
      "person_a_id": "p-1",
      "person_b_id": "p-2",
      "link_type_id": "lt-2",
      "happened_at": "2025-09-10",
      "happened_at_label": null,
      "description": "Sont restés ensemble 8 mois.",
      "created_by": { "id": "u-2", "display_name": "Léa" },
      "created_at": "2026-11-12T18:30:00Z",
      "imported_from_vault_name": null,
      "is_imported_in_solo": true
    }
  ]
}
```

---

## 5. Personnes (Ronds), Surnoms & Photos

| Méthode | Route | Description |
|---|---|---|
| `POST` | `/api/v1/vaults/:vault_id/people` | Ajoute une personne (`first_name`, `last_name`, `nicknames[]`, `pos_x`, `pos_y`). |
| `GET` | `/api/v1/vaults/:vault_id/people/:person_id/recap` | **Fiche récap** complète : identité, photo, surnoms, stats par type de lien, liste des potins liés. |
| `PATCH` | `/api/v1/vaults/:vault_id/people/:person_id` | Modifie prénom, nom, liste de surnoms et/ou `rating` (`1..5`, ou `0` pour retirer la note). |
| `POST` | `/api/v1/vaults/:vault_id/people/:person_id/comments` | Ajoute une note / commentaire libre sur une personne (`{ "content": "..." }`). |
| `DELETE` | `/api/v1/vaults/:vault_id/people/:person_id/comments/:comment_id` | Supprime un commentaire d'une personne. |
| `PATCH` | `/api/v1/vaults/:vault_id/people/:person_id/position` | Met à jour `(pos_x, pos_y)` après déplacement du rond sur le graphe. |
| `PUT` | `/api/v1/vaults/:vault_id/people/:person_id/photo` | Upload photo (`multipart/form-data`, max `5 Mo`, convertie côté Rust en WebP `512×512`). |
| `DELETE` | `/api/v1/vaults/:vault_id/people/:person_id/photo` | Supprime la photo (revient aux initiales). |
| `DELETE` | `/api/v1/vaults/:vault_id/people/:person_id` | Supprime la personne et ses liens dans ce coffre-fort. |
| `GET` | `/api/v1/media/:vault_id/:filename` | Sert la photo **uniquement aux membres authentifiés** du `vault_id` (jamais exposée en public !). |

### Exemple `GET /api/v1/vaults/:vault_id/people/:person_id/recap`
```json
{
  "person": {
    "id": "p-1",
    "first_name": "Emma",
    "last_name": "Laurent",
    "nicknames": ["Em", "La Boss", "Emmou"],
    "photo_url": "/api/v1/media/uuid-vault/p-1.webp"
  },
  "stats": [
    { "link_type_id": "lt-2", "label": "Ex", "color_hex": "#8B5CF6", "count": 2 },
    { "link_type_id": "lt-4", "label": "Embrouille", "color_hex": "#F59E0B", "count": 1 }
  ],
  "links": [
    {
      "id": "l-1",
      "other_person": { "id": "p-2", "first_name": "Lucas", "last_name": "Moreau", "photo_url": null },
      "link_type": { "id": "lt-2", "label": "Ex", "color_hex": "#8B5CF6", "icon_name": "heart.slash.fill" },
      "happened_at": "2025-09-10",
      "happened_at_label": null,
      "description": "Sont restés ensemble 8 mois.",
      "created_by": { "id": "u-2", "display_name": "Léa" },
      "created_at": "2026-11-12T18:30:00Z"
    }
  ]
}
```

---

## 6. Liens / Potins & Import Multi → Solo

| Méthode | Route | Description |
|---|---|---|
| `GET` | `/api/v1/vaults/:vault_id/link-types` | Liste les types de liens disponibles (globaux + custom du coffre-fort). |
| `POST` | `/api/v1/vaults/:vault_id/link-types` | *(Optionnel / extensible)* Ajoute un type de lien personnalisé dans ce coffre-fort. |
| `POST` | `/api/v1/vaults/:vault_id/links` | Crée un nouveau potin entre 2 personnes *(le backend trie automatiquement `person_a_id < person_b_id`)*. |
| `GET` | `/api/v1/vaults/:vault_id/links/:link_id` | Détail complet d'un potin au clic sur le lien (date, description, qui l'a ajouté + quand, statut import solo). |
| `PATCH` | `/api/v1/vaults/:vault_id/links/:link_id` | Modifie type, date ou description du potin. |
| `DELETE` | `/api/v1/vaults/:vault_id/links/:link_id` | Supprime un potin. |
| `POST` | `/api/v1/vaults/:vault_id/links/:link_id/import-to-solo` | **Ramène ce potin dans l'espace Solo** de l'utilisateur courant. |

### Détail de `POST /api/v1/vaults/:vault_id/links`
```json
// Requête
{
  "person_a_id": "p-1",
  "person_b_id": "p-2",
  "link_type_id": "lt-4",
  "happened_at": "2026-11-14",
  "happened_at_label": null,
  "description": "Grosse embrouille sur le balcon pendant l'anniv de Chloé."
}
```

### Détail de `POST /api/v1/vaults/:vault_id/links/:link_id/import-to-solo`
```json
// Requête (body vide {} accepté par défaut)
{
  // Optionnel : si l'utilisateur veut rattacher à des personnes déjà existantes dans son Solo
  "map_person_a_to_solo_id": null,
  "map_person_b_to_solo_id": null
}

// Réponse 201 Created
{
  "solo_link_id": "uuid-new-solo-link",
  "solo_person_a_id": "uuid-solo-p1",
  "solo_person_b_id": "uuid-solo-p2",
  "created_people_count": 2
}
// Ou 409 Conflict { "error": { "code": "ALREADY_IMPORTED", ... } } si déjà ramené dans le Solo
```

---

## 7. Temps réel — WebSocket (Coffres-forts multi)

Pour voir en direct les ronds et potins ajoutés par ses potes dans un coffre-fort partagé :

1. **Obtenir un ticket éphémère (`30 s`)** *(évite d'exposer le JWT dans l'URL des logs proxy)* :
   - `POST /api/v1/ws/ticket` → `{ "ticket": "wst_7c9a..." }`
2. **Se connecter au canal du coffre-fort** :
   - `GET wss://<domaine>/api/v1/ws/vaults/:vault_id?ticket=wst_7c9a...`
   - Le serveur vérifie le ticket + l'appartenance `vault_members` puis abonne la socket au `tokio::sync::broadcast` du coffre-fort.

### Événements poussés (Serveur → Clients)
Format uniforme :
```json
{
  "event": "link.created",
  "vault_id": "uuid-vault",
  "actor": { "id": "u-2", "display_name": "Léa" },
  "timestamp": "2026-12-04T22:40:00Z",
  "data": { /* objet person ou link complet */ }
}
```

| Événement | Quand il est émis |
|---|---|
| `person.created` | Un pote ajoute un nouveau rond dans le coffre-fort |
| `person.updated` | Prénom, nom, surnoms ou photo modifiés |
| `person.moved` | Position `(pos_x, pos_y)` déplacée *(throttlé côté client)* |
| `person.deleted` | Une personne a été supprimée |
| `link.created` | Un nouveau potin / lien coloré vient d'être ajouté |
| `link.updated` | Description, date ou type d'un potin modifié |
| `link.deleted` | Un potin a été supprimé |
| `member.joined` | Un nouveau pote vient de rejoindre via le code du coffre-fort |
| `member.left` | Un membre a quitté le coffre-fort |
