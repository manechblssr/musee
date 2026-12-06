#![cfg_attr(not(test), deny(clippy::unwrap_used, clippy::expect_used))]

//! Logique métier partagée du Musée 3D de Manech Blossier :
//! validation de pseudos, sécurité/nettoyage anti-XSS, astronomie solaire,
//! plan du musée, résolution de collisions, navigation A* et protocoles DTO.

pub mod error;
pub mod navigation;
pub mod plan;
pub mod protocol;
pub mod pseudo;
pub mod security;
pub mod solar;

pub use error::{MuseeError, Result};
