use serde::{Deserialize, Serialize};

const RAD: f64 = std::f64::consts::PI / 180.0;

fn smoothstep(a: f64, b: f64, x: f64) -> f64 {
    let t = ((x - a) / (b - a)).clamp(0.0, 1.0);
    t * t * (3.0 - 2.0 * t)
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum SolarPhase {
    Aube,
    Jour,
    Crepuscule,
    Nuit,
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct SunPos {
    pub el: f64,
    pub az: f64,
    pub morning: bool,
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct SolarDay {
    pub rise_ms: Option<f64>,
    pub set_ms: Option<f64>,
    pub noon_ms: f64,
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct SkyState {
    pub el: f64,
    pub az: f64,
    pub deg: f64,
    pub morning: bool,
    pub phase: SolarPhase,
    pub day_k: f64,
    pub low_k: f64,
    pub twilight: f64,
    pub zenith: [f64; 3],
    pub horizon: [f64; 3],
    pub sun_color: [f64; 3],
}

/// Lieu approximatif du visiteur déduit du fuseau horaire IANA et du décalage UTC (minutes).
#[must_use]
pub fn guess_place(tz: &str, timezone_offset_min: i32) -> (f64, f64) {
    match tz {
        "Europe/Paris" => (48.85, 2.35),
        "Europe/Brussels" => (50.85, 4.35),
        "Europe/Zurich" => (46.95, 7.45),
        "Europe/Luxembourg" => (49.6, 6.13),
        "America/Montreal" => (45.5, -73.57),
        "America/Toronto" => (43.65, -79.38),
        "Africa/Casablanca" => (33.57, -7.59),
        "Africa/Dakar" => (14.7, -17.45),
        "Europe/London" => (51.5, -0.12),
        _ => (45.0, -(f64::from(timezone_offset_min)) / 4.0),
    }
}

/// Position du soleil (algorithme de l'almanach simplifié, précision ~1°).
#[must_use]
pub fn sun_position(timestamp_ms: f64, lat: f64, lon: f64) -> SunPos {
    let d = timestamp_ms / 86_400_000.0 - 10_957.5;
    let g = (357.529 + 0.985_600_28 * d) * RAD;
    let q = 280.459 + 0.985_647_36 * d;
    let l = (q + 1.915 * g.sin() + 0.02 * (2.0 * g).sin()) * RAD;
    let e = (23.439 - 0.000_000_36 * d) * RAD;
    let ra = (e.cos() * l.sin()).atan2(l.cos());
    let dec = (e.sin() * l.sin()).asin();
    let gmst = (18.697_374_558 + 24.065_709_824_419_08 * d).rem_euclid(24.0);
    let h = gmst * 15.0 * RAD + lon * RAD - ra;
    let phi = lat * RAD;
    let el = (phi.sin() * dec.sin() + phi.cos() * dec.cos() * h.cos()).asin();
    let az = (-h.sin())
        .atan2(dec.tan() * phi.cos() - phi.sin() * h.cos())
        .rem_euclid(2.0 * std::f64::consts::PI);
    SunPos {
        el,
        az,
        morning: h.sin() < 0.0,
    }
}

/// Lever, midi solaire et coucher calculés sur 24h par pas de 5 minutes.
#[must_use]
pub fn solar_day(midnight_ms: f64, lat: f64, lon: f64) -> SolarDay {
    let mut prev = sun_position(midnight_ms, lat, lon).el;
    let mut rise_ms = None;
    let mut set_ms = None;
    let mut noon_ms = midnight_ms;
    let mut best = f64::NEG_INFINITY;
    for m in (5..=1440).step_by(5) {
        let t = midnight_ms + (m as f64) * 60_000.0;
        let el = sun_position(t, lat, lon).el;
        if prev < 0.0 && el >= 0.0 {
            rise_ms = Some(t);
        }
        if prev >= 0.0 && el < 0.0 {
            set_ms = Some(t);
        }
        if el > best {
            best = el;
            noon_ms = t;
        }
        prev = el;
    }
    SolarDay {
        rise_ms,
        set_ms,
        noon_ms,
    }
}

const fn srgb_hex(r: u8, g: u8, b: u8) -> [f64; 3] {
    [r as f64 / 255.0, g as f64 / 255.0, b as f64 / 255.0]
}

fn lerp3(a: [f64; 3], b: [f64; 3], t: f64) -> [f64; 3] {
    let k = t.clamp(0.0, 1.0);
    [
        a[0] + (b[0] - a[0]) * k,
        a[1] + (b[1] - a[1]) * k,
        a[2] + (b[2] - a[2]) * k,
    ]
}

/// État complet du ciel et du soleil pour une date donnée.
#[must_use]
pub fn sky_state(timestamp_ms: f64, lat: f64, lon: f64) -> SkyState {
    let SunPos { el, az, morning } = sun_position(timestamp_ms, lat, lon);
    let deg = el / RAD;
    let phase = if deg < -6.0 {
        SolarPhase::Nuit
    } else if deg < 6.0 {
        if morning {
            SolarPhase::Aube
        } else {
            SolarPhase::Crepuscule
        }
    } else {
        SolarPhase::Jour
    };
    let day_k = smoothstep(-6.0, 10.0, deg);
    let low_k = 1.0 - smoothstep(4.0, 30.0, deg);
    let twilight = (-((deg + 1.0) / 7.0).powi(2)).exp();

    let zenith = lerp3(
        lerp3(
            srgb_hex(0x1E, 0x15, 0x12),
            srgb_hex(0x3E, 0x26, 0x28),
            smoothstep(-14.0, -4.0, deg),
        ),
        srgb_hex(0xEA, 0xE3, 0xD6),
        smoothstep(-2.0, 18.0, deg),
    );
    let h0 = lerp3(
        srgb_hex(0x26, 0x1B, 0x16),
        if morning {
            srgb_hex(0xF5, 0xE7, 0xE7)
        } else {
            srgb_hex(0xC9, 0x8A, 0x3E)
        },
        smoothstep(-12.0, -2.0, deg),
    );
    let h1 = lerp3(
        h0,
        if morning {
            srgb_hex(0xDD, 0xA4, 0x65)
        } else {
            srgb_hex(0xA4, 0x57, 0x4C)
        },
        twilight * 0.6,
    );
    let horizon = lerp3(h1, srgb_hex(0xFF, 0xFC, 0xF4), smoothstep(4.0, 24.0, deg));
    let sun_color = lerp3(
        lerp3(
            srgb_hex(0xFF, 0xF4, 0xE2),
            srgb_hex(0xDD, 0xA4, 0x65),
            low_k,
        ),
        srgb_hex(0xC9, 0x8A, 0x3E),
        twilight * 0.5,
    );

    SkyState {
        el,
        az,
        deg,
        morning,
        phase,
        day_k,
        low_k,
        twilight,
        zenith,
        horizon,
        sun_color,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn paris_solar_noon_and_midnight() {
        let (lat, lon) = guess_place("Europe/Paris", -60);
        // 2026-06-21T12:00:00Z (midi en plein été à Paris -> plein jour)
        let noon_june = 1_782_043_200_000.0;
        let s_day = sky_state(noon_june, lat, lon);
        assert_eq!(s_day.phase, SolarPhase::Jour);
        assert!(s_day.deg > 50.0);
        assert!((s_day.day_k - 1.0).abs() < 1e-6);

        // 2026-06-21T00:00:00Z (~02h locale -> nuit)
        let midnight = 1_782_000_000_000.0;
        let s_night = sky_state(midnight, lat, lon);
        assert_eq!(s_night.phase, SolarPhase::Nuit);
        assert!(s_night.deg < -10.0);
    }
}
