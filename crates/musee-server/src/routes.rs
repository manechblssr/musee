use std::net::{IpAddr, Ipv6Addr, SocketAddr};
use std::time::{SystemTime, UNIX_EPOCH};

use axum::Json;
use axum::body::Bytes;
use axum::extract::{ConnectInfo, FromRequestParts, Path, Query, State, WebSocketUpgrade};
use axum::http::header::{self, HeaderMap, HeaderName, HeaderValue};
use axum::http::request::Parts;
use axum::http::{Method, StatusCode};
use axum::response::{IntoResponse, Response};
use axum::routing::{delete, get, post};
use base64::Engine;
use chrono::{Duration, Utc};
use chrono_tz::Europe::Paris;
use musee_core::protocol::{
    AdminStatsRes, CommentEntry, GuestbookEntry, PostCommentReq, PostCommentRes, PostGuestbookReq,
    PostGuestbookRes, SessionStartRes, VisitsRes, WhoamiRes,
};
use musee_core::pseudo::check_pseudo;
use musee_core::security::{RateReject, RateRule, check_rate_limit, clean_text, looks_like_link};
use rand::RngCore;
use serde::Deserialize;
use sha2::{Digest, Sha256};

use crate::db::Database;
use crate::error::ApiError;
use crate::live::LiveHub;

const COMMENT_RULE: RateRule = RateRule {
    max_in_window: 5,
    window_ms: 10 * 60_000,
    min_gap_ms: 20_000,
    day_max: 20,
};
const GUESTBOOK_RULE: RateRule = RateRule {
    max_in_window: 3,
    window_ms: 10 * 60_000,
    min_gap_ms: 30_000,
    day_max: 10,
};
const GLOBAL_MAX: usize = 120;
const GLOBAL_WINDOW_MS: i64 = 10 * 60_000;
const PER_WORK: usize = 12;
const GUESTBOOK_MAX: usize = 60;
const MODELS: i64 = 4;
const OWNER_NAME: &str = "Manech";
const OWNER_MODEL: i64 = 4;
const OWNER_SEED: u32 = 1;
const MIN_FILL_MS: f64 = 2500.0;
const MAX_BODY: usize = 2048;
const SESSION_MAX_MS: i64 = 4 * 3_600_000;
const SESSIONS_PER_DAY: usize = 50;
const STATS_MAX_DAYS: i64 = 90;

#[derive(Clone, Debug)]
pub struct ServerConfig {
    pub allowed_origins: Vec<String>,
    pub works: Vec<String>,
    pub salt: String,
    pub admin_token: Option<String>,
    pub owner_ips: Vec<String>,
    pub owner_keys: Vec<String>,
}

#[derive(Clone)]
pub struct AppState {
    pub db: Database,
    pub live: LiveHub,
    pub config: ServerConfig,
}

#[derive(Debug, Deserialize)]
pub struct LiveQuery {
    #[serde(default)]
    pub k: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct StatsQuery {
    #[serde(default)]
    pub days: Option<i64>,
}

struct MaybePeer(Option<SocketAddr>);

impl<S: Send + Sync> FromRequestParts<S> for MaybePeer {
    type Rejection = std::convert::Infallible;

    async fn from_request_parts(parts: &mut Parts, _state: &S) -> Result<Self, Self::Rejection> {
        Ok(Self(
            parts
                .extensions
                .get::<ConnectInfo<SocketAddr>>()
                .map(|c| c.0),
        ))
    }
}

fn now_ms() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0)
}

fn sha256_hex(input: &str) -> String {
    let digest = Sha256::digest(input.as_bytes());
    let mut out = String::with_capacity(64);
    for b in digest {
        use std::fmt::Write;
        let _ = write!(out, "{b:02x}");
    }
    out
}

fn random_token(bytes_len: usize) -> String {
    let mut buf = vec![0u8; bytes_len];
    rand::rng().fill_bytes(&mut buf);
    base64::engine::general_purpose::URL_SAFE_NO_PAD.encode(&buf)
}

