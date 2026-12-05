use std::io::Cursor;
use std::time::Duration;

use argon2::{
    password_hash::{rand_core::OsRng, PasswordHash, PasswordHasher, PasswordVerifier, SaltString},
    Argon2,
};
use axum::{
    async_trait,
    extract::{FromRequestParts, Multipart, Path, State},
    http::{header, request::Parts, StatusCode},
    response::IntoResponse,
    Json,
};
use chrono::{Duration as ChronoDuration, Utc};
use image::ImageFormat;
use jsonwebtoken::{
    decode, decode_header, encode, jwk::JwkSet, DecodingKey, EncodingKey, Header, Validation,
};
use rand::RngCore;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use sqlx::PgPool;
use uuid::Uuid;

use crate::{
    error::{AppError, AppResult},
    state::AppState,
};

const ACCESS_TOKEN_TTL_SECS: i64 = 900; // 15 min
const REFRESH_TOKEN_TTL_DAYS: i64 = 30;

#[derive(Debug, Clone)]
pub struct AuthUser {
    pub user_id: Uuid,
    pub display_name: String,
}

#[derive(Debug, Serialize, Deserialize)]
struct AccessClaims {
    sub: Uuid,
    name: String,
    exp: usize,
    iat: usize,
}

#[async_trait]
impl FromRequestParts<AppState> for AuthUser {
    type Rejection = AppError;

    async fn from_request_parts(parts: &mut Parts, state: &AppState) -> Result<Self, Self::Rejection> {
        let token_owned: String = if let Some(auth_header) = parts
            .headers
            .get(header::AUTHORIZATION)
            .and_then(|v| v.to_str().ok())
        {
            auth_header
                .strip_prefix("Bearer ")
                .ok_or_else(|| AppError::unauthorized("INVALID_TOKEN", "En-tête Bearer invalide."))?
                .to_string()
        } else if parts.uri.path().starts_with("/api/v1/media/") {
            parts
                .uri
                .query()
                .and_then(|q| {
                    q.split('&').find_map(|pair| {
                        let (k, v) = pair.split_once('=')?;
                        if k == "token" { Some(v.to_string()) } else { None }
                    })
                })
                .ok_or_else(|| AppError::unauthorized("MISSING_TOKEN", "Authentification requise."))?
        } else {
            return Err(AppError::unauthorized("MISSING_TOKEN", "Authentification requise."));
        };

        let mut validation = Validation::default();
        validation.validate_exp = true;

        let token_data = decode::<AccessClaims>(
            &token_owned,
            &DecodingKey::from_secret(state.config.jwt_secret.as_bytes()),
            &validation,
        )
        .map_err(|_| AppError::unauthorized("INVALID_TOKEN", "Session expirée ou invalide."))?;

        Ok(AuthUser {
            user_id: token_data.claims.sub,
            display_name: token_data.claims.name,
        })
    }
}

#[derive(Serialize)]
pub struct UserPublic {
    pub id: Uuid,
    pub display_name: String,
    pub email: Option<String>,
    pub avatar_url: Option<String>,
    pub avatar_color: String,
    pub bio: String,
    pub solo_vault_id: Uuid,
}

#[derive(Serialize)]
pub struct AuthResponse {
    pub access_token: String,
    pub refresh_token: String,
    pub expires_in: i64,
    pub user: UserPublic,
}

#[derive(Deserialize)]
pub struct RegisterRequest {
    pub display_name: String,
    pub email: String,
    pub password: String,
}

#[derive(Deserialize)]
pub struct LoginRequest {
    pub email: String,
    pub password: String,
}

#[derive(Deserialize)]
pub struct AppleAuthRequest {
    pub identity_token: String,
    pub display_name: Option<String>,
}

#[derive(Deserialize)]
pub struct GoogleAuthRequest {
    pub id_token: String,
}

#[derive(Deserialize)]
pub struct RefreshRequest {
    pub refresh_token: String,
}

#[derive(Deserialize)]
pub struct PatchMeRequest {
    pub display_name: Option<String>,
    pub bio: Option<String>,
    pub avatar_color: Option<String>,
}

fn hash_token(raw: &str) -> String {
    let mut hasher = Sha256::new();
    hasher.update(raw.as_bytes());
    hex::encode(hasher.finalize())
}

