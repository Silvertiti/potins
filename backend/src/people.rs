use std::collections::HashMap;
use std::io::Cursor;

use axum::{
    extract::{Multipart, Path, Query, State},
    http::{header, StatusCode},
    response::IntoResponse,
    Json,
};
use chrono::{DateTime, NaiveDate, Utc};
use image::ImageFormat;
use serde::{Deserialize, Serialize};
use uuid::Uuid;

use crate::{
    auth::AuthUser,
    error::{AppError, AppResult},
    links::{LinkTypeDto, GossipLinkDto},
    state::AppState,
    vaults::assert_vault_member,
};

#[derive(Serialize, Clone)]
pub struct PersonCommentDto {
    pub id: Uuid,
    pub content: String,
    pub author_name: String,
    pub created_at: DateTime<Utc>,
}

#[derive(Serialize, Clone)]
pub struct PersonDto {
    pub id: Uuid,
    pub first_name: String,
    pub last_name: String,
    pub nicknames: Vec<String>,
    pub photo_url: Option<String>,
    pub rating: Option<i16>,
    pub comments: Vec<PersonCommentDto>,
    pub pos_x: f64,
    pub pos_y: f64,
}

#[derive(sqlx::FromRow)]
struct PersonRow {
    id: Uuid,
    vault_id: Uuid,
    first_name: String,
    last_name: String,
    photo_key: Option<String>,
    rating: Option<i16>,
    pos_x: f64,
    pos_y: f64,
}

#[derive(sqlx::FromRow)]
struct PersonCommentRow {
    id: Uuid,
    person_id: Uuid,
    content: String,
    author_name: Option<String>,
    created_at: DateTime<Utc>,
}

#[derive(Serialize)]
pub struct VaultHeaderDto {
    pub id: Uuid,
    pub kind: String,
    pub name: String,
    pub code: Option<String>,
}

#[derive(Serialize)]
pub struct GraphResponse {
    pub vault: VaultHeaderDto,
    pub link_types: Vec<LinkTypeDto>,
    pub people: Vec<PersonDto>,
    pub links: Vec<GossipLinkDto>,
}

#[derive(Deserialize)]
pub struct SearchQuery {
    pub q: String,
}

#[derive(Deserialize)]
pub struct CreatePersonRequest {
    pub first_name: String,
    pub last_name: Option<String>,
    pub nicknames: Option<Vec<String>>,
    pub pos_x: Option<f64>,
    pub pos_y: Option<f64>,
}

#[derive(Deserialize)]
pub struct PatchPersonRequest {
    pub first_name: Option<String>,
    pub last_name: Option<String>,
    pub nicknames: Option<Vec<String>>,
    /// 1..=5 sets the rating; 0 clears the rating
    pub rating: Option<i16>,
}

#[derive(Deserialize)]
pub struct CreateCommentRequest {
    pub content: String,
}

#[derive(Deserialize)]
pub struct PositionRequest {
    pub pos_x: f64,
    pub pos_y: f64,
}

#[derive(Serialize)]
pub struct PersonStatDto {
    pub link_type_id: Uuid,
    pub label: String,
    pub color_hex: String,
    pub count: usize,
}

#[derive(Serialize)]
pub struct RecapOtherPerson {
    pub id: Uuid,
    pub first_name: String,
    pub last_name: String,
    pub photo_url: Option<String>,
}

#[derive(Serialize)]
pub struct RecapLinkItem {
    pub id: Uuid,
    pub other_person: RecapOtherPerson,
    pub link_type: LinkTypeDto,
    pub happened_at: Option<NaiveDate>,
    pub happened_at_label: Option<String>,
    pub description: String,
    pub created_by_name: Option<String>,
    pub created_at: DateTime<Utc>,
}

#[derive(Serialize)]
pub struct PersonRecapResponse {
    pub person: PersonDto,
    pub stats: Vec<PersonStatDto>,
    pub links: Vec<RecapLinkItem>,
}

