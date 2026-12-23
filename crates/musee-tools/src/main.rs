#![cfg_attr(not(test), deny(clippy::unwrap_used, clippy::expect_used))]

use std::collections::BTreeMap;
use std::fs;
use std::path::{Path, PathBuf};

use anyhow::{Context, Result, bail};
use base64::Engine;
use clap::{Parser, Subcommand};
use musee_core::navigation::NavGrid;
use musee_core::plan::MuseumPlan;
use sha2::{Digest, Sha256};
use walkdir::WalkDir;

#[derive(Debug, Parser)]
#[command(
    name = "musee-tools",
    about = "Outils de build, validation et versionnement du musée 3D"
)]
struct Cli {
    #[command(subcommand)]
    command: Command,
}

#[derive(Debug, Subcommand)]
enum Command {
    /// Calcule les empreintes SHA-256 des modules JS/CSS, met à jour l'importmap et la CSP
    Version {
        /// Dossier racine du site web
        #[arg(long, default_value = ".")]
        root: PathBuf,
    },
    /// Valide la géométrie, les ouvertures et la navigabilité A* du plan
    ValidatePlan {
        /// Chemin vers le plan exporté par Blender
        #[arg(long, default_value = "assets/models/musee-v2.json")]
        plan: PathBuf,
    },
}

fn main() -> Result<()> {
    let cli = Cli::parse();
    match cli.command {
        Command::Version { root } => run_version(&root),
        Command::ValidatePlan { plan } => run_validate_plan(&plan),
    }
}

fn sha256_hex10(bytes: &[u8]) -> String {
    let digest = Sha256::digest(bytes);
    let mut out = String::with_capacity(10);
    for b in digest.iter().take(5) {
        use std::fmt::Write;
        let _ = write!(out, "{b:02x}");
    }
    out
}

fn hash_file_10(path: &Path) -> Result<String> {
    let bytes =
        fs::read(path).with_context(|| format!("Lecture impossible: {}", path.display()))?;
    Ok(sha256_hex10(&bytes))
}

fn collect_js_files(root: &Path) -> Result<Vec<PathBuf>> {
    let mut out = Vec::new();
    for dir_parts in [&["assets", "js"][..], &["src"][..], &["pkg"][..]] {
        let mut dir = root.to_path_buf();
        for p in dir_parts {
            dir.push(p);
        }
        if !dir.is_dir() {
            continue;
        }
        for entry in WalkDir::new(&dir).into_iter() {
            let entry = entry?;
            let path = entry.path();
            if entry.file_type().is_file()
                && path.extension().and_then(|s| s.to_str()) == Some("js")
            {
                out.push(path.to_path_buf());
            }
        }
    }
    out.sort();
    Ok(out)
}

fn to_posix_rel(root: &Path, path: &Path) -> Result<String> {
    let rel = path
        .strip_prefix(root)
        .with_context(|| format!("Chemin hors racine: {}", path.display()))?;
    let parts: Vec<String> = rel
        .components()
        .map(|c| c.as_os_str().to_string_lossy().into_owned())
        .collect();
    Ok(parts.join("/"))
}

fn replace_tag_inner(
    html: &str,
    open_tag: &str,
    close_tag: &str,
    new_inner: &str,
) -> Result<String> {
    let start = html
        .find(open_tag)
        .with_context(|| format!("Balise introuvable: {open_tag}"))?;
    let body_start = start + open_tag.len();
    let end_rel = html[body_start..]
        .find(close_tag)
        .with_context(|| format!("Balise fermante introuvable: {close_tag}"))?;
    let body_end = body_start + end_rel;
    let mut out = String::with_capacity(html.len() + new_inner.len());
    out.push_str(&html[..body_start]);
    out.push_str(new_inner);
    out.push_str(&html[body_end..]);
    Ok(out)
}

fn replace_quoted_attr(text: &str, prefix: &str, new_val: &str) -> String {
    let Some(start) = text.find(prefix) else {
        return text.to_owned();
    };
    let val_start = start + prefix.len();
    let Some(rel_end) = text[val_start..].find('"') else {
        return text.to_owned();
    };
    let mut out = String::with_capacity(text.len() + new_val.len());
    out.push_str(&text[..val_start]);
    out.push_str(new_val);
    out.push_str(&text[val_start + rel_end..]);
    out
}

