use std::collections::HashMap;
use std::sync::Arc;
use std::time::{SystemTime, UNIX_EPOCH};

use axum::extract::ws::{Message, WebSocket};
use futures_util::{SinkExt, StreamExt};
use musee_core::protocol::{ClientLiveMsg, PeerState, ServerLiveMsg};
use musee_core::pseudo::safe_pseudo;
use tokio::sync::{RwLock, mpsc};

pub const LIVE_MAX: usize = 40;
const LIVE_RATE: u32 = 20;
const LIVE_KICK: u32 = 60;
const LIVE_MSG_MAX: usize = 256;
const MODELS: i64 = 4;
const OWNER_NAME: &str = "Manech";
const OWNER_MODEL: i64 = 4;
const OWNER_SEED: u32 = 1;

#[derive(Clone)]
struct LivePeer {
    state: PeerState,
    tx: mpsc::UnboundedSender<Message>,
}

#[derive(Default, Clone)]
pub struct LiveHub {
    peers: Arc<RwLock<HashMap<String, LivePeer>>>,
}

fn now_ms() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0)
}

fn finite_clamp(v: f64, lo: f64, hi: f64) -> f64 {
    if v.is_finite() {
        (v.clamp(lo, hi) * 100.0).round() / 100.0
    } else {
        0.0
    }
}

fn json_msg<T: serde::Serialize>(val: &T) -> Option<Message> {
    serde_json::to_string(val)
        .ok()
        .map(|s| Message::Text(s.into()))
}

impl LiveHub {
    pub async fn count(&self) -> usize {
        self.peers.read().await.len()
    }

    async fn broadcast(&self, msg: Message, except_id: &str) {
        let guard = self.peers.read().await;
        for (id, peer) in guard.iter() {
            if id != except_id {
                let _ = peer.tx.send(msg.clone());
            }
        }
    }

    pub async fn handle_socket(self, socket: WebSocket, id: String, owner: bool) {
        let (mut ws_tx, mut ws_rx) = socket.split();
        let (tx, mut rx) = mpsc::unbounded_channel::<Message>();

        let writer = tokio::spawn(async move {
            while let Some(msg) = rx.recv().await {
                if ws_tx.send(msg).await.is_err() {
                    break;
                }
            }
        });

        let mut joined = false;
        let mut window_start = now_ms();
        let mut msg_count = 0u32;

        while let Some(Ok(frame)) = ws_rx.next().await {
            let text = match frame {
                Message::Text(t) => t,
                Message::Close(_) => break,
                _ => continue,
            };
            if text.len() > LIVE_MSG_MAX {
                break;
            }
            let now = now_ms();
            if now - window_start >= 1000 {
                window_start = now;
                msg_count = 0;
            }
            msg_count += 1;
            if msg_count > LIVE_KICK {
                break;
            }
            if msg_count > LIVE_RATE {
                continue;
            }
            let Ok(parsed) = serde_json::from_str::<ClientLiveMsg>(&text) else {
                continue;
            };

            match parsed {
                ClientLiveMsg::Hello { name, model, seed } if !joined => {
                    let current_len = self.peers.read().await.len();
                    if current_len >= LIVE_MAX {
                        if let Some(m) = json_msg(&ServerLiveMsg::Full) {
                            let _ = tx.send(m);
                        }
                        break;
                    }
                    let final_name = if owner {
                        OWNER_NAME.to_owned()
                    } else {
                        safe_pseudo(&name)
                    };
                    let final_model = if owner {
                        OWNER_MODEL
                    } else if let Some(m) = model
                        && (0..MODELS).contains(&m)
                    {
                        m
                    } else {
                        0
                    };
                    let final_seed = if owner {
                        OWNER_SEED
                    } else {
                        seed.unwrap_or(0) as u32
                    };
                    let peer_state = PeerState {
                        id: id.clone(),
                        name: final_name.clone(),
                        model: final_model,
                        seed: final_seed,
                        x: 0.0,
                        z: 0.0,
                        y: 0.0,
                        m: 0,
                        o: if owner { Some(1) } else { None },
                    };

                    let existing_peers: Vec<PeerState> = {
                        let mut guard = self.peers.write().await;
                        let list = guard.values().map(|p| p.state.clone()).collect();
                        guard.insert(
                            id.clone(),
                            LivePeer {
                                state: peer_state.clone(),
                                tx: tx.clone(),
                            },
                        );
                        list
                    };
                    joined = true;

                    if let Some(welcome) = json_msg(&ServerLiveMsg::Welcome {
                        id: &id,
                        name: &final_name,
                        peers: existing_peers,
                    }) {
                        let _ = tx.send(welcome);
                    }
                    if let Some(join_msg) = json_msg(&ServerLiveMsg::Join { p: peer_state }) {
                        self.broadcast(join_msg, &id).await;
                    }
                }
                ClientLiveMsg::P { x, z, y, m } if joined => {
                    let cx = finite_clamp(x, -120.0, 120.0);
                    let cz = finite_clamp(z, -120.0, 120.0);
                    let cy = finite_clamp(y, -100.0, 100.0);
                    let cm = match m {
                        serde_json::Value::Bool(b) => u8::from(b),
                        serde_json::Value::Number(n) => u8::from(n.as_f64().unwrap_or(0.0) != 0.0),
                        _ => 0,
                    };
                    {
                        let mut guard = self.peers.write().await;
                        if let Some(peer) = guard.get_mut(&id) {
                            peer.state.x = cx;
                            peer.state.z = cz;
                            peer.state.y = cy;
                            peer.state.m = cm;
                        }
                    }
                    if let Some(pos_msg) = json_msg(&ServerLiveMsg::P {
                        id: &id,
                        x: cx,
                        z: cz,
                        y: cy,
                        m: cm,
                    }) {
                        self.broadcast(pos_msg, &id).await;
                    }
                }
                _ => {}
            }
        }

        if joined {
            let removed = self.peers.write().await.remove(&id).is_some();
            if removed && let Some(leave_msg) = json_msg(&ServerLiveMsg::Leave { id: &id }) {
                self.broadcast(leave_msg, &id).await;
            }
        }
        drop(tx);
        let _ = writer.await;
    }
}