pub fn format_photo_url(vault_id: Uuid, photo_key: &Option<String>) -> Option<String> {
    photo_key
        .as_ref()
        .map(|k| format!("/api/v1/media/{vault_id}/{k}"))
}

async fn load_nicknames_map(
    db: &sqlx::PgPool,
    person_ids: &[Uuid],
) -> AppResult<HashMap<Uuid, Vec<String>>> {
    if person_ids.is_empty() {
        return Ok(HashMap::new());
    }
    let rows: Vec<(Uuid, String)> = sqlx::query_as(
        "SELECT person_id, nickname
         FROM person_nicknames
         WHERE person_id = ANY($1)
         ORDER BY nickname ASC",
    )
    .bind(person_ids)
    .fetch_all(db)
    .await?;

    let mut map: HashMap<Uuid, Vec<String>> = HashMap::new();
    for (pid, nick) in rows {
        map.entry(pid).or_default().push(nick);
    }
    Ok(map)
}

async fn load_comments_map(
    db: &sqlx::PgPool,
    person_ids: &[Uuid],
) -> AppResult<HashMap<Uuid, Vec<PersonCommentDto>>> {
    if person_ids.is_empty() {
        return Ok(HashMap::new());
    }
    let rows = sqlx::query_as::<_, PersonCommentRow>(
        "SELECT c.id, c.person_id, c.content, u.display_name AS author_name, c.created_at
         FROM person_comments c
         LEFT JOIN users u ON u.id = c.author_id
         WHERE c.person_id = ANY($1)
         ORDER BY c.created_at DESC",
    )
    .bind(person_ids)
    .fetch_all(db)
    .await?;

    let mut map: HashMap<Uuid, Vec<PersonCommentDto>> = HashMap::new();
    for r in rows {
        map.entry(r.person_id).or_default().push(PersonCommentDto {
            id: r.id,
            content: r.content,
            author_name: r.author_name.unwrap_or_else(|| "Membre".to_string()),
            created_at: r.created_at,
        });
    }
    Ok(map)
}

async fn load_person_dto(db: &sqlx::PgPool, vault_id: Uuid, person_id: Uuid) -> AppResult<PersonDto> {
    let row = sqlx::query_as::<_, PersonRow>(
        "SELECT id, vault_id, first_name, last_name, photo_key, rating, pos_x, pos_y
         FROM people
         WHERE id = $1 AND vault_id = $2",
    )
    .bind(person_id)
    .bind(vault_id)
    .fetch_optional(db)
    .await?
    .ok_or_else(|| AppError::not_found("PERSON_NOT_FOUND", "Personne introuvable."))?;

    let nicknames: Vec<String> = sqlx::query_scalar(
        "SELECT nickname FROM person_nicknames WHERE person_id = $1 ORDER BY nickname ASC",
    )
    .bind(person_id)
    .fetch_all(db)
    .await?;

    let mut comments_map = load_comments_map(db, &[person_id]).await?;

    Ok(PersonDto {
        id: row.id,
        first_name: row.first_name,
        last_name: row.last_name,
        nicknames,
        photo_url: format_photo_url(row.vault_id, &row.photo_key),
        rating: row.rating,
        comments: comments_map.remove(&person_id).unwrap_or_default(),
        pos_x: row.pos_x,
        pos_y: row.pos_y,
    })
}

