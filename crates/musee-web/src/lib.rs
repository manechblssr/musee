#![cfg_attr(not(test), deny(clippy::unwrap_used, clippy::expect_used))]

//! Pont WebAssembly (`wasm32-unknown-unknown`) exposant la logique métier `musee-core`
//! et la synthèse Web Audio API (`WasmProceduralAudio`) au frontend 3D Three.js.

pub mod audio;

use musee_core::navigation::NavGrid;
use musee_core::plan::{MuseumPlan, resolve_circle_colliders};
use musee_core::pseudo::{check_pseudo, safe_pseudo};
use musee_core::security::{clean_name, clean_text, escape_html, is_email, looks_like_link};
use musee_core::solar::{guess_place, sky_state, solar_day};
use serde::Serialize;
use wasm_bindgen::prelude::*;

pub use audio::WasmProceduralAudio;

#[wasm_bindgen(start)]
pub fn init_panic_hook() {
    console_error_panic_hook::set_once();
}

#[derive(Serialize)]
struct JsPseudoRes {
    ok: bool,
    name: Option<String>,
    reason: Option<String>,
}

#[wasm_bindgen]
pub fn check_pseudo_js(value: &str) -> Result<JsValue, JsValue> {
    let r = check_pseudo(value);
    let dto = JsPseudoRes {
        ok: r.ok,
        name: r.name,
        reason: r.reason.map(|x| x.as_code().to_owned()),
    };
    serde_wasm_bindgen::to_value(&dto).map_err(|e| JsValue::from_str(&e.to_string()))
}

#[wasm_bindgen]
pub fn pseudo_reason_message_js(code: &str, lang: &str) -> String {
    use musee_core::pseudo::PseudoReason;
    let r = match code {
        "short" => PseudoReason::Short,
        "long" => PseudoReason::Long,
        "chars" => PseudoReason::Chars,
        "letters" => PseudoReason::Letters,
        "repeat" => PseudoReason::Repeat,
        "reserved" => PseudoReason::Reserved,
        "code" => PseudoReason::Code,
        _ => PseudoReason::Rude,
    };
    r.message(lang).to_owned()
}

#[wasm_bindgen]
pub fn safe_pseudo_js(value: &str) -> String {
    safe_pseudo(value)
}

#[wasm_bindgen]
pub fn escape_html_js(value: &str) -> String {
    escape_html(value)
}

#[wasm_bindgen]
pub fn clean_text_js(value: &str, max_chars: usize, multiline: bool) -> String {
    clean_text(value, max_chars, multiline)
}

#[wasm_bindgen]
pub fn clean_name_js(value: &str, max_chars: usize) -> String {
    clean_name(value, max_chars)
}

#[wasm_bindgen]
pub fn looks_like_link_js(value: &str) -> bool {
    looks_like_link(value)
}

#[wasm_bindgen]
pub fn is_email_js(value: &str) -> bool {
    is_email(value)
}

#[wasm_bindgen]
pub fn guess_place_js(tz: &str, tz_offset_min: i32) -> Result<JsValue, JsValue> {
    let (lat, lon) = guess_place(tz, tz_offset_min);
    #[derive(Serialize)]
    struct Place {
        lat: f64,
        lon: f64,
    }
    serde_wasm_bindgen::to_value(&Place { lat, lon }).map_err(|e| JsValue::from_str(&e.to_string()))
}

#[wasm_bindgen]
pub fn compute_sky_state_js(timestamp_ms: f64, lat: f64, lon: f64) -> Result<JsValue, JsValue> {
    let st = sky_state(timestamp_ms, lat, lon);
    serde_wasm_bindgen::to_value(&st).map_err(|e| JsValue::from_str(&e.to_string()))
}

#[wasm_bindgen]
pub fn compute_solar_day_js(midnight_ms: f64, lat: f64, lon: f64) -> Result<JsValue, JsValue> {
    let day = solar_day(midnight_ms, lat, lon);
    serde_wasm_bindgen::to_value(&day).map_err(|e| JsValue::from_str(&e.to_string()))
}

/// Grille de navigation A* et solveur de plan compilés en WebAssembly.
#[wasm_bindgen]
pub struct WasmNavGrid {
    plan: MuseumPlan,
    grid: NavGrid,
}

#[wasm_bindgen]
impl WasmNavGrid {
    #[wasm_bindgen(constructor)]
    pub fn new(plan_json: &str) -> Result<WasmNavGrid, JsValue> {
        let plan =
            MuseumPlan::from_json_str(plan_json).map_err(|e| JsValue::from_str(&e.to_string()))?;
        let grid = NavGrid::from_plan(&plan);
        Ok(Self { plan, grid })
    }

    pub fn room_at(&self, x: f64, z: f64) -> Option<String> {
        self.plan.room_at(x, z).map(ToOwned::to_owned)
    }

    pub fn walkable(&self, x: f64, z: f64) -> bool {
        self.grid.walkable(x, z)
    }

    pub fn snap(&self, x: f64, z: f64, max_cells: i32) -> Result<JsValue, JsValue> {
        let pt = self.grid.snap(x, z, max_cells as isize);
        serde_wasm_bindgen::to_value(&pt).map_err(|e| JsValue::from_str(&e.to_string()))
    }

    pub fn find_path(&self, ax: f64, az: f64, bx: f64, bz: f64) -> Result<JsValue, JsValue> {
        let path = self.grid.find_path(ax, az, bx, bz);
        serde_wasm_bindgen::to_value(&path).map_err(|e| JsValue::from_str(&e.to_string()))
    }

    pub fn resolve_colliders(
        &self,
        x: f64,
        z: f64,
        radius: f64,
        resolve_x: bool,
    ) -> Result<JsValue, JsValue> {
        let out = resolve_circle_colliders(x, z, radius, &self.plan.colliders, resolve_x);
        serde_wasm_bindgen::to_value(&out).map_err(|e| JsValue::from_str(&e.to_string()))
    }
}