fn new_id(prefix: &str) -> String {
    let ts = now_ms().max(0) as u64;
    let rand_part = random_token(6).replace(['-', '_'], "x");
    format!("{prefix}{ts:x}{rand_part}")
}

fn request_ip(headers: &HeaderMap, peer: Option<SocketAddr>) -> String {
    if let Some(val) = headers
        .get("cf-connecting-ip")
        .or_else(|| headers.get("x-real-ip"))
        .and_then(|v| v.to_str().ok())
    {
        return val.trim().to_owned();
    }
    peer.map(|addr| addr.ip().to_string()).unwrap_or_default()
}

fn is_owner_ip(owner_ips: &[String], ip: &str) -> bool {
    if ip.is_empty() || owner_ips.is_empty() {
        return false;
    }
    let addr_lower = ip.trim().to_ascii_lowercase();
    let parsed_v6 = addr_lower.parse::<Ipv6Addr>().ok();
    owner_ips.iter().any(|entry| {
        let entry = entry.trim().to_ascii_lowercase();
        if let Some((net_str, bits_str)) = entry.split_once('/') {
            let (Ok(net_v6), Some(ip_v6), Ok(bits)) = (
                net_str.parse::<Ipv6Addr>(),
                parsed_v6,
                bits_str.parse::<u8>(),
            ) else {
                return false;
            };
            let prefix_bits = bits.min(128);
            let mask: u128 = if prefix_bits == 0 {
                0
            } else {
                !0u128 << (128 - prefix_bits)
            };
            let a = u128::from(ip_v6) & mask;
            let b = u128::from(net_v6) & mask;
            a == b
        } else if let (Ok(a), Ok(b)) = (entry.parse::<IpAddr>(), addr_lower.parse::<IpAddr>()) {
            a == b
        } else {
            entry == addr_lower
        }
    })
}

fn is_owner(config: &ServerConfig, headers: &HeaderMap, ip: &str, query_key: Option<&str>) -> bool {
    if is_owner_ip(&config.owner_ips, ip) {
        return true;
    }
    if config.owner_keys.is_empty() {
        return false;
    }
    let key = headers
        .get("x-owner-key")
        .and_then(|v| v.to_str().ok())
        .or(query_key)
        .unwrap_or("");
    if key.len() < 32 || key.len() > 128 {
        return false;
    }
    let hash = sha256_hex(key);
    config
        .owner_keys
        .iter()
        .any(|h| h.eq_ignore_ascii_case(&hash))
}

fn is_admin(config: &ServerConfig, headers: &HeaderMap) -> bool {
    let Some(token) = config.admin_token.as_deref() else {
        return false;
    };
    if token.is_empty() {
        return false;
    }
    headers
        .get(header::AUTHORIZATION)
        .and_then(|v| v.to_str().ok())
        .is_some_and(|auth| auth == format!("Bearer {token}"))
}

fn cors_allowed(config: &ServerConfig, headers: &HeaderMap) -> Option<String> {
    let origin = headers
        .get(header::ORIGIN)
        .and_then(|v| v.to_str().ok())?
        .to_owned();
    if config.allowed_origins.iter().any(|o| o == &origin) {
        Some(origin)
    } else {
        None
    }
}