pub async fn get_graph(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(vault_id): Path<Uuid>,
) -> AppResult<Json<GraphResponse>> {
    assert_vault_member(&state.db, vault_id, auth.user_id).await?;

    let (id, kind, name, code): (Uuid, String, String, Option<String>) = sqlx::query_as(
        "SELECT id, kind, name, code FROM vaults WHERE id = $1",
    )
    .bind(vault_id)
    .fetch_one(&state.db)
    .await?;

    let link_types = crate::links::fetch_link_types_for_vault(&state.db, vault_id).await?;

    let people_rows = sqlx::query_as::<_, PersonRow>(
        "SELECT id, vault_id, first_name, last_name, photo_key, rating, pos_x, pos_y
         FROM people
         WHERE vault_id = $1
         ORDER BY created_at ASC",
    )
    .bind(vault_id)
    .fetch_all(&state.db)
    .await?;

    let person_ids: Vec<Uuid> = people_rows.iter().map(|p| p.id).collect();
    let mut nick_map = load_nicknames_map(&state.db, &person_ids).await?;
    let mut comments_map = load_comments_map(&state.db, &person_ids).await?;

    let people = people_rows
        .into_iter()
        .map(|p| PersonDto {
            id: p.id,
            first_name: p.first_name,
            last_name: p.last_name,
            nicknames: nick_map.remove(&p.id).unwrap_or_default(),
            photo_url: format_photo_url(p.vault_id, &p.photo_key),
            rating: p.rating,
            comments: comments_map.remove(&p.id).unwrap_or_default(),
            pos_x: p.pos_x,
            pos_y: p.pos_y,
        })
        .collect();

    let links = crate::links::fetch_links_for_vault(&state.db, vault_id, auth.user_id).await?;

    Ok(Json(GraphResponse {
        vault: VaultHeaderDto { id, kind, name, code },
        link_types,
        people,
        links,
    }))
}

pub async fn search_people(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(vault_id): Path<Uuid>,
    Query(query): Query<SearchQuery>,
) -> AppResult<Json<Vec<PersonDto>>> {
    assert_vault_member(&state.db, vault_id, auth.user_id).await?;

    let pattern = format!("%{}%", query.q.trim());
    let rows = sqlx::query_as::<_, PersonRow>(
        "SELECT DISTINCT p.id, p.vault_id, p.first_name, p.last_name, p.photo_key, p.rating, p.pos_x, p.pos_y
         FROM people p
         LEFT JOIN person_nicknames pn ON pn.person_id = p.id
         WHERE p.vault_id = $1
           AND (
             p.first_name ILIKE $2 OR
             p.last_name ILIKE $2 OR
             pn.nickname ILIKE $2
           )
         ORDER BY p.first_name ASC
         LIMIT 50",
    )
    .bind(vault_id)
    .bind(&pattern)
    .fetch_all(&state.db)
    .await?;

    let ids: Vec<Uuid> = rows.iter().map(|r| r.id).collect();
    let mut nick_map = load_nicknames_map(&state.db, &ids).await?;
    let mut comments_map = load_comments_map(&state.db, &ids).await?;

    let out = rows
        .into_iter()
        .map(|p| PersonDto {
            id: p.id,
            first_name: p.first_name,
            last_name: p.last_name,
            nicknames: nick_map.remove(&p.id).unwrap_or_default(),
            photo_url: format_photo_url(p.vault_id, &p.photo_key),
            rating: p.rating,
            comments: comments_map.remove(&p.id).unwrap_or_default(),
            pos_x: p.pos_x,
            pos_y: p.pos_y,
        })
        .collect();

    Ok(Json(out))
}

pub async fn create_person(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(vault_id): Path<Uuid>,
    Json(req): Json<CreatePersonRequest>,
) -> AppResult<(StatusCode, Json<PersonDto>)> {
    assert_vault_member(&state.db, vault_id, auth.user_id).await?;

    let first_name = req.first_name.trim().to_string();
    let last_name = req.last_name.unwrap_or_default().trim().to_string();
    if first_name.is_empty() || first_name.len() > 60 {
        return Err(AppError::bad_request("INVALID_FIRST_NAME", "Le prénom est obligatoire."));
    }

    let mut tx = state.db.begin().await?;
    let person_id: Uuid = sqlx::query_scalar(
        "INSERT INTO people (vault_id, first_name, last_name, pos_x, pos_y, created_by)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id",
    )
    .bind(vault_id)
    .bind(&first_name)
    .bind(&last_name)
    .bind(req.pos_x.unwrap_or(0.0))
    .bind(req.pos_y.unwrap_or(0.0))
    .bind(auth.user_id)
    .fetch_one(&mut *tx)
    .await?;

    if let Some(nicks) = req.nicknames {
        for raw in nicks {
            let clean = raw.trim();
            if !clean.is_empty() && clean.len() <= 50 {
                sqlx::query(
                    "INSERT INTO person_nicknames (person_id, nickname)
                     VALUES ($1, $2)
                     ON CONFLICT DO NOTHING",
                )
                .bind(person_id)
                .bind(clean)
                .execute(&mut *tx)
                .await?;
            }
        }
    }

    tx.commit().await?;

    let dto = load_person_dto(&state.db, vault_id, person_id).await?;
    state.broadcast(vault_id, "person.created", auth.user_id, auth.display_name, dto.clone());
    Ok((StatusCode::CREATED, Json(dto)))
}