fn ensure_wasm_unsafe_eval(policy: &str) -> String {
    if policy.contains("'wasm-unsafe-eval'") {
        return policy.to_owned();
    }
    if let Some(pos) = policy.find("script-src ") {
        let insert_at = pos + "script-src ".len();
        let mut out = String::with_capacity(policy.len() + 20);
        out.push_str(&policy[..insert_at]);
        out.push_str("'wasm-unsafe-eval' ");
        out.push_str(&policy[insert_at..]);
        return out;
    }
    policy.to_owned()
}

fn replace_csp_hash(text: &str, new_hash: &str) -> Result<String> {
    let Some(pos) = text.find("sha256-") else {
        bail!("Empreinte CSP sha256-... introuvable");
    };
    let hash_start = pos + "sha256-".len();
    let end_rel = text[hash_start..]
        .find(|c: char| !(c.is_ascii_alphanumeric() || matches!(c, '+' | '/' | '=')))
        .unwrap_or(text.len() - hash_start);
    let mut out = String::with_capacity(text.len());
    out.push_str(&text[..pos]);
    out.push_str(new_hash);
    out.push_str(&text[hash_start + end_rel..]);
    Ok(out)
}

fn update_css_links(html: &str, root: &Path) -> Result<String> {
    let mut out = String::with_capacity(html.len());
    let needle = r#"href="assets/css/"#;
    let mut cursor = 0usize;
    while let Some(rel_pos) = html[cursor..].find(needle) {
        let pos = cursor + rel_pos;
        out.push_str(&html[cursor..pos + needle.len()]);
        let rest_start = pos + needle.len();
        let Some(end_q) = html[rest_start..].find('"') else {
            out.push_str(&html[rest_start..]);
            cursor = html.len();
            break;
        };
        let raw_file = &html[rest_start..rest_start + end_q];
        let file_name = raw_file.split('?').next().unwrap_or(raw_file);
        let css_path = root.join("assets").join("css").join(file_name);
        let h = hash_file_10(&css_path)?;
        out.push_str(file_name);
        out.push_str("?v=");
        out.push_str(&h);
        out.push('"');
        cursor = rest_start + end_q + 1;
    }
    out.push_str(&html[cursor..]);
    Ok(out)
}

pub fn run_version(root: &Path) -> Result<()> {
    let js_files = collect_js_files(root)?;
    let mut imports = BTreeMap::new();
    imports.insert(
        "three".to_owned(),
        "./assets/vendor/three/three.module.js".to_owned(),
    );
    imports.insert(
        "three/addons/".to_owned(),
        "./assets/vendor/three/addons/".to_owned(),
    );

    let mut module_count = 0usize;
    for path in &js_files {
        let rel = to_posix_rel(root, path)?;
        if rel == "assets/js/main.js" || rel == "assets/js/secours.js" {
            continue;
        }
        let h = hash_file_10(path)?;
        imports.insert(format!("./{rel}"), format!("./{rel}?v={h}"));
        module_count += 1;
    }

    let importmap_obj = serde_json::json!({ "imports": imports });
    let pretty = serde_json::to_string_pretty(&importmap_obj)?;
    let indented: String = pretty
        .lines()
        .enumerate()
        .map(|(i, line)| {
            if i == 0 {
                line.to_owned()
            } else {
                format!("    {line}")
            }
        })
        .collect::<Vec<_>>()
        .join("\n");
    let map_text = format!("\n    {indented}\n  ");

    let csp_digest = Sha256::digest(map_text.as_bytes());
    let csp_hash = format!(
        "sha256-{}",
        base64::engine::general_purpose::STANDARD.encode(csp_digest)
    );

    let index_path = root.join("index.html");
    let mut html = fs::read_to_string(&index_path)
        .with_context(|| format!("Lecture impossible: {}", index_path.display()))?;
    html = replace_tag_inner(&html, "<script type=\"importmap\">", "</script>", &map_text)?;
    let main_hash = hash_file_10(&root.join("assets").join("js").join("main.js"))?;
    html = replace_quoted_attr(
        &html,
        "<script type=\"module\" src=\"",
        &format!("assets/js/main.js?v={main_hash}"),
    );
    // filet de sécurité hors des modules : la carte d'import ne s'y applique pas
    let secours = root.join("assets").join("js").join("secours.js");
    if secours.is_file() {
        let h = hash_file_10(&secours)?;
        html = replace_quoted_attr(
            &html,
            "<script defer src=\"",
            &format!("assets/js/secours.js?v={h}"),
        );
    }
    html = update_css_links(&html, root)?;
    html = ensure_wasm_unsafe_eval(&html);
    html = replace_csp_hash(&html, &csp_hash)?;
    fs::write(&index_path, html)?;

    let headers_path = root.join("_headers");
    if headers_path.is_file() {
        let mut headers = fs::read_to_string(&headers_path)?;
        headers = ensure_wasm_unsafe_eval(&headers);
        headers = replace_csp_hash(&headers, &csp_hash)?;
        fs::write(&headers_path, headers)?;
    }

    println!("{module_count} modules versionnés, CSP {csp_hash}");
    Ok(())
}

