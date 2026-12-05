use std::time::Duration;

use axum::{
    extract::{Path, State},
    http::StatusCode,
    Json,
};
use chrono::{DateTime, Utc};
use rand::rngs::OsRng;
use rand::Rng;
use serde::{Deserialize, Serialize};
use sqlx::PgPool;
use uuid::Uuid;

use crate::{
    auth::AuthUser,
    error::{AppError, AppResult},
    state::AppState,
};

#[derive(Serialize, sqlx::FromRow)]
pub struct VaultSummary {
    pub id: Uuid,
    pub kind: String,
    pub name: String,
    pub code: Option<String>,
    pub role: String,
    pub members_count: i64,
    pub people_count: i64,
    pub links_count: i64,
}

#[derive(Serialize, sqlx::FromRow)]
pub struct VaultMemberDto {
    pub user_id: Uuid,
    pub display_name: String,
    pub role: String,
    pub joined_at: DateTime<Utc>,
}

#[derive(Serialize)]
pub struct VaultDetailResponse {
    pub vault: VaultSummary,
    pub members: Vec<VaultMemberDto>,
}

#[derive(Deserialize)]
pub struct CreateVaultRequest {
    pub name: String,
}

#[derive(Deserialize)]
pub struct JoinVaultRequest {
    pub code: String,
}

#[derive(Deserialize)]
pub struct PatchVaultRequest {
    pub name: Option<String>,
    pub regenerate_code: Option<bool>,
}

pub async fn assert_vault_member(db: &PgPool, vault_id: Uuid, user_id: Uuid) -> AppResult<String> {
    let role: Option<String> = sqlx::query_scalar(
        "SELECT role FROM vault_members WHERE vault_id = $1 AND user_id = $2",
    )
    .bind(vault_id)
    .bind(user_id)
    .fetch_optional(db)
    .await?;

    role.ok_or_else(|| {
        AppError::forbidden("NOT_VAULT_MEMBER", "Accès refusé à ce coffre-fort.")
    })
}

fn generate_vault_code() -> String {
    let num: u32 = OsRng.gen_range(100_000..=999_999);
    format!("{num}")
}

fn normalize_code(raw: &str) -> String {
    raw.chars()
        .filter(|c| c.is_ascii_alphanumeric())
        .collect::<String>()
        .to_uppercase()
}

async fn fetch_vault_summary(db: &PgPool, vault_id: Uuid, user_id: Uuid) -> AppResult<VaultSummary> {
    let row = sqlx::query_as::<_, VaultSummary>(
        "SELECT
            v.id,
            v.kind,
            v.name,
            v.code,
            vm.role,
            (SELECT COUNT(*) FROM vault_members m WHERE m.vault_id = v.id) AS members_count,
            (SELECT COUNT(*) FROM people p WHERE p.vault_id = v.id) AS people_count,
            (SELECT COUNT(*) FROM gossip_links g WHERE g.vault_id = v.id) AS links_count
         FROM vaults v
         JOIN vault_members vm ON vm.vault_id = v.id AND vm.user_id = $2
         WHERE v.id = $1",
    )
    .bind(vault_id)
    .bind(user_id)
    .fetch_one(db)
    .await?;
    Ok(row)
}

pub async fn list_vaults(
    State(state): State<AppState>,
    auth: AuthUser,
) -> AppResult<Json<Vec<VaultSummary>>> {
    let rows = sqlx::query_as::<_, VaultSummary>(
        "SELECT
            v.id,
            v.kind,
            v.name,
            v.code,
            vm.role,
            (SELECT COUNT(*) FROM vault_members m WHERE m.vault_id = v.id) AS members_count,
            (SELECT COUNT(*) FROM people p WHERE p.vault_id = v.id) AS people_count,
            (SELECT COUNT(*) FROM gossip_links g WHERE g.vault_id = v.id) AS links_count
         FROM vaults v
         JOIN vault_members vm ON vm.vault_id = v.id
         WHERE vm.user_id = $1
         ORDER BY (v.kind = 'solo') DESC, v.created_at DESC",
    )
    .bind(auth.user_id)
    .fetch_all(&state.db)
    .await?;

    Ok(Json(rows))
}

