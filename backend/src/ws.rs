use std::time::{Duration, Instant};

use axum::{
    extract::{
        ws::{Message, WebSocket, WebSocketUpgrade},
        Path, Query, State,
    },
    response::IntoResponse,
    Json,
};
use futures_util::{SinkExt, StreamExt};
use rand::rngs::OsRng;
use rand::RngCore;
use serde::{Deserialize, Serialize};
use uuid::Uuid;

use crate::{
    auth::AuthUser,
    error::{AppError, AppResult},
    state::{AppState, WsTicket},
    vaults::assert_vault_member,
};

#[derive(Serialize)]
pub struct WsTicketResponse {
    pub ticket: String,
    pub expires_in: u64,
}

#[derive(Deserialize)]
pub struct WsQuery {
    pub ticket: String,
}

pub async fn create_ws_ticket(
    State(state): State<AppState>,
    auth: AuthUser,
) -> AppResult<Json<WsTicketResponse>> {
    // Cleanup expired tickets opportunistically
    let now = Instant::now();
    state.ws_tickets.retain(|_, v| v.expires_at > now);

    let mut bytes = [0u8; 24];
    OsRng.fill_bytes(&mut bytes);
    let ticket = format!("wst_{}", hex::encode(bytes));

    state.ws_tickets.insert(
        ticket.clone(),
        WsTicket {
            user_id: auth.user_id,
            display_name: auth.display_name,
            expires_at: now + Duration::from_secs(30),
        },
    );

    Ok(Json(WsTicketResponse {
        ticket,
        expires_in: 30,
    }))
}

pub async fn ws_vault_handler(
    ws: WebSocketUpgrade,
    State(state): State<AppState>,
    Path(vault_id): Path<Uuid>,
    Query(query): Query<WsQuery>,
) -> AppResult<impl IntoResponse> {
    let (_, ticket) = state
        .ws_tickets
        .remove(&query.ticket)
        .ok_or_else(|| AppError::unauthorized("INVALID_WS_TICKET", "Ticket WebSocket invalide."))?;

    if ticket.expires_at <= Instant::now() {
        return Err(AppError::unauthorized("EXPIRED_WS_TICKET", "Ticket WebSocket expiré."));
    }

    assert_vault_member(&state.db, vault_id, ticket.user_id).await?;

    let rx = state.room_sender(vault_id).subscribe();
    Ok(ws.on_upgrade(move |socket| handle_socket(socket, rx)))
}

async fn handle_socket(socket: WebSocket, mut rx: tokio::sync::broadcast::Receiver<String>) {
    let (mut sender, mut receiver) = socket.split();

    let send_task = tokio::spawn(async move {
        while let Ok(msg) = rx.recv().await {
            if sender.send(Message::Text(msg)).await.is_err() {
                break;
            }
        }
    });

    // Drain client pings / close frames until disconnect
    while let Some(Ok(msg)) = receiver.next().await {
        if matches!(msg, Message::Close(_)) {
            break;
        }
    }

    send_task.abort();
}
