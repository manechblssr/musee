use serde::{Deserialize, Serialize};
use unicode_normalization::UnicodeNormalization;

pub const PSEUDO_MIN: usize = 2;
pub const PSEUDO_MAX: usize = 20;

const RESERVED: &[&str] = &[
    "admin",
    "administrateur",
    "administrator",
    "moderateur",
    "moderator",
    "modo",
    "root",
    "system",
    "systeme",
    "staff",
    "support",
    "officiel",
    "official",
    "manech",
    "blossier",
    "musee",
    "museum",
    "conservateur",
    "curator",
    "webmaster",
    "owner",
    "proprietaire",
    "null",
    "undefined",
    "nan",
    "anonymous",
    "anonyme",
    "bot",
    "serveur",
    "server",
];

const CODE: &[&str] = &[
    "script",
    "javascript",
    "vbscript",
    "alert",
    "eval",
    "prompt",
    "onerror",
    "onload",
    "iframe",
    "select",
    "insert",
    "update",
    "delete",
    "drop",
    "union",
    "truncate",
    "exec",
    "execute",
    "sudo",
    "chmod",
    "rm",
    "cmd",
    "powershell",
    "bash",
    "shell",
    "curl",
    "wget",
    "http",
    "https",
    "www",
    "localhost",
    "document",
    "window",
    "cookie",
    "fetch",
];

const BAD_TOKENS: &[&str] = &[
    "con", "cons", "conne", "pd", "fdp", "ntm", "tg", "nique", "pute", "putes", "bite", "kkk",
    "sex", "porn", "viol", "cul", "fag", "shit", "dick", "cock", "cunt", "kill", "killer", "nazi",
    "nazis", "pedo", "pede",
];

const BAD_ANYWHERE: &[&str] = &[
    "connard",
    "connasse",
    "salope",
    "putain",
    "encule",
    "enfoire",
    "merde",
    "couille",
    "niquer",
    "niktamer",
    "nikta",
    "batard",
    "salaud",
    "tapette",
    "gouine",
    "negre",
    "negro",
    "bougnoul",
    "youpin",
    "bamboula",
    "chinetoque",
    "bicot",
    "hitler",
    "siegheil",
    "heilhitler",
    "violeur",
    "pedophile",
    "pedophil",
    "terroris",
    "fuck",
    "bitch",
    "pussy",
    "whore",
    "slut",
    "nigger",
    "nigga",
    "faggot",
    "rapist",
    "porno",
    "hentai",
    "xxx",
    "suicide",
    "daesh",
    "bullshit",
    "dickhead",
    "motherf",
];

/// Raison précise d'un refus de pseudonyme.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum PseudoReason {
    Short,
    Long,
    Chars,
    Letters,
    Repeat,
    Reserved,
    Code,
    Rude,
}

impl PseudoReason {
    /// Code chaîne identique au protocole historique (`"short"`, `"long"`, etc.).
    #[must_use]
    pub const fn as_code(self) -> &'static str {
        match self {
            Self::Short => "short",
            Self::Long => "long",
            Self::Chars => "chars",
            Self::Letters => "letters",
            Self::Repeat => "repeat",
            Self::Reserved => "reserved",
            Self::Code => "code",
            Self::Rude => "rude",
        }
    }

    /// Message explicatif en français (`"fr"`) ou en anglais (`"en"`).
    #[must_use]
    pub const fn message(self, lang: &str) -> &'static str {
        let en = matches!(lang.as_bytes(), [b'e', b'n', ..]);
        match (self, en) {
            (Self::Short, false) => "Deux caractères au moins.",
            (Self::Short, true) => "At least two characters.",
            (Self::Long, false) => "20 caractères au plus.",
            (Self::Long, true) => "20 characters at most.",
            (Self::Chars, false) => "Lettres, chiffres, espace et ' . _ - seulement.",
            (Self::Chars, true) => "Letters, digits, space and ' . _ - only.",
            (Self::Letters, false) => "Il faut au moins deux lettres.",
            (Self::Letters, true) => "At least two letters are needed.",
            (Self::Repeat, false) => {
                "Pas de caractère répété plus de trois fois, ni de séparateurs collés."
            }
            (Self::Repeat, true) => {
                "No character repeated more than three times, no doubled separators."
            }
            (Self::Reserved, false) => "Ce pseudo est réservé.",
            (Self::Reserved, true) => "This nickname is reserved.",
            (Self::Code, false) => "Ce pseudo n'est pas accepté.",
            (Self::Code, true) => "This nickname is not accepted.",
            (Self::Rude, false) => "Ce pseudo n'est pas accepté : restons courtois.",
            (Self::Rude, true) => "This nickname is not accepted: let's keep it civil.",
        }
    }
}

