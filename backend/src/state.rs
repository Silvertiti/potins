use std::sync::Arc;
use std::time::{Duration, Instant};

use chrono::Utc;
use dashmap::DashMap;
use serde::Serialize;
use sqlx::PgPool;
use tokio::sync::broadcast;
use uuid::Uuid;

use crate::config::Config;

#[derive(Clone)]
pub struct WsTicket {
    pub user_id: Uuid,
    pub display_name: String,
    pub expires_at: Instant,
}

#[derive(Serialize)]
pub struct WsEnvelope<T: Serialize> {
    pub event: &'static str,
    pub vault_id: Uuid,
    pub actor: WsActor,
    pub timestamp: chrono::DateTime<Utc>,
    pub data: T,
}

#[derive(Serialize)]
pub struct WsActor {
    pub id: Uuid,
    pub display_name: String,
}

#[derive(Clone)]
pub struct AppState {
    pub db: PgPool,
    pub config: Arc<Config>,
    pub http: reqwest::Client,
    pub rooms: Arc<DashMap<Uuid, broadcast::Sender<String>>>,
    pub ws_tickets: Arc<DashMap<String, WsTicket>>,
    pub rate_limits: Arc<DashMap<String, Vec<Instant>>>,
}

impl AppState {
    pub fn new(db: PgPool, config: Config) -> Self {
        Self {
            db,
            config: Arc::new(config),
            http: reqwest::Client::builder()
                .timeout(Duration::from_secs(10))
                .build()
                .expect("failed to build reqwest client"),
            rooms: Arc::new(DashMap::new()),
            ws_tickets: Arc::new(DashMap::new()),
            rate_limits: Arc::new(DashMap::new()),
        }
    }

    pub fn room_sender(&self, vault_id: Uuid) -> broadcast::Sender<String> {
        self.rooms
            .entry(vault_id)
            .or_insert_with(|| broadcast::channel(128).0)
            .clone()
    }

    pub fn broadcast<T: Serialize>(
        &self,
        vault_id: Uuid,
        event: &'static str,
        actor_id: Uuid,
        actor_name: String,
        data: T,
    ) {
        if let Some(tx) = self.rooms.get(&vault_id) {
            let envelope = WsEnvelope {
                event,
                vault_id,
                actor: WsActor {
                    id: actor_id,
                    display_name: actor_name,
                },
                timestamp: Utc::now(),
                data,
            };
            if let Ok(payload) = serde_json::to_string(&envelope) {
                let _ = tx.send(payload);
            }
        }
    }

    /// Sliding-window in-memory rate limiter (no Redis dependency).
    pub fn check_rate_limit(&self, key: &str, max_attempts: usize, window: Duration) -> bool {
        let now = Instant::now();
        let mut entry = self.rate_limits.entry(key.to_string()).or_default();
        entry.retain(|ts| now.duration_since(*ts) < window);
        if entry.len() >= max_attempts {
            return false;
        }
        entry.push(now);
        true
    }
}