fn generate_refresh_token() -> String {
    let mut bytes = [0u8; 32];
    rand::rngs::OsRng.fill_bytes(&mut bytes);
    format!("rt_{}", hex::encode(bytes))
}

fn mint_access_token(user_id: Uuid, display_name: &str, secret: &str) -> AppResult<String> {
    let now = Utc::now();
    let claims = AccessClaims {
        sub: user_id,
        name: display_name.to_string(),
        iat: now.timestamp() as usize,
        exp: (now + ChronoDuration::seconds(ACCESS_TOKEN_TTL_SECS)).timestamp() as usize,
    };
    encode(
        &Header::default(),
        &claims,
        &EncodingKey::from_secret(secret.as_bytes()),
    )
    .map_err(|e| AppError::Internal(format!("JWT encode failed: {e}")))
}

async fn create_solo_vault_tx(
    tx: &mut sqlx::Transaction<'_, sqlx::Postgres>,
    user_id: Uuid,
) -> AppResult<Uuid> {
    let solo_id: Uuid = sqlx::query_scalar(
        "INSERT INTO vaults (kind, name, code, owner_id)
         VALUES ('solo', 'Mon Solo', NULL, $1)
         RETURNING id",
    )
    .bind(user_id)
    .fetch_one(&mut **tx)
    .await?;

    sqlx::query(
        "INSERT INTO vault_members (vault_id, user_id, role)
         VALUES ($1, $2, 'owner')",
    )
    .bind(solo_id)
    .bind(user_id)
    .execute(&mut **tx)
    .await?;

    Ok(solo_id)
}

async fn get_solo_vault_id(db: &PgPool, user_id: Uuid) -> AppResult<Uuid> {
    let id: Uuid = sqlx::query_scalar(
        "SELECT id FROM vaults WHERE owner_id = $1 AND kind = 'solo'",
    )
    .bind(user_id)
    .fetch_one(db)
    .await?;
    Ok(id)
}

#[derive(sqlx::FromRow)]
struct UserProfileRow {
    id: Uuid,
    display_name: String,
    email: Option<String>,
    avatar_key: Option<String>,
    avatar_color: String,
    bio: String,
}

async fn load_user_public(db: &PgPool, user_id: Uuid, solo_vault_id: Uuid) -> AppResult<UserPublic> {
    let row = sqlx::query_as::<_, UserProfileRow>(
        "SELECT id, display_name, email, avatar_key, avatar_color, bio FROM users WHERE id = $1",
    )
    .bind(user_id)
    .fetch_one(db)
    .await?;

    Ok(UserPublic {
        id: row.id,
        display_name: row.display_name,
        email: row.email,
        avatar_url: row.avatar_key.map(|k| format!("/api/v1/media/avatars/{k}")),
        avatar_color: row.avatar_color,
        bio: row.bio,
        solo_vault_id,
    })
}

async fn issue_auth_response(
    state: &AppState,
    user_id: Uuid,
    display_name: String,
    _email: Option<String>,
    solo_vault_id: Uuid,
) -> AppResult<AuthResponse> {
    let access_token = mint_access_token(user_id, &display_name, &state.config.jwt_secret)?;
    let refresh_token = generate_refresh_token();
    let token_hash = hash_token(&refresh_token);
    let expires_at = Utc::now() + ChronoDuration::days(REFRESH_TOKEN_TTL_DAYS);

    sqlx::query(
        "INSERT INTO refresh_tokens (user_id, token_hash, expires_at)
         VALUES ($1, $2, $3)",
    )
    .bind(user_id)
    .bind(&token_hash)
    .bind(expires_at)
    .execute(&state.db)
    .await?;

    let user = load_user_public(&state.db, user_id, solo_vault_id).await?;
    Ok(AuthResponse {
        access_token,
        refresh_token,
        expires_in: ACCESS_TOKEN_TTL_SECS,
        user,
    })
}