pub async fn create_vault(
    State(state): State<AppState>,
    auth: AuthUser,
    Json(req): Json<CreateVaultRequest>,
) -> AppResult<(StatusCode, Json<VaultSummary>)> {
    let name = req.name.trim().to_string();
    if name.is_empty() || name.len() > 80 {
        return Err(AppError::bad_request(
            "INVALID_VAULT_NAME",
            "Le nom du coffre-fort doit contenir entre 1 et 80 caractères.",
        ));
    }

    let mut tx = state.db.begin().await?;
    let mut vault_id = None;

    for _ in 0..8 {
        let code = generate_vault_code();
        let inserted: Result<Uuid, sqlx::Error> = sqlx::query_scalar(
            "INSERT INTO vaults (kind, name, code, owner_id)
             VALUES ('shared', $1, $2, $3)
             RETURNING id",
        )
        .bind(&name)
        .bind(&code)
        .bind(auth.user_id)
        .fetch_one(&mut *tx)
        .await;

        match inserted {
            Ok(id) => {
                vault_id = Some(id);
                break;
            }
            Err(sqlx::Error::Database(ref db_err)) if db_err.code().as_deref() == Some("23505") => {
                continue;
            }
            Err(e) => return Err(AppError::Db(e)),
        }
    }

    let vault_id = vault_id
        .ok_or_else(|| AppError::Internal("Failed to generate unique vault code".to_string()))?;

    sqlx::query(
        "INSERT INTO vault_members (vault_id, user_id, role) VALUES ($1, $2, 'owner')",
    )
    .bind(vault_id)
    .bind(auth.user_id)
    .execute(&mut *tx)
    .await?;

    tx.commit().await?;

    let summary = fetch_vault_summary(&state.db, vault_id, auth.user_id).await?;
    Ok((StatusCode::CREATED, Json(summary)))
}

pub async fn join_vault(
    State(state): State<AppState>,
    auth: AuthUser,
    Json(req): Json<JoinVaultRequest>,
) -> AppResult<Json<VaultSummary>> {
    // Anti brute-force rate limit: 5 tries per 15 min per user
    if !state.check_rate_limit(
        &format!("vault_join:{}", auth.user_id),
        5,
        Duration::from_secs(900),
    ) {
        return Err(AppError::too_many_requests(
            "Trop de tentatives de code. Patiente quelques minutes.",
        ));
    }

    let code = normalize_code(&req.code);
    if code.len() < 6 {
        return Err(AppError::bad_request("INVALID_CODE", "Le code doit contenir 6 chiffres."));
    }

    let vault_id: Uuid = sqlx::query_scalar(
        "SELECT id FROM vaults WHERE kind = 'shared' AND upper(code) = $1",
    )
    .bind(&code)
    .fetch_optional(&state.db)
    .await?
    .ok_or_else(|| {
        AppError::not_found("VAULT_CODE_INVALID", "Aucun coffre-fort ne correspond à ce code.")
    })?;

    let res = sqlx::query(
        "INSERT INTO vault_members (vault_id, user_id, role)
         VALUES ($1, $2, 'member')
         ON CONFLICT (vault_id, user_id) DO NOTHING",
    )
    .bind(vault_id)
    .bind(auth.user_id)
    .execute(&state.db)
    .await?;

    if res.rows_affected() > 0 {
        state.broadcast(
            vault_id,
            "member.joined",
            auth.user_id,
            auth.display_name.clone(),
            serde_json::json!({ "user_id": auth.user_id, "display_name": auth.display_name }),
        );
    }

    let summary = fetch_vault_summary(&state.db, vault_id, auth.user_id).await?;
    Ok(Json(summary))
}

