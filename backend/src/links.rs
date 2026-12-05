use axum::{
    extract::{Path, State},
    http::StatusCode,
    Json,
};
use chrono::{DateTime, NaiveDate, Utc};
use serde::{Deserialize, Serialize};
use sqlx::PgPool;
use uuid::Uuid;

use crate::{
    auth::AuthUser,
    error::{AppError, AppResult},
    state::AppState,
    vaults::assert_vault_member,
};

#[derive(Serialize, Clone, sqlx::FromRow)]
pub struct LinkTypeDto {
    pub id: Uuid,
    pub slug: String,
    pub label: String,
    pub color_hex: String,
    pub stroke_style: String,
    pub icon_name: String,
    pub sort_order: i32,
}

#[derive(Serialize, Clone)]
pub struct LinkAuthorDto {
    pub id: Uuid,
    pub display_name: String,
}

#[derive(Serialize, Clone)]
pub struct GossipLinkDto {
    pub id: Uuid,
    pub person_a_id: Uuid,
    pub person_b_id: Uuid,
    pub link_type_id: Uuid,
    pub happened_at: Option<NaiveDate>,
    pub happened_at_label: Option<String>,
    pub description: String,
    pub created_by: Option<LinkAuthorDto>,
    pub created_at: DateTime<Utc>,
    pub imported_from_vault_name: Option<String>,
    pub original_author_name: Option<String>,
    pub is_imported_in_solo: bool,
}

#[derive(sqlx::FromRow)]
struct GossipLinkRow {
    id: Uuid,
    person_a_id: Uuid,
    person_b_id: Uuid,
    link_type_id: Uuid,
    happened_at: Option<NaiveDate>,
    happened_at_label: Option<String>,
    description: String,
    created_by: Option<Uuid>,
    created_by_name: Option<String>,
    created_at: DateTime<Utc>,
    imported_from_vault_name: Option<String>,
    original_author_name: Option<String>,
    is_imported_in_solo: bool,
}

impl From<GossipLinkRow> for GossipLinkDto {
    fn from(r: GossipLinkRow) -> Self {
        let created_by = match (r.created_by, r.created_by_name) {
            (Some(id), Some(display_name)) => Some(LinkAuthorDto { id, display_name }),
            _ => None,
        };
        Self {
            id: r.id,
            person_a_id: r.person_a_id,
            person_b_id: r.person_b_id,
            link_type_id: r.link_type_id,
            happened_at: r.happened_at,
            happened_at_label: r.happened_at_label,
            description: r.description,
            created_by,
            created_at: r.created_at,
            imported_from_vault_name: r.imported_from_vault_name,
            original_author_name: r.original_author_name,
            is_imported_in_solo: r.is_imported_in_solo,
        }
    }
}

#[derive(Deserialize)]
pub struct CreateLinkTypeRequest {
    pub label: String,
    pub color_hex: String,
    pub stroke_style: Option<String>,
    pub icon_name: Option<String>,
}

#[derive(Deserialize)]
pub struct CreateLinkRequest {
    pub person_a_id: Uuid,
    pub person_b_id: Uuid,
    pub link_type_id: Uuid,
    pub happened_at: Option<NaiveDate>,
    pub happened_at_label: Option<String>,
    pub description: Option<String>,
}

#[derive(Deserialize)]
pub struct PatchLinkRequest {
    pub link_type_id: Option<Uuid>,
    pub happened_at: Option<NaiveDate>,
    pub happened_at_label: Option<String>,
    pub description: Option<String>,
}

#[derive(Deserialize, Default)]
pub struct ImportToSoloRequest {
    pub map_person_a_to_solo_id: Option<Uuid>,
    pub map_person_b_to_solo_id: Option<Uuid>,
}

#[derive(Serialize)]
pub struct ImportToSoloResponse {
    pub solo_link_id: Uuid,
    pub solo_person_a_id: Uuid,
    pub solo_person_b_id: Uuid,
    pub created_people_count: usize,
}