pub async fn patch_person(
    State(state): State<AppState>,
    auth: AuthUser,
    Path((vault_id, person_id)): Path<(Uuid, Uuid)>,
    Json(req): Json<PatchPersonRequest>,
) -> AppResult<Json<PersonDto>> {
    assert_vault_member(&state.db, vault_id, auth.user_id).await?;

    let mut tx = state.db.begin().await?;
    if let Some(ref f) = req.first_name {
        let clean = f.trim();
        if clean.is_empty() {
            return Err(AppError::bad_request("INVALID_FIRST_NAME", "Prénom vide."));
        }
        sqlx::query("UPDATE people SET first_name = $1, updated_at = now() WHERE id = $2 AND vault_id = $3")
            .bind(clean)
            .bind(person_id)
            .bind(vault_id)
            .execute(&mut *tx)
            .await?;
    }

    if let Some(ref l) = req.last_name {
        sqlx::query("UPDATE people SET last_name = $1, updated_at = now() WHERE id = $2 AND vault_id = $3")
            .bind(l.trim())
            .bind(person_id)
            .bind(vault_id)
            .execute(&mut *tx)
            .await?;
    }

    if let Some(nicks) = req.nicknames {
        sqlx::query("DELETE FROM person_nicknames WHERE person_id = $1")
            .bind(person_id)
            .execute(&mut *tx)
            .await?;

        for raw in nicks {
            let clean = raw.trim();
            if !clean.is_empty() && clean.len() <= 50 {
                sqlx::query(
                    "INSERT INTO person_nicknames (person_id, nickname)
                     VALUES ($1, $2) ON CONFLICT DO NOTHING",
                )
                .bind(person_id)
                .bind(clean)
                .execute(&mut *tx)
                .await?;
            }
        }
    }

    if let Some(rating) = req.rating {
        let next_rating: Option<i16> = if rating == 0 {
            None
        } else if (1..=5).contains(&rating) {
            Some(rating)
        } else {
            return Err(AppError::bad_request("INVALID_RATING", "Note entre 1 et 5."));
        };
        sqlx::query("UPDATE people SET rating = $1, updated_at = now() WHERE id = $2 AND vault_id = $3")
            .bind(next_rating)
            .bind(person_id)
            .bind(vault_id)
            .execute(&mut *tx)
            .await?;
    }

    tx.commit().await?;

    let dto = load_person_dto(&state.db, vault_id, person_id).await?;
    state.broadcast(vault_id, "person.updated", auth.user_id, auth.display_name, dto.clone());
    Ok(Json(dto))
}

