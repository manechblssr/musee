use thiserror::Error;

/// Erreurs typées de la bibliothèque cœur du musée.
#[derive(Debug, Error)]
pub enum MuseeError {
    #[error("Plan du musée invalide : {0}")]
    InvalidPlan(String),

    #[error("Erreur JSON : {0}")]
    Json(#[from] serde_json::Error),

    #[error("Aucun chemin accessible vers la destination demandée")]
    Unreachable,
}

pub type Result<T> = std::result::Result<T, MuseeError>;