pub async fn register(
    State(state): State<AppState>,
    Json(req): Json<RegisterRequest>,
) -> AppResult<(StatusCode, Json<AuthResponse>)> {
    let email = req.email.trim().to_lowercase();
    let display_name = req.display_name.trim().to_string();

    if display_name.is_empty() || display_name.len() > 60 {
        return Err(AppError::bad_request("INVALID_NAME", "Prénom ou pseudo invalide."));
    }
    if !email.contains('@') || email.len() > 255 {
        return Err(AppError::bad_request("INVALID_EMAIL", "Adresse email invalide."));
    }
    if req.password.len() < 8 {
        return Err(AppError::bad_request(
            "WEAK_PASSWORD",
            "Le mot de passe doit contenir au moins 8 caractères.",
        ));
    }

    if !state.check_rate_limit(&format!("register:{email}"), 10, Duration::from_secs(900)) {
        return Err(AppError::too_many_requests("Trop de tentatives. Réessaie plus tard."));
    }

    let salt = SaltString::generate(&mut OsRng);
    let password_hash = Argon2::default()
        .hash_password(req.password.as_bytes(), &salt)
        .map_err(|e| AppError::Internal(format!("Argon2 error: {e}")))?
        .to_string();

    let mut tx = state.db.begin().await?;
    let user_id: Uuid = sqlx::query_scalar(
        "INSERT INTO users (display_name, email, password_hash)
         VALUES ($1, $2, $3)
         RETURNING id",
    )
    .bind(&display_name)
    .bind(&email)
    .bind(&password_hash)
    .fetch_one(&mut *tx)
    .await
    .map_err(|e| {
        if let sqlx::Error::Database(ref db_err) = e {
            if db_err.code().as_deref() == Some("23505") {
                return AppError::conflict("EMAIL_TAKEN", "Un compte existe déjà avec cet email.");
            }
        }
        AppError::Db(e)
    })?;

    let solo_vault_id = create_solo_vault_tx(&mut tx, user_id).await?;
    tx.commit().await?;

    let resp = issue_auth_response(&state, user_id, display_name, Some(email), solo_vault_id).await?;
    Ok((StatusCode::CREATED, Json(resp)))
}

#[derive(sqlx::FromRow)]
struct UserLoginRow {
    id: Uuid,
    display_name: String,
    email: Option<String>,
    password_hash: Option<String>,
}

pub async fn login(
    State(state): State<AppState>,
    Json(req): Json<LoginRequest>,
) -> AppResult<Json<AuthResponse>> {
    let email = req.email.trim().to_lowercase();
    if !state.check_rate_limit(&format!("login:{email}"), 10, Duration::from_secs(900)) {
        return Err(AppError::too_many_requests("Trop de tentatives de connexion."));
    }

    let row = sqlx::query_as::<_, UserLoginRow>(
        "SELECT id, display_name, email, password_hash FROM users WHERE email = $1",
    )
    .bind(&email)
    .fetch_optional(&state.db)
    .await?
    .ok_or_else(|| AppError::unauthorized("INVALID_CREDENTIALS", "Email ou mot de passe incorrect."))?;

    let stored_hash = row
        .password_hash
        .as_deref()
        .ok_or_else(|| {
            AppError::unauthorized(
                "OAUTH_ONLY_ACCOUNT",
                "Ce compte utilise Apple ou Google pour se connecter.",
            )
        })?;

    let parsed = PasswordHash::new(stored_hash)
        .map_err(|e| AppError::Internal(format!("Stored hash parse error: {e}")))?;

    Argon2::default()
        .verify_password(req.password.as_bytes(), &parsed)
        .map_err(|_| AppError::unauthorized("INVALID_CREDENTIALS", "Email ou mot de passe incorrect."))?;

    let solo_vault_id = get_solo_vault_id(&state.db, row.id).await?;
    let resp = issue_auth_response(&state, row.id, row.display_name, row.email, solo_vault_id).await?;
    Ok(Json(resp))
}

#[derive(Debug, Deserialize)]
struct OidcClaims {
    sub: String,
    email: Option<String>,
    name: Option<String>,
}