pub async fn add_person_comment(
    State(state): State<AppState>,
    auth: AuthUser,
    Path((vault_id, person_id)): Path<(Uuid, Uuid)>,
    Json(req): Json<CreateCommentRequest>,
) -> AppResult<(StatusCode, Json<PersonDto>)> {
    assert_vault_member(&state.db, vault_id, auth.user_id).await?;

    let content = req.content.trim();
    if content.is_empty() || content.len() > 500 {
        return Err(AppError::bad_request(
            "INVALID_COMMENT",
            "Le commentaire doit contenir entre 1 et 500 caractères.",
        ));
    }

    let exists: bool = sqlx::query_scalar(
        "SELECT EXISTS(SELECT 1 FROM people WHERE id = $1 AND vault_id = $2)",
    )
    .bind(person_id)
    .bind(vault_id)
    .fetch_one(&state.db)
    .await?;
    if !exists {
        return Err(AppError::not_found("PERSON_NOT_FOUND", "Personne introuvable."));
    }

    sqlx::query(
        "INSERT INTO person_comments (person_id, author_id, content) VALUES ($1, $2, $3)",
    )
    .bind(person_id)
    .bind(auth.user_id)
    .bind(content)
    .execute(&state.db)
    .await?;

    let dto = load_person_dto(&state.db, vault_id, person_id).await?;
    state.broadcast(vault_id, "person.updated", auth.user_id, auth.display_name, dto.clone());
    Ok((StatusCode::CREATED, Json(dto)))
}

pub async fn delete_person_comment(
    State(state): State<AppState>,
    auth: AuthUser,
    Path((vault_id, person_id, comment_id)): Path<(Uuid, Uuid, Uuid)>,
) -> AppResult<Json<PersonDto>> {
    assert_vault_member(&state.db, vault_id, auth.user_id).await?;

    sqlx::query(
        "DELETE FROM person_comments
         WHERE id = $1
           AND person_id = $2
           AND EXISTS(SELECT 1 FROM people WHERE id = $2 AND vault_id = $3)",
    )
    .bind(comment_id)
    .bind(person_id)
    .bind(vault_id)
    .execute(&state.db)
    .await?;

    let dto = load_person_dto(&state.db, vault_id, person_id).await?;
    state.broadcast(vault_id, "person.updated", auth.user_id, auth.display_name, dto.clone());
    Ok(Json(dto))
}

pub async fn update_person_position(
    State(state): State<AppState>,
    auth: AuthUser,
    Path((vault_id, person_id)): Path<(Uuid, Uuid)>,
    Json(req): Json<PositionRequest>,
) -> AppResult<StatusCode> {
    assert_vault_member(&state.db, vault_id, auth.user_id).await?;

    let res = sqlx::query(
        "UPDATE people SET pos_x = $1, pos_y = $2, updated_at = now()
         WHERE id = $3 AND vault_id = $4",
    )
    .bind(req.pos_x)
    .bind(req.pos_y)
    .bind(person_id)
    .bind(vault_id)
    .execute(&state.db)
    .await?;

    if res.rows_affected() == 0 {
        return Err(AppError::not_found("PERSON_NOT_FOUND", "Personne introuvable."));
    }

    state.broadcast(
        vault_id,
        "person.moved",
        auth.user_id,
        auth.display_name,
        serde_json::json!({ "id": person_id, "pos_x": req.pos_x, "pos_y": req.pos_y }),
    );

    Ok(StatusCode::NO_CONTENT)
}