pub async fn fetch_link_types_for_vault(db: &PgPool, vault_id: Uuid) -> AppResult<Vec<LinkTypeDto>> {
    let rows = sqlx::query_as::<_, LinkTypeDto>(
        "SELECT id, slug, label, color_hex, stroke_style, icon_name, sort_order
         FROM link_types
         WHERE vault_id IS NULL OR vault_id = $1
         ORDER BY sort_order ASC, label ASC",
    )
    .bind(vault_id)
    .fetch_all(db)
    .await?;
    Ok(rows)
}

pub async fn fetch_links_for_vault(
    db: &PgPool,
    vault_id: Uuid,
    current_user_id: Uuid,
) -> AppResult<Vec<GossipLinkDto>> {
    let rows = sqlx::query_as::<_, GossipLinkRow>(
        "SELECT
            g.id,
            g.person_a_id,
            g.person_b_id,
            g.link_type_id,
            g.happened_at,
            g.happened_at_label,
            g.description,
            g.created_by,
            u.display_name AS created_by_name,
            g.created_at,
            iv.name AS imported_from_vault_name,
            g.original_author_name,
            EXISTS(
                SELECT 1
                FROM gossip_links sl
                JOIN vaults sv ON sv.id = sl.vault_id
                WHERE sv.owner_id = $2
                  AND sv.kind = 'solo'
                  AND sl.imported_from_link_id = g.id
            ) AS is_imported_in_solo
         FROM gossip_links g
         LEFT JOIN users u ON u.id = g.created_by
         LEFT JOIN vaults iv ON iv.id = g.imported_from_vault_id
         WHERE g.vault_id = $1
         ORDER BY g.created_at DESC",
    )
    .bind(vault_id)
    .bind(current_user_id)
    .fetch_all(db)
    .await?;

    Ok(rows.into_iter().map(Into::into).collect())
}

async fn fetch_single_link(
    db: &PgPool,
    vault_id: Uuid,
    link_id: Uuid,
    current_user_id: Uuid,
) -> AppResult<GossipLinkDto> {
    let row = sqlx::query_as::<_, GossipLinkRow>(
        "SELECT
            g.id,
            g.person_a_id,
            g.person_b_id,
            g.link_type_id,
            g.happened_at,
            g.happened_at_label,
            g.description,
            g.created_by,
            u.display_name AS created_by_name,
            g.created_at,
            iv.name AS imported_from_vault_name,
            g.original_author_name,
            EXISTS(
                SELECT 1
                FROM gossip_links sl
                JOIN vaults sv ON sv.id = sl.vault_id
                WHERE sv.owner_id = $3
                  AND sv.kind = 'solo'
                  AND sl.imported_from_link_id = g.id
            ) AS is_imported_in_solo
         FROM gossip_links g
         LEFT JOIN users u ON u.id = g.created_by
         LEFT JOIN vaults iv ON iv.id = g.imported_from_vault_id
         WHERE g.vault_id = $1 AND g.id = $2",
    )
    .bind(vault_id)
    .bind(link_id)
    .bind(current_user_id)
    .fetch_optional(db)
    .await?
    .ok_or_else(|| AppError::not_found("LINK_NOT_FOUND", "Potin introuvable."))?;

    Ok(row.into())
}

pub async fn list_link_types(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(vault_id): Path<Uuid>,
) -> AppResult<Json<Vec<LinkTypeDto>>> {
    assert_vault_member(&state.db, vault_id, auth.user_id).await?;
    let types = fetch_link_types_for_vault(&state.db, vault_id).await?;
    Ok(Json(types))
}