/// Résultat sérialisable de `check_pseudo`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct PseudoCheck {
    pub ok: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub name: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub reason: Option<PseudoReason>,
}

/// Caractère invisible ou de contrôle à retirer des saisies.
#[must_use]
pub const fn is_invisible_char(c: char) -> bool {
    let u = c as u32;
    matches!(u, 0x0000..=0x0008 | 0x000B | 0x000C | 0x000E..=0x001F | 0x007F..=0x009F)
        || matches!(u, 0x200B..=0x200F | 0x202A..=0x202E | 0x2060..=0x2064 | 0x2066..=0x2069 | 0xFEFF)
}

#[must_use]
pub const fn is_latin_letter(c: char) -> bool {
    let u = c as u32;
    c.is_ascii_alphabetic()
        || matches!(u, 0x00C0..=0x00D6 | 0x00D8..=0x00F6 | 0x00F8..=0x024F | 0x1E00..=0x1EFF)
}

const fn is_separator(c: char) -> bool {
    matches!(c, ' ' | '\'' | '.' | '_' | '-')
}

const fn is_combining_mark(c: char) -> bool {
    matches!(c as u32, 0x0300..=0x036F)
}

fn leet_map(c: char) -> char {
    match c {
        '0' => 'o',
        '1' | '!' => 'i',
        '3' => 'e',
        '4' | '@' => 'a',
        '5' | '$' => 's',
        '7' => 't',
        '8' => 'b',
        other => other,
    }
}

fn fold(s: &str, with_leet: bool) -> String {
    let mut out = String::with_capacity(s.len());
    for c in s.nfd() {
        if is_combining_mark(c) {
            continue;
        }
        for lc in c.to_lowercase() {
            out.push(if with_leet { leet_map(lc) } else { lc });
        }
    }
    out
}

fn collapse_consecutive(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    let mut prev: Option<char> = None;
    for c in s.chars() {
        if prev != Some(c) {
            out.push(c);
            prev = Some(c);
        }
    }
    out
}

/// Normalise en NFC, retire les invisibles et resserre les espaces.
#[must_use]
pub fn tidy_pseudo(value: &str) -> String {
    let nfc: String = value
        .nfc()
        .filter(|&c| {
            let u = c as u32;
            !(u <= 0x001F || matches!(u, 0x007F..=0x009F) || is_invisible_char(c))
        })
        .collect();
    let mut collapsed = String::with_capacity(nfc.len());
    let mut in_space = false;
    for c in nfc.trim().chars() {
        if c.is_whitespace() {
            if !in_space {
                collapsed.push(' ');
                in_space = true;
            }
        } else {
            collapsed.push(c);
            in_space = false;
        }
    }
    collapsed
}

