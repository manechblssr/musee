use serde::{Deserialize, Serialize};

use crate::error::{MuseeError, Result};

/// Plan complet exporté par Blender (`assets/models/musee-v2.json`).
#[derive(Debug, Clone, Deserialize, Serialize)]
pub struct MuseumPlan {
    pub version: u32,
    pub eye: f64,
    pub rooms: Vec<Room>,
    pub colliders: Vec<[f64; 4]>,
    #[serde(default)]
    pub spots: Vec<SpotSpec>,
    #[serde(default)]
    pub points: Vec<PointSpec>,
    #[serde(default)]
    pub art: Vec<ArtSpec>,
    #[serde(default)]
    pub fixtures: Vec<FixtureSpec>,
    #[serde(default)]
    pub openings: Vec<OpeningSpec>,
    #[serde(default)]
    pub statues: Vec<StatueSpec>,
    #[serde(default)]
    pub doors: Option<DoorsSpec>,
}

#[derive(Debug, Clone, Deserialize, Serialize)]
pub struct Room {
    pub id: String,
    pub name: String,
    pub min: [f64; 2],
    pub max: [f64; 2],
    pub height: f64,
    pub spawn: Spawn,
}

#[derive(Debug, Clone, Deserialize, Serialize)]
pub struct Spawn {
    pub pos: [f64; 3],
    pub yaw: f64,
}

#[derive(Debug, Clone, Deserialize, Serialize)]
pub struct SpotSpec {
    pub id: String,
    pub pos: [f64; 3],
    pub target: [f64; 3],
    pub angle: f64,
    pub intensity: f64,
    pub color: String,
    pub shadow: bool,
}

#[derive(Debug, Clone, Deserialize, Serialize)]
pub struct PointSpec {
    pub pos: [f64; 3],
    pub color: String,
    pub intensity: f64,
    pub distance: f64,
    #[serde(default)]
    pub kind: Option<String>,
}

#[derive(Debug, Clone, Deserialize, Serialize)]
pub struct ArtSpec {
    pub id: String,
    pub room: String,
    pub style: String,
    pub center: [f64; 3],
    pub normal: [f64; 3],
    pub width: f64,
    pub height: f64,
}

#[derive(Debug, Clone, Deserialize, Serialize)]
pub struct FixtureSpec {
    pub kind: String,
    pub pos: [f64; 3],
    #[serde(default)]
    pub radius: Option<f64>,
}

#[derive(Debug, Clone, Deserialize, Serialize)]
pub struct OpeningSpec {
    pub room: String,
    pub kind: String,
    pub poly: Vec<[f64; 3]>,
    pub inward: [f64; 3],
}

#[derive(Debug, Clone, Deserialize, Serialize)]
pub struct StatueSpec {
    pub model: String,
    pub pos: [f64; 3],
    pub yaw: f64,
    pub height: f64,
}

#[derive(Debug, Clone, Deserialize, Serialize)]
pub struct DoorsSpec {
    pub left: String,
    pub right: String,
    pub outside: [f64; 3],
    pub threshold: [f64; 3],
}

impl MuseumPlan {
    pub fn from_json_str(raw: &str) -> Result<Self> {
        let plan: Self = serde_json::from_str(raw)?;
        plan.validate()?;
        Ok(plan)
    }

    /// Vérifie la cohérence géométrique du plan exporté.
    pub fn validate(&self) -> Result<()> {
        if self.rooms.is_empty() {
            return Err(MuseeError::InvalidPlan("Aucune salle définie".to_owned()));
        }
        if self.eye <= 0.0 || !self.eye.is_finite() {
            return Err(MuseeError::InvalidPlan(
                "Hauteur des yeux invalide".to_owned(),
            ));
        }
        for r in &self.rooms {
            if r.min[0] >= r.max[0] || r.min[1] >= r.max[1] || r.height <= 0.0 {
                return Err(MuseeError::InvalidPlan(format!(
                    "Bornes invalides pour la salle '{}'",
                    r.id
                )));
            }
        }
        for (i, c) in self.colliders.iter().enumerate() {
            if c[0] > c[2] || c[1] > c[3] || c.iter().any(|v| !v.is_finite()) {
                return Err(MuseeError::InvalidPlan(format!("Collider #{i} invalide")));
            }
        }
        for (i, o) in self.openings.iter().enumerate() {
            if o.poly.len() < 3 {
                return Err(MuseeError::InvalidPlan(format!(
                    "Ouverture #{i} ({}) avec moins de 3 sommets",
                    o.room
                )));
            }
        }
        Ok(())
    }

    /// Salle contenant `(x, z)` ou `None` dans l'épaisseur d'un passage / dehors.
    #[must_use]
    pub fn room_at(&self, x: f64, z: f64) -> Option<&str> {
        self.rooms
            .iter()
            .find(|r| x >= r.min[0] && x <= r.max[0] && z >= r.min[1] && z <= r.max[1])
            .map(|r| r.id.as_str())
    }
}

/// Résout les collisions d'un cercle `(x, z, radius)` contre une liste de boîtes `[x0, z0, x1, z1]`, axe par axe.
#[must_use]
pub fn resolve_circle_colliders(
    mut x: f64,
    mut z: f64,
    radius: f64,
    colliders: &[[f64; 4]],
    resolve_x: bool,
) -> (f64, f64) {
    let r2 = radius * radius;
    for &[x0, z0, x1, z1] in colliders {
        let nx = x.clamp(x0, x1);
        let nz = z.clamp(z0, z1);
        let dx = x - nx;
        let dz = z - nz;
        let d2 = dx * dx + dz * dz;
        if d2 >= r2 {
            continue;
        }
        if d2 > 1e-8 {
            let d = d2.sqrt();
            let push = radius - d;
            if resolve_x {
                x += (dx / d) * push;
            } else {
                z += (dz / d) * push;
            }
        } else if resolve_x {
            x = if x - x0 < x1 - x {
                x0 - radius
            } else {
                x1 + radius
            };
        } else {
            z = if z - z0 < z1 - z {
                z0 - radius
            } else {
                z1 + radius
            };
        }
    }
    (x, z)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_live_museum_plan_and_checks_rooms() -> Result<()> {
        let raw = include_str!("../../../assets/models/musee-v2.json");
        let plan = MuseumPlan::from_json_str(raw)?;
        assert_eq!(plan.rooms.len(), 5);
        assert_eq!(plan.room_at(0.0, 0.0), Some("hall"));
        assert_eq!(plan.room_at(0.0, -20.0), Some("rouge"));
        assert_eq!(plan.room_at(16.0, 0.0), Some("expo"));
        assert_eq!(plan.room_at(-16.0, 0.0), Some("boutique"));
        assert_eq!(plan.room_at(-21.1, 10.0), Some("wc"));
        assert_eq!(plan.room_at(0.0, 20.0), None);
        Ok(())
    }
}