fn build_headers(origin: Option<&str>, cache_control: &str) -> HeaderMap {
    let mut h = HeaderMap::new();
    h.insert(header::VARY, HeaderValue::from_static("Origin"));
    h.insert(
        header::X_CONTENT_TYPE_OPTIONS,
        HeaderValue::from_static("nosniff"),
    );
    h.insert(
        header::REFERRER_POLICY,
        HeaderValue::from_static("no-referrer"),
    );
    h.insert(
        HeaderName::from_static("content-security-policy"),
        HeaderValue::from_static("default-src 'none'; frame-ancestors 'none'"),
    );
    if let Ok(cc) = HeaderValue::from_str(cache_control) {
        h.insert(header::CACHE_CONTROL, cc);
    }
    if let Some(orig) = origin
        && let Ok(val) = HeaderValue::from_str(orig)
    {
        h.insert(header::ACCESS_CONTROL_ALLOW_ORIGIN, val);
        h.insert(
            header::ACCESS_CONTROL_ALLOW_METHODS,
            HeaderValue::from_static("GET, POST, DELETE, OPTIONS"),
        );
        h.insert(
            header::ACCESS_CONTROL_ALLOW_HEADERS,
            HeaderValue::from_static("Content-Type, X-Delete-Token, X-Owner-Key"),
        );
        h.insert(
            header::ACCESS_CONTROL_MAX_AGE,
            HeaderValue::from_static("86400"),
        );
    }
    h
}

fn json_with<T: serde::Serialize>(
    status: StatusCode,
    origin: Option<&str>,
    cache_control: &str,
    body: T,
) -> Response {
    (status, build_headers(origin, cache_control), Json(body)).into_response()
}

fn parse_json_body<T: serde::de::DeserializeOwned>(
    headers: &HeaderMap,
    bytes: &Bytes,
) -> Result<T, ApiError> {
    let ct = headers
        .get(header::CONTENT_TYPE)
        .and_then(|v| v.to_str().ok())
        .unwrap_or("")
        .to_ascii_lowercase();
    if !ct.starts_with("application/json") {
        return Err(ApiError::new(
            StatusCode::UNSUPPORTED_MEDIA_TYPE,
            "type",
            "JSON attendu.",
        ));
    }
    if bytes.len() > MAX_BODY {
        return Err(ApiError::new(
            StatusCode::PAYLOAD_TOO_LARGE,
            "size",
            "Message trop long.",
        ));
    }
    let val: serde_json::Value = serde_json::from_slice(bytes)
        .map_err(|_| ApiError::new(StatusCode::BAD_REQUEST, "json", "Requête illisible."))?;
    if !val.is_object() {
        return Err(ApiError::new(
            StatusCode::BAD_REQUEST,
            "json",
            "Requête illisible.",
        ));
    }
    serde_json::from_value(val)
        .map_err(|_| ApiError::new(StatusCode::BAD_REQUEST, "json", "Requête illisible."))
}

fn check_admit(
    db: &Database,
    author: &str,
    kind: &str,
    site: Option<&str>,
    elapsed: Option<f64>,
    rule: RateRule,
    now: i64,
) -> Result<(), ApiError> {
    if site.is_some_and(|s| !s.is_empty()) {
        return Err(ApiError::new(
            StatusCode::BAD_REQUEST,
            "bot",
            "Envoi refusé.",
        ));
    }
    if !elapsed.is_some_and(|v| v.is_finite() && v >= MIN_FILL_MS) {
        return Err(ApiError::new(
            StatusCode::BAD_REQUEST,
            "fast",
            "Un instant : prenez le temps d'écrire.",
        ));
    }
    let day_ago = now - 24 * 3_600_000;
    let global_since = now - GLOBAL_WINDOW_MS;
    let (times, global_n) = db.recent_hits(author, kind, day_ago, global_since)?;
    match check_rate_limit(&times, now, rule) {
        Ok(()) => {}
        Err(RateReject::Gap) => {
            return Err(ApiError::new(
                StatusCode::TOO_MANY_REQUESTS,
                "gap",
                "Patientez quelques secondes avant d'envoyer à nouveau.",
            ));
        }
        Err(RateReject::Window) => {
            return Err(ApiError::new(
                StatusCode::TOO_MANY_REQUESTS,
                "window",
                "Vous avez beaucoup écrit : revenez dans quelques minutes.",
            ));
        }
        Err(RateReject::Day) => {
            return Err(ApiError::new(
                StatusCode::TOO_MANY_REQUESTS,
                "day",
                "Vous avez beaucoup écrit aujourd'hui : revenez demain.",
            ));
        }
    }
    if global_n >= GLOBAL_MAX {
        return Err(ApiError::new(
            StatusCode::SERVICE_UNAVAILABLE,
            "busy",
            "Le musée reçoit beaucoup de messages : réessayez dans quelques minutes.",
        ));
    }
    Ok(())
}

