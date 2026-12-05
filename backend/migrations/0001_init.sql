-- Potins — Migration initiale PostgreSQL 16+ (SQLx)
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================
-- 1. UTILISATEURS & AUTHENTIFICATION (Apple / Google / Email)
-- ============================================================
CREATE TABLE users (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    display_name  TEXT NOT NULL,
    email         TEXT UNIQUE,
    password_hash TEXT,
    avatar_key    TEXT,
    avatar_color  TEXT NOT NULL DEFAULT '#FF4D6D',
    bio           TEXT NOT NULL DEFAULT '',
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE user_identities (
    id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id          UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    provider         TEXT NOT NULL CHECK (provider IN ('apple', 'google')),
    provider_subject TEXT NOT NULL,
    provider_email   TEXT,
    created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (provider, provider_subject)
);

CREATE INDEX idx_user_identities_user ON user_identities(user_id);

CREATE TABLE refresh_tokens (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash  TEXT NOT NULL UNIQUE,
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
    name        TEXT NOT NULL,
    code        TEXT,
    owner_id    UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (
        (kind = 'solo'   AND code IS NULL) OR
        (kind = 'shared' AND code IS NOT NULL AND length(code) >= 6)
    )
);

CREATE UNIQUE INDEX uq_vaults_one_solo_per_user
    ON vaults(owner_id) WHERE kind = 'solo';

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
    photo_key        TEXT,
    rating           SMALLINT CHECK (rating BETWEEN 1 AND 5),
    pos_x            DOUBLE PRECISION NOT NULL DEFAULT 0,
    pos_y            DOUBLE PRECISION NOT NULL DEFAULT 0,
    source_person_id UUID REFERENCES people(id) ON DELETE SET NULL,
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

CREATE UNIQUE INDEX uq_person_nickname
    ON person_nicknames(person_id, lower(trim(nickname)));

CREATE INDEX idx_person_nicknames_search
    ON person_nicknames(lower(nickname));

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
-- 4. TYPES DE LIENS (CHARTE GRAPHIQUE)
-- ============================================================
CREATE TABLE link_types (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    vault_id     UUID REFERENCES vaults(id) ON DELETE CASCADE,
    slug         TEXT NOT NULL,
    label        TEXT NOT NULL,
    color_hex    TEXT NOT NULL CHECK (color_hex ~ '^#[0-9A-Fa-f]{6}$'),
    stroke_style TEXT NOT NULL DEFAULT 'solid' CHECK (stroke_style IN ('solid', 'dashed', 'dotted')),
    icon_name    TEXT NOT NULL,
    sort_order   INT NOT NULL DEFAULT 0
);

CREATE UNIQUE INDEX uq_link_types_global_slug
    ON link_types(slug) WHERE vault_id IS NULL;

CREATE UNIQUE INDEX uq_link_types_vault_slug
    ON link_types(vault_id, slug) WHERE vault_id IS NOT NULL;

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
    happened_at             DATE,
    happened_at_label       TEXT,
    description             TEXT NOT NULL DEFAULT '',
    created_by              UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
    imported_from_vault_id  UUID REFERENCES vaults(id) ON DELETE SET NULL,
    imported_from_link_id   UUID REFERENCES gossip_links(id) ON DELETE SET NULL,
    original_author_name    TEXT,
    CHECK (person_a_id < person_b_id)
);

CREATE INDEX idx_gossip_links_vault   ON gossip_links(vault_id);
CREATE INDEX idx_gossip_links_personA ON gossip_links(person_a_id);
CREATE INDEX idx_gossip_links_personB ON gossip_links(person_b_id);
CREATE INDEX idx_gossip_links_type    ON gossip_links(vault_id, link_type_id);

CREATE UNIQUE INDEX uq_gossip_links_import_once
    ON gossip_links(vault_id, imported_from_link_id)
    WHERE imported_from_link_id IS NOT NULL;
