#![cfg_attr(not(test), deny(clippy::unwrap_used, clippy::expect_used))]

use std::net::SocketAddr;
use std::path::PathBuf;

use anyhow::Result;
use clap::Parser;
use musee_server::build_app;
use musee_server::db::Database;
use musee_server::live::LiveHub;
use musee_server::routes::{AppState, ServerConfig};

#[derive(Debug, Parser)]
#[command(
    name = "musee-server",
    about = "Serveur API & WebSocket LiveRoom natif du musée 3D"
)]
struct Cli {
    #[arg(long, env = "PORT", default_value_t = 8788)]
    port: u16,

    #[arg(long, env = "HOST", default_value = "127.0.0.1")]
    host: String,

    #[arg(long, env = "DEV_DB", default_value = "server/.dev.sqlite")]
    db: PathBuf,

    /// Dossier statique optionnel à servir (ex: `.` pour tester le site complet sans Python/Node)
    #[arg(long)]
    static_dir: Option<PathBuf>,

    #[arg(
        long,
        env = "ALLOWED_ORIGINS",
        default_value = "https://musee.manech.fun,http://localhost:5173,http://127.0.0.1:5173,http://127.0.0.1:5175"
    )]
    allowed_origins: String,

    #[arg(
        long,
        env = "WORKS",
        default_value = "ou-est-mon-livre,smartline,biblio-b1"
    )]
    works: String,

    #[arg(long, env = "SALT", default_value = "dev-salt")]
    salt: String,

    #[arg(long, env = "ADMIN_TOKEN")]
    admin_token: Option<String>,

    #[arg(long, env = "OWNER_IPS", default_value = "")]
    owner_ips: String,

    #[arg(long, env = "OWNER_KEYS", default_value = "")]
    owner_keys: String,
}

fn split_csv(raw: &str) -> Vec<String> {
    raw.split(',')
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(ToOwned::to_owned)
        .collect()
}

#[tokio::main]
async fn main() -> Result<()> {
    tracing_subscriber::fmt()
        .with_env_filter(
            tracing_subscriber::EnvFilter::try_from_default_env()
                .unwrap_or_else(|_| "musee_server=info,tower_http=warn".into()),
        )
        .init();

    let cli = Cli::parse();
    if let Some(parent) = cli.db.parent()
        && !parent.as_os_str().is_empty()
    {
        std::fs::create_dir_all(parent)?;
    }

    let db = Database::open_file(&cli.db)?;
    let state = AppState {
        db,
        live: LiveHub::default(),
        config: ServerConfig {
            allowed_origins: split_csv(&cli.allowed_origins),
            works: split_csv(&cli.works),
            salt: cli.salt,
            admin_token: cli.admin_token,
            owner_ips: split_csv(&cli.owner_ips),
            owner_keys: split_csv(&cli.owner_keys),
        },
    };

    let app = build_app(state, cli.static_dir.as_deref());
    let addr: SocketAddr = format!("{}:{}", cli.host, cli.port).parse()?;
    let listener = tokio::net::TcpListener::bind(addr).await?;
    tracing::info!("musee-server listening on http://{addr}");
    axum::serve(
        listener,
        app.into_make_service_with_connect_info::<SocketAddr>(),
    )
    .await?;
    Ok(())
}
