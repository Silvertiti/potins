# Potins — Schéma de Base de Données (PostgreSQL)

> Schéma PostgreSQL souverain, conçu pour **Rust (`Axum` + `SQLx`)**.
> Couvre : comptes (Apple / Google / Email+mdp), espace solo, coffres-forts multi par code, personnes + photos + surnoms multiples, multigraphe de liens colorés, traçabilité et import multi → solo.

---

## 1. Vue d'ensemble (Diagramme ER)

```mermaid
erDiagram
    users ||--o{ user_identities : "se connecte via"
    users ||--o{ refresh_tokens : "possède"
    users ||--o{ vault_members : "membre de"
    vaults ||--o{ vault_members : "contient"
    vaults ||--o{ people : "héberge"
    vaults ||--o{ link_types : "personnalise"
    vaults ||--o{ gossip_links : "contient"
    people ||--o{ person_nicknames : "a plusieurs surnoms"
    people ||--o{ gossip_links : "person_a / person_b"
    link_types ||--o{ gossip_links : "catégorise"
    users ||--o{ gossip_links : "ajouté par"

    users {
        uuid id PK
        text display_name
        text email UK
        text password_hash
        text avatar_key
        timestamptz created_at
    }

    user_identities {
        uuid id PK
        uuid user_id FK
        text provider
        text provider_subject
    }

    vaults {
        uuid id PK
        text kind
        text name
        text code UK
        uuid owner_id FK
        timestamptz created_at
    }

    vault_members {
        uuid vault_id PK,FK
        uuid user_id PK,FK
        text role
        timestamptz joined_at
    }

    people {
        uuid id PK
        uuid vault_id FK
        text first_name
        text last_name
        text photo_key
        float8 pos_x
        float8 pos_y
        uuid source_person_id FK
        uuid created_by FK
    }

    person_nicknames {
        uuid id PK
        uuid person_id FK
        text nickname
    }

    link_types {
        uuid id PK
        uuid vault_id FK
        text slug
        text label
        text color_hex
        text stroke_style
        text icon_name
    }

    gossip_links {
        uuid id PK
        uuid vault_id FK
        uuid person_a_id FK
        uuid person_b_id FK
        uuid link_type_id FK
        date happened_at
        text happened_at_label
        text description
        uuid created_by FK
        timestamptz created_at
        uuid imported_from_vault_id FK
        uuid imported_from_link_id FK
    }
```

---

## 2. Les 4 choix d'architecture clés

1. **Solo & Coffres-forts unifiés dans `vaults`** (`kind = 'solo' | 'shared'`) :
   - À la création d'un compte, 1 coffre `'solo'` privé est créé automatiquement pour l'utilisateur (`code = NULL`).
   - Un coffre `'shared'` possède un **`name`** et un **`code`** numérique/alphanumérique unique (ex : `482910`) permettant de le rejoindre.
   - Résultat : le même code backend et le même composant graphe servent pour l'espace solo et les coffres-forts multi.
2. **Multigraphe natif (`gossip_links`)** :
   - **Pas de contrainte `UNIQUE(person_a_id, person_b_id)`** → deux mêmes personnes peuvent avoir plusieurs liens simultanés (ex : *Ex* + *Embrouille*).
   - Contrainte `CHECK (person_a_id < person_b_id)` → empêche qu'une personne soit reliée à elle-même et garantit un ordre canonique unique (A↔B toujours stocké dans le même sens).
3. **Surnoms multiples (`person_nicknames`)** :
   - Table dédiée 1-N avec index unique insensible à la casse (`lower(nickname)`), permettant une recherche instantanée par prénom, nom ou n'importe quel surnom.
4. **Import Multi → Solo propre et sans doublon** :
   - Lorsqu'un utilisateur importe un potin d'un coffre-fort partagé vers son espace solo :
     - Les personnes sont copiées/rattachées dans son solo via `people.source_person_id` (évite de recréer un rond si la personne a déjà été importée).
     - Le potin est copié dans le solo avec `imported_from_vault_id`, `imported_from_link_id` et `original_author_name` (pour garder la provenance même si le coffre-fort est quitté plus tard).
     - Un index unique partiel empêche d'importer 2 fois le même potin dans son solo.

---

## 3. Script SQL complet (PostgreSQL 16+ / `SQLx`)