pub async fn get_vault(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(vault_id): Path<Uuid>,
) -> AppResult<Json<VaultDetailResponse>> {
    assert_vault_member(&state.db, vault_id, auth.user_id).await?;

    let vault = fetch_vault_summary(&state.db, vault_id, auth.user_id).await?;
    let members = sqlx::query_as::<_, VaultMemberDto>(
        "SELECT vm.user_id, u.display_name, vm.role, vm.joined_at
         FROM vault_members vm
         JOIN users u ON u.id = vm.user_id
         WHERE vm.vault_id = $1
         ORDER BY (vm.role = 'owner') DESC, vm.joined_at ASC",
    )
    .bind(vault_id)
    .fetch_all(&state.db)
    .await?;

    Ok(Json(VaultDetailResponse { vault, members }))
}

pub async fn patch_vault(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(vault_id): Path<Uuid>,
    Json(req): Json<PatchVaultRequest>,
) -> AppResult<Json<VaultSummary>> {
    let role = assert_vault_member(&state.db, vault_id, auth.user_id).await?;
    if role != "owner" {
        return Err(AppError::forbidden(
            "OWNER_REQUIRED",
            "Seul le créateur du coffre-fort peut le modifier.",
        ));
    }

    if let Some(ref raw_name) = req.name {
        let name = raw_name.trim();
        if name.is_empty() || name.len() > 80 {
            return Err(AppError::bad_request("INVALID_VAULT_NAME", "Nom invalide."));
        }
        sqlx::query("UPDATE vaults SET name = $1, updated_at = now() WHERE id = $2")
            .bind(name)
            .bind(vault_id)
            .execute(&state.db)
            .await?;
    }

    if req.regenerate_code.unwrap_or(false) {
        let new_code = generate_vault_code();
        sqlx::query(
            "UPDATE vaults SET code = $1, updated_at = now() WHERE id = $2 AND kind = 'shared'",
        )
        .bind(&new_code)
        .bind(vault_id)
        .execute(&state.db)
        .await?;
    }

    let summary = fetch_vault_summary(&state.db, vault_id, auth.user_id).await?;
    Ok(Json(summary))
}

pub async fn leave_vault(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(vault_id): Path<Uuid>,
) -> AppResult<StatusCode> {
    assert_vault_member(&state.db, vault_id, auth.user_id).await?;

    let kind: String = sqlx::query_scalar("SELECT kind FROM vaults WHERE id = $1")
        .bind(vault_id)
        .fetch_one(&state.db)
        .await?;

    if kind == "solo" {
        return Err(AppError::bad_request(
            "CANNOT_LEAVE_SOLO",
            "Tu ne peux pas quitter ton espace solo.",
        ));
    }

    sqlx::query("DELETE FROM vault_members WHERE vault_id = $1 AND user_id = $2")
        .bind(vault_id)
        .bind(auth.user_id)
        .execute(&state.db)
        .await?;

    state.broadcast(
        vault_id,
        "member.left",
        auth.user_id,
        auth.display_name.clone(),
        serde_json::json!({ "user_id": auth.user_id }),
    );

    Ok(StatusCode::NO_CONTENT)
}

pub async fn delete_vault(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(vault_id): Path<Uuid>,
) -> AppResult<StatusCode> {
    let role = assert_vault_member(&state.db, vault_id, auth.user_id).await?;
    if role != "owner" {
        return Err(AppError::forbidden(
            "OWNER_REQUIRED",
            "Seul le créateur peut supprimer ce coffre-fort.",
        ));
    }

    let deleted = sqlx::query("DELETE FROM vaults WHERE id = $1 AND kind = 'shared'")
        .bind(vault_id)
        .execute(&state.db)
        .await?;

    if deleted.rows_affected() == 0 {
        return Err(AppError::bad_request(
            "CANNOT_DELETE_SOLO",
            "Impossible de supprimer ton espace solo.",
        ));
    }

    Ok(StatusCode::NO_CONTENT)
}