async fn verify_oidc_jwt(
    http: &reqwest::Client,
    token: &str,
    jwks_url: &str,
    expected_issuers: &[&str],
    expected_audience: Option<&str>,
) -> AppResult<OidcClaims> {
    let header = decode_header(token)
        .map_err(|_| AppError::unauthorized("INVALID_OIDC_TOKEN", "Jeton OAuth malformé."))?;
    let kid = header
        .kid
        .ok_or_else(|| AppError::unauthorized("INVALID_OIDC_TOKEN", "En-tête kid manquant."))?;

    let jwks: JwkSet = http
        .get(jwks_url)
        .send()
        .await
        .map_err(|e| AppError::Internal(format!("JWKS fetch failed: {e}")))?
        .json()
        .await
        .map_err(|e| AppError::Internal(format!("JWKS parse failed: {e}")))?;

    let jwk = jwks
        .find(&kid)
        .ok_or_else(|| AppError::unauthorized("INVALID_OIDC_TOKEN", "Clé de signature inconnue."))?;

    let decoding_key = DecodingKey::from_jwk(jwk)
        .map_err(|e| AppError::Internal(format!("JWK decode error: {e}")))?;

    let mut validation = Validation::new(header.alg);
    validation.set_issuer(expected_issuers);
    if let Some(aud) = expected_audience {
        validation.set_audience(&[aud]);
    } else {
        validation.validate_aud = false;
    }

    let data = decode::<OidcClaims>(token, &decoding_key, &validation)
        .map_err(|_| AppError::unauthorized("INVALID_OIDC_TOKEN", "Signature du jeton invalide."))?;

    Ok(data.claims)
}

async fn upsert_oauth_user(
    state: &AppState,
    provider: &str,
    subject: &str,
    email: Option<String>,
    fallback_name: Option<String>,
) -> AppResult<AuthResponse> {
    let existing_user: Option<(Uuid, String, Option<String>)> = sqlx::query_as(
        "SELECT u.id, u.display_name, u.email
         FROM user_identities ui
         JOIN users u ON u.id = ui.user_id
         WHERE ui.provider = $1 AND ui.provider_subject = $2",
    )
    .bind(provider)
    .bind(subject)
    .fetch_optional(&state.db)
    .await?;

    if let Some((user_id, display_name, user_email)) = existing_user {
        let solo_vault_id = get_solo_vault_id(&state.db, user_id).await?;
        return issue_auth_response(state, user_id, display_name, user_email, solo_vault_id).await;
    }

    let normalized_email = email.map(|e| e.trim().to_lowercase());
    let display_name = fallback_name
        .filter(|n| !n.trim().is_empty())
        .or_else(|| {
            normalized_email
                .as_deref()
                .and_then(|e| e.split('@').next())
                .map(|s| s.to_string())
        })
        .unwrap_or_else(|| "Membre".to_string());

    let mut tx = state.db.begin().await?;

    // If a user already exists with this verified email, attach the provider identity.
    let (user_id, final_name, final_email, solo_vault_id) =
        if let Some(ref em) = normalized_email {
            if let Some((uid, name, uemail)) = sqlx::query_as::<_, (Uuid, String, Option<String>)>(
                "SELECT id, display_name, email FROM users WHERE email = $1",
            )
            .bind(em)
            .fetch_optional(&mut *tx)
            .await?
            {
                let solo_id: Uuid = sqlx::query_scalar(
                    "SELECT id FROM vaults WHERE owner_id = $1 AND kind = 'solo'",
                )
                .bind(uid)
                .fetch_one(&mut *tx)
                .await?;
                (uid, name, uemail, solo_id)
            } else {
                let uid: Uuid = sqlx::query_scalar(
                    "INSERT INTO users (display_name, email) VALUES ($1, $2) RETURNING id",
                )
                .bind(&display_name)
                .bind(em)
                .fetch_one(&mut *tx)
                .await?;
                let solo_id = create_solo_vault_tx(&mut tx, uid).await?;
                (uid, display_name, Some(em.clone()), solo_id)
            }
        } else {
            let uid: Uuid = sqlx::query_scalar(
                "INSERT INTO users (display_name, email) VALUES ($1, NULL) RETURNING id",
            )
            .bind(&display_name)
            .fetch_one(&mut *tx)
            .await?;
            let solo_id = create_solo_vault_tx(&mut tx, uid).await?;
            (uid, display_name, None, solo_id)
        };

    sqlx::query(
        "INSERT INTO user_identities (user_id, provider, provider_subject, provider_email)
         VALUES ($1, $2, $3, $4)",
    )
    .bind(user_id)
    .bind(provider)
    .bind(subject)
    .bind(&normalized_email)
    .execute(&mut *tx)
    .await?;

    tx.commit().await?;

    issue_auth_response(state, user_id, final_name, final_email, solo_vault_id).await
}

pub async fn apple_login(
    State(state): State<AppState>,
    Json(req): Json<AppleAuthRequest>,
) -> AppResult<Json<AuthResponse>> {
    let claims = verify_oidc_jwt(
        &state.http,
        &req.identity_token,
        "https://appleid.apple.com/auth/keys",
        &["https://appleid.apple.com"],
        state.config.apple_client_id.as_deref(),
    )
    .await?;

    let resp = upsert_oauth_user(&state, "apple", &claims.sub, claims.email, req.display_name).await?;
    Ok(Json(resp))
}