pub async fn get_person_recap(
    State(state): State<AppState>,
    auth: AuthUser,
    Path((vault_id, person_id)): Path<(Uuid, Uuid)>,
) -> AppResult<Json<PersonRecapResponse>> {
    assert_vault_member(&state.db, vault_id, auth.user_id).await?;

    let person = load_person_dto(&state.db, vault_id, person_id).await?;
    let link_types = crate::links::fetch_link_types_for_vault(&state.db, vault_id).await?;
    let type_map: HashMap<Uuid, LinkTypeDto> = link_types.into_iter().map(|t| (t.id, t)).collect();

    let all_links = crate::links::fetch_links_for_vault(&state.db, vault_id, auth.user_id).await?;
    let people_rows = sqlx::query_as::<_, PersonRow>(
        "SELECT id, vault_id, first_name, last_name, photo_key, rating, pos_x, pos_y
         FROM people WHERE vault_id = $1",
    )
    .bind(vault_id)
    .fetch_all(&state.db)
    .await?;
    let people_map: HashMap<Uuid, PersonRow> = people_rows.into_iter().map(|p| (p.id, p)).collect();

    let mut counts: HashMap<Uuid, usize> = HashMap::new();
    let mut recap_links = Vec::new();

    for l in all_links {
        if l.person_a_id != person_id && l.person_b_id != person_id {
            continue;
        }
        let other_id = if l.person_a_id == person_id {
            l.person_b_id
        } else {
            l.person_a_id
        };
        let Some(other) = people_map.get(&other_id) else {
            continue;
        };
        let Some(lt) = type_map.get(&l.link_type_id) else {
            continue;
        };

        *counts.entry(lt.id).or_insert(0) += 1;
        recap_links.push(RecapLinkItem {
            id: l.id,
            other_person: RecapOtherPerson {
                id: other.id,
                first_name: other.first_name.clone(),
                last_name: other.last_name.clone(),
                photo_url: format_photo_url(vault_id, &other.photo_key),
            },
            link_type: lt.clone(),
            happened_at: l.happened_at,
            happened_at_label: l.happened_at_label,
            description: l.description,
            created_by_name: l.created_by.map(|u| u.display_name).or(l.original_author_name),
            created_at: l.created_at,
        });
    }

    let mut stats: Vec<PersonStatDto> = counts
        .into_iter()
        .filter_map(|(lt_id, count)| {
            type_map.get(&lt_id).map(|lt| PersonStatDto {
                link_type_id: lt.id,
                label: lt.label.clone(),
                color_hex: lt.color_hex.clone(),
                count,
            })
        })
        .collect();
    stats.sort_by(|a, b| b.count.cmp(&a.count));

    Ok(Json(PersonRecapResponse {
        person,
        stats,
        links: recap_links,
    }))
}

pub async fn upload_person_photo(
    State(state): State<AppState>,
    auth: AuthUser,
    Path((vault_id, person_id)): Path<(Uuid, Uuid)>,
    mut multipart: Multipart,
) -> AppResult<Json<PersonDto>> {
    assert_vault_member(&state.db, vault_id, auth.user_id).await?;

    // Ensure person exists in vault
    let exists: bool = sqlx::query_scalar(
        "SELECT EXISTS(SELECT 1 FROM people WHERE id = $1 AND vault_id = $2)",
    )
    .bind(person_id)
    .bind(vault_id)
    .fetch_one(&state.db)
    .await?;
    if !exists {
        return Err(AppError::not_found("PERSON_NOT_FOUND", "Personne introuvable."));
    }

    let mut bytes_opt = None;
    while let Some(field) = multipart
        .next_field()
        .await
        .map_err(|_| AppError::bad_request("INVALID_MULTIPART", "Upload invalide."))?
    {
        if field.name() == Some("photo") || bytes_opt.is_none() {
            let data = field
                .bytes()
                .await
                .map_err(|_| AppError::bad_request("READ_ERROR", "Impossible de lire le fichier."))?;
            if data.len() > 5 * 1024 * 1024 {
                return Err(AppError::bad_request("FILE_TOO_LARGE", "Image trop lourde (max 5 Mo)."));
            }
            bytes_opt = Some(data);
            break;
        }
    }

    let raw_bytes = bytes_opt
        .ok_or_else(|| AppError::bad_request("MISSING_FILE", "Aucune image fournie."))?;

    // Decode, center-crop/resize to 512x512 JPEG (strips EXIF metadata for privacy!)
    let decoded = image::load_from_memory(&raw_bytes)
        .map_err(|_| AppError::bad_request("INVALID_IMAGE", "Format d'image non supporté."))?;
    let resized = decoded.resize_to_fill(512, 512, image::imageops::FilterType::Lanczos3);

    let mut out_buf = Cursor::new(Vec::new());
    resized
        .write_to(&mut out_buf, ImageFormat::Jpeg)
        .map_err(|e| AppError::Internal(format!("Image encode failed: {e}")))?;

    let vault_dir = state.config.media_dir.join(vault_id.to_string());
    tokio::fs::create_dir_all(&vault_dir)
        .await
        .map_err(|e| AppError::Internal(format!("Media dir error: {e}")))?;

    let filename = format!("{person_id}.jpg");
    let full_path = vault_dir.join(&filename);
    tokio::fs::write(&full_path, out_buf.into_inner())
        .await
        .map_err(|e| AppError::Internal(format!("Media write error: {e}")))?;

    sqlx::query("UPDATE people SET photo_key = $1, updated_at = now() WHERE id = $2 AND vault_id = $3")
        .bind(&filename)
        .bind(person_id)
        .bind(vault_id)
        .execute(&state.db)
        .await?;

    let dto = load_person_dto(&state.db, vault_id, person_id).await?;
    state.broadcast(vault_id, "person.updated", auth.user_id, auth.display_name, dto.clone());
    Ok(Json(dto))
}