pub async fn create_link_type(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(vault_id): Path<Uuid>,
    Json(req): Json<CreateLinkTypeRequest>,
) -> AppResult<(StatusCode, Json<LinkTypeDto>)> {
    assert_vault_member(&state.db, vault_id, auth.user_id).await?;

    let label = req.label.trim().to_string();
    if label.is_empty() || label.len() > 40 {
        return Err(AppError::bad_request("INVALID_LABEL", "Nom de type invalide."));
    }
    let slug: String = label
        .to_lowercase()
        .chars()
        .map(|c| if c.is_ascii_alphanumeric() { c } else { '_' })
        .collect();
    let stroke_style = req.stroke_style.unwrap_or_else(|| "solid".to_string());
    let icon_name = req.icon_name.unwrap_or_else(|| "link".to_string());

    let dto = sqlx::query_as::<_, LinkTypeDto>(
        "INSERT INTO link_types (vault_id, slug, label, color_hex, stroke_style, icon_name, sort_order)
         VALUES ($1, $2, $3, $4, $5, $6, 99)
         RETURNING id, slug, label, color_hex, stroke_style, icon_name, sort_order",
    )
    .bind(vault_id)
    .bind(&slug)
    .bind(&label)
    .bind(req.color_hex.trim())
    .bind(&stroke_style)
    .bind(&icon_name)
    .fetch_one(&state.db)
    .await?;

    Ok((StatusCode::CREATED, Json(dto)))
}

pub async fn create_link(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(vault_id): Path<Uuid>,
    Json(req): Json<CreateLinkRequest>,
) -> AppResult<(StatusCode, Json<GossipLinkDto>)> {
    assert_vault_member(&state.db, vault_id, auth.user_id).await?;

    if req.person_a_id == req.person_b_id {
        return Err(AppError::bad_request(
            "SELF_LINK_FORBIDDEN",
            "Impossible de relier une personne à elle-même.",
        ));
    }

    // Verify both people belong to this vault
    let count: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM people WHERE vault_id = $1 AND id IN ($2, $3)",
    )
    .bind(vault_id)
    .bind(req.person_a_id)
    .bind(req.person_b_id)
    .fetch_one(&state.db)
    .await?;

    if count != 2 {
        return Err(AppError::bad_request(
            "PEOPLE_NOT_IN_VAULT",
            "Les deux personnes doivent appartenir à ce coffre-fort.",
        ));
    }

    // Canonical ordering (person_a_id < person_b_id) while allowing multigraph links
    let (a_id, b_id) = if req.person_a_id < req.person_b_id {
        (req.person_a_id, req.person_b_id)
    } else {
        (req.person_b_id, req.person_a_id)
    };

    let link_id: Uuid = sqlx::query_scalar(
        "INSERT INTO gossip_links
            (vault_id, person_a_id, person_b_id, link_type_id, happened_at, happened_at_label, description, created_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         RETURNING id",
    )
    .bind(vault_id)
    .bind(a_id)
    .bind(b_id)
    .bind(req.link_type_id)
    .bind(req.happened_at)
    .bind(req.happened_at_label.as_deref().map(str::trim).filter(|s| !s.is_empty()))
    .bind(req.description.unwrap_or_default().trim())
    .bind(auth.user_id)
    .fetch_one(&state.db)
    .await?;

    let dto = fetch_single_link(&state.db, vault_id, link_id, auth.user_id).await?;
    state.broadcast(vault_id, "link.created", auth.user_id, auth.display_name, dto.clone());
    Ok((StatusCode::CREATED, Json(dto)))
}

pub async fn get_link(
    State(state): State<AppState>,
    auth: AuthUser,
    Path((vault_id, link_id)): Path<(Uuid, Uuid)>,
) -> AppResult<Json<GossipLinkDto>> {
    assert_vault_member(&state.db, vault_id, auth.user_id).await?;
    let dto = fetch_single_link(&state.db, vault_id, link_id, auth.user_id).await?;
    Ok(Json(dto))
}