pub fn run_validate_plan(plan_path: &Path) -> Result<()> {
    let raw = fs::read_to_string(plan_path)
        .with_context(|| format!("Lecture impossible: {}", plan_path.display()))?;
    let plan = MuseumPlan::from_json_str(&raw)?;
    let grid = NavGrid::from_plan(&plan);

    let hall = plan
        .rooms
        .iter()
        .find(|r| r.id == "hall")
        .context("Salle 'hall' introuvable")?;
    for r in &plan.rooms {
        if r.id == "hall" {
            continue;
        }
        if grid
            .find_path(
                hall.spawn.pos[0],
                hall.spawn.pos[2],
                r.spawn.pos[0],
                r.spawn.pos[2],
            )
            .is_none()
        {
            bail!("Aucun chemin A* depuis 'hall' vers '{}'", r.id);
        }
    }

    println!(
        "Plan valide: {} salles, {} colliders, {} ouvertures, {} œuvres.",
        plan.rooms.len(),
        plan.colliders.len(),
        plan.openings.len(),
        plan.art.len()
    );
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn versions_temp_site_and_updates_csp() -> Result<()> {
        let dir = std::env::temp_dir().join(format!("musee_tools_test_{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(dir.join("assets/js/core"))?;
        fs::create_dir_all(dir.join("assets/css"))?;
        fs::write(dir.join("assets/js/main.js"), "console.log('main');")?;
        fs::write(dir.join("assets/js/core/app.js"), "export const x = 1;")?;
        fs::write(dir.join("assets/css/base.css"), "body { margin: 0; }")?;
        fs::write(
            dir.join("index.html"),
            r#"<!DOCTYPE html><html><head>
<meta http-equiv="Content-Security-Policy" content="script-src 'self' 'sha256-OLDHASH';">
<link rel="stylesheet" href="assets/css/base.css">
<script type="importmap">{"imports":{}}</script>
<script type="module" src="assets/js/main.js"></script>
</head></html>"#,
        )?;
        fs::write(
            dir.join("_headers"),
            "/*\n  Content-Security-Policy: script-src 'self' 'sha256-OLDHASH';\n",
        )?;

        run_version(&dir)?;

        let html = fs::read_to_string(dir.join("index.html"))?;
        assert!(html.contains("./assets/js/core/app.js?v="));
        assert!(html.contains("assets/js/main.js?v="));
        assert!(html.contains("assets/css/base.css?v="));
        assert!(html.contains("'wasm-unsafe-eval'"));
        assert!(!html.contains("OLDHASH"));

        let headers = fs::read_to_string(dir.join("_headers"))?;
        assert!(headers.contains("'wasm-unsafe-eval'"));
        assert!(!headers.contains("OLDHASH"));

        let _ = fs::remove_dir_all(&dir);
        Ok(())
    }
}