pub async fn delete_person_photo(
    State(state): State<AppState>,
    auth: AuthUser,
    Path((vault_id, person_id)): Path<(Uuid, Uuid)>,
) -> AppResult<StatusCode> {
    assert_vault_member(&state.db, vault_id, auth.user_id).await?;

    let old_key: Option<Option<String>> = sqlx::query_scalar(
        "SELECT photo_key FROM people WHERE id = $1 AND vault_id = $2",
    )
    .bind(person_id)
    .bind(vault_id)
    .fetch_optional(&state.db)
    .await?;

    sqlx::query(
        "UPDATE people SET photo_key = NULL, updated_at = now()
         WHERE id = $1 AND vault_id = $2",
    )
    .bind(person_id)
    .bind(vault_id)
    .execute(&state.db)
    .await?;

    if let Some(Some(key)) = old_key {
        let path = state.config.media_dir.join(vault_id.to_string()).join(key);
        let _ = tokio::fs::remove_file(path).await;
    }

    Ok(StatusCode::NO_CONTENT)
}

pub async fn delete_person(
    State(state): State<AppState>,
    auth: AuthUser,
    Path((vault_id, person_id)): Path<(Uuid, Uuid)>,
) -> AppResult<StatusCode> {
    assert_vault_member(&state.db, vault_id, auth.user_id).await?;

    let res = sqlx::query("DELETE FROM people WHERE id = $1 AND vault_id = $2")
        .bind(person_id)
        .bind(vault_id)
        .execute(&state.db)
        .await?;

    if res.rows_affected() == 0 {
        return Err(AppError::not_found("PERSON_NOT_FOUND", "Personne introuvable."));
    }

    let path = state
        .config
        .media_dir
        .join(vault_id.to_string())
        .join(format!("{person_id}.jpg"));
    let _ = tokio::fs::remove_file(path).await;

    state.broadcast(
        vault_id,
        "person.deleted",
        auth.user_id,
        auth.display_name,
        serde_json::json!({ "id": person_id }),
    );

    Ok(StatusCode::NO_CONTENT)
}

pub async fn serve_media(
    State(state): State<AppState>,
    auth: AuthUser,
    Path((vault_id, filename)): Path<(Uuid, String)>,
) -> AppResult<impl IntoResponse> {
    assert_vault_member(&state.db, vault_id, auth.user_id).await?;

    // Strict filename validation to prevent directory traversal
    if filename.contains('/') || filename.contains('\\') || filename.contains("..") {
        return Err(AppError::bad_request("INVALID_FILENAME", "Nom de fichier invalide."));
    }

    let full_path = state.config.media_dir.join(vault_id.to_string()).join(&filename);
    let data = tokio::fs::read(&full_path)
        .await
        .map_err(|_| AppError::not_found("MEDIA_NOT_FOUND", "Photo introuvable."))?;

    Ok(([(header::CONTENT_TYPE, "image/jpeg")], data))
}