```sql
-- Extensions utiles
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================
-- 1. UTILISATEURS & AUTHENTIFICATION (Apple / Google / Email)
-- ============================================================
CREATE TABLE users (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    display_name  TEXT NOT NULL,                       -- Nom affiché comme auteur dans les coffres-forts
    email         TEXT UNIQUE,                         -- Normalisé en minuscules côté Rust
    password_hash TEXT,                                -- Argon2id (NULL si compte Apple/Google uniquement)
    avatar_key    TEXT,                                -- Photo de profil (PP) sur le stockage souverain
    avatar_color  TEXT NOT NULL DEFAULT '#FF4D6D',     -- Couleur perso de l'utilisateur
    bio           TEXT NOT NULL DEFAULT '',            -- Courte bio / statut perso
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE user_identities (
    id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id          UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    provider         TEXT NOT NULL CHECK (provider IN ('apple', 'google')),
    provider_subject TEXT NOT NULL,                    -- Claim `sub` vérifié via JWKS Apple/Google
    provider_email   TEXT,
    created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (provider, provider_subject)
);

CREATE INDEX idx_user_identities_user ON user_identities(user_id);

CREATE TABLE refresh_tokens (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash  TEXT NOT NULL UNIQUE,                  -- SHA-256 du refresh token
    device_name TEXT,
    expires_at  TIMESTAMPTZ NOT NULL,
    revoked_at  TIMESTAMPTZ,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_refresh_tokens_user ON refresh_tokens(user_id) WHERE revoked_at IS NULL;

-- ============================================================
-- 2. ESPACES : SOLO & COFFRES-FORTS PARTAGÉS
-- ============================================================
CREATE TABLE vaults (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    kind        TEXT NOT NULL CHECK (kind IN ('solo', 'shared')),
    name        TEXT NOT NULL,                         -- ex: "Mon Solo" ou "Bande du Lycée"
    code        TEXT,                                  -- Code pour rejoindre (ex: "482910"), NULL si solo
    owner_id    UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (
        (kind = 'solo'   AND code IS NULL) OR
        (kind = 'shared' AND code IS NOT NULL AND length(code) >= 6)
    )
);

-- Un seul espace solo par utilisateur
CREATE UNIQUE INDEX uq_vaults_one_solo_per_user
    ON vaults(owner_id) WHERE kind = 'solo';

-- Code unique parmi tous les coffres-forts partagés
CREATE UNIQUE INDEX uq_vaults_shared_code
    ON vaults(upper(code)) WHERE kind = 'shared';

CREATE TABLE vault_members (
    vault_id  UUID NOT NULL REFERENCES vaults(id) ON DELETE CASCADE,
    user_id   UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role      TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('owner', 'member')),
    joined_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (vault_id, user_id)
);

CREATE INDEX idx_vault_members_user ON vault_members(user_id);

-- ============================================================
-- 3. PERSONNES (NŒUDS DU GRAPHE) & SURNOMS MULTIPLES
-- ============================================================
CREATE TABLE people (
    id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    vault_id         UUID NOT NULL REFERENCES vaults(id) ON DELETE CASCADE,
    first_name       TEXT NOT NULL,
    last_name        TEXT NOT NULL DEFAULT '',
    photo_key        TEXT,                             -- Photo de la personne (stockage souverain)
    rating           SMALLINT CHECK (rating BETWEEN 1 AND 5), -- Note optionnelle (1 à 5 étoiles)
    pos_x            DOUBLE PRECISION NOT NULL DEFAULT 0,
    pos_y            DOUBLE PRECISION NOT NULL DEFAULT 0,
    source_person_id UUID REFERENCES people(id) ON DELETE SET NULL, -- Lien vers la personne d'origine si importée en solo
    created_by       UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_people_vault ON people(vault_id);
CREATE INDEX idx_people_source ON people(vault_id, source_person_id)
    WHERE source_person_id IS NOT NULL;

CREATE TABLE person_nicknames (
    id        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    person_id UUID NOT NULL REFERENCES people(id) ON DELETE CASCADE,
    nickname  TEXT NOT NULL CHECK (length(trim(nickname)) > 0)
);

-- Pas de doublon exact de surnom (insensible à la casse) pour une même personne
CREATE UNIQUE INDEX uq_person_nickname
    ON person_nicknames(person_id, lower(trim(nickname)));

CREATE INDEX idx_person_nicknames_search
    ON person_nicknames(lower(nickname));

-- Commentaires & notes libres attachés à une personne
CREATE TABLE person_comments (
    id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    person_id  UUID NOT NULL REFERENCES people(id) ON DELETE CASCADE,
    author_id  UUID REFERENCES users(id) ON DELETE SET NULL,
    content    TEXT NOT NULL CHECK (length(trim(content)) > 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_person_comments_person
    ON person_comments(person_id, created_at DESC);

-- ============================================================
-- 4. TYPES DE LIENS (COULEURS & STYLES DE LA CHARTE)
-- ============================================================
CREATE TABLE link_types (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    vault_id     UUID REFERENCES vaults(id) ON DELETE CASCADE, -- NULL = type global par défaut
    slug         TEXT NOT NULL,
    label        TEXT NOT NULL,
    color_hex    TEXT NOT NULL CHECK (color_hex ~ '^#[0-9A-Fa-f]{6}$'),
    stroke_style TEXT NOT NULL DEFAULT 'solid' CHECK (stroke_style IN ('solid', 'dashed', 'dotted')),
    icon_name    TEXT NOT NULL,                                -- Nom SF Symbol (cf. CHARTE_GRAPHIQUE.md)
    sort_order   INT NOT NULL DEFAULT 0
);

CREATE UNIQUE INDEX uq_link_types_global_slug
    ON link_types(slug) WHERE vault_id IS NULL;

CREATE UNIQUE INDEX uq_link_types_vault_slug
    ON link_types(vault_id, slug) WHERE vault_id IS NOT NULL;

-- Seed des types de liens par défaut (alignés sur CHARTE_GRAPHIQUE.md)
INSERT INTO link_types (vault_id, slug, label, color_hex, stroke_style, icon_name, sort_order) VALUES
    (NULL, 'hookup', 'Couché ensemble', '#FF4D6D', 'solid',  'flame.fill',       1),
    (NULL, 'ex',     'Ex',              '#8B5CF6', 'dashed', 'heart.slash.fill', 2),
    (NULL, 'flirt',  'Flirt / Crush',   '#EC4899', 'solid',  'sparkles',         3),
    (NULL, 'beef',   'Embrouille',      '#F59E0B', 'solid',  'bolt.fill',        4),
    (NULL, 'duo',    'Meilleurs potes', '#10B981', 'solid',  'link',             5),
    (NULL, 'rumor',  'Rumeur / Secret', '#3B82F6', 'dotted', 'waveform',         6);

-- ============================================================
-- 5. POTINS / LIENS DU MULTIGRAPHE
-- ============================================================
CREATE TABLE gossip_links (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    vault_id                UUID NOT NULL REFERENCES vaults(id) ON DELETE CASCADE,
    person_a_id             UUID NOT NULL REFERENCES people(id) ON DELETE CASCADE,
    person_b_id             UUID NOT NULL REFERENCES people(id) ON DELETE CASCADE,
    link_type_id            UUID NOT NULL REFERENCES link_types(id) ON DELETE RESTRICT,

    -- Détails du potin (au clic sur le lien)
    happened_at             DATE,                      -- Date exacte si connue
    happened_at_label       TEXT,                      -- Optionnel si date approximative (ex: "Été 2025")
    description             TEXT NOT NULL DEFAULT '',

    -- Traçabilité (qui l'a ajouté et quand)
    created_by              UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT now(),

    -- Provenance si importé d'un coffre-fort multi vers l'espace solo
    imported_from_vault_id  UUID REFERENCES vaults(id) ON DELETE SET NULL,
    imported_from_link_id   UUID REFERENCES gossip_links(id) ON DELETE SET NULL,
    original_author_name    TEXT,                      -- Snapshot du nom de l'auteur d'origine

    -- Empêche l'auto-lien et normalise l'ordre A < B (multigraphe autorisé !)
    CHECK (person_a_id < person_b_id)
);

CREATE INDEX idx_gossip_links_vault   ON gossip_links(vault_id);
CREATE INDEX idx_gossip_links_personA ON gossip_links(person_a_id);
CREATE INDEX idx_gossip_links_personB ON gossip_links(person_b_id);
CREATE INDEX idx_gossip_links_type    ON gossip_links(vault_id, link_type_id);

-- Empêche d'importer 2 fois le même potin dans un même espace solo
CREATE UNIQUE INDEX uq_gossip_links_import_once
    ON gossip_links(vault_id, imported_from_link_id)
    WHERE imported_from_link_id IS NOT NULL;
```