pub async fn google_login(
    State(state): State<AppState>,
    Json(req): Json<GoogleAuthRequest>,
) -> AppResult<Json<AuthResponse>> {
    let claims = verify_oidc_jwt(
        &state.http,
        &req.id_token,
        "https://www.googleapis.com/oauth2/v3/certs",
        &["https://accounts.google.com", "accounts.google.com"],
        state.config.google_client_id.as_deref(),
    )
    .await?;

    let resp = upsert_oauth_user(&state, "google", &claims.sub, claims.email, claims.name).await?;
    Ok(Json(resp))
}

pub async fn refresh(
    State(state): State<AppState>,
    Json(req): Json<RefreshRequest>,
) -> AppResult<Json<AuthResponse>> {
    let token_hash = hash_token(&req.refresh_token);

    let mut tx = state.db.begin().await?;
    let row: Option<(Uuid, Uuid, String, Option<String>)> = sqlx::query_as(
        "SELECT rt.id, u.id, u.display_name, u.email
         FROM refresh_tokens rt
         JOIN users u ON u.id = rt.user_id
         WHERE rt.token_hash = $1
           AND rt.revoked_at IS NULL
           AND rt.expires_at > now()",
    )
    .bind(&token_hash)
    .fetch_optional(&mut *tx)
    .await?;

    let (rt_id, user_id, display_name, email) = row
        .ok_or_else(|| AppError::unauthorized("INVALID_REFRESH", "Refresh token expiré ou révoqué."))?;

    // Rotate refresh token
    sqlx::query("UPDATE refresh_tokens SET revoked_at = now() WHERE id = $1")
        .bind(rt_id)
        .execute(&mut *tx)
        .await?;
    tx.commit().await?;

    let solo_vault_id = get_solo_vault_id(&state.db, user_id).await?;
    let resp = issue_auth_response(&state, user_id, display_name, email, solo_vault_id).await?;
    Ok(Json(resp))
}

pub async fn logout(
    State(state): State<AppState>,
    Json(req): Json<RefreshRequest>,
) -> AppResult<StatusCode> {
    let token_hash = hash_token(&req.refresh_token);
    sqlx::query("UPDATE refresh_tokens SET revoked_at = now() WHERE token_hash = $1")
        .bind(&token_hash)
        .execute(&state.db)
        .await?;
    Ok(StatusCode::NO_CONTENT)
}

pub async fn get_me(
    State(state): State<AppState>,
    auth: AuthUser,
) -> AppResult<Json<UserPublic>> {
    let solo_vault_id = get_solo_vault_id(&state.db, auth.user_id).await?;
    let user = load_user_public(&state.db, auth.user_id, solo_vault_id).await?;
    Ok(Json(user))
}

pub async fn patch_me(
    State(state): State<AppState>,
    auth: AuthUser,
    Json(req): Json<PatchMeRequest>,
) -> AppResult<Json<UserPublic>> {
    if let Some(ref raw) = req.display_name {
        let name = raw.trim();
        if name.is_empty() || name.len() > 60 {
            return Err(AppError::bad_request("INVALID_NAME", "Nom invalide."));
        }
        sqlx::query("UPDATE users SET display_name = $1, updated_at = now() WHERE id = $2")
            .bind(name)
            .bind(auth.user_id)
            .execute(&state.db)
            .await?;
    }

    if let Some(ref raw_bio) = req.bio {
        let bio = raw_bio.trim();
        if bio.len() > 160 {
            return Err(AppError::bad_request("BIO_TOO_LONG", "Bio trop longue (max 160 caractères)."));
        }
        sqlx::query("UPDATE users SET bio = $1, updated_at = now() WHERE id = $2")
            .bind(bio)
            .bind(auth.user_id)
            .execute(&state.db)
            .await?;
    }

    if let Some(ref raw_color) = req.avatar_color {
        let col = raw_color.trim();
        if col.len() != 7 || !col.starts_with('#') {
            return Err(AppError::bad_request("INVALID_COLOR", "Couleur hexadécimale invalide."));
        }
        sqlx::query("UPDATE users SET avatar_color = $1, updated_at = now() WHERE id = $2")
            .bind(col)
            .bind(auth.user_id)
            .execute(&state.db)
            .await?;
    }

    let solo_vault_id = get_solo_vault_id(&state.db, auth.user_id).await?;
    let user = load_user_public(&state.db, auth.user_id, solo_vault_id).await?;
    Ok(Json(user))
}

