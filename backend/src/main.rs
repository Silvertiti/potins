mod auth;
mod config;
mod error;
mod links;
mod people;
mod state;
mod vaults;
mod ws;

use axum::{
    extract::DefaultBodyLimit,
    routing::{get, patch, post, put},
    Json, Router,
};
use sqlx::postgres::PgPoolOptions;
use tower_http::{cors::CorsLayer, trace::TraceLayer};
use tracing_subscriber::{layer::SubscriberExt, util::SubscriberInitExt};

use crate::{config::Config, state::AppState};

async fn health() -> Json<serde_json::Value> {
    Json(serde_json::json!({ "status": "ok", "service": "potins-backend" }))
}

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    let _ = dotenvy::dotenv();

    tracing_subscriber::registry()
        .with(
            tracing_subscriber::EnvFilter::try_from_default_env()
                .unwrap_or_else(|_| "info,potins_backend=debug,tower_http=info".into()),
        )
        .with(tracing_subscriber::fmt::layer())
        .init();

    let config = Config::from_env()?;
    tokio::fs::create_dir_all(&config.media_dir).await?;

    let pool = PgPoolOptions::new()
        .max_connections(10)
        .connect(&config.database_url)
        .await?;

    tracing::info!("Running PostgreSQL migrations...");
    sqlx::migrate!("./migrations").run(&pool).await?;

    let bind_addr = config.bind_addr.clone();
    let app_state = AppState::new(pool, config);

    let app = Router::new()
        .route("/health", get(health))
        // Auth & Me
        .route("/api/v1/auth/register", post(auth::register))
        .route("/api/v1/auth/login", post(auth::login))
        .route("/api/v1/auth/apple", post(auth::apple_login))
        .route("/api/v1/auth/google", post(auth::google_login))
        .route("/api/v1/auth/refresh", post(auth::refresh))
        .route("/api/v1/auth/logout", post(auth::logout))
        .route("/api/v1/me", get(auth::get_me).patch(auth::patch_me).delete(auth::delete_me))
        .route(
            "/api/v1/me/avatar",
            put(auth::upload_my_avatar).delete(auth::delete_my_avatar),
        )
        .route("/api/v1/media/avatars/:filename", get(auth::serve_user_avatar))
        // Vaults (Solo & Shared)
        .route("/api/v1/vaults", get(vaults::list_vaults).post(vaults::create_vault))
        .route("/api/v1/vaults/join", post(vaults::join_vault))
        .route(
            "/api/v1/vaults/:vault_id",
            get(vaults::get_vault)
                .patch(vaults::patch_vault)
                .delete(vaults::delete_vault),
        )
        .route("/api/v1/vaults/:vault_id/leave", post(vaults::leave_vault))
        // Graph & Search
        .route("/api/v1/vaults/:vault_id/graph", get(people::get_graph))
        .route("/api/v1/vaults/:vault_id/search", get(people::search_people))
        // People, Nicknames, Photos & Recap
        .route("/api/v1/vaults/:vault_id/people", post(people::create_person))
        .route(
            "/api/v1/vaults/:vault_id/people/:person_id",
            patch(people::patch_person).delete(people::delete_person),
        )
        .route(
            "/api/v1/vaults/:vault_id/people/:person_id/position",
            patch(people::update_person_position),
        )
        .route(
            "/api/v1/vaults/:vault_id/people/:person_id/recap",
            get(people::get_person_recap),
        )
        .route(
            "/api/v1/vaults/:vault_id/people/:person_id/photo",
            put(people::upload_person_photo).delete(people::delete_person_photo),
        )
        .route(
            "/api/v1/vaults/:vault_id/people/:person_id/comments",
            post(people::add_person_comment),
        )
        .route(
            "/api/v1/vaults/:vault_id/people/:person_id/comments/:comment_id",
            axum::routing::delete(people::delete_person_comment),
        )
        .route("/api/v1/media/:vault_id/:filename", get(people::serve_media))
        // Link Types & Multigraph Gossip Links
        .route(
            "/api/v1/vaults/:vault_id/link-types",
            get(links::list_link_types).post(links::create_link_type),
        )
        .route("/api/v1/vaults/:vault_id/links", post(links::create_link))
        .route(
            "/api/v1/vaults/:vault_id/links/:link_id",
            get(links::get_link)
                .patch(links::patch_link)
                .delete(links::delete_link),
        )
        .route(
            "/api/v1/vaults/:vault_id/links/:link_id/import-to-solo",
            post(links::import_link_to_solo),
        )
        // Realtime WebSocket
        .route("/api/v1/ws/ticket", post(ws::create_ws_ticket))
        .route("/api/v1/ws/vaults/:vault_id", get(ws::ws_vault_handler))
        .layer(DefaultBodyLimit::max(6 * 1024 * 1024))
        .layer(CorsLayer::permissive())
        .layer(TraceLayer::new_for_http())
        .with_state(app_state);

    let listener = tokio::net::TcpListener::bind(&bind_addr).await?;
    tracing::info!("Potins sovereign backend listening on http://{bind_addr}");
    axum::serve(listener, app).await?;

    Ok(())
}