---

## 4. Règles d'intégrité côté API Rust (`Axum`)

À vérifier systématiquement dans les handlers/transactions SQLx :
- **Appartenance au coffre-fort** : avant toute lecture ou écriture sur `vault_id`, vérifier que `user_id` est présent dans `vault_members` pour ce `vault_id`.
- **Cohérence du graphe** : lors de la création d'un `gossip_link`, vérifier que `person_a_id` et `person_b_id` appartiennent bien au même `vault_id` (et trier les deux UUID pour garantir `person_a_id < person_b_id`).
- **Génération du code coffre-fort** : code aléatoire cryptographique (`rand::rngs::OsRng`) à 6 chiffres ou 6 caractères sans ambiguïté (ex : `482910`), avec rate-limiting sur l'endpoint `POST /vaults/join` pour empêcher le brute-force des codes !
- **Recherche de personnes** : recherche combinée sur `people.first_name`, `people.last_name` et `person_nicknames.nickname` (avec `ILIKE` ou `pg_trgm`).
- **Récap d'une personne** : 1 requête récupère la fiche (`people`), ses surnoms (`person_nicknames`) et tous ses `gossip_links` (`WHERE person_a_id = $1 OR person_b_id = $1`) joints avec `link_types` et l'auteur (`users.display_name`).
