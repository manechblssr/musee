#![cfg_attr(not(test), deny(clippy::unwrap_used, clippy::expect_used))]

pub mod db;
pub mod error;
pub mod live;
pub mod routes;

use axum::Router;
use routes::{AppState, api_router};
use tower_http::services::ServeDir;

pub fn build_app(state: AppState, static_dir: Option<&std::path::Path>) -> Router {
    let router = api_router(state, static_dir.is_none());
    if let Some(dir) = static_dir {
        router.fallback_service(ServeDir::new(dir).append_index_html_on_directories(true))
    } else {
        router
    }
}