pub async fn patch_link(
    State(state): State<AppState>,
    auth: AuthUser,
    Path((vault_id, link_id)): Path<(Uuid, Uuid)>,
    Json(req): Json<PatchLinkRequest>,
) -> AppResult<Json<GossipLinkDto>> {
    assert_vault_member(&state.db, vault_id, auth.user_id).await?;

    let res = sqlx::query(
        "UPDATE gossip_links
         SET link_type_id      = COALESCE($1, link_type_id),
             happened_at       = COALESCE($2, happened_at),
             happened_at_label = COALESCE($3, happened_at_label),
             description       = COALESCE($4, description),
             updated_at        = now()
         WHERE id = $5 AND vault_id = $6",
    )
    .bind(req.link_type_id)
    .bind(req.happened_at)
    .bind(req.happened_at_label.as_deref().map(str::trim))
    .bind(req.description.as_deref().map(str::trim))
    .bind(link_id)
    .bind(vault_id)
    .execute(&state.db)
    .await?;

    if res.rows_affected() == 0 {
        return Err(AppError::not_found("LINK_NOT_FOUND", "Potin introuvable."));
    }

    let dto = fetch_single_link(&state.db, vault_id, link_id, auth.user_id).await?;
    state.broadcast(vault_id, "link.updated", auth.user_id, auth.display_name, dto.clone());
    Ok(Json(dto))
}

pub async fn delete_link(
    State(state): State<AppState>,
    auth: AuthUser,
    Path((vault_id, link_id)): Path<(Uuid, Uuid)>,
) -> AppResult<StatusCode> {
    assert_vault_member(&state.db, vault_id, auth.user_id).await?;

    let res = sqlx::query("DELETE FROM gossip_links WHERE id = $1 AND vault_id = $2")
        .bind(link_id)
        .bind(vault_id)
        .execute(&state.db)
        .await?;

    if res.rows_affected() == 0 {
        return Err(AppError::not_found("LINK_NOT_FOUND", "Potin introuvable."));
    }

    state.broadcast(
        vault_id,
        "link.deleted",
        auth.user_id,
        auth.display_name,
        serde_json::json!({ "id": link_id }),
    );

    Ok(StatusCode::NO_CONTENT)
}

#[derive(sqlx::FromRow)]
struct SourcePersonCopy {
    first_name: String,
    last_name: String,
    photo_key: Option<String>,
    pos_x: f64,
    pos_y: f64,
}

async fn ensure_person_in_solo(
    tx: &mut sqlx::Transaction<'_, sqlx::Postgres>,
    media_dir: &std::path::Path,
    source_vault_id: Uuid,
    source_person_id: Uuid,
    solo_vault_id: Uuid,
    user_id: Uuid,
    explicit_target: Option<Uuid>,
) -> AppResult<(Uuid, bool)> {
    if let Some(target_id) = explicit_target {
        let valid: bool = sqlx::query_scalar(
            "SELECT EXISTS(SELECT 1 FROM people WHERE id = $1 AND vault_id = $2)",
        )
        .bind(target_id)
        .bind(solo_vault_id)
        .fetch_one(&mut **tx)
        .await?;
        if valid {
            return Ok((target_id, false));
        }
    }

    // Reuse if already imported from this source person
    if let Some(existing_id) = sqlx::query_scalar::<_, Uuid>(
        "SELECT id FROM people WHERE vault_id = $1 AND source_person_id = $2",
    )
    .bind(solo_vault_id)
    .bind(source_person_id)
    .fetch_optional(&mut **tx)
    .await?
    {
        return Ok((existing_id, false));
    }

    let src = sqlx::query_as::<_, SourcePersonCopy>(
        "SELECT first_name, last_name, photo_key, pos_x, pos_y
         FROM people WHERE id = $1 AND vault_id = $2",
    )
    .bind(source_person_id)
    .bind(source_vault_id)
    .fetch_one(&mut **tx)
    .await?;

    let new_id: Uuid = sqlx::query_scalar(
        "INSERT INTO people (vault_id, first_name, last_name, pos_x, pos_y, source_person_id, created_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING id",
    )
    .bind(solo_vault_id)
    .bind(&src.first_name)
    .bind(&src.last_name)
    .bind(src.pos_x)
    .bind(src.pos_y)
    .bind(source_person_id)
    .bind(user_id)
    .fetch_one(&mut **tx)
    .await?;

    // Copy nicknames
    sqlx::query(
        "INSERT INTO person_nicknames (person_id, nickname)
         SELECT $1, nickname FROM person_nicknames WHERE person_id = $2
         ON CONFLICT DO NOTHING",
    )
    .bind(new_id)
    .bind(source_person_id)
    .execute(&mut **tx)
    .await?;

    // Copy sovereign photo file if present
    if let Some(ref src_key) = src.photo_key {
        let src_path = media_dir.join(source_vault_id.to_string()).join(src_key);
        if let Ok(bytes) = tokio::fs::read(&src_path).await {
            let dst_dir = media_dir.join(solo_vault_id.to_string());
            if tokio::fs::create_dir_all(&dst_dir).await.is_ok() {
                let dst_key = format!("{new_id}.jpg");
                if tokio::fs::write(dst_dir.join(&dst_key), bytes).await.is_ok() {
                    sqlx::query("UPDATE people SET photo_key = $1 WHERE id = $2")
                        .bind(&dst_key)
                        .bind(new_id)
                        .execute(&mut **tx)
                        .await?;
                }
            }
        }
    }

    Ok((new_id, true))
}