pub async fn upload_my_avatar(
    State(state): State<AppState>,
    auth: AuthUser,
    mut multipart: Multipart,
) -> AppResult<Json<UserPublic>> {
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
                .map_err(|_| AppError::bad_request("READ_ERROR", "Impossible de lire l'image."))?;
            if data.len() > 5 * 1024 * 1024 {
                return Err(AppError::bad_request("FILE_TOO_LARGE", "Image trop lourde (max 5 Mo)."));
            }
            bytes_opt = Some(data);
            break;
        }
    }

    let raw_bytes = bytes_opt
        .ok_or_else(|| AppError::bad_request("MISSING_FILE", "Aucune image fournie."))?;

    let decoded = image::load_from_memory(&raw_bytes)
        .map_err(|_| AppError::bad_request("INVALID_IMAGE", "Format d'image non supporté."))?;
    let resized = decoded.resize_to_fill(512, 512, image::imageops::FilterType::Lanczos3);

    let mut out_buf = Cursor::new(Vec::new());
    resized
        .write_to(&mut out_buf, ImageFormat::Jpeg)
        .map_err(|e| AppError::Internal(format!("Avatar encode failed: {e}")))?;

    let avatars_dir = state.config.media_dir.join("avatars");
    tokio::fs::create_dir_all(&avatars_dir)
        .await
        .map_err(|e| AppError::Internal(format!("Avatar dir error: {e}")))?;

    let filename = format!("{}.jpg", auth.user_id);
    tokio::fs::write(avatars_dir.join(&filename), out_buf.into_inner())
        .await
        .map_err(|e| AppError::Internal(format!("Avatar write error: {e}")))?;

    sqlx::query("UPDATE users SET avatar_key = $1, updated_at = now() WHERE id = $2")
        .bind(&filename)
        .bind(auth.user_id)
        .execute(&state.db)
        .await?;

    let solo_vault_id = get_solo_vault_id(&state.db, auth.user_id).await?;
    let user = load_user_public(&state.db, auth.user_id, solo_vault_id).await?;
    Ok(Json(user))
}

pub async fn delete_my_avatar(
    State(state): State<AppState>,
    auth: AuthUser,
) -> AppResult<Json<UserPublic>> {
    let old_key: Option<Option<String>> =
        sqlx::query_scalar("SELECT avatar_key FROM users WHERE id = $1")
            .bind(auth.user_id)
            .fetch_optional(&state.db)
            .await?;

    sqlx::query("UPDATE users SET avatar_key = NULL, updated_at = now() WHERE id = $1")
        .bind(auth.user_id)
        .execute(&state.db)
        .await?;

    if let Some(Some(key)) = old_key {
        let _ = tokio::fs::remove_file(state.config.media_dir.join("avatars").join(key)).await;
    }

    let solo_vault_id = get_solo_vault_id(&state.db, auth.user_id).await?;
    let user = load_user_public(&state.db, auth.user_id, solo_vault_id).await?;
    Ok(Json(user))
}

pub async fn serve_user_avatar(
    State(state): State<AppState>,
    _auth: AuthUser,
    Path(filename): Path<String>,
) -> AppResult<impl IntoResponse> {
    if filename.contains('/') || filename.contains('\\') || filename.contains("..") {
        return Err(AppError::bad_request("INVALID_FILENAME", "Nom de fichier invalide."));
    }
    let path = state.config.media_dir.join("avatars").join(&filename);
    let data = tokio::fs::read(&path)
        .await
        .map_err(|_| AppError::not_found("MEDIA_NOT_FOUND", "Avatar introuvable."))?;
    Ok(([(header::CONTENT_TYPE, "image/jpeg")], data))
}

pub async fn delete_me(
    State(state): State<AppState>,
    auth: AuthUser,
) -> AppResult<StatusCode> {
    sqlx::query("DELETE FROM users WHERE id = $1")
        .bind(auth.user_id)
        .execute(&state.db)
        .await?;
    Ok(StatusCode::NO_CONTENT)
}