fn validate_author_and_text(
    raw_name: &str,
    raw_text: &str,
    text_min: usize,
    text_max: usize,
    owner: bool,
) -> Result<(String, String), ApiError> {
    let name = if owner {
        OWNER_NAME.to_owned()
    } else {
        let chk = check_pseudo(raw_name);
        if !chk.ok {
            let msg = chk.reason.map_or("Pseudo invalide.", |r| r.message("fr"));
            return Err(ApiError::new(
                StatusCode::UNPROCESSABLE_ENTITY,
                "name",
                format!("Pseudo refusé : {msg}"),
            ));
        }
        chk.name.unwrap_or_else(|| "Visiteur".to_owned())
    };

    let text = clean_text(raw_text, text_max, true);
    if text.chars().count() < text_min {
        return Err(ApiError::new(
            StatusCode::UNPROCESSABLE_ENTITY,
            "text",
            "Écrivez au moins quelques mots.",
        ));
    }
    if looks_like_link(&text) || looks_like_link(&name) {
        return Err(ApiError::new(
            StatusCode::UNPROCESSABLE_ENTITY,
            "link",
            "Les liens ne sont pas acceptés.",
        ));
    }
    Ok((name, text))
}

fn paris_day(ms: i64) -> String {
    chrono::DateTime::from_timestamp_millis(ms)
        .unwrap_or_else(Utc::now)
        .with_timezone(&Paris)
        .format("%Y-%m-%d")
        .to_string()
}

fn iso_now() -> String {
    Utc::now().to_rfc3339_opts(chrono::SecondsFormat::Millis, true)
}

fn author_hash(state: &AppState, headers: &HeaderMap, peer: Option<SocketAddr>) -> String {
    let ip = request_ip(headers, peer);
    let eff_ip = if ip.is_empty() {
        "0.0.0.0"
    } else {
        ip.as_str()
    };
    sha256_hex(&format!("{}|{eff_ip}", state.config.salt))
}

fn require_write_origin(state: &AppState, headers: &HeaderMap) -> Result<Option<String>, ApiError> {
    let origin = cors_allowed(&state.config, headers);
    let admin = is_admin(&state.config, headers);
    if origin.is_none() && !admin {
        return Err(ApiError::new(
            StatusCode::FORBIDDEN,
            "origin",
            "Origine non autorisée.",
        ));
    }
    Ok(origin)
}

pub fn api_router(state: AppState, root_health: bool) -> axum::Router {
    let mut r = axum::Router::new().route("/api", get(health));
    if root_health {
        r = r.route("/", get(health));
    }
    r.route("/comments", get(get_comments).post(post_comment))
        .route("/comments/{id}", delete(delete_comment))
        .route("/guestbook", get(get_guestbook).post(post_guestbook))
        .route("/guestbook/{id}", delete(delete_guestbook))
        .route("/whoami", get(whoami))
        .route("/visits", get(get_visits).post(post_visits))
        .route("/session", post(start_session))
        .route("/session/{id}", post(ping_session))
        .route("/admin/stats", get(admin_stats))
        .route("/live", get(ws_live))
        .fallback(handle_options_or_not_found)
        .with_state(state)
}

async fn handle_options_or_not_found(
    State(state): State<AppState>,
    method: Method,
    headers: HeaderMap,
) -> Result<Response, ApiError> {
    if method == Method::OPTIONS {
        let origin = cors_allowed(&state.config, &headers);
        let status = if origin.is_some() {
            StatusCode::NO_CONTENT
        } else {
            StatusCode::FORBIDDEN
        };
        return Ok((status, build_headers(origin.as_deref(), "no-store")).into_response());
    }
    Err(ApiError::new(
        StatusCode::NOT_FOUND,
        "route",
        "Introuvable.",
    ))
}

