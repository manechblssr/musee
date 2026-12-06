use unicode_normalization::UnicodeNormalization;

use crate::pseudo::is_invisible_char;

const URL_TLDS: &[&str] = &[
    "com", "net", "org", "ru", "cn", "info", "xyz", "top", "io", "biz", "click", "link", "fr",
    "fun", "app", "dev", "me", "co",
];

/// Échappe `& < > " '` pour un affichage sûr dans du HTML ou un attribut.
#[must_use]
pub fn escape_html(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    for c in s.chars() {
        match c {
            '&' => out.push_str("&amp;"),
            '<' => out.push_str("&lt;"),
            '>' => out.push_str("&gt;"),
            '"' => out.push_str("&quot;"),
            '\'' => out.push_str("&#39;"),
            _ => out.push(c),
        }
    }
    out
}

/// Supprime les balises HTML `<...>` ainsi que les chevrons `<` / `>`.
#[must_use]
pub fn strip_tags(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    let mut in_tag = false;
    for c in s.chars() {
        if c == '<' {
            in_tag = true;
        } else if c == '>' {
            in_tag = false;
        } else if !in_tag {
            out.push(c);
        }
    }
    out
}

/// Texte libre nettoyé : Unicode NFC, invisibles et balises retirés, espaces resserrés, longueur bornée.
#[must_use]
pub fn clean_text(value: &str, max_chars: usize, multiline: bool) -> String {
    let clean: String = value.nfc().filter(|&c| !is_invisible_char(c)).collect();
    let no_tags = strip_tags(&clean);

    let normalized = if multiline {
        let crlf = no_tags.replace("\r\n", "\n").replace('\r', "\n");
        let mut lines_out = String::with_capacity(crlf.len());
        let mut space_run = false;
        let mut nl_run = 0usize;
        for c in crlf.chars() {
            if c == '\n' {
                nl_run += 1;
                if nl_run <= 2 {
                    lines_out.push('\n');
                }
                space_run = false;
            } else if c == ' ' || c == '\t' {
                if !space_run {
                    lines_out.push(' ');
                    space_run = true;
                }
            } else {
                nl_run = 0;
                space_run = false;
                lines_out.push(c);
            }
        }
        lines_out
    } else {
        let mut single = String::with_capacity(no_tags.len());
        let mut space_run = false;
        for c in no_tags.chars() {
            if c.is_whitespace() {
                if !space_run {
                    single.push(' ');
                    space_run = true;
                }
            } else {
                single.push(c);
                space_run = false;
            }
        }
        single
    };

    normalized.trim().chars().take(max_chars).collect()
}

/// Nom ou pseudonyme nettoyé : une ligne, sans caractères de syntaxe de code.
#[must_use]
pub fn clean_name(value: &str, max_chars: usize) -> String {
    clean_text(value, max_chars, false)
        .chars()
        .filter(|c| {
            !matches!(
                c,
                '<' | '>' | '{' | '}' | '[' | ']' | '\\' | '`' | '$' | '|' | '^' | '~' | '='
            )
        })
        .collect::<String>()
        .trim()
        .to_owned()
}

/// Détecte si le texte contient un lien ou une adresse web apparente.
#[must_use]
pub fn looks_like_link(s: &str) -> bool {
    let lower = s.to_ascii_lowercase();
    if lower.contains("http://") || lower.contains("https://") || lower.contains("www.") {
        return true;
    }
    let bytes = lower.as_bytes();
    for (idx, b) in bytes.iter().enumerate() {
        if *b != b'.' || idx == 0 {
            continue;
        }
        // Caractère précédent appartenant au nom de domaine
        let prev = bytes[idx - 1];
        if !(prev.is_ascii_alphanumeric() || prev == b'-') {
            continue;
        }
        let rest = &lower[idx + 1..];
        let tld: String = rest
            .chars()
            .take_while(|c| c.is_ascii_alphanumeric())
            .collect();
        if URL_TLDS.contains(&tld.as_str()) {
            return true;
        }
    }
    false
}

/// Valide une adresse e-mail selon le format strict du musée.
#[must_use]
pub fn is_email(s: &str) -> bool {
    let trimmed = s.trim();
    let Some((local, domain)) = trimmed.split_once('@') else {
        return false;
    };
    if local.is_empty() || local.len() > 64 || domain.is_empty() || domain.len() > 215 {
        return false;
    }
    if !local
        .bytes()
        .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'.' | b'_' | b'%' | b'+' | b'-'))
    {
        return false;
    }
    let Some((host, tld)) = domain.rsplit_once('.') else {
        return false;
    };
    if host.is_empty()
        || host.len() > 190
        || tld.len() < 2
        || tld.len() > 24
        || !tld.bytes().all(|b| b.is_ascii_alphabetic())
    {
        return false;
    }
    host.bytes()
        .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'.' | b'-'))
}

#[derive(Debug, Clone, Copy)]
pub struct RateRule {
    pub max_in_window: usize,
    pub window_ms: i64,
    pub min_gap_ms: i64,
    pub day_max: usize,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum RateReject {
    Gap,
    Window,
    Day,
}

/// Évalue la limitation de fréquence à partir d'un historique trié par ordre décroissant (`newest` en premier).
pub fn check_rate_limit(
    recent_desc_ms: &[i64],
    now_ms: i64,
    rule: RateRule,
) -> std::result::Result<(), RateReject> {
    if let Some(&latest) = recent_desc_ms.first()
        && now_ms - latest < rule.min_gap_ms
    {
        return Err(RateReject::Gap);
    }
    let in_window = recent_desc_ms
        .iter()
        .filter(|&&t| now_ms - t < rule.window_ms)
        .count();
    if in_window >= rule.max_in_window {
        return Err(RateReject::Window);
    }
    if recent_desc_ms.len() >= rule.day_max {
        return Err(RateReject::Day);
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn html_and_text_sanitization() {
        assert_eq!(
            escape_html("<b>\"a\" & 'b'</b>"),
            "&lt;b&gt;&quot;a&quot; &amp; &#39;b&#39;&lt;/b&gt;"
        );
        assert_eq!(
            clean_text(
                "  Bonjour\u{200B} <script>alert(1)</script>   toi \n\n\n\nsalut ",
                80,
                true
            ),
            "Bonjour alert(1) toi \n\nsalut"
        );
        assert_eq!(clean_name("Ada${Lovelace}", 40), "AdaLovelace");
    }

    #[test]
    fn link_and_email_checks() {
        assert!(looks_like_link("voir https://example.com"));
        assert!(looks_like_link("visitez manech.fun/galerie"));
        assert!(!looks_like_link("Très belle salle, bravo !"));
        assert!(is_email("visiteur@musee.manech.fun"));
        assert!(!is_email("pas-un-mail"));
    }
}
