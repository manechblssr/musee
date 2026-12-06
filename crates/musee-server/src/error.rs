use axum::Json;
use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};
use musee_core::protocol::ApiErrorBody;
use thiserror::Error;

#[derive(Debug, Error)]
pub enum ApiError {
    #[error("{message}")]
    Http {
        status: StatusCode,
        code: &'static str,
        message: String,
    },
    #[error("Erreur base de données : {0}")]
    Db(#[from] rusqlite::Error),
    #[error("Erreur interne : {0}")]
    Internal(#[from] anyhow::Error),
}

impl ApiError {
    #[must_use]
    pub fn new(status: StatusCode, code: &'static str, message: impl Into<String>) -> Self {
        Self::Http {
            status,
            code,
            message: message.into(),
        }
    }
}

impl IntoResponse for ApiError {
    fn into_response(self) -> Response {
        let (status, code, message) = match self {
            Self::Http {
                status,
                code,
                message,
            } => (status, code, message),
            Self::Db(err) => {
                tracing::error!(?err, "SQLite error");
                (
                    StatusCode::INTERNAL_SERVER_ERROR,
                    "server",
                    "Erreur du serveur, réessayez plus tard.".to_owned(),
                )
            }
            Self::Internal(err) => {
                tracing::error!(?err, "Internal error");
                (
                    StatusCode::INTERNAL_SERVER_ERROR,
                    "server",
                    "Erreur du serveur, réessayez plus tard.".to_owned(),
                )
            }
        };
        (
            status,
            Json(ApiErrorBody {
                error: code.to_owned(),
                message,
            }),
        )
            .into_response()
    }
}