pub async fn import_link_to_solo(
    State(state): State<AppState>,
    auth: AuthUser,
    Path((vault_id, link_id)): Path<(Uuid, Uuid)>,
    body: Option<Json<ImportToSoloRequest>>,
) -> AppResult<(StatusCode, Json<ImportToSoloResponse>)> {
    assert_vault_member(&state.db, vault_id, auth.user_id).await?;
    let req = body.map(|b| b.0).unwrap_or_default();

    let solo_vault_id: Uuid = sqlx::query_scalar(
        "SELECT id FROM vaults WHERE owner_id = $1 AND kind = 'solo'",
    )
    .bind(auth.user_id)
    .fetch_one(&state.db)
    .await?;

    if solo_vault_id == vault_id {
        return Err(AppError::bad_request(
            "ALREADY_IN_SOLO",
            "Ce potin est déjà dans ton espace solo.",
        ));
    }

    let src = fetch_single_link(&state.db, vault_id, link_id, auth.user_id).await?;
    if src.is_imported_in_solo {
        return Err(AppError::conflict(
            "ALREADY_IMPORTED",
            "Tu as déjà importé ce potin dans ton espace solo.",
        ));
    }

    let mut tx = state.db.begin().await?;

    let (solo_a, created_a) = ensure_person_in_solo(
        &mut tx,
        &state.config.media_dir,
        vault_id,
        src.person_a_id,
        solo_vault_id,
        auth.user_id,
        req.map_person_a_to_solo_id,
    )
    .await?;

    let (solo_b, created_b) = ensure_person_in_solo(
        &mut tx,
        &state.config.media_dir,
        vault_id,
        src.person_b_id,
        solo_vault_id,
        auth.user_id,
        req.map_person_b_to_solo_id,
    )
    .await?;

    let (ordered_a, ordered_b) = if solo_a < solo_b {
        (solo_a, solo_b)
    } else {
        (solo_b, solo_a)
    };

    let orig_author = src
        .created_by
        .map(|u| u.display_name)
        .or(src.original_author_name);

    let solo_link_id: Uuid = sqlx::query_scalar(
        "INSERT INTO gossip_links
            (vault_id, person_a_id, person_b_id, link_type_id, happened_at, happened_at_label,
             description, created_by, imported_from_vault_id, imported_from_link_id, original_author_name)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
         RETURNING id",
    )
    .bind(solo_vault_id)
    .bind(ordered_a)
    .bind(ordered_b)
    .bind(src.link_type_id)
    .bind(src.happened_at)
    .bind(&src.happened_at_label)
    .bind(&src.description)
    .bind(auth.user_id)
    .bind(vault_id)
    .bind(link_id)
    .bind(&orig_author)
    .fetch_one(&mut *tx)
    .await?;

    tx.commit().await?;

    Ok((
        StatusCode::CREATED,
        Json(ImportToSoloResponse {
            solo_link_id,
            solo_person_a_id: ordered_a,
            solo_person_b_id: ordered_b,
            created_people_count: usize::from(created_a) + usize::from(created_b),
        }),
    ))
}