/// Valide un pseudonyme selon les règles strictes communes client/serveur.
#[must_use]
pub fn check_pseudo(value: &str) -> PseudoCheck {
    let name = tidy_pseudo(value);
    let char_count = name.chars().count();
    if char_count < PSEUDO_MIN {
        return PseudoCheck {
            ok: false,
            name: None,
            reason: Some(PseudoReason::Short),
        };
    }
    if char_count > PSEUDO_MAX {
        return PseudoCheck {
            ok: false,
            name: None,
            reason: Some(PseudoReason::Long),
        };
    }

    let mut chars = name.chars();
    let Some(first) = chars.next() else {
        return PseudoCheck {
            ok: false,
            name: None,
            reason: Some(PseudoReason::Short),
        };
    };
    if !(is_latin_letter(first) || first.is_ascii_digit())
        || !chars.all(|c| is_latin_letter(c) || c.is_ascii_digit() || is_separator(c))
    {
        return PseudoCheck {
            ok: false,
            name: None,
            reason: Some(PseudoReason::Chars),
        };
    }

    let letter_count = name.chars().filter(|&c| is_latin_letter(c)).count();
    if letter_count < 2 {
        return PseudoCheck {
            ok: false,
            name: None,
            reason: Some(PseudoReason::Letters),
        };
    }

    // Pas plus de 3 fois le même caractère d'affilée, pas de séparateurs doublés
    let mut run_char = None;
    let mut run_len = 0usize;
    let mut sep_run = 0usize;
    for c in name.chars() {
        if Some(c) == run_char {
            run_len += 1;
            if run_len >= 4 {
                return PseudoCheck {
                    ok: false,
                    name: None,
                    reason: Some(PseudoReason::Repeat),
                };
            }
        } else {
            run_char = Some(c);
            run_len = 1;
        }
        if is_separator(c) {
            sep_run += 1;
            if sep_run >= 2 {
                return PseudoCheck {
                    ok: false,
                    name: None,
                    reason: Some(PseudoReason::Repeat),
                };
            }
        } else {
            sep_run = 0;
        }
    }

    let folded = fold(&name, true);
    let plain = fold(&name, false);
    let mut tokens: Vec<String> = Vec::new();
    for src in [&folded, &plain] {
        for part in src.split(|c: char| !c.is_ascii_lowercase()) {
            if !part.is_empty() {
                tokens.push(part.to_owned());
            }
        }
    }
    let squashed: String = folded.chars().filter(char::is_ascii_lowercase).collect();
    let has_token = |list: &[&str]| {
        tokens.iter().any(|t| list.contains(&t.as_str())) || list.contains(&squashed.as_str())
    };

    if has_token(RESERVED)
        || RESERVED
            .iter()
            .any(|w| w.len() >= 5 && squashed.contains(w))
    {
        return PseudoCheck {
            ok: false,
            name: None,
            reason: Some(PseudoReason::Reserved),
        };
    }
    if has_token(CODE) {
        return PseudoCheck {
            ok: false,
            name: None,
            reason: Some(PseudoReason::Code),
        };
    }
    let collapsed = collapse_consecutive(&squashed);
    let is_rude = BAD_ANYWHERE.iter().any(|w| {
        squashed.contains(w)
            || collapsed.contains(w)
            || collapsed.contains(&collapse_consecutive(w))
    });
    if has_token(BAD_TOKENS) || is_rude {
        return PseudoCheck {
            ok: false,
            name: None,
            reason: Some(PseudoReason::Rude),
        };
    }

    PseudoCheck {
        ok: true,
        name: Some(name),
        reason: None,
    }
}

/// Pseudo sûr à afficher : celui donné s'il est valide, sinon `"Visiteur"`.
#[must_use]
pub fn safe_pseudo(value: &str) -> String {
    let r = check_pseudo(value);
    if r.ok {
        r.name.unwrap_or_else(|| "Visiteur".to_owned())
    } else {
        "Visiteur".to_owned()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn valid_pseudos() {
        let ok1 = check_pseudo("  Éléonore  Duval ");
        assert!(ok1.ok);
        assert_eq!(ok1.name.as_deref(), Some("Éléonore Duval"));

        let ok2 = check_pseudo("Jean-Luc_42");
        assert!(ok2.ok);
        assert_eq!(ok2.name.as_deref(), Some("Jean-Luc_42"));
    }

    #[test]
    fn rejects_disguised_reserved_and_homoglyphs() {
        assert_eq!(check_pseudo("4dm1n").reason, Some(PseudoReason::Reserved));
        assert_eq!(
            check_pseudo("a.d.m.i.n").reason,
            Some(PseudoReason::Reserved)
        );
        assert_eq!(check_pseudo("Manech").reason, Some(PseudoReason::Reserved));
        assert_eq!(check_pseudo("Мanech").reason, Some(PseudoReason::Chars)); // Cyrillic M
        assert_eq!(check_pseudo("fuuuck").reason, Some(PseudoReason::Rude));
        assert_eq!(check_pseudo("<script>").reason, Some(PseudoReason::Chars));
        assert_eq!(check_pseudo("script").reason, Some(PseudoReason::Code));
    }

    #[test]
    fn safe_fallback() {
        assert_eq!(safe_pseudo("Camille"), "Camille");
        assert_eq!(safe_pseudo("4dm1n"), "Visiteur");
    }
}