async fn health(State(state): State<AppState>, headers: HeaderMap) -> Response {
    let origin = cors_allowed(&state.config, &headers);
    json_with(
        StatusCode::OK,
        origin.as_deref(),
        "no-store",
        serde_json::json!({ "ok": true, "service": "musee-api" }),
    )
}

async fn get_comments(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> Result<Response, ApiError> {
    let origin = cors_allowed(&state.config, &headers);
    let comments = state.db.list_comments(PER_WORK)?;
    Ok(json_with(
        StatusCode::OK,
        origin.as_deref(),
        "public, max-age=10",
        serde_json::json!({ "comments": comments }),
    ))
}

async fn get_guestbook(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> Result<Response, ApiError> {
    let origin = cors_allowed(&state.config, &headers);
    let entries = state.db.list_guestbook(GUESTBOOK_MAX)?;
    Ok(json_with(
        StatusCode::OK,
        origin.as_deref(),
        "public, max-age=10",
        serde_json::json!({ "entries": entries }),
    ))
}

async fn whoami(State(state): State<AppState>, headers: HeaderMap, peer: MaybePeer) -> Response {
    let origin = cors_allowed(&state.config, &headers);
    let ip = request_ip(&headers, peer.0);
    let owner = is_owner(&state.config, &headers, &ip, None);
    json_with(
        StatusCode::OK,
        origin.as_deref(),
        "no-store, private",
        WhoamiRes { owner },
    )
}

async fn get_visits(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> Result<Response, ApiError> {
    let origin = cors_allowed(&state.config, &headers);
    let count = state.db.visit_count()?;
    Ok(json_with(
        StatusCode::OK,
        origin.as_deref(),
        "public, max-age=30",
        VisitsRes {
            count,
            counted: None,
        },
    ))
}

async fn post_comment(
    State(state): State<AppState>,
    headers: HeaderMap,
    peer: MaybePeer,
    bytes: Bytes,
) -> Result<Response, ApiError> {
    let origin = require_write_origin(&state, &headers)?;
    let body: PostCommentReq = parse_json_body(&headers, &bytes)?;
    if !state.config.works.iter().any(|w| w == &body.work) {
        return Err(ApiError::new(
            StatusCode::UNPROCESSABLE_ENTITY,
            "work",
            "Œuvre inconnue.",
        ));
    }

    let peer_addr = peer.0;
    let ip = request_ip(&headers, peer_addr);
    let owner = is_owner(&state.config, &headers, &ip, None);
    let model = if owner {
        OWNER_MODEL
    } else {
        let Some(m) = body.model else {
            return Err(ApiError::new(
                StatusCode::UNPROCESSABLE_ENTITY,
                "model",
                "Visiteur inconnu.",
            ));
        };
        if !(0..MODELS).contains(&m) {
            return Err(ApiError::new(
                StatusCode::UNPROCESSABLE_ENTITY,
                "model",
                "Visiteur inconnu.",
            ));
        }
        m
    };
    let seed = if owner {
        OWNER_SEED
    } else {
        body.seed.unwrap_or(0) as u32
    };

    let (name, text) = validate_author_and_text(&body.name, &body.text, 4, 280, owner)?;
    let author = author_hash(&state, &headers, peer_addr);
    let now = now_ms();
    check_admit(
        &state.db,
        &author,
        "comment",
        body.site.as_deref(),
        body.elapsed,
        COMMENT_RULE,
        now,
    )?;

    let token = random_token(24);
    let entry = CommentEntry {
        id: new_id("c"),
        work: body.work,
        name,
        text,
        model,
        seed,
        date: iso_now(),
    };
    state
        .db
        .insert_comment(&author, now, &entry, &sha256_hex(&token))?;
    let _ = state.db.prune_old_hits(now - 2 * 24 * 3_600_000);

    Ok(json_with(
        StatusCode::CREATED,
        origin.as_deref(),
        "no-store",
        PostCommentRes { entry, token },
    ))
}

async fn post_guestbook(
    State(state): State<AppState>,
    headers: HeaderMap,
    peer: MaybePeer,
    bytes: Bytes,
) -> Result<Response, ApiError> {
    let origin = require_write_origin(&state, &headers)?;
    let body: PostGuestbookReq = parse_json_body(&headers, &bytes)?;
    let peer_addr = peer.0;
    let ip = request_ip(&headers, peer_addr);
    let owner = is_owner(&state.config, &headers, &ip, None);

    let (name, text) = validate_author_and_text(&body.name, &body.text, 3, 220, owner)?;
    let author = author_hash(&state, &headers, peer_addr);
    let now = now_ms();
    check_admit(
        &state.db,
        &author,
        "guestbook",
        body.site.as_deref(),
        body.elapsed,
        GUESTBOOK_RULE,
        now,
    )?;

    let token = random_token(24);
    let entry = GuestbookEntry {
        id: new_id("g"),
        name,
        text,
        date: iso_now(),
    };
    state
        .db
        .insert_guestbook(&author, now, &entry, &sha256_hex(&token))?;
    let _ = state.db.prune_old_hits(now - 2 * 24 * 3_600_000);

    Ok(json_with(
        StatusCode::CREATED,
        origin.as_deref(),
        "no-store",
        PostGuestbookRes { entry, token },
    ))
}

async fn post_visits(
    State(state): State<AppState>,
    headers: HeaderMap,
    peer: MaybePeer,
) -> Result<Response, ApiError> {
    let origin = require_write_origin(&state, &headers)?;
    let author = author_hash(&state, &headers, peer.0);
    let (count, counted) = state.db.add_visit(&author, &iso_now())?;
    Ok(json_with(
        StatusCode::CREATED,
        origin.as_deref(),
        "no-store",
        VisitsRes {
            count,
            counted: Some(counted),
        },
    ))
}

async fn start_session(
    State(state): State<AppState>,
    headers: HeaderMap,
    peer: MaybePeer,
) -> Result<Response, ApiError> {
    let origin = require_write_origin(&state, &headers)?;
    let peer_addr = peer.0;
    let ip = request_ip(&headers, peer_addr);
    if is_owner(&state.config, &headers, &ip, None) {
        return Ok(json_with(
            StatusCode::CREATED,
            origin.as_deref(),
            "no-store",
            SessionStartRes { id: None },
        ));
    }
    let author = author_hash(&state, &headers, peer_addr);
    let now = now_ms();
    let day = paris_day(now);
    if state.db.count_sessions_day(&author, &day)? >= SESSIONS_PER_DAY {
        return Err(ApiError::new(
            StatusCode::TOO_MANY_REQUESTS,
            "limit",
            "Trop de sessions aujourd'hui.",
        ));
    }
    let id = format!("s{}", random_token(12).replace(['-', '_'], "x"));
    state.db.start_session(&id, &author, &day, now)?;
    Ok(json_with(
        StatusCode::CREATED,
        origin.as_deref(),
        "no-store",
        SessionStartRes { id: Some(id) },
    ))
}

async fn ping_session(
    State(state): State<AppState>,
    headers: HeaderMap,
    peer: MaybePeer,
    Path(id): Path<String>,
) -> Result<Response, ApiError> {
    let origin = require_write_origin(&state, &headers)?;
    if !id.starts_with('s')
        || !(9..=41).contains(&id.len())
        || !id.chars().all(|c| c.is_ascii_alphanumeric())
    {
        return Err(ApiError::new(StatusCode::NOT_FOUND, "id", "Introuvable."));
    }
    let author = author_hash(&state, &headers, peer.0);
    state
        .db
        .ping_session(&id, &author, now_ms(), SESSION_MAX_MS)?;
    Ok(json_with(
        StatusCode::CREATED,
        origin.as_deref(),
        "no-store",
        serde_json::json!({ "ok": true }),
    ))
}

async fn admin_stats(
    State(state): State<AppState>,
    headers: HeaderMap,
    Query(q): Query<StatsQuery>,
) -> Result<Response, ApiError> {
    if !is_admin(&state.config, &headers) {
        return Err(ApiError::new(
            StatusCode::UNAUTHORIZED,
            "auth",
            "Jeton requis.",
        ));
    }
    let n = q.days.unwrap_or(30).clamp(1, STATS_MAX_DAYS);
    let today = Utc::now().with_timezone(&Paris);
    let days: Vec<String> = (0..n)
        .rev()
        .map(|i| (today - Duration::days(i)).format("%Y-%m-%d").to_string())
        .collect();
    let prune_before = (today - Duration::days(STATS_MAX_DAYS + 1))
        .format("%Y-%m-%d")
        .to_string();
    let stats_days = state.db.admin_stats(&days, &prune_before)?;
    let live = Some(state.live.count().await);
    Ok(json_with(
        StatusCode::OK,
        None,
        "no-store, private",
        AdminStatsRes {
            days: stats_days,
            live,
        },
    ))
}

async fn remove_entry(
    state: &AppState,
    headers: &HeaderMap,
    is_comment: bool,
    id: &str,
) -> Result<Response, ApiError> {
    let origin = require_write_origin(state, headers)?;
    let prefix = if is_comment { 'c' } else { 'g' };
    if !id.starts_with(prefix)
        || !(7..=41).contains(&id.len())
        || !id.chars().all(|c| c.is_ascii_alphanumeric())
    {
        return Err(ApiError::new(StatusCode::NOT_FOUND, "id", "Introuvable."));
    }
    let admin = is_admin(&state.config, headers);
    let token = headers
        .get("x-delete-token")
        .and_then(|v| v.to_str().ok())
        .unwrap_or("");
    if !admin && token.len() < 16 {
        return Err(ApiError::new(
            StatusCode::FORBIDDEN,
            "token",
            "Suppression refusée.",
        ));
    }
    let Some(token_hash) = state.db.find_entry_token_hash(is_comment, id)? else {
        return Err(ApiError::new(StatusCode::NOT_FOUND, "id", "Introuvable."));
    };
    if !admin && token_hash != sha256_hex(token) {
        return Err(ApiError::new(
            StatusCode::FORBIDDEN,
            "token",
            "Suppression refusée.",
        ));
    }
    state.db.hide_entry(is_comment, id)?;
    Ok(json_with(
        StatusCode::OK,
        origin.as_deref(),
        "no-store",
        serde_json::json!({ "removed": id }),
    ))
}

async fn delete_comment(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(id): Path<String>,
) -> Result<Response, ApiError> {
    remove_entry(&state, &headers, true, &id).await
}

async fn delete_guestbook(
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(id): Path<String>,
) -> Result<Response, ApiError> {
    remove_entry(&state, &headers, false, &id).await
}

async fn ws_live(
    State(state): State<AppState>,
    headers: HeaderMap,
    peer: MaybePeer,
    Query(q): Query<LiveQuery>,
    ws: WebSocketUpgrade,
) -> Result<Response, ApiError> {
    if cors_allowed(&state.config, &headers).is_none() {
        return Err(ApiError::new(
            StatusCode::FORBIDDEN,
            "origin",
            "Origine non autorisée.",
        ));
    }
    let ip = request_ip(&headers, peer.0);
    let owner = is_owner(&state.config, &headers, &ip, q.k.as_deref());
    let id = random_token(6).replace(['-', '_'], "x");
    let hub = state.live.clone();
    Ok(ws.on_upgrade(move |socket| hub.handle_socket(socket, id, owner)))
}
